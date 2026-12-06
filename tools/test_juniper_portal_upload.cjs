const test=require('node:test'),assert=require('node:assert/strict'),{submitJuniperForm}=require('./juniper-prep/portal-hml.cjs');
const {createHash}=require('node:crypto');
const sha=b=>createHash('sha256').update(b).digest('hex');
async function browserFlow(mode){
  const current={source:'juniper',kind:'reservas',status:'concluido',origin:null,capturedAt:'2026-11-24T19:26:19Z',from:'2026-01-01',to:'2026-11-23',hotels:4,sourceRows:8,reservations:4};
  const expected={...current,origin:'cloud',capturedAt:'2026-11-29T02:46:26Z',to:'2026-11-27'};
  const hotels=['SUEDS CABRALIA','SUEDS PLAZA','SUEDS PREMIUM','SUEDS SEGUNDO SOL'];
  const slugs=['cabralia','plaza','premium','segundo-sol'];
  const entries=[],rows=[];
  for(const [i,hotel] of hotels.entries()) for(const lineFilter of ['OK','Cancelada']) {
    for(const period of [{from:expected.from,to:'2026-06-30'},{from:'2026-07-01',to:expected.to}]) {
      const name=`juniper-${slugs[i]}-${lineFilter==='OK'?'ok':'cancelada'}-${period.from}-${period.to}.xls`;
      const bytes=Buffer.from('synthetic fixture '+name);
      rows.push({name,bytes});
      entries.push({hotel,lineFilter,period,queryPeriod:{...period},capturedAt:expected.capturedAt,
        file:name,sha256:sha(bytes),inputRows:1,sourceRows:1});
    }
  }
  expected.sourceRows=16;
  const plan={format:'juniper-hotel-v1',period:{from:expected.from,to:expected.to},capturedAt:expected.capturedAt,
    expectedCounts:{sourceRows:16,reservations:4},entries};
  if(mode==='gap')entries[1].period.from='2026-07-02';
  if(mode==='overlap')entries[1].period.from='2026-06-30';
  if(mode==='gap'||mode==='overlap') {
    const e=entries[1];e.queryPeriod={...e.period};
    e.file=`juniper-cabralia-ok-${e.period.from}-${e.period.to}.xls`;rows[1].name=e.file;
  }
  if(mode==='missing')entries.splice(0,2);
  if(mode==='hash')entries[0].sha256='0'.repeat(64);
  if(mode==='extra')rows.push({name:'extra.xls',bytes:Buffer.from('extra')});
  if(mode==='duplicate')rows.push(rows[0]);
  if(mode.startsWith('empty')) {
    const e=entries[0],suffix=e.file.slice('juniper-'.length,-4);
    rows.shift();delete e.file;delete e.sha256;e.sourceRows=0;e.inputRows=0;
    expected.sourceRows=15;plan.expectedCounts.sourceRows=15;
    e.emptyEvidence='empty-'+suffix+'.png';
    rows.push({name:e.emptyEvidence,bytes:Buffer.from('synthetic image')});
    rows.push({name:'filters-'+suffix+'.json',bytes:Buffer.from(JSON.stringify({
      hotel:e.hotel,lineFilter:e.lineFilter,period:e.queryPeriod,footer:mode==='empty-invalid'?'No results':'Sin reservas'
    }))});
  }
  rows.push({name:'manifest.json',bytes:Buffer.from(JSON.stringify(plan))});
  let reads=0,posts=0,completed=false,batchId;
  const formResult=await submitJuniperForm(rows,async(url,opts={})=>{      if(opts.method!=='POST'){
        reads++;
        let card=completed?{...expected,batchSha256:batchId}:current;
        if(mode==='unknown')card={source:'juniper',kind:'reservas',status:'indisponivel'};
        if(mode==='newer-before-complete'&&reads>=3)card={...current,capturedAt:'2026-12-01T12:00:00Z'};
        if(mode==='newer-after-complete'&&completed)card={...expected,batchSha256:'f'.repeat(64)};
        return {ok:true,json:async()=>({cards:[card]})};
      }
      posts++;const body=JSON.parse(opts.body);batchId=body.id;
      if(body.action!=='complete')return {ok:true,json:async()=>({received:true})};
      completed=true;
      return {ok:true,json:async()=>({verified:true,id:2,batchSha256:mode==='wrong-receipt'?'e'.repeat(64):batchId})};
  });
  return {...formResult,posts,completed};
}
test('Portal/ Dot confirms only after receipt and matching card',async()=>{
  const r=await browserFlow('ok');assert.equal(r.message,'Carga conferida \u00b7 ID 2');assert.equal(r.disabled,false);
});
test('Portal blocks unknown status before sending files',async()=>{
  const r=await browserFlow('unknown');assert.equal(r.posts,0);assert.match(r.message,/Status indispon.vel/);
});
test('Portal rechecks immediately before complete',async()=>{
  const r=await browserFlow('newer-before-complete');assert.equal(r.completed,false);assert.match(r.message,/mais recente/);
});
test('Portal never announces success for mismatched receipt or replaced card',async()=>{
  for(const mode of ['wrong-receipt','newer-after-complete']){
    const r=await browserFlow(mode);assert.equal(r.completed,true);assert.doesNotMatch(r.message,/Carga conferida/);assert.match(r.message,/originais/);
  }
});

test('Portal validates segmented manifests before any upload',async()=>{
  for(const mode of ['gap','overlap','missing','hash','extra','duplicate','empty-invalid']){
    const r=await browserFlow(mode);assert.equal(r.posts,0,mode);assert.equal(r.completed,false,mode);
    if(mode==='gap'||mode==='overlap')assert.match(r.message,/cont.nuos/,mode);
  }
});
test('Portal accepts service-format empty evidence with segmented XLS',async()=>{
  const r=await browserFlow('empty-valid');assert.equal(r.message,'Carga conferida \u00b7 ID 2');
});
