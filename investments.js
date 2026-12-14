// =============================================================================
// DiJüzdan v1.6 — Yatırım Portföyü Ekranı Modülü (investments.js)
// Kasa dışı yatırım varlıkları, altın alt türleri, portföy donut grafiği ve kâr/zarar
// =============================================================================

const GOLD_SUBTYPES = [
  { id: 'gram', label: 'Gram Altın', unit: 'gr', gramFactor: 1 },
  { id: 'ceyrek', label: 'Çeyrek Altın', unit: 'adet', gramFactor: 1.63 },
  { id: 'yarim', label: 'Yarım Altın', unit: 'adet', gramFactor: 3.26 },
  { id: 'tam', label: 'Tam Altın', unit: 'adet', gramFactor: 6.52 },
  { id: 'cumhuriyet', label: 'Cumhuriyet (Ata) Altını', unit: 'adet', gramFactor: 6.7 },
  { id: 'bilezik22', label: '22 Ayar Bilezik', unit: 'gr', gramFactor: 0.916 }
];

function getGoldSubtypeObj(subId) {
  return GOLD_SUBTYPES.find((g) => g.id === subId) || null;
}

function inferGoldSubtype(inv) {
  if (inv?.goldSubtype) return getGoldSubtypeObj(inv.goldSubtype);
  if (inv?.type !== 'Altın') return null;
  const n = String(inv?.name || '').toLowerCase();
  if (n.includes('çeyrek') || n.includes('ceyrek')) return getGoldSubtypeObj('ceyrek');
  if (n.includes('yarım') || n.includes('yarim')) return getGoldSubtypeObj('yarim');
  if (n.includes('cumhuriyet') || n.includes('ata')) return getGoldSubtypeObj('cumhuriyet');
  if (n.includes('tam')) return getGoldSubtypeObj('tam');
  if (n.includes('bilezik') || n.includes('22 ayar')) return getGoldSubtypeObj('bilezik22');
  return getGoldSubtypeObj('gram');
}

