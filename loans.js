// =============================================================================
// DiJüzdan v1.6.1 — Kredilerim Modülü (loans.js)
// Çekilen banka, faiz oranı, toplam geri ödeme, taksit sayacı, ödeme günü,
// tek tıkla taksit ödeme (Undo destekli) ve takvime (.ics) aktarım
// =============================================================================

// Standart aylık eşit taksitli (annüite) geri ödeme tahmini
function estimateLoanTotalRepayment(principal, monthlyRatePct, totalInstallments) {
  const p = Math.max(0, Number(principal) || 0);
  const n = Math.max(1, Math.floor(Number(totalInstallments) || 1));
  const r = Math.max(0, Number(monthlyRatePct) || 0) / 100;

  if (p <= 0) return 0;
  if (r <= 0) return Math.round(p * 100) / 100;

  const factor = Math.pow(1 + r, n);
  const monthly = (p * r * factor) / (factor - 1);
  if (!Number.isFinite(monthly)) return Math.round(p * 100) / 100;
  return Math.round(monthly * n * 100) / 100;
}

// Tek bir kredinin aylık taksit, ödenen/kalan tutar ve ilerleme istatistikleri
function computeLoanStats(loan) {
  const principal = Math.max(0, Number(loan?.principal) || 0);
  const interestRate = Math.max(0, Number(loan?.interestRate) || 0);
  const insuranceAndFees = Math.max(0, Number(loan?.insuranceAndFees) || 0);
  const totalInst = Math.max(1, Math.floor(Number(loan?.totalInstallments) || 1));
  const paidInst = Math.min(totalInst, Math.max(0, Math.floor(Number(loan?.paidInstallments) || 0)));
  const remainingInst = Math.max(0, totalInst - paidInst);

  const rawRepayment = Number(loan?.totalRepayment);
  const totalRepayment =
    Number.isFinite(rawRepayment) && rawRepayment > 0
      ? Math.round(rawRepayment * 100) / 100
      : Math.round((estimateLoanTotalRepayment(principal, interestRate, totalInst) + insuranceAndFees) * 100) / 100;

  const totalInterest = Math.max(0, Math.round((totalRepayment - principal) * 100) / 100);
  const monthlyInstallment = Math.round((totalRepayment / totalInst) * 100) / 100;
  const paidTotal =
    paidInst >= totalInst
      ? totalRepayment
      : Math.round(monthlyInstallment * paidInst * 100) / 100;
  const remainingTotal = Math.max(0, Math.round((totalRepayment - paidTotal) * 100) / 100);
  const progressPct = Math.min(100, Math.round((paidInst / totalInst) * 100));
  const isClosed = remainingInst === 0;
  const currentMonthKey = getMonthKey(getTodayISO());
  const isPaidThisMonth = isClosed || loan?.lastPaidMonth === currentMonthKey;
  const paymentDay = Math.min(31, Math.max(1, Number(loan?.paymentDay) || 1));
  const daysToPayment = getDaysUntilDayOfMonth(paymentDay);

  return {
    principal,
    interestRate,
    insuranceAndFees,
    totalInst,
    paidInst,
    remainingInst,
    totalRepayment,
    totalInterest,
    monthlyInstallment,
    paidTotal,
    remainingTotal,
    progressPct,
    isClosed,
    isPaidThisMonth,
    paymentDay,
    daysToPayment
  };
}

