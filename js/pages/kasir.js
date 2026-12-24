import { sb, wajibLogin, keluar, pesanError } from "../lib/api.js";

import {
  rupiah,
  ambilAngka,
  angka,
  tanggalWib,
  jamWib,
  jamDariIso,
  bagianJakarta,
} from "../lib/format.js";

import {
  hitungPromo,
  labelLencana,
  promoBerlaku,
  cocokMenu,
} from "../lib/promo.js";

import { hitungTotal, poinDidapat } from "../lib/cart.js";

import {
  $,
  $$,
  setAktif,
  toast,
  tanyaTeks,
  pasangKeypad,
  pasangQuick,
  sorotQuick,
  avatarInisial,
} from "../lib/ui.js";

import { animasi, denyut, goyang, kedip, getar } from "../lib/ui.js";
import {
  dialogForm,
  medan,
  KELAS_INPUT,
  konfirmasiKeluar,
} from "../lib/admin.js";

const S = {
  profil: null,
  set: {},
  menu: [],
  kategori: [],
  promos: [],
  mods: {},
  shift: null,
  member: null,
  keranjang: [],
  katAktif: "Semua",
  cari: "",
  tipe: "dine_in",
  metode: "tunai",
  tpl: {},
};

const urut = (a, b) => (a.urutan ?? 0) - (b.urutan ?? 0);

const KUNCI_SET = [
  "pajak_rate",
  "harga_termasuk_pajak",
  "pembulatan",
  "poin_kelipatan",
  "wajib_shift",
  "nama_toko",
  "biaya_kemasan",
  "kemasan_tipe",
];

/* ------------------------------------------------------------------ data */
async function muatData() {
  const q = await Promise.all([
    sb.from("settings").select("kunci,nilai"),
    sb.from("v_pos_menu").select("*").order("nama"),
    sb
      .from("categories")
      .select("id,nama,urutan")
      .eq("aktif", true)
      .order("urutan"),
    sb.from("promotions").select("*, promotion_targets(*)").eq("aktif", true),
    sb
      .from("menu_item_modifier_groups")
      .select(
        "menu_item_id, modifier_groups(id,nama,tipe,wajib,urutan,modifier_options(id,nama,harga_tambah,urutan,aktif))",
      ),
    sb.from("v_my_shift").select("*").maybeSingle(),
  ]);
  const gagal = q.find((r) => r.error);
  if (gagal) throw gagal.error;
  S.set = Object.fromEntries(
    q[0].data
      .filter((r) => KUNCI_SET.includes(r.kunci))
      .map((r) => [r.kunci, r.nilai]),
  );
  S.menu = q[1].data;
  S.kategori = q[2].data;
  S.promos = q[3].data;
  S.mods = {};
  for (const r of q[4].data)
    (S.mods[r.menu_item_id] ||= []).push(r.modifier_groups);
  S.shift = q[5].data;
}

const wajibShift = () => S.set.wajib_shift !== false;
const ctxPromo = (punyaMember) => {
  const b = bagianJakarta();
  return { now: new Date(), dow: b.dow, menit: b.menit, punyaMember };
};

/* ------------------------------------------------------------ perhitungan */
function hitungSemua() {
  const lines = S.keranjang.map((l) => ({
    menu_item_id: l.menu.id,
    category_id: l.menu.category_id,
    harga_dasar: Number(l.menu.harga_jual),
    unit: l.unit,
    qty: l.qty,
    kena_pajak: l.menu.kena_pajak,
  }));
  const pr = hitungPromo(lines, S.promos, ctxPromo(!!S.member));
  const tot = hitungTotal(
    lines.map((l, i) => ({ ...l, diskon: pr.lines[i].diskon })),
    pr.cart,
    S.set,
    S.tipe,
  );
  return { pr, tot };
}

/* ---------------------------------------------------------------- katalog */
function lencanaMenu(m) {
  const ps = S.promos
    .filter((p) => promoBerlaku(p, ctxPromo(true)) && cocokMenu(p, m))
    .sort((a, b) => (b.prioritas || 0) - (a.prioritas || 0));
  return ps[0] ? labelLencana(ps[0]) : null;
}
const SVG_CANGKIR =
  '<svg viewBox="0 0 24 24" class="w-10 h-10 text-on-surface-muted" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8z"/><path d="M17 9h1.5a2.5 2.5 0 0 1 0 5H17"/><path d="M8 3v2M12 3v2"/></svg>';

/** Pasang foto ke <img>: lazy, shimmer saat memuat, ikon cangkir kalau gagal. */
function pasangFoto(foto, kotak, url, nama) {
  const selesai = () => kotak.classList.remove("foto-skeleton");
  const cadangan = () => {
    selesai();
    foto.remove();
    if (!kotak.querySelector("[data-cangkir]")) {
      kotak.insertAdjacentHTML(
        "afterbegin",
        `<div data-cangkir class="absolute inset-0 flex items-center justify-center">${SVG_CANGKIR}</div>`,
      );
    }
  };
  kotak.classList.add("foto-skeleton");
  foto.addEventListener("load", selesai, { once: true });
  foto.addEventListener("error", cadangan, { once: true });
  foto.loading = "lazy";
  foto.decoding = "async";
  foto.alt = nama;
  foto.src = url;
}

