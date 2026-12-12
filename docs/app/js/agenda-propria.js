'use strict';

/* ============================================================
   AGENDA PRÓPRIA
   ============================================================
   A agenda que a profissional monta no Jaci, independente do SISS.
   O SISS continua disponível ao lado; os dias e horários deixados
   sem configuração manual continuam vindo dele.

   Regras que este motor entende:
   - blocos semanais (com opção de 1ª..5ª semana do mês);
   - duração da vaga, intervalo e quantas pessoas cabem no mesmo horário;
   - filas com espera mínima em dias de trabalho (matriciamento e geral);
   - fila geral dividida em P1 e P2, com P1 passando na frente de P2
     que ainda não foi confirmado;
   - janela de confirmação dos próximos 5 dias de trabalho;
   - uma vaga por dia guardada para atendimento grave inesperado;
   - encaixe (inclusive em vaga já ocupada, com aviso);
   - fechamento pontual do dia com lista de quem precisa ser avisado.
   ============================================================ */

const AP_KEY = 'jaci.agendaPropria.v1';
const AP_VERSION = 1;

const AP_KINDS = {
  matriciamento: { label: 'Matriciamento', tone: 'clay' },
  retorno: { label: 'Retorno', tone: 'green' },
  individual: { label: 'Atendimento individual', tone: 'blue' },
  grupo: { label: 'Grupo', tone: 'purple' },
  coletivo: { label: 'Atividade coletiva', tone: 'amber' },
  reuniao: { label: 'Reunião', tone: 'gray' }
};

const AP_STATUS = {
  aguardando: { label: 'Aguardando atendimento', tone: 'amber' },
  em_atendimento: { label: 'Em atendimento', tone: 'blue' },
  pausado: { label: 'Atendimento pausado', tone: 'gray' },
  encerrado: { label: 'Atendimento encerrado', tone: 'green' },
  encaminhado: { label: 'Encaminhado', tone: 'purple' }
};

const AP_APPt_STATUS = {
  scheduled: { label: 'Marcado', tone: 'blue' },
  done: { label: 'Atendido', tone: 'green' },
  missed: { label: 'Faltou', tone: 'clay' },
  cancelled: { label: 'Cancelado', tone: 'gray' },
  encaixe: { label: 'Encaixe', tone: 'amber' }
};

