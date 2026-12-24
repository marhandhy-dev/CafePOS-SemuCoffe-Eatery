// Kerangka bersama halaman admin: penjaga peran, navigasi, tanggal, rentang waktu, helper tampilan
import { sb, ambilProfil, keluar, pesanError } from "./api.js";
import { rupiah, tanggalWib, jamWib, bagianJakarta } from "./format.js";
import { $, $$, toast, avatarInisial } from "./ui.js";

export { sb, rupiah, toast, pesanError, $, $$ };

/** Kartu konfirmasi keluar (pengganti confirm bawaan browser). */
export async function konfirmasiKeluar() {
  const ya = await dialogForm({
    judul: "Keluar dari akun?",
    tombol: "Keluar",
    bahaya: true,
    kirim: async () => {},
    isi: '<p class="font-body text-body-md text-on-surface-muted">Anda perlu masuk lagi untuk memakai CafePOS.</p>',
  });
  if (ya) keluar();
}

/** Pastikan pengguna admin. Kasir diarahkan ke layar kasir, yang belum login ke halaman masuk. */
export async function mulaiAdmin() {
  const profil = await ambilProfil();
  if (!profil) {
    location.replace("index.html");
    return null;
  }
  if (profil.role !== "admin") {
    location.replace("kasir.html");
    return null;
  }
  $("#nav-nama").textContent = profil.nama;
  $("#nav-peran").textContent = "Admin";
  avatarInisial($("#nav-avatar"), profil.nama);
  $("#nav-keluar").addEventListener("click", konfirmasiKeluar);
  const tg = $("#adm-tanggal");
  const jam = $$("main span").find((s) =>
    /^\d{2}\.\d{2}$/.test(s.textContent.trim()),
  );
  const tik = () => {
    if (tg) tg.textContent = tanggalWib();
    if (jam) jam.textContent = jamWib();
  };
  tik();
  setInterval(tik, 30000);
  document.body.dataset.profil = profil.nama;
  return profil;
}

/** Tandai halaman yang belum terhubung ke database agar angka contoh tidak disangka data nyata. */
export function tandaiStatis() {
  const b = document.createElement("div");
  b.setAttribute("role", "status");
  b.className =
    "rounded-2xl bg-surface border border-status-warning text-on-surface font-label text-label-md px-lg py-sm";
  b.textContent =
    "Tampilan contoh: halaman ini belum terhubung ke database. Angka dan data di bawah hanya ilustrasi.";
  $("main").prepend(b);
  document.body.dataset.siap = "1";
}

