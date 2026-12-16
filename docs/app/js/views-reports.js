'use strict';

/* ============================================================
   Relatórios + Gestão + Configurações
   ============================================================ */

function realCompletePct() {
  if (state.largeBase && typeof LARGE_BASE_META !== 'undefined') {
    if (!LARGE_BASE_META.total) return null;
    const incomplete = Number(LARGE_BASE_META.incompletos || 0);
    return Math.round(((LARGE_BASE_META.total - incomplete) / LARGE_BASE_META.total) * 100);
  }
  return COMPLETE_PCT;
}
function completePctLabel() {
  const value = realCompletePct();
  return value === null ? '—' : `${value}%`;
}
let REPORTS_UI = { query: '', category: '' };

function repNorm(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}
function reportRow(report) {
  if (report.id === 'r13' && typeof dimReportSnapshot === 'function') report = dimReportSnapshot(report);
  const search = repNorm(`${report.title} ${report.description} ${report.category} ${report.tag} ${report.metricLabel}`);
  return `<button class="rep-row" data-report="${report.id}" data-rep-row data-category="${esc(report.category)}" data-search="${esc(search)}" type="button">
    <span class="report-icon ${report.tone}">${icon(report.icon)}</span>
    <span class="rep-row-copy"><strong>${esc(report.title)}</strong><span>${esc(report.description)}</span></span>
    <span class="rep-row-metric"><strong>${esc(report.metric)}</strong><span>${esc(report.metricLabel)}</span></span>
    <span class="rep-row-arrow">${icon('arrow-right')}</span>
  </button>`;
}
/* A busca e as categorias filtram só as linhas já desenhadas: nada é
   recalculado e a página não pisca. */
function reportsFilter() {
  const query = repNorm(REPORTS_UI.query);
  let shown = 0;
  document.querySelectorAll('[data-rep-row]').forEach(row => {
    const matchesQuery = !query || String(row.dataset.search || '').includes(query);
    const matchesCategory = !REPORTS_UI.category || row.dataset.category === REPORTS_UI.category;
    const visible = matchesQuery && matchesCategory;
    row.hidden = !visible;
    if (visible) shown += 1;
  });
  document.querySelectorAll('[data-rep-group]').forEach(group => {
    group.hidden = !group.querySelector('[data-rep-row]:not([hidden])');
  });
  document.querySelectorAll('[data-rep-chip]').forEach(chip => {
    chip.classList.toggle('is-active', (chip.dataset.category || '') === REPORTS_UI.category);
  });
  const empty = document.getElementById('rep-empty');
  if (empty) empty.hidden = shown > 0;
}
function reportsSearch(value) {
  REPORTS_UI.query = value;
  reportsFilter();
}
function reportsCategory(category) {
  REPORTS_UI.category = category || '';
  reportsFilter();
}

function renderRelatorios() {
  const stored = typeof SISS_ATENDIMENTOS_STORED !== 'undefined' && Array.isArray(SISS_ATENDIMENTOS_STORED) ? SISS_ATENDIMENTOS_STORED : [];
  const blocks = typeof AP !== 'undefined' && Array.isArray(AP.blocks) ? AP.blocks.length : 0;
  const appointments = typeof AP !== 'undefined' && Array.isArray(AP.appointments)
    ? AP.appointments.filter(item => item && item.status !== 'cancelled').length : 0;
  const siss = typeof sissReportsResumo === 'function' ? sissReportsResumo() : { baixados: 0, total: 0, ultimo: '' };
  const period = typeof terrReportState === 'function' ? terrReportState() : { from: '', to: '' };
  const periodLabel = period.from && period.to && typeof terrMonthLabel === 'function'
    ? `${terrMonthLabel(period.from)} a ${terrMonthLabel(period.to)}` : 'sem período escolhido';
  return `<div class="page reports-page">
    ${pageHeader({
      eyebrow: 'Dados que viram cuidado',
      title: 'Relatórios',
      description: 'Escolha o que quer ver. Os relatórios pesados são montados só quando você abre — a página não carrega tudo de uma vez.',
      actions: `<button class="btn btn-secondary" data-action="export-reports" type="button">${icon('download')}Exportar</button>`
    })}

    <div class="report-summary">
      <div class="summary-tile"><strong>${PATIENTS.length.toLocaleString('pt-BR')}</strong><span>cadastros na base</span></div>
      <div class="summary-tile"><strong>${completePctLabel()}</strong><span>base completa</span></div>
      <div class="summary-tile blue"><strong>${Object.keys(state.visitOutcomes || {}).length.toLocaleString('pt-BR')}</strong><span>marcações de visita</span></div>
      <div class="summary-tile amber"><strong>${(state.savedVisitDays || []).length.toLocaleString('pt-BR')}</strong><span>dias de visita salvos</span></div>
    </div>

    <section class="rep-hub" aria-label="Fontes de dados">
      <article class="rep-hub-card">
        <span class="report-icon green">${icon('calendar')}</span>
        <span class="rep-kicker">Agenda</span>
        <h2>Relatórios da agenda</h2>
        <p>Ocupação, filas, confirmações, fechamentos e produção da agenda própria. Sem blocos próprios, usa a agenda do SISS.</p>
        <div class="rep-hub-stats">
          <span><strong>${blocks}</strong> bloco${blocks === 1 ? '' : 's'}</span>
          <span><strong>${appointments.toLocaleString('pt-BR')}</strong> agendamento${appointments === 1 ? '' : 's'}</span>
        </div>
        <button class="btn btn-primary" data-action="open-agenda-reports" type="button">${icon('activity')}Abrir relatórios ${icon('arrow-right')}</button>
      </article>

      <article class="rep-hub-card">
        <span class="report-icon clay">${icon('map-pin')}</span>
        <span class="rep-kicker">Território</span>
        <h2>Território e produção</h2>
        <p>Medicina, enfermagem, técnicas/auxiliares, odontologia e E-multi (fisioterapia, nutrição, psicologia, assistência social e demais profissionais de nível superior) por unidade, área e microárea, com pirâmide etária.</p>
        <div class="rep-hub-stats">
          <span><strong>${stored.length.toLocaleString('pt-BR')}</strong> atendimento${stored.length === 1 ? '' : 's'}</span>
          <span>${esc(periodLabel)}</span>
        </div>
        ${stored.length
          ? `<button class="btn btn-primary" data-action="open-territory-reports" type="button">${icon('map')}Abrir território ${icon('arrow-right')}</button>`
          : `<button class="btn btn-primary" data-action="download-attendances" type="button">${icon('download')}Baixar atendimentos do SISS</button>`}
      </article>

      <article class="rep-hub-card">
        <span class="report-icon blue">${icon('cloud')}</span>
        <span class="rep-kicker">SissOnline</span>
        <h2>Relatórios baixados</h2>
        <p>O que já veio do SISS para este computador, com data, período e o tempo de cada leitura.</p>
        <div class="rep-hub-stats">
          <span><strong>${siss.baixados}/${siss.total}</strong> relatórios</span>
          <span>${siss.ultimo ? `último em ${esc(sissReportWhen(siss.ultimo))}` : 'nenhum ainda'}</span>
        </div>
        <button class="btn btn-secondary" data-action="siss-downloads" type="button">${icon('database')}Ver baixados ${icon('arrow-right')}</button>
      </article>
    </section>

    <section class="rep-library">
      <div class="rep-library-head">
        <div><span class="rep-kicker">Base local</span><h2>Relatórios da base</h2><p>${REPORTS.length} relatórios prontos. Cada linha abre o relatório com opção de imprimir e exportar.</p></div>
        <label class="rep-search">${icon('search')}<input class="input" id="rep-search" data-reports-search type="search" aria-label="Buscar relatório" placeholder="Buscar por nome, assunto ou categoria…" value="${esc(REPORTS_UI.query)}"></label>
      </div>
      <div class="rep-chips" role="group" aria-label="Filtrar por categoria">
        <button class="rep-chip${REPORTS_UI.category ? '' : ' is-active'}" data-action="reports-category" data-category="" data-rep-chip type="button">Todos</button>
        ${REPORT_CATEGORIES.map(category => `<button class="rep-chip${REPORTS_UI.category === category ? ' is-active' : ''}" data-action="reports-category" data-category="${esc(category)}" data-rep-chip type="button">${esc(category)}</button>`).join('')}
      </div>
      ${REPORT_CATEGORIES.map(category => {
        const reports = REPORTS.filter(report => report.category === category);
        if (!reports.length) return '';
        return `<div class="rep-group" data-rep-group>
          <div class="rep-group-head"><h3>${esc(category)}</h3><span>${reports.length} relatório${reports.length === 1 ? '' : 's'}</span></div>
          <div class="rep-rows">${reports.map(reportRow).join('')}</div>
        </div>`;
      }).join('')}
      <p class="rep-empty" id="rep-empty" hidden>Nenhum relatório encontrado com esse filtro.</p>
    </section>

    <div class="note" style="margin-top:1.2rem"><span class="strong">Uma base, muitos relatórios.</span> A Faxina, a produção de visitas, o acompanhamento de consultas e o dimensionamento usam os mesmos registros. Se um dado muda na ficha, todos os relatórios mudam junto.</div>
  </div>`;
}

/* ============================================================
   GESTÃO
   ============================================================ */

