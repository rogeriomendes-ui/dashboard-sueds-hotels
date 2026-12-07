const test=require('node:test');
const assert=require('node:assert/strict');
const {enviar}=require('../lib/rms-deskhotel-lote');

test('reconcilia divergência por adulto mesmo após aceite e só confirma após releitura',async()=>{
  const date='2027-03-31',cents=82530;
  const row={minimumStay:2,roomName:'Suíte',rulesCheckin:0,rulesCheckout:0,refundable:1,pet:0,chd1:0,chd2:0};
  for(let i=5;i<=12;i++)row['pax'+i]=0;
  const expected=[cents,cents,115542,148554];
  const room={row,id:'2465',key:'SUITE',prices:[cents,cents,110000,148554]};
  const accepted={},confirmed={};
  let blocked=true,apply=false,posts=0;
  const db={rpc(name,args){return {async throwOnError(){
    if(name==='rms_reservar_envio_deskhotel'){
      assert.deepEqual(args.p_reconferir,['SUITE']);
      return {data:{ocupada:blocked,pendentes:args.p_valores}};
    }
    assert.equal(name,'rms_lote_deskhotel');
    Object.assign(accepted,args.p_dias[date].aceitas);
    Object.assign(confirmed,args.p_dias[date].confirmadas);
    return {data:{}};
  }}}};
  const run=()=>enviar({db,hotelId:'plaza',days:{[date]:{SUITE:cents}},readRooms:async()=>({[date]:[room]}),
    post:async items=>{
      posts++;
      assert.equal(items.length,1);
      assert.deepEqual([1,2,3,4].map(i=>items[0]['pax'+i]),expected.map(n=>n/100));
      assert.equal(items[0].minimumStay,2);
      if(apply)room.prices=expected;
    }});
  assert.equal((await run()).pending,1);
  assert.equal(posts,0);
  blocked=false;
  assert.equal((await run()).pending,1);
  assert.equal(accepted.SUITE,cents);
  assert.equal(confirmed.SUITE,undefined);
  apply=true;
  assert.equal((await run()).pending,0);
  assert.equal(confirmed.SUITE,cents);
  assert.equal((await run()).unchanged,1);
  assert.equal(posts,2);
});
