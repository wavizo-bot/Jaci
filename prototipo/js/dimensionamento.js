'use strict';

/* ============================================================
   Dimensionamento de enfermagem (WISN/WPSN)
   ============================================================
   Absorve o programa Dimensionamento de Enfermagem dentro do Jaci.
   A unidade vem do Perfil, o período é escolhido aqui e o Jaci usa
   os atendimentos reais que já guardou para sugerir a produção.
   Nada é inventado: o que não existe na base fica em branco ou é
   mostrado como "não informado" para conferência manual.
   ============================================================ */

const DIM_PROCEDURES = [
  { key: 'demanda', name: 'Atendimento à demanda espontânea', short: 'Demanda espontânea' },
  { key: 'consulta', name: 'Consulta', short: 'Consulta' },
  { key: 'medicamentos', name: 'Administração de medicamentos', short: 'Medicamentos' },
  { key: 'exames', name: 'Assistência em exames', short: 'Exames' },
  { key: 'ambulatoriais', name: 'Procedimentos ambulatoriais', short: 'Proced. ambulatoriais' },
  { key: 'imunizacoes', name: 'Controle de imunizações', short: 'Imunizações' },
  { key: 'sinais', name: 'Sinais vitais e medidas antropométricas', short: 'Sinais vitais' },
  { key: 'puncao', name: 'Punção venosa: amostra de sangue', short: 'Punção venosa' },
  { key: 'visita', name: 'Visita domiciliar', short: 'Visita domiciliar' },
  { key: 'educacao', name: 'Promoção de ações educativas', short: 'Ações educativas' }
];

const DIM_INDIRECT_ITEMS = [
  { key: 'educacao_trabalhadores', name: 'Ações educativas dos trabalhadores de saúde', note: 'Tempo de educação permanente e reuniões de equipe.' },
  { key: 'controle_infeccao', name: 'Controle de infecção', note: 'Higienização, precauções e organização dos fluxos.' },
  { key: 'suprimentos', name: 'Controle de suprimentos', note: 'Conferência, pedidos e organização de insumos.' },
  { key: 'organizacao', name: 'Organização do processo de trabalho', note: 'Planejamento, escalas e rotinas da unidade.' },
  { key: 'documentacao', name: 'Documentação', note: 'Registros, prontuário e relatórios.' },
  { key: 'laboratorio', name: 'Interpretação de dados laboratoriais', note: 'Leitura e conferência de resultados.' },
  { key: 'territorio', name: 'Mapeamento e territorialização', note: 'Reconhecimento do território e das famílias.' },
  { key: 'referencia', name: 'Referência e contrarreferência', note: 'Contato com outros serviços e regulação.' },
  { key: 'reuniao_admin', name: 'Reunião administrativa', note: 'Reuniões de gestão e informes.' },
  { key: 'reuniao_cuidados', name: 'Reunião para avaliação dos cuidados profissionais', note: 'Discussão de casos e plano de cuidado.' },
  { key: 'supervisao', name: 'Supervisão dos trabalhos da unidade', note: 'Supervisão e apoio às equipes.' },
  { key: 'troca_info', name: 'Troca de informação sobre cuidados de saúde', note: 'Passagem de plantão e alinhamento entre profissionais.' },
  { key: 'vigilancia', name: 'Vigilância em saúde', note: 'Busca ativa, notificação e acompanhamento.' },
  { key: 'ocasionais', name: 'Ocasionais indiretas', note: 'Atividades indiretas não previstas nas demais linhas.' }
];

const DIM_DEFAULT_TIMES = {
  enf: { demanda: 0.39, consulta: 0.42, medicamentos: 0.21, exames: 0.31, ambulatoriais: 0.32, imunizacoes: 0.42, sinais: 0.2, puncao: 0.31, visita: 0.59, educacao: 0.47 },
  tec: { demanda: 0.54, consulta: 0, medicamentos: 0.22, exames: 0.38, ambulatoriais: 0.46, imunizacoes: 0.51, sinais: 0.22, puncao: 0.21, visita: 0.79, educacao: 0.46 }
};

const DIM_DEFAULT_INDIRECT = {
  enf: { educacao_trabalhadores: 2.1, controle_infeccao: 0.1, suprimentos: 0.5, organizacao: 3.7, documentacao: 12.4, laboratorio: 0.2, territorio: 0.1, referencia: 0.3, reuniao_admin: 5.9, reuniao_cuidados: 1.9, supervisao: 0.4, troca_info: 6.2, vigilancia: 1.3, ocasionais: 10.5 },
  tec: { educacao_trabalhadores: 1.4, controle_infeccao: 1.5, suprimentos: 3.7, organizacao: 1.0, documentacao: 9.5, laboratorio: 0.1, territorio: 0, referencia: 0.3, reuniao_admin: 1.5, reuniao_cuidados: 1.0, supervisao: 0, troca_info: 3.0, vigilancia: 0.4, ocasionais: 18.8 }
};

const DIM_CATEGORIES = ['enf', 'tec'];
const DIM_CAT_LABEL = { enf: 'Enfermeiros', tec: 'Técnicos e auxiliares' };
const DIM_CAT_SHORT = { enf: 'Enfermeiro(a)', tec: 'Técnico(a) / Auxiliar' };
const DIM_ROLES = ['Enfermeiro', 'Técnico de Enfermagem', 'Auxiliar de Enfermagem'];
const DIM_ROLE_CATEGORY = { 'Enfermeiro': 'enf', 'Técnico de Enfermagem': 'tec', 'Auxiliar de Enfermagem': 'tec' };
const DIM_STATUS_LABEL = { active: 'Ativo', leave: 'Afastado', inactive: 'Inativo' };
const DIM_REPORT_CARDS = [
  { id: 'resumo', title: 'Quadro para afixar', icon: 'clipboard', tone: 'purple', description: 'Resumo de uma página com o quadro atual, o necessário e o saldo por categoria.' },
  { id: 'memoria', title: 'Memória de cálculo', icon: 'calculator', tone: 'blue', description: 'Passo a passo do TTD, da produção direta e dos cuidados indiretos.' },
  { id: 'producao', title: 'Produção e tempos', icon: 'activity', tone: 'green', description: 'Quantidade por procedimento, tempo unitário e horas de cuidado direto.' },
  { id: 'equipe', title: 'Equipe nominal', icon: 'users', tone: 'amber', description: 'Quem compõe o quadro, vínculo, carga semanal e observações.' },
  { id: 'ausencias', title: 'Ausências e dias disponíveis', icon: 'calendar', tone: 'clay', description: 'Feriados, férias e licenças que reduzem o tempo de trabalho disponível.' },
  { id: 'atividades', title: 'Atividades da equipe', icon: 'chart', tone: 'green', description: 'Consultas, atendimentos, visitas, grupos e guias feitos no período.' },
  { id: 'produtividade', title: 'Produtividade por profissional', icon: 'user', tone: 'blue', description: 'Atendimentos, procedimentos e agenda por nome, para conversa de equipe.' },
  { id: 'plano', title: 'Plano de prioridades', icon: 'target', tone: 'purple', description: 'Onde falta gente, o que revisar e o que registrar antes de contratar.' },
  { id: 'conferencia', title: 'Conferência anual', icon: 'check-circle', tone: 'amber', description: 'Folha de conferência e assinatura do responsável técnico.' }
];

/* ---------- utilidades ---------- */

function dimNorm(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}
function dimNum(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  let text = String(value ?? '').trim();
  if (!text) return 0;
  /* Campo numérico do navegador usa ponto decimal; texto colado em pt-BR pode
     vir com ponto de milhar e vírgula decimal. Cada formato tem sua regra. */
  if (text.includes(',')) text = text.replace(/\./g, '').replace(',', '.');
  else text = text.replace(/\s/g, '');
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : 0;
}
function dimRound(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round((Number(value || 0) + Number.EPSILON) * factor) / factor;
}
function dimFmt(value, digits = 2) {
  return Number(value || 0).toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
function dimPct(value, digits = 0) {
  return `${dimFmt(Number(value || 0) * 100, digits)}%`;
}
function dimUid(prefix = 'dim') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
function dimIso(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function dimParseIso(iso) {
  const [y, m, d] = String(iso || '').split('-').map(Number);
  if (!y || !m || !d) return null;
  const date = new Date(y, m - 1, d);
  return Number.isNaN(date.getTime()) ? null : date;
}
function dimAddDays(date, days) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}
/* Data local de um carimbo ISO; o fuso não pode adiantar o dia mostrado. */
function dimStampDate(iso) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : dimIso(date);
}

/* Mapeia o nome do procedimento do SISS para um dos dez grupos. */
const DIM_OTHER_PROFESSIONAL = [
  /^CONSULTA MEDICA\b/, /^CONSULTA MEDICA EM SAUDE DO TRABALHADOR\b/, /^TELECONSULTA MEDICA\b/,
  /^CONSULTA EM SAUDE DO TRABALHADOR\b/, /^AVALIACAO CARDIOLOGICA\b/, /^AVALIACAO DE RISCO CIRURGICO\b/,
  /^ELETROCARDIOGRAMA\b/, /^ULTRASSONOGRAFIA\b/, /^ENDOSCOPIA\b/, /^COLONOSCOPIA\b/, /^TESTE ERGOMETRICO\b/,
  /^BIOPSIA\b/, /^PUNCAO CIRURGICA\b/, /^DRENAGEM DE GLANDULA DE BARTHOLIN\b/, /ODONTOLOG/, /\bDENTE\b/,
  /\bDENTARIA\b/, /EXODONTIA/, /RESTAURACAO/, /RASPAGEM/, /SELAMENTO/, /PROFILAXIA/, /ENDODONT/, /PERIODONT/,
  /PROTESE/, /ORTODONT/, /CARIOSTATICO/, /\bFLUOR\b/, /SELANTE/, /PULPOTOMIA/, /CAPEAMENTO/, /ALVEOL/, /\bBOCA\b/,
  /MUCOSA ORAL/, /GENGIV/, /PERICORONARITE/, /ULOTOMIA/, /ULECTOMIA/, /RADIOGRAFIA OCLUSAL/, /RADIOGRAFIA PERIAPICAL/,
  /FOTOBIOMODULACAO/, /OSTEOTOMIA DAS FRATURAS ALVEOLO/, /ENXERTO GENGIVAL/, /REBORDO ALVEOLAR/, /NEVRALGIAS FACIAIS/,
  /REEMBASAMENTO/, /CONTENCAO DE DENTES/, /ODONTOSECCAO/, /CURETAGEM PERIAPICAL/, /SELAMENTO DE PERFURACAO RADICULAR/,
  /FRENECTOMIA/, /ADAPTACAO DE PROTESE/, /MANUTENCAO PERIODICA DE PROTESE/, /TRATAMENTO DE LESOES DA MUCOSA/
];
const DIM_PROCEDURE_RULES = [
  { key: 'imunizacoes', test: /VACINA|IMUNIZ|VACINACAO/ },
  { key: 'visita', test: /VISITA DOMICILIAR|ATENDIMENTO DOMICILIAR|VISITA POS OBITO|CONSULTA\/ATENDIMENTO DOMICILIAR/ },
  { key: 'exames', test: /PREPARACAO PARA O ELETROCARDIOGRAMA/ },
  { key: 'medicamentos', test: /ADMINISTRACAO DE MEDICAMENTOS|MEDICAMENTO.*VIA|INALACAO|NEBULIZACAO/ },
  { key: 'puncao', test: /COLETA DE MATERIAL PARA EXAME LABORATORIAL|COLETA DE SANGUE|PUNCAO VENOSA/ },
  { key: 'exames', test: /COLETA DE MATERIAL PARA EXAME|GLICEMIA CAPILAR|TESTE RAPIDO|TESTE DE GRAVIDEZ|PROVA DO LACO|TESTE DO PESINHO|TESTE DA ORELHINHA|TRIAGEM NEONATAL|TESTE DE HIV|TESTE DE SIFILIS|TESTE DE HEPATITE/ },
  { key: 'sinais', test: /AFERICAO DE PRESSAO|PRESSAO ARTERIAL|ANTROPOMETRICA|MEDICAO DE ALTURA|MEDICAO DE PESO|SINAIS VITAIS|TEMPERATURA|SATURACAO|FREQUENCIA CARDIACA|FREQUENCIA RESPIRATORIA/ },
  { key: 'educacao', test: /ATIVIDADE EDUCATIVA|ACAO COLETIVA|ATENDIMENTO EM GRUPO|TERAPIA EM GRUPO|OFICINA|PRATICAS CORPORAIS|SESSAO DE MEDITACAO|SESSAO DE ANTROPOSOFIA|SESSAO DE AROMATERAPIA|EDUCACAO EM SAUDE|GRUPO DE|TELEORIENTACAO/ },
  { key: 'demanda', test: /ESCUTA INICIAL|ACOLHIMENTO|DEMANDA ESPONT|CLASSIFICACAO DE RISCO|ATENDIMENTO DE URGENCIA/ },
  { key: 'consulta', test: /^CONSULTA|^TELECONSULTA|AVALIACAO DO DESENVOLVIMENTO|AVALIACAO DO CRESCIMENTO|AVALIACAO MULTIDIMENSIONAL|CONSULTA PRE-NATAL|CONSULTA PUERPERAL|TELEMONITORAMENTO|ADESAO A ASSISTENCIA PRE-NATAL|CONCLUSAO DA ASSISTENCIA PRE-NATAL|REGISTRO DE PLANEJAMENTO ANTECIPADO DE CUIDADOS/ },
  { key: 'ambulatoriais', test: /CURATIVO|RETIRADA DE PONTOS|CATETERISMO|SONDAGEM|LAVAGEM|DRENAGEM|EXCISAO|SUTURA|DEBRIDAMENTO|REMOCAO DE CERUMEN|CAUTERIZACAO|INSERCAO DO DISPOSITIVO|RETIRADA DO DISPOSITIVO|INSERCAO DO IMPLANTE|RETIRADA DO IMPLANTE|RETIRADA DE CORPO ESTRANHO|SESSAO DE AURICULOTERAPIA|SESSAO DE MASSOTERAPIA|TRATAMENTO EM MEDICINA TRADICIONAL CHINESA|ORDENHA MAMARIA|EXAME DO PE DIABETICO/ }
];
function dimCleanProcedure(value) {
  return dimNorm(value).replace(/^\d+\s*-\s*/, '').replace(/\s*\.$/, '').trim();
}
function dimMapProcedure(value) {
  const name = dimCleanProcedure(value);
  if (!name) return '';
  if (DIM_OTHER_PROFESSIONAL.some(test => test.test(name))) return '';
  const found = DIM_PROCEDURE_RULES.find(rule => rule.test.test(name));
  return found ? found.key : '';
}
function dimRoleFromText(value) {
  const text = dimNorm(value);
  if (!text) return '';
  if (/AUXILIAR DE ENFERMAGEM|AUXILIAR DE ENFERM/.test(text)) return 'Auxiliar de Enfermagem';
  if (/TECNIC[OA]? DE ENFERMAGEM|TECNIC[OA]? EM ENFERMAGEM|TECNICO DE ENFERMAGEM/.test(text)) return 'Técnico de Enfermagem';
  if (/ENFERMEIR/.test(text)) return 'Enfermeiro';
  return '';
}
function dimCatOfRole(role) {
  return DIM_ROLE_CATEGORY[role] || '';
}
function dimCatOfProfessional(name) {
  const map = dimProfessionalRoleMap();
  return dimCatOfRole(map.get(dimNorm(name)) || '');
}
function dimProfessionalRoleMap() {
  const map = new Map();
  const consider = (name, roleText) => {
    const clean = String(name || '').trim();
    if (!clean) return;
    const role = dimRoleFromText(roleText);
    if (role && !map.has(dimNorm(clean))) map.set(dimNorm(clean), role);
  };
  if (typeof TEAM !== 'undefined' && Array.isArray(TEAM)) {
    TEAM.forEach(member => consider(member.name, `${member.role || ''} ${member.short || ''}`));
  }
  if (typeof currentProfessional === 'function') {
    const me = currentProfessional();
    if (me) consider(me.name, `${me.role || ''} ${me.short || ''}`);
  }
  const siss = [
    ...(typeof sissHistoryProfessionals === 'function' ? sissHistoryProfessionals() : []),
    ...(typeof sissActiveProfessionals === 'function' ? sissActiveProfessionals() : [])
  ];
  siss.forEach(item => consider(item.name, `${item.specialty || ''} ${item.sissSpecialty || ''}`));
  /* Quem já entrou na equipe do dimensionamento (inclusive pelo Power BI)
     também define o papel dos atendimentos sem especialidade. */
  const project = typeof dimActive === 'function' ? dimActive() : null;
  if (project) {
    (Array.isArray(project.team) ? project.team : []).forEach(member => consider(member.name, member.role));
    const pbi = project.source && project.source.pbi && Array.isArray(project.source.pbi.people)
      ? project.source.pbi.people
      : [];
    pbi.forEach(item => consider(item.name, `${item.occupation || ''} ${item.role || ''}`));
  }
  return map;
}

