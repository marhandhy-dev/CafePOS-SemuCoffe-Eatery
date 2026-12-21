import {
  mulaiAdmin,
  sb,
  ambil,
  esc,
  desimal,
  rupiah,
  hariIni,
  kelompokChip,
  setSaklar,
  pesanError,
  tampilGalat,
  toast,
  $,
  $$,
} from "../lib/admin.js";
import { bagianJakarta } from "../lib/format.js";
import { hitungPromo, promoBerlaku, ringkasAturan } from "../lib/promo.js";

// Form promo (baru atau ubah ?id=). Tulis langsung ke promotions dan promotion_targets (RLS: hanya admin).
// Mesin simulasi memakai hitungPromo yang sama dengan layar kasir.
const IN =
  "w-full min-h-[44px] px-md rounded-md bg-surface-container-low border border-outline-subtle font-body text-body-md text-on-surface tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none";
const INR = IN.replace("px-md", "pl-xl pr-md"),
  INP = IN.replace("px-md", "pl-md pr-10"),
  INT = IN.replace(" tabular-nums", "");
const CHIP_ON = "bg-primary text-on-primary",
  CHIP_OFF = "bg-surface-canvas text-on-surface hover:bg-surface-tile";
const CHIP = "min-h-[36px] px-sm rounded-full font-label text-label-sm";
const fld = (label, inner) =>
  `<label class="flex flex-col gap-xs"><span class="font-label text-label-sm text-on-surface-muted">${label}</span>${inner}</label>`;
const rpf = (id) =>
  `<div class="relative flex items-center"><span class="absolute left-md font-label text-label-md text-on-surface-muted pointer-events-none">Rp</span><input class="${INR}" id="${id}" inputmode="decimal" min="1" step="any" type="number"/></div>`;
const pct = (id) =>
  `<div class="relative flex items-center"><input class="${INP}" id="${id}" inputmode="decimal" min="1" max="100" step="any" type="number"/><span class="absolute right-md font-label text-label-md text-on-surface-muted pointer-events-none">%</span></div>`;
const int = (id) =>
  `<input class="${IN}" id="${id}" inputmode="numeric" min="1" step="1" type="number"/>`;
const ATURAN = {
  diskon_persen: () => fld("Persen diskon", pct("pf-persen")),
  potongan_nominal: () =>
    `<div class="grid grid-cols-2 gap-sm">${fld("Nominal potongan", rpf("pf-nominal"))}${fld("Berlaku per", `<select class="${INT}" id="pf-per"><option value="item">Item</option><option value="transaksi">Transaksi</option></select>`)}</div>`,
  beli_x_gratis_y: () =>
    `<div class="grid grid-cols-2 gap-sm">${fld("Beli (jumlah)", int("pf-beli"))}${fld("Gratis (jumlah)", int("pf-gratis"))}</div>`,
  harga_member: () => fld("Harga khusus (per item)", rpf("pf-harga")),
  bundling: () =>
    `${fld("Harga paket", rpf("pf-paket"))}<div class="flex flex-col gap-xs" id="pf-pemicu"></div><button class="self-start min-h-[36px] px-md rounded-full bg-surface-tile text-on-surface font-label text-label-sm hover:bg-surface-container-high" id="pf-pemicu-tambah" type="button">+ Tambah menu paket</button>`,
  min_belanja: () =>
    `${fld("Minimal belanja", rpf("pf-min"))}<div class="grid grid-cols-2 gap-sm">${fld("Hadiah", `<select class="${INT}" id="pf-hadiah-jenis"><option value="potongan">Potongan (Rp)</option><option value="persen">Diskon (%)</option></select>`)}${fld("Nilai hadiah", `<input class="${IN}" id="pf-hadiah" inputmode="decimal" min="1" step="any" type="number"/>`)}</div>`,
};
const F = {
  tipe: "diskon_persen",
  cakupan: "produk",
  target: "semua",
  ids: new Set(),
  hari: new Set([0, 1, 2, 3, 4, 5, 6]),
  prio: 0,
  id: null,
  lama: [],
  sentuh: false,
  muat: false,
};
let M = [],
  K = [],
  resep = [],
  bahan = [];
