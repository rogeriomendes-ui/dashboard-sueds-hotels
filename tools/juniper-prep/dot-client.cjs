'use strict';
const {createHash} = require('node:crypto');
const {verifyBeforeWrite,verifyAfterWrite,verifyCoverage,verifyConsolidatedManifest,consolidatedFormat} = require('./src/juniper-publication-guard.cjs');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const fail = code => { throw new Error(code); };

// Transport is supplied by Dot's authenticated Portal session. No credentials,
// automatic retries, deletion of originals, or default production destination.
async function sendBatch({manifest,files,expected,readCard,send}) {
  const plan = JSON.parse(manifest.toString('utf8'));
  const consolidated = plan.format === consolidatedFormat;
  if ((!consolidated && plan.format !== 'juniper-hotel-v1') || !Array.isArray(plan.entries) ||
      expected.source !== 'juniper' || expected.kind !== 'reservas' ||
      plan.period?.from !== expected.from || plan.period?.to !== expected.to ||
      Date.parse(plan.capturedAt) !== Date.parse(expected.capturedAt)) fail('JUNIPER_MANIFEST_MISMATCH');
  if (!consolidated) verifyCoverage(plan);
  const names = plan.entries.map(e=>e.file);
  if (names.length > 299 || names.includes('manifest.json') || new Set(names).size !== names.length || files.size !== names.length) fail('JUNIPER_FILES_MISMATCH');
  const buffers = new Map([['manifest.json',manifest]]);
  for (const e of [...plan.entries].sort((a,b)=>a.file.localeCompare(b.file,'en'))) {
    const bytes = files.get(e.file);
    if (!Buffer.isBuffer(bytes) || sha(bytes) !== e.sha256) fail('JUNIPER_FILE_HASH_MISMATCH');
    buffers.set(e.file,bytes);
  }
  const spec = [...buffers].sort(([a],[b])=>a.localeCompare(b,'en')).map(([name,b])=>({name,bytes:b.length,sha256:sha(b)}));
  if (consolidated) {
    verifyConsolidatedManifest(plan,spec);
    if (plan.expectedCounts.sourceRows !== expected.sourceRows || plan.expectedCounts.reservations !== expected.reservations) fail('JUNIPER_MANIFEST_MISMATCH');
  }
  const id = sha(JSON.stringify(spec));
  const before = await readCard();
  const replay = before?.batchSha256 === id;
  if (replay) verifyAfterWrite(expected,{verified:true,receiptId:'preflight'},before);
  else verifyBeforeWrite(expected,before);
  const request = body => send({source:'juniper',id,...body});
  if ((await request({action:'manifest',files:spec}))?.received !== true) fail('JUNIPER_MANIFEST_NOT_ACKNOWLEDGED');
  for (const [file,e] of spec.entries()) {
    const bytes = buffers.get(e.name);
    for (let offset=0;offset<bytes.length;offset+=1048576) {
      const reply = await request({action:'part',file,part:offset/1048576,
        data:bytes.subarray(offset,offset+1048576).toString('base64')});
      if (reply?.received !== true) fail('JUNIPER_PART_NOT_ACKNOWLEDGED');
    }
  }
  // Recheck immediately before the publishing operation. The database CAS
  // remains authoritative for a capture arriving after this read.
  const latest = await readCard();
  if (latest?.batchSha256 === id) verifyAfterWrite(expected,{verified:true,receiptId:'preflight'},latest);
  else verifyBeforeWrite(expected,latest);
  const receipt = await request({action:'complete'});
  if (receipt?.verified !== true || !Number.isSafeInteger(receipt.id) || receipt.id < 1 ||
      receipt.batchSha256 !== id) fail('JUNIPER_RECEIPT_MISMATCH');
  const card = await readCard();
  if (card?.batchSha256 !== id) fail('JUNIPER_LATEST_BATCH_MISMATCH');
  return {...verifyAfterWrite(expected,{verified:true,receiptId:String(receipt.id)},card),
    batchSha256:id,replayed:receipt.replayed === true};
}
module.exports = {sendBatch};
