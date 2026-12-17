'use strict';

/* ============================================================
   Grupos, encontros e campanhas
   ============================================================ */

function openGroupDrawer(groupId) {
  const group = groupById(groupId);
  if (!group) return;
  const linked = group.memberIds.map(id => patientById(id)).filter(Boolean);
  const care = groupCareRule(group);
  const stats = groupAttendanceStats(group);
  const meeting = selectedGroupMeeting(group);
  const meetingDate = meeting ? meeting.date : '';
  const counts = groupAttendanceCounts(group, meetingDate);
  const names = group.memberNames.length ? group.memberNames : linked.map(patient => patient.name);
  const linkedByName = new Map(linked.map(patient => [patient.name, patient]));
  const rates = new Map(stats.people.map(person => [person.name, person]));
  const memberSet = new Set(names);
  const meetings = stats.meetings;
  const absentNow = meeting
    ? names.filter(name => (meeting.attendance || {})[name] === 'falta')
    : [];
  const goodAttendance = stats.people
    .filter(person => person.total >= 2 && person.rate !== null && person.rate >= 75)
    .sort((a, b) => b.rate - a.rate || b.total - a.total);
  const goodTotal = goodAttendance.length;
  goodAttendance.splice(6);
  showDrawer(`
    <div class="drawer-head">
      <span class="group-icon ${group.tone}">${icon(group.icon)}</span>
      <div class="drawer-head-copy">
        <h2>${esc(group.name)}</h2>
        <p>${esc(group.type)} • ${esc(groupOccurrenceLabel(group))}</p>
      </div>
      <button class="modal-close" data-action="close-drawer" type="button" aria-label="Fechar">${icon('x')}</button>
    </div>
    <div class="drawer-body">
      <div class="drawer-stats">
        <div class="drawer-stat"><strong>${group.participants}</strong><span>pessoas na lista</span></div>
        <div class="drawer-stat"><strong>${group.participants}/${group.capacity}</strong><span>ocupação</span></div>
        <div class="drawer-stat"><strong>${group.careMode === 'lista' ? 'Individual' : stats.average === null ? '—' : `${stats.average}%`}</strong><span>${group.careMode === 'lista' ? 'atendimento' : stats.average === null ? 'sem presenças registradas' : 'presença média'}</span></div>
      </div>
      <p class="small muted" style="margin-bottom:.9rem">${esc(group.description)}</p>

      ${care ? `<div class="group-care-card ${care.tone}">
        <div class="group-care-head">${icon(care.icon)}<div class="group-care-copy"><strong>${esc(care.title)}</strong><span>${esc(care.detail)}</span><span class="group-care-source">${esc(care.source)} • ${esc(care.status)}</span></div></div>
      </div>` : ''}

      ${group.careMode === 'lista' ? `<div class="drawer-section">
        <h3>Como esta lista funciona</h3>
        <div class="group-next">
          <span class="group-next-copy">
            <strong>Atendimento individual, sem encontro coletivo</strong>
            <span>A lista reúne pessoas com algo em comum. Use para mensagens, busca ativa e registro; o cuidado de cada pessoa segue o programa indicado acima.</span>
          </span>
          <button class="btn btn-secondary btn-sm" data-action="group-message" data-group="${group.id}" type="button">${icon('whatsapp')}Mensagem</button>
        </div>
        <div class="note tiny" style="margin-top:.5rem">${icon('info')} Não há agenda coletiva para esta lista. Consultas e visitas individuais continuam na agenda de cada pessoa.</div>
      </div>` : `<div class="drawer-section">
        <h3>Como o grupo acontece</h3>
        <div class="group-next">
          <span class="group-next-date"><strong>${fmtDateShort(group.nextDate)}</strong><span>${MONTHS_SHORT[parseISO(group.nextDate).getMonth()]}</span></span>
          <span class="group-next-copy">
            <strong>${fmtTime(group.nextTime)} • ${esc(group.place)}</strong>
            <span>${esc(groupOccurrenceLabel(group))}</span>
          </span>
          <button class="btn btn-secondary btn-sm" data-action="group-new-meeting" data-group="${group.id}" type="button">${icon('calendar')}Encontro</button>
        </div>
        <div class="note tiny" style="margin-top:.5rem">${icon('info')} A recorrência combina com o formato: <strong>semanal</strong> usa dias da semana, <strong>quinzenal</strong> conta 14 dias a partir do primeiro encontro, <strong>mensal</strong> usa uma semana do mês ou um dia fixo.</div>
      </div>`}

      ${group.careMode === 'coletivo' ? '' : `<div class="drawer-section">
        <h3>Participantes <span class="tiny muted">(${group.participants})</span></h3>
        <div class="participant-list">
          ${linked.map(patient => `<button class="participant-row" data-action="event-patient" data-patient="${patient.id}" type="button">
            ${avatar(patient.name, 'avatar-sm')}
            <span><strong>${esc(patient.name)}</strong><span>${esc(patientCadastroLabel(patient))}</span></span>
            ${icon('chevron-right')}
          </button>`).join('')}
          ${group.memberNames.filter(name => !linked.some(patient => patient.name === name)).slice(0, 8).map(name => `<div class="participant-row is-static">
            ${avatar(name, 'avatar-sm')}
            <span><strong>${esc(name)}</strong><span>Participante do grupo</span></span>
          </div>`).join('')}
        </div>
        <div class="note tiny" style="margin-top:.5rem">${group.participants - group.memberNames.length > 0 ? `+${group.participants - group.memberNames.length} participantes no grupo` : 'Lista de participantes vinculada à ficha e à agenda.'}</div>
        ${linked.some(patient => !patient.cadastro) ? `<div class="note tiny" style="margin-top:.5rem">${icon('info')}<span>Alguns participantes ainda não têm número de cadastro porque o relatório Cadastros Detalhados (DUPLICIDADES) não chegou. O número exibido como CNS é o cartão do SUS, não o cadastro.</span></div>` : ''}
      </div>`}

      ${group.careMode === 'coletivo' ? `<div class="drawer-section">
        <div class="row-between" style="align-items:flex-start;gap:.6rem">
          <div>
            <h3 style="margin:0">Participantes e presenças <span class="tiny muted">(${names.length < group.participants ? `${names.length} de ${group.participants}` : names.length})</span></h3>
            <p class="tiny muted" style="margin:.15rem 0 0">Cada encontro tem a própria lista. Dá para lançar também encontros anteriores.</p>
          </div>
          <button class="btn btn-secondary btn-sm" data-action="group-meeting-add" data-group="${group.id}" type="button">${icon('calendar')}Registrar encontro</button>
        </div>
        ${meetings.length ? `
        <div class="group-meeting-picker">
          <label class="field" style="margin:0">
            <span>Encontro</span>
            <select class="select input-block" data-group-meeting="${group.id}">
              ${meetings.map(item => {
                const present = Object.keys(item.attendance || {}).filter(name => memberSet.has(name) && item.attendance[name] === 'presente').length;
                const marked = Object.keys(item.attendance || {}).filter(name => memberSet.has(name) && (item.attendance[name] === 'presente' || item.attendance[name] === 'falta')).length;
                return `<option value="${esc(item.date)}" ${item.date === meetingDate ? 'selected' : ''}>${fmtDate(item.date)} • ${present} presente${present === 1 ? '' : 's'} de ${marked} marcado${marked === 1 ? '' : 's'}</option>`;
              }).join('')}
            </select>
          </label>
          <span class="group-meeting-count">${meetings.length} encontro${meetings.length === 1 ? '' : 's'} registrado${meetings.length === 1 ? '' : 's'}</span>
        </div>
        <div class="attendance-summary">
          <div class="attendance-tile present"><strong>${counts.present}</strong><span>presentes</span></div>
          <div class="attendance-tile absent"><strong>${counts.absent}</strong><span>faltas</span></div>
          <div class="attendance-tile"><strong>${counts.unmarked}</strong><span>sem marcação</span></div>
        </div>
        <div class="attendance-list" style="margin-top:.55rem">
          ${names.map(name => {
            const value = (meeting.attendance || {})[name] || '';
            const person = rates.get(name);
            const history = person && person.total
              ? ` • ${person.rate}% em ${person.total} encontro${person.total === 1 ? '' : 's'}`
              : '';
            const label = value === 'presente' ? 'Presente neste encontro' : value === 'falta' ? 'Faltou a este encontro' : 'Presença ainda não registrada';
            const patient = linkedByName.get(name);
            return `<div class="attendance-row">
              ${avatar(name, 'avatar-sm')}
              <span class="attendance-person"${patient ? ` data-patient="${patient.id}" title="Abrir cadastro de ${esc(name)}" role="link" tabindex="0"` : ''}><strong>${esc(name)}</strong><span>${label}${history}</span></span>
              <span class="attendance-toggle">
                <button class="${value === 'presente' ? 'is-present' : ''}" data-action="group-attendance" data-group="${group.id}" data-date="${esc(meeting.date)}" data-name="${esc(name)}" data-value="presente" type="button" aria-pressed="${value === 'presente'}">${icon('check')}Presente</button>
                <button class="${value === 'falta' ? 'is-absent' : ''}" data-action="group-attendance" data-group="${group.id}" data-date="${esc(meeting.date)}" data-name="${esc(name)}" data-value="falta" type="button" aria-pressed="${value === 'falta'}">${icon('x')}Faltou</button>
              </span>
            </div>`;
          }).join('')}
        </div>
        <div class="group-attendance-lists">
          <div class="group-attendance-box">
            <strong>${icon('alert-circle')}Faltaram neste encontro (${absentNow.length})</strong>
            ${absentNow.length
              ? `<span class="tiny muted">${absentNow.slice(0, 8).map(esc).join(' • ')}${absentNow.length > 8 ? ` • +${absentNow.length - 8}` : ''}</span>`
              : '<span class="tiny muted">Ninguém marcado como falta neste encontro.</span>'}
          </div>
          <div class="group-attendance-box is-good">
            <strong>${icon('check')}Boa frequência (${goodTotal})</strong>
            ${goodTotal
              ? `<span class="tiny muted">${goodAttendance.map(person => `${esc(person.name)} (${person.rate}%)`).join(' • ')}${goodTotal > goodAttendance.length ? ` • +${goodTotal - goodAttendance.length}` : ''}</span>`
              : '<span class="tiny muted">Ainda não há histórico suficiente: são necessários pelo menos dois encontros marcados.</span>'}
          </div>
        </div>
        <span class="field-hint">A presença alimenta a busca ativa, o relatório de grupos e as regras do Caderno de Cuidado. Clicar de novo na marcação desfaz.</span>
        ` : `<div class="note">${icon('info')} Nenhum encontro registrado ainda. Use “Registrar encontro” para lançar as presenças de hoje ou de uma data anterior.</div>`}
      </div>` : `<div class="drawer-section">
        <h3>Acompanhamento individual</h3>
        <div class="note">${icon('info')} Cada pessoa desta lista tem a própria agenda e o próprio registro. A presença em encontro não se aplica; o cuidado aparece na ficha e no programa de origem.</div>
      </div>`}

      <div class="drawer-section">
        <h3>Conversa no WhatsApp</h3>
        <div class="group-whatsapp-note">${icon('whatsapp')}<span><strong>O Jaci não tem chat interno.</strong> Conversar com o grupo é enviar mensagens pelo WhatsApp. O Jaci cuida do envio, da cota, do consentimento e da janela de ${commsWindowLabel()}.</span></div>
        <div class="group-thread" style="margin-top:.55rem">
          ${group.messages.map(message => `<div class="group-bubble">
            <strong>${esc(message.author)}</strong>
            <p>${esc(message.text)}</p>
            <time>${esc(message.time)}</time>
          </div>`).join('')}
        </div>
        <button class="btn btn-primary btn-block" data-action="group-message" data-group="${group.id}" type="button" style="margin-top:.6rem">${icon('whatsapp')}Preparar mensagem no WhatsApp</button>
        <span class="field-hint">O texto e o histórico ficam registrados no grupo e no log de ações.</span>
      </div>
    </div>
    <div class="drawer-foot">
      <button class="btn btn-secondary" data-action="group-edit" data-group="${group.id}" type="button">${icon('edit')}Editar grupo</button>
      <button class="btn btn-primary" data-action="group-message" data-group="${group.id}" type="button">${icon('whatsapp')}Mensagem no WhatsApp</button>
      ${group.careMode === 'coletivo' ? `<button class="btn btn-secondary" data-action="group-new-meeting" data-group="${group.id}" type="button">${icon('calendar')}Novo encontro</button>` : ''}
      ${isSpecialGroupId(group.id)
        ? `<button class="btn btn-ghost" data-action="group-delete" data-group="${group.id}" type="button">${icon('archive')}Arquivar grupo</button>`
        : `<button class="btn btn-ghost is-danger" data-action="group-delete" data-group="${group.id}" type="button">${icon('trash')}Excluir grupo</button>`}
    </div>`);
}

