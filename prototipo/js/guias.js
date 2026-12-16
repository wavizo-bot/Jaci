'use strict';

/* ============================================================
   Guias de exames externos
   ------------------------------------------------------------
   O Acompanha Digital registra as guias de exames feitos em
   outras unidades — coisas que não aparecem no SISS. O Jaci lê
   o mesmo backup (arquivo JSON ou Google Drive), permite o
   registro manual e mostra as guias junto do cadastro da pessoa.
   ============================================================ */

/* Cliente OAuth configurado pela equipe. O ID pode ficar no Perfil; o segredo
   só existe em memória quando o host o injeta. Nada disso entra no Git. */
const GUIAS_GOOGLE_CLIENT_ID = (typeof window !== 'undefined' && window.JACI_GUIAS_CLIENT_ID) || '';
const GUIAS_GOOGLE_CLIENT_SECRET = (typeof window !== 'undefined' && window.JACI_GUIAS_CLIENT_SECRET) || '';
const GUIAS_DRIVE_FILE = 'acompanha-digital-backup.json';

const GUIAS_SITUACOES = {
  comigo: { label: 'Comigo', tone: 'amber' },
  entregue: { label: 'Entregue', tone: 'green' },
  devolvido: { label: 'Devolvido', tone: 'clay' },
  'posso-ajudar': { label: 'Posso ajudar', tone: 'blue' }
};

const GUIAS_CHIPS = [
  { key: 'comigo', label: 'Comigo', group: 'situacoes' },
  { key: 'entregue', label: 'Entregue', group: 'situacoes' },
  { key: 'devolvido', label: 'Devolvido', group: 'situacoes' },
  { key: 'posso-ajudar', label: 'Posso ajudar', group: 'situacoes' },
  { key: 'passou', label: 'Data passou', group: 'datas' },
  { key: 'porvir', label: 'Data por vir', group: 'datas' }
];

function guiasEnsureState() {
  if (!Array.isArray(state.examGuides)) state.examGuides = [];
  if (!Array.isArray(state.deletedGuides)) state.deletedGuides = [];
  if (!state.guiasUi || typeof state.guiasUi !== 'object') {
    state.guiasUi = { query: '', situacoes: [], datas: [], order: 'data' };
  }
  const ui = state.guiasUi;
  /* Migração silenciosa do filtro antigo (um select de cada vez). */
  if (!Array.isArray(ui.situacoes)) {
    ui.situacoes = ui.situacao ? [ui.situacao] : [];
  }
  if (!Array.isArray(ui.datas)) {
    ui.datas = ui.periodo === 'futuras' ? ['porvir'] : ui.periodo === 'atrasadas' ? ['passou'] : [];
  }
  delete ui.situacao;
  delete ui.periodo;
  if (ui.order !== 'nome') ui.order = 'data';
  if (typeof ui.query !== 'string') ui.query = '';
  if (!state.guiasSync || typeof state.guiasSync !== 'object') {
    state.guiasSync = { source: '', fileName: '', when: '', count: 0, generatedAt: '', usuario: '', unidade: '' };
  }
  if (!state.guiasGoogle || typeof state.guiasGoogle !== 'object') {
    state.guiasGoogle = { email: '', accessToken: '', refreshToken: '', expiresAt: 0 };
  }
  return ui;
}

function guiasGoogleState() {
  guiasEnsureState();
  return state.guiasGoogle;
}

function guiasGoogleConnected() {
  const host = typeof gsCache === 'function' ? gsCache() : null;
  const session = host && host.items ? host.items.guias : null;
  if (session && session.connected) return true;
  const g = guiasGoogleState();
  return Boolean(g.refreshToken || (g.accessToken && Number(g.expiresAt) > Date.now()));
}

function guiasOnlyDigits(value) {
  return String(value || '').replace(/\D+/g, '');
}

function guiasNorm(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function guiasNormalizeItem(raw) {
  const item = raw || {};
  const cadastro = guiasOnlyDigits(item.cadastro);
  const nome = String(item.nome || '').trim();
  const exame = String(item.exame || '').trim();
  const data = String(item.data || '').slice(0, 10);
  const id = String(item.id != null && item.id !== '' ? item.id : `${cadastro || guiasNorm(nome)}|${exame}|${data}`);
  return {
    id,
    cadastro,
    nome,
    endereco: String(item.endereco || '').trim(),
    local: String(item.local || '').trim(),
    exame,
    data,
    hora: String(item.hora || '').trim(),
    situacao: String(item.situacao || '').trim(),
    entregueData: String(item.entregueData || '').slice(0, 10),
    entregueQuem: String(item.entregueQuem || '').trim(),
    tentativas: Array.isArray(item.tentativas) ? item.tentativas.filter(Boolean).map(value => String(value).slice(0, 10)) : [],
    registradoEm: String(item.registradoEm || '').slice(0, 10),
    avisado: item.avisado === true,
    manual: item.manual === true
  };
}

/* Lê o JSON exportado pelo Acompanha Digital (ou o backup do Drive).
   Só a lista de guias é aproveitada; o resto continua no programa de origem.
   Guias registradas à mão no Jaci são preservadas na sincronização. */
function guiasApplyPayload(payload, meta = {}) {
  if (!payload || !Array.isArray(payload.guias)) {
    throw new Error('Este arquivo não tem a lista de guias do Acompanha Digital.');
  }
  const imported = payload.guias
    .map(guiasNormalizeItem)
    .filter(item => item.nome || item.cadastro);
  const previous = state.examGuides.slice();
  const deleted = new Set((Array.isArray(state.deletedGuides) ? state.deletedGuides : []).map(String));
  const byId = new Map();
  imported.forEach(item => {
    if (!deleted.has(String(item.id))) byId.set(item.id, item);
  });
  /* Guias manuais (ou editadas no Jaci) vencem o arquivo, para não sumirem.
     Guias que já existem localmente e não vieram no arquivo continuam aqui:
     o backup de outra conta ou de outro computador não apaga o acervo. */
  previous.forEach(item => {
    if (!item || deleted.has(String(item.id))) return;
    if (item.manual || !byId.has(item.id)) byId.set(item.id, item);
  });
  const list = [...byId.values()];
  state.examGuides = list;
  const manualCount = list.filter(item => item.manual).length;
  state.guiasSync = {
    source: meta.source || 'arquivo',
    fileName: meta.fileName || '',
    when: new Date().toISOString(),
    count: list.length,
    manualCount,
    generatedAt: String(payload.geradoEm || ''),
    usuario: String(payload.usuario || ''),
    unidade: String(payload.unidade || '')
  };
  savePrefs();
  if (typeof cloudPushArea === 'function') cloudPushArea('guias').catch(() => null);
  return list.length;
}

/* Depois de qualquer edição local, leva a parte das guias para a conta Google
   conectada sem esperar o usuário abrir Configurações. */
function guiasSyncSoon() {
  if (typeof cloudPushArea === 'function') cloudPushArea('guias').catch(() => null);
}

function guiasImportText(text, meta = {}) {
  let payload;
  try {
    payload = JSON.parse(String(text || '').replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new Error('O arquivo escolhido não é um JSON válido do Acompanha Digital.');
  }
  return guiasApplyPayload(payload, meta);
}

function guiasImportFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const total = guiasImportText(reader.result, { source: 'arquivo', fileName: file.name });
      render(true);
      toast(`${total} guia${total === 1 ? '' : 's'} de exame importada${total === 1 ? '' : 's'} do Acompanha Digital.`);
    } catch (error) {
      toast(error.message || 'Não foi possível ler o arquivo.', 'error');
    }
  };
  reader.onerror = () => toast('Não foi possível abrir o arquivo escolhido.', 'error');
  reader.readAsText(file, 'utf-8');
}

