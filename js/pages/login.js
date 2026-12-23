import { sb, ambilProfil } from "../lib/api.js";
import { tanggalWib } from "../lib/format.js";

const HALAMAN_AWAL = { kasir: "kasir.html", admin: "admin-dasbor.html" };
const $ = (s) => document.querySelector(s);

const err = $("#form-error"),
  errText = $("#form-error-text");
err.hidden = true;
const tgl = $("#login-date");
if (tgl) tgl.textContent = tanggalWib();

$("#toggle-password").addEventListener("click", () => {
  const inp = $("#password-input");
  const lihat = inp.type === "password";
  inp.type = lihat ? "text" : "password";
  $("#toggle-password-icon").textContent = lihat
    ? "visibility_off"
    : "visibility";
});

function tampilError(msg) {
  errText.textContent = msg;
  err.hidden = false;
}

(async () => {
  const sudah = await ambilProfil();
  if (sudah) location.replace(HALAMAN_AWAL[sudah.role] || "kasir.html");
})();

$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  err.hidden = true;
  const btn = e.submitter || $("#login-form [type=submit]");
  btn.disabled = true;
  try {
    // Login memakai nama; nama diubah menjadi email akun lewat fungsi database. Mengetik email langsung tetap bisa.
    const masuk = $("#email-input").value.trim();
    let email = masuk;
    if (masuk && !masuk.includes("@")) {
      const { data } = await sb.rpc("email_untuk_login", { p_nama: masuk });
      email = data;
    }
    if (!email) {
      tampilError("Nama atau kata sandi salah");
      return;
    }
    const { error } = await sb.auth.signInWithPassword({
      email,
      password: $("#password-input").value,
    });
    if (error) {
      tampilError("Nama atau kata sandi salah");
      return;
    }
    const profil = await ambilProfil();
    if (!profil) {
      await sb.auth.signOut();
      tampilError(
        "Akun tidak aktif atau belum memiliki profil. Hubungi admin.",
      );
      return;
    }
    location.replace(HALAMAN_AWAL[profil.role] || "kasir.html");
  } catch (x) {
    tampilError("Tidak dapat terhubung ke server. Periksa koneksi internet.");
  } finally {
    btn.disabled = false;
  }
});
