import {
  mulaiAdmin,
  sb,
  rpc,
  ambil,
  rupiah,
  esc,
  desimal,
  medan,
  KELAS_INPUT,
  dialogForm,
  tglPanjang,
  tampilGalat,
  toast,
  $,
} from "../lib/admin.js";
import { bagianJakarta } from "../lib/format.js";

// Daftar member dari member_ringkasan() (admin); tambah lewat tambah_member() agar nomor berurutan; ubah langsung ke tabel members (RLS: admin).
const PER = 15;
let rows = [],
  hal = 1;
const tgl = (iso) => {
  if (!iso) return "–";
  const b = bagianJakarta(new Date(iso));
  return tglPanjang(
    `${b.y}-${String(b.m).padStart(2, "0")}-${String(b.d).padStart(2, "0")}`,
  );
};
const bersih = (t) => (t || "").replace(/[^0-9+]/g, "") || null; // sama dengan aturan di tambah_member

function tersaring() {
  const q = $("#mb-cari").value.trim().toLowerCase(),
    angka = q.replace(/[^0-9+]/g, "");
  const nomor = !/[a-z]/i.test(q) && angka; // cari di telepon hanya bila yang diketik angka (agar "M0004" tidak cocok ke telepon)
  return rows.filter(
    (m) =>
      !q ||
      m.nama.toLowerCase().includes(q) ||
      m.no_member.toLowerCase().includes(q) ||
      (nomor && (m.telepon || "").includes(nomor)),
  );
}
function gambar() {
  const hasil = tersaring(),
    n = Math.ceil(hasil.length / PER);
  hal = Math.min(hal, Math.max(1, n));
  const dari = (hal - 1) * PER,
    tampil = hasil.slice(dari, dari + PER);
  $("#mb-jumlah").textContent = `${rows.length} member`;
  $("#mb-body").innerHTML =
    tampil
      .map(
        (m) => `<tr class="hover:bg-surface-container-low" data-id="${m.id}">
    <td class="py-sm px-xs font-body text-body-sm text-on-surface-muted tabular-nums whitespace-nowrap">${esc(m.no_member)}</td>
    <td class="py-sm px-xs font-label text-label-md text-on-surface">${esc(m.nama)}</td>
    <td class="py-sm px-xs font-body text-body-sm text-on-surface-muted tabular-nums whitespace-nowrap">${esc(m.telepon || "–")}</td>
    <td class="py-sm px-xs font-label text-label-md text-on-surface text-right tabular-nums">${desimal(m.poin, 0)}</td>
    <td class="py-sm px-xs font-body text-body-sm text-on-surface-muted text-right tabular-nums">${desimal(m.jumlah_transaksi, 0)}</td>
    <td class="py-sm px-xs font-label text-label-md text-on-surface text-right tabular-nums whitespace-nowrap">${rupiah(m.total_belanja)}</td>
    <td class="py-sm px-xs font-body text-body-sm text-on-surface-muted tabular-nums whitespace-nowrap">${tgl(m.terakhir_belanja)}</td>
    <td class="py-sm px-xs font-body text-body-sm text-on-surface-muted tabular-nums whitespace-nowrap">${tgl(m.created_at)}</td>
    <td class="py-sm px-xs text-right"><button type="button" data-ubah class="inline-flex items-center min-h-[36px] px-md rounded-full bg-surface-tile text-on-surface font-label text-label-sm hover:bg-surface-container-high">Ubah</button></td></tr>`,
      )
      .join("") ||
    `<tr><td colspan="9" class="py-lg font-body text-body-md text-on-surface-muted">${rows.length ? "Tidak ada member yang cocok." : 'Belum ada member. Klik "Tambah Member" atau daftarkan dari layar kasir.'}</td></tr>`;
  $("#mb-ringkas").textContent = hasil.length
    ? `Menampilkan ${dari + 1}–${dari + tampil.length} dari ${hasil.length} member`
    : "";
  const tb =
    "inline-flex items-center justify-center w-9 h-9 rounded-full font-label text-label-sm";
  const ik = (nama, label, h, off) =>
    `<button type="button" aria-label="${label}" data-hal="${h}" ${off ? "disabled" : ""} class="${tb} bg-surface-tile text-on-surface hover:bg-surface-container-high disabled:opacity-40"><span aria-hidden="true" class="material-symbols-outlined text-[18px]">${nama}</span></button>`;
  $("#mb-halaman").innerHTML =
    n <= 1
      ? ""
      : ik("chevron_left", "Halaman sebelumnya", hal - 1, hal <= 1) +
        `<span class="px-sm font-label text-label-sm text-on-surface-muted tabular-nums">${hal} / ${n}</span>` +
        ik("chevron_right", "Halaman berikutnya", hal + 1, hal >= n);
}

