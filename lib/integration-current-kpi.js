const { reconcile, isActiveKpi } = require('./integration-channel-matcher');
const { channelStayLookup } = require('./channel-stay-result');
const { SOURCES } = require('./integration-status');

function compareCurrent(snapshot, kpi) {
  if (!snapshot) return null;
  const kpiTime = Date.parse(kpi?.capturedAt);
  const previousKpiTime = Date.parse(snapshot.kpi?.capturedAt);
  const usable = Number.isFinite(kpiTime) && Array.isArray(kpi.records) && kpi.records.length > 0 &&
    Array.isArray(kpi.hotels) && kpi.hotels.length > 0 && kpi.from && kpi.to &&
    (!Number.isFinite(previousKpiTime) || kpiTime >= previousKpiTime);
  // A captura consolidada pode conter resultados calculados antes da chegada do KPI.
  const available = c => Object.hasOwn(SOURCES, c.source) && c.available;
  const ready = c => usable && kpiTime > Date.parse(c.capturedAt);
  const inputs = snapshot.channels.filter(c => available(c) && ready(c)).map(c => ({
    ...c, records: [
      ...c.records.filter(r => r.situation !== 'cancellation_pending').map(r => ({...r, confirmed:true})),
      ...(c.cancelledRecords || c.records.filter(r => r.situation === 'cancellation_pending')).map(r => ({...r, confirmed:false}))
    ]
  }));
  const result = inputs.length && reconcile({sources:inputs, kpi:{...kpi, records:kpi.records.filter(isActiveKpi)}});
  const channels = snapshot.channels.map(c => {
    if (!available(c)) return c;
    if (!ready(c)) return {...c, pendingKpi:true, comparedKpiAt:null, records:[], cancelledRecords:[]};
    const before = new Map(c.records.map(r => [JSON.stringify([r.hotel,r.code]),r]));
    const updated = result.channels.find(item => item.source === c.source);
    const resolveStay = channelStayLookup(c, kpi);
    const records = updated.records.map(r => {
      const old = before.get(JSON.stringify([r.hotel,r.code]));
      if (old?.situation === 'review') return old;
      if (r.situation === 'missing' || r.numberMismatch) {
        const stay = resolveStay(r);
        if (stay) return {...r, ...stay, situation:'matched'};
      }
      if (old?.situation === 'matched' && r.situation === 'missing') {
        return {...r,situation:'review'};
      }
      return r;
    });
    const existing = new Set(records.map(r => JSON.stringify([r.hotel,r.code])));
    for (const row of updated.cancelledRecords || []) {
      if (existing.has(JSON.stringify([row.hotel,row.code]))) continue;
      const transfer = resolveStay(row, false);
      if (transfer) records.push({...row,...transfer,situation:'cancellation_pending'});
    }
    return {...c,records,pendingKpi:false,comparedKpiAt:kpi.capturedAt};
  });
  if (!usable) return {...snapshot,channels,kpi:null};
  const {capturedAt,from,to,hotels,requestId} = kpi;
  return {...snapshot,channels,kpi:{capturedAt,from,to,hotels,requestId}};
}

let cached;
async function currentKpi(snapshot) {
  const minimum = Date.parse(snapshot.kpi?.capturedAt) || 0;
  if (cached && Date.now() < cached.expires && cached.minimum >= minimum) return cached.promise;
  const entry = {minimum,expires:Date.now()+30000};
  entry.promise = (async () => {
    const token = process.env.SUEDS_CAPTURE_API_TOKEN;
    if (!token) throw Error('Captura KPI indisponível');
    const oidc = await require('@vercel/oidc').getVercelOidcToken();
    const response = await fetch('https://sueds-capturas-piloto.vercel.app/integration-kpi', {
      redirect:'error', signal:AbortSignal.timeout(30000),
      headers:{Authorization:'Bearer '+token,'x-vercel-trusted-oidc-idp-token':oidc}
    });
    if (!response.ok) throw Error('Captura KPI indisponível');
    return response.json();
  })().catch(error => { if (cached === entry) cached = undefined; throw error; });
  cached = entry;
  return entry.promise;
}
module.exports = {compareCurrent,currentKpi};