const menuBy = (id) => M.find((m) => m.id === Number(id));
const v = (id) => $(id).value;

/* ------------------------------------------------------------------ baca form */
const scopeTampil = () =>
  ["diskon_persen", "beli_x_gratis_y", "harga_member"].includes(F.tipe) ||
  (F.tipe === "potongan_nominal" && v("#pf-per") !== "transaksi");
function bacaForm() {
  const n = (id) => Number(v(id)),
    wajib = (ok, pesan) => {
      if (!ok) throw new Error(pesan);
    };
  let params = {},
    cakupan = scopeTampil() ? F.cakupan : "semua",
    targets = [];
  switch (F.tipe) {
    case "diskon_persen":
      wajib(
        n("#pf-persen") >= 1 && n("#pf-persen") <= 100,
        "Persen harus antara 1 dan 100",
      );
      params = { persen: n("#pf-persen") };
      break;
    case "potongan_nominal":
      wajib(n("#pf-nominal") > 0, "Nominal potongan harus lebih dari nol");
      params = { nominal: n("#pf-nominal"), per: v("#pf-per") };
      break;
    case "beli_x_gratis_y":
      wajib(
        Number.isInteger(n("#pf-beli")) &&
          n("#pf-beli") >= 1 &&
          Number.isInteger(n("#pf-gratis")) &&
          n("#pf-gratis") >= 1,
        "Isi jumlah beli dan gratis (bilangan bulat, minimal 1)",
      );
      params = { beli: n("#pf-beli"), gratis: n("#pf-gratis") };
      break;
    case "harga_member":
      wajib(n("#pf-harga") > 0, "Harga khusus harus lebih dari nol");
      params = { harga: n("#pf-harga") };
      break;
    case "bundling": {
      wajib(n("#pf-paket") > 0, "Harga paket harus lebih dari nol");
      const baris = $$("[data-pemicu]").map((r) => ({
        menu_item_id: Number(r.querySelector("select").value),
        qty: Number(r.querySelector("input").value),
      }));
      wajib(
        baris.length >= 2 &&
          baris.every(
            (b) => b.menu_item_id && Number.isInteger(b.qty) && b.qty >= 1,
          ),
        "Paket butuh minimal 2 menu dengan jumlah valid",
      );
      wajib(
        new Set(baris.map((b) => b.menu_item_id)).size === baris.length,
        "Menu dalam paket tidak boleh sama",
      );
      params = { harga_paket: n("#pf-paket") };
      cakupan = "produk";
      targets = baris.map((b) => ({ ...b, peran: "pemicu" }));
      break;
    }
    case "min_belanja": {
      wajib(n("#pf-min") > 0, "Minimal belanja harus lebih dari nol");
      const jenis = v("#pf-hadiah-jenis"),
        nilai = n("#pf-hadiah");
      wajib(
        jenis === "persen" ? nilai >= 1 && nilai <= 100 : nilai > 0,
        jenis === "persen"
          ? "Persen hadiah harus antara 1 dan 100"
          : "Nominal hadiah harus lebih dari nol",
      );
      params = {
        min: n("#pf-min"),
        hadiah:
          jenis === "persen"
            ? { jenis, persen: nilai }
            : { jenis, nominal: nilai },
      };
      break;
    }
  }
  if (F.tipe !== "bundling" && cakupan !== "semua") {
    wajib(
      F.ids.size > 0,
      cakupan === "kategori"
        ? "Pilih minimal satu kategori"
        : "Pilih minimal satu menu",
    );
    targets = [...F.ids].map((id) => ({
      [cakupan === "kategori" ? "category_id" : "menu_item_id"]: id,
      peran: "target",
      qty: 1,
    }));
  }
  wajib(v("#pf-mulai"), "Tanggal mulai wajib diisi");
  const jm = v("#pf-jam-mulai"),
    js = v("#pf-jam-selesai");
  wajib(
    !!jm === !!js,
    "Isi jam mulai dan jam selesai, atau kosongkan keduanya",
  );
  wajib(jm !== js || !jm, "Jam mulai dan jam selesai tidak boleh sama");
  wajib(F.hari.size > 0, "Pilih minimal satu hari berlaku");
  const mulai = new Date(`${v("#pf-mulai")}T00:00:00+07:00`).toISOString(),
    selesai = v("#pf-selesai")
      ? new Date(`${v("#pf-selesai")}T23:59:59+07:00`).toISOString()
      : null;
  wajib(
    !selesai || selesai > mulai,
    "Tanggal selesai tidak boleh sebelum tanggal mulai",
  );
  const row = {
    tipe: F.tipe,
    cakupan,
    target: F.target,
    params,
    mulai,
    selesai,
    hari_berlaku: F.hari.size === 7 ? null : [...F.hari].sort(),
    jam_mulai: jm || null,
    jam_selesai: js || null,
    prioritas: F.prio,
  };
  return { row, targets };
}

