'use strict';

/* ============================================================
   WhatsApp direto (absorvido do Avisador CF2A)

   O Jaci sobe o gateway-wa.exe junto com a janela (Launcher.cs) e
   conversa com ele em 127.0.0.1, com um token que só existe nesta
   execução. Aqui ficam as contas, as cotas de envio, os agendamentos,
   o relatório de problemas e o histórico de contato.

   Regra de ouro: nada de dado inventado. Sem motor, sem conta ou sem
   telefone, a tela diz exatamente o que falta em vez de simular envio.
   ============================================================ */

const WA_COTA_PADRAO = 60;
const WA_JANELA_MS = 24 * 60 * 60 * 1000;
const WA_ALIAS_RE = /^[a-zA-Z0-9._-]{1,32}$/;
const WA_INTERVALO_MIN = 3500;
const WA_INTERVALO_MAX = 9000;

const WA_STATUS = {
  connected: { label: 'Conectada', tone: 'green' },
  'waiting-qr': { label: 'Aguardando QR', tone: 'amber' },
  pairing: { label: 'Pareando', tone: 'amber' },
  connecting: { label: 'Conectando', tone: 'amber' },
  offline: { label: 'Desconectada', tone: 'gray' },
  'logged-out': { label: 'Sessão encerrada', tone: 'red' },
  'temp-banned': { label: 'Bloqueada por 24 h', tone: 'red' },
  'conn-error': { label: 'Erro de conexão', tone: 'red' },
  'login-failed': { label: 'Login falhou', tone: 'red' },
  replaced: { label: 'Substituída', tone: 'red' }
};

const WA_SOURCES = {
  'consultas-dia': { label: 'Consultas do dia', hint: 'Quem tem consulta hoje na agenda do SISS.' },
  antecipado: { label: 'Aviso antecipado', hint: 'Quem tem consulta na data escolhida.' },
  faltas: { label: 'Faltas em consultas', hint: 'Quem faltou a uma consulta no período escolhido, até hoje.' },
  cancelamentos: { label: 'Cancelamentos e remarcações', hint: 'Quem teve consulta cancelada no período escolhido, até hoje.' },
  grupo: { label: 'Grupo', hint: 'Participantes de um grupo do Jaci.' },
  microarea: { label: 'Micro área', hint: 'Todos com telefone na micro área.' },
  area: { label: 'Área do território', hint: 'Todos com telefone na área do território.' },
  idade: { label: 'Faixa de idade', hint: 'Todas as pessoas com telefone dentro da idade escolhida. Útil em campanha de vacina.' },
  condicao: { label: 'Condição de saúde', hint: 'Todas as pessoas marcadas com a condição, como tabagistas.' },
  todos: { label: 'Todas as pessoas com telefone', hint: 'Aviso geral para o território inteiro, enviado aos poucos conforme a cota.' }
};

/* Condições que o SISS realmente marca nos cadastros. A lista não é
   inventada: só aparece a condição que tem pelo menos uma pessoa na base
   carregada. */
const WA_CONDITIONS = [
  'Hipertensão', 'Diabetes', 'Tabagista', 'Gestante', 'Domiciliado',
  'Acamado', 'Criança', 'Saúde mental', 'Doença cardíaca',
  'Doença respiratória', 'Doença renal', 'Câncer', 'Evento cardiovascular',
  'Tuberculose', 'Hanseníase', 'Uso de álcool', 'Uso de drogas', 'Incompletos'
];

const WA_RUN_STATUS = {
  agendado: { label: 'Agendado', tone: 'gray' },
  enviando: { label: 'Enviando', tone: 'amber' },
  'aguardando-cota': { label: 'Continua amanhã', tone: 'amber' },
  concluido: { label: 'Concluído', tone: 'green' },
  falhou: { label: 'Falhou', tone: 'red' },
  parado: { label: 'Parado', tone: 'red' },
  'sem-contatos': { label: 'Sem contatos', tone: 'gray' }
};

const WA_AUTO_KEYWORDS = 'consulta, consultas, agendamento, agendada';
const WA_AUTO_TEXT = 'Olá, {primeiro}! Estas são as consultas agendadas para este número:\n{lista}\n\nSe precisar remarcar, responda esta mensagem.';
const WA_PRESENTATION_DEFAULT = 'Olá, {primeiro}! Aqui é a equipe de saúde da {unidade}. Este é o nosso canal de avisos por WhatsApp. Se precisar falar com a equipe, responda esta mensagem.';

const WA_DEFAULT_TEXT = {
  'consultas-dia': 'Olá, {primeiro}! Lembrando sua consulta hoje às {hora} na {unidade}. Se não puder comparecer, avise a equipe.',
  antecipado: 'Olá, {primeiro}! Sua consulta está marcada para {data} às {hora} na {unidade}. Qualquer dúvida, fale com a equipe.',
  faltas: 'Olá, {primeiro}! Sentimos sua falta na consulta de {data}. Podemos remarcar? Responda com o melhor dia e horário.',
  cancelamentos: 'Olá, {primeiro}! Sua consulta de {data} foi cancelada. Fale com a equipe para remarcar.',
  grupo: 'Olá! Nosso encontro do grupo acontece em {data} às {hora}. Sua presença é importante!',
  microarea: 'Olá, {primeiro}! Aqui é a equipe de saúde. Podemos conversar sobre seu acompanhamento?',
  area: 'Olá, {primeiro}! Aqui é a equipe de saúde. Podemos conversar sobre seu acompanhamento?',
  idade: 'Olá, {primeiro}! A vacinação da sua faixa de idade está disponível na {unidade}. Procure a unidade com seu cartão de vacina.',
  condicao: 'Olá, {primeiro}! A equipe de saúde quer conversar sobre seu acompanhamento. Quando podemos falar?',
  todos: 'Olá, {primeiro}! Aqui é a equipe de saúde da {unidade}. Temos um recado importante para você.'
};

function waEnsureState() {
  if (!state.wa || typeof state.wa !== 'object') state.wa = {};
  const wa = state.wa;
  if (!wa.accounts || typeof wa.accounts !== 'object') wa.accounts = {};
  if (!Array.isArray(wa.log)) wa.log = [];
  if (!Array.isArray(wa.schedules)) wa.schedules = [];
  if (!wa.contacts || typeof wa.contacts !== 'object') wa.contacts = {};
  /* Lápides: o que foi excluído aqui não volta pela cópia de outro
     computador quando a nuvem soma as duas. */
  if (!Array.isArray(wa.deletedAccounts)) wa.deletedAccounts = [];
  if (!Array.isArray(wa.deletedSchedules)) wa.deletedSchedules = [];
  if (!Array.isArray(wa.deletedRules)) wa.deletedRules = [];
  if (typeof wa.seq !== 'number') wa.seq = 0;
  if (typeof wa.running !== 'string') wa.running = '';
  /* Minutos de adiantamento no horário informado. 0 desliga a ferramenta. */
  if (!Number.isFinite(Number(wa.earlyMinutes))) wa.earlyMinutes = 0;
  wa.earlyMinutes = Math.max(0, Math.min(180, Number(wa.earlyMinutes) || 0));
  /* Relatório por WhatsApp: número escolhido pela equipe, com a contagem
     de enviadas e a lista de quem não recebeu. */
  if (!wa.report || typeof wa.report !== 'object') wa.report = {};
  if (typeof wa.report.phone !== 'string') wa.report.phone = '';
  if (typeof wa.report.enabled !== 'boolean') wa.report.enabled = true;
  if (typeof wa.report.lastAt !== 'string') wa.report.lastAt = '';
  if (typeof wa.report.lastError !== 'string') wa.report.lastError = '';
  if (typeof wa.report.sending !== 'boolean') wa.report.sending = false;
  if (!wa.ui || typeof wa.ui !== 'object') wa.ui = {};
  if (typeof wa.ui.tab !== 'string') wa.ui.tab = 'contas';
  if (typeof wa.ui.search !== 'string') wa.ui.search = '';
  if (typeof wa.ui.text !== 'string') wa.ui.text = '';
  if (typeof wa.ui.account !== 'string') wa.ui.account = '';
  if (!wa.ui.target || typeof wa.ui.target !== 'object') wa.ui.target = null;
  if (!wa.autoReply || typeof wa.autoReply !== 'object') wa.autoReply = {};
  const ar = wa.autoReply;
  if (typeof ar.enabled !== 'boolean') ar.enabled = false;
  if (typeof ar.keywords !== 'string') ar.keywords = WA_AUTO_KEYWORDS;
  if (typeof ar.template !== 'string' || !ar.template.trim()) ar.template = WA_AUTO_TEXT;
  if (!Number.isFinite(Number(ar.intervalMin)) || Number(ar.intervalMin) <= 0) ar.intervalMin = 3;
  if (!Number.isFinite(Number(ar.cooldownHours))) ar.cooldownHours = 6;
  if (!Number.isFinite(Number(ar.lastSeq))) ar.lastSeq = 0;
  if (!Number.isFinite(Number(ar.lastPollAt))) ar.lastPollAt = 0;
  if (typeof ar.started !== 'boolean') ar.started = false;
  if (typeof ar.running !== 'boolean') ar.running = false;
  if (!Array.isArray(ar.history)) ar.history = [];
  if (!ar.lastReply || typeof ar.lastReply !== 'object') ar.lastReply = {};
  return wa;
}

