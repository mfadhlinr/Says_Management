import { requireAuth, attachUserToNavbar, setupLogoutButton } from "./auth.js";
requireAuth();
attachUserToNavbar();
setupLogoutButton();
// public/js/expenses.js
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

const formatDate = (isoOrDate) => {
  if (!isoOrDate) return "-";
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("id-ID");
};

// helper toast
const toast = (message, type = "success") => {
  if (
    typeof window !== "undefined" &&
    typeof window.showToast === "function"
  ) {
    window.showToast(message, type);
  }
};

// DOM refs
const form = document.getElementById("expense-form");
const inputId = document.getElementById("expense_id");
const inputDivision = document.getElementById("exp_division");
const inputName = document.getElementById("exp_name");
const inputCost = document.getElementById("exp_cost");
const inputDate = document.getElementById("exp_date");
const inputIsDebt = document.getElementById("exp_is_debt");
const btnSubmit = document.getElementById("btn-exp-submit");
const btnCancel = document.getElementById("btn-exp-cancel");
const formStatus = document.getElementById("exp-form-status");

const filterDivision = document.getElementById("exp-filter-division");
const tableBody = document.getElementById("exp-table-body");
const loadingEl = document.getElementById("exp-loading");
const errorEl = document.getElementById("exp-error");
const emptyEl = document.getElementById("exp-empty");

let allExpenses = [];

function setTodayIfEmpty() {
  if (!inputDate.value) {
    const today = new Date().toISOString().slice(0, 10);
    inputDate.value = today;
  }
}

function setEditMode(isEdit) {
  if (isEdit) {
    btnSubmit.textContent = "Update Expense";
    btnCancel.style.display = "block";
  } else {
    btnSubmit.textContent = "Simpan Expense";
    btnCancel.style.display = "none";
    inputId.value = "";
  }
}

function resetForm() {
  form.reset();
  setTodayIfEmpty();
  setEditMode(false);
  inputDivision.value = "SP";
  inputCost.value = "";
  formStatus.textContent = "";
}

// format saat ngetik cost
inputCost.addEventListener("input", () => {
  const raw = inputCost.value;
  const num = parseNumber(raw);
  if (!num) {
    inputCost.value = "";
    return;
  }
  inputCost.value = fmtNumberId(num);
});

// filter
filterDivision.addEventListener("change", () => {
  renderTable();
});

function getFilteredExpenses() {
  const divVal = filterDivision.value;
  if (divVal === "ALL") return [...allExpenses];
  return allExpenses.filter((e) => e.division === divVal);
}

function renderTable() {
  tableBody.innerHTML = "";

  const list = getFilteredExpenses();

  if (!list.length) {
    emptyEl.style.display = "block";
    return;
  }
  emptyEl.style.display = "none";

  list
    .slice()
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .forEach((exp) => {
      const tr = document.createElement("tr");

      const isDebt = !!exp.is_debt;
      const divLabel = exp.division === "SP" ? "SP" : "TECH";

      tr.innerHTML = `
        <td>${formatDate(exp.date)}</td>
        <td>${exp.name || "-"}</td>
        <td>${divLabel}</td>
        <td style="text-align:right;">${fmtRupiah(exp.cost)}</td>
        <td>
          ${
            isDebt
              ? '<span class="status-pill status-UNPAID">Debt</span>'
              : '<span class="status-pill status-PAID">Paid</span>'
          }
        </td>
        <td>
          <div class="exp-actions">
            <button type="button" class="exp-btn-edit">Edit</button>
            <button type="button" class="exp-btn-delete">Hapus</button>
          </div>
        </td>
      `;

      const editBtn = tr.querySelector(".exp-btn-edit");
      const deleteBtn = tr.querySelector(".exp-btn-delete");

      editBtn.addEventListener("click", () => {
        inputId.value = exp.id;
        inputDivision.value = exp.division || "SP";
        inputName.value = exp.name || "";
        inputCost.value = exp.cost ? fmtNumberId(exp.cost) : "";
        inputDate.value = exp.date
          ? new Date(exp.date).toISOString().slice(0, 10)
          : "";
        inputIsDebt.checked = !!exp.is_debt;
        setEditMode(true);
        formStatus.textContent = `Edit expense: ${exp.name}`;
        window.scrollTo({ top: 0, behavior: "smooth" });
      });

      deleteBtn.addEventListener("click", async () => {
        const ok = confirm(
          `Hapus expense "${exp.name}" sebesar ${fmtRupiah(exp.cost)}?`
        );
        if (!ok) return;

        try {
          formStatus.textContent = "Menghapus expense...";
          const { error } = await supabase
            .from("expenses")
            .delete()
            .eq("id", exp.id);
          if (error) throw error;

          formStatus.textContent = "Expense berhasil dihapus.";
          toast("Expense berhasil dihapus 🗑️", "success");

          allExpenses = allExpenses.filter((e) => e.id !== exp.id);
          renderTable();
        } catch (err) {
          console.error("Gagal hapus expense:", err);
          formStatus.textContent =
            "Gagal hapus expense: " + (err.message || err.toString());
          toast(
            "Gagal menghapus expense: " + (err.message || err.toString()),
            "error"
          );
        }
      });

      tableBody.appendChild(tr);
    });
}

