'use strict';

/* ============================================================
   Modais e gavetas — base comum
   ============================================================ */

function modalShell({ title, subtitle = '', body = '', foot = '', size = '' }) {
  return `<div class="modal-overlay" data-overlay="modal">
    <div class="modal ${size}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="modal-head">
        <div class="modal-head-copy"><h2>${title}</h2>${subtitle ? `<p>${subtitle}</p>` : ''}</div>
        <button class="modal-close" data-action="close-modal" type="button" aria-label="Fechar">${icon('x')}</button>
      </div>
      <div class="modal-body">${body}</div>
      ${foot ? `<div class="modal-foot">${foot}</div>` : ''}
    </div>
  </div>`;
}
function showModal(options) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.innerHTML = modalShell(options);
  document.body.classList.add('modal-open');
  const close = root.querySelector('.modal-close');
  if (close) close.focus({ preventScroll: true });
}
function closeModal() {
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
  document.body.classList.remove('modal-open');
}
function showDrawer(html) {
  const root = document.getElementById('drawer-root');
  if (!root) return;
  root.innerHTML = `<div class="drawer-overlay" data-action="close-drawer"></div><aside class="drawer" role="dialog" aria-modal="true">${html}</aside>`;
  document.body.classList.add('modal-open');
}
function closeDrawer() {
  const root = document.getElementById('drawer-root');
  if (root) root.innerHTML = '';
  document.body.classList.remove('modal-open');
}
function toast(message, type = 'success') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const node = document.createElement('div');
  node.className = `toast ${type === 'error' ? 'is-error' : ''}`;
  node.innerHTML = `${icon(type === 'error' ? 'alert-circle' : 'check-circle')}<span>${esc(message)}</span>`;
  /* Mantém no máximo três avisos na tela para não cobrir o conteúdo. */
  const visible = [...root.querySelectorAll('.toast')];
  visible.slice(0, Math.max(0, visible.length - 2)).forEach(item => item.remove());
  root.appendChild(node);
  setTimeout(() => {
    node.style.transition = 'opacity .2s ease, transform .2s ease';
    node.style.opacity = '0';
    node.style.transform = 'translateY(6px)';
    setTimeout(() => node.remove(), 220);
  }, 3400);
}

/* ---------- Ajuda ---------- */

function helpExamples() {
  return `<div class="help-examples">
    <div class="help-example"><code>Maria</code><span>Ficha pelo nome ou parte do nome.</span></div>
    <div class="help-example"><code>004821</code><span>Cadastro exato, com ou sem zeros.</span></div>
    <div class="help-example"><code>412.885.730-21</code><span>CPF, com ou sem pontuação.</span></div>
    <div class="help-example"><code>898 0012 3456 789</code><span>CNS da pessoa.</span></div>
    <div class="help-example"><code>gestantes</code><span>Grupo, pessoas e ações relacionadas.</span></div>
    <div class="help-example"><code>faxina</code><span>Abre o relatório de inconsistências.</span></div>
    <div class="help-example"><code>siss</code><span>Importação e visitas do SissOnline.</span></div>
    <div class="help-example"><code>backup</code><span>Configurações de dados e nuvem.</span></div>
  </div>`;
}
function openVisitsHelp() {
  showModal({
    title: 'Como funciona o dia de visitas',
    subtitle: 'Um dia por vez, endereço por endereço.',
    body: `<div class="modal-section stack">
      <div class="field-note">${icon('calendar')}<span><strong>1. Escolha o dia</strong><br>Pode ser hoje ou uma data no passado.</span></div>
      <div class="field-note">${icon('map-pin')}<span><strong>2. Marque os endereços</strong><br>Realizada ou não realizada. O registro é por endereço, não por pessoa.</span></div>
      <div class="field-note">${icon('save')}<span><strong>3. Salve o dia</strong><br>O dia fica guardado neste computador, mesmo sem internet.</span></div>
      <div class="field-note">${icon('upload')}<span><strong>4. Envie depois</strong><br>Selecione os dias salvos e escolha SISS, Arboviroses ou os dois.</span></div>
    </div>`,
    foot: `<button class="btn btn-primary" data-action="close-modal" type="button">Entendi</button>`
  });
}
function openHelp() {
  showModal({
    title: 'Ajuda rápida',
    subtitle: 'A busca é a porta de entrada. O menu organiza o resto.',
    body: `<div class="modal-section"><h3>Busca que entende o cuidado</h3><p>Digite nome, cadastro, CPF, CNS, data de nascimento, grupo, relatório ou uma ação. A busca encontra pessoas, grupos, telas e relatórios na mesma lista.</p></div>
      ${helpExamples()}
      <div class="modal-section" style="margin-top:1rem"><h3>Atalhos</h3>
        <div class="modal-list">
          <div class="modal-list-item">${icon('search')}<span><span class="kbd">Ctrl</span> + <span class="kbd">F</span> abre e seleciona a busca global.</span></div>
          <div class="modal-list-item">${icon('x')}<span><span class="kbd">Esc</span> fecha busca, modal ou gaveta.</span></div>
        </div>
      </div>
      <div class="note"><span class="strong">Offline por padrão:</span> o Jaci funciona sem internet. A conexão só acontece quando você importa do SissOnline, envia uma mensagem ou faz backup.</div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button><button class="btn btn-primary" data-action="focus-search" type="button">${icon('search')}Abrir busca</button>`
  });
}

/* ---------- Notificações / unidade / usuário ---------- */

