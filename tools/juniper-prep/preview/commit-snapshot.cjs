'use strict';
async function commitSnapshot({latest,batch,kpi,compose,digest,diagnostic,write}){
  const before=await latest();
  const outcome=compose(before.value.payload,kpi,batch);
  const id=before.value.id+Number(outcome.changed);
  if(outcome.changed){
    diagnostic('SNAPSHOT_CAS');
    const options=before.etag?{allowOverwrite:true,ifMatch:before.etag}:{allowOverwrite:false};
    await write({id,payload:outcome.next},options);
  }
  diagnostic('SNAPSHOT_READBACK');
  const saved=(await latest()).value;
  if(saved.id!==id || digest(saved.payload)!==digest(outcome.next))throw Error('STORAGE_READBACK_FAILED');
  return {saved,outcome};
}
module.exports={commitSnapshot};