function waNow() { return Date.now(); }
function waSleep(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

function waDigits(value) { return String(value || '').replace(/\D/g, ''); }

/* Telefone no formato que o gateway aceita: 8 a 15 dígitos, com 55 na frente. */
function waPhone(value) {
  let digits = waDigits(value);
  if (!digits) return '';
  if (digits.length <= 11 && !digits.startsWith('55')) digits = `55${digits}`;
  if (digits.startsWith('0')) digits = digits.replace(/^0+/, '');
  return digits;
}

function waContactKey(patient) {
  if (!patient) return '';
  const record = waDigits(patient.cadastro);
  if (record) return `c:${record}`;
  const cns = waDigits(patient.cns);
  if (cns) return `s:${cns}`;
  return `n:${normalize(patient.name || '')}`;
}

function waContactFor(patient) {
  const wa = waEnsureState();
  return wa.contacts[waContactKey(patient)] || null;
}

function waContactEnsure(patient) {
  const wa = waEnsureState();
  const key = waContactKey(patient);
  if (!key) return null;
  if (!wa.contacts[key]) wa.contacts[key] = { cadastro: patient.cadastro || '', name: patient.name || '', attempts: [] };
  if (!Array.isArray(wa.contacts[key].attempts)) wa.contacts[key].attempts = [];
  return wa.contacts[key];
}

function waRegisterContact(patient, entry) {
  if (!patient && !entry.cadastro) return;
  const wa = waEnsureState();
  let record = null;
  if (patient) {
    record = waContactEnsure(patient);
  } else {
    const key = `c:${waDigits(entry.cadastro)}`;
    if (!wa.contacts[key]) wa.contacts[key] = { cadastro: entry.cadastro || '', name: entry.name || '', attempts: [] };
    record = wa.contacts[key];
  }
  if (!record) return;
  record.attempts.unshift({
    at: entry.at || new Date().toISOString(),
    kind: entry.kind || 'manual',
    status: entry.status || 'ok',
    alias: entry.alias || '',
    text: entry.text || '',
    error: entry.error || ''
  });
  record.attempts = record.attempts.slice(0, 60);
  if (entry.status === 'ok') record.lastContact = entry.at || new Date().toISOString();
  if (entry.semWhats) { record.semWhats = true; record.semWhatsPhone = entry.to || ''; }
  if (patient) { record.name = patient.name || record.name; record.cadastro = patient.cadastro || record.cadastro; }
  if (typeof savePrefs === 'function') savePrefs();
}

function waAccountCfg(alias) {
  const wa = waEnsureState();
  if (!wa.accounts[alias]) wa.accounts[alias] = { alias, label: alias, cota: WA_COTA_PADRAO, usos: [], banDesde: 0 };
  const cfg = wa.accounts[alias];
  if (!Array.isArray(cfg.usos)) cfg.usos = [];
  if (typeof cfg.cota !== 'number' || cfg.cota <= 0) cfg.cota = WA_COTA_PADRAO;
  /* Apresentação: mensagem enviada uma única vez para cada número que
     ainda não recebeu nada desta conta. */
  if (!cfg.presentation || typeof cfg.presentation !== 'object') cfg.presentation = { text: '', updatedAt: '' };
  if (typeof cfg.presentation.text !== 'string') cfg.presentation.text = '';
  if (typeof cfg.presentation.updatedAt !== 'string') cfg.presentation.updatedAt = '';
  if (!cfg.presented || typeof cfg.presented !== 'object') cfg.presented = {};
  return cfg;
}

function waSession(alias) {
  const wa = waEnsureState();
  return (wa.sessions || []).find(item => item.alias === alias) || null;
}

function waUsos(alias) {
  const cfg = waAccountCfg(alias);
  const cut = waNow() - WA_JANELA_MS;
  const kept = cfg.usos.filter(at => Number(at) > cut);
  if (kept.length !== cfg.usos.length) cfg.usos = kept;
  return kept;
}

function waCotaLivre(alias) {
  return Math.max(0, waAccountCfg(alias).cota - waUsos(alias).length);
}

function waBanida(alias) {
  const desde = Number(waAccountCfg(alias).banDesde || 0);
  return desde > 0 && (waNow() - desde) < WA_JANELA_MS;
}

function waContaPronta(alias) {
  const session = waSession(alias);
  return Boolean(session && session.connected && !waBanida(alias) && waCotaLivre(alias) > 0);
}

function waMarcarEnvio(alias) {
  const cfg = waAccountCfg(alias);
  cfg.usos.push(waNow());
  cfg.usos = cfg.usos.filter(at => Number(at) > waNow() - WA_JANELA_MS);
  if (typeof savePrefs === 'function') savePrefs();
}

/* Escolhe uma conta com cota sobrando; usa primeiro a preferida. */
function waEscolherConta(preferida) {
  const wa = waEnsureState();
  const aliases = Object.keys(wa.accounts);
  if (preferida && preferida !== 'auto' && waContaPronta(preferida)) return preferida;
  const prontas = aliases.filter(waContaPronta);
  if (!prontas.length) return '';
  prontas.sort((a, b) => waCotaLivre(b) - waCotaLivre(a));
  return prontas[0];
}

function waContaLabel(alias) {
  const cfg = waAccountCfg(alias);
  return cfg.label || alias;
}

/* ---------- Apresentação por conta ---------- */

function waPresentationCfg(alias) {
  return waAccountCfg(alias).presentation || { text: '', updatedAt: '' };
}

function waPresentationText(alias) {
  return String(waPresentationCfg(alias).text || '').trim();
}

function waPresentationPhone(to) {
  return waPhone(to);
}

/* A apresentação vale por número, não por cadastro: se mãe e filhos usam o
   mesmo telefone, a primeira mensagem já apresenta a conta uma vez. */
function waPresentationNeeded(alias, to) {
  if (!alias || !to) return false;
  if (!waPresentationText(alias)) return false;
  const cfg = waAccountCfg(alias);
  const phone = waPresentationPhone(to);
  return Boolean(phone) && !cfg.presented[phone];
}

function waPresentationMark(alias, to) {
  const cfg = waAccountCfg(alias);
  const phone = waPresentationPhone(to);
  if (!phone) return;
  cfg.presented[phone] = new Date().toISOString();
  /* Guarda só os números recentes para o registro não crescer sem limite. */
  const entries = Object.entries(cfg.presented);
  if (entries.length > 5000) {
    entries.sort((a, b) => String(b[1]).localeCompare(String(a[1])));
    cfg.presented = Object.fromEntries(entries.slice(0, 5000));
  }
  if (typeof savePrefs === 'function') savePrefs();
}

/* ---------- Adiantamento do horário ---------- */

function waEarlyMinutes() {
  const wa = waEnsureState();
  return Math.max(0, Math.min(180, Number(wa.earlyMinutes) || 0));
}

/* ---------- Relatório por WhatsApp ---------- */

function waReportCfg() {
  const wa = waEnsureState();
  if (!wa.report || typeof wa.report !== 'object') wa.report = {};
  if (typeof wa.report.phone !== 'string') wa.report.phone = '';
  if (typeof wa.report.enabled !== 'boolean') wa.report.enabled = true;
  if (typeof wa.report.lastAt !== 'string') wa.report.lastAt = '';
  if (typeof wa.report.lastError !== 'string') wa.report.lastError = '';
  if (typeof wa.report.sending !== 'boolean') wa.report.sending = false;
  return wa.report;
}

/* ---------- Ponte com o motor ---------- */

function waHost() {
  try {
    return (window.chrome && window.chrome.webview && window.chrome.webview.hostObjects && window.chrome.webview.hostObjects.jaciHost) || null;
  } catch (error) { return null; }
}

async function waEngineInfo() {
  const host = waHost();
  if (!host || typeof host.WhatsAppInfo !== 'function') {
    diagUmaVez('wa-sem-host', 120, 'info', 'whatsapp', 'Motor do WhatsApp indisponível nesta execução (prévia no navegador)', {
      aplicativoInstalado: Boolean(host)
    });
    return { ok: false, installed: false, ready: false, starting: false, error: 'O motor do WhatsApp só está disponível no Jaci instalado.' };
  }
  try {
    const raw = await host.WhatsAppInfo();
    return JSON.parse(String(raw || '{}'));
  } catch (error) {
    diagUmaVez('wa-info-falhou', 30, 'erro', 'whatsapp', 'Não foi possível falar com o motor do WhatsApp', {
      erro: jaciDiagMensagemErro(error)
    });
    return { ok: false, installed: true, ready: false, error: 'Não foi possível falar com o motor do WhatsApp.' };
  }
}

async function waEngineReady(maxMs = 45000) {
  const started = waNow();
  while (waNow() - started < maxMs) {
    const info = await waEngineInfo();
    if (info && info.ready && info.port) return info;
    if (info && info.installed === false) return info;
    await waSleep(1200);
  }
  return await waEngineInfo();
}

async function waApi(method, path, body) {
  const info = await waEngineReady();
  if (!info || !info.ready) {
    const reason = info && info.error ? info.error : 'O motor do WhatsApp não está pronto.';
    if (path !== '/send') {
      diagUmaVez(`wa-api-pronto:${path}`, 30, 'aviso', 'whatsapp', `O motor não estava pronto para ${method} ${path}`, {
        erro: reason,
        motorInstalado: info ? info.installed !== false : false
      });
    }
    throw new Error(reason);
  }
  const options = {
    method,
    headers: { 'Authorization': `Bearer ${info.token}`, 'X-Token': info.token, 'Content-Type': 'application/json' }
  };
  if (body !== undefined) options.body = JSON.stringify(body);
  const response = await fetch(`http://127.0.0.1:${info.port}${path}`, options);
  let data = null;
  try { data = await response.json(); } catch (error) { data = null; }
  if (!response.ok || !data || data.ok === false) {
    const message = data && data.error ? data.error : `O motor respondeu ${response.status}.`;
    if (path !== '/send') {
      diagUmaVez(`wa-api-erro:${method}:${path}:${response.status}`, 30, 'erro', 'whatsapp', `O motor recusou ${method} ${path}`, {
        codigo: response.status,
        erro: message
      });
    }
    throw new Error(message);
  }
  return data;
}

async function waRefreshSessions() {
  const wa = waEnsureState();
  try {
    const data = await waApi('GET', '/sessions');
    wa.sessions = Array.isArray(data.sessions) ? data.sessions : [];
    (wa.sessions || []).forEach(session => {
      const cfg = waAccountCfg(session.alias);
      if (!cfg.label || cfg.label === session.alias) {
        cfg.label = session.device_jid ? String(session.device_jid).split('@')[0] : session.alias;
      }
      if (session.block_until) {
        const at = new Date(session.block_until).getTime();
        if (at && at > waNow()) cfg.banDesde = at - WA_JANELA_MS > 0 ? at - WA_JANELA_MS : waNow();
      }
    });
    wa.engine = { ready: true, at: new Date().toISOString() };
    return true;
  } catch (error) {
    wa.engine = { ready: false, error: error.message, at: new Date().toISOString() };
    return false;
  }
}

async function waRefreshQuiet() {
  const antes = JSON.stringify((waEnsureState().sessions || []).map(item => [item.alias, item.status, item.connected, item.block_until]));
  const ok = await waRefreshSessions();
  const depois = JSON.stringify((waEnsureState().sessions || []).map(item => [item.alias, item.status, item.connected, item.block_until]));
  /* Só redesenha quando algo mudou de verdade: redesenhar a cada 25 s
     atrapalharia quem está digitando a busca. */
  if (ok && antes !== depois && state.page === 'avisos' && typeof render === 'function') render();
}

/* ---------- Contas ---------- */

function waAliasFromLabel(label) {
  const base = normalize(label || '').replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32);
  return base || `conta-${Object.keys(waEnsureState().accounts).length + 1}`;
}

