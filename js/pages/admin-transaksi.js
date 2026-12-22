import {
  mulaiAdmin,
  sb,
  rpc,
  ambil,
  rupiah,
  esc,
  hariIni,
  geser,
  buatKontrolRentang,
  pesanError,
  tampilGalat,
  toast,
  $,
} from "../lib/admin.js";
import { angka, jamWib, tanggalWib } from "../lib/format.js";

// Void lewat void_sale: stok bahan dikembalikan, penjualan keluar dari laporan, kas keluar dicatat, poin member dikurangi.
const METODE = {
  tunai: ["Tunai", "payments"],
  qris: ["QRIS", "qr_code_2"],
  kartu: ["Kartu", "credit_card"],
  ewallet: ["E-Wallet", "account_balance_wallet"],
};
const BATAS = 500;
const BADGE =
  "inline-flex items-center px-sm py-xs rounded-full font-label text-label-sm";
let P = { dari: hariIni(), sampai: hariIni() },
  rows = [],
  pilih = null,
  set = {},
  tiket = 0;

const wib = (iso) => new Date(iso);
const tglJam = (iso) =>
  P.dari === P.sampai
    ? jamWib(wib(iso))
    : tanggalWib(wib(iso))
        .replace(/^\S+, (\d+ \S+) \d{4} - /, "$1 • ")
        .replace(" WIB", "");
const meja = (s) =>
  `${s.tipe_order === "dine_in" ? "Meja " + (s.no_meja || "–") : "Take away"} • ${s.atas_nama || "Umum"}`;

/* ------------------------------------------------------------------ daftar */
function tersaring() {
  const q = $("#trx-cari").value.trim().toLowerCase(),
    f = (id) => $(id).value;
  return rows.filter(
    (s) =>
      (!q ||
        s.no_struk.toLowerCase().includes(q) ||
        (s.atas_nama || "").toLowerCase().includes(q)) &&
      (!f("#trx-kasir") || s.kasir_id === f("#trx-kasir")) &&
      (!f("#trx-metode") || s.metode_bayar === f("#trx-metode")) &&
      (!f("#trx-tipe") || s.tipe_order === f("#trx-tipe")) &&
      (!f("#trx-status") || s.status === f("#trx-status")),
  );
}
function gambarDaftar() {
  const baris = tersaring();
  $("#trx-body").innerHTML =
    baris
      .map(
        (
          s,
        ) => `<tr class="${s.id === pilih ? "bg-surface-canvas" : "hover:bg-surface-container-low"} cursor-pointer" data-id="${s.id}" tabindex="0" aria-selected="${s.id === pilih}">
    <td class="py-sm px-xs font-label text-label-md text-on-surface tabular-nums whitespace-nowrap">${esc(s.no_struk)}</td>
    <td class="py-sm px-xs font-body text-body-sm text-on-surface-muted tabular-nums whitespace-nowrap">${esc(tglJam(s.created_at))}</td>
    <td class="py-sm px-xs font-body text-body-sm text-on-surface">${esc(s.kasir ? s.kasir.nama : "–")}</td>
    <td class="py-sm px-xs font-body text-body-sm text-on-surface">${esc(meja(s))}</td>
    <td class="py-sm px-xs text-center"><span class="material-symbols-outlined text-[18px] text-on-surface" title="${METODE[s.metode_bayar][0]}">${METODE[s.metode_bayar][1]}</span></td>
    <td class="py-sm px-xs font-label text-label-md text-on-surface text-left tabular-nums whitespace-nowrap">${rupiah(s.total)}</td>
    <td class="py-sm px-xs"><span class="${BADGE} ${s.status === "void" ? "bg-surface-tile text-on-surface-muted" : "bg-surface-canvas text-status-success-text"}">${s.status === "void" ? "Void" : "Selesai"}</span></td></tr>`,
      )
      .join("") ||
    '<tr><td colspan="7" class="py-lg font-body text-body-md text-on-surface-muted">Tidak ada transaksi pada rentang ini.</td></tr>';
  const selesai = baris.filter((s) => s.status === "selesai");
  $("#trx-ringkas").textContent =
    `${baris.length} transaksi • Total selesai ${rupiah(selesai.reduce((t, s) => t + Number(s.total), 0))}${rows.length >= BATAS ? ` • Hanya ${BATAS} transaksi terbaru dimuat, persempit rentang tanggal` : ""}`;
}

/* ------------------------------------------------------------------ detail struk */
const baris2 = (a, b, kls = "") =>
  `<div class="flex justify-between gap-sm ${kls}"><span class="font-body text-body-sm ${kls.includes("text-status") ? "" : "text-on-surface"}">${a}</span><span class="font-label text-label-sm tabular-nums ${kls.includes("text-status") ? "" : "text-on-surface"}">${b}</span></div>`;
