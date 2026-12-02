const { json } = require('./portal-auth');

const hotels = new Map([
  ['PLAZA', { id:'0557', rooms:{2463:'standard',2464:'luxo',2465:'suite'} }],
  ['SEGUNDO_SOL', { id:'0558', rooms:{2466:'standard'} }],
  ['CABRALIA', { id:'0559', rooms:{2467:'standard'} }],
  ['PREMIUM', { id:'0560', rooms:{2468:'standard'} }],
  ['TRANCOSO', { id:'0561', rooms:{2469:'Suite Junior',2470:'Suite Deluxe',2471:'Suite Deluxe Quadrupla',2472:'Suite Standard'} }],
  ['CASAS', { id:'0562', rooms:{} }]
]);

const normalize = name => name.normalize('NFD').replace(/\p{M}/gu,'').toUpperCase().replace(/[^A-Z0-9]/g,'');

const plazaPlans = {
  2463: { MAP:'2475', PC:'2476' },
  2464: { MAP:'2473', PC:'2474' },
  2465: { MAP:'2477', PC:'2478' }
};

function channelRooms(rows, config) {
  const rooms = [];
  for (const [base,name] of Object.entries(config.rooms)) {
    const plans = {...(config.id==='0557' ? plazaPlans[base] : {})};
    if (config.id!=='0557') {
      for (const [plan,meal] of Object.entries({MAP:'3',PC:'99'})) {
        const matches=rows.filter(r=>String(r.roomId)===base && String(r.meal)===meal);
        const id=matches.length===1 ? String(matches[0].rate_id) : '';
        if (/^[1-9][0-9]*$/.test(id) && !Object.hasOwn(config.rooms,id) &&
            rows.filter(r=>String(r.rate_id)===id).length===1) plans[plan]=id;
      }
    }
    for (const [plan,id] of Object.entries({CAFE:base,...plans})) {
      const meal={CAFE:'1',MAP:'3',PC:'99'}[plan];
      const found = rows.filter(r=>String(r.roomId)===base && String(r.meal)===meal &&
        (plan==='CAFE' ? r.rate_id===null : String(r.rate_id)===id));
      if (found.length !== 1) continue;
      const row = found[0], capacity = Number(row.maxAdt);
      if (!Number.isInteger(capacity) || capacity<1 || capacity>4) continue;
      const prices = Array.from({length:capacity},(_,i)=>{
        const price=row['pax'+(i+1)];
        return Number.isFinite(price) && price>0 ? Math.round(price*100) : null;
      });
      const key=(plan==='CAFE'?'':plan+':')+normalize(name);
      rooms.push({id,key,name,row,prices});
    }
  }
  return rooms;
}

function changeTimes(rooms){
  const times={};
  for(const room of rooms){
    const stamp=room.row.dateTimeChange;
    if(typeof stamp==='string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}$/.test(stamp)){
      const utc=stamp.replace(' ','T')+'Z';
      if(Number.isFinite(Date.parse(utc)))times[room.key]=utc;
    }
  }
  return times;
}

