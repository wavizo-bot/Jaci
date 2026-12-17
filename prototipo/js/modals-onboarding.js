'use strict';

/* ============================================================
   Abertura do programa
   ============================================================
   Nove telas, nesta ordem:
   1. login no SISS (unidade, usuário, senha, desafio) ou VISITANTE
   2. Política de Privacidade
   3. Termos de Serviço
   4. Aviso Legal
   5. nome e equipe de saúde
   6. tipografia e tamanho
   7. paleta de cores
   8. estilo da lua (aleatório por padrão)
   9. boas-vindas e escolha dos dados (vazio, fictício ou SISS)

   Enquanto o usuário lê os termos, o Jaci baixa a agenda e os cadastros do
   SissOnline em segundo plano.
   ============================================================ */

const TERMS_TABS = [
  { id: 'privacidade', label: 'Políticas de Privacidade', icon: 'shield' },
  { id: 'uso', label: 'Termos de Uso', icon: 'file-text' },
  { id: 'legal', label: 'Aviso Legal', icon: 'alert-circle' }
];

/* Relatório usado para listar os nomes da unidade. O Jaci só lê a página
   quando o login já está aberto neste navegador; nada é guardado fora. */
const PEC_REPORTVIEWER_URL = 'https://pec.jundiai.sp.gov.br/reportviewer';
const UNIT_TERRITORY_NAME = 'CLINICA DA FAMILIA II ALMERINDA CHAVES VARJAO';
const TERRITORY_PUBLIC_URL = 'https://raw.githubusercontent.com/wavizo-bot/jaci-territorio/main/equipes.csv';

const ONBOARDING_STEPS = ['login', 'privacidade', 'uso', 'legal', 'identity', 'type', 'palette', 'moon', 'welcome'];

const ONBOARDING = {
  step: 'login',
  userName: '',
  loginUser: '',
  password: '',
  challenge: '',
  unit: UNIT_TERRITORY_NAME,
  showSecrets: false,
  establishment: '',
  names: [],
  teams: [],
  nameSource: '',
  loading: false,
  loginBusy: false,
  loginFailed: false,
  loginError: '',
  loginStep: '',
  error: '',
  territoryLoading: false,
  territoryError: '',
  territorySource: '',
  picked: '',
  pickedTeam: '',
  pickedMicro: '',
  teamManual: false,
  teamQuery: '',
  docs: { privacidade: false, uso: false, legal: false },
  sissOk: false,
  visitor: false,
  sissName: '',
  agendaState: 'idle',
  agendaError: '',
  cadastrosState: 'idle',
  cadastrosNote: '',
  cadastrosDone: 0,
  cadastrosAccesso: null,
  cadastrosUnit: '',
  cadastrosTentativas: 0
};

/* ---------- Textos legais ---------- */

function termsPrivacyHtml() {
  return `
    <h4>Quais dados são coletados</h4>
    <p>O Jaci organiza dados de cadastro e cuidado que a equipe já produz: nome, Cadastro Cidadão, CPF, CNS, data de nascimento, telefone, endereço, equipe, microárea, agenda, visitas, grupos, mensagens e registros de acompanhamento. Também podem ser guardadas as credenciais dos sistemas que a equipe usa, como SissOnline e Arboviroses, quando você decide configurá-las.</p>
    <h4>Como os dados são armazenados</h4>
    <p>Os dados ficam neste computador. O Jaci não usa servidor próprio, telemetria, anúncio ou analytics. Backup em nuvem é opcional e só acontece quando você manda. As credenciais ficam guardadas separadamente das informações clínicas.</p>
    <h4>Como os dados são utilizados</h4>
    <p>As informações são usadas para organizar o cuidado da equipe, produzir agenda, visitas, grupos, avisos e relatórios. Nenhum dado clínico é enviado a terceiros sem uma ação explícita sua. O envio ao SissOnline, às Arboviroses ou ao WhatsApp é sempre iniciado e confirmado por uma pessoa.</p>
    <h4>Seus direitos</h4>
    <p>Você pode solicitar acesso, correção, exportação, arquivamento ou exclusão dos dados, além de revogar consentimentos de comunicação. O Jaci mantém trilha de auditoria das ações e permite exportar a base em formato aberto. O tratamento segue a LGPD (Lei 13.709/2018).</p>
    <h4>Contato do desenvolvedor</h4>
    <p>E-mail: <strong>mmr05@hotmail.com</strong><br>Telefone: <strong>(11) 97883-1938</strong></p>
    <p class="terms-footnote">Este texto é demonstrativo e deve ser revisado juridicamente antes da distribuição comercial.</p>`;
}

function termsUseHtml() {
  return `
    <h4>Como o aplicativo funciona</h4>
    <p>O Jaci é um programa local de organização do cuidado. Ele reúne cadastros, agenda, visitas, grupos, avisos, relatórios e integrações em uma única base. O programa não substitui prontuário oficial, não decide conduta clínica e não faz diagnóstico, prescrição ou internação.</p>
    <h4>Uso permitido</h4>
    <p>O uso é permitido para equipes de saúde e profissionais autorizados, com dados próprios da unidade, consentimento dos pacientes quando exigido e respeito às normas do serviço. Importações, exports, backups e envios externos devem ser feitos por quem tem permissão sobre os dados.</p>
    <h4>O que é proibido</h4>
    <p>É proibido usar o programa para fins ilegais, acessar dados sem autorização, compartilhar senhas ou credenciais, enviar mensagens em massa sem consentimento, inserir informações falsas ou usar o Jaci como única fonte de decisão clínica.</p>
    <h4>Propriedade intelectual</h4>
    <p>O programa, sua identidade visual, textos e código pertencem ao desenvolvedor. A base de dados pertence à unidade que a produziu. A licença de uso não transfere a propriedade do software.</p>
    <h4>Versão de demonstração</h4>
    <p>A versão gratuita de demonstração pode ser usada por <strong>um mês após a primeira instalação</strong>. Depois desse prazo, é necessário adquirir a licença. Contato para licença: <strong>mmr05@hotmail.com</strong> ou <strong>(11) 97883-1938</strong>.</p>`;
}

function termsLegalHtml() {
  return `
    <h4>Limites de uso</h4>
    <p>O Jaci é uma ferramenta de organização e apoio administrativo. Não é dispositivo médico, não emite laudo e não substitui avaliação profissional. Decisões de cuidado são responsabilidade da equipe habilitada.</p>
    <h4>Isenção de responsabilidade</h4>
    <p>O desenvolvedor não se responsabiliza por funcionalidades não projetadas, uso indevido, dados inseridos incorretamente, perda de arquivos sem backup, mudanças em sistemas externos ou indisponibilidade de internet, WhatsApp, SissOnline e Arboviroses.</p>
    <h4>Sistemas externos</h4>
    <p>SissOnline, Arboviroses, Google Drive e WhatsApp têm termos e políticas próprios. Ao usar essas conexões, você também concorda com as regras de cada serviço. O Jaci executa a inserção somente depois que você autoriza e mantém a sessão aberta.</p>
    <h4>Responsabilidades do usuário</h4>
    <p>Mantenha o computador protegido, guarde a senha de abertura e a chave de backup, confira os dados antes de enviar e registre o consentimento de comunicação. Em caso de dúvida, procure o suporte antes de continuar.</p>
    <h4>Versão e aceite</h4>
    <p><strong>Versão ${TERMS_VERSION}</strong>. O aceite fica registrado neste computador. Quando estes termos mudarem, o Jaci pede um novo aceite antes de liberar o uso.</p>`;
}

function termsContentHtml(tab) {
  if (tab === 'uso') return termsUseHtml();
  if (tab === 'legal') return termsLegalHtml();
  return termsPrivacyHtml();
}

/* Consulta dos termos já aceitos (Configurações → Termos). */
function openTerms(options = {}) {
  const blocking = options.blocking !== false;
  const review = Boolean(options.review);
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.innerHTML = `<div class="modal-overlay terms-overlay" data-overlay="terms">
    <div class="modal modal-xl terms-modal" id="terms-modal" role="dialog" aria-modal="true" aria-labelledby="terms-title">
      <div class="terms-head">
        <div class="terms-brand"><span class="terms-mark">J</span><span>Jaci • cuidado local</span></div>
        ${review ? `<button class="modal-close" data-action="close-modal" type="button" aria-label="Fechar">${icon('x')}</button>` : ''}
        <h2 id="terms-title">Termos e Condições de Uso</h2>
        <p>${blocking ? 'Leia as três seções e registre o aceite para começar. O programa não libera o uso antes disso.' : `Versão ${TERMS_VERSION} aceita neste computador.`}</p>
        <div class="terms-version">Versão ${TERMS_VERSION} • leitura obrigatória na primeira execução</div>
      </div>
      <div class="terms-tabs" role="tablist" aria-label="Seções dos termos">
        ${TERMS_TABS.map((tab, index) => `<button class="terms-tab ${index === 0 ? 'is-active' : ''}" data-action="terms-tab" data-tab="${tab.id}" type="button" role="tab" aria-selected="${index === 0}" aria-controls="terms-pane-${tab.id}" id="terms-tab-${tab.id}">${icon(tab.icon)}${tab.label}</button>`).join('')}
      </div>
      <div class="terms-body">
        ${TERMS_TABS.map((tab, index) => `<section class="terms-pane ${index === 0 ? 'is-active' : ''}" id="terms-pane-${tab.id}" data-terms-pane="${tab.id}" role="tabpanel" aria-labelledby="terms-tab-${tab.id}" tabindex="0" ${index === 0 ? '' : 'hidden'}>
          ${termsContentHtml(tab.id)}
        </section>`).join('')}
      </div>
      <div class="terms-foot">
        <span class="terms-foot-note">${blocking ? 'O aceite é local e fica registrado neste computador.' : 'Você pode consultar esta versão sempre que quiser.'}</span>
        <span class="spacer"></span>
        ${blocking
          ? `<button class="btn btn-secondary terms-exit" data-action="terms-exit" type="button">Quero sair</button>
             <button class="btn btn-primary" data-action="terms-accept" type="button">${icon('check')}Eu concordo</button>`
          : `<button class="btn btn-primary" data-action="close-modal" type="button">Fechar</button>`}
      </div>
    </div>
  </div>`;
  document.body.classList.add('modal-open');
  const active = root.querySelector('.terms-pane.is-active');
  if (active) active.focus({ preventScroll: true });
}

