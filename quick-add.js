// =============================================================================
// DiJüzdan v1.6.3 — Hızlı Ekle / Düzenle Modalı Modülü (quick-add.js)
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
  updateEftFeePreview(true);
  showToast(`"${tpl.title}" şablonu dolduruldu.`, 'info');
}

function saveCurrentAsTemplate() {
  const kind = document.getElementById('qa-kind')?.value || 'expense';
  if (kind === 'transfer' || kind === 'card_expense' || kind === 'eft_fast') {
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

// =============================================================================
// FİŞ / HARCAMA HIZLI TARAMA (OCR — v2.0)
// =============================================================================
function setReceiptScanStatus(message, tone = 'info') {
  const statusEl = document.getElementById('qa-ocr-status');
  if (!statusEl) return;
  const toneClass =
    tone === 'error'
      ? 'kf-text-danger'
      : tone === 'success'
      ? 'kf-text-emerald'
      : 'kf-text-accent';
  statusEl.className = `text-[11px] font-medium mt-1.5 ${toneClass}`;
  statusEl.textContent = message;
  statusEl.classList.remove('hidden');
}

function parseReceiptText(rawText) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let title = '';
  const skipWords = /^(fatura|e-arsiv|e-arşiv|e-fatura|fis|fiş|tarih|saat|kdv|toplam|genel toplam|nakit|kredi|pos|mersis|vkn|tckn|tel|adres)\b/i;
  for (const line of lines.slice(0, 8)) {
    const cleaned = line.replace(/[^a-zA-ZğüşıöçĞÜŞİÖÇ0-9\s.&-]/g, ' ').replace(/\s+/g, ' ').trim();
    if (cleaned.length < 3 || cleaned.length > 42) continue;
    if (/^\d+([.,]\d+)?$/.test(cleaned)) continue;
    if (skipWords.test(cleaned)) continue;
    title = cleaned;
    break;
  }

  let dateISO = '';
  const trDateMatch = String(rawText || '').match(/\b([0-3]?\d)[./-]([01]?\d)[./-](20\d{2})\b/);
  const isoDateMatch = String(rawText || '').match(/\b(20\d{2})-([01]?\d)-([0-3]?\d)\b/);
  if (trDateMatch) {
    const dd = String(trDateMatch[1]).padStart(2, '0');
    const mm = String(trDateMatch[2]).padStart(2, '0');
    const yyyy = trDateMatch[3];
    dateISO = `${yyyy}-${mm}-${dd}`;
  } else if (isoDateMatch) {
    const yyyy = isoDateMatch[1];
    const mm = String(isoDateMatch[2]).padStart(2, '0');
    const dd = String(isoDateMatch[3]).padStart(2, '0');
    dateISO = `${yyyy}-${mm}-${dd}`;
  }

  const parseTurkishNum = (str) => {
    let s = String(str || '').replace(/[^\d.,]/g, '').trim();
    if (!s) return NaN;
    if (s.includes(',') && s.includes('.')) {
      if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
        s = s.replace(/\./g, '').replace(',', '.');
      } else {
        s = s.replace(/,/g, '');
      }
    } else if (s.includes(',')) {
      const parts = s.split(',');
      if (parts[parts.length - 1].length <= 2) {
        s = s.replace(/\./g, '').replace(',', '.');
      } else {
        s = s.replace(/,/g, '');
      }
    } else if (s.includes('.')) {
      const parts = s.split('.');
      if (parts[parts.length - 1].length === 3 && parts.length === 2) {
        s = s.replace('.', '');
      }
    }
    const n = parseFloat(s);
    return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : NaN;
  };

  const numRegex = /(?:₺|tl)?\s*(\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,2})|\d+(?:[.,]\d{1,2}))\s*(?:₺|tl)?/gi;
  let totalAmount = null;

  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i];
    if (/(genel\s*toplam|toplam|odenecek|ödenecek|tutar|nakit|kart)/i.test(l) && !/(kdv\s*toplam|kdvsiz|ara\s*toplam)/i.test(l)) {
      const matches = [...l.matchAll(numRegex)];
      for (let mIdx = matches.length - 1; mIdx >= 0; mIdx--) {
        const val = parseTurkishNum(matches[mIdx][1]);
        if (!isNaN(val) && val >= 1 && val < 5000000) {
          totalAmount = val;
          break;
        }
      }
      if (totalAmount !== null) break;
    }
  }

  if (totalAmount === null) {
    const allMatches = [...String(rawText || '').matchAll(numRegex)];
    let maxVal = 0;
    allMatches.forEach((m) => {
      const val = parseTurkishNum(m[1]);
      if (!isNaN(val) && val > maxVal && val < 5000000) {
        maxVal = val;
      }
    });
    if (maxVal > 0) totalAmount = maxVal;
  }

  let suggestedCategory = '';
  const combinedLower = `${title} ${rawText}`.toLowerCase();
  if (/(market|migros|bim|a101|sok|şok|carrefour|macro|manav|kasap|bakkal)/.test(combinedLower)) {
    suggestedCategory = 'Market';
  } else if (/(restoran|cafe|kahve|yemek|burger|pizza|lokanta|kebap|starbucks)/.test(combinedLower)) {
    suggestedCategory = 'Dışarıda Yemek';
  } else if (/(akaryakit|akaryakıt|benzin|shell|opet|bp|total|petrol|otobüs|bilet|uber|marti|martı)/.test(combinedLower)) {
    suggestedCategory = 'Ulaşım';
  } else if (/(eczane|hastane|klinik|medikal|sağlık|saglik)/.test(combinedLower)) {
    suggestedCategory = 'Sağlık';
  }

  return { title, dateISO, totalAmount, suggestedCategory };
}

