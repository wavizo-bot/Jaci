'use strict';

/* ============================================================
   Grupos, campanhas, modelos, regras e conversas
   ============================================================ */

GROUPS.push(
  {
    id: 'g1', name: 'Gestantes', type: 'Lista de acompanhamento individual', icon: 'heart-pulse', tone: 'clay', careMode: 'lista',
    description: 'Gestantes em pré-natal acompanhadas individualmente. A lista reúne quem está em acompanhamento para mensagens, busca ativa e registro; as consultas seguem o Caderno de Cuidado da Gestante.',
    participants: 12, capacity: 16, frequency: 'Acompanhamento individual • sem encontro coletivo',
    nextDate: null, nextTime: null, place: 'Atendimento individual',
    memberIds: ['p3', 'p9'],
    memberNames: ['Ana Beatriz Oliveira', 'Fernanda Souza', 'Camila Ribeiro', 'Larissa Gomes', 'Bianca Teixeira', 'Rafaela Nunes'],
    messages: [
      { author: 'Paula Nogueira', text: 'O encontro de amanhã é sobre amamentação. Quem puder, traga uma dúvida para conversarmos.', time: 'ontem, 16h20' },
      { author: 'Camila Ribeiro', text: 'Vou levar meu bebê!', time: 'ontem, 17h02' },
      { author: 'Larissa Gomes', text: 'Posso levar minha mãe?', time: 'hoje, 08h14' }
    ]
  },
  {
    id: 'g2', name: 'Bebês', type: 'Lista de acompanhamento individual', icon: 'baby', tone: 'amber', careMode: 'lista',
    description: 'Bebês menores de 2 anos acompanhados individualmente em puericultura e vacinação. A lista organiza mensagens, busca ativa e registro; as consultas seguem o Caderno de Cuidado do Bebê.',
    participants: 18, capacity: 24, frequency: 'Acompanhamento individual • sem encontro coletivo',
    nextDate: null, nextTime: null, place: 'Atendimento individual',
    memberIds: ['p4', 'p12'],
    memberNames: ['Miguel Oliveira', 'Vitor Hugo Nunes', 'Helena Castro', 'Davi Almeida', 'Sofia Martins', 'Théo Ribeiro'],
    messages: [
      { author: 'Paula Nogueira', text: 'Neste sábado vamos falar sobre introdução alimentar e sono seguro.', time: 'seg, 10h10' }
    ]
  },
  {
    id: 'g3', name: 'Domiciliados', type: 'Lista de acompanhamento individual', icon: 'home', tone: 'blue', careMode: 'lista',
    description: 'Pessoas acamadas e com mobilidade reduzida, acompanhadas em visita domiciliar com critérios próprios do Visita em Dia. A lista reúne o território para mensagens, busca ativa e registro.',
    participants: 9, capacity: 12, frequency: 'Visita domiciliar • sem encontro coletivo',
    nextDate: null, nextTime: null, place: 'Domicílio',
    memberIds: ['p5', 'p10', 'p2'],
    memberNames: ['Maria de Lurdes Martins', 'Antônio Pereira', 'José Carlos Ferreira', 'Iracema da Silva', 'Conceição Ferreira'],
    messages: [
      { author: 'Paula Nogueira', text: 'O encontro de novembro vai tratar de prevenção de quedas e cuidados com a pele.', time: '21/11, 09h30' }
    ]
  },
  {
    id: 'g4', name: 'Saúde mental', type: 'Encontros coletivos', icon: 'brain', tone: 'purple', careMode: 'coletivo',
    description: 'Encontros semanais de escuta, convivência e apoio mútuo, em parceria com o NASF.',
    participants: 15, capacity: 18, frequency: 'Semanal • terças, 15h30',
    nextDate: '2026-11-24', nextTime: '15:30', place: 'Sala de grupo 1',
    memberIds: ['p6', 'p11'],
    memberNames: ['Pedro Henrique Lima', 'Juliana Alves', 'Rita de Cássia', 'Marcos Vinícius', 'Lúcia Ferreira', 'André Souza'],
    messages: [
      { author: 'Helena Prado', text: 'Hoje vamos retomar o tema da rotina e do sono. Até às 15h30!', time: 'hoje, 09h05' },
      { author: 'Juliana Alves', text: 'Vou chegar um pouco depois, mas vou!', time: 'hoje, 09h42' }
    ]
  },
  {
    id: 'g5', name: 'Hipertensão e diabetes', type: 'Encontros coletivos', icon: 'heart', tone: 'green', careMode: 'coletivo',
    description: 'Acompanhamento coletivo de condições crônicas, alimentação, atividade física e uso correto de medicações.',
    participants: 24, capacity: 30, frequency: 'Mensal • primeiras quartas, 14h00',
    nextDate: '2026-12-02', nextTime: '14:00', place: 'Sala de grupo 1',
    memberIds: ['p1', 'p7', 'p8'],
    memberNames: ['Maria Aparecida dos Santos', 'Cleide Rocha', 'Raimundo Nonato da Silva', 'Sônia Maria', 'Joana Prado', 'Carlos Eduardo'],
    messages: [
      { author: 'Paula Nogueira', text: 'Em dezembro vamos fazer a oficina de rotulagem de alimentos. Tragam embalagens de casa!', time: '20/11, 15h10' }
    ]
  },
  {
    id: 'g6', name: 'Caminhada no território', type: 'Encontro aberto', icon: 'leaf', tone: 'clay', careMode: 'coletivo',
    description: 'Atividade física orientada e convivência comunitária pelas ruas do bairro, aberta a toda a comunidade.',
    participants: 20, capacity: 40, frequency: 'Semanal • quintas, 07h00',
    nextDate: '2026-11-26', nextTime: '07:00', place: 'Praça do Jardim Tarumã',
    memberIds: ['p1', 'p5', 'p11'],
    memberNames: ['Maria Aparecida dos Santos', 'Maria de Lurdes Martins', 'Juliana Alves', 'Rosa Almeida', 'Sebastião Lima'],
    messages: [
      { author: 'Maycon Marques dos Reis Mello', text: 'A caminhada de quinta está confirmada. Vamos sair da praça às 7h em ponto.', time: 'seg, 18h30' }
    ]
  }
);

const GROUP_SCHEDULE_SEED = {
  g1: { weekdays: [3], lastMeetingDate: '2026-11-11', attendance: { 'Ana Beatriz Oliveira': 'presente', 'Camila Ribeiro': 'presente', 'Fernanda Souza': 'falta', 'Larissa Gomes': 'presente', 'Bianca Teixeira': 'presente', 'Rafaela Nunes': 'falta' } },
  g2: { weekdays: [6], lastMeetingDate: '2026-10-31', attendance: { 'Miguel Oliveira': 'presente', 'Vitor Hugo Nunes': 'presente', 'Helena Castro': 'falta', 'Davi Almeida': 'presente', 'Sofia Martins': 'presente', 'Théo Ribeiro': 'falta' } },
  g3: { weekdays: [1], lastMeetingDate: '2026-10-26', attendance: { 'Maria de Lurdes Martins': 'presente', 'Antônio Pereira': 'presente', 'José Carlos Ferreira': 'falta', 'Iracema da Silva': 'presente', 'Conceição Ferreira': 'presente' } },
  g4: { weekdays: [2], lastMeetingDate: '2026-11-17', attendance: { 'Pedro Henrique Lima': 'presente', 'Juliana Alves': 'presente', 'Rita de Cássia': 'presente', 'Marcos Vinícius': 'falta', 'Lúcia Ferreira': 'presente', 'André Souza': 'falta' } },
  g5: { weekdays: [3], lastMeetingDate: '2026-11-04', attendance: { 'Maria Aparecida dos Santos': 'presente', 'Cleide Rocha': 'presente', 'Raimundo Nonato da Silva': 'falta', 'Sônia Maria': 'presente', 'Joana Prado': 'presente', 'Carlos Eduardo': 'presente' } },
  g6: { weekdays: [4], lastMeetingDate: '2026-11-19', attendance: { 'Maria Aparecida dos Santos': 'presente', 'Maria de Lurdes Martins': 'falta', 'Juliana Alves': 'presente', 'Rosa Almeida': 'presente', 'Sebastião Lima': 'presente' } }
};
GROUPS.forEach(group => {
  const seed = GROUP_SCHEDULE_SEED[group.id] || { weekdays: [3], lastMeetingDate: '', attendance: {} };
  const frequencyKey = /quinzen/i.test(group.frequency) ? 'quinzenal'
    : /mensal/i.test(group.frequency) ? 'mensal'
      : /semanal/i.test(group.frequency) ? 'semanal' : 'mensal';
  Object.assign(group, {
    careMode: group.careMode || 'coletivo',
    scheduleMode: group.careMode === 'lista' ? 'lista' : 'fixa',
    frequencyKey: group.careMode === 'lista' ? '' : frequencyKey,
    weekdays: group.careMode === 'lista' ? [] : seed.weekdays,
    dates: [],
    monthMode: frequencyKey === 'mensal' ? 'nth' : 'dia',
    monthDay: 1,
    monthNth: 0,
    monthWeekday: (seed.weekdays && seed.weekdays[0]) || 3,
    anchorDate: '',
    lastMeetingDate: seed.lastMeetingDate,
    attendance: Object.assign({}, seed.attendance)
  });
});

const GROUP_NTH = ['primeira', 'segunda', 'terceira', 'quarta', 'última'];

/* ---------- Grupos especiais e grupos criados pela equipe ---------- */

/* Gestantes, Bebês e Domiciliados são sementes fixas: mesmo excluídos, a
   definição e as regras próprias ficam guardadas para poderem voltar. */
const SPECIAL_GROUP_IDS = ['g1', 'g2', 'g3'];

function isSpecialGroupId(id) {
  return SPECIAL_GROUP_IDS.includes(String(id || ''));
}

function groupSeedById(id) {
  if (typeof GROUPS_DEMO_SNAPSHOT === 'undefined') return null;
  return GROUPS_DEMO_SNAPSHOT.find(group => group.id === id) || null;
}

function nextGroupId() {
  const used = new Set(GROUPS.map(group => group.id));
  (state.deletedGroups || []).forEach(id => used.add(id));
  let number = 1;
  while (used.has(`g${number}`)) number += 1;
  return `g${number}`;
}

function rememberCustomGroup(group) {
  if (!group || !group.id || isSpecialGroupId(group.id)) return;
  if (!Array.isArray(state.customGroups)) state.customGroups = [];
  const copy = JSON.parse(JSON.stringify(group));
  const index = state.customGroups.findIndex(item => item.id === group.id);
  if (index >= 0) state.customGroups[index] = copy;
  else state.customGroups.push(copy);
}

function forgetCustomGroup(id) {
  if (!Array.isArray(state.customGroups)) return;
  state.customGroups = state.customGroups.filter(item => item.id !== id);
}

/* Reaplica, depois que as sementes e a base real carregaram, os grupos que a
   equipe criou e as exclusões que ela pediu. */
function applyGroupPrefs() {
  const deleted = new Set(Array.isArray(state.deletedGroups) ? state.deletedGroups : []);
  for (let index = GROUPS.length - 1; index >= 0; index -= 1) {
    if (deleted.has(GROUPS[index].id)) GROUPS.splice(index, 1);
  }
  if (!Array.isArray(state.customGroups)) return;
  state.customGroups.forEach(saved => {
    if (!saved || !saved.id) return;
    if (deleted.has(saved.id) || isSpecialGroupId(saved.id)) return;
    const existing = GROUPS.find(group => group.id === saved.id);
    if (existing) {
      /* Grupo-semente editado pela equipe: aplica só o que é editável, sem
         tocar nas pessoas e nos encontros que vêm da base real. */
      ['name', 'type', 'careMode', 'icon', 'tone', 'description', 'capacity',
       'scheduleMode', 'frequencyKey', 'weekdays', 'dates', 'place', 'rules', 'careKind'
      ].forEach(key => {
        if (key in saved) existing[key] = JSON.parse(JSON.stringify(saved[key]));
      });
      return;
    }
    GROUPS.push(JSON.parse(JSON.stringify(saved)));
  });
}

/* Devolve um grupo especial com a mesma cara e as regras que estavam salvas
   em state.careGroups. A base real é reaplicada para os participantes. */
function restoreSpecialGroup(id) {
  if (!isSpecialGroupId(id)) return false;
  state.deletedGroups = (state.deletedGroups || []).filter(item => item !== id);
  if (GROUPS.some(group => group.id === id)) {
    if (typeof savePrefs === 'function') savePrefs();
    return true;
  }
  const seed = groupSeedById(id);
  if (!seed) return false;
  const copy = JSON.parse(JSON.stringify(seed));
  copy.memberIds = [];
  copy.memberNames = [];
  copy.participants = 0;
  copy.carePeople = [];
  copy.messages = [];
  GROUPS.push(copy);
  if (state.largeBase && typeof syncGroupsToRealBase === 'function') syncGroupsToRealBase();
  if (typeof applyCarePrefs === 'function') applyCarePrefs();
  ensureGroupRules(copy);
  if (typeof careGroupsRemember === 'function') careGroupsRemember();
  if (typeof savePrefs === 'function') savePrefs();
  return true;
}

/* ---------- Profissionais da equipe/área de quem está usando ----------
   As regras de cuidado não guardam nomes fixos de outra equipe: enfermeira
   e médica saem da planilha do território da área atual. As chaves de
   demonstração abaixo só viram nome depois de resolver a área. */
