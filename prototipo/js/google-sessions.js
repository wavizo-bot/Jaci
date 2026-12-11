'use strict';

/* ============================================================
   Contas do Google por parte do Jaci
   ============================================================
   Cada parte tem uma conta propria. O usuario so escolhe a parte,
   toca em "Fazer login" e escolhe a conta na janela do proprio Jaci.
   O host guarda o acesso com DPAPI e devolve apenas o e-mail e a data
   da ultima sincronizacao. Nenhuma chave, cliente OAuth ou segredo
   aparece na tela. */

const GS_SESSIONS = [
  { id: 'agenda', label: 'Minha agenda', detail: 'Agenda própria da equipe', icon: 'calendar' },
  { id: 'cadastros', label: 'Cadastros', detail: 'Fichas e cadastros das pessoas', icon: 'users' },
  { id: 'grupos', label: 'Grupos', detail: 'Grupos, cuidados e encontros', icon: 'users' },
  { id: 'avisos', label: 'Avisos', detail: 'Avisos e conversas', icon: 'message' },
  { id: 'guias', label: 'Guias de exames', detail: 'Guias externas do Acompanha Digital', icon: 'file-text' },
  { id: 'gestao', label: 'Gestão', detail: 'Dimensionamento e equipe', icon: 'briefcase' }
];

function gsHost() {
  return window.chrome && window.chrome.webview && window.chrome.webview.hostObjects
    ? window.chrome.webview.hostObjects.jaciGoogle
    : null;
}

function gsCache() {
  if (!state.googleSessions || typeof state.googleSessions !== 'object') {
    state.googleSessions = { loaded: false, loading: false, available: false, items: {}, error: '' };
  }
  return state.googleSessions;
}

function gsSession(id) {
  return GS_SESSIONS.find(item => item.id === id) || null;
}

function gsDateText(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const p = number => String(number).padStart(2, '0');
  return `${p(date.getDate())}/${p(date.getMonth() + 1)}/${date.getFullYear()} ${p(date.getHours())}:${p(date.getMinutes())}`;
}

function gsConnectedCount() {
  const cache = gsCache();
  return GS_SESSIONS.filter(session => {
    const item = cache.items[session.id];
    return Boolean(item && item.connected);
  }).length;
}

function gsRowsHtml() {
  const cache = gsCache();
  const host = gsHost();
  if (!host) {
    return `<div class="note">${icon('info')} O login do Google fica disponível no Jaci instalado neste computador.</div>`;
  }
  if (!cache.loaded) {
    return `<div class="gs-loading"><span class="status-dot"></span> Lendo as contas deste computador.</div>`;
  }
  return GS_SESSIONS.map(session => {
    const item = cache.items[session.id] || {};
    const configured = item.configured !== false;
    const connected = Boolean(item.connected);
    const email = item.email || '';
    const lastSync = item.lastSync ? gsDateText(item.lastSync) : '';
    let status = 'Nenhuma conta conectada.';
    if (connected) status = lastSync ? `Última sincronização: ${lastSync}` : 'Conta conectada. Nenhuma sincronização ainda.';
    if (!configured) status = 'Conta indisponível neste computador.';
    const actions = !configured
      ? `<span class="tiny muted">Sem cliente configurado</span>`
      : connected
        ? `<button class="btn btn-secondary btn-sm" data-action="google-session-sync" data-session="${session.id}" type="button">${icon('refresh')}Sincronizar</button>
           <button class="btn btn-ghost btn-sm" data-action="google-session-forget" data-session="${session.id}" type="button">Desconectar</button>`
        : `<button class="btn btn-primary btn-sm" data-action="google-session-login" data-session="${session.id}" type="button">${icon('cloud')}Fazer login</button>`;
    return `<div class="gs-row" data-session="${session.id}">
      <span class="stat-icon blue">${icon(session.icon)}</span>
      <div class="gs-copy">
        <strong>${esc(session.label)}</strong>
        <span class="small muted">${esc(session.detail)}</span>
        ${connected && email ? `<span class="gs-mail">${esc(email)}</span>` : ''}
      </div>
      <div class="gs-meta">
        <span class="status-line ${connected ? 'is-on' : ''}"><span class="status-dot"></span>${connected ? 'Conectada' : 'Pendente'}</span>
        <span class="tiny muted">${esc(status)}</span>
      </div>
      <div class="gs-actions">${actions}</div>
    </div>`;
  }).join('');
}