function apUid(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function apEmptyQueue(id, name, kind, minWait, capacity, tone, priorities) {
  return { id, name, kind, minWait, capacity, tone, priorities: Boolean(priorities) };
}

function apDefaultState() {
  return {
    version: AP_VERSION,
    activeProfessional: '',
    blocks: [],
    queues: [
      apEmptyQueue('matriciamento', 'Matriciamento', 'matriciamento', 3, 10, 'clay', false),
      apEmptyQueue('retorno', 'Retorno', 'retorno', 0, 1, 'green', false),
      apEmptyQueue('geral', 'Geral', 'individual', 3, 1, 'blue', true)
    ],
    patients: [],
    appointments: [],
    closures: [],
    settings: {
      confirmWindow: 5,
      reserveGrave: true,
      horizon: 120,
      blockSissConflict: true
    }
  };
}

function apLoad() {
  const base = apDefaultState();
  try {
    const saved = JSON.parse(localStorage.getItem(AP_KEY) || 'null');
    if (!saved || typeof saved !== 'object') return base;
    const state = Object.assign(base, saved);
    state.version = AP_VERSION;
    if (!Array.isArray(state.blocks)) state.blocks = [];
    if (!Array.isArray(state.patients)) state.patients = [];
    if (!Array.isArray(state.appointments)) state.appointments = [];
    if (!Array.isArray(state.closures)) state.closures = [];
    if (!Array.isArray(state.queues) || !state.queues.length) state.queues = base.queues;
    state.settings = Object.assign(base.settings, saved.settings || {});
    return state;
  } catch (error) {
    return base;
  }
}

let AP = apLoad();

function apSave() {
  try { localStorage.setItem(AP_KEY, JSON.stringify(AP)); } catch (error) { /* storage cheio */ }
}

/* ---------- tempo e datas ---------- */

function apMinutes(hhmm) {
  const text = String(hhmm || '00:00');
  const [h, m] = text.split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}
function apHHMM(min) {
  const value = Math.max(0, Math.round(min));
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
}
function apTimeLabel(hhmm) {
  return String(hhmm || '').replace(':00', 'h').replace(':', 'h');
}
function apKindLabel(kind) {
  return (AP_KINDS[kind] || {}).label || 'Atendimento';
}
function apKindTone(kind) {
  return (AP_KINDS[kind] || {}).tone || 'gray';
}
function apQueueById(id) {
  return AP.queues.find(queue => queue.id === id) || null;
}
function apNthWeekday(iso) {
  return Math.ceil(parseISO(iso).getDate() / 7);
}
function apIsClosed(iso) {
  return AP.closures.some(item => item.date === iso);
}
function apClosureFor(iso) {
  return AP.closures.find(item => item.date === iso) || null;
}
function apBlocksForDate(iso) {
  const day = weekdayOf(iso);
  return AP.blocks.filter(block =>
    Number(block.weekday) === day &&
    (!block.monthlyWeek || Number(block.monthlyWeek) === apNthWeekday(iso)));
}
function apIsWorkday(iso) {
  return apBlocksForDate(iso).length > 0;
}
function apAddWorkdays(fromISO, count) {
  let cursor = fromISO;
  let found = 0;
  let guard = 0;
  while (found < Math.max(0, Number(count) || 0) && guard < 800) {
    guard += 1;
    cursor = addDays(cursor, 1);
    if (apIsWorkday(cursor) && !apIsClosed(cursor)) found += 1;
  }
  return cursor;
}
function apWorkdaysBetween(startISO, endISO) {
  const out = [];
  let cursor = startISO;
  let guard = 0;
  while (cursor <= endISO && guard < 800) {
    guard += 1;
    if (apIsWorkday(cursor) && !apIsClosed(cursor)) out.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return out;
}
function apConfirmCutoff() {
  return apAddWorkdays(TODAY, Number(AP.settings.confirmWindow) || 5);
}
/* Nos dias e horários que a agenda própria não cobre, os compromissos do
   SISS continuam aparecendo — é assim que as duas agendas convivem. */
function apSissEventsForDate(iso) {
  if (typeof EVENTS === 'undefined' || !Array.isArray(EVENTS)) return [];
  const professional = state.agendaProfessional;
  return EVENTS.filter(event => {
    if (!event || event.date !== iso) return false;
    if (event.status === 'cancelado') return false;
    if (professional && professional !== 'todos' && event.professional && event.professional !== professional) return false;
    return true;
  });
}
function apIsConfirmed(appointment) {
  if (!appointment) return false;
  if (appointment.confirmed) return true;
  if (appointment.status !== 'scheduled' && appointment.status !== 'encaixe') return false;
  return appointment.date <= apConfirmCutoff();
}
function apNowMinutes() {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}
function apSlotAlreadyStarted(slot) {
  return slot.date === TODAY && apMinutes(slot.start) <= apNowMinutes();
}

/* ---------- blocos e vagas ---------- */

function apBusyBlocks(iso) {
  return apBlocksForDate(iso).filter(block => ['reuniao', 'grupo', 'coletivo'].includes(block.kind));
}
function apOverlapsBusy(iso, start, end) {
  const a = apMinutes(start);
  const b = apMinutes(end);
  return apBusyBlocks(iso).some(block => {
    const c = apMinutes(block.start);
    const d = apMinutes(block.end);
    return a < d && c < b;
  });
}
/* Confronta a agenda própria com os compromissos que vieram do SISS.
   O Jaci mostra o conflito, mas nunca decide sozinho qual agenda vale. */
function apSissConflictList(startISO, endISO) {
  if (typeof EVENTS === 'undefined' || !Array.isArray(EVENTS)) return [];
  const out = [];
  for (const iso of apWorkdaysBetween(startISO, endISO)) {
    const events = EVENTS.filter(event => event.date === iso && event.status !== 'cancelado');
    if (!events.length) continue;
    const mine = [
      ...apBusyBlocks(iso).map(block => ({ start: block.start, end: block.end, label: block.label || apKindLabel(block.kind) })),
      ...apSlotsForDate(iso).map(slot => ({ start: slot.start, end: slot.end, label: slot.label }))
    ];
    for (const event of events) {
      const match = mine.find(item =>
        apMinutes(item.start) < apMinutes(event.end || event.start) &&
        apMinutes(event.start) < apMinutes(item.end));
      if (match) out.push({ date: iso, event, mine: match });
    }
  }
  return out;
}
function apSlotsForDate(iso) {
  const out = [];
  const busy = apBusyBlocks(iso);
  if (apIsClosed(iso)) return out;
  for (const block of apBlocksForDate(iso)) {
    if (['reuniao', 'grupo', 'coletivo'].includes(block.kind)) continue;
    const duration = Math.max(5, Number(block.duration) || 50);
    const gap = Math.max(0, Number(block.gap) || 0);
    const step = duration + gap;
    const startMin = apMinutes(block.start);
    const endMin = apMinutes(block.end);
    let t = startMin;
    let guard = 0;
    while (t + duration <= endMin && guard < 200) {
      guard += 1;
      const start = apHHMM(t);
      const end = apHHMM(t + duration);
      const overlaps = busy.some(item => apMinutes(start) < apMinutes(item.end) && apMinutes(item.start) < apMinutes(end));
      if (!overlaps) {
        /* Das 8h às 10h as vagas individuais são de demanda espontânea:
           só entram pessoas que buscaram atendimento no dia. */
        const spontaneous = Boolean(block.spontaneous) ||
          (block.kind === 'individual' && t >= 8 * 60 && t < 10 * 60);
        out.push({
          id: `${block.id}@${iso}@${start}`,
          blockId: block.id,
          date: iso,
          start,
          end,
          kind: block.kind,
          queueId: block.queueId || block.kind,
          capacity: Math.max(1, Number(block.capacity) || 1),
          label: block.label || apKindLabel(block.kind),
          spontaneous,
          reserved: false,
          monthlyWeek: block.monthlyWeek || null
        });
      }
      t += step;
    }
  }
  /* Uma vaga de atendimento individual por dia fica guardada para
     atendimento grave inesperado. Ela não entra na fila normal. */
  if (AP.settings.reserveGrave) {
    const candidates = out.filter(slot => slot.kind === 'individual' && !slot.spontaneous);
    if (candidates.length >= 2) candidates[candidates.length - 1].reserved = true;
  }
  return out.sort((a, b) => a.start.localeCompare(b.start));
}
function apSlotsBetween(startISO, endISO) {
  const out = [];
  for (const iso of apWorkdaysBetween(startISO, endISO)) {
    for (const slot of apSlotsForDate(iso)) out.push(slot);
  }
  return out;
}
function apActiveAppointments(dateISO) {
  return AP.appointments.filter(item =>
    item.date === dateISO &&
    item.status !== 'cancelled');
}
function apAppointmentsInSlot(slot) {
  return AP.appointments.filter(item =>
    item.date === slot.date &&
    item.blockId === slot.blockId &&
    item.time === slot.start &&
    item.status !== 'cancelled');
}
function apSlotIsFull(slot) {
  return apAppointmentsInSlot(slot).length >= slot.capacity;
}
function apSlotTone(slot) {
  if (slot.reserved) return 'amber';
  if (slot.spontaneous) return 'clay';
  return apKindTone(slot.kind);
}

/* ---------- pacientes e filas ---------- */

function apPatientById(id) {
  return AP.patients.find(patient => patient.id === id) || null;
}
function apQueueForPatient(patient) {
  return patient ? apQueueById(patient.queueId) : null;
}
function apPatientsInQueue(queueId) {
  return AP.patients.filter(patient =>
    patient.queueId === queueId &&
    !['encerrado', 'encaminhado'].includes(patient.status));
}
function apWaitingInQueue(queueId) {
  return apPatientsInQueue(queueId).filter(patient => patient.status === 'aguardando');
}
function apHasActiveAppointment(patientId) {
  return AP.appointments.some(item =>
    item.patientId === patientId &&
    ['scheduled', 'encaixe'].includes(item.status) &&
    item.date >= TODAY);
}
function apNextFreeSlot(queue, earliestISO, options = {}) {
  if (!queue) return null;
  const kind = queue.kind;
  const start = earliestISO < TODAY ? TODAY : earliestISO;
  const horizon = Number(AP.settings.horizon) || 120;
  let cursor = start;
  let guard = 0;
  while (cursor <= addDays(start, horizon) && guard < 800) {
    guard += 1;
    if (!apIsClosed(cursor)) {
      const slots = apSlotsForDate(cursor)
        .filter(slot => slot.kind === kind)
        .filter(slot => !slot.spontaneous)
        .filter(slot => !apSlotAlreadyStarted(slot))
        .filter(slot => options.allowReserved || !slot.reserved);
      for (const slot of slots) {
        if (!apSlotIsFull(slot)) return slot;
      }
    }
    cursor = addDays(cursor, 1);
  }
  return null;
}
function apEarliestForQueue(patient, queue) {
  const added = patient.addedAt && patient.addedAt < TODAY ? TODAY : (patient.addedAt || TODAY);
  return apAddWorkdays(added, Number(queue.minWait) || 0);
}
function apSortWaiting(a, b) {
  const pa = a.priority === 'P1' ? 0 : 1;
  const pb = b.priority === 'P1' ? 0 : 1;
  if (pa !== pb) return pa - pb;
  const byDate = String(a.addedAt || '').localeCompare(String(b.addedAt || ''));
  if (byDate !== 0) return byDate;
  return String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR');
}
function apReleaseProvisional(queueId) {
  const released = [];
  for (const appointment of AP.appointments) {
    if (appointment.queueId !== queueId) continue;
    if (appointment.status !== 'scheduled') continue;
    if (appointment.source !== 'fila') continue;
    if (apIsConfirmed(appointment)) continue;
    const patient = apPatientById(appointment.patientId);
    if (!patient || patient.status !== 'aguardando') continue;
    appointment.status = 'cancelled';
    appointment.cancelledReason = 'Replanejado para dar passagem a uma prioridade maior.';
    released.push(appointment);
  }
  return released;
}
function apAssignQueue(queueId) {
  const queue = apQueueById(queueId);
  if (!queue) return 0;
  apReleaseProvisional(queueId);
  const waiting = apWaitingInQueue(queueId).slice().sort(apSortWaiting);
  let placed = 0;
  for (const patient of waiting) {
    if (apHasActiveAppointment(patient.id)) continue;
    const earliest = apEarliestForQueue(patient, queue);
    const slot = apNextFreeSlot(queue, earliest);
    if (!slot) continue;
    AP.appointments.push({
      id: apUid('ap'),
      patientId: patient.id,
      queueId: queue.id,
      kind: slot.kind,
      blockId: slot.blockId,
      date: slot.date,
      time: slot.start,
      status: 'scheduled',
      source: 'fila',
      confirmed: slot.date <= apConfirmCutoff(),
      notes: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
    placed += 1;
  }
  return placed;
}
function apAssignWaiting() {
  const order = ['matriciamento', 'retorno', 'geral'];
  let total = 0;
  for (const queueId of order) total += apAssignQueue(queueId);
  for (const queue of AP.queues) {
    if (!order.includes(queue.id)) total += apAssignQueue(queue.id);
  }
  apSave();
  return total;
}
function apNextSlots(queueId, count = 6) {
  const queue = apQueueById(queueId);
  if (!queue) return [];
  const out = [];
  let cursor = TODAY;
  let guard = 0;
  while (out.length < count && guard < 400) {
    guard += 1;
    if (!apIsClosed(cursor)) {
      const slots = apSlotsForDate(cursor)
        .filter(slot => slot.kind === queue.kind && !slot.spontaneous && !slot.reserved && !apSlotAlreadyStarted(slot));
      for (const slot of slots) {
        if (out.length >= count) break;
        if (!apSlotIsFull(slot)) out.push(slot);
      }
    }
    cursor = addDays(cursor, 1);
  }
  return out;
}

/* ---------- texto e componentes ---------- */

function apCount(value) {
  return Number(value || 0).toLocaleString('pt-BR');
}
function apPatientLabel(patient) {
  if (!patient) return 'Pessoa sem cadastro';
  return patient.name || 'Pessoa sem nome';
}
/* Quando o nome digitado já existe na base do SISS/Jaci, a agenda guarda
   apenas a referência. O cadastro clínico continua sendo a fonte única. */
function apFindBasePatient(name) {
  if (typeof PATIENTS === 'undefined' || !Array.isArray(PATIENTS) || !name) return null;
  const target = normalize(name);
  return PATIENTS.find(patient => normalize(patient.name || '') === target) || null;
}
function apApptStatusLabel(status) {
  return (AP_APPt_STATUS[status] || {}).label || status;
}
function apApptStatusTone(status) {
  return (AP_APPt_STATUS[status] || {}).tone || 'gray';
}
function apSummaryTile(value, label, tone = '') {
  return `<div class="summary-tile ${tone}"><strong>${value}</strong><span>${esc(label)}</span></div>`;
}
function apOccupancy(startISO, endISO) {
  let capacity = 0;
  let used = 0;
  const slots = apSlotsBetween(startISO, endISO);
  for (const slot of slots) {
    capacity += slot.capacity;
    used += Math.min(slot.capacity, apAppointmentsInSlot(slot).length);
  }
  return { capacity, used, pct: capacity ? Math.round((used / capacity) * 100) : 0, slots: slots.length };
}

/* ---------- tela principal ---------- */

function apRenderAgenda() {
  const weekStart = mondayOf(state.agendaDate);
  const days = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
  const visibleDays = days.filter(iso => {
    if (state.settings.hideSunday && weekdayOf(iso) === 0) return false;
    if (state.settings.hideSaturday && weekdayOf(iso) === 6) return false;
    return true;
  });
  const occ30 = apOccupancy(TODAY, addDays(TODAY, 30));
  const occ90 = apOccupancy(TODAY, addDays(TODAY, 90));
  const cutoff = apConfirmCutoff();
  const nextFive = apWorkdaysBetween(TODAY, cutoff);
  const upcoming = AP.appointments
    .filter(item => ['scheduled', 'encaixe'].includes(item.status) && item.date >= TODAY && item.date <= cutoff)
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
  const waitingTotal = AP.patients.filter(patient => patient.status === 'aguardando').length;
  const configured = AP.blocks.length > 0;
  const conflicts = AP.settings.blockSissConflict ? apSissConflictList(TODAY, addDays(TODAY, 14)) : [];
  const weekMarkCount = AP.appointments.filter(item => item.status !== 'cancelled' && item.date >= weekStart && item.date <= addDays(weekStart, 6)).length;
  const dayMarkCount = AP.appointments.filter(item => item.status !== 'cancelled' && item.date === state.agendaDate).length;

  return `<div class="page ap-page">
    ${pageHeader({
      eyebrow: 'Agenda própria, independente do SISS',
      title: 'Minha agenda',
      description: 'Monte os dias, os horários e as filas como a sua rotina funciona. O SISS continua ao lado, para os períodos que você deixar sem configuração manual.',
      actions: `<button class="btn btn-secondary" data-action="ap-mode-siss" type="button">${icon('link')}Agenda do SISS</button>
        <button class="btn btn-primary" data-action="ap-config" type="button">${icon('settings')}Configurar agenda</button>`
    })}

    <div class="ap-tabs" role="tablist" aria-label="Visualização da minha agenda">
      <button class="${state.agendaView === 'dia' ? 'is-active' : ''}" data-action="ap-view" data-view="dia" type="button">Dia</button>
      <button class="${state.agendaView === 'semana' ? 'is-active' : ''}" data-action="ap-view" data-view="semana" type="button">Semana</button>
      <span class="spacer"></span>
      <button class="icon-btn" data-action="ap-prev" type="button" aria-label="Período anterior">${icon('chevron-left')}</button>
      <button class="btn btn-ghost btn-sm" data-action="ap-today" type="button">Hoje</button>
      <button class="icon-btn" data-action="ap-next" type="button" aria-label="Próximo período">${icon('chevron-right')}</button>
      <strong class="ap-period">${state.agendaView === 'dia' ? fmtDateLong(state.agendaDate) : `${fmtDateShort(weekStart)} a ${fmtDateShort(addDays(weekStart, 6))}`}</strong>
    </div>

    <div class="report-summary ap-summary">
      ${apSummaryTile(apCount(waitingTotal), 'pessoas aguardando nas filas', 'amber')}
      ${apSummaryTile(apCount(upcoming.length), 'confirmados nos próximos 5 dias de trabalho', 'blue')}
      ${apSummaryTile(`${occ30.pct}%`, 'ocupação dos próximos 30 dias')}
      ${apSummaryTile(`${occ90.pct}%`, 'ocupação dos próximos 90 dias', 'green')}
    </div>

    ${!configured ? `<div class="card ap-empty">
      ${emptyState('calendar', 'Sua agenda ainda não foi desenhada',
        'Comece com um exemplo completo (matriciamento na sexta, retorno na segunda, grupo na terça, reuniões e vagas de demanda espontânea) e ajuste o que precisar. Nada é gravado no SISS.',
        `<button class="btn btn-primary" data-action="ap-config-example" type="button">${icon('sparkles')}Usar o exemplo e ajustar</button>
         <button class="btn btn-secondary" data-action="ap-config" type="button">${icon('plus')}Criar do zero</button>`)}
    </div>` : ''}

    <div class="agenda-layout ap-layout">
      <section class="card agenda-card ap-agenda-card">
        <div class="agenda-card-head">
          <div>
            <h2>${state.agendaView === 'dia' ? 'Compromissos do dia' : 'Semana de trabalho'}</h2>
            <p>${configured ? `${apCount(state.agendaView === 'dia' ? dayMarkCount : weekMarkCount)} ${ (state.agendaView === 'dia' ? dayMarkCount : weekMarkCount) === 1 ? 'marcação' : 'marcações' } ${state.agendaView === 'dia' ? 'no dia escolhido' : 'na semana'} • clique numa vaga para marcar ou encaixar` : 'Configure os blocos de atendimento para ver as vagas.'}</p>
          </div>
          <div class="agenda-head-actions">
            <div class="chip-row">
              ${tag('Matriciamento', 'clay')}${tag('Retorno', 'green')}${tag('Individual', 'blue')}${tag('Reservada', 'amber')}${tag('Espontânea', 'clay')}
            </div>
            <button class="btn btn-secondary btn-sm" data-action="ap-encaixe" type="button">${icon('target')}Encaixe</button>
            <button class="btn btn-primary btn-sm" data-action="ap-queue-add" type="button">${icon('plus')}Adicionar à fila</button>
          </div>
        </div>
        ${configured ? (state.agendaView === 'dia'
          ? `<div class="ap-day">${apDayView(state.agendaDate)}</div>`
          : `<div class="ap-week">${visibleDays.map(iso => `<div class="ap-week-day ${iso === TODAY ? 'is-today' : ''}">${apDayView(iso, true)}</div>`).join('')}</div>`)
          : ''}
      </section>

      <aside class="agenda-rail ap-rail">
        <section class="rail-card">
          <div class="rail-card-head"><div><h2>Filas</h2><p>Quem espera e com qual regra</p></div><button class="icon-btn icon-btn-sm" data-action="ap-queue-add" type="button" aria-label="Adicionar pessoa à fila">${icon('plus')}</button></div>
          <div class="rail-card-body">
            ${AP.queues.map(queue => {
              const waiting = apWaitingInQueue(queue.id);
              const p1 = waiting.filter(item => item.priority === 'P1').length;
              const p2 = waiting.filter(item => item.priority === 'P2').length;
              return `<button class="ap-queue-row" data-action="ap-queue-view" data-queue="${esc(queue.id)}" type="button">
                <span class="ap-queue-dot ${esc(queue.tone)}"></span>
                <span class="ap-queue-copy">
                  <strong>${esc(queue.name)}</strong>
                  <span>${waiting.length ? `${waiting.length} aguardando${queue.priorities ? ` • P1 ${p1} • P2 ${p2}` : ''}` : 'fila vazia'}</span>
                </span>
                <span class="ap-queue-wait">${queue.minWait ? `espera ${queue.minWait} dias` : 'sem espera'}</span>
              </button>`;
            }).join('')}
            <button class="btn btn-ghost btn-sm btn-block" data-action="ap-replan" type="button" style="margin-top:.5rem">${icon('refresh')}Reposicionar as filas</button>
          </div>
        </section>

        <section class="rail-card">
          <div class="rail-card-head"><div><h2>Pessoas na agenda</h2><p>Buscar por situação</p></div><button class="icon-btn icon-btn-sm" data-action="ap-people" type="button" aria-label="Buscar pessoas da agenda">${icon('search')}</button></div>
          <div class="rail-card-body">
            <div class="ap-status-counts">
              ${Object.keys(AP_STATUS).map(key => {
                const count = AP.patients.filter(patient => patient.status === key).length;
                return `<button class="ap-status-count" data-action="ap-people" data-status="${esc(key)}" type="button"><strong>${apCount(count)}</strong><span>${esc(AP_STATUS[key].label)}</span></button>`;
              }).join('')}
            </div>
            <button class="btn btn-ghost btn-sm btn-block" data-action="ap-people" type="button" style="margin-top:.4rem">${icon('search')}Buscar pessoa na agenda</button>
          </div>
        </section>

        <section class="rail-card">
          <div class="rail-card-head"><div><h2>Próximos 5 dias</h2><p>O que já pode ser confirmado</p></div>${tag(`${upcoming.length}`, 'blue')}</div>
          <div class="rail-card-body">
            ${upcoming.length ? `<div class="ap-upcoming">
              ${upcoming.slice(0, 8).map(item => {
                const patient = apPatientById(item.patientId);
                return `<button class="ap-upcoming-row" data-action="ap-appt-open" data-id="${esc(item.id)}" type="button">
                  <strong>${esc(apPatientLabel(patient))}</strong>
                  <span>${fmtDateShort(item.date)} • ${esc(apTimeLabel(item.time))} • ${esc(apKindLabel(item.kind))}</span>
                </button>`;
              }).join('')}
            </div>${upcoming.length > 8 ? `<p class="tiny muted" style="margin:.4rem 0 0">+ ${upcoming.length - 8} marcações nos próximos dias.</p>` : ''}`
              : '<p class="small muted" style="margin:0">Nada confirmado nessa janela. As vagas e as filas continuam livres para mudar.</p>'}
            <button class="btn btn-ghost btn-sm btn-block" data-action="ap-confirm-list" type="button" style="margin-top:.5rem">${icon('check')}Revisar confirmações</button>
          </div>
        </section>

        <section class="rail-card">
          <div class="rail-card-head"><div><h2>Fechamentos</h2><p>Dias fechados e avisos</p></div><button class="icon-btn icon-btn-sm" data-action="ap-close-day" type="button" aria-label="Fechar um dia">${icon('plus')}</button></div>
          <div class="rail-card-body">
            ${AP.closures.length ? AP.closures.slice().sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5).map(item => `<div class="ap-closure-row">
              <span class="exception-date"><strong>${String(parseISO(item.date).getDate()).padStart(2, '0')}</strong><span>${MONTHS_SHORT[parseISO(item.date).getMonth()]}</span></span>
              <span class="exception-copy"><strong>${esc(item.reason || 'Dia fechado')}</strong><span>${esc(item.note || 'Agenda fechada')}</span></span>
              <button class="icon-btn icon-btn-sm" data-action="ap-closure-notices" data-date="${esc(item.date)}" type="button" aria-label="Ver avisos de ${esc(fmtDate(item.date))}">${icon('message')}</button>
              <button class="icon-btn icon-btn-sm is-danger" data-action="ap-closure-remove" data-date="${esc(item.date)}" type="button" aria-label="Reabrir ${esc(fmtDate(item.date))}">${icon('trash')}</button>
            </div>`).join('') : '<p class="small muted" style="margin:0">Nenhum dia fechado. Use para feriado, recesso ou reunião que muda o atendimento.</p>'}
            <button class="btn btn-ghost btn-sm btn-block" data-action="ap-close-day" type="button" style="margin-top:.5rem">${icon('calendar')}Fechar um dia</button>
          </div>
        </section>

        <section class="rail-card">
          <div class="rail-card-head"><div><h2>Origem SISS</h2><p>Como as duas agendas convivem</p></div></div>
          <div class="rail-card-body">
            <p class="small muted" style="margin:0">Os dias e horários que você não configurar aqui continuam vindo do SISS. Quando as duas agendas marcarem o mesmo horário, o Jaci mostra um alerta de conflito — nunca sobrescreve sozinho.</p>
            <div class="divider"></div>
            <div class="row small muted">${icon('info')}${state.largeBase ? 'Agenda do SISS disponível neste computador.' : 'Agenda do SISS ainda não importada neste computador.'}</div>
            ${conflicts.length ? `<div class="divider"></div>
              <div class="ap-conflict-head">${icon('alert-triangle')}<strong>${conflicts.length} conflito${conflicts.length === 1 ? '' : 's'} nos próximos 14 dias</strong></div>
              <div class="ap-conflict-list">
                ${conflicts.slice(0, 5).map(item => `<div class="ap-conflict-row">
                  <strong>${esc(fmtDateShort(item.date))} ${esc(apTimeLabel(item.event.start))}</strong>
                  <span>SISS: ${esc(item.event.title || 'compromisso')} • minha agenda: ${esc(item.mine.label)}</span>
                </div>`).join('')}
              </div>` : (AP.settings.blockSissConflict ? '<div class="row small muted" style="margin-top:.4rem">' + icon('check-circle') + 'Nenhum conflito com o SISS nos próximos 14 dias.</div>' : '')}
          </div>
        </section>
      </aside>
    </div>
  </div>`;
}

function apSissEventRow(event) {
  const meta = (typeof EVENT_META !== 'undefined' && EVENT_META[event.type]) || { label: 'Compromisso', tone: 'gray' };
  const time = event.end ? `${apTimeLabel(event.start)} às ${apTimeLabel(event.end)}` : apTimeLabel(event.start);
  return `<div class="ap-busy siss ${esc(meta.tone)}">
    <span class="ap-busy-time">${esc(apTimeLabel(event.start))}<small>${esc(event.end ? apTimeLabel(event.end) : '')}</small></span>
    <span class="ap-busy-copy"><strong>${esc(event.title || meta.label)}</strong><span>${esc(meta.label)} • veio do SISS${event.professional ? ` • ${esc(event.professional)}` : ''}</span></span>
  </div>`;
}

function apDayView(iso, compact = false) {
  const closed = apIsClosed(iso);
  const closure = apClosureFor(iso);
  const blocks = apBlocksForDate(iso);
  const slots = apSlotsForDate(iso);
  const meetings = blocks.filter(block => ['reuniao', 'grupo', 'coletivo'].includes(block.kind));
  const appointments = apActiveAppointments(iso);
  const dayLabel = compact ? `${WEEKDAYS[weekdayOf(iso)]} ${fmtDateShort(iso)}` : fmtDateLong(iso);
  const ownRanges = [...meetings, ...slots];
  const sissEvents = closed ? [] : apSissEventsForDate(iso)
    .filter(event => !ownRanges.some(range =>
      apMinutes(range.start) < apMinutes(event.end || event.start) &&
      apMinutes(event.start) < apMinutes(range.end)))
    .sort((a, b) => String(a.start).localeCompare(String(b.start)));

  if (!blocks.length) {
    return `<div class="ap-day-empty ${closed ? 'is-closed' : ''}">
      ${compact ? `<strong class="ap-week-title ${iso === TODAY ? 'is-today' : ''}">${esc(dayLabel)}</strong>` : ''}
      ${closed
        ? `<span class="tiny muted">Fechado: ${esc(closure ? closure.reason : '')}</span>`
        : sissEvents.length
          ? `<div class="ap-siss-list">${sissEvents.map(apSissEventRow).join('')}</div>`
          : '<span class="tiny muted">Sem atendimento configurado — o SISS pode preencher este dia.</span>'}
    </div>`;
  }

  return `<div class="ap-day-block ${closed ? 'is-closed' : ''}">
    ${compact ? `<strong class="ap-week-title ${iso === TODAY ? 'is-today' : ''}">${esc(dayLabel)}</strong>` : `<div class="ap-day-title"><strong>${esc(dayLabel)}</strong>${closed ? tag(`Fechado: ${closure ? closure.reason : 'dia fechado'}`, 'clay') : tag(`${appointments.length} ${appointments.length === 1 ? 'marcação' : 'marcações'}`, 'blue')}</div>`}
    ${closed && !compact ? `<div class="ap-closed-note">${icon('alert-circle')}Dia fechado. ${closure ? esc(closure.note || '') : ''} <button class="btn btn-ghost btn-sm" data-action="ap-closure-notices" data-date="${esc(iso)}" type="button">${icon('message')}Ver quem avisar</button></div>` : ''}
    <div class="ap-timeline">
      ${meetings.map(block => {
        const groupPatients = AP.patients.filter(patient => patient.groupId === block.id && !['encerrado', 'encaminhado'].includes(patient.status));
        return `<div class="ap-busy ${esc(apKindTone(block.kind))}">
          <span class="ap-busy-time">${esc(apTimeLabel(block.start))}<small>${esc(apTimeLabel(block.end))}</small></span>
          <span class="ap-busy-copy"><strong>${esc(block.label || apKindLabel(block.kind))}</strong><span>${block.kind === 'grupo' ? `${groupPatients.length} pessoa${groupPatients.length === 1 ? '' : 's'} no grupo${block.monthlyWeek ? ` • ${block.monthlyWeek}ª semana` : ''}` : (block.monthlyWeek ? `${block.monthlyWeek}ª semana do mês` : 'Compromisso da profissional')}</span></span>
        </div>`;
      }).join('')}
      ${slots.map(slot => {
        const filled = apAppointmentsInSlot(slot);
        const full = filled.length >= slot.capacity;
        const tone = apSlotTone(slot);
        return `<div class="ap-slot ${esc(tone)} ${full ? 'is-full' : ''} ${slot.reserved ? 'is-reserved' : ''}">
          <button class="ap-slot-head" data-action="ap-slot-book" data-date="${esc(slot.date)}" data-block="${esc(slot.blockId)}" data-time="${esc(slot.start)}" type="button" title="Marcar nesta vaga">
            <span class="ap-slot-time">${esc(apTimeLabel(slot.start))}<small>${esc(apTimeLabel(slot.end))}</small></span>
            <span class="ap-slot-copy"><strong>${esc(slot.label)}</strong><span>${slot.reserved ? 'Reservada para atendimento grave' : slot.spontaneous ? 'Demanda espontânea do dia' : `${filled.length} de ${slot.capacity} ${slot.capacity === 1 ? 'vaga' : 'vagas'}`}${slot.monthlyWeek ? ` • ${slot.monthlyWeek}ª semana` : ''}</span></span>
            ${slot.capacity > 1 ? `<span class="ap-slot-count">${filled.length}/${slot.capacity}</span>` : ''}
          </button>
          ${filled.length ? `<div class="ap-slot-people">
            ${filled.map(item => {
              const patient = apPatientById(item.patientId);
              return `<button class="ap-person ${esc(apApptStatusTone(item.status))}" data-action="ap-appt-open" data-id="${esc(item.id)}" type="button">
                <span class="ap-person-name">${esc(apPatientLabel(patient))}</span>
                <span class="ap-person-meta">${esc(apApptStatusLabel(item.status))}${item.source === 'encaixe' ? ' • encaixe' : ''}</span>
              </button>`;
            }).join('')}
          </div>` : ''}
        </div>`;
      }).join('')}
      ${sissEvents.length ? `<div class="ap-siss-list">${sissEvents.map(apSissEventRow).join('')}</div>` : ''}
    </div>
  </div>`;
}

/* ---------- configuração ---------- */

function apBlockRow(block) {
  const day = WEEKDAYS_FULL[Number(block.weekday)] || '—';
  const kind = apKindLabel(block.kind);
  const repeat = block.monthlyWeek ? `${block.monthlyWeek}ª semana do mês` : 'toda semana';
  return `<div class="ap-config-row">
    <span class="ap-config-when"><strong>${esc(day)}</strong><span>${esc(apTimeLabel(block.start))} às ${esc(apTimeLabel(block.end))} • ${esc(repeat)}</span></span>
    <span class="ap-config-what"><strong>${esc(block.label || kind)}</strong><span>${esc(kind)} • ${block.kind === 'reuniao' ? 'sem vagas' : `${block.duration} min + ${block.gap} min • ${block.capacity} por horário`}</span></span>
    <span class="spacer"></span>
    <button class="btn btn-ghost btn-sm" data-action="ap-block-edit" data-id="${esc(block.id)}" type="button">${icon('edit')}Editar</button>
    <button class="icon-btn icon-btn-sm is-danger" data-action="ap-block-remove" data-id="${esc(block.id)}" type="button" aria-label="Remover bloco">${icon('trash')}</button>
  </div>`;
}

function apConfigModal() {
  const blocks = AP.blocks.slice().sort((a, b) =>
    Number(a.weekday) - Number(b.weekday) || String(a.start).localeCompare(String(b.start)));
  showModal({
    title: 'Configurar minha agenda',
    subtitle: 'Blocos semanais, regras das filas e a janela de confirmação. Só vale neste computador.',
    size: 'modal-lg',
    body: `<div class="ap-config">
      <div class="ap-config-section">
        <div class="ap-config-head"><div><h3>Blocos de atendimento</h3><p>O que acontece em cada dia e horário. Reuniões e grupos ocupam a agenda sem gerar vaga.</p></div>
          <button class="btn btn-secondary btn-sm" data-action="ap-block-add" type="button">${icon('plus')}Novo bloco</button></div>
        <div class="ap-config-list">
          ${blocks.length ? blocks.map(apBlockRow).join('') : '<p class="small muted" style="margin:0">Nenhum bloco ainda. Crie o primeiro ou use o exemplo completo.</p>'}
        </div>
        <button class="btn btn-ghost btn-sm" data-action="ap-config-example" type="button" style="margin-top:.5rem">${icon('sparkles')}Aplicar o exemplo completo</button>
      </div>

      <div class="ap-config-section">
        <div class="ap-config-head"><div><h3>Regras das filas</h3><p>A espera é contada em dias de trabalho com atendimento configurado. Matriciamento e geral precisam de 3 dias para o administrativo avisar.</p></div>
          <button class="btn btn-secondary btn-sm" data-action="ap-queue-new" type="button">${icon('plus')}Nova fila</button></div>
        <div class="ap-queue-grid">
          ${AP.queues.map(queue => `<div class="ap-queue-config">
            <span class="ap-queue-config-title"><span class="ap-queue-dot ${esc(queue.tone)}"></span><strong>${esc(queue.name)}</strong>
              <button class="icon-btn icon-btn-sm is-danger" data-action="ap-queue-remove" data-id="${esc(queue.id)}" type="button" aria-label="Remover a fila ${esc(queue.name)}" title="Remover fila">${icon('trash')}</button>
            </span>
            <span class="field"><span>Espera mínima (dias de trabalho)</span><input class="input input-block" type="number" min="0" max="30" id="ap-q-wait-${esc(queue.id)}" value="${Number(queue.minWait) || 0}"></span>
            <span class="field"><span>Pessoas por horário</span><input class="input input-block" type="number" min="1" max="30" id="ap-q-cap-${esc(queue.id)}" value="${Number(queue.capacity) || 1}" ${queue.id === 'matriciamento' ? '' : ''}></span>
            ${queue.priorities ? '<span class="tiny muted">A fila separa P1 e P2. P1 passa na frente de P2 ainda não confirmado.</span>' : ''}
          </div>`).join('')}
        </div>
      </div>

      <div class="ap-config-section">
        <div class="ap-config-head"><div><h3>Confirmação e reserva</h3><p>A profissional confirma só os próximos dias. O que está mais longe pode mudar para uma prioridade maior.</p></div></div>
        <div class="ap-config-inline">
          <label class="field"><span>Confirmar os próximos (dias de trabalho)</span><input class="input" type="number" min="1" max="30" id="ap-confirm-window" value="${Number(AP.settings.confirmWindow) || 5}"></label>
          <label class="check-row"><input type="checkbox" id="ap-reserve-grave" ${AP.settings.reserveGrave ? 'checked' : ''}><span>Guardar uma vaga individual por dia para atendimento grave inesperado</span></label>
          <label class="check-row"><input type="checkbox" id="ap-conflict-siss" ${AP.settings.blockSissConflict ? 'checked' : ''}><span>Alertar quando a agenda própria e a do SISS marcarem o mesmo horário</span></label>
        </div>
      </div>
    </div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" data-action="ap-config-save" type="button">${icon('save')}Salvar configuração</button>`
  });
}

function apQueueNewModal() {
  const kinds = ['matriciamento', 'retorno', 'individual'];
  showModal({
    title: 'Nova fila',
    subtitle: 'A fila aparece ao colocar uma pessoa na agenda e nas regras de espera.',
    size: 'modal-sm',
    body: `<div class="stack">
      <label class="field"><span>Nome da fila</span><input class="input input-block" type="text" id="ap-newqueue-name" maxlength="40" placeholder="Ex.: Pré-natal, Hipertensão, Retorno de enfermagem"></label>
      <label class="field"><span>Tipo de atendimento</span><select class="select input-block" id="ap-newqueue-kind">
        ${kinds.map(kind => `<option value="${kind}" ${kind === 'individual' ? 'selected' : ''}>${esc(apKindLabel(kind))}</option>`).join('')}
      </select></label>
      <div class="ap-form-row">
        <label class="field"><span>Espera mínima (dias)</span><input class="input input-block" type="number" min="0" max="30" id="ap-newqueue-wait" value="0"></label>
        <label class="field"><span>Pessoas por horário</span><input class="input input-block" type="number" min="1" max="30" id="ap-newqueue-cap" value="1"></label>
      </div>
      <label class="check-row"><input type="checkbox" id="ap-newqueue-priority"><span>Separar prioridade P1 e P2 nesta fila</span></label>
      <div class="field-hint">Remover uma fila não apaga pessoas nem atendimentos: por segurança, só é possível remover uma fila que não tenha ninguém aguardando.</div>
    </div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" data-action="ap-queue-new-save" type="button">${icon('plus')}Criar fila</button>`
  });
}

function apQueueRemoveModal(id) {
  const queue = apQueueById(id);
  if (!queue) return;
  const waiting = AP.patients.filter(patient => patient.queueId === queue.id && !['encerrado', 'encaminhado'].includes(patient.status)).length;
  const appointments = AP.appointments.filter(item => item.queueId === queue.id).length;
  if (waiting || appointments) {
    toast(`A fila ${queue.name} ainda tem ${waiting ? `${waiting} pessoa${waiting === 1 ? '' : 's'}` : ''}${waiting && appointments ? ' e ' : ''}${appointments ? `${appointments} vaga${appointments === 1 ? '' : 's'}` : ''}. Mova ou conclua antes de remover.`, 'error');
    return;
  }
  showModal({
    title: `Remover a fila ${queue.name}?`,
    subtitle: 'A fila some das regras e do seletor de pessoas. Nenhum cadastro é apagado.',
    size: 'modal-sm',
    body: '<p class="small muted" style="margin:0">Essa ação não pode ser desfeita. Você pode criar outra fila com o mesmo nome quando quiser.</p>',
    foot: `<button class="btn btn-secondary" data-action="ap-config" type="button">Cancelar</button>
      <button class="btn btn-danger" data-action="ap-queue-remove-confirm" data-id="${esc(queue.id)}" type="button">${icon('trash')}Remover fila</button>`
  });
}


function apBlockModal(blockId) {
  const block = blockId ? AP.blocks.find(item => item.id === blockId) : null;
  const value = block || {
    weekday: 1, kind: 'individual', start: '08:00', end: '12:00',
    duration: 50, gap: 10, capacity: 1, label: '', monthlyWeek: '', queueId: 'geral', spontaneous: false
  };
  const kindOptions = Object.keys(AP_KINDS);
  showModal({
    title: block ? 'Editar bloco' : 'Novo bloco de agenda',
    subtitle: 'Um bloco pode repetir toda semana ou só numa semana do mês.',
    size: 'modal-sm',
    body: `<div class="stack">
      <label class="field"><span>Dia da semana</span><select class="select input-block" id="ap-block-weekday">
        ${WEEKDAYS_FULL.map((label, index) => `<option value="${index}" ${Number(value.weekday) === index ? 'selected' : ''}>${esc(label)}</option>`).join('')}
      </select></label>
      <label class="field"><span>Tipo</span><select class="select input-block" id="ap-block-kind">
        ${kindOptions.map(kind => `<option value="${kind}" ${value.kind === kind ? 'selected' : ''}>${esc(apKindLabel(kind))}</option>`).join('')}
      </select></label>
      <label class="field"><span>Nome na agenda</span><input class="input input-block" type="text" id="ap-block-label" value="${esc(value.label || '')}" placeholder="Ex.: Matriciamento, Grupo com Idosos"></label>
      <div class="ap-form-row">
        <label class="field"><span>Início</span><input class="input input-block" type="time" id="ap-block-start" value="${esc(value.start)}"></label>
        <label class="field"><span>Fim</span><input class="input input-block" type="time" id="ap-block-end" value="${esc(value.end)}"></label>
      </div>
      <div class="ap-form-row">
        <label class="field"><span>Duração (min)</span><input class="input input-block" type="number" min="5" step="5" id="ap-block-duration" value="${Number(value.duration) || 50}"></label>
        <label class="field"><span>Intervalo (min)</span><input class="input input-block" type="number" min="0" step="5" id="ap-block-gap" value="${Number(value.gap) || 0}"></label>
        <label class="field"><span>Por horário</span><input class="input input-block" type="number" min="1" max="30" id="ap-block-capacity" value="${Number(value.capacity) || 1}"></label>
      </div>
      <label class="field"><span>Repetição</span><select class="select input-block" id="ap-block-monthly">
        <option value="" ${!value.monthlyWeek ? 'selected' : ''}>Toda semana</option>
        ${[1, 2, 3, 4, 5].map(n => `<option value="${n}" ${Number(value.monthlyWeek) === n ? 'selected' : ''}>${n}ª semana do mês</option>`).join('')}
      </select></label>
      <label class="check-row"><input type="checkbox" id="ap-block-spontaneous" ${value.spontaneous ? 'checked' : ''}><span>Vagas de demanda espontânea (só para quem buscou atendimento no dia)</span></label>
      <div class="field-hint">Reuniões, grupos e atividades coletivas ocupam o horário e não geram vaga individual. O grupo também aparece na lista de grupos do Jaci.</div>
    </div>`,
    foot: `<button class="btn btn-secondary" data-action="ap-config" type="button">Voltar</button>
      <button class="btn btn-primary" data-action="ap-block-save" data-id="${esc(block ? block.id : '')}" type="button">${icon('save')}Salvar bloco</button>`
  });
}

/* ---------- modais de operação ---------- */

function apQueueOptions(selected) {
  return AP.queues.map(queue => `<option value="${esc(queue.id)}" ${selected === queue.id ? 'selected' : ''}>${esc(queue.name)}</option>`).join('');
}

/* ---------- busca na base do Jaci ---------- */

/* A Minha agenda é da profissional, mas a pessoa quase sempre já existe no
   cadastro do Jaci. Aqui a busca aceita nome, cadastro, CNS ou CPF e devolve
   o telefone que já está guardado, sem pedir para digitar tudo de novo. */
function apBaseMatches(query, limit = 6) {
  const termo = String(query || '').trim();
  if (termo.length < 2 || typeof PATIENTS === 'undefined' || !Array.isArray(PATIENTS)) return [];
  const digitos = termo.replace(/\D/g, '');
  const porNumero = digitos.length >= 3 && !/[a-zA-ZÀ-ÿ]/.test(termo);
  const nome = normalize(termo);
  const achados = [];
  for (const patient of PATIENTS) {
    if (!patient || !patient.name) continue;
    let combina = false;
    if (porNumero) {
      combina = [patient.cadastro, patient.cns, patient.cpf]
        .map(valor => String(valor || '').replace(/\D/g, ''))
        .some(valor => valor && valor.includes(digitos));
    } else {
      combina = normalize(patient.name).includes(nome);
    }
    if (!combina) continue;
    achados.push(patient);
    if (achados.length >= limit) break;
  }
  return achados;
}

function apBaseSearchHtml(prefix, label = 'Buscar na base do Jaci') {
  return `<label class="field ap-base-field"><span>${esc(label)}</span>
    <div class="ap-base-search">
      <input class="input input-block" type="search" id="${esc(prefix)}-base" data-ap-base-search data-ap-base-target="${esc(prefix)}" placeholder="Nome ou número do cadastro" autocomplete="off">
      <div class="ap-base-results" id="${esc(prefix)}-base-results" hidden></div>
    </div>
    <span class="field-hint">${icon('search')}Digite o nome ou o cadastro. Ao escolher, o nome e o telefone entram sozinhos quando o cadastro tiver telefone.</span>
  </label>
  <input type="hidden" id="${esc(prefix)}-base-id">`;
}

function apBaseResultsHtml(prefix, query) {
  if (String(query || '').trim().length < 2) return '';
  const lista = apBaseMatches(query);
  if (!lista.length) return '<div class="ap-base-empty">Nenhum cadastro encontrado com esse nome ou número.</div>';
  return lista.map(patient => `<button class="ap-base-person" data-action="ap-base-pick" data-target="${esc(prefix)}" data-id="${esc(patient.id)}" type="button">
    <span class="ap-base-copy"><strong>${esc(patient.name)}</strong><small>${esc(patient.cadastro ? `Cadastro ${patient.cadastro}` : 'sem cadastro')}${(() => {
      const area = typeof patientAreaLabel === 'function' ? patientAreaLabel(patient) : '';
      const micro = typeof patientTerritoryMicroarea === 'function' ? patientTerritoryMicroarea(patient) : String(patient.microarea || '').trim();
      return `${area ? ` • ${esc(area)}` : ' • Sem área'}${micro ? ` • micro ${esc(micro)}` : ''}`;
    })()}</small></span>
    <span class="ap-base-phone">${esc(apBasePhoneFor(patient) || 'sem telefone')}</span>
  </button>`).join('');
}

/* A base importada do SISS quase nunca traz telefone. Quando o Jaci já tem
   essa pessoa na agenda (ou o telefone foi digitado uma vez), reaproveita. */
function apBasePhoneFor(patient) {
  const direto = String((patient && patient.phone) || '').trim();
  if (direto) return direto;
  if (typeof AP !== 'undefined' && AP && Array.isArray(AP.patients)) {
    const anterior = AP.patients.find(item => item
      && String(item.sourceId || '') === String((patient && patient.id) || '')
      && String(item.phone || '').trim());
    if (anterior) return String(anterior.phone).trim();
  }
  return '';
}

function apBaseSearchInput(input) {
  const prefix = input && input.dataset ? input.dataset.apBaseTarget : '';
  const box = document.getElementById(`${prefix}-base-results`);
  if (!box) return;
  const html = apBaseResultsHtml(prefix, input.value);
  box.innerHTML = html;
  box.hidden = !html;
}

function apBasePick(prefix, id) {
  const patient = (typeof PATIENTS !== 'undefined' ? PATIENTS : []).find(item => item && item.id === id);
  if (!patient) { toast('Esse cadastro não está mais disponível.', 'error'); return; }
  const campos = {
    'ap-add': { name: 'ap-add-name', phone: 'ap-add-phone' },
    'ap-book': { name: 'ap-book-name', phone: 'ap-book-phone' },
    'ap-enc': { name: 'ap-enc-name', phone: 'ap-enc-phone' }
  }[prefix] || {};
  const nameInput = document.getElementById(campos.name || '');
  const phoneInput = document.getElementById(campos.phone || '');
  if (nameInput) nameInput.value = patient.name;
  if (phoneInput) phoneInput.value = apBasePhoneFor(patient);
  const baseId = document.getElementById(`${prefix}-base-id`);
  if (baseId) baseId.value = patient.id;
  const box = document.getElementById(`${prefix}-base-results`);
  if (box) { box.hidden = true; box.innerHTML = ''; }
  const search = document.getElementById(`${prefix}-base`);
  if (search) search.value = patient.name;
  if (prefix === 'ap-enc') {
    const select = document.getElementById('ap-enc-patient');
    if (select) select.value = '';
  }
  toast(`${patient.name} • ${patient.cadastro ? `cadastro ${patient.cadastro}` : 'sem cadastro'}${patient.phone ? ` • ${patient.phone}` : ''}`);
}

/* Base escolhida na busca; se o nome foi editado depois, volta a procurar
   pelo texto do campo. */
function apBasePatientFrom(prefix, typedName) {
  const baseId = (document.getElementById(`${prefix}-base-id`) || {}).value || '';
  if (baseId && typeof PATIENTS !== 'undefined') {
    const porId = PATIENTS.find(item => item && item.id === baseId);
    if (porId && normalize(porId.name) === normalize(typedName)) return porId;
  }
  return apFindBasePatient(typedName);
}

function apQueueAddModal() {
  showModal({
    title: 'Colocar pessoa na fila',
    subtitle: 'A fila encontra a vaga mais próxima que respeita a espera mínima e a prioridade.',
    size: 'modal-sm',
    body: `<div class="stack">
      <label class="field"><span>Fila</span><select class="select input-block" id="ap-add-queue">${apQueueOptions('geral')}</select></label>
      ${apBaseSearchHtml('ap-add')}
      <label class="field"><span>Nome da pessoa</span><input class="input input-block" type="text" id="ap-add-name" placeholder="Como está no cadastro" autocomplete="off"></label>
      <label class="field"><span>Telefone (opcional)</span><input class="input input-block" type="text" id="ap-add-phone" placeholder="(11) 90000-0000"></label>
      <label class="field" id="ap-add-priority-wrap"><span>Prioridade na fila Geral</span><select class="select input-block" id="ap-add-priority">
        <option value="P2">P2 — prioridade menor</option>
        <option value="P1">P1 — prioridade maior</option>
      </select></label>
      <label class="field"><span>Observação (opcional)</span><input class="input input-block" type="text" id="ap-add-note" placeholder="Ex.: encaminhada pela equipe"></label>
      <div class="field-hint">Matriciamento e Geral só entram com pelo menos 3 dias de trabalho de espera, para o administrativo conseguir avisar. Retorno não tem espera mínima.</div>
    </div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" data-action="ap-queue-add-save" type="button">${icon('plus')}Colocar na fila</button>`
  });
}

function apSlotBookModal(date, blockId, time) {
  const slots = apSlotsForDate(date);
  const slot = slots.find(item => item.blockId === blockId && item.start === time);
  if (!slot) { toast('Esta vaga não existe mais na agenda.', 'error'); return; }
  const people = apAppointmentsInSlot(slot);
  showModal({
    title: `${slot.label} • ${fmtDate(date)} ${apTimeLabel(slot.start)}`,
    subtitle: slot.reserved
      ? 'Vaga reservada para atendimento grave inesperado. Use para um encaixe de necessidade importante.'
      : `${people.length} de ${slot.capacity} ${slot.capacity === 1 ? 'vaga ocupada' : 'vagas ocupadas'}.`,
    size: 'modal-sm',
    body: `<div class="stack">
      ${people.length ? `<div class="ap-modal-list">
        ${people.map(item => {
          const patient = apPatientById(item.patientId);
          return `<button class="ap-modal-person" data-action="ap-appt-open" data-id="${esc(item.id)}" type="button">
            <strong>${esc(apPatientLabel(patient))}</strong><span>${esc(apApptStatusLabel(item.status))}</span>
          </button>`;
        }).join('')}
      </div>` : ''}
      ${apBaseSearchHtml('ap-book')}
      <label class="field"><span>Nome da pessoa</span><input class="input input-block" type="text" id="ap-book-name" placeholder="Quem será atendido" autocomplete="off"></label>
      <label class="field"><span>Telefone (opcional)</span><input class="input input-block" type="text" id="ap-book-phone" placeholder="(11) 90000-0000"></label>
      <label class="field"><span>Observação (opcional)</span><input class="input input-block" type="text" id="ap-book-note" placeholder="Ex.: primeira conversa"></label>
      ${slot.reserved ? `<div class="field-hint">${icon('alert-circle')}Esta vaga está guardada. Ao marcar, ela passa a contar como atendimento grave/encaixe.</div>` : ''}
      <div class="field-hint">Para a fila Geral, o ideal é usar <strong>Adicionar à fila</strong> e deixar o Jaci escolher a vaga pela prioridade.</div>
    </div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" data-action="ap-slot-book-save" data-date="${esc(date)}" data-block="${esc(blockId)}" data-time="${esc(time)}" type="button" ${people.length >= slot.capacity && slot.capacity === 1 ? 'disabled' : ''}>${icon('check')}Marcar nesta vaga</button>`
  });
}

function apApptModal(id) {
  const appointment = AP.appointments.find(item => item.id === id);
  if (!appointment) return;
  const patient = apPatientById(appointment.patientId);
  const queue = apQueueById(appointment.queueId);
  const status = apApptStatusLabel(appointment.status);
  showModal({
    title: apPatientLabel(patient),
    subtitle: `${fmtDate(appointment.date)} • ${apTimeLabel(appointment.time)} • ${apKindLabel(appointment.kind)}`,
    size: 'modal-sm',
    body: `<div class="stack">
      <div class="ap-appt-meta">
        ${tag(status, apApptStatusTone(appointment.status))}
        ${tag(appointment.source === 'encaixe' ? 'Encaixe' : appointment.source === 'fila' ? 'Veio da fila' : 'Marcação manual', 'gray')}
        ${queue ? tag(queue.name, queue.tone) : ''}
        ${apIsConfirmed(appointment) ? tag('Confirmado', 'green') : tag('Provisório', 'amber')}
      </div>
      <div class="ap-appt-info">
        <span><strong>Fila</strong>${esc(queue ? queue.name : '—')}</span>
        <span><strong>Situação da pessoa</strong>${esc((AP_STATUS[patient ? patient.status : ''] || {}).label || '—')}</span>
        <span><strong>Telefone</strong>${esc(patient && patient.phone ? patient.phone : 'não informado')}</span>
      </div>
      <label class="field"><span>Anotações do atendimento</span><textarea class="input input-block" id="ap-appt-note" rows="4">${esc(appointment.notes || '')}</textarea></label>
      ${appointment.status === 'scheduled' || appointment.status === 'encaixe' ? `<div class="ap-appt-actions">
        <button class="btn btn-primary btn-sm" data-action="ap-appt-done" data-id="${esc(id)}" type="button">${icon('check')}Atendido</button>
        <button class="btn btn-secondary btn-sm" data-action="ap-appt-missed" data-id="${esc(id)}" type="button">${icon('x')}Faltou</button>
        <button class="btn btn-ghost btn-sm" data-action="ap-appt-cancel" data-id="${esc(id)}" type="button">${icon('trash')}Cancelar</button>
        ${!apIsConfirmed(appointment) ? `<button class="btn btn-ghost btn-sm" data-action="ap-appt-confirm" data-id="${esc(id)}" type="button">${icon('check-circle')}Confirmar</button>` : ''}
      </div>` : ''}
      ${appointment.status === 'done' && queue && queue.id === 'retorno' ? `<div class="ap-aftercare">
        <strong>Próximo retorno</strong>
        <p class="tiny muted">A fila Retorno é periódica. Escolha uma das próximas vagas.</p>
        <div class="ap-next-slots">
          ${apNextSlots('retorno', 4).map(slot => `<button class="btn btn-secondary btn-sm" data-action="ap-appt-return" data-id="${esc(id)}" data-date="${esc(slot.date)}" data-block="${esc(slot.blockId)}" data-time="${esc(slot.start)}" type="button">${fmtDateShort(slot.date)} • ${esc(apTimeLabel(slot.start))}</button>`).join('')}
        </div>
      </div>` : ''}
      ${appointment.status === 'done' && queue && queue.id === 'matriciamento' ? `<div class="ap-aftercare">
        <strong>Depois do matriciamento</strong>
        <p class="tiny muted">Encaminhe para uma fila ou para um grupo. O Jaci mostra o próximo passo.</p>
        <div class="ap-appt-actions">
          <button class="btn btn-secondary btn-sm" data-action="ap-appt-move" data-id="${esc(id)}" data-target="queue" type="button">${icon('users')}Mover para fila</button>
          <button class="btn btn-secondary btn-sm" data-action="ap-appt-move" data-id="${esc(id)}" data-target="group" type="button">${icon('grid')}Mover para grupo</button>
        </div>
      </div>` : ''}
    </div>`,
    foot: `<button class="btn btn-secondary" data-action="ap-appt-save-note" data-id="${esc(id)}" type="button">${icon('save')}Salvar anotação</button>
      <button class="btn btn-primary" data-action="close-modal" type="button">Fechar</button>`
  });
}

function apEncaixeModal() {
  showModal({
    title: 'Encaixe',
    subtitle: 'Para quando alguém precisa ser atendido agora, mesmo sem vaga na fila.',
    size: 'modal-sm',
    body: `<div class="stack">
      ${apBaseSearchHtml('ap-enc')}
      <label class="field"><span>Pessoa já cadastrada na minha agenda</span><select class="select input-block" id="ap-enc-patient">
        <option value="">Nova pessoa / digitar abaixo</option>
        ${AP.patients.filter(patient => !['encerrado', 'encaminhado'].includes(patient.status)).map(patient => `<option value="${esc(patient.id)}">${esc(patient.name)}${patient.queueId ? ` • ${esc((apQueueById(patient.queueId) || {}).name || '')}` : ''}</option>`).join('')}
      </select></label>
      <label class="field"><span>Nome (se for nova)</span><input class="input input-block" type="text" id="ap-enc-name" autocomplete="off" placeholder="Nome da pessoa"></label>
      <label class="field"><span>Telefone (opcional)</span><input class="input input-block" type="text" id="ap-enc-phone" placeholder="(11) 90000-0000"></label>
      <div class="ap-form-row">
        <label class="field"><span>Data</span><input class="input input-block" type="date" id="ap-enc-date" value="${state.agendaDate || TODAY}"></label>
        <label class="field"><span>Horário</span><input class="input input-block" type="time" id="ap-enc-time" value="08:00"></label>
      </div>
      <label class="field"><span>Motivo do encaixe</span><input class="input input-block" type="text" id="ap-enc-note" placeholder="Ex.: dor intensa, situação urgente"></label>
      <div class="field-hint">Se a pessoa já estava numa fila, o Jaci pergunta no próximo passo se a vaga dela deve ser liberada ou mantida.</div>
    </div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" data-action="ap-enc-save" type="button">${icon('target')}Encaixar</button>`
  });
}

function apCloseDayModal() {
  showModal({
    title: 'Fechar um dia da agenda',
    subtitle: 'Feriado, recesso, reunião que muda o atendimento. O Jaci mostra quem precisa ser avisado.',
    size: 'modal-sm',
    body: `<div class="stack">
      <label class="field"><span>Data</span><input class="input input-block" type="date" id="ap-close-date" value="${state.agendaDate || TODAY}"></label>
      <label class="field"><span>Motivo</span><input class="input input-block" type="text" id="ap-close-reason" placeholder="Ex.: feriado municipal"></label>
      <label class="field"><span>Observação para os avisos</span><input class="input input-block" type="text" id="ap-close-note" placeholder="Ex.: retorno na próxima semana"></label>
      <label class="check-row"><input type="checkbox" id="ap-close-release" checked><span>Devolver às filas quem ainda não estava confirmado</span></label>
      <label class="check-row"><input type="checkbox" id="ap-close-keep" checked><span>Manter quem já estava confirmado e avisar um por um</span></label>
      <div class="field-hint">O fechamento não apaga nada do SISS. Ele só muda a agenda própria e prepara a lista de avisos.</div>
    </div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" data-action="ap-close-save" type="button">${icon('calendar')}Fechar e ver avisos</button>`
  });
}

function apClosureNoticesModal(date) {
  const closure = apClosureFor(date);
  const appointments = apActiveAppointments(date);
  const blocks = apBlocksForDate(date).filter(block => ['reuniao', 'grupo', 'coletivo'].includes(block.kind));
  const groups = blocks.filter(block => block.kind === 'grupo');
  if (!closure && !appointments.length && !blocks.length) {
    toast('Não há nada marcado neste dia.', 'info');
    return;
  }
  const rows = [
    ...appointments.map(item => {
      const patient = apPatientById(item.patientId);
      return `<div class="ap-notice-row">
        <span class="ap-notice-tag ${apIsConfirmed(item) ? 'green' : 'amber'}">${apIsConfirmed(item) ? 'Confirmado' : 'Sem confirmação'}</span>
        <span class="ap-notice-copy"><strong>${esc(apPatientLabel(patient))}</strong><span>${esc(apTimeLabel(item.time))} • ${esc(apKindLabel(item.kind))}${patient && patient.phone ? ` • ${esc(patient.phone)}` : ''}</span></span>
        <button class="btn btn-ghost btn-sm" data-action="ap-notice-copy" data-name="${esc(apPatientLabel(patient))}" data-date="${esc(date)}" type="button">${icon('copy')}Copiar aviso</button>
      </div>`;
    }),
    ...groups.map(block => `<div class="ap-notice-row">
      <span class="ap-notice-tag purple">Grupo</span>
      <span class="ap-notice-copy"><strong>${esc(block.label || 'Grupo')}</strong><span>${esc(apTimeLabel(block.start))} • todos os participantes precisam saber</span></span>
      <button class="btn btn-ghost btn-sm" data-action="ap-notice-copy" data-name="participantes do ${esc(block.label || 'grupo')}" data-date="${esc(date)}" type="button">${icon('copy')}Copiar aviso</button>
    </div>`)
  ];
  showModal({
    title: `Avisos de ${fmtDate(date)}`,
    subtitle: closure ? `${esc(closure.reason)} • ${esc(closure.note || 'dia fechado')}` : 'Quem precisa ser avisado sobre este dia.',
    size: 'modal-lg',
    body: `<div class="stack">
      <div class="ap-notice-summary">
        ${tag(`${appointments.filter(apIsConfirmed).length} confirmados`, 'green')}
        ${tag(`${appointments.filter(item => !apIsConfirmed(item)).length} sem confirmação`, 'amber')}
        ${tag(`${groups.length} grupo${groups.length === 1 ? '' : 's'}`, 'purple')}
      </div>
      ${rows.length ? `<div class="ap-notice-list">${rows.join('')}</div>` : '<p class="small muted">Ninguém estava marcado neste dia.</p>'}
      <div class="note">${icon('message')}O texto copiado pode ser colado no WhatsApp. Para envio em lote, use <strong>Avisos</strong>, que já tem as contas e as regras de mensagem do Jaci.</div>
      <button class="btn btn-secondary" data-action="ap-notices-whatsapp" data-date="${esc(date)}" type="button">${icon('whatsapp')}Preparar conversas em Avisos</button>
    </div>`,
    foot: `<button class="btn btn-primary" data-action="close-modal" type="button">Fechar</button>`
  });
}

function apQueueViewModal(queueId) {
  const queue = apQueueById(queueId);
  if (!queue) return;
  const patients = apPatientsInQueue(queueId).slice().sort(apSortWaiting);
  showModal({
    title: `Fila ${queue.name}`,
    subtitle: queue.priorities
      ? 'P1 passa na frente de P2 que ainda não foi confirmado. A ordem pode mudar até a confirmação.'
      : queue.minWait ? `Espera mínima de ${queue.minWait} dias de trabalho.` : 'Sem espera mínima.',
    size: 'modal-lg',
    body: `<div class="stack">
      ${patients.length ? `<div class="ap-modal-list">
        ${patients.map(patient => {
          const appt = AP.appointments.find(item => item.patientId === patient.id && ['scheduled', 'encaixe'].includes(item.status) && item.date >= TODAY);
          return `<div class="ap-queue-person">
            <span class="ap-queue-person-copy"><strong>${esc(apPatientLabel(patient))}</strong><span>${esc((AP_STATUS[patient.status] || {}).label || patient.status)}${patient.priority && queue.priorities ? ` • ${esc(patient.priority)}` : ''}${appt ? ` • vaga ${fmtDateShort(appt.date)} ${esc(apTimeLabel(appt.time))}` : ' • sem vaga ainda'}</span></span>
            ${appt ? `<button class="btn btn-ghost btn-sm" data-action="ap-appt-open" data-id="${esc(appt.id)}" type="button">${icon('calendar')}Ver vaga</button>` : ''}
            <button class="btn btn-ghost btn-sm" data-action="ap-patient-status" data-id="${esc(patient.id)}" type="button">${icon('settings')}Situação</button>
          </div>`;
        }).join('')}
      </div>` : '<p class="small muted">Ninguém nesta fila.</p>'}
      <button class="btn btn-secondary btn-sm" data-action="ap-queue-add" type="button">${icon('plus')}Adicionar pessoa</button>
    </div>`,
    foot: `<button class="btn btn-primary" data-action="close-modal" type="button">Fechar</button>`
  });
}

function apPatientStatusModal(id) {
  const patient = apPatientById(id);
  if (!patient) return;
  showModal({
    title: `Situação de ${apPatientLabel(patient)}`,
    subtitle: 'A primeira vez na fila já é "aguardando". O primeiro atendimento muda para "em atendimento".',
    size: 'modal-sm',
    body: `<div class="stack">
      <label class="field"><span>Situação</span><select class="select input-block" id="ap-status-value">
        ${Object.keys(AP_STATUS).map(key => `<option value="${key}" ${patient.status === key ? 'selected' : ''}>${esc(AP_STATUS[key].label)}</option>`).join('')}
      </select></label>
      <label class="field"><span>Observação</span><input class="input input-block" type="text" id="ap-status-note" placeholder="Opcional"></label>
    </div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" data-action="ap-status-save" data-id="${esc(id)}" type="button">${icon('save')}Salvar</button>`
  });
}

/* ---------- busca de pessoas ---------- */

let AP_PEOPLE = { status: '', query: '' };

function apPeopleListHtml() {
  const query = typeof normalize === 'function' ? normalize(AP_PEOPLE.query || '') : (AP_PEOPLE.query || '').toLowerCase();
  const list = AP.patients
    .filter(patient => !AP_PEOPLE.status || patient.status === AP_PEOPLE.status)
    .filter(patient => !query || (typeof normalize === 'function' ? normalize(patient.name || '') : (patient.name || '').toLowerCase()).includes(query))
    .slice()
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR'));
  if (!list.length) {
    return '<p class="small muted" style="margin:.6rem 0">Nenhuma pessoa encontrada com esse filtro.</p>';
  }
  return `<div class="ap-modal-list">
    ${list.map(patient => {
      const queue = apQueueById(patient.queueId);
      const appt = AP.appointments.find(item => item.patientId === patient.id && ['scheduled', 'encaixe'].includes(item.status) && item.date >= TODAY);
      const meta = [
        (AP_STATUS[patient.status] || {}).label || patient.status,
        queue ? queue.name : '',
        patient.priority && queue && queue.priorities ? patient.priority : '',
        appt ? `${fmtDateShort(appt.date)} ${apTimeLabel(appt.time)}` : 'sem vaga marcada'
      ].filter(Boolean).join(' • ');
      return `<div class="ap-queue-person">
        <span class="ap-queue-person-copy"><strong>${esc(apPatientLabel(patient))}</strong><span>${esc(meta)}</span></span>
        ${appt ? `<button class="btn btn-ghost btn-sm" data-action="ap-appt-open" data-id="${esc(appt.id)}" type="button">${icon('calendar')}Abrir</button>` : ''}
        <button class="btn btn-ghost btn-sm" data-action="ap-patient-status" data-id="${esc(patient.id)}" type="button">${icon('settings')}Situação</button>
      </div>`;
    }).join('')}
  </div>`;
}

function apPeopleModal(status) {
  AP_PEOPLE = { status: status || '', query: '' };
  showModal({
    title: 'Pessoas na agenda',
    subtitle: 'Busque por nome ou filtre pela situação do cuidado.',
    size: 'modal-lg',
    body: `<div class="stack">
      <div class="ap-people-tools">
        <input class="input input-block" type="search" id="ap-people-search" placeholder="Buscar pelo nome" autocomplete="off" oninput="apPeopleSearch(this.value)">
        <select class="select input-block" id="ap-people-status" onchange="apPeopleStatus(this.value)">
          <option value="">Todas as situações</option>
          ${Object.keys(AP_STATUS).map(key => `<option value="${esc(key)}" ${AP_PEOPLE.status === key ? 'selected' : ''}>${esc(AP_STATUS[key].label)}</option>`).join('')}
        </select>
      </div>
      <div id="ap-people-list">${apPeopleListHtml()}</div>
    </div>`,
    foot: `<button class="btn btn-secondary" data-action="ap-queue-add" type="button">${icon('plus')}Adicionar pessoa</button>
      <button class="btn btn-primary" data-action="close-modal" type="button">Fechar</button>`
  });
}

function apPeopleSearch(value) {
  AP_PEOPLE.query = value || '';
  const box = document.getElementById('ap-people-list');
  if (box) box.innerHTML = apPeopleListHtml();
}

function apPeopleStatus(value) {
  AP_PEOPLE.status = value || '';
  const box = document.getElementById('ap-people-list');
  if (box) box.innerHTML = apPeopleListHtml();
}

/* ---------- relatórios ---------- */

function apModelRows() {
  const rows = [];
  for (const queue of AP.queues) {
    const patients = apPatientsInQueue(queue.id);
    const appts30 = AP.appointments.filter(item =>
      item.queueId === queue.id && ['scheduled', 'encaixe', 'done'].includes(item.status) &&
      item.date >= TODAY && item.date <= addDays(TODAY, 30));
    rows.push({
      id: queue.id,
      name: queue.name,
      kind: queue.kind,
      tone: queue.tone,
      total: patients.length,
      p1: patients.filter(item => item.priority === 'P1').length,
      p2: patients.filter(item => item.priority === 'P2').length,
      next5: AP.appointments.filter(item =>
        item.queueId === queue.id && ['scheduled', 'encaixe'].includes(item.status) &&
        item.date >= TODAY && item.date <= apConfirmCutoff()).length,
      appts30: appts30.length
    });
  }
  const groups = AP.blocks.filter(block => block.kind === 'grupo');
  for (const block of groups) {
    const members = AP.patients.filter(patient => patient.groupId === block.id && !['encerrado', 'encaminhado'].includes(patient.status));
    rows.push({
      id: `group-${block.id}`,
      name: block.label || 'Grupo',
      kind: 'grupo',
      tone: 'purple',
      total: members.length,
      p1: 0,
      p2: 0,
      next5: 0,
      appts30: 0
    });
  }
  return rows;
}

function apOccupationForKind(kind, startISO, endISO) {
  let capacity = 0;
  let used = 0;
  for (const slot of apSlotsBetween(startISO, endISO)) {
    if (slot.kind !== kind) continue;
    capacity += slot.capacity;
    used += Math.min(slot.capacity, apAppointmentsInSlot(slot).length);
  }
  return { capacity, used, pct: capacity ? Math.round((used / capacity) * 100) : 0 };
}

function apGroupOccurrences(block, startISO, endISO) {
  let count = 0;
  for (const iso of apWorkdaysBetween(startISO, endISO)) {
    if (Number(block.weekday) !== weekdayOf(iso)) continue;
    if (block.monthlyWeek && apNthWeekday(iso) !== Number(block.monthlyWeek)) continue;
    count += 1;
  }
  return count;
}
/* Grupos não geram vaga individual; a ocupação deles é a capacidade de
   cada encontro no período multiplicada pelos encontros que acontecem. */
function apOccupationForModel(kind, startISO, endISO) {
  if (kind !== 'grupo') return apOccupationForKind(kind, startISO, endISO);
  let capacity = 0;
  let used = 0;
  for (const block of AP.blocks.filter(item => item.kind === 'grupo')) {
    const meetings = apGroupOccurrences(block, startISO, endISO);
    if (!meetings) continue;
    const cap = Math.max(1, Number(block.capacity) || 1);
    const members = AP.patients.filter(patient =>
      patient.groupId === block.id && !['encerrado', 'encaminhado'].includes(patient.status)).length;
    capacity += cap * meetings;
    used += Math.min(cap, members) * meetings;
  }
  return { capacity, used, pct: capacity ? Math.round((used / capacity) * 100) : 0 };
}

function apBar(filled, total, tone) {
  const pct = total ? Math.round((filled / total) * 100) : 0;
  return `<div class="ap-bar"><span class="ap-bar-fill ${esc(tone)}" style="width:${Math.max(0, Math.min(100, pct))}%"></span></div>`;
}
function apSplitBar(filled, total, tone) {
  const pct = total ? Math.max(0, Math.min(100, Math.round((filled / total) * 100))) : 0;
  return `<div class="ap-split-bar"><span class="ap-split-fill ${esc(tone)}" style="width:${pct}%"></span><span class="ap-split-empty" style="width:${100 - pct}%"></span></div>`;
}

function apHistoryMonths(months = 6) {
  const out = [];
  const base = parseISO(TODAY);
  for (let offset = months - 1; offset >= 0; offset -= 1) {
    const d = new Date(base.getFullYear(), base.getMonth() - offset, 1, 12);
    const start = toISO(d);
    const endDate = new Date(d.getFullYear(), d.getMonth() + 1, 0, 12);
    const end = toISO(endDate);
    const rows = AP.appointments.filter(item => item.status === 'done' && item.date >= start && item.date <= end);
    const byQueue = {};
    for (const item of rows) byQueue[item.queueId] = (byQueue[item.queueId] || 0) + 1;
    out.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: `${MONTHS_SHORT[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`, total: rows.length, byQueue });
  }
  return out;
}

/* ---------- relatórios quando a fonte é a agenda do SISS ---------- */

function apSourceSissEvents() {
  const siss = typeof sissAgendaEvents === 'function' ? sissAgendaEvents() : [];
  const source = siss.length
    ? siss
    : (typeof agendaEventSource === 'function' ? agendaEventSource() : (typeof EVENTS !== 'undefined' ? EVENTS : []));
  return (Array.isArray(source) ? source : [])
    .filter(event => event && event.date && event.status !== 'cancelado');
}

function apSissTypeInfo(type) {
  const meta = (typeof EVENT_META !== 'undefined' && EVENT_META[type]) || null;
  return meta || { label: 'Atendimentos', tone: 'green' };
}

function apSissHasData() {
  if (apSourceSissEvents().length) return true;
  if (typeof SISS_ATENDIMENTOS_STORED !== 'undefined' && SISS_ATENDIMENTOS_STORED.length) return true;
  const slots = state && state.settings ? state.settings.sissSlots : null;
  return Boolean(slots && Object.keys(slots).length);
}

function apSissModelRows() {
  const events = apSourceSissEvents();
  const cutoff = apAddWorkdays(TODAY, 5);
  const byType = {};
  events.forEach(event => {
    const type = event.type || 'atendimento';
    if (!byType[type]) byType[type] = { type, total: 0, next5: 0 };
    byType[type].total += 1;
    if (event.date >= TODAY && event.date <= cutoff) byType[type].next5 += 1;
  });
  return Object.keys(byType).map(type => {
    const info = apSissTypeInfo(type);
    return { ...byType[type], name: info.label, tone: info.tone };
  }).sort((a, b) => b.total - a.total);
}

function apSissOcc(startISO, endISO) {
  const filled = apSourceSissEvents()
    .filter(event => event.date >= startISO && event.date <= endISO).length;
  let free = 0;
  const slots = state && state.settings ? state.settings.sissSlots : null;
  if (slots) {
    Object.keys(slots).forEach(date => {
      if (date >= startISO && date <= endISO && Array.isArray(slots[date])) free += slots[date].length;
    });
  }
  return { filled, free, total: filled + free, pct: filled + free ? Math.round((filled / (filled + free)) * 100) : 0, hasSlots: free > 0 };
}

function apSissHistoryMonths(months = 6) {
  const events = apSourceSissEvents();
  const stored = typeof SISS_ATENDIMENTOS_STORED !== 'undefined' && Array.isArray(SISS_ATENDIMENTOS_STORED)
    ? SISS_ATENDIMENTOS_STORED
    : [];
  const out = [];
  const base = parseISO(TODAY);
  for (let offset = months - 1; offset >= 0; offset -= 1) {
    const d = new Date(base.getFullYear(), base.getMonth() - offset, 1, 12);
    const start = toISO(d);
    const end = toISO(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12));
    const byType = {};
    let total = 0;
    events.forEach(event => {
      if (event.date < start || event.date > end) return;
      if (event.status === 'cancelado') return;
      const type = event.type || 'atendimento';
      byType[type] = (byType[type] || 0) + 1;
      total += 1;
    });
    stored.forEach(item => {
      if (!item || !item.date || item.date < start || item.date > end) return;
      byType.atendimento = (byType.atendimento || 0) + 1;
      total += 1;
    });
    out.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: `${MONTHS_SHORT[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`, total, byType });
  }
  return out;
}

