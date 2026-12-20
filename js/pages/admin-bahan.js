import { mulaiAdmin, sb, rpc, ambil, rupiah, rupiahDes, desimal, esc, medan, KELAS_INPUT, dialogForm, setSaklar, tampilGalat, toast, $ } from '../lib/admin.js';
import { tanggalWib } from '../lib/format.js';
import { tanyaTeks } from '../lib/ui.js';

// Tulis stok lewat fungsi database (receive_stock, adjust_stock) agar HPP rata-rata, kartu stok, dan kas tetap konsisten.
// Data master bahan (kode, nama, stok minimum, aktif) ditulis langsung ke tabel ingredients (RLS: hanya admin).
const PER = 10;
let S = { bahan: [], sup: [], pilih: null, hal: 1 };

const BADGE = 'inline-flex items-center px-sm py-xs rounded-full font-label text-label-sm';
const B_OK = `${BADGE} bg-surface-canvas text-status-success-text`, B_WARN = `${BADGE} bg-status-warning/20 text-on-status-warning`, B_ERR = `${BADGE} bg-status-error-surface text-on-status-error-surface`, B_NET = `${BADGE} bg-surface-tile text-on-surface`;

const rp2 = (n) => 'Rp ' + Number(n).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); // HPP baru selalu 2 desimal
const ini = () => S.bahan.find(b => b.id === S.pilih);
/** Menipis = stok <= stok_min, sama dengan view v_bahan_menipis. */
const menipis = (b) => b.aktif && Number(b.stok) <= Number(b.stok_min);
function status(b) {
  const st = Number(b.stok), mn = Number(b.stok_min);
  if (!b.aktif) return ['Nonaktif', B_NET, 'text-on-surface'];
  if (st <= 0) return ['Habis', B_ERR, 'text-status-error'];
  if (st < mn) return ['Menipis', B_ERR, 'text-status-error'];
  if (st === mn) return ['Batas', B_WARN, 'text-on-status-warning'];
  return ['Aman', B_OK, 'text-on-surface'];
}

/* ------------------------------------------------------------------ tabel */
function saring() {
  const q = $('#table-search').value.trim().toLowerCase(), rendah = $('#low-stock-toggle').getAttribute('aria-checked') === 'true';
  return S.bahan.filter(b => (!q || b.nama.toLowerCase().includes(q) || b.kode.toLowerCase().includes(q)) && (!rendah || menipis(b)));
}
function gambarTabel() {
  const hasil = saring(), hal = Math.min(S.hal, Math.max(1, Math.ceil(hasil.length / PER)));
  S.hal = hal;
  const dari = (hal - 1) * PER, tampil = hasil.slice(dari, dari + PER);
  $('#ingredient-table-body').innerHTML = tampil.map(b => {
    const [teks, kls, warna] = status(b);
    return `<tr class="transition-colors duration-150 ease-out hover:bg-surface-tile cursor-pointer ${b.id === S.pilih ? 'bg-surface-container-low' : ''}" data-id="${b.id}" tabindex="0" aria-selected="${b.id === S.pilih}">
      <td class="py-sm px-xs font-body text-body-sm text-on-surface-muted tabular-nums whitespace-nowrap">${esc(b.kode)}</td>
      <td class="py-sm px-xs font-label text-label-md text-on-surface">${esc(b.nama)}</td>
      <td class="py-sm px-xs font-body text-body-sm text-on-surface-muted">${esc(b.satuan)}</td>
      <td class="py-sm px-xs font-label text-label-md ${warna} text-right tabular-nums">${desimal(b.stok)}</td>
      <td class="py-sm px-xs font-body text-body-sm text-on-surface-muted text-right tabular-nums">${desimal(b.stok_min)}</td>
      <td class="py-sm px-xs font-body text-body-sm text-on-surface-muted text-right tabular-nums whitespace-nowrap">${rupiahDes(b.hpp)}</td>
      <td class="py-sm pl-md pr-xs font-label text-label-md text-on-surface tabular-nums whitespace-nowrap">${rupiah(Number(b.stok) * Number(b.hpp))}</td>
      <td class="py-sm px-xs"><span class="${kls}">${teks}</span></td></tr>`;
  }).join('') || '<tr><td colspan="8" class="py-lg font-body text-body-md text-on-surface-muted">Tidak ada bahan yang cocok.</td></tr>';
  $('#bhn-ringkas').textContent = hasil.length ? `Menampilkan ${dari + 1}–${dari + tampil.length} dari ${hasil.length} bahan baku` : 'Tidak ada bahan';
  const n = Math.ceil(hasil.length / PER), tombol = 'inline-flex items-center justify-center w-9 h-9 rounded-full font-label text-label-sm';
  const ik = (nama, label, hal2, off) => `<button type="button" aria-label="${label}" data-hal="${hal2}" ${off ? 'disabled' : ''} class="${tombol} bg-surface-tile text-on-surface hover:bg-surface-container-high disabled:opacity-40"><span aria-hidden="true" class="material-symbols-outlined text-[18px]">${nama}</span></button>`;
  $('#bhn-halaman').innerHTML = n <= 1 ? '' : ik('chevron_left', 'Halaman sebelumnya', hal - 1, hal <= 1)
    + Array.from({ length: n }, (_, i) => `<button type="button" data-hal="${i + 1}" ${i + 1 === hal ? 'aria-current="page"' : ''} class="${tombol} ${i + 1 === hal ? 'bg-primary text-on-primary' : 'bg-surface-tile text-on-surface hover:bg-surface-container-high'}">${i + 1}</button>`).join('')
    + ik('chevron_right', 'Halaman berikutnya', hal + 1, hal >= n);
}

