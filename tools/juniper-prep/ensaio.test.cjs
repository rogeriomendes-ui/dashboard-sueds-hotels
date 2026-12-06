'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createHash}=require('node:crypto');
const {spawnSync}=require('node:child_process');
const {DatabaseSync}=require('node:sqlite');
const {handle}=require('./src/dot-channel-reports.cjs');
const {nameFor}=require('./src/juniper-hotel-batch.cjs');
const {verifyBeforeWrite,verifyAfterWrite}=require('./src/juniper-publication-guard.cjs');
const {cards}=require('../../lib/channel-capture-cards.js');
const {sendBatch}=require('./dot-client.cjs');
const sha=b=>createHash('sha256').update(b).digest('hex');
const hotelKey=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase();
const hotels=['SUEDS CABRALIA','SUEDS PLAZA','SUEDS PREMIUM','SUEDS SEGUNDO SOL'];
const period={from:'2026-01-01',to:'2026-11-27'};
const capturedAt='2026-11-28T23:46:26-03:00';
const currentOlder='2026-11-28T14:00:00-03:00';
const newer='2026-11-29T00:01:00-03:00';
const kpi={...period,capturedAt:currentOlder,requestId:'fixture-kpi',hotels,records:[{synthetic:true}]};
function vmModule(file,req) {
  const module={exports:{}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'src',file),'utf8'),{module,require:req,__dirname:path.join(__dirname,'src'),
    Buffer,Date,JSON},{filename:file});
  return module.exports;
}
// This archive writer is real preview code. Substitute only the missing shared comparison matcher.
const fixtureMatcher={
  key:s=>String(s).trim().toUpperCase(),hotelKey,
  date:s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))?new Date(s).toISOString().slice(0,10):null,
  reconcile:({sources})=>({channels:sources.map(s=>({source:s.source,available:true,from:s.from,to:s.to,
    capturedAt:s.capturedAt,hotels:s.hotels,records:[],cancelledRecords:[]}))})
};
const conference=vmModule('juniper-conference.cjs',s=>s==='node:fs'?{existsSync:()=>true}:path.basename(s)==='integration-status.cjs'?fixtureMatcher:require(s));
const {publishBatch}=vmModule('juniper-archive.cjs',s=>s==='./juniper-conference.cjs'?conference:s==='./juniper-publication-guard.cjs'?require('./src/juniper-publication-guard.cjs'):require(s));
function isolatedDb() {
  const db=new DatabaseSync(':memory:');
  db.exec('create table snapshots(id integer primary key, parent integer unique, payload text not null)');
  const head=()=>db.prepare('select id,payload from snapshots order by id desc limit 1').get();
  const channel=at=>({source:'juniper',available:true,origin:'notebook',capturedAt:at,...period,hotels,records:[]});
  const initial={version:1,generatedAt:'2026-11-29T02:00:00Z',kpi,
    channels:[...['cvc','deskhotel','omnibees'].map(source=>({source,available:false,records:[]})),channel(currentOlder)]};
  db.prepare('insert into snapshots(payload) values(?)').run(JSON.stringify(initial));
  const addNotebook=()=>{
    const top=head(), p=JSON.parse(top.payload);
    p.channels=p.channels.map(c=>c.source==='juniper'?channel(newer):c);
    db.prepare('insert into snapshots(parent,payload) values(?,?)').run(top.id,JSON.stringify(p));
  };
  const readCard=async()=> (await cards(async kind=>kind==='integration_status_v1'?JSON.parse(head().payload).channels:[]))
    .find(c=>c.source==='juniper'&&c.kind==='reservas');
  const client={from(name){
    assert.equal(name,'dashboard_snapshots');
    let id,put;
    return { select(){return this},eq(k,v){if(k==='id')id=v; else assert.equal(v,'integration_status_v1'); return this},
      order(){return this},limit(){return this},insert(v){put=v;return this},
      async single(){
        if(put){
          // Independently isolated SQLite CAS: insert only when the observed parent is still head.
          const r=db.prepare('insert into snapshots(parent,payload) select ?,? where ? = (select max(id) from snapshots)')
            .run(put.conference_parent,JSON.stringify(put.payload),put.conference_parent);
          return r.changes===1?{data:{id:Number(r.lastInsertRowid)}}:{error:{code:'CONFLICT'}};
        }
        const result=id?db.prepare('select id,payload from snapshots where id=?').get(id):head();
        return result?{data:{id:Number(result.id),payload:JSON.parse(result.payload)}}:{error:{code:'NOT_FOUND'}};
      }};
  }};
  return {db,head,client,addNotebook,readCard,initial};
}