const muat = async () => {
  rows = await rpc("member_ringkasan");
  gambar();
};
const segarkan = () => muat().catch(tampilGalat);

function formMember(m) {
  const v = m || { nama: "", telepon: "", poin: 0 };
  return dialogForm({
    judul: m ? `Ubah ${m.no_member}` : "Tambah Member",
    tombol: m ? "Simpan" : "Tambah",
    isi:
      medan(
        "Nama",
        `<input name="nama" required maxlength="60" value="${esc(v.nama)}" class="${KELAS_INPUT}"/>`,
      ) +
      medan(
        "Nomor telepon (opsional)",
        `<input name="telepon" type="tel" inputmode="tel" maxlength="20" value="${esc(v.telepon || "")}" class="${KELAS_INPUT}"/>`,
      ) +
      (m
        ? medan(
            "Poin (koreksi manual)",
            `<input name="poin" required type="number" min="0" step="1" inputmode="numeric" value="${esc(v.poin)}" class="${KELAS_INPUT} tabular-nums"/>`,
          ) +
          '<p class="font-body text-body-sm text-on-surface-muted">Poin bertambah otomatis dari transaksi. Ubah hanya untuk koreksi.</p>'
        : ""),
    kirim: async (f) => {
      const nama = f.elements.nama.value.trim();
      if (!nama) throw new Error("Nama member wajib diisi");
      if (!m) {
        const { error } = await sb.rpc("tambah_member", {
          p_nama: nama,
          p_telepon: f.elements.telepon.value.trim() || null,
        });
        if (error) throw error;
        return;
      }
      const poin = Number(f.elements.poin.value);
      if (!Number.isInteger(poin) || poin < 0)
        throw new Error("Poin harus bilangan bulat, minimal 0");
      const tel = bersih(f.elements.telepon.value);
      if (tel) {
        // kolom telepon tidak unik di database, jadi cek duplikat di sini (tambah_member sudah mengeceknya sendiri)
        const dup = rows.find((x) => x.id !== m.id && x.telepon === tel);
        if (dup)
          throw new Error(
            `Nomor telepon sudah terdaftar atas nama ${dup.nama} (${dup.no_member})`,
          );
      }
      const { error } = await sb
        .from("members")
        .update({ nama, telepon: tel, poin })
        .eq("id", m.id);
      if (error) throw error;
    },
  });
}

mulaiAdmin().then(async (p) => {
  if (!p) return;
  $("#mb-cari").addEventListener("input", () => {
    hal = 1;
    gambar();
  });
  $("#mb-halaman").addEventListener("click", (e) => {
    const t = e.target.closest("[data-hal]");
    if (t && !t.disabled) {
      hal = Number(t.dataset.hal);
      gambar();
    }
  });
  $("#mb-tambah").addEventListener("click", async () => {
    if (await formMember(null)) {
      toast("Member ditambahkan");
      await segarkan();
    }
  });
  $("#mb-body").addEventListener("click", async (e) => {
    if (!e.target.closest("[data-ubah]")) return;
    const m = rows.find(
      (x) => x.id === Number(e.target.closest("tr").dataset.id),
    );
    if (m && (await formMember(m))) {
      toast("Member disimpan");
      await segarkan();
    }
  });
  try {
    await muat();
  } catch (e) {
    tampilGalat(e);
  }
  document.body.dataset.siap = "1";
});
