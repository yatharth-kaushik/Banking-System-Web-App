/* ==========================================================
   MYBANK — BANKING MANAGEMENT SYSTEM (script.js)
   ========================================================== */

const STORAGE_KEYS = {
  ACCOUNTS: "mybank_accounts",
  TRANSACTIONS: "mybank_transactions",
  CURRENT_USER: "mybank_currentUser",
  TXN_COUNTER: "mybank_txn_counter",
  SAVED_VAULT: "mybank_saved_vault",
  BENEFICIARIES: "mybank_beneficiaries",
  GOALS: "mybank_goals"
};

/* ---------------- DOM REFERENCES ---------------- */
const authPage = document.getElementById("authPage");
const registerPage = document.getElementById("registerPage");
const successPage = document.getElementById("successPage");
const dashboardPage = document.getElementById("dashboardPage");

const loginForm = document.getElementById("loginForm");
const registerForm = document.getElementById("registerForm");
const depositForm = document.getElementById("depositForm");
const withdrawForm = document.getElementById("withdrawForm");
const transferForm = document.getElementById("transferForm");
const changePinForm = document.getElementById("changePinForm");

let isAccNumberVisible = false;
let pendingConfirmAction = null;

/* ==========================================================
   SAFE STORAGE & CRYPTO HELPERS
   ========================================================== */
function safeGetJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function safeSetJSON(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

async function hashPin(pinStr) {
  const clean = String(pinStr).trim();
  if (window.crypto && window.crypto.subtle) {
    const buf = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode("mybank:" + clean));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
  }
  let h = 2166136261;
  for (let i = 0; i < clean.length; i++) {
    h ^= clean.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return "fb_" + (h >>> 0).toString(16);
}

function getAccounts() { return safeGetJSON(STORAGE_KEYS.ACCOUNTS, []); }
function saveAccounts(accounts) { safeSetJSON(STORAGE_KEYS.ACCOUNTS, accounts); }

function getTransactions() { return safeGetJSON(STORAGE_KEYS.TRANSACTIONS, []); }
function saveTransactions(txns) { safeSetJSON(STORAGE_KEYS.TRANSACTIONS, txns); }

function getNextTransactionId() {
  const txns = getTransactions();
  const maxExisting = txns.reduce((m, t) => Math.max(m, Number(t.transactionId) || 0), 0);
  const stored = parseInt(localStorage.getItem(STORAGE_KEYS.TXN_COUNTER) || "0", 10) || 0;
  const next = Math.max(maxExisting, stored) + 1;
  localStorage.setItem(STORAGE_KEYS.TXN_COUNTER, String(next));
  return next;
}

function getCurrentUser() {
  const accNum = sessionStorage.getItem(STORAGE_KEYS.CURRENT_USER) ||
                 localStorage.getItem(STORAGE_KEYS.CURRENT_USER);
  if (!accNum) return null;
  return getAccounts().find(acc => String(acc.accountNumber) === String(accNum)) || null;
}

function setCurrentUser(accountNumber, remember = true) {
  sessionStorage.setItem(STORAGE_KEYS.CURRENT_USER, String(accountNumber));
  if (remember) localStorage.setItem(STORAGE_KEYS.CURRENT_USER, String(accountNumber));
  else localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
}

function clearCurrentUser() {
  sessionStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
  localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
}

/* ==========================================================
   MONEY MATH (INTEGER PAISE) & VALIDATION UTILITIES
   ========================================================== */
function toPaise(amount) {
  const n = Number(amount);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

function fromPaise(paise) {
  return Math.round(paise) / 100;
}

function formatCurrency(amount) {
  const num = Number(amount);
  const safe = Number.isFinite(num) ? num : 0;
  return "₹" + safe.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatDate(dateStr) {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("en-IN", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit"
  });
}

function escapeHtml(str) {
  if (str === undefined || str === null) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function sanitizeCsvCell(value) {
  const str = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function isValidPin(pin) { return /^\d{4}$/.test(String(pin)); }
function isValidAccountNumber(accNum) { return /^\d{10}$/.test(String(accNum)); }
function isValidAmount(amountStr) {
  const s = String(amountStr).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return false;
  const n = Number(s);
  return Number.isFinite(n) && n > 0;
}

function generateAccountNumber() {
  const accounts = getAccounts();
  let accStr = "";
  do {
    const first = Math.floor(1 + Math.random() * 9);
    const rest = Math.floor(Math.random() * 1e9).toString().padStart(9, "0");
    accStr = String(first) + rest;
  } while (accounts.some(acc => String(acc.accountNumber) === accStr));
  return accStr;
}

async function copyToClipboard(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(String(text));
      return true;
    }
  } catch { /* fallback below */ }
  const ta = document.createElement("textarea");
  ta.value = String(text);
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch { ok = false; }
  document.body.removeChild(ta);
  return ok;
}

function showToast(title, message, type = "success") {
  const container = document.getElementById("toastContainer");
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <span class="toast-icon">${type === "success" ? "✅" : "⚠️"}</span>
    <div class="toast-body">
      <strong>${escapeHtml(title)}</strong>
      <p>${escapeHtml(message)}</p>
    </div>
  `;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 4000);
}

/* ==========================================================
   GOOGLE PASSWORD MANAGER & SAVED VAULT AUTOFILL
   ========================================================== */
function getSavedVault() { return safeGetJSON(STORAGE_KEYS.SAVED_VAULT, []); }
function saveToVault(accountNumber, name, pin) {
  const vault = getSavedVault().filter(v => String(v.accountNumber) !== String(accountNumber));
  vault.unshift({ accountNumber: String(accountNumber), name, pin: String(pin) });
  safeSetJSON(STORAGE_KEYS.SAVED_VAULT, vault.slice(0, 6));
  renderSavedVault();
}
function removeFromVault(accountNumber) {
  safeSetJSON(STORAGE_KEYS.SAVED_VAULT, getSavedVault().filter(v => String(v.accountNumber) !== String(accountNumber)));
  renderSavedVault();
}

async function storeBrowserCredential(accountNumber, name, pin) {
  try {
    if (window.PasswordCredential && navigator.credentials && navigator.credentials.store) {
      const cred = new window.PasswordCredential({
        id: String(accountNumber),
        name: name || String(accountNumber),
        password: String(pin)
      });
      await navigator.credentials.store(cred);
    }
  } catch { /* ignore if unsupported on file:// */ }
}

function renderSavedVault() {
  const box = document.getElementById("savedAccountsBox");
  const list = document.getElementById("savedAccountsList");
  const vault = getSavedVault();
  if (!box || !list) return;

  if (vault.length === 0) {
    box.classList.add("hidden");
    list.innerHTML = "";
    return;
  }
  box.classList.remove("hidden");
  list.innerHTML = vault.map(v => `
    <div class="saved-acc-chip" data-acc="${escapeHtml(v.accountNumber)}">
      <span>${escapeHtml(v.name)} (••${escapeHtml(String(v.accountNumber).slice(-4))})</span>
      <button type="button" class="saved-acc-remove" data-remove="${escapeHtml(v.accountNumber)}" title="Remove">&times;</button>
    </div>
  `).join("");
}

/* ==========================================================
   DYNAMIC HEADER AVATAR (GUEST VS LOGGED-IN)
   ========================================================== */
function updateHeaderAvatars(user) {
  const pairs = [
    { circle: document.getElementById("headerAvatarCircle"), label: document.getElementById("headerUserLabel") },
    { circle: document.getElementById("mobileAvatarCircle"), label: document.getElementById("mobileUserLabel") }
  ];
  pairs.forEach(({ circle, label }) => {
    if (!circle || !label) return;
    if (user) {
      circle.classList.remove("guest");
      circle.innerHTML = `
        <svg viewBox="0 0 24 24" fill="#06121b">
          <circle cx="12" cy="8.5" r="4"/>
          <path d="M4.5 20.5c0-3.8 3.4-6.5 7.5-6.5s7.5 2.7 7.5 6.5"/>
        </svg>
        <span class="avatar-status-dot"></span>
      `;
      label.textContent = user.name.split(" ")[0];
    } else {
      circle.classList.add("guest");
      circle.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="8.5" r="3.8" fill="#94a3b8"/>
          <path d="M4.8 20c0-3.5 3.2-6 7.2-6s7.2 2.5 7.2 6" fill="#64748b"/>
        </svg>
      `;
      label.textContent = "Guest";
    }
  });
}

