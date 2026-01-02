import { requireAuth, attachUserToNavbar, setupLogoutButton } from "./auth.js";
requireAuth();
attachUserToNavbar();
setupLogoutButton();
// public/js/invoiceDetail.js
import { supabase } from "./supabaseClient.js";

/* ========= HELPERS ========= */

const fmtRupiah = (n) => {
  const num = Number(n) || 0;
  return "Rp " + num.toLocaleString("id-ID");
};

const fmtNumberId = (n) => {
  const num = Number(n) || 0;
  return num.toLocaleString("id-ID");
};

const parseNumber = (str) => {
  if (str == null) return 0;
  const cleaned = String(str).replace(/[^\d]/g, "");
  if (!cleaned) return 0;
  return Number(cleaned) || 0;
};

const formatDate = (iso) => {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const getParam = (name) =>
  new URLSearchParams(window.location.search).get(name);

/* ========= STATE ========= */

let currentInvoiceId = null;
let currentInvoice = null;
let currentPayments = [];

/* ========= DOM REFS ========= */

// header
const numberEl = document.getElementById("inv-number");
const metaEl = document.getElementById("inv-meta");
const statusPillContainer = document.getElementById("inv-status-pill");

// client info
const clientNameEl = document.getElementById("inv-client-name");
const clientPhoneEl = document.getElementById("inv-client-phone");
const divisionEl = document.getElementById("inv-division");
const dateEl = document.getElementById("inv-date");
const receiverEl = document.getElementById("inv-receiver");

// items
const itemsTbody = document.getElementById("items-tbody");
const itemsLoadingEl = document.getElementById("items-loading");
const itemsEmptyEl = document.getElementById("items-empty");

// summary
const subtotalEl = document.getElementById("inv-subtotal");
const taxEl = document.getElementById("inv-tax");
const dpEl = document.getElementById("inv-dp");
const remainingEl = document.getElementById("inv-remaining");
const totalEl = document.getElementById("inv-total");

// share / actions
const shareStatusEl = document.getElementById("share-status");
const btnCopyLink = document.getElementById("btn-copy-link");
const btnShareWa = document.getElementById("btn-share-wa");
const btnDeleteInvoice = document.getElementById("btn-delete-invoice");
const btnOpenPdfView = document.getElementById("btn-open-pdf-view");

// modal konfirmasi hapus invoice
const deleteModal = document.getElementById("delete-modal");
const deleteConfirmBtn = document.getElementById("delete-confirm");
const deleteCancelBtn = document.getElementById("delete-cancel");

// payments section
const paymentsTbody = document.getElementById("payments-tbody");
const paymentsEmptyEl = document.getElementById("payments-empty");
const payPaidEl = document.getElementById("pay-paid");
const payRemainingEl = document.getElementById("pay-remaining");

const payAmountInput = document.getElementById("pay-amount");
const payMethodInput = document.getElementById("pay-method");
const payDateInput = document.getElementById("pay-date");
const payNoteInput = document.getElementById("pay-note");
const payFormStatusEl = document.getElementById("pay-form-status");
const btnAddPayment = document.getElementById("btn-add-payment");

// status & DP controls
const statusSelect = document.getElementById("status-select");
const btnSaveStatus = document.getElementById("btn-save-status");
const dpControl = document.getElementById("dp-control");
const dpModeSelect = document.getElementById("dp-mode");
const dpInput = document.getElementById("dp-input");
const dpHelper = document.getElementById("dp-helper");


function openDeleteModal() {
  if (!deleteModal) return;
  deleteModal.classList.remove("hidden");
}

function closeDeleteModal() {
  if (!deleteModal) return;
  deleteModal.classList.add("hidden");
}


/* ========= STATUS & DP ========= */

function statusClass(status) {
  if (!status) return "";
  // di DB kita sudah pakai UNPAID / DP / PAID
  // mapping lama hanya dipakai di renderInvoice
  return status;
}

function renderStatusPill(status) {
  if (!status) {
    statusPillContainer.innerHTML = "";
    return;
  }
  const span = document.createElement("span");
  span.className = `status-pill-large status-${statusClass(status)}`;
  span.textContent =
    status === "UNPAID"
      ? "Unpaid"
      : status === "DP"
      ? "DP"
      : status === "PAID"
      ? "Full Payment / Lunas"
      : status;
  statusPillContainer.innerHTML = "";
  statusPillContainer.appendChild(span);
}

function recomputeRemainingDisplay(dpOverride) {
  if (!currentInvoice) return;
  const total = currentInvoice.total || 0;
  const dp =
    typeof dpOverride === "number" ? dpOverride : currentInvoice.dp_amount || 0;
  let remaining = total - dp;
  if (remaining < 0) remaining = 0;
  if (dpEl) dpEl.textContent = fmtRupiah(dp);
  if (remainingEl) remainingEl.textContent = fmtRupiah(remaining);
}

function updateDpVisibility() {
  if (!statusSelect || !dpControl) return;
  const status = statusSelect.value;

  if (status === "DP") {
    dpControl.style.display = "block";
  } else {
    dpControl.style.display = "none";
  }

  if (currentInvoice) {
    const total = currentInvoice.total || 0;
    let dp = currentInvoice.dp_amount || 0;
    let remaining = total - dp;

    if (status === "PAID") {
      dp = total;
      remaining = 0;
    } else if (status === "UNPAID") {
      dp = 0;
      remaining = total;
    }

    if (dpEl) dpEl.textContent = fmtRupiah(dp);
    if (remainingEl) remainingEl.textContent = fmtRupiah(remaining);
  }
}

function updateDpHelper() {
  if (!currentInvoice) {
    dpHelper.textContent = "";
    return;
  }
  const mode = dpModeSelect.value;
  const rawStr = dpInput.value;
  const total = currentInvoice.total || 0;

  if (!rawStr) {
    dpHelper.textContent = "";
    return;
  }

  if (mode === "amount") {
    const amount = parseNumber(rawStr);
    dpInput.value = amount > 0 ? fmtNumberId(amount) : "";
    dpHelper.textContent = "";
    recomputeRemainingDisplay(amount);
  } else {
    const percent = Number(rawStr) || 0;
    const amount = total * (percent / 100);
    dpHelper.textContent = `DP ≈ ${fmtRupiah(amount)} (dari ${fmtRupiah(
      total
    )})`;
    recomputeRemainingDisplay(amount);
  }
}

/* ========= RENDER INVOICE & ITEMS ========= */

function renderInvoice(invoice) {
  currentInvoice = invoice;

  numberEl.textContent = invoice.invoice_number || "-";

  const divLabel = invoice.division === "SP" ? "Says Production" : "Says Tech";
  const dateStr = formatDate(invoice.created_at);

  metaEl.textContent = `${divLabel} · ${invoice.client_name || "-"} · ${dateStr}`;

  clientNameEl.textContent = invoice.client_name || "-";
  clientPhoneEl.textContent = invoice.client_phone || "-";
  divisionEl.textContent = divLabel;
  dateEl.textContent = dateStr;
  receiverEl.textContent = invoice.receiver_name || "-";

  subtotalEl.textContent = fmtRupiah(invoice.subtotal);
  taxEl.textContent = fmtRupiah(invoice.tax);
  dpEl.textContent = fmtRupiah(invoice.dp_amount || 0);
  totalEl.textContent = fmtRupiah(invoice.total);

  let remaining = (invoice.total || 0) - (invoice.dp_amount || 0);
  if (remaining < 0) remaining = 0;
  if (remainingEl) remainingEl.textContent = fmtRupiah(remaining);

  // mapping status lama -> baru untuk tampilan
  let currentStatus = invoice.status;
  if (currentStatus === "Invoice Gantung" || currentStatus === "Pending") {
    currentStatus = "UNPAID";
  }
  if (currentStatus === "Lunas" || currentStatus === "Full Payment") {
    currentStatus = "PAID";
  }
  if (!["UNPAID", "DP", "PAID"].includes(currentStatus)) {
    currentStatus = "UNPAID";
  }

  if (statusSelect) {
    statusSelect.value = currentStatus;
  }

  renderStatusPill(currentStatus);

  // DP control default
  if (currentStatus === "DP" && dpControl) {
    dpControl.style.display = "block";
    dpModeSelect.value = "amount";
    if (invoice.dp_amount) {
      dpInput.value = fmtNumberId(invoice.dp_amount);
    } else {
      dpInput.value = "";
    }
  } else if (dpControl) {
    dpControl.style.display = "none";
    dpInput.value = "";
    dpHelper.textContent = "";
  }

  updateDpVisibility();
}

function renderItems(items) {
  itemsTbody.innerHTML = "";

  if (!items.length) {
    itemsEmptyEl.style.display = "block";
    return;
  }
  itemsEmptyEl.style.display = "none";

  items.forEach((item) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${item.item_name}</td>
      <td style="text-align:right;">${item.quantity}</td>
      <td style="text-align:right;">${fmtRupiah(item.price)}</td>
      <td style="text-align:right;">${fmtRupiah(item.total)}</td>
    `;
    itemsTbody.appendChild(tr);
  });
}

/* ========= PAYMENTS (RIWAYAT PEMBAYARAN) ========= */

/**
 * Hitung total dibayar = dp_amount + total payments.
 * Dipakai untuk auto-update status.
 */
function getTotalPaidFromData() {
  const dpBase = currentInvoice ? Number(currentInvoice.dp_amount) || 0 : 0;
  const paymentsSum = (currentPayments || []).reduce(
    (sum, p) => sum + (Number(p.amount) || 0),
    0
  );
  return dpBase + paymentsSum;
}

/**
 * Auto-update status invoice berdasarkan total dibayar vs total invoice.
 */
async function recalcInvoiceStatusFromPayments() {
  if (!currentInvoice || !currentInvoiceId) return;

  const total = Number(currentInvoice.total) || 0;
  let totalPaid = getTotalPaidFromData();
  if (totalPaid < 0) totalPaid = 0;

  let newStatus = "UNPAID";
  if (totalPaid <= 0) {
    newStatus = "UNPAID";
  } else if (totalPaid < total) {
    newStatus = "DP";
  } else {
    newStatus = "PAID";
  }

  const currentNorm = statusClass(currentInvoice.status);
  if (newStatus === currentNorm) {
    // tetap render ulang pill + dropdown biar sinkron
    renderStatusPill(newStatus);
    if (statusSelect) statusSelect.value = newStatus;
    return;
  }

  try {
    shareStatusEl.textContent = "Menyinkronkan status dari pembayaran...";
    const { data, error } = await supabase
      .from("invoices")
      .update({ status: newStatus })
      .eq("id", currentInvoiceId)
      .select("*")
      .single();
    if (error) throw error;

    currentInvoice = data;
    renderInvoice(currentInvoice);

    shareStatusEl.textContent = "Status otomatis diperbarui dari pembayaran.";
    if (window.showToast) {
      showToast("Status auto-update dari riwayat pembayaran ✅", "success");
    }
  } catch (err) {
    console.error("Gagal sync status dari payments:", err);
    if (window.showToast) {
      showToast(
        "Gagal auto-update status: " + (err.message || err.toString()),
        "error"
      );
    }
  }
}

function renderPayments(list) {
  if (!paymentsTbody) return;

  const payments = list || [];
  paymentsTbody.innerHTML = "";

  if (!payments.length) {
    if (paymentsEmptyEl) paymentsEmptyEl.style.display = "block";
  } else if (paymentsEmptyEl) {
    paymentsEmptyEl.style.display = "none";
  }

  // Mulai dari DP awal sebagai pembayaran yang sudah diterima
  const baseDp = currentInvoice ? Number(currentInvoice.dp_amount) || 0 : 0;
  let totalPaid = baseDp;

  payments.forEach((p) => {
    const amount = Number(p.amount) || 0;
    totalPaid += amount;

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${formatDate(p.date)}</td>
      <td style="text-align:right;">${fmtRupiah(amount)}</td>
      <td>${p.method || "-"}</td>
      <td>${p.note || "-"}</td>
      <td>
        <button type="button" class="link-button pay-delete">Hapus</button>
      </td>
    `;

    const deleteBtn = tr.querySelector(".pay-delete");
    deleteBtn.addEventListener("click", async () => {
      const ok = confirm(
        "Hapus pembayaran sebesar " + fmtRupiah(amount) + "?"
      );
      if (!ok) return;

      try {
        if (payFormStatusEl) {
          payFormStatusEl.textContent = "Menghapus pembayaran...";
        }
        const { error } = await supabase
          .from("payments")
          .delete()
          .eq("id", p.id);
        if (error) throw error;

        currentPayments = currentPayments.filter((x) => x.id !== p.id);
        if (payFormStatusEl) {
          payFormStatusEl.textContent = "Pembayaran dihapus.";
        }
        if (window.showToast) {
          showToast("Pembayaran dihapus 🗑️", "success");
        }
        renderPayments(currentPayments);
        // auto-update status setelah penghapusan
        recalcInvoiceStatusFromPayments();
      } catch (err) {
        console.error("Gagal hapus pembayaran:", err);
        if (payFormStatusEl) {
          payFormStatusEl.textContent =
            "Gagal hapus: " + (err.message || err.toString());
        }
        if (window.showToast) {
          showToast(
            "Gagal menghapus pembayaran: " + (err.message || err.toString()),
            "error"
          );
        }
      }
    });

    paymentsTbody.appendChild(tr);
  });

  const total = currentInvoice ? Number(currentInvoice.total) || 0 : 0;
  const remaining = Math.max(total - totalPaid, 0);

  if (payPaidEl) payPaidEl.textContent = fmtRupiah(totalPaid);
  if (payRemainingEl) payRemainingEl.textContent = fmtRupiah(remaining);
}

