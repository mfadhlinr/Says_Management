// public/js/login.js
import { supabase } from "./supabaseClient.js";
import { setCurrentUser } from "./auth.js";

// bcryptjs dari CDN -> tersedia di window.dcodeIO.bcrypt
const bcrypt = window.dcodeIO?.bcrypt;

const form = document.getElementById("login-form");
const nameInput = document.getElementById("login-name");
const passInput = document.getElementById("login-password");
const statusEl = document.getElementById("login-status");
const btnLogin = document.getElementById("btn-login");

// ambil redirect dari query string (kalau ada)
const params = new URLSearchParams(window.location.search);
const redirectPath = params.get("redirect") || "./dashboard.html";

if (!bcrypt) {
  console.error("bcryptjs tidak ditemukan. Pastikan script CDN sudah dimuat.");
  if (statusEl) {
    statusEl.textContent =
      "Konfigurasi error (bcrypt tidak termuat). Coba refresh atau cek script.";
  }
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const username = nameInput.value.trim();
  const password = passInput.value;

  if (!username || !password) {
    statusEl.textContent = "Username dan password wajib diisi.";
    return;
  }

  btnLogin.disabled = true;
  statusEl.textContent = "Memeriksa kredensial...";

  try {
    // 1) ambil user berdasar username saja
    const { data, error } = await supabase
      .from("users")
      .select("id, username, password_hash")
      .eq("username", username)
      .single();

    if (error || !data) {
      console.error("Login error / user not found:", error);
      statusEl.textContent = "Username atau password salah.";
      btnLogin.disabled = false;
      return;
    }

    if (!data.password_hash) {
      console.error("Password hash kosong di database.");
      statusEl.textContent =
        "Konfigurasi akun belum benar (password hash kosong).";
      btnLogin.disabled = false;
      return;
    }

    // 2) bandingkan password plain dengan hash bcrypt
    const ok = await bcrypt.compare(password, data.password_hash);

    if (!ok) {
      statusEl.textContent = "Username atau password salah.";
      btnLogin.disabled = false;
      return;
    }

    // 3) login sukses -> simpan ke localStorage
    setCurrentUser({ id: data.id, name: data.username });

    statusEl.textContent = "Berhasil login. Mengalihkan...";
    window.location.href = redirectPath;
  } catch (err) {
    console.error("Unexpected login error:", err);
    statusEl.textContent =
      "Terjadi kesalahan: " + (err.message || err.toString());
  } finally {
    btnLogin.disabled = false;
  }
});