function careCurrentAreaName() {
  if (typeof currentTerritoryArea === 'function') {
    const area = currentTerritoryArea();
    if (area) return String(area).trim();
  }
  const me = typeof currentProfessional === 'function' ? currentProfessional() : null;
  return String(me && me.team || '').trim();
}
function careAreaProfessionals(area) {
  const scope = String(area || careCurrentAreaName() || '').trim();
  const out = { nurse: null, doctor: null };
  if (scope && typeof territoryAreaProfessionals === 'function') {
    territoryAreaProfessionals(scope).forEach(item => {
      if (item.kind === 'nurse' && !out.nurse) out.nurse = { name: item.name, role: 'Enfermeira' };
      if (item.kind === 'doctor' && !out.doctor) out.doctor = { name: item.name, role: 'Médica' };
    });
  }
  if ((!out.nurse || !out.doctor) && typeof TEAM !== 'undefined' && Array.isArray(TEAM)) {
    TEAM.forEach(member => {
      if (!member || !member.name) return;
      const memberTeam = String(member.team || '').trim();
      if (scope) {
        if (memberTeam && normalize(memberTeam) !== normalize(scope)) return;
      } else if (memberTeam && normalize(memberTeam) !== 'unidade inteira') {
        return;
      }
      const roleText = normalize(`${member.role || ''} ${member.short || ''}`);
      if (!out.nurse && /enfermeir/.test(roleText) && !/tecnic|auxiliar/.test(roleText)) out.nurse = { name: member.name, role: 'Enfermeira' };
      if (!out.doctor && /m[eé]dic|doutor/.test(roleText)) out.doctor = { name: member.name, role: 'Médica' };
    });
  }
  return [out.nurse, out.doctor].filter(Boolean);
}
function careProfessionalAreaName(name) {
  if (typeof professionalArea !== 'function') return '';
  return String(professionalArea(name) || '').trim();
}
function careRoleFromTeamOrCatalog(name) {
  const key = normalize(name);
  if (!key) return '';
  const first = key.split(/\s+/)[0];
  if (typeof TERRITORY !== 'undefined' && Array.isArray(TERRITORY)) {
    for (const row of TERRITORY) {
      const nurse = normalize(row.nurse);
      const doctor = normalize(row.doctor);
      if (nurse && (nurse === key || (first && nurse.split(/\s+/)[0] === first))) return 'E';
      if (doctor && (doctor === key || (first && doctor.split(/\s+/)[0] === first))) return 'M';
    }
  }
  if (typeof TEAM !== 'undefined' && Array.isArray(TEAM)) {
    const list = TEAM.filter(member => member && member.name);
    const member = list.find(item => normalize(item.name) === key)
      || (first ? list.find(item => normalize(item.name).split(/\s+/)[0] === first) : null);
    if (member) {
      const roleText = normalize(`${member.role || ''} ${member.short || ''}`);
      if (/enfermeir/.test(roleText) && !/tecnic|auxiliar/.test(roleText)) return 'E';
      if (/m[eé]dic|doutor/.test(roleText)) return 'M';
    }
  }
  if (typeof SISS_AGENDA_PROFESSIONALS !== 'undefined' && Array.isArray(SISS_AGENDA_PROFESSIONALS)) {
    const catalog = SISS_AGENDA_PROFESSIONALS.find(item => normalize(item.name) === key)
      || (first ? SISS_AGENDA_PROFESSIONALS.find(item => normalize(item.name).split(/\s+/)[0] === first) : null);
    if (catalog) {
      const specialty = normalize(`${catalog.specialty || ''} ${catalog.sissSpecialty || ''}`);
      if (/enfermeir[oa]/.test(specialty) && !/auxiliar|tecnic/.test(specialty)) return 'E';
      if (/medic/.test(specialty)) return 'M';
    }
  }
  return '';
}
function careRoleText(text) {
  const value = normalize(text || '');
  if (/enferm/.test(value)) return 'E';
  if (/m[eé]dic|doutor/.test(value)) return 'M';
  return '';
}
/* Um nome de profissional serve à área atual quando a planilha/equipe
   confirma que ele é da mesma área (ou quando ainda não há área conhecida). */
function careRuleProfessionalValid(name) {
  const clean = String(name || '').trim();
  if (!clean || clean === '—' || clean === '-') return true;
  const area = careCurrentAreaName();
  if (!area) return true;
  const proArea = careProfessionalAreaName(clean);
  if (proArea) return normalize(proArea) === normalize(area);
  const first = normalize(clean).split(/\s+/)[0];
  return careAreaProfessionals(area).some(pro =>
    normalize(pro.name) === normalize(clean) || (first && normalize(pro.name).split(/\s+/)[0] === first));
}
function careGroupRulesSeed(groupId) {
  const id = GROUP_RULE_SEED[groupId] ? groupId : 'g1';
  const base = JSON.parse(JSON.stringify(GROUP_RULE_SEED[id]));
  const pros = careAreaProfessionals();
  const nurse = pros.find(item => /enferm/i.test(item.role));
  const doctor = pros.find(item => /m[eé]dic/i.test(item.role));
  if (id === 'g1' || id === 'g2') {
    const ordered = id === 'g1' ? [doctor, nurse] : [nurse, doctor];
    base.professionals = ordered.filter(Boolean).map(pro => ({
      name: pro.name, role: pro.role, weekdays: [1, 2, 3, 4, 5], slotsPerDay: 0
    }));
  } else if (id === 'g3') {
    base.professionals = [];
    base.slots = [];
    if (nurse) {
      base.professionals.push({ name: nurse.name, role: nurse.role, weekdays: [1], slotsPerDay: 2 });
      base.slots.push({ weekday: 1, time: '08:00', professional: nurse.name });
    }
    if (doctor) {
      base.professionals.push({ name: doctor.name, role: doctor.role, weekdays: [3], slotsPerDay: 2 });
      base.slots.push({ weekday: 3, time: '14:00', professional: doctor.name });
    }
  }
  return base;
}
const GROUP_RULE_SEED = {
  g1: {
    kind: 'gestante',
    rotation: true,
    /* Caderno de Cuidado: a primeira consulta é médica; depois alterna
       médica/enfermeira até 32 semanas. De 32 a 35 semanas volta a ser
       médica, de 15 em 15 dias; de 36 semanas ao parto, médica semanal. */
    plan: {
      kind: 'gestante',
      phases: [
        { id: 'primeira', label: '1ª consulta', hint: 'Até 12 semanas', value: 'M', options: ['M', 'ME', 'E'] },
        { id: 'mensal', label: 'Mensal até 32 semanas', hint: 'Alterna médica e enfermeira', value: 'ME', options: ['M', 'ME', 'E'] },
        { id: 'quinzenal', label: '32 a 35 semanas', hint: 'Médica a cada 15 dias', value: 'M', options: ['M', 'ME', 'E'] },
        { id: 'semanal', label: '36 semanas ao parto', hint: 'Médica toda semana', value: 'M', options: ['M', 'ME', 'E'] }
      ]
    },
    intervals: [
      { untilWeeks: 32, days: 28, label: 'até 32 semanas' },
      { untilWeeks: 36, days: 14, label: '32 a 35 semanas' },
      { untilWeeks: 42, days: 7, label: '36 semanas ao parto' }
    ],
    alertDays: 7
  },
  g2: {
    kind: 'crianca',
    rotation: true,
    /* Caderno de Cuidado: o 5º e o 6º mês são médicos por causa da
       introdução alimentar. Nos demais meses a alternância continua. */
    plan: {
      kind: 'crianca',
      months: [
        { month: 1, value: 'M' }, { month: 2, value: 'E' }, { month: 3, value: 'M' },
        { month: 4, value: 'E' }, { month: 5, value: 'M' }, { month: 6, value: 'M' },
        { month: 7, value: 'E' }, { month: 8, value: 'M' }, { month: 9, value: 'E' },
        { month: 12, value: 'M' }, { month: 15, value: 'E' }, { month: 18, value: 'M' },
        { month: 21, value: 'E' }, { month: 24, value: 'M' }
      ]
    },
    intervals: [
      { untilMonths: 9, days: 30, label: '1º ao 9º mês' },
      { untilMonths: 24, days: 90, label: '12º, 15º, 18º, 21º e 24º mês' }
    ],
    alertDays: 10
  },
  g3: {
    kind: 'domicilio',
    slotsPerWeek: 2,
    complexity: [
      { code: 'AD1', label: 'Atenção domiciliar 1', visitsPerWeek: 1, detail: 'Pessoa com mobilidade reduzida que demanda visita periódica.' },
      { code: 'AD2', label: 'Atenção domiciliar 2', visitsPerWeek: 2, detail: 'Demanda cuidado frequente, curativos ou acompanhamento clínico.' },
      { code: 'AD3', label: 'Atenção domiciliar 3', visitsPerWeek: 3, detail: 'Acamado com cuidado contínuo e risco de internação.' }
    ],
    alertDays: 2
  }
};

/* Retrato de demonstração: @MEDICA@ e @ENFERMEIRA@ viram os profissionais
   da área atual na hora de montar a lista. */
const GROUP_CARE_PEOPLE = {
  g1: [
    { name: 'Ana Beatriz Oliveira', patientId: 'p3', lastDate: '2026-11-12', lastStatus: 'realizada', lastProfessional: '@MEDICA@', nextDate: '2026-11-26', nextProfessional: '@MEDICA@', intervalDays: 14, detail: '28 semanas • pré-natal de baixo risco' },
    { name: 'Fernanda Souza', patientId: 'p9', lastDate: '', lastStatus: 'sem consulta', lastProfessional: '—', nextDate: '', nextProfessional: '—', intervalDays: 28, detail: '12 semanas • telefone ausente • busca ativa' },
    { name: 'Camila Ribeiro', lastDate: '2026-11-06', lastStatus: 'realizada', lastProfessional: '@ENFERMEIRA@', nextDate: '2026-12-04', nextProfessional: '@ENFERMEIRA@', intervalDays: 28, detail: '22 semanas • primeira gestação' },
    { name: 'Larissa Gomes', lastDate: '2026-10-29', lastStatus: 'realizada', lastProfessional: '@MEDICA@', nextDate: '', nextProfessional: '—', intervalDays: 28, detail: '18 semanas • mudou de endereço recentemente' },
    { name: 'Bianca Teixeira', lastDate: '2026-10-15', lastStatus: 'realizada', lastProfessional: '@ENFERMEIRA@', nextDate: '', nextProfessional: '—', intervalDays: 14, detail: '33 semanas • pressão limítrofe' },
    { name: 'Rafaela Nunes', lastDate: '2026-09-24', lastStatus: 'falta', lastProfessional: '@MEDICA@', nextDate: '2026-11-25', nextProfessional: '@MEDICA@', intervalDays: 28, detail: 'Faltou à última consulta • 16 semanas' }
  ],
  g2: [
    { name: 'Miguel Oliveira', patientId: 'p4', lastDate: '2026-09-22', lastStatus: 'realizada', lastProfessional: '@MEDICA@', nextDate: '2026-11-26', nextProfessional: '@ENFERMEIRA@', intervalDays: 30, detail: '8 meses • tríplice viral em atraso' },
    { name: 'Vitor Hugo Nunes', patientId: 'p12', lastDate: '2026-10-02', lastStatus: 'realizada', lastProfessional: '@ENFERMEIRA@', nextDate: '2026-11-27', nextProfessional: '@MEDICA@', intervalDays: 60, detail: '4 anos • asma leve' },
    { name: 'Helena Castro', lastDate: '2026-09-30', lastStatus: 'cancelada', lastProfessional: '@MEDICA@', nextDate: '', nextProfessional: '—', intervalDays: 60, detail: '2 anos • mãe cancelou por viagem' },
    { name: 'Davi Almeida', lastDate: '2026-11-04', lastStatus: 'realizada', lastProfessional: '@ENFERMEIRA@', nextDate: '2026-12-02', nextProfessional: '@ENFERMEIRA@', intervalDays: 30, detail: '5 meses • aleitamento materno' },
    { name: 'Sofia Martins', lastDate: '2026-08-19', lastStatus: 'realizada', lastProfessional: '@MEDICA@', nextDate: '', nextProfessional: '—', intervalDays: 60, detail: '1 ano e 8 meses • vacinação atrasada' },
    { name: 'Théo Ribeiro', lastDate: '', lastStatus: 'sem consulta', lastProfessional: '—', nextDate: '', nextProfessional: '—', intervalDays: 30, detail: 'Recém-nascido • primeira puericultura pendente' }
  ],
  g3: [
    { name: 'Maria de Lurdes Martins', patientId: 'p5', complexity: 'AD2', savassi: 12, criterion: 'Ferida crônica e dificuldade de locomoção', visitsPerWeek: 2, lastDate: '2026-11-17', nextDate: '2026-11-24', professional: '@ENFERMEIRA@', status: 'prevista' },
    { name: 'José Carlos Ferreira', patientId: 'p2', complexity: 'AD3', savassi: 16, criterion: 'Acamado após fratura de fêmur', visitsPerWeek: 3, lastDate: '2026-10-30', nextDate: '2026-11-21', professional: '@MEDICA@', status: 'atrasada' },
    { name: 'Antônio Pereira', patientId: 'p10', complexity: 'AD3', savassi: 15, criterion: 'Pós-AVC, risco de queda e disfagia', visitsPerWeek: 3, lastDate: '2026-11-12', nextDate: '2026-11-26', professional: '@ENFERMEIRA@', status: 'prevista' },
    { name: 'Iracema da Silva', complexity: 'AD1', savassi: 7, criterion: 'Mobilidade reduzida, mora só', visitsPerWeek: 1, lastDate: '2026-11-10', nextDate: '2026-11-24', professional: '@MEDICA@', status: 'prevista' },
    { name: 'Conceição Ferreira', complexity: 'AD2', savassi: 11, criterion: 'Insuficiência cardíaca e edema', visitsPerWeek: 2, lastDate: '2026-11-05', nextDate: '2026-11-19', professional: '@ENFERMEIRA@', status: 'atrasada' }
  ]
};
function careDemoCarePeople(groupId) {
  const pros = careAreaProfessionals();
  const nurse = pros.find(item => /enferm/i.test(item.role));
  const doctor = pros.find(item => /m[eé]dic/i.test(item.role));
  const resolve = value => {
    if (value === '@MEDICA@') return doctor ? doctor.name : '';
    if (value === '@ENFERMEIRA@') return nurse ? nurse.name : '';
    if (careRuleProfessionalValid(value)) return value;
    const role = careRoleText(value) || careRoleFromTeamOrCatalog(value);
    const target = role === 'E' ? nurse : role === 'M' ? doctor : null;
    return target ? target.name : value;
  };
  return (GROUP_CARE_PEOPLE[groupId] || []).map(person => {
    const copy = Object.assign({}, person);
    ['lastProfessional', 'nextProfessional', 'professional'].forEach(key => {
      if (copy[key] !== undefined) copy[key] = resolve(copy[key]);
    });
    return copy;
  });
}

