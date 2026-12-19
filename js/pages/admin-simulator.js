import { mulaiAdmin, rpc, rupiah, rupiahPendek, bertanda, kelompokChip, tampilGalat, hariIni, awalBulan, geser, toast, $, $$ } from '../lib/admin.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const PRESET = { pesimis: [0, 5, -10, 10, 5], realistis: [5, 0, -3, 8, 0], optimis: [5, 0, 8, 3, 0] };
const KUNCI = ['price', 'disc', 'vol', 'cost', 'fixed'];          // urutan: harga, diskon, volume, bahan, biaya tetap
const pasanganId = (k) => [$(`#input-${k}-pct`), $(`#range-${k}-pct`)];
let periode = null, chips, urutan = 0, timer;

const lbl = (a, b) => { const [y1, m1, d1] = a.split('-'), [y2, m2, d2] = b.split('-'); return `${+d1} ${BLN[+m1 - 1]} - ${+d2} ${BLN[+m2 - 1]} ${y2}`; };
function daftarPeriode() {
  const t = hariIni(), awal = awalBulan(t), akhirLalu = geser(awal, -1), awalLalu = awalBulan(akhirLalu);
  return [['bulan', 'Bulan ini', awal, t], ['7hari', '7 hari terakhir', geser(t, -6), t], ['hari', 'Hari ini', t, t], ['lalu', 'Bulan lalu', awalLalu, akhirLalu]];
}
const nilai = () => KUNCI.map(k => Number($(`#input-${k}-pct`).value) || 0);
const desimal = (n, d = 1) => (Math.round(Number(n) * 10 ** d) / 10 ** d).toString().replace('.', ',');
const bersih = (n) => (Number(n) < 0 ? `(${rupiah(Math.abs(n))})` : rupiah(n));
const tanda = (n, d = 1) => { const v = Math.round(Number(n) * 10 ** d) / 10 ** d; return (v > 0 ? '+' : v < 0 ? '-' : '') + desimal(Math.abs(v), d); };

function warnaDelta(el, delta, naikBaik) {
  el.classList.remove('text-status-success-text', 'text-status-error', 'text-on-surface-muted');
  el.classList.add(Math.abs(delta) < 1e-9 ? 'text-on-surface-muted' : ((delta > 0) === naikBaik ? 'text-status-success-text' : 'text-status-error'));
}

function isiTabel(da, sk) {
  const set = (id, a, b, fmtV, fmtD, naikBaik) => {
    const kolSk = $(`#sc-${id}`), kolDa = kolSk.previousElementSibling, kolDl = $(`#dl-${id}`);
    kolDa.textContent = fmtV(a); kolSk.textContent = fmtV(b); kolDl.textContent = fmtD(Number(b) - Number(a)); warnaDelta(kolDl, Number(b) - Number(a), naikBaik);
  };
  const rp = (n) => rupiah(n), dr = (n) => bertanda(n);
  set('porsi', da.porsi, sk.porsi, (n) => desimal(n), (n) => tanda(n), true);
  set('harga', da.harga_per_porsi, sk.harga_per_porsi, rp, dr, true);
  set('bahan', da.biaya_bahan_per_porsi, sk.biaya_bahan_per_porsi, rp, dr, false);
  set('neto', da.penjualan_neto, sk.penjualan_neto, rp, dr, true);
  set('hpp', da.hpp, sk.hpp, rp, dr, false);
  set('kotor', da.laba_kotor, sk.laba_kotor, rp, dr, true);
  set('tetap', da.biaya_tetap, sk.biaya_tetap, rp, dr, false);
  set('bersih', da.laba_bersih, sk.laba_bersih, bersih, dr, true);
  const bp = (x) => (x == null ? 'Tidak tercapai' : desimal(x));
  const br = (x) => (x == null ? 'Tidak tercapai' : rupiah(x));
  const dBp = (da.bep_porsi == null || sk.bep_porsi == null) ? null : Number(sk.bep_porsi) - Number(da.bep_porsi);
  const dBr = (da.bep_rupiah == null || sk.bep_rupiah == null) ? null : Number(sk.bep_rupiah) - Number(da.bep_rupiah);
  $('#sc-bep-porsi').previousElementSibling.textContent = bp(da.bep_porsi); $('#sc-bep-porsi').textContent = bp(sk.bep_porsi);
  $('#dl-bep-porsi').textContent = dBp == null ? '-' : tanda(dBp); warnaDelta($('#dl-bep-porsi'), dBp ?? 0, false);
  $('#sc-bep-rp').previousElementSibling.textContent = br(da.bep_rupiah); $('#sc-bep-rp').textContent = br(sk.bep_rupiah);
  $('#dl-bep-rp').textContent = dBr == null ? '-' : bertanda(dBr); warnaDelta($('#dl-bep-rp'), dBr ?? 0, false);
}

