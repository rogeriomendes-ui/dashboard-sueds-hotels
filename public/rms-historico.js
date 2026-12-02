function rmsPublicationDate(name){
  const manual=name.split('.v3-')[1];
  return new Date((manual||name).slice(0,24).replace(/T(\d\d)-(\d\d)-(\d\d)/,'T$1:$2:$3'));
}
window.openRmsHistory=async function(hotel){
  const el=id=>document.getElementById(id);
  const dialog=el('rateHistory'),list=el('historyList'),date=el('historyDate'),status=el('historyStatus');
  const controller=new AbortController();
  dialog.addEventListener('close',()=>controller.abort(),{once:true});
  const zone={timeZone:'America/Bahia'};
  const money=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
  function renderRows(body,rows){
    const table=document.createElement('table'),head=table.createTHead().insertRow();
    for(const label of ['Noite','Grupo','Quarto','Anterior','Nova tarifa','Motivo']){
      const th=document.createElement('th');th.textContent=label;head.append(th);
    }
    const tbody=table.createTBody();
    for(const row of rows){
      const tr=tbody.insertRow();
      for(const value of [row.date.split('-').reverse().join('/'),row.group,row.room,money.format(row.old),money.format(row.value),row.reason||'Motivo não registrado'])
        tr.insertCell().textContent=value;
    }
    body.className='scroll';
    body.replaceChildren(table);
  }
  async function read(publication,stay,signal=controller.signal){
    const res=await fetch('/api/portal/rms',{method:'POST',signal,headers:{'Content-Type':'application/json'},
      body:JSON.stringify({tipo:'historico_flutuacoes',hotel_id:hotel.id,publication,stay})});
    if(!res.ok)throw Error('Não foi possível consultar o histórico. Feche e tente novamente.');
    return res.json();
  }
  el('historyHotel').textContent=hotel.name+' · Tarifas calculadas para dois adultos';
  list.replaceChildren();
  const stay=el('historyStay');
  stay.value='';
  stay.onchange=null;
  const filtered=document.createElement('div');
  list.after(filtered);
  let search;
  controller.signal.addEventListener('abort',()=>{search?.abort();filtered.remove();});
  list.hidden=false;
  date.value='';
  date.onchange=null;
  status.textContent='Carregando publicações…';
  dialog.showModal();
  try{
    const {publications}=await read();
    for(const name of publications){
      const stamp=rmsPublicationDate(name);
      const entry=document.createElement('details'),title=document.createElement('summary'),body=document.createElement('div');
      entry.dataset.date=stamp.toLocaleDateString('en-CA',zone);
      title.textContent=stamp.toLocaleString('pt-BR',zone)+' · Ver detalhes';
      entry.append(title,body);
      list.append(entry);
      let loaded=false;
      entry.ontoggle=async()=>{
        if(!entry.open||loaded)return;
        loaded=true;
        body.textContent='Comparando com a publicação anterior…';
        try{
          const {comparable,rows}=await read(name);
          if(!comparable||!rows.length){
            body.textContent=comparable?'Nenhuma mudança de tarifa nas noites comparáveis.':'Hotel sem dados nas duas publicações.';
            return;
          }
          renderRows(body,rows);
        }catch(error){if(!controller.signal.aborted){body.textContent=error.message;loaded=false;}}
      };
    }
    date.onchange=stay.onchange=async()=>{
      search?.abort();
      filtered.replaceChildren();
      list.hidden=Boolean(stay.value);
      if(stay.value){
        search=new AbortController();
        const {signal}=search;
        let count=0;
        try{
          for(let i=0;i<publications.length;){
            const entry=list.children[i];
            if(date.value && date.value!==entry.dataset.date){i++;continue;}
            status.textContent='Consultando a diária…';
            const {events,next}=await read(publications[i],stay.value,signal);
            if(signal.aborted)return;
            for(const event of events){
              const source=list.children[publications.indexOf(event.name)];
              if(!source || (date.value && date.value!==source.dataset.date))continue;
              const heading=document.createElement('h4'),body=document.createElement('div');
              heading.textContent=source.firstChild.textContent.split(' · ')[0];
              renderRows(body,event.rows);
              filtered.append(heading,body);
              count+=event.rows.length;
            }
            if(!next)break;
            const position=publications.indexOf(next);
            if(position<=i)throw Error('A lista de publicações mudou. Reabra o histórico.');
            i=position;
          }
          status.textContent=count===0?'Nenhuma flutuação encontrada para esta diária.':count+' alterações de tarifa para esta diária.';
        }catch(error){if(!signal.aborted)status.textContent=error.message;}
        return;
      }
      let count=0;
      for(const entry of list.children){
        entry.hidden=Boolean(date.value&&date.value!==entry.dataset.date);
        if(!entry.hidden)count++;
      }
      status.textContent=count?count+' publicação(ões) para consultar.':'Nenhuma publicação comparável neste período.';
    };
    date.onchange();
  }catch(error){if(!controller.signal.aborted)status.textContent=error.message;}
};
