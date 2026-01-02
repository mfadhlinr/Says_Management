import { requireAuth, attachUserToNavbar, setupLogoutButton } from "./auth.js";
requireAuth();
attachUserToNavbar();
setupLogoutButton();
// public/js/invoiceForm.js
import { supabase } from "./supabaseClient.js";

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

const genInvoiceNumber = (division, invoiceDate) => {
  const dateStr = (invoiceDate || new Date().toISOString().slice(0, 10)).replace(
    /-/g,
    ""
  );
  const prefix = division === "SP" ? "INV-SP-" : "INV-TECH-";
  const stamp = String(Date.now()).slice(-4);
  return `${prefix}${dateStr}-${stamp}`;
};

// DOM
const form = document.getElementById("invoice-form");
const addItemBtn = document.getElementById("add-item-btn");
const itemsContainer = document.getElementById("items-container");
const itemTemplate = document.getElementById("item-row-template");

const subtotalEl = document.getElementById("summary_subtotal");
const taxEl = document.getElementById("summary_tax");
const totalEl = document.getElementById("summary_total");
const dpDisplayEl = document.getElementById("summary_dp");
const remainingEl = document.getElementById("summary_remaining");

const useTaxCheckbox = document.getElementById("use_tax");
const taxPercentInput = document.getElementById("tax_percent");

const paymentStatusSelect = document.getElementById("payment_status");

const dpControlCreate = document.getElementById("dp-control-create");
const dpModeSelectCreate = document.getElementById("dp-mode-create");
const dpInputCreate = document.getElementById("dp-input-create");
const dpHelperCreate = document.getElementById("dp-helper-create");

const statusText = document.getElementById("status-text");

let items = [];
let totals = { subtotal: 0, tax: 0, total: 0, dp: 0 };

// ====== ITEM & TOTAL HANDLING ======
function recalcFromDOM() {
  // 1. baca item
  const rows = itemsContainer.querySelectorAll(".item-row");
  const newItems = [];
  let subtotal = 0;

  rows.forEach((row) => {
    const name = row.querySelector(".item-name").value.trim();
    const qty = Number(row.querySelector(".item-qty").value || 0);

    const priceInput = row.querySelector(".item-price");
    const priceRaw = priceInput.value;
    const price = parseNumber(priceRaw);

    // format ulang harga di input
    if (price > 0) {
      priceInput.value = fmtNumberId(price);
    } else {
      priceInput.value = "";
    }

    const total = qty * price;

    const totalInput = row.querySelector(".item-total");
    totalInput.value = total > 0 ? fmtNumberId(total) : "";

    if (name && qty > 0 && price > 0) {
      newItems.push({
        item_name: name,
        description: "",
        quantity: qty,
        price,
        total,
      });
      subtotal += total;
    }
  });

  items = newItems;
  totals.subtotal = subtotal;

  // 2. hitung pajak
  let taxPercent = 0;
  if (useTaxCheckbox.checked) {
    taxPercent = Number(taxPercentInput.value || 0);
  }
  const tax = subtotal * (taxPercent / 100);
  totals.tax = tax;

  const baseTotal = subtotal + tax;

  // 3. hitung DP berdasarkan status & mode
  let status = paymentStatusSelect.value;
  let dpAmount = 0;

  // tampil/invisible DP control
  if (status === "DP") {
    dpControlCreate.style.display = "block";
  } else {
    dpControlCreate.style.display = "none";
  }

  if (status === "UNPAID") {
    dpAmount = 0;
    dpHelperCreate.textContent = "";
  } else if (status === "PAID") {
    dpAmount = baseTotal;
    dpHelperCreate.textContent = "";
  } else if (status === "DP") {
    const mode = dpModeSelectCreate.value;
    const rawStr = dpInputCreate.value;

    if (!rawStr) {
      dpAmount = 0;
      dpHelperCreate.textContent = "";
    } else {
      if (mode === "amount") {
        const raw = parseNumber(rawStr);
        dpAmount = raw;
        dpHelperCreate.textContent = "";
        // format input dp nominal
        dpInputCreate.value = raw > 0 ? fmtNumberId(raw) : "";
      } else {
        const percent = Number(rawStr) || 0;
        dpAmount = baseTotal * (percent / 100);
        dpHelperCreate.textContent = `DP ≈ ${fmtRupiah(
          dpAmount
        )} (dari ${fmtRupiah(baseTotal)})`;
      }

      if (dpAmount > baseTotal) dpAmount = baseTotal;
    }
  }

  totals.dp = dpAmount;
  totals.total = baseTotal; // grand total penuh

  // 4. hitung sisa & update UI
  let remaining = baseTotal - dpAmount;
  if (remaining < 0) remaining = 0;

  subtotalEl.textContent = fmtRupiah(subtotal);
  taxEl.textContent = fmtRupiah(tax);
  dpDisplayEl.textContent = fmtRupiah(dpAmount);
  totalEl.textContent = fmtRupiah(baseTotal);
  if (remainingEl) {
    remainingEl.textContent = fmtRupiah(remaining);
  }
}