/* ---------------------------------------------------------------- tanggal */
const iso = (d) => d.toISOString().slice(0, 10);
export function hariIni() {
  const b = bagianJakarta();
  return `${b.y}-${String(b.m).padStart(2, "0")}-${String(b.d).padStart(2, "0")}`;
}
export function geser(tgl, n) {
  const d = new Date(tgl + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
}
export function awalBulan(tgl) {
  return tgl.slice(0, 8) + "01";
}
/** 'hari' | '7hari' | 'bulan' -> { dari, sampai, dariPrev, sampaiPrev } */
export function rentang(kode) {
  const t = hariIni();
  const dari =
    kode === "hari" ? t : kode === "7hari" ? geser(t, -6) : awalBulan(t);
  const hari = Math.round((new Date(t) - new Date(dari)) / 86400000) + 1;
  return {
    dari,
    sampai: t,
    dariPrev: geser(dari, -hari),
    sampaiPrev: geser(dari, -1),
    hari,
  };
}

/* --------------------------------------------------------------- database */
export async function rpc(nama, args = {}) {
  const { data, error } = await sb.rpc(nama, args);
  if (error) throw error;
  return data;
}
export async function ambil(q) {
  const { data, error } = await q;
  if (error) throw error;
  return data;
}

/* ------------------------------------------------------------------ format */
const koma = (n, d = 1) =>
  n
    .toFixed(d)
    .replace(".", ",")
    .replace(/,0+$/, "")
    .replace(/(,\d*?)0+$/, "$1");
export function rupiahPendek(n) {
  const v = Math.abs(Number(n) || 0),
    s = n < 0 ? "-" : "";
  if (v >= 1e9) return `${s}Rp ${koma(v / 1e9, 2)} M`;
  if (v >= 1e6) return `${s}Rp ${koma(v / 1e6, 2)} jt`;
  if (v >= 1e3) return `${s}Rp ${koma(v / 1e3, 0)} rb`;
  return `${s}Rp ${Math.round(v)}`;
}
/** Food cost dalam kategori: Aman sampai target, Waspada sampai target + 5 poin, di atasnya Melebihi (sama dengan report_peringatan_food_cost). */
export const fcKategori = (pct, target) =>
  pct == null
    ? "–"
    : pct <= target
      ? "Aman"
      : pct <= target + 5
        ? "Waspada"
        : "Melebihi";
export const persen = (n, d = 1) =>
  `${(Number(n) || 0).toFixed(d).replace(".", ",")}%`;
export const bertanda = (n) =>
  (n > 0 ? "+" : n < 0 ? "-" : "") + rupiah(Math.abs(n));
export const kurung = (n) => (n ? `(${rupiah(Math.abs(n))})` : rupiah(0));

/* --------------------------------------------------------------- komponen */
/** Kelompok chip: kelas aktif/nonaktif diambil dari markup Stitch. */
export function kelompokChip(chips, onPilih, awal = 0) {
  const aktif =
    chips.find((c) => c.classList.contains("bg-primary")) || chips[0];
  const nonaktif = chips.find((c) => c !== aktif);
  const ON = [...aktif.classList],
    OFF = [...nonaktif.classList];
  const set = (c) =>
    chips.forEach((x) => {
      x.className = (x === c ? ON : OFF).join(" ");
      x.setAttribute("aria-pressed", x === c);
    });
  chips.forEach((c) =>
    c.addEventListener("click", () => {
      set(c);
      onPilih(c);
    }),
  );
  set(chips[awal]);
  return {
    pilih: (i) => {
      set(chips[i]);
      onPilih(chips[i]);
    },
  };
}
/** Saklar (role=switch) bergaya Stitch */
export function setSaklar(btn, on) {
  btn.setAttribute("aria-checked", on);
  btn.classList.toggle("bg-primary", on);
  btn.classList.toggle("bg-surface-container-high", !on);
  const k = btn.firstElementChild;
  if (k) {
    k.classList.toggle("translate-x-5", on);
    k.classList.toggle("translate-x-0", !on);
  }
}
/** Gandakan baris contoh: gunakan elemen pertama sebagai templat, kosongkan wadah, isi dari data. */
export function isiDaftar(wadah, tpl, data, isi) {
  wadah.querySelectorAll(":scope > [data-baris]").forEach((x) => x.remove());
  data.forEach((d, i) => {
    const r = tpl.cloneNode(true);
    r.setAttribute("data-baris", "");
    isi(r, d, i);
    wadah.appendChild(r);
  });
}
export function tampilGalat(e) {
  console.error(e);
  toast("Gagal memuat data: " + pesanError(e), 6000);
}

/** Kontrol rentang tanggal (dua input + tombol Terapkan). Mengembalikan elemen untuk dipasang. */
export function buatKontrolRentang(awal, onTerapkan) {
  const kelas =
    "min-h-[44px] px-md rounded-md bg-surface border border-outline-subtle font-body text-body-sm text-on-surface focus:border-primary focus:outline-none";
  const f = document.createElement("div");
  f.className = "flex flex-wrap items-center gap-xs";
  f.id = "adm-tools";
  f.innerHTML = `<label class="sr-only" for="tgl-dari">Dari tanggal</label><input id="tgl-dari" type="date" class="${kelas}" />
    <span class="font-body text-body-sm text-on-surface-muted">s.d.</span>
    <label class="sr-only" for="tgl-sampai">Sampai tanggal</label><input id="tgl-sampai" type="date" class="${kelas}" />
    <button id="tgl-terapkan" type="button" class="min-h-[44px] px-md rounded-md bg-surface border border-outline-subtle text-on-surface font-label text-label-md hover:bg-surface-tile">Terapkan</button>`;
  f.querySelector("#tgl-dari").value = awal.dari;
  f.querySelector("#tgl-sampai").value = awal.sampai;
  f.querySelector("#tgl-terapkan").addEventListener("click", () => {
    const a = f.querySelector("#tgl-dari").value,
      b = f.querySelector("#tgl-sampai").value;
    if (!a || !b || a > b) {
      toast("Rentang tanggal tidak valid");
      return;
    }
    onTerapkan({ dari: a, sampai: b });
  });
  return f;
}
export const tglPanjang = (iso) => {
  const [y, m, d] = iso.split("-");
  return `${d} ${["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"][+m - 1]} ${y}`;
};

/* ------------------------------------------------------- formulir dan dialog */
export const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
/** Angka dengan koma desimal Indonesia, tanpa pembulatan ke bilangan bulat (stok bisa pecahan). */
export const desimal = (n, d = 3) =>
  (Number(n) || 0).toLocaleString("id-ID", { maximumFractionDigits: d });
export const rupiahDes = (n) => "Rp " + desimal(n, 2);
export const KELAS_INPUT =
  "w-full min-h-[44px] px-md rounded-md bg-surface-container-low border border-outline-subtle font-body text-body-md text-on-surface focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none";
export const medan = (label, isi) =>
  `<label class="flex flex-col gap-xs"><span class="font-label text-label-sm text-on-surface">${label}</span>${isi}</label>`;

/** Dialog berisi formulir. kirim(form) dijalankan saat Simpan; error yang dilempar tampil di dialog.
 *  Mengembalikan Promise<boolean>: true bila tersimpan. siap(form) opsional untuk menyambung perilaku. */
export function dialogForm({
  judul,
  isi,
  tombol = "Simpan",
  bahaya = false,
  siap,
  kirim,
}) {
  return new Promise((resolve) => {
    const ov = document.createElement("div");
    ov.className =
      "fixed inset-0 z-50 bg-primary/45 flex items-center justify-center p-md overflow-y-auto";
    ov.innerHTML = `<form class="w-full max-w-[480px] my-auto bg-surface rounded-2xl p-lg shadow-[0_24px_64px_rgba(17,17,17,0.22)] flex flex-col gap-md" role="dialog" aria-modal="true" aria-labelledby="dlg-judul">
      <h2 id="dlg-judul" class="font-headline text-headline-md text-on-surface"></h2>
      <div data-isi class="flex flex-col gap-sm"></div>
      <p data-galat role="alert" class="font-label text-label-md text-status-error" hidden></p>
      <div class="flex items-center justify-end gap-sm">
        <button type="button" data-batal class="min-h-[44px] px-lg rounded-md bg-surface-tile text-on-surface font-label text-label-lg">Batal</button>
        <button type="submit" class="min-h-[44px] px-lg rounded-md ${bahaya ? "bg-status-error text-on-status-error" : "bg-primary text-on-primary"} font-label text-label-lg disabled:opacity-50"></button>
      </div></form>`;
    const f = ov.firstElementChild,
      ok = f.querySelector("[type=submit]"),
      galat = f.querySelector("[data-galat]");
    f.querySelector("h2").textContent = judul;
    f.querySelector("[data-isi]").innerHTML = isi;
    ok.textContent = tombol;
    const tutup = (v) => {
      document.removeEventListener("keydown", esk);
      ov.remove();
      resolve(v);
    };
    const esk = (e) => {
      if (e.key === "Escape") tutup(false);
    };
    document.addEventListener("keydown", esk);
    f.querySelector("[data-batal]").addEventListener("click", () =>
      tutup(false),
    );
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      ok.disabled = true;
      galat.hidden = true;
      try {
        await kirim(f);
        tutup(true);
      } catch (err) {
        galat.textContent = pesanError(err);
        galat.hidden = false;
        ok.disabled = false;
      }
    });
    document.body.appendChild(ov);
    if (siap) siap(f);
    (f.querySelector("input,select") || ok).focus();
  });
}
