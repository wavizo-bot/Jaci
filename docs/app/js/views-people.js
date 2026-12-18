'use strict';

/* ============================================================
   Cadastros (Ficha 360) + Visitas (modo campo)
   ============================================================ */

let sortedPatientsCache = { key: '', list: [] };
let registryMicroCache = { key: '', values: [] };
let registryAreaCache = { key: '', values: [] };
let patientSearchCache = new WeakMap();
function registryCachesInvalidate() {
  registryAreaCache = { key: '', values: [] };
  registryMicroCache = { key: '', values: [] };
  patientSearchCache = new WeakMap();
}

function sortedPatients() {
  const key = `${PATIENTS.length}:${state.largeBase ? 'g' : 'p'}`;
  if (sortedPatientsCache.key !== key) {
    sortedPatientsCache = {
      key,
      list: PATIENTS.slice().sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    };
  }
  return sortedPatientsCache.list;
}
function patientHaystack(patient) {
  let value = patientSearchCache.get(patient);
  if (!value) {
    value = searchNormalize([
      patient.name, patient.cadastro, patient.cpf, patient.cns,
      fmtDate(patient.birth), patient.microarea, patient.address, patient.team,
      typeof patientAreaLabel === 'function' ? patientAreaLabel(patient) : '',
      patient.tags.map(t => t[0]).join(' ')
    ].join(' '));
    patientSearchCache.set(patient, value);
  }
  return value;
}
const patientNameCache = new WeakMap();
function patientQuickMatch(patient, query) {
  const q = searchNormalize(query);
  let name = patientNameCache.get(patient);
  if (name === undefined) {
    name = searchNormalize(patient.name);
    patientNameCache.set(patient, name);
  }
  if (name.includes(q)) return true;
  if (/\d/.test(q)) {
    return searchNormalize(`${patient.cadastro} ${patient.cpf} ${patient.cns} ${patient.address}`).includes(q);
  }
  return false;
}
function registryMicroarea() {
  return String(state.registryMicro || '');
}
function registryArea() {
  return String(state.registryArea || '');
}
function registryFilters() {
  return Array.isArray(state.registryFilters) ? state.registryFilters : [];
}
function registryIsFiltered() {
  return Boolean(normalize(state.registryQuery)) || Boolean(registryMicroarea()) || Boolean(registryArea()) || registryFilters().length > 0;
}
function registryAreaOptions() {
  const key = `${PATIENTS.length}:${state.largeBase ? 'g' : 'p'}:${typeof TERRITORY !== 'undefined' ? TERRITORY.length : 0}:${typeof TERRITORY_META !== 'undefined' ? (TERRITORY_META.version || '') : ''}`;
  if (registryAreaCache.key !== key) {
    const values = new Set();
    if (typeof territoryAreas === 'function') {
      territoryAreas().forEach(area => { if (area) values.add(area); });
    }
    PATIENTS.forEach(patient => {
      const area = typeof patientAreaLabel === 'function'
        ? patientAreaLabel(patient)
        : String(patient.territoryArea || '').trim();
      if (area) values.add(area);
    });
    registryAreaCache = {
      key,
      values: [...values].sort((a, b) => a.localeCompare(b, 'pt-BR'))
    };
  }
  return registryAreaCache.values;
}
function registryMicroareaOptions() {
  const key = `${PATIENTS.length}:${state.largeBase ? 'g' : 'p'}:${typeof TERRITORY !== 'undefined' ? TERRITORY.length : 0}`;
  if (registryMicroCache.key !== key) {
    const values = new Set();
    PATIENTS.forEach(patient => {
      const micro = typeof patientTerritoryMicroarea === 'function'
        ? patientTerritoryMicroarea(patient)
        : String(patient.microarea || '').trim();
      if (micro && micro !== '00') values.add(micro);
    });
    registryMicroCache = {
      key,
      values: [...values].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }))
    };
  }
  return registryMicroCache.values;
}
function registryFilterMatch(patient, filter) {
  if (filter === 'incompletos') return Boolean(patient.incomplete);
  if (filter === 'gestantes') return patient.conditions.includes('gestante');
  if (filter === 'domiciliados') return patient.conditions.includes('domiciliado');
  if (filter === 'cronicos') return patient.conditions.includes('cronico');
  if (filter === 'mental') return patient.conditions.includes('mental');
  if (filter === 'hipertensos') return patient.tags.some(tagItem => tagItem[0] === 'Hipertensão');
  if (filter === 'diabeticos') return patient.tags.some(tagItem => tagItem[0] === 'Diabetes');
  if (filter === 'tabagistas') return patient.tags.some(tagItem => tagItem[0] === 'Tabagista');
  if (filter === 'criancas') return patient.conditions.includes('infantil');
  return true;
}
function filteredPatients() {
  const query = searchNormalize(state.registryQuery);
  const filters = registryFilters();
  const micro = registryMicroarea();
  const area = registryArea();
  /* Base grande só lista depois de um recorte: evitar "lista telefônica" de milhares de linhas. */
  if (!registryIsFiltered() && state.largeBase) return [];
  const base = sortedPatients().filter(patient => {
    if (micro) {
      const patientMicro = typeof patientTerritoryMicroarea === 'function'
        ? patientTerritoryMicroarea(patient)
        : String(patient.microarea || '').trim();
      if (patientMicro !== micro) return false;
    }
    if (area) {
      const patientArea = typeof patientAreaLabel === 'function'
        ? patientAreaLabel(patient)
        : String(patient.territoryArea || '').trim();
      if (normalize(patientArea) !== normalize(area)) return false;
    }
    /* As condições somam: marcar HAS e Diabetes mostra quem tem qualquer uma
       delas, em vez de obrigar a escolher uma só. */
    if (filters.length && !filters.some(filter => registryFilterMatch(patient, filter))) return false;
    return true;
  });
  if (!query) return base;
  const exatos = base.filter(patient => patientHaystack(patient).includes(query));
  /* Poucos resultados e busca por nome: completa com quem está a uma ou duas
     letras de distância, como a busca do SISS faz. CPF/CNS/cadastro não
     entram nessa tolerância. */
  if (exatos.length >= 6 || /\d/.test(query)) return exatos;
  const vistos = new Set(exatos.map(patient => patient.id));
  const proximos = base.filter(patient => !vistos.has(patient.id) && fuzzyNameMatch(patient.name, query));
  return exatos.concat(proximos);
}
/* A agenda do SISS pode ter milhares de compromissos e a lista de Cadastros
   desenha dezenas de linhas de uma vez. Sem este índice, cada linha varria a
   agenda inteira e a troca de cadastro passava de dez segundos. O índice é
   montado uma vez e só é refeito quando a agenda, a base ou a identidade
   mudam. */
let patientSissEventsCache = { agenda: null, size: -1, me: '', patients: -1, map: null };
function patientSissEvents(patient) {
  if (!patient) return [];
  const source = typeof sissAgendaEvents === 'function'
    ? sissAgendaEvents()
    : (typeof SISS_AGENDA_EVENTS !== 'undefined' && Array.isArray(SISS_AGENDA_EVENTS) ? SISS_AGENDA_EVENTS : []);
  const me = typeof currentProfessional === 'function' ? currentProfessional() : null;
  const meKey = me ? `${normalize(me.name)}|${normalize(me.team)}|${normalize(me.microarea)}` : '';
  if (!patientSissEventsCache.map
      || patientSissEventsCache.agenda !== source
      || patientSissEventsCache.size !== source.length
      || patientSissEventsCache.me !== meKey
      || patientSissEventsCache.patients !== PATIENTS.length) {
    const map = new Map();
    const allowedByProfessional = new Map();
    source.forEach(event => {
      if (!event) return;
      const professional = event.professional || '';
      let allowed = allowedByProfessional.get(professional);
      if (allowed === undefined) {
        allowed = !professional
          || typeof agendaProfessionalAllowed !== 'function'
          || agendaProfessionalAllowed(professional);
        allowedByProfessional.set(professional, allowed);
      }
      if (!allowed) return;
      const linked = typeof agendaPatientForEvent === 'function' ? agendaPatientForEvent(event) : null;
      if (!linked) return;
      if (!map.has(linked.id)) map.set(linked.id, []);
      map.get(linked.id).push(event);
    });
    patientSissEventsCache = { agenda: source, size: source.length, me: meKey, patients: PATIENTS.length, map };
  }
  return patientSissEventsCache.map.get(patient.id) || [];
}
function patientFutureEvents(patient) {
  const local = EVENTS.filter(event => event.patientId === patient.id && event.date >= TODAY);
  const siss = patientSissEvents(patient).filter(event => event && event.date >= TODAY);
  const map = new Map();
  const keyOf = event => [event.date || '', event.start || '', normalize(event.professional), normalize(event.title)].join('|');
  local.forEach(event => map.set(keyOf(event), event));
  siss.forEach(event => {
    const key = keyOf(event);
    if (!map.has(key)) map.set(key, event);
  });
  return [...map.values()];
}
function patientNextEvent(patient) {
  return sortEvents(patientFutureEvents(patient))[0] || null;
}
/* Separa logradouro, número e complemento sem confundir o complemento com
   o número da casa. A base compacta do SISS traz "Rua, número, complemento"
   separados por vírgula; o complemento é detalhe do domicílio, não outra rua. */
function visitAddressParts(address) {
  const raw = String(address || '').replace(/\s+/g, ' ').trim();
  const pieces = raw ? raw.split(',').map(part => part.trim()) : [];
  const street = pieces[0] || '';
  const rawNumber = pieces[1] || '';
  const digits = rawNumber.replace(/\D/g, '');
  const numeric = digits ? Number(digits) : 0;
  const number = numeric > 0 ? String(numeric) : '';
  const complement = pieces.slice(2).filter(Boolean).join(', ');
  return { raw, street, rawNumber, number, complement };
}
function visitStreetKey(street, number = 0) {
  if (typeof territoryStreetKey === 'function') return territoryStreetKey(street, Number(number) || 0);
  return searchNormalize(street);
}
function visitStreetLabel(street, number = 0) {
  const raw = String(street || '').trim();
  if (!raw) return '';
  if (typeof territoryStreetLabel === 'function') return territoryStreetLabel(raw, Number(number) || 0) || raw;
  return raw;
}
/* Chave do domicílio: rua padronizada + número, sem o complemento. Assim
   "Augusta Teixeira Rodrigues, 3918", "Dario Bocchino, 3918" e os moradores
   com "RUA 8" ou "RUA OITO" caem na mesma casa. */
function visitHouseKey(address) {
  const parts = visitAddressParts(address);
  if (!parts.street || !parts.number) return '';
  return `${visitStreetKey(parts.street, parts.number)}|${parts.number}`;
}
function visitAddressCanonical(address) {
  const parts = visitAddressParts(address);
  const streetKey = visitStreetKey(parts.street, parts.number);
  const streetLabel = visitStreetLabel(parts.street, parts.number) || parts.street;
  const houseKey = parts.street && parts.number ? `${streetKey}|${parts.number}` : '';
  return {
    raw: parts.raw,
    street: parts.street,
    rawNumber: parts.rawNumber,
    number: parts.number,
    numberValue: Number(parts.number) || 0,
    complement: parts.complement,
    streetKey,
    streetLabel,
    houseKey,
    displayAddress: houseKey ? `${streetLabel}, ${parts.number}` : parts.raw
  };
}
/* A base real traz uma ficha por pessoa; quem divide rua e número é o mesmo
   domicílio. A convivência é derivada do endereço quando não veio explícita. */
