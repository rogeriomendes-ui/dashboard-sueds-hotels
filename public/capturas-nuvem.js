(function captureAdministration() {
  const names = { deskhotel: 'DeskHotel', kpi: 'KPI Full' };
  const labels = { executando: 'Em execução', 'aguardando-mapa': 'Aguardando mapa', concluido: 'Concluído', 'concluido-com-pendencias': 'Requer atenção', falhou: 'Falhou', indisponivel: 'Status indisponível' };
  const states = new Map(), pending = new Set();
  const message = document.getElementById('captureMessage');
  let loading, generation = 0;
  const number = value => Number(value || 0).toLocaleString('pt-BR');
  function date(value) {
    const parsed = new Date(value);
    return value && Number.isFinite(parsed.getTime()) ? parsed.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : 'Sem registro';
  }
  function render(value) {
    if (!names[value.source]) return;
    states.set(value.source, value);
    const card = document.getElementById(value.source), status = card.querySelector('.capture-status');
    status.dataset.state = value.status;
    status.textContent = pending.has(value.source) ? 'Iniciando…' : labels[value.status] || labels.indisponivel;
    const label = value.status === 'executando' ? 'Início' : 'Última execução';
    card.querySelector('.capture-last').textContent = `${label}${value.source === 'kpi' ? ' das reservas' : ''}: ${date(value.finished || value.started)}`;
    if (value.source === 'kpi') {
      const mapTime = document.getElementById('mapUpdatedAt');
      if (value.mapUpdatedAt !== undefined) mapTime.textContent = 'Última atualização do mapa: ' + date(value.mapUpdatedAt);
      else if (!mapTime.dataset.confirmed) mapTime.textContent = 'Última atualização do mapa: indisponível';
      if (value.mapUpdatedAt) mapTime.dataset.confirmed = 'true';
    }
    const details = card.querySelector('.capture-details');
    details.replaceChildren();
    function line(text) { const element = document.createElement('p'); element.textContent = text; details.append(element); }
    if(value.source==='deskhotel'){
      for(const [key,title] of [['hotels','Reservas dos seis hotéis · API'],['experiences','Sued’s Experiências · painel'],['attendants','Atendimentos · painel']]){
        const p=value.result?.parts?.[key];
        const state=p?.status==='aguardando'?(value.status==='falhou'?'Não iniciou':'Aguardando'):labels[p?.status]||'Sem registro separado';
        const stage={consulta:'consulta à API',painel:'leitura do painel',gravacao:'atualização da base'}[p?.stage];
        line(title+' — '+state+(p?.status==='falhou'&&stage?' na '+stage:'')+(p?.finished?' · '+date(p.finished):''));
      }
    }
    if (value.status === 'executando') line('Captura em andamento. O resultado será exibido ao concluir.');
    else if (value.source === 'deskhotel' && value.status === 'falhou' && ['MANUAL_LOGIN_REQUIRED','LOGIN_REQUIRED'].includes(value.code)) line('O DeskHotel pediu um novo login na nuvem. Use Renovar acesso ao DeskHotel.');
    else if (value.status === 'falhou') line('A captura não foi concluída. Verifique o acesso ao sistema ou solicite uma conferência antes de tentar novamente.');
    else if (value.status === 'indisponivel') line('Não foi possível consultar o status. A página tentará novamente automaticamente.');
    else if (value.result) {
      const result = value.result;
      line(`${number(result.found)} ${value.source === 'deskhotel' ? 'reservas capturadas' : 'linhas capturadas'}.`);
      if (value.source === 'deskhotel') {
        line(`${number(result.inserted)} incluídas · ${number(result.updatedStatus)} status alterados · ${number(result.updatedData)} registros corrigidos.`);
        if (!result.parts) line(result.attendants ? 'Atendimentos conferidos.' : 'Atendimentos requerem conferência.');
        if (result.pending) line(`${number(result.pending)} itens precisam de revisão.`);
      } else {
        for (const [name, target] of Object.entries(result.targets || {})) line(`${name}: ${number(target.inserted)} incluídas, ${number(target.canceled)} cancelamentos reconciliados.`);
        if (value.status === 'aguardando-mapa') line('Vendas gravadas. O mapa de ocupação será atualizado automaticamente.');
        else if (result.waitingForMap) line('Vendas gravadas. O mapa de ocupação ainda aguarda atualização.');
        else line(result.occupancy ? 'Mapa de ocupação atualizado.' : 'Mapa de ocupação requer conferência.');
      }
    }
    const busy = (value.source === 'kpi' && updatingMap) || pending.has(value.source) || ['executando', 'indisponivel'].includes(value.status);
    card.querySelector('[data-capture]').disabled = busy || value.result?.waitingForMap === true;
    if (value.source === 'kpi') mapButton.disabled = busy;
  }
  async function reload() {
    if (loading) return loading;
    const current = generation;
    loading = (async () => {
      try {
        const response = await fetch('/api/portal/captures', { cache: 'no-store', credentials: 'same-origin' });
        const payload = await response.json();
        if (!response.ok) throw Error(payload.error || 'Não foi possível consultar as capturas.');
        if (current === generation) {
          payload.captures.forEach(render);
          message.textContent = payload.captures.some(value => value.status === 'executando')
            ? 'Captura em andamento. Você pode continuar usando o Portal.'
            : 'Horários e datas exibidos no fuso de Brasília. Status atualizado automaticamente.';
        }
      } catch (error) { if (current === generation) { message.textContent = error.message; for (const source of Object.keys(names)) render({ source, status: 'indisponivel' }); } }
    })().finally(() => { loading = null; });
    return loading;
  }
  const mapButton = document.getElementById('updateOccupancy');
  let updatingMap = false;
  async function updateMap() {
    if (updatingMap || mapButton.disabled) return;
    updatingMap = true;
    render(states.get('kpi'));
    const feedback = document.getElementById('occupancyFeedback');
    feedback.textContent = 'Atualizando o mapa de ocupação…';
    try {
      const response = await fetch('/api/portal/captures', {method:'POST', credentials:'same-origin',
        headers:{'Content-Type':'application/json'}, body:JSON.stringify({source:'kpi-occupancy'})});
      const result = await response.json();
      if (!response.ok || result.status !== 'atualizado') throw Error(result.error || 'Atualização do mapa não confirmada.');
      feedback.textContent = 'Mapa de ocupação atualizado.';
    } catch (error) { feedback.textContent = error.message; }
    finally {
      generation++;
      if (loading) await loading;
      await reload();
      updatingMap = false;
      render(states.get('kpi'));
    }
  }
  mapButton.addEventListener('click', updateMap);
  async function start(source) {
    if (pending.has(source) || states.get(source)?.status === 'executando') return;
    generation++; pending.add(source); render(states.get(source));
    message.textContent = `Iniciando atualização do ${names[source]}…`;
    try {
      const response = await fetch('/api/portal/captures', { method: 'POST', cache: 'no-store', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ source }) });
      const payload = await response.json();
      if (!response.ok) throw Error(payload.error || 'Não foi possível iniciar a captura.');
      states.set(source, { source, status: 'executando', started: new Date().toISOString(), requestId: payload.requestId });
      message.textContent = `${names[source]}: atualização iniciada. Você pode continuar usando o Portal.`;
    } catch (error) { message.textContent = error.message; states.set(source, { source, status: 'indisponivel' }); }
    finally { pending.delete(source); render(states.get(source)); await reload(); }
  }
  Promise.resolve(window.suedsManagerAuthReady).then(async profile => {
    if (!profile?.roles?.includes('admin_geral')) { message.textContent = 'Acesso restrito aos administradores.'; return; }
    document.getElementById('captureContent').hidden = false;
    message.textContent = 'Horários e datas exibidos no fuso de Brasília.';
    document.querySelectorAll('[data-capture]').forEach(button => button.addEventListener('click', () => start(button.dataset.capture)));
    await reload();
    setInterval(() => { if (!document.hidden) void reload(); }, 20000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) void reload(); });
  }).catch(() => { message.textContent = 'Entre no Portal para acompanhar as capturas.'; });
})();

