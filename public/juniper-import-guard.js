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
const api = { verifyBeforeWrite, verifyAfterWrite };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else window.suedsJuniperImportGuard = api;

})();