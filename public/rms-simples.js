/* Simulação independente: não chama endpoints de aplicação de tarifas. */
const RmsSimple = ((compareLevel,derivePrice,trancosoRules) => {
  function channelPending(record,cents,expected){
    return Number.isSafeInteger(record?.cents) && cents>0 &&
      (record.cents!==cents || !!(record.adults&&expected&&Object.entries(expected).some(([p,v])=>record.adults[p]!==v)));
  }
  const rooms = ['standard','luxo','suite'];
  const standardOnlyHotels = new Set(['CABRALIA','PREMIUM','SEGUNDO_SOL']);
  const groups = ['WEB Café','WEB MAP','WEB PC','SITE Café','SITE MAP','SITE PC','NET Café','NET MAP','NET PC'];
  const baseAliases = {
    PREMIUM: {
      '1º e 2º SEMESTRE BAIXA TEMPORADA 2026':'1º E 2º SEM B. TEMPORADA 2026',
      '2º SEMESTRE BAIXA TEMPORADA 2027':'2º SEMESTRE B. TEMPORADA 2027',
      'FERIADOS 2º SEMSTRE 2027':'FERIADOS 2º SEMESTRE 2027',
      '1º SEMESTRE BAIXA TEMPORADA 2028':'1º SEMESTRE B. TEMP 2028'
    },
    CABRALIA: {
      '1º E 2º SEM B. TEMP. 2026':'1º E 2º SEMESTRE BAIXA TEMPORADA 2026',
      '1º SEM FERIADOS 2027':'FERIADOS 1º SEM 2027',
      '2º SEMESTRE BAIXA TEMPORADA 2027':'2º SEM BAIXA TEMPORADA 2027',
      'FERIADOS 2º SEMESTRE 2027':'FERIADOS 2º SEM 2027',
      '1º SEMESTRE BAIXA TEMPORADA 2028':'1º SEM BAIXA TEMPORADA 2028'
    },
    SEGUNDO_SOL: {
      '1º E 2º SEMESTRE BAIXA TEMPORADA 2026':'1º E 2º SEMESTRE B. TEMP. 2026',
      'FERIADOS 1º E 2º SEMESTRE 2026':'FERIADOS 1º E 2º SEM. 2026',
      'BAIXA TEMPORADA 1º SEMESTRE 2027':'BAIXA TEMPORADA 1º SEM 2027',
      '2º SEMESTRE BAIXA TEMPORADA 2027':'BAIXA TEMPORADA 2º SEMESTRE 2027'
    }
  };
  const normalize = value=>value.normalize('NFD').replace(/\p{M}/gu,'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  const tariffKey = value=>normalize(value).replace(/^TARIFARIO/,'TARIFA');
  function indexBases(payload) {
    const bases=new Map(),calendar=new Map(),adultCalendar=new Map();
    for(const row of payload.rows || []) {

      const key=normalize(row.base);
      if(!bases.has(key)) bases.set(key,{name:row.base,code:payload.codes?.[row.base],prices:new Map()});
      bases.get(key).prices.set(`${row.plano}|${row.dia}|${row.quarto}|${row.pax}`,Number(row.valor));
      if(Number(row.pax)!==2) continue;
      bases.get(key).prices.set(`${row.plano}|${row.dia}|${row.quarto}`,Number(row.valor));
    }
    for(const [date,room,pax,cents] of payload.calendario?.[0]?.grade || []) {
      const adult=/^(\d+)\s+Pax$/i.exec(pax);
      if(adult){
        const key=date+'|'+room;
        if(!adultCalendar.has(key))adultCalendar.set(key,{});
        adultCalendar.get(key)[adult[1]]=cents;
      }
      if(!/^2\s+Pax$/i.test(pax)) continue;
      if(!calendar.has(date)) calendar.set(date,{});
      calendar.get(date)[room]=cents/100;
    }
    return {bases,calendar,adultCalendar};
  }
  function project(web, rates, group) {
    const result = {};
    for (const room of rooms) {
      const price = web?.[room];
      if (!(price > 0)) { result[room] = null; continue; }
      if (group === 'WEB Café') result[room] = price;
      else if (group === 'SITE Café') {
        const quote = rates?.site?.[room];
        result[room] = quote && !quote.divergence ? derivePrice(price,quote.discount)?.final ?? null : null;
      } else if (group === 'NET Café') result[room] = derivePrice(price,0)?.net ?? null;
      else result[room] = null;
    }
    return result;
  }
  function levelDescription(level) {
    if (!level) return '—';
    const parts=[level.code,level.name].filter(Boolean);
    const pct=Number(level.pct);
    if (!Number.isFinite(pct) || pct===0) return parts.join(' · ');
    const percentages=(level.name || '').matchAll(/(\d+(?:[.,]\d+)?)\s*%/g);
    if (!Array.from(percentages).some(match=>Number(match[1].replace(',','.'))===pct)) parts.push('+'+level.pct+'%');
    return parts.join(' · ');
  }
  const plazaCodes = {standard:'STD', luxo:'LX', suite:'MAS'};
  function plazaOccupancy(day) {
    return Object.fromEntries(rooms.map(room => {
      const matches = (day.roomTypes || []).filter(type => type.code === plazaCodes[room]);
      const type = matches.length === 1 ? matches[0] : {};
      const fullyAvailable = type.occupied == null && Number.isInteger(type.apartments) &&
        type.apartments > 0 && type.available === type.apartments;
      const occupied = fullyAvailable ? 0 : type.occupied;
      const kpi = type.apartments > 0 && Number.isInteger(occupied)
        ? occupied / type.apartments * 100 : null;
      return [room, kpi];
    }));
  }
  function webAdults(data,hotel,date,group,room,tariff){
    const plan=groups.indexOf(group);
    if(plan<0||plan>2)return null;
    const current=Math.round(tariff.current?.[room]*100);
    const valid=grid=>grid && grid[2]===current && Object.values(grid).every(n=>Number.isSafeInteger(n)&&n>0);
    if(hotel.code==='TRANCOSO'){
      const grid=data.hotelBases?.adultCalendar?.get(date+'|'+room);
      return plan===0 && valid(grid)?grid:null;
    }
    const rules=typeof RmsRules!=='undefined'?RmsRules:require('./rms-rules');
    const period=rules.forNight(data.periods.filter(p=>p.hotel_id===hotel.id),date);
    if(!period)return null;
    const weekday=(new Date(date+'T12:00:00Z').getUTCDay()+6)%7;
    const band=typeof tariff.band==='string'?tariff.band:tariff.band?.[room];
    let pct=Number(/^\+([\d.]+)%/.exec(band||'')?.[1]);
    const grid={};
    let read;
    if(hotel.code==='PLAZA'){
      const cat=data.catalog;
      const base=period.base_origem?cat?.bases.find(b=>b.name===period.base_origem):cat?.bases[cat.periods[period.inicio]];
      if(!base)return null;
      read=pax=>cat.edits?.[JSON.stringify([base.name,plan,room,pax,weekday])]??base.grids[plan]?.[room]?.[pax-1];
      if(band==='Manter'){
        const matching=new Set(base.levels.map(level=>level.pct).filter(percent=>
          Number.isFinite(percent) && Math.round(read(2)*(100+percent))===current));
        if(matching.size!==1)return null;
        pct=[...matching][0];
      }
    }else{
      const name=period.base_origem||baseAliases[hotel.code]?.[period.nome]||period.nome;
      const base=data.hotelBases?.bases.get(normalize(name));
      read=pax=>base?.prices.get(plan+'|'+weekday+'|'+room+'|'+pax);
    }
    if(!Number.isFinite(pct))return null;
    for(const pax of [1,2,3,4]){
      const value=read(pax);
      if(value>0)grid[pax]=Math.round(value*(100+pct));
    }
    return valid(grid)?grid:null;
  }
  function tariffDays(data,hotel,days) {
    const dates=new Map(days.filter(day=>day.date>=data.today).map(day=>[day.date,day]));
    function add(date) {
      if(date>=data.today && !dates.has(date)) dates.set(date,{date,rate:null,baseProjection:true});
    }
    if(hotel.code==='TRANCOSO'){
      for(const date of data.hotelBases?.calendar.keys() || []) add(date);
    } else {
      for(const period of data.periods.filter(p=>p.hotel_id===hotel.id && !p.bloqueio_avulso)){
        const first=period.inicio>data.today?period.inicio:data.today;
        for(let ms=Date.parse(first);ms<=Date.parse(period.fim);ms+=86400000){
          const date=new Date(ms);
          if(!period.dias || period.dias.includes((date.getUTCDay()+6)%7)) add(date.toISOString().slice(0,10));
        }
      }
    }
    return [...dates.values()].sort((a,b)=>a.date.localeCompare(b.date));
  }
  function night(data, hotel, day, group, previousTariffs, publishedTariffs=previousTariffs) {
    const [channel, meal]=group.split(' ');
    const plan=['Café','MAP','PC'].indexOf(meal);
    const regime=['CAFÉ DA MANHÃ','MEIA PENSÃO','PENSÃO COMPLETA'][plan];
    const rates=data.rates?.[day.date];
    const rules=typeof RmsRules!=='undefined'?RmsRules:require('./rms-rules');
    const period=rules.forNight(data.periods.filter(p=>p.hotel_id===hotel.id),day.date);
    const occupancy=Number.isFinite(day.rate)?day.rate:null;
    const trancoso=hotel.code==='TRANCOSO';
    const hold=!trancoso&&(period?.bloqueado||occupancy>=100);
    const currentWeb=plan===0?rates?.web:null;
    const tariff=tariffKey((channel==='NET'?'Tarifa Net':'Tarifário '+channel)+' - '+regime);
    const webGroup='WEB '+meal;
    const webTariff=tariffKey('Tarifário WEB - '+regime);
    const weekday=(new Date(day.date+'T12:00:00Z').getUTCDay()+6)%7;
    const covers=(periods,date)=>periods==null||periods.some(([start,end])=>start<=date&&date<=end);
    let channelOffer=null,webOffer=null;
    for(const o of data.offers||[]){
      const hours=o.horario_reserva;
      const withinHours=!hours||(hours[0]<=hours[1]?hours[0]<=data.saleTime&&data.saleTime<=hours[1]:data.saleTime>=hours[0]||data.saleTime<=hours[1]);
      if(o.tipo!=='Desconto'||!Number.isFinite(o.desconto)||o.noites_gratis||o.noites>1||!withinHours||
        !covers(o.reserva,data.today)||!covers(o.estadia,day.date)||(o.dias_estadia&&!o.dias_estadia.includes(weekday)))continue;
      const plans=o.tarifarios.map(tariffKey);
      if(plans.includes(tariff)&&(!channelOffer||o.desconto>channelOffer.desconto))channelOffer=o;
      if(plans.includes(webTariff)&&(!webOffer||o.desconto>webOffer.desconto||
        (o.desconto===webOffer.desconto&&o.derivar_da_web===true)))webOffer=o;
    }
    const offer=webOffer?.derivar_da_web===true?webOffer:channelOffer;
    const heldRooms=new Set();
    let vigenteWeb,levelLabel,band,reason;
    if(trancoso) {
      const code=trancosoRules.levelFor(day.date);
      const name=trancosoRules.periods.find(([key])=>key===code)?.[1];
      vigenteWeb=plan===0?data.hotelBases?.calendar.get(day.date):null;
      levelLabel='Desligada';
      reason=vigenteWeb&&name?`${code} · ${name}`:'Sem tarifa cadastrada para esta noite e regime.';
    } else if (hotel.code === 'PLAZA') {
      vigenteWeb = {};
      levelLabel = {};
      band = {};
      reason = {};
      const byRoom = plazaOccupancy(day);
      for (const room of rooms) {
        const rate = byRoom[room];
        const target = compareLevel(data.catalog,period,day.date,rate,plan,true,day.baseProjection);
        const keep = period?.bloqueado || rate >= 100;
        const recorded = currentWeb?.[room] > 0 ? currentWeb[room] : target.reference[room];
        vigenteWeb[room] = keep && (period?.bloqueado || recorded > 0)
          ? recorded : target.simulated[room];
        if(rate>=100){
          heldRooms.add(room);
          const priorWeb=publishedTariffs?.[webGroup]?.current?.[room];
          if(priorWeb>0)vigenteWeb[room]=priorWeb;
        }
        levelLabel[room] = keep ? 'Manter' : levelDescription(target.level);
        band[room] = keep ? 'Manter' : target.level ? '+'+target.level.pct+'% sobre a base' : '—';
        reason[room] = keep ? (period?.bloqueado ? 'Flutuação bloqueada.' : 'Categoria esgotada ou em overbooking.' +
          (!(recorded > 0) && vigenteWeb[room] > 0 ? ' Tarifa projetada pela grade do RMS.' : ''))
          : rate == null ? 'Ocupação indisponível.' : !target.level ? 'Sem nível vinculado para esta noite.'
          : (target.base?.name || period.nome)+' · '+(target.base?.code || target.level.code);
      }
    } else {
      let target;
      {
        const baseName=period?.base_origem || baseAliases[hotel.code]?.[period?.nome] || period?.nome;
        const base=baseName&&data.hotelBases?.bases.get(normalize(baseName));
        const rule=rules.band(period,occupancy);
        const pct=day.baseProjection?0:Math.max(0,Number(rule?.pct));
        const level=base&&(rule||day.baseProjection)&&Number.isFinite(pct)?{
          code:pct===0?base.code:null,
          name:base.name,pct
        }:null;
        target={level,base};
        if(level&&!period?.bloqueado) vigenteWeb=Object.fromEntries(rooms.map(room=>{
          const price=base.prices.get(`${plan}|${weekday}|${room}`);
          return [room,price>0?Math.round(price*(100+pct))/100:null];
        }));
      }
      levelLabel=hold?'Manter':levelDescription(target.level);
      band=hold?'Manter':target.level?'+'+target.level.pct+'% sobre a base':'—';
      reason=hold?(period?.bloqueado?'Flutuação bloqueada.':'Esgotado ou em overbooking.')+
        (vigenteWeb?' Tarifa projetada pela grade do RMS.':' Tarifa indisponível na grade do RMS.'):
        occupancy==null?'Ocupação indisponível.':!target.level?'Sem nível vinculado para esta noite.':
        (target.base?.name || period.nome)+(target.base?.code || target.level.code?' · '+(target.base?.code || target.level.code):'');
    }
    const roomKeys=trancoso?Object.keys(vigenteWeb||{}):rooms;
    // Compare WEB prices before channel derivation and before today's offer.
    const previous = previousTariffs?.['WEB '+meal];
    const bidirectional=data.policies?.find(p=>p.hotel_id===hotel.id)?.flutuar_para_baixo===true;
    if (!trancoso && previous) {
      const held = roomKeys.filter(room => !heldRooms.has(room) && (!bidirectional || (typeof band==='string'?band:band?.[room])==='Manter') &&
        previous.current?.[room] > 0 &&
        vigenteWeb?.[room] > 0 && previous.current[room] > vigenteWeb[room]);
      if (held.length) {
        vigenteWeb = {...vigenteWeb};
        const byRoom = value => typeof value === 'object' && value !== null
          ? {...value} : Object.fromEntries(roomKeys.map(room => [room,value]));
        levelLabel = byRoom(levelLabel);
        band = byRoom(band);
        reason = byRoom(reason);
        for (const room of held) {
          vigenteWeb[room] = previous.current[room];
          levelLabel[room] = byRoom(previous.levelLabel)[room];
          band[room] = byRoom(previous.band)[room];
          reason[room] = 'Mantida a última tarifa antes da oferta.';
        }
      }
    }
    function channelPrices(web,discount){
      return Object.fromEntries(roomKeys.map(room=>{
        const price=web?.[room];
        if(!(price>0))return [room,null];
        const cents=Math.round(Math.round(price*100)*(100-discount)/100);
        const derived=cents===0?0:derivePrice(cents/100,0,regime)?.[channel.toLowerCase()];
        return [room,derived??null];
      }));
    }
    const discount=offer?.desconto??0;
    const result={discount,current:channelPrices(vigenteWeb,0),
      proposed:channelPrices(vigenteWeb,discount),offer:offer?(Array.from(offer.nome.matchAll(/(\d+(?:[.,]\d+)?)\s*%/g)).some(m=>Number(m[1].replace(',','.'))===offer.desconto)?offer.nome:offer.nome+' · '+offer.desconto+'%'):'Sem oferta elegível',
      levelLabel,band,
      reason,at:rates?.at};
    for(const room of heldRooms){
      const prior=publishedTariffs?.[group],price=prior?.current?.[room];
      if(!(price>0))continue;
      const derived=result.current[room];
      result.current[room]=price;
      if(prior.discount===discount && prior.proposed?.[room]>0)result.proposed[room]=prior.proposed[room];
      else if(derived!==price)result.proposed[room]=Math.round(Math.round(price*100)*(100-discount)/100)/100;
    }
    if(channel==='WEB'){
      result.adults={};
      for(const room of roomKeys.filter(r=>result.current[r]>0)){
        const retained=reason?.[room]==='Mantida a última tarifa antes da oferta.';
        result.adults[room]=(heldRooms.has(room) && publishedTariffs?.[group]?.adults?.[room])||(retained && previous?.adults?.[room])||webAdults(data,hotel,day.date,group,room,result);
      }
    }
    return result;
  }
  async function show(data,hotel,isCurrent,refresh) {
    const el=id=>document.getElementById(id);
    el('beeMenu').hidden=true;el('plazaNotes').hidden=true;el('fluct').hidden=true;
    el('openHistory').onclick=()=>window.openRmsHistory(hotel);
    el('panelHotel').textContent=hotel.name;
    el('simpleControls').hidden=false;
    el('nights').classList.add('simple-grid');
    el('hotelNote').textContent='Consultando ocupação para a simulação…';
    const names={PLAZA:'SUEDS PLAZA',CABRALIA:'SUEDS CABRALIA',SEGUNDO_SOL:'SUEDS SEGUNDO SOL',PREMIUM:'SUEDS PREMIUM',TRANCOSO:'SUEDS TRANCOSO',CASAS:'CASAS SUEDS ARRAIAL'};
    let days;
    try {
      let published;
      if(data.cloudSnapshots){
        const response=await fetch('/api/portal/rms',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({tipo:'simulacao_publicada',hotel_id:hotel.id})});
        if(!response.ok) throw Error('Não foi possível carregar o cálculo publicado pelo RMS.');
        published=await response.json();
      }
      if(published){
        days=published.days;
      } else {
        if(hotel.code==='PLAZA') {
          const response=await fetch('/api/portal/rms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({tipo:'ocupacao_plaza'})});
          if(!response.ok) throw Error('Não foi possível consultar a ocupação.');
          days=(await response.json()).days;
        } else {
          const params=new URLSearchParams({hotel:names[hotel.code]||hotel.name,start:data.today,end:'2027-12-31'});
          const response=await fetch('/api/dashboard/mapa-ocupacao?'+params);
          if(!response.ok) throw Error('Não foi possível consultar a ocupação.');
          const map=await response.json();days=map.occupancy.find(h=>h.hotel===map.selected.hotel)?.days || [];
        }
      }
      if(!published || !published.tariffHorizon){
        const readHotel=async tipo=>{
          const result=await fetch('/api/portal/rms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({tipo,hotel_id:hotel.id})});
          if(!result.ok) throw Error('Não foi possível consultar os cadastros do hotel.');
          return result.json();
        };
        const [offers,bases]=await Promise.all([
          readHotel('ofertas_consultar'),hotel.code==='PLAZA'?null:readHotel('bases_consultar')
        ]);
        data={...data,offers:offers.ofertas.map(row=>row.detalhes),hotelBases:bases?indexBases(bases):null,
          saleTime:new Date().toLocaleTimeString('pt-BR',{timeZone:'America/Bahia',hour:'2-digit',minute:'2-digit'})};
      }
      if(!isCurrent()) return;
      days=published?.tariffHorizon?days.filter(day=>day.date>=data.today):tariffDays(data,hotel,days);
      const stamp=days.map(d=>d.capturedAt).filter(Boolean).sort().at(-1);
      el('hotelNote').textContent=stamp ? 'Ocupação lida em '+new Date(stamp).toLocaleString('pt-BR',{timeZone:'America/Bahia'})+' (Bahia).' : 'Horário da leitura de ocupação não informado.';
      el('ratesStatus').textContent=hotel.code==='PLAZA' ? 'Projeção por nível tarifário para dois adultos.' :
        hotel.code==='TRANCOSO'?'Grade WEB cadastrada para dois adultos. Flutuação desligada.':
        data.hotelBases?.bases.size?'Projeção para dois adultos com os níveis e as ofertas cadastrados no Portal.':'Sem grade tarifária cadastrada para dois adultos.';
      if(published) el('ratesStatus').textContent='Tarifas calculadas após a atualização do mapa KPI.';
      const simulated=(day,g)=>day.tariffs?day.tariffs[g]:night(data,hotel,day,g);
      let group='WEB Café';
      el('updateOmnibees').onclick=()=>abrirAtualizacao();
      const report=el('omniLimitReport');
      el('omniReviewLimits').onclick=()=>{
        if(report.dataset.hotel!==hotel.name){
          el('omniProgress').querySelector('[role=status]').textContent='Selecione '+report.dataset.hotel+' para revisar as pendências.';
          return;
        }
        abrirAtualizacao(JSON.parse(report.dataset.items));
      };
      async function abrirAtualizacao(pendentes){
        const dialog=el('omnibeesTest'),next=el('omniNext'),msg=el('omniHelp');
        const options=el('omniDateOptions'),dates=el('omniDates');
        const baseline=el('omniBaseline'),progress=el('omniProgress');
        const bar=progress.querySelector('progress'),progressStatus=progress.querySelector('[role=status]');
        if(bar.hasAttribute('value')&&bar.value===bar.max&&report.hidden)progress.hidden=true;
        let stopWaiting=()=>{};

        baseline.replaceChildren();baseline.disabled=true;
        el('omniHotel').textContent='Hotel selecionado: '+hotel.name;
        dialog.showModal();
        const mode=el('omniMode'),periods=el('omniPeriods');
        mode.value=pendentes?'initial':'changes';
        mode.disabled=!!pendentes;
        let sequence=0;
        async function load(selected){
          stopWaiting();
          const seq=++sequence,initial=mode.value!=='changes',verify=mode.value==='verify',pending=mode.value==='pending';
          el('omniModeHelp').textContent=verify?'Confira os preços por adulto e registre o status. Diferenças ficam pendentes, sem alterar tarifas.':'Envie as tarifas WEB vigentes após flutuação, inclusive reduções.';
          const live=()=>seq===sequence&&isCurrent()&&dialog.open&&dialog.onclose===close;
          if(pending)el('omniModeHelp').textContent='Envie todas as tarifas WEB com status Pendente em relação à última confirmação da Omnibees. As noites já estão selecionadas.';
          if(pendentes)el('omniModeHelp').textContent='Revise somente as tarifas fora dos limites. O lote aguardará sua decisão quando a Omnibees mostrar um alerta.';
          periods.hidden=true;
          baseline.parentElement.hidden=initial;
          options.replaceChildren();dates.hidden=true;
          delete dialog.dataset.lote;delete dialog.dataset.conferencia;
          next.disabled=true;baseline.disabled=true;
          msg.textContent=initial?'Carregando as tarifas WEB publicadas…':'Comparando as tarifas WEB publicadas…';
          const read=async tipo=>{
            const res=await fetch('/api/portal/rms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({tipo,hotel_id:hotel.id,baseline:selected})});
            const value=await res.json();
            if(!res.ok)throw Error(value.error||'Falha ao consultar as alterações.');
            return value;
          };
          try{
          let items=[];
          if(initial){
            const chave=(noite,grupo,room)=>JSON.stringify([noite,grupo,room]);
            const filtro=pendentes && new Set(pendentes.map(p=>chave(p.noite.split('/').reverse().join('-'),p.grupo,p.room)));
            const publication=await read('simulacao_publicada');
            if(!live())return;
            for(const day of publication.days){
              if(day.date<data.today)continue;
              for(const group of ['WEB Café','WEB MAP','WEB PC']){
                const tariff=day.tariffs?.[group];
                for(const [room,value] of Object.entries(tariff?.current||{})){
                  if(pending&&!channelPending(day.omnibeesConfirmations?.[group]?.[room],Math.round(value*100),tariff.adults?.[room]))continue;
                  if(value>0 && (!filtro || filtro.has(chave(day.date,group,room))))items.push({date:day.date,group,room,tariff,adults:tariff.adults?.[room]});
                }
              }
            }
          }else{
            const result=await read('omnibees_alteracoes_web');
            const {baselines,selected:active}=result;items=result.items;
            if(!live())return;
            baseline.replaceChildren();
            for(const [i,name] of baselines.entries()){
              const stamp=rmsPublicationDate(name).toLocaleString('pt-BR',{timeZone:'America/Bahia'});
              const beforeTest=baselines[i-1]?.includes('.teste-') && !name.includes('.teste-');
              const label=beforeTest?'Antes do ajuste de teste · ':name.includes('.teste-')?'Após o ajuste de teste · ':i===0?'Publicação anterior · ':'';
              baseline.append(new Option(label+stamp,name));
            }
            baseline.value=active;
          }
          let inputs=data;
          if(hotel.code!=='PLAZA' && items.some(i=>!i.adults))
            inputs={...data,hotelBases:indexBases(await read('bases_consultar'))};
          if(!live())return;
          const nights=[...new Set(items.map(i=>i.date))].sort();
          function updateSelection(){
            stopWaiting();
            delete dialog.dataset.lote;delete dialog.dataset.conferencia;
            next.disabled=true;
            const selected=new Set(Array.from(options.querySelectorAll('input:checked'),input=>input.value));
            if(!selected.size){
              msg.textContent=nights.length?'Selecione pelo menos uma noite.':pending?'Nenhuma pendência da Omnibees para envio.':initial?'Nenhuma tarifa WEB publicada para envio.':'Nenhuma alteração WEB em relação à publicação escolhida.';
              return;
            }
            try{
              const pedidos=items.filter(i=>selected.has(i.date)).map(i=>{
                const adults=i.adults||webAdults(inputs,hotel,i.date,i.group,i.room,i.tariff);
                if(!adults||adults[2]!==Math.round(i.tariff.current[i.room]*100)||!Object.values(adults).every(n=>Number.isSafeInteger(n)&&n>0))throw Error('Confira a grade por adulto de '+i.date+' · '+i.group+' · '+i.room+'.');
                const paxs=Object.keys(adults).map(Number);
                return {hotel:hotel.name,hotelId:hotel.id,room:i.room,somenteConferir:verify,revisarLimites:!!pendentes,grupo:i.group,noite:i.date.split('-').reverse().join('/'),
                  quarto:({standard:'STD',luxo:'Luxo',suite:'Suíte'})[i.room]||i.room,paxs,alvos:paxs.map(p=>adults[p])};
              });
              dialog.dataset[verify?'conferencia':'lote']=JSON.stringify(pedidos);
              next.disabled=false;
              msg.textContent='Noites selecionadas: '+selected.size+' · Combinações WEB de regime e categoria: '+pedidos.length+'.';
            }catch(error){msg.textContent=error.message;}
          }
          for(const night of nights){
            const label=document.createElement('label'),input=document.createElement('input');
            input.type='checkbox';input.value=night;label.style.display='block';
            if(pendentes||pending)input.checked=true;
            label.append(input,' '+night.split('-').reverse().join('/'));options.append(label);
          }
          if(initial&&nights.length){
            const month=el('omniMonth'),from=el('omniFrom'),to=el('omniTo');
            const months=[...new Set(nights.map(n=>n.slice(0,7)))];
            month.replaceChildren(...months.map(m=>new Option(m.slice(5)+'/'+m.slice(0,4),m)));
            for(const input of [from,to]){input.min=nights[0];input.max=nights.at(-1);input.value='';}
            const selectDates=match=>{
              for(const input of options.querySelectorAll('input'))if(match(input.value))input.checked=true;
              updateSelection();
            };
            el('omniAddMonth').onclick=()=>selectDates(n=>n.startsWith(month.value+'-'));
            el('omniAddRange').onclick=()=>{
              if(!from.value||!to.value||from.value>to.value||!from.validity.valid||!to.validity.valid){
                msg.textContent='Confira as datas inicial e final dentro do período publicado.';return;
              }
              if(!nights.some(n=>from.value<=n&&n<=to.value)){msg.textContent='Nenhuma tarifa WEB publicada neste intervalo.';return;}
              selectDates(n=>from.value<=n&&n<=to.value);
            };
            el('omniClear').onclick=()=>{
              for(const input of options.querySelectorAll('input:checked'))input.checked=false;
              updateSelection();
            };
            periods.hidden=false;
          }
          dates.hidden=!nights.length;
          options.onchange=updateSelection;
          updateSelection();
          next.onclick=()=>{
            stopWaiting();
            const summary=msg.textContent;
            msg.textContent='Aguardando confirmação da extensão…';
            next.disabled=true;
            // The extension closes this dialog after its background worker accepts the batch.
            // A startup error is instead written to the progress card behind the open dialog.
            const observer=new MutationObserver(()=>{
              if(live()&&!progress.hidden&&progressStatus.textContent){
                msg.textContent=progressStatus.textContent;
                stopWaiting();next.disabled=false;
              }
            });
            observer.observe(progressStatus,{childList:true,characterData:true,subtree:true});
            const timer=setTimeout(()=>{
              if(live()){
                msg.textContent='A extensão não confirmou o início deste lote. Confira se a versão 0.5.1 está ativa no Chrome, recarregue o painel e selecione o período novamente. '+summary;
                next.disabled=false;
              }
              stopWaiting();
            },8000);
            stopWaiting=()=>{observer.disconnect();clearTimeout(timer);stopWaiting=()=>{};};
          };
          }catch(error){if(live())msg.textContent=error.message;}
          finally{if(live())baseline.disabled=initial||!baseline.options.length;}
        }
        function close(){stopWaiting();dialog.onclose=null;}
        dialog.onclose=close;
        mode.onchange=()=>load();
        baseline.onchange=()=>load(baseline.value);
        await load();
      };
      const tabs=el('simpleGroups');tabs.replaceChildren();
      for(const label of [...groups,'Todos os grupos']) {const button=document.createElement('button');button.type='button';button.textContent=label;if(groups.includes(label))button.dataset.tariff=label.split(' ')[0];button.onclick=()=>{group=label;draw();};tabs.append(button);}
      const format=n=>Number.isFinite(n)?n.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}):'—';
      async function saveNight(day,change){
        const result=await request('ajustar_noite',{hotel_id:hotel.id,date:day.date,
          publication:published.publication,revision:day.management?.revision??0,...change});
        Object.assign(day,result);
        if(isCurrent())draw();
      }
      function editRate(day,g,room,label,field){
        const modal=el('rmsRateEdit'),input=el('rmsRateValue'),form=el('rmsRateForm');
        const auto=el('rmsRateAuto'),cancel=el('rmsRateCancel'),status=el('rmsRateMessage');
        const finalRate=field==='proposed';
        const edit=day.management?.[finalRate?'finalEdits':'edits']?.[g]?.[room];
        el('rmsRateTitle').textContent=finalRate?'Editar tarifa após oferta':'Editar tarifa após flutuação';
        el('rmsRateContext').textContent=[hotel.name,day.date.split('-').reverse().join('/'),g,label].join(' · ');
        const stamp=edit&&new Date(edit.at).toLocaleString('pt-BR',{timeZone:'America/Bahia'});
        el('rmsRateAudit').textContent=edit?'Última edição por '+edit.who+' em '+stamp+' (Bahia).':'';
        input.value=day.tariffs[g][field][room].toFixed(2).replace('.',',');
        status.textContent='';auto.hidden=!edit;cancel.onclick=()=>modal.close();
        let busy=false;
        modal.oncancel=e=>{if(busy)e.preventDefault();};
        async function commit(change){
          if(busy||!isCurrent())return;
          busy=true;for(const b of form.querySelectorAll('button,input'))b.disabled=true;
          try{await saveNight(day,{group:g,room,field,...change});modal.close();}
          catch(e){status.textContent=e.message;}
          finally{busy=false;for(const b of form.querySelectorAll('button,input'))b.disabled=false;}
        }
        form.onsubmit=e=>{
          e.preventDefault();
          const v=input.value.trim();
          if(!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(v)){
            status.textContent='Informe o preço em reais, por exemplo 1.253,50.';return;
          }
          const cents=Math.round(Number(v.replaceAll('.','').replace(',','.'))*100);
          if(!(cents>0&&cents<1e10)){status.textContent='Informe uma tarifa positiva válida.';return;}
          commit({action:'price',cents});
        };
        auto.onclick=()=>commit({action:'auto'});
        modal.showModal();input.focus();input.select();
      }
      function renderPrices(cell,values,formatter=format,editable){
        cell.classList.add('simple-prices');
        let keys=rooms;
        if(hotel.code==='TRANCOSO') keys=Object.keys(values);
        if(standardOnlyHotels.has(hotel.code)) keys=['standard'];
        if(!keys.length) {
          cell.textContent='—';
          return;
        }
        const prices=document.createElement('div');
        prices.className='simple-price-list';
        keys.forEach(key=>{
          const label=document.createElement('span'),price=document.createElement('strong');
          label.textContent=({standard:'STD',luxo:'Luxo',suite:'Suíte'})[key] || key;
          price.textContent=formatter(values[key]);
          prices.append(label,price);
          if(editable){
            prices.classList.add('with-rate-edit');
            const action=document.createElement('span');
            if(values[key]>0){
              const button=document.createElement('button');button.type='button';button.className='rate-pencil';
              button.textContent='✎';button.title=(editable.field==='proposed'?'Editar tarifa após oferta':'Editar tarifa após flutuação')+' · '+editable.group+' · '+label.textContent+' · '+editable.day.date;
              button.setAttribute('aria-label',button.title);
              button.onclick=()=>editRate(editable.day,editable.group,key,label.textContent,editable.field);
              action.append(button);
            }
            prices.append(action);
          }
        });
        cell.append(prices);
      }
      const confirmations = new Map();
      const updateTimes = new Map();
      const localDate = new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Bahia'});
      const channelsByTariff = {WEB:['Omnibees'],SITE:['DeskHotel'],NET:['Omnibees','CVC','Juniper']};
      const enabled = hotel.code==='PLAZA';
      const tracksDeskhotel=enabled || standardOnlyHotels.has(hotel.code) || hotel.code==='TRANCOSO';
      const failedStatus=new Set();
      const siteGroups = ['SITE Café','SITE MAP','SITE PC'];
      const channelKey = (g,room)=>(g==='SITE Café'?'':g.slice(5)+':')+normalize(room);
      const modal = el('deskhotelPreview');
      if (modal.open) modal.close();
      const categoryNames = {standard:'Standard',luxo:'Luxo',suite:'Suíte'};
      const categoryKeys = values => standardOnlyHotels.has(hotel.code) ? ['standard'] : Object.keys(values);
      const cellUpdates = new Map();
      function isConfirmed(date,key,price) {
        const read = confirmations.get(date)?.[key];
        return matchesDeskhotel(read,Math.round(price*100));
      }
      function matchesDeskhotel(read,cents){
        const target = [cents,cents,Math.round(cents*140/100),Math.round(cents*180/100)];
        return cents>0 && read?.length>0 && read.length<=4 && read.every((v,i)=>v===target[i]);
      }
      async function request(tipo,body) {
        const response=await fetch('/api/portal/rms',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({tipo,hotel:hotel.code,...body})});
        const result=await response.json();
        if (!response.ok) throw Error(result.error || 'Falha ao consultar o DeskHotel.');
        return result;
      }
      el('generalDeskhotel').onclick=()=>openDeskhotelGeneral({
        modal,hotels:data.hotels,today:data.today,request,siteGroups,channelKey,
        async resolveNights(selected,snapshot,start,end){
          const inRange=d=>d.date>=start && d.date<=end;
          if(snapshot?.tariffHorizon)return snapshot.days.filter(inRange);
          if(selected.code===hotel.code && isCurrent())return days.filter(inRange)
            .map(d=>({date:d.date,tariffs:Object.fromEntries(siteGroups.map(g=>[g,simulated(d,g)]))}));
          if(!snapshot)throw Error('Cálculo do hotel indisponível.');
          const read=tipo=>request(tipo,{hotel:selected.code,hotel_id:selected.id});
          const [offers,bases]=await Promise.all([read('ofertas_consultar'),selected.code==='PLAZA'?null:read('bases_consultar')]);
          const inputs={...data,offers:offers.ofertas.map(row=>row.detalhes),hotelBases:bases?indexBases(bases):null,
            saleTime:new Date().toLocaleTimeString('pt-BR',{timeZone:'America/Bahia',hour:'2-digit',minute:'2-digit'})};
          return tariffDays(inputs,selected,snapshot.days).filter(inRange).map(d=>d.tariffs?d:
            {...d,tariffs:Object.fromEntries(siteGroups.map(g=>[g,night(inputs,selected,d,g)]))});
        },
        panelStatus:(code,date)=>code===hotel.code && isCurrent()?confirmations.get(date):undefined,
        matchesDeskhotel,
        showStatus(code,date,prices,times){
          if(code!==hotel.code || !isCurrent())return;
          latestRead.set(date,Symbol());
          if(prices){
            confirmations.set(date,prices);
            updateTimes.set(date,times);
            failedStatus.delete(date);
          }else{
            confirmations.delete(date);
            failedStatus.add(date);
          }
          cellUpdates.get(date)?.();
        }
      });
      const latestRead=new Map();
      async function readStatus(first,last) {
        const requested=days.filter(day=>day.date>=first && day.date<=last);
        const token=Symbol();
        for(const day of requested)latestRead.set(day.date,token);
        let result;
        try{result=await request('deskhotel_status',{noite:first,fim:last});}
        catch(error){
          if(isCurrent())for(const day of requested){
            if(latestRead.get(day.date)!==token)continue;
            confirmations.delete(day.date);failedStatus.add(day.date);cellUpdates.get(day.date)?.();
          }
          throw error;
        }
        if (!isCurrent()) return;
        for (const day of requested) {
          if(latestRead.get(day.date)!==token)continue;
          failedStatus.delete(day.date);
          confirmations.set(day.date,result.confirmed[day.date] || {});
          updateTimes.set(day.date,result.updatedAt?.[day.date] || {});
          cellUpdates.get(day.date)?.();
        }
      }
      async function loadStatuses() {
        if (!tracksDeskhotel) return;
        for (let i=0;i<days.length && isCurrent();) {
          const first=days[i].date;
          let last=first;
          while(i<days.length && Date.parse(days[i].date)-Date.parse(first)<=30*86400000) last=days[i++].date;
          try { await readStatus(first,last); }
          catch { /* A falha desta consulta já está indicada nas noites afetadas. */ }
        }
      }
      const statusByNight=new Map();
      if(published){
        el('cvcProgress').onchange=()=>{
          if(!isCurrent())return;
          try{
            const receipt=JSON.parse(el('cvcProgress').dataset.confirmed||'null');
            if(receipt?.hotelId!==hotel.id)return;
            RmsCvcStatus.applyReceipt(days,hotel.id,receipt);
            for(const date of receipt.dates)for(const refresh of statusByNight.get(date)||[])refresh();
          }catch{/* Ignore malformed notifications; persisted confirmations reload with the RMS. */}
        };
        el('omniProgress').onchange=()=>{
          const raw=el('omniProgress').dataset.confirmed;
          if(!raw||!isCurrent())return;
          const r=JSON.parse(raw);
          if(r.hotel_id!==hotel.id)return;
          const day=days.find(d=>d.date===r.noite);if(!day)return;
          const records=day.omnibeesConfirmations??={};
          (records[r.grupo]??={})[r.quarto]={cents:r.adultos[2],adults:r.adultos,updatedAt:r.updatedAt};
          for(const refresh of statusByNight.get(day.date)||[])refresh();
        };
      }
      function draw(){
        statusByNight.clear();
        cellUpdates.clear();
        [...tabs.children].forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===group)));
        const chosen=group==='Todos os grupos'?groups:[group],table=el('nights');table.replaceChildren();
        const channels=group==='Todos os grupos'?['DeskHotel','Omnibees','CVC','Juniper']:channelsByTariff[group.split(' ')[0]];
        const head=table.createTHead().insertRow();
        head.appendChild(document.createElement('th')).textContent='Noite';
        head.appendChild(document.createElement('th')).textContent='Tx. Ocupação';
        const labels=['Tarifa anterior','Última Flutuação','Tarifa após flutuação','Oferta aplicada','Tarifa após oferta'];
        for(const g of chosen){
          for(const label of labels){
            const th=document.createElement('th'),title=document.createElement('span');
            title.className='simple-group-title';
            title.textContent=g;
            th.append(title,document.createTextNode(label));
            if(label==='Tarifa após flutuação'){
              // A extensão Tarifas Sueds 0.5.1 identifica esta coluna pelo texto do último nó.
              const legacyLabel=document.createElement('span');
              legacyLabel.hidden=true;
              legacyLabel.textContent='Vigente após flutuação';
              th.append(legacyLabel);
            }
            head.append(th);
          }
        }
        for(const channel of channels){
          const th=document.createElement('th'),title=document.createElement('span');
          title.className='simple-group-title';
          title.textContent=channel;
          th.append(title,document.createTextNode('Status canal'));
          head.append(th);
        }
        const body=table.createTBody();
        for(const day of days){
          const tr=body.insertRow();
          const dateCell=tr.insertCell(),dateLabel=day.date.split('-').reverse().join('/');
          dateCell.textContent=dateLabel;
          if(published?.tariffHorizon){
            const label=document.createElement('label'),box=document.createElement('input');
            label.className='night-lock';box.type='checkbox';box.checked=!!day.management?.locked;
            box.disabled=!published.canManage;box.setAttribute('aria-label','Não flutuar em '+dateLabel);
            box.onchange=async()=>{
              const locked=box.checked;box.disabled=true;
              try{await saveNight(day,{action:'lock',locked});}
              catch(e){box.checked=!locked;box.disabled=false;el('ratesStatus').textContent=e.message;}
            };
            label.append(box);dateCell.append(label);
          }
          const sitePrices=new Map();
          const webPrices=new Map();
          let nightPrices;
          const occupancyByRoom = hotel.code === 'PLAZA' ? plazaOccupancy(day) : null;
          const occupancyCell=tr.insertCell();
          if(occupancyByRoom){
            renderPrices(occupancyCell,occupancyByRoom,rate=>Number.isFinite(rate)?Math.round(rate)+'%':'—');
          }else{
            occupancyCell.textContent=Number.isFinite(day.rate)?Math.round(day.rate)+'%':'—';
          }
          for(const g of chosen){
            const n=simulated(day,g);
            nightPrices=n.proposed;
            if (siteGroups.includes(g)) sitePrices.set(g,n.proposed);
            if(g.startsWith('WEB '))webPrices.set(g,n.current);
            if(g.startsWith('NET ')){
              const web=g.replace('NET ','WEB ');
              if(!webPrices.has(web))webPrices.set(web,simulated(day,web)?.current || {});
            }
            renderPrices(tr.insertCell(),day.previousPrices?.[g]||{});
            const fluctuationCell=tr.insertCell();
            fluctuationCell.classList.add('simple-reason');
            if(typeof n.levelLabel==='object') renderPrices(fluctuationCell,n.levelLabel,String);
            else fluctuationCell.textContent=n.levelLabel;
            renderPrices(tr.insertCell(),n.current,format,published?.canManage?{day,group:g,field:'current'}:null);
            const offerCell=tr.insertCell();
            offerCell.classList.add('simple-reason');
            if(typeof n.offer==='object') renderPrices(offerCell,n.offer,String);
            else offerCell.textContent=n.offer;
            renderPrices(tr.insertCell(),n.proposed,format,published?.canManage?{day,group:g,field:'proposed'}:null);
          }
          for (const channel of channels) {
            const cell = tr.insertCell();
            const prices=nightPrices;
            const statuses=categoryKeys(prices).map(room=>{
              const line=document.createElement('div');
              line.title=(channel==='DeskHotel' && sitePrices.size?[...sitePrices.keys()].join(', ')+' · ':'')+(categoryNames[room] || room);
              line.className='channel-status';
              line.textContent='—';
              if(channel!=='DeskHotel'){
                const refresh=()=>{
                if(channel==='CVC'){
                  const result=RmsCvcStatus.status(hotel.id,day,chosen,room);
                  line.textContent=result.text+(result.updatedAt?' · '+localDate.format(new Date(result.updatedAt)):'');
                  line.title=result.title;return;
                }
                const records=channel==='Omnibees'?day.omnibeesConfirmations:day.channelConfirmations?.[channel];
                const priceGroups=channel==='Omnibees'?webPrices:new Map(chosen.filter(g=>g.startsWith('NET ')).map(g=>[g,simulated(day,g).proposed]));
                const dates=[];
                let changed=false;
                for(const [g,prices] of priceGroups){
                  const record=records?.[g]?.[room];
                  const cents=Math.round(prices[room]*100);
                  if(!Number.isSafeInteger(record?.cents) || !(cents>0))continue;
                  const expected=channel==='Omnibees'&&day.tariffs?.[g]?.adults?.[room];
                  if(channelPending(record,cents,expected))changed=true;
                  if(Number.isFinite(Date.parse(record.updatedAt)))dates.push(Date.parse(record.updatedAt));
                }
                if(changed || (dates.length && dates.length===priceGroups.size))
                  line.textContent=(changed?'Pendente':'OK')+(dates.length?' · '+localDate.format(Math.max(...dates)):'');
                };
                refresh();
                if(channel==='Omnibees'||channel==='CVC'){
                  if(!statusByNight.has(day.date))statusByNight.set(day.date,[]);
                  statusByNight.get(day.date).push(refresh);
                }
              }
              cell.append(line);
              return {room,line};
            });
            if(channel==='DeskHotel' && sitePrices.size && tracksDeskhotel){
              const refreshStatus=()=>{
                for(const {room,line} of statuses){
                  if(!confirmations.has(day.date)){
                    line.textContent=failedStatus.has(day.date)?'Consulta indisponível':'Conferindo…';
                    continue;
                  }
                  const ok=[...sitePrices].every(([g,prices])=>isConfirmed(day.date,channelKey(g,room),prices[room]));
                  const changed=[...sitePrices].some(([g,prices])=>prices[room]>0 && confirmations.get(day.date)[channelKey(g,room)]?.length &&
                    !isConfirmed(day.date,channelKey(g,room),prices[room]));
                  const stamp=[...sitePrices.keys()].map(g=>updateTimes.get(day.date)?.[channelKey(g,room)]).filter(Boolean).sort().at(-1);
                  line.textContent=ok?'OK':changed?'Pendente':'—';
                  if(stamp){
                    const prefix=changed?' · última atualização em ':' · ';
                    line.textContent+=prefix+localDate.format(new Date(stamp));
                  }
                }
              };
              cellUpdates.set(day.date,refreshStatus);
              refreshStatus();
            }
          }
        }
        refresh?.();
      }
      draw();
      void loadStatuses();
    }catch(error){if(isCurrent())el('hotelNote').textContent=error.message;}
  }
  return {show,night,project,groups,indexBases,tariffDays,plazaOccupancy,channelPending};
})(
  typeof plazaLevelComparison==='function'?plazaLevelComparison:require('./rms-levels').plazaLevelComparison,
  typeof plazaPrices==='function'?plazaPrices:require('./rms-plaza-tarifas').plazaPrices,
  typeof RmsTrancoso!=='undefined'?RmsTrancoso:require('./rms-trancoso')
);
if(typeof module!=='undefined')module.exports=RmsSimple;