function gsSettingsCardHtml() {
  gsMaybeHydrate();
  const cache = gsCache();
  const count = gsConnectedCount();
  const host = gsHost();
  return `<section class="settings-card">
    <div class="settings-card-body">
      <div class="integration-settings-head">
        <span class="integration-settings-logo green">${icon('cloud')}</span>
        <div class="integration-settings-copy">
          <h2>Contas do Google Drive</h2>
          <p>Cada parte do Jaci pode usar uma conta Google diferente. Escolha a parte, fa&ccedil;a o login na janela do Jaci e pronto: o programa mostra o e-mail e a data da &uacute;ltima sincroniza&ccedil;&atilde;o.</p>
        </div>
        <span class="shared-badge">${icon('cloud')}${count} de ${GS_SESSIONS.length} conectada${count === 1 ? '' : 's'}</span>
      </div>
      ${host ? `<div class="gs-list">${gsRowsHtml()}</div>
      <div class="integration-settings-actions">
        <button class="btn btn-ghost btn-sm" data-action="google-session-refresh" type="button">${icon('refresh')}Atualizar lista</button>
        <span class="spacer"></span>
        <span class="tiny muted">${icon('lock')}A conta fica guardada s&oacute; neste computador.</span>
      </div>` : gsRowsHtml()}
      <div class="integration-settings-note">${icon('shield')}<span>O Jaci n&atilde;o pede chave de API, ID de cliente nem nada t&eacute;cnico. Cada login abre a janela do Google dentro do pr&oacute;prio Jaci e pode ser fechada a qualquer momento. O acesso fica guardado neste computador e pode ser apagado em <strong>Desconectar</strong>.</span></div>
    </div>
  </section>`;
}

function gsMaybeHydrate() {
  const cache = gsCache();
  if (cache.loaded || cache.loading) return;
  cache.loading = true;
  gsHydrate().then(() => {
    cache.loading = false;
    if (state.page === 'config' && state.settingsTab === 'integracoes' && typeof render === 'function') render(true);
  }).catch(() => {
    cache.loading = false;
  });
}

async function gsHydrate(force = false) {
  const cache = gsCache();
  if (!force && cache.loaded) return cache;
  const host = gsHost();
  if (!host) {
    cache.available = false;
    cache.loaded = true;
    return cache;
  }
  try {
    const raw = String(await host.ListAccounts() || '[]');
    const list = JSON.parse(raw);
    const items = {};
    (Array.isArray(list) ? list : []).forEach(item => {
      if (item && item.id) items[item.id] = item;
    });
    cache.items = items;
    cache.available = true;
    cache.error = '';
    cache.loaded = true;
    const guias = items.guias;
    if (state.guiasGoogle && typeof state.guiasGoogle === 'object') {
      state.guiasGoogle.email = guias && guias.connected ? (guias.email || '') : '';
      if (!guias || !guias.connected) {
        state.guiasGoogle.accessToken = '';
        state.guiasGoogle.refreshToken = '';
        state.guiasGoogle.expiresAt = 0;
      }
    }
  } catch (error) {
    cache.available = true;
    cache.loaded = true;
    cache.error = error && error.message ? error.message : 'Não foi possível ler as contas do Google.';
  }
  return cache;
}

function gsAfterChange() {
  if (typeof render !== 'function') return;
  if (state.page === 'config' && state.settingsTab === 'integracoes') render(true);
  else if (state.page === 'guias') render(true);
}