function menuTersaring() {
  const kw = S.cari.trim().toLowerCase();
  return S.menu.filter((m) => {
    if (
      kw &&
      !`${m.nama} ${m.deskripsi || ""} ${m.sku}`.toLowerCase().includes(kw)
    )
      return false;
    if (S.katAktif === "Semua") return true;
    if (S.katAktif === "Promo") return !!lencanaMenu(m);
    return m.kategori === S.katAktif;
  });
}

function renderKategori() {
  const nav = $('nav[aria-label="Kategori menu"]');
  nav.innerHTML = "";
  for (const nama of ["Semua", ...S.kategori.map((k) => k.nama), "Promo"]) {
    const b = S.tpl.chip.cloneNode(true);
    b.dataset.category = nama;
    b.querySelector("span").textContent = nama;
    setAktif(b, nama === S.katAktif);
    nav.appendChild(b);
  }
  $("#catalog-heading").textContent =
    S.katAktif === "Semua" ? "Semua Menu" : S.katAktif;
}

function renderGrid() {
  const grid = $("#product-grid");
  grid.innerHTML = "";
  const daftar = menuTersaring();
  if (!daftar.length) {
    grid.insertAdjacentHTML(
      "beforeend",
      '<p class="col-span-full font-body text-body-md text-on-surface-muted py-lg">Menu tidak ditemukan.</p>',
    );
    return;
  }
  for (const m of daftar) {
    const c = S.tpl.card.cloneNode(true);
    c.dataset.id = m.id;
    c.dataset.name = m.nama;
    c.dataset.cat = m.kategori || "";
    c.dataset.price = m.harga_jual;
    c.querySelector("h3").textContent = m.nama;
    const p = c.querySelector("p");
    p.textContent = m.deskripsi || "";
    const harga = $$("span", c).find((s) => /^Rp /.test(s.textContent.trim()));
    harga.textContent = rupiah(m.harga_jual);
    const btn = c.querySelector("[data-add-item]");
    btn.dataset.addItem = m.nama;
    btn.setAttribute("aria-label", `Tambah ${m.nama}`);
    const foto = c.querySelector("img"),
      kotak = foto.parentElement;
    if (m.foto_url) {
      pasangFoto(foto, kotak, m.foto_url, m.nama);
    } else {
      foto.remove();
      kotak.insertAdjacentHTML(
        "afterbegin",
        `<div class="absolute inset-0 flex items-center justify-center">${SVG_CANGKIR}</div>`,
      );
    }
    kotak.querySelectorAll("span.absolute").forEach((x) => x.remove());
    const len = lencanaMenu(m);
    if (len) {
      const lb = S.tpl.badge.cloneNode(true);
      lb.textContent = len;
      kotak.appendChild(lb);
    }
    const sisa = m.porsi_tersedia; // null = menu tanpa resep, tidak ada batas stok
    if (sisa != null) {
      const t = S.tpl.sisa.cloneNode(true);
      const lbl = t.querySelector("span");
      lbl.textContent = sisa <= 0 ? "Habis" : `Sisa ${sisa} porsi`;
      if (sisa > 10) {
        // stok aman: label netral, bukan merah
        lbl.classList.remove(
          "bg-status-error-surface",
          "text-on-status-error-surface",
        );
        lbl.classList.add("bg-surface-tile", "text-on-surface-muted");
      }
      p.after(t);
      if (sisa <= 0) {
        btn.disabled = true;
        c.classList.add("opacity-60", "grayscale");
      }
    }
    grid.appendChild(c);
  }
}

/* --------------------------------------------------------------- keranjang */
function ringkasOpsi(l) {
  const a = l.opsi.map((o) => o.nama);
  if (l.catatan) a.push(`"${l.catatan}"`);
  return a.join(", ");
}
function porsiDipakai(menuId) {
  return S.keranjang
    .filter((l) => l.menu.id === menuId)
    .reduce((s, l) => s + l.qty, 0);
}
function bolehTambah(menu, tambahan = 1) {
  if (menu.porsi_tersedia == null) return true;
  if (porsiDipakai(menu.id) + tambahan > menu.porsi_tersedia) {
    toast(`Bahan ${menu.nama} hanya cukup untuk ${menu.porsi_tersedia} porsi`);
    return false;
  }
  return true;
}

