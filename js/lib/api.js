// Koneksi Supabase dan fungsi autentikasi bersama
const cfg = window.CAFEPOS_CONFIG || {};
if (!window.supabase) throw new Error("supabase.js belum termuat");
export const sb = window.supabase.createClient(
  cfg.SUPABASE_URL,
  cfg.SUPABASE_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  },
);

export async function ambilProfil() {
  const {
    data: { session },
  } = await sb.auth.getSession();
  if (!session) return null;
  const { data, error } = await sb
    .from("profiles")
    .select("id,nama,role,aktif")
    .eq("id", session.user.id)
    .maybeSingle();
  if (error || !data || !data.aktif) return null;
  return data;
}

/** Pastikan sudah login dan berperan sesuai; jika tidak, kembali ke halaman login. */
export async function wajibLogin(peran = ["kasir", "admin"]) {
  const profil = await ambilProfil();
  if (!profil || !peran.includes(profil.role)) {
    await sb.auth.signOut();
    location.replace("index.html");
    return null;
  }
  return profil;
}

export async function keluar() {
  await sb.auth.signOut();
  location.replace("index.html");
}

export const pesanError = (e) =>
  (e && (e.message || e.details)) || "Terjadi kesalahan. Coba lagi.";

const DOMAIN = "gmail.com"; // harus sama dengan domain email akun di Supabase
/** Username -> email akun (dipakai saat masuk dan saat menambah kasir). */
export const keEmail = (v) => {
  v = v.trim().toLowerCase();
  return v.includes("@") ? v : `${v.replace(/\s+/g, ".")}@${DOMAIN}`; // akun lama berformat email tetap bisa masuk
};
