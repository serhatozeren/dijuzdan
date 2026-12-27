// =============================================================================
// DiJüzdan v1.6.3 — Kredi Kartları Modülü (cards.js)
// 18 Gradient Kart Teması, Canlı Önizleme, Faizli Taksit Hesaplama,
// Ekstre Ödeme + Dönem Kapatma & Taksit İlerletme ve Geri Al (Undo) Desteği
// =============================================================================

// Tek bir kart harcamasının anapara, faiz, aylık taksit ve kalan borç hesabı
function computeCardExpenseTotals(exp) {
  const principal = Number(exp.principal) || 0;
  const inst = Math.max(1, Number(exp.installments) || 1);
  const paidInst = Math.min(inst, Math.max(0, Number(exp.paidInstallments) || 0));
  const rate = Math.max(0, Number(exp.interestRate) || 0);

  const totalInterest = Math.round(principal * (rate / 100) * inst * 100) / 100;
  const totalWithInterest = Math.round((principal + totalInterest) * 100) / 100;
  const monthlyTotal = Math.round((totalWithInterest / inst) * 100) / 100;
  const monthlyPrincipal = Math.round((principal / inst) * 100) / 100;
  const monthlyInterest = Math.round((totalInterest / inst) * 100) / 100;
  const remainingInst = Math.max(0, inst - paidInst);
  const remainingTotal = Math.round(monthlyTotal * remainingInst * 100) / 100;
  const isClosed = remainingInst === 0;

  return {
    principal,
    inst,
    paidInst,
    remainingInst,
    rate,
    totalInterest,
    totalWithInterest,
    monthlyTotal,
    monthlyPrincipal,
    monthlyInterest,
    remainingTotal,
    isClosed
  };
}

// Kredi kartının toplam kullanılan limit, kalan limit ve bu dönem borcu hesabı
function getDefaultMinPaymentRate(limit) {
  const lim = Number(limit) || 0;
  if (lim > 200000) return 40;
  if (lim > 100000) return 30;
  return 20;
}

function getCardMinPaymentRate(card) {
  const custom = Number(card?.minPaymentRate);
  if (Number.isFinite(custom) && custom > 0 && custom <= 100) return custom;
  return getDefaultMinPaymentRate(card?.limit);
}

function computeCardStats(card) {
  const exps = appState.data.cardExpenses.filter((e) => e.cardId === card.id);
  let rawUsedLimit = 0;
  let currentPeriodPrincipal = 0;
  let currentPeriodInterest = 0;
  let activeCount = 0;

  exps.forEach((e) => {
    const calc = computeCardExpenseTotals(e);
    if (!calc.isClosed) {
      activeCount++;
      rawUsedLimit += calc.remainingTotal;
      currentPeriodPrincipal += calc.monthlyPrincipal;
      currentPeriodInterest += calc.monthlyInterest;
    }
  });

  const paid = Math.max(0, Number(card.paidAmount) || 0);
  const netUsedLimit = Math.max(0, Math.round((rawUsedLimit - paid) * 100) / 100);
  const availableLimit = Math.max(0, Math.round(((Number(card.limit) || 0) - netUsedLimit) * 100) / 100);
  const rawPeriodDue = Math.round((currentPeriodPrincipal + currentPeriodInterest) * 100) / 100;
  const periodDueTotal = Math.max(0, Math.round((rawPeriodDue - paid) * 100) / 100);

  // Yapılan kısmi/asgari ödeme önce dönemin taksit faizinden düşer
  const remainingPeriodInterest = Math.max(
    0,
    Math.round((currentPeriodInterest - paid) * 100) / 100
  );

  const minPaymentRate = getCardMinPaymentRate(card);
  const baseMinAmount = Math.round(rawPeriodDue * (minPaymentRate / 100) * 100) / 100;
  const currentMonthKey = getMonthKey(getTodayISO());
  const isMinPaidThisMonth =
    periodDueTotal <= 0 ||
    card.minPaidMonth === currentMonthKey ||
    (baseMinAmount > 0 && paid >= baseMinAmount - 0.01);
  const minPaymentAmount = isMinPaidThisMonth
    ? 0
    : Math.max(0, Math.round((baseMinAmount - paid) * 100) / 100);

  // Asgari ödendi ve kalan borç varsa bir sonraki döneme işleyecek tahmini akdi faiz
  const cardInterestRate = Math.max(0, Number(card.interestRate) || 0);
  const estimatedCarryInterest =
    isMinPaidThisMonth && periodDueTotal > 0 && cardInterestRate > 0
      ? Math.round(periodDueTotal * (cardInterestRate / 100) * 100) / 100
      : 0;

  const canResetMinPaid =
    periodDueTotal > 0 &&
    card.minPaidMonth === currentMonthKey &&
    !(baseMinAmount > 0 && paid >= baseMinAmount - 0.01);

  return {
    exps,
    activeCount,
    rawUsedLimit: Math.round(rawUsedLimit * 100) / 100,
    usedLimit: netUsedLimit,
    availableLimit,
    usagePct: card.limit > 0 ? Math.min(100, Math.round((netUsedLimit / card.limit) * 100)) : 0,
    currentPeriodPrincipal,
    currentPeriodInterest: remainingPeriodInterest,
    periodDueTotal,
    minPaymentRate,
    minPaymentAmount,
    isMinPaidThisMonth,
    canResetMinPaid,
    estimatedCarryInterest
  };
}

