// =============================================================================
// DiJüzdan v1.6.1 — Gelecek & Gidecek Ekranları Modülü (upcoming.js)
// Beklenen gelirler, kısmi tahsilat, planlı/sabit ödemeler ve geçen ay aktarımı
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
                  <div class="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-2.5">
                    <div class="font-mono-num font-bold text-sm kf-text-emerald">+${formatMoney(tx.amount, tx.currency)}</div>
                    <div class="flex flex-wrap items-center gap-1.5">
                      <button onclick="openPartialCollectModal('${tx.id}')" class="px-2.5 py-1.5 rounded-xl kf-btn-ghost text-xs font-semibold">Kısmi Tahsilat</button>
                      <button onclick="collectIncome('${tx.id}')" class="px-3 py-1.5 rounded-xl text-white text-xs font-medium" style="background-color: var(--accent-emerald);">✓ Tahsil Edildi</button>
                      <button onclick="openQuickAddModal('${tx.id}')" class="px-2.5 py-1.5 rounded-lg text-xs kf-btn-ghost">Düzenle</button>
                      <button onclick="deleteTx('${tx.id}')" class="px-2.5 py-1.5 rounded-lg text-xs kf-badge-danger">Sil</button>
                    </div>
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

          <div>
            <label class="block text-xs kf-text-sec mb-1">Giriş Yapılacak Banka Hesabı *</label>
            ${banks.length > 0 ? `
              <select id="pt-bank" required class="w-full px-3 py-2 text-sm kf-input">
                ${banks.map((b) => `<option value="${b.id}" ${(tx.bankAccountId ? tx.bankAccountId === b.id : banks[0]?.id === b.id) ? 'selected' : ''}>${escapeHTML(b.name)} (${formatMoney(b.balance, b.currency)})</option>`).join('')}
              </select>
            ` : `
              <div class="p-2.5 rounded-xl kf-badge-danger text-xs">Tahsilat yapmak için önce en az bir banka hesabı eklemelisin.</div>
            `}
          </div>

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
  if (!bankId) {
    showToast('Tahsilat için bir banka hesabı seçmelisin.', 'warning');
    return;
  }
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
  const banks = appState.data.bankAccounts || [];
  if (banks.length === 0) {
    showToast('Tahsilat yapmak için önce en az bir banka hesabı eklemelisin.', 'warning');
    return;
  }
  if (!tx.bankAccountId || !banks.some((b) => b.id === tx.bankAccountId)) {
    tx.bankAccountId = banks[0].id;
  }
  pushUndoSnapshot();
  tx.kind = 'income';
  tx.status = 'realized';
  tx.date = getTodayISO();
  applyTxToBankBalance(tx, 1);
  persist();
  renderApp();
  const bankName = banks.find((b) => b.id === tx.bankAccountId)?.name || 'hesabına';
  showToast(`"${tx.title}" tahsil edildi ve ${bankName} hesabına eklendi.`, 'success', { allowUndo: true });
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
  const subsPanelHTML = typeof buildSubscriptionsPanelHTML === 'function' ? buildSubscriptionsPanelHTML() : '';
  const loansPanelHTML = typeof buildLoansPanelHTML === 'function' ? buildLoansPanelHTML() : '';
  const includedNotes = [];
  if (metrics.currentMonthSubsTRY > 0) includedNotes.push(`abonelikler (${fmtDisplay(metrics.currentMonthSubsTRY)})`);
  if (metrics.currentMonthLoansTRY > 0) includedNotes.push(`kredi taksitleri (${fmtDisplay(metrics.currentMonthLoansTRY)})`);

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
                <div class="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-2.5">
                  <div class="font-mono-num font-bold text-sm kf-text-danger">-${formatMoney(tx.amount, tx.currency)}</div>
                  <div class="flex flex-wrap items-center gap-1.5">
                    <button onclick="exportUpcomingExpenseToICS('${tx.id}')" class="px-2.5 py-1.5 rounded-lg text-xs kf-btn-ghost" title="Takvime (.ics) Aktar">Takvim</button>
                    <button onclick="payExpense('${tx.id}')" class="px-3 py-1.5 rounded-xl text-white text-xs font-medium" style="background-color: var(--accent-danger);">✓ Ödendi</button>
                    <button onclick="openQuickAddModal('${tx.id}')" class="px-2.5 py-1.5 rounded-lg text-xs kf-btn-ghost">Düzenle</button>
                    <button onclick="deleteTx('${tx.id}')" class="px-2.5 py-1.5 rounded-lg text-xs kf-badge-danger">Sil</button>
                  </div>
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
          ${includedNotes.length > 0 ? `<div class="text-[11px] kf-text-muted mt-0.5">Kalan ${includedNotes.join(' ve ')} dahil</div>` : ''}
        </div>
        <div class="flex flex-wrap gap-2">
          <button onclick="cloneLastMonthFixed()" class="px-4 py-2.5 rounded-xl kf-btn-ghost text-xs font-semibold">Geçen Ayın Sabitlerini Bu Aya Aktar</button>
          <button onclick="openQuickAddModal(null, 'upcoming_expense')" class="px-4 py-2.5 rounded-xl kf-btn-primary text-xs font-semibold">+ Planlı Ödeme Ekle</button>
        </div>
      </div>

      ${loansPanelHTML}
      ${subsPanelHTML}

      ${section('Tekrarlayan Sabitler (Fatura, Abonelik, Kira)', sabitler, 'Bu ay için bekleyen sabit gider yok. Yukarıdaki butonla geçen ayın sabitlerini aktarabilirsin.')}
      ${section('Tek Seferlik Planlı Ödemeler', tekSeferlik, 'Planlanmış tek seferlik ödeme bulunmuyor.')}
    </div>
  `;
}

function payExpense(id) {
  const tx = appState.data.transactions.find((t) => t.id === id);
  if (!tx) return;
  const banks = appState.data.bankAccounts || [];
  if (banks.length === 0) {
    showToast('Ödeme yapmak için önce en az bir banka hesabı eklemelisin.', 'warning');
    return;
  }
  if (!tx.bankAccountId || !banks.some((b) => b.id === tx.bankAccountId)) {
    tx.bankAccountId = banks[0].id;
  }
  pushUndoSnapshot();
  tx.kind = 'expense';
  tx.status = 'realized';
  tx.date = getTodayISO();
  applyTxToBankBalance(tx, 1);
  persist();
  renderApp();
  const bankName = banks.find((b) => b.id === tx.bankAccountId)?.name || 'hesabından';
  showToast(`"${tx.title}" ödendi ve ${bankName} hesabından düşüldü.`, 'success', { allowUndo: true });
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