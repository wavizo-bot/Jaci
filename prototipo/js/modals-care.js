'use strict';

/* ============================================================
   Modais de cuidado: agenda, visita, rota, vaga, evento
   ============================================================ */

const TYPE_OPTIONS = [
  ['visita', 'Visita domiciliar'],
  ['consulta', 'Consulta'],
  ['exame', 'Exame'],
  ['grupo', 'Encontro de grupo'],
  ['reuniao', 'Reunião de equipe']
];
const PLACE_OPTIONS = [
  'Domicílio', 'Sala 1', 'Sala 2', 'Sala 3', 'Sala de grupo 1', 'Sala de grupo 2',
  'Recepção', 'Laboratório Municipal', 'Praça do Jardim Tarumã'
];

function openSchedule(options = {}) {
  const patient = options.patientId ? patientById(options.patientId) : null;
  const defaultType = options.type || 'visita';
  const defaultDate = options.date || (defaultType === 'visita' ? TODAY : addDays(TODAY, 1));
  const defaultStart = options.start || (defaultType === 'visita' ? '09:00' : '14:00');
  const defaultTitle = options.title || (defaultType === 'visita' ? 'Visita domiciliar' : '');
  showModal({
    title: options.visitId ? 'Reagendar cuidado' : 'Novo compromisso',
    subtitle: patient ? `${esc(patient.name)} • cadastro ${esc(patient.cadastro)}` : 'Agenda única da equipe',
    size: 'modal-lg',
    body: `<form class="form-stack" data-form="schedule-save" data-visit="${options.visitId || ''}" data-patient="${options.patientId || ''}" id="schedule-form">
      <div class="form-grid">
        ${selectBox('Tipo de cuidado', 'type', TYPE_OPTIONS, defaultType)}
        ${selectBox('Pessoa', 'patientId', [['', 'Sem pessoa vinculada'], ...[...PATIENTS].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')).map(p => [p.id, `${p.name} — ${p.cadastro}`])], options.patientId || '')}
        ${fieldBox('Data', 'date', defaultDate, 'date')}
        ${fieldBox('Horário de início', 'start', defaultStart, 'time')}
        ${fieldBox('Horário de término', 'end', options.end || '10:00', 'time')}
        ${selectBox('Profissional', 'professional', teamProfessionalNames([options.professional]).map(name => [name, name]), options.professional || TEAM[0]?.name || '')}
        ${selectBox('Local', 'place', PLACE_OPTIONS.map(place => [place, place]), options.place || (defaultType === 'visita' ? 'Domicílio' : 'Sala 2'), 'span-2')}
      </div>
      <label class="field">
        <span>Título do compromisso</span>
        <input class="input input-block" type="text" name="title" value="${esc(defaultTitle)}" placeholder="Ex.: Visita de acompanhamento">
      </label>
      <label class="field">
        <span>Motivo e orientações</span>
        <textarea class="input input-block" name="notes" placeholder="O que precisa acontecer neste cuidado?">${esc(options.notes || '')}</textarea>
      </label>
      <div class="note">${icon('calendar')} A capacidade da agenda é conferida ao salvar. Se o dia estiver cheio, o Jaci oferece a lista de espera em vez de criar conflito.</div>
    </form>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" type="submit" form="schedule-form">${icon('calendar')}Salvar na agenda</button>`
  });
}

