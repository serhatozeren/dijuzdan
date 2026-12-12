// =============================================================================
// DiJüzdan v1.4 — Hızlı Ekle / Düzenle Modalı Modülü (quick-add.js)
// Hızlı şablonlar, virman/transfer, ortak harcama bölüşümü ve işlem kayıtları
// =============================================================================

function buildQuickTemplatesBarHTML() {
  const templates = appState.data.quickTemplates || [];
  if (templates.length === 0) {
    return `
      <div class="text-[11px] kf-text-muted px-3 py-2 rounded-xl kf-subtle">
        Sık yaptığın harcamaları aşağıdaki <strong>★ Şablon Kaydet</strong> butonuyla tek dokunuşlu şablona dönüştürebilirsin.
      </div>
    `;
  }

  return `
    <div class="space-y-1.5">
      <div class="flex items-center justify-between text-[11px]">
        <span class="font-semibold kf-text-sec">⚡ Hızlı Şablonlar</span>
        <span class="kf-text-muted">Tek dokunuşla formu doldur</span>
      </div>
      <div class="flex flex-wrap gap-1.5">
        ${templates
          .map((t) => {
            const isInc = t.kind === 'income' || t.kind === 'upcoming_income';
            const badgeClass = isInc ? 'kf-badge-emerald' : 'kf-subtle';
            return `
              <div class="inline-flex items-center rounded-xl border kf-divider overflow-hidden text-xs ${badgeClass}">
                <button
                  type="button"
                  onclick="applyQuickTemplate('${t.id}')"
                  class="px-2.5 py-1.5 font-medium hover:opacity-80 transition-opacity flex items-center gap-1.5"
                  title="${escapeHTML(t.category || '')} • Formu bu şablonla doldur"
                >
                  <span>${escapeHTML(t.title)}</span>
                  <span class="font-mono-num font-bold opacity-85">${formatMoney(t.amount, t.currency || 'TRY', true)}</span>
                </button>
                <button
                  type="button"
                  onclick="deleteQuickTemplate('${t.id}')"
                  class="px-1.5 py-1.5 kf-text-muted hover:opacity-100 opacity-70 border-l kf-divider text-[11px]"
                  title="Şablonu Sil"
                >✕</button>
              </div>
            `;
          })
          .join('')}
      </div>
    </div>
  `;
}

function refreshQuickTemplatesBar() {
  const bar = document.getElementById('qa-templates-bar');
  if (bar) bar.innerHTML = buildQuickTemplatesBarHTML();
}

function applyQuickTemplate(templateId) {
  const tpl = (appState.data.quickTemplates || []).find((t) => t.id === templateId);
  if (!tpl) return;

  const kindEl = document.getElementById('qa-kind');
  if (kindEl) {
    const targetKind = tpl.kind || 'expense';
    const hasOption = Array.from(kindEl.options).some((o) => o.value === targetKind);
    kindEl.value = hasOption ? targetKind : 'expense';
    onQuickAddKindChange();
  }

  const amountEl = document.getElementById('qa-amount');
  if (amountEl) amountEl.value = tpl.amount != null ? String(tpl.amount) : '';

  const currEl = document.getElementById('qa-curr');
  if (currEl && tpl.currency) {
    const hasCurr = Array.from(currEl.options).some((o) => o.value === tpl.currency);
    if (hasCurr) currEl.value = tpl.currency;
  }

  const titleEl = document.getElementById('qa-title');
  if (titleEl) titleEl.value = tpl.title || '';

  const catEl = document.getElementById('qa-cat');
  if (catEl && tpl.category) {
    const hasCat = Array.from(catEl.options).some((o) => o.value === tpl.category);
    if (hasCat) catEl.value = tpl.category;
  }

  const bankEl = document.getElementById('qa-bank');
  if (bankEl) {
    const targetBank = tpl.bankAccountId || '';
    const hasBank = Array.from(bankEl.options).some((o) => o.value === targetBank);
    bankEl.value = hasBank ? targetBank : '';
  }

  const tagsEl = document.getElementById('qa-tags');
  if (tagsEl) tagsEl.value = (tpl.tags || []).join(' ');

  const noteEl = document.getElementById('qa-note');
  if (noteEl) noteEl.value = tpl.note || '';

  previewMathInput();
  updateSplitPreview();
  showToast(`"${tpl.title}" şablonu dolduruldu.`, 'info');
}

