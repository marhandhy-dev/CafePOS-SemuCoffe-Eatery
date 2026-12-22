-- =====================================================================
-- CafePOS - Skema Database (Supabase / PostgreSQL) - versi kafe (F&B)
-- Mata kuliah : Pemodelan Keuangan dan Simulasi Bisnis
--
-- CARA PAKAI
--   1. Supabase Dashboard > SQL Editor > New query
--   2. Tempel seluruh isi file ini, lalu klik Run
--   3. Daftarkan 2 user di Authentication > Users (kasir dan admin)
--   4. Jadikan salah satu admin (jalankan sekali):
--        update profiles set role = 'admin' where id = '<UUID user admin>';
--
-- PRINSIP RANCANGAN
--   * Stok dikelola pada BAHAN BAKU (ingredients). Setiap menu punya
--     RESEP (recipes). Saat menu terjual, bahan berkurang sesuai resep
--     ditambah bahan tambahan dari varian (modifier). Produk jadi (mis.
--     croissant, keripik kemasan) dicatat sebagai bahan dengan resep 1 pcs.
--   * HPP menu = jumlah (qty bahan x harga pokok bahan) saat transaksi,
--     disimpan per baris penjualan agar laporan historis tidak berubah.
--   * Kasir tidak menulis tabel langsung. Semua perubahan penting lewat
--     fungsi (RPC) yang atomik. Kasir tidak melihat bahan, resep, HPP,
--     maupun laporan keuangan.
--   * Harga dan biaya selalu dibaca server dari tabel, bukan dari browser.
--   * Shift kasir: selisih kas (lebih/kurang) dihitung sistem dan hanya
--     dapat dilihat admin; kasir hanya menerima konfirmasi shift ditutup.
--   * Hitungan promo dilakukan di JavaScript; server membatasi diskon
--     agar tidak melebihi nilai baris.
--   * Kunci rahasia (secret key / service_role) JANGAN dipakai di frontend;
--     frontend hanya memakai publishable key (dulu disebut anon key).
--   * Proyek Supabase baru tidak otomatis membuka tabel ke API, sehingga bagian 6
--     memberi GRANT eksplisit ke role 'authenticated' (RLS tetap membatasi baris).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. TABEL
-- ---------------------------------------------------------------------
create table profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  nama        text not null,
  role        text not null default 'kasir' check (role in ('admin','kasir')),
  aktif       boolean not null default true,
  created_at  timestamptz not null default now()
);

create table categories (            -- kategori menu
  id      bigint generated always as identity primary key,
  nama    text not null unique,
  urutan  integer not null default 0,
  aktif   boolean not null default true
);

create table suppliers (
  id       bigint generated always as identity primary key,
  nama     text not null,
  telepon  text,
  alamat   text
);

