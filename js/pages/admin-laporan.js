import {
  mulaiAdmin,
  rentang,
  rpc,
  ambil,
  sb,
  rupiah,
  rupiahPendek,
  persen,
  fcKategori,
  kurung,
  kelompokChip,
  tampilGalat,
  hariIni,
  awalBulan,
  geser,
  toast,
  $,
  $$,
} from "../lib/admin.js";
import { angka } from "../lib/format.js";

const SVGNS = "http://www.w3.org/2000/svg";
const pendek = (n) => rupiahPendek(n).replace("Rp ", "");
const tglPendek = (iso) => `${iso.slice(8)}/${iso.slice(5, 7)}`;
let P = { dari: awalBulan(hariIni()), sampai: hariIni() };
let D = {}; // data terakhir (untuk ekspor)

const artikel = (judul) =>
  $$("h2")
    .find((h) => h.textContent.trim() === judul)
    .closest("article, section");
const baris = (root, label) =>
  $$("span", root)
    .find((s) => s.textContent.trim() === label)
    .closest("div").lastElementChild;
const warnaNilai = (el, negatif) => {
  el.classList.toggle("text-status-success-text", !negatif);
  el.classList.toggle("text-status-error", negatif);
};

/* ---------------------------------------------------------------- laba rugi */
function isiLabaRugi(lr, beban, target) {
  const sec = artikel("Laporan Laba Rugi");
  baris(sec, "Penjualan Bruto").textContent = rupiah(lr.penjualan_bruto);
  baris(sec, "Diskon").textContent = kurung(lr.diskon);
  baris(sec, "Penjualan Neto").textContent = rupiah(lr.penjualan_neto);
  baris(sec, "HPP Bahan").textContent = kurung(lr.hpp);
  const fc = $$("span", sec).find((s) =>
    /^Food Cost/.test(s.textContent.trim()),
  );
  fc.textContent = `Food Cost ${fcKategori(Number(lr.food_cost_pct), target)}`;
  baris(sec, "Laba Kotor").textContent = rupiah(lr.laba_kotor);
  $("#toggle-expense-btn").lastElementChild.textContent = kurung(
    lr.beban_operasional,
  );
  const lb = baris(sec, "LABA BERSIH");
  lb.textContent = rupiah(lr.laba_bersih);
  warnaNilai(lb, Number(lr.laba_bersih) < 0);
  const pj = $$("p", sec).find((p) =>
    /^Pajak keluaran/.test(p.textContent.trim()),
  );
  pj.textContent = `Pajak keluaran ${rupiah(lr.pajak_keluaran)} dicatat sebagai kewajiban, bukan pendapatan.`;

  // rincian beban per kategori
  const det = $("#expense-details");
  const blokVar = $("#toggle-variance-btn").parentElement;
  if (!det._tpl) det._tpl = det.firstElementChild.cloneNode(true);
  [...det.children].forEach((c) => {
    if (c !== blokVar) c.remove();
  });
  const per = {};
  let selisih = 0;
  const ketSel = [];
  for (const e of beban) {
    if (e.kategori === "Selisih persediaan") {
      selisih += Number(e.nominal);
      if (e.keterangan) ketSel.push(e.keterangan);
    } else per[e.kategori] = (per[e.kategori] || 0) + Number(e.nominal);
  }
  const urut = Object.entries(per).sort((a, b) => b[1] - a[1]);
  urut.forEach(([k, v]) => {
    const r = det._tpl.cloneNode(true);
    r.children[0].textContent = k;
    r.children[1].textContent = rupiah(v);
    det.insertBefore(r, blokVar);
  });
  blokVar.hidden = selisih === 0;
  blokVar.querySelector("button").lastElementChild.textContent =
    rupiah(selisih);
  $("#variance-details").firstElementChild.textContent = ketSel.length
    ? ketSel.join("; ")
    : "Penyesuaian selisih opname bahan baku";
  isiKomposisi(urut, selisih);
}