function patientHouseNumber(patient) {
  return visitAddressParts(patient && patient.address).number;
}
function patientAddressText(patient) {
  return String(patient.address || '').trim() || 'Endereço não informado';
}
function householdAddressKey(address) {
  return visitHouseKey(address);
}
function householdEmptyMessage(patient) {
  return patientHouseNumber(patient)
    ? 'Nenhum outro cadastro neste endereço. A convivência aparece quando outra pessoa da base tem a mesma rua e o mesmo número.'
    : 'O cadastro não traz o número da casa. Sem o número não é possível confirmar quem mora no mesmo domicílio.';
}
function patientHousehold(patient) {
  if (Array.isArray(patient.household) && patient.household.length) return patient.household;
  if (!state.largeBase) return [];
  const key = householdAddressKey(patient.address);
  if (!key) return [];
  return PATIENTS
    .filter(other => other.id !== patient.id && householdAddressKey(other.address) === key)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    .map(other => ({ name: other.name, relation: 'Mora no mesmo endereço', age: getAge(other.birth), patientId: other.id }));
}
function patientCaregiver(patient) {
  const list = state.caregivers || {};
  return list[patient.id] || null;
}
function caregiverBlock(patient) {
  const caregiver = patientCaregiver(patient);
  if (caregiver && String(caregiver.name || '').trim()) {
    const linked = caregiver.patientId ? patientById(caregiver.patientId) : null;
    return `<div class="household-row caregiver-row">
      ${linked ? areaAvatar(linked, 'avatar-sm') : `<span class="search-kind-icon warn">${icon('heart')}</span>`}
      <span class="household-copy"><strong>${esc(caregiver.name)}</strong><span>${esc(caregiver.relation || 'Cuidador(a)')}${caregiver.phone ? ` • ${esc(caregiver.phone)}` : ''}${linked ? ` • ${esc(patientCadastroLabel(linked))}` : ''}</span></span>
      <button class="btn btn-secondary btn-sm" data-action="caregiver-edit" data-patient="${patient.id}" type="button">${icon('edit')}Editar</button>
    </div>`;
  }
  return `<div class="caregiver-empty">
    <span class="small muted">Nenhum cuidador(a) definido para esta pessoa.</span>
    <button class="btn btn-secondary btn-sm" data-action="caregiver-edit" data-patient="${patient.id}" type="button">${icon('plus')}Definir cuidador(a)</button>
  </div>`;
}
function patientRow(patient) {
  const next = patientNextEvent(patient);
  return `<button class="patient-row ${state.patientId === patient.id ? 'is-active' : ''}" data-patient="${patient.id}" type="button">
    ${areaAvatar(patient)}
    <span class="patient-row-copy">
      <strong>${esc(patient.name)}</strong>
      <span class="patient-row-meta">${esc(patient.cadastro)} • ${getAge(patient.birth)}</span>
      <span class="patient-row-tags">
        ${patient.tags.slice(0, 2).map(([label, tone]) => tag(label, tone)).join('')}
        ${patient.incomplete ? tag('Incompleto', 'clay') : ''}
      </span>
      <span class="patient-row-next">${icon(next ? 'calendar' : 'info')} ${next ? `${fmtDateShort(next.date)} • ${EVENT_META[next.type].label}` : 'Sem próximo compromisso'}</span>
    </span>
  </button>`;
}
function quickItem(label, value, iconName, copyValue = '') {
  return `<div class="quick-item">
    <span class="quick-label">${icon(iconName)}${label}</span>
    <span class="quick-value">
      <span>${value}</span>
      ${copyValue ? `<button class="copy-mini" data-copy="${esc(copyValue)}" type="button" title="Copiar ${label}">${icon('copy')}</button>` : ''}
    </span>
  </div>`;
}
function recordNextCard(alert) {
  const cls = alert.tone === 'alert' ? 'is-alert' : alert.tone === 'warning' ? 'is-warning' : '';
  return `<div class="next-card ${cls}">
    <span class="next-icon">${icon(alert.icon)}</span>
    <span class="next-copy"><strong>${esc(alert.title)}</strong><span>${esc(alert.detail)}</span></span>
  </div>`;
}
function patientTimeline(patient) {
  return `<div class="timeline">
    ${patient.history.map(item => `<div class="timeline-item">
      <span class="timeline-dot ${item.tone ? `is-${item.tone}` : ''}"></span>
      <div class="timeline-content">
        <div class="timeline-copy"><strong>${esc(item.title)}</strong><span>${esc(item.detail)}</span></div>
        <span class="timeline-date">${fmtDateShort(item.date)}</span>
      </div>
    </div>`).join('')}
  </div>`;
}
function patientPrograms(patient) {
  return patient.programs.map(program => `<div class="program-row">
    <span class="program-icon ${program.tone}">${icon(program.icon)}</span>
    <span class="program-copy">
      <strong>${esc(program.name)}</strong>
      <span>${esc(program.detail)}</span>
      ${progressBar(program.progress, program.tone === 'red' ? 'clay' : program.tone)}
    </span>
    <span class="program-side">${program.progress}%</span>
  </div>`).join('');
}
function patientCalendar(patient) {
  const monthStart = state.patientCalMonth || startOfMonth(TODAY);
  const first = parseISO(monthStart);
  const start = addDays(monthStart, -first.getDay());
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const local = EVENTS.filter(event => event.patientId === patient.id);
  const seen = new Set();
  const patientEvents = [];
  [...local, ...patientSissEvents(patient)].forEach(event => {
    if (!event || !event.date) return;
    const key = [event.date || '', event.start || '', normalize(event.professional), normalize(event.title)].join('|');
    if (seen.has(key)) return;
    seen.add(key);
    patientEvents.push(event);
  });
  return `<div class="calendar-mini">
    <div class="calendar-mini-head">
      <button class="icon-btn icon-btn-sm" data-action="patient-cal-prev" type="button" aria-label="Mês anterior">${icon('chevron-left')}</button>
      <strong>${MONTHS[first.getMonth()]} de ${first.getFullYear()}</strong>
      <button class="icon-btn icon-btn-sm" data-action="patient-cal-next" type="button" aria-label="Próximo mês">${icon('chevron-right')}</button>
    </div>
    <div class="calendar-grid">
      ${WEEKDAYS.map(day => `<span class="calendar-weekday">${day}</span>`).join('')}
      ${days.map(date => {
        const d = parseISO(date);
        const outside = d.getMonth() !== first.getMonth();
        const types = [...new Set(patientEvents.filter(event => event.date === date).map(event => event.type || 'consulta'))];
        return `<span class="calendar-day ${outside ? 'is-outside' : ''} ${date === TODAY ? 'is-today' : ''}">
          <span class="calendar-day-num">${d.getDate()}</span>
          ${types.slice(0, 2).map(type => `<span class="calendar-dot ${type}"></span>`).join('')}
        </span>`;
      }).join('')}
    </div>
  </div>`;
}
function patientUpcoming(patient) {
  const events = sortEvents(patientFutureEvents(patient)).slice(0, 6);
  if (!events.length) {
    return emptyState('calendar', 'Sem cuidados futuros', 'Não há consultas, exames ou visitas programadas para esta pessoa.');
  }
  return `<div class="calendar-day-events" style="border-top:0">
    <h4>Próximos cuidados</h4>
    ${events.map(event => {
      const meta = EVENT_META[event.type] || EVENT_META.consulta || { tone: 'blue', label: 'Consulta' };
      const place = event.place || (event.siss ? 'SissOnline' : '');
      const local = [meta.label, event.professional || '', place].filter(Boolean).join(' • ');
      return `<div class="calendar-event-row">
      <span class="mini-dot" style="background:${toneVar(meta.tone)}"></span>
      <span style="flex:1"><strong>${fmtDateShort(event.date)} • ${fmtTime(event.start)}</strong> — ${esc(event.title)}<br><span class="muted">${esc(local)}</span></span>
    </div>`;
    }).join('')}
  </div>`;
}
function patientSissHistory(patient) {
  const atendimentos = typeof sissAtendimentosForPatient === 'function'
    ? sissAtendimentosForPatient(patient)
    : [];
  const semAgenda = patientSissEvents(patient);
  if (!semAgenda.length && !atendimentos.length) return '';
  let html = '';
  if (semAgenda.length) {
    const mine = semAgenda;
    const outcomeOf = typeof eventOutcome === 'function' ? eventOutcome : () => ({ key: 'scheduled', label: 'Agendado', tone: 'blue' });
    const outcomes = mine.map(outcomeOf);
    const done = outcomes.filter(outcome => outcome.key === 'done').length;
    const missed = outcomes.filter(outcome => outcome.key === 'missed').length;
    const cancelled = outcomes.filter(outcome => outcome.key === 'cancelled').length;
    const unknown = outcomes.filter(outcome => outcome.key === 'unknown').length;
    const recent = mine.slice().sort((a, b) => a.date.localeCompare(b.date) || String(a.start || '').localeCompare(String(b.start || ''))).slice(-8).reverse();
    const statusTag = event => {
      const outcome = outcomeOf(event);
      return tag(outcome.label, outcome.tone);
    };
    html += `<div class="subcard" style="margin-top:.9rem">
      <div class="subcard-head"><div><h3>Consultas no SISS</h3><p>Realizadas, faltas e cancelamentos ligados a este cadastro</p></div></div>
      <div class="subcard-body">
        <div class="import-summary" style="margin-bottom:.6rem">
          <div class="summary-tile"><strong>${done}</strong><span>realizadas</span></div>
          <div class="summary-tile amber"><strong>${missed}</strong><span>faltas</span></div>
          <div class="summary-tile blue"><strong>${cancelled}</strong><span>cancelamentos</span></div>
          ${unknown ? `<div class="summary-tile amber"><strong>${unknown}</strong><span>sem registro de presença</span></div>` : ''}
        </div>
        ${unknown ? `<p class="tiny muted" style="margin:0 0 .5rem">O arquivo local do SISS não traz o desfecho de ${unknown === 1 ? 'um atendimento que já passou' : `${unknown} atendimentos que já passaram`}. Para saber se a pessoa foi atendida, faltou ou cancelou, confira a ficha no SissOnline; quando o SISS informar o resultado, ele aparece aqui.</p>` : ''}
        ${recent.map(event => `<div class="calendar-event-row">
          <span class="mini-dot" style="background:${toneVar(sissProfessionalTone(event.professional))}"></span>
          <span style="flex:1"><strong>${fmtDateShort(event.date)}${event.start ? ` • ${fmtTime(event.start)}` : ''}</strong> — ${esc(event.professional || 'Profissional não informado')}<br><span class="muted">${esc(event.place || 'SissOnline')}</span></span>
          ${statusTag(event)}
        </div>`).join('')}
      </div>
    </div>`;
  }
  if (atendimentos.length) {
    const recentes = atendimentos.slice(0, 12);
    const profissionais = new Set(atendimentos.map(item => item.professional).filter(Boolean));
    const espontaneas = atendimentos.filter(item => item.tipo === 'espontanea').length;
    html += `<div class="subcard" style="margin-top:.9rem">
      <div class="subcard-head"><div><h3>Atendimentos registrados</h3><p>Consultas e procedimentos que o SissOnline registrou para este cadastro</p></div></div>
      <div class="subcard-body">
        <div class="import-summary" style="margin-bottom:.6rem">
          <div class="summary-tile green"><strong>${atendimentos.length.toLocaleString('pt-BR')}</strong><span>atendimentos</span></div>
          <div class="summary-tile blue"><strong>${profissionais.size.toLocaleString('pt-BR')}</strong><span>profissionais</span></div>
          <div class="summary-tile purple"><strong>${espontaneas.toLocaleString('pt-BR')}</strong><span>demanda espontânea</span></div>
        </div>
        ${recentes.map(item => {
          const procedimentos = (item.procedures && item.procedures.length ? item.procedures.join(' • ') : item.procedure) || '';
          const diagnosticos = (item.diagnosticos && item.diagnosticos.length)
            ? item.diagnosticos.join(' • ')
            : '';
          let codigos = '';
          if (typeof sissDiagCodigosRegistro === 'function') {
            codigos = sissDiagCodigosRegistro(item).map(entry => {
              const rotulo = typeof sissDiagTabelaLabel === 'function' ? sissDiagTabelaLabel(entry.tabela) : 'CID';
              return `${rotulo} ${entry.codigo}`;
            }).join(' · ');
          } else if (/^[A-Z][0-9]{2,3}/i.test(item.cid || '')) {
            codigos = `CID ${item.cid}`;
          }
          const ficha = [
            /^\d{1,3}$/.test(item.idade || '') && Number(item.idade) <= 130 ? `${item.idade} anos` : '',
            item.sexo ? (item.sexo === 'M' ? 'masculino' : item.sexo === 'F' ? 'feminino' : item.sexo) : '',
            codigos
          ].filter(Boolean).join(' · ');
          const servicos = (item.servicos && item.servicos.length ? item.servicos : (item.servico ? [item.servico] : [])).join(' • ');
          /* Procedimento e diagnóstico podem vir de relatórios diferentes do
             mesmo atendimento; mostrar os dois evita esconder o diagnóstico
             atrás da lista de procedimentos. */
          const detalhe = [servicos || procedimentos, diagnosticos].filter(Boolean).join(' • ')
            || item.descricao || (item.tipo === 'espontanea' ? 'Demanda espontânea' : 'Atendimento');
          return `<div class="calendar-event-row">
          <span class="mini-dot" style="background:${toneVar(sissProfessionalTone(item.professional))}"></span>
          <span style="flex:1"><strong>${fmtDateShort(item.date)}</strong> — ${esc(item.professional || 'Profissional não informado')}<br>
            <span class="muted">${esc(detalhe)}</span>${ficha ? `<br><span class="muted small">${esc(ficha)}</span>` : ''}</span>
          ${tag(item.tipo === 'espontanea' ? 'Espontânea' : 'Atendido', item.tipo === 'espontanea' ? 'purple' : 'green')}
        </div>`;
        }).join('')}
        ${atendimentos.length > recentes.length ? `<p class="tiny muted" style="margin:.5rem 0 0">Mostrando os ${recentes.length} mais recentes de ${atendimentos.length.toLocaleString('pt-BR')}.</p>` : ''}
      </div>
    </div>`;
  }
  return html;
}

