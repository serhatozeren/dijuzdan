// =============================================================================
// DiJüzdan v1.6.3 — Günlük Akış Ekranı Modülü (flow.js)
// Harcama ısı haritası takvimi, odak kaybetmeyen arama ve filtreleme
// =============================================================================

function getFilteredDailyFlowData(metrics) {
  const includeCards = appState.data.settings.includeCardExpensesInAnalytics !== false;
  const realized = appState.data.transactions.filter((t) => t.status === 'realized');
  const cardItems = (appState.data.cardExpenses || []).map((ce) => {
    const card = (appState.data.creditCards || []).find((c) => c.id === ce.cardId);
    return {
      id: ce.id,
      kind: 'card_expense',
      isCardExpense: true,
      cardId: ce.cardId,
      cardName: card ? card.name : 'Kredi Kartı',
      installments: Number(ce.installments) || 1,
      status: 'realized',
      title: ce.title,
      amount: Number(ce.principal) || 0,
      currency: 'TRY',
      rateToTRY: 1,
      date: ce.date,
      category: ce.category || 'Diğer',
      tags: Array.isArray(ce.tags) ? ce.tags : [],
      note: ce.note || ''
    };
  });

  const combined = [...realized, ...cardItems];
  const allTags = Array.from(new Set(combined.flatMap((t) => t.tags || []))).slice(0, 12);

  const calYear = appState.flowCursor.getFullYear();
  const calMonth = appState.flowCursor.getMonth();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const firstWeekday = (new Date(calYear, calMonth, 1).getDay() + 6) % 7;

  const dailyExpenseMap = {};
  realized.forEach((t) => {
    if (t.kind === 'expense') {
      if (includeCards && (t.cardPaymentCardId || t.category === 'Kart Ödemesi')) return;
      dailyExpenseMap[t.date] = (dailyExpenseMap[t.date] || 0) + getAmountTRY(t);
    }
  });
  if (includeCards) {
    cardItems.forEach((c) => {
      dailyExpenseMap[c.date] = (dailyExpenseMap[c.date] || 0) + c.amount;
    });
  }

  const cISO = toISODate(appState.flowCursor);
  const ws = getStartOfWeek(appState.flowCursor);
  const we = new Date(ws);
  we.setDate(we.getDate() + 6);
  const wStartISO = toISODate(ws);
  const wEndISO = toISODate(we);
  const monthKey = getMonthKey(cISO);

  const filtered = combined
    .filter((tx) => {
      if (tx.isCardExpense && !includeCards && appState.flowTypeFilter !== 'card_expense') return false;
      if (appState.flowSelectedDay) {
        if (tx.date !== appState.flowSelectedDay) return false;
      } else if (appState.flowGranularity === 'day') {
        if (tx.date !== cISO) return false;
      } else if (appState.flowGranularity === 'week') {
        if (tx.date < wStartISO || tx.date > wEndISO) return false;
      } else {
        if (getMonthKey(tx.date) !== monthKey) return false;
      }

      if (appState.flowTypeFilter === 'eft_fast') {
        if (!tx.isEftFast) return false;
      } else if (appState.flowTypeFilter !== 'all' && tx.kind !== appState.flowTypeFilter) {
        return false;
      }
      if (appState.flowActiveTag && !(tx.tags || []).includes(appState.flowActiveTag)) return false;
      if (appState.flowSearch.trim()) {
        const q = appState.flowSearch.toLowerCase().replace(/^#/, '');
        const hay = `${tx.title} ${tx.category} ${tx.note || ''} ${tx.amount} ${(tx.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => (a.date < b.date ? 1 : -1));

  let pInc = 0;
  let pExp = 0;
  let pCardExp = 0;
  let pFees = 0;
  filtered.forEach((t) => {
    if (Number(t.bankFeeTRY) > 0) pFees += Number(t.bankFeeTRY);
    if (t.kind === 'transfer') return;
    if (t.isCardExpense) {
      pCardExp += Number(t.amount) || 0;
      return;
    }
    const v = getAmountTRY(t);
    if (t.kind === 'income') pInc += v;
    else if (t.kind === 'expense') pExp += v;
  });

  const totalAllFees = realized.reduce((sum, t) => sum + Math.max(0, Number(t.bankFeeTRY) || 0), 0);

  let periodTitle = `${MONTHS_TR[calMonth]} ${calYear}`;
  if (appState.flowSelectedDay) periodTitle = `Seçili Gün: ${formatDateTR(appState.flowSelectedDay)}`;
  else if (appState.flowGranularity === 'day') periodTitle = formatDateTR(cISO);
  else if (appState.flowGranularity === 'week') periodTitle = `${formatShortDateTR(wStartISO)} – ${formatShortDateTR(wEndISO)}`;

  const dailyLimit = metrics.gunlukLimitTRY || 500;
  const hideVals = isPrivacyOn();
  let calCells = '';
  for (let i = 0; i < firstWeekday; i++) calCells += `<div class="h-12"></div>`;
  for (let day = 1; day <= daysInMonth; day++) {
    const iso = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const spent = dailyExpenseMap[iso] || 0;
    const selected = appState.flowSelectedDay === iso;
    const isToday = iso === getTodayISO();

    let style = 'background-color: var(--accent-emerald-soft); color: var(--accent-emerald); border-color: transparent;';
    if (spent > 0 && spent <= dailyLimit) {
      style = 'background-color: var(--accent-soft); color: var(--accent-primary); border-color: transparent;';
    } else if (spent > dailyLimit) {
      style = 'background-color: var(--accent-danger-soft); color: var(--accent-danger); border-color: transparent;';
    }
    if (selected) style += ' outline: 2px solid var(--accent-primary);';

    calCells += `
      <button onclick="selectFlowDay('${iso}')" class="h-12 rounded-xl border flex flex-col items-center justify-center text-xs transition-all hover:opacity-85 ${isToday ? 'font-bold underline' : ''}" style="${style}">
        <span>${day}</span>
        ${spent > 0 ? `<span class="text-[9px] font-mono-num opacity-90 truncate max-w-full px-1">${hideVals ? '•••' : `${Math.round(spent)}₺`}</span>` : ''}
      </button>
    `;
  }

  return { allTags, calYear, calMonth, filtered, pInc, pExp, pCardExp, pFees, totalAllFees, periodTitle, calCells };
}

function buildFlowTagsAndSummaryHTML(allTags, filtered, pInc, pExp, pCardExp = 0, pFees = 0, totalAllFees = 0) {
  const hasActiveFilter = Boolean(appState.flowActiveTag || appState.flowSelectedDay || appState.flowSearch);

  return `
    ${allTags.length ? `
      <div class="flex flex-wrap items-center gap-1.5">
        ${allTags.map((tg) => `
          <button onclick="toggleFlowTag('${escapeHTML(tg)}')" class="px-2.5 py-1 rounded-lg text-xs font-medium" style="${appState.flowActiveTag === tg ? 'background: var(--accent-primary); color: #fff;' : 'background: var(--bg-subtle); color: var(--text-secondary);'}">#${escapeHTML(tg)}</button>
        `).join('')}
        ${hasActiveFilter ? `<button onclick="clearFlowFilters()" class="text-xs kf-text-danger hover:underline ml-2">Filtreleri Temizle</button>` : ''}
      </div>
    ` : ''}
    <div class="pt-2 border-t kf-divider flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
      <span>Gelir: <strong class="kf-text-emerald font-mono-num">+${fmtDisplay(pInc)}</strong></span>
      <span>Nakit/Banka Gider: <strong class="kf-text-danger font-mono-num">-${fmtDisplay(pExp)}</strong></span>
      ${pCardExp > 0 ? `<span>Kart Harcaması: <strong class="kf-text-amber font-mono-num">-${fmtDisplay(pCardExp)}</strong></span>` : ''}
      <span>Net: <strong class="font-mono-num ${pInc - pExp >= 0 ? 'kf-text-accent' : 'kf-text-danger'}">${fmtDisplay(pInc - pExp)}</strong></span>
      ${pFees > 0 || totalAllFees > 0 ? `<span>Banka Komisyonu: <strong class="kf-text-amber font-mono-num">-${fmtDisplay(pFees)}</strong>${totalAllFees > pFees ? ` <span class="kf-text-muted">(Genel: -${fmtDisplay(totalAllFees)})</span>` : ''}</span>` : ''}
      <span class="ml-auto kf-text-muted">${filtered.length} kayıt</span>
    </div>
  `;
}

function buildFlowTxListHTML(filtered) {
  if (filtered.length === 0) {
    return '<div class="p-10 text-center text-sm kf-text-muted">Seçili aralıkta işlem bulunamadı.</div>';
  }

  return `
    <div class="divide-y kf-divider">
      ${filtered.map((tx) => {
        const isInc = tx.kind === 'income';
        const isTr = tx.kind === 'transfer';
        const isCard = Boolean(tx.isCardExpense);
        const feeTRY = Math.max(0, Number(tx.bankFeeTRY) || 0);
        const fromBankName = tx.bankAccountId ? appState.data.bankAccounts.find((b) => b.id === tx.bankAccountId)?.name : '';
        const toBankName = tx.toBankAccountId ? appState.data.bankAccounts.find((b) => b.id === tx.toBankAccountId)?.name : '';
        const amountColor = isTr ? 'kf-text-accent' : isCard ? 'kf-text-amber' : isInc ? 'kf-text-emerald' : 'kf-text-danger';
        const amountPrefix = isTr ? '⇄ ' : isInc ? '+' : '-';
        const displayMainAmount =
          !isTr && feeTRY > 0 && tx.currency === 'TRY'
            ? formatMoney(Number(tx.amount) + feeTRY, 'TRY')
            : formatMoney(tx.amount, tx.currency);

        return `
          <div class="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div class="font-medium text-sm flex items-center gap-2 flex-wrap">
                <span>${escapeHTML(tx.title)}</span>
                ${isCard ? `<span class="text-[10px] px-1.5 py-0.5 rounded-md kf-badge-amber font-semibold">Kredi Kartı${tx.installments > 1 ? ` • ${tx.installments} Taksit` : ''}</span>` : ''}
                ${tx.isEftFast ? '<span class="text-[10px] px-1.5 py-0.5 rounded-md kf-badge-amber font-semibold">EFT / FAST</span>' : ''}
                <span class="text-[11px] px-2 py-0.5 rounded-md ${isTr ? 'kf-badge-accent font-semibold' : 'kf-subtle kf-text-sec'}">${isTr ? 'Transfer' : escapeHTML(tx.category)}</span>
              </div>
              <div class="text-xs kf-text-muted mt-1 flex flex-wrap gap-2">
                <span>${formatDateTR(tx.date)}</span>
                ${isCard ? `<span>• ${escapeHTML(tx.cardName)}</span>` : isTr && fromBankName && toBankName ? `<span>• ${escapeHTML(fromBankName)} → ${escapeHTML(toBankName)}</span>` : fromBankName ? `<span>• ${escapeHTML(fromBankName)}</span>` : ''}
                ${tx.note ? `<span>• ${escapeHTML(tx.note)}</span>` : ''}
                ${(tx.tags || []).map((tg) => `<span class="kf-text-accent">#${escapeHTML(tg)}</span>`).join('')}
              </div>
            </div>
            <div class="flex items-center justify-between sm:justify-end gap-2.5">
              <div class="text-left sm:text-right">
                <div class="font-mono-num font-bold text-sm ${amountColor}">${amountPrefix}${displayMainAmount}</div>
                ${isTr && feeTRY > 0
                  ? `<div class="text-[11px] font-mono-num kf-text-amber">+${formatMoney(feeTRY, 'TRY')} transfer komisyonu</div>`
                  : feeTRY > 0 && tx.currency === 'TRY'
                  ? `<div class="text-[11px] font-mono-num kf-text-muted">${formatMoney(tx.amount, 'TRY')} + ${formatMoney(feeTRY, 'TRY')} komisyon</div>`
                  : tx.currency !== 'TRY'
                  ? `<div class="text-[11px] font-mono-num kf-text-muted">≈ ${fmtDisplay(getAmountTRY(tx))}${feeTRY > 0 ? ` (+${formatMoney(feeTRY, 'TRY')} kom.)` : ''}</div>`
                  : ''}
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                ${isCard ? `
                  <button onclick="openCardExpenseModal('${tx.cardId}', '${tx.id}')" class="px-2.5 py-1.5 rounded-lg text-xs kf-btn-ghost">Düzenle</button>
                  <button onclick="appState.selectedCardId='${tx.cardId}'; switchTab('cards');" class="px-2.5 py-1.5 rounded-lg text-xs kf-btn-ghost">Karta Git</button>
                ` : `
                  <button onclick="openQuickAddModal('${tx.id}')" class="px-2.5 py-1.5 rounded-lg text-xs kf-btn-ghost">Düzenle</button>
                  <button onclick="deleteTx('${tx.id}')" class="px-2.5 py-1.5 rounded-lg text-xs kf-badge-danger">Sil</button>
                `}
              </div>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function updateDailyFlowPartial() {
  const summaryEl = document.getElementById('flow-filter-summary');
  const listEl = document.getElementById('flow-tx-list');
  const periodLabelEl = document.getElementById('flow-period-label');
  if (!summaryEl || !listEl) {
    renderApp();
    return;
  }

  const metrics = computeMetrics();
  const { allTags, filtered, pInc, pExp, pCardExp, pFees, totalAllFees, periodTitle } = getFilteredDailyFlowData(metrics);

  if (periodLabelEl) periodLabelEl.textContent = periodTitle;
  summaryEl.innerHTML = buildFlowTagsAndSummaryHTML(allTags, filtered, pInc, pExp, pCardExp, pFees, totalAllFees);
  listEl.innerHTML = buildFlowTxListHTML(filtered);
}

function renderDailyFlow(container, metrics) {
  const { allTags, calYear, calMonth, filtered, pInc, pExp, pCardExp, pFees, totalAllFees, periodTitle, calCells } = getFilteredDailyFlowData(metrics);

  container.innerHTML = `
    <div class="space-y-5">
      <div class="kf-card p-4 flex flex-col md:flex-row items-center justify-between gap-3">
        <div class="flex items-center p-1 rounded-xl kf-subtle text-xs font-medium">
          ${[['day', 'Günlük'], ['week', 'Haftalık'], ['month', 'Aylık']].map(([id, lbl]) => `
            <button onclick="setFlowGranularity('${id}')" class="px-3.5 py-1.5 rounded-lg" style="${appState.flowGranularity === id ? 'background: var(--accent-primary); color: #fff;' : 'color: var(--text-secondary);'}">${lbl}</button>
          `).join('')}
        </div>
        <div class="flex items-center gap-2">
          <button onclick="navigateFlow(-1)" class="p-2 rounded-xl kf-btn-ghost"><i data-lucide="chevron-left" class="w-4 h-4"></i></button>
          <span id="flow-period-label" class="font-semibold text-sm min-w-[165px] text-center">${periodTitle}</span>
          <button onclick="navigateFlow(1)" class="p-2 rounded-xl kf-btn-ghost"><i data-lucide="chevron-right" class="w-4 h-4"></i></button>
          <button onclick="resetFlowToday()" class="px-3 py-1.5 rounded-xl text-xs font-medium kf-btn-ghost">Bugün</button>
        </div>
      </div>

      <div class="kf-card p-5">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 class="font-semibold text-sm">Harcama Isı Haritası (${MONTHS_TR[calMonth]} ${calYear})</h3>
            <p class="text-xs kf-text-muted">Bir güne tıklayarak o günün işlemlerini filtrele</p>
          </div>
          <div class="flex items-center gap-3 text-[11px] kf-text-sec">
            <span class="flex items-center gap-1"><span class="w-3 h-3 rounded" style="background: var(--accent-emerald-soft)"></span> 0 ₺</span>
            <span class="flex items-center gap-1"><span class="w-3 h-3 rounded" style="background: var(--accent-soft)"></span> Limit Altı</span>
            <span class="flex items-center gap-1"><span class="w-3 h-3 rounded" style="background: var(--accent-danger-soft)"></span> Limit Üstü</span>
          </div>
        </div>
        <div class="grid grid-cols-7 gap-1.5 text-center text-[11px] font-medium kf-text-muted mb-1.5">
          ${DAYS_SHORT_TR.map((d) => `<div>${d}</div>`).join('')}
        </div>
        <div class="grid grid-cols-7 gap-1.5">${calCells}</div>
      </div>

      <div class="kf-card p-4 space-y-3">
        <div class="flex flex-col sm:flex-row gap-3">
          <input id="flow-search-input" type="text" value="${escapeHTML(appState.flowSearch)}" oninput="setFlowSearch(this.value)" placeholder="Açıklama, tutar, kategori veya #etiket ara..." class="flex-1 px-4 py-2 text-sm kf-input" />
          <div class="flex flex-wrap items-center gap-1.5">
            ${[['all', 'Tümü'], ['income', 'Gelir'], ['expense', 'Gider'], ['card_expense', 'Kart'], ['eft_fast', 'EFT/FAST'], ['transfer', 'Transfer']].map(([id, lbl]) => `
              <button onclick="setFlowTypeFilter('${id}')" class="px-3 py-2 rounded-xl text-xs font-medium border kf-divider" style="${appState.flowTypeFilter === id ? 'background: var(--accent-primary); color: #fff; border-color: var(--accent-primary);' : 'color: var(--text-secondary);'}">${lbl}</button>
            `).join('')}
          </div>
        </div>
        <div id="flow-filter-summary" class="space-y-3">
          ${buildFlowTagsAndSummaryHTML(allTags, filtered, pInc, pExp, pCardExp, pFees, totalAllFees)}
        </div>
      </div>

      <div id="flow-tx-list" class="kf-card overflow-hidden">
        ${buildFlowTxListHTML(filtered)}
      </div>
    </div>
  `;
}

function setFlowGranularity(g) { appState.flowGranularity = g; appState.flowSelectedDay = null; renderApp(); }
function navigateFlow(dir) {
  const d = new Date(appState.flowCursor);
  if (appState.flowGranularity === 'day') d.setDate(d.getDate() + dir);
  else if (appState.flowGranularity === 'week') d.setDate(d.getDate() + dir * 7);
  else d.setMonth(d.getMonth() + dir);
  appState.flowCursor = d;
  appState.flowSelectedDay = null;
  renderApp();
}
function resetFlowToday() { appState.flowCursor = new Date(); appState.flowSelectedDay = null; renderApp(); }
function selectFlowDay(iso) { appState.flowSelectedDay = appState.flowSelectedDay === iso ? null : iso; updateDailyFlowPartial(); }
function setFlowSearch(val) { appState.flowSearch = val; updateDailyFlowPartial(); }
function setFlowTypeFilter(f) { appState.flowTypeFilter = f; renderApp(); }
function toggleFlowTag(tg) { appState.flowActiveTag = appState.flowActiveTag === tg ? null : tg; updateDailyFlowPartial(); }
function clearFlowFilters() {
  appState.flowActiveTag = null;
  appState.flowSelectedDay = null;
  appState.flowTypeFilter = 'all';
  appState.flowSearch = '';
  const input = document.getElementById('flow-search-input');
  if (input) input.value = '';
  renderApp();
}