/* ==========================================================
   PAGE & SECTION NAVIGATION
   ========================================================== */
function showPage(page) {
  [authPage, registerPage, successPage, dashboardPage].forEach(p => p.classList.add("hidden"));
  page.classList.remove("hidden");
  if (page === authPage) renderSavedVault();
}

function showSection(sectionId) {
  document.querySelectorAll(".content-section").forEach(sec => sec.classList.add("hidden"));
  const target = document.getElementById(sectionId);
  if (target) target.classList.remove("hidden");

  document.querySelectorAll(".nav-item").forEach(item => {
    item.classList.toggle("active", item.dataset.section === sectionId);
  });

  closeSidebar();
  refreshLiveBalanceBadges();

  if (sectionId === "dashboard-section") renderDashboard();
  if (sectionId === "balance-section") renderBalanceSection();
  if (sectionId === "transfer-section") renderBeneficiaries();
  if (sectionId === "history-section") renderTransactionHistory();
  if (sectionId === "goals-section") renderGoalsPage();
  if (sectionId === "account-section") renderAccountDetails();
}

function refreshLiveBalanceBadges() {
  const user = getCurrentUser();
  const formatted = formatCurrency(user ? user.balance : 0);
  document.querySelectorAll(".live-bal-val").forEach(el => { el.textContent = formatted; });
}

/* ==========================================================
   ACCOUNT CREATION & AUTHENTICATION
   ========================================================== */
async function createAccount(name, pin) {
  const accounts = getAccounts();
  const newAccount = {
    accountNumber: generateAccountNumber(),
    name: name.trim(),
    pinHash: await hashPin(pin),
    balance: 0,
    createdAt: new Date().toISOString()
  };
  accounts.push(newAccount);
  saveAccounts(accounts);
  return newAccount;
}

registerForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = document.getElementById("regName").value.trim();
  const pin = document.getElementById("regPin").value.trim();
  const confirmPin = document.getElementById("regConfirmPin").value.trim();
  const saveVault = document.getElementById("regSaveVaultCheck").checked;

  if (!name) { showToast("Invalid Name", "Account holder name cannot be empty.", "error"); return; }
  if (!isValidPin(pin)) { showToast("Invalid PIN", "PIN must be exactly 4 digits.", "error"); return; }
  if (pin !== confirmPin) { showToast("PIN Mismatch", "PIN and Confirm PIN do not match.", "error"); return; }

  const newAccount = await createAccount(name, pin);

  if (saveVault) {
    saveToVault(newAccount.accountNumber, newAccount.name, pin);
    await storeBrowserCredential(newAccount.accountNumber, newAccount.name, pin);
  }

  const copied = await copyToClipboard(newAccount.accountNumber);
  document.getElementById("successAccNumber").textContent = newAccount.accountNumber;
  document.getElementById("successBalance").textContent = formatCurrency(newAccount.balance);
  document.getElementById("successCopyStatus").textContent = copied
    ? "Account number automatically copied to your clipboard!"
    : "Please copy & save your 10-digit account number below.";

  if (copied) showToast("Account Created & Copied!", `Account ${newAccount.accountNumber} copied to clipboard.`, "success");

  // Pre-fill login form for convenience
  document.getElementById("loginAccountNumber").value = newAccount.accountNumber;
  registerForm.reset();
  showPage(successPage);
});

async function verifyPinForAccount(account, pin) {
  if (account.pinHash) return account.pinHash === (await hashPin(pin));
  // Legacy numeric pin fallback + auto-upgrade
  if (account.pin !== undefined && Number(account.pin) === parseInt(pin, 10)) {
    account.pinHash = await hashPin(pin);
    delete account.pin;
    return true;
  }
  return false;
}

async function login(accountNumber, pin) {
  const accounts = getAccounts();
  const idx = accounts.findIndex(acc => String(acc.accountNumber) === String(accountNumber));
  if (idx === -1) return null;
  const ok = await verifyPinForAccount(accounts[idx], pin);
  if (!ok) return null;
  saveAccounts(accounts);
  return accounts[idx];
}

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const accountNumber = document.getElementById("loginAccountNumber").value.trim();
  const pin = document.getElementById("loginPin").value.trim();
  const remember = document.getElementById("rememberAccountCheck").checked;
  const saveVault = document.getElementById("saveVaultCheck").checked;

  if (!isValidAccountNumber(accountNumber)) {
    showToast("Invalid Account Number", "Please enter a valid 10-digit account number.", "error");
    return;
  }
  if (!isValidPin(pin)) {
    showToast("Invalid PIN", "PIN must be exactly 4 digits.", "error");
    return;
  }

  const account = await login(accountNumber, pin);
  if (!account) {
    showToast("Login Failed", "Invalid Account Number or PIN.", "error");
    return;
  }

  setCurrentUser(account.accountNumber, remember);
  if (saveVault) {
    saveToVault(account.accountNumber, account.name, pin);
    await storeBrowserCredential(account.accountNumber, account.name, pin);
  }
  showToast("Login Successful", `Welcome back, ${account.name}!`, "success");
  loginForm.reset();
  openDashboard();
});