async function waAddAccount(label, aliasInput) {
  const alias = String(aliasInput || waAliasFromLabel(label)).trim();
  if (!WA_ALIAS_RE.test(alias)) {
    toast('O apelido da conta aceita letras, números, ponto, hífen e sublinhado (até 32).', 'error');
    return;
  }
  const wa = waEnsureState();
  try {
    toast('Abrindo a conta no motor...');
    await waApi('POST', '/session/add', { alias });
    wa.deletedAccounts = wa.deletedAccounts.filter(item => item !== alias);
    waAccountCfg(alias).label = label || alias;
    wa.ui.account = alias;
    await waRefreshSessions();
    if (typeof savePrefs === 'function') savePrefs();
    if (typeof render === 'function') render(true);
    waOpenQr(alias);
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function waDisconnectAccount(alias) {
  try {
    await waApi('POST', '/session/disconnect', { alias });
    await waRefreshSessions();
    if (typeof render === 'function') render(true);
    toast('Conta desconectada.');
  } catch (error) { toast(error.message, 'error'); }
}

async function waRemoveAccount(alias) {
  const cfg = waAccountCfg(alias);
  if (!confirm(`Remover a conta ${cfg.label || alias} deste computador? A sessão precisará de QR novo.`)) return;
  try {
    await waApi('POST', '/session/remove', { alias });
    const wa = waEnsureState();
    delete wa.accounts[alias];
    if (!wa.deletedAccounts.includes(alias)) wa.deletedAccounts.push(alias);
    await waRefreshSessions();
    if (typeof savePrefs === 'function') savePrefs();
    if (typeof render === 'function') render(true);
    toast('Conta removida.');
  } catch (error) { toast(error.message, 'error'); }
}

async function waReconnect(alias) {
  try {
    const session = waSession(alias);
    const morta = !session || ['logged-out', 'login-failed', 'replaced', 'temp-banned'].includes(session.status);
    if (!morta) {
      try {
        await waApi('POST', '/session/connect', { alias });
        await waRefreshSessions();
        waOpenQr(alias);
        return;
      } catch (error) {
        /* Sessão zumbi: cai no /session/add, que limpa o dispositivo morto
           e abre um QR novo em vez de devolver erro. */
      }
    }
    try {
      await waApi('POST', '/session/add', { alias });
    } catch (error) {
      /* "sessão já ativa" significa que o QR já está sendo preparado. */
      if (!/já ativa|alias-exists/i.test(String(error.message || ''))) throw error;
    }
    await waRefreshSessions();
    waOpenQr(alias);
  } catch (error) { toast(error.message, 'error'); }
}

/* ---------- QR e código de pareamento ---------- */

let waQrTimer = null;

function waStopQrLoop() {
  if (waQrTimer) { clearInterval(waQrTimer); waQrTimer = null; }
}

function waQrModalBody(alias) {
  return `<div class="wa-qr-box" id="wa-qr-box" data-alias="${esc(alias)}">
    <div class="wa-qr-image"><img id="wa-qr-img" alt="QR Code do WhatsApp" src=""></div>
    <p class="small muted" id="wa-qr-status">Lendo o QR do motor...</p>
    <div class="wa-qr-pair">
      <label class="field"><span>Ou use o código de pareamento</span>
        <div class="row" style="gap:.4rem">
          <input class="input" id="wa-pair-phone" inputmode="tel" placeholder="DDD e número">
          <button class="btn btn-secondary btn-sm" type="button" data-wa-action="pair" data-alias="${esc(alias)}">Gerar código</button>
        </div>
      </label>
      <div class="wa-pair-code" id="wa-pair-code"></div>
    </div>
  </div>`;
}

function waOpenQr(alias) {
  const cfg = waAccountCfg(alias);
  showModal({
    title: `Conectar ${cfg.label || alias}`,
    subtitle: 'WhatsApp → Aparelhos conectados → Conectar um aparelho.',
    body: waQrModalBody(alias),
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button" onclick="waStopQrLoop()">Fechar</button>`
  });
  waStartQrLoop(alias);
}

async function waStartQrLoop(alias) {
  waStopQrLoop();
  const tick = async () => {
    const box = document.getElementById('wa-qr-box');
    if (!box) { waStopQrLoop(); return; }
    const statusEl = document.getElementById('wa-qr-status');
    const img = document.getElementById('wa-qr-img');
    try {
      await waRefreshSessions();
      const session = waSession(alias);
      if (session && session.connected) {
        if (statusEl) statusEl.textContent = 'Conta conectada. Pode fechar esta janela.';
        if (img) img.removeAttribute('src');
        waStopQrLoop();
        if (typeof render === 'function') render(true);
        return;
      }
      const data = await waApi('GET', `/session/${encodeURIComponent(alias)}/qr`);
      if (data.qr && data.qr.png && img) {
        img.src = `data:image/png;base64,${data.qr.png}`;
        if (statusEl) statusEl.textContent = `Aguardando leitura (${Math.max(0, data.qr.expires_in || 0)}s).`;
      } else if (statusEl) {
        const label = WA_STATUS[data.status] ? WA_STATUS[data.status].label : (data.status || 'Aguardando');
        statusEl.textContent = label === 'Aguardando QR' ? 'Preparando o QR...' : label;
      }
    } catch (error) {
      if (statusEl) statusEl.textContent = error.message;
    }
  };
  await tick();
  waQrTimer = setInterval(tick, 2500);
}

async function waPairCode(alias) {
  const input = document.getElementById('wa-pair-phone');
  const phone = waPhone(input ? input.value : '');
  if (phone.length < 10) { toast('Informe o número com DDD.', 'error'); return; }
  try {
    const data = await waApi('POST', '/session/pair-code', { alias, phone });
    const box = document.getElementById('wa-pair-code');
    if (box) box.innerHTML = `<span class="strong">${esc(data.code || '')}</span><span class="tiny muted">Digite no WhatsApp em Aparelhos conectados → Conectar com número de telefone.</span>`;
  } catch (error) { toast(error.message, 'error'); }
}

/* ---------- Envio ---------- */

async function waSendOne(alias, to, text) {
  const phone = waPhone(to);
  if (!phone) throw new Error('Telefone vazio.');
  if (!text || !text.trim()) throw new Error('Mensagem vazia.');
  const data = await waApi('POST', '/send', { alias, to: phone, text });
  waMarcarEnvio(alias);
  return data;
}

function waFalhaSemWhats(message) {
  const text = String(message || '').toLowerCase();
  return /not-a-user|not registered|not on whatsapp|invalid-recipient|item-not-found|no such user|numero invalido|número inválido/.test(text);
}

/* Falha de envio no registro técnico: sem nome, sem telefone e sem o
   texto da mensagem; só a conta, o tipo e o que o motor respondeu. */
function waDiagFalha(alias, kind, error) {
  const semWhats = waFalhaSemWhats(error && error.message);
  return diagUmaVez(`wa-falha:${alias}:${kind}:${semWhats ? 'sem-whats' : 'erro'}`, 5, 'erro', 'whatsapp',
    `Envio de "${String(kind || 'mensagem').slice(0, 40)}" falhou na conta ${alias || 'sem conta'}`,
    { erro: jaciDiagMensagemErro(error), semWhats });
}

function waLog(entry) {
  const wa = waEnsureState();
  wa.log.unshift(Object.assign({ at: new Date().toISOString() }, entry));
  wa.log = wa.log.slice(0, 800);
  if (typeof savePrefs === 'function') savePrefs();
}

async function waDeliver(alias, patient, to, text, kind, options) {
  const opts = options || {};
  /* Antes da primeira mensagem para um número que esta conta nunca
     contatou, sai a apresentação. Uma vez por número, mesmo que vários
     cadastros usem o mesmo telefone. */
  if (patient && !opts.skipPresentation && waPresentationNeeded(alias, to)) {
    const presentation = waRenderText(waPresentationText(alias), patient, null, null).trim();
    if (presentation) {
      try {
        await waSendOne(alias, to, presentation);
        waPresentationMark(alias, to);
        waLog({ alias, kind: 'apresentacao', status: 'ok', to: waPhone(to), name: patient ? patient.name : '', cadastro: patient ? patient.cadastro : '', text: presentation.slice(0, 280) });
        waRegisterContact(patient, { kind: 'apresentacao', status: 'ok', alias, to: waPhone(to), text: presentation.slice(0, 280) });
      } catch (error) {
        const semWhats = waFalhaSemWhats(error.message);
        waLog({ alias, kind: 'apresentacao', status: 'erro', to: waPhone(to), name: patient ? patient.name : '', cadastro: patient ? patient.cadastro : '', text: presentation.slice(0, 280), error: error.message, semWhats });
        waRegisterContact(patient, { kind: 'apresentacao', status: 'erro', alias, to: waPhone(to), text: presentation.slice(0, 280), error: error.message, semWhats });
        waDiagFalha(alias, 'apresentacao', error);
        throw error;
      }
    }
  }
  try {
    const data = await waSendOne(alias, to, text);
    /* Qualquer mensagem enviada já apresenta a conta para esse número.
       Se a apresentação for configurada depois, quem já recebeu algo não
       recebe a mensagem de apresentação fora de hora. */
    waPresentationMark(alias, to);
    waLog({ alias, kind, status: 'ok', to: waPhone(to), name: patient ? patient.name : '', cadastro: patient ? patient.cadastro : '', text: text.slice(0, 280) });
    waRegisterContact(patient, { kind, status: 'ok', alias, to: waPhone(to), text: text.slice(0, 280) });
    return { ok: true, alias, id: data.id };
  } catch (error) {
    const semWhats = waFalhaSemWhats(error.message);
    waLog({ alias, kind, status: 'erro', to: waPhone(to), name: patient ? patient.name : '', cadastro: patient ? patient.cadastro : '', text: text.slice(0, 280), error: error.message, semWhats });
    waRegisterContact(patient, { kind, status: 'erro', alias, to: waPhone(to), text: text.slice(0, 280), error: error.message, semWhats });
    waDiagFalha(alias, kind, error);
    throw error;
  }
}

async function waSendTo(patient, to, text, kind, preferred, options) {
  const alias = waEscolherConta(preferred);
  if (!alias) {
    const wa = waEnsureState();
    const conectadas = (wa.sessions || []).filter(item => item.connected).length;
    const reason = conectadas ? 'Todas as contas atingiram a cota de 24 h ou estão bloqueadas.' : 'Nenhuma conta de WhatsApp conectada.';
    diagUmaVez(`wa-sem-conta:${conectadas ? 'cota' : 'nenhuma'}`, 10, 'aviso', 'whatsapp',
      conectadas ? 'Nenhuma conta com cota livre para enviar' : 'Nenhuma conta de WhatsApp conectada',
      { contasConectadas: conectadas, tipo: kind || 'mensagem' });
    throw new Error(reason);
  }
  return waDeliver(alias, patient, to, text, kind, options);
}

/* ---------- Relatório dos envios ---------- */

function waReportText(title, sinceIso, extra) {
  const since = new Date(sinceIso || (Date.now() - WA_JANELA_MS)).getTime();
  const entries = (waEnsureState().log || [])
    .filter(entry => entry && entry.at && new Date(entry.at).getTime() >= since)
    .filter(entry => entry.kind !== 'relatorio');
  const sent = entries.filter(entry => entry.status === 'ok' && entry.kind !== 'apresentacao');
  const presentations = entries.filter(entry => entry.status === 'ok' && entry.kind === 'apresentacao');
  const failures = entries.filter(entry => entry.status === 'erro');
  const lines = [];
  lines.push(`Resumo do Jaci${title ? ` — ${title}` : ''}`);
  lines.push(`${fmtDate(TODAY)} às ${fmtClock(new Date())}`);
  lines.push(`Enviadas: ${sent.length}`);
  if (presentations.length) lines.push(`Apresentações enviadas: ${presentations.length}`);
  lines.push(`Não enviadas: ${failures.length}`);
  if (extra && Number(extra.pending) > 0) lines.push(`Na fila: ${Number(extra.pending)}`);
  if (failures.length) {
    lines.push('');
    lines.push('Não receberam:');
    failures.slice(0, 30).forEach(entry => {
      const who = entry.name || entry.to || 'Número';
      const phone = entry.to && entry.to !== who ? ` (${entry.to})` : '';
      lines.push(`• ${who}${phone} — ${entry.error || 'falha no envio'}`);
    });
    if (failures.length > 30) lines.push(`… e mais ${failures.length - 30} falha(s).`);
  } else {
    lines.push('');
    lines.push('Nenhuma falha registrada nesta rodada.');
  }
  return lines.join('\n');
}

async function waReportSend(title, sinceIso, extra, force) {
  const cfg = waReportCfg();
  if (!cfg.phone) return false;
  if (!force && !cfg.enabled) return false;
  /* Relatório nunca disputa a fila: se um já está saindo, o próximo espera. */
  if (cfg.sending) return false;
  cfg.sending = true;
  try {
    await waSendTo(null, cfg.phone, waReportText(title, sinceIso, extra), 'relatorio', '', { skipPresentation: true });
    cfg.lastAt = new Date().toISOString();
    cfg.lastError = '';
    if (typeof savePrefs === 'function') savePrefs();
    return true;
  } catch (error) {
    cfg.lastAt = new Date().toISOString();
    cfg.lastError = error.message || 'falha ao enviar o relatório';
    if (typeof savePrefs === 'function') savePrefs();
    return false;
  } finally {
    cfg.sending = false;
  }
}

/* Minutos antes do SISS. Usado pelo "Antecipar" antigo e pelo erro global
   definido em Enviar. Nunca antes da abertura informada da unidade. */
function waEarlyTime(start, earlyMinutes) {
  const match = String(start || '').match(/^(\d{1,2}):(\d{2})/);
  if (!match) return '';
  const shift = Math.max(0, Math.min(180, Number(earlyMinutes) || 0));
  let minutes = Number(match[1]) * 60 + Number(match[2]);
  if (shift > 0) {
    minutes -= shift;
    const open = typeof unitHoursOpen === 'function' ? unitHoursOpen() : '';
    const openMatch = String(open || '').match(/^(\d{1,2}):(\d{2})/);
    if (openMatch) minutes = Math.max(minutes, Number(openMatch[1]) * 60 + Number(openMatch[2]));
  }
  minutes = Math.max(0, minutes);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

function waConsultationMessage(schedule) {
  if (!schedule) return false;
  const kind = String(schedule.type || schedule.source || '');
  return ['consultas', 'consultas-dia', 'antecipado'].includes(kind);
}

function waRenderText(template, patient, event, schedule) {
  const data = event && event.date ? fmtDateLong(event.date) : '';
  const startRaw = event && event.start ? event.start : (event && event.hora ? event.hora : '');
  const horaReal = startRaw ? fmtTime(startRaw) : '';
  const place = event && event.place ? event.place : '';
  const prof = event && event.professional ? event.professional : '';
  /* No "Antecipar" por aviso, o texto mostra o horário real e acrescenta o
     pedido de chegar antes. O erro global, ao contrário, informa
     diretamente o horário adiantado — é o que evita atrasos no início. */
  const perSchedule = schedule && schedule.antecipar
    ? Math.max(0, Number(schedule.earlyMinutes) > 0 ? Number(schedule.earlyMinutes) : 30)
    : 0;
  const displayEarly = !perSchedule && waConsultationMessage(schedule) ? waEarlyMinutes() : 0;
  const hora = displayEarly > 0 && startRaw ? waEarlyTime(startRaw, displayEarly) : horaReal;
  const chegar = perSchedule > 0 && startRaw ? waEarlyTime(startRaw, perSchedule) : (displayEarly > 0 ? hora : '');
  let texto = String(template || '')
    .replace(/\{nome\}/gi, patient ? patient.name || '' : '')
    .replace(/\{primeiro\}/gi, patient ? firstName(patient.name || '') : '')
    .replace(/\{cadastro\}/gi, patient ? patient.cadastro || '' : '')
    .replace(/\{data\}/gi, data)
    .replace(/\{hora\}/gi, hora)
    .replace(/\{chegar\}/gi, chegar || hora)
    .replace(/\{local\}/gi, place)
    .replace(/\{profissional\}/gi, prof)
    .replace(/\{unidade\}/gi, (state.integrations && state.integrations.siss && state.integrations.siss.unit) || 'unidade de saúde');
  if (perSchedule > 0 && chegar && !/\{chegar\}/i.test(String(template || ''))) {
    texto += ` Pedimos que chegue às ${fmtTime(chegar)}.`;
  }
  return texto;
}

/* ---------- Público-alvo dos agendamentos ---------- */

function waAgendaWindowEvents(source, targetDate, periodDays) {
  let events = typeof sissAgendaEvents === 'function' ? sissAgendaEvents() : [];
  if (!events.length && typeof agendaEventSource === 'function') events = agendaEventSource();
  const date = targetDate || TODAY;
  if (source === 'faltas' || source === 'cancelamentos') {
    const dias = Math.max(1, Number(periodDays) || 30);
    const de = dias === 1 ? TODAY : addDays(TODAY, -(dias - 1));
    const statuses = source === 'faltas' ? ['falta'] : ['cancelado'];
    return events.filter(event => event && event.date >= de && event.date <= TODAY && statuses.includes(String(event.status || '').toLowerCase()));
  }
  return events.filter(event => event && event.date === date && !event.atendimento);
}

function waPatientTagLabels(patient) {
  return (patient && Array.isArray(patient.tags) ? patient.tags : [])
    .map(item => Array.isArray(item) ? item[0] : String(item || ''))
    .filter(Boolean);
}

function waMatchesCondition(patient, value) {
  const wanted = normalize(value || '');
  if (!wanted) return false;
  const conditions = patient.conditions || [];
  if (wanted === normalize('Incompletos')) return Boolean(patient.incomplete);
  if (wanted === normalize('Sem telefone')) return !patient.phone;
  if (wanted === normalize('Gestante') || wanted === normalize('Gestantes')) return conditions.includes('gestante');
  if (wanted === normalize('Criança') || wanted === normalize('Crianças')) return conditions.includes('infantil');
  if (wanted === normalize('Domiciliado') || wanted === normalize('Domiciliados')) return conditions.includes('domiciliado');
  if (wanted === normalize('Saúde mental')) return conditions.includes('mental');
  return waPatientTagLabels(patient).some(label => {
    const current = normalize(label).replace(/s$/, '');
    const target = wanted.replace(/s$/, '');
    return current === target || current.includes(target) || target.includes(current);
  });
}

/* Condições que existem de verdade nesta base, com contagem. Só entra a
   condição marcada em pelo menos um cadastro; nada é inventado. */
let waConditionCache = { key: '', list: [] };
function waConditionOptions() {
  const patients = typeof PATIENTS !== 'undefined' ? PATIENTS : [];
  const key = `${patients.length}|${patients.length ? patients[0].id : ''}|${patients.length ? patients[patients.length - 1].id : ''}`;
  if (waConditionCache.key === key) return waConditionCache.list;
  const list = WA_CONDITIONS.map(label => {
    let count = 0;
    patients.forEach(patient => { if (waMatchesCondition(patient, label)) count += 1; });
    return { label, count };
  }).filter(option => option.count > 0)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'pt-BR'));
  waConditionCache = { key, list };
  return list;
}

function waScheduleRecipients(schedule) {
  const list = [];
  const seen = new Set();
  const add = (patient, event) => {
    if (!patient || !patient.phone) return;
    const key = waContactKey(patient);
    if (!key || seen.has(key)) return;
    const contact = waContactFor(patient);
    /* Só pula se o número marcado é o mesmo de agora. Trocou o telefone,
       volta a tentar. */
    if (contact && contact.semWhats && waPhone(contact.semWhatsPhone || '') === waPhone(patient.phone)) return;
    seen.add(key);
    list.push({ patient, event });
  };
  const source = schedule.source || 'consultas-dia';
  if (source === 'grupo') {
    const group = typeof groupById === 'function' ? groupById(schedule.groupId) : null;
    if (!group) return [];
    const when = String(schedule.when || '');
    const encontro = { date: when.slice(0, 10) || schedule.targetDate || TODAY, start: when.slice(11, 16) };
    (group.memberIds || []).forEach(id => add(typeof patientById === 'function' ? patientById(id) : null, encontro));
    return list;
  }
  if (source === 'microarea' || source === 'area') {
    const value = normalize(schedule.value || '');
    (typeof PATIENTS !== 'undefined' ? PATIENTS : []).forEach(patient => {
      const field = source === 'microarea' ? patient.microarea : (patient.territoryArea || patient.team);
      if (value && normalize(field || '') !== value) return;
      add(patient, null);
    });
    return list;
  }
  if (source === 'idade') {
    const min = Number(schedule.minAge);
    const max = Number(schedule.maxAge);
    (typeof PATIENTS !== 'undefined' ? PATIENTS : []).forEach(patient => {
      if (!patient.birth) return;
      const age = ageYears(patient.birth);
      if (Number.isFinite(min) && schedule.minAge !== '' && age < min) return;
      if (Number.isFinite(max) && schedule.maxAge !== '' && age > max) return;
      add(patient, null);
    });
    return list;
  }
  if (source === 'condicao') {
    (typeof PATIENTS !== 'undefined' ? PATIENTS : []).forEach(patient => {
      if (!waMatchesCondition(patient, schedule.condition)) return;
      add(patient, null);
    });
    return list;
  }
  if (source === 'todos') {
    (typeof PATIENTS !== 'undefined' ? PATIENTS : []).forEach(patient => add(patient, null));
    return list;
  }
  waAgendaWindowEvents(source, schedule.targetDate, schedule.periodDays).forEach(event => {
    const patient = typeof agendaPatientForEvent === 'function' ? agendaPatientForEvent(event) : null;
    add(patient, event);
  });
  return list;
}

/* ---------- Agendamentos ---------- */

function waAnyContaPronta() {
  return Object.keys(waEnsureState().accounts).some(waContaPronta);
}

/* Quando a cota volta: o uso mais antigo completa 24 h; sem uso, amanhã cedo. */
function waNextQuotaIso() {
  const wa = waEnsureState();
  const now = waNow();
  let earliest = 0;
  Object.keys(wa.accounts).forEach(alias => {
    waUsos(alias).forEach(at => {
      const libera = Number(at) + WA_JANELA_MS;
      if (libera > now && (!earliest || libera < earliest)) earliest = libera;
    });
  });
  if (!earliest) {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(8, 0, 0, 0);
    return tomorrow.toISOString();
  }
  return new Date(earliest).toISOString();
}

function waDueSchedules() {
  const wa = waEnsureState();
  const now = waNow();
  return wa.schedules.filter(item => {
    if (item.enabled === false) return false;
    if (item.status === 'concluido' || item.status === 'falhou' || item.status === 'sem-contatos' || item.status === 'parado') return false;
    if (item.status === 'aguardando-cota') return true;
    return item.when && new Date(item.when).getTime() <= now;
  });
}

async function waRunSchedule(id) {
  const wa = waEnsureState();
  const schedule = wa.schedules.find(item => item.id === id);
  if (!schedule || wa.running) return;
  if (!waAnyContaPronta()) {
    schedule.status = 'aguardando-cota';
    schedule.resumeAt = waNextQuotaIso();
    if (typeof savePrefs === 'function') savePrefs();
    if (typeof render === 'function') render(true);
    toast('Todas as contas estão sem cota agora. O aviso continua sozinho quando a cota liberar.', 'error');
    return;
  }
  wa.running = id;
  schedule.status = 'enviando';
  schedule.lastRun = new Date().toISOString();
  if (typeof render === 'function') render(true);

  const all = waScheduleRecipients(schedule);
  schedule.total = all.length;
  if (!Array.isArray(schedule.sentKeys)) schedule.sentKeys = [];
  if (!Array.isArray(schedule.failedKeys)) schedule.failedKeys = [];
  if (typeof schedule.sent !== 'number') schedule.sent = schedule.sentKeys.length;
  if (typeof schedule.failures !== 'number') schedule.failures = schedule.failedKeys.length;
  const sentSet = new Set(schedule.sentKeys);
  const failedSet = new Set(schedule.failedKeys);
  const pending = all.filter(item => {
    const key = waContactKey(item.patient);
    return key && !sentSet.has(key) && !failedSet.has(key);
  });

  if (!all.length) {
    schedule.status = 'sem-contatos';
    wa.running = '';
    if (typeof savePrefs === 'function') savePrefs();
    if (typeof render === 'function') render(true);
    diagAviso('whatsapp', `Aviso "${String(schedule.label || schedule.id).slice(0, 60)}" não começou: nenhum contato com telefone`, {
      publico: schedule.source || undefined
    });
    toast('Nenhum contato com telefone para este aviso.', 'error');
    return;
  }
  if (!pending.length) {
    schedule.status = schedule.failures && !schedule.sent ? 'falhou' : 'concluido';
    wa.running = '';
    if (typeof savePrefs === 'function') savePrefs();
    if (typeof render === 'function') render(true);
    diagInfo('whatsapp', `Aviso "${String(schedule.label || schedule.id).slice(0, 60)}": todos os contatos já tinham sido tratados`, {
      enviados: Number(schedule.sent || 0),
      falhas: Number(schedule.failures || 0)
    });
    toast('Todos os contatos deste aviso já foram tratados.');
    return;
  }

  for (const item of pending) {
    if (!waEnsureState().running) break;
    const alias = waEscolherConta(schedule.account);
    if (!alias) {
      /* Sem cota em nenhuma conta: guarda o resto da fila para amanhã. */
      schedule.status = 'aguardando-cota';
      schedule.resumeAt = waNextQuotaIso();
      break;
    }
    const key = waContactKey(item.patient);
    const text = waRenderText(schedule.text, item.patient, item.event, schedule);
    try {
      await waDeliver(alias, item.patient, item.patient.phone, text, schedule.source);
      schedule.sentKeys.push(key);
      schedule.sent = (schedule.sent || 0) + 1;
    } catch (error) {
      schedule.failedKeys.push(key);
      schedule.failures = (schedule.failures || 0) + 1;
    }
    const handled = (schedule.sent || 0) + (schedule.failures || 0);
    schedule.progress = schedule.total ? Math.round(handled / schedule.total * 100) : 0;
    if (typeof savePrefs === 'function') savePrefs();
    if ((schedule.sent + schedule.failures) % 5 === 0 && typeof render === 'function') render(true);
    await waSleep(WA_INTERVALO_MIN + Math.floor(Math.random() * (WA_INTERVALO_MAX - WA_INTERVALO_MIN)));
  }

  if (wa.running === id) {
    wa.running = '';
    if (schedule.status !== 'aguardando-cota') {
      const handled = (schedule.sent || 0) + (schedule.failures || 0);
      if (handled >= schedule.total) {
        schedule.status = schedule.failures && !schedule.sent ? 'falhou' : 'concluido';
        schedule.progress = 100;
      } else {
        schedule.status = 'parado';
      }
    }
    if (typeof savePrefs === 'function') savePrefs();
    if (typeof render === 'function') render(true);
    const resumo = {
      enviados: Number(schedule.sent || 0),
      falhas: Number(schedule.failures || 0),
      total: Number(schedule.total || 0),
      estado: schedule.status,
      duracao: schedule.lastRun ? Date.now() - new Date(schedule.lastRun).getTime() : undefined
    };
    if (schedule.status === 'falhou' || (resumo.falhas && !resumo.enviados)) {
      diagErro('whatsapp', `Aviso "${String(schedule.label || schedule.id).slice(0, 60)}" terminou sem envios`, resumo);
    } else if (resumo.falhas) {
      diagAviso('whatsapp', `Aviso "${String(schedule.label || schedule.id).slice(0, 60)}" terminou com falhas`, resumo);
    } else {
      diagInfo('whatsapp', `Aviso "${String(schedule.label || schedule.id).slice(0, 60)}" concluído`, resumo);
    }
    if (schedule.status === 'concluido') toast(`Aviso concluído: ${schedule.sent} enviados, ${schedule.failures} falhas.`);
    if (schedule.status === 'aguardando-cota') toast('Cota esgotada. O Jaci continua amanhã automaticamente.');
    if (schedule.status === 'concluido' || schedule.status === 'falhou' || schedule.status === 'parado') {
      const pendingCount = Math.max(0, Number(schedule.total || 0) - (Number(schedule.sent || 0) + Number(schedule.failures || 0)));
      waReportSend(schedule.label || 'Aviso concluído', schedule.lastRun || new Date(Date.now() - WA_JANELA_MS).toISOString(), { pending: pendingCount }).catch(() => {});
    }
  }
}

function waStopSchedules() {
  const wa = waEnsureState();
  if (wa.running) {
    const schedule = wa.schedules.find(item => item.id === wa.running);
    if (schedule) { schedule.status = 'parado'; } else { wa.running = ''; }
    wa.running = '';
    if (typeof savePrefs === 'function') savePrefs();
    if (typeof render === 'function') render(true);
    toast('Envio interrompido.');
  }
}

async function waTickSchedules() {
  const wa = waEnsureState();
  if (wa.running) return;
  const due = waDueSchedules();
  if (!due.length) return;
  const next = due.sort((a, b) => new Date(a.when) - new Date(b.when))[0];
  if (next.status === 'aguardando-cota' && !waAnyContaPronta()) return;
  await waRunSchedule(next.id);
}

/* ---------- Respostas automáticas ---------- */

/* O motor guarda as mensagens recebidas em memória. A cada intervalo o
   Jaci pergunta o que chegou depois do último número lido e, quando a
   mensagem contém uma das palavras escolhidas, responde com as consultas
   agendadas dos cadastros que usam aquele telefone. O telefone é a
   identidade: mãe e filhos no mesmo número recebem a resposta juntos. */

function waAutoEnsure() {
  return waEnsureState().autoReply;
}

function waAutoFold(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function waAutoKeywordList(ar) {
  return String(ar.keywords || '')
    .split(/[,;\n]+/)
    .map(item => waAutoFold(item.trim()))
    .filter(Boolean);
}

function waAutoPhoneMatches(patientPhone, senderPhone) {
  const a = waDigits(patientPhone);
  const b = waDigits(senderPhone);
  if (!a || !b) return false;
  const strip = value => (value.startsWith('55') && value.length > 11 ? value.slice(2) : value);
  const na = strip(a);
  const nb = strip(b);
  if (na === nb) return true;
  /* Um dos lados pode estar sem DDD ou sem o 55 do país. */
  return na.length >= 8 && nb.length >= 8 && na.slice(-8) === nb.slice(-8);
}

function waAutoPatientsForPhone(senderPhone) {
  const list = [];
  const patients = typeof PATIENTS !== 'undefined' ? PATIENTS : [];
  patients.forEach(patient => {
    if (!patient) return;
    if (waAutoPhoneMatches(patient.phone, senderPhone) || waAutoPhoneMatches(patient.phone2, senderPhone)) {
      list.push(patient);
    }
  });
  return list;
}

function waAutoFutureConsults(patients) {
  if (!patients.length || typeof waRuleAllAgendaEvents !== 'function') return [];
  const ids = new Set(patients.map(patient => patient.id));
  const keys = new Set(patients.map(patient => waContactKey(patient)));
  const seen = new Set();
  const out = [];
  waRuleAllAgendaEvents().forEach(event => {
    if (!event || !event.date || event.date < TODAY) return;
    if (event.type && event.type !== 'consulta') return;
    if (waRuleEventStatus(event) !== 'agendado') return;
    const patient = waRuleEventPatient(event);
    if (!patient) return;
    if (!ids.has(patient.id) && !keys.has(waContactKey(patient))) return;
    const key = [patient.id, event.date, event.start || '', normalize(event.professional || '')].join('|');
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ patient, event });
  });
  return out.sort((a, b) => String(a.event.date + (a.event.start || '')).localeCompare(String(b.event.date + (b.event.start || ''))));
}