function sissEventPatient(event) {
  if (event.patientId) return patientById(event.patientId);
  const cadastro = String(event.cadastro || '').trim();
  if (cadastro) {
    const byCadastro = PATIENTS.find(patient => String(patient.cadastro || '').trim() === cadastro);
    if (byCadastro) return byCadastro;
  }
  const target = searchNormalize(event.title);
  if (!target) return null;
  return PATIENTS.find(patient => searchNormalize(patient.name) === target) || null;
}
function openEventModal(eventId) {
  const event = agendaEventSource().find(item => item.id === eventId);
  if (!event) return;
  const preview = !EVENTS.some(item => item.id === eventId);
  if (preview) {
    const meta = EVENT_META[event.type];
    const statusMap = { confirmado: ['Confirmado', 'blue'], realizado: ['Realizado', 'green'], falta: ['Faltou', 'red'] };
    const status = statusMap[event.status] || ['Agendado', 'gray'];
    const person = sissEventPatient(event);
    const area = person ? String(person.territoryArea || person.team || 'Sem área').trim() : '';
    const firstName = person ? person.name.trim().split(/\s+/)[0] : '';
    const phoneText = person && person.phone
      ? `Olá, ${firstName}! Sobre sua consulta de ${fmtDate(event.date)} às ${fmtTime(event.start)}, posso confirmar?`
      : '';
    const phoneLink = person && person.phone ? whatsappLink(person.phone, phoneText) : '';
    showModal({
      title: event.title,
      subtitle: `${fmtDate(event.date)} • ${fmtTime(event.start)}${event.end ? ` às ${fmtTime(event.end)}` : ''} • ${esc(event.professional)}`,
      body: `<div class="event-banner">
        <span class="event-type-icon ${meta.tone}">${icon(meta.icon)}</span>
        <div class="event-banner-copy">
          <strong>${esc(meta.label)} • SISS</strong>
          <span>${esc(event.place)}</span>
        </div>
        ${tag(status[0], status[1])}
      </div>
      ${person ? `<button class="event-patient" data-action="event-patient" data-patient="${person.id}" type="button">
        ${avatar(person.name)}
        <span><strong>${esc(person.name)}</strong><span>Cadastro ${esc(person.cadastro)}${area ? ` • ${esc(area)}` : ''}</span></span>
        ${icon('chevron-right')}
      </button>` : `<div class="note">${icon('search')} Não encontrei este nome na base local. O compromisso continua visível, mas sem ficha, telefone ou endereço vinculados.</div>`}
      <div class="modal-section" style="margin-top:.9rem">
        <h3>Detalhes</h3>
        <div class="modal-list">
          <div class="modal-list-item">${icon('clock')}<span>Início ${fmtTime(event.start)}${event.end ? ` • término ${fmtTime(event.end)}` : ''}</span></div>
          <div class="modal-list-item">${icon('user')}<span>${esc(event.professional)}</span></div>
          ${person ? `<div class="modal-list-item">${icon('phone')}<span>${person.phone ? esc(person.phone) : 'Telefone não informado'}</span></div>
          <div class="modal-list-item">${icon('map-pin')}<span>${esc(person.address || 'Endereço não informado')}</span></div>
          <div class="modal-list-item">${icon('users')}<span>${esc(area || 'Sem área')}${person.microarea ? ` • microárea ${esc(person.microarea)}` : ''}</span></div>` : ''}
        </div>
      </div>
      <div class="note">${icon('info')} Esta é uma prévia local: o compromisso foi lido do Acompanhamento de Consultas e não pode ser alterado por aqui.</div>`,
      foot: `${person && person.phone ? `<button class="btn btn-secondary" data-action="whatsapp-direct" data-phone="${esc(person.phone)}" data-text="${esc(phoneText)}" type="button">${icon('whatsapp')}Abrir WhatsApp</button>` : ''}
        <span class="spacer"></span><button class="btn btn-primary" data-action="close-modal" type="button">Fechar</button>`
    });
    return;
  }
  const patient = event.patientId ? patientById(event.patientId) : null;
  const meta = EVENT_META[event.type];
  const statusMap = {
    confirmado: ['Confirmado', 'blue'],
    realizado: ['Realizado', 'green'],
    falta: ['Faltou', 'red'],
    cancelado: ['Cancelado', 'gray']
  };
  const status = statusMap[event.status] || ['Agendado', 'gray'];
  showModal({
    title: event.title,
    subtitle: `${fmtDate(event.date)} • ${fmtTime(event.start)}${event.end ? ` às ${fmtTime(event.end)}` : ''} • ${esc(event.professional)}`,
    body: `<div class="event-banner">
      <span class="event-type-icon ${meta.tone}">${icon(meta.icon)}</span>
      <div class="event-banner-copy">
        <strong>${esc(meta.label)}</strong>
        <span>${esc(event.place)}</span>
      </div>
      ${tag(status[0], status[1])}
    </div>
    ${patient ? `<button class="event-patient" data-action="event-patient" data-patient="${patient.id}" type="button">
      ${avatar(patient.name)}
      <span><strong>${esc(patient.name)}</strong><span>Cadastro ${esc(patient.cadastro)}</span></span>
      ${icon('chevron-right')}
    </button>` : `<div class="note">Compromisso sem pessoa vinculada. Pode ser uma reunião, um grupo aberto ou uma atividade coletiva.</div>`}
    <div class="modal-section" style="margin-top:.9rem">
      <h3>Detalhes</h3>
      <div class="modal-list">
        <div class="modal-list-item">${icon('clock')}<span>Início ${fmtTime(event.start)}${event.end ? ` • término ${fmtTime(event.end)}` : ''}</span></div>
        <div class="modal-list-item">${icon('map-pin')}<span>${esc(event.place)}</span></div>
        <div class="modal-list-item">${icon('user')}<span>${esc(event.professional)}</span></div>
      </div>
    </div>
    <div class="note">${icon('wifi-off')} Este compromisso já está disponível no modo offline deste computador.</div>`,
    foot: `<button class="btn btn-secondary" data-action="event-reschedule" data-event="${event.id}" type="button">${icon('calendar')}Reagendar</button>
      <span class="spacer"></span>
      ${event.status !== 'falta' && event.status !== 'realizado' ? `<button class="btn btn-ghost" data-action="event-miss" data-event="${event.id}" type="button">${icon('x')}Marcar falta</button>` : ''}
      ${event.status !== 'realizado' ? `<button class="btn btn-primary" data-action="event-confirm" data-event="${event.id}" type="button">${icon('check')}Confirmar presença</button>` : `<button class="btn btn-primary" data-action="close-modal" type="button">Fechar</button>`}`
  });
}