function managementCard({ iconName, tone = '', title, description, metric, metricLabel, progress = null, action, actionLabel }) {
  return `<article class="management-card">
    <div class="management-card-head">
      <span class="report-icon ${tone}">${icon(iconName)}</span>
      <div><h3>${esc(title)}</h3></div>
    </div>
    <p>${esc(description)}</p>
    <div class="management-stat"><span>${esc(metricLabel)}</span><strong>${esc(metric)}</strong></div>
    ${progress !== null ? progressBar(progress, tone === 'clay' ? 'clay' : tone === 'amber' ? 'amber' : tone === 'blue' ? 'blue' : '') : ''}
    <button class="btn btn-secondary btn-sm btn-block" data-action="${action}" type="button" ${action === 'report' ? 'data-report="r1"' : ''}>${esc(actionLabel)} ${icon('arrow-right')}</button>
  </article>`;
}
function renderGestao() {
  const source = typeof agendaEventSource === 'function' ? agendaEventSource() : EVENTS;
  const me = typeof currentProfessional === 'function' ? currentProfessional() : null;
  const myArea = me ? String(me.team || '').trim() : '';
  /* "Nesta semana" é a semana corrente de segunda a domingo. Antes o cartão
     somava toda a agenda guardada (até dois anos), por isso a média passava de
     200 compromissos mesmo com menos de 100 na semana. */
  const todayDay = weekdayOf(TODAY) || 0;
  const weekStart = addDays(TODAY, todayDay === 0 ? -6 : 1 - todayDay);
  const weekEnd = addDays(weekStart, 6);
  const countsOf = area => {
    const map = new Map();
    source.forEach(event => {
      if (!event.professional || !event.date) return;
      if (event.date < weekStart || event.date > weekEnd) return;
      /* A carga é da minha área: quem atende em outra área não entra aqui. */
      if (area && typeof professionalArea === 'function' && professionalArea(event.professional) !== area) return;
      /* Nomes com caixa ou acento diferente são a mesma pessoa. */
      const key = normalize(event.professional);
      if (!key) return;
      const current = map.get(key);
      if (current) current.value += 1;
      else map.set(key, { name: String(event.professional).trim(), value: 1 });
    });
    return map;
  };
  let counts = countsOf(myArea);
  let chartArea = myArea;
  /* Sem ninguém reconhecido na área (base de demonstração, por exemplo),
     a carga mostra todos para não ficar vazia. */
  if (!counts.size && myArea) { counts = countsOf(''); chartArea = ''; }
  const toneOf = name => {
    const key = normalize(name);
    const member = TEAM.find(item => normalize(item.name) === key);
    return member ? member.tone : 'green';
  };
  const load = [...counts.values()]
    .sort((a, b) => b.value - a.value)
    .slice(0, 6)
    .map(item => ({ name: item.name, value: item.value, tone: toneOf(item.name) }));
  const max = Math.max(1, ...load.map(item => item.value));
  const average = load.length ? (load.reduce((sum, item) => sum + item.value, 0) / load.length).toFixed(1).replace('.', ',') : '0,0';
  const realIncomplete = state.largeBase && typeof LARGE_BASE_META !== 'undefined' ? Number(LARGE_BASE_META.incompletos || 0) : 14;
  const realCritical = state.largeBase ? PATIENTS.filter(patient => patient.incomplete && !String(patient.cns || '').trim()).length : 5;
  const realMicroareas = new Set(PATIENTS.map(patient => String(patient.microarea || '').trim()).filter(value => value && value !== '00' && value !== '—')).size;
  const teamName = chartArea ? `Área ${chartArea}` : (state.largeBase ? 'Todas as áreas' : 'Equipe Verde');
  const dimDash = typeof dimDashboard === 'function' ? dimDashboard() : { has: false };
  const dimRatio = dimDash.has && dimDash.result.totalRequired > 0 ? dimDash.result.totalCurrent / dimDash.result.totalRequired : 0;
  const wisnMetric = dimDash.has ? dimPct(dimRatio) : '—';
  const wisnLabel = dimDash.has ? `Razão WISN • ${dimDash.result.totalBalance < 0 ? 'déficit' : 'saldo'} de ${dimFmt(Math.abs(dimDash.result.totalBalance), 1)}` : 'Dimensionamento não calculado';
  const wisnProgress = dimDash.has ? Math.max(0, Math.min(100, Math.round(dimRatio * 100))) : 0;
  const assignedPeople = PATIENTS.filter(patient => patient.team && patient.team !== 'Sem área').length;
  const coveragePct = PATIENTS.length ? Math.round((assignedPeople / PATIENTS.length) * 100) : 0;
  const realSources = [
    typeof LARGE_BASE_META !== 'undefined' && LARGE_BASE_META.total > 0,
    typeof TERRITORY !== 'undefined' && TERRITORY.length > 0,
    typeof SISS_AGENDA_EVENTS !== 'undefined' && SISS_AGENDA_EVENTS.length > 0,
    typeof GROUPS !== 'undefined' && GROUPS.length > 0
  ].filter(Boolean).length;
  const connectedIntegrations = state.largeBase
    ? [state.integrations.siss, state.integrations.arboviroses].filter(item => item && item.status === 'connected').length
    : 4;
  return `<div class="page">
    ${pageHeader({
      eyebrow: 'Gestão da equipe',
      title: 'Gestão e território',
      description: 'Dimensionamento, território, importações e sincronização. A operação da equipe sem sair do programa.',
      actions: `<button class="btn btn-secondary" data-action="export-management" type="button">${icon('download')}Exportar visão</button>`
    })}

    <div class="management-grid">
      ${managementCard({
        iconName: 'calculator', tone: 'purple', title: 'Dimensionamento da equipe',
        description: 'Cálculo WISN/WPSN por categoria, com necessidade e quadro atual.',
        metric: wisnMetric, metricLabel: wisnLabel, progress: wisnProgress,
        action: 'dimensionamento', actionLabel: 'Revisar dimensionamento'
      })}
      ${managementCard({
        iconName: 'map', tone: 'green', title: 'Território e microáreas',
        description: 'População, cobertura e distribuição por agente comunitário.',
        metric: PATIENTS.length.toLocaleString('pt-BR'), metricLabel: `pessoas • ${realMicroareas} microáreas • ${coveragePct}% com área`, progress: coveragePct,
        action: 'territory', actionLabel: 'Abrir território'
      })}
      ${managementCard({
        iconName: 'upload', tone: 'blue', title: 'Central de importações',
        description: 'BI, SissOnline, planilhas e histórico de ligações em um só fluxo.',
        metric: state.largeBase ? String(realSources) : '4', metricLabel: 'fontes com dados neste computador', progress: state.largeBase ? Math.round((realSources / 4) * 100) : 100,
        action: 'import-hub', actionLabel: 'Importar dados'
      })}
      ${managementCard({
        iconName: 'link', tone: 'amber', title: 'Integrações',
        description: 'SissOnline, WhatsApp, Arboviroses e Telefone Chamador.',
        metric: state.largeBase ? String(connectedIntegrations) : '4', metricLabel: 'sessões salvas • nenhuma credencial inventada', progress: state.largeBase ? Math.round((connectedIntegrations / 4) * 100) : 80,
        action: 'integrations', actionLabel: 'Gerenciar integrações'
      })}
      ${managementCard({
        iconName: 'refresh', tone: 'green', title: 'Fila de sincronização',
        description: 'Alterações locais que ainda não chegaram ao backup ou a outro dispositivo.',
        metric: '0', metricLabel: 'alterações pendentes • sem sincronização automática', progress: 0,
        action: 'sync-now', actionLabel: 'Sincronizar agora'
      })}
      ${managementCard({
        iconName: 'sparkles', tone: 'clay', title: 'Auditoria e Faxina',
        description: 'Inconsistências, duplicidades e campos obrigatórios da base local.',
        metric: realIncomplete.toLocaleString('pt-BR'), metricLabel: `inconsistências • ${realCritical.toLocaleString('pt-BR')} críticas`, progress: 35,
        action: 'open-faxina', actionLabel: 'Abrir Faxina'
      })}
    </div>

    <div class="grid-2" style="margin-top:1rem">
      <section class="card">
        <div class="card-head"><div><h2>Carga da equipe nesta semana</h2><p>Compromissos por profissional • ${fmtDateShort(weekStart)} a ${fmtDateShort(weekEnd)}</p></div>${tag(teamName, 'green')}</div>
        <div class="card-body">
          <div class="bar-chart">
            ${load.map(item => `<div class="bar-row">
              <span class="bar-label">${esc(item.name)}</span>
              <span class="bar-track"><span class="bar-fill ${item.tone}" style="width:${Math.round((item.value / max) * 100)}%"></span></span>
              <span class="bar-value">${item.value}</span>
            </div>`).join('')}
          </div>
          <div class="divider"></div>
          <div class="row-between small"><span class="muted">Média de compromissos por profissional</span><strong>${average}</strong></div>
        </div>
      </section>

      <section class="card">
        <div class="card-head"><div><h2>Últimas importações</h2><p>Histórico da central de dados</p></div><button class="section-link" data-action="import-hub" type="button">Ver todas</button></div>
        <div class="card-body" style="padding-top:.4rem">
          <div class="table-wrap">
            <table class="table">
              <thead><tr><th>Fonte</th><th>Operação</th><th>Registros</th><th>Status</th></tr></thead>
              <tbody>
                ${IMPORTS.length ? IMPORTS.map(item => `<tr>
                  <td class="strong">${esc(item.source)}</td>
                  <td>${esc(item.kind)}</td>
                  <td>${esc(item.count)}</td>
                  <td>${item.status === 'ok' ? tag('Concluído', 'green') : tag('Revisar', 'amber')}</td>
                </tr>`).join('') : `<tr><td colspan="4" class="muted small">Nenhuma importação registrada neste computador. A base real entra junto com o arquivo do SISS.</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>

    <div class="card card-pad" style="margin-top:1rem">
      <div class="row-between">
        <div class="row" style="align-items:flex-start">
          <span class="stat-icon blue">${icon('info')}</span>
          <div><strong style="display:block;font-size:.84rem">Tudo o que entra no Jaci é revisável</strong><span class="small muted">Importações do BI, do SissOnline e do Telefone Chamador passam por uma tela de conferência antes de alterar a base. A origem e o horário de cada registro ficam no log.</span></div>
        </div>
        <button class="btn btn-secondary btn-sm" data-action="integrations" type="button">Ver integrações ${icon('arrow-right')}</button>
      </div>
    </div>
  </div>`;
}

/* ============================================================
   CONFIGURAÇÕES
   ============================================================ */

function settingsRow(title, description, control) {
  return `<div class="settings-row">
    <div class="settings-label"><strong>${title}</strong><span>${description}</span></div>
    <div class="settings-value">${control}</div>
  </div>`;
}
function toggleSwitch(on, attribute) {
  return `<label class="switch"><input type="checkbox" ${attribute} ${on ? 'checked' : ''}><span class="switch-track"></span></label>`;
}
function field(label, name, value, type = 'text', span = false, attrs = '') {
  return `<label class="field ${span ? 'span-2' : ''}">
    <span>${label}</span>
    <input class="input input-block" type="${type}" name="${name}" value="${esc(value)}" ${attrs}>
  </label>`;
}
function settingsPerfil() {
  const me = typeof currentProfessional === 'function' ? currentProfessional() : null;
  const sissauto = state.integrations.sissauto || {};
  const siss = state.integrations.siss || {};
  /* Uma unidade só: a do Perfil. Se a instalação antiga guardou o rótulo do
     SissOnline, ele aparece como opção em vez de sumir. */
  const unidades = ARBO_UNIDADES.slice();
  if (sissauto.unidade && !unidades.includes(sissauto.unidade)) unidades.unshift(sissauto.unidade);
  if (!sissauto.unidade && siss.unit && !unidades.includes(siss.unit)) unidades.unshift(siss.unit);
  const unidadeAtual = sissauto.unidade || siss.unit || '';
  const meName = me ? String(me.name || '').trim() : '';
  const meRole = me ? String(me.role || '').trim() : '';
  const meShort = me ? String(me.short || 'Profissional').trim() : 'Profissional';
  const meArea = me && String(me.team || '').trim() ? String(me.team).trim() : '';
  const meMicro = me && String(me.microarea || '').trim() ? ` • microárea ${String(me.microarea).trim()}` : '';
  return `<div class="settings-content">
    <section class="settings-card">
      <div class="settings-card-head"><h2>Perfil do profissional</h2><p>Como você aparece na equipe, na agenda e no registro de ações.</p></div>
      <div class="settings-card-body">
        <div class="profile-head">
          ${avatar(meName, 'avatar-lg')}
          <div><h3>${esc(meName)}</h3><p>${esc(meRole)} • ${esc(meArea)}${esc(meMicro)}</p></div>
          ${tag(esc(meShort), 'green')}
        </div>
        <form class="form-grid" data-form="save-profile">
          ${field('Nome completo', 'name', meName)}
          ${field('Cargo', 'role', meRole)}
          ${field('Área do território', 'team', meArea, 'text', false, 'placeholder="Área da equipe (deixe em branco se atende a unidade inteira)"')}
          <label class="field">
            <span>Microárea</span>
            <input class="input input-block" type="text" name="microarea" value="${esc(me && me.microarea ? me.microarea : '')}" placeholder="Vem da planilha do território" autocomplete="off">
            <span class="field-hint">Vinculada à sua identidade pela planilha da equipe. Deixe em branco quando a planilha não aponta uma microárea da sua área.</span>
          </label>
          <label class="field">
            <span>Unidade</span>
            <select class="select input-block" name="unidade">
              <option value="">Escolha a unidade</option>
              ${unidades.map(unit => `<option value="${esc(unit)}" ${unidadeAtual === unit ? 'selected' : ''}>${esc(unit)}</option>`).join('')}
            </select>
            <span class="field-hint">Vale para o login do SissOnline e para o envio das visitas ao site oficial e às Arboviroses.</span>
          </label>
          ${field('Bairro de atendimento', 'bairro', sissauto.bairro, 'text', false, 'placeholder="Bairro usado no envio das visitas"')}
          <div class="span-2 note-box">${icon('info')}<span>O <strong>nome completo</strong> acima também é usado como agente no envio das visitas. Unidade, bairro e microárea ficam vinculados ao SissOnline e às Arboviroses; não é preciso preencher de novo em Integrações.</span></div>
          <div class="span-2 field-hint">Os números de WhatsApp da equipe ficam em Configurações → Comunicação → Contas e canais. O perfil não precisa de telefone nem e-mail pessoal.</div>
          <div class="span-2 settings-actions">
            <button class="btn btn-primary" type="submit">${icon('save')}Salvar perfil</button>
            <button class="btn btn-secondary" data-action="change-password" type="button">${icon('lock')}Alterar senha</button>
          </div>
        </form>
      </div>
    </section>
    <section class="settings-card">
      <div class="settings-card-head"><h2>Preferências de trabalho</h2><p>Ajustes que valem para este computador.</p></div>
      <div class="settings-card-body">
        ${settingsRow('Abrir no Hoje', 'Ao iniciar o programa, mostrar a fila de ações do dia.', toggleSwitch(true, 'data-setting="start-today"'))}
        ${settingsRow('Resumo diário', 'Receber um resumo com visitas, exames e pendências ao abrir o programa.', toggleSwitch(true, 'data-setting="daily-summary"'))}
        ${settingsRow('Sons e avisos', 'Tocar um som discreto quando uma mensagem ou confirmação chegar.', toggleSwitch(false, 'data-setting="sounds"'))}
      </div>
    </section>
  </div>`;
}
function settingsAgendaRules() {
  /* O nome do campo no formulário é curto (historyBefore) e a chave salva é
     a regra real (siss-history-months-before); o envio lê os nomes curtos. */
  const regra = (name, key, min, max) => {
    const valor = state.settings && state.settings[key] !== undefined ? Number(state.settings[key]) : PERIOD_RULE_DEFAULTS[key];
    return `<input class="input input-block" type="number" name="${name}" min="${min}" max="${max}" step="1" value="${Number.isFinite(valor) ? valor : PERIOD_RULE_DEFAULTS[key]}">`;
  };
  const historicoDe = typeof sissHistoryDaysBefore === 'function' ? addDays(TODAY, -sissHistoryDaysBefore()) : '';
  const historicoAte = typeof sissHistoryDaysAfter === 'function' ? addDays(TODAY, sissHistoryDaysAfter()) : '';
  const ativoDe = typeof sissActiveDaysBefore === 'function' ? addDays(TODAY, -sissActiveDaysBefore()) : '';
  const ativoAte = typeof sissActiveDaysAfter === 'function' ? addDays(TODAY, sissActiveDaysAfter()) : '';
  /* O rótulo fala da data mais antiga que está guardada de fato, não só do
     limite configurado: se a base ainda não chegou aos 12 meses, o cartão
     mostra o primeiro atendimento que existe. */
  const consultasDe = (() => {
    const guardados = (typeof SISS_ATENDIMENTOS_STORED !== 'undefined' && Array.isArray(SISS_ATENDIMENTOS_STORED))
      ? SISS_ATENDIMENTOS_STORED : [];
    let maisAntiga = '';
    guardados.forEach(item => {
      const data = String(item && item.date || '');
      if (/^\d{4}-\d{2}-\d{2}$/.test(data) && (!maisAntiga || data < maisAntiga)) maisAntiga = data;
    });
    if (maisAntiga) return maisAntiga;
    return typeof consultasWindowStart === 'function' ? consultasWindowStart(TODAY) : '';
  })();
  const pendente = state.settings && state.settings['siss-window-pending'];
  const pendenteTexto = pendente
    ? `A janela salva mudou para ${Number(pendente.before)} meses no passado e ${Number(pendente.after)} no futuro (antes eram ${Number(pendente.previous && pendente.previous.before) || 0} e ${Number(pendente.previous && pendente.previous.after) || 0}). Aplique agora para trazer só o período que ainda falta.`
    : 'O botão libera quando você salva uma janela maior que a anterior. Ele busca no SissOnline exatamente o período novo.';
  return `<div class="settings-content">
    <section class="settings-card">
      <div class="settings-card-head"><h2>Regras de período</h2><p>Todas as janelas de tempo do Jaci num lugar só, explícitas e editáveis.</p></div>
      <div class="settings-card-body">
        <form data-form="agenda-rules">
          <div class="form-section-head"><h3>Busca no SissOnline</h3><span>Quanto histórico o Jaci baixa e mantém</span></div>
          <div class="form-grid">
            <label class="field"><span>Meses no passado</span>${regra('historyBefore', 'siss-history-months-before', 1, 60)}<span class="field-hint">Padrão: 12 meses (um ano).</span></label>
            <label class="field"><span>Meses no futuro</span>${regra('historyAfter', 'siss-history-months-after', 0, 24)}<span class="field-hint">Padrão: 1 mês de agendamentos futuros.</span></label>
          </div>
          <p class="small muted" style="margin:.2rem 0 .9rem">Hoje isso equivale a ${esc(fmtDate(historicoDe))} até ${esc(fmtDate(historicoAte))}. A busca manual e a atualização diária usam esta janela; nada é apagado do que já está guardado.</p>

          <div class="divider"></div>
          <div class="form-section-head"><h3>Profissionais na Agenda</h3><span>Mesma janela curta usada nos filtros de Consultas</span></div>
          <div class="form-grid">
            <label class="field"><span>Dias antes de hoje</span>${regra('activeBefore', 'siss-active-days-before', 1, 365)}</label>
            <label class="field"><span>Dias depois de hoje</span>${regra('activeAfter', 'siss-active-days-after', 1, 365)}</label>
          </div>
          <p class="small muted" style="margin:.2rem 0 .9rem">Hoje isso equivale a ${esc(fmtDate(ativoDe))} até ${esc(fmtDate(ativoAte))}. Só entra na Agenda quem tem pelo menos um agendamento com paciente nessa janela; horário vago não conta.</p>

          <div class="divider"></div>
          <div class="form-section-head"><h3>Consultas — meses acompanhados</h3><span>Histórico que aparece em Organização → Consultas</span></div>
          <div class="form-grid">
            <label class="field"><span>Meses no histórico</span>${regra('consultasMonths', 'consultas-months', 1, 60)}<span class="field-hint">Padrão: 12 meses.</span></label>
            <label class="field"><span>Data mais antiga guardada</span><input class="input input-block" type="text" value="${esc(consultasDe ? fmtDate(consultasDe) : '—')}" disabled></label>
          </div>
          <p class="small muted" style="margin:.2rem 0 .9rem">Esta é a consulta mais antiga guardada neste computador. A lista de Consultas e os relatórios mostram apenas os últimos “Meses no histórico”; o que for mais antigo continua guardado, mas não aparece até você aumentar o período.</p>

          <div class="settings-actions">
            <button class="btn btn-primary" type="submit">${icon('save')}Salvar regras</button>
            <button class="btn btn-secondary" data-action="agenda-rules-apply-now" type="button"${pendente ? '' : ' disabled'} title="${esc(pendente ? 'Buscar no SissOnline o período novo' : 'Salve uma janela maior para liberar')}">${icon('refresh')}Aplicar agora</button>
            <button class="btn btn-secondary" data-action="agenda-rules-reset" type="button">${icon('refresh')}Restaurar padrões</button>
          </div>
          <p class="small muted" style="margin:.55rem 0 0">${esc(pendenteTexto)}</p>
        </form>
      </div>
    </section>
    <section class="settings-card">
      <div class="settings-card-head"><h2>Onde cada regra vale</h2><p>Resumo para conferir antes de mudar.</p></div>
      <div class="settings-card-body">
        ${settingsRow('Busca do SISS', `Agenda, Consultas, importações e relatórios • ${esc(fmtDate(historicoDe))} a ${esc(fmtDate(historicoAte))}`, tag('Explícita', 'green'))}
        ${settingsRow('Profissionais da Agenda', `Quem tem agenda entre ${esc(fmtDate(ativoDe))} e ${esc(fmtDate(ativoAte))}`, tag('Explícita', 'green'))}
        ${settingsRow('Meses monitorados', `Consultas a partir de ${esc(consultasDe ? fmtDate(consultasDe) : '—')}`, tag('Explícita', 'green'))}
      </div>
    </section>
  </div>`;
}

/* O botão "Aplicar agora" só fica ativo quando a janela salva ficou maior
   que a anterior. Ao clicar, dispara a mesma leitura completa do SISS usada
   pelo acompanhamento de consultas. */
function agendaRulesApplyNow() {
  const pendente = state.settings && state.settings['siss-window-pending'];
  if (!pendente) {
    toast('Salve primeiro uma janela maior que a anterior para liberar a busca.', 'error');
    return;
  }
  toast(`Buscando no SissOnline ${Number(pendente.before)} meses para trás e ${Number(pendente.after)} para frente…`);
  if (typeof consultaBuscarAtendimentos === 'function') consultaBuscarAtendimentos();
  else if (typeof openSissDownloads === 'function') openSissDownloads();
}

function settingsEquipe() {
  const dimDash = typeof dimDashboard === 'function' ? dimDashboard() : { has: false };
  const territoryMicros = new Set(TERRITORY.map(row => String(row.microarea || '').trim()).filter(Boolean));
  const memberLine = member => {
    const parts = [esc(member.role)];
    const team = teamLabel(member.team);
    /* Nome de equipe do SISS não é área do território: só mostra o que é área. */
    if (team && (!TERRITORY.length || isTerritoryArea(team))) parts.push(esc(team));
    if (hasMicroarea(member) && (!TERRITORY.length || territoryMicros.has(String(member.microarea).trim()))) parts.push(`microárea ${esc(member.microarea)}`);
    if (!hasAgenda(member)) parts.push('sem agenda');
    return parts.join(' • ');
  };
  const microareas = TERRITORY.length
    ? new Set(TERRITORY.map(row => String(row.microarea || '').trim()).filter(Boolean))
    : new Set(PATIENTS.map(patient => String(patient.microarea || '').trim()).filter(value => value && value !== '00' && value !== '—'));
  /* A equipe mostrada é a do profissional escolhido no primeiro acesso.
     Sem equipe definida, mostra a lista inteira. Também remove a repetição
     entre o profissional que sou eu e o mesmo nome que veio da base. */
  const me = typeof currentProfessional === 'function' ? currentProfessional() : null;
  const myTeam = me && String(me.team || '').trim() ? String(me.team).trim() : '';
  let teamMembers = TEAM.slice();
  if (myTeam) teamMembers = teamMembers.filter(member => String(member.team || '').trim() === myTeam);
  if (me) teamMembers.sort((a, b) => (b.id === me.id ? 1 : 0) - (a.id === me.id ? 1 : 0));
  const teamSeen = new Set();
  teamMembers = teamMembers.filter(member => {
    const key = [normalize(member.name), normalize(member.team), normalize(member.microarea)].join('|');
    if (teamSeen.has(key)) return false;
    teamSeen.add(key);
    return true;
  });
  return `<div class="settings-content">
    <section class="settings-card">
      <div class="settings-card-head"><h2>Equipe de saúde</h2><p>${myTeam ? `Profissionais da área ${esc(myTeam)}.` : 'Nem todo profissional tem agenda, equipe ou microárea. Cada um entra com o que tem.'}</p></div>
      <div class="settings-card-body">
        ${teamMembers.map(member => `<div class="settings-row">
          <div class="row" style="align-items:center;gap:.6rem">${avatar(member.name)}<div class="settings-label"><strong>${esc(member.name)}</strong><span>${memberLine(member)}</span></div></div>
          <div class="settings-value">${tag(member.short, member.tone)}<button class="icon-btn icon-btn-sm" data-action="edit-member" data-member="${esc(member.id)}" type="button" aria-label="Editar ${esc(member.name)}">${icon('edit')}</button><button class="icon-btn icon-btn-sm is-danger" data-action="remove-member" data-member="${esc(member.id)}" type="button" aria-label="Excluir ${esc(member.name)} da equipe">${icon('trash')}</button></div>
        </div>`).join('')}
        <div class="settings-actions">
          <button class="btn btn-primary btn-sm" data-action="add-member" type="button">${icon('plus')}Adicionar profissional</button>
        </div>
      </div>
    </section>
    <section class="settings-card">
      <div class="settings-card-head"><h2>Dimensionamento de enfermagem</h2><p>Razão WISN da equipe e necessidade estimada.</p></div>
      <div class="settings-card-body">
        ${dimDash.has
          ? `<div class="quality-top"><strong>${dimPct(dimDash.result.totalRequired > 0 ? dimDash.result.totalCurrent / dimDash.result.totalRequired : 0)}</strong><span>razão WISN • ${dimDash.result.totalBalance < 0 ? 'déficit' : 'saldo'} de ${dimFmt(Math.abs(dimDash.result.totalBalance), 1)}</span></div>
        ${progressBar(Math.max(0, Math.min(100, Math.round((dimDash.result.totalCurrent / Math.max(0.0001, dimDash.result.totalRequired)) * 100))), dimDash.result.totalBalance < 0 ? 'clay' : '')}
        <div class="quality-legend" style="margin-top:.4rem">${DIM_CATEGORIES.map(key => `<span>${esc(DIM_CAT_LABEL[key])} ${dimPct(dimDash.result[key].ratio)}</span>`).join('')}</div>`
          : `<div class="quality-top"><strong>—</strong><span>dimensionamento não calculado</span></div><p class="small muted">Abra o dimensionamento para informar unidade, produção e equipe.</p>`}
        <button class="btn btn-secondary btn-sm" data-action="dimensionamento" type="button" style="margin-top:.7rem">${icon('calculator')}Abrir cálculo completo</button>
      </div>
    </section>
    <section class="settings-card">
      <div class="settings-card-head"><h2>Unidade e território</h2><p>Dados da unidade usados em relatórios e cabeçalhos.</p></div>
      <div class="settings-card-body">
        ${settingsRow('Unidade', 'Clínica da Família II Almerinda Chaves Varjão — Jundiaí/SP', '<strong>CNES 976873</strong>')}
        ${settingsRow('Microáreas', `${microareas.size} microáreas no território • ${teamMembers.filter(hasMicroarea).length} profissionais vinculados`, '<button class="btn btn-ghost btn-sm" data-action="territory" type="button">Abrir território</button>')}
        ${settingsRow('Horário da unidade', esc(unitHours()), `<button class="btn btn-ghost btn-sm" data-action="unit-hours-edit" type="button">${icon('edit')}Editar</button>`)}
      </div>
    </section>
  </div>`;
}
function settingsAparencia() {
  return `<div class="settings-content">
    <section class="settings-card">
      <div class="settings-card-head"><h2>Tema</h2><p>Escolha como o Jaci aparece neste computador.</p></div>
      <div class="settings-card-body">
        <div class="theme-options">
          <button class="theme-option ${state.theme === 'light' ? 'is-active' : ''}" data-action="theme-set" data-theme="light" type="button">${icon('sun')}Claro</button>
          <button class="theme-option ${state.theme === 'dark' ? 'is-active' : ''}" data-action="theme-set" data-theme="dark" type="button">${icon('moon')}Escuro</button>
          <button class="theme-option ${state.theme === 'system' ? 'is-active' : ''}" data-action="theme-set" data-theme="system" type="button">${icon('grid')}Sistema</button>
        </div>
        <div class="divider"></div>
        <div class="row-between"><div class="settings-label"><strong>Reduzir animações</strong><span>Desativa transições e movimentos de interface.</span></div>${toggleSwitch(false, 'data-setting="reduce-motion"')}</div>
      </div>
    </section>
    <section class="settings-card">
      <div class="settings-card-head"><h2>Tipografia</h2><p>Conforto de leitura para o dia a dia e para o campo.</p></div>
      <div class="settings-card-body">
        <div class="row-between" style="margin-bottom:.7rem">
          <div class="settings-label"><strong>Estilo de leitura</strong><span>Quatro famílias: serifa editorial, direta, clássica e humanista.</span></div>
          <div class="segmented">
            <button class="${state.typeface === 'editorial' ? 'is-active' : ''}" data-action="typeface-set" data-typeface="editorial" type="button">Editorial</button>
            <button class="${state.typeface === 'direta' ? 'is-active' : ''}" data-action="typeface-set" data-typeface="direta" type="button">Direta</button>
            <button class="${state.typeface === 'classica' ? 'is-active' : ''}" data-action="typeface-set" data-typeface="classica" type="button">Clássica</button>
            <button class="${state.typeface === 'humanista' ? 'is-active' : ''}" data-action="typeface-set" data-typeface="humanista" type="button">Humanista</button>
          </div>
        </div>
        <div class="row-between" style="margin-bottom:.7rem">
          <div class="settings-label"><strong>Tamanho base</strong><span>Vale para o corpo, os títulos e as tabelas.</span></div>
          <div class="segmented">
            <button class="${state.font === 'sm' ? 'is-active' : ''}" data-action="font-set" data-font="sm" type="button">Pequeno</button>
            <button class="${state.font === 'md' ? 'is-active' : ''}" data-action="font-set" data-font="md" type="button">Médio</button>
            <button class="${state.font === 'lg' ? 'is-active' : ''}" data-action="font-set" data-font="lg" type="button">Grande</button>
            <button class="${state.font === 'xl' ? 'is-active' : ''}" data-action="font-set" data-font="xl" type="button">Muito grande</button>
          </div>
        </div>
        <div class="note-box" style="font-family:var(--serif);font-size:1.35rem;line-height:1.2">Cuidado que cabe no dia.</div>
        <p class="small muted" style="margin-top:.5rem">Editorial e Direta usam as fontes que acompanham o programa. Clássica e Humanista usam fontes do Windows, sempre disponíveis sem internet.</p>
        <div class="settings-actions">
          <button class="btn btn-secondary btn-sm" data-action="welcome-open" type="button">${icon('sparkles')}Rever apresentação inicial</button>
          <button class="btn btn-ghost btn-sm" data-action="terms-review" type="button">${icon('file-text')}Consultar termos aceitos</button>
        </div>
      </div>
    </section>
    <section class="settings-card">
      <div class="settings-card-head"><h2>Paleta de cores</h2><p>Cada conjunto muda a barra lateral, o fundo, os cartões e os detalhes de destaque. A barra de seis cores mostra o antes de aplicar.</p></div>
      <div class="settings-card-body">
        ${palettePickerHtml(state.palette)}
      </div>
    </section>
    <section class="settings-card">
      <div class="settings-card-head"><h2>Símbolo da marca</h2><p>Escolha o ícone da barra de título, do atalho de abertura e da barra de tarefas do Windows: o J do Jaci ou a mesma Lua do programa. O menu lateral continua sempre com a Lua.</p></div>
      <div class="settings-card-body">
        <div class="brand-options">
          <button class="brand-option ${state.brandIcon === 'j' ? 'is-active' : ''}" data-action="brand-icon-set" data-brand-icon="j" type="button">
            <span class="brand-option-art is-j">J</span>
            <strong>J do Jaci</strong>
          </button>
          <button class="brand-option ${state.brandIcon !== 'j' ? 'is-active' : ''}" data-action="brand-icon-set" data-brand-icon="lua" type="button">
            <span class="brand-option-art">${moonIconSvg(activeMoonStyle(), moonPhaseIndex(new Date()), 'preview-brand')}</span>
            <strong>Fase da Lua</strong>
          </button>
        </div>
      </div>
    </section>
    <section class="settings-card">
      <div class="settings-card-head"><h2>Ícone da marca</h2><p>A Lua continua mostrando a fase real do dia. Escolha o estilo do desenho.</p></div>
      <div class="settings-card-body">
        ${moonPickerHtml(currentMoonStyle())}
        <p class="small muted" style="margin:.55rem 0 0">${currentMoonStyle() === 'aleatorio' ? `Aleatório está ativo: hoje o Jaci usa o estilo ${esc((MOON_ICON_STYLES.find(item => item.id === activeMoonStyle()) || {}).label || '')} e troca sozinho a cada dia.` : 'O estilo escolhido fica fixo até você trocar.'}</p>
      </div>
    </section>
  </div>`;
}
function settingsComunicacao() {
  return `<div class="settings-content">
    <section class="settings-card">
      <div class="settings-card-head"><h2>Contas e canais</h2><p>WhatsApp, Google e Telefone Chamador.</p></div>
      <div class="settings-card-body">
        ${settingsRow('Conta Google', 'Nenhuma conta conectada • backup na nuvem não configurado', tag('Desconectada', 'gray'))}
        ${settingsRow('WhatsApp', 'Envio manual por link • nenhuma conta fica conectada no Jaci', tag('Manual', 'amber'))}
        ${settingsRow('Telefone Chamador', 'Não configurado neste computador', tag('Não configurado', 'gray'))}
        <div class="settings-actions">
          <button class="btn btn-secondary btn-sm" data-action="connect-google" type="button">${icon('link')}Gerenciar Google</button>
          <button class="btn btn-secondary btn-sm" data-action="whatsapp-accounts" type="button">${icon('whatsapp')}Gerenciar WhatsApp</button>
        </div>
      </div>
    </section>
    <section class="settings-card">
      <div class="settings-card-head"><h2>Preferências de envio</h2><p>Regras gerais de comunicação da equipe.</p></div>
      <div class="settings-card-body">
        ${settingsRow('Lembrete automático', 'Enviar 24 horas antes de consultas e exames.', toggleSwitch(true, 'data-setting="auto-reminder"'))}
        ${settingsRow('Confirmação de presença', 'Registrar a resposta na agenda e na ficha.', toggleSwitch(true, 'data-setting="confirm"'))}
        ${settingsRow('Aviso de grupo', 'Lembrar participantes um dia antes do encontro.', toggleSwitch(true, 'data-setting="group-notice"'))}
        ${settingsRow('Mensagens fora do horário', 'Deixar na fila até a próxima janela permitida.', toggleSwitch(true, 'data-setting="queue"'))}
        ${settingsRow('Janela de mensagens', `Enviar entre ${commsWindowLabel()}. Fora disso, a mensagem fica na fila.`, `<button class="btn btn-ghost btn-sm" data-action="comms-window-edit" type="button">${icon('edit')}Editar</button>`)}
      </div>
    </section>
    <section class="settings-card">
      <div class="settings-card-head"><h2>Modelos e limites</h2><p>Textos e cotas usados pelos avisos.</p></div>
      <div class="settings-card-body">
        ${settingsRow('Modelos de mensagem', '6 modelos ativos • variáveis seguras', '<button class="btn btn-ghost btn-sm" data-action="comms-tab" data-tab="modelos" type="button">Abrir modelos</button>')}
        ${settingsRow('Cota diária', '180 de 300 mensagens usadas hoje', progressBar(60, 'amber'))}
      </div>
    </section>
  </div>`;
}
function settingsSeguranca() {
  const hasPassword = Boolean(state.lockHash);
  const passwordActive = hasPassword && Boolean(state.settings['open-password']);
  const minutes = Number(state.settings.lockMinutes) || 0;
  const minuteOptions = [[0, 'Nunca'], [5, '5 minutos'], [10, '10 minutos'], [30, '30 minutos']];
  return `<div class="settings-content">
    <section class="settings-card">
      <div class="settings-card-head"><h2>Proteção do programa</h2><p>O Jaci é local. A proteção começa neste computador.</p></div>
      <div class="settings-card-body">
        ${settingsRow(
          'Senha de abertura',
          hasPassword
            ? (passwordActive
              ? 'Ativa: pede a senha de 4 caracteres toda vez que o programa é aberto.'
              : 'Senha definida, mas desativada. O programa abre direto.')
            : 'Desativada. Defina uma senha de 4 caracteres para poder ativar.',
          toggleSwitch(passwordActive, 'data-setting="open-password"')
        )}
        ${settingsRow(
          'Bloqueio por inatividade',
          passwordActive
            ? (minutes ? `Bloquear depois de ${minutes} minutos sem uso.` : 'Nunca bloquear sozinho; a senha só é pedida ao abrir.')
            : 'Disponível quando a senha de abertura estiver ativa.',
          `<select class="select" data-setting-select="lockMinutes"${passwordActive ? '' : ' disabled'}>${minuteOptions.map(([value, label]) => `<option value="${value}"${minutes === value ? ' selected' : ''}>${label}</option>`).join('')}</select>`
        )}
        <div class="settings-actions">
          <button class="btn btn-secondary btn-sm" data-action="change-password" type="button">${icon('lock')}${hasPassword ? 'Alterar senha de abertura' : 'Definir senha de abertura'}</button>
          ${hasPassword ? `<button class="btn btn-ghost btn-sm" data-action="remove-password" type="button">Remover senha</button>` : ''}
          <button class="btn btn-secondary btn-sm" data-action="backup-now" type="button">${icon('shield')}Revisar proteção</button>
        </div>
      </div>
    </section>
    <section class="settings-card">
      <div class="settings-card-head"><h2>Sessão e dispositivos</h2><p>Quem pode ver os dados deste computador.</p></div>
      <div class="settings-card-body">
        ${settingsRow('Sessão atual', `${esc((() => { const me = typeof currentProfessional === 'function' ? currentProfessional() : null; return me ? me.name : 'Profissional local'; })())} • neste computador`, tag('Ativa', 'green'))}
        ${settingsRow('Último acesso', 'Registrado apenas neste dispositivo', '<span class="small muted">sem sincronização</span>')}
        ${settingsRow('Cópia dos dados', 'Local, gerada por você • nuvem não configurada', tag('Manual', 'amber'))}
      </div>
    </section>
    <div class="note"><span class="strong">Privacidade por padrão:</span> nenhum dado clínico sai do computador sem uma ação sua. O Jaci não mantém conta de nuvem nem sincronização automática.</div>
  </div>`;
}
function settingsDados() {
  return `<div class="settings-content">
    <section class="settings-card">
      <div class="settings-card-head"><h2>Dados neste computador</h2><p>O banco local e os arquivos anexos.</p></div>
      <div class="settings-card-body">
        ${settingsRow('Pasta de dados', '<code class="small">C:\\Users\\Maycon\\AppData\\Local\\Jaci\\dados</code>', '<button class="btn btn-ghost btn-sm" data-action="export-data" type="button">Abrir pasta</button>')}
        ${settingsRow('Cópia local', 'Arquivo JSON só com o que foi produzido aqui: visitas conferidas, anotações, grupos, guias digitadas à mão e dimensionamentos.', '<span class="small muted">base do SISS fora</span>')}
        ${settingsRow('Última cópia', 'Nenhuma cópia gerada neste computador', tag('Pendente', 'gray'))}
        <div class="settings-actions">
          <button class="btn btn-primary btn-sm" data-action="backup-now" type="button">${icon('download')}Salvar cópia local</button>
          <button class="btn btn-secondary btn-sm" data-action="export-data" type="button">${icon('download')}Exportar produção</button>
          <button class="btn btn-secondary btn-sm" data-action="import-data" type="button">${icon('upload')}Importar arquivo</button>
        </div>
        <div class="note" style="margin-top:.75rem">${icon('shield')}<span><strong>O que não sai:</strong> cadastros, agenda, atendimentos e relatórios que vieram do SissOnline ou de outra fonte com login. A cópia leva apenas o trabalho feito por você neste computador.</span></div>
        ${(() => {
          const hasRealBase = typeof LARGE_BASE_META !== 'undefined' && LARGE_BASE_META.total > 0;
          if (!hasRealBase) return `<div class="field-hint" style="margin-top:.75rem">Base ativa: <strong>${PATIENTS.length.toLocaleString('pt-BR')}</strong> cadastros de demonstração. A base real do SISS fica neste computador e não acompanha o pacote instalado.</div>`;
          return `<div class="field-hint" style="margin-top:.75rem">Base ativa: <strong>${PATIENTS.length.toLocaleString('pt-BR')}</strong> cadastros reais do SISS local, unidos por CNS, CPF e nome + nascimento. Todos os endereços vêm dessa base; os cadastros de demonstração não aparecem aqui.</div>`;
        })()}
      </div>
    </section>
    <section class="settings-card">
      <div class="settings-card-head"><h2>Dados de trabalho</h2><p>Comece em branco, veja com dados fictícios ou use os dados do SISS.</p></div>
      <div class="settings-card-body">
        ${settingsRow('Modo atual', (() => {
          const mode = state.dataMode || 'siss';
          const labels = { empty: 'Em branco — sem agenda, cadastros ou dados fictícios', demo: 'Dados fictícios de demonstração', siss: 'Dados do SISS deste computador' };
          return esc(labels[mode] || labels.siss);
        })(), (() => {
          const mode = state.dataMode || 'siss';
          return mode === 'empty' ? tag('Em branco', 'gray') : mode === 'demo' ? tag('Demonstração', 'amber') : tag('SISS', 'green');
        })())}
        <div class="settings-actions">
          <button class="btn btn-secondary btn-sm" data-action="data-mode-set" data-mode="empty" type="button">${icon('folder')}Começar em branco</button>
          <button class="btn btn-secondary btn-sm" data-action="data-mode-set" data-mode="demo" type="button">${icon('sparkles')}Ver com dados fictícios</button>
          <button class="btn btn-primary btn-sm" data-action="data-mode-set" data-mode="siss" type="button">${icon('database')}Usar os dados do SISS</button>
        </div>
        <div class="field-hint" style="margin-top:.6rem">${(() => {
          const baixando = (typeof sissBaixando !== 'undefined' && sissBaixando) || (typeof state !== 'undefined' && state && (state.sissPlanoBusy || state.sissRefreshAllBusy));
          if (baixando) return 'Os arquivos e relatórios do SISS continuam sendo baixados; eles entram sozinhos assim que chegarem.';
          return 'Você pode escolher usar os dados do SISS mesmo sem a base baixada: o Jaci começa a baixar os arquivos e relatórios e entra com eles quando chegarem.';
        })()}</div>
        <div class="field-hint" style="margin-top:.6rem">Começar em branco interrompe a busca do SISS em andamento e esconde a agenda e os cadastros que vieram dele. O que já está guardado neste computador não é apagado; para apagar tudo, use a Zona de risco.</div>
      </div>
    </section>
    <section class="settings-card danger-zone">
      <div class="settings-card-head"><h2>Zona de risco</h2><p>Ações irreversíveis neste computador.</p></div>
      <div class="settings-card-body">
        ${settingsRow('Limpar dados do protótipo', 'Apaga tudo o que o Jaci guardou neste computador: preferências, nome e equipe, visitas, base de cadastros, agenda, relatórios e os acessos salvos do SissOnline (cartão, senha e desafio). Nada é apagado do SissOnline.', '<button class="btn btn-danger btn-sm" data-action="reset-demo" type="button">Limpar protótipo</button>')}
      </div>
    </section>
  </div>`;
}
function settingsRegistro() {
  const todas = typeof jaciDiagEntradas === 'function' ? jaciDiagEntradas() : [];
  const stats = typeof jaciDiagStats === 'function' ? jaciDiagStats() : { total: 0, erros24h: 0, avisos24h: 0, ultimaFalha: '' };
  const lista = todas.slice(0, 400);
  const nivelRotulo = { info: 'Info', aviso: 'Aviso', erro: 'Erro' };
  const detalheHtml = item => {
    const det = item.det && typeof item.det === 'object' ? item.det : null;
    if (!det || !Object.keys(det).length) return '';
    const linhas = Object.keys(det).map(chave => {
      const valor = det[chave];
      const texto = Array.isArray(valor) ? valor.join(' • ') : String(valor);
      if (!texto) return '';
      return `<div class="diag-det-line"><span class="diag-det-key">${esc(chave)}</span><span class="diag-det-value">${esc(texto)}</span></div>`;
    }).filter(Boolean).join('');
    if (!linhas) return '';
    return `<div class="diag-det-grid">${linhas}</div>`;
  };
  const linhasTabela = lista.map((item, indice) => {
    const detalhe = detalheHtml(item);
    const det = item.det && typeof item.det === 'object' ? item.det : null;
    const busca = jaciDiagNormalizar([
      item.msg,
      jaciDiagAreaRotulo(item.area),
      item.lvl,
      det ? Object.keys(det).map(chave => {
        const valor = det[chave];
        return `${chave} ${Array.isArray(valor) ? valor.join(' ') : valor}`;
      }).join(' ') : ''
    ].join(' '));
    const quando = jaciDiagDataHora(item.at, true);
    const duracao = item.ms ? `<span class="diag-ms">${esc(jaciDiagDuracao(item.ms))}</span>` : '';
    const id = `diag-det-${indice}`;
    const principal = `<tr class="diag-row is-${esc(item.lvl)}" data-diag-row="${esc(item.at)}" data-diag-lvl="${esc(item.lvl)}" data-diag-area="${esc(item.area)}" data-diag-busca="${esc(busca)}">
      <td class="diag-quando mono">${esc(quando)}</td>
      <td><span class="diag-nivel is-${esc(item.lvl)}">${esc(nivelRotulo[item.lvl] || item.lvl)}</span></td>
      <td>${tag(jaciDiagAreaRotulo(item.area), 'gray')}</td>
      <td class="diag-msg">${esc(item.msg)}${duracao}
        ${detalhe ? `<button class="diag-toggle" type="button" data-diag-toggle="${id}" aria-label="Ver detalhes técnicos">Detalhes</button>` : ''}
      </td>
    </tr>`;
    const extra = detalhe
      ? `<tr class="diag-det-row" data-diag-det id="${id}" hidden><td colspan="4">${detalhe}</td></tr>`
      : '';
    return principal + extra;
  }).join('');
  return `<div class="settings-content">
    <section class="settings-card">
      <div class="settings-card-head"><h2>Registro técnico</h2><p>O que o Jaci tentou fazer, o que voltou e por que algo falhou. Sem nomes, endereços, CNS, CPF, telefone nem conteúdo de arquivos.</p></div>
      <div class="settings-card-body">
        <div class="diag-resumo">
          <div class="diag-resumo-item"><span class="diag-resumo-label">Linhas guardadas</span><strong>${esc(String(stats.total))}</strong></div>
          <div class="diag-resumo-item is-erro"><span class="diag-resumo-label">Erros em 24 h</span><strong>${esc(String(stats.erros24h))}</strong></div>
          <div class="diag-resumo-item is-aviso"><span class="diag-resumo-label">Avisos em 24 h</span><strong>${esc(String(stats.avisos24h))}</strong></div>
          <div class="diag-resumo-item"><span class="diag-resumo-label">Última falha</span><strong>${esc(stats.ultimaFalha ? jaciDiagDataHora(stats.ultimaFalha) : 'nenhuma')}</strong></div>
        </div>
        <div class="diag-toolbar" data-diag-toolbar data-diag-nivel="todos">
          <div class="diag-niveis" role="group" aria-label="Filtrar por nível">
            <button class="diag-chip is-active" type="button" data-diag-nivel="todos" aria-pressed="true">Tudo</button>
            <button class="diag-chip" type="button" data-diag-nivel="erro" aria-pressed="false">Erros</button>
            <button class="diag-chip" type="button" data-diag-nivel="aviso" aria-pressed="false">Avisos</button>
            <button class="diag-chip" type="button" data-diag-nivel="info" aria-pressed="false">Info</button>
          </div>
          <div class="diag-filtros">
            <label class="diag-campo"><span>Área</span>
              <select data-diag-area class="select select-sm">
                <option value="todas">Todas</option>
                ${JACI_DIAG_AREAS.map(area => `<option value="${esc(area[0])}">${esc(area[1])}</option>`).join('')}
              </select>
            </label>
            <label class="diag-campo"><span>Período</span>
              <select data-diag-periodo class="select select-sm">
                <option value="hoje">Hoje</option>
                <option value="7" selected>7 dias</option>
                <option value="30">30 dias</option>
                <option value="tudo">Tudo</option>
              </select>
            </label>
            <label class="diag-campo diag-campo-busca"><span>Buscar</span>
              <input class="input input-block" type="search" data-diag-busca placeholder="código do relatório, mensagem, área…">
            </label>
            <button class="btn btn-ghost btn-sm" type="button" data-diag-resetar>${icon('refresh')}Limpar filtros</button>
          </div>
          <div class="diag-acoes">
            <button class="btn btn-secondary btn-sm" type="button" data-diag-copiar>${icon('copy')}Copiar</button>
            <button class="btn btn-secondary btn-sm" type="button" data-diag-salvar>${icon('download')}Salvar .txt</button>
            <button class="btn btn-secondary btn-sm" type="button" data-diag-atualizar>${icon('refresh')}Atualizar</button>
            <button class="btn btn-danger btn-sm" type="button" data-diag-limpar>Limpar registro</button>
          </div>
        </div>
        <div class="table-wrap diag-tabela-wrap">
          <table class="table diag-tabela">
            <thead><tr><th>Quando</th><th>Nível</th><th>Área</th><th>O que aconteceu</th></tr></thead>
            <tbody>
              ${linhasTabela || `<tr><td colspan="4" class="muted small">Nenhum registro técnico ainda. Ele começa a preencher na próxima abertura, na primeira carga do SISS e em cada envio.</td></tr>`}
            </tbody>
          </table>
          <p class="field-hint diag-vazio" data-diag-vazio hidden>Nenhuma linha corresponde aos filtros escolhidos.</p>
        </div>
        <div class="settings-actions">
          <span class="field-hint"><strong data-diag-visiveis>${lista.length} de ${lista.length}</strong> linhas visíveis${todas.length > lista.length ? ` • mostrando as ${lista.length} mais recentes de ${todas.length}` : ''} • este registro fica neste computador</span>
        </div>
      </div>
    </section>
    <section class="settings-card">
      <div class="settings-card-head"><h2>Quem fez o quê</h2><p>Ações de trabalho registradas neste computador, sem edição e sem exclusão.</p></div>
      <div class="settings-card-body">
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Quando</th><th>Quem</th><th>Ação</th><th>Área</th></tr></thead>
            <tbody>
              ${ACTION_LOG.length ? ACTION_LOG.map(item => `<tr><td class="mono">${esc(item.time)}</td><td class="strong">${esc(item.user)}</td><td>${esc(item.action)}</td><td>${tag(item.area, 'gray')}</td></tr>`).join('') : `<tr><td colspan="4" class="muted small">Nenhuma ação registrada ainda. O registro começa vazio e cresce com o uso deste computador.</td></tr>`}
            </tbody>
          </table>
        </div>
        <div class="settings-actions">
          <button class="btn btn-secondary btn-sm" data-action="export-log" type="button">${icon('download')}Exportar auditoria</button>
          <span class="field-hint">${ACTION_LOG.length} ${ACTION_LOG.length === 1 ? 'ação registrada' : 'ações registradas'} • mantido neste computador</span>
        </div>
      </div>
    </section>
  </div>`;
}
function settingsIntegracoes() {
  const siss = state.integrations.siss;
  const arbo = state.integrations.arboviroses;
  const sissauto = state.integrations.sissauto;
  const sissAccountsList = typeof sissAccounts === 'function' ? sissAccounts() : [];
  let sissSlot = state.sissAccountSlot === 'apoio' ? 'apoio' : 'principal';
  if (sissSlot === 'principal' && !sissAccountsList.some(account => account.slot === 'principal') && sissAccountsList.length) {
    sissSlot = sissAccountsList[0].slot;
  }
  const sissTwoAccounts = sissAccountsList.length >= 2;
  const sissHasSavedSlot = sissAccountsList.some(account => account.slot === sissSlot);
  const sissTeste = siss.accessTest;
  const sissTesteTexto = sissTeste && sissTeste.at
    ? ` • acesso conferido ${esc(fmtStamp(sissTeste.at))}`
    : '';
  const sissStatus = siss.status === 'connected'
    ? `<span class="credential-status">${icon('check-circle')}Conectado${sissTesteTexto}${siss.lastSync ? ` • última busca ${esc(siss.lastSync)}` : ''}</span>`
    : siss.status === 'preview'
      ? `<span class="credential-status is-pending">${icon('info')}Agenda local do SissOnline${siss.lastSync ? ` • ${esc(siss.lastSync)}` : ''}</span>`
      : siss.status === 'reachable'
        ? `<span class="credential-status is-pending">${icon('info')}Teste antigo: o site respondeu, mas o login não foi conferido. Use “Testar acesso”.</span>`
        : `<span class="credential-status is-pending">${icon('alert-circle')}Login não configurado neste computador</span>`;
  const arboStatus = arbo.status === 'connected'
    ? `<span class="credential-status">${icon('check-circle')}Sessão pronta${arbo.lastSync ? ` • última inserção ${esc(arbo.lastSync)}` : ''}</span>`
    : `<span class="credential-status is-pending">${icon('alert-circle')}Login ainda não configurado</span>`;
  return `<div class="settings-content">
    <section class="settings-card">
      <div class="settings-card-head"><h2>Como as integrações funcionam</h2><p>O Jaci guarda as credenciais e só usa a internet quando você pede.</p></div>
      <div class="settings-card-body">
        <div class="integration-settings-note">${icon('shield')}<span>O Jaci não guarda senha em texto. A sessão fica no navegador deste computador e o envio só acontece depois da sua confirmação.</span></div>
        <div class="settings-row">
          <div class="settings-label"><strong>Janela de envio</strong><span>Inserções e mensagens saem entre ${commsWindowLabel()}, com confirmação humana.</span></div>
          <div class="settings-value"><button class="btn btn-ghost btn-sm" data-action="comms-window-edit" type="button">${icon('edit')}Editar</button></div>
        </div>
        <div class="settings-row">
          <div class="settings-label"><strong>Central de importações</strong><span>Conferir o histórico do que entrou e do que foi enviado.</span></div>
          <div class="settings-value"><button class="btn btn-secondary btn-sm" data-action="import-hub" type="button">${icon('database')}Abrir central</button></div>
        </div>
        <div class="settings-row">
          <div class="settings-label"><strong>Relatórios baixados</strong><span>Quais relatórios do SISS já vieram, o período e quando.</span></div>
          <div class="settings-value"><button class="btn btn-ghost btn-sm" data-action="siss-downloads" type="button">${icon('download')}Ver lista</button></div>
        </div>
      </div>
    </section>

    ${typeof gsSettingsCardHtml === 'function' ? gsSettingsCardHtml() : ''}

    <section class="settings-card">
      <div class="settings-card-body">
        <div class="integration-settings-head">
          <span class="integration-settings-logo">${icon('link')}</span>
          <div class="integration-settings-copy">
            <h2>SissOnline — Acompanhamento de Consultas</h2>
            <p>Importa a agenda AG0005, as consultas realizadas, as faltas e a lista de visitas. É a mesma conta usada pelo Acompanha Digital ao enviar o relatório da Visita Domiciliar.</p>
            ${typeof SISS_VERIFIED !== 'undefined' ? `<p class="tiny muted">Envio real conferido em ${esc(SISS_VERIFIED.at)}: ficha ${esc(SISS_VERIFIED.ficha)} com ${SISS_VERIFIED.visits} visitas salvas no SissOnline.</p>` : ''}
          </div>
          <span class="shared-badge">${icon('layers')}${sissAccountsList.length || 1} login${(sissAccountsList.length || 1) === 1 ? '' : 's'}, 3 usos</span>
        </div>
        ${typeof sissAccountChipsHtml === 'function' ? sissAccountChipsHtml() : ''}
        ${sissTwoAccounts ? `<div class="integration-settings-note">${icon('lock')}<span><strong>Duas contas já estão salvas.</strong> Para cadastrar outra, apague uma das contas no cartão acima. Os campos ficam escondidos para não mostrar o que já está guardado.</span></div>` : `<form data-form="siss-settings" id="siss-settings-form" autocomplete="off">
          <input type="hidden" name="slot" value="${esc(sissSlot)}">
          <div class="integration-settings-form">
            <div class="span-2 siss-account-form-title">
              ${tag(sissSlot === 'apoio' ? 'Conta de apoio' : 'Conta principal', sissSlot === 'apoio' ? 'clay' : 'green')}
              <span class="tiny muted">${sissSlot === 'apoio' ? 'Usada quando a principal não vê um relatório. Máximo de duas contas.' : 'Usada no login do dia e no envio das visitas.'}${sissHasSavedSlot ? ' Conta já salva: preencha os três campos para substituir.' : ''}</span>
            </div>
            <label class="field">
              <span>Usuário SissOnline</span>
              <input class="input input-block" type="password" name="user" value="" inputmode="numeric" maxlength="11" data-mask="digits" data-siss-required autocomplete="off" spellcheck="false" placeholder="Número do cartão">
            </label>
            <label class="field">
              <span>Senha</span>
              <input class="input input-block" type="password" name="password" value="" inputmode="numeric" maxlength="20" data-mask="digits" data-siss-required autocomplete="new-password" spellcheck="false" placeholder="Somente números">
            </label>
            <label class="field span-2">
              <span>Desafio de acesso</span>
              <input class="input input-block" type="password" name="challenge" value="" placeholder="As 16 células do cartão" maxlength="300" data-siss-required autocomplete="off" spellcheck="false">
              <span class="field-hint">O desafio é o mapa fixo de 16 células do cartão e diferencia maiúsculas de minúsculas. Também vale o formato por célula, como <code>1:A=X, 1:B=…</code>. Fica salvo só neste computador e nunca aparece escrito.</span>
            </label>
          </div>
          <div class="integration-settings-actions">
            <button class="btn btn-primary btn-sm" type="submit" data-siss-save disabled>${icon('save')}Salvar ${sissSlot === 'apoio' ? 'conta de apoio' : 'credenciais'}</button>
            <button class="btn btn-secondary btn-sm" data-action="siss-test" type="button">${icon('refresh')}Testar acesso</button>
            <button class="btn btn-ghost btn-sm" data-action="siss-import" type="button">${icon('download')}Buscar agenda agora</button>
            <span class="spacer"></span>
            ${sissStatus}
          </div>
          <p class="field-hint" style="margin-top:.55rem">O teste entra de verdade no SissOnline e lê agenda, atendimentos, cadastros e procedimentos. Pode levar alguns minutos.</p>
        </form>`}
      </div>
    </section>

    <section class="settings-card">
      <div class="settings-card-body">
        <div class="integration-settings-head">
          <span class="integration-settings-logo clay">${icon('bug')}</span>
          <div class="integration-settings-copy">
            <h2>Arboviroses</h2>
            <p>Guarda o login do painel de Arboviroses. O Jaci monta o plano das visitas marcadas e abre o formulário oficial; você revisa e confirma o envio no site.</p>
          </div>
          <span class="shared-badge">${icon('alert-circle')}Envio não verificado</span>
        </div>
        ${arbo.configured ? `<div class="arboviroses-saved">
          <div class="settings-row">
            <div class="row" style="align-items:center;gap:.55rem">
              <span class="stat-icon clay">${icon('bug')}</span>
              <span class="settings-label"><strong>${esc(arbo.email || 'Login salvo')}</strong><span>Login único das Arboviroses</span></span>
            </div>
            <div class="settings-value"><span class="credential-status">${icon('check-circle')}Salvo neste computador</span></div>
          </div>
          <div class="integration-settings-actions">
            <button class="btn btn-primary btn-sm" data-action="arboviroses-test" type="button">${icon('refresh')}Testar login</button>
            <button class="btn btn-secondary btn-sm" data-action="arboviroses-open" type="button">${icon('external')}Abrir Arboviroses</button>
            <span class="spacer"></span>
            <button class="btn btn-ghost btn-sm" data-action="arboviroses-forget" type="button">${icon('trash')}Apagar credenciais</button>
          </div>
        </div>` : `<form data-form="arboviroses-settings" id="arboviroses-settings-form">
          <div class="integration-settings-form">
            <label class="field span-2">
              <span>Endereço do painel</span>
              <input class="input input-block" type="url" name="url" value="${esc(arbo.url)}" spellcheck="false" placeholder="https://script.google.com/macros/s/…/exec">
              <span class="field-hint">Endereço oficial do Google Apps Script da Secretaria de Saúde de Jundiaí.</span>
            </label>
            ${field('E-mail ou usuário', 'email', arbo.email, 'email', false, 'placeholder="nome@jundiai.sp.gov.br" autocomplete="username" spellcheck="false"')}
            ${field('Senha', 'password', arbo.passwordSaved ? '••••••••' : '', 'password')}
          </div>
          <div class="integration-settings-actions">
            <button class="btn btn-primary btn-sm" type="submit">${icon('save')}Salvar credenciais</button>
            <button class="btn btn-secondary btn-sm" data-action="arboviroses-test" type="button">${icon('refresh')}Testar login</button>
            <button class="btn btn-secondary btn-sm" data-action="arboviroses-open" type="button">${icon('external')}Abrir Arboviroses</button>
            <span class="spacer"></span>
            ${arboStatus}
          </div>
        </form>`}
        <div class="settings-card-body" style="padding:.35rem 0 0">
          <div class="modal-list" style="margin-top:.55rem">
            <div class="modal-list-item">${icon('lock')}<span><strong>1. Login.</strong> O Jaci abre a sessão com as credenciais salvas neste computador. A senha fica guardada só aqui.</span></div>
            <div class="modal-list-item">${icon('users')}<span><strong>2. As visitas que você marcou.</strong> O Jaci usa os endereços da conferência de visitas, com a situação de cada imóvel.</span></div>
            <div class="modal-list-item">${icon('check-circle')}<span><strong>3. Preenchimento e revisão.</strong> O Jaci prepara o formulário oficial; você revisa e confirma o envio. O envio real ainda não foi testado nesta versão.</span></div>
          </div>
          <details class="tech-details">
            <summary>${icon('wrench')}Caminho verificado no site oficial <span class="tiny muted">24/11/2026</span></summary>
            <div class="tech-list">
              <div class="tech-row"><strong>Login</strong><span>“Webmail JUNDIAI” em <code>jundiai.ssoone.com/GetLoginPage</code>; o domínio precisa ser <code>@jundiai.sp.gov.br</code>.</span></div>
              <div class="tech-row"><strong>Volta do Google</strong><span><code>google.com/a/jundiai.sp.gov.br/acs</code> → <code>accounts.google.com</code> → <code>script.google.com</code>.</span></div>
              <div class="tech-row"><strong>Formulário</strong><span>Não fica no topo: está no frame <code>userHtmlFrame</code>, dentro de <code>…-0lu-script.googleusercontent.com/userCodeAppPanel</code>.</span></div>
              <div class="tech-row"><strong>Campos</strong><span><code>#unidade</code> (37 opções), <code>#agente</code>, <code>#bairro</code>, <code>#rua</code>, <code>#numero</code>, <code>#complemento</code>, <code>#data</code> (<code>yyyy-mm-dd</code>) e rádios Trabalhado/Fechado/Recusa.</span></div>
              <div class="tech-row"><strong>Enviar</strong><span>O “Ok” é <code>alert</code>/<code>confirm</code> nativo, fora do DOM; depois o form limpa rua, número e rádios.</span></div>
              <div class="tech-row"><strong>Limite</strong><span>Uma casa por envio e sem exclusão no site: deduplicar moradores antes de enviar.</span></div>
            </div>
          </details>
          <div class="integration-settings-note">${icon('alert-triangle')}<span><strong>Sem login salvo, nada é inserido.</strong> O Jaci nunca envia dados clínicos sozinho. A extensão só age na aba oficial, com a sessão aberta por você. Para testar, use <strong>“Usar login de teste”</strong> com as credenciais de homologação fornecidas pela equipe e troque-as no uso real.</span></div>
        </div>
      </div>
    </section>

    <div class="note"><span class="strong">Privacidade das credenciais:</span> as senhas ficam salvas neste computador e não entram na cópia local do trabalho. Elas podem ser apagadas a qualquer momento em Integrações.</div>
  </div>`;
}
function renderConfig() {
  const tabs = [
    ['perfil', 'Perfil', 'user'],
    ['equipe', 'Equipe', 'users'],
    ['comunicacao', 'Comunicação', 'message'],
    ['integracoes', 'Integrações', 'link'],
    ['aparencia', 'Aparência', 'sun'],
    ['agenda', 'Períodos', 'calendar'],
    ['seguranca', 'Segurança', 'shield'],
    ['dados', 'Dados', 'database'],
    ['registro', 'Registro', 'file-text']
  ];
  let content = settingsPerfil();
  if (state.settingsTab === 'agenda') content = settingsAgendaRules();
  if (state.settingsTab === 'equipe') content = settingsEquipe();
  if (state.settingsTab === 'aparencia') content = settingsAparencia();
  if (state.settingsTab === 'comunicacao') content = settingsComunicacao();
  if (state.settingsTab === 'integracoes') content = settingsIntegracoes();
  if (state.settingsTab === 'seguranca') content = settingsSeguranca();
  if (state.settingsTab === 'dados') content = settingsDados();
  if (state.settingsTab === 'registro') content = settingsRegistro();

  return `<div class="page">
    ${pageHeader({
      eyebrow: 'Preferências do programa',
      title: 'Configurações',
      description: 'Tudo o que é da unidade, da equipe e deste computador. As preferências de aparência ficam salvas apenas neste dispositivo.',
      actions: `<span class="tag tag-green" style="padding:.45rem .7rem">${icon('shield')}Dados locais protegidos</span>`
    })}
    <div class="settings-layout">
      <nav class="settings-nav" aria-label="Seções das configurações">
        ${tabs.map(([value, label, iconName]) => `<button class="settings-nav-item ${state.settingsTab === value ? 'is-active' : ''}" data-action="settings-tab" data-tab="${value}" type="button">${icon(iconName)}${label}</button>`).join('')}
      </nav>
      ${content}
    </div>
  </div>`;
}
