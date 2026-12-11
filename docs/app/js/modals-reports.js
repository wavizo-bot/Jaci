'use strict';

/* ============================================================
   Relatórios, importações e visões de gestão
   ============================================================ */

function csvCell(value) {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}
function downloadFile(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
function reportCsv(report) {
  const lines = [report.columns.map(csvCell).join(';')];
  report.rows.forEach(row => lines.push(row.map(csvCell).join(';')));
  return `\ufeff${lines.join('\r\n')}`;
}
function reportPrintHtml(report) {
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(report.title)} — Jaci</title>
    <style>
      @media print {
        body { font-family: "Segoe UI", Arial, sans-serif; color: #24322b; margin: 34px; font-size: 12px; }
        h1 { font-family: Georgia, serif; font-size: 24px; margin: 0 0 4px; }
        .muted { color: #6b7a70; }
        .head { border-bottom: 2px solid #174a3a; padding-bottom: 12px; margin-bottom: 18px; }
        table { width: 100%; border-collapse: collapse; margin-top: 14px; }
        th { text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: .06em; color: #6b7a70; border-bottom: 1px solid #c9c4b7; padding: 7px 8px; }
        td { padding: 7px 8px; border-bottom: 1px solid #e2ded3; }
        .note { background: #f4efe3; border-radius: 8px; padding: 10px 12px; margin-top: 16px; color: #4d5b52; }
      }
    </style></head><body>
    <div class="head"><h1>${esc(report.title)}</h1><span class="muted">${esc(report.category)} • ${esc(report.metric)} ${esc(report.metricLabel)} • ${fmtDate(TODAY)}</span></div>
    <p>${esc(report.description)}</p>
    <table><thead><tr>${report.columns.map(column => `<th>${esc(column)}</th>`).join('')}</tr></thead>
    <tbody>${report.rows.map(row => `<tr>${row.map(cell => `<td>${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>
    ${report.note ? `<div class="note">${esc(report.note)}</div>` : ''}
    <p class="muted" style="margin-top:22px">Relatório gerado localmente pelo Jaci. Uso restrito à equipe de saúde.</p>
    </body></html>`;
}
let jaciPrintCleanupTimer = null;
let jaciPrintOpenTimer = null;
function jaciPrintHost() {
  try {
    const host = window.chrome && window.chrome.webview && window.chrome.webview.hostObjects
      ? window.chrome.webview.hostObjects.jaciHost : null;
    return host && typeof host.PrintNow === 'function' ? host : null;
  } catch { return null; }
}
function jaciPrintClear() {
  const root = document.getElementById('jaci-print-root');
  if (root) root.remove();
  document.querySelectorAll('[data-jaci-print-asset]').forEach(node => node.remove());
  document.documentElement.classList.remove('jaci-printing');
  if (jaciPrintCleanupTimer) {
    clearTimeout(jaciPrintCleanupTimer);
    jaciPrintCleanupTimer = null;
  }
  if (jaciPrintOpenTimer) {
    clearTimeout(jaciPrintOpenTimer);
    jaciPrintOpenTimer = null;
  }
}
function printHtmlDocument(title, html) {
  /* A folha pronta vira o único conteúdo imprimível da página. No app quem
     abre o diálogo é o host (CoreWebView2.ShowPrintUI); no navegador fica o
     window.print(). Assim a impressão não depende de window.print dentro do
     iframe nem imprime o menu e o resto da tela. */
  jaciPrintClear();
  let parsed = null;
  try { parsed = new DOMParser().parseFromString(html, 'text/html'); } catch { parsed = null; }
  if (parsed) {
    parsed.head.querySelectorAll('style, link[rel="stylesheet"]').forEach(node => {
      const copy = document.importNode(node, true);
      copy.setAttribute('data-jaci-print-asset', '1');
      document.head.appendChild(copy);
    });
  }
  const root = document.createElement('div');
  root.id = 'jaci-print-root';
  root.setAttribute('aria-hidden', 'true');
  root.setAttribute('data-print-title', title || 'Jaci');
  if (parsed && parsed.body) {
    /* importNode copia o nó; sem remover da origem o laço nunca termina. */
    Array.from(parsed.body.childNodes).forEach(node => {
      root.appendChild(document.importNode(node, true));
    });
  } else {
    root.innerHTML = html;
  }
  document.body.appendChild(root);
  document.documentElement.classList.add('jaci-printing');
  window.addEventListener('afterprint', jaciPrintClear, { once: true });
  /* O host gera o PDF da folha e abre no leitor padrão; o preview do
     WebView2 travava a página. O prazo maior dá tempo de gerar o arquivo. */
  jaciPrintCleanupTimer = setTimeout(jaciPrintClear, 30000);
  const abrir = () => {
    const host = jaciPrintHost();
    try {
      if (host) {
        Promise.resolve(host.PrintNow(title || 'Jaci'))
          .then(() => { if (typeof toast === 'function') toast('PDF gerado. Abrindo no leitor padrão…'); })
          .catch(() => window.print());
      } else window.print();
    } catch (error) {
      try { window.print(); } catch { toast('Não foi possível abrir a impressão.', 'error'); }
    }
  };
  /* Dá tempo de o styles.css local entrar antes de o preview ser gerado. */
  jaciPrintOpenTimer = setTimeout(abrir, 180);
}
function printReport(report) {
  printHtmlDocument(report.title, reportPrintHtml(report));
}
/* Relatórios produzidos aqui (agenda própria e território) são impressos a
   partir da própria seção da tela, sem precisar remontar os números. */
function reportSectionClone(selector) {
  const node = document.querySelector(selector);
  if (!node) return null;
  const clone = node.cloneNode(true);
  clone.querySelectorAll('button, input, select, datalist, .report-block-tools, .icon-btn, [data-action]').forEach(el => el.remove());
  return clone;
}
function openSectionModal(selector, title) {
  const clone = reportSectionClone(selector);
  if (!clone) { toast('Esse relatório ainda não tem conteúdo.', 'error'); return; }
  const label = title || 'Relatório';
  showModal({
    title: label,
    subtitle: 'Tela de leitura do relatório produzido neste computador.',
    size: 'modal-xl',
    body: `<div class="report-focus">${clone.innerHTML}</div>`,
    foot: `<button class="btn btn-secondary" data-action="print-section" data-target="${esc(selector)}" data-title="${esc(label)}" type="button">${icon('printer')}Imprimir</button>
      <span class="spacer"></span>
      <button class="btn btn-primary" data-action="close-modal" type="button">Fechar</button>`
  });
}
function printReportSection(selector, title) {
  const clone = reportSectionClone(selector);
  if (!clone) { toast('Esse relatório ainda não tem conteúdo.', 'error'); return; }
  const label = title || 'Relatório';
  const css = new URL('styles.css', location.href).href;
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(label)} — Jaci</title>
    <link rel="stylesheet" href="${css}">
    <style>
      @media print {
        body { background:#fff; color:#24322b; margin:28px; font-family:"Segoe UI",Arial,sans-serif; }
        .report-block-head, .report-block-kicker { display:none !important; }
        .card, .report-card { box-shadow:none; border:1px solid #d9d3c4; break-inside:avoid; }
        .btn, button { display:none !important; }
      }
    </style></head><body>
    <h1 style="font-family:Georgia,serif;font-size:22px;margin:0 0 4px">${esc(label)}</h1>
    <p style="color:#6b7a70;margin:0 0 16px">Jaci • relatório produzido neste computador • ${fmtDate(TODAY)}</p>
    <div class="report-focus">${clone.innerHTML}</div>
    <p style="color:#6b7a70;margin-top:22px;font-size:11px">Relatório gerado localmente pelo Jaci. Uso restrito à equipe de saúde.</p>
    </body></html>`;
  printHtmlDocument(label, html);
}

/* As telas pesadas (agenda e território) só são montadas no clique. A página
   de Relatórios fica leve e o custo vai para quem realmente abriu o bloco. */
function openAgendaReportsModal() {
  const html = typeof apReportsHtml === 'function' ? apReportsHtml() : '';
  if (!html) { toast('Ainda não há dados de agenda para montar os relatórios.', 'error'); return; }
  showModal({
    title: 'Relatórios da agenda',
    subtitle: 'Ocupação, filas, confirmações e produção — calculados agora.',
    size: 'modal-xl',
    body: `<div class="report-focus" id="report-modal-body">${html}</div>`,
    foot: `<button class="btn btn-secondary" data-action="print-section" data-target="#report-modal-body" data-title="Relatórios da agenda" type="button">${icon('printer')}Imprimir</button>
      <span class="spacer"></span>
      <button class="btn btn-primary" data-action="close-modal" type="button">Fechar</button>`
  });
}
function openTerritoryReportsModal() {
  const html = typeof territoryReportsHtml === 'function' ? territoryReportsHtml() : '';
  if (!html) { toast('Ainda não há atendimentos para montar o relatório de território.', 'error'); return; }
  showModal({
    title: 'Território e produção',
    subtitle: 'Atendimentos e diagnósticos por unidade, área e microárea.',
    size: 'modal-xl',
    body: `<div class="report-focus" id="report-modal-body">${html}</div>`,
    foot: `<button class="btn btn-secondary" data-action="print-section" data-target="#report-modal-body" data-title="Território e produção" type="button">${icon('printer')}Imprimir</button>
      <span class="spacer"></span>
      <button class="btn btn-primary" data-action="close-modal" type="button">Fechar</button>`
  });
}
function openReport(reportId) {
  if (reportId === 'r13') { navigate('dimensionamento'); return; }
  if (reportId === 'r3') { navigate('consultas'); return; }
  /* r1 (Auditoria) e r5 (Cadastros incompletos) levam à mesma Faxina, que
     lista os cadastros reais e o motivo exato de cada pendência. */
  if ((reportId === 'r1' || reportId === 'r5') && typeof openFaxina === 'function') { openFaxina(); return; }
  const report = REPORTS.find(item => item.id === reportId);
  if (!report) return;
  showModal({
    title: report.title,
    subtitle: `${report.category} • atualizado hoje às 08h40`,
    size: 'modal-xl',
    body: `<div class="report-view">
      <div class="report-view-head">
        <span class="report-icon ${report.tone}">${icon(report.icon)}</span>
        <div class="report-view-copy">
          <p>${esc(report.description)}</p>
          <div class="chip-row">${tag(report.tag, 'gray')}${tag(report.category, 'green')}${tag('Base local', 'blue')}</div>
        </div>
        <div class="report-view-metric"><strong>${esc(report.metric)}</strong><span>${esc(report.metricLabel)}</span></div>
      </div>
      <div class="report-summary">
        ${report.summary.map(item => `<div class="summary-tile ${item.tone === 'green' ? '' : item.tone}"><strong>${esc(item.value)}</strong><span>${esc(item.label)}</span></div>`).join('')}
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr>${report.columns.map(column => `<th>${esc(column)}</th>`).join('')}</tr></thead>
          <tbody>${report.rows.map(row => `<tr>${row.map((cell, index) => `<td class="${index === 0 ? 'strong' : ''}">${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody>
        </table>
      </div>
      ${report.note ? `<div class="note" style="margin-top:.8rem">${icon('info')} ${esc(report.note)}</div>` : ''}
      <div class="report-source">${icon('database')} Os números vêm da base local do Jaci. Nenhuma planilha paralela foi usada.</div>
    </div>`,
    foot: `<button class="btn btn-secondary" data-action="report-print" data-report="${report.id}" type="button">${icon('printer')}Imprimir</button>
      <button class="btn btn-secondary" data-action="report-export" data-report="${report.id}" type="button">${icon('download')}Exportar CSV</button>
      <span class="spacer"></span>
      <button class="btn btn-primary" data-action="close-modal" type="button">Fechar</button>`
  });
}

/* ---------- Central de importações ---------- */

function openImportHub() {
  const sources = [
    { id: 'bi', icon: 'database', tone: 'green', title: 'BI / e-SUS', detail: 'Cadastros, equipes e endereços', last: '23/11 às 18h02', status: 'Pronto' },
    { id: 'siss', icon: 'link', tone: 'blue', title: 'SissOnline', detail: 'Agenda de consultas e visitas', last: '24/11 às 08h40', status: 'Conectado' },
    { id: 'phone', icon: 'phone', tone: 'purple', title: 'Telefone Chamador', detail: 'Ligações e transcrições do Android', last: '21/11 às 09h15', status: 'Sincronizado' },
    { id: 'sheet', icon: 'upload', tone: 'amber', title: 'Planilha da equipe', detail: 'CSV ou XLSX com cadastros e listas', last: '20/11 às 16h44', status: 'Revisar' }
  ];
  showModal({
    title: 'Central de importações',
    subtitle: 'Tudo o que entra no Jaci passa por conferência antes de alterar a base.',
    size: 'modal-lg',
    body: `<div class="import-types">
      ${sources.map(source => `<button class="import-type" data-action="import-source" data-source="${source.id}" type="button">
        <span class="stat-icon ${source.tone}">${icon(source.icon)}</span>
        <span><strong>${esc(source.title)}</strong><span>${esc(source.detail)}</span><span class="tiny muted">Última: ${esc(source.last)} • ${esc(source.status)}</span></span>
      </button>`).join('')}
    </div>
    <div class="modal-section" style="margin-top:1rem">
      <h3>Como funciona</h3>
      <div class="modal-list">
        <div class="modal-list-item">${icon('check')}<span><strong>Conferência antes de aplicar.</strong> O Jaci mostra o que é novo, o que já existe e o que precisa de revisão.</span></div>
        <div class="modal-list-item">${icon('check')}<span><strong>Vinculação inteligente.</strong> CNS, CPF, nome e nascimento são comparados em conjunto para evitar duplicidade.</span></div>
        <div class="modal-list-item">${icon('check')}<span><strong>Origem registrada.</strong> Cada importação fica no log com data, fonte e quantidade de registros.</span></div>
      </div>
    </div>
    <div class="note">${icon('shield')} Nenhum arquivo sai deste computador. A importação é uma ação sua.</div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>
      <button class="btn btn-primary" data-action="import-source" data-source="bi" type="button">${icon('upload')}Começar pelo BI</button>`
  });
}
/* Importa a agenda disponível: pelo bridge do SissOnline, quando ele existe,
   ou pela prévia local já lida neste computador. Informa o período real. */
async function runSissAgendaImport(form) {
  const box = document.getElementById('siss-import-progress');
  const label = document.getElementById('siss-import-progress-text');
  const submit = document.querySelector('button[form="siss-form"]');
  const step = async message => {
    if (box) box.hidden = false;
    if (label) label.textContent = message;
    await new Promise(resolve => setTimeout(resolve, 320));
  };
  if (submit) submit.disabled = true;
  try {
    const from = String((form.querySelector('[name="from"]') || {}).value || addDays(TODAY, -SISS_HISTORY_DAYS_BEFORE));
    const to = String((form.querySelector('[name="to"]') || {}).value || addDays(TODAY, SISS_HISTORY_DAYS_AFTER));
    const saved = typeof sissAccessLoad === 'function' ? sissAccessLoad() : null;
    const user = String((form.querySelector('[name="user"]') || {}).value || (saved && saved.user) || '').trim();
    const passwordValue = String((form.querySelector('[name="password"]') || {}).value || (saved && saved.password) || '');
    const password = /^•+$/.test(passwordValue) ? '' : passwordValue;
    const challenge = String((form.querySelector('[name="challenge"]') || {}).value || (saved && saved.challenge) || '').trim();
    const picked = [...form.querySelectorAll('input[name="sissPro"]:checked')].map(input => input.value);
    const bridge = typeof sissNativeAvailable === 'function' && sissNativeAvailable();
    let events = [];
    let origin = '';
    let daily = null;

    if (bridge && user && password && challenge) {
      const toBr = iso => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
      await step('Entrando no SissOnline e lendo o relatório de agendamentos…');
      const resultado = await sissCapturarAgenda({
        user, password, challenge,
        from: toBr(from), to: toBr(to),
        onStep: step
      });
      const capture = resultado.capture;
      if (resultado.tentouOutro) {
        await step('A agenda foi lida com o acesso já salvo do Jaci.');
        if (typeof sissAccessSave === 'function') sissAccessSave(resultado.acesso);
      }
      await step('Ligando cada consulta ao cadastro pelo número do prontuário…');
      const applied = await applySissCapture(capture.text, { referenceDate: TODAY });
      if (!applied.ok) throw new Error(applied.error);
      events = parseSissCapture(capture.text).events;
      origin = 'siss';
      state.agendaSissPreview = true;
      await step('Comparando com a lista de profissionais conhecida…');
      daily = sissDailyCheck(true);
    }

    if (!events.length && typeof sissAgendaEvents === 'function' && sissAgendaEvents().length) {
      /* A equipe do território só traz o primeiro nome; aceitar o primeiro
         nome faz a escolha do histórico funcionar sem inventar sobrenome. */
      const pickedFirst = new Set(picked.map(name => String(name || '').trim().split(/\s+/)[0].toLowerCase()));
      const firstOf = value => String(value || '').trim().split(/\s+/)[0].toLowerCase();
      events = sissAgendaEvents().filter(event =>
        !event.espontanea && !event.atendimento &&
        event.date >= from && event.date <= to &&
        (!picked.length || picked.includes(event.professional) || pickedFirst.has(firstOf(event.professional)))
      );
      origin = events.length ? 'preview' : '';
    }
    if (!events.length) {
      await step('Nenhuma agenda disponível agora.');
      toast(bridge
        ? 'Configure o cartão, a senha e o desafio em Configurações → Integrações e tente de novo — ou cole o CSV do relatório em "Descobrir quem tem agenda".'
        : 'Nenhuma agenda para importar. Abra o SissOnline neste navegador, entre com o login e tente de novo.', 'error');
      if (box) box.hidden = true;
      if (submit) submit.disabled = false;
      return;
    }
    const selected = picked.length
      ? events.filter(event => picked.includes(event.professional) ||
          picked.some(name => String(name || '').split(/\s+/)[0].toLowerCase() ===
            String(event.professional || '').split(/\s+/)[0].toLowerCase()))
      : events;
    const linked = selected.filter(event => typeof agendaPatientForEvent === 'function' && agendaPatientForEvent(event)).length;
    await step('Salvando a agenda para uso offline…');
    if (typeof sissStoreMerge === 'function') await sissStoreMerge(selected);
    if (picked.length) state.agendaProfessionals = picked;
    state.agendaSissPreview = true;
    const dates = selected.map(event => event.date).filter(Boolean).sort();
    const coverage = dates.length && dates[0] !== dates[dates.length - 1]
      ? `${fmtDate(dates[0])} a ${fmtDate(dates[dates.length - 1])}`
      : (dates[0] ? fmtDate(dates[0]) : 'período informado');
    IMPORTS.unshift({
      date: stampNow(),
      source: origin === 'siss' ? 'SissOnline (ponte nativa)' : 'Prévia local do SissOnline',
      kind: 'Agenda de consultas',
      count: `${selected.length} eventos`,
      status: 'ok'
    });
    addLog('Sistema', `Importou ${selected.length} eventos de agenda (${coverage})`, 'Integrações');
    state.integrations.siss.lastSync = stampNow();
    state.integrations.siss.status = origin === 'siss' ? 'connected' : 'preview';
    state.integrations.siss.lastSource = origin === 'siss' ? 'SissOnline' : 'Prévia local';
    if (typeof sissReportRemember === 'function') {
      sissReportRemember('AG0005', { from, to, registros: selected.length, origem: origin === 'siss' ? 'SissOnline' : 'Prévia local' });
    }
    savePrefs();
    closeModal();
    render(true);
    const dailyNote = daily && (daily.news.length || daily.inactive.length)
      ? ` ${daily.news.length ? `${daily.news.length} profissional(is) novo(s) com agenda.` : ''}${daily.inactive.length ? ` ${daily.inactive.length} sem consultas há mais de ${SISS_INACTIVE_DAYS} dias.` : ''}`
      : '';
    toast(`${selected.length.toLocaleString('pt-BR')} consultas de ${coverage} na agenda${linked ? `; ${linked.toLocaleString('pt-BR')} ligadas a cadastros` : ''}.${dailyNote}`);
  } catch (error) {
    await step('A busca não terminou.');
    toast(`Não foi possível buscar agora: ${String(error && error.message || error).slice(0, 180)}`, 'error');
  } finally {
    if (submit) submit.disabled = false;
  }
}

function openSissImport() {
  const activePros = typeof agendaProfessionalsWithAppointments === 'function' ? agendaProfessionalsWithAppointments() : [];
  const inactivePros = typeof agendaProfessionalsWithoutAppointments === 'function' ? agendaProfessionalsWithoutAppointments() : [];
  const agendaMeta = typeof agendaRealMeta === 'function' ? agendaRealMeta() : null;
  const agendaWindowLabel = agendaMeta
    ? `${fmtDateShort(agendaMeta.windowFrom)} a ${fmtDateShort(agendaMeta.windowTo)}`
    : '';
  const activeCount = activePros.filter(pro => pro.appointments > 0).length;
  const proItem = pro => `<label class="check-item check-item-stack">
    <input type="checkbox" name="sissPro" value="${esc(pro.name)}" ${state.agendaProfessionals.includes(pro.name) ? 'checked' : ''}>
    <span class="check-box">${icon('check')}</span>
    <span><strong>${esc(pro.name)}</strong><span class="tiny muted">${esc(specialtyLabel(pro.specialty || pro.role) || 'Sem especialidade informada')} • ${esc(teamLabel(pro.team) || 'Sem área')}${pro.appointments ? ` • ${pro.appointments} agendamento${pro.appointments === 1 ? '' : 's'} na janela` : ''}</span></span>
  </label>`;
  const access = typeof sissAccessLoad === 'function' ? sissAccessLoad() : null;
  const principalSaved = Boolean(access && access.user) || Boolean(typeof sissAccountRead === 'function' && (sissAccountRead('principal') || {}).user);
  const apoioSaved = Boolean(typeof sissAccountRead === 'function' && (sissAccountRead('apoio') || {}).user);
  const savedLabel = principalSaved && apoioSaved ? 'contas Principal e de Apoio' : principalSaved ? 'conta Principal' : apoioSaved ? 'conta de Apoio' : '';
  const autoRefresh = Boolean(state.settings && state.settings.sissAutoRefresh);
  const historicoMeses = typeof periodRuleNumber === 'function'
    ? Math.max(1, Math.round(periodRuleNumber('siss-history-months-before'))) : 12;
  const futuroMeses = typeof periodRuleNumber === 'function'
    ? Math.max(0, Math.round(periodRuleNumber('siss-history-months-after'))) : 1;
  showModal({
    title: 'SissOnline — buscar agenda',
    subtitle: 'A conexão só acontece quando você pede. Depois, a agenda fica disponível offline.',
    size: 'modal-lg',
    body: `<form class="form-stack" data-form="siss-import" id="siss-form">
      <div class="integration-settings-note">${savedLabel
        ? `${icon('lock')}<span><strong>Acesso salvo neste computador:</strong> ${esc(savedLabel)}. A busca usa esse acesso; para trocar a conta, a senha ou o desafio, abra <strong>Configurações → Integrações</strong>.</span>`
        : `${icon('alert-circle')}<span><strong>O SissOnline ainda não tem acesso salvo.</strong> Abra <strong>Configurações → Integrações</strong>, informe cartão, senha e desafio, e volte aqui para buscar.</span>`}</div>
      <div class="onboarding-inline-actions" style="margin:-.2rem 0 .6rem">
        <button class="btn btn-ghost btn-sm" data-action="siss-settings" type="button">${icon('settings')}Abrir Configurações → Integrações</button>
      </div>
      <div class="form-grid">
        ${fieldBox('Data inicial', 'from', addDays(TODAY, -SISS_HISTORY_DAYS_BEFORE), 'date')}
        ${fieldBox('Data final', 'to', addDays(TODAY, SISS_HISTORY_DAYS_AFTER), 'date')}
        <label class="field span-2">
          <span>Unidade</span>
          <input class="input input-block" type="text" value="${esc(state.integrations.siss.unit || 'Defina no Perfil')}" readonly aria-readonly="true" title="A unidade do login fica no Perfil">
          <span class="field-hint">A unidade do login fica no Perfil, junto com o nome completo e o bairro de atendimento.</span>
        </label>
      </div>
      <div class="integration-settings-note">${icon('lock')}<span>No Jaci instalado, a busca usa o <strong>mesmo capturador do Acompanhamento de Consultas</strong>. O cartão, a senha e o desafio ficam <strong>salvos só neste computador</strong> em Configurações → Integrações. No navegador de prévia, a leitura do PEC é bloqueada — nesse caso use o CSV mais abaixo.</span></div>
      <label class="check-item"><input type="checkbox" data-siss-auto-refresh ${autoRefresh ? 'checked' : ''}><span class="check-box">${icon('check')}</span><span><strong>Manter atualizado</strong><span class="tiny muted">Buscar a agenda sozinho na primeira abertura do dia, usando o acesso salvo. Só funciona no Jaci instalado.</span></span></label>
      <div class="form-section">
        <div class="form-section-head"><h3>O que buscar</h3><span>Histórico padrão: ${historicoMeses} ${historicoMeses === 1 ? 'mês' : 'meses'} atrás até ${futuroMeses} ${futuroMeses === 1 ? 'mês' : 'meses'} à frente</span></div>
        <div class="check-grid">
          ${checkItem('operation', 'agenda', 'Agenda de consultas e exames', true)}
          ${checkItem('operation', 'visits', 'Lista de visitas realizadas', false)}
          ${checkItem('operation', 'absences', 'Faltas e cancelamentos', false)}
        </div>
        <p class="tiny muted" style="margin:.4rem 0 0">A busca manual traz o histórico de ${historicoMeses} ${historicoMeses === 1 ? 'mês' : 'meses'} e mantém os meses já guardados. A verificação diária usa só a janela de 30 dias e marca quem entrou na agenda e quem está sem consultas há mais de 45 dias.</p>
      </div>
      <div class="form-section">
        <div class="form-section-head"><h3>Agenda do SISS — quem tem agendamento</h3><span>${activeCount} ${activeCount === 1 ? 'profissional' : 'profissionais'} com agenda${agendaWindowLabel ? ` entre ${agendaWindowLabel}` : ''}</span></div>
        <div class="note tiny">${icon('info')} Entram na Agenda apenas os profissionais com pelo menos um agendamento com paciente na janela de 30 dias antes e 30 dias depois de hoje. Horário vago (NÃO REALIZADO) não conta.</div>
        <div class="check-grid">
          ${activePros.map(proItem).join('')}
        </div>
        ${inactivePros.length ? `<details class="siss-pro-more">
          <summary>Histórico — ${inactivePros.length} sem agendamento na janela</summary>
          <p class="tiny muted">Estes não aparecem na Agenda. Marque quem quiser para buscar atendimentos, faltas e cancelamentos dos últimos ${historicoMeses} ${historicoMeses === 1 ? 'mês' : 'meses'} — inclusive de quem já saiu da unidade.</p>
          <div class="check-grid">${inactivePros.map(proItem).join('')}</div>
        </details>` : ''}
      </div>
      <div class="form-section">
        <div class="form-section-head"><h3>Descobrir quem tem agenda</h3><span>A partir do relatório do SissOnline</span></div>
        <p class="tiny muted">No SissOnline, abra <strong>AGENDA — RELATÓRIO DE AGENDAMENTOS</strong> com <strong>Profissional: TODOS</strong> e o período de 30 dias antes a 30 dias depois de hoje. Exporte em CSV e cole abaixo: o Jaci conta só agendamento com paciente e ignora horário vago.</p>
        <textarea class="input input-block" id="siss-discovery-text" rows="4" spellcheck="false" placeholder="Cole aqui o CSV ou o texto do relatório de agendamentos…"></textarea>
        <div class="form-row" style="margin-top:.5rem; align-items:center; gap:.6rem">
          <button class="btn btn-secondary btn-sm" type="button" data-action="siss-discover">${icon('search')}Descobrir quem tem agenda</button>
          <span class="tiny muted" id="siss-discovery-result"></span>
        </div>
      </div>
      <div class="import-progress" id="siss-import-progress" hidden><span class="import-spinner"></span><span id="siss-import-progress-text">Preparando…</span></div>
      <div class="note">${icon('info')} A busca mantém o histórico já importado. O Jaci só atualiza o período escolhido, sem apagar meses anteriores. Cada consulta é ligada ao cadastro pelo <strong>número do prontuário</strong> (o mesmo "Cadastro" da ficha), com CNS/CPF e nome como reserva. Sem a ponte nativa ou sem a senha, a importação usa a prévia local já lida neste computador e informa o período real coberto.</div>
    </form>`,
    foot: `<button class="btn btn-secondary" data-action="siss-settings" type="button">${icon('settings')}Configurar login</button>
      ${access ? `<button class="btn btn-ghost btn-sm" data-action="siss-forget" type="button">${icon('trash')}Apagar acesso salvo</button>` : ''}
      <span class="spacer"></span>
      <button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" type="submit" form="siss-form">${icon('refresh')}Buscar agora</button>`
  });
}
function openSissCapture() {
  const nativo = typeof sissNativeAvailable === 'function' && sissNativeAvailable();
  const steps = [
    ['1', 'Entre no SISS', 'Abra o SissOnline com o login da unidade. O Jaci usa o mesmo login do Acompanhamento de Consultas.'],
    ['2', 'Abra o BI', 'No menu inicial, pesquise <strong>BI</strong> e abra <strong>Relatórios Power BI</strong>.'],
    ['3', 'Escolha o relatório', 'A lista muda conforme o login. O relatório <strong>SAÚDE DA FAMÍLIA — FICHA DE CADASTRO INDIVIDUAL</strong> traz três dos quatro arquivos; o <strong>CADASTROS DE USUÁRIOS DA SAÚDE</strong> traz o quarto.'],
    ['4', 'Exporte as páginas', 'No relatório, troque a página, abra o menu do visual, escolha <strong>Exportar dados</strong> e confirme <strong>Exportar</strong>. Repita para cada página detalhada.'],
    ['5', 'Importe no Jaci', 'Arraste os arquivos para a Central de importações. Pode mandar .xlsx direto do Power BI; o Jaci lê sem converter.']
  ];
  showModal({
    title: 'Buscar dados no SISS',
    subtitle: 'O caminho do BI até os quatro arquivos que alimentam cadastros, agenda e visitas.',
    size: 'modal-lg',
    body: `${nativo ? `<div class="modal-section" style="margin-bottom:1rem">
      <h3>O caminho curto</h3>
      <p class="small muted">O Jaci instalado baixa os quatro arquivos sozinho, com o acesso já salvo. Se um relatório não aparecer para o seu login, ele pede outro cartão só para buscar o que faltou.</p>
      <button class="btn btn-primary" data-action="siss-baixar-cadastros" type="button">${icon('download')}Baixar os cadastros agora</button>
    </div>` : ''}
    <div class="modal-list">
      ${steps.map(([num, title, text]) => `<div class="modal-list-item"><span class="step-num">${num}</span><span><strong>${title}.</strong> ${text}</span></div>`).join('')}
    </div>
    <div class="modal-section" style="margin-top:1rem">
      <h3>Os quatro arquivos que o Jaci usa</h3>
      <div class="siss-file-grid">
        <div class="siss-file"><strong>Cadastro — Análise Detalhada</strong><span>Identificação, endereço, CEP, bairro e microárea</span></div>
        <div class="siss-file"><strong>Questionário Auto Referido</strong><span>Condições de saúde declaradas</span></div>
        <div class="siss-file"><strong>Usuário Saúde — Análise Detalhada</strong><span>Situação de rua, raça e óbito</span></div>
        <div class="siss-file"><strong>Cadastros Detalhados</strong><span>Cadastro, CNS, CPF, telefones, equipe e microárea • outro relatório</span></div>
      </div>
      <div class="note tiny" style="margin-top:.55rem">${icon('info')} O Power BI repete o nome do arquivo a cada exportação. O Jaci identifica o conteúdo pelo cabeçalho, não pelo nome.</div>
    </div>
    <div class="modal-section">
      <h3>Como os arquivos se juntam</h3>
      <div class="modal-list">
        <div class="modal-list-item">${icon('layers')}<span><strong>Acompanha Digital e Cadastro Clínico</strong> cruzam os quatro arquivos pelo CNS e pelo número do cadastro. Um cadastro só fica completo quando todos foram importados.</span></div>
        <div class="modal-list-item">${icon('alert-triangle')}<span><strong>Óbitos fora da base.</strong> O filtro de óbitos precisa estar em <strong>NÃO</strong>. O Jaci também descarta quem veio marcado como óbito.</span></div>
      </div>
    </div>
    <div class="note">${icon('info')} O Jaci abre .xlsx, .csv, .tsv, .txt e arquivos sem extensão. Nada é enviado para fora deste computador.</div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>
      <span class="spacer"></span>
      <a class="btn btn-secondary" href="https://pec.jundiai.sp.gov.br/start" target="_blank" rel="noopener">${icon('external')}Abrir o SISS</a>
      <button class="btn btn-primary" data-action="import-bi" type="button">${icon('upload')}Já exportei, importar</button>`
  });
}
function openPhoneImport() {
  showModal({
    title: 'Telefone Chamador',
    subtitle: 'Ligações e transcrições exportadas pelo aplicativo Android.',
    size: 'modal-lg',
    body: `<div class="note">${icon('alert-circle')}<span><strong>A importação do Telefone Chamador ainda não está disponível nesta versão.</strong> O Jaci não traz histórico de ligações de exemplo. Quando a leitura do arquivo exportado for implementada, as ligações ficarão só neste computador.</span></div>
    <div class="import-drop" style="margin-top:.8rem">
      ${icon('phone')}
      <strong>Arquivo do aplicativo</strong>
      <span>Exportação em CSV ou JSON, quando a versão com leitura estiver pronta</span>
    </div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>`
  });
}
function openSheetImport() {
  showModal({
    title: 'Importar planilha',
    subtitle: 'CSV ou XLSX com cadastros, listas de visitas ou contatos.',
    body: `<div class="note">${icon('info')}<span><strong>Para cadastros reais, use os relatórios do SISS.</strong> A Central de importações reconhece os quatro relatórios e une as pessoas por CNS, CPF e nome com nascimento. Planilhas livres ainda não são importadas nesta versão.</span></div>
    <div class="modal-section" style="margin-top:.9rem">
      <h3>Colunas que a planilha precisará ter</h3>
      <div class="modal-list">
        <div class="modal-list-item">${icon('check')}<span>Nome completo</span></div>
        <div class="modal-list-item">${icon('check')}<span>Data de nascimento ou CNS</span></div>
        <div class="modal-list-item">${icon('check')}<span>Telefone, endereço e microárea são opcionais</span></div>
      </div>
    </div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>
      <button class="btn btn-primary" data-action="import-siss-base" type="button">${icon('upload')}Importar relatórios do SISS</button>`
  });
}
function openImportSource(source) {
  if (source === 'bi') return openImportBI();
  if (source === 'siss') return openSissImport();
  if (source === 'phone') return openPhoneImport();
  if (source === 'sheet') return openSheetImport();
}

/* ---------- Integrações ---------- */

function openIntegrations() {
  const siss = state.integrations.siss;
  const arbo = state.integrations.arboviroses;
  const googleOk = typeof guiasGoogleConnected === 'function' && guiasGoogleConnected();
  const googleMail = (state.guiasGoogle && state.guiasGoogle.email) || '';
  const guiasCount = Array.isArray(state.examGuides) ? state.examGuides.length : 0;
  showModal({
    title: 'Integrações',
    subtitle: 'Conexões opcionais, todas sob demanda. As credenciais ficam salvas só neste computador.',
    size: 'modal-lg',
    body: `<div class="integration-list">
      <div class="integration-row">
        <span class="stat-icon blue">${icon('link')}</span>
        <div class="integration-copy"><strong>SissOnline</strong><span>Agenda de consultas e lista de visitas${siss.lastSync ? ` • última busca ${esc(siss.lastSync)}` : ''}${typeof SISS_VERIFIED !== 'undefined' ? ` • envio verificado em ${esc(SISS_VERIFIED.at)} (ficha ${esc(SISS_VERIFIED.ficha)}, ${SISS_VERIFIED.visits} visitas)` : ''}</span></div>
        <span class="status-line ${siss.status === 'connected' || siss.status === 'preview' ? 'is-on' : ''}"><span class="status-dot"></span>${siss.status === 'connected' ? 'Conectado' : siss.status === 'preview' ? 'Agenda local' : 'Pendente'}</span>
        <button class="btn btn-secondary btn-sm" data-action="siss-import" type="button">Buscar</button>
        <button class="btn btn-ghost btn-sm" data-action="siss-settings" type="button" aria-label="Configurar SissOnline">${icon('settings')}</button>
      </div>
      <div class="integration-row">
        <span class="stat-icon clay">${icon('bug')}</span>
        <div class="integration-copy"><strong>Arboviroses</strong><span>Painel oficial • visitas preparadas pelo Jaci e conferidas por você${arbo.lastSync ? ` • última inserção ${esc(arbo.lastSync)}` : ''}</span></div>
        <span class="status-line ${arbo.status === 'connected' ? 'is-on' : ''}"><span class="status-dot"></span>${arbo.status === 'connected' ? 'Sessão pronta' : 'Configurar'}</span>
        <button class="btn btn-secondary btn-sm" data-action="arboviroses-open" type="button">Abrir</button>
        <button class="btn btn-ghost btn-sm" data-action="arboviroses-settings" type="button" aria-label="Configurar Arboviroses">${icon('settings')}</button>
      </div>
      <div class="integration-row">
        <span class="stat-icon green">${icon('whatsapp')}</span>
        <div class="integration-copy"><strong>WhatsApp</strong><span>Envio manual por link • nenhuma conta fica conectada no Jaci</span></div>
        <span class="status-line"><span class="status-dot"></span>Manual</span>
        <button class="btn btn-secondary btn-sm" data-action="whatsapp-accounts" type="button">Gerenciar</button>
      </div>
      <div class="integration-row">
        <span class="stat-icon green">${icon('cloud')}</span>
        <div class="integration-copy"><strong>Google Drive</strong><span>Guias de exames do Acompanha Digital • ${googleOk ? `${guiasCount.toLocaleString('pt-BR')} guias${googleMail ? ` • ${esc(googleMail)}` : ''}` : 'conta não conectada'}</span></div>
        <span class="status-line ${googleOk ? 'is-on' : ''}"><span class="status-dot"></span>${googleOk ? 'Conectado' : 'Pendente'}</span>
        <button class="btn btn-secondary btn-sm" data-action="google-connect" type="button">${googleOk ? 'Sincronizar' : 'Gerenciar'}</button>
      </div>
      <div class="integration-row">
        <span class="stat-icon purple">${icon('phone')}</span>
        <div class="integration-copy"><strong>Telefone Chamador</strong><span>Não configurado neste computador</span></div>
        <span class="status-line"><span class="status-dot"></span>Pendente</span>
        <button class="btn btn-secondary btn-sm" data-action="import-source" data-source="phone" type="button">Abrir</button>
      </div>
    </div>
    <div class="note" style="margin-top:.9rem">${icon('wifi-off')} Sem internet, o Jaci continua funcionando. Essas conexões só são usadas quando você toca em buscar, enviar ou fazer backup. As credenciais não entram no backup clínico.</div>`,
    foot: `<button class="btn btn-secondary" data-action="integrations-settings" type="button">${icon('settings')}Abrir configurações</button>
      <span class="spacer"></span>
      <button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>
      <button class="btn btn-primary" data-action="backup-now" type="button">${icon('shield')}Revisar backup</button>`
  });
}

function openArboviroses() {
  const arbo = state.integrations.arboviroses;
  const ready = arbo.status === 'connected';
  showModal({
    title: 'Arboviroses — preenchimento pelo Jaci',
    subtitle: 'O Jaci prepara as visitas marcadas e abre o painel oficial para você revisar e confirmar.',
    size: 'modal-lg',
    body: `<div class="import-summary">
      <div class="summary-tile"><strong>${ready ? 'Sessão salva' : 'Pendente'}</strong><span>sessão do painel</span></div>
      <div class="summary-tile blue"><strong>${arbo.email ? 'Salvo' : '—'}</strong><span>login lembrado neste computador</span></div>
      <div class="summary-tile amber"><strong>${arbo.lastSync ? esc(arbo.lastSync) : '—'}</strong><span>última inserção</span></div>
    </div>
    <div class="modal-section" style="margin-top:1rem">
      <h3>Endereço oficial</h3>
      <div class="note-box mono" style="word-break:break-all;font-size:.68rem">${esc(arbo.url || ARBOVIROSES_URL)}</div>
      <div class="modal-list" style="margin-top:.7rem">
        <div class="modal-list-item">${icon('lock')}<span><strong>1. Login.</strong> Faça o login no painel pelo navegador${arbo.email ? ` com <strong>${esc(arbo.email)}</strong>` : ''}. O Jaci não guarda a senha.</span></div>
        <div class="modal-list-item">${icon('file-text')}<span><strong>2. As visitas selecionadas.</strong> Os endereços marcados como realizados ou não realizados seguem para uma tela de conferência.</span></div>
        <div class="modal-list-item">${icon('check-circle')}<span><strong>3. Preenchimento.</strong> O Jaci monta o formulário com as visitas do dia. Você revisa os campos e confirma o envio no site.</span></div>
      </div>
    </div>
    <div class="modal-section">
      <h3>Caminho até o formulário</h3>
      <div class="modal-list">
        <div class="modal-list-item">${icon('lock')}<span><strong>Login:</strong> SSO “Webmail JUNDIAI” com domínio <span class="mono">@jundiai.sp.gov.br</span>, depois o retorno pelo Google até o App Script.</span></div>
        <div class="modal-list-item">${icon('layers')}<span><strong>O formulário mora num frame:</strong> o documento de topo não o expõe; ele fica em <span class="mono">userHtmlFrame</span>, dentro de <span class="mono">script.googleusercontent.com/userCodeAppPanel</span>.</span></div>
        <div class="modal-list-item">${icon('file-text')}<span><strong>Campos:</strong> unidade, agente, bairro, rua, número, complemento, data e situação. O “Ok” do envio é um diálogo nativo, fora da página.</span></div>
      </div>
    </div>
    <div class="integration-settings-note">${icon('alert-triangle')}<span>${ready ? 'A sessão está pronta. Abra o painel em nova aba e confira os dados antes de salvar.' : 'Ainda falta salvar o login das Arboviroses em Configurações → Integrações. Sem isso, o Jaci não inicia a inserção.'}</span></div>`,
    foot: `${!ready ? `<button class="btn btn-secondary" data-action="arboviroses-settings" type="button">${icon('settings')}Configurar login</button>` : ''}
      <span class="spacer"></span>
      <button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>
      <button class="btn btn-primary" data-action="arboviroses-launch" type="button">${icon('external')}Abrir painel preenchido</button>`
  });
}

/* ---------- Plano do SissAuto ---------- */

function downloadSissAutoPlans(channel = 'arboviroses', options = {}) {
  const plans = buildSissAutoPlans(channel);
  if (!plans.length) {
    if (!options.silent) toast('Marque ao menos uma visita como realizada ou não realizada.', 'error');
    return null;
  }
  plans.forEach(item => {
    const name = sissAutoPlanFileName(item.plano, channel);
    downloadFile(name, JSON.stringify(item.plano, null, 1), 'application/json;charset=utf-8');
  });
  const totals = planTotals(plans);
  if (!options.silent) {
    toast(`${totals.casas} ${totals.casas === 1 ? 'imóvel' : 'imóveis'} no plano de visitas do Jaci.`);
  }
  addLog('Maycon Marques dos Reis Mello', `Gerou o plano de visitas do Jaci com ${totals.casas} imóveis e ${totals.pessoas} pessoas`, 'Integrações');
  return { plans, totals };
}

function openSissAutoPlan(channel = 'arboviroses') {
  const plans = buildSissAutoPlans(channel);
  if (!plans.length) {
    toast('Marque ao menos uma visita como realizada ou não realizada.', 'error');
    return;
  }
  const totals = planTotals(plans);
  const cfg = state.integrations.sissauto || {};
  const gaps = [];
  if (!(typeof sissAgentFullName === 'function' ? sissAgentFullName() : String(cfg.agente || '').trim())) gaps.push('nome completo do agente');
  if (!String(cfg.unidade || '').trim()) gaps.push('unidade oficial');
  const isArbo = channel !== 'siss';
  const casas = item => {
    const map = new Map();
    item.plano.dias.forEach(dia => {
      dia.pessoas.forEach(pessoa => {
        const key = `${pessoa.rua}|${pessoa.numero}`;
        if (!map.has(key)) map.set(key, { rua: pessoa.rua, numero: pessoa.numero, pessoas: [], data: dia.data, status: pessoa.status });
        map.get(key).pessoas.push(pessoa);
      });
    });
    return [...map.values()];
  };
  showModal({
    title: isArbo ? 'Revisar preenchimento das Arboviroses' : 'Revisar envio ao SissOnline',
    subtitle: 'Confira imóveis, pessoas e situação antes de o Jaci preencher o site oficial.',
    size: 'modal-lg plan-modal',
    body: `<div class="import-summary">
      <div class="summary-tile"><strong>${totals.casas}</strong><span>imóveis</span></div>
      <div class="summary-tile"><strong>${totals.pessoas}</strong><span>pessoas</span></div>
      <div class="summary-tile amber"><strong>${totals.planos}</strong><span>bairro${totals.planos === 1 ? '' : 's'}</span></div>
    </div>
    <p class="field-hint" style="margin-top:.5rem">${icon('info')}Estes números vêm dos endereços marcados em Visitas, não da unidade inteira. Moradores da mesma casa contam como um imóvel.</p>
    ${gaps.length ? `<div class="integration-settings-note" style="margin-top:.8rem">${icon('alert-triangle')}<span>Falta configurar ${esc(gaps.join(' e '))}. O Jaci não começa o preenchimento sem esses dados. Complete em Configurações → Integrações.</span></div>` : ''}
    <div class="plan-list">
      ${plans.map(item => `
        <article class="plan-card">
          <header class="plan-card-head">
            <div>
              <strong>${esc(item.bairro || 'Bairro não informado')}</strong>
              <span>${item.casas} ${item.casas === 1 ? 'imóvel' : 'imóveis'} • ${item.pessoas} pessoa${item.pessoas === 1 ? '' : 's'} • ${item.dias} dia${item.dias === 1 ? '' : 's'}</span>
            </div>
            <span class="shared-badge">${icon('map-pin')}${esc(item.plano.microarea ? 'Microárea ' + item.plano.microarea : 'Sem microárea')}</span>
          </header>
          <div class="plan-meta">
            <span>${icon('building')} ${esc(item.plano.unidade || 'unidade não informada')}</span>
            <span>${icon('user')} ${esc(item.plano.profissional || 'agente não informado')}</span>
          </div>
          <div class="plan-houses">
            ${casas(item).map(casa => `<div class="plan-house">
              <div class="plan-house-head"><strong>${esc(casa.rua || 'Rua não informada')}, ${esc(casa.numero || 's/n')}</strong><span>${esc(casa.data)}</span></div>
              ${casa.pessoas.map(pessoa => `<div class="plan-person">
                <span class="plan-person-name">${esc(pessoa.nome)}<span class="tiny muted">CNS ${esc(pessoa.cns || '—')}</span></span>
                ${tag(pessoa.status === 'realizada' ? 'Trabalhado' : 'Fechado', pessoa.status === 'realizada' ? 'green' : 'gray')}
              </div>`).join('')}
            </div>`).join('')}
          </div>
        </article>`).join('')}
    </div>
    <div class="modal-section" style="margin-top:1rem">
      <h3>Como o plano chega ao site</h3>
      <div class="modal-list">
        ${isArbo ? `<div class="modal-list-item">${icon('download')}<span><strong>Baixe o plano.json</strong> (ou copie) e abra o painel das Arboviroses no seu navegador.</span></div>
        <div class="modal-list-item">${icon('upload')}<span><strong>O Jaci abre o painel das Arboviroses</strong> com as visitas preparadas. Confira os campos e toque em Iniciar, sem redigitar.</span></div>
        <div class="modal-list-item">${icon('check-circle')}<span><strong>O site salva e você confirma.</strong> Realizada vira <strong>Trabalhado</strong> e não realizada vira <strong>Fechado</strong>; recusa e criadouros ficam manuais.</span></div>` : `<div class="modal-list-item">${icon('external')}<span><strong>O Jaci abre o SissOnline</strong> numa janela própria e injeta o motor de preenchimento.</span></div>
        <div class="modal-list-item">${icon('link')}<span><strong>O Jaci entra com o login guardado</strong> e, se a sessão expirar, entre com cartão, senha e desafio nessa janela — o Jaci continua sozinho.</span></div>
        <div class="modal-list-item">${icon('check-circle')}<span><strong>O site salva e você confirma.</strong> O resumo mostra as fichas salvas, exceções e falhas; o dia só é registrado depois da sua confirmação.</span></div>`}
      </div>
    </div>
    <details class="tech-details">
      <summary>${icon('wrench')}Detalhes técnicos do preenchimento</summary>
      <div class="tech-list">
        <div class="tech-row"><strong>Formato</strong><span>O Jaci monta internamente o mesmo contrato do <code>plano.json</code> v3, um plano por bairro, e o entrega à ponte do navegador. O arquivo só é gerado se você pedir.</span></div>
        <div class="tech-row"><strong>Retaguarda</strong><span>Se a ponte automática não estiver disponível, o mesmo plano pode ser baixado e carregado na extensão, sem redigitar.</span></div>
        <div class="row" style="gap:.5rem;flex-wrap:wrap;margin-top:.35rem">
          <button class="btn btn-ghost btn-sm" data-action="plan-copy" data-channel="${channel}" type="button">${icon('copy')}Copiar plano</button>
          <button class="btn btn-ghost btn-sm" data-action="plan-download" data-channel="${channel}" type="button">${icon('download')}Baixar .json</button>
        </div>
      </div>
    </details>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Voltar</button>
      <span class="spacer"></span>
      <button class="btn btn-primary" data-action="visit-send-confirm" data-channel="${channel}" type="button">${icon('external')}${isArbo ? 'Preencher no site oficial' : (typeof sissLancamentoDisponivel === 'function' && sissLancamentoDisponivel() ? 'Lançar no SissOnline' : 'Gerar plano do dia')}</button>`
  });
}


/* ---------- Entrega real ao SissOnline ---------- */

/* O Jaci não tem a senha do SissOnline e não abre a sessão sozinho. Quando a
   ponte nativa não está disponível, o caminho de conferência é baixar o
   plano.json do dia e abrir o site; a versão instalada preenche direto na
   sessão própria. Só registramos o dia depois que a pessoa confirma. */
function openSissPlanHandoff(channel = 'siss') {
  /* No Jaci instalado, o lançamento é da própria sessão WebView2 — não
     precisa baixar arquivo nem carregar extensão. Na prévia sem a ponte
     nativa, cai no caminho antigo do plano.json. */
  if (channel === 'siss' && typeof sissLancamentoDisponivel === 'function' && sissLancamentoDisponivel()) {
    const nativos = buildSissAutoPlans('siss');
    if (!nativos.length) {
      toast('Marque ao menos uma visita como realizada ou não realizada.', 'error');
      return;
    }
    openJaciLancamento(nativos);
    return;
  }
  const built = downloadSissAutoPlans(channel, { silent: true });
  if (!built) {
    toast('Marque ao menos uma visita como realizada ou não realizada.', 'error');
    return;
  }
  const { totals, plans } = built;
  const totalDays = plans.reduce((sum, item) => sum + item.dias, 0);
  const files = plans.map(item => sissAutoPlanFileName(item.plano, channel));
  const isArbo = channel === 'arboviroses';
  showModal({
    title: isArbo ? 'Plano das Arboviroses pronto' : 'Plano do SissOnline pronto',
    subtitle: isArbo
      ? `${totals.pessoas} pessoa${totals.pessoas === 1 ? '' : 's'} • ${totals.casas} ${totals.casas === 1 ? 'imóvel' : 'imóveis'} • plano gerado`
      : `${totals.pessoas} pessoa${totals.pessoas === 1 ? '' : 's'} • ${totals.casas} ${totals.casas === 1 ? 'imóvel' : 'imóveis'} • prévia sem a sessão do Jaci`,
    size: 'modal-lg',
    body: `<div class="import-summary">
      <div class="summary-tile"><strong>${totals.casas}</strong><span>imóveis</span></div>
      <div class="summary-tile"><strong>${totals.pessoas}</strong><span>pessoas</span></div>
      <div class="summary-tile amber"><strong>${totalDays}</strong><span>dia${totalDays === 1 ? '' : 's'}</span></div>
    </div>
    <div class="modal-section" style="margin-top:1rem">
      <h3>O que fazer agora</h3>
      <div class="modal-list">
        <div class="modal-list-item">${icon('download')}<span><strong>1. O download do arquivo foi iniciado.</strong> ${esc(files.join(', '))} — confira a pasta Downloads.</span></div>
        <div class="modal-list-item">${icon('external')}<span><strong>2. Abra o ${isArbo ? 'painel das Arboviroses' : 'SissOnline'} no seu navegador</strong> e entre com o seu login.</span></div>
        <div class="modal-list-item">${icon('upload')}<span><strong>3. Na versão instalada, o Jaci preenche o site.</strong> Na prévia sem a ponte do programa, o arquivo baixado fica para conferência.</span></div>
        <div class="modal-list-item">${icon('check-circle')}<span><strong>4. Toque em Iniciar.</strong> O robô preenche as fichas e confirma o dia no site.</span></div>
        <div class="modal-list-item">${icon('refresh')}<span><strong>5. Volte ao Jaci e registre o dia.</strong> Só então o dia fica marcado como enviado aqui.</span></div>
        ${!isArbo ? `<div class="modal-list-item">${icon('info')}<span><strong>No Jaci instalado</strong> este passo não existe: o próprio programa abre a sessão do SissOnline e preenche as fichas.</span></div>` : ''}
      </div>
    </div>
    <div class="integration-settings-note">${icon('shield')}<span>Nada é lançado sem você acompanhar. No Jaci instalado, a sessão do SissOnline é própria e o dia só é registrado depois da sua confirmação.</span></div>`,
    foot: `<button class="btn btn-secondary" data-action="open-siss-site" type="button">${icon('external')}Abrir ${isArbo ? 'Arboviroses' : 'SissOnline'}</button>
      <button class="btn btn-secondary" data-action="plan-download" data-channel="${channel}" type="button">${icon('download')}Baixar de novo</button>
      <span class="spacer"></span>
      <button class="btn btn-secondary" data-action="close-modal" type="button">Agora não</button>
      <button class="btn btn-primary" data-action="visit-send-register" data-channel="${channel}" type="button">${icon('check')}Já lancei — registrar o dia</button>`
  });
}



/* ---------- Gestão ---------- */

function openDimensionamento() {
  navigate('dimensionamento');
}

/* ---------- Faxina de cadastros ----------
   Lista todas as inconsistências da base local, com filtros por equipe,
   microárea, tipo e busca. É a mesma base que alimenta o card da Gestão. */

const FAXINA_FILTER = { team: '', micro: '', reason: '', priority: '', q: '', limit: 120 };

function faxinaReason(patient) {
  return typeof missingFieldReason === 'function' ? missingFieldReason(patient) : 'Ficha do SISS marcada como incompleta';
}
function faxinaPriority(reason) {
  if (/Sem CNS|Sem telefone|Sem CPF/.test(reason)) return 'Alta';
  if (/Endereço|nascimento|equipe|microárea|bairro|CEP/.test(reason)) return 'Média';
  return 'Baixa';
}
function faxinaAll() {
  if (typeof PATIENTS === 'undefined') return [];
  return PATIENTS.filter(patient => patient.incomplete).map(patient => {
    const reason = faxinaReason(patient);
    return { patient, reason, priority: faxinaPriority(reason) };
  });
}
function faxinaFiltered() {
  const q = searchNormalize(FAXINA_FILTER.q || '');
  return faxinaAll().filter(item => {
    const patient = item.patient;
    if (FAXINA_FILTER.team && String(patient.team || '').trim() !== FAXINA_FILTER.team) return false;
    if (FAXINA_FILTER.micro && String(patient.microarea || '').trim() !== FAXINA_FILTER.micro) return false;
    if (FAXINA_FILTER.reason && item.reason !== FAXINA_FILTER.reason) return false;
    if (FAXINA_FILTER.priority && item.priority !== FAXINA_FILTER.priority) return false;
    if (q && !(patientQuickMatch ? patientQuickMatch(patient, q) : searchNormalize(patient.name).includes(q))) return false;
    return true;
  });
}
function faxinaUnique(key) {
  const values = new Set();
  faxinaAll().forEach(item => {
    const value = String(item.patient[key] || '').trim();
    if (value && value !== '—' && value !== '00') values.add(value);
  });
  return [...values].sort((a, b) => String(a).localeCompare(String(b), 'pt-BR'));
}
function faxinaSelect(name, label, options, selected, emptyLabel) {
  return `<label class="field">
    <span>${esc(label)}</span>
    <select class="select input-block" data-faxina-filter="${name}">
      <option value="">${esc(emptyLabel)}</option>
      ${options.map(option => `<option value="${esc(option)}" ${option === selected ? 'selected' : ''}>${esc(option)}</option>`).join('')}
    </select>
  </label>`;
}
function faxinaTableHtml() {
  const filtered = faxinaFiltered();
  const shown = filtered.slice(0, FAXINA_FILTER.limit);
  const priorities = { Alta: 0, Média: 0, Baixa: 0 };
  filtered.forEach(item => { priorities[item.priority] += 1; });
  return `<div class="faxina-stats">
      <span><strong>${filtered.length.toLocaleString('pt-BR')}</strong> inconsistências no filtro</span>
      <span class="tag tag-clay">${priorities.Alta.toLocaleString('pt-BR')} alta</span>
      <span class="tag tag-amber">${priorities.Média.toLocaleString('pt-BR')} média</span>
      <span class="tag tag-gray">${priorities.Baixa.toLocaleString('pt-BR')} baixa</span>
    </div>
    <div class="table-wrap">
      <table class="table">
        <thead><tr><th>Cadastro</th><th>Pessoa</th><th>Equipe</th><th>Microárea</th><th>Inconsistência</th><th>Prioridade</th></tr></thead>
        <tbody>${shown.length ? shown.map(item => `<tr>
          <td class="strong">${esc(item.patient.cadastro || '—')}</td>
          <td>${esc(item.patient.name)}</td>
          <td>${esc(item.patient.team || 'Sem área')}</td>
          <td>${esc(item.patient.microarea || '—')}</td>
          <td>${esc(item.reason)}</td>
          <td>${tag(item.priority, item.priority === 'Alta' ? 'clay' : item.priority === 'Média' ? 'amber' : 'gray')}</td>
        </tr>`).join('') : '<tr><td colspan="6">Nenhuma inconsistência com esses filtros.</td></tr>'}</tbody>
      </table>
    </div>
    ${filtered.length > shown.length
      ? `<div class="faxina-more"><span>Mostrando ${shown.length.toLocaleString('pt-BR')} de ${filtered.length.toLocaleString('pt-BR')}.</span><button class="btn btn-secondary btn-sm" data-action="faxina-more" type="button">Mostrar mais ${Math.min(200, filtered.length - shown.length)}</button></div>`
      : `<div class="faxina-more"><span>${filtered.length.toLocaleString('pt-BR')} inconsistências listadas.</span></div>`}`;
}
function faxinaBodyHtml() {
  return `<div class="form-grid faxina-filters">
      ${faxinaSelect('team', 'Equipe', faxinaUnique('team'), FAXINA_FILTER.team, 'Todas as equipes')}
      ${faxinaSelect('micro', 'Microárea', faxinaUnique('microarea'), FAXINA_FILTER.micro, 'Todas as microáreas')}
      ${faxinaSelect('reason', 'Inconsistência', [...new Set(faxinaAll().map(item => item.reason))].sort(), FAXINA_FILTER.reason, 'Todos os tipos')}
      ${faxinaSelect('priority', 'Prioridade', ['Alta', 'Média', 'Baixa'], FAXINA_FILTER.priority, 'Todas')}
    </div>
    <label class="field">
      <span>Buscar</span>
      <input class="input input-block" type="search" data-faxina-filter="q" value="${esc(FAXINA_FILTER.q)}" placeholder="Nome, cadastro, CPF ou CNS">
    </label>
    <div id="faxina-table">${faxinaTableHtml()}</div>`;
}
function renderFaxinaBody() {
  const el = document.getElementById('faxina-body');
  if (el) el.innerHTML = faxinaBodyHtml();
}
function renderFaxinaTable() {
  const el = document.getElementById('faxina-table');
  if (el) el.innerHTML = faxinaTableHtml();
}
function faxinaReportObject() {
  const filtered = faxinaFiltered();
  return {
    id: 'r1',
    category: 'Gestão',
    title: 'Faxina de cadastros',
    description: 'Inconsistências da base local por equipe, microárea e tipo.',
    metric: filtered.length.toLocaleString('pt-BR'),
    metricLabel: 'inconsistências',
    columns: ['Cadastro', 'Pessoa', 'Equipe', 'Microárea', 'Inconsistência', 'Prioridade'],
    rows: filtered.map(item => [item.patient.cadastro, item.patient.name, item.patient.team || 'Sem área', item.patient.microarea || '—', item.reason, item.priority]),
    note: 'Documento interno gerado pelo Jaci a partir da base local. Nenhum dado é alterado sem confirmação.'
  };
}
function openFaxina() {
  FAXINA_FILTER.team = '';
  FAXINA_FILTER.micro = '';
  FAXINA_FILTER.reason = '';
  FAXINA_FILTER.priority = '';
  FAXINA_FILTER.q = '';
  FAXINA_FILTER.limit = 120;
  const total = faxinaAll().length;
  showModal({
    title: 'Auditoria e Faxina',
    subtitle: `${total.toLocaleString('pt-BR')} inconsistências na base local • filtre por equipe, microárea ou tipo`,
    size: 'modal-xl',
    body: `<div class="faxina-view" id="faxina-body">${faxinaBodyHtml()}</div>
      <div class="note" style="margin-top:.8rem">${icon('info')} Só entram cadastros que já existem na base do SISS. Nada é corrigido automaticamente: a lista serve para a equipe conferir e atualizar no SissOnline.</div>`,
    foot: `<button class="btn btn-secondary" data-action="faxina-export" type="button">${icon('download')}Exportar CSV</button>
      <button class="btn btn-secondary" data-action="faxina-print" type="button">${icon('printer')}Imprimir</button>
      <span class="spacer"></span>
      <button class="btn btn-primary" data-action="close-modal" type="button">Fechar</button>`
  });
}