/* ------------------------------------------------------------------ tampilan aturan */
function renderAturan() {
  $("#pf-aturan").innerHTML = ATURAN[F.tipe]();
  if (F.tipe === "bundling") {
    tambahPemicu();
    tambahPemicu();
  }
}
function tambahPemicu(id = "", qty = 1) {
  const r = document.createElement("div");
  r.dataset.pemicu = "";
  r.className = "grid grid-cols-[1fr_72px_40px] gap-sm items-center";
  r.innerHTML = `<select aria-label="Menu paket" class="${INT}">${M.map((m) => `<option value="${m.id}">${esc(m.nama)}</option>`).join("")}</select><input aria-label="Jumlah" class="${IN}" min="1" step="1" type="number" value="${qty}"/><button aria-label="Hapus menu paket" class="inline-flex items-center justify-center w-10 h-10 rounded-full hover:bg-surface-container-high" type="button"><span aria-hidden="true" class="material-symbols-outlined text-[18px]">close</span></button>`;
  if (id) r.querySelector("select").value = String(id);
  r.querySelector("button").addEventListener("click", () => {
    r.remove();
    update();
  });
  $("#pf-pemicu").appendChild(r);
}
function renderScope() {
  const tampil = scopeTampil();
  $("#pf-cakupan-box").hidden = !tampil;
  const wadah = $("#pf-target-list"),
    daftar = F.cakupan === "kategori" ? K : F.cakupan === "produk" ? M : [];
  wadah.hidden = !tampil || F.cakupan === "semua";
  wadah.innerHTML = daftar
    .map(
      (x) =>
        `<button aria-pressed="${F.ids.has(x.id)}" class="${CHIP} ${F.ids.has(x.id) ? CHIP_ON : CHIP_OFF}" data-id="${x.id}" type="button">${esc(x.nama)}</button>`,
    )
    .join("");
}
function namaAuto(row) {
  const nm = row.cakupan === "kategori" ? K : M,
    kd = row.cakupan === "kategori" ? "category_id" : "menu_item_id";
  const sasaran =
    row.cakupan === "semua" || F.tipe === "bundling"
      ? ""
      : " " +
        [...F.ids]
          .map((id) => (nm.find((x) => x.id === id) || {}).nama)
          .filter(Boolean)
          .slice(0, 2)
          .join(", ");
  return (ringkasAturan(row) + sasaran).slice(0, 80);
}

