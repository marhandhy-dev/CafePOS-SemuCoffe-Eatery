import { keWebp } from "../lib/gambar.js";
import {
  mulaiAdmin,
  sb,
  ambil,
  rupiah,
  persen,
  esc,
  desimal,
  medan,
  KELAS_INPUT,
  dialogForm,
  tampilGalat,
  toast,
  $,
} from "../lib/admin.js";

// Semua tulis lewat tabel langsung: kebijakan RLS hanya mengizinkan admin menulis menu_items, recipes, dan menu_item_modifier_groups.
let S = {
  kat: [],
  menu: [],
  bahan: [],
  resep: [],
  grup: [],
  mig: [],
  rate: 0.1,
  incl: false,
  target: 35,
  pilih: null,
};

const BADGE =
  "inline-flex items-center px-sm py-0.5 rounded-full font-label text-label-sm";
const B_OK = `${BADGE} bg-surface-canvas text-status-success-text`,
  B_WARN = `${BADGE} bg-status-warning/20 text-on-status-warning`,
  B_ERR = `${BADGE} bg-status-error-surface text-on-status-error-surface`;
const IKON =
  '<span aria-hidden="true" class="material-symbols-outlined text-[18px] text-on-surface-muted">local_cafe</span>';

const bahanById = (id) => S.bahan.find((b) => b.id === id);
const resepDari = (mid) =>
  S.resep
    .filter((r) => r.menu_item_id === mid)
    .map((r) => ({ ...r, b: bahanById(r.ingredient_id) }))
    .filter((r) => r.b);

/** Sama dengan report_peringatan_food_cost: pembagi harga tanpa pajak bila harga sudah termasuk pajak. */
function hitung(m) {
  const res = resepDari(m.id);
  const biaya = res.reduce((s, r) => s + Number(r.qty) * Number(r.b.hpp), 0);
  const hn =
    S.incl && m.kena_pajak
      ? Number(m.harga_jual) / (1 + S.rate)
      : Number(m.harga_jual);
  const fc = res.length && hn > 0 ? Math.round((biaya / hn) * 1000) / 10 : null;
  const porsi = res.length
    ? Math.min(...res.map((r) => Math.floor(Number(r.b.stok) / Number(r.qty))))
    : null;
  const menipis = res.some((r) => Number(r.b.stok) <= Number(r.b.stok_min));
  return { res, biaya, hn, fc, porsi, menipis, margin: hn - biaya };
}
const kelasFc = (fc) =>
  fc == null || fc <= S.target ? B_OK : fc <= S.target + 5 ? B_WARN : B_ERR;
const fcTeks = (fc) => (fc == null ? "–" : persen(fc));

/** Foto dari foto_url; bila kosong atau gagal dimuat, tampil ikon cangkir. */
function pasangFoto(wadah, m, kelas) {
  wadah.innerHTML = IKON;
  if (!m.foto_url) return;
  const img = new Image();
  img.alt = "";
  img.className = kelas;
  img.onload = () => wadah.replaceChildren(img);
  img.src = m.foto_url;
}

