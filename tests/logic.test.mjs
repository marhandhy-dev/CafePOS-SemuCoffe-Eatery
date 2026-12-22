import test from 'node:test';
import assert from 'node:assert/strict';
import { hitungPromo, promoBerlaku } from '../js/lib/promo.js';
import { hitungTotal } from '../js/lib/cart.js';
import { rupiah, ambilAngka } from '../js/lib/format.js';

const lalu = new Date(Date.now() - 86400000).toISOString();
const depan = new Date(Date.now() + 30 * 86400000).toISOString();
const P = (o) => ({ aktif: true, mulai: lalu, selesai: depan, target: 'semua', cakupan: 'produk', prioritas: 0, params: {}, hari_berlaku: null, jam_mulai: null, jam_selesai: null, promotion_targets: [], ...o });
const KOPI = 1;
const promos = [
  P({ id: 1, nama: 'Happy Hour Kopi 20%', tipe: 'diskon_persen', cakupan: 'kategori', params: { persen: 20 }, jam_mulai: '14:00:00', jam_selesai: '17:00:00', prioritas: 10, promotion_targets: [{ category_id: KOPI, peran: 'target' }] }),
  P({ id: 2, nama: 'Beli 2 Gratis 1 Croissant', tipe: 'beli_x_gratis_y', params: { beli: 2, gratis: 1 }, prioritas: 10, promotion_targets: [{ menu_item_id: 10, peran: 'target' }] }),
  P({ id: 3, nama: 'Harga Member Matcha', tipe: 'harga_member', target: 'member', params: { harga: 26000 }, prioritas: 20, promotion_targets: [{ menu_item_id: 4, peran: 'target' }] }),
  P({ id: 4, nama: 'Paket Sarapan', tipe: 'bundling', params: { harga_paket: 40000 }, prioritas: 15, promotion_targets: [{ menu_item_id: 11, peran: 'pemicu', qty: 1 }, { menu_item_id: 1, peran: 'pemicu', qty: 1 }] }),
  P({ id: 5, nama: 'Belanja 100rb', tipe: 'min_belanja', cakupan: 'semua', params: { min: 100000, hadiah: { jenis: 'potongan', nominal: 10000 } } }),
];
const ctx = (jam, punyaMember = false, dow = 1) => ({ now: new Date(), dow, menit: jam * 60, punyaMember });
const SET = { pajak_rate: 0.10, harga_termasuk_pajak: false, pembulatan: 100, poin_kelipatan: 10000 };
const kopiSusuLarge = { menu_item_id: 2, category_id: KOPI, harga_dasar: 28000, unit: 32000, qty: 2, kena_pajak: true };
const croissant = { menu_item_id: 10, category_id: 5, harga_dasar: 22000, unit: 22000, qty: 3, kena_pajak: true };

test('pesanan contoh laporan: total 104.700', () => {
  const lines = [kopiSusuLarge, croissant];
  const r = hitungPromo(lines, promos, ctx(15));
  assert.equal(r.lines[0].diskon, 12800);
  assert.equal(r.lines[0].promo_id, 1);
  assert.equal(r.lines[1].diskon, 22000);
  assert.equal(r.lines[1].qty_gratis, 1);
  assert.deepEqual(r.cart, []);
  const t = hitungTotal(lines.map((l, i) => ({ ...l, diskon: r.lines[i].diskon })), r.cart, SET);
  assert.deepEqual(
    [t.subtotal, t.total_diskon, t.penjualan_neto, t.dpp, t.pajak, t.pembulatan, t.total],
    [130000, 34800, 95200, 95200, 9520, -20, 104700]);
});

test('happy hour tidak berlaku di luar jam', () => {
  const r = hitungPromo([kopiSusuLarge], promos, ctx(18));
  assert.equal(r.lines[0].diskon, 0);
  assert.equal(promoBerlaku(promos[0], ctx(14)), true);
  assert.equal(promoBerlaku(promos[0], ctx(17)), false); // jam selesai eksklusif
});

test('promo member hanya jika member ada; harga member', () => {
  const matcha = { menu_item_id: 4, category_id: 2, harga_dasar: 30000, unit: 30000, qty: 2, kena_pajak: true };
  assert.equal(hitungPromo([matcha], promos, ctx(10, false)).lines[0].diskon, 0);
  assert.equal(hitungPromo([matcha], promos, ctx(10, true)).lines[0].diskon, 8000);
});

test('bundling paket sarapan: hemat 6.000 dibagi proporsional', () => {
  const roti = { menu_item_id: 11, category_id: 5, harga_dasar: 22000, unit: 22000, qty: 1, kena_pajak: true };
  const amer = { menu_item_id: 1, category_id: KOPI, harga_dasar: 24000, unit: 24000, qty: 1, kena_pajak: true };
  const r = hitungPromo([roti, amer], promos, ctx(8));
  assert.equal(r.lines[0].diskon + r.lines[1].diskon, 6000);
  assert.equal(r.lines[0].promo_id, 4);
  assert.equal(r.lines[1].promo_id, 4);
});

test('prioritas: satu baris hanya satu promo (bundling prioritas 15 > happy hour 10)', () => {
  const roti = { menu_item_id: 11, category_id: 5, harga_dasar: 22000, unit: 22000, qty: 1, kena_pajak: true };
  const amer = { menu_item_id: 1, category_id: KOPI, harga_dasar: 24000, unit: 24000, qty: 1, kena_pajak: true };
  const r = hitungPromo([roti, amer], promos, ctx(15)); // jam happy hour aktif
  assert.equal(r.lines[1].promo_id, 4);
});

