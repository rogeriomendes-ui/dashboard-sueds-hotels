const { validate } = require('./channel-availability');
const { isDeepStrictEqual } = require('node:util');
const hotels = ['SUEDS CABRALIA','SUEDS PLAZA','SUEDS PREMIUM','SUEDS SEGUNDO SOL','SUEDS TRANCOSO'];
function fromCapture(input, now = new Date()) {
  if (!input || input.source !== 'cvc' || !Array.isArray(input.hotels) ||
      !isDeepStrictEqual([...input.hotels].sort(),hotels) || Date.parse(input.capturedAt) > now.getTime() + 60000) throw Error('Captura CVC inválida.');
  const {source,from,to,capturedAt,rows} = input;
  const channel = {source,from,to,capturedAt,rows,hotels:[...input.hotels],origin:'cloud'};
  if (!Array.isArray(rows) || rows.some(r => !Array.isArray(r.rates) || !Object.hasOwn(r,'available'))) throw Error('Inventário ou tarifários incompletos.');
  return validate({kind:'channel_availability',version:1,generatedAt:now.toISOString(),channels:[channel]});
}
async function publish(input) {
  const payload = fromCapture(input);
  const base = process.env.PORTAL_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret || (!base && process.env.VERCEL_ENV !== 'production') ||
      (process.env.VERCEL_ENV !== 'production' && new URL(base).hostname === 'pjcmjytiovuukbkewxjj.supabase.co')) throw Error('Banco do ambiente indisponível.');
  const rest = (base || 'https://pjcmjytiovuukbkewxjj.supabase.co') + '/rest/v1';
  const headers = {apikey:secret,Authorization:'Bearer '+secret,'Content-Type':'application/json'};
  const write = await fetch(rest+'/rpc/publish_cvc_capture_map',{method:'POST',headers,body:JSON.stringify({candidate:payload}),signal:AbortSignal.timeout(30000)});
  if (!write.ok) throw Object.assign(Error('Publicação não confirmada.'),{status:write.status});
  const id = await write.json();
  if (!Number.isSafeInteger(id)) throw Error('Recibo inválido.');
  const read = await fetch(rest+'/dashboard_snapshots?id=eq.'+id+'&source=eq.channel_availability_v1&select=payload',{headers,signal:AbortSignal.timeout(20000)});
  if (!read.ok) throw Error('Falha na releitura.');
  const [row] = await read.json();
  if (!isDeepStrictEqual(row?.payload?.channels,payload.channels)) throw Error('Divergência na releitura.');
  return {id,verified:true,capturedAt:input.capturedAt};
}
module.exports = {fromCapture,publish};