function renderKeranjang() {
  const wrap = $("#cart-items");
  $$("[data-cart-row], [data-cart-promo]", wrap).forEach((x) => x.remove());
  const { pr, tot } = hitungSemua();
  const kosong = !S.keranjang.length;
  $("#cart-empty-state").hidden = !kosong;
  S.keranjang.forEach((l, i) => {
    const r = S.tpl.row.cloneNode(true);
    r.dataset.cartRow = l.menu.nama;
    r.dataset.key = l.key;
    const [nama, ket] = $$("p", r);
    nama.textContent = l.menu.nama;
    const rs = ringkasOpsi(l);
    ket.textContent = rs;
    ket.hidden = !rs;
    $("[data-qty-val]", r).textContent = l.qty;
    $("[data-line-total]", r).textContent = rupiah(l.unit * l.qty);
    $("[data-qty-dec]", r).setAttribute("aria-label", `Kurangi ${l.menu.nama}`);
    $("[data-qty-inc]", r).setAttribute("aria-label", `Tambah ${l.menu.nama}`);
    $("[data-remove-item]", r).setAttribute(
      "aria-label",
      `Hapus ${l.menu.nama}`,
    );
    const promoRow = r.children[1],
      h = pr.lines[i];
    if (h.diskon > 0) {
      const [a, b] = $$("span", promoRow);
      a.textContent = h.promo_nama;
      b.textContent = `-${rupiah(h.diskon)}`;
    } else promoRow.remove();
    wrap.insertBefore(r, $("#cart-empty-state"));
  });
  for (const c of pr.cart) {
    const d = S.tpl.promoRow.cloneNode(true);
    d.dataset.cartPromo = "";
    const [a, b] = $$("span", d);
    a.textContent = c.nama;
    b.textContent = `-${rupiah(c.nilai)}`;
    wrap.insertBefore(d, $("#cart-empty-state"));
  }
  $("#summary-subtotal").textContent = rupiah(tot.subtotal);
  $("#summary-discount").textContent = tot.total_diskon
    ? `-${rupiah(tot.total_diskon)}`
    : rupiah(0);
  $("#summary-kemasan-row").hidden = !tot.biaya_kemasan;
  $("#summary-kemasan").textContent = rupiah(tot.biaya_kemasan);
  $("#summary-tax-label").textContent =
    `Pajak ${Math.round(Number(S.set.pajak_rate ?? 0.1) * 100)}%` +
    (S.set.harga_termasuk_pajak ? " (termasuk)" : "");
  $("#summary-tax").textContent = rupiah(tot.pajak);
  $("#summary-rounding").textContent = rupiah(tot.pembulatan);
  const elTotal = $("#summary-total"),
    totalBaru = rupiah(tot.total);
  if (elTotal.textContent !== totalBaru) {
    elTotal.textContent = totalBaru;
    denyut(elTotal);
  }
  $("#pay-button-label").textContent = `Bayar ${rupiah(tot.total)}`;
  const pb = $("#pay-button");
  pb.disabled = kosong;
  pb.classList.toggle("opacity-50", kosong);
  $("#rail-points").textContent = S.member ? S.member.poin : "-";
}

function tambahKeKeranjang(menu, opsi = [], qty = 1, catatan = "") {
  if (!bolehTambah(menu, qty)) return false;
  const key = `${menu.id}|${opsi
    .map((o) => o.id)
    .sort((a, b) => a - b)
    .join(",")}|${catatan}`;
  const ada = S.keranjang.find((l) => l.key === key);
  if (ada) ada.qty += qty;
  else
    S.keranjang.push({
      key,
      menu,
      opsi,
      qty,
      catatan,
      unit:
        Number(menu.harga_jual) +
        opsi.reduce((s, o) => s + Number(o.harga_tambah), 0),
    });
  renderKeranjang();
  const toastEl = $("#low-stock-toast");
  if (menu.porsi_tersedia != null && menu.porsi_tersedia <= 5) {
    toastEl.querySelector("span.font-label").textContent =
      `Bahan ${menu.nama} tinggal ${menu.porsi_tersedia} porsi`;
    toastEl.hidden = false;
  } else toastEl.hidden = true;
  return true;
}

/* ------------------------------------------------------------------ varian */
const V = { menu: null, grup: [], pilih: new Map(), qty: 1 };
function opsiTerpilih() {
  return V.grup.flatMap((g) =>
    g.opts.filter((o) => V.pilih.get(g.id)?.has(o.id)),
  );
}
function labelCta() {
  const unit =
    Number(V.menu.harga_jual) +
    opsiTerpilih().reduce((s, o) => s + Number(o.harga_tambah), 0);
  $("#add-to-cart-label").textContent =
    `Tambah ke Keranjang  ${rupiah(unit * V.qty)}`;
}
function bersihId(node) {
  node.removeAttribute("id");
  $$("[id]", node).forEach((x) => x.removeAttribute("id"));
  node.removeAttribute("aria-labelledby");
  $$("[aria-labelledby]", node).forEach((x) =>
    x.removeAttribute("aria-labelledby"),
  );
}
const ketTeks = (o) =>
  o.nama + (Number(o.harga_tambah) > 0 ? ` +${rupiah(o.harga_tambah)}` : "");