const CARE_MONTH_STEPS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 15, 18, 21, 24];
const CARE_ROLE_LABEL = { M: 'Médica', E: 'Enfermeira', ME: 'Médica/Enfermeira' };
/* Caderno de Cuidado: uma consulta até 4 dias antes ou depois do
   mesversário conta como o marco cumprido. Fora disso, a equipe decide. */
const CARE_TOLERANCE_DAYS = 4;

function carePlanDefaults(kind) {
  if (kind === 'gestante') return JSON.parse(JSON.stringify(GROUP_RULE_SEED.g1.plan));
  if (kind === 'crianca') return JSON.parse(JSON.stringify(GROUP_RULE_SEED.g2.plan));
  return null;
}
function carePlanEnsure(rules, kind) {
  const defaults = carePlanDefaults(kind);
  if (!defaults) return null;
  if (!rules.plan || rules.plan.kind !== kind) {
    rules.plan = defaults;
    return rules.plan;
  }
  if (defaults.phases) {
    const saved = new Map((rules.plan.phases || []).map(item => [item.id, item]));
    rules.plan.phases = defaults.phases.map(item => Object.assign({}, item, saved.get(item.id) ? { value: saved.get(item.id).value } : {}));
  }
  if (defaults.months) {
    const saved = new Map((rules.plan.months || []).map(item => [Number(item.month), item]));
    rules.plan.months = defaults.months.map(item => Object.assign({}, item, saved.get(Number(item.month)) ? { value: saved.get(Number(item.month)).value } : {}));
  }
  return rules.plan;
}
function cloneGroupRules(groupId) {
  return careGroupRulesSeed(groupId);
}
/* Corrige o papel de cada profissional pelo território/equipe: enfermeira
   é Enfermeira e médica é Médica, sem lista fixa de nomes. */
function careFixRoles(rules) {
  ((rules && rules.professionals) || []).forEach(professional => {
    if (!professional || !professional.name) return;
    const role = careRoleFromTeamOrCatalog(professional.name);
    if (role === 'E') professional.role = 'Enfermeira';
    else if (role === 'M') professional.role = 'Médica';
  });
}
/* Regras salvas por outra área/conta são trazidas para a equipe atual:
   preserva dias e horários, troca apenas o nome de quem não é da área. */
function careSyncRulesToArea(rules, groupId) {
  if (!rules) return rules;
  const area = careCurrentAreaName();
  const pros = careAreaProfessionals(area);
  const byRole = role => pros.find(item => role === 'E' ? /enferm/i.test(item.role) : /m[eé]dic/i.test(item.role));
  const mapName = (name, savedRole, weekday) => {
    if (!name || name === '—' || name === '-') return name;
    if (careRuleProfessionalValid(name)) return name;
    let role = careRoleText(savedRole) || careRoleFromTeamOrCatalog(name);
    if (!role && weekday !== undefined && weekday !== null && weekday !== '') {
      const day = Number(weekday);
      const match = (rules.professionals || []).find(prof =>
        Array.isArray(prof.weekdays) && prof.weekdays.includes(day) &&
        (careRoleText(prof.role) || careRoleFromTeamOrCatalog(prof.name)));
      if (match) role = careRoleText(match.role) || careRoleFromTeamOrCatalog(match.name);
    }
    const target = role ? byRole(role) : null;
    return target ? target.name : '';
  };
  if (area && Array.isArray(rules.professionals)) {
    const mapped = [];
    const seen = new Set();
    rules.professionals.forEach(prof => {
      if (!prof || !prof.name) return;
      const replacement = mapName(prof.name, prof.role);
      if (!replacement) return;
      const key = normalize(replacement);
      const existing = mapped.find(item => normalize(item.name) === key);
      if (existing) {
        if (Array.isArray(prof.weekdays) && !Array.isArray(existing.weekdays)) existing.weekdays = prof.weekdays.slice();
        return;
      }
      const role = careRoleText(prof.role) || careRoleFromTeamOrCatalog(replacement);
      seen.add(key);
      mapped.push(Object.assign({}, prof, {
        name: replacement,
        role: role === 'E' ? 'Enfermeira' : role === 'M' ? 'Médica' : prof.role
      }));
    });
    if (!mapped.length && pros.length) {
      const seed = careGroupRulesSeed(groupId || 'g1');
      if (Array.isArray(seed.professionals)) rules.professionals = seed.professionals;
      if (Array.isArray(seed.slots)) rules.slots = seed.slots;
    } else {
      rules.professionals = mapped;
    }
  } else if (!Array.isArray(rules.professionals) || !rules.professionals.length) {
    const seed = careGroupRulesSeed(groupId || 'g1');
    if (Array.isArray(seed.professionals) && seed.professionals.length) rules.professionals = seed.professionals;
  }
  if (Array.isArray(rules.slots)) {
    rules.slots.forEach(slot => {
      if (!slot || !slot.professional) return;
      const replacement = mapName(slot.professional, '', slot.weekday);
      if (replacement) slot.professional = replacement;
      else if (Array.isArray(rules.professionals) && rules.professionals.length) slot.professional = rules.professionals[0].name;
    });
  }
  careFixRoles(rules);
  return rules;
}
function ensureGroupRules(group) {
  if (!group) return null;
  const defaultId = group.id === 'g2' ? 'g2' : group.id === 'g3' ? 'g3' : 'g1';
  if (!group.rules) group.rules = cloneGroupRules(defaultId);
  careSyncRulesToArea(group.rules, defaultId);
  const scheduleKind = groupCareKind(group) || group.rules.kind;
  /* Padrão novo do Caderno de Cuidado: médica e enfermeira atendem de
     segunda a sexta, sem limite de atendimentos por dia. A migração vale
     uma vez para as regras já salvas, sem apagar outras escolhas. */
  if ((scheduleKind === 'gestante' || scheduleKind === 'crianca') && !group.rules.scheduleDefaultsV2) {
    (group.rules.professionals || []).forEach(professional => {
      professional.weekdays = [1, 2, 3, 4, 5];
      professional.slotsPerDay = 0;
    });
    group.rules.scheduleDefaultsV2 = true;
  }
  carePlanEnsure(group.rules, scheduleKind);
  if (!group.carePeople) group.carePeople = careDemoCarePeople(defaultId);

  // Une a lista de cuidado com quem foi escolhido no grupo. Pessoas novas
  // entram sem inventar consulta: ficam "sem consulta" e em busca ativa.
  const kind = groupCareKind(group);
  if (kind === 'crianca') {
    /* O cronograma é mensal até o 9º mês e depois no 12º, 15º, 18º, 21º
       e 24º mês. Não há mais faixa editável: as regras salvas em versões
       antigas são substituídas pelo cronograma correto. */
    group.rules.intervals = JSON.parse(JSON.stringify(GROUP_RULE_SEED.g2.intervals));
  }
  if (kind && Array.isArray(group.memberIds)) {
    const seenIds = new Set(group.carePeople.map(person => person.patientId).filter(Boolean));
    const seenNames = new Set(group.carePeople.map(person => String(person.name || '').toLowerCase()));
    group.memberIds.forEach(id => {
      if (seenIds.has(id)) return;
      const patient = typeof patientById === 'function' ? patientById(id) : null;
      if (!patient || seenNames.has(String(patient.name || '').toLowerCase())) return;
      const defaultInterval = kind === 'crianca' ? 30 : kind === 'domicilio' ? 7 : 28;
      group.carePeople.push({
        name: patient.name,
        patientId: patient.id,
        lastDate: '',
        lastStatus: 'sem consulta',
        lastProfessional: '—',
        nextDate: '',
        nextProfessional: '—',
        intervalDays: defaultInterval,
        complexity: '',
        detail: `Cadastro ${patient.cadastro} • ${patient.team || 'sem equipe'}`
      });
      seenIds.add(id);
      seenNames.add(String(patient.name || '').toLowerCase());
    });
  }

  const names = group.carePeople.map(person => person.name).filter(Boolean);
  if (names.length) {
    group.memberNames = [...new Set([...group.memberNames, ...names])];
    group.participants = names.length;
  }
  return group.rules;
}
GROUPS.forEach(group => {
  if (group.id === 'g1' || group.id === 'g2' || group.id === 'g3') ensureGroupRules(group);
});

function groupCareRule(group) {
  if (!group) return null;
  if (group.id === 'g1' || /gestante/i.test(group.name)) {
    return {
      tone: 'clay', icon: 'heart-pulse', title: 'Caderno de Cuidado da Gestante',
      detail: 'A gestante é atendida individualmente. Consultas, profissionais, intervalo entre consultas e próximo marco vêm do Caderno de Cuidado e do Acompanhamento de Consultas. A lista serve para mensagens, busca ativa e registro.',
      source: 'Caderno de Cuidado + Acompanhamento de Consultas', status: 'Acompanhamento individual'
    };
  }
  if (group.id === 'g2' || /bebê|bebe|criança|crianc/i.test(group.name)) {
    return {
      tone: 'amber', icon: 'baby', title: 'Caderno de Cuidado da Criança',
      detail: 'A criança é atendida individualmente em puericultura. Consultas, vacinação, desenvolvimento e próximo marco vêm do Caderno de Cuidado e do Acompanhamento de Consultas. A lista serve para mensagens, busca ativa e registro.',
      source: 'Caderno de Cuidado + Acompanhamento de Consultas', status: 'Acompanhamento individual'
    };
  }
  if (group.id === 'g3' || /domicili/i.test(group.name)) {
    return {
      tone: 'blue', icon: 'home', title: 'Visita em Dia — Domiciliados',
      detail: 'Pessoas acamadas ou com mobilidade reduzida são atendidas em visita domiciliar. A classificação Savassi/AD1 define frequência e prioridade; visita realizada renova o ciclo; ausência não consome; notBefore impede retorno no mesmo dia; horizonte de 180 dias.',
      source: 'Visita em Dia', status: 'Acompanhamento individual'
    };
  }
  return {
    tone: 'green', icon: 'users', title: 'Encontro coletivo',
    detail: 'A presença é registrada por encontro. Quem faltou entra na busca ativa e permanece no grupo para o próximo encontro.',
    source: 'Motor de grupos do Jaci', status: 'Padrão'
  };
}
function groupAttendanceCounts(group, date) {
  const meeting = date
    ? groupMeetingByDate(group, date)
    : selectedGroupMeeting(group);
  const attendance = meeting ? (meeting.attendance || {}) : (group.attendance || {});
  const names = group.memberNames || [];
  const present = names.filter(name => attendance[name] === 'presente').length;
  const absent = names.filter(name => attendance[name] === 'falta').length;
  return { present, absent, unmarked: Math.max(0, names.length - present - absent) };
}

/* ---------- Vários encontros por grupo ----------
   Cada encontro guarda a própria lista de presenças. O grupo pode ter
   encontros anteriores (inclusive lançados depois) e o resumo é calculado
   só com o que foi realmente marcado. */
function groupMeetings(group) {
  if (!group) return [];
  if (!Array.isArray(group.meetings)) {
    const attendance = Object.assign({}, group.attendance || {});
    const hasMarks = Object.keys(attendance).length > 0;
    group.meetings = (group.lastMeetingDate || hasMarks) && group.careMode !== 'lista'
      ? [{ date: group.lastMeetingDate || TODAY, attendance }]
      : [];
  }
  return group.meetings
    .filter(meeting => meeting && meeting.date)
    .slice()
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
}
function groupMeetingByDate(group, date) {
  return groupMeetings(group).find(meeting => meeting.date === date) || null;
}
function selectedGroupMeeting(group) {
  const meetings = groupMeetings(group);
  if (!meetings.length) return null;
  const wanted = state && state.groupMeetingDates ? state.groupMeetingDates[group.id] : '';
  return meetings.find(meeting => meeting.date === wanted) || meetings[0];
}
function groupMeetingEnsure(group, date) {
  const day = date || TODAY;
  groupMeetings(group);
  let meeting = group.meetings.find(item => item.date === day);
  if (!meeting) {
    meeting = { date: day, attendance: {} };
    group.meetings.push(meeting);
  }
  if (state) {
    if (!state.groupMeetingDates) state.groupMeetingDates = {};
    state.groupMeetingDates[group.id] = day;
  }
  return meeting;
}
function groupAttendanceStats(group) {
  const meetings = groupMeetings(group);
  const names = group.memberNames || [];
  let marks = 0;
  let presents = 0;
  const people = names.map(name => {
    let present = 0;
    let absent = 0;
    meetings.forEach(meeting => {
      const value = meeting.attendance ? meeting.attendance[name] : '';
      if (value === 'presente') present += 1;
      if (value === 'falta') absent += 1;
    });
    const total = present + absent;
    marks += total;
    presents += present;
    return { name, present, absent, total, rate: total ? Math.round((present / total) * 100) : null };
  });
  return {
    meetings,
    names,
    people,
    marks,
    presents,
    average: marks ? Math.round((presents / marks) * 100) : null
  };
}