/* ------------------------------------------------------------------ daftar */
function gambarDaftar() {
  const q = $("#menu-search").value.trim().toLowerCase(),
    k = $("#menu-cat-filter").value;
  const baris = S.menu.filter(
    (m) =>
      (k === "Semua" || String(m.category_id) === k) &&
      (!q ||
        m.nama.toLowerCase().includes(q) ||
        m.sku.toLowerCase().includes(q)),
  );
  const tb = $("#menu-table-body");
  tb.innerHTML =
    baris
      .map((m) => {
        const h = hitung(m),
          kat = S.kat.find((c) => c.id === m.category_id);
        const status = !m.aktif
          ? ["Nonaktif", B_WARN]
          : h.menipis
            ? ["Menipis", B_ERR]
            : ["Aktif", B_OK];
        return `<tr class="${m.id === S.pilih ? "bg-surface-canvas" : "hover:bg-surface-container-low"} cursor-pointer" data-id="${m.id}" tabindex="0" aria-selected="${m.id === S.pilih}">
      <td class="py-sm px-xs"><div class="w-9 h-9 rounded-sm bg-surface-tile overflow-hidden flex items-center justify-center" data-foto></div></td>
      <td class="py-sm px-xs font-body text-body-sm text-on-surface-muted tabular-nums whitespace-nowrap">${esc(m.sku)}</td>
      <td class="py-sm px-xs font-label text-label-md text-on-surface">${esc(m.nama)}</td>
      <td class="py-sm px-xs font-body text-body-sm text-on-surface-muted">${esc(kat ? kat.nama : "Tanpa kategori")}</td>
      <td class="py-sm px-xs font-label text-label-md text-on-surface text-right tabular-nums whitespace-nowrap">${rupiah(m.harga_jual)}</td>
      <td class="py-sm px-xs font-body text-body-sm text-on-surface-muted text-right tabular-nums whitespace-nowrap">${h.res.length ? rupiah(h.biaya) : "–"}</td>
      <td class="py-sm px-xs text-right"><span class="${kelasFc(h.fc)} tabular-nums">${fcTeks(h.fc)}</span></td>
      <td class="py-sm px-xs font-label text-label-md ${h.porsi != null && h.porsi <= 10 ? "text-status-error" : "text-on-surface"} text-right tabular-nums">${h.porsi == null ? "–" : desimal(h.porsi, 0)}</td>
      <td class="py-sm px-xs"><span class="${status[1]}">${status[0]}</span></td></tr>`;
      })
      .join("") ||
    '<tr><td colspan="9" class="py-lg font-body text-body-md text-on-surface-muted">Tidak ada menu yang cocok.</td></tr>';
  baris.forEach((m, i) => {
    const w = tb.children[i].querySelector("[data-foto]");
    if (w) pasangFoto(w, m, "w-9 h-9 object-cover");
  });
  $("#menu-ringkas").textContent =
    `Menampilkan ${baris.length} dari ${S.menu.length} menu`;
}

/* ------------------------------------------------------------------ editor */
function gambarEditor() {
  const m = S.menu.find((x) => x.id === S.pilih);
  $("#ed-kosong").hidden = !!m;
  $("#ed-isi").hidden = !m;
  $("#ed-varian-box").hidden = !m;
  if (!m) return;
  const h = hitung(m),
    kat = S.kat.find((c) => c.id === m.category_id);
  pasangFoto($("#ed-foto"), m, "w-full h-full object-cover");
  $("#ed-nama").textContent = m.nama;
  $("#ed-sub").textContent =
    `${m.sku} • ${kat ? kat.nama : "Tanpa kategori"}${m.aktif ? "" : " • Nonaktif"}`;
  $("#ed-resep").innerHTML =
    h.res
      .map(
        (r) => `<tr data-ing="${r.ingredient_id}">
    <td class="py-sm font-body text-body-md text-on-surface">${esc(r.b.nama)}</td>
    <td class="py-sm font-body text-body-sm text-on-surface-muted text-right tabular-nums">${desimal(r.qty)} ${esc(r.b.satuan)}</td>
    <td class="py-sm font-label text-label-md text-on-surface text-right tabular-nums">${rupiah(Number(r.qty) * Number(r.b.hpp))}</td>
    <td class="py-sm pl-sm text-right whitespace-nowrap">
      <button type="button" data-aksi="ubah" aria-label="Ubah takaran ${esc(r.b.nama)}" class="inline-flex items-center justify-center w-9 h-9 rounded-full hover:bg-surface-tile"><span aria-hidden="true" class="material-symbols-outlined text-[18px]">edit</span></button>
      <button type="button" data-aksi="hapus" aria-label="Hapus ${esc(r.b.nama)} dari resep" class="inline-flex items-center justify-center w-9 h-9 rounded-full hover:bg-surface-tile"><span aria-hidden="true" class="material-symbols-outlined text-[18px]">delete</span></button></td></tr>`,
      )
      .join("") ||
    '<tr><td colspan="4" class="py-md font-body text-body-sm text-on-surface-muted">Belum ada resep. Tanpa resep, stok bahan tidak berkurang saat menu terjual.</td></tr>';
  $("#ed-biaya").textContent = h.res.length ? rupiah(h.biaya) : "–";
  $("#ed-harga").textContent = rupiah(m.harga_jual);
  const fc = $("#ed-fc");
  fc.textContent = fcTeks(h.fc);
  fc.classList.remove(
    "text-on-surface",
    "text-status-success-text",
    "text-on-status-warning",
    "text-status-error",
  );
  fc.classList.add(
    h.fc == null
      ? "text-on-surface"
      : h.fc <= S.target
        ? "text-status-success-text"
        : h.fc <= S.target + 5
          ? "text-on-status-warning"
          : "text-status-error",
  );
  $("#ed-margin").textContent = h.res.length ? rupiah(h.margin) : "–";
  const ids = new Set(
      S.mig.filter((x) => x.menu_item_id === m.id).map((x) => x.group_id),
    ),
    pasang = S.grup.filter((g) => ids.has(g.id)); // urutan grup tetap
  $("#ed-varian").innerHTML =
    pasang
      .map(
        (g) =>
          `<span class="inline-flex items-center px-md py-xs rounded-full bg-surface-tile text-on-surface font-label text-label-sm">${esc(g.nama)}</span>`,
      )
      .join("") ||
    '<span class="font-body text-body-sm text-on-surface-muted">Belum ada varian.</span>';
}
function pilih(id) {
  S.pilih = id;
  gambarDaftar();
  gambarEditor();
}