/* --------------------------------------------------------------- kartu stok */
let tiket = 0;
async function gambarKartu() {
  const b = ini(), ada = !!b, ya = ['#bhn-ubah', '#bhn-opname'];
  ya.forEach(s => { $(s).disabled = !ada; $(s).classList.toggle('opacity-50', !ada); });
  $('#kartu-stok-title').textContent = ada ? `Kartu Stok - ${b.nama}` : 'Kartu Stok';
  const tb = $('#kartu-stok-body'), ket = $('#kartu-stok-ket');
  if (!ada) { tb.innerHTML = '<tr><td colspan="7" class="py-md font-body text-body-sm text-on-surface-muted">Pilih bahan pada tabel untuk melihat kartu stoknya.</td></tr>'; ket.textContent = ''; return; }
  const saya = ++tiket;
  let rows;
  try { rows = await ambil(sb.from('stock_movements').select('*, profiles(nama,role)').eq('ingredient_id', b.id).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(20)); }
  catch (e) { return tampilGalat(e); }
  if (saya !== tiket) return; // pilihan bahan sudah berganti
  const tipe = { masuk: ['Masuk', B_OK, 'text-status-success-text'], keluar: ['Keluar', B_ERR, 'text-status-error'], void: ['Void', B_WARN, 'text-on-surface'], penyesuaian: ['Penyesuaian', B_NET, 'text-on-surface'] };
  tb.innerHTML = rows.map(r => {
    const [teks, kls, warna] = tipe[r.tipe] || [r.tipe, B_NET, 'text-on-surface'], q = Number(r.qty);
    const oleh = r.profiles ? `${r.profiles.nama} (${r.profiles.role === 'admin' ? 'Admin' : 'Kasir'})` : '–';
    return `<tr class="hover:bg-surface-container-low">
      <td class="py-sm px-xs font-body text-body-sm text-on-surface-muted tabular-nums whitespace-nowrap">${esc(tanggalWib(new Date(r.created_at)).replace(/^\S+, /, '').replace(' WIB', ''))}</td>
      <td class="py-sm px-xs"><span class="${kls}">${teks}</span></td>
      <td class="py-sm px-xs font-label text-label-md ${warna} text-right tabular-nums whitespace-nowrap">${q > 0 ? '+' : ''}${desimal(q)} ${esc(b.satuan)}</td>
      <td class="py-sm px-xs font-body text-body-sm text-on-surface-muted text-right tabular-nums whitespace-nowrap">${desimal(r.stok_sebelum)} ${esc(b.satuan)}</td>
      <td class="py-sm px-xs font-label text-label-md text-on-surface text-right tabular-nums whitespace-nowrap">${desimal(r.stok_sesudah)} ${esc(b.satuan)}</td>
      <td class="py-sm px-xs font-body text-body-sm text-on-surface tabular-nums">${esc(r.referensi || r.catatan || '–')}</td>
      <td class="py-sm px-xs font-body text-body-sm text-on-surface-muted">${esc(oleh)}</td></tr>`;
  }).join('') || '<tr><td colspan="7" class="py-md font-body text-body-sm text-on-surface-muted">Belum ada pergerakan stok untuk bahan ini.</td></tr>';
  ket.textContent = rows.length === 20 ? 'Menampilkan 20 pergerakan terbaru.' : '';
}