function isiKomposisi(urut, selisih) {
  const art = artikel("Komposisi Beban");
  const total = urut.reduce((s, x) => s + x[1], 0) + selisih;
  const lain = urut.slice(3).reduce((s, x) => s + x[1], 0) + selisih;
  const item = [...urut.slice(0, 3), ["Lain-lain & Selisih", lain]];
  const legend = $$("div.flex.items-center.justify-between", art);
  const circles = $$("svg circle", art).slice(1);
  let kum = 0;
  item.forEach(([nama, v], i) => {
    const pct = total > 0 ? (v / total) * 100 : 0,
      len = pct * 0.88;
    legend[i].children[0].lastChild.textContent = nama;
    legend[i].children[1].textContent = `${Math.round(pct)}%`;
    circles[i].setAttribute("stroke-dasharray", `${len} ${88 - len}`);
    circles[i].setAttribute("stroke-dashoffset", -kum);
    kum += len;
  });
  for (let i = item.length; i < legend.length; i++) legend[i].hidden = true;
}

/* ------------------------------------------------------------------ mingguan */
async function isiMingguan() {
  const art = artikel("Laba Kotor per Minggu");
  const grid = art.querySelector(".grid");
  const hari =
      Math.round((new Date(P.sampai) - new Date(P.dari)) / 86400000) + 1,
    n = Math.min(4, hari);
  const tpl = grid.firstElementChild.cloneNode(true);
  const seg = [];
  let mulai = P.dari;
  for (let i = 0; i < n; i++) {
    const panjang = Math.floor(hari / n) + (i < hari % n ? 1 : 0),
      akhir = geser(mulai, panjang - 1);
    seg.push([mulai, akhir]);
    mulai = geser(akhir, 1);
  }
  const data = await Promise.all(
    seg.map(([a, b]) => rpc("report_laba_rugi", { p_from: a, p_to: b })),
  );
  const vals = data.map((d) => Number(d[0].laba_kotor)),
    maks = Math.max(...vals, 1);
  grid.innerHTML = "";
  grid.style.gridTemplateColumns = `repeat(${n}, minmax(0, 1fr))`;
  vals.forEach((v, i) => {
    const k = tpl.cloneNode(true);
    const [nilai, bar, lab] = k.children;
    nilai.textContent = pendek(v);
    lab.textContent = hari > 8 ? `M${i + 1}` : tglPendek(seg[i][0]);
    bar.className = bar.className.replace(/h-\[\d+%\]/, "");
    bar.style.height = `${Math.max(4, (v / maks) * 100)}%`;
    const akhir = i === n - 1;
    bar.classList.toggle("bg-primary", akhir);
    bar.classList.toggle("bg-surface-tile", !akhir);
    grid.appendChild(k);
  });
  art.querySelector("h2").nextElementSibling.textContent =
    `Total ${rupiahPendek(vals.reduce((a, b) => a + b, 0))}`;
}

