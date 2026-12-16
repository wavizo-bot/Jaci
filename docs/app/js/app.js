'use strict';

/* ============================================================
   JACI — estado, rotas, busca global e interações
   ============================================================ */

const PREFS_KEY = 'jaci-prototype-prefs-v1';
const SMALL_BASE_PATIENTS = PATIENTS.slice();
const SMALL_BASE_EVENTS = typeof EVENTS !== 'undefined' ? EVENTS.slice() : [];

function applyLargeBase(enabled) {
  const meta = typeof LARGE_BASE_META !== 'undefined' && LARGE_BASE_META ? LARGE_BASE_META : null;
  const packagedEmpty = Boolean(meta && meta.packaged && !(meta.total > 0));
  const available = Boolean(meta && meta.total > 0 && typeof expandLargePatients === 'function');
  const large = Boolean(enabled) && (available || packagedEmpty);
  state.largeBase = large;
  PATIENTS.length = 0;
  if (large && available && typeof expandLargePatients === 'function') {
    const expanded = expandLargePatients();
    for (let index = 0; index < expanded.length; index += 1) PATIENTS.push(expanded[index]);
  } else if (!large) {
    for (let index = 0; index < SMALL_BASE_PATIENTS.length; index += 1) PATIENTS.push(SMALL_BASE_PATIENTS[index]);
  }
  /* A base grande pode ser remontada depois da planilha do território já
     estar carregada (troca de modo ou nova importação). Sem reaplicar, os
     cadastros voltavam a exibir o nome de equipe do SISS e os filtros por
     área ficavam vazios. */
  if (large && state.dataMode === 'siss' && typeof TERRITORY !== 'undefined' && TERRITORY.length
      && typeof applyTerritoryToPatients === 'function') {
    applyTerritoryToPatients();
  } else if (typeof registryCachesInvalidate === 'function') {
    registryCachesInvalidate();
  }
  patientIndexLength = -1;
  patientIndexMap = new Map();
  state.registryLimit = 60;
  state.registryQuery = '';
  state.registryFilter = 'todos';
  state.registryFilters = [];
  state.registryMicro = '';
  state.registryArea = '';
  if (!patientById(state.patientId)) state.patientId = large ? '' : (PATIENTS[0] ? PATIENTS[0].id : '');
  /* As listas de cuidado seguem a base ativa: nomes reais com a base real,
     retrato de demonstração só quando o arquivo real não existe. */
  if (typeof syncGroupsToRealBase === 'function') {
    if (large) {
      syncGroupsToRealBase();
      /* A lista escolhida pela equipe é a fonte da verdade. Sem reaplicar as
         preferências, toda atualização da base voltava a encher as listas
         com todas as gestantes/bebês da unidade. */
      if (typeof applyCarePrefs === 'function') applyCarePrefs();
      if (typeof applyGroupTerritoryScope === 'function') applyGroupTerritoryScope();
    } else if (typeof restoreDemoGroups === 'function') restoreDemoGroups();
  }
  if (typeof syncCampaignsToRealBase === 'function') {
    if (large) syncCampaignsToRealBase();
    else if (typeof restoreDemoCampaigns === 'function') restoreDemoCampaigns();
  }
  if (typeof syncReportsToRealBase === 'function') {
    if (large) syncReportsToRealBase();
    else if (typeof restoreDemoReports === 'function') restoreDemoReports();
  }
  if (typeof syncCommsToRealBase === 'function') {
    if (large) syncCommsToRealBase();
    else if (typeof restoreDemoComms === 'function') restoreDemoComms();
  }
}
/* O modo "em branco" e o modo fictício não mostram nada vindo do SissOnline.
   A conferência vale para a abertura, para as buscas automáticas e para o que
   já está guardado na memória. */
function jaciModoSissAtivo() {
  return state.dataMode !== 'empty' && state.dataMode !== 'demo';
}

/* Tira da memória o que veio do SISS sem apagar o que está guardado. Ao voltar
   para o modo SISS, jaciCarregarDadosSissGuardados() relê os bancos locais. */
function jaciLimparDadosSissDaMemoria() {
  state.agendaSissPreview = false;
  state.sissDiagCatalog = null;
  if (typeof SISS_AGENDA_STORED !== 'undefined') SISS_AGENDA_STORED = [];
  if (typeof SISS_EVENTS_MERGED !== 'undefined') SISS_EVENTS_MERGED = null;
  if (typeof SISS_ATENDIMENTOS_STORED !== 'undefined') SISS_ATENDIMENTOS_STORED = [];
  if (typeof consultaEntriesCache !== 'undefined') consultaEntriesCache = { key: '', list: [] };
  if (typeof agendaNameIndex !== 'undefined') agendaNameIndex.size = -1;
}

/* Relê agenda, atendimentos e diagnóstico já gravados quando a pessoa volta
   ao modo SISS, sem precisar fechar e abrir o programa. */
async function jaciCarregarDadosSissGuardados() {
  if (!jaciModoSissAtivo()) return;
  let mudou = false;
  if (typeof sissStoreLoad === 'function') {
    try {
      const stored = await sissStoreLoad();
      if (jaciModoSissAtivo() && stored.length) {
        state.agendaSissPreview = true;
        mudou = true;
      }
    } catch (error) { /* segue sem a agenda guardada */
      diagErro('agenda', 'A agenda guardada do SISS não pôde ser lida', { erro: jaciDiagMensagemErro(error) });
    }
  }
  if (!jaciModoSissAtivo()) return;
  if (typeof sissAtendimentosLoad === 'function') {
    try {
      const atendimentos = await sissAtendimentosLoad();
      if (jaciModoSissAtivo() && atendimentos.length) mudou = true;
    } catch (error) { /* segue sem os atendimentos guardados */
      diagErro('siss', 'Os atendimentos guardados não puderam ser lidos', { erro: jaciDiagMensagemErro(error) });
    }
  }
  if (!jaciModoSissAtivo()) return;
  if (typeof sissDiagCatalogCarregar === 'function') {
    try {
      const catalogo = await sissDiagCatalogCarregar();
      if (jaciModoSissAtivo() && catalogo && catalogo.rows && catalogo.rows.length) {
        state.sissDiagCatalog = catalogo;
        if (typeof sissAplicarCatalogoDiagnosticos === 'function') sissAplicarCatalogoDiagnosticos(catalogo);
        mudou = true;
      }
    } catch (error) { /* segue sem o catálogo guardado */
      diagErro('siss', 'O catálogo de diagnósticos guardado não pôde ser lido', { erro: jaciDiagMensagemErro(error) });
    }
  }
  if (!jaciModoSissAtivo()) return;
  if (typeof consultaEntriesCache !== 'undefined') consultaEntriesCache.key = '';
  if (mudou && typeof syncReportsToRealBase === 'function') syncReportsToRealBase();
  if (mudou && typeof render === 'function') render(true);
}

/* Dispara a carga automática do SISS quando a pessoa escolhe "Usar as
   informações do SISS": cadastros, agenda, atendimentos e dimensionamento
   entram em segundo plano, em fila, sem travar a tela. */
function jaciGarantirDownloadsSiss(options = {}) {
  const avisar = options && options.avisar;
  if (typeof sissNativeAvailable !== 'function' || !sissNativeAvailable()) return false;
  if ((typeof sissBaixando !== 'undefined' && sissBaixando) ||
      (typeof sissLeituraEmAndamento === 'function' && sissLeituraEmAndamento())) {
    if (avisar && typeof toast === 'function') {
      toast('Os arquivos e relatórios do SISS continuam sendo baixados; eles entram sozinhos quando chegarem.');
    }
    return true;
  }
  const acesso = typeof sissAccessLoad === 'function' ? sissAccessLoad() : null;
  if (typeof sissAccessComplete === 'function' && !sissAccessComplete(acesso)) return false;
  if (typeof sissPlanoInicial !== 'function') return false;
  const semBase = !(typeof LARGE_BASE_META !== 'undefined' && LARGE_BASE_META && Number(LARGE_BASE_META.total) > 0);
  const planoFeito = Number(state.settings && state.settings.sissPlanoVersao) >= 1;
  if (!semBase && planoFeito) return false;
  if (avisar && typeof toast === 'function') {
    toast('Baixando os arquivos e relatórios do SISS em segundo plano…');
  }
  diagInfo('siss', 'Downloads do SISS iniciados ao ativar os dados do SISS', { temBase: !semBase });
  const disparo = semBase ? sissPlanoInicial({ force: true }) : sissPlanoInicial();
  disparo.then(resultado => {
    if (resultado && resultado.ok && typeof render === 'function') render(true);
  }).catch(() => { /* os avisos ficam na barra de trabalhos */ });
  return true;
}

function jaciSetDataMode(mode, options = {}) {
  const clean = mode === 'empty' || mode === 'demo' ? mode : 'siss';
  state.dataMode = clean;
  if (clean === 'empty' || clean === 'demo') {
    if (typeof sissAbortarDownload === 'function') sissAbortarDownload();
  }
  if (clean === 'siss') {
    /* Ao voltar do modo em branco, as listas e os relatórios voltam ao
       formato do produto antes de receberem os números da base real. */
    if (typeof REPORTS !== 'undefined' && !REPORTS.length && typeof restoreDemoReports === 'function') restoreDemoReports();
    if (typeof GROUPS !== 'undefined' && !GROUPS.length && typeof restoreDemoGroups === 'function') restoreDemoGroups();
    if (typeof CAMPAIGNS !== 'undefined' && !CAMPAIGNS.length && typeof restoreDemoCampaigns === 'function') restoreDemoCampaigns();
    applyLargeBase(true);
    /* Sem base baixada, o modo SISS não empresta os cadastros fictícios. */
    if (typeof LARGE_BASE_META !== 'undefined' && LARGE_BASE_META && !(Number(LARGE_BASE_META.total) > 0)) {
      PATIENTS.length = 0;
      patientIndexLength = -1;
      state.patientId = '';
    }
    /* A agenda de demonstração não pode aparecer no modo SISS: aqui valem a
       agenda baixada e a agenda própria da equipe. */
    EVENTS.length = 0;
    if (typeof SISS_AGENDA_STORED !== 'undefined') SISS_AGENDA_STORED = [];
    if (typeof SISS_EVENTS_MERGED !== 'undefined') SISS_EVENTS_MERGED = null;
  } else {
    applyLargeBase(false);
    jaciLimparDadosSissDaMemoria();
    if (clean === 'demo') {
      if (typeof restoreDemoGroups === 'function') restoreDemoGroups();
      if (typeof restoreDemoCampaigns === 'function') restoreDemoCampaigns();
      EVENTS.length = 0;
      SMALL_BASE_EVENTS.forEach(event => EVENTS.push(event));
    }
    if (clean === 'empty') {
      PATIENTS.length = 0;
      patientIndexLength = -1;
      state.patientId = '';
      state.agendaProfessionals = [];
      state.agendaSissPreview = false;
      if (typeof EVENTS !== 'undefined') EVENTS.length = 0;
      if (typeof GROUPS !== 'undefined') GROUPS.length = 0;
      if (typeof CAMPAIGNS !== 'undefined') CAMPAIGNS.length = 0;
      if (typeof RULES !== 'undefined') RULES.length = 0;
      if (typeof THREADS !== 'undefined') THREADS.length = 0;
      if (typeof REPORTS !== 'undefined') REPORTS.length = 0;
    }
  }
  savePrefs();
  if (!options.silent) {
    const labels = {
      empty: 'Jaci em branco: sem agenda, sem cadastros e sem dados fictícios',
      demo: 'Dados fictícios de demonstração ativos',
      siss: 'Dados do SISS ativos neste computador'
    };
    render(true);
    if (clean === 'siss') jaciCarregarDadosSissGuardados();
    toast(`${labels[clean]}.`);
  }
}

/* Reinício completo deste computador: preferências, acessos salvos do SISS,
   base baixada, agenda, atendimentos e caches. Nada é apagado do SissOnline. */
async function jaciResetLocalData() {
  const botao = document.querySelector('[data-action="reset-confirm"]');
  if (botao) { botao.disabled = true; botao.textContent = 'Apagando…'; }
  try { localStorage.clear(); } catch (error) { /* segue */ }
  try { sessionStorage.clear(); } catch (error) { /* segue */ }
  const bancos = new Set(['jaci-base-local', 'jaci-siss-agenda']);
  try {
    if (indexedDB.databases) {
      const lista = await indexedDB.databases();
      lista.forEach(item => { if (item && item.name) bancos.add(item.name); });
    }
  } catch (error) { /* usa só os nomes conhecidos */ }
  await Promise.all([...bancos].map(nome => new Promise(resolve => {
    let concluido = false;
    const terminar = () => { if (!concluido) { concluido = true; resolve(); } };
    try {
      const pedido = indexedDB.deleteDatabase(nome);
      pedido.onsuccess = terminar;
      pedido.onerror = terminar;
      pedido.onblocked = terminar;
      setTimeout(terminar, 3000);
    } catch (error) { terminar(); }
  })));
  try {
    if (window.caches) {
      const chaves = await caches.keys();
      await Promise.all(chaves.map(chave => caches.delete(chave)));
    }
  } catch (error) { /* sem cache de aplicativo */ }
  /* No aplicativo instalado a base grande NÃO fica no navegador: o host
     grava siss-base.json em %LOCALAPPDATA%\wavizo\Jaci\base. Sem apagar
     esse arquivo, a base voltava na primeira tela depois de reiniciar
     (e também sobrevive a desinstalar e instalar de novo). */
  try {
    const host = window.chrome && window.chrome.webview && window.chrome.webview.hostObjects
      ? window.chrome.webview.hostObjects.jaciHost
      : null;
    if (host && typeof host.ClearSissBase === 'function') await host.ClearSissBase();
  } catch (error) { /* na prévia do navegador não existe arquivo do host */ }
  /* O registro técnico é apagado junto com o resto; fica só a linha
     dizendo que a limpeza foi feita, para não parecer defeito. */
  diagInfo('app', 'Dados locais apagados a pedido (preferências, base e registros)', {
    bancos: [...bancos].join(', ')
  });
  if (typeof jaciDiagFlush === 'function') jaciDiagFlush();
  location.reload();
}
function requestLargeBase(enabled) {
  const target = Boolean(enabled);
  if (target === state.largeBase) return;
  applyLargeBase(target);
  savePrefs();
  if (state.page !== 'cadastros') navigate('cadastros');
  else render();
  toast(target
    ? `Base grande ativa: ${PATIENTS.length.toLocaleString('pt-BR')} cadastros reais do SISS local.`
    : `Base de demonstração ativa: ${PATIENTS.length} cadastros.`);
}
async function applyHostVersion() {
  const node = document.getElementById('app-version');
  if (!node) return;
  try {
    const host = window.chrome && window.chrome.webview && window.chrome.webview.hostObjects
      ? window.chrome.webview.hostObjects.jaciHost
      : null;
    if (!host) return;
    const version = await host.GetAppVersion();
    if (!version) return;
    /* O manifesto usa quatro casas (0.1.10.0); na tela a versão aparece
       com três, como o restante da comunicação do Jaci. */
    const curta = String(version).split('.').slice(0, 3).join('.');
    node.textContent = `Versão ${curta} • beta`;
    document.documentElement.dataset.appVersion = version;
    document.documentElement.dataset.appVersionShort = curta;
  } catch (error) {
    /* fora do MSIX, o rodapé mantém a versão do build */
  }
}

/* No app instalado, o link do WhatsApp abre o aplicativo direto pelo
   protocolo whatsapp:, sem uma aba do navegador no meio. Fora do app segue
   o wa.me normal. */
async function openWhatsAppDirect(phone, text) {
  const host = window.chrome && window.chrome.webview && window.chrome.webview.hostObjects
    ? window.chrome.webview.hostObjects.jaciHost
    : null;
  if (host && typeof host.OpenWhatsApp === 'function') {
    try {
      let digits = onlyDigits(phone);
      if (digits.length <= 11) digits = `55${digits}`;
      const result = String(await host.OpenWhatsApp(digits, text) || '');
      if (result.indexOf('ok') === 0) return true;
    } catch (error) {
      /* cai no wa.me do navegador */
    }
  }
  window.open(whatsappLink(phone, text), '_blank', 'noopener');
  return false;
}

const state = {
  page: 'hoje',
  theme: 'light',
  font: 'md',
  typeface: 'editorial',
  palette: 'verde',
  moonStyle: 'aleatorio',
  moonStyleChosen: false,
  brandIcon: 'j',
  sidebarCollapsed: false,
  lockHash: '',
  caregivers: {},
  settings: { hideSunday: true, hideSaturday: true, 'open-password': false, lockMinutes: 0, sissAutoRefresh: true },
  agendaView: 'semana',
  agendaMode: 'propria',
  agendaDate: TODAY,
  agendaProfessional: 'todos',
  /* A seleção nasce da equipe/área de quem entra ou fica vazia (toda a
     equipe da área). Nomes fixos de outra equipe não vêm no protótipo. */
  agendaProfessionals: [],
  agendaScopes: {},
  wa: { accounts: {}, log: [], schedules: [], contacts: {}, ui: {} },
  identity: null,
  streetAliases: [],
  removedProfessionals: [],
  sissProsOpen: false,
  agendaSissPreview: false,
  agendaType: 'todos',
  registryQuery: '',
  registryFilter: 'todos',
  registryFilters: [],
  sissAccountSlot: 'principal',
  registryMicro: '',
  registryArea: '',
  registryLimit: 60,
  patientId: 'p1',
  recordTab: 'calendario',
  patientCalMonth: startOfMonth(TODAY),
  visitsFilter: 'todas',
  visitBatchOpen: true,
  visitDate: TODAY,
  visitQuery: '',
  visitStreet: 'todas',
  visitScope: 'area',
  visitSelection: [],
  visitOutcomes: {},
  visitPhotos: {},
  savedVisitDays: [],
  savedDaySelection: [],
  visitSent: {},
  consultas: {
    months: [], profs: [], viewMode: 'junto', contains: 'TODAS', last: 'TODAS',
    type: 'todos', order: 'recent', notesMode: false, query: '', reportPercent: false, limit: 200
  },
  consultasNotes: {},
  examGuides: [],
  deletedGuides: [],
  guiasUi: { query: '', situacoes: [], datas: [], order: 'data' },
  guiasSync: { source: '', fileName: '', when: '', count: 0, generatedAt: '', usuario: '', unidade: '' },
  guiasGoogle: { email: '', accessToken: '', refreshToken: '', expiresAt: 0 },
  visitsSync: [],
  commsTab: 'campanhas',
  threadId: 'th1',
  threadQuery: '',
  groupFocus: '',
  groupTab: 'pessoas',
  groupCareTab: 'pessoas',
  careRecords: {},
  careGroups: {},
  customGroups: [],
  deletedGroups: [],
  domicilio: null,
  dim: { projects: [], activeId: '', step: 0, report: '' },
  avisoFisico: null,
  groupMemberQuery: '',
  places: ['Domicílio', 'Unidade de saúde'],
  visitLimit: 60,
  visitPage: 1,
  /* Com a base real disponível neste computador, o Jaci abre nela. Os cadastros
     de demonstração só aparecem quando o arquivo real não existe (pacote público). */
  largeBase: typeof LARGE_BASE_META !== 'undefined' && LARGE_BASE_META.total > 0,
  settingsTab: 'perfil',
  termsVersion: '',
  termsAcceptedAt: '',
  termsDocs: {},
  dataMode: 'siss',
  onboarded: false,
  integrations: {
    siss: {
      user: '', environment: 'Produção', unit: 'Clínica da Família II Almerinda Chaves Varjão — Jundiaí/SP',
      configured: false, passwordSaved: false, lastSync: '', status: 'pending'
    },
    arboviroses: {
      url: ARBOVIROSES_URL, email: '', configured: false, passwordSaved: false,
      lastSync: '', status: 'pending'
    },
    sissauto: {
      agente: 'Maycon Marques dos Reis Mello', unidade: 'CLÍNICA DA FAMÍLIA II ALMERINDA CHAVES VARJÃO',
      bairro: '', microarea: ''
    },
    google: {
      clientId: '',
      projectId: '',
      configured: false, connected: false, email: '',
      lastSync: '', status: 'pending',
      accounts: [], activeEmail: '', backup: { lastAt: '', fileName: '', size: 0 }
    }
  }
};

const PAGE_META = {
  hoje: { label: 'Hoje', title: 'Hoje' },
  agenda: { label: 'Agenda', title: 'Agenda da equipe' },
  cadastros: { label: 'Cadastros', title: 'Cadastros' },
  visitas: { label: 'Visitas', title: 'Visitas em dia' },
  grupos: { label: 'Grupos', title: 'Grupos e convivência' },
  avisos: { label: 'Avisos', title: 'Avisos e conversas' },
  'aviso-fisico': { label: 'Aviso físico', title: 'Aviso físico' },
  consultas: { label: 'Consultas', title: 'Acompanhamento de consultas' },
  guias: { label: 'Guias', title: 'Guias de exames externos' },
  dimensionamento: { label: 'Dimensionamento', title: 'Dimensionamento de enfermagem' },
  relatorios: { label: 'Relatórios', title: 'Relatórios' },
  gestao: { label: 'Gestão', title: 'Gestão e território' },
  config: { label: 'Configurações', title: 'Configurações' }
};

let searchItems = [];
let searchActive = -1;
let searchIndexCache = { key: '', items: [] };
let rescheduleEventId = null;

/* ---------- Preferências ---------- */