function patientGroups(patient) {
  const groups = GROUPS.filter(group => group.memberIds.includes(patient.id));
  if (!groups.length) {
    return `<div class="note">Esta pessoa ainda não participa de grupos. Considere convidar para uma atividade coletiva do território.</div>`;
  }
  return groups.map(group => `<div class="program-row">
    <span class="program-icon ${group.tone}">${icon(group.icon)}</span>
    <span class="program-copy"><strong>${esc(group.name)}</strong><span>${esc(group.frequency)} • ${esc(group.place)}</span></span>
    <button class="btn btn-ghost btn-sm" data-group="${group.id}" type="button">Abrir</button>
  </div>`).join('');
}
function patientThread(patient) {
  return THREADS.find(thread => thread.patientId === patient.id) || null;
}
function threadBubbles(thread) {
  if (!thread) return '';
  return thread.messages.map(message => `<div class="bubble ${message.from === 'me' ? 'is-me' : 'is-patient'}">
    ${message.author ? `<strong class="tiny" style="display:block;margin-bottom:.15rem;opacity:.8">${esc(message.author)}</strong>` : ''}
    ${esc(message.text)}
    <time>${esc(message.time)}</time>
  </div>`).join('');
}
function patientMessages(patient) {
  const thread = patientThread(patient);
  const wa = typeof waEnsureState === 'function' ? waEnsureState() : null;
  const sessions = ((wa && wa.sessions) || []).filter(item => item.connected);
  const accountPicker = sessions.length > 1
    ? `<label class="thread-account-row"><span>Enviar por</span><select class="select" name="account">${sessions.map(session => `<option value="${esc(session.alias)}">${esc(typeof waContaLabel === 'function' ? waContaLabel(session.alias) : session.alias)}</option>`).join('')}</select></label>`
    : '';
  return `<div class="subcard">
    <div class="thread-head">
      ${avatar(patient.name)}
      <span class="thread-head-copy"><strong>${esc(patient.name)}</strong><span>${thread ? 'WhatsApp • conversa vinculada à ficha' : 'Nova conversa por WhatsApp'}</span></span>
      ${thread && thread.unread ? `<span class="thread-unread">${thread.unread}</span>` : ''}
    </div>
    <div class="thread-messages" style="min-height:220px">
      ${thread ? threadBubbles(thread) : `<div class="empty-state" style="padding:1.2rem"><p>Ainda não há mensagens com esta pessoa. Use o campo abaixo para iniciar.</p></div>`}
    </div>
    ${accountPicker}
    <form class="thread-composer" data-form="patient-reply" data-patient="${patient.id}">
      <textarea name="message" placeholder="Escreva uma mensagem para ${esc(firstName(patient.name))}..." required></textarea>
      <button class="btn btn-primary" type="submit">${icon('send')}Enviar</button>
    </form>
    <div class="thread-tools">
      <button class="chip" data-action="template-insert" data-template="Olá! Sua consulta está confirmada. Qualquer dúvida, fale com a equipe." type="button">${icon('check')}Confirmar</button>
      <button class="chip" data-action="template-insert" data-template="Olá! Podemos remarcar seu atendimento? Responda com o melhor dia e horário." type="button">${icon('calendar')}Remarcar</button>
      <button class="chip" data-action="template-insert" data-template="Olá! Como você está se sentindo hoje?" type="button">${icon('heart')}Escuta</button>
    </div>
  </div>`;
}
function patientNotes(patient) {
  const notes = patient.notesList || [];
  return `<div class="subcard">
    <div class="subcard-head"><div><h3>Anotações da equipe</h3><p>Visíveis para todos os profissionais da unidade</p></div>${tag(`${notes.length} registros`, 'gray')}</div>
    <div class="subcard-body">
      ${notes.length ? notes.map(note => `<div class="note-box" style="margin-bottom:.5rem">${esc(note.text)}<div class="note-meta"><span>${esc(note.author)}</span><span>${esc(note.date)} • ${esc(note.time)}</span></div></div>`).join('') : `<p class="muted small">Nenhuma anotação registrada ainda.</p>`}
      <form class="note-composer" data-form="add-note" data-patient="${patient.id}">
        <textarea class="input input-block" name="note" placeholder="Registre uma observação sobre o cuidado, a visita ou a conversa..." required></textarea>
        <div class="row-between">
          <span class="field-hint">A anotação fica vinculada à ficha e ao registro de ações.</span>
          <button class="btn btn-primary btn-sm" type="submit">${icon('save')}Salvar anotação</button>
        </div>
      </form>
    </div>
  </div>`;
}
function recordTabContent(patient) {
  /* Calendário é a aba inicial da ficha; a antiga Visão geral saiu. */
  if (state.recordTab !== 'mensagens' && state.recordTab !== 'anotacoes') {
    return `<div class="record-body"><div class="record-grid">
      <div class="record-main">
        <div class="subcard"><div class="subcard-head"><div><h3>Calendário de cuidado</h3><p>Consultas, exames, visitas e grupos</p></div></div><div class="subcard-body">${patientUpcoming(patient)}</div></div>
        <div class="subcard"><div class="subcard-head"><div><h3>Participação em grupos</h3><p>Cuidado coletivo e convivência no território</p></div></div><div class="subcard-body">${patientGroups(patient)}</div></div>
        ${patientSissHistory(patient)}
      </div>
      ${recordSide(patient)}
    </div></div>`;
  }
  if (state.recordTab === 'mensagens') {
    return `<div class="record-body"><div class="record-grid">
      <div class="record-main">${patientMessages(patient)}</div>
      ${recordSide(patient)}
    </div></div>`;
  }
  if (state.recordTab === 'anotacoes') {
    return `<div class="record-body"><div class="record-grid">
      <div class="record-main">${patientNotes(patient)}</div>
      ${recordSide(patient)}
    </div></div>`;
  }
  return `<div class="record-body"><div class="record-grid">
    <div class="record-main">
      ${patient.incomplete ? `<div class="note"><span class="strong">Cadastro incompleto.</span> ${esc(typeof missingFieldReason === 'function' ? missingFieldReason(patient) : 'Faltam dados no SISS')} — vale completar antes de usar a ficha em relatórios e visitas. <button class="inline-link" data-action="edit-patient" data-patient="${patient.id}" type="button">Completar agora</button></div>` : ''}
      <div class="subcard">
        <div class="subcard-head"><div><h3>Linha do cuidado</h3><p>Histórico único de visitas, consultas, exames e grupos</p></div>${tag('Últimos 90 dias', 'gray')}</div>
        <div class="subcard-body">${patientTimeline(patient)}</div>
      </div>
      ${typeof patientGuias === 'function' ? patientGuias(patient) : ''}
      ${typeof patientWhatsAppBlock === 'function' ? patientWhatsAppBlock(patient) : ''}
      <div class="subcard">
        <div class="subcard-head"><div><h3>Programas e acompanhamentos</h3><p>O que a equipe está cuidando agora</p></div></div>
        <div class="subcard-body">${patientPrograms(patient)}</div>
      </div>
    </div>
    ${recordSide(patient)}
  </div></div>`;
}
function recordSide(patient) {
  const next = patientNextEvent(patient);
  const household = patientHousehold(patient);
  return `<aside class="record-side">
    <div class="subcard">
      <div class="subcard-head"><div><h3>Contato</h3><p>Toque para copiar ou conversar</p></div></div>
      <div class="subcard-body">
        <div class="contact-row">
          <span class="contact-icon">${icon('phone')}</span>
          <span class="contact-copy"><strong>${patient.phone ? esc(patient.phone) : 'Telefone não informado'}</strong><span>Celular • WhatsApp</span></span>
          <span class="contact-actions">
            ${patient.phone ? `<button class="icon-btn icon-btn-sm" data-action="message-patient" data-patient="${patient.id}" type="button" title="WhatsApp">${icon('whatsapp')}</button>` : ''}
            ${patient.phone ? `<button class="icon-btn icon-btn-sm" data-copy="${esc(patient.phone)}" type="button" title="Copiar telefone">${icon('copy')}</button>` : ''}
          </span>
        </div>
        ${patient.phone2 ? `<div class="contact-row">
          <span class="contact-icon">${icon('phone')}</span>
          <span class="contact-copy"><strong>${esc(patient.phone2)}</strong><span>Telefone alternativo</span></span>
          <span class="contact-actions"><button class="icon-btn icon-btn-sm" data-copy="${esc(patient.phone2)}" type="button" title="Copiar">${icon('copy')}</button></span>
        </div>` : ''}
        <div class="contact-row">
          <span class="contact-icon">${icon('map-pin')}</span>
          <span class="contact-copy"><strong style="font-size:.72rem;font-weight:500">${esc(patientAddressText(patient))}</strong><span>${esc([patient.city, patientHouseNumber(patient) ? '' : 'Endereço sem número'].filter(Boolean).join(' • '))}</span></span>
        </div>
      </div>
    </div>

    <div class="subcard">
      <div class="subcard-head"><div><h3>Convivência</h3><p>${household.length} pessoa${household.length === 1 ? '' : 's'} no mesmo endereço</p></div></div>
      <div class="subcard-body">
        <div class="household-address">${icon('map-pin')}<span>${esc(patientAddressText(patient))}</span></div>
        ${household.length ? household.map(person => `<div class="household-row">
          ${areaAvatar(patientById(person.patientId) || person, 'avatar-sm')}
          <span class="household-copy"><strong>${esc(person.name)}</strong><span>${esc(person.relation)}${person.age ? ` • ${esc(person.age)}` : ''}</span></span>
          ${person.patientId ? `<button class="inline-link tiny" data-patient="${person.patientId}" type="button">ficha</button>` : ''}
        </div>`).join('') : `<p class="small muted">${esc(householdEmptyMessage(patient))}</p>`}
        ${caregiverBlock(patient)}
      </div>
    </div>

    <div class="subcard">
      <div class="subcard-head"><div><h3>Equipe de referência</h3><p>Vínculo e território</p></div></div>
      <div class="subcard-body">
        ${(() => {
          const members = referenceTeam(patient);
          if (!members.length) return `<p class="small muted">O território deste endereço ainda não foi importado. Sem ele, o Jaci não inventa a equipe de referência.</p>`;
          return members.map(member => `<div class="team-row">${avatar(member.name, 'avatar-sm')}<span class="team-copy"><strong>${esc(member.name)}</strong><span>${esc(member.role)}${member.microarea ? ` • microárea ${esc(member.microarea)}` : ''}</span></span></div>`).join('');
        })()}
        <div class="divider"></div>
        <div class="row-between small"><span class="muted">Próximo cuidado</span><strong>${next ? `${fmtDateShort(next.date)} • ${fmtTime(next.start)}` : '—'}</strong></div>
      </div>
    </div>
  </aside>`;
}
function registryPlaceholder() {
  return `<article class="card record record-empty">
    <span class="record-empty-icon">${icon('users')}</span>
    <h2>Escolha uma pessoa</h2>
    <p>Selecione uma microárea ou uma condição na lista ao lado, ou busque por nome, cadastro, CPF, CNS ou nascimento. A ficha 360 abre aqui.</p>
  </article>`;
}
/* Equipe de referência real: sai da linha do território que cobre o endereço
   da pessoa, não de nomes de exemplo. Sem território, o Jaci diz que falta
   importar em vez de inventar profissionais. */