function groupTimeLabel(group) {
  return group.nextTime ? fmtTime(group.nextTime) : '';
}
function groupFrequencyLabel(group) {
  if (group.careMode === 'lista') return 'Acompanhamento individual • sem encontro coletivo';
  if (group.scheduleMode === 'datas') {
    return group.dates && group.dates.length
      ? `Datas escolhidas • ${group.dates.map(fmtDateShort).join(', ')}`
      : 'Datas escolhidas';
  }
  const time = groupTimeLabel(group);
  if (group.frequencyKey === 'mensal') {
    if (group.monthMode === 'nth') {
      const nth = GROUP_NTH[Number(group.monthNth) || 0] || 'primeira';
      return `Mensal • ${nth} ${WEEKDAYS_FULL[Number(group.monthWeekday) || 3]}${time ? `, ${time}` : ''}`;
    }
    return `Mensal • todo dia ${Number(group.monthDay) || 1}${time ? `, ${time}` : ''}`;
  }
  const days = (group.weekdays || []).map(day => WEEKDAYS_FULL[day]).join(', ');
  if (group.frequencyKey === 'quinzenal') {
    return `Quinzenal • ${days}${time ? `, ${time}` : ''}${group.anchorDate ? ` • desde ${fmtDateShort(group.anchorDate)}` : ''}`;
  }
  return `Semanal • ${days}${time ? `, ${time}` : ''}`;
}
function groupOccurrenceLabel(group) {
  return groupFrequencyLabel(group);
}
function nextMonthlyDate(day, nth, weekday) {
  const today = parseISO(TODAY);
  const targetDay = Math.min(28, Math.max(1, Number(day) || 1));
  let candidate = new Date(today.getFullYear(), today.getMonth(), targetDay);
  if (toISO(candidate) <= TODAY) candidate = new Date(today.getFullYear(), today.getMonth() + 1, targetDay);
  return toISO(candidate);
}
function nextNthWeekdayDate(nth, weekday) {
  nth = Math.min(4, Math.max(0, Number(nth) || 0));
  weekday = Number(weekday) || 0;
  const today = parseISO(TODAY);
  for (let monthOffset = 0; monthOffset < 14; monthOffset += 1) {
    const first = new Date(today.getFullYear(), today.getMonth() + monthOffset, 1);
    const offset = (weekday - first.getDay() + 7) % 7;
    let day = 1 + offset + nth * 7;
    const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    if (nth === 4) {
      day = 1 + offset + 28;
      while (day > daysInMonth) day -= 7;
    }
    if (day < 1 || day > daysInMonth) continue;
    const iso = toISO(new Date(first.getFullYear(), first.getMonth(), day));
    if (iso > TODAY) return iso;
  }
  return addDays(TODAY, 30);
}
function nextGroupDate(group) {
  if (!group || group.careMode === 'lista') return null;
  if (group.scheduleMode === 'datas' && group.dates && group.dates.length) {
    return group.dates.find(iso => iso > TODAY) || group.dates[group.dates.length - 1];
  }
  if (group.frequencyKey === 'mensal') {
    return group.monthMode === 'nth'
      ? nextNthWeekdayDate(group.monthNth, group.monthWeekday)
      : nextMonthlyDate(group.monthDay);
  }
  const weekdays = (group.weekdays || []).map(Number);
  if (!weekdays.length) return null;
  if (group.frequencyKey === 'quinzenal') {
    if (group.anchorDate) {
      let cursor = group.anchorDate;
      if (cursor <= TODAY) {
        const diff = Math.floor((parseISO(TODAY) - parseISO(cursor)) / 86400000);
        cursor = addDays(cursor, (Math.floor(diff / 14) + 1) * 14);
      }
      return cursor;
    }
    return nextDateOfWeekdays(weekdays);
  }
  return nextDateOfWeekdays(weekdays);
}
/* ---------- Ficha de cuidado por pessoa ---------- */
/* DUM, DPP, data do parto, nome da mãe/responsável, observação permanente
   e o bloqueio de novas expectativas ficam no computador, por cadastro. */
function careRecord(patientId, create) {
  if (!patientId) return {};
  if (!state.careRecords || typeof state.careRecords !== 'object') state.careRecords = {};
  if (!state.careRecords[patientId]) {
    if (!create) return {};
    state.careRecords[patientId] = {
      dum: '', dpp: '', birthDate: '', motherName: '',
      note: '', paused: false, consults: {}
    };
  }
  const record = state.careRecords[patientId];
  if (!record.consults || typeof record.consults !== 'object') record.consults = {};
  return record;
}

/* Palavras que não identificam sobrenome: "de", "da", "dos" etc. */
function careNameTokens(name) {
  return String(name || '')
    .split(/\s+/)
    .map(token => normalize(token))
    .filter(token => token.length >= 3 && !['dos', 'das', 'del', 'dela', 'san'].includes(token));
}
function careBirthOf(person) {
  const patient = person && person.patientId && typeof patientById === 'function' ? patientById(person.patientId) : null;
  return (person && person.birth) || (patient && patient.birth) || '';
}
/* O nome da mãe vem da convivência quando existe: a ficha do bebê pode ser
   aberta sem digitar nada. Se a equipe já escreveu outro nome, esse prevalece.
   A base real quase sempre só diz "mora no mesmo endereço", então quando não
   há relação explícita a mãe é inferida pelo sobrenome e pela idade. */
function careMotherName(patient) {
  if (!patient) return '';
  const record = careRecord(patient.id);
  if (record.motherName) return record.motherName;
  /* O SISS traz o nome da mãe no cadastro: é a fonte mais fiel. */
  if (patient.mae) return String(patient.mae).trim();
  const household = typeof patientHousehold === 'function' ? patientHousehold(patient) : (patient.household || []);
  if (!household || !household.length) return '';
  const explicit = household.find(item => /m[ãa]e|mam[ãa]e|respons[áa]vel|guardi[ãa]o|av[óo]|tia/i.test(String(item.relation || '')));
  if (explicit && explicit.name) return explicit.name;
  const childTokens = careNameTokens(patient.name);
  const childBirth = record.birthDate || patient.birth || '';
  const childTime = /^\d{4}-\d{2}-\d{2}$/.test(childBirth) ? parseISO(childBirth) : 0;
  const candidates = [];
  household.forEach(item => {
    if (!item || !item.name) return;
    if (item.patientId && item.patientId === patient.id) return;
    if (normalize(item.name) === normalize(patient.name)) return;
    let score = 0;
    careNameTokens(item.name).forEach(token => {
      const at = childTokens.indexOf(token);
      if (at < 0) return;
      /* Sobrenome do meio costuma ser o da mãe; o último, o do pai. */
      score += at === 1 ? 3 : at === 2 ? 2 : at >= 3 ? 1 : 0.5;
    });
    if (!score) return;
    /* Sem relação explícita no cadastro, só sugere nomes tipicamente
       femininos — evita colocar pai ou irmão como mãe na ficha. */
    const firstToken = careNameTokens(item.name)[0] || '';
    if (!firstToken.endsWith('a')) return;
    const birth = careBirthOf(item);
    let ageGap = null;
    if (childTime && /^\d{4}-\d{2}-\d{2}$/.test(birth)) {
      ageGap = (childTime - parseISO(birth)) / 31557600000;
      /* Mãe ou responsável precisa ser adulto e não pode ter a idade do irmão. */
      if (ageGap < 20 || ageGap > 55) return;
    }
    candidates.push({ name: item.name, score, ageGap });
  });
  if (!candidates.length) return '';
  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.ageGap !== null && b.ageGap !== null && a.ageGap !== b.ageGap) return a.ageGap - b.ageGap;
    if (a.ageGap === null && b.ageGap !== null) return 1;
    if (a.ageGap !== null && b.ageGap === null) return -1;
    return 0;
  });
  return candidates[0].name;
}

let careConsultIndexCache = { key: '', map: null };
function careConsultIndex() {
  const entries = typeof consultaEntries === 'function' ? consultaEntries() : [];
  const key = typeof consultaEntriesCache !== 'undefined' ? consultaEntriesCache.key : '';
  if (careConsultIndexCache.map && careConsultIndexCache.key === key) return careConsultIndexCache.map;
  const map = { byPatient: new Map(), byCadastro: new Map(), byName: new Map() };
  entries.forEach(entry => {
    if (!entry || !entry.date || entry.type === 'espontanea') return;
    const add = (bucket, id) => {
      if (!id) return;
      if (!map[bucket].has(id)) map[bucket].set(id, []);
      map[bucket].get(id).push(entry);
    };
    add('byPatient', entry.patientId);
    add('byCadastro', String(entry.cadastro || '').replace(/\D/g, ''));
    add('byName', normalize(entry.patient));
  });
  careConsultIndexCache = { key, map };
  return map;
}
function carePersonConsults(person) {
  const map = careConsultIndex();
  const patient = person && person.patientId && typeof patientById === 'function' ? patientById(person.patientId) : null;
  let list = [];
  if (map.byPatient.has(person.patientId)) list = map.byPatient.get(person.patientId);
  else if (map.byCadastro.has(String(person.cadastro || (patient && patient.cadastro) || '').replace(/\D/g, ''))) {
    list = map.byCadastro.get(String(person.cadastro || patient.cadastro).replace(/\D/g, ''));
  } else if (map.byName.has(normalize(person.name))) list = map.byName.get(normalize(person.name));
  return (list || []).slice().sort((a, b) => String(a.date + a.start).localeCompare(String(b.date + b.start)));
}
function careConsultMarked(person, entry) {
  const record = careRecord(person.patientId);
  const mark = record.consults && record.consults[entry.id];
  if (mark === 'in') return true;
  if (mark === 'out') return false;
  /* Toda consulta agendada nasce fazendo parte do acompanhamento; a equipe
     desmarca o que foi pontual (infecção urinária, queixa isolada) para não
     adiantar nem atrasar o marco do pré-natal ou da puericultura. */
  return true;
}
function careLastAttended(person) {
  const attended = carePersonConsults(person)
    .filter(entry => entry.status === 'ADMITIDO' && careConsultMarked(person, entry));
  return attended.length ? attended[attended.length - 1] : null;
}
/* Última consulta realizada com médica ou enfermeira, já descontando o que a
   equipe desmarcou na ficha. Usada na coluna "ÚLTIMA" da agenda confirmada. */
function careLastAttendedRole(person, group) {
  if (!person) return null;
  const rules = group ? ensureGroupRules(group) : null;
  const attended = carePersonConsults(person)
    .filter(entry => entry.status === 'ADMITIDO' && entry.date && entry.date <= TODAY && careConsultMarked(person, entry))
    .filter(entry => {
      const role = careProfessionalRoleOf(entry.professional, rules, `${entry.specialty || ''} ${entry.typeRaw || ''}`);
      return role === 'M' || role === 'E';
    });
  return attended.length ? attended[attended.length - 1] : null;
}
function careBookedList(person) {
  return carePersonConsults(person).filter(entry =>
    entry.date >= TODAY &&
    careConsultMarked(person, entry) &&
    !['CANCELADO', 'FALTOU', 'NÃO REALIZADO'].includes(entry.status)
  );
}
function careNextBooked(person) {
  const booked = careBookedList(person);
  return booked.length ? booked[0] : null;
}
function careDaysBetween(from, to) {
  if (!from || !to) return null;
  return Math.round((parseISO(to) - parseISO(from)) / 86400000);
}
function careAddMonths(iso, months) {
  const base = parseISO(iso);
  if (!base) return '';
  const target = new Date(base.getFullYear(), base.getMonth() + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(base.getDate(), lastDay));
  return toISO(target);
}

/* ---------- Mesversário do Caderno de Cuidado ----------
   A consulta de acompanhamento não conta do dia de hoje: ela cai no mesmo
   dia do mês da primeira consulta. Na puericultura, o marco de idade
   (1, 2, ... 24 meses) é a baliza; o dia é o mesversário da primeira
   consulta que alcança aquele marco. Uma consulta até 4 dias antes ou
   depois do marco conta como cumprida; fora disso a equipe decide se muda
   o mesversário ou se foi um evento isolado. */
function careIsIsolated(person, entry) {
  const record = careRecord(person && person.patientId);
  const decision = record.mesversarioDecisions && record.mesversarioDecisions[entry && entry.date];
  return Boolean(decision && decision.choice === 'isolado');
}
function careFirstAttended(person) {
  const attended = carePersonConsults(person)
    .filter(entry => entry.status === 'ADMITIDO' && careConsultMarked(person, entry) && !careIsIsolated(person, entry));
  return attended.length ? attended[0] : null;
}
function careFlowAttended(person) {
  const attended = carePersonConsults(person)
    .filter(entry => entry.status === 'ADMITIDO' && careConsultMarked(person, entry) && !careIsIsolated(person, entry));
  return attended.length ? attended[attended.length - 1] : null;
}
function careMissedConsult(person, afterDate) {
  const missed = carePersonConsults(person)
    .filter(entry => ['FALTOU', 'CANCELADO'].includes(entry.status) && entry.date && !careIsIsolated(person, entry) && (!afterDate || entry.date > afterDate))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  return missed.length ? missed[missed.length - 1] : null;
}
function careMonthsBetween(from, to) {
  const a = parseISO(from), b = parseISO(to);
  if (!a || !b) return null;
  let months = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
  if (b.getDate() < a.getDate()) months -= 1;
  return months;
}
function careNextMonthDate(anchor, after) {
  if (!anchor) return '';
  let months = Math.max(0, careMonthsBetween(anchor, after || anchor) || 0) + 1;
  let date = careAddMonths(anchor, months);
  let guard = 0;
  while (date && after && date <= after && guard++ < 140) {
    months += 1;
    date = careAddMonths(anchor, months);
  }
  return date;
}
/* O mesversário não é uma data única: é o mesmo dia do mês, repetido.
   Perto de uma consulta, vale a ocorrência mais próxima (mês anterior, o
   próprio mês ou o seguinte). Assim uma consulta em 15/12 nunca fica a 296
   dias de um mesversário de dia 22: o marco mais próximo é 22/12. */
