// =============================================================================
// DiJüzdan v1.6.1 — Geri Bildirim (Feedback) Modülü (feedback.js)
// Kullanıcıların hata bildirimi, özellik önerisi ve yıldızlı puan göndermesini sağlar.
// Supabase 'dijuzdan_feedback' tablosuna yazar ve cihazda gönderim geçmişi tutar.
// =============================================================================

const FEEDBACK_HISTORY_KEY = 'dijuzdan_v1_feedback_history';

function loadFeedbackHistory() {
  try {
    const raw = localStorage.getItem(FEEDBACK_HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveFeedbackHistory(list) {
  try {
    localStorage.setItem(FEEDBACK_HISTORY_KEY, JSON.stringify(list.slice(0, 20)));
  } catch {}
}

function setFeedbackType(type) {
  appState.feedbackType = type;
  renderApp();
}

function setFeedbackRating(rating) {
  appState.feedbackRating = rating;
  renderApp();
}

function renderFeedback(container) {
  const history = loadFeedbackHistory();
  const types = [
    { id: 'Öneri', label: 'Özellik Önerisi' },
    { id: 'Hata', label: 'Hata Bildirimi' },
    { id: 'Tasarım', label: 'Tasarım / UX' },
    { id: 'Genel', label: 'Genel Yorum' }
  ];

  container.innerHTML = `
    <div class="space-y-6 max-w-4xl mx-auto">
      <div class="kf-card p-6 sm:p-8 space-y-5">
        <div class="flex items-start gap-3">
          <span class="p-2.5 rounded-xl kf-badge-accent shrink-0">
            <i data-lucide="message-square" class="w-5 h-5"></i>
          </span>
          <div>
            <h3 class="font-bold text-base sm:text-lg">DiJüzdan'ı Birlikte Geliştirelim</h3>
            <p class="text-xs kf-text-muted mt-0.5">
              Karşılaştığın bir sorunu, eksikliğini hissettiğin bir özelliği ya da genel deneyimini buradan doğrudan iletebilirsin.
            </p>
          </div>
        </div>

        <form onsubmit="submitFeedback(event)" class="space-y-4">
          <!-- KONU TÜRÜ -->
          <div>
            <label class="block text-xs kf-text-sec mb-2">Geri Bildirim Türü</label>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
              ${types.map((t) => `
                <button
                  type="button"
                  onclick="setFeedbackType('${t.id}')"
                  class="py-2 px-3 rounded-xl text-xs font-semibold border kf-divider transition-all"
                  style="${appState.feedbackType === t.id ? 'background: var(--accent-primary); color: #fff; border-color: var(--accent-primary);' : 'color: var(--text-secondary);'}"
                >
                  ${t.label}
                </button>
              `).join('')}
            </div>
          </div>

          <!-- YILDIZ PUANLAMA -->
          <div>
            <label class="block text-xs kf-text-sec mb-2">DiJüzdan Deneyimin Nasıl?</label>
            <div class="flex items-center gap-1.5">
              ${[1, 2, 3, 4, 5].map((n) => `
                <button
                  type="button"
                  onclick="setFeedbackRating(${n})"
                  class="w-10 h-10 rounded-xl kf-subtle flex items-center justify-center text-lg transition-transform hover:scale-105"
                  style="color: ${n <= appState.feedbackRating ? 'var(--accent-amber)' : 'var(--text-muted)'}; opacity: ${n <= appState.feedbackRating ? '1' : '0.45'};"
                  title="${n} Yıldız"
                >
                  ★
                </button>
              `).join('')}
              <span class="text-xs kf-text-muted ml-2 font-mono-num">${appState.feedbackRating}/5</span>
            </div>
          </div>

          <!-- BAŞLIK & MESAJ -->
          <div>
            <label class="block text-xs kf-text-sec mb-1">Kısa Başlık (İsteğe bağlı)</label>
            <input id="fb-title" type="text" maxlength="100" placeholder="Örn: Kredi kartı ekranında..." class="w-full px-3.5 py-2 text-sm kf-input" />
          </div>

          <div>
            <label class="block text-xs kf-text-sec mb-1">Mesajın</label>
            <textarea id="fb-message" required rows="5" minlength="5" maxlength="1500" placeholder="Fikrini veya yaşadığın durumu detaylıca yazabilirsin..." class="w-full px-3.5 py-2.5 text-sm kf-input resize-y"></textarea>
          </div>

          <div>
            <label class="block text-xs kf-text-sec mb-1">İletişim E-postası (İsteğe bağlı — dönüş yapabilmemiz için)</label>
            <input id="fb-email" type="email" value="${escapeHTML(appState.user?.email || '')}" placeholder="ornek@mail.com" class="w-full px-3.5 py-2 text-sm kf-input" />
          </div>

          <div class="pt-1 flex items-center justify-between gap-3 flex-wrap">
            <span class="text-[11px] kf-text-muted">Sürüm: ${APP_VERSION} • ${window.innerWidth < 768 ? 'Mobil' : 'Masaüstü'}</span>
            <button id="fb-submit-btn" type="submit" class="px-5 py-2.5 rounded-xl kf-btn-primary text-xs font-semibold flex items-center gap-1.5">
              <i data-lucide="send" class="w-3.5 h-3.5"></i> Geri Bildirimi Gönder
            </button>
          </div>
        </form>
      </div>

      ${history.length > 0 ? `
        <div class="kf-card overflow-hidden">
          <div class="p-4 border-b kf-divider flex items-center justify-between">
            <h4 class="font-semibold text-sm">Gönderdiğin Geri Bildirimler (${history.length})</h4>
            <span class="text-[11px] kf-text-muted">Bu cihazdaki geçmiş</span>
          </div>
          <div class="divide-y kf-divider">
            ${history.map((item) => `
              <div class="p-4 space-y-1.5">
                <div class="flex items-center justify-between gap-2 flex-wrap">
                  <div class="flex items-center gap-2">
                    <span class="px-2 py-0.5 rounded-md kf-badge-accent text-[11px] font-semibold">${escapeHTML(item.category)}</span>
                    <span class="text-xs font-semibold">${escapeHTML(item.title || 'Geri Bildirim')}</span>
                  </div>
                  <div class="flex items-center gap-2 text-[11px] kf-text-muted">
                    <span style="color: var(--accent-amber);">${'★'.repeat(item.rating || 5)}</span>
                    <span>${escapeHTML(item.dateLabel || '')}</span>
                    <span class="px-1.5 py-0.5 rounded ${item.synced ? 'kf-badge-emerald' : 'kf-badge-amber'}">${item.synced ? 'İletildi' : 'Yerel Kayıt'}</span>
                  </div>
                </div>
                <p class="text-xs kf-text-sec whitespace-pre-line">${escapeHTML(item.message)}</p>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}
    </div>
  `;
}

async function submitFeedback(e) {
  e.preventDefault();
  const title = document.getElementById('fb-title')?.value.trim() || '';
  const message = document.getElementById('fb-message')?.value.trim() || '';
  const contactEmail = document.getElementById('fb-email')?.value.trim() || '';
  const btn = document.getElementById('fb-submit-btn');

  if (message.length < 5) {
    showToast('Lütfen en az 5 karakterlik bir mesaj yaz.', 'warning');
    return;
  }

  if (btn) btn.disabled = true;
  let synced = false;

  const payload = {
    user_id: appState.user?.id || null,
    email: contactEmail || appState.user?.email || null,
    category: appState.feedbackType || 'Öneri',
    rating: appState.feedbackRating || 5,
    title: title || null,
    message,
    app_version: APP_VERSION,
    device_info: `${window.innerWidth < 768 ? 'Mobil' : 'Masaüstü'} • ${appState.data.settings.theme}`
  };

  if (sbClient) {
    try {
      const { error } = await sbClient.from(SUPABASE_FEEDBACK_TABLE).insert(payload);
      if (!error) {
        synced = true;
      } else {
        console.warn('Feedback tablosu yazma uyarısı:', error.message);
      }
    } catch (err) {
      console.warn('Feedback gönderim hatası:', err);
    }
  }

  const history = loadFeedbackHistory();
  history.unshift({
    id: uid(),
    category: payload.category,
    rating: payload.rating,
    title: payload.title || `${payload.category} Mesajı`,
    message: payload.message,
    dateLabel: formatDateTR(getTodayISO()),
    synced
  });
  saveFeedbackHistory(history);

  if (btn) btn.disabled = false;
  renderApp();

  if (synced) {
    showToast('Geri bildirimin için çok teşekkürler! Başarıyla iletildi.');
  } else {
    showToast('Geri bildirimin kaydedildi (Supabase dijuzdan_feedback tablosu kuruluysa buluta da düşer).', 'info');
  }
}