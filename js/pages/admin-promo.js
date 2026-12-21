import {
  mulaiAdmin,
  sb,
  ambil,
  esc,
  kelompokChip,
  setSaklar,
  pesanError,
  tampilGalat,
  toast,
  $,
  $$,
} from "../lib/admin.js";
import { bagianJakarta } from "../lib/format.js";
import { ringkasAturan } from "../lib/promo.js";

// Daftar promo: status periode (aktif/terjadwal/berakhir) dihitung dari tanggal; saklar mengubah kolom `aktif` langsung (RLS: hanya admin).
const TIPE = {
  diskon_persen: [
    "Diskon Persen",
    "percent",
    "bg-surface-canvas text-status-success-text",
  ],
  potongan_nominal: [
    "Potongan Nominal",
    "sell",
    "bg-surface-canvas text-status-success-text",
  ],
  beli_x_gratis_y: [
    "Beli X Gratis Y",
    "redeem",
    "bg-status-error-surface text-on-status-error-surface",
  ],
  harga_member: ["Harga Member", "star", "bg-status-info text-on-status-info"],
  bundling: ["Bundling", "package_2", "bg-surface-canvas text-on-surface"],
  min_belanja: [
    "Minimal Belanja",
    "shopping_bag",
    "bg-status-warning text-on-status-warning",
  ],
};
const HARI = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"],
  BULAN = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "Mei",
    "Jun",
    "Jul",
    "Agu",
    "Sep",
    "Okt",
    "Nov",
    "Des",
  ];
const BADGE =
  "inline-flex items-center px-sm py-xs rounded-full font-label text-label-sm";
let promos = [],
  menu = new Map(),
  kat = new Map(),
  tab = "aktif";

const status = (p, now = new Date()) =>
  p.selesai && new Date(p.selesai) < now
    ? "berakhir"
    : new Date(p.mulai) > now
      ? "terjadwal"
      : "aktif";
const tgl = (iso) => {
  const b = bagianJakarta(new Date(iso));
  return `${b.d} ${BULAN[b.m - 1]}`;
};
const jam = (t) => String(t).slice(0, 5).replace(":", ".");

function lingkup(p) {
  const t = p.promotion_targets || [],
    tg = t.filter((x) => (x.peran || "target") === "target");
  if (p.tipe === "bundling")
    return (
      "Paket: " +
      t
        .filter((x) => x.peran === "pemicu")
        .map(
          (x) =>
            `${menu.get(x.menu_item_id) || "?"}${x.qty > 1 ? " x" + x.qty : ""}`,
        )
        .join(" + ")
    );
  if (
    p.tipe === "min_belanja" ||
    (p.tipe === "potongan_nominal" && (p.params || {}).per === "transaksi")
  )
    return "Seluruh keranjang";
  if (p.cakupan === "semua") return "Semua menu";
  return p.cakupan === "kategori"
    ? "Kategori: " + tg.map((x) => kat.get(x.category_id) || "?").join(", ")
    : "Menu: " + tg.map((x) => menu.get(x.menu_item_id) || "?").join(", ");
}
function jadwal(p) {
  const hari =
    Array.isArray(p.hari_berlaku) &&
    p.hari_berlaku.length &&
    p.hari_berlaku.length < 7
      ? [1, 2, 3, 4, 5, 6, 0]
          .filter((d) => p.hari_berlaku.includes(d))
          .map((d) => HARI[d])
          .join(", ")
      : "Setiap hari";
  return `${hari}${p.jam_mulai && p.jam_selesai ? ` • ${jam(p.jam_mulai)}-${jam(p.jam_selesai)}` : ""} • ${p.selesai ? `${tgl(p.mulai)} - ${tgl(p.selesai)}` : `Mulai ${tgl(p.mulai)}`}`;
}

