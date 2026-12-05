const {bucket,folder,downloadSnapshot,historyRows}=require('./rms-publicacao');
const zone={timeZone:'America/Sao_Paulo'};
const captureFile=stamp=>stamp.replace(/:/g,'-')+'.v2.json.gz';
const money=value=>value.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const escapeHtml=value=>String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const columns=['Noite','Grupo','Quarto','Tx. Ocupação','Tarifa anterior','Última Flutuação','Tarifa após flutuação','Oferta aplicada','Tarifa após oferta','Status canal','Data e hora de Brasília'];
const runs='rms-resumos-diarios';

async function previousCaptures(store,day,hotels){
  const starts=new Map(),folder='rms-deskhotel-diario/runs';
  const wanted=new Set([...hotels.values()].map(h=>h.code).filter(code=>code!=='CASAS'));
  for(let offset=0;wanted.size;offset+=100){
    const {data,error}=await store.list(folder,{limit:100,offset,sortBy:{column:'name',order:'desc'}});
    if(error)throw error;
    for(const file of data){
      if(!/^\d{4}-\d\d-\d\d\.json$/.test(file.name)||file.name>=day+'.json')continue;
      const record=await store.download(folder+'/'+file.name);
      if(record.error)throw record.error;
      const run=JSON.parse(await record.data.text());
      if(!run.finishedAt||!run.capturedAt)continue;
      for(const code of wanted){
        if(run.hotels?.[code]?.status==='concluido'){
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

async function build(store,day,hotels,capturedAt){
  const starts=await previousCaptures(store,day,hotels);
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
        const rows=historyRows(previous[id].days,hotel.days,property?.code);
        if(!rows.length)continue;
        if(!groups.has(id))groups.set(id,[]);
        for(const row of rows){
          groups.get(id).push([row.date.split('-').reverse().join('/'),row.group,row.room,
            Number.isFinite(row.occupancy)?money(row.occupancy)+'%':'—',money(row.old),
            row.panelLevel??'—',money(row.value),row.offer??'—',
            Number.isFinite(row.afterOffer)?money(row.afterOffer):'—','Sem registro por item',stamp.toLocaleString('pt-BR',zone)]);
          count++;
        }
      }
    }
    previous=current;
  }
  const date=day.split('-').reverse().join('/');
  const lines=['Resumo de '+date,count+' alterações de tarifa desde o agendamento anterior.'];
  if(!starts.size)lines.push('Primeiro agendamento disponível. Comparação a partir da primeira publicação disponível.');
  if(missingBase)lines.push('Há hotel sem publicação anterior para comparação.');
  const html=lines.map(line=>'<p>'+escapeHtml(line)+'</p>');
  for(const [id,rows] of groups){
    const title=(hotels.get(id)?.name||id)+' — '+rows.length+' alterações';
    lines.push('',title,columns.join(' | '));
    html.push('<h3>'+escapeHtml(title)+'</h3><table cellspacing="0" cellpadding="4" border="1"><thead><tr>'+
      columns.map(label=>'<th>'+label+'</th>').join('')+'</tr></thead><tbody>');
    for(const row of rows){
      lines.push(row.join(' | '));
      html.push('<tr>'+row.map(value=>'<td>'+escapeHtml(value)+'</td>').join('')+'</tr>');
    }
    html.push('</tbody></table>');
  }
  return {subject:'RMS Sueds — flutuações de '+date,text:lines.join('\n'),html:html.join('')};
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
  const message=await build(store,day,new Map(hotels.data.map(h=>[h.id,h])),state.capturedAt);
  const summary=['Sincronização de tarifas com o CR',
    'Cada item corresponde a uma tarifa SITE após oferta, para uma noite, categoria e regime. A sincronização diária pode incluir mudanças da véspera já ocorridas após o último envio. A tabela inclui as flutuações da véspera e termina na captura usada neste agendamento.'];
  for(const [hotel,result] of Object.entries(state.hotels).sort()){
    summary.push(hotel+' — '+result.status.replace(/_/g,' ')+' · itens enviados ao CR: '+result.queued);
  }
  message.text+='\n\n'+summary.join('\n');
  message.html+=summary.map(line=>'<p>'+escapeHtml(line)+'</p>').join('');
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
