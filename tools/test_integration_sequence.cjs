const test = require('node:test');
const assert = require('node:assert/strict');
const upload = require('../api/portal/integration-status-upload');
const sources = ['omnibees','cvc','juniper','deskhotel'];
for (const changed of [null,...sources]) test('upload preserves results except fresh capture: ' + (changed || 'KPI only'), async t => {
  const old = '2026-12-08T12:00:00Z', fresh = '2026-12-09T10:00:00Z';
  const meta = { capturedAt:old, from:'2026-12-01', to:'2026-12-08', hotels:['SUEDS PLAZA'] };
  const row = {code:'EXT123',hotel:meta.hotels[0],saleDate:meta.from,situation:'matched',matches:[{code:'123'}]};
  const head = {version:1, generatedAt:old, kpi:{...meta,requestId:'old'}, channels:sources.map(source=>({source,...meta,available:true,records:[row]}))};
  const incoming = structuredClone(head);
  incoming.generatedAt = new Date().toISOString();
  incoming.kpi = {...meta,capturedAt:fresh,requestId:'current'};
  for (const c of incoming.channels) {
    if (c.source === changed) c.capturedAt = fresh;
    c.records[0].situation = 'missing'; c.records[0].matches = [];
  }
  let saved;
  t.mock.method(global,'fetch',async (url, options) => {
    if (url.includes('portal_environments')) return Response.json([]);
    if (options.method === 'POST') { saved = JSON.parse(options.body).payload; return Response.json([{id:2}]); }
    return Response.json([{payload:url.includes('id=eq.1') ? head : saved}]);
  });
  process.env.INTEGRATION_STATUS_UPLOAD_TOKEN = 'x'.repeat(40);
  process.env.SUPABASE_SECRET_KEY = 'fixture';
  const res = {setHeader(){},end(body){this.body = JSON.parse(body);}};
  await upload({method:'POST',headers:{authorization:'Bearer ' + 'x'.repeat(40),'if-match':'"1"'},body:incoming},res);
  assert.equal(res.statusCode,200);
  assert.equal(saved.kpi.requestId,'current');
  for(const [i,c] of saved.channels.entries()) {
    if(c.source === changed) assert.equal(c.records[0].situation,'missing');
    else assert.deepEqual(c,head.channels[i]);
  }
});