function renderSeksiVarian() {
  const wrap = $("#variant-sections");
  $$(":scope > section[data-group]", wrap).forEach((x) => x.remove()); // bagian Catatan tetap ada
  const acuan = $("#variant-note").closest("#variant-sections > section");
  for (const g of V.grup) {
    const sec = (
      g.tipe === "single" ? S.tpl.secSingle : S.tpl.secMulti
    ).cloneNode(true);
    bersihId(sec);
    sec.dataset.group = g.id;
    const h2 = sec.querySelector("h2");
    h2.textContent = g.nama;
    h2.nextElementSibling.textContent = g.wajib ? "(wajib)" : "(opsional)";
    const err = sec.querySelector("p[hidden]");
    if (err) {
      err.dataset.err = "";
      err.querySelector("span:last-child").textContent =
        `Pilih ${g.nama.toLowerCase()} terlebih dahulu`;
    }
    if (g.tipe === "single") {
      const rg = sec.querySelector("[role=radiogroup]");
      const tpl = rg.firstElementChild.cloneNode(true);
      rg.innerHTML = "";
      for (const o of g.opts) {
        const b = tpl.cloneNode(true);
        b.dataset.opt = o.id;
        b.querySelector("span").textContent = ketTeks(o);
        const aktif = V.pilih.get(g.id)?.has(o.id);
        setAktif(b, !!aktif);
        b.setAttribute("aria-checked", aktif ? "true" : "false");
        b.addEventListener("click", () => {
          const cur = V.pilih.get(g.id);
          if (cur.has(o.id)) {
            if (!g.wajib) cur.clear();
          } else {
            cur.clear();
            cur.add(o.id);
          }
          renderSeksiVarian();
          labelCta();
        });
        rg.appendChild(b);
      }
    } else {
      const grid = sec.querySelector(".grid");
      const tpl = grid.firstElementChild.cloneNode(true);
      grid.innerHTML = "";
      for (const o of g.opts) {
        const lb = tpl.cloneNode(true);
        lb.querySelector("input").checked = !!V.pilih.get(g.id)?.has(o.id);
        lb.querySelector("input").dataset.addonPrice = o.harga_tambah;
        lb.querySelector("span.flex span").textContent = o.nama;
        const hargaSpan = lb.lastElementChild;
        hargaSpan.textContent =
          Number(o.harga_tambah) > 0 ? `+${rupiah(o.harga_tambah)}` : "";
        lb.querySelector("input").addEventListener("change", (e) => {
          const s = V.pilih.get(g.id);
          e.target.checked ? s.add(o.id) : s.delete(o.id);
          labelCta();
        });
        grid.appendChild(lb);
      }
    }
    wrap.insertBefore(sec, acuan);
  }
}

function bukaVarian(menu) {
  const grup = (S.mods[menu.id] || [])
    .map((g) => ({
      ...g,
      opts: (g.modifier_options || []).filter((o) => o.aktif).sort(urut),
    }))
    .filter((g) => g.opts.length)
    .sort(urut);
  if (!grup.length) {
    tambahKeKeranjang(menu);
    return;
  }
  if (!bolehTambah(menu, 1)) return;
  V.menu = menu;
  V.grup = grup;
  V.qty = 1;
  V.pilih = new Map();
  for (const g of grup)
    V.pilih.set(
      g.id,
      new Set(g.wajib && g.tipe === "single" ? [g.opts[0].id] : []),
    );
  const foto = $("#variant-img");
  if (menu.foto_url) {
    foto.hidden = false;
    foto.loading = "lazy";
    foto.alt = menu.nama;
    foto.onerror = () => {
      foto.hidden = true;
    };
    foto.src = menu.foto_url;
  } else {
    foto.hidden = true;
    foto.removeAttribute("src");
  }
  $("#variant-modal-title").textContent = menu.nama;
  $("#variant-desc").textContent = menu.deskripsi || "";
  $("#variant-price").textContent = rupiah(menu.harga_jual);
  $("#variant-note").value = "";
  $("#qty-val").textContent = "1";
  renderSeksiVarian();
  labelCta();
  $("#variant-overlay").hidden = false;
}
const tutupVarian = () => {
  $("#variant-overlay").hidden = true;
};

