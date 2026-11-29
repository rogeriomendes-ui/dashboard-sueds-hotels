(() => {
  const button = document.getElementById('omniDownloadFolder');
  const status = document.getElementById('omniDownloadStatus');
  const progress = document.getElementById('omniProgress');
  const progressText = progress.querySelector('[role=status]');
  let dismissTimer;
  function scheduleDismissal() {
    clearTimeout(dismissTimer);
    if (progressText.textContent.includes('Atualização concluída.')) {
      dismissTimer = setTimeout(() => { progress.hidden = true; }, 6000);
    }
  }
  new MutationObserver(scheduleDismissal).observe(progressText, {childList: true, subtree: true, characterData: true});
  scheduleDismissal();
  const folderName = 'Tarifas Sueds 0.4.6';
  const files = ['background.js', 'calendario.js', 'ponte.js', 'popup.html', 'popup.js', 'manifest.json'];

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
      const response = await fetch('/tarifas-sueds-0.4.6.json');
      if (!response.ok) throw Error('Pacote indisponível.');
      const contents = await response.json();
      if (!files.every(name => typeof contents[name] === 'string' && contents[name].length) ||
          JSON.parse(contents['manifest.json']).version !== '0.4.6') throw Error('Pacote inválido.');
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
