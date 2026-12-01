const {json}=require('./portal-auth');
const {isDeepStrictEqual}=require('node:util');
const fields='id,origem,ativa,detalhes,gravado_em,gravado_por';
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);

function dateValid(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const date=new Date(value);
  return Number.isFinite(+date)&&date.toISOString().slice(0,10)===value;
}

function validOffer(d){
  const name=v=>typeof v==='string'&&v.trim().length>0&&v.length<=200;
  const periods=v=>Array.isArray(v)&&v.length>0&&v.length<=50&&v.every(p=>Array.isArray(p)&&p.length===2&&p.every(dateValid)&&p[0]<=p[1]);
  const nights=v=>v===null||(Number.isInteger(v)&&v>=1&&v<=365);
  const hour=v=>typeof v==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v);
  const hours=v=>v==null||(Array.isArray(v)&&v.length===2&&v.every(hour));
  const days=v=>v==null||(Array.isArray(v)&&v.length>0&&v.length<=7&&new Set(v).size===v.length&&v.every(n=>Number.isInteger(n)&&n>=0&&n<=6));
  return d&&name(d.nome)&&name(d.tipo)&&name(d.editavel_por)&&
    nights(d.noites)&&nights(d.noites_gratis)&&hours(d.horario_reserva)&&days(d.dias_estadia)&&
    (d.desconto===null||(Number.isFinite(d.desconto)&&d.desconto>=0&&d.desconto<=100&&Number(d.desconto.toFixed(2))===d.desconto))&&
    (d.reserva===null||periods(d.reserva))&&(d.estadia===null||periods(d.estadia))&&
    Array.isArray(d.tarifarios)&&d.tarifarios.length>0&&d.tarifarios.length<=60&&d.tarifarios.every(name);
}

function vigente(d,today){
  return (d.reserva===null||d.reserva.some(([start,end])=>start<=today&&today<=end))&&
    (d.estadia===null||d.estadia.some(([,end])=>end>=today));
}

async function handle(client,body,res){
  const {tipo,hotel_id,id,gravado_em,detalhes}=body;
  if(!uuid(hotel_id))return json(res,400,{error:'Hotel inválido.'});
  res.setHeader('Cache-Control','no-store');
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bahia'}).format(new Date());
  const query=()=>client.from('rms_ofertas');
  if(tipo==='ofertas_consultar'){
    let offers=query().select(fields).eq('hotel_id',hotel_id).eq('excluida',false);
    if(body.incluir_inativas!==true)offers=offers.eq('ativa',true);
    const {data,error}=await offers.order('id');
    if(error)throw error;
    return json(res,200,{ofertas:data.filter(row=>validOffer(row.detalhes)&&(row.ativa===false?body.incluir_inativas===true:vigente(row.detalhes,today)))});
  }
  if(tipo==='oferta_criar'){
    if(!uuid(body.chave)||!validOffer(detalhes))return json(res,400,{error:'Confira os campos e os períodos da oferta.'});
    const targets=body.hotel_ids===undefined?[hotel_id]:body.hotel_ids;
    if(!Array.isArray(targets)||!targets.length||!targets.every(uuid))
      return json(res,400,{error:'Selecione pelo menos um hotel válido.'});
    const hotelIds=[...new Set(targets.map(id=>id.toLowerCase()))];
    const available=await client.from('hotels').select('id').in('id',hotelIds).eq('status','active').is('deleted_at',null);
    if(available.error)throw available.error;
    if(available.data.length!==hotelIds.length)return json(res,400,{error:'Um dos hotéis selecionados está indisponível.'});
    const match={origem:'portal',chave_origem:body.chave};
    const rows=hotelIds.map(hotel_id=>({...match,hotel_id,detalhes}));
    const saved=await query().insert(rows).select('id');
    let records=saved.data;
    if(saved.error?.code==='23505'){
      const previous=await query().select('id,hotel_id,detalhes').match(match);
      if(previous.error)throw previous.error;
      if(previous.data.length!==hotelIds.length||!previous.data.every(row=>
        hotelIds.includes(row.hotel_id)&&isDeepStrictEqual(row.detalhes,detalhes)))
        return json(res,409,{error:'Já existe um cadastro com esta chave. Reabra o formulário para criar outra oferta.'});
      records=previous.data;
    }else if(saved.error)throw saved.error;
    return json(res,saved.error?200:201,records.length===1?{id:records[0].id}:{ids:records.map(row=>row.id)});
  }
  const remove=tipo==='oferta_excluir';
  const toggle=tipo==='oferta_inativar'||tipo==='oferta_reativar';
  if(!uuid(id)||typeof gravado_em!=='string'||!Number.isFinite(Date.parse(gravado_em))||(!remove&&!toggle&&!validOffer(detalhes))){
    return json(res,400,{error:'Confira os campos e os períodos da oferta.'});
  }
  const {data,error}=await query().update(remove?{excluida:true}:toggle?{ativa:tipo==='oferta_reativar'}:{detalhes})
    .eq('hotel_id',hotel_id).eq('id',id).eq('excluida',false).eq('gravado_em',gravado_em)
    .select('id').maybeSingle();
  if(error)throw error;
  return data?json(res,200,{id:data.id}):json(res,409,{error:'A oferta foi alterada. Reabra o card e tente novamente.'});
}

module.exports={handle,validOffer,vigente};
