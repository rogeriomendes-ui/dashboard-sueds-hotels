import { properties } from "./inventario-regra.mjs";
const form = document.querySelector("#periodo");
const result = document.querySelector("#resultado");
const codex = document.querySelector("#codex");
const retryCodex = document.querySelector("#entregar-codex");
const viewCodex = document.querySelector("#ver-codex");
const adopt = document.querySelector("#assumir");
const status = document.querySelector("#estado");
const progress = document.querySelector("#andamento");
const contagem=document.querySelector("#contagem-inventario");
const barra=contagem.querySelector("progress");
let execucao;
function contar(plans) {
  const canais=plans.canais;
  const noites=new Map();
  let omni=0, juniper=0, cvc=0;
  const rows=[];
  for(const plan of plans) {
    const datas=new Set(plan.dates);
    for(const row of plan.rows.filter(r=>datas.has(r.date)).sort((a,b)=>a.date.localeCompare(b.date))) {
      if(canais.includes("omnibees")) {
        const chave=plan.id+"/"+row.date;
        if(!noites.has(chave)) noites.set(chave,omni);
        omni++;
      }
      if(canais.includes("juniper") && hoteisJuniper.has(plan.hotel) && row.code==="STD") juniper++;
      if(canais.includes("cvc")) rows.push(row);
    }
  }
  if(rows.length) {
    delete contagem.dataset.cvc;
    contagem.dispatchEvent(new CustomEvent("inventario-contar-cvc",{detail:JSON.stringify(rows)}));
    if(!contagem.dataset.cvc) return null;
    cvc=Number(contagem.dataset.cvc);
  }
  return {noites,omni,total:omni+juniper+cvc,detalhes:[
    omni && "Omnibees: "+omni,juniper && "Juniper: "+juniper,cvc && "CVC: "+cvc
  ].filter(Boolean).join(" · ")};
}
function mostrarContagem(plano,feitos) {
  contagem.hidden=!plano?.total;
  if(contagem.hidden) return;
  barra.hidden=feitos===undefined;
  barra.max=plano.total;
  barra.value=feitos ?? 0;
  contagem.querySelector("strong").textContent=barra.hidden ? "Alterações previstas: "+plano.total :
    "Andamento: "+barra.value+" de "+plano.total;
  contagem.querySelector("span").textContent=plano.detalhes;
}
function iniciarContagem(plans) {
  execucao=plans?.contagem;
  mostrarContagem(execucao,0);
}
contagem.addEventListener("inventario-avanco",event=>{
  if(!execucao) return;
  const {id,date,quantidade,fim,cancelado}=JSON.parse(event.detail);
  if(cancelado) { execucao=null; return; }
  const inicio=date ? execucao.noites.get(id+"/"+date) : execucao.omni;
  if(fim) {
    mostrarContagem(execucao,execucao.total);
    execucao=null;
  } else if(Number.isInteger(inicio) && Number.isInteger(quantidade)) {
    mostrarContagem(execucao,Math.max(barra.value,inicio+quantidade));
  }
});
const endpoint = "/api/portal/inventario-pontual";
const hoteisJuniper=new Set(["SUEDS PLAZA","SUEDS CABRALIA","SUEDS PREMIUM","SUEDS SEGUNDO SOL"]);
const today = new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo"}).format(new Date());
const stamp = new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short",timeZone:"America/Sao_Paulo"});
const br = date => date.split("-").reverse().join("/");
let version = 0, preview, timer;
for (const input of form.querySelectorAll("input[type=date]")) input.value = input.min = today;
async function request(url, data) {
  const res = await fetch(url,data ? {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)} : {cache:"no-store"});
  const value = await res.json();
  if (!res.ok) throw Error(value.error || "Falha na comunicação com o Portal.");
  return value;
}
function invalidate() {
  if(!execucao) contagem.hidden=true;
  version++;
  preview = null;
  codex.hidden = true;
  result.replaceChildren();
  status.textContent = "";
}
function render(plan, canais) {
  const table = document.createElement("table");
  table.className = "occupancy-table";
  const cell = (row,tag,value) => { const el = document.createElement(tag); el.textContent = value ?? "—"; row.append(el); };
  const header = table.createTHead().insertRow();
  const columns=[];
  if(canais.includes("omnibees")) columns.push(["Disponíveis Omnibees","targetAvailable"],["Ocupados a lançar","targetOccupied"]);
  if(canais.includes("cvc")) columns.push(["Disponíveis CVC","cvc"]);
  if(canais.includes("juniper")) columns.push(["Disponíveis Juniper","juniper"]);
  for (const name of ["Noite","Apartamento","Capacidade","Disponíveis no KPI",...columns.map(([name])=>name),"Captura (Brasília)"]) cell(header,"th",name);
  const body = table.createTBody();
  for (const r of plan.rows) {
    const row = body.insertRow(), time = Date.parse(r.capturedAt);
    for (const value of [br(r.date),properties[plan.hotel]?.rooms[r.code] || r.code,r.capacity,r.available,...columns.map(([,key])=>r[key]),
      Number.isFinite(time)?stamp.format(time):null]) cell(row,"td",value);
  }
  const section = document.createElement("section");
  section.className = "occupancy-hotel occupancy-scroll";
  const title = document.createElement("h2");
  title.textContent = plan.hotel + " · " + br(plan.start) + " a " + br(plan.end);
  section.append(title);
  if (plan.issue) {
    const warning=document.createElement("p");
    warning.textContent=plan.issue;
    section.append(warning);
  }
  const differences=new Map(plan.rows.filter(row=>row.categoryAvailable!=null).map(row=>[row.date,row]));
  if (differences.size) {
    const warning=document.createElement("p");
    warning.setAttribute("role","status");
    const details=Array.from(differences.values(),row=>br(row.date)+" ("+row.categoryAvailable+" por categoria, "+(row.hotelAvailable ?? "—")+" no hotel)");
    warning.textContent="Divergência na disponibilidade: "+details.join("; ")+". O cálculo usa o saldo de cada categoria.";
    section.append(warning);
  }
  if (plan.skipped?.length) {
    const warning=document.createElement("p");
    warning.setAttribute("role","status");
    warning.textContent="Noites excluídas por divergência: "+plan.skipped.map(br).join(", ")+
      ". Noites válidas para envio: "+(plan.issue ? 0 : plan.dates.length)+".";
    section.append(warning);
  }
  section.append(table);
  result.append(section);
}
form.addEventListener("input",invalidate);
form.addEventListener("submit",async event => {
  event.preventDefault(); invalidate();
  const current = version;
  const fields = new FormData(form);
  const hotels = fields.getAll("hotel");
  if (!hotels.length) {
    status.textContent="Selecione pelo menos um hotel.";
    form.querySelector('input[name="hotel"]')?.focus();
    return;
  }
  const canais=fields.getAll("canal");
  if (!canais.length) {
    status.textContent="Selecione pelo menos um canal.";
    form.querySelector('[name="canal"]').focus();
    return;
  }
  const scope = {start:fields.get("start"),end:fields.get("end"),canais};
  if (scope.end < scope.start) { status.textContent="Confira as datas do período."; return; }
  status.textContent="Preparando prévia da captura do Portal…";
  try {
    const results = await Promise.allSettled(hotels.map(hotel=>request(endpoint,{action:"preview",...scope,hotel})));
    if (current !== version) return;
    const plans=results.map((entry,index)=>entry.status==="fulfilled"?entry.value:
      {...scope,hotel:hotels[index],rows:[],issue:entry.reason.message});
    plans.forEach(plan=>render(plan,canais));
    const omni=canais.includes("omnibees");
    preview=plans.filter(plan=>plan.canSend && !plan.issue && (omni ? plan.id : canais.includes("cvc") || hoteisJuniper.has(plan.hotel)));
    const juniper=preview.filter(plan=>hoteisJuniper.has(plan.hotel));
    const etapas=["omnibees","juniper","cvc"].filter(c=>canais.includes(c) && (c!=="juniper" || juniper.length));
    const nomes={omnibees:"Omnibees",juniper:"Juniper",cvc:"CVC"};
    codex.hidden=!preview.length;
    codex.disabled=false;
    codex.textContent="Confirmar e iniciar "+etapas.map(c=>nomes[c]).join(" → ");
    status.textContent=omni ? "Hotéis prontos na Omnibees: "+preview.length+" de "+plans.length+". " : "";
    if(canais.includes("juniper")) {
      status.textContent+="Juniper · Standard: "+(juniper.map(p=>p.hotel).join(", ") || "nenhum hotel pronto")+". ";
      const fora=hotels.filter(h=>!hoteisJuniper.has(h));
      if(fora.length) status.textContent+="Sem cadastro Juniper: "+fora.join(", ")+". ";
    }
    if(canais.includes("cvc")) status.textContent+="Hotéis prontos na CVC: "+preview.map(p=>p.hotel).join(", ")+". ";
    preview.canais=etapas;
    preview.contagem=contar(preview);
    if(!execucao) mostrarContagem(preview.contagem);
    if(preview.length && !preview.contagem) status.textContent+="Atualize a extensão para ver a contagem da CVC.";
  } catch (e) { if(current===version) status.textContent=e.message; }
});
async function track(id) {
  clearTimeout(timer);
  sessionStorage.setItem("inventario.ultimo",id);
  adopt.hidden=true;
  try {
    const j=await request(endpoint+"?id="+encodeURIComponent(id));
    if (String(id)!==sessionStorage.getItem("inventario.ultimo")) return;
    const labels={queued:"Aguardando o robô do notebook",running:"Em execução",assisted:"Abra a extensão Inventário Sueds nesta aba e carregue o pedido.",finish:"Conferido na Omnibees",failed:"Interrompido",
      codex_pendente:"Aguardando a extensão Ocupação Omnibees",codex_ativo:"Gravação em andamento",codex_salvo:"Gravação confirmada na Omnibees"};
    progress.textContent="Pedido "+j.id+" · "+j.hotel+" · "+br(j.start)+" a "+br(j.end)+" · "+(labels[j.state]||j.state)+" · "+j.done+(j.mode==="codex"?" noite(s) gravada(s). ":" noite(s) conferida(s). ")+(j.message||"");
    retryCodex.hidden=j.state!=="codex_pendente" || Boolean(document.querySelector("#execucao-inventario"));
    retryCodex.dataset.id=j.id;
    viewCodex.hidden=j.mode!=="codex";
    viewCodex.href="/pedido-inventario-codex.html?id="+encodeURIComponent(j.id);
    adopt.hidden=j.state!=="queued" || j.start!==j.end;
    adopt.dataset.id=j.id;
    if (!["running","queued","assisted","codex_pendente","codex_ativo"].includes(j.state)) return;
  } catch (e) {
    if (String(id)!==sessionStorage.getItem("inventario.ultimo")) return;
    progress.textContent="Tentando consultar o andamento. "+e.message;
  }
  timer=setTimeout(()=>track(id),6000);
}
async function abrirNaExtensao(id,plans) {
  codex.disabled=retryCodex.disabled=true;
  let confirmado=false;
  try {
    if (plans && preview!==plans) return;
    if (document.documentElement.dataset.inventarioDireto!=="1") throw Error("Recarregue a extensão 1.8.1 e esta página para iniciar pelo Portal.");
    if (document.querySelector("#execucao-inventario")) throw Error("Já existe uma execução aberta nesta página.");
    const extras=plans?.canais?.filter(c=>c!=="omnibees") || [];
    let lote=null;
    if(extras.length) {
      if(!document.documentElement.hasAttribute("data-inventario-sequencial")) throw Error("Recarregue a extensão 1.8.0 e a página do inventário.");
      if(extras.includes("cvc") && document.documentElement.dataset.inventarioCvcHistorico!=="1") throw Error("Recarregue a extensão 1.10.15 e esta página para iniciar a CVC.");
      if(extras.includes("juniper") && document.documentElement.dataset.inventarioJuniperHoteis!=="1") throw Error("Recarregue a extensão 1.10.0 e a página do Portal para iniciar a Juniper.");
      const rows=plans.filter(p=>extras.includes("cvc") || hoteisJuniper.has(p.hotel)).flatMap(p=>
        p.rows.filter(r=>p.dates.includes(r.date)).map(({code,date,available,juniper,cvc})=>({hotel:p.hotel,code,date,available,juniper,cvc})));
      if(!rows.length) throw Error("Não há noites válidas na prévia.");
      lote={key:crypto.randomUUID(),ids:plans.map(p=>p.id).filter(Boolean),extras,rows,juniperMulti:extras.includes("juniper")};
    }
    if(lote && !lote.ids.length) {
      clearTimeout(timer);
      sessionStorage.removeItem("inventario.ultimo");
      progress.textContent="";
      viewCodex.hidden=retryCodex.hidden=adopt.hidden=true;
      sessionStorage.setItem("inventario.canais",JSON.stringify(lote));
      iniciarContagem(plans);
      document.dispatchEvent(new Event("inventario-iniciar-canais"));
      codex.hidden=true;
      return;
    }
    const job=await request(endpoint,{action:"confirmarCodex",id});
    confirmado=true;
    sessionStorage.setItem("inventario.ultimo",id);
    if (plans && plans===preview) {
      if(lote) sessionStorage.setItem("inventario.canais",JSON.stringify(lote));
      else sessionStorage.removeItem("inventario.canais");
      codex.hidden=true;
      sessionStorage.setItem("inventario.lote",JSON.stringify(plans.map(plan=>plan.id)));
    } else if (plans) {
      status.textContent="A seleção mudou. Gere uma nova prévia para o período escolhido.";
      return;
    }
    const destino="/pedido-inventario-codex.html?id="+encodeURIComponent(job.id)+"#abrir-extensao";
    sessionStorage.setItem("inventario.inicioConfirmado",JSON.stringify({id:String(job.id),expiresAt:Date.now()+60000}));
    const frame=document.createElement("iframe");
    frame.id="execucao-inventario";
    frame.tabIndex=-1;
    frame.setAttribute("aria-hidden","true");
    frame.title="Execução do pedido "+job.id;
    frame.style.cssText="position:absolute;left:-10000px;width:800px;height:600px;border:0;pointer-events:none";
    frame.src=destino;
    iniciarContagem(plans);
    document.body.append(frame);
    status.textContent="Pedido "+job.id+" confirmado. Mantenha esta tela aberta durante a atualização.";
  } catch(e) {
    status.textContent=confirmado ? "Pedido confirmado. "+e.message+" Consulte o andamento deste mesmo pedido." : e.message;
  } finally {
    if (confirmado || !plans) await track(id);
    if (!plans || plans===preview) codex.disabled=false;
    retryCodex.disabled=false;
  }
}
codex.addEventListener("click",()=>{if (preview?.length && !codex.disabled) abrirNaExtensao(preview[0].id,preview);});
retryCodex.addEventListener("click",()=>abrirNaExtensao(Number(retryCodex.dataset.id)));
adopt.addEventListener("click",async () => {
  const id=Number(adopt.dataset.id);
  if (!id || !window.confirm("Retirar o pedido "+id+" da fila do robô dedicado e ajustar manualmente na Omnibees?")) return;
  adopt.disabled=true;
  try {
    const job=await request(endpoint,{action:"confirmarAssistido",id});
    await track(job.id);
  } catch(e) {status.textContent=e.message;}
  finally {adopt.disabled=false;}
});
const last=sessionStorage.getItem("inventario.ultimo");
const configForm=document.querySelector("#percentuais");
const configStatus=document.querySelector("#config-estado");
const escopo=configForm.querySelector("#regra-hotel");
const modo=configForm.querySelector("#regra-modo");
const canaisConfig=["omnibees","juniper","cvc"];
let savedPercentuais, podeEditar=false, salvando=false;
function mostrarRegra(trocaHotel=true) {
  const hotel=escopo.value;
  const propria=savedPercentuais.porHotel?.[hotel];
  if(trocaHotel) modo.value=propria ? "propria" : "geral";
  document.querySelector("#regra-modo-label").hidden=!hotel;
  const herda=hotel && modo.value==="geral";
  const regra=(!herda && propria) || savedPercentuais;
  for(const canal of canaisConfig) {
    configForm.elements[canal].value=regra[canal];
    configForm.elements[canal].disabled=!podeEditar || Boolean(herda);
  }
  escopo.disabled=salvando;
  modo.disabled=!podeEditar || salvando;
  configForm.querySelector("button").disabled=!podeEditar || salvando;
}
escopo.onchange=()=>{configStatus.textContent=""; mostrarRegra();};
modo.onchange=()=>mostrarRegra(false);
configForm.onsubmit=async event=>{
  event.preventDefault();
  const hotel=escopo.value;
  const values=hotel && modo.value==="geral" ? null : Object.fromEntries(canaisConfig.map(k=>[k,Number(configForm.elements[k].value)]));
  const anterior=hotel ? savedPercentuais.porHotel?.[hotel] ?? null : savedPercentuais;
  salvando=true;
  for(const control of configForm.elements) control.disabled=true;
  try {
    savedPercentuais=await request(endpoint,{action:"salvarPercentuais",hotel,percentuais:values,anterior});
    invalidate();
    configStatus.textContent="Percentuais salvos para novas prévias e execuções.";
  } catch(e) {configStatus.textContent=e.message;}
  finally {salvando=false; mostrarRegra();}
};
request(last ? endpoint : endpoint+"?retomar=inventario").then(({hotels,pendingId,percentuais,porHotel={},canSend})=>{
  savedPercentuais={...percentuais,porHotel};
  podeEditar=canSend;
  for(const hotel of hotels) escopo.add(new Option(properties[hotel]?.name || hotel,hotel));
  mostrarRegra();
  document.querySelector("#distribuicao").hidden=false;
  const group = document.querySelector("#hoteis");
  for (const hotel of hotels) {
    const label = document.createElement("label");
    label.className = "availability-filter";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.name = "hotel";
    checkbox.value = hotel;
    label.append(checkbox, hotel);
    group.append(label);
  }
  if (pendingId && !sessionStorage.getItem("inventario.ultimo")) track(pendingId);
}).catch(e=>status.textContent=e.message);
if(last) track(last);
