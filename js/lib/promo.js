// Mesin promo (sisi browser). Server tetap memvalidasi: diskon tidak boleh melebihi nilai baris.
// Aturan (PRD Bab 7.2):
//  - promo aktif bila: status aktif, dalam periode, hari dan jam berlaku, dan target pelanggan terpenuhi
//  - tiap baris pesanan hanya mendapat SATU promo tingkat item: prioritas tertinggi, lalu diskon terbesar
//  - promo minimal belanja / potongan per transaksi: tingkat keranjang, dihitung dari nilai setelah diskon item
//  - bundling memakai baris pertama tiap menu pemicu (batasan versi ini)

const keMenit = (t) => {
  const [h, m] = String(t).split(":");
  return Number(h) * 60 + Number(m || 0);
};

/** ctx = { now: Date, dow: 0-6, menit: menit sejak 00.00 WIB, punyaMember: bool } */
export function promoBerlaku(p, ctx) {
  if (!p.aktif) return false;
  const t = ctx.now.getTime();
  if (new Date(p.mulai).getTime() > t) return false;
  if (p.selesai && new Date(p.selesai).getTime() < t) return false;
  if (p.target === "member" && !ctx.punyaMember) return false;
  if (
    Array.isArray(p.hari_berlaku) &&
    p.hari_berlaku.length &&
    !p.hari_berlaku.includes(ctx.dow)
  )
    return false;
  if (p.jam_mulai && p.jam_selesai) {
    const a = keMenit(p.jam_mulai),
      b = keMenit(p.jam_selesai),
      m = ctx.menit;
    const ok = a <= b ? m >= a && m < b : m >= a || m < b;
    if (!ok) return false;
  }
  return true;
}

const targets = (p, peran) =>
  (p.promotion_targets || []).filter((x) => (x.peran || "target") === peran);

export function cocok(p, line) {
  if (p.cakupan === "semua") return true;
  const t = targets(p, "target");
  if (p.cakupan === "kategori")
    return t.some(
      (x) => x.category_id != null && x.category_id === line.category_id,
    );
  return t.some(
    (x) => x.menu_item_id != null && x.menu_item_id === line.menu_item_id,
  );
}

function diskonItem(p, l) {
  const gross = l.unit * l.qty,
    prm = p.params || {};
  switch (p.tipe) {
    case "diskon_persen":
      return {
        diskon: Math.min(
          gross,
          Math.round((gross * Number(prm.persen || 0)) / 100),
        ),
        qty_gratis: 0,
      };
    case "potongan_nominal":
      return {
        diskon: Math.min(gross, Number(prm.nominal || 0) * l.qty),
        qty_gratis: 0,
      };
    case "beli_x_gratis_y": {
      const beli = Number(prm.beli || 0),
        gratis = Number(prm.gratis || 0),
        grup = beli + gratis;
      if (!beli || !gratis) return null;
      const free = Math.floor(l.qty / grup) * gratis;
      return { diskon: free * l.unit, qty_gratis: free };
    }
    case "harga_member": {
      const selisih = l.harga_dasar - Number(prm.harga || 0);
      return {
        diskon: Math.min(gross, Math.max(0, selisih) * l.qty),
        qty_gratis: 0,
      };
    }
    default:
      return null;
  }
}

function kandidatBundling(p, lines) {
  const syarat = targets(p, "pemicu");
  if (!syarat.length) return null;
  const idx = [];
  for (const s of syarat) {
    const i = lines.findIndex((l) => l.menu_item_id === s.menu_item_id);
    if (i < 0) return null;
    idx.push(i);
  }
  const paket = Math.min(
    ...syarat.map((s, k) => Math.floor(lines[idx[k]].qty / s.qty)),
  );
  if (paket < 1) return null;
  const hargaNormal = syarat.reduce(
    (sum, s, k) => sum + s.qty * lines[idx[k]].unit,
    0,
  );
  const hemat = (hargaNormal - Number(p.params?.harga_paket || 0)) * paket;
  if (hemat <= 0) return null;
  const bobot = syarat.map((s, k) => s.qty * lines[idx[k]].unit);
  const totBobot = bobot.reduce((a, b) => a + b, 0);
  let sisa = hemat;
  const parts = bobot.map((b, k) => {
    const d =
      k === bobot.length - 1 ? sisa : Math.round((hemat * b) / totBobot);
    sisa -= d;
    return { diskon: d, qty_gratis: 0 };
  });
  return { p, idx, parts };
}

const totalKandidat = (c) => c.parts.reduce((s, x) => s + x.diskon, 0);
const urut = (a, b) =>
  (b.p.prioritas || 0) - (a.p.prioritas || 0) ||
  totalKandidat(b) - totalKandidat(a);

