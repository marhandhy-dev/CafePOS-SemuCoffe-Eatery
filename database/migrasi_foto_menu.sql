-- Bucket Storage untuk foto menu. Jalankan sekali di Supabase (SQL Editor).
-- Bucket publik (kasir menampilkan foto lewat alamat publik); hanya admin yang boleh mengunggah dan menghapus.
-- Server hanya menerima WebP sampai 2 MB: aplikasi sudah mengubah dan memperkecil gambar sebelum mengunggah.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu-foto', 'menu-foto', true, 2097152, array['image/webp'])
on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/webp'];

drop policy if exists "menu-foto: baca" on storage.objects;
drop policy if exists "menu-foto: admin unggah" on storage.objects;
drop policy if exists "menu-foto: admin hapus" on storage.objects;

create policy "menu-foto: baca" on storage.objects for select using (bucket_id = 'menu-foto');
create policy "menu-foto: admin unggah" on storage.objects for insert to authenticated with check (bucket_id = 'menu-foto' and public.is_admin());
create policy "menu-foto: admin hapus" on storage.objects for delete to authenticated using (bucket_id = 'menu-foto' and public.is_admin());