/* ========= LOAD DETAIL (INVOICE + ITEMS + PAYMENTS) ========= */

async function loadInvoiceDetail() {
  const id = getParam("id");
  if (!id) {
    shareStatusEl.textContent = "ID invoice tidak ditemukan di URL.";
    return;
  }

  try {
    itemsLoadingEl.style.display = "block";
    shareStatusEl.textContent = "";

    // invoice utama
    const { data: invoice, error: invErr } = await supabase
      .from("invoices")
      .select("*")
      .eq("id", id)
      .single();

    if (invErr || !invoice) {
      console.error(invErr);
      shareStatusEl.textContent = "Invoice tidak ditemukan.";
      itemsLoadingEl.style.display = "none";
      if (window.showToast) {
        showToast("Invoice tidak ditemukan", "error");
      }
      return;
    }

    currentInvoiceId = invoice.id;
    currentInvoice = invoice;

    // item invoice
    const { data: items, error: itemsErr } = await supabase
      .from("invoice_items")
      .select("*")
      .eq("invoice_id", invoice.id)
      .order("id", { ascending: true });

    if (itemsErr) throw itemsErr;

    // payments
    let payments = [];
    try {
      const { data: payData, error: payErr } = await supabase
        .from("payments")
        .select("*")
        .eq("invoice_id", invoice.id)
        .order("date", { ascending: true });
      if (payErr) {
        console.error("Error load payments:", payErr);
      } else {
        payments = payData || [];
      }
    } catch (err) {
      console.error("Error load payments outer:", err);
    }

    currentPayments = payments;

    renderInvoice(currentInvoice);
    renderItems(items || []);
    renderPayments(currentPayments);

    // optional: auto-sync status sekali saat load (kalau mau)
    // await recalcInvoiceStatusFromPayments();
  } catch (err) {
    console.error("Error load detail:", err);
    shareStatusEl.textContent =
      "Gagal memuat detail: " + (err.message || err.toString());
    if (window.showToast) {
      showToast(
        "Gagal memuat detail invoice: " + (err.message || err.toString()),
        "error"
      );
    }
  } finally {
    itemsLoadingEl.style.display = "none";
  }
}

