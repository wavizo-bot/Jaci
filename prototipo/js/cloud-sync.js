'use strict';

/* ============================================================
   Nuvem por parte do Jaci — envio, recebimento e mesclagem
   ============================================================
   Regras herdadas do Acompanha Digital e do Caderno de Cuidado:

   1. Nada é apagado por estar ausente de um lado. O que existe em um
      computador e não existe no outro é somado.
   2. Importar o mesmo arquivo quantas vezes for preciso não duplica:
      os registros são reconhecidos pelo id (ou pelo conteúdo exato).
   3. Quando o mesmo registro mudou nos dois lados, vence a edição mais
      recente (updatedAt); empate é resolvido sempre do mesmo jeito.
   4. Exclusão é decisão explícita: grupos excluídos ficam registrados
      como lápide e não voltam sozinhos.

   O host só transporta o texto. A mesclagem acontece aqui, na página.
   Nenhuma chamada de rede prende a janela: tudo roda em segundo plano e
   a tela acompanha pelo estado de cada parte.
   ============================================================ */

const CLOUD_SCHEMA = 1;
const CLOUD_BASELINE_KEY = 'jaci-cloud-baseline-v1';
const CLOUD_AREAS = ['agenda', 'cadastros', 'grupos', 'avisos', 'guias', 'gestao'];
const CLOUD_PUSH_DELAY = 8000;
let CLOUD_APPLYING = 0;
let CLOUD_PUSH_TIMER = null;
const CLOUD_BUSY = {};

function cloudSleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function cloudClone(value) {
  try { return JSON.parse(JSON.stringify(value)); }
  catch (error) { return value; }
}

function cloudIsObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function cloudSort(value) {
  if (Array.isArray(value)) return value.map(cloudSort);
  if (cloudIsObject(value)) {
    const out = {};
    Object.keys(value).sort().forEach(key => { out[key] = cloudSort(value[key]); });
    return out;
  }
  return value;
}

function cloudCanon(value) {
  return JSON.stringify(cloudSort(value));
}

function cloudTime(value) {
  const time = Date.parse(value || '');
  return Number.isFinite(time) ? time : 0;
}

/* ---------------- Mesclagem ---------------- */

function cloudMergeRecord(local, remote, remoteNewer) {
  const localTime = cloudTime(local && local.updatedAt);
  const remoteTime = cloudTime(remote && remote.updatedAt);
  if (localTime !== remoteTime) return remoteTime > localTime ? remote : local;
  if (cloudCanon(local) === cloudCanon(remote)) return local;
  return remoteNewer ? remote : local;
}

function cloudMergeArrays(local, remote, remoteNewer) {
  const all = local.concat(remote);
  const keyed = all.length > 0 && all.every(item => cloudIsObject(item) && item.id !== undefined && item.id !== null && item.id !== '');
  if (!keyed) {
    /* Sem id: soma pelo conteúdo exato. É o caso do histórico de contato,
       em que o mesmo evento tem a mesma hora e o mesmo texto. */
    const seen = new Set();
    const out = [];
    const ordered = remoteNewer ? remote.concat(local) : local.concat(remote);
    ordered.forEach(item => {
      const key = cloudCanon(item);
      if (seen.has(key)) return;
      seen.add(key);
      out.push(item);
    });
    return out;
  }
  const map = new Map();
  local.forEach(item => map.set(String(item.id), item));
  remote.forEach(item => {
    const key = String(item.id);
    if (!map.has(key)) map.set(key, item);
    else map.set(key, cloudMergeRecord(map.get(key), item, remoteNewer));
  });
  return Array.from(map.values());
}

/* Ficha de cuidado sem nada preenchido (criada ao abrir a ficha, por
   exemplo) não pode vencer uma ficha com dados só porque o documento local
   é mais recente. */
function cloudCareRecordHasData(record) {
  if (!cloudIsObject(record)) return false;
  if (record.paused === true) return true;
  if (['pausedReason', 'note', 'motherName', 'dum', 'dpp', 'birthDate', 'firstAttendanceDate', 'mesversarioAnchor']
    .some(key => String(record[key] || '').trim() !== '')) return true;
  if (record.consults && typeof record.consults === 'object' && Object.keys(record.consults).length) return true;
  if (record.mesversarioDecisions && typeof record.mesversarioDecisions === 'object' && Object.keys(record.mesversarioDecisions).length) return true;
  return false;
}