function pasangVarian() {
  $("#variant-close").addEventListener("click", tutupVarian);
  $("#variant-overlay").addEventListener("click", (e) => {
    if (e.target.id === "variant-overlay") tutupVarian();
  });
  $("#qty-dec").addEventListener("click", () => {
    if (V.qty > 1) {
      V.qty--;
      $("#qty-val").textContent = V.qty;
      labelCta();
    }
  });
  $("#qty-inc").addEventListener("click", () => {
    if (
      V.menu.porsi_tersedia != null &&
      V.qty + 1 + porsiDipakai(V.menu.id) > V.menu.porsi_tersedia
    ) {
      toast(`Bahan hanya cukup untuk ${V.menu.porsi_tersedia} porsi`);
      return;
    }
    V.qty++;
    $("#qty-val").textContent = V.qty;
    labelCta();
  });
  $("#add-to-cart-btn").addEventListener("click", () => {
    let ok = true;
    for (const g of V.grup) {
      const kurang = g.wajib && !V.pilih.get(g.id).size;
      const e = $(`[data-group="${g.id}"] [data-err]`, $("#variant-sections"));
      if (e) e.hidden = !kurang;
      if (kurang) ok = false;
    }
    if (!ok) return;
    if (
      tambahKeKeranjang(
        V.menu,
        opsiTerpilih(),
        V.qty,
        $("#variant-note").value.trim(),
      )
    )
      tutupVarian();
  });
}

/* ------------------------------------------------------------- pembayaran */
const P = { total: 0, uang: 0, pr: null, tot: null };
const labelTipe = () => (S.tipe === "dine_in" ? "Dine-in" : "Take away");
const NAMA_METODE = {
  tunai: "Tunai",
  kartu: "Kartu",
  qris: "QRIS",
  ewallet: "E-Wallet",
};

function tampilUang() {
  $("#cash-received-input").value = rupiah(P.uang);
  const el = $("#cash-change-val"),
    sel = P.uang - P.total;
  const ok = sel >= 0;
  el.textContent = ok ? rupiah(sel) : `Kurang ${rupiah(-sel)}`;
  el.classList.toggle("text-status-success-text", ok);
  el.classList.toggle("text-status-error", !ok);
  sorotQuick($("#payment-overlay"), P.uang);
}
function pilihMetode(m) {
  S.metode = m;
  $$("#payment-overlay .method-tab").forEach((t) => {
    const a = t.dataset.method === m;
    setAktif(
      t,
      a,
      ["bg-primary", "text-on-primary"],
      ["text-on-surface", "hover:bg-surface-container-high"],
    );
    t.setAttribute("aria-selected", a);
  });
  $("#panel-tunai").hidden = m !== "tunai";
  $("#panel-qris").hidden = m !== "qris";
  $("#panel-other").hidden = !(m === "kartu" || m === "ewallet");
  $("#panel-other-text").textContent =
    m === "kartu"
      ? "Tempelkan atau gesek kartu di mesin EDC"
      : "Minta pelanggan membayar lewat aplikasi e-wallet";
}
function chipUang(total) {
  const naik = (n) => Math.ceil(total / n) * n;
  const set = [
    ...new Set([total, naik(5000), naik(10000), naik(50000), naik(100000)]),
  ]
    .filter((x) => x >= total)
    .slice(0, 4);
  $$("#payment-overlay [data-quick-amount]").forEach((b, i) => {
    const v = set[i];
    b.hidden = v == null;
    if (v == null) return;
    b.dataset.quickAmount = v;
    b.textContent = v === total ? "Uang pas" : rupiah(v);
  });
}
function bukaBayar() {
  if (!S.keranjang.length) return;
  if (!S.shift && S.profil.role === "kasir" && wajibShift()) {
    bukaShiftModal(true);
    return;
  }
  const { pr, tot } = hitungSemua();
  P.pr = pr;
  P.tot = tot;
  P.total = tot.total;
  P.uang = tot.total;
  const meja = $("#table-input").value.trim();
  $("#pay-meta").textContent =
    `Pesanan baru • ${labelTipe()}${S.tipe === "dine_in" && meja ? " - " + meja : ""} • ${tanggalWib()}`;
  $("#pay-total").textContent = rupiah(tot.total);
  $("#pay-confirm-note").textContent =
    `Pastikan nominal ${rupiah(tot.total)} sudah sesuai sebelum konfirmasi`;
  const poin = S.member ? poinDidapat(tot.total, S.set) : 0;
  $("#pay-points").textContent = S.member
    ? `Anda akan mendapat ${poin} poin`
    : "Tambahkan member untuk mendapat poin";
  chipUang(tot.total);
  pilihMetode("tunai");
  tampilUang();
  const e = $("#pay-error");
  if (e) e.hidden = true;
  $("#payment-overlay").hidden = false;
}
const tutupBayar = () => {
  $("#payment-overlay").hidden = true;
};