test('minimal belanja: potongan keranjang dari nilai setelah diskon item', () => {
  const nasgor = { menu_item_id: 6, category_id: 3, harga_dasar: 32000, unit: 32000, qty: 4, kena_pajak: true };
  const r = hitungPromo([nasgor], promos, ctx(12));
  assert.deepEqual(r.cart, [{ promotion_id: 5, nama: 'Belanja 100rb', nilai: 10000 }]);
  const t = hitungTotal([{ ...nasgor, diskon: 0 }], r.cart, SET);
  // neto 118.000 -> pajak 11.800 -> 129.800
  assert.deepEqual([t.total_diskon, t.penjualan_neto, t.pajak, t.total], [10000, 118000, 11800, 129800]);
});

test('minimal belanja tidak berlaku di bawah batas', () => {
  const r = hitungPromo([{ menu_item_id: 6, category_id: 3, harga_dasar: 32000, unit: 32000, qty: 3, kena_pajak: true }], promos, ctx(12));
  assert.deepEqual(r.cart, []);
});

test('hari berlaku dibatasi', () => {
  const p = P({ id: 9, nama: 'Weekend', tipe: 'diskon_persen', cakupan: 'semua', params: { persen: 10 }, hari_berlaku: [0, 6] });
  assert.equal(promoBerlaku(p, ctx(10, false, 6)), true);
  assert.equal(promoBerlaku(p, ctx(10, false, 3)), false);
});

test('mode harga sudah termasuk pajak', () => {
  const t = hitungTotal([{ unit: 11000, qty: 1, kena_pajak: true, diskon: 0 }], [], { ...SET, harga_termasuk_pajak: true, pembulatan: 0 });
  assert.deepEqual([t.pajak, t.dpp, t.penjualan_neto, t.total], [1000, 10000, 10000, 11000]);
});

test('menu bebas pajak', () => {
  const t = hitungTotal([{ unit: 66000, qty: 2, kena_pajak: false, diskon: 0 }], [], SET);
  assert.equal(t.pajak, 0); assert.equal(t.total, 132000);
});

test('format rupiah', () => {
  assert.equal(rupiah(104700), 'Rp 104.700');
  assert.equal(rupiah(-20), '-Rp 20');
  assert.equal(ambilAngka('Rp 110.000'), 110000);
});

test('ringkasAturan: ringkasan tiap tipe promo', async () => {
  const { ringkasAturan } = await import('../js/lib/promo.js');
  assert.equal(ringkasAturan({ tipe: 'diskon_persen', params: { persen: 20 } }), 'Diskon 20%');
  assert.equal(ringkasAturan({ tipe: 'potongan_nominal', params: { nominal: 3000, per: 'transaksi' } }), 'Potongan Rp 3.000 per transaksi');
  assert.equal(ringkasAturan({ tipe: 'beli_x_gratis_y', params: { beli: 2, gratis: 1 } }), 'Beli 2 gratis 1');
  assert.equal(ringkasAturan({ tipe: 'min_belanja', params: { min: 100000, hadiah: { jenis: 'persen', persen: 5 } } }), 'Belanja min. Rp 100.000, diskon 5%');
});

test('biaya kemasan: hanya untuk tipe yang dipilih, ikut kena pajak, tidak terkena diskon', async () => {
  const { biayaKemasan } = await import('../js/lib/cart.js');
  const item = [{ unit: 20000, qty: 1, diskon: 0, kena_pajak: true }];
  const set = { pajak_rate: 0.1, harga_termasuk_pajak: false, pembulatan: 100, biaya_kemasan: 5000, kemasan_tipe: 'take_away' };
  const a = hitungTotal(item, [], set, 'take_away');
  assert.equal(a.biaya_kemasan, 5000); assert.equal(a.subtotal, 20000); assert.equal(a.dpp, 25000); assert.equal(a.pajak, 2500); assert.equal(a.total, 27500);
  assert.equal(hitungTotal(item, [], set, 'dine_in').total, 22000);                          // tipe lain: tanpa kemasan
  assert.equal(hitungTotal(item, [], { ...set, kemasan_tipe: 'semua' }, 'dine_in').total, 27500);
  assert.equal(hitungTotal(item, [], { ...set, kemasan_tipe: 'dine_in' }, 'dine_in').total, 27500);   // bisa dipindah ke dine-in lewat Pengaturan
  assert.equal(hitungTotal(item, [], { ...set, harga_termasuk_pajak: true }, 'take_away').total, 25000);  // harga sudah termasuk pajak
  assert.equal(hitungTotal([], [], set, 'take_away').total, 0);                              // keranjang kosong: tanpa kemasan
  assert.equal(biayaKemasan({ biaya_kemasan: 5000 }, 'take_away'), 5000);                    // tanpa tipe tersimpan: bawaan take away
  assert.equal(biayaKemasan({}, 'take_away'), 0);                                            // tanpa nominal: tidak ada biaya
  assert.equal(biayaKemasan({ biaya_kemasan: -1000, kemasan_tipe: 'semua' }, 'dine_in'), 0);
});

