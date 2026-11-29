const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {webcrypto,createHash}=require('node:crypto');
const sha=b=>createHash('sha256').update(b).digest('hex');
async function browserFlow(mode){
  const current={source:'juniper',kind:'reservas',status:'concluido',origin:null,capturedAt:'2026-11-24T19:26:19Z',from:'2026-01-01',to:'2026-11-23',hotels:4,sourceRows:8,reservations:4};
  const expected={...current,origin:'cloud',capturedAt:'2026-11-29T02:46:26Z',to:'2026-11-27'};
  const rows=Array.from({length:8},(_,i)=>({name:'juniper-fixture-'+i+'.xls',bytes:Buffer.from('fixture-'+i)}));
  const plan={format:'juniper-hotel-v1',period:{from:expected.from,to:expected.to},capturedAt:expected.capturedAt,expectedCounts:{sourceRows:8,reservations:4},
    entries:rows.map(f=>({file:f.name,sha256:sha(f.bytes)}))};
  rows.push({name:'manifest.json',bytes:Buffer.from(JSON.stringify(plan))});
  const files=rows.map(f=>({name:f.name,size:f.bytes.length,text:async()=>f.bytes.toString(),arrayBuffer:async()=>f.bytes,slice:(a,b)=>({arrayBuffer:async()=>f.bytes.subarray(a,b)})}));
  const element=()=>({textContent:'',dataset:{},disabled:false,addEventListener(){}});
  const feedback=element(),button=element();let submit;
  const form={dataset:{channelReports:'juniper'},querySelector:s=>s==='input'?{files}:s==='button'?button:feedback,
    addEventListener:(name,fn)=>{if(name==='submit')submit=fn;}};
  const dom=new Map();
  const document={hidden:false,addEventListener(){},querySelectorAll:s=>s==='[data-channel-reports]'?[form]:[],
    getElementById:id=>{
      if(!dom.has(id)){const children=new Map();dom.set(id,{...element(),querySelector:s=>{if(!children.has(s))children.set(s,element());return children.get(s);}});}
      return dom.get(id);
    }};
  let reads=0,posts=0,completed=false,batchId;
  const context={window:{suedsManagerAuthReady:Promise.resolve({roles:['admin_geral']})},document,crypto:webcrypto,TextEncoder,Uint8Array,Intl,Date,Map,Set,JSON,Number,Array,Error,
    setInterval(){},btoa:s=>Buffer.from(s,'binary').toString('base64'),
    fetch:async(url,opts={})=>{
      if(opts.method!=='POST'){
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
    }};
  vm.createContext(context);
  for(const file of ['juniper-import-guard.js','channel-capture-cards.js'])
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../public',file),'utf8'),context);
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(submit);await submit({preventDefault(){}});
  return {message:feedback.textContent,posts,completed,disabled:button.disabled};
}
test('Portal/ Dot confirms only after receipt and matching card',async()=>{
  const r=await browserFlow('ok');assert.equal(r.message,'Carga conferida · ID 2');assert.equal(r.disabled,false);
});
test('Portal blocks unknown status before sending files',async()=>{
  const r=await browserFlow('unknown');assert.equal(r.posts,0);assert.match(r.message,/Status indisponível/);
});
test('Portal rechecks immediately before complete',async()=>{
  const r=await browserFlow('newer-before-complete');assert.equal(r.completed,false);assert.match(r.message,/mais recente/);
});
test('Portal never announces success for mismatched receipt or replaced card',async()=>{
  for(const mode of ['wrong-receipt','newer-after-complete']){
    const r=await browserFlow(mode);assert.equal(r.completed,true);assert.doesNotMatch(r.message,/Carga conferida/);assert.match(r.message,/originais/);
  }
});
