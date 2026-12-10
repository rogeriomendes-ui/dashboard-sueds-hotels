(() => {
  const button = document.getElementById('omniDownloadFolder');
  const status = document.getElementById('omniDownloadStatus');
  const progress = document.getElementById('omniProgress');
  const progressText = progress.querySelector('[role=status]');
  const bar = progress.querySelector('progress');
  const duration = document.getElementById('omniDuration');
  const clockKey = 'rms.omnibees.duracao';
  let clock;
  try { clock = JSON.parse(sessionStorage.getItem(clockKey)); } catch {}
  let tick;
  let dismissTimer;
  let showingJob = false;
  function renderDuration() {
    const seconds = Math.max(0, Math.floor(((clock.end || Date.now()) - clock.start) / 1000));
    const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
    duration.textContent = 'Tempo total: ' + parts.map(n => String(n).padStart(2, '0')).join(':');
  }
  function scheduleDismissal() {
    clearTimeout(dismissTimer);
    clearInterval(tick);
    duration.hidden = true;
    if (progress.hidden || !bar.hasAttribute('value')) {
      if (showingJob) {
        clock = null;
        try { sessionStorage.removeItem(clockKey); } catch {}
      }
      showingJob = false;
      return;
    }
    showingJob = true;
    const complete = bar.value === bar.max;
    if (!clock?.start || (clock.end && !complete)) clock = {start: Date.now()};
    if (complete && !clock.end) clock.end = Date.now();
    try { sessionStorage.setItem(clockKey, JSON.stringify(clock)); } catch {}
    duration.hidden = false;
    renderDuration();
    if (complete && !progress.querySelector('[data-limites]:not([hidden])')) {
      dismissTimer = setTimeout(() => { progress.hidden = true; }, 6000);
    } else if (!complete) {
      tick = setInterval(renderDuration, 1000);
    }
  }
  const observer = new MutationObserver(scheduleDismissal);
  observer.observe(progressText, {childList: true, subtree: true, characterData: true});
  observer.observe(progress, {attributes: true, attributeFilter: ['hidden']});
  scheduleDismissal();
  const folderName = 'Tarifas Sueds 0.5.0';
  const files = ["background.js","calendario.js","channel-config.js","general-adapter.js","general-background.js","general-portal.js","general-reader.js","general-runner.js","general-worker.js","general.html","manifest.json","planner.js","ponte.js","popup.html","popup.js"];

  async function newFolder(parent) {
    for (let suffix = 0; ; suffix++) {
      const name = suffix ? folderName + ' (' + suffix + ')' : folderName;
      try {
        await parent.getDirectoryHandle(name);
      } catch (error) {
        if (error.name === 'NotFoundError') return parent.getDirectoryHandle(name, {create: true});
        if (error.name !== 'TypeMismatchError') throw error;
      }
    }
  }

  button.onclick = async () => {
    if (!window.showDirectoryPicker) {
      status.textContent = 'Abra o painel no Chrome para salvar a pasta.';
      return;
    }
    button.disabled = true;
    let folder;
    try {
      const parent = await window.showDirectoryPicker({mode: 'readwrite', id: 'tarifas-sueds'});
      status.textContent = 'Preparando a pasta da extensão…';
      const response = await fetch('/tarifas-sueds-0.5.0.json');
      if (!response.ok) throw Error('Pacote indisponível.');
      const contents = await response.json();
      if (!files.every(name => typeof contents[name] === 'string' && contents[name].length) ||
          JSON.parse(contents['manifest.json']).version !== '0.5.0') throw Error('Pacote inválido.');
      folder = await newFolder(parent);
      for (const name of files) {
        const file = await folder.getFileHandle(name, {create: true});
        const writer = await file.createWritable();
        await writer.write(contents[name]);
        await writer.close();
      }
      status.textContent = 'Pasta “' + folder.name + '” salva. No Chrome, use “Carregar sem compactação” e selecione essa pasta.';
    } catch (error) {
      status.textContent = error.name === 'AbortError' ? 'Seleção cancelada.' :
        (folder ? 'A pasta “' + folder.name + '” ficou incompleta. ' : '') +
        'Para tentar novamente, selecione uma pasta com permissão de gravação.';
    } finally {
      button.disabled = false;
    }
  };
})();
