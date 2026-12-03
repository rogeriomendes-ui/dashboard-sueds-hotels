const {bucket,folder,downloadSnapshot,historyRows}=require('./rms-publicacao');
const {gzipSync}=require('node:zlib');
const zone={timeZone:'America/Sao_Paulo'};
const dayOf=date=>date.toLocaleDateString('en-CA',zone);
const money=value=>value.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const csv=value=>'"'+String(value).replace(/"/g,'""')+'"';
const runs='rms-resumos-diarios';

async function publications(store,day,cutoff){
  const result=[];
  for(let offset=0;;offset+=100){
    const {data,error}=await store.list(folder,{limit:100,offset,sortBy:{column:'created_at',order:'desc'}});
    if(error)throw error;
    for(const file of data){
      if(!/^\d{4}-.*\.json\.gz$/.test(file.name))continue;
      if(Date.parse(file.created_at)>Date.parse(cutoff))continue;
      const date=dayOf(new Date(file.created_at));
      if(date>day)continue;
      result.push(file);
      if(date<day)return result.reverse();
    }
    if(data.length<100)return result.reverse();
  }
}

async function build(store,day,hotels,cutoff){
  const files=await publications(store,day,cutoff);
  const groups=new Map();
  let previous={},count=0,published=0,missingBase=false;
  for(const file of files){
    const current=await downloadSnapshot(store,file.name);
    const stamp=new Date(file.created_at);
    if(dayOf(stamp)===day){
      published++;
      for(const [id,hotel] of Object.entries(current)){
        if(!previous[id]){missingBase=true;continue;}
        const property=hotels.get(id);
        const rows=historyRows(previous[id].days,hotel.days,property?.code);
        if(!rows.length)continue;
        if(!groups.has(id))groups.set(id,[]);
        for(const row of rows){
          const delta=row.value-row.old;
          groups.get(id).push([property?.name||id,stamp.toLocaleTimeString('pt-BR',zone),row.date,
            row.group,row.room,money(row.old),money(row.value),money(delta),money(100*delta/row.old),row.reason].map(csv).join(';'));
          count++;
        }
      }
    }
    previous=current;
  }
  const date=day.split('-').reverse().join('/');
  const lines=['Resumo de '+date,count+' alterações de tarifa em '+published+' publicações.'];
  const detail=['Hotel;Horário de Brasília;Noite;Grupo;Quarto;Anterior (R$);Nova (R$);Variação (R$);Variação (%);Motivo'];
  for(const [id,rows] of groups){
    lines.push((hotels.get(id)?.name||id)+' — '+rows.length+' alterações');
    for(const row of rows)detail.push(row);
  }
  if(missingBase)lines.push('Há hotel sem publicação anterior para comparação.');
  const message={subject:'RMS Sueds — flutuações de '+date,text:lines.join('\n')};
  if(count)message.attachments=[{filename:'flutuacoes-'+day+'.csv.gz',
    content:gzipSync('\uFEFF'+detail.join('\r\n')).toString('base64')}];
  return message;
}

async function run(db,state){
  const {RESEND_API_KEY:key,RMS_EMAIL_FROM:from,RMS_EMAIL_TO:addresses}=process.env;
  if(!key)return 'desativado';
  const to=(addresses||'').split(',').map(s=>s.trim()).filter(Boolean);
  if(!from||!to.length)throw Error('Configuração incompleta do e-mail RMS');
  const day=state.day;
  const store=bucket(db),name=day+'.json';
  const {data,error}=await store.list(runs,{search:name});
  if(error)throw error;
  if(data.some(file=>file.name===name))return 'já enviado';
  const hotels=await db.from('hotels').select('id,name,code').throwOnError();
  const message=await build(store,day,new Map(hotels.data.map(h=>[h.id,h])),state.finishedAt);
  message.text+="\n\nResultado do agendamento no CR";
  for(const [hotel,result] of Object.entries(state.hotels).sort()){
    message.text+="\n"+hotel+" — "+result.status+" · "+result.queued+" encaminhados";
  }
  const response=await fetch('https://api.resend.com/emails',{method:'POST',signal:AbortSignal.timeout(20000),
    headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'rms-flutuacoes/'+day},
    body:JSON.stringify({from,to,reply_to:process.env.RMS_EMAIL_REPLY_TO,...message})});
  if(!response.ok)throw Error('Falha no envio RMS (HTTP '+response.status+')');
  const receipt=await response.json();
  if(!receipt.id)throw Error('Recibo de envio RMS ausente');
  const saved=await store.upload(runs+'/'+name,JSON.stringify({id:receipt.id}),{contentType:'application/json',upsert:false});
  if(saved.error&&Number(saved.error.statusCode)!==409)throw saved.error;
  return 'enviado';
}
module.exports={run,build};