/* ------------------------------------------------------------------ arus kas */
function isiArusKas(k, rinci) {
  const sec = artikel("Arus Kas");
  const v = Object.fromEntries(
    rinci
      .filter((r) => r.tipe === "keluar")
      .map((r) => [r.sumber, Number(r.total)]),
  );
  baris(sec, "Saldo Awal").textContent = rupiah(k.saldo_awal);
  baris(sec, "Kas Masuk").textContent = rupiah(k.kas_masuk);
  baris(sec, "Kas Keluar").textContent = kurung(k.kas_keluar);
  baris(sec, "Saldo Akhir").textContent = rupiah(k.saldo_akhir);
  // rincian kas keluar
  const rw = $$("span", sec).find((s) =>
    /^Rincian Kas Keluar/.test(s.textContent.trim()),
  ).parentElement;
  const pasangan = [
    ["Pembelian Bahan", v.pembelian_stok || 0],
    ["Beban Tunai", v.beban || 0],
    ["Void & Lainnya", (v.void || 0) + (v.lainnya || 0)],
  ];
  const spans = $$("span.tabular-nums", rw),
    titik = $$("span[aria-hidden]", rw)[0];
  while (spans.length > 2) {
    spans.pop().remove();
  }
  pasangan.forEach(([n, val], i) => {
    let s = spans[i];
    if (!s) {
      if (!val) return;
      const t = titik.cloneNode(true);
      s = spans[0].cloneNode(true);
      rw.append(t, s);
    }
    s.firstChild.textContent = `${n} `;
    s.querySelector("strong").textContent = rupiah(val);
  });
  // waterfall
  const awal = Number(k.saldo_awal),
    masuk = Number(k.kas_masuk),
    keluar = Number(k.kas_keluar),
    akhir = Number(k.saldo_akhir);
  const svg = $('svg[aria-label="Grafik waterfall arus kas"]');
  const rects = $$("rect", svg),
    teks = $$("text", svg),
    garis = $$("line", svg).slice(1);
  const atas = Math.max(awal + masuk, awal, 1),
    s = 79 / atas,
    Y0 = 104,
    kapan = (x) => Math.max(0, x * s);
  const set = (el, a) =>
    Object.entries(a).forEach(([k2, v2]) => el.setAttribute(k2, v2));
  const yAwal = Y0 - kapan(awal),
    yTop = Y0 - kapan(awal + masuk),
    yAkhir = Y0 - kapan(akhir);
  set(rects[0], { y: yAwal, height: Math.max(1, kapan(awal)) });
  set(rects[1], { y: yTop, height: Math.max(1, kapan(masuk)) });
  set(rects[2], {
    y: yTop,
    height: Math.max(1, kapan(Math.min(keluar, awal + masuk))),
  });
  set(rects[3], { y: yAkhir, height: Math.max(1, kapan(akhir)) });
  set(garis[0], { y1: yAwal, y2: yAwal });
  set(garis[1], { y1: yTop, y2: yTop });
  set(garis[2], { y1: yAkhir, y2: yAkhir });
  const label = (i, t, y) => {
    teks[i].textContent = t;
    set(teks[i], { y: Math.max(10, y - 6) });
  };
  const catatan = $$("p", sec).find((p) =>
    /^Laba bersih/.test(p.textContent.trim()),
  );
  if (catatan && D.lr)
    catatan.textContent = `Laba bersih ${rupiahPendek(D.lr.laba_bersih)} vs perubahan kas ${rupiahPendek(masuk - keluar)}: selisih karena pembelian bahan, beban non-kas, dan pajak.`;
  label(0, pendek(awal), yAwal);
  label(2, `+${pendek(masuk)}`, yTop);
  label(4, `-${pendek(keluar)}`, yTop);
  label(6, pendek(akhir), yAkhir);
}

/* --------------------------------------------------------------- kinerja menu */
function isiKinerja(menu, target) {
  const sec = $("#section-kinerja-menu");
  const tb = sec.querySelector("tbody");
  const baris0 = $$("tr", tb);
  if (!sec._tpl)
    sec._tpl = {
      baris: baris0[0].cloneNode(true),
      aman: baris0[0].querySelector("span").className,
      pantau: baris0[2].querySelector("span").className,
      tinggi: baris0[4].querySelector("span").className,
    };
  const T = sec._tpl;
  tb.innerHTML = "";
  if (!menu.length)
    tb.insertAdjacentHTML(
      "beforeend",
      '<tr><td colspan="6" class="py-lg font-body text-body-md text-on-surface-muted">Belum ada penjualan pada periode ini.</td></tr>',
    );
  menu.forEach((m) => {
    const r = T.baris.cloneNode(true);
    const td = r.children;
    td[0].textContent = m.nama;
    td[1].textContent = angka(m.qty);
    td[2].textContent = rupiah(m.omzet);
    td[3].textContent = rupiah(m.hpp_total);
    td[4].textContent = rupiah(m.laba);
    const fc = Number(m.food_cost_pct),
      sp = td[5].querySelector("span");
    sp.textContent = fcKategori(fc, target);
    sp.className =
      fc <= target ? T.aman : fc <= target + 5 ? T.pantau : T.tinggi;
    tb.appendChild(r);
  });
  const leg = $$("span", sec).filter((s) =>
    /Aman|Waspada|Melebihi|Pantau|Tinggi|Target|Kategori Food Cost/.test(
      s.textContent,
    ),
  );
  leg.forEach((s) => {
    const t = s.textContent;
    if (/Target|Kategori Food Cost/.test(t))
      s.textContent = "Kategori Food Cost";
    else if (/Aman/.test(t)) s.lastChild.textContent = " Aman";
    else if (/Waspada|Pantau/.test(t)) s.lastChild.textContent = " Waspada";
    else if (/Melebihi|Tinggi/.test(t)) s.lastChild.textContent = " Melebihi";
  });
}

