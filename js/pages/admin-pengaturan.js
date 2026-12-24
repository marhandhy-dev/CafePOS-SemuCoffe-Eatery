import {
  mulaiAdmin,
  sb,
  ambil,
  esc,
  medan,
  KELAS_INPUT,
  dialogForm,
  setSaklar,
  pesanError,
  tampilGalat,
  toast,
  rpc,
  $,
  $$,
} from "../lib/admin.js";
import { keEmail } from "../lib/api.js";

// Pengaturan disimpan ke tabel settings (kunci -> jsonb) per kartu; akun mengubah tabel profiles. RLS: hanya admin.
// Format nilai mengikuti yang dibaca database dan kasir: pajak_rate pecahan (0,10), pembulatan angka (0 = tanpa), dll.
const BULAT = ["none", "100", "500"];
let me = null,
  set = {};

const v = (id) => $(id).value;
const angka = (id, label, { min = 0, maks = Infinity, bulat = false } = {}) => {
  const n = Number(v(id));
  if (
    v(id).trim() === "" ||
    !Number.isFinite(n) ||
    n < min ||
    n > maks ||
    (bulat && !Number.isInteger(n))
  )
    throw new Error(`${label} tidak valid`);
  return n;
};
const modePajak = () =>
  $('[data-tax-mode][aria-checked="true"]').dataset.taxMode === "inclusive";

/** Tiap kartu: baca() -> objek {kunci: nilai} yang akan disimpan; isi() -> tampilkan nilai dari database. */
const KARTU = {
  identitas: {
    isi: () => {
      $("#store-name").value = set.nama_toko ?? "";
      $("#store-address").value = set.alamat_toko ?? "";
      $("#receipt-footer").value = set.footer_struk ?? "";
    },
    baca: () => {
      if (!v("#store-name").trim()) throw new Error("Nama kafe wajib diisi");
      return {
        nama_toko: v("#store-name").trim(),
        alamat_toko: v("#store-address").trim(),
        footer_struk: v("#receipt-footer").trim(),
      };
    },
  },
  pajak: {
    isi: () => {
      $("#tax-rate").value =
        Math.round(Number(set.pajak_rate ?? 0.1) * 10000) / 100;
      pilihPajak(set.harga_termasuk_pajak === true);
    },
    baca: () => ({
      pajak_rate:
        Math.round(angka("#tax-rate", "Tarif pajak", { maks: 100 }) * 100) /
        10000,
      harga_termasuk_pajak: modePajak(),
    }),
  },
  pembulatan: {
    isi: () => {
      const n = Number(set.pembulatan ?? 100),
        sel = $("#rounding-rule"),
        nilai = n > 1 ? String(n) : "none";
      if (
        !BULAT.includes(nilai) &&
        !sel.querySelector(`option[value="${nilai}"]`)
      )
        sel.insertAdjacentHTML(
          "beforeend",
          `<option value="${nilai}">Rp${Number(nilai).toLocaleString("id-ID")}</option>`,
        );
      sel.value = nilai;
    },
    baca: () => ({
      pembulatan:
        v("#rounding-rule") === "none" ? 0 : Number(v("#rounding-rule")),
    }),
  },
  poin: {
    isi: () => {
      $("#points-spend").value = set.poin_kelipatan ?? 10000;
    },
    baca: () => ({
      poin_kelipatan: angka("#points-spend", "Nominal per poin", {
        min: 1,
        bulat: true,
      }),
    }),
  },
  kas: {
    isi: () => {
      $("#initial-cash").value = set.saldo_kas_awal ?? 0;
    },
    baca: () => ({ saldo_kas_awal: angka("#initial-cash", "Saldo kas awal") }),
  },
  kemasan: {
    isi: () => {
      $("#kemasan-nominal").value = set.biaya_kemasan ?? 0;
      $("#kemasan-tipe").value = set.kemasan_tipe ?? "take_away";
    },
    baca: () => ({
      biaya_kemasan: angka("#kemasan-nominal", "Biaya kemasan"),
      kemasan_tipe: v("#kemasan-tipe"),
    }),
  },
  foodcost: {
    isi: () => {
      $("#food-cost-target").value = set.target_food_cost ?? 35;
    },
    baca: () => ({
      target_food_cost: angka("#food-cost-target", "Target food cost", {
        min: 1,
        maks: 100,
      }),
    }),
  },
  shift: {
    isi: () => setSaklar($("#shift-switch"), set.wajib_shift !== false),
    baca: () => ({
      wajib_shift: $("#shift-switch").getAttribute("aria-checked") === "true",
    }),
  },
};
function pilihPajak(inklusif) {
  $$("[data-tax-mode]").forEach((b) => {
    const on = (b.dataset.taxMode === "inclusive") === inklusif;
    b.setAttribute("aria-checked", on);
    b.classList.toggle("bg-primary", on);
    b.classList.toggle("text-on-primary", on);
    b.classList.toggle("text-on-surface", !on);
  });
}

