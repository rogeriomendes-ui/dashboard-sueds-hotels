const test=require('node:test'),assert=require('node:assert/strict');
const {cards}=require('../lib/channel-capture-cards');
test('selects IDs before projecting JSON and pins every read to its version',async()=>{
  const oldFetch=global.fetch,oldKey=process.env.SUPABASE_SECRET_KEY;
  process.env.SUPABASE_SECRET_KEY='test-only';
  const calls=[];
  global.fetch=async url=>{
    const q=new URL(url).searchParams;calls.push(q);
    if(q.get('select')==='id')return {ok:true,json:async()=>[{id:1127}]};
    assert.equal(new URL(url).pathname,'/rest/v1/rpc/channel_capture_metadata');
    assert.equal(q.get('snapshot_id'),'1127');assert.equal(q.has('order'),false);
    assert.ok(['integration_status_v1','channel_availability_v1'].includes(q.get('snapshot_source')));
    return {ok:true,json:async()=>[{channels:[{source:'juniper',capturedAt:'2026-11-24T19:26:19.646Z',
      from:'2026-01-01',to:'2026-11-23',available:true,hotels:['a','b','c','d'],
      archiveSha256:'a'.repeat(64)}]}]};
  };
  try {
    const result=await cards();
    assert.equal(calls.length,6);
    const c=result.find(c=>c.source==='juniper'&&c.kind==='reservas');
    assert.equal(c.status,'concluido');assert.equal(c.origin,null);assert.equal(c.batchSha256,'a'.repeat(64));
    assert.ok(calls.some(q=>q.get('select')==='id'&&q.has('payload->channels')));
  }finally{global.fetch=oldFetch;if(oldKey===undefined)delete process.env.SUPABASE_SECRET_KEY;else process.env.SUPABASE_SECRET_KEY=oldKey;}
});
test('errors remain unavailable, never absent; only fixed codes are exposed',async()=>{
  const result=await cards(async()=>{throw new Error('private upstream details');});
  assert.ok(result.every(c=>c.status==='indisponivel'&&c.reason==='query_failed'));
  assert.ok(!JSON.stringify(result).includes('private'));
});
test('missing metadata cannot become a completed capture',async()=>{
  const result=await cards(async()=>[{source:'juniper',available:true}]);
  assert.ok(result.filter(c=>c.source==='juniper').every(c=>c.reason==='metadata_invalid'));
});
test('failed or missing pinned RPC response never becomes an absent capture',async()=>{
  const oldFetch=global.fetch,oldKey=process.env.SUPABASE_SECRET_KEY;
  process.env.SUPABASE_SECRET_KEY='test-only';
  try {
    for(const response of [{ok:false},{ok:true,json:async()=>[]},{ok:true,json:async()=>[{channels:null}]}]){
      global.fetch=async url=>new URL(url).searchParams.get('select')==='id'
        ? {ok:true,json:async()=>[{id:1127}]} : response;
      const result=await cards();
      assert.ok(result.every(c=>c.status==='indisponivel'&&c.reason==='query_failed'));
    }
  }finally{global.fetch=oldFetch;if(oldKey===undefined)delete process.env.SUPABASE_SECRET_KEY;else process.env.SUPABASE_SECRET_KEY=oldKey;}
});
