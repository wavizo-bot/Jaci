'use strict';

/* ============================================================
   Grupos + Avisos e comunicação
   ============================================================ */

function renderGrupos() {
  const focused = state.groupFocus ? groupById(state.groupFocus) : null;
  if (focused && groupCareKind(focused)) return renderGroupCare(focused);
  if (focused) return renderGroupCommon(focused);
  if (state.groupFocus) state.groupFocus = '';
  const listCount = GROUPS.filter(group => group.careMode === 'lista').length;
  const collectiveCount = GROUPS.length - listCount;
  const peopleCount = GROUPS.reduce((total, group) => total + Number(group.participants || 0), 0);
  return `<div class="page">
    ${pageHeader({
      eyebrow: 'Pessoas com algo em comum',
      title: 'Grupos e listas',
      description: 'Um grupo pode ser só uma lista de pessoas com algo em comum, atendidas individualmente ou não. A lista serve para mensagens, registro e busca ativa; o encontro coletivo é opcional.',
      actions: `<button class="btn btn-primary" data-action="new-group" type="button">${icon('plus')}Novo grupo</button>`
    })}

    <div class="stat-row">
      ${statCard('layers', GROUPS.length, 'grupos e listas', 'clay')}
      ${statCard('users', peopleCount.toLocaleString('pt-BR'), 'pessoas nas listas', '')}
      ${statCard('user', listCount, 'listas individuais', 'amber')}
      ${statCard('calendar', collectiveCount, 'com encontro coletivo', 'blue')}
    </div>

    <div class="section-heading">
      <div><h2>Grupos e listas da equipe</h2><p>Abra um grupo para ver participantes, cuidados, encontros e histórico de mensagens.</p></div>
      ${tag(`${GROUPS.length} no total`, 'gray')}
    </div>

    <div class="group-grid">
      ${GROUPS.map(group => {
        const isList = group.careMode === 'lista';
        const careKind = groupCareKind(group);
        /* Nas listas de cuidado a frequência vem da fase de cada pessoa, não
           de um dia fixo — por isso não há etiqueta de frequência aqui. */
        const typeLabel = careKind ? 'Acompanhamento individual' : group.type;
        const frequencyTag = careKind ? '' : tag(isList ? 'Acompanhamento individual' : (group.scheduleMode === 'datas' ? 'Datas específicas' : group.frequency.split('•')[0].trim()), isList ? 'amber' : group.tone === 'clay' ? 'clay' : 'gray');
        return `<article class="group-card">
        <div class="group-card-head">
          <span class="group-icon ${group.tone}">${icon(group.icon)}</span>
          <div class="group-title">
            <div class="group-type">${esc(typeLabel)}</div>
            <h3>${esc(group.name)}</h3>
          </div>
          ${frequencyTag}
        </div>
        <div class="group-body">
          <p class="group-description">${esc(group.description)}</p>
          <div class="group-care-hint">${icon(groupCareRule(group).icon)}<span><strong>${esc(groupCareRule(group).title)}</strong> • ${esc(groupCareRule(group).status)}</span></div>
          <div class="group-stats">
            <div class="group-stat"><strong>${Number(group.participants || 0).toLocaleString('pt-BR')}</strong><span>pessoas na lista</span></div>
            ${isList
              ? `<div class="group-stat"><strong>Individual</strong><span>atendimento</span></div>
                 <div class="group-stat"><strong>—</strong><span>encontro coletivo</span></div>`
              : `<div class="group-stat"><strong>${fmtDateShort(group.nextDate)}</strong><span>próximo encontro</span></div>
                 <div class="group-stat"><strong>${fmtTime(group.nextTime)}</strong><span>horário</span></div>`}
          </div>
          <div class="group-members">
            ${group.memberNames.slice(0, 5).map(name => avatar(name)).join('')}
            ${group.participants > 5 ? `<span class="group-members-more">+${group.participants - 5}</span>` : ''}
          </div>
        </div>
        <div class="group-footer">
          <button class="btn btn-secondary btn-sm" data-group="${group.id}" type="button">${icon('users')}${isList ? 'Abrir lista' : 'Abrir grupo'}</button>
          <button class="btn btn-ghost btn-sm" data-action="group-edit" data-group="${group.id}" type="button">${icon('edit')}Editar</button>
          <button class="btn btn-ghost btn-sm" data-action="group-message" data-group="${group.id}" type="button">${icon('whatsapp')}WhatsApp</button>
          ${isSpecialGroupId(group.id)
            ? `<button class="btn btn-ghost btn-sm" data-action="group-delete" data-group="${group.id}" type="button" title="Arquivar grupo" aria-label="Arquivar grupo">${icon('archive')}<span class="sr-only">Arquivar</span></button>`
            : `<button class="btn btn-ghost btn-sm is-danger" data-action="group-delete" data-group="${group.id}" type="button" title="Excluir grupo" aria-label="Excluir grupo">${icon('trash')}<span class="sr-only">Excluir</span></button>`}
        </div>
      </article>`;
      }).join('')}
    </div>

    <div class="card card-pad" style="margin-top:1rem">
      <div class="row-between">
        <div class="row" style="align-items:flex-start">
          <span class="stat-icon clay">${icon('info')}</span>
          <div><strong style="display:block;font-size:.84rem">Lista e encontro são coisas diferentes</strong><span class="small muted">Gestantes, bebês e domiciliados são listas de pessoas atendidas individualmente; as regras vêm do Caderno de Cuidado e do Visita em Dia. Saúde mental, hipertensão e a caminhada têm encontros coletivos. Todas as listas usam o mesmo histórico e a mesma comunicação.</span></div>
        </div>
        <button class="btn btn-secondary btn-sm" data-report="r4" type="button">Ver no horizonte ${icon('arrow-right')}</button>
      </div>
    </div>
  </div>`;
}

/* ---------- Listas de cuidado (Gestantes, Bebês e Domiciliados) ---------- */

const CARE_PAGE_META = {
  gestante: {
    eyebrow: 'Caderno de Cuidado da Gestante',
    source: 'Acompanhamento de Consultas + Caderno de Cuidado',
    peopleLabel: 'gestantes',
    expectedLabel: 'Expectativa',
    guidance: 'O intervalo entre consultas muda conforme a idade gestacional. A consulta confirmada no Acompanhamento de Consultas prevalece sobre a expectativa calculada.'
  },
  crianca: {
    eyebrow: 'Caderno de Cuidado do Bebê',
    source: 'Acompanhamento de Consultas + Caderno de Cuidado',
    peopleLabel: 'bebês',
    expectedLabel: 'Expectativa',
    guidance: 'O intervalo entre consultas muda conforme a idade do bebê. Vacinação e desenvolvimento entram no resumo de cada pessoa. A lista acompanha bebês de 0 a 1 ano completo (menos de 2 anos).'
  },
  domicilio: {
    eyebrow: 'Visita em Dia — Domiciliados',
    source: 'Savassi/AD1 + agenda de visitas',
    peopleLabel: 'pessoas domiciliadas',
    expectedLabel: 'Próxima visita esperada',
    guidance: 'A classificação Savassi sugere o nível e a frequência; a agenda usa os dias e a capacidade da equipe. Visita realizada reinicia o ciclo e visita não realizada vai para a próxima vaga.'
  }
};

function renderGroupCare(group) {
  const kind = groupCareKind(group);
  const meta = CARE_PAGE_META[kind];
  const summary = groupCareSummary(group);
  const isDomicile = kind === 'domicilio';
  const domicile = isDomicile ? domicilioSummary(group) : null;
  const tab = state.groupCareTab || 'pessoas';
  const tabs = isDomicile
    ? [
        ['pessoas', 'Pessoas', domicile.people.length],
        ['avaliacoes', 'Avaliações', domicile.assessed],
        ['agenda', 'Agenda de visitas', domicile.schedule.visits.filter(visit => visit.status === 'scheduled').length],
        ['regras', 'Dias e capacidade', 0]
      ]
    : [
        ['pessoas', 'Pessoas', summary.people.length],
        ['expectativas', 'Expectativas', summary.late + summary.search + summary.decisions],
        ['agenda', 'Agenda confirmada', summary.confirmed.length],
        ['regras', 'Regras e equipe', 0]
      ];
  return `<div class="page care-page">
    <button class="back-link" data-action="group-care-back" type="button">${icon('arrow-left')}Voltar aos grupos e listas</button>
    <header class="care-hero ${group.tone}">
      <div class="care-hero-main">
        <span class="group-icon ${group.tone}">${icon(group.icon)}</span>
        <div class="care-hero-copy">
          <span class="care-eyebrow">${esc(meta.eyebrow)}</span>
          <h1>${esc(group.name)}</h1>
          <p>${esc(group.description)}</p>
          <div class="care-hero-tags">${tag(group.type, 'amber')} ${tag(group.participants + ' pessoas', 'gray')} ${tag(meta.source, 'blue')}</div>
        </div>
      </div>
      <div class="care-hero-actions">
        <button class="btn btn-secondary btn-sm" data-action="group-edit" data-group="${group.id}" type="button">${icon('edit')}Editar lista</button>
        ${isDomicile
          ? `<button class="btn btn-secondary btn-sm" data-action="group-care-pdf" data-group="${group.id}" type="button">${icon('file-text')}PDF interno</button>`
          : `<button class="btn btn-secondary btn-sm" data-action="group-care-print-sheet" data-print="expectativas" data-group="${group.id}" type="button" title="Somente as expectativas automáticas dos próximos 30 dias">${icon('printer')}Expectativas (30 dias)</button>
             <button class="btn btn-secondary btn-sm" data-action="group-care-print-sheet" data-print="agenda" data-group="${group.id}" type="button" title="Somente a agenda confirmada">${icon('printer')}Agenda confirmada</button>`}
        <button class="btn btn-primary btn-sm" data-action="group-message" data-group="${group.id}" type="button">${icon('whatsapp')}WhatsApp</button>
      </div>
    </header>

    ${isDomicile ? domicilioStatsHtml(group) : `
    <div class="care-stats">
      <div class="care-stat"><strong>${summary.people.length}</strong><span>${esc(meta.peopleLabel)} na lista</span></div>
      <div class="care-stat"><strong>${summary.confirmed.length}</strong><span>consultas/visitas confirmadas</span></div>
      <div class="care-stat ${summary.late ? 'is-late' : ''}"><strong>${summary.late}</strong><span>expectativas atrasadas</span></div>
      <div class="care-stat ${summary.search ? 'is-search' : ''}"><strong>${summary.search}</strong><span>em busca ativa</span></div>
      <div class="care-stat"><strong>${summary.next}</strong><span>próximas do prazo</span></div>
    </div>`}

    <div class="tabs care-tabs" role="tablist">
      ${tabs.map(([value, label, count]) => `<button class="tab ${tab === value ? 'is-active' : ''}" data-action="group-care-tab" data-tab="${value}" type="button">${esc(label)}${count ? `<span class="tab-badge">${count}</span>` : ''}</button>`).join('')}
    </div>

    ${isDomicile && tab === 'pessoas' ? domicilioPeopleTab(group) : ''}
    ${isDomicile && tab === 'avaliacoes' ? domicilioAssessmentsTab(group) : ''}
    ${isDomicile && tab === 'agenda' ? domicilioAgendaTab(group) : ''}
    ${isDomicile && tab === 'regras' ? domicilioRulesTab(group) : ''}
    ${!isDomicile && tab === 'pessoas' ? carePeopleTab(group, kind, meta, summary) : ''}
    ${!isDomicile && tab === 'expectativas' ? careExpectationsTab(group, kind, meta, summary) : ''}
    ${!isDomicile && tab === 'agenda' ? careAgendaTab(group, summary, kind) : ''}
    ${!isDomicile && tab === 'regras' ? careRulesTab(group, kind) : ''}

    <div class="note care-note">${icon('info')} ${esc(meta.guidance)}</div>
  </div>`;
}