async function simpanKartu(nama, tombol) {
  let isi;
  try {
    isi = KARTU[nama].baca();
  } catch (e) {
    return toast(e.message, 4000);
  }
  tombol.disabled = true;
  const waktu = new Date().toISOString();
  const { error } = await sb.from("settings").upsert(
    Object.entries(isi).map(([kunci, nilai]) => ({
      kunci,
      nilai,
      updated_at: waktu,
    })),
    { onConflict: "kunci" },
  );
  tombol.disabled = false;
  if (error) return toast("Gagal menyimpan: " + pesanError(error), 5000);
  Object.assign(set, isi);
  KARTU[nama].isi();
  toast("Pengaturan disimpan");
}

/* ------------------------------------------------------------------ akun */
let akun = [];
const inisial = (n) =>
  n
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((x) => x[0])
    .join("")
    .toUpperCase();
function gambarAkun() {
  $("#akun-list").innerHTML =
    akun
      .map((a) => {
        const aku = a.id === me.id;
        return `<div class="flex items-center justify-between gap-sm p-sm rounded-lg bg-surface-container-low border border-outline-subtle" data-id="${a.id}">
      <div class="flex items-center gap-sm min-w-0">
        <div class="w-[36px] h-[36px] rounded-full bg-surface-tile flex items-center justify-center shrink-0"><span class="font-label text-label-sm text-on-surface">${esc(inisial(a.nama))}</span></div>
        <div class="flex flex-col min-w-0"><div class="flex items-center gap-xs">
          <span class="font-label text-label-md text-on-surface truncate">${esc(a.nama)}</span>
          <span class="font-label text-label-sm px-sm py-xs rounded-full ${a.role === "admin" ? "bg-primary text-on-primary" : "bg-surface-tile text-on-surface"} leading-none">${a.role === "admin" ? "Admin" : "Kasir"}</span>
          ${aku ? '<span class="font-body text-body-sm text-on-surface-muted">(Anda)</span>' : ""}</div></div>
      </div>
      <div class="flex items-center gap-sm shrink-0">
        <button type="button" data-ubah class="inline-flex items-center min-h-[36px] px-md rounded-full bg-surface-tile text-on-surface font-label text-label-sm hover:bg-surface-container-high">Ubah</button>
        <button aria-checked="${a.aktif}" aria-label="Status aktif ${esc(a.nama)}" ${aku ? 'disabled title="Anda tidak bisa menonaktifkan akun sendiri"' : ""} class="relative inline-flex items-center w-[48px] h-[28px] rounded-full ${a.aktif ? "bg-primary" : "bg-surface-container-high"} p-xs transition-colors duration-state-change shrink-0 ${aku ? "opacity-50" : ""}" data-user-switch role="switch" type="button"><span class="w-[20px] h-[20px] rounded-full bg-surface ${a.aktif ? "translate-x-[20px]" : "translate-x-0"} transition-transform duration-state-change"></span></button>
      </div></div>`;
      })
      .join("") ||
    '<p class="font-body text-body-md text-on-surface-muted">Belum ada akun.</p>';
}
function formAkun(a) {
  const aku = a.id === me.id;
  return dialogForm({
    judul: `Ubah akun: ${a.nama}`,
    isi:
      medan(
        "Nama",
        `<input name="nama" required maxlength="60" value="${esc(a.nama)}" class="${KELAS_INPUT}"/>`,
      ) +
      medan(
        aku ? "Peran (tidak bisa diubah pada akun sendiri)" : "Peran",
        `<select name="role" ${aku ? "disabled" : ""} class="${KELAS_INPUT}"><option value="kasir" ${a.role === "kasir" ? "selected" : ""}>Kasir</option><option value="admin" ${a.role === "admin" ? "selected" : ""}>Admin</option></select>`,
      ) +
      '<p class="font-body text-body-sm text-on-surface-muted">Admin dapat membuka semua halaman admin dan mengubah data.</p>' +
      // kata sandi lama tidak bisa dilihat (hanya disimpan sebagai hash); admin hanya bisa menggantinya
      (a.role === "kasir"
        ? medan(
            "Kata sandi baru (kosongkan bila tidak diganti)",
            `<input name="sandi" type="password" minlength="8" maxlength="72" autocomplete="new-password" class="${KELAS_INPUT}"/>`,
          ) +
          '<p class="font-body text-body-sm text-on-surface-muted">Beri tahu kasir kata sandi barunya secara langsung. Kasir yang sedang masuk akan keluar otomatis.</p>'
        : ""),
    kirim: async (f) => {
      const nama = f.elements.nama.value.trim();
      if (!nama) throw new Error("Nama wajib diisi");
      const sandi = f.elements.sandi?.value;
      if (sandi)
        await rpc("atur_ulang_sandi", { p_id: a.id, p_password: sandi });
      const { error } = await sb
        .from("profiles")
        .update({ nama, role: aku ? a.role : f.elements.role.value })
        .eq("id", a.id);
      if (error) throw error;
    },
  });
}
const segarAkun = async () => {
  akun = await ambil(
    sb
      .from("profiles")
      .select("id,nama,role,aktif")
      .order("role")
      .order("nama"),
  );
  gambarAkun();
};