function properName(value) {
  return String(value || '').toLowerCase().replace(/(^|\s)([a-zà-ÿ])/g, (m, space, letter) => space + letter.toUpperCase());
}
function referenceTeam(patient) {
  if (typeof TERRITORY === 'undefined' || !TERRITORY.length || typeof territoryMatch !== 'function') return [];
  const row = territoryMatch(patient);
  if (!row) return [];
  return [
    row.chw ? { name: properName(row.chw), role: 'Agente comunitário de saúde' } : null,
    row.nurse ? { name: properName(row.nurse), role: 'Enfermeira da equipe' } : null,
    row.doctor ? { name: properName(row.doctor), role: 'Médico da família' } : null
  ].filter(Boolean).map(member => ({ ...member, area: row.area, microarea: row.microarea }));
}
function patientRecord(patient) {
  return `<article class="card record">
    <div class="record-head">
      ${areaAvatar(patient, 'avatar-xl')}
      <div class="record-identity">
        <h1>${esc(patient.name)}</h1>
        <div class="record-cadastro">
          ${patient.cadastro
            ? `<button class="copy-pill" data-copy="${esc(patient.cadastro)}" type="button">Cadastro ${esc(patient.cadastro)} ${icon('copy')}</button>`
            : `<span class="copy-pill">${esc(patientCadastroLabel(patient))}</span>`}
          ${patient.territoryArea ? `<span class="tag tag-gray" title="Área do território"><span class="territory-dot" style="background:${esc(patient.territoryColor || '#c8a2c8')}"></span>${esc(patient.territoryArea)}</span>` : tag('Sem área importada', 'gray')}
          ${tag(hasMicroarea(patient) ? `Microárea ${patient.microarea}` : 'Sem microárea', 'gray')}
          ${tag(patient.risk === 'Alto' ? 'Risco alto' : patient.risk === 'Médio' ? 'Risco médio' : 'Risco baixo', patient.risk === 'Alto' ? 'clay' : patient.risk === 'Médio' ? 'amber' : 'green')}
        </div>
        <div class="record-tags">
          ${patient.tags.map(([label, tone]) => tag(label, tone)).join('')}
          ${patient.incomplete ? tag('Cadastro incompleto', 'clay') : ''}
        </div>
      </div>
      <div class="record-actions">
        <button class="btn btn-secondary btn-sm" data-action="message-patient" data-patient="${patient.id}" type="button">${icon('message')}Mensagem</button>
        <button class="btn btn-primary btn-sm" data-action="schedule-visit" data-patient="${patient.id}" type="button">${icon('calendar')}Agendar</button>
        <button class="icon-btn" data-action="patient-more" data-patient="${patient.id}" type="button" aria-label="Mais opções da ficha">${icon('more')}</button>
      </div>
    </div>

    <div class="record-quick">
      ${quickItem('CPF', patient.cpf && patient.cpf !== '—' ? esc(patient.cpf) : '<span class="muted">Não informado</span>', 'file-text', patient.cpf !== '—' ? patient.cpf : '')}
      ${quickItem('CNS', patient.cns ? esc(patient.cns) : '<span class="muted">Não informado</span>', 'shield', patient.cns || '')}
      ${quickItem('Nascimento', `${fmtDate(patient.birth)} • ${getAge(patient.birth)}`, 'calendar', fmtDate(patient.birth))}
      ${quickItem('Telefone', patient.phone ? esc(patient.phone) : '<span class="muted">Não informado</span>', 'phone', patient.phone || '')}
    </div>

    <div class="record-next">
      ${patient.alerts.slice(0, 3).map(recordNextCard).join('')}
    </div>

    <div class="record-tabs" role="tablist">
      ${[
        ['calendario', 'Calendário', 'calendar'],
        ['mensagens', 'Mensagens', 'message'],
        ['anotacoes', 'Anotações', 'edit']
      ].map(([value, label, iconName]) => `<button class="tab ${state.recordTab === value ? 'is-active' : ''}" data-action="record-tab" data-tab="${value}" type="button">${icon(iconName)}${label}</button>`).join('')}
    </div>
    <div id="record-tab-content">${recordTabContent(patient)}</div>
  </article>`;
}
function renderCadastros() {
  const noBase = typeof LARGE_BASE_META !== 'undefined' && LARGE_BASE_META.packaged && !(LARGE_BASE_META.total > 0);
  const list = filteredPatients();
  const filtered = registryIsFiltered();
  let patient = patientById(state.patientId) || null;
  if (!patient && filtered) patient = list[0] || null;
  if (patient && state.patientId !== patient.id) state.patientId = patient.id;
  const selectedIndex = patient ? list.findIndex(item => item.id === patient.id) : -1;
  const pageSize = state.largeBase ? 40 : 60;
  const limit = Math.max(Number(state.registryLimit) || pageSize, selectedIndex + 1);
  const visible = list.slice(0, limit);
  const filters = [
    ['hipertensos', 'HAS'], ['diabeticos', 'Diabetes'], ['tabagistas', 'Tabagistas'],
    ['gestantes', 'Gestantes'], ['criancas', 'Crianças'],
    ['incompletos', 'Incompletos'], ['mental', 'Saúde mental'], ['domiciliados', 'Domiciliados']
  ];
  const microOptions = registryMicroareaOptions();
  const areaOptions = registryAreaOptions();
  const faltaDetalhados = typeof sissFaltaDetalhados === 'function' && sissFaltaDetalhados();
  const semCadastro = faltaDetalhados && PATIENTS.some(item => !item.cadastro);
  return `<div class="page">
    ${pageHeader({
      eyebrow: 'Uma pessoa, uma ficha',
      title: 'Cadastros',
      description: 'A ficha 360 reúne identificação, vínculo, cuidado, convivência, mensagens e anotações. O número do cadastro é a chave única.',
      actions: `
        <button class="btn btn-primary" data-action="new-patient" type="button">${icon('plus')}Novo cadastro</button>
        <button class="btn btn-secondary" data-action="merge-patient" type="button">${icon('copy')}Unificar</button>`
    })}
    ${semCadastro ? `<div class="note" style="margin-bottom:.8rem">${icon('alert-triangle')}<span><strong>Falta o relatório Cadastros Detalhados (DUPLICIDADES).</strong> Ele é o único que traz o número de cadastro, a equipe, a microárea e os telefones. Enquanto não chega, o Jaci mostra o CNS identificado como CNS — nunca no lugar do cadastro. Baixe de novo em “Relatórios baixados” (Atualizar todos agora) ou importe o arquivo em Configurações → SISS.</span></div>` : ''}

    <div class="registry-layout">
      <section class="card registry-list">
        <div class="list-search" ${noBase ? 'hidden' : ''}>
          <input class="input" type="search" placeholder="Nome, cadastro, CPF, CNS, endereço..." value="${esc(state.registryQuery)}" data-registry-search aria-label="Buscar na lista de cadastros">
        </div>
        <div class="registry-filter-block" ${noBase ? 'hidden' : ''}>
          <div class="registry-select-row">
            <select class="select" data-registry-area aria-label="Filtrar por área">
              <option value="">Todas as áreas</option>
              ${areaOptions.map(value => `<option value="${esc(value)}" ${registryArea() === value ? 'selected' : ''}>${esc(value)}</option>`).join('')}
            </select>
            <select class="select" data-registry-micro aria-label="Filtrar por microárea">
              <option value="">Todas as microáreas</option>
              ${microOptions.map(value => `<option value="${esc(value)}" ${registryMicroarea() === value ? 'selected' : ''}>${esc(value)}</option>`).join('')}
            </select>
          </div>
          <div class="chip-row">
            ${filters.map(([value, label]) => `<button class="chip ${registryFilters().includes(value) ? 'is-active' : ''}" data-action="registry-filter" data-filter="${value}" aria-pressed="${registryFilters().includes(value)}" type="button">${label}</button>`).join('')}
            ${filtered ? `<button class="chip chip-clear" data-action="registry-clear" type="button">${icon('x')}Limpar</button>` : ''}
          </div>
        </div>
        ${noBase ? `<div class="registry-empty-state is-base-empty">
          ${icon('database')}
          <strong>Nenhuma base importada ainda</strong>
          <span>Importe os relatórios do SISS para começar. A base fica neste computador e não acompanha o instalador.</span>
          <button class="btn btn-primary btn-sm" data-action="import-siss-base" type="button">${icon('upload')}Importar base do SISS</button>
        </div>` : `<div class="registry-empty-state" ${filtered ? 'hidden' : ''}>
          ${icon('search')}
          <strong>Escolha um recorte para ver as pessoas</strong>
          <span>Esta base tem ${PATIENTS.length.toLocaleString('pt-BR')} cadastros. Busque alguém ou selecione uma área, microárea ou condição — a lista aparece só para o recorte escolhido.</span>
        </div>`}
        <div class="list-count" ${filtered ? '' : 'hidden'}>${list.length.toLocaleString('pt-BR')} pessoa${list.length === 1 ? '' : 's'} encontrada${list.length === 1 ? '' : 's'}${state.largeBase ? ` • mostrando ${visible.length.toLocaleString('pt-BR')}` : ''}</div>
        <div class="patient-rows" ${filtered ? '' : 'hidden'}>
          ${list.length ? visible.map(patientRow).join('') : `<div class="list-empty">Nenhum cadastro corresponde a este recorte.</div>`}
        </div>
        <div class="registry-more" ${filtered && list.length > visible.length ? '' : 'hidden'}>
          ${filtered && list.length > visible.length ? `<button class="btn btn-secondary btn-block" data-action="registry-more" type="button">${icon('chevron-down')}Mostrar mais ${Math.min(pageSize, list.length - visible.length).toLocaleString('pt-BR')} de ${list.length.toLocaleString('pt-BR')}</button>` : ''}
        </div>
      </section>

      ${patient ? patientRecord(patient) : registryPlaceholder()}
    </div>
  </div>`;
}

