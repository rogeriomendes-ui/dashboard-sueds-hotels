// Regras de identificação usadas pelo capturador SUEDS em local-sync/src/integration-status.cjs.
const key = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase();
const hotelKey = value => key(value).replace(/SUED'S/g, 'SUEDS');
// Casas Sueds Arraial (DeskHotel) is Sueds Villa Romana in KPI.
const kpiHotelKey = value => hotelKey(value) === 'CASAS SUEDS ARRAIAL' ? 'SUEDS VILLA ROMANA' : hotelKey(value);
// Sueds Experiências exists only in DeskHotel and has no KPI integration.
const excludedHotels = new Set(['SUEDS EXPERIENCIAS', 'SUEDS EXPERIENCIAS PASSEIOS E TRANSFERS']);
// Numeric apartment suffixes belong to the principal RES/DeskHotel reservation.
const locatorKey = value => key(value).replace(/^(RES\d+-\d+)-\d{1,3}$/, '$1').replace(/^(CR\d+)-\d+$/, '$1');
const deskReferences = value => [...new Set((String(value || '').match(/\bCR\d{8,}\b/gi) || []).map(key))];
// A cancelled source reservation is not expected in the KPI sales base.
const isCancelled = record => [record.status, record.lineStatus].some(value => /^(?:CANCELAD[AO](?:\b|$)|CANCELLED$|CANCELED$|CAN(?:\s*-|$)|CAC(?:\s*-|$))/.test(key(value)));
const isExpected = record => record.confirmed && !isCancelled(record);
const isActiveKpi = record => ['CONFIRMADA', 'CONFIRMADO', 'NO HOTEL', 'CHECK IN', 'CHECK-IN', 'CHECKIN', 'RESERVADA', 'RESERVADO'].includes(key(record.status));
function stayKey(hotel, guest, checkin, checkout) {
  const name = String(guest || '').trim().replace(/\s+/g, ' ').toUpperCase();
  if (!name) return null;
  try { return JSON.stringify([kpiHotelKey(hotel), name, date(checkin), date(checkout)]); } catch { return null; }
}
function date(value) {
  const s = String(value || '').trim();
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  const iso = m ? `${m[3]}-${m[2]}-${m[1]}` : s.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || new Date(iso + 'T00:00:00Z').toISOString().slice(0, 10) !== iso) throw new Error('Data inválida na base de conferência.');
  return iso;
}
function reconcile({ sources, kpi }, now = new Date()) {
  const index = new Map();
  const stays = new Map();
  const sourceCodes = new Set(sources.flatMap(s => s.records.filter(r => isExpected(r) || isCancelled(r)).map(r => kpiHotelKey(r.hotel) + '|' + locatorKey(r.code))));
  for (const r of kpi?.records || []) {
    if (!r.code) continue;
    const references = new Set([key(r.code), locatorKey(r.code), key(r.locator), locatorKey(r.locator), ...(r.deskReferences || [])]);
    // A numeric apartment suffix is accepted only when the principal code exists in a channel for this hotel.
    const principal = key(r.locator).match(/^(.+)-\d+$/)?.[1];
    if (principal && sourceCodes.has(kpiHotelKey(r.hotel) + '|' + locatorKey(principal))) references.add(locatorKey(principal));
    // Notes may contain the channel code while Localizador contains an internal KPI code.
    // Only complete tokens matching a captured channel code for the same hotel are evidence.
    for (const token of key(r.referenceText).match(/[A-Z0-9]+(?:-[A-Z0-9]+)*/g) || []) {
      const candidates = [locatorKey(token)];
      const parent = token.match(/^(.+)-\d+$/)?.[1];
      if (parent) candidates.push(locatorKey(parent));
      for (const candidate of candidates) if (sourceCodes.has(kpiHotelKey(r.hotel) + '|' + candidate)) references.add(candidate);
    }
    for (const loc of references) {
      if (!loc) continue;
      const id = kpiHotelKey(r.hotel) + '|' + loc;
      const matches = index.get(id) || new Map();
      matches.set(r.code + '|' + r.status, { code: r.code, status: r.status, locator: r.locator }); index.set(id, matches);
    }
    const stay = stayKey(r.hotel, r.guest, r.checkin, r.checkout);
    if (stay) { const matches = stays.get(stay) || new Map(); matches.set(r.code + '|' + r.status, { code: r.code, status: r.status, locator: r.locator }); stays.set(stay, matches); }
  }
  const channels = ['omnibees', 'cvc', 'juniper', 'deskhotel'].map(source => {
    const input = sources.find(s => s.source === source);
    if (!input) return { source, available: false, records: [] };
    const grouped = new Map();
    for (const r of input.records) {
      if (excludedHotels.has(hotelKey(r.hotel))) continue;
      if (!r.code || !r.hotel) throw new Error('Reserva sem identificação na conferência.');
      const id = hotelKey(r.hotel) + '|' + key(r.code), list = grouped.get(id) || []; list.push(r); grouped.set(id, list);
    }
    const records = [], cancelledRecords = [];
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(now);
    const sourceStays = new Map();
    for (const list of grouped.values()) for (const r of list.filter(isExpected)) {
      const stay = stayKey(r.hotel, r.guest, r.checkin, r.checkout);
      if (stay) { const codes = sourceStays.get(stay) || new Set(); codes.add(r.code); sourceStays.set(stay, codes); }
    }
    for (const list of grouped.values()) {
      const confirmed = list.filter(isExpected);
      if (!confirmed.length) {
        // Retain cancellation evidence for subsequent KPI refreshes. The Portal only
        // conferences stays whose checkout has not passed. Never use name-only matching
        // to accuse an active reservation of missing its cancellation.
        if (!list.every(isCancelled)) continue;
        const r = list[0];
        try { if (date(r.checkout) < today) continue; } catch { continue; }
        const cancelled = { code: r.code, hotel: hotelKey(r.hotel), saleDate: r.saleDate, checkin: r.checkin, checkout: r.checkout, guest: r.guest, status: r.status, lineStatus: r.lineStatus || '' };
        cancelledRecords.push(cancelled);
        const matches = [...(index.get(kpiHotelKey(r.hotel) + '|' + locatorKey(r.code))?.values() || [])].filter(isActiveKpi);
        if (matches.length) records.push({ ...cancelled, situation: 'cancellation_pending', matches, numberMismatch: false });
        continue;
      }
      const r = confirmed[0];
      // Mixed Juniper line states can be a partially cancelled reservation; other conflicts need review.
      const conflict = source !== 'juniper' && list.some(v => !v.confirmed) || new Set(confirmed.map(v => v.saleDate)).size !== 1;
      const covered = kpi && kpi.hotels.some(h => kpiHotelKey(h) === kpiHotelKey(r.hotel)) && r.saleDate >= kpi.from && r.saleDate <= kpi.to;
      let matches = [...(index.get(kpiHotelKey(r.hotel) + '|' + locatorKey(r.code))?.values() || [])];
      let numberMismatch = false;
      const stay = stayKey(r.hotel, r.guest, r.checkin, r.checkout);
      if (!matches.length && covered && !conflict && stay && sourceStays.get(stay)?.size === 1) {
        matches = [...(stays.get(stay)?.values() || [])]; numberMismatch = matches.length > 0;
      }
      const situation = conflict ? 'review' : !covered ? 'uncovered' : matches.length ? 'matched' : 'missing';
      records.push({ code: r.code, hotel: hotelKey(r.hotel), saleDate: r.saleDate, checkin: r.checkin, checkout: r.checkout, guest: r.guest, status: r.status, lineStatus: r.lineStatus || '', situation, matches, numberMismatch });
    }
    return { source, available: true, from: input.from, to: input.to, capturedAt: input.capturedAt, hotels: input.hotels.filter(h => !excludedHotels.has(hotelKey(h))), records, cancelledRecords };
  });
  return { version: 1, generatedAt: now.toISOString(), kpi: kpi ? { capturedAt: kpi.capturedAt, from: kpi.from, to: kpi.to, hotels: kpi.hotels } : null, channels };
}
module.exports = { reconcile, isActiveKpi, key, kpiHotelKey, date };
