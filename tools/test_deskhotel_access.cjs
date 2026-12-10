const {test}=require('node:test');
const assert=require('node:assert/strict');
const {service,viewer,instanceName}=require('../lib/deskhotel-renewal');
const {handler}=require('../api/portal/deskhotel-access');
const env={VERCEL_ENV:'production'}, origin='https://sb-demo.vercel.run', key='a'.repeat(64);
const user={id:'operator',roles:['admin_geral']};
const req={method:'POST',headers:{host:'portal.test',origin:'https://portal.test','content-type':'application/json'},body:{action:'start'}};
function reply(){return {setHeader(){},end(v){this.value=JSON.parse(v);}};}
test('requires authentication, admin role, same origin, valid method and finite action schema',async()=>{
 for(const [profile,request,status] of [[null,req,401],[{id:'r',roles:[]},req,403],[user,{...req,method:'GET'},405],[user,{...req,headers:{...req.headers,origin:'https://elsewhere.test'}},403],[user,{...req,body:{action:'start',url:'elsewhere'}},400],[user,{...req,body:{action:'verify'}},400]]){
 const res=reply();await handler(async()=>profile,()=>assert.fail())(request,res);assert.equal(res.statusCode,status);}
});
test('viewer must belong to this box and use its private fragment',()=>{
 assert.equal(viewer('Viewer   '+origin+'/#token='+key,origin),origin+'/#token='+key);
 for(const x of [origin+'/?token='+key,'https://arbitrary.example/#token='+key,'https://sb-other.vercel.run/#token='+key])assert.throws(()=>viewer(x,origin));
 assert.notEqual(instanceName('A',env),instanceName('B',env));assert.notEqual(instanceName('A',env),instanceName('A',{VERCEL_ENV:'preview',VERCEL_URL:'demo'}));
});
function fixture({ready='ready',ok=true,lock=0}={}){
 const calls=[], box={status:'running',createdAt:new Date(123),expiresAt:new Date(Date.now()+60000),domain:()=>origin,
   readFileToBuffer:async({path})=>Buffer.from(path.endsWith('viewer.private')?origin+'/#token='+key:path.endsWith('/state')?'{"source":"deskhotel","state":{"cookies":[],"origins":[]}}':ready),
   runCommand:async(cmd)=>{calls.push(typeof cmd==='string'?cmd:cmd.args[1]);return {exitCode:cmd==='mkdir'?lock:0};},stop:async()=>{calls.push('stop');}};
 const deps={env,Sandbox:{get:async()=>box,getOrCreate:async()=>box},send:async bytes=>{calls.push('send');if(typeof bytes==='string')return {code:'INVALID_SESSION'};return {ok,source:'deskhotel',status:ok?'SESSION_VERIFIED':'invalid'};}};
 return {calls,deps};
}
test('prepare hands back a desktop URL, never an authenticated receipt',async()=>{
 const {deps,calls}=fixture();const r=await service('start','admin',undefined,deps);assert.equal(r.phase,'open');assert.equal(r.generation,123);assert.deepEqual(calls,['send']);
});
test('disabled verifier cannot start a production login',async()=>{
 const {deps}=fixture();deps.send=async()=>({code:'PILOT_DISABLED'});deps.Sandbox.getOrCreate=()=>assert.fail();await assert.rejects(service('start','a',undefined,deps),{code:'SERVICE_DISABLED'});
});
test('only cloud verifier success confirms access; cleanup precedes stop',async()=>{
 const {deps,calls}=fixture();assert.deepEqual(await service('verify','a',123,deps),{phase:'verified'});assert.equal(calls.at(-1),'stop');
 const denied=fixture({ok:false});await assert.rejects(service('verify','a',123,denied.deps),{code:'VERIFY_FAILED'});assert.ok(!denied.calls.includes('stop'));
});
test('login pending, expired and concurrent checks never import; preview cannot import',async()=>{
 for(const [patch,generation,expect] of [[{ready:'login'},123,'LOGIN_REQUIRED'],[{},100,'EXPIRED'],[{lock:1},123,'CHECKING']]){
 let {deps,calls}=fixture(patch);await assert.rejects(service('verify','a',generation,deps),{code:expect});assert.ok(!calls.includes('send'));}
 const {deps,calls}=fixture();deps.env={VERCEL_ENV:'preview'};await assert.rejects(service('verify','a',123,deps),{code:'PREVIEW_ONLY'});assert.ok(!calls.includes('send'));
});
test('closing does not touch stored sessions',async()=>{
 const {deps,calls}=fixture();assert.deepEqual(await service('close','a',123,deps),{phase:'closed'});assert.deepEqual(calls,['stop']);
});