async function fetchExpenses() {
  loadingEl.style.display = "block";
  errorEl.textContent = "";
  emptyEl.style.display = "none";
  tableBody.innerHTML = "";

  try {
    const { data, error } = await supabase
      .from("expenses")
      .select("id, division, name, cost, date, is_debt")
      .order("date", { ascending: false });

    if (error) throw error;

    allExpenses = data || [];
    renderTable();
  } catch (err) {
    console.error("Error load expenses:", err);
    errorEl.textContent =
      "Gagal memuat data: " + (err.message || err.toString());
    toast(
      "Gagal memuat data expenses: " + (err.message || err.toString()),
      "error"
    );
  } finally {
    loadingEl.style.display = "none";
  }
}

// submit create / update
form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const id = inputId.value || null;
  const division = inputDivision.value;
  const name = inputName.value.trim();
  const costNum = parseNumber(inputCost.value);
  const dateVal = inputDate.value;
  const isDebt = inputIsDebt.checked;

  if (!name) {
    toast("Nama pengeluaran wajib diisi.", "error");
    return;
  }
  if (!costNum || costNum <= 0) {
    toast("Nominal pengeluaran tidak valid.", "error");
    return;
  }
  if (!dateVal) {
    toast("Tanggal wajib diisi.", "error");
    return;
  }

  const payload = {
    division,
    name,
    cost: costNum,
    date: dateVal,
    is_debt: isDebt,
  };

  try {
    formStatus.textContent = id
      ? "Mengupdate expense..."
      : "Menyimpan expense...";

    if (id) {
      // update
      const { data, error } = await supabase
        .from("expenses")
        .update(payload)
        .eq("id", id)
        .select("*")
        .single();
      if (error) throw error;

      const idx = allExpenses.findIndex((e) => e.id === data.id);
      if (idx !== -1) {
        allExpenses[idx] = data;
      }
      formStatus.textContent = "Expense berhasil diupdate.";
      toast("Expense berhasil diupdate ✅", "success");
    } else {
      // insert
      const { data, error } = await supabase
        .from("expenses")
        .insert([payload])
        .select("*")
        .single();
      if (error) throw error;

      allExpenses.unshift(data);
      formStatus.textContent = "Expense berhasil disimpan.";
      toast("Expense baru tersimpan ✅", "success");
    }

    setEditMode(false);
    resetForm();
    renderTable();
  } catch (err) {
    console.error("Gagal simpan expense:", err);
    formStatus.textContent =
      "Gagal menyimpan expense: " + (err.message || err.toString());
    toast(
      "Gagal menyimpan expense: " + (err.message || err.toString()),
      "error"
    );
  }
});

btnCancel.addEventListener("click", () => {
  resetForm();
});

setTodayIfEmpty();
fetchExpenses();
console.log("Expenses CRUD ready");