async function selesaikanBayar() {
  const btn = $("#pay-submit");
  if (S.metode === "tunai" && P.uang < P.total) {
    tampilErrorBayar("Uang diterima kurang dari total tagihan");
    return;
  }
  const labelAsli = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span>&nbsp; Memproses…';
  try {
    const items = S.keranjang.map((l, i) => ({
      menu_item_id: l.menu.id,
      qty: l.qty,
      qty_gratis: P.pr.lines[i].qty_gratis,
      diskon: P.pr.lines[i].diskon,
      promo_id: P.pr.lines[i].promo_id,
      opsi: l.opsi.map((o) => o.id),
      catatan: l.catatan || null,
    }));
    const { data, error } = await sb.rpc("create_sale", {
      p_member_id: S.member ? S.member.id : null,
      p_metode: S.metode,
      p_dibayar: S.metode === "tunai" ? P.uang : null,
      p_items: items,
      p_discounts: P.pr.cart.map((c) => ({
        promotion_id: c.promotion_id,
        nama: c.nama,
        nilai: c.nilai,
      })),
      p_tipe_order: S.tipe,
      p_no_meja:
        S.tipe === "dine_in" ? $("#table-input").value.trim() || null : null,
      p_atas_nama: null,
      p_catatan: null,
    });
    if (error) {
      tampilErrorBayar(pesanError(error));
      return;
    }
    sessionStorage.setItem("cafepos:preview", JSON.stringify(P.tot));
    location.href = `struk.html?id=${data.sale_id}`;
  } catch (x) {
    tampilErrorBayar(pesanError(x));
  } finally {
    btn.disabled = false;
    btn.innerHTML = labelAsli;
  }
}
function tampilErrorBayar(msg) {
  let e = $("#pay-error");
  if (!e) {
    e = document.createElement("p");
    e.id = "pay-error";
    e.setAttribute("role", "alert");
    e.className =
      "font-label text-label-md text-status-error bg-status-error-surface rounded-md px-md py-sm";
    $("#pay-submit")
      .closest("footer, div")
      .parentElement.insertBefore(e, $("#pay-submit").closest("footer, div"));
  }
  e.textContent = msg;
  e.hidden = false;
  goyang($("#payment-overlay > *"));
  getar([30, 40, 30]);
}
function pasangBayar() {
  $$("#payment-overlay .num-key, #payment-overlay .quick-chip").forEach((b) =>
    b.classList.add("tekan"),
  );
  $("#pay-button").addEventListener("click", bukaBayar);
  $("#pay-close").addEventListener("click", tutupBayar);
  $("#pay-cancel").addEventListener("click", tutupBayar);
  $("#pay-submit").addEventListener("click", selesaikanBayar);
  $$("#payment-overlay .method-tab").forEach((t) =>
    t.addEventListener("click", () => pilihMetode(t.dataset.method)),
  );
  const root = $("#payment-overlay");
  pasangKeypad(
    root,
    () => P.uang,
    (n) => {
      P.uang = n;
      tampilUang();
    },
  );
  pasangQuick(root, (n) => {
    P.uang = n;
    tampilUang();
  });
}

/* ------------------------------------------------------------------ shift */
const SH = { modal: 300000 };
function perbaruiShift() {
  const chip = $("#shift-chip"),
    btn = $("#btn-close-shift");
  if (S.shift) {
    chip.textContent = `Shift terbuka ${jamDariIso(S.shift.dibuka_pada)} - Modal ${rupiah(S.shift.modal_awal)}`;
    btn.hidden = false;
  } else {
    chip.textContent =
      S.profil.role === "admin"
        ? "Mode Admin - tanpa shift"
        : "Shift belum dibuka";
    btn.hidden = true;
  }
}
function bukaShiftModal(wajib) {
  SH.modal = 300000;
  $("#cash-drawer-input").value = rupiah(SH.modal);
  sorotQuick($("#shift-open-overlay"), SH.modal);
  $("#shift-greeting").textContent =
    `Hai, ${S.profil.nama}. Hitung uang di laci sebelum mulai.`;
  $("#shift-date").textContent = tanggalWib();
  $("#shift-error").hidden = true;
  $("#close-shift-modal").hidden = !!wajib;
  $("#shift-open-overlay").hidden = false;
}
function pasangShiftBuka() {
  const root = $("#shift-open-overlay");
  const setel = (n) => {
    SH.modal = n;
    $("#cash-drawer-input").value = rupiah(n);
    sorotQuick(root, n);
  };
  pasangKeypad(root, () => SH.modal, setel);
  pasangQuick(root, setel);
  $("#close-shift-modal").addEventListener("click", () => {
    root.hidden = true;
  });
  $("#start-shift-btn").addEventListener("click", async () => {
    const btn = $("#start-shift-btn");
    btn.disabled = true;
    $("#shift-error").hidden = true;
    try {
      const { error } = await sb.rpc("open_shift", { p_modal_awal: SH.modal });
      if (error) {
        $("#shift-error-text").textContent = pesanError(error);
        $("#shift-error").hidden = false;
        return;
      }
      const { data } = await sb.from("v_my_shift").select("*").maybeSingle();
      S.shift = data;
      perbaruiShift();
      root.hidden = true;
      toast("Shift dibuka. Selamat bertugas!");
    } finally {
      btn.disabled = false;
    }
  });
}