const GROUP_ICON_OPTIONS = [
  ['heart-pulse', 'clay', 'Coração'],
  ['baby', 'amber', 'Bebê'],
  ['home', 'blue', 'Casa'],
  ['brain', 'purple', 'Saúde mental'],
  ['heart', 'green', 'Cuidado'],
  ['leaf', 'clay', 'Território'],
  ['users', 'green', 'Pessoas'],
  ['stethoscope', 'blue', 'Clínico'],
  ['graduation', 'amber', 'Educação'],
  ['droplet', 'blue', 'Crônico']
];

function groupIconOptions(selected) {
  return GROUP_ICON_OPTIONS.map(([value, tone, label]) => `<label class="group-icon-option" title="${esc(label)}">
    <input type="radio" name="icon" value="${value}" ${selected === value ? 'checked' : ''}>
    <span class="group-icon ${tone}">${icon(value)}</span>
    <span>${esc(label)}</span>
  </label>`).join('');
}

function groupMemberToggleHtml(selectedCount) {
  return `<button class="btn btn-ghost btn-sm group-member-toggle" data-action="group-members-toggle" type="button">${selectedCount > 0 ? 'Desmarcar todos' : 'Marcar todos'}</button>`;
}
/* Os grupos usam só a área da planilha do território do profissional que
   abriu o Jaci. Não há alternância para "unidade inteira" nem uso do nome
   de equipe do SISS como fallback. */