/* ---------- Visitas ---------- */

function visitFormFields() {
  return `
    <div class="drawer-section">
      <h3>Instrumento de visita <span class="field-badge">versão 3.2</span></h3>
      <div class="form-grid">
        ${fieldBox('Pressão arterial (mmHg)', 'pa', '', 'text')}
        ${fieldBox('Glicemia capilar (mg/dL)', 'glicemia', '', 'text')}
        ${fieldBox('Peso (kg)', 'peso', '', 'text')}
        ${fieldBox('Temperatura (°C)', 'temperatura', '', 'text')}
      </div>
    </div>
    <div class="drawer-section">
      <h3>O que foi feito</h3>
      <div class="check-grid">
        ${checkItem('procedures', 'PA aferida', 'Pressão arterial aferida', true)}
        ${checkItem('procedures', 'Glicemia', 'Glicemia capilar', false)}
        ${checkItem('procedures', 'Curativo', 'Curativo trocado', false)}
        ${checkItem('procedures', 'Medicação', 'Revisão da medicação', true)}
        ${checkItem('procedures', 'Vacina', 'Vacinação verificada', false)}
        ${checkItem('procedures', 'Alimentação', 'Orientação alimentar', false)}
        ${checkItem('procedures', 'Pele', 'Avaliação da pele', false)}
        ${checkItem('procedures', 'Encaminhamento', 'Encaminhamento feito', false)}
      </div>
    </div>
    <div class="drawer-section">
      <h3>Registro da visita</h3>
      <label class="field">
        <span>Observações e conduta</span>
        <textarea class="input input-block" name="notes" placeholder="O que mudou desde a última visita? Qual é o próximo passo?"></textarea>
      </label>
      <label class="field" style="margin-top:.55rem">
        <span>Próximo cuidado</span>
        <input class="input input-block" type="text" name="nextCare" placeholder="Ex.: retorno em 30 dias, nova visita em 15 dias">
      </label>
    </div>
    <div class="drawer-section">
      <label class="check-item">
        <input type="checkbox" name="needsAttention" value="1">
        <span class="check-box">${icon('check')}</span>
        <span>Precisa de atenção da equipe nas próximas 24 horas</span>
      </label>
    </div>`;
}
function openVisitDrawer(visitId) {
  const visit = VISITS.find(item => item.id === visitId);
  if (!visit) return;
  const patient = patientById(visit.patientId);
  if (!patient) return;
  if (visit.status === 'concluida' || visit.status === 'ausente') {
    openVisitRecord(visitId);
    return;
  }
  const priorityTone = visit.priority === 'Prioridade 1' ? 'clay' : visit.priority === 'Prioridade 2' ? 'amber' : 'gray';
  showDrawer(`
    <div class="drawer-head">
      ${avatar(patient.name, 'avatar-lg')}
      <div class="drawer-head-copy">
        <h2>${esc(patient.name)}</h2>
        <p>${esc(patient.cadastro)} • ${esc(patient.address)}</p>
      </div>
      <button class="modal-close" data-action="close-drawer" type="button" aria-label="Fechar">${icon('x')}</button>
    </div>
    <div class="drawer-body">
      <div class="drawer-stats">
        <div class="drawer-stat"><strong>${fmtTime(visit.time)}</strong><span>horário previsto</span></div>
        <div class="drawer-stat"><strong>${getAge(patient.birth)}</strong><span>idade</span></div>
        <div class="drawer-stat"><strong>${esc(patient.microarea)}</strong><span>microárea</span></div>
      </div>
      <div class="chip-row" style="margin-bottom:.8rem">
        ${tag(visit.priority, priorityTone)}
        ${tag(visit.type, 'green')}
        ${tag('Offline', 'blue')}
        ${patient.conditions.includes('domiciliado') ? tag('Domiciliado', 'purple') : ''}
      </div>
      <div class="note" style="margin-bottom:.9rem">${icon('alert-triangle')} <span class="strong">Motivo da visita:</span> ${esc(visit.reason)}</div>

      ${patient.alerts.length ? `<div class="drawer-section">
        <h3>Antes de entrar</h3>
        ${patient.alerts.slice(0, 2).map(alert => `<div class="next-card ${alert.tone === 'alert' ? 'is-alert' : alert.tone === 'warning' ? 'is-warning' : ''}" style="margin-bottom:.4rem">
          <span class="next-icon">${icon(alert.icon)}</span>
          <span class="next-copy"><strong>${esc(alert.title)}</strong><span>${esc(alert.detail)}</span></span>
        </div>`).join('')}
      </div>` : ''}

      <form data-form="visit-complete" data-visit="${visit.id}" id="visit-form">
        ${visitFormFields()}
      </form>
    </div>
    <div class="drawer-foot">
      <button class="btn btn-primary" type="submit" form="visit-form">${icon('check-circle')}Registrar visita</button>
      <button class="btn btn-ghost" data-action="visit-miss" data-visit="${visit.id}" type="button">${icon('x')}Não estava em casa</button>
      <button class="btn btn-ghost" data-action="visit-reschedule" data-visit="${visit.id}" type="button">${icon('calendar')}Reagendar</button>
    </div>`);
}
function openVisitRecord(visitId) {
  const visit = VISITS.find(item => item.id === visitId);
  if (!visit) return;
  const patient = patientById(visit.patientId);
  if (!patient) return;
  const record = visit.record || {};
  const isAbsent = visit.status === 'ausente';
  showDrawer(`
    <div class="drawer-head">
      ${avatar(patient.name, 'avatar-lg')}
      <div class="drawer-head-copy">
        <h2>${isAbsent ? 'Visita não realizada' : 'Visita concluída'}</h2>
        <p>${esc(patient.name)} • ${fmtDate(visit.date)} • ${fmtTime(visit.time)}</p>
      </div>
      <button class="modal-close" data-action="close-drawer" type="button" aria-label="Fechar">${icon('x')}</button>
    </div>
    <div class="drawer-body">
      <div class="drawer-stats">
        <div class="drawer-stat"><strong>${esc(visit.status === 'concluida' ? (visit.completedAt || '—') : '—')}</strong><span>horário do registro</span></div>
        <div class="drawer-stat"><strong>${esc(visit.priority.replace('Prioridade ', 'P'))}</strong><span>prioridade</span></div>
        <div class="drawer-stat"><strong>${esc(visit.type)}</strong><span>tipo de visita</span></div>
      </div>
      ${isAbsent ? `<div class="note"><span class="strong">A pessoa não estava em casa.</span> ${esc(visit.reason)} A visita continua na fila de acompanhamento e pode ser reagendada.</div>` : `
        <div class="drawer-section">
          <h3>Registro</h3>
          <div class="modal-list">
            ${record.pa ? `<div class="modal-list-item">${icon('activity')}<span><strong>Pressão arterial:</strong> ${esc(record.pa)} mmHg</span></div>` : ''}
            ${record.glicemia ? `<div class="modal-list-item">${icon('droplet')}<span><strong>Glicemia:</strong> ${esc(record.glicemia)} mg/dL</span></div>` : ''}
            ${record.peso ? `<div class="modal-list-item">${icon('activity')}<span><strong>Peso:</strong> ${esc(record.peso)} kg</span></div>` : ''}
            ${record.temperatura ? `<div class="modal-list-item">${icon('activity')}<span><strong>Temperatura:</strong> ${esc(record.temperatura)} °C</span></div>` : ''}
          </div>
        </div>
        ${record.procedures && record.procedures.length ? `<div class="drawer-section"><h3>Procedimentos</h3><div class="chip-row">${record.procedures.map(item => tag(item, 'green')).join('')}</div></div>` : ''}
        ${record.notes ? `<div class="drawer-section"><h3>Observações</h3><div class="note-box">${esc(record.notes)}<div class="note-meta"><span>${esc(visit.professional || 'Maycon Marques dos Reis Mello')}</span><span>${fmtDate(visit.date)} • ${esc(visit.completedAt || '')}</span></div></div></div>` : ''}
        ${record.nextCare ? `<div class="drawer-section"><h3>Próximo cuidado</h3><div class="note">${esc(record.nextCare)}</div></div>` : ''}
      `}
      <div class="drawer-section">
        <h3>Ficha da pessoa</h3>
        <button class="event-patient" data-action="event-patient" data-patient="${patient.id}" type="button">
          ${avatar(patient.name)}
          <span><strong>${esc(patient.name)}</strong><span>${esc(patient.cadastro)}</span></span>
          ${icon('chevron-right')}
        </button>
      </div>
    </div>
    <div class="drawer-foot">
      <button class="btn btn-secondary" data-action="visit-reschedule" data-visit="${visit.id}" type="button">${icon('calendar')}${isAbsent ? 'Reagendar visita' : 'Agendar retorno'}</button>
      <button class="btn btn-ghost" data-action="event-patient" data-patient="${patient.id}" type="button">${icon('user')}Abrir ficha</button>
    </div>`);
}