function openNotifications() {
  const list = typeof notificationsList === 'function' ? notificationsList() : [];
  showDrawer(`
    <div class="drawer-head">
      <span class="group-icon clay">${icon('bell')}</span>
      <div class="drawer-head-copy"><h2>Notificações</h2><p>${list.length ? `${list.length} ${list.length === 1 ? 'aviso' : 'avisos'} • hoje` : 'nada por aqui'}</p></div>
      <button class="modal-close" data-action="close-drawer" type="button" aria-label="Fechar">${icon('x')}</button>
    </div>
    <div class="drawer-body">
      ${list.map(item => `<div class="program-row">
        <span class="program-icon ${item.tone}">${icon(item.icon)}</span>
        <span class="program-copy"><strong>${esc(item.title)}</strong><span>${esc(item.detail)}</span><span class="tiny muted" style="margin-top:.18rem">${esc(item.time)}</span></span>
      </div>`).join('')}
      <div class="note" style="margin-top:.8rem">As notificações são calculadas da base local. Nada é enviado para fora do computador.</div>
    </div>
    <div class="drawer-foot">
      <button class="btn btn-secondary btn-sm" data-action="mark-read" type="button">${icon('check')}Marcar todas como lidas</button>
      <button class="btn btn-ghost btn-sm" data-action="close-drawer" type="button">Fechar</button>
    </div>`);
}
function openWorkspace() {
  const areas = typeof TERRITORY !== 'undefined' && TERRITORY.length
    ? [...new Set(TERRITORY.map(row => row.area).filter(Boolean))]
    : [];
  const micros = typeof TERRITORY !== 'undefined' && TERRITORY.length
    ? new Set(TERRITORY.map(row => String(row.microarea || '').trim()).filter(Boolean))
    : new Set();
  const total = typeof PATIENTS !== 'undefined' && PATIENTS.length
    ? PATIENTS.length
    : (typeof LARGE_BASE_META !== 'undefined' && LARGE_BASE_META.total ? LARGE_BASE_META.total : 0);
  const tones = ['green', 'blue', 'purple', 'amber', 'clay'];
  const areaTags = areas.length
    ? areas.map((area, index) => tag(area, tones[index % tones.length])).join('')
    : tag('Sem área importada', 'gray');
  const territoryLine = typeof TERRITORY !== 'undefined' && TERRITORY.length
    ? `${micros.size} microáreas • ${areas.length} áreas do território • ${Number(total).toLocaleString('pt-BR')} pessoas cadastradas`
    : 'Território ainda não importado neste computador';
  showModal({
    title: 'Unidade de saúde',
    subtitle: 'O contexto de trabalho do Jaci neste computador.',
    body: `<div class="profile-head">
        <span class="workspace-avatar" style="width:3.6rem;height:3.6rem;border-radius:14px;font-size:.9rem;background:var(--green-soft);color:var(--green)">CF</span>
        <div><h3 style="font-family:var(--serif);font-size:1.3rem">Clínica da Família II Almerinda Chaves Varjão</h3><p class="muted small">Jundiaí — SP</p></div>
        ${tag('Unidade ativa', 'green')}
      </div>
      <div class="divider"></div>
      <div class="modal-list">
        <div class="modal-list-item">${icon('building')}<span><strong>CNES 976873</strong> • unidade básica de saúde</span></div>
        <div class="modal-list-item">${icon('users')}<span>${esc(territoryLine)}</span></div>
        <div class="modal-list-item">${icon('clock')}<span>${esc(unitHours())}</span><button class="btn btn-ghost btn-sm" data-action="unit-hours-edit" type="button">${icon('edit')}Definir horário</button></div>
      </div>
      <div class="modal-section" style="margin-top:1rem"><h3>Áreas do território</h3><div class="chip-row">${areaTags}</div></div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button><button class="btn btn-primary" data-action="switch-unit" type="button">${icon('refresh')}Trocar unidade</button>`
  });
}
function openUserMenu() {
  const me = typeof currentProfessional === 'function' ? currentProfessional() : null;
  const meName = me ? me.name : 'Equipe local';
  const meRole = me ? me.role : 'Profissional da equipe';
  const meTeam = me ? teamLabel(me.team) : '';
  const meMicro = me && hasMicroarea(me) ? `microárea ${me.microarea}` : '';
  const meLine = [meRole, meTeam || 'sem área definida', meMicro].filter(Boolean).join(' • ');
  const meAvatar = meTeam && typeof areaAvatarFor === 'function'
    ? areaAvatarFor(meTeam, typeof areaColor === 'function' ? areaColor(meTeam) : '', 'avatar-lg')
    : avatar(meName, 'avatar-lg');
  showModal({
    title: 'Sua conta',
    subtitle: 'Preferências e proteção deste computador.',
    body: `<div class="profile-head">
        ${meAvatar}
        <div><h3 style="font-family:var(--serif);font-size:1.3rem">${esc(meName)}</h3><p class="muted small">${esc(meLine)}</p></div>
        ${tag('Sessão ativa', 'green')}
      </div>
      <div class="divider"></div>
      <div class="stack">
        <button class="btn btn-secondary btn-block" data-action="settings-tab" data-tab="perfil" type="button">${icon('user')}Meu perfil</button>
        <button class="btn btn-secondary btn-block" data-action="settings-tab" data-tab="seguranca" type="button">${icon('shield')}Segurança e senha</button>
        <button class="btn btn-secondary btn-block" data-action="settings-tab" data-tab="dados" type="button">${icon('database')}Dados e backup</button>
        <button class="btn btn-secondary btn-block" data-action="settings-tab" data-tab="registro" type="button">${icon('file-text')}Registro de ações</button>
      </div>
      <div class="note" style="margin-top:.9rem">O programa fica aberto neste computador até você bloquear ou fechar. O bloqueio automático está em 10 minutos.</div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button><button class="btn btn-primary" data-action="lock-app" type="button">${icon('lock')}Bloquear agora</button>`
  });
}