// =============================================================================
// KREDİ KARTLARI SEKMESİ ANA RENDER
// =============================================================================
function renderCreditCards(container) {
  const cards = appState.data.creditCards;
  if (!appState.selectedCardId && cards.length > 0) appState.selectedCardId = cards[0].id;
  if (appState.selectedCardId && !cards.some((c) => c.id === appState.selectedCardId)) {
    appState.selectedCardId = cards[0]?.id || null;
  }

  let totalLimit = 0;
  let totalUsed = 0;
  let totalPeriodDue = 0;
  const statsMap = {};

  cards.forEach((c) => {
    const st = computeCardStats(c);
    statsMap[c.id] = st;
    totalLimit += Number(c.limit) || 0;
    totalUsed += st.usedLimit;
    totalPeriodDue += st.periodDueTotal;
  });

  const totalAvailable = Math.max(0, totalLimit - totalUsed);
  const activeCard = cards.find((c) => c.id === appState.selectedCardId);
  const activeStats = activeCard ? statsMap[activeCard.id] : null;
  const activeInstallments = activeStats
    ? activeStats.exps.filter((e) => e.installments > 1 && computeCardExpenseTotals(e).remainingInst > 0)
    : [];

  container.innerHTML = `
    <div class="space-y-6">
      <!-- ÜST ÖZET KARTLARI -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="kf-card p-4">
          <div class="text-xs kf-text-muted">Toplam Kart Limiti</div>
          <div class="text-xl font-bold font-mono-num mt-1">${fmtDisplay(totalLimit)}</div>
        </div>
        <div class="kf-card p-4">
          <div class="text-xs kf-text-muted">Toplam Kullanılan Limit</div>
          <div class="text-xl font-bold font-mono-num kf-text-amber mt-1">${fmtDisplay(totalUsed)}</div>
        </div>
        <div class="kf-card p-4">
          <div class="text-xs kf-text-muted">Toplam Kalan Limit</div>
          <div class="text-xl font-bold font-mono-num kf-text-emerald mt-1">${fmtDisplay(totalAvailable)}</div>
        </div>
        <div class="kf-card p-4">
          <div class="text-xs kf-text-muted">Bu Dönem Tahmini Borç</div>
          <div class="text-xl font-bold font-mono-num kf-text-danger mt-1">${fmtDisplay(totalPeriodDue)}</div>
        </div>
      </div>

      <!-- BAŞLIK VE YENİ KART BUTONU -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 class="font-semibold text-base">Kayıtlı Kredi Kartlarım (${cards.length})</h3>
          <p class="text-xs kf-text-muted">Kart harcamaları anlık nakit kasandan düşmez; ekstre ödediğinde seçtiğin hesaptan düşülür.</p>
        </div>
        <button onclick="openCreditCardModal()" class="px-4 py-2.5 rounded-xl kf-btn-primary text-xs font-semibold flex items-center gap-1.5">
          <i data-lucide="plus" class="w-4 h-4"></i> Yeni Kredi Kartı Ekle
        </button>
      </div>

      ${cards.length === 0 ? `
        <div class="kf-card p-10 text-center">
          <p class="text-sm kf-text-muted mb-3">Henüz kredi kartı eklemedin.</p>
          <button onclick="openCreditCardModal()" class="px-4 py-2 rounded-xl kf-btn-primary text-xs font-semibold">+ İlk Kartını Ekle</button>
        </div>
      ` : `
        <!-- KART LİSTESİ -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
          ${cards.map((card, cardIdx) => {
            const st = statsMap[card.id];
            const isSel = card.id === appState.selectedCardId;
            const isFirst = cardIdx === 0;
            const isLast = cardIdx === cards.length - 1;
            const daysToStatement = getDaysUntilDayOfMonth(card.statementDay);
            const daysToDue = getDaysUntilDayOfMonth(card.dueDay);

            return `
              <div
                draggable="true"
                data-card-id="${card.id}"
                data-selected="${isSel ? '1' : '0'}"
                onclick="selectCreditCard('${card.id}')"
                ondragstart="onCardDragStart(event, '${card.id}')"
                ondragover="onCardDragOver(event)"
                ondragleave="onCardDragLeave(event)"
                ondrop="onCardDrop(event, '${card.id}')"
                ondragend="onCardDragEnd(event)"
                class="kf-card p-5 cursor-pointer sm:cursor-grab active:cursor-grabbing transition-all"
                style="${isSel ? 'outline: 2px solid var(--accent-primary);' : ''}"
                title="Sıralamak için sürükleyip başka bir kartın üzerine bırak"
              >
                <!-- GÖRSEL KART TASARIMI -->
                <div class="rounded-xl p-4 text-white mb-4 shadow-md" style="background: ${getCardGradient(card.theme)};">
                  <div class="flex items-start justify-between gap-2">
                    <div class="flex items-start gap-2 min-w-0">
                      ${cards.length >= 2 ? `<i data-lucide="grip-vertical" class="hidden sm:block w-4 h-4 mt-1 opacity-65 shrink-0"></i>` : ''}
                      <div class="min-w-0">
                        <div class="text-[11px] uppercase tracking-wider opacity-75 truncate">${escapeHTML(card.bankName || 'Kredi Kartı')}</div>
                        <div class="font-bold text-lg mt-0.5 truncate">${escapeHTML(card.name)}</div>
                      </div>
                    </div>
                    <div class="flex items-start gap-2 shrink-0">
                      ${cards.length >= 2 ? `
                        <div class="flex sm:hidden items-center gap-0.5" onclick="event.stopPropagation()">
                          <button type="button" onclick="moveCreditCard('${card.id}', -1)" ${isFirst ? 'disabled' : ''} class="p-1 rounded-lg bg-white/15 hover:bg-white/25 disabled:opacity-30" title="Önceye Taşı"><i data-lucide="chevron-left" class="w-3.5 h-3.5"></i></button>
                          <button type="button" onclick="moveCreditCard('${card.id}', 1)" ${isLast ? 'disabled' : ''} class="p-1 rounded-lg bg-white/15 hover:bg-white/25 disabled:opacity-30" title="Sonraya Taşı"><i data-lucide="chevron-right" class="w-3.5 h-3.5"></i></button>
                        </div>
                      ` : ''}
                      <div class="text-right text-xs">
                        <div class="opacity-80">Akdi Faiz: <strong>%${formatPercentTR(card.interestRate)}</strong></div>
                        <div class="opacity-80">Taksit Faiz: <strong>%${formatPercentTR(card.installmentInterestRate)}</strong></div>
                      </div>
                    </div>
                  </div>
                  <div class="mt-4">
                    <div class="flex justify-between text-xs mb-1">
                      <span>Kullanılan: <strong class="font-mono-num">${fmtDisplay(st.usedLimit)}</strong></span>
                      <span>Limit: <strong class="font-mono-num">${fmtDisplay(card.limit)}</strong></span>
                    </div>
                    <div class="w-full h-2 rounded-full bg-white/20 overflow-hidden">
                      <div class="h-full rounded-full bg-white" style="width: ${st.usagePct}%"></div>
                    </div>
                    <div class="flex justify-between text-[11px] mt-1.5 opacity-85">
                      <span>Kalan Limit: <strong class="font-mono-num">${fmtDisplay(st.availableLimit)}</strong></span>
                      <span>%${st.usagePct} dolu</span>
                    </div>
                  </div>
                </div>

                <!-- EKSTRE & DÖNEM BİLGİLERİ -->
                <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs mb-4">
                  <div class="p-2.5 rounded-xl kf-subtle">
                    <div class="kf-text-muted text-[11px]">Ekstre Kesim</div>
                    <div class="font-semibold mt-0.5">Her ayın ${card.statementDay}'i</div>
                    <div class="text-[10px] kf-text-accent">Ekstreye ${daysToStatement} gün</div>
                  </div>
                  <div class="p-2.5 rounded-xl kf-subtle">
                    <div class="kf-text-muted text-[11px]">Son Ödeme</div>
                    <div class="font-semibold mt-0.5">Her ayın ${card.dueDay}'i</div>
                    <div class="text-[10px] ${daysToDue <= 3 && st.periodDueTotal > 0 && !st.isMinPaidThisMonth ? 'kf-text-danger font-semibold' : st.isMinPaidThisMonth && st.periodDueTotal > 0 ? 'kf-text-emerald font-semibold' : 'kf-text-amber'}">
                      ${st.isMinPaidThisMonth && st.periodDueTotal > 0 ? '✓ Asgari ödendi' : `Son ödemeye ${daysToDue} gün`}
                    </div>
                  </div>
                  <div class="p-2.5 rounded-xl kf-subtle col-span-2 sm:col-span-1">
                    <div class="kf-text-muted text-[11px]">Dönem Sonu Borç</div>
                    <div class="font-bold font-mono-num kf-text-danger mt-0.5">${fmtDisplay(st.periodDueTotal)}</div>
                    ${st.periodDueTotal > 0
                      ? st.isMinPaidThisMonth
                        ? `<div class="text-[10px] kf-text-emerald font-semibold mt-0.5">✓ Bu ay asgari ödendi</div>`
                        : `<div class="text-[10px] kf-text-sec mt-0.5">Asgari (%${formatPercentTR(st.minPaymentRate)}): <strong class="font-mono-num">${fmtDisplay(st.minPaymentAmount)}</strong></div>`
                      : '<div class="text-[10px] kf-text-emerald mt-0.5">Dönem borcu yok</div>'}
                    ${st.currentPeriodInterest > 0
                      ? `<div class="text-[10px] kf-text-muted">Taksit Faizi: ${fmtDisplay(st.currentPeriodInterest)}</div>`
                      : st.estimatedCarryInterest > 0
                      ? `<div class="text-[10px] kf-text-amber">Devir Faizi (%${formatPercentTR(card.interestRate)}): ~${fmtDisplay(st.estimatedCarryInterest)}</div>`
                      : ''}
                  </div>
                </div>

                <!-- KART AKSİYONLARI (MOBİLDE DENGELİ 2 SATIR, MASAÜSTÜNDE TEK SATIR) -->
                <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2" onclick="event.stopPropagation()">
                  <div class="grid grid-cols-2 sm:flex sm:items-center gap-2">
                    <button onclick="openCardExpenseModal('${card.id}')" class="px-3 py-2 sm:py-1.5 rounded-xl kf-btn-primary text-xs font-semibold text-center">+ Harcama</button>
                    <button onclick="openPayCardModal('${card.id}')" class="px-3 py-2 sm:py-1.5 rounded-xl text-xs font-semibold text-white text-center" style="background-color: var(--accent-emerald);">Ekstreyi Öde</button>
                  </div>
                  <div class="grid grid-cols-3 sm:flex sm:items-center gap-1.5">
                    <button onclick="exportCreditCardDueToICS('${card.id}')" class="px-2.5 py-1.5 rounded-xl text-xs kf-btn-ghost text-center" title="Son Ödeme Gününü Takvime (.ics) Aktar">Takvim</button>
                    <button onclick="openCreditCardModal('${card.id}')" class="px-2.5 py-1.5 rounded-xl text-xs kf-btn-ghost text-center">Düzenle</button>
                    <button onclick="deleteCreditCard('${card.id}')" class="px-2.5 py-1.5 rounded-xl text-xs kf-badge-danger text-center">Sil</button>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <!-- SEÇİLİ KARTIN HARCAMA & TAKSİT DÖKÜMÜ -->
        ${activeCard ? `
          <div class="kf-card overflow-hidden">
            <div class="p-4 border-b kf-divider flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 class="font-semibold text-sm">${escapeHTML(activeCard.name)} — Detay Dökümü</h4>
                <p class="text-xs kf-text-muted">Bu karta ait tüm harcamalar ve aktif taksit planı</p>
              </div>
              <div class="flex items-center p-1 rounded-xl kf-subtle text-xs font-medium">
                <button onclick="setCardSubTab('expenses')" class="px-3 py-1.5 rounded-lg" style="${appState.cardSubTab === 'expenses' ? 'background: var(--accent-primary); color: #fff;' : 'color: var(--text-secondary);'}">
                  Kart Harcamaları (${activeStats.exps.length})
                </button>
                <button onclick="setCardSubTab('installments')" class="px-3 py-1.5 rounded-lg" style="${appState.cardSubTab === 'installments' ? 'background: var(--accent-primary); color: #fff;' : 'color: var(--text-secondary);'}">
                  Aktif Taksitler (${activeInstallments.length})
                </button>
              </div>
            </div>

            ${appState.cardSubTab === 'expenses' ? `
              ${activeStats.exps.length === 0 ? '<div class="p-8 text-center text-sm kf-text-muted">Bu kartta henüz harcama yok.</div>' : `
                <div class="divide-y kf-divider">
                  ${[...activeStats.exps].sort((a, b) => (a.date < b.date ? 1 : -1)).map((exp) => {
                    const c = computeCardExpenseTotals(exp);
                    return `
                      <div class="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${c.isClosed ? 'opacity-60' : ''}">
                        <div>
                          <div class="font-medium text-sm flex items-center gap-2 flex-wrap">
                            <span class="${c.isClosed ? 'line-through' : ''}">${escapeHTML(exp.title)}</span>
                            <span class="text-[11px] px-2 py-0.5 rounded-md kf-subtle kf-text-sec">${escapeHTML(exp.category)}</span>
                            ${c.isClosed
                              ? '<span class="text-[11px] px-2 py-0.5 rounded-md kf-badge-emerald font-semibold">Ödendi / Kapandı</span>'
                              : c.inst > 1
                              ? `<span class="text-[11px] px-2 py-0.5 rounded-md kf-badge-accent font-mono-num font-semibold">${c.paidInst + 1}/${c.inst} Taksit</span>`
                              : '<span class="text-[11px] px-2 py-0.5 rounded-md kf-subtle kf-text-muted">Tek Çekim</span>'
                            }
                          </div>
                          <div class="text-xs kf-text-muted mt-1">
                            ${formatDateTR(exp.date)} • Anapara: ${fmtDisplay(c.principal)} ${c.totalInterest > 0 ? `• Faiz (%${formatPercentTR(c.rate)}): +${fmtDisplay(c.totalInterest)}` : '• Faizsiz'}
                          </div>
                        </div>
                        <div class="flex items-center justify-between sm:justify-end gap-3">
                          <div class="text-right">
                            <div class="font-mono-num font-bold text-sm ${c.isClosed ? 'kf-text-emerald' : 'kf-text-danger'}">${fmtDisplay(c.totalWithInterest)}</div>
                            ${c.inst > 1 ? `<div class="text-[11px] font-mono-num kf-text-muted">${fmtDisplay(c.monthlyTotal)} / ay</div>` : ''}
                          </div>
                          <div class="flex items-center gap-1.5 shrink-0">
                            <button onclick="openCardExpenseModal('${exp.cardId}', '${exp.id}')" class="px-2.5 py-1.5 rounded-lg text-xs kf-btn-ghost">Düzenle</button>
                            <button onclick="deleteCardExpense('${exp.id}')" class="px-2.5 py-1.5 rounded-lg text-xs kf-badge-danger">Sil</button>
                          </div>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              `}
            ` : `
              ${activeInstallments.length === 0 ? '<div class="p-8 text-center text-sm kf-text-muted">Bu kartta aktif taksitli harcama yok.</div>' : `
                <div class="divide-y kf-divider">
                  ${activeInstallments.map((exp) => {
                    const c = computeCardExpenseTotals(exp);
                    const progPct = Math.round((c.paidInst / c.inst) * 100);
                    return `
                      <div class="p-4 space-y-2">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div class="font-semibold text-sm">${escapeHTML(exp.title)}</div>
                            <div class="text-xs kf-text-muted">
                              Aylık Taksit: <strong class="font-mono-num">${fmtDisplay(c.monthlyTotal)}</strong>
                              (Anapara ${fmtDisplay(c.monthlyPrincipal)} + Faiz ${fmtDisplay(c.monthlyInterest)})
                            </div>
                          </div>
                          <div class="flex items-center gap-2.5">
                            <div class="text-right">
                              <div class="text-xs font-mono-num font-bold kf-text-danger">Kalan: ${fmtDisplay(c.remainingTotal)}</div>
                              <div class="text-[11px] kf-text-muted">${c.remainingInst} taksit kaldı (${c.paidInst}/${c.inst} ödendi)</div>
                            </div>
                            <button onclick="openCardExpenseModal('${exp.cardId}', '${exp.id}')" class="px-2.5 py-1.5 rounded-lg text-xs kf-btn-ghost shrink-0">Düzenle</button>
                          </div>
                        </div>
                        <div class="w-full h-1.5 rounded-full overflow-hidden" style="background: var(--bg-subtle)">
                          <div class="h-full rounded-full" style="width:${progPct}%; background: var(--accent-primary)"></div>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              `}
            `}
          </div>
        ` : ''}
      `}
    </div>
  `;
}

function selectCreditCard(id) {
  appState.selectedCardId = id;
  renderApp();
}

function setCardSubTab(tab) {
  appState.cardSubTab = tab;
  renderApp();
}

// =============================================================================
// KART EKLEME / DÜZENLEME MODALI (18 RENK TEMASI + CANLI ÖNİZLEME)
// =============================================================================
function openCreditCardModal(editId = null) {
  const card = editId ? appState.data.creditCards.find((c) => c.id === editId) : null;
  const initialTheme = card?.theme || 'emerald';
  const initialMinRate = card ? getCardMinPaymentRate(card) : getDefaultMinPaymentRate(30000);
  const root = document.getElementById('modal-root');

  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div class="w-full max-w-lg kf-card p-6 shadow-2xl my-auto">
        <div class="flex items-center justify-between mb-4">
          <h3 class="font-bold text-lg">${card ? 'Kredi Kartını Düzenle' : 'Yeni Kredi Kartı Ekle'}</h3>
          <button onclick="closeModal()" class="p-1.5 kf-text-muted">✕</button>
        </div>

        <!-- CANLI KART ÖNİZLEMESİ -->
        <div id="cc-live-preview" class="rounded-xl p-4 text-white mb-4 shadow-md transition-all" style="background: ${getCardGradient(initialTheme)};">
          <div class="flex items-start justify-between">
            <div>
              <div id="cc-prev-bank" class="text-[10px] uppercase tracking-wider opacity-75">${escapeHTML(card?.bankName || 'BANKA ADI')}</div>
              <div id="cc-prev-name" class="font-bold text-base mt-0.5">${escapeHTML(card?.name || 'Yeni Kredi Kartım')}</div>
            </div>
            <span id="cc-prev-theme-name" class="text-[10px] bg-white/20 px-2 py-0.5 rounded-full font-medium">${CARD_THEMES.find((t) => t.id === initialTheme)?.name || ''}</span>
          </div>
          <div class="mt-4 flex justify-between items-end text-xs">
            <div>
              <div class="opacity-70 text-[10px]">Limit</div>
              <div id="cc-prev-limit" class="font-mono-num font-bold">${fmtDisplay(card ? card.limit : 30000)}</div>
            </div>
            <div class="text-right text-[10px] opacity-80">
              <div>Ekstre: <span id="cc-prev-stmt">${card ? card.statementDay : 15}</span> • Son Ödeme: <span id="cc-prev-due">${card ? card.dueDay : 25}</span></div>
            </div>
          </div>
        </div>

        <form onsubmit="saveCreditCard(event, '${editId || ''}')" class="space-y-3">
          <input type="hidden" id="cc-theme" value="${initialTheme}" />

          <div>
            <label class="block text-xs kf-text-sec mb-1.5">Kart Rengi (18 Tema)</label>
            <div class="flex flex-wrap gap-2">
              ${CARD_THEMES.map((t) => `
                <button
                  type="button"
                  onclick="pickCardTheme('${t.id}')"
                  data-swatch="${t.id}"
                  title="${t.name}"
                  class="w-7 h-7 rounded-full transition-transform hover:scale-110"
                  style="background: linear-gradient(135deg, ${t.c1}, ${t.c2}); ${t.id === initialTheme ? 'outline: 2px solid var(--accent-primary); outline-offset: 2px; transform: scale(1.1);' : ''}"
                ></button>
              `).join('')}
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="block text-xs kf-text-sec mb-1">Kart Adı</label>
              <input id="cc-name" type="text" required oninput="syncCardPreview()" value="${card ? escapeHTML(card.name) : ''}" placeholder="Örn: Bonus, Axess" class="w-full px-3 py-2 text-sm kf-input" />
            </div>
            <div>
              <label class="block text-xs kf-text-sec mb-1">Banka Adı</label>
              <input id="cc-bank" type="text" oninput="syncCardPreview()" value="${card ? escapeHTML(card.bankName || '') : ''}" placeholder="Örn: Garanti BBVA" class="w-full px-3 py-2 text-sm kf-input" />
            </div>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label class="block text-xs kf-text-sec mb-1">Limit (₺)</label>
              <input id="cc-limit" type="text" required oninput="syncCardPreview(true)" value="${card ? card.limit : '30000'}" class="w-full px-2.5 py-2 text-sm font-mono-num kf-input" />
            </div>
            <div>
              <label class="block text-xs kf-text-sec mb-1">Asgari %</label>
              <input id="cc-min-rate" type="text" required value="${initialMinRate}" data-manual="${card ? '1' : '0'}" oninput="this.dataset.manual='1'" class="w-full px-2.5 py-2 text-sm font-mono-num kf-input" title="100 bin ₺ altı %20, 100-200 bin ₺ %30, üstü %40" />
            </div>
            <div>
              <label class="block text-xs kf-text-sec mb-1">Akdi Faiz %</label>
              <input id="cc-int" type="text" value="${card ? card.interestRate : '4.25'}" class="w-full px-2.5 py-2 text-sm font-mono-num kf-input" />
            </div>
            <div>
              <label class="block text-xs kf-text-sec mb-1">Taksit Faiz %</label>
              <input id="cc-inst-int" type="text" value="${card ? card.installmentInterestRate : '3.49'}" class="w-full px-2.5 py-2 text-sm font-mono-num kf-input" />
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="block text-xs kf-text-sec mb-1">Ekstre Kesim Günü (1-31)</label>
              <input id="cc-stmt" type="number" min="1" max="31" required oninput="syncCardPreview()" value="${card ? card.statementDay : '15'}" class="w-full px-3 py-2 text-sm font-mono-num kf-input" />
            </div>
            <div>
              <label class="block text-xs kf-text-sec mb-1">Son Ödeme Günü (1-31)</label>
              <input id="cc-due" type="number" min="1" max="31" required oninput="syncCardPreview()" value="${card ? card.dueDay : '25'}" class="w-full px-3 py-2 text-sm font-mono-num kf-input" />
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

function pickCardTheme(themeId) {
  document.getElementById('cc-theme').value = themeId;
  document.getElementById('cc-live-preview').style.background = getCardGradient(themeId);
  const t = CARD_THEMES.find((x) => x.id === themeId);
  if (t) document.getElementById('cc-prev-theme-name').textContent = t.name;
  document.querySelectorAll('[data-swatch]').forEach((btn) => {
    const active = btn.dataset.swatch === themeId;
    btn.style.outline = active ? '2px solid var(--accent-primary)' : 'none';
    btn.style.outlineOffset = active ? '2px' : '0';
    btn.style.transform = active ? 'scale(1.12)' : 'scale(1)';
  });
}

function syncCardPreview(fromLimitInput = false) {
  const name = document.getElementById('cc-name')?.value.trim() || 'Yeni Kredi Kartım';
  const bank = document.getElementById('cc-bank')?.value.trim() || 'BANKA ADI';
  const lim = evaluateMathExpression(document.getElementById('cc-limit')?.value) || 0;
  const stmt = document.getElementById('cc-stmt')?.value || '15';
  const due = document.getElementById('cc-due')?.value || '25';
  if (fromLimitInput) {
    const minRateEl = document.getElementById('cc-min-rate');
    if (minRateEl && minRateEl.dataset.manual !== '1') {
      minRateEl.value = String(getDefaultMinPaymentRate(lim));
    }
  }
  document.getElementById('cc-prev-name').textContent = name;
  document.getElementById('cc-prev-bank').textContent = bank;
  document.getElementById('cc-prev-limit').textContent = fmtDisplay(lim);
  document.getElementById('cc-prev-stmt').textContent = stmt;
  document.getElementById('cc-prev-due').textContent = due;
}

function saveCreditCard(e, editId) {
  e.preventDefault();
  const name = document.getElementById('cc-name').value.trim();
  const bankName = document.getElementById('cc-bank').value.trim();
  const limit = evaluateMathExpression(document.getElementById('cc-limit').value) || 0;
  const theme = document.getElementById('cc-theme').value;
  const parsedMinRate = parseFloat(String(document.getElementById('cc-min-rate')?.value || '').replace(',', '.'));
  const minPaymentRate =
    Number.isFinite(parsedMinRate) && parsedMinRate > 0 && parsedMinRate <= 100
      ? parsedMinRate
      : getDefaultMinPaymentRate(limit);
  const interestRate = parseFloat(document.getElementById('cc-int').value.replace(',', '.')) || 0;
  const installmentInterestRate = parseFloat(document.getElementById('cc-inst-int').value.replace(',', '.')) || 0;
  const statementDay = Math.min(31, Math.max(1, Number(document.getElementById('cc-stmt').value) || 15));
  const dueDay = Math.min(31, Math.max(1, Number(document.getElementById('cc-due').value) || 25));

  if (editId) {
    const c = appState.data.creditCards.find((x) => x.id === editId);
    if (c) Object.assign(c, { name, bankName, limit, theme, minPaymentRate, interestRate, installmentInterestRate, statementDay, dueDay });
    showToast('Kredi kartı güncellendi.');
  } else {
    const newId = uid();
    appState.data.creditCards.push({
      id: newId,
      name,
      bankName,
      limit,
      theme,
      minPaymentRate,
      interestRate,
      installmentInterestRate,
      statementDay,
      dueDay,
      paidAmount: 0
    });
    appState.selectedCardId = newId;
    showToast('Kredi kartı eklendi.');
  }
  persist();
  closeModal();
  renderApp();
}

function deleteCreditCard(id) {
  const targetCard = appState.data.creditCards.find((c) => c.id === id);
  if (!targetCard) return;
  const relatedExpenses = appState.data.cardExpenses.filter((e) => e.cardId === id);
  showConfirmModal({
    title: 'Kredi Kartını Sil?',
    message: 'Bu kart ve karta ait harcama kayıtları silinecek.',
    confirmText: 'Sil',
    onConfirm: () => {
      pushUndoSnapshot();
      if (typeof recordRecentlyDeleted === 'function') {
        recordRecentlyDeleted({
          entityType: 'card',
          typeLabel: 'Kredi Kartı',
          title: targetCard.name,
          subtitle: `${targetCard.bankName || 'Kart'} • ${relatedExpenses.length} harcama kaydı`,
          amountText: fmtDisplay(Number(targetCard.limit) || 0, true),
          cardPayload: JSON.parse(JSON.stringify(targetCard)),
          relatedExpenses: JSON.parse(JSON.stringify(relatedExpenses))
        });
      }
      appState.data.creditCards = appState.data.creditCards.filter((c) => c.id !== id);
      appState.data.cardExpenses = appState.data.cardExpenses.filter((e) => e.cardId !== id);
      if (appState.data.settings.lastSelectedCardId === id) {
        appState.data.settings.lastSelectedCardId = appState.data.creditCards[0]?.id || null;
      }
      persist();
      renderApp();
      showToast('Kredi kartı silindi.', 'info', { allowUndo: true });
    }
  });
}

// =============================================================================
// KART HARCAMASI EKLEME / DÜZENLEME MODALI (TEK ÇEKİM + TAKSİT + KART DEĞİŞİMİ)
// =============================================================================
function openCardExpenseModal(cardId, editId = null) {
  const exp = editId ? appState.data.cardExpenses.find((e) => e.id === editId) : null;
  const isEdit = Boolean(exp);
  const cards = appState.data.creditCards || [];
  const effectiveCardId = exp?.cardId || cardId;
  const card = cards.find((c) => c.id === effectiveCardId);
  if (!card) return;

  const baseCats = getCategories('expense');
  const cats = exp?.category && !baseCats.includes(exp.category) ? [exp.category, ...baseCats] : baseCats;
  const isInst = isEdit ? (Number(exp.installments) || 1) > 1 : false;
  const currentInst = isInst ? Number(exp.installments) || 2 : 2;
  const instOptions = Array.from(new Set([2, 3, 4, 6, 9, 12, ...(isInst ? [currentInst] : [])])).sort((a, b) => a - b);
  const root = document.getElementById('modal-root');

  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div class="w-full max-w-md kf-card p-6 shadow-2xl my-auto">
        <div class="flex items-center justify-between mb-4">
          <h3 class="font-bold text-lg">${isEdit ? 'Kart Harcamasını Düzenle' : `${escapeHTML(card.name)} — Harcama Ekle`}</h3>
          <button onclick="closeModal()" class="p-1.5 kf-text-muted">✕</button>
        </div>
        <form onsubmit="saveCardExpense(event, '${effectiveCardId}', '${editId || ''}')" class="space-y-3.5">
          ${isEdit && cards.length > 1 ? `
            <div>
              <label class="block text-xs kf-text-sec mb-1">Kredi Kartı</label>
              <select id="ce-card-id" class="w-full px-3 py-2 text-sm kf-input">
                ${cards.map((c) => `<option value="${c.id}" ${c.id === effectiveCardId ? 'selected' : ''}>${escapeHTML(c.name)}</option>`).join('')}
              </select>
            </div>
          ` : ''}
          <div>
            <label class="block text-xs kf-text-sec mb-1">Açıklama</label>
            <input id="ce-title" type="text" required value="${exp ? escapeHTML(exp.title) : ''}" placeholder="Örn: Market, Kahve, Kulaklık..." class="w-full px-3.5 py-2 text-sm kf-input" />
          </div>
          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="block text-xs kf-text-sec mb-1">Tutar (₺) — Hesap Makinesi</label>
              <input id="ce-amount" type="text" required value="${exp ? exp.principal : ''}" oninput="previewCardExpCalc()" placeholder="1500+300" class="w-full px-3 py-2 text-sm font-mono-num font-bold kf-input" />
            </div>
            <div>
              <label class="block text-xs kf-text-sec mb-1">Tarih</label>
              <input id="ce-date" type="date" required value="${exp ? exp.date : getTodayISO()}" class="w-full px-3 py-2 text-sm kf-input" />
            </div>
          </div>
          <div>
            <label class="block text-xs kf-text-sec mb-1">Kategori</label>
            <select id="ce-cat" class="w-full px-3 py-2 text-sm kf-input">${cats.map((c) => `<option value="${escapeHTML(c)}" ${exp && exp.category === c ? 'selected' : ''}>${escapeHTML(c)}</option>`).join('')}</select>
          </div>

          <div class="p-3 rounded-xl kf-subtle space-y-3">
            <label class="flex items-center gap-2.5 cursor-pointer select-none">
              <input id="ce-is-inst" type="checkbox" ${isInst ? 'checked' : ''} onchange="toggleCardExpInstallment(this.checked)" class="w-4 h-4 rounded" />
              <div class="text-xs">
                <div class="font-semibold">Taksitli harcama</div>
                <div class="text-[11px] kf-text-muted">İşaretli değilse tek çekim (faizsiz) olarak işlenir</div>
              </div>
            </label>

            <div id="ce-inst-fields" class="${isInst ? '' : 'hidden'} pt-2.5 border-t kf-divider grid grid-cols-2 gap-2.5">
              <div>
                <label class="block text-[11px] kf-text-sec mb-1">Taksit Sayısı</label>
                <select id="ce-inst" onchange="previewCardExpCalc()" class="w-full px-2.5 py-2 text-xs kf-input">
                  ${instOptions.map((n) => `<option value="${n}" ${n === currentInst ? 'selected' : ''}>${n} Taksit</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="block text-[11px] kf-text-sec mb-1">Aylık Faiz (%)</label>
                <input id="ce-rate" type="text" value="${exp ? (Number(exp.interestRate) || 0) : 0}" oninput="previewCardExpCalc()" class="w-full px-2.5 py-2 text-xs font-mono-num kf-input" />
              </div>
            </div>
          </div>

          <div id="ce-preview" class="${isInst ? '' : 'hidden'} p-3 rounded-xl kf-subtle text-xs space-y-1"></div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label class="block text-xs kf-text-sec mb-1">Etiketler</label>
              <input id="ce-tags" type="text" value="${exp ? escapeHTML((exp.tags || []).join(' ')) : ''}" placeholder="#market #taksit" class="w-full px-3 py-2 text-xs kf-input" />
            </div>
            <div>
              <label class="block text-xs kf-text-sec mb-1">Not</label>
              <input id="ce-note" type="text" value="${exp ? escapeHTML(exp.note || '') : ''}" placeholder="İsteğe bağlı..." class="w-full px-3 py-2 text-xs kf-input" />
            </div>
          </div>

          <div class="pt-2 flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl text-xs font-semibold kf-btn-ghost">İptal</button>
            <button type="submit" class="px-5 py-2 rounded-xl text-xs font-semibold kf-btn-primary">${isEdit ? 'Güncelle' : 'Karta İşle'}</button>
          </div>
        </form>
      </div>
    </div>
  `;
  if (isInst) previewCardExpCalc();
  setTimeout(() => document.getElementById('ce-title')?.focus(), 30);
}

function toggleCardExpInstallment(checked) {
  document.getElementById('ce-inst-fields')?.classList.toggle('hidden', !checked);
  const box = document.getElementById('ce-preview');
  if (box) box.classList.toggle('hidden', !checked);
  if (checked) previewCardExpCalc();
}

function previewCardExpCalc() {
  const isInst = Boolean(document.getElementById('ce-is-inst')?.checked);
  const box = document.getElementById('ce-preview');
  if (!box) return;
  if (!isInst) {
    box.classList.add('hidden');
    return;
  }
  box.classList.remove('hidden');
  const p = evaluateMathExpression(document.getElementById('ce-amount')?.value) || 0;
  const inst = Number(document.getElementById('ce-inst')?.value) || 2;
  const rate = parseFloat(String(document.getElementById('ce-rate')?.value || '0').replace(',', '.')) || 0;
  const c = computeCardExpenseTotals({ principal: p, installments: inst, paidInstallments: 0, interestRate: rate });
  box.innerHTML = `
    <div class="flex justify-between"><span>Anapara:</span><strong class="font-mono-num">${fmtDisplay(c.principal)}</strong></div>
    <div class="flex justify-between"><span>Toplam Faiz (%${formatPercentTR(c.rate)}):</span><strong class="font-mono-num kf-text-amber">+${fmtDisplay(c.totalInterest)}</strong></div>
    <div class="flex justify-between border-t kf-divider pt-1 mt-1"><span>Faizli Genel Toplam:</span><strong class="font-mono-num kf-text-danger">${fmtDisplay(c.totalWithInterest)}</strong></div>
    <div class="flex justify-between"><span>Aylık Taksit (${c.inst} ay):</span><strong class="font-mono-num kf-text-accent">${fmtDisplay(c.monthlyTotal)} / ay</strong></div>
  `;
}

function saveCardExpense(e, cardId, editId = '') {
  e.preventDefault();
  const title = document.getElementById('ce-title').value.trim();
  const principal = evaluateMathExpression(document.getElementById('ce-amount').value);
  const date = document.getElementById('ce-date').value || getTodayISO();
  const category = document.getElementById('ce-cat').value;
  const isInst = Boolean(document.getElementById('ce-is-inst')?.checked);
  const installments = isInst ? (Number(document.getElementById('ce-inst')?.value) || 2) : 1;
  const interestRate = isInst ? (parseFloat(String(document.getElementById('ce-rate')?.value || '0').replace(',', '.')) || 0) : 0;
  const tags = (document.getElementById('ce-tags')?.value || '')
    .split(/[\s,]+/)
    .map((t) => t.replace(/^#/, '').trim())
    .filter(Boolean);
  const note = document.getElementById('ce-note')?.value.trim() || '';
  const targetCardId = document.getElementById('ce-card-id')?.value || cardId;

  if (!title || !principal || principal <= 0) {
    showToast('Lütfen geçerli bir açıklama ve tutar gir.', 'warning');
    return;
  }

  appState.data.settings.lastSelectedCardId = targetCardId;

  if (editId) {
    const exp = appState.data.cardExpenses.find((x) => x.id === editId);
    if (!exp) return;
    pushUndoSnapshot();
    const prevPaid = Math.max(0, Number(exp.paidInstallments) || 0);
    Object.assign(exp, {
      cardId: targetCardId,
      title,
      category,
      date,
      principal,
      installments,
      paidInstallments: Math.min(installments, prevPaid),
      interestRate,
      tags,
      note
    });
    if (appState.activeTab === 'cards') appState.selectedCardId = targetCardId;
    persist();
    closeModal();
    renderApp();
    showToast('Kart harcaması güncellendi.', 'success', { allowUndo: true });
    return;
  }

  const finalTags = installments > 1 ? Array.from(new Set([...tags, 'taksit'])) : tags;
  appState.data.cardExpenses.unshift({
    id: uid(),
    cardId: targetCardId,
    title,
    category,
    date,
    principal,
    installments,
    paidInstallments: 0,
    interestRate,
    tags: finalTags,
    note
  });
  persist();
  closeModal();
  showToast('Harcama kredi kartına işlendi.');
  renderApp();
}

function deleteCardExpense(id) {
  const exp = appState.data.cardExpenses.find((e) => e.id === id);
  if (!exp) return;
  pushUndoSnapshot();
  if (typeof recordRecentlyDeleted === 'function') {
    const calc = computeCardExpenseTotals(exp);
    const card = appState.data.creditCards.find((c) => c.id === exp.cardId);
    recordRecentlyDeleted({
      entityType: 'card_expense',
      typeLabel: 'Kart Harcaması',
      title: exp.title,
      subtitle: `${card?.name || 'Kredi Kartı'} • ${formatDateTR(exp.date)}`,
      amountText: fmtDisplay(calc.totalWithInterest, true),
      payload: JSON.parse(JSON.stringify(exp))
    });
  }
  appState.data.cardExpenses = appState.data.cardExpenses.filter((e) => e.id !== id);
  persist();
  renderApp();
  showToast('Kart harcaması silindi.', 'info', { allowUndo: true });
}

// =============================================================================
// EKSTRE ÖDEME & DÖNEM KAPATMA / TAKSİT İLERLETME (v1.1)
// =============================================================================
// EKSTRE ÖDEME, DÖNEM KAPATMA & TÜM BORCU TEK SEFERDE KAPATMA (v1.1)
// =============================================================================
// EKSTRE ÖDEME, ASGARİ ÖDEME, DÖNEM KAPATMA & TÜM BORCU KAPATMA
// =============================================================================
function openPayCardModal(cardId) {
  const card = appState.data.creditCards.find((c) => c.id === cardId);
  if (!card) return;
  const st = computeCardStats(card);
  const banks = appState.data.bankAccounts;
  const root = document.getElementById('modal-root');

  // Bu dönem borcu kalmadıysa ama gelecek taksit borcu varsa varsayılanı "Tüm Borcu Kapat" yap
  const defaultMode = st.periodDueTotal > 0 ? 'period' : st.usedLimit > 0 ? 'full' : 'partial';
  const defaultAmount =
    defaultMode === 'period' ? st.periodDueTotal : defaultMode === 'full' ? st.usedLimit : 0;

  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div class="w-full max-w-md kf-card p-6 shadow-2xl my-auto">
        <div class="flex items-center justify-between mb-3">
          <h3 class="font-bold text-lg">${escapeHTML(card.name)} — Ekstre Öde</h3>
          <button onclick="closeModal()" class="p-1.5 kf-text-muted">✕</button>
        </div>

        ${st.usedLimit <= 0 ? `
          <div class="p-4 rounded-xl kf-badge-emerald text-xs font-medium mb-4">
            Bu kartta şu an ödenecek açık borç görünmüyor.
          </div>
        ` : `
          <!-- HIZLI TUTAR SEÇİCİLER (ASGARİ / DÖNEM BORCU / TÜM BORÇ) -->
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-4">
            ${!st.isMinPaidThisMonth && st.minPaymentAmount > 0 ? `
              <button
                type="button"
                data-pay-preset="min"
                onclick="selectPayCardPreset('${card.id}', 'min')"
                class="p-2.5 rounded-xl kf-subtle text-left hover:opacity-90 transition-all"
              >
                <div class="text-[11px] kf-text-muted">Asgari (%${formatPercentTR(st.minPaymentRate)})</div>
                <div class="font-mono-num font-bold text-xs sm:text-sm kf-text-accent mt-0.5">${fmtDisplay(st.minPaymentAmount)}</div>
              </button>
            ` : `
              <div class="p-2.5 rounded-xl kf-subtle text-left ${st.canResetMinPaid ? '' : 'opacity-75'}">
                <div class="flex items-center justify-between gap-1">
                  <span class="text-[11px] kf-text-muted">Asgari Durumu</span>
                  ${st.canResetMinPaid ? `<button type="button" onclick="unmarkCardMinPaidThisMonth('${card.id}')" class="text-[10px] kf-text-muted hover:underline" title="Bu ayın asgari işaretini kaldır">Geri al</button>` : ''}
                </div>
                <div class="font-bold text-xs kf-text-emerald mt-0.5">✓ Ödendi</div>
              </div>
            `}
            <button
              type="button"
              data-pay-preset="period"
              onclick="selectPayCardPreset('${card.id}', 'period')"
              class="p-2.5 rounded-xl kf-subtle text-left hover:opacity-90 transition-all"
            >
              <div class="text-[11px] kf-text-muted">${st.isMinPaidThisMonth ? 'Kalan Dönem' : 'Dönem Borcu'}</div>
              <div class="font-mono-num font-bold text-xs sm:text-sm kf-text-amber mt-0.5">${fmtDisplay(st.periodDueTotal)}</div>
            </button>
            <button
              type="button"
              data-pay-preset="full"
              onclick="selectPayCardPreset('${card.id}', 'full')"
              class="p-2.5 rounded-xl kf-subtle text-left hover:opacity-90 transition-all"
            >
              <div class="text-[11px] kf-text-muted">Tüm Borç</div>
              <div class="font-mono-num font-bold text-xs sm:text-sm kf-text-emerald mt-0.5">${fmtDisplay(st.usedLimit)}</div>
            </button>
          </div>
          ${!st.isMinPaidThisMonth && st.periodDueTotal > 0 ? `
            <div class="mb-4 px-3 py-2.5 rounded-xl kf-subtle flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span class="kf-text-sec leading-snug">Ödemeyi zaten girdin ama asgari uyarısı mı kaldı?</span>
              <button
                type="button"
                onclick="markCardMinPaidThisMonth('${card.id}')"
                class="px-2.5 py-1.5 rounded-lg kf-badge-emerald font-semibold shrink-0 hover:opacity-85 transition-opacity"
              >✓ Bu Ay Asgari Ödendi</button>
            </div>
          ` : ''}
        `}

        <form onsubmit="confirmPayCard(event, '${card.id}')" class="space-y-3.5">
          <div>
            <label class="block text-xs kf-text-sec mb-1">Ödenecek Tutar (₺)</label>
            <input
              id="pc-amount"
              type="text"
              required
              value="${defaultAmount > 0 ? defaultAmount.toFixed(2) : ''}"
              oninput="onPayCardAmountInput('${card.id}')"
              placeholder="0,00"
              class="w-full px-3.5 py-2 text-base font-mono-num font-bold kf-input"
            />
          </div>

          ${appState.data.settings.showBankAccounts && banks.length > 0 ? `
            <div>
              <label class="block text-xs kf-text-sec mb-1">Ödeme Yapılacak Hesap</label>
              <select id="pc-bank" class="w-full px-3 py-2 text-sm kf-input">
                <option value="">Hesap Seçme (Sadece İşlem Kaydet)</option>
                ${banks.map((b) => `<option value="${b.id}">${escapeHTML(b.name)} (${formatMoney(b.balance, b.currency)})</option>`).join('')}
              </select>
            </div>
          ` : ''}

          <!-- ÖDEME TÜRÜ SEÇİMİ -->
          <div class="space-y-2">
            <label class="flex items-start gap-2.5 p-3 rounded-xl kf-subtle cursor-pointer select-none">
              <input type="radio" name="pc-mode" value="period" ${defaultMode === 'period' ? 'checked' : ''} onchange="onPayCardModeChange('${card.id}', 'period')" class="mt-0.5 shrink-0" />
              <div class="text-xs">
                <div class="font-semibold">Dönemi Kapat & Taksitleri 1 Ay İlerlet</div>
                <div class="kf-text-muted mt-0.5">Tek çekimler kapanır, aktif taksitler 1 ay ilerler (örn. 1/4 → 2/4).</div>
              </div>
            </label>

            ${!st.isMinPaidThisMonth && st.minPaymentAmount > 0 ? `
              <label class="flex items-start gap-2.5 p-3 rounded-xl kf-subtle cursor-pointer select-none">
                <input type="radio" name="pc-mode" value="min" onchange="onPayCardModeChange('${card.id}', 'min')" class="mt-0.5 shrink-0" />
                <div class="text-xs">
                  <div class="font-semibold kf-text-accent">Asgari Ödeme Yap (%${formatPercentTR(st.minPaymentRate)} — ${fmtDisplay(st.minPaymentAmount)})</div>
                  <div class="kf-text-muted mt-0.5">Bu ayın asgari borcunu kapatır; kalan borç açık kalır ve ödediğin kadar limit açılır.</div>
                </div>
              </label>
            ` : ''}

            <label class="flex items-start gap-2.5 p-3 rounded-xl kf-subtle cursor-pointer select-none">
              <input type="radio" name="pc-mode" value="full" ${defaultMode === 'full' ? 'checked' : ''} onchange="onPayCardModeChange('${card.id}', 'full')" class="mt-0.5 shrink-0" />
              <div class="text-xs">
                <div class="font-semibold kf-text-emerald">Tüm Borcu Kapat (Gelecek Taksitler Dahil)</div>
                <div class="kf-text-muted mt-0.5">Karttaki tüm açık harcama ve taksitler tamamen kapanır, kart borcu 0 ₺ olur.</div>
              </div>
            </label>

            <div class="rounded-xl kf-subtle">
              <label class="flex items-start gap-2.5 p-3 cursor-pointer select-none">
                <input type="radio" name="pc-mode" value="partial" ${defaultMode === 'partial' ? 'checked' : ''} onchange="onPayCardModeChange('${card.id}', 'partial')" class="mt-0.5 shrink-0" />
                <div class="text-xs">
                  <div class="font-semibold">Diğer / Kısmi Ödeme (Dönemi Kapatma)</div>
                  <div class="kf-text-muted mt-0.5">Taksitleri ilerletmeden sadece girdiğin tutar kadar borcu azaltır.</div>
                </div>
              </label>
              ${!st.isMinPaidThisMonth && st.periodDueTotal > 0 ? `
                <div id="pc-partial-min-wrap" class="${defaultMode === 'partial' ? '' : 'hidden'} px-3 pb-3 pt-2 border-t kf-divider">
                  <label class="flex items-start gap-2 cursor-pointer select-none">
                    <input id="pc-partial-covers-min" type="checkbox" checked class="mt-0.5 w-3.5 h-3.5 rounded shrink-0" />
                    <span class="text-[11px] kf-text-sec leading-snug">
                      <strong class="kf-text-emerald">Bu ödeme bu ayın asgarisinden sayılır</strong> (hatırlatmayı kapat)
                    </span>
                  </label>
                </div>
              ` : ''}
            </div>
          </div>

          <div class="pt-2 flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl text-xs font-semibold kf-btn-ghost">İptal</button>
            <button type="submit" class="px-5 py-2 rounded-xl text-xs font-semibold text-white" style="background-color: var(--accent-emerald);">Ödemeyi Onayla</button>
          </div>
        </form>
      </div>
    </div>
  `;

  syncPayCardPresetHighlight(defaultMode);
}

function syncPayCardPresetHighlight(activeMode) {
  document.querySelectorAll('[data-pay-preset]').forEach((btn) => {
    const active = btn.dataset.payPreset === activeMode;
    btn.style.borderColor = active ? 'var(--accent-primary)' : 'var(--border-color)';
    btn.style.boxShadow = active ? '0 0 0 2px var(--accent-soft)' : 'none';
  });
}

// Alttaki radyo butonları değiştiğinde tutarı ve üstteki kutu vurgusunu otomatik senkronize eder
function onPayCardModeChange(cardId, mode) {
  const card = appState.data.creditCards.find((c) => c.id === cardId);
  if (!card) return;
  const st = computeCardStats(card);
  const amountEl = document.getElementById('pc-amount');

  if (amountEl) {
    if (mode === 'min') {
      amountEl.value = st.minPaymentAmount.toFixed(2);
    } else if (mode === 'period') {
      amountEl.value = st.periodDueTotal.toFixed(2);
    } else if (mode === 'full') {
      amountEl.value = st.usedLimit.toFixed(2);
    } else if (mode === 'partial') {
      amountEl.focus();
      amountEl.select();
    }
  }
  document.getElementById('pc-partial-min-wrap')?.classList.toggle('hidden', mode !== 'partial');
  syncPayCardPresetHighlight(mode);
}

// Hızlı tutar kartlarına basıldığında tutarı ve ilgili ödeme modunu otomatik seçer
function selectPayCardPreset(cardId, mode) {
  const radio = document.querySelector(`input[name="pc-mode"][value="${mode}"]`);
  if (radio) radio.checked = true;
  onPayCardModeChange(cardId, mode);
}

// Kullanıcı tutarı elle toplam borç kadar (veya fazlası) yazarsa otomatik "Tüm Borcu Kapat" seçeneğini işaretler
function onPayCardAmountInput(cardId) {
  const card = appState.data.creditCards.find((c) => c.id === cardId);
  if (!card) return;
  const st = computeCardStats(card);
  const entered = evaluateMathExpression(document.getElementById('pc-amount')?.value) || 0;
  if (st.usedLimit > 0 && entered >= st.usedLimit - 0.01) {
    const fullRadio = document.querySelector('input[name="pc-mode"][value="full"]');
    if (fullRadio) fullRadio.checked = true;
    document.getElementById('pc-partial-min-wrap')?.classList.add('hidden');
    syncPayCardPresetHighlight('full');
  }
}

function confirmPayCard(e, cardId) {
  e.preventDefault();
  const card = appState.data.creditCards.find((c) => c.id === cardId);
  const amount = evaluateMathExpression(document.getElementById('pc-amount').value);
  if (!card || !amount || amount <= 0) {
    showToast('Lütfen geçerli bir ödeme tutarı gir.', 'warning');
    return;
  }

  const st = computeCardStats(card);
  const bankId = document.getElementById('pc-bank')?.value || null;
  let mode = document.querySelector('input[name="pc-mode"]:checked')?.value || 'period';

  // Ödenen tutar kartın toplam kalan borcunu karşılıyorsa (tüm borç ödendiyse) tüm harcama & taksitleri kapat
  const paysAllDebt = st.usedLimit > 0 && amount >= st.usedLimit - 0.01;
  if (paysAllDebt) {
    mode = 'full';
  }

  pushUndoSnapshot();

  const isPartialLike = mode === 'partial' || mode === 'min';
  const partialCoversMin =
    mode === 'partial' && Boolean(document.getElementById('pc-partial-covers-min')?.checked);
  const paymentTx = {
    id: uid(),
    kind: 'expense',
    status: 'realized',
    title:
      mode === 'full'
        ? `${card.name} — Tüm Borç Kapatma`
        : mode === 'min'
        ? `${card.name} Asgari Ödeme`
        : `${card.name} Ekstre Ödemesi`,
    amount,
    currency: 'TRY',
    rateToTRY: 1,
    date: getTodayISO(),
    category: 'Kart Ödemesi',
    bankAccountId: bankId,
    cardPaymentCardId: isPartialLike ? card.id : null,
    tags: mode === 'min' || partialCoversMin ? ['kredi-kartı', 'asgari-ödeme'] : ['kredi-kartı'],
    note:
      mode === 'full'
        ? 'Kartın tüm borcu ve gelecek taksitleri tek seferde kapatıldı'
        : mode === 'period'
        ? 'Dönem kapatıldı ve taksitler 1 ay ilerletildi'
        : mode === 'min'
        ? `Asgari ödeme (%${formatPercentTR(st.minPaymentRate)}) yapıldı`
        : partialCoversMin
        ? 'Kısmi ekstre ödemesi (bu ayın asgarisi karşılandı)'
        : 'Kısmi ekstre ödemesi'
  };

  appState.data.transactions.unshift(paymentTx);
  applyTxToBankBalance(paymentTx, 1);

  if (mode === 'full') {
    // Karttaki tüm açık tek çekim ve taksitli harcamaları tamamen kapat
    appState.data.cardExpenses.forEach((exp) => {
      if (exp.cardId !== card.id) return;
      exp.paidInstallments = Math.max(1, Number(exp.installments) || 1);
    });
    card.paidAmount = 0;
    card.minPaidMonth = null;
  } else if (mode === 'period') {
    // Açık harcamaların taksitini 1 ay ilerlet; dönem borcundan fazla ödenen tutar varsa kalan borç için koru
    const surplus = Math.max(0, Math.round((amount - st.periodDueTotal) * 100) / 100);
    appState.data.cardExpenses.forEach((exp) => {
      if (exp.cardId !== card.id) return;
      const inst = Math.max(1, Number(exp.installments) || 1);
      const paidInst = Math.max(0, Number(exp.paidInstallments) || 0);
      if (paidInst < inst) {
        exp.paidInstallments = paidInst + 1;
      }
    });
    card.paidAmount = surplus;
    card.minPaidMonth = null;
  } else {
    // Asgari veya kısmi ödeme: toplam ödenen tutar tüm borca ulaşırsa harcamaları otomatik kapat
    const newPaid = Math.round(((Number(card.paidAmount) || 0) + amount) * 100) / 100;
    if (st.rawUsedLimit > 0 && newPaid >= st.rawUsedLimit - 0.01) {
      appState.data.cardExpenses.forEach((exp) => {
        if (exp.cardId !== card.id) return;
        exp.paidInstallments = Math.max(1, Number(exp.installments) || 1);
      });
      card.paidAmount = 0;
      card.minPaidMonth = null;
    } else {
      card.paidAmount = newPaid;
      if (mode === 'min' || partialCoversMin || (st.minPaymentAmount > 0 && amount >= st.minPaymentAmount - 0.01)) {
        card.minPaidMonth = getMonthKey(getTodayISO());
      }
    }
  }

  persist();
  closeModal();
  renderApp();
  showToast(
    mode === 'full'
      ? `${fmtDisplay(amount)} ödendi, kartın tüm borcu ve taksitleri kapatıldı!`
      : mode === 'period'
      ? `${fmtDisplay(amount)} ödendi, dönem kapatıldı ve taksitler ilerletildi!`
      : mode === 'min'
      ? `${fmtDisplay(amount)} asgari ödeme kaydedildi.`
      : partialCoversMin
      ? `${fmtDisplay(amount)} kısmi ödeme kaydedildi, bu ayın asgarisi tamamlandı.`
      : `${fmtDisplay(amount)} kısmi ödeme kaydedildi.`,
    'success',
    { allowUndo: true }
  );
}

function markCardMinPaidThisMonth(cardId) {
  const card = appState.data.creditCards.find((c) => c.id === cardId);
  if (!card) return;
  pushUndoSnapshot();
  card.minPaidMonth = getMonthKey(getTodayISO());
  persist();
  closeModal();
  renderApp();
  showToast(`${card.name} için bu ayın asgari ödemesi tamamlandı olarak işaretlendi.`, 'success', { allowUndo: true });
}

function unmarkCardMinPaidThisMonth(cardId) {
  const card = appState.data.creditCards.find((c) => c.id === cardId);
  if (!card) return;
  pushUndoSnapshot();
  card.minPaidMonth = null;
  persist();
  closeModal();
  renderApp();
  showToast(`${card.name} için asgari ödendi işareti kaldırıldı.`, 'info', { allowUndo: true });
}

// =============================================================================
// KREDİ KARTLARI SÜRÜKLE-BIRAK (DRAG & DROP) VE MOBİL SIRALAMA
// =============================================================================
function restoreCardDragOutline(el) {
  if (!el) return;
  el.style.outline = el.dataset.selected === '1' ? '2px solid var(--accent-primary)' : '';
  el.style.outlineOffset = '';
}

function onCardDragStart(e, cardId) {
  window.__draggedCardId = cardId;
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', cardId);
  }
  if (e.currentTarget) e.currentTarget.style.opacity = '0.45';
}

function onCardDragOver(e) {
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
  if (e.currentTarget) {
    e.currentTarget.style.outline = '2px dashed var(--accent-primary)';
    e.currentTarget.style.outlineOffset = '2px';
  }
}

function onCardDragLeave(e) {
  restoreCardDragOutline(e.currentTarget);
}

function onCardDrop(e, targetCardId) {
  e.preventDefault();
  restoreCardDragOutline(e.currentTarget);
  const draggedId = window.__draggedCardId || (e.dataTransfer ? e.dataTransfer.getData('text/plain') : null);
  window.__draggedCardId = null;
  if (!draggedId || draggedId === targetCardId) return;

  const list = appState.data.creditCards || [];
  const fromIdx = list.findIndex((c) => c.id === draggedId);
  const toIdx = list.findIndex((c) => c.id === targetCardId);
  if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;

  const [moved] = list.splice(fromIdx, 1);
  list.splice(toIdx, 0, moved);
  persist();
  renderApp();
}

function onCardDragEnd(e) {
  window.__draggedCardId = null;
  if (e.currentTarget) {
    e.currentTarget.style.opacity = '';
    restoreCardDragOutline(e.currentTarget);
  }
}

function moveCreditCard(cardId, delta) {
  const list = appState.data.creditCards || [];
  const idx = list.findIndex((c) => c.id === cardId);
  const targetIdx = idx + delta;
  if (idx === -1 || targetIdx < 0 || targetIdx >= list.length) return;
  const [moved] = list.splice(idx, 1);
  list.splice(targetIdx, 0, moved);
  persist();
  renderApp();
}