function loadPrefs() {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null');
    if (!saved) return;
    ['theme', 'font', 'typeface', 'palette', 'moonStyle', 'brandIcon', 'termsVersion', 'termsAcceptedAt'].forEach(key => {
      if (typeof saved[key] === 'string') state[key] = saved[key];
    });
    /* Nomes de paleta usados nas versões anteriores. */
    const paletteAliases = { terracota: 'bosque', laranja: 'mel', rosa: 'hortela', amarelo: 'lavanda-girassol', vermelho: 'figo' };
    if (paletteAliases[state.palette]) state.palette = paletteAliases[state.palette];
    if (!PALETTES.some(item => item.id === state.palette)) state.palette = PALETTES[0].id;
    if (typeof saved.onboarded === 'boolean') state.onboarded = saved.onboarded;
    /* Aleatório é o padrão desta versão. Quem já escolheu um estilo à mão
       continua com a escolha; quem nunca escolheu passa a ver a troca diária. */
    if (saved.moonStyleChosen === true) state.moonStyleChosen = true;
    else state.moonStyle = 'aleatorio';
    if (saved.termsDocs && typeof saved.termsDocs === 'object') state.termsDocs = saved.termsDocs;
    if (typeof saved.dataMode === 'string') state.dataMode = saved.dataMode;
    if (saved.identity && typeof saved.identity === 'object') state.identity = saved.identity;
    if (saved.agendaScopes && typeof saved.agendaScopes === 'object') state.agendaScopes = saved.agendaScopes;
    if (Array.isArray(saved.streetAliases)) state.streetAliases = saved.streetAliases;
    if (typeof saved.sidebarCollapsed === 'boolean') state.sidebarCollapsed = saved.sidebarCollapsed;
    if (typeof saved.lockHash === 'string') state.lockHash = saved.lockHash;
    if (saved.caregivers && typeof saved.caregivers === 'object') state.caregivers = saved.caregivers;
    if (saved.careRecords && typeof saved.careRecords === 'object') state.careRecords = saved.careRecords;
    if (saved.careGroups && typeof saved.careGroups === 'object') state.careGroups = saved.careGroups;
    if (Array.isArray(saved.customGroups)) state.customGroups = saved.customGroups;
    if (Array.isArray(saved.deletedGroups)) state.deletedGroups = saved.deletedGroups;
    if (saved.domicilio && typeof saved.domicilio === 'object') state.domicilio = saved.domicilio;
    if (saved.dim && typeof saved.dim === 'object') {
      state.dim = Object.assign({ projects: [], activeId: '', step: 0, report: '' }, saved.dim);
      if (!Array.isArray(state.dim.projects)) state.dim.projects = [];
      if (!state.dim.projects.some(item => item && item.id === state.dim.activeId)) {
        state.dim.activeId = state.dim.projects.length ? state.dim.projects[0].id : '';
      }
    }
    if (saved.avisoFisico && typeof saved.avisoFisico === 'object') state.avisoFisico = saved.avisoFisico;
    if (saved.consultas && typeof saved.consultas === 'object') state.consultas = saved.consultas;
    if (saved.consultasNotes && typeof saved.consultasNotes === 'object') state.consultasNotes = saved.consultasNotes;
    if (Array.isArray(saved.examGuides)) state.examGuides = saved.examGuides;
    if (Array.isArray(saved.deletedGuides)) state.deletedGuides = saved.deletedGuides;
    if (saved.guiasUi && typeof saved.guiasUi === 'object') state.guiasUi = Object.assign(state.guiasUi, saved.guiasUi);
    if (saved.guiasSync && typeof saved.guiasSync === 'object') state.guiasSync = Object.assign(state.guiasSync, saved.guiasSync);
    if (saved.guiasGoogle && typeof saved.guiasGoogle === 'object') state.guiasGoogle = Object.assign(state.guiasGoogle, saved.guiasGoogle);
    if (saved.wa && typeof saved.wa === 'object') state.wa = saved.wa;
    if (saved.agendaMode === 'siss' || saved.agendaMode === 'propria') state.agendaMode = saved.agendaMode;
    if (Array.isArray(saved.agendaProfessionals)) state.agendaProfessionals = saved.agendaProfessionals;
    if (Array.isArray(saved.removedProfessionals)) state.removedProfessionals = saved.removedProfessionals;
    if (Array.isArray(saved.team) && saved.team.length) {
      TEAM.length = 0;
      saved.team.forEach(member => TEAM.push(member));
    }
    if (saved.visitOutcomes && typeof saved.visitOutcomes === 'object') state.visitOutcomes = saved.visitOutcomes;
    if (saved.visitPhotos && typeof saved.visitPhotos === 'object') state.visitPhotos = saved.visitPhotos;
    if (Array.isArray(saved.savedVisitDays)) state.savedVisitDays = saved.savedVisitDays;
    if (saved.visitSent && typeof saved.visitSent === 'object') state.visitSent = saved.visitSent;
    if (Array.isArray(saved.places) && saved.places.length) state.places = saved.places;
    /* A base real manda: preferência antiga de demonstração não esconde os dados reais. */
    if (typeof saved.largeBase === 'boolean') {
      const realAvailable = typeof LARGE_BASE_META !== 'undefined' && LARGE_BASE_META.total > 0;
      state.largeBase = realAvailable ? true : saved.largeBase;
    }
    if (saved.settings && typeof saved.settings === 'object') {
      /* Sábado e domingo passaram a vir ocultos por padrão; uma escolha
         explícita já salva continua valendo. A senha de abertura nasce
         desativada: só vale depois que o usuário define uma senha. */
      state.settings = Object.assign(
        { hideSunday: true, hideSaturday: true, 'open-password': false, lockMinutes: 0, sissAutoRefresh: true },
        saved.settings
      );
      if (!state.lockHash) state.settings['open-password'] = false;
    }
    if (saved.integrations && typeof saved.integrations === 'object') {
      ['siss', 'arboviroses', 'sissauto', 'google'].forEach(key => {
        if (saved.integrations[key] && typeof saved.integrations[key] === 'object') {
          Object.assign(state.integrations[key], saved.integrations[key]);
        }
      });
    }
    /* A microárea do envio é a mesma do Perfil. O valor antigo '06' era só
       inicialização padrão e ficava aparecendo como marcação fantasma em
       contas sem microárea; identidade vazia ou de visitante não guarda
       microárea. */
    const id = state.identity && typeof state.identity === 'object' ? state.identity : null;
    const idMicro = id && id.source !== 'visitor' ? String(id.microarea || '').trim() : '';
    state.integrations.sissauto.microarea = idMicro;
  } catch (error) {
    /* preferências locais são opcionais */
  }
}
function savePrefs() {
  const siss = state.integrations.siss;
  const arboviroses = state.integrations.arboviroses;
  const google = state.integrations.google;
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({
      theme: state.theme,
      font: state.font,
      typeface: state.typeface,
      palette: state.palette,
      moonStyle: state.moonStyle,
      moonStyleChosen: state.moonStyleChosen,
      brandIcon: state.brandIcon,
      termsVersion: state.termsVersion,
      termsAcceptedAt: state.termsAcceptedAt,
      onboarded: state.onboarded,
      termsDocs: state.termsDocs,
      dataMode: state.dataMode,
      identity: state.identity,
      agendaScopes: state.agendaScopes,
      streetAliases: state.streetAliases,
      sidebarCollapsed: state.sidebarCollapsed,
      lockHash: state.lockHash,
      caregivers: state.caregivers,
      careRecords: state.careRecords,
      careGroups: state.careGroups,
      customGroups: state.customGroups,
      deletedGroups: state.deletedGroups,
      domicilio: state.domicilio,
      dim: state.dim,
      avisoFisico: state.avisoFisico,
      consultas: state.consultas,
      consultasNotes: state.consultasNotes,
      examGuides: state.examGuides,
      deletedGuides: state.deletedGuides,
      guiasUi: state.guiasUi,
      guiasSync: state.guiasSync,
      guiasGoogle: state.guiasGoogle,
      wa: state.wa,
      agendaProfessionals: state.agendaProfessionals,
      agendaMode: state.agendaMode,
      removedProfessionals: state.removedProfessionals,
      team: TEAM,
      visitOutcomes: state.visitOutcomes,
      visitPhotos: state.visitPhotos,
      savedVisitDays: state.savedVisitDays,
      visitSent: state.visitSent,
      places: state.places,
      largeBase: state.largeBase,
      settings: state.settings,
      integrations: {
        siss: {
          user: siss.user, environment: siss.environment, unit: siss.unit,
          configured: siss.configured, passwordSaved: siss.passwordSaved,
          lastSync: siss.lastSync, status: siss.status
        },
        arboviroses: {
          email: arboviroses.email, configured: arboviroses.configured,
          passwordSaved: arboviroses.passwordSaved, lastSync: arboviroses.lastSync,
          status: arboviroses.status
        },
        sissauto: {
          agente: state.integrations.sissauto.agente,
          unidade: state.integrations.sissauto.unidade,
          bairro: state.integrations.sissauto.bairro,
          microarea: state.integrations.sissauto.microarea
        },
        google: {
          clientId: google.clientId, projectId: google.projectId,
          configured: google.configured, connected: google.connected,
          email: google.email, lastSync: google.lastSync, status: google.status,
          accounts: google.accounts || [], activeEmail: google.activeEmail || '',
          backup: google.backup || { lastAt: '', fileName: '', size: 0 }
        }
      }
    }));
  } catch (error) {
    /* modo privado, cota cheia ou file:// sem armazenamento */
    diagUmaVez('prefs-falha', 10, 'erro', 'app', 'Não foi possível guardar as preferências neste computador', {
      erro: jaciDiagMensagemErro(error),
      cota: error && error.name === 'QuotaExceededError' ? 'cheia' : undefined
    });
  }
  if (typeof cloudOnLocalChange === 'function') cloudOnLocalChange();
}
function resolvedTheme() {
  if (state.theme === 'system') {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return state.theme;
}
function applyPrefs() {
  document.documentElement.dataset.theme = resolvedTheme();
  document.documentElement.dataset.font = state.font;
  document.documentElement.dataset.typeface = state.typeface;
  if (typeof paletteApplyToDocument === 'function') {
    paletteApplyToDocument(state.palette, resolvedTheme());
  } else {
    document.documentElement.dataset.palette = state.palette;
  }
  /* A barra de título do Windows acompanha o tema E a paleta escolhida:
     as cores são lidas do CSS já aplicado (creme, tinta e linha). */
  try {
    const host = window.chrome && window.chrome.webview && window.chrome.webview.hostObjects
      ? window.chrome.webview.hostObjects.jaciHost : null;
    if (host && host.SetWindowTheme) {
      const css = getComputedStyle(document.documentElement);
      const cor = name => (css.getPropertyValue(name) || '').trim();
      const retorno = host.SetWindowTheme(resolvedTheme() === 'dark' ? 'dark' : 'light',
        cor('--paper'), cor('--ink'), cor('--line'));
      /* O proxy de host objects do WebView2 tem um bug no .catch(): ele
         chama o primeiro callback mesmo quando ele não existe. Envolver em
         Promise.resolve usa .then(resolve, reject) e evita o erro
         "e is not a function" no console. */
      if (retorno && typeof retorno.then === 'function') Promise.resolve(retorno).catch(() => {});
    }
  } catch { /* prévia no navegador: sem barra do Windows */ }
  if (typeof syncWindowsBrandIcon === 'function') {
    /* Espera o próximo quadro para o CSS da paleta já estar resolvido. */
    requestAnimationFrame(() => syncWindowsBrandIcon());
  }
  document.documentElement.dataset.motion = state.settings['reduce-motion'] ? 'reduce' : 'full';
  const app = document.getElementById('app');
  if (app) app.classList.toggle('is-collapsed', state.sidebarCollapsed);
  if (typeof syncNavKnob === 'function') requestAnimationFrame(syncNavKnob);
  if (typeof lockIdleArm === 'function') lockIdleArm();
  const collapse = document.querySelector('.collapse-btn');
  if (collapse) {
    const label = state.sidebarCollapsed ? 'Expandir menu' : 'Recolher menu';
    collapse.title = label;
    const span = collapse.querySelector('span');
    if (span) span.textContent = label;
  }
}
function applySettingsToDom() {
  document.querySelectorAll('[data-setting]').forEach(input => {
    const key = input.dataset.setting;
    if (Object.prototype.hasOwnProperty.call(state.settings, key)) input.checked = Boolean(state.settings[key]);
  });
  document.documentElement.dataset.motion = state.settings['reduce-motion'] ? 'reduce' : 'full';
}

/* ---------- Render / navegação ---------- */

function pageRenderer() {
  if (state.page === 'agenda') return renderAgenda;
  if (state.page === 'cadastros') return renderCadastros;
  if (state.page === 'visitas') return renderVisitas;
  if (state.page === 'grupos') return renderGrupos;
  if (state.page === 'avisos') return renderAvisos;
  if (state.page === 'aviso-fisico') return renderAvisoFisico;
  if (state.page === 'consultas') return renderConsultas;
  if (state.page === 'guias') return renderGuias;
  if (state.page === 'dimensionamento') return renderDimensionamento;
  if (state.page === 'relatorios') return renderRelatorios;
  if (state.page === 'gestao') return renderGestao;
  if (state.page === 'config') return renderConfig;
  return renderHoje;
}
function syncUserChip() {
  const chip = document.querySelector('.user-chip');
  if (!chip) return;
  const me = typeof currentProfessional === 'function' ? currentProfessional() : null;
  if (!me) return;
  const name = String(me.name || '').trim();
  const parts = name.split(/\s+/).filter(Boolean);
  const strong = chip.querySelector('.user-copy strong');
  const small = chip.querySelector('.user-copy small');
  const avatar = chip.querySelector('.avatar');
  if (strong) strong.textContent = parts[0] || '';
  if (small) small.textContent = [me.short || me.role || '', String(me.team || '').trim() || 'Sem área'].filter(Boolean).join(' • ');
  if (avatar) {
    avatar.textContent = parts.slice(0, 2).map(part => part[0]).join('').toUpperCase();
    avatar.className = avatar.className.replace(/avatar-(green|clay|blue|amber|purple|sage|gray)/, `avatar-${me.tone || 'gray'}`);
  }
}
function render(preserveScroll = false) {
  const content = document.getElementById('content');
  if (!content) return;
  const scroll = window.scrollY;
  content.innerHTML = pageRenderer()();
  syncUserChip();
  if (typeof renderBrandMoon === 'function') renderBrandMoon();
  document.title = `Jaci — ${PAGE_META[state.page]?.title || 'Cuidado'}`;
  document.querySelectorAll('.nav-item[data-nav]').forEach(button => {
    const active = button.dataset.nav === state.page;
    button.classList.toggle('is-active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  requestAnimationFrame(syncNavKnob);
  applySettingsToDom();
  if (preserveScroll) {
    requestAnimationFrame(() => window.scrollTo(0, scroll));
  } else {
    window.scrollTo(0, 0);
  }
  jaciHistoryReplace();
  requestAnimationFrame(revealSelectedPatient);
}
function revealSelectedPatient() {
  if (state.page !== 'cadastros') return;
  const list = document.querySelector('.patient-rows');
  const active = list ? list.querySelector('.patient-row.is-active') : null;
  if (!list || !active) return;
  const listBox = list.getBoundingClientRect();
  const activeBox = active.getBoundingClientRect();
  if (activeBox.top >= listBox.top + 8 && activeBox.bottom <= listBox.bottom - 8) return;
  list.scrollTop += activeBox.top - listBox.top - 8;
}
/* O destaque da barra lateral desliza até o item ativo, como o seletor do
   cuidado. A posição é medida no DOM porque cada item tem a própria altura. */
function syncNavKnob() {
  const nav = document.querySelector('.nav');
  const knob = nav ? nav.querySelector('.nav-knob') : null;
  if (!nav || !knob) return;
  const active = nav.querySelector('.nav-item.is-active');
  if (!active) {
    knob.style.opacity = '0';
    return;
  }
  const navBox = nav.getBoundingClientRect();
  const itemBox = active.getBoundingClientRect();
  if (!itemBox.height) {
    knob.style.opacity = '0';
    return;
  }
  knob.style.opacity = '1';
  knob.style.top = `${itemBox.top - navBox.top}px`;
  knob.style.height = `${itemBox.height}px`;
}
window.addEventListener('resize', () => requestAnimationFrame(syncNavKnob));
/* ---------- Voltar e avançar do navegador ----------
   O Jaci é uma página só. Para os botões do navegador (e os gestos de
   voltar/avançar), os controles do topo e o teclado funcionarem, cada troca
   de tela registra um estado com o que estava aberto. Ao voltar, o estado é
   restaurado sem empilhar de novo. */
const JACI_HISTORY_KEYS = [
  'page', 'groupFocus', 'groupTab', 'groupCareTab', 'patientId', 'recordTab',
  'registryFilters', 'registryFilter', 'registryQuery', 'visitsFilter',
  'commsTab', 'settingsTab', 'agendaDate', 'agendaView', 'agendaMode',
  'agendaProfessional', 'patientCalMonth'
];

/* Posição na pilha de histórico e maior posição já visitada nesta sessão.
   Vão no próprio history.state para sobreviverem a recarregar a página. */
const jaciHistoryPos = (() => {
  const pos = { index: 0, furthest: 0 };
  try {
    const atual = typeof history !== 'undefined' ? history.state : null;
    if (atual && atual.jaciNav && Number.isInteger(atual.jaciIndex)) {
      pos.index = Math.max(0, atual.jaciIndex);
      pos.furthest = Math.max(pos.index, Number.isInteger(atual.jaciFurthest) ? atual.jaciFurthest : pos.index);
    }
  } catch (error) { /* sem History API: começa na primeira posição */ }
  return pos;
})();

function jaciHistorySnapshot() {
  const snap = {};
  JACI_HISTORY_KEYS.forEach(key => {
    const value = state[key];
    snap[key] = Array.isArray(value) ? value.slice() : (value === undefined ? '' : value);
  });
  snap.dimStep = state.dim ? state.dim.step : '';
  snap.dimReport = state.dim ? state.dim.report : '';
  snap.jaciNav = 1;
  snap.jaciIndex = jaciHistoryPos.index;
  snap.jaciFurthest = jaciHistoryPos.furthest;
  return snap;
}

function jaciHistorySnapshotKey(snap) {
  if (!snap) return '';
  const copia = { ...snap };
  delete copia.jaciIndex;
  delete copia.jaciFurthest;
  return JSON.stringify(copia);
}

function jaciHistorySyncButtons() {
  const semVoltar = jaciHistoryPos.index <= 0;
  const semAvancar = jaciHistoryPos.index >= jaciHistoryPos.furthest;
  document.querySelectorAll('[data-action="history-back"]').forEach(button => {
    button.disabled = semVoltar;
    button.setAttribute('aria-disabled', String(semVoltar));
  });
  document.querySelectorAll('[data-action="history-forward"]').forEach(button => {
    button.disabled = semAvancar;
    button.setAttribute('aria-disabled', String(semAvancar));
  });
}

function jaciHistoryGo(delta) {
  const step = Number(delta) || 0;
  if (!step) return false;
  if (step < 0 && jaciHistoryPos.index <= 0) return false;
  if (step > 0 && jaciHistoryPos.index >= jaciHistoryPos.furthest) return false;
  try {
    if (typeof history === 'undefined' || typeof history.go !== 'function') return false;
    history.go(step);
    return true;
  } catch (error) { return false; }
}
function jaciGoBack() { return jaciHistoryGo(-1); }
function jaciGoForward() { return jaciHistoryGo(1); }
window.jaciGoBack = jaciGoBack;
window.jaciGoForward = jaciGoForward;

function jaciHistoryApply(snap) {
  if (!snap || !PAGE_META[snap.page]) return;
  JACI_HISTORY_KEYS.forEach(key => {
    if (snap[key] !== undefined) state[key] = snap[key];
  });
  if (!state.dim) state.dim = { step: 0, report: '' };
  state.dim.step = snap.dimStep !== undefined ? snap.dimStep : state.dim.step;
  state.dim.report = snap.dimReport !== undefined ? snap.dimReport : state.dim.report;
  if (state.page !== 'grupos') state.groupFocus = '';
  closeMobileNav();
  hideSearch();
  if (typeof closeModal === 'function') closeModal();
  if (typeof closeDrawer === 'function') closeDrawer();
  render();
}

function jaciHistoryStart() {
  try {
    if (typeof history === 'undefined' || !history.replaceState) return;
    history.replaceState(jaciHistorySnapshot(), '', `#${state.page || 'hoje'}`);
  } catch (error) { /* navegador sem History API: segue sem voltar/avançar */ }
  jaciHistorySyncButtons();
}

function jaciHistoryPush() {
  try {
    if (typeof history === 'undefined' || !history.pushState) return;
    const snap = jaciHistorySnapshot();
    const atual = history.state;
    if (atual && atual.jaciNav &&
        jaciHistorySnapshotKey(atual) === jaciHistorySnapshotKey(snap)) {
      jaciHistorySyncButtons();
      return;
    }
    jaciHistoryPos.index += 1;
    jaciHistoryPos.furthest = Math.max(jaciHistoryPos.furthest, jaciHistoryPos.index);
    history.pushState(jaciHistorySnapshot(), '', `#${state.page || 'hoje'}`);
    jaciHistorySyncButtons();
  } catch (error) { /* sem History API: segue só com a navegação interna */ }
}

/* Mudanças dentro da mesma tela (aba, filtro, ficha aberta) atualizam a
   entrada atual. Assim o voltar do navegador devolve a tela como ela estava,
   e não só a última página visitada. */
function jaciHistoryReplace() {
  try {
    if (typeof history === 'undefined' || !history.replaceState) return;
    history.replaceState(jaciHistorySnapshot(), '', `#${state.page || 'hoje'}`);
  } catch (error) { /* sem History API: segue só com a navegação interna */ }
  jaciHistorySyncButtons();
}

if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('popstate', event => {
    const snap = event.state;
    if (snap && snap.jaciNav) {
      if (Number.isInteger(snap.jaciIndex)) jaciHistoryPos.index = Math.max(0, snap.jaciIndex);
      else if (jaciHistoryPos.index > 0) jaciHistoryPos.index -= 1;
      if (Number.isInteger(snap.jaciFurthest)) {
        jaciHistoryPos.furthest = Math.max(jaciHistoryPos.furthest, snap.jaciFurthest);
      }
      jaciHistoryPos.furthest = Math.max(jaciHistoryPos.furthest, jaciHistoryPos.index);
      jaciHistoryApply(snap);
      jaciHistorySyncButtons();
      return;
    }
    /* Sem estado do Jaci (entrada inicial ou link direto): abre Hoje. */
    if (jaciHistoryPos.index > 0) jaciHistoryPos.index -= 1;
    if (state.page !== 'hoje') state.page = 'hoje';
    render();
    jaciHistorySyncButtons();
  });
}

function navigate(page, options = {}) {
  if (!PAGE_META[page]) return;
  state.page = page;
  if (options.patientId) state.patientId = options.patientId;
  if (options.registryFilter) {
    state.registryFilters = options.registryFilter === 'todos' ? [] : [options.registryFilter];
    state.registryFilter = 'todos';
  }
  if (options.registryQuery !== undefined) state.registryQuery = options.registryQuery;
  if (options.recordTab) state.recordTab = options.recordTab;
  if (options.visitsFilter) state.visitsFilter = options.visitsFilter;
  if (options.commsTab) state.commsTab = options.commsTab;
  if (options.groupFocus !== undefined) state.groupFocus = options.groupFocus;
  if (options.groupTab) state.groupTab = options.groupTab;
  if (options.settingsTab) state.settingsTab = options.settingsTab;
  if (options.dimStep !== undefined) state.dim.step = options.dimStep;
  if (options.dimReport !== undefined) state.dim.report = options.dimReport;
  if (options.date) state.agendaDate = options.date;
  if (options.patientCalMonth) state.patientCalMonth = options.patientCalMonth;
  if (page !== 'grupos') state.groupFocus = '';
  closeMobileNav();
  hideSearch();
  if (!options.fromHistory) jaciHistoryPush();
  render();
  if (page === 'cadastros' && options.patientId && window.innerWidth <= 1200) {
    setTimeout(() => {
      const record = document.querySelector('.record');
      if (!record) return;
      const top = record.getBoundingClientRect().top + window.scrollY - 82;
      window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    }, 80);
  }
}
function closeMobileNav() {
  const sidebar = document.getElementById('sidebar');
  if (sidebar) sidebar.classList.remove('is-mobile-open');
}
function addLog(user, action, area) {
  ACTION_LOG.unshift({ time: stampNow(), user, action, area });
  if (ACTION_LOG.length > 80) ACTION_LOG.pop();
}

/* ---------- Busca global ---------- */

const SEARCH_PAGES = [
  { page: 'hoje', title: 'Hoje', icon: 'sun', keywords: ['hoje', 'pendências', 'prioridades', 'início', 'resumo'] },
  { page: 'agenda', title: 'Agenda da equipe', icon: 'calendar', keywords: ['agenda', 'consulta', 'visita', 'exame', 'horário', 'capacidade'] },
  { page: 'cadastros', title: 'Cadastros', icon: 'users', keywords: ['cadastro', 'ficha', 'pessoa', 'cpf', 'cns', 'faxina', 'duplicidade'] },
  { page: 'visitas', title: 'Visitas em dia', icon: 'map-pin', keywords: ['visita', 'domiciliar', 'rota', 'campo', 'offline', 'savassi'] },
  { page: 'grupos', title: 'Grupos e convivência', icon: 'layers', keywords: ['grupo', 'gestante', 'bebê', 'domiciliado', 'encontro', 'coletivo'] },
  { page: 'avisos', title: 'Avisos e conversas', icon: 'megaphone', keywords: ['aviso', 'whatsapp', 'mensagem', 'campanha', 'modelo', 'conversa', 'siss'] },
  { page: 'aviso-fisico', title: 'Aviso físico para imprimir', icon: 'printer', keywords: ['aviso', 'físico', 'imprimir', 'ficha', 'agendamento', 'retorno', 'papel', 'sem whatsapp'] },
  { page: 'dimensionamento', title: 'Dimensionamento de enfermagem', icon: 'calculator', keywords: ['dimensionamento', 'enfermagem', 'wisn', 'wpsn', 'quadro', 'equipe', 'produção', 'ausências', 'relatório'] },
  { page: 'relatorios', title: 'Relatórios', icon: 'chart', keywords: ['relatório', 'faxina', 'indicador', 'previne', 'produção'] },
  { page: 'gestao', title: 'Gestão e território', icon: 'briefcase', keywords: ['gestão', 'equipe', 'território', 'microárea', 'dimensionamento', 'wisn', 'integração'] },
  { page: 'config', title: 'Configurações', icon: 'settings', keywords: ['configuração', 'tema', 'backup', 'senha', 'segurança', 'dados', 'log'] }
];
const SEARCH_ACTIONS = [
  { title: 'Novo cadastro', icon: 'plus', keywords: ['novo', 'cadastro', 'criar', 'pessoa'], action: 'new-patient' },
  { title: 'Unificar cadastros', icon: 'copy', keywords: ['unificar', 'duplicidade', 'faxina', 'mesclar'], action: 'merge-patient' },
  { title: 'Importar do BI / e-SUS', icon: 'upload', keywords: ['importar', 'bi', 'esus', 'base'], action: 'import-bi' },
  { title: 'Buscar agenda no SissOnline', icon: 'link', keywords: ['siss', 'sissonline', 'consulta', 'agenda', 'importar', 'profissional'], action: 'siss-import' },
  { title: 'Buscar dados no SISS', icon: 'database', keywords: ['siss', 'bi', 'power bi', 'cadastros', 'exportar', 'xlsx'], action: 'siss-capture' },
  { title: 'Central de importações', icon: 'database', keywords: ['importar', 'central', 'planilha', 'telefone'], action: 'import-hub' },
  { title: 'Faxina de cadastros', icon: 'sparkles', keywords: ['faxina', 'inconsistência', 'duplicidade', 'auditoria'], action: 'open-faxina' },
  { title: 'Novo aviso', icon: 'megaphone', keywords: ['aviso', 'campanha', 'mensagem', 'whatsapp'], action: 'new-campaign' },
  { title: 'Novo grupo', icon: 'users', keywords: ['grupo', 'novo', 'encontro'], action: 'new-group' },
  { title: 'Fazer backup agora', icon: 'cloud', keywords: ['backup', 'nuvem', 'drive', 'proteger'], action: 'backup-now' },
  { title: 'Exportar plano de visitas', icon: 'download', keywords: ['exportar', 'plano', 'sissauto', 'visita', 'json'], action: 'export-plan' },
  { title: 'Bloquear programa', icon: 'lock', keywords: ['bloquear', 'senha', 'segurança', 'sair'], action: 'lock-app' },
  { title: 'Ajuda e atalhos', icon: 'help', keywords: ['ajuda', 'atalho', 'como buscar'], action: 'open-help' }
];

function buildSearchIndex() {
  const cacheKey = `${PATIENTS.length}:${GROUPS.length}:${EVENTS.length}:${REPORTS.length}:${state.largeBase ? 'g' : 'p'}`;
  if (searchIndexCache.key === cacheKey) return searchIndexCache.items;
  const items = [];
  PATIENTS.forEach(patient => {
    const area = typeof patientTerritory === 'function' ? patientTerritory(patient) : null;
    /* O avatar colorido já identifica a equipe. No lugar do nome da equipe,
       a rua e o número ajudam a reconhecer a pessoa sem repetir a cor. */
    const addressParts = String(patient.address || '').split(',').map(part => part.trim()).filter(Boolean);
    const addressLine = addressParts.length >= 2 && /\d/.test(addressParts[1])
      ? `${addressParts[0]}, ${addressParts[1]}`
      : addressParts.slice(0, 2).join(', ');
    const place = addressLine && addressLine !== 'Endereço não informado' ? addressLine : '';
    items.push({
      kind: 'Pessoa',
      title: patient.name,
      sub: `${getAge(patient.birth)}${place ? ` • ${place}` : ''}`,
      keywords: [patient.name, patient.cadastro, patient.cpf, patient.cns, fmtDate(patient.birth), patient.microarea, patient.address, patient.team, area ? area.area : '', patient.tags.map(tag => tag[0]).join(' ')],
      avatarName: patient.name,
      side: patient.cadastro,
      action: { type: 'patient', id: patient.id }
    });
  });
  GROUPS.forEach(group => {
    items.push({
      kind: 'Grupo',
      title: group.name,
      sub: `${group.type} • ${group.participants} participantes`,
      keywords: [group.name, group.type, group.frequency, group.description, group.memberNames.join(' ')],
      icon: group.icon,
      tone: group.tone,
      side: `${group.participants}`,
      action: { type: 'group', id: group.id }
    });
  });
  EVENTS.filter(event => event.date >= TODAY).forEach(event => {
    const patient = event.patientId ? patientById(event.patientId) : null;
    items.push({
      kind: 'Agenda',
      title: `${fmtDateShort(event.date)} • ${event.title}${patient ? ` — ${patient.name}` : ''}`,
      sub: `${fmtTime(event.start)} • ${event.professional} • ${EVENT_META[event.type].label}`,
      keywords: [event.title, event.professional, event.place, EVENT_META[event.type].label, patient ? patient.name : '', patient ? patient.cadastro : '', fmtDate(event.date)],
      icon: EVENT_META[event.type].icon,
      tone: EVENT_META[event.type].tone,
      side: fmtDateShort(event.date),
      action: { type: 'event', id: event.id }
    });
  });
  REPORTS.forEach(report => {
    items.push({
      kind: 'Relatório',
      title: report.title,
      sub: `${report.category} • ${report.metric} ${report.metricLabel}`,
      keywords: [report.title, report.description, report.category, report.tag, report.metricLabel],
      icon: report.icon,
      tone: report.tone,
      side: report.metric,
      action: { type: 'report', id: report.id }
    });
  });
  SEARCH_PAGES.forEach(page => {
    items.push({
      kind: 'Tela',
      title: page.title,
      sub: 'Abrir esta área do programa',
      keywords: page.keywords,
      icon: page.icon,
      side: 'Ir',
      action: { type: 'page', page: page.page }
    });
  });
  SEARCH_ACTIONS.forEach(action => {
    items.push({
      kind: 'Ação',
      title: action.title,
      sub: 'Atalho de rotina',
      keywords: action.keywords,
      icon: action.icon,
      side: 'Fazer',
      action: { type: 'action', action: action.action }
    });
  });
  searchIndexCache = { key: cacheKey, items };
  return items;
}
function searchScore(item, query) {
  const title = searchNormalize(item.title);
  const haystack = searchNormalize(`${item.sub} ${item.keywords.join(' ')}`);
  if (title === query) return 0;
  if (title.startsWith(query)) return 1;
  if (haystack.includes(query)) return 2;
  return 99;
}
function renderQuickSearch() {
  const box = document.getElementById('search-results');
  if (!box) return;
  box.hidden = false;
  box.innerHTML = `<div class="search-hint">${icon('sparkles')}<span>Busque por pessoa, cadastro, CPF, CNS, data de nascimento, endereço, grupo, relatório ou uma ação da rotina.</span></div>
    <div class="search-quick">
      <button class="chip" data-search-query="Maria" type="button">Maria</button>
      <button class="chip" data-search-query="gestantes" type="button">Gestantes</button>
      <button class="chip" data-search-query="faxina" type="button">Faxina</button>
      <button class="chip" data-search-query="siss" type="button">Siss</button>
      <button class="chip" data-search-query="backup" type="button">Backup</button>
      <button class="chip" data-search-query="aniversariantes" type="button">Aniversariantes</button>
    </div>
    <div class="search-footer"><span><span class="kbd">↑</span> <span class="kbd">↓</span> navegar</span><span><span class="kbd">Enter</span> abrir</span><span><span class="kbd">Esc</span> fechar</span></div>`;
}
function renderSearchResults(query) {
  const box = document.getElementById('search-results');
  if (!box) return;
  const q = searchNormalize(query);
  if (!q) {
    renderQuickSearch();
    return;
  }
  const index = buildSearchIndex();
  let found = index
    .map(item => ({ item, score: searchScore(item, q) }))
    .filter(entry => entry.score < 99)
    .sort((a, b) => a.score - b.score || a.item.title.localeCompare(b.item.title, 'pt-BR'))
    .slice(0, 18)
    .map(entry => entry.item);
  /* Nada encontrado e a busca parece um nome: tenta de novo aceitando
     uma ou duas letras trocadas, como a busca do SISS. */
  if (!found.length && q.length >= 4 && /[a-z]/.test(q) && !/\d/.test(q)) {
    found = index
      .filter(item => item.kind === 'Pessoa' && fuzzyNameMatch(item.title, q))
      .slice(0, 18);
  }

  const order = ['Pessoa', 'Agenda', 'Grupo', 'Relatório', 'Tela', 'Ação'];
  const groups = {};
  found.forEach(item => {
    if (!groups[item.kind]) groups[item.kind] = [];
    groups[item.kind].push(item);
  });
  searchItems = [];
  const groupHtml = order.filter(kind => groups[kind]).map(kind => {
    const items = groups[kind].map(item => {
      const index = searchItems.length;
      searchItems.push(item);
      item._index = index;
      const person = item.action && item.action.type === 'patient' ? patientById(item.action.id) : null;
      const media = person
        ? areaAvatar(person)
        : item.avatarName
          ? avatar(item.avatarName)
          : `<span class="search-kind-icon ${item.tone || ''}">${icon(item.icon || 'file-text')}</span>`;
      return `<button class="search-result" data-search-index="${index}" type="button">
        ${media}
        <span class="search-result-copy"><strong>${esc(item.title)}</strong><span>${esc(item.sub)}</span></span>
        <span class="search-result-side">${esc(item.side || '')}</span>
      </button>`;
    }).join('');
    return `<div class="search-group"><div class="search-group-title">${kind === 'Pessoa' ? 'Pessoas' : kind === 'Agenda' ? 'Agenda' : kind === 'Grupo' ? 'Grupos' : kind === 'Relatório' ? 'Relatórios' : kind === 'Tela' ? 'Telas' : 'Ações'}</div>${items}</div>`;
  }).join('');

  box.hidden = false;
  box.innerHTML = found.length
    ? `${groupHtml}<div class="search-footer"><span>${found.length} resultado${found.length === 1 ? '' : 's'}</span><span><span class="kbd">↑</span><span class="kbd">↓</span> navegar • <span class="kbd">Enter</span> abrir</span></div>`
    : `<div class="search-empty"><h3>Nada encontrado por “${esc(query)}”</h3><p>Tente parte do nome, o número do cadastro, o CPF, o CNS ou uma palavra como “faxina”, “siss” ou “backup”.</p></div>
      <div class="search-quick"><button class="chip" data-search-query="Maria" type="button">Maria</button><button class="chip" data-search-query="faxina" type="button">Faxina</button><button class="chip" data-search-query="siss" type="button">Siss</button></div>`;
  searchActive = -1;
}
function updateSearchChrome() {
  const input = document.getElementById('global-search');
  const wrap = document.getElementById('search-wrap');
  const use = wrap ? wrap.querySelector('.search-icon use') : null;
  if (!input || !wrap) return;
  const hasValue = Boolean(input.value.trim());
  wrap.classList.toggle('has-query', hasValue);
  if (use) use.setAttribute('href', hasValue ? '#i-x' : '#i-search');
}
function hideSearch() {
  const box = document.getElementById('search-results');
  if (box) box.hidden = true;
  searchActive = -1;
}
function focusSearch() {
  const input = document.getElementById('global-search');
  if (!input) return;
  input.focus();
  input.select();
  renderQuickSearch();
}
function clearSearch() {
  const input = document.getElementById('global-search');
  if (!input) return;
  input.value = '';
  updateSearchChrome();
  renderQuickSearch();
  input.focus();
}
function runSearchItem(index) {
  const item = searchItems[index];
  if (!item) return;
  hideSearch();
  const input = document.getElementById('global-search');
  if (input) input.value = '';
  updateSearchChrome();
  const action = item.action;
  if (action.type === 'patient') navigate('cadastros', { patientId: action.id, recordTab: 'calendario' });
  if (action.type === 'group') openGroupDrawer(action.id);
  if (action.type === 'report') openReport(action.id);
  if (action.type === 'event') openEventModal(action.id);
  if (action.type === 'page') navigate(action.page);
  if (action.type === 'action') dispatchAction(action.action, document.body);
}

/* ---------- Ações ---------- */

function dispatchAction(action, element) {
  const dataset = element.dataset || {};
  /* Agenda própria: o módulo responde apenas às ações com prefixo ap-. */
  if (typeof agendaPropriaAction === 'function' && agendaPropriaAction(action, element)) return;
  switch (action) {
    case 'toggle-sidebar':
      state.sidebarCollapsed = !state.sidebarCollapsed;
      applyPrefs();
      savePrefs();
      break;
    case 'history-back': jaciHistoryGo(-1); break;
    case 'history-forward': jaciHistoryGo(1); break;
    case 'toggle-mobile-nav': {
      const sidebar = document.getElementById('sidebar');
      if (sidebar) sidebar.classList.toggle('is-mobile-open');
      break;
    }
    case 'workspace': openWorkspace(); break;
    case 'open-help': openHelp(); break;
    case 'search-help': break;
    case 'user-menu': openUserMenu(); break;
    case 'close-modal': closeModal(); break;
    case 'close-drawer': closeDrawer(); break;
    case 'focus-search': closeModal(); focusSearch(); break;
    case 'lock-app': closeModal(); lockApp(); break;
    case 'terms-tab': setTermsTab(dataset.tab); break;
    case 'terms-accept': acceptTerms(); break;
    case 'terms-exit': exitTerms(); break;
    case 'terms-review': openTerms({ blocking: false, review: true }); break;
    case 'welcome-done': finishWelcome(false); break;
    case 'welcome-skip': finishWelcome(true); break;
    case 'welcome-open': openWelcome(); break;
    case 'onboarding-siss-search': {
      onboardingSyncLoginFields();
      onboardingSissLogin();
      break;
    }
    case 'onboarding-login': {
      onboardingSyncLoginFields();
      onboardingSissLogin();
      break;
    }
    case 'onboarding-cadastros-retry': {
      const acesso = ONBOARDING.cadastrosAccesso || {
        user: ONBOARDING.loginUser,
        password: ONBOARDING.password,
        challenge: ONBOARDING.challenge
      };
      if (!acesso || !acesso.user) {
        toast('Entre no SissOnline de novo para baixar os cadastros.', 'error');
        break;
      }
      onboardingStartCadastros(acesso, ONBOARDING.cadastrosUnit || ONBOARDING.unit);
      break;
    }
    case 'onboarding-visitor': {
      if (ONBOARDING.step === 'login') onboardingVisitorLogin();
      else onboardingApplyIdentity(true);
      break;
    }
    case 'onboarding-reveal': onboardingReveal(); break;
    case 'onboarding-doc-accept': onboardingAdvanceDocs(dataset.doc || 'privacidade'); break;
    case 'onboarding-back-login': {
      ONBOARDING.step = 'login';
      ONBOARDING.error = '';
      renderOnboarding();
      break;
    }
    case 'onboarding-skip-siss': {
      ONBOARDING.names = [];
      ONBOARDING.nameSource = '';
      ONBOARDING.error = '';
      ONBOARDING.sissOk = false;
      ONBOARDING.step = 'privacidade';
      renderOnboarding();
      break;
    }
    case 'onboarding-local-names': useLocalTerritoryNames(); break;
    case 'onboarding-territory-retry': fetchPublicTerritory(true); break;
    case 'onboarding-to-identity': ONBOARDING.step = 'identity'; renderOnboarding(); break;
    case 'onboarding-back-type': ONBOARDING.step = 'type'; renderOnboarding(); break;
    case 'onboarding-to-palette': ONBOARDING.step = 'palette'; renderOnboarding(); break;
    case 'onboarding-to-moon': ONBOARDING.step = 'moon'; renderOnboarding(); break;
    case 'onboarding-back-palette': ONBOARDING.step = 'palette'; renderOnboarding(); break;
    case 'onboarding-palette-set': {
      state.palette = dataset.palette || state.palette;
      applyPrefs();
      savePrefs();
      ONBOARDING.step = 'palette';
      renderOnboarding();
      break;
    }
    case 'onboarding-palette-skip': {
      state.palette = PALETTES[0].id;
      applyPrefs();
      savePrefs();
      ONBOARDING.step = 'palette';
      renderOnboarding();
      break;
    }
    case 'onboarding-moon-set': {
      state.moonStyle = dataset.moonStyle || 'aleatorio';
      state.moonStyleChosen = true;
      applyPrefs();
      savePrefs();
      if (typeof renderBrandMoon === 'function') renderBrandMoon();
      ONBOARDING.step = 'moon';
      renderOnboarding();
      break;
    }
    case 'onboarding-moon-skip': {
      state.moonStyle = 'aleatorio';
      state.moonStyleChosen = true;
      applyPrefs();
      savePrefs();
      if (typeof renderBrandMoon === 'function') renderBrandMoon();
      ONBOARDING.step = 'welcome';
      renderOnboarding();
      break;
    }
    case 'onboarding-to-welcome': ONBOARDING.step = 'welcome'; renderOnboarding(); break;
    case 'onboarding-data-mode': onboardingFinishDataMode(dataset.mode || 'empty'); break;
    case 'onboarding-type-skip': {
      state.typeface = 'editorial';
      state.font = 'md';
      applyPrefs();
      savePrefs();
      ONBOARDING.step = 'palette';
      renderOnboarding();
      break;
    }
    case 'onboarding-pick-name': onboardingPickName(dataset.name || ''); break;
    case 'onboarding-pick-team': onboardingPickTeam(dataset.team || ''); break;
    case 'onboarding-identity-done': onboardingApplyIdentity(false); break;
    case 'data-mode-set': {
      const alvo = dataset.mode || 'siss';
      jaciSetDataMode(alvo);
      if (alvo === 'siss' && typeof jaciGarantirDownloadsSiss === 'function') {
        jaciGarantirDownloadsSiss({ avisar: true });
      }
      diagInfo('app', 'Modo de dados alterado', { modo: alvo });
      break;
    }

    case 'new-patient': openPatientForm(); break;
    case 'edit-patient': openPatientForm(dataset.patient); break;
    case 'caregiver-edit': openCaregiver(dataset.patient); break;
    case 'caregiver-clear': {
      const patient = patientById(dataset.patient);
      if (patient && state.caregivers) {
        delete state.caregivers[patient.id];
        savePrefs();
        addLog((currentProfessional() || {}).name || 'Usuário', `Removeu o cuidador(a) de ${patient.name}`, 'Cadastros');
      }
      closeModal();
      render(true);
      toast('Cuidador(a) removido.');
      break;
    }
    case 'patient-more': openPatientMenu(dataset.patient); break;
    case 'merge-patient': openMerge(); break;
    case 'print-patient': closeModal(); printPatient(dataset.patient); break;
    case 'archive-patient': openArchiveConfirm(dataset.patient); break;
    case 'archive-confirm': {
      const patient = patientById(dataset.patient);
      if (!patient) return;
      const index = PATIENTS.findIndex(item => item.id === patient.id);
      if (index >= 0) PATIENTS.splice(index, 1);
      addLog('Maycon Marques dos Reis Mello', `Arquivou o cadastro de ${patient.name}`, 'Cadastros');
      state.patientId = PATIENTS[0]?.id || '';
      closeModal();
      render();
      toast('Cadastro arquivado. O histórico foi preservado.');
      break;
    }
    case 'import-bi': openImportBI(); break;
    case 'import-siss-base': openSissBaseImport(); break;
    case 'siss-baixar-cadastros': sissBaixarDoPec(); break;
    case 'siss-baixar-outro': sissBaixarOutroAcesso(); break;
    case 'siss-add-account':
      state.sissAccountSlot = 'apoio';
      render(true);
      break;
    case 'siss-account-edit':
      state.sissAccountSlot = dataset.slot === 'apoio' ? 'apoio' : 'principal';
      render(true);
      break;
    case 'siss-account-remove': {
      const slot = dataset.slot === 'apoio' ? 'apoio' : 'principal';
      if (!window.confirm(`Apagar a conta ${slot === 'apoio' ? 'de apoio' : 'principal'} do SissOnline deste computador?`)) break;
      if (typeof sissAccountRemove === 'function') sissAccountRemove(slot);
      const principal = typeof sissAccountRead === 'function' ? sissAccountRead('principal') : null;
      state.sissAccountSlot = 'principal';
      state.integrations.siss.user = principal ? principal.user : '';
      state.integrations.siss.passwordSaved = Boolean(principal && principal.password);
      state.integrations.siss.configured = Boolean(principal && principal.password);
      savePrefs();
      render(true);
      toast('Conta apagada deste computador.');
      break;
    }
    case 'arboviroses-forget':
      if (!window.confirm('Apagar o login das Arboviroses deste computador?')) break;
      state.integrations.arboviroses.email = '';
      state.integrations.arboviroses.passwordSaved = false;
      state.integrations.arboviroses.configured = false;
      state.integrations.arboviroses.status = 'pending';
      savePrefs();
      render(true);
      toast('Login das Arboviroses apagado. Os campos voltaram a ficar em branco.');
      break;
    case 'siss-esquecer-extra': sissExtraClear(); sissPedirOutroAcesso(); break;
    case 'siss-apply-base': sissApplyPendingBase(); break;
    case 'siss-capture': openSissCapture(); break;
    case 'bi-example': openSissBaseImport(); break;
    case 'import-bi-start': openImportBI('start'); break;
    case 'bi-confirm':
      closeModal();
      openSissBaseImport();
      break;
    case 'import-source': openImportSource(dataset.source); break;
    case 'import-hub': openImportHub(); break;
    case 'connect-google':
      closeModal();
      navigate('config', { settingsTab: 'integracoes' });
      break;
    case 'google-client-save': {
      const clientId = ((document.getElementById('google-client-id') || {}).value || '').trim();
      const projectId = ((document.getElementById('google-project-id') || {}).value || '').trim();
      const email = ((document.getElementById('google-email') || {}).value || '').trim();
      if (!clientId) {
        toast('Informe o Client ID do Google.', 'error');
        break;
      }
      state.integrations.google.clientId = clientId;
      state.integrations.google.projectId = projectId;
      state.integrations.google.email = email;
      state.integrations.google.configured = true;
      state.integrations.google.status = 'configured';
      savePrefs();
      render(true);
      toast('Chave do Google Drive salva neste computador.');
      break;
    }
    case 'google-open':
      try { window.open('https://drive.google.com/', '_blank', 'noopener'); } catch (error) { /* bloqueado */ }
      break;
    case 'google-session-login': if (typeof gsLogin === 'function') gsLogin(dataset.session); break;
    case 'google-session-sync': if (typeof gsSync === 'function') gsSync(dataset.session); break;
    case 'google-session-sync-all': if (typeof gsSyncAll === 'function') gsSyncAll(); break;
    case 'google-session-forget': if (typeof gsAskForget === 'function') gsAskForget(dataset.session); break;
    case 'google-session-forget-confirm': if (typeof gsForget === 'function') gsForget(dataset.session); break;
    case 'google-session-refresh':
      if (typeof gsHydrate === 'function') gsHydrate(true).then(() => { if (typeof render === 'function') render(true); });
      break;
    case 'google-account-connect': if (typeof gacctConnect === 'function') gacctConnect(); break;
    case 'google-account-switch':
      if (typeof gacctSetActive === 'function' && gacctSetActive(dataset.email)) {
        render(true);
        toast(`Conta ativa: ${dataset.email}.`);
      }
      break;
    case 'google-account-forget':
      if (typeof gacctForget === 'function') {
        gacctForget(dataset.email);
        render(true);
        toast('Conta desconectada do Jaci.');
      }
      break;
    case 'google-backup-now': if (typeof gacctBackupNow === 'function') gacctBackupNow(); break;
    case 'google-backup-list': if (typeof gacctOpenBackupsModal === 'function') gacctOpenBackupsModal(); break;
    case 'google-backup-download': if (typeof gacctDownloadBackupFile === 'function') gacctDownloadBackupFile(dataset.file); break;
    case 'google-backup-restore': if (typeof gacctAskRestore === 'function') gacctAskRestore(dataset.file); break;
    case 'google-backup-restore-confirm': if (typeof gacctRestoreBackup === 'function') gacctRestoreBackup(dataset.file); break;
    case 'siss-downloads': openSissDownloads(); break;
    case 'siss-report-download':
      if (typeof sissBaixarUmRelatorio === 'function') sissBaixarUmRelatorio(dataset.code);
      else toast('Esta versão não sabe baixar um relatório sozinho.', 'error');
      break;
    case 'siss-refresh-all':
      closeModal();
      if (typeof sissAtualizarTodosAgora === 'function') sissAtualizarTodosAgora();
      else if (typeof consultaBuscarAtendimentos === 'function') consultaBuscarAtendimentos();
      else toast('Esta versão não sabe ler os atendimentos do SissOnline.', 'error');
      break;
    case 'agenda-rules-apply-now':
      if (typeof agendaRulesApplyNow === 'function') agendaRulesApplyNow();
      break;
    case 'open-agenda-reports': if (typeof openAgendaReportsModal === 'function') openAgendaReportsModal(); break;
    case 'agenda-reports-source': if (typeof openAgendaReportsModal === 'function') openAgendaReportsModal(dataset.source); break;
    case 'open-territory-reports': if (typeof openTerritoryReportsModal === 'function') openTerritoryReportsModal(); break;
    case 'reports-category': if (typeof reportsCategory === 'function') reportsCategory(dataset.category || ''); break;
    case 'siss-import': openSissImport(); break;
    case 'siss-reveal': {
      const form = document.getElementById('siss-form');
      if (!form) break;
      const campos = [...form.querySelectorAll('input[name="user"], input[name="password"], input[name="challenge"]')];
      const revelar = campos.some(input => input.type === 'password');
      campos.forEach(input => { input.type = revelar ? 'text' : 'password'; });
      const botao = element.closest ? element.closest('[data-action="siss-reveal"]') : element;
      if (botao) botao.innerHTML = `${icon(revelar ? 'eye-off' : 'eye')}${revelar ? 'Ocultar o que estou digitando' : 'Mostrar o que estou digitando'}`;
      break;
    }
    case 'siss-forget':
      if (typeof sissAccessClear === 'function') sissAccessClear();
      state.settings.sissAutoRefresh = false;
      state.settings.sissAutoRefreshDate = '';
      savePrefs();
      closeModal();
      openSissImport();
      toast('Acesso salvo apagado. A próxima busca pede cartão, senha e desafio.');
      break;
    case 'siss-discover': {
      const field = document.getElementById('siss-discovery-text');
      const text = field ? field.value : '';
      const result = typeof discoverSissProfessionals === 'function'
        ? discoverSissProfessionals(text, { referenceDate: TODAY })
        : { ok: false, error: 'A descoberta de agenda não está disponível.' };
      if (!result.ok) {
        if (field) field.focus();
        toast(result.error, 'error');
        break;
      }
      sissDiscoverySave(result);
      render(true);
      openSissImport();
      toast(`${result.active.length} ${result.active.length === 1 ? 'profissional' : 'profissionais'} com agenda entre ${fmtDateShort(result.meta.windowFrom)} e ${fmtDateShort(result.meta.windowTo)}. ${result.history.length} no histórico de 2 anos.`);
      break;
    }
    case 'telefone-sync':
      toast('A importação do Telefone Chamador ainda não está disponível nesta versão.');
      break;
    case 'sheet-example':
      toast('Não há planilha de exemplo. Importe os relatórios reais do SISS.', 'error');
      break;
    case 'integrations': openIntegrations(); break;
    case 'integrations-settings': closeModal(); navigate('config', { settingsTab: 'integracoes' }); break;
    case 'consulta-month': consultaToggleMonth(dataset.month); break;
    case 'consulta-month-all':
      state.consultas.months = [];
      state.consultas.monthsTouched = true;
      savePrefs();
      render(true);
      break;
    case 'consulta-prof': consultaToggleProf(dataset.prof); break;
    case 'consulta-focus-prof': {
      /* Clicar no profissional do relatório destaca, em negrito, os dias e
         horários em que ele atendeu na lista. Clicar de novo limpa. */
      const nome = dataset.prof || '';
      state.consultas.focusProf = normalize(state.consultas.focusProf || '') === normalize(nome) ? '' : nome;
      consultaRefresh();
      break;
    }
    case 'consulta-prof-all':
      state.consultas.profs = [];
      savePrefs();
      render(true);
      break;
    case 'consulta-more':
      state.consultas.limit = (Number(state.consultas.limit) || 200) + 200;
      consultaRefresh();
      break;
    case 'consulta-copy-cadastro': consultaCopyCadastro(dataset.cadastro); break;
    case 'consultas-notes':
      state.consultas.notesMode = !state.consultas.notesMode;
      savePrefs();
      render(true);
      break;
    case 'consultas-reset': consultaReset(); break;
    case 'consultas-filters-toggle':
      state.consultas.filtersOpen = state.consultas.filtersOpen === false;
      savePrefs();
      render(true);
      break;
    case 'consultas-copy': consultaCopyList(); break;
    case 'consultas-buscar': consultaBuscarAtendimentos(); break;
    case 'consultas-copy-report': consultaCopyReport(); break;
    case 'consultas-print': consultaPrint(); break;
    case 'consultas-report-percent':
      state.consultas.reportPercent = !state.consultas.reportPercent;
      savePrefs();
      consultaRefresh();
      break;
    case 'siss-settings': closeModal(); navigate('config', { settingsTab: 'integracoes' }); break;
    case 'arboviroses-settings': closeModal(); navigate('config', { settingsTab: 'integracoes' }); break;
    case 'siss-test': testIntegration('siss'); break;
    case 'siss-test-access': {
      const slot = dataset.slot === 'apoio' ? 'apoio' : 'principal';
      if (document.querySelector('.modal-backdrop, .modal')) closeModal();
      if (typeof sissTestarContaSalva === 'function') sissTestarContaSalva(slot);
      else toast('Esta versão não sabe testar o acesso ao SissOnline.', 'error');
      break;
    }
    case 'arboviroses-test': testIntegration('arboviroses'); break;
    case 'arboviroses-open': openArboviroses(); break;
    case 'arboviroses-launch': launchArboviroses(); break;
    case 'google-connect': openGoogle(); break;
    case 'google-disconnect': closeModal(); toast('A conta Google foi desconectada. O backup local continua.'); break;
    case 'whatsapp-accounts': openWhatsAppAccounts(); break;
    case 'wa-central': closeModal(); navigate('avisos'); break;

    case 'message-patient': openMessage(dataset.patient); break;
    case 'whatsapp-direct':
      openWhatsAppDirect(dataset.phone, dataset.text || '');
      break;
    case 'whatsapp-open': {
      const form = document.getElementById('message-form');
      const patient = patientById(dataset.patient);
      const text = form ? form.querySelector('textarea[name="message"]').value.trim() : '';
      if (!patient) return;
      if (!text) {
        toast('Escreva a mensagem antes de abrir o WhatsApp.', 'error');
        return;
      }
      if (!patient.phone) {
        toast('A pessoa não tem telefone cadastrado.', 'error');
        return;
      }
      sendPatientMessage(patient, text);
      addLog('Maycon Marques dos Reis Mello', `Abriu conversa de WhatsApp com ${patient.name}`, 'Avisos');
      closeModal();
      render(true);
      openWhatsAppDirect(patient.phone, text);
      toast('Conversa registrada na ficha.');
      break;
    }
    case 'schedule-visit': closeModal(); openSchedule({ patientId: dataset.patient, type: 'visita' }); break;
    case 'new-appointment': openSchedule({}); break;
    case 'open-route': openRoute(); break;
    case 'route-start': {
      const visit = VISITS.find(item => item.date === TODAY && item.status === 'pendente');
      closeModal();
      if (visit) openVisitDrawer(visit.id);
      else toast('Não há visitas pendentes para hoje.');
      break;
    }
    case 'copy-route': {
      const lines = VISITS.filter(visit => visit.date === TODAY && visit.status === 'pendente').map((visit, index) => {
        const patient = patientById(visit.patientId);
        return `${index + 1}. ${patient ? patient.name : 'Visita'} — ${patient ? patient.address : ''} — ${fmtTime(visit.time)}`;
      });
      copyText(lines.join('\n'));
      toast('Rota copiada para a área de transferência.');
      break;
    }
    case 'find-slot': openSlots(dataset.patient || ''); break;
    case 'slot-pick': {
      const selected = document.querySelector('input[name="slot"]:checked');
      const slot = SLOT_SUGGESTIONS[Number(selected?.value || 0)];
      closeModal();
      openSchedule({ patientId: dataset.patient || '', type: 'visita', date: slot.date, start: slot.start, professional: slot.professional, place: 'Domicílio' });
      break;
    }

    case 'agenda-prev':
    case 'agenda-next': {
      const direction = action === 'agenda-next' ? 1 : -1;
      if (state.agendaView === 'dia') state.agendaDate = agendaSnapVisible(addDays(state.agendaDate, direction), direction);
      else if (state.agendaView === 'semana') state.agendaDate = addDays(state.agendaDate, direction * 7);
      else state.agendaDate = addMonths(state.agendaDate, direction);
      render();
      break;
    }
    case 'agenda-today': state.agendaDate = agendaSnapVisible(TODAY, 1); render(); break;
    case 'agenda-view':
      state.agendaView = dataset.view;
      if (state.agendaView === 'dia' || state.agendaView === 'mes') state.agendaDate = agendaSnapVisible(state.agendaDate, 1);
      render();
      break;
    case 'agenda-toggle-sunday': {
      state.settings.hideSunday = !state.settings.hideSunday;
      if ((state.agendaView === 'dia' || state.agendaView === 'mes') && agendaHiddenWeekdays().has(parseISO(state.agendaDate).getDay())) {
        state.agendaDate = agendaSnapVisible(state.agendaDate, 1);
      }
      savePrefs();
      render(true);
      toast(state.settings.hideSunday
        ? 'Domingo oculto na agenda.'
        : 'Domingo de volta na agenda.');
      break;
    }
    case 'agenda-toggle-saturday': {
      state.settings.hideSaturday = !state.settings.hideSaturday;
      if ((state.agendaView === 'dia' || state.agendaView === 'mes') && agendaHiddenWeekdays().has(parseISO(state.agendaDate).getDay())) {
        state.agendaDate = agendaSnapVisible(state.agendaDate, 1);
      }
      savePrefs();
      render(true);
      toast(state.settings.hideSaturday
        ? 'Sábado oculto na agenda.'
        : 'Sábado de volta na agenda.');
      break;
    }
    case 'agenda-day': state.agendaDate = dataset.date; render(true); break;
    case 'agenda-exception-add':
      showModal({
        title: 'Nova exceção na agenda',
        subtitle: 'Feriado, férias, reunião ou outro evento que muda o atendimento.',
        size: 'modal-sm',
        body: `<div class="stack">
          <label class="field"><span>Data</span><input class="input input-block" type="date" id="exception-date" value="${TODAY}"></label>
          <label class="field"><span>Motivo</span><input class="input input-block" type="text" id="exception-title" placeholder="Ex.: Feriado municipal"></label>
          <label class="field"><span>Efeito na agenda</span><input class="input input-block" type="text" id="exception-detail" placeholder="Ex.: Sem atendimento na unidade"></label>
          <div class="field-hint">A exceção aparece no painel da agenda e é usada para avisar sobre o dia. Não apaga compromissos já marcados.</div>
        </div>`,
        foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
          <button class="btn btn-primary" data-action="agenda-exception-save" type="button">${icon('save')}Salvar exceção</button>`
      });
      break;
    case 'agenda-exception-save': {
      const date = (document.getElementById('exception-date') || {}).value || '';
      const title = ((document.getElementById('exception-title') || {}).value || '').trim();
      const detail = ((document.getElementById('exception-detail') || {}).value || '').trim();
      if (!date || !title) {
        toast('Informe a data e o motivo da exceção.', 'error');
        break;
      }
      AGENDA_EXCEPTIONS.push({ date, title, detail: detail || 'Atendimento alterado' });
      AGENDA_EXCEPTIONS.sort((a, b) => a.date.localeCompare(b.date));
      addLog('Maycon Marques dos Reis Mello', `Adicionou a exceção ${title} em ${fmtDate(date)}`, 'Agenda');
      closeModal();
      render(true);
      toast(`Exceção adicionada em ${fmtDate(date)}.`);
      break;
    }
    case 'agenda-exception-remove': {
      const index = Number(dataset.index);
      const item = AGENDA_EXCEPTIONS[index];
      if (!item) break;
      AGENDA_EXCEPTIONS.splice(index, 1);
      addLog('Maycon Marques dos Reis Mello', `Removeu a exceção ${item.title} de ${fmtDate(item.date)}`, 'Agenda');
      render(true);
      toast(`Exceção de ${fmtDate(item.date)} removida.`);
      break;
    }
    case 'agenda-pro-toggle': {
      const name = dataset.pro;
      const current = Array.isArray(state.agendaProfessionals) ? state.agendaProfessionals : [];
      const key = normalize(name);
      const already = current.find(item => normalize(item) === key);
      state.agendaProfessionals = already ? current.filter(item => normalize(item) !== key) : [...current.filter(item => normalize(item) !== key), name];
      render(true);
      break;
    }
    case 'siss-pros-toggle': state.sissProsOpen = !state.sissProsOpen; render(true); break;
    case 'agenda-siss-preview':
      state.agendaSissPreview = !state.agendaSissPreview;
      if (state.agendaSissPreview) {
        const previewDates = typeof sissAgendaEvents === 'function'
          ? sissAgendaEvents().map(event => event.date).sort()
          : [];
        const anchor = previewDates[0] || TODAY;
        const weekStart = mondayOf(anchor);
        const weekEnd = addDays(weekStart, 6);
        state.agendaView = 'semana';
        if (state.agendaDate < weekStart || state.agendaDate > weekEnd) state.agendaDate = anchor;
      }
      render(true);
      break;
    case 'agenda-pro-clear': state.agendaProfessionals = []; render(true); break;
    case 'agenda-pro-all': state.agendaProfessionals = agendaProfessionalList().map(pro => pro.name); render(true); break;
    case 'agenda-pro-suggest': {
      const allowed = new Set(agendaProfessionalList().map(pro => pro.name));
      const real = agendaRealProfessionals().map(pro => pro.name);
      const pool = real.length ? real : agendaSuggestedProfessionals();
      const suggested = pool.filter(name => allowed.has(name));
      if (!suggested.length) {
        toast('Nenhum profissional com agendamento nos 30 dias antes ou depois de hoje.', 'error');
        break;
      }
      state.agendaProfessionals = suggested;
      render(true);
      toast(`${suggested.length} ${suggested.length === 1 ? 'profissional marcado' : 'profissionais marcados'} com agenda entre ${agendaActiveWindowLabel()}.`);
      break;
    }
    case 'siss-sync': {
      openSissImport();
      break;
    }

    case 'registry-filter': {
      const value = dataset.filter;
      const filters = Array.isArray(state.registryFilters) ? state.registryFilters.slice() : [];
      const index = filters.indexOf(value);
      if (index >= 0) filters.splice(index, 1);
      else filters.push(value);
      state.registryFilters = filters;
      state.registryLimit = 40;
      render(true);
      break;
    }
    case 'registry-clear': state.registryQuery = ''; state.registryFilter = 'todos'; state.registryFilters = []; state.registryMicro = ''; state.registryArea = ''; state.registryLimit = 40; render(true); break;
    case 'registry-more': {
      const step = state.largeBase ? 40 : 60;
      state.registryLimit = (Number(state.registryLimit) || step) + step;
      render(true);
      break;
    }
    case 'large-base-toggle': requestLargeBase(dataset.value === 'grande'); break;
    case 'record-tab': state.recordTab = dataset.tab; render(true); break;
    case 'patient-cal-prev': state.patientCalMonth = addMonths(state.patientCalMonth || startOfMonth(TODAY), -1); render(true); break;
    case 'patient-cal-next': state.patientCalMonth = addMonths(state.patientCalMonth || startOfMonth(TODAY), 1); render(true); break;
    case 'visit-address':
      if (typeof openVisitAddressModal === 'function') openVisitAddressModal(dataset.address);
      break;
    case 'visit-photo-pick': {
      const input = document.querySelector('[data-visit-photo-input]');
      if (input) input.click();
      break;
    }
    case 'visit-photo-paste':
      if (typeof visitPhotoPaste === 'function') visitPhotoPaste();
      break;
    case 'visit-photo-delete': {
      const modal = document.querySelector('[data-visit-photo-modal]');
      const group = modal && typeof visitAddressGroups === 'function'
        ? visitAddressGroups().find(item => item.key === modal.dataset.addressKey)
        : null;
      if (group && typeof visitPhotoDelete === 'function') visitPhotoDelete(group);
      break;
    }
    case 'visit-resident':
      closeModal();
      if (dataset.patient) navigate('cadastros', { patientId: dataset.patient, recordTab: 'calendario' });
      break;
    case 'visit-outcome': {
      const ids = String(dataset.visits || dataset.visit || '').split(',').filter(Boolean);
      /* O mesmo botão desmarca: permite corrigir um toque errado sem ter de
         escolher o resultado oposto. */
      const togglingOff = ids.every(id => state.visitOutcomes[id] === dataset.outcome);
      ids.forEach(id => {
        if (togglingOff) delete state.visitOutcomes[id];
        else state.visitOutcomes[id] = dataset.outcome;
      });
      savePrefs();
      render(true);
      break;
    }
    case 'visit-scope': {
      const order = typeof visitScopeOrder === 'function'
        ? visitScopeOrder()
        : ['microarea', 'area', 'unidade'];
      const current = typeof visitScope === 'function' ? visitScope() : state.visitScope;
      const next = order[(order.indexOf(current) + 1) % order.length];
      state.visitScope = next;
      state.visitStreet = 'todas';
      state.visitSelection = [];
      state.visitPage = 1;
      render(true);
      toast(`Mostrando endereços por ${VISIT_SCOPE_LABELS[next].toLowerCase()}.`);
      break;
    }
    case 'visit-help': openVisitsHelp(); break;
    case 'visit-save-day': {
      const groups = visitAddressGroups();
      if (!groups.length) {
        toast('Nenhum endereço neste dia para salvar.', 'error');
        break;
      }
      if (!state.savedVisitDays.includes(state.visitDate)) state.savedVisitDays.push(state.visitDate);
      state.savedVisitDays.sort().reverse();
      savePrefs();
      const counts = visitDayCounts(state.visitDate);
      addLog('Maycon Marques dos Reis Mello', `Salvou o dia ${fmtDate(state.visitDate)} com ${counts.addresses} endereços`, 'Visitas');
      render(true);
      toast(`Dia ${fmtDate(state.visitDate)} salvo: ${counts.addresses} endereço${counts.addresses === 1 ? '' : 's'}, ${counts.done} realizada${counts.done === 1 ? '' : 's'} e ${counts.missed} não realizada${counts.missed === 1 ? '' : 's'}.`);
      break;
    }
    case 'visit-day-prev': {
      /* Um dia de cada vez, mesmo quando não há endereço salvo no meio.
         Antes o botão pulava para a data anterior com visita, escondendo dias. */
      const previous = addDays(state.visitDate, -1);
      if (previous) { state.visitDate = previous; state.visitSelection = []; state.visitStreet = 'todas'; state.visitPage = 1; render(true); }
      break;
    }
    case 'visit-day-next': {
      const next = addDays(state.visitDate, 1);
      if (next && next <= TODAY) { state.visitDate = next; state.visitSelection = []; state.visitStreet = 'todas'; state.visitPage = 1; render(true); }
      break;
    }
    case 'visit-page-prev':
      state.visitPage = Math.max(1, (Number(state.visitPage) || 1) - 1);
      render(true);
      break;
    case 'visit-page-next':
      state.visitPage = Math.min(visibleVisitPageCount(), (Number(state.visitPage) || 1) + 1);
      render(true);
      break;
    case 'visit-day-today':
      state.visitDate = TODAY; state.visitSelection = []; state.visitStreet = 'todas'; state.visitPage = 1; render(true);
      break;
    case 'visit-day-open':
      state.visitDate = dataset.date; state.visitSelection = []; state.visitStreet = 'todas'; state.visitPage = 1; render(true);
      break;
    case 'visit-day-open-selected': {
      const [date] = savedDaySelected();
      if (!date) { toast('Selecione um dia salvo para abrir.', 'error'); break; }
      state.visitDate = date; state.visitSelection = []; state.visitStreet = 'todas'; state.visitPage = 1; render(true);
      break;
    }
    case 'visit-day-delete-selected': {
      const dates = savedDaySelected();
      if (!dates.length) { toast('Selecione pelo menos um dia salvo para excluir.', 'error'); break; }
      const sentAny = dates.filter(date => {
        const sent = state.visitSent[date] || {};
        return Boolean(sent.siss || sent.arboviroses);
      });
      showModal({
        title: dates.length === 1 ? 'Excluir dia salvo' : `Excluir ${dates.length} dias salvos`,
        subtitle: dates.slice().sort().map(fmtDate).join(' • '),
        size: 'modal-sm',
        body: `<div class="stack">
          <p class="small muted">Excluir remove a marcação de realizada/não realizada dos endereços desses dias e tira os dias da lista de envio. Os endereços continuam no território.</p>
          ${sentAny.length ? `<div class="integration-settings-note">${icon('alert-circle')}<span><strong>${sentAny.length === 1 ? 'Um destes dias já foi enviado' : 'Alguns destes dias já foram enviados'}.</strong> O comprovante que já está no SISS ou nas Arboviroses não é apagado por aqui.</span></div>` : ''}
        </div>`,
        foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
          <button class="btn btn-primary" data-action="visit-days-delete-confirm" data-dates="${esc(dates.join(','))}" type="button">${icon('trash')}${dates.length === 1 ? 'Excluir o dia' : `Excluir ${dates.length} dias`}</button>`
      });
      break;
    }
    case 'visit-days-delete-confirm': {
      const dates = String(dataset.dates || '').split(',').filter(Boolean);
      dates.forEach(date => {
        state.savedVisitDays = state.savedVisitDays.filter(item => item !== date);
        delete state.visitSent[date];
        dayVisits(date).forEach(visit => { delete state.visitOutcomes[visit.id]; });
      });
      state.savedDaySelection = savedDaySelected();
      state.visitSelection = [];
      savePrefs();
      addLog('Maycon Marques dos Reis Mello', dates.length === 1 ? `Excluiu o dia salvo ${fmtDate(dates[0])}` : `Excluiu ${dates.length} dias salvos`, 'Visitas');
      closeModal();
      render(true);
      toast(dates.length === 1 ? `Dia ${fmtDate(dates[0])} excluído da lista de envio.` : `${dates.length} dias excluídos da lista de envio.`);
      break;
    }
    case 'visit-day-delete': {
      const date = dataset.date;
      const sent = state.visitSent[date] || {};
      const alreadySent = Boolean(sent.siss || sent.arboviroses);
      showModal({
        title: 'Excluir dia salvo',
        subtitle: fmtDate(date),
        size: 'modal-sm',
        body: `<div class="stack">
          <p class="small muted">Excluir o dia remove a marcação de realizada/não realizada dos endereços desse dia e tira o dia da lista de envio. Os endereços continuam no território.</p>
          ${alreadySent ? `<div class="integration-settings-note">${icon('alert-circle')}<span><strong>Este dia já foi enviado.</strong> O comprovante que já está no SISS ou nas Arboviroses não é apagado por aqui.</span></div>` : ''}
        </div>`,
        foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
          <button class="btn btn-primary" data-action="visit-day-delete-confirm" data-date="${esc(date)}" type="button">${icon('trash')}Excluir o dia</button>`
      });
      break;
    }
    case 'visit-day-delete-confirm': {
      const date = dataset.date;
      state.savedVisitDays = state.savedVisitDays.filter(item => item !== date);
      delete state.visitSent[date];
      dayVisits(date).forEach(visit => { delete state.visitOutcomes[visit.id]; });
      state.visitSelection = [];
      savePrefs();
      addLog('Maycon Marques dos Reis Mello', `Excluiu o dia salvo ${fmtDate(date)}`, 'Visitas');
      closeModal();
      render(true);
      toast(`Dia ${fmtDate(date)} excluído da lista de envio.`);
      break;
    }
    case 'visits-select-all':
      state.visitSelection = visibleVisitGroups().flatMap(group => group.visits.map(visit => visit.id));
      render(true);
      toast(`${visibleVisitGroups().length} endereços selecionados. Marque realizada ou não realizada.`);
      break;
    case 'visits-select-none':
      state.visitSelection = [];
      render(true);
      break;
    case 'visit-send': startVisitSend(dataset.channel || 'siss'); break;
    case 'visit-send-days': {
      const channel = dataset.channel || 'siss';
      const dates = savedDaySelected();
      if (!dates.length) {
        toast('Selecione pelo menos um dia salvo antes de enviar.', 'error');
        break;
      }
      const visits = dates.flatMap(date => dayVisits(date));
      const markedVisits = visits.filter(visit => ['realizada', 'nao'].includes(visitOutcome(visit)));
      if (!markedVisits.length) {
        toast('Nenhum endereço desses dias está marcado como realizado ou não realizado.', 'error');
        break;
      }
      /* Envia o que está marcado; endereço sem marcação não entra no plano. */
      state.visitSelection = markedVisits.map(visit => visit.id);
      startVisitSend(channel);
      break;
    }
    case 'lanc-show': sissLancamentoShow(); break;
    case 'lanc-stop': sissLancamentoStop(); break;
    case 'lanc-resume': sissLancamentoResume(); break;
    case 'visit-start': closeModal(); openVisitDrawer(dataset.visit); break;
    case 'visit-record': openVisitRecord(dataset.visit); break;
    case 'visit-miss': {
      const visit = VISITS.find(item => item.id === dataset.visit);
      if (!visit) return;
      const patient = patientById(visit.patientId);
      visit.status = 'ausente';
      visit.completedAt = timeNow();
      visit.reason = 'Pessoa não estava em casa no momento da visita.';
      if (patient) {
        patient.history.unshift({ date: TODAY, title: 'Visita não realizada', detail: 'Pessoa ausente • visita permanece na fila de acompanhamento', tone: 'alert' });
      }
      addLog('Maycon Marques dos Reis Mello', `Registrou ausência na visita de ${patient ? patient.name : 'uma pessoa'}`, 'Visitas');
      closeDrawer();
      closeModal();
      render(true);
      toast('Ausência registrada. A visita continua na fila para reagendamento.');
      break;
    }
    case 'visit-reschedule': {
      const visit = VISITS.find(item => item.id === dataset.visit);
      if (!visit) return;
      closeDrawer();
      closeModal();
      openSchedule({ patientId: visit.patientId, visitId: visit.id, type: 'visita', date: addDays(TODAY, 1), start: visit.time, notes: visit.reason });
      break;
    }
    case 'sync-now':
      addLog('Sistema', 'Sincronização local concluída', 'Dados');
      toast('Tudo sincronizado com este computador.');
      break;

    case 'new-group': openGroupForm(); break;
    case 'group-edit': openGroupForm(dataset.group); break;
    case 'group-care-back': state.groupFocus = ''; render(); break;
    case 'group-care-tab': state.groupCareTab = dataset.tab || 'pessoas'; render(true); break;
    case 'group-care-pdf': {
      const careGroup = groupById(dataset.group);
      if (careGroup) openGroupCarePdf(careGroup, dataset.scope || 'all');
      break;
    }
    case 'group-care-print-sheet': {
      const careGroup = groupById(dataset.group);
      if (careGroup) openGroupCarePrint(careGroup, dataset.print === 'agenda' ? 'agenda' : 'expectativas');
      break;
    }
    case 'care-person': {
      openCarePerson(dataset.patient, dataset.group);
      break;
    }
    case 'care-anchor-reset': {
      const patientId = dataset.patient || '';
      if (!patientId) return;
      const record = careRecord(patientId, true);
      const old = record.mesversarioAnchor || '';
      delete record.mesversarioAnchor;
      if (old && record.mesversarioDecisions && record.mesversarioDecisions[old] && record.mesversarioDecisions[old].choice === 'mudar') {
        delete record.mesversarioDecisions[old];
      }
      record.updatedAt = new Date().toISOString();
      savePrefs();
      closeModal();
      render(true);
      toast('Mesversário voltou a seguir a primeira consulta.');
      break;
    }
    case 'care-decision': {
      const patientId = dataset.patient || '';
      const entryDate = dataset.date || '';
      const choice = dataset.choice === 'mudar' ? 'mudar' : 'isolado';
      if (!patientId || !entryDate) return;
      const record = careRecord(patientId, true);
      if (!record.mesversarioDecisions || typeof record.mesversarioDecisions !== 'object') record.mesversarioDecisions = {};
      record.mesversarioDecisions[entryDate] = {
        choice,
        date: entryDate,
        group: dataset.group || '',
        at: stampNow()
      };
      if (choice === 'mudar') record.mesversarioAnchor = entryDate;
      record.updatedAt = new Date().toISOString();
      savePrefs();
      render(true);
      addLog('Maycon Marques dos Reis Mello',
        choice === 'mudar'
          ? `Mudou o mesversário a partir de ${fmtDate(entryDate)}`
          : `Marcou a consulta de ${fmtDate(entryDate)} como evento isolado`,
        'Grupos');
      toast(choice === 'mudar'
        ? 'Mesversário alterado a partir desta consulta.'
        : 'Consulta marcada como evento isolado. O mesversário foi mantido.');
      break;
    }
    case 'care-note-chip': {
      const field = document.querySelector('#care-person-form [name="note"]');
      if (field) {
        const chip = dataset.chip || '';
        field.value = field.value ? `${field.value.replace(/;\s*$/, '')}; ${chip}` : chip;
        field.focus();
      }
      break;
    }
    case 'group-care-print': {
      /* window.print() não abre a impressão dentro do WebView2. A folha
         pronta vai para o mesmo iframe oculto usado pelos relatórios. */
      const sheet = document.getElementById('group-pdf-sheet');
      if (!sheet || typeof printHtmlDocument !== 'function') { window.print(); break; }
      const title = (sheet.querySelector('h1') || {}).textContent || 'Caderno de Cuidado';
      const css = new URL('styles.css', location.href).href;
      const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">
        <title>${esc(title)} — Jaci</title>
        <link rel="stylesheet" href="${css}">
        <style>
          @page { margin: 14mm; }
          body { background: #fff; color: #22302a; margin: 0; font-family: "Segoe UI", Arial, sans-serif; }
          .group-pdf-sheet { border: 0; border-radius: 0; padding: 0; background: #fff; }
          .group-pdf-sheet .table { width: 100%; border-collapse: collapse; }
          .group-pdf-sheet .table th, .group-pdf-sheet .table td { border-bottom: 1px solid #e2ded3; padding: 5px 6px; }
        </style></head><body>${sheet.outerHTML}</body></html>`;
      printHtmlDocument(title, html);
      break;
    }
    case 'care-schedule': {
      const careGroup = groupById(dataset.group);
      if (!careGroup) return;
      const person = (careGroup.carePeople || []).find(item => item.name === dataset.person);
      const linked = person && person.patientId ? patientById(person.patientId) : null;
      const isDomicile = groupCareKind(careGroup) === 'domicilio';
      const fallbackPros = typeof careAreaProfessionals === 'function' ? careAreaProfessionals() : [];
      const fallbackPro = isDomicile
        ? (fallbackPros.find(item => /enferm/i.test(item.role)) || fallbackPros[0] || {}).name
        : (fallbackPros.find(item => /m[eé]dic/i.test(item.role)) || fallbackPros[0] || {}).name;
      const professional = (person && person.nextProfessional && person.nextProfessional !== '—' && person.nextProfessional !== '-')
        ? person.nextProfessional
        : ((ensureGroupRules(careGroup).professionals || [])[0]?.name || fallbackPro || '');
      closeModal();
      openSchedule({
        patientId: linked ? linked.id : '',
        type: isDomicile ? 'visita' : 'consulta',
        title: `${isDomicile ? 'Visita domiciliar' : 'Consulta'} — ${dataset.person}`,
        date: dataset.date || addDays(TODAY, 1),
        start: isDomicile ? '09:00' : '14:00',
        professional,
        place: isDomicile ? 'Domicílio' : 'Sala 3',
        notes: person ? person.detail : ''
      });
      break;
    }
    case 'domicilio-assess': openDomicilioAssessment(dataset.patient); break;
    case 'domicilio-sheet': printDomicilioSheet(dataset.assess); break;
    case 'domicilio-questionnaire': printDomicilioQuestionnaire(); break;
    case 'domicilio-panel': printDomicilioPanel(groupById(dataset.group)); break;
    case 'domicilio-route': printDomicilioRoute(groupById(dataset.group)); break;
    case 'domicilio-plan': openDomicilioPlan(dataset.patient); break;
    case 'domicilio-mark': openDomicilioMark(dataset.patient, dataset.plan, dataset.date, dataset.outcome); break;
    case 'domicilio-lock': openDomicilioLock(dataset.patient, dataset.date); break;
    case 'domicilio-unblock': domicilioUnblockDate(dataset.date); break;
    case 'group-place-add': {
      const form = document.getElementById('group-form');
      const input = form ? form.querySelector('[name="newPlace"]') : null;
      const select = form ? form.querySelector('[name="place"]') : null;
      const value = input ? input.value.trim() : '';
      if (!value) { toast('Escreva o nome do novo local.', 'error'); return; }
      if (!state.places.some(item => normalize(item) === normalize(value))) {
        state.places.push(value);
        savePrefs();
      }
      if (select) {
        if (![...select.options].some(option => option.value === value)) {
          const option = document.createElement('option');
          option.value = value;
          option.textContent = value;
          select.appendChild(option);
        }
        select.value = value;
      }
      if (input) input.value = '';
      toast(`Local “${value}” cadastrado e selecionado.`);
      break;
    }
    case 'group-attendance': {
      const group = groupById(dataset.group);
      if (!group) return;
      const date = dataset.date || (selectedGroupMeeting(group) || {}).date || TODAY;
      const meeting = groupMeetingEnsure(group, date);
      const name = dataset.name;
      let undone = false;
      if (meeting.attendance[name] === dataset.value) {
        delete meeting.attendance[name];
        undone = true;
        toast(`${name}: marcação desfeita.`);
      } else {
        meeting.attendance[name] = dataset.value;
        toast(`${name}: ${dataset.value === 'presente' ? 'presente' : 'falta'} registrada em ${fmtDate(date)}.`);
      }
      group.lastMeetingDate = groupMeetings(group)[0] ? groupMeetings(group)[0].date : date;
      group.attendance = (groupMeetingByDate(group, group.lastMeetingDate) || meeting).attendance;
      addLog('Maycon Marques dos Reis Mello', `${undone ? 'Desfez a marcação' : 'Registrou ' + (dataset.value === 'presente' ? 'presença' : 'falta')} de ${name} no grupo ${group.name} (${fmtDate(date)})`, 'Grupos');
      if (state.groupFocus === group.id && document.getElementById('group-common-attendance-section')) {
        groupCommonApplyAttendance(group, date, name, meeting.attendance[name] || '');
      } else {
        openGroupDrawer(group.id);
      }
      break;
    }
    case 'group-common-print-history': {
      const group = groupById(dataset.group);
      if (group) groupCommonPrintHistory(group);
      break;
    }
    case 'group-meeting-add': openGroupMeetingForm(dataset.group); break;
    case 'group-members-toggle':
      if (typeof groupMembersToggle === 'function') groupMembersToggle(document.querySelector('[data-action="group-members-toggle"]'));
      break;
    case 'group-member-scope':
      if (typeof groupMembersCycleScope === 'function') groupMembersCycleScope(element);
      break;
    case 'group-delete': {
      const group = groupById(dataset.group);
      if (!group) break;
      const special = typeof isSpecialGroupId === 'function' && isSpecialGroupId(group.id);
      showModal({
        title: special ? 'Arquivar grupo' : 'Excluir grupo',
        subtitle: group.name,
        size: 'modal-sm',
        body: `<div class="stack">
          <p class="small muted">O grupo sai da lista e deixa de aparecer na Agenda e nos seletores. As pessoas continuam nos cadastros do SISS, com as fichas e o histórico individual preservados.</p>
          ${special
            ? `<div class="integration-settings-note">${icon('archive')}<span><strong>Arquivar mantém tudo.</strong> As regras do Caderno de Cuidado ou do Visita em Dia e a lista de pessoas ficam guardadas. Para voltar, use os botões de reativação no formulário de grupo.</span></div>`
            : `<div class="integration-settings-note">${icon('info')}<span>Este grupo foi criado pela equipe. Ao excluir, ele não volta sozinho.</span></div>`}
          ${group.careMode === 'coletivo' ? `<div class="integration-settings-note">${icon('info')}<span><strong>${groupMeetings(group).length} encontro${groupMeetings(group).length === 1 ? '' : 's'} registrado${groupMeetings(group).length === 1 ? '' : 's'}</strong> e as presenças deste grupo serão removidos.</span></div>` : ''}
        </div>`,
        foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
          <button class="btn btn-primary" data-action="group-delete-confirm" data-group="${group.id}" type="button">${icon(special ? 'archive' : 'trash')}${special ? 'Arquivar grupo' : 'Excluir grupo'}</button>`
      });
      break;
    }
    case 'group-delete-confirm': {
      const group = groupById(dataset.group);
      if (!group) { closeModal(); break; }
      const special = typeof isSpecialGroupId === 'function' && isSpecialGroupId(group.id);
      const index = GROUPS.indexOf(group);
      if (index >= 0) GROUPS.splice(index, 1);
      /* Toda exclusão é lembrada: nenhum grupo volta sozinho ao reabrir. */
      if (!Array.isArray(state.deletedGroups)) state.deletedGroups = [];
      if (!state.deletedGroups.includes(group.id)) state.deletedGroups.push(group.id);
      if (special) {
        /* As regras e a lista de Gestantes, Bebês e Domiciliados ficam em
           state.careGroups mesmo com o grupo fora da lista. */
        ensureGroupRules(group);
        if (!state.careGroups || typeof state.careGroups !== 'object') state.careGroups = {};
        state.careGroups[group.id] = {
          rules: JSON.parse(JSON.stringify(group.rules || {})),
          memberIds: (group.memberIds || []).slice()
        };
      } else {
        if (state.careGroups && state.careGroups[group.id]) delete state.careGroups[group.id];
        if (typeof forgetCustomGroup === 'function') forgetCustomGroup(group.id);
      }
      if (state.groupMeetingDates && state.groupMeetingDates[group.id]) delete state.groupMeetingDates[group.id];
      if (state.groupFocus === group.id) state.groupFocus = '';
      state.threadId = '';
      savePrefs();
      addLog('Maycon Marques dos Reis Mello', `${special ? 'Arquivou' : 'Excluiu'} o grupo ${group.name}`, 'Grupos');
      closeModal();
      closeDrawer();
      render(true);
      toast(special
        ? `Grupo “${group.name}” arquivado. As regras e a lista ficam guardadas para reativar depois.`
        : `Grupo “${group.name}” excluído.`);
      break;
    }
    case 'group-restore': {
      const id = dataset.group;
      const seed = typeof groupSeedById === 'function' ? groupSeedById(id) : null;
      if (typeof restoreSpecialGroup !== 'function' || !restoreSpecialGroup(id)) {
        toast('Não foi possível restaurar este grupo.', 'error');
        break;
      }
      closeModal();
      state.groupFocus = '';
      navigate('grupos');
      toast(`Grupo “${seed ? seed.name : id}” reativado com as regras guardadas.`);
      break;
    }
    case 'group-message':
      if (typeof waOpenGroupMessage === 'function') waOpenGroupMessage(dataset.group);
      else openCampaign({ groupId: dataset.group });
      break;
    case 'group-new-meeting': {
      const group = groupById(dataset.group);
      if (!group) return;
      closeDrawer();
      openSchedule({ type: 'grupo', title: `Encontro — ${group.name}`, date: group.nextDate, start: group.nextTime, place: group.place, professional: 'Paula Nogueira', notes: group.description });
      break;
    }
    case 'new-campaign': openCampaign({}); break;
    case 'new-template': openTemplateForm(); break;
    case 'template-use': openCampaign({ templateId: dataset.templateId, text: dataset.template }); break;
    case 'template-edit': openTemplateForm(dataset.templateId); break;
    case 'template-insert': {
      const scope = element.closest('.subcard, .card, .modal, .drawer') || document;
      const area = scope.querySelector('textarea');
      if (!area) {
        toast('Abra uma conversa para usar o modelo.');
        return;
      }
      const text = dataset.template || '';
      const start = area.selectionStart || area.value.length;
      const end = area.selectionEnd || area.value.length;
      area.value = `${area.value.slice(0, start)}${text}${area.value.slice(end)}`;
      area.focus();
      area.selectionStart = area.selectionEnd = start + text.length;
      break;
    }
    case 'comms-tab': closeModal(); navigate('avisos', { commsTab: dataset.tab }); break;
    case 'thread-select': {
      state.threadId = dataset.thread;
      const thread = threadById(state.threadId);
      if (thread) thread.unread = 0;
      render(true);
      break;
    }
    case 'campaign-draft': {
      const form = document.getElementById('campaign-form');
      if (form) saveCampaignFromForm(form, 'rascunho');
      break;
    }
    case 'campaign-duplicate': {
      const campaign = CAMPAIGNS.find(item => item.id === dataset.campaign);
      const template = campaign ? TEMPLATES.find(item => item.title === campaign.template) : null;
      openCampaign({ title: campaign ? `${campaign.title} (cópia)` : '', text: template ? template.text : '' });
      break;
    }
    case 'campaign-send-now': {
      const campaign = CAMPAIGNS.find(item => item.id === dataset.campaign);
      if (campaign) {
        campaign.status = 'enviando';
        campaign.detail = 'Enviando agora';
        addLog('Maycon Marques dos Reis Mello', `Iniciou o envio da campanha ${campaign.title}`, 'Avisos');
      }
      closeModal();
      render(true);
      toast('Envio iniciado. Acompanhe o progresso na lista.');
      break;
    }

    case 'settings-tab': closeModal(); navigate('config', { settingsTab: dataset.tab }); break;
    case 'theme-set': state.theme = dataset.theme; applyPrefs(); savePrefs(); render(true); break;
    case 'font-set':
      state.font = dataset.font;
      applyPrefs();
      savePrefs();
      document.querySelectorAll('[data-action="font-set"]').forEach(button => {
        button.classList.toggle('is-active', button.dataset.font === state.font);
      });
      break;
    case 'typeface-set':
      state.typeface = dataset.typeface;
      applyPrefs();
      savePrefs();
      document.querySelectorAll('[data-action="typeface-set"]').forEach(button => {
        button.classList.toggle('is-active', button.dataset.typeface === state.typeface);
      });
      break;
    case 'palette-set': state.palette = dataset.palette; applyPrefs(); savePrefs(); render(true); break;
    case 'moon-style-set': state.moonStyle = dataset.moonStyle; state.moonStyleChosen = true; applyPrefs(); savePrefs(); if (typeof renderBrandMoon === 'function') renderBrandMoon(); render(true); break;
    case 'brand-icon-set': state.brandIcon = dataset.brandIcon; applyPrefs(); savePrefs(); render(true); break;
    case 'agenda-rules-reset':
      Object.keys(PERIOD_RULE_DEFAULTS).forEach(key => { state.settings[key] = PERIOD_RULE_DEFAULTS[key]; });
      state.settings['siss-window-pending'] = null;
      if (typeof sissApplyPeriodRules === 'function') sissApplyPeriodRules();
      savePrefs();
      render(true);
      toast('Regras de período restauradas para o padrão.');
      break;
    case 'edit-member': openMemberForm(dataset.member); break;
    case 'add-member': openMemberForm(); break;
    case 'remove-member': {
      const member = TEAM.find(item => item.id === dataset.member);
      if (!member) break;
      if (TEAM.length <= 1) {
        toast('A equipe precisa de pelo menos um profissional. Adicione outro antes de excluir.', 'error');
        break;
      }
      const linked = EVENTS.filter(event => event.professional === member.name).length;
      showModal({
        title: 'Excluir profissional',
        subtitle: member.name,
        size: 'modal-sm',
        body: `<div class="stack">
          <p class="small muted">O profissional sai da equipe e deixa de aparecer nas listas, na agenda e nos seletores. Os registros e o histórico que já citam esse nome são preservados.</p>
          ${linked ? `<div class="integration-settings-note">${icon('calendar')}<span><strong>${linked} compromisso${linked === 1 ? '' : 's'} na agenda</strong> continuam no histórico com o nome atual.</span></div>` : ''}
        </div>`,
        foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
          <button class="btn btn-primary" data-action="remove-member-confirm" data-member="${esc(member.id)}" type="button">${icon('trash')}Excluir profissional</button>`
      });
      break;
    }
    case 'remove-member-confirm': {
      const member = TEAM.find(item => item.id === dataset.member);
      if (!member) { closeModal(); break; }
      const index = TEAM.indexOf(member);
      if (index >= 0) TEAM.splice(index, 1);
      state.agendaProfessionals = state.agendaProfessionals.filter(name => normalize(name) !== normalize(member.name));
      state.removedProfessionals = [...new Set([...(state.removedProfessionals || []), member.name])];
      savePrefs();
      addLog('Maycon Marques dos Reis Mello', `Excluiu o profissional ${member.name} da equipe`, 'Configurações');
      closeModal();
      render(true);
      toast(`${member.name} saiu da equipe.`);
      break;
    }
    case 'unit-hours-edit': openUnitHours(); break;
    case 'comms-window-edit': openCommsWindow(); break;
    case 'change-password': openPasswordModal(); break;
    case 'remove-password': openPasswordModal(); break;
    case 'password-remove': removeLockPassword(); break;
    case 'backup-now': openBackup(); break;
    case 'backup-run': runBackup(); break;
    case 'export-data': exportAllData(); break;
    case 'import-data': triggerDataImport(); break;
    case 'export-log': exportLog(); break;
    case 'reset-demo': openResetConfirm(); break;
    case 'reset-confirm': {
      jaciResetLocalData();
      break;
    }
    case 'export-management': exportManagement(); break;
    case 'dimensionamento': navigate('dimensionamento'); break;
    case 'dimensionamento-review':
      if (typeof dimRegisterReview === 'function') dimRegisterReview();
      break;
    case 'territory': openTerritory(); break;
    case 'territory-import': territoryImportTrigger(); break;
    case 'territory-import-apply': territoryApplyPending(); break;
    case 'territory-row-add': openTerritoryRow(''); break;
    case 'territory-row-edit': openTerritoryRow(dataset.row); break;
    case 'territory-row-delete': deleteTerritoryRow(dataset.row); break;
    case 'territory-clear': territoryClear(); break;
    case 'territory-clear-confirm': territoryClearConfirm(); break;
    case 'territory-export': territoryExport(); break;
    case 'territory-aliases': openStreetAliases(); break;
    case 'street-alias-add': openStreetAlias(''); break;
    case 'street-alias-edit': openStreetAlias(dataset.alias); break;
    case 'street-alias-delete': streetAliasDelete(dataset.alias); break;
    case 'street-alias-reset': {
      state.streetAliases = [];
      savePrefs();
      applyStreetAliases();
      closeModal();
      openStreetAliases();
      toast('Padronização padrão restaurada.');
      break;
    }

    case 'event-confirm': {
      const event = EVENTS.find(item => item.id === dataset.event);
      if (event) {
        event.status = 'confirmado';
        addLog('Maycon Marques dos Reis Mello', `Confirmou presença em ${event.title}`, 'Agenda');
      }
      closeModal();
      render(true);
      toast('Presença confirmada.');
      break;
    }
    case 'event-miss': {
      const event = EVENTS.find(item => item.id === dataset.event);
      if (event) {
        event.status = 'falta';
        addLog('Maycon Marques dos Reis Mello', `Registrou falta em ${event.title}`, 'Agenda');
      }
      closeModal();
      render(true);
      toast('Falta registrada. A busca ativa foi sugerida.');
      break;
    }
    case 'event-reschedule': {
      const event = EVENTS.find(item => item.id === dataset.event);
      if (!event) return;
      closeModal();
      rescheduleEventId = event.id;
      openSchedule({ patientId: event.patientId || '', type: event.type, date: event.date, start: event.start, end: event.end, professional: event.professional, place: event.place, title: event.title });
      break;
    }
    case 'event-patient':
      closeModal();
      closeDrawer();
      navigate('cadastros', { patientId: dataset.patient, recordTab: 'calendario' });
      break;

    case 'report-print': {
      const report = REPORTS.find(item => item.id === dataset.report);
      if (report) printReport(report);
      break;
    }
    case 'open-section':
      if (typeof openSectionModal === 'function') openSectionModal(dataset.target, dataset.title);
      break;
    case 'print-section':
      if (typeof printReportSection === 'function') printReportSection(dataset.target, dataset.title);
      break;
    case 'report-export': {
      const report = REPORTS.find(item => item.id === dataset.report);
      if (report) {
        downloadFile(`jaci-${report.id}.csv`, reportCsv(report), 'text/csv;charset=utf-8');
        toast(`Relatório “${report.title}” exportado.`);
      }
      break;
    }
    case 'report': openReport(dataset.report); break;
    case 'open-faxina': openFaxina(); break;
    case 'faxina-more': FAXINA_FILTER.limit += 200; renderFaxinaTable(); break;
    case 'faxina-export': {
      const report = faxinaReportObject();
      downloadFile('jaci-faxina.csv', `\ufeff${[report.columns.map(csvCell).join(';')].concat(report.rows.map(row => row.map(csvCell).join(';'))).join('\r\n')}`, 'text/csv;charset=utf-8');
      toast('Faxina exportada em CSV.');
      break;
    }
    case 'faxina-print': printReport(faxinaReportObject()); break;
    case 'export-reports': exportReportsSummary(); break;
    case 'terr-apply': territoriosApplyFilters(); break;
    case 'terr-diag-remove': {
      const termo = dataset.term || '';
      if (typeof terrRemoveDiagnosis === 'function') terrRemoveDiagnosis(termo);
      break;
    }
    case 'terr-diag-clear':
      if (typeof terrClearDiagnosis === 'function') terrClearDiagnosis();
      break;
    case 'download-attendances':
      if (document.querySelector('.modal-backdrop, .modal')) closeModal();
      if (typeof consultaBuscarAtendimentos === 'function') consultaBuscarAtendimentos();
      else navigate('consultas');
      break;
    case 'apply-filters': toast('Filtros aplicados. Os relatórios já usam a base atualizada.'); break;
    case 'export-plan': exportVisitsPlan(); break;
    case 'open-faxina': openReport('r1'); break;
    case 'switch-unit': closeModal(); navigate('config', { settingsTab: 'perfil' }); toast('A unidade oficial e o bairro de atendimento ficam no Perfil, no topo das Configurações.'); break;
    default:
      toast('Esta ação faz parte do fluxo completo do Jaci.');
  }
}

/* ---------- Formulários ---------- */

function secretProvided(value) {
  const text = String(value || '').trim();
  return Boolean(text) && !/^•+$/.test(text);
}
function probeUrl(url, timeout = 8000) {
  return new Promise(resolve => {
    let settled = false;
    const done = ok => { if (!settled) { settled = true; resolve(ok); } };
    const timer = setTimeout(() => done(false), timeout);
    try {
      fetch(url, { method: 'GET', mode: 'no-cors', cache: 'no-store' })
        .then(() => { clearTimeout(timer); done(true); })
        .catch(() => { clearTimeout(timer); done(false); });
    } catch (error) {
      clearTimeout(timer);
      done(false);
    }
  });
}
async function testIntegration(kind) {
  const form = document.getElementById(kind === 'siss' ? 'siss-settings-form' : 'arboviroses-settings-form');
  const values = form ? formValues(form) : {};
  if (kind === 'siss') {
    const siss = state.integrations.siss;
    const slot = values.slot === 'apoio' ? 'apoio' : 'principal';
    const current = slot === 'apoio'
      ? (typeof sissExtraLoad === 'function' ? sissExtraLoad() : null)
      : (typeof sissAccessLoad === 'function' ? sissAccessLoad() : null);
    const typedUser = String(values.user || '').trim();
    const typedPassword = secretProvided(values.password) ? String(values.password) : '';
    const typedChallenge = String(values.challenge || '').trim();
    const user = String(typedUser || (current && current.user) || siss.user || '').trim();
    const password = String(typedPassword || (current && current.password) || '');
    const challenge = typedChallenge ? cleanChallenge(typedChallenge) : String((current && current.challenge) || '');
    if (!user) {
      toast('Informe o usuário do SissOnline antes de testar.', 'error');
      return;
    }
    if (!password) {
      toast('Informe a senha do SissOnline antes de testar.', 'error');
      return;
    }
    if (!sissChallengeValid(challenge)) {
      toast('O desafio precisa ter as 16 células do cartão.', 'error');
      return;
    }
    if (typeof sissTestarAcesso !== 'function') {
      toast('Esta versão não sabe testar o acesso real ao SissOnline.', 'error');
      return;
    }
    if (typedUser || typedPassword || typedChallenge) {
      if (typeof sissAccountWrite === 'function') {
        const patch = { user, password };
        if (typedChallenge) patch.challenge = challenge;
        sissAccountWrite(slot, patch);
      }
    }
    if (slot === 'principal') {
      siss.user = user;
      siss.unit = values.unit || siss.unit;
      siss.environment = values.environment || siss.environment;
      siss.configured = true;
      siss.passwordSaved = true;
    }
    savePrefs();
    const resultado = await sissTestarAcesso({ slot, user, password, challenge });
    if (resultado && typeof sissMostrarResultadoAcesso === 'function') sissMostrarResultadoAcesso(resultado);
    return;
  }
  const arbo = state.integrations.arboviroses;
  const email = String(values.email || arbo.email || '').trim();
  if (!email) {
    toast('Informe o e-mail ou usuário das Arboviroses antes de testar.', 'error');
    return;
  }
  if (!secretProvided(values.password) && !arbo.passwordSaved) {
    toast('Informe a senha das Arboviroses antes de testar.', 'error');
    return;
  }
  arbo.url = String(values.url || arbo.url || ARBOVIROSES_URL).trim();
  arbo.email = email;
  arbo.configured = true;
  toast('Testando o acesso às Arboviroses…');
  const online = await probeUrl(arbo.url);
  if (online) {
    arbo.passwordSaved = true;
    arbo.status = 'connected';
    arbo.lastSync = stampNow();
    savePrefs();
    addLog('Sistema', 'Testou o acesso às Arboviroses: o endereço respondeu', 'Integrações');
    if (state.page === 'config' && state.settingsTab === 'integracoes') render(true);
    toast('O endereço das Arboviroses respondeu. O login só é confirmado dentro da página oficial, com o Jaci.');
    return;
  }
  arbo.status = 'erro';
  savePrefs();
  addLog('Sistema', 'Falhou o teste de acesso às Arboviroses', 'Integrações');
  if (state.page === 'config' && state.settingsTab === 'integracoes') render(true);
  toast('Não foi possível alcançar as Arboviroses. Confira o endereço, a internet ou o login do Google da unidade.', 'error');
}
function launchArboviroses(silent = false) {
  const arbo = state.integrations.arboviroses;
  if (!arbo.configured || !arbo.url) {
    toast('Salve o endereço e o login das Arboviroses antes de abrir o painel.', 'error');
    return false;
  }
  try { window.open(arbo.url, '_blank', 'noopener'); } catch (error) { /* o navegador pode bloquear */ }
  addLog('Maycon Marques dos Reis Mello', 'Abriu o painel de Arboviroses com a sessão do Jaci', 'Integrações');
  closeModal();
  if (!silent) toast('Painel aberto em nova aba. Revise os dados antes de salvar no site.');
  return true;
}

/* Os dois envios partem do mesmo clique, sem tela de confirmação: o SISS
   trabalha na janela própria em segundo plano e as Arboviroses abrem numa
   aba. Nenhum dos dois segura a interface. */
function startVisitSend(channel = 'siss') {
  const isArbo = channel === 'arboviroses';
  const selected = selectedConferenceVisits();
  if (!selected.length) {
    toast('Selecione os endereços na conferência antes de enviar.', 'error');
    return;
  }
  const marked = selected.filter(visit => ['realizada', 'nao'].includes(visitOutcome(visit)));
  if (!marked.length) {
    toast('Marque as visitas como realizadas ou não realizadas antes de enviar.', 'error');
    return;
  }
  const ready = isArbo
    ? (state.integrations.arboviroses.configured && Boolean(state.integrations.arboviroses.url))
    : state.integrations.siss.configured;
  if (!ready) {
    toast(isArbo
      ? 'Salve o endereço e o login das Arboviroses antes de enviar.'
      : 'Salve o login do SissOnline antes de enviar.', 'error');
    return;
  }
  if (isArbo) {
    iniciarEnvioArboviroses(marked);
    return;
  }
  openSissPlanHandoff('siss');
}

function iniciarEnvioArboviroses(marked) {
  const jobId = 'arbo-visitas';
  const totals = planTotals(buildSissAutoPlans('arboviroses'));
  jaciJobStart(jobId, 'Arboviroses — visitas');
  jaciJobUpdate(jobId, 40, `Preparando ${totals.casas} imóve${totals.casas === 1 ? 'l' : 'is'} e ${totals.pessoas} pessoa${totals.pessoas === 1 ? '' : 's'}`);
  const abriu = launchArboviroses(true);
  let result = { total: 0 };
  if (abriu) {
    result = applyVisitOutcomes(marked.map(visit => visit.id), 'arboviroses');
    const dates = [...new Set(marked.map(visit => visit.date))];
    dates.forEach(date => {
      const dayGroups = visitAddressGroups(dayVisits(date));
      const markedGroups = dayGroups.filter(group => ['realizada', 'nao'].includes(addressOutcome(group)));
      const value = markedGroups.length < dayGroups.length ? 'parcial' : 'completo';
      state.visitSent[date] = Object.assign({}, state.visitSent[date], { arboviroses: value });
    });
    savePrefs();
  }
  jaciJobFinish(jobId,
    `${result.total} visita${result.total === 1 ? '' : 's'} • ${totals.casas} imóve${totals.casas === 1 ? 'l' : 'is'} • painel ${abriu ? 'aberto' : 'não aberto'}`,
    abriu);
  if (state.page === 'visitas') render(true);
  if (abriu) {
    toast(`${result.total} visita${result.total === 1 ? '' : 's'} preparada${result.total === 1 ? '' : 's'} para as Arboviroses. Revise e salve na aba que abriu.`);
  }
}

function saveCampaignFromForm(form, forcedStatus = '') {
  const values = formValues(form);
  const title = (values.title || '').trim();
  if (!title) {
    toast('Dê um título ao aviso.', 'error');
    return;
  }
  if (!values.message || !values.message.trim()) {
    toast('Escreva a mensagem do aviso.', 'error');
    return;
  }
  const template = TEMPLATES.find(item => item.id === values.template);
  const isDraft = forcedStatus === 'rascunho';
  const sendNow = values.when === 'agora' && !isDraft;
  const recipients = values.audience === 'Participantes de um grupo' ? 12 : values.audience === 'Todas as pessoas da equipe' ? 1284 : 20;
  CAMPAIGNS.unshift({
    id: nextId('c', CAMPAIGNS),
    title,
    status: isDraft ? 'rascunho' : sendNow ? 'enviando' : 'agendado',
    channel: 'WhatsApp',
    audience: values.audience,
    recipients,
    sent: 0,
    responses: 0,
    template: template ? template.title : 'Mensagem livre',
    detail: isDraft ? 'Rascunho • revisar antes de agendar' : sendNow ? 'Começando agora' : `Agendado para ${fmtDateShort(values.date)} às ${fmtTime(values.time)}`,
    progress: 0
  });
  addLog('Maycon Marques dos Reis Mello', `${isDraft ? 'Salvou' : 'Criou'} o aviso “${title}”`, 'Avisos');
  closeModal();
  navigate('avisos', { commsTab: 'campanhas' });
  toast(isDraft ? 'Rascunho salvo.' : sendNow ? 'Envio iniciado.' : 'Aviso agendado.');
}
function buildLocalBackupPayload() {
  const me = typeof currentProfessional === 'function' ? currentProfessional() : null;
  const cfg = state.integrations.sissauto || {};
  /* A cópia local guarda somente o que foi produzido neste computador:
     visitas conferidas, anotações, grupos criados, guias digitadas à mão,
     cuidados, dimensionamentos e a agenda própria. Nada que veio do
     SissOnline, do BI/e-SUS, da agenda importada ou de outra fonte que
     exigiu login entra no arquivo. */
  const manualGuides = (Array.isArray(state.examGuides) ? state.examGuides : [])
    .filter(guide => guide && guide.manual);
  let agendaPropria = null;
  try { agendaPropria = JSON.parse(localStorage.getItem('jaci.agendaPropria.v1') || 'null'); } catch (error) { agendaPropria = null; }
  /* O backup não leva dados que vieram do SISS/território importado,
     nem credenciais. Ajustes de tela e preferências podem ir. */
  let settingsCopy = {};
  try { settingsCopy = JSON.parse(JSON.stringify(state.settings || {})); } catch (error) { settingsCopy = {}; }
  ['sissSlots', 'sissReports', 'sissAtendimentosDate', 'sissAtendimentosFrom', 'sissAtendimentosTo', 'sissDownloadStats', 'sissTempos'].forEach(key => { delete settingsCopy[key]; });
  return {
    app: 'Jaci',
    version: '0.1.0',
    kind: 'copia-producao-local',
    generatedAt: new Date().toISOString(),
    note: 'Cópia do trabalho feito no Jaci. A base de cadastros, a agenda do SISS, o território importado e os relatórios importados não fazem parte deste arquivo.',
    unit: cfg.unidade || '',
    team: me ? me.team : '',
    identity: state.identity || null,
    visitOutcomes: state.visitOutcomes || {},
    savedVisitDays: state.savedVisitDays || [],
    visitSent: state.visitSent || {},
    consultasNotes: state.consultasNotes || {},
    examGuides: manualGuides,
    careRecords: state.careRecords || {},
    careGroups: state.careGroups || {},
    customGroups: state.customGroups || [],
    deletedGroups: state.deletedGroups || [],
    teamMembers: typeof TEAM !== 'undefined' ? TEAM : [],
    settings: settingsCopy,
    dim: state.dim || { projects: [], activeId: '', step: 0, report: '' },
    agendaPropria
  };
}
function applyLocalBackupPayload(payload) {
  if (!payload || typeof payload !== 'object') return false;
  const keys = ['identity', 'visitOutcomes', 'savedVisitDays', 'visitSent', 'consultasNotes',
    'careRecords', 'careGroups', 'customGroups', 'deletedGroups', 'dim', 'settings'];
  keys.forEach(key => {
    if (payload[key] !== undefined && payload[key] !== null) state[key] = payload[key];
  });
  if (Array.isArray(payload.examGuides)) {
    const manual = payload.examGuides.filter(guide => guide && guide.manual);
    if (manual.length) state.examGuides = manual;
  }
  if (Array.isArray(payload.teamMembers) && payload.teamMembers.length && typeof TEAM !== 'undefined') {
    TEAM.length = 0;
    payload.teamMembers.forEach(member => { if (member && member.id) TEAM.push(member); });
  }
  try {
    if (payload.agendaPropria) localStorage.setItem('jaci.agendaPropria.v1', JSON.stringify(payload.agendaPropria));
  } catch (error) {
    /* armazenamento indisponível */
  }
  if (typeof AP !== 'undefined' && typeof apLoad === 'function') {
    AP = apLoad();
    if (typeof apSave === 'function') apSave();
  }
  return true;
}
function exportAllData() {
  const me = typeof currentProfessional === 'function' ? currentProfessional() : null;
  const payload = buildLocalBackupPayload();
  try {
    downloadFile('jaci-producao-local.json', JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
  } catch (error) {
    diagErro('backup', 'A cópia local não pôde ser salva', { erro: jaciDiagMensagemErro(error) });
    throw error;
  }
  addLog(me ? me.name : 'Sistema', 'Exportou uma cópia local só do que foi produzido no Jaci', 'Dados');
  diagInfo('backup', 'Cópia local do trabalho exportada', {
    grupos: Array.isArray(payload.customGroups) ? payload.customGroups.length : 0,
    guias: Array.isArray(payload.examGuides) ? payload.examGuides.length : 0,
    cuidados: Object.keys(payload.careRecords || {}).length,
    visitas: Object.keys(payload.visitOutcomes || {}).length,
    agendaPropria: payload.agendaPropria ? 'incluída' : 'vazia'
  });
  toast('Cópia local exportada. A base e a agenda do SISS ficaram de fora.');
}
function exportLog() {
  const lines = ['"Quando";"Quem";"Ação";"Área"'];
  ACTION_LOG.forEach(item => lines.push([item.time, item.user, item.action, item.area].map(csvCell).join(';')));
  downloadFile('jaci-registro-de-acoes.csv', `\ufeff${lines.join('\r\n')}`, 'text/csv;charset=utf-8');
  toast('Registro de ações exportado.');
}
function exportReportsSummary() {
  const lines = ['"Relatório";"Categoria";"Indicador";"Valor"'];
  REPORTS.forEach(report => lines.push([report.title, report.category, report.metricLabel, report.metric].map(csvCell).join(';')));
  downloadFile('jaci-resumo-relatorios.csv', `\ufeff${lines.join('\r\n')}`, 'text/csv;charset=utf-8');
  toast('Resumo dos relatórios exportado.');
}
function exportManagement() {
  const report = REPORTS.find(item => item.id === 'r14');
  if (report) downloadFile('jaci-gestao-equipe.csv', reportCsv(report), 'text/csv;charset=utf-8');
  else exportReportsSummary();
  toast('Visão de gestão exportada.');
}
function exportVisitsPlan() {
  const me = typeof currentProfessional === 'function' ? currentProfessional() : null;
  const cfg = state.integrations.sissauto || {};
  const payload = {
    versao: '1.0',
    geradoEm: `${TODAY}T${new Date().toTimeString().slice(0, 5)}:00`,
    unidade: cfg.unidade || '',
    equipe: me ? me.team : '',
    visitas: VISITS.filter(visit => visit.status !== 'concluida').map(visit => {
      const patient = patientById(visit.patientId);
      return {
        id: visit.id,
        cadastro: patient ? patient.cadastro : '',
        nome: patient ? patient.name : '',
        data: visit.date,
        hora: visit.time,
        status: visit.status,
        prioridade: visit.priority,
        tipo: visit.type
      };
    })
  };
  downloadFile('plano.json', JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
  addLog('Maycon Marques dos Reis Mello', 'Exportou o plano de visitas do Jaci', 'Integrações');
  toast('Plano de visitas exportado.');
}
function applyVisitOutcomes(ids, channel = '') {
  let done = 0;
  let missed = 0;
  /* Uma única leitura da fonte: antes era uma varredura completa por visita. */
  const byId = new Map(visitSourceAll().map(visit => [visit.id, visit]));
  ids.forEach(id => {
    const visit = byId.get(id);
    if (!visit) return;
    const outcome = visitOutcome(visit);
    if (outcome !== 'realizada' && outcome !== 'nao') return;
    const patient = patientById(visit.patientId);
    const changed = visit.outcomeApplied !== outcome;
    visit.status = outcome === 'realizada' ? 'concluida' : 'ausente';
    visit.completedAt = timeNow();
    visit.outcomeApplied = outcome;
    if (outcome === 'realizada') {
      done += 1;
      visit.reason = 'Visita realizada e conferida na lista de endereços.';
      if (patient) {
        patient.lastVisit = TODAY;
        if (changed) {
          patient.history.unshift({
            date: TODAY,
            title: 'Visita domiciliar realizada',
            detail: `Conferida na lista de endereços${channel === 'siss' ? ' e enviada ao SissOnline' : channel === 'arboviroses' ? ' e preenchida nas Arboviroses' : ''}.`,
            tone: 'done'
          });
        }
      }
    } else {
      missed += 1;
      visit.reason = 'Pessoa não estava em casa no momento da visita.';
      if (patient && changed) {
        patient.history.unshift({
          date: TODAY,
          title: 'Visita não realizada',
          detail: 'Pessoa ausente • visita permanece na fila de acompanhamento',
          tone: 'alert'
        });
      }
    }
    if (channel) visit.sync = { channel, at: stampNow() };
  });
  if (channel === 'siss') {
    state.integrations.siss.status = 'connected';
    state.integrations.siss.lastSync = stampNow();
    IMPORTS.unshift({ date: stampNow(), source: 'SissOnline', kind: 'Relatório de visitas', count: `${done + missed} endereços`, status: 'ok' });
    addLog('Maycon Marques dos Reis Mello', `Enviou ${done + missed} visitas ao SissOnline (${done} realizadas, ${missed} não realizadas)`, 'Integrações');
  }
  if (channel === 'arboviroses') {
    state.integrations.arboviroses.status = 'connected';
    state.integrations.arboviroses.lastSync = stampNow();
    IMPORTS.unshift({ date: stampNow(), source: 'Arboviroses', kind: 'Visitas pelo Jaci', count: `${done + missed} endereços`, status: 'ok' });
    addLog('Maycon Marques dos Reis Mello', `Entregou ${done + missed} visitas ao Jaci para inserção nas Arboviroses`, 'Integrações');
  }
  savePrefs();
  return { done, missed, total: done + missed };
}
function triggerDataImport() {
  let input = document.getElementById('data-import-file');
  if (!input) {
    input = document.createElement('input');
    input.type = 'file';
    input.id = 'data-import-file';
    input.accept = '.json';
    input.hidden = true;
    input.addEventListener('change', () => {
      if (!input.files || !input.files.length) return;
      const escolhido = input.files[0];
      diagInfo('importacao', 'Arquivo de cópia escolhido para conferência', {
        extensao: String(escolhido.name || '').split('.').pop().toLowerCase(),
        tamanhoKb: Math.max(1, Math.round(Number(escolhido.size || 0) / 1024))
      });
      IMPORTS.unshift({ date: stampNow(), source: 'Arquivo local', kind: 'Cópia de dados', count: '1 arquivo', status: 'review' });
      toast(`Arquivo “${input.files[0].name}” recebido para conferência.`);
      input.value = '';
      render(true);
    });
    document.body.appendChild(input);
  }
  input.click();
}

document.addEventListener('submit', event => {
  const form = event.target.closest('form[data-form]');
  if (!form) return;
  event.preventDefault();
  const kind = form.dataset.form;
  const values = formValues(form);

  if (kind === 'patient-save') {
    const name = (values.name || '').trim();
    if (!name) {
      toast('Informe o nome completo.', 'error');
      return;
    }
    const conditions = Array.isArray(values.conditions) ? values.conditions : values.conditions ? [values.conditions] : [];
    const patientId = form.dataset.patient;
    if (patientId) {
      const patient = patientById(patientId);
      if (!patient) return;
      Object.assign(patient, {
        name,
        cadastro: values.cadastro || patient.cadastro,
        cpf: values.cpf || '—',
        cns: values.cns || '',
        birth: values.birth || patient.birth,
        phone: values.phone || '',
        phone2: values.phone2 || '',
        address: values.address || '',
        neighborhood: patient.neighborhood || '',
        city: values.city || patient.city,
        microarea: values.microarea && values.microarea !== '—' ? values.microarea : '',
        risk: values.risk || patient.risk,
        conditions,
        summary: values.summary || patient.summary,
        incomplete: !values.cns || !values.phone
      });
      patient.tags = [
        ...conditions.map(condition => ({
          gestante: ['Gestante', 'clay'], cronico: ['Condição crônica', 'amber'],
          domiciliado: ['Domiciliado', 'purple'], mental: ['Saúde mental', 'purple'], infantil: ['Criança', 'blue']
        }[condition] || ['Acompanhamento', 'gray'])),
        ...(patient.incomplete ? [['Incompleto', 'clay']] : [])
      ];
      addLog('Maycon Marques dos Reis Mello', `Atualizou o cadastro de ${patient.name}`, 'Cadastros');
      if (typeof atdPatientIndexInvalidate === 'function') atdPatientIndexInvalidate();
      if (typeof agendaPatientIndexInvalidate === 'function') agendaPatientIndexInvalidate();
      closeModal();
      state.patientId = patient.id;
      state.recordTab = 'calendario';
      navigate('cadastros', { patientId: patient.id });
      toast('Cadastro atualizado.');
      return;
    }
    const newPatient = {
      id: nextId('p', PATIENTS),
      cadastro: values.cadastro || nextCadastro(),
      name,
      cpf: values.cpf || '—',
      cns: values.cns || '',
      birth: values.birth || '',
      phone: values.phone || '',
      phone2: values.phone2 || '',
      address: values.address || '',
      neighborhood: '',
      city: values.city || 'Jundiaí — SP',
      team: '',
      microarea: values.microarea || '',
      tags: [
        ...conditions.map(condition => ({
          gestante: ['Gestante', 'clay'], cronico: ['Condição crônica', 'amber'],
          domiciliado: ['Domiciliado', 'purple'], mental: ['Saúde mental', 'purple'], infantil: ['Criança', 'blue']
        }[condition] || ['Acompanhamento', 'gray'])),
        ['Cadastro novo', 'green']
      ],
      conditions,
      incomplete: !values.cns || !values.phone,
      lastVisit: '',
      nextVisit: '',
      risk: values.risk || 'Baixo',
      summary: values.summary || 'Novo cadastro criado pela equipe. Complete os dados de cuidado na primeira visita.',
      alerts: [{ tone: 'info', icon: 'user', title: 'Cadastro criado hoje', detail: 'Vincule a pessoa à equipe e programe o primeiro cuidado.' }],
      programs: [{ name: 'Vínculo com a equipe', detail: 'Primeiro contato e avaliação inicial', progress: 15, tone: 'green', icon: 'users' }],
      history: [{ date: TODAY, title: 'Cadastro criado', detail: 'Novo cadastro na unidade', tone: 'done' }],
      household: [],
      notesList: values.summary ? [{
        id: `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        updatedAt: new Date().toISOString(),
        text: values.summary,
        author: 'Maycon Marques dos Reis Mello',
        date: fmtDate(TODAY),
        time: timeNow()
      }] : []
    };
    /* A área vem do território real que cobre o endereço; sem território,
       o cadastro fica sem área em vez de herdar um nome de equipe fictício. */
    if (typeof territoryMatch === 'function' && TERRITORY.length) {
      const row = territoryMatch(newPatient);
      newPatient.territoryArea = row ? row.area : '';
      newPatient.territoryColor = row ? row.colorHex : '';
      newPatient.team = row ? row.area : 'Sem área';
      newPatient.microarea = row ? row.microarea : '';
    } else {
      newPatient.team = '';
      newPatient.microarea = values.microarea || '';
    }
    PATIENTS.push(newPatient);
    addLog('Maycon Marques dos Reis Mello', `Criou o cadastro de ${newPatient.name}`, 'Cadastros');
    closeModal();
    navigate('cadastros', { patientId: newPatient.id });
    toast('Cadastro criado. O número já está disponível para copiar.');
    return;
  }

  if (kind === 'message-send') {
    const patient = patientById(form.dataset.patient);
    const text = (values.message || '').trim();
    if (!patient) return;
    if (!text) {
      toast('Escreva a mensagem.', 'error');
      return;
    }
    sendPatientMessage(patient, text);
    addLog('Maycon Marques dos Reis Mello', `Deixou uma mensagem para ${patient.name} na fila local`, 'Avisos');
    closeModal();
    render(true);
    toast('Mensagem salva na fila e vinculada à ficha.');
    return;
  }

  if (kind === 'patient-reply') {
    const patient = patientById(form.dataset.patient);
    const text = (values.message || '').trim();
    if (!patient || !text) return;
    const account = String(values.account || '').trim();
    sendPatientMessage(patient, text);
    addLog('Maycon Marques dos Reis Mello', `Respondeu ${patient.name} no WhatsApp`, 'Avisos');
    render(true);
    /* No Jaci instalado a mensagem também sai pelo motor do WhatsApp, usando a
       conta escolhida na ficha. Na prévia fica só o registro local. */
    if (typeof waSendTo === 'function' && typeof waHost === 'function' && waHost() && patient.phone) {
      waSendTo(patient, patient.phone, text, 'manual', account || undefined)
        .then(() => toast('Mensagem enviada pelo WhatsApp e registrada na ficha.'))
        .catch(error => toast(`Registrada na ficha. O WhatsApp respondeu: ${error.message}`, 'error'));
    } else {
      toast('Mensagem registrada na ficha.');
    }
    return;
  }

  if (kind === 'add-note') {
    const patient = patientById(form.dataset.patient);
    const note = (values.note || '').trim();
    if (!patient || !note) {
      toast('Escreva a anotação.', 'error');
      return;
    }
    patient.notesList = patient.notesList || [];
    patient.notesList.unshift({
      id: `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      updatedAt: new Date().toISOString(),
      patientId: patient.id,
      cadastro: patient.cadastro,
      text: note,
      author: 'Maycon Marques dos Reis Mello',
      date: fmtDate(TODAY),
      time: timeNow()
    });
    addLog('Maycon Marques dos Reis Mello', `Adicionou uma anotação na ficha de ${patient.name}`, 'Cadastros');
    render(true);
    toast('Anotação salva na ficha.');
    return;
  }

  if (kind === 'thread-reply') {
    const thread = threadById(form.dataset.thread);
    const text = (values.message || '').trim();
    if (!thread || !text) return;
    thread.messages.push({ from: 'me', text, time: timeNow() });
    thread.preview = text;
    thread.time = timeNow();
    thread.unread = 0;
    addLog('Maycon Marques dos Reis Mello', `Respondeu a conversa de ${thread.name}`, 'Avisos');
    render(true);
    toast('Mensagem registrada.');
    return;
  }

  if (kind === 'group-reply') {
    const group = groupById(form.dataset.group);
    const text = (values.message || '').trim();
    if (!group || !text) return;
    group.messages.push({ author: 'Maycon Marques dos Reis Mello', text, time: 'hoje, ' + timeNow() });
    addLog('Maycon Marques dos Reis Mello', `Enviou uma mensagem ao grupo ${group.name}`, 'Grupos');
    openGroupDrawer(group.id);
    toast('Mensagem enviada ao grupo.');
    return;
  }

  if (kind === 'agenda-rules') {
    const numero = (key, min, max, fallback) => {
      const valor = Number(String(values[key] ?? '').replace(',', '.'));
      if (!Number.isFinite(valor)) return fallback;
      return Math.min(max, Math.max(min, valor));
    };
    const antes = {
      before: Number(state.settings['siss-history-months-before'] ?? PERIOD_RULE_DEFAULTS['siss-history-months-before']),
      after: Number(state.settings['siss-history-months-after'] ?? PERIOD_RULE_DEFAULTS['siss-history-months-after'])
    };
    /* A janela real é medida em dias; guardar os dias antigos evita um vão
       de poucos dias entre o que já foi lido e o pedaço novo. */
    const diasAntes = {
      before: typeof SISS_HISTORY_DAYS_BEFORE !== 'undefined' ? SISS_HISTORY_DAYS_BEFORE : 0,
      after: typeof SISS_HISTORY_DAYS_AFTER !== 'undefined' ? SISS_HISTORY_DAYS_AFTER : 0
    };
    const novo = {
      before: numero('historyBefore', 1, 60, PERIOD_RULE_DEFAULTS['siss-history-months-before']),
      after: numero('historyAfter', 0, 24, PERIOD_RULE_DEFAULTS['siss-history-months-after'])
    };
    state.settings['siss-history-months-before'] = novo.before;
    state.settings['siss-history-months-after'] = novo.after;
    state.settings['siss-active-days-before'] = numero('activeBefore', 1, 365, PERIOD_RULE_DEFAULTS['siss-active-days-before']);
    state.settings['siss-active-days-after'] = numero('activeAfter', 1, 365, PERIOD_RULE_DEFAULTS['siss-active-days-after']);
    state.settings['consultas-months'] = numero('consultasMonths', 1, 60, PERIOD_RULE_DEFAULTS['consultas-months']);
    /* Uma janela maior significa mais histórico: libera "Aplicar agora". */
    const ampliou = novo.before > antes.before || novo.after > antes.after;
    state.settings['siss-window-pending'] = ampliou
      ? { before: novo.before, after: novo.after, previous: antes, previousDays: diasAntes, at: new Date().toISOString() }
      : null;
    if (typeof sissApplyPeriodRules === 'function') sissApplyPeriodRules();
    savePrefs();
    addLog(ONBOARDING.userName || 'Sistema', 'Atualizou as regras de período da agenda e das consultas', 'Configurações');
    render(true);
    toast(ampliou
      ? 'Regras ampliadas. Use "Aplicar agora" para buscar o histórico novo no SissOnline.'
      : 'Regras de período salvas. A próxima busca e a página Consultas já usam estes valores.');
    return;
  }

  if (kind === 'save-profile') {
    const name = String(values.name || '').trim();
    if (!name) {
      toast('Informe o nome do profissional.', 'error');
      return;
    }
    const before = currentProfessional();
    const beforeName = before ? String(before.name || '').trim() : '';
    const role = String(values.role || '').trim();
    const teamRaw = String(values.team || '').trim();
    const team = /^(sem área|sem area|—|-)$/i.test(teamRaw) ? '' : teamRaw;
    const anterior = state.identity || {};
    const microarea = String(values.microarea || '').trim();
    const unidade = String(values.unidade || '').trim();
    const bairro = String(values.bairro || '').trim();
    state.identity = {
      name,
      role,
      team,
      microarea,
      specialty: role || anterior.specialty || '',
      unit: unidade || anterior.unit || (state.integrations && state.integrations.siss && state.integrations.siss.unit) || '',
      source: anterior.source === 'visitor' ? 'manual' : (anterior.source || 'manual'),
      at: stampNow()
    };
    /* O envio de visitas usa o mesmo nome completo do Perfil. Unidade,
       bairro e microárea também ficam aqui, num lugar só. */
    if (state.integrations && state.integrations.sissauto) {
      const cfg = state.integrations.sissauto;
      cfg.agente = name;
      if (unidade) cfg.unidade = unidade;
      cfg.bairro = bairro;
      cfg.microarea = microarea;
    }
    /* A unidade do login do SissOnline é a mesma do Perfil. */
    if (unidade && state.integrations && state.integrations.siss) {
      state.integrations.siss.unit = unidade;
    }
    /* A agenda segue a nova identidade: troca o nome antigo pelo novo na
       seleção de profissionais e no escopo salvo. */
    if (Array.isArray(state.agendaProfessionals) && beforeName) {
      state.agendaProfessionals = state.agendaProfessionals
        .map(item => normalize(item) === normalize(beforeName) ? name : item);
      if (!state.agendaProfessionals.length) state.agendaProfessionals = [name];
    }
    if (state.agendaScopes && beforeName && state.agendaScopes[beforeName] && normalize(beforeName) !== normalize(name)) {
      state.agendaScopes[name] = state.agendaScopes[beforeName];
      delete state.agendaScopes[beforeName];
    }
    savePrefs();
    addLog(name, 'Atualizou o perfil do profissional', 'Configurações');
    render(true);
    toast('Perfil atualizado.');
    return;
  }

  if (kind === 'schedule-save') {
    const date = values.date || TODAY;
    const start = values.start || '09:00';
    const end = values.end || '';
    const type = values.type || 'visita';
    const patientId = values.patientId || '';
    const patient = patientId ? patientById(patientId) : null;
    const professional = values.professional || 'Maycon Marques dos Reis Mello';
    const place = values.place || 'Domicílio';
    const title = (values.title || '').trim() || (type === 'visita' ? 'Visita domiciliar' : type === 'consulta' ? 'Consulta' : type === 'grupo' ? 'Encontro de grupo' : type === 'reuniao' ? 'Reunião de equipe' : 'Exame');
    if (rescheduleEventId) {
      const event = EVENTS.find(item => item.id === rescheduleEventId);
      if (event) {
        Object.assign(event, { date, start, end, type, patientId: patientId || null, professional, place, title, status: 'confirmado' });
      }
      addLog('Maycon Marques dos Reis Mello', `Reagendou ${title}`, 'Agenda');
      rescheduleEventId = null;
    } else {
      EVENTS.push({ id: nextId('e', EVENTS), date, start, end, type, title, patientId: patientId || null, professional, place, status: 'confirmado' });
      if (type === 'visita') {
        const visitId = form.dataset.visit;
        if (visitId) {
          const visit = VISITS.find(item => item.id === visitId);
          if (visit) {
            Object.assign(visit, { date, time: start, status: date === TODAY ? 'pendente' : 'proxima', reason: values.notes || visit.reason });
          }
        } else {
          VISITS.push({
            id: nextId('v', VISITS),
            patientId,
            date,
            time: start,
            status: date === TODAY ? 'pendente' : 'proxima',
            priority: patient && patient.risk === 'Alto' ? 'Prioridade 1' : patient && patient.risk === 'Médio' ? 'Prioridade 2' : 'Prioridade 3',
            type: 'Visita domiciliar',
            reason: values.notes || 'Visita programada pela equipe.'
          });
        }
      }
      addLog('Maycon Marques dos Reis Mello', `Agendou ${title}${patient ? ` para ${patient.name}` : ''}`, 'Agenda');
    }
    closeModal();
    state.agendaDate = date;
    if (state.page === 'visitas') render(); else navigate('agenda', { date });
    toast('Compromisso salvo na agenda única.');
    return;
  }

  if (kind === 'visit-complete') {
    const visit = VISITS.find(item => item.id === form.dataset.visit);
    if (!visit) return;
    const patient = patientById(visit.patientId);
    const procedures = Array.isArray(values.procedures) ? values.procedures : values.procedures ? [values.procedures] : [];
    visit.status = 'concluida';
    visit.completedAt = timeNow();
    visit.record = {
      pa: values.pa || '',
      glicemia: values.glicemia || '',
      peso: values.peso || '',
      temperatura: values.temperatura || '',
      procedures,
      notes: values.notes || '',
      nextCare: values.nextCare || ''
    };
    if (patient) {
      patient.lastVisit = TODAY;
      patient.history.unshift({
        date: TODAY,
        title: 'Visita domiciliar realizada',
        detail: values.notes || `${procedures.join(' • ') || 'Visita registrada no modo campo'}${values.nextCare ? ` • ${values.nextCare}` : ''}`,
        tone: values.needsAttention ? 'warning' : 'done'
      });
      if (values.notes) {
        patient.notesList.unshift({
          id: `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
          updatedAt: new Date().toISOString(),
          patientId: patient.id,
          cadastro: patient.cadastro,
          text: values.notes,
          author: 'Maycon Marques dos Reis Mello',
          date: fmtDate(TODAY),
          time: timeNow()
        });
      }
      if (values.needsAttention) {
        patient.alerts.unshift({ tone: 'warning', icon: 'alert-triangle', title: 'Atenção nas próximas 24 horas', detail: values.notes || 'Visita sinalizou necessidade de acompanhamento próximo.' });
      }
      const program = patient.programs.find(item => /Visita/.test(item.name));
      if (program) program.progress = Math.min(100, program.progress + 12);
    }
    addLog('Maycon Marques dos Reis Mello', `Concluiu a visita de ${patient ? patient.name : 'uma pessoa'}`, 'Visitas');
    closeDrawer();
    render(true);
    toast('Visita registrada. A ficha e a linha do cuidado foram atualizadas.');
    return;
  }

  if (kind === 'group-meeting-save') {
    const group = groupById(form.dataset.group);
    if (!group) { closeModal(); return; }
    const date = (values.date || '').trim();
    if (!date) {
      toast('Informe a data do encontro.', 'error');
      return;
    }
    groupMeetingEnsure(group, date);
    addLog('Maycon Marques dos Reis Mello', `Abriu as presenças do encontro de ${fmtDate(date)} do grupo ${group.name}`, 'Grupos');
    closeModal();
    openGroupDrawer(group.id);
    toast(`Presenças do encontro de ${fmtDate(date)} abertas.`);
    return;
  }

  if (kind === 'group-save') {
    const name = (values.name || '').trim();
    if (!name) {
      toast('Informe o nome do grupo.', 'error');
      return;
    }
    const type = values.type || 'Grupo de acompanhamento';
    const careMode = /individual|lista/i.test(type) ? 'lista' : 'coletivo';
    const scheduleMode = careMode === 'lista' ? 'lista' : values.frequency === 'datas' ? 'datas' : 'fixa';
    const frequencyKey = careMode === 'lista' || scheduleMode === 'datas'
      ? ''
      : ['semanal', 'quinzenal', 'mensal'].includes(values.frequency) ? values.frequency : 'mensal';
    const weekdays = (Array.isArray(values.weekdays) ? values.weekdays : values.weekdays ? [values.weekdays] : []).map(Number).filter(day => day >= 0 && day <= 6);
    const dates = parseDateList(values.dates);
    const monthMode = values.monthMode === 'dia' ? 'dia' : 'nth';
    if (scheduleMode === 'fixa' && frequencyKey !== 'mensal' && !weekdays.length) {
      toast('Marque pelo menos um dia da semana em que o grupo se encontra.', 'error');
      return;
    }
    if (scheduleMode === 'datas' && !dates.length) {
      toast('Informe pelo menos uma data no formato dd/mm/aaaa.', 'error');
      return;
    }
    const iconOption = GROUP_ICON_OPTIONS.find(option => option[0] === values.icon) || GROUP_ICON_OPTIONS[6];
    const iconName = iconOption[0];
    const tone = iconOption[1];
    const rawMemberIds = (Array.isArray(values.memberIds) ? values.memberIds : values.memberIds ? [values.memberIds] : []);
    const editing = form.dataset.group ? groupById(form.dataset.group) : null;
    const careKindForSave = editing ? groupCareKind(editing) : '';
    const validArea = currentTerritoryArea();
    const seenIds = new Set();
    const memberIds = rawMemberIds.filter(id => {
      if (seenIds.has(id)) return false;
      const patient = patientById(id);
      if (!patient) return false;
      const allowed = careKindForSave
        ? groupCarePatientAllowed(patient, careKindForSave, validArea)
        : patientInGroupArea(patient, validArea);
      if (allowed) seenIds.add(id);
      return allowed;
    });
    const droppedMembers = rawMemberIds.filter((id, index) => rawMemberIds.indexOf(id) === index && !seenIds.has(id)).length;
    const memberNames = memberIds.map(id => patientById(id).name);
    const chosenDates = dates.length ? dates.slice().sort() : [];
    const group = editing || {
      id: typeof nextGroupId === 'function' ? nextGroupId() : nextId('g', GROUPS),
      lastMeetingDate: '',
      attendance: {},
      messages: []
    };
    Object.assign(group, {
      name,
      type,
      careMode,
      icon: iconName,
      tone,
      description: (values.description || '').trim() || (careMode === 'lista' ? 'Lista de pessoas com algo em comum, atendidas individualmente.' : 'Grupo criado pela equipe.'),
      participants: memberNames.length,
      capacity: Number(values.capacity) || 20,
      scheduleMode,
      frequencyKey,
      weekdays: careMode === 'lista' || frequencyKey === 'mensal' ? [] : (weekdays.length ? weekdays : [3]),
      dates: scheduleMode === 'datas' ? chosenDates : [],
      monthMode,
      monthDay: Math.min(28, Math.max(1, Number(values.monthDay) || 1)),
      monthNth: Math.min(4, Math.max(0, Number(values.monthNth) || 0)),
      monthWeekday: Math.min(6, Math.max(0, Number(values.monthWeekday) || 3)),
      anchorDate: values.anchorDate || '',
      nextTime: careMode === 'lista' ? null : values.time || '14:00',
      place: careMode === 'lista' ? 'Atendimento individual' : values.place || state.places[0] || 'Sala de grupo 1',
      memberIds,
      memberNames
    });
    group.nextDate = careMode === 'lista' ? null : nextGroupDate(group);
    group.frequency = groupFrequencyLabel(group);
    if (groupCareKind(group)) {
      /* Reconstrói a lista de cuidado a partir das pessoas escolhidas:
         incluir alguém novo passa a aparecer na agenda confirmada na hora. */
      const kind = groupCareKind(group);
      const previous = new Map((group.carePeople || []).filter(item => item.patientId).map(item => [item.patientId, item]));
      group.carePeople = memberIds.map(id => previous.get(id) || carePersonBase(patientById(id), kind));
      ensureGroupRules(group);
      if (typeof careGroupsRemember === 'function') careGroupsRemember();
      savePrefs();
    }
    if (!editing) GROUPS.push(group);
    if (typeof rememberCustomGroup === 'function') rememberCustomGroup(group);
    savePrefs();
    addLog('Maycon Marques dos Reis Mello', `${editing ? 'Atualizou' : 'Criou'} o grupo ${group.name}`, 'Grupos');
    closeModal();
    /* Lista de cuidado salva volta para o próprio grupo, sem gaveta e sem
       perder o foco na tela que a pessoa estava editando. */
    if (groupCareKind(group) && editing) {
      navigate('grupos', { groupFocus: group.id });
    } else {
      navigate('grupos', { groupFocus: '' });
      openGroupDrawer(group.id);
    }
    if (droppedMembers > 0) {
      toast(`${droppedMembers} pessoa${droppedMembers === 1 ? '' : 's'} fora da área ou das regras da lista não ${droppedMembers === 1 ? 'entrou' : 'entraram'}.`, 'error');
    } else {
      toast(editing
        ? `Grupo atualizado. ${memberNames.length} participante${memberNames.length === 1 ? '' : 's'} na lista.`
        : `Grupo criado com ${memberNames.length} participante${memberNames.length === 1 ? '' : 's'}${careMode === 'lista' ? ' e lista de acompanhamento' : ', agenda e presença'}.`);
    }
    return;
  }

  if (kind === 'group-rules') {
    const group = groupById(form.dataset.group);
    if (!group) return;
    const rules = ensureGroupRules(group);
    const careKind = groupCareKind(group);
    rules.rotation = Boolean(form.querySelector('[name="rotation"]')?.checked);
    if (values.alertDays !== undefined) {
      rules.alertDays = Math.max(0, Number(values.alertDays) || 7);
    }
    rules.posture = values.posture === 'pular' ? 'pular' : 'remarcar';
    rules.outsidePolicy = values.outsidePolicy === 'manter' ? 'manter' : 'ajustar';
    rules.toleranceDays = Math.max(0, Math.min(20, Number(values.toleranceDays) || 0));
    if (careKind === 'domicilio') {
      (rules.complexity || []).forEach((item, index) => {
        item.visitsPerWeek = Math.max(1, Math.min(7, Number(values[`complexity${index}`]) || item.visitsPerWeek));
      });
      rules.slots = [0, 1, 2, 3].map(index => ({
        weekday: values[`slotWeekday${index}`] === '' || values[`slotWeekday${index}`] === undefined ? '' : Number(values[`slotWeekday${index}`]),
        time: values[`slotTime${index}`] || '',
        professional: values[`slotProfessional${index}`] || ''
      })).filter(slot => slot.weekday !== '' && slot.time);
      rules.slotsPerWeek = Math.max(1, rules.slots.length);
    } else {
      (rules.professionals || []).forEach((professional, index) => {
        const days = values[`prof${index}days`];
        professional.weekdays = (Array.isArray(days) ? days : days ? [days] : []).map(Number);
        const slotsRaw = String(values[`prof${index}slots`] ?? '').trim();
        professional.slotsPerDay = slotsRaw === '' ? 0 : Math.max(0, Math.min(99, Number(slotsRaw) || 0));
      });
      (rules.intervals || []).forEach((interval, index) => {
        interval.label = values[`intervalLabel${index}`] || interval.label;
        interval.days = Math.max(1, Math.min(365, Number(values[`intervalDays${index}`]) || interval.days));
      });
      const plan = carePlanEnsure(rules, careKind);
      if (plan && careKind === 'gestante') {
        (plan.phases || []).forEach((phase, index) => {
          const chosen = values[`phase${index}`];
          if ((phase.options || []).includes(chosen)) phase.value = chosen;
        });
      }
      if (plan && careKind === 'crianca') {
        (plan.months || []).forEach((month, index) => {
          const chosen = values[`month${index}`];
          if (chosen === 'M' || chosen === 'E') month.value = chosen;
        });
      }
    }
    if (typeof careGroupsRemember === 'function') careGroupsRemember();
    savePrefs();
    addLog('Maycon Marques dos Reis Mello', `Atualizou as regras da lista ${group.name}`, 'Grupos');
    render(true);
    toast('Regras salvas. Expectativas e agenda recalculadas.');
    return;
  }

  if (kind === 'care-person') {
    const patientId = form.dataset.patient;
    if (!patientId) return;
    const record = careRecord(patientId, true);
    record.dum = values.dum || (values.dpp ? addDays(values.dpp, -280) : '');
    record.dpp = values.dpp || (record.dum ? addDays(record.dum, 280) : '');
    record.birthDate = values.birthDate || '';
    record.firstAttendanceDate = values.firstAttendanceDate || '';
    record.motherName = (values.motherName || '').trim();
    record.note = (values.note || '').trim();
    record.paused = Boolean(form.querySelector('[name="paused"]')?.checked);
    record.pausedReason = (values.pausedReason || '').trim();
    record.updatedAt = new Date().toISOString();
    savePrefs();
    closeModal();
    render();
    toast('Ficha de cuidado atualizada.');
    return;
  }

  if (kind === 'domicilio-assess') { saveDomicilioAssessment(form, event.submitter); return; }
  if (kind === 'domicilio-plan') { saveDomicilioPlan(form); return; }
  if (kind === 'domicilio-mark') { saveDomicilioMark(form); return; }
  if (kind === 'domicilio-lock') { saveDomicilioLock(form); return; }
  if (kind === 'domicilio-settings') { saveDomicilioSettings(form); return; }
  if (kind === 'domicilio-block') { saveDomicilioBlock(form); return; }

  if (kind === 'campaign-save') {
    saveCampaignFromForm(form);
    return;
  }

  if (kind === 'template-save') {
    const title = (values.title || '').trim();
    const text = (values.text || '').trim();
    if (!title || !text) {
      toast('Preencha o nome e o texto do modelo.', 'error');
      return;
    }
    const variables = [...new Set(text.match(/\{[a-z]+\}/gi) || [])];
    const templateId = form.dataset.template;
    if (templateId) {
      const template = TEMPLATES.find(item => item.id === templateId);
      if (template) Object.assign(template, { title, tag: values.tag, text, variables });
      addLog('Maycon Marques dos Reis Mello', `Atualizou o modelo ${title}`, 'Avisos');
    } else {
      TEMPLATES.push({ id: nextId('tpl', TEMPLATES), title, tag: values.tag || 'Geral', text, variables });
      addLog('Maycon Marques dos Reis Mello', `Criou o modelo ${title}`, 'Avisos');
    }
    closeModal();
    navigate('avisos', { commsTab: 'modelos' });
    toast('Modelo salvo.');
    return;
  }

  if (kind === 'territory-row-save') {
    territorySaveRow(values, form.dataset.row || '');
    return;
  }

  if (kind === 'street-alias-save') {
    streetAliasSave(values, form.dataset.alias || '');
    return;
  }

  if (kind === 'member-save') {
    const name = (values.name || '').trim();
    if (!name) {
      toast('Informe o nome do profissional.', 'error');
      return;
    }
    const memberId = form.dataset.member;
    const microarea = String(values.microarea || '').replace(/^0*(\d)$/, '0$1').trim();
    const team = String(values.team || '').trim();
    const agenda = values.agenda === 'on' || values.agenda === 'sim' || values.agenda === true;
    const patch = { name, role: String(values.role || '').trim(), short: String(values.short || '').trim(), team, microarea, agenda, tone: values.tone };
    if (memberId) {
      const member = TEAM.find(item => item.id === memberId);
      if (member) Object.assign(member, patch);
      addLog('Maycon Marques dos Reis Mello', `Atualizou o profissional ${name}`, 'Configurações');
    } else {
      TEAM.push({ id: nextId('t', TEAM), ...patch, role: patch.role || 'Profissional da equipe', short: patch.short || 'Equipe', tone: values.tone || 'green' });
      addLog('Maycon Marques dos Reis Mello', `Adicionou o profissional ${name}`, 'Configurações');
    }
    state.removedProfessionals = (state.removedProfessionals || []).filter(item => item !== name);
    savePrefs();
    closeModal();
    render(true);
    toast('Equipe atualizada.');
    return;
  }

  if (kind === 'unit-hours-save') {
    const open = String(values.open || '').trim();
    const close = String(values.close || '').trim();
    if (!/^\d{2}:\d{2}$/.test(open) || !/^\d{2}:\d{2}$/.test(close)) {
      toast('Informe a abertura e o fechamento da unidade.', 'error');
      return;
    }
    if (close <= open) {
      toast('O fechamento precisa ser depois da abertura.', 'error');
      return;
    }
    const rawDays = Array.isArray(values.days) ? values.days : values.days ? [values.days] : [];
    const days = Array.from(new Set(rawDays.map(Number).filter(day => Number.isInteger(day) && day >= 0 && day <= 6)));
    if (!days.length) {
      toast('Marque pelo menos um dia de funcionamento.', 'error');
      return;
    }
    state.settings.unitHoursOpen = open;
    state.settings.unitHoursClose = close;
    state.settings.unitHoursDays = days;
    state.settings.unitHours = unitHoursLabel(open, close, days);
    savePrefs();
    addLog('Maycon Marques dos Reis Mello', 'Atualizou o horário de funcionamento da unidade', 'Configurações');
    closeModal();
    render(true);
    toast('Horário da unidade atualizado.');
    return;
  }

  if (kind === 'comms-window-save') {
    const start = String(values.start || '').trim();
    const end = String(values.end || '').trim();
    if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) {
      toast('Informe os dois horários da janela de mensagens.', 'error');
      return;
    }
    if (end <= start) {
      toast('O último horário precisa ser depois do primeiro.', 'error');
      return;
    }
    state.settings.commsStart = start;
    state.settings.commsEnd = end;
    savePrefs();
    addLog('Maycon Marques dos Reis Mello', `Atualizou a janela de mensagens para ${commsWindowLabel()}`, 'Configurações');
    closeModal();
    render(true);
    toast(`Janela de mensagens: ${commsWindowLabel()}.`);
    return;
  }

  if (kind === 'password-save') {
    const next = normalizeLockCode(values.next);
    const confirm = normalizeLockCode(values.confirm);
    if (!isLockCodeValid(next)) {
      toast('Use 4 caracteres: letras maiúsculas e números de 1 a 9.', 'error');
      return;
    }
    if (next !== confirm) {
      toast('A confirmação não confere com a nova senha.', 'error');
      return;
    }
    const apply = () => lockPasswordHash(next).then(hash => {
      state.lockHash = hash;
      savePrefs();
      addLog((currentProfessional() || {}).name || 'Usuário', 'Definiu a senha de abertura do programa', 'Segurança');
      closeModal();
      render(true);
      toast(state.settings['open-password']
        ? 'Senha de abertura atualizada.'
        : 'Senha definida. Ative a "Senha de abertura" para pedi-la ao abrir.');
    });
    if (state.lockHash) {
      if (!isLockCodeValid(normalizeLockCode(values.current))) {
        toast('Digite a senha atual de 4 caracteres.', 'error');
        return;
      }
      lockPasswordHash(String(values.current || '')).then(hash => {
        if (hash !== state.lockHash) {
          toast('A senha atual não confere.', 'error');
          return;
        }
        apply();
      });
      return;
    }
    apply();
    return;
  }

  if (kind === 'caregiver-save') {
    const patient = patientById(values.patient || form.dataset.patient);
    const name = String(values.name || '').trim();
    if (!patient) {
      toast('Cadastro não encontrado.', 'error');
      return;
    }
    if (!name) {
      toast('Informe o nome do cuidador(a).', 'error');
      return;
    }
    state.caregivers = state.caregivers || {};
    state.caregivers[patient.id] = {
      name,
      relation: String(values.relation || '').trim() || 'Cuidador(a)',
      phone: String(values.phone || '').trim(),
      patientId: values.member || '',
      at: stampNow()
    };
    savePrefs();
    addLog((currentProfessional() || {}).name || 'Usuário', `Definiu ${name} como cuidador(a) de ${patient.name}`, 'Cadastros');
    closeModal();
    render(true);
    toast('Cuidador(a) salvo.');
    return;
  }

  if (kind === 'merge-confirm') {
    const pair = DUPLICATE_PAIRS.find(item => item.id === values.pair) || DUPLICATE_PAIRS[0];
    addLog('Maycon Marques dos Reis Mello', `Enviou a unificação de ${pair.left.cadastro} e ${pair.right.cadastro} para revisão`, 'Cadastros');
    closeModal();
    toast('Unificação registrada. Nada foi apagado e a equipe pode revisar.');
    return;
  }

  if (kind === 'siss-settings') {
    const siss = state.integrations.siss;
    const slot = values.slot === 'apoio' ? 'apoio' : 'principal';
    const user = String(values.user || '').trim();
    const password = String(values.password || '').trim();
    const challenge = String(values.challenge || '').trim() ? cleanChallenge(values.challenge) : '';
    if (!user || !password) {
      toast('Preencha o usuário e a senha do SissOnline.', 'error');
      return;
    }
    if (!/^\d+$/.test(user) || !/^\d+$/.test(password)) {
      toast('Usuário e senha do SissOnline aceitam somente números.', 'error');
      return;
    }
    if (!challenge || !(typeof sissChallengeValid === 'function' ? sissChallengeValid(challenge) : true)) {
      toast('Informe as 16 células do desafio desta conta (1:A a 4:D).', 'error');
      return;
    }
    if (typeof sissAccountWrite === 'function') {
      sissAccountWrite(slot, { user, password, challenge });
    } else if (slot === 'apoio' && typeof sissExtraSave === 'function') {
      sissExtraSave({ user, password, challenge });
    } else if (typeof sissAccessSave === 'function') {
      sissAccessSave({ user, password, challenge });
    }
    if (slot === 'principal') {
      siss.user = user;
      siss.unit = values.unit || siss.unit;
      siss.environment = values.environment || siss.environment;
      siss.passwordSaved = true;
      siss.configured = Boolean(siss.user && siss.passwordSaved);
      siss.status = siss.status === 'reachable' ? 'reachable' : 'pending';
    }
    const outroSlot = slot === 'principal' ? 'apoio' : 'principal';
    const outroLivre = typeof sissAccountRead === 'function' && !sissAccountRead(outroSlot);
    state.sissAccountSlot = outroLivre ? outroSlot : slot;
    savePrefs();
    addLog('Maycon Marques dos Reis Mello', `Salvou a conta ${slot === 'apoio' ? 'de apoio' : 'principal'} do SissOnline neste computador`, 'Integrações');
    render(true);
    toast(slot === 'apoio'
      ? 'Conta de apoio salva. O Jaci usa esta conta só quando a principal não vê um relatório.'
      : 'Credenciais do SissOnline salvas neste computador. O desafio também fica salvo e pode ser apagado no cartão de busca.');
    return;
  }

  if (kind === 'arboviroses-settings') {
    const arbo = state.integrations.arboviroses;
    const email = String(values.email || '').trim();
    if (!email) {
      toast('Informe o e-mail ou usuário das Arboviroses.', 'error');
      return;
    }
    arbo.url = String(values.url || ARBOVIROSES_URL).trim();
    arbo.email = email;
    if (secretProvided(values.password)) arbo.passwordSaved = true;
    arbo.configured = Boolean(arbo.email && arbo.passwordSaved);
    arbo.status = arbo.configured ? 'connected' : 'pending';
    savePrefs();
    addLog('Maycon Marques dos Reis Mello', 'Salvou as credenciais das Arboviroses neste computador', 'Integrações');
    render(true);
    toast(arbo.configured
      ? 'Login das Arboviroses salvo. O Jaci usará esta sessão ao abrir o painel.'
      : 'E-mail salvo. Falta a senha para concluir o login.');
    return;
  }

  if (kind === 'sissauto-settings') {
    const cfg = state.integrations.sissauto;
    cfg.agente = String(values.agente || '').trim();
    cfg.unidade = String(values.unidade || '').trim();
    cfg.bairro = String(values.bairro || '').trim();
    cfg.microarea = String(values.microarea || '').trim();
    if (!cfg.agente || !cfg.unidade || !cfg.bairro) {
      toast('Informe o nome completo do agente, a unidade e o bairro de atendimento.', 'error');
      return;
    }
    savePrefs();
    addLog('Maycon Marques dos Reis Mello', 'Atualizou os dados do formulário oficial das Arboviroses', 'Integrações');
    render(true);
    toast('Dados do plano salvos. O próximo envio já usa estes valores.');
    return;
  }

  if (kind === 'siss-import') {
    /* O cartão, a senha e o desafio agora ficam em Configurações →
       Integrações. Aqui só se escolhe o período e o que buscar. */
    runSissAgendaImport(form);
    return;
  }

  if (kind === 'unlock-app') {
    unlockApp();
    return;
  }
});

/* ---------- Inputs / filtros ---------- */

document.addEventListener('input', event => {
  const target = event.target;
  if (target.matches('[data-lock-code]')) {
    const limite = Number(target.maxLength) > 0 ? Number(target.maxLength) : 4;
    const limpo = String(target.value || '').toUpperCase().replace(/[^A-Z1-9]/g, '').slice(0, limite);
    if (target.value !== limpo) target.value = limpo;
    return;
  }
  if (target.matches('[data-onboarding-input]')) {
    onboardingInput(target.dataset.onboardingInput, target.value);
    return;
  }
  if (target.matches('[data-consulta-search]')) {
    state.consultas.query = target.value;
    state.consultas.limit = 200;
    consultaRefresh();
    return;
  }
  if (target.matches('[data-territory-search]')) {
    const termo = normalize(target.value);
    const linhas = document.querySelectorAll('.territory-table tbody tr');
    let visiveis = 0;
    linhas.forEach(linha => {
      const combina = !termo || normalize(linha.textContent).includes(termo);
      linha.hidden = !combina;
      if (combina) visiveis += 1;
    });
    const tabela = document.querySelector('.territory-table');
    if (tabela) tabela.classList.toggle('is-search-empty', Boolean(termo) && !visiveis);
    return;
  }
  if (target.id === 'global-search') {
    updateSearchChrome();
    renderSearchResults(target.value);
    return;
  }
  if (target.matches('[data-registry-search]')) {
    state.registryQuery = target.value;
    state.registryLimit = state.largeBase ? 40 : 60;
    refreshRegistryList();
    return;
  }
  if (target.matches('[data-thread-search]')) {
    state.threadQuery = target.value;
    const body = document.getElementById('thread-list-body');
    if (body) body.innerHTML = threadList();
    return;
  }
  if (target.matches('[data-group-member-search]')) {
    const picker = target.closest('#group-member-picker');
    if (picker) refreshGroupMemberPicker(picker, target.value);
    return;
  }
  if (target.matches('[data-ap-base-search]')) {
    if (typeof apBaseSearchInput === 'function') apBaseSearchInput(target);
    return;
  }
  if (target.matches('[data-visit-search]')) {
    state.visitQuery = target.value;
    state.visitPage = 1;
    const list = document.getElementById('visit-address-list');
    if (list) list.innerHTML = visitAddressList();
    const hint = document.querySelector('[data-visit-scope-hint]');
    if (hint) hint.innerHTML = `${icon('info')}${esc(visitScopeHint(visibleVisitGroups().length, visibleVisitTotal()))}`;
    return;
  }
});
/* Máscaras de digitação. O valor salvo é sempre limpo: o usuário do SissOnline
   fica só com números e o desafio do cartão perde apenas os espaços de
   separação no formato compacto. Maiúsculas, minúsculas e símbolos são
   preservados: o desafio é conferido pelo site e diferencia caixa. */
function maskDigits(value) { return String(value || '').replace(/\D/g, ''); }
function cleanChallenge(value) {
  return typeof sissChallengeSaveValue === 'function'
    ? sissChallengeSaveValue(value)
    : String(value || '').trim();
}
function maskChallenge(value) {
  if (String(value || '').indexOf('=') >= 0) return String(value || '');
  const clean = cleanChallenge(value);
  return clean.replace(/(.{4})/g, '$1 ').trim();
}
document.addEventListener('input', event => {
  const el = event.target;
  if (!el || !el.matches) return;
  if (el.id === 'terr-diag-query') {
    if (typeof terrFilterDiagnosisSuggestions === 'function') terrFilterDiagnosisSuggestions(el.value);
    return;
  }
  if (el.matches('[data-reports-search]')) {
    reportsSearch(el.value);
    return;
  }
  if (el.matches('[data-faxina-filter="q"]')) {
    FAXINA_FILTER.q = el.value;
    FAXINA_FILTER.limit = 120;
    renderFaxinaTable();
    return;
  }
  if (el.matches('[data-mask="digits"]')) {
    const limit = Number(el.getAttribute('maxlength')) || 11;
    const next = maskDigits(el.value).slice(0, limit);
    if (next !== el.value) el.value = next;
    if (el.matches('[data-siss-required]')) {
      const form = el.closest('form[data-form="siss-settings"]');
      const botao = form ? form.querySelector('[data-siss-save]') : null;
      if (botao) {
        const completo = ['user', 'password', 'challenge'].every(name => {
          const campo = form.querySelector(`[name="${name}"]`);
          return campo && String(campo.value || '').trim().length > 0;
        });
        botao.disabled = !completo;
      }
    }
    return;
  }
  if (el.matches('[data-mask="challenge"]')) {
    const next = maskChallenge(el.value);
    if (next !== el.value) el.value = next;
    return;
  }
  if (el.matches('[data-siss-required]')) {
    const form = el.closest('form[data-form="siss-settings"]');
    const botao = form ? form.querySelector('[data-siss-save]') : null;
    if (botao) {
      const completo = ['user', 'password', 'challenge'].every(name => {
        const campo = form.querySelector(`[name="${name}"]`);
        return campo && String(campo.value || '').trim().length > 0;
      });
      botao.disabled = !completo;
    }
    return;
  }
  /* DUM preenche a DPP na hora: 280 dias, como no Caderno de Cuidado. */
  const careForm = el.closest('#care-person-form');
  if (careForm && el.name === 'dum') {
    const dpp = careForm.querySelector('[name="dpp"]');
    const weeksCell = careForm.querySelector('[data-care-calc="weeks"]');
    const dppCell = careForm.querySelector('[data-care-calc="dpp"]');
    const valid = /^\d{4}-\d{2}-\d{2}$/.test(el.value);
    if (!valid) return;
    const dppDate = addDays(el.value, 280);
    if (dpp) dpp.value = dppDate;
    if (dppCell) dppCell.textContent = fmtDate(dppDate);
    if (weeksCell) {
      const days = Math.floor((parseISO(TODAY) - parseISO(el.value)) / 86400000);
      weeksCell.textContent = days >= 0 && days <= 315 ? `${Math.floor(days / 7)} semanas` : (days > 315 ? `DPP ${fmtDate(dppDate)}` : 'Data no futuro');
    }
  }
  if (careForm && el.name === 'dpp') {
    /* DPP e DUM são a mesma conta (280 dias): editar a DPP atualiza a DUM
       para a ficha não guardar as duas datas discordando. */
    const dum = careForm.querySelector('[name="dum"]');
    const weeksCell = careForm.querySelector('[data-care-calc="weeks"]');
    const dppCell = careForm.querySelector('[data-care-calc="dpp"]');
    const valid = /^\d{4}-\d{2}-\d{2}$/.test(el.value);
    if (!valid) return;
    if (dum) dum.value = addDays(el.value, -280);
    if (dppCell) dppCell.textContent = fmtDate(el.value);
    if (weeksCell) {
      const base = addDays(el.value, -280);
      const days = Math.floor((parseISO(TODAY) - parseISO(base)) / 86400000);
      weeksCell.textContent = days >= 0 && days <= 315 ? `${Math.floor(days / 7)} semanas` : (days > 315 ? `DPP ${fmtDate(el.value)}` : 'Data no futuro');
    }
  }
});
document.addEventListener('change', event => {
  const target = event.target;
  /* A busca de diagnósticos só filtra as caixas de sugestão: marcar e
     desmarcar não apaga o texto digitado nem obriga a reescrever a mesma
     palavra. */
  if (target.matches && target.matches('input[data-terr-diag-value]')) {
    if (typeof terrToggleDiagnosis === 'function') terrToggleDiagnosis(target.value, target.checked);
    return;
  }
  if (target.id === 'terr-diag-group') {
    if (typeof territoriosApplyDiagnosis === 'function') territoriosApplyDiagnosis();
    return;
  }
  if (target.matches('[data-group-meeting]')) {
    const group = groupById(target.dataset.groupMeeting || state.groupFocus);
    if (!group) return;
    if (!state.groupMeetingDates) state.groupMeetingDates = {};
    state.groupMeetingDates[group.id] = target.value;
    if (state.groupFocus === group.id && document.getElementById('group-common-attendance')) {
      groupCommonRefreshMeeting(group);
    } else {
      openGroupDrawer(group.id);
    }
    return;
  }
  if (target.matches('[data-faxina-filter]') && target.dataset.faxinaFilter !== 'q') {
    FAXINA_FILTER[target.dataset.faxinaFilter] = target.value;
    FAXINA_FILTER.limit = 120;
    renderFaxinaBody();
    return;
  }
  if (target.matches('[data-onboarding-select]')) {
    onboardingSelect(target.dataset.onboardingSelect, target.value);
    return;
  }
  if (target.matches('[data-siss-auto-refresh]')) {
    state.settings.sissAutoRefresh = target.checked;
    if (!target.checked) state.settings.sissAutoRefreshDate = '';
    savePrefs();
    if (target.checked && typeof sissAccessComplete === 'function' && !sissAccessComplete(sissAccessLoad())) {
      toast('Para manter atualizado, o cartão, a senha e o desafio precisam estar preenchidos.', 'error');
    } else if (target.checked) {
      toast('A agenda será buscada sozinha na primeira abertura do dia.');
    }
    return;
  }
  if (target.matches('[data-caregiver-member]')) {
    const option = target.selectedOptions && target.selectedOptions[0];
    const form = target.closest('form');
    if (option && option.value && form) {
      const nameInput = form.querySelector('[name="name"]');
      const phoneInput = form.querySelector('[name="phone"]');
      if (nameInput) nameInput.value = option.textContent.trim();
      if (phoneInput && !phoneInput.value) phoneInput.value = option.dataset.phone || '';
    }
    return;
  }
  if (target.matches('[data-registry-micro]')) {
    state.registryMicro = target.value;
    state.registryLimit = 40;
    render(true);
    return;
  }
  if (target.matches('[data-registry-area]')) {
    state.registryArea = target.value;
    state.registryLimit = 40;
    render(true);
    return;
  }
  if (target.matches('[data-saved-day]')) {
    const date = target.dataset.savedDay;
    state.savedDaySelection = (Array.isArray(state.savedDaySelection) ? state.savedDaySelection : []).filter(item => item !== date);
    if (target.checked) state.savedDaySelection.push(date);
    const row = target.closest('.saved-day-row');
    if (row) row.classList.toggle('is-selected', target.checked);
    updateSavedDayActions();
    return;
  }
  if (target.matches('[data-care-consult]')) {
    const patientId = target.dataset.patient || '';
    const entryId = target.dataset.entry || '';
    if (!patientId || !entryId) return;
    const record = careRecord(patientId, true);
    if (target.checked) record.consults[entryId] = 'in';
    else record.consults[entryId] = 'out';
    record.updatedAt = new Date().toISOString();
    savePrefs();
    if (target.closest('#care-person-form')) {
      const row = target.closest('.care-recent-item');
      if (row) {
        row.classList.toggle('is-out', !target.checked);
        const stateLabel = row.querySelector('.care-recent-state');
        if (stateLabel) stateLabel.textContent = target.checked ? 'No cálculo' : 'Fora do cálculo';
      }
      const form = target.closest('#care-person-form');
      carePersonRefreshCalc(patientId, form ? form.dataset.group || '' : '');
      return;
    }
    render(true);
    return;
  }
  if (target.matches('[data-group-member-filter]')) {
    if (typeof groupMembersSetPriority === 'function') groupMembersSetPriority(target);
    return;
  }
  if (target.matches('.care-switch input[type="radio"]')) {
    const month = target.closest('.care-month');
    if (month) {
      const label = month.querySelector('small');
      if (label) label.textContent = target.value === 'M' ? 'Médica' : target.value === 'E' ? 'Enfermeira' : 'Alterna';
    }
    const phase = target.closest('.care-phase');
    if (phase) {
      const result = phase.querySelector('.care-phase-result');
      if (result) result.textContent = target.value === 'M' ? 'Médica' : target.value === 'E' ? 'Enfermeira' : 'Médica/Enfermeira';
    }
    return;
  }
  if (target.matches('.care-posture input[type="radio"]')) {
    const list = target.closest('.care-posture-list');
    if (list) list.querySelectorAll('.care-posture').forEach(item => item.classList.toggle('is-on', item.contains(target)));
    return;
  }
  if (target.matches('#group-member-picker input[data-group-member-option]')) {
    const picker = target.closest('#group-member-picker');
    const id = target.value;
    if (!picker || !id) return;
    const selection = groupMemberSelection();
    if (target.checked) selection.add(id); else selection.delete(id);
    const option = target.closest('.group-member-option');
    if (option) option.classList.toggle('is-selected', target.checked);
    const count = picker.querySelector('[data-group-member-count]') || document.querySelector('[data-group-member-count]');
    if (count) count.textContent = groupMemberCountText(selection.size);
    if (typeof groupMemberSyncInputs === 'function') groupMemberSyncInputs(picker);
    if (typeof groupMemberToggleLabel === 'function') groupMemberToggleLabel(picker);
    return;
  }
  if (target.closest('#group-form') && ['type', 'frequency', 'monthMode'].includes(target.name)) {
    updateGroupScheduleForm();
    return;
  }
  if (target.matches('[data-visit-select]')) {
    const ids = String(target.dataset.visits || '').split(',').filter(Boolean);
    if (target.checked) {
      ids.forEach(id => { if (!state.visitSelection.includes(id)) state.visitSelection.push(id); });
    } else {
      state.visitSelection = state.visitSelection.filter(visitId => !ids.includes(visitId));
    }
    render(true);
    return;
  }
  if (target.matches('[data-visit-date]')) {
    state.visitDate = target.value || TODAY;
    state.visitSelection = [];
    state.visitStreet = 'todas';
    render(true);
    return;
  }
  if (target.matches('[data-visit-street]')) {
    state.visitStreet = target.value;
    state.visitSelection = [];
    state.visitPage = 1;
    render(true);
    return;
  }
  if (target.matches('[data-agenda-professional]')) {
    state.agendaProfessional = target.value;
    render(true);
    return;
  }
  if (target.matches('[data-agenda-type]')) {
    state.agendaType = target.value;
    render(true);
    return;
  }
  if (target.matches('[data-agenda-scope]')) {
    const name = target.dataset.agendaScope;
    const me = typeof currentProfessional === 'function' ? currentProfessional() : null;
    const mode = target.value;
    state.agendaScopes = state.agendaScopes || {};
    const nextScope = typeof agendaScopeForMode === 'function'
      ? agendaScopeForMode(mode, me)
      : { mode: 'all' };
    state.agendaScopes[name] = nextScope;
    savePrefs();
    render(true);
    toast(nextScope.mode === 'all' ? `Todos os agendamentos de ${name.split(/\s+/)[0]}.` : `Filtro de ${name.split(/\s+/)[0]} salvo.`);
    return;
  }
  if (target.matches('[data-agenda-scope-team]')) {
    const name = target.dataset.agendaScopeTeam;
    state.agendaScopes = state.agendaScopes || {};
    state.agendaScopes[name] = { mode: 'team', team: target.value };
    savePrefs();
    render(true);
    return;
  }
  if (target.matches('[data-agenda-scope-micro]')) {
    const name = target.dataset.agendaScopeMicro;
    state.agendaScopes = state.agendaScopes || {};
    state.agendaScopes[name] = { mode: 'microarea', microarea: target.value };
    savePrefs();
    render(true);
    return;
  }
  if (target.matches('[data-rule]')) {
    const rule = RULES.find(item => item.id === target.dataset.rule);
    if (rule) {
      rule.on = target.checked;
      addLog('Maycon Marques dos Reis Mello', `${target.checked ? 'Ativou' : 'Desativou'} a regra ${rule.title}`, 'Avisos');
      toast(`${rule.title} ${target.checked ? 'ativada' : 'desativada'}.`);
    }
    return;
  }
  if (target.matches('[data-consulta]')) {
    const key = target.dataset.consulta;
    state.consultas[key] = target.value;
    state.consultas.limit = 200;
    savePrefs();
    /* Trocar a especialidade muda a lista de profissionais visível; a
       página inteira precisa ser redesenhada para os chips acompanharem. */
    if (key === 'specialty') render(true);
    else consultaRefresh();
    return;
  }
  if (target.matches('[data-consulta-note]')) {
    state.consultasNotes[target.dataset.consultaNote] = target.value;
    savePrefs();
    return;
  }
  if (target.matches('[data-setting-select]')) {
    state.settings[target.dataset.settingSelect] = Number(target.value) || 0;
    applyPrefs();
    savePrefs();
    if (target.dataset.settingSelect === 'lockMinutes') render(true);
    toast('Preferência atualizada.');
    return;
  }
  if (target.matches('[data-setting]')) {
    /* A senha de abertura não pode ser ligada sem uma senha definida. */
    if (target.dataset.setting === 'open-password' && target.checked && !state.lockHash) {
      target.checked = false;
      state.settings['open-password'] = false;
      savePrefs();
      toast('Defina uma senha de 4 caracteres antes de ativar.', 'error');
      openPasswordModal();
      return;
    }
    state.settings[target.dataset.setting] = target.checked;
    applyPrefs();
    savePrefs();
    /* A descrição e o bloqueio por inatividade dependem deste interruptor. */
    if (target.dataset.setting === 'open-password') {
      render(true);
      toast(target.checked ? 'Senha de abertura ativada.' : 'Senha de abertura desativada.');
      return;
    }
    toast('Preferência atualizada.');
    return;
  }
  if (target.matches('#bi-file')) {
    if (target.files && target.files.length) openSissBaseImport();
    return;
  }
  if (target.matches('#sheet-file')) {
    if (target.files && target.files.length) {
      toast('A leitura de planilhas livres ainda não está disponível. Use os relatórios do SISS na Central de importações.', 'error');
    }
    return;
  }
  if (target.matches('#campaign-form select[name="template"]')) {
    const template = TEMPLATES.find(item => item.id === target.value);
    const area = document.querySelector('#campaign-form [data-campaign-message]');
    if (template && area) area.value = template.text;
    return;
  }
  if (target.matches('[data-campaign]')) return;
});

/* ---------- Listas com atualização local ---------- */

function updateSavedDayActions() {
  const selected = savedDaySelected();
  const label = document.querySelector('[data-saved-day-count]');
  if (label) label.textContent = selected.length
    ? `${selected.length} dia${selected.length === 1 ? '' : 's'} selecionado${selected.length === 1 ? '' : 's'}`
    : 'Nenhum dia selecionado';
  const openBtn = document.querySelector('[data-action="visit-day-open-selected"]');
  if (openBtn) openBtn.disabled = selected.length !== 1;
  const deleteBtn = document.querySelector('[data-action="visit-day-delete-selected"]');
  if (deleteBtn) deleteBtn.disabled = !selected.length;
  document.querySelectorAll('[data-action="visit-send-days"]').forEach(btn => {
    btn.disabled = !selected.length;
    btn.title = selected.length
      ? `Enviar ${selected.length === 1 ? 'o dia marcado' : 'os dias marcados'}`
      : 'Marque pelo menos um dia salvo para enviar';
  });
}
function refreshRegistryList() {
  const filtered = registryIsFiltered();
  const list = filteredPatients();
  const selectedIndex = list.findIndex(item => item.id === state.patientId);
  const pageSize = state.largeBase ? 40 : 60;
  const limit = Math.max(Number(state.registryLimit) || pageSize, selectedIndex + 1);
  const visible = list.slice(0, limit);
  const rows = document.querySelector('.patient-rows');
  if (rows) {
    rows.hidden = !filtered;
    rows.innerHTML = list.length ? visible.map(patientRow).join('') : '<div class="list-empty">Nenhum cadastro corresponde a este recorte.</div>';
  }
  const empty = document.querySelector('.registry-empty-state');
  if (empty) empty.hidden = filtered;
  const count = document.querySelector('.list-count');
  if (count) {
    count.hidden = !filtered;
    count.textContent = `${list.length.toLocaleString('pt-BR')} pessoa${list.length === 1 ? '' : 's'} encontrada${list.length === 1 ? '' : 's'}${state.largeBase ? ` • mostrando ${visible.length.toLocaleString('pt-BR')}` : ''}`;
  }
  const more = document.querySelector('.registry-more');
  if (more) {
    more.hidden = !filtered || list.length <= visible.length;
    more.innerHTML = filtered && list.length > visible.length
      ? `<button class="btn btn-secondary btn-block" data-action="registry-more" type="button">${icon('chevron-down')}Mostrar mais ${Math.min(pageSize, list.length - visible.length).toLocaleString('pt-BR')} de ${list.length.toLocaleString('pt-BR')}</button>`
      : '';
  }
  revealSelectedPatient();
}

/* ---------- Eventos de clique ---------- */

document.addEventListener('click', event => {
  const skipLink = event.target.closest('.skip-link');
  if (skipLink) {
    event.preventDefault();
    const content = document.getElementById('content');
    if (content) content.focus();
    return;
  }
  const searchIndex = event.target.closest('[data-search-index]');
  if (searchIndex) {
    runSearchItem(Number(searchIndex.dataset.searchIndex));
    return;
  }
  const searchQuery = event.target.closest('[data-search-query]');
  if (searchQuery) {
    const input = document.getElementById('global-search');
    if (input) {
      input.value = searchQuery.dataset.searchQuery;
      updateSearchChrome();
      renderSearchResults(input.value);
      input.focus();
    }
    return;
  }

  const actionEl = event.target.closest('[data-action]');
  if (actionEl) {
    dispatchAction(actionEl.dataset.action, actionEl);
    return;
  }
  const navEl = event.target.closest('[data-nav]');
  if (navEl) {
    navigate(navEl.dataset.nav, { registryFilter: navEl.dataset.filter || undefined });
    return;
  }
  const copyEl = event.target.closest('[data-copy]');
  if (copyEl) {
    /* Telefone, CPF, CNS e cadastro vão para a área de transferência só com
       os números: o formato bonito é para ler, não para colar em outro site. */
    const raw = copyEl.dataset.copy || '';
    const value = onlyDigits(raw) || raw;
    copyText(value);
    toast(`Copiado: ${value}`);
    return;
  }
  /* O marcador de acompanhamento fica dentro de uma linha que também tem
     data-patient; o clique nele marca/desmarca e não abre o cadastro. */
  if (event.target.closest('[data-care-consult]')) return;
  /* Dentro de um formulário, o clique pertence ao campo. Formulários carregam
     data-patient/data-group para o envio, e isso não pode abrir o cadastro nem
     trocar de aba quando a pessoa clica em DUM, data de nascimento ou no
     marcador de pausa. Botões com data-action são tratados antes. */
  if (event.target.closest('form')) return;
  const patientEl = event.target.closest('[data-patient]');
  if (patientEl) {
    closeModal();
    closeDrawer();
    navigate('cadastros', { patientId: patientEl.dataset.patient, recordTab: 'calendario' });
    return;
  }
  const groupEl = event.target.closest('[data-group]');
  if (groupEl) {
    const targetGroup = groupById(groupEl.dataset.group);
    if (targetGroup) {
      closeDrawer();
      state.groupFocus = targetGroup.id;
      if (groupCareKind(targetGroup)) state.groupCareTab = 'pessoas';
      if (state.page !== 'grupos') navigate('grupos');
      else render();
    }
    return;
  }
  const eventEl = event.target.closest('[data-event]');
  if (eventEl) {
    openEventModal(eventEl.dataset.event);
    return;
  }
  const reportEl = event.target.closest('[data-report]');
  if (reportEl) {
    openReport(reportEl.dataset.report);
    return;
  }
  const campaignEl = event.target.closest('[data-campaign]');
  if (campaignEl) {
    openCampaignDetail(campaignEl.dataset.campaign);
    return;
  }
  const searchWrap = document.getElementById('search-wrap');
  if (searchWrap && !searchWrap.contains(event.target)) hideSearch();
});

/* ---------- Teclado ---------- */

document.addEventListener('keydown', event => {
  const key = event.key;
  if (document.getElementById('terms-modal') || document.getElementById('exit-screen')) {
    if (key === 'Escape') event.preventDefault();
    return;
  }
  const searchWrap = document.getElementById('search-wrap');
  const searchOpen = searchWrap && searchWrap.classList.contains('has-query');
  if ((event.ctrlKey || event.metaKey) && normalize(key) === 'f') {
    event.preventDefault();
    focusSearch();
    return;
  }
  if (key === 'Escape') {
    if (document.getElementById('lock-screen')) return;
    if (document.getElementById('modal-root')?.innerHTML) {
      closeModal();
      return;
    }
    if (document.getElementById('drawer-root')?.innerHTML) {
      closeDrawer();
      return;
    }
    const results = document.getElementById('search-results');
    if (results && !results.hidden) {
      hideSearch();
      return;
    }
    closeMobileNav();
    return;
  }
  const active = document.activeElement;
  const typing = active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT');
  if (key === '/' && !typing) {
    event.preventDefault();
    focusSearch();
    return;
  }
  if ((key === 'ArrowDown' || key === 'ArrowUp') && searchOpen) {
    event.preventDefault();
    if (!searchItems.length) return;
    const delta = key === 'ArrowDown' ? 1 : -1;
    searchActive = (searchActive + delta + searchItems.length) % searchItems.length;
    document.querySelectorAll('.search-result').forEach(node => {
      node.classList.toggle('is-highlighted', Number(node.dataset.searchIndex) === searchActive);
    });
    const node = document.querySelector(`.search-result[data-search-index="${searchActive}"]`);
    if (node) node.scrollIntoView({ block: 'nearest' });
    return;
  }
  if (key === 'Enter' && searchOpen && !typing) {
    if (searchActive >= 0) {
      event.preventDefault();
      runSearchItem(searchActive);
    }
  }
});

document.addEventListener('keydown', event => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  const personLink = event.target.closest('.attendance-person[data-patient]');
  if (!personLink) return;
  event.preventDefault();
  closeDrawer();
  navigate('cadastros', { patientId: personLink.dataset.patient, recordTab: 'calendario' });
});

document.addEventListener('keydown', event => {
  if (event.key === 'Enter' && event.target && event.target.id === 'terr-diag-query') {
    event.preventDefault();
    /* Enter marca ou desmarca a primeira sugestão visível; o texto continua
       no campo para escolher as próximas. */
    const primeira = document.querySelector('#terr-diag-options input[data-terr-diag-value]');
    if (primeira) {
      primeira.checked = !primeira.checked;
      primeira.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return;
  }
  const input = document.getElementById('global-search');
  if (!input || event.target !== input) return;
  if (event.key === 'Enter') {
    event.preventDefault();
    if (searchActive >= 0) runSearchItem(searchActive);
    else if (searchItems.length) runSearchItem(0);
  }
});

/* ---------- Navegação por teclado ----------
   Atalhos globais para voltar/avançar, abrir telas, focar o menu, buscar,
   abrir a ajuda e percorrer abas e listas de botões. Ficam fora dos campos
   de texto, exceto os combos com Alt, que não digitam caracteres. */
const JACI_KEY_PAGES = {
  Digit1: 'hoje', Digit2: 'agenda', Digit3: 'cadastros', Digit4: 'visitas',
  Digit5: 'grupos', Digit6: 'avisos', Digit7: 'consultas', Digit8: 'guias',
  Digit9: 'relatorios', Digit0: 'config'
};

function jaciEmCampoDeTexto(alvo) {
  if (!alvo || !alvo.tagName) return false;
  return alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA' ||
    alvo.tagName === 'SELECT' || Boolean(alvo.isContentEditable);
}
function jaciAtalhosBloqueados() {
  return Boolean(
    document.getElementById('terms-modal') ||
    document.getElementById('exit-screen') ||
    document.getElementById('lock-screen')
  );
}
function jaciHelpShortcut() {
  if (typeof openHelp === 'function') openHelp();
}
window.jaciOpenHelp = jaciHelpShortcut;

function jaciFocarMenuPrincipal() {
  const sidebar = document.getElementById('sidebar');
  if (sidebar && window.innerWidth <= 700) sidebar.classList.add('is-mobile-open');
  const atual = document.querySelector('.nav-item[data-nav].is-active') ||
    document.querySelector('.nav-item[data-nav]');
  if (atual && typeof atual.focus === 'function') atual.focus({ preventScroll: true });
}

function jaciNavegarAtalho(page) {
  if (!PAGE_META[page]) return;
  if (typeof closeModal === 'function') closeModal();
  if (typeof closeDrawer === 'function') closeDrawer();
  navigate(page);
}

document.addEventListener('keydown', event => {
  if (event.defaultPrevented) return;
  const key = event.key;
  if (key === 'F1' || (key === '?' && !jaciEmCampoDeTexto(event.target))) {
    if (jaciAtalhosBloqueados()) return;
    event.preventDefault();
    jaciHelpShortcut();
    return;
  }
  if (jaciAtalhosBloqueados()) return;
  if (event.altKey && !event.ctrlKey && !event.metaKey) {
    const code = String(event.code || '').replace(/^Numpad/, 'Digit');
    if (key === 'ArrowLeft' || code === 'ArrowLeft') {
      event.preventDefault();
      jaciHistoryGo(-1);
      return;
    }
    if (key === 'ArrowRight' || code === 'ArrowRight') {
      event.preventDefault();
      jaciHistoryGo(1);
      return;
    }
    if (key === 'Home' || code === 'Home') {
      event.preventDefault();
      jaciNavegarAtalho('hoje');
      return;
    }
    if ((code || (key.length === 1 ? `Key${key.toUpperCase()}` : '')) === 'KeyM') {
      event.preventDefault();
      jaciFocarMenuPrincipal();
      return;
    }
    const pagina = JACI_KEY_PAGES[code];
    if (pagina) {
      event.preventDefault();
      jaciNavegarAtalho(pagina);
    }
  }
});

/* Setas percorrem os itens do menu lateral; Enter/Espaço abrem o item focado. */
document.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
  const item = event.target && event.target.closest
    ? event.target.closest('.nav .nav-item[data-nav]')
    : null;
  if (!item) return;
  const itens = [...document.querySelectorAll('.nav .nav-item[data-nav]')];
  const indice = itens.indexOf(item);
  if (indice < 0) return;
  let proximo = -1;
  if (event.key === 'ArrowDown' || event.key === 'ArrowRight') proximo = (indice + 1) % itens.length;
  else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') proximo = (indice - 1 + itens.length) % itens.length;
  else if (event.key === 'Home') proximo = 0;
  else if (event.key === 'End') proximo = itens.length - 1;
  if (proximo < 0) return;
  event.preventDefault();
  itens[proximo].focus();
});

/* Abas e listas de navegação: setas movem e ativam a aba vizinha; Home/End
   vão à primeira/última. Se a tela for redesenhada, o foco volta à aba certa. */
function jaciRefocarAbaDepoisDoRender(aba) {
  requestAnimationFrame(() => {
    if (aba.isConnected) return;
    if (document.activeElement && document.activeElement !== document.body) return;
    const atributos = ['data-action', 'data-dim-action', 'data-wa-action', 'data-ap-action', 'data-tab', 'data-step', 'data-view', 'data-mode'];
    const pares = atributos.filter(nome => aba.hasAttribute(nome));
    if (!pares.length) return;
    let seletor = '';
    try {
      seletor = pares.map(([nome, valor]) =>
        `[${nome}="${String(valor).replace(/["\\]/g, '\\$&')}"]`).join('');
      const deNovo = document.querySelector(seletor);
      if (deNovo && typeof deNovo.focus === 'function') deNovo.focus({ preventScroll: true });
    } catch (error) { /* seletor inválido: segue sem refocar */ }
  });
}
document.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
  const botao = event.target && event.target.closest ? event.target.closest('button') : null;
  if (!botao) return;
  const lista = botao.closest('[role="tablist"], .tabs, .record-tabs, .terms-tabs, .ap-tabs, .dim-steps, .settings-nav');
  if (!lista) return;
  const itens = [...lista.querySelectorAll('button')].filter(el => {
    if (el.disabled || el.offsetParent === null) return false;
    if (lista.classList.contains('ap-tabs') && el.dataset.action !== 'ap-view') return false;
    return true;
  });
  const indice = itens.indexOf(botao);
  if (indice < 0) return;
  const vertical = lista.classList.contains('settings-nav');
  let proximo = -1;
  if (event.key === 'ArrowRight' && !vertical) proximo = (indice + 1) % itens.length;
  else if (event.key === 'ArrowLeft' && !vertical) proximo = (indice - 1 + itens.length) % itens.length;
  else if (event.key === 'ArrowDown' && vertical) proximo = (indice + 1) % itens.length;
  else if (event.key === 'ArrowUp' && vertical) proximo = (indice - 1 + itens.length) % itens.length;
  else if (event.key === 'Home') proximo = 0;
  else if (event.key === 'End') proximo = itens.length - 1;
  if (proximo < 0) return;
  event.preventDefault();
  const alvo = itens[proximo];
  alvo.focus();
  alvo.click();
  jaciRefocarAbaDepoisDoRender(alvo);
});

/* Elementos com papel de botão/link que não são <button>/<a> também respondem
   a Enter e Espaço, como os cartões de campanha e os chips de conta SISS. */
document.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key !== 'Enter' && event.key !== ' ') return;
  const alvo = event.target;
  if (!alvo || !alvo.closest) return;
  const papel = alvo.closest('[role="button"], [role="link"]');
  if (!papel || papel !== alvo) return;
  if (papel.matches('button, a[href], input, select, textarea')) return;
  event.preventDefault();
  papel.click();
});

/* The magnifier becomes X and clears the search, as in the original sketch. */
document.addEventListener('click', event => {
  const iconButton = event.target.closest('#search-wrap .search-icon');
  if (!iconButton) return;
  const wrap = document.getElementById('search-wrap');
  if (wrap && wrap.classList.contains('has-query')) clearSearch();
  else focusSearch();
});

/* Keep the tooltip language and mobile behavior tidy. */
document.addEventListener('click', event => {
  const sidebar = document.getElementById('sidebar');
  if (!sidebar || !sidebar.classList.contains('is-mobile-open')) return;
  if (sidebar.contains(event.target) || event.target.closest('[data-action="toggle-mobile-nav"]')) return;
  closeMobileNav();
});

/* ---------- Inicialização ---------- */

/* A tela de abertura nativa mostra a fase real da inicialização. Sem o
   WebView do Jaci (navegador comum) a chamada é ignorada. */
function jaciSplashPhase(texto, progresso) {
  try {
    if (window.chrome && window.chrome.webview && typeof window.chrome.webview.postMessage === 'function') {
      window.chrome.webview.postMessage(`jaci-phase|${progresso || 0}|${texto}`);
    }
  } catch (error) { /* navegador comum: segue sem a tela nativa */ }
}

/* Manda para a tela nativa a MESMA lua da marca lateral, já rasterizada.
   Assim a abertura não mostra um desenho fixo diferente do que a pessoa
   escolheu em Aparência. */
function jaciSplashMoon() {
  try {
    if (!(window.chrome && window.chrome.webview && typeof window.chrome.webview.postMessage === 'function')) return;
    const indice = moonPhaseIndex(new Date());
    const estilo = typeof activeMoonStyle === 'function' ? activeMoonStyle() : 'classico';
    let svg;
    if (estilo === 'classico' || typeof moonIconSvg !== 'function') {
      const desenho = (typeof MOON_PHASES !== 'undefined' && MOON_PHASES[indice] ? MOON_PHASES[indice].desenho : '')
        .replace(/currentColor/g, '#F6F1E7');
      svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="240" height="240">${desenho}</svg>`;
    } else {
      svg = moonIconSvg(estilo, indice, 'abertura')
        .replace(/<svg([^>]*)>/, (marca, atributos) => {
          const limpos = String(atributos)
            .replace(/\swidth="[^"]*"/g, '')
            .replace(/\sheight="[^"]*"/g, '');
          return `<svg${limpos} width="240" height="240">`;
        })
        .replace(/currentColor/g, '#F6F1E7');
    }
    const imagem = new Image();
    imagem.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 240;
        canvas.height = 240;
        canvas.getContext('2d').drawImage(imagem, 0, 0, 240, 240);
        window.chrome.webview.postMessage(`jaci-moon|${canvas.toDataURL('image/png')}`);
      } catch (erro) { /* sem canvas: fica a lua padrão */ }
    };
    imagem.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  } catch (erro) { /* navegador comum: não há tela nativa */ }
}

async function init() {
  const bootInicio = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  jaciSplashPhase('Lendo as preferências…', 8);
  loadPrefs();
  applyPrefs();
  jaciSplashMoon();
  /* Fechar o Jaci no meio de um envio não pode travar a fila para sempre.
     O agendamento volta como "aguardando cota" e retoma sozinho. */
  if (state.wa && typeof waEnsureState === 'function') {
    const wa = waEnsureState();
    wa.running = '';
    (wa.schedules || []).forEach(schedule => {
      if (schedule.status === 'enviando') schedule.status = 'aguardando-cota';
    });
  }
  if (typeof sissApplyPeriodRules === 'function') sissApplyPeriodRules();
  /* A Lua da marca acompanha o dia do computador: redesenha ao abrir e
     quando a data vira, sem depender de recarregar a página. */
  if (typeof renderBrandMoon === 'function') {
    renderBrandMoon();
    let diaDaMarca = new Date().toDateString();
    setInterval(() => {
      const dia = new Date().toDateString();
      if (dia === diaDaMarca) return;
      diaDaMarca = dia;
      renderBrandMoon();
    }, 60000);
  }
  jaciSplashPhase('Carregando a base de cadastros…', 16);
  if (typeof hydrateLocalBase === 'function') await hydrateLocalBase();
  jaciSplashPhase('Base de cadastros pronta', 34);
  const params = new URLSearchParams(location.search);
  const baseParam = params.get('base');
  if (baseParam === 'vazia') LARGE_BASE_META = { total: 0, real: false, packaged: true, note: 'Base vazia de teste.' };
  const realAvailable = typeof LARGE_BASE_META !== 'undefined' && LARGE_BASE_META.total > 0;
  const packaged = typeof LARGE_BASE_META !== 'undefined' && Boolean(LARGE_BASE_META.packaged);
  if (baseParam === 'grande' || baseParam === 'vazia') state.largeBase = true;
  else if (baseParam === 'pequena') state.largeBase = false;
  else if (realAvailable || packaged) state.largeBase = true;
  applyLargeBase(state.largeBase);
  if (typeof applyGroupPrefs === 'function') applyGroupPrefs();
  if (typeof applyCarePrefs === 'function') applyCarePrefs();
  if (state.dataMode === 'empty' || state.dataMode === 'demo') {
    jaciSetDataMode(state.dataMode, { silent: true });
  }
  if (typeof loadTerritory === 'function') {
    loadTerritory();
    applyTerritoryToPatients();
    if (typeof syncTeamWithTerritory === 'function') syncTeamWithTerritory();
    if (typeof refreshGroupsForTerritory === 'function') refreshGroupsForTerritory();
    if (typeof agendaSanitizeProfessionals === 'function') agendaSanitizeProfessionals();
  }
  applyPrefs();
  /* Em branco ou fictício, nada do SISS entra na tela: nem a agenda guardada,
     nem os atendimentos, nem a conferência diária. No modo SISS, a agenda de
     demonstração também sai de cena: valem a agenda baixada e a própria. */
  const sissVisivel = jaciModoSissAtivo();
  if (sissVisivel) EVENTS.length = 0;
  jaciSplashPhase('Abrindo a agenda do SISS…', 42);
  if (sissVisivel && typeof sissStoreLoad === 'function') {
    const stored = await sissStoreLoad();
    if (stored.length) {
      state.agendaSissPreview = true;
      /* A agenda guardada chega depois da primeira montagem dos relatórios:
         refaz os números reais do card de consultas com o histórico completo. */
      if (typeof syncReportsToRealBase === 'function') syncReportsToRealBase();
    }
  }
  jaciSplashPhase('Agenda do SISS pronta', 52);
  /* Atendimentos reais (AT0019, PC0004, AT0056): confirmam consultas da
     agenda e trazem a demanda espontânea, que a agenda não registra. */
  jaciSplashPhase('Lendo os atendimentos do SISS…', 58);
  if (sissVisivel && typeof sissAtendimentosLoad === 'function') {
    try {
      const atendimentos = await sissAtendimentosLoad();
      if (atendimentos.length) {
        if (typeof consultaEntriesCache !== 'undefined') consultaEntriesCache.key = '';
        if (typeof syncReportsToRealBase === 'function') syncReportsToRealBase();
      }
    } catch (error) { /* sem atendimentos guardados: segue */ }
  }
  if (sissVisivel && typeof sissDiagCatalogCarregar === 'function') {
    try {
      const catalogo = await sissDiagCatalogCarregar();
      if (catalogo && catalogo.rows && catalogo.rows.length) {
        state.sissDiagCatalog = catalogo;
        if (typeof sissAplicarCatalogoDiagnosticos === 'function') {
          const aplicados = sissAplicarCatalogoDiagnosticos(catalogo);
          if (aplicados && typeof consultaEntriesCache !== 'undefined') consultaEntriesCache.key = '';
        }
      }
    } catch (error) { /* sem catálogo guardado: segue */ }
  }
  jaciSplashPhase('Atendimentos do SISS prontos', 76);
  /* Primeira abertura do dia: compara a agenda conhecida com quem tem
     consulta agendada/realizada agora e sinaliza quem entrou ou parou.
     Roda uma vez por dia e reaproveita o resultado salvo. */
  jaciSplashPhase('Conferindo a equipe…', 80);
  if (sissVisivel && typeof sissDailyCheck === 'function') {
    try { state.sissDailyCheck = sissDailyCheck(false); } catch (error) { /* não bloqueia a abertura */ }
  }
  jaciSplashPhase('Preparando a tela…', 90);
  render();
  jaciHistoryStart();
  applyHostVersion();
  updateSearchChrome();
  /* A tela de abertura nativa espera este aviso para sair. O tempo fica
     guardado para medir a inicialização sem atrasar o uso. */
  try {
    const bootFim = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    window.__jaciBoot = { ms: Math.round(bootFim - bootInicio), at: Date.now() };
    if (window.chrome && window.chrome.webview && typeof window.chrome.webview.postMessage === 'function') {
      window.chrome.webview.postMessage('jaci-ready');
      window.__jaciReadySent = true;
    }
    diagInfo('app', 'Jaci aberto', {
      aberturaMs: Math.round(bootFim - bootInicio),
      base: typeof PATIENTS !== 'undefined' ? PATIENTS.length : undefined,
      agenda: typeof EVENTS !== 'undefined' ? EVENTS.length : undefined,
      modo: state.dataMode || 'siss',
      tela: state.page || 'inicio'
    });
  } catch (error) { /* navegador comum: segue sem a tela nativa */ }
  const needsBase = typeof LARGE_BASE_META !== 'undefined' && LARGE_BASE_META.packaged && !(LARGE_BASE_META.total > 0);
  /* "Manter atualizado": na primeira abertura do dia, usa o acesso salvo
     para buscar a agenda antes da verificação. Falhas não atrapalham a
     abertura; a busca manual continua disponível. Sem base baixada, a
     mesma carga busca os cadastros e os demais relatórios. */
  if (state.onboarded && jaciModoSissAtivo() && !params.get('onboarding') &&
      typeof sissPlanoInicial === 'function' && typeof sissNativeAvailable === 'function' && sissNativeAvailable()) {
    setTimeout(() => {
      sissPlanoInicial().then(result => {
        if (!result) return;
        if (result.ok && result.agenda) {
          const eventos = Number(result.agendaEventos) || 0;
          if (eventos > 0) toast(`Agenda atualizada: ${eventos} compromissos.`);
        } else if (result.reason === 'erro') toast('A atualização automática do SISS não terminou. Use "Buscar agora".', 'error');
      }).catch(() => { /* silencioso: a busca manual continua */ });
    }, 2500);
  }
  const skipIntro = params.get('intro') === '0' || (needsBase && state.onboarded);
  if (!skipIntro) startFirstRun();
  /* Senha de abertura: só é exigida quando o usuário definiu uma senha e
     ativou a opção. Sem senha definida, o programa abre direto. */
  if (state.onboarded && state.lockHash && state.settings['open-password']) {
    const modalRoot = document.getElementById('modal-root');
    const onboardingAberto = Boolean(modalRoot && modalRoot.innerHTML);
    if (!onboardingAberto) lockApp({ opening: true });
  }
  if (window.matchMedia) {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = () => { if (state.theme === 'system') applyPrefs(); };
    if (media.addEventListener) media.addEventListener('change', listener);
    else if (media.addListener) media.addListener(listener);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    init().catch(error => {
      diagErro('app', 'Falha ao abrir o Jaci', { erro: jaciDiagMensagemErro(error) });
      console.error(error);
    });
  });
} else {
  init().catch(error => {
    diagErro('app', 'Falha ao abrir o Jaci', { erro: jaciDiagMensagemErro(error) });
    console.error(error);
  });
}