/* ========= SHARE HANDLERS ========= */

if (btnCopyLink) {
  btnCopyLink.addEventListener("click", async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      shareStatusEl.textContent = "Link invoice sudah disalin.";
      if (window.showToast) {
        showToast("Link invoice disalin ke clipboard 🔗", "info");
      }
    } catch (err) {
      console.error(err);
      shareStatusEl.textContent = "Gagal menyalin link.";
      if (window.showToast) {
        showToast("Gagal menyalin link invoice", "error");
      }
    }
  });
}

if (btnShareWa) {
  btnShareWa.addEventListener("click", () => {
    const url = window.location.href;
    const text = `Halo, berikut invoice Anda: ${url}`;
    const waLink = `https://wa.me/?text=${encodeURIComponent(text)}`;
    if (window.showToast) {
      showToast("Membuka WhatsApp...", "info");
    }
    window.open(waLink, "_blank");
  });
}

async function doDeleteInvoice() {
    if (!currentInvoiceId) {
      shareStatusEl.textContent = "ID invoice tidak valid.";
      if (window.showToast) {
        showToast("ID invoice tidak valid", "error");
      }
      return;
    }
  
    shareStatusEl.textContent = "Menghapus invoice...";
  
    try {
      const { error } = await supabase
        .from("invoices")
        .delete()
        .eq("id", currentInvoiceId);
  
      if (error) throw error;
  
      shareStatusEl.textContent = "Invoice berhasil dihapus.";
      if (window.showToast) {
        showToast("Invoice berhasil dihapus 🗑️", "success");
      }
  
      closeDeleteModal();
  
      setTimeout(() => {
        window.location.href = "./invoice-list.html";
      }, 800);
    } catch (err) {
      console.error("Gagal menghapus invoice:", err);
      shareStatusEl.textContent =
        "Gagal menghapus invoice: " + (err.message || err.toString());
      if (window.showToast) {
        showToast(
          "Gagal menghapus invoice: " + (err.message || err.toString()),
          "error"
        );
      }
    }
  }
  
  if (btnDeleteInvoice) {
    btnDeleteInvoice.addEventListener("click", () => {
      if (!currentInvoiceId) {
        shareStatusEl.textContent = "ID invoice tidak valid.";
        if (window.showToast) {
          showToast("ID invoice tidak valid", "error");
        }
        return;
      }
      openDeleteModal();
    });
  }
  
  if (deleteCancelBtn) {
    deleteCancelBtn.addEventListener("click", () => {
      closeDeleteModal();
    });
  }
  
  if (deleteConfirmBtn) {
    deleteConfirmBtn.addEventListener("click", () => {
      doDeleteInvoice();
    });
  }
  

