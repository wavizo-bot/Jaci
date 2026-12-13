'use strict';

/* ============================================================
   Programações de WhatsApp

   A programação é montada em quatro perguntas simples:
   1. o que acontece (consulta, falta, grupo, guia, cadastro...);
   2. quando avisar (só faz sentido para eventos futuros);
   3. quem recebe (território, fila, grupo, idade, sexo, condição);
   4. o que a pessoa lê.

   O motor confere as programações a cada minuto. Faltas só são
   avisadas depois do horário e somente se não houve atendimento no
   mesmo dia; cancelamentos usam a nova consulta quando ela existe.
   ============================================================ */

const WA_RULE_EVENTS = [
  {
    id: 'consultas', group: 'agenda', title: 'Consulta marcada',
    hint: 'Lembrete antes da consulta, no dia ou assim que o agendamento aparecer.',
    icon: 'calendar', tone: 'green'
  },
  {
    id: 'faltas', group: 'agenda', title: 'Faltou à consulta',
    hint: 'Avisa depois do horário, só se a pessoa não tiver sido atendida.',
    icon: 'clock', tone: 'clay'
  },
  {
    id: 'cancelamentos', group: 'agenda', title: 'Consulta cancelada',
    hint: 'Avisa quando o cancelamento for registrado; pode incluir a nova data.',
    icon: 'alert-circle', tone: 'amber'
  },
  {
    id: 'grupos', group: 'grupos', title: 'Encontro de grupo',
    hint: 'Avisa os participantes antes da próxima data do grupo.',
    icon: 'users', tone: 'teal'
  },
  {
    id: 'grupos-siss', group: 'grupos', title: 'Falta no grupo',
    hint: 'Envia o resumo das faltas do encontro para a equipe.',
    icon: 'user', tone: 'purple'
  },
  {
    id: 'guias-pendentes', group: 'guias', title: 'Guia pendente',
    hint: 'Avisa sobre a guia que ainda está com a equipe.',
    icon: 'file-text', tone: 'blue'
  },
  {
    id: 'guias-entregues', group: 'guias', title: 'Guia entregue',
    hint: 'Lembra o exame de quem já recebeu a guia.',
    icon: 'check-circle', tone: 'green'
  },
  {
    id: 'cadastros', group: 'base', title: 'Cadastro mudou',
    hint: 'Envia um resumo das alterações dentro do território escolhido.',
    icon: 'database', tone: 'amber'
  },
  {
    id: 'avulsa', group: 'campanha', title: 'Campanha',
    hint: 'Uma mensagem para um público escolhido, sem depender de evento.',
    icon: 'megaphone', tone: 'clay'
  }
];

const WA_RULE_GROUPS = [
  { id: 'agenda', title: 'Agenda e consultas', description: 'Lembretes, faltas e cancelamentos da Minha agenda e do SISS.' },
  { id: 'grupos', title: 'Grupos e encontros', description: 'Datas dos grupos do Jaci e faltas informadas pelo SISS.' },
  { id: 'guias', title: 'Guias de exames', description: 'Guias com a equipe e exames de quem já recebeu a guia.' },
  { id: 'base', title: 'Cadastros', description: 'O que muda nas fichas que já estão na base deste computador.' },
  { id: 'campanha', title: 'Campanhas', description: 'Mensagens pontuais para um público escolhido.' }
];

const WA_RULE_TYPE_META = (() => {
  const map = {};
  WA_RULE_EVENTS.forEach(event => {
    map[event.id] = Object.assign({ category: event.group }, event, { label: event.title });
  });
  return map;
})();

const WA_RULE_TEXT = {
  consultas: 'Olá, {primeiro}! Sua consulta está marcada para {data} às {hora} na {unidade}. Se não puder comparecer, avise a equipe.',
  faltas: 'Olá, {primeiro}! Não conseguimos confirmar seu atendimento de {data}. Se você chegou a ser atendido, desconsidere. Se não, responda com o melhor dia e horário para remarcarmos.',
  cancelamentos: 'Olá, {primeiro}! Sua consulta de {data} foi cancelada. Fale com a equipe para remarcar.',
  grupos: 'Olá! Nosso encontro do grupo {grupo} acontece em {data} às {hora}. Sua presença é importante!',
  'grupos-siss': 'Atenção: no grupo {grupo} do dia {data}, faltaram {faltantes}.',
  'guias-pendentes': 'Olá, {primeiro}! Sobre seu exame {exame} em {data} às {hora} ({local_exame}): a equipe precisa falar com você sobre a guia.',
  'guias-entregues': 'Olá, {primeiro}! Lembrete do exame {exame} em {data} às {hora} em {local_exame}. Leve a guia que você recebeu.',
  cadastros: 'Resumo de cadastros do Jaci\n{evento}\n{detalhes}',
  avulsa: 'Olá, {primeiro}! Aqui é a equipe de saúde da {unidade}. Temos um recado importante para você.'
};

/* Tipos em que o aviso acontece depois do evento. Neles não existe
   "intervalo mínimo antes": isso só faz sentido para consultas, guias
   e encontros que ainda vão acontecer. */
const WA_RULE_PAST_TYPES = ['faltas', 'cancelamentos', 'grupos-siss', 'cadastros'];
const WA_RULE_FUTURE_TYPES = ['consultas', 'grupos', 'guias-pendentes', 'guias-entregues'];
const WA_RULE_AGENDA_TYPES = ['consultas', 'faltas', 'cancelamentos'];

function waRulesEnsure() {
  const wa = waEnsureState();
  if (!Array.isArray(wa.rules)) wa.rules = [];
  if (!wa.ruleSent || typeof wa.ruleSent !== 'object') wa.ruleSent = {};
  if (!wa.ruleBaseline || typeof wa.ruleBaseline !== 'object') wa.ruleBaseline = {};
  if (!wa.ruleLast || typeof wa.ruleLast !== 'object') wa.ruleLast = {};
  if (!wa.cadastroSnapshot || typeof wa.cadastroSnapshot !== 'object') wa.cadastroSnapshot = null;
  if (!Array.isArray(wa.cadastroPending)) wa.cadastroPending = [];
  /* O formato antigo da conferência podia marcar cadastro novo como
     alterado e não guardava a versão. Ao atualizar, recomeça a referência
     sem enviar avisos retroativos da base inteira. */
  if (wa.cadastroSnapshot && wa.cadastroSnapshot.v !== 2) {
    wa.cadastroSnapshot = null;
    wa.cadastroPending = [];
  }
  /* "Cadastro mudou" trabalha só com ficha que já existia e teve um dado
     alterado. Entradas e saídas antigas na fila não entram no resumo. */
  if (wa.cadastroPending.some(event => !event || event.kind !== 'alterado')) {
    wa.cadastroPending = wa.cadastroPending.filter(event => event && event.kind === 'alterado');
  }
  if (typeof wa.ruleRunning !== 'boolean') wa.ruleRunning = false;
  if (typeof wa.ui !== 'object') wa.ui = {};
  if (typeof wa.ui.rulesFilter !== 'string') wa.ui.rulesFilter = '';
  if (typeof wa.ui.rulesStatus !== 'string') wa.ui.rulesStatus = 'todas';
  /* Regras criadas antes desta versão ganham os campos novos sem perder
     o que já estava configurado. */
  wa.rules.forEach(rule => {
    if (!rule || typeof rule !== 'object') return;
    if (!rule.source) rule.source = 'ambas';
    if (!rule.scope || typeof rule.scope !== 'object') rule.scope = { mode: 'all', value: '' };
    if (typeof rule.scope.mode !== 'string') rule.scope.mode = 'all';
    /* "Toda a unidade" e "Todo o território" sempre significaram o mesmo
       conjunto: todas as pessoas da base local. A opção duplicada saiu do
       formulário e as programações antigas são normalizadas aqui. */
    if (rule.scope.mode === 'unit') rule.scope.mode = 'all';
    if (typeof rule.scope.value !== 'string') rule.scope.value = '';
    if (!Array.isArray(rule.daysBefore)) rule.daysBefore = [];
    if (rule.minAge == null) rule.minAge = '';
    if (rule.maxAge == null) rule.maxAge = '';
    if (rule.sex == null) rule.sex = '';
    if (rule.condition == null) rule.condition = '';
    if (rule.startAt == null) rule.startAt = '';
    if (rule.minHoursBetween == null) rule.minHoursBetween = 24;
    if (rule.minHoursBefore == null) {
      rule.minHoursBefore = WA_RULE_FUTURE_TYPES.includes(rule.type) ? 2 : 0;
    }
  });
  return wa;
}

function waRuleTypeLabel(type) {
  return WA_RULE_TYPE_META[type] ? WA_RULE_TYPE_META[type].label : type;
}

function waRuleScopeLabel(rule) {
  const scope = rule.scope || { mode: 'all' };
  if (scope.mode === 'area') return scope.value ? `Área ${scope.value}` : 'Área do território';
  if (scope.mode === 'microarea') return scope.value ? `Microárea ${scope.value}` : 'Microárea';
  if (scope.mode === 'queue') {
    const queue = typeof apQueueById === 'function' ? apQueueById(scope.value) : null;
    return queue ? `Fila ${queue.name}` : 'Fila da Minha agenda';
  }
  if (scope.mode === 'group') {
    const group = typeof groupById === 'function' ? groupById(scope.value) : null;
    return group ? `Grupo ${group.name}` : 'Grupo do Jaci';
  }
  if (scope.mode === 'unit') {
    const unit = state.integrations && state.integrations.siss ? state.integrations.siss.unit : '';
    return unit ? `Unidade ${unit}` : 'Unidade inteira';
  }
  return 'Toda a unidade';
}

/* A fila da Minha agenda é uma informação da pessoa, não do evento.
   Quando o cadastro da base é a referência, procura a pessoa da fila
   pelo vínculo (sourceId) ou pelo nome. */
function waRuleQueueIdFor(patient, event) {
  if (event && event.queueId) return event.queueId;
  if (!patient) return '';
  if (patient.queueId) return patient.queueId;
  if (typeof AP === 'undefined' || !Array.isArray(AP.patients)) return '';
  const bySource = patient.id
    ? AP.patients.find(item => item.sourceId === patient.id)
    : null;
  const byName = bySource || AP.patients.find(item => normalize(item.name || '') === normalize(patient.name || ''));
  return byName && byName.queueId ? byName.queueId : '';
}

function waRuleScopeMatch(rule, patient, event) {
  if (!patient) return false;
  const scope = rule.scope || { mode: 'all' };
  if (scope.mode === 'area') {
    const value = normalize(scope.value || '');
    if (value && normalize(patient.territoryArea || patient.team || '') !== value) return false;
  } else if (scope.mode === 'microarea') {
    const value = normalize(scope.value || '');
    if (value && normalize(patient.microarea || '') !== value) return false;
  } else if (scope.mode === 'queue') {
    if (scope.value && waRuleQueueIdFor(patient, event) !== scope.value) return false;
  } else if (scope.mode === 'group') {
    const group = typeof groupById === 'function' ? groupById(scope.value) : null;
    if (!group) return false;
    if (!(group.memberIds || []).includes(patient.id)) return false;
  }

  const minAge = Number(rule.minAge);
  const maxAge = Number(rule.maxAge);
  if (rule.minAge !== '' && Number.isFinite(minAge)) {
    if (!patient.birth || ageYears(patient.birth) < minAge) return false;
  }
  if (rule.maxAge !== '' && Number.isFinite(maxAge)) {
    if (!patient.birth || ageYears(patient.birth) > maxAge) return false;
  }
  if (rule.sex) {
    const value = normalize(patient.sex || patient.sexo || '');
    if (!value) return false;
    if (!value.startsWith(normalize(rule.sex).charAt(0))) return false;
  }
  if (rule.condition && !waMatchesCondition(patient, rule.condition)) return false;
  return true;
}

function waRuleSourceLabel(rule) {
  if (!WA_RULE_AGENDA_TYPES.includes(rule.type)) return '';
  if (rule.source === 'siss') return 'Só agenda do SISS';
  if (rule.source === 'propria') return 'Só Minha agenda';
  return 'Minha agenda + SISS';
}

function waRuleDaysLabel(rule) {
  const days = Array.isArray(rule.daysBefore)
    ? rule.daysBefore.map(Number).filter(n => Number.isFinite(n) && n > 0).sort((a, b) => b - a)
    : [];
  return days.map(n => `${n} dia${n === 1 ? '' : 's'} antes`).join(' · ');
}

