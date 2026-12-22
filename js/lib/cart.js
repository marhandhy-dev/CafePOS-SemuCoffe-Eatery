// Perhitungan total keranjang. Rumus sama dengan fungsi create_sale di database
// (PRD Bab 7.1); angka final tetap dihitung server saat pesanan disimpan.
const r2 = (x) => Math.round(x * 100) / 100;

/**
 * lines: [{ unit, qty, kena_pajak, diskon }]
 * cartDisc: [{ nilai }]
 * set: { pajak_rate, harga_termasuk_pajak, pembulatan, poin_kelipatan, biaya_kemasan, kemasan_tipe }
 * tipe: 'dine_in' | 'take_away' (menentukan apakah biaya kemasan berlaku)
 * subtotal yang dikembalikan hanya item; di database subtotal sudah ditambah biaya kemasan.
 */
export function biayaKemasan(set, tipe) {
  const nominal = Math.max(Number(set.biaya_kemasan ?? 0) || 0, 0);
  const berlaku = set.kemasan_tipe ?? "dine_in";
  return nominal > 0 && (berlaku === "semua" || berlaku === tipe) ? nominal : 0;
}

export function hitungTotal(lines, cartDisc, set, tipe = "dine_in") {
  const rate = Number(set.pajak_rate ?? 0.1);
  const inklusif = !!set.harga_termasuk_pajak;
  const bulat = Number(set.pembulatan ?? 100);
  let subtotal = 0,
    itemDisc = 0,
    netTotal = 0,
    netTax = 0;
  for (const l of lines) {
    const gross = l.unit * l.qty;
    const d = Math.min(Math.max(l.diskon || 0, 0), gross);
    subtotal += gross;
    itemDisc += d;
    netTotal += gross - d;
    if (l.kena_pajak) netTax += gross - d;
  }
  let cart = 0;
  for (const c of cartDisc || []) {
    const v = Math.min(Math.max(c.nilai || 0, 0), netTotal - cart);
    if (v > 0) cart += v;
  }
  const kemasan = lines.length ? biayaKemasan(set, tipe) : 0; // ditambahkan setelah diskon dan ikut kena pajak
  const netAfter = netTotal - cart + kemasan;
  const cartTax = netTotal > 0 ? r2((cart * netTax) / netTotal) : 0;
  const taxAfter = netTax - cartTax + kemasan;
  let dpp, pajak, sebelum, neto;
  if (inklusif) {
    pajak = Math.round((taxAfter * rate) / (1 + rate));
    dpp = taxAfter - pajak;
    sebelum = netAfter;
    neto = netAfter - pajak;
  } else {
    dpp = taxAfter;
    pajak = Math.round(dpp * rate);
    sebelum = netAfter + pajak;
    neto = netAfter;
  }
  const total = bulat > 1 ? Math.round(sebelum / bulat) * bulat : sebelum;
  return {
    subtotal,
    biaya_kemasan: kemasan,
    total_diskon: itemDisc + cart,
    penjualan_neto: neto,
    dpp,
    pajak,
    pembulatan: total - sebelum,
    total,
  };
}

export function poinDidapat(total, set) {
  const k = Number(set.poin_kelipatan ?? 10000);
  return k > 0 ? Math.floor(total / k) : 0;
}
