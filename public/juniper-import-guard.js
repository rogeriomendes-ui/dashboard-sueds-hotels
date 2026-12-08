(function () {
'use strict';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const INSTANT = /T.*(?:Z|[+-]\d{2}:\d{2})$/i;
const isInstant = v => typeof v === 'string' && INSTANT.test(v) && Number.isFinite(Date.parse(v));
const fail = code => { throw Object.assign(new Error(code), { code }); };
const validDay = v => typeof v === 'string' && DAY.test(v) && Number.isFinite(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 10) === v;
const validPeriod = c => validDay(c?.from) && validDay(c?.to) && c.from <= c.to;
const validCount = v => Number.isSafeInteger(v) && v >= 0;

function verifyBeforeWrite(expected, card) {
  if (expected?.source !== 'juniper' || expected.kind !== 'reservas' ||
      !validPeriod(expected) || !isInstant(expected.capturedAt) ||
      expected.hotels !== 4 || !validCount(expected.reservations) ||
      !validCount(expected.sourceRows) || expected.sourceRows < expected.reservations) {
    fail('JUNIPER_EXPECTATION_INVALID');
  }
  if (card?.source !== 'juniper' || card.kind !== 'reservas') fail('JUNIPER_STATUS_UNKNOWN');
  if (card.status === 'aguardando') return;
  if (card.status !== 'concluido' || !isInstant(card.capturedAt) || !validPeriod(card) ||
      !(card.origin == null || ['notebook', 'cloud'].includes(card.origin))) fail('JUNIPER_STATUS_UNKNOWN');
  if (Date.parse(card.capturedAt) >= Date.parse(expected.capturedAt)) {
    fail(card.origin === 'notebook' ? 'JUNIPER_NOTEBOOK_SAME_OR_NEWER' :
      card.origin === 'cloud' ? 'JUNIPER_CLOUD_SAME_OR_NEWER' : 'JUNIPER_SAME_OR_NEWER');
  }
  if (expected.from > card.from || expected.to < card.to) fail('JUNIPER_PERIOD_REGRESSION');
}

function verifyAfterWrite(expected, receipt, card) {
  // receiptId must be the importer's documented ID, never a hash, job ID, or fallback.
  const id = receipt?.receiptId;
  if (receipt?.verified !== true || typeof id !== 'string' || !id.trim()) fail('JUNIPER_RECEIPT_MISSING');
  if (card?.source !== 'juniper' || card.kind !== 'reservas' || card.status !== 'concluido' ||
      card.origin !== 'cloud' || card.from !== expected.from || card.to !== expected.to ||
      !isInstant(card.capturedAt) || Date.parse(card.capturedAt) !== Date.parse(expected.capturedAt) ||
      card.hotels !== expected.hotels || card.sourceRows !== expected.sourceRows ||
      card.reservations !== expected.reservations) fail('JUNIPER_READBACK_MISMATCH');
  const time = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'medium'
  }).format(new Date(card.capturedAt));
  return { receiptId: id, verified: true, origin: 'Nuvem', capturedAt: card.capturedAt,
    brasilia: time, from: card.from, to: card.to, hotels: card.hotels,
    sourceRows: card.sourceRows, reservations: card.reservations };
}

// Consolidated exports keep one original workbook per line state. Each workbook
// covers the complete requested period; the receiver verifies all hotel/state rows.
const consolidatedFormat = 'juniper-consolidated-v1';
const consolidatedName = (state, period) =>
  'juniper-' + state + '-' + period.from + '-' + period.to + '.xls';
function verifyConsolidatedManifest(manifest, files, now = Date.now()) {
  const {period, entries, capturedAt, expectedCounts} = manifest || {};
  if (manifest?.format !== consolidatedFormat || !validPeriod(period) ||
      !isInstant(capturedAt) || Date.parse(capturedAt) > now + 60000 ||
      new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo'}).format(new Date(capturedAt)) <= period.to ||
      !Array.isArray(entries) || entries.length !== 2 || !Array.isArray(files) || files.length !== 3 ||
      new Set(files.map(file=>file.name)).size !== 3 || !files.some(file=>file.name==='manifest.json'))
    fail('JUNIPER_MANIFEST_MISMATCH');
  const remaining = new Set(['OK','Cancelada']);
  let rows = 0;
  for (const entry of entries) {
    const {lineFilter, queryPeriod, inputRows, sourceRows, file, sha256} = entry || {};
    if (!remaining.delete(lineFilter) || entry.hotel != null ||
        entry.period?.from !== period.from || entry.period?.to !== period.to ||
        !validPeriod(queryPeriod) || queryPeriod.from > period.from || queryPeriod.to < period.to ||
        !isInstant(entry.capturedAt) || Date.parse(entry.capturedAt) !== Date.parse(capturedAt) ||
        !validCount(inputRows) || inputRows >= 9000 || !validCount(sourceRows) || sourceRows < 4 || sourceRows > inputRows ||
        file !== consolidatedName(lineFilter,period) || !/^[a-f0-9]{64}$/.test(sha256 || '') ||
        !files.some(f=>f.name===file && f.sha256===sha256))
      fail('JUNIPER_MANIFEST_MISMATCH');
    rows += sourceRows;
  }
  if (remaining.size !== 0 || expectedCounts?.sourceRows !== rows ||
      !validCount(expectedCounts.reservations) || expectedCounts.reservations < 4 ||
      expectedCounts.reservations > rows)
    fail('JUNIPER_MANIFEST_MISMATCH');
}

function verifyCoverage(manifest) {
  const hotels = ['SUEDS CABRALIA','SUEDS PLAZA','SUEDS PREMIUM','SUEDS SEGUNDO SOL'];
  const states = ['OK','Cancelada'];
  const range = manifest.period;
  if (!validPeriod(range) || !Array.isArray(manifest.entries) || manifest.entries.length > 300)
    fail('JUNIPER_MANIFEST_MISMATCH');
  const groups = new Map();
  for (const entry of manifest.entries) {
    const hotel = String(entry?.hotel ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toUpperCase();
    const state = entry?.lineFilter, part = entry?.period, query = entry?.queryPeriod;
    if (!hotels.includes(hotel) || !states.includes(state) || !validPeriod(part) || !validPeriod(query) ||
        part.from < range.from || part.to > range.to || query.from > part.from || query.to < part.to)
      fail('JUNIPER_MANIFEST_MISMATCH');
    const key = hotel + '|' + state;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(part);
  }
  for (const hotel of hotels) for (const state of states) {
    const parts = groups.get(hotel + '|' + state) || [];
    let next = Date.parse(range.from);
    for (const part of parts.sort((a,b)=>a.from.localeCompare(b.from))) {
      if (Date.parse(part.from) !== next) throw Error('Os períodos Juniper devem ser contínuos, sem lacunas nem sobreposição.');
      next = Date.parse(part.to) + 86400000;
    }
    if (next !== Date.parse(range.to) + 86400000) fail('JUNIPER_INCOMPLETE_COVERAGE');
  }
}
const api = { verifyBeforeWrite, verifyAfterWrite, verifyCoverage, verifyConsolidatedManifest, consolidatedFormat };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else window.suedsJuniperImportGuard = api;

})();