function waRuleWhenSummary(rule) {
  const type = rule.type;
  if (type === 'faltas') {
    return `${Number(rule.waitHours) || 12} h depois do horário, se não foi atendido`;
  }
  if (type === 'cancelamentos') {
    const base = 'Quando a consulta for cancelada';
    return rule.onlyWithReplacement ? `${base}, só com nova data marcada` : base;
  }
  if (type === 'grupos-siss') return 'Quando o SISS registrar falta no encontro';
  if (type === 'cadastros') return 'Quando a base de cadastros mudar';
  if (type === 'avulsa') {
    if (rule.startAt) return `A partir de ${fmtStamp(rule.startAt)}`;
    return 'Envio único para o público escolhido';
  }
  const pieces = [];
  if (rule.onDiscover) pieces.push(type === 'grupos' ? 'Assim que a data aparecer' : 'Assim que entrar no Jaci');
  const days = waRuleDaysLabel(rule);
  if (days) pieces.push(days);
  if (rule.onDay) pieces.push('No dia');
  return pieces.length ? pieces.join(' · ') : 'Sem gatilho definido';
}

function waRuleIntervalsSummary(rule) {
  const pieces = [];
  if (Number(rule.minHoursBetween) > 0) pieces.push(`${Number(rule.minHoursBetween)} h entre mensagens`);
  if (Number(rule.minHoursBefore) > 0 && WA_RULE_FUTURE_TYPES.includes(rule.type)) {
    pieces.push(`${Number(rule.minHoursBefore)} h antes do evento`);
  }
  return pieces.length ? pieces.join(' · ') : 'sem intervalo mínimo';
}

function waRuleAccountLabel(rule) {
  if (!rule.account || rule.account === 'auto') return 'automática (mais cota livre)';
  return `${waContaLabel(rule.account)}${rule.fallback === false ? ' (sem trocar de conta)' : ' (troca se a cota acabar)'}`;
}

/* Resumo do público para os cartões e para o formulário. */
function waRuleAudienceChips(rule) {
  const chips = [];
  if (rule.type === 'grupos') {
    const group = rule.groupId && typeof groupById === 'function' ? groupById(rule.groupId) : null;
    chips.push(group ? `Grupo ${group.name}` : 'Todos os grupos');
  } else if (rule.type === 'grupos-siss') {
    const group = rule.groupId && typeof groupById === 'function' ? groupById(rule.groupId) : null;
    chips.push(group ? `Faltas do grupo ${group.name}` : 'Faltas de todos os grupos');
  } else if (rule.type === 'cadastros') {
    chips.push(waRuleScopeLabel(rule));
    chips.push('Resumo para a equipe');
  } else {
    chips.push(waRuleScopeLabel(rule));
    const source = waRuleSourceLabel(rule);
    if (source) chips.push(source);
  }
  if (rule.minAge !== '' || rule.maxAge !== '') {
    const min = rule.minAge !== '' ? `${rule.minAge}` : '0';
    const max = rule.maxAge !== '' ? `${rule.maxAge}` : 'sem limite';
    chips.push(`${min} a ${max} anos`);
  }
  if (rule.sex) chips.push(String(rule.sex).toUpperCase() === 'F' ? 'Feminino' : 'Masculino');
  if (rule.condition) chips.push(rule.condition);
  return chips;
}

/* Quantas pessoas cadastradas cabem no público. Não conta eventos:
   serve para a pessoa perceber o alcance antes de salvar. */
function waRuleAudienceCount(rule) {
  const patients = typeof PATIENTS !== 'undefined' ? PATIENTS : [];
  /* Encontro e falta no grupo não usam território: o público vem do
     próprio grupo. O "Cadastro mudou" usa o território para filtrar as
     mudanças que entram no resumo. */
  const semTerritorio = ['grupos', 'grupos-siss'].includes(rule.type);
  const effective = semTerritorio ? Object.assign({}, rule, { scope: { mode: 'all', value: '' } }) : rule;
  let total = 0;
  let comTelefone = 0;
  const vistos = new Set();
  /* Nos encontros, o público são os participantes do grupo escolhido. */
  let groupMembers = null;
  if (rule.type === 'grupos' && typeof GROUPS !== 'undefined') {
    const groups = rule.groupId ? GROUPS.filter(group => group.id === rule.groupId) : GROUPS;
    groupMembers = new Set();
    groups.forEach(group => (group.memberIds || []).forEach(id => groupMembers.add(id)));
  }
  patients.forEach(patient => {
    if (groupMembers && !groupMembers.has(patient.id)) return;
    if (!waRuleScopeMatch(effective, patient)) return;
    const key = waContactKey(patient);
    if (vistos.has(key)) return;
    vistos.add(key);
    total += 1;
    if (patient.phone) comTelefone += 1;
  });
  /* Pessoas que só existem na Minha agenda também contam quando a
     programação aponta para uma fila. */
  if (!semTerritorio && rule.scope && rule.scope.mode === 'queue' && typeof AP !== 'undefined' && Array.isArray(AP.patients)) {
    AP.patients.forEach(person => {
      if (!person || person.queueId !== rule.scope.value) return;
      if (['encerrado', 'encaminhado'].includes(person.status)) return;
      const base = person.sourceId && typeof patientById === 'function' ? patientById(person.sourceId) : null;
      const key = waContactKey(base || person);
      if (vistos.has(key)) return;
      vistos.add(key);
      total += 1;
      if (person.phone) comTelefone += 1;
    });
  }
  return { total, comTelefone };
}

/* ---------- Regras: público e eventos ---------- */

function waRuleDayDiff(date) {
  if (!date) return null;
  const target = new Date(`${String(date).slice(0, 10)}T00:00:00`);
  const base = new Date(`${TODAY}T00:00:00`);
  if (Number.isNaN(target.getTime()) || Number.isNaN(base.getTime())) return null;
  return Math.round((target.getTime() - base.getTime()) / 86400000);
}

function waRuleEventKey(patientKey, event) {
  return [event.date || '', event.start || '', normalize(event.professional || ''), patientKey].join('|');
}

function waRuleMark(rule, key, trigger, status) {
  const wa = waRulesEnsure();
  if (!wa.ruleSent[rule.id]) wa.ruleSent[rule.id] = {};
  const bucket = wa.ruleSent[rule.id];
  if (!bucket[key]) bucket[key] = {};
  bucket[key][trigger] = { status: status || 'ok', at: new Date().toISOString() };
}

function waRuleDone(rule, key, trigger) {
  const wa = waRulesEnsure();
  const bucket = wa.ruleSent[rule.id];
  const entry = bucket && bucket[key] && bucket[key][trigger];
  /* "intervalo" é uma espera, não um envio: na próxima conferência a
     pessoa pode estar liberada. Os demais estados são definitivos. */
  return Boolean(entry && entry.status !== 'intervalo');
}

function waRuleLastContactMs(patient) {
  const record = waContactFor(patient);
  const at = record && record.lastContact ? new Date(record.lastContact).getTime() : 0;
  return Number.isFinite(at) ? at : 0;
}

function waRuleEventStatus(event) {
  const raw = String(event && event.status || '').toLowerCase();
  if (!raw) return 'agendado';
  if (event.source === 'propria') {
    if (raw === 'missed') return 'falta';
    if (raw === 'cancelled') return 'cancelado';
    if (raw === 'done') return 'atendido';
    return 'agendado';
  }
  if (raw === 'falta' || raw === 'faltou') return 'falta';
  if (raw === 'cancelado' || raw === 'cancelada' || raw === 'cancelled') return 'cancelado';
  if (['realizado', 'atendido', 'admitido', 'concluido', 'compareceu', 'done'].includes(raw)) return 'atendido';
  return 'agendado';
}

function waRuleEventPatient(event) {
  if (!event) return null;
  if (event.patient) return event.patient;
  return typeof agendaPatientForEvent === 'function' ? agendaPatientForEvent(event) : null;
}

/* Agenda do SISS: só consultas, sem a demanda espontânea que já virou
   atendimento. */
function waRuleSissEvents() {
  if (typeof sissAgendaEvents !== 'function') return [];
  return sissAgendaEvents()
    .filter(event => event && !event.atendimento && event.type === 'consulta')
    .map(event => Object.assign({}, event, { source: 'siss' }));
}

/* Minha agenda: cada marcação vira um evento com o cadastro da base
   quando existe, para telefone, território e grupo continuarem valendo. */
function waRuleOwnEvents() {
  if (typeof AP === 'undefined' || !Array.isArray(AP.appointments)) return [];
  const people = new Map((Array.isArray(AP.patients) ? AP.patients : []).map(person => [person.id, person]));
  const out = [];
  AP.appointments.forEach(appointment => {
    if (!appointment || !appointment.patientId) return;
    const person = people.get(appointment.patientId);
    if (!person) return;
    const base = person.sourceId && typeof patientById === 'function' ? patientById(person.sourceId) : null;
    const patient = Object.assign({}, base || person, {
      queueId: person.queueId || appointment.queueId || '',
      groupId: person.groupId || ''
    });
    out.push({
      id: `ap:${appointment.id}`,
      date: appointment.date,
      start: appointment.time || '',
      end: '',
      type: 'consulta',
      title: patient.name || '',
      patientId: patient.id,
      professional: '',
      place: 'Minha agenda',
      status: appointment.status || 'scheduled',
      source: 'propria',
      appointment,
      patient,
      queueId: patient.queueId
    });
  });
  return out;
}

function waRuleAllAgendaEvents() {
  const map = new Map();
  const rank = event => {
    const status = waRuleEventStatus(event);
    if (status === 'atendido') return 3;
    if (status === 'falta' || status === 'cancelado') return 2;
    return 1;
  };
  const add = event => {
    if (!event) return;
    const patient = waRuleEventPatient(event);
    if (!patient) return;
    const key = [waContactKey(patient), event.date || '', event.start || ''].join('|');
    const current = map.get(key);
    if (!current) {
      map.set(key, event);
      return;
    }
    /* O mesmo compromisso pode vir da Minha agenda e do SISS. Fica o
       status mais avançado; em empate, a Minha agenda, que é editada
       aqui dentro. */
    const currentRank = rank(current);
    const eventRank = rank(event);
    if (eventRank > currentRank || (eventRank === currentRank && event.source === 'propria')) {
      map.set(key, event);
    }
  };
  waRuleSissEvents().forEach(add);
  waRuleOwnEvents().forEach(add);
  return [...map.values()];
}

function waRuleAgendaEvents(rule) {
  const source = rule.source || 'ambas';
  if (source === 'siss') return waRuleSissEvents();
  if (source === 'propria') return waRuleOwnEvents();
  return waRuleAllAgendaEvents();
}