if (btnOpenPdfView) {
  btnOpenPdfView.addEventListener("click", () => {
    if (!currentInvoiceId) return;
    window.open(
      `./invoice-print.html?id=${encodeURIComponent(currentInvoiceId)}`,
      "_blank"
    );
  });
}

/* ========= STATUS & DP EVENTS ========= */

if (statusSelect) {
  statusSelect.addEventListener("change", () => {
    updateDpVisibility();
    updateDpHelper();
  });
}

if (dpModeSelect) {
  dpModeSelect.addEventListener("change", () => {
    dpHelper.textContent = "";
    updateDpHelper();
  });
}

if (dpInput) {
  dpInput.addEventListener("input", () => {
    updateDpHelper();
  });
}

if (btnSaveStatus) {
  btnSaveStatus.addEventListener("click", async () => {
    if (!currentInvoiceId || !currentInvoice) {
      shareStatusEl.textContent = "ID invoice tidak valid.";
      if (window.showToast) {
        showToast("ID invoice tidak valid", "error");
      }
      return;
    }

    const newStatus = statusSelect.value;
    const updateFields = { status: newStatus };
    const total = currentInvoice.total || 0;
    let dpToSave = currentInvoice.dp_amount || 0;

    if (newStatus === "UNPAID") {
      dpToSave = 0;
      updateFields.dp_amount = 0;
    } else if (newStatus === "PAID") {
      dpToSave = total;
      updateFields.dp_amount = dpToSave;
    } else if (newStatus === "DP") {
      const mode = dpModeSelect.value;
      const rawStr = dpInput.value;

      if (!rawStr) {
        if (window.showToast) {
          showToast("Isi nilai DP terlebih dahulu.", "error");
        }
        return;
      }

      if (mode === "amount") {
        const raw = parseNumber(rawStr);
        if (!raw || raw <= 0) {
          if (window.showToast) {
            showToast("Nilai DP nominal tidak valid.", "error");
          }
          return;
        }
        dpToSave = raw;
      } else {
        const percent = Number(rawStr) || 0;
        if (!percent || percent <= 0) {
          if (window.showToast) {
            showToast("Persentase DP tidak valid.", "error");
          }
          return;
        }
        dpToSave = total * (percent / 100);
      }

      if (dpToSave > total) dpToSave = total;
      updateFields.dp_amount = dpToSave;
    }

    shareStatusEl.textContent = "Menyimpan status...";

    try {
      const { data, error } = await supabase
        .from("invoices")
        .update(updateFields)
        .eq("id", currentInvoiceId)
        .select("*")
        .single();

      if (error) throw error;

      currentInvoice = data;
      renderInvoice(currentInvoice);
      shareStatusEl.textContent = "Status berhasil diperbarui.";
      if (window.showToast) {
        showToast("Status pembayaran diperbarui ✅", "success");
      }
    } catch (err) {
      console.error("Gagal update status:", err);
      shareStatusEl.textContent =
        "Gagal update status: " + (err.message || err.toString());
      if (window.showToast) {
        showToast(
          "Gagal update status: " + (err.message || err.toString()),
          "error"
        );
      }
    }
  });
}

