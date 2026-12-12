// =============================================================================
// DiJüzdan v1.4 — Durum (Dashboard) Ekranı Modülü (dashboard.js)
// 12 aylık gelir/gider grafiği, kategori dağılımı, yaklaşan ödeme uyarıları,
// aylık içgörüler, banka hesapları ve "Alırsam Ne Olur?" simülatörü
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

function renderDashboard(container, metrics) {
  const { transactions, bankAccounts, categoryLimits, settings } = appState.data;
  const months12 = get12MonthsWindow();
  const selMonth = months12[appState.selectedMonthIndex] || months12[9];
  const maxBarVal = Math.max(1000, ...months12.flatMap((m) => [m.inc, m.exp]));

  // Seçili ayın kategori harcamaları (transferler hariç)
  const catMap = {};
  transactions.forEach((tx) => {
    if (tx.status === 'realized' && tx.kind === 'expense' && getMonthKey(tx.date) === selMonth.key) {
      catMap[tx.category] = (catMap[tx.category] || 0) + getAmountTRY(tx);
    }
  });
  const catList = Object.entries(catMap)
    .map(([name, valueTRY]) => ({ name, valueTRY, limitTRY: categoryLimits[name] || 0 }))
    .sort((a, b) => b.valueTRY - a.valueTRY);
  const totalCatTRY = catList.reduce((s, c) => s + c.valueTRY, 0);
  const catCenter = formatDonutCenter(totalCatTRY);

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

  // Opsiyonel Banka Hesapları Modülü (+ Transfer Butonu)
  const bankSectionHTML = settings.showBankAccounts
    ? `
      <div class="kf-card p-5">
        <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div class="flex items-center gap-2.5">
            <span class="p-2 rounded-xl kf-badge-accent"><i data-lucide="landmark" class="w-4 h-4"></i></span>
            <div>
              <h3 class="font-semibold text-sm sm:text-base">Banka Hesaplarım</h3>
              <p class="text-xs kf-text-muted">Toplam: <strong class="font-mono-num">${fmtDisplay(metrics.banksTotalTRY)}</strong></p>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2.5">
            <label class="flex items-center gap-1.5 text-xs kf-text-sec cursor-pointer select-none">
              <input type="checkbox" ${settings.syncCashWithBanks ? 'checked' : ''} onchange="toggleSyncCashWithBanks(this.checked)" class="w-3.5 h-3.5 rounded" />
              <span>Kasayla eşitle</span>
            </label>
            ${bankAccounts.length >= 2 ? `
              <button onclick="openQuickAddModal(null, 'transfer')" class="px-3 py-1.5 rounded-xl kf-btn-ghost text-xs font-semibold flex items-center gap-1.5">
                <i data-lucide="arrow-left-right" class="w-3.5 h-3.5"></i> Transfer
              </button>
            ` : ''}
            <button onclick="openBankAccountModal()" class="px-3 py-1.5 rounded-xl kf-btn-primary text-xs font-medium flex items-center gap-1">
              <i data-lucide="plus" class="w-3.5 h-3.5"></i> Hesap Ekle
            </button>
          </div>
        </div>

        ${bankAccounts.length === 0 ? '<p class="text-xs kf-text-muted py-3 text-center">Henüz banka hesabı eklenmedi.</p>' : `
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            ${bankAccounts.map((b) => `
              <div class="p-3.5 rounded-xl kf-subtle flex flex-col justify-between gap-2.5">
                <div class="flex items-start justify-between gap-2">
                  <div class="flex items-center gap-2.5 min-w-0">
                    <span class="w-2.5 h-8 rounded-full shrink-0" style="background-color: ${b.color || '#0f766e'}"></span>
                    <div class="min-w-0">
                      <div class="font-semibold text-sm leading-tight truncate">${escapeHTML(b.name)}</div>
                      <div class="text-[11px] kf-text-muted truncate">${escapeHTML(b.type || 'Vadesiz')}</div>
                    </div>
                  </div>
                  <div class="flex items-center gap-1 shrink-0">
                    <button onclick="openBankAccountModal('${b.id}')" class="p-1.5 rounded-lg kf-text-sec hover:opacity-80" title="Düzenle"><i data-lucide="pencil" class="w-3.5 h-3.5"></i></button>
                    <button onclick="deleteBankAccount('${b.id}')" class="p-1.5 rounded-lg kf-text-danger hover:opacity-80" title="Sil"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
                  </div>
                </div>
                <div class="flex items-end justify-between">
                  <span class="text-base font-bold font-mono-num">${formatMoney(b.balance, b.currency)}</span>
                  <span class="text-[10px] px-2 py-0.5 rounded-md kf-badge-accent font-semibold">${escapeHTML(b.currency)}</span>
                </div>
              </div>
            `).join('')}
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
          class="month-bar-col shrink-0 w-[86px] px-2.5 pt-3 pb-2 rounded-xl flex flex-col items-center cursor-pointer"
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

  // Akıcı İnteraktif SVG Donut Grafiği
  let cumPct = 0;
  const donutSlicesHTML = catList
    .map((c, idx) => {
      const share = totalCatTRY > 0 ? c.valueTRY / totalCatTRY : 0;
      const dash = share * 251.2;
      const off = -cumPct * 251.2;
      cumPct += share;
      const sliceColor = getCategoryColor(c.name, idx);
      return `
        <circle
          class="donut-slice"
          data-donut-idx="${idx}"
          cx="60" cy="60" r="40"
          fill="transparent"
          stroke="${sliceColor}"
          stroke-width="16"
          stroke-dasharray="${dash} 251.2"
          stroke-dashoffset="${off}"
          onmouseenter="onDonutHover(event, 'cat', ${idx})"
          onmousemove="moveGlassTooltip(event)"
          onmouseleave="onDonutLeave('cat')"
        />
      `;
    })
    .join('');

  window.__dashMonths12 = months12;
  window.__dashCatList = catList;
  window.__dashCatTotal = totalCatTRY;

  const ratioPct = selMonth.inc > 0 ? Math.round((selMonth.exp / selMonth.inc) * 100) : 0;
  const totalAssetSub =
    metrics.kumbaraTotalTRY > 0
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
            <span class="text-xs font-medium kf-text-sec">Toplam Varlık</span>
            <span class="p-2 rounded-xl kf-badge-accent"><i data-lucide="trending-up" class="w-4 h-4"></i></span>
          </div>
          <div class="text-2xl font-bold font-mono-num mt-2 kf-text-accent">${fmtDisplay(metrics.toplamVarlikTRY)}</div>
          <div class="text-xs kf-text-muted mt-1.5 truncate">${totalAssetSub}</div>
        </div>
      </div>

      ${bankSectionHTML}
      ${savingsSectionHTML}

      <!-- AYLIK GELİR / GİDER DENGESİ + KATEGORİ DAĞILIMI -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div class="lg:col-span-7 kf-card p-5 flex flex-col justify-between">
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

        <!-- KATEGORİ DAĞILIMI -->
        <div class="lg:col-span-5 kf-card p-5 flex flex-col">
          <h3 class="font-semibold text-base mb-0.5">Kategori Dağılımı</h3>
          <p class="text-xs kf-text-muted mb-4">${selMonth.fullLabel} • Dilimlerin veya satırların üzerine gel</p>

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
                    onmouseenter="onDonutHover(event, 'cat', ${idx})"
                    onmousemove="moveGlassTooltip(event)"
                    onmouseleave="onDonutLeave('cat')"
                    class="donut-legend-row p-1.5 rounded-lg space-y-1 cursor-pointer"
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
    </div>
  `;

  initMonthlyChartDragAndSync();
  updateSimulator();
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
  renderApp();
}

function selectDashboardMonth(idx) {
  appState.selectedMonthIndex = idx;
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

function onDonutHover(event, scope, idx) {
  const isCat = scope === 'cat';
  const list = isCat ? window.__dashCatList : window.__invPieList;
  const total = isCat ? window.__dashCatTotal : window.__invPieTotal;
  const item = list?.[idx];
  if (!item) return;

  const svg = document.getElementById(isCat ? 'cat-donut-svg' : 'inv-donut-svg');
  if (svg) {
    svg.querySelectorAll('.donut-slice').forEach((el) => {
      const i = Number(el.dataset.donutIdx);
      el.style.opacity = i === idx ? '1' : '0.32';
      el.style.strokeWidth = i === idx ? '20' : '16';
    });
  }

  const center = document.getElementById(isCat ? 'cat-donut-center' : 'inv-donut-center');
  const val = isCat ? item.valueTRY : item.val;
  const sharePct = total > 0 ? ((val / total) * 100).toFixed(1) : '0';
  if (center) {
    center.innerHTML = `
      <span class="text-[11px] kf-text-muted truncate max-w-[110px]">${escapeHTML(item.name)}</span>
      <span class="text-base font-bold font-mono-num mt-0.5">%${sharePct}</span>
    `;
  }

  const limitInfo =
    isCat && item.limitTRY > 0
      ? `<div class="flex justify-between gap-4 border-t kf-divider pt-1 mt-1"><span class="kf-text-sec">Limit:</span><strong class="${item.valueTRY > item.limitTRY ? 'kf-text-danger' : 'kf-text-emerald'}">${fmtDisplay(item.limitTRY)}</strong></div>`
      : '';
  const dotColor = isCat ? getCategoryColor(item.name, idx) : CHART_COLORS[idx % CHART_COLORS.length];

  showGlassTooltip(
    event,
    `
      <div class="flex items-center gap-1.5 text-xs font-bold mb-1">
        <span class="w-2.5 h-2.5 rounded-full" style="background:${dotColor}"></span>
        <span>${escapeHTML(item.name)}</span>
      </div>
      <div class="space-y-1 text-[11px] font-mono-num">
        <div class="flex justify-between gap-4"><span class="kf-text-sec">Tutar:</span><strong>${fmtDisplay(val)}</strong></div>
        <div class="flex justify-between gap-4"><span class="kf-text-sec">Pay:</span><strong class="kf-text-accent">%${sharePct}</strong></div>
        ${limitInfo}
      </div>
    `
  );
}

function onDonutLeave(scope) {
  hideGlassTooltip();
  const isCat = scope === 'cat';
  const svg = document.getElementById(isCat ? 'cat-donut-svg' : 'inv-donut-svg');
  if (svg) {
    svg.querySelectorAll('.donut-slice').forEach((el) => {
      el.style.opacity = '1';
      el.style.strokeWidth = '16';
    });
  }
  const center = document.getElementById(isCat ? 'cat-donut-center' : 'inv-donut-center');
  const total = isCat ? window.__dashCatTotal : window.__invPieTotal;
  const formatted = formatDonutCenter(total || 0);
  if (center) {
    center.innerHTML = `
      <span class="text-[11px] kf-text-muted uppercase tracking-wide">Toplam</span>
      <span class="${formatted.sizeClass} font-bold font-mono-num mt-0.5 leading-tight">${formatted.text}</span>
    `;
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
  pushUndoSnapshot();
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
      if (st.periodDueTotal <= 0) return;
      const daysToDue = getDaysUntilDayOfMonth(card.dueDay);
      if (daysToDue <= 3) {
        const dayText = daysToDue === 0 ? 'son ödeme günü BUGÜN' : `son ödeme tarihine ${daysToDue} gün kaldı`;
        alerts.push({
          urgent: daysToDue <= 1,
          icon: 'credit-card',
          text: `<strong>${escapeHTML(card.name)}</strong> ${dayText} — <strong class="font-mono-num">${fmtDisplay(st.periodDueTotal)}</strong>`,
          actionLabel: 'Öde',
          actionJs: `openPayCardModal('${card.id}')`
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