/* ---------------- Google Drive ---------------- */

function guiasGoogleEmailFromToken(idToken) {
  try {
    const payload = String(idToken || '').split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(payload)).email || '';
  } catch (error) {
    return '';
  }
}

async function guiasDriveToken(force = false) {
  const g = guiasGoogleState();
  if (!force && g.accessToken && Number(g.expiresAt) > Date.now() + 60000) return g.accessToken;
  /* No Jaci instalado o acesso fica no host, que renova com a
     conta escolhida em Configuracoes > Integracoes. A pagina nunca
     ve o segredo do cliente. A renovacao roda em segundo plano para
     nao prender a janela. */
  const host = guiasGoogleHost();
  if (host && typeof host.BeginToken === 'function') {
    let result = JSON.parse(String(await host.BeginToken('guias') || '{}'));
    if (result.state === 'working') {
      for (let attempt = 0; attempt < 240; attempt += 1) {
        await new Promise(resolve => setTimeout(resolve, 250));
        result = JSON.parse(String(await host.TokenState('guias') || '{}'));
        if (result.state === 'ok' && result.token) break;
        if (result.state === 'error') throw new Error(result.error || 'Conecte o Google Drive primeiro.');
      }
    }
    if (result.state !== 'ok' || !result.token) {
      throw new Error(result.error || 'Conecte o Google Drive primeiro.');
    }
    g.accessToken = result.token;
    g.expiresAt = Date.now() + 3000000;
    if (result.email) g.email = result.email;
    return g.accessToken;
  }
  if (!g.refreshToken) throw new Error('Conecte o Google Drive primeiro.');
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: GUIAS_GOOGLE_CLIENT_ID,
      client_secret: GUIAS_GOOGLE_CLIENT_SECRET,
      refresh_token: g.refreshToken,
      grant_type: 'refresh_token'
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || 'Não foi possível renovar o acesso ao Google Drive.');
  }
  g.accessToken = data.access_token;
  g.expiresAt = Date.now() + ((Number(data.expires_in) || 3600) * 1000) - 60000;
  savePrefs();
  return g.accessToken;
}

async function guiasExchangeCode(code, redirect) {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: GUIAS_GOOGLE_CLIENT_ID,
      client_secret: GUIAS_GOOGLE_CLIENT_SECRET,
      code,
      redirect_uri: redirect,
      grant_type: 'authorization_code'
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || 'O Google não devolveu o acesso.');
  }
  const g = guiasGoogleState();
  g.accessToken = data.access_token;
  if (data.refresh_token) g.refreshToken = data.refresh_token;
  g.expiresAt = Date.now() + ((Number(data.expires_in) || 3600) * 1000) - 60000;
  if (data.id_token) g.email = guiasGoogleEmailFromToken(data.id_token) || g.email;
  savePrefs();
  return g;
}

function guiasHost() {
  return window.chrome && window.chrome.webview && window.chrome.webview.hostObjects
    ? window.chrome.webview.hostObjects.jaciHost
    : null;
}

function guiasGoogleHost() {
  return window.chrome && window.chrome.webview && window.chrome.webview.hostObjects
    ? window.chrome.webview.hostObjects.jaciGoogle
    : null;
}

async function guiasGoogleLogin() {
  const google = guiasGoogleHost();
  if (google && typeof google.StartLogin === 'function' && typeof gsLogin === 'function') {
    gsLogin('guias');
    return;
  }
  const host = guiasHost();
  if (!host || typeof host.StartGoogleLogin !== 'function') {
    toast('O login do Google Drive está disponível no Jaci instalado.', 'error');
    return;
  }
  try {
    toast('Abrindo o login do Google no navegador…');
    const startRaw = await host.StartGoogleLogin(GUIAS_GOOGLE_CLIENT_ID);
    const start = JSON.parse(String(startRaw || '{}'));
    if (start.state === 'error') throw new Error(start.error || 'Não foi possível abrir o login do Google.');
    for (let attempt = 0; attempt < 180; attempt += 1) {
      await new Promise(resolve => setTimeout(resolve, 1000));
      const raw = await host.GetGoogleLoginResult();
      const result = JSON.parse(String(raw || '{}'));
      if (result.state === 'ok' && result.code) {
        await guiasExchangeCode(result.code, result.redirect);
        toast('Google Drive conectado.');
        render(true);
        return;
      }
      if (result.state === 'error') throw new Error(result.error || 'Login cancelado.');
    }
    throw new Error('Tempo esgotado no login do Google.');
  } catch (error) {
    toast(error.message || 'Não foi possível conectar o Google Drive.', 'error');
  }
}

async function guiasGoogleDisconnect() {
  const google = guiasGoogleHost();
  if (google && typeof google.Forget === 'function') {
    try { await google.Forget('guias'); } catch (error) { /* segue limpando a tela */ }
  }
  state.guiasGoogle = { email: '', accessToken: '', refreshToken: '', expiresAt: 0 };
  savePrefs();
  if (typeof gsHydrate === 'function') await gsHydrate(true).catch(() => null);
  render(true);
  toast('Google Drive desconectado. As guias já importadas continuam neste computador.');
}