/* ---------- Tela própria dos grupos comuns ----------
   Antes os grupos criados pela equipe abriam numa gaveta. Agora eles têm
   página como as listas de cuidado, com histórico de presenças e impressão. */
function groupCommonNames(group) {
  const linked = (group.memberIds || []).map(id => patientById(id)).filter(Boolean);
  return group.memberNames && group.memberNames.length ? group.memberNames : linked.map(patient => patient.name);
}
function groupCommonBoxesHtml(group, meeting) {
  const stats = groupAttendanceStats(group);
  const names = groupCommonNames(group);
  const absentNow = meeting
    ? names.filter(name => (meeting.attendance || {})[name] === 'falta')
    : [];
  const average = stats.average;
  const below = stats.people
    .filter(person => person.total >= 2 && person.rate !== null && average !== null && person.rate < average)
    .sort((a, b) => a.rate - b.rate || b.total - a.total);
  const belowShown = below.slice(0, 8);
  return `<div class="group-attendance-box">
      <strong>${icon('alert-circle')}Faltaram neste encontro (${absentNow.length})</strong>
      ${absentNow.length
        ? `<span class="tiny muted">${absentNow.slice(0, 8).map(esc).join(' • ')}${absentNow.length > 8 ? ` • +${absentNow.length - 8}` : ''}</span>`
        : '<span class="tiny muted">Ninguém marcado como falta neste encontro.</span>'}
    </div>
    <div class="group-attendance-box is-alert">
      <strong>${icon('alert-triangle')}Abaixo da média${average === null ? '' : ` (${average}%)`} (${below.length})</strong>
      ${belowShown.length
        ? `<span class="tiny muted">${belowShown.map(person => `${esc(person.name)} (${person.rate}%)`).join(' • ')}${below.length > belowShown.length ? ` • +${below.length - belowShown.length}` : ''}</span>`
        : '<span class="tiny muted">Todos com pelo menos dois encontros marcados estão na média ou acima.</span>'}
    </div>`;
}
function groupCommonAttendanceHtml(group) {
  const stats = groupAttendanceStats(group);
  const meeting = selectedGroupMeeting(group);
  if (!meeting) {
    return `<div class="note">${icon('info')} Nenhum encontro registrado ainda. Use “Registrar encontro” para lançar as presenças de hoje ou de uma data anterior.</div>`;
  }
  const meetingDate = meeting.date;
  const counts = groupAttendanceCounts(group, meetingDate);
  const names = groupCommonNames(group);
  const linked = (group.memberIds || []).map(id => patientById(id)).filter(Boolean);
  const linkedByName = new Map(linked.map(patient => [patient.name, patient]));
  const rates = new Map(stats.people.map(person => [person.name, person]));
  return `<div class="group-meeting-picker">
      <label class="field" style="margin:0">
        <span>Encontro</span>
        <select class="select input-block" data-group-meeting="${group.id}">
          ${stats.meetings.map(item => {
            const present = Object.keys(item.attendance || {}).filter(name => names.includes(name) && item.attendance[name] === 'presente').length;
            const marked = Object.keys(item.attendance || {}).filter(name => names.includes(name) && (item.attendance[name] === 'presente' || item.attendance[name] === 'falta')).length;
            return `<option value="${esc(item.date)}" ${item.date === meetingDate ? 'selected' : ''}>${fmtDate(item.date)} • ${present} presente${present === 1 ? '' : 's'} de ${marked} marcado${marked === 1 ? '' : 's'}</option>`;
          }).join('')}
        </select>
      </label>
      <span class="group-meeting-count">${stats.meetings.length} encontro${stats.meetings.length === 1 ? '' : 's'} registrado${stats.meetings.length === 1 ? '' : 's'}</span>
    </div>
    <div class="attendance-summary">
      <div class="attendance-tile present"><strong id="gc-present">${counts.present}</strong><span>presentes</span></div>
      <div class="attendance-tile absent"><strong id="gc-absent">${counts.absent}</strong><span>faltas</span></div>
      <div class="attendance-tile"><strong id="gc-unmarked">${counts.unmarked}</strong><span>sem marcação</span></div>
    </div>
    <div class="attendance-list" style="margin-top:.55rem">
      ${names.map(name => {
        const value = (meeting.attendance || {})[name] || '';
        const person = rates.get(name);
        const history = person && person.total ? ` • ${person.rate}% em ${person.total} encontro${person.total === 1 ? '' : 's'}` : '';
        const label = value === 'presente' ? 'Presente neste encontro' : value === 'falta' ? 'Faltou a este encontro' : 'Presença ainda não registrada';
        const patient = linkedByName.get(name);
        return `<div class="attendance-row" data-gc-name="${esc(name)}">
          ${avatar(name, 'avatar-sm')}
          <span class="attendance-person"${patient ? ` data-patient="${patient.id}" title="Abrir cadastro de ${esc(name)}" role="link" tabindex="0"` : ''}><strong>${esc(name)}</strong><span>${label}${history}</span></span>
          <span class="attendance-toggle">
            <button class="${value === 'presente' ? 'is-present' : ''}" data-action="group-attendance" data-group="${group.id}" data-date="${esc(meeting.date)}" data-name="${esc(name)}" data-value="presente" type="button" aria-pressed="${value === 'presente'}">${icon('check')}Presente</button>
            <button class="${value === 'falta' ? 'is-absent' : ''}" data-action="group-attendance" data-group="${group.id}" data-date="${esc(meeting.date)}" data-name="${esc(name)}" data-value="falta" type="button" aria-pressed="${value === 'falta'}">${icon('x')}Faltou</button>
          </span>
        </div>`;
      }).join('')}
    </div>
    <div class="group-attendance-lists" id="gc-boxes">${groupCommonBoxesHtml(group, meeting)}</div>`;
}
function groupCommonHistoryHtml(group) {
  const stats = groupAttendanceStats(group);
  if (!stats.meetings.length) {
    return '<div class="list-empty">Nenhum encontro registrado. O histórico aparece aqui após o primeiro encontro.</div>';
  }
  const names = groupCommonNames(group);
  return `<div class="table-wrap"><table class="table">
    <thead><tr><th>Encontro</th><th>Presentes</th><th>Faltas</th><th>Sem marcação</th><th>Presença</th></tr></thead>
    <tbody>${stats.meetings.map(meeting => {
      const attendance = meeting.attendance || {};
      const present = names.filter(name => attendance[name] === 'presente').length;
      const absent = names.filter(name => attendance[name] === 'falta').length;
      const marked = present + absent;
      const rate = marked ? Math.round((present / marked) * 100) : null;
      return `<tr><td><strong>${fmtDate(meeting.date)}</strong></td><td>${present}</td><td>${absent}</td><td>${Math.max(0, names.length - marked)}</td><td>${rate === null ? '—' : `${rate}%`}</td></tr>`;
    }).join('')}</tbody>
  </table></div>`;
}
function renderGroupCommon(group) {
  const linked = (group.memberIds || []).map(id => patientById(id)).filter(Boolean);
  const stats = groupAttendanceStats(group);
  const names = groupCommonNames(group);
  const collective = group.careMode !== 'lista';
  return `<div class="page care-page">
    <button class="back-link" data-action="group-care-back" type="button">${icon('arrow-left')}Voltar aos grupos e listas</button>
    <header class="care-hero ${group.tone}">
      <div class="care-hero-main">
        <span class="group-icon ${group.tone}">${icon(group.icon)}</span>
        <div class="care-hero-copy">
          <span class="care-eyebrow">Grupo da equipe</span>
          <h1>${esc(group.name)}</h1>
          <p>${esc(group.description)}</p>
          <div class="care-hero-tags">${tag(group.type, 'amber')} ${tag(`${group.participants} pessoas`, 'gray')} ${tag(groupOccurrenceLabel(group), 'blue')}</div>
        </div>
      </div>
      <div class="care-hero-actions">
        <button class="btn btn-secondary btn-sm" data-action="group-edit" data-group="${group.id}" type="button">${icon('edit')}Editar grupo</button>
        ${collective ? `<button class="btn btn-secondary btn-sm" data-action="group-common-print-history" data-group="${group.id}" type="button">${icon('printer')}Histórico de presenças</button>` : ''}
        <button class="btn btn-primary btn-sm" data-action="group-message" data-group="${group.id}" type="button">${icon('whatsapp')}WhatsApp</button>
      </div>
    </header>

    <div class="care-stats">
      <div class="care-stat"><strong>${group.participants}</strong><span>pessoas na lista</span></div>
      <div class="care-stat"><strong>${group.participants}/${group.capacity}</strong><span>ocupação</span></div>
      <div class="care-stat"><strong>${collective ? (stats.average === null ? '—' : `${stats.average}%`) : 'Individual'}</strong><span>${collective ? (stats.average === null ? 'sem presenças registradas' : 'presença média') : 'atendimento'}</span></div>
      <div class="care-stat"><strong>${stats.meetings.length}</strong><span>encontros registrados</span></div>
    </div>

    ${collective ? `<section class="care-section" id="group-common-attendance-section">
      <div class="care-section-head">
        <div><h2>Participantes e presenças</h2><p>Cada encontro tem a própria lista. Marque presente ou falta sem sair da tela — o histórico e os avisos de quem está abaixo da média são atualizados na hora.</p></div>
        <button class="btn btn-secondary btn-sm" data-action="group-meeting-add" data-group="${group.id}" type="button">${icon('calendar')}Registrar encontro</button>
      </div>
      <div id="group-common-attendance">${groupCommonAttendanceHtml(group)}</div>
      <span class="field-hint">A presença alimenta a busca ativa, o relatório de grupos e as regras do Caderno de Cuidado. Clicar de novo na marcação desfaz.</span>
    </section>

    <section class="care-section">
      <div class="care-section-head"><div><h2>Histórico de presenças</h2><p>Todos os encontros registrados, com presença e faltas.</p></div></div>
      <div id="group-common-history">${groupCommonHistoryHtml(group)}</div>
    </section>` : `<section class="care-section">
      <div class="care-section-head"><div><h2>Como esta lista funciona</h2><p>Atendimento individual, sem encontro coletivo.</p></div>
        <button class="btn btn-secondary btn-sm" data-action="group-message" data-group="${group.id}" type="button">${icon('whatsapp')}Mensagem</button></div>
      <div class="note">${icon('info')} A lista reúne pessoas com algo em comum. Use para mensagens, busca ativa e registro; o cuidado de cada pessoa segue o programa indicado no cadastro. Não há agenda coletiva.</div>
    </section>`}

    <section class="care-section">
      <div class="care-section-head"><div><h2>Participantes <span class="tiny muted">(${group.participants})</span></h2><p>Clique no nome para abrir o cadastro.</p></div></div>
      <div class="participant-list">
        ${linked.map(patient => `<button class="participant-row" data-action="event-patient" data-patient="${patient.id}" type="button">
          ${avatar(patient.name, 'avatar-sm')}
          <span><strong>${esc(patient.name)}</strong><span>${esc(patientCadastroLabel(patient))}</span></span>
          ${icon('chevron-right')}
        </button>`).join('')}
        ${names.filter(name => !linked.some(patient => patient.name === name)).slice(0, 12).map(name => `<div class="participant-row is-static">
          ${avatar(name, 'avatar-sm')}
          <span><strong>${esc(name)}</strong><span>Participante do grupo</span></span>
        </div>`).join('')}
      </div>
    </section>

    <section class="care-section">
      <div class="care-section-head"><div><h2>Conversa no WhatsApp</h2><p>O Jaci não tem chat interno; conversar com o grupo é enviar mensagens pelo WhatsApp.</p></div></div>
      <div class="group-thread">
        ${(group.messages || []).map(message => `<div class="group-bubble">
          <strong>${esc(message.author)}</strong>
          <p>${esc(message.text)}</p>
          <time>${esc(message.time)}</time>
        </div>`).join('') || '<p class="small muted">Nenhuma mensagem registrada neste grupo.</p>'}
      </div>
      <button class="btn btn-primary" data-action="group-message" data-group="${group.id}" type="button" style="margin-top:.6rem">${icon('whatsapp')}Preparar mensagem no WhatsApp</button>
      <span class="field-hint">O texto e o histórico ficam registrados no grupo e no log de ações.</span>
    </section>

    <div class="care-section-actions" style="display:flex;gap:.5rem;flex-wrap:wrap;margin-top:1rem">
      <button class="btn btn-ghost ${isSpecialGroupId(group.id) ? '' : 'is-danger'}" data-action="group-delete" data-group="${group.id}" type="button">${icon(isSpecialGroupId(group.id) ? 'archive' : 'trash')}${isSpecialGroupId(group.id) ? 'Arquivar grupo' : 'Excluir grupo'}</button>
    </div>
  </div>`;
}
/* Atualiza as presenças sem redesenhar a página: nada pisca e a rolagem
   continua onde a equipe estava. */