function groupMemberScope() {
  return currentTerritoryArea();
}
function groupMemberPatientArea(patient) {
  if (!patient) return '';
  const direct = String(patient.territoryArea || '').trim();
  if (direct) return direct;
  /* A área real vem do endereço na planilha do território. Sem isso, a
     pessoa fica sem área; o nome de equipe do SISS nunca entra aqui. */
  if (typeof patientTerritory === 'function') {
    const match = patientTerritory(patient);
    if (match && match.area) return match.area;
  }
  return '';
}
function groupMemberAreas() {
  const area = groupMemberScope();
  return area ? [area] : [];
}
function groupMemberScopeSteps() {
  const area = groupMemberScope();
  return area ? [area] : [];
}
function groupMemberScopeLabel() {
  return groupMemberScope() || 'Sem área na planilha';
}
function groupMemberScopeButtonHtml() {
  const current = groupMemberScope();
  return `<button class="btn btn-secondary btn-sm group-member-scope" data-action="group-member-scope" type="button" aria-pressed="${current ? 'true' : 'false'}" title="Os grupos usam só a área da planilha do território">${icon('filter')}${esc(groupMemberScopeLabel())}</button>`;
}
function groupMemberPriority() {
  const kind = state.groupMemberPriorityKind || '';
  if (!state.groupMemberPriority || typeof state.groupMemberPriority !== 'object') {
    state.groupMemberPriority = groupMemberPriorityDefaults(kind);
  }
  const saved = state.groupMemberPriority;
  return {
    gestante: saved.gestante === true,
    crianca: saved.crianca === true,
    domicilio: saved.domicilio === true
  };
}
function groupMemberPriorityKeys(kind) {
  if (kind === 'gestante' || kind === 'crianca' || kind === 'domicilio') return [kind];
  return ['gestante', 'crianca', 'domicilio'];
}
function groupMemberPriorityDefaults(kind) {
  if (kind !== 'gestante' && kind !== 'crianca' && kind !== 'domicilio') {
    return { gestante: true, crianca: true, domicilio: true };
  }
  return {
    gestante: kind === 'gestante',
    crianca: kind === 'crianca',
    domicilio: kind === 'domicilio'
  };
}
function groupMemberPriorityHtml() {
  const priority = groupMemberPriority();
  const kind = state.groupMemberPriorityKind || '';
  /* Só as listas de cuidado (Gestantes, Bebês e Domiciliados) têm filtro
     próprio. Em grupo comum o filtro de prioridade não aparece. */
  if (kind !== 'gestante' && kind !== 'crianca' && kind !== 'domicilio') return '';
  const keys = groupMemberPriorityKeys(kind);
  const labels = {
    gestante: ['Gestantes do SISS', 'Mostra as gestantes indicadas no cadastro do SISS.'],
    crianca: ['Menores de 2 anos', 'Mostra crianças com menos de 2 anos.'],
    domicilio: ['Domiciliados ou acamados', 'Mostra pessoas marcadas como domiciliadas ou acamadas.']
  };
  const item = key => `<label class="group-member-priority" title="${esc(labels[key][1])}">
    <input type="checkbox" data-group-member-filter="${key}" ${priority[key] ? 'checked' : ''}>
    <span class="check-box">${icon('check')}</span>
    <span>${esc(labels[key][0])}</span>
  </label>`;
  return `<div class="group-member-priorities" aria-label="Filtros de prioridade">${keys.map(item).join('')}</div>`;
}
function groupMemberNoteHtml() {
  const kind = state.groupMemberPriorityKind || '';
  if (kind === 'gestante') return 'A caixa marcada mostra só as gestantes do cadastro SISS. Desmarque para ver as demais mulheres da área. A lista não aceita pessoas do sexo masculino e segue só a área da planilha do território.';
  if (kind === 'crianca') return 'A caixa marcada mostra só crianças menores de 2 anos. Desmarque para ver as demais pessoas da área com menos de 2 anos. A lista não aceita quem tem 2 anos ou mais.';
  if (kind === 'domicilio') return 'A caixa marcada mostra só pessoas domiciliadas ou acamadas. Desmarque para ver o cadastro inteiro da área. Nome, endereço, telefone e os demais dados da pessoa continuam no SISS.';
  return '';
}
function groupMemberMatchesPriority(patient) {
  const kind = state.groupMemberPriorityKind || '';
  /* Fora das listas de cuidado não existe filtro de prioridade: o grupo
     comum mostra todos os cadastros. */
  if (kind !== 'gestante' && kind !== 'crianca' && kind !== 'domicilio') return true;
  const priority = groupMemberPriority();
  const active = ['gestante', 'crianca', 'domicilio'].filter(key => priority[key]);
  if (!active.length) return true;
  return active.some(key => {
    if (key === 'gestante') return patient.conditions.includes('gestante') && patientSexCode(patient) === 'F';
    if (key === 'crianca') { const age = patientAgeYears(patient.birth); return age !== null && age < 2; }
    return patient.conditions.includes('domiciliado') || patient.conditions.includes('acamado');
  });
}
function groupMemberMatchesFilters(patient, q, scopeArea) {
  if (!patient) return false;
  const scope = String(scopeArea || groupMemberScope() || '').trim();
  if (!scope) return false;
  if (groupMemberPatientArea(patient) !== scope) return false;
  /* Regras fortes das listas de cuidado: Gestantes sem homens (e sem sexo
     desconhecido), Bebês só com menos de 2 anos. */
  const kind = state.groupMemberPriorityKind || '';
  if (kind === 'gestante' && !groupCarePatientAllowed(patient, 'gestante', scope)) return false;
  if (kind === 'crianca' && !groupCarePatientAllowed(patient, 'crianca', scope)) return false;
  if (!groupMemberMatchesPriority(patient)) return false;
  if (q && !patientQuickMatch(patient, q)) return false;
  return true;
}
/* A seleção vive no estado da tela, não só nos 20 resultados desenhados.
   Assim "Marcar todos" alcança o filtro inteiro, e salvar leva junto quem
   está marcado mesmo sem aparecer na lista no momento. */
