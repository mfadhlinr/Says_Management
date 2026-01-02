// public/js/auth.js

const STORAGE_KEY = "says_user";

/** Simpan user ke localStorage setelah login */
export function setCurrentUser(user) {
  if (!user) {
    localStorage.removeItem(STORAGE_KEY);
    return;
  }
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      id: user.id,
      username: user.username,   // ⬅️ pakai username
    })
  );
}

/** Ambil user dari localStorage */
export function getCurrentUser() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (err) {
    console.error("Failed to parse user from storage", err);
    return null;
  }
}

/** Hapus user (logout) */
export function clearCurrentUser() {
  localStorage.removeItem(STORAGE_KEY);
}

/**
 * Dipanggil di awal tiap halaman:
 * - kalau tidak ada user -> redirect ke login.html
 */
export function requireAuth() {
  const user = getCurrentUser();
  if (!user) {
    const redirect = encodeURIComponent(window.location.pathname);
    window.location.href = `./login.html?redirect=${redirect}`;
  }
}

/** Nampilin nama user di navbar */
export function attachUserToNavbar() {
  const user = getCurrentUser();
  const el = document.getElementById("nav-user-name");
  if (!el) return;
  if (!user) {
    el.textContent = "";
    return;
  }
  el.textContent = user.username || "";  // ⬅️ pakai username
}

export function setupLogoutButton() {
  const btn = document.getElementById("btn-logout");
  if (!btn) return;

  btn.addEventListener("click", () => {
    clearCurrentUser();
    window.location.href = "./login.html";
  });
}
