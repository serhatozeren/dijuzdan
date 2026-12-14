// =============================================================================
// DiJüzdan v1.6.1 — Abonelik Merkezi Modülü (subscriptions.js)
// Düzenli abonelikler, aylık/yıllık maliyet hesabı, duraklatma ve ödeme kaydı
// =============================================================================

function getSubMonthlyTRY(sub) {
  const amtTRY = (Number(sub.amount) || 0) * getCurrencyRate(sub.currency || 'TRY');
  return sub.cycle === 'yearly' ? amtTRY / 12 : amtTRY;
}

function getSubYearlyTRY(sub) {
  const amtTRY = (Number(sub.amount) || 0) * getCurrencyRate(sub.currency || 'TRY');
  return sub.cycle === 'yearly' ? amtTRY : amtTRY * 12;
}

function buildSubscriptionsPanelHTML() {
  const subs = appState.data.subscriptions || [];
  const activeSubs = subs.filter((s) => s.active !== false);
  const monthlyTotalTRY = activeSubs.reduce((sum, s) => sum + getSubMonthlyTRY(s), 0);
  const yearlyTotalTRY = activeSubs.reduce((sum, s) => sum + getSubYearlyTRY(s), 0);

  return `
    <div class="kf-card overflow-hidden">
      <div class="p-4 sm:p-5 border-b kf-divider flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2.5">
          <span class="p-2 rounded-xl kf-badge-amber shrink-0">
            <i data-lucide="repeat" class="w-4 h-4"></i>
          </span>
          <div>
            <h3 class="font-semibold text-sm sm:text-base">Abonelik Merkezi</h3>
            <p class="text-xs kf-text-muted">
              ${activeSubs.length > 0
                ? `Aboneliklere yılda toplam <strong class="font-mono-num kf-text-danger">${fmtDisplay(yearlyTotalTRY)}</strong> ödüyorsun`
                : 'Spotify, Netflix, iCloud, Spor Salonu gibi düzenli aboneliklerini takip et'}
            </p>
          </div>
        </div>
        <button onclick="openSubscriptionModal()" class="px-3 py-1.5 rounded-xl kf-btn-primary text-xs font-semibold flex items-center gap-1 shrink-0">
          <i data-lucide="plus" class="w-3.5 h-3.5"></i> Abonelik Ekle
        </button>
      </div>

      ${subs.length > 0 ? `
        <div class="px-4 sm:px-5 py-3 kf-subtle border-b kf-divider grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div>
            <span class="kf-text-muted">Aktif Abonelik</span>
            <div class="font-bold font-mono-num text-sm mt-0.5">${activeSubs.length} / ${subs.length} adet</div>
          </div>
          <div>
            <span class="kf-text-muted">Aylık Ortalama Maliyet</span>
            <div class="font-bold font-mono-num text-sm kf-text-amber mt-0.5">${fmtDisplay(monthlyTotalTRY)} / ay</div>
          </div>
          <div>
            <span class="kf-text-muted">Yıllık Toplam Yük</span>
            <div class="font-bold font-mono-num text-sm kf-text-danger mt-0.5">${fmtDisplay(yearlyTotalTRY)} / yıl</div>
          </div>
        </div>
      ` : ''}

      ${subs.length === 0 ? `
        <div class="p-6 text-center text-xs kf-text-muted">
          Henüz kayıtlı aboneliğin yok. Düzenli aboneliklerini ekleyerek yıllık toplam maliyetini anında görebilirsin.
        </div>
      ` : `
        <div class="divide-y kf-divider">
          ${subs.map((sub) => {
            const isActive = sub.active !== false;
            const yearlyTRY = getSubYearlyTRY(sub);
            const cycleLabel = sub.cycle === 'yearly' ? 'Yıllık' : 'Aylık';
            const bankName = sub.bankAccountId
              ? appState.data.bankAccounts.find((b) => b.id === sub.bankAccountId)?.name
              : '';

            return `
              <div class="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${isActive ? '' : 'opacity-55'}">
                <div class="min-w-0">
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="font-semibold text-sm ${isActive ? '' : 'line-through'}">${escapeHTML(sub.name)}</span>
                    <span class="text-[10px] px-2 py-0.5 rounded-md kf-badge-accent font-semibold">${cycleLabel}</span>
                    <span class="text-[10px] px-2 py-0.5 rounded-md ${isActive ? 'kf-badge-emerald' : 'kf-subtle kf-text-muted'} font-semibold">${isActive ? 'Aktif' : 'Duraklatıldı'}</span>
                  </div>
                  <div class="text-xs kf-text-muted mt-1 flex flex-wrap gap-2">
                    <span>Yenileme: Her ${sub.cycle === 'yearly' ? 'yıl' : 'ay'} ${sub.billingDay || 1}. gün</span>
                    <span>• ${escapeHTML(sub.category || 'Faturalar & Abonelik')}</span>
                    ${bankName ? `<span>• ${escapeHTML(bankName)}</span>` : ''}
                  </div>
                </div>
                <div class="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-2.5">
                  <div class="text-left sm:text-right sm:mr-1">
                    <div class="font-mono-num font-bold text-sm kf-text-danger">-${formatMoney(sub.amount, sub.currency || 'TRY')}</div>
                    <div class="text-[11px] font-mono-num kf-text-muted">Yıllık: ${fmtDisplay(yearlyTRY)}</div>
                  </div>
                  <div class="flex flex-wrap items-center gap-1.5">
                    ${isActive ? `<button onclick="paySubscriptionNow('${sub.id}')" class="px-2.5 py-1.5 rounded-lg text-white text-xs font-medium" style="background-color: var(--accent-danger);" title="Bu ayın ödemesini Günlük Akış'a gider olarak işle">✓ Ödendi</button>` : ''}
                    <button onclick="exportSubscriptionToICS('${sub.id}')" class="px-2.5 py-1.5 rounded-lg text-xs kf-btn-ghost" title="Yenilemeyi Takvime (.ics) Aktar">Takvim</button>
                    <button onclick="toggleSubscriptionActive('${sub.id}')" class="px-2.5 py-1.5 rounded-lg text-xs kf-btn-ghost">${isActive ? 'Duraklat' : 'Aktifleştir'}</button>
                    <button onclick="openSubscriptionModal('${sub.id}')" class="px-2.5 py-1.5 rounded-lg text-xs kf-btn-ghost">Düzenle</button>
                    <button onclick="deleteSubscription('${sub.id}')" class="px-2.5 py-1.5 rounded-lg text-xs kf-badge-danger">Sil</button>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    </div>
  `;
}

function openSubscriptionModal(editId = null) {
  const sub = editId ? (appState.data.subscriptions || []).find((s) => s.id === editId) : null;
  const banks = appState.data.bankAccounts || [];
  const cats = getCategories('expense');
  const root = document.getElementById('modal-root');
  if (!root) return;

  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div class="w-full max-w-md kf-card p-6 shadow-2xl my-auto">
        <div class="flex items-center justify-between mb-4">
          <h3 class="font-bold text-lg">${sub ? 'Aboneliği Düzenle' : 'Yeni Abonelik Ekle'}</h3>
          <button onclick="closeModal()" class="p-1.5 kf-text-muted">✕</button>
        </div>

        <form onsubmit="saveSubscription(event, '${editId || ''}')" class="space-y-3.5">
          <div>
            <label class="block text-xs kf-text-sec mb-1">Abonelik Adı</label>
            <input id="sub-name" type="text" required value="${sub ? escapeHTML(sub.name) : ''}" placeholder="Örn: Spotify, Netflix, iCloud, Spor Salonu" class="w-full px-3.5 py-2 text-sm kf-input" />
          </div>

          <div class="grid grid-cols-3 gap-2.5">
            <div class="col-span-2">
              <label class="block text-xs kf-text-sec mb-1">Tutar</label>
              <input id="sub-amount" type="text" required value="${sub ? sub.amount : ''}" oninput="updateSubYearlyPreview()" placeholder="99.99" class="w-full px-3.5 py-2 text-sm font-mono-num font-bold kf-input" />
            </div>
            <div>
              <label class="block text-xs kf-text-sec mb-1">Birim</label>
              <select id="sub-curr" onchange="updateSubYearlyPreview()" class="w-full px-2.5 py-2 text-sm kf-input">${buildCurrencyOptionsHTML(sub?.currency || 'TRY')}</select>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="block text-xs kf-text-sec mb-1">Ödeme Döngüsü</label>
              <select id="sub-cycle" onchange="updateSubYearlyPreview()" class="w-full px-3 py-2 text-sm kf-input">
                <option value="monthly" ${!sub || sub.cycle !== 'yearly' ? 'selected' : ''}>Aylık</option>
                <option value="yearly" ${sub?.cycle === 'yearly' ? 'selected' : ''}>Yıllık</option>
              </select>
            </div>
            <div>
              <label class="block text-xs kf-text-sec mb-1">Yenileme Günü (1-31)</label>
              <input id="sub-day" type="number" min="1" max="31" required value="${sub?.billingDay || 1}" class="w-full px-3 py-2 text-sm font-mono-num kf-input" />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label class="block text-xs kf-text-sec mb-1">Kategori</label>
              <select id="sub-cat" class="w-full px-3 py-2 text-sm kf-input">
                ${cats.map((c) => `<option value="${escapeHTML(c)}" ${(sub?.category || 'Faturalar & Abonelik') === c ? 'selected' : ''}>${escapeHTML(c)}</option>`).join('')}
              </select>
            </div>
            ${appState.data.settings.showBankAccounts && banks.length > 0 ? `
              <div>
                <label class="block text-xs kf-text-sec mb-1">Bağlı Hesap</label>
                <select id="sub-bank" class="w-full px-3 py-2 text-sm kf-input">
                  <option value="">Hesap Seçme</option>
                  ${banks.map((b) => `<option value="${b.id}" ${sub?.bankAccountId === b.id ? 'selected' : ''}>${escapeHTML(b.name)}</option>`).join('')}
                </select>
              </div>
            ` : ''}
          </div>

          <div id="sub-yearly-preview" class="p-3 rounded-xl kf-subtle text-xs flex items-center justify-between">
            <span class="kf-text-muted">Tahmini Yıllık Maliyet:</span>
            <strong class="font-mono-num kf-text-danger">—</strong>
          </div>

          <div class="pt-2 flex justify-end gap-2">
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl text-xs font-semibold kf-btn-ghost">İptal</button>
            <button type="submit" class="px-5 py-2 rounded-xl text-xs font-semibold kf-btn-primary">Kaydet</button>
          </div>
        </form>
      </div>
    </div>
  `;
  updateSubYearlyPreview();
  setTimeout(() => document.getElementById('sub-name')?.focus(), 30);
}

function updateSubYearlyPreview() {
  const box = document.getElementById('sub-yearly-preview');
  if (!box) return;
  const amount = evaluateMathExpression(document.getElementById('sub-amount')?.value) || 0;
  const currency = document.getElementById('sub-curr')?.value || 'TRY';
  const cycle = document.getElementById('sub-cycle')?.value || 'monthly';
  if (amount <= 0) {
    box.innerHTML = `<span class="kf-text-muted">Tahmini Yıllık Maliyet:</span><strong class="font-mono-num">—</strong>`;
    return;
  }
  const yearlyTRY = getSubYearlyTRY({ amount, currency, cycle });
  const monthlyTRY = getSubMonthlyTRY({ amount, currency, cycle });
  box.innerHTML = `
    <span class="kf-text-muted">Aylık ~${fmtDisplay(monthlyTRY, true)}</span>
    <strong class="font-mono-num kf-text-danger">Yıllık: ${fmtDisplay(yearlyTRY, true)}</strong>
  `;
}

function saveSubscription(e, editId) {
  e.preventDefault();
  const name = document.getElementById('sub-name')?.value.trim();
  const amount = evaluateMathExpression(document.getElementById('sub-amount')?.value);
  const currency = document.getElementById('sub-curr')?.value || 'TRY';
  const cycle = document.getElementById('sub-cycle')?.value || 'monthly';
  const billingDay = Math.min(31, Math.max(1, Number(document.getElementById('sub-day')?.value) || 1));
  const category = document.getElementById('sub-cat')?.value || 'Faturalar & Abonelik';
  const bankAccountId = document.getElementById('sub-bank')?.value || null;

  if (!name || !amount || amount <= 0) {
    showToast('Lütfen geçerli bir abonelik adı ve tutarı gir.', 'warning');
    return;
  }

  if (!Array.isArray(appState.data.subscriptions)) appState.data.subscriptions = [];

  if (editId) {
    const target = appState.data.subscriptions.find((s) => s.id === editId);
    if (target) Object.assign(target, { name, amount, currency, cycle, billingDay, category, bankAccountId });
    showToast('Abonelik güncellendi.');
  } else {
    appState.data.subscriptions.push({
      id: uid(),
      name,
      amount,
      currency,
      cycle,
      billingDay,
      category,
      bankAccountId,
      active: true
    });
    showToast(`"${name}" Abonelik Merkezi'ne eklendi!`);
  }

  persist();
  closeModal();
  renderApp();
}

function toggleSubscriptionActive(id) {
  const sub = (appState.data.subscriptions || []).find((s) => s.id === id);
  if (!sub) return;
  sub.active = sub.active === false ? true : false;
  persist();
  renderApp();
  showToast(
    sub.active ? `"${sub.name}" yeniden aktifleştirildi.` : `"${sub.name}" duraklatıldı (yıllık maliyetten düşüldü).`,
    'info'
  );
}

function deleteSubscription(id) {
  const sub = (appState.data.subscriptions || []).find((s) => s.id === id);
  if (!sub) return;
  pushUndoSnapshot();
  if (typeof recordRecentlyDeleted === 'function') {
    recordRecentlyDeleted({
      entityType: 'subscription',
      typeLabel: 'Abonelik',
      title: sub.name,
      subtitle: `${sub.cycle === 'yearly' ? 'Yıllık' : 'Aylık'} • Her ayın ${sub.billingDay || 1}. günü`,
      amount: sub.amount,
      currency: sub.currency || 'TRY',
      payload: JSON.parse(JSON.stringify(sub))
    });
  }
  appState.data.subscriptions = (appState.data.subscriptions || []).filter((s) => s.id !== id);
  persist();
  renderApp();
  showToast(`"${sub.name}" silindi.`, 'info', { allowUndo: true });
}

function paySubscriptionNow(id) {
  const sub = (appState.data.subscriptions || []).find((s) => s.id === id);
  if (!sub) return;
  pushUndoSnapshot();

  const currency = sub.currency || 'TRY';
  const tx = {
    id: uid(),
    kind: 'expense',
    status: 'realized',
    expenseSubtype: 'sabit',
    title: `${sub.name} (Abonelik)`,
    amount: Number(sub.amount) || 0,
    currency,
    rateToTRY: getCurrencyRate(currency),
    date: getTodayISO(),
    category: sub.category || 'Faturalar & Abonelik',
    bankAccountId: sub.bankAccountId || null,
    tags: ['abonelik', 'sabit'],
    note: `${sub.cycle === 'yearly' ? 'Yıllık' : 'Aylık'} abonelik ödemesi`
  };

  appState.data.transactions.unshift(tx);
  applyTxToBankBalance(tx, 1);
  persist();
  renderApp();
  showToast(`"${sub.name}" ödemesi Günlük Akış'a işlendi!`, 'success', { allowUndo: true });
}