function waAutoCompose(ar, patients, consults) {
  const first = patients[0] || {};
  const unidade = (state.integrations && state.integrations.siss && state.integrations.siss.unit) || 'unidade de saúde';
  const lista = consults.length
    ? consults.map(item => {
      const where = item.event.place ? ` — ${item.event.place}` : '';
      const who = item.event.professional ? ` com ${item.event.professional}` : '';
      const record = item.patient.cadastro ? ` (cadastro ${item.patient.cadastro})` : '';
      return `• ${item.patient.name || 'Cadastro'}${record}: ${fmtDateLong(item.event.date)} às ${fmtTime(item.event.start || '')}${who}${where}`;
    }).join('\n')
    : 'Não encontrei consulta agendada para este número agora.';
  const template = String(ar.template || WA_AUTO_TEXT);
  let text = template
    .replace(/\{primeiro\}/gi, first.name ? firstName(first.name) : '')
    .replace(/\{nome\}/gi, first.name || '')
    .replace(/\{cadastro\}/gi, first.cadastro || '')
    .replace(/\{unidade\}/gi, unidade)
    .replace(/\{lista\}/gi, lista);
  /* Sem {lista} no texto, a lista entra no fim para a resposta nunca sair
     sem as consultas. */
  if (!/\{lista\}/i.test(template)) text += `\n\n${lista}`;
  return text.trim();
}

async function waAutoPoll(force) {
  const ar = waAutoEnsure();
  if (!ar.enabled || ar.running) return;
  if (!force && waNow() - Number(ar.lastPollAt || 0) < Math.max(1, Number(ar.intervalMin) || 3) * 60000) return;
  if (!waAnyContaPronta()) return;
  ar.running = true;
  try {
    const data = await waApi('GET', `/inbox?since=${encodeURIComponent(ar.lastSeq || 0)}`);
    const messages = Array.isArray(data.messages) ? data.messages.slice() : [];
    const lastSeq = Number(data.last) || 0;
    /* Primeira leitura só marca o ponto de partida: mensagens antigas não
       podem gerar resposta em atacado quando a função é ligada. */
    if (!ar.started) {
      ar.started = true;
      ar.lastSeq = lastSeq;
      ar.lastPollAt = waNow();
      if (typeof savePrefs === 'function') savePrefs();
      return;
    }
    if (lastSeq < Number(ar.lastSeq || 0)) ar.lastSeq = 0;
    const keywords = waAutoKeywordList(ar);
    const cooldown = Math.max(1, Number(ar.cooldownHours) || 6) * 3600000;
    messages.sort((a, b) => Number(a.seq) - Number(b.seq));
    for (const msg of messages) {
      ar.lastSeq = Math.max(Number(ar.lastSeq) || 0, Number(msg.seq) || 0);
      if (!msg || !msg.text) continue;
      const folded = waAutoFold(msg.text);
      if (!keywords.length || !keywords.some(word => folded.includes(word))) continue;
      const from = msg.from || '';
      if (!from) continue;
      const lastAt = Number(ar.lastReply[from] || 0);
      if (lastAt && waNow() - lastAt < cooldown) continue;
      const patients = waAutoPatientsForPhone(from);
      if (!patients.length) continue;
      const consults = waAutoFutureConsults(patients);
      const text = waAutoCompose(ar, patients, consults);
      const session = waSession(msg.alias);
      const alias = session && session.connected ? msg.alias : waEscolherConta('');
      if (!alias) continue;
      const entry = {
        at: new Date().toISOString(),
        from,
        alias,
        name: patients.map(patient => patient.name).filter(Boolean).join(' · '),
        cadastros: patients.map(patient => patient.cadastro).filter(Boolean).join(', '),
        consults: consults.length,
        text
      };
      try {
        await waDeliver(alias, patients[0], from, text, 'resposta');
        ar.lastReply[from] = waNow();
        ar.history.unshift(Object.assign({ status: 'ok' }, entry));
      } catch (error) {
        ar.history.unshift(Object.assign({ status: 'erro', error: error.message }, entry));
      }
      ar.history = ar.history.slice(0, 200);
      if (typeof savePrefs === 'function') savePrefs();
      await waSleep(WA_INTERVALO_MIN + Math.floor(Math.random() * (WA_INTERVALO_MAX - WA_INTERVALO_MIN)));
    }
    ar.lastPollAt = waNow();
    if (typeof savePrefs === 'function') savePrefs();
    if (typeof render === 'function' && state.page === 'avisos' && (wa.ui.tab || '') === 'respostas') render(true);
  } catch (error) {
    /* Motor desligado ou conta caindo: a próxima conferência tenta de novo. */
    ar.lastPollAt = waNow();
  } finally {
    ar.running = false;
  }
}

async function waTickAutoReply() {
  try {
    if (typeof state !== 'undefined' && state.wa && state.wa.autoReply && state.wa.autoReply.enabled) {
      await waAutoPoll(false);
    }
  } catch (error) { }
}

/* ---------- Tela ---------- */

