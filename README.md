# CafePOS - Aplikasi Kasir (frontend)

Frontend kasir untuk CafePOS: HTML + JavaScript murni (tanpa framework, tanpa build di sisi pengguna), Tailwind CSS hasil build,
dan Supabase sebagai database dan autentikasi. Tampilan berasal dari desain Stitch.

## Status modul

| Modul | Status |
|---|---|
| Login (kasir dan admin) | Selesai |
| Buka shift, tutup shift (selisih kas tidak terlihat kasir) | Selesai |
| Kasir: menu per kategori, pencarian, lencana promo, stok bahan | Selesai |
| Pilihan varian (ukuran, level gula, tambahan, catatan) dari database | Selesai |
| Keranjang, mesin promo otomatis, pajak, pembulatan, member | Selesai |
| Pembayaran (tunai, kartu, QRIS, e-wallet) dan struk digital | Selesai |
| Halaman admin (dasbor, menu, bahan, promo, laporan, selisih kas, analisis, simulator) | Belum: tahap berikutnya |

Sementara halaman admin belum dibuat, akun admin diarahkan ke layar kasir (admin boleh bertransaksi tanpa shift).
Fungsi database untuk halaman admin (laporan, analisis menu, simulator, selisih kas) sudah ada di `CafePOS_schema.sql`.

## Menjalankan di komputer sendiri

1. Siapkan Supabase: jalankan `CafePOS_schema.sql`, buat akun admin dan kasir (lihat panduan setup).
2. Buka `js/config.js`, isi `SUPABASE_URL` dan `SUPABASE_KEY` dengan **Project URL** dan **publishable key** (`sb_publishable_...`).
   Jangan memakai secret key / service_role key.
3. Jalankan server statis dari folder ini (jangan buka file langsung lewat `file://`, karena modul JavaScript butuh `http`):
   ```
   python3 -m http.server 8080
   ```
4. Buka `http://localhost:8080`, login sebagai kasir. Modal Buka Shift muncul otomatis.

## Deploy gratis (GitHub Pages)

1. Buat repositori GitHub dan unggah isi folder ini (`js/config.js` yang sudah diisi ikut diunggah; publishable key memang dirancang publik,
   datanya dilindungi aturan akses di database).
2. Settings > Pages > Source: pilih branch `main`, folder `/ (root)`. Tunggu beberapa menit, lalu buka tautan yang diberikan.
3. Di Supabase: Authentication > URL Configuration, tambahkan alamat GitHub Pages Anda sebagai Site URL.

## Mengubah tampilan

CSS sudah dibangun di `css/app.css`. Jika Anda mengubah kelas Tailwind di HTML/JS:
```
npm install
npm run css
```
Token desain (warna, font, jarak) ada di `tailwind.config.cjs` dan berasal dari Stitch.

## Tes

```
npm test        # 11 tes logika: mesin promo dan perhitungan total (termasuk contoh pesanan Rp104.700)
```
Pengujian alur lengkap di browser (login, shift, varian, promo, pembayaran, struk, tutup shift) sudah dijalankan terhadap
database dengan skema CafePOS dan seluruhnya lolos.

## Foto menu

Kolom `foto_url` pada tabel `menu_items` berisi alamat gambar. Jika kosong, kartu menu menampilkan ikon cangkir.
Cara mengisi: unggah gambar ke Supabase Storage (bucket publik) atau ke folder `assets/foto/` di repositori ini, lalu salin alamatnya ke `foto_url`
lewat Table Editor.

## Catatan dan batasan

- Font dan ikon (Inter, Outfit, Playfair, Material Symbols) dimuat dari Google Fonts, jadi butuh internet. Tanpa internet, ikon tampil sebagai huruf.
  Untuk demo, pastikan koneksi tersedia atau siapkan hotspot.
- Fitur "Tahan pesanan" belum tersedia.
- Bundling memakai baris pertama dari tiap menu pemicu; dua baris menu yang sama dengan varian berbeda tidak digabung dalam satu paket.
- Satu baris pesanan hanya mendapat satu promo (prioritas tertinggi); promo minimal belanja dan potongan per transaksi berlaku di tingkat keranjang.
- Angka final selalu dihitung server saat pesanan disimpan; hitungan di layar adalah pratinjau dengan rumus yang sama.

## Struktur

```
index.html            Login
kasir.html            Kasir (modal varian, pembayaran, buka dan tutup shift ada di halaman ini)
struk.html            Struk digital
js/config.js          Konfigurasi Supabase (isi sendiri)
js/lib/               api, format, promo (mesin promo), cart (perhitungan total), ui
js/pages/             login.js, kasir.js, struk.js
js/vendor/supabase.js supabase-js (UMD)
css/app.css           Hasil build Tailwind
tests/                Tes logika
```
