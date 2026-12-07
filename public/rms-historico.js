function rmsPublicationDate(name){
  const manual=name.split('.v3-')[1];
  return new Date((manual||name).slice(0,24).replace(/T(\d\d)-(\d\d)-(\d\d)/,'T$1:$2:$3'));
}
window.openRmsHistory=async function(hotel){
  const el=id=>document.getElementById(id);
  const dialog=el('rateHistory'),list=el('historyList'),date=el('historyDate'),status=el('historyStatus');
  const controller=new AbortController();
  dialog.addEventListener('close',()=>controller.abort(),{once:true});
  const zone={timeZone:'America/Sao_Paulo'};
  const money=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
  function renderRows(body,rows,stamp){
    const table=document.createElement('table'),head=table.createTHead().insertRow();
    for(const label of ['Noite','Grupo','Quarto','Tx. Ocupação','Tarifa anterior','Última Flutuação','Tarifa após flutuação','Oferta aplicada','Tarifa após oferta','Status canal','Data e hora de Brasília']){
      const th=document.createElement('th');th.textContent=label;head.append(th);
    }
    const tbody=table.createTBody();
    for(const row of rows){
      const tr=tbody.insertRow();
      for(const value of [row.date.split('-').reverse().join('/'),row.group,row.room,Number.isFinite(row.occupancy)?row.occupancy.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+'%':'—',
        money.format(row.old),row.panelLevel??'—',money.format(row.value),row.offer??'—',
        Number.isFinite(row.afterOffer)?money.format(row.afterOffer):'—',row.channelStatus,stamp])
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
  el('historyHotel').textContent=hotel.name+' · Tarifas calculadas para dois adultos. O status do canal é consultado ao abrir os detalhes.';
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
    const {publications,stamps={}}=await read();
    for(const name of publications){
      const stamp=stamps[name]?new Date(stamps[name]):rmsPublicationDate(name);
      const entry=document.createElement('details'),title=document.createElement('summary'),body=document.createElement('div');
      entry.dataset.date=stamp.toLocaleDateString('en-CA',zone);
      entry.dataset.stamp=stamp.toLocaleString('pt-BR',zone);
      title.textContent=entry.dataset.stamp+' · Ver detalhes';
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
          renderRows(body,rows,entry.dataset.stamp);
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
              renderRows(body,event.rows,source.dataset.stamp);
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