function apSissReportsHtml() {
  const models = apSissModelRows();
  const occ30 = apSissOcc(TODAY, addDays(TODAY, 30));
  const occ90 = apSissOcc(TODAY, addDays(TODAY, 90));
  const history = apSissHistoryMonths(6);
  const historyTotal = history.reduce((sum, item) => sum + item.total, 0);
  const types = [];
  history.forEach(month => Object.keys(month.byType).forEach(type => {
    if (!types.some(item => item.type === type)) {
      const info = apSissTypeInfo(type);
      types.push({ type, name: info.label, tone: info.tone });
    }
  }));
  const maxHistory = Math.max(1, ...history.map(item => item.total));
  const hasSlots = occ30.hasSlots || occ90.hasSlots;

  if (!models.length && !historyTotal && !hasSlots) return '';

  const tableCard = `<section class="card report-card report-card--wide ap-report">
    <div class="report-card-head">
      <div><h3>Agenda do SISS</h3><p>Compromissos por tipo, total e próximos 5 dias de trabalho.</p></div>
      <span class="report-icon blue">${icon('calendar')}</span>
    </div>
    <div class="ap-model-table">
      <div class="ap-model-head"><span>Tipo</span><span>Total</span><span>Próximos 5 dias</span><span>Ocupação 30 dias</span><span>Ocupação 90 dias</span></div>
      ${models.map(model => {
        const o30 = apSissOcc(TODAY, addDays(TODAY, 30));
        const o90 = apSissOcc(TODAY, addDays(TODAY, 90));
        return `<div class="ap-model-row">
          <span class="ap-model-name"><span class="ap-queue-dot ${esc(model.tone)}"></span><strong>${esc(model.name)}</strong></span>
          <span>${apCount(model.total)}</span>
          <span>${apCount(model.next5)}</span>
          <span class="ap-model-occ">${o30.hasSlots ? `${apBar(o30.filled, o30.total, model.tone)}<small>${o30.pct}%</small>` : '<small class="tiny muted">sem vagas</small>'}</span>
          <span class="ap-model-occ">${o90.hasSlots ? `${apBar(o90.filled, o90.total, model.tone)}<small>${o90.pct}%</small>` : '<small class="tiny muted">sem vagas</small>'}</span>
        </div>`;
      }).join('')}
    </div>
    <p class="tiny muted" style="margin:.7rem 0 0">Somente compromissos que o Jaci já conhece da agenda do SISS neste computador.</p>
  </section>`;

  const planCard = hasSlots ? `<section class="card report-card ap-report">
    <div class="report-card-head"><div><h3>Vagas do SISS</h3><p>Agendamentos e horários livres nos próximos 30 e 90 dias.</p></div><span class="report-icon amber">${icon('chart')}</span></div>
    <div class="ap-plan-cols">
      ${[['30 dias', occ30], ['90 dias', occ90]].map(([label, total]) => `<div class="ap-plan-col">
        <div class="ap-chart-title"><strong>Próximos ${esc(label)}</strong><span>${apCount(total.filled)} agendados • ${apCount(total.free)} livres • ${total.pct}%</span></div>
        ${total.total ? apSplitBar(total.filled, total.total, 'green') : '<span class="tiny muted">Sem vagas no período.</span>'}
        <div class="ap-chart-legend"><span><i class="ap-key green"></i>Agendados</span><span><i class="ap-key empty"></i>Livres</span></div>
      </div>`).join('')}
    </div>
  </section>` : '';

  const historyCard = types.length ? `<section class="card report-card report-card--wide ap-report">
    <div class="report-card-head"><div><h3>Distribuição mensal do SISS</h3><p>Compromissos e atendimentos por mês e por tipo, com o total histórico.</p></div><span class="report-icon purple">${icon('chart')}</span></div>
    <div class="ap-history">
      ${history.map(month => `<div class="ap-history-col">
        <span class="ap-history-total">${month.total || ''}</span>
        <div class="ap-history-bars">
          ${types.map(type => `<span class="ap-history-bar ${esc(type.tone)}" style="height:${Math.round(((month.byType[type.type] || 0) / maxHistory) * 100)}%" title="${esc(type.name)}: ${month.byType[type.type] || 0}"></span>`).join('')}
        </div>
        <span class="ap-history-label">${esc(month.label)}</span>
      </div>`).join('')}
    </div>
    <div class="ap-history-foot"><strong>${apCount(historyTotal)} registros</strong><span>nos últimos 6 meses</span><span class="spacer"></span>${types.map(type => `<span class="ap-legend-item"><i class="ap-key ${esc(type.tone)}"></i>${esc(type.name)}</span>`).join('')}</div>
  </section>` : '';

  return [tableCard, planCard, historyCard].filter(Boolean).join('\n');
}