function groupMemberSelection() {
  if (!(state.groupMemberSelection instanceof Set)) state.groupMemberSelection = new Set();
  return state.groupMemberSelection;
}
function groupMemberSelectionIds() {
  return [...groupMemberSelection()];
}
function groupMemberInputsHtml() {
  return groupMemberSelectionIds()
    .map(id => `<input type="hidden" name="memberIds" value="${esc(id)}">`)
    .join('');
}
function groupMemberSelectedPeople() {
  return groupMemberSelectionIds()
    .map(id => patientById(id))
    .filter(Boolean)
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR'));
}
function groupMemberCountText(total) {
  return `${total} selecionado${total === 1 ? '' : 's'}`;
}
function groupMemberOptionsHtml(query) {
  const q = searchNormalize(query);
  const scopeArea = groupMemberScope();
  const selection = groupMemberSelection();
  const selected = groupMemberSelectedPeople();
  const selectedHits = q ? selected.filter(patient => patientQuickMatch(patient, q)) : [];
  const matches = [];
  const source = sortedPatients();
  for (let index = 0; index < source.length && matches.length < 20; index += 1) {
    const patient = source[index];
    if (selection.has(patient.id)) continue;
    if (!groupMemberMatchesFilters(patient, q, scopeArea)) continue;
    matches.push(patient);
  }
  const priority = groupMemberPriority();
  const activeKeys = ['gestante', 'crianca', 'domicilio'].filter(key => priority[key]);
  const areaScope = groupMemberScope();
  if (!areaScope) {
    return '<div class="list-empty">Seu nome não está na planilha do território. Os grupos ficam sem participantes até a planilha indicar sua equipe/área.</div>';
  }
  const scopeLabel = ` na área ${areaScope}`;
  const priorityLabels = { gestante: 'gestantes', crianca: 'menores de 2 anos', domicilio: 'domiciliados ou acamados' };
  const priorityHint = activeKeys.length
    ? ` • prioridade${activeKeys.length === 1 ? '' : 's'}: ${activeKeys.map(key => priorityLabels[key]).join(', ')}`
    : ' • sem filtro de prioridade: aparecem todos os cadastros';
  const selectedSection = (open, hitList) => {
    const people = hitList || selected;
    if (!people.length) return '';
    const title = hitList ? 'Já na lista — resultado da busca' : `Já na lista (${selected.length})`;
    return `<details class="group-member-selected" ${open ? 'open' : ''}>
      <summary>${esc(title)}<span>abrir para revisar</span></summary>
      ${people.map(patient => groupMemberRow(patient, true, Boolean(hitList))).join('')}
    </details>`;
  };
  const suggestions = matches.length
    ? `<div class="group-member-section">
        <div class="group-member-section-head">Sugestões<span>${matches.length === 20 ? 'primeiros 20 — refine a busca' : `${matches.length} encontrado${matches.length === 1 ? '' : 's'}`}</span></div>
        ${matches.map(patient => groupMemberRow(patient, false)).join('')}
      </div>`
    : '';
  let hint;
  if (q) {
    if (selectedHits.length || matches.length) {
      hint = matches.length
        ? `${matches.length} sugestão${matches.length === 1 ? '' : 'ões'}${scopeLabel} para “${esc(query)}”`
        : `Nenhuma sugestão nova${scopeLabel} para “${esc(query)}”`;
      if (selectedHits.length) hint += ` • ${selectedHits.length} já está${selectedHits.length === 1 ? '' : 'ão'} na lista, no topo`;
    } else if (selected.length) {
      hint = `Nenhum resultado novo para “${esc(query)}”${scopeLabel}. A lista marcada continua em “Já na lista”, logo abaixo.`;
    } else {
      return `<div class="list-empty">Nenhum cadastro encontrado para “${esc(query)}”${scopeLabel}. Confira o nome, o cadastro ou desmarque uma prioridade.</div>`;
    }
  } else {
    hint = state.largeBase
      ? `Mostrando ${matches.length} sugestões de ${PATIENTS.length.toLocaleString('pt-BR')} cadastros${scopeLabel}. Digite para buscar.`
      : `${matches.length} sugestão${matches.length === 1 ? '' : 'ões'}${scopeLabel}`;
  }
  let selectedBlock = '';
  if (q) selectedBlock = selectedSection(selectedHits.length > 0, selectedHits.length ? selectedHits : null);
  else selectedBlock = selectedSection(selected.length <= 12, null);
  const body = q && selectedHits.length
    ? `${selectedBlock}${suggestions}`
    : `${suggestions}${selectedBlock}`;
  if (!body) return `<div class="list-empty">Nenhum cadastro encontrado com esses filtros. Tente outro nome ou desmarque uma prioridade.</div>`;
  return body + `<div class="group-member-hint">${hint}${priorityHint}<br>“Marcar todos” vale para o filtro inteiro — área, busca e prioridade —, não só para as sugestões visíveis.</div>`;
}
function archivedSpecialGroups() {
  return (state.deletedGroups || [])
    .filter(id => typeof isSpecialGroupId === 'function' && isSpecialGroupId(id))
    .filter(id => !GROUPS.some(group => group.id === id))
    .map(id => (typeof groupSeedById === 'function' ? groupSeedById(id) : null))
    .filter(Boolean);
}
function groupMemberRow(patient, checked, highlight) {
  const area = groupMemberPatientArea(patient);
  const meta = [patient.cadastro, getAge(patient.birth), area].filter(Boolean).join(' • ');
  return `<label class="group-member-option ${checked ? 'is-selected' : ''}${highlight ? ' is-hit' : ''}">
    <input type="checkbox" data-group-member-option value="${esc(patient.id)}" ${checked ? 'checked' : ''}>
    <span class="check-box">${icon('check')}</span>
    <span class="group-member-copy"><strong>${esc(patient.name)}</strong><span>${esc(meta)}</span></span>
    ${highlight ? '<span class="tag tag-green group-member-hit">já na lista</span>' : ''}
  </label>`;
}
function groupMemberMatching(query) {
  const q = searchNormalize(query);
  const scopeArea = groupMemberScope();
  return PATIENTS.filter(patient => groupMemberMatchesFilters(patient, q, scopeArea));
}
function groupMemberFilterActive(container) {
  const search = container.querySelector('[data-group-member-search]');
  if (search && String(search.value || '').trim()) return true;
  if (groupMemberScope()) return true;
  const priority = groupMemberPriority();
  return ['gestante', 'crianca', 'domicilio'].some(key => priority[key]);
}
function groupMemberToggleLabel(container) {
  const toggle = container.querySelector('[data-action="group-members-toggle"]');
  if (!toggle) return;
  const selection = groupMemberSelection();
  /* Sem filtro, o botão limpa a lista inteira. Com filtro, ele marca ou
     desmarca só o que o filtro alcança — inclusive quem não está na tela. */
  if (!groupMemberFilterActive(container)) {
    toggle.textContent = selection.size > 0 ? 'Desmarcar todos' : 'Marcar todos';
    return;
  }
  const search = container.querySelector('[data-group-member-search]');
  const matching = groupMemberMatching(search ? search.value : '');
  const allMarked = matching.length > 0 && matching.every(patient => selection.has(patient.id));
  toggle.textContent = allMarked ? 'Desmarcar filtro' : 'Marcar todos';
}
function groupMembersToggle(button) {
  const picker = button.closest('#group-member-picker') || document.getElementById('group-member-picker');
  if (!picker) return;
  const search = picker.querySelector('[data-group-member-search]');
  const query = search ? search.value : '';
  const selection = groupMemberSelection();
  if (!groupMemberFilterActive(picker)) {
    if (!selection.size) {
      toast('Escolha uma busca ou uma prioridade para marcar em lote.', 'error');
      return;
    }
    const removed = selection.size;
    selection.clear();
    refreshGroupMemberPicker(picker, query);
    toast(`${removed} cadastro${removed === 1 ? '' : 's'} foram desmarcados.`);
    return;
  }
  const matching = groupMemberMatching(query);
  const allMarked = matching.length > 0 && matching.every(patient => selection.has(patient.id));
  /* "Desmarcar filtro" desfaz só o filtro atual: quem está fora da área ou
     da busca continua marcado. */
  if (allMarked) {
    matching.forEach(patient => selection.delete(patient.id));
    refreshGroupMemberPicker(picker, query);
    toast(`${matching.length} cadastro${matching.length === 1 ? '' : 's'} do filtro foram desmarcados.`);
    return;
  }
  if (!matching.length) {
    toast('Nenhum cadastro combina com o filtro atual. Ajuste a busca, a área ou a prioridade.', 'error');
    return;
  }
  const before = selection.size;
  matching.forEach(patient => selection.add(patient.id));
  refreshGroupMemberPicker(picker, query);
  const added = selection.size - before;
  toast(added
    ? `${matching.length} cadastro${matching.length === 1 ? '' : 's'} do filtro foram marcados.`
    : 'Todos os cadastros deste filtro já estavam marcados.');
}
function groupMemberResultIds(container) {
  return groupMemberSelectionIds();
}
function groupMemberSyncInputs(container) {
  const box = container.querySelector('[data-group-member-inputs]');
  if (box) box.innerHTML = groupMemberInputsHtml();
}
function refreshGroupMemberPicker(container, query) {
  const results = container.querySelector('[data-group-member-results]');
  const count = container.querySelector('[data-group-member-count]') || document.querySelector('[data-group-member-count]');
  if (!results) return;
  const search = container.querySelector('[data-group-member-search]');
  const text = query !== undefined ? query : (search ? search.value : '');
  results.innerHTML = groupMemberOptionsHtml(text);
  groupMemberSyncInputs(container);
  if (count) count.textContent = groupMemberCountText(groupMemberSelection().size);
  groupMemberToggleLabel(container);
}
function groupMembersCycleScope(button) {
  const picker = button.closest('#group-member-picker') || document.getElementById('group-member-picker');
  if (!picker) return;
  if (!groupMemberScope()) {
    toast('Seu nome não está na planilha do território; os grupos ficam sem participantes.', 'error');
    return;
  }
  const search = picker.querySelector('[data-group-member-search]');
  refreshGroupMemberPicker(picker, search ? search.value : '');
}
function groupMembersSetPriority(input) {
  const key = input.getAttribute('data-group-member-filter');
  if (!key) return;
  const priority = groupMemberPriority();
  if (key === 'gestante' || key === 'crianca' || key === 'domicilio') {
    priority[key] = input.checked;
    state.groupMemberPriority = priority;
  }
  const picker = input.closest('#group-member-picker') || document.getElementById('group-member-picker');
  if (!picker) return;
  const search = picker.querySelector('[data-group-member-search]');
  refreshGroupMemberPicker(picker, search ? search.value : '');
}

