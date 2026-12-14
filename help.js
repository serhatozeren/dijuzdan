// =============================================================================
// DiJüzdan v1.6.1 — Rehber, Yardım & S.S.S. (FAQ) Modülü (help.js)
// Sekme rehberi, pratik kullanım ipuçları, arama destekli Sıkça Sorulan Sorular
// =============================================================================

const HELP_SECTIONS = [
  {
    icon: 'layout-dashboard',
    tabId: 'dashboard',
    title: 'Durum (Ana Ekran)',
    badge: 'Özet & Kontrol',
    desc: 'Mevcut kasanı, ay sonuna kadar günlük harcama limitini, yaklaşan ödeme uyarılarını, net varlık çizelgesini ve akıllı aylık içgörülerini tek ekranda görürsün.',
    points: [
      '12 aylık Gelir/Gider grafiğini sağa-sola sürükleyip geçmiş ayları inceleyebilirsin.',
      'Net Varlık Zaman Çizelgesi ile aydan aya net varlık değişimini takip edebilir, dilersen Ayarlar’dan kapatabilirsin.',
      'Kategori Dağılımı donut grafiğinde dilimlere dokunup harcama oranlarını görebilirsin.',
      '"Alırsam Ne Olur?" simülatörüyle gerçek verilerini bozmadan peşin/taksitli alım testi yapabilirsin.',
      'Banka Hesapların, Birikim Hedeflerin (Kumbara) ve Tek Tıkla Aylık Finansal Karne (PDF) buradan yönetilir.'
    ]
  },
  {
    icon: 'calendar-days',
    tabId: 'flow',
    title: 'Günlük Akış',
    badge: 'Takvim & Geçmiş',
    desc: 'Gerçekleşen tüm gelir, gider ve hesaplar arası transfer (virman) işlemlerinin detaylı geçmişi.',
    points: [
      'Harcama Isı Haritası takviminde yeşil (0 ₺), mavi (limit altı) ve kırmızı (limit üstü) günleri görebilirsin.',
      'Bir güne dokunarak sadece o günün harcamalarını filtreleyebilirsin.',
      'Arama kutusundan açıklama, tutar veya #etiket ile anında kayıt bulabilirsin.'
    ]
  },
  {
    icon: 'credit-card',
    tabId: 'cards',
    title: 'Kredi Kartları',
    badge: 'Limit & Taksit',
    desc: 'Kart limitlerini, faizli/faizsiz taksit planlarını, ekstre kesim ve son ödeme tarihlerini takip edersin.',
    points: [
      'Kart harcamaları anlık nakit kasandan düşmez; ekstreyi ödediğinde seçtiğin hesaptan düşülür.',
      'Ekstre Öde ekranında tek tıkla "Asgari" tutarı seçebilir, "Dönemi Kapat & Taksitleri 1 Ay İlerlet" diyebilir veya "Tüm Borç (Taksitler Dahil)" ile kartı tamamen sıfırlayabilirsin.',
      'Kartın asgari ödeme oranını limitine göre otomatik önerilen değerle veya elle düzenleyebilir; asgari ödendikten sonra son ödeme hatırlatıcısının kapandığını görebilirsin.',
      '"Takvim" butonuyla kartın son ödeme gününü .ics olarak takvimine ekleyebilir, 18 farklı kart teması ile kartlarını ayırt edebilirsin.'
    ]
  },
  {
    icon: 'arrow-down-left',
    tabId: 'upcoming_in',
    title: 'Gelecek (Beklenen Gelirler)',
    badge: 'Alacak & Kısmi Tahsilat',
    desc: 'Henüz hesabına geçmemiş burs, maaş, freelance ödeme veya arkadaş alacaklarını takip edersin.',
    points: [
      '"Kesin" işaretli alacaklar Net Kullanılabilir Bakiyene dahil edilir; "Muhtemel" olanlar hariç tutulur.',
      'Alacağının sadece bir kısmı geldiyse "Kısmi Tahsilat" ile o tutarı kasana alıp kalanını açık bırakabilirsin.',
      'Hızlı Ekle’de "Ortak Harcama (Hesabı Bölüş)" seçtiğinde arkadaşlarının payı otomatik buraya alacak olarak düşer.'
    ]
  },
  {
    icon: 'arrow-up-right',
    tabId: 'upcoming_out',
    title: 'Gidecek (Planlı & Sabitler)',
    badge: 'Fatura & Abonelik',
    desc: 'Önümüzdeki faturalar, kira/yurt ödemeleri, abonelikler ve tek seferlik planlı harcamalarını unutmadan yönetirsin.',
    points: [
      '"Geçen Ayın Sabitlerini Bu Aya Aktar" butonuyla düzenli faturalarını tek tıkla yeni aya kopyalayabilirsin.',
      'Kredilerim panelinde çekilen banka, aylık faiz, sigorta/masraf dahil toplam geri ödeme ve taksit ilerlemesini takip edebilir, kilitli taksit tutarıyla veya erken ödeme indirimiyle ödeme alabilirsin.',
      'Abonelik Merkezi panelinde aktif aboneliklerinin yıllık toplam yükünü görüp duraklatabilir, "✓ Ödendi" işleyebilir veya "Takvim" ile .ics hatırlatıcı indirebilirsin.',
      'Planlı ödemelerdeki "Takvim" butonuyla vade gününü .ics dosyası olarak takvimine aktarabilirsin.',
      'Vadesine 3 gün veya daha az kalan ödemeler ve kredi taksitleri Durum sekmesinde otomatik hatırlatma şeridi olarak görünür.'
    ]
  },
  {
    icon: 'trending-up',
    tabId: 'investments',
    title: 'Yatırım (Portföy)',
    badge: 'Kasa Dışı Varlık',
    desc: 'Altın, döviz, hisse, fon veya kripto birikimlerinin maliyet ve güncel kâr/zarar durumunu takip edersin.',
    points: [
      'Yatırımlar günlük harcama limitini etkilemez ama "Toplam Varlık" ve "Net Değer" hesaplarına otomatik eklenir.',
      'Altın seçtiğinde Gram, Çeyrek, Yarım, Tam, Cumhuriyet (Ata) ve 22 Ayar Bilezik seçenekleriyle gram çarpanlı canlı fiyat güncellemesi yapabilirsin.',
      'Tablo içinden güncel birim fiyatı doğrudan düzenleyip anlık kâr/zarar oranını görebilirsin.'
    ]
  },
  {
    icon: 'settings',
    tabId: 'settings',
    title: 'Ayarlar',
    badge: 'Kişiselleştirme & Yedek',
    desc: 'Temanı, 4 haneli PIN kilidini, son silinen kayıtları, canlı döviz kurlarını, kendi gelir/gider kategorilerini, bütçe limitlerini ve yedeklerini yönetirsin.',
    points: [
      'Son Silinenler sekmesinde toast Geri Al süresi kaçsa bile son 10 silinen kaydı tek tıkla geri yükleyebilirsin.',
      'Tek tıkla canlı döviz kurlarını çekebilir veya kendi özel para birimini ekleyebilirsin.',
      '4 Haneli PIN Kilidi ile uygulama açılışında ekstra güvenlik sağlayabilir; Net Varlık Zaman Çizelgesi ve Kredilerim görünümünü açıp kapatabilirsin.',
      'JSON ile tam yedek alabilir veya Excel (CSV) formatında dışa/içe aktarım yapabilirsin.'
    ]
  }
];

