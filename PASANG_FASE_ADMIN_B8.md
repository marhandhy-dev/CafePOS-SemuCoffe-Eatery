# Perbaikan navigasi, halaman Member, dan biaya kemasan

LANGKAH WAJIB di SQL Editor Supabase (sekali, aman diulang), berurutan:
1. database/migrasi_biaya_kemasan.sql
2. database/migrasi_member.sql
(migrasi_foto_menu.sql dari paket sebelumnya tetap perlu dijalankan bila belum.)
Instalasi baru: cukup database/CafePOS_schema.sql.

Timpa ke folder proyek (struktur folder sama) lalu muat ulang:
- semua admin-*.html (menu Member + perbaikan tautan), kasir.html, struk.html
- admin-member.html dan js/pages/admin-member.js (baru)
- js/pages/: kasir.js, struk.js, admin-transaksi.js, admin-pengaturan.js
- js/lib/cart.js
- css/app.css, README.md, tests/logic.test.mjs
- database/: CafePOS_schema.sql, migrasi_biaya_kemasan.sql, migrasi_member.sql
