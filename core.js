// =============================================================================
// DiJüzdan v1.6.3 — Çekirdek Motoru (core.js)
// Hesap makinesi, formatlama, Gizlilik Modu, Geri Al (Undo), PWA kurulumu,
// Supabase Auth / Şifre Sıfırlama, Tam İzole Depolama, Canlı Senkronizasyon,
// Çevrimdışı Destek (Service Worker), Grafik Dışına Dokununca Kapatma,
// İlk Giriş Karşılama & Gizlilik Turu ve 4 Haneli PIN Kilidi
// =============================================================================

let sbClient = null;
let realtimeChannel = null;
let cloudSaveTimer = null;
let lastUndoSnapshot = null;
let undoExpireTimer = null;

// =============================================================================
// 1. GÜVENLİ ARİTMETİK ÇÖZÜCÜ (Hücre İçi Hesap Makinesi — eval() KULLANILMAZ)
// =============================================================================
function evaluateMathExpression(rawInput) {
  if (rawInput === null || rawInput === undefined) return null;
  const cleaned = String(rawInput).replace(/,/g, '.').replace(/\s+/g, '').replace(/^=/, '');
  if (!cleaned || !/^[0-9+\-*/().]+$/.test(cleaned)) return null;

  const tokens = [];
  let i = 0;
  while (i < cleaned.length) {
    const ch = cleaned[i];
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < cleaned.length && /[0-9.]/.test(cleaned[i])) numStr += cleaned[i++];
      if ((numStr.match(/\./g) || []).length > 1) return null;
      const val = parseFloat(numStr);
      if (isNaN(val)) return null;
      tokens.push({ type: 'num', value: val });
    } else if ('+-*/()'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
    } else {
      return null;
    }
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpr() {
    let left = parseTerm();
    if (left === null) return null;
    while (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const right = parseTerm();
      if (right === null) return null;
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm() {
    let left = parseFactor();
    if (left === null) return null;
    while (peek() && peek().type === 'op' && (peek().value === '*' || peek().value === '/')) {
      const op = consume().value;
      const right = parseFactor();
      if (right === null) return null;
      if (op === '/' && right === 0) return null;
      left = op === '*' ? left * right : left / right;
    }
    return left;
  }

  function parseFactor() {
    const tok = peek();
    if (!tok) return null;
    if (tok.type === 'op' && (tok.value === '+' || tok.value === '-')) {
      consume();
      const val = parseFactor();
      if (val === null) return null;
      return tok.value === '-' ? -val : val;
    }
    if (tok.type === 'op' && tok.value === '(') {
      consume();
      const val = parseExpr();
      if (val === null) return null;
      if (!peek() || peek().value !== ')') return null;
      consume();
      return val;
    }
    if (tok.type === 'num') {
      consume();
      return tok.value;
    }
    return null;
  }

  const res = parseExpr();
  if (res === null || pos !== tokens.length || !isFinite(res)) return null;
  return Math.round(res * 100) / 100;
}

// =============================================================================
// 2. GENEL YARDIMCILAR, TARİH & PARA BİRİMİ FORMATLAMA (GİZLİLİK MODLU)
// =============================================================================
function uid() {
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
}

function escapeHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getCardGradient(themeId) {
  const t = CARD_THEMES.find((x) => x.id === themeId) || CARD_THEMES[2];
  return `linear-gradient(135deg, ${t.c1}, ${t.c2})`;
}

function toISODate(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getTodayISO() {
  return toISODate(new Date());
}

function getMonthKey(iso) {
  return String(iso || getTodayISO()).slice(0, 7);
}

function addMonthsISO(iso, monthsToAdd) {
  const [y, m, d] = iso.split('-').map(Number);
  const target = new Date(y, m - 1 + monthsToAdd, 1);
  const maxDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(d, maxDay));
  return toISODate(target);
}

function formatDateTR(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS_TR[m - 1]} ${y}`;
}

function formatShortDateTR(iso) {
  if (!iso) return '';
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS_TR[m - 1].slice(0, 3)}`;
}

function formatMonthKeyTR(monthKey) {
  const [y, m] = monthKey.split('-').map(Number);
  return `${MONTHS_TR[m - 1]} ${y}`;
}

function getDaysRemainingInMonth() {
  const now = new Date();
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return Math.max(1, lastDay - now.getDate() + 1);
}

function getDaysUntilDayOfMonth(targetDay) {
  const now = new Date();
  const today = now.getDate();
  const y = now.getFullYear();
  const m = now.getMonth();
  let targetDate;
  if (targetDay >= today) {
    const maxD = new Date(y, m + 1, 0).getDate();
    targetDate = new Date(y, m, Math.min(targetDay, maxD));
  } else {
    const maxD = new Date(y, m + 2, 0).getDate();
    targetDate = new Date(y, m + 1, Math.min(targetDay, maxD));
  }
  const diffMs = targetDate.setHours(0, 0, 0, 0) - new Date(y, m, today).setHours(0, 0, 0, 0);
  return Math.max(0, Math.round(diffMs / 86400000));
}

function getStartOfWeek(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = (day === 0 ? -6 : 1) - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function getCurrencies() {
  return appState.data.currencies || [];
}

function getCurrencyObj(code) {
  return (
    getCurrencies().find((c) => c.code === code) || {
      code: 'TRY',
      symbol: '₺',
      name: 'Türk Lirası',
      rateToTRY: 1,
      isBase: true
    }
  );
}

function getCurrencySymbol(code) {
  return getCurrencyObj(code).symbol;
}

function getCurrencyRate(code) {
  return Number(getCurrencyObj(code).rateToTRY) || 1;
}

function getCategories(kind = 'expense') {
  const defaults = kind === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const custom = (appState.data?.customCategories || [])
    .filter((c) => c.kind === kind)
    .map((c) => c.name);
  return Array.from(new Set([...defaults, ...custom]));
}

function getCategoryColor(name, fallbackIdx = 0) {
  if (appState.data?.categoryColors?.[name]) return appState.data.categoryColors[name];
  const custom = (appState.data?.customCategories || []).find((c) => c.name === name);
  if (custom?.color) return custom.color;
  return CHART_COLORS[fallbackIdx % CHART_COLORS.length];
}

function convertFromTRY(amountTRY, targetCode) {
  if (targetCode === 'TRY') return amountTRY;
  return amountTRY / getCurrencyRate(targetCode);
}

function getAmountTRY(tx) {
  const rate = tx.currency === 'TRY' ? 1 : (tx.rateToTRY || getCurrencyRate(tx.currency) || 1);
  const feeTRY = Math.max(0, Number(tx.bankFeeTRY) || 0);
  return Math.round(((Number(tx.amount) || 0) * rate + feeTRY) * 100) / 100;
}

function isPrivacyOn() {
  return Boolean(appState.data?.settings?.privacyMode);
}

function formatMoney(amount, currencyCode = 'TRY', ignorePrivacy = false) {
  const sym = getCurrencySymbol(currencyCode);
  if (!ignorePrivacy && isPrivacyOn()) return `•••• ${sym}`;
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(safe);
  return `${formatted} ${sym}`;
}

function fmtDisplay(amountTRY, ignorePrivacy = false) {
  const target = appState.data?.settings?.displayCurrency || 'TRY';
  return formatMoney(convertFromTRY(amountTRY, target), target, ignorePrivacy);
}

function formatPercentTR(rate, maxDecimals = 2) {
  const safe = Number.isFinite(Number(rate)) ? Number(rate) : 0;
  return new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals
  }).format(safe);
}

function formatDonutCenter(amountTRY) {
  const target = appState.data?.settings?.displayCurrency || 'TRY';
  const sym = getCurrencySymbol(target);
  if (isPrivacyOn()) return { text: `•••• ${sym}`, sizeClass: 'text-sm' };

  const val = convertFromTRY(amountTRY || 0, target);
  const abs = Math.abs(val);
  let text = '';
  if (abs >= 1_000_000_000) {
    text = `${(val / 1_000_000_000).toFixed(2).replace('.', ',')} Mr ${sym}`;
  } else if (abs >= 1_000_000) {
    text = `${(val / 1_000_000).toFixed(2).replace('.', ',')} Mn ${sym}`;
  } else {
    const hasCents = Math.abs(val - Math.round(val)) > 0.005;
    text = `${new Intl.NumberFormat('tr-TR', {
      minimumFractionDigits: hasCents ? 2 : 0,
      maximumFractionDigits: hasCents ? 2 : 0
    }).format(val)} ${sym}`;
  }
  const len = text.length;
  const sizeClass = len > 13 ? 'text-[11px]' : len > 10 ? 'text-xs' : 'text-sm';
  return { text, sizeClass };
}

function buildCurrencyOptionsHTML(selectedCode = 'TRY') {
  return getCurrencies()
    .map(
      (c) =>
        `<option value="${escapeHTML(c.code)}" ${c.code === selectedCode ? 'selected' : ''}>${escapeHTML(c.code)} (${escapeHTML(c.symbol)})</option>`
    )
    .join('');
}

// =============================================================================
// 3. GLASSMORPHIC FLOATING TOOLTIP MOTORU
// =============================================================================
function showGlassTooltip(event, htmlContent) {
  const el = document.getElementById('kf-glass-tooltip');
  if (!el) return;
  el.innerHTML = htmlContent;
  el.style.opacity = '1';
  moveGlassTooltip(event);
}

function moveGlassTooltip(event) {
  const el = document.getElementById('kf-glass-tooltip');
  if (!el || el.style.opacity === '0') return;
  const pad = 16;
  const rect = el.getBoundingClientRect();
  let x = event.clientX + pad;
  let y = event.clientY - rect.height / 2;
  if (x + rect.width > window.innerWidth - 12) x = event.clientX - rect.width - pad;
  if (y < 12) y = 12;
  if (y + rect.height > window.innerHeight - 12) y = window.innerHeight - rect.height - 12;
  el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
}

function hideGlassTooltip() {
  const el = document.getElementById('kf-glass-tooltip');
  if (!el) return;
  el.style.opacity = '0';
}

