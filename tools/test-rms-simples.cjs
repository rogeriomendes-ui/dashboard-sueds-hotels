const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const ctx=vm.createContext({module:{exports:{}}});
for(const file of ['rms-rules.js','rms-plaza-tarifas.js','rms-levels.js','rms-trancoso.js','rms-simples.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../public',file),'utf8'),ctx);
const simple=ctx.module.exports;
const hotel={id:'plaza',code:'PLAZA'};
const kpiDay=rate=>({date:'2027-01-23',rate,apartments:100,available:rate===null?null:100-rate,roomTypes:['STD','LX','MAS'].map(code=>({code,apartments:100,occupied:rate,available:rate===null?null:100-rate}))});
const day=kpiDay(65);
test('DeskHotel compara preços de qualquer origem, preserva regras e evita reenvio confirmado',async()=>{
  const date=day.date, code='PLAZA', result=(status,body)=>({status,body});
  const row={roomId:'2463',meal:'1',rate_id:null,maxAdt:4,origin:'importacao',minimumStay:3,chd1:50,
    roomName:'Standard',chd2:null,refundable:null,pet:null,rulesCheckin:null,rulesCheckout:null,
    ...Object.fromEntries(Array.from({length:8},(_,i)=>['pax'+(i+5),null])),
    pax1:468,pax2:468,pax3:655.2,pax4:842.4};
  const map={...row,rate_id:'2475',meal:'3',origin:'portal-sueds'};
  const pc={...row,rate_id:'2476',meal:'99',origin:'importacao'};
  const posts=[];
  let history={}, active=null, reads=0;
  const db={
    rpc(_name,{p_valores,p_tentativa,p_reconferir}){
      return {throwOnError(){
        if(active)return {data:{ocupada:true}};
        const pendentes=Object.fromEntries(Object.entries(p_valores).filter(([k,v])=>history[k]!==v || p_reconferir.includes(k)));
        for(const k in pendentes)delete history[k];
        if(Object.keys(pendentes).length)active=p_tentativa;
        return {data:{pendentes,confirmadas:{...history}}};
      }};
    },
    from(){return this},update(row){history=row.confirmadas;active=null;return this},
    eq(){return this},select(){return this},throwOnError(){return {data:[{noite:date}]}}
  };
  const sandbox=vm.createContext({module:{exports:{}},process:{env:{CR_API_LOGIN:'test',CR_API_PASSWORD:'test',
    CR_HOTEL_ID:'0557',CR_HOTEL_KEY:'test',CR_PARTNER_ORIGIN:'test'}},URL,URLSearchParams,Buffer,AbortSignal,
    require:id=>id==='node:crypto'?require(id):id==='./rms-publicacao'?{service:()=>db}:({json:(_res,status,body)=>result(status,body)}),fetch:async(_url,options)=>{
      if(options.method==='POST')posts.push(JSON.parse(options.body));else reads++;
      return {ok:true,json:async()=>({hotelId:'0557',rates:{[date]:[row,map,pc]}})};
    }});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../lib/rms-deskhotel.js'),'utf8'),sandbox);
  const client={from(){return this},select(){return this},eq(){return this},is(){return this},maybeSingle(){return {data:{id:'hotel'}}}};
  const call=(action,values={STANDARD:46800},recheck=[])=>sandbox.module.exports.preview(client,date,{setHeader(){}},code,action,date,values,recheck);
  assert.deepEqual(Array.from((await call('deskhotel_status')).body.confirmed[date].STANDARD),[46800,46800,65520,84240]);
  assert.equal((await call('deskhotel_atualizar')).body.queued,0);
  const afterFirst=reads;
  assert.equal((await call('deskhotel_atualizar')).body.confirmed,1);
  assert.equal(reads,afterFirst);
  row.pax2=467;
  const changed=await call('deskhotel_atualizar',{STANDARD:46800},['STANDARD']);
  assert.equal(changed.body.queued,1);
  assert.equal(changed.body.pending,1);
  assert.equal(history.STANDARD,undefined);
  assert.equal(posts[0].length,1);
  const item=posts[0][0];
  assert.equal(item.roomId,'2463');
  assert.equal(item.minimumStay,3);
  assert.equal(item.chd1,50);
  assert.deepEqual([item.pax1,item.pax2,item.pax3,item.pax4],[468,468,655.2,842.4]);
  assert.equal((await call('deskhotel_status')).body.confirmed[date].STANDARD[1],46700);
  Object.assign(row,item);
  assert.equal((await call('deskhotel_status')).body.updatedAt[date].STANDARD,undefined);
  row.dateTimeChange='2026-11-25 01:30:00';
  assert.equal((await call('deskhotel_status')).body.updatedAt[date].STANDARD,'2026-11-25T01:30:00Z');
  assert.deepEqual(Array.from((await call('deskhotel_status')).body.confirmed[date].STANDARD),[46800,46800,65520,84240]);
  assert.equal((await call('deskhotel_atualizar')).body.queued,0);
  assert.equal(posts.length,1);
  const plans=await call('deskhotel_atualizar',{'MAP:STANDARD':60000,'PC:STANDARD':70000});
  assert.equal(plans.body.queued,2);
  assert.deepEqual(posts[1].map(i=>[i.roomId,i.pax1,i.pax2,i.pax3,i.pax4,i.chd1]),[
    ['2475',600,600,840,1080,50],['2476',700,700,980,1260,50]
  ]);
  assert.equal((await call('deskhotel_atualizar',{'MAP:LUXO':50000})).body.pending,1);
  active='concorrente';
  const beforeConflict=reads;
  assert.equal((await call('deskhotel_atualizar',{STANDARD:49900})).status,409);
  assert.equal(reads,beforeConflict);
  assert.equal(posts.length,2);
});
test('esgotamento conserva a tarifa registrada ou exibe a projeção da própria grade com oferta',()=>{
  const d=fixture(), over=kpiDay(110);
  delete d.rates[day.date];
  const plaza=simple.night(d,hotel,over,'SITE Café');
  assert.equal(plaza.current.standard,975);
  assert.equal(plaza.proposed.standard,585);
  assert.equal(plaza.levelLabel.standard,'Manter');
  d.hotelBases=simple.indexBases({rows:[{base:'Janeiro',plano:0,quarto:'standard',pax:2,dia:5,valor:800}]});
  d.periods[0].hotel_id='premium';
  const premium=simple.night(d,{code:'PREMIUM',id:'premium'},over,'SITE Café');
  assert.equal(premium.current.standard,780);
  assert.equal(premium.proposed.standard,468);
  assert.equal(premium.levelLabel,'Manter');
  assert.equal(premium.proposed.luxo,null);
});
test('Suíte esgotada do Plaza recupera a grade do nível que corresponde à tarifa mantida',()=>{
  const date='2026-12-02',d=fixture(),soldOut={...kpiDay(100),date};
  Object.assign(d.periods[0],{inicio:'2026-12-01',fim:'2026-12-31'});
  d.catalog.periods={'2026-12-01':0};
  d.catalog.bases[0].grids[0].suite=[1301,1301,1822,2342];
  d.rates[date]={web:{suite:1431.10}};
  const quote=()=>simple.night(d,hotel,soldOut,'WEB Café');
  assert.equal(quote().band.suite,'Manter');
  assert.deepEqual({...quote().adults.suite},{1:143110,2:143110,3:200420,4:257620});
  d.rates[date].web.suite=1431.11;
  assert.equal(quote().adults.suite,null);
});
test('Plaza flutua cada categoria pela ocupação KPI e aceita captura parcial',()=>{
  const reading={...day,roomTypes:[
    {code:'STD',apartments:89,occupied:46,available:53},
    {code:'LX',apartments:20,occupied:6,available:14},
    {code:'MAS',apartments:7,occupied:3,available:4}
  ]};
  const simulate=()=>simple.night(fixture(),hotel,reading,'WEB Café');
  assert.deepEqual({...simulate().proposed},{standard:1100,luxo:1200,suite:1500});
  reading.roomTypes[0].available=0;
  reading.roomTypes.pop();
  assert.deepEqual({...simulate().proposed},{standard:1100,luxo:1200,suite:null});
  delete reading.roomTypes;
  assert.deepEqual({...simulate().proposed},{standard:null,luxo:null,suite:null});
});
function fixture(){return {today:'2027-01-23',offers:[{tipo:'Desconto',nome:'Black Friday',desconto:40,tarifarios:['TARIFÁRIO SITE - CAFÉ DA MANHÃ']}],rates:{[day.date]:{web:{standard:1000,luxo:1200,suite:1500},site:Object.fromEntries(['standard','luxo','suite'].map(k=>[k,{discount:40,offer:'Black Friday',divergence:false}]))}},periods:[{hotel_id:'plaza',inicio:'2027-01-01',fim:'2027-01-31',nome:'Janeiro',pct0:0,pct50:10,pct60:15,pct70:20,pct80:30}],catalog:{bases:[{levels:[0,10,15,20,30].map(pct=>({pct,code:'L'+pct,name:'Nível '+pct})),grids:[{standard:[0,1000],luxo:[0,1200],suite:[0,1500]}]}],periods:{'2027-01-01':0},calendar:{}}};}
test('usa a mesma faixa e não acumula desconto de 40%',()=>{const n=simple.night(fixture(),hotel,day,'SITE Café');assert.equal(n.current.standard,862.5);assert.equal(n.proposed.standard,517.5);assert.equal(n.proposed.luxo,621);assert.equal(n.proposed.suite,776.25);assert.match(n.band.standard,/15%/);});
test('calcula a proposta pela base mesmo com vigente acima da faixa',()=>{const data=fixture();data.rates[day.date].web.standard=1400;const n=simple.night(data,hotel,kpiDay(35),'SITE Café');assert.equal(n.current.standard,750);assert.equal(n.proposed.standard,450);assert.equal(n.reason.standard,"Janeiro · L0");});
test('esgotado e overbooking mantêm valores',()=>{for(const rate of [100,110]){const n=simple.night(fixture(),hotel,kpiDay(rate),'WEB Café');assert.equal(n.proposed.standard,1000);assert.equal(n.band.standard,'Manter');}});
test('oferta SITE não é aplicada no WEB ou NET',()=>{const data=fixture();assert.equal(simple.night(data,hotel,day,'WEB Café').proposed.standard,1150);assert.equal(simple.night(data,hotel,day,'NET Café').proposed.standard,690);});
test('campanha WEB deriva SITE e NET uma vez, só no período elegível',()=>{
  const data=fixture();
  data.offers.push({tipo:'Desconto',nome:'Saldão',desconto:30,derivar_da_web:true,
    reserva:[[data.today,data.today]],estadia:[[day.date,day.date]],tarifarios:['Tarifa WEB - Café da Manhã']});
  const quote=group=>simple.night(data,hotel,day,group).proposed.standard;
  assert.deepEqual(['WEB Café','SITE Café','NET Café'].map(quote),[805,603.75,483]);
  data.today='2027-01-24';
  assert.deepEqual(['WEB Café','SITE Café','NET Café'].map(quote),[1150,517.5,690]);
});
test('não inventa tarifas onde não há grade cadastrada',()=>{
  assert.equal(simple.night(fixture(),hotel,day,'WEB MAP').proposed.standard,null);
  assert.equal(simple.night(fixture(),{id:'other',code:'PREMIUM'},day,'WEB Café').current.standard,null);
});
test('usa a grade por hotel, dia da semana e regime e aplica ofertas do Portal',()=>{
  const cabralia={id:'cabralia',code:'CABRALIA'};
  const base='FERIADOS 1º E 2º SEM 2026';
  const date='2026-11-20';
  const data={today:date,hotelBases:simple.indexBases({rows:[
    {base,plano:0,quarto:'standard',pax:2,dia:4,valor:800},
    {base,plano:0,quarto:'standard',pax:2,dia:5,valor:900},
    {base,plano:1,quarto:'standard',pax:2,dia:4,valor:1000}
  ]}),periods:[{hotel_id:cabralia.id,nome:base,inicio:date,fim:date,pct50:10}],
  offers:[{tipo:'Desconto',nome:'Promoção',desconto:20,tarifarios:['Tarifa WEB - Café da Manhã','TARIFARIO SITE CAFÉ DA MANHÃ']}]};
  const occupancy={date,rate:52,apartments:100,available:57};
  for(const [group,regular,final] of [['WEB Café',880,704],['WEB MAP',1100,1100],['SITE Café',660,528],['NET Café',528,528]]){
    const result=simple.night(data,cabralia,occupancy,group);
    assert.equal(result.current.standard,regular);
    assert.equal(result.proposed.standard,final);
  }
  assert.equal(simple.night(data,cabralia,occupancy,'WEB PC').current.standard,null);
});
test('Trancoso usa a grade por noite e categoria real com flutuação desligada',()=>{
  const trancoso={id:'trancoso',code:'TRANCOSO'};
  const data={today:day.date,periods:[{hotel_id:trancoso.id,inicio:day.date,fim:day.date,pct80:30}],
    hotelBases:simple.indexBases({calendario:[{grade:[[day.date,'Suite Junior','2 Pax',100000],[day.date,'Suite Junior','3 Pax',130000]]}]}),
    offers:[{tipo:'Desconto',nome:'Promoção',desconto:40,tarifarios:['Tarifa Net - Café da Manhã']}]};
  const result=simple.night(data,trancoso,kpiDay(99),'NET Café');
  assert.equal(result.levelLabel,'Desligada');
  assert.equal(result.current['Suite Junior'],600);
  assert.equal(result.proposed['Suite Junior'],360);
});
test('recalcula as faixas sobre a base editada da meia pensão e aplica a melhor oferta elegível uma vez',()=>{
  const d=fixture(),base=d.catalog.bases[0];base.name='Janeiro';base.grids.push({standard:[0,900]});
  d.catalog.edits={'["Janeiro",1,"standard",2,5]':1000};
  const offer={nome:'MAP 40%',tipo:'Desconto',desconto:40,tarifarios:['Tarifário WEB - Meia Pensão'],dias_estadia:[5]};
  d.offers=[offer,{...offer,desconto:10},{...offer,desconto:99,estadia:[['2027-01-24','2027-01-31']]}];
  for(const [rate,expected] of [[45,600],[55,660],[null,null]]){
    assert.equal(simple.night(d,hotel,kpiDay(rate),'WEB MAP').proposed.standard,expected);
  }
  assert.equal(d.catalog.edits['["Janeiro",1,"standard",2,5]'],1000);
});
test('WEB vigente vem do nível e SITE e NET derivam do WEB com o maior desconto elegível',()=>{
  const data=fixture();
  data.offers[0].tarifarios.push('Tarifário WEB - Café da Manhã','Tarifa Net - Café da Manhã');
  data.offers.push({...data.offers[0],desconto:30});
  data.rates[day.date].web.standard=1400;
  for(const [group,regular,final] of [['WEB Café',1150,690],['SITE Café',862.5,517.5],['NET Café',690,414]]){
    const result=simple.night(data,hotel,day,group);
    assert.equal(result.current.standard,regular);
    assert.equal(result.proposed.standard,final);
  }
});
test('simula o nível Omnibees pela ocupação mesmo com aviso anterior diferente',()=>{
  const data=fixture();
  data.catalog.bases[0].levels.at(-1).name='Derivada feriados 30%';
  data.beeHistory=[{level:'L30',nights:[day.date]}];
  for(const [rate,label] of [[35,'L0 · Nível 0'],[55,'L10 · Nível 10 · +10%'],[90,'L30 · Derivada feriados 30%'],[99,'L30 · Derivada feriados 30%'],[100,'Manter'],[null,'—']]){
    assert.equal(simple.night(data,hotel,kpiDay(rate),'WEB Café').levelLabel.standard,label);
  }
});
test('API bloqueia aplicação e automação para RMS Simples sem escrever',async()=>{
  const sandbox=vm.createContext({module:{exports:{}},require:()=>({json:(_res,status,body)=>({status,body})})});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../lib/rms-flutuacao.js'),'utf8'),sandbox);
  const client={from(name){assert.equal(name,'rms_politicas');return {select(){return {eq(){return {maybeSingle:async()=>({data:{modelo:'simples'}})}}}}}}};
  for(const tipo of ['flutuacao_aplicar','flutuacao_automatica']){const result=await sandbox.module.exports(client,{tipo},hotel,{},'', '',()=>true,{});assert.equal(result.status,409);}
});
test('painel mantém a ordem das colunas na visualização por grupo e geral',async()=>{
  class Element {
    constructor(tag='div'){this.tag=tag;this.children=[];this.classList={add(){},remove(){}};this.attributes={};this.textContent='';}
    append(...items){this.children.push(...items);} appendChild(item){this.append(item);return item;}
    replaceChildren(...items){this.children=items;} setAttribute(k,v){this.attributes[k]=v;}
    showModal(){this.open=true;} close(){this.open=false;}
    contains(item){return this.children.includes(item);}
    insertBefore(item,before){this.children.splice(this.children.indexOf(before),0,item);}
    createTHead(){const e=new Element('thead');this.append(e);return e;} createTBody(){const e=new Element('tbody');this.append(e);return e;}
    insertRow(){const e=new Element('tr');this.append(e);return e;} insertCell(){const e=new Element('td');this.append(e);return e;}
  }
  const ids=new Map(),document={getElementById(id){if(!ids.has(id))ids.set(id,new Element());return ids.get(id)},createElement:tag=>new Element(tag),createTextNode:text=>({textContent:text})};
  ctx.document=document;ctx.fetch=async(_url,options)=>{if(JSON.parse(options.body).tipo==='deskhotel_status')return {ok:true,json:async()=>({confirmed:{[day.date]:{STANDARD:[86250,86250,120750,155250]}},updatedAt:{[day.date]:{STANDARD:"2026-11-25T01:30:00Z"}}})};if(JSON.parse(options.body).tipo==='ofertas_consultar')return {ok:true,json:async()=>({ofertas:[]})};assert.equal(JSON.parse(options.body).tipo,'ocupacao_plaza');return {ok:true,json:async()=>({days:[{...day,omnibeesConfirmations:{'WEB Café':{standard:{cents:115000,updatedAt:"2026-11-26T01:30:00Z"}}}}]})}};
  const data={...fixture(),today:'2027-01-23',beeHistory:[]};
  await simple.show(data,hotel,()=>true,()=>{});
  const tabs=ids.get('simpleGroups');assert.equal(tabs.children.length,10);
  const table=ids.get('nights');
  const headers=()=>table.children[0].children[0].children;
  const columns=()=>headers().map(cell=>cell.children.filter(item=>!item.hidden).at(-1)?.textContent||cell.textContent);
  const expected=['Noite','Tx. Ocupação','Tarifa anterior','Última Flutuação','Tarifa após flutuação','Oferta aplicada','Tarifa após oferta'];
  const assertChannelHeaders=channels=>{
    assert.deepEqual(headers().slice(-channels.length).map(cell=>cell.children[0].textContent),channels);
    assert.deepEqual(columns().slice(-channels.length),channels.map(()=> 'Status canal'));
  };
  assert.deepEqual(columns().slice(0,-1),expected);
  assertChannelHeaders(['Omnibees']);
  assert.equal(headers()[4].children.at(-1).textContent,'Vigente após flutuação');
  assert.equal(headers()[4].children.at(-1).hidden,true);
  const webStatus=table.children[1].children[0].children.at(-1).children[0].textContent;
  assert.equal(webStatus,'OK · 25/11/2026');
  tabs.children[6].onclick();
  assert.deepEqual(columns().slice(0,-3),expected);
  assertChannelHeaders(['Omnibees','CVC','Juniper']);
  assert.equal(table.children[1].children[0].children.at(-3).children[0].textContent,webStatus);
  tabs.children.at(-1).onclick();
  const row=table.children[1].children[0];
  assert.deepEqual(columns().slice(0,-4),expected.concat(...Array(8).fill(expected.slice(2))));
  assertChannelHeaders(['DeskHotel','Omnibees','CVC','Juniper']);
  assert.equal(row.children.length,columns().length);
  assert.equal(row.children[0].textContent,'23/01/2027');
  assert.deepEqual(row.children[4].children[0].children.map(item=>item.textContent),
    ['STD','1.150,00','Luxo','1.380,00','Suíte','1.725,00']);
  assert.equal(row.children[1].children[0].children[1].textContent,'65%');
  assert.match(row.children[3].children[0].children[1].textContent,/L15/);
  tabs.children[3].onclick();
  await new Promise(resolve=>setImmediate(resolve));
  const siteRow=table.children[1].children[0];
  const statuses=cell=>cell.children.map(line=>line.textContent);
  assert.deepEqual(statuses(siteRow.children.at(-1)),['OK · 24/11/2026','—','—']);
  assert.deepEqual(columns().slice(0,-1),expected);
  assertChannelHeaders(['DeskHotel']);
  assert.equal(ids.has('updateDeskhotel'),false);
  // O envio geral deve aproveitar a confirmação já carregada no painel.
  let general;
  ctx.openDeskhotelGeneral=options=>{general=options;};
  ids.get('generalDeskhotel').onclick();
  const projected=await general.resolveNights(hotel,{days:[]},day.date,day.date);
  assert.equal(projected[0].date,day.date);
  assert.equal(projected[0].tariffs['SITE Café'].proposed.standard,862.5);
  const read=general.panelStatus('PLAZA',day.date).STANDARD;
  assert.equal(general.matchesDeskhotel(read,86250),true);
  assert.equal(general.matchesDeskhotel(read,86251),false);
  assert.equal(general.matchesDeskhotel([86250,86250,120749,155250],86250),false);
  assert.equal(general.panelStatus('PREMIUM',day.date),undefined);
  const prices={STANDARD:[86251,86251,120751,155252]};
  general.showStatus('PLAZA',day.date,prices,{});
  assert.equal(statuses(siteRow.children.at(-1))[0],'Pendente');
  general.showStatus('PLAZA',day.date,prices,{STANDARD:'2026-10-30T12:00:00Z'});
  assert.equal(statuses(siteRow.children.at(-1))[0],'Pendente · última atualização em 30/10/2026');
  general.showStatus('PLAZA',day.date,null);
  assert.equal(statuses(siteRow.children.at(-1))[0],'Consulta indisponível');
});