function gambar() {
  const daftar = promos.filter((p) => status(p) === tab);
  const T = (p) => TIPE[p.tipe];
  $("#promo-cards").innerHTML =
    daftar
      .map(
        (
          p,
        ) => `<article class="bg-surface rounded-2xl p-lg shadow-[0_12px_36px_rgba(17,17,17,0.05)] flex flex-col justify-between gap-md" data-id="${p.id}">
    <div class="flex flex-col gap-sm">
      <div class="flex items-start justify-between gap-sm">
        <div class="w-11 h-11 rounded-xl ${T(p)[2]} flex items-center justify-center shrink-0"><span aria-hidden="true" class="material-symbols-outlined text-[22px]">${T(p)[1]}</span></div>
        <button aria-checked="${p.aktif}" aria-label="Aktifkan ${esc(p.nama)}" class="promo-switch relative inline-flex items-center w-11 h-6 rounded-full ${p.aktif ? "bg-primary" : "bg-surface-container-high"} p-0.5 transition-colors duration-state-change" role="switch" type="button"><span class="w-5 h-5 rounded-full bg-surface ${p.aktif ? "translate-x-5" : "translate-x-0"} transition-transform duration-state-change"></span></button>
      </div>
      <div class="flex flex-col gap-xs">
        <h2 class="font-title text-title-md text-on-surface text-balance">${esc(p.nama)}</h2>
        <div class="flex flex-wrap items-center gap-xs">
          <span class="${BADGE} bg-surface-tile text-on-surface">${T(p)[0]}</span>
          ${p.target === "member" ? `<span class="${BADGE} bg-status-info text-on-status-info">Khusus Member</span>` : ""}
          ${p.aktif ? "" : `<span class="${BADGE} bg-status-warning/20 text-on-status-warning">Nonaktif</span>`}
          <span class="${BADGE} bg-surface-canvas text-on-surface-muted">Prioritas ${p.prioritas}</span>
        </div>
      </div>
      <div class="flex flex-col gap-xs pt-xs">
        <p class="font-label text-label-md text-on-surface tabular-nums">${esc(ringkasAturan(p))}</p>
        <p class="font-body text-body-sm text-on-surface-muted">${esc(lingkup(p))}</p>
        <p class="font-body text-body-sm text-on-surface-muted tabular-nums">${esc(jadwal(p))}</p>
      </div>
    </div>
    <footer class="pt-sm border-t border-outline-subtle flex justify-end">
      <a class="inline-flex items-center min-h-[40px] px-md rounded-full bg-surface-tile text-on-surface font-label text-label-md hover:bg-surface-container-high transition-colors duration-state-change" href="admin-promo-form.html?id=${p.id}">Ubah</a>
    </footer></article>`,
      )
      .join("") ||
    `<p class="xl:col-span-3 md:col-span-2 font-body text-body-md text-on-surface-muted py-md">${{ aktif: "Belum ada promo yang sedang berjalan.", terjadwal: "Tidak ada promo terjadwal.", berakhir: "Belum ada promo yang berakhir." }[tab]}</p>`;
}

mulaiAdmin().then(async (p) => {
  if (!p) return;
  kelompokChip($$(".promo-tab"), (c) => {
    tab = c.dataset.tab;
    gambar();
  });
  $("#promo-cards").addEventListener("click", async (e) => {
    const sw = e.target.closest(".promo-switch");
    if (!sw) return;
    const pr = promos.find(
        (x) => x.id === Number(sw.closest("article").dataset.id),
      ),
      on = sw.getAttribute("aria-checked") !== "true";
    setSaklar(sw, on);
    sw.disabled = true;
    const { error } = await sb
      .from("promotions")
      .update({ aktif: on })
      .eq("id", pr.id);
    sw.disabled = false;
    if (error) {
      setSaklar(sw, !on);
      return toast("Gagal mengubah promo: " + pesanError(error), 5000);
    }
    pr.aktif = on;
    gambar();
    toast(on ? "Promo diaktifkan" : "Promo dinonaktifkan");
  });
  try {
    const [pr, mn, kt] = await Promise.all([
      ambil(
        sb
          .from("promotions")
          .select("*, promotion_targets(*)")
          .order("prioritas", { ascending: false })
          .order("id", { ascending: false }),
      ),
      ambil(sb.from("menu_items").select("id,nama")),
      ambil(sb.from("categories").select("id,nama")),
    ]);
    promos = pr;
    menu = new Map(mn.map((x) => [x.id, x.nama]));
    kat = new Map(kt.map((x) => [x.id, x.nama]));
    gambar();
  } catch (e) {
    tampilGalat(e);
  }
  document.body.dataset.siap = "1";
});
