import {
  mulaiAdmin,
  sb,
  rpc,
  ambil,
  rupiah,
  persen,
  esc,
  tglPanjang,
  hariIni,
  awalBulan,
  geser,
  pesanError,
  tampilGalat,
  toast,
  $,
} from "../lib/admin.js";

// Tulis lewat fungsi database (record_expense, delete_expense, record_capital): beban kas otomatis ikut tercatat di arus kas.
const BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];
const WARNA = [
  "bg-primary",
  "bg-on-surface-muted",
  "bg-status-warning",
  "bg-outline",
];
const BADGE =
  "inline-flex items-center px-sm py-xs rounded-full font-label text-label-sm whitespace-nowrap";
let rows = [];

function gambar() {
  const total = rows.reduce((s, r) => s + Number(r.nominal), 0);
  $("#bb-body").innerHTML =
    rows
      .map((r) => {
        const kas = r.cash_transactions.length > 0;
        return `<tr class="hover:bg-surface-container-low">
      <td class="py-sm px-xs font-body text-body-sm text-on-surface-muted tabular-nums whitespace-nowrap">${tglPanjang(r.tanggal)}</td>
      <td class="py-sm px-xs"><span class="${BADGE} bg-surface-tile text-on-surface">${esc(r.kategori)}</span></td>
      <td class="py-sm px-xs font-body text-body-sm text-on-surface">${esc(r.keterangan || "–")}</td>
      <td class="py-sm px-xs"><span class="${BADGE} ${kas ? "bg-surface-canvas" : "bg-surface-container-high"} text-on-surface">${kas ? "Kas" : "Non-kas"}</span></td>
      <td class="py-sm px-xs font-label text-label-md text-on-surface text-left tabular-nums whitespace-nowrap">${rupiah(r.nominal)}</td>
      <td class="py-sm px-xs text-right"><button type="button" data-id="${r.id}" aria-label="Hapus beban ${esc(r.kategori)}" class="inline-flex items-center justify-center w-9 h-9 rounded-full text-on-surface-muted hover:text-status-error hover:bg-status-error-surface"><span aria-hidden="true" class="material-symbols-outlined text-[18px]">delete</span></button></td></tr>`;
      })
      .join("") ||
    '<tr><td colspan="6" class="py-lg font-body text-body-md text-on-surface-muted">Belum ada beban bulan ini.</td></tr>';
  $("#bb-total").textContent = rupiah(total);
  // proporsi: 3 kategori terbesar, sisanya digabung
  const per = {};
  rows.forEach((r) => {
    per[r.kategori] = (per[r.kategori] || 0) + Number(r.nominal);
  });
  let bagian = Object.entries(per).sort((a, b) => b[1] - a[1]);
  if (bagian.length > 4)
    bagian = [
      ...bagian.slice(0, 3),
      ["Lainnya", bagian.slice(3).reduce((s, x) => s + x[1], 0)],
    ];
  const pct = (v) => persen((v / total) * 100, 0);
  $("#bb-bar").innerHTML = bagian
    .map(
      ([k, v], i) =>
        `<div class="h-full ${WARNA[i]}" style="width:${(v / total) * 100}%" title="${esc(k)} ${pct(v)}"></div>`,
    )
    .join("");
  $("#bb-legend").innerHTML = bagian
    .map(
      ([k, v], i) =>
        `<span class="inline-flex items-center gap-xs font-body text-body-sm text-on-surface"><span class="w-2.5 h-2.5 rounded-full ${WARNA[i]}"></span>${esc(k)} ${pct(v)}</span>`,
    )
    .join("");
}

async function muat() {
  const awal = awalBulan(hariIni()),
    depan = awalBulan(geser(awal, 32));
  rows = await ambil(
    sb
      .from("expenses")
      .select("id,tanggal,kategori,nominal,keterangan,cash_transactions(id)")
      .gte("tanggal", awal)
      .lt("tanggal", depan)
      .order("tanggal", { ascending: false })
      .order("id", { ascending: false }),
  );
  gambar();
}
const segarkan = () => muat().catch(tampilGalat);

/** Jalankan penyimpanan dengan tombol terkunci; galat ditampilkan sebagai toast. */
async function simpan(tombol, kerja, sukses) {
  tombol.disabled = true;
  try {
    await kerja();
    toast(sukses);
    await segarkan();
    return true;
  } catch (e) {
    toast("Gagal menyimpan: " + pesanError(e), 5000);
    return false;
  } finally {
    tombol.disabled = false;
  }
}

mulaiAdmin().then(async (p) => {
  if (!p) return;
  const b = hariIni();
  $("#bb-bulan").textContent = `${BULAN[+b.slice(5, 7) - 1]} ${b.slice(0, 4)}`;
  $("#bb-tgl").value = b;
  $("#bb-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const nominal = Number($("#bb-nominal").value);
    if (!(nominal > 0)) return toast("Nominal harus lebih dari nol");
    const ok = await simpan(
      $("#bb-simpan"),
      () =>
        rpc("record_expense", {
          p_tanggal: $("#bb-tgl").value,
          p_kategori: $("#bb-kat").value,
          p_nominal: nominal,
          p_keterangan: $("#bb-ket").value.trim() || null,
        }),
      "Beban disimpan",
    );
    if (ok) {
      $("#bb-nominal").value = "";
      $("#bb-ket").value = "";
    }
  });
  $("#md-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const nominal = Number($("#md-nominal").value);
    if (!(nominal > 0)) return toast("Nominal harus lebih dari nol");
    const ok = await simpan(
      $("#md-simpan"),
      () =>
        rpc("record_capital", {
          p_tanggal: hariIni(),
          p_nominal: nominal,
          p_catatan: $("#md-catatan").value.trim() || null,
        }),
      "Modal dicatat sebagai kas masuk",
    );
    if (ok) {
      $("#md-nominal").value = "";
      $("#md-catatan").value = "";
    }
  });
  $("#bb-body").addEventListener("click", async (e) => {
    const t = e.target.closest("button[data-id]");
    if (!t) return;
    const r = rows.find((x) => x.id === Number(t.dataset.id));
    if (
      !confirm(
        `Hapus beban ${r.kategori} ${rupiah(r.nominal)}?${r.cash_transactions.length ? " Kas keluar yang terkait ikut dihapus." : ""}`,
      )
    )
      return;
    await simpan(
      t,
      () => rpc("delete_expense", { p_id: r.id }),
      "Beban dihapus",
    );
  });
  try {
    await muat();
  } catch (e) {
    tampilGalat(e);
  }
  document.body.dataset.siap = "1";
});
