// =============================================================================
// DiJüzdan v1.5.1 — Takvime Aktar (.ics) Modülü (ics-export.js)
// Planlı ödemeleri, kredi kartı son ödeme günlerini ve abonelik yenilemelerini
// sıfır sunuculu standart .ics takvim dosyasına dönüştürüp indirir.
// =============================================================================

function escapeICSValue(text) {
  return String(text ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function formatICSDateOnly(isoDate) {
  const clean = String(isoDate || getTodayISO()).replace(/[^0-9]/g, '');
  if (clean.length >= 8) {
    return clean.slice(0, 8);
  }
  return getTodayISO().replace(/-/g, '');
}

function addDaysToISODate(isoDate, daysToAdd) {
  const parts = String(isoDate || getTodayISO()).split('-').map(Number);
  const d = new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
  d.setDate(d.getDate() + (Number(daysToAdd) || 0));
  return toISODate(d);
}

function getNextMonthlyDayISO(dayOfMonth) {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const today = now.getDate();
  const clampedDay = Math.min(31, Math.max(1, Number(dayOfMonth) || 1));

  const maxThisMonth = new Date(y, m + 1, 0).getDate();
  if (clampedDay >= today) {
    return toISODate(new Date(y, m, Math.min(clampedDay, maxThisMonth)));
  }
  const maxNextMonth = new Date(y, m + 2, 0).getDate();
  return toISODate(new Date(y, m + 1, Math.min(clampedDay, maxNextMonth)));
}

function getNextYearlyDayISO(dayOfMonth) {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const today = now.getDate();
  const clampedDay = Math.min(31, Math.max(1, Number(dayOfMonth) || 1));
  const maxThisMonth = new Date(y, m + 1, 0).getDate();

  if (clampedDay >= today) {
    return toISODate(new Date(y, m, Math.min(clampedDay, maxThisMonth)));
  }
  const maxNextYearMonth = new Date(y + 1, m + 1, 0).getDate();
  return toISODate(new Date(y + 1, m, Math.min(clampedDay, maxNextYearMonth)));
}

function buildICSFileContent({ uidStr, summary, description, startISO, rrule = '' }) {
  const startICS = formatICSDateOnly(startISO);
  const endICS = formatICSDateOnly(addDaysToISODate(startISO, 1));
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//DiJuzdan//Kisisel Finans//TR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${escapeICSValue(uidStr)}@dijuzdan`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${startICS}`,
    `DTEND;VALUE=DATE:${endICS}`,
    ...(rrule ? [`RRULE:${rrule}`] : []),
    `SUMMARY:${escapeICSValue(summary)}`,
    `DESCRIPTION:${escapeICSValue(description)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeICSValue(summary)}`,
    'TRIGGER:-P1D',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  ];

  return lines.join('\r\n');
}

function triggerICSDownload(filename, icsContent) {
  try {
    const safeName = String(filename || 'dijuzdan-hatirlatici.ics')
      .toLowerCase()
      .replace(/[^a-z0-9ğüşıöç._-]+/gi, '-')
      .replace(/^-+|-+$/g, '') || 'dijuzdan-hatirlatici';
    const finalName = safeName.endsWith('.ics') ? safeName : `${safeName}.ics`;

    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = finalName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch (err) {
    console.error('ICS indirme hatası:', err);
    return false;
  }
}

function exportUpcomingExpenseToICS(txId) {
  try {
    const tx = (appState.data.transactions || []).find((t) => t.id === txId);
    if (!tx) return;

    const amountFormatted = formatMoney(tx.amount, tx.currency || 'TRY', true);
    const isFixed = tx.expenseSubtype === 'sabit';
    const ics = buildICSFileContent({
      uidStr: `upcoming-${tx.id}`,
      summary: `Ödeme: ${tx.title} (${amountFormatted})`,
      description: `DiJüzdan planlı ödeme hatırlatması\nTutar: ${amountFormatted}\nKategori: ${tx.category || 'Diğer'}\nTarih: ${formatDateTR(tx.date)}${tx.note ? `\nNot: ${tx.note}` : ''}`,
      startISO: tx.date || getTodayISO(),
      rrule: isFixed ? 'FREQ=MONTHLY' : ''
    });

    if (triggerICSDownload(`dijuzdan-odeme-${tx.title}.ics`, ics)) {
      showToast(`"${tx.title}" takvim dosyası (.ics) indirildi.`);
    } else {
      showToast('Takvim dosyası oluşturulamadı.', 'warning');
    }
  } catch (err) {
    console.error('Planlı ödeme ICS hatası:', err);
    showToast('Takvime aktarılırken bir hata oluştu.', 'warning');
  }
}

function exportCreditCardDueToICS(cardId) {
  try {
    const card = (appState.data.creditCards || []).find((c) => c.id === cardId);
    if (!card) return;

    const dueDay = Math.min(31, Math.max(1, Number(card.dueDay) || 1));
    const startISO = getNextMonthlyDayISO(dueDay);
    const st = typeof computeCardStats === 'function' ? computeCardStats(card) : null;
    const dueAmountText = st ? fmtDisplay(st.periodDueTotal, true) : '';

    const ics = buildICSFileContent({
      uidStr: `card-due-${card.id}`,
      summary: `${card.name} Son Ödeme Günü${dueAmountText ? ` (${dueAmountText})` : ''}`,
      description: `DiJüzdan kredi kartı son ödeme günü hatırlatması\nKart: ${card.name}${card.bankName ? ` (${card.bankName})` : ''}\nSon Ödeme Günü: Her ayın ${dueDay}. günü${dueAmountText ? `\nDönem Sonu Borç: ${dueAmountText}` : ''}`,
      startISO,
      rrule: `FREQ=MONTHLY;BYMONTHDAY=${dueDay}`
    });

    if (triggerICSDownload(`dijuzdan-${card.name}-son-odeme.ics`, ics)) {
      showToast(`"${card.name}" son ödeme günü takvim dosyası (.ics) indirildi.`);
    } else {
      showToast('Takvim dosyası oluşturulamadı.', 'warning');
    }
  } catch (err) {
    console.error('Kart ICS hatası:', err);
    showToast('Takvime aktarılırken bir hata oluştu.', 'warning');
  }
}

function exportSubscriptionToICS(subId) {
  try {
    const sub = (appState.data.subscriptions || []).find((s) => s.id === subId);
    if (!sub) return;

    const billingDay = Math.min(31, Math.max(1, Number(sub.billingDay) || 1));
    const isYearly = sub.cycle === 'yearly';
    const startISO = isYearly ? getNextYearlyDayISO(billingDay) : getNextMonthlyDayISO(billingDay);
    const amountFormatted = formatMoney(sub.amount, sub.currency || 'TRY', true);

    const ics = buildICSFileContent({
      uidStr: `sub-${sub.id}`,
      summary: `Abonelik: ${sub.name} (${amountFormatted})`,
      description: `DiJüzdan düzenli abonelik yenileme hatırlatması\nAbonelik: ${sub.name}\nTutar: ${amountFormatted} (${isYearly ? 'Yıllık' : 'Aylık'})\nYenileme Günü: ${billingDay}. gün`,
      startISO,
      rrule: isYearly ? 'FREQ=YEARLY' : `FREQ=MONTHLY;BYMONTHDAY=${billingDay}`
    });

    if (triggerICSDownload(`dijuzdan-abonelik-${sub.name}.ics`, ics)) {
      showToast(`"${sub.name}" abonelik takvim dosyası (.ics) indirildi.`);
    } else {
      showToast('Takvim dosyası oluşturulamadı.', 'warning');
    }
  } catch (err) {
    console.error('Abonelik ICS hatası:', err);
    showToast('Takvime aktarılırken bir hata oluştu.', 'warning');
  }
}