(function(){
  const box=document.getElementById('deskRenew'),start=document.getElementById('deskRenewStart'),
    link=document.getElementById('deskRenewLink'),verify=document.getElementById('deskRenewVerify'),
    close=document.getElementById('deskRenewClose'),msg=document.getElementById('deskRenewStatus');
  let generation=null;
  async function act(action){
    for(const b of [start,verify,close])b.disabled=true;
    msg.textContent=action==='start'?'Preparando seu navegador na nuvem. Isso pode levar até dois minutos.':
      action==='verify'?'A captura está verificando se consegue reabrir as reservas.':'Encerrando o navegador.';
    try {
      const r=await fetch('/api/portal/deskhotel-access',{method:'POST',cache:'no-store',credentials:'same-origin',
        headers:{'Content-Type':'application/json'},body:JSON.stringify(action==='start'?{action}:{action,generation})});
      const v=await r.json();
      if(!r.ok){if(v.code==='EXPIRED')reset();throw Error(v.error);}
      if(action==='start'){
        const u=new URL(v.viewer);
        if(u.protocol!=='https:'||!/^sb-[a-z0-9-]+\.vercel\.run$/.test(u.hostname)||!u.hash.startsWith('#token='))throw Error('O navegador não forneceu um link válido.');
        link.href=u.href;generation=v.generation;box.hidden=false;start.hidden=true;
        msg.textContent='Abra a tela abaixo, entre no DeskHotel e conclua o segundo fator se ele for solicitado. Na página de reservas, volte aqui e confirme.';
      } else {reset();msg.textContent=action==='close'?'Navegador encerrado.':'Acesso renovado. A captura reabriu as reservas na nuvem. Clique em Atualizar agora para executar a captura.';}
    }catch(e){msg.textContent=e.message||'Não foi possível concluir a solicitação.';}
    finally{for(const b of [start,verify,close])b.disabled=false;}
  }
  function reset(){generation=null;link.removeAttribute('href');box.hidden=true;start.hidden=false;}
  start.addEventListener('click',()=>act('start'));verify.addEventListener('click',()=>act('verify'));close.addEventListener('click',()=>act('close'));
  // After a refresh, the same administrator can reopen the active desktop using the start button.
})();