function pilih(id) { S.pilih = id; gambarTabel(); gambarKartu(); }

/* ------------------------------------------------------------------ muat */
async function muat() {
  const [bahan, sup, nilai] = await Promise.all([
    ambil(sb.from('ingredients').select('*').order('kode')),
    ambil(sb.from('suppliers').select('id,nama').order('nama')),
    rpc('report_nilai_persediaan'),
  ]);
  S.bahan = bahan; S.sup = sup;
  $('#bhn-nilai').textContent = `Nilai Persediaan ${rupiah((nilai[0] || {}).nilai_persediaan)}`;
  if (!bahan.some(b => b.id === S.pilih)) S.pilih = bahan.length ? bahan[0].id : null;
  gambarTabel(); await gambarKartu();
}
const segarkan = () => muat().catch(tampilGalat);

/* ------------------------------------------------------------------ bahan masuk */
const modal = () => $('#stock-in-modal');
function pratinjau() {
  const b = S.bahan.find(x => x.id === Number($('#stock-in-ingredient').value)), q = Number($('#stock-in-qty').value), c = Number($('#stock-in-cost').value);
  $('#stock-in-satuan').textContent = b ? `(${b.satuan})` : '';
  $('#stock-in-preview').textContent = b && q > 0 && c >= 0
    ? `Stok ${desimal(b.stok)} ${b.satuan}, HPP ${rupiahDes(b.hpp)} → Stok ${desimal(Number(b.stok) + q)} ${b.satuan}, HPP baru ${rp2((Number(b.stok) * Number(b.hpp) + c) / (Number(b.stok) + q))} per ${b.satuan}`
    : 'Isi jumlah dan total biaya untuk melihat HPP baru.';
}
function isiSupplier(pilihId = '') {
  $('#stock-in-supplier').innerHTML = '<option value="">Tanpa pemasok</option>' + S.sup.map(s => `<option value="${s.id}">${esc(s.nama)}</option>`).join('') + '<option value="__baru">+ Pemasok baru…</option>';
  $('#stock-in-supplier').value = String(pilihId);
}
function resetMasuk() {
  $('#stock-in-form').reset();
  const aktif = S.bahan.filter(b => b.aktif);
  $('#stock-in-ingredient').innerHTML = aktif.map(b => `<option value="${b.id}">${esc(b.nama)}</option>`).join('');
  if (ini() && ini().aktif) $('#stock-in-ingredient').value = String(S.pilih);
  isiSupplier(); setSaklar($('#cash-out-switch'), true); $('#stock-in-galat').hidden = true; pratinjau();
}
const tutupMasuk = () => { modal().hidden = true; document.removeEventListener('keydown', escMasuk); };
const escMasuk = (e) => { if (e.key === 'Escape') tutupMasuk(); };
function bukaMasuk() {
  if (!S.bahan.some(b => b.aktif)) { toast('Tambahkan bahan lebih dulu'); return; }
  resetMasuk(); modal().hidden = false; document.addEventListener('keydown', escMasuk); $('#stock-in-qty').focus();
}
async function simpanMasuk(e) {
  e.preventDefault();
  const galat = $('#stock-in-galat'), tombol = $('#save-drawer-btn'), q = Number($('#stock-in-qty').value), c = Number($('#stock-in-cost').value);
  galat.hidden = true;
  if (!(q > 0)) { galat.textContent = 'Jumlah harus lebih dari nol'; galat.hidden = false; return; }
  if (!(c >= 0)) { galat.textContent = 'Total biaya tidak valid'; galat.hidden = false; return; }
  tombol.disabled = true;
  try {
    const id = Number($('#stock-in-ingredient').value);
    await rpc('receive_stock', {
      p_ingredient_id: id, p_qty: q, p_total_biaya: c, p_supplier_id: $('#stock-in-supplier').value ? Number($('#stock-in-supplier').value) : null,
      p_referensi: $('#stock-in-ref').value.trim() || null, p_catatan: $('#stock-in-note').value.trim() || null, p_bayar: $('#cash-out-switch').getAttribute('aria-checked') === 'true',
    });
    S.pilih = id; tutupMasuk(); toast('Bahan masuk dicatat'); await segarkan();
  } catch (err) { galat.textContent = err.message || 'Gagal menyimpan'; galat.hidden = false; }
  finally { tombol.disabled = false; }
}

