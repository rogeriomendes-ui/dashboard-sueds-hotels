'use strict';
// Pure composition and persistence contract. The adapter must implement durable CAS.
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const matcher = ['../shared/integration-status.cjs','../../shared/integration-status.cjs','../../local-sync/src/integration-status.cjs']
  .map(file => path.resolve(__dirname,file)).find(file => fs.existsSync(file));
const { key, hotelKey, date, reconcile } = require(matcher);

const HOTELS = ['SUEDS CABRALIA', 'SUEDS PLAZA', 'SUEDS PREMIUM', 'SUEDS SEGUNDO SOL'];
const SOURCES = ['cvc', 'deskhotel', 'juniper', 'omnibees'];
function canon(value) {
  return JSON.stringify(value, (_, v) => v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
}
const digest = v => createHash('sha256').update(canon(v)).digest('hex');
function requireValid(ok, code) { if (!ok) throw new Error(code); }
function strictDate(v) { return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && date(v) === v; }
function normalizeBatch(batch) {
  const { capturedAt, from, to, requestId, records } = batch;
  requireValid(batch.verified === true && /^[\w-]{1,110}$/.test(requestId || '') &&
    Number.isFinite(Date.parse(capturedAt)) && strictDate(from) && strictDate(to) && from <= to &&
    Array.isArray(records) && records.length > 0, 'JUNIPER_INCOMPLETE');
  const cvc = batch.source === 'cvc';
  const roster = cvc ? [...HOTELS,'SUEDS TRANCOSO'] : HOTELS;
  const hotels = new Set(), confirmedPass = new Set(), locatorStates = new Map();
  const normalized = records.map(r => {
    const hotel = hotelKey(r.hotel), code = key(r.code), state = key(r.status), line = key(r.lineStatus);
    const validStatus = cvc
      ? /^RES\d+-\d+$/.test(code) && ['CONFIRMADA','ALTERADA','CANCELADA'].includes(state)
      : /^[A-Z0-9]{5,}$/.test(code) && ['CON','OK','PAG','CAC','CAN'].includes(state) && ['OK','CANCELLED','CANCELADA'].includes(line);
    requireValid(roster.includes(hotel) && validStatus &&
      strictDate(r.saleDate) && r.saleDate >= from && r.saleDate <= to &&
      strictDate(r.checkin) && strictDate(r.checkout) && r.checkout >= r.checkin, 'JUNIPER_INVALID_ROW');
    hotels.add(hotel); confirmedPass.add(line);
    const id = JSON.stringify([hotel, code]);
    const set = locatorStates.get(id) || new Set();
    set.add(line); locatorStates.set(id, set);
    return { code, hotel, saleDate:r.saleDate, checkin:r.checkin, checkout:r.checkout, guest:r.guest || '',
      status:state, lineStatus:line, confirmed:cvc ? state === 'CONFIRMADA' : line === 'OK' && ['CON','OK','PAG'].includes(state) };
  });
  requireValid(cvc || (hotels.size === HOTELS.length && confirmedPass.size === 2), 'JUNIPER_COVERAGE');
  const counts = { sourceRows:normalized.length, reservations:locatorStates.size,
    mixed:[...locatorStates.values()].filter(set => set.size === 2).length };
  return { source:cvc ? 'cvc' : 'juniper', requestId, capturedAt, from, to, hotels:cvc ? [...hotels].sort() : [...HOTELS], records:normalized, counts,
    captureDigest:digest({capturedAt,from,to,records:normalized}) };
}
function compose(current, kpi, batch, now = new Date()) {
  requireValid(current?.version === 1 && Array.isArray(current.channels) &&
    canon(current.channels.map(c=>c.source).sort()) === canon(SOURCES), 'INTEGRATION_BASE_INCOMPLETE');
  const input = normalizeBatch(batch);
  const previous = current.channels.find(c=>c.source===input.source);
  if (previous.requestId === input.requestId) {
    requireValid(!batch.archiveSha256 || previous.archiveSha256 === batch.archiveSha256, 'JUNIPER_REPLAY_CONFLICT');
    requireValid(previous.captureDigest === input.captureDigest, 'JUNIPER_REPLAY_CONFLICT');
    return { next:current, changed:false, counts:input.counts };
  }
  requireValid(!previous.available || (Date.parse(previous.capturedAt) < Date.parse(input.capturedAt) &&
    previous.from >= input.from && previous.to <= input.to), 'JUNIPER_STALE_OR_NARROW');
  requireValid(kpi && current.kpi && Array.isArray(kpi.records) && kpi.records.length > 0 &&
    ['from','to','capturedAt'].every(k=>current.kpi[k]===kpi[k]) &&
    (!current.kpi.requestId || current.kpi.requestId === kpi.requestId) &&
    canon([...current.kpi.hotels].map(hotelKey).sort())===canon([...kpi.hotels].map(hotelKey).sort()), 'KPI_SNAPSHOT_MISMATCH');
  requireValid(now.getTime() > Date.parse(current.generatedAt), 'SNAPSHOT_CLOCK_CONFLICT');
  const updated = reconcile({sources:[input], kpi}, now).channels.find(c=>c.source===input.source);
  Object.assign(updated, {origin:'cloud',requestId:input.requestId,captureDigest:input.captureDigest,sourceCounts:input.counts, ...(batch.archiveSha256 && { archiveSha256:batch.archiveSha256 })});
  return {next:{...current,generatedAt:now.toISOString(),channels:current.channels.map(c=>c.source===input.source?updated:c)},changed:true,counts:input.counts};
}
async function publish({store,kpi,batch,now}) {
  const { id, payload } = await store.loadLatest();
  const outcome = compose(payload,kpi,batch,now);
  if (!outcome.changed) return { verified:true, replayed:true, ...outcome.counts };
  // Must refuse the write if id is no longer current, atomically with the insert.
  const newId = await store.compareAndInsert(id,outcome.next);
  requireValid(newId, 'INTEGRATION_CONCURRENT_WRITE');
  const persisted = await store.loadById(newId);
  requireValid(digest(persisted) === digest(outcome.next),'INTEGRATION_READBACK_FAILED');
  return { verified:true, id:newId, sha256:digest(persisted), ...outcome.counts };
}
module.exports = { normalizeBatch, compose, publish, digest };
