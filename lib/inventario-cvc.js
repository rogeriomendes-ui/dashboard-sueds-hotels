const { randomUUID } = require("node:crypto");
const fail = (status, message) => Object.assign(new Error(message), {status});
const conflict = () => fail(409, "Outro envio alterou o histórico da CVC. Retome o lote para recalcular as diferenças.");

async function historicoCvc({body, table, properties, validPeriod, owner}) {
  const {op, hotel, month, group, token} = body;
  const day = month + "-01";
  if (!Object.hasOwn(properties, hotel) || !properties[hotel] || !validPeriod(day, day))
    throw fail(400, "Hotel ou mês inválido.");
  const source = "inventario_cvc_saldos_v1/" + hotel;
  const {data:row, error} = await table().select("id,payload").eq("source",source).eq("period_date",day).maybeSingle();
  if (error) throw fail(503,"Falha ao consultar o histórico da CVC.");
  const state = row?.payload ?? {balances:{},revision:null};
  const currentRevision = row ? state.revision : "initial";
  const busy = () => fail(409,"Há uma reserva ativa de allotment para este hotel e mês. Aguarde sua conclusão.");
  const active = state.pending && state.pending.expires > Date.now();
  if (op === "consultar") {
    if (active) throw busy();
    const balances = {...state.balances};
    for (const key of state.uncertain || []) delete balances[key];
    return {revision:currentRevision, balances};
  }
  const revision = randomUUID();
  const next = {...state, revision};
  if (op === "preparar") {
    if (active) throw busy();
    if (body.revision !== currentRevision && !(body.revision === null && !row)) throw conflict();
    const {room, rates, periods, target} = group || {};
    const label = s => typeof s === "string" && s.trim().length && s.length <= 100;
    const rooms = group?.rooms ?? [room];
    const targets = group?.targets;
    const validTarget = n => Number.isSafeInteger(n) && n >= 0;
    const keys = [];
    let cellTargets;
    if (Array.isArray(group?.cells)) {
      if (!group.cells.length || group.cells.length > 300) throw fail(400,"Grade inválida.");
      cellTargets = {};
      for (const cell of group.cells) {
        if (!cell || typeof cell.date !== "string" || !cell.date.startsWith(month+"-") ||
            !validPeriod(cell.date,cell.date) || !label(cell.rate) || !label(cell.room) || !validTarget(cell.target))
          throw fail(400,"Célula de inventário inválida.");
        const key = JSON.stringify([cell.date,cell.room,cell.rate]);
        if (Object.hasOwn(cellTargets,key)) throw fail(400,"Célula duplicada.");
        keys.push(key);
        cellTargets[key] = cell.target;
      }
    } else {
      if (!Array.isArray(rooms) || !rooms.length || rooms.length > 20 || !rooms.every(label) ||
          new Set(rooms).size !== rooms.length || (targets === undefined ? !validTarget(target) :
            !targets || typeof targets !== "object" || Array.isArray(targets) || target !== undefined ||
            Object.keys(targets).length !== rooms.length || !rooms.every(r => Object.hasOwn(targets,r) && validTarget(targets[r]))) ||
          !Array.isArray(rates) || !rates.length || rates.length > 20 || !rates.every(label) ||
          !Array.isArray(periods) || !periods.length || periods.length > 8)
        throw fail(400,"Grupo de allotment inválido.");
      for (const p of periods) {
        if (!p || !validPeriod(p.start,p.end) || !p.start.startsWith(month+"-") || !p.end.startsWith(month+"-"))
          throw fail(400,"Período de allotment inválido.");
        for (let d=Number(p.start.slice(-2)); d<=Number(p.end.slice(-2)); d++)
          for (const room of rooms) for (const rate of rates) keys.push(JSON.stringify([month+"-"+String(d).padStart(2,"0"),room,rate]));
      }
    }
    // An interrupted submission leaves these balances unknown until a successful retry.
    next.uncertain = [...new Set([...(state.uncertain || []), ...keys])];
    next.pending = {keys,...(cellTargets ? {cellTargets} : targets ? {targets} : {target}),token:revision,owner,expires:Date.now()+15*60000};
  } else if (op === "confirmar" || op === "liberar") {
    if (!state.pending || state.pending.token !== token || state.pending.owner !== owner) throw fail(409,"A reserva deste grupo não corresponde ao envio.");
    if (op === "confirmar") {
      const confirmed = new Set(state.pending.keys);
      for (const key of confirmed) next.balances[key] = state.pending.cellTargets ? state.pending.cellTargets[key] : state.pending.targets ? state.pending.targets[JSON.parse(key)[1]] : state.pending.target;
      next.uncertain = next.uncertain.filter(key => !confirmed.has(key));
    }
    delete next.pending;
  } else throw fail(400,"Operação CVC inválida.");
  const write = row ? table().update({payload:next}).eq("id",row.id).eq("payload->>revision",state.revision)
    : table().insert({source,period_date:day,period_month:month,payload:next});
  const saved = await write.select("id").maybeSingle();
  if (saved.error?.code === "23505") throw fail(409,"Já existe um registro para a chave de gravação do histórico da CVC (" + (saved.error.message.match(/constraint "([a-z0-9_]+)"/i)?.[1] || "chave única") + ").");
  if (saved.error) throw fail(503,"Falha ao registrar o histórico da CVC.");
  if (!saved.data) throw fail(409,"A gravação do histórico não retornou o registro esperado (" + op + ").");
  return {revision};
}
module.exports = {historicoCvc};