function apReportsHtml() {
  const models = apModelRows();
  const occ30 = apOccupancy(TODAY, addDays(TODAY, 30));
  const occ90 = apOccupancy(TODAY, addDays(TODAY, 90));
  const history = apHistoryMonths(6);
  const historyTotal = history.reduce((sum, item) => sum + item.total, 0);
  const modelKinds = [];
  for (const model of models) {
    if (!modelKinds.some(item => item.kind === model.kind)) {
      modelKinds.push({ kind: model.kind, name: model.name, tone: model.tone });
    }
  }
  /* A agenda própria é a fonte principal quando está configurada. Sem ela,
     os números vêm da agenda do SISS; sem nenhuma das duas, não há o que
     mostrar — melhor esconder do que exibir uma parede de zeros. */
  if (!AP.blocks.length) {
    if (!apSissHasData()) return '';
    return apSissReportsHtml();
  }
  return `<section class="card report-card report-card--wide ap-report">
    <div class="report-card-head">
      <div><h3>Por modelo de atendimento</h3><p>Pacientes, próximos 5 dias de trabalho e ocupação de vagas em 30 e 90 dias.</p></div>
      <span class="report-icon green">${icon('calendar')}</span>
    </div>
    <div class="ap-model-table">
      <div class="ap-model-head"><span>Modelo</span><span>Pacientes</span><span>Próximos 5 dias</span><span>30 dias</span><span>90 dias</span></div>
      ${models.map(model => {
        const o30 = apOccupationForModel(model.kind, TODAY, addDays(TODAY, 30));
        const o90 = apOccupationForModel(model.kind, TODAY, addDays(TODAY, 90));
        return `<div class="ap-model-row">
          <span class="ap-model-name"><span class="ap-queue-dot ${esc(model.tone)}"></span><strong>${esc(model.name)}</strong>${model.p1 || model.p2 ? `<small>P1 ${model.p1} • P2 ${model.p2}</small>` : ''}</span>
          <span>${apCount(model.total)}</span>
          <span>${apCount(model.next5)}</span>
          <span class="ap-model-occ">${apBar(o30.used, o30.capacity, model.tone)}<small>${o30.pct}%</small></span>
          <span class="ap-model-occ">${apBar(o90.used, o90.capacity, model.tone)}<small>${o90.pct}%</small></span>
        </div>`;
      }).join('')}
    </div>
  </section>

  <section class="card report-card ap-report">
    <div class="report-card-head"><div><h3>Planejamento de vagas por modelo</h3><p>Vagas preenchidas e ainda vazias nos próximos 30 e 90 dias.</p></div><span class="report-icon amber">${icon('chart')}</span></div>
    <div class="ap-plan-cols">
      ${[['30 dias', 30, occ30], ['90 dias', 90, occ90]].map(([label, days, total]) => `<div class="ap-plan-col">
        <div class="ap-chart-title"><strong>Próximos ${esc(label)}</strong><span>${apCount(total.used)} de ${apCount(total.capacity)} vagas • ${total.pct}%</span></div>
        ${modelKinds.map(model => {
          const occ = apOccupationForModel(model.kind, TODAY, addDays(TODAY, days));
          return `<div class="ap-plan-row">
            <span class="ap-plan-name"><i class="ap-key ${esc(model.tone)}"></i>${esc(model.name)}</span>
            ${apSplitBar(occ.used, occ.capacity, model.tone)}
            <span class="ap-plan-count">${occ.pct}%</span>
          </div>`;
        }).join('')}
        <div class="ap-chart-legend"><span><i class="ap-key green"></i>Preenchidas</span><span><i class="ap-key empty"></i>Vazias</span></div>
      </div>`).join('')}
    </div>
  </section>

  <section class="card report-card report-card--wide ap-report">
    <div class="report-card-head"><div><h3>Distribuição mensal</h3><p>Atendimentos realizados por mês e por modelo, com o total histórico.</p></div><span class="report-icon purple">${icon('chart')}</span></div>
    <div class="ap-history">
      ${history.map(month => {
        const max = Math.max(1, ...history.map(item => item.total));
        return `<div class="ap-history-col">
          <span class="ap-history-total">${month.total || ''}</span>
          <div class="ap-history-bars">
            ${AP.queues.map(queue => `<span class="ap-history-bar ${esc(queue.tone)}" style="height:${Math.round(((month.byQueue[queue.id] || 0) / max) * 100)}%" title="${esc(queue.name)}: ${month.byQueue[queue.id] || 0}"></span>`).join('')}
          </div>
          <span class="ap-history-label">${esc(month.label)}</span>
        </div>`;
      }).join('')}
    </div>
    <div class="ap-history-foot"><strong>${apCount(historyTotal)} atendimentos</strong><span>nos últimos 6 meses</span><span class="spacer"></span>${AP.queues.map(queue => `<span class="ap-legend-item"><i class="ap-key ${esc(queue.tone)}"></i>${esc(queue.name)}</span>`).join('')}</div>
  </section>`;
}

