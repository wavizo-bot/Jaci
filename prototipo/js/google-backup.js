'use strict';

/* ============================================================
   Google Drive — contas e backup
   ============================================================
   O Jaci pode guardar mais de uma conta Google. Cada conta tem o seu
   próprio token; só a conta ativa é usada nos backups. O arquivo vai
   para a pasta privada do aplicativo (appDataFolder), fora da lista
   normal do Drive, e pode ser listado, baixado ou restaurado.

   A chave do aplicativo (Client ID) é a mesma do Horizonte de Cuidado.
   O segredo do cliente não é mostrado na tela nem entra no backup; ele
   só é usado para renovar o acesso no próprio Google.
   ============================================================ */

const GACCT_SCOPES_LIST = 'openid email https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.appdata';

/* Segredos de cliente usados apenas na troca/renovação do token.
   Ficam fora do código, do Git, do pacote e do backup. Quando a integração
   for configurada, o host injeta window.JACI_GOOGLE_CLIENT_SECRETS em memória. */
const GACCT_CLIENT_SECRETS = (typeof window !== 'undefined' && window.JACI_GOOGLE_CLIENT_SECRETS) || {};

function gacctConfig() {
  if (!state.integrations) state.integrations = {};
  if (!state.integrations.google || typeof state.integrations.google !== 'object') {
    state.integrations.google = {};
  }
  const google = state.integrations.google;
  if (!Array.isArray(google.accounts)) google.accounts = [];
  if (!google.backup || typeof google.backup !== 'object') google.backup = { lastAt: '', fileName: '', size: 0 };
  return google;
}

function gacctClientId() {
  const google = gacctConfig();
  return google.clientId || '';
}

function gacctClientSecret(clientId) {
  return GACCT_CLIENT_SECRETS[clientId] || GACCT_CLIENT_SECRETS[gacctClientId()] || '';
}

function gacctAccounts() {
  return gacctConfig().accounts.filter(account => account && account.email && (account.refreshToken || account.accessToken));
}

function gacctActive() {
  const google = gacctConfig();
  const accounts = gacctAccounts();
  if (!accounts.length) return null;
  return accounts.find(account => account.email === google.activeEmail)
    || accounts.find(account => account.email === google.email)
    || accounts[0];
}

function gacctSetActive(email) {
  const google = gacctConfig();
  const account = gacctAccounts().find(item => item.email === email);
  if (!account) return false;
  google.activeEmail = account.email;
  google.email = account.email;
  google.connected = true;
  google.status = 'connected';
  gacctSave();
  return true;
}

function gacctSave() {
  if (typeof savePrefs === 'function') savePrefs();
}

function gacctUpsertAccount(account) {
  const google = gacctConfig();
  const index = google.accounts.findIndex(item => item && item.email === account.email);
  if (index >= 0) google.accounts[index] = { ...google.accounts[index], ...account };
  else google.accounts.push(account);
  google.activeEmail = account.email;
  google.email = account.email;
  google.connected = true;
  google.status = 'connected';
  gacctSave();
}

function gacctForget(email) {
  const google = gacctConfig();
  google.accounts = google.accounts.filter(item => item.email !== email);
  if (google.activeEmail === email) {
    const next = google.accounts[0];
    google.activeEmail = next ? next.email : '';
    google.email = next ? next.email : '';
    google.connected = Boolean(next);
    google.status = next ? 'connected' : 'pending';
  }
  gacctSave();
}

function gacctEmailFromIdToken(idToken) {
  try {
    const payload = String(idToken || '').split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(payload)).email || '';
  } catch (error) {
    return '';
  }
}

async function gacctHost() {
  return window.chrome && window.chrome.webview && window.chrome.webview.hostObjects
    ? window.chrome.webview.hostObjects.jaciHost
    : null;
}

