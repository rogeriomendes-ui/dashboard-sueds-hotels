// Runs only inside the disposable, network-disabled juniper-https-hml image.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {createClient}=require('@supabase/supabase-js');
const {sendBatch}=require('/runner/dot-client.cjs');
const {handle}=require('/runner/src/dot-channel-reports.cjs');
const {publishBatch}=require('/runner/src/juniper-archive.cjs');
const {reconcile}=require('/runner/shared/integration-status.cjs');
const {cards}=require('/runner/cards.cjs');
const native=require('/check/unix-fetch.cjs');
const sha=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
async function main(){
  const origin='http://homologacao.invalid',secret='isolated-fixture-only';
  Object.assign(process.env,{PORTAL_SUPABASE_URL:origin,SUPABASE_SECRET_KEY:secret});
  global.fetch=async(input,options={})=>{
    const url=new URL(input);assert.equal(url.origin,origin);
    url.pathname=url.pathname.replace(/^\/rest\/v1/,'');
    const headers=new Headers(options.headers);headers.delete('authorization');
    return native(url,{...options,headers});
  };
  const db=createClient(origin,secret,{auth:{persistSession:false},global:{fetch:global.fetch}});
  const table=()=>db.from('dashboard_snapshots');
  const head=async()=>{const r=await table().select('id,payload').eq('source','integration_status_v1').order('created_at',{ascending:false}).order('id',{ascending:false}).limit(1).single();assert.ifError(r.error);return r.data;};
  const inputRoot=process.env.HML_INPUT || '/input';
  const manifest=fs.readFileSync(path.join(inputRoot,'manifest.json')),plan=JSON.parse(manifest),{from,to}=plan.period;
  const hotels=[...new Set(plan.entries.map(e=>e.hotel))];
  const kpi={from,to,hotels,capturedAt:plan.capturedAt,requestId:'fixture-kpi',
    records:[{hotel:hotels[0],code:'KPI01',locator:'AZ0000',status:'Confirmada'}]};
  const initial=reconcile({sources:[],kpi},new Date('2026-11-27T08:00:00Z'));
  initial.kpi={...initial.kpi,requestId:kpi.requestId};
  const seed=await table().insert({source:'integration_status_v1',conference_parent:0,created_at:initial.generatedAt,period_month:'2026-11',payload:initial});
  assert.ifError(seed.error);
  const memory=new Map(),store={loadOmnibeesImport:async(p,k)=>memory.get(p+k),saveOmnibeesImport:async(p,k,v)=>memory.set(p+k,v)};
  const collector=process.env.JUNIPER_REAL_COLLECTOR ? require(process.env.JUNIPER_REAL_COLLECTOR) : {
    readXls(file,p,n,s,q){
      const br=v=>v.split('-').reverse().join('/'),output=file+'.json';
      const proc=spawnSync('python3',['/check/normalizers/normalize_juniper_local.py','--input',file,'--output',output,
        '--expected-start',br(p.from),'--expected-end',br(p.to),'--expected-rows',String(n),'--line-state',s,
        '--query-start',br(q.from),'--query-end',br(q.to)],{stdio:'ignore'});
      assert.equal(proc.status,0,'XLS normalization failed');return JSON.parse(fs.readFileSync(output));
    },
    // Only the intermediate collector summary is adapted. XLS normalization,
    // reconciliation, PostgREST and transactional Postgres guard are real.
    publish(captures){
      const rows=captures.flatMap(c=>c.records);
      return {verified:true,from,to,found:rows.length,reservations:new Set(rows.map(r=>r.hotel+'|'+r.code.toUpperCase())).size};
    }
  };
  const afterCapture = hours => new Date(Date.parse(plan.capturedAt) + hours * 3600000).toISOString();
  let batch,inject=false;
  async function advanceNotebook(){
    const old=await head(),payload=structuredClone(old.payload);
    payload.generatedAt=new Date().toISOString();
    payload.channels=payload.channels.map(c=>c.source==='juniper'?{...c,capturedAt:afterCapture(2),origin:'notebook',requestId:'fixture-newer',archiveSha256:undefined}:c);
    const result=await table().insert({source:'integration_status_v1',conference_parent:old.id,created_at:payload.generatedAt,period_month:'2026-11',payload});
    assert.ifError(result.error);
  }
  const send=async body=>{
    const result=await handle(body,store,async b=>{
      batch=b;
      return publishBatch(b,db,async()=>{if(inject){inject=false;await advanceNotebook();}return kpi;});
    },()=>collector);
    return body.action==='complete'?{...result,batchSha256:result.archiveSha256}:result;
  };
  const readCard=async()=>(await cards()).find(c=>c.source==='juniper'&&c.kind==='reservas');
  const files=new Map(plan.entries.map(e=>[e.file,fs.readFileSync(path.join(inputRoot,e.file))]));
  const expected={source:'juniper',kind:'reservas',hotels:4,capturedAt:plan.capturedAt,from,to,...plan.expectedCounts};
  const args={manifest,files,expected,readCard,send};
  const first=await sendBatch(args),second=await sendBatch(args);
  assert.equal(first.receiptId,second.receiptId);assert.equal(second.replayed,true);
  assert.equal((await head()).id,2);
  const verifiedCard=await readCard();
  assert.deepEqual((await head()).payload.channels.filter(c=>c.source!=='juniper'),initial.channels.filter(c=>c.source!=='juniper'));
  // A distinct, newer batch loses its CAS when Notebook arrives during composition.
  const contender={...batch,requestId:'fixture-contender',capturedAt:afterCapture(1),archiveSha256:sha('contender')};
  inject=true;
  await assert.rejects(publishBatch(contender,db,async()=>{if(inject){inject=false;await advanceNotebook();}return kpi;}),/CONFERENCE_WRITE_FAILED/);
  assert.equal((await readCard()).origin,'notebook');
  await assert.rejects(sendBatch(args),/SAME_OR_NEWER/);
  console.log(JSON.stringify({environment:'local-isolated-postgres',receiptId:first.receiptId,
    batchSha256:first.batchSha256,card:verifiedCard,realCollector:!!process.env.JUNIPER_REAL_COLLECTOR,
    sourceRows:first.sourceRows,reservations:first.reservations,replaySameReceipt:true,
    concurrentNewerPreserved:true,finalSnapshotId:(await head()).id}));
}
main().catch(e=>{console.error('HML_FAILED',e.code||e.message);process.exitCode=1;});
