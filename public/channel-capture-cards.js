(() => {
  const ids = ['cvc-reservas','juniper-reservas','cvc-disponibilidade','juniper-disponibilidade'];
  const time = new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'medium',timeZone:'America/Sao_Paulo'});
  const day = iso => iso.split('-').reverse().join('/');
  function render(id, value) {
    const card = document.getElementById(id);
    const status = card.querySelector('.capture-status');
    status.dataset.state = value?.status || 'indisponivel';
    const ready = value?.status === 'concluido';
    status.textContent = ready ? 'Concluído' : value?.status === 'aguardando' ? 'Aguardando primeira carga' : 'Status indisponível';
    const origin = {cloud:'Nuvem',notebook:'Notebook'}[value?.origin];
    card.querySelector('.capture-last').textContent = ready ? 'Última captura: ' + time.format(new Date(value.capturedAt)) + (origin ? ' · '+origin : '') : '';
    const details = [];
    if (ready) {
      details.push(day(value.from) + ' a ' + day(value.to));
      if (Number.isInteger(value.hotels)) details.push(value.hotels.toLocaleString('pt-BR') + ' hotéis');
      if (Number.isInteger(value.sourceRows)) details.push(value.sourceRows.toLocaleString('pt-BR') + ' linhas');
      if (Number.isInteger(value.reservations)) details.push(value.reservations.toLocaleString('pt-BR') + ' reservas');
    }
    card.querySelector('.capture-details').textContent = details.join(' · ');
  }
  let loading = false;
  async function reload() {
    if (document.hidden || loading) return;
    loading = true;
    try {
      const response = await fetch('/api/portal/captures?view=channels',{credentials:'same-origin',cache:'no-store'});
      if (!response.ok) throw Error('Falha na consulta.');
      const {cards} = await response.json();
      for (const id of ids) render(id,cards.find(c => c.source+'-'+c.kind === id));
    } catch { ids.forEach(id => render(id,null)); } finally { loading = false; }
  }
  Promise.resolve(window.suedsManagerAuthReady).then(user => {
    if (!user?.roles?.includes('admin_geral')) return;
    void reload();
    setInterval(reload,60000);
    document.addEventListener('visibilitychange',reload);
  });
})();