// =============================================================================
// 4. ÖRNEK VERİ ÜRETİCİ, NORMALİZASYON & TAM İZOLE DEPOLAMA SERVİSİ
// =============================================================================
function createSampleData() {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const todayDay = now.getDate();

  const makeDate = (monthOffset, day) => {
    const target = new Date(y, m + monthOffset, 1);
    const maxDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    target.setDate(Math.min(day, maxDay));
    return toISODate(target);
  };
  const clampToday = (d) => Math.min(d, Math.max(1, todayDay));

  const currencies = [
    { code: 'TRY', symbol: '₺', name: 'Türk Lirası', rateToTRY: 1, isBase: true },
    { code: 'EUR', symbol: '€', name: 'Euro', rateToTRY: 37.5, isDefault: true },
    { code: 'USD', symbol: '$', name: 'Amerikan Doları', rateToTRY: 35.2, isDefault: true }
  ];

  const bankZiraat = 'bank-ziraat';
  const bankEnpara = 'bank-enpara';
  const bankNakit = 'bank-nakit';

  const bankAccounts = [
    { id: bankZiraat, name: 'Ziraat Bankası', type: 'Vadesiz TL', balance: 11450, currency: 'TRY', color: '#b94a3e' },
    { id: bankEnpara, name: 'Enpara', type: 'Günlük Birikim', balance: 8250, currency: 'TRY', color: '#0f766e' },
    { id: bankNakit, name: 'Nakit Cüzdan', type: 'Eldeki Nakit', balance: 1650, currency: 'TRY', color: '#10b981' }
  ];

  const cardBonus = 'card-bonus';
  const cardMax = 'card-max';

  const creditCards = [
    {
      id: cardBonus,
      name: 'Garanti Bonus',
      bankName: 'Garanti BBVA',
      theme: 'emerald',
      limit: 45000,
      interestRate: 4.25,
      installmentInterestRate: 3.49,
      statementDay: 18,
      dueDay: 28,
      paidAmount: 0
    },
    {
      id: cardMax,
      name: 'İş Bankası Maximum',
      bankName: 'Türkiye İş Bankası',
      theme: 'midnight',
      limit: 30000,
      interestRate: 4.0,
      installmentInterestRate: 2.95,
      statementDay: 10,
      dueDay: 20,
      paidAmount: 0
    }
  ];

  const cardExpenses = [
    {
      id: uid(), cardId: cardBonus, title: '27" IPS Monitör', category: 'Teknoloji',
      date: makeDate(-1, 20), principal: 9000, installments: 3, paidInstallments: 1, interestRate: 2.5,
      tags: ['teknoloji', 'taksit'], note: 'Vade farklı 3 taksit'
    },
    {
      id: uid(), cardId: cardBonus, title: 'Haftalık Süpermarket', category: 'Market',
      date: makeDate(0, clampToday(4)), principal: 2350, installments: 1, paidInstallments: 0, interestRate: 0,
      tags: ['market'], note: 'Tek çekim'
    },
    {
      id: uid(), cardId: cardBonus, title: 'Kışlık Mont', category: 'Giyim & Kişisel',
      date: makeDate(0, clampToday(6)), principal: 4200, installments: 4, paidInstallments: 0, interestRate: 3.49,
      tags: ['giyim', 'taksit'], note: '4 taksitli alışveriş'
    },
    {
      id: uid(), cardId: cardMax, title: 'Uçak Bileti (Gidiş-Dönüş)', category: 'Ulaşım',
      date: makeDate(0, clampToday(3)), principal: 3600, installments: 2, paidInstallments: 0, interestRate: 0,
      tags: ['seyahat', 'taksit'], note: 'Vade farksız 2 taksit'
    },
    {
      id: uid(), cardId: cardMax, title: 'Spotify & Bulut Depolama', category: 'Faturalar & Abonelik',
      date: makeDate(0, clampToday(2)), principal: 310, installments: 1, paidInstallments: 0, interestRate: 0,
      tags: ['abonelik'], note: 'Otomatik ödeme'
    }
  ];

  const historicalSeed = [
    { off: -9, inc: 16500, exp: 13200, cat: 'Barınma / Yurt' },
    { off: -8, inc: 17800, exp: 14100, cat: 'Market' },
    { off: -7, inc: 19200, exp: 16800, cat: 'Sosyal & Keyfi' },
    { off: -6, inc: 18500, exp: 15200, cat: 'Barınma / Yurt' },
    { off: -5, inc: 20400, exp: 15900, cat: 'Market' },
    { off: -4, inc: 22400, exp: 24200, cat: 'Sosyal & Keyfi' },
    { off: -3, inc: 21000, exp: 15900, cat: 'Barınma / Yurt' },
    { off: -2, inc: 24500, exp: 15450, cat: 'Dışarıda Yemek' }
  ];

  const transactions = [];
  historicalSeed.forEach((h) => {
    transactions.push(
      { id: uid(), kind: 'income', status: 'realized', title: 'Burs & Ek Gelir', amount: h.inc, currency: 'TRY', rateToTRY: 1, date: makeDate(h.off, 5), category: 'Maaş / Burs', bankAccountId: bankZiraat, tags: ['burs'], note: '' },
      { id: uid(), kind: 'expense', status: 'realized', title: 'Aylık Harcamalar', amount: h.exp, currency: 'TRY', rateToTRY: 1, date: makeDate(h.off, 14), category: h.cat, bankAccountId: bankEnpara, tags: ['aylık'], note: '' }
    );
  });

  transactions.push(
    { id: uid(), kind: 'income', status: 'realized', title: 'KYK & Vakıf Bursu', amount: 14500, currency: 'TRY', rateToTRY: 1, date: makeDate(-1, 5), category: 'Maaş / Burs', bankAccountId: bankZiraat, tags: ['burs', 'düzenli'], note: '' },
    { id: uid(), kind: 'income', status: 'realized', title: 'Freelance Arayüz Tasarımı', amount: 300, currency: 'EUR', rateToTRY: 37.5, date: makeDate(-1, 18), category: 'Part-Time / Freelance', bankAccountId: bankEnpara, tags: ['freelance', 'euro'], note: 'Landing page' },
    { id: uid(), kind: 'expense', status: 'realized', expenseSubtype: 'sabit', title: 'Yurt / Kira Payı', amount: 7500, currency: 'TRY', rateToTRY: 1, date: makeDate(-1, 3), category: 'Barınma / Yurt', bankAccountId: bankZiraat, tags: ['sabit', 'kira'], note: 'Aylık barınma' },
    { id: uid(), kind: 'expense', status: 'realized', expenseSubtype: 'sabit', title: 'Telefon & İnternet Faturası', amount: 480, currency: 'TRY', rateToTRY: 1, date: makeDate(-1, 12), category: 'Faturalar & Abonelik', bankAccountId: bankZiraat, tags: ['sabit', 'fatura'], note: 'Mobil hat' },
    { id: uid(), kind: 'expense', status: 'realized', expenseSubtype: 'sabit', title: 'Spor Salonu Üyeliği', amount: 1100, currency: 'TRY', rateToTRY: 1, date: makeDate(-1, 15), category: 'Sağlık', bankAccountId: bankEnpara, tags: ['sabit', 'spor'], note: '' },
    { id: uid(), kind: 'expense', status: 'realized', title: 'Market & Mutfak', amount: 3400, currency: 'TRY', rateToTRY: 1, date: makeDate(-1, 19), category: 'Market', bankAccountId: bankEnpara, tags: ['market'], note: '' },

    { id: uid(), kind: 'income', status: 'realized', title: 'KYK & Vakıf Bursu', amount: 14500, currency: 'TRY', rateToTRY: 1, date: makeDate(0, clampToday(2)), category: 'Maaş / Burs', bankAccountId: bankZiraat, tags: ['burs', 'düzenli'], note: 'Bu ayki burs yattı' },
    { id: uid(), kind: 'income', status: 'realized', title: 'Part-Time Asistanlık', amount: 8500, currency: 'TRY', rateToTRY: 1, date: makeDate(0, clampToday(5)), category: 'Part-Time / Freelance', bankAccountId: bankEnpara, tags: ['maaş'], note: 'Üniversite laboratuvar desteği' },
    { id: uid(), kind: 'expense', status: 'realized', title: 'Yemeksepeti & Kahve', amount: 1850, currency: 'TRY', rateToTRY: 1, date: makeDate(0, clampToday(3)), category: 'Dışarıda Yemek', bankAccountId: bankEnpara, tags: ['yemek', 'keyfi'], note: '' },
    { id: uid(), kind: 'expense', status: 'realized', title: 'Beşiktaş Arkadaş Yemeği', amount: 2450, currency: 'TRY', rateToTRY: 1, date: makeDate(0, clampToday(7)), category: 'Dışarıda Yemek', bankAccountId: bankNakit, tags: ['yemek', 'ortak-harcama'], note: 'Limit aşımı örneği' },
    { id: uid(), kind: 'expense', status: 'realized', title: 'İstanbulkart Aylık Abonman', amount: 420, currency: 'TRY', rateToTRY: 1, date: makeDate(0, clampToday(1)), category: 'Ulaşım', bankAccountId: bankZiraat, tags: ['ulaşım'], note: 'Mavi kart' },
    { id: uid(), kind: 'expense', status: 'realized', title: 'Haftalık Market Alışverişi', amount: 2180, currency: 'TRY', rateToTRY: 1, date: makeDate(0, clampToday(4)), category: 'Market', bankAccountId: bankEnpara, tags: ['market'], note: '' },
    { id: uid(), kind: 'expense', status: 'realized', title: 'Konser & Etkinlik', amount: 950, currency: 'TRY', rateToTRY: 1, date: makeDate(0, clampToday(8)), category: 'Sosyal & Keyfi', bankAccountId: bankNakit, tags: ['keyfi'], note: '' },

    { id: uid(), kind: 'upcoming_income', status: 'pending', certainty: 'kesin', title: 'Ortak Yemek Alacağı (Mert)', amount: 1225, currency: 'TRY', rateToTRY: 1, date: makeDate(0, Math.min(28, todayDay + 3)), category: 'Alacak Tahsilatı', bankAccountId: bankEnpara, tags: ['geri-alınacak'], note: 'Yemek payı' },
    { id: uid(), kind: 'upcoming_income', status: 'pending', certainty: 'kesin', title: 'Web Tasarım 2. Ödeme', amount: 200, currency: 'USD', rateToTRY: 35.2, date: makeDate(0, Math.min(28, todayDay + 6)), category: 'Part-Time / Freelance', bankAccountId: bankEnpara, tags: ['freelance', 'dolar'], note: 'Proje teslimi' },
    { id: uid(), kind: 'upcoming_income', status: 'pending', certainty: 'muhtemel', title: 'Eski Kulaklık Satışı', amount: 2400, currency: 'TRY', rateToTRY: 1, date: makeDate(0, Math.min(28, todayDay + 10)), category: 'Satış / İkinci El', bankAccountId: bankNakit, tags: ['satış'], note: 'İlanda bekliyor' },

    { id: uid(), kind: 'upcoming_expense', status: 'pending', expenseSubtype: 'tek_seferlik', title: 'Diş Hekimi Kontrolü', amount: 1600, currency: 'TRY', rateToTRY: 1, date: makeDate(0, Math.min(28, todayDay + 5)), category: 'Sağlık', bankAccountId: bankZiraat, tags: ['sağlık'], note: 'Rutin kontrol' }
  );

  const investments = [
    { id: uid(), name: 'Gram Altın', type: 'Altın', quantity: 6.5, avgCost: 2850, currentPrice: 3340 },
    { id: uid(), name: 'Amerikan Doları (USD)', type: 'Döviz', quantity: 450, avgCost: 33.4, currentPrice: 35.2 },
    { id: uid(), name: 'BIST Teknoloji Fonu (TTE)', type: 'Fon', quantity: 1200, avgCost: 9.8, currentPrice: 11.45 }
  ];

  const savingsGoals = [
    {
      id: uid(),
      name: 'Acil Durum Fonu',
      targetAmount: 30000,
      currentAmount: 12500,
      color: '#0f766e',
      deadline: makeDate(6, 1)
    },
    {
      id: uid(),
      name: 'Yaz Tatili',
      targetAmount: 20000,
      currentAmount: 6500,
      color: '#b87a28',
      deadline: makeDate(5, 15)
    }
  ];

  const quickTemplates = [
    {
      id: uid(),
      title: 'Sabah Kahvesi',
      amount: 120,
      currency: 'TRY',
      kind: 'expense',
      category: 'Dışarıda Yemek',
      bankAccountId: bankEnpara,
      tags: ['kahve'],
      note: ''
    },
    {
      id: uid(),
      title: 'Öğle Yemeği',
      amount: 250,
      currency: 'TRY',
      kind: 'expense',
      category: 'Dışarıda Yemek',
      bankAccountId: bankNakit,
      tags: ['yemek'],
      note: ''
    },
    {
      id: uid(),
      title: 'Akbil / Ulaşım',
      amount: 420,
      currency: 'TRY',
      kind: 'expense',
      category: 'Ulaşım',
      bankAccountId: bankZiraat,
      tags: ['ulaşım'],
      note: ''
    }
  ];

  const subscriptions = [
    {
      id: uid(),
      name: 'Spotify Premium',
      amount: 59.99,
      currency: 'TRY',
      cycle: 'monthly',
      billingDay: 10,
      category: 'Faturalar & Abonelik',
      active: true
    },
    {
      id: uid(),
      name: 'YouTube Premium',
      amount: 79.99,
      currency: 'TRY',
      cycle: 'monthly',
      billingDay: 15,
      category: 'Faturalar & Abonelik',
      active: true
    },
    {
      id: uid(),
      name: 'Spor Salonu Üyeliği',
      amount: 1100,
      currency: 'TRY',
      cycle: 'monthly',
      billingDay: 1,
      category: 'Sağlık',
      active: true
    }
  ];

  const categoryLimits = {
    'Dışarıda Yemek': 4000,
    'Market': 3500,
    'Ulaşım': 1200,
    'Sosyal & Keyfi': 2000,
    'Eğitim & Kitap': 1500
  };

  const settings = {
    displayCurrency: 'TRY',
    theme: 'cream',
    startingCashTRY: 6500,
    showBankAccounts: true,
    syncCashWithBanks: true,
    hideEmptyBanks: false,
    includeCardExpensesInAnalytics: true,
    lastSelectedCardId: null,
    showSavingsGoals: true,
    showNetWorthTimeline: true,
    showLoans: true,
    pinEnabled: false,
    pinHash: '',
    ratesUpdatedAt: null,
    privacyMode: false,
    isDemoData: true
  };

  return {
    currencies,
    transactions,
    bankAccounts,
    creditCards,
    cardExpenses,
    investments,
    savingsGoals,
    quickTemplates,
    subscriptions,
    loans: [],
    recentlyDeleted: [],
    customCategories: [],
    categoryColors: {},
    categoryLimits,
    settings
  };
}

function normalizeData(parsed) {
  const defaultCurrencies = [
    { code: 'TRY', symbol: '₺', name: 'Türk Lirası', rateToTRY: 1, isBase: true },
    { code: 'EUR', symbol: '€', name: 'Euro', rateToTRY: 37.5, isDefault: true },
    { code: 'USD', symbol: '$', name: 'Amerikan Doları', rateToTRY: 35.2, isDefault: true }
  ];
  if (!parsed || typeof parsed !== 'object') return createSampleData();
  return {
    currencies: Array.isArray(parsed.currencies) && parsed.currencies.length ? parsed.currencies : defaultCurrencies,
    transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
    bankAccounts: Array.isArray(parsed.bankAccounts) ? parsed.bankAccounts : [],
    creditCards: Array.isArray(parsed.creditCards) ? parsed.creditCards : [],
    cardExpenses: Array.isArray(parsed.cardExpenses) ? parsed.cardExpenses : [],
    investments: Array.isArray(parsed.investments) ? parsed.investments : [],
    savingsGoals: Array.isArray(parsed.savingsGoals) ? parsed.savingsGoals : [],
    quickTemplates: Array.isArray(parsed.quickTemplates) ? parsed.quickTemplates : [],
    subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : [],
    loans: Array.isArray(parsed.loans) ? parsed.loans : [],
    recentlyDeleted: Array.isArray(parsed.recentlyDeleted) ? parsed.recentlyDeleted.slice(0, 10) : [],
    customCategories: Array.isArray(parsed.customCategories) ? parsed.customCategories : [],
    categoryColors: parsed.categoryColors && typeof parsed.categoryColors === 'object' ? parsed.categoryColors : {},
    categoryLimits: parsed.categoryLimits || {},
    settings: {
      displayCurrency: parsed.settings?.displayCurrency || 'TRY',
      theme: ['dark', 'cream', 'light'].includes(parsed.settings?.theme) ? parsed.settings.theme : 'cream',
      startingCashTRY: Number(parsed.settings?.startingCashTRY || 0),
      showBankAccounts: parsed.settings?.showBankAccounts !== false,
      syncCashWithBanks: parsed.settings?.syncCashWithBanks !== false,
      hideEmptyBanks: Boolean(parsed.settings?.hideEmptyBanks),
      includeCardExpensesInAnalytics: parsed.settings?.includeCardExpensesInAnalytics !== false,
      lastSelectedCardId: typeof parsed.settings?.lastSelectedCardId === 'string' ? parsed.settings.lastSelectedCardId : null,
      showSavingsGoals: parsed.settings?.showSavingsGoals !== false,
      showNetWorthTimeline: parsed.settings?.showNetWorthTimeline !== false,
      showLoans: parsed.settings?.showLoans !== false,
      pinEnabled: Boolean(parsed.settings?.pinEnabled),
      pinHash: typeof parsed.settings?.pinHash === 'string' ? parsed.settings.pinHash : '',
      ratesUpdatedAt: parsed.settings?.ratesUpdatedAt || null,
      privacyMode: Boolean(parsed.settings?.privacyMode),
      isDemoData: Boolean(parsed.settings?.isDemoData)
    }
  };
}

