# CafePOS - Aplikasi Kasir (frontend)

Frontend kasir untuk CafePOS: HTML + JavaScript murni (tanpa framework, tanpa build di sisi pengguna), Tailwind CSS hasil build,
dan Supabase sebagai database dan autentikasi. Tampilan berasal dari desain Stitch.

## Status modul

| Modul                                                                                                                       | Status  |
| --------------------------------------------------------------------------------------------------------------------------- | ------- |
| Login (kasir dan admin)                                                                                                     | Selesai |
| Buka shift, tutup shift (selisih kas tidak terlihat kasir)                                                                  | Selesai |
| Kasir: menu per kategori, pencarian, lencana promo, stok bahan                                                              | Selesai |
| Pilihan varian (ukuran, level gula, tambahan, catatan) dari database                                                        | Selesai |
| Keranjang, mesin promo otomatis, pajak, pembulatan, member                                                                  | Selesai |
| Pembayaran (tunai, kartu, QRIS, e-wallet) dan struk digital                                                                 | Selesai |
| Admin: dasbor, laporan, analisis menu, simulator, selisih kas                                                               | Selesai |
| Admin: menu dan resep, bahan dan stok (bahan masuk, opname, kartu stok)                                                     | Selesai |
| Admin: beban dan modal (per bulan), riwayat transaksi dan void                                                              | Selesai |
| Admin: promo (enam jenis, simulasi), pengaturan, akun kasir                                                                 | Selesai |
| Admin: halaman Member (daftar, cari, tambah, ubah, ringkasan belanja) dan tombol Member Baru di layar kasir                 | Selesai |
| Biaya kemasan per transaksi (nominal dan tipe order diatur di Pengaturan), tampil di keranjang, struk, dan detail transaksi | Selesai |

Akun dengan peran admin masuk ke dasbor; akun kasir masuk ke layar kasir (kasir yang membuka halaman admin dialihkan ke layar kasir).
Kasir baru ditambahkan dari halaman Pengaturan (tombol + Tambah Kasir); peran dan status aktifnya juga diatur di sana.
Untuk database yang sudah berjalan, jalankan dulu `database/migrasi_tambah_kasir.sql` di SQL Editor Supabase.
Matikan "Allow new users to sign up" di Authentication supaya orang luar tidak bisa mendaftar sendiri.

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

Foto diunggah dari halaman Menu & Resep (Tambah atau Ubah Menu, kolom Foto menu). Aplikasi mengubah gambar apa pun (JPG, PNG, WebP) menjadi WebP,
memperkecilnya hingga sisi terpanjang 800 piksel, lalu menyimpannya di Supabase Storage (bucket `menu-foto`); alamatnya disimpan di kolom `foto_url`.
Jika kosong, kartu menu menampilkan ikon cangkir.

Sekali saja, jalankan `database/migrasi_foto_menu.sql` di SQL Editor Supabase untuk membuat bucket dan aturan aksesnya
(publik untuk dibaca, hanya admin yang boleh mengunggah dan menghapus; server hanya menerima WebP sampai 2 MB).

## Migrasi database (untuk database yang sudah berjalan)

Instalasi baru cukup menjalankan `database/CafePOS_schema.sql` (sudah memuat semuanya). Untuk database yang sudah berjalan, jalankan di SQL Editor Supabase,
sekali saja dan aman diulang: `migrasi_biaya_kemasan.sql` (kolom `sales.biaya_kemasan`, dua pengaturan baru, `create_sale` yang baru),
`migrasi_member.sql` (`tambah_member`, `member_ringkasan`), dan `migrasi_foto_menu.sql` (bucket foto).

## Biaya kemasan

Di Pengaturan, kartu Biaya Kemasan: nominal tetap per transaksi (0 = tidak ada) dan tipe order yang dikenai (bawaan: Take away; bisa diganti ke Dine-in atau keduanya).
Biaya ditambahkan setelah diskon (promo tidak memotongnya), ikut kena pajak, dan masuk ke subtotal serta penjualan neto, jadi laporan otomatis memuatnya.
Transaksi lama tidak berubah.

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

- Halaman admin sudah diedit tangan setelah dibangun dari desain Stitch. `tools/build_admin.py` melewati semuanya kecuali dengan `--paksa`
  (lihat komentar di awal skrip); jangan menjalankannya dengan `--paksa` tanpa commit ke git lebih dulu.
- Saldo kas awal di Pengaturan dipakai sebagai saldo awal laporan arus kas, bukan modal laci per shift.
- Grup varian dan pilihannya (tabel `modifier_groups`, `modifier_options`) belum punya halaman admin; atur lewat Table Editor Supabase.