// ====== EVENT: ITEM ======
function addItemRow() {
  const node = itemTemplate.content.cloneNode(true);
  itemsContainer.appendChild(node);
  recalcFromDOM();
}

addItemBtn.addEventListener("click", () => {
  addItemRow();
});

itemsContainer.addEventListener("input", (e) => {
  if (
    e.target.classList.contains("item-name") ||
    e.target.classList.contains("item-qty") ||
    e.target.classList.contains("item-price")
  ) {
    recalcFromDOM();
  }
});

// ====== EVENT: TAX & STATUS & DP ======
taxPercentInput.addEventListener("input", recalcFromDOM);
useTaxCheckbox.addEventListener("change", recalcFromDOM);

paymentStatusSelect.addEventListener("change", () => {
  recalcFromDOM();
});

dpModeSelectCreate.addEventListener("change", recalcFromDOM);
dpInputCreate.addEventListener("input", recalcFromDOM);

// minimal satu row awal
addItemRow();

// ====== SUPABASE SAVE ======
async function saveToSupabase(payload) {
  const { division, invoice_date } = payload;
  const invoice_number = genInvoiceNumber(division, invoice_date);

  const { data: invRow, error: invErr } = await supabase
    .from("invoices")
    .insert([
      {
        invoice_number,
        division,
        client_name: payload.client_name,
        client_phone: payload.client_phone,
        status: payload.payment_status,
        subtotal: payload.subtotal,
        tax: payload.tax,
        total: payload.total, // grand total
        dp_amount: payload.dp_amount, // jumlah sudah dibayar
        created_at: payload.invoice_date || new Date().toISOString(),
        receiver_name: payload.receiver_name,
      },
    ])
    .select("id")
    .single();

  if (invErr) throw invErr;

  const invoiceId = invRow.id;
  const itemsPayload = (payload.items || []).map((it) => ({
    invoice_id: invoiceId,
    item_name: it.item_name,
    description: it.description,
    quantity: it.quantity,
    price: it.price,
    total: it.total,
  }));

  const { error: itemsErr } = await supabase
    .from("invoice_items")
    .insert(itemsPayload);

  if (itemsErr) throw itemsErr;

  return { invoice_number, invoice_id: invoiceId };
}

// ====== FORM SUBMIT ======
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  recalcFromDOM();

  const division = document.getElementById("division").value;
  const client_name = document.getElementById("client_name").value;
  const client_phone = document.getElementById("client_phone").value;
  const invoice_date = document.getElementById("invoice_date").value;
  const payment_status = paymentStatusSelect.value;
  const receiver_name = document.getElementById("receiver_name").value;

  if (!client_name) {
    alert("Nama klien wajib diisi");
    return;
  }
  if (!items.length) {
    alert("Minimal 1 item invoice");
    return;
  }

  const payload = {
    division,
    client_name,
    client_phone,
    invoice_date,
    payment_status,
    receiver_name,
    subtotal: totals.subtotal,
    tax: totals.tax,
    total: totals.total,
    dp_amount: totals.dp,
    items,
  };

  try {
    statusText.textContent = "Menyimpan invoice...";
    const result = await saveToSupabase(payload);
    statusText.textContent = "tersimpan sebagai " + result.invoice_number;

    showToast("invoice tersimpan: " + result.invoice_number, "success",);

    setTimeout(() => {
        window.location.href = `./invoice-detail.html?id=${result.invoice_id}`;
    }, 600);
    } catch (err) {
        console.error("Suabase error", err);

        statusText.textContent = 
        "Gagal menyimpan invoice: " + (err.message || err.toString());
        
        showToast(
        "Gagal menyimpan invoice: " + (err.message || err.toString()),
        "error",
      );
  }
});

console.log("Invoice form v2 (DP-aware + formatted input) ready");