-- Bahan baku dan barang jadi yang distok
create table ingredients (
  id                   bigint generated always as identity primary key,
  kode                 text not null unique,
  nama                 text not null,
  satuan               text not null,                                        -- gr, ml, pcs, ...
  stok                 numeric(14,3) not null default 0 check (stok >= 0),
  stok_min             numeric(14,3) not null default 0 check (stok_min >= 0),
  hpp                  numeric(14,4) not null default 0 check (hpp >= 0),    -- biaya per satuan, rata-rata bergerak
  harga_beli_terakhir  numeric(14,4) not null default 0 check (harga_beli_terakhir >= 0),
  aktif                boolean not null default true,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create table menu_items (
  id           bigint generated always as identity primary key,
  sku          text not null unique,
  nama         text not null,
  deskripsi    text,
  category_id  bigint references categories(id) on delete set null,
  harga_jual   numeric(14,2) not null check (harga_jual >= 0),
  kena_pajak   boolean not null default true,
  foto_url     text,
  aktif        boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index idx_menu_category on menu_items(category_id);

-- Resep: bahan yang terpakai untuk 1 porsi menu
create table recipes (
  menu_item_id  bigint not null references menu_items(id) on delete cascade,
  ingredient_id bigint not null references ingredients(id),
  qty           numeric(14,3) not null check (qty > 0),
  primary key (menu_item_id, ingredient_id)
);

-- Varian / tambahan menu (ukuran, level gula, extra shot, topping)
create table modifier_groups (
  id      bigint generated always as identity primary key,
  nama    text not null,
  tipe    text not null default 'single' check (tipe in ('single','multi')),
  wajib   boolean not null default false,
  urutan  integer not null default 0
);

create table modifier_options (
  id            bigint generated always as identity primary key,
  group_id      bigint not null references modifier_groups(id) on delete cascade,
  nama          text not null,
  harga_tambah  numeric(14,2) not null default 0 check (harga_tambah >= 0),
  ingredient_id bigint references ingredients(id),           -- bahan tambahan (opsional)
  qty_bahan     numeric(14,3) not null default 0 check (qty_bahan >= 0),
  urutan        integer not null default 0,
  aktif         boolean not null default true,
  check ((ingredient_id is null and qty_bahan = 0) or (ingredient_id is not null and qty_bahan > 0))
);

create table menu_item_modifier_groups (
  menu_item_id bigint not null references menu_items(id) on delete cascade,
  group_id     bigint not null references modifier_groups(id) on delete cascade,
  primary key (menu_item_id, group_id)
);

create table members (
  id          bigint generated always as identity primary key,
  no_member   text not null unique,
  nama        text not null,
  telepon     text,
  poin        integer not null default 0 check (poin >= 0),
  created_at  timestamptz not null default now()
);

-- Kartu stok bahan. qty bertanda: + masuk, - keluar.
create table stock_movements (
  id            bigint generated always as identity primary key,
  ingredient_id bigint not null references ingredients(id),
  tipe          text not null check (tipe in ('masuk','keluar','penyesuaian','void')),
  qty           numeric(14,3) not null,
  stok_sebelum  numeric(14,3) not null,
  stok_sesudah  numeric(14,3) not null,
  harga_beli    numeric(14,4),
  supplier_id   bigint references suppliers(id) on delete set null,
  referensi     text,
  catatan       text,
  created_by    uuid references profiles(id) on delete set null,
  created_at    timestamptz not null default now()
);
create index idx_stockmov_ing on stock_movements(ingredient_id, created_at desc);
create index idx_stockmov_ref on stock_movements(referensi);

-- ---------------------------------------------------------------------
-- Promo kustom.  params (jsonb) per tipe:
--   diskon_persen    {"persen": 20}
--   potongan_nominal {"nominal": 3000, "per": "item"}      -- atau "transaksi"
--   beli_x_gratis_y  {"beli": 2, "gratis": 1}              -- bayar 2 dapat 3
--   harga_member     {"harga": 26000}
--   bundling         {"harga_paket": 40000}                -- isi paket di promotion_targets (peran 'pemicu', qty)
--   min_belanja      {"min": 100000, "hadiah": {"jenis":"potongan","nominal":10000}}
--                    atau {"min":100000,"hadiah":{"jenis":"persen","persen":5}}
-- hari_berlaku: 0=Minggu ... 6=Sabtu (NULL = setiap hari)
-- jam_mulai/jam_selesai: mis. happy hour 14:00-17:00
-- ---------------------------------------------------------------------
create table promotions (
  id            bigint generated always as identity primary key,
  nama          text not null,
  deskripsi     text,
  tipe          text not null check (tipe in ('diskon_persen','potongan_nominal','beli_x_gratis_y','harga_member','bundling','min_belanja')),
  cakupan       text not null default 'produk' check (cakupan in ('produk','kategori','semua')),
  target        text not null default 'semua' check (target in ('semua','member')),
  params        jsonb not null default '{}'::jsonb,
  mulai         timestamptz not null default now(),
  selesai       timestamptz,
  hari_berlaku  smallint[] check (hari_berlaku <@ array[0,1,2,3,4,5,6]::smallint[]),
  jam_mulai     time,
  jam_selesai   time,
  prioritas     integer not null default 0,
  aktif         boolean not null default true,
  created_by    uuid references profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  check (selesai is null or selesai > mulai)
);
create index idx_promotions_aktif on promotions(aktif, mulai, selesai);

create table promotion_targets (
  id            bigint generated always as identity primary key,
  promotion_id  bigint not null references promotions(id) on delete cascade,
  menu_item_id  bigint references menu_items(id) on delete cascade,
  category_id   bigint references categories(id) on delete cascade,
  peran         text not null default 'target' check (peran in ('target','pemicu','hadiah')),
  qty           integer not null default 1 check (qty > 0),
  check ((menu_item_id is not null)::int + (category_id is not null)::int = 1)
);
create index idx_promotargets_promo on promotion_targets(promotion_id);

-- Shift kasir: modal awal laci, uang fisik saat tutup, selisih (hanya dilihat admin)
create table cash_shifts (
  id              bigint generated always as identity primary key,
  kasir_id        uuid not null references profiles(id),
  dibuka_pada     timestamptz not null default now(),
  modal_awal      numeric(14,2) not null default 0 check (modal_awal >= 0),
  status          text not null default 'buka' check (status in ('buka','tutup')),
  ditutup_pada    timestamptz,
  kas_diharapkan  numeric(14,2),     -- modal awal + penjualan tunai shift (dihitung sistem saat tutup)
  kas_dihitung    numeric(14,2) check (kas_dihitung is null or kas_dihitung >= 0),
  selisih         numeric(14,2),     -- kas_dihitung - kas_diharapkan (+ lebih, - kurang)
  catatan         text
);
create unique index uq_shift_buka on cash_shifts(kasir_id) where status = 'buka';

create sequence receipt_seq;

create table sales (
  id              uuid primary key default gen_random_uuid(),
  no_struk        text not null unique,
  kasir_id        uuid references profiles(id) on delete set null,
  member_id       bigint references members(id) on delete set null,
  shift_id        bigint references cash_shifts(id) on delete set null,
  tipe_order      text not null default 'dine_in' check (tipe_order in ('dine_in','take_away')),
  no_meja         text,
  atas_nama       text,
  catatan         text,
  subtotal        numeric(14,2) not null default 0,   -- sebelum diskon
  total_diskon    numeric(14,2) not null default 0,
  penjualan_neto  numeric(14,2) not null default 0,   -- selalu TANPA pajak
  dpp             numeric(14,2) not null default 0,
  pajak           numeric(14,2) not null default 0,   -- pajak restoran (PBJT), kewajiban bukan pendapatan
  biaya_kemasan   numeric(14,2) not null default 0,   -- sudah termasuk di subtotal, penjualan_neto, dan dpp
  pembulatan      numeric(14,2) not null default 0,
  total           numeric(14,2) not null default 0,
  metode_bayar    text not null check (metode_bayar in ('tunai','kartu','qris','ewallet')),
  dibayar         numeric(14,2) not null default 0,
  kembalian       numeric(14,2) not null default 0,
  poin_didapat    integer not null default 0,
  status          text not null default 'selesai' check (status in ('selesai','void')),
  void_alasan     text,
  void_by         uuid references profiles(id) on delete set null,
  void_at         timestamptz,
  created_at      timestamptz not null default now()
);
create index idx_sales_created on sales(created_at);
create index idx_sales_kasir on sales(kasir_id);
create index idx_sales_shift on sales(shift_id);

create table sale_items (
  id            bigint generated always as identity primary key,
  sale_id       uuid not null references sales(id) on delete cascade,
  menu_item_id  bigint not null references menu_items(id),
  nama          text not null,                              -- salinan nama saat transaksi
  qty           integer not null check (qty > 0),           -- termasuk yang gratis
  qty_gratis    integer not null default 0,
  harga_satuan  numeric(14,2) not null,                     -- harga menu + tambahan varian
  hpp_satuan    numeric(14,4) not null,                     -- biaya bahan per porsi saat transaksi
  diskon        numeric(14,2) not null default 0,           -- diskon total baris (termasuk nilai barang gratis)
  promo_id      bigint references promotions(id) on delete set null,
  kena_pajak    boolean not null,
  opsi          jsonb not null default '[]'::jsonb,         -- varian terpilih [{id,nama,harga_tambah}]
  catatan       text,
  check (qty_gratis >= 0 and qty_gratis <= qty)
);
create index idx_saleitems_sale on sale_items(sale_id);
create index idx_saleitems_menu on sale_items(menu_item_id);

create table sale_discounts (          -- diskon tingkat keranjang
  id            bigint generated always as identity primary key,
  sale_id       uuid not null references sales(id) on delete cascade,
  promotion_id  bigint references promotions(id) on delete set null,
  nama          text not null,
  nilai         numeric(14,2) not null check (nilai > 0)
);
create index idx_salediscounts_sale on sale_discounts(sale_id);

create table expenses (
  id          bigint generated always as identity primary key,
  tanggal     date not null default ((now() at time zone 'Asia/Jakarta')::date),
  kategori    text not null,                -- sewa, listrik, gaji, selisih persediaan, ...
  nominal     numeric(14,2) not null check (nominal > 0),
  keterangan  text,
  created_by  uuid references profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index idx_expenses_tanggal on expenses(tanggal);

create table cash_transactions (
  id          bigint generated always as identity primary key,
  tanggal     timestamptz not null default now(),
  tipe        text not null check (tipe in ('masuk','keluar')),
  sumber      text not null check (sumber in ('penjualan','pembelian_stok','beban','modal','void','lainnya')),
  nominal     numeric(14,2) not null check (nominal > 0),
  referensi   text,
  sale_id     uuid references sales(id) on delete set null,
  expense_id  bigint references expenses(id) on delete set null,
  catatan     text,
  created_by  uuid references profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index idx_cash_tanggal on cash_transactions(tanggal);

create table settings (
  kunci       text primary key,
  nilai       jsonb not null,
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 1. FUNGSI BANTU
-- ---------------------------------------------------------------------
create or replace function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create trigger trg_ingredients_updated before update on ingredients for each row execute function set_updated_at();
create trigger trg_menu_updated        before update on menu_items  for each row execute function set_updated_at();

create or replace function is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and aktif);
$$;

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and aktif and role = 'admin');
$$;

create or replace function get_setting(p_key text, p_default jsonb default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select nilai from settings where kunci = p_key), p_default);
$$;

-- Penjumlah pemakaian bahan {"id": qty}
create or replace function _add_use(p_use jsonb, p_id bigint, p_qty numeric) returns jsonb
language sql immutable as $$
  select jsonb_set(p_use, array[p_id::text],
                   to_jsonb(coalesce((p_use ->> p_id::text)::numeric, 0) + p_qty), true);
$$;

-- Profil otomatis (role kasir) saat user baru dibuat di Supabase Auth
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, nama, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'nama', split_part(new.email, '@', 1)), 'kasir')
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- ---------------------------------------------------------------------
-- 2. FUNGSI TRANSAKSI (RPC)
-- ---------------------------------------------------------------------