function waTabs() {
  const wa = waEnsureState();
  const conta = wa.ui.tab || 'contas';
  const tabs = [
    ['contas', 'Contas', 0],
    ['enviar', 'Enviar', 0],
    ['agendamentos', 'Programações', typeof waRulesEnsure === 'function' ? waRulesEnsure().rules.filter(item => item.enabled !== false).length : wa.schedules.filter(item => item.status === 'agendado').length],
    ['respostas', 'Respostas', wa.autoReply && wa.autoReply.enabled ? 1 : 0],
    ['historico', 'Histórico', wa.log.length],
    ['problemas', 'Problemas', waProblemList().length]
  ];
  return `<div class="tabs" role="tablist">${tabs.map(([value, label, count]) => `<button class="tab ${conta === value ? 'is-active' : ''}" data-wa-action="tab" data-tab="${value}" type="button">${label}${count ? `<span class="tab-badge">${count}</span>` : ''}</button>`).join('')}</div>`;
}

function waStatusTag(alias) {
  const session = waSession(alias);
  const meta = WA_STATUS[session && session.status ? session.status : 'offline'] || WA_STATUS.offline;
  return `<span class="status-line ${session && session.connected ? 'is-on' : 'is-off'}"><span class="status-dot"></span>${meta.label}</span>`;
}

function waAccountCard(alias) {
  const cfg = waAccountCfg(alias);
  const session = waSession(alias);
  const used = waUsos(alias).length;
  const phone = session && session.device_jid ? String(session.device_jid).split('@')[0] : '';
  const banida = waBanida(alias);
  const presentation = waPresentationText(alias);
  return `<article class="wa-account" data-wa-account="${esc(alias)}">
    <div class="wa-account-head">
      ${avatar(cfg.label || alias, 'avatar-sm')}
      <div class="wa-account-copy">
        <strong>${esc(cfg.label || alias)}</strong>
        <span class="small muted">${phone ? esc(phone) : esc(alias)}${session && session.paired ? '  conectado antes' : ''}</span>
      </div>
      ${waStatusTag(alias)}
    </div>
    <div class="wa-account-meta">
      <div class="wa-quota">
        ${progressBar(cfg.cota ? used / cfg.cota * 100 : 0, used >= cfg.cota ? 'clay' : '')}
        <span class="small">${used} de ${cfg.cota} nas últimas 24 h</span>
      </div>
      ${banida ? `<span class="tag tag-red">Bloqueio de 24 h até ${fmtStamp(Number(cfg.banDesde) + WA_JANELA_MS)}</span>` : ''}
      ${presentation ? `<span class="tag tag-green">Apresentação pronta</span>` : `<span class="tag tag-gray">Sem apresentação</span>`}
      ${session && session.detail ? `<span class="tiny muted">${esc(session.detail)}</span>` : ''}
    </div>
    <div class="wa-account-actions">
      ${session && session.connected
        ? `<button class="btn btn-ghost btn-sm" data-wa-action="disconnect" data-alias="${esc(alias)}" type="button">Desconectar</button>`
        : `<button class="btn btn-primary btn-sm" data-wa-action="connect" data-alias="${esc(alias)}" type="button">${icon('qr-code')}Conectar</button>`}
      <button class="btn btn-ghost btn-sm" data-wa-action="presentation" data-alias="${esc(alias)}" type="button">${icon('message')}Apresentação</button>
      <button class="btn btn-ghost btn-sm" data-wa-action="remove" data-alias="${esc(alias)}" type="button">Remover</button>
    </div>
    <div class="wa-account-edit">
      <label class="field"><span>Nome da conta</span><input class="input" data-wa-field="label" data-alias="${esc(alias)}" value="${esc(cfg.label || alias)}"></label>
      <label class="field"><span>Cota em 24 h</span><input class="input" type="number" min="1" max="999" data-wa-field="cota" data-alias="${esc(alias)}" value="${cfg.cota}"></label>
    </div>
  </article>`;
}

function waPresentationSample() {
  const patients = typeof PATIENTS !== 'undefined' ? PATIENTS : [];
  return patients.find(patient => patient && patient.phone && patient.name) || { name: 'Maria da Silva', cadastro: '0000', phone: '' };
}

function waPresentationPreviewInner(text) {
  const rendered = waRenderText(text, waPresentationSample(), null, null).trim();
  return `<div class="wa-msg-preview-head"><span class="wa-msg-dot"></span>Prévia da mensagem</div>
    <div class="wa-msg-bubble">${rendered ? esc(rendered).replace(/\n/g, '<br>') : '<span class="muted">Escreva a apresentação para ver a prévia.</span>'}</div>`;
}

function waPresentationPreviewHtml(text) {
  return `<div class="wa-msg-preview" data-wa-presentation-preview>${waPresentationPreviewInner(text)}</div>`;
}

function waOpenPresentationModal(alias) {
  const cfg = waAccountCfg(alias);
  const hasPresentation = Boolean(waPresentationText(alias));
  const text = hasPresentation ? cfg.presentation.text : WA_PRESENTATION_DEFAULT;
  const presented = Object.keys(cfg.presented || {}).length;
  showModal({
    title: `Apresentação de ${waContaLabel(alias)}`,
    subtitle: 'Uma mensagem curta enviada antes do primeiro contato com cada número.',
    size: 'modal-lg',
    body: `<form class="form-stack" data-wa-form="presentation" data-alias="${esc(alias)}" id="wa-presentation-form">
      <label class="field"><span>Texto que a pessoa recebe</span>
        <textarea class="input input-block" name="text" rows="6" required>${esc(text)}</textarea>
        <span class="field-hint">Variáveis: {primeiro}, {nome}, {cadastro} e {unidade}. A apresentação sai uma única vez por número; se vários cadastros usam o mesmo telefone, ela não se repete.</span>
      </label>
      <div class="wa-var-chips">
        ${['{primeiro}', '{nome}', '{cadastro}', '{unidade}'].map(variable => `<button class="wa-var-chip" data-wa-action="presentation-insert-var" data-var="${esc(variable)}" type="button">${esc(variable)}</button>`).join('')}
      </div>
      ${waPresentationPreviewHtml(text)}
      <p class="small muted">${presented ? `${presented} número(s) desta conta já receberam a apresentação.` : 'Nenhum número desta conta recebeu a apresentação ainda.'} Ela é enviada imediatamente antes da primeira mensagem de cada número.</p>
    </form>`,
    foot: `${hasPresentation ? `<button class="btn btn-ghost" data-wa-action="presentation-clear" data-alias="${esc(alias)}" type="button">Remover apresentação</button>` : ''}
      <button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" type="submit" form="wa-presentation-form">${hasPresentation ? 'Salvar apresentação' : 'Criar apresentação'}</button>`
  });
}

function waUpdatePresentationPreview(form) {
  if (!form) return;
  const box = form.querySelector('[data-wa-presentation-preview]');
  const field = form.querySelector('textarea[name="text"]');
  if (box && field) box.innerHTML = waPresentationPreviewInner(field.value);
}

function waEngineCard() {
  const wa = waEnsureState();
  const engine = wa.engine || {};
  const sessions = wa.sessions || [];
  const connected = sessions.filter(item => item.connected).length;
  if (!sessions.length && !engine.ready) {
    return `<div class="note wa-engine-note">${icon('whatsapp')}<div><span class="strong">Motor do WhatsApp indisponível.</span><span class="small muted">${esc(engine.error || 'Abra o Jaci instalado para conectar contas. A prévia no navegador não sobe o motor.')}</span></div></div>`;
  }
  return `<div class="wa-engine">
    <span class="status-line ${connected ? 'is-on' : 'is-off'}"><span class="status-dot"></span>${connected} de ${sessions.length} conta(s) conectada(s)</span>
    <span class="tiny muted">${engine.at ? `Última leitura ${fmtClock(engine.at)}` : ''}</span>
    <button class="btn btn-ghost btn-sm" data-wa-action="refresh" type="button">${icon('refresh')}Atualizar</button>
  </div>`;
}

function waAccountsView() {
  const wa = waEnsureState();
  const aliases = Object.keys(wa.accounts);
  return `<div class="wa-layout">
    <section class="card card-flush">
      <div class="card-head"><div><h2>Contas de WhatsApp</h2><p>Cada conta tem cota própria de 24 horas. O Jaci usa a que tem mais folga.</p></div></div>
      <div class="card-body stack">
        ${waEngineCard()}
        ${aliases.length ? aliases.map(waAccountCard).join('') : `<div class="note">Nenhuma conta adicionada. Conecte um número para o Jaci enviar avisos direto, sem abrir o WhatsApp Web.</div>`}
      </div>
    </section>
    <aside class="comms-side">
      <section class="rail-card">
        <div class="rail-card-head"><div><h2>Adicionar conta</h2><p>Um número por conta</p></div></div>
        <div class="rail-card-body">
          <form class="form-stack" data-wa-form="add-account">
            <label class="field"><span>Nome para reconhecer</span><input class="input" name="label" required placeholder="Ex.: Recepção"><span class="field-hint">É o nome que aparece só dentro do Jaci, para você diferenciar as contas.</span></label>
            <label class="field"><span>Apelido técnico (opcional)</span><input class="input" name="alias" placeholder="recepcao" pattern="[a-zA-Z0-9._-]{1,32}"><span class="field-hint">Vira o nome da pasta desta conta no computador. Não aparece no celular. O aparelho conectado aparece como <strong>Jaci</strong>.</span></label>
            <button class="btn btn-primary btn-sm btn-block" type="submit">${icon('plus')}Adicionar conta</button>
          </form>
        </div>
      </section>
      <section class="rail-card">
        <div class="rail-card-head"><div><h2>Cotas e bloqueios</h2><p>Proteção contra banimento</p></div></div>
        <div class="rail-card-body stack">
          <p class="small muted">A cota é uma janela rolante de 24 h por conta. Ao atingir o limite, o Jaci passa para outra conta com folga. Se o WhatsApp bloquear o número, a conta fica parada por 24 h e pede QR novo.</p>
          <div class="note">${icon('shield')}Nenhum dado clínico deve ser enviado. O texto fica no histórico da pessoa e no registro de ações.</div>
        </div>
      </section>
    </aside>
  </div>`;
}

function waSearchResults(query) {
  const term = searchNormalize(query);
  if (!term) return [];
  const results = [];
  for (const patient of (typeof PATIENTS !== 'undefined' ? PATIENTS : [])) {
    if (!patient.phone) continue;
    const hay = searchNormalize(`${patient.name} ${patient.cadastro} ${patient.cns} ${patient.cpf} ${patient.phone}`);
    if (hay.includes(term)) results.push(patient);
    if (results.length >= 8) break;
  }
  return results;
}

function waResultsHtml(query) {
  if (!query) return '';
  const results = waSearchResults(query);
  if (!results.length) return `<div class="list-empty">Nenhuma pessoa com telefone para "${esc(query)}".</div>`;
  return results.map(patient => `<button class="wa-result" type="button" data-wa-action="pick" data-patient="${esc(patient.id)}">
    <span class="wa-result-copy"><strong>${esc(patient.name)}</strong><span class="small muted">Cadastro ${esc(patient.cadastro || '-')}  ${esc(patient.phone)}</span></span>
    ${tag(patient.microarea ? `Micro ${patient.microarea}` : 'Sem microárea', 'gray')}
  </button>`).join('');
}

function waSendView() {
  const wa = waEnsureState();
  const report = waReportCfg();
  const target = wa.ui.target;
  const aliases = Object.keys(wa.accounts);
  return `<div class="wa-layout">
    <section class="card card-flush">
      <div class="card-head"><div><h2>Enviar mensagem</h2><p>Escolha a pessoa, escreva e o Jaci envia pela conta com cota disponível.</p></div></div>
      <div class="card-body">
        <form class="form-stack" data-wa-form="send">
          <label class="field"><span>Buscar por nome, cadastro, CPF, CNS ou telefone</span>
            <input class="input" data-wa-search value="${esc(wa.ui.search || '')}" placeholder="Digite para buscar" autocomplete="off">
          </label>
          <div class="wa-results" id="wa-search-results">${waResultsHtml(wa.ui.search || '')}</div>
          ${target ? `<div class="wa-target">
            ${avatar(target.name, 'avatar-sm')}
            <span class="wa-target-copy"><strong>${esc(target.name)}</strong><span class="small muted">Cadastro ${esc(target.cadastro || '-')}  ${esc(target.phone)}</span></span>
            <button class="btn btn-ghost btn-sm" data-wa-action="clear-target" type="button">Trocar</button>
          </div>` : `<div class="note">Nenhuma pessoa escolhida. Busque acima ou digite um número avulso abaixo.</div>`}
          ${target ? '' : `<label class="field"><span>Ou um número avulso</span><input class="input" name="phone" inputmode="tel" placeholder="DDD e número"></label>`}
          <label class="field"><span>Mensagem</span><textarea class="input input-block" name="text" rows="4" required placeholder="Escreva a mensagem">${esc(wa.ui.text || '')}</textarea></label>
          <div class="form-grid">
            <label class="field"><span>Conta</span><select class="select input-block" name="account">
              <option value="auto">Automática (mais cota livre)</option>
              ${aliases.map(alias => `<option value="${esc(alias)}" ${wa.ui.account === alias ? 'selected' : ''}>${esc(waContaLabel(alias))}</option>`).join('')}
            </select></label>
            <div class="wa-send-side">
              <button class="btn btn-primary" type="submit" ${aliases.length ? '' : 'disabled'}>${icon('send')}Enviar agora</button>
              ${aliases.length ? '' : `<span class="tiny muted">Adicione uma conta em Contas.</span>`}
            </div>
          </div>
        </form>
      </div>
    </section>
    <aside class="comms-side">
      <section class="rail-card">
        <div class="rail-card-head"><div><h2>Antes de enviar</h2><p>Horário e adiantamento</p></div></div>
        <div class="rail-card-body stack">
          <div class="row-between"><span class="small">Funcionamento da unidade</span><strong class="small">${esc(unitHours())}</strong></div>
          <form class="form-stack" data-wa-form="early" id="wa-early-form">
            <label class="field"><span>Informar a consulta com quantos minutos de antecedência</span>
              <div class="row" style="gap:.4rem;align-items:center">
                <input class="input" type="number" min="0" max="180" step="1" name="earlyMinutes" value="${waEarlyMinutes()}">
                <span class="small muted">minutos</span>
              </div>
            </label>
            <p class="small muted"><strong>0 desliga.</strong> Com 10, por exemplo, a mensagem informa a consulta 10 minutos antes do horário real, nunca antes da unidade abrir. O horário no SISS não muda.</p>
            <div class="row" style="gap:.5rem;flex-wrap:wrap">
              <button class="btn btn-secondary btn-sm" type="submit">${icon('save')}Salvar</button>
              <button class="btn btn-ghost btn-sm" data-action="unit-hours-edit" type="button">${icon('edit')}Editar horário</button>
            </div>
          </form>
        </div>
      </section>
      <section class="rail-card">
        <div class="rail-card-head"><div><h2>Relatório por WhatsApp</h2><p>Enviados e não enviados</p></div></div>
        <div class="rail-card-body stack">
          <form class="form-stack" data-wa-form="report" id="wa-report-form">
            <label class="field"><span>Número que recebe o relatório</span>
              <input class="input input-block" type="tel" inputmode="tel" name="phone" value="${esc(report.phone || '')}" placeholder="DDD e número">
            </label>
            <label class="group-member-priority" style="font-size:.72rem">
              <input type="checkbox" name="enabled" ${report.enabled ? 'checked' : ''}>
              <span class="check-box">${icon('check')}</span>
              <span>Enviar sozinho ao terminar cada aviso</span>
            </label>
            <div class="row" style="gap:.5rem;flex-wrap:wrap">
              <button class="btn btn-secondary btn-sm" type="submit">${icon('save')}Salvar</button>
              ${report.phone ? `<button class="btn btn-ghost btn-sm" data-wa-action="report-send" type="button">${icon('send')}Enviar agora</button>` : ''}
            </div>
            <p class="small muted">O resumo informa quantos avisos foram enviados e quem não recebeu, com o motivo. O número do relatório não recebe a apresentação automática.</p>
            ${report.lastAt ? `<p class="tiny muted">Último relatório: ${esc(fmtStamp(report.lastAt))}${report.lastError ? ` • ${esc(report.lastError)}` : ''}</p>` : ''}
          </form>
        </div>
      </section>
      <section class="rail-card">
        <div class="rail-card-head"><div><h2>Sem WhatsApp</h2><p>Não insistir</p></div></div>
        <div class="rail-card-body">
          <p class="small muted">Quando o motor informa que o número não tem WhatsApp, o Jaci marca a pessoa e para de tentar. A marca aparece na ficha e em Problemas.</p>
        </div>
      </section>
    </aside>
  </div>`;
}