function isiPenjualan(harian) {
  const kin = $("#section-kinerja-menu");
  let sec = $("#section-penjualan");
  if (!sec) {
    sec = kin.cloneNode(true);
    sec.id = "section-penjualan";
    sec.setAttribute("aria-label", "Penjualan Harian");
    kin.after(sec);
    sec.querySelector("h2").textContent = "Penjualan Harian";
    const extras = $$("span", sec).filter((s) =>
      /Aman|Waspada|Melebihi|Pantau|Tinggi|Target|Kategori Food Cost/.test(
        s.textContent,
      ),
    );
    extras.forEach((s) => (s.closest("div.flex") || s).remove());
    const ths = $$("th", sec);
    ths[0].textContent = "Tanggal";
    ths[1].textContent = "Pesanan";
    ths[2].textContent = "Diskon";
    ths[3].textContent = "Penjualan Neto";
    ths[4].remove();
    ths[5].remove();
    sec._tpl = sec.querySelector("tbody tr").cloneNode(true);
  }
  const tb = sec.querySelector("tbody");
  tb.innerHTML = "";
  if (!harian.length)
    tb.insertAdjacentHTML(
      "beforeend",
      '<tr><td colspan="4" class="py-lg font-body text-body-md text-on-surface-muted">Belum ada penjualan pada periode ini.</td></tr>',
    );
  harian.forEach((h) => {
    const r = sec._tpl.cloneNode(true);
    const td = r.children;
    td[0].textContent = h.tanggal;
    td[1].textContent = angka(h.jumlah_transaksi);
    td[2].textContent = rupiah(h.total_diskon);
    td[3].textContent = rupiah(h.penjualan_neto);
    td[4].remove();
    td[4].remove();
    tb.appendChild(r);
  });
}

/* ------------------------------------------------------------------- muat */
let urutan = 0;
async function muat() {
  const saya = ++urutan;
  const [lr, kas, rinci, beban, menu, harian, set] = await Promise.all([
    rpc("report_laba_rugi", { p_from: P.dari, p_to: P.sampai }),
    rpc("report_arus_kas", { p_from: P.dari, p_to: P.sampai }),
    rpc("report_kas_rincian", { p_from: P.dari, p_to: P.sampai }),
    ambil(
      sb
        .from("expenses")
        .select("kategori,nominal,keterangan")
        .gte("tanggal", P.dari)
        .lte("tanggal", P.sampai),
    ),
    rpc("report_kinerja_menu", {
      p_from: P.dari,
      p_to: P.sampai,
      p_limit: 100,
    }),
    rpc("report_penjualan_harian", { p_from: P.dari, p_to: P.sampai }),
    ambil(
      sb.from("settings").select("kunci,nilai").eq("kunci", "target_food_cost"),
    ),
  ]);
  if (saya !== urutan) return;
  const target = Number(set[0]?.nilai ?? 35);
  D = { lr: lr[0], kas: kas[0], rinci, beban, menu, harian };
  isiLabaRugi(lr[0], beban, target);
  isiArusKas(kas[0], rinci);
  isiKinerja(menu, target);
  isiPenjualan(harian);
  await isiMingguan();
  $("#adm-judul").textContent = "Laporan Keuangan";
  $("#periode-label").textContent = `${P.dari} s.d. ${P.sampai}`;
}

