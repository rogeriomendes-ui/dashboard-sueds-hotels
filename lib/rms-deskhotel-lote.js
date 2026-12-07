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
  // O aceite anterior não garante que todos os preços por adulto continuam no canal.
  const remote=await readRooms();
  const batch=[], finish={}, targets=[];
  let unchanged=0,pending=0;
  for(const [date,values] of Object.entries(days)){
    const candidates={}, matched={};
    const items=[];
    for(const [key,cents] of Object.entries(values)){
      const room=remote[date]?.find(r=>r.key===key);
      if(!room){pending++;continue;}
      const target=[cents,cents,Math.round(cents*140/100),Math.round(cents*180/100)].slice(0,room.prices.length);
      if(target.every((price,i)=>room.prices[i]===price)){
        matched[key]=cents;
        unchanged++;
        continue;
      }
      const model=cadastro(room);
      if(!model){pending++;continue;}
      const item={...model.fields,startDate:date,endDate:date,origin:'portal-sueds'};
      target.forEach((price,i)=>item['pax'+(i+1)]=price/100);
      candidates[key]=cents;
      items.push({key,cents,date,target,item});
    }
    if(!items.length)continue;
    const {data}=await db.rpc('rms_reservar_envio_deskhotel',{
      p_hotel:hotelId,p_noite:date,p_tentativa:token,p_valores:candidates,p_reconferir:Object.keys(candidates)
    }).throwOnError();
    if(data.ocupada){pending+=items.length;continue;}
    const state={aceitas:{},confirmadas:matched,cadastros:{}};
    finish[date]=state;
    for(const entry of items){
      batch.push(entry.item);
      targets.push(entry);
      state.aceitas[entry.key]=entry.cents;
    }
  }
  if(batch.length){
    await post(batch);
    // O CR pode aceitar antes de aplicar. Uma nova captura volta a consultar os valores reais.
    const after=await readRooms();
    for(const {date,key,cents,target} of targets){
      const prices=after[date]?.find(r=>r.key===key)?.prices;
      if(prices?.length===target.length && target.every((price,i)=>price===prices[i])){
        finish[date].confirmadas[key]=cents;
      }else pending++;
    }
    await db.rpc('rms_lote_deskhotel',{
      p_hotel:hotelId,p_token:token,p_dias:finish,p_finalizar:true
    }).throwOnError();
  }
  return {queued:batch.length,unchanged,observed:0,pending};
}

module.exports={enviar};