const HELP_FAQS = [
  {
    q: 'Yanlışlıkla bir işlemi, kartı, krediyi veya hedefi sildim. Geri alabilir miyim?',
    a: 'Evet! Silme veya ödeme işlemi yaptığında sağ üstte 5,5 saniyeliğine çıkan bildirimdeki "Geri Al" butonuna basarsan hem kayıt hem de banka bakiyen anında eski haline döner. Süreyi kaçırırsan Ayarlar → Son Silinenler sekmesinden son 10 silinen kaydı tek tıkla geri yükleyebilirsin.'
  },
  {
    q: 'Asgari ödeme yaptığımda hatırlatıcı neden kalkıyor ve kartta ne değişiyor?',
    a: 'Ekstre Öde ekranında "Asgari Ödeme Yap" seçtiğinde bu ayın asgari yükümlülüğü tamamlanmış sayılır; dönem kapatılmadan kalan borç ve limit güncellenir, Durum sekmesindeki son ödeme hatırlatıcısı kalkar ve kart üzerinde "✓ Bu ay asgari ödendi" ile tahmini devir faizi görünür.'
  },
  {
    q: 'Kredilerim panelinde taksit tutarı neden kilitli ve erken ödeme indirimi nasıl çalışır?',
    a: 'Taksit öderken yanlışlıkla fazla tutar girilmesini önlemek için tutar kutusu varsayılan olarak kilitlidir. Kampanya veya erken ödeme indirimi varsa "Erken ödeme / indirimli tutar ile öde" kutucuğunu işaretleyip taksit tutarından düşük bir tutar girerek taksiti 1 ay ilerletebilirsin; indirim farkı işlem notuna yazılır.'
  },
  {
    q: 'Kredi eklerken sigorta veya dosya masrafı nasıl hesaplanır?',
    a: 'Kredi formuna Sigorta / Dosya Masrafı girdiğinde toplam geri ödeme tahminine otomatik dahil edilir; istersen Toplam Geri Ödeme kutusuna bankanın kesin ödeme planındaki tutarı doğrudan yazabilirsin.'
  },
  {
    q: 'EFT / FAST gönderiminde banka komisyonu nasıl takip edilir?',
    a: 'Hızlı Ekle’de "EFT / FAST (3. Kişiye Gönderim)" seçtiğinde gönderim yapılacak banka hesabı zorunludur ve tutara göre 2026 TCMB kademeleri otomatik önerilir. Komisyonu elle değiştirebilir veya ücretsiz/aynı banka işlemlerinde tiki kaldırabilirsin; komisyon hesaptan düşülür ve Günlük Akış özetinde takip edilir.'
  },
  {
    q: 'Altın yatırımlarında Çeyrek, Yarım, Tam veya Bilezik nasıl eklenir ve güncellenir?',
    a: 'Yatırım formunda Tür olarak "Altın" seçtiğinde altın alt türü açılır; varlık adı ve miktar birimi (gr/adet) otomatik ayarlanır. "Fiyatları Güncelle" butonuna bastığında seçili alt türe uygun gram çarpanlarıyla güncel fiyat hesaplanır.'
  },
  {
    q: 'Hızlı Ekle ekranında hesap makinesi ve şablonlar nasıl kullanılır?',
    a: 'Tutar kutusuna doğrudan 140+65+30, 450/3 veya 120*2 gibi matematiksel işlemler yazabilirsin; otomatik hesaplanır. Sık girdiğin harcamalar içinse formu doldurup "★ Şablon Kaydet"e basman yeterli; sonraki sefer pencerenin üstündeki chip butona tek dokunuşla tüm alanlar dolar.'
  },
  {
    q: 'Abonelik Merkezi yıllık tutarı nasıl hesaplar?',
    a: 'Gidecek sekmesindeki Abonelik Merkezi, aktif aboneliklerinin aylık tutarını 12 ile çarpıp yıllık aboneliklerle toplayarak yılda toplam ne kadar ödediğini gösterir. Duraklattığın abonelikler yıllık maliyetten düşer.'
  },
  {
    q: 'Aylık Finansal Karne (PDF / Yazdır) nasıl alınır?',
    a: 'Durum sekmesinin en altındaki "Karnayı Görüntüle / PDF" butonuna tıkladığında seçili ayın gelir, gider, kategori dağılımı ve bilanço özeti açılır; "Yazdır / PDF Kaydet" butonuyla doğrudan yazdırabilir veya PDF olarak kaydedebilirsin.'
  },
  {
    q: 'Takvime Aktar (.ics) nasıl çalışır?',
    a: 'Planlı ödemelerdeki, kredi kartlarındaki veya aboneliklerdeki "Takvim" butonuna bastığında 1 gün öncesine hatırlatmalı .ics dosyası indirilir. Dosyayı açarak iPhone Takvim, Google Takvim veya cihaz takvimine tek dokunuşla ekleyebilirsin.'
  },
  {
    q: 'Net Varlık Zaman Çizelgesi nasıl hesaplanır ve kapatılabilir mi?',
    a: 'Aylık net varlık serisi Kasa + Yatırım + Kumbara − Kredi Kartı Borçları mantığıyla hesaplanır ve seçili ayın net varlığı ile önceki aya göre değişimini gösterir. İstersen Ayarlar → Görünüm & Opsiyonel Modüller altından gizleyebilirsin.'
  },
  {
    q: '4 Haneli PIN Kilidi nasıl açılır veya kapatılır?',
    a: 'Ayarlar → Görünüm & Opsiyonel Modüller altından "4 Haneli PIN Kilidi" kutucuğunu işaretleyip 4 rakamlı PIN belirleyebilirsin. Aktifken uygulama açılışında PIN ekranı gelir; dilediğinde PIN’i değiştirebilir, anında kilitleyebilir veya kutucuğu kaldırıp kapatabilirsin.'
  },
  {
    q: 'Fiş / Harcama Hızlı Tarama (OCR) nasıl çalışır?',
    a: 'Hızlı Ekle penceresinin üstündeki "Fiş Tara" butonuyla telefon kamerasından veya galeriden market fişi/ekran görüntüsü seçebilirsin. Tutar, mağaza adı, tarih ve uygun kategori otomatik olarak forma doldurulur; kaydetmeden önce dilediğin gibi düzenleyebilirsin.'
  },
  {
    q: 'Başkalarının yanında bakiyelerimi nasıl gizlerim?',
    a: 'Üst bardaki Göz ikonuna (veya Ayarlar → Gizlilik Modu) tek dokunuşla basman yeterli. Tüm bakiye, grafik ve takvim tutarları anında •••• ₺ şeklinde gizlenir.'
  },
  {
    q: 'Örnek (demo) verileri nasıl temizleyip sıfırdan başlarım?',
    a: 'Durum sekmesinin en üstündeki "Demo Verilerini Temizle" butonuna (veya Ayarlar → Veri Yönetimi) tıklayarak tek dokunuşla sıfırdan başlayabilirsin. Kendi verilerini girdikten sonra yanlışlıkla silmeyi önlemek için 2 aşamalı güvenlik onayı devreye girer.'
  }
];

