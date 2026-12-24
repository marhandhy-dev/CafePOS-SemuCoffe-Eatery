-- CafePOS: admin mengatur ulang kata sandi kasir (kata sandi lama tidak pernah bisa dilihat, hanya diganti)
-- Jalankan sekali di Supabase SQL Editor.
create or replace function atur_ulang_sandi(p_id uuid, p_password text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_admin() then raise exception 'Hanya admin yang boleh mengatur ulang kata sandi'; end if;
  if coalesce(length(p_password), 0) < 8 or octet_length(p_password) > 72 then
    raise exception 'Kata sandi harus 8 sampai 72 karakter';
  end if;
  -- hanya akun kasir; kata sandi admin diganti lewat Supabase agar akun admin tidak bisa diambil alih
  if not exists (select 1 from profiles where id = p_id and role = 'kasir') then
    raise exception 'Akun kasir tidak ditemukan';
  end if;
  update auth.users set encrypted_password = crypt(p_password, gen_salt('bf', 10)), updated_at = now()
   where id = p_id;
  delete from auth.sessions where user_id = p_id;  -- paksa keluar dari perangkat yang masih login
end $$;

revoke execute on function atur_ulang_sandi(uuid, text) from public, anon;
grant execute on function atur_ulang_sandi(uuid, text) to authenticated;