function waSchedulesView() {
  if (typeof waRulesView === 'function') return waRulesView();
  const wa = waEnsureState();
  const list = wa.schedules.slice().sort((a, b) => String(a.when).localeCompare(String(b.when)));
  return `<div class="wa-layout">
    <section class="card card-flush">
      <div class="card-head"><div><h2>Avisos agendados</h2><p>Consultas do dia, avisos antecipados, faltas, cancelamentos e grupos.</p></div><button class="btn btn-primary btn-sm" data-wa-action="schedule-new" type="button">${icon('plus')}Novo agendamento</button></div>
      <div class="card-body stack">
        ${list.length ? list.map(schedule => {
          const meta = WA_SOURCES[schedule.source] || { label: schedule.source };
          const status = schedule.status || 'agendado';
          const statusMeta = WA_RUN_STATUS[status] || WA_RUN_STATUS.agendado;
          const handled = new Set(schedule.sentKeys || []).size + new Set(schedule.failedKeys || []).size;
          const restantes = schedule.total ? Math.max(0, schedule.total - handled) : 0;
          return `<article class="wa-schedule">
            <div class="wa-schedule-head"><strong>${esc(schedule.label || meta.label)}</strong>${tag(statusMeta.label, statusMeta.tone)}</div>
            <div class="wa-schedule-meta small muted">
              <span>${esc(meta.label)}  envio ${schedule.when ? fmtStamp(schedule.when) : '-'}</span>
              ${schedule.targetDate ? `<span>data alvo ${esc(fmtDate(schedule.targetDate))}</span>` : ''}
              ${schedule.total ? `<span>${new Set(schedule.sentKeys || []).size} de ${schedule.total} enviados${restantes ? `  ${restantes} na fila` : ''}</span>` : ''}
              ${schedule.failures ? `<span>${schedule.failures} falhas</span>` : ''}
              ${schedule.resumeAt && status === 'aguardando-cota' ? `<span>retoma ${fmtStamp(schedule.resumeAt)}</span>` : ''}
              ${schedule.source === 'idade' ? `<span>${esc(schedule.minAge || '0')} a ${esc(schedule.maxAge || 'sem limite')} anos</span>` : ''}
              ${schedule.source === 'condicao' ? `<span>${esc(schedule.condition || 'condição')}</span>` : ''}
              ${schedule.antecipar ? `<span>chegar ${esc(schedule.earlyMinutes || 30)} min antes</span>` : ''}
            </div>
            ${schedule.progress ? progressBar(schedule.progress, schedule.failures ? 'clay' : '') : ''}
            <div class="wa-schedule-actions">
              <button class="btn btn-secondary btn-sm" data-wa-action="schedule-run" data-id="${esc(schedule.id)}" type="button" ${schedule.status === 'enviando' ? 'disabled' : ''}>${icon('play')}Rodar agora</button>
              <button class="btn btn-ghost btn-sm" data-wa-action="schedule-toggle" data-id="${esc(schedule.id)}" type="button">${schedule.enabled === false ? 'Reativar' : 'Pausar'}</button>
              <button class="btn btn-ghost btn-sm" data-wa-action="schedule-delete" data-id="${esc(schedule.id)}" type="button">Excluir</button>
            </div>
          </article>`;
        }).join('') : `<div class="note">Nenhum aviso agendado. Crie um para avisar as consultas do dia ou um grupo.</div>`}
        ${wa.running ? `<button class="btn btn-secondary btn-sm" data-wa-action="stop-schedules" type="button">Interromper envio em andamento</button>` : ''}
      </div>
    </section>
    <aside class="comms-side">
      <section class="rail-card">
        <div class="rail-card-head"><div><h2>Como funciona</h2><p>Fila respeitosa</p></div></div>
        <div class="rail-card-body stack">
          <p class="small muted">O Jaci envia uma mensagem por vez, com intervalo humano, e troca de conta quando a cota aperta. A pessoa sem WhatsApp é marcada para não insistir.</p>
          <p class="small muted">Ao marcar “Pedir para chegar antes”, o aviso usa o horário do SISS menos os minutos escolhidos, mas nunca antes da abertura informada da unidade.</p>
          <p class="small muted">Em avisos amplos (todos, faixa de idade ou condição), se a cota de todas as contas acabar, o envio para e continua sozinho nos próximos dias até terminar a fila. Quem já recebeu não recebe de novo.</p>
          <p class="small muted">“Antecipar” só é oferecido quando a unidade já abriu.</p>
        </div>
      </section>
    </aside>
  </div>`;
}

function waAutoReplyView() {
  const ar = waAutoEnsure();
  const wa = waEnsureState();
  const connected = (wa.sessions || []).filter(session => session.connected).length;
  const estado = ar.enabled
    ? (connected ? `Ligada · confere a cada ${ar.intervalMin} min` : 'Ligada · nenhuma conta conectada')
    : 'Desligada';
  const history = ar.history.slice(0, 30);
  return `<div class="wa-layout">
    <section class="card card-flush">
      <div class="card-head">
        <div><h2>Respostas automáticas</h2><p>O Jaci lê as mensagens recebidas e devolve as consultas de quem escreveu.</p></div>
        ${tag(estado, ar.enabled ? (connected ? 'green' : 'amber') : 'gray')}
      </div>
      <div class="card-body">
        <form class="form-stack" data-wa-form="auto-reply">
          <label class="wa-check-row">
            <input type="checkbox" name="enabled"${ar.enabled ? ' checked' : ''}>
            <span><strong>Responder automaticamente</strong><span class="field-hint">Usa o telefone como identificação. Mãe e filhos cadastrados no mesmo número aparecem juntos na resposta.</span></span>
          </label>
          <label class="field"><span>Palavras que disparam a resposta</span>
            <input class="input" name="keywords" value="${esc(ar.keywords)}" placeholder="consulta, agendamento">
            <span class="field-hint">Separe por vírgula. A resposta sai quando a mensagem contiver uma delas, sem diferenciar maiúsculas ou acentos.</span>
          </label>
          <div class="form-grid">
            <label class="field"><span>Conferir a cada (minutos)</span>
              <input class="input" type="number" min="1" max="240" name="intervalMin" value="${esc(String(ar.intervalMin))}">
            </label>
            <label class="field"><span>Espera para responder a mesma pessoa (horas)</span>
              <input class="input" type="number" min="1" max="72" name="cooldownHours" value="${esc(String(ar.cooldownHours))}">
            </label>
          </div>
          <label class="field"><span>Texto da resposta</span>
            <textarea class="input input-block" name="template" rows="6">${esc(ar.template)}</textarea>
            <span class="field-hint">Variáveis: {primeiro}, {nome}, {cadastro}, {unidade} e {lista}. Sem {lista}, a lista de consultas entra no fim.</span>
          </label>
          <div class="row" style="gap:.5rem">
            <button class="btn btn-primary btn-sm" type="submit">${icon('check')}Salvar respostas</button>
            <button class="btn btn-secondary btn-sm" data-wa-action="auto-check" type="button">${icon('refresh')}Conferir agora</button>
          </div>
        </form>
      </div>
    </section>
    <aside class="comms-side">
      <section class="rail-card">
        <div class="rail-card-head"><div><h2>Como funciona</h2><p>Telefone como login</p></div></div>
        <div class="rail-card-body stack">
          <p class="small muted">Quando alguém escreve “consulta”, o Jaci procura os cadastros daquele telefone e responde com nome, cadastro, data e hora das consultas agendadas.</p>
          <p class="small muted">A resposta sai pela mesma conta de WhatsApp que recebeu a mensagem. Se ela estiver desconectada, o Jaci usa outra conta conectada com cota livre.</p>
          <p class="small muted">Nada é respondido duas vezes para o mesmo número dentro do tempo de espera. O histórico abaixo mostra o que foi enviado.</p>
          <p class="small muted">O motor precisa estar aberto. Mensagens recebidas com o Jaci fechado não entram na fila.</p>
        </div>
      </section>
      <section class="rail-card">
        <div class="rail-card-head"><div><h2>Últimas respostas</h2><p>${ar.history.length} registro(s)</p></div></div>
        <div class="rail-card-body stack">
          ${history.length ? history.map(item => `<div class="wa-auto-history">
            <div class="row-between"><strong class="small">${esc(item.name || item.from)}</strong>${tag(item.status === 'ok' ? 'Respondido' : 'Falhou', item.status === 'ok' ? 'green' : 'red')}</div>
            <span class="tiny muted">${fmtStamp(item.at)} · ${esc(item.alias || '')} · ${item.consults || 0} consulta(s)</span>
            ${item.error ? `<span class="tiny muted">${esc(item.error)}</span>` : ''}
          </div>`).join('') : `<p class="small muted">Nenhuma resposta automática enviada ainda.</p>`}
        </div>
      </section>
    </aside>
  </div>`;
}

function waHistoryView() {
  const wa = waEnsureState();
  const entries = wa.log.slice(0, 120);
  return `<section class="card card-flush">
    <div class="card-head"><div><h2>Histórico de contato</h2><p>${wa.log.length} registro(s) neste computador.</p></div><button class="btn btn-ghost btn-sm" data-wa-action="history-clear" type="button">Limpar histórico</button></div>
    <div class="card-body">
      ${entries.length ? `<div class="wa-history">${entries.map(entry => `<div class="wa-history-row">
        <span class="wa-history-when small muted">${fmtStamp(entry.at)}</span>
        <span class="wa-history-copy"><strong>${esc(entry.name || entry.to || 'Número')}</strong><span class="tiny muted">${esc(entry.cadastro || '')}  ${esc(entry.alias || '')}</span></span>
        ${tag(entry.status === 'ok' ? 'Enviado' : 'Falhou', entry.status === 'ok' ? 'green' : 'red')}
        ${entry.error ? `<span class="tiny muted">${esc(entry.error)}</span>` : ''}
      </div>`).join('')}</div>` : `<div class="note">Nenhum envio registrado ainda.</div>`}
    </div>
  </section>`;
}

function waProblemList() {
  const wa = waEnsureState();
  const out = [];
  Object.keys(wa.contacts).forEach(key => {
    const record = wa.contacts[key];
    if (!record) return;
    const last = (record.attempts || [])[0];
    if (record.semWhats) out.push({ key, record, reason: 'Número sem WhatsApp', last });
    else if (last && last.status === 'erro') out.push({ key, record, reason: last.error || 'Falha no envio', last });
  });
  return out.sort((a, b) => String(b.last && b.last.at).localeCompare(String(a.last && a.last.at)));
}

function waProblemsView() {
  const problems = waProblemList();
  return `<section class="card card-flush">
    <div class="card-head"><div><h2>Problemas de contato</h2><p>Números que pedem conferência antes de nova tentativa.</p></div>${tag(`${problems.length} pessoa(s)`, problems.length ? 'amber' : 'gray')}</div>
    <div class="card-body stack">
      ${problems.length ? problems.map(item => `<article class="wa-problem">
        <div class="wa-problem-copy">
          <strong>${esc(item.record.name || 'Cadastro ' + (item.record.cadastro || ''))}</strong>
          <span class="small muted">Cadastro ${esc(item.record.cadastro || '-')}  ${esc(item.reason)}</span>
          <span class="tiny muted">${item.last && item.last.at ? fmtStamp(item.last.at) : ''}</span>
        </div>
        <div class="wa-problem-actions">
          ${item.record.patientId ? `<button class="btn btn-ghost btn-sm" data-patient="${esc(item.record.patientId)}" type="button">Abrir ficha</button>` : ''}
          <button class="btn btn-ghost btn-sm" data-wa-action="problem-clear" data-key="${esc(item.key)}" type="button">Voltar a tentar</button>
        </div>
      </article>`).join('') : `<div class="note">Nenhum problema registrado. Números sem WhatsApp aparecem aqui automaticamente.</div>`}
      <p class="small muted">Se a pessoa informar outro número, corrija o telefone no cadastro. A marca “sem WhatsApp” some quando você clicar em “Voltar a tentar”.</p>
    </div>
  </section>`;
}

function waRenderPage() {
  const wa = waEnsureState();
  const tab = wa.ui.tab || 'contas';
  let content = waAccountsView();
  if (tab === 'enviar') content = waSendView();
  if (tab === 'agendamentos') content = waSchedulesView();
  if (tab === 'respostas') content = waAutoReplyView();
  if (tab === 'historico') content = waHistoryView();
  if (tab === 'problemas') content = waProblemsView();
  return `<div class="page">
    ${pageHeader({
      eyebrow: 'Comunicação de cuidado',
      title: 'Avisos e conversas',
      description: 'Contas de WhatsApp com cota de 24 horas, envio manual, agendamentos, histórico e problemas. O texto enviado fica registrado na ficha da pessoa.',
      actions: `<button class="btn btn-secondary" data-wa-action="refresh" type="button">${icon('refresh')}Atualizar contas</button>
        <button class="btn btn-primary" data-nav="aviso-fisico" type="button">${icon('printer')}Aviso físico</button>`
    })}
    ${waTabs()}
    ${content}
  </div>`;
}