-- 2.1 Simpan pesanan/penjualan (atomik).
--   p_items : [{"menu_item_id":5,"qty":2,"qty_gratis":0,"diskon":12800,"promo_id":1,
--               "opsi":[11,14],"catatan":"less ice"}, ...]
--             opsi = daftar id modifier_options yang dipilih
--             qty  = total porsi (termasuk yang gratis); diskon = nilai diskon baris
--   p_discounts : [{"promotion_id":5,"nama":"Belanja 100rb","nilai":10000}]
--   Mengembalikan jsonb: sale_id, no_struk, total, pajak, pembulatan, kembalian, poin, ...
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

-- 2.2 Void transaksi (admin): bahan dikembalikan sesuai pemakaian saat transaksi
create or replace function void_sale(p_sale_id uuid, p_alasan text) returns void
language plpgsql security definer set search_path = public as $$
declare
  s   sales%rowtype;
  mv  record;
  ing ingredients%rowtype;
begin
  if not is_admin() then raise exception 'Hanya admin yang boleh void transaksi'; end if;
  if coalesce(trim(p_alasan), '') = '' then raise exception 'Alasan void wajib diisi'; end if;

  select * into s from sales where id = p_sale_id for update;
  if not found then raise exception 'Transaksi tidak ditemukan'; end if;
  if s.status <> 'selesai' then raise exception 'Transaksi sudah di-void'; end if;

  for mv in
    select sm.ingredient_id, -sm.qty as kembali
      from stock_movements sm
     where sm.referensi = s.no_struk and sm.tipe = 'keluar'
     order by sm.ingredient_id
  loop
    select * into ing from ingredients where id = mv.ingredient_id for update;
    update ingredients set stok = stok + mv.kembali where id = mv.ingredient_id;
    insert into stock_movements (ingredient_id, tipe, qty, stok_sebelum, stok_sesudah, referensi, catatan, created_by)
    values (mv.ingredient_id, 'void', mv.kembali, ing.stok, ing.stok + mv.kembali, s.no_struk, p_alasan, auth.uid());
  end loop;

  update sales set status = 'void', void_alasan = p_alasan, void_by = auth.uid(), void_at = now()
   where id = p_sale_id;

  insert into cash_transactions (tipe, sumber, nominal, referensi, sale_id, catatan, created_by)
  values ('keluar', 'void', s.total, s.no_struk, s.id, p_alasan, auth.uid());

  if s.member_id is not null and s.poin_didapat > 0 then
    update members set poin = greatest(poin - s.poin_didapat, 0) where id = s.member_id;
  end if;
end $$;

-- 2.2b Member: kasir boleh mendaftarkan member baru; admin melihat ringkasan belanja per member.
create or replace function tambah_member(p_nama text, p_telepon text default null) returns members
language plpgsql security definer set search_path = public as $$
declare
  v_nama text := trim(coalesce(p_nama, ''));
  v_tel  text := nullif(regexp_replace(coalesce(p_telepon, ''), '[^0-9+]', '', 'g'), '');
  v_ada  members%rowtype;
  v_no   text;
  r      members%rowtype;
begin
  if not is_staff() then raise exception 'Akses ditolak'; end if;
  if v_nama = '' then raise exception 'Nama member wajib diisi'; end if;
  perform pg_advisory_xact_lock(727001);   -- nomor berurutan tanpa bentrok antar kasir
  if v_tel is not null then
    select * into v_ada from members where telepon = v_tel limit 1;
    if found then raise exception 'Nomor telepon sudah terdaftar atas nama % (%)', v_ada.nama, v_ada.no_member; end if;
  end if;
  select 'M' || lpad((coalesce(max(substring(no_member from '^M(\d+)$')::int), 0) + 1)::text, 4, '0') into v_no from members;
  insert into members (no_member, nama, telepon) values (v_no, v_nama, v_tel) returning * into r;
  return r;
end $$;

create or replace function member_ringkasan()
returns table (id bigint, no_member text, nama text, telepon text, poin integer, created_at timestamptz,
               jumlah_transaksi bigint, total_belanja numeric, terakhir_belanja timestamptz)
language sql stable security definer set search_path = public as $$
  select m.id, m.no_member, m.nama, m.telepon, m.poin, m.created_at,
         count(s.id), coalesce(sum(s.total), 0), max(s.created_at)
    from members m
    left join sales s on s.member_id = m.id and s.status = 'selesai'
   where is_admin()
   group by m.id
   order by m.created_at desc, m.id desc;
$$;

-- 2.3 Bahan masuk (admin). Harga pokok baru = rata-rata bergerak.
--   p_total_biaya = total yang dibayar untuk p_qty (satuan stok), mis. 3000 ml seharga 63000
create or replace function receive_stock(
  p_ingredient_id bigint,
  p_qty           numeric,
  p_total_biaya   numeric,
  p_supplier_id   bigint  default null,
  p_referensi     text    default null,
  p_catatan       text    default null,
  p_bayar         boolean default true      -- true = dicatat sebagai kas keluar
) returns void
language plpgsql security definer set search_path = public as $$
declare
  ing    ingredients%rowtype;
  v_unit numeric;
  v_hpp  numeric;
begin
  if not is_admin() then raise exception 'Hanya admin'; end if;
  if p_qty is null or p_qty <= 0 then raise exception 'Qty harus lebih dari nol'; end if;
  if p_total_biaya is null or p_total_biaya < 0 then raise exception 'Biaya tidak valid'; end if;

  select * into ing from ingredients where id = p_ingredient_id for update;
  if not found then raise exception 'Bahan tidak ditemukan'; end if;

  v_unit := p_total_biaya / p_qty;
  v_hpp  := ((ing.stok * ing.hpp) + p_total_biaya) / (ing.stok + p_qty);

  update ingredients
     set stok = stok + p_qty, hpp = round(v_hpp, 4), harga_beli_terakhir = round(v_unit, 4)
   where id = p_ingredient_id;

  insert into stock_movements (ingredient_id, tipe, qty, stok_sebelum, stok_sesudah, harga_beli, supplier_id, referensi, catatan, created_by)
  values (p_ingredient_id, 'masuk', p_qty, ing.stok, ing.stok + p_qty, round(v_unit, 4), p_supplier_id, p_referensi, p_catatan, auth.uid());

  if p_bayar and p_total_biaya > 0 then
    insert into cash_transactions (tipe, sumber, nominal, referensi, catatan, created_by)
    values ('keluar', 'pembelian_stok', p_total_biaya, p_referensi, p_catatan, auth.uid());
  end if;
end $$;

-- 2.4 Penyesuaian stok / opname (admin). Jika stok berkurang, selisih bernilai
--     dicatat sebagai beban "Selisih persediaan" (non-kas).
create or replace function adjust_stock(p_ingredient_id bigint, p_stok_baru numeric, p_alasan text) returns void
language plpgsql security definer set search_path = public as $$
declare
  ing   ingredients%rowtype;
  v_rugi numeric;
begin
  if not is_admin() then raise exception 'Hanya admin'; end if;
  if p_stok_baru is null or p_stok_baru < 0 then raise exception 'Stok baru tidak valid'; end if;
  if coalesce(trim(p_alasan), '') = '' then raise exception 'Alasan wajib diisi'; end if;

  select * into ing from ingredients where id = p_ingredient_id for update;
  if not found then raise exception 'Bahan tidak ditemukan'; end if;

  update ingredients set stok = p_stok_baru where id = p_ingredient_id;
  insert into stock_movements (ingredient_id, tipe, qty, stok_sebelum, stok_sesudah, catatan, created_by)
  values (p_ingredient_id, 'penyesuaian', p_stok_baru - ing.stok, ing.stok, p_stok_baru, p_alasan, auth.uid());

  if p_stok_baru < ing.stok then
    v_rugi := round((ing.stok - p_stok_baru) * ing.hpp, 0);
    if v_rugi > 0 then
      insert into expenses (tanggal, kategori, nominal, keterangan, created_by)
      values ((now() at time zone 'Asia/Jakarta')::date, 'Selisih persediaan', v_rugi,
              ing.nama || ': ' || p_alasan, auth.uid());
    end if;
  end if;