/* ------------------------------------------------------------------ muat */
async function muat() {
  const [kat, menu, bahan, resep, grup, mig, set] = await Promise.all([
    ambil(sb.from("categories").select("id,nama").order("urutan")),
    ambil(sb.from("menu_items").select("*").order("sku")),
    ambil(
      sb
        .from("ingredients")
        .select("id,kode,nama,satuan,stok,stok_min,hpp,aktif")
        .order("nama"),
    ),
    ambil(sb.from("recipes").select("menu_item_id,ingredient_id,qty")),
    ambil(sb.from("modifier_groups").select("id,nama").order("urutan")),
    ambil(sb.from("menu_item_modifier_groups").select("menu_item_id,group_id")),
    ambil(
      sb
        .from("settings")
        .select("kunci,nilai")
        .in("kunci", [
          "pajak_rate",
          "harga_termasuk_pajak",
          "target_food_cost",
        ]),
    ),
  ]);
  const s = Object.fromEntries(set.map((x) => [x.kunci, x.nilai]));
  S = {
    ...S,
    kat,
    menu,
    bahan,
    resep,
    grup,
    mig,
    rate: Number(s.pajak_rate ?? 0.1),
    incl: s.harga_termasuk_pajak === true,
    target: Number(s.target_food_cost ?? 35),
  };
  const sel = $("#menu-cat-filter"),
    nilai = sel.value || "Semua";
  sel.innerHTML =
    '<option value="Semua">Semua Kategori</option>' +
    kat.map((c) => `<option value="${c.id}">${esc(c.nama)}</option>`).join("");
  sel.value = [...sel.options].some((o) => o.value === nilai) ? nilai : "Semua";
  if (!menu.some((m) => m.id === S.pilih))
    S.pilih = menu.length ? menu[0].id : null;
  gambarDaftar();
  gambarEditor();
}
const segarkan = () => muat().catch(tampilGalat);

/* ------------------------------------------------------------------ foto */
const BUCKET = "menu-foto",
  AWAL_URL = `/object/public/${BUCKET}/`;
/** Ubah ke WebP lalu unggah ke Storage. Mengembalikan { path, url }. */
async function unggahFoto(file) {
  if (!file.type.startsWith("image/"))
    throw new Error("Berkas harus berupa gambar");
  if (file.size > 15 * 1024 * 1024)
    throw new Error("Ukuran gambar maksimal 15 MB");
  const blob = await keWebp(file),
    path = `${crypto.randomUUID()}.webp`;
  const { error } = await sb.storage.from(BUCKET).upload(path, blob, {
    contentType: "image/webp",
    cacheControl: "31536000",
  });
  if (error)
    throw new Error(
      /bucket not found/i.test(error.message)
        ? "Bucket foto belum dibuat: jalankan database/migrasi_foto_menu.sql di Supabase"
        : "Gagal mengunggah foto: " + error.message,
    );
  return {
    path,
    url: sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl,
  };
}
/** Hapus berkas lama dari Storage bila alamatnya milik bucket kita; gagal tidak mengganggu simpan menu. */
async function hapusFoto(url) {
  const i = (url || "").indexOf(AWAL_URL);
  if (i < 0) return;
  try {
    await sb.storage
      .from(BUCKET)
      .remove([
        decodeURIComponent(url.slice(i + AWAL_URL.length).split("?")[0]),
      ]);
  } catch {
    /* abaikan */
  }
}