async function guiasDriveRequest(path, token) {
  const response = await fetch(path, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new Error('A conexão com o Google expirou. Conecte novamente.');
  if (!response.ok) throw new Error('O Google Drive não respondeu como esperado.');
  return response;
}

async function guiasDriveFindFile(token) {
  const queries = [
    `name='${GUIAS_DRIVE_FILE}' and trashed=false`,
    "name contains 'Acompanha-Digital' and trashed=false",
    "mimeType='application/json' and trashed=false"
  ];
  for (const query of queries) {
    const url = 'https://www.googleapis.com/drive/v3/files?pageSize=10&orderBy=modifiedTime desc'
      + `&fields=${encodeURIComponent('files(id,name,modifiedTime)')}`
      + `&q=${encodeURIComponent(query)}`;
    const response = await guiasDriveRequest(url, token);
    const data = await response.json().catch(() => ({}));
    const files = Array.isArray(data.files) ? data.files : [];
    if (files.length) return files[0];
  }
  return null;
}

async function guiasDriveSync(options = {}) {
  const quiet = options && options.quiet === true;
  try {
    const token = await guiasDriveToken();
    if (!quiet) toast('Procurando o backup do Acompanha Digital no Google Drive…');
    const file = await guiasDriveFindFile(token);
    if (!file) {
      /* Sem backup não é erro quando o login só quer sincronizar as guias
         entre os computadores pela pasta do Jaci no Drive. */
      if (quiet) {
        if (typeof cloudSyncArea === 'function') await cloudSyncArea('guias', { quiet: true }).catch(() => null);
        return false;
      }
      throw new Error('Nenhum backup do Acompanha Digital foi encontrado nesta conta do Google.');
    }
    const response = await guiasDriveRequest(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`,
      token
    );
    const text = await response.text();
    const total = guiasImportText(text, { source: 'drive', fileName: file.name });
    const google = guiasGoogleHost();
    if (google && typeof google.MarkSync === 'function') {
      try { await google.MarkSync('guias', new Date().toISOString()); } catch (error) { /* data local e suficiente */ }
      if (typeof gsHydrate === 'function') await gsHydrate(true).catch(() => null);
    }
    if (typeof cloudPushArea === 'function') await cloudPushArea('guias').catch(() => null);
    if (typeof render === 'function') render(true);
    if (!quiet) toast(`${total} guia${total === 1 ? '' : 's'} de exame atualizada${total === 1 ? '' : 's'} pelo Google Drive.`);
    return true;
  } catch (error) {
    if (!quiet) toast(error.message || 'Não foi possível sincronizar com o Google Drive.', 'error');
    /* Mesmo sem o backup do Acompanha Digital, a pasta do Jaci no Drive
       continua valendo para sincronizar as guias entre computadores. */
    if (typeof cloudSyncArea === 'function') {
      try { await cloudSyncArea('guias', { quiet: true }); } catch (error2) { /* silencioso */ }
    }
    return false;
  }
}

/* ---------------- Datas e horas digitadas ---------------- */

/* Data: ddmma (4) presume o ano do aparelho, ddmmaa (6) usa 20aa,
   ddmmaaaa (8) usa o ano completo. */
function guiasDateISOFromText(text) {
  const digits = guiasOnlyDigits(text);
  if (digits.length !== 4 && digits.length !== 6 && digits.length !== 8) return '';
  const dd = digits.slice(0, 2);
  const mm = digits.slice(2, 4);
  let aa;
  if (digits.length === 4) aa = String(new Date().getFullYear());
  else if (digits.length === 6) aa = `20${digits.slice(4, 6)}`;
  else aa = digits.slice(4, 8);
  const dia = Number(dd);
  const mes = Number(mm);
  const ano = Number(aa);
  if (mes < 1 || mes > 12 || dia < 1 || ano < 1900 || ano > 2199) return '';
  const bissexto = (ano % 4 === 0 && (ano % 100 !== 0 || ano % 400 === 0));
  const dias = [31, bissexto ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (dia > dias[mes - 1]) return '';
  return `${aa}-${mm}-${dd}`;
}

function guiasFormatDateTyping(text) {
  const digits = guiasOnlyDigits(text).slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  if (digits.length <= 6) return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4, 8)}`;
}

function guiasHoraFinal(text) {
  const digits = guiasOnlyDigits(text).slice(0, 4);
  if (!digits) return '';
  if (digits.length <= 2) {
    const hora = Number(digits);
    return hora >= 1 && hora <= 23 ? `${String(hora).padStart(2, '0')}h00` : '';
  }
  const hora = Number(digits.slice(0, 2));
  const minuto = Number(digits.slice(2, 4));
  if (hora < 0 || hora > 23 || minuto < 0 || minuto > 59) return '';
  return `${String(hora).padStart(2, '0')}h${String(minuto).padStart(2, '0')}`;
}

function guiasFormatHoraTyping(text) {
  const digits = guiasOnlyDigits(text).slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}h${digits.slice(2)}`;
}

/* ---------------- Leitura para as telas ---------------- */

function guiasStatus(item) {
  return GUIAS_SITUACOES[item.situacao] || { label: item.situacao || 'Sem situação', tone: 'gray' };
}

function guiasIsLate(item) {
  return Boolean(item.data && item.data < TODAY && item.situacao !== 'entregue' && item.situacao !== 'devolvido');
}

function guiasDatePassed(item) {
  return Boolean(item.data && item.data < TODAY);
}

function guiasSortValue(item) {
  if (!item.data) return '9999-99-99';
  return `${item.data} ${item.hora || ''}`;
}

function guiasFiltered() {
  const ui = guiasEnsureState();
  const term = guiasNorm(ui.query);
  const digits = guiasOnlyDigits(ui.query);
  let list = state.examGuides.slice();
  if (term) {
    list = list.filter(item => {
      if (digits && item.cadastro.includes(digits)) return true;
      return guiasNorm(item.nome).includes(term)
        || guiasNorm(item.exame).includes(term)
        || guiasNorm(item.local).includes(term)
        || guiasNorm(item.endereco).includes(term);
    });
  }
  if (ui.situacoes.length) list = list.filter(item => ui.situacoes.includes(item.situacao));
  if (ui.datas.length) {
    list = list.filter(item => {
      if (!item.data) return false;
      const passou = guiasDatePassed(item);
      return (passou && ui.datas.includes('passou')) || (!passou && ui.datas.includes('porvir'));
    });
  }
  const byDate = (a, b) => guiasSortValue(a).localeCompare(guiasSortValue(b));
  const byName = (a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR');
  list.sort(ui.order === 'nome' ? (a, b) => byName(a, b) || byDate(a, b) : (a, b) => byDate(a, b) || byName(a, b));
  return list;
}

function guiasDateLabel(item) {
  if (!item.data) return '<span class="muted small">Sem data</span>';
  const late = guiasIsLate(item);
  return `<span class="guias-date ${late ? 'is-late' : ''}">${esc(fmtDateShort(item.data))}${item.hora ? ` • ${esc(item.hora)}` : ''}</span>`;
}

function guiasRow(item) {
  const status = guiasStatus(item);
  const late = guiasIsLate(item);
  const cadastro = item.cadastro
    ? `<button class="consulta-cadastro" type="button" data-guias-action="copy-cadastro" data-cadastro="${esc(item.cadastro)}" title="Copiar o número de cadastro">${esc(item.cadastro)}</button>`
    : '<span class="muted small">Sem cadastro</span>';
  const tentativas = item.tentativas.length
    ? `<span class="consulta-person-detail">Tentativas: ${item.tentativas.map(value => esc(fmtDateShort(value))).join(', ')}</span>`
    : '';
  const entrega = item.situacao === 'entregue'
    ? `<span class="small">${item.entregueData ? esc(fmtDateShort(item.entregueData)) : 'sem data'}${item.entregueQuem ? `<br><span class="muted">${esc(item.entregueQuem)}</span>` : ''}</span>`
    : (item.avisado ? '<span class="small">Avisado</span>' : '<span class="muted small">—</span>');
  const open = item.cadastro
    ? `<button class="btn btn-ghost btn-sm" type="button" data-guias-action="open-cadastro" data-cadastro="${esc(item.cadastro)}">${icon('user')}Abrir</button>`
    : '';
  const edit = `<button class="btn btn-ghost btn-sm" type="button" data-guias-action="edit-guide" data-guia-id="${esc(item.id)}" title="Editar esta guia">${icon('edit')}Editar</button>`;
  return `<tr>
    <td><span class="consulta-person-name">${esc(item.nome || 'Sem nome')}</span>${item.endereco ? `<span class="consulta-person-detail">${esc(item.endereco)}</span>` : ''}<span class="consulta-person-detail">${cadastro}</span>${tentativas}</td>
    <td><strong>${esc(item.exame || 'Exame não informado')}</strong>${late ? '<span class="guias-late">ATRASADA</span>' : ''}${item.manual ? '<span class="guias-tag-manual">Manual</span>' : ''}</td>
    <td>${item.local ? esc(item.local) : '<span class="muted small">Não informado</span>'}</td>
    <td>${guiasDateLabel(item)}</td>
    <td>${tag(status.label, status.tone)}</td>
    <td>${entrega}</td>
    <td class="guias-actions">${open}${edit}</td>
  </tr>`;
}

function guiasSummaryHtml() {
  const list = state.examGuides;
  const comigo = list.filter(item => item.situacao === 'comigo').length;
  const entregue = list.filter(item => item.situacao === 'entregue').length;
  const ajudar = list.filter(item => item.situacao === 'posso-ajudar').length;
  const atrasadas = list.filter(guiasIsLate).length;
  const card = (label, value, tone) => `<div class="summary-tile ${tone}"><strong>${value}</strong><span>${label}</span></div>`;
  return `<div class="report-summary guias-summary">
    ${card('Guias no total', list.length, '')}
    ${card('Comigo', comigo, 'amber')}
    ${card('Entregues', entregue, 'blue')}
    ${card('Posso ajudar', ajudar, '')}
    ${card('Atrasadas', atrasadas, atrasadas ? 'clay' : '')}
  </div>`;
}

function guiasSyncNote() {
  const sync = state.guiasSync;
  const g = guiasGoogleState();
  const manualCount = state.examGuides.filter(item => item.manual).length;
  const drive = guiasGoogleConnected()
    ? `<span class="status-line is-on"><span class="status-dot"></span>Google Drive${g.email ? ` • ${esc(g.email)}` : ''}</span>`
    : '<span class="status-line"><span class="status-dot"></span>Google Drive não conectado</span>';
  const last = sync.when
    ? `Última leitura em ${esc(fmtDateShort(String(sync.when).slice(0, 10)))}${sync.fileName ? ` • ${esc(sync.fileName)}` : ''}`
    : 'Nenhum arquivo lido ainda.';
  return `<div class="guias-sync">
    <div class="guias-sync-copy">${icon('cloud')}<span><strong>${esc(last)}</strong><span>${sync.usuario ? `${esc(sync.usuario)} • ` : ''}${sync.unidade ? esc(sync.unidade) : 'Acompanha Digital'}${manualCount ? ` • ${manualCount} guia${manualCount === 1 ? '' : 's'} registrada${manualCount === 1 ? '' : 's'} à mão` : ''}</span></span></div>
    ${drive}
  </div>`;
}

function guiasChipsHtml() {
  const ui = state.guiasUi;
  return `<div class="guias-chips" role="group" aria-label="Filtros rápidos das guias">
    ${GUIAS_CHIPS.map(chip => {
      const active = ui[chip.group].includes(chip.key);
      return `<button class="chip ${active ? 'is-active' : ''}" type="button" data-guias-action="chip" data-chip-group="${chip.group}" data-chip-key="${chip.key}" aria-pressed="${active ? 'true' : 'false'}">${chip.group === 'datas' ? icon('calendar') : ''}${esc(chip.label)}</button>`;
    }).join('')}
    ${(ui.situacoes.length || ui.datas.length) ? `<button class="chip chip-clear" type="button" data-guias-action="chip-clear">${icon('x')}Limpar filtros</button>` : ''}
  </div>`;
}

function renderGuias() {
  guiasEnsureState();
  /* A tela de Guias usa a mesma conta de Configurações > Integrações.
     Ao abrir a página, confere as contas do computador para o botão já
     nascer certo — conectado ou pedindo login. */
  if (typeof gsMaybeHydrate === 'function') gsMaybeHydrate();
  const ui = state.guiasUi;
  const list = guiasFiltered();
  const total = state.examGuides.length;
  const header = pageHeader({
    eyebrow: 'Guias de exames externos',
    title: 'Guias de exames',
    description: 'Exames feitos em outras unidades que não aparecem no SISS. Registre à mão ou leia do Acompanha Digital.',
    actions: `<button class="btn btn-primary" data-guias-action="add-guide" type="button">${icon('plus')}Adicionar guia</button>
      <button class="btn btn-ghost" data-guias-action="print" type="button">${icon('printer')}Imprimir</button>
      <button class="btn btn-ghost" data-guias-action="import-file" type="button">${icon('upload')}Importar arquivo</button>
      <button class="btn btn-secondary" data-guias-action="${guiasGoogleConnected() ? 'drive-sync' : 'google-login'}" type="button">${icon('cloud')}${guiasGoogleConnected() ? 'Sincronizar Drive' : 'Conectar Google Drive'}</button>`
  });
  const input = `<input type="file" id="guias-file" accept=".json,application/json" hidden>`;

  if (!total) {
    return `<div class="page guias-page">
      ${header}
      ${input}
      ${guiasSyncNote()}
      <div class="registry-empty-state is-base-empty" style="padding:2.5rem 1rem">
        ${icon('clipboard')}
        <strong>Nenhuma guia de exame guardada neste computador</strong>
        <span>${guiasGoogleConnected() ? 'A conta do Google Drive já está conectada. Sincronize para ler o backup do Acompanha Digital, ou adicione a primeira guia à mão.' : 'Adicione a primeira à mão, importe o JSON exportado pelo Acompanha Digital ou conecte o Google Drive para ler o backup.'}</span>
        <button class="btn btn-primary btn-sm" data-guias-action="add-guide" type="button">${icon('plus')}Adicionar guia</button>
        <button class="btn btn-secondary btn-sm" data-guias-action="import-file" type="button">${icon('upload')}Importar arquivo</button>
        <button class="btn btn-secondary btn-sm" data-guias-action="${guiasGoogleConnected() ? 'drive-sync' : 'google-login'}" type="button">${icon('cloud')}${guiasGoogleConnected() ? 'Sincronizar Drive' : 'Conectar Google Drive'}</button>
      </div>
      ${guiasGoogleConnected() ? '<p class="tiny muted" style="text-align:center">A conta conectada não tem um backup do Acompanha Digital. Importe o arquivo manualmente ou gere o backup no celular.</p>' : ''}
    </div>`;
  }

  return `<div class="page guias-page">
    ${header}
    ${input}
    ${guiasSyncNote()}
    ${guiasSummaryHtml()}
    ${guiasChipsHtml()}
    <section class="consultas-filters" aria-label="Filtros das guias de exames">
      <div class="consultas-filters-head">
        <span class="consultas-filter-label">${icon('filter')}Filtros</span>
        <span class="consultas-filters-summary">${list.length.toLocaleString('pt-BR')} de ${total.toLocaleString('pt-BR')} guias</span>
        <span class="spacer"></span>
        ${guiasGoogleConnected() ? `<button class="btn btn-ghost btn-sm" data-guias-action="drive-sync" type="button">${icon('refresh')}Atualizar do Drive</button>` : ''}
      </div>
      <div class="consultas-filters-body">
        <div class="consultas-filter-block">
          <span class="consultas-filter-label">Buscar</span>
          <input class="input input-block" id="guias-search" type="search" value="${esc(ui.query)}" placeholder="Nome, cadastro, exame, local ou endereço" autocomplete="off">
        </div>
        <div class="consultas-filter-block">
          <span class="consultas-filter-label">Ordenar</span>
          <select class="select input-block" id="guias-order">
            <option value="data" ${ui.order === 'data' ? 'selected' : ''}>Data do exame</option>
            <option value="nome" ${ui.order === 'nome' ? 'selected' : ''}>Nome da pessoa</option>
          </select>
        </div>
      </div>
    </section>
    ${list.length ? `<div class="table-wrap guias-table-wrap">
      <table class="table guias-table">
        <thead><tr><th>Pessoa</th><th>Exame</th><th>Local</th><th>Data e hora</th><th>Situação</th><th>Entrega</th><th></th></tr></thead>
        <tbody>${list.map(guiasRow).join('')}</tbody>
      </table>
    </div>` : `<div class="registry-empty-state">
      ${icon('search')}
      <strong>Nenhuma guia com estes filtros</strong>
      <span>Troque os filtros, limpe a busca ou toque em “Limpar filtros”.</span>
    </div>`}
    <p class="tiny muted" style="margin-top:.6rem">As guias ficam neste computador. O Google Drive é usado só para ler o backup do Acompanha Digital; nenhuma guia é enviada pelo Jaci.</p>
  </div>`;
}

/* Bloco dentro da ficha do cadastro. */
function patientGuias(patient) {
  guiasEnsureState();
  if (!state.examGuides.length) return '';
  const deleted = new Set((Array.isArray(state.deletedGuides) ? state.deletedGuides : []).map(String));
  const cadastro = guiasOnlyDigits(patient.cadastro);
  const nome = guiasNorm(patient.name);
  const mine = state.examGuides.filter(item => {
    if (deleted.has(String(item.id))) return false;
    if (cadastro && item.cadastro === cadastro) return true;
    return nome && guiasNorm(item.nome) === nome;
  });
  if (!mine.length) return '';
  return `<div class="subcard">
    <div class="subcard-head"><div><h3>Guias de exames externos</h3><p>Registradas no Acompanha Digital ou à mão</p></div>${tag(`${mine.length}`, 'gray')}</div>
    <div class="subcard-body">
      ${mine.map(item => {
        const status = guiasStatus(item);
        return `<div class="guias-patient-row">
          <span class="guias-patient-copy"><strong>${esc(item.exame || 'Exame')}</strong><span>${esc(item.local || 'Local não informado')} • ${item.data ? esc(fmtDateShort(item.data)) : 'sem data'}${item.hora ? ` ${esc(item.hora)}` : ''}</span></span>
          ${guiasIsLate(item) ? '<span class="guias-late">ATRASADA</span>' : ''}
          ${tag(status.label, status.tone)}
        </div>`;
      }).join('')}
    </div>
  </div>`;
}

/* ---------------- Formulário manual ---------------- */

function guiasFormHtml(guide) {
  const isEditing = Boolean(guide);
  const item = guide || {
    id: '', cadastro: '', nome: '', endereco: '', local: '', exame: '',
    data: '', hora: '', situacao: 'comigo', avisado: false,
    entregueData: '', entregueQuem: '', tentativas: []
  };
  const entregaAberta = item.situacao === 'entregue';
  return `<div class="form-grid guias-form" id="guias-form">
    <label class="field">
      <span>Cadastro (cartão cidadão)</span>
      <input class="input input-block" id="gf-cadastro" type="text" inputmode="numeric" autocomplete="off" value="${esc(item.cadastro)}" placeholder="digite para buscar o morador">
      <small class="guias-hint" id="gf-cadastro-hint">${item.cadastro ? 'Cadastro já informado.' : 'Com o cadastro, o nome e o endereço são preenchidos sozinhos.'}</small>
    </label>
    <label class="field">
      <span>Nome completo *</span>
      <input class="input input-block" id="gf-nome" type="text" autocomplete="off" value="${esc(item.nome)}" placeholder="quem precisa da guia">
    </label>
    <label class="field span-2">
      <span>Endereço completo</span>
      <input class="input input-block" id="gf-end" type="text" autocomplete="off" value="${esc(item.endereco)}" placeholder="rua, número, bairro">
    </label>
    <label class="field">
      <span>Local do exame</span>
      <input class="input input-block" id="gf-local" type="text" autocomplete="off" value="${esc(item.local)}" placeholder="unidade ou laboratório fora da unidade">
    </label>
    <label class="field">
      <span>Exame</span>
      <input class="input input-block" id="gf-exame" type="text" autocomplete="off" value="${esc(item.exame)}" placeholder="qual exame">
    </label>
    <label class="field">
      <span>Data do exame *</span>
      <input class="input input-block" id="gf-data" type="text" inputmode="numeric" autocomplete="off" value="${item.data ? esc(fmtDate(item.data)) : ''}" placeholder="dd/mm/aaaa">
      <small class="guias-hint">Só dia e mês presume o ano atual.</small>
    </label>
    <label class="field">
      <span>Horário</span>
      <input class="input input-block" id="gf-hora" type="text" inputmode="numeric" autocomplete="off" value="${esc(item.hora)}" placeholder="hhhmm ou só a hora">
      <small class="guias-hint">Hora cheia pode ser digitada só com a hora.</small>
    </label>
    <div class="field span-2">
      <span>Situação *</span>
      <div class="guias-radio-line" role="radiogroup" aria-label="Situação da guia">
        ${Object.keys(GUIAS_SITUACOES).map(key => `<label class="guias-radio"><input type="radio" name="gf-sit" value="${key}" ${item.situacao === key ? 'checked' : ''}>${esc(GUIAS_SITUACOES[key].label)}</label>`).join('')}
      </div>
      <small class="guias-hint">Onde a guia está fisicamente agora.</small>
    </div>
    <label class="guias-check span-2">
      <input type="checkbox" id="gf-avisado" ${item.avisado ? 'checked' : ''}>
      <span><strong>Avisado</strong> — a pessoa já foi comunicada pelo WhatsApp.</span>
    </label>
    <div class="field span-2 guias-entrega" id="gf-entrega" ${entregaAberta ? '' : 'hidden'}>
      <div class="form-grid">
        <label class="field">
          <span>Data em que foi entregue</span>
          <input class="input input-block" id="gf-entdata" type="text" inputmode="numeric" autocomplete="off" value="${item.entregueData ? esc(fmtDate(item.entregueData)) : ''}" placeholder="dd/mm/aaaa">
        </label>
        <label class="field">
          <span>Quem recebeu</span>
          <input class="input input-block" id="gf-entquem" type="text" autocomplete="off" value="${esc(item.entregueQuem)}" placeholder="nome de quem recebeu">
        </label>
      </div>
    </div>
    <div class="field span-2">
      <span>Datas das tentativas de entrega</span>
      <div id="gf-tents"></div>
      <button class="btn btn-ghost btn-sm" data-guias-action="add-tent" type="button">${icon('plus')}Tentativa</button>
      <small class="guias-hint">Cada tentativa pessoal sem sucesso pode ser anotada aqui.</small>
    </div>
    ${isEditing ? `<div class="span-2 guias-form-actions"><button class="btn btn-danger btn-sm" data-guias-action="delete-guide" data-guia-id="${esc(item.id)}" type="button">${icon('trash')}Excluir guia</button></div>` : ''}
  </div>`;
}

function guiasTentRender(tentativas) {
  const box = document.getElementById('gf-tents');
  if (!box) return;
  box.innerHTML = tentativas.map((value, index) => `<div class="guias-tent-row">
    <input class="input" type="date" value="${esc(value)}" data-tent-index="${index}">
    <button class="btn btn-ghost btn-sm" data-guias-action="remove-tent" data-tent-index="${index}" type="button" aria-label="Remover tentativa">${icon('x')}</button>
  </div>`).join('') || '<p class="tiny muted">Nenhuma tentativa registrada.</p>';
}

function guiasFormModal(id) {
  guiasEnsureState();
  const guide = id ? state.examGuides.find(item => String(item.id) === String(id)) : null;
  const tentativas = (guide && guide.tentativas ? guide.tentativas : []).slice();
  showModal({
    title: guide ? 'Editar guia' : 'Adicionar guia',
    subtitle: 'Guia de exame feito em outra unidade. O Jaci guarda no cadastro da pessoa.',
    size: 'modal-lg',
    body: guiasFormHtml(guide),
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" data-guias-action="save-guide" data-guia-id="${guide ? esc(guide.id) : ''}" type="button">${icon('check')}Salvar guia</button>`
  });

  const root = document.getElementById('modal-root');
  if (!root) return;
  guiasTentRender(tentativas);

  const cadastroField = root.querySelector('#gf-cadastro');
  const hint = root.querySelector('#gf-cadastro-hint');
  if (cadastroField) {
    const lookup = () => {
      const digits = guiasOnlyDigits(cadastroField.value);
      if (digits.length < 3) {
        hint.textContent = 'Com o cadastro, o nome e o endereço são preenchidos sozinhos.';
        hint.className = 'guias-hint';
        return;
      }
      const found = PATIENTS.find(patient => guiasOnlyDigits(patient.cadastro) === digits);
      if (!found) {
        hint.textContent = 'Cadastro não encontrado nesta base. Preencha o nome e o endereço à mão.';
        hint.className = 'guias-hint is-missing';
        return;
      }
      root.querySelector('#gf-nome').value = found.name || '';
      root.querySelector('#gf-end').value = found.address || '';
      hint.textContent = `Cadastro encontrado: ${found.name}${found.neighborhood ? ` • ${found.neighborhood}` : ''}`;
      hint.className = 'guias-hint is-found';
    };
    cadastroField.addEventListener('input', lookup);
    if (guide === null) cadastroField.focus();
  }

  const dataField = root.querySelector('#gf-data');
  if (dataField) {
    dataField.addEventListener('input', () => { dataField.value = guiasFormatDateTyping(dataField.value); });
    dataField.addEventListener('blur', () => {
      const iso = guiasDateISOFromText(dataField.value);
      dataField.value = iso ? fmtDate(iso) : '';
    });
  }
  const entregaField = root.querySelector('#gf-entdata');
  if (entregaField) {
    entregaField.addEventListener('input', () => { entregaField.value = guiasFormatDateTyping(entregaField.value); });
    entregaField.addEventListener('blur', () => {
      const iso = guiasDateISOFromText(entregaField.value);
      entregaField.value = iso ? fmtDate(iso) : '';
    });
  }
  const horaField = root.querySelector('#gf-hora');
  if (horaField) {
    horaField.addEventListener('input', () => { horaField.value = guiasFormatHoraTyping(horaField.value); });
    horaField.addEventListener('blur', () => { horaField.value = guiasHoraFinal(horaField.value); });
  }

  root.querySelectorAll('input[name="gf-sit"]').forEach(radio => {
    radio.addEventListener('change', () => {
      const box = root.querySelector('#gf-entrega');
      if (box) box.hidden = radio.value !== 'entregue' || !radio.checked;
    });
  });

  const form = root.querySelector('#guias-form');
  if (form) {
    form.addEventListener('click', event => {
      const add = event.target.closest('[data-guias-action="add-tent"]');
      if (add) {
        event.preventDefault();
        tentativas.push(TODAY);
        guiasTentRender(tentativas);
        return;
      }
      const remove = event.target.closest('[data-guias-action="remove-tent"]');
      if (!remove) return;
      event.preventDefault();
      tentativas.splice(Number(remove.dataset.tentIndex), 1);
      guiasTentRender(tentativas);
    });
    form.addEventListener('change', event => {
      const field = event.target.closest('[data-tent-index]');
      if (!field) return;
      tentativas[Number(field.dataset.tentIndex)] = field.value;
    });
  }
}

