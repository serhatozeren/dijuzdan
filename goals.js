// =============================================================================
// DiJüzdan v1.6.2 — Birikim Hedefleri (Kumbara) Modülü (goals.js)
// Hedef oluşturma, döviz cinsinden birikim, özel işlem kuru & komisyon desteği,
// sabitlenmiş TL nakit akışı kaydı ve zorunlu banka hesabı aktarımı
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
          Henüz birikim hedefin yok. "Yeni Telefon", "Yaz Tatili" veya "Acil Durum Fonu" gibi TL ya da döviz hedefleri ekleyip birikimini takip edebilirsin.
        </div>
      ` : `
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          ${goals.map((g) => {
            const currCode = g.currency || 'TRY';
            const rate = getCurrencyRate(currCode);
            const target = Math.max(1, Number(g.targetAmount) || 1);
            const curr = Math.max(0, Number(g.currentAmount) || 0);
            const currTRY = curr * rate;
            const pct = Math.min(100, Math.round((curr / target) * 100));
            const remaining = Math.max(0, target - curr);
            const done = curr >= target;
            const barColor = done ? 'var(--accent-emerald)' : g.color || 'var(--accent-primary)';
            const isForeign = currCode !== 'TRY';

            return `
              <div class="p-4 rounded-xl kf-subtle flex flex-col justify-between gap-3">
                <div>
                  <div class="flex items-start justify-between gap-2">
                    <div class="flex items-center gap-2 min-w-0">
                      <span class="w-2.5 h-7 rounded-full shrink-0" style="background-color: ${barColor}"></span>
                      <div class="min-w-0">
                        <div class="flex items-center gap-1.5">
                          <span class="font-semibold text-sm truncate">${escapeHTML(g.name)}</span>
                          ${isForeign ? `<span class="text-[10px] px-1.5 py-0.5 rounded kf-badge-accent font-semibold shrink-0">${escapeHTML(currCode)}</span>` : ''}
                        </div>
                        <div class="text-[11px] kf-text-muted">
                          ${done ? '<span class="kf-text-emerald font-semibold">Hedef Tamamlandı!</span>' : g.deadline ? `Hedef: ${formatDateTR(g.deadline)}` : `Kalan: ${formatMoney(remaining, currCode)}`}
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
                      <strong class="${done ? 'kf-text-emerald' : ''}">${formatMoney(curr, currCode)}</strong>
                      <span class="kf-text-muted">/ ${formatMoney(target, currCode)}</span>
                    </div>
                    <div class="w-full h-2 rounded-full overflow-hidden" style="background-color: var(--bg-card); border: 1px solid var(--border-color);">
                      <div class="h-full rounded-full transition-all" style="width: ${pct}%; background-color: ${barColor};"></div>
                    </div>
                    <div class="flex justify-between text-[11px] kf-text-muted">
                      <span>%${pct} tamamlandı</span>
                      ${isForeign ? `<span class="font-mono-num">≈ ${fmtDisplay(currTRY)}</span>` : !done ? `<span>Kalan: ${formatMoney(remaining, currCode)}</span>` : '<span>🎉 Tebrikler</span>'}
                    </div>
                  </div>
                </div>

                <div class="flex items-center gap-2 pt-1">
                  <button onclick="openGoalTransferModal('${g.id}', 'add')" class="flex-1 py-1.5 px-2.5 rounded-lg kf-btn-primary text-xs font-semibold">+ Para Aktar</button>
                  ${curr > 0 ? `<button onclick="openGoalTransferModal('${g.id}', 'withdraw')" class="py-1.5 px-2.5 rounded-lg kf-btn-ghost text-xs font-semibold">${isForeign ? 'Bozdur / Çek' : 'Çek'}</button>` : ''}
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
  const selectedCurr = goal?.currency || 'TRY';
  const sym = getCurrencySymbol(selectedCurr);
  const root = document.getElementById('modal-root');

  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div class="w-full max-w-md kf-card p-6 shadow-2xl">
        <div class="flex items-center justify-between mb-4">
          <h3 class="font-bold text-lg">${goal ? 'Birikim Hedefini Düzenle' : 'Yeni Birikim Hedefi (Kumbara)'}</h3>
          <button onclick="closeModal()" class="p-1.5 rounded-lg kf-text-muted">✕</button>
        </div>
        <form onsubmit="saveSavingsGoal(event, '${editId || ''}')" class="space-y-3.5">
          <div class="grid grid-cols-3 gap-2.5">
            <div class="col-span-2">
              <label class="block text-xs kf-text-sec mb-1">Hedef Adı</label>
              <input id="sg-name" type="text" required value="${goal ? escapeHTML(goal.name) : ''}" placeholder="Örn: Erasmus Fonu, Tatil" class="w-full px-3.5 py-2 text-sm kf-input" />
            </div>
            <div>
              <label class="block text-xs kf-text-sec mb-1">Para Birimi</label>
              <select id="sg-currency" onchange="onSavingsGoalCurrencyChange()" class="w-full px-2.5 py-2 text-sm kf-input">
                ${buildCurrencyOptionsHTML(selectedCurr)}
              </select>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label id="sg-target-label" class="block text-xs kf-text-sec mb-1">Hedef Tutar (${escapeHTML(sym)})</label>
              <input id="sg-target" type="text" required value="${goal ? goal.targetAmount : ''}" placeholder="1500" class="w-full px-3 py-2 text-sm font-mono-num kf-input" />
            </div>
            <div>
              <label id="sg-current-label" class="block text-xs kf-text-sec mb-1">Mevcut Birikim (${escapeHTML(sym)})</label>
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

function onSavingsGoalCurrencyChange() {
  const code = document.getElementById('sg-currency')?.value || 'TRY';
  const sym = getCurrencySymbol(code);
  const tLbl = document.getElementById('sg-target-label');
  const cLbl = document.getElementById('sg-current-label');
  if (tLbl) tLbl.textContent = `Hedef Tutar (${sym})`;
  if (cLbl) cLbl.textContent = `Mevcut Birikim (${sym})`;
}

function saveSavingsGoal(e, editId) {
  e.preventDefault();
  const name = document.getElementById('sg-name').value.trim();
  const currency = document.getElementById('sg-currency')?.value || 'TRY';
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
    if (g) Object.assign(g, { name, currency, targetAmount, currentAmount, deadline, color });
    showToast('Birikim hedefi güncellendi.');
  } else {
    appState.data.savingsGoals.push({ id: uid(), name, currency, targetAmount, currentAmount, deadline, color });
    showToast('Yeni birikim hedefi eklendi!');
  }

  persist();
  closeModal();
  renderApp();
}

function deleteSavingsGoal(id) {
  const goal = (appState.data.savingsGoals || []).find((g) => g.id === id);
  if (!goal) return;
  const currCode = goal.currency || 'TRY';
  pushUndoSnapshot();
  if (typeof recordRecentlyDeleted === 'function') {
    recordRecentlyDeleted({
      entityType: 'goal',
      typeLabel: 'Kumbara Hedefi',
      title: goal.name,
      subtitle: `Hedef: ${formatMoney(goal.targetAmount, currCode, true)}`,
      amountText: formatMoney(goal.currentAmount, currCode, true),
      payload: JSON.parse(JSON.stringify(goal))
    });
  }
  appState.data.savingsGoals = (appState.data.savingsGoals || []).filter((g) => g.id !== id);
  persist();
  renderApp();
  showToast('Birikim hedefi silindi.', 'info', { allowUndo: true });
}

function openGoalTransferModal(goalId, direction = 'add') {
  const goal = (appState.data.savingsGoals || []).find((g) => g.id === goalId);
  if (!goal) return;
  const isAdd = direction === 'add';
  const currCode = goal.currency || 'TRY';
  const isForeign = currCode !== 'TRY';
  const liveRate = getCurrencyRate(currCode);
  const sym = getCurrencySymbol(currCode);
  const banks = appState.data.bankAccounts || [];
  const remaining = Math.max(0, (Number(goal.targetAmount) || 0) - (Number(goal.currentAmount) || 0));
  const root = document.getElementById('modal-root');

  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div class="w-full max-w-md kf-card p-6 shadow-2xl my-auto">
        <div class="flex items-center justify-between mb-3">
          <h3 class="font-bold text-lg">${escapeHTML(goal.name)} — ${isAdd ? 'Para Aktar' : isForeign ? 'Döviz Bozdur / Çek' : 'Kumbaradan Çek'}</h3>
          <button onclick="closeModal()" class="p-1.5 kf-text-muted">✕</button>
        </div>
        <div class="p-3 rounded-xl kf-subtle text-xs flex items-center justify-between mb-4">
          <span class="kf-text-muted">Mevcut Birikim: <strong class="font-mono-num">${formatMoney(goal.currentAmount, currCode)}</strong></span>
          <span class="kf-text-muted">${isAdd ? `Hedefe kalan: ${formatMoney(remaining, currCode)}` : `Çekilebilir: ${formatMoney(goal.currentAmount, currCode)}`}</span>
        </div>

        <form onsubmit="submitGoalTransfer(event, '${goal.id}', '${direction}')" class="space-y-3.5">
          <div>
            <div class="flex items-center justify-between mb-1">
              <label class="text-xs kf-text-sec">Tutar (${escapeHTML(currCode)} / ${escapeHTML(sym)})</label>
              ${!isAdd ? `<button type="button" onclick="document.getElementById('gt-amount').value='${goal.currentAmount}'; updateGoalTransferPreview('${goal.id}', '${direction}');" class="text-[10px] font-semibold kf-text-accent hover:underline">Tümü</button>` : ''}
            </div>
            <input id="gt-amount" type="text" required placeholder="${isAdd && remaining > 0 ? remaining.toFixed(0) : '100'}" oninput="updateGoalTransferPreview('${goal.id}', '${direction}')" class="w-full px-3.5 py-2.5 text-base font-mono-num font-bold kf-input" />
          </div>

          <div>
            <label class="block text-xs kf-text-sec mb-1">İşlem Tarihi</label>
            <input id="gt-date" type="date" required value="${getTodayISO()}" class="w-full px-3 py-2 text-sm kf-input" />
          </div>

          ${isForeign ? `
            <div class="grid grid-cols-2 gap-2.5">
              <div>
                <label class="block text-xs kf-text-sec mb-1">${isAdd ? 'Alış Kuru (₺)' : 'Bozdurma Kuru (₺)'}</label>
                <input id="gt-rate" type="text" required value="${liveRate}" oninput="updateGoalTransferPreview('${goal.id}', '${direction}')" class="w-full px-3 py-2 text-sm font-mono-num kf-input" />
              </div>
              <div>
                <label class="block text-xs kf-text-sec mb-1">Komisyon / Vergi (₺)</label>
                <input id="gt-fee" type="text" value="0" placeholder="0" oninput="updateGoalTransferPreview('${goal.id}', '${direction}')" class="w-full px-3 py-2 text-sm font-mono-num kf-input" />
              </div>
            </div>
            <div id="gt-fx-preview" class="p-3 rounded-xl kf-subtle text-xs space-y-1"></div>
          ` : ''}

          <label class="flex items-start gap-2.5 p-3 rounded-xl kf-subtle cursor-pointer select-none">
            <input id="gt-sync-cash" type="checkbox" checked onchange="document.getElementById('gt-bank-wrap')?.classList.toggle('hidden', !this.checked)" class="mt-0.5 w-4 h-4 rounded shrink-0" />
            <div class="text-xs">
              <div class="font-semibold">${isAdd ? 'Banka Hesabından Düş' : 'Banka Hesabına Aktar'}</div>
              <div class="kf-text-muted mt-0.5">Günlük Akış'a sabit TL tutarıyla kayıt düşer; ileride kurlar güncellense de bu geçmiş işlem değişmez.</div>
            </div>
          </label>

          <div id="gt-bank-wrap">
            <label class="block text-xs kf-text-sec mb-1">${isAdd ? 'Çıkış Yapılacak Banka Hesabı *' : 'Aktarılacak Banka Hesabı *'}</label>
            ${banks.length > 0 ? `
              <select id="gt-bank" required class="w-full px-3 py-2 text-sm kf-input">
                ${banks.map((b) => `<option value="${b.id}">${escapeHTML(b.name)} (${formatMoney(b.balance, b.currency)})</option>`).join('')}
              </select>
            ` : `
              <div class="p-2.5 rounded-xl kf-badge-danger text-xs">Önce Durum sekmesinden en az bir banka hesabı eklemelisin.</div>
            `}
          </div>

          <div class="pt-2 flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl text-xs font-semibold kf-btn-ghost">İptal</button>
            <button type="submit" class="px-5 py-2 rounded-xl text-xs font-semibold kf-btn-primary">${isAdd ? 'Kumbaraya Aktar' : isForeign ? 'Bozdur & Aktar' : 'Kumbaradan Çek'}</button>
          </div>
        </form>
      </div>
    </div>
  `;

  if (isForeign) updateGoalTransferPreview(goal.id, direction);
  setTimeout(() => document.getElementById('gt-amount')?.focus(), 30);
}

function updateGoalTransferPreview(goalId, direction) {
  const box = document.getElementById('gt-fx-preview');
  const goal = (appState.data.savingsGoals || []).find((g) => g.id === goalId);
  if (!box || !goal) return;

  const isAdd = direction === 'add';
  const currCode = goal.currency || 'TRY';
  const rawAmt = evaluateMathExpression(document.getElementById('gt-amount')?.value) || 0;
  const amount = isAdd ? Math.max(0, rawAmt) : Math.min(Math.max(0, rawAmt), Number(goal.currentAmount) || 0);
  const rate = Math.max(0, evaluateMathExpression(document.getElementById('gt-rate')?.value) || 0);
  const fee = Math.max(0, evaluateMathExpression(document.getElementById('gt-fee')?.value) || 0);

  if (amount <= 0 || rate <= 0) {
    box.innerHTML = `<span class="kf-text-muted">Tutar ve kur girdiğinde hesabına yansıyacak net TL tutarı burada görünür.</span>`;
    return;
  }

  const baseTRY = Math.round(amount * rate * 100) / 100;
  const netTRY = isAdd
    ? Math.round((baseTRY + fee) * 100) / 100
    : Math.max(0, Math.round((baseTRY - fee) * 100) / 100);

  box.innerHTML = `
    <div class="flex justify-between items-center">
      <span class="kf-text-muted">${formatMoney(amount, currCode, true)} × ${rate.toLocaleString('tr-TR')} ₺:</span>
      <span class="font-mono-num">${formatMoney(baseTRY, 'TRY', true)}</span>
    </div>
    ${fee > 0 ? `
      <div class="flex justify-between items-center">
        <span class="kf-text-muted">Komisyon / Vergi:</span>
        <span class="font-mono-num kf-text-amber">${isAdd ? '+' : '-'}${formatMoney(fee, 'TRY', true)}</span>
      </div>
    ` : ''}
    <div class="flex justify-between items-center border-t kf-divider pt-1.5 mt-1">
      <span class="font-semibold">${isAdd ? 'Hesabından Çıkacak Net:' : 'Hesabına Geçecek Net:'}</span>
      <strong class="font-mono-num text-sm ${isAdd ? 'kf-text-danger' : 'kf-text-emerald'}">${formatMoney(netTRY, 'TRY', true)}</strong>
    </div>
  `;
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
  const currCode = goal.currency || 'TRY';
  const isForeign = currCode !== 'TRY';
  const rate = isForeign
    ? evaluateMathExpression(document.getElementById('gt-rate')?.value)
    : 1;
  const feeTRY = isForeign
    ? Math.max(0, evaluateMathExpression(document.getElementById('gt-fee')?.value) || 0)
    : 0;

  if (isForeign && (!rate || rate <= 0)) {
    showToast('Lütfen geçerli bir işlem kuru gir.', 'warning');
    return;
  }

  const curr = Number(goal.currentAmount) || 0;
  const effectiveAmount = isAdd ? amount : Math.min(amount, curr);
  if (effectiveAmount <= 0) {
    showToast('Kumbarada çekilecek bakiye bulunmuyor.', 'warning');
    return;
  }

  const syncCash = document.getElementById('gt-sync-cash')?.checked;
  const bankId = document.getElementById('gt-bank')?.value || null;

  if (syncCash && !bankId) {
    showToast('Bu işlem için bir banka hesabı seçmelisin.', 'warning');
    return;
  }

  const baseTRY = Math.round(effectiveAmount * rate * 100) / 100;
  const netTRY = isAdd
    ? Math.round((baseTRY + feeTRY) * 100) / 100
    : Math.max(0, Math.round((baseTRY - feeTRY) * 100) / 100);

  const txDate = document.getElementById('gt-date')?.value || getTodayISO();

  pushUndoSnapshot();

  if (syncCash && netTRY > 0) {
    const fxDetail = isForeign
      ? `${formatMoney(effectiveAmount, currCode, true)} × ${rate.toLocaleString('tr-TR')} ₺${feeTRY > 0 ? ` (${isAdd ? '+' : '-'}${formatMoney(feeTRY, 'TRY', true)} komisyon)` : ''}`
      : isAdd
      ? 'Birikim hedefine aktarıldı'
      : 'Birikim hedefinden çekildi';

    const tx = {
      id: uid(),
      kind: isAdd ? 'expense' : 'income',
      status: 'realized',
      title: isAdd
        ? `${goal.name} (Kumbara Aktarımı)`
        : isForeign
        ? `${goal.name} (Döviz Bozdurma)`
        : `${goal.name} (Kumbaradan Çekim)`,
      amount: netTRY,
      currency: 'TRY',
      rateToTRY: 1,
      date: txDate,
      category: isAdd ? 'Diğer' : 'Diğer Gelir',
      bankAccountId: bankId,
      goalId: goal.id,
      goalDelta: isAdd ? effectiveAmount : -effectiveAmount,
      tags: ['kumbara'],
      note: fxDetail
    };
    appState.data.transactions.unshift(tx);
    applyTxToBankBalance(tx, 1);
  } else {
    goal.currentAmount = Math.round((curr + (isAdd ? effectiveAmount : -effectiveAmount)) * 100) / 100;
  }

  persist();
  closeModal();
  renderApp();
  showToast(
    isAdd
      ? `${formatMoney(effectiveAmount, currCode)} "${goal.name}" kumbarasına aktarıldı${isForeign && syncCash ? ` (${formatMoney(netTRY, 'TRY', true)})` : ''}!`
      : `${formatMoney(effectiveAmount, currCode)} "${goal.name}" kumbarasından çekildi${isForeign && syncCash ? ` (${formatMoney(netTRY, 'TRY', true)})` : ''}.`,
    'success',
    { allowUndo: true }
  );
}
