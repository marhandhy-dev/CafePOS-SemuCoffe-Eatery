-- Member: kasir dapat mendaftarkan member baru (tambah_member), admin melihat ringkasan belanja (member_ringkasan).
-- Jalankan sekali di SQL Editor Supabase (aman dijalankan ulang).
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

revoke all on function tambah_member(text, text), member_ringkasan() from public, anon;
grant execute on function tambah_member(text, text), member_ringkasan() to authenticated;
