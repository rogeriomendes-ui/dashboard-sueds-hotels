function openDeskhotelGeneral({modal,hotels,today,request,siteGroups,channelKey,resolveNights}) {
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
  const instructions=make('p','Envie em lote as tarifas SITE novas ou alteradas desde o último envio aceito.');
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
        let queued=0,unchanged=0,observed=0,pending=0,skipped=0,night='';
        try{
          const snapshot=await request('simulacao_publicada',{hotel:hotel.code,hotel_id:hotel.id});
          const nights=await resolveNights(hotel,snapshot,start,end);
          if(!nights.length)throw Error('Sem tarifas publicadas no período.');
          let days={},first='';
          async function flush(){
            const dates=Object.keys(days);
            if(!dates.length)return;
            const last=dates[dates.length-1];
            line.textContent=hotel.name+' · processando lote de '+first+' a '+last+'…';
            const result=await request('deskhotel_lote',{hotel:hotel.code,noite:first,fim:last,valores:days});
            queued+=result.queued;unchanged+=result.unchanged;observed+=result.observed;pending+=result.pending;
            days={};first='';
          }
          for(const day of [...nights].sort((a,b)=>a.date.localeCompare(b.date))){
            night=day.date;
            if(first && Date.parse(night)-Date.parse(first)>30*86400000)await flush();
            const values={};
            for(const group of siteGroups){
              for(const [room,price] of Object.entries(day.tariffs[group]?.proposed||{})){
                if(['PREMIUM','CABRALIA','SEGUNDO_SOL'].includes(hotel.code) && room!=='standard')continue;
                if(Number.isFinite(price)&&price>0)values[channelKey(group,room)]=Math.round(price*100);
              }
            }
            if(!Object.keys(values).length){skipped++;continue}
            first ||= night;
            days[night]=values;
          }
          await flush();
          const missing=1+(Date.parse(end)-Date.parse(start))/86400000-new Set(nights.map(d=>d.date)).size;
          line.textContent=hotel.name+' · '+nights.length+' noites conferidas. '+unchanged+' sem alteração, '+observed+' já vigentes no canal, '+pending+' pendentes. Envios aceitos: '+queued+'. Noites sem preço SITE: '+skipped+'.'+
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
