'use strict';
// Isolated preview only: fixed audited inputs, disposable Postgres, no production env.
const http=require('node:http'),fs=require('node:fs/promises'),crypto=require('node:crypto');
const {gunzipSync}=require('node:zlib');
const exec=require('node:util').promisify(require('node:child_process').execFile);
const access=require('/check/access.json'),audit=require('/check/audit.json');
const hash=data=>crypto.createHash('sha256').update(data).digest('hex');
if(audit.files.length!==8 || !audit.files.every(f=>/^xls\/juniper-[a-z0-9-]+\.xls$/.test(f.file)))throw Error('INVALID_PREVIEW_AUDIT');
let busy=false;
http.createServer(async(req,res)=>{
  const reply=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
  if(req.method==='GET'&&req.url==='/')return reply(200,{environment:'homologacao-isolada',productionWrites:false,realCollector:true,version:'juniper-hotel-sqlite-20261129'});
  if(req.method!=='POST'||req.url!=='/v1/lote')return reply(404,{});
  const token=/^Bearer ([a-fA-F0-9]{64})$/.exec(req.headers.authorization||'');
  if(!token||!crypto.timingSafeEqual(Buffer.from(hash(token[1])),Buffer.from(access.tokenHash))||Date.now()/1000>=access.expiresAt)return reply(401,{});
  if(busy)return reply(409,{error:'TEST_IN_PROGRESS'});
  busy=true;
  let work,result={error:'LOTE_REJEITADO'},status=422;
  try{
    const input=[];let size=0;
    for await(const part of req){size+=part.length;if(size>4000000)throw Error('LIMIT');input.push(part);}
    const max=audit.files.reduce((s,f)=>s+f.bytes,0),bytes=gunzipSync(Buffer.concat(input),{maxOutputLength:max});
    if(bytes.length!==max)throw Error('SIZE');
    work=await fs.mkdtemp('/tmp/juniper-preview-');
    await fs.chmod(work,0o700);await fs.mkdir(work+'/xls',{mode:0o700});
    let pos=0;
    for(const f of audit.files){const b=bytes.subarray(pos,pos+f.bytes);pos+=f.bytes;if(hash(b)!==f.sha256)throw Error('HASH');await fs.writeFile(work+'/'+f.file,b,{mode:0o600,flag:'wx'});}
    await fs.copyFile('/check/import-manifest.json',work+'/xls/manifest.json');
    const {stdout}=await exec('/bin/bash',['/check/start.sh'],{env:{PATH:'/usr/lib/postgresql/17/bin:/usr/local/bin:/usr/bin:/bin',LC_ALL:'C',TZ:'UTC',NODE_PATH:'/opt/production-node-modules',TMPDIR:work,HML_WORK:work,HML_INPUT:work+'/xls',JUNIPER_REAL_COLLECTOR:'/app/omnibees-import/channels/src/juniper.cjs'},timeout:120000,maxBuffer:32000});
    result=JSON.parse(stdout.trim());result.environment='homologacao-isolada';status=200;
  }catch{}finally{
    try{if(work){await fs.rm(work,{recursive:true,force:true});try{await fs.stat(work);throw Error('REMAINS');}catch(e){if(e.code!=='ENOENT')throw e;}}}
    catch{status=500;result={error:'LIMPEZA_NAO_CONFIRMADA'};}
    busy=false;
  }
  if(status===200)result.temporaryCopiesRemoved=true;
  reply(status,result);
}).listen(Number(process.env.PORT)||8080,'0.0.0.0');