function waRuleAgendaJobs(rule) {
  const jobs = [];
  const all = waRuleAgendaEvents(rule);
  if (!all.length) return jobs;
  const todayDiff = 0;
  const onlyNew = rule.onlyNew !== false;
  const baselineMap = waRulesEnsure().ruleBaseline;

  if (rule.type === 'consultas') {
    if (onlyNew && !baselineMap[rule.id]) {
      const baseline = {};
      all.forEach(event => {
        if (waRuleEventStatus(event) !== 'agendado') return;
        const diff = waRuleDayDiff(event.date);
        if (diff === null || diff < 0) return;
        const patient = waRuleEventPatient(event);
        if (!patient || !waRuleScopeMatch(rule, patient, event)) return;
        baseline[waRuleEventKey(waContactKey(patient), event)] = true;
      });
      baselineMap[rule.id] = baseline;
    }
    all.forEach(event => {
      if (waRuleEventStatus(event) !== 'agendado') return;
      const diff = waRuleDayDiff(event.date);
      if (diff === null || diff < 0) return;
      const patient = waRuleEventPatient(event);
      if (!patient || !patient.phone || !waRuleScopeMatch(rule, patient, event)) return;
      const key = waRuleEventKey(waContactKey(patient), event);
      const triggers = [];
      if (rule.onDiscover) {
        if (onlyNew) {
          if (baselineMap[rule.id] && !baselineMap[rule.id][key]) triggers.push('novo');
        } else {
          triggers.push('novo');
        }
      }
      (Array.isArray(rule.daysBefore) ? rule.daysBefore : []).forEach(days => {
        if (Number(days) > 0 && diff === Number(days)) triggers.push(`antes${Number(days)}`);
      });
      if (rule.onDay && diff === todayDiff) triggers.push('dia');
      triggers.forEach(trigger => {
        if (waRuleDone(rule, key, trigger)) return;
        jobs.push({ key, trigger, patient, event });
      });
      if (onlyNew && baselineMap[rule.id]) baselineMap[rule.id][key] = true;
    });
    return jobs;
  }

  if (rule.type === 'faltas') {
    const waitMs = Math.max(0, Number(rule.waitHours) || 12) * 3600000;
    const de = addDays(TODAY, -30);
    const allAgenda = waRuleAllAgendaEvents();
    all.forEach(event => {
      if (waRuleEventStatus(event) !== 'falta') return;
      if (event.date < de || event.date > TODAY) return;
      const start = event.start || '23:59';
      const at = new Date(`${event.date}T${String(start).slice(0, 5)}:00`).getTime();
      if (!Number.isFinite(at) || at + waitMs > waNow()) return;
      const patient = waRuleEventPatient(event);
      if (!patient || !patient.phone || !waRuleScopeMatch(rule, patient, event)) return;
      /* Se houve atendimento no mesmo dia, a falta foi resolvida por
         encaixe ou chegada atrasada. Nesse caso não pergunta o motivo. */
      const atendido = allAgenda.some(other => {
        if (!other || other.id === event.id) return false;
        if (other.date !== event.date) return false;
        const p = waRuleEventPatient(other);
        if (!p || waContactKey(p) !== waContactKey(patient)) return false;
        if (waRuleEventStatus(other) === 'atendido') return true;
        /* No SISS, um encaixe atendido pode continuar marcado como
           "confirmado"; só conta se for outro compromisso. */
        return other.source === 'siss' && String(other.status || '').toLowerCase() === 'confirmado';
      });
      const key = waRuleEventKey(waContactKey(patient), event);
      if (atendido) { waRuleMark(rule, key, 'falta', 'dispensada'); return; }
      if (waRuleDone(rule, key, 'falta')) return;
      jobs.push({ key, trigger: 'falta', patient, event });
    });
    return jobs;
  }

  if (rule.type === 'cancelamentos') {
    const de = addDays(TODAY, -30);
    const ate = addDays(TODAY, 30);
    const allAgenda = waRuleAllAgendaEvents();
    all.forEach(event => {
      if (waRuleEventStatus(event) !== 'cancelado') return;
      if (event.date < de || event.date > ate) return;
      const patient = waRuleEventPatient(event);
      if (!patient || !patient.phone || !waRuleScopeMatch(rule, patient, event)) return;
      const replacement = allAgenda.find(other => {
        if (!other || other.id === event.id) return false;
        if (!other.date || other.date < TODAY) return false;
        if (waRuleEventStatus(other) !== 'agendado') return false;
        const p = waRuleEventPatient(other);
        return p && waContactKey(p) === waContactKey(patient);
      }) || null;
      if (rule.onlyWithReplacement && !replacement) return;
      const key = waRuleEventKey(waContactKey(patient), event);
      if (waRuleDone(rule, key, 'cancelamento')) return;
      jobs.push({ key, trigger: 'cancelamento', patient, event: Object.assign({}, event, { replacement }) });
    });
    return jobs;
  }

  return jobs;
}

function waRuleGuideJobs(rule) {
  const jobs = [];
  const guides = Array.isArray(state.examGuides) ? state.examGuides : [];
  if (!guides.length) return jobs;
  const delivered = rule.type === 'guias-entregues';
  const onlyNew = rule.onlyNew !== false;
  const baselineMap = waRulesEnsure().ruleBaseline;
  if (onlyNew && !baselineMap[rule.id]) {
    baselineMap[rule.id] = {};
    guides.forEach(guide => { baselineMap[rule.id][`g:${guide.id}`] = true; });
  }
  guides.forEach(guide => {
    if (!guide) return;
    const situacao = String(guide.situacao || '').toLowerCase();
    if (delivered) {
      if (situacao !== 'entregue') return;
    } else if (situacao === 'entregue' || situacao === 'devolvido') {
      return;
    }
    const patient = typeof agendaPatientForEvent === 'function'
      ? agendaPatientForEvent({ cadastro: guide.cadastro, title: guide.nome })
      : null;
    const event = { date: guide.data, start: guide.hora, guide };
    if (!patient || !patient.phone || !waRuleScopeMatch(rule, patient, event)) return;
    const key = `g:${guide.id}`;
    const diff = waRuleDayDiff(guide.data);
    const triggers = [];
    if (rule.onDiscover) {
      if (!onlyNew || !baselineMap[rule.id] || !baselineMap[rule.id][key]) triggers.push('novo');
    }
    (Array.isArray(rule.daysBefore) ? rule.daysBefore : []).forEach(days => {
      if (Number(days) > 0 && diff === Number(days)) triggers.push(`antes${Number(days)}`);
    });
    if (rule.onDay && diff === 0) triggers.push('dia');
    triggers.forEach(trigger => {
      if (waRuleDone(rule, key, trigger)) return;
      jobs.push({ key, trigger, patient, event });
    });
    if (baselineMap[rule.id]) baselineMap[rule.id][key] = true;
  });
  return jobs;
}

function waRuleGroups(rule) {
  const groups = typeof GROUPS !== 'undefined' ? GROUPS : [];
  if (rule.groupId) return groups.filter(group => group.id === rule.groupId);
  return groups;
}

/* A data guardada do grupo pode envelhecer se ninguém abrir a edição do
   grupo. Para os avisos, vale sempre a próxima data calculada. */
function waRuleGroupNextDate(group) {
  if (!group) return '';
  const stored = group.nextDate || '';
  if (typeof nextGroupDate !== 'function') return stored;
  const computed = nextGroupDate(group);
  if (!computed) return stored;
  if (!stored || stored <= TODAY) return computed;
  return stored;
}

function waGroupCancelledDates(group) {
  return Array.isArray(group && group.cancelledDates) ? group.cancelledDates.filter(Boolean) : [];
}

function waRuleGroupJobs(rule) {
  const jobs = [];
  waRuleGroups(rule).forEach(group => {
    if (!group) return;
    const dates = rule.eventMode === 'cancelled'
      ? waGroupCancelledDates(group).filter(date => (waRuleDayDiff(date) || 0) >= 0)
      : [waRuleGroupNextDate(group)].filter(date => date && (waRuleDayDiff(date) || 0) >= 0);
    dates.forEach(date => {
      const diff = waRuleDayDiff(date);
      const triggers = [];
      if (rule.onDiscover) triggers.push('novo');
      (Array.isArray(rule.daysBefore) ? rule.daysBefore : []).forEach(days => {
        if (Number(days) > 0 && diff === Number(days)) triggers.push(`antes${Number(days)}`);
      });
      if (rule.onDay && diff === 0) triggers.push('dia');
      (group.memberIds || []).forEach(id => {
        const patient = typeof patientById === 'function' ? patientById(id) : null;
        const event = { date, start: group.nextTime || '', group };
        if (!patient || !patient.phone || !waRuleScopeMatch(rule, patient, event)) return;
        const key = `grp:${group.id}:${date}:${waContactKey(patient)}`;
        triggers.forEach(trigger => {
          if (waRuleDone(rule, key, trigger)) return;
          jobs.push({ key, trigger, patient, event });
        });
      });
    });
  });
  return jobs;
}

function waRuleGroupSissJobs(rule) {
  const jobs = [];
  if (!rule.notifyPhone) return jobs;
  const de = addDays(TODAY, -30);
  waRuleGroups(rule).forEach(group => {
    const meetings = typeof groupMeetings === 'function' ? groupMeetings(group) : [];
    meetings.forEach(meeting => {
      if (!meeting || !meeting.date || meeting.date < de || meeting.date > TODAY) return;
      const faltantes = Object.keys(meeting.attendance || {})
        .filter(name => meeting.attendance[name] === 'falta');
      if (!faltantes.length) return;
      const key = `gfs:${group.id}:${meeting.date}`;
      if (waRuleDone(rule, key, 'siss')) return;
      jobs.push({
        key,
        trigger: 'siss',
        patient: null,
        to: rule.notifyPhone,
        event: { date: meeting.date, group, faltantes }
      });
    });
  });
  return jobs;
}

function waRuleAvulsaJobs(rule) {
  const jobs = [];
  const patients = typeof PATIENTS !== 'undefined' ? PATIENTS : [];
  /* Campanha com data futura só entra na fila quando chegar a hora. */
  if (rule.startAt) {
    const at = new Date(rule.startAt).getTime();
    if (Number.isFinite(at) && at > waNow()) return jobs;
  }
  patients.forEach(patient => {
    if (!patient || !patient.phone) return;
    if (!waRuleScopeMatch(rule, patient)) return;
    const key = `av:${waContactKey(patient)}`;
    if (waRuleDone(rule, key, 'novo')) return;
    jobs.push({ key, trigger: 'novo', patient, event: null });
  });
  return jobs;
}

function waRuleCollect(rule) {
  if (rule.type === 'consultas' || rule.type === 'faltas' || rule.type === 'cancelamentos') return waRuleAgendaJobs(rule);
  if (rule.type === 'guias-pendentes' || rule.type === 'guias-entregues') return waRuleGuideJobs(rule);
  if (rule.type === 'grupos') return waRuleGroupJobs(rule);
  if (rule.type === 'grupos-siss') return waRuleGroupSissJobs(rule);
  if (rule.type === 'avulsa') return waRuleAvulsaJobs(rule);
  return [];
}

/* ---------- Cadastros: o que mudou desde a última conferência ---------- */

