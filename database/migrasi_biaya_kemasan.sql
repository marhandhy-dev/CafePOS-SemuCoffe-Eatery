-- Biaya kemasan per transaksi. Jalankan sekali di SQL Editor Supabase (aman dijalankan ulang).
-- Nominal dan tipe order diatur di halaman Pengaturan. Biaya kemasan masuk ke subtotal, penjualan neto, dan dasar pajak;
-- diskon promo tidak memotongnya. Transaksi lama tidak berubah (biaya_kemasan = 0).
alter table sales add column if not exists biaya_kemasan numeric(14,2) not null default 0;

insert into settings (kunci, nilai) values ('biaya_kemasan', '0'), ('kemasan_tipe', '"take_away"')
on conflict (kunci) do nothing;

create or replace function create_sale(
  p_member_id  bigint,
  p_metode     text,
  p_dibayar    numeric,
  p_items      jsonb,
  p_discounts  jsonb default '[]'::jsonb,
  p_tipe_order text  default 'dine_in',
  p_no_meja    text  default null,
  p_atas_nama  text  default null,
  p_catatan    text  default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_uid        uuid := auth.uid();
  v_shift      bigint;
  v_rate       numeric := (get_setting('pajak_rate', '0.10'::jsonb) #>> '{}')::numeric;
  v_inclusive  boolean := (get_setting('harga_termasuk_pajak', 'false'::jsonb) #>> '{}')::boolean;
  v_round      integer := (get_setting('pembulatan', '100'::jsonb) #>> '{}')::integer;
  v_kelipatan  numeric := (get_setting('poin_kelipatan', '10000'::jsonb) #>> '{}')::numeric;
  v_sale_id    uuid := gen_random_uuid();
  v_no         text := 'TRX' || to_char(now() at time zone 'Asia/Jakarta', 'YYMMDD') || '-' || lpad(nextval('receipt_seq')::text, 5, '0');
  it           record;
  d            record;
  o            record;
  rr           record;
  u            record;
  m            menu_items%rowtype;
  ing          ingredients%rowtype;
  v_n          integer;
  v_use        jsonb := '{}'::jsonb;
  v_opt_ids    bigint[];
  v_opt_count  integer;
  v_opsi       jsonb;
  v_tambah     numeric;
  v_unit       numeric;
  v_hpp_unit   numeric;
  v_gross      numeric;
  v_diskon     numeric;
  v_net        numeric;
  v_subtotal   numeric := 0;
  v_item_disc  numeric := 0;
  v_net_total  numeric := 0;
  v_net_tax    numeric := 0;
  v_cart_disc  numeric := 0;
  v_disc       numeric;
  v_cart_tax   numeric;
  v_tax_after  numeric;
  v_net_after  numeric;
  v_dpp        numeric;
  v_pajak      numeric;
  v_before     numeric;
  v_neto       numeric;
  v_total      numeric;
  v_pemb       numeric;
  v_kembali    numeric := 0;
  v_dibayar    numeric;
  v_poin       integer := 0;
  v_kemasan    numeric := 0;
begin
  if not is_staff() then raise exception 'Akses ditolak'; end if;
  select id into v_shift from cash_shifts where kasir_id = v_uid and status = 'buka';
  if v_shift is null and not is_admin()
     and (get_setting('wajib_shift', 'true'::jsonb) #>> '{}')::boolean then
    raise exception 'Buka shift kasir terlebih dahulu';
  end if;
  if p_metode not in ('tunai','kartu','qris','ewallet') then raise exception 'Metode bayar tidak valid'; end if;
  if p_tipe_order not in ('dine_in','take_away') then raise exception 'Tipe order tidak valid'; end if;
  -- Biaya kemasan: nominal tetap per transaksi, berlaku untuk tipe order yang dipilih di Pengaturan
  if (get_setting('kemasan_tipe', '"take_away"'::jsonb) #>> '{}') in ('semua', p_tipe_order) then
    v_kemasan := greatest(coalesce((get_setting('biaya_kemasan', '0'::jsonb) #>> '{}')::numeric, 0), 0);
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'Daftar item tidak valid'; end if;

  select count(*) into v_n from jsonb_to_recordset(p_items) as x(menu_item_id bigint);
  if v_n = 0 then raise exception 'Keranjang kosong'; end if;

  if p_member_id is not null and not exists (select 1 from members where id = p_member_id) then
    raise exception 'Member tidak ditemukan';
  end if;

  -- Kunci seluruh bahan yang terlibat (urut id, mencegah deadlock antar kasir)
  perform i.id from ingredients i
   where i.id in (
     select r.ingredient_id from recipes r
      where r.menu_item_id in (select x.menu_item_id from jsonb_to_recordset(p_items) as x(menu_item_id bigint))
     union
     select mo.ingredient_id from modifier_options mo
      where mo.ingredient_id is not null
        and mo.id in (select e::bigint
                        from jsonb_to_recordset(p_items) as x(opsi jsonb),
                             jsonb_array_elements_text(coalesce(x.opsi, '[]'::jsonb)) as e))
   order by i.id for update;

  insert into sales (id, no_struk, kasir_id, member_id, shift_id, metode_bayar, tipe_order, no_meja, atas_nama, catatan)
  values (v_sale_id, v_no, v_uid, p_member_id, v_shift, p_metode, p_tipe_order, p_no_meja, p_atas_nama, p_catatan);

  for it in
    select x.menu_item_id, x.qty, coalesce(x.qty_gratis, 0) as qty_gratis, coalesce(x.diskon, 0) as diskon,
           x.promo_id, coalesce(x.opsi, '[]'::jsonb) as opsi, x.catatan
      from jsonb_to_recordset(p_items)
           as x(menu_item_id bigint, qty integer, qty_gratis integer, diskon numeric, promo_id bigint, opsi jsonb, catatan text)
  loop
    if it.qty is null or it.qty <= 0 then raise exception 'Qty tidak valid'; end if;
    if it.qty_gratis < 0 or it.qty_gratis > it.qty then raise exception 'Qty gratis tidak valid'; end if;

    select * into m from menu_items where id = it.menu_item_id;
    if not found or not m.aktif then raise exception 'Menu % tidak tersedia', it.menu_item_id; end if;

    -- varian terpilih
    v_opt_ids := array(select e::bigint from jsonb_array_elements_text(it.opsi) as e);
    select count(*) into v_opt_count
      from modifier_options mo
      join menu_item_modifier_groups mg on mg.group_id = mo.group_id and mg.menu_item_id = m.id
     where mo.id = any(v_opt_ids) and mo.aktif;
    if v_opt_count <> coalesce(array_length(v_opt_ids, 1), 0) then
      raise exception 'Pilihan varian tidak valid untuk menu %', m.nama;
    end if;
    if exists (select 1 from modifier_groups g
                 join menu_item_modifier_groups mg on mg.group_id = g.id
                where mg.menu_item_id = m.id and g.wajib
                  and not exists (select 1 from modifier_options mo where mo.group_id = g.id and mo.id = any(v_opt_ids))) then
      raise exception 'Pilihan wajib belum diisi untuk menu %', m.nama;
    end if;
    if exists (select 1 from modifier_options mo join modifier_groups g on g.id = mo.group_id
                where mo.id = any(v_opt_ids) and g.tipe = 'single'
                group by g.id having count(*) > 1) then
      raise exception 'Hanya boleh satu pilihan pada grup varian menu %', m.nama;
    end if;

    v_tambah := 0; v_hpp_unit := 0; v_opsi := '[]'::jsonb;

    for o in
      select mo.id, mo.nama, mo.harga_tambah, mo.ingredient_id, mo.qty_bahan, coalesce(i.hpp, 0) as hpp_bahan
        from modifier_options mo left join ingredients i on i.id = mo.ingredient_id
       where mo.id = any(v_opt_ids)
    loop
      v_tambah   := v_tambah + o.harga_tambah;
      v_hpp_unit := v_hpp_unit + o.qty_bahan * o.hpp_bahan;
      v_opsi     := v_opsi || jsonb_build_object('id', o.id, 'nama', o.nama, 'harga_tambah', o.harga_tambah);
      if o.ingredient_id is not null then
        v_use := _add_use(v_use, o.ingredient_id, o.qty_bahan * it.qty);
      end if;
    end loop;

    for rr in
      select r.ingredient_id, r.qty, i.hpp
        from recipes r join ingredients i on i.id = r.ingredient_id
       where r.menu_item_id = m.id
    loop
      v_hpp_unit := v_hpp_unit + rr.qty * rr.hpp;
      v_use      := _add_use(v_use, rr.ingredient_id, rr.qty * it.qty);
    end loop;

    v_unit   := m.harga_jual + v_tambah;
    v_gross  := v_unit * it.qty;
    v_diskon := least(greatest(it.diskon, 0), v_gross);
    v_net    := v_gross - v_diskon;

    insert into sale_items (sale_id, menu_item_id, nama, qty, qty_gratis, harga_satuan, hpp_satuan,
                            diskon, promo_id, kena_pajak, opsi, catatan)
    values (v_sale_id, m.id, m.nama, it.qty, it.qty_gratis, v_unit, v_hpp_unit,
            v_diskon, it.promo_id, m.kena_pajak, v_opsi, it.catatan);

    v_subtotal  := v_subtotal + v_gross;
    v_item_disc := v_item_disc + v_diskon;
    v_net_total := v_net_total + v_net;
    if m.kena_pajak then v_net_tax := v_net_tax + v_net; end if;
  end loop;

  -- Kurangi stok bahan sesuai total pemakaian (sudah terkunci)
  for u in
    select e.k::bigint as ing_id, e.v::numeric as pakai
      from jsonb_each_text(v_use) as e(k, v)
     order by e.k::bigint
  loop
    select * into ing from ingredients where id = u.ing_id;
    if ing.stok < u.pakai then
      raise exception 'Bahan % tidak cukup (sisa % %)', ing.nama, trim_scale(ing.stok), ing.satuan;
    end if;
    update ingredients set stok = stok - u.pakai where id = ing.id;
    insert into stock_movements (ingredient_id, tipe, qty, stok_sebelum, stok_sesudah, referensi, created_by)
    values (ing.id, 'keluar', -u.pakai, ing.stok, ing.stok - u.pakai, v_no, v_uid);
  end loop;

  -- Diskon tingkat keranjang
  if p_discounts is not null and jsonb_typeof(p_discounts) = 'array' then
    for d in
      select x.promotion_id, x.nama, x.nilai
        from jsonb_to_recordset(p_discounts) as x(promotion_id bigint, nama text, nilai numeric)
    loop
      v_disc := least(greatest(coalesce(d.nilai, 0), 0), v_net_total - v_cart_disc);
      if v_disc > 0 then
        insert into sale_discounts (sale_id, promotion_id, nama, nilai)
        values (v_sale_id, d.promotion_id, coalesce(d.nama, 'Diskon'), v_disc);
        v_cart_disc := v_cart_disc + v_disc;
      end if;
    end loop;
  end if;

  -- Pajak: diskon keranjang dialokasikan proporsional ke bagian kena pajak
  v_net_after := v_net_total - v_cart_disc;
  v_cart_tax  := case when v_net_total > 0 then round(v_cart_disc * v_net_tax / v_net_total, 2) else 0 end;
  v_tax_after := v_net_tax - v_cart_tax;

  -- Biaya kemasan ditambahkan setelah diskon (promo tidak memotongnya) dan ikut kena pajak
  v_net_after := v_net_after + v_kemasan;
  v_tax_after := v_tax_after + v_kemasan;

  if v_inclusive then          -- harga menu sudah termasuk pajak
    v_pajak  := round(v_tax_after * v_rate / (1 + v_rate), 0);
    v_dpp    := v_tax_after - v_pajak;
    v_before := v_net_after;
    v_neto   := v_net_after - v_pajak;
  else                         -- harga menu belum termasuk pajak
    v_dpp    := v_tax_after;
    v_pajak  := round(v_dpp * v_rate, 0);
    v_before := v_net_after + v_pajak;
    v_neto   := v_net_after;
  end if;

  if v_round > 1 then v_total := round(v_before / v_round) * v_round; else v_total := v_before; end if;
  v_pemb := v_total - v_before;
  if v_total <= 0 then raise exception 'Total transaksi harus lebih dari nol'; end if;

  if p_metode = 'tunai' then
    if p_dibayar is null or p_dibayar < v_total then raise exception 'Pembayaran kurang dari total'; end if;
    v_dibayar := p_dibayar;
    v_kembali := p_dibayar - v_total;
  else
    v_dibayar := v_total;
  end if;

  if p_member_id is not null and v_kelipatan > 0 then
    v_poin := floor(v_total / v_kelipatan);
    update members set poin = poin + v_poin where id = p_member_id;
  end if;

  update sales set
    subtotal = v_subtotal + v_kemasan, biaya_kemasan = v_kemasan, total_diskon = v_item_disc + v_cart_disc, penjualan_neto = v_neto,
    dpp = v_dpp, pajak = v_pajak, pembulatan = v_pemb, total = v_total,
    dibayar = v_dibayar, kembalian = v_kembali, poin_didapat = v_poin
  where id = v_sale_id;

  insert into cash_transactions (tipe, sumber, nominal, referensi, sale_id, created_by)
  values ('masuk', 'penjualan', v_total, v_no, v_sale_id, v_uid);

  return jsonb_build_object(
    'sale_id', v_sale_id, 'no_struk', v_no, 'subtotal', v_subtotal + v_kemasan, 'biaya_kemasan', v_kemasan,
    'total_diskon', v_item_disc + v_cart_disc, 'dpp', v_dpp, 'pajak', v_pajak,
    'pembulatan', v_pemb, 'total', v_total, 'dibayar', v_dibayar,
    'kembalian', v_kembali, 'poin', v_poin);
end $$;