test('cancelamento conserva a derivada por categoria antes da oferta vigente',()=>{
  const data=fixture();
  const prior={'WEB Café':simple.night(data,hotel,kpiDay(65),'WEB Café')};
  const lower=kpiDay(40);
  lower.roomTypes[1]=kpiDay(90).roomTypes[1];
  const result=simple.night(data,hotel,lower,'SITE Café',prior);
  assert.equal(result.current.standard,862.5);
  assert.equal(result.proposed.standard,517.5);
  assert.equal(result.current.luxo,1170);
  assert.match(result.levelLabel.standard,/L15/);
  assert.match(result.levelLabel.luxo,/L30/);
  data.periods[0].pct0=-10;
  assert.equal(simple.night(data,hotel,lower,'WEB Café').current.standard,1000);
});

test('projeção inclui a última noite cadastrada e aplica a oferta sobre a base sem KPI',()=>{
  const data=fixture();
  const date='2028-02-29';
  data.periods.push({...data.periods[0],inicio:date,fim:date,base_origem:'Janeiro'});
  data.catalog.bases[0].name='Janeiro';
  const days=simple.tariffDays(data,hotel,[day]);
  const last=days.at(-1);
  assert.equal(last.date,date);
  assert.equal(last.rate,null);
  const prices=simple.night(data,hotel,last,'SITE Café');
  assert.equal(prices.current.standard,750);
  assert.equal(prices.proposed.standard,450);
});

