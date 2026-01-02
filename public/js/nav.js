// public/js/nav.js

function detectCurrentNavKey() {
    const path = window.location.pathname;
  
    if (path.includes("invoice-list") || path.includes("invoice-detail")) {
      return "list";
    }
    if (path.includes("invoice-print")) {
      return "list"; // print view tetap highlight "Daftar Invoice"
    }
    if (path.includes("invoice-new")) {
      return "create";
    }        
    if (path.includes("expenses")) {
      return "expenses";
    }
    // default ke dashboard
    return "dashboard";
  }
  
  document.addEventListener("DOMContentLoaded", () => {
    const currentKey = detectCurrentNavKey();
  
    document.querySelectorAll(".app-nav-link").forEach((link) => {
      if (link.dataset.nav === currentKey) {
        link.classList.add("is-active");
        link.setAttribute("aria-current", "page");
      }
    });
  });
  