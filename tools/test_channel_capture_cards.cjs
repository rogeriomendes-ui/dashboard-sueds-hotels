const test=require('node:test'),assert=require('node:assert/strict');
const {cards}=require('../lib/channel-capture-cards');
test('selects IDs before projecting JSON and pins every read to its version',async()=>{
  const oldFetch=global.fetch,oldKey=process.env.SUPABASE_SECRET_KEY;
  process.env.SUPABASE_SECRET_KEY='test-only';
  const calls=[];
  global.fetch=async url=>{
    const q=new URL(url).searchParams;calls.push(q);
    if(q.get('select')==='id')return {ok:true,json:async()=>[{id:1127}]};
    assert.equal(q.get('id'),'eq.1127');assert.equal(q.has('order'),false);
    return {ok:true,json:async()=>[{c0_source:'juniper',c0_capturedAt:'2026-11-24T19:26:19.646Z',
      c0_from:'2026-01-01',c0_to:'2026-11-23',c0_available:true,c0_hotels:['a','b','c','d'],
      c0_archiveSha256:'a'.repeat(64)}]};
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
