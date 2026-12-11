'use strict';

/* Trabalhos demorados do Jaci (SISS e WhatsApp).
   A barra fica na barra lateral, embaixo de "Dados neste computador", para a
   pessoa ver que o programa está trabalhando mesmo quando o modal fecha ou
   ela troca de página. Tudo fica só na memória desta sessão. */
const JACI_JOBS = Object.create(null);
let jaciJobsTimer = 0;

function jaciJobStart(id, label, actions = []) {
  const anterior = JACI_JOBS[id];
  JACI_JOBS[id] = {
    id,
    label,
    detail: '',
    percent: anterior && (anterior.active || anterior.paused) ? Math.max(3, Number(anterior.percent) || 3) : 3,
    active: true,
    paused: false,
    startedAt: anterior && anterior.startedAt ? anterior.startedAt : Date.now(),
    doneAt: 0,
    ok: true,
    actions: Array.isArray(actions) ? actions.slice() : []
  };
  jaciJobsRender();
}

/* Interrompido pelo usuário: o cartão fica parado, mantém o percentual e
   oferece "Continuar" sem sumir sozinho. */
function jaciJobPause(id, detail, actions = []) {
  const job = JACI_JOBS[id];
  if (!job) return;
  job.active = false;
  job.paused = true;
  job.ok = false;
  job.doneAt = 0;
  if (detail) job.detail = String(detail);
  job.actions = Array.isArray(actions) ? actions.slice() : [];
  jaciJobsRender();
}

/* Botões do cartão (parar, continuar, abrir a janela do site). */
function jaciJobActions(id, actions) {
  const job = JACI_JOBS[id];
  if (!job) return;
  job.actions = Array.isArray(actions) ? actions.slice() : [];
  jaciJobsRender();
}

function jaciJobUpdate(id, percent, detail) {
  const job = JACI_JOBS[id];
  if (!job) return;
  if (typeof percent === 'number' && Number.isFinite(percent)) {
    job.percent = Math.max(job.percent || 0, Math.min(99, Math.round(percent)));
  } else if (percent === 100) {
    job.percent = 100;
  }
  if (detail !== undefined && detail !== null) job.detail = String(detail);
  jaciJobsRender();
}

function jaciJobFinish(id, detail, ok = true) {
  const job = JACI_JOBS[id];
  if (!job) return;
  job.active = false;
  job.ok = Boolean(ok);
  job.paused = false;
  job.percent = ok ? 100 : job.percent;
  job.doneAt = Date.now();
  job.actions = [];
  if (detail) job.detail = String(detail);
  jaciJobsRender();
  const doneAt = job.doneAt;
  setTimeout(() => {
    const atual = JACI_JOBS[id];
    if (!atual || atual.doneAt !== doneAt) return;
    delete JACI_JOBS[id];
    jaciJobsRender();
  }, ok ? 3200 : 6000);
}

function jaciJobsRender() {
  const box = document.getElementById('local-jobs');
  if (!box) return;
  const jobs = Object.values(JACI_JOBS).sort((a, b) => {
    if (a.active !== b.active) return a.active ? -1 : 1;
    return b.startedAt - a.startedAt;
  });
  if (!jobs.length) {
    box.hidden = true;
    box.innerHTML = '';
    return;
  }
  box.hidden = false;
  box.innerHTML = jobs.map(job => {
    const percent = job.active || job.paused
      ? Math.max(3, Math.min(99, Number(job.percent) || 3))
      : 100;
    const detail = job.detail || (job.active ? 'Em andamento…' : (job.ok ? 'Concluído' : 'Interrompido'));
    const actions = Array.isArray(job.actions) && job.actions.length
      ? `<div class="local-job-actions">${job.actions.map(item => `<button type="button" class="local-job-action" data-action="${esc(item.action)}"${item.channel ? ` data-channel="${esc(item.channel)}"` : ''}>${esc(item.label)}</button>`).join('')}</div>`
      : '';
    const estado = job.active ? 'is-active' : (job.paused ? 'is-paused' : (job.ok ? 'is-done' : 'is-error'));
    return `<div class="local-job ${estado}">
      <div class="local-job-top"><span>${esc(job.label)}</span><strong>${job.active || job.paused ? `${percent}%` : (job.ok ? '✓' : '!')}</strong></div>
      <div class="local-job-track"><span style="width:${percent}%"></span></div>
      <small title="${esc(detail)}">${esc(detail)}</small>
      ${actions}
    </div>`;
  }).join('');
}
