// =============================================================================
// DiJüzdan v1.6 — Birikim Hedefleri (Kumbara) Modülü (goals.js)
// Hedef oluşturma, düzenleme, silme ve kasadan/hesaptan kumbara aktarımları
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
  const goal = (appState.data.savingsGoals || []).find((g) => g.id === id);
  if (!goal) return;
  pushUndoSnapshot();
  if (typeof recordRecentlyDeleted === 'function') {
    recordRecentlyDeleted({
      entityType: 'goal',
      typeLabel: 'Kumbara Hedefi',
      title: goal.name,
      subtitle: `Hedef: ${fmtDisplay(goal.targetAmount, true)}`,
      amountText: fmtDisplay(goal.currentAmount, true),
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