const garis = '<div class="border-t border-dashed border-outline"></div>';
async function gambarDetail() {
  const s = rows.find((x) => x.id === pilih),
    box = $("#trx-detail");
  $("#trx-cetak").disabled = !s;
  $("#open-void-btn").disabled = !s || s.status === "void";
  if (!s) {
    box.innerHTML =
      '<p class="font-body text-body-md text-on-surface-muted">Pilih transaksi untuk melihat struknya.</p>';
    return;
  }
  const saya = ++tiket;
  let d;
  try {
    d = await ambil(
      sb
        .from("sales")
        .select(
          "*, sale_items(*), sale_discounts(*), kasir:profiles!sales_kasir_id_fkey(nama), voider:profiles!sales_void_by_fkey(nama), members(nama)",
        )
        .eq("id", s.id)
        .single(),
    );
    const ids = [
      ...new Set(d.sale_items.map((i) => i.promo_id).filter(Boolean)),
    ];
    d.promo = ids.length
      ? Object.fromEntries(
          (
            await ambil(sb.from("promotions").select("id,nama").in("id", ids))
          ).map((p) => [p.id, p.nama]),
        )
      : {};
  } catch (e) {
    return tampilGalat(e);
  }
  if (saya !== tiket) return; // pilihan sudah berganti
  const item =
    [...d.sale_items]
      .sort((a, b) => a.id - b.id)
      .map((i) => {
        const rs = [
          ...(i.opsi || []).map((o) => o.nama),
          i.catatan ? `"${i.catatan}"` : "",
        ]
          .filter(Boolean)
          .join(", ");
        return (
          baris2(`${esc(i.nama)} x${i.qty}`, angka(i.harga_satuan * i.qty)) +
          (rs
            ? `<p class="font-body text-body-sm text-on-surface-muted pl-sm">${esc(rs)}</p>`
            : "") +
          (Number(i.diskon) > 0
            ? baris2(
                esc(
                  (d.promo[i.promo_id] || "Diskon") +
                    (i.qty_gratis ? ` (${i.qty_gratis} gratis)` : ""),
                ),
                "-" + angka(i.diskon),
                "pl-sm text-status-success-text",
              )
            : "")
        );
      })
      .join("") +
    d.sale_discounts
      .map((x) =>
        baris2(esc(x.nama), "-" + angka(x.nilai), "text-status-success-text"),
      )
      .join("");
  const pr = Number(d.pembulatan),
    tunai = d.metode_bayar === "tunai";
  box.innerHTML = `<header class="flex flex-col items-center text-center gap-xs">
      <h2 class="font-display text-title-md text-on-surface tracking-wide font-bold">${esc(set.nama_toko || "CafePOS")}</h2>
      <p class="font-body text-body-sm text-on-surface-muted tabular-nums">${esc(tanggalWib(wib(d.created_at)))}</p></header>
    ${d.status === "void" ? `<div class="rounded-xl bg-status-error-surface text-on-status-error-surface p-md flex flex-col gap-xs"><span class="font-label text-label-md">VOID${d.voider ? " oleh " + esc(d.voider.nama) : ""} • ${esc(tanggalWib(wib(d.void_at)))}</span><span class="font-body text-body-sm">Alasan: ${esc(d.void_alasan)}</span></div>` : ""}
    ${garis}
    <div class="flex flex-col gap-xs">${baris2(`[No] ${esc(d.no_struk)}`, `[Bayar] ${METODE[d.metode_bayar][0]}`, "text-on-surface-muted")}${baris2(`[Kasir] ${esc(d.kasir ? d.kasir.nama : "–")}`, esc(meja(d)), "text-on-surface-muted")}${d.members ? baris2(`[Member] ${esc(d.members.nama)}`, "", "text-on-surface-muted") : ""}</div>
    ${garis}<div class="flex flex-col gap-xs">${item}</div>${garis}
    <div class="flex flex-col gap-xs">
      ${baris2("Subtotal", angka(d.subtotal - Number(d.biaya_kemasan || 0)))}
      ${Number(d.total_diskon) ? baris2("Diskon", "-" + angka(d.total_diskon), "text-status-success-text") : ""}
      ${Number(d.biaya_kemasan) ? baris2("Biaya kemasan", angka(d.biaya_kemasan)) : ""}
      ${baris2(`Pajak ${Math.round(Number(set.pajak_rate ?? 0.1) * 100)}%`, angka(d.pajak))}
      ${pr ? baris2("Pembulatan", (pr < 0 ? "-" : "") + angka(pr)) : ""}
      <div class="flex justify-between pt-xs border-t border-dashed border-outline"><span class="font-title text-title-md text-on-surface">TOTAL</span><span class="font-headline text-headline-md text-on-surface tabular-nums">${angka(d.total)}</span></div>
      ${baris2(`Dibayar ${METODE[d.metode_bayar][0]}`, angka(d.dibayar))}${tunai ? baris2("Kembalian", angka(d.kembalian)) : ""}
    </div>`;
}
function pilihTrx(id) {
  pilih = id;
  gambarDaftar();
  gambarDetail();
}