/* ---------- exemplo completo ---------- */

function apExampleBlocks() {
  const block = (weekday, kind, start, end, duration, gap, capacity, label, monthlyWeek, queueId, spontaneous) => ({
    id: apUid('block'),
    weekday,
    kind,
    start,
    end,
    duration,
    gap,
    capacity,
    label,
    monthlyWeek: monthlyWeek || '',
    queueId: queueId || '',
    spontaneous: Boolean(spontaneous)
  });
  return [
    block(1, 'retorno', '08:00', '12:00', 20, 10, 1, 'Retorno', '', 'retorno'),
    block(1, 'individual', '13:00', '17:00', 50, 10, 1, 'Atendimento individual', '', 'geral'),
    block(2, 'individual', '08:00', '10:00', 50, 10, 1, 'Demanda espontânea', '', 'geral', true),
    block(2, 'grupo', '10:00', '10:50', 50, 0, 15, 'Grupo com Idosos'),
    block(2, 'individual', '11:00', '12:00', 50, 10, 1, 'Atendimento individual', '', 'geral'),
    block(2, 'individual', '13:00', '17:00', 50, 10, 1, 'Atendimento individual', '', 'geral'),
    block(3, 'individual', '08:00', '12:00', 50, 10, 1, 'Atendimento individual', '', 'geral'),
    block(3, 'individual', '13:00', '15:00', 50, 10, 1, 'Atendimento individual', '', 'geral'),
    block(3, 'reuniao', '15:00', '17:00', 120, 0, 0, 'Reunião de equipe'),
    block(4, 'individual', '08:00', '12:00', 50, 10, 1, 'Atendimento individual', '', 'geral'),
    block(4, 'reuniao', '14:00', '17:00', 180, 0, 0, 'Reunião geral multidisciplinar', 1),
    block(4, 'individual', '14:00', '17:00', 50, 10, 1, 'Atendimento individual', '', 'geral'),
    block(5, 'matriciamento', '08:00', '12:00', 50, 10, 10, 'Matriciamento', '', 'matriciamento'),
    block(5, 'individual', '13:00', '17:00', 50, 10, 1, 'Atendimento individual', '', 'geral')
  ];
}

