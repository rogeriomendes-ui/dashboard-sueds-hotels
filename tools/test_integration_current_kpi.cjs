const test = require('node:test');
const assert = require('node:assert/strict');
const {compareCurrent} = require('../lib/integration-current-kpi');
const {report} = require('../lib/integration-status');
const hotel = 'SUEDS PLAZA';
const meta = {from:'2026-01-01',to:'2026-12-11',hotels:[hotel],capturedAt:'2026-12-11T10:00:00Z'};
const external = {hotel,code:'H6C1M6',saleDate:'2026-12-10',checkout:'2027-02-06',status:'Confirmada',situation:'missing',matches:[]};
for (const source of ['juniper','omnibees','cvc']) test(source+' usa o estado ativo do KPI atual para confirmadas e canceladas', () => {
  const cancelled = {...external,code:'CAN123',status:'Cancelada'};
  const snapshot = {version:1,kpi:meta,channels:[{source,available:true,...meta,records:[external],cancelledRecords:[cancelled]}]};
  const kpi = {...meta,capturedAt:'2026-12-11T21:39:02Z',records:[external,cancelled].map((r,i)=>({code:'K'+i,hotel,locator:r.code,status:'Confirmada'}))};
  const result = compareCurrent(snapshot,kpi);
  assert.deepEqual(result.channels[0].records.map(r=>r.situation),['matched','cancellation_pending']);
  for(const row of kpi.records) row.status = 'Cancelada';
  assert.deepEqual(compareCurrent(snapshot,kpi).channels[0].records.map(r=>r.situation),['missing']);
  const pending = report(result,{source,situation:'cancellation_pending'}, {now:new Date('2026-12-11T22:00:00Z'),found:[{action:'manual_cancelled',source,hotel,code:'CAN123',at:meta.capturedAt}]});
  assert.equal(pending.totalDetails,1);
  assert.equal(snapshot.channels[0].records[0].situation,'missing');
});