function careNearestMesversario(reference, date) {
  const ref = parseISO(reference || '');
  const target = parseISO(date || '');
  if (!ref || !target || Number.isNaN(ref.getTime()) || Number.isNaN(target.getTime())) return '';
  const day = ref.getDate();
  let best = '';
  let bestGap = Infinity;
  for (let offset = -1; offset <= 1; offset += 1) {
    const base = new Date(target.getFullYear(), target.getMonth() + offset, 1);
    const lastDay = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
    const candidate = toISO(new Date(base.getFullYear(), base.getMonth(), Math.min(day, lastDay)));
    const gap = Math.abs(careDaysBetween(candidate, date) || 0);
    if (gap < bestGap) { bestGap = gap; best = candidate; }
  }
  return best;
}
function careChildNext(rules, person, birth, reference, anchorOverride) {
  if (!birth) return null;
  const record = careRecord(person.patientId);
  const first = anchorOverride || record.mesversarioAnchor || record.firstAttendanceDate || (careFirstAttended(person) || {}).date || person.firstDate || '';
  const last = reference || '';
  if (!first) {
    /* Sem nenhuma consulta registrada, o primeiro marco pendente é o mais
       antigo ainda não cumprido — não o marco da idade atual. Uma criança
       de 10 meses sem consulta está atrasada desde o 1º mês. */
    const step = CARE_MONTH_STEPS.map(month => ({ month, date: careAddMonths(birth, month) }))
      .find(item => last ? item.date > last : true) || null;
    return step ? {
      date: step.date, month: step.month, rule: 'marco',
      professionalRole: carePlanValue(rules, 'crianca', step.month, step.month <= 6 ? 'M' : 'E')
    } : null;
  }
  const ageAtFirst = Math.max(0, careMonthsBetween(birth, first) ?? 0);
  for (const month of CARE_MONTH_STEPS) {
    const milestone = careAddMonths(birth, month);
    if (!milestone) continue;
    if (last && milestone <= last) continue;
    const gap = last ? careDaysBetween(last, milestone) : null;
    if (gap !== null && gap <= CARE_TOLERANCE_DAYS) continue;
    let offset = Math.max(1, month - ageAtFirst);
    let date = careAddMonths(first, offset);
    if (date < milestone) { offset += 1; date = careAddMonths(first, offset); }
    if (!last || date > last) {
      return {
        date, month, rule: 'mesversario', first, offset, milestone,
        professionalRole: carePlanValue(rules, 'crianca', month, month <= 6 ? 'M' : 'E')
      };
    }
  }
  return null;
}
function carePregnantNext(rules, person, reference, anchorOverride) {
  const first = anchorOverride || careGestationAnchor(person);
  const last = reference || (careLastAttended(person) || {}).date || '';
  const gestation = careGestationState(person);
  const weeks = gestation.weeks;
  if (weeks !== null && weeks >= 36 && last) {
    return { date: addDays(last, 7), rule: 'intervalo', interval: 7, professionalRole: 'M' };
  }
  if (weeks !== null && weeks >= 32 && last) {
    return { date: addDays(last, 14), rule: 'intervalo', interval: 14, professionalRole: 'M' };
  }
  const anchor = first || last;
  if (!anchor) return null;
  let date = careNextMonthDate(anchor, last || TODAY);
  const reals = carePersonConsults(person).filter(entry =>
    entry.status === 'ADMITIDO' && entry.date && careConsultMarked(person, entry) && !careIsIsolated(person, entry)
  );
  let guard = 0;
  while (date && guard++ < 140 && reals.some(entry => Math.abs(careDaysBetween(date, entry.date)) <= CARE_TOLERANCE_DAYS)) {
    const next = careNextMonthDate(anchor, date);
    if (!(next > date)) break;
    date = next;
  }
  const monthIndex = Math.max(1, careMonthsBetween(anchor, date) || 1);
  return {
    date, rule: 'mesversario', monthIndex, first: anchor,
    professionalRole: monthIndex % 2 === 1 ? 'M' : 'E'
  };
}
/* Percorre o histórico e separa o que faz parte do fluxo do mesversário do
   que foi encaixe. Consulta fora da tolerância e sem decisão não altera o
   fluxo: fica pendente para a equipe escolher. */
function careFlowState(person, rules, kind) {
  const attended = carePersonConsults(person)
    .filter(entry => entry.status === 'ADMITIDO' && careConsultMarked(person, entry));
  const flowAttended = attended.filter(entry => !careIsIsolated(person, entry));
  if (!flowAttended.length) return { first: null, last: null, pending: null };
  const record = careRecord(person.patientId);
  const anchor = kind === 'gestante'
    ? careGestationAnchor(person)
    : (record.mesversarioAnchor || record.firstAttendanceDate || flowAttended[0].date || '');
  const tolerance = Math.max(0, Number((rules && rules.toleranceDays) ?? CARE_TOLERANCE_DAYS));
  const outsidePolicy = rules && rules.outsidePolicy === 'manter' ? 'manter' : 'ajustar';
  let flowAnchor = anchor;
  const anchorInHistory = flowAttended.find(entry => entry.date === anchor);
  /* A equipe pode mudar o mesversário a partir de uma consulta que ainda está
     agendada. Ela não aparece no histórico realizado, mas passa a ser o novo
     ponto de partida: o fluxo começa nela, sem reabrir decisões antigas. */
  const anchorEntry = anchorInHistory || (anchor && anchor > flowAttended[flowAttended.length - 1].date
    ? { id: `anchor-${anchor}`, date: anchor, status: 'AGENDADO', professional: '', specialty: '', typeRaw: '', start: '' }
    : flowAttended[0]);
  let flow = anchorEntry;
  let pending = null;
  for (const entry of attended) {
    if (entry.date <= flow.date) continue;
    if (careIsIsolated(person, entry)) continue;
    const expected = kind === 'crianca'
      ? careChildNext(rules, person, careChildBirth(person), flow.date, anchor)
      : carePregnantNext(rules, person, flow.date, flowAnchor);
    if (!expected || !expected.date) { flow = entry; pending = null; continue; }
    const ruleDate = kind === 'gestante'
      ? (careNearestMesversario(flowAnchor || anchor, entry.date) || expected.date)
      : expected.date;
    const gap = careDaysBetween(ruleDate, entry.date);
    const decision = record.mesversarioDecisions && record.mesversarioDecisions[entry.date];
    if (decision && decision.choice === 'mudar') { flow = entry; flowAnchor = entry.date; pending = null; continue; }
    if (decision && decision.choice === 'isolado') continue;
    if (gap !== null && Math.abs(gap) <= tolerance) { flow = entry; pending = null; continue; }
    if (gap !== null && outsidePolicy === 'ajustar') { flow = entry; flowAnchor = entry.date; pending = null; continue; }
    pending = { entry, expected: Object.assign({}, expected, { date: ruleDate }), gap };
  }
  return { first: anchorEntry, last: flow, pending };
}
function careApplyPosture(rules, person, kind, base, flowState) {
  const posture = rules && rules.posture === 'pular' ? 'pular' : 'remarcar';
  if (posture !== 'pular' || !base || !base.date) return base;
  const last = (flowState && flowState.last) || careFlowAttended(person);
  const missed = careMissedConsult(person, last ? last.date : '');
  if (!missed) return base;
  const gap = careDaysBetween(base.date, missed.date);
  const tolerance = Math.max(0, Number((rules && rules.toleranceDays) ?? CARE_TOLERANCE_DAYS));
  if (gap === null || Math.abs(gap) > tolerance) return base;
  const next = kind === 'crianca'
    ? careChildNext(rules, person, careChildBirth(person), missed.date)
    : carePregnantNext(rules, person, missed.date);
  return next ? Object.assign({}, next, { skippedFrom: base.date }) : base;
}
function careMesversarioFit(person, entry, mesversarioDate, rules) {
  const record = careRecord(person && person.patientId);
  const decision = record.mesversarioDecisions && record.mesversarioDecisions[entry && entry.date];
  if (decision && decision.choice === 'mudar') return { fit: true, reason: 'mudado' };
  if (decision && decision.choice === 'isolado') return { fit: false, reason: 'isolado' };
  const gap = careDaysBetween(mesversarioDate, entry && entry.date);
  const tolerance = Math.max(0, Number((rules && rules.toleranceDays) ?? CARE_TOLERANCE_DAYS));
  if (gap !== null && Math.abs(gap) <= tolerance) return { fit: true, reason: 'tolerancia', gap };
  return { fit: false, reason: 'fora', gap };
}
function careProfessionalForRole(rules, role) {
  const professional = careProfessionalByRole(rules, role);
  return { role, label: careRoleLabel(role), name: professional ? professional.name : '' };
}

function careChildBirth(person) {
  const record = careRecord(person.patientId);
  if (record.birthDate) return record.birthDate;
  const patient = person.patientId && typeof patientById === 'function' ? patientById(person.patientId) : null;
  if (patient && patient.birth) return patient.birth;
  /* Retrato de demonstração: a idade escrita no detalhe vira uma data
     aproximada só para a prévia. Com cadastro real, vale a data de nascimento. */
  const detail = String(person.detail || '');
  const years = Number((detail.match(/(\d+)\s*anos?/i) || [])[1] || 0);
  const months = Number((detail.match(/(\d+)\s*mes(?:es)?/i) || [])[1] || 0);
  if (years || months) return careAddMonths(TODAY, -((years * 12) + months));
  if (/rec[eé]m-nascido/i.test(detail)) return TODAY;
  return '';
}
function careAgeMonths(birth) {
  if (!birth) return null;
  const base = parseISO(birth);
  const today = parseISO(TODAY);
  if (!base || !today) return null;
  let months = (today.getFullYear() - base.getFullYear()) * 12 + (today.getMonth() - base.getMonth());
  if (today.getDate() < base.getDate()) months -= 1;
  return Math.max(0, months);
}
function careGestationState(person) {
  const record = careRecord(person.patientId);
  const parto = record.birthDate || '';
  let dum = record.dum || '';
  let dpp = record.dpp || '';
  if (!dum && dpp) dum = addDays(dpp, -280);
  if (!dpp && dum) dpp = addDays(dum, 280);
  let weeks = null;
  if (dum) {
    const days = careDaysBetween(dum, TODAY);
    if (days !== null && days >= 0 && days <= 315) weeks = Math.floor(days / 7);
  }
  if (weeks === null && person && person.detail) {
    const found = Number((String(person.detail).match(/(\d+)\s*semanas/) || [])[1] || 0);
    if (found) weeks = found;
  }
  return { dum, dpp, parto, weeks, done: Boolean(parto) };
}
/* Na gestação, o marco não é a primeira consulta da vida da mulher: ela pode
   ter anos de acompanhamento anteriores. A data teórica do pré-natal é a
   primeira consulta realizada depois da DUM. Se ainda não houver consulta
   depois da DUM, vale a primeira consulta registrada. */
function careFirstConsultAfterDum(person) {
  if (!person) return null;
  const attended = carePersonConsults(person)
    .filter(entry => entry.status === 'ADMITIDO' && entry.date && careConsultMarked(person, entry) && !careIsIsolated(person, entry));
  if (!attended.length) return null;
  const dum = careGestationState(person).dum;
  if (dum) {
    const afterDum = attended.find(entry => entry.date >= dum);
    if (afterDum) return afterDum;
  }
  return attended[0];
}
function careGestationAnchor(person) {
  const record = careRecord(person && person.patientId);
  /* Marco escolhido à mão na ficha sempre vence. */
  if (record.mesversarioAnchor) return record.mesversarioAnchor;
  /* Na gestação o marco é a 1ª consulta depois da DUM. A data guardada por
     versões antigas (que usavam a 1ª consulta da vida) não pode passar na
     frente dessa consulta. */
  const afterDum = careFirstConsultAfterDum(person);
  if (afterDum && afterDum.date) return afterDum.date;
  return record.firstAttendanceDate || (person && person.firstDate) || '';
}
function careRoleLabel(role) { return CARE_ROLE_LABEL[role] || 'A definir'; }
function careProfessionalByRole(rules, role) {
  const list = (rules && rules.professionals) || [];
  if (role === 'M') return list.find(item => /m[eé]dic|doutor/i.test(item.role || '')) || null;
  if (role === 'E') return list.find(item => /enferm/i.test(item.role || '')) || null;
  return null;
}
function careConsultRole(rules, entry) {
  if (!entry) return '';
  const found = careProfessionalRoleOf(entry.professional, rules, `${entry.specialty || ''} ${entry.typeRaw || ''}`);
  if (found) return found;
  const key = normalize(entry.professional);
  if (!key) return '';
  const team = ((rules && rules.professionals) || []).find(item => normalize(item.name) === key);
  if (team) return /enferm/i.test(team.role || '') ? 'E' : 'M';
  return '';
}
/* Papel de um profissional fora das regras salvas da lista. Usa a equipe
   configurada, o território e a lista de profissionais que têm agenda no
   SissOnline (quando o arquivo local está presente). Devolve '' quando não
   é possível afirmar que a pessoa é médica ou enfermeira — assim
   odontologia, nutrição, psicologia e pediatria ficam de fora — e também
   quando a pessoa é de outra área/equipe. */