/* ------------------------------------------------------------------ dialog bahan */
function formBahan(b) {
  const v = b || { kode: '', nama: '', satuan: '', stok_min: 0, aktif: true };
  return dialogForm({
    judul: b ? 'Ubah Bahan' : 'Tambah Bahan', tombol: b ? 'Simpan' : 'Tambah',
    isi: medan('Kode', `<input name="kode" required maxlength="30" placeholder="mis. SGR" value="${esc(v.kode)}" class="${KELAS_INPUT} tabular-nums"/>`)
      + medan('Nama bahan', `<input name="nama" required maxlength="80" value="${esc(v.nama)}" class="${KELAS_INPUT}"/>`)
      + medan(b ? 'Satuan (tidak dapat diubah: dipakai resep dan kartu stok)' : 'Satuan (gr, ml, pcs, ...)', `<input name="satuan" required maxlength="12" ${b ? 'readonly' : ''} value="${esc(v.satuan)}" class="${KELAS_INPUT} ${b ? 'opacity-70' : ''}"/>`)
      + medan('Stok minimum', `<input name="stok_min" required type="number" step="any" min="0" inputmode="decimal" value="${esc(v.stok_min)}" class="${KELAS_INPUT} tabular-nums"/>`)
      + (b ? `<label class="flex items-center gap-sm min-h-[44px]"><input type="checkbox" name="aktif" ${v.aktif ? 'checked' : ''} class="w-5 h-5 rounded-sm border-outline text-primary focus:ring-primary"/><span class="font-label text-label-md text-on-surface">Aktif</span></label>`
        : '<p class="font-body text-body-sm text-on-surface-muted">Stok awal 0. Isi stok dan harga lewat Bahan Masuk agar HPP dan kartu stok tercatat.</p>'),
    kirim: async (f) => {
      const d = new FormData(f), baris = { kode: d.get('kode').trim(), nama: d.get('nama').trim(), stok_min: Number(d.get('stok_min')) };
      if (!baris.kode || !baris.nama) throw new Error('Kode dan nama wajib diisi');
      if (!(baris.stok_min >= 0)) throw new Error('Stok minimum tidak valid');
      if (b) baris.aktif = d.get('aktif') === 'on'; else { baris.satuan = d.get('satuan').trim(); if (!baris.satuan) throw new Error('Satuan wajib diisi'); }
      const q = b ? sb.from('ingredients').update(baris).eq('id', b.id) : sb.from('ingredients').insert(baris);
      const { data, error } = await q.select('id').single();
      if (error) throw new Error(error.code === '23505' ? 'Kode sudah dipakai bahan lain' : error.message);
      S.pilih = data.id;
    },
  });
}
function formOpname(b) {
  return dialogForm({
    judul: `Opname: ${b.nama}`, tombol: 'Simpan Penyesuaian',
    isi: `<p class="font-body text-body-md text-on-surface">Stok di sistem: <span class="font-label tabular-nums">${desimal(b.stok)} ${esc(b.satuan)}</span></p>`
      + medan(`Stok hasil hitung fisik (${esc(b.satuan)})`, `<input name="baru" required type="number" step="any" min="0" inputmode="decimal" value="${esc(b.stok)}" class="${KELAS_INPUT} tabular-nums"/>`)
      + medan('Alasan penyesuaian', `<input name="alasan" required maxlength="120" placeholder="mis. opname akhir bulan, tumpah, kedaluwarsa" class="${KELAS_INPUT}"/>`)
      + '<p class="font-body text-body-sm text-on-surface" data-info></p>',
    siap: (f) => { const info = f.querySelector('[data-info]'); const u = () => { const n = Number(f.elements.baru.value), s = Number(b.stok); info.textContent = n < s ? `Stok berkurang ${desimal(s - n)} ${b.satuan}: dicatat sebagai beban Selisih persediaan ${rupiah((s - n) * Number(b.hpp))}.` : ''; }; f.elements.baru.addEventListener('input', u); },
    kirim: async (f) => {
      const baru = Number(f.elements.baru.value), alasan = f.elements.alasan.value.trim();
      if (!(baru >= 0)) throw new Error('Stok baru tidak valid');
      if (!alasan) throw new Error('Alasan wajib diisi');
      await rpc('adjust_stock', { p_ingredient_id: b.id, p_stok_baru: baru, p_alasan: alasan });
    },
  });
}