async function gacctConnect() {
  const host = await gacctHost();
  if (!host || typeof host.StartGoogleLogin !== 'function') {
    toast('O login do Google está disponível no Jaci instalado.', 'error');
    return;
  }
  const clientId = gacctClientId();
  const clientSecret = gacctClientSecret(clientId);
  if (!clientSecret) {
    toast('Esta chave do Google não tem segredo configurado para renovar o acesso.', 'error');
    return;
  }
  try {
    toast('Abrindo o login do Google. Escolha a conta que deseja conectar…');
    const start = JSON.parse(String(await host.StartGoogleLogin(clientId) || '{}'));
    if (start.state === 'error') throw new Error(start.error || 'Não foi possível abrir o login do Google.');
    for (let attempt = 0; attempt < 180; attempt += 1) {
      await new Promise(resolve => setTimeout(resolve, 1000));
      const result = JSON.parse(String(await host.GetGoogleLoginResult() || '{}'));
      if (result.state === 'ok' && result.code) {
        const response = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: clientId,
            client_secret: clientSecret,
            code: result.code,
            redirect_uri: result.redirect,
            grant_type: 'authorization_code'
          })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.access_token) {
          throw new Error(data.error_description || data.error || 'O Google não devolveu o acesso.');
        }
        let email = gacctEmailFromIdToken(data.id_token);
        if (!email) {
          const info = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: { Authorization: `Bearer ${data.access_token}` }
          }).then(res => res.json()).catch(() => ({}));
          email = info.email || '';
        }
        if (!email) throw new Error('Não foi possível identificar a conta do Google.');
        gacctUpsertAccount({
          email,
          clientId,
          accessToken: data.access_token,
          refreshToken: data.refresh_token || '',
          expiresAt: Date.now() + ((Number(data.expires_in) || 3600) * 1000) - 60000,
          connectedAt: new Date().toISOString()
        });
        toast(`Conta ${email} conectada.`);
        render(true);
        return;
      }
      if (result.state === 'error') throw new Error(result.error || 'Login cancelado.');
    }
    throw new Error('Tempo esgotado no login do Google.');
  } catch (error) {
    toast(error.message || 'Não foi possível conectar a conta do Google.', 'error');
  }
}

async function gacctToken(force = false) {
  const account = gacctActive();
  if (!account) throw new Error('Conecte uma conta do Google primeiro.');
  if (!force && account.accessToken && Number(account.expiresAt) > Date.now() + 60000) return account.accessToken;
  if (!account.refreshToken) {
    if (account.accessToken) return account.accessToken;
    throw new Error('A conta do Google precisa ser conectada novamente.');
  }
  const clientId = account.clientId || gacctClientId();
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: gacctClientSecret(clientId),
      refresh_token: account.refreshToken,
      grant_type: 'refresh_token'
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || 'Não foi possível renovar o acesso ao Google Drive.');
  }
  account.accessToken = data.access_token;
  account.expiresAt = Date.now() + ((Number(data.expires_in) || 3600) * 1000) - 60000;
  gacctSave();
  return account.accessToken;
}

