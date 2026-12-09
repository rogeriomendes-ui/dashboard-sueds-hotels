'use strict';
const fs = require('node:fs');
const file = 'src/integration-status.cjs';
const code = fs.readFileSync(file, 'utf8');
const start = code.indexOf('function withKpi(');
const end = code.indexOf('async function publishKpi(', start);
if (start < 0 || end < 0 || !code.slice(start,end).includes('snapshot.channels.filter') || !code.includes('withKpi(head.payload, kpi, deskhotel)')) throw Error('Unexpected conference writer');
fs.writeFileSync(file, code.slice(0,start) + `function withKpi(snapshot, kpi, deskhotel = null) {
  if (!snapshot?.channels || !kpi) throw Error('INTEGRATION_BASE_UNAVAILABLE');
  const previous = snapshot.channels.find(c => c.source === 'deskhotel');
  const fresh = deskhotel && (!previous?.available || Date.parse(deskhotel.capturedAt) > Date.parse(previous.capturedAt));
  const now = new Date();
  let channels = snapshot.channels;
  if (fresh) {
    const updated = reconcile({ sources: [deskhotel], kpi }, now).channels.find(c => c.source === 'deskhotel');
    Object.assign(updated, { origin: 'cloud', requestId: deskhotel.requestId });
    channels = channels.map(c => c.source === 'deskhotel' ? updated : c);
  }
  const { capturedAt, from, to, hotels, requestId } = kpi;
  return { ...snapshot, generatedAt: now.toISOString(), channels, kpi: { capturedAt, from, to, hotels, origin: 'cloud', requestId } };
}
` + code.slice(end));