async function handleReceiptScanFile(event) {
  const file = event?.target?.files?.[0];
  if (!file) return;

  const btn = document.getElementById('qa-ocr-btn');
  if (btn) btn.disabled = true;

  try {
    if (!window.Tesseract || typeof window.Tesseract.recognize !== 'function') {
      setReceiptScanStatus('OCR motoru yüklenemedi. İnternet bağlantını kontrol edip tekrar dene.', 'error');
      return;
    }

    setReceiptScanStatus('Fiş okunuyor, lütfen bekle...', 'info');

    const result = await window.Tesseract.recognize(file, 'tur+eng', {
      logger: (m) => {
        if (m && m.status === 'recognizing text' && typeof m.progress === 'number') {
          const pct = Math.min(100, Math.round(m.progress * 100));
          setReceiptScanStatus(`Fiş metni taranıyor... %${pct}`, 'info');
        }
      }
    });

    const text = result?.data?.text || '';
    if (!text.trim()) {
      setReceiptScanStatus('Fiş üzerindeki metin net okunamadı. Daha aydınlık bir fotoğraf dene.', 'error');
      return;
    }

    const parsed = parseReceiptText(text);
    let filledCount = 0;

    if (parsed.totalAmount && parsed.totalAmount > 0) {
      const amountEl = document.getElementById('qa-amount');
      if (amountEl) {
        amountEl.value = String(parsed.totalAmount);
        previewMathInput();
        updateSplitPreview();
        updateEftFeePreview(true);
        filledCount++;
      }
    }

    if (parsed.title) {
      const titleEl = document.getElementById('qa-title');
      if (titleEl && !titleEl.value.trim()) {
        titleEl.value = parsed.title;
        filledCount++;
      }
    }

    if (parsed.dateISO) {
      const dateEl = document.getElementById('qa-date');
      if (dateEl) {
        dateEl.value = parsed.dateISO;
        filledCount++;
      }
    }

    if (parsed.suggestedCategory) {
      const catEl = document.getElementById('qa-cat');
      if (catEl) {
        const matchOpt = Array.from(catEl.options).find(
          (o) => o.value.toLowerCase() === parsed.suggestedCategory.toLowerCase()
        );
        if (matchOpt) {
          catEl.value = matchOpt.value;
          filledCount++;
        }
      }
    }

    if (filledCount > 0) {
      setReceiptScanStatus('Fiş tarandı! Tutar, mağaza ve tarih alanlarını kontrol edip kaydedebilirsin.', 'success');
      showToast('Fiş bilgileri forma aktarıldı!');
    } else {
      setReceiptScanStatus('Metin okundu ancak tutar/başlık ayrıştırılamadı; alanları elle girebilirsin.', 'error');
    }
  } catch (err) {
    console.error('OCR tarama hatası:', err);
    setReceiptScanStatus('Fiş taranırken bir hata oluştu. Lütfen tekrar dene.', 'error');
  } finally {
    if (btn) btn.disabled = false;
    if (event?.target) event.target.value = '';
  }
}