function careProfessionalRoleOf(name, rules, hint) {
  const key = normalize(name);
  if (!key) return '';
  const area = careCurrentAreaName();
  if (area) {
    const proArea = careProfessionalAreaName(name);
    if (proArea && normalize(proArea) !== normalize(area)) return '';
  }
  const team = ((rules && rules.professionals) || []).find(item => normalize(item.name) === key);
  if (team) {
    if (/enferm/i.test(team.role || '')) return 'E';
    if (/m[eé]dic|doutor/i.test(team.role || '')) return 'M';
  }
  const dynamic = careRoleFromTeamOrCatalog(name);
  if (dynamic) return dynamic;
  /* No pacote instalado a lista de profissionais não acompanha o MSIX, mas
     cada consulta lida do SISS traz a especialidade do profissional. */
  const text = normalize(hint || '');
  if (/enfermeir[oa]/.test(text) && !/auxiliar|tecnic/.test(text)) return 'E';
  if (/medic/.test(text)) return 'M';
  return '';
}
/* Lista os últimos atendimentos feitos por médica ou enfermeira. Serve para
   a ficha da pessoa: a equipe desmarca o que foi pontual e o cálculo da
   expectativa ignora aquele atendimento. */
function careRecentAttendances(person, group, limit = 5) {
  if (!person) return [];
  const rules = group ? ensureGroupRules(group) : null;
  return carePersonConsults(person)
    .filter(entry => entry.status === 'ADMITIDO' && entry.date && entry.date <= TODAY)
    .filter(entry => {
      const role = careProfessionalRoleOf(entry.professional, rules, `${entry.specialty || ''} ${entry.typeRaw || ''}`);
      return role === 'M' || role === 'E';
    })
    .sort((a, b) => String(b.date + (b.start || '')).localeCompare(String(a.date + (a.start || ''))))
    .slice(0, Math.max(1, Number(limit) || 5));
}
function careSlotDate(rules, role, from) {
  const professional = careProfessionalByRole(rules, role);
  const weekdays = professional && Array.isArray(professional.weekdays) ? professional.weekdays : [];
  if (!weekdays.length) return { date: '', professional: professional ? professional.name : '' };
  let cursor = from && from > TODAY ? from : TODAY;
  for (let index = 0; index < 21; index += 1) {
    const day = parseISO(cursor);
    if (day && weekdays.includes(day.getDay())) return { date: cursor, professional: professional.name };
    cursor = addDays(cursor, 1);
  }
  return { date: '', professional: professional ? professional.name : '' };
}
function careIntervalDays(rules, person, weeks) {
  if (rules.kind === 'gestante') {
    const band = (rules.intervals || []).find(item => (weeks || 0) <= item.untilWeeks);
    return band ? band.days : 7;
  }
  if (rules.kind === 'crianca') {
    const total = careAgeMonths((careRecord(person.patientId) || {}).birthDate) ?? 0;
    const band = (rules.intervals || []).find(item => total <= item.untilMonths);
    return band ? band.days : 180;
  }
  return 7;
}
function carePlanValue(rules, kind, key, fallback) {
  const plan = carePlanEnsure(rules, kind);
  if (!plan) return fallback || 'M';
  if (kind === 'gestante') {
    const phase = (plan.phases || []).find(item => item.id === key);
    return phase ? phase.value : (fallback || 'M');
  }
  if (kind === 'crianca') {
    const month = (plan.months || []).find(item => Number(item.month) === Number(key));
    return month ? month.value : (fallback || 'M');
  }
  return fallback || 'M';
}
function careExpectedProfessional(rules, kind, phaseId, lastEntry, fallbackRole) {
  let role = carePlanValue(rules, kind, phaseId, fallbackRole);
  if (role === 'ME') {
    const lastRole = careConsultRole(rules, lastEntry);
    role = lastRole === 'M' ? 'E' : 'M';
  }
  const professional = careProfessionalByRole(rules, role);
  return {
    role,
    label: careRoleLabel(role),
    name: professional ? professional.name : ''
  };
}
function careExpectation(group, person) {
  const rules = ensureGroupRules(group);
  const kind = groupCareKind(group);
  const record = careRecord(person.patientId);
  if (record.paused) {
    return {
      paused: true, interval: 0, expected: '', daysLate: 0, state: 'pausado',
      label: 'Acompanhamento pausado', professional: '', professionalRole: '',
      available: '', detail: record.pausedReason || 'Sem novos agendamentos até segunda ordem',
      booked: null, outsideBooked: null, mesversario: '', decisionPending: false
    };
  }
  const realLast = careLastAttended(person);
  const realBooked = careNextBooked(person);
  /* Nas listas de demonstração (sem consultas reais) o retrato antigo ainda
     serve de ponto de partida; com base do SISS ele nunca é usado. */
  const lastEntry = realLast || (person.lastDate ? {
    id: `seed-${person.patientId || person.name}`,
    date: person.lastDate,
    professional: person.lastProfessional || '',
    specialty: '',
    typeRaw: '',
    status: 'ADMITIDO'
  } : null);
  const fallbackBooked = realBooked || (person.nextDate && person.nextDate >= TODAY ? {
    id: `seed-next-${person.patientId || person.name}`,
    date: person.nextDate,
    professional: person.nextProfessional || '',
    specialty: '',
    typeRaw: '',
    status: 'AGENDADO'
  } : null);

  if (kind === 'gestante') {
    const gestation = careGestationState(person);
    if (gestation.done) {
      return {
        interval: 0, expected: '', daysLate: 0, state: 'encerrado', label: `Parto em ${fmtDateShort(gestation.parto)}`,
        professional: '', professionalRole: '', available: '', booked: null, outsideBooked: null,
        mesversario: '', decisionPending: false,
        detail: 'Acompanhamento do pré-natal encerrado com o parto'
      };
    }
    const flow = careFlowState(person, rules, kind);
    const flowLast = flow.last || lastEntry;
    const bookedList = careBookedList(person);
    if (!flowLast && !bookedList.length && !fallbackBooked) {
      const first = careExpectedProfessional(rules, kind, 'primeira', null, 'M');
      return {
        interval: 0, expected: '', daysLate: 0, state: 'busca', label: 'Busca ativa',
        professional: first.name, professionalRole: first.role, professionalLabel: first.label,
        available: '', booked: null, outsideBooked: null, mesversario: '', decisionPending: false,
        detail: 'Sem consulta registrada'
      };
    }
    const weeksNow = gestation.weeks !== null
      ? gestation.weeks
      : (flowLast ? Math.floor((careDaysBetween(gestation.dum || flowLast.date, flowLast.date) || 0) / 7) : 0);
    const phaseId = weeksNow >= 36 ? 'semanal' : weeksNow >= 32 ? 'quinzenal' : 'mensal';
    const interval = careIntervalDays(rules, person, weeksNow);
    const base = carePregnantNext(rules, person, flowLast ? flowLast.date : '', flow.first ? flow.first.date : '');
    const engine = careApplyPosture(rules, person, kind, base, flow) || base;
    const fallbackDate = flowLast ? addDays(flowLast.date, interval) : '';
    const mesversario = engine && engine.date ? engine.date : fallbackDate;
    const bookedInfo = bookedList.map(entry => ({ entry, ...careMesversarioFit(person, entry, mesversario, rules) }));
    const fitBooked = bookedList.length
      ? (mesversario ? (bookedInfo.find(item => item.fit) || null) : { entry: bookedList[0], fit: true, reason: 'sem-regra' })
      : (fallbackBooked ? { entry: fallbackBooked, fit: true, reason: 'seed' } : null);
    const outside = bookedInfo.filter(item => !item.fit);
    const pendingRealized = flow.pending ? {
      entry: flow.pending.entry, expected: (flow.pending.expected && flow.pending.expected.date) || '', gap: flow.pending.gap, reason: 'realizada-fora'
    } : null;
    const pendingBooked = !fitBooked ? (outside.find(item => item.reason === 'fora') || null) : null;
    const pending = pendingRealized || pendingBooked;
    const expected = fitBooked ? fitBooked.entry.date : (mesversario || (fallbackBooked ? fallbackBooked.date : ''));
    let indicated;
    if (engine && engine.rule === 'mesversario') {
      const planValue = carePlanValue(rules, kind, 'mensal', 'ME');
      const role = planValue === 'ME' ? ((engine.monthIndex || 1) % 2 === 1 ? 'M' : 'E') : planValue;
      indicated = careProfessionalForRole(rules, role);
    } else {
      indicated = careExpectedProfessional(rules, kind, phaseId, lastEntry, 'M');
    }
    const slot = careSlotDate(rules, indicated.role, expected || TODAY);
    const diff = expected ? careDaysBetween(TODAY, expected) : null;
    let state = 'prazo';
    let label = 'No prazo';
    if (fitBooked) { state = 'agendada'; label = 'Consulta agendada'; }
    else if (diff !== null && diff < 0) { state = 'atrasada'; label = `Atrasada há ${Math.abs(diff)} dia${Math.abs(diff) === 1 ? '' : 's'}`; }
    else if (diff === 0) { state = 'hoje'; label = 'Prevista para hoje'; }
    else if (diff !== null && diff <= (rules.alertDays || 7)) { state = 'proxima'; label = `Em ${diff} dia${diff === 1 ? '' : 's'}`; }
    return {
      interval, expected, daysLate: diff !== null && diff < 0 ? -diff : 0, state, label,
      professional: indicated.name, professionalRole: indicated.role, professionalLabel: indicated.label,
      available: slot.date, availableName: slot.professional,
      booked: fitBooked ? fitBooked.entry : null,
      outsideBooked: outside.length ? outside[0].entry : null,
      outsideGap: outside.length ? outside[0].gap : null,
      mesversario, mesversarioRule: engine ? engine.rule : '', posture: rules.posture || 'remarcar',
      decisionPending: Boolean(pending),
      decisionEntry: pending ? pending.entry : null,
      decisionExpected: pending ? (pending.expected || mesversario) : '',
      decisionGap: pending ? pending.gap : null,
      decisionReason: pendingRealized ? 'realizada-fora' : pendingBooked ? 'agendada-fora' : '',
      detail: careAgeLabel(person, kind)
    };
  }

  if (kind === 'crianca') {
    const birth = careChildBirth(person);
    if (!birth) {
      return {
        interval: 0, expected: '', daysLate: 0, state: 'busca', label: 'Busca ativa',
        professional: '', professionalRole: '', available: '', booked: null, outsideBooked: null,
        mesversario: '', decisionPending: false,
        detail: 'Data de nascimento não informada'
      };
    }
    const flow = careFlowState(person, rules, kind);
    const flowLast = flow.last || lastEntry;
    const bookedList = careBookedList(person);
    const ageMonths = careAgeMonths(birth) ?? 0;
    const lastDate = flowLast ? flowLast.date : '';
    const milestones = CARE_MONTH_STEPS.map(month => ({
      month,
      date: careAddMonths(birth, month),
      value: carePlanValue(rules, kind, month, month <= 6 ? 'M' : 'E')
    }));
    /* Sem consulta registrada, o marco pendente é o primeiro (1º mês), não o
       mês da idade: uma criança de 10 meses sem nenhuma consulta está
       atrasada desde o 1º mês, nunca "No prazo" com expectativa no 12º mês. */
    let milestone = milestones.find(item => !lastDate || item.date > lastDate) || null;
    const base = careChildNext(rules, person, birth, lastDate, flow.first ? flow.first.date : '');
    const engine = careApplyPosture(rules, person, kind, base, flow) || base;
    if (!engine && !milestone) {
      return {
        interval: 0, expected: '', daysLate: 0, state: 'encerrado', label: 'Fora da faixa de menores de 2 anos',
        professional: '', professionalRole: '', available: '', booked: null, outsideBooked: null,
        mesversario: '', decisionPending: false,
        detail: careAgeLabel(person, kind)
      };
    }
    const mesversario = engine ? engine.date : milestone.date;
    const month = engine ? engine.month : milestone.month;
    const fallbackRole = engine ? engine.professionalRole : milestone.value;
    const bookedInfo = bookedList.map(entry => ({ entry, ...careMesversarioFit(person, entry, mesversario, rules) }));
    const fitBooked = bookedList.length
      ? (mesversario ? (bookedInfo.find(item => item.fit) || null) : { entry: bookedList[0], fit: true, reason: 'sem-regra' })
      : (fallbackBooked ? { entry: fallbackBooked, fit: true, reason: 'seed' } : null);
    const outside = bookedInfo.filter(item => !item.fit);
    const pendingRealized = flow.pending ? {
      entry: flow.pending.entry, expected: (flow.pending.expected && flow.pending.expected.date) || '', gap: flow.pending.gap, reason: 'realizada-fora'
    } : null;
    const pendingBooked = !fitBooked ? (outside.find(item => item.reason === 'fora') || null) : null;
    const pending = pendingRealized || pendingBooked;
    const expected = fitBooked ? fitBooked.entry.date : (mesversario || (fallbackBooked ? fallbackBooked.date : ''));
    const indicated = careExpectedProfessional(rules, kind, month, lastEntry, fallbackRole);
    const slot = careSlotDate(rules, indicated.role, expected || TODAY);
    const diff = careDaysBetween(TODAY, expected);
    const interval = lastDate ? Math.max(0, careDaysBetween(lastDate, expected) || 0) : 0;
    let state = !flowLast && !fitBooked ? 'busca' : 'prazo';
    let label = !flowLast && !fitBooked ? 'Busca ativa' : 'No prazo';
    if (fitBooked) { state = 'agendada'; label = 'Consulta agendada'; }
    else if (diff !== null && diff < 0) { state = 'atrasada'; label = `Atrasada há ${Math.abs(diff)} dia${Math.abs(diff) === 1 ? '' : 's'}`; }
    else if (diff === 0) { state = 'hoje'; label = 'Prevista para hoje'; }
    else if (diff !== null && diff <= (rules.alertDays || 10)) { state = 'proxima'; label = `Em ${diff} dia${diff === 1 ? '' : 's'}`; }
    return {
      interval, expected, daysLate: diff !== null && diff < 0 ? -diff : 0, state, label,
      professional: indicated.name, professionalRole: indicated.role, professionalLabel: indicated.label,
      available: slot.date, availableName: slot.professional,
      booked: fitBooked ? fitBooked.entry : null,
      outsideBooked: outside.length ? outside[0].entry : null,
      outsideGap: outside.length ? outside[0].gap : null,
      mesversario, mesversarioRule: engine ? engine.rule : '', posture: rules.posture || 'remarcar',
      decisionPending: Boolean(pending),
      decisionEntry: pending ? pending.entry : null,
      decisionExpected: pending ? (pending.expected || mesversario) : '',
      decisionGap: pending ? pending.gap : null,
      decisionReason: pendingRealized ? 'realizada-fora' : pendingBooked ? 'agendada-fora' : '',
      milestone: month,
      detail: careAgeLabel(person, kind)
    };
  }

  const interval = person.intervalDays || careIntervalDays(rules, person, 0);
  if (!lastEntry && !fallbackBooked) {
    return { interval, expected: '', daysLate: 0, state: 'busca', label: 'Busca ativa', professional: '', professionalRole: '', available: '', booked: null, outsideBooked: null, mesversario: '', decisionPending: false, detail: 'Sem consulta registrada' };
  }
  const expected = fallbackBooked ? fallbackBooked.date : addDays(lastEntry.date, interval);
  const diff = careDaysBetween(TODAY, expected);
  let state = 'prazo';
  let label = 'No prazo';
  if (fallbackBooked) { state = 'agendada'; label = 'Consulta agendada'; }
  else if (diff < 0) { state = 'atrasada'; label = `Atrasada há ${Math.abs(diff)} dia${Math.abs(diff) === 1 ? '' : 's'}`; }
  else if (diff === 0) { state = 'hoje'; label = 'Prevista para hoje'; }
  else if (diff <= (rules.alertDays || 7)) { state = 'proxima'; label = `Em ${diff} dia${diff === 1 ? '' : 's'}`; }
  return { interval, expected, daysLate: Math.max(0, -diff), state, label, professional: '', professionalRole: '', available: '', booked: fallbackBooked, outsideBooked: null, mesversario: '', decisionPending: false, detail: person.detail };
}
function careConfirmed(group) {
  const items = [];
  const kind = groupCareKind(group);
  /* Gestantes e bebês: a agenda confirmada mostra só o que ainda vai
     acontecer e só com médica ou enfermeira da equipe. Odontologia,
     nutrição, psicologia, pediatria e consultas passadas não entram. */
  const restrict = kind === 'gestante' || kind === 'crianca';
  const rules = restrict ? ensureGroupRules(group) : null;
  (group.carePeople || []).forEach(person => {
    carePersonConsults(person).forEach(entry => {
      if (entry.type === 'espontanea') return;
      if (['CANCELADO', 'FALTOU', 'NÃO REALIZADO'].includes(entry.status)) return;
      if (restrict) {
        if (!entry.date || entry.date < TODAY) return;
        const role = careProfessionalRoleOf(entry.professional, rules, `${entry.specialty || ''} ${entry.typeRaw || ''}`);
        if (role !== 'M' && role !== 'E') return;
      }
      const record = careRecord(person.patientId);
      const lastAttended = careLastAttendedRole(person, group);
      items.push({
        person, entry, event: null,
        date: entry.date,
        time: entry.start || '',
        professional: entry.professional || '',
        specialty: entry.specialty || '',
        status: entry.status,
        marked: careConsultMarked(person, entry),
        lastDate: lastAttended ? lastAttended.date : '',
        note: record.note || '',
        paused: Boolean(record.paused)
      });
    });
  });
  return items.sort((a, b) => {
    const aFuture = a.date >= TODAY ? 0 : 1;
    const bFuture = b.date >= TODAY ? 0 : 1;
    if (aFuture !== bFuture) return aFuture - bFuture;
    return aFuture === 0
      ? String(a.date + a.time).localeCompare(String(b.date + b.time))
      : String(b.date + b.time).localeCompare(String(a.date + a.time));
  });
}
function groupCareKind(group) {
  if (!group) return '';
  if (group.id === 'g1' || /gestante/i.test(group.name)) return 'gestante';
  if (group.id === 'g2' || /beb[eê]|crian/i.test(group.name)) return 'crianca';
  if (group.id === 'g3' || /domicili/i.test(group.name)) return 'domicilio';
  return '';
}
/* Quem a equipe escolheu acompanhar em cada lista de cuidado.
   Devolve null quando a lista não existe, para a tela usar a base inteira. */