end $$;

-- 2.5 Beban operasional dan modal (admin)
create or replace function record_expense(p_tanggal date, p_kategori text, p_nominal numeric, p_keterangan text default null)
returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if not is_admin() then raise exception 'Hanya admin'; end if;
  insert into expenses (tanggal, kategori, nominal, keterangan, created_by)
  values (coalesce(p_tanggal, (now() at time zone 'Asia/Jakarta')::date), p_kategori, p_nominal, p_keterangan, auth.uid())
  returning id into v_id;

  insert into cash_transactions (tanggal, tipe, sumber, nominal, expense_id, catatan, created_by)
  values (((coalesce(p_tanggal, (now() at time zone 'Asia/Jakarta')::date))::timestamp + interval '12 hours') at time zone 'Asia/Jakarta',
          'keluar', 'beban', p_nominal, v_id, p_kategori, auth.uid());
  return v_id;
end $$;

create or replace function delete_expense(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Hanya admin'; end if;
  delete from cash_transactions where expense_id = p_id;
  delete from expenses where id = p_id;
end $$;

create or replace function record_capital(p_tanggal date, p_nominal numeric, p_catatan text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Hanya admin'; end if;
  if p_nominal is null or p_nominal <= 0 then raise exception 'Nominal tidak valid'; end if;
  insert into cash_transactions (tanggal, tipe, sumber, nominal, catatan, created_by)
  values (((coalesce(p_tanggal, (now() at time zone 'Asia/Jakarta')::date))::timestamp + interval '12 hours') at time zone 'Asia/Jakarta',
          'masuk', 'modal', p_nominal, p_catatan, auth.uid());
end $$;


-- 2.6 Shift kasir. Kasir membuka shift (modal awal laci) dan menutupnya dengan
--     memasukkan uang fisik. Selisih dihitung sistem dan HANYA terlihat admin:
--     close_shift tidak mengembalikan angka selisih ke kasir.
create or replace function open_shift(p_modal_awal numeric) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if not is_staff() then raise exception 'Akses ditolak'; end if;
  if p_modal_awal is null or p_modal_awal < 0 then raise exception 'Modal awal tidak valid'; end if;
  if exists (select 1 from cash_shifts where kasir_id = auth.uid() and status = 'buka') then
    raise exception 'Masih ada shift yang terbuka';
  end if;
  insert into cash_shifts (kasir_id, modal_awal) values (auth.uid(), p_modal_awal) returning id into v_id;
  return v_id;
end $$;

-- kas_diharapkan = modal awal + total penjualan TUNAI shift (pesanan yang di-void tidak dihitung)
create or replace function close_shift(p_kas_dihitung numeric, p_catatan text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  sh      cash_shifts%rowtype;
  v_tunai numeric;
  v_n     bigint;
  v_exp   numeric;
begin
  if not is_staff() then raise exception 'Akses ditolak'; end if;
  if p_kas_dihitung is null or p_kas_dihitung < 0 then raise exception 'Uang fisik tidak valid'; end if;

  select * into sh from cash_shifts where kasir_id = auth.uid() and status = 'buka' for update;
  if not found then raise exception 'Tidak ada shift yang terbuka'; end if;

  select coalesce(sum(s.total) filter (where s.metode_bayar = 'tunai'), 0), count(*)
    into v_tunai, v_n
    from sales s where s.shift_id = sh.id and s.status = 'selesai';

  v_exp := sh.modal_awal + v_tunai;

  update cash_shifts
     set status = 'tutup', ditutup_pada = now(), kas_diharapkan = v_exp,
         kas_dihitung = p_kas_dihitung, selisih = p_kas_dihitung - v_exp, catatan = p_catatan
   where id = sh.id;

  -- tidak mengembalikan kas_diharapkan maupun selisih
  return jsonb_build_object('shift_id', sh.id, 'ditutup_pada', now(), 'jumlah_transaksi', v_n);
end $$;

-- ---------------------------------------------------------------------
-- 3. LAPORAN (hanya admin).  Tanggal memakai zona waktu Asia/Jakarta.
-- ---------------------------------------------------------------------

-- Laba rugi sederhana. HPP = biaya bahan terpakai (dari resep saat transaksi).
-- Beban operasional sudah termasuk "Selisih persediaan" (non-kas).
-- Catatan: pada mode harga sudah termasuk pajak, bruto dan diskon memuat pajak;
-- penjualan_neto selalu tanpa pajak.
create or replace function report_laba_rugi(p_from date, p_to date)
returns table (
  penjualan_bruto numeric, diskon numeric, penjualan_neto numeric, hpp numeric,
  laba_kotor numeric, beban_operasional numeric, laba_bersih numeric,
  pajak_keluaran numeric, food_cost_pct numeric, jumlah_transaksi bigint)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_bruto numeric; v_disk numeric; v_neto numeric; v_pajak numeric; v_n bigint;
  v_hpp numeric; v_beban numeric;
begin
  if not is_admin() then raise exception 'Hanya admin'; end if;

  select coalesce(sum(s.subtotal),0), coalesce(sum(s.total_diskon),0), coalesce(sum(s.penjualan_neto),0),
         coalesce(sum(s.pajak),0), count(*)
    into v_bruto, v_disk, v_neto, v_pajak, v_n
    from sales s
   where s.status = 'selesai'
     and (s.created_at at time zone 'Asia/Jakarta')::date between p_from and p_to;

  select coalesce(sum(si.hpp_satuan * si.qty), 0) into v_hpp
    from sale_items si join sales s on s.id = si.sale_id
   where s.status = 'selesai'
     and (s.created_at at time zone 'Asia/Jakarta')::date between p_from and p_to;

  select coalesce(sum(e.nominal), 0) into v_beban
    from expenses e where e.tanggal between p_from and p_to;

  return query select v_bruto, v_disk, v_neto, v_hpp, v_neto - v_hpp, v_beban,
                      v_neto - v_hpp - v_beban, v_pajak,
                      case when v_neto > 0 then round(v_hpp / v_neto * 100, 1) else 0 end, v_n;
end $$;

create or replace function report_arus_kas(p_from date, p_to date)
returns table (saldo_awal numeric, kas_masuk numeric, kas_keluar numeric, saldo_akhir numeric)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare v_awal numeric; v_in numeric; v_out numeric;
begin
  if not is_admin() then raise exception 'Hanya admin'; end if;

  select (get_setting('saldo_kas_awal', '0'::jsonb) #>> '{}')::numeric
         + coalesce(sum(case when c.tipe = 'masuk' then c.nominal else -c.nominal end), 0)
    into v_awal
    from cash_transactions c
   where (c.tanggal at time zone 'Asia/Jakarta')::date < p_from;

  select coalesce(sum(c.nominal) filter (where c.tipe = 'masuk'), 0),
         coalesce(sum(c.nominal) filter (where c.tipe = 'keluar'), 0)
    into v_in, v_out
    from cash_transactions c
   where (c.tanggal at time zone 'Asia/Jakarta')::date between p_from and p_to;

  return query select v_awal, v_in, v_out, v_awal + v_in - v_out;
end $$;

create or replace function report_kas_rincian(p_from date, p_to date)
returns table (tipe text, sumber text, total numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Hanya admin'; end if;
  return query
    select c.tipe, c.sumber, sum(c.nominal)
      from cash_transactions c
     where (c.tanggal at time zone 'Asia/Jakarta')::date between p_from and p_to
     group by c.tipe, c.sumber
     order by c.tipe, c.sumber;
end $$;

create or replace function report_penjualan_harian(p_from date, p_to date)
returns table (tanggal date, jumlah_transaksi bigint, total_diskon numeric, penjualan_neto numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Hanya admin'; end if;
  return query
    select (s.created_at at time zone 'Asia/Jakarta')::date, count(*), sum(s.total_diskon), sum(s.penjualan_neto)
      from sales s
     where s.status = 'selesai'
       and (s.created_at at time zone 'Asia/Jakarta')::date between p_from and p_to
     group by 1 order by 1;
end $$;

-- Kinerja menu: porsi terjual, omzet (setelah diskon), biaya bahan, laba, food cost %
create or replace function report_kinerja_menu(p_from date, p_to date, p_limit integer default 10)
returns table (menu_item_id bigint, nama text, qty bigint, omzet numeric, hpp_total numeric, laba numeric, food_cost_pct numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Hanya admin'; end if;
  return query
    select si.menu_item_id, max(si.nama), sum(si.qty)::bigint,
           sum(si.harga_satuan * si.qty - si.diskon),
           sum(si.hpp_satuan * si.qty),
           sum(si.harga_satuan * si.qty - si.diskon) - sum(si.hpp_satuan * si.qty),
           case when sum(si.harga_satuan * si.qty - si.diskon) > 0
                then round(sum(si.hpp_satuan * si.qty) / sum(si.harga_satuan * si.qty - si.diskon) * 100, 1) else 0 end
      from sale_items si join sales s on s.id = si.sale_id
     where s.status = 'selesai'
       and (s.created_at at time zone 'Asia/Jakarta')::date between p_from and p_to
     group by si.menu_item_id
     order by sum(si.qty) desc
     limit p_limit;
end $$;

create or replace function report_penjualan_per_kategori(p_from date, p_to date)
returns table (kategori text, qty bigint, omzet numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Hanya admin'; end if;
  return query
    select coalesce(c.nama, 'Tanpa kategori'), sum(si.qty)::bigint, sum(si.harga_satuan * si.qty - si.diskon)
      from sale_items si
      join sales s on s.id = si.sale_id
      left join menu_items m on m.id = si.menu_item_id
      left join categories c on c.id = m.category_id
     where s.status = 'selesai'
       and (s.created_at at time zone 'Asia/Jakarta')::date between p_from and p_to
     group by 1 order by 3 desc;
end $$;

create or replace function report_jam_sibuk(p_from date, p_to date)
returns table (jam integer, jumlah_transaksi bigint, penjualan_neto numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Hanya admin'; end if;
  return query
    select extract(hour from s.created_at at time zone 'Asia/Jakarta')::integer, count(*), sum(s.penjualan_neto)
      from sales s
     where s.status = 'selesai'
       and (s.created_at at time zone 'Asia/Jakarta')::date between p_from and p_to
     group by 1 order by 1;
end $$;

create or replace function report_nilai_persediaan()
returns table (jumlah_bahan bigint, nilai_persediaan numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Hanya admin'; end if;
  return query select count(*), coalesce(sum(i.stok * i.hpp), 0) from ingredients i where i.aktif;
end $$;


-- Selisih kas per shift (hanya admin)
create or replace function report_selisih_kas(p_from date, p_to date)
returns table (shift_id bigint, kasir text, dibuka_pada timestamptz, ditutup_pada timestamptz,
               modal_awal numeric, kas_diharapkan numeric, kas_dihitung numeric, selisih numeric,
               status_selisih text, catatan text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Hanya admin'; end if;
  return query
    select sh.id, p.nama, sh.dibuka_pada, sh.ditutup_pada, sh.modal_awal, sh.kas_diharapkan,
           sh.kas_dihitung, sh.selisih,
           case when sh.selisih > 0 then 'lebih' when sh.selisih < 0 then 'kurang' else 'pas' end,
           sh.catatan
      from cash_shifts sh join profiles p on p.id = sh.kasir_id
     where sh.status = 'tutup'
       and (sh.ditutup_pada at time zone 'Asia/Jakarta')::date between p_from and p_to
     order by sh.ditutup_pada desc;
end $$;

-- Menu engineering (metode klasik): klasifikasi menu berdasarkan popularitas dan margin.
--   Populer  : porsi terjual >= 70% x (100% / jumlah menu terjual) dari total porsi
--   Margin   : margin per porsi >= rata-rata margin per porsi tertimbang
--   Kelas    : Bintang (populer, margin tinggi), Sapi Perah (populer, margin rendah),
--              Teka-teki (kurang populer, margin tinggi), Beban (kurang populer, margin rendah)
create or replace function report_menu_engineering(p_from date, p_to date)
returns table (menu_item_id bigint, nama text, kategori text, qty bigint, popularitas_pct numeric,
               omzet numeric, hpp_total numeric, food_cost_pct numeric, margin_per_porsi numeric,
               kelas text, saran text)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not is_admin() then raise exception 'Hanya admin'; end if;
  return query
  with d as (
    select si.menu_item_id as mid, max(si.nama) as nm, sum(si.qty)::bigint as q,
           sum(si.harga_satuan * si.qty - si.diskon) as om, sum(si.hpp_satuan * si.qty) as hp
      from sale_items si join sales s on s.id = si.sale_id
     where s.status = 'selesai'
       and (s.created_at at time zone 'Asia/Jakarta')::date between p_from and p_to
     group by si.menu_item_id),
  t as (select sum(q) as tq, count(*) as n, sum(om - hp) as tm from d),
  k as (
    select d.*, t.tq, t.n, t.tm,
           (d.q::numeric / t.tq >= 0.7 / t.n) as populer,
           ((d.om - d.hp) / d.q >= t.tm / t.tq) as margin_tinggi
      from d cross join t)
  select k.mid, k.nm, coalesce(c.nama, 'Tanpa kategori'), k.q,
         round(k.q::numeric / k.tq * 100, 1), k.om, k.hp,
         case when k.om > 0 then round(k.hp / k.om * 100, 1) else 0 end,
         round((k.om - k.hp) / k.q, 0),
         case when k.populer and k.margin_tinggi then 'Bintang'
              when k.populer then 'Sapi Perah'
              when k.margin_tinggi then 'Teka-teki' else 'Beban' end,
         case when k.populer and k.margin_tinggi then 'Pertahankan kualitas dan posisi menu'
              when k.populer then 'Naikkan harga sedikit atau turunkan biaya bahan'
              when k.margin_tinggi then 'Promosikan atau tampilkan lebih menonjol'
              else 'Evaluasi: naikkan harga, ubah resep, atau keluarkan dari menu' end
    from k
    left join menu_items m on m.id = k.mid
    left join categories c on c.id = m.category_id
   order by k.q desc;
end $$;

-- Peringatan food cost berdasarkan resep dan harga pokok bahan SAAT INI
--   status: aman (<= target), waspada (<= target + 5 poin), melebihi, tanpa_resep
--   harga_disarankan = biaya bahan / target food cost, dibulatkan ke atas ke Rp500
create or replace function report_peringatan_food_cost(p_target numeric default null)
returns table (menu_item_id bigint, nama text, kategori text, harga_jual numeric, harga_tanpa_pajak numeric,
               biaya_bahan numeric, food_cost_pct numeric, target_pct numeric, status text, harga_disarankan numeric)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_target numeric;
  v_rate   numeric := (get_setting('pajak_rate', '0.10'::jsonb) #>> '{}')::numeric;
  v_incl   boolean := (get_setting('harga_termasuk_pajak', 'false'::jsonb) #>> '{}')::boolean;
begin
  if not is_admin() then raise exception 'Hanya admin'; end if;
  v_target := coalesce(p_target, (get_setting('target_food_cost', '35'::jsonb) #>> '{}')::numeric);

  return query
  select m.id, m.nama, coalesce(c.nama, 'Tanpa kategori'), m.harga_jual, hn.v,
         coalesce(bb.v, 0),
         case when bb.n = 0 or hn.v <= 0 then 0 else round(bb.v / hn.v * 100, 1) end,
         v_target,
         case when bb.n = 0 then 'tanpa_resep'
              when round(bb.v / hn.v * 100, 1) <= v_target then 'aman'
              when round(bb.v / hn.v * 100, 1) <= v_target + 5 then 'waspada'
              else 'melebihi' end,
         case when bb.n = 0 or v_target <= 0 then null
              else ceil((bb.v / (v_target / 100)) * (case when v_incl and m.kena_pajak then 1 + v_rate else 1 end) / 500) * 500 end
    from menu_items m
    left join categories c on c.id = m.category_id
    cross join lateral (select case when v_incl and m.kena_pajak then round(m.harga_jual / (1 + v_rate), 2) else m.harga_jual end as v) hn
    cross join lateral (select sum(r.qty * i.hpp) as v, count(*) as n
                          from recipes r join ingredients i on i.id = r.ingredient_id
                         where r.menu_item_id = m.id) bb
   where m.aktif
   order by 7 desc;
end $$;

-- Simulator what-if: membandingkan kondisi dasar (data nyata periode) dengan skenario.
--   Harga/porsi skenario = harga dasar x (1 + harga%) x (1 - diskon%)
--   Biaya bahan/porsi    = biaya dasar x (1 + bahan%)
--   Porsi                = porsi dasar x (1 + volume%)
--   Biaya tetap          = beban operasional periode (di luar "Selisih persediaan") x (1 + biaya tetap%)
--   BEP porsi = biaya tetap / (harga/porsi - biaya bahan/porsi); BEP rupiah = BEP porsi x harga/porsi
create or replace function simulate_whatif(
  p_from date, p_to date,
  p_harga_pct numeric default 0, p_diskon_pct numeric default 0, p_volume_pct numeric default 0,
  p_bahan_pct numeric default 0, p_biaya_tetap_pct numeric default 0)
returns table (label text, porsi numeric, harga_per_porsi numeric, biaya_bahan_per_porsi numeric,
               penjualan_neto numeric, hpp numeric, laba_kotor numeric, biaya_tetap numeric,
               laba_bersih numeric, bep_porsi numeric, bep_rupiah numeric)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  q0 numeric; neto0 numeric; hpp0 numeric; f0 numeric; p0 numeric; v0 numeric;
  p1 numeric; v1 numeric; q1 numeric; f1 numeric;
begin
  if not is_admin() then raise exception 'Hanya admin'; end if;

  select coalesce(sum(si.qty), 0), coalesce(sum(si.hpp_satuan * si.qty), 0) into q0, hpp0
    from sale_items si join sales s on s.id = si.sale_id
   where s.status = 'selesai' and (s.created_at at time zone 'Asia/Jakarta')::date between p_from and p_to;
  if q0 = 0 then raise exception 'Belum ada data penjualan pada periode ini'; end if;

  select coalesce(sum(s.penjualan_neto), 0) into neto0
    from sales s
   where s.status = 'selesai' and (s.created_at at time zone 'Asia/Jakarta')::date between p_from and p_to;

  select coalesce(sum(e.nominal), 0) into f0
    from expenses e
   where e.tanggal between p_from and p_to and e.kategori <> 'Selisih persediaan';

  p0 := neto0 / q0;  v0 := hpp0 / q0;
  p1 := p0 * (1 + p_harga_pct / 100) * (1 - p_diskon_pct / 100);
  v1 := v0 * (1 + p_bahan_pct / 100);
  q1 := q0 * (1 + p_volume_pct / 100);
  f1 := f0 * (1 + p_biaya_tetap_pct / 100);

  return query
  select 'Dasar'::text, q0, round(p0, 2), round(v0, 2), round(p0 * q0, 2), round(v0 * q0, 2),
         round((p0 - v0) * q0, 2), round(f0, 2), round((p0 - v0) * q0 - f0, 2),
         case when p0 - v0 > 0 then round(f0 / (p0 - v0), 1) end,
         case when p0 - v0 > 0 then round(f0 / (p0 - v0) * p0, 0) end
  union all
  select 'Skenario'::text, q1, round(p1, 2), round(v1, 2), round(p1 * q1, 2), round(v1 * q1, 2),
         round((p1 - v1) * q1, 2), round(f1, 2), round((p1 - v1) * q1 - f1, 2),
         case when p1 - v1 > 0 then round(f1 / (p1 - v1), 1) end,
         case when p1 - v1 > 0 then round(f1 / (p1 - v1) * p1, 0) end;
end $$;

-- ---------------------------------------------------------------------
-- 4. VIEW UNTUK KASIR (tanpa biaya/HPP)
-- ---------------------------------------------------------------------
-- porsi_tersedia = berapa porsi menu masih bisa dibuat dari stok bahan (NULL = tanpa resep)
create or replace view v_pos_menu as
  select m.id, m.sku, m.nama, m.deskripsi, m.category_id, c.nama as kategori,
         m.harga_jual, m.kena_pajak, m.foto_url,
         (select min(floor(i.stok / r.qty))
            from recipes r join ingredients i on i.id = r.ingredient_id
           where r.menu_item_id = m.id) as porsi_tersedia
    from menu_items m left join categories c on c.id = m.category_id
   where m.aktif and is_staff();

-- Shift milik kasir sendiri (tanpa kas_diharapkan/selisih)
create or replace view v_my_shift as
  select id, dibuka_pada, modal_awal, status
    from cash_shifts
   where kasir_id = auth.uid() and status = 'buka' and is_staff();

create or replace view v_bahan_menipis as
  select i.id, i.kode, i.nama, i.satuan, i.stok, i.stok_min
    from ingredients i
   where i.aktif and i.stok <= i.stok_min and is_staff();

-- ---------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY
-- ---------------------------------------------------------------------
alter table profiles                   enable row level security;
alter table categories                 enable row level security;
alter table suppliers                  enable row level security;
alter table ingredients                enable row level security;
alter table menu_items                 enable row level security;
alter table recipes                    enable row level security;
alter table modifier_groups            enable row level security;
alter table modifier_options           enable row level security;
alter table menu_item_modifier_groups  enable row level security;
alter table members                    enable row level security;
alter table stock_movements            enable row level security;
alter table promotions                 enable row level security;
alter table promotion_targets          enable row level security;
alter table sales                      enable row level security;
alter table sale_items                 enable row level security;
alter table sale_discounts             enable row level security;
alter table expenses                   enable row level security;
alter table cash_transactions          enable row level security;
alter table settings                   enable row level security;
alter table cash_shifts                enable row level security;

create policy profiles_select on profiles for select using (id = auth.uid() or is_admin());
create policy profiles_admin  on profiles for all    using (is_admin()) with check (is_admin());

-- data referensi: staf boleh baca, admin boleh tulis
create policy categories_read  on categories                for select using (is_staff());
create policy categories_admin on categories                for all    using (is_admin()) with check (is_admin());
create policy menu_read        on menu_items                for select using (is_staff());
create policy menu_admin       on menu_items                for all    using (is_admin()) with check (is_admin());
create policy modg_read        on modifier_groups           for select using (is_staff());
create policy modg_admin       on modifier_groups           for all    using (is_admin()) with check (is_admin());
create policy modo_read        on modifier_options          for select using (is_staff());
create policy modo_admin       on modifier_options          for all    using (is_admin()) with check (is_admin());
create policy mimg_read        on menu_item_modifier_groups for select using (is_staff());
create policy mimg_admin       on menu_item_modifier_groups for all    using (is_admin()) with check (is_admin());
create policy members_read     on members                   for select using (is_staff());
create policy members_admin    on members                   for all    using (is_admin()) with check (is_admin());
create policy promos_read      on promotions                for select using (is_staff());
create policy promos_admin     on promotions                for all    using (is_admin()) with check (is_admin());
create policy promot_read      on promotion_targets         for select using (is_staff());
create policy promot_admin     on promotion_targets         for all    using (is_admin()) with check (is_admin());
create policy settings_read    on settings                  for select using (is_staff());
create policy settings_admin   on settings                  for all    using (is_admin()) with check (is_admin());

-- hanya admin (kasir memakai view/RPC)
create policy ingredients_admin on ingredients       for all using (is_admin()) with check (is_admin());
create policy recipes_admin     on recipes           for all using (is_admin()) with check (is_admin());
create policy suppliers_admin   on suppliers         for all using (is_admin()) with check (is_admin());
create policy stockmov_admin    on stock_movements   for all using (is_admin()) with check (is_admin());
create policy expenses_admin    on expenses          for all using (is_admin()) with check (is_admin());
create policy cash_admin        on cash_transactions for all using (is_admin()) with check (is_admin());
create policy shifts_admin      on cash_shifts       for all using (is_admin()) with check (is_admin());

-- penjualan: admin lihat semua, kasir hanya miliknya; penulisan hanya lewat RPC
create policy sales_read on sales for select using (is_admin() or kasir_id = auth.uid());
create policy sale_items_read on sale_items for select using (
  exists (select 1 from sales s where s.id = sale_id and (is_admin() or s.kasir_id = auth.uid())));
create policy sale_disc_read on sale_discounts for select using (
  exists (select 1 from sales s where s.id = sale_id and (is_admin() or s.kasir_id = auth.uid())));

-- ---------------------------------------------------------------------
-- 6. HAK AKSES (GRANT) TABEL, FUNGSI, DAN VIEW
-- ---------------------------------------------------------------------
-- Proyek Supabase baru tidak lagi memberi akses tabel ke Data API secara otomatis,
-- jadi akses diberikan eksplisit. Hanya role 'authenticated' (user yang sudah login);
-- anon tidak diberi akses. Baris mana yang boleh dibaca/ditulis tetap diatur oleh RLS
-- (kasir tidak punya kebijakan tulis pada tabel penting).
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('create_sale','void_sale','receive_stock','adjust_stock','record_expense',
                         'delete_expense','record_capital','report_laba_rugi','report_arus_kas',
                         'report_kas_rincian','report_penjualan_harian','report_kinerja_menu',
                         'report_penjualan_per_kategori','report_jam_sibuk','report_nilai_persediaan',
                         'open_shift','close_shift','report_selisih_kas','report_menu_engineering',
                         'report_peringatan_food_cost','simulate_whatif',
                         'get_setting','is_admin','is_staff','_add_use')
  loop
    execute format('revoke all on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated', r.sig);
  end loop;
end $$;

revoke all on v_pos_menu, v_bahan_menipis, v_my_shift from anon;
grant select on v_pos_menu, v_bahan_menipis, v_my_shift to authenticated;

-- ---------------------------------------------------------------------
-- 7. DATA AWAL (SEED) UNTUK DEMO  - boleh dihapus pada produksi
-- ---------------------------------------------------------------------
insert into settings (kunci, nilai) values
  ('pajak_rate',           '0.10'),    -- pajak restoran (PBJT); cek tarif perda daerah Anda
  ('harga_termasuk_pajak', 'false'),
  ('pembulatan',           '100'),
  ('poin_kelipatan',       '10000'),
  ('saldo_kas_awal',       '0'),
  ('target_food_cost',     '35'),     -- target food cost % (ubah sesuai kebijakan kafe)
  ('wajib_shift',          'true'),   -- kasir wajib membuka shift sebelum bertransaksi
  ('biaya_kemasan',        '0'),      -- biaya kemasan per transaksi (Rp); 0 = tidak ada
  ('kemasan_tipe',         '"take_away"'),  -- berlaku untuk: dine_in, take_away, atau semua
  ('nama_toko',            '"CafePOS Kopi & Kitchen"'),
  ('alamat_toko',          '"Isi alamat kafe"'),
  ('footer_struk',         '"Terima kasih, sampai jumpa lagi"');

insert into categories (nama, urutan) values
  ('Kopi', 1), ('Non-Kopi', 2), ('Makanan Berat', 3), ('Snack', 4), ('Pastry & Roti', 5);

insert into suppliers (nama, telepon) values ('CV Pemasok Bahan (contoh)', '0000-0000');

insert into ingredients (kode, nama, satuan, stok, stok_min, hpp, harga_beli_terakhir) values
  ('BJK', 'Biji Kopi Espresso',  'gr',  3000,  500,   280,  280),
  ('SSU', 'Susu Segar',          'ml', 12000, 3000,   18,   18),
  ('GAR', 'Gula Aren Cair',      'ml',  2000,  400,   25,   25),
  ('SVA', 'Sirup Vanila',        'ml',  1500,  300,   60,   60),
  ('MTC', 'Bubuk Matcha',        'gr',   500,  100,  600,  600),
  ('CKL', 'Bubuk Cokelat',       'gr',   800,  150,  120,  120),
  ('GLS', 'Gelas Plastik 16 oz', 'pcs',  300,   60,  700,  700),
  ('ESB', 'Es Batu',             'gr', 20000, 3000,    2,    2),
  ('NSI', 'Nasi Putih',          'gr',  5000, 1000,   15,   15),
  ('TLR', 'Telur',               'pcs',   60,   12, 2200, 2200),
  ('AYM', 'Ayam Suwir',          'gr',  2000,  400,   45,   45),
  ('BMB', 'Paket Bumbu & Sayur', 'pcs',   80,   16, 2500, 2500),
  ('KTG', 'Kentang Beku',        'gr',  4000,  800,   35,   35),
  ('KRP', 'Keripik Singkong Kemasan', 'pcs', 30, 8, 6000, 6000),
  ('CRO', 'Croissant Siap Panggang', 'pcs', 24, 6, 9000, 9000),
  ('RTW', 'Roti Tawar Tebal (lembar)', 'pcs', 40, 8, 2500, 2500),
  ('SCK', 'Selai Cokelat',       'gr',  1000,  200,   50,   50);

insert into menu_items (sku, nama, deskripsi, category_id, harga_jual)
select v.sku, v.nama, v.ket, c.id, v.harga
from (values
  ('KOP-001','Americano',               'Espresso, air, es',                       'Kopi',           24000),
  ('KOP-002','Es Kopi Susu Aren',       'Espresso, gula aren, susu segar',         'Kopi',           28000),
  ('KOP-003','Vanilla Latte',           'Espresso, sirup vanila, susu segar',      'Kopi',           30000),
  ('NKP-001','Matcha Latte',            'Matcha, gula aren, susu segar',           'Non-Kopi',       30000),
  ('NKP-002','Cokelat Dingin',          'Cokelat, susu segar, es',                 'Non-Kopi',       27000),
  ('MKN-001','Nasi Goreng Spesial',     'Nasi goreng, telur, ayam suwir',          'Makanan Berat',  32000),
  ('MKN-002','Rice Bowl Ayam Suwir',    'Nasi, ayam suwir, bumbu',                 'Makanan Berat',  30000),
  ('SNK-001','Kentang Goreng',          'Kentang goreng renyah',                   'Snack',          20000),
  ('SNK-002','Keripik Singkong',        'Keripik singkong kemasan',                'Snack',          12000),
  ('PST-001','Croissant Butter',        'Croissant panggang',                      'Pastry & Roti',  22000),
  ('PST-002','Roti Bakar Cokelat',      'Roti tebal bakar, selai cokelat',         'Pastry & Roti',  22000)
) as v(sku, nama, ket, kategori, harga)
join categories c on c.nama = v.kategori;

insert into recipes (menu_item_id, ingredient_id, qty)
select m.id, i.id, v.qty
from (values
  ('KOP-001','BJK',18),  ('KOP-001','GLS',1), ('KOP-001','ESB',150),
  ('KOP-002','BJK',18),  ('KOP-002','SSU',120), ('KOP-002','GAR',25), ('KOP-002','GLS',1), ('KOP-002','ESB',100),
  ('KOP-003','BJK',18),  ('KOP-003','SSU',150), ('KOP-003','SVA',20), ('KOP-003','GLS',1), ('KOP-003','ESB',100),
  ('NKP-001','MTC',8),   ('NKP-001','SSU',150), ('NKP-001','GAR',15), ('NKP-001','GLS',1), ('NKP-001','ESB',100),
  ('NKP-002','CKL',25),  ('NKP-002','SSU',150), ('NKP-002','GLS',1), ('NKP-002','ESB',100),
  ('MKN-001','NSI',200), ('MKN-001','TLR',1), ('MKN-001','AYM',50), ('MKN-001','BMB',1),
  ('MKN-002','NSI',200), ('MKN-002','AYM',80), ('MKN-002','BMB',1),
  ('SNK-001','KTG',150),
  ('SNK-002','KRP',1),
  ('PST-001','CRO',1),
  ('PST-002','RTW',2),  ('PST-002','SCK',30)
) as v(sku, kode, qty)
join menu_items m on m.sku = v.sku
join ingredients i on i.kode = v.kode;

insert into modifier_groups (nama, tipe, wajib, urutan) values
  ('Ukuran', 'single', true, 1), ('Level Gula', 'single', true, 2), ('Tambahan', 'multi', false, 3);

insert into modifier_options (group_id, nama, harga_tambah, ingredient_id, qty_bahan, urutan)
select g.id, v.nama, v.tambah, i.id, coalesce(v.qty, 0), v.urut
from (values
  ('Ukuran',     'Regular',            0,    null, null, 1),
  ('Ukuran',     'Large',              4000, 'ESB', 60,  2),
  ('Level Gula', 'Normal',             0,    null, null, 1),
  ('Level Gula', 'Less Sugar',         0,    null, null, 2),
  ('Level Gula', 'No Sugar',           0,    null, null, 3),
  ('Tambahan',   'Extra Shot',         5000, 'BJK', 9,   1),
  ('Tambahan',   'Extra Sirup Vanila', 3000, 'SVA', 15,  2)
) as v(grup, nama, tambah, kode, qty, urut)
join modifier_groups g on g.nama = v.grup
left join ingredients i on i.kode = v.kode;

insert into menu_item_modifier_groups (menu_item_id, group_id)
select m.id, g.id
  from menu_items m
  join categories c on c.id = m.category_id and c.nama in ('Kopi', 'Non-Kopi')
 cross join modifier_groups g;

insert into members (no_member, nama, telepon) values ('M0001', 'Budi Santoso (contoh)', '081200000000');

insert into promotions (nama, tipe, cakupan, target, params, mulai, selesai, jam_mulai, jam_selesai, prioritas) values
  ('Happy Hour Kopi 20%',           'diskon_persen',   'kategori', 'semua',  '{"persen":20}',       now() - interval '1 day', now() + interval '30 days', '14:00', '17:00', 10),
  ('Beli 2 Gratis 1 Croissant',     'beli_x_gratis_y', 'produk',   'semua',  '{"beli":2,"gratis":1}', now() - interval '1 day', now() + interval '30 days', null, null, 10),
  ('Harga Member Matcha Latte',     'harga_member',    'produk',   'member', '{"harga":26000}',     now() - interval '1 day', now() + interval '30 days', null, null, 20),
  ('Paket Sarapan Roti Bakar + Americano', 'bundling', 'produk',   'semua',  '{"harga_paket":40000}', now() - interval '1 day', now() + interval '30 days', null, null, 15),
  ('Belanja Rp100.000 Potongan Rp10.000', 'min_belanja', 'semua',  'semua',  '{"min":100000,"hadiah":{"jenis":"potongan","nominal":10000}}', now() - interval '1 day', now() + interval '30 days', null, null, 0);

insert into promotion_targets (promotion_id, menu_item_id, category_id, peran, qty)
select p.id, m.id, null::bigint, 'target', 1 from promotions p join menu_items m on p.nama like '%Croissant' and m.sku = 'PST-001'
union all
select p.id, m.id, null, 'target', 1 from promotions p join menu_items m on p.nama like '%Matcha Latte' and m.sku = 'NKP-001'
union all
select p.id, m.id, null, 'pemicu', 1 from promotions p join menu_items m on p.nama like 'Paket Sarapan%' and m.sku in ('PST-002','KOP-001')
union all
select p.id, null::bigint, c.id, 'target', 1 from promotions p join categories c on p.nama like 'Happy Hour%' and c.nama = 'Kopi';

-- ---------------------------------------------------------------------
-- Tambah kasir dari halaman Pengaturan (sama dengan migrasi_tambah_kasir.sql)
-- ---------------------------------------------------------------------
create extension if not exists pgcrypto with schema extensions;

create or replace function tambah_kasir(p_nama text, p_email text, p_password text) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_id    uuid := gen_random_uuid();
  v_nama  text := trim(coalesce(p_nama, ''));
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  if not is_admin() then raise exception 'Hanya admin yang boleh menambah kasir'; end if;
  if v_nama = '' or length(v_nama) > 60 then raise exception 'Nama wajib diisi (maksimal 60 karakter)'; end if;
  if v_email !~ '^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$' then
    raise exception 'Username hanya boleh huruf, angka, spasi, titik, garis bawah, dan strip';
  end if;
  if coalesce(length(p_password), 0) < 8 or octet_length(p_password) > 72 then
    raise exception 'Kata sandi harus 8 sampai 72 karakter';
  end if;
  if exists (select 1 from auth.users where lower(email) = v_email) then raise exception 'Username sudah dipakai'; end if;

  -- kolom token harus string kosong (bukan NULL), kalau tidak login gagal
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
          crypt(p_password, gen_salt('bf', 10)), now(),
          '{"provider":"email","providers":["email"]}', jsonb_build_object('nama', v_nama), now(), now(),
          '', '', '', '');

  insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at)
  values (gen_random_uuid(), v_id, v_id::text, 'email',
          jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true), now(), now());
  return v_id;
end $$;

revoke execute on function tambah_kasir(text, text, text) from public, anon;
grant execute on function tambah_kasir(text, text, text) to authenticated;
