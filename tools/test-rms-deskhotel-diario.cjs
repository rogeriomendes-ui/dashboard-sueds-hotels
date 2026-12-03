const test=require('node:test');
const assert=require('node:assert/strict');
// Isolate the HTTP serializer from optional Supabase SSR dependencies.
require.cache[require.resolve('../lib/portal-auth')]={exports:{json(res,status,body){
  res.statusCode=status;res.end(JSON.stringify(body));
}}};
const {run,batches,localDay,handle}=require('../lib/rms-deskhotel-diario');
const prefix='rms-deskhotel-diario/';
const capturedAt=new Date().toISOString();
const today=localDay(capturedAt);
const night=(date=today)=>({date,tariffs:{'SITE Café':{proposed:{standard:123.45,luxo:200}},'SITE MAP':{proposed:{standard:150}}}});
function fixture(enabled=true){
  const files=new Map([[prefix+'config.json',JSON.stringify({enabled,startDay:today})]]);
  const storage={
    async download(path){return files.has(path)?{data:new Blob([files.get(path)])}:{error:{statusCode:404}};},
    async upload(path,value,{upsert}){
      if(files.has(path)&&!upsert)return {error:{statusCode:409}};
      files.set(path,value);return {};
    }
  };
  const hotels=[{id:'a',code:'PLAZA'},{id:'b',code:'PREMIUM'},{id:'c',code:'CASAS'}];
  const query=data=>({select(){return this;},eq(){return this;},is(){return this;},gte(){return this;},lte(){return this;},order(){return this;},range(){return Promise.resolve({data});},throwOnError(){return Promise.resolve({data});}});
  const db={storage:{from:()=>storage},from:table=>query(table==='hotels'?hotels:[])};
  const calls=[];
  const args={db,capturedAt,loadSnapshot:async()=>({a:{days:[night()]},b:{days:[night()]}}),
    sendBatch:async(db,code,values)=>{calls.push({code,values});return {queued:1,unchanged:2,observed:0,pending:0};}};
  return {args,calls,files};
}
test('uma execução diária mesmo com callbacks concorrentes e posteriores',async()=>{
  const {args,calls,files}=fixture();
  await Promise.all([run(args),run(args)]);
  await run(args);
  assert.equal(calls.length,2);
  const state=JSON.parse(files.get(prefix+'runs/'+today+'.json'));
  assert.equal(state.hotels.PLAZA.queued,1);
  assert.equal(state.hotels.CASAS.status,'sem_integracao');
  assert.equal(state.status,'com_pendencias');
});
test('desligada, antes do início e replay antigo não enviam',async()=>{
  const f=fixture(false);await run(f.args);
  f.files.set(prefix+'config.json',JSON.stringify({enabled:true,startDay:'9999-01-01'}));await run(f.args);
  f.files.set(prefix+'config.json',JSON.stringify({enabled:true,startDay:'2000-01-01'}));
  await run({...f.args,capturedAt:'2000-01-01T12:00:00Z'});
  assert.equal(f.calls.length,0);
});
test('falha em um hotel preserva execução dos demais e fica registrada',async()=>{
  const f=fixture(),send=f.args.sendBatch;
  f.args.sendBatch=async(db,code,values)=>{if(code==='PLAZA')throw Error('Falha simulada');return send(db,code,values);};
  const result=await run(f.args);
  assert.equal(result.hotels.PLAZA.status,'erro');
  assert.equal(result.hotels.PREMIUM.status,'concluido');
});
test('desligar durante a execução impede os lotes seguintes',async()=>{
  const f=fixture(),send=f.args.sendBatch;
  const next=new Date(today+'T12:00:00Z');next.setUTCDate(next.getUTCDate()+32);
  f.args.loadSnapshot=async()=>({a:{days:[night(),night(next.toISOString().slice(0,10))]}});
  f.args.sendBatch=async(...args)=>{
    f.files.set(prefix+'config.json',JSON.stringify({enabled:false}));
    return send(...args);
  };
  const result=await run(f.args);
  assert.equal(f.calls.length,1);
  assert.equal(result.hotels.PLAZA.status,'interrompido');
});
test('falha de leitura do cálculo não produz envios nem sucesso falso',async()=>{
  const f=fixture();f.args.loadSnapshot=async()=>{throw Error('Storage indisponível');};
  const result=await run(f.args);
  assert.equal(result.status,'erro');assert.equal(f.calls.length,0);
});
test('lotes usam SITE com oferta, ignoram datas passadas e respeitam limite de 31 noites',()=>{
  const days=[night('2026-12-01'),night('2027-01-01'),night('2026-12-02')];
  const result=batches('PLAZA',days,'2026-12-02');
  assert.equal(result.length,1);
  assert.deepEqual(result[0]['2026-12-02'],{STANDARD:12345,LUXO:20000,'MAP:STANDARD':15000});
  assert.equal(batches('PLAZA',[...days,night('2027-01-02')],'2026-12-02').length,2);
  assert.equal(batches('PREMIUM',days,'2026-12-02')[0]['2026-12-02'].LUXO,undefined);
});
test('limite do dia usa Brasília',()=>{
  assert.equal(localDay('2026-12-03T02:59:00Z'),'2026-12-02');
  assert.equal(localDay('2026-12-03T03:00:00Z'),'2026-12-03');
});
test('gestor de unidade não consegue alterar a rotina global',async()=>{
  let body;
  const res={setHeader(){},end(value){body=JSON.parse(value);}};
  await handle({enabled:true},{roles:['gestor_unidade']},res);
  assert.equal(res.statusCode,403);assert.match(body.error,/administrador geral/);
});

test('e-mail só após o último lote gravado e sem repetir lotes na retentativa',async()=>{
  const f=fixture();let attempts=0;
  f.args.notify=async(db,state)=>{
    assert.equal(f.calls.length,2);
    assert.ok(JSON.parse(f.files.get(prefix+'runs/'+today+'.json')).finishedAt);
    assert.equal(state.day,today);
    if(++attempts===1)throw Error('email indisponível');
  };
  await assert.rejects(run(f.args),/email indisponível/);
  await run(f.args);
  assert.equal(attempts,2);
  const empty=fixture();
  empty.args.sendBatch=async()=>({queued:0,unchanged:1,observed:0,pending:0});
  empty.args.notify=()=>assert.fail('sem gravação');
  await run(empty.args);
});