function guiasSaveForm(id) {
  const value = fieldId => {
    const field = document.getElementById(fieldId);
    return field ? String(field.value || '').trim() : '';
  };
  const nome = value('gf-nome');
  const data = guiasDateISOFromText(value('gf-data'));
  if (!nome) { toast('O nome completo é obrigatório.', 'error'); return; }
  if (!data) { toast('A data do exame é obrigatória e precisa ser válida.', 'error'); return; }
  const chosen = document.querySelector('input[name="gf-sit"]:checked');
  const situacao = chosen ? chosen.value : 'comigo';
  const tentativas = [...document.querySelectorAll('#gf-tents input[type="date"]')]
    .map(field => String(field.value || '').slice(0, 10))
    .filter(Boolean);
  const existing = id ? state.examGuides.find(item => String(item.id) === String(id)) : null;
  const item = guiasNormalizeItem({
    id: existing ? existing.id : `manual-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    cadastro: value('gf-cadastro'),
    nome,
    endereco: value('gf-end'),
    local: value('gf-local'),
    exame: value('gf-exame'),
    data,
    hora: guiasHoraFinal(value('gf-hora')),
    situacao,
    avisado: Boolean(document.getElementById('gf-avisado') && document.getElementById('gf-avisado').checked),
    entregueData: situacao === 'entregue' ? guiasDateISOFromText(value('gf-entdata')) : '',
    entregueQuem: situacao === 'entregue' ? value('gf-entquem') : '',
    tentativas,
    registradoEm: (existing && existing.registradoEm) || TODAY,
    manual: true
  });
  if (existing) {
    state.examGuides[state.examGuides.indexOf(existing)] = item;
  } else {
    state.examGuides.unshift(item);
  }
  if (Array.isArray(state.deletedGuides)) {
    state.deletedGuides = state.deletedGuides.filter(value => String(value) !== String(item.id));
  }
  savePrefs();
  guiasSyncSoon();
  closeModal();
  render(true);
  toast(existing ? 'Guia atualizada.' : 'Guia adicionada.');
}

function guiasDeleteConfirm(id) {
  const guide = state.examGuides.find(item => String(item.id) === String(id));
  if (!guide) return;
  showModal({
    title: 'Excluir guia?',
    subtitle: 'Esta ação não pode ser desfeita.',
    body: `<p>Excluir a guia <strong>${esc(guide.exame || 'Exame')}</strong> de <strong>${esc(guide.nome || 'sem nome')}</strong>${guide.data ? `, marcada para ${esc(fmtDate(guide.data))}` : ''}?</p>
      <div class="note">${icon('info')} A guia sai só deste computador. O Acompanha Digital e o backup do Google Drive não são alterados.</div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-danger" data-guias-action="delete-confirm" data-guia-id="${esc(guide.id)}" type="button">${icon('trash')}Excluir</button>`
  });
}