/* ---------- Rota ---------- */

function openRoute() {
  const seen = new Set();
  const stops = dayVisits(TODAY)
    .filter(visit => visit.status === 'pendente')
    .map(visit => ({ visit, patient: patientById(visit.patientId) }))
    .filter(item => item.patient)
    .filter(item => {
      const key = `${item.patient.address}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 12);
  showModal({
    title: 'Rota de hoje',
    subtitle: `${stops.length} visitas • 2,4 km • cerca de 2h10`,
    body: `<div class="route-list">
      ${stops.map((stop, index) => `<div class="route-stop">
        <span class="route-marker">${index + 1}</span>
        <div class="route-copy">
          <strong>${esc(stop.patient.name)}</strong>
          <span>${esc(stop.patient.address)}</span>
          <span class="tiny muted">${fmtTime(stop.visit.time)} • ${esc(stop.visit.type)}</span>
        </div>
        <button class="btn btn-ghost btn-sm" data-action="visit-start" data-visit="${stop.visit.id}" type="button">Abrir</button>
      </div>`).join('') || '<div class="note">Não há visitas pendentes para hoje.</div>'}
    </div>
    <div class="note" style="margin-top:.8rem">${icon('wifi-off')} A rota é uma lista ordenada pelos endereços do território já baixado neste computador — o Jaci não usa mapa.</div>`,
    foot: `<button class="btn btn-secondary" data-action="copy-route" type="button">${icon('copy')}Copiar rota</button>
      <button class="btn btn-primary" data-action="route-start" type="button">${icon('play')}Iniciar primeira visita</button>`
  });
}

/* ---------- Conferência e envio de visitas ---------- */

function openVisitSync(channel = 'siss') {
  const isArbo = channel === 'arboviroses';
  const selected = selectedConferenceVisits();
  if (!selected.length) {
    toast('Selecione os endereços na conferência antes de enviar.', 'error');
    return;
  }
  const done = selected.filter(visit => visitOutcome(visit) === 'realizada').length;
  const missed = selected.filter(visit => visitOutcome(visit) === 'nao').length;
  const pending = selected.length - done - missed;
  /* A conferência seleciona PESSOAS; o site recebe IMÓVEIS. Mostrar os dois
     números separados evita a impressão de que o Jaci perdeu endereços. */
  const addressCount = new Set(selected.map(visit => visitAddressKey(visit))).size;
  const siss = state.integrations.siss;
  const arbo = state.integrations.arboviroses;
  const cfg = state.integrations.sissauto || {};
  const ready = isArbo ? arbo.configured : siss.configured;
  const plans = buildSissAutoPlans(isArbo ? 'arboviroses' : 'siss');
  const totals = planTotals(plans);
  const planGaps = [];
  if (!(typeof sissAgentFullName === 'function' ? sissAgentFullName() : String(cfg.agente || '').trim())) planGaps.push('nome completo do agente');
  if (!String(cfg.unidade || '').trim()) planGaps.push('unidade oficial');
  showModal({
    title: isArbo ? 'Enviar visitas às Arboviroses' : 'Enviar visitas ao SissOnline',
    subtitle: isArbo
      ? 'O Jaci abre o painel já logado, preenche os campos e espera você revisar e salvar.'
      : 'O Jaci abre o SissOnline numa janela própria, preenche as fichas de visita e confirma o dia.',
    size: 'modal-lg visit-send-modal',
    body: `<div class="import-summary">
      <div class="summary-tile"><strong>${addressCount}</strong><span>endereço${addressCount === 1 ? '' : 's'}</span></div>
      <div class="summary-tile"><strong>${selected.length}</strong><span>pessoa${selected.length === 1 ? '' : 's'} na conferência</span></div>
      <div class="summary-tile"><strong>${done}</strong><span>realizadas</span></div>
      <div class="summary-tile clay"><strong>${missed}</strong><span>não realizadas</span></div>
    </div>
    ${pending ? `<p class="field-hint" style="margin-top:.5rem">${icon('info')}${pending} pessoa${pending === 1 ? '' : 's'} sem marcação não entram no envio até serem marcadas.</p>` : ''}
    <div class="modal-section" style="margin-top:1rem">
      <h3>Conferência do relatório</h3>
      <div class="visit-sync-list">
        ${selected.map(visit => {
          const patient = patientById(visit.patientId);
          if (!patient) return '';
          const outcome = visitOutcome(visit);
          return `<div class="visit-sync-row">
            <span class="status-dot ${outcome === 'realizada' ? 'is-on' : outcome === 'nao' ? 'is-off' : ''}"></span>
            <div class="visit-sync-copy"><strong>${esc(patient.name)}</strong><span>${esc(patient.address)} • ${fmtDate(visit.date)} às ${fmtTime(visit.time)}</span></div>
            <span class="visit-sync-badge">${outcome === 'realizada' ? tag('Realizada', 'green') : outcome === 'nao' ? tag('Não realizada', 'gray') : tag('Sem marcação', 'amber')}</span>
          </div>`;
        }).join('')}
      </div>
    </div>
    <div class="modal-section">
      <h3>Preenchimento no site oficial</h3>
      <p class="field-hint">${icon('home')}${totals.casas} imóve${totals.casas === 1 ? 'l' : 'is'} • ${totals.pessoas} pessoa${totals.pessoas === 1 ? '' : 's'} • ${totals.planos} bairro${totals.planos === 1 ? '' : 's'}. Moradores da mesma casa viram um único envio.</p>
      <div class="modal-list" style="margin-top:.6rem">
        <div class="modal-list-item">${icon('external')}<span><strong>1. O Jaci abre a sessão do SissOnline.</strong> É uma janela própria, com os cookies deste computador.</span></div>
        <div class="modal-list-item">${icon('link')}<span><strong>2. Se o site pedir login</strong>, entre com o seu cartão, senha e desafio nessa janela. O Jaci continua sozinho.</span></div>
        <div class="modal-list-item">${icon('upload')}<span><strong>3. O preenchimento começa.</strong> O Jaci digita o CNS de cada pessoa, marca os padrões e salva a ficha.</span></div>
        <div class="modal-list-item">${icon('check-circle')}<span><strong>4. Confirme e registre o dia.</strong> O Jaci mostra o resumo; só depois disso o dia fica marcado como enviado.</span></div>
        <div class="modal-list-item">${icon('home')}<span><strong>1 imóvel = 1 envio.</strong> Moradores da mesma casa não duplicam o imóvel.</span></div>
        ${planGaps.length ? `<div class="modal-list-item">${icon('alert-triangle')}<span><strong>Falta configurar:</strong> ${esc(planGaps.join(' e '))}. Complete em Configurações → Integrações.</span></div>` : ''}
      </div>
      <div class="row" style="gap:.5rem;flex-wrap:wrap;margin-top:.7rem">
        <button class="btn btn-secondary btn-sm" data-action="plan-preview" data-channel="${isArbo ? 'arboviroses' : 'siss'}" type="button">${icon('search')}Revisar o que será preenchido</button>
      </div>
    </div>
    <div class="modal-section">
      <h3>${isArbo ? 'Sessão das Arboviroses' : 'Login do SissOnline'}</h3>
      <div class="settings-row">
        <div class="row" style="align-items:center;gap:.55rem">
          <span class="stat-icon ${isArbo ? 'clay' : 'blue'}">${icon(isArbo ? 'bug' : 'link')}</span>
          <span class="settings-label"><strong>${esc(isArbo ? (arbo.email || 'Login não configurado') : (siss.user || 'Login não configurado'))}</strong><span>${esc(isArbo ? 'Painel de Arboviroses' : siss.unit)}</span></span>
        </div>
        <div class="settings-value">${ready ? `<span class="credential-status">${icon('check-circle')}${isArbo ? 'Sessão pronta' : 'Conta informada'}</span>` : `<span class="credential-status is-pending">${icon('alert-circle')}Configurar login</span>`}</div>
      </div>
      ${isArbo ? `<div class="modal-list" style="margin-top:.6rem">
        <div class="modal-list-item">${icon('lock')}<span><strong>O Jaci guarda o login.</strong> A senha fica salva neste computador; o site recebe a sessão, não o arquivo da senha.</span></div>
        <div class="modal-list-item">${icon('external')}<span><strong>O painel abre em outra aba, preenchido.</strong> O Jaci leva você direto ao formulário e deixa o botão Enviar para a sua revisão.</span></div>
        <div class="modal-list-item">${icon('check-circle')}<span><strong>Comprovante local.</strong> O Jaci registra data, hora, endereços e o canal usado.</span></div>
      </div>` : `<div class="modal-list" style="margin-top:.6rem">
        <div class="modal-list-item">${icon('file-text')}<span><strong>Plano da Visita Domiciliar.</strong> As visitas realizadas e não realizadas do dia vão no mesmo arquivo.</span></div>
        <div class="modal-list-item">${icon('check-circle')}<span><strong>O site confirma.</strong> O Jaci só registra o dia como enviado depois que você volta e confirma.</span></div>
      </div>`}
    </div>
    <div class="integration-settings-note">${icon('shield')}<span>${ready ? 'Nada é enviado antes de você confirmar. O comprovante fica no histórico e no registro de ações.' : 'As credenciais ainda não estão salvas. Abra Configurações → Integrações antes de enviar.'}</span></div>`,
    foot: `${!ready ? `<button class="btn btn-secondary" data-action="${isArbo ? 'arboviroses-settings' : 'siss-settings'}" type="button">${icon('settings')}Configurar login</button>` : `<button class="btn btn-secondary" data-action="${isArbo ? 'arboviroses-open' : 'siss-import'}" type="button">${icon(isArbo ? 'external' : 'download')}${isArbo ? 'Abrir painel' : 'Buscar agenda'}</button>`}
      <span class="spacer"></span>
      <button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" data-action="visit-send-confirm" data-channel="${channel}" type="button" ${ready ? '' : 'disabled'}>${icon('external')}${isArbo ? 'Preencher e abrir Arboviroses' : (typeof sissLancamentoDisponivel === 'function' && sissLancamentoDisponivel() ? 'Lançar no SissOnline' : 'Gerar plano do dia')}</button>`
  });
}

