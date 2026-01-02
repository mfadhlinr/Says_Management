import { requireAuth, attachUserToNavbar, setupLogoutButton } from "./auth.js";
requireAuth();
attachUserToNavbar();
setupLogoutButton();
// public/js/invoiceList.js
import { supabase } from "./supabaseClient.js";

const divisionFilter = document.getElementById("filter-division");
const statusFilter = document.getElementById("filter-status");
const searchInput = document.getElementById("filter-search");

const tableBody = document.getElementById("invoice-table-body");
const countSpan = document.getElementById("invoice-count");
const loadingEl = document.getElementById("loading-state");
const emptyEl = document.getElementById("empty-state");
const errorEl = document.getElementById("error-state");

let allInvoices = [];

function formatDate(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("id-ID");
}

function formatRupiah(n) {
  const num = Number(n) || 0;
  return "Rp " + num.toLocaleString("id-ID");
}

function statusClass(status) {
    if (!status) return "";
  
    // mapping status lama -> baru (opsional)
    if (status === "Invoice Gantung" || status === "Pending") return "UNPAID";
    if (status === "Lunas" || status === "Full Payment") return "PAID";
  
    return status; // UNPAID / DP / PAID
  }
  

function renderTable(list) {
  tableBody.innerHTML = "";
  countSpan.textContent = list.length;

  if (!list.length) {
    emptyEl.style.display = "block";
    return;
  }
  emptyEl.style.display = "none";

  list.forEach((inv) => {
    const tr = document.createElement("tr");
    tr.classList.add("row-clickable");
  
    const dateStr = formatDate(inv.created_at);
    const totalStr = formatRupiah(inv.total);
    const divLabel = inv.division === "SP" ? "SP" : "TECH";
  
    const statusKey = statusClass(inv.status); // UNPAID / DP / PAID (setelah mapping)
    const dpAmount = inv.dp_amount || 0;
    let remaining = (inv.total || 0) - dpAmount;
    if (remaining < 0) remaining = 0;
  
    // total cell: kalau DP, tampilkan juga Sisa
    let totalCellHtml = totalStr;
    if (statusKey === "DP" && remaining > 0) {
      totalCellHtml += `
        <div class="helper" style="font-size:11px;">
          Sisa: ${formatRupiah(remaining)}
        </div>
      `;
    }
  
    tr.innerHTML = `
      <td>${dateStr}</td>
      <td>${inv.invoice_number || "-"}</td>
      <td>${divLabel}</td>
      <td>${inv.client_name || "-"}</td>
      <td style="text-align:right;">${totalCellHtml}</td>
      <td>
        <span class="status-pill status-${statusKey}">
          ${inv.status || "-"}
        </span>
      </td>
    `;
  
    tr.addEventListener("click", () => {
      window.location.href = `./invoice-detail.html?id=${encodeURIComponent(
        inv.id
      )}`;
    });
  
    tableBody.appendChild(tr);
  });
  
}

function applyFilters() {
  const divVal = divisionFilter.value;
  const statusVal = statusFilter.value;
  const searchVal = (searchInput.value || "").trim().toLowerCase();

  let filtered = [...allInvoices];

  if (divVal !== "ALL") {
    filtered = filtered.filter((i) => i.division === divVal);
  }

  if (statusVal !== "ALL") {
    filtered = filtered.filter((i) => i.status === statusVal);
  }

  if (searchVal) {
    filtered = filtered.filter((i) => {
      const name = (i.client_name || "").toLowerCase();
      const invNo = (i.invoice_number || "").toLowerCase();
      return name.includes(searchVal) || invNo.includes(searchVal);
    });
  }

  renderTable(filtered);
}

async function fetchInvoices() {
  loadingEl.style.display = "block";
  errorEl.textContent = "";
  emptyEl.style.display = "none";
  tableBody.innerHTML = "";
  countSpan.textContent = "0";

  try {
    const { data, error } = await supabase
  .from("invoices")
  .select(
    "id, invoice_number, division, client_name, status, total, dp_amount, created_at"
  )
  .order("created_at", { ascending: false });


    if (error) throw error;

    allInvoices = data || [];
    applyFilters();
  } catch (err) {
    console.error("Error load invoices:", err);
    errorEl.textContent =
      "Gagal memuat invoice: " + (err.message || err.toString());
  } finally {
    loadingEl.style.display = "none";
  }
}

// event filter
divisionFilter.addEventListener("change", applyFilters);
statusFilter.addEventListener("change", applyFilters);
searchInput.addEventListener("input", () => {
  // sedikit debounce manual
  clearTimeout(searchInput._t);
  searchInput._t = setTimeout(applyFilters, 200);
});

// init
fetchInvoices();
console.log("Invoice list ready");
