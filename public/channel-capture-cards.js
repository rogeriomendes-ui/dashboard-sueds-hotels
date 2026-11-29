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
  const sha = async bytes => [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(b=>b.toString(16).padStart(2,'0')).join('');
  function importError(error) {
    const text = error.message || '';
    if (/^JUNIPER_.*SAME_OR_NEWER$/.test(text)) return 'Já existe uma captura com a mesma data ou mais recente. Preserve os originais e confira o card.';
    if (text === 'JUNIPER_STATUS_UNKNOWN') return 'Status indisponível. O envio foi interrompido para proteger a captura atual.';
    if (text === 'JUNIPER_PERIOD_REGRESSION') return 'O período deste lote é menor que o da captura atual.';
    if (/^JUNIPER_/.test(text)) return 'Não foi possível confirmar este lote. Preserve os originais e confira o manifesto, o recibo e o card.';
    return text;
  }
  async function sendReports(form) {
    const source = form.dataset.channelReports;
    const feedback = form.querySelector('.report-feedback');
    const files = Array.from(form.querySelector('input').files).sort((a,b)=>a.name.localeCompare(b.name,'en'));
    if (!files.some(f=>f.name==='manifest.json') || !files.some(f=>/\.xls$/i.test(f.name))) throw Error('Selecione o manifest.json e os arquivos originais do mesmo lote.');
    if (files.some(f=>f.size>32*1024*1024) || files.reduce((n,f)=>n+f.size,0)>128*1024*1024) throw Error('Lote acima do limite de envio.');
    const plan = [];
    for (const f of files) plan.push({name:f.name,bytes:f.size,sha256:await sha(await f.arrayBuffer())});
    const id = await sha(new TextEncoder().encode(JSON.stringify(plan)));
    let expected;
    const guard = window.suedsJuniperImportGuard;
    async function readJuniper() {
      const response = await fetch('/api/portal/captures?view=channels',{credentials:'same-origin',cache:'no-store'});
      if (!response.ok) throw Error('Não foi possível conferir a captura atual. Nenhuma conclusão foi confirmada.');
      const value = await response.json();
      return value.cards?.find(c=>c.source==='juniper' && c.kind==='reservas');
    }
    async function checkJuniper() {
      if (!expected) return;
      const card = await readJuniper();
      if (card?.batchSha256 === id) guard.verifyAfterWrite(expected,{verified:true,receiptId:'preflight'},card);
      else guard.verifyBeforeWrite(expected,card);
    }
    if (source === 'juniper') {
      const manifest = JSON.parse(await files.find(f=>f.name==='manifest.json').text());
      if (!guard || manifest.format !== 'juniper-hotel-v1' || manifest.entries?.length !== 8 ||
          files.length !== 9 || !manifest.expectedCounts) throw Error('Prepare o lote Juniper com o cliente atualizado antes de enviar.');
      const names = new Set();
      for (const entry of manifest.entries) {
        const item = plan.find(f=>f.name===entry.file);
        if (!item || names.has(entry.file) || item.sha256 !== entry.sha256) throw Error('Os arquivos não correspondem ao manifesto Juniper.');
        names.add(entry.file);
      }
      expected = {source:'juniper',kind:'reservas',hotels:4,capturedAt:manifest.capturedAt,
        from:manifest.period?.from,to:manifest.period?.to,
        sourceRows:manifest.expectedCounts.sourceRows,reservations:manifest.expectedCounts.reservations};
      await checkJuniper();
    }
    async function post(action,fields={}) {
      const response = await fetch('/api/portal/captures?view=reports',{method:'POST',credentials:'same-origin',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({source,id,action,...fields})});
      const value = await response.json();
      if (!response.ok || !(action==='complete' ? value.verified : value.received)) throw Error(value.error || 'Etapa sem confirmação.');
      return value;
    }
    await post('manifest',{files:plan});
    for (const [file,f] of files.entries()) {
      feedback.textContent = 'Enviando arquivo '+(file+1)+' de '+files.length+'…';
      const size=1024*1024;
      for (let offset=0;offset<f.size;offset+=size) {
        const bytes=new Uint8Array(await f.slice(offset,offset+size).arrayBuffer());
        let binary='';
        for(let i=0;i<bytes.length;i+=8192) binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
        await post('part',{file,part:offset/size,data:btoa(binary)});
      }
    }
    feedback.textContent='Conferindo os relatórios…';
    await checkJuniper();
    const receipt=await post('complete');
    if (expected) {
      if (!Number.isSafeInteger(receipt.id) || receipt.id < 1 || receipt.batchSha256 !== id) throw Error('Recibo divergente. Preserve os originais e confira a captura antes de reenviar.');
      const card = await readJuniper();
      if (card?.batchSha256 !== id) throw Error('O card já não corresponde a este lote. Preserve os originais.');
      guard.verifyAfterWrite(expected,{verified:receipt.verified,receiptId:String(receipt.id)},card);
    }
    feedback.textContent='Carga conferida · ID '+receipt.id;
    await reload();
  }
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
    for (const form of document.querySelectorAll('[data-channel-reports]')) {
      form.addEventListener('submit',async event => {
        event.preventDefault();
        const button=form.querySelector('button');
        button.disabled=true;
        try { await sendReports(form); } catch(error) { form.querySelector('.report-feedback').textContent=importError(error); }
        finally { button.disabled=false; }
      });
    }
    const mapForm = document.getElementById('cvc-map-form');
    mapForm.addEventListener('submit',async event => {
      event.preventDefault();
      const file = document.getElementById('cvc-map-file').files[0];
      const feedback = mapForm.querySelector('.sync-feedback');
      const button = mapForm.querySelector('button');
      button.disabled = true;
      try {
        if (!file || file.size > 4000000) throw Error('Selecione um arquivo de até 4 MB.');
        feedback.textContent = 'Validando o mapa…';
        const response = await fetch('/api/portal/captures?view=cvc-map',{method:'POST',credentials:'same-origin',
          headers:{'Content-Type':'application/json'},body:await file.text()});
        const receipt = await response.json();
        if (!response.ok || !receipt.verified) throw Error(receipt.error || 'Carga sem confirmação.');
        feedback.textContent = 'Mapa conferido · ID ' + receipt.id;
        await reload();
      } catch (error) { feedback.textContent = error.message; } finally { button.disabled = false; }
    });
    for (const button of document.querySelectorAll('[data-sync-channel]')) {
      button.addEventListener('click',async () => {
        const feedback = button.parentElement.querySelector('.sync-feedback');
        button.disabled = true;
        feedback.textContent = 'Conferindo a última captura arquivada…';
        try {
          const response = await fetch('/api/portal/captures?view=channels&source='+button.dataset.syncChannel,{
            method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:'{}'
          });
          const receipt = await response.json();
          if (!response.ok || !receipt.verified) throw Error(receipt.error || 'Carga sem confirmação.');
          feedback.textContent = (receipt.replayed ? 'Carga já conferida' : 'Carga conferida') + ' · ID ' + receipt.id;
          await reload();
        } catch (error) { feedback.textContent = error.message; } finally { button.disabled = false; }
      });
    }
    void reload();
    setInterval(reload,60000);
    document.addEventListener('visibilitychange',reload);
  });
})();