function cloudMergeCareRecord(local, remote, remoteNewer) {
  if (local === undefined) return remote;
  if (remote === undefined) return local;
  if (!cloudIsObject(local)) return cloudIsObject(remote) ? remote : (remoteNewer ? remote : local);
  if (!cloudIsObject(remote)) return local;
  const localTime = cloudTime(local.updatedAt);
  const remoteTime = cloudTime(remote.updatedAt);
  /* Cada ficha guarda o próprio updatedAt: pausar/despausar em um
     computador não é sobrescrito pelo updatedAt do documento inteiro. */
  if (localTime !== remoteTime) return remoteTime > localTime ? remote : local;
  if (cloudCanon(local) === cloudCanon(remote)) return local;
  const localData = cloudCareRecordHasData(local);
  const remoteData = cloudCareRecordHasData(remote);
  if (localData !== remoteData) return remoteData ? remote : local;
  return remoteNewer ? remote : local;
}

function cloudMergeCareRecords(local, remote, remoteNewer) {
  if (!cloudIsObject(local)) return remote;
  if (!cloudIsObject(remote)) return local;
  const out = {};
  const keys = new Set(Object.keys(local).concat(Object.keys(remote)));
  keys.forEach(id => {
    out[id] = cloudMergeCareRecord(local[id], remote[id], remoteNewer);
  });
  return out;
}

function cloudMergeValue(local, remote, remoteNewer, key) {
  if (local === undefined) return remote;
  if (remote === undefined) return local;
  if (Array.isArray(local) && Array.isArray(remote)) return cloudMergeArrays(local, remote, remoteNewer);
  if (cloudIsObject(local) && cloudIsObject(remote)) {
    if (key === 'careRecords') return cloudMergeCareRecords(local, remote, remoteNewer);
    const out = {};
    const keys = new Set(Object.keys(local).concat(Object.keys(remote)));
    keys.forEach(k => { out[k] = cloudMergeValue(local[k], remote[k], remoteNewer, k); });
    return out;
  }
  return remoteNewer ? remote : local;
}

function cloudApplyDeleted(data, deleted) {
  if (!deleted.length) return data;
  const out = cloudClone(data) || {};
  deleted.forEach(key => {
    const cut = String(key).indexOf('/');
    if (cut < 0) return;
    const collection = String(key).slice(0, cut);
    const id = String(key).slice(cut + 1);
    const target = out[collection];
    if (Array.isArray(target)) out[collection] = target.filter(item => String(item && item.id) !== id);
    else if (cloudIsObject(target)) delete target[id];
  });
  return out;
}

/* Mescla dois documentos da mesma parte. Nunca apaga por ausência. */
function cloudMergeDocuments(local, remote) {
  if (!local) return remote;
  if (!remote) return local;
  const localTime = cloudTime(local.updatedAt);
  const remoteTime = cloudTime(remote.updatedAt);
  const remoteNewer = remoteTime > localTime;
  const data = cloudMergeValue(local.data || {}, remote.data || {}, remoteNewer);
  const deleted = Array.from(new Set((local.deleted || []).concat(remote.deleted || [])));
  return {
    app: 'Jaci',
    area: local.area || remote.area,
    schema: CLOUD_SCHEMA,
    updatedAt: new Date().toISOString(),
    data: cloudApplyDeleted(data, deleted),
    deleted
  };
}

/* Tira do documento o que já tem lápide, para a cópia no Drive não crescer
   com registro apagado esperando a próxima mesclagem. */