/* ========= PAYMENT FORM EVENTS ========= */

// format nominal saat ketik
if (payAmountInput) {
  payAmountInput.addEventListener("input", () => {
    const raw = payAmountInput.value;
    const num = parseNumber(raw);
    payAmountInput.value = num ? fmtNumberId(num) : "";
  });
}

// default tanggal = hari ini
if (payDateInput && !payDateInput.value) {
  payDateInput.value = new Date().toISOString().slice(0, 10);
}

// submit pembayaran baru
if (btnAddPayment) {
  btnAddPayment.addEventListener("click", async () => {
    if (!currentInvoiceId) {
      if (payFormStatusEl)
        payFormStatusEl.textContent = "Invoice belum siap.";
      return;
    }

    const amountNum = parseNumber(payAmountInput.value);
    if (!amountNum || amountNum <= 0) {
      if (window.showToast) {
        showToast("Nominal pembayaran tidak valid.", "error");
      } else {
        alert("Nominal pembayaran tidak valid.");
      }
      return;
    }

    const method = (payMethodInput?.value || "").trim() || "Transfer";
    const dateVal =
      payDateInput?.value || new Date().toISOString().slice(0, 10);
    const note = (payNoteInput?.value || "").trim() || null;

    const payload = {
      invoice_id: currentInvoiceId,
      amount: amountNum,
      method,
      date: dateVal,
      note,
    };

    try {
      if (payFormStatusEl)
        payFormStatusEl.textContent = "Menyimpan pembayaran...";
      const { data, error } = await supabase
        .from("payments")
        .insert([payload])
        .select("*")
        .single();
      if (error) throw error;

      currentPayments.push(data);
      if (payFormStatusEl)
        payFormStatusEl.textContent = "Pembayaran tersimpan.";
      if (window.showToast) {
        showToast("Pembayaran tercatat 💸", "success");
      }

      // reset sebagian form
      if (payAmountInput) payAmountInput.value = "";
      if (payNoteInput) payNoteInput.value = "";

      renderPayments(currentPayments);
      // auto-update status setelah pembayaran baru
      recalcInvoiceStatusFromPayments();
    } catch (err) {
      console.error("Gagal menyimpan pembayaran:", err);
      if (payFormStatusEl)
        payFormStatusEl.textContent =
          "Gagal menyimpan: " + (err.message || err.toString());
      if (window.showToast) {
        showToast(
          "Gagal menyimpan pembayaran: " + (err.message || err.toString()),
          "error"
        );
      }
    }
  });
}

/* ========= INIT ========= */

loadInvoiceDetail();
console.log("Invoice detail ready");
