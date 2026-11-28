// โหลดข้อมูลจาก localStorage
let transactions = JSON.parse(localStorage.getItem("pm_transactions")) || [];
let budgetLimit = Number(localStorage.getItem("pm_budget_limit")) || 3000;
let budgetPeriod = localStorage.getItem("pm_budget_period") || "monthly";
let goalName = localStorage.getItem("pm_goal_name") || "เงินออมสำรอง";
let goalTarget = Number(localStorage.getItem("pm_goal_target")) || 2000;
let gasWebAppUrl = localStorage.getItem("pm_gas_url") || "";

let expenseChart = null;
let selectedPeriod = "all";
let selectedCategory = "all";
let editingId = null;

const CATEGORY_COLORS = {
  "อาหารและเครื่องดื่ม": "#f59e0b",
  "การเดินทาง": "#ef4444",
  "การเรียนและอุปกรณ์": "#10b981",
  "ความบันเทิงและเกม": "#2563eb",
  "ค่าขนม/เงินออม": "#8b5cf6"
};

const BUDGET_PERIOD_LABELS = {
  daily: "รายวัน",
  weekly: "รายสัปดาห์",
  monthly: "รายเดือน"
};

// อ้างอิง Element ในหน้าเว็บ
const form = document.getElementById("transactionForm");
const formTitleEl = document.getElementById("formTitle");
const submitBtnEl = document.getElementById("submitBtn");
const cancelEditBtn = document.getElementById("cancelEditBtn");
const transactionList = document.getElementById("transactionList");
const totalBalanceEl = document.getElementById("totalBalance");
const totalIncomeEl = document.getElementById("totalIncome");
const totalExpenseEl = document.getElementById("totalExpense");
const remainingLabelEl = document.getElementById("remainingLabel");
const budgetLimitInput = document.getElementById("budgetLimit");
const budgetPeriodSelect = document.getElementById("budgetPeriod");
const budgetProgress = document.getElementById("budgetProgress");
const budgetStatus = document.getElementById("budgetStatus");
const goalNameInput = document.getElementById("goalName");
const goalTargetInput = document.getElementById("goalTarget");
const goalProgressEl = document.getElementById("goalProgress");
const goalStatusEl = document.getElementById("goalStatus");
const insightListEl = document.getElementById("insightList");
const emptyChartText = document.getElementById("emptyChartText");
const clearAllBtn = document.getElementById("clearAllBtn");
const exportCsvBtn = document.getElementById("exportCsvBtn");
const exportJsonBtn = document.getElementById("exportJsonBtn");
const importJsonBtn = document.getElementById("importJsonBtn");
const importJsonFile = document.getElementById("importJsonFile");
const gasUrlInput = document.getElementById("gasUrlInput");
const syncSheetsBtn = document.getElementById("syncSheetsBtn");
const syncStatusEl = document.getElementById("syncStatus");
const periodButtons = document.querySelectorAll(".filter-btn");
const filterCategorySelect = document.getElementById("filterCategory");

// ตั้งค่าเริ่มต้นให้ช่องอินพุต
if (budgetLimitInput) budgetLimitInput.value = budgetLimit;
if (budgetPeriodSelect) budgetPeriodSelect.value = budgetPeriod;
if (goalNameInput) goalNameInput.value = goalName;
if (goalTargetInput) goalTargetInput.value = goalTarget;
if (gasUrlInput) gasUrlInput.value = gasWebAppUrl;

function saveData() {
  localStorage.setItem("pm_transactions", JSON.stringify(transactions));
  localStorage.setItem("pm_budget_limit", budgetLimit.toString());
  localStorage.setItem("pm_budget_period", budgetPeriod);
  localStorage.setItem("pm_goal_name", goalName);
  localStorage.setItem("pm_goal_target", goalTarget.toString());
  localStorage.setItem("pm_gas_url", gasWebAppUrl);
}