function saveCurrentAsTemplate() {
  const kind = document.getElementById('qa-kind')?.value || 'expense';
  if (kind === 'transfer' || kind === 'card_expense') {
    showToast('Şablonlar gelir, gider, gelecek ve gidecek işlemleri için kaydedilebilir.', 'warning');
    return;
  }

  const amount = evaluateMathExpression(document.getElementById('qa-amount')?.value);
  const title = document.getElementById('qa-title')?.value.trim() || '';
  if (!title || !amount || amount <= 0) {
    showToast('Şablon kaydetmek için önce geçerli bir tutar ve başlık gir.', 'warning');
    return;
  }

  const currency = document.getElementById('qa-curr')?.value || 'TRY';
  const category = document.getElementById('qa-cat')?.value || 'Diğer';
  const bankAccountId = document.getElementById('qa-bank')?.value || null;
  const tags = (document.getElementById('qa-tags')?.value || '')
    .split(/[\s,]+/)
    .map((t) => t.replace(/^#/, '').trim())
    .filter(Boolean);
  const note = document.getElementById('qa-note')?.value.trim() || '';

  if (!Array.isArray(appState.data.quickTemplates)) appState.data.quickTemplates = [];

  const existing = appState.data.quickTemplates.find(
    (t) => t.title.toLowerCase() === title.toLowerCase()
  );

  if (existing) {
    Object.assign(existing, { amount, currency, kind, category, bankAccountId, tags, note });
    showToast(`"${title}" şablonu güncellendi!`);
  } else {
    appState.data.quickTemplates.push({
      id: uid(),
      title,
      amount,
      currency,
      kind,
      category,
      bankAccountId,
      tags,
      note
    });
    showToast(`"${title}" hızlı şablon olarak kaydedildi!`);
  }

  persist();
  refreshQuickTemplatesBar();
}

function deleteQuickTemplate(templateId) {
  if (!Array.isArray(appState.data.quickTemplates)) return;
  pushUndoSnapshot();
  appState.data.quickTemplates = appState.data.quickTemplates.filter((t) => t.id !== templateId);
  persist();
  refreshQuickTemplatesBar();
  showToast('Şablon silindi.', 'info', { allowUndo: true });
}

function openQuickAddModal(editId = null, defaultKind = 'expense') {
  const tx = editId ? appState.data.transactions.find((t) => t.id === editId) : null;
  const isEdit = Boolean(tx);
  const banks = appState.data.bankAccounts;
  const cards = appState.data.creditCards;
  const kind = tx ? tx.kind : defaultKind === 'transfer' && banks.length < 2 ? 'expense' : defaultKind;
  const cats = getCategories(kind.includes('income') ? 'income' : 'expense');

  const defaultFromBank = tx?.bankAccountId || banks[0]?.id || '';
  const defaultToBank = tx?.toBankAccountId || banks[1]?.id || banks[0]?.id || '';
  const canSplit = !isEdit && (kind === 'expense' || kind === 'card_expense');

  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div class="w-full max-w-lg kf-card p-6 shadow-2xl my-auto">
        <div class="flex items-center justify-between mb-4">
          <h3 class="font-bold text-lg">${isEdit ? 'İşlemi Düzenle' : 'Hızlı Kayıt Ekle'}</h3>
          <button onclick="closeModal()" class="p-1.5 kf-text-muted">✕</button>
        </div>

        ${!isEdit ? `<div id="qa-templates-bar" class="mb-4">${buildQuickTemplatesBarHTML()}</div>` : ''}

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
              <input id="qa-amount" type="text" required value="${tx ? tx.amount : ''}" oninput="previewMathInput(); updateSplitPreview();" onblur="applyMathInput(); updateSplitPreview();" placeholder="0,00" class="w-full px-3.5 py-2.5 text-base font-mono-num font-bold kf-input" />
              <div id="qa-math-preview" class="text-[11px] kf-text-accent font-mono-num mt-1 hidden"></div>
            </div>
            <div>
              <label class="block text-xs kf-text-sec mb-1">Birim</label>
              <select id="qa-curr" onchange="previewMathInput(); updateSplitPreview();" class="w-full px-3 py-2.5 text-sm font-semibold kf-input">${buildCurrencyOptionsHTML(tx ? tx.currency : 'TRY')}</select>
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

          <!-- ORTAK HARCAMA / HESAP BÖLÜŞME (SPLIT BILL — v1.4) -->
          <div id="qa-split-wrap" class="${canSplit ? '' : 'hidden'} rounded-xl kf-subtle p-3 space-y-3">
            <label class="flex items-center justify-between gap-2 cursor-pointer select-none">
              <div class="flex items-center gap-2">
                <input id="qa-split-enabled" type="checkbox" onchange="toggleSplitFields(this.checked)" class="w-4 h-4 rounded" />
                <div>
                  <div class="text-xs font-semibold">Ortak Harcama (Hesabı Bölüş)</div>
                  <div class="text-[11px] kf-text-muted">Kişi başına böl, arkadaşlarının payını otomatik Gelecek sekmesine ekle</div>
                </div>
              </div>
            </label>

            <div id="qa-split-fields" class="hidden pt-2.5 border-t kf-divider space-y-2.5">
              <div class="grid grid-cols-2 gap-2.5">
                <div>
                  <label class="block text-[11px] kf-text-sec mb-1">Toplam Kişi Sayısı (Sen Dahil)</label>
                  <div class="flex items-center gap-1.5">
                    ${[2, 3, 4, 5].map((n) => `
                      <button type="button" onclick="setSplitPeople(${n})" data-split-btn="${n}" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold border kf-divider transition-all" style="${n === 2 ? 'background: var(--accent-primary); color: #fff; border-color: var(--accent-primary);' : 'color: var(--text-secondary);'}">${n}</button>
                    `).join('')}
                    <input id="qa-split-people" type="number" min="2" max="50" value="2" oninput="syncSplitPeopleButtons(); updateSplitPreview();" class="w-14 px-2 py-1.5 text-xs font-mono-num text-center kf-input" />
                  </div>
                </div>
                <div>
                  <label class="block text-[11px] kf-text-sec mb-1">Alacak Kesinliği</label>
                  <select id="qa-split-certainty" class="w-full px-2.5 py-1.5 text-xs kf-input">
                    <option value="kesin" selected>Kesin (Net Bakiyeye Dahil)</option>
                    <option value="muhtemel">Muhtemel (Hariç)</option>
                  </select>
                </div>
              </div>

              <div>
                <label class="block text-[11px] kf-text-sec mb-1">Kimden Alınacak? (İsteğe bağlı)</label>
                <input id="qa-split-who" type="text" placeholder="Örn: Mert & Ali (boş bırakılabilir)" class="w-full px-3 py-1.5 text-xs kf-input" />
              </div>

              <div id="qa-split-preview" class="p-2.5 rounded-xl text-xs flex items-center justify-between gap-2" style="background-color: var(--bg-card); border: 1px solid var(--border-color);">
                <span class="kf-text-muted">Tutar girdiğinde pay dağılımı burada görünür.</span>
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

          <div class="pt-2 flex flex-wrap items-center justify-end gap-2">
            ${!isEdit ? `<button type="button" onclick="saveCurrentAsTemplate()" class="px-3.5 py-2 rounded-xl text-xs font-semibold kf-btn-ghost mr-auto" title="Formdaki bilgileri hızlı şablon olarak kaydet">★ Şablon Kaydet</button>` : ''}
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

  const splitWrap = document.getElementById('qa-split-wrap');
  if (splitWrap) {
    const allowSplit = kind === 'expense' || kind === 'card_expense';
    splitWrap.classList.toggle('hidden', !allowSplit);
    if (!allowSplit) {
      const chk = document.getElementById('qa-split-enabled');
      if (chk) chk.checked = false;
      document.getElementById('qa-split-fields')?.classList.add('hidden');
    }
  }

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

function toggleSplitFields(checked) {
  document.getElementById('qa-split-fields')?.classList.toggle('hidden', !checked);
  if (checked) updateSplitPreview();
}

function setSplitPeople(n) {
  const inp = document.getElementById('qa-split-people');
  if (inp) inp.value = String(n);
  syncSplitPeopleButtons();
  updateSplitPreview();
}

function syncSplitPeopleButtons() {
  const val = Number(document.getElementById('qa-split-people')?.value) || 2;
  document.querySelectorAll('[data-split-btn]').forEach((btn) => {
    const active = Number(btn.dataset.splitBtn) === val;
    btn.style.backgroundColor = active ? 'var(--accent-primary)' : 'transparent';
    btn.style.color = active ? '#ffffff' : 'var(--text-secondary)';
    btn.style.borderColor = active ? 'var(--accent-primary)' : 'var(--border-color)';
  });
}

function updateSplitPreview() {
  const chk = document.getElementById('qa-split-enabled');
  const box = document.getElementById('qa-split-preview');
  if (!chk || !chk.checked || !box) return;

  const total = evaluateMathExpression(document.getElementById('qa-amount')?.value) || 0;
  const people = Math.max(2, Math.min(50, Math.floor(Number(document.getElementById('qa-split-people')?.value) || 2)));
  const curr = document.getElementById('qa-curr')?.value || 'TRY';

  if (total <= 0) {
    box.innerHTML = `<span class="kf-text-muted">Tutar girdiğinde pay dağılımı burada görünür.</span>`;
    return;
  }

  const myShare = Math.round((total / people) * 100) / 100;
  const receivable = Math.max(0, Math.round((total - myShare) * 100) / 100);

  box.innerHTML = `
    <div>
      <div class="text-[10px] kf-text-muted">Senin Payın (1/${people})</div>
      <div class="font-mono-num font-bold text-xs mt-0.5">${formatMoney(myShare, curr, true)}</div>
    </div>
    <div class="text-right">
      <div class="text-[10px] kf-text-muted">Gelecek Sekmesine Eklenecek Alacak</div>
      <div class="font-mono-num font-bold text-xs kf-text-emerald mt-0.5">+${formatMoney(receivable, curr, true)}</div>
    </div>
  `;
}

function createSplitReceivableIfEnabled({ amount, currency, rateToTRY, date, title, bankAccountId, tags }) {
  const chk = document.getElementById('qa-split-enabled');
  if (!chk || !chk.checked) return null;

  const people = Math.max(2, Math.min(50, Math.floor(Number(document.getElementById('qa-split-people')?.value) || 2)));
  const myShare = Math.round((amount / people) * 100) / 100;
  const receivable = Math.max(0, Math.round((amount - myShare) * 100) / 100);
  if (receivable <= 0) return null;

  const who = document.getElementById('qa-split-who')?.value.trim() || '';
  const certainty = document.getElementById('qa-split-certainty')?.value || 'kesin';
  const recTitle = who ? `${title} (${who})` : `${title} (Ortak Harcama Alacağı)`;

  const receivableTx = {
    id: uid(),
    kind: 'upcoming_income',
    status: 'pending',
    certainty,
    title: recTitle,
    amount: receivable,
    currency,
    rateToTRY,
    date,
    category: 'Alacak Tahsilatı',
    bankAccountId: bankAccountId || null,
    tags: Array.from(new Set([...(tags || []), 'ortak-harcama', 'geri-alınacak'])),
    note: `${people} kişi bölüşüldü • Toplam: ${formatMoney(amount, currency, true)}, Kendi payım: ${formatMoney(myShare, currency, true)}`
  };

  appState.data.transactions.unshift(receivableTx);
  return receivableTx;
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

  if (kind === 'card_expense') {
    if (!title) {
      showToast('Lütfen harcama başlığı gir.', 'warning');
      return;
    }
    const cardId = document.getElementById('qa-card-id').value;
    const installments = Number(document.getElementById('qa-card-inst').value) || 1;
    const interestRate = parseFloat(document.getElementById('qa-card-rate').value.replace(',', '.')) || 0;
    const splitEnabled = Boolean(document.getElementById('qa-split-enabled')?.checked);

    if (splitEnabled) pushUndoSnapshot();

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
      tags: splitEnabled ? Array.from(new Set([...tags, 'ortak-harcama'])) : tags,
      note
    });

    const splitRec = createSplitReceivableIfEnabled({
      amount,
      currency,
      rateToTRY,
      date,
      title,
      bankAccountId: null,
      tags
    });

    persist();
    closeModal();
    renderApp();
    if (splitRec) {
      showToast(
        `Kart harcaması işlendi ve ${formatMoney(splitRec.amount, currency)} Gelecek (Alacaklar) sekmesine eklendi!`,
        'success',
        { allowUndo: true }
      );
    } else {
      showToast('Harcama kredi kartına işlendi.');
    }
    return;
  }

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
      applyTxToBankBalance(updatedTx, 1);
    }
    showToast('İşlem güncellendi.');
  } else {
    const splitEnabled = kind === 'expense' && Boolean(document.getElementById('qa-split-enabled')?.checked);
    if (splitEnabled) pushUndoSnapshot();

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
      tags: splitEnabled ? Array.from(new Set([...tags, 'ortak-harcama'])) : tags,
      note,
      certainty: kind === 'upcoming_income' ? document.getElementById('qa-certainty').value : undefined,
      expenseSubtype: kind === 'upcoming_expense' ? document.getElementById('qa-subtype').value : undefined
    };
    appState.data.transactions.unshift(newTx);
    applyTxToBankBalance(newTx, 1);

    const splitRec =
      kind === 'expense'
        ? createSplitReceivableIfEnabled({
            amount,
            currency,
            rateToTRY,
            date,
            title,
            bankAccountId,
            tags
          })
        : null;

    if (splitRec) {
      showToast(
        `Harcama kaydedildi ve ${formatMoney(splitRec.amount, currency)} Gelecek (Alacaklar) sekmesine eklendi!`,
        'success',
        { allowUndo: true }
      );
    } else {
      showToast(kind === 'transfer' ? 'Hesaplar arası transfer tamamlandı.' : 'İşlem kaydedildi.');
    }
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