async function wire(plan,files,collector,publish) {
  const buffers=new Map([['manifest.json',Buffer.from(JSON.stringify(plan))],...files]);
  const spec=[...buffers].map(([name,b])=>({name,bytes:b.length,sha256:sha(b)}));
  const id=sha(JSON.stringify(spec)), fixtureStore=new Map();
  const store={loadOmnibeesImport:async(p,k)=>fixtureStore.get(p+'/'+k),
    saveOmnibeesImport:async(p,k,v)=>fixtureStore.set(p+'/'+k,v)};
  const send=o=>handle({source:'juniper',id,...o},store,publish,()=>{
    assert.ok(collector); return collector;
  });
  await send({action:'manifest',files:spec});
  for (const [file,e] of spec.entries()) for(let i=0;i<e.bytes;i+=1048576)
    await send({action:'part',file,part:i/1048576,data:buffers.get(e.name).subarray(i,i+1048576).toString('base64')});
  return send({action:'complete'});
}
function synthetic() {
  const entries=[],files=new Map();
  for(const [i,hotel] of hotels.entries()) for(const lineFilter of ['OK','Cancelada']) {
    const file=nameFor(hotel,lineFilter,period);
    const b=Buffer.from(JSON.stringify([{hotel,lineState:lineFilter,state:lineFilter==='OK'?'CON':'CAC',
      sold:period.to,checkin:'2027-01-01',checkout:'2027-01-02',code:'SYN00'+i}]));
    files.set(file,b); entries.push({file,period,queryPeriod:period,capturedAt,hotel,lineFilter,inputRows:1,sourceRows:1,sha256:sha(b)});
  }
  return {plan:{format:'juniper-hotel-v1',period,capturedAt,entries},files};
}
function localPublishStub(captures,dir,asOf) {
  assert.equal(asOf,'2026-11-28');
  assert.equal(new Set(captures.map(c=>c.hotel)).size,1,'legacy collector receives one hotel at a time');
  const records=captures.flatMap(c=>c.records);
  return {verified:true,...period,found:records.length,reservations:new Set(records.map(r=>r.hotel+'|'+r.code.toUpperCase())).size};
}
const synthCollector={publish:localPublishStub,readXls(file){const b=fs.readFileSync(file),records=JSON.parse(b); return {records,inputRows:records.length,sourceRows:records.length,sha256:sha(b)};}};
const expectation={source:'juniper',kind:'reservas',capturedAt,...period,hotels:4,reservations:4,sourceRows:8};
test('dedicado com originais sintéticos: ID SQLite, card e outros canais',async t=>{
  const h=isolatedDb(); t.after(()=>h.db.close());
  const {plan,files}=synthetic();
  const res=await wire(plan,files,synthCollector,async batch=>{
    verifyBeforeWrite(expectation,await h.readCard());
    return publishBatch(batch,h.client,async()=>kpi);
  });
  assert.equal(res.id,2);
  const read=verifyAfterWrite(expectation,{receiptId:String(res.id),verified:res.verified},await h.readCard());
  assert.equal(read.brasilia,'28/11/2026, 23:46:26');
  const stored=JSON.parse(h.head().payload);
  assert.deepEqual(stored.channels.slice(0,3),h.initial.channels.slice(0,3));
  assert.deepEqual(stored.kpi,h.initial.kpi);
});
test('Notebook chega depois da leitura e o publicador dedicado não o sobrepõe',async t=>{
  const h=isolatedDb(); t.after(()=>h.db.close());
  const {plan,files}=synthetic();
  await assert.rejects(wire(plan,files,synthCollector,async batch=>{
    verifyBeforeWrite(expectation,await h.readCard());
    return publishBatch(batch,h.client,async()=>{h.addNotebook(); return kpi;});
  }),/CONFERENCE_WRITE_FAILED/);
  const c=await h.readCard(); assert.equal(c.origin,'notebook'); assert.equal(c.capturedAt,newer);
  assert.equal(h.db.prepare('select count(*) as n from snapshots').get().n,2);
});
test('rejeita combinação ausente e não chama o publicador',async()=>{
  const {plan,files}=synthetic();files.delete(plan.entries.pop().file);
  await assert.rejects(wire(plan,files,synthCollector,()=>assert.fail('publicação inesperada')),/INVALID_JUNIPER_HOTEL_BATCH/);
});

