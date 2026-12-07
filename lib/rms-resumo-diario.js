const {bucket,folder,downloadSnapshot,historyRows,attachConfirmations}=require('./rms-publicacao');
const zone={timeZone:'America/Sao_Paulo'};
const captureFile=stamp=>stamp.replace(/:/g,'-')+'.v2.json.gz';
const money=value=>value.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const escapeHtml=value=>String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const columns=['Noite','Grupo','Quarto','Tx. Ocupação','Tarifa anterior','Última Flutuação','Tarifa após flutuação','Oferta aplicada','Tarifa após oferta','Status canal','Data e hora de Brasília'];
const runs='rms-resumos-diarios';

async function previousCaptures(store,capturedAt,hotels){
  const starts=new Map(),folder='rms-deskhotel-diario/runs';
  const wanted=new Set([...hotels.values()].map(h=>h.code));
  for(let offset=0;wanted.size;offset+=100){
    const {data,error}=await store.list(folder,{limit:100,offset,sortBy:{column:'name',order:'desc'}});
    if(error)throw error;
    for(const file of data){
      if(!/^\d{4}-\d\d-\d\d(?:T(?:\d{4}|\d{9}))?\.json$/.test(file.name)||file.name.slice(0,10)>capturedAt.slice(0,10))continue;
      const record=await store.download(folder+'/'+file.name);
      if(record.error)throw record.error;
      const run=JSON.parse(await record.data.text());
      // Off-schedule sends do not close the scheduled email reporting interval.
      if(run.scheduled===false)continue;
      if(!run.finishedAt||!run.capturedAt||run.capturedAt>=capturedAt)continue;
      for(const code of wanted){
        if(['concluido','sem_integracao'].includes(run.hotels?.[code]?.status)){
          starts.set(code,captureFile(run.capturedAt));
          wanted.delete(code);
        }
      }
      if(!wanted.size)break;
    }
    if(data.length<100)break;
  }
  return starts;
}

async function channelRecords(db,id,rows){
  const days=new Map(rows.map(row=>[row.date,{date:row.date}]));
  const dates=[...days.keys()].sort();
  if(rows.some(row=>!row.group.startsWith('SITE ')))await attachConfirmations(db,id,[...days.values()]);
  if(rows.some(row=>row.group.startsWith('SITE '))){
    for(let offset=0;;offset+=500){
      const {data}=await db.from('rms_envios_deskhotel').select('noite,confirmadas,aceitas').eq('hotel_id',id)
        .gte('noite',dates[0]).lte('noite',dates.at(-1)).order('noite').range(offset,offset+499).throwOnError();
      for(const entry of data)if(days.has(entry.noite))days.get(entry.noite).desk=entry;
      if(data.length<500)break;
    }
  }
  return days;
}
function channelStatus(day,row){
  const [channel,meal]=row.group.split(' ');
  if(channel==='SITE'){
    const key=(meal==='Café'?'':meal+':')+row.room.normalize('NFD').replace(/\p{M}/gu,'').toUpperCase().replace(/[^A-Z0-9]/g,'');
    const confirmed=day.desk?.confirmadas?.[key],accepted=day.desk?.aceitas?.[key];
    const cents=Math.round(row.afterOffer*100);
    if(cents>0 && accepted===cents)return 'DeskHotel · Aceito';
    if(cents>0 && confirmed===cents && accepted==null)return 'DeskHotel · Confirmado';
    return confirmed!=null||accepted!=null?'DeskHotel · Valor divergente':'DeskHotel · Sem confirmação';
  }
  const record=day.omnibeesConfirmations?.['WEB '+meal]?.[row.room];
  const status=record && row.web>0?(require('../public/rms-simples').channelPending(record,Math.round(row.web*100),row.adults)?'Pendente':'OK'):'Sem confirmação';
  return 'Omnibees · '+status+(channel==='NET'?' (WEB de referência) | CVC e Juniper · Sem confirmação':'');
}

async function fillChannelStatus(db,id,rows){
  if(!rows.length)return;
  const records=await channelRecords(db,id,rows);
  for(const row of rows)row.channelStatus=channelStatus(records.get(row.date),row);
}