const TS = { uang: 0 };
async function bukaTutupShift() {
  if (!S.shift) return;
  const { count } = await sb
    .from("sales")
    .select("id", { count: "exact", head: true })
    .eq("shift_id", S.shift.id)
    .eq("status", "selesai");
  $("#close-subtitle").textContent =
    `Shift sejak ${jamDariIso(S.shift.dibuka_pada)} sampai ${jamWib()}`;
  $("#close-count").textContent = count ?? 0;
  $("#close-modal").textContent = rupiah(S.shift.modal_awal);
  TS.uang = 0;
  $("#physical-cash-input").value = "";
  $("#shift-notes").value = "";
  $("#close-shift-form").hidden = false;
  $("#close-shift-success").hidden = true;
  const e = $("#close-error");
  if (e) e.hidden = true;
  $("#shift-close-overlay").hidden = false;
  $("#physical-cash-input").focus();
}
function pasangShiftTutup() {
  const root = $("#shift-close-overlay"),
    inp = $("#physical-cash-input");
  inp.removeAttribute("readonly");
  inp.placeholder = "0";
  inp.inputMode = "numeric";
  inp.addEventListener("input", () => {
    TS.uang = ambilAngka(inp.value);
    inp.value = TS.uang ? angka(TS.uang) : "";
  });
  const tutup = () => {
    root.hidden = true;
  };
  $("#close-x").addEventListener("click", tutup);
  $("#close-cancel").addEventListener("click", tutup);
  $("#btn-close-shift").addEventListener("click", bukaTutupShift);
  $("#close-logout").addEventListener("click", keluar);
  $("#submit-close-shift").addEventListener("click", async () => {
    const btn = $("#submit-close-shift");
    if (!inp.value.trim()) {
      tampilErrorTutup("Isi jumlah uang fisik di laci");
      return;
    }
    btn.disabled = true;
    try {
      const { data, error } = await sb.rpc("close_shift", {
        p_kas_dihitung: TS.uang,
        p_catatan: $("#shift-notes").value.trim() || null,
      });
      if (error) {
        tampilErrorTutup(pesanError(error));
        return;
      }
      // Sengaja tidak menampilkan kas diharapkan / selisih kepada kasir
      $("#close-success-count").textContent =
        `${data.jumlah_transaksi} pesanan tercatat`;
      $("#close-thanks").textContent = `Terima kasih, ${S.profil.nama}`;
      $("#close-shift-form").hidden = true;
      $("#close-shift-success").hidden = false;
      S.shift = null;
    } finally {
      btn.disabled = false;
    }
  });
}
function tampilErrorTutup(msg) {
  let e = $("#close-error");
  if (!e) {
    e = document.createElement("p");
    e.id = "close-error";
    e.setAttribute("role", "alert");
    e.className =
      "font-label text-label-md text-status-error bg-status-error-surface rounded-md px-md py-sm";
    const b = $("#submit-close-shift");
    b.parentElement.parentElement.insertBefore(e, b.parentElement);
  }
  e.textContent = msg;
  e.hidden = false;
}

