<div align="center">

# 💳 DiJüzdan

**Calm, privacy-first personal finance — cash flow, credit cards, loans, savings goals, and investments in one offline-ready PWA.**

[![Live Demo](https://img.shields.io/badge/Live_Demo-dijuzdan.vercel.app-0f766e?style=for-the-badge&logo=vercel&logoColor=white)](https://dijuzdan.vercel.app)
[![Version](https://img.shields.io/badge/Version-v1.6.3-10b981?style=for-the-badge)](https://github.com/serhatozeren/dijuzdan)
[![PWA Ready](https://img.shields.io/badge/PWA-Offline_Ready-b87a28?style=for-the-badge&logo=pwa&logoColor=white)](#)
[![Supabase](https://img.shields.io/badge/Sync-Supabase_Realtime-3ecf8e?style=for-the-badge&logo=supabase&logoColor=white)](#)

[Try Live App](https://dijuzdan.vercel.app) · [Features](#-key-features) · [Architecture](#-project-structure) · [Getting Started](#-getting-started) · [Roadmap](#-roadmap)

</div>

---

## ✨ Why DiJüzdan?

Most finance apps either lock basic features behind subscriptions, clutter the screen with spreadsheet noise, or ask for your banking passwords. **DiJüzdan** is built around three principles:

- **Zero Bank Credentials:** Never connects to your bank accounts. Use it completely locally in **Guest Mode**, or sign in for real-time cross-device sync.
- **No Double-Counting:** Strict separation between cash/bank expenses, credit card purchases, card bill payments, and inter-account transfers keeps your net worth and analytics mathematically accurate.
- **Calm, Fast UX:** Designed with a signature **Cream (Calm)** theme alongside Dark & Light modes, zero build overhead, and full offline PWA support.

---

## 🚀 Key Features

### 📊 Dashboard & Visual Analytics
- **4 Core Live Metrics:** Current Cash, Net Available Balance, Dynamic Daily Spending Limit (divided across remaining days in the month), and Net Worth.
- **12-Month Net Worth Timeline & Cash Flow Chart:** Draggable/scrollable monthly income vs. expense bar chart paired with an area timeline.
- **Interactive Expense & Income Donut Charts:** Precision SVG arc charts with hover tooltips, click-to-filter into Daily Flow, and an optional **"Include Credit Cards"** toggle that automatically excludes card bill payments to prevent double-counting.
- **"What If I Buy This?" Simulator:** Test cash or installment purchases (with custom interest rates and currencies) against your daily spending limit before spending a dime.
- **Smart Monthly Insights & One-Click PDF Report:** Automatic month-over-month spending comparisons, end-of-month projections, and a printable/PDF Monthly Financial Report.

### ⚡ Daily Flow & Frictionless Entry
- **Spending Heatmap Calendar:** Visual daily spending intensity relative to your daily limit, with instant search, tag chips, and type filters (`Income`, `Expense`, `Card`, `EFT/FAST`, `Transfer`).
- **Inline Math Calculator:** Type expressions like `140+65+30` or `450/3` directly in amount fields (evaluated via a custom recursive-descent parser — no `eval()`).
- **Receipt OCR Scanner:** Scan receipts or screenshots directly from your camera or gallery using client-side `Tesseract.js`.
- **Split Bill & Quick Templates:** Split shared expenses with friends to automatically log receivables under Upcoming Income, and save frequent purchases as one-tap templates.
- **Bank Accounts & Transfer Commissions:** Drag-and-drop reordering on desktop (arrow controls on mobile), Sort by Balance, Hide Empty Accounts, and inter-account transfers with optional **EFT/FAST/Havale fee** tracking (deducted only from the sender account).

### 💳 Cards, Loans, Subscriptions & Calendar Reminders
- **Credit Cards:** Track limits, single/installment purchases, interest rates, minimum payments, and statement/due dates.
- **Loans & Subscriptions:** Monitor active loan installments (including early/discounted payments) and recurring subscriptions.
- **Calendar Export (`.ics`):** Export upcoming payment dates with 1-day-prior reminders straight to Apple Calendar or Google Calendar.

### 🎯 Savings Goals & Investment Portfolio
- **Multi-Currency Savings Goals (Kumbara):** Track target goals with past-dated transfers and currency conversions.
- **Investment Portfolio:** Track Gold (Gram, Quarter, Half, Full, Republic/Ata, 22K Bracelet), FX, Funds, and Stocks with **live price updates** and a sale modal supporting custom dates and commission/tax deductions.

### 🔒 Privacy, Security & Reliability
- **4-Digit PIN Lock:** Protect the app on startup with full desktop keyboard support (`0–9`, `Backspace`, `Delete`/`Esc`) and secure recovery.
- **Privacy Mode:** One-click balance masking (`•••• ₺`) for checking finances in public.
- **Undo & Recently Deleted:** Instant toast undo plus a 10-item recovery history in Settings.
- **Offline-First PWA:** Installable on iOS, Android, and desktop with Service Worker caching and automatic cloud sync when back online.

---

## 🛠️ Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Core** | Vanilla JavaScript (ES6+, zero-build modular architecture), HTML5, CSS3 |
| **Styling & Icons** | Tailwind CSS, Custom CSS Variables (Cream / Dark / Light themes), Lucide Icons |
| **Backend & Sync** | Supabase (Authentication + PostgreSQL + Realtime Subscriptions) |
| **Offline & Mobile** | Progressive Web App (Service Worker + Web App Manifest) |
| **Client-Side OCR** | Tesseract.js (`tur+eng`) |
| **Live Market Data** | Open Exchange Rates API, Frankfurter API, Gold API |
| **Hosting** | Vercel |

---

## 📁 Project Structure

```text
dijuzdan/
├── index.html          # App shell, layout, and script imports
├── style.css           # Theme tokens (Cream, Dark, Light) & print/PDF styles
├── config.js           # App constants, categories, themes, and Supabase config
├── core.js             # State, math parser, metrics, Auth/Sync, PIN lock, Undo
├── dashboard.js        # KPIs, Net Worth timeline, Donut charts, Simulator, PDF report
├── flow.js             # Daily Flow, heatmap calendar, search & card-expense integration
├── quick-add.js        # Quick Entry modal, Templates, Split Bill, Transfer fees, OCR
├── cards.js            # Credit cards, installments, statement & payment engine
├── loans.js            # Loan tracking & early payment calculator
├── subscriptions.js    # Recurring subscriptions manager
├── upcoming.js         # Upcoming receivables & planned expenses
├── goals.js            # Savings goals (Kumbara) & currency exchange transfers
├── investments.js      # Investment portfolio, gold subtypes, live prices & asset sales
├── ics-export.js       # Calendar (.ics) payment reminder generator
├── settings.js         # Themes, custom categories, currencies, backups, Recently Deleted
├── help.js             # Built-in searchable help center
├── feedback.js         # User feedback module
└── sw.js               # Service Worker for offline PWA caching