function logout() {
  clearCurrentUser();
  [depositForm, withdrawForm, transferForm, changePinForm].forEach(f => f && f.reset());
  isAccNumberVisible = false;
  updateHeaderAvatars(null);
  showPage(authPage);
  showToast("Logged Out", "You have been logged out safely.", "success");
}

/* ==========================================================
   BANKING OPERATIONS (EXACT PAISE ARITHMETIC)
   ========================================================== */
function updateBalancePaise(accountNumber, newPaise) {
  const accounts = getAccounts();
  const idx = accounts.findIndex(acc => String(acc.accountNumber) === String(accountNumber));
  if (idx !== -1) {
    accounts[idx].balance = fromPaise(newPaise);
    saveAccounts(accounts);
  }
}

function addTransaction(accountNumber, type, amount, balanceAfter) {
  const transactions = getTransactions();
  const record = {
    transactionId: getNextTransactionId(),
    accountNumber: String(accountNumber),
    transactionType: type,
    amount: fromPaise(toPaise(amount)),
    balanceAfter: fromPaise(toPaise(balanceAfter)),
    transactionDate: new Date().toISOString()
  };
  transactions.push(record);
  saveTransactions(transactions);
  return record;
}

function depositMoney(accountNumber, amount) {
  const accounts = getAccounts();
  const account = accounts.find(acc => String(acc.accountNumber) === String(accountNumber));
  if (!account) return { success: false, message: "Account not found." };

  const newPaise = toPaise(account.balance) + toPaise(amount);
  const newBalance = fromPaise(newPaise);
  updateBalancePaise(accountNumber, newPaise);
  addTransaction(accountNumber, "Deposit", amount, newBalance);
  return { success: true, balance: newBalance };
}

function withdrawMoney(accountNumber, amount) {
  const accounts = getAccounts();
  const account = accounts.find(acc => String(acc.accountNumber) === String(accountNumber));
  if (!account) return { success: false, message: "Account not found." };

  const balPaise = toPaise(account.balance);
  const amtPaise = toPaise(amount);
  if (amtPaise > balPaise) return { success: false, message: "Insufficient Balance!" };

  const newPaise = balPaise - amtPaise;
  const newBalance = fromPaise(newPaise);
  updateBalancePaise(accountNumber, newPaise);
  addTransaction(accountNumber, "Withdraw", amount, newBalance);
  return { success: true, balance: newBalance };
}

function transferMoney(senderAccNumber, receiverAccNumber, amount) {
  const accounts = getAccounts();
  const senderIdx = accounts.findIndex(acc => String(acc.accountNumber) === String(senderAccNumber));
  const receiverIdx = accounts.findIndex(acc => String(acc.accountNumber) === String(receiverAccNumber));

  if (senderIdx === -1) return { success: false, message: "Sender account not found." };
  if (receiverIdx === -1) return { success: false, message: "Receiver account not found." };
  if (String(senderAccNumber) === String(receiverAccNumber)) {
    return { success: false, message: "You cannot transfer money to your own account." };
  }

  const senderPaise = toPaise(accounts[senderIdx].balance);
  const amtPaise = toPaise(amount);
  if (amtPaise > senderPaise) return { success: false, message: "Insufficient Balance!" };

  const receiverPaise = toPaise(accounts[receiverIdx].balance);
  accounts[senderIdx].balance = fromPaise(senderPaise - amtPaise);
  accounts[receiverIdx].balance = fromPaise(receiverPaise + amtPaise);
  saveAccounts(accounts);

  addTransaction(senderAccNumber, "Transfer Sent", amount, accounts[senderIdx].balance);
  addTransaction(receiverAccNumber, "Transfer Received", amount, accounts[receiverIdx].balance);

  return {
    success: true,
    senderBalance: accounts[senderIdx].balance,
    receiverName: accounts[receiverIdx].name
  };
}

/* ==========================================================
   CONFIRMATION MODAL
   ========================================================== */
function openConfirmModal(title, message, rows, onApprove) {
  document.getElementById("confirmTxnTitle").textContent = title;
  document.getElementById("confirmTxnMessage").textContent = message;
  document.getElementById("confirmTxnDetails").innerHTML = rows.map(r => `
    <div class="confirm-row"><span>${escapeHtml(r.label)}</span><strong>${escapeHtml(r.value)}</strong></div>
  `).join("");
  pendingConfirmAction = onApprove;
  document.getElementById("confirmTxnModal").classList.remove("hidden");
}

function closeConfirmModal() {
  document.getElementById("confirmTxnModal").classList.add("hidden");
  pendingConfirmAction = null;
}

/* ==========================================================
   BENEFICIARIES & SAVINGS GOALS
   ========================================================== */
function getUserBeneficiaries(accountNumber) {
  const all = safeGetJSON(STORAGE_KEYS.BENEFICIARIES, {});
  return all[String(accountNumber)] || [];
}
function saveUserBeneficiaries(accountNumber, list) {
  const all = safeGetJSON(STORAGE_KEYS.BENEFICIARIES, {});
  all[String(accountNumber)] = list;
  safeSetJSON(STORAGE_KEYS.BENEFICIARIES, all);
}

function renderBeneficiaries() {
  const user = getCurrentUser();
  if (!user) return;
  const list = getUserBeneficiaries(user.accountNumber);
  const wrap = document.getElementById("beneficiariesList");

  if (list.length === 0) {
    wrap.innerHTML = `<p class="muted" style="font-size:0.85rem;">No saved beneficiaries yet.</p>`;
    return;
  }
  wrap.innerHTML = list.map((b, idx) => `
    <div class="beneficiary-item">
      <div>
        <strong>${escapeHtml(b.nickname)}</strong>
        <span>${escapeHtml(b.accountNumber)}</span>
      </div>
      <div class="beneficiary-actions">
        <button type="button" class="btn-copy-sm" data-ben-use="${escapeHtml(b.accountNumber)}">Select</button>
        <button type="button" class="btn-copy-sm" style="color:var(--danger);border-color:rgba(255,92,114,0.3);background:var(--danger-soft);" data-ben-del="${idx}">×</button>
      </div>
    </div>
  `).join("");
}

