// public/js/dashboard.js
import { requireAuth, attachUserToNavbar, setupLogoutButton } from "./auth.js";
requireAuth();
attachUserToNavbar();
setupLogoutButton();

// public/js/dashboard.js
import { supabase } from "./supabaseClient.js";

const profitAccrualEl = document.getElementById("dash-profit-accrual");

const divisionFilter = document.getElementById("dash-division");
const infoEl = document.getElementById("dash-summary-info");

const totalInvoiceEl = document.getElementById("dash-total-invoice");
const totalDpEl = document.getElementById("dash-total-dp");
const totalRemainingEl = document.getElementById("dash-total-remaining");

const totalExpensesEl = document.getElementById("dash-total-expenses");
const expenseDebtEl = document.getElementById("dash-expense-debt");
const profitEl = document.getElementById("dash-profit");

const countUnpaidEl = document.getElementById("dash-count-unpaid");
const countDpEl = document.getElementById("dash-count-dp");
const countPaidEl = document.getElementById("dash-count-paid");

const latestBody = document.getElementById("dash-latest-body");
const loadingEl = document.getElementById("dash-loading");
const errorEl = document.getElementById("dash-error");
const emptyEl = document.getElementById("dash-empty");

let allInvoices = [];
let allExpenses = [];

let financeChart = null; // instance Chart.js

const monthNamesId = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

const fmtRupiah = (n) => {
  const num = Number(n) || 0;
  return "Rp " + num.toLocaleString("id-ID");
};

const formatDate = (iso) => {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("id-ID");
};

function statusClass(status) {
  if (!status) return "";
  // mapping status lama -> baru
  if (status === "Invoice Gantung" || status === "Pending") return "UNPAID";
  if (status === "Lunas" || status === "Full Payment") return "PAID";
  return status; // UNPAID / DP / PAID
}

function getFilteredInvoices() {
  const divVal = divisionFilter.value;
  if (divVal === "ALL") return [...allInvoices];
  return allInvoices.filter((i) => i.division === divVal);
}

function getFilteredExpenses() {
  const divVal = divisionFilter.value;
  if (divVal === "ALL") return [...allExpenses];
  return allExpenses.filter((e) => e.division === divVal);
}

function computeStats(invoices, expenses) {
    let totalInvoice = 0;   // Omzet = jumlah total semua invoice
    let cashIn = 0;         // Kas diterima dari DP + Paid
    let receivable = 0;     // Sisa tagihan (piutang)
  
    let countUnpaid = 0;
    let countDp = 0;
    let countPaid = 0;
  
    // ====== INVOICE ======
    invoices.forEach((inv) => {
      const statusKey = statusClass(inv.status);
      const total = Number(inv.total) || 0;
      const dp = Number(inv.dp_amount) || 0;
  
      totalInvoice += total;
  
      // kas diterima (hanya DP / PAID)
      let received = 0;
      if (statusKey === "PAID") {
        received = total;
      } else if (statusKey === "DP") {
        received = dp;
      } else {
        received = 0;
      }
      if (received > total) received = total;
  
      const remaining = Math.max(total - received, 0);
  
      cashIn += received;
      receivable += remaining;
  
      if (statusKey === "UNPAID") countUnpaid++;
      else if (statusKey === "DP") countDp++;
      else if (statusKey === "PAID") countPaid++;
    });
  
    // ====== EXPENSES ======
    let expensePaid = 0;   // Pengeluaran Dibayar
    let expenseDebt = 0;   // Hutang Pengeluaran
  
    expenses.forEach((exp) => {
      const cost = Number(exp.cost) || 0;
      const isDebt = !!exp.is_debt;
      if (isDebt) expenseDebt += cost;
      else expensePaid += cost;
    });
  
    const totalExpensesAll = expensePaid + expenseDebt;
  
    // ====== PROFIT ======
    // Rumus yang kamu minta:
    // Net Profit (Cash) = Total Invoice - Pengeluaran Dibayar
    const profitCash = totalInvoice - expensePaid;
  
    // Perkiraan Profit (Akruan) = Omzet - (Pengeluaran Dibayar + Hutang)
    const profitAccrual = totalInvoice - totalExpensesAll;
  
    // ====== UPDATE UI ======
  
    // Ringkasan pemasukan
    totalInvoiceEl.textContent = fmtRupiah(totalInvoice);
    totalDpEl.textContent = fmtRupiah(cashIn);       // Kas Diterima
    totalRemainingEl.textContent = fmtRupiah(receivable);
  
    // Pengeluaran & Profit
    totalExpensesEl.textContent = fmtRupiah(expensePaid);   // Pengeluaran Dibayar
    expenseDebtEl.textContent = fmtRupiah(expenseDebt);     // Hutang Pengeluaran
    profitEl.textContent = fmtRupiah(profitCash);           // Net Profit (Cash)
  
    if (profitAccrualEl) {
      profitAccrualEl.textContent = fmtRupiah(profitAccrual);
    }
  
    // Jumlah invoice per status
    countUnpaidEl.textContent = countUnpaid;
    countDpEl.textContent = countDp;
    countPaidEl.textContent = countPaid;
  
    infoEl.textContent =
      `Total invoice: ${invoices.length} · ` +
      `Omzet: ${fmtRupiah(totalInvoice)} · ` +
      `Kas masuk: ${fmtRupiah(cashIn)}`;
  }
  
  

