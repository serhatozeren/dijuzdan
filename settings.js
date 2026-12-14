// =============================================================================
// DiJüzdan v1.6.1 — Ayarlar Ekranı Modülü (settings.js)
// Görünüm temaları, döviz kurları, özel kategoriler, bütçe limitleri ve yedekleme
// =============================================================================

function setSettingsSection(sectionId) {
  appState.settingsSection = sectionId;
  renderApp();
}

function formatDeletedRelativeTime(isoStr) {
  if (!isoStr) return '';
  const ts = new Date(isoStr).getTime();
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (diffSec < 60) return `${diffSec} sn önce`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} dk önce`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} sa önce`;
  return formatDateTR(toISODate(new Date(ts)));
}

function buildRecentlyDeletedSectionHTML() {
  const deletedList = (appState.data.recentlyDeleted || []).slice(0, 10);

  return `
    <div class="kf-card p-5 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 class="font-semibold text-base">Son Silinenler (Son 10)</h3>
          <p class="text-xs kf-text-muted mt-0.5">
            5,5 saniyelik Geri Al süresi kaçsa bile son 10 silinen kaydı buradan tek tıkla geri getirebilirsin.
          </p>
        </div>
        ${deletedList.length > 0 ? `
          <button
            type="button"
            onclick="clearRecentlyDeletedHistory()"
            class="px-3 py-1.5 rounded-xl kf-badge-danger text-xs font-semibold"
          >Listeyi Temizle</button>
        ` : ''}
      </div>

      ${deletedList.length === 0 ? `
        <div class="p-6 rounded-xl kf-subtle text-center text-xs kf-text-muted">
          Henüz silinmiş kayıt bulunmuyor.
        </div>
      ` : `
        <div class="divide-y kf-divider rounded-xl border kf-divider overflow-hidden">
          ${deletedList.map((item) => {
            const amountText = item.amountText || (item.amount != null ? formatMoney(item.amount, item.currency || 'TRY', true) : '');
            const relTime = formatDeletedRelativeTime(item.deletedAt);
            return `
              <div class="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3" style="background-color: var(--bg-card);">
                <div class="min-w-0">
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="font-semibold text-sm truncate">${escapeHTML(item.title || 'Kayıt')}</span>
                    <span class="text-[10px] px-2 py-0.5 rounded-md kf-badge-accent font-semibold">${escapeHTML(item.typeLabel || 'Kayıt')}</span>
                    ${relTime ? `<span class="text-[11px] kf-text-muted">${escapeHTML(relTime)}</span>` : ''}
                  </div>
                  ${item.subtitle ? `<div class="text-xs kf-text-muted mt-0.5 truncate">${escapeHTML(item.subtitle)}</div>` : ''}
                </div>
                <div class="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                  ${amountText ? `<span class="font-mono-num font-bold text-xs sm:text-sm kf-text-sec">${escapeHTML(amountText)}</span>` : ''}
                  <button
                    type="button"
                    onclick="restoreRecentlyDeletedItem('${escapeHTML(item.deletedId)}')"
                    class="px-3 py-1.5 rounded-xl kf-btn-primary text-xs font-semibold shrink-0"
                  >Geri Yükle</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    </div>
  `;
}

function renderSettings(container) {
  const { settings, categoryLimits } = appState.data;
  const currencies = getCurrencies();
  const section = appState.settingsSection || 'general';
  const deletedCount = Math.min(10, (appState.data.recentlyDeleted || []).length);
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
      <!-- AYARLAR İÇ SEKMELERİ -->
      <div class="kf-card p-2 flex items-center gap-1.5 overflow-x-auto text-xs font-semibold">
        <button
          type="button"
          onclick="setSettingsSection('general')"
          class="px-3.5 py-2 rounded-xl whitespace-nowrap transition-all"
          style="${section === 'general' ? 'background: var(--accent-primary); color: #fff;' : 'color: var(--text-secondary);'}"
        >Genel & Yedek</button>
        <button
          type="button"
          onclick="setSettingsSection('deleted')"
          class="px-3.5 py-2 rounded-xl whitespace-nowrap transition-all flex items-center gap-1.5"
          style="${section === 'deleted' ? 'background: var(--accent-primary); color: #fff;' : 'color: var(--text-secondary);'}"
        >
          <span>Son Silinenler</span>
          ${deletedCount > 0 ? `<span class="px-1.5 py-0.5 rounded-full text-[10px] font-mono-num" style="${section === 'deleted' ? 'background: rgba(255,255,255,0.22); color: #fff;' : 'background: var(--bg-subtle); color: var(--text-primary);'}">${deletedCount}</span>` : ''}
        </button>
      </div>

      ${section === 'deleted' ? buildRecentlyDeletedSectionHTML() : `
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
            <input type="checkbox" ${settings.showNetWorthTimeline !== false ? 'checked' : ''} onchange="toggleNetWorthTimelineModule(this.checked)" class="w-4 h-4 rounded" />
            <span>Durum Sekmesinde <strong>Net Varlık Zaman Çizelgesini Göster</strong></span>
          </label>
          <label class="flex items-center gap-2.5 text-sm cursor-pointer">
            <input type="checkbox" ${settings.showLoans !== false ? 'checked' : ''} onchange="toggleLoansModule(this.checked)" class="w-4 h-4 rounded" />
            <span>Gidecek Sekmesinde <strong>Kredilerim Panelini Göster</strong></span>
          </label>
          <label class="flex items-center gap-2.5 text-sm cursor-pointer">
            <input type="checkbox" ${settings.privacyMode ? 'checked' : ''} onchange="togglePrivacyMode()" class="w-4 h-4 rounded" />
            <span><strong>Gizlilik Modu</strong> (Tüm bakiye ve tutarları <code>•••• ₺</code> şeklinde maskele)</span>
          </label>
          <div class="pt-1 flex flex-wrap items-center justify-between gap-2">
            <label class="flex items-center gap-2.5 text-sm cursor-pointer">
              <input type="checkbox" ${settings.pinEnabled && settings.pinHash ? 'checked' : ''} onchange="togglePinLockSetting(this.checked)" class="w-4 h-4 rounded" />
              <span><strong>4 Haneli PIN Kilidi</strong> (Uygulama açılışında kilit ekranı)</span>
            </label>
            <div class="flex items-center gap-2">
              ${settings.pinHash ? `<button type="button" onclick="openPinSetupModal()" class="px-3 py-1 rounded-lg kf-btn-ghost text-xs font-semibold">PIN Değiştir</button>` : ''}
              ${settings.pinEnabled && settings.pinHash ? `<button type="button" onclick="lockAppWithPin()" class="px-3 py-1 rounded-lg kf-btn-ghost text-xs font-semibold">Şimdi Kilitle</button>` : ''}
            </div>
          </div>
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
      `}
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