function getUserGoals(accountNumber) {
  const all = safeGetJSON(STORAGE_KEYS.GOALS, {});
  return all[String(accountNumber)] || [];
}
function saveUserGoals(accountNumber, list) {
  const all = safeGetJSON(STORAGE_KEYS.GOALS, {});
  all[String(accountNumber)] = list;
  safeSetJSON(STORAGE_KEYS.GOALS, all);
}

function renderGoalsPage() {
  const user = getCurrentUser();
  if (!user) return;
  const goals = getUserGoals(user.accountNumber);
  const grid = document.getElementById("goalsGrid");

  if (goals.length === 0) {
    grid.innerHTML = `<div class="card empty-state"><p>No savings goals yet. Create your first goal above!</p></div>`;
    return;
  }
  grid.innerHTML = goals.map(g => {
    const pct = Math.min(100, (toPaise(g.saved) / Math.max(toPaise(g.target), 1)) * 100);
    return `
      <div class="card goal-card">
        <div class="table-card-header" style="margin-bottom:0;">
          <h3>${escapeHtml(g.title)}</h3>
          <span class="pill-mint">${pct.toFixed(0)}%</span>
        </div>
        <div class="goal-progress-track"><div class="goal-progress-fill" style="width:${pct}%"></div></div>
        <div class="muted" style="font-size:0.84rem;">${formatCurrency(g.saved)} of ${formatCurrency(g.target)}</div>
        <div class="goal-actions">
          <input type="number" min="1" step="0.01" placeholder="Amount ₹" id="goalAmt_${g.id}">
          <button type="button" class="btn btn-primary btn-sm" data-goal-add="${g.id}">+ Add</button>
          <button type="button" class="btn btn-outline btn-sm" data-goal-sub="${g.id}">Withdraw</button>
        </div>
      </div>
    `;
  }).join("");
}

function renderDashGoalsPreview() {
  const user = getCurrentUser();
  if (!user) return;
  const goals = getUserGoals(user.accountNumber);
  const wrap = document.getElementById("dashGoalsPreview");
  if (goals.length === 0) {
    wrap.innerHTML = `<p class="muted" style="font-size:0.85rem;">No goals yet. Create one in Savings Goals!</p>`;
    return;
  }
  wrap.innerHTML = goals.slice(0, 2).map(g => {
    const pct = Math.min(100, (toPaise(g.saved) / Math.max(toPaise(g.target), 1)) * 100);
    return `
      <div style="margin-bottom:12px;">
        <div style="display:flex;justify-content:space-between;font-size:0.84rem;margin-bottom:5px;">
          <strong>${escapeHtml(g.title)}</strong>
          <span class="text-mint">${pct.toFixed(0)}%</span>
        </div>
        <div class="goal-progress-track"><div class="goal-progress-fill" style="width:${pct}%"></div></div>
      </div>
    `;
  }).join("");
}

/* ==========================================================
   RENDER DASHBOARD, CHART, BALANCE, DETAILS & HISTORY
   ========================================================== */
function openDashboard() {
  const user = getCurrentUser();
  if (!user) {
    updateHeaderAvatars(null);
    showPage(authPage);
    return;
  }
  updateHeaderAvatars(user);
  showPage(dashboardPage);
  showSection("dashboard-section");
}

function renderDashboard() {
  const user = getCurrentUser();
  if (!user) return;
  updateHeaderAvatars(user);
  refreshLiveBalanceBadges();

  document.getElementById("welcomeName").textContent = `Welcome back, ${user.name}!`;
  document.getElementById("dashBalance").textContent = formatCurrency(user.balance);
  document.getElementById("dashHolderName").textContent = user.name;
  const accStr = String(user.accountNumber);
  document.getElementById("dashAccNumber").textContent = isAccNumberVisible
    ? accStr
    : `•••• ••${accStr.slice(-4)}`;

  const transactions = getTransactions().filter(t => String(t.accountNumber) === accStr);

  const totalDeposits = fromPaise(transactions
    .filter(t => t.transactionType === "Deposit" || t.transactionType === "Transfer Received" || t.transactionType === "Goal Withdraw")
    .reduce((sum, t) => sum + toPaise(t.amount), 0));

  const totalWithdrawals = fromPaise(transactions
    .filter(t => t.transactionType === "Withdraw" || t.transactionType === "Transfer Sent" || t.transactionType === "Goal Deposit")
    .reduce((sum, t) => sum + toPaise(t.amount), 0));

  document.getElementById("statDeposits").textContent = formatCurrency(totalDeposits);
  document.getElementById("statWithdrawals").textContent = formatCurrency(totalWithdrawals);
  document.getElementById("statTxnCount").textContent = transactions.length;

  renderCashflowChart(transactions);
  renderDashGoalsPreview();

  const recent = [...transactions].sort((a, b) => b.transactionId - a.transactionId).slice(0, 5);
  renderTransactionTable(recent, "recentTxnTableWrap");
}