/* Envio demorado: mostra etapa, relógio e barra para a pessoa saber que o
   programa está trabalhando e não travou. */
function startVisitSendProgress(channel, total, onDone) {
  const isArbo = channel === 'arboviroses';
  const body = document.querySelector('.modal-body');
  const foot = document.querySelector('.modal-foot');
  if (!body) { onDone(); return; }
  const steps = [
    { label: 'Conferindo os endereços marcados', detail: `${total} endereço${total === 1 ? '' : 's'} na conferência` },
    { label: isArbo ? 'Abrindo o painel das Arboviroses' : 'Abrindo a sessão do SissOnline', detail: 'Usando o login guardado neste computador' },
    { label: 'Preenchendo as fichas', detail: isArbo ? 'Um imóvel por envio, sem duplicar moradores' : 'Visitas realizadas e não realizadas no mesmo relatório' },
    { label: 'Conferindo o comprovante', detail: 'Data, hora e canal de cada envio' },
    { label: 'Salvando no histórico local', detail: 'O dia fica marcado como enviado' }
  ];
  body.innerHTML = `<div class="send-progress" role="status" aria-live="polite">
    <div class="send-progress-head">
      <span class="send-spinner" aria-hidden="true"></span>
      <div class="send-progress-copy">
        <strong data-send-step>${esc(steps[0].label)}</strong>
        <span data-send-detail>${esc(steps[0].detail)}</span>
      </div>
      <span class="send-clock" data-send-clock>00:00</span>
    </div>
    <div class="send-track"><span class="send-bar" data-send-bar style="width:6%"></span></div>
    <ol class="send-steps">
      ${steps.map((step, index) => `<li data-send-step-item="${index}"><span class="send-step-dot"></span><span><strong>${esc(step.label)}</strong><small>${esc(step.detail)}</small></span></li>`).join('')}
    </ol>
    <p class="tiny muted">O envio pode levar alguns segundos. Se o site oficial estiver lento, o Jaci continua tentando e mostra cada etapa aqui.</p>
  </div>`;
  if (foot) foot.innerHTML = `<span class="tiny muted">Não feche o Jaci enquanto o envio termina.</span><span class="spacer"></span><button class="btn btn-secondary" data-action="close-modal" type="button" disabled>Enviando…</button>`;
  const clock = body.querySelector('[data-send-clock]');
  const bar = body.querySelector('[data-send-bar]');
  const stepLabel = body.querySelector('[data-send-step]');
  const stepDetail = body.querySelector('[data-send-detail]');
  const started = Date.now();
  const tick = setInterval(() => {
    const seconds = Math.floor((Date.now() - started) / 1000);
    if (clock) clock.textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  }, 250);
  const timers = [];
  steps.forEach((step, index) => {
    timers.push(setTimeout(() => {
      if (stepLabel) stepLabel.textContent = step.label;
      if (stepDetail) stepDetail.textContent = step.detail;
      if (bar) bar.style.width = `${Math.round(((index + 1) / steps.length) * 100)}%`;
      body.querySelectorAll('[data-send-step-item]').forEach(item => {
        const itemIndex = Number(item.dataset.sendStepItem);
        item.classList.toggle('is-done', itemIndex < index);
        item.classList.toggle('is-active', itemIndex === index);
      });
    }, 500 + index * 750));
  });
  timers.push(setTimeout(() => {
    clearInterval(tick);
    onDone();
  }, 500 + steps.length * 750 + 500));
}

