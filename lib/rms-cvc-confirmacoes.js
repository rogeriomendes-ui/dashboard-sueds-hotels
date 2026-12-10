'use strict';
const C=require('../public/rms-cvc-status');
const table='rms_conferencias_cvc';
const columns='envio_id,hotel_id,noite,quarto,tarifario,adultos,criancas,publicacao,confirmado_em';
async function confirm(body,profile,res){
 const {json}=require('./portal-auth');let r;
 try{r=C.validateReceipt(body.receipt);if(Date.parse(r.savedAt)>Date.now()+300000)throw Error();}
 catch{return json(res,400,{error:'Confirmação CVC inválida.'});}
 const db=require('./rms-publicacao').service();
 const {data:hotel}=await db.from('hotels').select('code').eq('id',r.hotelId).eq('status','active').is('deleted_at',null).maybeSingle().throwOnError();
 if(!hotel||!require('./rms-ajustes-noite').canManage(profile,hotel.code))return json(res,403,{error:'Confirmação restrita ao gestor do hotel.'});
 const rows=r.dates.map(date=>({envio_id:r.id,hotel_id:r.hotelId,noite:date,quarto:r.room,tarifario:r.rate,adultos:r.adults,criancas:r.children,publicacao:r.publication,confirmado_em:r.savedAt}));
 // Append-only, idempotent by receipt/date; old receipts never overwrite later saves.
 await db.from(table).upsert(rows,{onConflict:'envio_id,noite',ignoreDuplicates:true}).throwOnError();
 return json(res,200,{ok:true,id:r.id});
}
async function attach(db,hotelId,days){
 if(!days.length)return;
 const sorted=days.map(d=>d.date).sort(),lookup=new Map(days.map(d=>[d.date,d]));
 for(let offset=0;;offset+=500){
  const {data}=await db.from(table).select(columns).eq('hotel_id',hotelId).gte('noite',sorted[0]).lte('noite',sorted.at(-1))
   .order('noite').order('envio_id').range(offset,offset+499).throwOnError();
  for(const row of data){
   const day=lookup.get(row.noite);if(!day)continue;
   C.applyReceipt([day],hotelId,{id:row.envio_id,hotelId,dates:[row.noite],room:row.quarto,rate:row.tarifario,adults:row.adultos,children:row.criancas,publication:row.publicacao,savedAt:new Date(row.confirmado_em).toISOString(),priceBasis:C.priceBasis});
  }
  if(data.length<500)return;
 }
}
module.exports={confirm,attach};
