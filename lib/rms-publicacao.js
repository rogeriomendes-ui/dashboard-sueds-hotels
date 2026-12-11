const {createHmac,timingSafeEqual}=require('node:crypto');
const {gzipSync,gunzipSync}=require('node:zlib');
const {json}=require('./portal-auth');
const simple=require('../public/rms-simples');
const adjustments=require('./rms-ajustes-noite');
const folder='rms-simples-v1';
const labels={PLAZA:'SUEDS PLAZA',CABRALIA:'SUEDS CABRALIA',SEGUNDO_SOL:'SUEDS SEGUNDO SOL',
  PREMIUM:'SUEDS PREMIUM',TRANCOSO:'SUEDS TRANCOSO',CASAS:'CASAS SUEDS ARRAIAL'};

function service(){
  const key=process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  return require('@supabase/supabase-js').createClient(process.env.PORTAL_SUPABASE_URL ||
    'https://pjcmjytiovuukbkewxjj.supabase.co',key,{auth:{persistSession:false,autoRefreshToken:false}});
}
function bucket(db){return db.storage.from('sueds-captures-shadow');}
async function latest(store){
  const {data,error}=await store.list(folder,{limit:1,sortBy:{column:'name',order:'desc'}});
  if(error) throw error;
  return data[0]?.name;
}
async function read(handler){
  let value;
  const response={setHeader(){},end(body){
    if(this.statusCode!==200) throw Error('RMS_SOURCE_FAILED');
    value=JSON.parse(body);
  }};
  await handler(response);
  if(!value) throw Error('RMS_SOURCE_EMPTY');
  return value;
}
const iso=value=>typeof value==='string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) && Number.isFinite(Date.parse(value));
function authorized(body,signature,secret,now=Date.now()){
  if(!secret || !iso(body?.capturedAt) || !iso(body.sentAt) || Math.abs(Date.parse(body.sentAt)-now)>300000 ||
      Date.parse(body.capturedAt)>Date.parse(body.sentAt) || !/^[0-9a-f]{64}$/.test(signature||'')) return false;
  const expected=createHmac('sha256',secret).update(['rms-simples-v1',body.sentAt,body.capturedAt,...(body.slot===undefined?[]:[body.slot]),...(body.action===undefined?[]:[body.action])].join('\n')).digest();
  return timingSafeEqual(expected,Buffer.from(signature,'hex'));
}
async function downloadSnapshot(store,name){
  const {data,error}=await store.download(folder+'/'+name);
  if(error) throw error;
  return JSON.parse(gunzipSync(Buffer.from(await data.arrayBuffer())));
}
function previousPrices(prior,tariffs){
  const result={...prior?.previousPrices};
  const published=prior?.managedAtPublication||prior?.tariffs;
  for(const [group,tariff] of Object.entries(tariffs)){
    const prices={...result[group]};
    for(const [room,value] of Object.entries(tariff.current||{})){
      const old=published?.[group]?.current?.[room];
      if(old>0 && value>0 && Math.round(old*100)!==Math.round(value*100))prices[room]=old;
      else if(!(prices[room]>0) && (old>0 || value>0))prices[room]=old>0?old:value;
    }
    if(Object.keys(prices).length)result[group]=prices;
  }
  return result;
}
// Older publications contain the prices but do not carry their last change forward.
let historicalName,historicalPrices;
async function reconstructPrices(store,name){
  const files=[];
  for(let offset=0;;offset+=100){
    const {data,error}=await store.list(folder,{limit:100,offset,sortBy:{column:'name',order:'asc'}});
    if(error)throw error;
    files.push(...data.filter(file=>file.name<=name && file.name.endsWith('.json.gz')));
    if(data.length<100 || data.at(-1).name>=name)break;
  }
  let previous={};
  for(const file of files){
    const current=await downloadSnapshot(store,file.name);
    const next={};
    for(const [id,hotel] of Object.entries(current)){
      const nights=new Map();
      for(const day of hotel.days){
        const tariffs=day.managedAtPublication||day.tariffs||{};
        nights.set(day.date,{tariffs,previousPrices:previousPrices(previous[id]?.get(day.date),tariffs)});
      }
      next[id]=nights;
    }
    previous=next;
  }
  for(const nights of Object.values(previous))for(const [date,day] of nights)nights.set(date,day.previousPrices);
  return previous;
}
async function restoreHistory(store,name,snapshot){
  if(!name || Object.values(snapshot).every(h=>h.previousPricesComplete===2))return;
  if(historicalName!==name || !historicalPrices){
    historicalName=name;
    historicalPrices=reconstructPrices(store,name).catch(error=>{
      if(historicalName===name)historicalPrices=null;
      throw error;
    });
  }
  const prices=await historicalPrices;
  for(const [id,hotel] of Object.entries(snapshot)){
    for(const day of hotel.days)day.previousPrices=prices[id]?.get(day.date)||{};
  }
}
async function publish(capturedAt){
  const db=service(),store=bucket(db);
  const refreshAt=capturedAt?null:new Date().toISOString();
  const priorName=await latest(store);
  if(capturedAt && priorName>=capturedAt.replace(/:/g,'-')+'.v2.json.gz')return;
  const data=await read(res=>require('../api/portal/rms').readForPublication(db,res));
  const map=await require('../server').inventoryOccupancy(data.today,'2027-12-31','');
  if(!iso(map.updatedAt) || (capturedAt && map.updatedAt!==capturedAt))throw Error('RMS_CAPTURE_MISMATCH');
  // Sort by the source map first, then by the start of a manual recalculation.
  const suffix=refreshAt?'.v3-'+refreshAt.replace(/:/g,'-'):'.v2';
  const filename=map.updatedAt.replace(/:/g,'-')+suffix+'.json.gz';
  if(priorName>=filename)return {changed:false};
  const previous=priorName?await downloadSnapshot(store,priorName):{};
  await restoreHistory(store,priorName,previous);
  const hotels={};
  const saleTime=new Date().toLocaleTimeString('pt-BR',{timeZone:'America/Bahia',hour:'2-digit',minute:'2-digit'});
  for(const hotel of data.hotels){
    if(data.policies.some(p=>p.hotel_id===hotel.id && p.modelo==='proprio')) continue;
    const label=labels[hotel.code] || (/casas/i.test(hotel.name)?labels.CASAS:hotel.name.toUpperCase());
    const days=map.occupancy.find(h=>h.hotel===label)?.days;
    if(!days?.some(d=>d.capturedAt)) throw Error('RMS_INCOMPLETE_MAP');
    const query={hotel_id:hotel.id};
    const [offers,bases]=await Promise.all([
      read(res=>require('./rms-ofertas').handle(db,{...query,tipo:'ofertas_consultar'},res)),
      hotel.code==='PLAZA'?null:read(res=>require('./rms-bases').handle(db,{...query,tipo:'bases_consultar'},res))
    ]);
    const inputs={...data,saleTime,offers:offers.ofertas.map(row=>row.detalhes),hotelBases:bases?simple.indexBases(bases):null};
    const priorDays=new Map(previous[hotel.id]?.days.map(day=>[day.date,day]));
    const calculated=simple.tariffDays(inputs,hotel,days).map(day=>{
      const prior=priorDays.get(day.date);
      const tariffs=Object.fromEntries(simple.groups.map(group=>[group,
        simple.night(inputs,hotel,day,group,prior?.tariffs,prior?.managedAtPublication||prior?.tariffs)]));
      return {...day,tariffs};
    });
    hotels[hotel.id]={previousPricesComplete:2,tariffHorizon:true,days:calculated};
    // Keep the automatic calculation for unlocking, and the effective values for historical comparisons.
    const control=await adjustments.rowsFor(db,hotel.id,hotels[hotel.id].days);
    for(const day of hotels[hotel.id].days){
      const row=control.get(day.date);
      if(row)day.managedAtPublication=adjustments.effective(day,row).tariffs;
      day.previousPrices=previousPrices(priorDays.get(day.date),day.managedAtPublication||day.tariffs);
    }
  }
  if(!Object.keys(hotels).length) throw Error('RMS_EMPTY_PUBLICATION');
  const serialized=JSON.stringify(hotels);
  if(refreshAt && priorName?.startsWith(map.updatedAt.replace(/:/g,'-')+'.') && serialized===JSON.stringify(previous))return {changed:false};
  const {error}=await store.upload(folder+'/'+filename,gzipSync(serialized),{contentType:'application/octet-stream',upsert:false});
  if(error && !((await latest(store))>=filename)) throw error;
  return {changed:true};
}
async function refreshOffers(res){
  try{return json(res,200,await publish());}
  catch{return json(res,503,{error:'Não foi possível atualizar as tarifas com o último mapa KPI. Tente novamente.'});}
}
async function trigger(req,res){
  if(req.method!=='POST') return json(res,405,{ok:false});
  let body=req.body;
  if(typeof body==='string'){try{body=JSON.parse(body);}catch{return json(res,400,{ok:false});}}
  if(!authorized(body,req.headers['x-rms-signature'],process.env.SUEDS_CAPTURE_API_TOKEN)) return json(res,403,{ok:false});
  if(body.action!==undefined){
    if(body.action!=='status')return json(res,400,{ok:false});
    try{
      const name=body.capturedAt.replace(/:/g,'-')+'.v2.json.gz';
      const {data,error}=await bucket(service()).list(folder,{search:name,limit:1});
      if(error)throw error;
      return json(res,200,{published:data.some(file=>file.name===name)});
    }catch{return json(res,503,{ok:false});}
  }
  try{
    await publish(body.capturedAt);
    const db=service(),store=bucket(db);
    const name=await latest(store);
    // Only dispatch a calculation based on the authenticated capture.
    if(name?.startsWith(body.capturedAt.replace(/:/g,'-')+'.')){
      await require('./rms-deskhotel-diario').run({db,capturedAt:body.capturedAt,slot:body.slot,
        loadSnapshot:()=>downloadSnapshot(store,name)});
    }
    return json(res,200,{ok:true});
  }
  catch(error){console.error('RMS cloud publication failed',String(error.code||error.message).slice(0,120));return json(res,503,{ok:false});}
}
const confirmationsTable='rms_conferencias_omnibees';
async function confirmOmnibees(body,profile,res){
  const {hotel_id,noite,grupo,quarto,adultos}=body;
  const date=new Date(noite);
  if(typeof hotel_id!=='string'||!/^[0-9a-f-]{36}$/i.test(hotel_id)||
    typeof noite!=='string'||!Number.isFinite(+date)||date.toISOString().slice(0,10)!==noite||
    !['WEB Café','WEB MAP','WEB PC'].includes(grupo)||typeof quarto!=='string'||!quarto.trim()||quarto.length>150||
    !adultos||Array.isArray(adultos)||!Object.hasOwn(adultos,'2')||
    !Object.entries(adultos).every(([p,v])=>/^[1-9]\d?$/.test(p)&&Number.isSafeInteger(v)&&v>0))
    return json(res,400,{error:'Conferência de tarifa inválida.'});
  const db=service();
  const {data:hotel}=await db.from('hotels').select('code').eq('id',hotel_id).eq('status','active').is('deleted_at',null).maybeSingle().throwOnError();
  if(!hotel||!adjustments.canManage(profile,hotel.code))return json(res,403,{error:'Conferência restrita ao gestor do hotel.'});
  const updatedAt=new Date().toISOString();
  await db.from(confirmationsTable).upsert({hotel_id,noite,grupo,quarto,adultos,conferido_em:updatedAt},
    {onConflict:'hotel_id,noite,grupo,quarto'}).throwOnError();
  return json(res,200,{updatedAt});
}
async function attachConfirmations(db,hotelId,days){
  if(!days.length)return;
  const lookup=new Map(days.map(d=>[d.date,d]));
  const dates=[...lookup.keys()].sort();
  for(let offset=0;;offset+=500){
    const {data}=await db.from(confirmationsTable).select('noite,grupo,quarto,adultos,conferido_em').eq('hotel_id',hotelId)
      .gte('noite',dates[0]).lte('noite',dates.at(-1)).order('noite').order('grupo').order('quarto').range(offset,offset+499).throwOnError();
    for(const r of data){
      const day=lookup.get(r.noite);if(!day)continue;
      const records=day.omnibeesConfirmations??={};
      (records[r.grupo]??={})[r.quarto]={adults:r.adultos,cents:r.adultos[2],updatedAt:r.conferido_em};
    }
    if(data.length<500)return;
  }
}
async function serve(hotelId,res,profile){
  if(typeof hotelId!=='string'||!/^[a-f0-9-]{36}$/i.test(hotelId)) return json(res,400,{error:'Hotel inválido.'});
  const db=service(),store=bucket(db),name=await latest(store);
  if(!name) return json(res,200,null);
  const snapshot=await downloadSnapshot(store,name);
  const hotel=snapshot[hotelId];
  if(!hotel)return json(res,200,null);
  const rows=await adjustments.rowsFor(db,hotelId,hotel.days);
  await restoreHistory(store,name,snapshot);
  hotel.days=hotel.days.map(day=>{
    const effective=adjustments.effective(day,rows.get(day.date));
    const prices=previousPrices(day,effective.tariffs);
    delete effective.managedAtPublication;
    return {...effective,previousPrices:prices};
  });
  await attachConfirmations(db,hotelId,hotel.days);
  await require('./rms-cvc-confirmacoes').attach(db,hotelId,hotel.days);
  hotel.publication=name;
  const property=await db.from('hotels').select('code').eq('id',hotelId).single().throwOnError();
  hotel.canManage=adjustments.canManage(profile,property.data.code);
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Encoding','gzip');
  res.statusCode=200;
  res.end(gzipSync(JSON.stringify(hotel)));
}
function webChanges(previous,current,today){
  const before=new Map(previous.days.map(d=>[d.date,d.tariffs])),items=[];
  for(const day of current.days){
    if(day.date<today)continue;
    for(const group of ['WEB Café','WEB MAP','WEB PC']){
      const tariff=day.tariffs?.[group],prior=before.get(day.date)?.[group];
      for(const [room,value] of Object.entries(tariff?.current||{})){
        if(!(value>0))continue;
        const adults=tariff.adults?.[room],old=prior?.adults?.[room];
        const changed=adults&&old&&Object.keys(adults).some(p=>adults[p]!==old[p]);
        if(!changed && Math.round(value*100)===Math.round(prior?.current?.[room]*100))continue;
        items.push({date:day.date,group,room,adults,tariff:{current:tariff.current,band:tariff.band}});
      }
    }
  }
  return items;
}
async function changes(hotelId,res,baseline){
  if(typeof hotelId!=='string'||!/^[a-f0-9-]{36}$/i.test(hotelId))return json(res,400,{error:'Hotel inválido.'});
  const db=service(),store=bucket(db);
  const {data,error}=await store.list(folder,{limit:30,sortBy:{column:'name',order:'desc'}});
  if(error)throw error;
  if(data.length<2)return json(res,409,{error:'São necessárias duas publicações do RMS para comparar.'});
  const options=data.slice(1).map(f=>f.name);
  const selected=baseline??options[0];
  if(!options.includes(selected))return json(res,409,{error:'A publicação escolhida saiu do histórico recente. Reabra a comparação.'});
  const [now,old]=await Promise.all([data[0].name,selected].map(name=>downloadSnapshot(store,name).then(s=>s[hotelId])));
  if(!old||!now)return json(res,409,{error:'Hotel sem duas publicações comparáveis.'});
  const rows=await adjustments.rowsFor(db,hotelId,now.days);
  now.days=now.days.map(d=>adjustments.effective(d,rows.get(d.date)));
  old.days=old.days.map(d=>d.managedAtPublication?{...d,tariffs:d.managedAtPublication}:d);
  res.setHeader('Cache-Control','no-store');
  return json(res,200,{baselines:options,selected,items:webChanges(old,now,new Date().toLocaleDateString('en-CA',{timeZone:'America/Bahia'}))});
}
async function history({id:hotelId,code},publication,res,stay){
  const db=service(),store=bucket(db);
  const {data,error}=await store.list(folder,{limit:100,sortBy:{column:'name',order:'desc'}});
  if(error)throw error;
  const names=data.map(file=>file.name).filter(name=>/^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z(?:\.v\d+(?:-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z)?)?\.json\.gz$/.test(name));
  const stamps=new Map(data.map(file=>[file.name,file.created_at]));
  const publications=names.slice(0,-1);
  res.setHeader('Cache-Control','no-store');
  if(publication==null)return json(res,200,{publications,stamps:Object.fromEntries(stamps)});
  const index=publications.indexOf(publication);
  if(index<0)return json(res,409,{error:'Reabra o histórico para atualizar a lista.'});
  if(stay){
    const batch=names.slice(index,index+5);
    const events=[];
    let previous;
    for(const name of batch.reverse()){
      const snapshot=await downloadSnapshot(store,name);
      const current=snapshot[hotelId]?.days.find(day=>day.date===stay);
      if(previous && current){
        const rows=historyRows([previous],[current],code,true);
        if(rows.length)events.push({name,rows});
      }
      previous=current;
    }
    await require('./rms-resumo-diario').fillChannelStatus(db,hotelId,events.flatMap(event=>event.rows));
    return json(res,200,{events:events.reverse(),next:publications[index+4]||null});
  }
  const [current,previous]=await Promise.all(names.slice(index,index+2).map(async name=>(await downloadSnapshot(store,name))[hotelId]));
  if(!current||!previous)return json(res,200,{comparable:false});
  const rows=historyRows(previous.days,current.days,code,true);
  await require('./rms-resumo-diario').fillChannelStatus(db,hotelId,rows);
  return json(res,200,{comparable:true,rows});
}
const historyPercent=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2});
const roomLabel=(field,room)=>typeof field==='string'?field:field?.[room];
const manualLabel=label=>label==='Ajuste manual'||label==='Derivada da WEB editada';
const fluctuationPercent=band=>/^\+?(-?\d+(?:[.,]\d+)?)% sobre a base$/.exec(band||'')?.[1];

