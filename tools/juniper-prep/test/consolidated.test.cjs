const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {spawnSync}=require('node:child_process'),{createHash}=require('node:crypto'),{test}=require('node:test');
const here=path.resolve(__dirname,'../../..');
const guard=require(path.join(here,'public/juniper-import-guard.js'));
const modulePath=require.resolve('../src/dot-channel-reports.cjs');
// Test layout mirrors the service Dockerfile's guard copy without duplication.
const guardPath=path.join(path.dirname(modulePath),'juniper-publication-guard.cjs');
require.cache[guardPath]={id:guardPath,filename:guardPath,loaded:true,exports:guard};
const Module=require('node:module'),resolve=Module._resolveFilename;
Module._resolveFilename=function(request,parent,...args){
 if(request==='./juniper-publication-guard.cjs'&&parent?.filename===modulePath)return guardPath;
 return resolve.call(this,request,parent,...args);
};
const {handle}=require(modulePath);
const hash=b=>createHash('sha256').update(b).digest('hex');
const hotels=['SUEDS CABRALIA','SUEDS PLAZA','SUEDS PREMIUM','SUEDS SEGUNDO SOL'];
const date='2026-12-07T22:00:00Z';
const period={from:'2026-01-01',to:'2026-12-04'};
function model(testReal=false) {
 const parsed=new Map();
 const filenames=new Map();
 const entries=['OK','Cancelada'].map((lineFilter,i)=>{
  const file='juniper-'+lineFilter+'-2026-01-01-2026-12-04.xls';
  const bytes=testReal?fs.readFileSync(path.join(process.env.TEST_XLS_DIR,file)):Buffer.from('fixture '+i);
  const r=hotels.map((hotel,n)=>({hotel,code:'FICTICIO-'+n,lineState:lineFilter,sold:period.from,state:'CON'}));
  const [inputRows,sourceRows]=testReal?[[1762,1755],[1769,1764]][i]:[4,4];
  const sha256=hash(bytes);
  const entry={file,lineFilter,period,queryPeriod:{from:'2025-12-31',to:'2026-12-05'},capturedAt:date,inputRows,sourceRows,sha256};
  filenames.set(file,bytes);
  parsed.set(file,{sha256,inputRows,sourceRows,records:r});return entry;
 });
 const manifest={format:guard.consolidatedFormat,period,capturedAt:date,entries,expectedCounts:testReal?{sourceRows:3519,reservations:3439}:{sourceRows:8,reservations:4}};
 function files(){return [...filenames,['manifest.json',Buffer.from(JSON.stringify(manifest))]].sort(([a],[b])=>a.localeCompare(b,'en'));}
 return {manifest,parsed,files};
}
function loop(m,{real=false,newer=false,legacy=false}={}) {
 const memory=new Map();
 const state={card:{source:'juniper',kind:'reservas',status:'aguardando'},writes:0,called:0,posts:0,parts:0,stages:[]};
 if(newer)state.card={...state.card,status:'concluido',capturedAt:'2026-12-08T00:00:00Z',origin:'notebook',...period};
 const store={loadOmnibeesImport:async(p,k)=>memory.get(p+'/'+k),saveOmnibeesImport:async(p,k,v)=>memory.set(p+'/'+k,v)};
 function readXls(f,p,n,s,q){
   if(!real)return m.parsed.get(path.basename(f));
   const code='from normalize_juniper_local import normalize; from pathlib import Path; import sys,json; print(json.dumps(normalize(Path(sys.argv[1]),sys.argv[2],sys.argv[3],int(sys.argv[4]),*sys.argv[5:])))';
   const br=d=>d.split('-').reverse().join('/');
   const r=spawnSync('python3',['-c',code,f,br(p.from),br(p.to),String(n),s,br(q.from),br(q.to)],{encoding:'utf8',maxBuffer:20*1024*1024,env:{...process.env,PYTHONPATH:process.env.TEST_NORMALIZERS,PYTHONDONTWRITEBYTECODE:'1'}});
   if(r.status!==0)throw Error('NORMALIZER_FAILED');
   const x=JSON.parse(r.stdout);delete x.controls;return x;
 }
 const collector={readXls,publish(c){
   state.called++;
   const records=c.flatMap(x=>x.records);
   return {...period,verified:true,found:records.length,reservations:new Set(records.map(r=>JSON.stringify([r.hotel,r.code]))).size};
 }};
 async function publish(s){
   assert.equal(s.format,'juniper-hotel-v1');state.writes++;
   const keys=new Set(s.records.map(r=>JSON.stringify([r.hotel,r.code])));
   state.card={...period,source:'juniper',kind:'reservas',status:'concluido',capturedAt:s.capturedAt,origin:'cloud',hotels:4,sourceRows:s.records.length,reservations:keys.size,batchSha256:s.archiveSha256};
   return {id:1,verified:true,batchSha256:s.archiveSha256};
 }
 async function fetch(url,opt){
   if(opt?.method!=='POST')return {ok:true,json:async()=>({cards:[state.card]})};
   state.posts++;
   const body=JSON.parse(opt.body);
   if(body.action==='part')state.parts++;
   try{const v=await handle(body,store,publish,()=>collector,stage=>state.stages.push(stage));return {ok:true,json:async()=>v};}
   catch(e){return {ok:false,json:async()=>({error:e.code||e.message})};}
 }
 const feedback={},button={},input={files:m.files().map(([n,b])=>new File([b],n))};let submit;
 const form={dataset:{channelReports:'juniper'},addEventListener:(_,fn)=>{submit=fn},querySelector:s=>({'button':button,'input':input,'.report-feedback':feedback})[s]};
 const code=fs.readFileSync(path.join(here,'public/channel-capture-cards.js'),'utf8');
 vm.runInNewContext(code,{crypto,TextEncoder,btoa,fetch,window:{suedsManagerAuthReady:Promise.resolve({roles:['admin_geral']}),suedsJuniperImportGuard:guard},document:{hidden:true,getElementById:()=>({addEventListener(){}}),querySelectorAll:s=>s==='[data-channel-reports]'?[form]:[],addEventListener(){}},setInterval(){}});
 return {state,fetch,run:async()=>{await new Promise(setImmediate);await submit({preventDefault(){}});return feedback.textContent}};
}
test('two files pass the exact form, transport and readback with deduplication',async()=>{
 const t=loop(model());assert.match(await t.run(),/Carga conferida · ID 1/);assert.equal(t.state.card.reservations,4);assert.equal(t.state.parts,3);
});
test('a newer Notebook card stops the form before any POST',async()=>{
 const t=loop(model(),{newer:true});assert.match(await t.run(),/captura com a mesma data ou mais recente/);assert.equal(t.state.posts,0);
});
test('duplicate state is rejected before any POST',async()=>{
 const m=model();m.manifest.entries[1]={...m.manifest.entries[0]};
 const t=loop(m);await t.run();assert.equal(t.state.posts,0);assert.equal(t.state.writes,0);
});
test('an original that does not match the declared hash is rejected',async()=>{
 const m=model();m.manifest.entries[0].sha256='0'.repeat(64);
 const t=loop(m);await t.run();assert.equal(t.state.posts,0);
});
test('the receiver rejects missing hotel coverage and preserves the card',async()=>{
 const m=model(),e=m.manifest.entries[0];m.parsed.get(e.file).records[3].hotel=hotels[0];
 const t=loop(m);await t.run();assert.equal(t.state.writes,0);assert.equal(t.state.called,0);assert.equal(t.state.card.status,'aguardando');
});
test('wrong distinct total does not reach the publisher',async()=>{
 const m=model();m.manifest.expectedCounts.reservations=5;
 const t=loop(m);await t.run();assert.equal(t.state.writes,0);
});
test('real originals through form and dedicated receiver, with simulated database', {skip:!process.env.TEST_XLS_DIR||!process.env.TEST_NORMALIZERS},async()=>{
 const t=loop(model(true),{real:true});assert.match(await t.run(),/Carga conferida · ID 1/);
 assert.equal(t.state.card.sourceRows,3519);assert.equal(t.state.card.reservations,3439);assert.equal(t.state.card.hotels,4);
});

test('Dot sends both original buffers through the dedicated receiver',async()=>{
 const m=model(), t=loop(m), files=new Map(m.files()), manifest=files.get('manifest.json');
 files.delete('manifest.json');
 const expected={source:'juniper',kind:'reservas',hotels:4,capturedAt:date,...period,...m.manifest.expectedCounts};
 const result=await require('../dot-client.cjs').sendBatch({manifest,files,expected,
   readCard:async()=>t.state.card,send:async body=>(await t.fetch('/api/portal/captures',{method:'POST',body:JSON.stringify(body)})).json()});
 assert.equal(result.batchSha256,t.state.card.batchSha256);
 assert.equal(result.reservations,4);
 assert.equal(t.state.parts,3);
});