function cloudPrune(area, document) {
  if (!document || !document.data) return document;
  const data = cloudClone(document.data) || {};
  if (area === 'grupos') {
    const deleted = new Set((data.deletedGroups || []).map(String));
    if (Array.isArray(data.customGroups)) {
      data.customGroups = data.customGroups.filter(group => !deleted.has(String(group && group.id)));
    }
  }
  if (area === 'avisos') {
    const accounts = new Set((data.deletedAccounts || []).map(String));
    if (data.accounts && typeof data.accounts === 'object') {
      Object.keys(data.accounts).forEach(alias => { if (accounts.has(String(alias))) delete data.accounts[alias]; });
    }
    const schedules = new Set((data.deletedSchedules || []).map(String));
    if (Array.isArray(data.schedules)) {
      data.schedules = data.schedules.filter(item => !schedules.has(String(item && item.id)));
    }
    const rules = new Set((data.deletedRules || []).map(String));
    if (Array.isArray(data.rules)) {
      data.rules = data.rules.filter(item => !rules.has(String(item && item.id)));
    }
    ['ruleSent', 'ruleBaseline', 'ruleLast'].forEach(key => {
      if (!data[key] || typeof data[key] !== 'object') return;
      Object.keys(data[key]).forEach(id => { if (rules.has(String(id))) delete data[key][id]; });
    });
  }
  if (area === 'guias') {
    const deleted = new Set((data.deletedGuides || []).map(String));
    if (Array.isArray(data.examGuides)) {
      data.examGuides = data.examGuides.filter(item => !deleted.has(String(item && item.id)));
    }
  }
  document.data = data;
  return document;
}

/* ---------------- O que cada parte guarda ---------------- */

function cloudBuildCadastros() {
  const notes = [];
  if (typeof PATIENTS !== 'undefined' && Array.isArray(PATIENTS)) {
    PATIENTS.forEach(patient => {
      if (!patient) return;
      (patient.notesList || []).forEach(note => {
        if (!note || !note.id) return;
        notes.push(Object.assign({ patientId: patient.id, cadastro: patient.cadastro }, note));
      });
    });
  }
  (Array.isArray(state.cadastrosNotasPendentes) ? state.cadastrosNotasPendentes : []).forEach(note => {
    if (note && note.id && !notes.some(item => item.id === note.id)) notes.push(note);
  });
  return {
    consultasNotes: cloudClone(state.consultasNotes || {}),
    careRecords: cloudClone(state.careRecords || {}),
    visitOutcomes: cloudClone(state.visitOutcomes || {}),
    savedVisitDays: cloudClone(state.savedVisitDays || []),
    visitSent: cloudClone(state.visitSent || {}),
    notes
  };
}

function cloudBuildAvisos() {
  const wa = typeof waRulesEnsure === 'function' ? waRulesEnsure() : (typeof waEnsureState === 'function' ? waEnsureState() : (state.wa || {}));
  const auto = wa.autoReply || {};
  return {
    accounts: cloudClone(wa.accounts || {}),
    contacts: cloudClone(wa.contacts || {}),
    schedules: cloudClone(wa.schedules || []),
    rules: cloudClone(wa.rules || []),
    ruleSent: cloudClone(wa.ruleSent || {}),
    ruleBaseline: cloudClone(wa.ruleBaseline || {}),
    ruleLast: cloudClone(wa.ruleLast || {}),
    deletedAccounts: cloudClone(wa.deletedAccounts || []),
    deletedSchedules: cloudClone(wa.deletedSchedules || []),
    deletedRules: cloudClone(wa.deletedRules || []),
    seq: Number(wa.seq) || 0,
    log: cloudClone((wa.log || []).slice(0, 500)),
    autoReply: {
      enabled: Boolean(auto.enabled),
      keywords: String(auto.keywords || ''),
      template: String(auto.template || ''),
      intervalMin: Number(auto.intervalMin) || 3,
      cooldownHours: Number(auto.cooldownHours) || 6,
      history: cloudClone((auto.history || []).slice(0, 100))
    },
    earlyMinutes: Math.max(0, Math.min(180, Number(wa.earlyMinutes) || 0)),
    report: {
      phone: String((wa.report && wa.report.phone) || ''),
      enabled: !wa.report || wa.report.enabled !== false,
      lastAt: String((wa.report && wa.report.lastAt) || ''),
      lastError: String((wa.report && wa.report.lastError) || '')
    },
    cadastroSnapshot: wa.cadastroSnapshot ? cloudClone(wa.cadastroSnapshot) : null,
    cadastroPending: cloudClone(Array.isArray(wa.cadastroPending) ? wa.cadastroPending : [])
  };
}

