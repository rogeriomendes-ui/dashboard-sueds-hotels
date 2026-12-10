const {test}=require('node:test');
const assert=require('node:assert/strict');
const {client}=require('../lib/deskhotel-sandbox-api');
const name='deskhotel-access-'+'a'.repeat(30), origin='https://sb-test.vercel.run';
const active={sandbox:{name,createdAt:100},session:{id:'sbx_demo',status:'running',startedAt:100,timeout:1200000},routes:[{port:8080,url:origin}]};
function fixture(replies){const calls=[];const sdk=client({identity:async()=>'test-scoped',fetcher:async(url,init)=>{
 assert.equal(url.origin,'https://api.vercel.com');assert.equal(init.redirect,'error');assert.equal(init.headers.authorization,'Bearer test-scoped');
 calls.push({path:url.pathname,query:url.searchParams,body:init.body?JSON.parse(init.body):null});let [status,body]=replies.shift();
 return new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});}});return {sdk,calls};}
test('creates only on missing sandbox and waits for command exit using the session id',async()=>{
 const {sdk,calls}=fixture([[404,{}],[200,active],[200,{command:{id:'cmd_abc',exitCode:null}}],[200,{command:{exitCode:0}}]]);
 let initialized=0;const box=await sdk.getOrCreate({name,timeout:1200000,image:'fixed',onCreate:async b=>{initialized++;assert.equal((await b.runCommand('mkdir',['-p','/vercel/deskhotel'])).exitCode,0);}});
 assert.equal(box.domain(8080),origin);assert.equal(initialized,1);assert.equal(calls[1].body.persistent,false);assert.deepEqual(calls[1].body.ports,[8080]);
 assert.equal(calls[3].path,'/v2/sandboxes/sessions/sbx_demo/cmd/cmd_abc');assert.equal(calls[3].query.get('wait'),'true');
});
test('real lookup failures never create another sandbox; unsupported paths are rejected without a request',async()=>{
 const {sdk,calls}=fixture([[403,{}],[200,active]]);
 await assert.rejects(sdk.getOrCreate({name}),e=>e.stage==='LOOKUP');
 await assert.rejects(sdk.get({name:'other'}));const b=await sdk.get({name});
 await assert.rejects(b.readFileToBuffer({path:'/other/state'}));await assert.rejects(b.writeFiles([{path:'/other',content:'x'}]));await assert.rejects(async()=>b.delete());
 assert.equal(calls.length,2);
});