function setHelpSearch(val) {
  appState.helpSearch = val;
  updateHelpResults();
}

function clearHelpSearch() {
  appState.helpSearch = '';
  const input = document.getElementById('help-search-input');
  if (input) {
    input.value = '';
    input.focus();
  }
  updateHelpResults();
}

function buildHelpResultsHTML() {
  const query = String(appState.helpSearch || '').trim().toLowerCase();

  const filteredSections = HELP_SECTIONS.filter((sec) => {
    if (!query) return true;
    const hay = `${sec.title} ${sec.badge} ${sec.desc} ${sec.points.join(' ')}`.toLowerCase();
    return hay.includes(query);
  });

  const filteredFaqs = HELP_FAQS.filter((item) => {
    if (!query) return true;
    const hay = `${item.q} ${item.a}`.toLowerCase();
    return hay.includes(query);
  });

  return `
    <!-- SEKME & ÖZELLİK REHBERİ -->
    <div class="space-y-3">
      <div class="flex items-center justify-between">
        <h4 class="font-bold text-sm sm:text-base">Neyin Nerede Olduğu (Sekme Rehberi)</h4>
        <span class="text-xs kf-text-muted">${filteredSections.length} bölüm</span>
      </div>

      ${filteredSections.length === 0 ? `
        <div class="kf-card p-6 text-center text-xs kf-text-muted">Aramana uygun rehber bölümü bulunamadı.</div>
      ` : `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          ${filteredSections.map((sec) => `
            <div class="kf-card p-5 flex flex-col justify-between gap-3">
              <div class="space-y-2.5">
                <div class="flex items-start justify-between gap-2">
                  <div class="flex items-center gap-2.5">
                    <span class="p-2 rounded-xl kf-badge-accent shrink-0">
                      <i data-lucide="${sec.icon}" class="w-4 h-4"></i>
                    </span>
                    <div>
                      <div class="font-bold text-sm leading-tight">${escapeHTML(sec.title)}</div>
                      <span class="text-[10px] kf-text-muted">${escapeHTML(sec.badge)}</span>
                    </div>
                  </div>
                  <button onclick="switchTab('${sec.tabId}')" class="px-2.5 py-1 rounded-lg kf-btn-ghost text-[11px] font-semibold shrink-0">Aç →</button>
                </div>
                <p class="text-xs kf-text-sec leading-relaxed">${escapeHTML(sec.desc)}</p>
                <ul class="space-y-1.5 text-[11px] kf-text-muted list-disc pl-4">
                  ${sec.points.map((pt) => `<li>${escapeHTML(pt)}</li>`).join('')}
                </ul>
              </div>
            </div>
          `).join('')}
        </div>
      `}
    </div>

    <!-- SIKÇA SORULAN SORULAR (S.S.S. / FAQ) -->
    <div class="kf-card overflow-hidden">
      <div class="p-5 border-b kf-divider flex items-center justify-between gap-2">
        <div class="flex items-center gap-2.5">
          <span class="p-2 rounded-xl kf-badge-emerald shrink-0">
            <i data-lucide="help-circle" class="w-4 h-4"></i>
          </span>
          <div>
            <h4 class="font-bold text-sm sm:text-base">Sıkça Sorulan Sorular (S.S.S.)</h4>
            <p class="text-xs kf-text-muted">Cevabını görmek istediğin sorunun üzerine tıkla</p>
          </div>
        </div>
        <span class="text-xs kf-text-muted font-mono-num">${filteredFaqs.length} soru</span>
      </div>

      ${filteredFaqs.length === 0 ? `
        <div class="p-8 text-center text-xs kf-text-muted">Aramana uygun soru bulunamadı. Cevabını bulamadığın bir konu varsa Geri Bildirim'den bize yazabilirsin.</div>
      ` : `
        <div class="divide-y kf-divider">
          ${filteredFaqs.map((item, idx) => `
            <details class="group p-4 sm:px-5" ${idx === 0 && !query ? 'open' : ''}>
              <summary class="flex items-center justify-between gap-3 cursor-pointer list-none font-semibold text-xs sm:text-sm select-none">
                <span>${escapeHTML(item.q)}</span>
                <span class="kf-text-muted text-xs transition-transform group-open:rotate-180 shrink-0">▼</span>
              </summary>
              <p class="mt-2.5 text-xs kf-text-sec leading-relaxed pr-4">${escapeHTML(item.a)}</p>
            </details>
          `).join('')}
        </div>
      `}
    </div>
  `;
}