function cloudBuildData(area) {
  if (area === 'agenda') {
    const source = typeof AP !== 'undefined' && AP ? AP : {};
    return cloudClone(source) || {};
  }
  if (area === 'cadastros') return cloudBuildCadastros();
  if (area === 'grupos') {
    return {
      customGroups: cloudClone(state.customGroups || []),
      careGroups: cloudClone(state.careGroups || {}),
      careRecords: cloudClone(state.careRecords || {}),
      deletedGroups: Array.from(new Set(state.deletedGroups || []))
    };
  }
  if (area === 'avisos') return cloudBuildAvisos();
  if (area === 'guias') {
    if (typeof guiasEnsureState === 'function') guiasEnsureState();
    return {
      examGuides: cloudClone(Array.isArray(state.examGuides) ? state.examGuides : []),
      deletedGuides: Array.from(new Set((Array.isArray(state.deletedGuides) ? state.deletedGuides : []).map(String))),
      guiasSync: cloudClone(state.guiasSync || {})
    };
  }
  if (area === 'gestao') return { dim: cloudClone(state.dim || {}) };
  return {};
}

function cloudLocalDocument(area) {
  return {
    app: 'Jaci',
    area,
    schema: CLOUD_SCHEMA,
    updatedAt: new Date().toISOString(),
    data: cloudBuildData(area),
    deleted: []
  };
}

function cloudApplyCadastros(data) {
  ['consultasNotes', 'careRecords', 'visitOutcomes', 'visitSent'].forEach(key => {
    if (data[key] && typeof data[key] === 'object') state[key] = data[key];
  });
  if (data.careRecords && typeof data.careRecords === 'object' && typeof applyCarePrefs === 'function') {
    applyCarePrefs();
  }
  if (Array.isArray(data.savedVisitDays)) state.savedVisitDays = data.savedVisitDays;
  const pending = [];
  const notes = Array.isArray(data.notes) ? data.notes : [];
  notes.forEach(note => {
    if (!note || !note.id) return;
    let patient = null;
    if (note.patientId && typeof patientById === 'function') patient = patientById(note.patientId);
    if (!patient && note.cadastro && typeof PATIENTS !== 'undefined') {
      patient = PATIENTS.find(item => item && String(item.cadastro) === String(note.cadastro)) || null;
    }
    if (!patient) {
      pending.push(note);
      return;
    }
    patient.notesList = patient.notesList || [];
    if (!patient.notesList.some(item => item && item.id === note.id)) {
      patient.notesList.unshift(note);
    }
  });
  state.cadastrosNotasPendentes = pending;
}