/* ------------------------------------------------------------------ simulasi */
function simPesan(teks) {
  $("#sim-status").textContent = teks;
  $("#sim-lines").innerHTML = "";
  $("#sim-promo-rows").innerHTML = "";
  $("#sim-subtotal").textContent = $("#sim-total").textContent = "–";
  $("#sim-ingredients").innerHTML = "";
}
function simulasi() {
  let hasilForm;
  try {
    hasilForm = bacaForm();
  } catch (e) {
    return simPesan("Lengkapi aturan: " + e.message);
  }
  if (!M.length) return simPesan("Belum ada menu aktif");
  const { row, targets } = hasilForm;
  const promo = {
    ...row,
    id: 0,
    nama: v("#pf-nama").trim() || "Promo ini",
    aktif: true,
    mulai: "1970-01-01T00:00:00Z",
    selesai: null,
    promotion_targets: targets,
  };
  const jam = v("#sim-jam") || "00:00",
    ctx = {
      now: new Date(),
      dow: Number(v("#sim-hari")),
      menit: Number(jam.split(":")[0]) * 60 + Number(jam.split(":")[1]),
      punyaMember: $("#sim-member").checked,
    };
  const keranjang = [
    [v("#sim-menu1"), Number(v("#sim-qty1"))],
    [v("#sim-menu2"), Number(v("#sim-qty2"))],
  ]
    .filter(([id, q]) => id && q >= 1)
    .map(([id, q]) => ({ m: menuBy(id), qty: Math.floor(q) }));
  const lines = keranjang.map((k) => ({
    menu_item_id: k.m.id,
    category_id: k.m.category_id,
    harga_dasar: Number(k.m.harga_jual),
    unit: Number(k.m.harga_jual),
    qty: k.qty,
  }));
  const berlaku = promoBerlaku(promo, ctx),
    hasil = hitungPromo(lines, [promo], ctx);
  const st = $("#sim-status");
  st.textContent = berlaku
    ? "Promo berlaku pada hari, jam, dan pelanggan ini"
    : "Promo tidak berlaku pada hari, jam, atau pelanggan ini";
  st.className = `inline-flex self-start items-center px-sm py-xs rounded-full font-label text-label-sm leading-none ${berlaku ? "bg-status-success-text text-on-primary" : "bg-surface-canvas text-on-surface"}`;
  let sub = 0,
    potong = 0;
  $("#sim-lines").innerHTML = lines
    .map((l, i) => {
      const kotor = l.unit * l.qty,
        h = hasil.lines[i];
      sub += kotor;
      potong += h.diskon;
      return (
        `<div class="flex justify-between gap-sm"><span class="font-label text-label-md text-on-surface">${esc(keranjang[i].m.nama)} <span class="text-on-surface-muted">x${l.qty}</span></span><span class="font-label text-label-md tabular-nums">${rupiah(kotor)}</span></div>` +
        (h.diskon > 0
          ? `<div class="flex justify-between gap-sm text-status-success-text"><span class="font-body text-body-sm pl-sm">${esc(h.promo_nama)}${h.qty_gratis ? ` (${h.qty_gratis} gratis)` : ""}</span><span class="font-label text-label-sm tabular-nums">-${rupiah(h.diskon)}</span></div>`
          : "")
      );
    })
    .join("");
  $("#sim-promo-rows").innerHTML =
    hasil.cart
      .map((c) => {
        potong += c.nilai;
        return `<div class="flex justify-between gap-sm text-status-success-text"><span class="font-body text-body-md">${esc(c.nama)}</span><span class="font-label text-label-md tabular-nums">-${rupiah(c.nilai)}</span></div>`;
      })
      .join("") ||
    (potong === 0
      ? '<p class="font-body text-body-sm text-on-surface-muted">Promo tidak memberi potongan pada keranjang ini.</p>'
      : "");
  $("#sim-subtotal").textContent = rupiah(sub);
  $("#sim-total").textContent = rupiah(sub - potong);
  const pakai = new Map();
  keranjang.forEach((k) =>
    resep
      .filter((r) => r.menu_item_id === k.m.id)
      .forEach((r) =>
        pakai.set(
          r.ingredient_id,
          (pakai.get(r.ingredient_id) || 0) + Number(r.qty) * k.qty,
        ),
      ),
  );
  $("#sim-ingredients").innerHTML = [...pakai]
    .map(([id, q]) => {
      const b = bahan.find((x) => x.id === id);
      return b
        ? `<div class="flex items-center justify-between gap-xs"><span class="font-body text-body-sm">${esc(b.nama)}</span><span class="font-label text-label-sm text-on-surface tabular-nums">${desimal(q)} ${esc(b.satuan)}</span></div>`
        : "";
    })
    .join("");
}
function selaraskanSim() {
  if (F.muat) return;
  if (F.target === "member") $("#sim-member").checked = true;
  if (v("#pf-jam-mulai")) $("#sim-jam").value = v("#pf-jam-mulai");
  if (!F.hari.has(Number(v("#sim-hari"))) && F.hari.size)
    $("#sim-hari").value = String(
      [1, 2, 3, 4, 5, 6, 0].find((d) => F.hari.has(d)),
    );
}

