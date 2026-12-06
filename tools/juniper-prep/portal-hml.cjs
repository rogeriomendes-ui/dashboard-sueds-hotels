'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const assert=require('node:assert/strict');

async function submitJuniperForm(rows,fetch){
  const files=rows.map(f=>({name:f.name,size:f.bytes.length,text:async()=>f.bytes.toString(),arrayBuffer:async()=>f.bytes,slice:(a,b)=>({arrayBuffer:async()=>f.bytes.subarray(a,b)})}));
  const element=()=>({textContent:'',dataset:{},disabled:false,addEventListener(){}});
  const feedback=element(),button=element();let submit;
  const form={dataset:{channelReports:'juniper'},querySelector:s=>s==='input'?{files}:s==='button'?button:feedback,
    addEventListener:(name,fn)=>{if(name==='submit')submit=fn;}};
  const dom=new Map();
  const document={hidden:false,addEventListener(){},querySelectorAll:s=>s==='[data-channel-reports]'?[form]:[],
    getElementById:id=>{
      if(!dom.has(id)){const children=new Map();dom.set(id,{...element(),querySelector:s=>{if(!children.has(s))children.set(s,element());return children.get(s);}});}
      return dom.get(id);
    }};
  const context={window:{suedsManagerAuthReady:Promise.resolve({roles:['admin_geral']})},document,crypto:webcrypto,TextEncoder,Uint8Array,Intl,Date,Map,Set,JSON,Number,Array,Error,
    setInterval(){},btoa:s=>Buffer.from(s,'binary').toString('base64'),
    fetch};
  vm.createContext(context);
  for(const file of ['juniper-import-guard.js','channel-capture-cards.js'])
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../../public',file),'utf8'),context);
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(submit);await submit({preventDefault(){}});
  return {message:feedback.textContent,disabled:button.disabled};
}
module.exports={submitJuniperForm};