function formatMoney(num) {
  const sign = num < 0 ? "-" : "";
  const absNum = Math.abs(num).toLocaleString("th-TH", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  });
  return `${sign}฿${absNum}`;
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function isWithinPeriod(item, period) {
  if (period === "all") return true;
  if (!item.timestamp) return false;

  const now = new Date();
  const itemDate = new Date(item.timestamp);

  if (period === "today") {
    return (
      now.getFullYear() === itemDate.getFullYear() &&
      now.getMonth() === itemDate.getMonth() &&
      now.getDate() === itemDate.getDate()
    );
  }

  if (period === "week") {
    const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
    startOfWeek.setHours(0, 0, 0, 0);
    return item.timestamp >= startOfWeek.getTime();
  }

  if (period === "month") {
    return (
      now.getFullYear() === itemDate.getFullYear() &&
      now.getMonth() === itemDate.getMonth()
    );
  }

  return true;
}

function getExpenseForBudgetPeriod(period) {
  const totalAllExpense = transactions
    .filter((t) => t.type === "expense")
    .reduce((sum, t) => sum + t.amount, 0);

  if (period === "daily") {
    return transactions
      .filter((t) => t.type === "expense" && isWithinPeriod(t, "today"))
      .reduce((sum, t) => sum + t.amount, 0);
  }

  if (period === "weekly") {
    return transactions
      .filter((t) => t.type === "expense" && isWithinPeriod(t, "week"))
      .reduce((sum, t) => sum + t.amount, 0);
  }

  const monthExpense = transactions
    .filter((t) => t.type === "expense" && isWithinPeriod(t, "month"))
    .reduce((sum, t) => sum + t.amount, 0);

  return monthExpense > 0 ? monthExpense : totalAllExpense;
}

function getFilteredTransactions() {
  return transactions.filter((item) => {
    const matchPeriod = isWithinPeriod(item, selectedPeriod);
    const matchCategory = selectedCategory === "all" || item.category === selectedCategory;
    return matchPeriod && matchCategory;
  });
}

function resetFilters() {
  selectedPeriod = "all";
  selectedCategory = "all";
  if (filterCategorySelect) filterCategorySelect.value = "all";
  periodButtons.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.period === "all");
  });
}

// โหมดแก้ไขรายการย้อนหลัง
function startEditTransaction(id) {
  const target = transactions.find((item) => item.id === id);
  if (!target) return;

  editingId = id;
  document.getElementById("type").value = target.type;
  document.getElementById("category").value = target.category;
  document.getElementById("amount").value = target.amount;
  document.getElementById("note").value = target.note;

  if (formTitleEl) formTitleEl.textContent = "✏️ แก้ไขรายการย้อนหลัง";
  if (submitBtnEl) submitBtnEl.textContent = "บันทึกการแก้ไข";
  if (cancelEditBtn) cancelEditBtn.style.display = "inline-block";

  form.scrollIntoView({ behavior: "smooth", block: "center" });
  renderFilteredView();
}

function cancelEdit() {
  editingId = null;
  form.reset();
  if (formTitleEl) formTitleEl.textContent = "📝 เพิ่มรายการใหม่";
  if (submitBtnEl) submitBtnEl.textContent = "บันทึกรายการ";
  if (cancelEditBtn) cancelEditBtn.style.display = "none";
  renderFilteredView();
}

if (cancelEditBtn) {
  cancelEditBtn.addEventListener("click", cancelEdit);
}

form.addEventListener("submit", (e) => {
  e.preventDefault();

  const type = document.getElementById("type").value;
  const category = document.getElementById("category").value;
  const amount = parseFloat(document.getElementById("amount").value);
  const note = document.getElementById("note").value.trim();

  if (isNaN(amount) || amount <= 0 || !note) return;

  if (editingId !== null) {
    transactions = transactions.map((item) =>
      item.id === editingId ? { ...item, type, category, amount, note } : item
    );
    cancelEdit();
  } else {
    const nowTs = Date.now();
    transactions.unshift({
      id: nowTs,
      timestamp: nowTs,
      type,
      category,
      amount,
      note,
      date: new Date(nowTs).toLocaleDateString("th-TH", {
        day: "numeric",
        month: "short",
        year: "2-digit"
      })
    });
    form.reset();
  }

  saveData();
  renderAll();
});