function renderCashflowChart(transactions) {
  const wrap = document.getElementById("cashflowChartWrap");
  const last7 = [...transactions].sort((a, b) => a.transactionId - b.transactionId).slice(-7);

  if (last7.length === 0) {
    wrap.innerHTML = `<div class="empty-state" style="padding:24px;"><p>Make a deposit or transfer to see your cashflow curve.</p></div>`;
    return;
  }

  const vals = last7.map(t => Number(t.balanceAfter) || 0);
  const maxVal = Math.max(...vals, 1);
  const w = 420;
  const h = 135;
  const padL = 18;
  const padR = 18;
  const padT = 16;
  const padB = 24;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;

  const coords = vals.map((v, i) => ({
    x: padL + (vals.length === 1 ? innerW / 2 : (i / (vals.length - 1)) * innerW),
    y: padT + innerH - (v / maxVal) * innerH,
    v,
    label: `#${last7[i].transactionId}`
  }));

  let line = `M${coords[0].x},${coords[0].y}`;
  for (let i = 1; i < coords.length; i++) {
    const prev = coords[i - 1];
    const curr = coords[i];
    const cx = (prev.x + curr.x) / 2;
    line += ` C${cx},${prev.y} ${cx},${curr.y} ${curr.x},${curr.y}`;
  }
  const area = `${line} L${coords[coords.length - 1].x},${padT + innerH} L${coords[0].x},${padT + innerH} Z`;

  wrap.innerHTML = `
    <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:145px;display:block;">
      <defs>
        <linearGradient id="mbCashFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#22d3a8" stop-opacity="0.36"/>
          <stop offset="100%" stop-color="#22d3a8" stop-opacity="0.02"/>
        </linearGradient>
      </defs>
      <line x1="${padL}" y1="${padT + innerH}" x2="${w - padR}" y2="${padT + innerH}" stroke="white" stroke-opacity="0.08"/>
      <path d="${area}" fill="url(#mbCashFill)"/>
      <path d="${line}" fill="none" stroke="#22d3a8" stroke-width="3" stroke-linecap="round"/>
      ${coords.map(c => `
        <circle cx="${c.x}" cy="${c.y}" r="4.5" fill="#22d3a8" stroke="#060a17" stroke-width="2">
          <title>${c.label}: ${formatCurrency(c.v)}</title>
        </circle>
        <text x="${c.x}" y="${h - 5}" text-anchor="middle" font-size="10" fill="#93a0bd">${c.label}</text>
      `).join("")}
    </svg>
  `;
}

function renderBalanceSection() {
  const user = getCurrentUser();
  if (!user) return;
  document.getElementById("balName").textContent = user.name;
  document.getElementById("balAccNumber").textContent = user.accountNumber;
  document.getElementById("balAmount").textContent = formatCurrency(user.balance);
}

function renderAccountDetails() {
  const user = getCurrentUser();
  if (!user) return;
  document.getElementById("profileAvatar").textContent = user.name.charAt(0).toUpperCase();
  document.getElementById("accName").textContent = user.name;
  document.getElementById("accNumber").textContent = user.accountNumber;
  document.getElementById("accBalance").textContent = formatCurrency(user.balance);
  document.getElementById("accCreated").textContent = user.createdAt ? formatDate(user.createdAt) : "N/A";
}

function getFilteredHistoryTransactions() {
  const user = getCurrentUser();
  if (!user) return [];
  const search = document.getElementById("historySearchInput").value.trim().toLowerCase();
  const type = document.getElementById("historyTypeFilter").value;
  const dateIso = document.getElementById("historyDateFilter").value;

  return getTransactions()
    .filter(t => String(t.accountNumber) === String(user.accountNumber))
    .filter(t => {
      if (type !== "all" && t.transactionType !== type) return false;
      if (dateIso) {
        const d = new Date(t.transactionDate);
        const txnIso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        if (txnIso !== dateIso) return false;
      }
      if (search && !String(t.transactionId).includes(search) && !t.transactionType.toLowerCase().includes(search)) {
        return false;
      }
      return true;
    })
    .sort((a, b) => b.transactionId - a.transactionId);
}

function renderTransactionHistory() {
  renderTransactionTable(getFilteredHistoryTransactions(), "historyTableWrap");
}

function renderTransactionTable(transactions, containerId) {
  const container = document.getElementById(containerId);
  if (!transactions || transactions.length === 0) {
    container.innerHTML = `<div class="empty-state"><div class="empty-icon">🧾</div><p>No transactions found.</p></div>`;
    return;
  }
  const badgeClassMap = {
    "Deposit": "badge-deposit",
    "Withdraw": "badge-withdraw",
    "Transfer Sent": "badge-sent",
    "Transfer Received": "badge-received",
    "Goal Deposit": "badge-withdraw",
    "Goal Withdraw": "badge-deposit"
  };
  const rows = transactions.map(t => `
    <tr>
      <td>#${escapeHtml(t.transactionId)}</td>
      <td><span class="badge ${badgeClassMap[t.transactionType] || ""}">${escapeHtml(t.transactionType)}</span></td>
      <td>${formatCurrency(t.amount)}</td>
      <td>${formatCurrency(t.balanceAfter)}</td>
      <td>${escapeHtml(formatDate(t.transactionDate))}</td>
    </tr>
  `).join("");

  container.innerHTML = `
    <table>
      <thead><tr><th>Transaction ID</th><th>Type</th><th>Amount</th><th>Balance After</th><th>Date &amp; Time</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}

function exportHistoryToCSV() {
  const rowsData = getFilteredHistoryTransactions();
  if (rowsData.length === 0) {
    showToast("No Data", "No transactions available to export.", "error");
    return;
  }
  const headers = ["Transaction ID", "Type", "Amount (INR)", "Balance After (INR)", "Date"];
  const lines = [headers.map(sanitizeCsvCell).join(",")];
  rowsData.forEach(t => {
    lines.push([t.transactionId, t.transactionType, t.amount, t.balanceAfter, formatDate(t.transactionDate)].map(sanitizeCsvCell).join(","));
  });
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `mybank_statement_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  showToast("Statement Exported", "CSV statement downloaded successfully.", "success");
}

/* ==========================================================
   CUSTOM GLASSMORPHIC DATE PICKER & SELECT DROPDOWN
   ========================================================== */
let activePop = null;
function closeAllPopovers() {
  if (activePop) { activePop.remove(); activePop = null; }
}

function initGlassWidgets() {
  // Date Picker
  document.querySelectorAll('input[type="date"]').forEach(input => {
    if (input.dataset.glassInit) return;
    input.dataset.glassInit = "1";
    const wrap = document.createElement("div");
    wrap.className = "glass-date-wrap";
    input.parentNode.insertBefore(wrap, input);
    input.classList.add("hidden");
    wrap.appendChild(input);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "glass-date-trigger";
    const lbl = document.createElement("span");
    lbl.textContent = "Filter by Date";
    btn.appendChild(lbl);
    btn.insertAdjacentHTML("beforeend", `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`);
    wrap.appendChild(btn);
    input._lbl = lbl;

    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const same = activePop && activePop._target === input;
      closeAllPopovers();
      if (!same) openDatePopover(input, btn);
    });
  });

  // Select Dropdown
  document.querySelectorAll("select").forEach(select => {
    if (select.dataset.glassInit) return;
    select.dataset.glassInit = "1";
    const wrap = document.createElement("div");
    wrap.className = "glass-select-wrap";
    select.parentNode.insertBefore(wrap, select);
    select.classList.add("hidden");
    wrap.appendChild(select);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "glass-select-trigger";
    const lbl = document.createElement("span");
    lbl.textContent = select.options[select.selectedIndex]?.textContent || "Select";
    btn.appendChild(lbl);
    btn.insertAdjacentHTML("beforeend", `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="6 9 12 15 18 9"/></svg>`);
    wrap.appendChild(btn);
    select._lbl = lbl;

    select.addEventListener("change", () => {
      lbl.textContent = select.options[select.selectedIndex]?.textContent || "Select";
    });

    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const same = activePop && activePop._target === select;
      closeAllPopovers();
      if (!same) openSelectPopover(select, btn);
    });
  });

  document.addEventListener("click", (e) => {
    if (activePop && !e.target.closest(".glass-date-popover") && !e.target.closest(".glass-select-popover")) {
      closeAllPopovers();
    }
  });
}

