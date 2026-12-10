const crypto = require('node:crypto');
const scripts = require('./deskhotel-cloud-browser');
const DIR='/vercel/deskhotel/', TTL=20*60000;
const IMAGE='vercel-labs/screen-relay/sandbox-desktop@sha256:17485d73ab96b53eee72f0bcc91bdde8f0e43610ed7c3fe54a79198f545ac0ae';
const error = (code,status=503)=>Object.assign(Error(code),{code,status});
function instanceName(id,env) {
  const scope=env.VERCEL_ENV==='production'?'production':'preview/'+env.VERCEL_URL;
  return 'deskhotel-access-'+crypto.createHash('sha256').update(scope+'/'+id).digest('hex').slice(0,30);
}
function viewer(text, origin) {
  if(!/^https:\/\/sb-[a-z0-9-]+\.vercel\.run$/.test(origin)) throw error('VIEWER_FAILED');
  for(const m of String(text||'').matchAll(/https:\/\/[^\s\x1b]+/g)) {
    try {const u=new URL(m[0]); if(u.origin===origin && u.pathname==='/' && !u.username && !u.password && !u.search && /^#token=[A-Za-z0-9_-]{32,256}$/.test(u.hash))return u.href;} catch {}
  }
  throw error('VIEWER_FAILED');
}
async function checked(command){if(command.exitCode!==0) throw error('START_FAILED');}
async function initialize(box) {
  await checked(await box.runCommand('mkdir',['-p','-m','700',DIR]));
  await box.writeFiles([{path:DIR+'browser.cjs',content:scripts.worker,mode:0o600}]);
  await Promise.all([box.runCommand({cmd:'bash',args:['-lc',scripts.deps],sudo:true}).then(checked),
    box.runCommand({cmd:'bash',args:['-lc',scripts.install]}).then(checked)]);
  await box.runCommand({cmd:'bash',args:['-lc',scripts.boot,'deskhotel',box.domain(8080)],detached:true});
  await checked(await box.runCommand({cmd:'bash',args:['-c','for i in $(seq 1 65); do test -f /vercel/deskhotel/ready && exit 0; sleep 1; done; exit 1']}));
}
async function sendToCapture(body,env){
  if(env.VERCEL_ENV!=='production')throw error('PREVIEW_ONLY',409);
  if(!env.SUEDS_CAPTURE_API_TOKEN)throw error('SERVICE_DISABLED');
  const oidc=await require('@vercel/oidc').getVercelOidcToken();
  const r=await fetch('https://sueds-capturas-piloto.vercel.app/sessions',{method:'POST',redirect:'error',
    headers:{authorization:'Bearer '+env.SUEDS_CAPTURE_API_TOKEN,'x-vercel-trusted-oidc-idp-token':oidc,'content-type':'application/json'},
    body,signal:AbortSignal.timeout(70000)});
  const v=await r.json().catch(()=>({}));
  return {ok:r.ok,code:v.error,status:v.status,source:v.source};
}
async function service(action, id, generation, {env=process.env, Sandbox=require('./deskhotel-sandbox-api').client(), send=sendToCapture}={}) {
  const name=instanceName(id,env);
  if(action==='start'){
    // Non-mutating preflight. Input is rejected by the verifier before acquiring a lock or saving anything.
    if(env.VERCEL_ENV==='production' && (await send('{"source":"deskhotel"}',env)).code!=='INVALID_SESSION')throw error('SERVICE_DISABLED');
    const options={name,image:IMAGE,persistent:false,resume:false,ports:[8080],timeout:TTL,
      onCreate:async b=>{try{await initialize(b);}catch(e){await b.stop().catch(()=>{});throw e;}}};
    let box=await Sandbox.getOrCreate(options);
    if(!box.expiresAt || box.expiresAt.getTime()<=Date.now()){
      // Only this administrator's expired, non-persistent workspace is retired.
      await box.delete(); box=await Sandbox.getOrCreate(options);
    }
    if(box.status!=='running')throw error('PREPARING',409);
    const ready=await box.readFileToBuffer({path:DIR+'ready'});
    if(!ready)throw error('PREPARING',409);
    return {phase:'open',generation:box.createdAt.getTime(),viewer:viewer(await box.readFileToBuffer({path:DIR+'viewer.private'}),box.domain(8080)),expiresAt:box.expiresAt?.toISOString()};
  }
  let box;
  try{box=await Sandbox.get({name,resume:false});}catch(e){if([404,410].includes(e.response?.status))throw error('EXPIRED',410);throw e;}
  if(!box.expiresAt || box.expiresAt.getTime()<=Date.now() || box.createdAt.getTime()!==generation || box.status!=='running')throw error('EXPIRED',410);
  if(action==='close'){await box.stop();return {phase:'closed'};}
  if(action!=='verify')throw error('INVALID',400);
  if(env.VERCEL_ENV!=='production')throw error('PREVIEW_ONLY',409);
  // An exclusive, transient lock avoids two concurrent verifications consuming the same result.
  if((await box.runCommand('mkdir',[DIR+'checking'])).exitCode!==0)throw error('CHECKING',409);
  let verified=false;
  try {
    await checked(await box.runCommand({cmd:'bash',args:['-c','cd /vercel/deskhotel && rm -f checked state && touch verify && for i in $(seq 1 25); do test -f checked && exit 0; sleep 1; done; exit 1']}));
    if(String(await box.readFileToBuffer({path:DIR+'checked'}))!=='ready')throw error('LOGIN_REQUIRED',409);
    const bytes=await box.readFileToBuffer({path:DIR+'state'});
    if(!bytes || !bytes.length || bytes.length>1048576)throw error('LOGIN_REQUIRED',409);
    let v; try {v=await send(bytes,env);} finally {bytes.fill(0);}
    if(!v.ok||v.source!=='deskhotel'||v.status!=='SESSION_VERIFIED'){
      if(v.code==='SOURCE_LOCKED')throw error('SOURCE_LOCKED',409);
      if(['EXPECTED_SCREEN_NOT_READY','LOGIN_REQUIRED','SESSION_NAVIGATION_FAILED'].includes(v.code))throw error('VERIFY_AGAIN',409);
      throw error('VERIFY_FAILED');
    }
    // Once saved, report the verified receipt even if cleanup takes until the TTL.
    verified=true;
    return {phase:'verified'};
  } finally {
    await box.runCommand({cmd:'bash',args:['-c','cd /vercel/deskhotel && rm -f state && rmdir checking']}).catch(()=>{});
    if(verified) await box.stop().catch(()=>{});
  }
}
module.exports={service,viewer,instanceName};
