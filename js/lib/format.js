// Format angka, tanggal, dan waktu (zona Asia/Jakarta)
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function angka(n) {
  const v = Math.round(Number(n) || 0);
  return Math.abs(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
/** 104700 -> "Rp 104.700"; -20 -> "-Rp 20" */
export function rupiah(n) {
  const v = Math.round(Number(n) || 0);
  return (v < 0 ? '-' : '') + 'Rp ' + angka(v);
}
/** "Rp 110.000" -> 110000 */
export function ambilAngka(str) {
  return Number(String(str ?? '').replace(/[^\d]/g, '')) || 0;
}
export function bagianJakarta(date = new Date()) {
  const f = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta', hour12: false, weekday: 'short',
    year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });
  const p = Object.fromEntries(f.formatToParts(date).map(x => [x.type, x.value]));
  const dowMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const hh = Number(p.hour) % 24, mm = Number(p.minute);
  return { y: +p.year, m: +p.month, d: +p.day, hh, mm, dow: dowMap[p.weekday], menit: hh * 60 + mm };
}
/** "Senin, 14 Des 2026 - 14.30 WIB" */
export function tanggalWib(date = new Date()) {
  const b = bagianJakarta(date);
  const jj = String(b.hh).padStart(2, '0'), mm = String(b.mm).padStart(2, '0');
  return `${HARI[b.dow]}, ${b.d} ${BULAN[b.m - 1]} ${b.y} - ${jj}.${mm} WIB`;
}
export function jamWib(date = new Date()) {
  const b = bagianJakarta(date);
  return `${String(b.hh).padStart(2, '0')}.${String(b.mm).padStart(2, '0')}`;
}
export function jamDariIso(iso) { return jamWib(new Date(iso)); }