(function omnibeesLastLoad() {
  const status = document.getElementById('omnibeesLastStatus');
  if (!status) return;
  let loading = false;
  async function reload() {
    if (loading || document.hidden) return;
    loading = true;
    try {
      const response = await fetch('/api/portal/omnibees-import', { credentials: 'same-origin', cache: 'no-store' });
      if (!response.ok) throw Error('status');
      const value = await response.json(), result = value.result || {};
      if (value.status === 'aguardando') {
        status.textContent = 'Aguardando primeira carga'; status.dataset.state = 'aguardando';
        document.getElementById('omnibeesLastDate').textContent = 'Última carga: sem registro';
        return;
      }
      if (value.status !== 'concluido' || value.mode !== 'production' || !result.verified) throw Error('unverified');
      status.textContent = 'Concluído'; status.dataset.state = 'concluido';
      document.getElementById('omnibeesLastDate').textContent = 'Última carga: ' + (value.finished ? new Date(value.finished).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : 'sem data');
      document.getElementById('omnibeesLastDetails').textContent = result.from + ' a ' + result.to + ' · ' + result.found.toLocaleString('pt-BR') + ' linhas · ' + result.reservations.toLocaleString('pt-BR') + ' reservas · Base conferida';
    } catch { status.textContent = 'Status indisponível'; status.dataset.state = 'indisponivel'; }
    finally { loading = false; }
  }
  Promise.resolve(window.suedsManagerAuthReady).then(profile => {
    if (!profile?.roles?.includes('admin_geral')) return;
    void reload(); setInterval(reload, 60000);
    document.addEventListener('visibilitychange', reload);
  }).catch(() => {});
})();