/* ---------- Vagas ---------- */

const SLOT_SUGGESTIONS = [
  { date: '2026-11-25', start: '11:00', professional: 'Maycon Marques dos Reis Mello', label: 'Visita domiciliar', reason: 'Encaixe livre na manhã' },
  { date: '2026-11-26', start: '10:30', professional: 'Paula Nogueira', label: 'Consulta', reason: 'Sala 2 disponível' },
  { date: '2026-11-27', start: '08:30', professional: 'Sandra Reis', label: 'Visita domiciliar', reason: 'Rota próxima à microárea 01' },
  { date: '2026-11-30', start: '09:00', professional: 'Maycon Marques dos Reis Mello', label: 'Visita domiciliar', reason: 'Primeiro horário do dia' }
];
function openSlots(patientId = '') {
  showModal({
    title: 'Encontrar a melhor vaga',
    subtitle: 'A sugestão considera prioridade, distância, capacidade e vínculo com o profissional.',
    body: `<div class="slot-suggest">
      ${SLOT_SUGGESTIONS.map((slot, index) => `<label class="slot-suggest-item ${index === 0 ? 'is-active' : ''}">
        <input type="radio" name="slot" value="${index}" ${index === 0 ? 'checked' : ''}>
        <span class="slot-suggest-copy">
          <strong>${fmtDate(slot.date)} • ${fmtTime(slot.start)}</strong>
          <span>${esc(slot.professional)} • ${esc(slot.label)}</span>
          <span class="tiny muted">${esc(slot.reason)}</span>
        </span>
        ${tag('Livre', 'green')}
      </label>`).join('')}
    </div>
    <div class="note" style="margin-top:.8rem">${icon('info')} Se nenhuma vaga servir, o Jaci coloca a pessoa na lista <strong>sem vaga</strong> e avisa quando abrir um encaixe. Prioridade 1 nunca fica sem resposta.</div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" data-action="slot-pick" data-patient="${patientId}" type="button">${icon('calendar')}Usar esta vaga</button>`
  });
}