function shouldShowBankSelectorForKind(kind, banks) {
  if (kind === 'transfer' || kind === 'card_expense') return false;
  return true;
}

function openQuickAddModal(editId = null, defaultKind = 'expense') {
  const tx = editId ? appState.data.transactions.find((t) => t.id === editId) : null;
  const isEdit = Boolean(tx);
  const banks = appState.data.bankAccounts || [];
  const cards = appState.data.creditCards || [];
  const kind = tx
    ? tx.isEftFast
      ? 'eft_fast'
      : tx.kind
    : defaultKind === 'transfer' && banks.length < 2
    ? 'expense'
    : defaultKind;
  const cats = getCategories(kind.includes('income') ? 'income' : 'expense');

  const defaultFromBank = tx?.bankAccountId || banks[0]?.id || '';
  const defaultToBank = tx?.toBankAccountId || banks[1]?.id || banks[0]?.id || '';
  const savedLastCardId = appState.data?.settings?.lastSelectedCardId;
  const defaultCardId =
    (savedLastCardId && cards.some((c) => c.id === savedLastCardId) && savedLastCardId) ||
    (appState.selectedCardId && cards.some((c) => c.id === appState.selectedCardId) && appState.selectedCardId) ||
    cards[0]?.id ||
    '';
  const canSplit = !isEdit && (kind === 'expense' || kind === 'card_expense');
  const initialEftFeeEnabled = isEdit ? Number(tx.bankFeeTRY) > 0 : true;
  const initialEftFee = isEdit ? Number(tx.bankFeeTRY) || 0 : 8.37;
  const initialTrFeeEnabled = isEdit && kind === 'transfer' ? Number(tx.bankFeeTRY) > 0 : false;
  const initialTrFee = isEdit && kind === 'transfer' ? Number(tx.bankFeeTRY) || 0 : 8.37;
  const showBankSelector = shouldShowBankSelectorForKind(kind, banks);
  const isEftFast = kind === 'eft_fast';

  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div class="w-full max-w-lg kf-card p-6 shadow-2xl my-auto">
        <div class="flex items-center justify-between mb-4">
          <h3 class="font-bold text-lg">${isEdit ? 'İşlemi Düzenle' : 'Hızlı Kayıt Ekle'}</h3>
          <div class="flex items-center gap-1.5">
            ${!isEdit ? `
              <button
                id="qa-ocr-btn"
                type="button"
                onclick="document.getElementById('qa-receipt-input')?.click()"
                class="px-2.5 py-1.5 rounded-xl kf-btn-ghost text-xs font-semibold inline-flex items-center justify-center gap-1.5 leading-none"
                title="Kamera veya galeriden fiş / ekran görüntüsü tara"
              >
                <i data-lucide="receipt" class="w-3.5 h-3.5 shrink-0"></i>
                <span>Fiş Tara</span>
              </button>
              <input
                id="qa-receipt-input"
                type="file"
                accept="image/*"
                capture="environment"
                onchange="handleReceiptScanFile(event)"
                class="hidden"
              />
            ` : ''}
            <button onclick="closeModal()" class="p-1.5 kf-text-muted">✕</button>
          </div>
        </div>
        <div id="qa-ocr-status" class="hidden mb-3"></div>

        ${!isEdit ? `<div id="qa-templates-bar" class="mb-4">${buildQuickTemplatesBarHTML()}</div>` : ''}

        <form onsubmit="submitQuickAdd(event, '${editId || ''}')" class="space-y-3.5">
          <div>
            <label class="block text-xs kf-text-sec mb-1">İşlem Türü</label>
            <select id="qa-kind" onchange="onQuickAddKindChange()" class="w-full px-3 py-2.5 text-sm font-semibold kf-input">
              <option value="expense" ${kind === 'expense' ? 'selected' : ''}>Nakit / Banka Gideri</option>
              <option value="income" ${kind === 'income' ? 'selected' : ''}>Gelir</option>
              ${banks.length >= 2 ? `<option value="transfer" ${kind === 'transfer' ? 'selected' : ''}>Hesaplar Arası Transfer (Virman)</option>` : ''}
              <option value="eft_fast" ${kind === 'eft_fast' ? 'selected' : ''}>EFT / FAST (3. Kişiye Gönderim)</option>
              ${!isEdit && cards.length > 0 ? '<option value="card_expense">Kredi Kartı Harcaması (Kasadan Düşmez)</option>' : ''}
              <option value="upcoming_income" ${kind === 'upcoming_income' ? 'selected' : ''}>Gelecek (Beklenen Gelir)</option>
              <option value="upcoming_expense" ${kind === 'upcoming_expense' ? 'selected' : ''}>Gidecek (Planlı / Sabit Ödeme)</option>
            </select>
          </div>

          <div class="grid grid-cols-3 gap-2.5">
            <div class="col-span-2">
              <label class="block text-xs kf-text-sec mb-1">Tutar (örn: 140+65+30 veya 450/3)</label>
              <input id="qa-amount" type="text" required value="${tx ? tx.amount : ''}" oninput="previewMathInput(); updateSplitPreview(); updateEftFeePreview(true); updateTransferFeePreview(true);" onblur="applyMathInput(); updateSplitPreview(); updateEftFeePreview(true); updateTransferFeePreview(true);" placeholder="0,00" class="w-full px-3.5 py-2.5 text-base font-mono-num font-bold kf-input" />
              <div id="qa-math-preview" class="text-[11px] kf-text-accent font-mono-num mt-1 hidden"></div>
            </div>
            <div>
              <label class="block text-xs kf-text-sec mb-1">Birim</label>
              <select id="qa-curr" onchange="previewMathInput(); updateSplitPreview(); updateEftFeePreview(true); updateTransferFeePreview(true);" class="w-full px-3 py-2.5 text-sm font-semibold kf-input">${buildCurrencyOptionsHTML(tx ? tx.currency : 'TRY')}</select>
            </div>
          </div>

          <!-- TRANSFER (VİRMAN) HESAP SEÇİCİLERİ + EFT/HAVALE KOMİSYONU -->
          <div id="qa-transfer-wrap" class="${kind === 'transfer' ? '' : 'hidden'} p-3.5 rounded-xl kf-subtle space-y-2.5">
            <div class="text-[11px] kf-text-muted">Gelir/gider grafiklerini etkilemeden iki hesabın arasında anında aktarım yapar.</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label class="block text-[11px] kf-text-sec mb-1">Gönderen Hesap (Çıkış)</label>
                <select id="qa-from-bank" class="w-full px-2.5 py-2 text-xs kf-input">
                  ${banks.map((b) => `<option value="${b.id}" ${defaultFromBank === b.id ? 'selected' : ''}>${escapeHTML(b.name)} (${formatMoney(b.balance, b.currency, true)})</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="block text-[11px] kf-text-sec mb-1">Alıcı Hesap (Giriş)</label>
                <select id="qa-to-bank" class="w-full px-2.5 py-2 text-xs kf-input">
                  ${banks.map((b) => `<option value="${b.id}" ${defaultToBank === b.id ? 'selected' : ''}>${escapeHTML(b.name)} (${formatMoney(b.balance, b.currency, true)})</option>`).join('')}
                </select>
              </div>
            </div>
            <div class="pt-2 border-t kf-divider space-y-2">
              <label class="flex items-start gap-2 cursor-pointer select-none">
                <input id="qa-transfer-fee-enabled" type="checkbox" ${initialTrFeeEnabled ? 'checked' : ''} onchange="toggleTransferFeeFields(this.checked)" class="mt-0.5 w-4 h-4 rounded shrink-0" />
                <div class="text-xs">
                  <div class="font-semibold">EFT / FAST / Havale ücreti kesildi</div>
                  <div class="text-[11px] kf-text-muted">Komisyon yalnızca gönderen hesaptan düşülür, alıcıya net tutar geçer</div>
                </div>
              </label>
              <div id="qa-transfer-fee-fields" class="${initialTrFeeEnabled ? '' : 'hidden'} flex flex-wrap items-center justify-between gap-2 pt-1">
                <div class="flex items-center gap-2">
                  <label for="qa-transfer-fee" class="text-[11px] kf-text-sec font-medium">Komisyon (₺):</label>
                  <input
                    id="qa-transfer-fee"
                    type="text"
                    value="${initialTrFee.toFixed(2)}"
                    data-manual="${isEdit && kind === 'transfer' ? '1' : '0'}"
                    oninput="this.dataset.manual='1'; updateTransferFeePreview(false);"
                    class="w-24 px-2.5 py-1.5 text-xs font-mono-num font-bold kf-input"
                  />
                </div>
                <span class="text-[10px] kf-text-muted">TCMB 2026: 8,37 / 16,76 / 209,38 ₺</span>
              </div>
              <div id="qa-transfer-summary" class="text-[11px] font-mono-num kf-text-sec"></div>
            </div>
          </div>

          <!-- EFT / FAST (3. KİŞİYE GÖNDERİM) KOMİSYON ALANI -->
          <div id="qa-eft-wrap" class="${isEftFast ? '' : 'hidden'} p-3.5 rounded-xl kf-subtle space-y-2.5">
            <label class="flex items-start gap-2.5 cursor-pointer select-none">
              <input id="qa-eft-fee-enabled" type="checkbox" ${initialEftFeeEnabled ? 'checked' : ''} onchange="toggleEftFeeFields(this.checked)" class="mt-0.5 w-4 h-4 rounded shrink-0" />
              <div class="text-xs">
                <div class="font-semibold">EFT / FAST ücreti kesildi</div>
                <div class="text-[11px] kf-text-muted">Aynı banka (havale) veya ücretsiz banka ise tiki kaldırabilirsin</div>
              </div>
            </label>
            <div id="qa-eft-fee-fields" class="${initialEftFeeEnabled ? '' : 'hidden'} pt-2 border-t kf-divider flex flex-wrap items-center justify-between gap-2.5">
              <div class="flex items-center gap-2">
                <label for="qa-eft-fee" class="text-[11px] kf-text-sec font-medium">Banka Komisyonu (₺):</label>
                <input
                  id="qa-eft-fee"
                  type="text"
                  value="${initialEftFee.toFixed(2)}"
                  data-manual="${isEdit ? '1' : '0'}"
                  oninput="this.dataset.manual='1'; updateEftFeePreview(false);"
                  class="w-24 px-2.5 py-1.5 text-xs font-mono-num font-bold kf-input"
                />
              </div>
              <span class="text-[10px] kf-text-muted">TCMB 2026 (BSMV dahil): 8,37 / 16,76 / 209,38 ₺</span>
            </div>
            <div id="qa-eft-summary" class="text-[11px] font-mono-num kf-text-sec"></div>
          </div>

          <div>
            <label class="block text-xs kf-text-sec mb-1">Başlık / Açıklama</label>
            <input id="qa-title" type="text" ${kind === 'transfer' ? '' : 'required'} value="${tx ? escapeHTML(tx.title) : ''}" placeholder="${kind === 'transfer' ? 'Boş bırakılırsa otomatik hesap adları yazılır' : isEftFast ? 'Örn: Ahmet (Kira), Mehmet (Borç)...' : 'Örn: Kahve, Market, Burs...'}" class="w-full px-3.5 py-2 text-sm kf-input" />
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

          <div id="qa-bank-wrap" class="${showBankSelector ? '' : 'hidden'}">
            <label id="qa-bank-label" class="block text-xs kf-text-sec mb-1">${isEftFast ? 'Gönderim Yapılacak Banka Hesabı *' : 'Banka Hesabı *'}</label>
            ${banks.length > 0 ? `
              <select id="qa-bank" ${showBankSelector ? 'required' : ''} class="w-full px-3 py-2 text-sm kf-input">
                ${banks.map((b) => `<option value="${b.id}" ${(tx ? tx.bankAccountId === b.id : banks[0]?.id === b.id) ? 'selected' : ''}>${escapeHTML(b.name)} (${formatMoney(b.balance, b.currency, true)})</option>`).join('')}
              </select>
            ` : `
              <div class="p-2.5 rounded-xl kf-badge-danger text-xs">İşlem eklemek için önce Durum sekmesinden en az bir banka hesabı eklemelisin.</div>
            `}
          </div>

          <div id="qa-card-wrap" class="hidden space-y-2.5 p-3 rounded-xl kf-subtle">
            <div>
              <label class="block text-[11px] kf-text-muted mb-1">Kredi Kartı</label>
              <select id="qa-card-id" onchange="onQuickAddCardChange(this.value)" class="w-full px-2.5 py-2 text-xs kf-input">${cards.map((c) => `<option value="${c.id}" ${c.id === defaultCardId ? 'selected' : ''}>${escapeHTML(c.name)}</option>`).join('')}</select>
            </div>
            <label class="flex items-center gap-2 cursor-pointer select-none pt-0.5">
              <input id="qa-card-is-inst" type="checkbox" onchange="document.getElementById('qa-card-inst-fields')?.classList.toggle('hidden', !this.checked)" class="w-4 h-4 rounded" />
              <span class="text-xs font-medium">Taksitli harcama <span class="text-[11px] kf-text-muted font-normal">(işaretsizse tek çekim)</span></span>
            </label>
            <div id="qa-card-inst-fields" class="hidden grid grid-cols-2 gap-2 pt-1 border-t kf-divider">
              <div>
                <label class="block text-[11px] kf-text-muted mb-1">Taksit Sayısı</label>
                <select id="qa-card-inst" class="w-full px-2 py-1.5 text-xs kf-input">${[2, 3, 4, 6, 9, 12].map((n) => `<option value="${n}">${n} Taksit</option>`).join('')}</select>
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
  if (window.lucide) lucide.createIcons({ nodes: [root] });
  if (isEftFast) updateEftFeePreview(!isEdit);
  if (kind === 'transfer') updateTransferFeePreview(!isEdit);
  setTimeout(() => document.getElementById('qa-amount')?.focus(), 30);
}

// 2026 TCMB mobil/internet bankacılığı EFT/FAST azami ücret kademeleri (%5 BSMV dahil)
function calculateDefaultEftFastFeeTRY(amountTRY) {
  const amt = Math.max(0, Number(amountTRY) || 0);
  if (amt <= 0) return 8.37;
  if (amt <= 8300) return 8.37;
  if (amt <= 399000) return 16.76;
  return 209.38;
}

function toggleEftFeeFields(checked) {
  document.getElementById('qa-eft-fee-fields')?.classList.toggle('hidden', !checked);
  updateEftFeePreview(false);
}

function updateEftFeePreview(recalcAuto = false) {
  const kind = document.getElementById('qa-kind')?.value;
  if (kind !== 'eft_fast') return;

  const amount = evaluateMathExpression(document.getElementById('qa-amount')?.value) || 0;
  const curr = document.getElementById('qa-curr')?.value || 'TRY';
  const amountTRY = amount * getCurrencyRate(curr);
  const enabled = Boolean(document.getElementById('qa-eft-fee-enabled')?.checked);
  const feeEl = document.getElementById('qa-eft-fee');
  const summaryEl = document.getElementById('qa-eft-summary');

  if (recalcAuto && feeEl && feeEl.dataset.manual !== '1') {
    feeEl.value = calculateDefaultEftFastFeeTRY(amountTRY).toFixed(2);
  }

  const feeTRY = enabled ? Math.max(0, evaluateMathExpression(feeEl?.value) || 0) : 0;
  if (!summaryEl) return;

  if (amount <= 0) {
    summaryEl.innerHTML = enabled
      ? `Kesilecek tahmini komisyon: <strong class="kf-text-amber">${formatMoney(feeTRY, 'TRY', true)}</strong>`
      : 'Komisyonsuz gönderim (0,00 ₺)';
    return;
  }

  if (!enabled || feeTRY <= 0) {
    summaryEl.innerHTML = `Hesaptan çıkış: <strong class="kf-text-danger">${formatMoney(amount, curr, true)}</strong> <span class="kf-text-emerald">(Komisyonsuz)</span>`;
    return;
  }

  const totalTRY = Math.round((amountTRY + feeTRY) * 100) / 100;
  summaryEl.innerHTML = `Hesaptan toplam çıkış: <strong class="kf-text-danger">${formatMoney(totalTRY, 'TRY', true)}</strong> (${formatMoney(amount, curr, true)} + ${formatMoney(feeTRY, 'TRY', true)} komisyon)`;
}

function toggleTransferFeeFields(checked) {
  document.getElementById('qa-transfer-fee-fields')?.classList.toggle('hidden', !checked);
  updateTransferFeePreview(true);
}

function updateTransferFeePreview(recalcAuto = false) {
  const kind = document.getElementById('qa-kind')?.value;
  if (kind !== 'transfer') return;

  const amount = evaluateMathExpression(document.getElementById('qa-amount')?.value) || 0;
  const curr = document.getElementById('qa-curr')?.value || 'TRY';
  const amountTRY = amount * getCurrencyRate(curr);
  const enabled = Boolean(document.getElementById('qa-transfer-fee-enabled')?.checked);
  const feeEl = document.getElementById('qa-transfer-fee');
  const summaryEl = document.getElementById('qa-transfer-summary');

  if (recalcAuto && feeEl && feeEl.dataset.manual !== '1') {
    feeEl.value = calculateDefaultEftFastFeeTRY(amountTRY).toFixed(2);
  }

  const feeTRY = enabled ? Math.max(0, evaluateMathExpression(feeEl?.value) || 0) : 0;
  if (!summaryEl) return;

  if (!enabled || feeTRY <= 0) {
    summaryEl.innerHTML = '';
    return;
  }
  if (amount <= 0) {
    summaryEl.innerHTML = `Gönderen hesaptan kesilecek komisyon: <strong class="kf-text-amber">${formatMoney(feeTRY, 'TRY', true)}</strong>`;
    return;
  }
  const totalOutTRY = Math.round((amountTRY + feeTRY) * 100) / 100;
  summaryEl.innerHTML = `Gönderenden çıkış: <strong class="kf-text-danger">${formatMoney(totalOutTRY, 'TRY', true)}</strong> • Alıcıya geçen: <strong class="kf-text-emerald">${formatMoney(amount, curr, true)}</strong>`;
}

function onQuickAddKindChange() {
  const kind = document.getElementById('qa-kind').value;
  const isTransfer = kind === 'transfer';
  const isEftFast = kind === 'eft_fast';
  const banks = appState.data.bankAccounts || [];
  const list = getCategories(kind.includes('income') ? 'income' : 'expense');

  document.getElementById('qa-cat').innerHTML = list.map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join('');
  document.getElementById('qa-transfer-wrap').classList.toggle('hidden', !isTransfer);
  document.getElementById('qa-eft-wrap')?.classList.toggle('hidden', !isEftFast);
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
    titleInput.placeholder = isTransfer
      ? 'Boş bırakılırsa otomatik hesap adları yazılır'
      : isEftFast
      ? 'Örn: Ahmet (Kira), Mehmet (Borç)...'
      : 'Örn: Kahve, Market, Burs...';
  }

  const showBank = shouldShowBankSelectorForKind(kind, banks);
  document.getElementById('qa-bank-wrap').classList.toggle('hidden', !showBank);

  const bankSelect = document.getElementById('qa-bank');
  const bankLabel = document.getElementById('qa-bank-label');
  if (bankSelect) {
    bankSelect.required = Boolean(showBank);
  }
  if (bankLabel) {
    bankLabel.textContent = isEftFast ? 'Gönderim Yapılacak Banka Hesabı *' : 'Banka Hesabı *';
  }

  if (isEftFast) {
    const feeEl = document.getElementById('qa-eft-fee');
    if (feeEl) feeEl.dataset.manual = '0';
    updateEftFeePreview(true);
  }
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
    if (cardId) appState.data.settings.lastSelectedCardId = cardId;
    const isInst = Boolean(document.getElementById('qa-card-is-inst')?.checked);
    const installments = isInst ? (Number(document.getElementById('qa-card-inst')?.value) || 2) : 1;
    const interestRate = isInst ? (parseFloat(String(document.getElementById('qa-card-rate')?.value || '0').replace(',', '.')) || 0) : 0;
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
  const isEftFast = kind === 'eft_fast';
  const isTransfer = kind === 'transfer';
  const storedKind = isEftFast ? 'expense' : kind;
  const eftFeeEnabled = isEftFast && Boolean(document.getElementById('qa-eft-fee-enabled')?.checked);
  const transferFeeEnabled = isTransfer && Boolean(document.getElementById('qa-transfer-fee-enabled')?.checked);
  const bankFeeTRY = eftFeeEnabled
    ? Math.max(0, Math.round((evaluateMathExpression(document.getElementById('qa-eft-fee')?.value) || 0) * 100) / 100)
    : transferFeeEnabled
    ? Math.max(0, Math.round((evaluateMathExpression(document.getElementById('qa-transfer-fee')?.value) || 0) * 100) / 100)
    : 0;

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
  } else {
    if (!title) {
      showToast('Lütfen başlık / açıklama gir.', 'warning');
      return;
    }
    if (!bankAccountId) {
      showToast('Bu işlem için bir banka hesabı seçmelisin. Önce banka hesabı eklediğinden emin ol.', 'warning');
      return;
    }
  }

  const finalTags = isEftFast ? Array.from(new Set([...tags, 'eft-fast'])) : tags;

  if (editId) {
    const idx = appState.data.transactions.findIndex((t) => t.id === editId);
    if (idx !== -1) {
      const oldTx = appState.data.transactions[idx];
      applyTxToBankBalance(oldTx, -1);

      const updatedTx = {
        ...oldTx,
        kind: storedKind,
        isEftFast: isEftFast || undefined,
        bankFeeTRY: (isEftFast || isTransfer) && bankFeeTRY > 0 ? bankFeeTRY : undefined,
        status: storedKind.startsWith('upcoming') ? 'pending' : 'realized',
        title,
        amount,
        currency,
        rateToTRY,
        date,
        category,
        bankAccountId,
        toBankAccountId,
        tags: finalTags,
        note,
        certainty: storedKind === 'upcoming_income' ? document.getElementById('qa-certainty').value : undefined,
        expenseSubtype: storedKind === 'upcoming_expense' ? document.getElementById('qa-subtype').value : oldTx.expenseSubtype
      };

      appState.data.transactions[idx] = updatedTx;
      applyTxToBankBalance(updatedTx, 1);
    }
    showToast('İşlem güncellendi.');
  } else {
    const splitEnabled = storedKind === 'expense' && !isEftFast && Boolean(document.getElementById('qa-split-enabled')?.checked);
    if (splitEnabled) pushUndoSnapshot();

    const newTx = {
      id: uid(),
      kind: storedKind,
      isEftFast: isEftFast || undefined,
      bankFeeTRY: (isEftFast || isTransfer) && bankFeeTRY > 0 ? bankFeeTRY : undefined,
      status: storedKind.startsWith('upcoming') ? 'pending' : 'realized',
      title,
      amount,
      currency,
      rateToTRY,
      date,
      category,
      bankAccountId,
      toBankAccountId,
      tags: splitEnabled ? Array.from(new Set([...finalTags, 'ortak-harcama'])) : finalTags,
      note,
      certainty: storedKind === 'upcoming_income' ? document.getElementById('qa-certainty').value : undefined,
      expenseSubtype: storedKind === 'upcoming_expense' ? document.getElementById('qa-subtype').value : undefined
    };
    appState.data.transactions.unshift(newTx);
    applyTxToBankBalance(newTx, 1);

    const splitRec =
      storedKind === 'expense' && !isEftFast
        ? createSplitReceivableIfEnabled({
            amount,
            currency,
            rateToTRY,
            date,
            title,
            bankAccountId,
            tags: finalTags
          })
        : null;

    if (splitRec) {
      showToast(
        `Harcama kaydedildi ve ${formatMoney(splitRec.amount, currency)} Gelecek (Alacaklar) sekmesine eklendi!`,
        'success',
        { allowUndo: true }
      );
    } else if (isEftFast) {
      showToast(
        bankFeeTRY > 0
          ? `EFT/FAST kaydedildi (+${formatMoney(bankFeeTRY, 'TRY')} banka komisyonu).`
          : 'Komisyonsuz EFT/FAST kaydedildi.'
      );
    } else {
      showToast(
        kind === 'transfer'
          ? bankFeeTRY > 0
            ? `Transfer tamamlandı (+${formatMoney(bankFeeTRY, 'TRY')} komisyon).`
            : 'Hesaplar arası transfer tamamlandı.'
          : 'İşlem kaydedildi.'
      );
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
  if (typeof recordRecentlyDeleted === 'function') {
    const typeLabel = tx.isEftFast
      ? 'EFT / FAST'
      : tx.kind === 'transfer'
      ? 'Transfer'
      : tx.kind === 'income'
      ? 'Gelir'
      : tx.kind === 'upcoming_income'
      ? 'Beklenen Gelir'
      : tx.kind === 'upcoming_expense'
      ? 'Planlı Ödeme'
      : 'Gider';
    recordRecentlyDeleted({
      entityType: 'transaction',
      typeLabel,
      title: tx.title,
      subtitle: `${formatDateTR(tx.date)} • ${tx.category || 'Diğer'}`,
      amount: tx.amount,
      currency: tx.currency || 'TRY',
      payload: JSON.parse(JSON.stringify(tx))
    });
  }
  applyTxToBankBalance(tx, -1);
  appState.data.transactions = appState.data.transactions.filter((t) => t.id !== id);
  persist();
  renderApp();
  showToast('İşlem silindi.', 'info', { allowUndo: true });
}

function onQuickAddCardChange(cardId) {
  if (!cardId) return;
  appState.data.settings.lastSelectedCardId = cardId;
  persist();
}