/* ------------------------------------------------------------------ muat */
async function muat() {
  const awal = new Date(`${P.dari}T00:00:00+07:00`).toISOString(),
    akhir = new Date(`${geser(P.sampai, 1)}T00:00:00+07:00`).toISOString();
  rows = await ambil(
    sb
      .from("sales")
      .select(
        "id,no_struk,created_at,kasir_id,tipe_order,no_meja,atas_nama,metode_bayar,total,status,kasir:profiles!sales_kasir_id_fkey(nama)",
      )
      .gte("created_at", awal)
      .lt("created_at", akhir)
      .order("created_at", { ascending: false })
      .limit(BATAS),
  );
  const sel = $("#trx-kasir"),
    nilai = sel.value,
    kasir = new Map(
      rows.filter((s) => s.kasir).map((s) => [s.kasir_id, s.kasir.nama]),
    );
  sel.innerHTML =
    '<option value="">Kasir: Semua</option>' +
    [...kasir]
      .map(([id, n]) => `<option value="${id}">${esc(n)}</option>`)
      .join("");
  sel.value = kasir.has(nilai) ? nilai : "";
  if (!rows.some((s) => s.id === pilih))
    pilih = rows.length ? (tersaring()[0]?.id ?? rows[0].id) : null;
  gambarDaftar();
  await gambarDetail();
}
const segarkan = () => muat().catch(tampilGalat);

/* ------------------------------------------------------------------ void */
const modal = () => $("#void-modal");
const tutup = () => {
  modal().hidden = true;
  document.removeEventListener("keydown", esk);
};
const esk = (e) => {
  if (e.key === "Escape") tutup();
};
function bukaVoid() {
  const s = rows.find((x) => x.id === pilih);
  if (!s || s.status === "void") return;
  $("#void-modal-title").textContent = `Void Pesanan ${s.no_struk}?`;
  $("#void-alasan").value = "";
  $("#void-galat").hidden = true;
  modal().hidden = false;
  document.addEventListener("keydown", esk);
  $("#void-alasan").focus();
}
async function kirimVoid(e) {
  e.preventDefault();
  const alasan = $("#void-alasan").value.trim(),
    ok = $("#void-ok"),
    galat = $("#void-galat");
  if (!alasan) {
    galat.textContent = "Alasan void wajib diisi";
    galat.hidden = false;
    return;
  }
  ok.disabled = true;
  galat.hidden = true;
  try {
    await rpc("void_sale", { p_sale_id: pilih, p_alasan: alasan });
    tutup();
    toast("Transaksi di-void");
    await segarkan();
  } catch (err) {
    galat.textContent = pesanError(err);
    galat.hidden = false;
  } finally {
    ok.disabled = false;
  }
}

/* ------------------------------------------------------------------ mulai */
mulaiAdmin().then(async (p) => {
  if (!p) return;
  $("#trx-rentang").replaceWith(
    buatKontrolRentang(P, (r) => {
      P = r;
      pilih = null;
      segarkan();
    }),
  );
  [
    "#trx-cari",
    "#trx-kasir",
    "#trx-metode",
    "#trx-tipe",
    "#trx-status",
  ].forEach((s) =>
    $(s).addEventListener("input", () => {
      gambarDaftar();
    }),
  );
  const klik = (e) => {
    const tr = e.target.closest("tr[data-id]");
    if (tr) pilihTrx(tr.dataset.id);
  };
  $("#trx-body").addEventListener("click", klik);
  $("#trx-body").addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      klik(e);
    }
  });
  $("#trx-cetak").addEventListener("click", () => {
    if (pilih) window.open(`struk.html?id=${pilih}`, "_blank");
  });
  $("#open-void-btn").addEventListener("click", bukaVoid);
  $("#cancel-void-btn").addEventListener("click", tutup);
  modal().addEventListener("mousedown", (e) => {
    if (e.target === modal()) tutup();
  });
  $("#void-form").addEventListener("submit", kirimVoid);
  try {
    set = Object.fromEntries(
      (
        await ambil(
          sb
            .from("settings")
            .select("kunci,nilai")
            .in("kunci", ["nama_toko", "pajak_rate"]),
        )
      ).map((r) => [r.kunci, r.nilai]),
    );
    await muat();
  } catch (e) {
    tampilGalat(e);
  }
  document.body.dataset.siap = "1";
});