function updateHelpResults() {
  const resultsEl = document.getElementById('help-results-container');
  const clearBtn = document.getElementById('help-search-clear');
  const hasQuery = String(appState.helpSearch || '').trim().length > 0;

  if (clearBtn) clearBtn.classList.toggle('hidden', !hasQuery);
  if (resultsEl) {
    resultsEl.innerHTML = buildHelpResultsHTML();
    if (window.lucide) lucide.createIcons({ nodes: [resultsEl] });
  }
}

function renderHelp(container) {
  const hasQuery = String(appState.helpSearch || '').trim().length > 0;

  container.innerHTML = `
    <div class="space-y-6 max-w-4xl mx-auto">
      <!-- ÜST KARŞILAMA & ARAMA KARTI -->
      <div class="kf-card p-6 sm:p-7 space-y-4">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div class="flex items-start gap-3">
            <span class="p-2.5 rounded-xl kf-badge-accent shrink-0">
              <i data-lucide="book-open" class="w-5 h-5"></i>
            </span>
            <div>
              <h3 class="font-bold text-base sm:text-lg">DiJüzdan Rehberi & Sıkça Sorulan Sorular</h3>
              <p class="text-xs kf-text-muted mt-0.5">
                Hangi sekmenin ne işe yaradığını, pratik kısayolları ve merak edilen tüm detayları burada bulabilirsin.
              </p>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button onclick="openWelcomeModal(0)" class="px-3.5 py-2 rounded-xl kf-btn-ghost text-xs font-semibold flex items-center gap-1.5">
              <i data-lucide="sparkles" class="w-3.5 h-3.5"></i> Tanıtım Turu
            </button>
            <button onclick="switchTab('feedback')" class="px-3.5 py-2 rounded-xl kf-btn-primary text-xs font-semibold flex items-center gap-1.5">
              <i data-lucide="message-square" class="w-3.5 h-3.5"></i> Soru / Öneri Yaz
            </button>
          </div>
        </div>

        <div class="relative">
          <input
            id="help-search-input"
            type="text"
            value="${escapeHTML(appState.helpSearch || '')}"
            oninput="setHelpSearch(this.value)"
            placeholder="Rehberde ara... (örn: taksit, virman, pin, karne, takvim, gizlilik)"
            class="w-full px-4 py-2.5 pr-16 text-sm kf-input"
          />
          <button
            id="help-search-clear"
            type="button"
            onclick="clearHelpSearch()"
            class="${hasQuery ? '' : 'hidden'} absolute right-3 top-1/2 -translate-y-1/2 text-xs kf-text-muted hover:opacity-80"
          >Temizle</button>
        </div>

        <!-- HIZLI İPUÇLARI ŞERİDİ -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 text-xs">
          <div class="p-3 rounded-xl kf-subtle">
            <div class="font-semibold kf-text-accent">⌨️ Hızlı Kısayollar</div>
            <div class="text-[11px] kf-text-muted mt-0.5">Bilgisayarda <code>N</code> veya <code>Ctrl+K</code> ile Hızlı Ekle'yi anında açabilirsin.</div>
          </div>
          <div class="p-3 rounded-xl kf-subtle">
            <div class="font-semibold kf-text-emerald">🧮 Tutar Hesap Makinesi</div>
            <div class="text-[11px] kf-text-muted mt-0.5">Tutar alanına <code>250+85</code> veya <code>900/3</code> yaz; otomatik hesaplanır.</div>
          </div>
          <div class="p-3 rounded-xl kf-subtle">
            <div class="font-semibold kf-text-amber">↩️ 5 Saniyede Geri Al</div>
            <div class="text-[11px] kf-text-muted mt-0.5">Yanlışlıkla sildiğin kaydı üstteki bildirimden tek tıkla geri getir.</div>
          </div>
        </div>
      </div>

      <!-- SADECE SONUÇLARIN GÜNCELLENDİĞİ ALAN -->
      <div id="help-results-container" class="space-y-6">
        ${buildHelpResultsHTML()}
      </div>
    </div>
  `;
}