/* ---------- projeto ---------- */

function dimDefaultPeriod() {
  const now = new Date();
  const year = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  return { year, startDate: `${year}-08-01`, endDate: `${year + 1}-07-31`, periodLabel: `${year}/${year + 1}` };
}
function dimPeriodLabel(startIso, endIso) {
  const start = dimParseIso(startIso);
  const end = dimParseIso(endIso);
  if (!start || !end) return '';
  const startYear = start.getFullYear();
  const endYear = end.getFullYear();
  if (startYear === endYear) return String(startYear);
  return `${startYear}/${endYear}`;
}
function dimProfileUnit() {
  /* Unidade do próprio Jaci. O campo do SissAuto é a unidade do agente
     territorial e pode apontar para outra equipe; fica só como última
     reserva para bases antigas. */
  return String(
    (state.integrations && state.integrations.siss && state.integrations.siss.unit) ||
    (state.identity && state.identity.unit) ||
    (state.integrations && state.integrations.sissauto && state.integrations.sissauto.unidade) ||
    ''
  ).trim();
}
function dimCityFromUnit(unit) {
  const text = String(unit || '');
  const match = text.match(/\s[—–-]\s*([^—–-]+?)(?:\/|\s*$)/);
  return match ? match[1].trim() : '';
}
function dimNewCategory(key) {
  return {
    production: Object.fromEntries(DIM_PROCEDURES.map(item => [item.key, 0])),
    directTimes: Object.assign({}, DIM_DEFAULT_TIMES[key]),
    indirect: Object.assign({}, DIM_DEFAULT_INDIRECT[key]),
    absences: { holidays: 0, vacation: 30, healthLeave: 0, otherLeave: 0, useHolidayCalendar: true, mode: 'average' },
    staffCount: 0
  };
}
function dimNewProject(partial = {}) {
  const period = dimDefaultPeriod();
  const unit = dimProfileUnit();
  const now = new Date();
  return Object.assign({
    id: dimUid('dimp'),
    unitName: unit,
    city: dimCityFromUnit(unit),
    periodLabel: period.periodLabel,
    startDate: period.startDate,
    endDate: period.endDate,
    settings: { weeksPerYear: 52, daysPerWeek: 5, hoursPerDay: 8 },
    holidayManual: null,
    teamMode: 'list',
    categories: { enf: dimNewCategory('enf'), tec: dimNewCategory('tec') },
    team: [],
    notes: '',
    responsibleName: String((typeof currentProfessional === 'function' && currentProfessional() ? currentProfessional().name : '') || ''),
    responsibleCoren: '',
    signatureCity: dimCityFromUnit(unit),
    signatureDate: dimIso(now),
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    source: { autoAt: '', autoRecords: 0, autoProfessionals: 0, unmapped: [] },
    reviewedAt: ''
  }, partial);
}
function dimProjects() {
  if (!state.dim || !Array.isArray(state.dim.projects)) state.dim = { projects: [], activeId: '', step: 0, report: '' };
  return state.dim.projects;
}
function dimNormalize(project) {
  if (!project || typeof project !== 'object') return project;
  if (!project.settings) project.settings = { weeksPerYear: 52, daysPerWeek: 5, hoursPerDay: 8 };
  if (project.holidayManual === undefined) project.holidayManual = null;
  if (!Array.isArray(project.team)) project.team = [];
  if (!project.categories || typeof project.categories !== 'object') project.categories = {};
  DIM_CATEGORIES.forEach(key => {
    if (!project.categories[key]) project.categories[key] = dimNewCategory(key);
    const category = project.categories[key];
    if (!category.production || typeof category.production !== 'object') category.production = {};
    if (!category.directTimes || typeof category.directTimes !== 'object') category.directTimes = Object.assign({}, DIM_DEFAULT_TIMES[key]);
    if (!category.indirect || typeof category.indirect !== 'object') category.indirect = Object.assign({}, DIM_DEFAULT_INDIRECT[key]);
    if (!category.absences || typeof category.absences !== 'object') category.absences = { holidays: 0, vacation: 30, healthLeave: 0, otherLeave: 0, useHolidayCalendar: true, mode: 'average' };
    DIM_PROCEDURES.forEach(item => { if (category.production[item.key] === undefined) category.production[item.key] = 0; });
    DIM_INDIRECT_ITEMS.forEach(item => { if (category.indirect[item.key] === undefined) category.indirect[item.key] = DIM_DEFAULT_INDIRECT[key][item.key] || 0; });
  });
  if (!project.source || typeof project.source !== 'object') project.source = { autoAt: '', autoRecords: 0, autoProfessionals: 0, unmapped: [] };
  if (!Array.isArray(project.source.unmapped)) project.source.unmapped = [];
  /* Corrige projetos antigos que herdaram a unidade do agente territorial
     em vez da unidade do Jaci. Só troca quando o nome é exatamente o valor
     legado; um nome ajustado à mão continua valendo. */
  const legado = state.integrations && state.integrations.sissauto
    ? String(state.integrations.sissauto.unidade || '').trim() : '';
  const atual = dimProfileUnit();
  if (legado && atual && legado !== atual && String(project.unitName || '').trim() === legado) {
    project.unitName = atual;
    if (!project.city) project.city = dimCityFromUnit(atual);
    if (!project.signatureCity) project.signatureCity = project.city;
  }
  return project;
}
function dimActive() {
  const projects = dimProjects();
  let project = projects.find(item => item && item.id === state.dim.activeId) || null;
  if (!project && projects.length) {
    project = projects[0];
    state.dim.activeId = project.id;
  }
  return project ? dimNormalize(project) : null;
}
function dimEnsure() {
  let project = dimActive();
  if (project) return project;
  project = dimNewProject();
  dimProjects().unshift(project);
  state.dim.activeId = project.id;
  state.dim.step = 0;
  try { savePrefs(); } catch (error) { /* segue sem persistir */ }
  return project;
}
function dimSave() {
  const project = dimActive();
  if (project) project.updatedAt = new Date().toISOString();
  try { savePrefs(); } catch (error) { /* segue sem persistir */ }
}
function dimTouch() {
  dimSave();
}

/* ---------- cálculo ---------- */

function dimCounts(project, key) {
  const members = project.team.filter(member => dimCatOfRole(member.role) === key);
  return {
    active: members.filter(member => member.status === 'active').length,
    onLeave: members.filter(member => member.status === 'leave').length,
    inactive: members.filter(member => member.status === 'inactive').length,
    total: members.length
  };
}
function dimCurrentStaff(project, key) {
  if (project.teamMode === 'count') return Math.max(0, dimNum(project.categories[key].staffCount));
  return dimCounts(project, key).active;
}
function dimAbsenceBase(project, key) {
  if (project.teamMode === 'count') return Math.max(1, dimNum(project.categories[key].staffCount));
  const counts = dimCounts(project, key);
  return Math.max(1, counts.active + counts.onLeave);
}
/* Feriados: só vale o que a unidade definir à mão — nacionais, estaduais e
   municipais. O Jaci não consulta calendário nem internet; em branco é zero. */
function dimHolidayCount(project) {
  const manual = project && project.holidayManual;
  if (manual !== null && manual !== undefined && manual !== '' && Number.isFinite(Number(manual))) {
    return Math.max(0, Math.round(Number(manual)));
  }
  return 0;
}
function dimEffectiveAbsences(project, key) {
  const category = project.categories[key];
  const auto = category.absences.useHolidayCalendar ? dimHolidayCount(project) : 0;
  return {
    holidays: dimRound(category.absences.useHolidayCalendar ? auto : dimNum(category.absences.holidays), 4),
    vacation: dimRound(dimNum(category.absences.vacation), 4),
    healthLeave: dimRound(dimNum(category.absences.healthLeave), 4),
    otherLeave: dimRound(dimNum(category.absences.otherLeave), 4)
  };
}
function dimCalcCategory(project, key) {
  const category = project.categories[key];
  const absences = dimEffectiveAbsences(project, key);
  const settings = project.settings;
  const daysAvailable = dimNum(settings.weeksPerYear) * dimNum(settings.daysPerWeek);
  const daysWorked = Math.max(0, daysAvailable - absences.holidays - absences.vacation - absences.healthLeave - absences.otherLeave);
  const ttdHours = daysWorked * dimNum(settings.hoursPerDay);
  let directHours = 0;
  DIM_PROCEDURES.forEach(item => {
    directHours += Math.max(0, dimNum(category.production[item.key])) * Math.max(0, dimNum(category.directTimes[item.key]));
  });
  const indirectPct = DIM_INDIRECT_ITEMS.reduce((sum, item) => sum + Math.max(0, dimNum(category.indirect[item.key])), 0);
  const directRequired = ttdHours > 0 ? directHours / ttdHours : 0;
  const factor = indirectPct < 95 ? 1 - indirectPct / 100 : 0;
  const required = factor > 0 ? directRequired / factor : 0;
  const current = dimCurrentStaff(project, key);
  const balance = current - required;
  const ratio = required > 0 ? current / required : 0;
  let pressure = 'empty';
  if (directHours > 0 && ttdHours > 0 && factor > 0) {
    if (ratio >= 1.15) pressure = 'surplus';
    else if (ratio >= 0.95) pressure = 'balanced';
    else if (ratio >= 0.85) pressure = 'attention';
    else pressure = 'deficit';
  }
  return {
    key,
    daysAvailable: dimRound(daysAvailable, 2),
    daysWorked: dimRound(daysWorked, 2),
    ttdHours: dimRound(ttdHours, 2),
    absences,
    directHours: dimRound(directHours, 2),
    directRequired: dimRound(directRequired, 4),
    indirectPct: dimRound(indirectPct, 2),
    required: dimRound(required, 4),
    suggested: Math.ceil(required - 1e-9),
    current,
    balance: dimRound(balance, 4),
    ratio: dimRound(ratio, 4),
    pressure,
    counts: dimCounts(project, key)
  };
}
function dimCalc(project) {
  const enf = dimCalcCategory(project, 'enf');
  const tec = dimCalcCategory(project, 'tec');
  return {
    enf,
    tec,
    hasProduction: enf.directHours + tec.directHours > 0,
    totalCurrent: enf.current + tec.current,
    totalRequired: dimRound(enf.required + tec.required, 2),
    totalBalance: dimRound((enf.current + tec.current) - (enf.required + tec.required), 2)
  };
}
function dimPressureLabel(pressure) {
  return {
    surplus: 'Com folga',
    balanced: 'Equilibrado',
    attention: 'Atenção',
    deficit: 'Déficit',
    empty: 'Sem produção'
  }[pressure] || '—';
}
function dimPressureTone(pressure) {
  return {
    surplus: 'blue',
    balanced: 'green',
    attention: 'amber',
    deficit: 'clay',
    empty: 'gray'
  }[pressure] || 'gray';
}
function dimPressureHint(pressure) {
  return {
    surplus: 'A equipe atual cobre a carga de trabalho com folga.',
    balanced: 'A equipe atual está próxima do número necessário.',
    attention: 'A equipe está um pouco abaixo do necessário; acompanhe faltas e produção.',
    deficit: 'A equipe atual não cobre a carga de trabalho prevista.',
    empty: 'Informe a produção anual para calcular.'
  }[pressure] || '';
}