function careGroupForKind(kind) {
  if (typeof GROUPS === 'undefined' || !Array.isArray(GROUPS)) return null;
  return GROUPS.find(group => groupCareKind(group) === kind) || null;
}
function careGroupPatients(kind) {
  const group = careGroupForKind(kind);
  if (!group) return null;
  return (group.carePeople || [])
    .map(person => person.patientId)
    .filter(Boolean)
    .map(id => typeof patientById === 'function' ? patientById(id) : null)
    .filter(Boolean);
}
function careAgeLabel(person, kind) {
  if (kind === 'gestante') {
    const gestation = careGestationState(person);
    if (gestation.done) return `Parto em ${fmtDateShort(gestation.parto)}`;
    if (gestation.weeks !== null) return `${gestation.weeks} semanas`;
    /* Uma DPP já passada (ou DUM antiga) não vira "não informada": a data
       continua visível na lista para a equipe perceber que precisa revisar. */
    if (gestation.dpp) return `DPP ${fmtDate(gestation.dpp)}`;
    if (gestation.dum) return `DUM ${fmtDate(gestation.dum)}`;
    return 'DUM/DPP não informadas';
  }
  if (kind === 'crianca') {
    const birth = careChildBirth(person);
    if (!birth) return 'Nascimento não informado';
    const months = careAgeMonths(birth) ?? 0;
    if (months < 1) return 'Recém-nascido';
    if (months < 24) return `${months} ${months === 1 ? 'mês' : 'meses'}`;
    const years = Math.floor(months / 12);
    const rest = months % 12;
    return `${years} ano${years === 1 ? '' : 's'}${rest ? ` e ${rest} ${rest === 1 ? 'mês' : 'meses'}` : ''}`;
  }
  return '';
}
function careStatusTone(stateName) {
  if (stateName === 'atrasada') return 'clay';
  if (stateName === 'busca') return 'red';
  if (stateName === 'hoje' || stateName === 'proxima') return 'amber';
  if (stateName === 'agendada') return 'blue';
  if (stateName === 'pausado' || stateName === 'encerrado') return 'gray';
  return 'green';
}
function groupCareSummary(group) {
  const kind = groupCareKind(group);
  const people = (group.carePeople || []).map(person => ({ person, ...careExpectation(group, person) }));
  const late = people.filter(item => item.state === 'atrasada').length;
  const search = people.filter(item => item.state === 'busca').length;
  const next = people.filter(item => item.state === 'proxima' || item.state === 'hoje').length;
  return {
    kind,
    people,
    late,
    search,
    next,
    decisions: people.filter(item => item.decisionPending).length,
    paused: people.filter(item => item.state === 'pausado').length,
    confirmed: careConfirmed(group),
    onTime: people.filter(item => item.state === 'prazo' || item.state === 'agendada').length
  };
}

/* Preferências das listas de cuidado: regras por grupo e a ficha de cada
   pessoa são gravadas no computador e reaplicadas depois da base carregar. */
function carePersonBase(patient, kind) {
  return {
    name: patient.name,
    patientId: patient.id,
    lastDate: '',
    lastStatus: 'sem consulta',
    lastProfessional: '—',
    nextDate: '',
    nextProfessional: '—',
    intervalDays: kind === 'crianca' ? 30 : kind === 'domicilio' ? 7 : 28,
    complexity: '',
    detail: `Cadastro ${patient.cadastro} • ${patient.team || 'sem equipe'}`
  };
}
function applyCarePrefs() {
  if (!Array.isArray(GROUPS) || !GROUPS.length) return;
  const real = typeof LARGE_BASE_META !== 'undefined' && LARGE_BASE_META.total > 0;
  GROUPS.forEach(group => {
    const saved = state.careGroups && state.careGroups[group.id];
    if (saved && saved.rules) group.rules = saved.rules;
    const kind = groupCareKind(group);
    if (saved && Array.isArray(saved.memberIds) && real && kind) {
      /* Preferências antigas também passam pelas regras fortes e pela área
         da planilha: homem em Gestantes, pessoa com 2+ anos em Bebês ou
         alguém de outra área não volta para a lista. */
      const area = currentTerritoryArea();
      const ids = saved.memberIds.filter(id => {
        const patient = typeof patientById === 'function' ? patientById(id) : null;
        return Boolean(patient) && groupCareSavedPatientAllowed(patient, kind, area);
      });
      group.memberIds = ids;
      group.memberNames = ids.map(id => patientById(id).name);
      group.participants = ids.length;
      const previous = new Map((group.carePeople || []).filter(item => item.patientId).map(item => [item.patientId, item]));
      group.carePeople = ids.map(id => previous.get(id) || carePersonBase(patientById(id), kind));
    }
    if (kind) ensureGroupRules(group);
  });
}
function careGroupsRemember() {
  if (!state.careGroups || typeof state.careGroups !== 'object') state.careGroups = {};
  GROUPS.forEach(group => {
    if (!groupCareKind(group)) return;
    ensureGroupRules(group);
    state.careGroups[group.id] = {
      rules: group.rules,
      memberIds: (group.memberIds || []).slice()
    };
  });
}


CAMPAIGNS.push(
  {
    id: 'c1', title: 'Lembrete de consulta', status: 'enviado', channel: 'WhatsApp',
    audience: 'Consultas de 25/11', recipients: 20, sent: 18, responses: 11,
    template: 'Consulta agendada', detail: 'Enviado hoje às 08h00', progress: 90
  },
  {
    id: 'c2', title: 'Exames pendentes', status: 'agendado', channel: 'WhatsApp',
    audience: 'Pessoas com exames pendentes', recipients: 6, sent: 0, responses: 0,
    template: 'Lembrete de exame', detail: 'Agendado para 25/11 às 09h00', progress: 0
  },
  {
    id: 'c3', title: 'Grupo de gestantes', status: 'enviado', channel: 'WhatsApp',
    audience: 'Participantes do grupo', recipients: 12, sent: 12, responses: 9,
    template: 'Aviso de grupo', detail: 'Enviado em 22/11 às 10h00', progress: 100
  },
  {
    id: 'c4', title: 'Busca ativa de faltas', status: 'enviando', channel: 'WhatsApp',
    audience: 'Faltas registradas hoje', recipients: 3, sent: 2, responses: 0,
    template: 'Falta', detail: 'Em andamento • 2 de 3 enviados', progress: 66
  },
  {
    id: 'c5', title: 'Aviso de feriado — 8 de dezembro', status: 'rascunho', channel: 'WhatsApp',
    audience: 'Todos os cadastros', recipients: 0, sent: 0, responses: 0,
    template: 'Aviso geral', detail: 'Rascunho • revisar antes de agendar', progress: 0
  },
  {
    id: 'c6', title: 'Vacinação infantil', status: 'enviando', channel: 'WhatsApp',
    audience: 'Crianças de 0 a 5 anos', recipients: 120, sent: 42, responses: 18,
    template: 'Aviso geral', detail: 'Em andamento • 42 de 120 enviados', progress: 35
  }
);

TEMPLATES.push(
  {
    id: 'tpl1', title: 'Consulta agendada', tag: 'Consulta',
    text: 'Olá, {nome}! Sua consulta com {profissional} está marcada para {data} às {hora}, em {local}. Responda SIM para confirmar.',
    variables: ['{nome}', '{profissional}', '{data}', '{hora}', '{local}']
  },
  {
    id: 'tpl2', title: 'Lembrete de exame', tag: 'Exame',
    text: 'Olá, {nome}! Lembrete do seu exame em {local}, no dia {data} às {hora}. É importante estar em jejum. Qualquer dúvida, fale com a equipe.',
    variables: ['{nome}', '{local}', '{data}', '{hora}']
  },
  {
    id: 'tpl3', title: 'Falta e busca ativa', tag: 'Busca ativa',
    text: 'Olá, {nome}. Sentimos sua falta na consulta de {data}. Podemos remarcar? Responda esta mensagem ou ligue para a unidade.',
    variables: ['{nome}', '{data}']
  },
  {
    id: 'tpl4', title: 'Reagendamento', tag: 'Agenda',
    text: 'Olá, {nome}! Sua consulta foi remarcada para {data} às {hora}, com {profissional}. Responda SIM para confirmar o novo horário.',
    variables: ['{nome}', '{data}', '{hora}', '{profissional}']
  },
  {
    id: 'tpl5', title: 'Boas-vindas gestante', tag: 'Pré-natal',
    text: 'Olá, {nome}! Que alegria ter você no pré-natal da nossa equipe. Sua primeira consulta é em {data} às {hora}. Traga seus exames, se tiver.',
    variables: ['{nome}', '{data}', '{hora}']
  },
  {
    id: 'tpl6', title: 'Aviso de grupo', tag: 'Grupo',
    text: 'Olá, {nome}! Nosso encontro de {grupo} será em {data} às {hora}, em {local}. Sua presença é muito importante. Vai poder participar?',
    variables: ['{nome}', '{grupo}', '{data}', '{hora}', '{local}']
  }
);