function update() {
  if (F.muat) return;
  $("#pf-galat").hidden = true;
  renderScopeKeepList();
  let helper = "";
  try {
    const { row } = bacaForm();
    helper = ringkasAturan(row);
    if (!F.sentuh) $("#pf-nama").value = namaAuto(row);
  } catch {
    /* aturan belum lengkap */
  }
  $("#rule-helper").textContent = helper || "Isi aturan promo";
  simulasi();
}
const renderScopeKeepList = () => {
  const tampil = scopeTampil();
  $("#pf-cakupan-box").hidden = !tampil;
  $("#pf-target-list").hidden = !tampil || F.cakupan === "semua";
};

/* ------------------------------------------------------------------ simpan */
async function simpan(e) {
  e.preventDefault();
  const galat = $("#pf-galat"),
    tombol = $("#pf-simpan");
  galat.hidden = true;
  tombol.disabled = true;
  try {
    const nama = v("#pf-nama").trim();
    if (!nama) throw new Error("Nama promo wajib diisi");
    const { row, targets } = bacaForm();
    const data = {
      ...row,
      nama,
      deskripsi: v("#pf-desk").trim() || null,
      aktif: $("#active-switch").getAttribute("aria-checked") === "true",
    };
    const sisip = (id) =>
      targets.length
        ? sb
            .from("promotion_targets")
            .insert(targets.map((t) => ({ promotion_id: id, ...t })))
        : { error: null };
    if (F.id) {
      const u = await sb.from("promotions").update(data).eq("id", F.id);
      if (u.error) throw u.error;
      const d = await sb
        .from("promotion_targets")
        .delete()
        .eq("promotion_id", F.id);
      if (d.error) throw d.error;
      const i = await sisip(F.id);
      if (i.error) {
        if (F.lama.length)
          await sb
            .from("promotion_targets")
            .insert(F.lama.map(({ id, ...t }) => t));
        throw i.error;
      }
    } else {
      const {
        data: { session },
      } = await sb.auth.getSession();
      const c = await sb
        .from("promotions")
        .insert({ ...data, created_by: session ? session.user.id : null })
        .select("id")
        .single();
      if (c.error) throw c.error;
      const i = await sisip(c.data.id);
      if (i.error) {
        await sb.from("promotions").delete().eq("id", c.data.id);
        throw i.error;
      }
    }
    toast("Promo disimpan");
    setTimeout(() => {
      location.href = "admin-promo.html";
    }, 600);
  } catch (err) {
    galat.textContent = pesanError(err);
    galat.hidden = false;
    tombol.disabled = false;
  }
}