/* ---------- Ficha da pessoa ---------- */

function patientWhatsAppBlock(patient) {
  if (!patient) return '';
  const record = waContactFor(patient);
  const attempts = record && Array.isArray(record.attempts) ? record.attempts.slice(0, 6) : [];
  const semWhats = record && record.semWhats;
  return `<div class="subcard wa-patient-card">
    <div class="subcard-head"><div><h3>Contato por WhatsApp</h3><p>Envios, tentativas e número sem WhatsApp</p></div>${semWhats ? tag('Sem WhatsApp', 'red') : record && record.lastContact ? tag('Já contatado', 'green') : tag('Sem contato', 'gray')}</div>
    <div class="subcard-body">
      <div class="row-between"><span class="small muted">Telefone no cadastro</span><strong class="small">${esc(patient.phone || 'não informado')}</strong></div>
      ${attempts.length ? `<div class="wa-patient-attempts">${attempts.map(item => `<div class="wa-patient-attempt">
        <span class="small">${fmtStamp(item.at)}</span>
        <span class="small muted">${esc(item.kind || '')}  ${esc(item.alias || '')}</span>
        ${tag(item.status === 'ok' ? 'Enviado' : 'Falhou', item.status === 'ok' ? 'green' : 'red')}
        ${item.error ? `<span class="tiny muted">${esc(item.error)}</span>` : ''}
      </div>`).join('')}</div>` : `<p class="small muted">Nenhuma tentativa registrada.</p>`}
      <div class="row" style="gap:.4rem;flex-wrap:wrap;margin-top:.5rem">
        ${patient.phone ? `<button class="btn btn-secondary btn-sm" data-action="message-patient" data-patient="${esc(patient.id)}" type="button">${icon('whatsapp')}Enviar pelo Jaci</button>` : ''}
        ${semWhats ? `<button class="btn btn-ghost btn-sm" data-wa-action="problem-clear" data-key="${esc(waContactKey(patient))}" type="button">Voltar a tentar</button>` : ''}
      </div>
    </div>
  </div>`;
}

/* ---------- Formulário de agendamento ---------- */

function waPeriodLabel(days) {
  const n = Math.max(1, Number(days) || 30);
  return n === 1 ? 'hoje' : `nos últimos ${n} dias`;
}

function waScheduleFromForm(form) {
  const value = (name) => {
    const el = form ? form.querySelector(`[name="${name}"]`) : null;
    return el ? String(el.value || '') : '';
  };
  const checked = (name) => {
    const el = form ? form.querySelector(`[name="${name}"]`) : null;
    return Boolean(el && el.checked);
  };
  const source = value('source') || 'consultas-dia';
  return {
    source,
    targetDate: value('targetDate') || TODAY,
    periodDays: value('periodDays') || '30',
    groupId: value('groupId'),
    value: source === 'microarea' ? value('microareaValue') : source === 'area' ? value('areaValue') : '',
    minAge: value('minAge'),
    maxAge: value('maxAge'),
    condition: value('condition'),
    antecipar: checked('antecipar'),
    earlyMinutes: value('earlyMinutes') || '30',
    account: value('account') || 'auto'
  };
}

function waScheduleAudienceText(schedule) {
  const source = schedule.source;
  if (source === 'consultas-dia') return `Consultas de hoje, ${fmtDate(TODAY)}.`;
  if (source === 'antecipado') return `Consultas marcadas para ${fmtDate(schedule.targetDate)}.`;
  if (source === 'faltas') return `Quem faltou a uma consulta ${waPeriodLabel(schedule.periodDays)}.`;
  if (source === 'cancelamentos') return `Quem teve consulta cancelada ${waPeriodLabel(schedule.periodDays)}.`;
  if (source === 'grupo') {
    const group = typeof groupById === 'function' ? groupById(schedule.groupId) : null;
    return group ? `Participantes do grupo ${group.name}.` : 'Escolha o grupo.';
  }
  if (source === 'microarea') return schedule.value ? `Pessoas da micro área ${schedule.value}.` : 'Escolha a micro área.';
  if (source === 'area') return schedule.value ? `Pessoas da área do território ${schedule.value}.` : 'Escolha a área/equipe.';
  if (source === 'idade') return `Pessoas de ${schedule.minAge || '0'} a ${schedule.maxAge || 'sem limite'} anos.`;
  if (source === 'condicao') return `Pessoas marcadas como ${schedule.condition || '...'}.`;
  return 'Todas as pessoas com telefone no território.';
}

function waSyncScheduleForm(form) {
  if (!form) return;
  const schedule = waScheduleFromForm(form);
  const source = schedule.source;
  const show = (selector, visible) => {
    const el = form.querySelector(selector);
    if (el) el.hidden = !visible;
  };
  show('[data-wa-target-field]', source === 'antecipado');
  show('[data-wa-period-field]', source === 'faltas' || source === 'cancelamentos');
  show('[data-wa-group-field]', source === 'grupo');
  show('[data-wa-micro-field]', source === 'microarea');
  show('[data-wa-area-field]', source === 'area');
  show('[data-wa-age-field]', source === 'idade');
  show('[data-wa-condition-field]', source === 'condicao');
  show('[data-wa-early-field]', source === 'consultas-dia' || source === 'antecipado');
  const earlyToggle = form.querySelector('[data-wa-early-toggle]');
  show('[data-wa-early-min]', Boolean(earlyToggle && earlyToggle.checked));

  const hint = form.querySelector('[data-wa-source-hint]');
  if (hint) hint.textContent = waScheduleAudienceText(schedule);
  const count = form.querySelector('[data-wa-count]');
  if (count) {
    let total = 0;
    try { total = waScheduleRecipients(schedule).length; } catch (error) { total = 0; }
    count.textContent = total
      ? `${total} pessoa(s) com telefone vão receber.`
      : 'Nenhuma pessoa com telefone para esta escolha.';
    count.classList.toggle('is-empty', !total);
  }
  const text = form.querySelector('textarea[name="text"]');
  if (text && !text.dataset.touched && WA_DEFAULT_TEXT[source]) text.value = WA_DEFAULT_TEXT[source];
}

function waOpenScheduleModal() {
  const wa = waEnsureState();
  const now = new Date();
  const when = `${toISO(now)}T${String(now.getHours()).padStart(2, '0')}:${String(Math.min(59, now.getMinutes() + 5)).padStart(2, '0')}`;
  const groups = typeof GROUPS !== 'undefined' ? GROUPS : [];
  const comPessoa = new Set((typeof PATIENTS !== 'undefined' ? PATIENTS : []).map(patient => String(patient.territoryArea || patient.team || '').trim()).filter(Boolean));
  const doTerritorio = (typeof territoryAreas === 'function' ? territoryAreas() : []).filter(area => comPessoa.has(area));
  const areas = (doTerritorio.length ? doTerritorio : Array.from(comPessoa)).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const micros = Array.from(new Set((typeof PATIENTS !== 'undefined' ? PATIENTS : []).map(patient => String(patient.microarea || '').trim()).filter(value => value && value !== '00' && value !== '-'))).sort();
  const conditions = waConditionOptions();
  showModal({
    title: 'Novo aviso no WhatsApp',
    subtitle: 'Escolha quem recebe, confira a lista e defina quando enviar.',
    body: `<form class="form-stack" data-wa-form="schedule" id="wa-schedule-form">
      <section class="wa-form-section">
        <h4><span class="wa-step">1</span>Quem recebe</h4>
        <label class="field"><span>Tipo de aviso</span>
          <select class="select input-block" name="source" data-wa-source>
            ${Object.entries(WA_SOURCES).map(([value, meta]) => `<option value="${value}">${esc(meta.label)}</option>`).join('')}
          </select>
        </label>
        <p class="wa-source-hint" data-wa-source-hint></p>
        <p class="wa-audience-count" data-wa-count></p>
        <div class="form-grid">
          <label class="field" data-wa-target-field hidden><span>Data da consulta</span><input class="input" type="date" name="targetDate" value="${esc(TODAY)}"></label>
          <label class="field" data-wa-period-field hidden><span>Período</span>
            <select class="select input-block" name="periodDays">
              <option value="1">Só hoje</option>
              <option value="7">Últimos 7 dias</option>
              <option value="30" selected>Últimos 30 dias</option>
              <option value="90">Últimos 90 dias</option>
            </select>
          </label>
          <label class="field span-2" data-wa-group-field hidden><span>Grupo</span>
            <select class="select input-block" name="groupId">
              ${groups.map(group => `<option value="${esc(group.id)}">${esc(group.name)}</option>`).join('')}
            </select>
          </label>
          <label class="field span-2" data-wa-micro-field hidden><span>Micro área</span>
            <select class="select input-block" name="microareaValue">
              ${micros.map(micro => `<option value="${esc(micro)}">${esc(micro)}</option>`).join('')}
            </select>
          </label>
          <label class="field span-2" data-wa-area-field hidden><span>Área do território</span>
            <select class="select input-block" name="areaValue">
              ${areas.map(area => `<option value="${esc(area)}">${esc(area)}</option>`).join('')}
            </select>
          </label>
          <div class="form-grid span-2" data-wa-age-field hidden>
            <label class="field"><span>Idade mínima (anos)</span><input class="input" type="number" min="0" max="120" name="minAge" placeholder="0"></label>
            <label class="field"><span>Idade máxima (anos)</span><input class="input" type="number" min="0" max="120" name="maxAge" placeholder="Sem limite"></label>
          </div>
          <label class="field span-2" data-wa-condition-field hidden><span>Condição de saúde</span>
            <select class="select input-block" name="condition">
              ${conditions.length ? conditions.map(option => `<option value="${esc(option.label)}">${esc(option.label)} (${option.count})</option>`).join('') : '<option value="">Nenhuma condição marcada na base</option>'}
            </select>
          </label>
          <div class="span-2" data-wa-early-field hidden>
            <label class="check-item">
              <input type="checkbox" name="antecipar" data-wa-early-toggle>
              <span><strong>Pedir para chegar antes</strong><br><span class="small muted">Usa o horário do SISS menos os minutos abaixo, mas nunca antes da unidade abrir (${esc(unitHours())}).</span></span>
            </label>
            <label class="field" data-wa-early-min hidden><span>Minutos antes</span><input class="input" type="number" min="5" max="180" name="earlyMinutes" value="30"></label>
          </div>
        </div>
      </section>
      <section class="wa-form-section">
        <h4><span class="wa-step">2</span>Quando e por qual conta</h4>
        <div class="form-grid">
          <label class="field"><span>Data e hora do envio</span><input class="input" type="datetime-local" name="when" value="${esc(when)}" required></label>
          <label class="field"><span>Conta que envia</span>
            <select class="select input-block" name="account">
              <option value="auto">Automática (mais cota livre)</option>
              ${Object.keys(wa.accounts).map(alias => `<option value="${esc(alias)}">${esc(waContaLabel(alias))}</option>`).join('')}
            </select>
          </label>
        </div>
      </section>
      <section class="wa-form-section">
        <h4><span class="wa-step">3</span>Mensagem</h4>
        <label class="field"><span>Texto que a pessoa recebe</span>
          <textarea class="input input-block" name="text" rows="5" required>${esc(WA_DEFAULT_TEXT['consultas-dia'])}</textarea>
          <span class="field-hint">Variáveis: {primeiro}, {nome}, {data}, {hora}, {chegar}, {local}, {profissional}, {cadastro}, {unidade}</span>
        </label>
      </section>
    </form>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" type="submit" form="wa-schedule-form">${icon('calendar')}Criar aviso</button>`
  });
  waSyncScheduleForm(document.getElementById('wa-schedule-form'));
}

