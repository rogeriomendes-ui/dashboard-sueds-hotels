const {json}=require('./portal-auth');
const prefix='rms-deskhotel-diario';
const supported=['PLAZA','SEGUNDO_SOL','CABRALIA','PREMIUM','TRANCOSO'];
const localDay=value=>new Date(value).toLocaleDateString('en-CA',{timeZone:'America/Sao_Paulo'});
const normalize=value=>value.normalize('NFD').replace(/\p{M}/gu,'').toUpperCase().replace(/[^A-Z0-9]/g,'');
function store(db){return db.storage.from('sueds-captures-shadow');}
async function read(storage,path){
  const {data,error}=await storage.download(prefix+'/'+path);
  if(error){
    if(String(error.statusCode)==='404'||error.code==='NoSuchKey'||error.message==='Object not found')return null;
    throw error;
  }
  return JSON.parse(await data.text());
}
async function write(storage,path,value,upsert=true){
  const {error}=await storage.upload(prefix+'/'+path,JSON.stringify(value),{contentType:'application/json',upsert});
  if(error)throw error;
}
async function handle(body,profile,res){
  if(!profile.roles.includes('admin_geral'))return json(res,403,{error:'Rotina geral restrita ao administrador geral.'});
  const storage=store(require('./rms-publicacao').service());
  if(Object.hasOwn(body,'enabled')){
    if(typeof body.enabled!=='boolean')return json(res,400,{error:'Configuração inválida.'});
    const tomorrow=new Date();tomorrow.setUTCDate(tomorrow.getUTCDate()+1);
    await write(storage,'config.json',{enabled:body.enabled,startDay:localDay(tomorrow),updatedAt:new Date().toISOString()});
  }
  const config=await read(storage,'config.json')||{enabled:false};
  const {data,error}=await storage.list(prefix+'/runs',{limit:1,sortBy:{column:'name',order:'desc'}});
  if(error)throw error;
  const last=data[0]?await read(storage,'runs/'+data[0].name):null;
  return json(res,200,{...config,last});
}
function batches(code,days,today){
  const result=[];let values={},first='';
  for(const day of [...days].sort((a,b)=>a.date.localeCompare(b.date))){
    if(day.date<today)continue;
    const prices={};
    for(const group of ['SITE Café','SITE MAP','SITE PC']){
      for(const [room,price] of Object.entries(day.tariffs[group]?.proposed||{})){
        if(['PREMIUM','CABRALIA','SEGUNDO_SOL'].includes(code)&&room!=='standard')continue;
        if(Number.isFinite(price)&&price>0)prices[(group==='SITE Café'?'':group.slice(5)+':')+normalize(room)]=Math.round(price*100);
      }
    }
    if(!Object.keys(prices).length)continue;
    if(first && Date.parse(day.date)-Date.parse(first)>30*86400000){result.push(values);values={};first='';}
    first ||= day.date;values[day.date]=prices;
  }
  if(first)result.push(values);
  return result;
}
async function send(db,code,values){
  let result;
  const response={setHeader(){},end(body){
    if(this.statusCode!==200)throw Error('Falha no envio DeskHotel. Confira o acesso e os cadastros do hotel.');
    result=JSON.parse(body);
  }};
  const dates=Object.keys(values);
  await require('./rms-deskhotel').preview(db,dates[0],response,code,'deskhotel_lote',dates.at(-1),values);
  if(!result)throw Error('DeskHotel não retornou o resultado do lote.');
  return result;
}
async function run({db,capturedAt,slot,loadSnapshot,now=Date.now(),sendBatch=send,notify=(db,state)=>require("./rms-resumo-diario").run(db,state)}){
  const storage=store(db),day=localDay(capturedAt);
  // Replays of old captures must never publish prices for a previous day.
  if(day!==localDay(now))return;
  const config=await read(storage,'config.json');
  if(!config?.enabled||day<config.startDay)return;
  const match=/^scheduled-kpi-(\d{4})(\d{2})(\d{2})(10|16|21)-30$/.exec(slot||'');
  const scheduled=Boolean(match && day===match.slice(1,4).join('-'));
  const runKey=capturedAt.replace(/[:.Z]/g,'');
  // Older releases stored completed captures by day or scheduled slot.
  const priorKeys=[day,...['1030','1630','2130'].map(time=>day+'T'+time)];
  const previous=await Promise.all(priorKeys.map(key=>read(storage,'runs/'+key+'.json')));
  if(previous.some(record=>record?.capturedAt===capturedAt))return;
  const path='runs/'+runKey+'.json';
  const state={day,runKey,slot,scheduled,capturedAt,startedAt:new Date(now).toISOString(),status:'executando',hotels:{}};
  async function notifyCompleted(result){
    if(result?.scheduled && result.finishedAt && Object.values(result.hotels).some(h=>h.queued>0 || h.status==='concluido'))await notify(db,result);
  }
  try{await write(storage,path,state,false);}
  catch(error){
    // An immutable first insert locks the capture, including concurrent capture callbacks.
    if(String(error.statusCode)==='409'||error.code==='Duplicate'||error.message==='The resource already exists'){
      await notifyCompleted(await read(storage,path));
      return;
    }
    throw error;
  }
  try{
    const snapshot=await loadSnapshot();
    const {data:hotels}=await db.from('hotels').select('id,code').eq('status','active').is('deleted_at',null).throwOnError();
    await Promise.all(hotels.map(async hotel=>{
      const totals={queued:0,unchanged:0,observed:0,pending:0,status:'concluido'};
      state.hotels[hotel.code]=totals;
      if(!supported.includes(hotel.code)){totals.status='sem_integracao';return;}
      try{
        const days=snapshot[hotel.id]?.days;
        if(!days?.length)throw Error('Hotel sem cálculo publicado para esta captura.');
        const adjustments=require('./rms-ajustes-noite');
        const rows=await adjustments.rowsFor(db,hotel.id,days);
        const effective=days.map(d=>adjustments.effective(d,rows.get(d.date)));
        const chunks=batches(hotel.code,effective,day);
        if(!chunks.length)throw Error('Hotel sem tarifas SITE calculadas.');
        for(const values of chunks){
          if(Date.now()-now>650000)throw Error('Tempo limite. Confira os lotes restantes pelo envio manual.');
          if(!(await read(storage,'config.json'))?.enabled){totals.status='interrompido';break;}
          const result=await sendBatch(db,hotel.code,values);
          for(const key of ['queued','unchanged','observed','pending'])totals[key]+=result[key];
        }
        if(totals.pending)totals.status='pendente';
      }catch(error){totals.status='erro';totals.error=error.message;}
    }));
    state.status=Object.values(state.hotels).every(h=>h.status==='concluido')?'concluido':'com_pendencias';
  }catch{
    state.status='erro';
  }
  state.finishedAt=new Date().toISOString();
  await write(storage,path,state);
  await notifyCompleted(state);
  return state;
}
module.exports={handle,run,batches,localDay};
