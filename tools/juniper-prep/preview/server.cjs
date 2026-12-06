'use strict';
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const {get,put} = require('@vercel/blob');
const {handle} = require('./src/dot-channel-reports.cjs');
const {compose,digest} = require('./src/juniper-conference.cjs');
const guard = require('./src/juniper-publication-guard.cjs');
const collector = require('/app/omnibees-import/channels/src/juniper.cjs');
const base = 'juniper-preview-v1/';
const access = {access:'private'};
const initialCard = {source:'juniper',kind:'reservas',status:'aguardando'};
const hotels = ['SUEDS CABRALIA','SUEDS PLAZA','SUEDS PREMIUM','SUEDS SEGUNDO SOL'];
const kpi = {from:'2026-01-01',to:'2026-01-01',capturedAt:'2026-01-02T12:00:00Z',
  requestId:'isolated-kpi-fixture',hotels,records:[{hotel:hotels[0],code:'HMLONLY',locator:'HMLONLY',status:'Confirmada'}]};
const initial = {id:1,payload:{version:1,kpi,generatedAt:kpi.capturedAt,
  channels:['juniper','omnibees','cvc','deskhotel'].map(source=>({source,available:false,records:[]}))}};
const headKey = base+'head.json';
const jsonType = {contentType:'application/json',addRandomSuffix:false};
async function read(key) {
  const obj=await get(key,{...access,useCache:false});
  if (!obj) return null;
  if (obj.statusCode!==200) throw Error('STORAGE_READ_FAILED');
  return {value:await new Response(obj.stream).json(),etag:obj.blob.etag};
}
const store = {
  async loadOmnibeesImport(batch,key){return (await read(base+batch+'/'+key))?.value;},
  async saveOmnibeesImport(batch,key,value){
    await put(base+batch+'/'+key,JSON.stringify(value),{...access,...jsonType,allowOverwrite:false});
  }
};
async function latest(){ return (await read(headKey)) || {value:initial}; }
function card(snapshot){
  const c=snapshot.payload.channels.find(x=>x.source==='juniper');
  if(!c.available)return initialCard;
  return {...initialCard,status:'concluido',origin:c.origin,from:c.from,to:c.to,capturedAt:c.capturedAt,
    hotels:c.hotels.length,sourceRows:c.sourceCounts.sourceRows,reservations:c.sourceCounts.reservations,
    batchSha256:c.archiveSha256,receiptId:snapshot.id};
}
async function publish(batch){
  if(batch.format!=='juniper-hotel-v1'||!batch.archiveSha256)throw Error('DEDICATED_BATCH_REQUIRED');
  const before=await latest();
  const outcome=compose(before.value.payload,kpi,batch);
  const id=before.value.id+Number(outcome.changed);
  if(outcome.changed){
    const options=before.etag?{allowOverwrite:true,ifMatch:before.etag}:{allowOverwrite:false};
    await put(headKey,JSON.stringify({id,payload:outcome.next}),{...access,...jsonType,...options});
  }
  const saved=(await latest()).value;
  if(saved.id!==id || digest(saved.payload)!==digest(outcome.next))throw Error('STORAGE_READBACK_FAILED');
  const current=card(saved);
  if(current.batchSha256!==batch.archiveSha256)throw Error('BATCH_MISMATCH');
  const expected={source:'juniper',kind:'reservas',hotels:4,...outcome.counts,from:batch.from,to:batch.to,capturedAt:batch.capturedAt};
  guard.verifyAfterWrite(expected,{verified:true,receiptId:String(id)},current);
  return {verified:true,id,batchSha256:current.batchSha256,replayed:!outcome.changed,
    sourceRows:current.sourceRows,reservations:current.reservations};
}
const assets=new Map([['/','index.html'],['/preview-ui.js','preview-ui.js'],['/channel-capture-cards.js','channel-capture-cards.js'],['/juniper-import-guard.js','juniper-import-guard.js']]);
http.createServer(async(req,res)=>{
  const json=(status,value)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(value));};
  res.setHeader('cache-control','private, no-store');
  res.setHeader('x-content-type-options','nosniff');
  res.setHeader('content-security-policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'");
  try{
    if(process.env.VERCEL_ENV!=='preview'||!process.env.BLOB_READ_WRITE_TOKEN)return json(503,{error:'PREVIEW_STORAGE_REQUIRED'});
    const url=new URL(req.url,'http://preview.invalid');
    if(req.method==='GET'&&assets.has(url.pathname)){
      res.setHeader('content-type',url.pathname==='/'?'text/html; charset=utf-8':'text/javascript; charset=utf-8');
      return res.end(await fs.readFile(path.join(__dirname,'public',assets.get(url.pathname))));
    }
    if(url.pathname!=='/api/portal/captures')return json(404,{});
    if(req.method==='GET'&&url.searchParams.get('view')==='channels'){
      return json(200,{environment:'homologacao-isolada',cards:[card((await latest()).value)]});
    }
    if(req.method!=='POST'||url.searchParams.get('view')!=='reports')return json(404,{});
    if(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)return json(403,{});
    if(!/^application\/json\b/i.test(req.headers['content-type']||''))return json(415,{});
    const chunks=[];let bytes=0;
    for await(const part of req){bytes+=part.length;if(bytes>1500000)return json(413,{});chunks.push(part);}
    const body=JSON.parse(Buffer.concat(chunks));
    if(body.source!=='juniper')return json(400,{});
    return json(200,await handle(body,store,publish,()=>collector));
  }catch(error){
    // Never log request bodies, XLS values or credentials.
    const reason=String(error.code||error.name||'Error').replace(/[^A-Za-z0-9_]/g,'').slice(0,60);
    console.error('HML_REQUEST_FAILED',reason);
    return json(422,{error:'Falha na conferência isolada.',code:reason});
  }
}).listen(Number(process.env.PORT)||8080,'0.0.0.0');