function deleteTransaction(id) {
  if (editingId === id) {
    cancelEdit();
  }
  transactions = transactions.filter((item) => item.id !== id);
  saveData();
  renderAll();
}

if (clearAllBtn) {
  clearAllBtn.addEventListener("click", () => {
    if (confirm("ต้องการลบประวัติรายการทั้งหมดใช่หรือไม่?")) {
      transactions = [];
      editingId = null;
      if (formTitleEl) formTitleEl.textContent = "📝 เพิ่มรายการใหม่";
      if (submitBtnEl) submitBtnEl.textContent = "บันทึกรายการ";
      if (cancelEditBtn) cancelEditBtn.style.display = "none";
      resetFilters();
      saveData();
      renderAll();
    }
  });
}

if (budgetLimitInput) {
  budgetLimitInput.addEventListener("input", () => {
    budgetLimit = Math.max(0, Number(budgetLimitInput.value) || 0);
    saveData();
    updateSummaryAndBudget();
  });
}

if (budgetPeriodSelect) {
  budgetPeriodSelect.addEventListener("change", (e) => {
    budgetPeriod = e.target.value;
    saveData();
    updateSummaryAndBudget();
  });
}

if (goalNameInput) {
  goalNameInput.addEventListener("input", (e) => {
    goalName = e.target.value;
    saveData();
    updateSavingsGoal();
  });
}

if (goalTargetInput) {
  goalTargetInput.addEventListener("input", (e) => {
    goalTarget = Math.max(1, Number(e.target.value) || 1);
    saveData();
    updateSavingsGoal();
  });
}

periodButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    periodButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    selectedPeriod = btn.dataset.period || "all";
    renderFilteredView();
  });
});

if (filterCategorySelect) {
  filterCategorySelect.addEventListener("change", (e) => {
    selectedCategory = e.target.value;
    renderFilteredView();
  });
}

// ==========================================
// 1. ระบบ Export / Import JSON (สำรองข้อมูลทั้งระบบ)
// ==========================================
function exportToJson() {
  const backupData = {
    app: "PocketMoney Tracker",
    exportedAt: new Date().toISOString(),
    settings: {
      budgetLimit,
      budgetPeriod,
      goalName,
      goalTarget
    },
    transactions
  };

  const jsonStr = JSON.stringify(backupData, null, 2);
  const blob = new Blob([jsonStr], { type: "application/json;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  const todayStr = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `pocketmoney-backup-${todayStr}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  if (syncStatusEl) {
    syncStatusEl.textContent = `✅ ดาวน์โหลดไฟล์สำรอง JSON เรียบร้อยแล้ว (${transactions.length} รายการ)`;
  }
}

function handleImportJson(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      const importedItems = Array.isArray(parsed) ? parsed : parsed.transactions;

      if (!Array.isArray(importedItems)) {
        alert("รูปแบบไฟล์ JSON ไม่ถูกต้อง");
        return;
      }

      if (!confirm(`พบข้อมูล ${importedItems.length} รายการ ต้องการนำเข้าแทนที่ข้อมูลปัจจุบันใช่หรือไม่?`)) {
        return;
      }

      transactions = importedItems;
      if (parsed.settings) {
        if (typeof parsed.settings.budgetLimit === "number") budgetLimit = parsed.settings.budgetLimit;
        if (parsed.settings.budgetPeriod) budgetPeriod = parsed.settings.budgetPeriod;
        if (parsed.settings.goalName) goalName = parsed.settings.goalName;
        if (typeof parsed.settings.goalTarget === "number") goalTarget = parsed.settings.goalTarget;
      }

      if (budgetLimitInput) budgetLimitInput.value = budgetLimit;
      if (budgetPeriodSelect) budgetPeriodSelect.value = budgetPeriod;
      if (goalNameInput) goalNameInput.value = goalName;
      if (goalTargetInput) goalTargetInput.value = goalTarget;

      cancelEdit();
      resetFilters();
      saveData();
      renderAll();

      if (syncStatusEl) {
        syncStatusEl.textContent = `✅ นำเข้าข้อมูลจากไฟล์ JSON สำเร็จ (${transactions.length} รายการ)`;
      }
    } catch (err) {
      alert("ไม่สามารถอ่านไฟล์ JSON ได้ กรุณาตรวจสอบไฟล์อีกครั้ง");
    } finally {
      importJsonFile.value = "";
    }
  };
  reader.readAsText(file, "UTF-8");
}

