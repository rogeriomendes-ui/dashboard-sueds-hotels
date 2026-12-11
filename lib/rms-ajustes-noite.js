const {groups}=require('../public/rms-simples');
const {plazaPrices}=require('../public/rms-plaza-tarifas');

function canManage(profile,code){
  return profile?.rms && (profile.roles.includes('admin_geral') ||
    (profile.roles.includes('gestor_unidade') && profile.hotels.some(h=>h.code===code)));
}
function discount(tariff){
  if(Number.isFinite(tariff.discount))return tariff.discount;
  if(tariff.offer==='Sem oferta elegível')return 0;
  // Older publications store the applied offer label, without a numeric field.
  const rates=[...new Set(Array.from((tariff.offer||'').matchAll(/(\d+(?:[.,]\d+)?)\s*%/g),m=>Number(m[1].replace(',','.'))))];
  if(rates.length===1 && rates[0]<=100)return rates[0];
  throw Error('Oferta sem percentual inequívoco. Aguarde a próxima publicação do RMS.');
}
function effective(day,row){
  if(!row)return day;
  const {frozen,edits,finalEdits={}}=row.estado;
  const tariffs=structuredClone(frozen||day.tariffs);
  function applyPrice(group,room,cents,sourceWeb){
    const t=tariffs[group],pct=discount(t);
    t.current[room]=cents/100;
    const discounted=Math.round((sourceWeb??cents)*(100-pct)/100);
    const regime={'Café':'CAFÉ DA MANHÃ',MAP:'MEIA PENSÃO',PC:'PENSÃO COMPLETA'}[group.split(' ')[1]];
    t.proposed[room]=sourceWeb!=null && discounted>0 ?
      plazaPrices(discounted/100,0,regime)[group.split(' ')[0].toLowerCase()] : discounted/100;
    if(group.startsWith('WEB ') && t.adults?.[room])t.adults[room][2]=cents;
    const labels=typeof t.levelLabel==='object'?t.levelLabel:Object.fromEntries(Object.keys(t.current).map(r=>[r,t.levelLabel]));
    labels[room]=sourceWeb==null?'Ajuste manual':'Derivada da WEB editada';
    t.levelLabel=labels;
  }
  for(const group of groups){
    for(const [room,edit] of Object.entries(edits?.[group]||{})){
      applyPrice(group,room,edit.cents);
      if(!group.startsWith('WEB '))continue;
      const meal=group.split(' ')[1],regime={'Café':'CAFÉ DA MANHÃ',MAP:'MEIA PENSÃO',PC:'PENSÃO COMPLETA'}[meal];
      const derived=plazaPrices(edit.cents/100,0,regime);
      for(const channel of ['SITE','NET']){
        const target=channel+' '+meal;
        if(tariffs[target]?.current?.[room]>0 && !edits?.[target]?.[room])
          applyPrice(target,room,Math.round(derived[channel.toLowerCase()]*100),edit.cents);
      }
    }
  }
  for(const group of groups){
    for(const [room,edit] of Object.entries(finalEdits[group]||{})){
      if(tariffs[group]?.current?.[room]>0)tariffs[group].proposed[room]=edit.cents/100;
    }
  }
  return {...day,tariffs,management:{revision:row.revisao,locked:!!frozen,edits,finalEdits}};
}
async function readRows(db,hotelId,from,to){
  const rows=new Map();
  for(let offset=0;;offset+=500){
    const {data,error}=await db.from('rms_ajustes_noite_atuais').select('noite,revisao,estado')
      .eq('hotel_id',hotelId).gte('noite',from).lte('noite',to).order('noite').range(offset,offset+499);
    if(error)throw error;
    for(const row of data)rows.set(row.noite,row);
    if(data.length<500)return rows;
  }
}
async function rowsFor(db,id,days){
  return days.length?readRows(db,id,days[0].date,days.at(-1).date):new Map();
}
function nextState(day,row,body,who,at){
  const state=structuredClone(row?.estado||{frozen:null,edits:{}});
  const seen=effective(day,row);
  if(body.action==='lock'){
    if(typeof body.locked!=='boolean')throw Error('Bloqueio inválido.');
    if(body.locked && !state.frozen)state.frozen=structuredClone(day.tariffs);
    if(!body.locked)state.frozen=null;
    return state;
  }
  const {group,room,cents}=body;
  if(!groups.includes(group)||typeof room!=='string'||!Object.hasOwn(seen.tariffs[group].current,room)||
    !(seen.tariffs[group].current[room]>0))throw Error('Tarifa indisponível.');
  const field=body.field===undefined?'current':body.field;
  if(field!=='current' && field!=='proposed')throw Error('Coluna de tarifa inválida.');
  const edits=field==='proposed'?(state.finalEdits??={}):state.edits;
  if(body.action==='auto'){
    if(edits[group])delete edits[group][room];
  }else if(body.action==='price'&&Number.isSafeInteger(cents)&&cents>0&&cents<1e10){
    (edits[group]??={})[room]={cents,who,at};
  }else throw Error('Informe um valor positivo com até duas casas decimais.');
  return state;
}
module.exports={canManage,effective,rowsFor,readRows,nextState};