function guiasDeleteGuide(id) {
  const index = state.examGuides.findIndex(item => String(item.id) === String(id));
  if (index < 0) return;
  state.examGuides.splice(index, 1);
  if (!Array.isArray(state.deletedGuides)) state.deletedGuides = [];
  if (!state.deletedGuides.map(String).includes(String(id))) state.deletedGuides.push(String(id));
  savePrefs();
  guiasSyncSoon();
  closeModal();
  render(true);
  toast('Guia excluída.');
}

/* ---------------- Impressão da lista visível ---------------- */

function guiasFilterSummary() {
  const ui = guiasEnsureState();
  const parts = [];
  if (ui.situacoes.length) parts.push(ui.situacoes.map(key => guiasStatus({ situacao: key }).label).join(', '));
  if (ui.datas.length === 1) parts.push(ui.datas[0] === 'passou' ? 'data passou' : 'data por vir');
  else if (ui.datas.length > 1) parts.push('todas as datas');
  if (ui.query) parts.push(`busca “${ui.query}”`);
  return parts.length ? parts.join(' • ') : 'todas as guias';
}

function guiasPrintHtml() {
  const list = guiasFiltered();
  const rows = list.map((item, index) => {
    const status = guiasStatus(item);
    const entrega = item.situacao === 'entregue'
      ? `${item.entregueData ? fmtDate(item.entregueData) : 'sem data'}${item.entregueQuem ? ` — ${item.entregueQuem}` : ''}`
      : (item.tentativas.length ? `Tentativas: ${item.tentativas.map(fmtDate).join(', ')}` : (item.avisado ? 'Avisado' : ''));
    return `<tr>
      <td>${index + 1}</td>
      <td>${esc(item.nome || '')}${item.cadastro ? `<br><span class="small">Cadastro ${esc(item.cadastro)}</span>` : ''}</td>
      <td>${esc(item.endereco || '')}</td>
      <td>${esc(item.exame || '')}</td>
      <td>${esc(item.local || '')}</td>
      <td>${item.data ? fmtDate(item.data) : ''}${item.hora ? ` ${esc(item.hora)}` : ''}</td>
      <td>${esc(status.label)}${guiasIsLate(item) ? ' — ATRASADA' : ''}</td>
      <td>${esc(entrega)}</td>
    </tr>`;
  }).join('');
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Guias de exames — Jaci</title>
    <style>
      body{font-family:"Segoe UI",Arial,sans-serif;color:#24322b;margin:24px;font-size:11px}
      h1{font-family:Georgia,serif;font-size:22px;margin:0 0 4px}
      .muted,.small{color:#6b7a70}.small{font-size:9px}
      .head{border-bottom:2px solid #174a3a;padding-bottom:10px;margin-bottom:12px}
      table{width:100%;border-collapse:collapse;margin-top:8px}
      th{text-align:left;font-size:8px;text-transform:uppercase;letter-spacing:.05em;color:#6b7a70;border-bottom:1px solid #c9c4b7;padding:5px 6px}
      td{padding:5px 6px;border-bottom:1px solid #e2ded3;vertical-align:top}
      @media print{@page{size:landscape;margin:12mm}}
    </style></head><body>
    <div class="head"><h1>Guias de exames externos</h1><span class="muted">${list.length} guia${list.length === 1 ? '' : 's'} • ${esc(guiasFilterSummary())} • ${esc(fmtDate(TODAY))}</span></div>
    <table><thead><tr><th>#</th><th>Pessoa</th><th>Endereço</th><th>Exame</th><th>Local</th><th>Data</th><th>Situação</th><th>Entrega</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="8">Nenhuma guia no recorte escolhido.</td></tr>'}</tbody></table>
    <p class="small" style="margin-top:16px">Gerado localmente pelo Jaci. Uso restrito à equipe de saúde.</p>
    </body></html>`;
}

function guiasPrint() {
  printHtmlDocument('Guias de exames', guiasPrintHtml());
}

/* ---------------- Eventos da página ---------------- */

document.addEventListener('click', event => {
  const trigger = event.target.closest('[data-guias-action]');
  if (!trigger) return;
  const action = trigger.dataset.guiasAction;
  if (action === 'import-file') {
    const input = document.getElementById('guias-file');
    if (input) input.click();
    return;
  }
  if (action === 'add-guide') { guiasFormModal(null); return; }
  if (action === 'edit-guide') { guiasFormModal(trigger.dataset.guiaId); return; }
  if (action === 'save-guide') { guiasSaveForm(trigger.dataset.guiaId || ''); return; }
  if (action === 'delete-guide') { guiasDeleteConfirm(trigger.dataset.guiaId); return; }
  if (action === 'delete-confirm') { guiasDeleteGuide(trigger.dataset.guiaId); return; }
  if (action === 'print') { guiasPrint(); return; }
  if (action === 'chip') {
    const group = trigger.dataset.chipGroup;
    const key = trigger.dataset.chipKey;
    const ui = guiasEnsureState();
    if (group !== 'situacoes' && group !== 'datas') return;
    const index = ui[group].indexOf(key);
    if (index >= 0) ui[group].splice(index, 1);
    else ui[group].push(key);
    render(true);
    return;
  }
  if (action === 'chip-clear') {
    const ui = guiasEnsureState();
    ui.situacoes = [];
    ui.datas = [];
    render(true);
    return;
  }
  if (action === 'copy-cadastro') {
    const value = trigger.dataset.cadastro || '';
    if (navigator.clipboard && value) navigator.clipboard.writeText(value);
    toast('Cadastro copiado.');
    return;
  }
  if (action === 'open-cadastro') {
    const value = trigger.dataset.cadastro || '';
    state.registryQuery = value;
    state.registryFilter = 'todos';
    state.registryFilters = [];
    state.registryMicro = '';
    state.registryArea = '';
    navigate('cadastros');
    return;
  }
  if (action === 'google-login') { if (typeof closeModal === 'function') closeModal(); guiasGoogleLogin(); return; }
  if (action === 'google-disconnect') { if (typeof closeModal === 'function') closeModal(); guiasGoogleDisconnect(); return; }
  if (action === 'drive-sync') { if (typeof closeModal === 'function') closeModal(); guiasDriveSync(); }
});

document.addEventListener('change', event => {
  const input = event.target;
  if (input.id === 'guias-file') {
    guiasImportFile(input.files && input.files[0]);
    input.value = '';
    return;
  }
  if (!state.page || state.page !== 'guias') return;
  if (input.id === 'guias-order') { state.guiasUi.order = input.value; render(true); }
});

let guiasSearchTimer = null;
document.addEventListener('input', event => {
  if (event.target.id !== 'guias-search') return;
  const value = event.target.value;
  clearTimeout(guiasSearchTimer);
  guiasSearchTimer = setTimeout(() => {
    state.guiasUi.query = value;
    render(true);
    const field = document.getElementById('guias-search');
    if (field) {
      field.focus();
      field.setSelectionRange(field.value.length, field.value.length);
    }
  }, 220);
});