/* ---------- produção a partir do SISS/Jaci ---------- */

function dimPeriodRecords(project) {
  if (typeof sissAtendimentos !== 'function') return [];
  const list = sissAtendimentos();
  return (Array.isArray(list) ? list : []).filter(record =>
    record && record.date && record.date >= project.startDate && record.date <= project.endDate
  );
}
/* AT0024/AT0016 provam que houve atendimento mesmo sem procedimento
   classificado; a ocupação do AT0024 também identifica enfermagem e
   técnicos/auxiliares que não aparecem na agenda. */
function dimRecordPorDiagnostico(record) {
  const fontes = Array.isArray(record && record.fontes) && record.fontes.length
    ? record.fontes
    : [record && record.fonte];
  return fontes.includes('AT0024') || fontes.includes('AT0016');
}
function dimRecordRole(record, roleMap) {
  const mapped = roleMap.get(dimNorm(record.professional));
  if (mapped) return mapped;
  return dimRoleFromText(`${record.descricao || ''} ${record.specialty || ''}`);
}
function dimAutoProduction(options = {}) {
  const project = dimEnsure();
  const records = dimPeriodRecords(project);
  const roleMap = dimProfessionalRoleMap();
  const production = { enf: Object.fromEntries(DIM_PROCEDURES.map(item => [item.key, 0])), tec: Object.fromEntries(DIM_PROCEDURES.map(item => [item.key, 0])) };
  const unmapped = new Map();
  const professionals = new Set();
  let considered = 0;
  let ignored = 0;

  records.forEach(record => {
    /* Listagem de agendamento não prova atendimento. */
    if (record.agendaList) { ignored += 1; return; }
    const role = dimRecordRole(record, roleMap);
    const key = dimCatOfRole(role);
    if (!key) { ignored += 1; return; }
    professionals.add(String(record.professional || '').trim());
    const names = [];
    [record.procedure, ...(record.procedures || []), record.servico, ...(record.servicos || [])].forEach(value => {
      const clean = String(value || '').replace(/\s+/g, ' ').trim();
      if (clean && !names.some(item => dimNorm(item) === dimNorm(clean))) names.push(clean);
    });
    const groups = [];
    names.forEach(name => {
      const group = dimMapProcedure(name);
      if (group) groups.push(group);
      else if (dimNorm(name).length > 2) {
        const id = dimNorm(name);
        const current = unmapped.get(id) || { name, count: 0 };
        current.count += 1;
        unmapped.set(id, current);
      }
    });
    const uniqueGroups = [...new Set(groups)];
    uniqueGroups.forEach(group => { production[key][group] += 1; });
    const hasConsultation = uniqueGroups.includes('consulta') || uniqueGroups.includes('demanda');
    if (!hasConsultation && (record.fonte === 'AT0005' || record.fonte === 'AT0056' || dimRecordPorDiagnostico(record))) {
      production[key][record.tipo === 'espontanea' ? 'demanda' : 'consulta'] += 1;
    }
    considered += 1;
  });

  DIM_CATEGORIES.forEach(key => {
    project.categories[key].production = production[key];
  });
  /* Preserva o que veio do PEC e do Power BI: o preenchimento local não
     apaga essas fontes. */
  project.source = Object.assign({}, project.source, {
    autoAt: new Date().toISOString(),
    autoRecords: considered,
    autoProfessionals: professionals.size,
    autoIgnored: ignored,
    unmapped: [...unmapped.values()].sort((a, b) => b.count - a.count).slice(0, 80)
  });
  project.reviewedAt = '';
  dimTouch();
  if (!options.silent) {
    const totalMapped = DIM_CATEGORIES.reduce((sum, key) => sum + DIM_PROCEDURES.reduce((sub, item) => sub + production[key][item.key], 0), 0);
    toast(`${considered.toLocaleString('pt-BR')} atendimentos lidos; ${totalMapped.toLocaleString('pt-BR')} procedimentos classificados. Confira os itens sem grupo.`);
    render(true);
  }
  /* Pede ao PEC o PC0005 (produção) e o PC0004 (cadastros), usando o
     histórico do Power BI já aprendido para classificar. Roda em segundo
     plano: o resultado local já está na tela. */
  if (!options.silent && typeof dimPecAutoFromButtons === 'function') dimPecAutoFromButtons('production');
  return project.source;
}
function dimAutoTeam(options = {}) {
  const project = dimEnsure();
  const sissList = [
    ...(typeof sissHistoryProfessionals === 'function' ? sissHistoryProfessionals() : []),
    ...(typeof sissActiveProfessionals === 'function' ? sissActiveProfessionals() : [])
  ];
  /* O SISS traz o nome completo. A equipe do território às vezes guarda só o
     primeiro nome: quando ele já aparece no SISS, entra uma vez só. */
  const sissFirsts = new Set(sissList.map(item => dimNorm(item.name).split(' ').filter(Boolean)[0]).filter(Boolean));
  const seen = new Set(project.team.map(member => dimNorm(member.name)));
  const add = (name, roleText, origin) => {
    const clean = String(name || '').trim();
    if (!clean) return;
    const role = dimRoleFromText(roleText);
    if (!role) return;
    const key = dimNorm(clean);
    if (seen.has(key)) return;
    if (origin !== 'siss' && key.split(' ').length === 1 && sissFirsts.has(key)) return;
    seen.add(key);
    project.team.push({
      id: dimUid('dimt'),
      name: clean,
      role,
      status: 'active',
      weeklyHours: 40,
      note: '',
      origin
    });
  };
  if (typeof currentProfessional === 'function') {
    const me = currentProfessional();
    if (me) add(me.name, `${me.role || ''} ${me.short || ''}`, 'perfil');
  }
  if (typeof TEAM !== 'undefined' && Array.isArray(TEAM)) {
    TEAM.forEach(member => add(member.name, `${member.role || ''} ${member.short || ''}`, 'equipe'));
  }
  sissList.forEach(item => add(item.name, `${item.specialty || ''} ${item.sissSpecialty || ''}`, 'siss'));
  /* O Power BI também traz nomes e ocupação. Só entram os que ainda não foram
     informados pelo SISS, pelo Perfil ou pela equipe; os demais já estão
     cobertos e não são duplicados. */
  const pbiPeople = project.source && project.source.pbi && Array.isArray(project.source.pbi.people)
    ? project.source.pbi.people
    : [];
  pbiPeople.forEach(item => add(item.name, `${item.occupation || ''} ${item.role || ''}`, 'pbi'));
  const before = project.team.length;
  dimTouch();
  if (!options.silent) {
    toast(`${before} profissional${before === 1 ? '' : 's'} na lista. Ajuste os que não fazem parte desta unidade.`);
    render(true);
  }
  /* O mesmo pedido também consulta o PEC: equipe, produção e histórico do
     Power BI entram em segundo plano, com a barra de progresso. */
  if (!options.silent && typeof dimPecAutoFromButtons === 'function') dimPecAutoFromButtons('team');
  return before;
}

/* ---------- atividades reais no período ---------- */

function dimActivityStats(project) {
  const records = dimPeriodRecords(project);
  const attendance = records.filter(record => !record.agendaList);
  const consultations = attendance.filter(record => record.fonte === 'AT0005' || record.fonte === 'AT0056' || dimRecordPorDiagnostico(record) || (record.tipo && record.fonte !== 'AT0008'));
  const procedures = attendance.reduce((sum, record) => {
    const names = [record.procedure, ...(record.procedures || [])];
    return sum + names.filter(name => dimMapProcedure(name)).length;
  }, 0);
  const professionals = new Set(attendance.map(record => String(record.professional || '').trim()).filter(Boolean));
  const savedDays = (Array.isArray(state.savedVisitDays) ? state.savedVisitDays : [])
    .filter(date => date >= project.startDate && date <= project.endDate);
  let visitsDone = 0;
  let visitsMissed = 0;
  let visitsPending = 0;
  savedDays.forEach(date => {
    if (typeof dayVisits !== 'function' || typeof visitOutcome !== 'function') return;
    dayVisits(date).forEach(visit => {
      const outcome = visitOutcome(visit);
      if (outcome === 'realizada') visitsDone += 1;
      else if (outcome === 'nao') visitsMissed += 1;
      else visitsPending += 1;
    });
  });
  let meetings = 0;
  let meetingPeople = 0;
  if (typeof GROUPS !== 'undefined' && Array.isArray(GROUPS) && typeof groupMeetings === 'function') {
    GROUPS.forEach(group => {
      (groupMeetings(group) || []).forEach(meeting => {
        if (!meeting.date || meeting.date < project.startDate || meeting.date > project.endDate) return;
        meetings += 1;
        meetingPeople += Object.values(meeting.attendance || {}).filter(value => value === 'presente').length;
      });
    });
  }
  const guides = (Array.isArray(state.examGuides) ? state.examGuides : [])
    .filter(guide => guide && guide.data && guide.data >= project.startDate && guide.data <= project.endDate).length;
  return {
    records: attendance.length,
    consultations: consultations.length,
    procedures,
    professionals: professionals.size,
    visitDays: savedDays.length,
    visitsDone,
    visitsMissed,
    visitsPending,
    meetings,
    meetingPeople,
    guides,
    patients: typeof PATIENTS !== 'undefined' ? PATIENTS.length : 0
  };
}
function dimProfessionalRows(project) {
  const records = dimPeriodRecords(project).filter(record => !record.agendaList);
  const roleMap = dimProfessionalRoleMap();
  const map = new Map();
  records.forEach(record => {
    const name = String(record.professional || '').trim() || 'Não informado';
    const key = dimNorm(name);
    if (!map.has(key)) {
      map.set(key, {
        name,
        role: dimRecordRole(record, roleMap) || '',
        records: 0,
        consultations: 0,
        procedures: 0,
        last: ''
      });
    }
    const row = map.get(key);
    row.records += 1;
    if (record.fonte === 'AT0005' || record.fonte === 'AT0056' || dimRecordPorDiagnostico(record)) row.consultations += 1;
    row.procedures += [record.procedure, ...(record.procedures || [])].filter(value => dimMapProcedure(value)).length;
    if (record.date > row.last) row.last = record.date;
  });
  return [...map.values()].sort((a, b) => b.records - a.records || a.name.localeCompare(b.name, 'pt-BR'));
}

/* ---------- HTML auxiliar ---------- */

function dimInput(label, name, value, options = {}) {
  const type = options.type || 'text';
  const attrs = [
    options.min !== undefined ? `min="${options.min}"` : '',
    options.max !== undefined ? `max="${options.max}"` : '',
    options.step !== undefined ? `step="${options.step}"` : '',
    options.placeholder ? `placeholder="${esc(options.placeholder)}"` : '',
    options.readonly ? 'readonly' : '',
    options.data ? options.data : ''
  ].filter(Boolean).join(' ');
  return `<label class="field ${options.span ? 'span-2' : ''}">
    <span>${esc(label)}</span>
    <input class="input input-block" type="${type}" name="${esc(name)}" value="${esc(value)}" ${attrs}>
    ${options.hint ? `<span class="field-hint">${options.hint}</span>` : ''}
  </label>`;
}
function dimTextarea(label, name, value, options = {}) {
  return `<label class="field ${options.span ? 'span-2' : ''}">
    <span>${esc(label)}</span>
    <textarea class="input input-block" name="${esc(name)}" rows="${options.rows || 3}" placeholder="${esc(options.placeholder || '')}">${esc(value)}</textarea>
    ${options.hint ? `<span class="field-hint">${options.hint}</span>` : ''}
  </label>`;
}
function dimSelect(label, name, value, choices, options = {}) {
  return `<label class="field ${options.span ? 'span-2' : ''}">
    <span>${esc(label)}</span>
    <select class="select input-block" name="${esc(name)}">
      ${choices.map(choice => `<option value="${esc(choice[0])}"${String(value) === String(choice[0]) ? ' selected' : ''}>${esc(choice[1])}</option>`).join('')}
    </select>
    ${options.hint ? `<span class="field-hint">${options.hint}</span>` : ''}
  </label>`;
}
function dimToneClass(tone) {
  return ['green', 'clay', 'amber', 'blue', 'purple', 'gray'].includes(tone) ? tone : 'gray';
}
function dimProjectOptions() {
  const projects = dimProjects();
  return projects.map(project => `<option value="${esc(project.id)}"${project.id === state.dim.activeId ? ' selected' : ''}>${esc(project.unitName || 'Unidade sem nome')} • ${esc(project.periodLabel || '')}</option>`).join('');
}
function dimStepNav() {
  const steps = [
    ['Unidade', 'Identificação e jornada'],
    ['Equipe', 'Quem trabalha hoje'],
    ['Produção', 'Procedimentos e tempos'],
    ['Ausências', 'Férias e licenças'],
    ['Cuidados indiretos', 'Reuniões e documentação'],
    ['Resultado', 'Quadro e relatórios']
  ];
  const current = Math.max(0, Math.min(5, Number(state.dim.step) || 0));
  return `<div class="dim-steps" role="tablist" aria-label="Etapas do dimensionamento">
    ${steps.map((step, index) => `<button class="dim-step ${index === current ? 'is-active' : ''} ${index < current ? 'is-done' : ''}" data-dim-action="dim-step" data-step="${index}" type="button" role="tab" aria-selected="${index === current}">
      <span class="dim-step-number">${index < current ? icon('check') : index + 1}</span>
      <span class="dim-step-copy"><strong>${esc(step[0])}</strong><em>${esc(step[1])}</em></span>
    </button>`).join('')}
  </div>`;
}
function dimSummaryTile(value, label, tone = '') {
  return `<div class="summary-tile ${dimToneClass(tone)}"><strong>${esc(value)}</strong><span>${esc(label)}</span></div>`;
}
function dimSignBlock(project) {
  return `<div class="dim-sign">
    <div class="dim-sign-line"></div>
    <strong>${esc(project.responsibleName || 'Responsável técnico')}</strong>
    <span>${esc(project.responsibleCoren || 'COREN')}</span>
    <em>${esc(project.signatureCity || project.city || '')}${project.signatureDate ? `, ${fmtDate(project.signatureDate)}` : ''}</em>
  </div>`;
}