// Gidecek sekmesi içinde gösterilen gizlenebilir Kredilerim paneli
function buildLoansPanelHTML() {
  if (appState.data?.settings?.showLoans === false) return '';
  const loans = appState.data.loans || [];
  const activeLoans = loans.filter((l) => !computeLoanStats(l).isClosed);

  let monthlyTotalTRY = 0;
  let totalRemainingTRY = 0;
  let totalPaidTRY = 0;

  loans.forEach((l) => {
    const st = computeLoanStats(l);
    totalPaidTRY += st.paidTotal;
    if (!st.isClosed) {
      monthlyTotalTRY += st.monthlyInstallment;
      totalRemainingTRY += st.remainingTotal;
    }
  });

  return `
    <div class="kf-card overflow-hidden">
      <div class="p-4 sm:p-5 border-b kf-divider flex items-center justify-between gap-3">
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="p-2 rounded-xl kf-badge-accent shrink-0">
            <i data-lucide="landmark" class="w-4 h-4"></i>
          </span>
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <h3 class="font-semibold text-sm sm:text-base">Kredilerim</h3>
              ${loans.length > 0 ? `<span class="text-[10px] px-1.5 py-0.5 rounded-md kf-subtle kf-text-sec font-mono-num font-semibold">${activeLoans.length}/${loans.length}</span>` : ''}
            </div>
            <p class="text-xs kf-text-muted truncate">
              ${loans.length > 0 ? 'Aktif kredi taksitleri ve geri ödeme takibi' : 'İhtiyaç, taşıt veya konut kredilerini takip et'}
            </p>
          </div>
        </div>
        <button onclick="openLoanModal()" class="px-3 py-1.5 rounded-xl kf-btn-primary text-xs font-semibold flex items-center gap-1 shrink-0">
          <i data-lucide="plus" class="w-3.5 h-3.5"></i> Kredi Ekle
        </button>
      </div>

      ${loans.length > 0 ? `
        <div class="px-4 sm:px-5 py-3 kf-subtle border-b kf-divider grid grid-cols-2 gap-3 text-xs">
          <div>
            <span class="text-[11px] kf-text-muted">Aylık Taksit</span>
            <div class="font-bold font-mono-num text-sm kf-text-amber mt-0.5">${fmtDisplay(monthlyTotalTRY)}</div>
          </div>
          <div class="border-l kf-divider pl-3">
            <span class="text-[11px] kf-text-muted">Kalan Borç</span>
            <div class="font-bold font-mono-num text-sm kf-text-danger mt-0.5">${fmtDisplay(totalRemainingTRY)}</div>
          </div>
        </div>
      ` : ''}

      ${loans.length === 0 ? `
        <div class="p-6 text-center text-xs kf-text-muted">
          Henüz kayıtlı kredin yok. İstersen yeni kredi ekleyebilir veya <strong>Ayarlar</strong> sekmesinden bu kutuyu gizleyebilirsin.
        </div>
      ` : `
        <div class="divide-y kf-divider">
          ${loans.map((loan) => {
            const st = computeLoanStats(loan);
            const bankAccName = loan.bankAccountId
              ? appState.data.bankAccounts.find((b) => b.id === loan.bankAccountId)?.name
              : '';

            return `
              <div class="p-4 space-y-2.5 ${st.isClosed ? 'opacity-65' : ''}">
                <!-- ÜST SATIR: KREDİ ADI, ROZETLER VE AYLIK TAKSİT -->
                <div class="flex items-start justify-between gap-3">
                  <div class="min-w-0 space-y-1">
                    <div class="flex items-center gap-1.5 flex-wrap">
                      <span class="font-semibold text-sm ${st.isClosed ? 'line-through' : ''}">${escapeHTML(loan.name)}</span>
                      ${loan.bankName ? `<span class="text-[10px] px-1.5 py-0.5 rounded-md kf-subtle kf-text-sec font-medium">${escapeHTML(loan.bankName)}</span>` : ''}
                      <span class="text-[10px] px-1.5 py-0.5 rounded-md kf-badge-accent font-mono-num font-semibold">%${formatPercentTR(st.interestRate)}</span>
                      ${st.isClosed
                        ? '<span class="text-[10px] px-1.5 py-0.5 rounded-md kf-badge-emerald font-semibold">Kapandı</span>'
                        : `<span class="text-[10px] px-1.5 py-0.5 rounded-md kf-badge-amber font-mono-num font-semibold">${st.paidInst}/${st.totalInst}</span>`}
                      ${!st.isClosed && st.isPaidThisMonth
                        ? '<span class="text-[10px] px-1.5 py-0.5 rounded-md kf-badge-emerald font-semibold">✓ Ödendi</span>'
                        : ''}
                    </div>
                    <div class="text-[11px] kf-text-muted flex flex-wrap gap-x-2 gap-y-0.5">
                      <span>Her ayın ${st.paymentDay}. günü${!st.isClosed && !st.isPaidThisMonth ? ` (${st.daysToPayment === 0 ? 'BUGÜN' : `${st.daysToPayment} gün`})` : ''}</span>
                      <span>• Çekilen: <strong class="font-mono-num">${fmtDisplay(st.principal)}</strong></span>
                      ${bankAccName ? `<span>• ${escapeHTML(bankAccName)}</span>` : ''}
                    </div>
                  </div>

                  <div class="text-right shrink-0">
                    <div class="font-mono-num font-bold text-sm ${st.isClosed ? 'kf-text-emerald' : 'kf-text-danger'}">
                      ${st.isClosed ? '0,00 ₺' : `-${fmtDisplay(st.monthlyInstallment)}`}
                    </div>
                    <div class="text-[10px] font-mono-num kf-text-muted">Kalan: ${fmtDisplay(st.remainingTotal)}</div>
                  </div>
                </div>

                <!-- İLERLEME ÇUBUĞU -->
                <div class="space-y-1">
                  <div class="w-full h-1.5 rounded-full overflow-hidden" style="background-color: var(--bg-subtle);">
                    <div class="h-full rounded-full transition-all" style="width: ${st.progressPct}%; background-color: ${st.isClosed ? 'var(--accent-emerald)' : 'var(--accent-primary)'};"></div>
                  </div>
                  <div class="flex items-center justify-between gap-2 text-[11px] kf-text-muted font-mono-num">
                    <span>%${st.progressPct} ödendi (${st.remainingInst} taksit kaldı)</span>
                    <span class="hidden sm:inline">Toplam: ${fmtDisplay(st.totalRepayment)}</span>
                  </div>
                </div>

                <!-- AKSİYON BUTONLARI -->
                <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
                  ${!st.isClosed ? `<button onclick="openPayLoanInstallmentModal('${loan.id}')" class="px-3 py-1.5 rounded-lg text-white text-xs font-medium" style="background-color: var(--accent-danger);">✓ Taksit Öde</button>` : ''}
                  <button onclick="exportLoanToICS('${loan.id}')" class="px-2.5 py-1.5 rounded-lg text-xs kf-btn-ghost" title="Ödeme Gününü Takvime (.ics) Aktar">Takvim</button>
                  <button onclick="openLoanModal('${loan.id}')" class="px-2.5 py-1.5 rounded-lg text-xs kf-btn-ghost">Düzenle</button>
                  <button onclick="deleteLoan('${loan.id}')" class="px-2.5 py-1.5 rounded-lg text-xs kf-badge-danger">Sil</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    </div>
  `;
}

function toggleLoansModule(checked) {
  appState.data.settings.showLoans = checked;
  persist();
  renderApp();
}

function openLoanModal(editId = null) {
  const loan = editId ? (appState.data.loans || []).find((l) => l.id === editId) : null;
  const banks = appState.data.bankAccounts || [];
  const root = document.getElementById('modal-root');
  if (!root) return;

  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div class="w-full max-w-lg kf-card p-6 shadow-2xl my-auto">
        <div class="flex items-center justify-between mb-4">
          <h3 class="font-bold text-lg">${loan ? 'Krediyi Düzenle' : 'Yeni Kredi Ekle'}</h3>
          <button onclick="closeModal()" class="p-1.5 kf-text-muted">✕</button>
        </div>

        <form onsubmit="saveLoan(event, '${editId || ''}')" class="space-y-3.5">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label class="block text-xs kf-text-sec mb-1">Kredi Adı / Türü</label>
              <input id="ln-name" type="text" required value="${loan ? escapeHTML(loan.name) : ''}" placeholder="Örn: İhtiyaç Kredisi, Taşıt Kredisi" class="w-full px-3.5 py-2 text-sm kf-input" />
            </div>
            <div>
              <label class="block text-xs kf-text-sec mb-1">Çekilen Banka</label>
              <input id="ln-bank" type="text" value="${loan ? escapeHTML(loan.bankName || '') : ''}" placeholder="Örn: Akbank, Ziraat, Garanti" class="w-full px-3.5 py-2 text-sm kf-input" />
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="block text-xs kf-text-sec mb-1">Çekilen Tutar (₺)</label>
              <input id="ln-principal" type="text" required value="${loan ? loan.principal : ''}" oninput="updateLoanFormPreview(true)" placeholder="100000" class="w-full px-3 py-2 text-sm font-mono-num font-bold kf-input" />
            </div>
            <div>
              <label class="block text-xs kf-text-sec mb-1">Aylık Faiz (%)</label>
              <input id="ln-rate" type="text" required value="${loan ? loan.interestRate : '3.89'}" oninput="updateLoanFormPreview(true)" placeholder="3,89" class="w-full px-3 py-2 text-sm font-mono-num kf-input" />
            </div>
            <div>
              <label class="block text-xs kf-text-sec mb-1">Sigorta / Dosya Masrafı (₺)</label>
              <input id="ln-fees" type="text" value="${loan && loan.insuranceAndFees ? loan.insuranceAndFees : '0'}" oninput="updateLoanFormPreview(true)" placeholder="0" class="w-full px-3 py-2 text-sm font-mono-num kf-input" />
            </div>
            <div>
              <label class="block text-xs kf-text-sec mb-1">Toplam Geri Ödeme (₺)</label>
              <input id="ln-repayment" type="text" required value="${loan ? loan.totalRepayment : ''}" data-manual="${loan ? '1' : '0'}" oninput="this.dataset.manual='1'; updateLoanFormPreview(false);" placeholder="Otomatik" class="w-full px-3 py-2 text-sm font-mono-num font-bold kf-input" />
            </div>
          </div>

          <div class="grid grid-cols-3 gap-2.5">
            <div>
              <label class="block text-xs kf-text-sec mb-1">Toplam Taksit</label>
              <input id="ln-total-inst" type="number" min="1" max="360" required value="${loan ? loan.totalInstallments : '12'}" oninput="updateLoanFormPreview(true)" class="w-full px-3 py-2 text-sm font-mono-num kf-input" />
            </div>
            <div>
              <label class="block text-xs kf-text-sec mb-1">Ödenen Taksit</label>
              <input id="ln-paid-inst" type="number" min="0" max="360" required value="${loan ? loan.paidInstallments : '0'}" oninput="updateLoanFormPreview(false)" class="w-full px-3 py-2 text-sm font-mono-num kf-input" />
            </div>
            <div>
              <label class="block text-xs kf-text-sec mb-1">Ödeme Günü (1-31)</label>
              <input id="ln-day" type="number" min="1" max="31" required value="${loan ? loan.paymentDay : '15'}" class="w-full px-3 py-2 text-sm font-mono-num kf-input" />
            </div>
          </div>

          ${appState.data.settings.showBankAccounts && banks.length > 0 ? `
            <div>
              <label class="block text-xs kf-text-sec mb-1">Ödemenin Yapılacağı Varsayılan Hesap (İsteğe bağlı)</label>
              <select id="ln-bank-account" class="w-full px-3 py-2 text-sm kf-input">
                <option value="">Hesap Seçme</option>
                ${banks.map((b) => `<option value="${b.id}" ${loan?.bankAccountId === b.id ? 'selected' : ''}>${escapeHTML(b.name)} (${formatMoney(b.balance, b.currency)})</option>`).join('')}
              </select>
            </div>
          ` : ''}

          <div id="ln-preview" class="p-3 rounded-xl kf-subtle text-xs space-y-1">
            <div class="kf-text-muted">Çekilen tutar ve taksit girdiğinde aylık taksit ve kalan borç özeti burada görünür.</div>
          </div>

          <div class="pt-2 flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl text-xs font-semibold kf-btn-ghost">İptal</button>
            <button type="submit" class="px-5 py-2 rounded-xl text-xs font-semibold kf-btn-primary">Kaydet</button>
          </div>
        </form>
      </div>
    </div>
  `;

  updateLoanFormPreview(false);
  setTimeout(() => document.getElementById('ln-name')?.focus(), 30);
}

function updateLoanFormPreview(recalcRepayment = false) {
  const principal = evaluateMathExpression(document.getElementById('ln-principal')?.value) || 0;
  const rate = parseFloat(String(document.getElementById('ln-rate')?.value || '0').replace(',', '.')) || 0;
  const insuranceAndFees = Math.max(0, evaluateMathExpression(document.getElementById('ln-fees')?.value) || 0);
  const totalInst = Math.max(1, Math.floor(Number(document.getElementById('ln-total-inst')?.value) || 1));
  const paidInst = Math.min(totalInst, Math.max(0, Math.floor(Number(document.getElementById('ln-paid-inst')?.value) || 0)));
  const repayEl = document.getElementById('ln-repayment');
  const box = document.getElementById('ln-preview');
  if (!box) return;

  if (recalcRepayment && repayEl && repayEl.dataset.manual !== '1' && principal > 0) {
    const est = Math.round((estimateLoanTotalRepayment(principal, rate, totalInst) + insuranceAndFees) * 100) / 100;
    repayEl.value = est.toFixed(2);
  }

  const totalRepayment =
    evaluateMathExpression(repayEl?.value) ||
    Math.round((estimateLoanTotalRepayment(principal, rate, totalInst) + insuranceAndFees) * 100) / 100;
  if (principal <= 0 || totalRepayment <= 0) {
    box.innerHTML = `<div class="kf-text-muted">Çekilen tutar ve taksit girdiğinde aylık taksit ve kalan borç özeti burada görünür.</div>`;
    return;
  }

  const st = computeLoanStats({
    principal,
    interestRate: rate,
    insuranceAndFees,
    totalRepayment,
    totalInstallments: totalInst,
    paidInstallments: paidInst,
    paymentDay: 15
  });

  box.innerHTML = `
    <div class="flex justify-between"><span>Aylık Taksit (${st.totalInst} ay):</span><strong class="font-mono-num kf-text-accent">${fmtDisplay(st.monthlyInstallment, true)} / ay</strong></div>
    <div class="flex justify-between"><span>Toplam Faiz / Masraf Farkı:</span><strong class="font-mono-num kf-text-amber">+${fmtDisplay(st.totalInterest, true)}</strong></div>
    <div class="flex justify-between border-t kf-divider pt-1 mt-1"><span>Kalan Borç (${st.remainingInst} taksit):</span><strong class="font-mono-num kf-text-danger">${fmtDisplay(st.remainingTotal, true)}</strong></div>
    <div class="text-[10px] kf-text-muted pt-0.5">Not: Sigorta/masraf tutarı otomatik geri ödemeye eklenir; istersen banka ödeme planındaki kesin rakamı doğrudan yazabilirsin.</div>
  `;
}

function saveLoan(e, editId) {
  e.preventDefault();
  const name = document.getElementById('ln-name')?.value.trim();
  const bankName = document.getElementById('ln-bank')?.value.trim();
  const principal = evaluateMathExpression(document.getElementById('ln-principal')?.value);
  const interestRate = Math.max(0, parseFloat(String(document.getElementById('ln-rate')?.value || '0').replace(',', '.')) || 0);
  const insuranceAndFees = Math.max(0, evaluateMathExpression(document.getElementById('ln-fees')?.value) || 0);
  const totalInstallments = Math.max(1, Math.floor(Number(document.getElementById('ln-total-inst')?.value) || 1));
  const paidInstallments = Math.min(
    totalInstallments,
    Math.max(0, Math.floor(Number(document.getElementById('ln-paid-inst')?.value) || 0))
  );
  const paymentDay = Math.min(31, Math.max(1, Number(document.getElementById('ln-day')?.value) || 15));
  const bankAccountId = document.getElementById('ln-bank-account')?.value || null;
  const rawRepay = evaluateMathExpression(document.getElementById('ln-repayment')?.value);
  const totalRepayment =
    rawRepay && rawRepay > 0
      ? rawRepay
      : Math.round((estimateLoanTotalRepayment(principal, interestRate, totalInstallments) + insuranceAndFees) * 100) / 100;

  if (!name || !principal || principal <= 0 || !totalRepayment || totalRepayment <= 0) {
    showToast('Lütfen geçerli kredi bilgileri gir.', 'warning');
    return;
  }

  if (!Array.isArray(appState.data.loans)) appState.data.loans = [];

  if (editId) {
    const target = appState.data.loans.find((l) => l.id === editId);
    if (target) {
      Object.assign(target, {
        name,
        bankName,
        principal,
        interestRate,
        insuranceAndFees,
        totalRepayment,
        totalInstallments,
        paidInstallments,
        paymentDay,
        bankAccountId
      });
    }
    showToast('Kredi bilgileri güncellendi.');
  } else {
    appState.data.loans.push({
      id: uid(),
      name,
      bankName,
      principal,
      interestRate,
      insuranceAndFees,
      totalRepayment,
      totalInstallments,
      paidInstallments,
      paymentDay,
      bankAccountId,
      lastPaidMonth: null
    });
    showToast(`"${name}" Kredilerim listesine eklendi!`);
  }

  persist();
  closeModal();
  renderApp();
}

function deleteLoan(id) {
  const loan = (appState.data.loans || []).find((l) => l.id === id);
  if (!loan) return;
  const st = computeLoanStats(loan);
  showConfirmModal({
    title: 'Krediyi Sil?',
    message: `"${loan.name}" kredi kaydı silinecek.`,
    confirmText: 'Sil',
    onConfirm: () => {
      pushUndoSnapshot();
      if (typeof recordRecentlyDeleted === 'function') {
        recordRecentlyDeleted({
          entityType: 'loan',
          typeLabel: 'Kredi',
          title: loan.name,
          subtitle: `${loan.bankName || 'Banka'} • ${st.paidInst}/${st.totalInst} taksit`,
          amountText: fmtDisplay(st.remainingTotal, true),
          payload: JSON.parse(JSON.stringify(loan))
        });
      }
      appState.data.loans = (appState.data.loans || []).filter((l) => l.id !== id);
      persist();
      renderApp();
      showToast(`"${loan.name}" silindi.`, 'info', { allowUndo: true });
    }
  });
}

function openPayLoanInstallmentModal(loanId) {
  const loan = (appState.data.loans || []).find((l) => l.id === loanId);
  if (!loan) return;
  const st = computeLoanStats(loan);
  if (st.isClosed) {
    showToast('Bu kredinin tüm taksitleri zaten ödenmiş.', 'info');
    return;
  }

  const banks = appState.data.bankAccounts || [];
  const nextInstNo = st.paidInst + 1;
  const root = document.getElementById('modal-root');
  if (!root) return;

  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div class="w-full max-w-md kf-card p-6 shadow-2xl">
        <div class="flex items-center justify-between mb-3">
          <h3 class="font-bold text-lg">${escapeHTML(loan.name)} — Taksit Öde</h3>
          <button onclick="closeModal()" class="p-1.5 kf-text-muted">✕</button>
        </div>

        <div class="p-3 rounded-xl kf-subtle text-xs flex items-center justify-between mb-4">
          <span>${nextInstNo}. / ${st.totalInst} Taksit (${escapeHTML(loan.bankName || 'Kredi')})</span>
          <strong class="font-mono-num kf-text-danger">${fmtDisplay(st.monthlyInstallment)}</strong>
        </div>

        <form onsubmit="confirmPayLoanInstallment(event, '${loan.id}')" class="space-y-3.5">
          <div>
            <label class="block text-xs kf-text-sec mb-1">Ödenecek Tutar (₺)</label>
            <input
              id="pl-amount"
              type="text"
              required
              readonly
              value="${st.monthlyInstallment.toFixed(2)}"
              data-default-amount="${st.monthlyInstallment.toFixed(2)}"
              class="w-full px-3.5 py-2 text-base font-mono-num font-bold kf-input opacity-75 cursor-not-allowed"
            />
            <div id="pl-early-hint" class="hidden text-[11px] kf-text-emerald mt-1">
              Erken ödeme / indirimli tutar en fazla <strong>${fmtDisplay(st.monthlyInstallment, true)}</strong> olabilir; taksit 1 ay ilerler.
            </div>
          </div>

          <label class="flex items-start gap-2.5 p-3 rounded-xl kf-subtle cursor-pointer select-none">
            <input
              id="pl-early-discount"
              type="checkbox"
              onchange="toggleLoanEarlyPayment(this.checked)"
              class="mt-0.5 w-4 h-4 rounded shrink-0"
            />
            <div class="text-xs">
              <div class="font-semibold">Erken ödeme / indirimli tutar ile öde</div>
              <div class="kf-text-muted mt-0.5">Taksit tutarından daha düşük bir tutar ödeyip bu taksiti tamamen ödenmiş say.</div>
            </div>
          </label>

          ${appState.data.settings.showBankAccounts && banks.length > 0 ? `
            <div>
              <label class="block text-xs kf-text-sec mb-1">Ödeme Yapılacak Hesap</label>
              <select id="pl-bank" class="w-full px-3 py-2 text-sm kf-input">
                <option value="">Hesap Seçme (Sadece İşlem Kaydet)</option>
                ${banks.map((b) => `<option value="${b.id}" ${loan.bankAccountId === b.id ? 'selected' : ''}>${escapeHTML(b.name)} (${formatMoney(b.balance, b.currency)})</option>`).join('')}
              </select>
            </div>
          ` : ''}

          <div class="pt-2 flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl text-xs font-semibold kf-btn-ghost">İptal</button>
            <button type="submit" class="px-5 py-2 rounded-xl text-xs font-semibold text-white" style="background-color: var(--accent-danger);">✓ Ödemeyi Onayla</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

function toggleLoanEarlyPayment(checked) {
  const inp = document.getElementById('pl-amount');
  const hint = document.getElementById('pl-early-hint');
  if (!inp) return;

  if (checked) {
    inp.readOnly = false;
    inp.classList.remove('opacity-75', 'cursor-not-allowed');
    if (hint) hint.classList.remove('hidden');
    inp.focus();
    inp.select();
  } else {
    inp.readOnly = true;
    inp.value = inp.dataset.defaultAmount || inp.value;
    inp.classList.add('opacity-75', 'cursor-not-allowed');
    if (hint) hint.classList.add('hidden');
  }
}

function confirmPayLoanInstallment(e, loanId) {
  e.preventDefault();
  const loan = (appState.data.loans || []).find((l) => l.id === loanId);
  if (!loan) return;

  const st = computeLoanStats(loan);
  const isEarlyDiscount = Boolean(document.getElementById('pl-early-discount')?.checked);
  const amount = isEarlyDiscount
    ? evaluateMathExpression(document.getElementById('pl-amount')?.value)
    : st.monthlyInstallment;

  if (!amount || amount <= 0) {
    showToast('Lütfen geçerli bir ödeme tutarı gir.', 'warning');
    return;
  }

  if (isEarlyDiscount && amount > st.monthlyInstallment + 0.01) {
    showToast(
      `Erken ödeme tutarı taksit tutarından (${fmtDisplay(st.monthlyInstallment, true)}) büyük olamaz.`,
      'warning'
    );
    return;
  }

  const discountSaved = isEarlyDiscount
    ? Math.max(0, Math.round((st.monthlyInstallment - amount) * 100) / 100)
    : 0;
  const nextInstNo = Math.min(st.totalInst, st.paidInst + 1);
  const bankId = document.getElementById('pl-bank')?.value || null;

  pushUndoSnapshot();

  const paymentTx = {
    id: uid(),
    kind: 'expense',
    status: 'realized',
    expenseSubtype: 'sabit',
    title: `${loan.name} (${nextInstNo}/${st.totalInst} Taksit)`,
    amount,
    currency: 'TRY',
    rateToTRY: 1,
    date: getTodayISO(),
    category: 'Faturalar & Abonelik',
    bankAccountId: bankId,
    loanPaymentLoanId: loan.id,
    tags: discountSaved > 0 ? ['kredi', 'taksit', 'erken-ödeme'] : ['kredi', 'taksit'],
    note:
      discountSaved > 0
        ? `${loan.bankName || 'Kredi'} — ${nextInstNo}. taksit (Erken ödeme indirimi: ${fmtDisplay(discountSaved, true)})`
        : `${loan.bankName || 'Kredi'} — ${nextInstNo}. taksit ödemesi`
  };

  appState.data.transactions.unshift(paymentTx);
  applyTxToBankBalance(paymentTx, 1);

  loan.paidInstallments = nextInstNo;
  loan.lastPaidMonth = getMonthKey(getTodayISO());

  persist();
  closeModal();
  renderApp();
  showToast(
    nextInstNo >= st.totalInst
      ? `Tebrikler! "${loan.name}" kredisinin son taksiti ödendi ve kredi kapandı!`
      : discountSaved > 0
      ? `"${loan.name}" ${nextInstNo}/${st.totalInst} taksiti ${fmtDisplay(discountSaved)} erken ödeme indirimiyle kapatıldı!`
      : `"${loan.name}" ${nextInstNo}/${st.totalInst} taksiti ödendi ve kasadan düşüldü.`,
    'success',
    { allowUndo: true }
  );
}

function exportLoanToICS(loanId) {
  try {
    const loan = (appState.data.loans || []).find((l) => l.id === loanId);
    if (!loan || typeof buildICSFileContent !== 'function' || typeof triggerICSDownload !== 'function') return;

    const st = computeLoanStats(loan);
    const startISO = getNextMonthlyDayISO(st.paymentDay);
    const amountText = fmtDisplay(st.monthlyInstallment, true);

    const ics = buildICSFileContent({
      uidStr: `loan-${loan.id}`,
      summary: `Kredi Taksiti: ${loan.name} (${amountText})`,
      description: `DiJüzdan kredi taksit hatırlatması\nKredi: ${loan.name}${loan.bankName ? ` (${loan.bankName})` : ''}\nAylık Taksit: ${amountText}\nÖdeme Günü: Her ayın ${st.paymentDay}. günü\nKalan Taksit: ${st.remainingInst}/${st.totalInst}`,
      startISO,
      rrule: `FREQ=MONTHLY;BYMONTHDAY=${st.paymentDay}`
    });

    if (triggerICSDownload(`dijuzdan-kredi-${loan.name}.ics`, ics)) {
      showToast(`"${loan.name}" ödeme günü takvim dosyası (.ics) indirildi.`);
    } else {
      showToast('Takvim dosyası oluşturulamadı.', 'warning');
    }
  } catch (err) {
    console.error('Kredi ICS hatası:', err);
    showToast('Takvime aktarılırken bir hata oluştu.', 'warning');
  }
}