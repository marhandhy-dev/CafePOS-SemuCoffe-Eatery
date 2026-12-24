import {
  mulaiAdmin,
  rentang,
  geser,
  tglPanjang,
  rpc,
  ambil,
  sb,
  rupiah,
  rupiahPendek,
  persen,
  fcKategori,
  bertanda,
  kelompokChip,
  setSaklar,
  isiDaftar,
  tampilGalat,
  $,
  $$,
} from "../lib/admin.js";
import { angka } from "../lib/format.js";

const SVGNS = "http://www.w3.org/2000/svg";
let R = rentang("hari");

function badge(idKpi, teks, naik) {
  const b = $(`#${idKpi}`).closest("article").querySelectorAll("div > span")[1];
  if (!b) return;
  b.textContent = teks;
  b.hidden = !teks;
  b.classList.toggle("text-status-success-text", naik !== false);
  b.classList.toggle("text-status-error", naik === false);
}
const selisihPersen = (a, b) => (b > 0 ? ((a - b) / b) * 100 : null);

/** per: nilai tiap titik; label(i): teks sumbu X; ket(i): teks puncak. Hari ini = 24 jam, 7 hari / bulan = satu titik per tanggal. */
function gambarGrafik(per, label, ket, satuan) {
  const svg = $('svg[aria-label="Grafik penjualan per jam"]');
  [...svg.children].forEach((c) => {
    if (c.tagName.toLowerCase() !== "defs") c.remove();
  });
  const n = per.length;
  const maks = Math.max(...per, 1),
    langkah = 10 ** Math.floor(Math.log10(maks)),
    atas = Math.ceil(maks / langkah) * langkah;
  const X = (i) => 56 + (i + 0.5) * (448 / n),
    Y = (v) => 150 - (v / atas) * 126;
  const el = (t, a, txt) => {
    const e = document.createElementNS(SVGNS, t);
    for (const k in a) e.setAttribute(k, a[k]);
    if (txt != null) e.textContent = txt;
    svg.appendChild(e);
    return e;
  };
  [0.25, 0.5, 0.75, 1].forEach((f) => {
    const y = Y(atas * f);
    el("line", {
      x1: 56,
      x2: 504,
      y1: y,
      y2: y,
      stroke: "#E2E2E3",
      "stroke-dasharray": "4 4",
    });
    el(
      "text",
      {
        x: 0,
        y: y + 4,
        fill: "#5D5E60",
        "font-family": "Inter, sans-serif",
        "font-size": 11,
      },
      rupiahPendek(atas * f),
    );
  });
  el("line", { x1: 56, x2: 504, y1: 150, y2: 150, stroke: "#E2E2E3" });
  const pts = per.map((v, i) => [X(i), Y(v)]);
  el("path", {
    d: `M ${pts.map((p) => p.join(" ")).join(" L ")} L ${X(n - 1)} 150 L ${X(0)} 150 Z`,
    fill: "url(#salesGrad)",
  });
  el("path", {
    d: `M ${pts.map((p) => p.join(" ")).join(" L ")}`,
    fill: "none",
    stroke: "#111111",
    "stroke-width": 2.5,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  });
  per.forEach((v, i) => {
    if (v > 0)
      el("circle", {
        cx: X(i),
        cy: Y(v),
        r: n > 24 ? 2.5 : 3.5,
        fill: "#FFFFFF",
        stroke: "#111111",
        "stroke-width": 2,
      });
  });
  const tanda =
    n <= 7
      ? per.map((_, i) => i)
      : [0, 1, 2, 3, 4].map((k) => Math.round((k * (n - 1)) / 4));
  [...new Set(tanda)].forEach((i) =>
    el(
      "text",
      {
        x: X(i),
        y: 170,
        fill: "#5D5E60",
        "font-family": "Inter, sans-serif",
        "font-size": 11,
        "text-anchor": "middle",
      },
      label(i),
    ),
  );
  const puncak = per.indexOf(Math.max(...per));
  const kartu = svg.closest("article");
  kartu.querySelector("h2").textContent =
    `Penjualan per ${satuan === "jam" ? "Jam" : "Hari"}`;
  kartu.querySelector("div > span").textContent =
    Math.max(...per) > 0
      ? `Puncak ${ket(puncak)} • ${rupiah(per[puncak])}/${satuan}`
      : "Belum ada penjualan";
}