async function build(store,day,hotels,capturedAt,db){
  const starts=await previousCaptures(store,capturedAt,hotels);
  const cutoff=captureFile(capturedAt);
  const earliest=[...starts.values()].sort()[0];
  const files=[];
  for(let offset=0;;offset+=100){
    const {data,error}=await store.list(folder,{limit:100,offset,sortBy:{column:'name',order:'desc'}});
    if(error)throw error;
    for(const file of data){
      if(file.name<=cutoff && /^\d{4}-.*\.json\.gz$/.test(file.name))files.push(file);
      if(earliest && file.name<=earliest)break;
    }
    if(data.length<100 || (earliest && data.at(-1).name<=earliest))break;
  }
  files.reverse();
  if(files.at(-1)?.name!==cutoff)throw Error('Publicação do agendamento ausente');
  const groups=new Map();
  let previous={},count=0,missingBase=false;
  for(const file of files){
    const current=await downloadSnapshot(store,file.name);
    const stamp=new Date(file.created_at);
    if(Object.keys(previous).length){
      for(const [id,hotel] of Object.entries(current)){
        const start=starts.get(hotels.get(id)?.code);
        if(start && file.name<=start)continue;
        if(!previous[id]){missingBase=true;continue;}
        const property=hotels.get(id);
        const rows=historyRows(previous[id].days,hotel.days,property?.code,true);
        if(!rows.length)continue;
        if(!groups.has(id))groups.set(id,[]);
        for(const row of rows){
          groups.get(id).push({row,cells:[row.date.split('-').reverse().join('/'),row.group,row.room,
            Number.isFinite(row.occupancy)?money(row.occupancy)+'%':'—',money(row.old),
            row.panelLevel??'—',money(row.value),row.offer??'—',
            Number.isFinite(row.afterOffer)?money(row.afterOffer):'—',stamp.toLocaleString('pt-BR',zone)]});
          count++;
        }
      }
    }
    previous=current;
  }
  const date=day.split('-').reverse().join('/');
  const lines=['Resumo de '+date,count+' alterações de tarifa desde o agendamento anterior.'];
  lines.push('Status dos canais consultado na geração do resumo e comparado ao valor de cada linha.');
  if(!starts.size)lines.push('Primeiro agendamento disponível. Comparação a partir da primeira publicação disponível.');
  if(missingBase)lines.push('Há hotel sem publicação anterior para comparação.');
  const html=lines.map(line=>'<p>'+escapeHtml(line)+'</p>');
  for(const [id,rows] of groups){
    await fillChannelStatus(db,id,rows.map(entry=>entry.row));
    const title=(hotels.get(id)?.name||id)+' — '+rows.length+' alterações';
    lines.push('',title,columns.join(' | '));
    html.push('<h3>'+escapeHtml(title)+'</h3><table cellspacing="0" cellpadding="4" border="1"><thead><tr>'+
      columns.map(label=>'<th>'+label+'</th>').join('')+'</tr></thead><tbody>');
    for(const entry of rows){
      const row=entry.cells;
      row.splice(-1,0,entry.row.channelStatus);
      lines.push(row.join(' | '));
      html.push('<tr>'+row.map(value=>'<td>'+escapeHtml(value)+'</td>').join('')+'</tr>');
    }
    html.push('</tbody></table>');
  }
  return {count,subject:'RMS Sueds — flutuações de '+date+' · '+new Date(capturedAt).toLocaleTimeString('pt-BR',zone),text:lines.join('\n'),html:html.join('')};
}

async function run(db,state){
  const {RESEND_API_KEY:key,RMS_EMAIL_FROM:from,RMS_EMAIL_TO:addresses}=process.env;
  if(!key)return 'desativado';
  const to=(addresses||'').split(',').map(s=>s.trim()).filter(Boolean);
  if(!from||!to.length)throw Error('Configuração incompleta do e-mail RMS');
  const day=state.day;
  const store=bucket(db),name=(state.runKey||day)+'.json';
  const {data,error}=await store.list(runs,{search:name});
  if(error)throw error;
  if(data.some(file=>file.name===name))return 'já enviado';
  const hotels=await db.from('hotels').select('id,name,code').throwOnError();
  const message=await build(store,day,new Map(hotels.data.map(h=>[h.id,h])),state.capturedAt,db);
  if(!message.count)return 'sem alterações';
  delete message.count;
  const summary=['Sincronização de tarifas com o CR',
    'Cada item corresponde a uma tarifa SITE após oferta, para uma noite, categoria e regime. A tabela cobre as mudanças desde o agendamento anterior até a captura deste horário.'];
  for(const [hotel,result] of Object.entries(state.hotels).sort()){
    summary.push(hotel+' — '+result.status.replace(/_/g,' ')+' · itens enviados ao CR: '+result.queued);
  }
  message.text+='\n\n'+summary.join('\n');
  message.html+=summary.map(line=>'<p>'+escapeHtml(line)+'</p>').join('');
  const response=await fetch('https://api.resend.com/emails',{method:'POST',signal:AbortSignal.timeout(20000),
    headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'rms-flutuacoes/'+(state.runKey||day)},
    body:JSON.stringify({from,to,reply_to:process.env.RMS_EMAIL_REPLY_TO,...message})});
  if(!response.ok)throw Error('Falha no envio RMS (HTTP '+response.status+')');
  const receipt=await response.json();
  if(!receipt.id)throw Error('Recibo de envio RMS ausente');
  const saved=await store.upload(runs+'/'+name,JSON.stringify({id:receipt.id}),{contentType:'application/json',upsert:false});
  if(saved.error&&Number(saved.error.statusCode)!==409)throw saved.error;
  return 'enviado';
}
module.exports={run,build,fillChannelStatus};