if (exportJsonBtn) exportJsonBtn.addEventListener("click", exportToJson);
if (importJsonBtn && importJsonFile) {
  importJsonBtn.addEventListener("click", () => importJsonFile.click());
  importJsonFile.addEventListener("change", handleImportJson);
}

// ==========================================
// 2. ระบบเชื่อมต่อ Google Sheets ผ่าน Google Apps Script
// ==========================================
if (gasUrlInput) {
  gasUrlInput.addEventListener("input", (e) => {
    gasWebAppUrl = e.target.value.trim();
    saveData();
  });
}

async function syncToGoogleSheets() {
  const url = (gasUrlInput ? gasUrlInput.value : gasWebAppUrl).trim();
  if (!url || !url.startsWith("https://script.google.com/")) {
    alert("กรุณาวางลิงก์ Google Apps Script Web App ให้ถูกต้องก่อนครับ");
    return;
  }

  gasWebAppUrl = url;
  saveData();

  if (syncSheetsBtn) {
    syncSheetsBtn.disabled = true;
    syncSheetsBtn.textContent = "กำลังส่งข้อมูล...";
  }
  if (syncStatusEl) {
    syncStatusEl.textContent = "⏳ กำลังซิงก์ข้อมูลไปยัง Google Sheets...";
  }

  try {
    // ใช้ mode: "no-cors" และ text/plain เพื่อหลีกเลี่ยง CORS Preflight ของ Google Apps Script
    await fetch(url, {
      method: "POST",
      mode: "no-cors",
      headers: {
        "Content-Type": "text/plain;charset=utf-8"
      },
      body: JSON.stringify({
        budgetLimit,
        budgetPeriod,
        goalName,
        goalTarget,
        transactions
      })
    });

    const timeNow = new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });
    if (syncStatusEl) {
      syncStatusEl.textContent = `✅ ส่งข้อมูล ${transactions.length} รายการขึ้น Google Sheets สำเร็จเมื่อเวลา ${timeNow} น.`;
    }
  } catch (err) {
    if (syncStatusEl) {
      syncStatusEl.textContent = "❌ เกิดข้อผิดพลาดในการเชื่อมต่อ กรุณาตรวจสอบลิงก์ Web App และสิทธิ์การเข้าถึง (Anyone)";
    }
  } finally {
    if (syncSheetsBtn) {
      syncSheetsBtn.disabled = false;
      syncSheetsBtn.textContent = "ส่งขึ้น Google Sheets";
    }
  }
}

if (syncSheetsBtn) {
  syncSheetsBtn.addEventListener("click", syncToGoogleSheets);
}

// ==========================================
// 3. ระบบ Export CSV
// ==========================================
function escapeCsvCell(value) {
  const str = String(value ?? "");
  return `"${str.replace(/"/g, '""')}"`;
}