const StorageService = {
  GUEST_KEY: 'dijuzdan_v1_guest_data',
  userKey(userId) {
    return `dijuzdan_v1_user_${userId}`;
  },
  loadGuest() {
    try {
      const raw = localStorage.getItem(this.GUEST_KEY);
      if (!raw) {
        const sample = createSampleData();
        localStorage.setItem(this.GUEST_KEY, JSON.stringify(sample));
        return sample;
      }
      return normalizeData(JSON.parse(raw));
    } catch {
      return createSampleData();
    }
  },
  saveGuest(data) {
    try {
      localStorage.setItem(this.GUEST_KEY, JSON.stringify(data));
    } catch (e) {
      console.error('Yerel kayıt hatası:', e);
    }
  },
  loadUserCache(userId) {
    try {
      const raw = localStorage.getItem(this.userKey(userId));
      return raw ? normalizeData(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  },
  saveUserCache(userId, data) {
    try {
      localStorage.setItem(this.userKey(userId), JSON.stringify(data));
    } catch (e) {
      console.error('Kullanıcı önbellek hatası:', e);
    }
  },
  clearUserCache(userId) {
    try {
      if (userId) localStorage.removeItem(this.userKey(userId));
    } catch {}
  }
};

// =============================================================================
// 5. MERKEZİ UYGULAMA DURUMU (STATE)
// =============================================================================
const appState = {
  data: StorageService.loadGuest(),
  activeTab: 'dashboard',
  selectedMonthIndex: 9,
  flowGranularity: 'month',
  flowCursor: new Date(),
  flowSelectedDay: null,
  flowSearch: '',
  flowTypeFilter: 'all',
  flowActiveTag: null,
  selectedCardId: null,
  cardSubTab: 'expenses',
  simAmount: '6000',
  simCurr: 'TRY',
  simInstallments: 3,
  simInterest: '0',
  invFormOpen: false,
  invRatesLoading: false,
  feedbackType: 'Öneri',
  feedbackRating: 5,
  helpSearch: '',
  settingsCatTab: 'expense',
  settingsSection: 'general',
  ratesLoading: false,
  user: null,
  isGuestMode: false,
  syncStatus: 'local',
  syncError: '',
  pendingCloudSync: false,
  authMode: 'login',
  deferredInstallPrompt: null,
  pwaBannerDismissed: sessionStorage.getItem('dijuzdan_pwa_dismissed') === '1'
};

// =============================================================================
// 6. GERİ AL (UNDO) & SON SİLİNENLER (SON 10 KAYIT) MOTORU
// =============================================================================
function pushUndoSnapshot() {
  try {
    lastUndoSnapshot = JSON.parse(JSON.stringify(appState.data));
    clearTimeout(undoExpireTimer);
    undoExpireTimer = setTimeout(() => {
      lastUndoSnapshot = null;
    }, 6000);
  } catch {
    lastUndoSnapshot = null;
  }
}

function recordRecentlyDeleted(entry) {
  if (!entry) return;
  if (!Array.isArray(appState.data.recentlyDeleted)) {
    appState.data.recentlyDeleted = [];
  }
  const item = {
    deletedId: uid(),
    deletedAt: new Date().toISOString(),
    ...entry
  };
  appState.data.recentlyDeleted = [item, ...appState.data.recentlyDeleted].slice(0, 10);
}

function restoreRecentlyDeletedItem(deletedId) {
  const list = appState.data.recentlyDeleted || [];
  const idx = list.findIndex((item) => item.deletedId === deletedId);
  if (idx === -1) return;

  const item = list[idx];
  pushUndoSnapshot();

  if (item.entityType === 'transaction' && item.payload) {
    const restoredTx = { ...item.payload };
    appState.data.transactions.unshift(restoredTx);
    applyTxToBankBalance(restoredTx, 1);
  } else if (item.entityType === 'subscription' && item.payload) {
    if (!Array.isArray(appState.data.subscriptions)) appState.data.subscriptions = [];
    appState.data.subscriptions.unshift({ ...item.payload });
  } else if (item.entityType === 'loan' && item.payload) {
    if (!Array.isArray(appState.data.loans)) appState.data.loans = [];
    appState.data.loans.unshift({ ...item.payload });
  } else if (item.entityType === 'goal' && item.payload) {
    if (!Array.isArray(appState.data.savingsGoals)) appState.data.savingsGoals = [];
    appState.data.savingsGoals.unshift({ ...item.payload });
  } else if (item.entityType === 'investment' && item.payload) {
    if (!Array.isArray(appState.data.investments)) appState.data.investments = [];
    appState.data.investments.push({ ...item.payload });
  } else if (item.entityType === 'card' && item.cardPayload) {
    if (!Array.isArray(appState.data.creditCards)) appState.data.creditCards = [];
    if (!Array.isArray(appState.data.cardExpenses)) appState.data.cardExpenses = [];
    appState.data.creditCards.push({ ...item.cardPayload });
    (item.relatedExpenses || []).forEach((exp) => appState.data.cardExpenses.push({ ...exp }));
  } else if (item.entityType === 'card_expense' && item.payload) {
    if (!Array.isArray(appState.data.cardExpenses)) appState.data.cardExpenses = [];
    appState.data.cardExpenses.unshift({ ...item.payload });
  } else if (item.entityType === 'bank_account' && item.payload) {
    if (!Array.isArray(appState.data.bankAccounts)) appState.data.bankAccounts = [];
    appState.data.bankAccounts.push({ ...item.payload });
  }

  appState.data.recentlyDeleted = list.filter((x) => x.deletedId !== deletedId);
  persist();
  renderApp();
  showToast(`"${item.title || 'Kayıt'}" geri yüklendi!`, 'success', { allowUndo: true });
}

function clearRecentlyDeletedHistory() {
  appState.data.recentlyDeleted = [];
  persist();
  renderApp();
  showToast('Son silinenler listesi temizlendi.', 'info');
}

function undoLastAction() {
  if (!lastUndoSnapshot) {
    showToast('Geri alınacak son işlem bulunamadı.', 'info');
    return;
  }
  appState.data = normalizeData(lastUndoSnapshot);
  lastUndoSnapshot = null;
  clearTimeout(undoExpireTimer);
  persist();
  applyTheme();
  renderApp();
  showToast('İşlem geri alındı!');
}

// =============================================================================
// 7. BANKA BAKİYESİ & MERKEZİ METRİK HESAPLAYICILAR
// =============================================================================
function applyTxToBankBalance(tx, sign = 1) {
  if (!tx || tx.status !== 'realized') return;
  const amountTRY = getAmountTRY(tx);

  if (tx.kind === 'transfer') {
    const rate = tx.currency === 'TRY' ? 1 : (tx.rateToTRY || getCurrencyRate(tx.currency) || 1);
    const baseTRY = Math.round((Number(tx.amount) || 0) * rate * 100) / 100;
    const feeTRY = Math.max(0, Number(tx.bankFeeTRY) || 0);
    const fromBank = appState.data.bankAccounts.find((b) => b.id === tx.bankAccountId);
    const toBank = appState.data.bankAccounts.find((b) => b.id === tx.toBankAccountId);
    if (fromBank) {
      const fromDelta = convertFromTRY(baseTRY + feeTRY, fromBank.currency) * -1 * sign;
      fromBank.balance = Math.round((Number(fromBank.balance) + fromDelta) * 100) / 100;
    }
    if (toBank) {
      const toDelta = convertFromTRY(baseTRY, toBank.currency) * 1 * sign;
      toBank.balance = Math.round((Number(toBank.balance) + toDelta) * 100) / 100;
    }
    return;
  }

  if (tx.bankAccountId) {
    const bank = appState.data.bankAccounts.find((b) => b.id === tx.bankAccountId);
    if (bank) {
      const bankDelta = convertFromTRY(amountTRY, bank.currency) * (tx.kind === 'income' ? 1 : -1) * sign;
      bank.balance = Math.round((Number(bank.balance) + bankDelta) * 100) / 100;
    }
  }

  if (sign === -1 && tx.cardPaymentCardId) {
    const card = appState.data.creditCards.find((c) => c.id === tx.cardPaymentCardId);
    if (card) {
      card.paidAmount = Math.max(0, Math.round(((Number(card.paidAmount) || 0) - amountTRY) * 100) / 100);
      if ((tx.tags || []).includes('asgari-ödeme') || card.paidAmount <= 0) {
        card.minPaidMonth = null;
      }
    }
  }

  if (tx.goalId && tx.goalDelta) {
    const goal = (appState.data.savingsGoals || []).find((g) => g.id === tx.goalId);
    if (goal) {
      goal.currentAmount = Math.max(
        0,
        Math.round(((Number(goal.currentAmount) || 0) + Number(tx.goalDelta) * sign) * 100) / 100
      );
    }
  }

  if (sign === -1 && tx.partialSourceUpcomingId) {
    const src = appState.data.transactions.find((t) => t.id === tx.partialSourceUpcomingId && t.status === 'pending');
    if (src) {
      src.amount = Math.round(((Number(src.amount) || 0) + (Number(tx.amount) || 0)) * 100) / 100;
    }
  }

  if (sign === -1 && tx.loanPaymentLoanId) {
    const loan = (appState.data.loans || []).find((l) => l.id === tx.loanPaymentLoanId);
    if (loan) {
      loan.paidInstallments = Math.max(0, (Number(loan.paidInstallments) || 0) - 1);
      if (loan.lastPaidMonth === getMonthKey(tx.date)) {
        loan.lastPaidMonth = null;
      }
    }
  }
}

function computeMetrics() {
  const { transactions, bankAccounts, creditCards, investments, savingsGoals, subscriptions, loans, settings } = appState.data;
  const now = new Date();
  const todayDay = now.getDate();
  const currentMonth = getMonthKey(getTodayISO());
  let realizedIncomeTRY = 0;
  let realizedExpenseTRY = 0;
  let kesinGelecekTRY = 0;
  let muhtemelGelecekTRY = 0;
  let currentMonthGidecekTRY = 0;
  let allPendingGidecekTRY = 0;
  const paidSubTitlesThisMonth = new Set();

  transactions.forEach((tx) => {
    if (tx.kind === 'transfer') {
      if (tx.status === 'realized' && Number(tx.bankFeeTRY) > 0) {
        realizedExpenseTRY += Math.max(0, Number(tx.bankFeeTRY) || 0);
      }
      return;
    }
    const valTRY = getAmountTRY(tx);
    const txMonth = getMonthKey(tx.date);
    if (tx.status === 'realized' && tx.kind === 'income') {
      realizedIncomeTRY += valTRY;
    } else if (tx.status === 'realized' && tx.kind === 'expense') {
      realizedExpenseTRY += valTRY;
      if (txMonth === currentMonth) {
        paidSubTitlesThisMonth.add(String(tx.title || '').toLowerCase());
      }
    } else if (tx.status === 'pending' && tx.kind === 'upcoming_income') {
      if (tx.certainty === 'muhtemel') muhtemelGelecekTRY += valTRY;
      else kesinGelecekTRY += valTRY;
    } else if (tx.status === 'pending' && tx.kind === 'upcoming_expense') {
      allPendingGidecekTRY += valTRY;
      if (txMonth <= currentMonth) currentMonthGidecekTRY += valTRY;
    }
  });

  let currentMonthSubsTRY = 0;
  (subscriptions || []).forEach((sub) => {
    if (sub.active === false) return;
    if (sub.cycle === 'yearly') return;
    const billingDay = Math.min(31, Math.max(1, Number(sub.billingDay) || 1));
    const alreadyPaid = paidSubTitlesThisMonth.has(`${String(sub.name || '').toLowerCase()} (abonelik)`);
    if (billingDay >= todayDay && !alreadyPaid) {
      const subTRY = (Number(sub.amount) || 0) * getCurrencyRate(sub.currency || 'TRY');
      currentMonthSubsTRY += subTRY;
    }
  });

  let currentMonthLoansTRY = 0;
  let totalLoanDebtTRY = 0;
  if (typeof computeLoanStats === 'function') {
    (loans || []).forEach((loan) => {
      const st = computeLoanStats(loan);
      if (!st.isClosed) {
        totalLoanDebtTRY += st.remainingTotal;
        if (!st.isPaidThisMonth) {
          currentMonthLoansTRY += st.monthlyInstallment;
        }
      }
    });
  }

  currentMonthGidecekTRY = Math.round((currentMonthGidecekTRY + currentMonthSubsTRY + currentMonthLoansTRY) * 100) / 100;
  allPendingGidecekTRY = Math.round((allPendingGidecekTRY + currentMonthSubsTRY + currentMonthLoansTRY) * 100) / 100;

  const banksTotalTRY = bankAccounts.reduce(
    (sum, b) => sum + (Number(b.balance) || 0) * getCurrencyRate(b.currency),
    0
  );
  const useBankSync = settings.showBankAccounts && settings.syncCashWithBanks && bankAccounts.length > 0;
  const mevcutKasaTRY = useBankSync
    ? banksTotalTRY
    : (settings.startingCashTRY || 0) + realizedIncomeTRY - realizedExpenseTRY;

  const netKullanilabilirTRY = mevcutKasaTRY + kesinGelecekTRY - currentMonthGidecekTRY;
  const daysLeft = getDaysRemainingInMonth();
  const gunlukLimitTRY = netKullanilabilirTRY > 0 ? netKullanilabilirTRY / daysLeft : 0;
  const yatirimDegerTRY = investments.reduce(
    (s, inv) => s + (Number(inv.quantity) || 0) * (Number(inv.currentPrice) || 0),
    0
  );
  const kumbaraTotalTRY = (savingsGoals || []).reduce(
    (s, g) => s + Math.max(0, Number(g.currentAmount) || 0) * getCurrencyRate(g.currency || 'TRY'),
    0
  );
  let totalCardDebtTRY = 0;
  if (typeof computeCardStats === 'function') {
    (creditCards || []).forEach((card) => {
      totalCardDebtTRY += computeCardStats(card).usedLimit || 0;
    });
  }
  const toplamVarlikTRY = mevcutKasaTRY + yatirimDegerTRY + kumbaraTotalTRY;
  const netDegerTRY = Math.round((toplamVarlikTRY - totalCardDebtTRY - totalLoanDebtTRY) * 100) / 100;

  return {
    currentMonth,
    mevcutKasaTRY,
    banksTotalTRY,
    kesinGelecekTRY,
    muhtemelGelecekTRY,
    currentMonthSubsTRY,
    currentMonthLoansTRY,
    currentMonthGidecekTRY,
    allPendingGidecekTRY,
    netKullanilabilirTRY,
    daysLeft,
    gunlukLimitTRY,
    yatirimDegerTRY,
    kumbaraTotalTRY,
    totalCardDebtTRY,
    totalLoanDebtTRY,
    toplamVarlikTRY,
    netDegerTRY
  };
}

// =============================================================================
// CANLI DÖVİZ KURU GÜNCELLEME (Ücretsiz & Anahtarsız Açık API + Yedek API)
// =============================================================================
async function fetchLiveExchangeRates() {
  if (appState.ratesLoading) return;
  const nonBase = getCurrencies().filter((c) => !c.isBase);
  if (nonBase.length === 0) {
    showToast('Güncellenecek yabancı para birimi bulunamadı.', 'info');
    return;
  }

  appState.ratesLoading = true;
  renderApp();

  try {
    let ratesFromTRY = null;

    try {
      const res = await fetch('https://open.er-api.com/v6/latest/TRY');
      if (res.ok) {
        const json = await res.json();
        if (json?.rates && typeof json.rates === 'object') {
          ratesFromTRY = json.rates;
        }
      }
    } catch {}

    if (!ratesFromTRY) {
      const res2 = await fetch('https://api.frankfurter.app/latest?from=TRY');
      if (res2.ok) {
        const json2 = await res2.json();
        if (json2?.rates && typeof json2.rates === 'object') {
          ratesFromTRY = json2.rates;
        }
      }
    }

    if (!ratesFromTRY) {
      throw new Error('Kur servisine ulaşılamadı.');
    }

    let updatedCount = 0;
    const missing = [];

    appState.data.currencies.forEach((c) => {
      if (c.isBase) return;
      const code = String(c.code || '').toUpperCase();
      const perTRY = Number(ratesFromTRY[code]);
      if (perTRY > 0 && Number.isFinite(perTRY)) {
        c.rateToTRY = Math.round((1 / perTRY) * 100) / 100;
        updatedCount++;
      } else {
        missing.push(code);
      }
    });

    if (updatedCount > 0) {
      appState.data.settings.ratesUpdatedAt = new Date().toISOString();
      persist();
      const extraMsg = missing.length ? ` (${missing.join(', ')} bulunamadı)` : '';
      showToast(`${updatedCount} döviz kuru canlı olarak güncellendi!${extraMsg}`);
    } else {
      showToast('Ekli para birimleri için güncel kur bulunamadı.', 'warning');
    }
  } catch (err) {
    console.warn('Canlı kur güncelleme hatası:', err);
    showToast('Canlı kurlar çekilemedi. İnternet bağlantını kontrol edip tekrar dene.', 'warning');
  } finally {
    appState.ratesLoading = false;
    renderApp();
  }
}

// =============================================================================
// 8. TEMA, NAVİGASYON, GİZLİLİK MODU, TOAST & GÜVENLİ VERİ TEMİZLEME
// =============================================================================
function applyTheme() {
  const theme = appState.data?.settings?.theme || 'cream';
  document.documentElement.setAttribute('data-theme', theme);
  try {
    localStorage.setItem('dijuzdan_last_theme', theme);
  } catch {}
}

function setTheme(theme) {
  appState.data.settings.theme = theme;
  persist();
  applyTheme();
  renderApp();
}

function setDisplayCurrency(code) {
  appState.data.settings.displayCurrency = code;
  persist();
  renderApp();
}

function togglePrivacyMode() {
  appState.data.settings.privacyMode = !appState.data.settings.privacyMode;
  persist();
  renderApp();
  showToast(
    appState.data.settings.privacyMode
      ? 'Gizlilik Modu açıldı (tutarlar gizlendi).'
      : 'Gizlilik Modu kapatıldı.',
    'info'
  );
}

function switchTab(tabId) {
  hideGlassTooltip();
  appState.activeTab = tabId;
  renderApp();
}

function showToast(message, type = 'success', options = {}) {
  const root = document.getElementById('toast-root');
  if (!root) return;

  const style =
    type === 'warning'
      ? 'background-color: var(--accent-amber); color: #fff;'
      : type === 'info'
      ? 'background-color: var(--accent-primary); color: #fff;'
      : 'background-color: var(--accent-emerald); color: #fff;';

  const el = document.createElement('div');
  el.className =
    'animate-toast pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-xl text-sm font-medium max-w-sm';
  el.style = style;

  const undoBtnHTML = options.allowUndo
    ? `<button type="button" onclick="undoLastAction(); this.closest('.animate-toast')?.remove();" class="ml-2 px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-white text-xs font-bold shrink-0 transition-colors">Geri Al</button>`
    : '';

  el.innerHTML = `
    <i data-lucide="${type === 'warning' ? 'alert-triangle' : 'check-circle-2'}" class="w-4 h-4 shrink-0"></i>
    <span class="leading-snug">${escapeHTML(message)}</span>
    ${undoBtnHTML}
  `;

  root.appendChild(el);
  if (window.lucide) lucide.createIcons({ nodes: [el] });
  setTimeout(() => el.remove(), options.allowUndo ? 5500 : 3400);
}

function closeModal() {
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
}

function showConfirmModal({ title, message, confirmText = 'Onayla', onConfirm }) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div class="w-full max-w-md kf-card p-6 shadow-2xl">
        <h3 class="font-bold text-lg mb-2">${escapeHTML(title)}</h3>
        <p class="text-sm kf-text-sec mb-6">${escapeHTML(message)}</p>
        <div class="flex justify-end gap-2">
          <button onclick="closeModal()" class="px-4 py-2 rounded-xl text-sm font-medium kf-btn-ghost">Vazgeç</button>
          <button id="confirm-ok-btn" class="px-4 py-2 rounded-xl text-sm font-medium text-white" style="background-color: var(--accent-danger);">${escapeHTML(confirmText)}</button>
        </div>
      </div>
    </div>
  `;
  document.getElementById('confirm-ok-btn').onclick = () => {
    closeModal();
    onConfirm();
  };
}

function handleClearDataRequest() {
  if (appState.data.settings.isDemoData) {
    executeClearAllData('Demo verileri temizlendi! Artık kendi bütçenle sıfırdan başlayabilirsin.');
    return;
  }
  openClearDataStep1Modal();
}

function openClearDataStep1Modal() {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div class="w-full max-w-md kf-card p-6 shadow-2xl space-y-4">
        <div class="flex items-center gap-3">
          <span class="p-2.5 rounded-xl kf-badge-amber shrink-0"><i data-lucide="alert-triangle" class="w-5 h-5"></i></span>
          <div>
            <h3 class="font-bold text-base">Emin misin? (1/2)</h3>
            <p class="text-xs kf-text-muted">İlk güvenlik onayı</p>
          </div>
        </div>
        <p class="text-sm kf-text-sec leading-relaxed">
          Devam edersen kayıtlı <strong>tüm verilerin kaybolacak</strong> (işlemler, banka hesapları, kredi kartları, kumbara hedefleri ve yatırımlar).
        </p>
        <div class="flex justify-end gap-2 pt-2">
          <button onclick="closeModal()" class="px-4 py-2 rounded-xl text-xs font-semibold kf-btn-ghost">Vazgeç</button>
          <button onclick="openClearDataStep2Modal()" class="px-4 py-2 rounded-xl text-xs font-semibold text-white" style="background-color: var(--accent-amber);">Devam Et</button>
        </div>
      </div>
    </div>
  `;
  if (window.lucide) lucide.createIcons({ nodes: [root] });
}

function openClearDataStep2Modal() {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div class="w-full max-w-md kf-card p-6 shadow-2xl space-y-4" style="border-color: var(--accent-danger);">
        <div class="flex items-center gap-3">
          <span class="p-2.5 rounded-xl kf-badge-danger shrink-0"><i data-lucide="shield-alert" class="w-5 h-5"></i></span>
          <div>
            <h3 class="font-bold text-base kf-text-danger">Son Onay — Emin misin? (2/2)</h3>
            <p class="text-xs kf-text-muted">Geri dönüşü olmayan işlem</p>
          </div>
        </div>
        <p class="text-sm kf-text-sec leading-relaxed">
          <strong>Tüm verilerin tamamen silinecek ve bu eylem geri alınamayacak.</strong> Yedek almak istersen önce Ayarlar'dan JSON yedeği indirebilirsin.
        </p>
        <div class="flex justify-end gap-2 pt-2">
          <button onclick="closeModal()" class="px-4 py-2 rounded-xl text-xs font-semibold kf-btn-ghost">İptal Et</button>
          <button onclick="closeModal(); executeClearAllData('Tüm verilerin kalıcı olarak silindi ve sıfırlandı.');" class="px-4 py-2 rounded-xl text-xs font-semibold text-white" style="background-color: var(--accent-danger);">Evet, Tümünü Kalıcı Sil</button>
        </div>
      </div>
    </div>
  `;
  if (window.lucide) lucide.createIcons({ nodes: [root] });
}

function executeClearAllData(toastText) {
  appState.data.transactions = [];
  appState.data.bankAccounts = [];
  appState.data.creditCards = [];
  appState.data.cardExpenses = [];
  appState.data.investments = [];
  appState.data.savingsGoals = [];
  appState.data.quickTemplates = [];
  appState.data.subscriptions = [];
  appState.data.loans = [];
  appState.data.recentlyDeleted = [];
  appState.data.settings.startingCashTRY = 0;
  appState.data.settings.isDemoData = false;
  persist();
  renderApp();
  showToast(toastText || 'Tüm veriler temizlendi, sıfırdan başlayabilirsin.');
}

// =============================================================================
// 9. MOBİL PWA ("ANA EKRANA EKLE") MOTORU
// =============================================================================
function isStandalonePWA() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

function isIOSDevice() {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  appState.deferredInstallPrompt = e;
  renderMobilePWABar();
});

window.addEventListener('appinstalled', () => {
  appState.deferredInstallPrompt = null;
  renderMobilePWABar();
  showToast('DiJüzdan ana ekranına eklendi!');
});

function renderMobilePWABar() {
  const bar = document.getElementById('mobile-pwa-bar');
  if (!bar) return;
  if (isStandalonePWA() || appState.pwaBannerDismissed) {
    bar.innerHTML = '';
    return;
  }
  bar.innerHTML = `
    <div class="mx-4 mt-3 p-3 rounded-2xl kf-card flex items-center justify-between gap-2.5">
      <div class="flex items-center gap-2.5 min-w-0">
        <span class="w-8 h-8 rounded-xl kf-badge-accent flex items-center justify-center shrink-0">
          <i data-lucide="smartphone" class="w-4 h-4"></i>
        </span>
        <div class="min-w-0">
          <div class="text-xs font-bold truncate">Uygulama Gibi Kullan</div>
          <div class="text-[11px] kf-text-muted truncate">Tek dokunuşla tam ekran erişim</div>
        </div>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <button onclick="triggerMobilePWAInstall()" class="px-3 py-1.5 rounded-xl kf-btn-primary text-xs font-semibold">Ana Ekrana Ekle</button>
        <button onclick="dismissMobilePWABar()" class="p-1.5 rounded-lg kf-text-muted hover:opacity-80" title="Kapat">✕</button>
      </div>
    </div>
  `;
  if (window.lucide) lucide.createIcons({ nodes: [bar] });
}

function dismissMobilePWABar() {
  appState.pwaBannerDismissed = true;
  try {
    sessionStorage.setItem('dijuzdan_pwa_dismissed', '1');
  } catch {}
  renderMobilePWABar();
}

async function triggerMobilePWAInstall() {
  if (appState.deferredInstallPrompt) {
    try {
      appState.deferredInstallPrompt.prompt();
      const choice = await appState.deferredInstallPrompt.userChoice;
      appState.deferredInstallPrompt = null;
      if (choice?.outcome === 'accepted') {
        showToast('DiJüzdan ana ekranına ekleniyor...');
        renderMobilePWABar();
      }
      return;
    } catch {}
  }
  openIOSInstallGuideModal();
}

function openIOSInstallGuideModal() {
  const ios = isIOSDevice();
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div class="w-full max-w-md kf-card p-6 shadow-2xl space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="font-bold text-base">Ana Ekrana Nasıl Eklenir?</h3>
          <button onclick="closeModal()" class="p-1 kf-text-muted">✕</button>
        </div>
        ${ios ? `
          <ol class="space-y-2.5 text-xs kf-text-sec list-decimal pl-4">
            <li>Bu sayfayı <strong>Safari</strong> tarayıcısında açtığından emin ol.</li>
            <li>Ekranın en altındaki <strong>Paylaş (□↑)</strong> simgesine dokun.</li>
            <li>Açılan menüyü aşağı kaydırıp <strong>"Ana Ekrana Ekle"</strong> → <strong>Ekle</strong> de.</li>
          </ol>
        ` : `
          <ol class="space-y-2.5 text-xs kf-text-sec list-decimal pl-4">
            <li>Tarayıcının sağ üst köşesindeki <strong>üç nokta (⋮)</strong> menüsüne dokun.</li>
            <li><strong>"Ana ekrana ekle"</strong> veya <strong>"Uygulamayı yükle"</strong> seçeneğini seç.</li>
            <li>Onayladığında <strong>DiJüzdan</strong> telefonunun ana ekranına uygulama gibi eklenecek.</li>
          </ol>
        `}
        <div class="flex justify-end pt-1">
          <button onclick="closeModal()" class="px-4 py-2 rounded-xl kf-btn-primary text-xs font-semibold">Anladım</button>
        </div>
      </div>
    </div>
  `;
}

// =============================================================================
// 10. SUPABASE BAŞLATMA, HATA ÇEVİRİSİ & BULUT SENKRONİZASYONU
// =============================================================================
function isSupabaseConfigured() {
  return (
    Boolean(SUPABASE_URL) &&
    Boolean(SUPABASE_ANON_KEY) &&
    !SUPABASE_ANON_KEY.includes('BURAYA_SUPABASE') &&
    typeof window.supabase !== 'undefined'
  );
}

function initSupabase() {
  if (!isSupabaseConfigured()) return null;
  if (!sbClient) {
    sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
  return sbClient;
}

function translateAuthError(err) {
  const msg = String(err?.message || err || '').toLowerCase();
  if (msg.includes('invalid login credentials')) {
    return 'E-posta adresi veya şifre hatalı. Lütfen kontrol edip tekrar dene.';
  }
  if (msg.includes('email not confirmed')) {
    return 'E-posta adresin henüz doğrulanmamış. Gelen kutundaki onay bağlantısına tıkla.';
  }
  if (msg.includes('user already registered') || msg.includes('already been registered')) {
    return 'Bu e-posta adresi zaten kayıtlı. "Giriş Yap" sekmesinden oturum açabilirsin.';
  }
  if (msg.includes('password should be at least')) {
    return 'Şifren en az 6 karakter uzunluğunda olmalı.';
  }
  if (msg.includes('rate limit') || msg.includes('too many requests')) {
    return 'Çok fazla deneme yaptın. Lütfen birkaç dakika bekleyip tekrar dene.';
  }
  if (msg.includes('invalid email')) {
    return 'Lütfen geçerli bir e-posta adresi gir.';
  }
  if (msg.includes('new password should be different')) {
    return 'Yeni şifren eski şifrenle aynı olamaz.';
  }
  if (msg.includes('failed to fetch') || msg.includes('network')) {
    return 'İnternet bağlantısı kurulamadı. Bağlantını kontrol edip tekrar dene.';
  }
  return err?.message || 'Bir hata oluştu. Lütfen tekrar dene.';
}

function persist() {
  if (appState.user) {
    StorageService.saveUserCache(appState.user.id, appState.data);
    scheduleCloudSave();
  } else {
    StorageService.saveGuest(appState.data);
  }
}

function scheduleCloudSave() {
  if (!appState.user || !sbClient) return;
  clearTimeout(cloudSaveTimer);
  if (!navigator.onLine) {
    appState.pendingCloudSync = true;
    appState.syncStatus = 'offline';
    updateSyncBadge();
    return;
  }
  appState.syncStatus = 'syncing';
  updateSyncBadge();
  cloudSaveTimer = setTimeout(() => {
    saveCloudNow();
  }, 600);
}

async function saveCloudNow() {
  if (!appState.user || !sbClient) return false;
  clearTimeout(cloudSaveTimer);
  if (!navigator.onLine) {
    appState.pendingCloudSync = true;
    appState.syncStatus = 'offline';
    updateSyncBadge();
    return false;
  }
  try {
    appState.syncStatus = 'syncing';
    updateSyncBadge();
    const { error } = await sbClient.from(SUPABASE_TABLE).upsert(
      {
        user_id: appState.user.id,
        data: appState.data,
        updated_at: new Date().toISOString()
      },
      { onConflict: 'user_id' }
    );
    if (error) throw error;
    appState.pendingCloudSync = false;
    appState.syncStatus = 'synced';
    appState.syncError = '';
    updateSyncBadge();
    return true;
  } catch (err) {
    if (!navigator.onLine) {
      appState.pendingCloudSync = true;
      appState.syncStatus = 'offline';
    } else {
      appState.syncStatus = 'error';
      appState.syncError = err?.message || String(err);
    }
    updateSyncBadge();
    return false;
  }
}

async function loadCloudDataForUser(user) {
  if (!user || !sbClient) return;

  if (!navigator.onLine) {
    const cached = StorageService.loadUserCache(user.id);
    appState.data = cached || createSampleData();
    appState.syncStatus = 'offline';
    appState.syncError = '';
    applyTheme();
    updateSyncBadge();
    showToast('Çevrimdışı modda açıldı. İnternet gelince otomatik eşitlenecek.', 'info');
    return;
  }

  appState.syncStatus = 'syncing';
  updateSyncBadge();
  try {
    const { data: row, error } = await sbClient
      .from(SUPABASE_TABLE)
      .select('data')
      .eq('user_id', user.id)
      .maybeSingle();

    if (error) throw error;

    if (row && row.data && typeof row.data === 'object' && Object.keys(row.data).length > 0) {
      appState.data = normalizeData(row.data);
      StorageService.saveUserCache(user.id, appState.data);
    } else {
      const cached = StorageService.loadUserCache(user.id);
      appState.data = cached || createSampleData();
      StorageService.saveUserCache(user.id, appState.data);
      await saveCloudNow();
    }

    appState.syncStatus = 'synced';
    appState.syncError = '';
  } catch (err) {
    const cached = StorageService.loadUserCache(user.id);
    appState.data = cached || createSampleData();
    appState.syncStatus = !navigator.onLine ? 'offline' : 'error';
    appState.syncError = err?.message || String(err);
    showToast('Bulut eşitleme hatası! Detay için sağ üstteki rozete tıkla.', 'warning');
  }
  applyTheme();
  updateSyncBadge();
}

function subscribeRealtime(userId) {
  unsubscribeRealtime();
  if (!sbClient || !userId) return;
  try {
    realtimeChannel = sbClient
      .channel(`dijuzdan-sync-${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: SUPABASE_TABLE, filter: `user_id=eq.${userId}` },
        (payload) => {
          const incoming = payload?.new?.data;
          if (!incoming || typeof incoming !== 'object') return;
          if (JSON.stringify(incoming) === JSON.stringify(appState.data)) return;
          appState.data = normalizeData(incoming);
          StorageService.saveUserCache(userId, appState.data);
          applyTheme();
          renderApp();
        }
      )
      .subscribe();
  } catch (err) {
    console.warn('Realtime abonelik uyarısı:', err);
  }
}

function unsubscribeRealtime() {
  if (realtimeChannel && sbClient) {
    try {
      sbClient.removeChannel(realtimeChannel);
    } catch {}
    realtimeChannel = null;
  }
}

function updateSyncBadge() {
  const btn = document.getElementById('sync-status-btn');
  if (!btn) return;
  if (!appState.user) {
    btn.innerHTML = !navigator.onLine
      ? `<span class="w-2 h-2 rounded-full" style="background: var(--text-muted);"></span><span class="hidden sm:inline">Çevrimdışı</span>`
      : `<span class="w-2 h-2 rounded-full" style="background: var(--accent-amber);"></span><span class="hidden sm:inline">Yerel Mod</span>`;
    return;
  }
  if (appState.syncStatus === 'offline' || !navigator.onLine) {
    btn.innerHTML = `<span class="w-2 h-2 rounded-full" style="background: var(--text-muted);"></span><span class="hidden sm:inline">Çevrimdışı</span>`;
  } else if (appState.syncStatus === 'syncing') {
    btn.innerHTML = `<span class="w-2 h-2 rounded-full animate-pulse" style="background: var(--accent-amber);"></span><span class="hidden sm:inline">Eşitleniyor...</span>`;
  } else if (appState.syncStatus === 'error') {
    btn.innerHTML = `<span class="w-2 h-2 rounded-full" style="background: var(--accent-danger);"></span><span class="hidden sm:inline kf-text-danger font-semibold">Eşitleme Hatası</span>`;
  } else {
    btn.innerHTML = `<span class="w-2 h-2 rounded-full" style="background: var(--accent-emerald);"></span><span class="hidden sm:inline">Bulut Aktif</span>`;
  }
}

// =============================================================================
// 11. GİRİŞ / KAYIT / ŞİFRE SIFIRLAMA EKRANI
// =============================================================================
function setAuthMode(mode) {
  appState.authMode = mode;
  showAuthScreen();
}

function togglePasswordInput(inputId, btn) {
  const inp = document.getElementById(inputId);
  if (!inp) return;
  const showing = inp.type === 'text';
  inp.type = showing ? 'password' : 'text';
  btn.innerHTML = showing
    ? '<i data-lucide="eye" class="w-4 h-4"></i>'
    : '<i data-lucide="eye-off" class="w-4 h-4"></i>';
  if (window.lucide) lucide.createIcons({ nodes: [btn] });
}

function showAuthScreen() {
  document.getElementById('boot-loader')?.classList.add('hidden');
  document.getElementById('app-shell')?.classList.add('hidden');
  document.getElementById('pin-lock-screen')?.classList.add('hidden');
  const root = document.getElementById('auth-screen');
  if (!root) return;
  root.classList.remove('hidden');

  const mode = appState.authMode;
  const configured = isSupabaseConfigured();

  root.innerHTML = `
    <div class="w-full max-w-md space-y-5">
      <div class="text-center space-y-2">
        <div class="w-14 h-14 mx-auto rounded-2xl flex items-center justify-center text-white shadow-lg" style="background: linear-gradient(135deg, var(--accent-primary), var(--accent-emerald));">
          <i data-lucide="wallet" class="w-7 h-7"></i>
        </div>
        <h1 class="text-2xl font-extrabold tracking-tight">DiJüzdan</h1>
        <p class="text-xs kf-text-muted">Paranı, kartlarını ve hedeflerini yorulmadan takip et</p>
      </div>

      ${!configured ? `
        <div class="kf-card p-4 text-xs kf-badge-amber space-y-1">
          <div class="font-bold">Supabase Anahtarı Eksik</div>
          <div>Bulut üyelik için <code>config.js</code> içindeki <code>SUPABASE_ANON_KEY</code> alanına anahtarını yapıştır. Şimdilik Yerel Modda devam edebilirsin.</div>
        </div>
      ` : ''}

      <div class="kf-card p-6 space-y-4">
        ${mode !== 'recovery' ? `
          <div class="grid grid-cols-2 p-1 rounded-xl kf-subtle text-xs font-semibold">
            <button type="button" onclick="setAuthMode('login')" class="py-2 rounded-lg transition-all" style="${mode === 'login' ? 'background: var(--accent-primary); color: #fff;' : 'color: var(--text-secondary);'}">Giriş Yap</button>
            <button type="button" onclick="setAuthMode('signup')" class="py-2 rounded-lg transition-all" style="${mode === 'signup' ? 'background: var(--accent-primary); color: #fff;' : 'color: var(--text-secondary);'}">Kayıt Ol</button>
          </div>
        ` : `
          <div class="space-y-1">
            <h2 class="font-bold text-base">Yeni Şifreni Belirle</h2>
            <p class="text-xs kf-text-muted">Hesabın için en az 6 karakterli yeni bir şifre gir.</p>
          </div>
        `}

        <div id="auth-alert" class="hidden p-3 rounded-xl text-xs font-medium"></div>

        <form onsubmit="handleAuthSubmit(event)" class="space-y-3.5">
          ${mode !== 'recovery' ? `
            <div>
              <label class="block text-xs kf-text-sec mb-1">E-posta Adresi</label>
              <input id="auth-email" type="email" required autocomplete="email" placeholder="ornek@mail.com" class="w-full px-3.5 py-2.5 text-sm kf-input" />
            </div>
          ` : ''}

          ${mode !== 'forgot' ? `
            <div>
              <label class="block text-xs kf-text-sec mb-1">${mode === 'recovery' ? 'Yeni Şifre' : 'Şifre'}</label>
              <div class="relative">
                <input id="auth-password" type="password" required minlength="6" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" placeholder="En az 6 karakter" class="w-full pl-3.5 pr-10 py-2.5 text-sm kf-input" />
                <button type="button" onclick="togglePasswordInput('auth-password', this)" class="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 kf-text-muted hover:opacity-80" title="Şifreyi Göster/Gizle">
                  <i data-lucide="eye" class="w-4 h-4"></i>
                </button>
              </div>
            </div>
          ` : ''}

          ${mode === 'recovery' ? `
            <div>
              <label class="block text-xs kf-text-sec mb-1">Yeni Şifre (Tekrar)</label>
              <div class="relative">
                <input id="auth-password2" type="password" required minlength="6" autocomplete="new-password" placeholder="Şifreyi tekrar gir" class="w-full pl-3.5 pr-10 py-2.5 text-sm kf-input" />
                <button type="button" onclick="togglePasswordInput('auth-password2', this)" class="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 kf-text-muted hover:opacity-80" title="Şifreyi Göster/Gizle">
                  <i data-lucide="eye" class="w-4 h-4"></i>
                </button>
              </div>
            </div>
          ` : ''}

          <button id="auth-submit-btn" type="submit" ${!configured ? 'disabled' : ''} class="w-full py-2.5 rounded-xl kf-btn-primary text-sm font-semibold">
            ${mode === 'login' ? 'Giriş Yap' : mode === 'signup' ? 'Ücretsiz Hesap Oluştur' : mode === 'forgot' ? 'Sıfırlama Bağlantısı Gönder' : 'Şifremi Güncelle'}
          </button>
        </form>

        <div class="flex items-center justify-between text-xs pt-1">
          ${mode === 'login' ? `<button type="button" onclick="setAuthMode('forgot')" class="kf-text-accent hover:underline">Şifremi unuttum</button>` : mode !== 'recovery' ? `<button type="button" onclick="setAuthMode('login')" class="kf-text-accent hover:underline">Giriş ekranına dön</button>` : '<span></span>'}
          <button type="button" onclick="enterGuestMode()" class="kf-text-muted hover:underline">Üyeliksiz (Yerel) Devam Et →</button>
        </div>
      </div>

      <div class="text-center text-xs kf-text-muted flex items-center justify-center gap-2">
        <span>© 2026 DiJüzdan</span>
        <span class="px-2 py-0.5 rounded-full kf-badge-accent font-mono-num font-semibold text-[11px]">${APP_VERSION}</span>
      </div>
    </div>
  `;

  if (window.lucide) lucide.createIcons({ nodes: [root] });
}

function showAuthAlert(message, isSuccess = false) {
  const el = document.getElementById('auth-alert');
  if (!el) return;
  el.textContent = message;
  el.className = `p-3 rounded-xl text-xs font-medium ${isSuccess ? 'kf-badge-emerald' : 'kf-badge-danger'}`;
  el.classList.remove('hidden');
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  if (!sbClient) return;
  const btn = document.getElementById('auth-submit-btn');
  const mode = appState.authMode;
  if (btn) btn.disabled = true;

  try {
    if (mode === 'recovery') {
      const p1 = document.getElementById('auth-password').value;
      const p2 = document.getElementById('auth-password2').value;
      if (p1 !== p2) {
        showAuthAlert('Girdiğin şifreler birbiriyle eşleşmiyor.');
        if (btn) btn.disabled = false;
        return;
      }
      const { error } = await sbClient.auth.updateUser({ password: p1 });
      if (error) throw error;
      showToast('Şifren başarıyla güncellendi!');
      appState.authMode = 'login';
      const { data: { session } } = await sbClient.auth.getSession();
      if (session?.user) {
        await activateAuthenticatedSession(session.user);
      } else {
        showAuthScreen();
        showAuthAlert('Şifren güncellendi. Yeni şifrenle giriş yapabilirsin.', true);
      }
      return;
    }

    const email = document.getElementById('auth-email').value.trim();
    if (mode === 'forgot') {
      const { error } = await sbClient.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + window.location.pathname
      });
      if (error) throw error;
      showAuthAlert('Şifre sıfırlama bağlantısı e-posta adresine gönderildi. Gelen kutunu kontrol et.', true);
      return;
    }

    const password = document.getElementById('auth-password').value;

    if (mode === 'signup') {
      const { data, error } = await sbClient.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: window.location.origin + window.location.pathname }
      });
      if (error) throw error;
      if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        showAuthAlert('Bu e-posta adresi zaten kayıtlı. Lütfen "Giriş Yap" sekmesinden oturum aç veya şifreni sıfırla.');
        return;
      }
      if (data?.session?.user) {
        await activateAuthenticatedSession(data.session.user);
        showToast('Hesabın oluşturuldu ve giriş yapıldı!');
      } else {
        showAuthAlert('Kayıt başarılı! E-posta kutuna gelen onay linkine tıklayıp giriş yapabilirsin.', true);
      }
      return;
    }

    const { data, error } = await sbClient.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (data?.user) {
      await activateAuthenticatedSession(data.user);
      showToast('Hoş geldin! Verilerin bulutla eşitlendi.');
    }
  } catch (err) {
    showAuthAlert(translateAuthError(err));
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function activateAuthenticatedSession(user) {
  appState.user = user;
  appState.isGuestMode = false;
  pinUnlockedInSession = false;
  pinLockScreenBuffer = '';
  await loadCloudDataForUser(user);
  subscribeRealtime(user.id);
  showAppShell();
}

function enterGuestMode() {
  unsubscribeRealtime();
  appState.user = null;
  appState.isGuestMode = true;
  pinUnlockedInSession = false;
  pinLockScreenBuffer = '';
  appState.syncStatus = 'local';
  appState.syncError = '';
  appState.data = StorageService.loadGuest();
  applyTheme();
  showAppShell();
}

function showAppShell() {
  document.getElementById('boot-loader')?.classList.add('hidden');
  document.getElementById('auth-screen')?.classList.add('hidden');

  if (isPinLockActive()) {
    document.getElementById('app-shell')?.classList.add('hidden');
    renderPinLockScreen();
    return;
  }

  document.getElementById('pin-lock-screen')?.classList.add('hidden');
  document.getElementById('app-shell')?.classList.remove('hidden');
  renderMobilePWABar();
  renderApp();
  setTimeout(maybeShowWelcomeTour, 350);
}

// =============================================================================
// 12. HESAP, ŞİFRE DEĞİŞTİRME & ÇIKIŞ MODALLARI
// =============================================================================
function openAccountModal() {
  const root = document.getElementById('modal-root');
  if (!appState.user) {
    root.innerHTML = `
      <div class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
        <div class="w-full max-w-md kf-card p-6 shadow-2xl space-y-4">
          <div class="flex items-center justify-between">
            <h3 class="font-bold text-lg">Yerel Mod (Üyeliksiz)</h3>
            <button onclick="closeModal()" class="p-1 kf-text-muted">✕</button>
          </div>
          <p class="text-xs kf-text-sec">Verilerin şu an yalnızca bu cihazın tarayıcısında tutuluyor. Hesap açarak PC ve telefon arasında anlık senkronizasyon kullanabilirsin.</p>
          <div class="flex justify-end gap-2 pt-1">
            <button onclick="closeModal()" class="px-4 py-2 rounded-xl text-xs font-semibold kf-btn-ghost">Kapat</button>
            <button onclick="closeModal(); setAuthMode('login');" class="px-4 py-2 rounded-xl text-xs font-semibold kf-btn-primary">Giriş / Kayıt Ekranı</button>
          </div>
        </div>
      </div>
    `;
    return;
  }

  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div class="w-full max-w-md kf-card p-6 shadow-2xl space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="font-bold text-lg">Hesap & Senkronizasyon</h3>
          <button onclick="closeModal()" class="p-1 kf-text-muted">✕</button>
        </div>

        <div class="p-4 rounded-xl kf-subtle space-y-2">
          <div class="text-xs kf-text-muted">Bağlı Hesap</div>
          <div class="font-semibold text-sm break-all">${escapeHTML(appState.user.email)}</div>
          ${appState.syncStatus === 'error' ? `
            <div class="pt-1 space-y-1">
              <div class="text-xs font-bold kf-text-danger">Bulut Eşitleme Hatası</div>
              <div class="p-2 rounded-lg kf-badge-danger font-mono-num text-[11px] break-all">${escapeHTML(appState.syncError || 'Bilinmeyen hata')}</div>
            </div>
          ` : `
            <div class="text-xs kf-text-emerald font-medium flex items-center gap-1.5">
              <span class="w-2 h-2 rounded-full" style="background: var(--accent-emerald);"></span>
              Canlı bulut senkronizasyonu aktif
            </div>
          `}
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button onclick="openChangePasswordModal()" class="px-3.5 py-2 rounded-xl text-xs font-semibold kf-btn-ghost">Şifre Değiştir</button>
          <div class="flex items-center gap-2 ml-auto">
            <button onclick="manualSyncTest()" class="px-3.5 py-2 rounded-xl text-xs font-semibold kf-btn-primary">Şimdi Eşitle</button>
            <button onclick="signOutUser()" class="px-3.5 py-2 rounded-xl text-xs font-semibold text-white" style="background: var(--accent-danger);">Çıkış Yap</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function openChangePasswordModal() {
  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div class="w-full max-w-md kf-card p-6 shadow-2xl space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="font-bold text-lg">Şifre Değiştir</h3>
          <button onclick="closeModal()" class="p-1 kf-text-muted">✕</button>
        </div>
        <form onsubmit="handleChangePassword(event)" class="space-y-3">
          <div>
            <label class="block text-xs kf-text-sec mb-1">Yeni Şifre (en az 6 karakter)</label>
            <input id="cp-pass1" type="password" required minlength="6" class="w-full px-3.5 py-2 text-sm kf-input" />
          </div>
          <div>
            <label class="block text-xs kf-text-sec mb-1">Yeni Şifre (Tekrar)</label>
            <input id="cp-pass2" type="password" required minlength="6" class="w-full px-3.5 py-2 text-sm kf-input" />
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" onclick="openAccountModal()" class="px-4 py-2 rounded-xl text-xs font-semibold kf-btn-ghost">Geri</button>
            <button type="submit" class="px-5 py-2 rounded-xl text-xs font-semibold kf-btn-primary">Şifreyi Güncelle</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

async function handleChangePassword(e) {
  e.preventDefault();
  if (!sbClient || !appState.user) return;
  const p1 = document.getElementById('cp-pass1').value;
  const p2 = document.getElementById('cp-pass2').value;
  if (p1 !== p2) {
    showToast('Şifreler birbiriyle eşleşmiyor.', 'warning');
    return;
  }
  try {
    const { error } = await sbClient.auth.updateUser({ password: p1 });
    if (error) throw error;
    closeModal();
    showToast('Şifren başarıyla değiştirildi!');
  } catch (err) {
    showToast(translateAuthError(err), 'warning');
  }
}

async function manualSyncTest() {
  const ok = await saveCloudNow();
  if (ok) {
    showToast('Bulut senkronizasyonu başarılı!');
    closeModal();
  } else {
    openAccountModal();
  }
}

async function signOutUser() {
  const leavingUserId = appState.user?.id;
  if (leavingUserId) {
    const saved = await saveCloudNow();
    if (saved) StorageService.clearUserCache(leavingUserId);
  }
  unsubscribeRealtime();
  if (sbClient) {
    try {
      await sbClient.auth.signOut();
    } catch {}
  }
  appState.user = null;
  appState.isGuestMode = false;
  pinUnlockedInSession = false;
  pinLockScreenBuffer = '';
  appState.syncStatus = 'local';
  appState.syncError = '';
  appState.data = StorageService.loadGuest();
  applyTheme();
  closeModal();
  setAuthMode('login');
  showToast('Oturum güvenle kapatıldı.', 'info');
}

// =============================================================================
// 13. UYGULAMA İÇİ 4 HANELİ PIN KİLİDİ (v2.0)
// =============================================================================
let pinUnlockedInSession = false;
let pinLockScreenBuffer = '';

function hashPinCode(pin) {
  const clean = String(pin || '').trim();
  let h = 2166136261;
  for (let i = 0; i < clean.length; i++) {
    h ^= clean.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv1a_${(h >>> 0).toString(16)}`;
}

function isPinLockActive() {
  const s = appState.data?.settings;
  return Boolean(s?.pinEnabled && s?.pinHash && !pinUnlockedInSession);
}

function lockAppWithPin() {
  if (!appState.data?.settings?.pinEnabled || !appState.data?.settings?.pinHash) {
    showToast('Önce Ayarlar sekmesinden 4 haneli PIN kilidini aktifleştir.', 'info');
    return;
  }
  pinUnlockedInSession = false;
  pinLockScreenBuffer = '';
  renderApp();
}

function renderPinLockScreen() {
  const lockEl = document.getElementById('pin-lock-screen');
  if (!lockEl) return;

  lockEl.classList.remove('hidden');
  lockEl.innerHTML = `
    <div class="w-full max-w-xs kf-card p-6 shadow-2xl text-center space-y-5">
      <div class="space-y-1.5">
        <div class="w-12 h-12 mx-auto rounded-2xl flex items-center justify-center text-white shadow-md" style="background: linear-gradient(135deg, var(--accent-primary), var(--accent-emerald));">
          <i data-lucide="lock" class="w-5 h-5"></i>
        </div>
        <h3 class="font-bold text-base">DiJüzdan Kilitli</h3>
        <p class="text-xs kf-text-muted">Devam etmek için 4 haneli PIN kodunu gir</p>
      </div>

      <div class="flex items-center justify-center gap-3 py-1">
        ${[0, 1, 2, 3].map((idx) => {
          const filled = idx < pinLockScreenBuffer.length;
          return `
            <span
              class="w-3.5 h-3.5 rounded-full transition-all"
              style="background-color: ${filled ? 'var(--accent-primary)' : 'transparent'}; border: 2px solid ${filled ? 'var(--accent-primary)' : 'var(--border-color)'}; transform: scale(${filled ? '1.15' : '1'});"
            ></span>
          `;
        }).join('')}
      </div>

      <div id="pin-lock-error" class="text-xs font-medium kf-text-danger min-h-[16px]"></div>

      <div class="grid grid-cols-3 gap-2.5">
        ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `
          <button
            type="button"
            onclick="onPinKeypadPress('${n}')"
            class="h-12 rounded-xl kf-subtle font-mono-num font-bold text-base hover:opacity-85 active:scale-95 transition-all"
          >${n}</button>
        `).join('')}
        <button
          type="button"
          onclick="onPinKeypadClear()"
          class="h-12 rounded-xl kf-btn-ghost text-xs font-semibold"
        >Temizle</button>
        <button
          type="button"
          onclick="onPinKeypadPress('0')"
          class="h-12 rounded-xl kf-subtle font-mono-num font-bold text-base hover:opacity-85 active:scale-95 transition-all"
        >0</button>
        <button
          type="button"
          onclick="onPinKeypadBackspace()"
          class="h-12 rounded-xl kf-btn-ghost text-sm font-bold"
          title="Sil"
        >⌫</button>
      </div>

      <div class="pt-1 flex items-center justify-between text-xs">
        <button type="button" onclick="openForgotPinModal()" class="kf-text-accent hover:underline font-medium">PIN'i Unuttum</button>
        ${appState.user ? `<button type="button" onclick="signOutUser()" class="kf-text-muted hover:underline">Çıkış Yap</button>` : '<span></span>'}
      </div>
    </div>
  `;

  if (window.lucide) lucide.createIcons({ nodes: [lockEl] });
}

function onPinKeypadPress(digit) {
  if (pinLockScreenBuffer.length >= 4) return;
  pinLockScreenBuffer += String(digit);
  const errEl = document.getElementById('pin-lock-error');
  if (errEl) errEl.textContent = '';

  renderPinLockScreen();

  if (pinLockScreenBuffer.length === 4) {
    setTimeout(() => {
      const expected = appState.data?.settings?.pinHash || '';
      if (hashPinCode(pinLockScreenBuffer) === expected) {
        pinUnlockedInSession = true;
        pinLockScreenBuffer = '';
        document.getElementById('pin-lock-screen')?.classList.add('hidden');
        renderApp();
        setTimeout(maybeShowWelcomeTour, 250);
      } else {
        pinLockScreenBuffer = '';
        renderPinLockScreen();
        const nextErr = document.getElementById('pin-lock-error');
        if (nextErr) nextErr.textContent = 'Hatalı PIN kodu, tekrar dene.';
      }
    }, 120);
  }
}

function onPinKeypadBackspace() {
  if (!pinLockScreenBuffer.length || pinLockScreenBuffer.length >= 4) return;
  pinLockScreenBuffer = pinLockScreenBuffer.slice(0, -1);
  renderPinLockScreen();
}

function onPinKeypadClear() {
  if (!pinLockScreenBuffer.length || pinLockScreenBuffer.length >= 4) return;
  pinLockScreenBuffer = '';
  renderPinLockScreen();
}

function openPinSetupModal() {
  const root = document.getElementById('modal-root');
  if (!root) return;

  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div class="w-full max-w-sm kf-card p-6 shadow-2xl space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="font-bold text-base">4 Haneli PIN Belirle</h3>
          <button type="button" onclick="cancelPinSetup()" class="p-1 kf-text-muted">✕</button>
        </div>
        <p class="text-xs kf-text-sec leading-relaxed">
          Uygulamayı her açtığında istenecek 4 rakamlı PIN kodunu belirle.
        </p>
        <form onsubmit="submitPinSetup(event)" class="space-y-3.5">
          <div>
            <label class="block text-xs kf-text-sec mb-1">Yeni PIN (4 Rakam)</label>
            <input id="pin-new-1" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required placeholder="••••" class="w-full px-3.5 py-2.5 text-center text-lg font-mono-num tracking-widest kf-input" />
          </div>
          <div>
            <label class="block text-xs kf-text-sec mb-1">Yeni PIN (Tekrar)</label>
            <input id="pin-new-2" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required placeholder="••••" class="w-full px-3.5 py-2.5 text-center text-lg font-mono-num tracking-widest kf-input" />
          </div>
          <div class="pt-2 flex justify-end gap-2">
            <button type="button" onclick="cancelPinSetup()" class="px-4 py-2 rounded-xl text-xs font-semibold kf-btn-ghost">İptal</button>
            <button type="submit" class="px-5 py-2 rounded-xl text-xs font-semibold kf-btn-primary">PIN Kilidini Aç</button>
          </div>
        </form>
      </div>
    </div>
  `;
  if (window.lucide) lucide.createIcons({ nodes: [root] });
  setTimeout(() => document.getElementById('pin-new-1')?.focus(), 30);
}

function cancelPinSetup() {
  if (!appState.data.settings.pinHash) {
    appState.data.settings.pinEnabled = false;
    persist();
  }
  closeModal();
  renderApp();
}

function submitPinSetup(e) {
  e.preventDefault();
  const p1 = String(document.getElementById('pin-new-1')?.value || '').trim();
  const p2 = String(document.getElementById('pin-new-2')?.value || '').trim();

  if (!/^[0-9]{4}$/.test(p1)) {
    showToast('PIN kodu tam olarak 4 rakamdan oluşmalıdır.', 'warning');
    return;
  }
  if (p1 !== p2) {
    showToast('Girdiğin PIN kodları birbiriyle eşleşmiyor.', 'warning');
    return;
  }

  appState.data.settings.pinHash = hashPinCode(p1);
  appState.data.settings.pinEnabled = true;
  pinUnlockedInSession = true;
  persist();
  closeModal();
  renderApp();
  showToast('4 haneli uygulama PIN kilidi aktifleştirildi!');
}

function togglePinLockSetting(checked) {
  if (checked) {
    if (appState.data.settings.pinHash) {
      appState.data.settings.pinEnabled = true;
      pinUnlockedInSession = true;
      persist();
      renderApp();
      showToast('PIN kilidi aktifleştirildi.');
    } else {
      appState.data.settings.pinEnabled = false;
      openPinSetupModal();
    }
  } else {
    appState.data.settings.pinEnabled = false;
    persist();
    renderApp();
    showToast('PIN kilidi kapatıldı.', 'info');
  }
}

function openForgotPinModal() {
  const root = document.getElementById('modal-root');
  if (!root) return;

  const isCloud = Boolean(appState.user && sbClient);

  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div class="w-full max-w-sm kf-card p-6 shadow-2xl space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="font-bold text-base">PIN Kilidini Sıfırla</h3>
          <button type="button" onclick="closeModal()" class="p-1 kf-text-muted">✕</button>
        </div>

        ${isCloud ? `
          <p class="text-xs kf-text-sec leading-relaxed">
            Bulut hesabın (<strong>${escapeHTML(appState.user.email)}</strong>) için hesap şifreni doğrulayarak PIN kilidini kaldırabilirsin.
          </p>
          <form onsubmit="confirmCloudForgotPin(event)" class="space-y-3">
            <div>
              <label class="block text-xs kf-text-sec mb-1">Hesap Şifren</label>
              <input id="forgot-pin-pass" type="password" required placeholder="••••••••" class="w-full px-3.5 py-2 text-sm kf-input" />
            </div>
            <div class="flex justify-end gap-2 pt-1">
              <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl text-xs font-semibold kf-btn-ghost">Vazgeç</button>
              <button type="submit" class="px-4 py-2 rounded-xl text-xs font-semibold kf-btn-primary">Şifreyi Doğrula & Sıfırla</button>
            </div>
          </form>
        ` : `
          <p class="text-xs kf-text-sec leading-relaxed">
            Yerel Modda PIN'i sıfırladığında mevcut bütçe verilerin bozulmaz; yalnızca 4 haneli PIN kilidi kaldırılır ve uygulama açılır.
          </p>
          <div class="flex justify-end gap-2 pt-1">
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl text-xs font-semibold kf-btn-ghost">Vazgeç</button>
            <button type="button" onclick="confirmLocalForgotPin()" class="px-4 py-2 rounded-xl text-xs font-semibold text-white" style="background-color: var(--accent-danger);">PIN Kilidini Kaldır</button>
          </div>
        `}
      </div>
    </div>
  `;
  if (window.lucide) lucide.createIcons({ nodes: [root] });
  setTimeout(() => document.getElementById('forgot-pin-pass')?.focus(), 30);
}

async function confirmCloudForgotPin(e) {
  e.preventDefault();
  if (!appState.user || !sbClient) return;
  const password = document.getElementById('forgot-pin-pass')?.value || '';
  try {
    const { error } = await sbClient.auth.signInWithPassword({
      email: appState.user.email,
      password
    });
    if (error) throw error;

    appState.data.settings.pinEnabled = false;
    appState.data.settings.pinHash = '';
    pinUnlockedInSession = true;
    pinLockScreenBuffer = '';
    persist();
    closeModal();
    document.getElementById('pin-lock-screen')?.classList.add('hidden');
    renderApp();
    showToast('Hesabın doğrulandı, PIN kilidi kaldırıldı.');
  } catch (err) {
    showToast(translateAuthError(err), 'warning');
  }
}

function confirmLocalForgotPin() {
  appState.data.settings.pinEnabled = false;
  appState.data.settings.pinHash = '';
  pinUnlockedInSession = true;
  pinLockScreenBuffer = '';
  persist();
  closeModal();
  document.getElementById('pin-lock-screen')?.classList.add('hidden');
  renderApp();
  showToast('PIN kilidi kaldırıldı.');
}

// =============================================================================
// 14. ANA RENDER KONTROLCÜSÜ & BAŞLATMA (BOOT)
// =============================================================================
function renderApp() {
  if (isPinLockActive()) {
    document.getElementById('boot-loader')?.classList.add('hidden');
    document.getElementById('auth-screen')?.classList.add('hidden');
    document.getElementById('app-shell')?.classList.add('hidden');
    renderPinLockScreen();
    return;
  }
  document.getElementById('pin-lock-screen')?.classList.add('hidden');
  document.getElementById('app-shell')?.classList.remove('hidden');

  hideGlassTooltip();
  const metrics = computeMetrics();
  const { displayCurrency, theme } = appState.data.settings;
  const currencies = getCurrencies();

  const ratesEl = document.getElementById('sidebar-rates-list');
  if (ratesEl) {
    ratesEl.innerHTML = currencies
      .filter((c) => !c.isBase)
      .map(
        (c) => `
        <div class="flex justify-between">
          <span class="kf-text-muted">${escapeHTML(c.code)}/TRY</span>
          <span class="font-semibold">${Number(c.rateToTRY).toFixed(2).replace('.', ',')} ₺</span>
        </div>
      `
      )
      .join('');
  }

  const currRoot = document.getElementById('header-currency-switcher');
  if (currRoot) {
    if (currencies.length <= 4) {
      currRoot.innerHTML = currencies
        .map((c) => {
          const active = c.code === displayCurrency;
          return `<button onclick="setDisplayCurrency('${escapeHTML(c.code)}')" class="px-2 py-1 rounded-lg transition-all" style="${active ? 'background: var(--accent-primary); color: #fff;' : 'color: var(--text-secondary);'}" title="${escapeHTML(c.name)}">${escapeHTML(c.symbol)}</button>`;
        })
        .join('');
    } else {
      currRoot.innerHTML = `<select onchange="setDisplayCurrency(this.value)" class="bg-transparent text-xs font-semibold px-1.5 py-1 outline-none cursor-pointer">${buildCurrencyOptionsHTML(displayCurrency)}</select>`;
    }
  }

  const privBtn = document.getElementById('privacy-toggle-btn');
  if (privBtn) {
    const on = isPrivacyOn();
    privBtn.style.backgroundColor = on ? 'var(--accent-primary)' : '';
    privBtn.style.color = on ? '#ffffff' : '';
    privBtn.title = on ? 'Gizlilik Modu Açık (Tutarları Göster)' : 'Gizlilik Modu (Tutarları Gizle)';
    privBtn.innerHTML = `<i data-lucide="${on ? 'eye-off' : 'eye'}" class="w-4 h-4"></i>`;
  }

  const activeNav = NAV_ITEMS.find((n) => n.id === appState.activeTab);
  const titleEl = document.getElementById('header-title');
  const subEl = document.getElementById('header-subtitle');
  if (titleEl) titleEl.textContent = activeNav ? activeNav.label : 'Durum';
  if (subEl) subEl.textContent = `${formatDateTR(getTodayISO())} • Ay sonuna ${metrics.daysLeft} gün kaldı`;

  document.querySelectorAll('.theme-btn').forEach((btn) => {
    const active = btn.dataset.themeBtn === theme;
    btn.style.backgroundColor = active ? 'var(--accent-primary)' : 'transparent';
    btn.style.color = active ? '#ffffff' : 'var(--text-secondary)';
  });

  const dNav = document.getElementById('desktop-nav');
  if (dNav) {
    dNav.innerHTML = NAV_ITEMS.map((item) => {
      const active = appState.activeTab === item.id;
      return `
        <button onclick="switchTab('${item.id}')" class="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all" style="${
          active ? 'background-color: var(--accent-soft); color: var(--accent-primary);' : 'color: var(--text-secondary);'
        }">
          <i data-lucide="${item.icon}" class="w-4 h-4"></i>
          <span>${item.label}</span>
        </button>
      `;
    }).join('');
  }

  const mNav = document.getElementById('mobile-nav');
  if (mNav) {
    mNav.innerHTML = NAV_ITEMS.filter((item) => item.id !== 'feedback' && item.id !== 'help')
      .map((item) => {
        const active = appState.activeTab === item.id;
        return `
          <button onclick="switchTab('${item.id}')" class="flex flex-col items-center justify-center py-1 px-1.5 rounded-xl text-[10px] font-medium" style="color: ${active ? 'var(--accent-primary)' : 'var(--text-muted)'};">
            <i data-lucide="${item.icon}" class="w-4 h-4 mb-0.5"></i>
            <span class="truncate max-w-[46px]">${item.label.split(' ')[0]}</span>
          </button>
        `;
      })
      .join('');
  }

  updateSyncBadge();

  const main = document.getElementById('main-content');
  if (!main) return;

  if (appState.activeTab === 'dashboard' && typeof renderDashboard === 'function') renderDashboard(main, metrics);
  else if (appState.activeTab === 'flow' && typeof renderDailyFlow === 'function') renderDailyFlow(main, metrics);
  else if (appState.activeTab === 'cards' && typeof renderCreditCards === 'function') renderCreditCards(main);
  else if (appState.activeTab === 'upcoming_in' && typeof renderUpcomingIncome === 'function') renderUpcomingIncome(main, metrics);
  else if (appState.activeTab === 'upcoming_out' && typeof renderUpcomingExpense === 'function') renderUpcomingExpense(main, metrics);
  else if (appState.activeTab === 'investments' && typeof renderInvestments === 'function') renderInvestments(main);
  else if (appState.activeTab === 'settings' && typeof renderSettings === 'function') renderSettings(main);
  else if (appState.activeTab === 'feedback' && typeof renderFeedback === 'function') renderFeedback(main);
  else if (appState.activeTab === 'help' && typeof renderHelp === 'function') renderHelp(main);

  if (window.lucide) lucide.createIcons();
}

async function bootApp() {
  const client = initSupabase();

  if (!client) {
    showAuthScreen();
    return;
  }

  client.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') {
      appState.authMode = 'recovery';
      showAuthScreen();
    } else if (event === 'SIGNED_OUT' && !appState.isGuestMode) {
      appState.user = null;
      unsubscribeRealtime();
    }
  });

  if (window.location.hash && window.location.hash.includes('type=recovery')) {
    appState.authMode = 'recovery';
    showAuthScreen();
    return;
  }

  try {
    const { data: { session } } = await client.auth.getSession();
    if (session?.user) {
      await activateAuthenticatedSession(session.user);
    } else {
      showAuthScreen();
    }
  } catch (err) {
    console.error('Oturum başlatma hatası:', err);
    showAuthScreen();
  }
}

// =============================================================================
// 15. GRAFİK & DONUT DIŞINA DOKUNUNCA / TIKLAYINCA OTOMATİK KAPATMA
// =============================================================================
function handleOutsideChartDismiss(e) {
  const target = e.target;
  if (!target || typeof target.closest !== 'function') return;
  if (
    target.closest('.donut-slice') ||
    target.closest('.donut-legend-row') ||
    target.closest('.month-bar-col')
  ) {
    return;
  }
  if (typeof onDonutLeave === 'function') {
    onDonutLeave('cat');
    onDonutLeave('inc');
    onDonutLeave('inv');
  } else {
    hideGlassTooltip();
  }
}

document.addEventListener('click', handleOutsideChartDismiss);
document.addEventListener('touchstart', handleOutsideChartDismiss, { passive: true });

// =============================================================================
// 16. İLK GİRİŞ KARŞILAMA & GİZLİLİK TANITIM TURU (ONBOARDING)
// =============================================================================
const WELCOME_SEEN_KEY = 'dijuzdan_v1_welcome_seen';
let welcomeStep = 0;

function maybeShowWelcomeTour() {
  try {
    if (localStorage.getItem(WELCOME_SEEN_KEY) === '1') return;
  } catch {
    return;
  }
  if (isPinLockActive()) return;
  const shell = document.getElementById('app-shell');
  if (!shell || shell.classList.contains('hidden')) return;
  openWelcomeModal(0);
}

function openWelcomeModal(step = 0) {
  welcomeStep = Math.max(0, Math.min(3, Number(step) || 0));
  const root = document.getElementById('modal-root');
  if (!root) return;

  const steps = [
    {
      badge: '1 / 4 • Hoş Geldin',
      icon: 'wallet',
      title: 'DiJüzdan v1.6’ya Hoş Geldin!',
      subtitle: 'Karmaşık tablolar olmadan paranı, borçlarını ve birikimlerini tek ekranda yönet.',
      body: `
        <div class="space-y-3 text-xs sm:text-sm kf-text-sec leading-relaxed">
          <p>
            <strong>DiJüzdan</strong>; nakit akışını, banka hesaplarını, kredi kartlarını, kredilerini, birikim hedeflerini ve yatırımlarını tek bir sakin ekranda toplamak için tasarlandı.
          </p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <div class="p-3 rounded-xl kf-subtle">
              <div class="font-semibold text-xs mb-0.5">🧮 "Alırsam Ne Olur?"</div>
              <div class="text-[11px] kf-text-muted">Harcama yapmadan önce peşin veya taksitli alımın bütçeni ve günlük limitini nasıl etkileyeceğini hemen test et.</div>
            </div>
            <div class="p-3 rounded-xl kf-subtle">
              <div class="font-semibold text-xs mb-0.5">⚡ Hızlı Kayıt, Şablon & Fiş Tarama</div>
              <div class="text-[11px] kf-text-muted"><strong>+</strong> penceresinde <code>140+65</code> gibi işlem yapabilir, hazır şablon kullanabilir veya kameradan/galeriden fiş okutabilirsin.</div>
            </div>
          </div>
        </div>
      `
    },
    {
      badge: '2 / 4 • Sekme Rehberi',
      icon: 'compass',
      title: 'Hangi Sekme Sana Nasıl Yardımcı Olur?',
      subtitle: 'Her sekme bütçenin farklı bir parçasını zahmetsizce takip eder.',
      body: `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div class="p-3 rounded-xl kf-subtle">
            <div class="font-semibold kf-text-accent">Durum</div>
            <div class="text-[11px] kf-text-muted mt-0.5">Mevcut kasan, günlük harcama limitin, Net Varlık grafiğin, 12 aylık özetin, "Alırsam Ne Olur?" simülatörü ve aylık PDF karne.</div>
          </div>
          <div class="p-3 rounded-xl kf-subtle">
            <div class="font-semibold kf-text-accent">Günlük Akış</div>
            <div class="text-[11px] kf-text-muted mt-0.5">Günlere göre harcama yoğunluğu, virman ve EFT/FAST filtreleri, banka komisyonu takibi ve hızlı arama.</div>
          </div>
          <div class="p-3 rounded-xl kf-subtle">
            <div class="font-semibold kf-text-accent">Kredi Kartları</div>
            <div class="text-[11px] kf-text-muted mt-0.5">Kart limitlerin, taksit planların, asgari ödeme tutarı, dönem veya tüm borcu kapatma ve takvim hatırlatıcıları.</div>
          </div>
          <div class="p-3 rounded-xl kf-subtle">
            <div class="font-semibold kf-text-accent">Gelecek & Gidecek</div>
            <div class="text-[11px] kf-text-muted mt-0.5">Beklenen alacaklar, sabit/planlı ödemeler, abonelikler ve erken ödeme seçenekli <strong>Kredilerim</strong> bölümü.</div>
          </div>
          <div class="p-3 rounded-xl kf-subtle sm:col-span-2">
            <div class="font-semibold kf-text-accent">Yatırım & Ayarlar</div>
            <div class="text-[11px] kf-text-muted mt-0.5">Gram, çeyrek, cumhuriyet ve bilezik dahil altın ile diğer yatırımların; canlı kurlar, 4 haneli PIN kilidi, yedekler ve <strong>Son Silinenler</strong>.</div>
          </div>
        </div>
      `
    },
    {
      badge: '3 / 4 • Kredi, Taksit & Planlama',
      icon: 'calendar-check',
      title: 'Ödemeleri Kaçırma, Esnek Yönet',
      subtitle: 'Taksitleri, erken ödemeleri ve ortak harcamaları yorulmadan takip et.',
      body: `
        <div class="space-y-2.5 text-xs">
          <div class="p-3 rounded-xl kf-subtle flex items-start gap-2.5">
            <span class="p-1.5 rounded-lg kf-badge-accent shrink-0"><i data-lucide="landmark" class="w-4 h-4"></i></span>
            <div>
              <div class="font-semibold">Kredilerim & Erken Ödeme Kolaylığı</div>
              <div class="text-[11px] kf-text-muted mt-0.5">Masraf ve sigorta dahil toplam geri ödemeyi ve taksitlerini gör; indirimli veya erken ödemelerde daha düşük tutarla taksiti ilerlet.</div>
            </div>
          </div>
          <div class="p-3 rounded-xl kf-subtle flex items-start gap-2.5">
            <span class="p-1.5 rounded-lg kf-badge-emerald shrink-0"><i data-lucide="calendar-plus" class="w-4 h-4"></i></span>
            <div>
              <div class="font-semibold">Takvim Hatırlatıcıları & Ortak Harcama</div>
              <div class="text-[11px] kf-text-muted mt-0.5">Ödeme günlerini 1 gün öncesine uyarı kurulu olarak telefon/Google takvimine aktar; ortak harcamalarda arkadaşından parça parça tahsilat al.</div>
            </div>
          </div>
        </div>
      `
    },
    {
      badge: '4 / 4 • Gizlilik, PIN & Kurtarma',
      icon: 'shield-check',
      title: 'Verilerin Güvende, Hatalar Geri Alınabilir',
      subtitle: 'İçin rahat olsun; finansal verilerin yalnızca senin kontrolünde.',
      body: `
        <div class="space-y-2.5 text-xs">
          <div class="p-3 rounded-xl kf-subtle flex items-start gap-2.5">
            <span class="p-1.5 rounded-lg kf-badge-emerald shrink-0"><i data-lucide="lock" class="w-4 h-4"></i></span>
            <div>
              <div class="font-semibold">Banka Şifresi İstenmez & Ayrı Çalışma Alanları</div>
              <div class="text-[11px] kf-text-muted mt-0.5">Hiçbir bankana bağlanmaz. <strong>Yerel Mod</strong> yalnızca cihazında kalır; <strong>Bulut Hesabında</strong> ise verilerine senden başka kimse erişemez.</div>
            </div>
          </div>
          <div class="p-3 rounded-xl kf-subtle flex items-start gap-2.5">
            <span class="p-1.5 rounded-lg kf-badge-amber shrink-0"><i data-lucide="history" class="w-4 h-4"></i></span>
            <div>
              <div class="font-semibold">4 Haneli PIN, Gizlilik Gözü & Son Silinenler</div>
              <div class="text-[11px] kf-text-muted mt-0.5">Uygulamayı 4 haneli PIN ile kilitle, göz ikonuyla tutarları gizle; hızlı <em>Geri Al</em> süresini kaçırırsan <strong>Ayarlar → Son Silinenler</strong>’den son 10 kaydı geri getir.</div>
            </div>
          </div>
        </div>
      `
    }
  ];

  const curr = steps[welcomeStep];
  const isLast = welcomeStep === steps.length - 1;

  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div class="w-full max-w-lg kf-card p-6 sm:p-7 shadow-2xl my-auto space-y-5">
        <div class="flex items-start justify-between gap-3">
          <div class="flex items-center gap-3">
            <div class="w-11 h-11 rounded-2xl flex items-center justify-center text-white shadow-md shrink-0" style="background: linear-gradient(135deg, var(--accent-primary), var(--accent-emerald));">
              <i data-lucide="${curr.icon}" class="w-5 h-5"></i>
            </div>
            <div>
              <span class="inline-block px-2 py-0.5 rounded-full kf-badge-accent text-[10px] font-semibold mb-1">${curr.badge}</span>
              <h3 class="font-bold text-base sm:text-lg leading-tight">${curr.title}</h3>
            </div>
          </div>
          <button onclick="closeWelcomeModal()" class="p-1.5 rounded-lg kf-text-muted hover:opacity-80" title="Kapat">✕</button>
        </div>

        <p class="text-xs kf-text-muted -mt-2">${curr.subtitle}</p>

        <div>${curr.body}</div>

        <div class="pt-3 border-t kf-divider flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5">
            ${steps
              .map(
                (_, idx) => `
                <button
                  type="button"
                  onclick="openWelcomeModal(${idx})"
                  class="h-2 rounded-full transition-all"
                  style="width: ${idx === welcomeStep ? '20px' : '8px'}; background-color: ${idx === welcomeStep ? 'var(--accent-primary)' : 'var(--border-color)'};"
                  aria-label="Adım ${idx + 1}"
                ></button>
              `
              )
              .join('')}
          </div>

          <div class="flex items-center gap-2">
            ${welcomeStep > 0
              ? `<button type="button" onclick="openWelcomeModal(${welcomeStep - 1})" class="px-3.5 py-2 rounded-xl text-xs font-semibold kf-btn-ghost">Geri</button>`
              : `<button type="button" onclick="closeWelcomeModal()" class="px-3.5 py-2 rounded-xl text-xs font-semibold kf-btn-ghost">Atla</button>`
            }
            ${isLast
              ? `<button type="button" onclick="closeWelcomeModal()" class="px-5 py-2 rounded-xl text-xs font-semibold kf-btn-primary">Hadi Başlayalım!</button>`
              : `<button type="button" onclick="openWelcomeModal(${welcomeStep + 1})" class="px-5 py-2 rounded-xl text-xs font-semibold kf-btn-primary">İleri →</button>`
            }
          </div>
        </div>
      </div>
    </div>
  `;

  if (window.lucide) lucide.createIcons({ nodes: [root] });
}

function closeWelcomeModal() {
  try {
    localStorage.setItem(WELCOME_SEEN_KEY, '1');
  } catch {}
  closeModal();
}

// =============================================================================
// 17. ÇEVRİMDIŞI DESTEK (SERVICE WORKER) & BAĞLANTI GERİ DÖNÜŞ SENKRONİZASYONU
// =============================================================================
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost') return;
  navigator.serviceWorker
    .register('./sw.js')
    .catch((err) => console.warn('Service Worker kayıt uyarısı:', err));
}

window.addEventListener('offline', () => {
  if (appState.user) appState.syncStatus = 'offline';
  updateSyncBadge();
  showToast('İnternet kesildi. Değişikliklerin cihazında güvenle saklanacak.', 'info');
});

window.addEventListener('online', async () => {
  updateSyncBadge();
  if (appState.user && sbClient) {
    subscribeRealtime(appState.user.id);
    if (appState.pendingCloudSync || appState.syncStatus === 'offline' || appState.syncStatus === 'error') {
      const ok = await saveCloudNow();
      if (ok) {
        showToast('İnternet geri geldi, çevrimdışı değişikliklerin bulutla eşitlendi!');
      }
    } else {
      appState.syncStatus = 'synced';
      updateSyncBadge();
    }
  } else {
    showToast('İnternet bağlantısı geri geldi.', 'info');
  }
});

document.addEventListener('keydown', (e) => {
  const tag = document.activeElement?.tagName?.toLowerCase();
  const isInput = tag === 'input' || tag === 'textarea' || tag === 'select';
  const modalRoot = document.getElementById('modal-root');
  const modalOpen = modalRoot && modalRoot.innerHTML.trim() !== '';

  const pinScreen = document.getElementById('pin-lock-screen');
  const pinVisible = isPinLockActive() && pinScreen && !pinScreen.classList.contains('hidden');
  if (pinVisible) {
    if (modalOpen) {
      if (e.key === 'Escape') closeModal();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[0-9]$/.test(e.key)) {
      e.preventDefault();
      onPinKeypadPress(e.key);
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      onPinKeypadBackspace();
    } else if (e.key === 'Delete' || e.key === 'Escape') {
      e.preventDefault();
      onPinKeypadClear();
    }
    return;
  }

  const appVisible = !document.getElementById('app-shell')?.classList.contains('hidden');
  if (!appVisible) return;

  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if (typeof openQuickAddModal === 'function') openQuickAddModal();
  } else if (!isInput && !modalOpen && e.key.toLowerCase() === 'n') {
    e.preventDefault();
    if (typeof openQuickAddModal === 'function') openQuickAddModal();
  } else if (e.key === 'Escape' && modalOpen) {
    closeModal();
  }
});

window.addEventListener('DOMContentLoaded', () => {
  registerServiceWorker();
  bootApp();
});