function dimReportSnapshot(report) {
  const fallback = Object.assign({}, report, {
    metric: '—',
    metricLabel: 'dimensionamento não calculado',
    rows: [['Nenhum dimensionamento calculado', '—', '—', '—']],
    summary: [
      { value: '—', label: 'quadro atual', tone: 'blue' },
      { value: '—', label: 'necessário (WISN)', tone: 'purple' },
      { value: '—', label: 'saldo', tone: 'amber' },
      { value: '—', label: 'razão WISN', tone: 'clay' }
    ],
    note: 'Abra Dimensionamento de enfermagem para informar a unidade, a produção e a equipe. O Jaci não estima quadro sem esses parâmetros.'
  });
  const project = dimActive();
  if (!project) return fallback;
  const result = dimCalc(project);
  if (!result.hasProduction) return fallback;
  const ratio = result.totalRequired > 0 ? result.totalCurrent / result.totalRequired : 0;
  return Object.assign({}, report, {
    metric: dimPct(ratio),
    metricLabel: 'razão WISN',
    rows: DIM_CATEGORIES.map(key => {
      const item = result[key];
      return [
        DIM_CAT_LABEL[key],
        item.required > 0 ? dimFmt(item.required, 1) : '—',
        String(item.current),
        item.required > 0 ? dimPct(item.ratio) : '—'
      ];
    }),
    summary: [
      { value: dimPct(ratio), label: 'razão WISN', tone: 'clay' },
      { value: dimFmt(result.totalRequired, 1), label: 'profissionais necessários', tone: 'purple' },
      { value: String(result.totalCurrent), label: 'no quadro atual', tone: 'blue' },
      { value: `${result.totalBalance > 0 ? '+' : ''}${dimFmt(result.totalBalance, 1)}`, label: result.totalBalance < 0 ? 'déficit estimado' : 'saldo estimado', tone: 'amber' }
    ],
    note: `Dimensionamento de ${project.unitName || 'unidade sem nome'} • ${project.periodLabel || 'período não definido'}. Calculado a partir dos dados deste computador; confira a produção antes de usar.`
  });
}
function dimDashboard() {
  const project = dimActive();
  if (!project) return { has: false, project: null, result: null };
  const result = dimCalc(project);
  return { has: result.hasProduction, project, result };
}

/* ---------- página ---------- */

function renderDimensionamento() {
  const project = dimEnsure();
  const result = dimCalc(project);
  const step = Math.max(0, Math.min(5, Number(state.dim.step) || 0));
  const body = [
    dimUnitStep,
    dimTeamStep,
    dimProductionStep,
    dimAbsenceStep,
    dimIndirectStep,
    dimResultStep
  ][step](project, result);

  return `<div class="page dim-page">
    ${pageHeader({
      eyebrow: 'Planejamento de equipe',
      title: 'Dimensionamento de enfermagem',
      description: 'Método WISN/WPSN com os dados reais deste computador. A unidade vem do Perfil; o período e a produção ficam aqui.',
      actions: `<button class="btn btn-secondary" data-dim-action="dim-new" type="button">${icon('plus')}Novo</button>
        <button class="btn btn-secondary" data-dim-action="dim-print" data-report="resumo" type="button">${icon('printer')}Imprimir quadro</button>
        <button class="btn btn-primary" data-dim-action="dim-save" type="button">${icon('save')}Salvar</button>`
    })}

    <div class="dim-project-bar">
      <div class="dim-project-id">
        <span class="dim-project-kicker">Dimensionamento</span>
        <strong>${esc(project.unitName || 'Unidade sem nome')}</strong>
        <em>${esc(project.periodLabel || 'Período não definido')} • ${esc(project.teamMode === 'count' ? 'equipe por quantidade' : `${project.team.length} profissionais na lista`)}</em>
      </div>
      <div class="dim-project-actions">
        ${dimProjects().length > 1 ? `<select class="select" data-dim-project aria-label="Trocar dimensionamento">${dimProjectOptions()}</select>` : ''}
        <span class="tiny muted">${project.updatedAt ? `Salvo em ${fmtDate(dimStampDate(project.updatedAt))}` : ''}</span>
        <button class="btn btn-ghost btn-sm" data-dim-action="dim-delete" type="button" title="Excluir este dimensionamento">${icon('trash')}</button>
      </div>
    </div>

    ${dimStepNav()}
    ${body}

    <div class="dim-nav">
      <button class="btn btn-secondary" data-dim-action="dim-back" type="button" ${step === 0 ? 'disabled' : ''}>${icon('arrow-left')}Etapa anterior</button>
      <span class="spacer"></span>
      <button class="btn btn-primary" data-dim-action="dim-next" type="button" ${step === 5 ? 'disabled' : ''}>Próxima etapa${icon('arrow-right')}</button>
    </div>
  </div>`;
}

/* ---------- etapa 1: unidade ---------- */

function dimUnitStep(project) {
  const units = typeof ARBO_UNIDADES !== 'undefined' && Array.isArray(ARBO_UNIDADES) ? ARBO_UNIDADES : [];
  const records = dimPeriodRecords(project);
  const professionals = new Set(records.map(record => String(record.professional || '').trim()).filter(Boolean));
  const agenda = typeof sissAgendaEvents === 'function'
    ? sissAgendaEvents().filter(event => event.date >= project.startDate && event.date <= project.endDate)
    : [];
  const days = new Set(records.map(record => record.date).filter(Boolean));
  const holidays = dimHolidayCount(project);
  return `<div class="dim-grid">
    <section class="card dim-card">
      <div class="card-head"><div><h2>Unidade e período</h2><p>O período define quais dados o Jaci procura.</p></div>${tag(project.periodLabel || 'sem período', 'green')}</div>
      <div class="card-body">
        <form class="form-grid" data-dim-form="unit">
          ${dimInput('Nome da unidade', 'unitName', project.unitName, { span: true, hint: 'Vem do Perfil. Pode ajustar o nome que aparece no relatório.', data: units.length ? `list="dim-units"` : '' })}
          ${units.length ? `<datalist id="dim-units">${units.map(unit => `<option value="${esc(unit)}"></option>`).join('')}</datalist>` : ''}
          ${dimInput('Cidade', 'city', project.city, { placeholder: 'Cidade da unidade' })}
          ${dimInput('Rótulo do período', 'periodLabel', project.periodLabel, { placeholder: '2026/2027' })}
          ${dimInput('Início', 'startDate', project.startDate, { type: 'date' })}
          ${dimInput('Fim', 'endDate', project.endDate, { type: 'date' })}
          <div class="span-2 dim-presets">
            <span class="tiny muted">Períodos comuns</span>
            <button class="btn btn-ghost btn-sm" data-dim-action="dim-preset" data-preset="sanitario" type="button">Ano sanitário (ago–jul)</button>
            <button class="btn btn-ghost btn-sm" data-dim-action="dim-preset" data-preset="civil" type="button">Ano civil (jan–dez)</button>
            <button class="btn btn-ghost btn-sm" data-dim-action="dim-use-profile" type="button">${icon('link')}Usar unidade do Perfil</button>
          </div>
          <div class="span-2 form-section-head"><h3>Jornada de trabalho</h3><span>Presunção inicial; ajuste se a unidade mudar</span></div>
          ${dimInput('Semanas por ano', 'weeksPerYear', project.settings.weeksPerYear, { type: 'number', min: 1, max: 53 })}
          ${dimInput('Dias por semana', 'daysPerWeek', project.settings.daysPerWeek, { type: 'number', min: 1, max: 7 })}
          ${dimInput('Horas por dia', 'hoursPerDay', project.settings.hoursPerDay, { type: 'number', min: 1, max: 24, step: '0.5' })}
          ${dimInput('Feriados no período', 'holidayPreview', holidays, { type: 'number', min: 0, step: 1, hint: 'Some os feriados que a unidade adota: nacionais, estaduais e municipais. O Jaci não busca feriados na internet; em branco conta zero.' })}
          <div class="span-2 dim-actions">
            <button class="btn btn-primary" type="submit">${icon('save')}Salvar unidade e período</button>
          </div>
        </form>
      </div>
    </section>

    <section class="card dim-card">
      <div class="card-head"><div><h2>O que o Jaci já tem</h2><p>Para o período escolhido, sem inventar números.</p></div>${tag('Base local', 'blue')}</div>
      <div class="card-body">
        <div class="dim-tiles">
          ${dimSummaryTile(records.filter(record => !record.agendaList).length.toLocaleString('pt-BR'), 'atendimentos no período', 'green')}
          ${dimSummaryTile(professionals.size.toLocaleString('pt-BR'), 'profissionais nos atendimentos', 'blue')}
          ${dimSummaryTile(agenda.length.toLocaleString('pt-BR'), 'compromissos na agenda', 'amber')}
          ${dimSummaryTile(days.size.toLocaleString('pt-BR'), 'dias com atendimento', 'purple')}
        </div>
        <div class="dim-note">${icon('info')}<span>O Jaci usa os relatórios que já foram baixados do SissOnline. Se algum mês estiver faltando, a produção aparece menor: confira em Organização → Relatórios baixados antes de concluir.</span></div>
        <div class="dim-note ${holidays ? '' : 'is-warn'}">${icon('calendar')}<span>${holidays
          ? `<strong>${holidays} feriado${holidays === 1 ? '' : 's'} definido${holidays === 1 ? '' : 's'} para o período</strong>. Vale exatamente esse total, somando nacionais, estaduais e municipais.`
          : '<strong>Nenhum feriado definido: o cálculo considera zero.</strong> Informe acima os feriados que a unidade adota (nacionais, estaduais e municipais).'}</span></div>
        <div class="dim-note">${icon('home')}<span><strong>Unidade:</strong> ${esc(project.unitName || 'não informada')}. O relatório impresso usa este nome e a cidade; nada é enviado para fora do computador.</span></div>
      </div>
    </section>
  </div>`;
}

/* ---------- etapa 2: equipe ---------- */

function dimTeamStep(project) {
  const counts = { enf: dimCounts(project, 'enf'), tec: dimCounts(project, 'tec') };
  const rows = project.team.slice().sort((a, b) => {
    const order = { 'Enfermeiro': 0, 'Técnico de Enfermagem': 1, 'Auxiliar de Enfermagem': 2 };
    return (order[a.role] ?? 9) - (order[b.role] ?? 9) || a.name.localeCompare(b.name, 'pt-BR');
  });
  return `<div class="dim-grid">
    <section class="card dim-card">
      <div class="card-head">
        <div><h2>Equipe de enfermagem</h2><p>Quem atendeu a unidade no período. A lista é editável.</p></div>
        ${tag(project.teamMode === 'count' ? 'Por quantidade' : `${project.team.length} na lista`, 'green')}
      </div>
      <div class="card-body">
        <div class="dim-toolbar">
          <div class="segmented">
            <button class="${project.teamMode !== 'count' ? 'is-active' : ''}" data-dim-action="dim-team-mode" data-mode="list" type="button">Lista nominal</button>
            <button class="${project.teamMode === 'count' ? 'is-active' : ''}" data-dim-action="dim-team-mode" data-mode="count" type="button">Só quantidade</button>
          </div>
          <span class="spacer"></span>
          <button class="btn btn-secondary btn-sm" data-dim-action="dim-auto-team" type="button">${icon('refresh')}Buscar no SISS e na equipe</button>
          <button class="btn btn-primary btn-sm" data-dim-action="dim-member-add" type="button">${icon('plus')}Adicionar</button>
        </div>

        ${project.teamMode === 'count' ? `<form class="form-grid" data-dim-form="team-count" style="margin-top:.8rem">
          ${dimInput('Enfermeiros no quadro', 'count.enf', project.categories.enf.staffCount, { type: 'number', min: 0 })}
          ${dimInput('Técnicos e auxiliares no quadro', 'count.tec', project.categories.tec.staffCount, { type: 'number', min: 0 })}
          <div class="span-2 dim-actions"><button class="btn btn-primary" type="submit">${icon('save')}Salvar quantidade</button></div>
        </form>` : ''}

        ${project.teamMode !== 'count' ? `<div class="table-wrap dim-table-wrap">
          <table class="table">
            <thead><tr><th>Profissional</th><th>Categoria</th><th>Vínculo</th><th class="num">Horas/semana</th><th>Origem</th><th></th></tr></thead>
            <tbody>
              ${rows.length ? rows.map(member => `<tr>
                <td class="strong">${esc(member.name)}${member.note ? `<div class="tiny muted">${esc(member.note)}</div>` : ''}</td>
                <td>${esc(member.role || '—')}</td>
                <td>${member.status === 'active' ? tag('Ativo', 'green') : member.status === 'leave' ? tag('Afastado', 'amber') : tag('Inativo', 'gray')}</td>
                <td class="num">${dimFmt(member.weeklyHours || 0, 0)}</td>
                <td><span class="tiny muted">${esc(member.origin === 'siss' ? 'SISS' : member.origin === 'perfil' ? 'Perfil' : member.origin === 'equipe' ? 'Equipe' : member.origin === 'pbi' ? 'Power BI' : 'Manual')}</span></td>
                <td class="dim-row-actions">
                  <button class="icon-btn icon-btn-sm" data-dim-action="dim-member-edit" data-member="${esc(member.id)}" type="button" title="Editar ${esc(member.name)}">${icon('edit')}</button>
                  <button class="icon-btn icon-btn-sm is-danger" data-dim-action="dim-member-remove" data-member="${esc(member.id)}" type="button" title="Remover ${esc(member.name)}">${icon('trash')}</button>
                </td>
              </tr>`).join('') : `<tr><td colspan="6" class="muted small">Nenhum profissional na lista. Use “Buscar no SISS e na equipe” ou adicione manualmente.</td></tr>`}
            </tbody>
          </table>
        </div>` : ''}
      </div>
    </section>

    <section class="card dim-card dim-side-card">
      <div class="card-head"><div><h2>Resumo do quadro</h2><p>Quem entra no cálculo agora.</p></div></div>
      <div class="card-body">
        ${DIM_CATEGORIES.map(key => `<div class="dim-stat-row">
          <span>${esc(DIM_CAT_LABEL[key])}</span>
          <strong>${dimCurrentStaff(project, key)}</strong>
        </div>
        <div class="dim-stat-sub">${counts[key].active} ativo${counts[key].active === 1 ? '' : 's'} • ${counts[key].onLeave} afastado${counts[key].onLeave === 1 ? '' : 's'} • ${counts[key].inactive} inativo${counts[key].inactive === 1 ? '' : 's'}</div>`).join('')}
        <div class="dim-note">${icon('info')}<span>Só o vínculo <strong>ativo</strong> entra como quadro atual. Quem está afastado ou inativo continua na lista para o histórico, mas não conta como disponível.</span></div>
        <div class="dim-note">${icon('alert-circle')}<span><strong>Técnicos e auxiliares</strong> muitas vezes não aparecem na agenda do SISS porque não fazem consultas. Confira a lista e adicione quem trabalha na unidade.</span></div>
      </div>
    </section>
  </div>`;
}