function setTermsTab(tabId) {
  const modal = document.getElementById('terms-modal');
  if (!modal) return;
  modal.querySelectorAll('[data-action="terms-tab"]').forEach(button => {
    const active = button.dataset.tab === tabId;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-selected', String(active));
  });
  modal.querySelectorAll('[data-terms-pane]').forEach(pane => {
    const active = pane.dataset.termsPane === tabId;
    pane.classList.toggle('is-active', active);
    pane.hidden = !active;
  });
  const pane = modal.querySelector(`[data-terms-pane="${tabId}"]`);
  if (pane) pane.focus({ preventScroll: true });
}

function acceptTerms() {
  state.termsVersion = TERMS_VERSION;
  state.termsAcceptedAt = stampNow();
  state.termsDocs = { privacidade: TERMS_VERSION, uso: TERMS_VERSION, legal: TERMS_VERSION };
  savePrefs();
  addLog('Sistema', `Aceitou os termos de uso versão ${TERMS_VERSION}`, 'Segurança');
  closeModal();
  if (!state.onboarded) {
    setTimeout(() => openWelcome({ step: 'identity' }), 120);
  } else {
    toast('Termos aceitos. Bom trabalho.');
  }
}

function exitTerms() {
  try { window.close(); } catch (error) { /* alguns navegadores bloqueiam */ }
  const root = document.getElementById('modal-root');
  if (root) {
    root.innerHTML = `<div class="exit-screen" id="exit-screen" role="alert">
      <div class="exit-card">
        <span class="exit-mark">J</span>
        <p>O Jaci foi encerrado.</p>
        <small>Feche esta aba para sair. Ao abrir novamente, os termos serão apresentados.</small>
      </div>
    </div>`;
  }
  document.body.classList.remove('modal-open');
  document.body.classList.add('is-exited');
}

/* ---------- Dados da primeira abertura ---------- */

const TYPE_FACES = [
  { id: 'editorial', label: 'Editorial', description: 'Títulos com serifa e corpo leve. A leitura de caderno.', sample: 'Cuidado que cabe no dia.' },
  { id: 'direta', label: 'Direta', description: 'Títulos e corpo na mesma sans. Mais objetiva na tela.', sample: 'Cuidado que cabe no dia.' },
  { id: 'classica', label: 'Clássica', description: 'Serifa clássica do Windows e corpo Segoe UI.', sample: 'Cuidado que cabe no dia.' },
  { id: 'humanista', label: 'Humanista', description: 'Cambria e Candara. Leitura macia em tela grande.', sample: 'Cuidado que cabe no dia.' }
];
const FONT_SIZES = [['sm', 'Pequeno'], ['md', 'Médio'], ['lg', 'Grande'], ['xl', 'Muito grande']];

function onboardingNameKey(value) {
  return normalize(String(value || '').replace(/\s+/g, ' ').trim());
}