function waCadastroHash(text) {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/* A mesma ficha precisa ser reconhecida entre duas conferências. O id
   interno (pr1, pr2…) muda quando a base é reordenada ou um cadastro novo
   entra no meio; por isso a chave usa o cartão, o CNS, o CPF ou, por
   último, nome + nascimento. */
function waCadastroKey(patient) {
  const cadastro = waDigits(patient.cadastro);
  if (cadastro) return `c:${cadastro}`;
  const cns = waDigits(patient.cns);
  if (cns) return `s:${cns}`;
  const cpf = waDigits(patient.cpf);
  if (cpf) return `f:${cpf}`;
  return `n:${normalize(patient.name || '')}|${patient.birth || ''}`;
}

function waCadastroSignature(patient) {
  /* Só dados da própria ficha. Área, microárea e "incompleto" são
     derivados do território importado e mudam em massa quando a planilha
     é atualizada; isso não é uma alteração de cadastro. */
  return waCadastroHash([
    patient.name, patient.phone, patient.cns, patient.cpf, patient.birth,
    patient.street, patient.number, patient.neighborhood
  ].join('\u0001'));
}

function waCadastroDetail(patient) {
  const parts = [];
  if (patient.phone) parts.push(`telefone ${patient.phone}`);
  if (patient.microarea) parts.push(`micro área ${patient.microarea}`);
  if (patient.team) parts.push(`equipe ${patient.team}`);
  if (patient.incomplete) parts.push('cadastro incompleto');
  return parts.join(' · ');
}

function waCadastroSnapshotEntry(patient) {
  return {
    name: patient.name || '',
    area: String(patient.territoryArea || patient.team || '').trim(),
    micro: String(patient.microarea || '').trim(),
    team: String(patient.team || '').trim()
  };
}

function waCadastroScan() {
  const wa = waRulesEnsure();
  const patients = typeof PATIENTS !== 'undefined' ? PATIENTS : [];
  const current = {};
  const byKey = {};
  const areas = {};
  patients.forEach(patient => {
    const key = waCadastroKey(patient);
    current[key] = waCadastroSignature(patient);
    byKey[key] = patient;
    areas[key] = waCadastroSnapshotEntry(patient);
  });
  const before = wa.cadastroSnapshot;
  wa.cadastroSnapshot = { v: 2, at: new Date().toISOString(), map: current, areas };
  /* Primeira conferência ou formato antigo: só grava a referência, sem
     transformar a base inteira em aviso. */
  if (!before || before.v !== 2 || !before.map) return;
  const events = [];
  Object.keys(current).forEach(key => {
    /* Cadastro que não existia na conferência anterior é novo, não é
       modificação. "Cadastro mudou" avisa apenas ficha que já existia e
       teve um dado alterado. */
    if (!before.map[key] || before.map[key] === current[key]) return;
    const patient = byKey[key];
    const info = areas[key] || {};
    events.push(Object.assign({
      kind: 'alterado', key,
      cadastro: patient.cadastro || patient.cns || '',
      name: patient.name, detail: waCadastroDetail(patient)
    }, info));
  });
  /* Quem saiu da base também não é uma modificação de ficha. O aviso é
     sobre dado alterado, não sobre entrada ou saída de cadastro. */
  if (events.length) {
    wa.cadastroPending = wa.cadastroPending.concat(events.map(item => Object.assign({ at: new Date().toISOString() }, item)));
  }
}

/* O filtro de território do "Cadastro mudou": só entram no resumo as
   mudanças da área ou microárea escolhida. Evento antigo, sem área gravada,
   é resolvido pelo cadastro atual. */
function waCadastroEventScopeInfo(event) {
  if (event && (event.area || event.micro || event.team)) return event;
  const patients = typeof PATIENTS !== 'undefined' ? PATIENTS : [];
  const key = String(event && event.key || '');
  const patient = patients.find(item =>
    waCadastroKey(item) === key ||
    (waDigits(item.cadastro) || item.id) === key
  );
  return patient ? Object.assign({}, event, waCadastroSnapshotEntry(patient)) : event;
}

function waRuleCadastroEventInScope(rule, event) {
  const scope = rule.scope || { mode: 'all' };
  if (scope.mode !== 'area' && scope.mode !== 'microarea') return true;
  const info = waCadastroEventScopeInfo(event);
  if (scope.mode === 'area') {
    const value = normalize(scope.value || '');
    return !value || normalize(info.area || info.team || '') === value;
  }
  const value = normalize(scope.value || '');
  return !value || normalize(info.micro || '') === value;
}

function waCadastroEventLabel(event) {
  return `Cadastro alterado: ${event.name || event.cadastro || ''}`;
}

function waCadastroDigestText(events) {
  const changed = events.length;
  const lines = [`${changed} cadastro${changed === 1 ? '' : 's'} com dado alterado.`];
  events.slice(0, 25).forEach(event => {
    lines.push(`${waCadastroEventLabel(event)}${event.detail ? ` — ${event.detail}` : ''}`);
  });
  if (events.length > 25) lines.push(`… e mais ${events.length - 25} evento(s).`);
  return lines.join('\n');
}

/* ---------- Envio ---------- */

function waRulePickAccount(rule) {
  const pref = rule.account || 'auto';
  if (pref !== 'auto') {
    if (waContaPronta(pref)) return pref;
    if (rule.fallback === false) return '';
    return waEscolherConta('');
  }
  return waEscolherConta('');
}

function waRuleEventLabel(event) {
  if (!event) return '';
  if (event.group) return event.group.name || '';
  return event.professional || event.place || '';
}

function waRuleRender(rule, job) {
  const event = job.event || {};
  let text = waRenderText(rule.text, job.patient, Object.assign({}, event, {
    place: event.place || (event.guide ? event.guide.local : ''),
    professional: event.professional || ''
  }), rule);
  if (event.guide) {
    text = text
      .replace(/\{exame\}/gi, event.guide.exame || 'exame')
      .replace(/\{local_exame\}/gi, event.guide.local || 'local informado');
  }
  if (event.group) {
    text = text
      .replace(/\{grupo\}/gi, event.group.name || 'grupo')
      .replace(/\{faltantes\}/gi, (event.faltantes || []).join(', '));
  }
  if (event.replacement) {
    text = text
      .replace(/\{nova_data\}/gi, fmtDateLong(event.replacement.date))
      .replace(/\{nova_hora\}/gi, fmtTime(event.replacement.start || ''))
      .replace(/\{novo_profissional\}/gi, event.replacement.professional || '');
    if (rule.mergeReplacement && event.replacement.date &&
        !/\{nova_data\}/i.test(rule.text || '') &&
        !/remarcad|nova consulta|novo hor/i.test(text)) {
      text += ` A nova consulta está marcada para ${fmtDateLong(event.replacement.date)}${event.replacement.start ? ` às ${fmtTime(event.replacement.start)}` : ''}.`;
    }
  } else {
    text = text
      .replace(/\{nova_data\}/gi, '')
      .replace(/\{nova_hora\}/gi, '')
      .replace(/\{novo_profissional\}/gi, '');
  }
  return text;
}

async function waRuleProcessCadastros(rule, limit) {
  const wa = waRulesEnsure();
  /* Só as alterações de fichas que já existiam entram no resumo. Cadastro
     novo ou que saiu da base não é "cadastro mudou". Quem está fora do
     território escolhido continua na fila para outra programação. */
  const events = wa.cadastroPending.filter(event =>
    event && event.kind === 'alterado' && waRuleCadastroEventInScope(rule, event)
  );
  if (!events.length) return { sent: 0, errors: 0 };
  if (!rule.notifyPhone) return { sent: 0, errors: 0, note: 'Informe o número que recebe os avisos.' };
  let sent = 0;
  let errors = 0;
  const alias = waRulePickAccount(rule);
  if (!alias) return { sent, errors, note: 'sem cota' };
  if (rule.digest === 'individual') {
    for (const event of events) {
      if (sent >= limit) break;
      const text = waRenderText(rule.text, null, {})
        .replace(/\{evento\}/gi, waCadastroEventLabel(event))
        .replace(/\{detalhes\}/gi, event.detail || '');
      try {
        await waDeliver(alias, null, rule.notifyPhone, text, 'cadastros');
        wa.cadastroPending = wa.cadastroPending.filter(item => item !== event);
        sent += 1;
      } catch (error) {
        errors += 1;
        if (waFalhaSemWhats(error.message)) {
          wa.cadastroPending = wa.cadastroPending.filter(item => item !== event);
        } else break;
      }
      await waSleep(WA_INTERVALO_MIN + Math.floor(Math.random() * (WA_INTERVALO_MAX - WA_INTERVALO_MIN)));
    }
    return { sent, errors };
  }
  const text = waRenderText(rule.text, null, {})
    .replace(/\{evento\}/gi, 'Cadastros alterados')
    .replace(/\{detalhes\}/gi, waCadastroDigestText(events));
  try {
    await waDeliver(alias, null, rule.notifyPhone, text, 'cadastros');
    /* Remove apenas o que foi resumido; o que está fora do filtro fica. */
    wa.cadastroPending = wa.cadastroPending.filter(item => !events.includes(item));
    sent = 1;
  } catch (error) {
    errors = 1;
  }
  return { sent, errors };
}

async function waRunRule(id, maxSend) {
  const wa = waRulesEnsure();
  if (wa.ruleRunning) { toast('Já existe um envio em andamento.', 'error'); return; }
  const rule = wa.rules.find(item => item.id === id);
  if (!rule) return;
  if (!waAnyContaPronta()) {
    toast('Nenhuma conta com cota livre agora. O aviso continua sozinho quando a cota voltar.', 'error');
    return;
  }
  wa.ruleRunning = true;
  const startedAt = new Date().toISOString();
  if (typeof jaciJobStart === 'function') jaciJobStart('whatsapp', 'Avisos por WhatsApp');
  let sent = 0;
  let errors = 0;
  try {
    if (rule.type === 'cadastros') {
      if (!wa.cadastroSnapshot) waCadastroScan();
      const result = await waRuleProcessCadastros(rule, maxSend || 200);
      sent += result.sent;
      errors += result.errors;
      wa.ruleLast[rule.id] = { at: new Date().toISOString(), sent, errors, note: result.note || '' };
      if (result.note === 'sem cota') toast('Cota esgotada. O Jaci continua na próxima conferência.', 'error');
      else if (sent) toast(`${sent} mensagem(ns) de cadastro enviada(s).`);
      else if (result.note) toast(result.note, 'error');
      else toast('Nenhuma mudança de cadastro pendente.');
      return;
    }
    const limit = maxSend || 15;
    const jobs = waRuleCollect(rule);
    if (typeof jaciJobUpdate === 'function') jaciJobUpdate('whatsapp', 5, `${rule.title}: ${jobs.length} pessoa(s) na fila`);
    for (const job of jobs) {
      if (!rule.enabled || sent + errors >= limit) break;
      const alias = waRulePickAccount(rule);
      if (!alias) break;
      if (job.patient && Number(rule.minHoursBetween) > 0) {
        const last = waRuleLastContactMs(job.patient);
        if (last && waNow() - last < Number(rule.minHoursBetween) * 3600000) {
          waRuleMark(rule, job.key, job.trigger, 'intervalo');
          if (sent === 0) toast('O intervalo mínimo entre mensagens ainda está ativo para estas pessoas.', 'error');
          continue;
        }
      }
      if (job.event && job.event.start && Number(rule.minHoursBefore) > 0 &&
          WA_RULE_FUTURE_TYPES.includes(rule.type)) {
        const at = new Date(`${job.event.date}T${String(job.event.start).slice(0, 5)}:00`).getTime();
        if (Number.isFinite(at) && at - waNow() < Number(rule.minHoursBefore) * 3600000) {
          waRuleMark(rule, job.key, job.trigger, 'muito-perto');
          continue;
        }
      }
      const text = waRuleRender(rule, job);
      try {
        await waDeliver(alias, job.patient, job.to || (job.patient ? job.patient.phone : ''), text, rule.type);
        waRuleMark(rule, job.key, job.trigger, 'ok');
        sent += 1;
      } catch (error) {
        errors += 1;
        if (waFalhaSemWhats(error.message)) waRuleMark(rule, job.key, job.trigger, 'sem-whats');
        else break;
      }
      if ((sent + errors) % 5 === 0 && typeof savePrefs === 'function') savePrefs();
      if (typeof jaciJobUpdate === 'function') {
        jaciJobUpdate('whatsapp', Math.min(96, Math.round(((sent + errors) / Math.max(1, Math.min(limit, jobs.length))) * 100)), `${rule.title}: ${sent} enviada(s), ${errors} falha(s)`);
      }
      await waSleep(WA_INTERVALO_MIN + Math.floor(Math.random() * (WA_INTERVALO_MAX - WA_INTERVALO_MIN)));
    }
    wa.ruleLast[rule.id] = { at: new Date().toISOString(), sent, errors, note: sent + errors >= limit ? 'limite da rodada' : '' };
    if (sent || errors) toast(`${rule.title}: ${sent} enviada(s), ${errors} falha(s).`);
    else toast('Nada a enviar agora para esta regra.');
  } finally {
    wa.ruleRunning = false;
    if (typeof jaciJobFinish === 'function') jaciJobFinish('whatsapp', `${sent} enviada(s), ${errors} falha(s)`, errors === 0);
    if (typeof savePrefs === 'function') savePrefs();
    if (typeof render === 'function' && state.page === 'avisos') render(true);
    /* Relatório pedido pela equipe: só nas rodadas manuais, para não
       transformar a conferência automática em enxurrada de mensagens. */
    if (maxSend && (sent || errors) && typeof waReportSend === 'function') {
      waReportSend(rule.title || 'Avisos', startedAt, null).catch(() => {});
    }
  }
}

async function waTickRules() {
  const wa = waRulesEnsure();
  if (wa.ruleRunning) return;
  const rules = wa.rules.filter(rule => rule.enabled !== false);
  if (!rules.length) return;
  if (!waAnyContaPronta()) return;
  wa.ruleRunning = true;
  let tickSent = 0;
  let tickErrors = 0;
  if (typeof jaciJobStart === 'function') jaciJobStart('whatsapp', 'Avisos por WhatsApp');
  try {
    for (const rule of rules) {
      if (!rule.enabled) continue;
      if (!waAnyContaPronta()) break;
      if (rule.type === 'cadastros') {
        waCadastroScan();
        const result = await waRuleProcessCadastros(rule, 15);
        tickSent += result.sent || 0;
        tickErrors += result.errors || 0;
        if (result.sent || result.errors) {
          wa.ruleLast[rule.id] = { at: new Date().toISOString(), sent: result.sent, errors: result.errors };
        }
        continue;
      }
      const jobs = waRuleCollect(rule);
      let sent = 0;
      let errors = 0;
      for (const job of jobs) {
        if (!rule.enabled || sent + errors >= 10) break;
        const alias = waRulePickAccount(rule);
        if (!alias) break;
        if (job.patient && Number(rule.minHoursBetween) > 0) {
          const last = waRuleLastContactMs(job.patient);
          if (last && waNow() - last < Number(rule.minHoursBetween) * 3600000) {
            waRuleMark(rule, job.key, job.trigger, 'intervalo');
            continue;
          }
        }
        if (job.event && job.event.start && Number(rule.minHoursBefore) > 0 &&
            WA_RULE_FUTURE_TYPES.includes(rule.type)) {
          const at = new Date(`${job.event.date}T${String(job.event.start).slice(0, 5)}:00`).getTime();
          if (Number.isFinite(at) && at - waNow() < Number(rule.minHoursBefore) * 3600000) {
            waRuleMark(rule, job.key, job.trigger, 'muito-perto');
            continue;
          }
        }
        try {
          await waDeliver(alias, job.patient, job.to || (job.patient ? job.patient.phone : ''), waRuleRender(rule, job), rule.type);
          waRuleMark(rule, job.key, job.trigger, 'ok');
          sent += 1;
        } catch (error) {
          errors += 1;
          if (waFalhaSemWhats(error.message)) waRuleMark(rule, job.key, job.trigger, 'sem-whats');
          else break;
        }
        await waSleep(WA_INTERVALO_MIN + Math.floor(Math.random() * (WA_INTERVALO_MAX - WA_INTERVALO_MIN)));
      }
      if (sent || errors) {
        wa.ruleLast[rule.id] = { at: new Date().toISOString(), sent, errors };
      }
      tickSent += sent;
      tickErrors += errors;
      if (typeof jaciJobUpdate === 'function') {
        jaciJobUpdate('whatsapp', Math.min(96, Math.round(((rules.indexOf(rule) + 1) / Math.max(1, rules.length)) * 100)), `${tickSent} enviada(s), ${tickErrors} falha(s)`);
      }
    }
  } finally {
    wa.ruleRunning = false;
    if (typeof jaciJobFinish === 'function') jaciJobFinish('whatsapp', `${tickSent} enviada(s), ${tickErrors} falha(s)`, tickErrors === 0);
  }
}

/* ---------- Tela ---------- */

const WA_RULE_PRESETS = [
  {
    id: 'lembrete-consulta',
    type: 'consultas',
    title: 'Lembrete de consulta',
    description: '2 dias antes e no dia, para a Minha agenda e o SISS.',
    icon: 'calendar',
    tone: 'green',
    values: { source: 'ambas', daysBefore: [2], onDay: true, onDiscover: false, minHoursBefore: 2, minHoursBetween: 24 }
  },
  {
    id: 'depois-da-falta',
    type: 'faltas',
    title: 'Falta: e agora?',
    description: '12 h depois do horário, só se a pessoa não foi atendida.',
    icon: 'clock',
    tone: 'clay',
    values: { waitHours: 12, minHoursBetween: 24 }
  },
  {
    id: 'cancelamento-com-data',
    type: 'cancelamentos',
    title: 'Cancelamento com nova data',
    description: 'Avisa só quando já existe outra consulta marcada.',
    icon: 'alert-circle',
    tone: 'amber',
    values: { onlyWithReplacement: true, mergeReplacement: true, minHoursBetween: 24 }
  },
  {
    id: 'lembrete-grupo',
    type: 'grupos',
    title: 'Lembrete de grupo',
    description: '1 dia antes e no dia do encontro.',
    icon: 'users',
    tone: 'teal',
    values: { daysBefore: [1], onDay: true, onDiscover: false, minHoursBefore: 2, minHoursBetween: 24 }
  },
  {
    id: 'lembrete-exame',
    type: 'guias-entregues',
    title: 'Lembrete de exame',
    description: '2 dias antes do exame de quem já recebeu a guia.',
    icon: 'file-text',
    tone: 'blue',
    values: { daysBefore: [2], onDay: false, onDiscover: false, minHoursBefore: 2, minHoursBetween: 24 }
  }
];

function waRuleLastLabel(rule) {
  const last = waRulesEnsure().ruleLast[rule.id];
  if (!last || !last.at) return 'Ainda não rodou';
  const when = fmtStamp(last.at);
  const sent = Number(last.sent) || 0;
  const errors = Number(last.errors) || 0;
  if (!sent && !errors) return `Última conferência ${when}: nada a enviar`;
  return `Última rodada ${when}: ${sent} enviada(s)${errors ? `, ${errors} falha(s)` : ''}`;
}

function waRuleCard(rule) {
  const meta = WA_RULE_TYPE_META[rule.type] || {};
  const chips = waRuleAudienceChips(rule);
  const when = waRuleWhenSummary(rule);
  const enabled = rule.enabled !== false;
  return `<article class="wa-rule-card ${enabled ? '' : 'is-paused'}">
    <span class="wa-rule-event wa-tone-${esc(meta.tone || 'green')}" aria-hidden="true">${icon(meta.icon || 'bell')}</span>
    <div class="wa-rule-main">
      <div class="wa-rule-title-row">
        <div class="wa-rule-title">
          <h3>${esc(rule.title)}</h3>
          ${rule.title !== meta.title ? `<span class="wa-rule-kind">${esc(meta.title || rule.type)}</span>` : ''}
        </div>
        <span class="wa-rule-state ${enabled ? 'is-on' : 'is-off'}"><span class="dot"></span>${enabled ? 'Ativa' : 'Pausada'}</span>
      </div>
      <p class="wa-rule-when">${icon('clock')}<span>${esc(when)}</span></p>
      <div class="wa-rule-chips">${chips.map(chip => `<span class="wa-chip">${esc(chip)}</span>`).join('')}</div>
      <p class="wa-rule-last">${esc(waRuleLastLabel(rule))}</p>
    </div>
    <div class="wa-rule-actions">
      <button class="wa-icon-btn" data-wa-action="rule-edit" data-id="${esc(rule.id)}" type="button" title="Editar programação" aria-label="Editar ${esc(rule.title)}">${icon('edit')}</button>
      <button class="wa-icon-btn" data-wa-action="rule-run" data-id="${esc(rule.id)}" type="button" title="Rodar agora" aria-label="Rodar agora ${esc(rule.title)}">${icon('send')}</button>
      <button class="wa-icon-btn" data-wa-action="rule-toggle" data-id="${esc(rule.id)}" type="button" title="${enabled ? 'Pausar' : 'Reativar'}" aria-label="${enabled ? 'Pausar' : 'Reativar'} ${esc(rule.title)}">${icon(enabled ? 'pause' : 'play')}</button>
      <button class="wa-icon-btn is-danger" data-wa-action="rule-delete" data-id="${esc(rule.id)}" type="button" title="Excluir programação" aria-label="Excluir ${esc(rule.title)}">${icon('trash')}</button>
    </div>
  </article>`;
}

function waRulePresetCard(preset) {
  return `<button class="wa-suggest-card" data-wa-action="rule-preset" data-preset="${esc(preset.id)}" type="button">
    <span class="wa-suggest-icon wa-tone-${esc(preset.tone)}">${icon(preset.icon)}</span>
    <span class="wa-suggest-copy"><strong>${esc(preset.title)}</strong><span>${esc(preset.description)}</span></span>
    <span class="wa-suggest-arrow">${icon('arrow-right')}</span>
  </button>`;
}

function waRulesSuggestionsHtml() {
  return `<section class="wa-suggest-section">
    <div class="wa-suggest-head"><div><h3>Sugestões prontas</h3><p>Comece com uma programação que já faz sentido e ajuste o que quiser.</p></div></div>
    <div class="wa-suggest-grid">${WA_RULE_PRESETS.map(waRulePresetCard).join('')}</div>
  </section>`;
}

function waRulesEmptyHtml() {
  return `<section class="wa-rules-empty">
    <span class="wa-rules-empty-icon">${icon('bell')}</span>
    <h3>Nenhuma programação ainda</h3>
    <p>O Jaci pode avisar consultas, faltas, cancelamentos, grupos, guias e mudanças de cadastro sem você precisar lembrar de cada pessoa. Escolha uma sugestão ou monte a sua.</p>
    <button class="btn btn-primary" data-wa-action="rule-new" type="button">${icon('plus')}Montar minha programação</button>
    ${waRulesSuggestionsHtml()}
  </section>`;
}

function waLegacySchedulesHtml() {
  const schedules = (state.wa && state.wa.schedules) || [];
  if (!schedules.length) return '';
  return `<section class="wa-rules-group">
    <header class="wa-rules-group-head"><div><h2>Envios avulsos antigos</h2><p>Mensagens pontuais criadas antes das programações.</p></div></header>
    <div class="wa-rules-list">
      ${schedules.map(schedule => {
        const meta = WA_SOURCES[schedule.source] || { label: schedule.source };
        const status = schedule.status || 'agendado';
        const statusMeta = WA_RUN_STATUS[status] || WA_RUN_STATUS.agendado;
        return `<article class="wa-rule-card">
          <span class="wa-rule-event wa-tone-blue">${icon('send')}</span>
          <div class="wa-rule-main">
            <div class="wa-rule-title-row"><div class="wa-rule-title"><h3>${esc(schedule.label || meta.label)}</h3><span class="wa-rule-kind">${esc(meta.label)}</span></div><span class="wa-rule-state ${status === 'concluido' ? 'is-on' : 'is-off'}"><span class="dot"></span>${esc(statusMeta.label)}</span></div>
            <p class="wa-rule-when">${icon('clock')}<span>${schedule.when ? esc(fmtStamp(schedule.when)) : 'Sem data definida'}</span></p>
          </div>
          <div class="wa-rule-actions">
            <button class="wa-icon-btn" data-wa-action="schedule-run" data-id="${esc(schedule.id)}" type="button" title="Rodar agora">${icon('play')}</button>
            <button class="wa-icon-btn is-danger" data-wa-action="schedule-delete" data-id="${esc(schedule.id)}" type="button" title="Excluir">${icon('trash')}</button>
          </div>
        </article>`;
      }).join('')}
    </div>
  </section>`;
}

function waRulesView() {
  const wa = waRulesEnsure();
  const all = wa.rules;
  const status = wa.ui.rulesStatus || 'todas';
  const visible = all.filter(rule => {
    if (status === 'ativas') return rule.enabled !== false;
    if (status === 'pausadas') return rule.enabled === false;
    return true;
  });
  const active = all.filter(rule => rule.enabled !== false).length;
  const paused = all.length - active;
  const sent7 = (Array.isArray(wa.log) ? wa.log : [])
    .filter(item => item && item.status === 'ok' && item.at && (waNow() - new Date(item.at).getTime()) < 7 * 86400000)
    .length;
  const groups = WA_RULE_GROUPS.map(group => ({
    meta: group,
    rules: visible.filter(rule => (WA_RULE_TYPE_META[rule.type] || {}).category === group.id)
  })).filter(group => group.rules.length);
  const filters = [
    ['todas', 'Todas', all.length],
    ['ativas', 'Ativas', active],
    ['pausadas', 'Pausadas', paused]
  ];
  return `<div class="wa-rules-page">
    <section class="wa-rules-hero">
      <div class="wa-rules-hero-copy">
        <span class="wa-eyebrow">${icon('sparkles')}Programações automáticas</span>
        <h2>Jaci avisa por você</h2>
        <p>Consultas, faltas, cancelamentos, grupos, guias e cadastros. Você escolhe o que acontece, quem recebe e o que a pessoa lê.</p>
        <div class="wa-rules-hero-actions">
          <button class="btn btn-primary" data-wa-action="rule-new" type="button">${icon('plus')}Nova programação</button>
          <span class="wa-rules-engine">${icon('shield')}Confere a cada minuto</span>
        </div>
      </div>
      <div class="wa-rules-stats">
        <div class="wa-rules-stat"><strong>${active}</strong><span>ativa${active === 1 ? '' : 's'}</span></div>
        <div class="wa-rules-stat"><strong>${sent7}</strong><span>enviada${sent7 === 1 ? '' : 's'} em 7 dias</span></div>
        <div class="wa-rules-stat"><strong>${paused}</strong><span>pausada${paused === 1 ? '' : 's'}</span></div>
      </div>
    </section>

    ${!all.length ? waRulesEmptyHtml() : `
      <div class="wa-rules-toolbar">
        <div class="wa-filter-chips" role="group" aria-label="Filtrar programações">
          ${filters.map(([value, label, count]) => `<button class="wa-filter-chip ${status === value ? 'is-active' : ''}" data-wa-action="rule-filter" data-status="${value}" type="button">${label}<span>${count}</span></button>`).join('')}
        </div>
        <span class="wa-rules-count">${visible.length} de ${all.length}</span>
      </div>
      ${groups.length ? groups.map(group => `<section class="wa-rules-group">
        <header class="wa-rules-group-head"><div><h2>${esc(group.meta.title)}</h2><p>${esc(group.meta.description)}</p></div><span class="wa-rules-group-count">${group.rules.length}</span></header>
        <div class="wa-rules-list">${group.rules.map(waRuleCard).join('')}</div>
      </section>`).join('') : `<div class="note">Nenhuma programação com este filtro.</div>`}
      ${waLegacySchedulesHtml()}
      <details class="wa-suggest-more">
        <summary>${icon('sparkles')}Ver sugestões prontas</summary>
        ${waRulesSuggestionsHtml()}
      </details>
    `}
  </div>`;
}

/* ---------- Formulário ---------- */

function waRuleDefaults(type) {
  const meta = WA_RULE_TYPE_META[type] || {};
  const future = WA_RULE_FUTURE_TYPES.includes(type);
  return {
    id: '',
    type,
    title: meta.title || 'Nova programação',
    enabled: true,
    source: 'ambas',
    scope: { mode: 'all', value: '' },
    account: 'auto',
    fallback: true,
    text: WA_RULE_TEXT[type] || '',
    onDiscover: false,
    daysBefore: type === 'consultas' ? [2]
      : type === 'grupos' ? [1]
        : (type === 'guias-pendentes' || type === 'guias-entregues') ? [2] : [],
    onDay: type === 'consultas' || type === 'grupos',
    onlyNew: true,
    waitHours: type === 'faltas' ? 12 : 24,
    onlyWithReplacement: false,
    mergeReplacement: true,
    minHoursBetween: 24,
    minHoursBefore: future ? 2 : 0,
    groupId: '',
    eventMode: 'next',
    notifyPhone: '',
    digest: 'single',
    startAt: '',
    minAge: '',
    maxAge: '',
    sex: '',
    condition: ''
  };
}

function waRuleEventCards(rule) {
  return `<div class="wa-event-grid">${WA_RULE_EVENTS.map(event => `<label class="wa-event-card ${rule.type === event.id ? 'is-selected' : ''}">
    <input type="radio" name="type" value="${esc(event.id)}"${rule.type === event.id ? ' checked' : ''} data-wa-event-radio>
    <span class="wa-event-card-icon wa-tone-${esc(event.tone)}">${icon(event.icon)}</span>
    <span class="wa-event-card-copy"><strong>${esc(event.title)}</strong><span>${esc(event.hint)}</span></span>
  </label>`).join('')}</div>`;
}

function waRuleScopeFields(rule) {
  const areas = Array.from(new Set((typeof PATIENTS !== 'undefined' ? PATIENTS : [])
    .map(patient => String(patient.territoryArea || patient.team || '').trim())
    .filter(Boolean))).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const micros = Array.from(new Set((typeof PATIENTS !== 'undefined' ? PATIENTS : [])
    .map(patient => String(patient.microarea || '').trim())
    .filter(value => value && value !== '00' && value !== '-'))).sort();
  const queues = typeof AP !== 'undefined' && Array.isArray(AP.queues) ? AP.queues : [];
  const groups = typeof GROUPS !== 'undefined' ? GROUPS : [];
  const mode = rule.scope && rule.scope.mode ? rule.scope.mode : 'all';
  const value = rule.scope && rule.scope.value ? rule.scope.value : '';
  const note = rule.type === 'cadastros'
    ? 'Só entram no resumo as mudanças de cadastro dentro do território escolhido. As demais continuam na fila e podem ser avisadas por outra programação.'
    : 'O público vale para todos os eventos desta programação. Para uma fila ou grupo, a pessoa precisa estar vinculada a ele no Jaci.';
  return `<div class="wa-scope-section" data-wa-scope-section>
  <div class="wa-scope-grid">
    <label class="field"><span>Onde vale</span>
      <select class="select input-block" name="scopeMode" data-wa-rule-scope>
        <option value="all"${mode === 'all' ? ' selected' : ''}>Toda a unidade</option>
        <option value="area"${mode === 'area' ? ' selected' : ''}>Área do território</option>
        <option value="microarea"${mode === 'microarea' ? ' selected' : ''}>Microárea</option>
        <option value="queue" data-wa-scope-option="queue"${mode === 'queue' ? ' selected' : ''}>Fila da Minha agenda</option>
        <option value="group" data-wa-scope-option="group"${mode === 'group' ? ' selected' : ''}>Grupo do Jaci</option>
      </select>
    </label>
    <label class="field" data-wa-scope-field="area"${mode === 'area' ? '' : ' hidden'}><span>Qual área</span>
      <select class="select input-block" name="scopeArea">
        ${areas.length ? areas.map(area => `<option value="${esc(area)}"${mode === 'area' && value === area ? ' selected' : ''}>${esc(area)}</option>`).join('') : '<option value="">Nenhuma área na base</option>'}
      </select>
    </label>
    <label class="field" data-wa-scope-field="microarea"${mode === 'microarea' ? '' : ' hidden'}><span>Qual microárea</span>
      <select class="select input-block" name="scopeMicro">
        ${micros.length ? micros.map(micro => `<option value="${esc(micro)}"${mode === 'microarea' && value === micro ? ' selected' : ''}>Microárea ${esc(micro)}</option>`).join('') : '<option value="">Nenhuma microárea na base</option>'}
      </select>
    </label>
    <label class="field" data-wa-scope-field="queue"${mode === 'queue' ? '' : ' hidden'}><span>Qual fila</span>
      <select class="select input-block" name="scopeQueue">
        ${queues.length ? queues.map(queue => `<option value="${esc(queue.id)}"${mode === 'queue' && value === queue.id ? ' selected' : ''}>${esc(queue.name)}</option>`).join('') : '<option value="">Nenhuma fila criada</option>'}
      </select>
    </label>
    <label class="field" data-wa-scope-field="group"${mode === 'group' ? '' : ' hidden'}><span>Qual grupo</span>
      <select class="select input-block" name="scopeGroup">
        ${groups.length ? groups.map(group => `<option value="${esc(group.id)}"${mode === 'group' && value === group.id ? ' selected' : ''}>${esc(group.name)}</option>`).join('') : '<option value="">Nenhum grupo criado</option>'}
      </select>
    </label>
  </div>
  <p class="wa-rule-note">${icon('info')}<span>${esc(note)}</span></p>
  </div>`;
}

function waRuleAudienceFields(rule) {
  const conditions = typeof waConditionOptions === 'function' ? waConditionOptions() : [];
  const hasFilters = rule.minAge !== '' || rule.maxAge !== '' || rule.sex || rule.condition;
  return `<div data-wa-audience-refine>
  <details class="wa-rule-filters"${hasFilters ? ' open' : ''}>
    <summary>${icon('filter')}Refinar público <span>idade, sexo e condição</span></summary>
    <div class="form-grid">
      <label class="field"><span>Idade mínima</span><input class="input" type="number" min="0" max="120" name="minAge" value="${esc(rule.minAge || '')}" placeholder="Sem mínimo"></label>
      <label class="field"><span>Idade máxima</span><input class="input" type="number" min="0" max="120" name="maxAge" value="${esc(rule.maxAge || '')}" placeholder="Sem máximo"></label>
      <label class="field"><span>Sexo</span>
        <select class="select input-block" name="sex">
          <option value="">Todos</option>
          <option value="F"${String(rule.sex).toUpperCase() === 'F' ? ' selected' : ''}>Feminino</option>
          <option value="M"${String(rule.sex).toUpperCase() === 'M' ? ' selected' : ''}>Masculino</option>
        </select>
      </label>
      <label class="field"><span>Condição de saúde</span>
        <select class="select input-block" name="condition">
          <option value="">Qualquer</option>
          ${conditions.map(option => `<option value="${esc(option.label)}"${rule.condition === option.label ? ' selected' : ''}>${esc(option.label)} (${option.count})</option>`).join('')}
        </select>
      </label>
    </div>
    <p class="wa-rule-note">${icon('info')}<span>O sexo só é usado quando o cadastro tem essa informação. Sem ela, a pessoa não entra no filtro por sexo.</span></p>
  </details>
  ${waRuleAudienceCountHtml(rule)}
  </div>`;
}

function waRuleAudienceCountHtml(rule) {
  const count = waRuleAudienceCount(rule);
  if (!count.total) {
    return `<p class="wa-audience-count is-empty" data-wa-audience-count>${icon('users')}<span>Nenhuma pessoa neste público ainda. Confira o território, a fila ou o grupo escolhido.</span></p>`;
  }
  if (!count.comTelefone) {
    return `<p class="wa-audience-count is-empty" data-wa-audience-count>${icon('alert-circle')}<span><strong>${count.total.toLocaleString('pt-BR')}</strong> pessoa${count.total === 1 ? '' : 's'} no público, mas nenhuma com telefone cadastrado.</span></p>`;
  }
  return `<p class="wa-audience-count" data-wa-audience-count>${icon('users')}<span><strong>${count.total.toLocaleString('pt-BR')}</strong> pessoa${count.total === 1 ? '' : 's'} no público · <strong>${count.comTelefone.toLocaleString('pt-BR')}</strong> com telefone</span></p>`;
}

function waRuleDaysChips(rule) {
  const selected = new Set((Array.isArray(rule.daysBefore) ? rule.daysBefore : []).map(Number));
  return `<div class="wa-day-chips">${[7, 3, 2, 1].map(day => `<label class="wa-day-chip">
    <input type="checkbox" name="daysBefore" value="${day}"${selected.has(day) ? ' checked' : ''}>
    <span>${day} dia${day === 1 ? '' : 's'}</span>
  </label>`).join('')}</div>`;
}

function waRuleWhenFields(rule) {
  const block = (type, content) => `<div class="wa-when-block" data-wa-when="${type}" hidden>${content}</div>`;
  const groups = typeof GROUPS !== 'undefined' ? GROUPS : [];
  const groupOptions = groups.map(group => `<option value="${esc(group.id)}"${rule.groupId === group.id ? ' selected' : ''}>${esc(group.name)}</option>`).join('');
  const discover = (text) => `<label class="check-item check-item-stack"><input type="checkbox" name="onDiscover"${rule.onDiscover ? ' checked' : ''}><span class="check-box">${icon('check')}</span><span><strong>Assim que o Jaci souber</strong><span class="small muted">${esc(text)}</span></span></label>`;
  const onDay = `<label class="check-item check-item-stack"><input type="checkbox" name="onDay"${rule.onDay ? ' checked' : ''}><span class="check-box">${icon('check')}</span><span><strong>No dia do evento</strong><span class="small muted">Uma mensagem no dia marcado.</span></span></label>`;
  const onlyNew = `<label class="check-item check-item-stack"><input type="checkbox" name="onlyNew"${rule.onlyNew !== false ? ' checked' : ''}><span class="check-box">${icon('check')}</span><span><strong>Somente para o que aparecer a partir de agora</strong><span class="small muted">Desmarcado, avisa também o que o Jaci já conhece hoje.</span></span></label>`;

  return `
    ${block('consultas', `
      ${discover('Quando um agendamento novo entra na Minha agenda ou no SISS.')}
      <label class="field"><span>Com quantos dias de antecedência</span>${waRuleDaysChips(rule)}<span class="field-hint">O Jaci envia em cada dia marcado, se ainda não tiver avisado dentro do intervalo mínimo.</span></label>
      ${onDay}
      ${onlyNew}
    `)}
    ${block('faltas', `
      <div class="form-grid">
        <label class="field"><span>Enviar depois de</span>
          <select class="select input-block" name="waitHours">
            ${[6, 12, 24, 48, 72].map(hours => `<option value="${hours}"${Number(rule.waitHours) === hours ? ' selected' : ''}>${hours} horas após o horário</option>`).join('')}
          </select>
        </label>
      </div>
      <p class="wa-rule-note">${icon('info')}<span>O Jaci só avisa depois desse tempo e somente se a pessoa não tiver sido atendida no mesmo dia. Se ela chegou atrasada, foi encaixada ou teve outro atendimento, o aviso não é enviado.</span></p>
    `)}
    ${block('cancelamentos', `
      <label class="check-item check-item-stack"><input type="checkbox" name="onlyWithReplacement"${rule.onlyWithReplacement ? ' checked' : ''}><span class="check-box">${icon('check')}</span><span><strong>Avisar só quando já houver outra consulta marcada</strong><span class="small muted">Usa a próxima consulta da pessoa como substituta.</span></span></label>
      <label class="check-item check-item-stack"><input type="checkbox" name="mergeReplacement"${rule.mergeReplacement ? ' checked' : ''}><span class="check-box">${icon('check')}</span><span><strong>Incluir a nova data na mesma mensagem</strong><span class="small muted">Uma mensagem só, com a data antiga e a nova.</span></span></label>
      <p class="wa-rule-note">${icon('info')}<span>O aviso sai quando o status mudar para cancelado, na Minha agenda ou no SISS.</span></p>
    `)}
    ${block('grupos', `
      <div class="form-grid">
        <label class="field"><span>Grupo</span><select class="select input-block" name="groupId"><option value="">Todos os grupos</option>${groupOptions}</select></label>
        <label class="field"><span>Assunto</span>
          <select class="select input-block" name="eventMode">
            <option value="next"${rule.eventMode !== 'cancelled' ? ' selected' : ''}>Próxima data agendada</option>
            <option value="cancelled"${rule.eventMode === 'cancelled' ? ' selected' : ''}>Próxima data cancelada</option>
          </select>
        </label>
      </div>
      ${discover('Quando uma data nova entra no grupo.')}
      <label class="field"><span>Com quantos dias de antecedência</span>${waRuleDaysChips(rule)}</label>
      ${onDay}
    `)}
    ${block('grupos-siss', `
      <div class="form-grid">
        <label class="field"><span>Grupo</span><select class="select input-block" name="groupId"><option value="">Todos os grupos</option>${groupOptions}</select></label>
        <label class="field"><span>Número que recebe o resumo</span><input class="input" name="notifyPhone" value="${esc(rule.notifyPhone || '')}" placeholder="(11) 90000-0000"></label>
      </div>
      <p class="wa-rule-note">${icon('info')}<span>Uma mensagem por encontro com falta. Serve para a equipe saber quem faltou em Gestantes, Bebês ou outro grupo.</span></p>
    `)}
    ${block('guias-pendentes', `
      ${discover('Quando uma guia entra no Jaci ainda com a equipe.')}
      <label class="field"><span>Com quantos dias de antecedência do exame</span>${waRuleDaysChips(rule)}</label>
      ${onDay}
      ${onlyNew}
    `)}
    ${block('guias-entregues', `
      ${discover('Quando a guia é marcada como entregue.')}
      <label class="field"><span>Com quantos dias de antecedência do exame</span>${waRuleDaysChips(rule)}</label>
      ${onDay}
      ${onlyNew}
    `)}
    ${block('cadastros', `
      <div class="form-grid">
        <label class="field"><span>Número que recebe os avisos</span><input class="input" name="notifyPhone" value="${esc(rule.notifyPhone || '')}" placeholder="(11) 90000-0000"></label>
        <label class="field"><span>Formato</span>
          <select class="select input-block" name="digest">
            <option value="single"${rule.digest !== 'individual' ? ' selected' : ''}>Uma mensagem com todos os eventos</option>
            <option value="individual"${rule.digest === 'individual' ? ' selected' : ''}>Uma mensagem por evento</option>
          </select>
        </label>
      </div>
      <p class="wa-rule-note">${icon('info')}<span>O Jaci compara a base a cada conferência e avisa só quando um dado de uma ficha que já existia muda. Cadastro novo ou que saiu da base não entra neste aviso.</span></p>
    `)}
    ${block('avulsa', `
      <label class="field"><span>Começar a enviar</span><input class="input" type="datetime-local" name="startAt" value="${esc(rule.startAt || '')}"><span class="field-hint">Deixe em branco para começar agora. A campanha entra na fila e respeita a cota e o intervalo entre mensagens.</span></label>
      <p class="wa-rule-note">${icon('info')}<span>É uma mensagem única para o público escolhido. Cada pessoa recebe uma vez; o Jaci não repete para quem já recebeu.</span></p>
    `)}
  `;
}

function waRuleAdvancedFields(rule) {
  const future = WA_RULE_FUTURE_TYPES.includes(rule.type);
  return `<details class="wa-rule-advanced">
    <summary>${icon('settings')}Conta e intervalos</summary>
    <div class="form-grid">
      <label class="field"><span>Conta principal</span>
        <select class="select input-block" name="account">
          <option value="auto"${rule.account === 'auto' ? ' selected' : ''}>Automática (mais cota livre)</option>
          ${Object.keys(waRulesEnsure().accounts).map(alias => `<option value="${esc(alias)}"${rule.account === alias ? ' selected' : ''}>${esc(waContaLabel(alias))}</option>`).join('')}
        </select>
      </label>
      <label class="field"><span>Intervalo mínimo entre mensagens para a mesma pessoa</span>
        <select class="select input-block" name="minHoursBetween">
          ${[0, 6, 12, 24, 48, 72, 120].map(hours => `<option value="${hours}"${Number(rule.minHoursBetween) === hours ? ' selected' : ''}>${hours ? `${hours} horas` : 'Sem intervalo'}</option>`).join('')}
        </select>
        <span class="field-hint">Evita dois avisos seguidos para a mesma pessoa.</span>
      </label>
      <label class="field" data-wa-before-field${future ? '' : ' hidden'}><span>Não avisar faltando menos de</span>
        <select class="select input-block" name="minHoursBefore">
          ${[0, 1, 2, 4, 6, 12, 24].map(hours => `<option value="${hours}"${Number(rule.minHoursBefore) === hours ? ' selected' : ''}>${hours ? `${hours} horas do evento` : 'Sem limite'}</option>`).join('')}
        </select>
        <span class="field-hint">Evita avisar em cima do horário, por exemplo às 7h para uma consulta às 8h.</span>
      </label>
      <label class="check-item check-item-stack"><input type="checkbox" name="fallback"${rule.fallback !== false ? ' checked' : ''}><span class="check-box">${icon('check')}</span><span><strong>Usar outra conta se a cota acabar</strong><span class="small muted">Desmarcado, a programação espera a conta principal liberar.</span></span></label>
    </div>
  </details>`;
}

function waRulePreviewText(rule) {
  const patients = typeof PATIENTS !== 'undefined' ? PATIENTS : [];
  const sample = patients.find(patient => patient.phone && patient.name) || { name: 'Pessoa atendida', cadastro: '', phone: '' };
  const unit = (state.integrations && state.integrations.siss && state.integrations.siss.unit) || 'Unidade de Saúde';
  const group = (rule.groupId && typeof groupById === 'function' ? groupById(rule.groupId) : null) ||
    (typeof GROUPS !== 'undefined' && GROUPS[0]) || { name: 'Grupo', nextDate: addDays(TODAY, 2), nextTime: '14:00', attendance: {} };
  const absent = Object.keys(group.attendance || {}).filter(name => group.attendance[name] === 'falta').slice(0, 3);
  let event = { date: addDays(TODAY, 2), start: '09:00', place: unit };
  if (rule.type === 'faltas') event = { date: addDays(TODAY, -1), start: '09:00', place: unit };
  if (rule.type === 'grupos') {
    event = { date: waRuleGroupNextDate(group) || addDays(TODAY, 2), start: group.nextTime || '14:00', group, faltantes: absent.length ? absent : ['…'] };
  }
  if (rule.type === 'grupos-siss') {
    event = { date: group.lastMeetingDate || addDays(TODAY, -1), start: group.nextTime || '14:00', group, faltantes: absent.length ? absent : ['…'] };
  }
  if (rule.type === 'guias-pendentes' || rule.type === 'guias-entregues') {
    const guide = (Array.isArray(state.examGuides) ? state.examGuides : [])[0] || {};
    event = {
      date: guide.data || addDays(TODAY, 2),
      start: guide.hora || '08:00',
      guide: { exame: guide.exame || 'Exame', local: guide.local || unit, data: guide.data || addDays(TODAY, 2), hora: guide.hora || '08:00' }
    };
  }
  if (rule.type === 'cancelamentos') {
    event = {
      date: addDays(TODAY, 3), start: '10:00', place: unit,
      replacement: { date: addDays(TODAY, 5), start: '14:00' }
    };
  }
  let text = waRuleRender(rule, { patient: sample, event });
  if (rule.type === 'cadastros') {
    text = text
      .replace(/\{evento\}/gi, `Novo cadastro: ${sample.name}`)
      .replace(/\{detalhes\}/gi, waCadastroDetail(sample) || 'dados do cadastro');
  }
  return text;
}

function waRulePreviewInner(rule) {
  const text = waRulePreviewText(rule);
  return `<div class="wa-msg-preview-head"><span class="wa-msg-dot"></span>Prévia da mensagem</div>
    <div class="wa-msg-bubble">${text ? esc(text).replace(/\n/g, '<br>') : '<span class="muted">Escreva a mensagem para ver a prévia.</span>'}</div>`;
}

function waRulePreviewHtml(rule) {
  return `<div class="wa-msg-preview" data-wa-preview>${waRulePreviewInner(rule)}</div>`;
}

function waRuleFormValues(form) {
  const data = new FormData(form);
  const type = String(data.get('type') || form.dataset.type || 'consultas');
  /* Cada tipo tem o seu próprio bloco de "quando". Ler só o bloco ativo
     evita que valores duplicados de blocos escondidos se misturem. */
  const block = form.querySelector(`[data-wa-when="${type}"]`);
  const field = name => (block ? block.querySelector(`[name="${name}"]`) : null);
  const text = name => {
    const input = field(name);
    return input ? String(input.value || '') : '';
  };
  const check = name => {
    const input = field(name);
    return Boolean(input && input.checked);
  };
  const scopeMode = String(data.get('scopeMode') || 'all');
  const scopeValue = scopeMode === 'area' ? data.get('scopeArea')
    : scopeMode === 'microarea' ? data.get('scopeMicro')
      : scopeMode === 'queue' ? data.get('scopeQueue')
        : scopeMode === 'group' ? data.get('scopeGroup')
          : '';
  const days = block ? [...block.querySelectorAll('input[name="daysBefore"]:checked')] : [];
  return {
    type,
    title: String(data.get('title') || '').trim(),
    source: String(data.get('source') || 'ambas'),
    scope: { mode: scopeMode, value: String(scopeValue || '') },
    minAge: String(data.get('minAge') || ''),
    maxAge: String(data.get('maxAge') || ''),
    sex: String(data.get('sex') || ''),
    condition: String(data.get('condition') || ''),
    account: String(data.get('account') || 'auto'),
    fallback: Boolean(data.get('fallback')),
    text: String(data.get('text') || ''),
    onDiscover: check('onDiscover'),
    daysBefore: days.map(input => Number(input.value)).filter(value => Number.isFinite(value) && value > 0),
    onDay: check('onDay'),
    onlyNew: field('onlyNew') ? check('onlyNew') : true,
    waitHours: Number(text('waitHours')) || 12,
    onlyWithReplacement: check('onlyWithReplacement'),
    mergeReplacement: check('mergeReplacement'),
    minHoursBetween: Number(data.get('minHoursBetween')) || 0,
    minHoursBefore: WA_RULE_FUTURE_TYPES.includes(type) ? (Number(data.get('minHoursBefore')) || 0) : 0,
    groupId: text('groupId'),
    eventMode: text('eventMode') || 'next',
    notifyPhone: text('notifyPhone').trim(),
    digest: text('digest') || 'single',
    startAt: text('startAt')
  };
}

function waSyncRuleForm(form) {
  if (!form) return;
  const checked = form.querySelector('input[name="type"]:checked');
  const type = checked ? checked.value : (form.dataset.type || 'consultas');
  const meta = WA_RULE_TYPE_META[type] || {};
  const previous = form.dataset.lastType || type;
  form.querySelectorAll('[data-wa-when]').forEach(block => {
    block.hidden = block.dataset.waWhen !== type;
  });
  form.querySelectorAll('.wa-event-card').forEach(card => {
    const radio = card.querySelector('input[name="type"]');
    card.classList.toggle('is-selected', Boolean(radio && radio.checked));
  });
  const sourceField = form.querySelector('[data-wa-source-field]');
  if (sourceField) sourceField.hidden = !WA_RULE_AGENDA_TYPES.includes(type);
  const audience = form.querySelector('[data-wa-audience-section]');
  if (audience) audience.hidden = type === 'grupos-siss';
  const refine = form.querySelector('[data-wa-audience-refine]');
  if (refine) refine.hidden = type === 'cadastros' || type === 'grupos-siss';
  const stepLabel = form.querySelector('[data-wa-step3-label]');
  if (stepLabel) stepLabel.textContent = type === 'cadastros' ? 'Onde vale' : 'Quem recebe';
  const scopeSection = form.querySelector('[data-wa-scope-section]');
  if (scopeSection) scopeSection.hidden = type === 'grupos' || type === 'grupos-siss';
  const scope = form.querySelector('[data-wa-rule-scope]');
  form.querySelectorAll('[data-wa-scope-option="queue"], [data-wa-scope-option="group"]').forEach(option => {
    option.hidden = type === 'cadastros';
  });
  if (scope && type === 'cadastros' && ['queue', 'group'].includes(scope.value)) scope.value = 'all';
  const mode = scope ? scope.value : 'all';
  form.querySelectorAll('[data-wa-scope-field]').forEach(field => {
    field.hidden = field.dataset.waScopeField !== mode;
  });
  const beforeField = form.querySelector('[data-wa-before-field]');
  if (beforeField) beforeField.hidden = !WA_RULE_FUTURE_TYPES.includes(type);
  /* Ao trocar de evento, os campos que só existem em um tipo ganham o
     padrão sensato daquele tipo, desde que a pessoa ainda não os tenha
     ajustado. */
  const waitField = form.querySelector('select[name="waitHours"]');
  if (waitField && type === 'faltas' && previous !== 'faltas' && form.dataset.waitTouched !== 'true') {
    waitField.value = '12';
  }
  const beforeSelect = form.querySelector('select[name="minHoursBefore"]');
  if (beforeSelect && WA_RULE_FUTURE_TYPES.includes(type) && !WA_RULE_FUTURE_TYPES.includes(previous) && form.dataset.beforeTouched !== 'true') {
    beforeSelect.value = '2';
  }
  /* Ao alternar entre encontro e falta no grupo, o grupo escolhido continua. */
  if (['grupos', 'grupos-siss'].includes(type) && ['grupos', 'grupos-siss'].includes(previous) && type !== previous) {
    const from = form.querySelector(`[data-wa-when="${previous}"] select[name="groupId"]`);
    const to = form.querySelector(`[data-wa-when="${type}"] select[name="groupId"]`);
    if (from && to && from.value) to.value = from.value;
  }
  /* Nome e texto acompanham o tipo enquanto a pessoa não os edita. */
  const title = form.querySelector('input[name="title"]');
  if (title && title.dataset.waAutoTitle !== 'false' && previous !== type) {
    title.value = meta.title || 'Nova programação';
  }
  const text = form.querySelector('textarea[name="text"]');
  if (text && (text.dataset.autoText !== 'false')) {
    if (!text.value.trim() || text.value === (WA_RULE_TEXT[previous] || '')) text.value = WA_RULE_TEXT[type] || '';
  }
  form.dataset.type = type;
  form.dataset.lastType = type;
  waUpdateRulePreview(form);
}

function waUpdateRulePreview(form) {
  if (!form) return;
  const box = form.querySelector('[data-wa-preview]');
  if (!box) return;
  const rule = waRuleFormValues(form);
  box.innerHTML = waRulePreviewInner(rule);
  const count = form.querySelector('[data-wa-charcount]');
  if (count) count.textContent = `${rule.text.length} caractere${rule.text.length === 1 ? '' : 's'}`;
  const audience = form.querySelector('[data-wa-audience-count]');
  if (audience) audience.outerHTML = waRuleAudienceCountHtml(rule);
}

function waOpenRuleModal(type, id, preset) {
  waRulesEnsure();
  const existing = id ? waRulesEnsure().rules.find(rule => rule.id === id) : null;
  const base = existing
    ? Object.assign(waRuleDefaults(existing.type), existing)
    : Object.assign(waRuleDefaults(type || 'consultas'), preset || {});
  const rule = Object.assign(waRuleDefaults(base.type), base);
  const meta = WA_RULE_TYPE_META[rule.type] || {};
  showModal({
    title: existing ? 'Editar programação' : 'Nova programação',
    subtitle: existing ? 'Ajuste o que acontece, quem recebe e o que a pessoa lê.' : 'Quatro passos: o que acontece, quando avisar, quem recebe e a mensagem.',
    size: 'modal-lg',
    body: `<form class="form-stack wa-rule-form" data-wa-form="rule" data-type="${esc(rule.type)}" data-id="${esc(rule.id || '')}" id="wa-rule-form">
      <label class="field"><span>Nome da programação</span><input class="input" name="title" value="${esc(rule.title)}" data-wa-auto-title="${!existing || rule.title === ((WA_RULE_TYPE_META[existing.type] || {}).title || '') ? 'true' : 'false'}" required></label>

      <section class="wa-form-section">
        <h4><span class="wa-step">1</span>O que acontece</h4>
        ${waRuleEventCards(rule)}
      </section>

      <section class="wa-form-section">
        <h4><span class="wa-step">2</span>Quando avisar</h4>
        <label class="field" data-wa-source-field><span>De onde vêm os agendamentos</span>
          <select class="select input-block" name="source">
            <option value="ambas"${rule.source !== 'siss' && rule.source !== 'propria' ? ' selected' : ''}>Minha agenda + SISS</option>
            <option value="propria"${rule.source === 'propria' ? ' selected' : ''}>Só Minha agenda</option>
            <option value="siss"${rule.source === 'siss' ? ' selected' : ''}>Só agenda do SISS</option>
          </select>
          <span class="field-hint">A Minha agenda é a que você marca e acompanha aqui. O SISS traz as consultas da unidade.</span>
        </label>
        ${waRuleWhenFields(rule)}
      </section>

      <section class="wa-form-section" data-wa-audience-section>
        <h4><span class="wa-step">3</span><span data-wa-step3-label>Quem recebe</span></h4>
        ${waRuleScopeFields(rule)}
        ${waRuleAudienceFields(rule)}
      </section>

      <section class="wa-form-section">
        <h4><span class="wa-step">4</span>Mensagem</h4>
        <label class="field"><span>Texto que a pessoa recebe</span>
          <textarea class="input input-block" name="text" rows="5" required>${esc(rule.text)}</textarea>
          <span class="field-hint">Variáveis: {primeiro}, {nome}, {data}, {hora}, {local}, {profissional}, {cadastro}, {unidade}, {chegar}, {grupo}, {exame}, {local_exame}, {faltantes}, {nova_data}, {nova_hora}. <span data-wa-charcount></span></span>
        </label>
        <div class="wa-var-chips">
          ${['{primeiro}', '{nome}', '{cadastro}', '{data}', '{hora}', '{local}', '{profissional}', '{unidade}', '{grupo}', '{exame}', '{nova_data}'].map(variable => `<button class="wa-var-chip" data-wa-action="rule-insert-var" data-var="${esc(variable)}" type="button">${esc(variable)}</button>`).join('')}
        </div>
        ${waRulePreviewHtml(rule)}
      </section>

      ${waRuleAdvancedFields(rule)}
    </form>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" type="submit" form="wa-rule-form">${existing ? 'Salvar programação' : 'Criar programação'}</button>`
  });
  waSyncRuleForm(document.getElementById('wa-rule-form'));
}

function waSyncRuleScope(form) {
  waSyncRuleForm(form);
}

document.addEventListener('change', event => {
  const form = event.target.closest('[data-wa-form="rule"]');
  if (!form) return;
  if (event.target.matches('select[name="waitHours"]')) form.dataset.waitTouched = 'true';
  if (event.target.matches('select[name="minHoursBefore"]')) form.dataset.beforeTouched = 'true';
  if (event.target.matches('input[name="type"]') || event.target.matches('[data-wa-rule-scope]')) {
    waSyncRuleForm(form);
    return;
  }
  waUpdateRulePreview(form);
});

document.addEventListener('input', event => {
  const form = event.target.closest('[data-wa-form="rule"]');
  if (!form) return;
  if (event.target.matches('textarea[name="text"]')) {
    event.target.dataset.autoText = 'false';
    waUpdateRulePreview(form);
    return;
  }
  if (event.target.matches('input[name="title"]')) {
    event.target.dataset.waAutoTitle = 'false';
    return;
  }
  if (event.target.matches('[data-wa-rule-scope]')) {
    waSyncRuleForm(form);
    return;
  }
  waUpdateRulePreview(form);
});

document.addEventListener('submit', event => {
  const form = event.target.closest('[data-wa-form="rule"]');
  if (!form) return;
  event.preventDefault();
  const wa = waRulesEnsure();
  const values = waRuleFormValues(form);
  const id = form.dataset.id || '';
  const existing = id ? wa.rules.find(rule => rule.id === id) : null;
  const type = values.type;

  if (!values.title) { toast('Dê um nome para a programação.', 'error'); return; }
  if (!values.text) { toast('Escreva a mensagem que a pessoa vai receber.', 'error'); return; }
  if (['grupos-siss', 'cadastros'].includes(type) && !values.notifyPhone) {
    toast('Informe o número que recebe o aviso.', 'error');
    return;
  }
  if (['area', 'microarea', 'queue', 'group'].includes(values.scope.mode) && !values.scope.value) {
    toast(values.scope.mode === 'queue' ? 'Escolha a fila da Minha agenda.'
      : values.scope.mode === 'group' ? 'Escolha o grupo.'
        : 'Escolha a área ou microárea.', 'error');
    return;
  }
  if (WA_RULE_FUTURE_TYPES.includes(type) && !values.onDiscover && !values.daysBefore.length && !values.onDay) {
    toast('Escolha pelo menos um momento para avisar: assim que aparecer, alguns dias antes ou no dia.', 'error');
    return;
  }

  const rule = existing || waRuleDefaults(type);
  const previousType = existing ? existing.type : '';
  const previousScope = existing ? JSON.stringify(existing.scope || {}) : '';
  const previousSource = existing ? (existing.source || 'ambas') : '';
  Object.assign(rule, values);
  rule.type = type;
  /* Grupos escolhem o público pela própria lista de participantes. O
     "Cadastro mudou" mantém o território escolhido para filtrar as
     mudanças que entram no resumo. */
  if (type === 'grupos' || type === 'grupos-siss') {
    rule.scope = { mode: 'all', value: '' };
  }
  /* "Só o que aparecer a partir de agora" só existe onde faz sentido. */
  if (!['consultas', 'guias-pendentes', 'guias-entregues'].includes(type)) {
    rule.onlyNew = false;
  }
  if (type !== 'cancelamentos') {
    rule.onlyWithReplacement = false;
    rule.mergeReplacement = false;
  }
  if (type !== 'avulsa') rule.startAt = '';
  if (!existing) {
    rule.id = `wr-${Date.now().toString(36)}`;
    rule.createdAt = new Date().toISOString();
    rule.enabled = true;
    wa.rules.unshift(rule);
    if (Array.isArray(wa.deletedRules)) wa.deletedRules = wa.deletedRules.filter(item => item !== rule.id);
  }
  /* Se o tipo, a fonte ou o público mudou, a linha de base é refeita para
     não tratar eventos antigos como se já tivessem sido avisados. */
  if (!existing || previousType !== type || previousScope !== JSON.stringify(rule.scope) || previousSource !== (rule.source || 'ambas')) {
    delete wa.ruleBaseline[rule.id];
  }
  if (typeof savePrefs === 'function') savePrefs();
  closeModal();
  if (typeof render === 'function') render(true);
  toast(existing ? 'Programação atualizada.' : 'Programação criada.');
});

async function waRulesHandleAction(action, dataset) {
  const wa = waRulesEnsure();
  if (action === 'rule-new') {
    waOpenRuleModal(dataset.type || 'consultas', '');
    return true;
  }
  if (action === 'rule-preset') {
    const preset = WA_RULE_PRESETS.find(item => item.id === dataset.preset);
    if (preset) waOpenRuleModal(preset.type, '', Object.assign({}, preset.values, { title: preset.title }));
    return true;
  }
  if (action === 'rule-edit') {
    const rule = wa.rules.find(item => item.id === dataset.id);
    if (rule) waOpenRuleModal(rule.type, rule.id);
    return true;
  }
  if (action === 'rule-filter') {
    wa.ui.rulesStatus = ['todas', 'ativas', 'pausadas'].includes(dataset.status) ? dataset.status : 'todas';
    if (typeof savePrefs === 'function') savePrefs();
    if (typeof render === 'function') render(true);
    return true;
  }
  if (action === 'rule-insert-var') {
    const form = document.getElementById('wa-rule-form');
    const field = form ? form.querySelector('textarea[name="text"]') : null;
    if (field && dataset.var) {
      const start = field.selectionStart == null ? field.value.length : field.selectionStart;
      const end = field.selectionEnd == null ? start : field.selectionEnd;
      field.value = `${field.value.slice(0, start)}${dataset.var}${field.value.slice(end)}`;
      field.dataset.autoText = 'false';
      field.focus();
      field.setSelectionRange(start + dataset.var.length, start + dataset.var.length);
      waUpdateRulePreview(form);
    }
    return true;
  }
  if (action === 'rule-run') {
    await waRunRule(dataset.id, 200);
    if (typeof render === 'function') render(true);
    return true;
  }
  if (action === 'rule-toggle') {
    const rule = wa.rules.find(item => item.id === dataset.id);
    if (rule) {
      rule.enabled = rule.enabled === false;
      if (typeof savePrefs === 'function') savePrefs();
      if (typeof render === 'function') render(true);
      toast(rule.enabled ? 'Programação reativada.' : 'Programação pausada.');
    }
    return true;
  }
  if (action === 'rule-delete') {
    const index = wa.rules.findIndex(item => item.id === dataset.id);
    if (index >= 0 && confirm('Excluir esta programação? O histórico do que já foi enviado continua.')) {
      const rule = wa.rules[index];
      wa.rules.splice(index, 1);
      delete wa.ruleSent[rule.id];
      delete wa.ruleBaseline[rule.id];
      delete wa.ruleLast[rule.id];
      if (!Array.isArray(wa.deletedRules)) wa.deletedRules = [];
      if (!wa.deletedRules.includes(rule.id)) wa.deletedRules.push(rule.id);
      if (typeof savePrefs === 'function') savePrefs();
      if (typeof render === 'function') render(true);
      toast('Programação excluída.');
    }
    return true;
  }
  return false;
}

/* Relógio próprio das regras. */
setInterval(() => {
  try { if (typeof state !== 'undefined' && state.wa) waTickRules(); } catch (error) { }
}, 60000);

setTimeout(() => {
  try { if (typeof state !== 'undefined' && state.wa) waTickRules(); } catch (error) { }
}, 20000);