/** Saran SKU: awalan dari menu lain di kategori yang sama + nomor berikutnya (mis. KOP-004). Kategori kosong: 3 huruf pertama nama kategori. */
function saranSku(catId) {
  const kat = S.kat.find((c) => c.id === Number(catId));
  if (!kat) return "";
  const pola = /^(.*?)(\d+)$/;
  const ada = S.menu
    .filter((m) => m.category_id === kat.id)
    .map((m) => pola.exec(m.sku))
    .filter(Boolean);
  const awalan = ada.length
    ? ada[0][1]
    : kat.nama
        .replace(/[^A-Za-z]/g, "")
        .slice(0, 3)
        .toUpperCase() + "-";
  const noMaks = Math.max(
    0,
    ...ada.filter((x) => x[1] === awalan).map((x) => Number(x[2])),
  );
  return awalan + String(noMaks + 1).padStart(3, "0");
}

/* ------------------------------------------------------------------ dialog */
function formMenu(m) {
  const v = m || {
    sku: "",
    nama: "",
    deskripsi: "",
    category_id: S.kat[0]?.id ?? "",
    harga_jual: "",
    kena_pajak: true,
    foto_url: "",
    aktif: true,
  };
  const cek = (n, label, on) =>
    `<label class="flex items-center gap-sm min-h-[44px]"><input type="checkbox" name="${n}" ${on ? "checked" : ""} class="w-5 h-5 rounded-sm border-outline text-primary focus:ring-primary"/><span class="font-label text-label-md text-on-surface">${label}</span></label>`;
  return dialogForm({
    judul: m ? "Ubah Menu" : "Tambah Menu",
    tombol: m ? "Simpan" : "Tambah",
    isi:
      medan(
        "Nama menu",
        `<input name="nama" required maxlength="80" value="${esc(v.nama)}" class="${KELAS_INPUT}"/>`,
      ) +
      medan(
        "Kategori",
        `<select name="category_id" class="${KELAS_INPUT}"><option value="">Tanpa kategori</option>${S.kat.map((c) => `<option value="${c.id}" ${c.id === v.category_id ? "selected" : ""}>${esc(c.nama)}</option>`).join("")}</select>`,
      ) +
      medan(
        "SKU",
        `<input name="sku" required maxlength="30" value="${esc(v.sku)}" class="${KELAS_INPUT}"/>`,
      ) +
      medan(
        "Harga jual (Rp)",
        `<input name="harga_jual" required type="number" step="any" min="0" inputmode="decimal" value="${esc(v.harga_jual)}" class="${KELAS_INPUT} tabular-nums"/>`,
      ) +
      medan(
        "Deskripsi (opsional)",
        `<input name="deskripsi" maxlength="200" value="${esc(v.deskripsi)}" class="${KELAS_INPUT}"/>`,
      ) +
      `<div class="flex flex-col gap-xs"><span class="font-label text-label-sm text-on-surface">Foto menu (opsional)</span>
          <div class="flex items-center gap-sm"><div class="w-16 h-16 rounded-lg bg-surface-tile overflow-hidden flex items-center justify-center shrink-0" data-prev></div>
          <div class="flex flex-col gap-xs min-w-0"><input type="file" name="foto" accept="image/*" class="font-body text-body-sm text-on-surface w-full"/>
          ${v.foto_url ? '<label class="flex items-center gap-xs"><input type="checkbox" name="hapus_foto" class="w-4 h-4 rounded-sm border-outline text-primary focus:ring-primary"/><span class="font-body text-body-sm text-on-surface">Hapus foto saat ini</span></label>' : ""}
          <p class="font-body text-body-sm text-on-surface-muted">JPG, PNG, atau WebP. Otomatis diubah ke WebP dan diperkecil.</p></div></div></div>` +
      cek("kena_pajak", "Kena pajak", v.kena_pajak) +
      cek("aktif", "Tampil di layar kasir (aktif)", v.aktif),
    siap: (f) => {
      // SKU diisi otomatis saat kategori dipilih, selama admin belum mengetik sendiri (menu baru saja)
      if (!m) {
        let manual = false;
        f.elements.sku.addEventListener("input", () => (manual = true));
        const isi = () => {
          if (!manual)
            f.elements.sku.value = saranSku(f.elements.category_id.value);
        };
        f.elements.category_id.addEventListener("change", isi);
        isi();
      }
      const w = f.querySelector("[data-prev]");
      pasangFoto(w, v, "w-16 h-16 object-cover");
      f.elements.foto.addEventListener("change", () => {
        const x = f.elements.foto.files[0];
        if (x && x.type.startsWith("image/"))
          pasangFoto(
            w,
            { foto_url: URL.createObjectURL(x) },
            "w-16 h-16 object-cover",
          );
        else pasangFoto(w, v, "w-16 h-16 object-cover");
      });
    },
    kirim: async (f) => {
      const d = new FormData(f),
        baris = {
          sku: d.get("sku").trim(),
          nama: d.get("nama").trim(),
          category_id: d.get("category_id")
            ? Number(d.get("category_id"))
            : null,
          harga_jual: Number(d.get("harga_jual")),
          deskripsi: d.get("deskripsi").trim() || null,
          kena_pajak: d.get("kena_pajak") === "on",
          aktif: d.get("aktif") === "on",
        };
      if (!baris.sku || !baris.nama)
        throw new Error("SKU dan nama wajib diisi");
      if (!(baris.harga_jual >= 0)) throw new Error("Harga jual tidak valid");
      const file = f.elements.foto.files[0],
        hapus = !!(f.elements.hapus_foto && f.elements.hapus_foto.checked);
      const baru = file ? await unggahFoto(file) : null; // unggah dulu; bila simpan menu gagal, berkasnya dibuang lagi
      if (baru) baris.foto_url = baru.url;
      else if (hapus) baris.foto_url = null;
      const q = m
        ? sb.from("menu_items").update(baris).eq("id", m.id)
        : sb.from("menu_items").insert(baris);
      const { data, error } = await q.select("id").single();
      if (error) {
        if (baru) await hapusFoto(baru.url);
        throw new Error(
          error.code === "23505"
            ? "SKU sudah dipakai menu lain"
            : error.message,
        );
      }
      if (m && (baru || hapus)) await hapusFoto(m.foto_url);
      S.pilih = data.id;
    },
  });
}