/* --------------------------------------------------------------- interaksi */
function renderMember() {
  $("#member-chip-text").textContent = S.member
    ? `${S.member.nama} - ${S.member.poin} poin`
    : "Tambah Member";
  $("#member-chip-icon").textContent = S.member ? "person" : "person_add";
}
function pasangUmum() {
  $('nav[aria-label="Kategori menu"]').addEventListener("click", (e) => {
    const b = e.target.closest("[data-category]");
    if (!b) return;
    S.katAktif = b.dataset.category;
    renderKategori();
    renderGrid();
  });
  $("#product-search").addEventListener("input", (e) => {
    S.cari = e.target.value;
    renderGrid();
  });
  $("#product-grid").addEventListener("click", (e) => {
    const card = e.target.closest("[data-product-card]");
    if (!card) return;
    const btn = card.querySelector("[data-add-item]");
    if (btn && btn.disabled) return;
    const m = S.menu.find((x) => x.id === Number(card.dataset.id));
    if (m) bukaVarian(m);
  });
  $("#cart-items").addEventListener("click", (e) => {
    const row = e.target.closest("[data-cart-row]");
    if (!row) return;
    const l = S.keranjang.find((x) => x.key === row.dataset.key);
    if (!l) return;
    if (e.target.closest("[data-qty-inc]")) {
      if (bolehTambah(l.menu, 1)) l.qty++;
    } else if (e.target.closest("[data-qty-dec]")) {
      if (l.qty > 1) l.qty--;
    } else if (e.target.closest("[data-remove-item]"))
      S.keranjang = S.keranjang.filter((x) => x !== l);
    else return;
    renderKeranjang();
  });
  $$("[data-order-type]").forEach((b) =>
    b.addEventListener("click", () => {
      S.tipe = b.dataset.orderType === "Dine-in" ? "dine_in" : "take_away";
      $$("[data-order-type]").forEach((x) => {
        const a = x === b;
        setAktif(
          x,
          a,
          ["bg-primary", "text-on-primary"],
          ["text-on-surface-muted", "hover:text-on-surface"],
        );
        x.setAttribute("aria-pressed", a);
      });
      $("#table-field-wrap").hidden = S.tipe !== "dine_in";
      renderKeranjang(); // biaya kemasan bergantung pada tipe order
    }),
  );
  $("#member-chip-btn").addEventListener("click", async () => {
    if (S.member) {
      S.member = null;
      renderMember();
      renderKeranjang();
      return;
    }
    const no = await tanyaTeks({
      judul: "Nomor Member",
      ket: "Masukkan nomor member pelanggan.",
      placeholder: "Contoh: M0001",
      tombol: "Cari",
    });
    if (!no) return;
    const { data, error } = await sb
      .from("members")
      .select("id,no_member,nama,poin")
      .eq("no_member", no.toUpperCase())
      .maybeSingle();
    if (error || !data) {
      toast("Member tidak ditemukan");
      return;
    }
    S.member = data;
    renderMember();
    renderKeranjang();
    toast(`Member: ${data.nama}`);
  });
  $("#member-new-btn").addEventListener("click", async () => {
    const ok = await dialogForm({
      judul: "Member Baru",
      tombol: "Daftarkan",
      isi:
        medan(
          "Nama",
          `<input name="nama" required maxlength="60" autocomplete="off" class="${KELAS_INPUT}"/>`,
        ) +
        medan(
          "Nomor telepon (opsional)",
          `<input name="telepon" type="tel" inputmode="tel" maxlength="20" autocomplete="off" class="${KELAS_INPUT}"/>`,
        ),
      kirim: async (f) => {
        const nama = f.elements.nama.value.trim();
        if (!nama) throw new Error("Nama member wajib diisi");
        const { data, error } = await sb.rpc("tambah_member", {
          p_nama: nama,
          p_telepon: f.elements.telepon.value.trim() || null,
        });
        if (error) throw error;
        S.member = {
          id: data.id,
          no_member: data.no_member,
          nama: data.nama,
          poin: data.poin,
        };
      },
    });
    if (!ok) return;
    renderMember();
    renderKeranjang();
    toast(`Member baru: ${S.member.nama} (${S.member.no_member})`);
  });
  $("#btn-hold").addEventListener("click", () =>
    toast("Fitur Tahan pesanan belum tersedia"),
  );
  $("#btn-settings").addEventListener("click", konfirmasiKeluar);
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    tutupVarian();
    if (!$("#payment-overlay").hidden) tutupBayar();
  });
}

/* ------------------------------------------------------------------- mulai */
function ambilTemplate() {
  const grid = $("#product-grid"),
    cards = $$("[data-product-card]", grid);
  S.tpl.card = cards[0].cloneNode(true);
  S.tpl.badge = cards[1].querySelector("span.absolute").cloneNode(true);
  const sisa = cards
    .map((c) =>
      $$("span", c).find((s) => /^Sisa \d+ porsi$/.test(s.textContent.trim())),
    )
    .find(Boolean);
  S.tpl.sisa = sisa.parentElement.cloneNode(true);
  S.tpl.chip = $("[data-category]").cloneNode(true);
  S.tpl.row = $("[data-cart-row]").cloneNode(true);
  S.tpl.promoRow = S.tpl.row.children[1].cloneNode(true);
  const secs = $$("#variant-sections > section");
  S.tpl.secSingle = secs[0].cloneNode(true);
  S.tpl.secMulti = secs[2].cloneNode(true);
  secs.slice(0, 3).forEach((x) => x.remove()); // bagian statis Stitch diganti bagian dinamis dari database
}

async function mulai() {
  S.profil = await wajibLogin();
  if (!S.profil) return;
  ambilTemplate();
  $("#low-stock-toast").hidden = true;
  avatarInisial($("#rail-avatar"), S.profil.nama);
  $("#back-admin").hidden = S.profil.role !== "admin"; // admin yang membuka layar kasir bisa kembali ke dasbor
  $("#greeting").textContent = `Hai, ${S.profil.nama}. Siap melayani pesanan?`;
  $("#rcpt-kasir").textContent =
    `[${S.profil.role === "admin" ? "Admin" : "Kasir"}] ${S.profil.nama}`;
  const tik = () => {
    $("#clock").textContent = jamWib();
    $("#rcpt-date").textContent = tanggalWib();
  };
  tik();
  setInterval(tik, 30000);
  pasangVarian();
  pasangBayar();
  pasangShiftBuka();
  pasangShiftTutup();
  pasangUmum();
  try {
    await muatData();
  } catch (e) {
    toast("Gagal memuat data: " + pesanError(e), 6000);
    console.error(e);
    return;
  }
  $("#rcpt-no").textContent = "Pesanan baru";
  renderKategori();
  renderGrid();
  renderKeranjang();
  renderMember();
  perbaruiShift();
  if (S.profil.role === "kasir" && !S.shift && wajibShift())
    bukaShiftModal(true);
  document.body.dataset.siap = "1";
}
mulai();
