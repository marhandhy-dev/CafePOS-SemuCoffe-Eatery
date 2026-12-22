import { sb, wajibLogin, pesanError } from "../lib/api.js";
import { rupiah, angka, tanggalWib, jamWib } from "../lib/format.js";
import { $, $$, toast, avatarInisial } from "../lib/ui.js";

const NAMA_METODE = {
  tunai: "Tunai",
  kartu: "Kartu",
  qris: "QRIS",
  ewallet: "E-Wallet",
};
const bertanda = (n) => `${n < 0 ? "-" : ""}${angka(n)}`;

async function mulai() {
  const profil = await wajibLogin();
  if (!profil) return;
  const id = new URLSearchParams(location.search).get("id");
  $("#shift-chip").hidden = true;
  avatarInisial($("#rail-avatar"), profil.nama);
  const tik = () => {
    $("#clock").textContent = jamWib();
  };
  tik();
  setInterval(tik, 30000);
  $("#btn-new").addEventListener("click", () => {
    location.href = "kasir.html";
  });
  $("#btn-print").addEventListener("click", () => window.print());
  $("#btn-pdf").addEventListener("click", () => window.print()); // pilih "Simpan sebagai PDF" pada dialog cetak
  $("#btn-pdf").title = 'Pada dialog cetak, pilih "Simpan sebagai PDF"';
  if (!id) {
    toast("ID transaksi tidak ditemukan");
    return;
  }

  const [trx, st] = await Promise.all([
    sb
      .from("sales")
      .select(
        "*, sale_items(*), sale_discounts(*), members(nama,no_member,poin), kasir:profiles!sales_kasir_id_fkey(nama)",
      )
      .eq("id", id)
      .maybeSingle(),
    sb.from("settings").select("kunci,nilai"),
  ]);
  if (trx.error || !trx.data) {
    toast("Struk tidak ditemukan: " + pesanError(trx.error), 6000);
    return;
  }
  const s = trx.data,
    set = Object.fromEntries((st.data || []).map((r) => [r.kunci, r.nilai]));
  const promoIds = [
    ...new Set(s.sale_items.map((i) => i.promo_id).filter(Boolean)),
  ];
  let namaPromo = {};
  if (promoIds.length) {
    const { data } = await sb
      .from("promotions")
      .select("id,nama")
      .in("id", promoIds);
    namaPromo = Object.fromEntries((data || []).map((p) => [p.id, p.nama]));
  }
  const tunai = s.metode_bayar === "tunai";
  const tgl = tanggalWib(new Date(s.created_at));
  const tipe = s.tipe_order === "dine_in" ? "Dine-in" : "Take away";

  $("#ok-meta").textContent = `${s.no_struk} • ${NAMA_METODE[s.metode_bayar]}`;
  $("#ok-change").textContent = rupiah(s.kembalian);
  $("#ok-change-label").parentElement.hidden = !tunai;
  $("#r-store").textContent = String(set.nama_toko ?? "CafePOS").toUpperCase();
  $("#r-addr").textContent = set.alamat_toko ?? "";
  $("#r-date").textContent = tgl;
  $("#r-no").textContent = `[No] ${s.no_struk}`;
  $("#r-pay").textContent = `[Bayar] ${NAMA_METODE[s.metode_bayar]}`;
  $("#r-kasir").textContent = `[Kasir] ${s.kasir?.nama ?? "-"}`;
  const memb = $("#r-member");
  memb.textContent = `[Member] ${s.members?.nama ?? ""}`;
  memb.hidden = !s.members;
  $("#r-tipe").textContent =
    `[Tipe] ${tipe}${s.no_meja ? " - " + s.no_meja : ""}`;

  const wrap = $("#r-items");
  const blok = $$(":scope > [data-r-item]", wrap);
  const tpl = blok[0].cloneNode(true),
    promoTpl = tpl.children[1].cloneNode(true);
  blok.forEach((x) => x.remove()); // judul PESANAN tetap
  for (const it of [...s.sale_items].sort((a, b) => a.id - b.id)) {
    const r = tpl.cloneNode(true),
      [nama, ket] = $$("p", r),
      spans = $$(":scope > div:first-child > span", r);
    nama.textContent = it.nama;
    const rs = [
      ...(it.opsi || []).map((o) => o.nama),
      it.catatan ? `"${it.catatan}"` : "",
    ]
      .filter(Boolean)
      .join(", ");
    ket.textContent = rs;
    ket.hidden = !rs;
    spans[0].textContent = it.qty;
    spans[1].textContent = angka(it.harga_satuan * it.qty);
    if (Number(it.diskon) > 0) {
      const [a, b] = $$("span", r.children[1]);
      a.textContent =
        (namaPromo[it.promo_id] || "Diskon") +
        (it.qty_gratis ? ` (${it.qty_gratis} gratis)` : "");
      b.textContent = `-${angka(it.diskon)}`;
    } else r.children[1].remove();
    wrap.appendChild(r);
  }
  for (const d of s.sale_discounts) {
    const r = promoTpl.cloneNode(true),
      [a, b] = $$("span", r);
    a.textContent = d.nama;
    b.textContent = `-${angka(d.nilai)}`;
    wrap.appendChild(r);
  }
  const kemasan = Number(s.biaya_kemasan || 0); // subtotal di database sudah termasuk biaya kemasan
  $("#r-subtotal").textContent = angka(s.subtotal - kemasan);
  $("#r-kemasan-row").hidden = !kemasan;
  $("#r-kemasan").textContent = angka(kemasan);
  $("#r-diskon").textContent = Number(s.total_diskon)
    ? `-${angka(s.total_diskon)}`
    : "0";
  $("#r-dpp").textContent = angka(s.dpp);
  $("#r-pajak-label").textContent =
    `Pajak ${Math.round(Number(set.pajak_rate ?? 0.1) * 100)}%`;
  $("#r-pajak").textContent = angka(s.pajak);
  $("#r-pembulatan").textContent = bertanda(Number(s.pembulatan));
  $("#r-total").textContent = angka(s.total);
  $("#r-bayar-label").textContent = NAMA_METODE[s.metode_bayar];
  $("#r-bayar").textContent = angka(s.dibayar);
  $("#r-kembali-row").hidden = !tunai;
  $("#r-kembali").textContent = angka(s.kembalian);
  const poin = $("#r-poin");
  poin.textContent = `Poin didapat: ${s.poin_didapat}`;
  poin.hidden = !s.members;
  $("#rail-points").textContent = s.members ? s.members.poin : "-";
  $("#r-footer").textContent = set.footer_struk ?? "Terima kasih";
  document.body.dataset.siap = "1";
}
mulai();