function cloudApplyAvisos(data) {
  const wa = typeof waEnsureState === 'function' ? waEnsureState() : (state.wa = state.wa || {});
  if (data.accounts && typeof data.accounts === 'object') wa.accounts = data.accounts;
  if (data.contacts && typeof data.contacts === 'object') wa.contacts = data.contacts;
  if (Array.isArray(data.schedules)) wa.schedules = data.schedules;
  if (Array.isArray(data.rules)) wa.rules = data.rules;
  ['ruleSent', 'ruleBaseline', 'ruleLast'].forEach(key => {
    if (data[key] && typeof data[key] === 'object') wa[key] = data[key];
  });
  /* Exclusão é decisão explícita: o que foi apagado em um computador fica
     registrado e não volta pela cópia do outro. */
  ['deletedAccounts', 'deletedSchedules', 'deletedRules'].forEach(key => {
    const incoming = Array.isArray(data[key]) ? data[key].map(String) : [];
    const current = Array.isArray(wa[key]) ? wa[key].map(String) : [];
    wa[key] = Array.from(new Set(current.concat(incoming)));
  });
  const deletedAccounts = new Set(wa.deletedAccounts);
  Object.keys(wa.accounts || {}).forEach(alias => {
    if (deletedAccounts.has(String(alias))) delete wa.accounts[alias];
  });
  const deletedSchedules = new Set(wa.deletedSchedules);
  wa.schedules = (wa.schedules || []).filter(item => !item || !deletedSchedules.has(String(item.id)));
  const deletedRules = new Set(wa.deletedRules);
  wa.rules = (wa.rules || []).filter(item => !item || !deletedRules.has(String(item.id)));
  deletedRules.forEach(id => {
    delete wa.ruleSent[id];
    delete wa.ruleBaseline[id];
    delete wa.ruleLast[id];
  });
  if (data.autoReply && typeof data.autoReply === 'object') {
    const auto = wa.autoReply || (wa.autoReply = {});
    ['enabled', 'keywords', 'template', 'intervalMin', 'cooldownHours'].forEach(key => {
      if (data.autoReply[key] !== undefined) auto[key] = data.autoReply[key];
    });
    if (Array.isArray(data.autoReply.history)) auto.history = data.autoReply.history.slice(0, 200);
  }
  if (data.earlyMinutes !== undefined) {
    wa.earlyMinutes = Math.max(0, Math.min(180, Number(data.earlyMinutes) || 0));
  }
  if (data.report && typeof data.report === 'object') {
    const report = wa.report || (wa.report = {});
    if (typeof data.report.phone === 'string') report.phone = data.report.phone;
    if (typeof data.report.enabled === 'boolean') report.enabled = data.report.enabled;
    if (typeof data.report.lastAt === 'string') report.lastAt = data.report.lastAt;
    if (typeof data.report.lastError === 'string') report.lastError = data.report.lastError;
  }
  if (data.cadastroSnapshot && typeof data.cadastroSnapshot === 'object') {
    wa.cadastroSnapshot = cloudClone(data.cadastroSnapshot);
  }
  if (Array.isArray(data.cadastroPending)) {
    wa.cadastroPending = cloudClone(data.cadastroPending);
  }
  wa.seq = Math.max(Number(wa.seq) || 0, Number(data.seq) || 0);
  const mergedLog = Array.isArray(data.log) ? data.log : (Array.isArray(wa.log) ? wa.log : []);
  wa.log = mergedLog
    .slice()
    .sort((a, b) => cloudTime(b && b.at) - cloudTime(a && a.at))
    .slice(0, 800);
  /* Normaliza as regras hidratadas (escopo, dias, campos novos) e mantém
     snapshot/fila de cadastro no formato v2. */
  if (typeof waRulesEnsure === 'function') waRulesEnsure();
}

function cloudApply(area, document) {
  const data = (document && document.data) || {};
  CLOUD_APPLYING += 1;
  try {
    if (area === 'agenda') {
      if (typeof AP !== 'undefined' && AP) {
        Object.keys(AP).forEach(key => { delete AP[key]; });
        Object.assign(AP, data);
        if (typeof apSave === 'function') apSave();
      }
    } else if (area === 'cadastros') {
      cloudApplyCadastros(data);
    } else if (area === 'grupos') {
      state.customGroups = Array.isArray(data.customGroups) ? data.customGroups : [];
      state.careGroups = data.careGroups && typeof data.careGroups === 'object' ? data.careGroups : {};
      /* As fichas de cuidado (inclusive "Sem novos agendamentos até segunda
         ordem") também viajam com Grupos, para quem conecta só esta parte
         não perder as marcações na reinstalação ou em outro computador. */
      if (data.careRecords && typeof data.careRecords === 'object') {
        state.careRecords = data.careRecords;
      }
      state.deletedGroups = Array.isArray(data.deletedGroups) ? data.deletedGroups : [];
      if (typeof applyGroupPrefs === 'function') applyGroupPrefs();
      if (typeof applyCarePrefs === 'function') applyCarePrefs();
    } else if (area === 'avisos') {
      cloudApplyAvisos(data);
    } else if (area === 'guias') {
      if (typeof guiasEnsureState === 'function') guiasEnsureState();
      const deleted = new Set((Array.isArray(data.deletedGuides) ? data.deletedGuides : []).map(String));
      if (Array.isArray(data.examGuides)) {
        const normalize = typeof guiasNormalizeItem === 'function' ? guiasNormalizeItem : (item => item);
        state.examGuides = data.examGuides
          .filter(item => item && !deleted.has(String(item.id)))
          .map(normalize);
      } else if (deleted.size && Array.isArray(state.examGuides)) {
        state.examGuides = state.examGuides.filter(item => !deleted.has(String(item && item.id)));
      }
      if (deleted.size) state.deletedGuides = Array.from(deleted);
      if (data.guiasSync && typeof data.guiasSync === 'object') {
        state.guiasSync = Object.assign({}, state.guiasSync || {}, data.guiasSync);
      }
    } else if (area === 'gestao') {
      state.dim = data.dim && typeof data.dim === 'object' ? data.dim : { projects: [], activeId: '', step: 0, report: '' };
    }
    if (typeof savePrefs === 'function') savePrefs();
  } finally {
    CLOUD_APPLYING -= 1;
  }
  cloudRefreshUi(area);
}