function openGroupForm(groupId = null) {
  const group = groupId ? groupById(groupId) : null;
  const isEdit = Boolean(group);
  const type = group ? group.type : 'Lista de acompanhamento individual';
  const careMode = group ? group.careMode : 'lista';
  const frequency = group && group.frequencyKey ? group.frequencyKey : 'mensal';
  const scheduleMode = group && group.scheduleMode === 'datas' ? 'datas' : 'fixa';
  const selectedIds = group ? group.memberIds.slice() : [];
  const selectedNames = group ? group.memberNames.filter(name => !selectedIds.some(id => patientById(id) && patientById(id).name === name)) : [];
  const weekdays = group && group.weekdays && group.weekdays.length ? group.weekdays : [3];
  const place = group && group.place && group.place !== 'Atendimento individual' ? group.place : 'Sala de grupo 1';
  const archivedSpecial = archivedSpecialGroups();
  const memberKind = group ? groupCareKind(group) : '';
  const areaScope = currentTerritoryArea();
  const allowedIds = selectedIds.filter(id => {
    const patient = patientById(id);
    if (!patient) return false;
    return memberKind ? groupCarePatientAllowed(patient, memberKind, areaScope) : patientInGroupArea(patient, areaScope);
  });
  state.groupMemberPriorityKind = memberKind;
  state.groupMemberPriority = groupMemberPriorityDefaults(memberKind);
  state.groupMemberScope = areaScope;
  state.groupMemberSelection = new Set(allowedIds);

  /* Nas listas de cuidado, "Editar lista" só inclui ou retira pessoas.
     Nome, cadastro, endereço e os demais dados continuam vindo do SISS. */
  if (group && typeof groupCareKind === 'function' && groupCareKind(group)) {
    showModal({
      title: `Editar lista — ${group.name}`,
      subtitle: 'Inclua ou retire pessoas. Os dados de cada uma continuam no cadastro do SISS.',
      size: 'modal-lg',
      body: `<form class="form-stack" data-form="group-save" data-group="${group.id}" id="group-form">
        <input type="hidden" name="name" value="${esc(group.name)}">
        <input type="hidden" name="type" value="${esc(group.type)}">
        <input type="hidden" name="icon" value="${esc(group.icon)}">
        <input type="hidden" name="capacity" value="${Number(group.capacity) || 20}">
        <input type="hidden" name="description" value="${esc(group.description)}">
        <div class="form-section">
          <div class="form-section-head"><h3>Quem participa</h3><span data-group-member-count>${allowedIds.length} selecionado${allowedIds.length === 1 ? '' : 's'}</span></div>
          <div class="group-member-picker" id="group-member-picker">
            <div class="group-member-search">
              ${groupMemberScopeButtonHtml()}
              ${icon('search')}
              <input class="input" type="search" data-group-member-search placeholder="Buscar por nome, cadastro, CPF ou CNS..." aria-label="Buscar participante">
              ${groupMemberToggleHtml(allowedIds.length)}
            </div>
            ${groupMemberPriorityHtml()}
            <div data-group-member-inputs hidden>${groupMemberInputsHtml()}</div>
            <div class="group-member-options" data-group-member-results>${groupMemberOptionsHtml('')}</div>
          </div>
          <span class="field-hint">A busca filtra no computador e mostra os primeiros resultados. Nada é inventado: só entram cadastros que existem no SISS.</span>
        </div>
        <div class="note">${icon('info')} ${groupMemberNoteHtml()}</div>
      </form>`,
      foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
        <button class="btn btn-primary" type="submit" form="group-form">${icon('save')}Salvar lista</button>`
    });
    const picker = document.getElementById('group-member-picker');
    if (picker) refreshGroupMemberPicker(picker, '');
    return;
  }

  showModal({
    title: isEdit ? `Editar ${group.name}` : 'Novo grupo',
    subtitle: 'Lista de acompanhamento individual ou encontros coletivos • regras, participantes e comunicação no mesmo lugar.',
    size: 'modal-lg',
    body: `<form class="form-stack" data-form="group-save" data-group="${isEdit ? group.id : ''}" id="group-form">
      <div class="form-grid">
        ${fieldBox('Nome do grupo', 'name', group ? group.name : '', 'text', 'span-2')}
        ${selectBox('Formato', 'type', [['Lista de acompanhamento individual', 'Lista de acompanhamento individual'], ['Encontros coletivos', 'Encontros coletivos'], ['Encontro aberto', 'Encontro aberto']], type)}
        ${selectBox('Frequência', 'frequency', [['semanal', 'Toda semana'], ['quinzenal', 'A cada 15 dias (quinzenal)'], ['mensal', 'Todo mês'], ['datas', 'Datas escolhidas']], frequency)}
        <div class="field span-2">
          <span>Ícone do grupo</span>
          <div class="group-icon-picker">${groupIconOptions(group ? group.icon : 'users')}</div>
          <span class="field-hint">O ícone aparece no cartão do grupo e na lista de grupos.</span>
        </div>
      </div>

      <div class="form-section" data-group-schedule ${careMode === 'lista' ? 'hidden' : ''}>
        <div class="form-section-head"><h3>Quando o grupo se encontra</h3><span>Frequência e ocorrência precisam combinar</span></div>
        <div class="group-schedule-block" data-schedule="fixa">
          <div class="field">
            <span>Dias da semana</span>
            <div class="weekday-checks">
              ${WEEKDAYS_FULL.map((label, value) => checkItem('weekdays', value, label, weekdays.includes(value))).join('')}
            </div>
            <span class="field-hint">Marque os dias em que o encontro acontece. “Toda terça-feira” é semanal, não mensal.</span>
          </div>
          <label class="field" data-anchor-field ${frequency === 'quinzenal' ? '' : 'hidden'}>
            <span>Primeiro encontro do ciclo</span>
            <input class="input input-block" type="date" name="anchorDate" value="${group && group.anchorDate ? group.anchorDate : TODAY}">
            <span class="field-hint">A quinzena é contada a partir desta data.</span>
          </label>
        </div>
        <div class="group-schedule-block" data-schedule="mensal">
          <div class="form-grid">
            ${selectBox('Regra do mês', 'monthMode', [['nth', 'Uma semana específica do mês'], ['dia', 'Um dia fixo do mês']], group && group.monthMode ? group.monthMode : 'nth')}
            <div class="field" data-month-nth>
              <span>Semana e dia</span>
              <div class="input-row">
                <select class="select input-block" name="monthNth">${GROUP_NTH.map((label, value) => `<option value="${value}" ${group && Number(group.monthNth) === value ? 'selected' : ''}>${label}</option>`).join('')}</select>
                <select class="select input-block" name="monthWeekday">${WEEKDAYS_FULL.map((label, value) => `<option value="${value}" ${group && Number(group.monthWeekday) === value ? 'selected' : ''}>${label}</option>`).join('')}</select>
              </div>
            </div>
            <label class="field" data-month-day ${group && group.monthMode === 'dia' ? '' : 'hidden'}>
              <span>Dia do mês</span>
              <input class="input input-block" type="number" name="monthDay" min="1" max="28" value="${group && group.monthDay ? group.monthDay : 1}">
              <span class="field-hint">Até o dia 28, para existir em todos os meses.</span>
            </label>
          </div>
        </div>
        <div class="group-schedule-block" data-schedule="datas">
          <label class="field">
            <span>Datas escolhidas</span>
            <input class="input input-block" type="text" name="dates" value="${group && group.dates ? group.dates.map(fmtDate).join(', ') : ''}" placeholder="Ex.: 25/11/2026, 09/12/2026, 23/12/2026">
            <span class="field-hint">Use quando o grupo não segue um dia fixo. Datas sem ano usam ${TODAY.slice(0, 4)}.</span>
          </label>
        </div>
        <div class="form-grid">
          ${fieldBox('Horário', 'time', group && group.nextTime ? group.nextTime : '14:00', 'time')}
          <label class="field">
            <span>Local</span>
            <select class="select input-block" name="place" id="group-place-select">
              ${state.places.map(item => `<option value="${esc(item)}" ${item === place ? 'selected' : ''}>${esc(item)}</option>`).join('')}
            </select>
            <span class="field-hint">Não achou o local? Cadastre abaixo; ele fica salvo para os próximos encontros.</span>
          </label>
          ${fieldBox('Capacidade', 'capacity', group ? String(group.capacity) : '20', 'number')}
        </div>
        <div class="place-add-row">
          <input class="input" type="text" name="newPlace" placeholder="Novo local (ex.: Escola Municipal)" aria-label="Novo local">
          <button class="btn btn-secondary btn-sm" data-action="group-place-add" type="button">${icon('plus')}Cadastrar local</button>
        </div>
      </div>

      <div class="form-section">
        <div class="form-section-head"><h3>Quem participa</h3><span data-group-member-count>${allowedIds.length} selecionado${allowedIds.length === 1 ? '' : 's'}</span></div>
        <div class="group-member-picker" id="group-member-picker">
          <div class="group-member-search">
            ${groupMemberScopeButtonHtml()}
            ${icon('search')}
            <input class="input" type="search" data-group-member-search placeholder="Buscar por nome, cadastro, CPF ou CNS..." aria-label="Buscar participante">
            ${groupMemberToggleHtml(allowedIds.length)}
          </div>
          ${groupMemberPriorityHtml()}
          <div data-group-member-inputs hidden>${groupMemberInputsHtml()}</div>
          ${selectedNames.length ? `<div class="note tiny">${icon('info')} ${selectedNames.length} participante${selectedNames.length === 1 ? '' : 's'} do grupo não tem ficha vinculada: ${esc(selectedNames.join(', '))}. A ficha continua no cadastro de cada pessoa.</div>` : ''}
          <div class="group-member-options" data-group-member-results>${groupMemberOptionsHtml('')}</div>
        </div>
        <span class="field-hint">A lista aceita milhares de cadastros: a busca filtra no computador e só mostra os primeiros resultados.</span>
      </div>

      <label class="field">
        <span>Descrição</span>
        <textarea class="input input-block" name="description" placeholder="Qual é o objetivo do grupo e quem pode participar?">${group ? esc(group.description) : ''}</textarea>
      </label>
      <div class="note" data-group-mode-note>${icon('info')} ${careMode === 'lista' ? 'Este formato é uma lista de acompanhamento individual: não cria encontro coletivo nem presença.' : 'O encontro entra na agenda única e respeita a capacidade do local.'}</div>
    </form>`,
    foot: `${!isEdit && archivedSpecial.length ? `<span class="group-restore-foot">${archivedSpecial.map(seed => `<button class="btn btn-ghost btn-sm" data-action="group-restore" data-group="${seed.id}" type="button" title="Reativar ${esc(seed.name)}">${icon('archive')}${esc(seed.name)}</button>`).join('')}</span>` : ''}
      <button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" type="submit" form="group-form">${icon(isEdit ? 'save' : 'plus')}${isEdit ? 'Salvar grupo' : 'Criar grupo'}</button>`
  });
  updateGroupScheduleForm();
}
function updateGroupScheduleForm() {
  const form = document.getElementById('group-form');
  if (!form) return;
  const type = form.querySelector('[name="type"]');
  const frequency = form.querySelector('[name="frequency"]');
  const schedule = form.querySelector('[data-group-schedule]');
  if (!type || !frequency || !schedule) return;
  const isList = /individual|lista/i.test(type.value);
  schedule.hidden = isList;
  const modeNote = form.querySelector('[data-group-mode-note]');
  if (modeNote) {
    modeNote.innerHTML = isList
      ? `${icon('info')} Este formato é uma lista de acompanhamento individual: não cria encontro coletivo nem presença.`
      : `${icon('info')} O encontro entra na agenda única e respeita a capacidade do local. As presenças são lançadas por encontro, inclusive os anteriores.`;
  }
  const value = frequency.value;
  form.querySelectorAll('[data-schedule]').forEach(block => {
    block.hidden = isList || (block.dataset.schedule === 'fixa' && value === 'mensal') || (block.dataset.schedule === 'mensal' && value !== 'mensal') || (block.dataset.schedule === 'datas' && value !== 'datas');
  });
  const anchor = form.querySelector('[data-anchor-field]');
  if (anchor) anchor.hidden = value !== 'quinzenal';
  const monthMode = form.querySelector('[name="monthMode"]');
  const nth = form.querySelector('[data-month-nth]');
  const day = form.querySelector('[data-month-day]');
  if (monthMode && value === 'mensal') {
    if (nth) nth.hidden = monthMode.value !== 'nth';
    if (day) day.hidden = monthMode.value !== 'dia';
  }
}

/* Encontro avulso: serve para lançar presenças de hoje ou recuperar um
   encontro que já aconteceu, sem mexer na agenda. */
function openGroupMeetingForm(groupId) {
  const group = groupById(groupId);
  if (!group) return;
  showModal({
    title: `Registrar encontro — ${group.name}`,
    subtitle: 'Escolha a data do encontro. Se já existir, a lista de presenças é aberta do jeito que está.',
    size: 'modal-sm',
    body: `<form class="form-stack" data-form="group-meeting-save" data-group="${group.id}" id="group-meeting-form">
      <label class="field">
        <span>Data do encontro</span>
        <input class="input input-block" type="date" name="date" value="${addDays(TODAY, -1)}" max="${TODAY}" required>
        <span class="field-hint">Pode ser uma data anterior. Encontros futuros ficam na Agenda.</span>
      </label>
      <div class="note">${icon('info')} O encontro não altera o próximo encontro da agenda. Ele só abre a lista de presenças desta data.</div>
    </form>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" type="submit" form="group-meeting-form">${icon('calendar')}Abrir presenças</button>`
  });
}

/* ---------- Campanhas e avisos ---------- */

function campaignAudienceOptions(selected = '') {
  return [
    ['Consultas de amanhã', 'Pessoas com consulta amanhã'],
    ['Exames pendentes', 'Pessoas com exames pendentes'],
    ['Faltas de hoje', 'Pessoas que faltaram hoje'],
    ['Participantes do grupo', 'Participantes de um grupo'],
    ['Crianças de 0 a 5 anos', 'Crianças de 0 a 5 anos'],
    ['Todas as pessoas', 'Todas as pessoas da equipe'],
    ['Personalizado', 'Lista personalizada']
  ].map(([value, label]) => [value, label]);
}
function openCampaign(options = {}) {
  const group = options.groupId ? groupById(options.groupId) : null;
  const template = options.templateId ? TEMPLATES.find(item => item.id === options.templateId) : TEMPLATES[0];
  const text = options.text || (template ? template.text : '');
  const audience = group ? `Participantes do grupo ${group.name}` : 'Consultas de amanhã';
  const title = options.title || (group ? `Aviso — ${group.name}` : '');
  showModal({
    title: options.campaignId ? 'Editar aviso' : 'Novo aviso',
    subtitle: 'Campanha, lembrete ou mensagem de grupo pelo WhatsApp • envio e cota pelo Jaci.',
    size: 'modal-lg',
    body: `<form class="form-stack" data-form="campaign-save" data-campaign="${options.campaignId || ''}" id="campaign-form">
      <div class="form-grid">
        ${fieldBox('Título do aviso', 'title', title, 'text', 'span-2')}
        ${selectBox('Público', 'audience', campaignAudienceOptions(), audience)}
        ${selectBox('Modelo', 'template', [['', 'Mensagem livre'], ...TEMPLATES.map(item => [item.id, item.title])], template ? template.id : '')}
        ${selectBox('Quando enviar', 'when', [['agora', 'Enviar agora'], ['agendar', 'Agendar para depois']], 'agora')}
        ${fieldBox('Data do envio', 'date', addDays(TODAY, 1), 'date')}
        ${fieldBox('Horário do envio', 'time', '09:00', 'time')}
      </div>
      <label class="field">
        <span>Mensagem</span>
        <textarea class="input input-block" name="message" required data-campaign-message>${esc(text)}</textarea>
        <span class="field-hint">Variáveis como {nome}, {data} e {hora} são preenchidas na hora do envio. Dados clínicos não entram no texto.</span>
      </label>
      <div class="form-section">
        <div class="form-section-head"><h3>Regras do envio</h3><span>Proteção da pessoa</span></div>
        <div class="check-grid">
          ${checkItem('options', 'consent', 'Enviar apenas para quem tem consentimento', true)}
          ${checkItem('options', 'window', `Respeitar a janela de envio (${commsWindowLabel()})`, true)}
          ${checkItem('options', 'copy', 'Registrar uma cópia na ficha de cada pessoa', true)}
          ${checkItem('options', 'confirm', 'Pedir confirmação de leitura', false)}
        </div>
      </div>
      <div class="note">${icon('whatsapp')} ${group ? `O aviso será enviado aos ${group.participants} participantes de ${esc(group.name)}.` : 'O público será calculado pela agenda e pelos cadastros no momento do envio.'} Cota de hoje: 180 de 300.</div>
    </form>`,
    foot: `<button class="btn btn-secondary" data-action="campaign-draft" type="button">${icon('save')}Salvar rascunho</button>
      <span class="spacer"></span>
      <button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" type="submit" form="campaign-form">${icon('send')}Agendar aviso</button>`
  });
}
function openCampaignDetail(campaignId) {
  const campaign = CAMPAIGNS.find(item => item.id === campaignId);
  if (!campaign) return;
  const meta = CAMPAIGN_STATUS[campaign.status] || CAMPAIGN_STATUS.rascunho;
  showModal({
    title: campaign.title,
    subtitle: `${campaign.channel} • ${campaign.detail}`,
    body: `<div class="report-summary">
      <div class="summary-tile"><strong>${campaign.recipients}</strong><span>destinatários</span></div>
      <div class="summary-tile green"><strong>${campaign.sent}</strong><span>enviados</span></div>
      <div class="summary-tile blue"><strong>${campaign.responses}</strong><span>respostas</span></div>
      <div class="summary-tile amber"><strong>${campaign.progress}%</strong><span>concluído</span></div>
    </div>
    ${progressBar(campaign.progress, campaign.progress >= 100 ? '' : 'amber')}
    <div class="modal-section" style="margin-top:1rem">
      <h3>Detalhes</h3>
      <div class="modal-list">
        <div class="modal-list-item">${icon('users')}<span>${esc(campaign.audience)}</span></div>
        <div class="modal-list-item">${icon('file-text')}<span>Modelo: ${esc(campaign.template)}</span></div>
        <div class="modal-list-item">${icon('clock')}<span>${esc(campaign.detail)}</span></div>
        <div class="modal-list-item">${icon('message')}<span>${campaign.responses} respostas registradas nas fichas</span></div>
      </div>
    </div>
    <div class="note">${icon('shield')} Só recebeu quem tinha consentimento. Cada resposta ficou vinculada ao cadastro e ao registro de ações.</div>`,
    foot: `<button class="btn btn-secondary" data-action="campaign-duplicate" data-campaign="${campaign.id}" type="button">${icon('copy')}Duplicar</button>
      ${campaign.status === 'rascunho' || campaign.status === 'agendado' ? `<button class="btn btn-primary" data-action="campaign-send-now" data-campaign="${campaign.id}" type="button">${icon('send')}Enviar agora</button>` : `<button class="btn btn-primary" data-action="close-modal" type="button">Fechar</button>`}`
  });
}
function openTemplateForm(templateId = null) {
  const template = templateId ? TEMPLATES.find(item => item.id === templateId) : null;
  const isEdit = Boolean(template);
  const t = template || { title: '', tag: 'Geral', text: '' };
  showModal({
    title: isEdit ? 'Editar modelo' : 'Novo modelo de mensagem',
    subtitle: 'Textos curtos, claros e sem dados clínicos.',
    body: `<form class="form-stack" data-form="template-save" data-template="${isEdit ? t.id : ''}" id="template-form">
      <div class="form-grid">
        ${fieldBox('Nome do modelo', 'title', t.title)}
        ${selectBox('Categoria', 'tag', [['Consulta', 'Consulta'], ['Exame', 'Exame'], ['Busca ativa', 'Busca ativa'], ['Agenda', 'Agenda'], ['Pré-natal', 'Pré-natal'], ['Grupo', 'Grupo'], ['Geral', 'Geral']], t.tag)}
      </div>
      <label class="field">
        <span>Texto</span>
        <textarea class="input input-block" name="text" required placeholder="Olá, {nome}! ...">${esc(t.text)}</textarea>
        <span class="field-hint">Variáveis permitidas: {nome}, {data}, {hora}, {local}, {profissional}, {grupo}. O restante é digitado pela equipe.</span>
      </label>
      <div class="note">${icon('shield')} O modelo nunca inclui diagnóstico, medicação ou resultado de exame. A comunicação é sobre o cuidado, não sobre o prontuário.</div>
    </form>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" type="submit" form="template-form">${icon('save')}${isEdit ? 'Salvar modelo' : 'Criar modelo'}</button>`
  });
}

/* ---------- Ficha exclusiva de Gestantes e Bebês ---------- */

function openCarePerson(patientId, groupId) {
  const patient = patientId && typeof patientById === 'function' ? patientById(patientId) : null;
  if (!patient) {
    toast('Esta pessoa não tem cadastro vinculado. Abra o cadastro pelo SISS.', 'error');
    return;
  }
  const group = groupId ? groupById(groupId) : null;
  const kind = group ? groupCareKind(group) : ((patient.conditions || []).includes('gestante') ? 'gestante' : 'crianca');
  const record = careRecord(patient.id);
  const person = group && Array.isArray(group.carePeople)
    ? group.carePeople.find(item => item.patientId === patient.id)
    : null;
  const expectation = group && person ? careExpectation(group, person) : null;
  const gestation = careGestationState(person || { patientId: patient.id });
  const firstSiss = person ? ((careFirstAttended(person) || {}).date || '') : '';
  const gestAnchor = person && kind === 'gestante' ? careGestationAnchor(person) : '';
  const firstAfterDum = person && kind === 'gestante' ? careFirstConsultAfterDum(person) : null;
  const chips = ['PNAR', 'Infecção urinária recorrente', 'Sífilis', 'Medir glicemia'];
  const lastEntry = person ? careLastAttended(person) : null;
  const booked = person ? careNextBooked(person) : null;
  const recentes = person ? careRecentAttendances(person, group, 5) : [];
  const decision = expectation && expectation.decisionPending
    ? careDecisionHtml(Object.assign({ person }, expectation), group)
    : '';
  const calc = kind === 'gestante'
    ? `<div class="care-person-calc">
        <span><small>Idade gestacional</small><strong data-care-calc="weeks">${gestation.weeks !== null
          ? `${gestation.weeks} semanas`
          : (gestation.dpp ? `DPP ${fmtDate(gestation.dpp)}` : (gestation.dum ? `DUM ${fmtDate(gestation.dum)}` : 'Informe a DUM ou a DPP'))}</strong></span>
        <span><small>DPP calculada</small><strong data-care-calc="dpp">${gestation.dpp ? fmtDate(gestation.dpp) : '—'}</strong></span>
        <span><small>Próximo marco</small><strong data-care-calc="expected">${expectation && expectation.expected ? fmtDate(expectation.expected) : 'A definir'}${expectation && expectation.mesversarioRule === 'mesversario' ? '<span class="care-sub">mesversário do 1º atendimento</span>' : ''}</strong></span>
        <span><small>Profissional indicado</small><strong data-care-calc="professional">${expectation && expectation.professional ? `${expectation.professionalLabel} • ${expectation.professional}` : 'A definir'}</strong></span>
      </div>`
    : `<div class="care-person-calc">
        <span><small>Idade</small><strong>${careAgeLabel(person || { patientId: patient.id, detail: '' }, 'crianca')}</strong></span>
        <span><small>Última consulta</small><strong data-care-calc="last">${lastEntry ? fmtDate(lastEntry.date) : 'Sem registro'}</strong></span>
        <span><small>Próximo marco</small><strong data-care-calc="expected">${expectation && expectation.expected ? fmtDate(expectation.expected) : 'A definir'}${expectation && expectation.mesversarioRule === 'mesversario' ? '<span class="care-sub">mesversário do 1º atendimento</span>' : ''}</strong></span>
        <span><small>Profissional indicado</small><strong data-care-calc="professional">${expectation && expectation.professional ? `${expectation.professionalLabel} • ${expectation.professional}` : 'A definir'}</strong></span>
      </div>`;
  const fields = kind === 'gestante'
    ? `<div class="form-grid">
        ${fieldBox('DUM — última menstruação', 'dum', record.dum || gestation.dum || '', 'date')}
        ${fieldBox('DPP — data provável do parto', 'dpp', record.dpp || gestation.dpp || '', 'date')}
        ${fieldBox('Data do parto', 'birthDate', record.birthDate || '', 'date')}
        ${fieldBox('1ª consulta após a DUM', 'firstAttendanceDate', gestAnchor || record.firstAttendanceDate || '', 'date')}
      </div>`
    : `<div class="form-grid">
        ${fieldBox('Data de nascimento', 'birthDate', record.birthDate || patient.birth || '', 'date')}
        ${fieldBox('Nome da mãe ou responsável', 'motherName', record.motherName || careMotherName(patient))}
        ${fieldBox('1ª consulta do acompanhamento', 'firstAttendanceDate', record.firstAttendanceDate || '', 'date')}
      </div>`;
  showModal({
    title: `Ficha de cuidado — ${patient.name}`,
    subtitle: 'Informações que o SISS não traz e que mudam a expectativa do próximo atendimento.',
    size: 'modal-lg',
    body: `<form class="form-stack care-person-form" data-form="care-person" data-patient="${patient.id}" data-group="${group ? group.id : ''}" id="care-person-form">
      <div class="care-person-summary">
        ${avatar(patient.name, 'avatar-lg')}
        <div>
          <strong>${esc(patient.name)}</strong>
          <span>${esc(patientCadastroLabel(patient))}${patient.team ? ` • ${esc(patient.team)}` : ''}</span>
          <div class="chip-row">
            ${tag(kind === 'gestante' ? 'Gestante' : 'Bebê', kind === 'gestante' ? 'clay' : 'amber')}
            ${booked ? tag(`Agendada ${fmtDateShort(booked.date)}`, 'blue') : ''}
            ${record.paused ? tag('Sem novos agendamentos', 'gray') : ''}
          </div>
        </div>
      </div>
      ${fields}
      ${kind === 'gestante'
        ? `<p class="field-hint">Na gestação, a data teórica do pré-natal é a primeira consulta realizada depois da DUM${firstAfterDum ? ` (${fmtDateShort(firstAfterDum.date)})` : ''}. Ela aparece marcada no campo acima e define o dia do marco mensal; uma consulta dentro da tolerância de dias antes ou depois do marco conta como cumprida.</p>`
        : `<p class="field-hint">A 1ª consulta define o dia do mesversário: o mesversário é o mesmo dia do mês repetido a cada mês (se a 1ª foi dia 10, todo dia 10 é o marco). Em branco, o Jaci usa a consulta mais antiga do SISS${firstSiss ? ` (${fmtDateShort(firstSiss)})` : ''}. Uma consulta dentro da tolerância de dias antes ou depois do marco conta como cumprida.</p>`}
      ${calc}
      ${decision}
      ${record.mesversarioAnchor ? `<div class="care-anchor-note">${icon('calendar')}<span>O mesversário foi alterado para ${fmtDate(record.mesversarioAnchor)}. <button class="btn btn-ghost btn-sm" data-action="care-anchor-reset" data-patient="${patient.id}" data-group="${group ? group.id : ''}" type="button">Voltar à 1ª consulta</button></span></div>` : ''}
      ${recentes.length ? `<div class="care-recent">
        <div class="care-recent-head">
          <strong>Últimos atendimentos</strong>
          <span>Desmarque o atendimento que não faz parte deste acompanhamento. Ele deixa de contar no cálculo da expectativa.</span>
        </div>
        <div class="care-recent-list">
          ${recentes.map(entry => {
            const marked = careConsultMarked(person, entry);
            return `<label class="care-recent-item ${marked ? '' : 'is-out'}">
              <input type="checkbox" data-care-consult data-inline="1" data-patient="${esc(patient.id)}" data-entry="${esc(entry.id)}" ${marked ? 'checked' : ''}>
              <span class="care-recent-date">${fmtDateShort(entry.date)}</span>
              <span class="care-recent-prof">${esc(entry.professional || '—')}</span>
              <span class="care-recent-state">${marked ? 'No cálculo' : 'Fora do cálculo'}</span>
            </label>`;
          }).join('')}
        </div>
      </div>` : ''}
      <label class="field">
        <span>Observação permanente</span>
        <textarea class="input input-block" name="note" rows="3" placeholder="Ex.: PNAR — pré-natal de alto risco; infecção urinária recorrente; medir glicemia.">${esc(record.note || '')}</textarea>
        <span class="field-hint">Fica no cadastro, aparece na Agenda confirmada e sai na versão impressa. Use para o que a médica e a enfermeira precisam lembrar sempre.</span>
      </label>
      <div class="care-note-chips">
        <span>Inserir rápido:</span>
        ${chips.map(chip => `<button class="chip" data-action="care-note-chip" data-chip="${esc(chip)}" type="button">+ ${esc(chip)}</button>`).join('')}
      </div>
      <label class="care-pause-toggle">
        <input type="checkbox" name="paused" ${record.paused ? 'checked' : ''}>
        <span><strong>Sem novos agendamentos até segunda ordem</strong><small>Bloqueia as expectativas, mas mantém o histórico, a observação e a ficha. Use quando a pessoa passa a ser atendida em outro serviço ou escolhe parar por um tempo.</small></span>
      </label>
      <label class="field">
        <span>Motivo do bloqueio (opcional)</span>
        <input class="input input-block" type="text" name="pausedReason" value="${esc(record.pausedReason || '')}" placeholder="Ex.: transferida para o alto risco; continuará em acompanhamento na unidade.">
      </label>
      ${kind === 'gestante' ? '<div class="note">' + icon('info') + ' A DPP é calculada pela DUM (280 dias) quando você informa uma das duas. Até 32 semanas, a consulta segue o mesversário da primeira consulta após a DUM; de 32 a 35 semanas, a cada 15 dias; de 36 semanas ao parto, semanal. Com a data do parto, o pré-natal é encerrado e o histórico continua guardado.</div>' : '<div class="note">' + icon('info') + ' A data de nascimento define os marcos de 1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 15, 18, 21 e 24 meses. O dia da consulta é o mesversário da primeira consulta que alcança o marco. O nome da mãe aparece embaixo do nome do bebê na versão impressa.</div>'}
    </form>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" type="submit" form="care-person-form">${icon('save')}Salvar ficha</button>`
  });
}

/* Recalcula apenas os números da ficha aberta quando a equipe marca ou
   desmarca um atendimento, sem fechar o modal nem perder o que já digitou. */
function carePersonRefreshCalc(patientId, groupId) {
  const form = document.getElementById('care-person-form');
  const group = groupId ? groupById(groupId) : null;
  const person = group && (group.carePeople || []).find(item => item.patientId === patientId);
  if (!form || !group || !person) return;
  const expectation = careExpectation(group, person);
  const set = (key, value) => {
    const el = form.querySelector(`[data-care-calc="${key}"]`);
    if (el) el.innerHTML = value;
  };
  const mesversario = expectation.mesversarioRule === 'mesversario'
    ? '<span class="care-sub">mesversário do 1º atendimento</span>' : '';
  set('expected', expectation.expected ? `${fmtDate(expectation.expected)}${mesversario}` : 'A definir');
  set('professional', expectation.professional
    ? `${expectation.professionalLabel} • ${expectation.professional}`
    : 'A definir');
  if (groupCareKind(group) === 'gestante') {
    /* A célula de semanas acompanha a lista: com DPP/DUM fora da janela de
       semanas, mostra a data em vez de "informe a DUM ou a DPP". */
    const gestation = careGestationState(person);
    set('weeks', gestation.weeks !== null
      ? `${gestation.weeks} semanas`
      : careAgeLabel(person, 'gestante'));
    set('dpp', gestation.dpp ? fmtDate(gestation.dpp) : '—');
  }
  if (groupCareKind(group) === 'crianca') {
    const last = careLastAttended(person);
    set('last', last ? fmtDate(last.date) : 'Sem registro');
  }
}