async function gsLogin(sessionId) {
  const session = gsSession(sessionId);
  if (!session) return;
  const host = gsHost();
  if (!host) {
    toast('O login do Google está disponível no Jaci instalado.', 'error');
    return;
  }
  const button = document.querySelector(`[data-action="google-session-login"][data-session="${sessionId}"]`);
  if (button) {
    button.disabled = true;
    button.innerHTML = `${icon('cloud')}Abrindo o Google...`;
  }
  try {
    const start = JSON.parse(String(await host.StartLogin(sessionId) || '{}'));
    if (start.state === 'error' || start.ok === false) throw new Error(start.error || 'Não foi possível abrir o login do Google.');
    toast(`Escolha a conta de ${session.label} na janela do Google.`);
    for (let attempt = 0; attempt < 300; attempt += 1) {
      await new Promise(resolve => setTimeout(resolve, 1000));
      const result = JSON.parse(String(await host.LoginState() || '{}'));
      if (result.state === 'ok' && result.session === sessionId) {
        await gsHydrate(true);
        gsAfterChange();
        toast(`Conta ${result.email || ''} conectada em ${session.label}.`);
        return;
      }
      if (result.state === 'error' && result.session === sessionId) {
        throw new Error(result.error || 'Login cancelado.');
      }
    }
    throw new Error('Tempo esgotado no login do Google.');
  } catch (error) {
    await gsHydrate(true).catch(() => null);
    gsAfterChange();
    toast(error && error.message ? error.message : 'Não foi possível conectar a conta do Google.', 'error');
  }
}

async function gsSync(sessionId) {
  const session = gsSession(sessionId);
  if (!session) return;
  const host = gsHost();
  if (!host) {
    toast('A sincronização do Google está disponível no Jaci instalado.', 'error');
    return;
  }
  try {
    toast(`Verificando a conta de ${session.label}...`);
    const result = JSON.parse(String(await host.Sync(sessionId) || '{}'));
    if (!result.ok) throw new Error(result.error || 'Não foi possível sincronizar.');
    await gsHydrate(true);
    gsAfterChange();
    toast(result.lastSync
      ? `Última sincronização de ${session.label}: ${gsDateText(result.lastSync)}.`
      : `Conta de ${session.label} verificada. Ainda não há conteúdo salvo nesta conta.`);
  } catch (error) {
    toast(error && error.message ? error.message : 'Não foi possível sincronizar.', 'error');
  }
}

function gsAskForget(sessionId) {
  const session = gsSession(sessionId);
  if (!session) return;
  showModal({
    title: 'Desconectar a conta',
    subtitle: session.label,
    size: 'modal-sm',
    body: `<div class="stack">
      <p class="small">O Jaci vai esquecer a conta Google usada em <strong>${esc(session.label)}</strong> neste computador. O conteúdo que já está salvo no Google Drive continua na conta.</p>
      <div class="note">${icon('info')}<span>Para usar de novo, basta fazer login outra vez.</span></div>
    </div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-danger" data-action="google-session-forget-confirm" data-session="${esc(session.id)}" type="button">${icon('trash')}Desconectar</button>`
  });
}

async function gsForget(sessionId) {
  const session = gsSession(sessionId);
  if (!session) return;
  const host = gsHost();
  if (!host) return;
  try {
    await host.Forget(sessionId);
    await gsHydrate(true);
    if (typeof closeModal === 'function') closeModal();
    gsAfterChange();
    toast(`Conta de ${session.label} desconectada deste computador.`);
  } catch (error) {
    toast(error && error.message ? error.message : 'Não foi possível desconectar a conta.', 'error');
  }
}

/* Mantem a lista pronta quando o programa abre, sem prender a primeira tela. */
window.addEventListener('load', () => {
  setTimeout(() => { gsHydrate().catch(() => null); }, 1200);
});