/* ---------------- Linha de base local ---------------- */

function cloudBaselines() {
  try { return JSON.parse(localStorage.getItem(CLOUD_BASELINE_KEY) || '{}') || {}; }
  catch (error) { return {}; }
}

function cloudBaselineGet(area) {
  return cloudBaselines()[area] || null;
}

function cloudSetBaseline(area, value) {
  try {
    const all = cloudBaselines();
    all[area] = value;
    localStorage.setItem(CLOUD_BASELINE_KEY, JSON.stringify(all));
  } catch (error) { /* armazenamento indisponível */ }
}

/* ---------------- Estado na tela ---------------- */

function cloudStatusMap() {
  if (!state.cloudStatus || typeof state.cloudStatus !== 'object') state.cloudStatus = {};
  return state.cloudStatus;
}

function cloudSetStatus(area, kind, text) {
  const map = cloudStatusMap();
  map[area] = { state: kind, text: text || '', at: new Date().toISOString() };
}

function cloudRefreshUi(area) {
  if (typeof render !== 'function') return;
  if (state.page === 'config' && state.settingsTab === 'integracoes') render(true);
  else if (area === 'avisos' && state.page === 'avisos') render(true);
  else if (area === 'grupos' && state.page === 'grupos') render(true);
  else if (area === 'gestao' && state.page === 'gestao') render(true);
  else if (area === 'cadastros' && (state.page === 'cadastros' || state.page === 'grupos')) render(true);
  else if (area === 'agenda' && state.page === 'minha-agenda') render(true);
  else if (area === 'guias' && state.page === 'guias') render(true);
}

/* ---------------- Transporte em segundo plano ---------------- */

async function cloudWait(host, area, kind, payload) {
  const parse = raw => {
    try { return JSON.parse(String(raw || '{}')); }
    catch (error) { return { state: 'error', error: 'O Google respondeu em um formato inesperado.' }; }
  };
  let result = kind === 'pull'
    ? parse(await host.BeginPull(area))
    : parse(await host.BeginPush(area, payload));
  for (let attempt = 0; result.state === 'working' && attempt < 600; attempt += 1) {
    await cloudSleep(250);
    result = kind === 'pull'
      ? parse(await host.PullState(area))
      : parse(await host.PushState(area));
  }
  if (result.state === 'working') return { state: 'error', error: 'O Google demorou para responder. Tente de novo.' };
  return result;
}

function cloudSession(area) {
  const cache = typeof gsCache === 'function' ? gsCache() : null;
  if (!cache || !cache.items) return null;
  return cache.items[area] || null;
}

function cloudAvailable(host) {
  return Boolean(host && typeof host.BeginPull === 'function' && typeof host.BeginPush === 'function');
}

