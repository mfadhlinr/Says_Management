// public/js/toast.js

(function () {
  let hideTimer = null;

  function showToast(message, type = "success", duration = 3000) {
    const toast = document.getElementById("app-toast");
    if (!toast) return;

    // reset class
    toast.className = "app-toast";

    // set type
    if (type === "error") toast.classList.add("app-toast--error");
    else if (type === "info") toast.classList.add("app-toast--info");
    else toast.classList.add("app-toast--success");

    toast.textContent = message;

    // tampilkan
    toast.classList.add("app-toast--show");

    // auto hide
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      toast.classList.remove("app-toast--show");
    }, duration);
  }

  // bikin global
  window.showToast = showToast;
})();
