'use strict';

/* ============================================================
   Contas do Google por parte do Jaci
   ============================================================
   Cada parte tem uma conta propria. O usuario so escolhe a parte,
   toca em "Fazer login" e escolhe a conta na janela do proprio Jaci.
   O host guarda o acesso com DPAPI e devolve apenas o e-mail e a data
   da ultima sincronizacao. Nenhuma chave, cliente OAuth ou segredo
   aparece na tela. Envio, recebimento e conferencia do estado da nuvem
   rodam em segundo plano: a janela nunca espera o Google. */

const GS_SESSIONS = [
  { id: 'agenda', label: 'Minha agenda', detail: 'Agenda própria da equipe', icon: 'calendar' },
  { id: 'cadastros', label: 'Cadastros', detail: 'Anotações feitas nas fichas', icon: 'users' },
  { id: 'grupos', label: 'Grupos', detail: 'Grupos, cuidados e encontros', icon: 'users' },
  { id: 'avisos', label: 'Avisos', detail: 'Contas, envios, programações, respostas, histórico e problemas', icon: 'message' },
  { id: 'guias', label: 'Guias de exames', detail: 'Lê o backup do Acompanha Digital', icon: 'file-text' },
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

function gsNeedsLoginCount() {
  const cache = gsCache();
  return GS_SESSIONS.filter(session => {
    const item = cache.items[session.id];
    return Boolean(item && item.connected && item.needsLogin);
  }).length;
}

function gsCloudStatusText(sessionId) {
  const map = state.cloudStatus && typeof state.cloudStatus === 'object' ? state.cloudStatus : {};
  const item = map[sessionId];
  if (!item) return '';
  if (item.state === 'saving') return item.text || 'Salvando no Google...';
  if (item.state === 'error') return item.text || 'Não foi possível salvar agora.';
  if (item.state === 'ok') return item.text || '';
  return '';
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
    const needsLogin = Boolean(item.needsLogin);
    const email = item.email || '';
    const lastSync = item.lastSync ? gsDateText(item.lastSync) : '';
    const cloudText = gsCloudStatusText(session.id);
    let status = 'Nenhuma conta conectada.';
    if (connected) status = lastSync ? `Última sincronização: ${lastSync}` : 'Conta conectada. Nenhuma sincronização ainda.';
    if (needsLogin) status = 'A conta precisa entrar de novo para voltar a salvar.';
    if (!configured) status = 'Conta indisponível neste computador.';
    const tone = needsLogin ? 'is-pending' : (connected ? 'is-on' : '');
    const label = needsLogin ? 'Entrar de novo' : (connected ? 'Conectada' : 'Pendente');
    let actions = '';
    if (!configured) {
      actions = `<span class="tiny muted">Sem cliente configurado</span>`;
    } else if (needsLogin) {
      actions = `<button class="btn btn-primary btn-sm" data-action="google-session-login" data-session="${session.id}" type="button">${icon('cloud')}Entrar de novo</button>
        <button class="btn btn-ghost btn-sm" data-action="google-session-forget" data-session="${session.id}" type="button">Desconectar</button>`;
    } else if (connected) {
      actions = `<button class="btn btn-secondary btn-sm" data-action="google-session-sync" data-session="${session.id}" type="button">${icon('refresh')}Sincronizar</button>
        <button class="btn btn-ghost btn-sm" data-action="google-session-forget" data-session="${session.id}" type="button">Desconectar</button>`;
    } else {
      actions = `<button class="btn btn-primary btn-sm" data-action="google-session-login" data-session="${session.id}" type="button">${icon('cloud')}Fazer login</button>`;
    }
    return `<div class="gs-row" data-session="${session.id}">
      <span class="stat-icon blue">${icon(session.icon)}</span>
      <div class="gs-copy">
        <strong>${esc(session.label)}</strong>
        <span class="small muted">${esc(session.detail)}</span>
        ${connected && email ? `<span class="gs-mail">${esc(email)}</span>` : ''}
      </div>
      <div class="gs-meta">
        <span class="status-line ${tone}"><span class="status-dot"></span>${label}</span>
        <span class="tiny muted">${esc(status)}</span>
        ${cloudText ? `<span class="tiny gs-cloud-text ${cloudText.indexOf('Não') === 0 ? 'is-error' : ''}">${esc(cloudText)}</span>` : ''}
      </div>
      <div class="gs-actions">${actions}</div>
    </div>`;
  }).join('');
}

