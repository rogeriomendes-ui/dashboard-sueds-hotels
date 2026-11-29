const sources = ['cvc', 'juniper'];
const fields = ['source', 'origin', 'capturedAt', 'from', 'to', 'hotels', 'available', 'sourceCounts', 'archiveSha256'];

async function load(kind, source) {
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw Error('Banco indisponível.');
  const base = process.env.PORTAL_SUPABASE_URL || 'https://pjcmjytiovuukbkewxjj.supabase.co';
  const columns = Array.from({length: 4}, (_, i) => fields.map(f => `c${i}_${f}:payload->channels->${i}->${f}`)).flat();
  // Select the version before projecting JSON. Otherwise Postgres may detoast
  // every historical payload once per field before sorting/limiting the rows.
  const query = new URLSearchParams({ source: 'eq.' + kind, select: 'id', order: 'created_at.desc,id.desc', limit: '1' });
  if (source) query.set('payload->channels', 'cs.' + JSON.stringify([{source}]));
  const signal = AbortSignal.timeout(15000);
  const read = async params => {
    const response = await fetch(base + '/rest/v1/dashboard_snapshots?' + params, {
      headers: {apikey:secret, Authorization:'Bearer ' + secret}, signal
    });
    if (!response.ok) throw Error('CAPTURE_QUERY_FAILED');
    const rows = await response.json();
    if (!Array.isArray(rows)) throw Error('CAPTURE_RESPONSE_INVALID');
    return rows;
  };
  const [head] = await read(query);
  if (!head) return [];
  if (!/^\d+$/.test(String(head.id))) throw Error('CAPTURE_VERSION_INVALID');
  const [row] = await read(new URLSearchParams({source:'eq.' + kind, id:'eq.' + head.id, select:columns.join(',')}));
  if (!row) throw Error('CAPTURE_VERSION_MISSING');
  return Array.from({length:4}, (_, i) => Object.fromEntries(fields.map(f => [f,row[`c${i}_${f}`]])));
}

async function cards(read = load) {
  const conference = read('integration_status_v1');
  const jobs = sources.flatMap(source => ['reservas','disponibilidade'].map(async kind => {
    const card = {source,kind};
    try {
      const channels = await (kind === 'reservas' ? conference : read('channel_availability_v1',source));
      const c = channels.find(item => item.source === source);
      if (!c || c.available === false) return {...card,status:'aguardando'};
      if (!Number.isFinite(Date.parse(c.capturedAt)) || !c.from || !c.to) throw Error('Captura incompleta.');
      const result = {...card,status:'concluido',capturedAt:c.capturedAt,from:c.from,to:c.to,
        origin:['cloud','notebook'].includes(c.origin) ? c.origin : null, hotels:Array.isArray(c.hotels) ? c.hotels.length : null};
      if (kind === 'reservas') {
        for (const key of ['sourceRows','reservations']) if (Number.isSafeInteger(c.sourceCounts?.[key])) result[key] = c.sourceCounts[key];
        if (/^[a-f0-9]{64}$/.test(c.archiveSha256)) result.batchSha256 = c.archiveSha256;
      }
      return result;
    } catch (error) {
      // Only a fixed diagnostic code leaves this boundary; never the upstream
      // response, URL, credential, or reservation data.
      const reason = error?.name === 'TimeoutError' ? 'timeout' :
        error?.message === 'Captura incompleta.' ? 'metadata_invalid' : 'query_failed';
      return {...card,status:'indisponivel',reason};
    }
  }));
  return Promise.all(jobs);
}
module.exports = { cards };
