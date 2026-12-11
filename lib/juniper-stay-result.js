const {isActiveKpi, key, kpiHotelKey, date} = require('./integration-channel-matcher');

function juniperStayLookup(channel, kpi) {
  const codes = new Set(channel.records.concat(channel.cancelledRecords || []).map(row => key(row.code)));
  const byLocator = new Map();
  for (const row of kpi.records) {
    const locator = key(row.locator);
    const code = codes.has(locator) ? locator : locator.replace(/-\d+$/, '');
    if (!row.code || !row.hotel || !codes.has(code)) continue;
    if (!byLocator.has(code)) byLocator.set(code, []);
    byLocator.get(code).push(row);
  }
  return function resolve(row, allowCheckout = true) {
    const rows = byLocator.get(key(row.code)) || [];
    const origin = kpiHotelKey(row.hotel);
    const local = rows.filter(r => kpiHotelKey(r.hotel) === origin);
    if (local.some(r => key(r.status) === 'TRANSFERENCIA - OUT')) {
      const active = rows.filter(r => kpiHotelKey(r.hotel) !== origin && isActiveKpi(r));
      if (new Set(active.map(r => kpiHotelKey(r.hotel))).size === 1) {
        return evidence('transfer', active);
      }
    }
    if (allowCheckout) {
      const checkedOut = local.filter(r => {
        if (key(r.status) !== 'CHECK OUT') return false;
        try { return date(r.checkout) === date(row.checkout); } catch { return false; }
      });
      if (checkedOut.length) return evidence('checkout', checkedOut);
    }
    return null;
  };
}

function evidence(stayResult, rows) {
  const unique = new Map();
  for (const {hotel, code, locator, status, checkout} of rows) {
    unique.set(JSON.stringify([hotel,code,locator,status]), {hotel,code,locator,status,checkout});
  }
  return {stayResult, numberMismatch:false, matches:[...unique.values()]};
}

module.exports = {juniperStayLookup};