/* ============================================================
   VISITAS
   ============================================================ */

function visitStatusTag(visit) {
  if (visit.status === 'pendente') return tag('Pendente', 'amber');
  if (visit.status === 'atrasada') return tag(`Atrasada ${visit.daysLate} dias`, 'clay');
  if (visit.status === 'proxima') return tag('Programada', 'blue');
  if (visit.status === 'concluida') return tag('Concluída', 'green');
  if (visit.status === 'ausente') return tag('Não estava em casa', 'gray');
  return tag(visit.status, 'gray');
}
function visitCard(visit, index) {
  const patient = patientById(visit.patientId);
  if (!patient) return '';
  const isDone = visit.status === 'concluida';
  const isMissed = visit.status === 'ausente' || visit.status === 'atrasada';
  const cls = isDone ? 'is-done' : isMissed ? 'is-missed' : '';
  const priorityTone = visit.priority === 'Prioridade 1' ? 'clay' : visit.priority === 'Prioridade 2' ? 'amber' : 'gray';
  const actions = (() => {
    if (isDone) return `<button class="btn btn-secondary btn-sm" data-action="visit-record" data-visit="${visit.id}" type="button">${icon('file-text')}Ver registro</button>`;
    if (visit.status === 'ausente') return `<button class="btn btn-secondary btn-sm" data-action="visit-reschedule" data-visit="${visit.id}" type="button">${icon('calendar')}Reagendar</button>`;
    if (visit.status === 'proxima') return `
      <button class="btn btn-secondary btn-sm" data-patient="${patient.id}" type="button">${icon('user')}Ver ficha</button>
      <button class="btn btn-ghost btn-sm" data-action="visit-reschedule" data-visit="${visit.id}" type="button">${icon('calendar')}Reagendar</button>`;
    return `
      <button class="btn btn-primary btn-sm" data-action="visit-start" data-visit="${visit.id}" type="button">${icon('play')}Iniciar visita</button>
      <button class="btn btn-ghost btn-sm" data-action="visit-miss" data-visit="${visit.id}" type="button">${icon('x')}Não estava em casa</button>
      <button class="btn btn-ghost btn-sm" data-action="visit-reschedule" data-visit="${visit.id}" type="button">${icon('calendar')}Reagendar</button>`;
  })();
  return `<article class="visit-card ${cls}">
    <span class="visit-order">${isDone ? icon('check') : isMissed ? icon('x') : index}</span>
    <div class="visit-main">
      <div class="visit-head">
        <div>
          <button class="inline-link visit-name" data-patient="${patient.id}" type="button">${esc(patient.name)}</button>
          <div class="visit-address">${icon('map-pin')} ${esc(patient.address)}</div>
        </div>
        <span class="visit-time">${fmtTime(visit.time)}</span>
      </div>
      <div class="visit-tags">
        ${tag(visit.priority, priorityTone)}
        ${tag(visit.type, 'green')}
        ${visitStatusTag(visit)}
        ${visit.daysLate ? tag(`Venceu em ${fmtDateShort(visit.date)}`, 'gray') : ''}
      </div>
      <p class="small muted" style="margin-top:.4rem">${esc(visit.reason)}</p>
      <div class="visit-actions">${actions}</div>
    </div>
  </article>`;
}
function conferenceVisits() {
  return dayVisits(state.visitDate)
    .sort((a, b) => visitAddress(a).localeCompare(visitAddress(b), 'pt-BR', { numeric: true, sensitivity: 'base' }) || a.time.localeCompare(b.time));
}
/* Com a base real ligada, o dia de visitas usa os endereços reais do SISS local.
   Cada casa é um endereço: os moradores do mesmo número aparecem juntos. */
let realVisitCache = { key: '', flat: [] };
function realVisitDay(date) {
  if (!state.largeBase) return null;
  const scope = typeof visitScope === 'function' ? visitScope() : 'unidade';
  const ref = typeof visitScopeReference === 'function' ? visitScopeReference() : { team: '', microarea: '' };
  const hasTerritory = typeof TERRITORY !== 'undefined' && TERRITORY.length > 0;
  const territoryKey = typeof TERRITORY !== 'undefined'
    ? `${TERRITORY.length}:${typeof TERRITORY_META !== 'undefined' ? (TERRITORY_META.version || '') : ''}`
    : '0';
  const aliasKey = typeof streetAliases === 'function' ? JSON.stringify(streetAliases()) : '';
  const key = `${date}|${PATIENTS.length}|${territoryKey}|${aliasKey}|${scope}|${ref.team}|${ref.microarea}`;
  if (realVisitCache.key === key) return realVisitCache.flat;
  const areaOf = patient => typeof patientAreaLabel === 'function'
    ? patientAreaLabel(patient)
    : String(patient.team || '').trim();
  const microOf = patient => typeof patientTerritoryMicroarea === 'function'
    ? patientTerritoryMicroarea(patient)
    : String(patient.microarea || '').trim();
  const inScope = patient => {
    /* Com a planilha da unidade importada, visita é só endereço que a
       planilha reconhece. Rua fora dela não entra em nenhuma abrangência. */
    if (hasTerritory && !areaOf(patient)) return false;
    if (scope === 'unidade') return true;
    if (scope === 'area') return !ref.team || normalize(areaOf(patient)) === normalize(ref.team);
    return !ref.microarea || microOf(patient) === String(ref.microarea).trim();
  };
  const grouped = new Map();
  PATIENTS.forEach(patient => {
    if (!inScope(patient)) return;
    const address = String(patient.address || '').trim();
    if (!/,\s*\d/.test(address) || /não informado/i.test(address)) return;
    const info = visitAddressCanonical(address);
    /* Cadastro sem número confirmado continua visível como endereço próprio,
       sem juntar a rua inteira nem ser escondido do dia. */
    const groupKey = info.houseKey || address;
    if (!groupKey) return;
    if (!grouped.has(groupKey)) {
      grouped.set(groupKey, {
        key: groupKey,
        address: info.houseKey ? info.displayAddress : address,
        street: info.houseKey ? info.streetLabel : (info.streetLabel || info.street),
        numberValue: info.houseKey ? info.numberValue : 0,
        patients: []
      });
    }
    grouped.get(groupKey).patients.push(patient);
  });
  const houses = [...grouped.values()]
    .sort((a, b) => a.street.localeCompare(b.street, 'pt-BR', { sensitivity: 'base' })
      || a.numberValue - b.numberValue
      || a.address.localeCompare(b.address, 'pt-BR', { numeric: true, sensitivity: 'base' }));
  const flat = [];
  houses.forEach((house, index) => {
    const minutes = 8 * 60 + (index * 5) % (9 * 60);
    const time = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
    house.patients.forEach(patient => {
      flat.push({
        id: `realv-${patient.id}-${date}`,
        patientId: patient.id,
        date,
        time,
        status: 'pendente',
        priority: /alto|crônico|cronico/i.test(String(patient.risk || '')) ? 'Prioridade 1' : 'Prioridade 2',
        type: 'Visita domiciliar',
        reason: String(patient.summary || '').trim() || 'Acompanhamento da equipe'
      });
    });
  });
  realVisitCache = { key, flat };
  return flat;
}
function dayVisits(date) {
  const real = realVisitDay(date);
  if (real) return real;
  return VISITS.filter(visit => visit.date === date);
}
/* Visitas do dia real não entram no array VISITS de demonstração; para marcar,
   salvar e enviar, a fonte é o dia gerado da base real (ou o demo, sem base). */
function visitSourceAll() {
  const dates = new Set([
    ...(Array.isArray(state.savedVisitDays) ? state.savedVisitDays : []),
    state.visitDate,
    TODAY
  ].filter(Boolean));
  const map = new Map();
  dates.forEach(date => dayVisits(date).forEach(visit => map.set(visit.id, visit)));
  return [...map.values()];
}
function visitPatient(visit) {
  return patientById(visit.patientId);
}
function visitAddress(visit) {
  const patient = visitPatient(visit);
  if (!patient) return 'Endereço não informado';
  return visitAddressCanonical(patient.address).displayAddress || 'Endereço não informado';
}
function visitAddressKey(visit) {
  const patient = visitPatient(visit);
  if (!patient) return visit.id;
  return visitHouseKey(patient.address) || String(patient.address || visit.id);
}
function visitOutcome(visit) {
  if (state.visitOutcomes[visit.id]) return state.visitOutcomes[visit.id];
  if (visit.status === 'concluida') return 'realizada';
  if (visit.status === 'ausente') return 'nao';
  return 'pendente';
}
/* Um endereço reúne todos os moradores visitados no mesmo dia, pela rua
   padronizada + número. O complemento fica como detalhe e não separa casas. */
