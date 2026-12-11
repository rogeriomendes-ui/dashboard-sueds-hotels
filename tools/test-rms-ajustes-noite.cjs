const test=require('node:test');
const assert=require('node:assert/strict');
const {canManage,effective,nextState}=require('../lib/rms-ajustes-noite');
const {groups}=require('../public/rms-simples');
function fixture(price,discount=10){
  const tariffs=Object.fromEntries(groups.map(group=>[group,{
    current:{standard:price,luxo:200},proposed:{standard:price*(1-discount/100),luxo:180},
    offer:'Promo '+discount+'%',discount,levelLabel:'Normal',adults:{standard:{1:9000,2:price*100,3:15000}}
  }]));
  return {date:'2026-12-19',tariffs};
}
const at='2026-11-28T14:00:00Z';
function change(day,prior,action){
  return {revisao:(prior?.revisao||0)+1,estado:nextState(day,prior,action,'Gestora',at)};
}
test('bloqueio mantém todos os grupos e categorias após novo KPI; desbloqueio usa o cálculo vigente',()=>{
  const first=fixture(100),later=fixture(120,20);
  const lock=change(first,null,{action:'lock',locked:true});
  assert.deepEqual(effective(later,lock).tariffs,first.tariffs);
  assert.deepEqual(effective(later,change(later,lock,{action:'lock',locked:false})).tariffs,later.tariffs);
});
test('edição WEB em centavos respeita ofertas, derivações e escopo, com autoria e horário',()=>{
  const day=fixture(100),edit=change(day,null,{action:'price',group:'WEB Café',room:'standard',cents:12345});
  const result=effective(day,edit),web=result.tariffs['WEB Café'];
  assert.equal(web.current.standard,123.45);assert.equal(web.proposed.standard,111.11);
  assert.deepEqual(web.adults.standard,{1:9000,2:12345,3:15000});
  assert.equal(result.tariffs['SITE Café'].current.standard,92.59);
  assert.equal(result.tariffs['NET Café'].proposed.standard,66.67);
  assert.equal(web.current.luxo,200);
  assert.deepEqual(result.tariffs['WEB MAP'],day.tariffs['WEB MAP']);
  assert.deepEqual(result.management.edits['WEB Café'].standard,{cents:12345,who:'Gestora',at});
  assert.equal(effective(fixture(140,20),edit).tariffs['WEB Café'].proposed.standard,98.76);
});
test('edição específica do SITE prevalece; restaurar remove só essa edição',()=>{
  const day=fixture(100),web=change(day,null,{action:'price',group:'WEB Café',room:'standard',cents:12000});
  const site=change(day,web,{action:'price',group:'SITE Café',room:'standard',cents:9500});
  assert.equal(effective(day,site).tariffs['SITE Café'].proposed.standard,85.5);
  const restored=change(day,site,{action:'auto',group:'SITE Café',room:'standard'});
  assert.equal(effective(day,restored).tariffs['SITE Café'].current.standard,90);
});
test('edição com bloqueio e publicação antiga mantém os demais valores congelados',()=>{
  const day=fixture(100);for(const t of Object.values(day.tariffs))delete t.discount;
  const lock=change(day,null,{action:'lock',locked:true});
  const later=fixture(110,20),edit=change(later,lock,{action:'price',group:'WEB PC',room:'standard',cents:8000});
  const t=effective(later,edit).tariffs;
  assert.equal(t['WEB PC'].proposed.standard,72);assert.deepEqual(t['WEB Café'],day.tariffs['WEB Café']);
  assert.throws(()=>change(day,edit,{action:'price',group:'WEB PC',room:'standard',cents:-2}));
});
test('permissão combina acesso RMS, papel e unidade',()=>{
  const p={rms:true,roles:['gestor_unidade'],hotels:[{code:'PLAZA'}]};
  assert.ok(canManage(p,'PLAZA'));assert.ok(!canManage(p,'PREMIUM'));
  assert.ok(!canManage({...p,rms:false},'PLAZA'));assert.ok(!canManage({...p,roles:['vendedor']},'PLAZA'));
  assert.ok(canManage({...p,roles:['admin_geral']},'PREMIUM'));
});
test('ajuste após oferta conserva a tarifa vigente e pode ser restaurado isoladamente',()=>{
  const day=fixture(440,39),group='SITE Café',room='standard';
  const current=change(day,null,{action:'price',group,room,cents:44000});
  const final=change(day,current,{action:'price',group,room,field:'proposed',cents:27990});
  const result=effective(day,final);
  assert.equal(result.tariffs[group].proposed[room],279.90);
  assert.equal(result.tariffs[group].current[room],440);
  assert.deepEqual(result.management.finalEdits[group][room],{cents:27990,who:'Gestora',at});
  assert.equal(result.tariffs[group].proposed.luxo,180);
  const restored=change(day,final,{action:'auto',group,room,field:'proposed'});
  assert.deepEqual(effective(day,restored).tariffs,effective(day,current).tariffs);
  assert.deepEqual(restored.estado.edits,current.estado.edits);
});
