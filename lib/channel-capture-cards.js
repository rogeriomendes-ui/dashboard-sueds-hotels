const sources = ['cvc', 'juniper'];
const fields = ['source', 'origin', 'capturedAt', 'from', 'to', 'hotels', 'available', 'sourceCounts'];

async function load(kind, source) {
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw Error('Banco indisponível.');
  const base = process.env.PORTAL_SUPABASE_URL || 'https://pjcmjytiovuukbkewxjj.supabase.co';
  const columns = Array.from({length: 4}, (_, i) => fields.map(f => `c${i}_${f}:payload->channels->${i}->${f}`)).flat();
  const query = new URLSearchParams({ source: 'eq.' + kind, select: columns.join(','), order: 'created_at.desc,id.desc', limit: '1' });
  if (source) query.set('payload->channels', 'cs.' + JSON.stringify([{source}]));
  const response = await fetch(base + '/rest/v1/dashboard_snapshots?' + query, {
    headers: {apikey:secret, Authorization:'Bearer ' + secret}, signal:AbortSignal.timeout(15000)
  });
  if (!response.ok) throw Error('Falha ao consultar capturas.');
  const [row] = await response.json();
  if (!row) return [];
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
      }
      return result;
    } catch { return {...card,status:'indisponivel'}; }
  }));
  return Promise.all(jobs);
}
module.exports = { cards };