function visitAddressGroups(list = conferenceVisits()) {
  const map = new Map();
  list.forEach(visit => {
    const patient = visitPatient(visit);
    if (!patient) return;
    const info = visitAddressCanonical(patient.address);
    const key = info.houseKey || String(patient.address || visit.id);
    const rawAddress = String(patient.address || '').trim();
    if (!map.has(key)) {
      map.set(key, {
        key,
        address: info.houseKey ? info.displayAddress : (rawAddress || 'Endereço não informado'),
        street: info.houseKey
          ? info.streetLabel
          : String(rawAddress || '').replace(/,\s*\d.*$/, '').trim(),
        numberValue: info.houseKey ? info.numberValue : 0,
        complements: [],
        rawAddresses: [],
        visits: [], patients: [], time: visit.time
      });
    }
    const group = map.get(key);
    group.visits.push(visit);
    group.patients.push(patient);
    if (rawAddress && !group.rawAddresses.includes(rawAddress)) group.rawAddresses.push(rawAddress);
    if (info.complement && !group.complements.includes(info.complement)) group.complements.push(info.complement);
    if (visit.time < group.time) group.time = visit.time;
  });
  map.forEach(group => {
    group.complements.sort((a, b) => a.localeCompare(b, 'pt-BR'));
    group.complementText = group.complements.join(' · ');
    /* A área vem da planilha do território da unidade. Nomes de equipe do
       SISS continuam guardados no cadastro, mas não entram no filtro por
       área: eram eles que faziam "Área" voltar vazia. */
    group.teams = [...new Set(group.patients
      .map(patient => typeof patientAreaLabel === 'function' ? patientAreaLabel(patient) : String(patient.territoryArea || '').trim())
      .filter(Boolean))];
    group.microareas = [...new Set(group.patients
      .map(patient => typeof patientTerritoryMicroarea === 'function' ? patientTerritoryMicroarea(patient) : String(patient.microarea || '').trim())
      .filter(Boolean))];
  });
  /* Rua em ordem alfabética e, dentro dela, número em ordem numérica: "8"
     vem antes de "100" e os zeros à esquerda não mudam o lugar. */
  return [...map.values()].sort((a, b) =>
    String(a.street || '').localeCompare(String(b.street || ''), 'pt-BR', { sensitivity: 'base' })
    || (a.numberValue || 0) - (b.numberValue || 0)
    || a.address.localeCompare(b.address, 'pt-BR', { numeric: true, sensitivity: 'base' }));
}
function addressOutcome(group) {
  const values = [...new Set(group.visits.map(visit => visitOutcome(visit)))];
  if (values.length === 1) return values[0];
  return values.includes('pendente') ? 'pendente' : 'misto';
}
function visitDayDates() {
  return [...new Set(VISITS.map(visit => visit.date))].sort().reverse();
}
function visitDayLabel(date) {
  if (!date) return '—';
  return `${fmtDateShort(date)} • ${WEEKDAYS[parseISO(date).getDay()]}`;
}
function visitSentFor(date) {
  const sent = state.visitSent[date] || {};
  /* Versões antigas gravavam a chave "arbo"; aceitar as duas evita que o
     selo volte a "pendente" em quem já enviou. */
  if (sent.arbo && !sent.arboviroses) return Object.assign({}, sent, { arboviroses: sent.arbo });
  return sent;
}
function savedVisitDayList() {
  const dates = [...new Set([...state.savedVisitDays, ...Object.keys(state.visitSent)])];
  return dates.sort().reverse();
}
function visitDayCounts(date) {
  const list = dayVisits(date);
  const groups = visitAddressGroups(list);
  const done = groupListCount(groups, 'realizada');
  const missed = groupListCount(groups, 'nao');
  /* O cartão mostra as pessoas dos endereços já marcados, que são as que
     entram no envio — não os moradores de todo o recorte do dia. */
  const marked = groups.filter(group => ['realizada', 'nao'].includes(addressOutcome(group)));
  const people = marked.reduce((total, group) => total + group.patients.length, 0);
  return { addresses: groups.length, people, done, missed, pending: Math.max(0, groups.length - done - missed) };
}
function groupListCount(groups, outcome) {
  return groups.filter(group => addressOutcome(group) === outcome).length;
}
function selectedConferenceVisits() {
  return visitSourceAll().filter(visit => state.visitSelection.includes(visit.id));
}
function visitStreetOptions() {
  /* Ruas com e sem acento são a mesma rua: "São João" e "Sao Joao" não
     podem aparecer como duas opções nem escapar do filtro uma da outra. */
  const streets = new Map();
  visibleVisitScopeGroups().forEach(group => {
    const street = String(group.street || '').trim();
    if (!street) return;
    const key = normalize(street);
    if (!street || streets.has(key)) return;
    streets.set(key, street);
  });
  return [...streets.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}
/* Abrangência do filtro de endereços: a pessoa quase sempre trabalha na
   própria micro área, mas pode precisar da área da equipe ou da unidade. */
const VISIT_SCOPES = ['microarea', 'area', 'unidade'];
const VISIT_SCOPE_LABELS = { microarea: 'Micro área', area: 'Área', unidade: 'Unidade' };
function visitScope() {
  const choice = VISIT_SCOPES.includes(state.visitScope) ? state.visitScope : 'area';
  const ref = visitScopeReference();
  if (choice === 'microarea' && !ref.microarea) return ref.team ? 'area' : 'unidade';
  if (choice === 'area' && !ref.team) return 'unidade';
  return choice;
}
function visitScopeReference() {
  const me = typeof currentProfessional === 'function' ? currentProfessional() : null;
  /* A abrangência é a de quem está usando o programa. O plano do SissAuto
     (campos do formulário oficial) não manda na identidade da equipe. */
  const microarea = String((me && hasMicroarea(me) ? me.microarea : '') || '').trim();
  let team = String((me && me.team) || '').trim();
  /* Identidade antiga podia guardar o nome de equipe do SISS. Com território
     importado, vale a área da planilha; sem correspondência, a abrangência
     cai para a unidade em vez de filtrar por um nome que ninguém tem. */
  if (typeof TERRITORY !== 'undefined' && TERRITORY.length) {
    const valid = typeof isTerritoryArea === 'function' && isTerritoryArea(team);
    if (!valid) {
      const area = me && typeof professionalArea === 'function' ? professionalArea(me.name) : '';
      team = area && (!isTerritoryArea || isTerritoryArea(area)) ? area : '';
    }
  }
  return { microarea, team };
}
/* Sem equipe escolhida, a área mostrada é a maior equipe da base real. */
let dominantTeamCache = { length: -1, team: '', microarea: '' };
function dominantTeam() {
  if (!state.largeBase) return '';
  if (dominantTeamCache.length === PATIENTS.length) return dominantTeamCache.team;
  const teams = new Map();
  const micros = new Map();
  PATIENTS.forEach(patient => {
    const team = String(patient.team || '').trim();
    const micro = String(patient.microarea || '').trim();
    if (team && !/não informada|sem área/i.test(team)) teams.set(team, (teams.get(team) || 0) + 1);
    if (micro && micro !== '00') micros.set(micro, (micros.get(micro) || 0) + 1);
  });
  const best = map => [...map.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  dominantTeamCache = { length: PATIENTS.length, team: best(teams), microarea: best(micros) };
  return dominantTeamCache.team;
}
function dominantMicroarea() {
  dominantTeam();
  return dominantTeamCache.microarea;
}
function visitScopeLabel() {
  const scope = visitScope();
  const ref = visitScopeReference();
  const hasTerritory = typeof TERRITORY !== 'undefined' && TERRITORY.length > 0;
  if (scope === 'microarea' && ref.microarea) return `${VISIT_SCOPE_LABELS[scope]} ${ref.microarea}`;
  if (scope === 'area' && ref.team) return hasTerritory ? teamLabel(ref.team) : 'Área da equipe';
  return VISIT_SCOPE_LABELS[scope];
}
/* Só entra na troca o que tem referência real: sem microárea na identidade,
   o botão não para numa opção vazia; sem área, ele cai direto para Unidade. */
function visitScopeOrder() {
  const ref = visitScopeReference();
  const order = [];
  if (ref.microarea) order.push('microarea');
  if (ref.team) order.push('area');
  order.push('unidade');
  return order;
}
function visitScopeMatches(group) {
  const scope = visitScope();
  if (scope === 'unidade') return true;
  const ref = visitScopeReference();
  if (scope === 'area') {
    if (!ref.team) return true;
    const target = normalize(ref.team);
    return group.teams.some(team => normalize(team) === target);
  }
  if (!ref.microarea) return true;
  const micro = String(ref.microarea).trim();
  return group.microareas.some(value => String(value).trim() === micro);
}
function visibleVisitScopeGroups() {
  return visitAddressGroups().filter(visitScopeMatches);
}
function visitScopeHint(count, total = count) {
  const scope = visitScope();
  const ref = visitScopeReference();
  const hasTerritory = typeof TERRITORY !== 'undefined' && TERRITORY.length > 0;
  const where = scope === 'microarea' && ref.microarea
    ? `micro área ${ref.microarea}`
    : scope === 'area' && ref.team
      ? (hasTerritory ? `área da ${teamLabel(ref.team)}` : 'área da equipe')
      : 'toda a unidade';
  const shown = total > count ? `Mostrando ${count} de ${total.toLocaleString('pt-BR')}` : `${count}`;
  return `${shown} endereço${total === 1 ? '' : 's'} em ${where}. Busque pelo número da casa ou toque no filtro para trocar entre Micro área, Área e Unidade.`;
}
function visitMatchGroup(group, query) {
  if (state.visitStreet !== 'todas' && normalize(group.street) !== normalize(state.visitStreet)) return false;
  if (!query) return true;
  const haystack = [
    group.address,
    group.complementText || '',
    ...(group.rawAddresses || []),
    ...group.patients.map(p => p.name)
  ].join(' ').toLowerCase();
  return haystack.includes(query);
}
const VISIT_PAGE_SIZE = 60;
function visibleVisitGroupsAll() {
  const query = String(state.visitQuery || '').trim().toLowerCase();
  return visibleVisitScopeGroups().filter(group => visitMatchGroup(group, query));
}
function visibleVisitPageCount() {
  return Math.max(1, Math.ceil(visibleVisitGroupsAll().length / VISIT_PAGE_SIZE));
}
function visibleVisitGroups() {
  const all = visibleVisitGroupsAll();
  const pages = Math.max(1, Math.ceil(all.length / VISIT_PAGE_SIZE));
  let page = Math.max(1, Math.min(pages, Number(state.visitPage) || 1));
  state.visitPage = page;
  const start = (page - 1) * VISIT_PAGE_SIZE;
  return all.slice(start, start + VISIT_PAGE_SIZE);
}
function visibleVisitTotal() {
  const query = String(state.visitQuery || '').trim().toLowerCase();
  return visibleVisitScopeGroups().filter(group => visitMatchGroup(group, query)).length;
}

/* ---------- Plano do SissAuto (contrato plano.json v3) ---------- */

const ARBO_UNIDADES = [
  'CLÍNICA DA FAMÍLIA I NOVO HORIZONTE',
  'CLÍNICA DA FAMÍLIA ALMERINDA CHAVES',
  'CLÍNICA DA FAMÍLIA HORTOLÂNDIA',
  'CLÍNICA DA FAMÍLIA PONTE SÃO JOÃO',
  'PSF VILA ANA',
  'UBS AGAPEAMA',
  'UBS ANHANGABAÚ',
  'UBS APARECIDA',
  'UBS CAXAMBÚ',
  'UBS CENTRAL',
  'UBS COLÔNIA',
  'UBS COMERCIAL',
  'UBS CORRUPIRA',
  'UBS ELOY CHAVES',
  'UBS ESPLANADA',
  'UBS FAZENDA GRANDE',
  'UBS GUANABARA',
  'UBS IVOTURUCAIA',
  'UBS JARDIM DO LAGO',
  'UBS JUNDIAÍ MIRIM',
  'UBS MARINGÁ',
  'UBS MARLENE',
  'UBS MORADA DAS VINHAS',
  'UBS PARQUE CENTENÁRIO',
  'UBS PITANGUEIRAS',
  'UBS RAMI',
  'UBS RETIRO',
  'UBS RIO ACIMA',
  'UBS RIO BRANCO',
  'UBS RUI BARBOSA',
  'UBS SANTA GERTRUDES',
  'UBS SÃO CAMILO',
  'UBS SARAPIRANGA',
  'UBS TAMOIO',
  'UBS TARUMA',
  'UBS TULIPAS',
  'USF II DR JOSE RODOLFO ZIMMERMANN DIAS'
];

/* "Rua das Acácias, 128" vira rua + número; o número pode vir com "s/n".
   O complemento é o que vem depois do número, nunca o número da casa. */
function splitVisitAddress(address) {
  const info = visitAddressCanonical(address);
  return {
    rua: info.street ? info.streetLabel : info.raw,
    numero: info.number || info.rawNumber || '',
    complemento: info.complement
  };
}

/* Um plano por bairro: o formulário oficial recebe UM bairro por envio e o
 * SissAuto envia uma casa por vez, deduplicando moradores da mesma casa. */
function buildSissAutoPlans(channel = 'arboviroses') {
  const selected = selectedConferenceVisits();
  const cfg = state.integrations.sissauto || {};
  /* A microárea do plano é a dos endereços marcados. Se o dia mistura
     microáreas, o plano não chuta uma delas. */
  const selectedMicros = new Set(selected.map(visit => {
    const patient = patientById(visit.patientId);
    return patient ? String(patient.microarea || '').trim() : '';
  }).filter(Boolean));
  const planMicroarea = selectedMicros.size === 1
    ? [...selectedMicros][0]
    : (selectedMicros.size ? '' : String(cfg.microarea || '').trim());
  const buckets = new Map();
  selected.forEach(visit => {
    const patient = patientById(visit.patientId);
    if (!patient) return;
    const outcome = visitOutcome(visit);
    if (outcome !== 'realizada' && outcome !== 'nao') return;
    const { rua, numero, complemento } = splitVisitAddress(patient.address);
    const bairro = String(cfg.bairro || '').trim();
    const key = normalize(bairro) || 'sem bairro';
    if (!buckets.has(key)) buckets.set(key, { bairro, dias: new Map(), casas: new Set(), pessoas: 0 });
    const bucket = buckets.get(key);
    if (!bucket.dias.has(visit.date)) bucket.dias.set(visit.date, []);
    bucket.dias.get(visit.date).push({
      cns: String(patient.cns || '').replace(/\D+/g, ''),
      nome: patient.name,
      rua,
      numero,
      complemento,
      status: outcome === 'realizada' ? 'realizada' : 'nao',
      acompanhamento: []
    });
    bucket.casas.add(visitHouseKey(patient.address) || `${normalize(rua)}|${normalize(numero)}`);
    bucket.pessoas += 1;
  });

  return [...buckets.values()].map(bucket => {
    const dias = [...bucket.dias.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, pessoas]) => ({ data: fmtDate(date), pessoas }));
    return {
      plano: {
        versao: 3,
        alvo: channel === 'siss' ? ['issonline'] : ['arboviroses'],
        profissional: typeof sissAgentFullName === 'function' ? sissAgentFullName() : String(cfg.agente || '').trim(),
        microarea: planMicroarea,
        bairro: bucket.bairro,
        unidade: String(cfg.unidade || '').trim(),
        dias
      },
      casas: bucket.casas.size,
      pessoas: bucket.pessoas,
      dias: dias.length,
      bairro: bucket.bairro
    };
  });
}

