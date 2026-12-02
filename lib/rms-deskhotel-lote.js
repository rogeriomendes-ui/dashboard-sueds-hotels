const {randomUUID}=require('node:crypto');

function cadastro(room){
  if(!room)return null;
  const {row,id,prices}=room;
  const minimum=row.minimumStay==null || String(row.minimumStay).trim()==='' ? 1 : Number(row.minimumStay);
  if(!Number.isInteger(minimum) || minimum<1)return null;
  const fields={roomId:id,roomName:row.roomName,minimumStay:minimum};
  for(const key of ['rulesCheckin','rulesCheckout','refundable','pet','chd1','chd2'])fields[key]=row[key];
  for(let i=prices.length+1;i<=12;i++)fields['pax'+i]=row['pax'+i];
  if(Object.values(fields).includes(undefined))return null;
  return {fields,capacity:prices.length};
}

async function enviar({db,hotelId,days,readRooms,post}){
  const token=randomUUID();
  async function rpc(items,finish){
    const {data}=await db.rpc('rms_lote_deskhotel',{
      p_hotel:hotelId,p_token:token,p_dias:items,p_finalizar:finish
    }).throwOnError();
    return data;
  }
  const reservation=await rpc(days,false);
  const total=Object.values(days).reduce((n,values)=>n+Object.keys(values).length,0);
  const batch=[], finish={};
  let unchanged=total,pending=0,observed=0,remote;
  const now=Date.now();
  for(const [date,entry] of Object.entries(reservation)){
    if(entry.ocupada){
      const count=Object.keys(days[date]).length;
      pending+=count;unchanged-=count;
      continue;
    }
    const state={aceitas:{},confirmadas:{},cadastros:{}};
    finish[date]=state;
    for(const [key,cents] of Object.entries(entry.valores)){
      unchanged--;
      let cached=entry.cadastros[key], room;
      if(!cached || now-cached.time>=86400000){
        remote ??= await readRooms();
        room=remote[date]?.find(r=>r.key===key);
        cached={time:now,model:cadastro(room)};
      }
      state.cadastros[key]=cached;
      if(!cached.model){pending++;continue;}
      const {fields,capacity}=cached.model;
      const target=[cents,cents,Math.round(cents*140/100),Math.round(cents*180/100)].slice(0,capacity);
      if(room && target.every((v,i)=>v===room.prices[i])){
        state.confirmadas[key]=cents;observed++;continue;
      }
      const item={...fields,startDate:date,endDate:date,origin:'portal-sueds'};
      target.forEach((value,i)=>item['pax'+(i+1)]=value/100);
      batch.push(item);
      state.aceitas[key]=cents;
    }
  }
  // Nenhum aceite ou cadastro é persistido quando a resposta do POST é incerta.
  if(batch.length)await post(batch);
  if(Object.keys(finish).length)await rpc(finish,true);
  return {queued:batch.length,unchanged,observed,pending};
}

module.exports={enviar};