function renderInvestments(container) {
  const invs = appState.data.investments;
  let cost = 0;
  let val = 0;
  const byType = {};

  invs.forEach((inv) => {
    const c = (Number(inv.quantity) || 0) * (Number(inv.avgCost) || 0);
    const v = (Number(inv.quantity) || 0) * (Number(inv.currentPrice) || 0);
    cost += c;
    val += v;
    byType[inv.type] = (byType[inv.type] || 0) + v;
  });

  const profit = val - cost;
  const pct = cost > 0 ? (profit / cost) * 100 : 0;
  const pieList = Object.entries(byType).map(([name, v]) => ({ name, val: v }));
  const invCenter = formatDonutCenter(val);

  window.__invPieList = pieList;
  window.__invPieTotal = val;

  let cum = 0;
  const invDonut =
    val > 0
      ? `
      <div class="relative flex items-center justify-center my-1">
        <svg id="inv-donut-svg" viewBox="6 6 108 108" class="w-52 h-52 -rotate-90">
          ${pieList
            .map((item, idx) => {
              const p = item.val / val;
              const dash = p * 251.2;
              const off = -cum * 251.2;
              cum += p;
              return `<circle class="donut-slice" data-donut-idx="${idx}" cx="60" cy="60" r="40" fill="transparent" stroke="${CHART_COLORS[idx % CHART_COLORS.length]}" stroke-width="16" stroke-dasharray="${dash} 251.2" stroke-dashoffset="${off}" onmouseenter="onDonutHover(event, 'inv', ${idx})" onmousemove="moveGlassTooltip(event)" onmouseleave="onDonutLeave('inv')" />`;
            })
            .join('')}
        </svg>
        <div id="inv-donut-center" class="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-10">
          <span class="text-[11px] kf-text-muted uppercase tracking-wide">Toplam</span>
          <span class="${invCenter.sizeClass} font-bold font-mono-num mt-0.5 leading-tight">${invCenter.text}</span>
        </div>
      </div>
    `
      : '<div class="text-center text-xs kf-text-muted py-10">Varlık yok</div>';

  container.innerHTML = `
    <div class="space-y-6">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div class="kf-card p-5"><div class="text-xs kf-text-muted">Toplam Maliyet</div><div class="text-2xl font-bold font-mono-num mt-1">${fmtDisplay(cost)}</div></div>
        <div class="kf-card p-5"><div class="text-xs kf-text-muted">Güncel Portföy Değeri</div><div class="text-2xl font-bold font-mono-num kf-text-accent mt-1">${fmtDisplay(val)}</div></div>
        <div class="kf-card p-5"><div class="text-xs kf-text-muted">Toplam Kâr / Zarar</div><div class="text-2xl font-bold font-mono-num mt-1 ${profit >= 0 ? 'kf-text-emerald' : 'kf-text-danger'}">${profit >= 0 ? '+' : ''}${fmtDisplay(profit)} <span class="text-sm">(${pct >= 0 ? '+' : ''}${formatPercentTR(pct, 1)}%)</span></div></div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div class="lg:col-span-8 kf-card overflow-hidden">
          <div class="p-4 border-b kf-divider flex items-center justify-between flex-wrap gap-2">
            <div><h3 class="font-semibold text-sm">Portföy Varlıkları (Kasa Dışı)</h3><p class="text-xs kf-text-muted">Güncel fiyatları doğrudan tablo içinden düzenle</p></div>
            <div class="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onclick="fetchLiveInvestmentPrices()"
                ${appState.invRatesLoading ? 'disabled' : ''}
                class="px-3 py-1.5 rounded-xl kf-btn-ghost text-xs font-semibold flex items-center gap-1.5"
                title="USD, EUR, GBP ve Gram Altın fiyatlarını canlı güncelle"
              >
                <i data-lucide="refresh-cw" class="w-3.5 h-3.5 ${appState.invRatesLoading ? 'animate-spin' : ''}"></i>
                <span>${appState.invRatesLoading ? 'Güncelleniyor...' : 'Fiyatları Güncelle'}</span>
              </button>
              <button onclick="toggleInvForm()" class="px-3 py-1.5 rounded-xl kf-btn-primary text-xs font-medium">+ Varlık Ekle</button>
            </div>
          </div>
          ${appState.invFormOpen ? `
            <form onsubmit="addInvestment(event)" class="p-4 border-b kf-divider kf-subtle space-y-2.5">
              <div class="grid grid-cols-2 sm:grid-cols-6 gap-2">
                <select id="inv-type" onchange="onInvTypeChange()" class="px-2.5 py-2 text-xs kf-input">${INVESTMENT_TYPES.map((t) => `<option value="${t}">${t}</option>`).join('')}</select>
                <select id="inv-gold-sub" onchange="onInvGoldSubtypeChange()" class="px-2.5 py-2 text-xs kf-input">
                  ${GOLD_SUBTYPES.map((g) => `<option value="${g.id}">${g.label}</option>`).join('')}
                </select>
                <input id="inv-name" type="text" required value="Gram Altın" placeholder="Varlık Adı" class="px-3 py-2 text-xs kf-input col-span-2 sm:col-span-1" />
                <input id="inv-qty" type="text" required placeholder="Miktar (gr)" class="px-3 py-2 text-xs font-mono-num kf-input" />
                <input id="inv-cost" type="text" required placeholder="Alış (₺)" class="px-3 py-2 text-xs font-mono-num kf-input" />
                <div class="flex gap-1.5 col-span-2 sm:col-span-1">
                  <input id="inv-price" type="text" placeholder="Güncel (₺)" class="w-full px-2.5 py-2 text-xs font-mono-num kf-input" />
                  <button type="submit" class="px-3 py-2 rounded-xl text-white text-xs font-semibold shrink-0" style="background: var(--accent-emerald);">Ekle</button>
                </div>
              </div>
            </form>
          ` : ''}
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead class="kf-subtle kf-text-muted">
                <tr>
                  <th class="p-2.5 sm:p-3.5">Varlık</th>
                  <th class="p-2.5 sm:p-3.5">Miktar</th>
                  <th class="hidden sm:table-cell p-3.5">Maliyet</th>
                  <th class="p-2.5 sm:p-3.5">Güncel (₺)</th>
                  <th class="p-2.5 sm:p-3.5">Değer</th>
                  <th class="p-2.5 sm:p-3.5">Kâr/Zarar</th>
                  <th class="p-2 sm:p-3.5"></th>
                </tr>
              </thead>
              <tbody class="divide-y kf-divider">
                ${invs.map((inv) => {
                  const v = inv.quantity * inv.currentPrice;
                  const p = v - inv.quantity * inv.avgCost;
                  const pr = inv.avgCost > 0 ? ((inv.currentPrice - inv.avgCost) / inv.avgCost) * 100 : 0;
                  const goldSub = inv.type === 'Altın' ? inferGoldSubtype(inv) : null;
                  const typeLabel = goldSub ? `Altın • ${goldSub.label}` : inv.type;
                  const unitSuffix = goldSub ? ` ${goldSub.unit}` : '';
                  const costLabel = isPrivacyOn() ? '•••• ₺' : `${inv.avgCost.toLocaleString('tr-TR')} ₺`;
                  return `
                    <tr>
                      <td class="p-2.5 sm:p-3.5 align-top sm:align-middle">
                        <div class="font-semibold text-xs sm:text-sm leading-snug">${escapeHTML(inv.name)}</div>
                        <div class="mt-1 flex flex-wrap items-center gap-1.5">
                          <span class="whitespace-nowrap text-[10px] px-1.5 py-0.5 rounded kf-subtle">${escapeHTML(typeLabel)}</span>
                          <span class="sm:hidden text-[10px] font-mono-num kf-text-muted whitespace-nowrap">Maliyet: ${costLabel}</span>
                        </div>
                      </td>
                      <td class="p-2.5 sm:p-3.5 font-mono-num whitespace-nowrap">${inv.quantity}<span class="text-[10px] kf-text-muted">${unitSuffix}</span></td>
                      <td class="hidden sm:table-cell p-3.5 font-mono-num whitespace-nowrap">${costLabel}</td>
                      <td class="p-2.5 sm:p-3.5"><input type="number" step="any" value="${inv.currentPrice}" onchange="updateInvPrice('${inv.id}', this.value)" class="w-16 sm:w-24 px-1.5 sm:px-2 py-1 font-mono-num text-xs kf-input" /></td>
                      <td class="p-2.5 sm:p-3.5 font-mono-num font-semibold whitespace-nowrap">${fmtDisplay(v)}</td>
                      <td class="p-2.5 sm:p-3.5 font-mono-num font-semibold whitespace-nowrap ${p >= 0 ? 'kf-text-emerald' : 'kf-text-danger'}">${p >= 0 ? '+' : ''}${formatPercentTR(pr, 1)}%</td>
                      <td class="p-2 sm:p-3.5 whitespace-nowrap"><button onclick="deleteInv('${inv.id}')" class="kf-text-danger hover:underline">Sil</button></td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
        <div class="lg:col-span-4 kf-card p-5 flex flex-col justify-center">
          <h3 class="font-semibold text-sm mb-4">Portföy Dağılımı</h3>
          ${invDonut}
          <div class="flex flex-wrap gap-2.5 justify-center mt-4">
            ${pieList.map((item, i) => `
              <span onmouseenter="onDonutHover(event, 'inv', ${i})" onmousemove="moveGlassTooltip(event)" onmouseleave="onDonutLeave('inv')" class="text-xs flex items-center gap-1.5 cursor-pointer">
                <span class="w-2.5 h-2.5 rounded-full" style="background:${CHART_COLORS[i % CHART_COLORS.length]}"></span>${escapeHTML(item.name)}
              </span>
            `).join('')}
          </div>
        </div>
      </div>
    </div>
  `;
}

function toggleInvForm() { appState.invFormOpen = !appState.invFormOpen; renderApp(); }

function onInvTypeChange() {
  const typeEl = document.getElementById('inv-type');
  const goldEl = document.getElementById('inv-gold-sub');
  const nameEl = document.getElementById('inv-name');
  const qtyEl = document.getElementById('inv-qty');
  if (!typeEl || !goldEl) return;

  const isGold = typeEl.value === 'Altın';
  goldEl.classList.toggle('hidden', !isGold);

  const defaultGoldLabels = GOLD_SUBTYPES.map((g) => g.label.toLowerCase());
  if (isGold) {
    const sub = getGoldSubtypeObj(goldEl.value) || GOLD_SUBTYPES[0];
    if (nameEl && (!nameEl.value.trim() || defaultGoldLabels.includes(nameEl.value.trim().toLowerCase()))) {
      nameEl.value = sub.label;
    }
    if (qtyEl) qtyEl.placeholder = `Miktar (${sub.unit})`;
  } else {
    if (nameEl && defaultGoldLabels.includes(nameEl.value.trim().toLowerCase())) {
      nameEl.value = '';
    }
    if (qtyEl) qtyEl.placeholder = 'Miktar';
  }
}

function onInvGoldSubtypeChange() {
  const goldEl = document.getElementById('inv-gold-sub');
  const nameEl = document.getElementById('inv-name');
  const qtyEl = document.getElementById('inv-qty');
  if (!goldEl) return;

  const sub = getGoldSubtypeObj(goldEl.value) || GOLD_SUBTYPES[0];
  const defaultGoldLabels = GOLD_SUBTYPES.map((g) => g.label.toLowerCase());
  if (nameEl && (!nameEl.value.trim() || defaultGoldLabels.includes(nameEl.value.trim().toLowerCase()))) {
    nameEl.value = sub.label;
  }
  if (qtyEl) qtyEl.placeholder = `Miktar (${sub.unit})`;
}

function addInvestment(e) {
  e.preventDefault();
  const name = document.getElementById('inv-name').value.trim();
  const type = document.getElementById('inv-type').value;
  const goldSubtype = type === 'Altın' ? (document.getElementById('inv-gold-sub')?.value || 'gram') : undefined;
  const qty = evaluateMathExpression(document.getElementById('inv-qty').value);
  const cost = evaluateMathExpression(document.getElementById('inv-cost').value);
  const price = evaluateMathExpression(document.getElementById('inv-price').value || document.getElementById('inv-cost').value);
  if (!name || !qty || !cost) return;
  appState.data.investments.push({
    id: uid(),
    name,
    type,
    ...(goldSubtype ? { goldSubtype } : {}),
    quantity: qty,
    avgCost: cost,
    currentPrice: price || cost
  });
  appState.invFormOpen = false;
  persist();
  showToast('Varlık portföye eklendi.');
  renderApp();
}

async function fetchLiveInvestmentPrices() {
  if (appState.invRatesLoading) return;
  const invs = appState.data.investments || [];
  if (invs.length === 0) {
    showToast('Güncellenecek yatırım varlığı bulunamadı.', 'info');
    return;
  }

  appState.invRatesLoading = true;
  renderApp();

  try {
    let ratesFromTRY = null;
    try {
      const res = await fetch('https://open.er-api.com/v6/latest/TRY');
      if (res.ok) {
        const json = await res.json();
        if (json?.rates && typeof json.rates === 'object') ratesFromTRY = json.rates;
      }
    } catch {}

    let gramGoldTRY = null;
    try {
      const resGold = await fetch('https://api.gold-api.com/price/XAU');
      if (resGold.ok) {
        const gJson = await resGold.json();
        const ounceUSD = Number(gJson?.price);
        const usdPerTRY = Number(ratesFromTRY?.USD);
        if (ounceUSD > 0 && usdPerTRY > 0) {
          const usdToTRY = 1 / usdPerTRY;
          gramGoldTRY = (ounceUSD / 31.1034768) * usdToTRY;
        }
      }
    } catch {}

    let updated = 0;
    invs.forEach((inv) => {
      const n = String(inv.name || '').toUpperCase();
      if (inv.type === 'Altın' && gramGoldTRY) {
        const sub = inferGoldSubtype(inv) || GOLD_SUBTYPES[0];
        inv.currentPrice = Math.round(gramGoldTRY * sub.gramFactor * 100) / 100;
        updated++;
      } else if (inv.type === 'Döviz' && ratesFromTRY) {
        const matchCode = ['USD', 'EUR', 'GBP', 'CHF', 'CAD', 'AUD', 'JPY'].find((code) => n.includes(code));
        if (matchCode && Number(ratesFromTRY[matchCode]) > 0) {
          inv.currentPrice = Math.round((1 / Number(ratesFromTRY[matchCode])) * 100) / 100;
          updated++;
        }
      }
    });

    if (updated > 0) {
      persist();
      showToast(`${updated} varlığın güncel fiyatı canlı olarak yenilendi!`);
    } else {
      showToast('Otomatik güncellenebilecek döviz veya altın varlığı bulunamadı.', 'info');
    }
  } catch (err) {
    console.warn('Yatırım canlı fiyat hatası:', err);
    showToast('Canlı fiyatlar çekilemedi. İnternet bağlantını kontrol et.', 'warning');
  } finally {
    appState.invRatesLoading = false;
    renderApp();
  }
}

function updateInvPrice(id, val) {
  const num = parseFloat(String(val).replace(',', '.'));
  if (isNaN(num) || num < 0) return;
  const inv = appState.data.investments.find((i) => i.id === id);
  if (inv) {
    inv.currentPrice = num;
    persist();
    renderApp();
  }
}

function deleteInv(id) {
  const inv = appState.data.investments.find((i) => i.id === id);
  if (!inv) return;
  pushUndoSnapshot();
  if (typeof recordRecentlyDeleted === 'function') {
    recordRecentlyDeleted({
      entityType: 'investment',
      typeLabel: 'Yatırım',
      title: inv.name,
      subtitle: `${inv.type} • ${inv.quantity} adet/gr`,
      amountText: fmtDisplay((Number(inv.quantity) || 0) * (Number(inv.currentPrice) || 0), true),
      payload: JSON.parse(JSON.stringify(inv))
    });
  }
  appState.data.investments = appState.data.investments.filter((i) => i.id !== id);
  persist();
  renderApp();
  showToast('Varlık silindi.', 'info', { allowUndo: true });
}