function openDatePopover(input, trigger) {
  const base = input.value ? new Date(input.value + "T00:00:00") : new Date();
  let y = base.getFullYear(), m = base.getMonth();
  const pop = document.createElement("div");
  pop.className = "glass-date-popover";
  pop._target = input;
  document.body.appendChild(pop);
  activePop = pop;

  const rect = trigger.getBoundingClientRect();
  pop.style.top = Math.min(rect.bottom + 6, window.innerHeight - 320) + "px";
  pop.style.left = Math.min(rect.left, window.innerWidth - 286) + "px";

  function render() {
    const title = new Date(y, m, 1).toLocaleString("en-US", { month: "long", year: "numeric" });
    const first = new Date(y, m, 1).getDay();
    const total = new Date(y, m + 1, 0).getDate();
    const todayStr = new Date().toISOString().slice(0, 10);
    let cells = "";
    for (let i = 0; i < first; i++) cells += `<button type="button" class="gdp-day muted" disabled></button>`;
    for (let d = 1; d <= total; d++) {
      const iso = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      cells += `<button type="button" class="gdp-day ${iso === todayStr ? "today" : ""} ${iso === input.value ? "selected" : ""}" data-iso="${iso}">${d}</button>`;
    }
    pop.innerHTML = `
      <div class="gdp-header"><span class="gdp-title">${escapeHtml(title)}</span><div class="gdp-nav"><button type="button" data-n="-1">‹</button><button type="button" data-n="1">›</button></div></div>
      <div class="gdp-weekdays"><span>Su</span><span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span></div>
      <div class="gdp-days">${cells}</div>
      <div class="gdp-footer"><button type="button" data-a="clear">Clear</button><button type="button" data-a="today">Today</button></div>
    `;
    pop.querySelectorAll("[data-n]").forEach(b => b.addEventListener("click", (e) => {
      e.stopPropagation(); m += Number(b.dataset.n);
      if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; }
      render();
    }));
    pop.querySelectorAll("[data-iso]").forEach(b => b.addEventListener("click", (e) => {
      e.stopPropagation(); input.value = b.dataset.iso; input._lbl.textContent = b.dataset.iso;
      input.dispatchEvent(new Event("change", { bubbles: true })); closeAllPopovers();
    }));
    pop.querySelector('[data-a="clear"]').addEventListener("click", (e) => {
      e.stopPropagation(); input.value = ""; input._lbl.textContent = "Filter by Date";
      input.dispatchEvent(new Event("change", { bubbles: true })); closeAllPopovers();
    });
    pop.querySelector('[data-a="today"]').addEventListener("click", (e) => {
      e.stopPropagation(); input.value = todayStr; input._lbl.textContent = todayStr;
      input.dispatchEvent(new Event("change", { bubbles: true })); closeAllPopovers();
    });
  }
  render();
}

function openSelectPopover(select, trigger) {
  const pop = document.createElement("div");
  pop.className = "glass-select-popover";
  pop._target = select;
  pop.innerHTML = Array.from(select.options).map((o, i) => `
    <button type="button" class="gsp-option ${i === select.selectedIndex ? "selected" : ""}" data-idx="${i}">${escapeHtml(o.textContent)}</button>
  `).join("");
  document.body.appendChild(pop);
  activePop = pop;

  const rect = trigger.getBoundingClientRect();
  pop.style.minWidth = Math.max(rect.width, 170) + "px";
  pop.style.top = (rect.bottom + 6) + "px";
  pop.style.left = Math.min(rect.left, window.innerWidth - 190) + "px";

  pop.querySelectorAll(".gsp-option").forEach(b => b.addEventListener("click", (e) => {
    e.stopPropagation();
    select.selectedIndex = Number(b.dataset.idx);
    select._lbl.textContent = select.options[select.selectedIndex].textContent;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    closeAllPopovers();
  }));
}

/* ==========================================================
   EVENT BINDINGS & INIT
   ========================================================== */
const sidebar = document.getElementById("sidebar");
const sidebarOverlay = document.getElementById("sidebarOverlay");
function openSidebar() { sidebar.classList.add("open"); sidebarOverlay.classList.remove("hidden"); }
function closeSidebar() { sidebar.classList.remove("open"); sidebarOverlay.classList.add("hidden"); }

document.getElementById("menuToggleBtn").addEventListener("click", openSidebar);
document.getElementById("sidebarCloseBtn").addEventListener("click", closeSidebar);
sidebarOverlay.addEventListener("click", closeSidebar);

document.getElementById("logoutBtn").addEventListener("click", logout);
document.getElementById("showRegisterBtn").addEventListener("click", () => showPage(registerPage));
document.getElementById("backToLoginBtn").addEventListener("click", () => showPage(authPage));
document.getElementById("goToLoginBtn").addEventListener("click", () => showPage(authPage));

// Navigation
document.querySelectorAll(".nav-item, .quick-btn, .link-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    if (btn.dataset.section) showSection(btn.dataset.section);
  });
});

// PIN Eye Toggles
document.querySelectorAll("[data-toggle-pin]").forEach(btn => {
  btn.addEventListener("click", () => {
    const target = document.getElementById(btn.dataset.togglePin);
    if (target) target.type = target.type === "password" ? "text" : "password";
  });
});

// Saved Accounts Quick-Fill Clicks
document.getElementById("savedAccountsList").addEventListener("click", (e) => {
  const removeBtn = e.target.closest("[data-remove]");
  if (removeBtn) {
    e.stopPropagation();
    removeFromVault(removeBtn.dataset.remove);
    return;
  }
  const chip = e.target.closest("[data-acc]");
  if (!chip) return;
  const entry = getSavedVault().find(v => String(v.accountNumber) === chip.dataset.acc);
  if (entry) {
    document.getElementById("loginAccountNumber").value = entry.accountNumber;
    document.getElementById("loginPin").value = entry.pin;
    showToast("Autofilled", `Filled account & PIN for ${entry.name}.`, "success");
  }
});