/* ------------------------------------------------------------------ isi form saat ubah */
const tglIso = (iso) => {
  const b = bagianJakarta(new Date(iso));
  return `${b.y}-${String(b.m).padStart(2, "0")}-${String(b.d).padStart(2, "0")}`;
};
function isiForm(p, gTipe, gCak, gTarget) {
  F.muat = true;
  F.id = p.id;
  F.sentuh = true;
  F.lama = p.promotion_targets || [];
  const prm = p.params || {},
    set = (id, x) => {
      $(id).value = x ?? "";
    };
  gTipe.pilih(
    [
      "diskon_persen",
      "potongan_nominal",
      "beli_x_gratis_y",
      "harga_member",
      "bundling",
      "min_belanja",
    ].indexOf(p.tipe),
  );
  gCak.pilih(["produk", "kategori", "semua"].indexOf(p.cakupan));
  gTarget.pilih(p.target === "member" ? 1 : 0);
  set("#pf-nama", p.nama);
  set("#pf-desk", p.deskripsi);
  if (p.tipe === "diskon_persen") set("#pf-persen", prm.persen);
  if (p.tipe === "potongan_nominal") {
    set("#pf-nominal", prm.nominal);
    set("#pf-per", prm.per || "item");
  }
  if (p.tipe === "beli_x_gratis_y") {
    set("#pf-beli", prm.beli);
    set("#pf-gratis", prm.gratis);
  }
  if (p.tipe === "harga_member") set("#pf-harga", prm.harga);
  if (p.tipe === "bundling") {
    set("#pf-paket", prm.harga_paket);
    $("#pf-pemicu").innerHTML = "";
    F.lama
      .filter((t) => t.peran === "pemicu")
      .forEach((t) => tambahPemicu(t.menu_item_id, t.qty));
  }
  if (p.tipe === "min_belanja") {
    set("#pf-min", prm.min);
    set("#pf-hadiah-jenis", prm.hadiah?.jenis);
    set(
      "#pf-hadiah",
      prm.hadiah?.jenis === "persen" ? prm.hadiah.persen : prm.hadiah?.nominal,
    );
  }
  F.ids = new Set(
    F.lama
      .filter((t) => (t.peran || "target") === "target")
      .map((t) => t.menu_item_id ?? t.category_id),
  );
  F.hari = new Set(
    Array.isArray(p.hari_berlaku) && p.hari_berlaku.length
      ? p.hari_berlaku
      : [0, 1, 2, 3, 4, 5, 6],
  );
  $$("#pf-hari .day-chip").forEach((c) => cekHari(c));
  set("#pf-mulai", tglIso(p.mulai));
  set("#pf-selesai", p.selesai ? tglIso(p.selesai) : "");
  set("#pf-jam-mulai", p.jam_mulai ? String(p.jam_mulai).slice(0, 5) : "");
  set(
    "#pf-jam-selesai",
    p.jam_selesai ? String(p.jam_selesai).slice(0, 5) : "",
  );
  F.prio = p.prioritas;
  $("#prio-val").textContent = F.prio;
  setSaklar($("#active-switch"), p.aktif);
  $("#adm-judul").textContent = "Ubah Promo";
  document.title = "Ubah Promo";
  F.muat = false;
  renderScope();
  selaraskanSim();
  update();
}
function cekHari(c) {
  const on = F.hari.has(Number(c.dataset.d));
  c.className = `day-chip ${CHIP} ${on ? CHIP_ON : "bg-surface-tile text-on-surface"}`;
  c.setAttribute("aria-pressed", on);
}

