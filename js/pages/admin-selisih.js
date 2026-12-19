import { mulaiAdmin, rpc, rupiah, bertanda, kelompokChip, tampilGalat, hariIni, awalBulan, buatKontrolRentang, tglPanjang, $, $$ } from '../lib/admin.js';
import { angka, jamDariIso, bagianJakarta } from '../lib/format.js';

const NAMA = { kurang: 'Kurang', lebih: 'Lebih', pas: 'Pas' };
let P = { dari: awalBulan(hariIni()), sampai: hariIni() };
let data = [], tpl = {}, filterStatus = 'semua', terpilih = null, urutan = 0;

const tglJkt = (iso) => { const b = bagianJakarta(new Date(iso)); return `${String(b.d).padStart(2, '0')}/${String(b.m).padStart(2, '0')}`; };
const waktu = (iso) => `${tglJkt(iso)} ${jamDariIso(iso)}`;
const sel = (n) => { n = Number(n); return n === 0 ? '0' : (n > 0 ? '+' : '-') + angka(Math.abs(n)); };
const nilaiKpi = (label) => $$('span').find(s => s.textContent.trim() === label).nextElementSibling;
const kasirDipilih = () => $('#filter-kasir').value;

function aktifData() { const k = kasirDipilih(); return k === 'Semua' ? data : data.filter(d => d.kasir === k); }

function isiKpi(d) {
  const total = d.reduce((s, x) => s + Number(x.selisih), 0), n = (st) => d.filter(x => x.status_selisih === st).length;
  const t = nilaiKpi('Total Selisih'); t.textContent = bertanda(total);
  t.classList.remove('text-status-error', 'text-status-success-text', 'text-on-surface'); t.classList.add(total < 0 ? 'text-status-error' : total > 0 ? 'text-status-success-text' : 'text-on-surface');
  nilaiKpi('Shift Kurang').textContent = n('kurang'); nilaiKpi('Shift Lebih').textContent = n('lebih'); nilaiKpi('Shift Pas').textContent = n('pas');
}

function pilihBaris(row, d) {
  terpilih = d.shift_id;
  $$('tr', $('#shift-table-body')).forEach(r => r.classList.toggle('bg-surface-container-low', r === row));
  $('#drawer-title').textContent = `Shift #${d.shift_id}`;
  $('#drawer-meta').textContent = `${d.kasir} • ${jamDariIso(d.dibuka_pada)} – ${jamDariIso(d.ditutup_pada)}`;
  const b = $('#drawer-badge'); b.textContent = NAMA[d.status_selisih]; b.className = tpl.badge[d.status_selisih];
  $('#drawer-modal').textContent = rupiah(d.modal_awal);
  $('#drawer-tunai').textContent = rupiah(Number(d.kas_diharapkan) - Number(d.modal_awal));
  $('#drawer-diharapkan').textContent = rupiah(d.kas_diharapkan); $('#drawer-fisik').textContent = rupiah(d.kas_dihitung);
  const s = $('#drawer-selisih'); s.textContent = bertanda(d.selisih);
  s.classList.remove('text-status-error', 'text-status-success-text', 'text-on-surface'); s.classList.add(Number(d.selisih) < 0 ? 'text-status-error' : Number(d.selisih) > 0 ? 'text-status-success-text' : 'text-on-surface');
  $('#drawer-catatan').textContent = d.catatan || '—';
}

function isiTabel() {
  const tb = $('#shift-table-body');
  const semua = aktifData(); isiKpi(semua);
  const tampil = filterStatus === 'semua' ? semua : semua.filter(x => x.status_selisih === filterStatus);
  tb.innerHTML = '';
  if (!tampil.length) {
    tb.insertAdjacentHTML('beforeend', '<tr><td colspan="10" class="py-lg font-body text-body-md text-on-surface-muted">Belum ada shift yang ditutup pada kriteria ini.</td></tr>');
    $('#drawer-title').textContent = 'Pilih shift'; $('#drawer-meta').textContent = '-'; ['#drawer-modal', '#drawer-tunai', '#drawer-diharapkan', '#drawer-fisik', '#drawer-selisih'].forEach(i => { $(i).textContent = '-'; }); $('#drawer-catatan').textContent = '—'; $('#drawer-badge').hidden = true;
    return;
  }
  $('#drawer-badge').hidden = false;
  tampil.forEach(d => {
    const r = tpl.baris.cloneNode(true), td = r.children;
    r.dataset.kasir = d.kasir; r.dataset.shiftId = d.shift_id; r.dataset.status = NAMA[d.status_selisih]; r.classList.remove('bg-surface-container-low');
    td[0].textContent = `#${d.shift_id}`; td[1].textContent = d.kasir; td[2].textContent = waktu(d.dibuka_pada); td[3].textContent = waktu(d.ditutup_pada);
    td[4].textContent = angka(d.modal_awal); td[5].textContent = angka(d.kas_diharapkan); td[6].textContent = angka(d.kas_dihitung);
    td[7].textContent = sel(d.selisih); td[7].className = tpl.selisih[d.status_selisih];
    const sp = td[8].querySelector('span'); sp.textContent = NAMA[d.status_selisih]; sp.className = tpl.badge[d.status_selisih];
    td[9].textContent = d.catatan || '—';
    r.addEventListener('click', () => pilihBaris(r, d)); tb.appendChild(r);
  });
  const awal = tampil.find(x => x.shift_id === terpilih) || tampil[0];
  const row = $$('tr', tb).find(r => Number(r.dataset.shiftId) === awal.shift_id); pilihBaris(row, awal);
}

async function muat() {
  const saya = ++urutan;
  const rows = await rpc('report_selisih_kas', { p_from: P.dari, p_to: P.sampai });
  if (saya !== urutan) return;
  data = rows;
  const pilih = $('#filter-kasir'), lama = pilih.value;
  const nama = [...new Set(rows.map(r => r.kasir))].sort();
  pilih.innerHTML = ['Semua', ...nama].map(n => `<option>${n}</option>`).join(''); if (['Semua', ...nama].includes(lama)) pilih.value = lama;
  $$('span').find(s => /^\d{2} \w{3} – \d{2} \w{3} \d{4}$/.test(s.textContent.trim()) || (/–/.test(s.textContent) && /\d{4}/.test(s.textContent) && s.children.length === 0)).textContent = `${tglPanjang(P.dari)} – ${tglPanjang(P.sampai)}`;
  isiTabel();
}

async function mulai() {
  if (!(await mulaiAdmin())) return;
  const baris = $$('#shift-table-body tr');
  tpl = { baris: baris[0].cloneNode(true), selisih: {}, badge: {} };
  const peta = { Kurang: 'kurang', Lebih: 'lebih', Pas: 'pas' };
  baris.forEach(r => { const st = peta[r.dataset.status]; if (!tpl.selisih[st]) { tpl.selisih[st] = r.children[7].className; tpl.badge[st] = r.querySelector('span').className; } });
  const tools = buatKontrolRentang(P, async (r) => { P = r; try { await muat(); } catch (e) { tampilGalat(e); } });
  const kepala = $('#adm-judul').parentElement.parentElement; kepala.insertBefore(tools, kepala.lastElementChild);
  const chips = $$('[data-status-filter]');
  kelompokChip(chips, (c) => { const v = c.dataset.statusFilter; filterStatus = v === 'semua' ? 'semua' : v.toLowerCase(); isiTabel(); }, 0);
  $('#filter-kasir').addEventListener('change', () => isiTabel());
  try { await muat(); } catch (e) { tampilGalat(e); }
  document.body.dataset.siap = '1';
}
mulai();