function historyReason(prior,tariff,room,oldRate,rate){
  const label=roomLabel(tariff.levelLabel,room);
  if(manualLabel(label))return label==='Ajuste manual'?'Edição manual':'Edição manual da WEB';
  if(manualLabel(roomLabel(prior.levelLabel,room)))return 'Retorno ao cálculo automático';

  const oldBand=roomLabel(prior.band,room),band=roomLabel(tariff.band,room);
  const pct=fluctuationPercent(band);
  if(!oldBand||oldBand===band||pct==null)return 'Motivo não registrado';

  const percent=Number(pct.replace(',','.'));
  const reason=percent===0?'Retorno à tarifa base':
    'Flutuação '+(percent>0?'+':'')+historyPercent.format(percent)+'%';
  if(Number.isFinite(oldRate)&&Number.isFinite(rate)){
    const from=historyPercent.format(oldRate),to=historyPercent.format(rate);
    if(from!==to)return reason+' · Ocupação de '+from+'% a '+to+'%';
  }
  return reason;
}

function historyRows(previous,current,code,includeOffers=false){
  const before=new Map(previous.map(day=>[day.date,day]));
  const rows=[];
  for(const day of current){
    const prior=before.get(day.date);
    if(!prior)continue;
    const oldTariffs=prior.managedAtPublication||prior.tariffs;
    const tariffs=day.managedAtPublication||day.tariffs;
    const oldOccupancy=code==='PLAZA'?simple.plazaOccupancy(prior):null;
    const occupancy=code==='PLAZA'?simple.plazaOccupancy(day):null;
    for(const [group,tariff] of Object.entries(tariffs||{})){
      const oldTariff=oldTariffs?.[group];
      for(const [room,value] of Object.entries(tariff?.current||{})){
        const old=oldTariff?.current?.[room];
        const priorFinal=oldTariff?.proposed?.[room],final=tariff.proposed?.[room];
        const offerChanged=includeOffers && priorFinal>0 && final>0 && Math.round(priorFinal*100)!==Math.round(final*100);
        if(old>0 && value>0 && (Math.round(old*100)!==Math.round(value*100) || offerChanged))
          rows.push({date:day.date,group,room,old,value,occupancy:occupancy?occupancy[room]:day.rate,
            offer:roomLabel(tariff.offer,room),...(includeOffers?{web:(tariffs['WEB '+group.split(' ')[1]])?.current?.[room],adults:(tariffs['WEB '+group.split(' ')[1]])?.adults?.[room]}:{}),afterOffer:tariff.proposed?.[room],panelLevel:roomLabel(tariff.levelLabel,room),reason:historyReason(oldTariff,tariff,room,oldOccupancy?oldOccupancy[room]:prior.rate,occupancy?occupancy[room]:day.rate)});
      }
    }
  }
  return rows;
}
async function adjust(body,profile,res){
  const id=body.hotel_id,date=body.date;
  if(typeof id!=='string'||!/^[a-f0-9-]{36}$/i.test(id)||typeof date!=='string'||!/^\d{4}-\d\d-\d\d$/.test(date)||
      date<new Date().toLocaleDateString('en-CA',{timeZone:'America/Bahia'})||
      !Number.isSafeInteger(body.revision)||body.revision<0)return json(res,400,{error:'Noite inválida.'});
  const db=service(),store=bucket(db);
  const property=await db.from('hotels').select('code').eq('id',id).eq('status','active').is('deleted_at',null).maybeSingle().throwOnError();
  if(!property.data||!adjustments.canManage(profile,property.data.code))return json(res,403,{error:'Edição restrita ao gestor do hotel.'});
  const name=await latest(store);
  const conflict=()=>json(res,409,{error:'A noite foi atualizada. Recarregue o painel antes de editar.'});
  if(name!==body.publication)return conflict();
  const [snapshot,rows]=await Promise.all([downloadSnapshot(store,name),adjustments.readRows(db,id,date,date)]);
  const day=snapshot[id]?.days.find(d=>d.date===date),prior=rows.get(date);
  if(!day?.tariffs)return json(res,404,{error:'Noite sem cálculo publicado.'});
  if((prior?.revisao??0)!==body.revision)return conflict();
  const at=new Date().toISOString();
  let state,updated;
  try{
    state=adjustments.nextState(day,prior,body,profile.name,at);
    updated=adjustments.effective(day,{estado:state,revisao:body.revision+1});
  }catch(error){return json(res,400,{error:error.message});}
  const original=adjustments.effective(day,prior);
  const field=body.field??'current';
  const change=body.action==='lock'?{action:body.action,locked:body.locked}:
    {action:body.action,group:body.group,room:body.room,field,before:original.tariffs[body.group][field][body.room],
      after:updated.tariffs[body.group][field][body.room]};
  const {error}=await db.from('rms_ajustes_noite').insert({hotel_id:id,noite:date,revisao:body.revision+1,
    estado:state,alteracao:change,usuario_id:profile.id,usuario:profile.name,gravado_em:at});
  if(error?.code==='23505')return conflict();
  if(error)throw error;
  return json(res,200,{tariffs:updated.tariffs,management:updated.management,previousPrices:previousPrices(day,updated.tariffs)});
}
module.exports={attachConfirmations,service,bucket,folder,downloadSnapshot,historyRows,history,confirmOmnibees,serve,trigger,authorized,changes,webChanges,adjust,refreshOffers};