test('reenvio idêntico retorna o mesmo recibo sem inserir outra captura',async t=>{
  const h=isolatedDb();t.after(()=>h.db.close());
  const {plan,files}=synthetic();
  const publish=b=>publishBatch(b,h.client,async()=>kpi);
  const first=await wire(plan,files,synthCollector,publish);
  const second=await wire(plan,files,synthCollector,publish);
  assert.equal(second.id,first.id);assert.equal(second.replayed,true);
  assert.equal(h.db.prepare('select count(*) n from snapshots').get().n,2);
});

test('captura anterior sem origem continua protegida pela data, sem inferir Notebook',async t=>{
  const h=isolatedDb();t.after(()=>h.db.close());
  const original=JSON.parse(h.head().payload);
  delete original.channels.find(c=>c.source==='juniper').origin;
  h.db.prepare('update snapshots set payload=? where id=1').run(JSON.stringify(original));
  const {plan,files}=synthetic();
  assert.equal((await wire(plan,files,synthCollector,b=>publishBatch(b,h.client,async()=>kpi))).id,2);
  assert.throws(()=>verifyBeforeWrite(expectation,{...expectation,status:'concluido',origin:null,capturedAt:newer}),/JUNIPER_SAME_OR_NEWER/);
});

test('recusa captura mais recente e período menor sem novas gravações',async t=>{
  const h=isolatedDb();t.after(()=>h.db.close());h.addNotebook();
  const {plan,files}=synthetic();
  await assert.rejects(wire(plan,files,synthCollector,b=>publishBatch(b,h.client,async()=>kpi)),/SAME_OR_NEWER/);
  assert.equal(h.db.prepare('select count(*) n from snapshots').get().n,2);
  assert.throws(()=>verifyBeforeWrite({...expectation,from:'2026-02-01'},{...expectation,status:'concluido',origin:null,capturedAt:currentOlder}),/PERIOD_REGRESSION/);
});

test('mesmo requestId com conteúdo alterado não pode reutilizar recibo',async t=>{
  const h=isolatedDb();t.after(()=>h.db.close());const {plan,files}=synthetic();
  let input;
  await wire(plan,files,synthCollector,b=>{input=b;return publishBatch(b,h.client,async()=>kpi);});
  input.records[0].code='OTHER123';
  await assert.rejects(publishBatch(input,h.client,async()=>kpi),/JUNIPER_REPLAY_CONFLICT/);
  assert.equal(h.db.prepare('select count(*) n from snapshots').get().n,2);
});

test('cliente Dot: envio, recibo vinculado ao lote, releitura e reenvio sem duplicidade',async t=>{
  const h=isolatedDb();t.after(()=>h.db.close());const {plan,files}=synthetic();
  const memory=new Map(),store={loadOmnibeesImport:async(p,k)=>memory.get(p+k),saveOmnibeesImport:async(p,k,v)=>memory.set(p+k,v)};
  const send=async body=>{
    const result=await handle(body,store,b=>publishBatch(b,h.client,async()=>kpi),()=>synthCollector);
    return body.action==='complete'?{...result,batchSha256:result.archiveSha256}:result;
  };
  const args={manifest:Buffer.from(JSON.stringify(plan)),files,expected:expectation,readCard:h.readCard,send};
  const first=await sendBatch(args),second=await sendBatch(args);
  assert.equal(first.receiptId,second.receiptId);assert.equal(second.replayed,true);
  assert.equal(h.db.prepare('select count(*) n from snapshots').get().n,2);
  await assert.rejects(sendBatch({...args,readCard:async()=>({source:'juniper',kind:'reservas',status:'indisponivel'}),send:()=>assert.fail('envio indevido')}),/STATUS_UNKNOWN/);
  h.addNotebook();
  await assert.rejects(sendBatch({...args,send:()=>assert.fail('envio antigo')}),/SAME_OR_NEWER/);
});