function waOpenGroupMessage(groupId) {
  const group = typeof groupById === 'function' ? groupById(groupId) : null;
  if (!group) { toast('Grupo não encontrado.', 'error'); return; }
  const wa = waEnsureState();
  const members = (group.memberIds || []).map(id => typeof patientById === 'function' ? patientById(id) : null).filter(Boolean);
  const comTelefone = members.filter(patient => patient.phone && !(waContactFor(patient) || {}).semWhats);
  const now = new Date();
  const when = `${toISO(now)}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  showModal({
    title: `Mensagem para ${group.name}`,
    subtitle: `${comTelefone.length} de ${members.length} participantes com telefone para o aviso.`,
    body: `<form class="form-stack" data-wa-form="group-send" id="wa-group-form" data-group="${esc(group.id)}">
      <label class="field"><span>Mensagem</span><textarea class="input input-block" name="text" rows="5" required>${esc(WA_DEFAULT_TEXT.grupo)}</textarea>
        <span class="field-hint">Variáveis: {primeiro}, {nome}, {data}, {hora}, {unidade}</span>
      </label>
      <div class="form-grid">
        <label class="field"><span>Enviar em</span><input class="input" type="datetime-local" name="when" value="${esc(when)}"></label>
        <label class="field"><span>Conta</span><select class="select input-block" name="account">
          <option value="auto">Automática (mais cota livre)</option>
          ${Object.keys(wa.accounts).map(alias => `<option value="${esc(alias)}">${esc(waContaLabel(alias))}</option>`).join('')}
        </select></label>
      </div>
      ${comTelefone.length ? '' : `<div class="note">Nenhum participante com telefone disponível. Confira os cadastros do grupo.</div>`}
    </form>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-secondary" type="submit" form="wa-group-form" name="mode" value="later" ${comTelefone.length ? '' : 'disabled'}>${icon('calendar')}Agendar</button>
      <button class="btn btn-primary" type="submit" form="wa-group-form" name="mode" value="now" ${comTelefone.length ? '' : 'disabled'}>${icon('send')}Enviar agora</button>`
  });
}

/* ---------- Eventos ---------- */

async function waHandleAction(action, dataset) {
  const wa = waEnsureState();
  switch (action) {
    case 'tab':
      wa.ui.tab = dataset.tab || 'contas';
      if (typeof render === 'function') render(true);
      break;
    case 'refresh':
      await waRefreshSessions();
      if (typeof render === 'function') render(true);
      break;
    case 'connect':
      await waReconnect(dataset.alias);
      break;
    case 'disconnect':
      await waDisconnectAccount(dataset.alias);
      break;
    case 'remove':
      await waRemoveAccount(dataset.alias);
      break;
    case 'presentation':
      waOpenPresentationModal(dataset.alias);
      break;
    case 'report-send': {
      const report = waReportCfg();
      if (!report.phone) { toast('Escolha o número que recebe o relatório.', 'error'); break; }
      toast('Enviando o relatório...');
      const ok = await waReportSend('Relatório pedido pela equipe', new Date(Date.now() - WA_JANELA_MS).toISOString(), null, true);
      toast(ok ? 'Relatório enviado.' : (report.lastError || 'Não foi possível enviar o relatório.'), ok ? 'success' : 'error');
      if (typeof render === 'function') render(true);
      break;
    }
    case 'presentation-insert-var': {
      const form = document.getElementById('wa-presentation-form');
      const field = form ? form.querySelector('textarea[name="text"]') : null;
      if (field && dataset.var) {
        const start = field.selectionStart == null ? field.value.length : field.selectionStart;
        const end = field.selectionEnd == null ? start : field.selectionEnd;
        field.value = `${field.value.slice(0, start)}${dataset.var}${field.value.slice(end)}`;
        field.focus();
        field.setSelectionRange(start + dataset.var.length, start + dataset.var.length);
        waUpdatePresentationPreview(form);
      }
      break;
    }
    case 'presentation-clear': {
      if (!confirm('Remover a apresentação desta conta? Os números já apresentados continuam registrados.')) break;
      const cfg = waAccountCfg(dataset.alias);
      cfg.presentation = { text: '', updatedAt: new Date().toISOString() };
      if (typeof savePrefs === 'function') savePrefs();
      closeModal();
      if (typeof render === 'function') render(true);
      toast('Apresentação removida.');
      break;
    }
    case 'pair':
      await waPairCode(dataset.alias);
      break;
    case 'pick': {
      const patient = typeof patientById === 'function' ? patientById(dataset.patient) : null;
      if (!patient) return;
      wa.ui.target = { patientId: patient.id, name: patient.name, cadastro: patient.cadastro, phone: patient.phone };
      wa.ui.search = patient.name;
      if (typeof render === 'function') render(true);
      break;
    }
    case 'clear-target':
      wa.ui.target = null;
      wa.ui.search = '';
      if (typeof render === 'function') render(true);
      break;
    case 'schedule-new':
      waOpenScheduleModal();
      break;
    case 'schedule-run':
      await waRunSchedule(dataset.id);
      break;
    case 'schedule-toggle': {
      const schedule = wa.schedules.find(item => item.id === dataset.id);
      if (schedule) { schedule.enabled = schedule.enabled === false; if (typeof savePrefs === 'function') savePrefs(); if (typeof render === 'function') render(true); }
      break;
    }
    case 'schedule-delete': {
      const index = wa.schedules.findIndex(item => item.id === dataset.id);
      if (index >= 0 && confirm('Excluir este agendamento?')) {
        wa.schedules.splice(index, 1);
        if (!Array.isArray(wa.deletedSchedules)) wa.deletedSchedules = [];
        if (!wa.deletedSchedules.includes(dataset.id)) wa.deletedSchedules.push(dataset.id);
        if (typeof savePrefs === 'function') savePrefs();
        if (typeof render === 'function') render(true);
      }
      break;
    }
    case 'stop-schedules':
      waStopSchedules();
      break;
    case 'history-clear':
      if (confirm('Limpar o histórico de contato deste computador?')) { wa.log = []; if (typeof savePrefs === 'function') savePrefs(); if (typeof render === 'function') render(true); }
      break;
    case 'problem-clear': {
      const record = wa.contacts[dataset.key];
      if (record) {
        record.semWhats = false;
        record.attempts = [];
        if (typeof savePrefs === 'function') savePrefs();
        if (typeof render === 'function') render(true);
        toast('A pessoa pode ser tentada de novo.');
      }
      break;
    }
    case 'auto-check':
      if (!waAutoEnsure().enabled) { toast('Ligue as respostas automáticas antes de conferir.', 'error'); break; }
      await waAutoPoll(true);
      if (typeof render === 'function') render(true);
      toast('Conferência concluída.');
      break;
    default:
      if (typeof waRulesHandleAction === 'function' && action.indexOf('rule-') === 0) {
        await waRulesHandleAction(action, dataset);
      }
      break;
  }
}

document.addEventListener('click', event => {
  const el = event.target.closest('[data-wa-action]');
  if (!el) return;
  event.preventDefault();
  /* O app.js também escuta clique no documento. Sem parar aqui, a ação
     do WhatsApp cairia no aviso genérico de "fluxo completo". */
  event.stopImmediatePropagation();
  waHandleAction(el.dataset.waAction, el.dataset);
});

document.addEventListener('input', event => {
  const search = event.target.closest('[data-wa-search]');
  if (search) {
    const query = search.value;
    waEnsureState().ui.search = query;
    const box = document.getElementById('wa-search-results');
    if (box) box.innerHTML = waResultsHtml(query);
    return;
  }
  const presentationForm = event.target.closest('[data-wa-form="presentation"]');
  if (presentationForm) {
    if (event.target.matches('textarea[name="text"]')) waUpdatePresentationPreview(presentationForm);
    return;
  }
  const source = event.target.closest('[data-wa-source]');
  if (source) {
    const form = source.closest('form');
    if (!form) return;
    /* Um unico lugar decide o que aparece e quantas pessoas recebem. */
    const text = form.querySelector('textarea[name="text"]');
    if (text) delete text.dataset.touched;
    waSyncScheduleForm(form);
    return;
  }
  /* Mudou data, periodo, grupo, area ou condicao: a contagem acompanha. */
  if (event.target.closest('#wa-schedule-form')) {
    if (event.target.matches('textarea[name="text"]')) { event.target.dataset.touched = '1'; return; }
    waSyncScheduleForm(event.target.closest('form'));
    return;
  }
});

document.addEventListener('change', event => {
  const early = event.target.closest('[data-wa-early-toggle]');
  if (early) {
    waSyncScheduleForm(early.closest('form'));
    return;
  }
  const field = event.target.closest('[data-wa-field]');
  if (!field) return;
  const alias = field.dataset.alias;
  const cfg = waAccountCfg(alias);
  if (field.dataset.waField === 'cota') {
    const value = Math.max(1, Math.min(999, Number(field.value) || WA_COTA_PADRAO));
    cfg.cota = value;
  }
  if (field.dataset.waField === 'label') {
    cfg.label = field.value.trim() || alias;
  }
  if (typeof savePrefs === 'function') savePrefs();
});

document.addEventListener('submit', async event => {
  const form = event.target.closest('[data-wa-form]');
  if (!form) return;
  event.preventDefault();
  const kind = form.dataset.waForm;
  const mode = event.submitter ? event.submitter.value : 'later';
  const wa = waEnsureState();
  if (kind === 'add-account') {
    const data = new FormData(form);
    await waAddAccount(String(data.get('label') || '').trim(), String(data.get('alias') || '').trim());
    return;
  }
  if (kind === 'early') {
    const data = new FormData(form);
    const value = Math.max(0, Math.min(180, Math.round(Number(data.get('earlyMinutes')) || 0)));
    wa.earlyMinutes = value;
    if (typeof savePrefs === 'function') savePrefs();
    if (typeof render === 'function') render(true);
    toast(value
      ? `A partir de agora, as consultas são informadas ${value} minuto${value === 1 ? '' : 's'} antes do horário real.`
      : 'Adiantamento desligado: a mensagem usa o horário real da consulta.');
    return;
  }
  if (kind === 'report') {
    const data = new FormData(form);
    const cfg = waReportCfg();
    cfg.phone = waPhone(String(data.get('phone') || '').trim());
    cfg.enabled = Boolean(data.get('enabled'));
    cfg.lastError = '';
    if (typeof savePrefs === 'function') savePrefs();
    if (typeof render === 'function') render(true);
    toast(cfg.phone
      ? `Relatório configurado para ${cfg.phone}. ${cfg.enabled ? 'Ele sai sozinho ao terminar cada aviso.' : 'O envio automático está desligado.'}`
      : 'Nenhum número escolhido: o relatório por WhatsApp fica desligado.');
    return;
  }
  if (kind === 'presentation') {
    const data = new FormData(form);
    const text = String(data.get('text') || '').trim();
    const alias = form.dataset.alias;
    if (!text) { toast('Escreva a mensagem de apresentação.', 'error'); return; }
    const cfg = waAccountCfg(alias);
    cfg.presentation = { text, updatedAt: new Date().toISOString() };
    if (typeof savePrefs === 'function') savePrefs();
    closeModal();
    if (typeof render === 'function') render(true);
    toast('Apresentação salva. Ela sai antes da primeira mensagem para cada número.');
    return;
  }
  if (kind === 'auto-reply') {
    const data = new FormData(form);
    const ar = waAutoEnsure();
    ar.enabled = data.get('enabled') === 'on';
    const keywords = String(data.get('keywords') || '').trim();
    ar.keywords = keywords || WA_AUTO_KEYWORDS;
    const template = String(data.get('template') || '').trim();
    ar.template = template || WA_AUTO_TEXT;
    ar.intervalMin = Math.max(1, Math.min(240, Number(data.get('intervalMin')) || 3));
    ar.cooldownHours = Math.max(1, Math.min(72, Number(data.get('cooldownHours')) || 6));
    /* Saída da pausa: recomeça do ponto atual para não responder o que
       chegou enquanto a função estava desligada. */
    if (!ar.enabled) ar.started = false;
    if (ar.enabled && !ar.started) ar.lastSeq = 0;
    if (typeof savePrefs === 'function') savePrefs();
    if (typeof render === 'function') render(true);
    toast(ar.enabled ? 'Respostas automáticas ligadas.' : 'Respostas automáticas desligadas.');
    return;
  }
  if (kind === 'send') {
    const data = new FormData(form);
    const text = String(data.get('text') || '').trim();
    const account = String(data.get('account') || 'auto');
    let patient = null;
    let phone = '';
    if (wa.ui.target) {
      patient = typeof patientById === 'function' ? patientById(wa.ui.target.patientId) : null;
      phone = patient ? patient.phone : wa.ui.target.phone;
    } else {
      phone = String(data.get('phone') || '');
    }
    if (!phone) { toast('Escolha uma pessoa ou informe um número.', 'error'); return; }
    if (!text) { toast('Escreva a mensagem.', 'error'); return; }
    const button = form.querySelector('button[type="submit"]');
    if (button) { button.disabled = true; button.textContent = 'Enviando...'; }
    try {
      const result = await waSendTo(patient, phone, text, 'manual', account);
      toast(`Mensagem enviada por ${waContaLabel(result.alias)}.`);
      wa.ui.target = null;
      wa.ui.search = '';
      wa.ui.text = '';
      if (typeof savePrefs === 'function') savePrefs();
      if (typeof render === 'function') render(true);
    } catch (error) {
      toast(error.message, 'error');
      if (button) { button.disabled = false; button.innerHTML = `${icon('send')}Enviar agora`; }
    }
    return;
  }
  if (kind === 'group-send') {
    const data = new FormData(form);
    const text = String(data.get('text') || '').trim();
    const groupId = form.dataset.group || '';
    if (!text) { toast('Escreva a mensagem.', 'error'); return; }
    const when = mode === 'now' ? new Date().toISOString() : String(data.get('when') || new Date().toISOString());
    const id = `wa-${Date.now().toString(36)}`;
    wa.schedules.unshift({
      id,
      source: 'grupo',
      label: `Grupo ${(typeof groupById === 'function' && groupById(groupId) ? groupById(groupId).name : '')}`.trim(),
      when,
      targetDate: TODAY,
      groupId,
      value: '',
      minAge: '',
      maxAge: '',
      condition: '',
      antecipar: false,
      earlyMinutes: 30,
      account: String(data.get('account') || 'auto'),
      text,
      status: 'agendado',
      enabled: true,
      sent: 0,
      failures: 0,
      total: 0,
      sentKeys: [],
      failedKeys: [],
      createdAt: new Date().toISOString()
    });
    if (typeof savePrefs === 'function') savePrefs();
    closeModal();
    wa.ui.tab = 'agendamentos';
    if (state.page === 'avisos') { if (typeof render === 'function') render(true); }
    else if (typeof navigate === 'function') navigate('avisos');
    if (Array.isArray(wa.deletedSchedules)) wa.deletedSchedules = wa.deletedSchedules.filter(item => item !== id);
    if (mode === 'now') {
      toast('Enviando ao grupo dentro da cota. O andamento fica em Agendamentos.');
      waRunSchedule(id).catch(error => toast(error.message, 'error'));
    } else {
      toast('Mensagem ao grupo agendada.');
    }
    return;
  }
  if (kind === 'schedule') {
    const data = new FormData(form);
    const parsed = waScheduleFromForm(form);
    const source = parsed.source;
    const when = String(data.get('when') || '');
    const text = String(data.get('text') || '').trim();
    if (!when || !text) { toast('Informe o horário e a mensagem.', 'error'); return; }
    const scheduleId = `wa-${Date.now().toString(36)}`;
    wa.schedules.unshift({
      id: scheduleId,
      source,
      label: WA_SOURCES[source] ? WA_SOURCES[source].label : source,
      when,
      targetDate: parsed.targetDate,
      periodDays: parsed.periodDays,
      groupId: parsed.groupId,
      value: parsed.value,
      minAge: parsed.minAge,
      maxAge: parsed.maxAge,
      condition: parsed.condition,
      antecipar: parsed.antecipar,
      earlyMinutes: parsed.earlyMinutes,
      account: parsed.account,
      text,
      status: 'agendado',
      enabled: true,
      sent: 0,
      failures: 0,
      total: 0,
      sentKeys: [],
      failedKeys: [],
      createdAt: new Date().toISOString()
    });
    if (Array.isArray(wa.deletedSchedules)) wa.deletedSchedules = wa.deletedSchedules.filter(item => item !== scheduleId);
    if (typeof savePrefs === 'function') savePrefs();
    closeModal();
    wa.ui.tab = 'agendamentos';
    if (typeof render === 'function') render(true);
    toast('Agendamento criado.');
  }
});

/* Relógio dos agendamentos: confere a cada minuto e retoma a fila. */
setInterval(() => {
  try { if (typeof state !== 'undefined' && state.wa) waTickSchedules(); } catch (error) { }
}, 60000);

/* Relógio das respostas automáticas: o intervalo escolhido é respeitado
   dentro de waAutoPoll; aqui só acorda o processo uma vez por minuto. */
setInterval(() => {
  waTickAutoReply();
}, 60000);

setTimeout(() => {
  waTickAutoReply();
}, 30000);

setInterval(() => {
  try {
    if (typeof state !== 'undefined' && state.page === 'avisos') waRefreshQuiet();
  } catch (error) { }
}, 25000);