// Copy Account Number Buttons & Visibility Toggle
document.getElementById("copySuccessAccBtn").addEventListener("click", async () => {
  const val = document.getElementById("successAccNumber").textContent;
  if (await copyToClipboard(val)) showToast("Copied!", "Account number copied to clipboard.", "success");
});
document.getElementById("copyDashAccBtn").addEventListener("click", async () => {
  const user = getCurrentUser();
  if (user && await copyToClipboard(user.accountNumber)) showToast("Copied!", "Account number copied.", "success");
});
document.getElementById("copyBalAccBtn").addEventListener("click", async () => {
  const user = getCurrentUser();
  if (user && await copyToClipboard(user.accountNumber)) showToast("Copied!", "Account number copied.", "success");
});
document.getElementById("copyDetailsAccBtn").addEventListener("click", async () => {
  const user = getCurrentUser();
  if (user && await copyToClipboard(user.accountNumber)) showToast("Copied!", "Account number copied.", "success");
});
document.getElementById("toggleAccVisBtn").addEventListener("click", () => {
  isAccNumberVisible = !isAccNumberVisible;
  renderDashboard();
});

// Deposit Form
depositForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const amount = document.getElementById("depositAmount").value.trim();
  if (!isValidAmount(amount)) {
    showToast("Invalid Amount", "Enter a valid amount greater than ₹0 (max 2 decimals).", "error");
    return;
  }
  const user = getCurrentUser();
  if (!user) { logout(); return; }
  const res = depositMoney(user.accountNumber, amount);
  if (res.success) {
    showToast("Deposit Successful", `${formatCurrency(amount)} deposited. Balance: ${formatCurrency(res.balance)}`, "success");
    depositForm.reset();
    refreshLiveBalanceBadges();
    renderDashboard();
  } else {
    showToast("Deposit Failed", res.message, "error");
  }
});

// Withdraw Form (with Confirmation Modal)
withdrawForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const amount = document.getElementById("withdrawAmount").value.trim();
  if (!isValidAmount(amount)) {
    showToast("Invalid Amount", "Enter a valid amount greater than ₹0 (max 2 decimals).", "error");
    return;
  }
  const user = getCurrentUser();
  if (!user) { logout(); return; }

  openConfirmModal(
    "Confirm Withdrawal",
    "Please review your withdrawal details before proceeding.",
    [
      { label: "Account Number", value: user.accountNumber },
      { label: "Withdraw Amount", value: formatCurrency(amount) },
      { label: "Current Balance", value: formatCurrency(user.balance) }
    ],
    () => {
      const res = withdrawMoney(user.accountNumber, amount);
      if (res.success) {
        showToast("Withdrawal Successful", `${formatCurrency(amount)} withdrawn. Balance: ${formatCurrency(res.balance)}`, "success");
        withdrawForm.reset();
        refreshLiveBalanceBadges();
        renderDashboard();
      } else {
        showToast("Withdrawal Failed", res.message, "error");
      }
    }
  );
});

// Transfer Form (with Confirmation Modal)
transferForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const receiverAcc = document.getElementById("transferAccNumber").value.trim();
  const amount = document.getElementById("transferAmount").value.trim();

  if (!isValidAccountNumber(receiverAcc)) {
    showToast("Invalid Account", "Enter a valid 10-digit receiver account number.", "error");
    return;
  }
  if (!isValidAmount(amount)) {
    showToast("Invalid Amount", "Enter a valid amount greater than ₹0 (max 2 decimals).", "error");
    return;
  }
  const user = getCurrentUser();
  if (!user) { logout(); return; }
  if (String(user.accountNumber) === receiverAcc) {
    showToast("Transfer Failed", "You cannot transfer money to your own account.", "error");
    return;
  }

  const receiver = getAccounts().find(a => String(a.accountNumber) === receiverAcc);
  if (!receiver) {
    showToast("Receiver Not Found", "No account exists with that 10-digit number.", "error");
    return;
  }

  openConfirmModal(
    "Confirm Money Transfer",
    "Verify receiver details before sending funds.",
    [
      { label: "Receiver Name", value: receiver.name },
      { label: "Receiver Account", value: receiverAcc },
      { label: "Transfer Amount", value: formatCurrency(amount) }
    ],
    () => {
      const res = transferMoney(user.accountNumber, receiverAcc, amount);
      if (res.success) {
        showToast("Transfer Successful!", `Sent ${formatCurrency(amount)} to ${res.receiverName}.`, "success");
        transferForm.reset();
        refreshLiveBalanceBadges();
        renderDashboard();
      } else {
        showToast("Transfer Failed", res.message, "error");
      }
    }
  );
});

// Confirmation Modal Buttons
document.getElementById("approveTxnBtn").addEventListener("click", () => {
  if (typeof pendingConfirmAction === "function") pendingConfirmAction();
  closeConfirmModal();
});
document.getElementById("cancelTxnBtn").addEventListener("click", closeConfirmModal);
document.getElementById("confirmTxnModal").addEventListener("click", (e) => {
  if (e.target.id === "confirmTxnModal") closeConfirmModal();
});

// Beneficiaries
document.getElementById("addBeneficiaryForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const user = getCurrentUser();
  if (!user) return;
  const nickname = document.getElementById("benNickname").value.trim();
  const acc = document.getElementById("benAccNumber").value.trim();
  if (!nickname || !isValidAccountNumber(acc)) {
    showToast("Invalid Beneficiary", "Provide a nickname and valid 10-digit account number.", "error");
    return;
  }
  const list = getUserBeneficiaries(user.accountNumber);
  if (list.some(b => b.accountNumber === acc)) {
    showToast("Already Saved", "This beneficiary is already saved.", "error");
    return;
  }
  list.push({ nickname, accountNumber: acc });
  saveUserBeneficiaries(user.accountNumber, list);
  e.target.reset();
  renderBeneficiaries();
  showToast("Beneficiary Saved", `${nickname} added to Quick Pay.`, "success");
});

