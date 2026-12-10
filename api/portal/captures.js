const { getPortalProfile, json } = require('../../lib/portal-auth');
const SOURCES = ['deskhotel', 'kpi'];
const ORIGIN = 'https://sueds-capturas-piloto.vercel.app';

async function cloudRequest(source, start = false) {
  const token = process.env.SUEDS_CAPTURE_API_TOKEN;
  if (!token) throw Object.assign(new Error('CAPTURE_NOT_CONFIGURED'), { status: 503 });
  const oidc = await require('@vercel/oidc').getVercelOidcToken();
  const mapOnly = start && source === 'kpi-occupancy';
  const streaming = start && SOURCES.includes(source);
  const response = await fetch(mapOnly ? ORIGIN + '/manual/kpi-occupancy' : `${ORIGIN}/${start ? 'operations-start' : 'operation-status'}/${source}`, {
    method: start ? 'POST' : 'GET', redirect: 'error',
    headers: { Authorization: `Bearer ${token}`, 'x-vercel-trusted-oidc-idp-token': oidc,
      ...(streaming ? { Accept: 'application/x-ndjson' } : {}) },
    signal: AbortSignal.timeout(streaming || mapOnly ? 780000 : 25000)
  });
  if (streaming && response.status === 202 && response.headers.get('content-type')?.includes('application/x-ndjson')) {
    return require('../../lib/capture-stream').readCaptureStart(response, require('@vercel/functions').waitUntil);
  }
  if (!response.headers.get('content-type')?.includes('application/json')) throw Object.assign(new Error('CAPTURE_CONNECTION_FAILED'), { status: 503 });
  const value = await response.json();
  if (!response.ok) throw Object.assign(new Error(response.status === 409 && value.error === 'SOURCE_LOCKED' ? 'SOURCE_LOCKED' : 'CAPTURE_CONNECTION_FAILED'), { status: response.status === 409 ? 409 : 503 });
  if (!start && source === 'kpi') {
    try {
      const recorded = await require('../../server').completeOccupancyTime();
      if (recorded && !(Date.parse(value.mapUpdatedAt) >= Date.parse(recorded))) value.mapUpdatedAt = recorded;
    } catch { /* The confirmed cloud timestamp remains available during a Sheets outage. */ }
  }
  return value;
}
function safeStatus(source, value) {
  const count = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
  const result = value.result || {};
  const targets = Object.fromEntries(Object.entries(result.targets || {}).filter(([name, data]) => typeof data === 'object' && (name === 'VENDA GERAL 26' || /^base kpi \d{4}$/.test(name))).map(([name, data]) => [name, { inserted: count(data.inserted), canceled: count(data.canceled) }]));
  const mapPendingAtFinish = source === 'kpi' && value.status === 'concluido-com-pendencias' &&
    result.mode === 'gravado' && result.occupancy?.status === 'aguardando';
  const mapUpdatedLater = mapPendingAtFinish && Date.parse(value.mapUpdatedAt) > Date.parse(value.finished);
  const waitingForMap = mapPendingAtFinish && !mapUpdatedLater;
  // After an hour, an outstanding map warrants attention even if a worker never reported its failure.
  const recentlyQueued = Date.now() - Date.parse(value.finished) < 60 * 60 * 1000;
  let status = ['executando', 'concluido', 'concluido-com-pendencias', 'falhou'].includes(value.status) ? value.status : 'indisponivel';
  if (mapUpdatedLater && !result.pending) status = 'concluido';
  return { source, status: waitingForMap && recentlyQueued && !result.pending ? 'aguardando-mapa' : status,
    requestId: typeof value.requestId === 'string' ? value.requestId.slice(0, 100) : null,
    ...(source === 'kpi' && value.mapUpdatedAt !== undefined ? { mapUpdatedAt: value.mapUpdatedAt } : {}),
    started: value.started || null, finished: value.finished || null,
    code: typeof value.code === 'string' && /^[A-Z_0-9]{1,70}$/.test(value.code) ? value.code : null,
    result: { found: count(result.found), inserted: count(result.inserted), updatedStatus: count(result.updatedStatus), updatedData: count(result.updatedData), pending: count(result.pending),
      ...(source==='deskhotel' && result.parts ? {parts:Object.fromEntries(['hotels','experiences','attendants'].map(k=>{
        const p=result.parts[k]||{},states=['aguardando','executando','concluido','concluido-com-pendencias','falhou'];
        return [k,{status:states.includes(p.status)?p.status:'indisponivel',stage:['consulta','painel','gravacao'].includes(p.stage)?p.stage:null,found:count(p.found),finished:Number.isFinite(Date.parse(p.finished))?new Date(p.finished).toISOString():null}];
      }))}:{}), targets, attendants: result.attendants?.mode === 'gravado', occupancy: result.occupancy?.status === 'atualizado' || mapUpdatedLater, waitingForMap } };
}
async function readBody(req) {
  let body = req.body;
  if (body === undefined) {
    const chunks = []; let size = 0;
    for await (const chunk of req) { size += chunk.length; if (size > 1024) throw Error('INVALID_BODY'); chunks.push(chunk); }
    body = Buffer.concat(chunks).toString('utf8');
  }
  if (typeof body === 'string') body = JSON.parse(body);
  if (!body || Object.keys(body).some(key => key !== 'source') || ![...SOURCES, 'kpi-occupancy'].includes(body.source)) throw Error('INVALID_BODY');
  return body;
}
async function syncConference(source, report = null) {
  const origin = process.env.VERCEL_ENV === 'production' ? ORIGIN : process.env.SUEDS_CHANNEL_PREVIEW_URL;
  if (origin !== ORIGIN && !/^https:\/\/sueds-capturas-piloto-[a-z0-9]+-sueds1\.vercel\.app$/.test(origin || '')) throw Error('PREVIEW_NOT_CONFIGURED');
  if (process.env.VERCEL_ENV !== 'production' && origin === ORIGIN) throw Error('PREVIEW_NOT_ISOLATED');
  const token = process.env.SUEDS_CAPTURE_API_TOKEN;
  if (!token) throw Error('CAPTURE_NOT_CONFIGURED');
  const oidc = await require('@vercel/oidc').getVercelOidcToken();
  const response = await fetch(origin + (report ? '/integration-channel-reports' : '/integration-' + source), {method:'POST',redirect:'error',
    headers:{Authorization:'Bearer '+token,'x-vercel-trusted-oidc-idp-token':oidc,'Content-Type':'application/json'},...(report && {body:JSON.stringify(report)}),signal:AbortSignal.timeout(120000)});
  if (!response.ok) throw Object.assign(Error('CONFERENCE_FAILED'),{status:response.status});
  const receipt = await response.json();
  if (report && report.action !== 'complete' && receipt.received === true) return {received:true};
  if (!receipt.verified || !receipt.id || !/^[a-f0-9]{64}$/.test(receipt.sha256)) throw Error('READBACK_FAILED');
  if (report?.source === 'juniper' && report.action === 'complete') {
    if (receipt.archiveSha256 !== report.id) throw Error('READBACK_FAILED');
    return {verified:true,id:receipt.id,batchSha256:receipt.archiveSha256,replayed:receipt.replayed === true};
  }
  return {verified:true,id:receipt.id,replayed:receipt.replayed === true};
}
function handler({ profile = getPortalProfile, request = cloudRequest, sync = syncConference } = {}) {
  return async (req, res) => {
    try {
      const user = await profile(req, res);
      if (!user) return json(res, 401, { error: 'Login necessário.' });
      if (!user.roles?.includes('admin_geral')) return json(res, 403, { error: 'Acesso restrito aos administradores.' });
      if (req.method === 'GET') {
        if (new URL(req.url || '/', 'http://localhost').searchParams.get('view') === 'channels') {
          return json(res, 200, { cards: await require('../../lib/channel-capture-cards').cards() });
        }
        const captures = await Promise.all(SOURCES.map(async source => {
          try { return safeStatus(source, await request(source)); }
          catch { return { source, status: 'indisponivel' }; }
        }));
        return json(res, 200, { captures });
      }
      if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return json(res, 405, { error: 'Método não permitido.' }); }
      const headers = req.headers || {};
      if (!String(headers['content-type'] || '').startsWith('application/json') || !headers.origin || new URL(headers.origin).host !== headers.host || headers['sec-fetch-site'] === 'cross-site') return json(res, 403, { error: 'Origem da solicitação inválida.' });
      let body;
      if (new URL(req.url || '/', 'http://localhost').searchParams.get('view') === 'reports') {
        let report;
        try {
          report = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
          if (!['cvc','juniper'].includes(report?.source) || !['manifest','part','complete'].includes(report.action) || Buffer.byteLength(JSON.stringify(report)) > 1500000) throw Error();
        } catch { return json(res,400,{error:'Lote inválido.'}); }
        try { return json(res,200,await sync(report.source,report)); }
        catch (error) { return json(res,[409,422].includes(error.status) ? error.status : 503,{error:'A nuvem não confirmou a etapa do lote. Confira os arquivos e o período antes de reenviar.'}); }
      }
      if (new URL(req.url || '/', 'http://localhost').searchParams.get('view') === 'cvc-map') {
        let capture;
        const map = require('../../lib/cvc-map-upload');
        try {
          capture = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
          if (!capture || Buffer.byteLength(JSON.stringify(capture)) > 4000000) throw Error();
          map.fromCapture(capture);
        } catch { return json(res,400,{error:'Selecione o arquivo de captura completo da disponibilidade CVC.'}); }
        try { return json(res,200,await map.publish(capture)); }
        catch (error) { return json(res,error.status === 409 ? 409 : 503,{error:error.status === 409 ? 'Já existe uma captura mais recente ou conflitante.' : 'Não foi possível confirmar a gravação e a releitura.'}); }
      }
      if (new URL(req.url || '/', 'http://localhost').searchParams.get('view') === 'channels') {
        const source = new URL(req.url, 'http://localhost').searchParams.get('source');
        if (!['cvc','juniper'].includes(source)) return json(res,400,{error:'Canal inválido.'});
        try { return json(res,200,await sync(source)); }
        catch (error) { return json(res,error.status === 409 ? 409 : 503,{error:'Não foi possível confirmar a carga arquivada na nuvem. Consulte a captura do canal.'}); }
      }
      try { body = await readBody(req); } catch { return json(res, 400, { error: 'Informe DeskHotel ou KPI.' }); }
      if (body.source === 'kpi' && safeStatus('kpi', await request('kpi')).result.waitingForMap) {
        return json(res, 409, { error: 'As vendas já foram gravadas. Aguarde a atualização automática do mapa.' });
      }
      const value = await request(body.source, true);
      if (body.source === 'kpi-occupancy') {
        return value.status === 'atualizado' ? json(res,200,{status:value.status}) : json(res,503,{error:'Atualização do mapa não confirmada.'});
      }
      return json(res, 202, { source: body.source, requestId: value.requestId, status: value.status });
    } catch (error) {
      return json(res, error.status === 409 ? 409 : 503, { error: error.message === 'SOURCE_LOCKED' ? 'Esta captura já está em execução.' : 'Não foi possível acessar as capturas. Tente novamente em alguns instantes.' });
    }
  };
}
module.exports = handler();
module.exports.handler = handler;
module.exports.safeStatus = safeStatus;
