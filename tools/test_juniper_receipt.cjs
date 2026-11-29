const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
async function invoke(archiveSha256) {
  const module={exports:{}},id='a'.repeat(64);
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../api/portal/captures.js'),'utf8'),{
    module,URL,Buffer,AbortSignal,process:{env:{VERCEL_ENV:'production',SUEDS_CAPTURE_API_TOKEN:'fixture'}},
    require:name=>{
      if(name==='@vercel/oidc')return {getVercelOidcToken:async()=>'fixture'};
      if(name==='../../lib/portal-auth')return {getPortalProfile:async()=>({roles:['admin_geral']}),json:(res,status,body)=>Object.assign(res,{status,body})};
      assert.fail('Unexpected dependency');
    },
    fetch:async()=>({ok:true,json:async()=>({verified:true,id:2,sha256:'b'.repeat(64),archiveSha256,replayed:true})})
  });
  const res={};
  await module.exports({method:'POST',url:'/?view=reports',headers:{host:'fixture.test',origin:'https://fixture.test','content-type':'application/json'},
    body:{source:'juniper',action:'complete',id}},res);
  return res;
}
test('Portal returns receipt bound to the submitted batch',async()=>{
  const result=await invoke('a'.repeat(64));
  assert.equal(result.status,200);assert.equal(result.body.batchSha256,'a'.repeat(64));assert.equal(result.body.replayed,true);
});
test('Portal refuses a receipt from another batch or an older importer without proof',async()=>{
  for(const hash of [undefined,'c'.repeat(64)])assert.equal((await invoke(hash)).status,503);
});
