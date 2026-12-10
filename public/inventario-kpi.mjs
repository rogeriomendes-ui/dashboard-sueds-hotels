import {somenteStandardCvc} from "./inventario-regra.mjs";
export const padrao = Object.freeze({omnibees:80,juniper:10,cvc:10});
export function percentuaisValidos(p) {
  return !!p && Object.keys(padrao).every(k=>Number.isInteger(p[k]) && p[k]>=0 && p[k]<=100);
}
export function linhasInventario(occupancy, config=padrao, canais) {
  if (!percentuaisValidos(config)) throw Error("Percentuais de inventário inválidos.");
  if (!Array.isArray(occupancy)) throw Error("Resposta do mapa de ocupação inválida.");
  const rows = [];
  for (const { hotel, days } of occupancy) {
    const percentuais=config.porHotel?.[hotel] ?? config;
    if (!percentuaisValidos(percentuais)) throw Error("Regra do hotel inválida.");
    const somenteStd=somenteStandardCvc(hotel,canais);
    for (const day of days) {
      const all = day.roomTypes || [];
      const types = somenteStd ? all.filter(type=>type.code==="STD") : all;
      const codes = new Set(types.map(type => type.code));
      const complete = types.length > 0 && codes.size === types.length &&
        types.every(type => Number.isInteger(type.available) && Number.isSafeInteger(type.apartments) && type.apartments >= 0 &&
          type.available <= type.apartments) &&
        (somenteStd || types.reduce((sum, type) => sum + type.apartments, 0) === day.apartments);
      const categoryAvailable = complete ? types.reduce((sum, type) => sum + type.available, 0) : null;
      const stamp = day.capturedAt || null;
      const status = !types.length ? "Sem captura por categoria" :
        !complete ? "Conferir totais e categorias" : !stamp ? "Captura sem horário" : "Captura disponível";
      for (const type of types.length ? types : [null]) {
        const distributable = complete ? Math.max(0, type.available) : 0;
        rows.push({ hotel, date: day.date, code: type?.code ?? null,
          capacity: type?.apartments ?? null, available: type?.available ?? null,
          percentualOmnibees:percentuais.omnibees,
          juniper: complete && stamp ? Math.floor(distributable * percentuais.juniper / 100) : null,
          cvc: complete && stamp ? Math.floor(distributable * percentuais.cvc / 100) : null,
          targetAvailable: complete && stamp ? Math.floor(distributable * percentuais.omnibees / 100) : null,
          targetOccupied: complete && stamp ? type.apartments - Math.floor(distributable * percentuais.omnibees / 100) : null,
          capturedAt: stamp, status,
          ...(!somenteStd && complete && categoryAvailable !== day.available ? {categoryAvailable,hotelAvailable:day.available} : {}) });
      }
    }
  }
  return rows;
}
export function indexarOmnibees(snapshot) {
  const { hotel, start, end, categories, observedOn } = snapshot;
  function parse(value) {
    const time = Date.parse(value + "T00:00:00Z");
    if (!Number.isFinite(time) || new Date(time).toISOString().slice(0,10) !== value) throw Error("Data inválida na captura.");
    return time;
  }
  const first = parse(start);
  const size = (parse(end) - first) / 86400000 + 1;
  parse(observedOn);
  if (!hotel || size < 1 || !Array.isArray(categories) || !categories.length) throw Error("Captura incompleta.");
  const values = new Map();
  for (const {code, available} of categories) {
    if (!code || values.has(code) || !Array.isArray(available) || available.length !== size ||
        !available.every(Number.isSafeInteger)) throw Error("Categoria duplicada ou saldo inválido na captura.");
    values.set(code, available);
  }
  return ({ hotel: kpiHotel, date, code }) => {
    if (hotel !== kpiHotel || date < start || date > end) return null;
    return values.get(code)?.[(parse(date) - first) / 86400000] ?? null;
  };
}
