// =============================================================================
// DiJüzdan v1.6.3 — Durum (Dashboard) Ekranı Modülü (dashboard.js)
// 12 aylık gelir/gider grafiği, kategori dağılımı, yaklaşan ödeme uyarıları,
// aylık içgörüler, banka hesapları, "Alırsam Ne Olur?" simülatörü ve
// Tek Tıkla Aylık Finansal Karne (PDF / Yazdır)
// =============================================================================

function get12MonthsWindow() {
  const now = new Date();
  const arr = [];
  for (let idx = 0; idx < 12; idx++) {
    const offset = idx - 9; // -9 .. +2 (index 9 = bu ay)
    const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    const key = getMonthKey(toISODate(d));
    let inc = 0;
    let exp = 0;

    appState.data.transactions.forEach((tx) => {
      if (tx.status !== 'realized' || tx.kind === 'transfer' || getMonthKey(tx.date) !== key) return;
      const v = getAmountTRY(tx);
      if (tx.kind === 'income') inc += v;
      else if (tx.kind === 'expense') exp += v;
    });

    arr.push({
      idx,
      offset,
      key,
      shortLabel: `${MONTHS_TR[d.getMonth()].slice(0, 3)} ${String(d.getFullYear()).slice(2)}`,
      fullLabel: formatMonthKeyTR(key),
      inc,
      exp,
      net: inc - exp
    });
  }
  return arr;
}

function get12MonthsNetWorthSeries(months12, currentMetrics) {
  const { transactions, investments, savingsGoals, creditCards } = appState.data;
  const currentMonthKey = getMonthKey(getTodayISO());
  const selIdx = Math.max(0, Math.min(11, Number(appState.selectedMonthIndex) || 9));
  const selKey = months12[selIdx]?.key || currentMonthKey;

  const yatirimTRY = (investments || []).reduce(
    (s, inv) => s + (Number(inv.quantity) || 0) * (Number(inv.currentPrice) || 0),
    0
  );
  const kumbaraTRY = (savingsGoals || []).reduce(
    (s, g) => s + Math.max(0, Number(g.currentAmount) || 0) * getCurrencyRate(g.currency || 'TRY'),
    0
  );
  let cardDebtTRY = 0;
  if (typeof computeCardStats === 'function') {
    (creditCards || []).forEach((card) => {
      cardDebtTRY += computeCardStats(card).usedLimit || 0;
    });
  }

  const byMonthKey = {};
  (transactions || []).forEach((tx) => {
    if (tx.status !== 'realized' || tx.kind === 'transfer') return;
    // Yatırım satışı ve kumbara aktarımları varlık dönüşümüdür; geçmiş ayların net varlığını bozmaması için hariç tutulur
    const txTags = Array.isArray(tx.tags) ? tx.tags : [];
    if (tx.goalId || txTags.includes('yatırım-satışı') || txTags.includes('kumbara')) return;
    const mk = getMonthKey(tx.date);
    if (!byMonthKey[mk]) byMonthKey[mk] = 0;
    const v = getAmountTRY(tx);
    if (tx.kind === 'income') byMonthKey[mk] += v;
    else if (tx.kind === 'expense') byMonthKey[mk] -= v;
  });

  const baseCashAtCurrentTRY = Number(currentMetrics?.mevcutKasaTRY) || 0;
  const sortedAllMonthKeys = Object.keys(byMonthKey).sort();
  let cumulativeUpToCurrent = 0;
  sortedAllMonthKeys.forEach((mk) => {
    if (mk <= currentMonthKey) cumulativeUpToCurrent += byMonthKey[mk];
  });
  const impliedInitialCashTRY = baseCashAtCurrentTRY - cumulativeUpToCurrent;

  const series = [];
  let runningDelta = 0;
  const allKnownBeforeStart = sortedAllMonthKeys.filter((mk) => mk < (months12[0]?.key || ''));
  allKnownBeforeStart.forEach((mk) => {
    runningDelta += byMonthKey[mk];
  });

  months12.forEach((m) => {
    runningDelta += byMonthKey[m.key] || 0;
    const estimatedCashTRY = impliedInitialCashTRY + runningDelta;
    const netWorthTRY = Math.round((estimatedCashTRY + yatirimTRY + kumbaraTRY - cardDebtTRY) * 100) / 100;
    series.push({
      idx: m.idx,
      key: m.key,
      shortLabel: m.shortLabel,
      fullLabel: m.fullLabel,
      netWorthTRY,
      isSelected: m.key === selKey
    });
  });

  return series;
}