/**
 * lines: [{ menu_item_id, category_id, harga_dasar, unit, qty }]   (unit = harga menu + tambahan varian)
 * promos: baris tabel promotions + promotion_targets
 * return: { lines: [{diskon, qty_gratis, promo_id, promo_nama}], cart: [{promotion_id, nama, nilai}] }
 */
export function hitungPromo(lines, promos, ctx) {
  const aktif = promos.filter((p) => promoBerlaku(p, ctx));
  const hasil = lines.map(() => ({
    diskon: 0,
    qty_gratis: 0,
    promo_id: null,
    promo_nama: null,
  }));
  const cands = [];
  for (const p of aktif) {
    if (p.tipe === "min_belanja") continue;
    if (p.tipe === "potongan_nominal" && (p.params || {}).per === "transaksi")
      continue;
    if (p.tipe === "bundling") {
      const c = kandidatBundling(p, lines);
      if (c) cands.push(c);
      continue;
    }
    lines.forEach((l, i) => {
      if (!cocok(p, l)) return;
      const r = diskonItem(p, l);
      if (r && r.diskon > 0) cands.push({ p, idx: [i], parts: [r] });
    });
  }
  cands.sort(urut);
  const dipakai = new Set();
  for (const c of cands) {
    if (c.idx.some((i) => dipakai.has(i))) continue;
    c.idx.forEach((i, k) => {
      dipakai.add(i);
      hasil[i] = {
        diskon: c.parts[k].diskon,
        qty_gratis: c.parts[k].qty_gratis || 0,
        promo_id: c.p.id,
        promo_nama: c.p.nama,
      };
    });
  }
  const net = lines.reduce(
    (s, l, i) => s + l.unit * l.qty - hasil[i].diskon,
    0,
  );
  const cartCands = aktif
    .map((p) => {
      const prm = p.params || {};
      let nilai = 0;
      if (
        p.tipe === "min_belanja" &&
        net >= Number(prm.min || 0) &&
        prm.hadiah
      ) {
        nilai =
          prm.hadiah.jenis === "persen"
            ? Math.round((net * Number(prm.hadiah.persen || 0)) / 100)
            : Number(prm.hadiah.nominal || 0);
      } else if (
        p.tipe === "potongan_nominal" &&
        prm.per === "transaksi" &&
        net > 0
      ) {
        nilai = Number(prm.nominal || 0);
      }
      return { p, parts: [{ diskon: Math.min(nilai, net) }] };
    })
    .filter((c) => c.parts[0].diskon > 0)
    .sort(urut);
  const cart = cartCands.length
    ? [
        {
          promotion_id: cartCands[0].p.id,
          nama: cartCands[0].p.nama,
          nilai: cartCands[0].parts[0].diskon,
        },
      ]
    : [];
  return { lines: hasil, cart };
}

/** Label singkat untuk lencana kartu menu */
export function labelLencana(p) {
  const prm = p.params || {};
  switch (p.tipe) {
    case "diskon_persen":
      return `Diskon ${prm.persen}%`;
    case "potongan_nominal":
      return `Potongan Rp ${Number(prm.nominal).toLocaleString("id-ID")}`;
    case "beli_x_gratis_y":
      return `Beli ${prm.beli} Gratis ${prm.gratis}`;
    case "harga_member":
      return "Harga Member";
    case "bundling":
      return "Paket Hemat";
    default:
      return p.nama;
  }
}

/** Apakah promo berlaku untuk suatu menu (untuk lencana kartu menu). Bundling dicek lewat menu pemicu. */
export function cocokMenu(p, menu) {
  if (p.tipe === "bundling")
    return targets(p, "pemicu").some((x) => x.menu_item_id === menu.id);
  if (p.tipe === "min_belanja") return false;
  if (p.tipe === "potongan_nominal" && (p.params || {}).per === "transaksi")
    return false;
  return cocok(p, { menu_item_id: menu.id, category_id: menu.category_id });
}

/** Ringkasan aturan promo untuk daftar dan form admin. */
export function ringkasAturan(p) {
  const prm = p.params || {},
    rp = (n) => "Rp " + Number(n).toLocaleString("id-ID");
  switch (p.tipe) {
    case "diskon_persen":
      return `Diskon ${prm.persen}%`;
    case "potongan_nominal":
      return `Potongan ${rp(prm.nominal)} per ${prm.per === "transaksi" ? "transaksi" : "item"}`;
    case "beli_x_gratis_y":
      return `Beli ${prm.beli} gratis ${prm.gratis}`;
    case "harga_member":
      return `Harga ${rp(prm.harga)}`;
    case "bundling":
      return `Paket ${rp(prm.harga_paket)}`;
    case "min_belanja":
      return `Belanja min. ${rp(prm.min)}, ${prm.hadiah?.jenis === "persen" ? `diskon ${prm.hadiah.persen}%` : `potongan ${rp(prm.hadiah?.nominal)}`}`;
    default:
      return p.nama;
  }
}