function formResep(m, r) {
  const sudah = new Set(resepDari(m.id).map((x) => x.ingredient_id));
  const pilihan = S.bahan.filter(
    (b) => b.aktif && (r ? b.id === r.ingredient_id : !sudah.has(b.id)),
  );
  if (!pilihan.length) {
    toast("Semua bahan aktif sudah ada di resep ini");
    return;
  }
  return dialogForm({
    judul: r ? `Ubah takaran: ${r.b.nama}` : "Tambah Bahan ke Resep",
    isi:
      medan(
        "Bahan",
        `<select name="ingredient_id" ${r ? "disabled" : ""} class="${KELAS_INPUT}">${pilihan.map((b) => `<option value="${b.id}">${esc(b.nama)}</option>`).join("")}</select>`,
      ) +
      medan(
        'Takaran per 1 porsi <span data-sat class="text-on-surface-muted"></span>',
        `<input name="qty" required type="number" step="any" min="0.001" inputmode="decimal" value="${r ? esc(r.qty) : ""}" class="${KELAS_INPUT} tabular-nums"/>`,
      ),
    siap: (f) => {
      const s = f.elements.ingredient_id,
        t = f.querySelector("[data-sat]");
      const u = () => {
        t.textContent = `(${bahanById(Number(s.value))?.satuan || ""})`;
      };
      s.addEventListener("change", u);
      u();
    },
    kirim: async (f) => {
      const qty = Number(f.elements.qty.value);
      if (!(qty > 0)) throw new Error("Takaran harus lebih dari nol");
      const { error } = await sb.from("recipes").upsert(
        {
          menu_item_id: m.id,
          ingredient_id: r
            ? r.ingredient_id
            : Number(f.elements.ingredient_id.value),
          qty,
        },
        { onConflict: "menu_item_id,ingredient_id" },
      );
      if (error) throw error;
    },
  });
}