let urutan = 0;
async function muat() {
  const saya = ++urutan;
  const harian = R.hari > 1;
  const [lr, lrPrev, kas, jam, menu, bahan, promo, set] = await Promise.all([
    rpc("report_laba_rugi", { p_from: R.dari, p_to: R.sampai }),
    rpc("report_laba_rugi", { p_from: R.dariPrev, p_to: R.sampaiPrev }),
    rpc("report_arus_kas", { p_from: R.dari, p_to: R.sampai }),
    harian
      ? rpc("report_penjualan_harian", { p_from: R.dari, p_to: R.sampai })
      : rpc("report_jam_sibuk", { p_from: R.dari, p_to: R.sampai }),
    rpc("report_kinerja_menu", { p_from: R.dari, p_to: R.sampai, p_limit: 5 }),
    ambil(sb.from("v_bahan_menipis").select("*").order("nama")),
    ambil(
      sb
        .from("promotions")
        .select("id,nama,aktif,jam_mulai,jam_selesai,hari_berlaku,cakupan")
        .order("prioritas", { ascending: false }),
    ),
    ambil(
      sb
        .from("settings")
        .select("kunci,nilai")
        .in("kunci", ["target_food_cost"]),
    ),
  ]);
  if (saya !== urutan) return; // abaikan hasil lama bila chip diganti cepat
  const a = lr[0],
    b = lrPrev[0],
    k = kas[0];
  const target = Number(
    set.find((s) => s.kunci === "target_food_cost")?.nilai ?? 35,
  );
  $("#kpi-penjualan").textContent = rupiah(a.penjualan_neto);
  const dp = selisihPersen(Number(a.penjualan_neto), Number(b.penjualan_neto));
  badge(
    "kpi-penjualan",
    dp == null ? "" : `${dp >= 0 ? "+" : ""}${persen(dp)} vs lalu`,
    dp == null || dp >= 0,
  );
  $("#kpi-transaksi").textContent = angka(a.jumlah_transaksi);
  const dt = Number(a.jumlah_transaksi) - Number(b.jumlah_transaksi);
  badge("kpi-transaksi", `${dt >= 0 ? "+" : ""}${dt} vs lalu`, dt >= 0);
  $("#kpi-laba").textContent = fcKategori(Number(a.food_cost_pct), target);
  badge("kpi-laba", "", Number(a.food_cost_pct) <= target);
  $("#kpi-saldo").textContent = rupiah(k.saldo_akhir);
  badge(
    "kpi-saldo",
    bertanda(Number(k.kas_masuk) - Number(k.kas_keluar)),
    Number(k.kas_masuk) >= Number(k.kas_keluar),
  );
  if (harian) {
    const nilai = new Map(
      jam.map((r) => [r.tanggal, Number(r.penjualan_neto)]),
    );
    const tgl = Array.from({ length: R.hari }, (_, i) => geser(R.dari, i));
    const pendek = (i) => tglPanjang(tgl[i]).slice(0, 6);
    gambarGrafik(
      tgl.map((t) => nilai.get(t) || 0),
      pendek,
      pendek,
      "hari",
    );
  } else {
    const per = Array(24).fill(0);
    jam.forEach((r) => {
      per[r.jam] = Number(r.penjualan_neto);
    });
    const j = (i) => `${String(i).padStart(2, "0")}.00`;
    gambarGrafik(per, j, j, "jam");
  }

  // menu terlaris
  const wadah = $$("h2")
    .find((h) => h.textContent.trim() === "Menu Terlaris")
    .closest("article");
  const daftar = wadah.querySelector("div.flex-col.gap-md");
  const tpl = daftar.firstElementChild.cloneNode(true);
  const maksQty = Math.max(...menu.map((m) => Number(m.qty)), 1);
  daftar.innerHTML = "";
  if (!menu.length)
    daftar.insertAdjacentHTML(
      "beforeend",
      '<p class="font-body text-body-sm text-on-surface-muted">Belum ada penjualan pada periode ini.</p>',
    );
  menu.forEach((m, i) => {
    const r = tpl.cloneNode(true);
    const [n, q] = r.querySelectorAll("span");
    n.textContent = `${i + 1}. ${m.nama}`;
    q.textContent = `${angka(m.qty)} porsi`;
    r.querySelector(".bg-primary").style.width =
      `${Math.max(4, (Number(m.qty) / maksQty) * 100)}%`;
    r.querySelector(".bg-primary").classList.remove("w-[92%]");
    daftar.appendChild(r);
  });
  wadah.querySelector("div > span").textContent =
    R.dari === R.sampai
      ? "Terjual hari ini"
      : `Terjual ${R.dari.slice(5)} s.d. ${R.sampai.slice(5)}`;

  // bahan menipis
  const aBahan = $$("h2")
    .find((h) => h.textContent.trim() === "Bahan Menipis")
    .closest("article");
  const lBahan = aBahan.querySelector("div.flex-col.gap-sm");
  aBahan.querySelector("h2").parentElement.querySelector("span").textContent =
    `${bahan.length} bahan`;
  if (!aBahan._tpl) aBahan._tpl = lBahan.firstElementChild.cloneNode(true);
  lBahan.innerHTML = "";
  if (!bahan.length)
    lBahan.insertAdjacentHTML(
      "beforeend",
      '<p class="font-body text-body-sm text-on-surface-muted">Semua bahan masih aman.</p>',
    );
  bahan.slice(0, 5).forEach((b) => {
    const r = aBahan._tpl.cloneNode(true);
    const [n, s] = r.querySelectorAll("span.font-label, span.font-body");
    n.textContent = b.nama;
    s.textContent = `Sisa ${angka(b.stok)} ${b.satuan}, Min ${angka(b.stok_min)}`;
    r.querySelector(".restock-btn").addEventListener("click", () => {
      location.href = `admin-bahan.html?isi=${b.id}`;
    });
    lBahan.appendChild(r);
  });

  // promo aktif
  const aPromo = $$("h2")
    .find((h) => h.textContent.trim() === "Promo Aktif")
    .closest("article");
  const lPromo = aPromo.querySelector("div.flex-col.gap-sm");
  if (!aPromo._tpl) aPromo._tpl = lPromo.firstElementChild.cloneNode(true);
  lPromo.innerHTML = "";
  aPromo.querySelector("h2").parentElement.querySelector("span").textContent =
    `${promo.filter((p) => p.aktif).length} berjalan`;
  const jamTeks = (p) =>
    p.jam_mulai && p.jam_selesai
      ? `${p.jam_mulai.slice(0, 5).replace(":", ".")} - ${p.jam_selesai.slice(0, 5).replace(":", ".")} WIB`
      : "Sepanjang hari";
  promo.slice(0, 5).forEach((p) => {
    const r = aPromo._tpl.cloneNode(true);
    const [n, s] = r.querySelectorAll("span.font-label, span.font-body");
    n.textContent = p.nama;
    s.textContent = jamTeks(p);
    const t = r.querySelector(".promo-toggle");
    t.setAttribute("aria-label", `Aktifkan promo ${p.nama}`);
    setSaklar(t, p.aktif);
    t.addEventListener("click", async () => {
      const baru = t.getAttribute("aria-checked") !== "true";
      setSaklar(t, baru);
      const { error } = await sb
        .from("promotions")
        .update({ aktif: baru })
        .eq("id", p.id);
      if (error) {
        setSaklar(t, !baru);
        tampilGalat(error);
      } else
        aPromo
          .querySelector("h2")
          .parentElement.querySelector("span").textContent =
          `${$$(".promo-toggle", lPromo).filter((x) => x.getAttribute("aria-checked") === "true").length} berjalan`;
    });
    lPromo.appendChild(r);
  });
}

async function mulai() {
  const profil = await mulaiAdmin();
  if (!profil) return;
  $("#adm-judul").textContent =
    `Hai, ${profil.nama}. Berikut kondisi kafe hari ini.`;
  kelompokChip(
    $$("[data-range]"),
    async (c) => {
      R = rentang(c.dataset.range);
      $("#adm-judul").textContent =
        c.dataset.range === "hari"
          ? `Hai, ${profil.nama}. Berikut kondisi kafe hari ini.`
          : `Hai, ${profil.nama}. Berikut kondisi kafe ${c.dataset.range === "7hari" ? "7 hari terakhir" : "bulan ini"}.`;
      try {
        await muat();
      } catch (e) {
        tampilGalat(e);
      }
    },
    0,
  );
  try {
    await muat();
  } catch (e) {
    tampilGalat(e);
  }
  document.body.dataset.siap = "1";
}
mulai();
