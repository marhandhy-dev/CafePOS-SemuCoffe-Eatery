-- Tambah kasir dari halaman Pengaturan. Jalankan sekali di SQL Editor Supabase (aman dijalankan ulang).
-- Fungsi ini menulis langsung ke tabel milik Supabase Auth, sehingga kunci service_role tidak perlu ada di aplikasi.
-- Profil (peran kasir) dibuat otomatis oleh trigger on_auth_user_created.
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