function renderLatest(invoices) {
  latestBody.innerHTML = "";

  if (!invoices.length) {
    emptyEl.style.display = "block";
    return;
  }
  emptyEl.style.display = "none";

  const latest = invoices
    .slice()
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, 10);

  latest.forEach((inv) => {
    const tr = document.createElement("tr");
    tr.classList.add("row-clickable");

    const dateStr = formatDate(inv.created_at);
    const totalStr = fmtRupiah(inv.total);
    const statusKey = statusClass(inv.status);

    tr.innerHTML = `
      <td>${dateStr}</td>
      <td>${inv.invoice_number || "-"}</td>
      <td>${inv.client_name || "-"}</td>
      <td style="text-align:right;">${totalStr}</td>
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

    latestBody.appendChild(tr);
  });
}

/* ====== GRAFIK BULANAN ====== */

function getMonthKey(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  return `${y}-${String(m).padStart(2, "0")}`; // contoh: 2025-12
}

function buildMonthlySeries(invoices, expenses) {
  // Ambil 6 bulan terakhir sebagai baseline
  const monthsSet = new Set();
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = getMonthKey(d.toISOString());
    if (key) monthsSet.add(key);
  }

  // Tambahkan semua bulan yang ada di data
  invoices.forEach((inv) => {
    const key = getMonthKey(inv.created_at);
    if (key) monthsSet.add(key);
  });

  expenses.forEach((exp) => {
    const key = getMonthKey(exp.date);
    if (key) monthsSet.add(key);
  });

  const months = Array.from(monthsSet).sort(); // ascending: 2025-01, 2025-02, ...

  const invoiceByMonth = {};
  const expenseByMonth = {};

  months.forEach((m) => {
    invoiceByMonth[m] = 0;
    expenseByMonth[m] = 0;
  });

  invoices.forEach((inv) => {
    const key = getMonthKey(inv.created_at);
    if (!key) return;
    const total = Number(inv.total) || 0;
    if (invoiceByMonth[key] == null) invoiceByMonth[key] = 0;
    invoiceByMonth[key] += total;
  });

  expenses.forEach((exp) => {
    const key = getMonthKey(exp.date);
    if (!key) return;
  
    // hanya pengeluaran yang SUDAH dibayar (non-debt)
    if (exp.is_debt) return;
  
    const cost = Number(exp.cost) || 0;
    if (expenseByMonth[key] == null) expenseByMonth[key] = 0;
    expenseByMonth[key] += cost;
  });
  

  const labels = months.map((key) => {
    const [year, month] = key.split("-");
    const mIndex = Number(month) - 1;
    const shortYear = year.slice(2);
    return `${monthNamesId[mIndex]} '${shortYear}`;
  });

  const invoiceData = months.map((m) => invoiceByMonth[m] || 0);
  const expenseData = months.map((m) => expenseByMonth[m] || 0);
  const profitData = months.map(
    (m, idx) => (invoiceByMonth[m] || 0) - (expenseByMonth[m] || 0)
  );

  return { labels, invoiceData, expenseData, profitData };
}