test('ocupados vazio equivale a zero somente com disponibilidade integral e inventário positivo',()=>{
  const reading={...day,roomTypes:[
    {code:'STD',apartments:89,occupied:null,available:88},
    {code:'LX',apartments:20,occupied:null,available:20},
    {code:'MAS',apartments:0,occupied:null,available:0}
  ]};
  const rate=simple.night(fixture(),hotel,reading,'WEB Café');
  assert.equal(rate.current.standard,null);
  assert.equal(rate.current.luxo,1200);
  assert.equal(rate.current.suite,null);
});

test('lote Omnibees compara somente WEB regular, inclusive mudanças exclusivas de pax',()=>{
  const sandbox=vm.createContext({module:{exports:{}},require:()=>({})});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../lib/rms-publicacao.js'),'utf8'),sandbox);
  const changes=sandbox.module.exports.webChanges;
  const make=(web,pax,offer,site)=>({days:[{date:day.date,tariffs:{
    'WEB Café':{current:{standard:web},proposed:{standard:offer},adults:{standard:{1:pax,2:web*100}}},
    'SITE Café':{current:{standard:site}},'NET Café':{current:{standard:site}}
  }}]});
  const prior=make(100,10000,90,75);
  assert.equal(changes(prior,make(100,10000,80,70),day.date).length,0);
  assert.equal(changes(prior,make(100,11000,90,75),day.date)[0].adults[1],11000);
  assert.equal(changes(prior,make(105,10000,90,75),day.date)[0].group,'WEB Café');
  assert.equal(changes(prior,make(105,10000,90,75),'2028-01-01').length,0);
});