RULES.push(
  { id: 'rule1', title: 'Lembrete 24h antes', description: 'Envia lembrete automático um dia antes de consultas e exames.', on: true, channel: 'WhatsApp' },
  { id: 'rule2', title: 'Confirmação de presença', description: 'Pede confirmação e registra a resposta na agenda e na ficha.', on: true, channel: 'WhatsApp' },
  { id: 'rule3', title: 'Falta e cancelamento', description: 'Dispara busca ativa quando a pessoa falta ou cancela.', on: true, channel: 'WhatsApp' },
  { id: 'rule4', title: 'Aviso de encontro de grupo', description: 'Lembra os participantes um dia antes de cada encontro.', on: true, channel: 'WhatsApp' },
  { id: 'rule5', title: 'Aniversariantes do mês', description: 'Envia mensagem de carinho no primeiro dia útil do mês.', on: false, channel: 'WhatsApp' },
  { id: 'rule6', title: 'Reengajamento após 30 dias', description: 'Retoma contato com pessoas sem atendimento há mais de 30 dias.', on: false, channel: 'WhatsApp' }
);

/* Com a base real, nenhuma automação de exemplo fica ligada: o Jaci não
   inventa lembretes nem confirmações. Sem base, o retrato de demonstração volta. */
const RULES_DEMO_SNAPSHOT = JSON.parse(JSON.stringify(RULES));
function syncCommsToRealBase() {
  RULES.length = 0;
}
function restoreDemoComms() {
  RULES.length = 0;
  JSON.parse(JSON.stringify(RULES_DEMO_SNAPSHOT)).forEach(rule => RULES.push(rule));
}

THREADS.push(
  {
    id: 'th1', name: 'Maria Aparecida dos Santos', patientId: 'p1', channel: 'WhatsApp', unread: 1,
    preview: 'Bom dia! Estarei em casa, sim. Obrigada.', time: '08h12',
    messages: [
      { from: 'me', text: 'Bom dia, dona Maria! Passando para confirmar a visita de hoje às 09h30.', time: '07h50' },
      { from: 'patient', text: 'Bom dia! Estarei em casa, sim. Obrigada.', time: '08h12' },
      { from: 'me', text: 'Perfeito. Até já!', time: '08h13' }
    ]
  },
  {
    id: 'th2', name: 'Ana Beatriz Oliveira', patientId: 'p3', channel: 'WhatsApp', unread: 0,
    preview: 'Consigo sim! Obrigada.', time: '09h22',
    messages: [
      { from: 'me', text: 'Olá, Ana! Sua consulta de pré-natal está marcada para quinta-feira, 26/11, às 14h.', time: '09h05' },
      { from: 'me', text: 'Você consegue comparecer? Responda SIM para confirmar.', time: '09h05' },
      { from: 'patient', text: 'Consigo sim! Obrigada.', time: '09h22' }
    ]
  },
  {
    id: 'th3', name: 'Grupo Gestantes', groupId: 'g1', channel: 'WhatsApp', unread: 3,
    preview: 'Larissa: Posso levar minha mãe?', time: '08h14',
    messages: [
      { from: 'me', author: 'Paula', text: 'Bom dia, meninas! O encontro de amanhã é sobre amamentação, às 13h30.', time: 'ontem, 16h20' },
      { from: 'patient', author: 'Camila', text: 'Vou levar meu bebê!', time: 'ontem, 17h02' },
      { from: 'patient', author: 'Larissa', text: 'Posso levar minha mãe?', time: 'hoje, 08h14' }
    ]
  },
  {
    id: 'th4', name: 'José Carlos Ferreira', patientId: 'p2', channel: 'WhatsApp', unread: 2,
    preview: 'Estou com dificuldade para andar por causa da perna.', time: '14h03',
    messages: [
      { from: 'patient', text: 'Boa tarde, não consegui ir na consulta de sexta.', time: 'ontem, 14h02' },
      { from: 'patient', text: 'Estou com dificuldade para andar por causa da perna.', time: 'ontem, 14h03' }
    ]
  },
  {
    id: 'th5', name: 'Maria de Lurdes Martins', patientId: 'p5', channel: 'WhatsApp', unread: 0,
    preview: 'Obrigada, estou em casa.', time: 'ontem, 18h10',
    messages: [
      { from: 'me', text: 'Dona Lurdes, o curativo de hoje está confirmado às 11h.', time: 'ontem, 17h55' },
      { from: 'patient', text: 'Obrigada, estou em casa.', time: 'ontem, 18h10' }
    ]
  }
);


/* ============================================================
   Ligação com a base real
   ============================================================ */

/* Retrato dos grupos e conversas de demonstração. A base real usa listas
   montadas a partir dos cadastros; se o arquivo real não existir, o Jaci
   volta a este retrato. */
const GROUPS_DEMO_SNAPSHOT = JSON.parse(JSON.stringify(GROUPS));
const THREADS_DEMO_SNAPSHOT = JSON.parse(JSON.stringify(THREADS));

function patientAgeYears(birth) {
  if (!birth) return null;
  const date = new Date(String(birth).slice(0, 10) + 'T00:00:00');
  if (Number.isNaN(date.getTime())) return null;
  const today = new Date(TODAY + 'T00:00:00');
  let age = today.getFullYear() - date.getFullYear();
  const beforeBirthday = today.getMonth() < date.getMonth() ||
    (today.getMonth() === date.getMonth() && today.getDate() < date.getDate());
  if (beforeBirthday) age -= 1;
  return age;
}

/* Sexo gravado nos relatórios do SISS (M/F). Vazio significa não informado. */
function patientSexCode(patient) {
  const raw = String((patient && (patient.sex || patient.sexo)) || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\.$/, '');
  if (['m', 'masc', 'masculino'].includes(raw)) return 'M';
  if (['f', 'fem', 'feminino'].includes(raw)) return 'F';
  return '';
}

/* Área do profissional que abriu o Jaci, tirada só da planilha do território.
   Sem nome/área reconhecidos na planilha, devolve vazio: os grupos ficam sem
   participantes em vez de usar o nome de equipe do SISS. */
function currentTerritoryArea() {
  if (typeof TERRITORY === 'undefined' || !Array.isArray(TERRITORY) || !TERRITORY.length) return '';
  const identity = typeof state !== 'undefined' && state ? state.identity : null;
  const valid = area => Boolean(area) && (typeof isTerritoryArea !== 'function' || isTerritoryArea(area));
  const name = String((identity && identity.name) || '').trim();
  if (name && typeof territoryAssignmentFor === 'function') {
    const assignment = territoryAssignmentFor(name);
    if (assignment && valid(assignment.area)) return String(assignment.area).trim();
  }
  const team = String((identity && identity.team) || '').trim();
  if (team && valid(team)) return team;
  return '';
}
function patientInGroupArea(patient, area) {
  if (!patient) return false;
  const scope = area === undefined ? currentTerritoryArea() : String(area || '').trim();
  if (!scope) return false;
  const patientArea = typeof patientAreaLabel === 'function'
    ? patientAreaLabel(patient)
    : String(patient.territoryArea || '').trim();
  return Boolean(patientArea) && patientArea === scope;
}
function groupCarePatientAllowed(patient, kind, area) {
  if (!patientInGroupArea(patient, area)) return false;
  if (kind === 'gestante') return patientSexCode(patient) === 'F';
  if (kind === 'crianca') {
    const age = patientAgeYears(patient.birth);
    return age !== null && age < 2;
  }
  return true;
}
/* Listas salvas por versões antigas podem guardar mulheres que não estão
   mais marcadas como gestantes na base atual. Ao restaurar a lista, a
   condição da base vale junto com sexo/área; a pessoa não volta só porque
   o id ficou guardado no computador. */
function groupCareSavedPatientAllowed(patient, kind, area) {
  if (!groupCarePatientAllowed(patient, kind, area)) return false;
  if (kind === 'gestante') return Boolean(patient && (patient.conditions || []).includes('gestante'));
  return true;
}

function realBaseCriteria() {
  const tagList = patient => (patient.tags || []).map(tag => Array.isArray(tag) ? tag[0] : tag);
  const hasCondition = (patient, name) => (patient.conditions || []).includes(name);
  return {
    /* Gestantes: só sexo feminino informado. Masculino e sexo desconhecido
       ficam fora para a lista nunca misturar homens. */
    g1: patient => hasCondition(patient, 'gestante') && patientSexCode(patient) === 'F',
    /* Bebês: de 0 a 1 ano completo (menos de 2 anos). */
    g2: patient => hasCondition(patient, 'infantil') && patientAgeYears(patient.birth) !== null && patientAgeYears(patient.birth) < 2,
    g3: patient => hasCondition(patient, 'domiciliado'),
    g4: patient => hasCondition(patient, 'mental'),
    g5: patient => { const tags = tagList(patient); return tags.includes('Hipertensão') || tags.includes('Diabetes'); },
    g6: patient => hasCondition(patient, 'cronico') && (patientAgeYears(patient.birth) || 0) >= 60
  };
}

function syncGroupsToRealBase() {
  if (typeof LARGE_BASE_META === 'undefined') return;
  if (!LARGE_BASE_META.total || !PATIENTS.length) {
    /* Pacote sem base importada: listas ficam vazias, sem contagens inventadas. */
    GROUPS.forEach(group => {
      group.memberIds = [];
      group.memberNames = [];
      group.participants = 0;
      group.carePeople = [];
      group.attendance = {};
      if (Array.isArray(group.messages)) {
        group.messages = group.messages.filter(message => !message.author || TEAM.some(member => member.name === message.author) || /equipe/i.test(String(message.author)));
      }
    });
    THREADS.length = 0;
    return;
  }
  const criteria = realBaseCriteria();
  const area = currentTerritoryArea();
  /* Grupos por equipe/área: só entram pessoas da área do profissional na
     planilha do território. Sem área válida, nenhum grupo recebe pessoas. */
  GROUPS.forEach(group => {
    const test = criteria[group.id];
    if (!test) return;
    const members = area ? PATIENTS.filter(patient => patientInGroupArea(patient, area) && test(patient)) : [];
    group.memberIds = members.map(patient => patient.id);
    group.memberNames = members.map(patient => patient.name);
    group.participants = members.length;
    const kind = typeof groupCareKind === 'function' ? groupCareKind(group) : '';
    if (kind) {
      const previous = new Map((group.carePeople || []).filter(item => item.patientId).map(item => [item.patientId, item]));
      group.carePeople = members.map(patient => previous.get(patient.id) || carePersonBase(patient, kind));
    }
    /* Conversas: some com autores inventados; fica só o que a equipe escreveu. */
    if (Array.isArray(group.messages)) {
      group.messages = group.messages.filter(message => !message.author || TEAM.some(member => member.name === message.author) || /equipe/i.test(String(message.author)));
    }
  });
  /* Conversas: só ficam as que apontam para uma pessoa da base real. As
     conversas de exemplo (com nomes inventados) saem de cena. */
  const realThreads = THREADS.filter(thread => thread.patientId && patientById(thread.patientId));
  realThreads.forEach(thread => { thread.name = patientById(thread.patientId).name; });
  THREADS.length = 0;
  realThreads.forEach(thread => THREADS.push(thread));
}

/* Depois que o território ou a identidade muda, refaz os grupos da área. */
function applyGroupTerritoryScope() {
  if (typeof LARGE_BASE_META === 'undefined' || !LARGE_BASE_META || !(Number(LARGE_BASE_META.total) > 0)) return;
  const area = currentTerritoryArea();
  GROUPS.forEach(group => {
    const kind = typeof groupCareKind === 'function' ? groupCareKind(group) : '';
    const ids = (group.memberIds || []).filter(id => {
      const patient = typeof patientById === 'function' ? patientById(id) : null;
      if (!patient) return false;
      return kind ? groupCareSavedPatientAllowed(patient, kind, area) : patientInGroupArea(patient, area);
    });
    const previous = new Map((group.carePeople || []).filter(item => item.patientId).map(item => [item.patientId, item]));
    group.memberIds = ids;
    group.memberNames = ids.map(id => patientById(id).name);
    group.participants = ids.length;
    if (kind) group.carePeople = ids.map(id => previous.get(id) || carePersonBase(patientById(id), kind));
  });
}
function refreshGroupsForTerritory() {
  if (typeof LARGE_BASE_META === 'undefined' || !LARGE_BASE_META || !(Number(LARGE_BASE_META.total) > 0)) return;
  if (typeof state !== 'undefined' && state && (state.dataMode === 'empty' || state.dataMode === 'demo')) return;
  syncGroupsToRealBase();
  applyCarePrefs();
  applyGroupTerritoryScope();
}

function restoreDemoGroups() {
  GROUPS.length = 0;
  JSON.parse(JSON.stringify(GROUPS_DEMO_SNAPSHOT)).forEach(group => GROUPS.push(group));
  THREADS.length = 0;
  JSON.parse(JSON.stringify(THREADS_DEMO_SNAPSHOT)).forEach(thread => THREADS.push(thread));
}

/* Campanhas de exemplo: saem de cena quando há base do SISS.
   Sem base, os números de envio não existem e não devem ser inventados. */
const CAMPAIGNS_DEMO_SNAPSHOT = JSON.parse(JSON.stringify(CAMPAIGNS));
function syncCampaignsToRealBase() {
  CAMPAIGNS.length = 0;
}
function restoreDemoCampaigns() {
  CAMPAIGNS.length = 0;
  JSON.parse(JSON.stringify(CAMPAIGNS_DEMO_SNAPSHOT)).forEach(campaign => CAMPAIGNS.push(campaign));
}
