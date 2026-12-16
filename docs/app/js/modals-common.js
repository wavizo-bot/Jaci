'use strict';

/* ============================================================
   Modais e gavetas — base comum
   ============================================================ */

let jaciModalReturnFocus = null;
let jaciDrawerReturnFocus = null;

function jaciDevolverFoco(elemento) {
  if (!elemento || !elemento.isConnected || typeof elemento.focus !== 'function') return;
  try { elemento.focus({ preventScroll: true }); }
  catch (error) { try { elemento.focus(); } catch (erro) { /* elemento sumiu */ } }
}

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
  const ativo = document.activeElement;
  if (!root.innerHTML && ativo && ativo !== document.body && !root.contains(ativo)) {
    jaciModalReturnFocus = ativo;
  }
  root.innerHTML = modalShell(options);
  document.body.classList.add('modal-open');
  const close = root.querySelector('.modal-close');
  if (close) close.focus({ preventScroll: true });
}
function closeModal() {
  const root = document.getElementById('modal-root');
  const estavaAberto = Boolean(root && root.innerHTML);
  if (root) root.innerHTML = '';
  document.body.classList.remove('modal-open');
  if (!estavaAberto) return;
  const abridor = jaciModalReturnFocus;
  jaciModalReturnFocus = null;
  jaciDevolverFoco(abridor);
}
function showDrawer(html) {
  const root = document.getElementById('drawer-root');
  if (!root) return;
  const ativo = document.activeElement;
  if (!root.innerHTML && ativo && ativo !== document.body && !root.contains(ativo)) {
    jaciDrawerReturnFocus = ativo;
  }
  root.innerHTML = `<div class="drawer-overlay" data-action="close-drawer"></div><aside class="drawer" role="dialog" aria-modal="true">${html}</aside>`;
  document.body.classList.add('modal-open');
}
function closeDrawer() {
  const root = document.getElementById('drawer-root');
  const estavaAberto = Boolean(root && root.innerHTML);
  if (root) root.innerHTML = '';
  document.body.classList.remove('modal-open');
  if (!estavaAberto) return;
  const abridor = jaciDrawerReturnFocus;
  jaciDrawerReturnFocus = null;
  jaciDevolverFoco(abridor);
}

