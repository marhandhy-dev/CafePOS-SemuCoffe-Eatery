-- Login dengan nama + admin membuat akun dari Pengaturan. Jalankan sekali di SQL Editor Supabase (aman diulang).
-- Perlu ekstensi pgcrypto (sudah aktif di Supabase, skema "extensions").

-- Nama login harus unik: periksa dulu agar pesannya jelas bila ada nama ganda.
do $$
begin
  if exists (select 1 from profiles group by lower(btrim(nama)) having count(*) > 1) then
    raise exception 'Ada nama pengguna ganda di tabel profiles. Ubah dulu agar tiap nama unik (halaman Pengaturan, Akun Kasir, Ubah), lalu jalankan ulang migrasi ini.';
  end if;
end $$;

-- 2.2c Akun: login memakai nama; admin membuat akun kasir/admin dari halaman Pengaturan.
-- Nama harus unik (tanpa membedakan huruf besar/kecil) karena dipakai sebagai nama login.
create unique index if not exists profiles_nama_login_uq on profiles (lower(btrim(nama)));

-- Layar login memanggil ini (sebelum masuk) untuk mengubah nama menjadi email Supabase Auth; hanya akun aktif.
create or replace function email_untuk_login(p_nama text) returns text
language sql stable security definer set search_path = public as $$
  select u.email::text
    from profiles p join auth.users u on u.id = p.id
   where p.aktif and lower(btrim(p.nama)) = lower(btrim(coalesce(p_nama, '')))
   limit 1;
$$;

-- Membuat akun login (email + kata sandi) sekaligus profilnya. Email hanya untuk mendaftarkan akun; login memakai nama.
-- versi lama (4 parameter) diganti agar tidak ada dua fungsi bernama sama
drop function if exists buat_akun(text, text, text, text);
create or replace function buat_akun(p_nama text, p_email text, p_password text, p_role text default 'kasir', p_aktif boolean default true) returns profiles
language plpgsql security definer set search_path = public as $$
declare
  v_nama  text := btrim(coalesce(p_nama, ''));
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_id    uuid := gen_random_uuid();
  r       profiles%rowtype;
begin
  if not is_admin() then raise exception 'Akses ditolak'; end if;
  if v_nama = '' or length(v_nama) > 60 then raise exception 'Nama wajib diisi (maksimal 60 karakter)'; end if;
  if position('@' in v_nama) > 0 then raise exception 'Nama tidak boleh memuat tanda @'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Email tidak valid'; end if;
  if length(coalesce(p_password, '')) < 6 then raise exception 'Kata sandi minimal 6 karakter'; end if;
  if p_role not in ('kasir', 'admin') then raise exception 'Peran tidak valid'; end if;
  if exists (select 1 from profiles where lower(btrim(nama)) = lower(v_nama)) then raise exception 'Nama "%" sudah dipakai akun lain', v_nama; end if;
  if exists (select 1 from auth.users where lower(email) = v_email) then raise exception 'Email sudah terdaftar'; end if;

  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change,
                          email_change_token_current, phone_change, phone_change_token, reauthentication_token)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
          extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('nama', v_nama), now(), now(),
          '', '', '', '', '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_id, v_id::text, jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
          'email', now(), now(), now());
  update profiles set role = p_role, aktif = coalesce(p_aktif, true) where id = v_id returning * into r;   -- profil dibuat oleh trigger handle_new_user
  return r;
end $$;

revoke all on function buat_akun(text, text, text, text, boolean) from public, anon;
grant execute on function buat_akun(text, text, text, text, boolean) to authenticated;
revoke all on function email_untuk_login(text) from public;
grant execute on function email_untuk_login(text) to anon, authenticated;