async function preview(client, night, res, code = 'PLAZA', action='deskhotel_previa', end=night, values, recheck=[]) {
  res.setHeader('Cache-Control', 'no-store');
  const config = hotels.get(code);
  if (!config) return json(res, 400, { error: 'Hotel desconhecido.' });
  const hotel = await client.from('hotels').select('id').eq('code', code)
    .eq('status', 'active').is('deleted_at', null).maybeSingle();
  if (hotel.error) throw hotel.error;
  if (!hotel.data) return json(res, 403, { error: 'Hotel indisponível para este acesso.' });
  if (code === 'CASAS') return json(res, 422, { error: 'SITE Café não se aplica ao Casas Sued’s Arraial. O regime é somente hospedagem (meal=0).' });
  const tracking = action==='deskhotel_lote' || action==='deskhotel_atualizar' || action==='deskhotel_historico';
  const db = tracking ? require('./rms-publicacao').service() : null;
  const hotelId = hotel.data.id;
  if(action==='deskhotel_historico'){
    const {data}=await db.from('rms_envios_deskhotel').select('noite,confirmadas')
      .eq('hotel_id',hotelId).gte('noite',night).lte('noite',end).throwOnError();
    return json(res,200,{confirmed:Object.fromEntries(data.map(r=>[r.noite,r.confirmadas]))});
  }
  const { CR_API_LOGIN: login, CR_API_PASSWORD: password, CR_PARTNER_ORIGIN: origin } = process.env;
  const suffix = code === 'PLAZA' ? '' : '_' + config.id;
  const id = process.env['CR_HOTEL_ID' + suffix], key = process.env['CR_HOTEL_KEY' + suffix];
  if (id !== config.id || !login || !password || !key || !origin)
    return json(res, 503, { error: 'Configure o acesso DeskHotel deste hotel no servidor.' });
  const url = new URL('https://rates.chatbooking.com.br/rates');
  url.search = new URLSearchParams({ hotelId: id, hotelKey: key, startDate: night, endDate: end });
  const headers = { Authorization: 'Basic ' + Buffer.from(login + ':' + password).toString('base64'), Origin: origin };
  async function readRates(){
    const response = await fetch(url, {
      headers,
      redirect: 'error', signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) throw Error();
    const data = await response.json();
    if (data.hotelId !== id || !data.rates || typeof data.rates !== 'object') throw Error();
    return data.rates;
  }
  const invalid=values=>!values || typeof values!=='object' || Array.isArray(values) || !Object.keys(values).length ||
        Object.entries(values).some(([name,cents])=>!Object.values(config.rooms).some(room=>
          ['','MAP:','PC:'].some(prefix=>prefix+normalize(room)===name)) ||
          !Number.isSafeInteger(cents) || cents<=0 || cents>=1e10);
  let attempt, baseline, candidates;
  const verified={};
  async function finish(){
    const {data}=await db.from('rms_envios_deskhotel')
      .update({confirmadas:{...baseline,...verified},tentativa:null,ocupada_ate:null})
      .eq('hotel_id',hotelId).eq('noite',night).eq('tentativa',attempt).select('noite').throwOnError();
    if(data.length!==1)throw Error('Tentativa expirada.');
    attempt=null;
  }
  try {
    if(action==='deskhotel_lote'){
      if(Object.values(values).some(invalid))return json(res,400,{error:'Selecione tarifas válidas.'});
      const result=await require('./rms-deskhotel-lote').enviar({
        db,hotelId,days:values,
        async readRooms(){
          const rates=await readRates();
          return Object.fromEntries(Object.keys(values).map(date=>[date,channelRooms(rates[date] ?? [],config)]));
        },
        async post(batch){
          const response=await fetch('https://rates.chatbooking.com.br/rates',{method:'POST',
            headers:{...headers,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(15000),
            body:JSON.stringify(batch.map(item=>({...item,hotelId:id,hotelKey:key})))});
          if(response.status!==200)throw Error();
        }
      });
      return json(res,200,result);
    }
    if(action==='deskhotel_atualizar'){
      if(invalid(values))
        return json(res,400,{error:'Selecione tarifas válidas.'});
      if(!Array.isArray(recheck) || recheck.some(key=>typeof key!=='string' || !Object.hasOwn(values,key)))
        return json(res,400,{error:'Categorias para conferência inválidas.'});
      const token=require('node:crypto').randomUUID();
      const {data}=await db.rpc('rms_reservar_envio_deskhotel',{
        p_hotel:hotelId,p_noite:night,p_valores:values,p_tentativa:token,p_reconferir:recheck
      }).throwOnError();
      if(data.ocupada)return json(res,409,{error:'Já existe um envio para esta noite. Tente novamente após a conclusão.'});
      candidates=data.pendentes;
      if(!Object.keys(candidates).length)return json(res,200,{queued:0,confirmed:Object.keys(values).length,pending:0});
      attempt=token;
      baseline=data.confirmadas;
    }
    const rates=await readRates();
    const rows=rates[night] ?? [];
    if(!Array.isArray(rows))throw Error();
    let rooms=channelRooms(rows,config);
    if (action==='deskhotel_status') {
      const confirmed={}, updatedAt={};
      for (const [date,entries] of Object.entries(rates)) {
        if (date<night || date>end || !Array.isArray(entries)) continue;
        const published=channelRooms(entries,config);
        confirmed[date]=Object.fromEntries(published.map(r=>[r.key,r.prices]));
        updatedAt[date]=changeTimes(published);
      }
      return json(res,200,{confirmed,updatedAt});
    }
    if (action==='deskhotel_atualizar') {
      const batch=[];
      const targets=new Map();
      for (const [name,cents] of Object.entries(candidates)) {
        const room=rooms.find(r=>r.key===name);
        if(!room)continue;
        const target=[cents,cents,Math.round(cents*140/100),Math.round(cents*180/100)].slice(0,room.prices.length);
        if (target.every((v,i)=>v===room.prices[i])) {
          verified[name]=cents;
          continue;
        }
        const item={hotelId:id,hotelKey:key,roomId:room.id,roomName:room.row.roomName,startDate:night,endDate:night,origin:'portal-sueds'};
        for (const field of ['minimumStay','rulesCheckin','rulesCheckout','refundable','pet','chd1','chd2'])
          item[field]=room.row[field];
        for (let i=0;i<12;i++) item['pax'+(i+1)]=i<target.length ? target[i]/100 : room.row['pax'+(i+1)];
        if(Object.values(item).includes(undefined))continue;
        targets.set(name,target);
        batch.push(item);
      }
      if (batch.length) {
        const post=await fetch('https://rates.chatbooking.com.br/rates',{method:'POST',
          headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(batch),
          redirect:'error',signal:AbortSignal.timeout(15000)});
        if (!post.ok) throw Error();
        rooms=channelRooms((await readRates())[night] || [],config);
        for(const [name,target] of targets){
          const prices=rooms.find(r=>r.key===name)?.prices;
          if(prices?.length===target.length && target.every((v,i)=>v===prices[i]))verified[name]=candidates[name];
        }
      }
      await finish();
      const pending=Object.keys(candidates).length-Object.keys(verified).length;
      const prices=Object.fromEntries(rooms.map(r=>[r.key,r.prices]));
      const updatedAt=changeTimes(rooms);
      return json(res,200,{queued:batch.length,confirmed:Object.keys(values).length-pending,pending,prices,updatedAt});
    }
    const prices=Object.fromEntries(Object.values(config.rooms).map(name=>[name,null]));
    for (const room of rooms) prices[room.key.includes(':')?room.key:room.name]=room.prices;
    return json(res, 200, { prices, checkedAt: new Date().toISOString() });
  } catch {
    return json(res, 502, { error: 'Falha na comunicação com o DeskHotel. As tarifas sem confirmação ficam pendentes para o próximo envio.' });
  }
}

module.exports = { preview };
