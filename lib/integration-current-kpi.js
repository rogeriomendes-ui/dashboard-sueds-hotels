const { reconcile, isActiveKpi } = require('./integration-channel-matcher');

const {juniperStayLookup} = require('./juniper-stay-result');

const sources = new Set(['juniper', 'omnibees', 'cvc']);
function compareCurrent(snapshot, kpi) {
  if (!snapshot) return null;
  if (!Array.isArray(kpi?.records) || !Array.isArray(kpi.hotels) || !kpi.hotels.length ||
      !Number.isFinite(Date.parse(kpi.capturedAt)) || !kpi.from || !kpi.to ||
      Date.parse(kpi.capturedAt) < Date.parse(snapshot.kpi?.capturedAt)) throw Error('Captura KPI indisponível');
  const inputs = snapshot.channels.filter(c => sources.has(c.source) && c.available).map(c => ({
    ...c, records: [
      ...c.records.filter(r => r.situation !== 'cancellation_pending').map(r => ({...r, confirmed:true})),
      ...(c.cancelledRecords || c.records.filter(r => r.situation === 'cancellation_pending')).map(r => ({...r, confirmed:false}))
    ]
  }));
  const result = reconcile({sources:inputs, kpi:{...kpi, records:kpi.records.filter(isActiveKpi)}});
  const channels = snapshot.channels.map(c => {
    if (!sources.has(c.source) || !c.available) return c;
    const before = new Map(c.records.map(r => [JSON.stringify([r.hotel,r.code]),r]));
    const updated = result.channels.find(item => item.source === c.source);
    const resolveStay = c.source === 'juniper' ? juniperStayLookup(c, kpi) : null;
    const records = updated.records.map(r => {
      const old = before.get(JSON.stringify([r.hotel,r.code]));
      if (old?.situation === 'review') return old;
      if (resolveStay && (r.situation === 'missing' || r.numberMismatch)) {
        const stay = resolveStay(r);
        if (stay) return {...r, ...stay, situation:'matched'};
      }
      if (old?.situation === 'matched' && r.situation === 'missing' && Date.parse(c.capturedAt) < Date.parse(kpi.capturedAt)) {
        return {...r,situation:'review'};
      }
      return r;
    });
    if (resolveStay) {
      const existing = new Set(records.map(r => JSON.stringify([r.hotel,r.code])));
      for (const row of updated.cancelledRecords || []) {
        if (existing.has(JSON.stringify([row.hotel,row.code]))) continue;
        const transfer = resolveStay(row, false);
        if (transfer) records.push({...row,...transfer,situation:'cancellation_pending'});
      }
    }
    return {...c,records,comparedKpiAt:kpi.capturedAt};
  });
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