function sissAutoPlanFileName(plan, channel = 'arboviroses') {
  const slug = String(plan.bairro || 'bairro')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'bairro';
  const dia = plan.dias.length === 1
    ? plan.dias[0].data.split('/').reverse().join('-')
    : TODAY;
  return `sisauto-${channel === 'siss' ? 'sissonline' : 'arboviroses'}-${slug}-${dia}.json`;
}

function planTotals(plans) {
  return plans.reduce((acc, item) => ({
    planos: acc.planos + 1,
    casas: acc.casas + item.casas,
    pessoas: acc.pessoas + item.pessoas
  }), { planos: 0, casas: 0, pessoas: 0 });
}

/* ---------- Foto do endereço ---------- */

function visitPhotoStore() {
  if (!state.visitPhotos || typeof state.visitPhotos !== 'object') state.visitPhotos = {};
  return state.visitPhotos;
}
function visitPhotoKeys(group) {
  const keys = [];
  const add = value => {
    const key = normalize(value || '');
    if (key && !keys.includes(key)) keys.push(key);
  };
  if (!group) return keys;
  add(group.key);
  add(group.address);
  (Array.isArray(group.rawAddresses) ? group.rawAddresses : []).forEach(add);
  return keys;
}
function visitPhotoKey(group) {
  return normalize((group && (group.key || group.address)) || '');
}
function visitPhotoFor(group) {
  const store = visitPhotoStore();
  const photos = visitPhotoKeys(group).map(key => store[key]).filter(Boolean);
  if (!photos.length) return null;
  return photos.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')))[0];
}
function visitPhotoCompress(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        /* A foto do endereço é para reconhecer a casa, não para imprimir:
           reduzir antes de guardar mantém a base leve no armazenamento local. */
        const max = 900;
        const scale = Math.min(1, max / Math.max(image.width, image.height));
        const width = Math.max(1, Math.round(image.width * scale));
        const height = Math.max(1, Math.round(image.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0, width, height);
        let dataUrl = canvas.toDataURL('image/webp', 0.72);
        if (!dataUrl.startsWith('data:image/webp')) dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        resolve({ dataUrl, width, height });
      };
      image.onerror = reject;
      image.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
function visitPhotoApply(group, file) {
  if (!group) return;
  if (!file || !/^image\//.test(file.type || '')) {
    toast('Escolha um arquivo de imagem.', 'error');
    return;
  }
  visitPhotoCompress(file).then(result => {
    const store = visitPhotoStore();
    /* A casa agora tem uma chave só: a foto antiga presa ao endereço com
       complemento é migrada para essa chave ao trocar/adicionar. */
    visitPhotoKeys(group).forEach(key => { delete store[key]; });
    store[visitPhotoKey(group)] = {
      dataUrl: result.dataUrl,
      width: result.width,
      height: result.height,
      at: new Date().toISOString()
    };
    if (typeof savePrefs === 'function') savePrefs();
    if (typeof render === 'function') render(true);
    openVisitAddressModal(group.key);
    toast('Foto do endereço salva.');
  }).catch(() => toast('Não foi possível usar essa imagem.', 'error'));
}
function visitPhotoPaste() {
  const modal = document.querySelector('[data-visit-photo-modal]');
  if (!modal) return;
  const group = visitAddressGroups().find(item => item.key === modal.dataset.addressKey);
  if (!group) return;
  const host = window.chrome && window.chrome.webview && window.chrome.webview.hostObjects
    ? window.chrome.webview.hostObjects.jaciHost
    : null;
  if (host && typeof host.ReadClipboardImage === 'function') {
    host.ReadClipboardImage().then(raw => {
      if (raw) {
        const bytes = Uint8Array.from(atob(String(raw)), character => character.charCodeAt(0));
        visitPhotoApply(group, new File([bytes], 'endereco.png', { type: 'image/png' }));
        return;
      }
      visitPhotoPasteFromBrowser(group);
    }).catch(() => visitPhotoPasteFromBrowser(group));
    return;
  }
  visitPhotoPasteFromBrowser(group);
}
function visitPhotoPasteFromBrowser(group) {
  if (!navigator.clipboard || !navigator.clipboard.read) {
    toast('Use Ctrl+V para colar a imagem.', 'error');
    return;
  }
  navigator.clipboard.read().then(async items => {
    for (const item of items) {
      const type = (item.types || []).find(value => value.startsWith('image/'));
      if (!type) continue;
      const blob = await item.getType(type);
      visitPhotoApply(group, new File([blob], 'endereco', { type }));
      return;
    }
    toast('A área de transferência não tem imagem. Copie uma foto antes de tocar em Colar.', 'error');
  }).catch(() => toast('Não foi possível ler a área de transferência. Use Ctrl+V.', 'error'));
}
function visitPhotoDelete(group) {
  if (!group) return;
  if (!confirm('Excluir a foto deste endereço?')) return;
  const store = visitPhotoStore();
  visitPhotoKeys(group).forEach(key => { delete store[key]; });
  if (typeof savePrefs === 'function') savePrefs();
  if (typeof render === 'function') render(true);
  openVisitAddressModal(group.key);
  toast('Foto do endereço removida.');
}
function visitAddressPhotoHtml(group) {
  const photo = visitPhotoFor(group);
  return `<div class="visit-address-photo">
    ${photo
      ? `<img src="${esc(photo.dataUrl)}" alt="Foto do endereço ${esc(group.address)}">`
      : `<div class="visit-address-photo-empty">${icon('map-pin')}<span>Sem foto deste endereço</span></div>`}
    <div class="visit-address-photo-actions">
      <button class="btn btn-secondary btn-sm" type="button" data-action="visit-photo-pick">${icon('upload')}${photo ? 'Trocar foto' : 'Adicionar foto'}</button>
      <button class="btn btn-ghost btn-sm" type="button" data-action="visit-photo-paste">Colar</button>
      ${photo ? `<button class="btn btn-ghost btn-sm" type="button" data-action="visit-photo-delete">Excluir foto</button>` : ''}
      <input type="file" accept="image/*" hidden data-visit-photo-input>
    </div>
    <p class="small muted">A foto fica salva neste computador. Ao escolher uma imagem, o Jaci reduz o tamanho automaticamente. Também dá para colar com Ctrl+V.</p>
  </div>`;
}
function openVisitAddressModal(key) {
  const group = visitAddressGroups().find(item => item.key === key);
  if (!group) {
    toast('Endereço não encontrado nesta lista.', 'error');
    return;
  }
  const residents = group.patients.map(patient => `<button class="visit-resident-btn" type="button" data-action="visit-resident" data-patient="${esc(patient.id)}">
    <span class="visit-resident-name">${esc(patient.name)}</span>
    <span class="visit-resident-detail">${esc(patient.cadastro ? `Cadastro ${patient.cadastro}` : 'Sem cadastro')}${patient.age ? ` · ${patient.age} anos` : ''}</span>
  </button>`).join('');
  showModal({
    title: 'Endereço',
    subtitle: esc(group.address),
    size: 'modal-lg',
    body: `<div class="visit-address-modal" data-visit-photo-modal data-address-key="${esc(group.key)}">
      ${visitAddressPhotoHtml(group)}
      <div class="visit-address-residents">
        <h4>${group.patients.length} ${group.patients.length === 1 ? 'morador' : 'moradores'}</h4>
        ${group.complementText ? `<p class="small muted">Complemento: ${esc(group.complementText)}</p>` : ''}
        <div class="visit-resident-list">${residents}</div>
        <p class="small muted">Toque em um morador para abrir o cadastro dele.</p>
      </div>
    </div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>`
  });
  const input = document.querySelector('[data-visit-photo-input]');
  if (input) {
    input.addEventListener('change', () => {
      const file = input.files && input.files[0];
      if (file) visitPhotoApply(group, file);
    });
  }
}
document.addEventListener('paste', event => {
  const modal = document.querySelector('[data-visit-photo-modal]');
  if (!modal) return;
  const group = visitAddressGroups().find(item => item.key === modal.dataset.addressKey);
  if (!group) return;
  const items = event.clipboardData ? [...event.clipboardData.items] : [];
  const imageItem = items.find(item => String(item.type || '').startsWith('image/'));
  if (!imageItem) return;
  event.preventDefault();
  visitPhotoApply(group, imageItem.getAsFile());
});

function visitAddressList() {
  const groups = visibleVisitGroups();
  if (!groups.length) {
    return `<div class="visit-empty">${icon('map-pin')}<span><strong>Nenhum endereço em ${esc(visitScopeLabel())} com esse filtro.</strong><span>Troque a data, limpe a busca, ajuste a rua ou toque em “${esc(visitScopeLabel())}” para ampliar a abrangência.</span></span></div>`;
  }
  return groups.map(group => {
    const ids = group.visits.map(visit => visit.id);
    const outcome = addressOutcome(group);
    const resumo = group.patients.map(patient => patient.name).join(' • ');
    const pending = outcome === 'pendente' || outcome === 'misto';
    const hasPhoto = Boolean(visitPhotoFor(group));
    return `<div class="visit-select-row${pending ? ' is-pending' : ''}${hasPhoto ? ' has-photo' : ''}" data-visit-row="${esc(group.key)}">
      <button class="visit-select-copy" type="button" data-action="visit-address" data-address="${esc(group.key)}" title="Abrir foto e moradores deste endereço">
        <strong>${esc(group.address)}</strong>
        <span class="visit-residents">${group.patients.length} ${group.patients.length === 1 ? 'morador' : 'moradores'} • ${esc(resumo)}${hasPhoto ? ' • com foto' : ''}</span>
      </button>
      <span class="attendance-toggle">
        <button class="${outcome === 'realizada' ? 'is-present' : ''}" data-action="visit-outcome" data-visits="${ids.join(',')}" data-outcome="realizada" type="button" aria-pressed="${outcome === 'realizada'}" title="${outcome === 'realizada' ? 'Toque de novo para desmarcar' : 'Marcar como realizada'}">${icon('check')}Realizada</button>
        <button class="${outcome === 'nao' ? 'is-absent' : ''}" data-action="visit-outcome" data-visits="${ids.join(',')}" data-outcome="nao" type="button" aria-pressed="${outcome === 'nao'}" title="${outcome === 'nao' ? 'Toque de novo para desmarcar' : 'Marcar como não realizada'}">${icon('x')}Não realizada</button>
      </span>
    </div>`;
  }).join('');
}
function visitConferencePanel() {
  const groups = visibleVisitGroups();
  const pending = groups.length - groupListCount(groups, 'realizada') - groupListCount(groups, 'nao');
  const done = groupListCount(groups, 'realizada');
  const missed = groupListCount(groups, 'nao');
  const daySaved = state.savedVisitDays.includes(state.visitDate);
  const streets = visitStreetOptions();
  const dateValue = state.visitDate;
  const scope = visitScope();
  return `<section class="visit-conference" aria-labelledby="visit-conference-title">
    <div class="visit-conference-head">
      <span class="stat-icon green">${icon('map-pin')}</span>
      <div class="visit-conference-copy">
        <h2 id="visit-conference-title">Endereços do dia</h2>
        <p>Marque cada endereço como realizado ou não realizado e salve o dia. O envio ao SISS e às Arboviroses usa os dias salvos.</p>
      </div>
      <div class="visit-conference-summary">
        <strong><span data-visit-selected-count>${groups.length - pending}</span> de ${groups.length}</strong>
        <span>${done} realizada${done === 1 ? '' : 's'} • ${missed} não realizada${missed === 1 ? '' : 's'} • ${pending} sem marcação</span>
        ${daySaved ? `<span class="shared-badge">${icon('check-circle')}Dia salvo</span>` : ''}
        ${(() => {
          const pages = visibleVisitPageCount();
          if (pages <= 1) return '';
          const page = Math.max(1, Math.min(pages, Number(state.visitPage) || 1));
          return `<span class="visit-pager" role="group" aria-label="Página de endereços">
            <button class="btn btn-ghost btn-sm" data-action="visit-page-prev" type="button" ${page <= 1 ? 'disabled' : ''} aria-label="60 endereços anteriores">${icon('chevron-left')}</button>
            <span class="visit-pager-label">Página ${page} de ${pages} • 60 por página</span>
            <button class="btn btn-ghost btn-sm" data-action="visit-page-next" type="button" ${page >= pages ? 'disabled' : ''} aria-label="Próximos 60 endereços">${icon('chevron-right')}</button>
          </span>`;
        })()}
      </div>
    </div>
    <div class="visit-day-bar">
      <label class="visit-date-field">
        <span>Dia da visita</span>
        <input type="date" value="${esc(dateValue)}" max="${TODAY}" data-visit-date aria-label="Dia da visita">
      </label>
      <div class="visit-date-nav">
        <button class="btn btn-secondary btn-sm" data-action="visit-day-prev" type="button" aria-label="Dia anterior">${icon('chevron-left')}</button>
        <button class="btn btn-secondary btn-sm" data-action="visit-day-today" type="button">Hoje</button>
        <button class="btn btn-secondary btn-sm" data-action="visit-day-next" type="button" aria-label="Próximo dia" ${dateValue >= TODAY ? 'disabled' : ''}>${icon('chevron-right')}</button>
      </div>
      <button class="btn btn-secondary visit-scope-btn" data-action="visit-scope" type="button" aria-label="Trocar abrangência do filtro. Agora: ${esc(VISIT_SCOPE_LABELS[scope])}" title="Trocar entre Micro área, Área e Unidade">
        ${icon(scope === 'unidade' ? 'building' : scope === 'area' ? 'users' : 'map-pin')}
        <span data-visit-scope-label>${esc(visitScopeLabel())}</span>
      </button>
      <label class="visit-search">
        <span class="sr-only">Buscar endereço</span>
        ${icon('search')}
        <input type="search" value="${esc(state.visitQuery)}" placeholder="Buscar rua, número ou morador em ${esc(visitScopeLabel().toLowerCase())}" data-visit-search>
      </label>
      <select class="select" data-visit-street aria-label="Filtrar por rua dos endereços reais" title="As ruas vêm dos endereços reais da base importada, não do nome das equipes">
        <option value="todas">Todas as ruas</option>
        ${streets.map(street => `<option value="${esc(street)}" ${state.visitStreet === street ? 'selected' : ''}>${esc(street)}</option>`).join('')}
      </select>
      <button class="btn btn-primary btn-sm visit-save-btn" data-action="visit-save-day" type="button">${icon('save')}Salvar o dia</button>
    </div>
    <p class="visit-scope-hint" data-visit-scope-hint>${icon('info')}${esc(visitScopeHint(groups.length, visibleVisitTotal()))}</p>
    <div class="visit-select-list" id="visit-address-list" aria-live="polite">${visitAddressList()}</div>
    <p class="visit-undone-hint">Toque de novo no mesmo botão para desmarcar. Salvar não envia: escolha os dias na lista acima quando terminar.</p>
  </section>`;
}
function savedDaySelected() {
  const available = savedVisitDayList();
  return (Array.isArray(state.savedDaySelection) ? state.savedDaySelection : []).filter(date => available.includes(date));
}
function savedVisitDaysPanel() {
  const dates = savedVisitDayList();
  const selected = savedDaySelected();
  return `<section class="card saved-days-card" aria-labelledby="saved-days-title">
    <div class="saved-days-head">
      <span class="stat-icon blue">${icon('archive')}</span>
      <div class="saved-days-heading">
        <h2 id="saved-days-title">Dias salvos</h2>
        <p>Selecione um dia para abrir, ou um ou mais para excluir. O envio usa os dias marcados.</p>
      </div>
      <span class="saved-days-count">${dates.length} dia${dates.length === 1 ? '' : 's'}</span>
    </div>
    ${dates.length ? `<div class="saved-days-list">
      ${dates.map(date => {
        const counts = visitDayCounts(date);
        const sent = visitSentFor(date);
        const sissBadge = sent.siss === 'parcial' ? ['SISS parcial', 'amber'] : sent.siss ? ['SISS', 'green'] : ['SISS pendente', 'gray'];
        const arboBadge = sent.arboviroses === 'parcial' ? ['Arboviroses parcial', 'amber'] : sent.arboviroses ? ['Arboviroses', 'clay'] : ['Arboviroses pendente', 'gray'];
        const checked = selected.includes(date);
        return `<label class="saved-day-row${checked ? ' is-selected' : ''}">
          <span class="saved-day-head">
            <input type="checkbox" data-saved-day="${date}" ${checked ? 'checked' : ''} aria-label="Selecionar o dia ${fmtDate(date)}">
            <strong>${fmtDate(date)}</strong>
          </span>
          <span class="saved-day-copy">
            <span>${counts.done} realizada${counts.done === 1 ? '' : 's'} • ${counts.missed} não realizada${counts.missed === 1 ? '' : 's'} • ${counts.people} morador${counts.people === 1 ? '' : 'es'}</span>
          </span>
          <span class="saved-day-badges">
            ${tag(sissBadge[0], sissBadge[1])}
            ${tag(arboBadge[0], arboBadge[1])}
          </span>
        </label>`;
      }).join('')}
    </div>
    <div class="saved-days-actions">
      <span class="saved-day-selection" data-saved-day-count>${selected.length ? `${selected.length} dia${selected.length === 1 ? '' : 's'} selecionado${selected.length === 1 ? '' : 's'}` : 'Nenhum dia selecionado'}</span>
      <button class="btn btn-secondary btn-sm" data-action="visit-day-open-selected" type="button" ${selected.length === 1 ? '' : 'disabled'}>${icon('calendar')}Abrir dia</button>
      <button class="btn btn-secondary btn-sm is-danger" data-action="visit-day-delete-selected" type="button" ${selected.length ? '' : 'disabled'}>${icon('trash')}Excluir</button>
      <span class="spacer"></span>
      <button class="btn btn-secondary btn-sm" data-action="visit-send-days" data-channel="siss" type="button" ${selected.length ? '' : 'disabled'} title="${selected.length ? 'Enviar os dias marcados ao SISS' : 'Marque pelo menos um dia salvo para enviar'}">${icon('upload')}Enviar ao SISS</button>
      <button class="btn btn-secondary btn-sm" data-action="visit-send-days" data-channel="arboviroses" type="button" ${selected.length ? '' : 'disabled'} title="${selected.length ? 'Enviar os dias marcados às Arboviroses' : 'Marque pelo menos um dia salvo para enviar'}">${icon('bug')}Enviar às Arboviroses</button>
    </div>
    <p class="saved-days-note">O envio usa o login guardado em Configurações → Integrações. O SissOnline trabalha em segundo plano e o andamento aparece na barra lateral; as Arboviroses abrem o painel preenchido. Você pode enviar aos dois canais ao mesmo tempo e continuar usando o Jaci.</p>` : `<div class="visit-empty">${icon('archive')}<span><strong>Nenhum dia salvo ainda.</strong><span>Marque os endereços de um dia e clique em “Salvar o dia”.</span></span></div>`}
  </section>`;
}
function renderVisitas() {
  const counts = visitDayCounts(state.visitDate);
  const saved = savedVisitDayList();
  const pendingSend = saved.filter(date => {
    const sent = visitSentFor(date);
    const complete = value => value === 'completo' || value === true;
    return !complete(sent.siss) || !complete(sent.arboviroses);
  }).length;
  return `<div class="page">
    ${pageHeader({
      eyebrow: 'Modo campo',
      title: 'Visitas',
      description: 'Escolha o dia, marque os endereços visitados e salve. Depois selecione os dias salvos que vão para o SISS e para as Arboviroses.',
      actions: `<button class="btn btn-secondary" data-action="visit-help" type="button">${icon('help')}Como funciona</button>`
    })}

    <div class="field-stats">
      <div class="field-stat"><strong>${counts.addresses.toLocaleString('pt-BR')}</strong><span>endereços no dia</span></div>
      <div class="field-stat"><strong>${counts.done.toLocaleString('pt-BR')}</strong><span>realizadas</span></div>
      <div class="field-stat"><strong>${counts.missed.toLocaleString('pt-BR')}</strong><span>não realizadas</span></div>
      <div class="field-stat"><strong>${pendingSend.toLocaleString('pt-BR')}</strong><span>dias a enviar</span></div>
    </div>

    <div class="stack">
      ${savedVisitDaysPanel()}
      ${visitConferencePanel()}
    </div>
  </div>`;
}