function gacctFormatSize(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}
function gacctFormatDate(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/* Monta o conteúdo do backup. Fica separado para o backup local usar o
   mesmo formato do Drive. */
function gacctBackupPayload() {
  if (typeof buildLocalBackupPayload === 'function') return buildLocalBackupPayload();
  return { app: 'Jaci', version: '0.1.0', kind: 'backup-drive', generatedAt: new Date().toISOString() };
}

function gacctBackupName() {
  const now = new Date();
  const p = value => String(value).padStart(2, '0');
  return `jaci-backup-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}.json`;
}

async function gacctUploadBackup(silent = false) {
  const token = await gacctToken();
  const payload = gacctBackupPayload();
  const text = JSON.stringify(payload, null, 2);
  const name = gacctBackupName();
  const boundary = `jaci${Date.now().toString(36)}`;
  const metadata = JSON.stringify({ name, parents: ['appDataFolder'], mimeType: 'application/json' });
  const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`
    + `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${text}\r\n--${boundary}--`;
  const response = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime,size', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': `multipart/related; boundary=${boundary}`
    },
    body
  });
  if (response.status === 401) throw new Error('A conexão com o Google expirou. Conecte novamente.');
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error && data.error.message || 'O Google Drive não aceitou o backup.');
  const google = gacctConfig();
  google.backup = { lastAt: new Date().toISOString(), fileName: data.name || name, size: text.length };
  google.lastSync = gacctFormatDate(google.backup.lastAt);
  google.status = 'connected';
  gacctSave();
  diagInfo('backup', 'Backup enviado ao Google Drive', {
    tamanhoKb: Math.max(1, Math.round(text.length / 1024))
  });
  if (!silent) toast(`Backup enviado ao Google Drive: ${google.backup.fileName}.`);
  return google.backup;
}

async function gacctListBackups() {
  const token = await gacctToken();
  const url = 'https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&pageSize=30'
    + '&orderBy=modifiedTime desc&fields=files(id,name,modifiedTime,size)&q=trashed=false';
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new Error('A conexão com o Google expirou. Conecte novamente.');
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error && data.error.message || 'Não foi possível listar os backups.');
  return Array.isArray(data.files) ? data.files : [];
}

async function gacctDownloadFile(fileId) {
  const token = await gacctToken();
  const response = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!response.ok) throw new Error('Não foi possível baixar o backup do Google Drive.');
  return response.text();
}

async function gacctBackupNow() {
  try {
    toast('Enviando o backup para o Google Drive…');
    await gacctUploadBackup();
    render(true);
  } catch (error) {
    diagErro('backup', 'O backup para o Google Drive falhou', {
      erro: jaciDiagMensagemErro(error)
    });
    toast(error.message || 'Não foi possível enviar o backup.', 'error');
  }
}

async function gacctOpenBackupsModal() {
  const account = gacctActive();
  if (!account) {
    toast('Conecte uma conta do Google antes de ver os backups.', 'error');
    return;
  }
  const google = gacctConfig();
  showModal({
    title: 'Backups no Google Drive',
    subtitle: `Conta ${account.email} • pasta privada do aplicativo`,
    size: 'modal-md',
    body: `<div id="gacct-backup-list"><p class="small muted">Carregando backups…</p></div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>
      <button class="btn btn-primary" data-action="google-backup-now" type="button">${icon('cloud')}Enviar backup agora</button>`
  });
  try {
    const files = await gacctListBackups();
    const box = document.getElementById('gacct-backup-list');
    if (!box) return;
    box.innerHTML = files.length
      ? `<div class="gacct-list">${files.map(file => `<div class="gacct-row">
          <div class="gacct-row-main"><strong>${esc(file.name)}</strong><span class="tiny muted">${esc(gacctFormatDate(file.modifiedTime))} • ${esc(gacctFormatSize(file.size))}</span></div>
          <div class="gacct-row-actions">
            <button class="btn btn-ghost btn-sm" data-action="google-backup-download" data-file="${esc(file.id)}" type="button">${icon('download')}Baixar</button>
            <button class="btn btn-secondary btn-sm" data-action="google-backup-restore" data-file="${esc(file.id)}" type="button">${icon('refresh')}Restaurar</button>
          </div>
        </div>`).join('')}</div>`
      : `<p class="small muted">Nenhum backup nesta conta ainda.${google.backup && google.backup.lastAt ? ` O último envio foi em ${esc(gacctFormatDate(google.backup.lastAt))}.` : ''}</p>`;
  } catch (error) {
    const box = document.getElementById('gacct-backup-list');
    if (box) box.innerHTML = `<p class="small muted">${esc(error.message || 'Não foi possível listar os backups.')}</p>`;
  }
}

async function gacctDownloadBackupFile(fileId) {
  try {
    const text = await gacctDownloadFile(fileId);
    downloadFile(`jaci-backup-${Date.now()}.json`, text, 'application/json;charset=utf-8');
    toast('Backup baixado para este computador.');
  } catch (error) {
    toast(error.message || 'Não foi possível baixar o backup.', 'error');
  }
}

function gacctAskRestore(fileId) {
  showModal({
    title: 'Restaurar backup',
    subtitle: 'Os dados atuais serão substituídos pelos do arquivo escolhido.',
    size: 'modal-sm',
    body: `<div class="stack">
      <p class="small">O Jaci vai buscar o arquivo no Google Drive e aplicar as visitas, anotações, grupos, cuidados, dimensionamentos e a agenda própria que estão nele.</p>
      <div class="note">${icon('alert-triangle')}<span>A base de cadastros e os relatórios baixados do SISS não fazem parte do backup e continuam como estão. Faça uma cópia local antes se tiver dúvida.</span></div>
    </div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" data-action="google-backup-restore-confirm" data-file="${esc(fileId)}" type="button">${icon('refresh')}Restaurar agora</button>`
  });
}

