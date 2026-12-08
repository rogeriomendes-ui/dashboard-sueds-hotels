const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { prepare, nameFor } = require('./juniper-hotel-batch.cjs');

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const chunkSize = 1024 * 1024;
const day = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && new Date(value+'T12:00:00Z').toISOString().slice(0,10) === value;
function check(ok) { if (!ok) throw Object.assign(Error('INVALID_REPORT_BATCH'),{status:422,code:'INVALID_REPORT_BATCH'}); }

// The legacy SQLite verifier compares window starts across both line states.
// Split only its in-memory inputs at the union of the two states' boundaries.
// The uploaded XLS, manifest, hashes and published records remain the originals.
function alignHotelWindows(captures, collector) {
  const ends = [...new Set(captures.map(c => c.period.to))].sort();
  return captures.flatMap(c => {
    const cuts = ends.filter(end => c.period.from <= end && end <= c.period.to);
    if (cuts.length === 1) return [c];
    // Check original line controls before building controls for the subwindows.
    collector.validateChunk(c);
    let from = c.period.from;
    return cuts.map(to => {
      const period = {from, to};
      const records = c.records.filter(r => from <= r.sold && r.sold <= to)
        .map((r, index) => ({...r, line:index + 1}));
      const totals = {lines:records.length, rooms:0, cents:0};
      for (const record of records) {
        totals.rooms += record.rooms;
        totals.cents += record.cents;
      }
      from = new Date(Date.parse(to) + 86400000).toISOString().slice(0,10);
      const br = day => day.split('-').reverse().join('/');
      return {hotel:c.hotel,lineFilter:c.lineFilter,capturedAt:c.capturedAt,period,
        start:br(period.from),end:br(to),sourceRows:records.length,inputRows:records.length,
        excludedRows:0,records,controls:records.length ? {[c.hotel]:totals} : {}};
    });
  });
}

