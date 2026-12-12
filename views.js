// =============================================================================
// DiJüzdan v1.1 — Ekran Görünümleri ve Hızlı Ekle Modülü (views.js)
// Durum (Dashboard), Günlük Akış, Gelecek, Gidecek, Yatırım, Ayarlar
// ve Hesaplar Arası Transfer (Virman) Destekli Hızlı Ekle Modalı
// =============================================================================

// =============================================================================
// 1. SEKME 1: DURUM (DASHBOARD)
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

  // Yaklaşan Ödeme & Kredi Kartı Son Ödeme Uyarı Şeridi (3 gün veya daha az)
  const upcomingAlertsHTML = buildUpcomingAlertsHTML();

  // Akıllı Aylık İçgörü Kartı (Seçili aya göre otomatik özetler — v1.3)
  const monthlyInsightsHTML = buildMonthlyInsightsHTML(selMonth, catList, totalCatTRY);

  // Birikim Hedefleri (Kumbara) Bölümü
  const savingsSectionHTML = buildSavingsGoalsHTML(metrics);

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

// =============================================================================
// 1.1 YAKLAŞAN ÖDEME & KREDİ KARTI SON ÖDEME UYARI ŞERİDİ (3 GÜN VE ALTI)
// =============================================================================
function buildUpcomingAlertsHTML() {
  const alerts = [];

  // Kredi kartı son ödeme tarihine 3 gün veya daha az kalanlar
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

  // Vadesi 3 gün veya daha az kalan (ya da gecikmiş) planlı ödemeler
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

  // 1. Geçen Ayla Karşılaştırma (aynı gün aralığına göre adil kıyas)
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

  // 2. Tasarruf Oranı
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

  // 3. En Çok Harcanan Kategori
  if (catList && catList.length > 0 && totalCatTRY > 0) {
    const topCat = catList[0];
    const sharePct = Math.round((topCat.valueTRY / totalCatTRY) * 100);
    chips.push({
      icon: 'pie-chart',
      tone: 'accent',
      text: `En büyük gider kalemi: <strong>${escapeHTML(topCat.name)}</strong> (%${sharePct}).`
    });
  }

  // 4. Sadece aktif ayda Ay Sonu Tahmini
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

// =============================================================================
// 1.2 BİRİKİM HEDEFLERİ (KUMBARA MODÜLÜ — v1.2)
// =============================================================================
function buildSavingsGoalsHTML(metrics) {
  if (!appState.data.settings.showSavingsGoals) return '';
  const goals = appState.data.savingsGoals || [];

  return `
    <div class="kf-card p-5">
      <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div class="flex items-center gap-2.5">
          <span class="p-2 rounded-xl kf-badge-emerald"><i data-lucide="piggy-bank" class="w-4 h-4"></i></span>
          <div>
            <h3 class="font-semibold text-sm sm:text-base">Birikim Hedefleri (Kumbara)</h3>
            <p class="text-xs kf-text-muted">Toplam Birikim: <strong class="font-mono-num kf-text-emerald">${fmtDisplay(metrics.kumbaraTotalTRY)}</strong></p>
          </div>
        </div>
        <button onclick="openSavingsGoalModal()" class="px-3 py-1.5 rounded-xl kf-btn-primary text-xs font-medium flex items-center gap-1">
          <i data-lucide="plus" class="w-3.5 h-3.5"></i> Yeni Hedef
        </button>
      </div>

      ${goals.length === 0 ? `
        <div class="p-5 rounded-xl kf-subtle text-center text-xs kf-text-muted">
          Henüz birikim hedefin yok. "Yeni Telefon", "Yaz Tatili" veya "Acil Durum Fonu" gibi hedefler ekleyip birikimini takip edebilirsin.
        </div>
      ` : `
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          ${goals.map((g) => {
            const target = Math.max(1, Number(g.targetAmount) || 1);
            const curr = Math.max(0, Number(g.currentAmount) || 0);
            const pct = Math.min(100, Math.round((curr / target) * 100));
            const remaining = Math.max(0, target - curr);
            const done = curr >= target;
            const barColor = done ? 'var(--accent-emerald)' : g.color || 'var(--accent-primary)';

            return `
              <div class="p-4 rounded-xl kf-subtle flex flex-col justify-between gap-3">
                <div>
                  <div class="flex items-start justify-between gap-2">
                    <div class="flex items-center gap-2 min-w-0">
                      <span class="w-2.5 h-7 rounded-full shrink-0" style="background-color: ${barColor}"></span>
                      <div class="min-w-0">
                        <div class="font-semibold text-sm truncate">${escapeHTML(g.name)}</div>
                        <div class="text-[11px] kf-text-muted">
                          ${done ? '<span class="kf-text-emerald font-semibold">Hedef Tamamlandı!</span>' : g.deadline ? `Hedef: ${formatDateTR(g.deadline)}` : `Kalan: ${fmtDisplay(remaining)}`}
                        </div>
                      </div>
                    </div>
                    <div class="flex items-center gap-1 shrink-0">
                      <button onclick="openSavingsGoalModal('${g.id}')" class="p-1.5 rounded-lg kf-text-sec hover:opacity-80" title="Düzenle"><i data-lucide="pencil" class="w-3.5 h-3.5"></i></button>
                      <button onclick="deleteSavingsGoal('${g.id}')" class="p-1.5 rounded-lg kf-text-danger hover:opacity-80" title="Sil"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
                    </div>
                  </div>

                  <div class="mt-3 space-y-1.5">
                    <div class="flex items-baseline justify-between text-xs font-mono-num">
                      <strong class="${done ? 'kf-text-emerald' : ''}">${fmtDisplay(curr)}</strong>
                      <span class="kf-text-muted">/ ${fmtDisplay(target)}</span>
                    </div>
                    <div class="w-full h-2 rounded-full overflow-hidden" style="background-color: var(--bg-card); border: 1px solid var(--border-color);">
                      <div class="h-full rounded-full transition-all" style="width: ${pct}%; background-color: ${barColor};"></div>
                    </div>
                    <div class="flex justify-between text-[11px] kf-text-muted">
                      <span>%${pct} tamamlandı</span>
                      ${!done ? `<span>Kalan: ${fmtDisplay(remaining)}</span>` : '<span>🎉 Tebrikler</span>'}
                    </div>
                  </div>
                </div>

                <div class="flex items-center gap-2 pt-1">
                  <button onclick="openGoalTransferModal('${g.id}', 'add')" class="flex-1 py-1.5 px-2.5 rounded-lg kf-btn-primary text-xs font-semibold">+ Para Aktar</button>
                  ${curr > 0 ? `<button onclick="openGoalTransferModal('${g.id}', 'withdraw')" class="py-1.5 px-2.5 rounded-lg kf-btn-ghost text-xs font-semibold">Çek</button>` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    </div>
  `;
}

function toggleSavingsGoalsModule(checked) {
  appState.data.settings.showSavingsGoals = checked;
  persist();
  renderApp();
}

function openSavingsGoalModal(editId = null) {
  const goal = editId ? (appState.data.savingsGoals || []).find((g) => g.id === editId) : null;
  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div class="w-full max-w-md kf-card p-6 shadow-2xl">
        <div class="flex items-center justify-between mb-4">
          <h3 class="font-bold text-lg">${goal ? 'Birikim Hedefini Düzenle' : 'Yeni Birikim Hedefi (Kumbara)'}</h3>
          <button onclick="closeModal()" class="p-1.5 rounded-lg kf-text-muted">✕</button>
        </div>
        <form onsubmit="saveSavingsGoal(event, '${editId || ''}')" class="space-y-3.5">
          <div>
            <label class="block text-xs kf-text-sec mb-1">Hedef Adı</label>
            <input id="sg-name" type="text" required value="${goal ? escapeHTML(goal.name) : ''}" placeholder="Örn: Yeni Telefon, Yaz Tatili, Acil Fon" class="w-full px-3.5 py-2 text-sm kf-input" />
          </div>
          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="block text-xs kf-text-sec mb-1">Hedef Tutar (₺)</label>
              <input id="sg-target" type="text" required value="${goal ? goal.targetAmount : ''}" placeholder="45000" class="w-full px-3 py-2 text-sm font-mono-num kf-input" />
            </div>
            <div>
              <label class="block text-xs kf-text-sec mb-1">Mevcut Birikim (₺)</label>
              <input id="sg-current" type="text" value="${goal ? goal.currentAmount : '0'}" placeholder="0" class="w-full px-3 py-2 text-sm font-mono-num kf-input" />
            </div>
          </div>
          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="block text-xs kf-text-sec mb-1">Hedef Tarih (İsteğe bağlı)</label>
              <input id="sg-deadline" type="date" value="${goal?.deadline || ''}" class="w-full px-3 py-2 text-sm kf-input" />
            </div>
            <div>
              <label class="block text-xs kf-text-sec mb-1">Renk</label>
              <input id="sg-color" type="color" value="${goal?.color || '#0f766e'}" class="w-full h-10 p-1 rounded-xl kf-input cursor-pointer" />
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

function saveSavingsGoal(e, editId) {
  e.preventDefault();
  const name = document.getElementById('sg-name').value.trim();
  const targetAmount = evaluateMathExpression(document.getElementById('sg-target').value);
  const currentAmount = Math.max(0, evaluateMathExpression(document.getElementById('sg-current').value) ?? 0);
  const deadline = document.getElementById('sg-deadline').value || '';
  const color = document.getElementById('sg-color').value || '#0f766e';

  if (!name || !targetAmount || targetAmount <= 0) {
    showToast('Lütfen geçerli bir hedef adı ve tutarı gir.', 'warning');
    return;
  }

  if (!Array.isArray(appState.data.savingsGoals)) appState.data.savingsGoals = [];

  if (editId) {
    const g = appState.data.savingsGoals.find((x) => x.id === editId);
    if (g) Object.assign(g, { name, targetAmount, currentAmount, deadline, color });
    showToast('Birikim hedefi güncellendi.');
  } else {
    appState.data.savingsGoals.push({ id: uid(), name, targetAmount, currentAmount, deadline, color });
    showToast('Yeni birikim hedefi eklendi!');
  }

  persist();
  closeModal();
  renderApp();
}

function deleteSavingsGoal(id) {
  pushUndoSnapshot();
  appState.data.savingsGoals = (appState.data.savingsGoals || []).filter((g) => g.id !== id);
  persist();
  renderApp();
  showToast('Birikim hedefi silindi.', 'info', { allowUndo: true });
}

function openGoalTransferModal(goalId, direction = 'add') {
  const goal = (appState.data.savingsGoals || []).find((g) => g.id === goalId);
  if (!goal) return;
  const isAdd = direction === 'add';
  const banks = appState.data.bankAccounts || [];
  const remaining = Math.max(0, (Number(goal.targetAmount) || 0) - (Number(goal.currentAmount) || 0));
  const root = document.getElementById('modal-root');

  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div class="w-full max-w-md kf-card p-6 shadow-2xl">
        <div class="flex items-center justify-between mb-3">
          <h3 class="font-bold text-lg">${escapeHTML(goal.name)} — ${isAdd ? 'Para Aktar' : 'Kumbaradan Çek'}</h3>
          <button onclick="closeModal()" class="p-1.5 kf-text-muted">✕</button>
        </div>
        <div class="p-3 rounded-xl kf-subtle text-xs flex items-center justify-between mb-4">
          <span class="kf-text-muted">Mevcut Birikim: <strong class="font-mono-num">${fmtDisplay(goal.currentAmount)}</strong></span>
          <span class="kf-text-muted">${isAdd ? `Hedefe kalan: ${fmtDisplay(remaining)}` : `Çekilebilir: ${fmtDisplay(goal.currentAmount)}`}</span>
        </div>

        <form onsubmit="submitGoalTransfer(event, '${goal.id}', '${direction}')" class="space-y-3.5">
          <div>
            <label class="block text-xs kf-text-sec mb-1">Tutar (₺) — Hesap Makinesi Destekli</label>
            <input id="gt-amount" type="text" required placeholder="${isAdd && remaining > 0 ? remaining.toFixed(0) : '500'}" class="w-full px-3.5 py-2.5 text-base font-mono-num font-bold kf-input" />
          </div>

          <label class="flex items-start gap-2.5 p-3 rounded-xl kf-subtle cursor-pointer select-none">
            <input id="gt-sync-cash" type="checkbox" checked onchange="document.getElementById('gt-bank-wrap')?.classList.toggle('hidden', !this.checked)" class="mt-0.5 w-4 h-4 rounded shrink-0" />
            <div class="text-xs">
              <div class="font-semibold">${isAdd ? 'Kasadan / Banka Hesabından Düş' : 'Kasaya / Banka Hesabına Geri Ekle'}</div>
              <div class="kf-text-muted mt-0.5">Günlük Akış'a kumbara kaydı düşer ve seçtiğin hesabın bakiyesini günceller (Toplam Varlığın değişmez).</div>
            </div>
          </label>

          ${appState.data.settings.showBankAccounts && banks.length > 0 ? `
            <div id="gt-bank-wrap">
              <label class="block text-xs kf-text-sec mb-1">${isAdd ? 'Çıkış Yapılacak Hesap' : 'Aktarılacak Hesap'}</label>
              <select id="gt-bank" class="w-full px-3 py-2 text-sm kf-input">
                <option value="">Hesap Seçme (Genel Kasa)</option>
                ${banks.map((b) => `<option value="${b.id}">${escapeHTML(b.name)} (${formatMoney(b.balance, b.currency)})</option>`).join('')}
              </select>
            </div>
          ` : ''}

          <div class="pt-2 flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl text-xs font-semibold kf-btn-ghost">İptal</button>
            <button type="submit" class="px-5 py-2 rounded-xl text-xs font-semibold kf-btn-primary">${isAdd ? 'Kumbaraya Aktar' : 'Kumbaradan Çek'}</button>
          </div>
        </form>
      </div>
    </div>
  `;
  setTimeout(() => document.getElementById('gt-amount')?.focus(), 30);
}

function submitGoalTransfer(e, goalId, direction) {
  e.preventDefault();
  const goal = (appState.data.savingsGoals || []).find((g) => g.id === goalId);
  const amount = evaluateMathExpression(document.getElementById('gt-amount').value);
  if (!goal || !amount || amount <= 0) {
    showToast('Lütfen geçerli bir tutar gir.', 'warning');
    return;
  }

  const isAdd = direction === 'add';
  const curr = Number(goal.currentAmount) || 0;
  const effectiveAmount = isAdd ? amount : Math.min(amount, curr);
  if (effectiveAmount <= 0) {
    showToast('Kumbarada çekilecek bakiye bulunmuyor.', 'warning');
    return;
  }

  const syncCash = document.getElementById('gt-sync-cash')?.checked;
  const bankId = document.getElementById('gt-bank')?.value || null;

  pushUndoSnapshot();

  goal.currentAmount = Math.round((curr + (isAdd ? effectiveAmount : -effectiveAmount)) * 100) / 100;

  if (syncCash) {
    const tx = {
      id: uid(),
      kind: isAdd ? 'expense' : 'income',
      status: 'realized',
      title: isAdd ? `${goal.name} (Kumbara Aktarımı)` : `${goal.name} (Kumbaradan Çekim)`,
      amount: effectiveAmount,
      currency: 'TRY',
      rateToTRY: 1,
      date: getTodayISO(),
      category: isAdd ? 'Diğer' : 'Diğer Gelir',
      bankAccountId: bankId,
      goalId: goal.id,
      goalDelta: isAdd ? effectiveAmount : -effectiveAmount,
      tags: ['kumbara'],
      note: isAdd ? 'Birikim hedefine aktarıldı' : 'Birikim hedefinden çekildi'
    };
    appState.data.transactions.unshift(tx);
    applyTxToBankBalance(tx, 1);
  }

  persist();
  closeModal();
  renderApp();
  showToast(
    isAdd
      ? `${fmtDisplay(effectiveAmount)} "${goal.name}" kumbarasına aktarıldı!`
      : `${fmtDisplay(effectiveAmount)} "${goal.name}" kumbarasından çekildi.`,
    'success',
    { allowUndo: true }
  );
}

// =============================================================================
// 2. SEKME 2: GÜNLÜK AKIŞ & HARCAMA ISI HARİTASI TAKVİMİ
// =============================================================================
function renderDailyFlow(container, metrics) {
  const realized = appState.data.transactions.filter((t) => t.status === 'realized');
  const allTags = Array.from(new Set(realized.flatMap((t) => t.tags || []))).slice(0, 12);

  const calYear = appState.flowCursor.getFullYear();
  const calMonth = appState.flowCursor.getMonth();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const firstWeekday = (new Date(calYear, calMonth, 1).getDay() + 6) % 7;

  const dailyExpenseMap = {};
  realized.forEach((t) => {
    if (t.kind === 'expense') dailyExpenseMap[t.date] = (dailyExpenseMap[t.date] || 0) + getAmountTRY(t);
  });

  const cISO = toISODate(appState.flowCursor);
  const ws = getStartOfWeek(appState.flowCursor);
  const we = new Date(ws);
  we.setDate(we.getDate() + 6);
  const wStartISO = toISODate(ws);
  const wEndISO = toISODate(we);
  const monthKey = getMonthKey(cISO);

  const filtered = realized
    .filter((tx) => {
      if (appState.flowSelectedDay) {
        if (tx.date !== appState.flowSelectedDay) return false;
      } else if (appState.flowGranularity === 'day') {
        if (tx.date !== cISO) return false;
      } else if (appState.flowGranularity === 'week') {
        if (tx.date < wStartISO || tx.date > wEndISO) return false;
      } else {
        if (getMonthKey(tx.date) !== monthKey) return false;
      }

      if (appState.flowTypeFilter !== 'all' && tx.kind !== appState.flowTypeFilter) return false;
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
  filtered.forEach((t) => {
    if (t.kind === 'transfer') return;
    const v = getAmountTRY(t);
    if (t.kind === 'income') pInc += v;
    else if (t.kind === 'expense') pExp += v;
  });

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
          <span class="font-semibold text-sm min-w-[165px] text-center">${periodTitle}</span>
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
          <input type="text" value="${escapeHTML(appState.flowSearch)}" oninput="setFlowSearch(this.value)" placeholder="Açıklama, tutar, kategori veya #etiket ara..." class="flex-1 px-4 py-2 text-sm kf-input" />
          <div class="flex flex-wrap items-center gap-1.5">
            ${[['all', 'Tümü'], ['income', 'Gelir'], ['expense', 'Gider'], ['transfer', 'Transfer']].map(([id, lbl]) => `
              <button onclick="setFlowTypeFilter('${id}')" class="px-3 py-2 rounded-xl text-xs font-medium border kf-divider" style="${appState.flowTypeFilter === id ? 'background: var(--accent-primary); color: #fff; border-color: var(--accent-primary);' : 'color: var(--text-secondary);'}">${lbl}</button>
            `).join('')}
          </div>
        </div>
        ${allTags.length ? `
          <div class="flex flex-wrap items-center gap-1.5">
            ${allTags.map((tg) => `
              <button onclick="toggleFlowTag('${escapeHTML(tg)}')" class="px-2.5 py-1 rounded-lg text-xs font-medium" style="${appState.flowActiveTag === tg ? 'background: var(--accent-primary); color: #fff;' : 'background: var(--bg-subtle); color: var(--text-secondary);'}">#${escapeHTML(tg)}</button>
            `).join('')}
            ${appState.flowActiveTag || appState.flowSelectedDay || appState.flowSearch ? `<button onclick="clearFlowFilters()" class="text-xs kf-text-danger hover:underline ml-2">Filtreleri Temizle</button>` : ''}
          </div>
        ` : ''}
        <div class="pt-2 border-t kf-divider flex flex-wrap gap-4 text-xs">
          <span>Gelir: <strong class="kf-text-emerald font-mono-num">+${fmtDisplay(pInc)}</strong></span>
          <span>Gider: <strong class="kf-text-danger font-mono-num">-${fmtDisplay(pExp)}</strong></span>
          <span>Net: <strong class="font-mono-num ${pInc - pExp >= 0 ? 'kf-text-accent' : 'kf-text-danger'}">${fmtDisplay(pInc - pExp)}</strong></span>
          <span class="ml-auto kf-text-muted">${filtered.length} kayıt</span>
        </div>
      </div>

      <div class="kf-card overflow-hidden">
        ${filtered.length === 0 ? '<div class="p-10 text-center text-sm kf-text-muted">Seçili aralıkta işlem bulunamadı.</div>' : `
          <div class="divide-y kf-divider">
            ${filtered.map((tx) => {
              const isInc = tx.kind === 'income';
              const isTr = tx.kind === 'transfer';
              const fromBankName = tx.bankAccountId ? appState.data.bankAccounts.find((b) => b.id === tx.bankAccountId)?.name : '';
              const toBankName = tx.toBankAccountId ? appState.data.bankAccounts.find((b) => b.id === tx.toBankAccountId)?.name : '';
              const amountColor = isTr ? 'kf-text-accent' : isInc ? 'kf-text-emerald' : 'kf-text-danger';
              const amountPrefix = isTr ? '⇄ ' : isInc ? '+' : '-';

              return `
                <div class="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div class="font-medium text-sm flex items-center gap-2 flex-wrap">
                      <span>${escapeHTML(tx.title)}</span>
                      <span class="text-[11px] px-2 py-0.5 rounded-md ${isTr ? 'kf-badge-accent font-semibold' : 'kf-subtle kf-text-sec'}">${isTr ? 'Transfer' : escapeHTML(tx.category)}</span>
                    </div>
                    <div class="text-xs kf-text-muted mt-1 flex flex-wrap gap-2">
                      <span>${formatDateTR(tx.date)}</span>
                      ${isTr && fromBankName && toBankName ? `<span>• ${escapeHTML(fromBankName)} → ${escapeHTML(toBankName)}</span>` : fromBankName ? `<span>• ${escapeHTML(fromBankName)}</span>` : ''}
                      ${tx.note ? `<span>• ${escapeHTML(tx.note)}</span>` : ''}
                      ${(tx.tags || []).map((tg) => `<span class="kf-text-accent">#${escapeHTML(tg)}</span>`).join('')}
                    </div>
                  </div>
                  <div class="flex items-center justify-between sm:justify-end gap-2.5">
                    <div class="text-right">
                      <div class="font-mono-num font-bold text-sm ${amountColor}">${amountPrefix}${formatMoney(tx.amount, tx.currency)}</div>
                      ${tx.currency !== 'TRY' ? `<div class="text-[11px] font-mono-num kf-text-muted">≈ ${fmtDisplay(getAmountTRY(tx))}</div>` : ''}
                    </div>
                    <button onclick="openQuickAddModal('${tx.id}')" class="px-2.5 py-1.5 rounded-lg text-xs kf-btn-ghost">Düzenle</button>
                    <button onclick="deleteTx('${tx.id}')" class="px-2.5 py-1.5 rounded-lg text-xs kf-badge-danger">Sil</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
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
function selectFlowDay(iso) { appState.flowSelectedDay = appState.flowSelectedDay === iso ? null : iso; renderApp(); }
function setFlowSearch(val) { appState.flowSearch = val; renderApp(); }
function setFlowTypeFilter(f) { appState.flowTypeFilter = f; renderApp(); }
function toggleFlowTag(tg) { appState.flowActiveTag = appState.flowActiveTag === tg ? null : tg; renderApp(); }
function clearFlowFilters() { appState.flowActiveTag = null; appState.flowSelectedDay = null; appState.flowSearch = ''; renderApp(); }

// =============================================================================
// 3. SEKME 4: GELECEK & SEKME 5: GİDECEK
// =============================================================================
function renderUpcomingIncome(container, metrics) {
  const items = appState.data.transactions
    .filter((t) => t.kind === 'upcoming_income' && t.status === 'pending')
    .sort((a, b) => (a.date > b.date ? 1 : -1));

  container.innerHTML = `
    <div class="space-y-6">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div class="kf-card p-5">
          <div class="flex items-center justify-between mb-2">
            <span class="text-xs kf-text-muted">Kesin Gelecek (Net Bakiyeye Dahil)</span>
            <span class="px-2 py-0.5 rounded kf-badge-emerald text-xs font-semibold">Kesin</span>
          </div>
          <div class="text-2xl font-bold font-mono-num kf-text-emerald">+${fmtDisplay(metrics.kesinGelecekTRY)}</div>
        </div>
        <div class="kf-card p-5">
          <div class="flex items-center justify-between mb-2">
            <span class="text-xs kf-text-muted">Muhtemel Gelecek (Hariç)</span>
            <span class="px-2 py-0.5 rounded kf-badge-amber text-xs font-semibold">Muhtemel</span>
          </div>
          <div class="text-2xl font-bold font-mono-num kf-text-amber">+${fmtDisplay(metrics.muhtemelGelecekTRY)}</div>
        </div>
      </div>

      <div class="kf-card overflow-hidden">
        <div class="p-4 border-b kf-divider flex items-center justify-between">
          <h3 class="font-semibold text-sm">Beklenen Gelirler (${items.length})</h3>
          <button onclick="openQuickAddModal(null, 'upcoming_income')" class="px-3 py-1.5 rounded-xl kf-btn-primary text-xs font-medium">+ Beklenen Gelir</button>
        </div>
        ${items.length === 0 ? '<div class="p-10 text-center text-sm kf-text-muted">Bekleyen gelir kaydı bulunmuyor.</div>' : `
          <div class="divide-y kf-divider">
            ${items.map((tx) => {
              const isKesin = tx.certainty !== 'muhtemel';
              return `
                <div class="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div class="flex items-center gap-2 flex-wrap">
                      <span class="font-medium text-sm">${escapeHTML(tx.title)}</span>
                      <button onclick="toggleCertainty('${tx.id}')" class="px-2 py-0.5 rounded text-[11px] font-semibold ${isKesin ? 'kf-badge-emerald' : 'kf-badge-amber'}">${isKesin ? 'Kesin' : 'Muhtemel'}</button>
                    </div>
                    <div class="text-xs kf-text-muted mt-1">Beklenen: ${formatDateTR(tx.date)} • ${escapeHTML(tx.category)}</div>
                  </div>
                  <div class="flex items-center justify-between sm:justify-end gap-2.5">
                    <div class="font-mono-num font-bold text-sm kf-text-emerald">+${formatMoney(tx.amount, tx.currency)}</div>
                    <button onclick="openPartialCollectModal('${tx.id}')" class="px-2.5 py-1.5 rounded-xl kf-btn-ghost text-xs font-semibold">Kısmi Tahsilat</button>
                    <button onclick="collectIncome('${tx.id}')" class="px-3 py-1.5 rounded-xl text-white text-xs font-medium" style="background-color: var(--accent-emerald);">✓ Tahsil Edildi</button>
                    <button onclick="openQuickAddModal('${tx.id}')" class="px-2.5 py-1.5 rounded-lg text-xs kf-btn-ghost">Düzenle</button>
                    <button onclick="deleteTx('${tx.id}')" class="px-2.5 py-1.5 rounded-lg text-xs kf-badge-danger">Sil</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    </div>
  `;
}

function openPartialCollectModal(id) {
  const tx = appState.data.transactions.find((t) => t.id === id);
  if (!tx) return;
  const banks = appState.data.bankAccounts || [];
  const root = document.getElementById('modal-root');
  if (!root) return;

  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div class="w-full max-w-md kf-card p-6 shadow-2xl">
        <div class="flex items-center justify-between mb-3">
          <h3 class="font-bold text-lg">Kısmi Tahsilat</h3>
          <button onclick="closeModal()" class="p-1.5 kf-text-muted">✕</button>
        </div>
        <div class="p-3 rounded-xl kf-subtle text-xs flex items-center justify-between mb-4">
          <span class="font-semibold truncate pr-2">${escapeHTML(tx.title)}</span>
          <span class="font-mono-num kf-text-emerald font-bold shrink-0">Kalan: ${formatMoney(tx.amount, tx.currency)}</span>
        </div>

        <form onsubmit="submitPartialCollect(event, '${tx.id}')" class="space-y-3.5">
          <div>
            <label class="block text-xs kf-text-sec mb-1">Şimdi Tahsil Edilen Tutar (${escapeHTML(tx.currency)})</label>
            <input id="pt-amount" type="text" required placeholder="500" class="w-full px-3.5 py-2.5 text-base font-mono-num font-bold kf-input" />
          </div>

          ${appState.data.settings.showBankAccounts && banks.length > 0 ? `
            <div>
              <label class="block text-xs kf-text-sec mb-1">Giriş Yapılacak Hesap</label>
              <select id="pt-bank" class="w-full px-3 py-2 text-sm kf-input">
                <option value="">Hesap Seçme</option>
                ${banks.map((b) => `<option value="${b.id}" ${tx.bankAccountId === b.id ? 'selected' : ''}>${escapeHTML(b.name)} (${formatMoney(b.balance, b.currency)})</option>`).join('')}
              </select>
            </div>
          ` : ''}

          <div class="pt-2 flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl text-xs font-semibold kf-btn-ghost">İptal</button>
            <button type="submit" class="px-5 py-2 rounded-xl text-xs font-semibold text-white" style="background-color: var(--accent-emerald);">Tahsilatı Kaydet</button>
          </div>
        </form>
      </div>
    </div>
  `;
  setTimeout(() => document.getElementById('pt-amount')?.focus(), 30);
}

function submitPartialCollect(e, id) {
  e.preventDefault();
  const tx = appState.data.transactions.find((t) => t.id === id);
  if (!tx) return;

  const partialAmt = evaluateMathExpression(document.getElementById('pt-amount').value);
  const currentRem = Number(tx.amount) || 0;

  if (!partialAmt || partialAmt <= 0) {
    showToast('Lütfen geçerli bir tahsilat tutarı gir.', 'warning');
    return;
  }
  if (partialAmt >= currentRem) {
    closeModal();
    collectIncome(id);
    return;
  }

  const bankId = document.getElementById('pt-bank')?.value || tx.bankAccountId || null;
  pushUndoSnapshot();

  const remaining = Math.round((currentRem - partialAmt) * 100) / 100;
  tx.amount = remaining;

  const collectedTx = {
    id: uid(),
    kind: 'income',
    status: 'realized',
    title: `${tx.title} (Kısmi Tahsilat)`,
    amount: partialAmt,
    currency: tx.currency,
    rateToTRY: tx.rateToTRY || getCurrencyRate(tx.currency),
    date: getTodayISO(),
    category: tx.category || 'Alacak Tahsilatı',
    bankAccountId: bankId,
    partialSourceUpcomingId: tx.id,
    tags: Array.from(new Set([...(tx.tags || []), 'kısmi-tahsilat'])),
    note: `Kalan alacak: ${formatMoney(remaining, tx.currency)}`
  };

  appState.data.transactions.unshift(collectedTx);
  applyTxToBankBalance(collectedTx, 1);

  persist();
  closeModal();
  renderApp();
  showToast(
    `${formatMoney(partialAmt, tx.currency)} tahsil edildi; kalan alacak ${formatMoney(remaining, tx.currency)}.`,
    'success',
    { allowUndo: true }
  );
}

function collectIncome(id) {
  const tx = appState.data.transactions.find((t) => t.id === id);
  if (!tx) return;
  pushUndoSnapshot();
  tx.kind = 'income';
  tx.status = 'realized';
  tx.date = getTodayISO();
  applyTxToBankBalance(tx, 1);
  persist();
  renderApp();
  showToast(`"${tx.title}" tahsil edildi ve kasaya eklendi.`, 'success', { allowUndo: true });
}

function toggleCertainty(id) {
  const tx = appState.data.transactions.find((t) => t.id === id);
  if (!tx) return;
  tx.certainty = tx.certainty === 'muhtemel' ? 'kesin' : 'muhtemel';
  persist();
  renderApp();
}

function renderUpcomingExpense(container, metrics) {
  const pending = appState.data.transactions
    .filter((t) => t.kind === 'upcoming_expense' && t.status === 'pending')
    .sort((a, b) => (a.date > b.date ? 1 : -1));
  const sabitler = pending.filter((t) => t.expenseSubtype === 'sabit');
  const tekSeferlik = pending.filter((t) => t.expenseSubtype !== 'sabit');

  const section = (title, list, emptyMsg) => {
    const total = list.reduce((s, t) => s + getAmountTRY(t), 0);
    return `
      <div class="kf-card overflow-hidden">
        <div class="p-4 border-b kf-divider flex items-center justify-between">
          <h3 class="font-semibold text-sm">${title} <span class="text-xs kf-text-muted">(${list.length})</span></h3>
          <span class="font-mono-num font-bold text-sm kf-text-danger">-${fmtDisplay(total)}</span>
        </div>
        ${list.length === 0 ? `<div class="p-6 text-center text-xs kf-text-muted">${emptyMsg}</div>` : `
          <div class="divide-y kf-divider">
            ${list.map((tx) => `
              <div class="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div class="font-medium text-sm">${escapeHTML(tx.title)}</div>
                  <div class="text-xs kf-text-muted mt-1">Vade: ${formatDateTR(tx.date)} • ${escapeHTML(tx.category)}</div>
                </div>
                <div class="flex items-center justify-between sm:justify-end gap-2.5">
                  <div class="font-mono-num font-bold text-sm kf-text-danger">-${formatMoney(tx.amount, tx.currency)}</div>
                  <button onclick="payExpense('${tx.id}')" class="px-3 py-1.5 rounded-xl text-white text-xs font-medium" style="background-color: var(--accent-danger);">✓ Ödendi</button>
                  <button onclick="openQuickAddModal('${tx.id}')" class="px-2 py-1.5 rounded-lg text-xs kf-btn-ghost">Düzenle</button>
                  <button onclick="deleteTx('${tx.id}')" class="px-2 py-1.5 rounded-lg text-xs kf-badge-danger">Sil</button>
                </div>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    `;
  };

  container.innerHTML = `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div class="kf-card px-5 py-3.5">
          <div class="text-xs kf-text-muted">Bu Ay Ödenecekler</div>
          <div class="text-xl font-bold font-mono-num kf-text-danger">-${fmtDisplay(metrics.currentMonthGidecekTRY)}</div>
        </div>
        <div class="flex flex-wrap gap-2">
          <button onclick="cloneLastMonthFixed()" class="px-4 py-2.5 rounded-xl kf-btn-ghost text-xs font-semibold">Geçen Ayın Sabitlerini Bu Aya Aktar</button>
          <button onclick="openQuickAddModal(null, 'upcoming_expense')" class="px-4 py-2.5 rounded-xl kf-btn-primary text-xs font-semibold">+ Planlı Ödeme Ekle</button>
        </div>
      </div>
      ${section('Tekrarlayan Sabitler (Fatura, Abonelik, Kira)', sabitler, 'Bu ay için bekleyen sabit gider yok. Yukarıdaki butonla geçen ayın sabitlerini aktarabilirsin.')}
      ${section('Tek Seferlik Planlı Ödemeler', tekSeferlik, 'Planlanmış tek seferlik ödeme bulunmuyor.')}
    </div>
  `;
}

function payExpense(id) {
  const tx = appState.data.transactions.find((t) => t.id === id);
  if (!tx) return;
  pushUndoSnapshot();
  tx.kind = 'expense';
  tx.status = 'realized';
  tx.date = getTodayISO();
  applyTxToBankBalance(tx, 1);
  persist();
  renderApp();
  showToast(`"${tx.title}" ödendi ve kasadan düşüldü.`, 'success', { allowUndo: true });
}

function cloneLastMonthFixed() {
  const now = new Date();
  const prevMonthKey = getMonthKey(toISODate(new Date(now.getFullYear(), now.getMonth() - 1, 1)));
  const currMonthKey = getMonthKey(getTodayISO());
  const prevFixed = appState.data.transactions.filter(
    (t) => getMonthKey(t.date) === prevMonthKey && t.expenseSubtype === 'sabit'
  );
  if (!prevFixed.length) {
    showToast('Geçen ayda sabit gider bulunamadı.', 'warning');
    return;
  }
  const existing = new Set(
    appState.data.transactions
      .filter((t) => getMonthKey(t.date) === currMonthKey && t.expenseSubtype === 'sabit')
      .map((t) => t.title.toLowerCase())
  );
  let added = 0;
  prevFixed.forEach((item) => {
    if (!existing.has(item.title.toLowerCase())) {
      appState.data.transactions.unshift({
        ...item,
        id: uid(),
        kind: 'upcoming_expense',
        status: 'pending',
        date: addMonthsISO(item.date, 1)
      });
      added++;
    }
  });
  if (!added) {
    showToast('Geçen ayın sabitleri zaten aktarılmış.', 'info');
    return;
  }
  persist();
  showToast(`${added} adet sabit gider bu aya aktarıldı.`);
  renderApp();
}

// =============================================================================
// 4. SEKME 6: YATIRIM (KASA DIŞI PORTFÖY)
// =============================================================================
function renderInvestments(container) {
  const invs = appState.data.investments;
  let cost = 0;
  let val = 0;
  const byType = {};

  invs.forEach((inv) => {
    const c = (Number(inv.quantity) || 0) * (Number(inv.avgCost) || 0);
    const v = (Number(inv.quantity) || 0) * (Number(inv.currentPrice) || 0);
    cost += c;
    val += v;
    byType[inv.type] = (byType[inv.type] || 0) + v;
  });

  const profit = val - cost;
  const pct = cost > 0 ? (profit / cost) * 100 : 0;
  const pieList = Object.entries(byType).map(([name, v]) => ({ name, val: v }));
  const invCenter = formatDonutCenter(val);

  window.__invPieList = pieList;
  window.__invPieTotal = val;

  let cum = 0;
  const invDonut =
    val > 0
      ? `
      <div class="relative flex items-center justify-center my-1">
        <svg id="inv-donut-svg" viewBox="6 6 108 108" class="w-52 h-52 -rotate-90">
          ${pieList
            .map((item, idx) => {
              const p = item.val / val;
              const dash = p * 251.2;
              const off = -cum * 251.2;
              cum += p;
              return `<circle class="donut-slice" data-donut-idx="${idx}" cx="60" cy="60" r="40" fill="transparent" stroke="${CHART_COLORS[idx % CHART_COLORS.length]}" stroke-width="16" stroke-dasharray="${dash} 251.2" stroke-dashoffset="${off}" onmouseenter="onDonutHover(event, 'inv', ${idx})" onmousemove="moveGlassTooltip(event)" onmouseleave="onDonutLeave('inv')" />`;
            })
            .join('')}
        </svg>
        <div id="inv-donut-center" class="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-10">
          <span class="text-[11px] kf-text-muted uppercase tracking-wide">Toplam</span>
          <span class="${invCenter.sizeClass} font-bold font-mono-num mt-0.5 leading-tight">${invCenter.text}</span>
        </div>
      </div>
    `
      : '<div class="text-center text-xs kf-text-muted py-10">Varlık yok</div>';

  container.innerHTML = `
    <div class="space-y-6">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div class="kf-card p-5"><div class="text-xs kf-text-muted">Toplam Maliyet</div><div class="text-2xl font-bold font-mono-num mt-1">${fmtDisplay(cost)}</div></div>
        <div class="kf-card p-5"><div class="text-xs kf-text-muted">Güncel Portföy Değeri</div><div class="text-2xl font-bold font-mono-num kf-text-accent mt-1">${fmtDisplay(val)}</div></div>
        <div class="kf-card p-5"><div class="text-xs kf-text-muted">Toplam Kâr / Zarar</div><div class="text-2xl font-bold font-mono-num mt-1 ${profit >= 0 ? 'kf-text-emerald' : 'kf-text-danger'}">${profit >= 0 ? '+' : ''}${fmtDisplay(profit)} <span class="text-sm">(${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%)</span></div></div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div class="lg:col-span-8 kf-card overflow-hidden">
          <div class="p-4 border-b kf-divider flex items-center justify-between">
            <div><h3 class="font-semibold text-sm">Portföy Varlıkları (Kasa Dışı)</h3><p class="text-xs kf-text-muted">Güncel fiyatları doğrudan tablo içinden düzenle</p></div>
            <button onclick="toggleInvForm()" class="px-3 py-1.5 rounded-xl kf-btn-primary text-xs font-medium">+ Varlık Ekle</button>
          </div>
          ${appState.invFormOpen ? `
            <form onsubmit="addInvestment(event)" class="p-4 border-b kf-divider kf-subtle grid grid-cols-2 sm:grid-cols-5 gap-2">
              <input id="inv-name" type="text" required placeholder="Varlık Adı" class="px-3 py-2 text-xs kf-input" />
              <select id="inv-type" class="px-2.5 py-2 text-xs kf-input">${INVESTMENT_TYPES.map((t) => `<option value="${t}">${t}</option>`).join('')}</select>
              <input id="inv-qty" type="text" required placeholder="Miktar" class="px-3 py-2 text-xs font-mono-num kf-input" />
              <input id="inv-cost" type="text" required placeholder="Alış (₺)" class="px-3 py-2 text-xs font-mono-num kf-input" />
              <div class="flex gap-1.5 col-span-2 sm:col-span-1">
                <input id="inv-price" type="text" placeholder="Güncel (₺)" class="w-full px-2.5 py-2 text-xs font-mono-num kf-input" />
                <button type="submit" class="px-3 py-2 rounded-xl text-white text-xs font-semibold" style="background: var(--accent-emerald);">Ekle</button>
              </div>
            </form>
          ` : ''}
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead class="kf-subtle kf-text-muted">
                <tr><th class="p-3.5">Varlık</th><th class="p-3.5">Miktar</th><th class="p-3.5">Maliyet</th><th class="p-3.5">Güncel (₺)</th><th class="p-3.5">Değer</th><th class="p-3.5">Kâr/Zarar</th><th class="p-3.5"></th></tr>
              </thead>
              <tbody class="divide-y kf-divider">
                ${invs.map((inv) => {
                  const v = inv.quantity * inv.currentPrice;
                  const p = v - inv.quantity * inv.avgCost;
                  const pr = inv.avgCost > 0 ? ((inv.currentPrice - inv.avgCost) / inv.avgCost) * 100 : 0;
                  return `
                    <tr>
                      <td class="p-3.5"><div class="font-semibold text-sm">${escapeHTML(inv.name)}</div><span class="text-[10px] px-1.5 py-0.5 rounded kf-subtle">${escapeHTML(inv.type)}</span></td>
                      <td class="p-3.5 font-mono-num">${inv.quantity}</td>
                      <td class="p-3.5 font-mono-num">${isPrivacyOn() ? '•••• ₺' : `${inv.avgCost.toLocaleString('tr-TR')} ₺`}</td>
                      <td class="p-3.5"><input type="number" step="any" value="${inv.currentPrice}" onchange="updateInvPrice('${inv.id}', this.value)" class="w-24 px-2 py-1 font-mono-num text-xs kf-input" /></td>
                      <td class="p-3.5 font-mono-num font-semibold">${fmtDisplay(v)}</td>
                      <td class="p-3.5 font-mono-num font-semibold ${p >= 0 ? 'kf-text-emerald' : 'kf-text-danger'}">${p >= 0 ? '+' : ''}${pr.toFixed(1)}%</td>
                      <td class="p-3.5"><button onclick="deleteInv('${inv.id}')" class="kf-text-danger hover:underline">Sil</button></td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
        <div class="lg:col-span-4 kf-card p-5 flex flex-col justify-center">
          <h3 class="font-semibold text-sm mb-4">Portföy Dağılımı</h3>
          ${invDonut}
          <div class="flex flex-wrap gap-2.5 justify-center mt-4">
            ${pieList.map((item, i) => `
              <span onmouseenter="onDonutHover(event, 'inv', ${i})" onmousemove="moveGlassTooltip(event)" onmouseleave="onDonutLeave('inv')" class="text-xs flex items-center gap-1.5 cursor-pointer">
                <span class="w-2.5 h-2.5 rounded-full" style="background:${CHART_COLORS[i % CHART_COLORS.length]}"></span>${escapeHTML(item.name)}
              </span>
            `).join('')}
          </div>
        </div>
      </div>
    </div>
  `;
}

function toggleInvForm() { appState.invFormOpen = !appState.invFormOpen; renderApp(); }

function addInvestment(e) {
  e.preventDefault();
  const name = document.getElementById('inv-name').value.trim();
  const type = document.getElementById('inv-type').value;
  const qty = evaluateMathExpression(document.getElementById('inv-qty').value);
  const cost = evaluateMathExpression(document.getElementById('inv-cost').value);
  const price = evaluateMathExpression(document.getElementById('inv-price').value || document.getElementById('inv-cost').value);
  if (!name || !qty || !cost) return;
  appState.data.investments.push({ id: uid(), name, type, quantity: qty, avgCost: cost, currentPrice: price || cost });
  appState.invFormOpen = false;
  persist();
  showToast('Varlık portföye eklendi.');
  renderApp();
}

function updateInvPrice(id, val) {
  const num = parseFloat(String(val).replace(',', '.'));
  if (isNaN(num) || num < 0) return;
  const inv = appState.data.investments.find((i) => i.id === id);
  if (inv) {
    inv.currentPrice = num;
    persist();
    renderApp();
  }
}

function deleteInv(id) {
  pushUndoSnapshot();
  appState.data.investments = appState.data.investments.filter((i) => i.id !== id);
  persist();
  renderApp();
  showToast('Varlık silindi.', 'info', { allowUndo: true });
}

// =============================================================================
// 5. SEKME 7: AYARLAR
// =============================================================================
function renderSettings(container) {
  const { settings, categoryLimits } = appState.data;
  const currencies = getCurrencies();
  const catTab = appState.settingsCatTab || 'expense';
  const allCatsForTab = getCategories(catTab);
  const customCatsForTab = (appState.data.customCategories || []).filter((c) => c.kind === catTab);
  const customByName = Object.fromEntries(customCatsForTab.map((c) => [c.name, c]));
  const allExpenseCats = getCategories('expense');

  const ratesUpdatedLabel = settings.ratesUpdatedAt
    ? `Son canlı güncelleme: ${new Date(settings.ratesUpdatedAt).toLocaleString('tr-TR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}`
    : 'Eklediğin her para birimi uygulama genelindeki tüm menülere otomatik yansır.';

  container.innerHTML = `
    <div class="space-y-6 max-w-4xl">
      <!-- SADECE MOBİLDE GÖRÜNEN ANA EKRANA EKLE KARTI -->
      ${!isStandalonePWA() ? `
        <div class="md:hidden kf-card p-5 flex items-center justify-between gap-3">
          <div>
            <h3 class="font-semibold text-sm">Telefonuna Uygulama Gibi Kur</h3>
            <p class="text-xs kf-text-muted mt-0.5">DiJüzdan'ı ana ekranına ekleyip tek dokunuşla tam ekran aç.</p>
          </div>
          <button onclick="triggerMobilePWAInstall()" class="px-4 py-2 rounded-xl kf-btn-primary text-xs font-semibold shrink-0">Ana Ekrana Ekle</button>
        </div>
      ` : ''}

      <!-- HESAP, ŞİFRE & GERİ BİLDİRİM KISAYOLLARI -->
      <div class="kf-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 class="font-semibold text-base">Hesap & Destek</h3>
          <p class="text-xs kf-text-muted mt-0.5">${appState.user ? `Bağlı hesap: ${escapeHTML(appState.user.email)}` : 'Şu an Yerel Modda (üyeliksiz) çalışıyorsun.'}</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <button onclick="openAccountModal()" class="px-3.5 py-2 rounded-xl kf-btn-ghost text-xs font-semibold">${appState.user ? 'Hesap & Eşitleme' : 'Giriş / Kayıt Ol'}</button>
          ${appState.user ? '<button onclick="openChangePasswordModal()" class="px-3.5 py-2 rounded-xl kf-btn-ghost text-xs font-semibold">Şifre Değiştir</button>' : ''}
          <button onclick="openWelcomeModal(0)" class="px-3.5 py-2 rounded-xl kf-btn-ghost text-xs font-semibold">Tanıtım Turunu Aç</button>
          <button onclick="switchTab('feedback')" class="px-3.5 py-2 rounded-xl kf-btn-primary text-xs font-semibold">Geri Bildirim Gönder</button>
        </div>
      </div>

      <!-- GÖRÜNÜM & OPSİYONEL MODÜLLER -->
      <div class="kf-card p-5 space-y-4">
        <h3 class="font-semibold text-base">Görünüm & Opsiyonel Modüller</h3>
        <div class="flex flex-wrap gap-2">
          ${[['dark', 'Koyu Mod'], ['cream', 'Sakin Krem (Göz Dostu)'], ['light', 'Açık Mod']].map(([id, lbl]) => `
            <button onclick="setTheme('${id}')" class="px-4 py-2 rounded-xl text-xs font-semibold border kf-divider" style="${settings.theme === id ? 'background: var(--accent-primary); color: #fff; border-color: var(--accent-primary);' : 'color: var(--text-secondary);'}">${lbl}</button>
          `).join('')}
        </div>
        <div class="space-y-2.5 pt-1">
          <label class="flex items-center gap-2.5 text-sm cursor-pointer">
            <input type="checkbox" ${settings.showBankAccounts ? 'checked' : ''} onchange="toggleBankAccountsModule(this.checked)" class="w-4 h-4 rounded" />
            <span>Durum Sekmesinde <strong>Banka Hesaplarını Göster</strong></span>
          </label>
          <label class="flex items-center gap-2.5 text-sm cursor-pointer">
            <input type="checkbox" ${settings.showSavingsGoals ? 'checked' : ''} onchange="toggleSavingsGoalsModule(this.checked)" class="w-4 h-4 rounded" />
            <span>Durum Sekmesinde <strong>Birikim Hedeflerini (Kumbara) Göster</strong></span>
          </label>
          <label class="flex items-center gap-2.5 text-sm cursor-pointer">
            <input type="checkbox" ${settings.privacyMode ? 'checked' : ''} onchange="togglePrivacyMode()" class="w-4 h-4 rounded" />
            <span><strong>Gizlilik Modu</strong> (Tüm bakiye ve tutarları <code>•••• ₺</code> şeklinde maskele)</span>
          </label>
        </div>
      </div>

      <!-- DİNAMİK ÇOKLU DÖVİZ KURU YÖNETİCİSİ + CANLI GÜNCELLEME -->
      <div class="kf-card p-5 space-y-4">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 class="font-semibold text-base">Döviz Kurları & Özel Para Birimi Ekleme</h3>
            <p class="text-xs kf-text-muted mt-0.5">${escapeHTML(ratesUpdatedLabel)}</p>
          </div>
          <button
            onclick="fetchLiveExchangeRates()"
            ${appState.ratesLoading ? 'disabled' : ''}
            class="px-3.5 py-2 rounded-xl kf-btn-primary text-xs font-semibold flex items-center gap-1.5 shrink-0"
          >
            <i data-lucide="refresh-cw" class="w-3.5 h-3.5 ${appState.ratesLoading ? 'animate-spin' : ''}"></i>
            <span>${appState.ratesLoading ? 'Güncelleniyor...' : 'Kurları Canlı Güncelle'}</span>
          </button>
        </div>

        <div class="space-y-2.5">
          ${currencies.map((c) => `
            <div class="p-3 rounded-xl kf-subtle flex flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-3">
                <span class="w-9 h-9 rounded-lg kf-badge-accent flex items-center justify-center font-bold text-sm">${escapeHTML(c.symbol)}</span>
                <div>
                  <div class="font-semibold text-sm">${escapeHTML(c.code)} — ${escapeHTML(c.name)}</div>
                  <div class="text-[11px] kf-text-muted">${c.isBase ? 'Ana Para Birimi' : `1 ${escapeHTML(c.code)} = ${Number(c.rateToTRY).toFixed(2)} ₺`}</div>
                </div>
              </div>
              <div class="flex items-center gap-2">
                ${!c.isBase ? `
                  <input type="number" step="0.01" value="${c.rateToTRY}" onchange="updateCurrencyRate('${escapeHTML(c.code)}', this.value)" class="w-28 px-2.5 py-1.5 text-xs font-mono-num kf-input" />
                  <span class="text-xs kf-text-muted">₺</span>
                ` : '<span class="text-xs kf-text-muted px-2">Sabit (1,00 ₺)</span>'}
                ${!c.isBase && !c.isDefault ? `<button onclick="deleteCurrency('${escapeHTML(c.code)}')" class="px-2.5 py-1.5 rounded-lg text-xs kf-badge-danger">Sil</button>` : ''}
              </div>
            </div>
          `).join('')}
        </div>

        <form onsubmit="addCustomCurrency(event)" class="pt-3 border-t kf-divider grid grid-cols-2 sm:grid-cols-5 gap-2.5 items-end">
          <div>
            <label class="block text-[11px] kf-text-muted mb-1">Kod (örn: GBP)</label>
            <input id="nc-code" type="text" required maxlength="5" placeholder="GBP" class="w-full px-3 py-2 text-xs uppercase font-mono-num kf-input" />
          </div>
          <div>
            <label class="block text-[11px] kf-text-muted mb-1">Sembol (örn: £)</label>
            <input id="nc-symbol" type="text" required maxlength="4" placeholder="£" class="w-full px-3 py-2 text-xs kf-input" />
          </div>
          <div>
            <label class="block text-[11px] kf-text-muted mb-1">İsim</label>
            <input id="nc-name" type="text" required placeholder="İngiliz Sterlini" class="w-full px-3 py-2 text-xs kf-input" />
          </div>
          <div>
            <label class="block text-[11px] kf-text-muted mb-1">Kur (1 Birim = ? ₺)</label>
            <input id="nc-rate" type="text" required placeholder="44.80" class="w-full px-3 py-2 text-xs font-mono-num kf-input" />
          </div>
          <button type="submit" class="col-span-2 sm:col-span-1 px-3 py-2 rounded-xl kf-btn-primary text-xs font-semibold">+ Döviz Ekle</button>
        </form>

        <div class="pt-3 border-t kf-divider flex flex-wrap items-end gap-3">
          <div>
            <label class="block text-xs kf-text-muted mb-1">Başlangıç Nakit Kasası (₺)</label>
            <input id="set-cash" type="text" value="${settings.startingCashTRY || 0}" class="w-44 px-3 py-2 text-sm font-mono-num kf-input" />
          </div>
          <button onclick="saveStartingCash()" class="px-4 py-2 rounded-xl kf-btn-ghost text-xs font-semibold">Kasayı Güncelle</button>
        </div>
      </div>

      <!-- KATEGORİLERİ YÖNET (ÖZEL KATEGORİ & RENK SEÇİMİ — v1.2) -->
      <div class="kf-card p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 class="font-semibold text-base">Kategorileri Yönet</h3>
            <p class="text-xs kf-text-muted mt-0.5">Kendi gelir/gider kategorilerini ekle veya grafiklerde görünecek renklerini özelleştir.</p>
          </div>
          <div class="flex items-center p-1 rounded-xl kf-subtle text-xs font-semibold">
            <button type="button" onclick="setSettingsCatTab('expense')" class="px-3 py-1.5 rounded-lg" style="${catTab === 'expense' ? 'background: var(--accent-primary); color: #fff;' : 'color: var(--text-secondary);'}">Gider</button>
            <button type="button" onclick="setSettingsCatTab('income')" class="px-3 py-1.5 rounded-lg" style="${catTab === 'income' ? 'background: var(--accent-primary); color: #fff;' : 'color: var(--text-secondary);'}">Gelir</button>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          ${allCatsForTab.map((catName, idx) => {
            const customObj = customByName[catName];
            const color = getCategoryColor(catName, idx);
            return `
              <div class="p-2.5 rounded-xl kf-subtle flex items-center justify-between gap-2">
                <div class="flex items-center gap-2.5 min-w-0">
                  <input
                    type="color"
                    value="${color}"
                    onchange="updateCategoryColor('${encodeURIComponent(catName)}', this.value)"
                    title="Kategori Rengini Değiştir"
                    class="w-6 h-6 rounded-md cursor-pointer border-0 bg-transparent p-0 shrink-0"
                  />
                  <span class="text-xs font-medium truncate">${escapeHTML(catName)}</span>
                  ${customObj ? '<span class="text-[10px] px-1.5 py-0.5 rounded kf-badge-accent shrink-0">Özel</span>' : ''}
                </div>
                ${customObj ? `<button onclick="deleteCustomCategory('${customObj.id}')" class="px-2 py-1 rounded-lg text-[11px] kf-badge-danger shrink-0">Sil</button>` : '<span class="text-[10px] kf-text-muted px-1">Varsayılan</span>'}
              </div>
            `;
          }).join('')}
        </div>

        <form onsubmit="addCustomCategory(event)" class="pt-3 border-t kf-divider grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
          <div class="sm:col-span-6">
            <label class="block text-[11px] kf-text-muted mb-1">Yeni ${catTab === 'income' ? 'Gelir' : 'Gider'} Kategorisi Adı</label>
            <input id="new-cat-name" type="text" required maxlength="32" placeholder="${catTab === 'income' ? 'Örn: Kira Geliri, Temettü' : 'Örn: Araba / Yakıt, Evcil Hayvan'}" class="w-full px-3 py-2 text-xs kf-input" />
          </div>
          <div class="sm:col-span-3">
            <label class="block text-[11px] kf-text-muted mb-1">Grafik Rengi</label>
            <input id="new-cat-color" type="color" value="#0f766e" class="w-full h-9 p-1 rounded-xl kf-input cursor-pointer" />
          </div>
          <button type="submit" class="sm:col-span-3 px-3 py-2 rounded-xl kf-btn-primary text-xs font-semibold">+ Kategori Ekle</button>
        </form>
      </div>

      <!-- KATEGORİ LİMİTLERİ -->
      <div class="kf-card p-5 space-y-4">
        <h3 class="font-semibold text-base">Aylık Kategori Bütçe Limitleri (₺)</h3>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          ${allExpenseCats.map((cat) => `
            <div class="flex items-center justify-between gap-3">
              <span class="text-xs font-medium truncate">${escapeHTML(cat)}</span>
              <input type="number" value="${categoryLimits[cat] || ''}" placeholder="Limit yok" onchange="updateCategoryLimit('${encodeURIComponent(cat)}', this.value)" class="w-32 px-3 py-1.5 text-xs font-mono-num kf-input shrink-0" />
            </div>
          `).join('')}
        </div>
      </div>

      <!-- YEDEKLEME & EXCEL (CSV) -->
      <div class="kf-card p-5 space-y-4">
        <h3 class="font-semibold text-base">Yedekleme & Excel (CSV)</h3>
        <div class="flex flex-wrap gap-2.5">
          <button onclick="exportJSON()" class="px-4 py-2.5 rounded-xl kf-btn-primary text-xs font-semibold">JSON Yedek Al</button>
          <button onclick="document.getElementById('json-file-input').click()" class="px-4 py-2.5 rounded-xl kf-btn-ghost text-xs font-semibold">JSON Geri Yükle</button>
          <input id="json-file-input" type="file" accept=".json" onchange="importJSON(event)" class="hidden" />
          <button onclick="exportCSV()" class="px-4 py-2.5 rounded-xl text-white text-xs font-semibold" style="background: var(--accent-emerald);">Excel (CSV) Dışa Aktar</button>
          <button onclick="document.getElementById('csv-file-input').click()" class="px-4 py-2.5 rounded-xl kf-btn-ghost text-xs font-semibold">CSV İçe Aktar</button>
          <input id="csv-file-input" type="file" accept=".csv,.txt" onchange="importCSV(event)" class="hidden" />
        </div>
      </div>

      <!-- VERİ YÖNETİMİ -->
      <div class="kf-card p-5 space-y-3" style="border-color: var(--accent-danger);">
        <h3 class="font-semibold text-base kf-text-danger">Veri Yönetimi</h3>
        <p class="text-xs kf-text-muted">
          ${settings.isDemoData
            ? 'Şu an demo verileri aktif; tek dokunuşla onay beklemeden temizleyip sıfırdan başlayabilirsin.'
            : 'Kişisel verilerini yanlışlıkla silmeni önlemek için iki aşamalı güvenlik onayı sorulur.'}
        </p>
        <div class="flex flex-wrap gap-3">
          <button onclick="handleClearDataRequest()" class="px-4 py-2.5 rounded-xl text-white text-xs font-semibold" style="background: var(--accent-danger);">
            ${settings.isDemoData ? 'Demo Verilerini Temizle ve Sıfırdan Başla' : 'Tüm Verileri Sil ve Sıfırla'}
          </button>
          <button onclick="reloadSampleData()" class="px-4 py-2.5 rounded-xl kf-btn-ghost text-xs font-semibold">Örnek Verileri Geri Yükle</button>
        </div>
      </div>
    </div>
  `;
}

function updateCurrencyRate(code, rawVal) {
  const val = parseFloat(String(rawVal).replace(',', '.'));
  if (isNaN(val) || val <= 0) return;
  const c = appState.data.currencies.find((x) => x.code === code);
  if (c) {
    c.rateToTRY = val;
    persist();
    showToast(`${code} kuru ${val} ₺ olarak güncellendi.`);
    renderApp();
  }
}

function addCustomCurrency(e) {
  e.preventDefault();
  const code = document.getElementById('nc-code').value.trim().toUpperCase();
  const symbol = document.getElementById('nc-symbol').value.trim();
  const name = document.getElementById('nc-name').value.trim();
  const rate = parseFloat(document.getElementById('nc-rate').value.replace(',', '.'));
  if (!code || !symbol || !name || isNaN(rate) || rate <= 0) {
    showToast('Lütfen geçerli para birimi bilgileri girin.', 'warning');
    return;
  }
  if (appState.data.currencies.some((c) => c.code === code)) {
    showToast(`${code} zaten ekli.`, 'warning');
    return;
  }
  appState.data.currencies.push({ code, symbol, name, rateToTRY: rate });
  persist();
  showToast(`${code} (${symbol}) başarıyla eklendi.`);
  renderApp();
}

function deleteCurrency(code) {
  appState.data.currencies = appState.data.currencies.filter((c) => c.code !== code);
  if (appState.data.settings.displayCurrency === code) appState.data.settings.displayCurrency = 'TRY';
  persist();
  showToast(`${code} silindi.`, 'info');
  renderApp();
}

function saveStartingCash() {
  appState.data.settings.startingCashTRY = evaluateMathExpression(document.getElementById('set-cash').value) || 0;
  persist();
  showToast('Başlangıç kasası güncellendi.');
  renderApp();
}

function setSettingsCatTab(tab) {
  appState.settingsCatTab = tab;
  renderApp();
}

function addCustomCategory(e) {
  e.preventDefault();
  const name = document.getElementById('new-cat-name')?.value.trim();
  const color = document.getElementById('new-cat-color')?.value || '#0f766e';
  const kind = appState.settingsCatTab || 'expense';
  if (!name) return;

  const existing = getCategories(kind).map((c) => c.toLowerCase());
  if (existing.includes(name.toLowerCase())) {
    showToast(`"${name}" kategorisi zaten mevcut.`, 'warning');
    return;
  }

  if (!Array.isArray(appState.data.customCategories)) appState.data.customCategories = [];
  if (!appState.data.categoryColors) appState.data.categoryColors = {};

  appState.data.customCategories.push({ id: uid(), name, kind, color });
  appState.data.categoryColors[name] = color;
  persist();
  showToast(`"${name}" kategorisi eklendi!`);
  renderApp();
}

function deleteCustomCategory(catId) {
  const target = (appState.data.customCategories || []).find((c) => c.id === catId);
  if (!target) return;
  pushUndoSnapshot();
  appState.data.customCategories = appState.data.customCategories.filter((c) => c.id !== catId);
  persist();
  renderApp();
  showToast(`"${target.name}" kategorisi silindi.`, 'info', { allowUndo: true });
}

function updateCategoryColor(encodedName, color) {
  const name = decodeURIComponent(encodedName);
  if (!appState.data.categoryColors) appState.data.categoryColors = {};
  appState.data.categoryColors[name] = color;
  const custom = (appState.data.customCategories || []).find((c) => c.name === name);
  if (custom) custom.color = color;
  persist();
  showToast(`"${name}" rengi güncellendi.`);
}

function updateCategoryLimit(encodedCat, val) {
  const cat = decodeURIComponent(encodedCat);
  appState.data.categoryLimits[cat] = Number(val) || 0;
  persist();
}

function exportJSON() {
  const blob = new Blob([JSON.stringify(appState.data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `dijuzdan-yedek-${getTodayISO()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('JSON yedeği indirildi.');
}

function importJSON(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  const r = new FileReader();
  r.onload = (ev) => {
    try {
      const p = JSON.parse(ev.target.result);
      if (Array.isArray(p.transactions)) {
        appState.data = normalizeData(p);
        appState.data.settings.isDemoData = false;
        persist();
        applyTheme();
        showToast('Yedek başarıyla geri yüklendi.');
        renderApp();
      } else {
        showToast('Geçersiz JSON yedek dosyası.', 'warning');
      }
    } catch {
      showToast('JSON dosyası okunamadı.', 'warning');
    }
  };
  r.readAsText(file);
  e.target.value = '';
}

function exportCSV() {
  const headers = ['Tarih', 'Tür', 'Durum', 'Başlık', 'Tutar', 'Para Birimi', 'Kur', 'Kategori', 'Etiketler', 'Not'];
  const rows = appState.data.transactions.map((t) => [
    t.date,
    t.kind,
    t.status,
    t.title,
    String(t.amount).replace('.', ','),
    t.currency,
    String(t.rateToTRY || 1).replace('.', ','),
    t.category,
    (t.tags || []).join(' '),
    t.note || ''
  ]);
  const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `dijuzdan-${getTodayISO()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Excel (CSV) dışa aktarıldı.');
}

function importCSV(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  const r = new FileReader();
  r.onload = (ev) => {
    const lines = ev.target.result.replace(/^\uFEFF/, '').trim().split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) {
      showToast('CSV dosyası boş veya geçersiz.', 'warning');
      return;
    }
    const delim = lines[0].includes(';') ? ';' : ',';
    let count = 0;
    for (let i = 1; i < lines.length; i++) {
      const c = lines[i].split(delim).map((x) => x.trim().replace(/^"|"$/g, ''));
      if (c.length < 5) continue;
      const amount = parseFloat((c[4] || '0').replace(/\./g, '').replace(',', '.')) || 0;
      if (amount > 0) {
        const kind = ['income', 'expense', 'upcoming_income', 'upcoming_expense', 'transfer'].includes(c[1])
          ? c[1]
          : 'expense';
        appState.data.transactions.unshift({
          id: uid(),
          date: /^\d{4}-\d{2}-\d{2}$/.test(c[0]) ? c[0] : getTodayISO(),
          kind,
          status: kind.startsWith('upcoming') ? 'pending' : 'realized',
          title: c[3] || 'İşlem',
          amount,
          currency: c[5] || 'TRY',
          rateToTRY: parseFloat((c[6] || '1').replace(',', '.')) || 1,
          category: c[7] || 'Diğer',
          tags: (c[8] || '').split(/\s+/).filter(Boolean),
          note: c[9] || ''
        });
        count++;
      }
    }
    if (count > 0) {
      appState.data.settings.isDemoData = false;
      persist();
      showToast(`${count} işlem CSV dosyasından içe aktarıldı.`);
      renderApp();
    } else {
      showToast('CSV içinde içe aktarılacak geçerli işlem bulunamadı.', 'warning');
    }
  };
  r.readAsText(file, 'UTF-8');
  e.target.value = '';
}

function reloadSampleData() {
  appState.data = createSampleData();
  persist();
  applyTheme();
  showToast('Örnek veriler yeniden yüklendi.');
  renderApp();
}

// =============================================================================
// 6. GLOBAL HIZLI EKLE / DÜZENLE MODALI (TRANSFER / VİRMAN DESTEKLİ)
// =============================================================================
function openQuickAddModal(editId = null, defaultKind = 'expense') {
  const tx = editId ? appState.data.transactions.find((t) => t.id === editId) : null;
  const isEdit = Boolean(tx);
  const banks = appState.data.bankAccounts;
  const cards = appState.data.creditCards;
  const kind = tx ? tx.kind : defaultKind === 'transfer' && banks.length < 2 ? 'expense' : defaultKind;
  const cats = getCategories(kind.includes('income') ? 'income' : 'expense');

  const defaultFromBank = tx?.bankAccountId || banks[0]?.id || '';
  const defaultToBank = tx?.toBankAccountId || banks[1]?.id || banks[0]?.id || '';

  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div class="w-full max-w-lg kf-card p-6 shadow-2xl my-auto">
        <div class="flex items-center justify-between mb-4">
          <h3 class="font-bold text-lg">${isEdit ? 'İşlemi Düzenle' : 'Hızlı Kayıt Ekle'}</h3>
          <button onclick="closeModal()" class="p-1.5 kf-text-muted">✕</button>
        </div>

        <form onsubmit="submitQuickAdd(event, '${editId || ''}')" class="space-y-3.5">
          <div>
            <label class="block text-xs kf-text-sec mb-1">İşlem Türü</label>
            <select id="qa-kind" onchange="onQuickAddKindChange()" class="w-full px-3 py-2.5 text-sm font-semibold kf-input">
              <option value="expense" ${kind === 'expense' ? 'selected' : ''}>Nakit / Banka Gideri</option>
              <option value="income" ${kind === 'income' ? 'selected' : ''}>Gelir</option>
              ${banks.length >= 2 ? `<option value="transfer" ${kind === 'transfer' ? 'selected' : ''}>Hesaplar Arası Transfer (Virman)</option>` : ''}
              ${!isEdit && cards.length > 0 ? '<option value="card_expense">Kredi Kartı Harcaması (Kasadan Düşmez)</option>' : ''}
              <option value="upcoming_income" ${kind === 'upcoming_income' ? 'selected' : ''}>Gelecek (Beklenen Gelir)</option>
              <option value="upcoming_expense" ${kind === 'upcoming_expense' ? 'selected' : ''}>Gidecek (Planlı / Sabit Ödeme)</option>
            </select>
          </div>

          <div class="grid grid-cols-3 gap-2.5">
            <div class="col-span-2">
              <label class="block text-xs kf-text-sec mb-1">Tutar (örn: 140+65+30 veya 450/3)</label>
              <input id="qa-amount" type="text" required value="${tx ? tx.amount : ''}" oninput="previewMathInput()" onblur="applyMathInput()" placeholder="0,00" class="w-full px-3.5 py-2.5 text-base font-mono-num font-bold kf-input" />
              <div id="qa-math-preview" class="text-[11px] kf-text-accent font-mono-num mt-1 hidden"></div>
            </div>
            <div>
              <label class="block text-xs kf-text-sec mb-1">Birim</label>
              <select id="qa-curr" class="w-full px-3 py-2.5 text-sm font-semibold kf-input">${buildCurrencyOptionsHTML(tx ? tx.currency : 'TRY')}</select>
            </div>
          </div>

          <!-- TRANSFER (VİRMAN) HESAP SEÇİCİLERİ -->
          <div id="qa-transfer-wrap" class="${kind === 'transfer' ? '' : 'hidden'} p-3.5 rounded-xl kf-subtle space-y-2.5">
            <div class="text-[11px] kf-text-muted">Gelir/gider grafiklerini etkilemeden iki hesabın arasında anında aktarım yapar.</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label class="block text-[11px] kf-text-sec mb-1">Gönderen Hesap (Çıkış)</label>
                <select id="qa-from-bank" class="w-full px-2.5 py-2 text-xs kf-input">
                  ${banks.map((b) => `<option value="${b.id}" ${defaultFromBank === b.id ? 'selected' : ''}>${escapeHTML(b.name)} (${formatMoney(b.balance, b.currency)})</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="block text-[11px] kf-text-sec mb-1">Alıcı Hesap (Giriş)</label>
                <select id="qa-to-bank" class="w-full px-2.5 py-2 text-xs kf-input">
                  ${banks.map((b) => `<option value="${b.id}" ${defaultToBank === b.id ? 'selected' : ''}>${escapeHTML(b.name)} (${formatMoney(b.balance, b.currency)})</option>`).join('')}
                </select>
              </div>
            </div>
          </div>

          <div>
            <label class="block text-xs kf-text-sec mb-1">Başlık / Açıklama</label>
            <input id="qa-title" type="text" ${kind === 'transfer' ? '' : 'required'} value="${tx ? escapeHTML(tx.title) : ''}" placeholder="${kind === 'transfer' ? 'Boş bırakılırsa otomatik hesap adları yazılır' : 'Örn: Kahve, Market, Burs...'}" class="w-full px-3.5 py-2 text-sm kf-input" />
          </div>

          <div class="grid grid-cols-2 gap-2.5">
            <div id="qa-cat-wrap" class="${kind === 'transfer' ? 'hidden' : ''}">
              <label class="block text-xs kf-text-sec mb-1">Kategori</label>
              <select id="qa-cat" class="w-full px-3 py-2 text-sm kf-input">${cats.map((c) => `<option value="${escapeHTML(c)}" ${tx && tx.category === c ? 'selected' : ''}>${escapeHTML(c)}</option>`).join('')}</select>
            </div>
            <div id="qa-date-wrap" class="${kind === 'transfer' ? 'col-span-2' : ''}">
              <label class="block text-xs kf-text-sec mb-1">Tarih</label>
              <input id="qa-date" type="date" required value="${tx ? tx.date : getTodayISO()}" class="w-full px-3 py-2 text-sm kf-input" />
            </div>
          </div>

          <div id="qa-bank-wrap" class="${appState.data.settings.showBankAccounts && banks.length > 0 && kind !== 'transfer' && kind !== 'card_expense' ? '' : 'hidden'}">
            <label class="block text-xs kf-text-sec mb-1">Banka Hesabı</label>
            <select id="qa-bank" class="w-full px-3 py-2 text-sm kf-input">
              <option value="">Hesap Seçme</option>
              ${banks.map((b) => `<option value="${b.id}" ${tx && tx.bankAccountId === b.id ? 'selected' : ''}>${escapeHTML(b.name)} (${formatMoney(b.balance, b.currency)})</option>`).join('')}
            </select>
          </div>

          <div id="qa-card-wrap" class="hidden space-y-2.5 p-3 rounded-xl kf-subtle">
            <div class="grid grid-cols-3 gap-2">
              <div>
                <label class="block text-[11px] kf-text-muted mb-1">Kredi Kartı</label>
                <select id="qa-card-id" class="w-full px-2 py-1.5 text-xs kf-input">${cards.map((c) => `<option value="${c.id}">${escapeHTML(c.name)}</option>`).join('')}</select>
              </div>
              <div>
                <label class="block text-[11px] kf-text-muted mb-1">Taksit</label>
                <select id="qa-card-inst" class="w-full px-2 py-1.5 text-xs kf-input">${[1, 2, 3, 4, 6, 9, 12].map((n) => `<option value="${n}">${n === 1 ? 'Tek Çekim' : n + ' Taksit'}</option>`).join('')}</select>
              </div>
              <div>
                <label class="block text-[11px] kf-text-muted mb-1">Aylık Faiz %</label>
                <input id="qa-card-rate" type="text" value="0" class="w-full px-2 py-1.5 text-xs font-mono-num kf-input" />
              </div>
            </div>
          </div>

          <div id="qa-certainty-wrap" class="${kind === 'upcoming_income' ? '' : 'hidden'}">
            <label class="block text-xs kf-text-sec mb-1">Kesinlik</label>
            <select id="qa-certainty" class="w-full px-3 py-2 text-sm kf-input">
              <option value="kesin" ${!tx || tx.certainty !== 'muhtemel' ? 'selected' : ''}>Kesin (Net Bakiyeye Dahil)</option>
              <option value="muhtemel" ${tx && tx.certainty === 'muhtemel' ? 'selected' : ''}>Muhtemel (Hariç)</option>
            </select>
          </div>

          <div id="qa-subtype-wrap" class="${kind === 'upcoming_expense' ? '' : 'hidden'}">
            <label class="block text-xs kf-text-sec mb-1">Ödeme Türü</label>
            <select id="qa-subtype" class="w-full px-3 py-2 text-sm kf-input">
              <option value="tek_seferlik" ${!tx || tx.expenseSubtype !== 'sabit' ? 'selected' : ''}>Tek Seferlik Planlı</option>
              <option value="sabit" ${tx && tx.expenseSubtype === 'sabit' ? 'selected' : ''}>Tekrarlayan Sabit (Fatura/Kira)</option>
            </select>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div><label class="block text-xs kf-text-sec mb-1">Etiketler</label><input id="qa-tags" type="text" value="${tx ? escapeHTML((tx.tags || []).join(' ')) : ''}" placeholder="#yemek #keyfi" class="w-full px-3 py-2 text-xs kf-input" /></div>
            <div><label class="block text-xs kf-text-sec mb-1">Not</label><input id="qa-note" type="text" value="${tx ? escapeHTML(tx.note || '') : ''}" placeholder="İsteğe bağlı..." class="w-full px-3 py-2 text-xs kf-input" /></div>
          </div>

          <div class="pt-2 flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl text-xs font-semibold kf-btn-ghost">İptal</button>
            <button type="submit" class="px-5 py-2 rounded-xl text-xs font-semibold kf-btn-primary">${isEdit ? 'Güncelle' : 'Kaydet'}</button>
          </div>
        </form>
      </div>
    </div>
  `;
  setTimeout(() => document.getElementById('qa-amount')?.focus(), 30);
}

function onQuickAddKindChange() {
  const kind = document.getElementById('qa-kind').value;
  const isTransfer = kind === 'transfer';
  const list = getCategories(kind.includes('income') ? 'income' : 'expense');

  document.getElementById('qa-cat').innerHTML = list.map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join('');
  document.getElementById('qa-transfer-wrap').classList.toggle('hidden', !isTransfer);
  document.getElementById('qa-cat-wrap').classList.toggle('hidden', isTransfer);
  document.getElementById('qa-date-wrap').classList.toggle('col-span-2', isTransfer);
  document.getElementById('qa-card-wrap').classList.toggle('hidden', kind !== 'card_expense');
  document.getElementById('qa-certainty-wrap').classList.toggle('hidden', kind !== 'upcoming_income');
  document.getElementById('qa-subtype-wrap').classList.toggle('hidden', kind !== 'upcoming_expense');

  const titleInput = document.getElementById('qa-title');
  if (titleInput) {
    titleInput.required = !isTransfer;
    titleInput.placeholder = isTransfer ? 'Boş bırakılırsa otomatik hesap adları yazılır' : 'Örn: Kahve, Market, Burs...';
  }

  const showBank =
    appState.data.settings.showBankAccounts &&
    appState.data.bankAccounts.length > 0 &&
    kind !== 'card_expense' &&
    !isTransfer;
  document.getElementById('qa-bank-wrap').classList.toggle('hidden', !showBank);
}

function previewMathInput() {
  const val = document.getElementById('qa-amount').value;
  const prev = document.getElementById('qa-math-preview');
  const curr = document.getElementById('qa-curr').value;
  if (/[+\-*/()]/.test(val)) {
    const res = evaluateMathExpression(val);
    if (res !== null) {
      prev.textContent = `= ${formatMoney(res, curr, true)}`;
      prev.classList.remove('hidden');
      return;
    }
  }
  prev.classList.add('hidden');
}

function applyMathInput() {
  const el = document.getElementById('qa-amount');
  if (/[+\-*/()]/.test(el.value)) {
    const res = evaluateMathExpression(el.value);
    if (res !== null) {
      el.value = String(res);
      document.getElementById('qa-math-preview').classList.add('hidden');
    }
  }
}

function submitQuickAdd(e, editId) {
  e.preventDefault();
  const amount = evaluateMathExpression(document.getElementById('qa-amount').value);
  const kind = document.getElementById('qa-kind').value;
  let title = document.getElementById('qa-title').value.trim();

  if (!amount || amount <= 0) {
    showToast('Lütfen geçerli bir tutar gir.', 'warning');
    return;
  }

  const currency = document.getElementById('qa-curr').value;
  const date = document.getElementById('qa-date').value || getTodayISO();
  const category = kind === 'transfer' ? 'Transfer' : document.getElementById('qa-cat').value;
  const tags = document
    .getElementById('qa-tags')
    .value.split(/[\s,]+/)
    .map((t) => t.replace(/^#/, '').trim())
    .filter(Boolean);
  const note = document.getElementById('qa-note').value.trim();
  const rateToTRY = getCurrencyRate(currency);

  // Kredi kartı harcaması
  if (kind === 'card_expense') {
    if (!title) {
      showToast('Lütfen harcama başlığı gir.', 'warning');
      return;
    }
    const cardId = document.getElementById('qa-card-id').value;
    const installments = Number(document.getElementById('qa-card-inst').value) || 1;
    const interestRate = parseFloat(document.getElementById('qa-card-rate').value.replace(',', '.')) || 0;
    appState.data.cardExpenses.unshift({
      id: uid(),
      cardId,
      title,
      category,
      date,
      principal: amount * rateToTRY,
      installments,
      paidInstallments: 0,
      interestRate,
      tags,
      note
    });
    persist();
    closeModal();
    showToast('Harcama kredi kartına işlendi.');
    renderApp();
    return;
  }

  // Hesaplar Arası Transfer doğrulaması
  let bankAccountId = document.getElementById('qa-bank')?.value || null;
  let toBankAccountId = null;

  if (kind === 'transfer') {
    bankAccountId = document.getElementById('qa-from-bank')?.value || null;
    toBankAccountId = document.getElementById('qa-to-bank')?.value || null;
    if (!bankAccountId || !toBankAccountId || bankAccountId === toBankAccountId) {
      showToast('Transfer için iki farklı hesap seçmelisin.', 'warning');
      return;
    }
    if (!title) {
      const fromName = appState.data.bankAccounts.find((b) => b.id === bankAccountId)?.name || 'Hesap';
      const toName = appState.data.bankAccounts.find((b) => b.id === toBankAccountId)?.name || 'Hesap';
      title = `${fromName} → ${toName}`;
    }
  } else if (!title) {
    showToast('Lütfen başlık / açıklama gir.', 'warning');
    return;
  }

  if (editId) {
    const idx = appState.data.transactions.findIndex((t) => t.id === editId);
    if (idx !== -1) {
      const oldTx = appState.data.transactions[idx];
      // Eski işlemin banka bakiyesi üzerindeki etkisini tam geri al
      applyTxToBankBalance(oldTx, -1);

      const updatedTx = {
        ...oldTx,
        kind,
        status: kind.startsWith('upcoming') ? 'pending' : 'realized',
        title,
        amount,
        currency,
        rateToTRY,
        date,
        category,
        bankAccountId,
        toBankAccountId,
        tags,
        note,
        certainty: kind === 'upcoming_income' ? document.getElementById('qa-certainty').value : undefined,
        expenseSubtype: kind === 'upcoming_expense' ? document.getElementById('qa-subtype').value : oldTx.expenseSubtype
      };

      appState.data.transactions[idx] = updatedTx;
      // Yeni işlemin banka bakiyesi üzerindeki etkisini uygula
      applyTxToBankBalance(updatedTx, 1);
    }
    showToast('İşlem güncellendi.');
  } else {
    const newTx = {
      id: uid(),
      kind,
      status: kind.startsWith('upcoming') ? 'pending' : 'realized',
      title,
      amount,
      currency,
      rateToTRY,
      date,
      category,
      bankAccountId,
      toBankAccountId,
      tags,
      note,
      certainty: kind === 'upcoming_income' ? document.getElementById('qa-certainty').value : undefined,
      expenseSubtype: kind === 'upcoming_expense' ? document.getElementById('qa-subtype').value : undefined
    };
    appState.data.transactions.unshift(newTx);
    applyTxToBankBalance(newTx, 1);
    showToast(kind === 'transfer' ? 'Hesaplar arası transfer tamamlandı.' : 'İşlem kaydedildi.');
  }

  persist();
  closeModal();
  renderApp();
}

function deleteTx(id) {
  const tx = appState.data.transactions.find((t) => t.id === id);
  if (!tx) return;
  pushUndoSnapshot();
  applyTxToBankBalance(tx, -1);
  appState.data.transactions = appState.data.transactions.filter((t) => t.id !== id);
  persist();
  renderApp();
  showToast('İşlem silindi.', 'info', { allowUndo: true });
}