function groupCommonRefreshMeeting(group) {
  const box = document.getElementById('group-common-attendance');
  if (box) box.innerHTML = groupCommonAttendanceHtml(group);
  const history = document.getElementById('group-common-history');
  if (history) history.innerHTML = groupCommonHistoryHtml(group);
}
function groupCommonApplyAttendance(group, date, name, value) {
  const box = document.getElementById('group-common-attendance');
  if (!box) return;
  const counts = groupAttendanceCounts(group, date);
  const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  setText('gc-present', counts.present);
  setText('gc-absent', counts.absent);
  setText('gc-unmarked', counts.unmarked);
  const person = groupAttendanceStats(group).people.find(item => item.name === name);
  const label = value === 'presente' ? 'Presente neste encontro' : value === 'falta' ? 'Faltou a este encontro' : 'Presença ainda não registrada';
  const history = person && person.total ? ` • ${person.rate}% em ${person.total} encontro${person.total === 1 ? '' : 's'}` : '';
  box.querySelectorAll('[data-gc-name]').forEach(row => {
    if (row.dataset.gcName !== name) return;
    row.querySelectorAll('.attendance-toggle button').forEach(button => {
      const on = button.dataset.value === value;
      button.classList.toggle(button.dataset.value === 'presente' ? 'is-present' : 'is-absent', on);
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const copy = row.querySelector('.attendance-person span');
    if (copy) copy.textContent = `${label}${history}`;
  });
  const meeting = groupMeetingByDate(group, date);
  const boxes = document.getElementById('gc-boxes');
  if (boxes && meeting) boxes.innerHTML = groupCommonBoxesHtml(group, meeting);
  const historyEl = document.getElementById('group-common-history');
  if (historyEl) historyEl.innerHTML = groupCommonHistoryHtml(group);
  /* O texto do encontro selecionado mostra presentes/marcados: atualiza. */
  const option = box.querySelector(`select[data-group-meeting] option[value="${String(date).replace(/"/g, '')}"]`);
  if (option) {
    const names = groupCommonNames(group);
    const attendance = meeting ? (meeting.attendance || {}) : {};
    const present = names.filter(item => attendance[item] === 'presente').length;
    const marked = names.filter(item => attendance[item] === 'presente' || attendance[item] === 'falta').length;
    option.textContent = `${fmtDate(date)} • ${present} presente${present === 1 ? '' : 's'} de ${marked} marcado${marked === 1 ? '' : 's'}`;
  }
}
function groupCommonPrintHistory(group) {
  const stats = groupAttendanceStats(group);
  const names = groupCommonNames(group);
  const rows = stats.meetings.map(meeting => {
    const attendance = meeting.attendance || {};
    const present = names.filter(name => attendance[name] === 'presente').length;
    const absent = names.filter(name => attendance[name] === 'falta').length;
    const marked = present + absent;
    const rate = marked ? Math.round((present / marked) * 100) : null;
    return `<tr><td>${fmtDate(meeting.date)}</td><td>${present}</td><td>${absent}</td><td>${Math.max(0, names.length - marked)}</td><td>${rate === null ? '—' : `${rate}%`}</td></tr>`;
  }).join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Histórico de presenças</title>
    <style>body{font-family:Segoe UI,Arial,sans-serif;color:#24322c;padding:24px}h1{font-size:20px;margin:0 0 4px}p{margin:0 0 16px;color:#5c6b63;font-size:12px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border-bottom:1px solid #d9e2dc;padding:7px 8px;text-align:left}th{color:#4b5b52;font-weight:600}td:nth-child(n+2){text-align:right}</style></head><body>
    <h1>${esc(group.name)} — histórico de presenças</h1>
    <p>${esc(groupOccurrenceLabel(group))} • gerado pelo Jaci em ${fmtDate(TODAY)}</p>
    <table><thead><tr><th>Encontro</th><th>Presentes</th><th>Faltas</th><th>Sem marcação</th><th>Presença</th></tr></thead><tbody>${rows || '<tr><td colspan="5">Nenhum encontro registrado.</td></tr>'}</tbody></table>
    <p style="margin-top:16px">Documento interno gerado pelo Jaci. Confira antes de compartilhar.</p></body></html>`;
  printHtmlDocument(`Histórico de presenças — ${group.name}`, html);
}

function careAddressCell(person, linked) {
  const patient = linked || (person && person.patientId ? patientById(person.patientId) : null);
  if (!patient) return '<span class="muted">Sem ficha vinculada</span>';
  const team = typeof referenceTeam === 'function' ? referenceTeam(patient) : [];
  const agent = team.find(member => /agente comunit/i.test(member.role || ''));
  const address = String(patient.address || '').trim();
  return `<span class="care-address"><strong>${agent ? esc(agent.name) : 'Agente não definido'}</strong><span>${esc(address || 'Endereço não informado')}</span></span>`;
}

function carePersonRow(item, kind, group) {
  const person = item.person;
  const linked = person.patientId ? patientById(person.patientId) : null;
  const age = careAgeLabel(person, kind);
  const record = careRecord(person.patientId);
  const professional = item.professional
    ? `${item.professionalLabel || ''}${item.professionalLabel ? ' • ' : ''}${item.professional}`
    : item.paused ? '—' : 'A definir';
  const ruleDate = item.mesversario && item.expected && item.mesversario !== item.expected
    ? `<span class="care-sub">mesversário ${fmtDateShort(item.mesversario)}</span>`
    : '';
  const expected = item.paused
    ? 'Pausado'
    : item.expected
      ? `${fmtDateShort(item.expected)}${ruleDate}${item.available && item.available !== item.expected ? `<span class="care-sub">atende ${fmtDateShort(item.available)}</span>` : ''}`
      : '—';
  const outside = item.outsideBooked;
  const bookedCell = item.booked
    ? `<strong>${fmtDateShort(item.booked.date)}</strong><span class="care-sub">agendada</span>${outside ? `<span class="care-sub">+ encaixe ${fmtDateShort(outside.date)}</span>` : ''}`
    : outside
      ? `<strong>${fmtDateShort(outside.date)}</strong><span class="care-sub">fora do mesversário</span>`
      : '—';
  const statusLabel = item.decisionPending ? 'Decisão pendente' : item.label;
  const statusTone = item.decisionPending ? 'amber' : careStatusTone(item.state);
  return `<tr class="${item.paused ? 'is-paused' : ''} ${item.decisionPending ? 'is-decision' : ''}">
    <td>
      <div class="care-person">
        ${avatar(person.name, 'avatar-sm')}
        <span>
          <strong><button class="care-name-link" data-action="care-person" data-patient="${esc(person.patientId || '')}" data-group="${group.id}" type="button">${esc(person.name)}</button></strong>
          <span>${linked
            ? (linked.cadastro
              ? `<button class="care-cadastro-copy" data-copy="${esc(linked.cadastro)}" type="button" title="Copiar somente os números do cadastro">Cadastro ${esc(linked.cadastro)} ${icon('copy')}</button>`
              : esc(patientCadastroLabel(linked)))
            : 'Sem ficha vinculada'}${age ? ` • ${esc(age)}` : ''}</span>
          ${record.note ? `<span class="care-note-inline" title="${esc(record.note)}">${icon('info')}${esc(record.note)}</span>` : ''}
        </span>
      </div>
    </td>
    <td>${careAddressCell(person, linked)}</td>
    <td>${bookedCell}</td>
    <td>${expected}</td>
    <td>${professional}</td>
    <td>${tag(statusLabel, statusTone)}</td>
    <td class="num">
      <button class="btn btn-ghost btn-sm" data-action="care-person" data-patient="${esc(person.patientId || '')}" data-group="${group.id}" type="button">${icon('edit')}Ficha</button>
      ${linked ? `<button class="btn btn-ghost btn-sm" data-patient="${linked.id}" type="button">Abrir cadastro</button>` : ''}
    </td>
  </tr>`;
}

function carePeopleTab(group, kind, meta, summary) {
  if (!summary.people.length) {
    return `<section class="card card-pad"><div class="list-empty">Nenhuma pessoa nesta lista. Use “Editar lista” para incluir participantes.</div></section>`;
  }
  const ordered = summary.people.slice().sort((a, b) =>
    String(a.person.name || '').localeCompare(String(b.person.name || ''), 'pt-BR', { sensitivity: 'base' })
  );
  return `<section class="care-section">
    <div class="care-section-head">
      <div><h2>Pessoas acompanhadas</h2><p>Quem está na lista, a última consulta do acompanhamento, o profissional indicado pela regra e o próximo dia em que ele atende. Clique no nome para abrir a ficha.</p></div>
      <button class="btn btn-secondary btn-sm" data-action="group-message" data-group="${group.id}" type="button">${icon('whatsapp')}Mensagem para a lista</button>
    </div>
    <div class="table-wrap">
      <table class="table care-table">
        <thead><tr><th>Pessoa</th><th>Endereço</th><th>Agendada</th><th>${esc(meta.expectedLabel)}</th><th>Profissional indicado</th><th>Situação</th><th></th></tr></thead>
        <tbody>${ordered.map(item => carePersonRow(item, kind, group)).join('')}</tbody>
      </table>
    </div>
  </section>`;
}

function careDecisionHtml(item, group) {
  const entry = item.decisionEntry || item.outsideBooked;
  if (!item.decisionPending || !entry || !group) return '';
  const ruleDate = item.decisionExpected || item.mesversario || item.expected;
  const gap = item.decisionGap !== null && item.decisionGap !== undefined ? Math.abs(item.decisionGap) : null;
  const when = gap ? `${gap} dia${gap === 1 ? '' : 's'} ${item.decisionGap < 0 ? 'antes' : 'depois'}` : 'fora do intervalo';
  const origem = item.decisionReason === 'realizada-fora' ? 'A consulta realizada' : 'A consulta agendada';
  const target = item.person || {};
  return `<div class="care-decision">
    <div class="care-decision-copy">${icon('alert-circle')}<span><strong>${origem} em ${fmtDateShort(entry.date)} está ${when} do mesversário${ruleDate ? ` de ${fmtDateShort(ruleDate)}` : ''}.</strong> O mesversário é o mesmo dia do mês da 1ª consulta: se foi dia 10, todo dia 10 é o marco. O que a equipe decidiu? A escolha fica guardada nesta ficha e vale para as próximas datas.</span></div>
    <div class="care-decision-actions">
      <button class="btn btn-secondary btn-sm" data-action="care-decision" data-choice="mudar" data-patient="${esc(target.patientId || '')}" data-group="${group.id}" data-date="${esc(entry.date)}" type="button">${icon('calendar')}Mudar o mesversário a partir dela</button>
      <button class="btn btn-ghost btn-sm" data-action="care-decision" data-choice="isolado" data-patient="${esc(target.patientId || '')}" data-group="${group.id}" data-date="${esc(entry.date)}" type="button">${icon('check')}Foi um evento isolado</button>
    </div>
  </div>`;
}

function careExpectationsTab(group, kind, meta, summary) {
  const rules = ensureGroupRules(group);
  /* Decisão pendente primeiro; depois quem está atrasado e em busca ativa.
     A equipe resolve o que trava o fluxo antes de percorrer a lista inteira. */
  const priority = item => item.decisionPending ? 0 : item.state === 'atrasada' ? 1 : item.state === 'busca' ? 2 : item.state === 'hoje' ? 3 : item.state === 'proxima' ? 4 : 5;
  const ordered = summary.people.slice().sort((a, b) => priority(a) - priority(b));
  const cards = ordered.map(item => {
    const person = item.person;
    const tone = item.decisionPending ? 'amber' : careStatusTone(item.state);
    const linked = person.patientId ? patientById(person.patientId) : null;
    const record = careRecord(person.patientId);
    const lastEntry = careLastAttended(person) || (item.state !== 'busca' && person.lastDate ? { date: person.lastDate } : null);
    const mesversarioNote = item.mesversario && item.expected && item.mesversario !== item.expected
      ? ` <span class="care-sub">mesversário ${fmtDateShort(item.mesversario)}</span>`
      : '';
    const action = item.state === 'atrasada' || item.state === 'busca' || item.state === 'hoje'
      ? `<button class="btn btn-secondary btn-sm" data-action="care-schedule" data-group="${group.id}" data-person="${esc(person.name)}" data-date="${item.available || item.expected || addDays(TODAY, 1)}" type="button">${icon('calendar')}Agendar</button>`
      : `<button class="btn btn-ghost btn-sm" data-action="group-message" data-group="${group.id}" type="button">${icon('whatsapp')}Lembrar</button>`;
    const indicated = item.paused
      ? 'Acompanhamento pausado'
      : item.professional
        ? `${item.professionalLabel || 'Profissional'} • ${item.professional}`
        : item.professionalLabel || 'A definir';
    return `<article class="care-expectation ${tone} ${item.paused ? 'is-paused' : ''} ${item.decisionPending ? 'is-decision' : ''}">
      <div class="care-expectation-head">
        ${avatar(person.name, 'avatar-sm')}
        <div class="care-expectation-copy">
          <strong><button class="care-name-link" data-action="care-person" data-patient="${esc(person.patientId || '')}" data-group="${group.id}" type="button">${esc(person.name)}</button></strong>
          <span>${esc(careAgeLabel(person, kind) || person.detail || 'Cadastro da lista')}</span>
        </div>
        ${tag(item.decisionPending ? 'Decisão pendente' : item.label, tone)}
      </div>
      <div class="care-expectation-grid">
        <span><small>Último atendimento</small><strong>${lastEntry ? fmtDateShort(lastEntry.date) : 'Sem registro'}</strong></span>
        <span><small>${esc(meta.expectedLabel)}</small><strong>${item.paused ? 'Sem expectativa' : item.expected ? `${fmtDateShort(item.expected)}${item.expected < TODAY ? ` <em class="care-late">(atrasada)</em>` : ''}${mesversarioNote}` : 'A definir'}</strong></span>
        <span><small>Profissional indicado</small><strong>${esc(indicated)}</strong></span>
        <span><small>Próximo dia que atende</small><strong>${item.available ? fmtDateShort(item.available) : '—'}</strong></span>
      </div>
      ${record.note ? `<div class="care-recurring-note">${icon('info')}<span>${esc(record.note)}</span></div>` : ''}
      ${careDecisionHtml(item, group)}
      ${item.paused ? `<div class="care-paused-note">${icon('clock')}${esc(record.pausedReason || 'Sem novos agendamentos até segunda ordem. Os dados continuam guardados.')}</div>` : ''}
      <div class="care-expectation-actions">
        ${linked ? `<button class="btn btn-ghost btn-sm" data-patient="${linked.id}" type="button">${icon('user')}Ver cadastro</button>` : ''}
        ${action}
      </div>
    </article>`;
  }).join('');
  return `<section class="care-section">
    <div class="care-section-head">
      <div><h2>Expectativas automáticas</h2><p>O mesversário segue o Caderno de Cuidado: é o mesmo dia do mês da primeira consulta, repetido a cada mês. Se a 1ª foi dia 10, todo dia 10 é o marco. A tolerância configurada nas regras (${Number(rules.toleranceDays ?? 4)} dias) mantém o mesmo dia; acima dela, a regra da equipe decide entre mudar o mesversário para o novo dia ou tratar como evento isolado. Na puericultura, o marco de idade é a baliza.</p></div>
      <div class="care-section-tags">
        ${summary.decisions ? tag(`${summary.decisions} decis${summary.decisions === 1 ? 'ão' : 'ões'} pendente${summary.decisions === 1 ? '' : 's'}`, 'clay') : ''}
        ${tag(`${rules.alertDays || 7} dias de antecedência`, 'amber')}
      </div>
    </div>
    <div class="care-expectation-grid-wrap">${cards}</div>
  </section>`;
}

function careAgendaTab(group, summary, kind) {
  const confirmed = summary.confirmed;
  const shown = confirmed.slice(0, 300);
  return `<section class="care-section">
    <div class="care-section-head">
      <div><h2>Agenda confirmada</h2><p>${kind === 'gestante' || kind === 'crianca' ? 'Somente consultas futuras com médica ou enfermeira, sem demanda espontânea. Odontologia, nutrição, psicologia e outros profissionais não entram nesta lista. ' : 'Somente consultas agendadas no SISS, sem demanda espontânea. '}Desmarque a consulta que não faz parte deste acompanhamento (por exemplo, uma queixa pontual) para ela não adiantar nem atrasar o próximo marco.</p></div>
      ${tag('Origem: SISS', 'blue')}
    </div>
    ${confirmed.length ? `<div class="table-wrap"><table class="table care-agenda-table">
      <thead><tr><th>Última</th><th>Data</th><th>Horário</th><th>Pessoa</th><th>Profissional</th><th>Faz parte</th><th>Observação permanente</th></tr></thead>
      <tbody>${shown.map(item => `<tr class="${item.marked ? '' : 'is-outside'}">
        <td>${item.lastDate ? `<span class="care-sub">${fmtDateShort(item.lastDate)}</span>` : '<span class="muted">—</span>'}</td>
        <td><strong>${fmtDateShort(item.date)}</strong></td>
        <td>${item.time ? fmtTime(item.time) : '—'}</td>
        <td>${esc(item.person.name)}</td>
        <td>${esc(item.professional || '—')}${item.specialty ? `<span class="care-sub">${esc(item.specialty)}</span>` : ''}</td>
        <td><label class="care-check"><input type="checkbox" data-care-consult data-patient="${esc(item.person.patientId || '')}" data-entry="${esc(item.entry.id)}" ${item.marked ? 'checked' : ''}><span>${item.marked ? 'Sim' : 'Não'}</span></label></td>
        <td>${esc(item.note || '—')}</td>
      </tr>`).join('')}</tbody>
    </table></div>
    ${confirmed.length > shown.length ? `<p class="small muted">Mostrando ${shown.length} de ${confirmed.length} consultas. O restante continua no histórico de Consultas.</p>` : ''}`
    : `<div class="list-empty">Nenhuma consulta agendada para esta lista no momento.</div>`}
    <p class="field-hint">A observação permanente é a mesma da ficha e sai na versão impressa. Use para PNAR, infecção urinária recorrente, sífilis, glicemia ou outro lembrete da médica e da enfermeira.</p>
  </section>`;
}

function careSwitchHtml(name, value, options, inline = false) {
  return `<div class="care-switch${inline ? ' care-switch-inline' : ''}" data-count="${options.length}" role="radiogroup">
    <span class="care-switch-knob" aria-hidden="true"></span>
    ${options.map(option => `<label class="care-switch-opt">
      <input type="radio" name="${esc(name)}" value="${option}" ${option === value ? 'checked' : ''}>
      <span>${option === 'ME' ? 'M/E' : option}</span>
    </label>`).join('')}
  </div>`;
}

function careRulesTab(group, kind) {
  const rules = ensureGroupRules(group);
  if (kind === 'domicilio') return careDomicileRules(group, rules);
  const plan = carePlanEnsure(rules, kind);
  if (!plan) return '';
  const planBlock = kind === 'gestante'
    ? `<div class="care-phase-list">
        ${(plan.phases || []).map((phase, index) => `<div class="care-phase">
          <div class="care-phase-copy">
            <strong>${esc(phase.label)}</strong>
            <span>${esc(phase.hint || '')}</span>
          </div>
          ${careSwitchHtml(`phase${index}`, phase.value, phase.options || ['M', 'E'], true)}
          <div class="care-phase-result">${esc(careRoleLabel(phase.value))}</div>
        </div>`).join('')}
      </div>`
    : `<div class="care-month-grid">
        ${(plan.months || []).map((month, index) => `<div class="care-month">
          <strong>${Number(month.month)}º</strong>
          ${careSwitchHtml(`month${index}`, month.value, ['M', 'E'])}
          <small>${month.value === 'M' ? 'Médica' : 'Enfermeira'}</small>
        </div>`).join('')}
      </div>`;
  return `<section class="care-section">
    <div class="care-section-head"><div><h2>Regras do acompanhamento</h2><p>Um jeito simples de a equipe definir quem atende em cada etapa. Os valores já vêm do Caderno de Cuidado e podem ser ajustados à dinâmica da equipe.</p></div></div>
    <form class="care-rules-form" data-form="group-rules" data-group="${group.id}">
      <div class="care-rule-block">
        <div class="care-rule-head">${icon('refresh')}<div><strong>Quando a consulta não acontece</strong><span>Falta ou cancelamento: a equipe escolhe o que o Jaci faz na próxima expectativa. Esta é a decisão que mais muda a lista.</span></div></div>
        <div class="care-posture-list">
          <label class="care-posture ${(rules.posture || 'remarcar') === 'remarcar' ? 'is-on' : ''}">
            <input type="radio" name="posture" value="remarcar" ${(rules.posture || 'remarcar') === 'remarcar' ? 'checked' : ''}>
            <span><strong>Remarcar assim que possível</strong><small>A expectativa continua em aberto, marcada como atrasada, até a consulta acontecer. A lista mostra quem precisa ser chamado.</small></span>
          </label>
          <label class="care-posture ${rules.posture === 'pular' ? 'is-on' : ''}">
            <input type="radio" name="posture" value="pular" ${rules.posture === 'pular' ? 'checked' : ''}>
            <span><strong>Pular para a próxima data do cronograma</strong><small>A falta consome o mesversário; o Jaci já mostra a próxima data prevista, sem manter a consulta perdida em aberto.</small></span>
          </label>
        </div>
      </div>

      <div class="care-rule-block">
        <div class="care-rule-head">${icon('calendar')}<div><strong>Consulta realizada fora do cronograma</strong><span>O mesversário é o mesmo dia do mês da 1ª consulta: se foi dia 10, todo dia 10 é o marco. Uma consulta próxima desse dia mantém o ritmo; longe dele, a equipe escolhe o que fazer.</span></div></div>
        <div class="care-posture-list">
          <label class="care-posture ${(rules.outsidePolicy || 'ajustar') === 'ajustar' ? 'is-on' : ''}">
            <input type="radio" name="outsidePolicy" value="ajustar" ${(rules.outsidePolicy || 'ajustar') === 'ajustar' ? 'checked' : ''}>
            <span><strong>Mudar o mesversário para o novo dia</strong><small>Acima da tolerância, o dia da consulta realizada passa a ser o novo mesversário. Ex.: era dia 10, atendeu no dia 28; as próximas consultas passam para o dia 28.</small></span>
          </label>
          <label class="care-posture ${rules.outsidePolicy === 'manter' ? 'is-on' : ''}">
            <input type="radio" name="outsidePolicy" value="manter" ${rules.outsidePolicy === 'manter' ? 'checked' : ''}>
            <span><strong>Manter o mesversário e perguntar</strong><small>A consulta fora do intervalo fica como evento isolado e o Jaci pede a decisão da equipe na ficha, sem mudar o dia sozinho.</small></span>
          </label>
        </div>
        <label class="field care-alert-field"><span>Tolerância em dias (antes ou depois do mesversário)</span><input class="input" type="number" min="0" max="20" name="toleranceDays" value="${Number(rules.toleranceDays ?? 4)}"><span class="field-hint">Dentro da tolerância, a consulta conta como o marco e o mesversário não muda. Ex.: 4 dias mantém o dia 10 para quem foi do dia 6 ao 14.</span></label>
      </div>

      <div class="care-rule-block care-plan-block">
        <div class="care-rule-head">${icon(kind === 'gestante' ? 'heart-pulse' : 'baby')}<div><strong>${kind === 'gestante' ? 'Profissional previsto em cada fase' : 'Profissional previsto em cada visita'}</strong><span>${kind === 'gestante' ? 'A consulta é mensal até 32 semanas, quinzenal de 32 a 35 e semanal de 36 ao parto. M/E alterna médica e enfermeira a cada consulta.' : 'As consultas são mensais do 1º ao 9º mês e depois no 12º, 15º, 18º, 21º e 24º mês. O 5º e o 6º mês são da médica por causa da introdução alimentar; nos outros meses a alternância segue a regra da equipe.'}</span></div></div>
        <div class="care-plan-legend">
          <span><b class="care-role role-m">M</b> Médica</span>
          <span><b class="care-role role-e">E</b> Enfermeira</span>
          ${kind === 'gestante' ? '<span><b class="care-role role-me">M/E</b> Alterna a cada consulta</span>' : ''}
        </div>
        ${planBlock}
      </div>

      <div class="care-rule-block">
        <div class="care-rule-head">${icon('stethoscope')}<div><strong>Dias em que cada profissional atende</strong><span>O próximo dia mostrado na ficha respeita estes dias. Atendimentos por dia limitam a agenda.</span></div></div>
        <div class="care-prof-list">
          ${(rules.professionals || []).map((professional, index) => `<div class="care-prof-row" data-prof-row="${index}">
            <div class="care-prof-name"><strong>${esc(professional.name)}</strong><span>${esc(professional.role)}</span></div>
            <div class="care-day-row">
              ${WEEKDAYS_FULL.map((label, day) => `<label class="care-day ${professional.weekdays.includes(day) ? 'is-on' : ''}"><input type="checkbox" name="prof${index}days" value="${day}" ${professional.weekdays.includes(day) ? 'checked' : ''}><span>${label.slice(0, 3)}</span></label>`).join('')}
            </div>
            <label class="field care-slots-field"><span>Atendimentos por dia</span><input class="input" type="number" min="0" max="99" name="prof${index}slots" value="${Number(professional.slotsPerDay) > 0 ? Number(professional.slotsPerDay) : ''}" placeholder="Sem limite"><span class="field-hint">Em branco = sem limite.</span></label>
          </div>`).join('')}
        </div>
      </div>

      <div class="care-rules-foot">
        <span class="field-hint">As expectativas e a versão impressa são recalculadas ao salvar.</span>
        <button class="btn btn-primary" type="submit">${icon('save')}Salvar regras</button>
      </div>
    </form>
  </section>`;
}

function careDomicileRules(group, rules) {
  const slots = rules.slots && rules.slots.length ? rules.slots : [];
  const filled = slots.slice(0, 4);
  while (filled.length < 4) filled.push({ weekday: '', time: '', professional: '' });
  return `<section class="care-section">
    <div class="care-section-head"><div><h2>Complexidade e visitas da semana</h2><p>Critérios próprios do Visita em Dia. A complexidade define a frequência; os horários dizem quando a equipe consegue visitar.</p></div></div>
    <form class="care-rules-form" data-form="group-rules" data-group="${group.id}">
      <div class="care-rule-block">
        <div class="care-rule-head">${icon('heart-pulse')}<div><strong>Complexidade em atenção domiciliar</strong><span>Usada para priorizar e distribuir as visitas na semana.</span></div></div>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Código</th><th>Critério</th><th>Visitas por semana</th><th>Quando usar</th></tr></thead>
          <tbody>${(rules.complexity || []).map((item, index) => `<tr>
            <td><strong>${esc(item.code)}</strong></td>
            <td>${esc(item.label)}</td>
            <td><input class="input care-mini-input" type="number" min="1" max="7" name="complexity${index}" value="${item.visitsPerWeek}"></td>
            <td>${esc(item.detail)}</td>
          </tr>`).join('')}</tbody>
        </table></div>
      </div>

      <div class="care-rule-block">
        <div class="care-rule-head">${icon('calendar')}<div><strong>Horários fixos da semana</strong><span>De 1 a 4 horários, com o profissional responsável por cada um.</span></div></div>
        <div class="care-slot-list">
          ${filled.map((slot, index) => `<div class="care-slot-row" data-slot-row="${index}">
            <label class="field"><span>Dia</span><select class="select" name="slotWeekday${index}"><option value="">Sem horário</option>${WEEKDAYS_FULL.map((label, day) => `<option value="${day}" ${String(slot.weekday) === String(day) ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
            <label class="field"><span>Horário</span><input class="input" type="time" name="slotTime${index}" value="${slot.time || ''}"></label>
            <label class="field"><span>Profissional</span><select class="select" name="slotProfessional${index}">
              <option value="">A definir</option>
              ${teamProfessionalNames([slot.professional]).map(name => `<option value="${esc(name)}" ${slot.professional === name ? 'selected' : ''}>${esc(name)}</option>`).join('')}
            </select></label>
          </div>`).join('')}
        </div>
        <div class="field-hint">Horários vazios são ignorados. Para fazer visitas em dias alternados, troque o dia de cada horário.</div>
      </div>

      <div class="care-rules-foot">
        <span class="field-hint">A lista de domiciliados usa estes horários para montar a agenda da semana.</span>
        <button class="btn btn-primary" type="submit">${icon('save')}Salvar regras</button>
      </div>
    </form>
  </section>`;
}

function openGroupCarePdf(group, scope) {
  const kind = groupCareKind(group);
  const meta = CARE_PAGE_META[kind];
  const summary = groupCareSummary(group);
  const rules = ensureGroupRules(group);
  const chosenScope = scope === '30' ? '30' : 'all';
  const inNext30 = item => !item.paused && item.expected && item.expected <= addDays(TODAY, 30);
  const next30Count = summary.people.filter(inNext30).length;
  const items = chosenScope === '30' ? summary.people.filter(inNext30) : summary.people;
  const slots = kind === 'domicilio'
    ? (rules.slots || []).filter(slot => slot.weekday !== '' && slot.time)
    : [];
  const professionals = (rules.professionals || []).map(professional =>
    `${professional.name} (${professional.role}): ${professional.weekdays.map(day => WEEKDAYS_FULL[day]).join(', ')} • ${Number(professional.slotsPerDay) > 0 ? `${professional.slotsPerDay} por dia` : 'sem limite por dia'}`
  );
  const intervalText = kind === 'domicilio'
    ? (rules.complexity || []).map(item => `${item.code}: ${item.visitsPerWeek} visita${item.visitsPerWeek === 1 ? '' : 's'} por semana`).join(' • ')
    : (rules.intervals || []).map(item => `${item.label}: a cada ${item.days} dias`).join(' • ');
  /* A impressão orienta quem vai pegar vaga: atrasadas primeiro (as mais
     antigas no topo), depois as datas mais próximas e por fim as distantes.
     Pausadas e sem data ficam no fim, em ordem alfabética. */
  const ordered = items.slice().sort((a, b) => {
    const semData = item => item.paused || !item.expected;
    if (semData(a) !== semData(b)) return semData(a) ? 1 : -1;
    if (semData(a)) return String(a.person.name).localeCompare(String(b.person.name), 'pt-BR');
    return a.expected.localeCompare(b.expected);
  });
  const rows = ordered.map(item => {
    const person = item.person;
    const patient = person.patientId ? patientById(person.patientId) : null;
    const record = careRecord(person.patientId);
    const mother = kind === 'crianca' ? careMotherName(patient || { id: person.patientId }) : '';
    const dateCell = item.paused
      ? 'Pausado'
      : !item.expected
        ? 'A definir'
        : item.expected < TODAY
          ? '<strong class="pdf-late">ATRASADA</strong>'
          : fmtDateShort(item.expected);
    const professional = item.paused
      ? '—'
      : item.professional
        ? `${item.professionalLabel || 'Profissional'} • ${item.professional}`
        : item.professionalLabel || 'A definir';
    return `<tr>
      <td><strong>${esc(person.name)}</strong>${mother ? `<span class="pdf-mother">Mãe: ${esc(mother)}</span>` : ''}</td>
      <td>${patient ? esc(patient.cadastro) : '—'}</td>
      <td>${dateCell}</td>
      <td>${esc(professional)}</td>
      <td>${esc(record.note || '—')}</td>
    </tr>`;
  }).join('');
  showModal({
    title: `PDF interno — ${group.name}`,
    subtitle: 'Resumo de cuidado para imprimir e levar no atendimento. Documento interno, sem dados de contato.',
    size: 'modal-lg',
    body: `<div class="care-pdf-scope">
      <span>Imprimir:</span>
      <button class="btn btn-sm ${chosenScope === 'all' ? 'btn-primary' : 'btn-secondary'}" data-action="group-care-pdf" data-group="${group.id}" data-scope="all" type="button">Todos (${summary.people.length})</button>
      <button class="btn btn-sm ${chosenScope === '30' ? 'btn-primary' : 'btn-secondary'}" data-action="group-care-pdf" data-group="${group.id}" data-scope="30" type="button">Com expectativa nos próximos 30 dias (${next30Count})</button>
    </div>
    <div class="group-pdf-sheet" id="group-pdf-sheet">
      <header class="group-pdf-head">
        <div><span class="care-eyebrow">${esc(meta.eyebrow)}</span><h1>${esc(group.name)}</h1><p>${esc(group.description)}</p></div>
        <div class="group-pdf-stamp">Jaci<br><span>${fmtDate(TODAY)}</span></div>
      </header>
      <div class="group-pdf-stats">
        <span><strong>${items.length}</strong> pessoas nesta impressão</span>
        <span><strong>${summary.confirmed.length}</strong> na agenda confirmada</span>
        <span><strong>${summary.late}</strong> atrasadas</span>
        <span><strong>${summary.paused}</strong> pausadas</span>
      </div>
      <h2>Pessoas e expectativas</h2>
      <table class="table care-pdf-table">
        <thead><tr><th>Nome</th><th>Cadastro</th><th>Data esperada</th><th>Profissional</th><th>Observação</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="5">Nenhuma pessoa com expectativa nos próximos 30 dias.</td></tr>'}</tbody>
      </table>
      <h2>Agenda confirmada</h2>
      ${summary.confirmed.length ? `<table class="table"><thead><tr><th>Última</th><th>Data</th><th>Pessoa</th><th>Profissional</th><th>Observação</th></tr></thead><tbody>${summary.confirmed.map(item => `<tr><td>${item.lastDate ? fmtDateShort(item.lastDate) : '—'}</td><td>${fmtDateShort(item.date)}${item.time ? ` • ${fmtTime(item.time)}` : ''}</td><td>${esc(item.person.name)}</td><td>${esc(item.professional || '—')}</td><td>${esc(item.note || '—')}</td></tr>`).join('')}</tbody></table>` : '<p class="small muted">Nenhuma consulta agendada.</p>'}
      <h2>Regras usadas neste documento</h2>
      <p class="small"><strong>Intervalos:</strong> ${esc(intervalText || '—')}</p>
      ${professionals.length ? `<p class="small"><strong>Profissionais:</strong> ${esc(professionals.join(' • '))}</p>` : ''}
      ${slots.length ? `<p class="small"><strong>Horários da semana:</strong> ${esc(slots.map(slot => `${WEEKDAYS_FULL[slot.weekday]} ${fmtTime(slot.time)}${slot.professional ? ` — ${slot.professional}` : ''}`).join(' • '))}</p>` : ''}
      <p class="group-pdf-foot">Documento interno gerado pelo Jaci. Não substitui a ficha, o Acompanhamento de Consultas ou o Visita em Dia. Confira antes de compartilhar.</p>
    </div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>
      <button class="btn btn-primary" data-action="group-care-print" type="button">${icon('printer')}Imprimir ou salvar em PDF</button>`
  });
}

/* Impressões do Caderno de Cuidado: uma folha só com as expectativas
   automáticas dos próximos 30 dias e outra só com a agenda confirmada.
   Nada de regras nem de um documento interno misturado. */
function openGroupCarePrint(group, mode) {
  const kind = groupCareKind(group);
  const meta = CARE_PAGE_META[kind];
  const summary = groupCareSummary(group);
  const stamp = `<div class="group-pdf-stamp">Jaci<br><span>${fmtDate(TODAY)}</span></div>`;
  const foot = `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>
      <button class="btn btn-primary" data-action="group-care-print" type="button">${icon('printer')}Imprimir ou salvar em PDF</button>`;

  if (mode === 'agenda') {
    const items = summary.confirmed.filter(item => item.marked && item.date >= TODAY);
    const rows = items.map(item => `<tr>
      <td>${item.lastDate ? fmtDateShort(item.lastDate) : '—'}</td>
      <td><strong>${fmtDateShort(item.date)}</strong></td>
      <td>${item.time ? fmtTime(item.time) : '—'}</td>
      <td>${esc(item.person.name)}</td>
      <td>${esc(item.professional || '—')}${item.specialty ? `<span class="pdf-mother">${esc(item.specialty)}</span>` : ''}</td>
      <td>${esc(item.note || '—')}</td>
    </tr>`).join('');
    showModal({
      title: `Agenda confirmada — ${group.name}`,
      subtitle: 'Somente as consultas agendadas que fazem parte deste acompanhamento, de hoje em diante.',
      size: 'modal-lg',
      body: `<div class="group-pdf-sheet" id="group-pdf-sheet">
        <header class="group-pdf-head">
          <div><span class="care-eyebrow">${esc(meta.eyebrow)}</span><h1>Agenda confirmada</h1><p>${esc(group.name)}</p></div>
          ${stamp}
        </header>
        <div class="group-pdf-stats">
          <span><strong>${items.length}</strong> consulta${items.length === 1 ? '' : 's'} agendada${items.length === 1 ? '' : 's'}</span>
          <span><strong>${esc(meta.peopleLabel)}</strong> na lista</span>
        </div>
        ${rows ? `<table class="table care-pdf-table">
          <thead><tr><th>Última</th><th>Data</th><th>Horário</th><th>Pessoa</th><th>Profissional</th><th>Observação</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>` : '<p class="small muted">Nenhuma consulta confirmada de hoje em diante.</p>'}
        <p class="group-pdf-foot">Documento interno gerado pelo Jaci. A agenda confirmada vem do SISS; confira antes de compartilhar.</p>
      </div>`,
      foot
    });
    return;
  }

  /* Expectativas automáticas: o que a regra projeta até 30 dias à frente.
     Atrasadas continuam na folha, marcadas, porque são quem precisa de
     contato primeiro. Consultas confirmadas não entram aqui. */
  const limite = addDays(TODAY, 30);
  const items = summary.people
    .filter(item => !item.paused && item.expected && item.expected <= limite)
    .sort((a, b) => String(a.expected).localeCompare(String(b.expected)));
  const late = items.filter(item => item.expected < TODAY).length;
  const rows = items.map(item => {
    const person = item.person;
    const patient = person.patientId ? patientById(person.patientId) : null;
    const record = careRecord(person.patientId);
    const professional = item.professional
      ? `${item.professionalLabel || 'Profissional'} • ${item.professional}`
      : item.professionalLabel || 'A definir';
    const expected = item.expected < TODAY
      ? `<strong class="pdf-late">${fmtDateShort(item.expected)}</strong><span class="pdf-mother">atrasada</span>`
      : fmtDateShort(item.expected);
    return `<tr>
      <td><strong>${esc(person.name)}</strong></td>
      <td>${patient ? esc(patient.cadastro) : '—'}</td>
      <td>${expected}</td>
      <td>${esc(professional)}</td>
      <td>${esc(record.note || '—')}</td>
    </tr>`;
  }).join('');
  showModal({
    title: `Expectativas dos próximos 30 dias — ${group.name}`,
    subtitle: 'Somente as expectativas automáticas do Caderno de Cuidado. A agenda confirmada não entra nesta folha.',
    size: 'modal-lg',
    body: `<div class="group-pdf-sheet" id="group-pdf-sheet">
      <header class="group-pdf-head">
        <div><span class="care-eyebrow">${esc(meta.eyebrow)}</span><h1>Expectativas dos próximos 30 dias</h1><p>${esc(group.name)}</p></div>
        ${stamp}
      </header>
      <div class="group-pdf-stats">
        <span><strong>${items.length}</strong> expectativa${items.length === 1 ? '' : 's'} até ${fmtDateShort(limite)}</span>
        <span><strong>${late}</strong> atrasada${late === 1 ? '' : 's'}</span>
      </div>
      ${rows ? `<table class="table care-pdf-table">
        <thead><tr><th>Nome</th><th>Cadastro</th><th>Expectativa</th><th>Profissional indicado</th><th>Observação</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>` : '<p class="small muted">Nenhuma expectativa automática até 30 dias à frente.</p>'}
      <p class="group-pdf-foot">Documento interno gerado pelo Jaci. A expectativa é calculada pela regra do Caderno de Cuidado; a consulta confirmada prevalece. Confira antes de compartilhar.</p>
    </div>`,
    foot
  });
}

/* ---------- Avisos ---------- */

const CAMPAIGN_STATUS = {
  enviado: { icon: 'check-circle', cls: 'is-sent', label: 'Enviado', tone: 'green' },
  agendado: { icon: 'clock', cls: 'is-sending', label: 'Agendado', tone: 'amber' },
  enviando: { icon: 'send', cls: 'is-sending', label: 'Enviando', tone: 'amber' },
  rascunho: { icon: 'edit', cls: 'is-draft', label: 'Rascunho', tone: 'gray' },
  falha: { icon: 'alert-circle', cls: 'is-failed', label: 'Falhou', tone: 'red' }
};

function campaignRow(campaign) {
  const meta = CAMPAIGN_STATUS[campaign.status] || CAMPAIGN_STATUS.rascunho;
  return `<article class="campaign-row" data-campaign="${campaign.id}" role="button" tabindex="0">
    <span class="campaign-status ${meta.cls}">${icon(meta.icon)}</span>
    <div class="campaign-copy">
      <div class="campaign-title"><strong>${esc(campaign.title)}</strong>${tag(meta.label, meta.tone)}</div>
      <div class="campaign-meta">${tag(campaign.channel, 'blue')} ${tag(campaign.template, 'gray')} <span>${esc(campaign.detail)}</span></div>
      <div class="campaign-stats">
        <span><strong>${campaign.sent}</strong> de ${campaign.recipients} enviados</span>
        <span><strong>${campaign.responses}</strong> respostas</span>
        <span>${esc(campaign.audience)}</span>
      </div>
    </div>
    <div class="campaign-side">
      ${progressBar(campaign.progress, campaign.progress >= 100 ? '' : 'amber')}
      <small>${campaign.progress}%</small>
    </div>
  </article>`;
}
function campaignView() {
  const scheduled = CAMPAIGNS.filter(c => c.status === 'agendado' || c.status === 'enviando');
  return `<div class="comms-layout">
    <section class="card card-flush">
      <div class="card-head"><div><h2>Campanhas e avisos</h2><p>${CAMPAIGNS.length} campanhas • ${scheduled.length} em andamento</p></div><button class="btn btn-primary btn-sm" data-action="new-campaign" type="button">${icon('plus')}Novo aviso</button></div>
      <div class="campaign-list">${CAMPAIGNS.map(campaignRow).join('')}</div>
    </section>

    <aside class="comms-side">
      <section class="rail-card">
        <div class="rail-card-head"><div><h2>Canais</h2><p>Envio e backup</p></div>${tag('Envio manual', 'amber')}</div>
        <div class="rail-card-body stack">
          <div class="row-between"><span class="row">${icon('whatsapp')}<span class="small">WhatsApp</span></span><span class="status-line is-off"><span class="status-dot"></span>Link manual</span></div>
          <div class="row-between"><span class="row">${icon('cloud')}<span class="small">Google Drive</span></span><span class="status-line is-off"><span class="status-dot"></span>Não configurado</span></div>
          <div class="row-between"><span class="row">${icon('phone')}<span class="small">Telefone Chamador</span></span><span class="status-line is-off"><span class="status-dot"></span>Não configurado</span></div>
          <span class="tiny muted">O Jaci não mantém sessão de WhatsApp, cota de mensagens nem conta de nuvem.</span>
        </div>
      </section>

      <section class="rail-card">
        <div class="rail-card-head"><div><h2>Regras ativas</h2><p>Automação de lembretes</p></div><button class="section-link" data-action="comms-tab" data-tab="regras" type="button">Ver todas</button></div>
        <div class="rail-card-body">
          ${RULES.length ? RULES.slice(0, 4).map(rule => `<div class="rule-row">
            <span class="rule-copy"><strong>${esc(rule.title)}</strong><span>${esc(rule.channel)} • ${rule.on ? 'Ativa' : 'Desativada'}</span></span>
            <span class="status-line ${rule.on ? 'is-on' : 'is-off'}"><span class="status-dot"></span>${rule.on ? 'on' : 'off'}</span>
          </div>`).join('') : '<div class="note">Nenhuma automação configurada. O Jaci não liga lembretes sozinho.</div>'}
        </div>
      </section>

      <section class="rail-card">
        <div class="rail-card-head"><div><h2>Próximos envios</h2><p>Agendados</p></div></div>
        <div class="rail-card-body">
          ${CAMPAIGNS.length ? `<div class="mini-agenda">${CAMPAIGNS.slice(0, 3).map(campaign => `<div class="mini-item"><span class="mini-time">${esc(campaign.date || '—')}</span><span class="mini-dot" style="background:var(--amber)"></span><span class="mini-copy"><strong>${esc(campaign.title || 'Campanha')}</strong><span>${esc(campaign.status || '')}</span></span></div>`).join('')}</div>` : '<div class="note">Nenhum envio agendado neste computador.</div>'}
        </div>
      </section>
    </aside>
  </div>`;
}
function templatesView() {
  return `<div class="section-heading">
      <div><h2>Modelos de mensagem</h2><p>Textos padronizados com variáveis preenchidas pela ficha, pela agenda e pelo grupo.</p></div>
      <button class="btn btn-primary btn-sm" data-action="new-template" type="button">${icon('plus')}Novo modelo</button>
    </div>
    <div class="template-grid">
      ${TEMPLATES.map(template => `<article class="template-card">
        <div class="template-card-head"><h3>${esc(template.title)}</h3>${tag(template.tag, 'green')}</div>
        <p class="template-preview">${esc(template.text)}</p>
        <div class="variable-row">${template.variables.map(variable => `<span class="variable-chip">${esc(variable)}</span>`).join('')}</div>
        <div class="template-foot">
          <button class="btn btn-ghost btn-sm" data-action="template-use" data-template="${esc(template.text)}" type="button">${icon('send')}Usar</button>
          <button class="btn btn-secondary btn-sm" data-action="template-edit" data-template-id="${template.id}" type="button">${icon('edit')}Editar</button>
        </div>
      </article>`).join('')}
    </div>
    <div class="note" style="margin-top:1rem"><span class="strong">Variáveis seguras:</span> o Jaci só preenche nome, data, hora, local, profissional e grupo. Nenhum dado clínico é enviado por WhatsApp.</div>`;
}
function rulesView() {
  return `<div class="comms-layout">
    <section class="card card-flush">
      <div class="card-head"><div><h2>Regras de comunicação</h2><p>Quando e por que a equipe envia cada aviso</p></div>${tag('6 regras', 'gray')}</div>
      <div class="card-body">
        ${RULES.map(rule => `<div class="rule-row">
          <span class="stat-icon ${rule.on ? '' : 'clay'}" style="width:2rem;height:2rem">${icon(rule.on ? 'check-circle' : 'pause')}</span>
          <span class="rule-copy"><strong>${esc(rule.title)}</strong><span>${esc(rule.description)}</span></span>
          <label class="switch" title="${rule.on ? 'Desativar' : 'Ativar'} ${esc(rule.title)}">
            <input type="checkbox" data-rule="${rule.id}" ${rule.on ? 'checked' : ''}>
            <span class="switch-track"></span>
          </label>
        </div>`).join('')}
      </div>
    </section>
    <aside class="comms-side">
      <section class="rail-card">
        <div class="rail-card-head"><div><h2>Janela de envio</h2><p>Horário permitido</p></div></div>
        <div class="rail-card-body stack">
          <div class="row-between"><span class="small">Segunda a sexta</span><strong class="small">08h00 – 19h00</strong></div>
          <div class="row-between"><span class="small">Sábado</span><strong class="small">08h00 – 13h00</strong></div>
          <div class="row-between"><span class="small">Domingo</span><span class="tag tag-gray">Desativado</span></div>
          <div class="divider"></div>
          <p class="small muted">Fora da janela, as mensagens ficam na fila e são enviadas no próximo horário permitido.</p>
        </div>
      </section>
      <section class="rail-card">
        <div class="rail-card-head"><div><h2>Consentimento e privacidade</h2><p>Regra de ouro</p></div></div>
        <div class="rail-card-body">
          <div class="note">Somente pessoas com consentimento registrado recebem mensagens. O envio de dados clínicos por WhatsApp é bloqueado por padrão. Toda mensagem fica no registro de ações.</div>
        </div>
      </section>
      <section class="rail-card">
        <div class="rail-card-head"><div><h2>Contas conectadas</h2><p>WhatsApp Web</p></div></div>
        <div class="rail-card-body stack">
          <div class="note">Nenhuma conta fica conectada dentro do Jaci. As mensagens abrem no WhatsApp Web do seu navegador, com o texto pronto.</div>
          <button class="btn btn-secondary btn-sm btn-block" data-action="settings-tab" data-tab="comunicacao" type="button">Gerenciar canais ${icon('arrow-right')}</button>
        </div>
      </section>
    </aside>
  </div>`;
}
function filteredThreads() {
  const query = normalize(state.threadQuery || '');
  if (!query) return THREADS;
  return THREADS.filter(thread => normalize(`${thread.name} ${thread.preview}`).includes(query));
}
function threadList() {
  const threads = filteredThreads();
  return threads.length ? threads.map(thread => `<button class="thread-row ${state.threadId === thread.id ? 'is-active' : ''}" data-action="thread-select" data-thread="${thread.id}" type="button">
    ${avatar(thread.name)}
    <span class="thread-copy">
      <span class="thread-top"><strong>${esc(thread.name)}</strong><span>${esc(thread.time)}</span></span>
      <span class="thread-preview">${esc(thread.preview)}</span>
    </span>
    ${thread.unread ? `<span class="thread-unread">${thread.unread}</span>` : ''}
  </button>`).join('') : `<div class="list-empty">Nenhuma conversa encontrada.</div>`;
}
function conversationView() {
  const thread = threadById(state.threadId) || THREADS[0];
  if (thread && state.threadId !== thread.id) state.threadId = thread.id;
  const patient = thread && thread.patientId ? patientById(thread.patientId) : null;
  const group = thread && thread.groupId ? groupById(thread.groupId) : null;
  const threadTools = group
    ? `<div class="group-whatsapp-note">${icon('whatsapp')}<span><strong>Conversa de grupo é WhatsApp.</strong> O Jaci registra o histórico e envia para os participantes, com consentimento e dentro da janela de ${commsWindowLabel()}.</span></div>
      <div class="thread-tools">
        <button class="btn btn-primary btn-sm" data-action="group-message" data-group="${group.id}" type="button">${icon('whatsapp')}Preparar mensagem no WhatsApp</button>
        <button class="chip" data-action="group-message" data-group="${group.id}" type="button">${icon('users')}Lembrete de grupo</button>
      </div>`
    : `<form class="thread-composer" data-form="thread-reply" data-thread="${thread ? thread.id : ''}">
        <textarea name="message" placeholder="Escreva uma mensagem..." required></textarea>
        <button class="btn btn-primary" type="submit">${icon('send')}Enviar</button>
      </form>
      <div class="thread-tools">
        <button class="chip" data-action="template-insert" data-template="Olá! Sua consulta está confirmada. Qualquer dúvida, fale com a equipe." type="button">${icon('check')}Confirmar consulta</button>
        <button class="chip" data-action="template-insert" data-template="Olá! Podemos remarcar seu atendimento? Responda com o melhor dia e horário." type="button">${icon('calendar')}Remarcar</button>
        <button class="chip" data-action="template-insert" data-template="Lembrete: nosso encontro de grupo acontece amanhã. Sua presença é importante!" type="button">${icon('users')}Lembrete de grupo</button>
      </div>`;
  return `<div class="inbox-layout">
    <section class="card thread-list">
      <div class="thread-search"><input class="input" type="search" placeholder="Buscar conversa..." value="${esc(state.threadQuery || '')}" data-thread-search aria-label="Buscar conversa"></div>
      <div id="thread-list-body">${threadList()}</div>
    </section>

    <section class="card thread-view">
      ${thread ? `
        <div class="thread-head">
          ${avatar(thread.name)}
          <span class="thread-head-copy">
            <strong>${esc(thread.name)}</strong>
            <span>WhatsApp • ${group ? `${group.participants} participantes` : patient ? esc(patientCadastroLabel(patient)) : 'Contato da equipe'}</span>
          </span>
          ${patient ? `<button class="btn btn-secondary btn-sm" data-patient="${patient.id}" type="button">${icon('user')}Abrir ficha</button>` : ''}
          ${group ? `<button class="btn btn-secondary btn-sm" data-group="${group.id}" type="button">${icon('users')}Abrir grupo</button>` : ''}
        </div>
        <div class="thread-messages">${threadBubbles(thread)}</div>
        ${threadTools}
      ` : emptyState('message', 'Nenhuma conversa', 'Selecione uma conversa ao lado para começar.')}
    </section>
  </div>`;
}
function renderAvisos() {
  /* A página de Avisos passou a ser a central real do WhatsApp absorvida
     do Avisador: contas, cotas, envio, agendamentos, histórico e
     problemas. O conteúdo antigo de campanhas de demonstração não entra
     mais na tela; sem conta ou sem motor, a própria central explica o
     que falta. */
  if (typeof waRenderPage === 'function') return waRenderPage();
  return `<div class="page">${pageHeader({ eyebrow: 'Comunicação de cuidado', title: 'Avisos e conversas', description: 'O motor do WhatsApp não foi carregado.' })}<div class="note">Atualize o Jaci para usar as contas de WhatsApp.</div></div>`;
}