test('cliente Dot recusa mudança entre upload e complete',async()=>{
  const {plan,files}=synthetic();let reads=0,complete=0;
  await assert.rejects(sendBatch({manifest:Buffer.from(JSON.stringify(plan)),files,expected:expectation,
    readCard:async()=>({...expectation,status:'concluido',origin:'notebook',capturedAt:++reads===1?currentOlder:newer}),
    send:async body=>{if(body.action==='complete')complete++;return {received:true};}
  }),/SAME_OR_NEWER/);
  assert.equal(complete,0);
});

test('cliente Dot não anuncia sucesso com recibo divergente ou card substituído após complete',async()=>{
  const {plan,files}=synthetic();
  for(const wrongReceipt of [true,false]) {
    let completed=false,batch;
    await assert.rejects(sendBatch({manifest:Buffer.from(JSON.stringify(plan)),files,expected:expectation,
      readCard:async()=>({...expectation,status:'concluido',origin:completed?'cloud':'notebook',
        capturedAt:completed?newer:currentOlder,batchSha256:completed?'f'.repeat(64):undefined}),
      send:async body=>{
        batch=body.id;
        if(body.action!=='complete')return {received:true};
        completed=true;return {verified:true,id:2,batchSha256:wrongReceipt?'e'.repeat(64):batch};
      }
    }),wrongReceipt?/RECEIPT_MISMATCH/:/LATEST_BATCH_MISMATCH/);
  }
});

const archived=process.env.TEST_LOCAL_PRIVATE_XLS;
test('oito originais: pipeline dedicado e normalizador corrigido, sem gravar', {skip:!archived}, async()=>{
  const audit=JSON.parse(fs.readFileSync(path.join(archived,'manifest.json')));
  const entries=[], files=new Map(), byXls=[];
  for(const e of audit.files){
    const hotel=hotelKey(e.hotel), lineFilter=e.lineState, file=nameFor(hotel,lineFilter,period);
    const b=fs.readFileSync(path.join(archived,e.file));
    assert.equal(sha(b),e.sha256);
    files.set(file,b);
    entries.push({file,hotel,lineFilter,period,queryPeriod:e.queryPeriod,capturedAt:e.downloadedAt,
      inputRows:e.rowsOriginal,sourceRows:e.rowsInPeriod,sha256:e.sha256});
  }
  const readXls=(file,p,n,s,q)=>{
    const [a,b,c,d]=[p.from,p.to,q.from,q.to].map(v=>v.split('-').reverse().join('/'));
    const code='import sys,json; from normalize_juniper_local import normalize; r=normalize(sys.argv[1],sys.argv[2],sys.argv[3],int(sys.argv[4]),sys.argv[5],sys.argv[6],sys.argv[7]); [x.pop("guest",None) for x in r["records"]]; [x.pop("raw",None) for x in r["records"]]; print(json.dumps(r))';
    const proc=spawnSync(process.env.PYTHON || 'python',['-c',code,file,a,b,String(n),s,c,d],{env:{...process.env,PYTHONDONTWRITEBYTECODE:'1',PYTHONPATH:process.env.JUNIPER_NORMALIZERS || path.join(__dirname,'normalizers')},maxBuffer:16*1024*1024});
    assert.equal(proc.status,0,'normalizador rejeitou arquivo; stderr omitido');
    const result=JSON.parse(proc.stdout);
    byXls.push({file:path.basename(file),rows:result.sourceRows,distinct:new Set(result.records.map(r=>r.code.toUpperCase())).size,
      excluded:result.excludedRows});
    return result;
  };
  const batch=await wire({format:'juniper-hotel-v1',period,capturedAt,entries},files,{publish:localPublishStub,readXls},b=>b);
  const normalized=conference.normalizeBatch(batch);
  assert.equal(normalized.counts.reservations,3296);
  assert.equal(normalized.counts.sourceRows,3375);
  for (const [i,result] of byXls.entries()) {
    assert.equal(result.rows,audit.files[i].rowsInPeriod);assert.equal(result.distinct,audit.files[i].distinctReservations);
  }
  assert.equal(byXls.reduce((n,e)=>n+e.excluded,0),9);
  console.log(JSON.stringify({byXls,totals:normalized.counts}));
});

