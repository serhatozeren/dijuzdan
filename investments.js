// =============================================================================
// DiJüzdan v1.5.1 — Yatırım Portföyü Ekranı Modülü (investments.js)
// Kasa dışı yatırım varlıkları, portföy dağılım donut grafiği ve kâr/zarar
// =============================================================================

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
        <div class="kf-card p-5"><div class="text-xs kf-text-muted">Toplam Kâr / Zarar</div><div class="text-2xl font-bold font-mono-num mt-1 ${profit >= 0 ? 'kf-text-emerald' : 'kf-text-danger'}">${profit >= 0 ? '+' : ''}${fmtDisplay(profit)} <span class="text-sm">(${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%)</span></div></div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div class="lg:col-span-8 kf-card overflow-hidden">
          <div class="p-4 border-b kf-divider flex items-center justify-between">
            <div><h3 class="font-semibold text-sm">Portföy Varlıkları (Kasa Dışı)</h3><p class="text-xs kf-text-muted">Güncel fiyatları doğrudan tablo içinden düzenle</p></div>
            <button onclick="toggleInvForm()" class="px-3 py-1.5 rounded-xl kf-btn-primary text-xs font-medium">+ Varlık Ekle</button>
          </div>
          ${appState.invFormOpen ? `
            <form onsubmit="addInvestment(event)" class="p-4 border-b kf-divider kf-subtle grid grid-cols-2 sm:grid-cols-5 gap-2">
              <input id="inv-name" type="text" required placeholder="Varlık Adı" class="px-3 py-2 text-xs kf-input" />
              <select id="inv-type" class="px-2.5 py-2 text-xs kf-input">${INVESTMENT_TYPES.map((t) => `<option value="${t}">${t}</option>`).join('')}</select>
              <input id="inv-qty" type="text" required placeholder="Miktar" class="px-3 py-2 text-xs font-mono-num kf-input" />
              <input id="inv-cost" type="text" required placeholder="Alış (₺)" class="px-3 py-2 text-xs font-mono-num kf-input" />
              <div class="flex gap-1.5 col-span-2 sm:col-span-1">
                <input id="inv-price" type="text" placeholder="Güncel (₺)" class="w-full px-2.5 py-2 text-xs font-mono-num kf-input" />
                <button type="submit" class="px-3 py-2 rounded-xl text-white text-xs font-semibold" style="background: var(--accent-emerald);">Ekle</button>
              </div>
            </form>
          ` : ''}
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead class="kf-subtle kf-text-muted">
                <tr><th class="p-3.5">Varlık</th><th class="p-3.5">Miktar</th><th class="p-3.5">Maliyet</th><th class="p-3.5">Güncel (₺)</th><th class="p-3.5">Değer</th><th class="p-3.5">Kâr/Zarar</th><th class="p-3.5"></th></tr>
              </thead>
              <tbody class="divide-y kf-divider">
                ${invs.map((inv) => {
                  const v = inv.quantity * inv.currentPrice;
                  const p = v - inv.quantity * inv.avgCost;
                  const pr = inv.avgCost > 0 ? ((inv.currentPrice - inv.avgCost) / inv.avgCost) * 100 : 0;
                  return `
                    <tr>
                      <td class="p-3.5"><div class="font-semibold text-sm">${escapeHTML(inv.name)}</div><span class="text-[10px] px-1.5 py-0.5 rounded kf-subtle">${escapeHTML(inv.type)}</span></td>
                      <td class="p-3.5 font-mono-num">${inv.quantity}</td>
                      <td class="p-3.5 font-mono-num">${isPrivacyOn() ? '•••• ₺' : `${inv.avgCost.toLocaleString('tr-TR')} ₺`}</td>
                      <td class="p-3.5"><input type="number" step="any" value="${inv.currentPrice}" onchange="updateInvPrice('${inv.id}', this.value)" class="w-24 px-2 py-1 font-mono-num text-xs kf-input" /></td>
                      <td class="p-3.5 font-mono-num font-semibold">${fmtDisplay(v)}</td>
                      <td class="p-3.5 font-mono-num font-semibold ${p >= 0 ? 'kf-text-emerald' : 'kf-text-danger'}">${p >= 0 ? '+' : ''}${pr.toFixed(1)}%</td>
                      <td class="p-3.5"><button onclick="deleteInv('${inv.id}')" class="kf-text-danger hover:underline">Sil</button></td>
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

function addInvestment(e) {
  e.preventDefault();
  const name = document.getElementById('inv-name').value.trim();
  const type = document.getElementById('inv-type').value;
  const qty = evaluateMathExpression(document.getElementById('inv-qty').value);
  const cost = evaluateMathExpression(document.getElementById('inv-cost').value);
  const price = evaluateMathExpression(document.getElementById('inv-price').value || document.getElementById('inv-cost').value);
  if (!name || !qty || !cost) return;
  appState.data.investments.push({ id: uid(), name, type, quantity: qty, avgCost: cost, currentPrice: price || cost });
  appState.invFormOpen = false;
  persist();
  showToast('Varlık portföye eklendi.');
  renderApp();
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
  pushUndoSnapshot();
  appState.data.investments = appState.data.investments.filter((i) => i.id !== id);
  persist();
  renderApp();
  showToast('Varlık silindi.', 'info', { allowUndo: true });
}