function ekspor() {
  const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const L = [
    ["Laporan CafePOS", `${P.dari} s.d. ${P.sampai}`],
    [],
    ["LABA RUGI"],
    ...Object.entries(D.lr).map(([k, v]) => [k, v]),
    [],
    ["ARUS KAS"],
    ...Object.entries(D.kas).map(([k, v]) => [k, v]),
    [],
    ["KINERJA MENU"],
    ["menu", "porsi", "omzet", "hpp_total", "laba", "food_cost_pct"],
    ...D.menu.map((m) => [
      m.nama,
      m.qty,
      m.omzet,
      m.hpp_total,
      m.laba,
      m.food_cost_pct,
    ]),
    [],
    ["PENJUALAN HARIAN"],
    ["tanggal", "pesanan", "diskon", "penjualan_neto"],
    ...D.harian.map((h) => [
      h.tanggal,
      h.jumlah_transaksi,
      h.total_diskon,
      h.penjualan_neto,
    ]),
  ];
  const blob = new Blob(
    ["\ufeff" + L.map((r) => r.map(q).join(",")).join("\n")],
    { type: "text/csv;charset=utf-8" },
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `laporan-cafepos-${P.dari}_${P.sampai}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function pasangKontrol() {
  const tombol = $$("button").find((b) => b.textContent.includes("Ekspor CSV")),
    grup = tombol.parentElement;
  const kelas =
    "min-h-[44px] px-md rounded-md bg-surface border border-outline-subtle font-body text-body-sm text-on-surface focus:border-primary focus:outline-none";
  const f = document.createElement("div");
  f.className = "flex flex-wrap items-center gap-xs";
  f.id = "adm-tools";
  f.innerHTML = `<label class="sr-only" for="tgl-dari">Dari tanggal</label><input id="tgl-dari" type="date" class="${kelas}" />
    <span class="font-body text-body-sm text-on-surface-muted">s.d.</span>
    <label class="sr-only" for="tgl-sampai">Sampai tanggal</label><input id="tgl-sampai" type="date" class="${kelas}" />
    <button id="tgl-terapkan" type="button" class="min-h-[44px] px-md rounded-md bg-surface border border-outline-subtle text-on-surface font-label text-label-md hover:bg-surface-tile">Terapkan</button>
    <span id="periode-label" class="sr-only"></span>`;
  grup.prepend(f);
  $("#tgl-dari").value = P.dari;
  $("#tgl-sampai").value = P.sampai;
  $("#tgl-terapkan").addEventListener("click", async () => {
    const a = $("#tgl-dari").value,
      b = $("#tgl-sampai").value;
    if (!a || !b || a > b) {
      toast("Rentang tanggal tidak valid");
      return;
    }
    P = { dari: a, sampai: b };
    try {
      await muat();
    } catch (e) {
      tampilGalat(e);
    }
  });
  tombol.addEventListener("click", () => {
    if (D.lr) ekspor();
  });
  $$("button")
    .find((b) => b.textContent.includes("Ekspor PDF"))
    .addEventListener("click", () => {
      toast('Pada dialog cetak, pilih "Simpan sebagai PDF"', 3500);
      setTimeout(() => window.print(), 400);
    });
  [
    [
      "toggle-expense-btn",
      "expense-details",
      "expense-chevron",
      "expand_more",
      "chevron_right",
    ],
    [
      "toggle-variance-btn",
      "variance-details",
      "variance-chevron",
      "expand_more",
      "chevron_right",
    ],
  ].forEach(([b, d, c, buka, tutup]) => {
    $("#" + b).addEventListener("click", () => {
      const sembunyi = !$("#" + d).hidden;
      $("#" + d).hidden = sembunyi;
      $("#" + b).setAttribute("aria-expanded", !sembunyi);
      $("#" + c).textContent = sembunyi ? tutup : buka;
    });
  });
}

async function mulai() {
  if (!(await mulaiAdmin())) return;
  pasangKontrol();
  const tabs = $$(".report-tab");
  const sasaran = () => [
    artikel("Laporan Laba Rugi"),
    artikel("Arus Kas"),
    $("#section-kinerja-menu"),
    $("#section-penjualan"),
  ];
  kelompokChip(
    tabs,
    (t) => {
      const el = sasaran()[tabs.indexOf(t)];
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      tabs.forEach((x) => x.setAttribute("aria-selected", x === t));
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