const preparedDirectory = process.env.TEST_JUNIPER_PREPARED;
const nineFileFixture = process.env.TEST_JUNIPER_NINE_FILE_FIXTURE === '1';
test('lote preparado: formulário, cliente Dot, reenvio e releitura SQLite', {skip:!preparedDirectory}, async t=>{
  const {submitJuniperForm}=require('./portal-hml.cjs');
  const realCollector=require(process.env.TEST_JUNIPER_COLLECTOR);
  const h=isolatedDb();
  t.after(()=>h.db.close());
  const manifest=fs.readFileSync(path.join(preparedDirectory,'manifest.json'));
  const plan=JSON.parse(manifest);
  const files=new Map(plan.entries.map(e=>[e.file,fs.readFileSync(path.join(preparedDirectory,e.file))]));
  const rows=[{name:'manifest.json',bytes:manifest},...[...files].map(([name,bytes])=>({name,bytes}))];
  const expected={...expectation,...plan.expectedCounts,capturedAt:plan.capturedAt,...plan.period};
  assert.equal(expected.sourceRows,nineFileFixture ? 9 : 3375);
  assert.equal(expected.reservations,nineFileFixture ? 5 : 3296);
  if(nineFileFixture){
    assert.equal(files.size,9);
    assert.equal(plan.entries.reduce((sum,e)=>sum+e.inputRows,0),10);
  }
  const memory=new Map();
  const store={loadOmnibeesImport:async(p,k)=>memory.get(p+k),saveOmnibeesImport:async(p,k,v)=>memory.set(p+k,v)};
  const collector={publish:realCollector.publish,validateChunk:realCollector.validateChunk,readXls(file,p,n,s,q){
    const dates=[p.from,p.to,q.from,q.to].map(x=>x.split('-').reverse().join('/'));
    const code='import json,sys; from normalize_juniper_local import normalize; a,b,c,d,n,s=sys.argv[2:]; print(json.dumps(normalize(sys.argv[1],a,b,int(n),s,c,d)))';
    const proc=spawnSync(process.env.PYTHON || 'python',['-c',code,file,...dates,String(n),s],{
      env:{...process.env,PYTHONDONTWRITEBYTECODE:'1',PYTHONPATH:path.join(__dirname,'normalizers')},maxBuffer:32*1024*1024});
    assert.equal(proc.status,0,'Falha ao normalizar o XLS privado');
    return JSON.parse(proc.stdout);
  }};
  const receive = nineFileFixture ? require(process.env.TEST_JUNIPER_RECEIVER).handle : handle;
  const receipts=[];
  async function send(body){
    const result=await receive(body,store,b=>publishBatch(b,h.client,async()=>kpi),()=>nineFileFixture ? realCollector : collector);
    if(body.action!=='complete')return result;
    receipts.push(result);
    return {...result,batchSha256:result.archiveSha256};
  }
  const fetch=async(url,opts={})=>{
    const data=opts.method==='POST'?await send(JSON.parse(opts.body)):{cards:[await h.readCard()]};
    return {ok:true,json:async()=>data};
  };
  const form=await submitJuniperForm(rows,fetch);
  assert.equal(form.message,'Carga conferida · ID 2');
  const replay=await sendBatch({manifest,files,expected,readCard:h.readCard,send});
  assert.equal(replay.replayed,true);
  assert.equal(replay.receiptId,'2');
  assert.equal(replay.batchSha256,receipts[0].archiveSha256);
  assert.equal(receipts.length,2);
  assert.equal(h.db.prepare('select count(*) n from snapshots').get().n,2);
  console.log(JSON.stringify({files:files.size,...replay}));
});

test('Dot valida a cobertura e o conteúdo antes de enviar',async()=>{
  for(const scenario of ['gap','overlap','missing','hash','extra']){
    const {plan,files}=synthetic();
    const first=plan.entries[0];
    if(scenario==='gap') first.period={...period,from:'2026-01-02'};
    if(scenario==='overlap') plan.entries.push({...first});
    if(scenario==='missing') plan.entries.pop();
    if(scenario==='hash') files.set(first.file,Buffer.from('alterado'));
    if(scenario==='extra') files.set('extra.xls',Buffer.from('extra'));
    let reads=0,posts=0;
    await assert.rejects(sendBatch({manifest:Buffer.from(JSON.stringify(plan)),files,expected:expectation,
      readCard:()=>{reads++},send:()=>{posts++}}));
    assert.equal(reads,0,scenario);assert.equal(posts,0,scenario);
  }
});