function onboardingTerritoryNames() {
  if (typeof TERRITORY === 'undefined' || !Array.isArray(TERRITORY) || !TERRITORY.length) return [];
  const pretty = typeof territoryPrettyName === 'function'
    ? territoryPrettyName
    : value => String(value || '').trim();
  const map = new Map();
  const add = (name, specialty, row, microarea) => {
    const clean = pretty(name);
    if (!clean) return;
    const key = onboardingNameKey(clean);
    if (!key) return;
    if (!map.has(key)) {
      map.set(key, { name: clean, specialty, teams: new Set(), micros: new Set() });
    }
    const entry = map.get(key);
    const team = String(row.area || '').trim();
    if (team) entry.teams.add(team);
    if (specialty === 'ACS') {
      const micro = String(microarea || '').trim();
      if (micro) entry.micros.add(micro);
    }
  };
  TERRITORY.forEach(row => {
    add(row.chw, 'ACS', row, row.microarea);
    add(row.nurse, 'Enfermagem', row, '');
    add(row.doctor, 'Medicina', row, '');
  });
  return [...map.values()].map(entry => {
    const teams = [...entry.teams];
    const micros = [...entry.micros];
    return {
      name: entry.name,
      specialty: entry.specialty || '',
      team: teams.length === 1 ? teams[0] : '',
      microarea: micros.length === 1 ? micros[0] : '',
      source: 'territory'
    };
  }).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

/* Lista única da abertura: planilha da equipe + profissionais lidos no SISS
   + o nome de quem entrou no SISS. O mesmo nome vindo das duas fontes vira
   uma só entrada, com especialidade do SISS e equipe/microárea da planilha. */
function onboardingNameOptions() {
  const map = new Map();
  const add = item => {
    const name = String(item && item.name || '').trim();
    if (!name) return;
    const key = onboardingNameKey(name);
    if (!key) return;
    const specialty = String(item.specialty || '').trim();
    const team = String(item.team || '').trim();
    const microarea = String(item.microarea || '').trim();
    const source = String(item.source || '').trim();
    const current = map.get(key);
    if (current) {
      if (specialty) current.specialty = specialty;
      if (team && !current.team) current.team = team;
      else if (team && current.team && normalize(current.team) !== normalize(team)) current.team = '';
      if (microarea && !current.microarea) current.microarea = microarea;
      else if (microarea && current.microarea && normalize(current.microarea) !== normalize(microarea)) current.microarea = '';
      if (source === 'siss' || source === 'siss-user') current.fromSiss = true;
      if (current.source === 'territory' && (source === 'siss' || source === 'siss-user') && /[a-z]/.test(name)) current.name = name;
      return;
    }
    map.set(key, {
      name, specialty, team, microarea, source,
      fromSiss: source === 'siss' || source === 'siss-user'
    });
  };
  onboardingTerritoryNames().forEach(add);
  (Array.isArray(ONBOARDING.names) ? ONBOARDING.names : []).forEach(item => add({ ...item, source: item.source || 'siss' }));
  if (ONBOARDING.sissName) add({ name: ONBOARDING.sissName, specialty: '', team: '', microarea: '', source: 'siss-user' });
  [...map.values()].forEach(item => {
    const territory = onboardingTerritoryFor(item.name);
    if (!territory) return;
    if (!item.team && territory.team) item.team = territory.team;
    if (!item.microarea && territory.microarea) item.microarea = territory.microarea;
    if (!item.specialty && territory.specialty) item.specialty = territory.specialty;
  });
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

/* Equipes: arquivo próprio da unidade quando existe; senão, os nomes de
   equipe do SISS daquela unidade. */
function onboardingTeamOptions() {
  if (typeof onboardingTeamsForUnit === 'function') {
    return onboardingTeamsForUnit(ONBOARDING.unit);
  }
  return typeof territoryAreas === 'function' ? territoryAreas() : [];
}

function onboardingNameFor(name) {
  const key = onboardingNameKey(name);
  if (!key) return null;
  const list = onboardingNameOptions();
  const exact = list.find(item => onboardingNameKey(item.name) === key);
  if (exact) return exact;
  /* Só aceita primeiro nome quando ele é a única forma guardada na planilha
     e não há mais de uma pessoa com esse primeiro nome na lista. */
  const tokens = key.split(/\s+/);
  if (tokens.length > 1) {
    const first = tokens[0];
    const singles = list.filter(item => {
      const itemKey = onboardingNameKey(item.name);
      return itemKey && !/\s/.test(itemKey) && itemKey === first;
    });
    if (singles.length === 1) return singles[0];
  }
  return null;
}

function onboardingSpecialty(name) {
  const found = onboardingNameFor(name);
  if (found && found.specialty) return found.specialty;
  const local = typeof localTeamMember === 'function' ? localTeamMember(name) : null;
  if (local) return local.role || local.short || '';
  if (typeof SISS_PROFESSIONALS !== 'undefined') {
    const pro = SISS_PROFESSIONALS.find(item => normalize(item.name) === normalize(name));
    if (pro && pro.role) return pro.role;
  }
  return '';
}

/* Preenche equipe e microárea a partir da planilha do território. Nome fora
   da planilha nunca recebe equipe nem microárea inventada. */
function onboardingTerritoryFor(name) {
  const key = onboardingNameKey(name);
  if (!key || typeof territoryAssignmentFor !== 'function') return null;
  const assignment = territoryAssignmentFor(name);
  if (!assignment) return null;
  const role = String(assignment.role || '').trim();
  return {
    team: String(assignment.area || '').trim(),
    microarea: String(assignment.microarea || '').trim(),
    specialty: role === 'chw' ? 'ACS' : role === 'nurse' ? 'Enfermagem' : role === 'doctor' ? 'Medicina' : ''
  };
}

/* ---------- Login + busca no SISS ---------- */

function sissBridgeAvailable() {
  return typeof sissNativeAvailable === 'function' && sissNativeAvailable();
}

/* Login da primeira abertura: entra, busca a agenda de ±30 dias, guarda o
   acesso e dispara os cadastros em segundo plano. Se falhar, volta para a
   tela de login com aviso; o VISITANTE continua disponível. */
async function onboardingSissLogin() {
  const user = String(ONBOARDING.loginUser || '').trim();
  const password = String(ONBOARDING.password || '');
  const challenge = sissChallengeSaveValue(ONBOARDING.challenge);
  const unit = String(ONBOARDING.unit || '').trim();
  if (!unit) {
    ONBOARDING.error = 'Escolha a unidade de saúde.';
    renderOnboarding();
    return;
  }
  if (!user || !password || !challenge) {
    ONBOARDING.error = 'Preencha o número de usuário, a senha e o desafio do cartão.';
    renderOnboarding();
    return;
  }
  if (!sissChallengeValid(challenge)) {
    ONBOARDING.error = 'O desafio precisa das 16 células (1:A a 4:D) do teclado do SissOnline. Vale o formato compacto (16 caracteres) ou o formato por célula, como 1:A=X, 1:B=…; maiúsculas, minúsculas e símbolos são preservados.';
    renderOnboarding();
    return;
  }
  if (!sissBridgeAvailable()) {
    ONBOARDING.error = 'Esta prévia no navegador não tem a ponte nativa do SissOnline. Na versão instalada do Jaci o login funciona; aqui você pode entrar como VISITANTE.';
    renderOnboarding();
    return;
  }

  ONBOARDING.loginBusy = true;
  ONBOARDING.loginFailed = false;
  ONBOARDING.loginError = '';
  ONBOARDING.error = '';
  ONBOARDING.sissOk = false;
  ONBOARDING.agendaState = 'running';
  ONBOARDING.loginStep = 'Entrando no SissOnline e lendo a agenda…';
  /* Não prende o usuário na tela de login: a leitura segue em segundo plano
     enquanto ele lê os termos, como a instalação de um sistema. */
  ONBOARDING.step = 'privacidade';
  state.integrations.siss.user = user;
  state.integrations.siss.unit = sissUnitLabel(unit);
  state.integrations.siss.configured = true;
  savePrefs();
  renderOnboarding();

  try {
    const today = typeof TODAY !== 'undefined' ? TODAY : new Date().toISOString().slice(0, 10);
    /* Primeira carga: 2 meses atrás e 1 mês à frente. Os atendimentos e o
       dimensionamento entram sozinhos na primeira abertura normal. */
    const from = sissDiscoveryAddDays(today, -62);
    const to = sissDiscoveryAddDays(today, 31);
    const toBr = iso => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
    const inicioAgenda = Date.now();
    const capture = await sissCapturarAgenda({
      user, password, challenge,
      from: toBr(from),
      to: toBr(to),
      onStep: step => {
        ONBOARDING.loginStep = step;
        const label = document.querySelector('[data-onboarding-progress]');
        if (label) label.textContent = step;
      }
    });
    const agenda = capture.capture;
    const acessoAgenda = capture.acesso || { user, password, challenge };
    const applied = await applySissCapture(agenda.text, { referenceDate: today });
    if (!applied.ok) throw new Error(applied.error || 'A agenda do SISS veio vazia.');
    if (typeof sissRegistrarTempo === 'function') sissRegistrarTempo('agenda', Date.now() - inicioAgenda);
    if (state && state.integrations && state.integrations.siss) {
      state.integrations.siss.lastSync = stampNow();
      state.integrations.siss.status = 'connected';
      state.integrations.siss.lastSource = 'SissOnline';
    }
    if (typeof sissReportRemember === 'function') {
      sissReportRemember('AG0005', { from, to, registros: applied.events, origem: 'SissOnline' });
    }

    ONBOARDING.sissOk = true;
    ONBOARDING.visitor = false;
    ONBOARDING.loginBusy = false;
    ONBOARDING.agendaState = 'done';
    ONBOARDING.establishment = unit;
    /* O acesso só é guardado depois que o SissOnline aceitou. Assim um
       desafio errado não substitui o acesso que já funcionava. Guarda o
       acesso que REALMENTE leu a agenda (pode ser o já salvo). */
    if (typeof sissAccessSave === 'function') sissAccessSave({
      user: acessoAgenda.user, password: acessoAgenda.password, challenge: acessoAgenda.challenge
    });
    /* O acesso de cadastros pode ser outro (com mais relatórios). Só troca
       se ainda não houver um completo ou se for o mesmo usuário. */
    const extraAtual = typeof sissExtraLoad === 'function' ? sissExtraLoad() : null;
    const extraOk = extraAtual && typeof sissAccessComplete === 'function' && sissAccessComplete(extraAtual);
    if (typeof sissExtraSave === 'function' && (!extraOk || extraAtual.user === user)) {
      sissExtraSave({ user, password, challenge });
    }
    /* Assim que o login é aceito, os cadastros começam a baixar em segundo
       plano: o usuário não precisa chegar ao fim da abertura para isso. */
    onboardingStartCadastros({ user, password, challenge }, unit);
    const nomeSiss = String((agenda.info && agenda.info.usuario) || '').trim();
    if (nomeSiss) ONBOARDING.sissName = nomeSiss;
    applySissNames({ names: applied.discovery.active, establishment: unit });
    if (typeof state !== 'undefined' && state) {
      state.agendaSissPreview = true;
      state.agendaProfessionals = agendaSelectionForTeam(user, '', '');
    }
    onboardingSafeRender();
    if (!document.getElementById('welcome-modal') && typeof state !== 'undefined' && state && state.onboarded && typeof render === 'function') render(true);
  } catch (error) {
    const detail = String(error && error.message || error);
    /* Se o SissOnline recusou o login, o aviso aparece sem tirar a pessoa
       do documento que ela está lendo. Se o login passou mas a agenda não
       abriu, o acesso é válido: segue e busca os cadastros. */
    const agendaFalhou = /AG0005|Relatorios|reportviewer|Filtros|Captura da agenda|CSV|Resposta inesperada/i.test(detail);
    ONBOARDING.loginBusy = false;
    if (!agendaFalhou) {
      ONBOARDING.sissOk = false;
      ONBOARDING.loginFailed = true;
      ONBOARDING.agendaState = 'error';
      ONBOARDING.loginError = detail;
      const semRelatorios = /página inicial|Relatórios/i.test(detail);
      ONBOARDING.error = semRelatorios
        ? `O SISS aceitou a senha, mas não abriu a página de relatórios. Use um cartão que consiga entrar em Emissão de Relatórios — ou entre como visitante. (${detail.slice(0, 160)})`
        : `Não foi possível entrar no SISS. Confira a unidade, o usuário, a senha e o desafio e tente de novo. (${detail.slice(0, 160)})`;
      if (ONBOARDING.step === 'login') renderOnboarding();
      else onboardingSafeRender();
      return;
    }
    ONBOARDING.sissOk = true;
    ONBOARDING.visitor = false;
    ONBOARDING.agendaState = 'error';
    ONBOARDING.agendaError = detail.slice(0, 320);
    ONBOARDING.establishment = unit;
    ONBOARDING.loginStep = 'A agenda não abriu agora. O Jaci vai tentar de novo depois.';
    if (typeof sissAccessSave === 'function') sissAccessSave({ user, password, challenge });
    const extraAtual = typeof sissExtraLoad === 'function' ? sissExtraLoad() : null;
    const extraOk = extraAtual && typeof sissAccessComplete === 'function' && sissAccessComplete(extraAtual);
    if (typeof sissExtraSave === 'function' && (!extraOk || extraAtual.user === user)) {
      sissExtraSave({ user, password, challenge });
    }
    addLog(user, 'Entrou no SissOnline; a agenda não abriu nesta tentativa', 'SISS');
    onboardingSafeRender();
    if (!document.getElementById('welcome-modal') && typeof state !== 'undefined' && state && state.onboarded && typeof render === 'function') render(true);
    onboardingStartCadastros({ user, password, challenge }, unit);
  }
}

/* Re-renderiza sem apagar o que a pessoa já digitou nas etapas seguintes. */
function onboardingSafeRender() {
  if (['login', 'privacidade', 'uso', 'legal'].includes(ONBOARDING.step)) renderOnboarding();
}

/* Cadastros silenciosos: sem modal, atualizando o aviso da própria abertura. */
async function onboardingStartCadastros(acesso, unit) {
  if (typeof sissBaixarCadastrosSilencioso !== 'function') return;
  ONBOARDING.cadastrosAccesso = acesso;
  ONBOARDING.cadastrosUnit = unit;
  ONBOARDING.cadastrosState = 'running';
  ONBOARDING.cadastrosNote = 'Baixando os cadastros do SissOnline…';
  if (ONBOARDING.step === 'welcome' && document.getElementById('welcome-modal')) {
    renderOnboarding();
  } else {
    const boxInicio = document.querySelector('[data-onboarding-progress-box]');
    if (boxInicio) boxInicio.innerHTML = onboardingProgressHtml();
  }
  const aviso = texto => {
    ONBOARDING.cadastrosNote = texto;
    const label = document.querySelector('[data-onboarding-cadastros]');
    if (label) label.textContent = texto;
  };
  let cadastrosOk = false;
  let cadastrosCancelado = false;
  try {
    /* Fixa a conta única do lote e começa atendimentos e dimensionamento em
       paralelo com os cadastros; o plano inicial reaproveita essas tarefas. */
    if (typeof sissIniciarCargaEmParalelo === 'function') {
      try { await sissIniciarCargaEmParalelo(acesso, unit, { onStep: aviso }); }
      catch (error) { /* segue com os cadastros normalmente */ }
    }
    const inicioCadastros = Date.now();
    const result = await sissBaixarCadastrosSilencioso(acesso, { onStep: aviso });
    if (result.cancelado) {
      cadastrosCancelado = true;
      ONBOARDING.cadastrosState = 'cancelado';
      ONBOARDING.cadastrosNote = 'Busca de cadastros interrompida.';
    } else if (result.ok) {
      cadastrosOk = true;
      if (typeof sissRegistrarTempo === 'function') sissRegistrarTempo('cadastros', Date.now() - inicioCadastros);
      ONBOARDING.cadastrosState = 'done';
      ONBOARDING.cadastrosDone = result.built.meta.total;
      const faltaAgora = Array.isArray(result.faltando) ? result.faltando.filter(Boolean) : [];
      const pessoas = Number(result.built.meta.total).toLocaleString('pt-BR');
      if (result.parcial && faltaAgora.length) {
        ONBOARDING.cadastrosNote = `Cadastros parciais aplicados: ${pessoas} pessoas. O Jaci tenta completar o que falta sozinho.`;
        addLog(String((acesso && acesso.user) || 'SISS'), `Cadastros parciais aplicados; faltam: ${faltaAgora.join(', ')}`, 'SISS');
      } else {
        ONBOARDING.cadastrosNote = `Cadastros prontos: ${pessoas} pessoas.`;
      }
      if (result.usuario) {
        const anteriorSiss = String(ONBOARDING.sissName || '').trim();
        ONBOARDING.sissName = String(result.usuario || '').trim();
        /* O nome de quem entrou no SISS chega junto com os cadastros: atualiza
           o campo, a lista, a dica, o botão e a equipe/microárea na hora. */
        onboardingReconcileIdentity({ previousSiss: anteriorSiss });
      }
    } else {
      ONBOARDING.cadastrosState = 'error';
      const chegaram = Number(result.arquivos || 0);
      const faltando = (result.faltando || []).filter(Boolean);
      const motivo = String(result.error || '').replace(/https?:\/\/\S+/g, '').trim().slice(0, 140);
      if (!chegaram) {
        ONBOARDING.cadastrosNote = 'O SissOnline aceitou o login, mas nenhum arquivo de cadastro chegou agora.'
          + (motivo ? ` Motivo: ${motivo}` : '');
      } else {
        ONBOARDING.cadastrosNote = `Chegaram ${chegaram} arquivo${chegaram === 1 ? '' : 's'} de cadastro.`
          + (faltando.length ? ` Faltou: ${faltando.slice(0, 2).join(', ')}${faltando.length > 2 ? '…' : ''}.` : '')
          + ' Você pode tentar de novo agora ou em Cadastros.';
      }
      addLog(String((acesso && acesso.user) || 'SISS'), `Cadastros incompletos: ${chegaram} arquivo${chegaram === 1 ? '' : 's'}${faltando.length ? `; faltando ${faltando.join(', ')}` : ''}`, 'SISS');
    }
  } catch (error) {
    ONBOARDING.cadastrosState = 'error';
    ONBOARDING.cadastrosNote = `Os cadastros não vieram agora (${String(error && error.message || error).slice(0, 120)}). A agenda está pronta.`;
  }
  /* O login acabou de funcionar: aproveita a MESMA sessão do SissOnline
     para baixar a agenda, os atendimentos e os relatórios do dimensionamento
     enquanto a pessoa termina de ler os termos. É a etapa mais longa da
     primeira carga; feita agora, a próxima abertura não começa tudo de novo. */
  const cancelado = cadastrosCancelado || (typeof sissCancelarDownload !== 'undefined' && sissCancelarDownload);
  const semSiss = typeof state !== 'undefined' && state && state.dataMode === 'empty';
  if (!cancelado && !semSiss && typeof sissPlanoInicial === 'function') {
    ONBOARDING.cadastrosNote = cadastrosOk
      ? 'Cadastros prontos. Baixando a agenda, os atendimentos e os relatórios do SISS…'
      : 'Baixando a agenda e os demais relatórios do SISS…';
    const rotuloPlano = document.querySelector('[data-onboarding-cadastros]');
    if (rotuloPlano) rotuloPlano.textContent = ONBOARDING.cadastrosNote;
    try {
      /* Só pula os cadastros no plano quando eles já foram aplicados agora;
         se falharam, a própria carga inicial tenta de novo em vez de seguir
         como se não fossem importantes. */
      const plano = await sissPlanoInicial({ skipCadastros: cadastrosOk, permitirSemModo: true });
      if (plano && plano.ok) {
        if (plano.completo) {
          ONBOARDING.cadastrosNote = 'Cadastros, agenda e relatórios do SISS prontos.';
        } else if (cadastrosOk) {
          const pendencias = Array.isArray(plano.pendencias) ? plano.pendencias.filter(Boolean) : [];
          ONBOARDING.cadastrosNote = pendencias.length
            ? `Cadastros e agenda prontos. Ainda faltam: ${pendencias.join(', ')}. O Jaci completa sozinho.`
            : 'Cadastros e agenda do SISS prontos. O Jaci completa os relatórios que faltam sozinho.';
        } else {
          ONBOARDING.cadastrosNote = 'Agenda do SISS pronta. Os cadastros ficaram pendentes e o Jaci tenta novamente sozinho.';
        }
      } else if (plano && plano.cancelado) {
        ONBOARDING.cadastrosNote = 'Busca do SISS interrompida.';
      }
    } catch (error) {
      if (!ONBOARDING.cadastrosNote) ONBOARDING.cadastrosNote = 'Os relatórios entram na próxima atualização.';
    }
  }
  /* O lote só é desfeito depois que as tarefas paralelas terminarem: a
     sessão única continua viva até o último relatório. */
  if (typeof sissFinalizarCargaEmParalelo === 'function') {
    try { await sissFinalizarCargaEmParalelo(); } catch (error) { /* segue */ }
  }
  const label = document.querySelector('[data-onboarding-cadastros]');
  if (label) label.textContent = ONBOARDING.cadastrosNote;
  const box = document.querySelector('[data-onboarding-progress-box]');
  if (box) box.innerHTML = onboardingProgressHtml();
  /* Se a pessoa já chegou às boas-vindas, atualiza a opção "Usar as
     informações do SISS". Se a abertura já foi fechada, atualiza a tela
     com a base e os atendimentos que acabaram de chegar. */
  if (ONBOARDING.step === 'welcome' && document.getElementById('welcome-modal')) {
    renderOnboarding();
  } else if (!document.getElementById('welcome-modal') && typeof state !== 'undefined' && state && state.onboarded && typeof render === 'function') {
    render(true);
  }
}

/* Usado pelo botão "Buscar nomes no SISS" (Configurações/etapas antigas). */
async function fetchSissProfessionalNames(user, password, challenge = '') {
  ONBOARDING.loginUser = user;
  ONBOARDING.password = password;
  ONBOARDING.challenge = challenge;
  await onboardingSissLogin();
}

function applySissNames(result) {
  const list = result && Array.isArray(result.names) ? result.names : [];
  ONBOARDING.names = list
    .map(item => typeof item === 'string' ? { name: item } : item)
    .map(item => ({
      name: String(item.name || '').trim(),
      specialty: String(item.specialty || item.especialidade || '').trim(),
      team: String(item.team || '').trim(),
      microarea: String(item.microarea || '').trim(),
      source: 'siss'
    }))
    .filter(item => item.name);
  ONBOARDING.establishment = String((result && result.establishment) || ONBOARDING.unit || '').trim();
  ONBOARDING.nameSource = ONBOARDING.names.length ? 'siss' : '';
  ONBOARDING.loading = false;
  onboardingReconcileIdentity();
  onboardingSafeRender();
  /* A planilha da equipe vale para a unidade configurada. O arquivo é
     público (nomes de servidores já públicos e ruas), então pode vir do
     GitHub sem dado de paciente. */
  if (isOnboardingUnit(ONBOARDING.establishment)) fetchPublicTerritory();
}

function isOnboardingUnit(value) {
  const text = normalize(value);
  if (!text) return false;
  const target = normalize(UNIT_TERRITORY_NAME);
  return text === target || text.includes('almerinda chaves');
}

/* Carrega a planilha pública da equipe. Se o arquivo não abrir, o Jaci
   continua com o território já importado neste computador. Uma planilha
   importada à mão nunca é substituída sem pedido (force). */
async function fetchPublicTerritory(force = false) {
  if (ONBOARDING.territoryLoading) return;
  if (!force && typeof TERRITORY !== 'undefined' && TERRITORY.length) {
    const fonte = String((typeof TERRITORY_META !== 'undefined' && TERRITORY_META && TERRITORY_META.source) || '');
    if (!/p[uú]blico|GitHub/i.test(fonte)) return;
  }
  ONBOARDING.territoryLoading = true;
  ONBOARDING.territoryError = '';
  renderOnboarding();
  try {
    const response = await fetch(TERRITORY_PUBLIC_URL, { cache: 'no-store' });
    if (!response.ok) throw new Error(`o GitHub respondeu ${response.status}`);
    const text = await response.text();
    const rows = typeof parseTerritoryText === 'function' ? parseTerritoryText(text, 'equipes.csv') : [];
    if (!rows.length) throw new Error('o arquivo público veio vazio');
    TERRITORY.length = 0;
    rows.forEach((row, index) => TERRITORY.push(territoryNormalizeRow(row, index)));
    TERRITORY_META = {
      importedAt: fmtDate(TODAY),
      source: 'Arquivo público da equipe (GitHub)',
      rows: TERRITORY.length
    };
    saveTerritory();
    if (typeof applyTerritoryToPatients === 'function') applyTerritoryToPatients();
    if (typeof syncTeamWithTerritory === 'function') syncTeamWithTerritory();
    if (typeof refreshGroupsForTerritory === 'function') refreshGroupsForTerritory();
    ONBOARDING.teams = typeof territoryAreas === 'function' ? territoryAreas() : [];
    ONBOARDING.territorySource = 'public';
    onboardingReconcileIdentity({ allowSuggest: false });
  } catch (error) {
    ONBOARDING.territoryError = `Não foi possível baixar a planilha pública da equipe (${String(error.message || error).slice(0, 100)}). O Jaci usa o território que já está neste computador.`;
  } finally {
    ONBOARDING.territoryLoading = false;
    onboardingSafeRender();
  }
}

function useLocalTerritoryNames() {
  ONBOARDING.error = '';
  onboardingReconcileIdentity({ allowSuggest: false });
  renderOnboarding();
}

function onboardingNamesForList() {
  const query = onboardingNameKey(ONBOARDING.userName);
  const list = onboardingNameOptions();
  if (!query) return list.slice(0, 60);
  const first = query.split(/\s+/)[0];
  const oneWord = !/\s/.test(query);
  return list.filter(item => {
    const name = onboardingNameKey(item.name);
    return name === query || name.includes(query) || name === first
      || (oneWord && (name.startsWith(first) || name.split(/\s+/)[0] === first))
      || query.startsWith(name);
  }).slice(0, 60);
}

/* No máximo seis equipes visíveis; o resto por rolagem e filtro. */
function onboardingTeamsForList() {
  const query = normalize(ONBOARDING.teamQuery || '');
  const list = onboardingTeamOptions();
  if (!query) return list;
  return list.filter(team => normalize(team).includes(query));
}

/* ---------- Telas ---------- */

function openWelcome(options = {}) {
  ONBOARDING.step = options.step || 'login';
  ONBOARDING.error = '';
  /* Acesso já usado neste computador: evita redigitar o cartão inteiro. */
  if (!ONBOARDING.loginUser && typeof sissAccessLoad === 'function') {
    const saved = sissAccessLoad();
    if (saved && saved.user) {
      ONBOARDING.loginUser = saved.user;
      ONBOARDING.password = saved.password || '';
      ONBOARDING.challenge = saved.challenge || '';
    }
  }
  renderOnboarding();
}

function onboardingStepIndex(step) {
  const index = ONBOARDING_STEPS.indexOf(step);
  return index < 0 ? 0 : index;
}

function renderOnboarding() {
  const root = document.getElementById('modal-root');
  if (!root) return;
  const step = ONBOARDING.step;
  const example = typeof PATIENTS !== 'undefined' && PATIENTS.length ? PATIENTS[0] : null;
  const exampleAge = example && typeof patientAgeYears === 'function' ? patientAgeYears(example.birth) : null;
  const exampleMeta = example
    ? `Cadastro ${esc(example.cadastro)}${exampleAge ? ` • ${exampleAge} anos` : ''}${example.team ? ` • ${esc(teamLabel(example.team) || example.team)}` : ''}`
    : 'Sem cadastros carregados';
  const exampleLine = example && example.address
    ? `${icon('map-pin')} ${esc(example.address)}`
    : `${icon('calendar')} Agenda e visitas do dia`;
  const titles = {
    login: ['Entre no SissOnline', 'Com o login, o Jaci já busca a agenda e os cadastros da sua unidade. Você também pode entrar como VISITANTE.'],
    privacidade: ['Política de Privacidade', 'Leia e aceite para continuar.'],
    uso: ['Termos de Serviço', 'Leia e aceite para continuar.'],
    legal: ['Aviso Legal', 'Leia e aceite para continuar.'],
    identity: ['Quem é você no Jaci?', 'Confirme seu nome e escolha a equipe de saúde.'],
    type: ['Como você prefere ler o Jaci?', 'Escolha a tipografia e o tamanho do texto.'],
    palette: ['Quais cores combinam com o seu dia?', 'A paleta muda a barra lateral, o fundo, os cartões e os destaques.'],
    moon: ['Qual lua deve abrir o Jaci?', 'São treze desenhos. O aleatório troca sozinho a cada dia e já vem escolhido.'],
    welcome: ['Bem-vindo ao Jaci', 'Um programa local para organizar o cuidado da equipe.']
  };
  const title = titles[step] || titles.login;
  const index = onboardingStepIndex(step);
  const single = true;
  root.innerHTML = `<div class="modal-overlay onboarding-overlay" data-overlay="welcome">
    <div class="modal modal-lg onboarding-modal" id="welcome-modal" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
      <div class="onboarding-head">
        <div class="onboarding-kicker">${icon('sparkles')} Primeira vez no Jaci</div>
        <h2 id="welcome-title">${esc(title[0])}</h2>
        <p>${esc(title[1])}</p>
        <div class="onboarding-steps" aria-hidden="true">
          ${ONBOARDING_STEPS.map((item, i) => `<span class="onboarding-step ${step === item ? 'is-active' : ''} ${i < index ? 'is-done' : ''}">${i + 1}</span>`).join('')}
        </div>
      </div>
      <div class="onboarding-body ${single ? 'is-single' : ''}">
        ${step === 'login' ? onboardingLoginHtml() : ''}
        ${['privacidade', 'uso', 'legal'].includes(step) ? onboardingDocHtml(step) : ''}
        ${step === 'identity' ? onboardingIdentityHtml() : ''}
        ${step === 'type' ? onboardingTypeHtml(example, exampleMeta, exampleLine) : ''}
        ${step === 'palette' ? onboardingPaletteHtml() : ''}
        ${step === 'moon' ? onboardingMoonHtml() : ''}
        ${step === 'welcome' ? onboardingWelcomeHtml() : ''}
      </div>
      <div class="onboarding-foot">
        <span class="onboarding-local">${icon('shield')} Tudo fica neste computador. A internet só entra quando você pede.</span>
        <span class="spacer"></span>
        ${onboardingFootHtml(step)}
      </div>
    </div>
  </div>`;
  document.body.classList.add('modal-open');
  const input = root.querySelector('[data-onboarding-focus]');
  if (input) input.focus({ preventScroll: true });
}

function onboardingProgressHtml() {
  if (ONBOARDING.loginFailed && ONBOARDING.step !== 'login') return '';
  const agendaAtiva = ONBOARDING.loginBusy || ONBOARDING.agendaState === 'running' || ONBOARDING.agendaState === 'error';
  const cadastrosAtivos = ONBOARDING.cadastrosState === 'running' || ONBOARDING.cadastrosState === 'error' || ONBOARDING.cadastrosState === 'done';
  if (!agendaAtiva && !cadastrosAtivos) return '';
  const agendaLinha = ONBOARDING.loginBusy || ONBOARDING.agendaState === 'running'
    ? `<div class="import-progress"><span class="import-spinner"></span><span data-onboarding-progress>${esc(ONBOARDING.loginStep || 'Lendo a agenda do SISS…')}</span></div>`
    : ONBOARDING.agendaState === 'error'
      ? `<div class="field-hint">${icon('alert-circle')}${esc(ONBOARDING.loginStep || 'A agenda não abriu agora. O Jaci vai tentar de novo depois.')}</div>
         ${ONBOARDING.agendaError ? `<details class="onboarding-details"><summary>Ver detalhe técnico</summary><code>${esc(ONBOARDING.agendaError)}</code></details>` : ''}`
      : `<div class="field-hint">${icon('check-circle')}Agenda do SISS pronta.</div>`;
  return `<div class="onboarding-progress">
    ${agendaAtiva ? agendaLinha : ''}
    ${ONBOARDING.cadastrosState === 'running'
      ? `<div class="import-progress" style="margin-top:.45rem"><span class="import-spinner"></span><span data-onboarding-cadastros>${esc(ONBOARDING.cadastrosNote || 'Baixando os cadastros do SissOnline…')}</span></div>`
      : ONBOARDING.cadastrosState === 'error'
        ? `<div class="field-hint" style="margin-top:.45rem" data-onboarding-cadastros>${icon('alert-circle')}${esc(ONBOARDING.cadastrosNote)}</div>
           <div class="onboarding-inline-actions"><button class="btn btn-secondary btn-sm" data-action="onboarding-cadastros-retry" type="button">${icon('refresh')}Tentar os cadastros de novo</button></div>`
        : ONBOARDING.cadastrosState === 'done'
          ? `<div class="field-hint" style="margin-top:.45rem" data-onboarding-cadastros>${icon('check-circle')}${esc(ONBOARDING.cadastrosNote)}</div>`
          : ''}
  </div>`;
}

function onboardingUnitOptions() {
  const list = typeof SISS_UNITS !== 'undefined' ? SISS_UNITS : [];
  const current = ONBOARDING.unit;
  const found = list.some(unit => unit.siss === current);
  return `${found ? '' : `<option value="${esc(current)}">${esc(sissUnitLabel(current))}</option>`}
    ${list.map(unit => `<option value="${esc(unit.siss)}" ${unit.siss === current ? 'selected' : ''}>${esc(unit.label)}</option>`).join('')}`;
}

function onboardingLoginHtml() {
  const secretType = ONBOARDING.showSecrets ? 'text' : 'password';
  return `<div class="onboarding-block">
    <div class="onboarding-block-head"><h3>Dados de acesso</h3><span>${sissBridgeAvailable() ? 'SissOnline' : 'Prévia sem ponte nativa'}</span></div>
    <p class="small muted" style="margin:-.2rem 0 .7rem">${sissBridgeAvailable()
      ? 'O Jaci usa o mesmo login do SissOnline para ler a agenda e os cadastros. Nada é enviado para fora além do próprio SissOnline.'
      : 'Esta prévia aberta no navegador não alcança o SissOnline. Instale o Jaci para usar o login; aqui você pode entrar como VISITANTE.'}</p>
    <label class="field"><span class="field-label">Unidade de saúde</span>
      <select class="input input-block" data-onboarding-select="unit">${onboardingUnitOptions()}</select>
      ${sissUnitHasOwnFile(ONBOARDING.unit) ? `<span class="field-hint" style="margin-top:.3rem">${icon('map-pin')}Esta unidade tem arquivo próprio de áreas e microáreas.</span>` : `<span class="field-hint" style="margin-top:.3rem">${icon('info')}Sem arquivo próprio: o Jaci usa os nomes de equipe do SISS desta unidade.</span>`}
    </label>
    <div class="form-grid" style="margin-top:.6rem">
      <label class="field"><span class="field-label">Número de usuário</span><input class="input input-block" type="${secretType}" name="sissUser" value="${esc(ONBOARDING.loginUser)}" autocomplete="username" data-onboarding-input="user" data-onboarding-focus></label>
      <label class="field"><span class="field-label">Senha do usuário</span><input class="input input-block" type="${secretType}" name="sissPassword" value="${esc(ONBOARDING.password)}" autocomplete="current-password" data-onboarding-input="password"></label>
      <label class="field span-2"><span class="field-label">Desafio do usuário</span><input class="input input-block" type="${secretType}" name="sissChallenge" value="${esc(ONBOARDING.challenge)}" placeholder="16 caracteres do teclado do SissOnline" autocomplete="off" data-onboarding-input="challenge"></label>
    </div>
    <div class="onboarding-inline-actions">
      <button class="btn btn-ghost btn-sm" data-action="onboarding-reveal" type="button">${icon(ONBOARDING.showSecrets ? 'eye-off' : 'eye')}${ONBOARDING.showSecrets ? 'Ocultar o que estou digitando' : 'Mostrar o que estou digitando'}</button>
    </div>
    <div data-onboarding-progress-box>${onboardingProgressHtml()}</div>
    ${ONBOARDING.error ? `<div class="note" style="margin-top:.8rem">${icon('alert-circle')}${esc(ONBOARDING.error)}</div>` : ''}
  </div>`;
}

function onboardingDocHtml(docId) {
  const tab = TERMS_TABS.find(item => item.id === docId) || TERMS_TABS[0];
  return `<div class="onboarding-block">
    <div class="onboarding-block-head"><h3>${esc(tab.label)}</h3><span>Versão ${TERMS_VERSION}</span></div>
    ${ONBOARDING.loginFailed ? `<div class="note" style="margin-bottom:.7rem">${icon('alert-circle')}Não foi possível entrar no SISS com esse cartão, senha e desafio. Você pode continuar lendo os termos e voltar ao login para tentar de novo ou entrar como VISITANTE.</div>` : ''}
    <div class="terms-pane onboarding-doc-pane" tabindex="0">${termsContentHtml(docId)}</div>
    <div data-onboarding-progress-box>${onboardingProgressHtml()}</div>
  </div>`;
}

function onboardingTerritoryNote() {
  if (ONBOARDING.territoryLoading) {
    return `<div class="import-progress" style="margin-top:.7rem"><span class="import-spinner"></span><span>Baixando a planilha pública da equipe e as áreas/microáreas…</span></div>`;
  }
  if (ONBOARDING.territoryError) {
    return `<div class="note" style="margin-top:.7rem">${icon('alert-circle')}${esc(ONBOARDING.territoryError)}<div class="onboarding-inline-actions" style="margin-top:.5rem"><button class="btn btn-secondary btn-sm" data-action="onboarding-territory-retry" type="button">${icon('refresh')}Baixar de novo</button></div></div>`;
  }
  if (ONBOARDING.territorySource === 'public') {
    return `<div class="field-hint" style="margin-top:.7rem">${icon('check-circle')}Planilha pública da equipe carregada: ${TERRITORY.length.toLocaleString('pt-BR')} ruas em ${territoryAreas().length.toLocaleString('pt-BR')} áreas.</div>`;
  }
  return '';
}

function onboardingTypeHtml(example, exampleMeta, exampleLine) {
  return `<div class="onboarding-block">
    <div class="onboarding-block-head"><h3>Estilo de leitura</h3><span>Escolha o que fica mais confortável</span></div>
    <div class="typeface-options">
      ${TYPE_FACES.map(typeface => `<button class="typeface-option ${state.typeface === typeface.id ? 'is-active' : ''}" data-action="typeface-set" data-typeface="${typeface.id}" type="button">
        <span class="typeface-sample typeface-${typeface.id}">${esc(typeface.sample)}</span>
        <span class="typeface-copy"><strong>${esc(typeface.label)}</strong><span>${esc(typeface.description)}</span></span>
      </button>`).join('')}
    </div>
  </div>
  <div class="onboarding-block">
    <div class="onboarding-block-head"><h3>Tamanho do texto</h3><span>O corpo e os títulos acompanham</span></div>
    <div class="segmented onboarding-sizes">
      ${FONT_SIZES.map(([value, label]) => `<button class="${state.font === value ? 'is-active' : ''}" data-action="font-set" data-font="${value}" type="button">${label}</button>`).join('')}
    </div>
    <div class="onboarding-preview">
      <span class="onboarding-preview-kicker">Prévia da ficha</span>
      <strong class="onboarding-preview-name">${example ? esc(example.name) : 'Pessoa do território'}</strong>
      <span class="onboarding-preview-meta">${exampleMeta}</span>
      <span class="onboarding-preview-line">${exampleLine}</span>
    </div>
    ${onboardingTerritoryNote()}
    <div data-onboarding-progress-box>${onboardingProgressHtml()}</div>
  </div>`;
}

function onboardingPaletteHtml() {
  const paleta = activePalette(state.palette);
  return `<div class="onboarding-block">
    <div class="onboarding-block-head"><h3>Paleta de cores</h3><span>${esc(paleta.label)}</span></div>
    <p class="small muted" style="margin:-.2rem 0 .65rem">A barra de seis cores mostra a barra lateral, a seleção, o realce, o topo, o fundo e os blocos. A prévia abaixo já usa a paleta escolhida.</p>
    ${palettePickerHtml(state.palette, { action: 'onboarding-palette-set', compact: true })}
    <div class="onboarding-inline-actions" style="margin-top:.75rem">
      <button class="btn btn-secondary btn-sm" data-action="onboarding-palette-skip" type="button">${icon('refresh')}Usar Brotinho</button>
    </div>
  </div>
  <div class="onboarding-block">
    <div class="onboarding-block-head"><h3>Prévia</h3><span>Como fica na tela</span></div>
    <div class="onboarding-preview" style="background:var(--card);border-color:var(--line)">
      <span class="onboarding-preview-kicker" style="color:var(--green)">Cuidado no território</span>
      <strong class="onboarding-preview-name">${esc(paleta.label)}</strong>
      <span class="onboarding-preview-meta">Barra lateral, cartões e destaques combinam entre si.</span>
      <span class="onboarding-preview-line">${icon('check-circle')} Você pode trocar de paleta quando quiser, em Configurações.</span>
    </div>
  </div>`;
}

function onboardingMoonHtml() {
  const atual = currentMoonStyle();
  const nome = (MOON_ICON_STYLES.find(item => item.id === activeMoonStyle()) || {}).label || '';
  return `<div class="onboarding-block">
    <div class="onboarding-block-head"><h3>Estilo da lua</h3><span>${atual === 'aleatorio' ? 'Aleatório' : esc((MOON_ICON_STYLES.find(item => item.id === atual) || {}).label || '')}</span></div>
    <p class="small muted" style="margin:-.2rem 0 .65rem">A lua mostra a fase real do dia em qualquer estilo. O aleatório é o padrão: a cada dia o Jaci sorteia um dos treze desenhos.</p>
    ${moonPickerHtml(atual, 'onboarding-moon-set')}
    <p class="small muted" style="margin:.6rem 0 0">${atual === 'aleatorio'
      ? `Aleatório ativo: hoje o Jaci usa ${esc(nome)}.`
      : 'O estilo escolhido fica fixo até você trocar em Configurações.'}</p>
  </div>`;
}


function onboardingIdentitySourceLabel() {
  const hasSiss = Boolean((Array.isArray(ONBOARDING.names) && ONBOARDING.names.length) || ONBOARDING.sissName);
  const hasTerritory = typeof TERRITORY !== 'undefined' && Array.isArray(TERRITORY) && TERRITORY.length > 0;
  if (hasSiss && hasTerritory) return 'nomes do SISS e da planilha da equipe';
  if (hasSiss) return 'nomes lidos do SISS';
  if (hasTerritory) return 'nomes da planilha da equipe';
  return 'digite seu nome';
}

function onboardingNameListHtml() {
  const names = onboardingNamesForList();
  return names.length
    ? names.map(item => `<button class="onboarding-pick ${onboardingNameActive(item.name) ? 'is-active' : ''}" data-action="onboarding-pick-name" data-name="${esc(item.name)}" type="button" role="option">
        <strong>${esc(item.name)}</strong>
        <span>${esc(item.specialty || 'Sem especialidade informada')}${item.team ? ` • ${esc(teamLabel(item.team) || item.team)}` : ''}${item.microarea ? ` • microárea ${esc(item.microarea)}` : ''}</span>
      </button>`).join('')
    : '<div class="onboarding-pick-empty">Nenhum nome encontrado. Digite para criar um usuário não reconhecido.</div>';
}

function onboardingTeamListHtml() {
  const teams = onboardingTeamsForList();
  return `<button class="onboarding-pick ${!ONBOARDING.pickedTeam ? 'is-active' : ''}" data-action="onboarding-pick-team" data-team="" type="button" role="option"><strong>Sem equipe</strong><span>Continuar sem equipe e definir depois</span></button>
    ${teams.length
      ? teams.map(team => `<button class="onboarding-pick ${normalize(team) === normalize(ONBOARDING.pickedTeam) ? 'is-active' : ''}" data-action="onboarding-pick-team" data-team="${esc(team)}" type="button" role="option"><strong>${esc(team)}</strong></button>`).join('')
      : '<div class="onboarding-pick-empty">Nenhuma equipe encontrada. Digite uma equipe nova.</div>'}`;
}

function onboardingTeamHintHtml() {
  const ownFile = sissUnitHasOwnFile(ONBOARDING.unit);
  const base = ownFile
    ? 'As áreas vêm do arquivo próprio desta unidade.'
    : 'Sem arquivo próprio, o Jaci usa os nomes de equipe do SISS desta unidade.';
  return `${base}${ONBOARDING.pickedMicro ? ` Microárea ${esc(ONBOARDING.pickedMicro)} vem da planilha da equipe.` : ''}`;
}

function onboardingIdentityHint() {
  if (ONBOARDING.visitor) return 'Você entrou como VISITANTE. Pode usar o Jaci agora e definir seu nome depois em Configurações.';
  const name = String(ONBOARDING.userName || '').trim();
  const picked = onboardingNameFor(name);
  if (picked) {
    const firstOnly = onboardingNameKey(picked.name).split(/\s+/).length < 2;
    const base = `Nome encontrado na lista • ${picked.specialty || 'sem especialidade informada'}`;
    return firstOnly
      ? `${base}. A planilha da equipe traz só o primeiro nome: complete o nome completo, porque é ele que o SissOnline e as Arboviroses usam no envio de visitas.`
      : base;
  }
  if (name) return 'Este nome não está na lista: você pode criar um usuário não reconhecido.';
  return '';
}

function onboardingIdentityButtonLabel() {
  if (ONBOARDING.visitor) return 'Continuar como visitante';
  return onboardingNameFor(ONBOARDING.userName) ? 'Continuar' : 'Criar usuário não reconhecido';
}

function onboardingIdentityHtml() {
  const sourceLabel = onboardingIdentitySourceLabel();
  return `<div class="onboarding-block">
    <div class="onboarding-block-head"><h3>Seu nome</h3><span data-onboarding-name-source>${esc(sourceLabel)}</span></div>
    ${onboardingTerritoryNote()}
    <div data-onboarding-progress-box>${onboardingProgressHtml()}</div>
    <label class="field"><span class="field-label">Nome de usuário</span><input class="input input-block" type="text" name="identityName" value="${esc(ONBOARDING.userName)}" placeholder="Digite seu nome para buscar na lista ou para inserir um novo." autocomplete="off" data-onboarding-input="name" data-onboarding-focus></label>
    <div class="onboarding-pick-list" id="onboarding-names" role="listbox" aria-label="Nomes encontrados">
      ${onboardingNameListHtml()}
    </div>
    <div class="onboarding-name-hint" id="onboarding-name-hint">${esc(onboardingIdentityHint())}</div>
  </div>
  <div class="onboarding-block">
    <div class="onboarding-block-head"><h3>Equipe de saúde</h3><span>Opcional</span></div>
    <label class="field"><span class="field-label">Equipe de saúde</span><input class="input input-block" type="text" name="identityTeam" value="${esc(ONBOARDING.pickedTeam)}" placeholder="Digite o nome da sua equipe para filtrar ou criar uma." autocomplete="off" data-onboarding-input="team"></label>
    <div class="onboarding-pick-list onboarding-pick-list-sm" id="onboarding-teams" role="listbox" aria-label="Equipes encontradas">
      ${onboardingTeamListHtml()}
    </div>
    <div class="onboarding-name-hint" id="onboarding-team-hint">${onboardingTeamHintHtml()}</div>
  </div>`;
}

function onboardingWelcomeHtml() {
  const base = typeof LARGE_BASE_META !== 'undefined' && LARGE_BASE_META ? Number(LARGE_BASE_META.total) || 0 : 0;
  const baixando = ONBOARDING.cadastrosState === 'running' || ONBOARDING.loginBusy || ONBOARDING.agendaState === 'running';
  /* A opção fica sempre disponível: se os arquivos ainda estão chegando, a
     pessoa pode escolher e esperar os downloads terminarem em segundo plano. */
  const sissDetail = base > 0
    ? `${Number(base).toLocaleString('pt-BR')} pessoas baixadas nesta abertura, mais a agenda de ±30 dias.${baixando ? ' Os demais relatórios continuam sendo baixados.' : ''}`
    : ONBOARDING.cadastrosState === 'running'
      ? 'A agenda e os cadastros continuam sendo baixados do SissOnline; os arquivos entram sozinhos assim que chegarem.'
      : ONBOARDING.loginBusy || ONBOARDING.agendaState === 'running'
        ? 'Entrando no SissOnline para baixar a agenda, os cadastros e os relatórios. Você pode escolher e esperar os arquivos chegarem.'
        : ONBOARDING.cadastrosState === 'error'
          ? 'Os cadastros não vieram agora; o Jaci continua tentando e você pode tentar de novo depois em Cadastros.'
          : ONBOARDING.sissOk
            ? 'Agenda do SISS pronta. Os cadastros e relatórios entram assim que forem baixados.'
            : 'Os dados do SISS começam a ser baixados com o login. Você pode escolher esta opção e esperar os arquivos chegarem.';
  return `<div class="onboarding-block">
    <div class="onboarding-block-head"><h3>Como você quer começar?</h3><span>Pode mudar depois em Configurações</span></div>
    <div class="onboarding-data-options">
      <button class="onboarding-data-option" data-action="onboarding-data-mode" data-mode="empty" type="button">
        <span class="onboarding-data-icon">${icon('folder')}</span>
        <span><strong>Começar em branco</strong><span>Sem agenda, sem cadastros e sem dados fictícios. Interrompe o download do SISS e esconde o que veio dele; o que já está guardado não é apagado.</span></span>
      </button>
      <button class="onboarding-data-option" data-action="onboarding-data-mode" data-mode="demo" type="button">
        <span class="onboarding-data-icon">${icon('sparkles')}</span>
        <span><strong>Ver com dados fictícios</strong><span>Um retrato de demonstração para conhecer a interface. Nenhum dado real.</span></span>
      </button>
      <button class="onboarding-data-option" data-action="onboarding-data-mode" data-mode="siss" type="button">
        <span class="onboarding-data-icon">${icon('database')}</span>
        <span><strong>Usar as informações do SISS</strong><span>${esc(sissDetail)}</span></span>
      </button>
    </div>
    <div class="field-hint" style="margin-top:.7rem">${icon('info')}O Jaci não usa servidor próprio. Tudo o que entra fica neste computador.</div>
    <div data-onboarding-progress-box>${onboardingProgressHtml()}</div>
  </div>`;
}

function onboardingLoginReady() {
  return Boolean(
    String(ONBOARDING.loginUser || '').trim() &&
    String(ONBOARDING.password || '').length &&
    String(ONBOARDING.challenge || '').trim() &&
    String(ONBOARDING.unit || '').trim()
  );
}

function onboardingSyncLoginButton() {
  const botao = document.querySelector('[data-action="onboarding-login"]');
  if (!botao) return;
  const pronto = onboardingLoginReady();
  botao.disabled = Boolean(ONBOARDING.loginBusy) || !pronto;
  botao.setAttribute('aria-disabled', botao.disabled ? 'true' : 'false');
  botao.title = pronto
    ? ''
    : 'Preencha a unidade, o número de usuário, a senha e o desafio para entrar.';
}

function onboardingFootHtml(step) {
  if (step === 'login') {
    const busy = ONBOARDING.loginBusy;
    const pronto = onboardingLoginReady();
    return `<button class="btn btn-secondary" data-action="onboarding-visitor" type="button" ${busy ? 'disabled' : ''}>${icon('users')}Entrar como VISITANTE</button>
      <button class="btn btn-primary" data-action="onboarding-login" type="button" ${busy || !pronto ? 'disabled' : ''} title="${pronto ? '' : 'Preencha a unidade, o número de usuário, a senha e o desafio para entrar.'}">${busy ? `${icon('refresh')}Entrando…` : `${icon('arrow-right')}Confirmar e entrar`}</button>`;
  }
  if (step === 'privacidade' || step === 'uso' || step === 'legal') {
    return `<button class="btn btn-ghost" data-action="onboarding-back-login" type="button">${icon('arrow-left')}Voltar ao login</button>
      <span class="spacer"></span>
      <button class="btn btn-primary" data-action="onboarding-doc-accept" data-doc="${step}" type="button">${icon('check')}Concordo e continuar</button>`;
  }
  if (step === 'identity') {
    return `<button class="btn btn-ghost" data-action="onboarding-back-login" type="button">${icon('arrow-left')}Voltar ao login do SISS</button>
      <span class="spacer"></span>
      <button class="btn btn-primary" data-action="onboarding-identity-done" type="button">${icon('check')}${esc(onboardingIdentityButtonLabel())}</button>`;
  }
  if (step === 'type') {
    return `<button class="btn btn-secondary" data-action="onboarding-type-skip" type="button">Usar o padrão</button>
      <span class="spacer"></span>
      <button class="btn btn-primary" data-action="onboarding-to-palette" type="button">${icon('arrow-right')}Continuar</button>`;
  }
  if (step === 'palette') {
    return `<button class="btn btn-ghost" data-action="onboarding-back-type" type="button">${icon('arrow-left')}Voltar à tipografia</button>
      <span class="spacer"></span>
      <button class="btn btn-primary" data-action="onboarding-to-moon" type="button">${icon('arrow-right')}Continuar</button>`;
  }
  if (step === 'moon') {
    return `<button class="btn btn-ghost" data-action="onboarding-back-palette" type="button">${icon('arrow-left')}Voltar à paleta</button>
      <button class="btn btn-secondary" data-action="onboarding-moon-skip" type="button">Usar aleatório</button>
      <span class="spacer"></span>
      <button class="btn btn-primary" data-action="onboarding-to-welcome" type="button">${icon('arrow-right')}Continuar</button>`;
  }
  return `<button class="btn btn-secondary" data-action="onboarding-data-mode" data-mode="empty" type="button">Começar em branco</button>`;
}

function onboardingAdvanceDocs(docId) {
  ONBOARDING.docs[docId] = true;
  state.termsDocs = state.termsDocs || {};
  state.termsDocs[docId] = TERMS_VERSION;
  const next = docId === 'privacidade' ? 'uso' : docId === 'uso' ? 'legal' : 'identity';
  if (next === 'identity') {
    state.termsVersion = TERMS_VERSION;
    state.termsAcceptedAt = stampNow();
  }
  savePrefs();
  ONBOARDING.step = next;
  ONBOARDING.error = '';
  renderOnboarding();
}

/* ---------- Interações ---------- */

/* Lê os campos de login do DOM: gerenciador de senhas e colagem podem não
   disparar `input`. */
function onboardingSyncLoginFields() {
  const get = kind => document.querySelector(`[data-onboarding-input="${kind}"]`);
  const user = get('user');
  const password = get('password');
  const challenge = get('challenge');
  if (user) ONBOARDING.loginUser = user.value.trim();
  if (password) ONBOARDING.password = password.value;
  if (challenge) ONBOARDING.challenge = challenge.value;
}

function onboardingIdentityStateFor(name, options = {}) {
  const clean = String(name || '').trim();
  const match = onboardingNameFor(clean);
  const territory = match ? onboardingTerritoryFor(clean) : null;
  const territoryTeam = String(territory && territory.team || '').trim();
  const territoryMicro = String(territory && territory.microarea || '').trim();
  const team = options.keepTeam ? String(options.team || '').trim() : territoryTeam;
  const coherent = territory && team && (!territoryTeam || normalize(team) === normalize(territoryTeam));
  return {
    match,
    territory,
    picked: match ? match.name : '',
    team,
    microarea: coherent ? territoryMicro : ''
  };
}

function onboardingSyncIdentityTeamState() {
  const resolved = onboardingIdentityStateFor(ONBOARDING.userName, {
    keepTeam: true,
    team: ONBOARDING.pickedTeam
  });
  ONBOARDING.picked = resolved.picked;
  ONBOARDING.pickedMicro = resolved.microarea;
}

/* Reaplica o catálogo atual sobre o nome da tela. O nome vindo do SISS é
   sugerido só quando a pessoa ainda não escreveu outro; a equipe/microárea
   são sempre recalculadas pela planilha, sem herdar estado antigo. */
function onboardingReconcileIdentity(options = {}) {
  const allowSuggest = options.allowSuggest !== false;
  let current = String(ONBOARDING.userName || '').trim();
  const login = String(ONBOARDING.loginUser || '').trim();
  const incoming = String(ONBOARDING.sissName || '').trim();
  const previousSiss = String(options.previousSiss || '').trim();
  let replaced = false;
  if (allowSuggest && incoming) {
    const untouched = !current || current === login
      || normalize(current) === normalize(incoming)
      || (previousSiss && normalize(current) === normalize(previousSiss));
    if (untouched && current !== incoming) {
      ONBOARDING.userName = incoming;
      current = incoming;
      ONBOARDING.teamManual = false;
      replaced = true;
    }
  }
  const resolved = onboardingIdentityStateFor(current, {
    keepTeam: Boolean(ONBOARDING.teamManual),
    team: ONBOARDING.pickedTeam
  });
  ONBOARDING.picked = resolved.picked;
  ONBOARDING.pickedTeam = resolved.team;
  ONBOARDING.pickedMicro = resolved.microarea;
  const nameInput = document.querySelector('[data-onboarding-input="name"]');
  if (nameInput && (replaced || document.activeElement !== nameInput) && nameInput.value !== ONBOARDING.userName) {
    nameInput.value = ONBOARDING.userName;
  }
  const teamInput = document.querySelector('[data-onboarding-input="team"]');
  if (teamInput && (replaced || document.activeElement !== teamInput) && teamInput.value !== ONBOARDING.pickedTeam) {
    teamInput.value = ONBOARDING.pickedTeam;
  }
  refreshOnboardingNameList();
  refreshOnboardingTeamList();
}

function onboardingInput(kind, value) {
  if (kind === 'user') ONBOARDING.loginUser = value;
  if (kind === 'password') ONBOARDING.password = value;
  if (kind === 'challenge') ONBOARDING.challenge = value;
  if (kind === 'name') {
    ONBOARDING.userName = value;
    if (normalize(value) !== 'visitante') ONBOARDING.visitor = false;
    ONBOARDING.teamManual = false;
    onboardingReconcileIdentity({ allowSuggest: false });
  }
  if (kind === 'team') {
    ONBOARDING.pickedTeam = value;
    ONBOARDING.teamQuery = value;
    ONBOARDING.teamManual = true;
    onboardingSyncIdentityTeamState();
    refreshOnboardingTeamList();
  }
  if (kind === 'user' || kind === 'password' || kind === 'challenge' || kind === 'unit') {
    onboardingSyncLoginButton();
  }
}

function onboardingSelect(kind, value) {
  if (kind === 'unit') {
    ONBOARDING.unit = value;
    ONBOARDING.teams = [];
    if (sissUnitHasOwnFile(value) && typeof fetchPublicTerritory === 'function' && !(typeof TERRITORY !== 'undefined' && TERRITORY.length)) {
      fetchPublicTerritory();
    } else {
      renderOnboarding();
    }
  }
}

function onboardingReveal() {
  ONBOARDING.showSecrets = !ONBOARDING.showSecrets;
  renderOnboarding();
}

function onboardingNameActive(itemName) {
  const item = onboardingNameKey(itemName);
  const typed = onboardingNameKey(ONBOARDING.userName);
  if (!item || !typed) return false;
  return item === typed || (item.split(/\s+/).length === 1 && typed.split(/\s+/)[0] === item);
}

function refreshOnboardingNameList() {
  const list = document.getElementById('onboarding-names');
  if (!list) return;
  list.innerHTML = onboardingNameListHtml();
  const hint = document.getElementById('onboarding-name-hint');
  if (hint) hint.textContent = onboardingIdentityHint();
  const source = document.querySelector('[data-onboarding-name-source]');
  if (source) source.textContent = onboardingIdentitySourceLabel();
  const done = document.querySelector('[data-action="onboarding-identity-done"]');
  if (done) done.innerHTML = `${icon('check')}${esc(onboardingIdentityButtonLabel())}`;
}

function refreshOnboardingTeamList() {
  const list = document.getElementById('onboarding-teams');
  if (list) list.innerHTML = onboardingTeamListHtml();
  const hint = document.getElementById('onboarding-team-hint');
  if (hint) hint.innerHTML = onboardingTeamHintHtml();
}

function onboardingPickName(name) {
  const typed = String(ONBOARDING.userName || '').trim();
  const key = onboardingNameKey(name);
  const typedKey = onboardingNameKey(typed);
  const typedFirst = typedKey.split(/\s+/)[0];
  /* A planilha pública guarda o primeiro nome. Se a pessoa digitou o nome
     completo e escolheu o primeiro nome da lista, o nome completo fica. */
  const keepTyped = typed && typedKey !== key && typedFirst === key;
  ONBOARDING.userName = keepTyped ? typed : name;
  ONBOARDING.visitor = false;
  ONBOARDING.teamManual = false;
  onboardingReconcileIdentity({ allowSuggest: false });
  const input = document.querySelector('[data-onboarding-input="name"]');
  if (input) input.value = ONBOARDING.userName;
  const teamInput = document.querySelector('[data-onboarding-input="team"]');
  if (teamInput) teamInput.value = ONBOARDING.pickedTeam;
}

function onboardingPickTeam(team) {
  ONBOARDING.pickedTeam = team;
  ONBOARDING.teamManual = true;
  ONBOARDING.teamQuery = '';
  onboardingSyncIdentityTeamState();
  const input = document.querySelector('[data-onboarding-input="team"]');
  if (input) input.value = team;
  refreshOnboardingTeamList();
}

/* Visitante escolhido já na primeira tela: segue para os termos com o nome
   "Visitante" pré-preenchido e sem busca automática. */
function onboardingVisitorLogin() {
  ONBOARDING.sissOk = false;
  ONBOARDING.visitor = true;
  ONBOARDING.names = [];
  ONBOARDING.nameSource = '';
  ONBOARDING.error = '';
  ONBOARDING.userName = 'Visitante';
  ONBOARDING.pickedTeam = '';
  ONBOARDING.pickedMicro = '';
  ONBOARDING.teamManual = false;
  ONBOARDING.password = '';
  ONBOARDING.challenge = '';
  ONBOARDING.step = 'privacidade';
  renderOnboarding();
}

function onboardingApplyIdentity(visitor) {
  const name = visitor ? 'Visitante' : String(ONBOARDING.userName || '').trim();
  if (!name) {
    toast('Digite seu nome ou entre como visitante.', 'error');
    return;
  }
  const resolved = visitor
    ? { match: null, territory: null, team: '', microarea: '' }
    : onboardingIdentityStateFor(name, { keepTeam: Boolean(ONBOARDING.teamManual), team: ONBOARDING.pickedTeam });
  const territory = resolved.territory;
  const team = visitor ? '' : String(resolved.team || '').trim();
  const microarea = visitor ? '' : String(resolved.microarea || '').trim();
  const picked = resolved.match;
  const specialty = visitor ? '' : (picked?.specialty || onboardingSpecialty(name));
  const me = typeof TEAM !== 'undefined' ? (TEAM.find(member => member.id === 't1') || TEAM[0]) : null;
  if (me) {
    me.name = name;
    me.team = team;
    me.microarea = microarea;
    me.specialty = specialty;
    me.visitor = Boolean(visitor);
    me.role = visitor ? 'Visitante' : (specialty || me.role || 'Profissional');
    me.short = visitor ? 'Visitante' : (me.short || me.role);
    me.agenda = !visitor;
  }
  state.identity = {
    name, team, microarea, specialty,
    unit: ONBOARDING.unit,
    source: visitor ? 'visitor' : picked
      ? (territory ? 'territory' : (picked.fromSiss || picked.source === 'siss' || picked.source === 'siss-user' ? 'siss' : 'territory'))
      : 'new',
    at: stampNow()
  };
  if (state.integrations && state.integrations.sissauto) {
    state.integrations.sissauto.agente = name;
    state.integrations.sissauto.microarea = microarea;
  }
  if (!visitor) {
    state.agendaProfessionals = agendaSelectionForTeam(name, team, microarea);
  } else {
    state.agendaProfessionals = [];
  }
  savePrefs();
  addLog(name, visitor ? 'Entrou como visitante na primeira abertura' : 'Definiu o próprio nome na primeira abertura', 'Configurações');
  ONBOARDING.step = 'type';
  ONBOARDING.error = '';
  renderOnboarding();
}

/* Escolha final dos dados. Fecha a abertura e aplica o modo. */
function onboardingFinishDataMode(mode) {
  const clean = mode === 'empty' || mode === 'demo' ? mode : 'siss';
  state.onboarded = true;
  savePrefs();
  jaciSetDataMode(clean, { silent: true });
  closeModal();
  if (typeof syncUserChip === 'function') syncUserChip();
  render(true);
  const acesso = typeof sissAccessLoad === 'function' ? sissAccessLoad() : null;
  const temAcesso = Boolean(acesso && typeof sissAccessComplete === 'function' && sissAccessComplete(acesso));
  let iniciouAgora = false;
  if (clean === 'siss') {
    jaciCarregarDadosSissGuardados();
    iniciouAgora = typeof jaciGarantirDownloadsSiss === 'function' && jaciGarantirDownloadsSiss();
  }
  const firstName = String((state.identity && state.identity.name) || '').split(/\s+/)[0];
  const base = typeof LARGE_BASE_META !== 'undefined' && LARGE_BASE_META ? Number(LARGE_BASE_META.total) || 0 : 0;
  const baixando = (typeof sissBaixando !== 'undefined' && sissBaixando)
    || (typeof state !== 'undefined' && state && (state.sissPlanoBusy || state.sissRefreshAllBusy))
    || ONBOARDING.cadastrosState === 'running'
    || iniciouAgora;
  const message = clean === 'empty'
    ? 'Jaci começou em branco. Você pode importar ou baixar os dados quando quiser.'
    : clean === 'demo'
      ? 'Dados fictícios ativos. Use Configurações para voltar ao SISS ou começar em branco.'
      : base > 0
        ? `Tudo pronto${firstName ? `, ${firstName}` : ''}. A agenda e os cadastros do SISS já estão neste computador.`
        : baixando
          ? `Tudo pronto${firstName ? `, ${firstName}` : ''}. Os arquivos e relatórios do SISS continuam sendo baixados e entram sozinhos quando chegarem.`
          : temAcesso
            ? `Tudo pronto${firstName ? `, ${firstName}` : ''}. Os dados do SISS entram assim que o download começar.`
            : `Tudo pronto${firstName ? `, ${firstName}` : ''}. Entre no SissOnline em Configurações → Integrações para baixar os dados do SISS.`;
  toast(message);
}

/* Ao escolher um ACS, a agenda já abre com a enfermeira e a médica da
   mesma área, além do próprio profissional. */
function agendaSelectionForTeam(name, team, microarea) {
  const list = typeof agendaProfessionalList === 'function' ? agendaProfessionalList() : [];
  const chosen = [];
  const findPro = candidate => {
    const key = normalize(candidate);
    if (!key) return null;
    const first = key.split(/\s+/)[0];
    const sameArea = pro => !team || !String(pro.team || '').trim() || normalize(pro.team) === normalize(team);
    const exact = list.find(pro => normalize(pro.name) === key && sameArea(pro));
    if (exact) return exact;
    const sameFirst = list.filter(pro => normalize(pro.name).split(/\s+/)[0] === first && sameArea(pro));
    if (!sameFirst.length) return null;
    const inTeam = sameFirst.find(pro => normalize(pro.team) === normalize(team));
    return inTeam || sameFirst[0];
  };
  const add = candidate => {
    const found = findPro(candidate);
    if (found && !chosen.includes(found.name)) chosen.push(found.name);
  };
  add(name);
  const rows = team && typeof TERRITORY !== 'undefined'
    ? TERRITORY.filter(row => normalize(row.area) === normalize(team))
    : [];
  rows.forEach(row => { add(row.nurse); add(row.doctor); });
  state.agendaScopes = state.agendaScopes || {};
  if (!state.agendaScopes[name]) state.agendaScopes[name] = { mode: 'all' };
  rows.forEach(row => {
    [row.nurse, row.doctor].forEach(pro => {
      const found = findPro(pro);
      if (found) state.agendaScopes[found.name] = { mode: 'all' };
    });
  });
  if (microarea) state.agendaScopes[name] = { mode: 'all' };
  return chosen;
}

function startFirstRun() {
  if (/[?&]onboarding=1(?:&|$)/.test(location.search)) {
    state.onboarded = false;
    openWelcome();
    return;
  }
  let docsOk = Boolean(state.termsDocs) && TERMS_TABS.every(tab => Boolean(state.termsDocs[tab.id]));
  /* Quem já aceitou esta mesma versão no formato antigo (documento único)
     não é obrigado a reler os três documentos. Uma versão nova pede aceite
     de novo, como antes. */
  if (!docsOk && state.onboarded && state.termsVersion === TERMS_VERSION) {
    state.termsDocs = { privacidade: TERMS_VERSION, uso: TERMS_VERSION, legal: TERMS_VERSION };
    savePrefs();
    docsOk = true;
  }
  if (!docsOk) {
    openWelcome();
    return;
  }
  if (!state.onboarded) openWelcome();
}