function jaciDialogoAtivo() {
  const bloqueio = document.getElementById('lock-screen');
  if (bloqueio) return bloqueio;
  const modal = document.querySelector('#modal-root .modal');
  if (modal) return modal;
  const drawer = document.querySelector('#drawer-root .drawer');
  if (drawer) return drawer;
  return null;
}
function jaciFocaveisNoDialogo(dialogo) {
  const seletor = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  return [...dialogo.querySelectorAll(seletor)].filter(el => {
    if (el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
    if (el.closest('[hidden]')) return false;
    const estilo = window.getComputedStyle(el);
    if (estilo.display === 'none' || estilo.visibility === 'hidden') return false;
    return el.getClientRects().length > 0;
  });
}
/* Tab/Shift+Tab ficam dentro do modal, da gaveta ou da tela de bloqueio. */
document.addEventListener('keydown', event => {
  if (event.key !== 'Tab' || event.defaultPrevented) return;
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const dialogo = jaciDialogoAtivo();
  if (!dialogo) return;
  const focaveis = jaciFocaveisNoDialogo(dialogo);
  if (!focaveis.length) {
    event.preventDefault();
    return;
  }
  const primeiro = focaveis[0];
  const ultimo = focaveis[focaveis.length - 1];
  const ativo = document.activeElement;
  if (!dialogo.contains(ativo)) {
    event.preventDefault();
    (event.shiftKey ? ultimo : primeiro).focus();
    return;
  }
  if (event.shiftKey && ativo === primeiro) {
    event.preventDefault();
    ultimo.focus();
    return;
  }
  if (!event.shiftKey && ativo === ultimo) {
    event.preventDefault();
    primeiro.focus();
  }
});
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
      <div class="field-note">${icon('upload')}<span><strong>4. Envie depois</strong><br>Selecione os dias salvos e escolha SISS, Arboviroses ou os dois. O SISS trabalha em segundo plano e o andamento aparece na barra lateral.</span></div>
    </div>`,
    foot: `<button class="btn btn-primary" data-action="close-modal" type="button">Entendi</button>`
  });
}
function openHelp() {
  showModal({
    title: 'Ajuda rápida',
    subtitle: 'A busca é a porta de entrada. O teclado também navega pelo Jaci.',
    body: `<div class="modal-section"><h3>Busca que entende o cuidado</h3><p>Digite nome, cadastro, CPF, CNS, data de nascimento, grupo, relatório ou uma ação. A busca encontra pessoas, grupos, telas e relatórios na mesma lista.</p></div>
      ${helpExamples()}
      <div class="modal-section" style="margin-top:1rem"><h3>Navegação por teclado</h3>
        <div class="modal-list">
          <div class="modal-list-item">${icon('arrow-left')}<span><span class="kbd">Alt</span> + <span class="kbd">←</span> volta para a tela anterior e <span class="kbd">Alt</span> + <span class="kbd">→</span> avança. Os botões <strong>Voltar</strong> e <strong>Avançar</strong> no topo fazem o mesmo.</span></div>
          <div class="modal-list-item">${icon('home')}<span><span class="kbd">Alt</span> + <span class="kbd">Home</span> abre Hoje.</span></div>
          <div class="modal-list-item">${icon('grid')}<span><span class="kbd">Alt</span> + <span class="kbd">1</span> a <span class="kbd">9</span> abrem Hoje, Agenda, Cadastros, Visitas, Grupos, Avisos, Consultas, Guias de exames e Relatórios; <span class="kbd">Alt</span> + <span class="kbd">0</span> abre Configurações.</span></div>
          <div class="modal-list-item">${icon('menu')}<span><span class="kbd">Alt</span> + <span class="kbd">M</span> leva o foco ao menu lateral. Use as setas, <span class="kbd">Home</span> e <span class="kbd">End</span> para percorrer e <span class="kbd">Enter</span> para abrir.</span></div>
          <div class="modal-list-item">${icon('search')}<span><span class="kbd">Ctrl</span> + <span class="kbd">F</span> ou <span class="kbd">/</span> abre e seleciona a busca global; as setas escolhem um resultado e <span class="kbd">Enter</span> abre.</span></div>
          <div class="modal-list-item">${icon('layers')}<span>Nas abas e listas de navegação, as setas trocam de opção; <span class="kbd">Enter</span> e <span class="kbd">Espaço</span> acionam botões e cartões.</span></div>
          <div class="modal-list-item">${icon('x')}<span><span class="kbd">Esc</span> fecha a busca, o modal ou a gaveta. Dentro deles, <span class="kbd">Tab</span> fica no diálogo e o foco volta ao botão que abriu.</span></div>
          <div class="modal-list-item">${icon('help')}<span><span class="kbd">F1</span> ou <span class="kbd">?</span> abre esta ajuda. No primeiro <span class="kbd">Tab</span>, o atalho <strong>Pular para o conteúdo</strong> vai direto à tela.</span></div>
          <div class="modal-list-item">${icon('printer')}<span><span class="kbd">Ctrl</span> + <span class="kbd">P</span> imprime a folha ou o relatório aberto.</span></div>
        </div>
      </div>
      <div class="note"><span class="strong">Offline por padrão:</span> o Jaci funciona sem internet. A conexão só acontece quando você importa do SissOnline, envia uma mensagem ou faz backup.</div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button><button class="btn btn-primary" data-action="focus-search" type="button">${icon('search')}Abrir busca</button>`
  });
}

/* ---------- Unidade / usuário ---------- */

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
