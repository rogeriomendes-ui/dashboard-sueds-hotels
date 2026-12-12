const test = require('node:test');
const assert = require('node:assert/strict');
const {compareCurrent} = require('../lib/integration-current-kpi');
const hotel = 'SUEDS PLAZA', destination = 'SUEDS PREMIUM';
const meta = {from:'2026-01-01',to:'2026-12-11',capturedAt:'2026-12-11T09:00:00Z',hotels:[hotel,destination]};
const booking = {hotel,code:'ABC123',saleDate:meta.to,checkout:meta.to,status:'CON',lineStatus:'OK',situation:'matched',matches:[]};
const out = {hotel,code:'123',locator:'ABC123',status:'Check out',checkout:'11/12/2026'};
const transfer = {...out,status:'Transferência - out'};
const active = {...out,hotel:destination,code:'456',status:'No Hotel'};
function compare(rows, cancelled=false, source='juniper') {
  const ch = {...meta,source,available:true,records:cancelled?[]:[booking],cancelledRecords:cancelled?[{...booking,status:'CAN',lineStatus:'Cancelada'}]:[]};
  return compareCurrent({channels:[ch],kpi:meta},{...meta,capturedAt:'2026-12-11T21:39:02Z',records:rows}).channels[0].records;
}
test('check-out exige hotel, localizador e saída coincidentes e deduplica as linhas',()=>{
  const [r]=compare([{...out,checkout:'2026-12-07'},out,out]);
  assert.equal(r.situation,'matched'); assert.equal(r.stayResult,'checkout'); assert.equal(r.matches.length,1);
  for(const diff of [{checkout:''},{checkout:'2026-12-12'},{hotel:destination},{locator:'XYZ'}]) assert.equal(compare([{...out,...diff}])[0].situation,'review');
  assert.deepEqual(compare([out],true),[]);
  for (const source of ['omnibees','cvc']) {
    assert.equal(compare([out],false,source)[0].stayResult,'checkout');
    assert.equal(compare([{...out,checkout:'2026-12-10'}],false,source)[0].situation,'review');
    assert.deepEqual(compare([out],true,source),[]);
  }
});
test('transferência exige saída na origem e localizador ativo em um único destino', t => {
  t.mock.timers.enable({apis:['Date'], now:Date.parse(meta.capturedAt)});
  const [r]=compare([transfer,active]);
  assert.equal(r.situation,'matched'); assert.equal(r.stayResult,'transfer'); assert.equal(r.matches[0].hotel,destination);
  for(const rows of [[active],[transfer,{...active,status:'Check out'}],[transfer,{...active,locator:'XYZ'}],[transfer,active,{...active,hotel:'SUEDS CABRALIA'}]]) assert.equal(compare(rows)[0].situation,'review');
  for (const source of ['juniper','omnibees','cvc']) {
    const suffixed = [transfer,active].map(r => ({...r,locator:r.locator+'-0'}));
    assert.equal(compare(suffixed,false,source)[0].matches[0].hotel,destination);
    assert.equal(compare([transfer],false,source)[0].situation,'review');
    assert.equal(compare([transfer,active],true,source)[0].situation,'cancellation_pending');
  }
});