function exportToCsv() {
  const items = getFilteredTransactions();
  if (!items || items.length === 0) {
    alert("ไม่มีรายการสำหรับส่งออกตามตัวกรองปัจจุบัน");
    return;
  }

  const headers = ["วันที่", "ประเภท", "หมวดหมู่", "รายละเอียด", "จำนวนเงิน (บาท)"];
  const rows = items.map((item) => {
    const typeLabel = item.type === "income" ? "รายรับ" : "รายจ่าย";
    const signedAmount = item.type === "income" ? item.amount : -item.amount;
    return [
      item.date || "",
      typeLabel,
      item.category || "",
      item.note || "",
      signedAmount
    ].map(escapeCsvCell).join(",");
  });

  const csvContent = "\uFEFF" + [headers.map(escapeCsvCell).join(","), ...rows].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  const todayStr = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `pocketmoney-${selectedPeriod}-${todayStr}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

if (exportCsvBtn) {
  exportCsvBtn.addEventListener("click", exportToCsv);
}

// ==========================================
// 4. การคำนวณงบประมาณ เงินออม Insight กราฟ และรายการ
// ==========================================
function updateSummaryAndBudget() {
  const income = transactions
    .filter((t) => t.type === "income")
    .reduce((sum, t) => sum + t.amount, 0);

  const expense = transactions
    .filter((t) => t.type === "expense")
    .reduce((sum, t) => sum + t.amount, 0);

  const periodExpense = getExpenseForBudgetPeriod(budgetPeriod);
  const remainingBudget = budgetLimit - periodExpense;
  const periodText = BUDGET_PERIOD_LABELS[budgetPeriod] || "รายเดือน";

  if (remainingLabelEl) {
    remainingLabelEl.textContent = `งบคงเหลือ (${periodText})`;
  }
  totalBalanceEl.textContent = formatMoney(remainingBudget);
  totalBalanceEl.style.color = remainingBudget < 0 ? "#ef4444" : "#2563eb";
  totalIncomeEl.textContent = formatMoney(income);
  totalExpenseEl.textContent = formatMoney(expense);

  const percent = budgetLimit > 0 ? Math.min(100, Math.round((periodExpense / budgetLimit) * 100)) : 0;
  budgetProgress.style.width = `${percent}%`;

  if (periodExpense > budgetLimit && budgetLimit > 0) {
    budgetProgress.style.backgroundColor = "#ef4444";
    budgetStatus.textContent = `⚠️ ใช้เกินงบ${periodText}! (${formatMoney(periodExpense)} / ${formatMoney(budgetLimit)})`;
  } else if (percent >= 80) {
    budgetProgress.style.backgroundColor = "#f59e0b";
    budgetStatus.textContent = `ใกล้เต็มงบ${periodText}แล้ว: ใช้ไป ${formatMoney(periodExpense)} / ${formatMoney(budgetLimit)} (${percent}%)`;
  } else {
    budgetProgress.style.backgroundColor = "#10b981";
    budgetStatus.textContent = `ใช้ไป${periodText}แล้ว ${formatMoney(periodExpense)} / ${formatMoney(budgetLimit)} (${percent}%)`;
  }

  updateSavingsGoal();
}

function updateSavingsGoal() {
  if (!goalProgressEl || !goalStatusEl) return;

  const income = transactions
    .filter((t) => t.type === "income")
    .reduce((sum, t) => sum + t.amount, 0);

  const expense = transactions
    .filter((t) => t.type === "expense")
    .reduce((sum, t) => sum + t.amount, 0);

  const netSaved = Math.max(0, income - expense);
  const safeTarget = Math.max(1, goalTarget);
  const rawPercent = Math.round((netSaved / safeTarget) * 100);
  const barPercent = Math.min(100, rawPercent);
  const activeTitle = (goalName || "เป้าหมายเงินออม").trim();

  goalProgressEl.style.width = `${barPercent}%`;

  if (netSaved >= safeTarget) {
    goalProgressEl.style.backgroundColor = "#10b981";
    goalStatusEl.textContent = `🎉 บรรลุเป้าหมาย "${activeTitle}" แล้ว! เก็บได้ ${formatMoney(netSaved)} / ${formatMoney(safeTarget)} (${rawPercent}%)`;
  } else {
    goalProgressEl.style.backgroundColor = "#8b5cf6";
    const remaining = safeTarget - netSaved;
    goalStatusEl.textContent = `"${activeTitle}": เก็บได้ ${formatMoney(netSaved)} / ${formatMoney(safeTarget)} (${rawPercent}%) — ขาดอีก ${formatMoney(remaining)}`;
  }
}

function renderInsights() {
  if (!insightListEl) return;

  const expenses = transactions.filter((t) => t.type === "expense");
  if (expenses.length === 0) {
    insightListEl.innerHTML = `
      <div class="insight-item">
        <span>สถานะข้อมูล</span>
        <strong>เริ่มบันทึกรายจ่ายเพื่อให้ระบบวิเคราะห์พฤติกรรมการใช้เงินอัตโนมัติ</strong>
      </div>
    `;
    return;
  }

  const categoryTotals = {};
  let totalExpense = 0;
  expenses.forEach((t) => {
    categoryTotals[t.category] = (categoryTotals[t.category] || 0) + t.amount;
    totalExpense += t.amount;
  });

  const topCategory = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1])[0];
  const topPercent = Math.round((topCategory[1] / totalExpense) * 100);
  const uniqueDays = new Set(expenses.map((t) => t.date)).size || 1;
  const avgPerDay = totalExpense / uniqueDays;
  const maxItem = [...expenses].sort((a, b) => b.amount - a.amount)[0];

  insightListEl.innerHTML = `
    <div class="insight-item warn">
      <span>หมวดหมู่ที่ใช้จ่ายสูงสุด</span>
      <strong>${escapeHtml(topCategory[0])} (${formatMoney(topCategory[1])} • ${topPercent}%)</strong>
    </div>
    <div class="insight-item good">
      <span>ค่าใช้จ่ายเฉลี่ยต่อวัน</span>
      <strong>${formatMoney(avgPerDay)} / วัน (จาก ${uniqueDays} วัน)</strong>
    </div>
    <div class="insight-item">
      <span>รายการจ่ายสูงสุด</span>
      <strong>${escapeHtml(maxItem.note)} (${formatMoney(maxItem.amount)})</strong>
    </div>
  `;
}

function renderHistory(filteredItems) {
  transactionList.innerHTML = "";

  if (!filteredItems || filteredItems.length === 0) {
    transactionList.innerHTML = `<li class="muted-text">ไม่พบรายการตามตัวกรองที่เลือก</li>`;
    return;
  }

  filteredItems.forEach((item) => {
    const li = document.createElement("li");
    li.className = "transaction-item" + (item.id === editingId ? " editing" : "");
    const isIncome = item.type === "income";

    li.innerHTML = `
      <div class="transaction-info">
        <strong>${escapeHtml(item.note)}</strong>
        <small>${escapeHtml(item.category)} • ${escapeHtml(item.date)}</small>
      </div>
      <div class="transaction-right">
        <span class="${isIncome ? "amount-plus" : "amount-minus"}">
          ${isIncome ? "+" : "-"}${formatMoney(item.amount)}
        </span>
        <button type="button" class="edit-btn" onclick="startEditTransaction(${item.id})">แก้ไข</button>
        <button type="button" class="delete-btn" onclick="deleteTransaction(${item.id})">ลบ</button>
      </div>
    `;
    transactionList.appendChild(li);
  });
}

function renderChart(filteredItems) {
  const expenses = (filteredItems || []).filter((t) => t.type === "expense");
  const canvas = document.getElementById("expenseChart");
  const ctx = canvas.getContext("2d");

  if (expenses.length === 0) {
    emptyChartText.style.display = "block";
    if (expenseChart) {
      expenseChart.destroy();
      expenseChart = null;
    }
    return;
  }

  emptyChartText.style.display = "none";

  const categoryTotals = {};
  expenses.forEach((item) => {
    categoryTotals[item.category] = (categoryTotals[item.category] || 0) + item.amount;
  });

  const labels = Object.keys(categoryTotals);
  const data = Object.values(categoryTotals);
  const colors = labels.map((label) => CATEGORY_COLORS[label] || "#6b7280");

  if (expenseChart) {
    expenseChart.destroy();
  }

  expenseChart = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels,
      datasets: [{
        data,
        backgroundColor: colors
      }]
    },
    options: {
      responsive: true,
      plugins: {
        legend: { position: "bottom" }
      }
    }
  });
}

function renderFilteredView() {
  const filtered = getFilteredTransactions();
  renderHistory(filtered);
  renderChart(filtered);
}

function renderAll() {
  updateSummaryAndBudget();
  renderInsights();
  renderFilteredView();
}

renderAll();