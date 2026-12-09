'use strict';

/* Trabalhos demorados do Jaci (SISS e WhatsApp).
   A barra fica na barra lateral, embaixo de "Dados neste computador", para a
   pessoa ver que o programa está trabalhando mesmo quando o modal fecha ou
   ela troca de página. Tudo fica só na memória desta sessão. */
const JACI_JOBS = Object.create(null);
let jaciJobsTimer = 0;

function jaciJobStart(id, label) {
  const anterior = JACI_JOBS[id];
  JACI_JOBS[id] = {
    id,
    label,
    detail: '',
    percent: anterior && anterior.active ? Math.max(3, Number(anterior.percent) || 3) : 3,
    active: true,
    startedAt: anterior && anterior.startedAt ? anterior.startedAt : Date.now(),
    doneAt: 0,
    ok: true
  };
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
  job.percent = ok ? 100 : job.percent;
  job.doneAt = Date.now();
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
    const percent = job.active ? Math.max(3, Math.min(99, Number(job.percent) || 3)) : 100;
    const detail = job.detail || (job.active ? 'Em andamento…' : (job.ok ? 'Concluído' : 'Interrompido'));
    return `<div class="local-job ${job.active ? 'is-active' : (job.ok ? 'is-done' : 'is-error')}">
      <div class="local-job-top"><span>${esc(job.label)}</span><strong>${job.active ? `${percent}%` : (job.ok ? '✓' : '!')}</strong></div>
      <div class="local-job-track"><span style="width:${percent}%"></span></div>
      <small title="${esc(detail)}">${esc(detail)}</small>
    </div>`;
  }).join('');
}