async function handle({source,id,action,file,part,data,files}, store, publish, loadCollector = name => require('../channels/src/'+name+'.cjs'), diagnostic) {
  check(['juniper','cvc'].includes(source) && /^[a-f0-9]{64}$/.test(id));
  diagnostic?.('TRANSPORT_'+action.toUpperCase());
  const prefix = 'dot-'+source+'-'+id;
  async function save(key,value) {
    const read = () => store.loadOmnibeesImport(prefix,key);
    const previous = await read();
    if (!previous) {
      try { await store.saveOmnibeesImport(prefix,key,value); }
      catch (error) { if (!await read()) throw error; }
    }
    const stored = previous || await read();
    check(require('node:util').isDeepStrictEqual(stored,value));
  }
  if (action === 'manifest') {
    check(Array.isArray(files) && files.length > 1 && files.length <= 300 && files.some(f => f.name === 'manifest.json'));
    const plan = files.map(f => ({name:f.name,bytes:f.bytes,sha256:f.sha256}));
    check(plan.every(f => typeof f.name === 'string' && /^(manifest\.json|(?:cvc|juniper|empty|filters)-[a-z0-9-]+\.(?:xls|json|png))$/i.test(f.name) && f.name.length < 128 &&
      Number.isSafeInteger(f.bytes) && f.bytes > 0 && f.bytes <= 32*chunkSize && /^[a-f0-9]{64}$/.test(f.sha256)));
    check(new Set(plan.map(f => f.name.toLowerCase())).size === plan.length && plan.reduce((n,f)=>n+f.bytes,0)<=128*chunkSize);
    check(hash(JSON.stringify(plan)) === id);
    await save('manifest',{files:plan});
    return {received:true};
  }
  const manifest = await store.loadOmnibeesImport(prefix,'manifest');
  check(manifest?.files?.length);
  if (action === 'part') {
    check(Number.isInteger(file) && Number.isInteger(part) && part >= 0 && typeof data === 'string' && data.length <= 1400000);
    const entry = manifest.files[file], bytes = Buffer.from(data,'base64');
    check(entry && bytes.length > 0 && bytes.length === Math.min(chunkSize,entry.bytes-part*chunkSize) && bytes.toString('base64')===data);
    await save('file-'+file+'-'+part,{data});
    return {received:true};
  }
  check(action === 'complete');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'sueds-dot-reports-'));
  try {
    for (const [i,entry] of manifest.files.entries()) {
      const parts = [];
      for (let j=0;j<Math.ceil(entry.bytes/chunkSize);j++) {
        const stored = await store.loadOmnibeesImport(prefix,'file-'+i+'-'+j);
        check(stored?.data); parts.push(Buffer.from(stored.data,'base64'));
      }
      const bytes = Buffer.concat(parts);
      diagnostic?.('FILE_INTEGRITY',i);
      check(bytes.length === entry.bytes && hash(bytes) === entry.sha256);
      await fs.writeFile(path.join(dir,entry.name),bytes,{flag:'wx',mode:0o600});
    }
    diagnostic?.('MANIFEST_FORMAT');
    const entries = JSON.parse(await fs.readFile(path.join(dir,'manifest.json'),'utf8'));
    if (source === 'juniper' && entries?.format === 'juniper-hotel-v1') {
      return await completeJuniperHotels(entries, manifest.files, loadCollector(source), dir, prefix, id, publish, diagnostic);
    }
    if (source === 'juniper' && entries?.format === 'juniper-consolidated-v1') {
      return await completeJuniperConsolidated(entries, manifest.files, loadCollector(source), dir, prefix, id, publish, diagnostic);
    }
    if (diagnostic && source === 'juniper') throw Error('DEDICATED_BATCH_REQUIRED');
    check(Array.isArray(entries) && entries.length && entries.length<=300);
    const collector = loadCollector(source);
    const captures = [];
    const names = new Set(manifest.files.map(f => f.name));
    for (const e of entries) {
      check(day(e.period?.from) && day(e.period?.to) && Number.isFinite(Date.parse(e.capturedAt)) && Date.parse(e.capturedAt)<=Date.now()+60000);
      const range = e.period.from+'-'+e.period.to;
      if (source==='juniper') check(['OK','Cancelada'].includes(e.lineFilter) && day(e.queryPeriod?.from) && day(e.queryPeriod?.to));
      const expected = source==='cvc' ? 'cvc-'+range+'.xls' : 'juniper-'+e.lineFilter+'-'+range+'.xls';
      if (!e.file && source==='juniper') {
        const suffix=e.lineFilter+'-'+range;
        check(e.sourceRows===0 && e.emptyEvidence==='empty-'+suffix+'.png' && names.has(e.emptyEvidence) && names.has('filters-'+suffix+'.json'));
        const evidence=JSON.parse(await fs.readFile(path.join(dir,'filters-'+suffix+'.json'),'utf8'));
        check(/Sin reservas/i.test(evidence.footer) && evidence.period?.from===e.period.from && evidence.period?.to===e.period.to);
        captures.push({...e,records:[]});
      } else {
        check(e.file===expected && names.has(expected));
        const parsed=collector.readXls(path.join(dir,expected),e.period,e.inputRows ?? -1,e.lineFilter,e.queryPeriod);
        check(parsed.sha256===e.sha256 && parsed.sourceRows===e.sourceRows);
        captures.push({...parsed,capturedAt:e.capturedAt});
      }
    }
    const capturedAt=new Date(Math.max(...entries.map(e=>Date.parse(e.capturedAt)))).toISOString();
    const asOf=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo'}).format(new Date(capturedAt));
    const result=collector.publish(captures,dir,asOf,path.join(dir,'base.sqlite'));
    check(result.verified);
    const records=captures.flatMap(c=>c.records.map(r=>source==='juniper'
      ? {hotel:r.hotel,code:r.code,status:r.state,lineStatus:r.lineState,saleDate:r.sold,checkin:r.checkin,checkout:r.checkout,guest:r.guest}
      : {hotel:r.hotel,code:r.codigo,status:r.status,lineStatus:'',saleDate:collector.isoDate(r.dataVenda),checkin:collector.isoDate(r.checkin),checkout:collector.isoDate(r.checkout),guest:r.cliente}));
    check(records.length===result.found && new Set(records.map(r=>JSON.stringify([r.hotel,r.code]))).size===result.reservations);
    return publish({source,verified:true,requestId:prefix,capturedAt,from:result.from,to:result.to,records,archiveSha256:id});
  } finally { await fs.rm(dir,{recursive:true,force:true}); }
}
async function completeJuniperHotels(plan, files, collector, dir, prefix, archiveSha256, publish, diagnostic) {
  const {period, capturedAt, entries} = plan;
  check(typeof capturedAt === 'string' && /T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(capturedAt) &&
    Number.isFinite(Date.parse(capturedAt)) && Date.parse(capturedAt) <= Date.now()+60000);
  const captures = [];
  const uploaded = new Set(files.map(f=>f.name));
  const used = new Set(['manifest.json']);
  const counts = prepare(entries, period, e => {
    check(Date.parse(e.capturedAt) <= Date.parse(capturedAt)+999);
    if (!e.file) {
      const suffix = nameFor(e.hotel,e.lineFilter,e.period).replace(/^juniper-/, '').replace(/\.xls$/, '');
      const image = 'empty-'+suffix+'.png', filters = 'filters-'+suffix+'.json';
      check(e.emptyEvidence === image && uploaded.has(image) && uploaded.has(filters) && !used.has(image) && !used.has(filters));
      used.add(image); used.add(filters);
      // The underlying storage is already verified against the declared SHA-256 and byte count.
      const evidence = JSON.parse(require('node:fs').readFileSync(path.join(dir,filters),'utf8'));
      check(/\bSin reservas\b/i.test(evidence.footer) && evidence.hotel === e.hotel &&
        evidence.lineFilter === e.lineFilter && evidence.period?.from === e.queryPeriod.from &&
        evidence.period?.to === e.queryPeriod.to);
      captures.push({...e,records:[],sourceRows:0,inputRows:0,excludedRows:0,controls:{},
        start:e.period.from.split('-').reverse().join('/'),end:e.period.to.split('-').reverse().join('/')});
      return {verifiedEmpty:true,inputRows:0,records:[]};
    }
    check(uploaded.has(e.file) && !used.has(e.file) && e.file === path.basename(e.file));
    used.add(e.file);
    diagnostic?.('XLS_NORMALIZATION',entries.indexOf(e));
    const parsed = collector.readXls(path.join(dir,e.file),e.period,e.inputRows,e.lineFilter,e.queryPeriod);
    diagnostic?.('ENTRY_VALIDATION',entries.indexOf(e));
    captures.push({...parsed,hotel:e.hotel,period:e.period,lineFilter:e.lineFilter,capturedAt:e.capturedAt});
    return parsed;
  });
  diagnostic?.('MANIFEST_TOTALS');
  check(used.size === uploaded.size);
  if (plan.expectedCounts) check(plan.expectedCounts.sourceRows === counts.sourceRows &&
    plan.expectedCounts.reservations === counts.reservations);
  const asOf = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo'}).format(new Date(capturedAt));
  // The legacy collector validates consecutive periods per state, not per hotel.
  // Verify each hotel's complete coverage in its own disposable SQLite database;
  // passing all hotels together would report overlapping periods and collide on
  // the legacy (period, state, line) primary key.
  for (const [index, [hotel, expected]] of Object.entries(counts.hotels).entries()) {
    if (expected.rows === 0) continue; // Empty evidence was validated by prepare.
    const hotelDir = path.join(dir, 'hotel-'+index);
    await fs.mkdir(hotelDir);
    diagnostic?.('HOTEL_SQLITE',index);
    const result = collector.publish(alignHotelWindows(captures.filter(c => c.hotel === hotel),collector),hotelDir,asOf,path.join(hotelDir,'base.sqlite'));
    check(result.verified === true && result.from === period.from && result.to === period.to &&
      result.found === expected.rows && result.reservations === expected.reservations);
  }
  const records = captures.flatMap(c => c.records.map(r=>({hotel:r.hotel,code:r.code,status:r.state,
    lineStatus:r.lineState,saleDate:r.sold,checkin:r.checkin,checkout:r.checkout,guest:r.guest})));
  diagnostic?.('SNAPSHOT_COMPOSE');
  return publish({source:'juniper',format:'juniper-hotel-v1',verified:true,requestId:prefix,capturedAt:new Date(capturedAt).toISOString(),
    from:period.from,to:period.to,records,archiveSha256});
}
async function completeJuniperConsolidated(plan, files, collector, dir, prefix, archiveSha256, publish, diagnostic) {
  const {verifyConsolidatedManifest} = require('./juniper-publication-guard.cjs');
  const {period, capturedAt, entries, expectedCounts} = plan;
  verifyConsolidatedManifest(plan, files);
  const hotels = ['SUEDS CABRALIA','SUEDS PLAZA','SUEDS PREMIUM','SUEDS SEGUNDO SOL'];
  const captures = entries.map((entry,index)=>{
    diagnostic?.('XLS_NORMALIZATION',index);
    const parsed = collector.readXls(path.join(dir,entry.file),period,entry.inputRows,entry.lineFilter,entry.queryPeriod);
    diagnostic?.('ENTRY_VALIDATION',index);
    check(parsed.sha256 === entry.sha256 && parsed.inputRows === entry.inputRows &&
      parsed.sourceRows === entry.sourceRows && parsed.records.length === entry.sourceRows);
    const seen = new Set();
    for (const r of parsed.records) {
      check(hotels.includes(r.hotel) && r.lineState?.toUpperCase() === entry.lineFilter.toUpperCase() &&
        day(r.sold) && r.sold >= period.from && r.sold <= period.to &&
        typeof r.code === 'string' && /^[A-Za-z0-9-]+$/.test(r.code));
      seen.add(r.hotel);
    }
    // This mode has no independent evidence of an empty hotel/state. In that
    // situation preserve the current card and use the existing by-hotel mode.
    check(seen.size === hotels.length);
    return {...parsed,period,lineFilter:entry.lineFilter,capturedAt};
  });
  const normalized = captures.flatMap(c=>c.records);
  const unique = new Set(normalized.map(r=>JSON.stringify([r.hotel,r.code]))).size;
  diagnostic?.('MANIFEST_TOTALS');
  check(normalized.length === expectedCounts.sourceRows && unique === expectedCounts.reservations);
  const asOf = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo'}).format(new Date(capturedAt));
  diagnostic?.('CONSOLIDATED_SQLITE');
  const result = collector.publish(captures,dir,asOf,path.join(dir,'base.sqlite'));
  check(result.verified === true && result.from === period.from && result.to === period.to &&
    result.found === normalized.length && result.reservations === unique);
  const records = normalized.map(r=>({hotel:r.hotel,code:r.code,status:r.state,lineStatus:r.lineState,
    saleDate:r.sold,checkin:r.checkin,checkout:r.checkout,guest:r.guest}));
  diagnostic?.('SNAPSHOT_COMPOSE');
  // Use the same verified snapshot contract, receipt and concurrency guard as
  // the existing dedicated Juniper receiver. Only the input format is new.
  return publish({source:'juniper',format:'juniper-hotel-v1',verified:true,requestId:prefix,
    capturedAt:new Date(capturedAt).toISOString(),from:period.from,to:period.to,records,archiveSha256});
}
module.exports={handle};