function formatAxisMoneyCompact(amountTRY) {
  const target = appState.data?.settings?.displayCurrency || 'TRY';
  const sym = getCurrencySymbol(target);
  if (isPrivacyOn()) return `••• ${sym}`;
  const val = convertFromTRY(amountTRY || 0, target);
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(1).replace('.', ',')}M ${sym}`;
  }
  return `${sign}${new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 }).format(Math.round(abs))} ${sym}`;
}

function buildNetWorthTimelineHTML(months12, currentMetrics) {
  if (appState.data?.settings?.showNetWorthTimeline === false) return '';
  const series = get12MonthsNetWorthSeries(months12, currentMetrics);
  if (!series.length) return '';

  const values = series.map((s) => s.netWorthTRY);
  const rawMin = Math.min(...values, 0);
  const rawMax = Math.max(...values, 0);
  const rawSpan = Math.max(1000, rawMax - rawMin);

  // Temiz ve okunabilir Y ekseni basamakları (4 aralık = 5 çizgi)
  const roughStep = rawSpan / 4;
  const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const norm = roughStep / mag;
  const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  const step = niceNorm * mag;

  const yMin = Math.floor(rawMin / step) * step;
  const yMax = Math.ceil(rawMax / step) * step;
  const yRange = Math.max(step, yMax - yMin);

  const ticks = [];
  for (let v = yMin; v <= yMax + step * 0.001; v += step) {
    ticks.push(Math.round(v));
  }

  const svgW = 720;
  const svgH = 200;
  const leftPad = 74;
  const rightPad = 20;
  const topPad = 16;
  const bottomPad = 28;
  const plotW = svgW - leftPad - rightPad;
  const plotH = svgH - topPad - bottomPad;

  const valToY = (val) => topPad + (1 - (val - yMin) / yRange) * plotH;
  const zeroY = Math.max(topPad, Math.min(topPad + plotH, Math.round(valToY(0) * 10) / 10));
  const zeroPct = Math.max(0, Math.min(100, ((zeroY - topPad) / plotH) * 100));

  const pts = series.map((s, i) => {
    const x = leftPad + (series.length === 1 ? plotW / 2 : (i / (series.length - 1)) * plotW);
    const y = valToY(s.netWorthTRY);
    return { ...s, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
  });

  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const areaPath = `${linePath} L ${pts[pts.length - 1].x} ${zeroY} L ${pts[0].x} ${zeroY} Z`;

  const selPoint = pts.find((p) => p.isSelected) || pts[pts.length - 1];
  const prevPoint = selPoint.idx > 0 ? pts[selPoint.idx - 1] : null;
  const changeFromPrev = prevPoint ? selPoint.netWorthTRY - prevPoint.netWorthTRY : 0;
  const selIsNeg = selPoint.netWorthTRY < 0;

  window.__dashNetWorthSeries = pts;

  return `
    <div id="kf-networth-timeline-card" class="kf-card p-5 space-y-4">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="flex items-center gap-2.5">
          <span class="p-2 rounded-xl ${selIsNeg ? 'kf-badge-danger' : 'kf-badge-accent'}"><i data-lucide="activity" class="w-4 h-4"></i></span>
          <div>
            <h3 class="font-semibold text-sm sm:text-base">Net Varlık Zaman Çizelgesi</h3>
            <p class="text-xs kf-text-muted">Kasa + Yatırım + Kumbara − Kredi Kartı Borçları (12 Aylık Seyir)</p>
          </div>
        </div>
        <div class="text-left sm:text-right min-w-[155px]">
          <div class="text-[11px] kf-text-muted">${escapeHTML(selPoint.fullLabel)} Net Varlık</div>
          <div class="text-base font-extrabold font-mono-num ${selIsNeg ? 'kf-text-danger' : 'kf-text-accent'}">${fmtDisplay(selPoint.netWorthTRY)}</div>
          <div class="text-[11px] font-mono-num min-h-[16px] ${prevPoint ? (changeFromPrev >= 0 ? 'kf-text-emerald' : 'kf-text-danger') : 'kf-text-muted'}">
            ${prevPoint ? `Önceki aya göre: ${changeFromPrev >= 0 ? '+' : ''}${fmtDisplay(changeFromPrev)}` : 'İlk kayıt ayı'}
          </div>
        </div>
      </div>

      <div class="w-full overflow-x-auto">
        <svg viewBox="0 0 ${svgW} ${svgH}" class="w-full min-w-[480px] h-48 select-none">
          <defs>
            <linearGradient id="nw-line-grad" x1="0" y1="${topPad}" x2="0" y2="${topPad + plotH}" gradientUnits="userSpaceOnUse">
              <stop offset="${zeroPct}%" stop-color="var(--accent-primary)" />
              <stop offset="${zeroPct}%" stop-color="var(--accent-danger)" />
            </linearGradient>
            <linearGradient id="nw-area-grad" x1="0" y1="${topPad}" x2="0" y2="${topPad + plotH}" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="var(--accent-primary)" stop-opacity="0.24" />
              <stop offset="${zeroPct}%" stop-color="var(--accent-primary)" stop-opacity="0.03" />
              <stop offset="${zeroPct}%" stop-color="var(--accent-danger)" stop-opacity="0.04" />
              <stop offset="100%" stop-color="var(--accent-danger)" stop-opacity="0.24" />
            </linearGradient>
          </defs>

          <!-- Y EKSENİ DEĞERLERİ VE YATAY KILAVUZ ÇİZGİLERİ -->
          ${ticks.map((tVal) => {
            const ty = Math.round(valToY(tVal) * 10) / 10;
            const isZero = tVal === 0;
            return `
              <line
                x1="${leftPad}"
                y1="${ty}"
                x2="${svgW - rightPad}"
                y2="${ty}"
                stroke="${isZero ? 'var(--text-muted)' : 'var(--border-color)'}"
                stroke-width="${isZero ? '1.3' : '1'}"
                stroke-dasharray="${isZero ? '' : '4 4'}"
                opacity="${isZero ? '0.65' : '0.8'}"
              />
              <text
                x="${leftPad - 8}"
                y="${ty + 3.5}"
                text-anchor="end"
                font-size="10"
                fill="${tVal < 0 ? 'var(--accent-danger)' : isZero ? 'var(--text-secondary)' : 'var(--text-muted)'}"
                font-weight="${isZero ? '700' : '500'}"
                font-family="JetBrains Mono, monospace"
              >${escapeHTML(formatAxisMoneyCompact(tVal))}</text>
            `;
          }).join('')}

          <path d="${areaPath}" fill="url(#nw-area-grad)" />
          <path d="${linePath}" fill="none" stroke="url(#nw-line-grad)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />

          ${pts.map((p) => {
            const isNeg = p.netWorthTRY < 0;
            const strokeColor = isNeg ? 'var(--accent-danger)' : 'var(--accent-primary)';
            const fillColor = p.isSelected
              ? (isNeg ? 'var(--accent-danger)' : 'var(--accent-emerald)')
              : 'var(--bg-card)';
            return `
              <g
                class="cursor-pointer"
                onclick="selectDashboardMonth(${p.idx})"
                onmouseenter="onNetWorthPointHover(event, ${p.idx})"
                onmousemove="moveGlassTooltip(event)"
                onmouseleave="hideGlassTooltip()"
              >
                <circle cx="${p.x}" cy="${p.y}" r="16" fill="transparent" stroke="transparent" />
                <circle
                  cx="${p.x}"
                  cy="${p.y}"
                  r="${p.isSelected ? '6' : '4'}"
                  fill="${fillColor}"
                  stroke="${strokeColor}"
                  stroke-width="2.5"
                />
                <text
                  x="${p.x}"
                  y="${svgH - 6}"
                  text-anchor="middle"
                  font-size="10"
                  fill="${p.isSelected ? strokeColor : 'var(--text-muted)'}"
                  font-weight="${p.isSelected ? '700' : '500'}"
                  font-family="JetBrains Mono, monospace"
                >${escapeHTML(p.shortLabel)}</text>
              </g>
            `;
          }).join('')}
        </svg>
      </div>
    </div>
  `;
}

function onNetWorthPointHover(event, idx) {
  const pt = window.__dashNetWorthSeries?.[idx];
  if (!pt) return;
  const prev = idx > 0 ? window.__dashNetWorthSeries?.[idx - 1] : null;
  const diff = prev ? pt.netWorthTRY - prev.netWorthTRY : null;
  const isNeg = pt.netWorthTRY < 0;

  showGlassTooltip(
    event,
    `
      <div class="text-xs font-bold mb-1">${escapeHTML(pt.fullLabel)}</div>
      <div class="space-y-1 text-[11px] font-mono-num">
        <div class="flex justify-between gap-4"><span class="kf-text-sec">Net Varlık:</span><strong class="${isNeg ? 'kf-text-danger' : 'kf-text-accent'}">${fmtDisplay(pt.netWorthTRY)}</strong></div>
        ${diff !== null ? `<div class="flex justify-between gap-4 border-t kf-divider pt-1 mt-1"><span class="kf-text-sec">Aylık Değişim:</span><strong class="${diff >= 0 ? 'kf-text-emerald' : 'kf-text-danger'}">${diff >= 0 ? '+' : ''}${fmtDisplay(diff)}</strong></div>` : ''}
      </div>
    `
  );
}

function renderDashboard(container, metrics) {
  const { transactions, bankAccounts, categoryLimits, settings } = appState.data;
  const months12 = get12MonthsWindow();
  const selMonth = months12[appState.selectedMonthIndex] || months12[9];
  const maxBarVal = Math.max(1000, ...months12.flatMap((m) => [m.inc, m.exp]));

  // Seçili ayın kategori harcamaları (transferler hariç; kart harcamaları dahildeyse Kart Ödemesi çifte sayılmaz)
  const includeCardsInDonut = settings.includeCardExpensesInAnalytics !== false;
  const catMap = {};
  transactions.forEach((tx) => {
    if (tx.status === 'realized' && tx.kind === 'expense' && getMonthKey(tx.date) === selMonth.key) {
      if (includeCardsInDonut && (tx.cardPaymentCardId || tx.category === 'Kart Ödemesi')) return;
      catMap[tx.category] = (catMap[tx.category] || 0) + getAmountTRY(tx);
    }
  });
  if (includeCardsInDonut) {
    (appState.data.cardExpenses || []).forEach((ce) => {
      if (getMonthKey(ce.date) !== selMonth.key) return;
      const catName = ce.category || 'Diğer';
      catMap[catName] = (catMap[catName] || 0) + (Number(ce.principal) || 0);
    });
  }
  const catList = Object.entries(catMap)
    .map(([name, valueTRY]) => ({ name, valueTRY, limitTRY: categoryLimits[name] || 0 }))
    .sort((a, b) => b.valueTRY - a.valueTRY);
  const totalCatTRY = catList.reduce((s, c) => s + c.valueTRY, 0);
  const catCenter = formatDonutCenter(totalCatTRY);

  // Seçili ayın gelir kategorileri dağılımı (transferler hariç; Aylık Gelir/Gider ile birebir eşleşir)
  const incMap = {};
  transactions.forEach((tx) => {
    if (tx.status === 'realized' && tx.kind === 'income' && getMonthKey(tx.date) === selMonth.key) {
      const catName = tx.category || 'Diğer Gelir';
      incMap[catName] = (incMap[catName] || 0) + getAmountTRY(tx);
    }
  });
  const incList = Object.entries(incMap)
    .map(([name, valueTRY]) => ({ name, valueTRY }))
    .sort((a, b) => b.valueTRY - a.valueTRY);
  const totalIncTRY = incList.reduce((s, c) => s + c.valueTRY, 0);
  const incCenter = formatDonutCenter(totalIncTRY);

  // Demo verileri aktifse tek dokunuşla temizleme bandı
  const demoBannerHTML = settings.isDemoData
    ? `
      <div class="kf-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3" style="border-color: var(--accent-primary); background-color: var(--accent-soft);">
        <div class="flex items-start gap-2.5">
          <span class="p-2 rounded-xl kf-btn-primary shrink-0"><i data-lucide="sparkles" class="w-4 h-4"></i></span>
          <div>
            <div class="font-semibold text-sm">Örnek (Demo) Verilerle Görüntülüyorsun</div>
            <div class="text-xs kf-text-sec mt-0.5">Uygulamayı incelediysen tek dokunuşla demo kayıtlarını temizleyip kendi bütçenle sıfırdan başlayabilirsin.</div>
          </div>
        </div>
        <button onclick="handleClearDataRequest()" class="px-4 py-2 rounded-xl kf-btn-primary text-xs font-semibold shrink-0 flex items-center justify-center gap-1.5">
          <i data-lucide="trash-2" class="w-3.5 h-3.5"></i> Demo Verilerini Temizle
        </button>
      </div>
    `
    : '';

  const upcomingAlertsHTML = buildUpcomingAlertsHTML();
  const monthlyInsightsHTML = buildMonthlyInsightsHTML(selMonth, catList, totalCatTRY);
  const savingsSectionHTML = typeof buildSavingsGoalsHTML === 'function' ? buildSavingsGoalsHTML(metrics) : '';

  // Opsiyonel Banka Hesapları Modülü (+ Transfer, Bakiyeye Göre Sırala & Boşları Gizle)
  const visibleBanks = settings.hideEmptyBanks
    ? bankAccounts.filter((b) => Math.abs(Number(b.balance) || 0) > 0.005)
    : bankAccounts;
  const hiddenEmptyCount = bankAccounts.length - visibleBanks.length;

  const bankSectionHTML = settings.showBankAccounts
    ? `
      <div class="kf-card p-5">
        <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div class="flex items-center gap-2.5">
            <span class="p-2 rounded-xl kf-badge-accent"><i data-lucide="landmark" class="w-4 h-4"></i></span>
            <div>
              <h3 class="font-semibold text-sm sm:text-base">Banka Hesaplarım</h3>
              <p class="text-xs kf-text-muted">Toplam: <strong class="font-mono-num">${fmtDisplay(metrics.banksTotalTRY)}</strong>${hiddenEmptyCount > 0 ? ` <span class="opacity-75">(${hiddenEmptyCount} boş hesap gizli)</span>` : ''}</p>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2.5">
            <label class="flex items-center gap-1.5 text-xs kf-text-sec cursor-pointer select-none">
              <input type="checkbox" ${settings.syncCashWithBanks ? 'checked' : ''} onchange="toggleSyncCashWithBanks(this.checked)" class="w-3.5 h-3.5 rounded" />
              <span>Kasayla eşitle</span>
            </label>
            ${bankAccounts.length > 0 ? `
              <label class="flex items-center gap-1.5 text-xs kf-text-sec cursor-pointer select-none">
                <input type="checkbox" ${settings.hideEmptyBanks ? 'checked' : ''} onchange="toggleHideEmptyBanks(this.checked)" class="w-3.5 h-3.5 rounded" />
                <span>Boşları gizle</span>
              </label>
            ` : ''}
            ${bankAccounts.length >= 2 ? `
              <button onclick="sortBankAccountsByBalance()" class="px-2.5 py-1.5 rounded-xl kf-btn-ghost text-xs font-semibold flex items-center gap-1" title="Bakiyesi yüksek olanları en başa al">
                <i data-lucide="arrow-down-wide-narrow" class="w-3.5 h-3.5"></i> <span class="hidden sm:inline">Bakiyeye Göre</span>
              </button>
              <button onclick="openQuickAddModal(null, 'transfer')" class="px-3 py-1.5 rounded-xl kf-btn-ghost text-xs font-semibold flex items-center gap-1.5">
                <i data-lucide="arrow-left-right" class="w-3.5 h-3.5"></i> Transfer
              </button>
            ` : ''}
            <button onclick="openBankAccountModal()" class="px-3 py-1.5 rounded-xl kf-btn-primary text-xs font-medium flex items-center gap-1">
              <i data-lucide="plus" class="w-3.5 h-3.5"></i> Hesap Ekle
            </button>
          </div>
        </div>

        ${bankAccounts.length === 0 ? '<p class="text-xs kf-text-muted py-3 text-center">Henüz banka hesabı eklenmedi.</p>' : visibleBanks.length === 0 ? '<p class="text-xs kf-text-muted py-3 text-center">Bakiyesi olan hesap bulunmuyor. Tümünü görmek için "Boşları gizle" tikini kaldırabilirsin.</p>' : `
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            ${visibleBanks.map((b) => {
              const realIdx = bankAccounts.findIndex((x) => x.id === b.id);
              const isFirst = realIdx <= 0;
              const isLast = realIdx >= bankAccounts.length - 1;
              return `
              <div
                draggable="true"
                data-bank-id="${b.id}"
                ondragstart="onBankDragStart(event, '${b.id}')"
                ondragover="onBankDragOver(event)"
                ondragleave="onBankDragLeave(event)"
                ondrop="onBankDrop(event, '${b.id}')"
                ondragend="onBankDragEnd(event)"
                class="p-3.5 rounded-xl kf-subtle flex flex-col justify-between gap-2.5 cursor-grab active:cursor-grabbing transition-opacity"
                title="Sıralamak için sürükleyip başka bir hesabın üzerine bırak"
              >
                <div class="flex items-start justify-between gap-2">
                  <div class="flex items-center gap-2 min-w-0">
                    <i data-lucide="grip-vertical" class="hidden sm:block w-3.5 h-3.5 kf-text-muted shrink-0 opacity-60"></i>
                    <span class="w-2.5 h-8 rounded-full shrink-0" style="background-color: ${b.color || '#0f766e'}"></span>
                    <div class="min-w-0">
                      <div class="font-semibold text-sm leading-tight truncate">${escapeHTML(b.name)}</div>
                      <div class="text-[11px] kf-text-muted truncate">${escapeHTML(b.type || 'Vadesiz')}</div>
                    </div>
                  </div>
                  <div class="flex items-center gap-0.5 shrink-0">
                    ${bankAccounts.length >= 2 ? `
                      <button onclick="moveBankAccount('${b.id}', -1)" ${isFirst ? 'disabled' : ''} class="sm:hidden p-1.5 rounded-lg kf-text-muted hover:opacity-80 disabled:opacity-25" title="Yukarı / Sola Taşı"><i data-lucide="chevron-left" class="w-3.5 h-3.5"></i></button>
                      <button onclick="moveBankAccount('${b.id}', 1)" ${isLast ? 'disabled' : ''} class="sm:hidden p-1.5 rounded-lg kf-text-muted hover:opacity-80 disabled:opacity-25" title="Aşağı / Sağa Taşı"><i data-lucide="chevron-right" class="w-3.5 h-3.5"></i></button>
                    ` : ''}
                    <button onclick="openBankAccountModal('${b.id}')" class="p-1.5 rounded-lg kf-text-sec hover:opacity-80" title="Düzenle"><i data-lucide="pencil" class="w-3.5 h-3.5"></i></button>
                    <button onclick="deleteBankAccount('${b.id}')" class="p-1.5 rounded-lg kf-text-danger hover:opacity-80" title="Sil"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
                  </div>
                </div>
                <div class="flex items-end justify-between">
                  <span class="text-base font-bold font-mono-num">${formatMoney(b.balance, b.currency)}</span>
                  <span class="text-[10px] px-2 py-0.5 rounded-md kf-badge-accent font-semibold">${escapeHTML(b.currency)}</span>
                </div>
              </div>
            `;
            }).join('')}
          </div>
        `}
      </div>
    `
    : '';

  // 12 Aylık Sürüklenebilir Bar Grafik Sütunları
  const barsHTML = months12
    .map((m) => {
      const incPct = Math.max(2, Math.round((m.inc / maxBarVal) * 100));
      const expPct = Math.max(2, Math.round((m.exp / maxBarVal) * 100));
      const isSel = m.idx === appState.selectedMonthIndex;
      return `
        <div
          data-month-idx="${m.idx}"
          onclick="selectDashboardMonth(${m.idx})"
          onmouseenter="onMonthBarHover(event, ${m.idx})"
          onmousemove="moveGlassTooltip(event)"
          onmouseleave="hideGlassTooltip()"
          class="month-bar-col flex-1 min-w-[78px] px-2.5 pt-3 pb-2 rounded-xl flex flex-col items-center cursor-pointer"
          style="${isSel ? 'background-color: var(--accent-soft); box-shadow: inset 0 0 0 1px var(--accent-primary);' : ''}"
        >
          <div class="w-full h-36 flex items-end justify-center gap-1.5">
            <div class="month-bar-rect w-5 rounded-t-md" style="height: ${incPct}%; background: var(--accent-emerald);"></div>
            <div class="month-bar-rect w-5 rounded-t-md" style="height: ${expPct}%; background: var(--accent-danger);"></div>
          </div>
          <span class="text-[11px] mt-2 font-mono-num ${isSel ? 'font-bold kf-text-accent' : 'kf-text-sec'}">${m.shortLabel}</span>
        </div>
      `;
    })
    .join('');

  // Akıcı İnteraktif SVG Donut Grafiği (Gerçek SVG yayları — kusursuz hover algılama)
  let cumPct = 0;
  const donutSlicesHTML = catList
    .map((c, idx) => {
      const share = totalCatTRY > 0 ? c.valueTRY / totalCatTRY : 0;
      if (share <= 0) return '';
      const startFrac = cumPct;
      const endFrac = cumPct + share;
      cumPct = endFrac;
      const sliceColor = getCategoryColor(c.name, idx);
      const dPath = buildDonutArcPath(60, 60, 40, startFrac, endFrac);
      return `
        <path
          class="donut-slice cursor-pointer"
          data-donut-idx="${idx}"
          d="${dPath}"
          fill="none"
          stroke="${sliceColor}"
          stroke-width="16"
          pointer-events="stroke"
          onclick="openCategoryInDailyFlow(${idx})"
          onmouseenter="onDonutHover(event, 'cat', ${idx})"
          onmousemove="moveGlassTooltip(event)"
          onmouseleave="onDonutLeave('cat')"
        />
      `;
    })
    .join('');

  let incCumPct = 0;
  const incDonutSlicesHTML = incList
    .map((c, idx) => {
      const share = totalIncTRY > 0 ? c.valueTRY / totalIncTRY : 0;
      if (share <= 0) return '';
      const startFrac = incCumPct;
      const endFrac = incCumPct + share;
      incCumPct = endFrac;
      const sliceColor = getCategoryColor(c.name, idx);
      const dPath = buildDonutArcPath(60, 60, 40, startFrac, endFrac);
      return `
        <path
          class="donut-slice cursor-pointer"
          data-donut-idx="${idx}"
          d="${dPath}"
          fill="none"
          stroke="${sliceColor}"
          stroke-width="16"
          pointer-events="stroke"
          onclick="openCategoryInDailyFlow(${idx}, 'income')"
          onmouseenter="onDonutHover(event, 'inc', ${idx})"
          onmousemove="moveGlassTooltip(event)"
          onmouseleave="onDonutLeave('inc')"
        />
      `;
    })
    .join('');

  window.__dashMonths12 = months12;
  window.__dashCatList = catList;
  window.__dashCatTotal = totalCatTRY;
  window.__dashIncList = incList;
  window.__dashIncTotal = totalIncTRY;
  window.__dashSelMonthKey = selMonth.key;

  const ratioPct = selMonth.inc > 0 ? Math.round((selMonth.exp / selMonth.inc) * 100) : 0;
  const totalDebtTRY = (metrics.totalCardDebtTRY || 0) + (metrics.totalLoanDebtTRY || 0);
  const netWorthSub =
    totalDebtTRY > 0
      ? `Brüt: ${fmtDisplay(metrics.toplamVarlikTRY)} • Borç: -${fmtDisplay(totalDebtTRY)}`
      : metrics.kumbaraTotalTRY > 0
      ? `Kasa + ${fmtDisplay(metrics.yatirimDegerTRY)} yatırım + ${fmtDisplay(metrics.kumbaraTotalTRY)} kumbara`
      : `Kasa + ${fmtDisplay(metrics.yatirimDegerTRY)} yatırım`;

  container.innerHTML = `
    <div class="space-y-6">
      ${demoBannerHTML}
      ${upcomingAlertsHTML}
      ${monthlyInsightsHTML}

      <!-- 4 ANA METRİK KARTI -->
      <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div class="kf-card p-5">
          <div class="flex items-center justify-between">
            <span class="text-xs font-medium kf-text-sec">Mevcut Kasa</span>
            <span class="p-2 rounded-xl kf-badge-accent"><i data-lucide="wallet" class="w-4 h-4"></i></span>
          </div>
          <div class="text-2xl font-bold font-mono-num mt-2">${fmtDisplay(metrics.mevcutKasaTRY)}</div>
          <div class="text-xs kf-text-muted mt-1.5">${settings.showBankAccounts && settings.syncCashWithBanks && bankAccounts.length > 0 ? 'Banka hesapları toplamı' : 'Fiilen eldeki nakit bakiye'}</div>
        </div>

        <div class="kf-card p-5">
          <div class="flex items-center justify-between">
            <span class="text-xs font-medium kf-text-sec">Net Kullanılabilir Bakiye</span>
            <span class="p-2 rounded-xl ${metrics.netKullanilabilirTRY >= 0 ? 'kf-badge-emerald' : 'kf-badge-danger'}"><i data-lucide="shield-check" class="w-4 h-4"></i></span>
          </div>
          <div class="text-2xl font-bold font-mono-num mt-2 ${metrics.netKullanilabilirTRY >= 0 ? 'kf-text-emerald' : 'kf-text-danger'}">${fmtDisplay(metrics.netKullanilabilirTRY)}</div>
          <div class="text-xs kf-text-muted mt-1.5 truncate">+${fmtDisplay(metrics.kesinGelecekTRY)} gelecek • -${fmtDisplay(metrics.currentMonthGidecekTRY)} gidecek</div>
        </div>

        <div class="kf-card p-5">
          <div class="flex items-center justify-between">
            <span class="text-xs font-medium kf-text-sec">Günlük Harcama Limiti</span>
            <span class="p-2 rounded-xl kf-badge-amber"><i data-lucide="sparkles" class="w-4 h-4"></i></span>
          </div>
          <div class="text-2xl font-bold font-mono-num mt-2 kf-text-amber">${fmtDisplay(metrics.gunlukLimitTRY)}</div>
          <div class="text-xs kf-text-muted mt-1.5">Ay sonuna kalan ${metrics.daysLeft} güne bölündü</div>
        </div>

        <div class="kf-card p-5">
          <div class="flex items-center justify-between">
            <span class="text-xs font-medium kf-text-sec">Net Değer (Varlık)</span>
            <span class="p-2 rounded-xl kf-badge-accent"><i data-lucide="trending-up" class="w-4 h-4"></i></span>
          </div>
          <div class="text-2xl font-bold font-mono-num mt-2 ${metrics.netDegerTRY >= 0 ? 'kf-text-accent' : 'kf-text-danger'}">${fmtDisplay(metrics.netDegerTRY)}</div>
          <div class="text-xs kf-text-muted mt-1.5 truncate">${netWorthSub}</div>
        </div>
      </div>

      ${bankSectionHTML}
      ${savingsSectionHTML}
      ${buildNetWorthTimelineHTML(months12, metrics)}

      <!-- AYLIK GELİR / GİDER DENGESİ -->
      <div class="kf-card p-5 flex flex-col justify-between">
          <div>
            <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h3 class="font-semibold text-base">Aylık Gelir / Gider Dengesi</h3>
                <p class="text-xs kf-text-muted">Grafiği sürükleyerek veya kaydırarak ayları gez (transferler grafik dışı tutulur)</p>
              </div>
              <div class="flex items-center gap-3 text-xs">
                <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm" style="background: var(--accent-emerald)"></span> Gelir</span>
                <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm" style="background: var(--accent-danger)"></span> Gider</span>
              </div>
            </div>

            <div id="monthly-chart-scroll" class="chart-scroll-area flex items-end gap-1.5 overflow-x-auto pb-2 pt-1">
              ${barsHTML}
            </div>

            <div class="mt-2.5 flex items-center gap-2.5 px-1">
              <button onclick="selectDashboardMonth(Math.max(0, appState.selectedMonthIndex - 1))" class="p-1 rounded-lg kf-text-muted hover:opacity-100 opacity-75 transition-opacity" title="Önceki Ay">
                <i data-lucide="chevron-left" class="w-3.5 h-3.5"></i>
              </button>
              <input id="monthly-sleek-slider" type="range" min="0" max="11" step="1" value="${appState.selectedMonthIndex}" oninput="onSleekSliderInput(Number(this.value))" class="kf-sleek-slider flex-1" />
              <button onclick="selectDashboardMonth(Math.min(11, appState.selectedMonthIndex + 1))" class="p-1 rounded-lg kf-text-muted hover:opacity-100 opacity-75 transition-opacity" title="Sonraki Ay">
                <i data-lucide="chevron-right" class="w-3.5 h-3.5"></i>
              </button>
            </div>
          </div>

          <div class="mt-4 p-3.5 rounded-xl kf-subtle grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
            <div>
              <div class="text-[11px] kf-text-muted">${selMonth.fullLabel} • Gelir</div>
              <div class="text-sm font-bold font-mono-num kf-text-emerald mt-0.5">+${fmtDisplay(selMonth.inc)}</div>
            </div>
            <div>
              <div class="text-[11px] kf-text-muted">Toplam Gider</div>
              <div class="text-sm font-bold font-mono-num kf-text-danger mt-0.5">-${fmtDisplay(selMonth.exp)}</div>
            </div>
            <div class="sm:text-right pt-2 sm:pt-0 border-t sm:border-t-0 kf-divider">
              <div class="text-[11px] kf-text-muted">Net Fark (Gelir - Gider)</div>
              <div class="text-base font-extrabold font-mono-num mt-0.5 ${selMonth.net >= 0 ? 'kf-text-emerald' : 'kf-text-danger'}">
                ${selMonth.net >= 0 ? '+' : ''}${fmtDisplay(selMonth.net)}
              </div>
              <div class="text-[10px] kf-text-muted">${selMonth.inc > 0 ? `Gider/Gelir: %${ratioPct}` : 'Gelir kaydı yok'}</div>
            </div>
          </div>
        </div>

      <!-- GİDER & GELİR DAĞILIMI (DONUT GRAFİKLERİ) -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <!-- GİDER DAĞILIMI -->
        <div class="kf-card p-5 flex flex-col">
          <div class="flex items-start justify-between gap-2 mb-0.5">
            <h3 class="font-semibold text-base">Gider Dağılımı</h3>
            <label class="flex items-center gap-1.5 text-[11px] kf-text-sec cursor-pointer select-none shrink-0" title="Kredi kartı harcamalarını kategori dağılımına dahil et (kart ödemeleri çifte sayılmaz)">
              <input type="checkbox" ${includeCardsInDonut ? 'checked' : ''} onchange="toggleIncludeCardExpenses(this.checked)" class="w-3.5 h-3.5 rounded" />
              <span>Kart dahil</span>
            </label>
          </div>
          <p class="text-xs kf-text-muted mb-4">${selMonth.fullLabel} • Detay için dilime veya satıra tıkla</p>

          ${catList.length === 0 ? '<div class="flex-1 flex items-center justify-center text-sm kf-text-muted py-10">Bu ay gerçekleşen gider kaydı yok.</div>' : `
            <div class="relative flex items-center justify-center my-2 mb-5">
              <svg id="cat-donut-svg" viewBox="6 6 108 108" class="w-52 h-52 -rotate-90">${donutSlicesHTML}</svg>
              <div id="cat-donut-center" class="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-10">
                <span class="text-[11px] kf-text-muted uppercase tracking-wide">Toplam</span>
                <span class="${catCenter.sizeClass} font-bold font-mono-num mt-0.5 leading-tight">${catCenter.text}</span>
              </div>
            </div>
            <div class="space-y-2 overflow-y-auto max-h-52 pr-1">
              ${catList.map((c, idx) => {
                const hasLimit = c.limitTRY > 0;
                const pct = hasLimit ? Math.min(100, Math.round((c.valueTRY / c.limitTRY) * 100)) : 0;
                const exceeded = hasLimit && c.valueTRY > c.limitTRY;
                return `
                  <div
                    data-legend-idx="${idx}"
                    onclick="openCategoryInDailyFlow(${idx}, 'expense')"
                    onmouseenter="onDonutHover(event, 'cat', ${idx})"
                    onmousemove="moveGlassTooltip(event)"
                    onmouseleave="onDonutLeave('cat')"
                    class="donut-legend-row p-1.5 rounded-lg space-y-1 cursor-pointer"
                    title="Günlük Akış'ta bu gider kategorisini filtrele"
                  >
                    <div class="flex items-center justify-between text-xs gap-2">
                      <div class="flex items-center gap-2 min-w-0">
                        <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${getCategoryColor(c.name, idx)}"></span>
                        <span class="font-medium truncate">${escapeHTML(c.name)}</span>
                        ${exceeded ? '<span class="px-1.5 py-0.5 rounded kf-badge-danger text-[10px] font-semibold shrink-0">Limit Aşıldı</span>' : ''}
                      </div>
                      <span class="font-mono-num font-semibold shrink-0">${fmtDisplay(c.valueTRY)}</span>
                    </div>
                    ${hasLimit ? `<div class="w-full h-1.5 rounded-full overflow-hidden" style="background: var(--bg-subtle)"><div class="h-full rounded-full" style="width:${pct}%; background:${exceeded ? 'var(--accent-danger)' : pct > 80 ? 'var(--accent-amber)' : 'var(--accent-emerald)'}"></div></div>` : ''}
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>

        <!-- GELİR DAĞILIMI -->
        <div class="kf-card p-5 flex flex-col">
          <div class="flex items-start justify-between gap-2 mb-0.5">
            <h3 class="font-semibold text-base">Gelir Dağılımı</h3>
            <span class="px-2 py-0.5 rounded-md kf-badge-emerald text-[11px] font-semibold shrink-0">${incList.length} kaynak</span>
          </div>
          <p class="text-xs kf-text-muted mb-4">${selMonth.fullLabel} • Detay için dilime veya satıra tıkla</p>

          ${incList.length === 0 ? '<div class="flex-1 flex items-center justify-center text-sm kf-text-muted py-10">Bu ay gerçekleşen gelir kaydı yok.</div>' : `
            <div class="relative flex items-center justify-center my-2 mb-5">
              <svg id="inc-donut-svg" viewBox="6 6 108 108" class="w-52 h-52 -rotate-90">${incDonutSlicesHTML}</svg>
              <div id="inc-donut-center" class="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-10">
                <span class="text-[11px] kf-text-muted uppercase tracking-wide">Toplam</span>
                <span class="${incCenter.sizeClass} font-bold font-mono-num kf-text-emerald mt-0.5 leading-tight">${incCenter.text}</span>
              </div>
            </div>
            <div class="space-y-2 overflow-y-auto max-h-52 pr-1">
              ${incList.map((c, idx) => {
                const sharePct = totalIncTRY > 0 ? ((c.valueTRY / totalIncTRY) * 100).toFixed(1) : '0';
                const barPct = totalIncTRY > 0 ? Math.min(100, Math.round((c.valueTRY / totalIncTRY) * 100)) : 0;
                const rowColor = getCategoryColor(c.name, idx);
                return `
                  <div
                    data-legend-idx="${idx}"
                    onclick="openCategoryInDailyFlow(${idx}, 'income')"
                    onmouseenter="onDonutHover(event, 'inc', ${idx})"
                    onmousemove="moveGlassTooltip(event)"
                    onmouseleave="onDonutLeave('inc')"
                    class="donut-legend-row p-1.5 rounded-lg space-y-1 cursor-pointer"
                    title="Günlük Akış'ta bu gelir kategorisini filtrele"
                  >
                    <div class="flex items-center justify-between text-xs gap-2">
                      <div class="flex items-center gap-2 min-w-0">
                        <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${rowColor}"></span>
                        <span class="font-medium truncate">${escapeHTML(c.name)}</span>
                        <span class="text-[10px] font-mono-num kf-text-muted shrink-0">%${sharePct}</span>
                      </div>
                      <span class="font-mono-num font-semibold kf-text-emerald shrink-0">+${fmtDisplay(c.valueTRY)}</span>
                    </div>
                    <div class="w-full h-1.5 rounded-full overflow-hidden" style="background: var(--bg-subtle)">
                      <div class="h-full rounded-full" style="width:${barPct}%; background:${rowColor}"></div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>
      </div>

      <!-- "ALIRSAM NE OLUR?" SİMÜLATÖRÜ -->
      <div class="kf-card p-5">
        <div class="flex items-center gap-2.5 mb-4">
          <span class="p-2 rounded-xl kf-badge-amber"><i data-lucide="calculator" class="w-4 h-4"></i></span>
          <div>
            <h3 class="font-semibold text-base">"Alırsam Ne Olur?" Simülatörü</h3>
            <p class="text-xs kf-text-muted">Verilerini bozmadan potansiyel harcamanın günlük limitine ve bütçene etkisini test et</p>
          </div>
        </div>
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          <div class="lg:col-span-5 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label class="block text-xs kf-text-muted mb-1">Tutar</label>
              <input id="sim-amount" type="text" value="${escapeHTML(appState.simAmount)}" oninput="updateSimulator()" class="w-full px-3 py-2 text-sm font-mono-num kf-input" />
            </div>
            <div>
              <label class="block text-xs kf-text-muted mb-1">Birim</label>
              <select id="sim-curr" onchange="updateSimulator()" class="w-full px-2 py-2 text-sm kf-input">${buildCurrencyOptionsHTML(appState.simCurr)}</select>
            </div>
            <div>
              <label class="block text-xs kf-text-muted mb-1">Taksit</label>
              <select id="sim-inst" onchange="updateSimulator()" class="w-full px-2 py-2 text-sm kf-input">
                ${[1, 2, 3, 4, 6, 9, 12].map((n) => `<option value="${n}" ${appState.simInstallments === n ? 'selected' : ''}>${n === 1 ? 'Peşin' : n + 'x'}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-xs kf-text-muted mb-1">Aylık Faiz %</label>
              <input id="sim-interest" type="text" value="${escapeHTML(appState.simInterest)}" oninput="updateSimulator()" placeholder="0" class="w-full px-2.5 py-2 text-sm font-mono-num kf-input" />
            </div>
          </div>
          <div id="sim-results" class="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-3"></div>
        </div>
      </div>

      <!-- TEK TIKLA AYLIK FİNANSAL KARNE (PDF / YAZDIR) -->
      <div class="kf-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div class="flex items-start gap-3">
          <span class="p-2.5 rounded-xl kf-badge-accent shrink-0"><i data-lucide="file-text" class="w-5 h-5"></i></span>
          <div>
            <h3 class="font-semibold text-sm sm:text-base">Aylık Finansal Karne (${escapeHTML(selMonth.fullLabel)})</h3>
            <p class="text-xs kf-text-muted mt-0.5">Seçili ayın gelir/gider özetini, kategori dağılımını ve varlık durumunu sade bir PDF raporuna dönüştür.</p>
          </div>
        </div>
        <button onclick="openMonthlyReportModal('${escapeHTML(selMonth.key)}')" class="px-4 py-2.5 rounded-xl kf-btn-primary text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0">
          <i data-lucide="printer" class="w-4 h-4"></i> Karnayı Görüntüle / PDF
        </button>
      </div>
    </div>
  `;

  initMonthlyChartDragAndSync();
  updateSimulator();
  if (window.lucide) lucide.createIcons({ nodes: [container] });
}

// =============================================================================
// 1.3 TEK TIKLA AYLIK FİNANSAL KARNE (PDF / YAZDIR — v1.5)
// =============================================================================
function openMonthlyReportModal(monthKey) {
  try {
    const months12 = get12MonthsWindow();
    const selMonth = months12.find((m) => m.key === monthKey) || months12[appState.selectedMonthIndex] || months12[9];
    const metrics = computeMetrics();
    const { transactions, categoryLimits, bankAccounts, creditCards, savingsGoals, investments } = appState.data;

    const incMap = {};
    const expMap = {};
    let txCount = 0;

    (transactions || []).forEach((tx) => {
      if (tx.status !== 'realized' || tx.kind === 'transfer' || getMonthKey(tx.date) !== selMonth.key) return;
      txCount++;
      const v = getAmountTRY(tx);
      if (tx.kind === 'income') {
        incMap[tx.category] = (incMap[tx.category] || 0) + v;
      } else if (tx.kind === 'expense') {
        expMap[tx.category] = (expMap[tx.category] || 0) + v;
      }
    });

    const expRows = Object.entries(expMap)
      .map(([name, val]) => ({ name, val, limit: categoryLimits?.[name] || 0 }))
      .sort((a, b) => b.val - a.val);

    const incRows = Object.entries(incMap)
      .map(([name, val]) => ({ name, val }))
      .sort((a, b) => b.val - a.val);

    let totalCardDebtTRY = 0;
    if (typeof computeCardStats === 'function') {
      (creditCards || []).forEach((card) => {
        totalCardDebtTRY += computeCardStats(card).usedLimit || 0;
      });
    }

    const netWorthTRY = Math.max(0, metrics.toplamVarlikTRY - totalCardDebtTRY);
    const savingsRate = selMonth.inc > 0 ? Math.round(((selMonth.inc - selMonth.exp) / selMonth.inc) * 100) : null;

    const root = document.getElementById('modal-root');
    if (!root) return;

    root.innerHTML = `
      <div class="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
        <div id="kf-printable-report" class="w-full max-w-2xl kf-card p-6 sm:p-8 shadow-2xl my-auto space-y-6">
          <div class="flex items-start justify-between gap-4 border-b kf-divider pb-4">
            <div>
              <div class="text-[11px] font-bold uppercase tracking-wider kf-text-accent">DiJüzdan Aylık Finansal Karne</div>
              <h3 class="text-xl font-extrabold mt-0.5">${escapeHTML(selMonth.fullLabel)} Özet Raporu</h3>
              <p class="text-xs kf-text-muted mt-0.5">Oluşturulma: ${escapeHTML(formatDateTR(getTodayISO()))} • ${txCount} gerçekleşen işlem</p>
            </div>
            <div class="flex items-center gap-2 no-print shrink-0">
              <button type="button" onclick="triggerReportPrint()" class="px-4 py-2 rounded-xl kf-btn-primary text-xs font-semibold flex items-center gap-1.5">
                <i data-lucide="printer" class="w-3.5 h-3.5"></i> Yazdır / PDF Kaydet
              </button>
              <button type="button" onclick="closeModal()" class="p-2 rounded-xl kf-btn-ghost text-xs">✕</button>
            </div>
          </div>

          <!-- AYLIK NAKİT AKIŞI ÖZETİ -->
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div class="p-3.5 rounded-xl kf-subtle">
              <div class="text-[11px] kf-text-muted">Toplam Gelir</div>
              <div class="text-base font-bold font-mono-num kf-text-emerald mt-0.5">+${fmtDisplay(selMonth.inc, true)}</div>
            </div>
            <div class="p-3.5 rounded-xl kf-subtle">
              <div class="text-[11px] kf-text-muted">Toplam Gider</div>
              <div class="text-base font-bold font-mono-num kf-text-danger mt-0.5">-${fmtDisplay(selMonth.exp, true)}</div>
            </div>
            <div class="p-3.5 rounded-xl kf-subtle">
              <div class="text-[11px] kf-text-muted">Aylık Net Fark</div>
              <div class="text-base font-extrabold font-mono-num mt-0.5 ${selMonth.net >= 0 ? 'kf-text-emerald' : 'kf-text-danger'}">
                ${selMonth.net >= 0 ? '+' : ''}${fmtDisplay(selMonth.net, true)}
              </div>
              <div class="text-[10px] kf-text-muted">${savingsRate !== null ? `Tasarruf oranı: %${savingsRate}` : 'Gelir kaydı yok'}</div>
            </div>
          </div>

          <!-- GİDER KATEGORİLERİ -->
          <div class="space-y-2.5">
            <h4 class="font-bold text-sm">Gider Kategori Dağılımı</h4>
            ${expRows.length === 0 ? `
              <div class="p-4 rounded-xl kf-subtle text-xs kf-text-muted text-center">Bu ay gider kaydı bulunmuyor.</div>
            ` : `
              <div class="rounded-xl border kf-divider overflow-hidden">
                <div class="divide-y kf-divider text-xs">
                  ${expRows.map((r) => {
                    const share = selMonth.exp > 0 ? Math.round((r.val / selMonth.exp) * 100) : 0;
                    const limitNote = r.limit > 0
                      ? r.val > r.limit
                        ? ` • <span class="kf-text-danger font-semibold">Limit (${fmtDisplay(r.limit, true)}) aşıldı</span>`
                        : ` • Limit: ${fmtDisplay(r.limit, true)}`
                      : '';
                    return `
                      <div class="p-3 flex items-center justify-between gap-2">
                        <div class="min-w-0">
                          <span class="font-semibold">${escapeHTML(r.name)}</span>
                          <span class="text-[11px] kf-text-muted ml-1.5">(%${share}${limitNote})</span>
                        </div>
                        <span class="font-mono-num font-bold kf-text-danger shrink-0">-${fmtDisplay(r.val, true)}</span>
                      </div>
                    `;
                  }).join('')}
                </div>
              </div>
            `}
          </div>

          <!-- GELİR KATEGORİLERİ -->
          ${incRows.length > 0 ? `
            <div class="space-y-2">
              <h4 class="font-bold text-sm">Gelir Kaynakları</h4>
              <div class="rounded-xl border kf-divider overflow-hidden">
                <div class="divide-y kf-divider text-xs">
                  ${incRows.map((r) => `
                    <div class="p-3 flex items-center justify-between gap-2">
                      <span class="font-semibold">${escapeHTML(r.name)}</span>
                      <span class="font-mono-num font-bold kf-text-emerald">+${fmtDisplay(r.val, true)}</span>
                    </div>
                  `).join('')}
                </div>
              </div>
            </div>
          ` : ''}

          <!-- GENEL BİLANÇO & VARLIK ÖZETİ -->
          <div class="p-4 rounded-xl kf-subtle space-y-2 text-xs">
            <div class="font-bold text-sm mb-1">Güncel Bilanço Özeti</div>
            <div class="flex justify-between"><span class="kf-text-sec">Mevcut Kasa (${(bankAccounts || []).length} hesap):</span><strong class="font-mono-num">${fmtDisplay(metrics.mevcutKasaTRY, true)}</strong></div>
            <div class="flex justify-between"><span class="kf-text-sec">Yatırım Portföyü (${(investments || []).length} varlık):</span><strong class="font-mono-num">${fmtDisplay(metrics.yatirimDegerTRY, true)}</strong></div>
            <div class="flex justify-between"><span class="kf-text-sec">Kumbara Hedefleri (${(savingsGoals || []).length} hedef):</span><strong class="font-mono-num">${fmtDisplay(metrics.kumbaraTotalTRY, true)}</strong></div>
            <div class="flex justify-between"><span class="kf-text-sec">Kredi Kartı Açık Borcu:</span><strong class="font-mono-num kf-text-danger">-${fmtDisplay(totalCardDebtTRY, true)}</strong></div>
            <div class="flex justify-between border-t kf-divider pt-2 mt-1 text-sm">
              <span class="font-bold">Tahmini Net Varlık:</span>
              <strong class="font-mono-num kf-text-accent">${fmtDisplay(netWorthTRY, true)}</strong>
            </div>
          </div>
        </div>
      </div>
    `;

    if (window.lucide) lucide.createIcons({ nodes: [root] });
  } catch (err) {
    console.error('Finansal karne oluşturma hatası:', err);
    showToast('Rapor hazırlanırken bir sorun oluştu.', 'warning');
  }
}

function triggerReportPrint() {
  try {
    window.print();
  } catch {
    showToast('Yazdırma penceresi açılamadı.', 'warning');
  }
}

function toggleBankAccountsModule(checked) {
  appState.data.settings.showBankAccounts = checked;
  persist();
  renderApp();
}

function toggleSyncCashWithBanks(checked) {
  appState.data.settings.syncCashWithBanks = checked;
  persist();
  renderApp();
}

function openBankAccountModal(editId = null) {
  const bank = editId ? appState.data.bankAccounts.find((b) => b.id === editId) : null;
  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div class="w-full max-w-md kf-card p-6 shadow-2xl">
        <div class="flex items-center justify-between mb-4">
          <h3 class="font-bold text-lg">${bank ? 'Banka Hesabını Düzenle' : 'Banka Hesabı Ekle'}</h3>
          <button onclick="closeModal()" class="p-1.5 rounded-lg kf-text-muted">✕</button>
        </div>
        <form onsubmit="saveBankAccount(event, '${editId || ''}')" class="space-y-3.5">
          <div>
            <label class="block text-xs kf-text-sec mb-1">Banka / Hesap Adı</label>
            <input id="ba-name" type="text" required value="${bank ? escapeHTML(bank.name) : ''}" placeholder="Örn: Ziraat Bankası, Enpara" class="w-full px-3.5 py-2 text-sm kf-input" />
          </div>
          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="block text-xs kf-text-sec mb-1">Hesap Türü / Not</label>
              <input id="ba-type" type="text" value="${bank ? escapeHTML(bank.type || '') : 'Vadesiz TL'}" class="w-full px-3 py-2 text-sm kf-input" />
            </div>
            <div>
              <label class="block text-xs kf-text-sec mb-1">Para Birimi</label>
              <select id="ba-curr" class="w-full px-3 py-2 text-sm kf-input">${buildCurrencyOptionsHTML(bank ? bank.currency : 'TRY')}</select>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="block text-xs kf-text-sec mb-1">Güncel Bakiye</label>
              <input id="ba-balance" type="text" required value="${bank ? bank.balance : '0'}" class="w-full px-3 py-2 text-sm font-mono-num kf-input" />
            </div>
            <div>
              <label class="block text-xs kf-text-sec mb-1">Renk Etiketi</label>
              <input id="ba-color" type="color" value="${bank ? bank.color : '#0f766e'}" class="w-full h-10 p-1 rounded-xl kf-input cursor-pointer" />
            </div>
          </div>
          <div class="pt-2 flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl text-xs font-semibold kf-btn-ghost">İptal</button>
            <button type="submit" class="px-5 py-2 rounded-xl text-xs font-semibold kf-btn-primary">Kaydet</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

function saveBankAccount(e, editId) {
  e.preventDefault();
  const name = document.getElementById('ba-name').value.trim();
  const type = document.getElementById('ba-type').value.trim();
  const currency = document.getElementById('ba-curr').value;
  const balance = evaluateMathExpression(document.getElementById('ba-balance').value) ?? 0;
  const color = document.getElementById('ba-color').value;
  if (!name) return;

  if (editId) {
    const b = appState.data.bankAccounts.find((x) => x.id === editId);
    if (b) Object.assign(b, { name, type, currency, balance, color });
    showToast('Banka hesabı güncellendi.');
  } else {
    appState.data.bankAccounts.push({ id: uid(), name, type, currency, balance, color });
    showToast('Banka hesabı eklendi.');
  }
  persist();
  closeModal();
  renderApp();
}

function deleteBankAccount(id) {
  const bank = appState.data.bankAccounts.find((b) => b.id === id);
  if (!bank) return;
  pushUndoSnapshot();
  if (typeof recordRecentlyDeleted === 'function') {
    recordRecentlyDeleted({
      entityType: 'bank_account',
      typeLabel: 'Banka Hesabı',
      title: bank.name,
      subtitle: bank.type || 'Hesap',
      amount: bank.balance,
      currency: bank.currency || 'TRY',
      payload: JSON.parse(JSON.stringify(bank))
    });
  }
  appState.data.bankAccounts = appState.data.bankAccounts.filter((b) => b.id !== id);
  persist();
  renderApp();
  showToast('Banka hesabı silindi.', 'info', { allowUndo: true });
}

function updateSimulator() {
  const amountEl = document.getElementById('sim-amount');
  const resEl = document.getElementById('sim-results');
  if (!amountEl || !resEl) return;

  appState.simAmount = amountEl.value;
  appState.simCurr = document.getElementById('sim-curr').value;
  appState.simInstallments = Number(document.getElementById('sim-inst').value) || 1;
  appState.simInterest = document.getElementById('sim-interest').value;

  const metrics = computeMetrics();
  const parsed = evaluateMathExpression(appState.simAmount) || 0;
  const principalTRY = Math.max(0, parsed * getCurrencyRate(appState.simCurr));
  const intRate = Math.max(0, parseFloat(String(appState.simInterest).replace(',', '.')) || 0);
  const totalWithIntTRY = principalTRY + principalTRY * (intRate / 100) * appState.simInstallments;
  const monthlyTRY = totalWithIntTRY / appState.simInstallments;
  const newNetTRY = metrics.netKullanilabilirTRY - monthlyTRY;
  const newDailyTRY = newNetTRY > 0 ? newNetTRY / metrics.daysLeft : 0;

  resEl.innerHTML = `
    <div class="p-3.5 rounded-xl kf-subtle">
      <div class="text-xs kf-text-muted">Aylık Ödeme (Faiz Dahil)</div>
      <div class="text-base font-bold font-mono-num kf-text-amber mt-0.5">-${fmtDisplay(monthlyTRY)}</div>
      <div class="text-[11px] kf-text-muted">Toplam: ${fmtDisplay(totalWithIntTRY)}</div>
    </div>
    <div class="p-3.5 rounded-xl kf-subtle">
      <div class="text-xs kf-text-muted">Yeni Net Bakiye</div>
      <div class="text-base font-bold font-mono-num ${newNetTRY >= 0 ? 'kf-text-emerald' : 'kf-text-danger'} mt-0.5">${fmtDisplay(newNetTRY)}</div>
      <div class="text-[11px] kf-text-muted">Mevcut: ${fmtDisplay(metrics.netKullanilabilirTRY)}</div>
    </div>
    <div class="p-3.5 rounded-xl kf-subtle">
      <div class="text-xs kf-text-muted">Yeni Günlük Limit</div>
      <div class="text-base font-bold font-mono-num kf-text-accent mt-0.5">${fmtDisplay(newDailyTRY)}</div>
      <div class="text-[11px] kf-text-muted">Fark: -${fmtDisplay(Math.max(0, metrics.gunlukLimitTRY - newDailyTRY))}/gün</div>
    </div>
  `;
}

function buildUpcomingAlertsHTML() {
  const alerts = [];

  if (typeof computeCardStats === 'function') {
    (appState.data.creditCards || []).forEach((card) => {
      const st = computeCardStats(card);
      if (st.periodDueTotal <= 0 || st.isMinPaidThisMonth) return;
      const daysToDue = getDaysUntilDayOfMonth(card.dueDay);
      if (daysToDue <= 3) {
        const dayText = daysToDue === 0 ? 'son ödeme günü BUGÜN' : `son ödeme tarihine ${daysToDue} gün kaldı`;
        const minText =
          st.minPaymentAmount > 0
            ? ` <span class="kf-text-muted">(Asgari: <strong class="font-mono-num">${fmtDisplay(st.minPaymentAmount)}</strong>)</span>`
            : '';
        alerts.push({
          urgent: daysToDue <= 1,
          icon: 'credit-card',
          text: `<strong>${escapeHTML(card.name)}</strong> ${dayText} — <strong class="font-mono-num">${fmtDisplay(st.periodDueTotal)}</strong>${minText}`,
          actionLabel: 'Öde',
          actionJs: `openPayCardModal('${card.id}')`
        });
      }
    });
  }

  if (typeof computeLoanStats === 'function') {
    (appState.data.loans || []).forEach((loan) => {
      const st = computeLoanStats(loan);
      if (st.isClosed || st.isPaidThisMonth) return;
      if (st.daysToPayment <= 3) {
        const dayText = st.daysToPayment === 0 ? 'taksit günü BUGÜN' : `taksit gününe ${st.daysToPayment} gün kaldı`;
        alerts.push({
          urgent: st.daysToPayment <= 1,
          icon: 'landmark',
          text: `<strong>${escapeHTML(loan.name)}</strong> ${dayText} (${st.paidInst + 1}/${st.totalInst}) — <strong class="font-mono-num">${fmtDisplay(st.monthlyInstallment)}</strong>`,
          actionLabel: 'Öde',
          actionJs: `openPayLoanInstallmentModal('${loan.id}')`
        });
      }
    });
  }

  const todayMidnight = new Date();
  todayMidnight.setHours(0, 0, 0, 0);

  (appState.data.transactions || []).forEach((tx) => {
    if (tx.kind !== 'upcoming_expense' || tx.status !== 'pending' || !tx.date) return;
    const [y, m, d] = tx.date.split('-').map(Number);
    const dueDate = new Date(y, m - 1, d);
    dueDate.setHours(0, 0, 0, 0);
    const diffDays = Math.round((dueDate - todayMidnight) / 86400000);
    if (diffDays <= 3) {
      const dayText =
        diffDays < 0
          ? `${Math.abs(diffDays)} gün gecikti`
          : diffDays === 0
          ? 'vadesi BUGÜN'
          : `vadesine ${diffDays} gün kaldı`;
      alerts.push({
        urgent: diffDays <= 0,
        icon: 'calendar-clock',
        text: `<strong>${escapeHTML(tx.title)}</strong> (${dayText}) — <strong class="font-mono-num">${formatMoney(tx.amount, tx.currency)}</strong>`,
        actionLabel: 'Ödendi',
        actionJs: `payExpense('${tx.id}')`
      });
    }
  });

  if (alerts.length === 0) return '';

  return `
    <div class="kf-card p-4 space-y-2.5" style="border-color: var(--accent-amber); background-color: var(--accent-amber-soft);">
      <div class="flex items-center gap-2 text-xs font-bold kf-text-amber">
        <i data-lucide="bell-ring" class="w-4 h-4 shrink-0"></i>
        <span>Yaklaşan Ödeme Hatırlatmaları (${alerts.length})</span>
      </div>
      <div class="space-y-2">
        ${alerts
          .map(
            (a) => `
          <div class="p-2.5 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs" style="background-color: var(--bg-card); border: 1px solid var(--border-color);">
            <div class="flex items-center gap-2 min-w-0">
              <span class="p-1.5 rounded-lg ${a.urgent ? 'kf-badge-danger' : 'kf-badge-amber'} shrink-0">
                <i data-lucide="${a.icon}" class="w-3.5 h-3.5"></i>
              </span>
              <span class="leading-snug">${a.text}</span>
            </div>
            <button onclick="${a.actionJs}" class="px-3 py-1.5 rounded-lg kf-btn-primary text-[11px] font-semibold shrink-0">${a.actionLabel}</button>
          </div>
        `
          )
          .join('')}
      </div>
    </div>
  `;
}

function buildMonthlyInsightsHTML(selMonth, catList, totalCatTRY) {
  const now = new Date();
  const currRealMonthKey = getMonthKey(getTodayISO());
  const isCurrentMonth = selMonth.key === currRealMonthKey;
  const [yStr, mStr] = selMonth.key.split('-').map(Number);
  const prevMonthDate = new Date(yStr, mStr - 2, 1);
  const prevMonthKey = getMonthKey(toISODate(prevMonthDate));

  const dayCutoff = isCurrentMonth ? now.getDate() : 31;
  let currPeriodExp = 0;
  let prevPeriodExp = 0;
  let totalMonthExp = 0;

  (appState.data.transactions || []).forEach((tx) => {
    if (tx.status !== 'realized' || tx.kind !== 'expense') return;
    const txMonth = getMonthKey(tx.date);
    const txDay = Number(String(tx.date || '').split('-')[2] || 1);
    const v = getAmountTRY(tx);

    if (txMonth === selMonth.key) {
      totalMonthExp += v;
      if (txDay <= dayCutoff) currPeriodExp += v;
    } else if (txMonth === prevMonthKey) {
      if (txDay <= dayCutoff) prevPeriodExp += v;
    }
  });

  const chips = [];

  if (prevPeriodExp > 0) {
    const diffPct = Math.round(((currPeriodExp - prevPeriodExp) / prevPeriodExp) * 100);
    const scopeText = isCurrentMonth ? `ayın ilk ${dayCutoff} gününde` : 'bu ayda';
    if (diffPct < 0) {
      chips.push({
        icon: 'trending-down',
        tone: 'emerald',
        text: `Geçen aya göre ${scopeText} <strong>%${Math.abs(diffPct)} daha az</strong> harcadın.`
      });
    } else if (diffPct > 0) {
      chips.push({
        icon: 'trending-up',
        tone: 'amber',
        text: `Geçen aya göre ${scopeText} <strong>%${diffPct} daha fazla</strong> harcıyorsun.`
      });
    } else {
      chips.push({
        icon: 'minus',
        tone: 'accent',
        text: `Geçen ayın aynı dönemine göre harcama hızın birebir aynı.`
      });
    }
  }

  if (selMonth.inc > 0) {
    const net = selMonth.inc - selMonth.exp;
    const savingsRate = Math.round((net / selMonth.inc) * 100);
    if (savingsRate >= 0) {
      chips.push({
        icon: 'piggy-bank',
        tone: savingsRate >= 20 ? 'emerald' : 'accent',
        text: `Tasarruf oranın: <strong>%${savingsRate}</strong> (${fmtDisplay(net)} net kaldı).`
      });
    } else {
      chips.push({
        icon: 'alert-circle',
        tone: 'danger',
        text: `Bu ay gelirinden <strong>${fmtDisplay(Math.abs(net))}</strong> fazla harcama yaptın.`
      });
    }
  }

  if (catList && catList.length > 0 && totalCatTRY > 0) {
    const topCat = catList[0];
    const sharePct = Math.round((topCat.valueTRY / totalCatTRY) * 100);
    chips.push({
      icon: 'pie-chart',
      tone: 'accent',
      text: `En büyük gider kalemi: <strong>${escapeHTML(topCat.name)}</strong> (%${sharePct}).`
    });
  }

  if (isCurrentMonth && totalMonthExp > 0) {
    const daysPassed = Math.max(1, now.getDate());
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const projectedExp = (totalMonthExp / daysPassed) * daysInMonth;
    chips.push({
      icon: 'sparkles',
      tone: 'amber',
      text: `Mevcut hızla ay sonu tahmini gider: <strong>${fmtDisplay(projectedExp)}</strong>.`
    });
  }

  if (chips.length === 0) return '';

  return `
    <div class="kf-card p-4 space-y-3">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span class="p-1.5 rounded-lg kf-badge-accent"><i data-lucide="lightbulb" class="w-4 h-4"></i></span>
          <h3 class="font-semibold text-sm">Akıllı Aylık İçgörüler (${escapeHTML(selMonth.fullLabel)})</h3>
        </div>
        <span class="text-[11px] kf-text-muted hidden sm:inline">Otomatik finansal özet</span>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        ${chips.map((ch) => `
          <div class="p-3 rounded-xl kf-subtle flex items-center gap-2.5 text-xs">
            <span class="p-1.5 rounded-lg kf-badge-${ch.tone} shrink-0">
              <i data-lucide="${ch.icon}" class="w-3.5 h-3.5"></i>
            </span>
            <span class="leading-snug">${ch.text}</span>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function initMonthlyChartDragAndSync() {
  const scroller = document.getElementById('monthly-chart-scroll');
  const slider = document.getElementById('monthly-sleek-slider');
  if (!scroller) return;

  const targetCol = scroller.querySelector(`[data-month-idx="${appState.selectedMonthIndex}"]`);
  if (targetCol) {
    scroller.scrollLeft = targetCol.offsetLeft - scroller.clientWidth / 2 + targetCol.clientWidth / 2;
  }

  let isDown = false;
  let startX = 0;
  let scrollStart = 0;

  scroller.addEventListener('mousedown', (e) => {
    isDown = true;
    scroller.classList.add('grabbing');
    startX = e.pageX - scroller.offsetLeft;
    scrollStart = scroller.scrollLeft;
  });
  const stopDrag = () => {
    isDown = false;
    scroller.classList.remove('grabbing');
  };
  scroller.addEventListener('mouseleave', stopDrag);
  scroller.addEventListener('mouseup', stopDrag);
  scroller.addEventListener('mousemove', (e) => {
    if (!isDown) return;
    e.preventDefault();
    const x = e.pageX - scroller.offsetLeft;
    scroller.scrollLeft = scrollStart - (x - startX) * 1.25;
  });

  scroller.addEventListener(
    'wheel',
    (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        scroller.scrollLeft += e.deltaY;
      }
    },
    { passive: false }
  );

  scroller.addEventListener('scroll', () => {
    if (!slider) return;
    const maxScroll = scroller.scrollWidth - scroller.clientWidth;
    if (maxScroll <= 0) return;
    slider.value = Math.round((scroller.scrollLeft / maxScroll) * 11);
  });
}

function onSleekSliderInput(idx) {
  appState.selectedMonthIndex = idx;
  renderDashboardPreservingScroll();
}

function selectDashboardMonth(idx) {
  appState.selectedMonthIndex = idx;
  renderDashboardPreservingScroll();
}

function renderDashboardPreservingScroll() {
  const scrollY = window.scrollY;
  const scroller = document.getElementById('monthly-chart-scroll');
  const prevChartScrollLeft = scroller ? scroller.scrollLeft : null;

  renderApp();

  requestAnimationFrame(() => {
    window.scrollTo({ top: scrollY, behavior: 'instant' });
    const nextScroller = document.getElementById('monthly-chart-scroll');
    if (nextScroller && prevChartScrollLeft !== null) {
      nextScroller.scrollLeft = prevChartScrollLeft;
    }
  });
}
function toggleNetWorthTimelineModule(checked) {
  appState.data.settings.showNetWorthTimeline = checked;
  persist();
  renderApp();
}

function onMonthBarHover(event, idx) {
  const m = window.__dashMonths12?.[idx];
  if (!m) return;
  showGlassTooltip(
    event,
    `
      <div class="text-xs font-bold mb-1.5">${m.fullLabel}</div>
      <div class="space-y-1 text-[11px] font-mono-num">
        <div class="flex justify-between gap-4"><span class="kf-text-sec">Gelir:</span><strong class="kf-text-emerald">+${fmtDisplay(m.inc)}</strong></div>
        <div class="flex justify-between gap-4"><span class="kf-text-sec">Gider:</span><strong class="kf-text-danger">-${fmtDisplay(m.exp)}</strong></div>
        <div class="flex justify-between gap-4 border-t kf-divider pt-1 mt-1"><span class="kf-text-sec">Net:</span><strong class="${m.net >= 0 ? 'kf-text-emerald' : 'kf-text-danger'}">${m.net >= 0 ? '+' : ''}${fmtDisplay(m.net)}</strong></div>
      </div>
    `
  );
}

function getDonutScopeConfig(scope) {
  if (scope === 'cat') {
    return {
      list: window.__dashCatList,
      total: window.__dashCatTotal,
      svgId: 'cat-donut-svg',
      centerId: 'cat-donut-center',
      isDashboardCat: true,
      isIncome: false
    };
  }
  if (scope === 'inc') {
    return {
      list: window.__dashIncList,
      total: window.__dashIncTotal,
      svgId: 'inc-donut-svg',
      centerId: 'inc-donut-center',
      isDashboardCat: true,
      isIncome: true
    };
  }
  return {
    list: window.__invPieList,
    total: window.__invPieTotal,
    svgId: 'inv-donut-svg',
    centerId: 'inv-donut-center',
    isDashboardCat: false,
    isIncome: false
  };
}

function onDonutHover(event, scope, idx) {
  const cfg = getDonutScopeConfig(scope);
  const item = cfg.list?.[idx];
  if (!item) return;

  const svg = document.getElementById(cfg.svgId);
  if (svg) {
    svg.querySelectorAll('.donut-slice').forEach((el) => {
      const i = Number(el.dataset.donutIdx);
      el.style.opacity = i === idx ? '1' : '0.32';
      el.style.strokeWidth = i === idx ? '20' : '16';
    });
  }

  const center = document.getElementById(cfg.centerId);
  const val = cfg.isDashboardCat ? item.valueTRY : item.val;
  const sharePct = cfg.total > 0 ? ((val / cfg.total) * 100).toFixed(1) : '0';
  if (center) {
    center.innerHTML = `
      <span class="text-[11px] kf-text-muted truncate max-w-[110px]">${escapeHTML(item.name)}</span>
      <span class="text-base font-bold font-mono-num ${cfg.isIncome ? 'kf-text-emerald' : ''} mt-0.5">%${sharePct}</span>
    `;
  }

  const limitInfo =
    scope === 'cat' && item.limitTRY > 0
      ? `<div class="flex justify-between gap-4 border-t kf-divider pt-1 mt-1"><span class="kf-text-sec">Limit:</span><strong class="${item.valueTRY > item.limitTRY ? 'kf-text-danger' : 'kf-text-emerald'}">${fmtDisplay(item.limitTRY)}</strong></div>`
      : '';
  const dotColor = cfg.isDashboardCat ? getCategoryColor(item.name, idx) : CHART_COLORS[idx % CHART_COLORS.length];

  showGlassTooltip(
    event,
    `
      <div class="flex items-center gap-1.5 text-xs font-bold mb-1">
        <span class="w-2.5 h-2.5 rounded-full" style="background:${dotColor}"></span>
        <span>${escapeHTML(item.name)}</span>
      </div>
      <div class="space-y-1 text-[11px] font-mono-num">
        <div class="flex justify-between gap-4"><span class="kf-text-sec">Tutar:</span><strong class="${cfg.isIncome ? 'kf-text-emerald' : ''}">${cfg.isIncome ? '+' : ''}${fmtDisplay(val)}</strong></div>
        <div class="flex justify-between gap-4"><span class="kf-text-sec">Pay:</span><strong class="${cfg.isIncome ? 'kf-text-emerald' : 'kf-text-accent'}">%${sharePct}</strong></div>
        ${limitInfo}
      </div>
    `
  );
}

function onDonutLeave(scope) {
  hideGlassTooltip();
  const cfg = getDonutScopeConfig(scope);
  const svg = document.getElementById(cfg.svgId);
  if (svg) {
    svg.querySelectorAll('.donut-slice').forEach((el) => {
      el.style.opacity = '1';
      el.style.strokeWidth = '16';
    });
  }
  const center = document.getElementById(cfg.centerId);
  const formatted = formatDonutCenter(cfg.total || 0);
  if (center) {
    center.innerHTML = `
      <span class="text-[11px] kf-text-muted uppercase tracking-wide">Toplam</span>
      <span class="${formatted.sizeClass} font-bold font-mono-num ${cfg.isIncome ? 'kf-text-emerald' : ''} mt-0.5 leading-tight">${formatted.text}</span>
    `;
  }
}

function buildDonutArcPath(cx, cy, r, startFrac, endFrac) {
  const span = Math.max(0, Math.min(1, endFrac - startFrac));
  if (span >= 0.9999) {
    return `M ${cx + r} ${cy} A ${r} ${r} 0 1 1 ${cx - r} ${cy} A ${r} ${r} 0 1 1 ${cx + r} ${cy}`;
  }
  const startRad = startFrac * 2 * Math.PI;
  const endRad = endFrac * 2 * Math.PI;
  const x1 = (cx + r * Math.cos(startRad)).toFixed(3);
  const y1 = (cy + r * Math.sin(startRad)).toFixed(3);
  const x2 = (cx + r * Math.cos(endRad)).toFixed(3);
  const y2 = (cy + r * Math.sin(endRad)).toFixed(3);
  const largeArc = span > 0.5 ? 1 : 0;
  return `M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2}`;
}



// =============================================================================
// BANKA HESAPLARI SÜRÜKLE-BIRAK (DRAG & DROP) SIRALAMA
// =============================================================================
function onBankDragStart(e, bankId) {
  window.__draggedBankId = bankId;
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', bankId);
  }
  if (e.currentTarget) e.currentTarget.style.opacity = '0.45';
}

function onBankDragOver(e) {
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
  if (e.currentTarget) {
    e.currentTarget.style.outline = '2px dashed var(--accent-primary)';
    e.currentTarget.style.outlineOffset = '2px';
  }
}

function onBankDragLeave(e) {
  if (e.currentTarget) {
    e.currentTarget.style.outline = '';
    e.currentTarget.style.outlineOffset = '';
  }
}

function onBankDrop(e, targetBankId) {
  e.preventDefault();
  if (e.currentTarget) {
    e.currentTarget.style.outline = '';
    e.currentTarget.style.outlineOffset = '';
  }
  const draggedId = window.__draggedBankId || (e.dataTransfer ? e.dataTransfer.getData('text/plain') : null);
  window.__draggedBankId = null;
  if (!draggedId || draggedId === targetBankId) return;

  const list = appState.data.bankAccounts || [];
  const fromIdx = list.findIndex((b) => b.id === draggedId);
  const toIdx = list.findIndex((b) => b.id === targetBankId);
  if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;

  const [moved] = list.splice(fromIdx, 1);
  list.splice(toIdx, 0, moved);
  persist();
  renderApp();
}

function onBankDragEnd(e) {
  window.__draggedBankId = null;
  if (e.currentTarget) {
    e.currentTarget.style.opacity = '';
    e.currentTarget.style.outline = '';
    e.currentTarget.style.outlineOffset = '';
  }
}


function toggleHideEmptyBanks(checked) {
  appState.data.settings.hideEmptyBanks = Boolean(checked);
  persist();
  renderApp();
}

function sortBankAccountsByBalance() {
  const list = appState.data.bankAccounts || [];
  if (list.length < 2) return;
  list.sort((a, b) => {
    const valA = (Number(a.balance) || 0) * getCurrencyRate(a.currency || 'TRY');
    const valB = (Number(b.balance) || 0) * getCurrencyRate(b.currency || 'TRY');
    return valB - valA;
  });
  persist();
  renderApp();
  showToast('Banka hesapları bakiyeye göre sıralandı.');
}

function moveBankAccount(bankId, delta) {
  const list = appState.data.bankAccounts || [];
  const idx = list.findIndex((b) => b.id === bankId);
  const targetIdx = idx + delta;
  if (idx === -1 || targetIdx < 0 || targetIdx >= list.length) return;
  const [moved] = list.splice(idx, 1);
  list.splice(targetIdx, 0, moved);
  persist();
  renderApp();
}

function openCategoryInDailyFlow(catIdx, kind = 'expense') {
  const isIncome = kind === 'income';
  const item = (isIncome ? window.__dashIncList : window.__dashCatList)?.[catIdx];
  if (!item) return;
  const monthKey = window.__dashSelMonthKey || getMonthKey(getTodayISO());
  const [y, m] = monthKey.split('-').map(Number);

  hideGlassTooltip();
  appState.activeTab = 'flow';
  appState.flowGranularity = 'month';
  appState.flowCursor = new Date(y, m - 1, 15);
  appState.flowSelectedDay = null;
  appState.flowTypeFilter = isIncome
    ? 'income'
    : appState.data.settings.includeCardExpensesInAnalytics !== false
    ? 'all'
    : 'expense';
  appState.flowActiveTag = null;
  appState.flowSearch = item.name;
  renderApp();
}

function toggleIncludeCardExpenses(checked) {
  appState.data.settings.includeCardExpensesInAnalytics = Boolean(checked);
  persist();
  renderApp();
}