function gsSettingsCardHtml() {
  gsMaybeHydrate();
  const cache = gsCache();
  const count = gsConnectedCount();
  const needsLogin = gsNeedsLoginCount();
  const host = gsHost();
  return `<section class="settings-card">
    <div class="settings-card-body">
      <div class="integration-settings-head">
        <span class="integration-settings-logo green">${icon('cloud')}</span>
        <div class="integration-settings-copy">
          <h2>Contas do Google Drive</h2>
          <p>Cada parte do Jaci pode usar uma conta Google diferente. Escolha a parte, fa&ccedil;a o login na janela do Jaci e pronto: a tela mostra o e-mail e a data da &uacute;ltima sincroniza&ccedil;&atilde;o, e o conte&uacute;do daquela parte &eacute; somado ao que j&aacute; est&aacute; no Drive, sem duplicar.</p>
        </div>
        <span class="shared-badge">${icon('cloud')}${count} de ${GS_SESSIONS.length} conectada${count === 1 ? '' : 's'}</span>
      </div>
      ${needsLogin ? `<div class="integration-settings-note is-warn">${icon('alert-triangle')}<span><strong>${needsLogin === 1 ? 'Uma conta precisa' : `${needsLogin} contas precisam`} entrar de novo.</strong> Enquanto isso, o Google Drive n&atilde;o recebe as mudan&ccedil;as dessa parte.</span></div>` : ''}
      ${host ? `<div class="gs-list">${gsRowsHtml()}</div>
      <div class="integration-settings-actions">
        <button class="btn btn-ghost btn-sm" data-action="google-session-refresh" type="button">${icon('refresh')}Atualizar lista</button>
        <button class="btn btn-secondary btn-sm" data-action="google-session-sync-all" type="button">${icon('cloud')}Sincronizar tudo</button>
        <span class="spacer"></span>
        <span class="tiny muted">${icon('lock')}A conta fica guardada s&oacute; neste computador.</span>
      </div>` : gsRowsHtml()}
      <div class="integration-settings-note">${icon('shield')}<span>O Jaci n&atilde;o pede chave de API, ID de cliente nem nada t&eacute;cnico. Cada login abre a janela do Google dentro do pr&oacute;prio Jaci e pode ser fechada a qualquer momento. O acesso fica guardado neste computador, &eacute; renovado sozinho enquanto o Jaci estiver em uso e pode ser apagado em <strong>Desconectar</strong>.</span></div>
    </div>
  </section>`;
}

function gsMaybeHydrate() {
  const cache = gsCache();
  if (cache.loaded || cache.loading) return;
  cache.loading = true;
  gsHydrate().then(() => {
    cache.loading = false;
    if (typeof render !== 'function') return;
    const naConfig = state.page === 'config' && state.settingsTab === 'integracoes';
    if (naConfig || state.page === 'guias') render(true);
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
      if (!guias || !guias.connected || guias.needsLogin) {
        state.guiasGoogle.accessToken = '';
        state.guiasGoogle.refreshToken = '';
        state.guiasGoogle.expiresAt = 0;
      }
    }
    /* Pede ao host para renovar os acessos em segundo plano. */
    if (typeof host.Warm === 'function') { try { await host.Warm(); } catch (error) { /* silencioso */ } }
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
        if (typeof cloudSyncArea === 'function') {
          cloudSyncArea(sessionId, { manual: true, quiet: true }).then(() => {
            if (sessionId === 'guias' && typeof guiasDriveSync === 'function') {
              return guiasDriveSync({ quiet: true });
            }
            return null;
          }).catch(() => null);
        }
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
  if (typeof cloudSyncArea === 'function') {
    const result = await cloudSyncArea(sessionId, { manual: true });
    if (sessionId === 'guias' && typeof guiasDriveSync === 'function') {
      await guiasDriveSync({ quiet: true });
    }
    return result;
  }
  if (sessionId === 'guias') {
    if (typeof guiasDriveSync === 'function') return guiasDriveSync({ quiet: true });
    return;
  }
  toast('A sincronização do Google está disponível no Jaci instalado.', 'error');
}

async function gsSyncAll() {
  const cache = gsCache();
  const ids = GS_SESSIONS
    .filter(session => {
      const item = cache.items[session.id];
      return item && item.connected && !item.needsLogin;
    })
    .map(session => session.id);
  if (!ids.length) {
    toast('Nenhuma conta conectada para sincronizar.');
    return;
  }
  toast(`Sincronizando ${ids.length} conta${ids.length === 1 ? '' : 's'} em segundo plano...`);
  for (const id of ids) {
    await cloudSyncArea(id, { manual: true, quiet: true }).catch(() => null);
    if (id === 'guias' && typeof guiasDriveSync === 'function') {
      await guiasDriveSync({ quiet: true }).catch(() => null);
    }
  }
  await gsHydrate(true).catch(() => null);
  gsAfterChange();
  toast('Sincronização concluída.');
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
  setTimeout(() => {
    gsHydrate().then(() => {
      if (typeof cloudAutoStart === 'function') cloudAutoStart();
    }).catch(() => null);
  }, 1200);
});