/* Sincroniza uma parte: baixa, mescla, aplica e devolve o que mudou. */
async function cloudSyncArea(area, options = {}) {
  if (CLOUD_AREAS.indexOf(area) < 0) return { ok: false };
  const host = typeof gsHost === 'function' ? gsHost() : null;
  if (!cloudAvailable(host)) {
    if (!options.quiet) toast('A nuvem fica disponível no Jaci instalado.', 'error');
    return { ok: false };
  }
  const session = cloudSession(area);
  if (!session || !session.connected) {
    if (!options.quiet) toast('Conecte a conta do Google desta parte primeiro.', 'error');
    return { ok: false };
  }
  if (session.needsLogin) {
    if (!options.quiet) toast('A conta desta parte precisa entrar de novo.', 'error');
    return { ok: false };
  }
  if (CLOUD_BUSY[area]) {
    if (options.manual) toast('Esta parte já está sincronizando.');
    return { ok: false };
  }
  CLOUD_BUSY[area] = true;
  cloudSetStatus(area, 'saving', 'Conferindo o Google Drive...');
  try {
    const pull = await cloudWait(host, area, 'pull');
    if (pull.state !== 'ok') throw new Error(pull.error || 'Não foi possível ler o Google Drive agora.');

    let remote = null;
    if (pull.content) {
      try { remote = JSON.parse(pull.content); }
      catch (error) { throw new Error('O arquivo desta parte no Google Drive não pôde ser lido.'); }
      if (!remote || remote.app !== 'Jaci' || remote.area !== area) {
        throw new Error('O arquivo desta parte no Google Drive não é do Jaci.');
      }
    }

    const local = cloudLocalDocument(area);
    const merged = cloudPrune(area, cloudMergeDocuments(local, remote));
    const localHash = cloudCanon(local.data);
    const remoteHash = remote ? cloudCanon(remote.data) : '';
    const mergedHash = cloudCanon(merged.data);

    if (mergedHash !== localHash) cloudApply(area, merged);

    let pushed = false;
    if (!remote || mergedHash !== remoteHash) {
      const push = await cloudWait(host, area, 'push', JSON.stringify(merged));
      if (push.state !== 'ok') throw new Error(push.error || 'Não foi possível salvar no Google Drive agora.');
      pushed = true;
    }

    const at = new Date().toISOString();
    cloudSetBaseline(area, { hash: mergedHash, at, name: pull.name || `jaci-${area}.json` });
    if (typeof host.MarkSync === 'function') {
      try { await host.MarkSync(area, at); } catch (error) { /* a data local já basta */ }
    }
    const cache = typeof gsCache === 'function' ? gsCache() : null;
    if (cache && cache.items && cache.items[area]) cache.items[area].lastSync = at;
    cloudSetStatus(area, 'ok', pushed ? 'Salvo no Google Drive agora.' : 'Tudo em dia com o Google Drive.');
    if (!options.quiet) {
      toast(pushed
        ? 'Sincronizado. O que faltava foi enviado ao Google Drive.'
        : 'Sincronizado. Nada novo para enviar.');
    }
    cloudRefreshUi(area);
    return { ok: true, pushed };
  } catch (error) {
    cloudSetStatus(area, 'error', 'Não foi possível falar com o Google agora.');
    if (!options.quiet) toast(error && error.message ? error.message : 'Não foi possível sincronizar agora.', 'error');
    cloudRefreshUi(area);
    return { ok: false, error: error && error.message ? error.message : '' };
  } finally {
    CLOUD_BUSY[area] = false;
  }
}

/* Envia só o que mudou desde a última sincronização. A conferência da
   nuvem acontece antes do envio para uma edição feita em outro computador
   nunca ser sobrescrita por um retrato antigo deste. */
async function cloudPushArea(area) {
  const host = typeof gsHost === 'function' ? gsHost() : null;
  if (!cloudAvailable(host)) return;
  const session = cloudSession(area);
  if (!session || !session.connected || session.needsLogin) return;
  if (CLOUD_BUSY[area]) return;
  const document = cloudLocalDocument(area);
  const hash = cloudCanon(document.data);
  const baseline = cloudBaselineGet(area);
  if (baseline && baseline.hash === hash) return;
  await cloudSyncArea(area, { quiet: true });
}

/* Chamado por savePrefs: agenda um envio silencioso depois da edição. */
function cloudOnLocalChange() {
  if (CLOUD_APPLYING > 0) return;
  if (CLOUD_PUSH_TIMER) clearTimeout(CLOUD_PUSH_TIMER);
  CLOUD_PUSH_TIMER = setTimeout(() => {
    CLOUD_PUSH_TIMER = null;
    CLOUD_AREAS.forEach((area, index) => {
      setTimeout(() => { cloudPushArea(area).catch(() => null); }, index * 700);
    });
  }, CLOUD_PUSH_DELAY);
}

/* Ao abrir o Jaci, confere cada parte conectada sem prender a tela. */
async function cloudAutoStart() {
  const cache = typeof gsCache === 'function' ? gsCache() : null;
  if (!cache || !cache.loaded || !cache.available) return;
  for (const area of CLOUD_AREAS) {
    const session = cache.items[area];
    if (!session || !session.connected || session.needsLogin) continue;
    await cloudSyncArea(area, { quiet: true }).catch(() => null);
    await cloudSleep(1200);
  }
}
