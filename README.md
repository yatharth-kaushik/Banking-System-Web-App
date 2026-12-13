<div align="center">

<!-- Animated Wave Header -->
<img src="https://capsule-render.vercel.app/api?type=waving&color=0:071026,50:5b7cfa,100:22d3a8&height=210&section=header&text=MyBank%20%E2%80%94%20Digital%20Banking%20System&fontSize=36&fontColor=ffffff&animation=fadeIn&fontAlignY=38&desc=Neo-Fintech%20Glassmorphic%20Banking%20%E2%80%A2%20Instant%20Transfers%20%26%20Savings%20Goals&descAlignY=60&descSize=16" width="100%" alt="MyBank Header Banner"/>

<!-- Animated Typing Tagline -->
<a href="#features">
  <img src="https://readme-typing-svg.demolab.com?font=Plus+Jakarta+Sans&weight=700&size=20&duration=3000&pause=1000&color=22D3A8&center=true&vCenter=true&width=640&lines=Instant+Transfers+with+Confirmation;Exact+Paise+Precision+%26+Cashflow+Analytics;SHA-256+PIN+Security+%26+Auto-Copy+Account+ID;Savings+Goals+%2B+Saved+Beneficiaries" alt="Typing SVG" />
</a>

<br/>

<!-- Tech & Feature Badges -->
<p>
  <img src="https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white" alt="HTML5"/>
  <img src="https://img.shields.io/badge/CSS3-Neo--Fintech_Glass-5b7cfa?style=for-the-badge&logo=css3&logoColor=white" alt="CSS3"/>
  <img src="https://img.shields.io/badge/JavaScript-Vanilla_ES6+-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black" alt="JavaScript"/>
  <img src="https://img.shields.io/badge/Security-SHA--256_PIN-22d3a8?style=for-the-badge" alt="SHA-256"/>
  <img src="https://img.shields.io/badge/Responsive-All_Mobiles-10b981?style=for-the-badge" alt="Responsive"/>
</p>

</div>

---

## ✨ Overview

**MyBank** is a modern, client-side **Banking Management System** built with **HTML5, CSS3, and Vanilla JavaScript**. Styled with a **Neo-Fintech Glassmorphic Dark** interface, it simulates real-world digital banking — complete with virtual card management, exact integer-paise arithmetic, SHA-256 PIN security, savings goals, saved beneficiaries, and filterable CSV statements.

---

## 🚀 Key Features

| Feature | Description |
| :--- | :--- |
| 💳 **Virtual Bank Card** | Interactive balance card with account number show/hide toggle, one-click copy, and holder status. |
| 🔑 **Auto-Copy & Quick Autofill** | Automatically copies newly generated 10-digit account numbers to the clipboard and supports both native password managers and an in-app **Saved Accounts** quick-fill bar. |
| 📈 **Cashflow Overview** | Smooth SVG area curve tracking recent balance changes, paired with Inflow, Outflow, and Transaction KPIs. |
| ✅ **Confirmed Transfers & Withdrawals** | Review receiver name, account number, and amount in a confirmation modal before funds move. |
| 🤝 **Saved Beneficiaries (Quick Pay)** | Save frequent recipient accounts with nicknames for one-click transfer entry. |
| 🎯 **Savings Goals (Pots)** | Create target savings goals, allocate funds from your main balance, or withdraw back anytime. |
| 📋 **Filterable Statements & CSV** | Search and filter Transaction History by type or date using glassmorphic popovers, and export formula-safe CSV statements. |
| 📱 **Mobile-First Responsive** | Adapts cleanly across phones, tablets, and desktops with a slide-out glassy sidebar. |

---

## 🛠️ Project Structure

```text
banking-system/
├── index.html              # Auth flow, glassy sidebar, dashboard & banking views
├── style.css               # Neo-Fintech Glassmorphic Dark theme & responsive rules
├── script.js               # Paise-exact ledger, SHA-256 PINs, charts, goals & CSV
├── mybank-logo-icon.png    # Custom MyBank rounded icon & favicon
└── README.md               # Project documentation
```

---

## ⚡ Quick Start

1. Open `index.html` in any modern browser (or launch with VS Code **Live Server**).
2. Click **Create New Account**, enter your name and a 4-digit PIN — your new 10-digit account number is **automatically copied** and saved for quick autofill.
3. Explore **Deposit**, **Withdraw**, **Transfer**, **Savings Goals**, and **Transaction History**.

---

## 🛡️ Security & Engineering Highlights

- **Exact Integer-Paise Arithmetic:** Prevents floating-point rounding drift across deposits, withdrawals, transfers, and savings goals.
- **SHA-256 PIN Hashing:** Preserves leading zeros (e.g., `0123`) and never stores plaintext PINs in account records.
- **XSS & CSV Injection Protection:** Escapes all dynamic text in toasts/tables and neutralizes formula-prefixed CSV cells.

---

<div align="center">

<!-- Animated Wave Footer -->
<img src="https://capsule-render.vercel.app/api?type=waving&color=0:22d3a8,50:5b7cfa,100:071026&height=120&section=footer" width="100%" alt="MyBank Footer"/>

**Built with ❤️ for modern digital banking.**

</div>