test('Atualizar agora republica ofertas com o mesmo mapa, sem duplicar resultados',async()=>{
  let discount=10;
  const capture='2026-12-01T13:00:00.000Z',files=new Map();
  const store={
    list:async()=>({data:[...files.keys()].sort().reverse().map(name=>({name}))}),
    download:async name=>({data:new Blob([files.get(name.split('/').at(-1))])}),
    upload:async(name,file)=>{files.set(name.split('/').at(-1),file);return {};},
  };
  const source=(res,value)=>{res.statusCode=200;res.end(JSON.stringify(value));};
  const deps={
    './portal-auth':{json:(_,status,payload)=>({status,payload})},
    '@supabase/supabase-js':{createClient:()=>({storage:{from:()=>store}})},
    '../api/portal/rms':{readForPublication:(_,res)=>source(res,{...fixture(),hotels:[hotel],policies:[]})},
    '../server':{inventoryOccupancy:async()=>({updatedAt:capture,occupancy:[{hotel:'SUEDS PLAZA',days:[{...day,capturedAt:capture}]}]})},
    './rms-ofertas':{handle:(_,body,res)=>source(res,{ofertas:[{detalhes:{tipo:'Desconto',nome:'Oferta WEB',desconto:discount,tarifarios:['Tarifa WEB - Café da manhã'],derivar_da_web:true}}]})},
    '../public/rms-simples':simple,
    './rms-ajustes-noite':{rowsFor:async()=>new Map()}
  };
  const sandbox=vm.createContext({Buffer,process:{env:{}},module:{exports:{}},require:id=>deps[id]||require(id)});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../lib/rms-publicacao.js'),'utf8'),sandbox);
  const refresh=()=>sandbox.module.exports.refreshOffers({});
  assert.equal((await refresh()).payload.changed,true);
  assert.equal(files.size,1);
  discount=46;
  assert.equal((await refresh()).payload.changed,true);
  const name=[...files.keys()].sort().at(-1);
  assert.match(name,/^2026-12-01T13-00-00\.000Z\.v3-/);
  const saved=JSON.parse(require('node:zlib').gunzipSync(files.get(name)));
  const tariffs=saved.plaza.days.find(d=>d.date===day.date).tariffs;
  assert.equal(tariffs['WEB Café'].discount,46);
  assert.equal(tariffs['SITE Café'].proposed.standard,465.75);
  assert.equal(tariffs['NET Café'].proposed.standard,372.6);
  assert.equal((await refresh()).payload.changed,false);
  assert.equal(files.size,2);
});

