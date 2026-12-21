#!/usr/bin/env python3
"""Membangun halaman admin dari ekspor Stitch (HTML statis) mengikuti konvensi proyek:
font lokal (css/fonts.css), favicon, css/app.css, tanpa gambar eksternal, dan skrip modul per halaman.
Menandai elemen dinamis dengan id. Jalankan dari akar proyek:  python3 tools/build_admin.py
Butuh: pip install beautifulsoup4. Sumber: desain/stitch/*.html (ekspor Stitch yang sudah dibersihkan dari gambar base64).

PERHATIAN: semua halaman di bawah sudah dihubungkan ke database dan diedit tangan. Menjalankan skrip ini akan menimpa
perubahan itu, jadi secara bawaan semuanya DILEWATI. Pakai --paksa hanya bila Anda mengekspor ulang desain Stitch
dan siap menghubungkan ulang halamannya (commit ke git lebih dulu):
    python3 tools/build_admin.py --paksa                      # semua halaman
    python3 tools/build_admin.py --paksa admin-promo.html     # satu halaman
"""
import os, re, sys
from bs4 import BeautifulSoup
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'desain', 'stitch')
WARN = []

HEAD = '''<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <meta content="width=device-width, initial-scale=1.0" name="viewport" />
    <title>{title}</title>
    <link rel="icon" type="image/svg+xml" href="favicon.svg" />
    <link rel="stylesheet" href="css/fonts.css" />
    <style>
      .material-symbols-outlined { display: inline-block; width: 1em; height: 1em; line-height: 1 !important; box-sizing: content-box; overflow: hidden; white-space: nowrap; direction: ltr; vertical-align: middle; }
      [hidden] { display: none !important; }
    </style>
    <link href="css/app.css" rel="stylesheet" />
  </head>
'''

# stitch -> (file keluaran, judul, modul js)
PAGES = {
    'dasbor_admin_ritelpos':    ('admin-dasbor.html',    'Dasbor Admin — CafePOS',      'admin-dasbor'),
    'laporan_keuangan_cafepos': ('admin-laporan.html',   'Laporan — CafePOS',           'admin-laporan'),
    'analisis_menu_cafepos':    ('admin-analisis.html',  'Analisis Menu — CafePOS',     'admin-analisis'),
    'simulasi_bep_cafepos':     ('admin-simulator.html', 'Simulator What-if — CafePOS', 'admin-simulator'),
    'selisih_kas_cafepos':      ('admin-selisih.html',   'Selisih Kas — CafePOS',       'admin-selisih'),
    'menu_resep_cafepos':       ('admin-menu.html',      'Menu & Resep — CafePOS',      'admin-menu'),
    'bahan_stok_cafepos':       ('admin-bahan.html',     'Bahan & Stok — CafePOS',      'admin-bahan'),
    'promo_cafepos':            ('admin-promo.html',     'Promo — CafePOS',             'admin-promo'),
    'buat_promo_cafepos':       ('admin-promo-form.html','Buat Promo — CafePOS',        'admin-promo-form'),
    'riwayat_transaksi_cafepos':('admin-transaksi.html', 'Riwayat Transaksi — CafePOS', 'admin-transaksi'),
    'keuangan_cafepos':         ('admin-keuangan.html',  'Beban & Modal — CafePOS',     'admin-keuangan'),
    'pengaturan_cafepos':       ('admin-pengaturan.html','Pengaturan — CafePOS',        'admin-pengaturan'),
}
NAV = {'#dasbor': 'admin-dasbor.html', '#kasir': 'kasir.html', '#produk': 'admin-menu.html', '#stok': 'admin-bahan.html',
       '#promo': 'admin-promo.html', '#transaksi': 'admin-transaksi.html', '#keuangan': 'admin-keuangan.html',
       '#laporan': 'admin-laporan.html', '#pengaturan': 'admin-pengaturan.html',
       '#menu': 'admin-menu.html', '#bahan': 'admin-bahan.html'}
SUBNAV = {'Laporan Keuangan': 'admin-laporan.html', 'Analisis Menu': 'admin-analisis.html', 'Simulasi BEP': 'admin-simulator.html',
          'Simulator': 'admin-simulator.html', 'Beban & Modal': 'admin-keuangan.html', 'Selisih Kas': 'admin-selisih.html', 'Ringkasan & Beban': 'admin-keuangan.html'}

def txt(el): return ' '.join(el.get_text().split())

def build(name, out, title, js):
    soup = BeautifulSoup(open(f'{SRC}/{name}.html', encoding='utf-8').read(), 'html.parser')
    body = soup.body
    for s in body.find_all('script'): s.decompose()
    for s in body.find_all(id=re.compile('^PING_')): s.decompose()
    for c in soup.find_all(string=lambda t: t.__class__.__name__ == 'Comment'): c.extract()
    for img in body.find_all('img'):
        if img.get('src', '').startswith(('http', 'IMG_B64')) or not img.get('src'): img.attrs.pop('src', None); img['loading'] = 'lazy'
    # navigasi samping
    aside = body.find('aside')
    for a in aside.find_all('a', href=True):
        if a['href'] in NAV: a['href'] = NAV[a['href']]
        else: WARN.append(f'{out}: tautan nav tidak dikenal {a["href"]}')
    box = aside.find('img').parent.parent                      # blok pengguna di bawah navigasi
    aside.find('img')['id'] = 'nav-avatar'
    spans = box.find_all('span')
    spans[0]['id'] = 'nav-nama'; spans[1]['id'] = 'nav-peran'
    keluar = aside.find(string=re.compile(r'^\s*Keluar\s*$')).find_parent('button'); keluar['id'] = 'nav-keluar'
    # sub-navigasi dan tautan lain di main
    for a in body.find('main').find_all('a', href=True):
        t = txt(a)
        if a['href'].startswith('#'):
            if t in SUBNAV: a['href'] = SUBNAV[t]
            else: WARN.append(f'{out}: tautan "{t}" ({a["href"]}) belum dipetakan')
    # judul, tanggal, jam (opsional di setiap halaman)
    h1 = body.find('main').find('h1'); h1['id'] = 'adm-judul'
    for pat, idv in ((r'^\s*(Senin|Selasa|Rabu|Kamis|Jumat|Sabtu|Minggu), \d+ \w+ \d{4}', 'adm-tanggal'),):
        e = body.find('main').find(string=re.compile(pat))
        if e: e.parent['id'] = idv
    body['class'] = body.get('class', [])
    for t in body.find_all(attrs={'data-stitch-vh': True}): pass
    html = HEAD.replace('{title}', title) + str(body)
    html = html.replace('IMG_B64', '')
    html = html.replace('</body>', f'    <script src="js/config.js"></script>\n    <script src="js/vendor/supabase.js"></script>\n    <script src="js/pages/{js}.js" type="module"></script>\n  </body>')
    if not html.rstrip().endswith('</html>'): html += '\n</html>\n'
    open(os.path.join(ROOT, out), 'w', encoding='utf-8').write(html)
    print('ditulis', out, len(html))

if __name__ == '__main__':
    args = sys.argv[1:]
    paksa = '--paksa' in args
    only = {a for a in args if a != '--paksa'}
    terhubung = {out for out, _, _ in PAGES.values()}  # semua halaman admin sudah terhubung ke database
    for name, (out, title, js) in PAGES.items():
        if only and out not in only: continue
        if out in terhubung and not paksa:
            print('dilewati (sudah terhubung ke database, pakai --paksa untuk menimpa):', out); continue
        build(name, out, title, js)
    if WARN: print('\nPERINGATAN:\n' + '\n'.join(sorted(set(WARN))))
