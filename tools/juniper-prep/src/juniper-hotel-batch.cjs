'use strict';
const HOTELS=['SUEDS CABRALIA','SUEDS PLAZA','SUEDS PREMIUM','SUEDS SEGUNDO SOL'];
const STATES=['OK','Cancelada'];
const slug={'SUEDS CABRALIA':'cabralia','SUEDS PLAZA':'plaza','SUEDS PREMIUM':'premium','SUEDS SEGUNDO SOL':'segundo-sol'};
const names={'OK':'ok','Cancelada':'cancelada'};
const key = s => String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toUpperCase();
const day=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s+'T12:00:00Z'))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;
const advance=s=>new Date(Date.parse(s+'T12:00:00Z')+86400000).toISOString().slice(0,10);
function requireOk(ok,rule){if(!ok)throw Object.assign(new Error('INVALID_JUNIPER_HOTEL_BATCH'),{status:422,rule});}
function element(raw){const k=key(raw);return k==='CANCELLED'||k==='CANCELED'||k==='CANCELADA'?'Cancelada':k==='OK'?'OK':null;}
function nameFor(h,s,p){return 'juniper-'+slug[h]+'-'+names[s]+'-'+p.from+'-'+p.to+'.xls';}
// parse(entry) must be the existing vetted XLS normalizer; empty entries use an
// independently validated official empty-result artifact instead.
function prepare(entries,range,parse,{now=Date.now()}={}){
 requireOk(Array.isArray(entries)&&entries.length<=300&&entries.length>0,'MANIFEST_ENTRIES');
 requireOk(day(range?.from)&&day(range?.to)&&range.from<=range.to,'MANIFEST_PERIOD');
 const hotels=new Set(HOTELS), groups=new Map(), fileNames=new Set();
 for(const e of entries){
  const h=key(e.hotel),s=e.lineFilter,p=e.period,q=e.queryPeriod;
  requireOk(hotels.has(h)&&STATES.includes(s)&&day(p?.from)&&day(p?.to)&&p.from<=p.to&&range.from<=p.from&&p.to<=range.to,'HOTEL_STATE_PERIOD');
  requireOk(day(q?.from)&&day(q?.to)&&q.from<=p.from&&q.to>=p.to,'QUERY_PERIOD');
  requireOk(Number.isFinite(Date.parse(e.capturedAt))&&Date.parse(e.capturedAt)<=now+60000,'CAPTURE_INSTANT');
  const captureDay=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo'}).format(new Date(e.capturedAt));
  requireOk(captureDay>p.to,'CAPTURE_DAY');
  const k=JSON.stringify([h,s]); const list=groups.get(k)||[];
  const x=parse(e);
  if(e.file){
   requireOk(e.file===nameFor(h,s,p)&&!fileNames.has(e.file)&&/^[a-f0-9]{64}$/.test(e.sha256),'FILE_NAME');
   fileNames.add(e.file);
   requireOk(x.sha256===e.sha256,'FILE_HASH');
  } else requireOk(x.verifiedEmpty===true&&e.sourceRows===0&&e.inputRows===0,'EMPTY_EVIDENCE');
  requireOk(Number.isSafeInteger(x.inputRows)&&x.inputRows>=0&&x.inputRows<9000&&x.inputRows===e.inputRows,'RAW_ROWS');
  requireOk(Array.isArray(x.records)&&x.records.length===e.sourceRows&&x.records.length<=x.inputRows,'ELIGIBLE_ROWS');
  requireOk(x.records.every(r=>key(r.hotel)===h&&element(r.lineState)===s&&day(r.sold)&&r.sold>=p.from&&r.sold<=p.to&&typeof r.code==='string'&&r.code.length>0),'ROW_SCOPE');
  list.push({entry:e,records:x.records}); groups.set(k,list);
 }
 for(const h of HOTELS)for(const s of STATES){
  const list=groups.get(JSON.stringify([h,s]));requireOk(list?.length,'PAIR_MISSING');
  list.sort((a,b)=>a.entry.period.from.localeCompare(b.entry.period.from));
  let next=range.from;
  for(const o of list){requireOk(o.entry.period.from===next,'WINDOW_CONTINUITY');next=advance(o.entry.period.to);}
  requireOk(next===advance(range.to),'PAIR_END');
 }
 let sourceRows=0; const counts={};
 for(const h of HOTELS){
  const distinct=new Set(), states={};let rows=0;
  for(const s of STATES){
   const rs=groups.get(JSON.stringify([h,s])).flatMap(x=>x.records); states[s]={rows:rs.length,reservations:new Set(rs.map(r=>r.code)).size};
   rows+=rs.length; for(const r of rs)distinct.add(r.code);
  }
  counts[h]={rows,reservations:distinct.size,states};sourceRows+=rows;
 }
 return {sourceRows,reservations:Object.values(counts).reduce((n,h)=>n+h.reservations,0),hotels:counts,files:fileNames.size};
}
module.exports={prepare,nameFor};