function formVarian(m) {
  if (!S.grup.length) {
    toast("Belum ada grup varian di database");
    return;
  }
  const pasang = new Set(
    S.mig.filter((x) => x.menu_item_id === m.id).map((x) => x.group_id),
  );
  return dialogForm({
    judul: `Varian untuk ${m.nama}`,
    isi:
      S.grup
        .map(
          (g) =>
            `<label class="flex items-center gap-sm min-h-[44px]"><input type="checkbox" name="g" value="${g.id}" ${pasang.has(g.id) ? "checked" : ""} class="w-5 h-5 rounded-sm border-outline text-primary focus:ring-primary"/><span class="font-label text-label-md text-on-surface">${esc(g.nama)}</span></label>`,
        )
        .join("") +
      '<p class="font-body text-body-sm text-on-surface-muted">Pilihan di dalam tiap grup (mis. Large +Rp 5.000) diatur langsung di tabel modifier_options.</p>',
    kirim: async (f) => {
      const baru = new Set(
        [...f.querySelectorAll("[name=g]:checked")].map((c) => Number(c.value)),
      );
      const tambah = [...baru]
          .filter((g) => !pasang.has(g))
          .map((g) => ({ menu_item_id: m.id, group_id: g })),
        buang = [...pasang].filter((g) => !baru.has(g));
      if (buang.length) {
        const { error } = await sb
          .from("menu_item_modifier_groups")
          .delete()
          .eq("menu_item_id", m.id)
          .in("group_id", buang);
        if (error) throw error;
      }
      if (tambah.length) {
        const { error } = await sb
          .from("menu_item_modifier_groups")
          .insert(tambah);
        if (error) throw error;
      }
    },
  });
}

/* ------------------------------------------------------------------ mulai */
mulaiAdmin().then(async (p) => {
  if (!p) return;
  const ini = () => S.menu.find((x) => x.id === S.pilih);
  $("#menu-search").addEventListener("input", gambarDaftar);
  $("#menu-cat-filter").addEventListener("change", gambarDaftar);
  const klikBaris = (e) => {
    const tr = e.target.closest("tr[data-id]");
    if (tr) pilih(Number(tr.dataset.id));
  };
  $("#menu-table-body").addEventListener("click", klikBaris);
  $("#menu-table-body").addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      klikBaris(e);
    }
  });
  $("#menu-tambah").addEventListener("click", async () => {
    if (await formMenu(null)) {
      toast("Menu ditambahkan");
      await segarkan();
    }
  });
  $("#ed-ubah").addEventListener("click", async () => {
    if (ini() && (await formMenu(ini()))) {
      toast("Menu disimpan");
      await segarkan();
    }
  });
  $("#ed-tambah-bahan").addEventListener("click", async () => {
    if (ini() && (await formResep(ini(), null))) {
      toast("Bahan ditambahkan");
      await segarkan();
    }
  });
  $("#ed-kelola-varian").addEventListener("click", async () => {
    if (ini() && (await formVarian(ini()))) {
      toast("Varian disimpan");
      await segarkan();
    }
  });
  $("#ed-resep").addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-aksi]");
    if (!btn) return;
    const m = ini(),
      r = resepDari(m.id).find(
        (x) => x.ingredient_id === Number(btn.closest("tr").dataset.ing),
      );
    if (btn.dataset.aksi === "ubah") {
      if (await formResep(m, r)) {
        toast("Takaran disimpan");
        await segarkan();
      }
      return;
    }
    if (!confirm(`Hapus ${r.b.nama} dari resep ${m.nama}?`)) return;
    const { error } = await sb
      .from("recipes")
      .delete()
      .eq("menu_item_id", m.id)
      .eq("ingredient_id", r.ingredient_id);
    if (error) return tampilGalat(error);
    toast("Bahan dihapus dari resep");
    await segarkan();
  });
  try {
    await muat();
  } catch (e) {
    tampilGalat(e);
  }
  document.body.dataset.siap = "1";
});