test('sentido da flutuação por hotel: padrão retém, bidirecional reduz e volta a subir',()=>{
  const data=fixture(),previous={'WEB Café':simple.night(data,hotel,kpiDay(65),'WEB Café')};
  data.policies=[{hotel_id:'outro',flutuar_para_baixo:true}];
  assert.equal(simple.night(data,hotel,kpiDay(40),'WEB Café',previous).current.standard,1150);
  data.policies.push({hotel_id:hotel.id,flutuar_para_baixo:true});
  const low=simple.night(data,hotel,kpiDay(40),'WEB Café',previous);
  assert.equal(low.current.standard,1000);
  const site=simple.night(data,hotel,kpiDay(40),'SITE Café',previous);
  assert.equal(site.current.standard,750);assert.equal(site.proposed.standard,450);
  assert.equal(simple.night(data,hotel,kpiDay(90),'WEB Café',{'WEB Café':low}).current.standard,1300);
  data.policies[1].flutuar_para_baixo=false;
  assert.equal(simple.night(data,hotel,kpiDay(40),'WEB Café',previous).current.standard,1150);
});
test('envio geral compara o histórico por noite e envia somente os itens necessários',async()=>{
  class Element {
    children=[];
    append(...elements){this.children.push(...elements)}
    replaceChildren(...elements){this.children=elements}
    setAttribute(){}
    addEventListener(){}
    showModal(){}
  }
  const modal=new Element();
  const scope=vm.createContext({document:{createElement:()=>new Element()}});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../public/rms-deskhotel-geral.js'),'utf8'),scope);
  const first='2026-12-16',second='2026-12-17',calls=[];
  const history={[first]:{STANDARD:10000},[second]:{STANDARD:9900}};
  scope.openDeskhotelGeneral({modal,hotels:[hotel],today:first,siteGroups:['SITE Café'],
    channelKey:(_group,room)=>room.toUpperCase(),panelStatus:()=>undefined,showStatus(){},
    async resolveNights(){return [first,second].map(date=>({date,tariffs:{'SITE Café':{
      proposed:date===first?{standard:100}:{standard:100,luxo:120}
    }}}))},
    async request(action,body){
      calls.push([action,body]);
      if(action==='simulacao_publicada')return {};
      assert.equal(action,'deskhotel_lote');
      return {queued:1,unchanged:1,observed:0,pending:1};
    }
  });
  const [,,fieldset,,end,send,,status]=modal.children;
  fieldset.children[1].children[0].checked=true;
  end.children[1].value=second;
  await send.onclick();
  assert.deepEqual(calls.map(([action])=>action),['simulacao_publicada','deskhotel_lote']);
  assert.equal(calls[1][1].noite,first);
  assert.deepEqual({...calls[1][1].valores[second]},{STANDARD:10000,LUXO:12000});
  assert.match(status.children[0].textContent,/1 pendentes. Envios aceitos: 1/);
});

 test('pendências Omnibees seguem a confirmação por categoria, regime e adultos',()=>{
  const check=simple.channelPending;
  assert.equal(check({cents:10000},12000),true);
  assert.equal(check({cents:12000},10000),true);
  assert.equal(check({cents:10000},10000),false);
  assert.equal(check(undefined,10000),false);
  assert.equal(check({cents:null},10000),false);
  assert.equal(check({cents:10000},0),false);
  assert.equal(check({cents:10000,adults:{2:10000,3:14000}},10000,{2:10000,3:15000}),true);
  assert.equal(check({cents:10000,adults:{2:10000,3:15000}},10000,{2:10000,3:15000}),false);
  assert.equal(check({cents:10000},10000,{2:10000,3:15000}),false);
});
test('Plaza 31/12 mantém a última publicação por quarto e regime aos 100%',()=>{
  const date='2026-12-31',data=fixture(),reading={...kpiDay(100),date};
  reading.roomTypes[1]={code:'LX',apartments:100,occupied:65,available:35};
  data.periods[0]={...data.periods[0],inicio:date,fim:date};
  const base=data.catalog.bases[0];
  data.catalog.periods={[date]:0};data.catalog.calendar={[date]:{code:'L30'}};
  base.grids=[1765,2125,2485].map(v=>({standard:[v,v],luxo:[1000,1000],suite:[1000,1000]}));
  data.rates={[date]:{web:{standard:2294.5}}};
  const groups=['WEB Café','WEB MAP','WEB PC'];
  data.offers=[{tipo:'Desconto',nome:'PROMO SUEDS 10%',desconto:10,tarifarios:['TARIFÁRIO WEB - CAFÉ DA MANHÃ','TARIFÁRIO WEB - MEIA PENSÃO','TARIFÁRIO WEB - PENSÃO COMPLETA']}];
  const prior={};
  groups.forEach((group,i)=>{
    const old=[2118,2550,2982][i],final=[1906.2,2295,2683.8][i];
    prior[group]={current:{standard:old,luxo:900},discount:10,proposed:{standard:final}};
    const held=simple.night(data,hotel,reading,group,prior);
    assert.equal(held.current.standard,old);assert.equal(held.proposed.standard,final);
    assert.equal(held.levelLabel.standard,'Manter');
    assert.notEqual(held.current.luxo,900);
    assert.equal(simple.night(data,hotel,reading,group).current.standard,[2294.5,2762.5,3230.5][i]);
  });
  data.offers=[];
  assert.equal(simple.night(data,hotel,reading,groups[0],prior).proposed.standard,2118);
});
