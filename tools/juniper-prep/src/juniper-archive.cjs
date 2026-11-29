const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { DatabaseSync } = require('node:sqlite');
const { normalizeBatch, compose, digest } = require('./juniper-conference.cjs');
const { verifyBeforeWrite, verifyAfterWrite } = require('./juniper-publication-guard.cjs');

const sha = bytes => createHash('sha256').update(bytes).digest('hex');

async function readBatch(summary, store) {
  const { source, requestId, result } = summary;
  if (!['cvc','juniper'].includes(source) || !new RegExp('^manual-'+source+'-[a-f0-9-]{36}$').test(requestId) ||
      summary.status !== 'concluido' || result?.verified !== true) throw Error('UNVERIFIED_JUNIPER');
  const manifest = await store.loadJuniperArchive(requestId, 'manifest');
  const files = manifest.files.filter(f => f.name === 'base.sqlite');
  if (manifest.source !== source || manifest.requestId !== requestId || files.length !== 1) throw Error('INVALID_ARCHIVE');
  const file = files[0], parts = [];
  if (!(file.bytes > 0 && file.bytes <= 150 * 1024 * 1024) || file.parts.length !== Math.ceil(file.bytes / 2097152)) throw Error('INVALID_ARCHIVE_SIZE');
  for (const [i, part] of file.parts.entries()) {
    const value = await store.loadJuniperArchive(requestId, 'base.sqlite.' + i);
    const bytes = Buffer.from(value.data, 'base64');
    if (bytes.length !== part.bytes || sha(bytes) !== part.sha256 || value.sha256 !== part.sha256) throw Error('INVALID_ARCHIVE_PART');
    parts.push(bytes);
  }
  const bytes = Buffer.concat(parts);
  if (bytes.length !== file.bytes || sha(bytes) !== file.sha256) throw Error('INVALID_ARCHIVE_HASH');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'juniper-conference-'));
  try {
    const name = path.join(dir, 'base.sqlite');
    await fs.writeFile(name, bytes, { mode: 0o600 });
    const db = new DatabaseSync(name, { readOnly: true });
    try {
      const meta = db.prepare(`select inicio, fim, extraido_em from ${source}_capturas c join ${source}_atual a on a.captura=c.id`).all();
      if (meta.length !== 1 || meta[0].inicio !== result.from || meta[0].fim !== result.to) throw Error('ARCHIVE_PERIOD_MISMATCH');
      const records = db.prepare(source === 'cvc'
        ? 'select codigo as code, hotel, status, data_venda as saleDate, checkin, checkout, cliente as guest from cvc_vendas order by periodo,hotel,codigo,status'
        : 'select localizador as code, hotel, estado as status, estado_linha as lineStatus, data_venda as saleDate, checkin, checkout, cliente as guest from juniper_vendas order by periodo,filtro_estado_linha,linha').all();
      const batch = { source, requestId, verified: true, capturedAt: meta[0].extraido_em, from: result.from, to: result.to, records, archiveSha256: file.sha256 };
      const { counts } = normalizeBatch(batch);
      if (counts.sourceRows !== result.found || counts.reservations !== result.reservations) throw Error('ARCHIVE_COUNT_MISMATCH');
      return batch;
    } finally { db.close(); }
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
}

async function publishArchive(summary, store, client, comparisonKpi) {
  return publishBatch(await readBatch(summary, store),client,comparisonKpi);
}
async function publishBatch(batch, client, comparisonKpi) {
  const table = () => client.from('dashboard_snapshots');
  const loadLatest = () => table().select('id,payload').eq('source','integration_status_v1').order('created_at',{ ascending:false }).order('id',{ ascending:false }).limit(1).single();
  const head = await loadLatest();
  if (head.error || !head.data) throw Error('CONFERENCE_BASE_UNAVAILABLE');
  const { id, payload } = head.data;
  const guarded = batch.source === 'juniper' && batch.format === 'juniper-hotel-v1';
  const juniperCard = snap => {
    const c = snap?.channels?.find(item => item.source === 'juniper');
    return {source:'juniper',kind:'reservas',status:c?.available===false?'aguardando':c?'concluido':'indisponivel',
      origin:c?.origin,capturedAt:c?.capturedAt,from:c?.from,to:c?.to,hotels:c?.hotels?.length,
      sourceRows:c?.sourceCounts?.sourceRows,reservations:c?.sourceCounts?.reservations};
  };
  const input = guarded ? normalizeBatch(batch) : null;
  const expected = input && {source:'juniper',kind:'reservas',capturedAt:input.capturedAt,from:input.from,to:input.to,
    hotels:input.hotels.length,...input.counts};
  const saved = guarded && payload.channels?.find(c => c.source === 'juniper');
  if (guarded && saved?.requestId !== batch.requestId) verifyBeforeWrite(expected,juniperCard(payload));
  const outcome = compose(payload, await comparisonKpi(payload), batch);
  let receiptId = id;
  if (outcome.changed) {
    const written = await table().insert({ source:'integration_status_v1', conference_parent:id, period_month:outcome.next.generatedAt.slice(0,7), created_at:outcome.next.generatedAt, payload:outcome.next }).select('id').single();
    if (written.error || !written.data) throw Error('CONFERENCE_WRITE_FAILED');
    receiptId = written.data.id;
  }
  const check = await table().select('payload').eq('id',receiptId).eq('source','integration_status_v1').single();
  if (check.error || digest(check.data?.payload) !== digest(outcome.next)) throw Error('CONFERENCE_READBACK_FAILED');
  const channel = check.data.payload.channels.find(c => c.source === batch.source);
  if (guarded) {
    const latest = await loadLatest();
    const latestChannel = latest.data?.payload?.channels?.find(c=>c.source==='juniper');
    if (latest.error || latestChannel?.requestId !== batch.requestId || latestChannel?.captureDigest !== input.captureDigest ||
        latestChannel?.archiveSha256 !== batch.archiveSha256) throw Error('JUNIPER_LATEST_READBACK_MISMATCH');
    if (!Number.isSafeInteger(receiptId) || receiptId < 1) throw Error('JUNIPER_RECEIPT_MISSING');
    verifyAfterWrite(expected,{receiptId:String(receiptId),verified:true},juniperCard(latest.data.payload));
  }
  return { verified:true, id:receiptId, generatedAt:check.data.payload.generatedAt, from:channel.from, to:channel.to, hotels:channel.hotels,
    ...outcome.counts, archiveSha256:batch.archiveSha256, sha256:digest(check.data.payload), replayed:!outcome.changed };
}
module.exports = { readBatch, publishArchive, publishBatch };
