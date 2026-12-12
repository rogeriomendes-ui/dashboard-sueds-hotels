const test = require('node:test');
const assert = require('node:assert/strict');
const {compareCurrent} = require('../lib/integration-current-kpi');
const {report} = require('../lib/integration-status');
const hotel = 'SUEDS PLAZA';
const meta = {from:'2026-01-01',to:'2026-12-11',hotels:[hotel],capturedAt:'2026-12-11T10:00:00Z'};
const external = {hotel,code:'H6C1M6',saleDate:'2026-12-10',checkout:'2027-02-06',status:'Confirmada',situation:'missing',matches:[]};
for (const source of ['juniper','omnibees','cvc','deskhotel']) test(source+' usa o estado ativo do KPI atual para confirmadas e canceladas', t => {
  t.mock.timers.enable({apis:['Date'], now:Date.parse(meta.capturedAt)});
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

test('cada canal aguarda um KPI posterior, inclusive em horários equivalentes com fusos distintos', () => {
  const channels = ['omnibees','cvc','juniper','deskhotel'].map((source, i) => ({
    ...meta, source, available:true, capturedAt:'2026-12-11T' + (17+i) + ':00:00-03:00',
    comparedKpiAt:meta.capturedAt, records:[external, {...external, code:'CAN', status:'Cancelada', situation:'cancellation_pending'}]
  }));
  const snapshot = {version:1, channels, kpi:meta};
  const original = structuredClone(snapshot);
  const kpi = {...meta, records:[{code:'1', hotel, locator:external.code, status:'Confirmada'}]};
  for (let i=0; i<=4; i++) {
    const capturedAt = new Date(Date.UTC(2026,11,11,20+i)).toISOString();
    const view = compareCurrent(snapshot, {...kpi, capturedAt});
    const data = report(view, {situation:'all'}, {now:new Date('2026-12-12T12:00:00Z'), allDetails:true});
    assert.equal(data.summary.matched,i);
    assert.equal(data.totalDetails,i);
    assert.equal(data.summary.missing,0);
    assert.equal(data.summary.cancellation_pending,0);
    data.channels.forEach((channel,j) => {
      assert.equal(channel.pendingKpi,j>=i);
      assert.equal(channel.comparedKpiAt,j>=i ? null : capturedAt);
      if (j>=i) assert.deepEqual(view.channels[j].records,[]);
    });
  }
  assert.deepEqual(snapshot, original);
});

test('DeskHotel sai de pendente e confere o código CR em Casas Sueds Arraial após o KPI', () => {
  const sale = {...external, hotel:'CASAS SUEDS ARRAIAL', code:'CR12345678901', status:'Aprovado'};
  const channel = {...meta,source:'deskhotel',available:true,hotels:[sale.hotel],capturedAt:'2026-12-11T19:33:41-03:00',records:[sale]};
  const snapshot = {version:1,channels:[channel],kpi:meta};
  const kpi = {...meta, hotels:['SUEDS VILLA ROMANA'], capturedAt:'2026-12-11T18:39:02-03:00',
    records:[{hotel:'SUEDS VILLA ROMANA',code:'123',locator:sale.code+'-1',status:'Confirmada'}]};
  const later = {...kpi,capturedAt:'2026-12-12T06:00:00-03:00'};
  for (const base of [null, kpi, {...later,capturedAt:'inválida'}, {...later,records:[]}]) {
    const view = compareCurrent(snapshot,base);
    assert.equal(view.channels[0].pendingKpi,true);
    assert.equal(view.channels[0].records.length,0);
  }
  assert.equal(compareCurrent(snapshot,later).channels[0].records[0].situation,'matched');
  channel.capturedAt = '2026-12-12T06:00:01-03:00';
  assert.equal(compareCurrent(snapshot,later).channels[0].pendingKpi,true);
  channel.capturedAt = undefined;
  assert.equal(compareCurrent(snapshot,later).channels[0].pendingKpi,true);
});
