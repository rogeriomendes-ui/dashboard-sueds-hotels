(function () {
  "use strict";
  const byId = (id) => document.getElementById(id);
  const form = byId("filterForm"), start = byId("startDate"), end = byId("endDate"), hotel = byId("hotelFilter"), lowAvailabilityOnly = byId("lowAvailabilityOnly");
  const content = byId("dashboardContent"), map = byId("occupancyMap"), loading = byId("loadingState"), error = byId("errorNotice");
  const integer = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
  const month = new Intl.DateTimeFormat("pt-BR", { month: "short", timeZone: "UTC" });
  const weekday = new Intl.DateTimeFormat("pt-BR", { weekday: "short", timeZone: "UTC" });
  const date = (value) => new Date(`${value}T12:00:00Z`);
  const safe = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
  const displayNumber = (value) => value == null ? "—" : integer.format(value);
  const availabilityFilters = [lowAvailabilityOnly, byId('channelEmptyOnly'), byId('channelOpenOnly')];
  function matchesAvailability(day) {
    if (!availabilityFilters.some(input => input.checked)) return true;
    if (day.available == null) return false;
    const channels = [day.channels?.omnibees?.available, day.channels?.juniper?.available, day.channels?.cvc?.available];
    return lowAvailabilityOnly.checked && day.available <= 5
      || byId('channelEmptyOnly').checked && day.available > 3 && channels.some(value => value === 0)
      || byId('channelOpenOnly').checked && day.available < 5 && channels.some(value => Number.isFinite(value) && value > 0);
  }

  const roomAliases = new Map([
    ['STANDARD', 'STD'], ['SUITE STANDARD', 'STD'], ['LUXO', 'LX'], ['SUITE MASTER', 'MAS'],
    ['SUITE JUNIOR', 'JNR'], ['SUITE DELUXE', 'DLX'], ['SUITE DELUXE QUADRUPLA', 'QDL']
  ]);
  function highlightExcess(cell, channel, kpi) {
    if (Number.isSafeInteger(channel) && channel > 0 && Number.isSafeInteger(kpi) && channel > kpi) {
      cell.classList.add('channel-risk');
      cell.title += ' · Acima da disponibilidade no KPI: ' + kpi;
    }
  }

  function render(hotels) {
    hotels = hotels.map((item) => ({ ...item, days: (item.days || []).filter(matchesAvailability) })).filter((item) => item.days.length);
    if (!hotels.length || !hotels.some((item) => item.days?.some((day) => day.available != null || day.channels?.omnibees || day.channels?.juniper || day.channels?.cvc))) { map.textContent = availabilityFilters.some(input => input.checked) ? 'Nenhuma data atende aos filtros selecionados.' : 'Sem dados de ocupação do KPI para este período.'; return; }
    map.innerHTML = hotels.map((item) => {
      const days = item.days || [];
      const cells = (get, css = "") => days.map((day) => `<td class="${typeof css === "function" ? css(day) : css}">${safe(get(day))}</td>`).join("");
      const categories = [...new Set(days.flatMap((day) => (day.roomTypes || []).map((type) => type.code)))];
      const names = new Map([["STD", "Standard"], ["LX", "Luxo"], ["MAS", "Suíte"]]);
      const detailRows = (label, metric, format = type => displayNumber(type?.[metric])) => categories.map((code) =>
        `<tr class="occupancy-detail" data-metric="${metric}"><th scope="row" class="occupancy-row-label" title="${safe(names.get(code) || code)}">${label} · ${safe(code)}</th>${
          cells((day) => format(day.roomTypes?.find((type) => type.code === code)))
        }</tr>`
      ).join("");
      const roomRate = type => Number.isFinite(type?.occupied) && type.apartments > 0
        ? integer.format(type.occupied / type.apartments * 100) + '%' : '—';
      return `<article class="occupancy-hotel"><h2>${safe(item.hotel)} · ${integer.format(item.apartments)} apartamentos</h2><div class="occupancy-scroll"><table class="occupancy-table"><thead><tr><th class="occupancy-row-label">Mês</th>${days.map((day) => `<th class="occupancy-month">${safe(month.format(date(day.date)).replace(".", "").slice(0, 3))}</th>`).join("")}</tr><tr><th class="occupancy-row-label">Dia</th>${days.map((day) => `<th class="occupancy-day"><b>${safe(day.date.slice(8))}</b><small>${safe(weekday.format(date(day.date)).replace(".", ""))}</small></th>`).join("")}</tr></thead><tbody>${detailRows("UHs", "apartments")}${detailRows("Ocup.", "occupied")}${detailRows("Disp.", "available")}<tr data-metric="summary"><th class="occupancy-row-label">UHs</th>${cells((day) => displayNumber(day.apartments))}</tr><tr data-metric="summary"><th class="occupancy-row-label">Manutenção</th>${cells((day) => displayNumber(day.maintenance))}</tr><tr data-metric="summary"><th class="occupancy-row-label">Ocupados</th>${cells((day) => displayNumber(day.occupied))}</tr><tr><th class="occupancy-row-label">Disponíveis</th>${cells((day) => displayNumber(day.available), (day) => day.available == null ? "" : day.available < 0 ? "occupancy-over" : day.available <= 3 ? "occupancy-low" : "")}</tr>${detailRows('Ocup. %', 'roomRate', roomRate)}<tr><th class="occupancy-row-label">Ocupação</th>${cells((day) => day.rate == null ? "—" : `${integer.format(day.rate)}%`, "occupancy-rate")}</tr></tbody></table></div></article>`;
    }).join("");
    map.querySelectorAll('.occupancy-hotel').forEach((article, index) => {
      const days = hotels[index].days;
      for (const [metric, label] of [['apartments', 'UHs'], ['occupied', 'Ocupados'], ['available', 'Disp.'], ['summary', 'Resumo de UHs'], ['roomRate', 'Ocupação por tipo']]) {
        const rows = article.querySelectorAll(`tr[data-metric="${metric}"]`);
        if (!rows.length) continue;
        const header = document.createElement('tr');
        const cell = document.createElement('th');
        cell.className = 'occupancy-row-label';
        const toggle = document.createElement('button');
        toggle.type = 'button';
        const setExpanded = expanded => {
          toggle.textContent = expanded ? '−' : '+';
          toggle.setAttribute('aria-expanded', String(expanded));
          toggle.setAttribute('aria-label', `${expanded ? 'Retrair' : 'Expandir'} ${label} de ${hotels[index].hotel}`);
          rows.forEach(row => { row.hidden = !expanded; });
        };
        setExpanded(metric === 'available');
        toggle.addEventListener('click', () => setExpanded(toggle.getAttribute('aria-expanded') === 'false'));
        cell.append(toggle, ' ' + label);
        header.append(cell);
        for (const day of days) {
          const total = header.insertCell();
          if (metric === 'roomRate') {
            total.textContent = day.rate == null ? '—' : `${integer.format(day.rate)}%`;
          } else {
            total.textContent = displayNumber(day[metric === 'summary' ? 'apartments' : metric]);
          }
        }
        rows[0].before(header);
      }
      const excluded = name => /^(?:concorrencia|reacomodacao)\b/i.test(String(name).trim().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
      const rateNames = [...new Set(days.flatMap(day => (day.channels?.cvc?.rates || []).map(rate => rate.name)))].filter(name => !excluded(name));
      const roomNames = [...new Set(days.flatMap(day => Object.keys(day.channels?.cvc?.physicalRooms || {})))];
      const detailRowsCvc = [];
      const summaryRows = [];
      const summaryCategories = ['Luxo', 'Standard', 'Suíte Master'];
      const ratesByDay = days.map(day => (day.channels?.cvc?.rates || []).filter(rate => !excluded(rate.name)));
      const uniform = rateNames.length > 0 && ratesByDay.every(rates => !rates.length || (
        rates.length === rateNames.length && rates.every(rate =>
          Object.keys(rate.rooms || {}).length === summaryCategories.length &&
          summaryCategories.every(category => Number.isSafeInteger(rate.rooms[category]) &&
            rate.rooms[category] === rates[0].rooms?.[category]))
      ));
      const tariffToggle = document.createElement('button');
      tariffToggle.type = 'button';
      const showTariffs = expanded => {
        tariffToggle.textContent = expanded ? '−' : '+';
        tariffToggle.setAttribute('aria-expanded', String(expanded));
        tariffToggle.setAttribute('aria-label', (expanded ? 'Recolher' : 'Expandir') + ' tarifas CVC de ' + hotels[index].hotel);
        detailRowsCvc.forEach(row => { row.hidden = !expanded; });
      };
      tariffToggle.addEventListener('click', () => showTariffs(tariffToggle.getAttribute('aria-expanded') === 'false'));
      for (const [source, label] of [['omnibees', 'Omnibees'], ['juniper', 'Azul / Juniper'], ['cvc', 'Inventário · CVC']]) {
        const tr = document.createElement('tr'); tr.className = source === 'omnibees' ? 'channel-row channel-first' : 'channel-row';
        const th = document.createElement('th'); th.className = 'occupancy-row-label'; th.textContent = label; tr.append(th);
        for (const day of hotels[index].days || []) {
          const td = document.createElement('td'), reading = day.channels?.[source];
          if (source === 'cvc') {
            if (reading?.rates?.some(rate => !excluded(rate.name))) {
              const arrow = document.createElement('button');
              arrow.type = 'button';
              arrow.className = 'cvc-arrow';
              td.append(arrow);
            } else td.textContent = '—';
            tr.append(td);
            continue;
          }
          td.textContent = displayNumber(reading?.available);
          if (Number.isSafeInteger(reading?.available)) {
            td.title = `${label} · ${day.date} · Disponíveis: ${reading.available}` + (reading.stopSales ? ` · SS em ${reading.stopSales} categoria(s); cupo original: ${reading.rawAvailable}.` : '');
            if (reading.stopSales && reading.available === 0) { const ss = document.createElement('small'); ss.textContent = ' SS'; td.append(ss); }
            highlightExcess(td, reading.available, day.available);
            if (day.available > 3 && reading.available === 0) td.className = 'channel-empty';
          } else td.title = 'Sem captura do canal para este hotel/data.';
          tr.append(td);
        }
        if (source === 'cvc' && rateNames.length) {
          const toggle = document.createElement('button');
          toggle.type = 'button';
          const arrows = [...tr.querySelectorAll('.cvc-arrow')];
          const setExpanded = expanded => {
            for (const arrow of arrows) {
              arrow.textContent = expanded ? '↑' : '↓';
              arrow.title = (expanded ? 'Recolher' : 'Ver') + ' tarifas e categorias da CVC · ' + hotels[index].hotel;
              arrow.setAttribute('aria-label', arrow.title);
              arrow.setAttribute('aria-expanded', String(expanded));
            }
            toggle.textContent = expanded ? '−' : '+';
            toggle.setAttribute('aria-expanded', String(expanded));
            toggle.setAttribute('aria-label', (expanded ? 'Retrair' : 'Expandir') + ' categorias e tarifários CVC de ' + hotels[index].hotel);
            summaryRows.forEach(row => { row.hidden = !expanded; });
            showTariffs(expanded && !uniform);
          };
          setExpanded(false);
          toggle.addEventListener('click', () => setExpanded(toggle.getAttribute('aria-expanded') === 'false'));
          arrows.forEach(arrow => arrow.addEventListener('click', () => toggle.click()));
          th.prepend(toggle, ' ');
        }
        article.querySelector('tbody').append(tr);
        if (source !== 'cvc') {
          const readings = days.map(day => day.channels?.[source]?.rooms);
          const names = [...new Set(readings.flatMap(rooms => Object.keys(rooms || {})))];
          if (!names.length) continue;
          const details = names.map(name => {
            const row = article.querySelector('tbody').insertRow();
            row.className = 'channel-row';
            row.hidden = true;
            const heading = document.createElement('th');
            heading.scope = 'row';
            heading.className = 'occupancy-row-label';
            heading.textContent = name;
            row.append(heading);
            for (const rooms of readings) {
              row.insertCell().textContent = displayNumber(rooms && Object.hasOwn(rooms, name) ? rooms[name] : null);
            }
            return row;
          });
          const toggle = document.createElement('button');
          toggle.type = 'button';
          const setExpanded = expanded => {
            toggle.textContent = expanded ? '−' : '+';
            toggle.setAttribute('aria-expanded', String(expanded));
            toggle.setAttribute('aria-label', (expanded ? 'Recolher' : 'Expandir') + ' categorias de ' + label + ' · ' + hotels[index].hotel);
            details.forEach(row => { row.hidden = !expanded; });
          };
          setExpanded(false);
          toggle.addEventListener('click', () => setExpanded(toggle.getAttribute('aria-expanded') === 'false'));
          th.prepend(toggle, ' ');
        }
      }
      for (const name of (uniform ? [null, ...rateNames] : rateNames)) {
        const summary = name === null;
        const tariffDays = ratesByDay.map(rates => summary ? rates[0] : rates.find(rate => rate.name === name));
        const categories = summary ? summaryCategories : roomNames.filter(room => tariffDays.some(rate => Object.hasOwn(rate?.rooms || {}, room)));
        const tbody = article.querySelector('tbody');
        if (!summary) {
          const headingRow = tbody.insertRow();
          headingRow.hidden = true;
          headingRow.className = 'cvc-rate-heading';
          const heading = document.createElement('th');
          heading.className = 'occupancy-row-label';
          heading.textContent = name;
          headingRow.append(heading);
          headingRow.insertCell().colSpan = days.length;
          detailRowsCvc.push(headingRow);
        }
        for (const category of categories) {
          const roomName = category.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim().replace(/^APARTAMENTO\s+/, '');
          const code = roomAliases.get(roomName) || roomName;
          const row = tbody.insertRow();
          row.hidden = true;
          row.className = 'channel-row cvc-rate-room';
          const label = document.createElement('th');
          label.className = 'occupancy-row-label';
          label.scope = 'row';
          label.textContent = category;
          if (summary && category === summaryCategories[0]) label.prepend(tariffToggle, ' ');
          row.append(label);
          for (const [i, rate] of tariffDays.entries()) {
            const value = rate?.rooms?.[category];
            const td = row.insertCell();
            td.textContent = displayNumber(value);
            td.title = [name ?? 'Todas as tarifas CVC', category, days[i].date, value == null ? 'Sem valor na consulta' : value + ' aptos carregados'].join(' · ');
            highlightExcess(td, value, days[i].roomTypes?.find(type => type.code === code)?.available);
          }
          (summary ? summaryRows : detailRowsCvc).push(row);
        }
      }
      for (const [source, label] of [['omnibees', 'Omnibees'], ['juniper', 'Azul / Juniper'], ['cvc', 'CVC']]) {
        const row = document.createElement('tr');
        row.className = 'channel-row';
        const heading = document.createElement('th');
        heading.className = 'occupancy-row-label';
        heading.scope = 'row';
        heading.textContent = 'Mín. diárias · ' + label;
        row.append(heading);
        for (const day of hotels[index].days) {
          const cell = document.createElement('td');
          let reading = day.channels?.[source];
          if (source === 'cvc' && reading?.rates?.some(rate => excluded(rate.name))) {
            const kept = reading.rates.filter(rate => !excluded(rate.name));
            const complete = kept.length && kept.every(rate => rate.minimumStay != null);
            reading = {
              minimumStay: complete ? Math.min(...kept.map(r => r.minimumStay)) : null,
              minimumStayHigh: complete ? Math.max(...kept.map(r => r.minimumStayHigh ?? r.minimumStay)) : null
            };
          }
          cell.textContent = displayNumber(reading?.minimumStay);
          if (reading?.minimumStayHigh > reading?.minimumStay) {
            cell.textContent += '–' + displayNumber(reading.minimumStayHigh);
          }
          row.append(cell);
        }
        article.querySelector('tbody').append(row);
      }
    });
  }

  function todayInBrasilia() {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    const local = Object.fromEntries(parts.map(part => [part.type, part.value]));
    return [local.year, local.month, local.day].join('-');
  }
  async function load() {
    if (!start.value) start.value = todayInBrasilia();
    error.hidden = true; loading.hidden = false; content.hidden = true;
    try {
      const response = await fetch(`/api/dashboard/mapa-ocupacao?${new URLSearchParams(new FormData(form))}`, { credentials: "same-origin", headers: { Accept: "application/json" } });
      if (response.status === 401) { window.top.location.href = "/login"; return; }
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Não foi possível carregar o mapa.");
      hotel.innerHTML = '<option value="">Todos os hotéis</option>' + (payload.filters?.hotels || []).map((value) => `<option value="${safe(value)}">${safe(value)}</option>`).join("");
      hotel.value = payload.selected?.hotel || "";
      if (!start.value) start.value = payload.period?.start || "";
      if (!end.value) end.value = [payload.period?.end || "", start.value].sort().at(-1);
      const captures = new Map((payload.channelCaptures || []).map(({source, capturedAt}) => [source, capturedAt]));
      const formatter = new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit', month: '2-digit', year: '2-digit',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Sao_Paulo'
      });
      const updates = [
        ['KPIfull', payload.updatedAt],
        ['CVC Viagens', captures.get('cvc')],
        ['Omnibees', captures.get('omnibees')],
        ['Juniper/Azul', captures.get('juniper')]
      ];
      byId('dataStamp').replaceChildren(...updates.flatMap(([label, timestamp]) => {
        const name = document.createElement('strong');
        name.textContent = `${label}:`;
        const date = timestamp ? new Date(timestamp) : null;
        const time = document.createElement('strong');
        time.textContent = date && Number.isFinite(date.getTime()) ? formatter.format(date).replace(',', '') : '—';
        return [name, time];
      }));
      byId('channelStamp').textContent = (payload.channelError ? payload.channelError + ' ' : '') +
        'Horários de Brasília. “—” = sem captura; zero = disponibilidade zerada. SS fecha a venda da categoria. Omnibees: referência nos tarifários WEB do Calendário 360.';
      render(payload.occupancy || []); content.hidden = false;
    } catch (caught) {
      byId('dataStamp').textContent = 'Horários indisponíveis.';
      error.textContent = caught.message || "Não foi possível carregar o mapa.";
      error.hidden = false;
    }
    finally { loading.hidden = true; }
  }
  form.addEventListener("submit", (event) => { event.preventDefault(); load(); });
  byId("clearFilters").addEventListener("click", () => { start.value = ""; end.value = ""; hotel.value = ""; availabilityFilters.forEach(input => { input.checked = false; }); load(); });
  load();
})();