document.getElementById("beneficiariesList").addEventListener("click", (e) => {
  const user = getCurrentUser();
  if (!user) return;
  const useBtn = e.target.closest("[data-ben-use]");
  if (useBtn) {
    document.getElementById("transferAccNumber").value = useBtn.dataset.benUse;
    return;
  }
  const delBtn = e.target.closest("[data-ben-del]");
  if (delBtn) {
    const list = getUserBeneficiaries(user.accountNumber);
    list.splice(Number(delBtn.dataset.benDel), 1);
    saveUserBeneficiaries(user.accountNumber, list);
    renderBeneficiaries();
  }
});

// Savings Goals
document.getElementById("createGoalForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const user = getCurrentUser();
  if (!user) return;
  const title = document.getElementById("goalTitleInput").value.trim();
  const target = document.getElementById("goalTargetInput").value.trim();
  if (!title || !isValidAmount(target)) {
    showToast("Invalid Goal", "Enter a goal title and valid target amount.", "error");
    return;
  }
  const goals = getUserGoals(user.accountNumber);
  goals.push({ id: Date.now(), title, target: fromPaise(toPaise(target)), saved: 0 });
  saveUserGoals(user.accountNumber, goals);
  e.target.reset();
  renderGoalsPage();
  showToast("Goal Created", `"${title}" added to your Savings Goals.`, "success");
});

document.getElementById("goalsGrid").addEventListener("click", (e) => {
  const user = getCurrentUser();
  if (!user) return;
  const addBtn = e.target.closest("[data-goal-add]");
  const subBtn = e.target.closest("[data-goal-sub]");
  if (!addBtn && !subBtn) return;

  const goalId = Number((addBtn || subBtn).dataset.goalAdd || (addBtn || subBtn).dataset.goalSub);
  const amtInput = document.getElementById("goalAmt_" + goalId);
  const amt = amtInput ? amtInput.value.trim() : "";
  if (!isValidAmount(amt)) {
    showToast("Invalid Amount", "Enter a valid amount (max 2 decimals).", "error");
    return;
  }

  const goals = getUserGoals(user.accountNumber);
  const goal = goals.find(g => g.id === goalId);
  if (!goal) return;

  const amtPaise = toPaise(amt);
  const balPaise = toPaise(user.balance);
  const savedPaise = toPaise(goal.saved);

  if (addBtn) {
    if (amtPaise > balPaise) { showToast("Insufficient Balance", "Not enough main balance.", "error"); return; }
    const newBal = fromPaise(balPaise - amtPaise);
    updateBalancePaise(user.accountNumber, balPaise - amtPaise);
    goal.saved = fromPaise(savedPaise + amtPaise);
    addTransaction(user.accountNumber, "Goal Deposit", amt, newBal);
    showToast("Goal Funded!", `Added ${formatCurrency(amt)} to "${goal.title}".`, "success");
  } else {
    if (amtPaise > savedPaise) { showToast("Exceeds Goal Balance", "Not enough saved in this goal.", "error"); return; }
    const newBal = fromPaise(balPaise + amtPaise);
    updateBalancePaise(user.accountNumber, balPaise + amtPaise);
    goal.saved = fromPaise(savedPaise - amtPaise);
    addTransaction(user.accountNumber, "Goal Withdraw", amt, newBal);
    showToast("Withdrawn from Goal", `Moved ${formatCurrency(amt)} back to main balance.`, "success");
  }

  saveUserGoals(user.accountNumber, goals);
  refreshLiveBalanceBadges();
  renderGoalsPage();
});

// History Filters & Export
["historySearchInput", "historyTypeFilter", "historyDateFilter"].forEach(id => {
  const el = document.getElementById(id);
  el.addEventListener("input", renderTransactionHistory);
  el.addEventListener("change", renderTransactionHistory);
});
document.getElementById("clearHistoryFiltersBtn").addEventListener("click", () => {
  document.getElementById("historySearchInput").value = "";
  const typeEl = document.getElementById("historyTypeFilter");
  typeEl.value = "all";
  if (typeEl._lbl) typeEl._lbl.textContent = "All Types";
  const dateEl = document.getElementById("historyDateFilter");
  dateEl.value = "";
  if (dateEl._lbl) dateEl._lbl.textContent = "Filter by Date";
  renderTransactionHistory();
});
document.getElementById("exportHistoryCsvBtn").addEventListener("click", exportHistoryToCSV);

// Change PIN
changePinForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const currentPin = document.getElementById("currentPin").value.trim();
  const newPin = document.getElementById("newPin").value.trim();
  const confirmNewPin = document.getElementById("confirmNewPin").value.trim();

  if (!isValidPin(currentPin) || !isValidPin(newPin)) {
    showToast("Invalid PIN", "PINs must be exactly 4 digits.", "error");
    return;
  }
  if (newPin === currentPin) {
    showToast("Same PIN", "New PIN must be different from your current PIN.", "error");
    return;
  }
  if (newPin !== confirmNewPin) {
    showToast("PIN Mismatch", "New PIN and Confirm PIN do not match.", "error");
    return;
  }

  const user = getCurrentUser();
  if (!user) { logout(); return; }

  const accounts = getAccounts();
  const idx = accounts.findIndex(acc => String(acc.accountNumber) === String(user.accountNumber));
  if (idx === -1 || !(await verifyPinForAccount(accounts[idx], currentPin))) {
    showToast("Change PIN Failed", "Current PIN is incorrect.", "error");
    return;
  }

  accounts[idx].pinHash = await hashPin(newPin);
  delete accounts[idx].pin;
  saveAccounts(accounts);

  // Update saved vault if present
  const vault = getSavedVault();
  const vIdx = vault.findIndex(v => String(v.accountNumber) === String(user.accountNumber));
  if (vIdx !== -1) {
    vault[vIdx].pin = newPin;
    safeSetJSON(STORAGE_KEYS.SAVED_VAULT, vault);
  }

  changePinForm.reset();
  showToast("PIN Changed", "Your PIN has been updated securely!", "success");
});

// Numeric input sanitization
document.querySelectorAll('input[inputmode="numeric"]').forEach(input => {
  input.addEventListener("input", () => { input.value = input.value.replace(/\D/g, ""); });
});

// Escape key closes modal/popovers
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeConfirmModal();
    closeAllPopovers();
  }
});

// Init
document.addEventListener("DOMContentLoaded", () => {
  initGlassWidgets();
  renderSavedVault();
  const user = getCurrentUser();
  if (user) openDashboard();
  else {
    updateHeaderAvatars(null);
    showPage(authPage);
  }
});