function openDimMember(memberId) {
  const project = dimEnsure();
  const member = memberId ? project.team.find(item => item.id === memberId) : null;
  const title = member ? 'Editar profissional' : 'Adicionar profissional';
  showModal({
    title,
    subtitle: 'A lista do dimensionamento é independente da agenda: serve para contar o quadro.',
    body: `<form id="dim-member-form" data-dim-form="member" data-member="${member ? esc(member.id) : ''}" class="form-grid">
      ${dimInput('Nome completo', 'name', member ? member.name : '', { span: true })}
      ${dimSelect('Categoria', 'role', member ? member.role : 'Enfermeiro', DIM_ROLES.map(role => [role, role]))}
      ${dimSelect('Vínculo', 'status', member ? member.status : 'active', [['active', 'Ativo'], ['leave', 'Afastado'], ['inactive', 'Inativo']])}
      ${dimInput('Horas por semana', 'weeklyHours', member ? member.weeklyHours : 40, { type: 'number', min: 1, max: 80, step: '0.5' })}
      ${dimInput('Observação', 'note', member ? member.note : '', { span: true, placeholder: 'Ex.: afastamento previsto, carga reduzida, contrato temporário' })}
    </form>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <span class="spacer"></span>
      <button class="btn btn-primary" type="submit" form="dim-member-form">${icon('save')}${member ? 'Salvar' : 'Adicionar'}</button>`
  });
}

/* ---------- etapa 3: produção ---------- */

function dimProductionStep(project, result) {
  const source = project.source || {};
  const unmapped = Array.isArray(source.unmapped) ? source.unmapped : [];
  return `<div class="dim-grid dim-grid-wide">
    <section class="card dim-card">
      <div class="card-head">
        <div><h2>Produção anual</h2><p>Quantidade e tempo médio de cada procedimento.</p></div>
        <button class="btn btn-secondary btn-sm" data-dim-action="dim-auto-production" type="button">${icon('refresh')}Preencher com o SISS</button>
      </div>
      <div class="card-body">
        <div class="dim-note ${source.autoAt ? '' : 'is-warn'}">${icon(source.autoAt ? 'check-circle' : 'alert-circle')}<span>${source.autoAt ? `<strong>${Number(source.autoRecords || 0).toLocaleString('pt-BR')} atendimentos lidos</strong> do SISS em ${fmtDate(dimStampDate(source.autoAt))}, de ${Number(source.autoProfessionals || 0)} profissionais. O preenchimento substitui as quantidades; os tempos médios continuam os padrões e podem ser ajustados.` : 'A produção ainda não foi preenchida. Use “Preencher com o SISS” ou digite as quantidades do relatório da unidade.'}</span></div>
        <form data-dim-form="production">
          <div class="dim-prod-grid">
            ${DIM_CATEGORIES.map(key => `<div class="dim-prod-col">
              <div class="dim-prod-head"><strong>${esc(DIM_CAT_LABEL[key])}</strong><span>${dimFmt(result[key].directHours, 1)} h de cuidado direto</span></div>
              <table class="dim-prod-table">
                <thead><tr><th>Procedimento</th><th>Qtd.</th><th>Horas/un.</th><th>Total</th></tr></thead>
                <tbody>
                  ${DIM_PROCEDURES.map(item => {
                    const quantity = dimNum(project.categories[key].production[item.key]);
                    const time = dimNum(project.categories[key].directTimes[item.key]);
                    return `<tr>
                      <td><span class="dim-proc-name">${esc(item.short)}</span><span class="dim-proc-note">${esc(item.name)}</span></td>
                      <td><input class="input dim-cell-input" type="number" min="0" step="1" name="prod.${key}.${item.key}" value="${quantity}" data-dim-calc></td>
                      <td><input class="input dim-cell-input" type="number" min="0" step="0.01" name="time.${key}.${item.key}" value="${time}" data-dim-calc></td>
                      <td class="num" data-dim-total="${key}.${item.key}">${dimFmt(quantity * time, 1)}</td>
                    </tr>`;
                  }).join('')}
                </tbody>
                <tfoot><tr><th colspan="3">Total de cuidado direto</th><th class="num" id="dim-direct-${key}">${dimFmt(result[key].directHours, 1)} h</th></tr></tfoot>
              </table>
            </div>`).join('')}
          </div>
          <div class="dim-actions">
            <button class="btn btn-primary" type="submit">${icon('save')}Salvar produção</button>
            <button class="btn btn-ghost" data-dim-action="dim-clear-production" type="button">Limpar quantidades</button>
            <span class="tiny muted">A tabela aceita vírgula ou ponto nos tempos.</span>
          </div>
        </form>
      </div>
    </section>

    <section class="card dim-card dim-side-card">
      <div class="card-head"><div><h2>Itens para conferir</h2><p>O que o SISS não classificou ou não informa.</p></div></div>
      <div class="card-body">
        ${Number(project.categories.enf.production.imunizacoes || 0) + Number(project.categories.tec.production.imunizacoes || 0) === 0 ? `<div class="dim-note is-warn" id="dim-immunity-warn">${icon('alert-circle')}<span><strong>Imunizações estão em zero.</strong> O SISS usado no Jaci não devolve a produção da sala de vacina. Informe a quantidade à mão ou mantenha zero e registre a ressalva no relatório. A integração com a sala de vacina ainda precisa ser definida.</span></div>` : ''}
        ${unmapped.length ? `<div class="dim-unmapped"><strong>${unmapped.length} nome${unmapped.length === 1 ? '' : 's'} sem grupo</strong><span class="tiny muted">Não entram na conta até serem classificados manualmente.</span>
          <ul>${unmapped.slice(0, 18).map(item => `<li><span>${esc(item.name)}</span><em>${item.count}</em></li>`).join('')}</ul>
          ${unmapped.length > 18 ? `<p class="tiny muted">E mais ${unmapped.length - 18}.</p>` : ''}
        </div>` : `<div class="dim-note">${icon('check-circle')}<span>Nenhum procedimento ficou sem grupo na última leitura do SISS.</span></div>`}
        <div class="dim-note">${icon('info')}<span><strong>Consultas e procedimentos:</strong> o Jaci conta uma consulta por pessoa, profissional e dia, e soma os procedimentos registrados no mesmo atendimento. É a mesma regra dos outros relatórios.</span></div>
      </div>
    </section>
  </div>
  ${typeof dimPecCard === 'function' ? dimPecCard(project) : ''}`;
}

/* ---------- etapa 4: ausências ---------- */

function dimAbsenceStep(project, result) {
  return `<div class="dim-grid">
    <section class="card dim-card">
      <div class="card-head"><div><h2>Ausências previstas</h2><p>Dias por profissional no ano. Ajuste a média da unidade.</p></div></div>
      <div class="card-body">
        <form data-dim-form="absences">
          <div class="dim-prod-grid">
            ${DIM_CATEGORIES.map(key => {
              const category = project.categories[key];
              const auto = category.absences.useHolidayCalendar;
              const autoCount = dimHolidayCount(project);
              return `<div class="dim-prod-col">
                <div class="dim-prod-head"><strong>${esc(DIM_CAT_LABEL[key])}</strong><span>${dimFmt(result[key].daysWorked, 1)} dias trabalhados</span></div>
                <label class="dim-check"><input type="checkbox" name="abs.${key}.auto" ${auto ? 'checked' : ''} data-dim-absence-auto="${key}"> Usar os feriados definidos no período (${autoCount})</label>
                <div class="form-grid">
                  ${dimInput('Feriados (dias)', `abs.${key}.holidays`, auto ? autoCount : category.absences.holidays, { type: 'number', min: 0, data: auto ? 'disabled' : '' })}
                  ${dimInput('Férias (dias)', `abs.${key}.vacation`, category.absences.vacation, { type: 'number', min: 0, step: '0.5' })}
                  ${dimInput('Licença de saúde (dias)', `abs.${key}.healthLeave`, category.absences.healthLeave, { type: 'number', min: 0, step: '0.5' })}
                  ${dimInput('Outras licenças (dias)', `abs.${key}.otherLeave`, category.absences.otherLeave, { type: 'number', min: 0, step: '0.5' })}
                </div>
              </div>`;
            }).join('')}
          </div>
          <div class="dim-actions">
            <button class="btn btn-primary" type="submit">${icon('save')}Salvar ausências</button>
            <button class="btn btn-ghost" data-dim-action="dim-copy-absences" type="button">Copiar enfermeiros para técnicos</button>
          </div>
        </form>
      </div>
    </section>

    <section class="card dim-card dim-side-card">
      <div class="card-head"><div><h2>Efeito no cálculo</h2><p>Dias e horas que sobram para o cuidado.</p></div></div>
      <div class="card-body">
        ${DIM_CATEGORIES.map(key => `<div class="dim-stat-row"><span>${esc(DIM_CAT_LABEL[key])}</span><strong>${dimFmt(result[key].ttdHours, 0)} h</strong></div>
          <div class="dim-stat-sub">${dimFmt(result[key].daysWorked, 1)} dias • ${dimFmt(result[key].absences.holidays, 1)} feriados • ${dimFmt(result[key].absences.vacation, 1)} férias • ${dimFmt(result[key].absences.healthLeave + result[key].absences.otherLeave, 1)} outras</div>`).join('')}
        <div class="dim-note is-warn">${icon('calendar')}<span><strong>Feriados municipais e estaduais</strong> não são adivinhados. Desmarque o calendário nacional e digite o número exato de dias úteis perdidos no período.</span></div>
        <div class="dim-note">${icon('info')}<span>Férias de 30 dias é a presunção inicial. Se a equipe vende dias ou tem escalas diferentes, ajuste a média antes de imprimir.</span></div>
      </div>
    </section>
  </div>`;
}

/* Etapa própria para os cuidados indiretos, para ficar fácil de achar. */
function dimIndirectStep(project, result) {
  return `<div class="dim-indirect-step">
    ${dimIndirectCard(project, result)}
  </div>`;
}

/* Cuidados indiretos: ficam na mesma etapa das ausências porque também
   reduzem o tempo que sobra para o cuidado direto. Cada linha mostra de onde
   vem o percentual e pode ser ajustada pela equipe. */
function dimIndirectCard(project, result) {
  return `<section class="card dim-card dim-indirect-card">
    <div class="card-head">
      <div><h2>Cuidados indiretos</h2><p>Reuniões, documentação, supervisão e outras atividades que não são cuidado direto.</p></div>
      <button class="btn btn-ghost btn-sm" data-dim-action="dim-restore-indirect" type="button">${icon('refresh')}Restaurar padrões</button>
    </div>
    <div class="card-body">
      <div class="dim-note">${icon('info')}<span><strong>De onde vêm os percentuais:</strong> são valores de referência do método WISN/WPSN para a atenção primária, medidos como parte da jornada de trabalho. Férias, feriados e licenças não entram aqui — eles são descontados na etapa de ausências. Ajuste cada linha à rotina real da unidade antes de imprimir.</span></div>
      <form data-dim-form="indirect">
        <div class="dim-prod-grid">
          ${DIM_CATEGORIES.map(key => `<div class="dim-prod-col">
            <div class="dim-prod-head"><strong>${esc(DIM_CAT_LABEL[key])}</strong><span>${dimFmt(result[key].indirectPct, 1)}% da jornada</span></div>
            <table class="dim-prod-table dim-indirect-table">
              <thead><tr><th>Atividade indireta</th><th>%</th></tr></thead>
              <tbody>
                ${DIM_INDIRECT_ITEMS.map(item => `<tr>
                  <td><span class="dim-proc-name">${esc(item.name)}</span><span class="dim-proc-note">${esc(item.note)}</span></td>
                  <td><input class="input dim-cell-input" type="number" min="0" max="100" step="0.1" name="ind.${key}.${item.key}" value="${dimNum(project.categories[key].indirect[item.key])}"></td>
                </tr>`).join('')}
              </tbody>
              <tfoot><tr><th>Total indireto</th><th class="num">${dimFmt(result[key].indirectPct, 1)}%</th></tr></tfoot>
            </table>
          </div>`).join('')}
        </div>
        <div class="dim-actions">
          <button class="btn btn-primary" type="submit">${icon('save')}Salvar cuidados indiretos</button>
          <span class="tiny muted">A soma precisa ficar abaixo de 95% para o cálculo fechar.</span>
        </div>
      </form>
    </div>
  </section>`;
}

