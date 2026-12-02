function openDeskhotelGeneral({modal,hotels,today,request,siteGroups,channelKey,panelStatus,matchesDeskhotel,showStatus,resolveNights}) {
  const make=(tag,text)=>{
    const element=document.createElement(tag);
    if(text)element.textContent=text;
    return element;
  };
  const heading=make('h3','Atualizar DeskHotel geral');
  const fieldset=make('fieldset');
  fieldset.append(make('legend','Hotéis'));
  const checks=hotels.map(hotel=>{
    const label=make('label'), input=make('input');
    input.type='checkbox';
    input.disabled=!['PLAZA','SEGUNDO_SOL','CABRALIA','PREMIUM','TRANCOSO'].includes(hotel.code);
    label.append(input,hotel.name+(input.disabled?' · sem tarifa SITE compatível':''));
    fieldset.append(label);
    return {hotel,input};
  });
  const dates=['De','Até'].map(text=>{
    const label=make('label'),input=make('input');
    input.type='date';input.min=today;input.value=today;
    label.append(text,input);return {label,input};
  });
  const send=make('button','Enviar tarifas SITE'), close=make('button','Fechar');
  const status=make('div');
  status.setAttribute('role','status');
  const instructions=make('p','O RMS compara as tarifas SITE com o histórico confirmado e consulta o DeskHotel para as novas, alteradas ou pendentes.');
  let busy=false;
  function validate(){
    const [start,end]=dates.map(d=>d.input.value);
    send.disabled=busy || !checks.some(c=>c.input.checked) || !start || start<today || !end || end<start;
  }
  fieldset.onchange=validate;
  dates.forEach(d=>d.input.oninput=validate);
  close.onclick=()=>modal.close();
  const preventClose=e=>{if(busy)e.preventDefault()};
  modal.addEventListener('cancel',preventClose);
  modal.addEventListener('close',()=>modal.removeEventListener('cancel',preventClose),{once:true});
  send.onclick=async()=>{
    validate();if(send.disabled)return;
    const [start,end]=dates.map(d=>d.input.value);
    busy=true;validate();fieldset.disabled=close.disabled=true;
    dates.forEach(d=>d.input.disabled=true);
    status.replaceChildren();
    try{
      for(const {hotel,input} of checks.filter(c=>c.input.checked)){
        const line=make('p',hotel.name+' · conferindo…');status.append(line);
        let queued=0,confirmedCount=0,pending=0,skipped=0,night='';
        try{
          const snapshot=await request('simulacao_publicada',{hotel:hotel.code,hotel_id:hotel.id});
          const nights=await resolveNights(hotel,snapshot,start,end);
          if(!nights.length)throw Error('Sem tarifas publicadas no período.');
          let confirmed={},statusEnd='';
          for(const day of nights){
            night=day.date;
            if(night>statusEnd){
              line.textContent=hotel.name+' · comparando histórico do RMS…';
              const limit=new Date(Date.parse(night)+30*86400000).toISOString().slice(0,10);
              statusEnd=limit<end?limit:end;
              const history=await request('deskhotel_historico',{hotel:hotel.code,noite:night,fim:statusEnd});
              confirmed=history.confirmed;
            }
            const values={};
            for(const group of siteGroups){
              for(const [room,price] of Object.entries(day.tariffs[group]?.proposed||{})){
                if(['PREMIUM','CABRALIA','SEGUNDO_SOL'].includes(hotel.code) && room!=='standard')continue;
                if(Number.isFinite(price)&&price>0)values[channelKey(group,room)]=Math.round(price*100);
              }
            }
            if(!Object.keys(values).length){skipped++;continue}
            const panel=panelStatus(hotel.code,night), recheck=[];
            for(const [key,cents] of Object.entries(values)){
              if(confirmed[night]?.[key]===cents){
                if(panel && !matchesDeskhotel(panel[key],cents)){recheck.push(key);continue;}
                delete values[key];
                confirmedCount++;
              }
            }
            if(!Object.keys(values).length)continue;
            const body={hotel:hotel.code,noite:night};
            line.textContent=hotel.name+' · '+night+' · consultando o DeskHotel…';
            let result;
            try{result=await request('deskhotel_atualizar',{...body,valores:values,reconferir:recheck});}
            catch(error){showStatus(hotel.code,night,null);throw error;}
            queued+=result.queued;
            confirmedCount+=result.confirmed;
            pending+=result.pending;
            if(result.prices)showStatus(hotel.code,night,result.prices,result.updatedAt);
          }
          const missing=1+(Date.parse(end)-Date.parse(start))/86400000-new Set(nights.map(d=>d.date)).size;
          line.textContent=hotel.name+' · '+nights.length+' noites conferidas. '+confirmedCount+' tarifas confirmadas, '+pending+' pendentes. Enviadas nesta execução: '+queued+'. Noites sem preço SITE: '+skipped+'.'+
            (missing?' Noites do período sem cálculo no RMS: '+missing+'.':'');
        }catch(error){line.textContent=hotel.name+' · envio interrompido '+night+'. Tarifas aceitas até então: '+queued+'. '+error.message}
      }
    }finally{
      busy=false;fieldset.disabled=close.disabled=false;
      dates.forEach(d=>d.input.disabled=false);validate();
    }
  };
  modal.replaceChildren(heading,instructions,fieldset,...dates.map(d=>d.label),send,close,status);
  validate();modal.showModal();
}