function apApplyExample() {
  AP.blocks = apExampleBlocks();
  AP.settings.reserveGrave = true;
  AP.settings.confirmWindow = 5;
  apSave();
}

/* ---------- cópia de aviso ---------- */

function apNoticeText(name, dateISO) {
  const closure = apClosureFor(dateISO);
  const reason = closure ? closure.reason : 'uma mudança na agenda';
  const note = closure && closure.note ? ` ${closure.note}` : '';
  return `Olá, ${name}. Precisamos avisar que o atendimento de ${fmtDate(dateISO)} foi alterado por ${reason}.${note} Por favor, responda esta mensagem para combinarmos uma nova data. — ${(currentProfessional() || {}).name || 'Equipe'}`;
}

/* ---------- ações ---------- */

function agendaPropriaAction(action, element) {
  if (!action || !action.startsWith('ap-')) return false;
  const dataset = (element && element.dataset) || {};

  switch (action) {
    case 'ap-base-pick':
      apBasePick(dataset.target || '', dataset.id || '');
      return true;
    case 'ap-mode-propria':
      state.agendaMode = 'propria';
      savePrefs();
      render(true);
      return true;
    case 'ap-mode-siss':
      state.agendaMode = 'siss';
      savePrefs();
      render(true);
      return true;
    case 'ap-view':
      state.agendaView = dataset.view === 'dia' ? 'dia' : 'semana';
      render(true);
      return true;
    case 'ap-prev':
      state.agendaDate = addDays(state.agendaDate, state.agendaView === 'dia' ? -1 : -7);
      render(true);
      return true;
    case 'ap-next':
      state.agendaDate = addDays(state.agendaDate, state.agendaView === 'dia' ? 1 : 7);
      render(true);
      return true;
    case 'ap-today':
      state.agendaDate = TODAY;
      render(true);
      return true;

    case 'ap-config':
      apConfigModal();
      return true;
    case 'ap-config-save': {
      for (const queue of AP.queues) {
        const wait = Number((document.getElementById(`ap-q-wait-${queue.id}`) || {}).value);
        const cap = Number((document.getElementById(`ap-q-cap-${queue.id}`) || {}).value);
        if (Number.isFinite(wait) && wait >= 0) queue.minWait = wait;
        if (Number.isFinite(cap) && cap >= 1) queue.capacity = cap;
      }
      const windowValue = Number((document.getElementById('ap-confirm-window') || {}).value);
      if (Number.isFinite(windowValue) && windowValue >= 1) AP.settings.confirmWindow = windowValue;
      AP.settings.reserveGrave = Boolean((document.getElementById('ap-reserve-grave') || {}).checked);
      AP.settings.blockSissConflict = Boolean((document.getElementById('ap-conflict-siss') || {}).checked);
      apSave();
      apAssignWaiting();
      closeModal();
      render(true);
      toast('Agenda própria atualizada.');
      return true;
    }
    case 'ap-config-example':
      apApplyExample();
      closeModal();
      render(true);
      toast('Exemplo aplicado. Ajuste os blocos como precisar.');
      return true;

    case 'ap-block-add':
      apBlockModal('');
      return true;
    case 'ap-block-edit':
      apBlockModal(dataset.id);
      return true;
    case 'ap-block-remove': {
      AP.blocks = AP.blocks.filter(block => block.id !== dataset.id);
      apSave();
      apConfigModal();
      render(true);
      toast('Bloco removido.');
      return true;
    }
    case 'ap-block-save': {
      const weekday = Number((document.getElementById('ap-block-weekday') || {}).value);
      const kind = (document.getElementById('ap-block-kind') || {}).value || 'individual';
      const label = ((document.getElementById('ap-block-label') || {}).value || '').trim();
      const start = (document.getElementById('ap-block-start') || {}).value || '08:00';
      const end = (document.getElementById('ap-block-end') || {}).value || '12:00';
      const duration = Number((document.getElementById('ap-block-duration') || {}).value) || 50;
      const gap = Number((document.getElementById('ap-block-gap') || {}).value) || 0;
      const capacity = Number((document.getElementById('ap-block-capacity') || {}).value) || 1;
      const monthlyWeek = Number((document.getElementById('ap-block-monthly') || {}).value) || '';
      const spontaneous = Boolean((document.getElementById('ap-block-spontaneous') || {}).checked);
      if (apMinutes(end) <= apMinutes(start)) {
        toast('O fim precisa ser depois do início.', 'error');
        return true;
      }
      const queueId = kind === 'matriciamento' ? 'matriciamento' : kind === 'retorno' ? 'retorno' : kind === 'individual' ? 'geral' : '';
      const values = {
        weekday, kind, label: label || apKindLabel(kind), start, end,
        duration: Math.max(5, duration), gap: Math.max(0, gap), capacity: Math.max(1, capacity),
        monthlyWeek, queueId, spontaneous: kind === 'individual' ? spontaneous : false
      };
      if (dataset.id) {
        const block = AP.blocks.find(item => item.id === dataset.id);
        if (block) Object.assign(block, values);
      } else {
        AP.blocks.push(Object.assign({ id: apUid('block') }, values));
      }
      apSave();
      apConfigModal();
      render(true);
      toast('Bloco salvo.');
      return true;
    }

    case 'ap-queue-add':
      apQueueAddModal();
      return true;
    case 'ap-queue-new':
      apQueueNewModal();
      return true;
    case 'ap-queue-new-save': {
      const name = ((document.getElementById('ap-newqueue-name') || {}).value || '').trim();
      if (!name) { toast('Informe o nome da fila.', 'error'); return true; }
      const kind = (document.getElementById('ap-newqueue-kind') || {}).value || 'individual';
      const wait = Math.max(0, Math.min(30, Number((document.getElementById('ap-newqueue-wait') || {}).value) || 0));
      const capacity = Math.max(1, Math.min(30, Number((document.getElementById('ap-newqueue-cap') || {}).value) || 1));
      const priorities = Boolean((document.getElementById('ap-newqueue-priority') || {}).checked);
      const baseId = normalize(name).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'fila';
      let id = baseId;
      let suffix = 2;
      while (AP.queues.some(queue => queue.id === id)) { id = `${baseId}-${suffix}`; suffix += 1; }
      AP.queues.push(apEmptyQueue(id, name, kind, wait, capacity, (AP_KINDS[kind] || {}).tone || 'blue', priorities));
      apSave();
      apConfigModal();
      render(true);
      toast(`Fila ${name} criada.`);
      return true;
    }
    case 'ap-queue-remove':
      apQueueRemoveModal(dataset.id);
      return true;
    case 'ap-queue-remove-confirm': {
      const queue = apQueueById(dataset.id);
      if (!queue) return true;
      if (AP.queues.length <= 1) { toast('A agenda precisa de pelo menos uma fila.', 'error'); return true; }
      const waiting = AP.patients.filter(patient => patient.queueId === queue.id && !['encerrado', 'encaminhado'].includes(patient.status)).length;
      const appointments = AP.appointments.filter(item => item.queueId === queue.id).length;
      if (waiting || appointments) { apQueueRemoveModal(queue.id); return true; }
      AP.queues = AP.queues.filter(item => item.id !== queue.id);
      apSave();
      apConfigModal();
      render(true);
      toast(`Fila ${queue.name} removida.`);
      return true;
    }
    case 'ap-queue-add-save': {
      const queueId = (document.getElementById('ap-add-queue') || {}).value || 'geral';
      const name = ((document.getElementById('ap-add-name') || {}).value || '').trim();
      const phone = ((document.getElementById('ap-add-phone') || {}).value || '').trim();
      const priority = (document.getElementById('ap-add-priority') || {}).value || 'P2';
      const note = ((document.getElementById('ap-add-note') || {}).value || '').trim();
      if (!name) { toast('Informe o nome da pessoa.', 'error'); return true; }
      const base = apBasePatientFrom('ap-add', name);
      const patient = {
        id: apUid('person'),
        sourceId: base ? base.id : '',
        name,
        phone: phone || apBasePhoneFor(base),
        queueId,
        priority: apQueueById(queueId) && apQueueById(queueId).priorities ? priority : '',
        status: 'aguardando',
        addedAt: TODAY,
        notes: note,
        groupId: ''
      };
      AP.patients.push(patient);
      const placed = apAssignQueue(queueId);
      apSave();
      closeModal();
      render(true);
      const appt = AP.appointments.find(item => item.patientId === patient.id && item.status === 'scheduled');
      toast(placed && appt
        ? `${name} entrou na fila e já tem vaga em ${fmtDateShort(appt.date)} às ${apTimeLabel(appt.time)}.`
        : `${name} entrou na fila. Ainda não há vaga no horizonte.`);
      return true;
    }
    case 'ap-queue-view':
      apQueueViewModal(dataset.queue);
      return true;
    case 'ap-replan': {
      const placed = apAssignWaiting();
      render(true);
      toast(placed ? `${placed} vaga${placed === 1 ? '' : 's'} preenchida${placed === 1 ? '' : 's'} pelas filas.` : 'Nenhuma vaga nova para preencher agora.');
      return true;
    }

    case 'ap-slot-book':
      apSlotBookModal(dataset.date, dataset.block, dataset.time);
      return true;
    case 'ap-slot-book-save': {
      const name = ((document.getElementById('ap-book-name') || {}).value || '').trim();
      const phone = ((document.getElementById('ap-book-phone') || {}).value || '').trim();
      const note = ((document.getElementById('ap-book-note') || {}).value || '').trim();
      if (!name) { toast('Informe o nome da pessoa.', 'error'); return true; }
      const slots = apSlotsForDate(dataset.date);
      const slot = slots.find(item => item.blockId === dataset.block && item.start === dataset.time);
      if (!slot) { toast('Esta vaga não existe mais.', 'error'); return true; }
      const base = apBasePatientFrom('ap-book', name);
      const patient = {
        id: apUid('person'),
        sourceId: base ? base.id : '',
        name,
        phone: phone || apBasePhoneFor(base),
        queueId: slot.queueId || '',
        priority: '',
        status: 'aguardando',
        addedAt: TODAY,
        notes: note,
        groupId: ''
      };
      AP.patients.push(patient);
      AP.appointments.push({
        id: apUid('ap'),
        patientId: patient.id,
        queueId: slot.queueId || '',
        kind: slot.kind,
        blockId: slot.blockId,
        date: slot.date,
        time: slot.start,
        status: 'scheduled',
        source: 'manual',
        confirmed: true,
        notes: note,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      apSave();
      closeModal();
      render(true);
      toast(`Marcado para ${fmtDate(slot.date)} às ${apTimeLabel(slot.start)}.`);
      return true;
    }

    case 'ap-appt-open':
      apApptModal(dataset.id);
      return true;
    case 'ap-appt-done': {
      const appointment = AP.appointments.find(item => item.id === dataset.id);
      if (!appointment) return true;
      appointment.status = 'done';
      appointment.confirmed = true;
      appointment.updatedAt = new Date().toISOString();
      const note = (document.getElementById('ap-appt-note') || {}).value;
      if (typeof note === 'string') appointment.notes = note;
      const patient = apPatientById(appointment.patientId);
      if (patient && patient.status === 'aguardando') patient.status = 'em_atendimento';
      apSave();
      render(true);
      apApptModal(dataset.id);
      toast('Atendimento registrado.');
      return true;
    }
    case 'ap-appt-missed': {
      const appointment = AP.appointments.find(item => item.id === dataset.id);
      if (!appointment) return true;
      appointment.status = 'missed';
      appointment.updatedAt = new Date().toISOString();
      apSave();
      apAssignWaiting();
      render(true);
      closeModal();
      toast('Falta registrada. A vaga foi oferecida à fila.');
      return true;
    }
    case 'ap-appt-cancel': {
      const appointment = AP.appointments.find(item => item.id === dataset.id);
      if (!appointment) return true;
      appointment.status = 'cancelled';
      appointment.updatedAt = new Date().toISOString();
      apSave();
      apAssignWaiting();
      closeModal();
      render(true);
      toast('Marcação cancelada. A vaga foi oferecida à fila.');
      return true;
    }
    case 'ap-appt-confirm': {
      const appointment = AP.appointments.find(item => item.id === dataset.id);
      if (!appointment) return true;
      appointment.confirmed = true;
      appointment.updatedAt = new Date().toISOString();
      apSave();
      render(true);
      apApptModal(dataset.id);
      toast('Presença confirmada.');
      return true;
    }
    case 'ap-appt-save-note': {
      const appointment = AP.appointments.find(item => item.id === dataset.id);
      if (!appointment) return true;
      appointment.notes = (document.getElementById('ap-appt-note') || {}).value || '';
      appointment.updatedAt = new Date().toISOString();
      apSave();
      closeModal();
      toast('Anotação salva no cadastro do atendimento.');
      return true;
    }
    case 'ap-appt-return': {
      const origin = AP.appointments.find(item => item.id === dataset.id);
      if (!origin) return true;
      AP.appointments.push({
        id: apUid('ap'),
        patientId: origin.patientId,
        queueId: 'retorno',
        kind: 'retorno',
        blockId: dataset.block,
        date: dataset.date,
        time: dataset.time,
        status: 'scheduled',
        source: 'manual',
        confirmed: dataset.date <= apConfirmCutoff(),
        notes: '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      apSave();
      closeModal();
      render(true);
      toast(`Retorno marcado para ${fmtDate(dataset.date)} às ${apTimeLabel(dataset.time)}.`);
      return true;
    }
    case 'ap-appt-move': {
      const origin = AP.appointments.find(item => item.id === dataset.id);
      if (!origin) return true;
      const patient = apPatientById(origin.patientId);
      if (!patient) return true;
      if (dataset.target === 'group') {
        const groups = AP.blocks.filter(block => block.kind === 'grupo');
        if (!groups.length) { toast('Nenhum grupo configurado ainda.', 'error'); return true; }
        showModal({
          title: `Encaminhar ${apPatientLabel(patient)} para um grupo`,
          subtitle: 'O Jaci mostra a capacidade e o cronograma do grupo antes de confirmar.',
          size: 'modal-sm',
          body: `<div class="stack">
            ${groups.map(block => {
              const members = AP.patients.filter(item => item.groupId === block.id && !['encerrado', 'encaminhado'].includes(item.status));
              const cap = Number(block.capacity) || 0;
              return `<button class="ap-group-choice" data-action="ap-appt-move-group" data-id="${esc(origin.id)}" data-group="${esc(block.id)}" type="button">
                <strong>${esc(block.label || 'Grupo')}</strong>
                <span>${WEEKDAYS_FULL[Number(block.weekday)]} • ${esc(apTimeLabel(block.start))} • ${members.length}${cap ? ` de ${cap}` : ''} participantes</span>
              </button>`;
            }).join('')}
          </div>`,
          foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>`
        });
        return true;
      }
      showModal({
        title: `Encaminhar ${apPatientLabel(patient)} para uma fila`,
        subtitle: 'A fila encontra a próxima vaga respeitando a espera mínima.',
        size: 'modal-sm',
        body: `<div class="stack">
          <label class="field"><span>Fila de destino</span><select class="select input-block" id="ap-move-queue">${apQueueOptions('geral')}</select></label>
          <label class="field"><span>Prioridade (fila Geral)</span><select class="select input-block" id="ap-move-priority">
            <option value="P2">P2 — prioridade menor</option>
            <option value="P1">P1 — prioridade maior</option>
          </select></label>
        </div>`,
        foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
          <button class="btn btn-primary" data-action="ap-appt-move-queue-save" data-id="${esc(origin.id)}" type="button">${icon('arrow-right')}Encaminhar</button>`
      });
      return true;
    }
    case 'ap-appt-move-queue-save': {
      const origin = AP.appointments.find(item => item.id === dataset.id);
      if (!origin) return true;
      const patient = apPatientById(origin.patientId);
      if (!patient) return true;
      const queueId = (document.getElementById('ap-move-queue') || {}).value || 'geral';
      patient.queueId = queueId;
      patient.priority = queueId === 'geral' ? ((document.getElementById('ap-move-priority') || {}).value || 'P2') : '';
      patient.status = 'aguardando';
      patient.addedAt = TODAY;
      patient.groupId = '';
      apAssignQueue(queueId);
      apSave();
      closeModal();
      render(true);
      toast(`${apPatientLabel(patient)} entrou na fila ${(apQueueById(queueId) || {}).name || ''}.`);
      return true;
    }
    case 'ap-appt-move-group': {
      const origin = AP.appointments.find(item => item.id === dataset.id);
      const patient = origin ? apPatientById(origin.patientId) : null;
      const block = AP.blocks.find(item => item.id === dataset.group);
      if (!patient || !block) return true;
      const members = AP.patients.filter(item => item.groupId === block.id && !['encerrado', 'encaminhado'].includes(item.status));
      const cap = Number(block.capacity) || 0;
      showModal({
        title: 'Revise o encaminhamento',
        subtitle: 'Confira o cronograma e a capacidade antes de incluir a pessoa no grupo.',
        size: 'modal-sm',
        body: `<div class="stack">
          <div class="ap-review-card">
            <strong>${esc(patient.name)}</strong>
            <span>${esc(block.label || 'Grupo')}</span>
            <span>${esc(WEEKDAYS_FULL[Number(block.weekday)] || '')} • ${esc(apTimeLabel(block.start))} às ${esc(apTimeLabel(block.end))}${block.monthlyWeek ? ` • ${block.monthlyWeek}ª semana do mês` : ' • toda semana'}</span>
            <span>${members.length}${cap ? ` de ${cap}` : ''} participantes${cap && members.length >= cap ? ' • grupo cheio' : ''}</span>
          </div>
          <p class="small muted" style="margin:0">Se estiver certo, confirme. O cadastro da pessoa passa a apontar para este grupo; nada é enviado automaticamente.</p>
        </div>`,
        foot: `<button class="btn btn-secondary" data-action="ap-appt-move" data-id="${esc(origin.id)}" data-target="group" type="button">Voltar</button>
          <button class="btn btn-primary" data-action="ap-appt-move-group-confirm" data-id="${esc(origin.id)}" data-group="${esc(block.id)}" type="button">${icon('check')}Confirmar inclusão</button>`
      });
      return true;
    }
    case 'ap-appt-move-group-confirm': {
      const origin = AP.appointments.find(item => item.id === dataset.id);
      const patient = origin ? apPatientById(origin.patientId) : null;
      if (!patient) return true;
      patient.groupId = dataset.group;
      patient.queueId = '';
      patient.status = 'encaminhado';
      apSave();
      closeModal();
      render(true);
      toast(`${apPatientLabel(patient)} foi incluída no grupo.`);
      return true;
    }

    case 'ap-encaixe':
      apEncaixeModal();
      return true;
    case 'ap-enc-save': {
      const selected = (document.getElementById('ap-enc-patient') || {}).value || '';
      const typed = ((document.getElementById('ap-enc-name') || {}).value || '').trim();
      const phone = ((document.getElementById('ap-enc-phone') || {}).value || '').trim();
      const date = (document.getElementById('ap-enc-date') || {}).value || TODAY;
      const time = (document.getElementById('ap-enc-time') || {}).value || '08:00';
      const note = ((document.getElementById('ap-enc-note') || {}).value || '').trim();
      let patient = selected ? apPatientById(selected) : null;
      if (!patient) {
        if (!typed) { toast('Escolha ou digite o nome da pessoa.', 'error'); return true; }
        const base = apBasePatientFrom('ap-enc', typed);
        patient = {
          id: apUid('person'), sourceId: base ? base.id : '', name: typed,
          phone: phone || apBasePhoneFor(base), queueId: '', priority: '',
          status: 'aguardando', addedAt: TODAY, notes: note, groupId: ''
        };
        AP.patients.push(patient);
      }
      const slots = apSlotsForDate(date).filter(slot => slot.start === time);
      const slot = slots[0];
      const hadPrior = AP.appointments.some(item =>
        item.patientId === patient.id && item.status === 'scheduled' && item.source === 'fila');
      AP.appointments.push({
        id: apUid('ap'),
        patientId: patient.id,
        queueId: patient.queueId || '',
        kind: slot ? slot.kind : 'individual',
        blockId: slot ? slot.blockId : '',
        date,
        time,
        status: 'encaixe',
        source: 'encaixe',
        confirmed: true,
        notes: note,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      apSave();
      closeModal();
      render(true);
      if (hadPrior) {
        showModal({
          title: 'Encaixe feito',
          subtitle: `${apPatientLabel(patient)} já estava na fila. O que fazer com a vaga antiga?`,
          size: 'modal-sm',
          body: `<p class="small">O encaixe não apaga automaticamente o lugar que a pessoa já tinha na fila. Escolha como manter a organização.</p>
            <div class="stack">
              <button class="btn btn-secondary btn-block" data-action="ap-enc-release" data-id="${esc(patient.id)}" type="button">${icon('trash')}Liberar a vaga antiga da fila</button>
              <button class="btn btn-primary btn-block" data-action="ap-enc-keep" data-id="${esc(patient.id)}" type="button">${icon('check')}Manter a vaga antiga na fila</button>
            </div>`,
          foot: `<button class="btn btn-ghost" data-action="close-modal" type="button">Decidir depois</button>`
        });
      } else {
        toast(`Encaixe marcado para ${fmtDate(date)} às ${apTimeLabel(time)}.`);
      }
      return true;
    }
    case 'ap-enc-release': {
      for (const appointment of AP.appointments) {
        if (appointment.patientId === dataset.id && appointment.status === 'scheduled' && appointment.source === 'fila') {
          appointment.status = 'cancelled';
          appointment.cancelledReason = 'Vaga liberada por encaixe.';
        }
      }
      apSave();
      closeModal();
      render(true);
      toast('Vaga antiga liberada; a fila foi reposicionada.');
      apAssignWaiting();
      render(true);
      return true;
    }
    case 'ap-enc-keep':
      closeModal();
      toast('A vaga antiga foi mantida.');
      return true;

    case 'ap-close-day':
      apCloseDayModal();
      return true;
    case 'ap-close-save': {
      const date = (document.getElementById('ap-close-date') || {}).value || TODAY;
      const reason = ((document.getElementById('ap-close-reason') || {}).value || '').trim() || 'Dia fechado';
      const note = ((document.getElementById('ap-close-note') || {}).value || '').trim();
      const release = Boolean((document.getElementById('ap-close-release') || {}).checked);
      AP.closures = AP.closures.filter(item => item.date !== date);
      AP.closures.push({ date, reason, note, createdAt: new Date().toISOString() });
      if (release) {
        for (const appointment of AP.appointments) {
          if (appointment.date !== date) continue;
          if (appointment.status !== 'scheduled') continue;
          if (apIsConfirmed(appointment)) continue;
          appointment.status = 'cancelled';
          appointment.cancelledReason = `Dia fechado: ${reason}`;
        }
      }
      apSave();
      apAssignWaiting();
      closeModal();
      render(true);
      apClosureNoticesModal(date);
      toast('Dia fechado. Confira a lista de avisos.');
      return true;
    }
    case 'ap-closure-notices':
      apClosureNoticesModal(dataset.date);
      return true;
    case 'ap-closure-remove': {
      AP.closures = AP.closures.filter(item => item.date !== dataset.date);
      apSave();
      render(true);
      toast(`Dia ${fmtDate(dataset.date)} reaberto.`);
      return true;
    }
    case 'ap-notice-copy': {
      const text = apNoticeText(dataset.name, dataset.date);
      if (typeof copyText === 'function') copyText(text);
      toast('Aviso copiado.');
      return true;
    }
    case 'ap-notices-whatsapp':
      closeModal();
      navigate('avisos');
      toast('Use as contas e os modelos em Avisos para enviar o fechamento.');
      return true;

    case 'ap-people':
      apPeopleModal(dataset.status);
      return true;
    case 'ap-patient-status':
      apPatientStatusModal(dataset.id);
      return true;
    case 'ap-status-save': {
      const patient = apPatientById(dataset.id);
      if (!patient) return true;
      const value = (document.getElementById('ap-status-value') || {}).value || 'aguardando';
      patient.status = value;
      const note = ((document.getElementById('ap-status-note') || {}).value || '').trim();
      if (note) patient.notes = `${patient.notes || ''}${patient.notes ? ' • ' : ''}${note}`;
      if (value === 'encerrado' || value === 'encaminhado') {
        for (const appointment of AP.appointments) {
          if (appointment.patientId === patient.id && appointment.status === 'scheduled') {
            appointment.status = 'cancelled';
            appointment.cancelledReason = `Situação alterada para ${AP_STATUS[value].label}.`;
          }
        }
      }
      apSave();
      closeModal();
      render(true);
      toast('Situação atualizada.');
      return true;
    }
    case 'ap-confirm-list': {
      const list = AP.appointments
        .filter(item => ['scheduled', 'encaixe'].includes(item.status) && item.date >= TODAY && item.date <= apConfirmCutoff())
        .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
      showModal({
        title: 'Confirmações dos próximos dias',
        subtitle: `Janela de ${AP.settings.confirmWindow} dias de trabalho. O que está mais longe continua provisório.`,
        size: 'modal-lg',
        body: `<div class="stack">
          ${list.length ? `<div class="ap-modal-list">
            ${list.map(item => {
              const patient = apPatientById(item.patientId);
              return `<div class="ap-queue-person">
                <span class="ap-queue-person-copy"><strong>${esc(apPatientLabel(patient))}</strong><span>${fmtDateShort(item.date)} • ${esc(apTimeLabel(item.time))} • ${esc(apKindLabel(item.kind))}${apIsConfirmed(item) ? ' • confirmado' : ''}</span></span>
                ${apIsConfirmed(item) ? tag('Confirmado', 'green') : `<button class="btn btn-secondary btn-sm" data-action="ap-appt-confirm" data-id="${esc(item.id)}" type="button">${icon('check')}Confirmar</button>`}
                <button class="btn btn-ghost btn-sm" data-action="ap-appt-open" data-id="${esc(item.id)}" type="button">Abrir</button>
              </div>`;
            }).join('')}
          </div>` : '<p class="small muted">Nada marcado nessa janela.</p>'}
        </div>`,
        foot: `<button class="btn btn-primary" data-action="close-modal" type="button">Fechar</button>`
      });
      return true;
    }
    default:
      return false;
  }
}

/* Deixa o motor visível para depuração local e para os relatórios. */
window.JACI_AGENDA_PROPRIA = {
  get state() { return AP; },
  save: apSave,
  assign: apAssignWaiting,
  slotsForDate: apSlotsForDate,
  addWorkdays: apAddWorkdays,
  exampleBlocks: apExampleBlocks
};