/* ------------------------------------------------------------------ mulai */
mulaiAdmin().then(async (p) => {
  if (!p) return;
  try {
    const [mn, kt, rs, bh] = await Promise.all([
      ambil(
        sb
          .from("menu_items")
          .select("id,nama,category_id,harga_jual")
          .eq("aktif", true)
          .order("nama"),
      ),
      ambil(sb.from("categories").select("id,nama").order("urutan")),
      ambil(sb.from("recipes").select("menu_item_id,ingredient_id,qty")),
      ambil(sb.from("ingredients").select("id,nama,satuan")),
    ]);
    M = mn;
    K = kt;
    resep = rs;
    bahan = bh;
  } catch (e) {
    tampilGalat(e);
  }
  const opsiMenu = M.map(
    (m) => `<option value="${m.id}">${esc(m.nama)}</option>`,
  ).join("");
  $("#sim-menu1").innerHTML = opsiMenu;
  $("#sim-menu2").innerHTML =
    '<option value="">(tidak ada)</option>' + opsiMenu;
  const now = bagianJakarta();
  $("#sim-hari").value = String(now.dow);
  $("#sim-jam").value =
    `${String(now.hh).padStart(2, "0")}:${String(now.mm).padStart(2, "0")}`;
  $("#pf-mulai").value = hariIni();

  const gTipe = kelompokChip($$("#pf-tipe .type-tile"), (c) => {
    F.tipe = c.dataset.tipe;
    renderAturan();
    if (F.tipe === "harga_member" && !F.muat) gTarget.pilih(1);
    renderScope();
    selaraskanSim();
    update();
  });
  const gCak = kelompokChip($$("#pf-cakupan .scope-seg"), (c) => {
    F.cakupan = c.dataset.c;
    F.ids = new Set();
    renderScope();
    update();
  });
  const gTarget = kelompokChip($$("#pf-target .target-seg"), (c) => {
    F.target = c.dataset.t;
    selaraskanSim();
    update();
  });
  renderAturan();
  renderScope();

  $("#pf-target-list").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-id]");
    if (!b) return;
    const id = Number(b.dataset.id);
    F.ids.has(id) ? F.ids.delete(id) : F.ids.add(id);
    b.className = `${CHIP} ${F.ids.has(id) ? CHIP_ON : CHIP_OFF}`;
    b.setAttribute("aria-pressed", F.ids.has(id));
    update();
  });
  $("#pf-hari").addEventListener("click", (e) => {
    const c = e.target.closest(".day-chip");
    if (!c) return;
    const d = Number(c.dataset.d);
    F.hari.has(d) ? F.hari.delete(d) : F.hari.add(d);
    cekHari(c);
    selaraskanSim();
    update();
  });
  $$("#pf-hari .day-chip").forEach(cekHari);
  $("#prio-dec").addEventListener("click", () => {
    F.prio = Math.max(0, F.prio - 1);
    $("#prio-val").textContent = F.prio;
    update();
  });
  $("#prio-inc").addEventListener("click", () => {
    F.prio = Math.min(99, F.prio + 1);
    $("#prio-val").textContent = F.prio;
    update();
  });
  const sw = $("#active-switch");
  sw.addEventListener("click", () =>
    setSaklar(sw, sw.getAttribute("aria-checked") !== "true"),
  );
  $("#pf-nama").addEventListener("input", () => {
    F.sentuh = true;
  });
  $("#pf-form").addEventListener("input", (e) => {
    if (e.target.id === "pf-jam-mulai") selaraskanSim();
    update();
  });
  $("#pf-form").addEventListener("click", (e) => {
    if (e.target.closest("#pf-pemicu-tambah")) {
      tambahPemicu();
      update();
    }
  });
  [
    "#sim-hari",
    "#sim-jam",
    "#sim-member",
    "#sim-menu1",
    "#sim-menu2",
    "#sim-qty1",
    "#sim-qty2",
  ].forEach((s) => $(s).addEventListener("input", simulasi));
  $("#pf-form").addEventListener("submit", simpan);

  const id = new URLSearchParams(location.search).get("id");
  if (id) {
    try {
      isiForm(
        await ambil(
          sb
            .from("promotions")
            .select("*, promotion_targets(*)")
            .eq("id", id)
            .single(),
        ),
        gTipe,
        gCak,
        gTarget,
      );
    } catch (e) {
      toast("Promo tidak ditemukan", 5000);
    }
  } else update();
  document.body.dataset.siap = "1";
});
