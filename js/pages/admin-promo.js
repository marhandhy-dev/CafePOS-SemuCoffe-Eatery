import { mulaiAdmin, tandaiStatis } from '../lib/admin.js';

// Halaman ini masih berupa tampilan contoh dari desain Stitch; hidrasi data menyusul.
mulaiAdmin().then((p) => { if (p) tandaiStatis(); });
