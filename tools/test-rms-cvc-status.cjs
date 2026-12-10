const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const C=require('../public/rms-cvc-status');
const hotel=C.hotels.at(-1),id='11111111-1111-4111-8111-111111111111';
const receipt=(over={})=>({id,hotelId:hotel.id,room:'Suite Standard',rate:'Fretamento - CM',dates:['2027-06-23'],adults:[46740,46740,null,null],children:[0],publication:'2026-12-09T21-44-41.293Z.v2.json.gz',savedAt:'2026-12-09T22:00:00.000Z',priceBasis:C.priceBasis,...over});
const day=()=>({date:'2027-06-23',tariffs:{'WEB Café':{current:{'Suite Standard':779},adults:{'Suite Standard':{1:77900,2:77900}}},'NET Café':{current:{'Suite Standard':467.4},proposed:{'Suite Standard':252.4},discount:46}}});
const status=d=>C.status(hotel.id,d,['NET Café'],'Suite Standard');
test('sem envio, parcial e completo por tarifário; ignora descontos de ofertas',()=>{
 const d=day();assert.equal(status(d).text,'—');C.applyReceipt([d],hotel.id,receipt());assert.equal(status(d).text,'Parcial 1/2');
 C.applyReceipt([d],hotel.id,receipt({id:'22222222-2222-4222-8222-222222222222',rate:'Exclusivo Lojas - CM'}));assert.equal(status(d).text,'OK');
 d.tariffs['NET Café'].proposed['Suite Standard']=1;d.tariffs['NET Café'].discount=99;assert.equal(status(d).text,'OK');
 assert.equal(C.status(hotel.id,d,['NET Café'],'Suite Junior').text,'—');
});
test('mudança do NET e grade não conferida viram Pendente',()=>{
 const d=day();C.applyReceipt([d],hotel.id,receipt());d.tariffs['WEB Café'].current['Suite Standard']=800;d.tariffs['WEB Café'].adults['Suite Standard']={1:80000,2:80000};d.tariffs['NET Café'].current['Suite Standard']=480;assert.equal(status(d).text,'Pendente');
});
test('verifica ocupações adicionais e ajustes manuais',()=>{
 const d=day();C.applyReceipt([d],hotel.id,receipt());d.tariffs['WEB Café'].adults['Suite Standard'][3]=100000;assert.equal(status(d).text,'Pendente');
 delete d.tariffs['WEB Café'].adults['Suite Standard'][3];d.management={edits:{'NET Café':{'Suite Standard':true}}};assert.equal(status(d).text,'Pendente');
});
test('sincronização atrasada não substitui confirmação mais recente',()=>{
 const d=day();C.applyReceipt([d],hotel.id,receipt());C.applyReceipt([d],hotel.id,receipt({savedAt:'2026-12-09T20:00:00.000Z',adults:[100,100,null,null]}));assert.equal(status(d).text,'Parcial 1/2');
 C.applyReceipt([d],hotel.id,receipt({dates:['2027-06-24'],adults:[100,100,null,null]}));assert.equal(status(d).text,'Parcial 1/2');
});
for(const over of [{hotelId:'bad'},{room:'wrong'},{rate:'wrong'},{dates:['2027-02-30']},{dates:['2027-06-23','2027-06-23']},{adults:[-1,1,null,null]},{children:[0,0]},{id:'bad'},{publication:'../bad'},{priceBasis:'after-offers'}])test('rejeita recibo inválido '+JSON.stringify(over),()=>assert.throws(()=>C.validateReceipt(receipt(over))));
function backend({authorized=true,dbError=false,rows=[]}={}){
 let writes=[],queries=[];
 const db={from(table){queries.push(table);const q={select(){return q;},eq(){return q;},is(){return q;},gte(){return q;},lte(){return q;},order(){return q;},range(){return q;},maybeSingle(){return q;},upsert(values,opts){writes.push({values,opts});return q;},async throwOnError(){if(dbError)throw Error('database unavailable');return {data:table==='hotels'?{code:'TRANCOSO'}:rows};}};return q;}};
 const ctx={module:{exports:{}},require:name=>name.includes('rms-cvc-status')?C:name==='./portal-auth'?{json:(res,code,data)=>Object.assign(res,{code,data})}:name==='./rms-publicacao'?{service:()=>db}:{canManage:()=>authorized},Date};
 vm.runInNewContext(fs.readFileSync(require.resolve('../lib/rms-cvc-confirmacoes'),'utf8'),ctx);return {api:ctx.module.exports,db,writes,queries};
}
test('endpoint grava todas as noites e permite repetir somente o recibo idempotente',async()=>{const f=backend(),res={};await f.api.confirm({receipt:receipt({dates:['2027-06-23','2027-06-24']})},{},res);assert.equal(res.code,200);assert.equal(res.data.id,id);assert.equal(f.writes[0].values.length,2);assert.equal(f.writes[0].opts.ignoreDuplicates,true);assert.equal(f.writes[0].opts.onConflict,'envio_id,noite');});
test('endpoint exige gestor do hotel e valida antes de acessar o banco',async()=>{const f=backend({authorized:false}),res={};await f.api.confirm({receipt:receipt()},{},res);assert.equal(res.code,403);assert.equal(f.writes.length,0);const bad=backend();await bad.api.confirm({receipt:receipt({rate:'bad'})},{},res);assert.equal(res.code,400);assert.equal(bad.queries.length,0);});
test('falha no banco não retorna confirmação de persistência',async()=>{const f=backend({dbError:true});await assert.rejects(()=>f.api.confirm({receipt:receipt()},{},{}),/unavailable/);});
test('leitura persistida reconstrói status ao abrir RMS em outro navegador',async()=>{const r=receipt(),f=backend({rows:[{envio_id:r.id,noite:r.dates[0],quarto:r.room,tarifario:r.rate,adultos:r.adults,criancas:r.children,publicacao:r.publication,confirmado_em:r.savedAt}]}),d=day();await f.api.attach(f.db,r.hotelId,[d]);assert.equal(status(d).text,'Parcial 1/2');});
test('notificação recebida atualiza a coluna do hotel atual sem recarregar a página',()=>{
 const code=fs.readFileSync(require.resolve('../public/rms-simples'),'utf8'),start=code.indexOf("el('cvcProgress').onchange=()=>{"),end=code.indexOf("el('omniProgress').onchange",start);
 assert.ok(start>0&&end>start);const target={dataset:{confirmed:JSON.stringify(receipt())}},d=day();let refresh=0;
 const context={el:()=>target,isCurrent:()=>true,hotel,days:[d],RmsCvcStatus:C,statusByNight:new Map([[d.date,[()=>refresh++]]])};
 vm.runInNewContext(code.slice(start,end),context);target.onchange();assert.equal(refresh,1);assert.equal(status(d).text,'Parcial 1/2');
 target.dataset.confirmed=JSON.stringify(receipt({hotelId:C.hotels[0].id}));target.onchange();assert.equal(refresh,1);
});