/* ---------- etapa 5: resultado e relatórios ---------- */

function dimResultStep(project, result) {
  const deficits = DIM_CATEGORIES.map(key => result[key]).filter(item => item.required > 0 && item.balance < 0);
  return `<div class="dim-result">
    <div class="dim-tiles">
      ${dimSummaryTile(result.hasProduction ? dimFmt(result.totalCurrent, 0) : '—', 'quadro atual', 'blue')}
      ${dimSummaryTile(result.hasProduction ? dimFmt(result.totalRequired, 1) : '—', 'necessário (WISN)', 'purple')}
      ${dimSummaryTile(result.hasProduction ? `${result.totalBalance > 0 ? '+' : ''}${dimFmt(result.totalBalance, 1)}` : '—', 'saldo total', result.totalBalance < 0 ? 'clay' : 'green')}
      ${dimSummaryTile(result.hasProduction ? dimPct(result.totalRequired > 0 ? result.totalCurrent / result.totalRequired : 0) : '—', 'razão WISN', 'amber')}
    </div>

    ${!result.hasProduction ? `<div class="dim-note is-warn">${icon('alert-circle')}<span><strong>Ainda não há produção informada.</strong> Volte à etapa 3 e preencha as quantidades, ou use “Preencher com o SISS”.</span></div>` : deficits.length ? `<div class="dim-note is-warn">${icon('alert-triangle')}<span><strong>Atenção ao quadro:</strong> ${deficits.map(item => `${DIM_CAT_LABEL[item.key]} com saldo de ${dimFmt(item.balance, 1)}`).join('; ')}. O número é referência de planejamento e não decide contratação sozinho.</span></div>` : `<div class="dim-note">${icon('check-circle')}<span><strong>Quadro compatível</strong> com a carga informada. Revise a produção a cada ano e sempre que a unidade mudar.</span></div>`}

    <div class="dim-result-grid">
      ${DIM_CATEGORIES.map(key => {
        const item = result[key];
        return `<section class="card dim-result-card dim-${item.pressure}">
          <div class="card-head"><div><h2>${esc(DIM_CAT_LABEL[key])}</h2><p>${esc(dimPressureHint(item.pressure))}</p></div>${tag(dimPressureLabel(item.pressure), dimPressureTone(item.pressure))}</div>
          <div class="card-body">
            <div class="dim-big-numbers">
              <div><span>Atual</span><strong>${item.current}</strong></div>
              <div><span>Necessário</span><strong>${item.required > 0 ? dimFmt(item.required, 1) : '—'}</strong></div>
              <div><span>Saldo</span><strong class="${item.balance < 0 ? 'is-negative' : 'is-positive'}">${item.required > 0 ? `${item.balance > 0 ? '+' : ''}${dimFmt(item.balance, 1)}` : '—'}</strong></div>
            </div>
            <div class="dim-bar"><span style="width:${Math.min(100, Math.max(0, item.ratio * 100))}%"></span></div>
            <table class="table dim-mini-table">
              <tbody>
                <tr><td>Horas de cuidado direto</td><td class="num">${dimFmt(item.directHours, 0)} h</td></tr>
                <tr><td>TTD por profissional</td><td class="num">${dimFmt(item.ttdHours, 0)} h</td></tr>
                <tr><td>Cuidados indiretos</td><td class="num">${dimFmt(item.indirectPct, 1)}%</td></tr>
                <tr><td>Dias trabalhados</td><td class="num">${dimFmt(item.daysWorked, 0)}</td></tr>
              </tbody>
            </table>
          </div>
        </section>`;
      }).join('')}
    </div>

    <section class="card dim-card">
      <div class="card-head"><div><h2>Relatórios para a unidade</h2><p>Visualize na tela e imprima ou salve em PDF.</p></div>${tag('9 relatórios', 'green')}</div>
      <div class="card-body">
        <div class="dim-report-grid">
          ${DIM_REPORT_CARDS.map(card => `<button class="dim-report-card" data-dim-action="dim-open-report" data-report="${card.id}" type="button">
            <span class="dim-report-icon ${dimToneClass(card.tone)}">${icon(card.icon)}</span>
            <strong>${esc(card.title)}</strong>
            <span>${esc(card.description)}</span>
            <em>Abrir ${icon('arrow-right')}</em>
          </button>`).join('')}
        </div>
      </div>
    </section>

    <section class="card dim-card">
      <div class="card-head"><div><h2>Responsável e observações</h2><p>Aparecem no quadro impresso e na conferência anual.</p></div></div>
      <div class="card-body">
        <form class="form-grid" data-dim-form="result">
          ${dimInput('Responsável técnico', 'responsibleName', project.responsibleName)}
          ${dimInput('COREN', 'responsibleCoren', project.responsibleCoren, { placeholder: 'COREN-SP 000.000' })}
          ${dimInput('Cidade da assinatura', 'signatureCity', project.signatureCity)}
          ${dimInput('Data da assinatura', 'signatureDate', project.signatureDate, { type: 'date' })}
          ${dimTextarea('Observações', 'notes', project.notes, { span: true, rows: 4, placeholder: 'Ex.: afastamentos previstos, mudança de jornada, produção da vacina informada à parte.' })}
          <div class="span-2 dim-actions">
            <button class="btn btn-primary" type="submit">${icon('save')}Salvar responsável e observações</button>
            <button class="btn btn-secondary" data-dim-action="dim-register-review" type="button">${icon('check')}Registrar revisão no log</button>
          </div>
        </form>
      </div>
    </section>
  </div>`;
}

/* ---------- relatórios ---------- */