function isiInsight(da, sk) {
  const d = Number(sk.laba_bersih) - Number(da.laba_bersih);
  let h = Math.abs(d) < 0.5 ? 'Skenario ini tidak mengubah laba bersih' : `Skenario ini ${d > 0 ? 'memperbaiki' : 'menurunkan'} laba bersih <strong class="font-label">${rupiah(Math.abs(d))}</strong>`;
  h += Number(sk.laba_bersih) >= 0 ? ', dan periode ini sudah di atas titik impas.' : ', tetapi periode ini masih di bawah titik impas.';
  if (da.bep_porsi != null && sk.bep_porsi != null && Math.abs(Number(sk.bep_porsi) - Number(da.bep_porsi)) >= 0.05)
    h += ` Titik impas ${Number(sk.bep_porsi) < Number(da.bep_porsi) ? 'turun' : 'naik'} dari ${desimal(da.bep_porsi)} menjadi ${desimal(sk.bep_porsi)} porsi.`;
  $('#insight-text').innerHTML = h;
}

function gambar(da, sk) {
  const svg = $('svg[aria-label^="Grafik garis"]'); svg.innerHTML = '';
  const X0 = 72, X1 = 610, Y0 = 210, Y1 = 30;
  const el = (t, a, txt) => { const e = document.createElementNS(SVGNS, t); for (const k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; svg.appendChild(e); return e; };
  const f = { 'font-family': 'Inter, sans-serif', 'font-size': 11 };
  const set = [da, sk].map(x => ({ p: Number(x.harga_per_porsi), v: Number(x.biaya_bahan_per_porsi), F: Number(x.biaya_tetap), q: Number(x.porsi), bep: x.bep_porsi == null ? null : Number(x.bep_porsi) }));
  const maksQ = Math.max(50, Math.ceil(Math.max(...set.flatMap(s => [s.q, s.bep ?? 0])) * 1.35 / 50) * 50);
  const maksV = Math.max(...set.flatMap(s => [s.p * maksQ, s.F + s.v * maksQ])), langkah = 10 ** Math.floor(Math.log10(maksV || 1));
  const maksY = Math.ceil(maksV / langkah) * langkah, px = (q) => X0 + q / maksQ * (X1 - X0), py = (v) => Y0 - Math.max(0, v) / maksY * (Y0 - Y1);
  for (let i = 0; i <= 4; i++) {
    const y = Y0 - i * (Y0 - Y1) / 4;
    el('line', { x1: X0, x2: X1, y1: y, y2: y, stroke: '#E2E2E3', 'stroke-width': 1, ...(i ? { 'stroke-dasharray': '4 4' } : {}) });
    el('text', { ...f, x: 64, y: y + 4, fill: '#5D5E60', 'text-anchor': 'end' }, i === 0 ? 'Rp 0' : rupiahPendek(maksY * i / 4));
  }
  for (let i = 0; i <= 3; i++) el('text', { ...f, x: X0 + i * (X1 - X0) / 3, y: 232, fill: '#5D5E60', 'text-anchor': i === 0 ? 'middle' : i === 3 ? 'end' : 'middle' }, i === 0 ? '0' : `${Math.round(maksQ * i / 3)} porsi`);
  [[set[0], '#9CA3AF', 2], [set[1], '#111111', 2.5]].forEach(([s, warna, lebar]) => {
    el('line', { x1: X0, y1: py(s.F), x2: X1, y2: py(s.F + s.v * maksQ), stroke: warna, 'stroke-width': lebar, 'stroke-dasharray': '5 4', 'stroke-linecap': 'round' });
    el('line', { x1: X0, y1: Y0, x2: X1, y2: py(s.p * maksQ), stroke: warna, 'stroke-width': lebar, 'stroke-linecap': 'round' });
  });
  el('text', { ...f, x: X1 - 6, y: py(set[1].p * maksQ) - 8, fill: '#111111', 'font-weight': 600, 'text-anchor': 'end' }, 'Pendapatan');
  el('text', { ...f, x: X1 - 6, y: py(set[1].F + set[1].v * maksQ) - 8, fill: '#111111', 'font-weight': 600, 'text-anchor': 'end' }, 'Total Biaya');
  [[set[0], 'BEP Dasar', '#6B7280', 16], [set[1], 'BEP Skenario', '#111111', 34]].forEach(([s, nama, warna, dy]) => {
    if (s.bep == null) return;
    const cx = px(s.bep), cy = py(s.p * s.bep);
    el('circle', { cx, cy, r: 5, fill: '#FFFFFF', stroke: warna, 'stroke-width': 2.5 });
    el('text', { ...f, x: Math.min(cx, X1 - 40), y: Math.max(14, cy - dy + (nama === 'BEP Dasar' ? 4 : -2)), fill: warna, 'font-weight': 600, 'text-anchor': 'middle' }, `${nama} ${desimal(s.bep)}`);
  });
}

async function hitung() {
  const saya = ++urutan; const [h, d, v, b, t] = nilai();
  try {
    const rows = await rpc('simulate_whatif', { p_from: periode.dari, p_to: periode.sampai, p_harga_pct: h, p_diskon_pct: d, p_volume_pct: v, p_bahan_pct: b, p_biaya_tetap_pct: t });
    if (saya !== urutan) return;
    $('#empty-state').hidden = true; $('#simulator-workspace').hidden = false;
    const da = rows.find(r => r.label === 'Dasar'), sk = rows.find(r => r.label === 'Skenario');
    isiTabel(da, sk); isiInsight(da, sk); gambar(da, sk);
  } catch (e) {
    if (saya !== urutan) return;
    if (/Belum ada data penjualan/.test(e.message || '')) { $('#empty-state').hidden = false; $('#simulator-workspace').hidden = true; }
    else tampilGalat(e);
  }
}
const jadwal = () => { clearTimeout(timer); timer = setTimeout(hitung, 180); };
function setNilai(arr) { KUNCI.forEach((k, i) => { const [n, r] = pasanganId(k); n.value = arr[i]; r.value = arr[i]; }); }

async function mulai() {
  if (!(await mulaiAdmin())) return;
  const dp = daftarPeriode(), sel = $('#period-select');
  sel.innerHTML = dp.map(([k, nama, a, b]) => `<option value="${k}">${nama} (${lbl(a, b)})</option>`).join('');
  const labelDasar = $$('span').find(s => /^Data dasar:/.test(s.textContent.trim()));
  const ganti = () => { const [, , a, b] = dp.find(x => x[0] === sel.value); periode = { dari: a, sampai: b }; labelDasar.textContent = `Data dasar: ${lbl(a, b)}`; };
  sel.addEventListener('change', () => { ganti(); hitung(); });
  ganti();
  chips = kelompokChip($$('.preset-chip'), (c) => { const p = PRESET[c.dataset.preset]; if (p) { setNilai(p); hitung(); } }, 1);
  setNilai(PRESET.realistis);
  KUNCI.forEach(k => { const [n, r] = pasanganId(k);
    r.addEventListener('input', () => { n.value = r.value; chips.pilih(3); jadwal(); });
    n.addEventListener('input', () => { const m = Math.min(Number(r.max), Math.max(Number(r.min), Number(n.value) || 0)); r.value = m; chips.pilih(3); jadwal(); });
    n.addEventListener('change', () => { n.value = r.value; });
  });
  $('#reset-sim-btn').addEventListener('click', () => { setNilai([0, 0, 0, 0, 0]); chips.pilih(3); hitung(); });
  await hitung();
  document.body.dataset.siap = '1';
}
mulai();
