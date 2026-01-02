import { requireAuth, attachUserToNavbar, setupLogoutButton } from "./auth.js";
requireAuth();
attachUserToNavbar();
setupLogoutButton();
// public/js/invoicePrint.js
import { supabase } from "./supabaseClient.js";

const params = new URLSearchParams(window.location.search);
const invoiceId = params.get("id");

const paperEl = document.getElementById("invoice-paper");
const btnDownload = document.getElementById("btn-download-pdf");

const invNumberEl = document.getElementById("inv-number");
const invDivisionLabelEl = document.getElementById("inv-division-label");
const invDateEl = document.getElementById("inv-date");

const clientNameEl = document.getElementById("inv-client-name");
const clientPhoneEl = document.getElementById("inv-client-phone");
const statusTextEl = document.getElementById("inv-status-text");
const receiverNameEl = document.getElementById("inv-receiver-name");
const dueDateEl = document.getElementById("inv-due-date");

const itemsBodyEl = document.getElementById("inv-items-body");

const subtotalEl = document.getElementById("inv-subtotal");
const taxEl = document.getElementById("inv-tax");
const totalEl = document.getElementById("inv-total");
const dpEl = document.getElementById("inv-dp");
const remainingEl = document.getElementById("inv-remaining");

const taxRowEl = document.getElementById("tax-row");
const dpRowEl = document.getElementById("dp-row");
const remainingRowEl = document.getElementById("remaining-row");

const notesWrapperEl = document.getElementById("inv-notes-wrapper");
const notesEl = document.getElementById("inv-notes");
const footerNameEl = document.getElementById("inv-footer-name");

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

function divisionLabel(division) {
  if (division === "SP") return "Says Production";
  if (division === "TECH") return "Says Tech";
  return division || "";
}

let currentInvoiceNumber = "invoice";

async function loadInvoice() {
  if (!invoiceId) {
    paperEl.innerHTML = "<p>Invoice ID tidak ditemukan.</p>";
    btnDownload.disabled = true;
    return;
  }

  try {
    // ambil invoice
    const { data: invoice, error: invErr } = await supabase
      .from("invoices")
      .select("*")
      .eq("id", invoiceId)
      .single();

    if (invErr) throw invErr;
    if (!invoice) throw new Error("Invoice tidak ditemukan.");

    currentInvoiceNumber = invoice.invoice_number || `invoice-${invoice.id}`;

    // ambil items
    const { data: items, error: itemsErr } = await supabase
      .from("invoice_items")
      .select("*")
      .eq("invoice_id", invoiceId)
      .order("id", { ascending: true });

    if (itemsErr) throw itemsErr;

    // isi header
    invNumberEl.textContent = invoice.invoice_number || "-";
    invDivisionLabelEl.textContent = divisionLabel(invoice.division);
    invDateEl.textContent = formatDate(invoice.created_at);

    clientNameEl.textContent = invoice.client_name || "-";
    clientPhoneEl.textContent = invoice.client_phone || "-";
    statusTextEl.textContent = invoice.status || "-";
    receiverNameEl.textContent = invoice.receiver_name || "-";
    dueDateEl.textContent = invoice.due_date ? formatDate(invoice.due_date) : "-";

    // items table
    itemsBodyEl.innerHTML = "";
(items || []).forEach((item, index) => {
  const no = String(index + 1).padStart(2, "0"); // 01, 02, dst

  const tr = document.createElement("tr");
  tr.innerHTML = `
        <td>${no}</td>
        <td>
          <div>${item.item_name || "-"}</div>
          ${
            item.description
              ? `<div style="font-size:11px; color:#6b7280;">${item.description}</div>`
              : ""
          }
        </td>
        <td>${fmtRupiah(item.price || 0)}</td>
        <td>${item.quantity || 0}</td>
        <td>${fmtRupiah(item.total || 0)}</td>
      `;
  itemsBodyEl.appendChild(tr);
});


    // summary
    subtotalEl.textContent = fmtRupiah(invoice.subtotal || 0);
    totalEl.textContent = fmtRupiah(invoice.total || 0);

    const taxVal = Number(invoice.tax) || 0;
    if (taxVal > 0) {
      taxRowEl.style.display = "flex";
      taxEl.textContent = fmtRupiah(taxVal);
    } else {
      taxRowEl.style.display = "none";
    }

    const dpVal = Number(invoice.dp_amount) || 0;
    const totalVal = Number(invoice.total) || 0;
    const remaining = Math.max(totalVal - dpVal, 0);

    if (dpVal > 0) {
      dpRowEl.style.display = "flex";
      dpEl.textContent = fmtRupiah(dpVal);
      remainingRowEl.style.display = "flex";
      remainingEl.textContent = fmtRupiah(remaining);
    } else {
      dpRowEl.style.display = "none";
      remainingRowEl.style.display = "none";
    }

    // catatan opsional – kalau mau, kamu bisa tambahkan field notes di DB
    if (invoice.notes) {
      notesWrapperEl.style.display = "block";
      notesEl.textContent = invoice.notes;
    } else {
      notesWrapperEl.style.display = "none";
    }

    footerNameEl.textContent = invoice.receiver_name || "Says Management";
  } catch (err) {
    console.error("Error load invoice print:", err);
    paperEl.innerHTML =
      "<p>Gagal memuat invoice untuk PDF. Detail: " +
      (err.message || err.toString()) +
      "</p>";
    btnDownload.disabled = true;
  }
}

btnDownload.addEventListener("click", async () => {
  if (!invoiceId) return;
  if (!window.html2canvas || !window.jspdf) {
    alert("Library PDF belum ter-load.");
    return;
  }

  btnDownload.disabled = true;
  btnDownload.textContent = "Membuat PDF...";

  try {
    const canvas = await window.html2canvas(paperEl, {
      scale: 2,
      useCORS: true,
    });
    const imgData = canvas.toDataURL("image/png");

    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF("p", "mm", "a4");

    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();

    const imgWidth = pdfWidth;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;

    let y = 0;
    if (imgHeight <= pdfHeight) {
      pdf.addImage(imgData, "PNG", 0, 0, imgWidth, imgHeight);
    } else {
      // kalau tinggi lebih dari 1 halaman, kita slice sederhana ke beberapa halaman
      let remainingHeight = imgHeight;
      let position = 0;

      while (remainingHeight > 0) {
        pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight);
        remainingHeight -= pdfHeight;
        if (remainingHeight > 0) {
          pdf.addPage();
          position -= pdfHeight;
        }
      }
    }

    const filename = (currentInvoiceNumber || "invoice") + ".pdf";
    pdf.save(filename);
  } catch (err) {
    console.error("Gagal membuat PDF:", err);
    alert("Gagal membuat PDF: " + (err.message || err.toString()));
  } finally {
    btnDownload.disabled = false;
    btnDownload.textContent = "Download PDF";
  }
});

loadInvoice();
console.log("Invoice Print view ready");