/* ------------------------------------------------------------------ mulai */
mulaiAdmin().then(async (p) => {
  if (!p) return;
  const baris = (e) => { const tr = e.target.closest('tr[data-id]'); if (tr) pilih(Number(tr.dataset.id)); };
  $('#ingredient-table-body').addEventListener('click', baris);
  $('#ingredient-table-body').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); baris(e); } });
  $('#table-search').addEventListener('input', () => { S.hal = 1; gambarTabel(); });
  const sk = $('#low-stock-toggle'); sk.addEventListener('click', () => { setSaklar(sk, sk.getAttribute('aria-checked') !== 'true'); S.hal = 1; gambarTabel(); });
  $('#bhn-halaman').addEventListener('click', (e) => { const t = e.target.closest('[data-hal]'); if (t && !t.disabled) { S.hal = Number(t.dataset.hal); gambarTabel(); } });
  $('#bhn-tambah').addEventListener('click', async () => { if (await formBahan(null)) { toast('Bahan ditambahkan'); await segarkan(); } });
  $('#bhn-ubah').addEventListener('click', async () => { if (ini() && await formBahan(ini())) { toast('Bahan disimpan'); await segarkan(); } });
  $('#bhn-opname').addEventListener('click', async () => { if (ini() && await formOpname(ini())) { toast('Stok disesuaikan'); await segarkan(); } });
  // bahan masuk
  $('#open-drawer-btn').addEventListener('click', bukaMasuk);
  $('#close-drawer-btn').addEventListener('click', tutupMasuk);
  modal().addEventListener('mousedown', (e) => { if (e.target === modal()) tutupMasuk(); });
  $('#reset-drawer-btn').addEventListener('click', resetMasuk);
  $('#stock-in-form').addEventListener('submit', simpanMasuk);
  ['#stock-in-ingredient', '#stock-in-qty', '#stock-in-cost'].forEach(s => $(s).addEventListener('input', pratinjau));
  const cs = $('#cash-out-switch'); cs.addEventListener('click', () => setSaklar(cs, cs.getAttribute('aria-checked') !== 'true'));
  let terakhir = '';
  $('#stock-in-supplier').addEventListener('focus', (e) => { terakhir = e.target.value; });
  $('#stock-in-supplier').addEventListener('change', async (e) => {
    if (e.target.value !== '__baru') return;
    const nama = await tanyaTeks({ judul: 'Pemasok baru', placeholder: 'Nama pemasok', tombol: 'Simpan' });
    if (!nama) { e.target.value = terakhir; return; }
    const { data, error } = await sb.from('suppliers').insert({ nama }).select('id,nama').single();
    if (error) { e.target.value = terakhir; return tampilGalat(error); }
    S.sup.push(data); isiSupplier(data.id);
  });
  try { await muat(); } catch (e) { tampilGalat(e); }
  document.body.dataset.siap = '1';
});