function renderChart(invoices, expenses) {
  const canvas = document.getElementById("financeChart");
  if (!canvas || typeof Chart === "undefined") return;

  const { labels, invoiceData, expenseData, profitData } = buildMonthlySeries(
    invoices,
    expenses
  );

  const dataConfig = {
    labels,
    datasets: [
      {
        label: "Invoice",
        data: invoiceData,
        borderColor: "rgba(124, 58, 237, 1)", // ungu
        backgroundColor: "rgba(124, 58, 237, 0.08)",
        tension: 0.3,
        borderWidth: 2,
        pointRadius: 3,
      },
      {
        label: "Expenses",
        data: expenseData,
        borderColor: "rgba(248, 113, 113, 1)", // merah soft
        backgroundColor: "rgba(248, 113, 113, 0.08)",
        tension: 0.3,
        borderWidth: 2,
        pointRadius: 3,
      },
      {
        label: "Profit",
        data: profitData,
        borderColor: "rgba(34, 197, 94, 1)", // hijau
        backgroundColor: "rgba(34, 197, 94, 0.08)",
        tension: 0.3,
        borderWidth: 2,
        pointRadius: 3,
      },
    ],
  };

  const optionsConfig = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      mode: "index",
      intersect: false,
    },
    plugins: {
      legend: {
        position: "bottom",
        labels: {
          boxWidth: 14,
          boxHeight: 14,
        },
      },
      tooltip: {
        callbacks: {
          label: (ctx) => {
            const val = ctx.parsed.y || 0;
            return `${ctx.dataset.label}: ${fmtRupiah(val)}`;
          },
        },
      },
    },
    scales: {
      y: {
        ticks: {
          callback: (value) => value.toLocaleString("id-ID"),
        },
      },
    },
  };

  if (financeChart) {
    financeChart.data = dataConfig;
    financeChart.options = optionsConfig;
    financeChart.update();
  } else {
    financeChart = new Chart(canvas.getContext("2d"), {
      type: "line",
      data: dataConfig,
      options: optionsConfig,
    });
  }
}

/* ====== REFRESH DASHBOARD ====== */

function refreshDashboard() {
  const invoices = getFilteredInvoices();
  const expenses = getFilteredExpenses();
  computeStats(invoices, expenses);
  renderLatest(invoices);
  renderChart(invoices, expenses);
}

async function fetchAllData() {
  loadingEl.style.display = "block";
  errorEl.textContent = "";
  emptyEl.style.display = "none";
  latestBody.innerHTML = "";
  infoEl.textContent = "";

  try {
    // invoices
    const { data: invData, error: invErr } = await supabase
      .from("invoices")
      .select(
        "id, invoice_number, division, client_name, status, total, dp_amount, created_at"
      )
      .order("created_at", { ascending: false });

    if (invErr) throw invErr;
    allInvoices = invData || [];

    // expenses
    const { data: expData, error: expErr } = await supabase
      .from("expenses")
      .select("id, division, name, cost, date, is_debt")
      .order("date", { ascending: false });

    if (expErr) throw expErr;
    allExpenses = expData || [];

    refreshDashboard();
  } catch (err) {
    console.error("Error load dashboard data:", err);
    errorEl.textContent =
      "Gagal memuat data: " + (err.message || err.toString());
  } finally {
    loadingEl.style.display = "none";
  }
}

// event division filter
divisionFilter.addEventListener("change", () => {
  refreshDashboard();
});

// init
fetchAllData();
console.log("Dashboard with monthly chart ready");