mulaiAdmin().then(async (p) => {
  if (!p) return;
  me = p;
  $$("[data-tax-mode]").forEach((b) =>
    b.addEventListener("click", () =>
      pilihPajak(b.dataset.taxMode === "inclusive"),
    ),
  );
  const sw = $("#shift-switch");
  sw.addEventListener("click", () =>
    setSaklar(sw, sw.getAttribute("aria-checked") !== "true"),
  );
  $$("article[data-kartu]").forEach((k) => {
    const t = k.querySelector("[data-save-btn]");
    if (t) t.addEventListener("click", () => simpanKartu(k.dataset.kartu, t));
  });
  $("#akun-list").addEventListener("click", async (e) => {
    const baris = e.target.closest("[data-id]");
    if (!baris) return;
    const a = akun.find((x) => x.id === baris.dataset.id);
    if (e.target.closest("[data-ubah]")) {
      if (await formAkun(a)) {
        toast("Akun disimpan");
        await segarAkun().catch(tampilGalat);
      }
      return;
    }
    const tg = e.target.closest("[data-user-switch]");
    if (!tg || tg.disabled) return;
    const on = tg.getAttribute("aria-checked") !== "true";
    tg.disabled = true;
    const { error } = await sb
      .from("profiles")
      .update({ aktif: on })
      .eq("id", a.id);
    if (error) {
      tg.disabled = false;
      return toast("Gagal mengubah akun: " + pesanError(error), 5000);
    }
    a.aktif = on;
    gambarAkun();
    toast(on ? "Akun diaktifkan" : "Akun dinonaktifkan");
  });
  $("#akun-tambah").addEventListener("click", async () => {
    const ok = await dialogForm({
      judul: "Tambah Kasir",
      isi:
        medan(
          "Nama",
          `<input name="nama" required maxlength="60" class="${KELAS_INPUT}"/>`,
        ) +
        medan(
          "Username untuk masuk",
          `<input name="username" required autocomplete="off" autocapitalize="none" class="${KELAS_INPUT}"/>`,
        ) +
        medan(
          "Kata sandi (minimal 8 karakter)",
          `<input name="sandi" type="password" required minlength="8" maxlength="72" autocomplete="new-password" class="${KELAS_INPUT}"/>`,
        ),
      kirim: async (f) => {
        const { nama, username, sandi } = f.elements;
        await rpc("tambah_kasir", {
          p_nama: nama.value,
          p_email: keEmail(username.value),
          p_password: sandi.value,
        });
      },
    });
    if (ok) {
      toast("Kasir ditambahkan");
      await segarAkun().catch(tampilGalat);
    }
  });
  try {
    set = Object.fromEntries(
      (await ambil(sb.from("settings").select("kunci,nilai"))).map((r) => [
        r.kunci,
        r.nilai,
      ]),
    );
    Object.values(KARTU).forEach((k) => k.isi());
    await segarAkun();
  } catch (e) {
    tampilGalat(e);
  }
  document.body.dataset.siap = "1";
});