async function gacctRestoreBackup(fileId) {
  try {
    const text = await gacctDownloadFile(fileId);
    let payload;
    try { payload = JSON.parse(text); }
    catch (error) { throw new Error('O arquivo do Drive não é um backup válido do Jaci.'); }
    if (!payload || payload.app !== 'Jaci') throw new Error('Este arquivo não foi gerado pelo Jaci.');
    if (typeof applyLocalBackupPayload === 'function') applyLocalBackupPayload(payload);
    closeModal();
    savePrefs();
    render(true);
    diagInfo('backup', 'Backup do Google Drive restaurado', {
      tamanhoKb: Math.max(1, Math.round(text.length / 1024)),
      geradoEm: payload.generatedAt ? String(payload.generatedAt).slice(0, 10) : undefined
    });
    toast('Backup restaurado. Confira os dados antes de continuar.');
  } catch (error) {
    diagErro('backup', 'A restauração do backup falhou', { erro: jaciDiagMensagemErro(error) });
    toast(error.message || 'Não foi possível restaurar o backup.', 'error');
  }
}

/* Cartão de contas Google na tela de Integrações. */
function gacctAccountsHtml() {
  const google = gacctConfig();
  const accounts = gacctAccounts();
  const active = gacctActive();
  const chips = accounts.map(account => `<button class="gacct-chip ${active && active.email === account.email ? 'is-active' : ''}" data-action="google-account-switch" data-email="${esc(account.email)}" type="button" title="Usar esta conta">
      <span class="gacct-chip-mail">${icon(active && active.email === account.email ? 'check-circle' : 'user')}${esc(account.email)}</span>
      ${active && active.email === account.email ? '<span class="tiny">ativa</span>' : ''}
      <span class="gacct-chip-x" data-action="google-account-forget" data-email="${esc(account.email)}" role="button" title="Desconectar esta conta">×</span>
    </button>`).join('');
  const last = google.backup && google.backup.lastAt
    ? `Último backup: ${esc(gacctFormatDate(google.backup.lastAt))} • ${esc(google.backup.fileName || '')}`
    : 'Nenhum backup enviado ainda.';
  return `<div class="gacct-box">
    <div class="gacct-head">
      <div class="gacct-accounts">${accounts.length ? chips : '<span class="tiny muted">Nenhuma conta conectada.</span>'}</div>
      <button class="btn btn-secondary btn-sm" data-action="google-account-connect" type="button">${icon('plus')}Conectar conta</button>
    </div>
    <div class="gacct-actions">
      <button class="btn btn-primary btn-sm" data-action="google-backup-now" type="button" ${accounts.length ? '' : 'disabled'}>${icon('cloud')}Backup agora</button>
      <button class="btn btn-secondary btn-sm" data-action="google-backup-list" type="button" ${accounts.length ? '' : 'disabled'}>${icon('database')}Ver backups</button>
      <span class="spacer"></span>
      <span class="tiny muted">${esc(last)}</span>
    </div>
  </div>`;
}