function dimSelectedReport() {
  return String(state.dim.report || 'resumo');
}
function dimReportDefinition(id, project, result) {
  const res = result || dimCalc(project);
  const activities = dimActivityStats(project);
  const professionalRows = dimProfessionalRows(project);
  const signature = {
    type: 'sign',
    name: project.responsibleName || 'Responsável técnico',
    coren: project.responsibleCoren || 'COREN',
    place: `${project.signatureCity || project.city || ''}${project.signatureDate ? `, ${fmtDate(project.signatureDate)}` : ''}`
  };
  const baseNote = 'Documento de apoio ao planejamento. Os resultados dependem dos dados informados e devem ser analisados pelo responsável técnico. Não é sistema oficial, prontuário ou dispositivo médico.';
  if (id === 'memoria') {
    return {
      id,
      title: 'Memória de cálculo do dimensionamento',
      subtitle: `${project.unitName || 'Unidade'} • ${project.periodLabel || ''}`,
      blocks: [
        { type: 'text', text: `Jornada: ${project.settings.weeksPerYear} semanas × ${project.settings.daysPerWeek} dias = ${dimFmt(dimNum(project.settings.weeksPerYear) * dimNum(project.settings.daysPerWeek), 0)} dias/ano; ${project.settings.hoursPerDay} h por dia.` },
        { type: 'table', columns: ['Item', 'Enfermeiros', 'Técnicos/aux.'], rows: [
          ['Dias disponíveis no ano', dimFmt(res.enf.daysAvailable, 1), dimFmt(res.tec.daysAvailable, 1)],
          ['Feriados', dimFmt(res.enf.absences.holidays, 1), dimFmt(res.tec.absences.holidays, 1)],
          ['Férias', dimFmt(res.enf.absences.vacation, 1), dimFmt(res.tec.absences.vacation, 1)],
          ['Licença de saúde', dimFmt(res.enf.absences.healthLeave, 1), dimFmt(res.tec.absences.healthLeave, 1)],
          ['Outras licenças', dimFmt(res.enf.absences.otherLeave, 1), dimFmt(res.tec.absences.otherLeave, 1)],
          ['Dias trabalhados (TTD em dias)', dimFmt(res.enf.daysWorked, 1), dimFmt(res.tec.daysWorked, 1)],
          ['TTD em horas', dimFmt(res.enf.ttdHours, 1), dimFmt(res.tec.ttdHours, 1)],
          ['Cuidado direto (h/ano)', dimFmt(res.enf.directHours, 1), dimFmt(res.tec.directHours, 1)],
          ['Cuidado direto necessário (horas ÷ TTD)', dimFmt(res.enf.directRequired, 3), dimFmt(res.tec.directRequired, 3)],
          ['Cuidados indiretos (%)', `${dimFmt(res.enf.indirectPct, 1)}%`, `${dimFmt(res.tec.indirectPct, 1)}%`],
          ['Quadro necessário', dimFmt(res.enf.required, 2), dimFmt(res.tec.required, 2)],
          ['Quadro atual', String(res.enf.current), String(res.tec.current)],
          ['Saldo', dimFmt(res.enf.balance, 2), dimFmt(res.tec.balance, 2)]
        ] },
        { type: 'note', text: 'Fórmula: cuidado direto ÷ TTD = fração de profissional necessária. Depois, divide-se por (1 − cuidados indiretos), porque o tempo indireto também consome jornada. O arredondamento para cima aparece no quadro sugerido.' },
        { type: 'note', text: baseNote }
      ]
    };
  }
  if (id === 'producao') {
    const rows = [];
    DIM_PROCEDURES.forEach(item => {
      rows.push([item.short, dimFmt(project.categories.enf.production[item.key], 0), dimFmt(project.categories.enf.directTimes[item.key], 2), dimFmt(dimNum(project.categories.enf.production[item.key]) * dimNum(project.categories.enf.directTimes[item.key]), 1), dimFmt(project.categories.tec.production[item.key], 0), dimFmt(project.categories.tec.directTimes[item.key], 2), dimFmt(dimNum(project.categories.tec.production[item.key]) * dimNum(project.categories.tec.directTimes[item.key]), 1)]);
    });
    return {
      id,
      title: 'Produção e tempos do dimensionamento',
      subtitle: `${project.unitName || 'Unidade'} • ${project.periodLabel || ''}`,
      blocks: [
        { type: 'table', columns: ['Procedimento', 'Qtd. enf.', 'h/un. enf.', 'Total enf.', 'Qtd. téc.', 'h/un. téc.', 'Total téc.'], rows },
        { type: 'table', columns: ['Total', 'Enfermeiros', 'Técnicos/aux.'], rows: [['Horas de cuidado direto', `${dimFmt(res.enf.directHours, 1)} h`, `${dimFmt(res.tec.directHours, 1)} h`]] },
        { type: 'note', text: 'Os tempos unitários são parâmetros de referência e podem ser alterados na etapa 3. A produção veio dos relatórios do SISS deste computador e deve ser conferida antes de assinar.' }
      ]
    };
  }
  if (id === 'equipe') {
    const rows = project.team.slice().sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')).map(member => [
      member.name, member.role, DIM_STATUS_LABEL[member.status] || member.status, `${dimFmt(member.weeklyHours, 0)} h`, member.note || ''
    ]);
    return {
      id,
      title: 'Equipe nominal do dimensionamento',
      subtitle: `${project.unitName || 'Unidade'} • ${project.periodLabel || ''}`,
      blocks: [
        { type: 'text', text: project.teamMode === 'count' ? `O cálculo usou quantidade informada: ${project.categories.enf.staffCount} enfermeiros e ${project.categories.tec.staffCount} técnicos/auxiliares.` : `O cálculo usou ${res.enf.current} enfermeiros e ${res.tec.current} técnicos/auxiliares ativos.` },
        { type: 'table', columns: ['Nome', 'Categoria', 'Vínculo', 'Horas/semana', 'Observação'], rows: rows.length ? rows : [['Nenhum profissional informado', '—', '—', '—', '—']] },
        { type: 'table', columns: ['Categoria', 'Ativos', 'Afastados', 'Inativos'], rows: DIM_CATEGORIES.map(key => [DIM_CAT_LABEL[key], res[key].counts.active, res[key].counts.onLeave, res[key].counts.inactive]) },
        signature
      ]
    };
  }
  if (id === 'ausencias') {
    return {
      id,
      title: 'Ausências e tempo de trabalho disponível',
      subtitle: `${project.unitName || 'Unidade'} • ${project.periodLabel || ''}`,
      blocks: [
        { type: 'table', columns: ['Ausência (dias por profissional)', 'Enfermeiros', 'Técnicos/aux.'], rows: [
          ['Feriados', dimFmt(res.enf.absences.holidays, 1), dimFmt(res.tec.absences.holidays, 1)],
          ['Férias', dimFmt(res.enf.absences.vacation, 1), dimFmt(res.tec.absences.vacation, 1)],
          ['Licença de saúde', dimFmt(res.enf.absences.healthLeave, 1), dimFmt(res.tec.absences.healthLeave, 1)],
          ['Outras licenças', dimFmt(res.enf.absences.otherLeave, 1), dimFmt(res.tec.absences.otherLeave, 1)],
          ['Dias trabalhados no ano', dimFmt(res.enf.daysWorked, 1), dimFmt(res.tec.daysWorked, 1)],
          ['TTD em horas', dimFmt(res.enf.ttdHours, 1), dimFmt(res.tec.ttdHours, 1)]
        ] },
        { type: 'note', text: 'Os feriados entram pelo total informado em Unidade e período, somando nacionais, estaduais e municipais. O Jaci não calcula feriados nem busca datas na internet; sem informação, considera zero.' }
      ]
    };
  }
  if (id === 'atividades') {
    return {
      id,
      title: 'Atividades da equipe no período',
      subtitle: `${project.unitName || 'Unidade'} • ${project.startDate ? fmtDate(project.startDate) : ''} a ${project.endDate ? fmtDate(project.endDate) : ''}`,
      blocks: [
        { type: 'tiles', items: [
          [activities.records.toLocaleString('pt-BR'), 'atendimentos', 'green'],
          [activities.consultations.toLocaleString('pt-BR'), 'consultas', 'blue'],
          [activities.procedures.toLocaleString('pt-BR'), 'procedimentos classificados', 'purple'],
          [activities.professionals.toLocaleString('pt-BR'), 'profissionais', 'amber']
        ] },
        { type: 'table', columns: ['Atividade', 'Quantidade', 'Observação'], rows: [
          ['Atendimentos registrados no SISS', activities.records.toLocaleString('pt-BR'), 'Uma pessoa por profissional e dia.'],
          ['Consultas e demanda espontânea', activities.consultations.toLocaleString('pt-BR'), 'Fonte: AT0005/AT0056 e demais atendimentos.'],
          ['Procedimentos classificados', activities.procedures.toLocaleString('pt-BR'), 'Só os que têm grupo no dimensionamento.'],
          ['Dias de visita salvos', activities.visitDays.toLocaleString('pt-BR'), 'Dias com conferência de visitas no Jaci.'],
          ['Visitas realizadas', activities.visitsDone.toLocaleString('pt-BR'), 'Marcadas como realizadas.'],
          ['Visitas não realizadas', activities.visitsMissed.toLocaleString('pt-BR'), 'Marcadas como não realizadas.'],
          ['Encontros de grupo', activities.meetings.toLocaleString('pt-BR'), `${activities.meetingPeople.toLocaleString('pt-BR')} presenças registradas.`],
          ['Guias de exames externos', activities.guides.toLocaleString('pt-BR'), 'Guias cadastradas no Acompanha Digital do Jaci.'],
          ['Pessoas na base local', activities.patients.toLocaleString('pt-BR'), 'Cadastros reais deste computador.']
        ] },
        { type: 'note', text: 'Este relatório usa os registros do Jaci no período. Ele não substitui o faturamento nem a produção oficial do SISS; serve para conversar com a equipe sobre o trabalho realizado.' }
      ]
    };
  }
  if (id === 'produtividade') {
    const rows = professionalRows.map(row => [
      row.name, row.role || 'Não classificado', row.records.toLocaleString('pt-BR'), row.consultations.toLocaleString('pt-BR'), row.procedures.toLocaleString('pt-BR'), row.last ? fmtDate(row.last) : '—'
    ]);
    return {
      id,
      title: 'Produtividade por profissional',
      subtitle: `${project.unitName || 'Unidade'} • ${project.startDate ? fmtDate(project.startDate) : ''} a ${project.endDate ? fmtDate(project.endDate) : ''}`,
      blocks: [
        { type: 'text', text: professionalRows.length ? `${professionalRows.length} profissionais aparecem nos atendimentos do período. A categoria vem do cargo na equipe ou da especialidade no SISS.` : 'Nenhum atendimento com profissional identificado foi encontrado no período.' },
        { type: 'table', columns: ['Profissional', 'Categoria', 'Atendimentos', 'Consultas', 'Procedimentos', 'Último'], rows: rows.length ? rows : [['Nenhum atendimento no período', '—', '0', '0', '0', '—']] },
        { type: 'note', text: 'A contagem é por atendimento consolidado: a mesma pessoa não entra duas vezes no mesmo dia com o mesmo profissional. Compare com cautela; profissionais com agenda parcial aparecem com menos volume.' }
      ]
    };
  }
  if (id === 'plano') {
    const rows = DIM_CATEGORIES.map(key => {
      const item = res[key];
      return [DIM_CAT_LABEL[key], item.current, item.required > 0 ? dimFmt(item.required, 1) : '—', item.required > 0 ? `${item.balance > 0 ? '+' : ''}${dimFmt(item.balance, 1)}` : '—', dimPressureLabel(item.pressure)];
    });
    const deficits = DIM_CATEGORIES.map(key => res[key]).filter(item => item.required > 0 && item.balance < 0);
    return {
      id,
      title: 'Plano de prioridades do dimensionamento',
      subtitle: `${project.unitName || 'Unidade'} • ${project.periodLabel || ''}`,
      blocks: [
        { type: 'table', columns: ['Categoria', 'Atual', 'Necessário', 'Saldo', 'Situação'], rows },
        { type: 'text', text: deficits.length ? `Prioridade: ${deficits.map(item => `${DIM_CAT_LABEL[item.key]} (${dimFmt(Math.abs(item.balance), 1)} de déficit)`).join('; ')}.` : 'Nenhuma categoria ficou abaixo do quadro calculado. Mantenha a revisão anual e acompanhe afastamentos.' },
        { type: 'text', text: 'Antes de abrir vaga: confirme a produção do período, a jornada real, os feriados locais, os afastamentos previstos e a produção da sala de vacina. O número é uma referência técnica, não uma decisão automática.' },
        { type: 'table', columns: ['Próximo passo', 'Responsável', 'Prazo'], rows: [
          ['Conferir meses faltantes nos relatórios do SISS', project.responsibleName || 'Responsável técnico', '—'],
          ['Confirmar equipe ativa e carga horária', project.responsibleName || 'Responsável técnico', '—'],
          ['Informar feriados municipais/estaduais', project.responsibleName || 'Responsável técnico', '—'],
          ['Registrar a produção da sala de vacina', project.responsibleName || 'Responsável técnico', '—'],
          ['Apresentar o quadro à equipe e à gestão', project.responsibleName || 'Responsável técnico', '—']
        ] },
        signature
      ]
    };
  }
  if (id === 'conferencia') {
    return {
      id,
      title: 'Conferência anual do dimensionamento',
      subtitle: `${project.unitName || 'Unidade'} • ${project.periodLabel || ''}`,
      blocks: [
        { type: 'text', text: 'Marque cada item conferido antes de assinar. Esta folha acompanha o quadro impresso e fica arquivada na unidade.' },
        { type: 'table', columns: ['Conferência', 'Feito'], rows: [
          ['Período e jornada conferidos', '☐'],
          ['Equipe ativa e vínculos conferidos', '☐'],
          ['Produção do SISS revisada (meses faltantes)', '☐'],
          ['Procedimentos sem grupo revisados', '☐'],
          ['Produção da sala de vacina informada à parte', '☐'],
          ['Feriados municipais e estaduais ajustados', '☐'],
          ['Férias e licenças médias conferidas', '☐'],
          ['Cuidados indiretos revisados com a equipe', '☐'],
          ['Resultado apresentado à equipe', '☐'],
          ['Quadro impresso afixado na unidade', '☐']
        ] },
        { type: 'note', text: `Revisão registrada no Jaci em ${project.reviewedAt ? fmtDate(dimStampDate(project.reviewedAt)) : '—'}.` },
        signature
      ]
    };
  }
  /* resumo */
  return {
    id: 'resumo',
    title: 'Dimensionamento de pessoal de enfermagem',
    subtitle: `${project.unitName || 'Unidade não informada'}${project.city ? ` — ${project.city}` : ''} • ${project.periodLabel || ''}`,
    blocks: [
      { type: 'text', text: `Método WISN/WPSN — Parecer Normativo COFEN nº 1/2024. Período de ${project.startDate ? fmtDate(project.startDate) : '—'} a ${project.endDate ? fmtDate(project.endDate) : '—'}.` },
      { type: 'tiles', items: [
        [String(res.totalCurrent), 'quadro atual', 'blue'],
        [res.hasProduction ? dimFmt(res.totalRequired, 1) : '—', 'necessário', 'purple'],
        [res.hasProduction ? `${res.totalBalance > 0 ? '+' : ''}${dimFmt(res.totalBalance, 1)}` : '—', 'saldo', res.totalBalance < 0 ? 'clay' : 'green'],
        [res.hasProduction && res.totalRequired > 0 ? dimPct(res.totalCurrent / res.totalRequired) : '—', 'razão WISN', 'amber']
      ] },
      { type: 'table', columns: ['Categoria', 'Atual', 'Necessário', 'Saldo', 'Razão', 'Situação'], rows: DIM_CATEGORIES.map(key => {
        const item = res[key];
        return [DIM_CAT_LABEL[key], String(item.current), item.required > 0 ? dimFmt(item.required, 1) : '—', item.required > 0 ? `${item.balance > 0 ? '+' : ''}${dimFmt(item.balance, 1)}` : '—', item.required > 0 ? dimPct(item.ratio) : '—', dimPressureLabel(item.pressure)];
      }) },
      { type: 'table', columns: ['Indicador', 'Enfermeiros', 'Técnicos/aux.'], rows: [
        ['Dias trabalhados/ano', dimFmt(res.enf.daysWorked, 1), dimFmt(res.tec.daysWorked, 1)],
        ['TTD (horas/ano)', dimFmt(res.enf.ttdHours, 1), dimFmt(res.tec.ttdHours, 1)],
        ['Cuidado direto (horas/ano)', dimFmt(res.enf.directHours, 1), dimFmt(res.tec.directHours, 1)],
        ['Cuidados indiretos', `${dimFmt(res.enf.indirectPct, 1)}%`, `${dimFmt(res.tec.indirectPct, 1)}%`]
      ] },
      { type: 'note', text: project.notes || 'Sem observações do responsável.' },
      signature,
      { type: 'note', text: baseNote }
    ]
  };
}
function dimReportBlocksHtml(blocks) {
  return blocks.map(block => {
    if (block.type === 'text') return `<p class="small muted">${esc(block.text)}</p>`;
    if (block.type === 'note') return `<div class="note">${esc(block.text)}</div>`;
    if (block.type === 'tiles') return `<div class="report-summary">${block.items.map(item => `<div class="summary-tile ${dimToneClass(item[2])}"><strong>${esc(item[0])}</strong><span>${esc(item[1])}</span></div>`).join('')}</div>`;
    if (block.type === 'sign') return `<div class="dim-sign"><div class="dim-sign-line"></div><strong>${esc(block.name)}</strong><span>${esc(block.coren)}</span><em>${esc(block.place)}</em></div>`;
    return `<div class="table-wrap"><table class="table"><thead><tr>${block.columns.map(column => `<th>${esc(column)}</th>`).join('')}</tr></thead><tbody>${block.rows.map(row => `<tr>${row.map((cell, index) => `<td class="${index === 0 ? 'strong' : ''}">${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }).join('');
}
function dimReportPrintHtml(definition) {
  const blocks = definition.blocks.map(block => {
    if (block.type === 'text') return `<p>${esc(block.text)}</p>`;
    if (block.type === 'note') return `<div class="note">${esc(block.text)}</div>`;
    if (block.type === 'tiles') return `<div class="tiles">${block.items.map(item => `<div class="tile"><strong>${esc(item[0])}</strong><span>${esc(item[1])}</span></div>`).join('')}</div>`;
    if (block.type === 'sign') return `<div class="sign"><div class="line"></div><strong>${esc(block.name)}</strong><span>${esc(block.coren)}</span><em>${esc(block.place)}</em></div>`;
    return `<table><thead><tr>${block.columns.map(column => `<th>${esc(column)}</th>`).join('')}</tr></thead><tbody>${block.rows.map(row => `<tr>${row.map(cell => `<td>${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }).join('');
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(definition.title)} — Jaci</title>
  <style>
    @page { size: A4 portrait; margin: 14mm 12mm; }
    body { font-family: "Segoe UI", Arial, sans-serif; color: #24322b; font-size: 11.5px; line-height: 1.45; }
    h1 { font-family: Georgia, "Times New Roman", serif; font-size: 24px; margin: 0 0 2px; color: #174a3a; }
    .sub { color: #5d6b62; font-size: 12px; margin-bottom: 14px; }
    .head { border-bottom: 2px solid #174a3a; padding-bottom: 10px; margin-bottom: 14px; }
    table { width: 100%; border-collapse: collapse; margin: 10px 0 16px; page-break-inside: auto; }
    th { text-align: left; font-size: 9px; text-transform: uppercase; letter-spacing: .05em; color: #5d6b62; border-bottom: 1px solid #b9b4a6; padding: 6px 7px; }
    td { padding: 6px 7px; border-bottom: 1px solid #e2ded3; vertical-align: top; }
    tr { page-break-inside: avoid; }
    .note { background: #f4efe3; border-radius: 8px; padding: 9px 11px; margin: 10px 0; color: #4d5b52; }
    .tiles { display: flex; gap: 8px; margin: 10px 0 4px; }
    .tile { flex: 1; border: 1px solid #d9d3c4; border-radius: 9px; padding: 10px; }
    .tile strong { display: block; font-size: 20px; color: #174a3a; }
    .tile span { font-size: 10px; color: #6b7a70; }
    .sign { margin-top: 34px; text-align: center; page-break-inside: avoid; }
    .sign .line { border-top: 1px solid #24322b; width: 280px; margin: 0 auto 6px; }
    .sign strong { display: block; font-size: 12px; }
    .sign span, .sign em { display: block; color: #5d6b62; font-size: 11px; font-style: normal; }
    .foot { margin-top: 18px; color: #6b7a70; font-size: 9.5px; border-top: 1px solid #d9d3c4; padding-top: 8px; }
  </style></head><body>
  <div class="head"><h1>${esc(definition.title)}</h1><div class="sub">${esc(definition.subtitle || '')}</div></div>
  ${blocks}
  <div class="foot">Gerado localmente pelo Jaci em ${fmtDate(TODAY)}. Uso restrito à equipe de saúde.</div>
  </body></html>`;
}
function dimOpenReport(id) {
  const project = dimEnsure();
  const result = dimCalc(project);
  const definition = dimReportDefinition(id, project, result);
  showModal({
    title: definition.title,
    subtitle: definition.subtitle,
    size: 'modal-lg',
    body: `<div class="dim-report-preview">${dimReportBlocksHtml(definition.blocks)}</div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>
      <span class="spacer"></span>
      <button class="btn btn-primary" data-dim-action="dim-print" data-report="${esc(id)}" type="button">${icon('printer')}Imprimir / PDF</button>`
  });
}

/* ---------- ações ---------- */

function dimDeleteProject() {
  const project = dimActive();
  if (!project) return;
  showModal({
    title: 'Excluir dimensionamento',
    subtitle: project.unitName || 'Sem nome',
    size: 'modal-sm',
    body: `<p class="small muted">O cálculo, a equipe e as observações deste dimensionamento serão apagados deste computador. A base de cadastros e os atendimentos do SISS não são afetados.</p>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-danger" data-dim-action="dim-delete-confirm" type="button">${icon('trash')}Excluir</button>`
  });
}
function dimDeleteConfirm() {
  const project = dimActive();
  if (!project) { closeModal(); return; }
  state.dim.projects = dimProjects().filter(item => item.id !== project.id);
  state.dim.activeId = state.dim.projects.length ? state.dim.projects[0].id : '';
  state.dim.step = 0;
  dimSave();
  closeModal();
  render(true);
  toast('Dimensionamento excluído.');
}
function dimPreset(kind) {
  const project = dimEnsure();
  const now = new Date();
  const year = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  if (kind === 'civil') {
    project.startDate = `${year}-01-01`;
    project.endDate = `${year}-12-31`;
  } else {
    project.startDate = `${year}-08-01`;
    project.endDate = `${year + 1}-07-31`;
  }
  project.periodLabel = dimPeriodLabel(project.startDate, project.endDate);
  dimTouch();
  render(true);
  toast(`Período ${project.periodLabel} aplicado.`);
}
function dimUseProfileUnit() {
  const project = dimEnsure();
  const unit = dimProfileUnit();
  if (!unit) { toast('O Perfil ainda não tem unidade definida.', 'error'); return; }
  project.unitName = unit;
  project.city = dimCityFromUnit(unit) || project.city;
  project.signatureCity = project.city;
  dimTouch();
  render(true);
  toast('Unidade do Perfil aplicada.');
}
function dimClearProduction() {
  showModal({
    title: 'Limpar quantidades',
    subtitle: 'Manter os tempos unitários',
    size: 'modal-sm',
    body: `<p class="small muted">As quantidades dos dez procedimentos voltam a zero nas duas categorias. Os tempos médios, as ausências e a equipe não mudam.</p>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-danger" data-dim-action="dim-clear-production-confirm" type="button">Limpar</button>`
  });
}
function dimClearProductionConfirm() {
  const project = dimEnsure();
  DIM_CATEGORIES.forEach(key => DIM_PROCEDURES.forEach(item => { project.categories[key].production[item.key] = 0; }));
  project.source = Object.assign({}, project.source, { autoAt: '', autoRecords: 0, autoProfessionals: 0, unmapped: [] });
  dimTouch();
  closeModal();
  render(true);
  toast('Quantidades limpas.');
}
function dimCopyAbsences() {
  const project = dimEnsure();
  const source = project.categories.enf.absences;
  project.categories.tec.absences = Object.assign({}, source);
  dimTouch();
  render(true);
  toast('Ausências dos enfermeiros copiadas para técnicos e auxiliares.');
}
function dimRegisterReview() {
  const project = dimEnsure();
  project.reviewedAt = new Date().toISOString();
  dimTouch();
  if (typeof addLog === 'function') {
    const me = typeof currentProfessional === 'function' ? currentProfessional() : null;
    addLog(me ? me.name : 'Profissional local', 'Revisou o dimensionamento de enfermagem da unidade', 'Gestão');
  }
  render(true);
  toast('Revisão registrada no log da equipe.');
}
function dimPrint(id) {
  const project = dimEnsure();
  const definition = dimReportDefinition(id || 'resumo', project, dimCalc(project));
  printHtmlDocument(definition.title, dimReportPrintHtml(definition));
}
function dimUpdateTotals() {
  const project = dimActive();
  if (!project) return;
  DIM_CATEGORIES.forEach(key => {
    let total = 0;
    DIM_PROCEDURES.forEach(item => {
      const quantityInput = document.querySelector(`[name="prod.${key}.${item.key}"]`);
      const timeInput = document.querySelector(`[name="time.${key}.${item.key}"]`);
      const quantity = dimNum(quantityInput ? quantityInput.value : project.categories[key].production[item.key]);
      const time = dimNum(timeInput ? timeInput.value : project.categories[key].directTimes[item.key]);
      const cell = document.querySelector(`[data-dim-total="${key}.${item.key}"]`);
      if (cell) cell.textContent = dimFmt(quantity * time, 1);
      total += quantity * time;
    });
    const direct = document.getElementById(`dim-direct-${key}`);
    if (direct) direct.textContent = `${dimFmt(total, 1)} h`;
  });
}
function dimFormSubmit(form, kind, values) {
  const project = dimEnsure();
  if (kind === 'unit') {
    const start = String(values.startDate || '').trim();
    const end = String(values.endDate || '').trim();
    if (!dimParseIso(start) || !dimParseIso(end) || end <= start) {
      toast('Confira as datas: o fim precisa ser depois do início.', 'error');
      return;
    }
    project.unitName = String(values.unitName || '').trim();
    project.city = String(values.city || '').trim();
    project.startDate = start;
    project.endDate = end;
    project.periodLabel = String(values.periodLabel || '').trim() || dimPeriodLabel(start, end);
    /* Feriados: só o número informado vale. Em branco é zero, porque o Jaci
       não consulta calendário nem internet para descobrir feriados. */
    const holidayTexto = String(values.holidayPreview === undefined ? '' : values.holidayPreview).trim();
    project.holidayManual = holidayTexto === '' ? 0 : Math.max(0, Math.round(dimNum(holidayTexto)));
    project.settings.weeksPerYear = Math.max(1, Math.min(53, dimNum(values.weeksPerYear)));
    project.settings.daysPerWeek = Math.max(1, Math.min(7, dimNum(values.daysPerWeek)));
    project.settings.hoursPerDay = Math.max(1, Math.min(24, dimNum(values.hoursPerDay)));
    project.signatureCity = project.city || project.signatureCity;
    dimTouch();
    closeModal();
    render(true);
    toast('Unidade e período salvos.');
    return;
  }
  if (kind === 'team-count') {
    project.categories.enf.staffCount = Math.max(0, dimNum(values['count.enf']));
    project.categories.tec.staffCount = Math.max(0, dimNum(values['count.tec']));
    dimTouch();
    render(true);
    toast('Quantidade do quadro salva.');
    return;
  }
  if (kind === 'production') {
    DIM_CATEGORIES.forEach(key => {
      DIM_PROCEDURES.forEach(item => {
        project.categories[key].production[item.key] = Math.max(0, dimNum(values[`prod.${key}.${item.key}`]));
        project.categories[key].directTimes[item.key] = Math.max(0, dimNum(values[`time.${key}.${item.key}`]));
      });
    });
    project.reviewedAt = '';
    dimTouch();
    closeModal();
    render(true);
    toast('Produção e tempos salvos.');
    return;
  }
  if (kind === 'absences') {
    DIM_CATEGORIES.forEach(key => {
      const category = project.categories[key];
      const auto = Boolean(form.querySelector(`[name="abs.${key}.auto"]`)?.checked);
      category.absences.useHolidayCalendar = auto;
      category.absences.holidays = Math.max(0, dimNum(values[`abs.${key}.holidays`]));
      category.absences.vacation = Math.max(0, dimNum(values[`abs.${key}.vacation`]));
      category.absences.healthLeave = Math.max(0, dimNum(values[`abs.${key}.healthLeave`]));
      category.absences.otherLeave = Math.max(0, dimNum(values[`abs.${key}.otherLeave`]));
    });
    dimTouch();
    closeModal();
    render(true);
    toast('Ausências salvas.');
    return;
  }
  if (kind === 'indirect') {
    DIM_CATEGORIES.forEach(key => {
      DIM_INDIRECT_ITEMS.forEach(item => {
        project.categories[key].indirect[item.key] = Math.max(0, Math.min(100, dimNum(values[`ind.${key}.${item.key}`])));
      });
    });
    dimTouch();
    closeModal();
    render(true);
    toast('Cuidados indiretos salvos.');
    return;
  }
  if (kind === 'result') {
    project.responsibleName = String(values.responsibleName || '').trim();
    project.responsibleCoren = String(values.responsibleCoren || '').trim();
    project.signatureCity = String(values.signatureCity || '').trim();
    project.signatureDate = String(values.signatureDate || '').trim();
    project.notes = String(values.notes || '').trim();
    dimTouch();
    closeModal();
    render(true);
    toast('Responsável e observações salvos.');
    return;
  }
  if (kind === 'member') {
    const id = form.dataset.member || '';
    const name = String(values.name || '').trim();
    if (!name) {
      toast('Informe o nome do profissional.', 'error');
      return;
    }
    const data = {
      name,
      role: DIM_ROLES.includes(values.role) ? values.role : 'Enfermeiro',
      status: ['active', 'leave', 'inactive'].includes(values.status) ? values.status : 'active',
      weeklyHours: Math.max(1, dimNum(values.weeklyHours)),
      note: String(values.note || '').trim()
    };
    if (id) {
      const member = project.team.find(item => item.id === id);
      if (!member) { closeModal(); return; }
      Object.assign(member, data);
      toast('Profissional atualizado.');
    } else {
      project.team.push(Object.assign({ id: dimUid('dimt'), origin: 'manual' }, data));
      toast('Profissional adicionado.');
    }
    dimTouch();
    closeModal();
    render(true);
    return;
  }
}

/* ---------- eventos ---------- */

document.addEventListener('submit', event => {
  const form = event.target.closest('form[data-dim-form]');
  if (!form) return;
  event.preventDefault();
  const values = typeof formValues === 'function' ? formValues(form) : {};
  dimFormSubmit(form, form.dataset.dimForm, values);
});

document.addEventListener('input', event => {
  if (event.target.matches('[data-dim-calc]')) {
    dimUpdateTotals();
    /* O aviso de imunizações some assim que uma das duas quantidades é
       preenchida, sem esperar o botão Salvar. */
    const aviso = document.getElementById('dim-immunity-warn');
    if (aviso) {
      const valor = name => Number((document.querySelector(`[name="${name}"]`) || {}).value || 0);
      aviso.style.display = (valor('prod.enf.imunizacoes') > 0 || valor('prod.tec.imunizacoes') > 0) ? 'none' : '';
    }
  }
});

document.addEventListener('change', event => {
  if (event.target.matches('[data-dim-project]')) {
    state.dim.activeId = event.target.value;
    state.dim.step = 0;
    dimSave();
    render();
    return;
  }
  if (event.target.matches('[data-dim-absence-auto]')) {
    const key = event.target.dataset.dimAbsenceAuto;
    const input = document.querySelector(`[name="abs.${key}.holidays"]`);
    if (input) input.disabled = event.target.checked;
  }
});

document.addEventListener('click', event => {
  const button = event.target.closest('[data-dim-action]');
  if (!button) return;
  const action = button.dataset.dimAction;
  if (!action) return;
  event.preventDefault();
  const project = dimEnsure();
  if (action === 'dim-new') {
    const next = dimNewProject();
    dimProjects().unshift(next);
    state.dim.activeId = next.id;
    state.dim.step = 0;
    dimSave();
    render();
    toast('Novo dimensionamento criado. Confira unidade e período.');
    return;
  }
  if (action === 'dim-delete') { dimDeleteProject(); return; }
  if (action === 'dim-delete-confirm') { dimDeleteConfirm(); return; }
  if (action === 'dim-step') {
    state.dim.step = Math.max(0, Math.min(5, Number(button.dataset.step) || 0));
    dimSave();
    render();
    return;
  }
  if (action === 'dim-next') {
    state.dim.step = Math.min(5, (Number(state.dim.step) || 0) + 1);
    dimSave();
    render();
    return;
  }
  if (action === 'dim-back') {
    state.dim.step = Math.max(0, (Number(state.dim.step) || 0) - 1);
    dimSave();
    render();
    return;
  }
  if (action === 'dim-save') {
    dimSave();
    toast('Dimensionamento salvo neste computador.');
    return;
  }
  if (action === 'dim-preset') { dimPreset(button.dataset.preset); return; }
  if (action === 'dim-use-profile') { dimUseProfileUnit(); return; }
  if (action === 'dim-team-mode') {
    project.teamMode = button.dataset.mode === 'count' ? 'count' : 'list';
    dimTouch();
    render();
    return;
  }
  if (action === 'dim-auto-team') {
    dimAutoTeam();
    return;
  }
  if (action === 'dim-member-add') { openDimMember(''); return; }
  if (action === 'dim-member-edit') { openDimMember(button.dataset.member); return; }
  if (action === 'dim-member-remove') {
    const member = project.team.find(item => item.id === button.dataset.member);
    if (!member) return;
    showModal({
      title: 'Remover profissional',
      subtitle: member.name,
      size: 'modal-sm',
      body: `<p class="small muted">O profissional sai apenas desta lista de dimensionamento. A equipe do Jaci, a agenda e os cadastros não mudam.</p>`,
      foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
        <button class="btn btn-danger" data-dim-action="dim-member-remove-confirm" data-member="${esc(member.id)}" type="button">${icon('trash')}Remover</button>`
    });
    return;
  }
  if (action === 'dim-member-remove-confirm') {
    project.team = project.team.filter(item => item.id !== button.dataset.member);
    dimTouch();
    closeModal();
    render();
    toast('Profissional removido da lista.');
    return;
  }
  if (action === 'dim-auto-production') {
    dimAutoProduction();
    return;
  }
  if (action === 'dim-clear-production') { dimClearProduction(); return; }
  if (action === 'dim-clear-production-confirm') { dimClearProductionConfirm(); return; }
  if (action === 'dim-copy-absences') { dimCopyAbsences(); return; }
  if (action === 'dim-restore-indirect') {
    DIM_CATEGORIES.forEach(key => {
      project.categories[key].indirect = Object.assign({}, DIM_DEFAULT_INDIRECT[key]);
    });
    dimTouch();
    render();
    toast('Percentuais de referência restaurados.');
    return;
  }
  if (action === 'dim-open-report') { dimOpenReport(button.dataset.report); return; }
  if (action === 'dim-print') { dimPrint(button.dataset.report); return; }
  if (action === 'dim-register-review') { dimRegisterReview(); return; }
});
