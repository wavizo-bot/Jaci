'use strict';

/* ============================================================
   Visita em Dia — núcleo absorvido pelo Jaci
   ------------------------------------------------------------
   Instrumento Savassi/AD1 versionado, avaliação com rascunho e
   ficha impressa, planos de visita por prioridade/frequência e
   agenda de visitas por dias e capacidade da equipe.
   ============================================================ */

const DOMICILIO_SCHEMA = 1;
const DOMICILIO_PRINT_CSS = `
  body { font-family: "Segoe UI", Arial, sans-serif; color: #24322b; margin: 30px; font-size: 11px; line-height: 1.45; }
  h1 { font-family: Georgia, serif; font-size: 22px; margin: 0 0 2px; }
  h2 { font-family: Georgia, serif; font-size: 15px; margin: 18px 0 6px; border-bottom: 1px solid #cfc9bb; padding-bottom: 3px; }
  h3 { font-size: 12px; margin: 12px 0 4px; }
  .muted { color: #6b7a70; }
  .head { border-bottom: 2px solid #174a3a; padding-bottom: 10px; margin-bottom: 14px; }
  .meta { display: flex; flex-wrap: wrap; gap: 4px 18px; margin: 8px 0 0; }
  .meta span { font-size: 10px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th { text-align: left; font-size: 9px; text-transform: uppercase; letter-spacing: .06em; color: #6b7a70; border-bottom: 1px solid #c9c4b7; padding: 5px 6px; }
  td { padding: 5px 6px; border-bottom: 1px solid #e2ded3; vertical-align: top; }
  .q { margin: 7px 0; page-break-inside: avoid; }
  .q strong { font-size: 11px; }
  .q small { color: #6b7a70; display: block; }
  .answer { margin-top: 2px; }
  .score { font-weight: 700; }
  .total { margin-top: 10px; border: 1px solid #c9c4b7; border-radius: 6px; padding: 8px 10px; display: flex; justify-content: space-between; gap: 12px; }
  .total strong { font-size: 16px; }
  .note { background: #f4efe3; border-radius: 6px; padding: 8px 10px; margin-top: 12px; color: #4d5b52; white-space: pre-wrap; }
  .sign { display: flex; gap: 30px; margin-top: 36px; }
  .sign div { flex: 1; border-top: 1px solid #24322b; padding-top: 4px; font-size: 10px; color: #6b7a70; }
  .box { border: 1px solid #9a9486; width: 11px; height: 11px; display: inline-block; margin-right: 5px; vertical-align: -1px; }
  .line { border-bottom: 1px solid #9a9486; display: inline-block; min-width: 180px; }
  .late { color: #a04a2f; font-weight: 700; }
  .foot { margin-top: 20px; font-size: 9px; color: #6b7a70; }
  @media print { body { margin: 14mm; } }
`;

/* ---------- Instrumento padrão ---------- */

function domOption(id, text, points) {
  return { id, text, points };
}

function domQuestion(id, text, help, options) {
  return { id, text, help, type: 'single', allowBlank: true, options };
}

function domClassification(id, label, min, max, frequencyDays, priority, description, professionalFrequencies) {
  return { id, label, min, max, frequencyDays, priority, description, professionalFrequencies };
}

function domicilioDefaultInstrument() {
  const now = new Date().toISOString();
  return {
    id: 'inst-savassi',
    name: 'Complexidade em atenção domiciliar',
    description: 'Escala de complexidade do paciente em AD1 (Savassi et al., 2012), com espaço para registrar o contexto da visita.',
    version: 1,
    source: 'Savassi LCM et al., 2012; Caderno de Atenção Domiciliar, Ministério da Saúde, 2013.',
    createdAt: now,
    updatedAt: now,
    active: true,
    sections: [
      {
        id: 'sec-contexto',
        title: 'Contexto da visita',
        description: 'Registre o que motivou a visita e o que a equipe encontrou. Estas respostas não pontuam; elas ajudam a justificar o cuidado.',
        questions: [
          {
            id: 'q-motivo',
            text: 'Por que este paciente precisa de visita domiciliar?',
            help: 'Marque quantas alternativas fizerem sentido. Se não souber, deixe em branco e retome depois.',
            type: 'multi',
            allowBlank: true,
            options: [
              domOption('o-motivo-locomocao', 'Dificuldade de locomoção até a unidade', 0),
              domOption('o-motivo-leito', 'Restrição ao leito ou ao lar', 0),
              domOption('o-motivo-pos-hospital', 'Pós-hospitalização', 0),
              domOption('o-motivo-paliativo', 'Cuidado paliativo', 0),
              domOption('o-motivo-dispositivo', 'Uso de dispositivo (sonda, traqueostomia, oxigênio etc.)', 0),
              domOption('o-motivo-social', 'Vulnerabilidade social', 0),
              domOption('o-motivo-outro', 'Outro motivo', 0)
            ]
          },
          {
            id: 'q-condicoes',
            text: 'O que a equipe encontrou no domicílio?',
            help: 'Marque o que já se sabe. Pode ficar em branco.',
            type: 'multi',
            allowBlank: true,
            options: [
              domOption('o-cond-cuidador', 'Cuidador familiar presente', 0),
              domOption('o-cond-sozinho', 'Mora sozinho ou sem apoio regular', 0),
              domOption('o-cond-sonda-vesical', 'Sonda vesical', 0),
              domOption('o-cond-sonda-enteral', 'Sonda enteral', 0),
              domOption('o-cond-traqueo', 'Traqueostomia', 0),
              domOption('o-cond-oxigenio', 'Oxigenoterapia', 0),
              domOption('o-cond-vm', 'Ventilação mecânica', 0),
              domOption('o-cond-lesao', 'Lesão por pressão', 0),
              domOption('o-cond-cateter', 'Cateter', 0),
              domOption('o-cond-ostomia', 'Ostomia', 0),
              domOption('o-cond-cognicao', 'Demência ou comprometimento cognitivo', 0),
              domOption('o-cond-quedas', 'Quedas recentes', 0),
              domOption('o-cond-poli', 'Polifarmácia (5 ou mais medicamentos)', 0)
            ]
          },
          {
            id: 'q-observacoes',
            text: 'O que mais a equipe precisa lembrar sobre esta visita?',
            help: 'Um registro curto e humano. Pode ficar em branco.',
            type: 'text',
            allowBlank: true
          }
        ]
      },
      {
        id: 'sec-capacidade',
        title: 'Capacidade e saúde',
        description: 'Nove critérios da escala de Savassi. Cada resposta vale de 0 a 3; o total orienta o nível de cuidado.',
        questions: [
          domQuestion('q-avdb', 'Atividades básicas da vida diária (AVD básicas)', 'Banho, vestir-se, transferir-se, usar o banheiro, continência e alimentação.', [
            domOption('o-avdb-0', 'Independente para as seis atividades', 0),
            domOption('o-avdb-1', 'Depende de ajuda em até 2 atividades', 1),
            domOption('o-avdb-2', 'Depende de ajuda em 3 ou 4 atividades', 2),
            domOption('o-avdb-3', 'Depende de ajuda em 5 ou 6 atividades', 3)
          ]),
          domQuestion('q-avdi', 'Atividades instrumentais da vida diária (AVD instrumentais)', 'Sair de casa, fazer compras, preparar refeições, cuidar da casa e administrar finanças.', [
            domOption('o-avdi-0', 'Sai de casa sem ajuda e administra as finanças', 0),
            domOption('o-avdi-1', 'Precisa de ajuda para sair ou para administrar as finanças', 1),
            domOption('o-avdi-2', 'Não sai de casa, mas realiza tarefas domésticas ou administra finanças', 2),
            domOption('o-avdi-3', 'Sem autonomia para as atividades instrumentais', 3)
          ]),
          domQuestion('q-cognicao', 'Função cognitiva e sensorial', 'Considere memória, orientação, comunicação, visão e audição.', [
            domOption('o-cogn-0', 'Sem alterações cognitivas ou sensoriais', 0),
            domOption('o-cogn-1', 'Alteração cognitiva ou sensorial', 1),
            domOption('o-cogn-2', 'Alteração cognitiva e sensorial', 2),
            domOption('o-cogn-3', 'Sem funcionalidade cognitiva (vida vegetativa)', 3)
          ]),
          domQuestion('q-framingham', 'Risco cardiovascular (escore de Framingham)', 'Use o risco de 10 anos. Se ainda não foi calculado, deixe em branco; não estime por impressão.', [
            domOption('o-fram-0', 'Baixo risco (< 10%)', 0),
            domOption('o-fram-1', 'Risco moderado (10 a 20%)', 1),
            domOption('o-fram-2', 'Alto risco (> 20%)', 2)
          ]),
          domQuestion('q-lesao', 'Lesão de pele', 'Inclui lesão por pressão, úlcera vascular ou ferida crônica.', [
            domOption('o-lesao-0', 'Ausente e sem fatores de risco', 0),
            domOption('o-lesao-1', 'Ausente, mas com fatores de risco', 1),
            domOption('o-lesao-2', 'Presente', 2)
          ]),
          domQuestion('q-imc', 'Estado nutricional (IMC)', 'O corte 22–27 é o do instrumento, voltado a idosos. Calcule o IMC e confirme a categoria; não classifique só pelo número.', [
            domOption('o-imc-0', 'Eutrófico (IMC 22–27)', 0),
            domOption('o-imc-1', 'Baixo peso (IMC < 20) ou sobrepeso (IMC ≥ 30)', 1),
            domOption('o-imc-2', 'Perda ponderal acentuada', 2),
            domOption('o-imc-3', 'Caquexia ou obesidade mórbida', 3)
          ]),
          domQuestion('q-incontinencia', 'Incontinência urinária', 'Funcional = perda urinária por dificuldade de chegar ao banheiro.', [
            domOption('o-inc-0', 'Ausente', 0),
            domOption('o-inc-1', 'Transitória', 1),
            domOption('o-inc-2', 'De esforço, urgência ou transbordamento', 2),
            domOption('o-inc-3', 'Funcional', 3)
          ]),
          domQuestion('q-humor', 'Humor e depressão (EDG)', 'Use a Escala de Depressão Geriátrica quando disponível. Em caso de risco de suicídio, siga o protocolo da unidade hoje.', [
            domOption('o-humor-0', 'Sem alterações', 0),
            domOption('o-humor-1', 'Fatores de risco ou sinais depressivos', 1),
            domOption('o-humor-2', 'Depressão clínica', 2),
            domOption('o-humor-3', 'Depressão com risco de suicídio', 3)
          ]),
          domQuestion('q-familia', 'Funcionalidade familiar', 'Considere o suporte disponível todos os dias, não apenas a presença de parentes.', [
            domOption('o-familia-0', 'Família funcional', 0),
            domOption('o-familia-1', 'Funcional, mas com poucos recursos', 1),
            domOption('o-familia-2', 'Disfuncional', 2),
            domOption('o-familia-3', 'Mora sozinho ou sem auxílio', 3)
          ])
        ]
      }
    ],
    classifications: [
      domClassification('c-sem-ad', 'Sem indicação de AD', 0, 3, 0, 0, 'Capacidade preservada ou baixo risco. Acompanhamento habitual da ESF. Se a equipe decidir visitar, crie um plano manual.'),
      domClassification('c-n1', 'Nível 1', 4, 6, 30, 1, 'ACS mensal; enfermagem trimestral; médico semestral. O plano da equipe usa a frequência mensal; os demais profissionais podem ser adicionados como planos específicos.', [
        { role: 'ACS', days: 30 }, { role: 'Enfermagem', days: 90 }, { role: 'Médico', days: 180 }
      ]),
      domClassification('c-n2', 'Nível 2', 7, 18, 30, 2, 'ACS mensal; enfermagem bimestral; médico quadrimestral; técnico quando indicado. O plano da equipe usa a frequência mensal.', [
        { role: 'ACS', days: 30 }, { role: 'Enfermagem', days: 60 }, { role: 'Médico', days: 120 }
      ]),
      domClassification('c-n3', 'Nível 3', 19, 999, 30, 3, 'ACS mensal; enfermagem mensal; médico bimestral; técnico e serviço social quando indicados. A literatura fala em maior que 19; o limite 19 é uma decisão local e pode ser ajustado.', [
        { role: 'ACS', days: 30 }, { role: 'Enfermagem', days: 30 }, { role: 'Médico', days: 60 }
      ])
    ]
  };
}

/* ---------- Estado ---------- */

function domicilioStore() {
  if (!state.domicilio || typeof state.domicilio !== 'object') {
    state.domicilio = {
      schema: DOMICILIO_SCHEMA,
      instrument: domicilioDefaultInstrument(),
      assessments: [],
      plans: [],
      visits: [],
      settings: {
        visitWeekdays: [1, 3],
        dailyCapacity: 4,
        horizonDays: 180,
        blockedDates: [],
        showScores: false,
        evaluator: ''
      }
    };
  }
  const store = state.domicilio;
  if (!store.instrument) store.instrument = domicilioDefaultInstrument();
  if (!Array.isArray(store.assessments)) store.assessments = [];
  if (!Array.isArray(store.plans)) store.plans = [];
  if (!Array.isArray(store.visits)) store.visits = [];
  if (!store.settings || typeof store.settings !== 'object') store.settings = {};
  const settings = store.settings;
  if (!Array.isArray(settings.visitWeekdays)) settings.visitWeekdays = [1, 3];
  if (!Array.isArray(settings.blockedDates)) settings.blockedDates = [];
  if (typeof settings.dailyCapacity !== 'number') settings.dailyCapacity = 4;
  if (typeof settings.horizonDays !== 'number') settings.horizonDays = 180;
  if (typeof settings.showScores !== 'boolean') settings.showScores = false;
  if (typeof settings.evaluator !== 'string') settings.evaluator = '';
  return store;
}

function domNextId(prefix, list) {
  const max = (list || []).reduce((value, item) => {
    const match = String(item.id || '').match(/(\d+)$/);
    return Math.max(value, match ? Number(match[1]) : 0);
  }, 0);
  return `${prefix}${max + 1}`;
}

function domTodayISO() {
  return toISO(new Date());
}

function domMaxISO(a, b) {
  if (!a) return b || '';
  if (!b) return a;
  return a > b ? a : b;
}

function domicilioInstrument() {
  return domicilioStore().instrument;
}

function domAllQuestions(instrument) {
  return (instrument.sections || []).reduce((list, section) => list.concat(section.questions || []), []);
}

function domFindClass(instrument, id) {
  if (!id) return null;
  return (instrument.classifications || []).find(item => item.id === id) || null;
}

function domIsScored(question) {
  if (question.type === 'number') return Boolean(question.bands && question.bands.length);
  if (question.type === 'text') return false;
  return (question.options || []).some(option => option.points || option.triggerClassificationId);
}

function domAnswerBlank(question, answer) {
  if (!answer) return true;
  if (question.type === 'text') return !String(answer.text || '').trim();
  if (question.type === 'number') return answer.number === null || answer.number === undefined || answer.number === '';
  return !(Array.isArray(answer.optionIds) && answer.optionIds.length);
}

function domSelectedOptions(question, answer) {
  if (!answer || !Array.isArray(answer.optionIds)) return [];
  const selected = new Set(answer.optionIds);
  return (question.options || []).filter(option => selected.has(option.id));
}

function domAnswerText(question, answer) {
  if (!answer || domAnswerBlank(question, answer)) return '';
  if (question.type === 'text') return String(answer.text || '').trim();
  if (question.type === 'number') return `${answer.number}${question.unit ? ` ${question.unit}` : ''}`;
  return domSelectedOptions(question, answer).map(option => option.text).join('; ');
}

function domPointsForAnswer(question, answer) {
  if (!answer || domAnswerBlank(question, answer)) return 0;
  if (question.type === 'number') {
    const value = Number(answer.number);
    const band = (question.bands || []).find(item => value >= item.min && value <= item.max);
    return band ? band.points : 0;
  }
  return domSelectedOptions(question, answer).reduce((sum, option) => sum + (Number(option.points) || 0), 0);
}

function domEvaluate(instrument, answers) {
  let total = 0;
  let answeredCount = 0;
  let blankScored = 0;
  let answeredScored = 0;
  const details = [];
  const forced = [];
  domAllQuestions(instrument).forEach(question => {
    const answer = answers[question.id];
    const blank = domAnswerBlank(question, answer);
    const scored = domIsScored(question);
    if (!blank) answeredCount += 1;
    if (blank && scored) blankScored += 1;
    if (!blank && scored) answeredScored += 1;
    const points = blank ? 0 : domPointsForAnswer(question, answer);
    total += points;
    if (!blank && (question.type === 'single' || question.type === 'multi')) {
      domSelectedOptions(question, answer).forEach(option => {
        if (option.triggerClassificationId) {
          const classification = domFindClass(instrument, option.triggerClassificationId);
          if (classification) forced.push(classification);
        }
      });
    }
    details.push({
      questionId: question.id,
      questionText: question.text,
      answerText: blank ? '' : domAnswerText(question, answer),
      points,
      blank,
      scored
    });
  });
  const ordered = (instrument.classifications || []).slice().sort((a, b) => a.min - b.min);
  const band = ordered.find(item => total >= item.min && total <= item.max) || null;
  const forcedClassification = forced.sort((a, b) => b.priority - a.priority)[0] || null;
  const classification = forcedClassification || band;
  return {
    total,
    answeredCount,
    answeredScored,
    totalQuestions: details.length,
    partial: blankScored > 0,
    classificationId: classification ? classification.id : '',
    classificationLabel: classification ? classification.label : '',
    forcedClassificationId: forcedClassification ? forcedClassification.id : '',
    details
  };
}

function domJustification(patient, instrument, result, classification, visitDate) {
  const parts = [];
  const answered = result.details.filter(detail => detail.scored && !detail.blank);
  const blanks = result.details.filter(detail => detail.blank);
  const birth = patient.birth || '';
  const age = birth ? `${ageYears(birth)} anos` : 'idade não informada';
  parts.push(`${patient.name}, ${age}. Avaliação de ${String(instrument.name || '').toLowerCase()} em ${fmtDate(visitDate || domTodayISO())} com ${result.answeredCount} de ${result.totalQuestions} perguntas respondidas${result.partial ? ' (avaliação parcial)' : ''}.`);
  if (classification) {
    parts.push(`Total: ${result.total} pontos — ${classification.label}.`);
  } else {
    parts.push(`Total: ${result.total} pontos — classificação ainda não definida.`);
  }
  if (result.forcedClassificationId) {
    const forced = domFindClass(instrument, result.forcedClassificationId);
    if (forced) parts.push(`A resposta de gatilho classifica o paciente como ${forced.label}, independentemente da soma dos demais critérios.`);
  }
  if (answered.length) {
    parts.push(`Critérios considerados: ${answered.map(detail => `${detail.questionText.replace(/\s*\(.*?\)\s*$/, '')}: ${detail.answerText} (${detail.points})`).join('; ')}.`);
  }
  if (blanks.length) {
    parts.push(`Ficaram em branco: ${blanks.map(detail => detail.questionText).join('; ')}. A equipe deve completar esses dados na próxima oportunidade.`);
  }
  if (classification) {
    if (classification.frequencyDays > 0) {
      parts.push(`Conduta sugerida: visita da equipe a cada ${classification.frequencyDays} dias. ${classification.description || ''}`.trim());
    } else {
      parts.push(`Conduta sugerida: sem plano domiciliar automático. ${classification.description || ''}`.trim());
    }
  }
  parts.push('A classificação é uma sugestão do instrumento; a decisão final e a frequência são do profissional responsável.');
  return parts.join('\n\n');
}

/* ---------- Membros, planos e visitas ---------- */

function domicilioMemberIds(group) {
  const ids = new Set();
  (group && group.carePeople || []).forEach(person => { if (person && person.patientId) ids.add(person.patientId); });
  (group && group.memberIds || []).forEach(id => { if (id) ids.add(id); });
  return ids;
}

function domicilioEnsurePlans(group) {
  const store = domicilioStore();
  const now = new Date().toISOString();
  let created = false;
  domicilioMemberIds(group).forEach(patientId => {
    if (!patientById(patientId)) return;
    const hasPlan = store.plans.some(plan => plan.patientId === patientId);
    const completed = store.assessments.some(item => item.patientId === patientId && item.status === 'completed');
    if (!hasPlan && !completed) {
      store.plans.push({
        id: domNextId('dplan', store.plans),
        patientId,
        kind: 'first',
        professionalName: '',
        frequencyDays: 0,
        priority: 10,
        active: true,
        createdAt: now,
        notes: ''
      });
      created = true;
    }
  });
  if (created) savePrefs();
}

function domicilioPatientPlans(patientId) {
  const store = domicilioStore();
  return store.plans.filter(plan => plan.patientId === patientId);
}

function domicilioActivePlan(patientId) {
  const plans = domicilioPatientPlans(patientId).filter(plan => plan.active);
  return plans.find(plan => plan.kind === 'routine') || plans.find(plan => plan.kind === 'first') || null;
}

function domicilioPlanDue(plan) {
  if (!plan) return '';
  if (plan.kind === 'routine' && Number(plan.frequencyDays) <= 0) return '';
  let due;
  if (plan.kind === 'first') {
    due = String(plan.createdAt || domTodayISO()).slice(0, 10);
  } else if (plan.lastVisitDate) {
    due = addDays(plan.lastVisitDate, Math.max(1, Number(plan.frequencyDays) || 30));
  } else {
    due = String(plan.createdAt || domTodayISO()).slice(0, 10);
  }
  return domMaxISO(due, plan.notBefore || '');
}

function domicilioPlanPriority(plan) {
  if (!plan) return 0;
  return plan.kind === 'first' ? 10 : Math.max(0, Number(plan.priority) || 0);
}

function domicilioLastDone(patientId) {
  const store = domicilioStore();
  return store.visits
    .filter(visit => visit.patientId === patientId && visit.status === 'done')
    .reduce((latest, visit) => domMaxISO(latest, visit.date), '');
}

function domicilioLatestAssessment(patientId) {
  const store = domicilioStore();
  return store.assessments
    .filter(item => item.patientId === patientId && item.status === 'completed')
    .sort((a, b) => String(b.completedAt || '').localeCompare(String(a.completedAt || '')))[0] || null;
}

function domicilioDraft(patientId) {
  const store = domicilioStore();
  return store.assessments.find(item => item.patientId === patientId && item.status === 'draft') || null;
}

function domicilioBuildSchedule(group, options = {}) {
  const store = domicilioStore();
  const settings = store.settings;
  const today = domTodayISO();
  const horizonDays = Math.max(1, Number(options.horizonDays || settings.horizonDays) || 180);
  const horizonEnd = addDays(today, horizonDays);
  const members = domicilioMemberIds(group);
  const patients = new Map();
  members.forEach(id => {
    const patient = patientById(id);
    if (patient) patients.set(id, patient);
  });
  const plans = store.plans.filter(plan => plan.active && members.has(plan.patientId) && patients.has(plan.patientId));
  const activePlanIds = new Set(plans.map(plan => plan.id));

  const locked = store.visits.filter(visit =>
    visit.status === 'scheduled' && visit.locked && members.has(visit.patientId) &&
    (!visit.planId || activePlanIds.has(visit.planId))
  );
  const lockedByDate = new Map();
  locked.forEach(visit => lockedByDate.set(visit.date, (lockedByDate.get(visit.date) || 0) + 1));
  const doneByDate = new Map();
  store.visits.forEach(visit => {
    if (visit.status !== 'done') return;
    doneByDate.set(visit.date, (doneByDate.get(visit.date) || 0) + 1);
  });
  const lockedPlanIds = new Set(locked.map(visit => visit.planId).filter(Boolean));

  const jobs = plans
    .filter(plan => !lockedPlanIds.has(plan.id))
    .map(plan => ({
      plan,
      patient: patients.get(plan.patientId),
      dueDate: domicilioPlanDue(plan),
      priority: domicilioPlanPriority(plan)
    }))
    .filter(job => job.patient && job.dueDate)
    .sort((a, b) => {
      if (a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1;
      if (a.priority !== b.priority) return b.priority - a.priority;
      return normalize(a.patient.name).localeCompare(normalize(b.patient.name), 'pt-BR');
    });

  const remaining = new Map();
  const capacityFor = date => {
    if (remaining.has(date)) return remaining.get(date);
    const used = (lockedByDate.get(date) || 0) + (doneByDate.get(date) || 0);
    const value = Math.max(0, Number(settings.dailyCapacity) - used);
    remaining.set(date, value);
    return value;
  };

  const blocked = new Set((settings.blockedDates || []).map(item => item.date));
  const weekdays = new Set((settings.visitWeekdays || []).map(Number));
  const generated = [];
  const unscheduled = [];
  const now = new Date().toISOString();

  jobs.forEach(job => {
    if (!weekdays.size || Number(settings.dailyCapacity) <= 0) {
      unscheduled.push({ planId: job.plan.id, patientId: job.patient.id, dueDate: job.dueDate, reason: 'A equipe ainda não tem dias ou capacidade de visita configurados.' });
      return;
    }
    let cursor = domMaxISO(job.dueDate, today);
    let assigned = '';
    for (let index = 0; index <= horizonDays; index += 1) {
      if (cursor > horizonEnd) break;
      if (weekdays.has(weekdayOf(cursor)) && !blocked.has(cursor) && capacityFor(cursor) > 0) {
        assigned = cursor;
        break;
      }
      cursor = addDays(cursor, 1);
    }
    if (!assigned) {
      unscheduled.push({ planId: job.plan.id, patientId: job.patient.id, dueDate: job.dueDate, reason: 'Sem vaga dentro do horizonte da agenda. Aumente a capacidade, adicione um dia de visita ou libere uma data bloqueada.' });
      return;
    }
    remaining.set(assigned, capacityFor(assigned) - 1);
    generated.push({
      id: `auto-${job.plan.id}-${assigned}`,
      patientId: job.patient.id,
      planId: job.plan.id,
      date: assigned,
      status: 'scheduled',
      professionalName: job.plan.professionalName || '',
      auto: true,
      locked: false,
      createdAt: now,
      updatedAt: now
    });
  });

  return { visits: locked.concat(generated), unscheduled, lockedCount: locked.length };
}

function domicilioSummary(group) {
  domicilioEnsurePlans(group);
  const store = domicilioStore();
  const schedule = domicilioBuildSchedule(group);
  const byPatient = new Map();
  schedule.visits.forEach(visit => {
    const current = byPatient.get(visit.patientId);
    if (!current || visit.date < current.date) byPatient.set(visit.patientId, visit);
  });
  const people = [];
  (group && group.carePeople || []).forEach(person => {
    if (!person || !person.patientId) return;
    const patient = patientById(person.patientId);
    if (!patient) return;
    const record = careRecord(patient.id);
    const assessment = domicilioLatestAssessment(patient.id);
    const plan = domicilioActivePlan(patient.id);
    const due = plan ? domicilioPlanDue(plan) : '';
    const next = byPatient.get(patient.id) || null;
    const last = domicilioLastDone(patient.id) || (plan && plan.lastVisitDate ? plan.lastVisitDate : '');
    const paused = Boolean(record.paused);
    let status = 'Em dia';
    let tone = 'green';
    if (paused) { status = 'Pausado'; tone = 'gray'; }
    else if (!plan && assessment) { status = 'Sem plano'; tone = 'gray'; }
    else if (!plan) { status = 'Sem avaliação'; tone = 'gray'; }
    else if (due && due < domTodayISO()) { status = 'Atrasada'; tone = 'clay'; }
    else if (next && next.date === domTodayISO()) { status = 'Hoje'; tone = 'amber'; }
    else if (next) { status = 'Programada'; tone = 'blue'; }
    else if (plan.kind === 'first') { status = 'Primeira visita'; tone = 'amber'; }
    people.push({
      person,
      patient,
      record,
      assessment,
      plan,
      due,
      next,
      last,
      paused,
      status,
      tone,
      score: assessment ? assessment.total : null,
      level: assessment ? assessment.classificationLabel : '',
      priority: plan ? domicilioPlanPriority(plan) : 0
    });
  });
  const order = { 'Atrasada': 0, 'Hoje': 1, 'Primeira visita': 2, 'Programada': 3, 'Em dia': 4, 'Sem avaliação': 5, 'Sem plano': 6, 'Pausado': 7 };
  people.sort((a, b) => {
    const oa = order[a.status] === undefined ? 9 : order[a.status];
    const ob = order[b.status] === undefined ? 9 : order[b.status];
    if (oa !== ob) return oa - ob;
    if (a.due && b.due && a.due !== b.due) return a.due < b.due ? -1 : 1;
    if (a.priority !== b.priority) return b.priority - a.priority;
    return String(a.patient.name).localeCompare(String(b.patient.name), 'pt-BR');
  });
  return {
    people,
    schedule,
    late: people.filter(item => item.status === 'Atrasada').length,
    today: people.filter(item => item.status === 'Hoje').length,
    upcoming: people.filter(item => item.status === 'Programada' || item.status === 'Hoje').length,
    assessed: people.filter(item => item.assessment).length,
    withoutPlan: people.filter(item => !item.plan && !item.paused).length,
    paused: people.filter(item => item.paused).length
  };
}

/* ---------- Telas ---------- */

function domicilioStatsHtml(group) {
  const summary = domicilioSummary(group);
  return `<div class="care-stats">
    <div class="care-stat"><strong>${summary.people.length}</strong><span>pessoas na lista</span></div>
    <div class="care-stat"><strong>${summary.assessed}</strong><span>com avaliação Savassi</span></div>
    <div class="care-stat ${summary.late ? 'is-late' : ''}"><strong>${summary.late}</strong><span>visitas atrasadas</span></div>
    <div class="care-stat"><strong>${summary.upcoming}</strong><span>na agenda de visitas</span></div>
    <div class="care-stat ${summary.schedule.unscheduled.length ? 'is-search' : ''}"><strong>${summary.schedule.unscheduled.length}</strong><span>sem vaga na agenda</span></div>
  </div>`;
}

function domLevelCell(item) {
  if (!item.assessment) {
    return `<span class="care-sub">Sem avaliação</span>`;
  }
  return `<strong>${esc(item.assessment.classificationLabel || 'Classificação manual')}</strong>
    <span class="care-sub">${Number(item.assessment.total) || 0} pontos${item.assessment.partial ? ' • parcial' : ''}</span>`;
}

function domDateCell(date, emptyLabel, subLabel) {
  if (!date) return `<span class="care-sub">${esc(emptyLabel || '—')}</span>`;
  const late = date < domTodayISO();
  return `${late ? '<strong class="dom-late">' : '<strong>'}${fmtDateShort(date)}</strong><span class="care-sub">${late ? 'atrasada' : esc(subLabel || WEEKDAYS[weekdayOf(date)] || '')}</span>`;
}

function domPersonActions(item, group) {
  const patientId = item.patient.id;
  return `<div class="dom-row-actions">
    <button class="btn btn-ghost btn-sm" data-action="domicilio-assess" data-patient="${patientId}" type="button">${icon('clipboard')}${item.assessment ? 'Reavaliar' : 'Avaliar'}</button>
    <button class="btn btn-ghost btn-sm" data-action="domicilio-plan" data-patient="${patientId}" type="button">${icon('calendar')}Plano</button>
    <button class="btn btn-ghost btn-sm" data-action="care-person" data-patient="${patientId}" data-group="${group.id}" type="button">${icon('edit')}Ficha</button>
    ${item.next ? `<button class="btn btn-ghost btn-sm" data-action="domicilio-mark" data-patient="${patientId}" data-plan="${item.next.planId}" data-date="${item.next.date}" type="button">${icon('check')}Registrar</button>` : ''}
  </div>`;
}

function domicilioPeopleTab(group) {
  const summary = domicilioSummary(group);
  if (!summary.people.length) {
    return `<section class="card card-pad"><div class="list-empty">Nenhuma pessoa nesta lista. Use “Editar lista” para incluir participantes.</div></section>`;
  }
  return `<section class="care-section">
    <div class="care-section-head">
      <div>
        <h2>Painel de domiciliados</h2>
        <p>Lista editável com a classificação Savassi, a prioridade, a última e a próxima visita. A agenda abaixo é montada pelos dias e pela capacidade da equipe.</p>
      </div>
      <div class="dom-head-actions">
        <button class="btn btn-secondary btn-sm" data-action="domicilio-panel" data-group="${group.id}" type="button">${icon('printer')}Imprimir painel</button>
        <button class="btn btn-secondary btn-sm" data-action="domicilio-questionnaire" type="button">${icon('file-text')}Questionário em branco</button>
      </div>
    </div>
    <div class="table-wrap">
      <table class="table care-table dom-table">
        <thead><tr><th>Pessoa</th><th>Classificação</th><th>Prioridade</th><th>Última visita</th><th>Próxima visita</th><th>Profissional</th><th>Situação</th><th></th></tr></thead>
        <tbody>${summary.people.map(item => {
          const nextDate = item.next ? item.next.date : '';
          return `<tr class="${item.paused ? 'is-paused' : ''}">
            <td>
              <div class="care-person">
                ${avatar(item.patient.name, 'avatar-sm')}
                <span>
                  <strong><button class="care-name-link" data-action="care-person" data-patient="${item.patient.id}" data-group="${group.id}" type="button">${esc(item.patient.name)}</button></strong>
                  <span>Cadastro ${esc(item.patient.cadastro)}${item.patient.microarea ? ` • microárea ${esc(item.patient.microarea)}` : ''}</span>
                  ${item.record.note ? `<span class="care-note-inline" title="${esc(item.record.note)}">${icon('info')}${esc(item.record.note)}</span>` : ''}
                </span>
              </div>
            </td>
            <td>${domLevelCell(item)}</td>
            <td>${item.plan ? `<strong>${item.priority === 10 ? 'Primeira' : `Nível ${item.priority}`}</strong><span class="care-sub">${item.priority === 10 ? 'prioridade máxima' : 'desempate na agenda'}</span>` : '<span class="care-sub">—</span>'}</td>
            <td>${domDateCell(item.last, 'Nunca visitada', 'última visita')}</td>
            <td>${nextDate ? `${domDateCell(nextDate, '', 'próxima visita')}` : item.due ? `<span class="care-sub">prevista ${fmtDateShort(item.due)}</span>` : '<span class="care-sub">Sem previsão</span>'}</td>
            <td>${esc((item.plan && item.plan.professionalName) || '—')}</td>
            <td>${tag(item.status, item.tone)}</td>
            <td>${domPersonActions(item, group)}</td>
          </tr>`;
        }).join('')}</tbody>
      </table>
    </div>
  </section>`;
}

function domicilioAssessmentsTab(group) {
  const store = domicilioStore();
  const members = domicilioMemberIds(group);
  const drafts = store.assessments.filter(item => item.status === 'draft' && members.has(item.patientId));
  const done = store.assessments
    .filter(item => item.status === 'completed' && members.has(item.patientId))
    .sort((a, b) => String(b.completedAt || '').localeCompare(String(a.completedAt || '')));
  const row = item => {
    const patient = patientById(item.patientId);
    const instrument = item.instrumentSnapshot || store.instrument;
    return `<tr>
      <td>${patient ? `<button class="care-name-link" data-action="care-person" data-patient="${patient.id}" data-group="${group.id}" type="button">${esc(patient.name)}</button>` : 'Cadastro removido'}</td>
      <td>${item.visitDate ? fmtDateShort(item.visitDate) : item.completedAt ? fmtDateShort(String(item.completedAt).slice(0, 10)) : '—'}</td>
      <td><strong>${Number(item.total) || 0}</strong> pontos</td>
      <td>${esc(item.classificationLabel || 'Sem classificação')}${item.partial ? ' <span class="care-sub">parcial</span>' : ''}${item.forcedClassificationId ? ' <span class="care-sub">gatilho</span>' : ''}</td>
      <td>${esc(item.evaluator || '—')}</td>
      <td>${item.status === 'draft' ? tag('Rascunho', 'amber') : tag('Concluída', 'green')}</td>
      <td class="dom-row-actions">
        ${item.status === 'draft'
          ? `<button class="btn btn-ghost btn-sm" data-action="domicilio-assess" data-patient="${item.patientId}" type="button">${icon('edit')}Continuar</button>`
          : `<button class="btn btn-ghost btn-sm" data-action="domicilio-sheet" data-assess="${item.id}" type="button">${icon('printer')}Ficha</button>`}
      </td>
    </tr>`;
  };
  return `<section class="care-section">
    <div class="care-section-head">
      <div>
        <h2>Avaliações Savassi</h2>
        <p>O questionário fica salvo como rascunho até a equipe concluir. A avaliação concluída guarda uma cópia do instrumento usado e não é reescrita.</p>
      </div>
      <button class="btn btn-secondary btn-sm" data-action="domicilio-questionnaire" type="button">${icon('file-text')}Questionário em branco</button>
    </div>
    ${drafts.length ? `<h3 class="dom-subtitle">Rascunhos</h3>
    <div class="table-wrap"><table class="table care-table"><thead><tr><th>Pessoa</th><th>Data</th><th>Total</th><th>Classificação</th><th>Avaliador</th><th>Estado</th><th></th></tr></thead><tbody>${drafts.map(row).join('')}</tbody></table></div>` : ''}
    <h3 class="dom-subtitle">Concluídas</h3>
    ${done.length ? `<div class="table-wrap"><table class="table care-table"><thead><tr><th>Pessoa</th><th>Data da visita</th><th>Total</th><th>Classificação</th><th>Avaliador</th><th>Estado</th><th></th></tr></thead><tbody>${done.map(row).join('')}</tbody></table></div>`
      : `<div class="list-empty">Nenhuma avaliação concluída. Abra “Avaliar” na lista de pessoas para começar.</div>`}
  </section>`;
}

function domVisitRow(visit, group, summary) {
  const item = summary.people.find(person => person.patient.id === visit.patientId);
  if (!item) return '';
  const address = [item.patient.address, item.patient.neighborhood].filter(Boolean).join(' • ');
  return `<div class="dom-visit-row ${visit.locked ? 'is-locked' : ''}">
    ${avatar(item.patient.name, 'avatar-sm')}
    <div class="dom-visit-copy">
      <strong>${esc(item.patient.name)}</strong>
      <span>${esc(address || 'Endereço não informado')}${item.patient.phone ? ` • ${esc(item.patient.phone)}` : ''}</span>
      <span>${item.assessment ? `${esc(item.assessment.classificationLabel || 'Avaliação')} • ${Number(item.assessment.total) || 0} pontos` : 'Sem avaliação'} • ${esc((item.plan && item.plan.professionalName) || 'Equipe')}${visit.locked ? ' • fixada' : ''}</span>
    </div>
    <div class="dom-visit-actions">
      <button class="btn btn-primary btn-sm" data-action="domicilio-mark" data-patient="${item.patient.id}" data-plan="${visit.planId || ''}" data-date="${visit.date}" type="button">${icon('check')}Realizada</button>
      <button class="btn btn-secondary btn-sm" data-action="domicilio-mark" data-patient="${item.patient.id}" data-plan="${visit.planId || ''}" data-date="${visit.date}" data-outcome="missed" type="button">${icon('x')}Não realizada</button>
      ${visit.locked ? '' : `<button class="btn btn-ghost btn-sm" data-action="domicilio-lock" data-patient="${item.patient.id}" data-date="${visit.date}" type="button">${icon('map-pin')}Fixar</button>`}
    </div>
  </div>`;
}

function domicilioAgendaTab(group) {
  const summary = domicilioSummary(group);
  const store = domicilioStore();
  const settings = store.settings;
  const visits = summary.schedule.visits
    .filter(visit => visit.status === 'scheduled')
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || String(domPatientName(a.patientId)).localeCompare(String(domPatientName(b.patientId)), 'pt-BR'));
  const byDate = new Map();
  visits.forEach(visit => {
    if (!byDate.has(visit.date)) byDate.set(visit.date, []);
    byDate.get(visit.date).push(visit);
  });
  const days = [...byDate.keys()].sort();
  const dayNames = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  const history = store.visits
    .filter(visit => visit.status !== 'scheduled')
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
    .slice(0, 30);
  return `<section class="care-section">
    <div class="care-section-head">
      <div>
        <h2>Agenda de visitas</h2>
        <p>Dias de visita: ${esc((settings.visitWeekdays || []).map(day => WEEKDAYS_FULL[Number(day)]).join(', ') || 'nenhum configurado')} • ${Number(settings.dailyCapacity)} visita${Number(settings.dailyCapacity) === 1 ? '' : 's'} por dia • horizonte de ${Number(settings.horizonDays)} dias.</p>
      </div>
      <div class="dom-head-actions">
        <button class="btn btn-secondary btn-sm" data-action="domicilio-lock" data-patient="" type="button">${icon('calendar')}Fixar visita</button>
        <button class="btn btn-secondary btn-sm" data-action="domicilio-route" data-group="${group.id}" type="button">${icon('printer')}Imprimir roteiro</button>
      </div>
    </div>
    ${visits.length ? days.map(date => `<div class="dom-agenda-day">
      <div class="dom-agenda-day-head">
        <strong>${esc(dayNames[weekdayOf(date)] || '')}, ${fmtDate(date)}</strong>
        <span>${(byDate.get(date) || []).length} de ${Number(settings.dailyCapacity)} visitas</span>
      </div>
      ${(byDate.get(date) || []).map(visit => domVisitRow(visit, group, summary)).join('')}
    </div>`).join('') : `<div class="list-empty">Nenhuma visita na agenda. Confira os dias e a capacidade em “Dias e capacidade” ou avalie uma pessoa para criar o plano.</div>`}
    ${summary.schedule.unscheduled.length ? `<div class="dom-unscheduled">
      <h3>${icon('alert-triangle')}Sem vaga na agenda (${summary.schedule.unscheduled.length})</h3>
      ${summary.schedule.unscheduled.map(job => {
        const patient = patientById(job.patientId);
        return `<div class="dom-unscheduled-row"><strong>${esc(patient ? patient.name : 'Cadastro removido')}</strong><span>vencida em ${fmtDateShort(job.dueDate)} • ${esc(job.reason)}</span></div>`;
      }).join('')}
    </div>` : ''}
    ${history.length ? `<div class="dom-history">
      <h3>Últimos registros</h3>
      <div class="table-wrap"><table class="table care-table"><thead><tr><th>Data</th><th>Pessoa</th><th>Resultado</th><th>Observação</th></tr></thead><tbody>
        ${history.map(visit => {
          const patient = patientById(visit.patientId);
          const label = visit.status === 'done' ? 'Realizada' : visit.status === 'missed' ? 'Não realizada' : visit.status === 'cancelled' ? 'Cancelada' : visit.status;
          return `<tr><td>${fmtDateShort(visit.date)}</td><td>${esc(patient ? patient.name : '—')}</td><td>${tag(label, visit.status === 'done' ? 'green' : 'gray')}</td><td>${esc(visit.notes || visit.reason || '—')}</td></tr>`;
        }).join('')}
      </tbody></table></div>
    </div>` : ''}
  </section>`;
}

function domPatientName(patientId) {
  const patient = patientById(patientId);
  return patient ? patient.name : '';
}

function domicilioRulesTab(group) {
  const store = domicilioStore();
  const settings = store.settings;
  const instrument = store.instrument;
  const blocked = (settings.blockedDates || []).slice().sort((a, b) => a.date.localeCompare(b.date));
  const classifications = (instrument.classifications || []).slice().sort((a, b) => a.min - b.min);
  return `<section class="care-section">
    <div class="care-section-head"><div><h2>Dias e capacidade de visita</h2><p>A agenda automática só usa os dias marcados e respeita a capacidade de cada dia. Visitas fixadas e visitas realizadas ocupam vaga.</p></div></div>
    <form class="care-rules-form" data-form="domicilio-settings" data-group="${group.id}">
      <div class="care-rule-block">
        <div class="care-rule-head">${icon('calendar')}<div><strong>Dias em que a equipe visita</strong><span>Uma visita é programada por plano. O horizonte padrão de 180 dias evita promessas distantes.</span></div></div>
        <div class="dom-weekdays">
          ${WEEKDAYS_FULL.map((label, day) => `<label class="care-day ${(settings.visitWeekdays || []).includes(day) ? 'is-on' : ''}"><input type="checkbox" name="visitWeekday" value="${day}" ${(settings.visitWeekdays || []).includes(day) ? 'checked' : ''}><span>${label.slice(0, 3)}</span></label>`).join('')}
        </div>
        <div class="dom-settings-grid">
          <label class="field"><span>Visitas por dia</span><input class="input" type="number" min="0" max="30" name="dailyCapacity" value="${Number(settings.dailyCapacity)}"></label>
          <label class="field"><span>Planejar até (dias)</span><input class="input" type="number" min="30" max="365" name="horizonDays" value="${Number(settings.horizonDays)}"></label>
          <label class="field"><span>Profissional avaliador</span><input class="input" type="text" name="evaluator" value="${esc(settings.evaluator || '')}" placeholder="Nome de quem costuma avaliar"></label>
        </div>
        <label class="care-pause-toggle"><input type="checkbox" name="showScores" ${settings.showScores ? 'checked' : ''}><span><strong>Mostrar a pontuação durante o questionário</strong><small>O padrão é esconder, para a pontuação não influenciar a resposta de quem está no domicílio.</small></span></label>
      </div>
      <div class="care-rules-foot">
        <span class="field-hint">Ao salvar, a agenda e o painel são recalculados.</span>
        <button class="btn btn-primary" type="submit">${icon('save')}Salvar</button>
      </div>
    </form>
  </section>

  <section class="care-section">
    <div class="care-section-head">
      <div><h2>Instrumento e frequências</h2><p>${esc(instrument.name)} • versão ${Number(instrument.version)}. ${esc(instrument.source || '')}</p></div>
      <button class="btn btn-secondary btn-sm" data-action="domicilio-questionnaire" type="button">${icon('file-text')}Questionário em branco</button>
    </div>
    <div class="table-wrap"><table class="table care-table">
      <thead><tr><th>Faixa</th><th>Pontuação</th><th>Plano da equipe</th><th>Por profissional</th></tr></thead>
      <tbody>${classifications.map(item => `<tr>
        <td><strong>${esc(item.label)}</strong></td>
        <td>${item.min} a ${item.max === 999 ? 'mais' : item.max} pontos</td>
        <td>${item.frequencyDays > 0 ? `a cada ${item.frequencyDays} dias` : 'sem plano automático'}</td>
        <td>${(item.professionalFrequencies || []).map(role => `${esc(role.role)}: ${role.days} dias`).join(' • ') || '—'}</td>
      </tr>`).join('')}</tbody>
    </table></div>
    <p class="field-hint">A resposta de gatilho, quando existir, prevalece sobre a soma. A classificação é uma sugestão; a frequência final fica no plano de cada pessoa.</p>
  </section>

  <section class="care-section">
    <div class="care-section-head"><div><h2>Datas sem visita</h2><p>Feriados, recessos e dias em que a equipe não estará no território. A agenda desvia dessas datas.</p></div></div>
    ${blocked.length ? `<div class="dom-blocked-list">${blocked.map(item => `<div class="dom-blocked-row"><div><strong>${fmtDate(item.date)}</strong><span>${esc(item.reason || 'Sem motivo registrado')}</span></div><button class="btn btn-ghost btn-sm" data-action="domicilio-unblock" data-date="${item.date}" type="button">${icon('trash')}Liberar</button></div>`).join('')}</div>` : '<div class="list-empty">Nenhuma data bloqueada.</div>'}
    <form class="dom-block-form" data-form="domicilio-block" data-group="${group.id}">
      <label class="field"><span>Data</span><input class="input" type="date" name="date" min="${domTodayISO()}" required></label>
      <label class="field"><span>Motivo</span><input class="input" type="text" name="reason" placeholder="Feriado, recesso, formação da equipe"></label>
      <button class="btn btn-secondary" type="submit">${icon('plus')}Bloquear dia</button>
    </form>
  </section>`;
}

/* ---------- Avaliação ---------- */

function domEnsureDraft(patientId) {
  const store = domicilioStore();
  let draft = store.assessments.find(item => item.patientId === patientId && item.status === 'draft');
  if (draft) return draft;
  const instrument = store.instrument;
  draft = {
    id: domNextId('dassess', store.assessments),
    patientId,
    instrumentId: instrument.id,
    instrumentVersion: Number(instrument.version) || 1,
    instrumentSnapshot: JSON.parse(JSON.stringify(instrument)),
    startedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    status: 'draft',
    answers: {},
    total: 0,
    answeredCount: 0,
    totalQuestions: domAllQuestions(instrument).length,
    partial: true
  };
  store.assessments.push(draft);
  savePrefs();
  return draft;
}

function domAnswerValue(assessment, question) {
  const answer = assessment.answers ? assessment.answers[question.id] : null;
  if (!answer) return '';
  if (question.type === 'multi') return Array.isArray(answer.optionIds) ? answer.optionIds : [];
  if (question.type === 'text') return answer.text || '';
  if (question.type === 'number') return answer.number === null || answer.number === undefined ? '' : answer.number;
  return (answer.optionIds && answer.optionIds[0]) || '';
}

function domQuestionInput(question, assessment) {
  const name = `a_${question.id}`;
  const value = domAnswerValue(assessment, question);
  if (question.type === 'multi') {
    return `<div class="dom-options">${(question.options || []).map(option => `<label class="dom-option">
      <input type="checkbox" name="${name}" value="${esc(option.id)}" ${Array.isArray(value) && value.includes(option.id) ? 'checked' : ''}>
      <span>${esc(option.text)}</span>
    </label>`).join('')}</div>`;
  }
  if (question.type === 'text') {
    return `<textarea class="input input-block" name="${name}" rows="2" placeholder="Registro livre da equipe">${esc(value || '')}</textarea>`;
  }
  if (question.type === 'number') {
    return `<input class="input input-block" type="number" name="${name}" value="${esc(value)}" ${question.unit ? `placeholder="${esc(question.unit)}"` : ''}>`;
  }
  return `<select class="select input-block" name="${name}">
    <option value="">Em branco</option>
    ${(question.options || []).map(option => `<option value="${esc(option.id)}" ${value === option.id ? 'selected' : ''}>${esc(option.text)}${option.points ? ` — ${option.points} ponto${option.points === 1 ? '' : 's'}` : ''}${option.triggerClassificationId ? ' (gatilho)' : ''}</option>`).join('')}
  </select>`;
}

function openDomicilioAssessment(patientId) {
  const patient = patientById(patientId);
  if (!patient) { toast('Cadastro não encontrado.', 'error'); return; }
  const store = domicilioStore();
  const draft = domEnsureDraft(patient.id);
  const instrument = draft.instrumentSnapshot;
  const settings = store.settings;
  const latest = domicilioLatestAssessment(patient.id);
  const evaluator = settings.evaluator || (currentProfessional() ? currentProfessional().name : '');
  const classifications = (instrument.classifications || []).slice().sort((a, b) => a.min - b.min);
  const sections = (instrument.sections || []).map(section => `<div class="care-rule-block dom-assess-section">
    <div class="care-rule-head">${icon('clipboard')}<div><strong>${esc(section.title)}</strong><span>${esc(section.description || '')}</span></div></div>
    ${(section.questions || []).map(question => `<div class="dom-question">
      <label class="dom-question-label">${esc(question.text)}${domIsScored(question) ? ' <span class="dom-q-points">pontua</span>' : ''}</label>
      ${question.help ? `<span class="field-hint">${esc(question.help)}</span>` : ''}
      ${domQuestionInput(question, draft)}
    </div>`).join('')}
  </div>`).join('');
  showModal({
    title: `Avaliação Savassi — ${patient.name}`,
    subtitle: `Cadastro ${patient.cadastro}${latest ? ` • última avaliação: ${latest.classificationLabel || 'sem classificação'} (${Number(latest.total) || 0} pontos)` : ''} • instrumento v${Number(instrument.version)}`,
    size: 'modal-lg',
    body: `<form class="form-stack" data-form="domicilio-assess" data-patient="${patient.id}" data-assess="${draft.id}" id="dom-assess-form">
      <div class="care-person-summary">
        ${avatar(patient.name, 'avatar-lg')}
        <div>
          <strong>${esc(patient.name)}</strong>
          <span>Cadastro ${esc(patient.cadastro)} • ${patient.birth ? `${ageYears(patient.birth)} anos` : 'nascimento não informado'}${patient.microarea ? ` • microárea ${esc(patient.microarea)}` : ''}</span>
          <div class="chip-row">${tag(`Instrumento v${Number(instrument.version)}`, 'blue')} ${latest ? tag(`Última: ${latest.classificationLabel || 'manual'}`, 'gray') : tag('Primeira avaliação', 'amber')}</div>
        </div>
      </div>
      <div class="dom-assess-top">
        <label class="field"><span>Data da visita</span><input class="input" type="date" name="visitDate" value="${esc(draft.visitDate || domTodayISO())}" max="${domTodayISO()}"></label>
        <label class="field"><span>Avaliador</span><input class="input" type="text" name="evaluator" value="${esc(draft.evaluator || evaluator)}" placeholder="Nome de quem avaliou"></label>
        <label class="field"><span>Classificação manual (se necessário)</span>
          <select class="select" name="classification">
            <option value="">Seguir a pontuação</option>
            ${classifications.map(item => `<option value="${esc(item.id)}" ${draft.manualClassificationId === item.id ? 'selected' : ''}>${esc(item.label)} (${item.min}${item.max === 999 ? '+' : ` a ${item.max}`})</option>`).join('')}
          </select>
        </label>
      </div>
      ${settings.showScores ? `<div class="dom-score-live" id="dom-assess-score">Pontuação parcial: ${Number(draft.total) || 0}</div>` : `<div class="note">${icon('info')} A pontuação fica escondida durante o questionário. O resultado aparece ao concluir; a equipe pode revisar antes de salvar.</div>`}
      ${sections}
      <label class="field">
        <span>Justificativa da classificação</span>
        <textarea class="input input-block" name="justification" rows="4" placeholder="Deixe em branco para o Jaci montar a justificativa a partir das respostas.">${esc(draft.justification || '')}</textarea>
        <span class="field-hint">Obrigatória quando nenhum critério pontuado foi respondido. A ficha impressa guarda este texto.</span>
      </label>
      <div class="note">${icon('info')} Se nenhum critério pontuado for respondido, escolha a classificação manual e escreva a justificativa. A avaliação parcial é permitida e fica sinalizada na ficha.</div>
    </form>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-secondary" type="submit" form="dom-assess-form" name="mode" value="draft">${icon('save')}Salvar rascunho</button>
      <button class="btn btn-primary" type="submit" form="dom-assess-form" name="mode" value="complete">${icon('check')}Concluir avaliação</button>`
  });
}

function domAnswersFromForm(instrument, form) {
  const values = formValues(form);
  const answers = {};
  domAllQuestions(instrument).forEach(question => {
    const raw = values[`a_${question.id}`];
    if (question.type === 'multi') {
      const list = raw === undefined ? [] : (Array.isArray(raw) ? raw : [raw]);
      answers[question.id] = { optionIds: list.filter(Boolean) };
    } else if (question.type === 'text') {
      answers[question.id] = { text: String(raw || '') };
    } else if (question.type === 'number') {
      answers[question.id] = { number: raw === '' || raw === undefined ? null : Number(raw) };
    } else {
      answers[question.id] = { optionIds: raw ? [String(raw)] : [] };
    }
  });
  return { values, answers };
}

function saveDomicilioAssessment(form, submitter) {
  const store = domicilioStore();
  const patientId = form.dataset.patient;
  const assessmentId = form.dataset.assess;
  const patient = patientById(patientId);
  const assessment = store.assessments.find(item => item.id === assessmentId);
  if (!patient || !assessment) { toast('Avaliação não encontrada.', 'error'); return; }
  if (assessment.status !== 'draft') { toast('Esta avaliação já foi concluída.', 'error'); return; }
  const instrument = assessment.instrumentSnapshot || store.instrument;
  const { values, answers } = domAnswersFromForm(instrument, form);
  const result = domEvaluate(instrument, answers);
  const mode = (submitter && submitter.value === 'complete') || values.mode === 'complete' ? 'complete' : 'draft';
  const visitDate = values.visitDate || domTodayISO();
  if (visitDate > domTodayISO()) { toast('A data da visita não pode estar no futuro.', 'error'); return; }
  const classification = domFindClass(instrument, result.forcedClassificationId) ||
    domFindClass(instrument, values.classification) ||
    domFindClass(instrument, result.classificationId);
  if (mode === 'complete') {
    if (!result.answeredScored && !values.classification) {
      toast('Nenhum critério pontuado foi respondido. Escolha a classificação manual e justifique.', 'error');
      return;
    }
    if (!result.answeredScored && !String(values.justification || '').trim()) {
      toast('Escreva a justificativa da classificação manual.', 'error');
      return;
    }
    if (!classification) { toast('Escolha uma classificação antes de concluir.', 'error'); return; }
  }
  assessment.answers = answers;
  assessment.total = result.total;
  assessment.answeredCount = result.answeredCount;
  assessment.totalQuestions = result.totalQuestions;
  assessment.partial = result.partial;
  assessment.details = result.details;
  assessment.classificationId = classification ? classification.id : result.classificationId;
  assessment.classificationLabel = classification ? classification.label : result.classificationLabel;
  assessment.forcedClassificationId = result.forcedClassificationId;
  assessment.manualClassificationId = values.classification || '';
  assessment.visitDate = visitDate;
  assessment.evaluator = String(values.evaluator || '').trim();
  assessment.updatedAt = new Date().toISOString();
  if (mode === 'draft') {
    assessment.status = 'draft';
    savePrefs();
    closeModal();
    render(true);
    toast('Rascunho salvo. A avaliação continua aberta para concluir depois.');
    return;
  }
  const justification = String(values.justification || '').trim() || domJustification(patient, instrument, result, classification, visitDate);
  const now = new Date().toISOString();
  assessment.status = 'completed';
  assessment.completedAt = now;
  assessment.visitDate = visitDate;
  assessment.classificationId = classification.id;
  assessment.classificationLabel = classification.label;
  assessment.justification = justification;
  assessment.nextReviewAt = classification.frequencyDays > 0 ? addDays(visitDate, classification.frequencyDays) : '';

  const professionalName = (values.professional || '').trim() ||
    (domicilioActivePlan(patientId) && domicilioActivePlan(patientId).professionalName) ||
    (currentProfessional() ? currentProfessional().name : '');

  domApplyAssessmentPlans(patient, assessment, classification, visitDate, professionalName, justification);

  savePrefs();
  closeModal();
  render(true);
  toast(`Avaliação concluída: ${classification.label} (${result.total} pontos).${classification.frequencyDays > 0 ? ` Plano a cada ${classification.frequencyDays} dias.` : ' Sem plano automático.'}`);
}

function domApplyAssessmentPlans(patient, assessment, classification, visitDate, professionalName, justification) {
  const store = domicilioStore();
  store.plans.forEach(plan => {
    if (plan.patientId === patient.id && plan.active) plan.active = false;
  });
  let newPlan = null;
  if (classification.frequencyDays > 0) {
    newPlan = {
      id: domNextId('dplan', store.plans),
      patientId: patient.id,
      kind: 'routine',
      professionalName: professionalName || '',
      frequencyDays: classification.frequencyDays,
      priority: classification.priority,
      active: true,
      createdAt: new Date().toISOString(),
      lastVisitDate: visitDate,
      assessmentId: assessment.id,
      notes: justification
    };
    store.plans.push(newPlan);
  }
  const already = store.visits.some(visit => visit.patientId === patient.id && visit.status === 'done' && visit.date === visitDate);
  if (!already) {
    store.visits.push({
      id: domNextId('dvisit', store.visits),
      patientId: patient.id,
      planId: newPlan ? newPlan.id : '',
      date: visitDate,
      status: 'done',
      professionalName: professionalName || '',
      notes: 'Avaliação Savassi concluída no domicílio',
      createdAt: new Date().toISOString()
    });
  }
  /* Qualquer visita fixada para o mesmo dia é substituída pelo registro da avaliação. */
  store.visits = store.visits.filter(visit => !(visit.patientId === patient.id && visit.status === 'scheduled' && visit.date === visitDate));
}

function openDomicilioPlan(patientId) {
  const patient = patientById(patientId);
  if (!patient) { toast('Cadastro não encontrado.', 'error'); return; }
  const plan = domicilioActivePlan(patient.id);
  const assessment = domicilioLatestAssessment(patient.id);
  const suggested = assessment ? (assessment.classificationLabel || '') : '';
  const selectedProfessional = plan ? plan.professionalName : '';
  const frequency = plan ? Number(plan.frequencyDays) || 30 : 30;
  const priority = plan && plan.kind === 'routine' ? Number(plan.priority) || 2 : 2;
  const last = plan && plan.lastVisitDate ? plan.lastVisitDate : '';
  showModal({
    title: plan ? 'Ajustar plano de visitas' : 'Criar plano de visitas',
    subtitle: `${patient.name}${assessment ? ` • ${assessment.classificationLabel || 'avaliação'} • ${Number(assessment.total) || 0} pontos` : ' • sem avaliação concluída'}`,
    size: 'modal-sm',
    body: `<form class="form-stack" data-form="domicilio-plan" data-patient="${patient.id}" data-plan="${plan ? plan.id : ''}" id="dom-plan-form">
      <label class="field"><span>Profissional responsável</span>
        <select class="select input-block" name="professional">
          <option value="">Equipe de visitas</option>
          ${teamProfessionalNames([selectedProfessional]).map(name => `<option value="${esc(name)}" ${selectedProfessional === name ? 'selected' : ''}>${esc(name)}</option>`).join('')}
        </select>
      </label>
      <div class="form-grid">
        <label class="field"><span>Frequência (dias)</span><input class="input" type="number" min="1" max="365" name="frequencyDays" value="${frequency}"></label>
        <label class="field"><span>Prioridade no desempate</span>
          <select class="select" name="priority">
            <option value="1" ${priority === 1 ? 'selected' : ''}>Nível 1</option>
            <option value="2" ${priority === 2 ? 'selected' : ''}>Nível 2</option>
            <option value="3" ${priority === 3 ? 'selected' : ''}>Nível 3</option>
          </select>
        </label>
      </div>
      <label class="field"><span>Última visita</span><input class="input" type="date" name="lastVisitDate" value="${esc(last)}" max="${domTodayISO()}"><span class="field-hint">${suggested ? `Sugestão atual: ${esc(suggested)}.` : 'Se nunca houve visita, deixe em branco e marque a opção abaixo.'}</span></label>
      <label class="care-pause-toggle"><input type="checkbox" name="never" ${last ? '' : 'checked'}><span><strong>Nunca foi visitada</strong><small>A primeira visita vence hoje e entra na próxima vaga da agenda.</small></span></label>
      <label class="field"><span>Observação do plano</span><textarea class="input input-block" name="notes" rows="2">${esc(plan && plan.notes ? plan.notes : '')}</textarea></label>
      <div class="note">${icon('info')} A próxima visita é calculada a partir da última visita e da frequência.Visita feita antes do prazo reinicia o ciclo.</div>
    </form>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" type="submit" form="dom-plan-form">${icon('save')}${plan ? 'Salvar plano' : 'Criar plano'}</button>`
  });
}

function saveDomicilioPlan(form) {
  const store = domicilioStore();
  const patientId = form.dataset.patient;
  const planId = form.dataset.plan;
  const patient = patientById(patientId);
  if (!patient) return;
  const values = formValues(form);
  const frequency = Math.max(1, Math.min(365, Number(values.frequencyDays) || 30));
  const priority = Math.max(1, Math.min(3, Number(values.priority) || 2));
  const never = Boolean(form.querySelector('[name="never"]')?.checked);
  const lastVisitDate = never ? '' : (values.lastVisitDate || '');
  if (lastVisitDate && lastVisitDate > domTodayISO()) { toast('A última visita não pode estar no futuro.', 'error'); return; }
  const existing = store.plans.find(item => item.id === planId);
  if (existing) {
    existing.kind = 'routine';
    existing.frequencyDays = frequency;
    existing.priority = priority;
    existing.professionalName = String(values.professional || '').trim();
    existing.lastVisitDate = lastVisitDate;
    existing.notes = String(values.notes || '').trim();
    existing.notBefore = '';
    existing.active = true;
  } else {
    store.plans.forEach(plan => {
      if (plan.patientId === patientId && plan.kind === 'first' && plan.active) plan.active = false;
    });
    store.plans.push({
      id: domNextId('dplan', store.plans),
      patientId,
      kind: 'routine',
      professionalName: String(values.professional || '').trim(),
      frequencyDays: frequency,
      priority,
      active: true,
      createdAt: new Date().toISOString(),
      lastVisitDate,
      notes: String(values.notes || '').trim()
    });
  }
  savePrefs();
  closeModal();
  render(true);
  toast(`Plano salvo: visita a cada ${frequency} dias.`);
}

function openDomicilioMark(patientId, planId, date, presetOutcome) {
  const patient = patientById(patientId);
  if (!patient) { toast('Cadastro não encontrado.', 'error'); return; }
  const plan = domicilioActivePlan(patient.id);
  const outcome = presetOutcome === 'missed' ? 'missed' : 'done';
  const initialDate = date && date <= domTodayISO() ? date : domTodayISO();
  showModal({
    title: outcome === 'done' ? 'Registrar visita realizada' : 'Registrar visita não realizada',
    subtitle: patient.name,
    size: 'modal-sm',
    body: `<form class="form-stack" data-form="domicilio-mark" data-patient="${patient.id}" data-plan="${plan ? plan.id : ''}" id="dom-mark-form">
      <label class="field"><span>Resultado</span>
        <select class="select" name="outcome">
          <option value="done" ${outcome === 'done' ? 'selected' : ''}>Realizada</option>
          <option value="missed" ${outcome === 'missed' ? 'selected' : ''}>Não realizada — a equipe não conseguiu</option>
          <option value="cancelled" ${outcome === 'cancelled' ? 'selected' : ''}>Cancelada pela equipe</option>
        </select>
      </label>
      <label class="field"><span>Data</span><input class="input" type="date" name="date" value="${esc(initialDate)}" max="${domTodayISO()}"><span class="field-hint">Se a visita foi adiantada, registre a data em que ela realmente aconteceu.</span></label>
      <label class="field"><span>Profissional</span>
        <select class="select" name="professional">
          <option value="">Manter o do plano</option>
          ${teamProfessionalNames([plan ? plan.professionalName : '']).map(name => `<option value="${esc(name)}" ${plan && plan.professionalName === name ? 'selected' : ''}>${esc(name)}</option>`).join('')}
        </select>
      </label>
      <label class="field"><span>Observação</span><textarea class="input input-block" name="notes" rows="2" placeholder="Ex.: paciente ausente; cuidador pediu para voltar na sexta."></textarea></label>
      <div class="note">${icon('info')} Uma visita realizada reinicia o intervalo e conta como vaga do dia. Uma visita não realizada empurra o plano para a próxima vaga e não volta no mesmo dia.</div>
    </form>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" type="submit" form="dom-mark-form">${icon('save')}Salvar registro</button>`
  });
}

function saveDomicilioMark(form) {
  const store = domicilioStore();
  const patientId = form.dataset.patient;
  const planId = form.dataset.plan;
  const patient = patientById(patientId);
  if (!patient) return;
  const values = formValues(form);
  const status = ['done', 'missed', 'cancelled'].includes(values.outcome) ? values.outcome : 'done';
  const date = values.date || domTodayISO();
  if (date > domTodayISO()) { toast('A data não pode estar no futuro.', 'error'); return; }
  const plan = store.plans.find(item => item.id === planId) || domicilioActivePlan(patientId);
  if (!plan) { toast('Crie um plano de visitas antes de registrar.', 'error'); return; }
  const professionalName = String(values.professional || '').trim() || plan.professionalName || '';
  store.visits = store.visits.filter(visit => {
    if (visit.status !== 'scheduled' || visit.planId !== plan.id) return true;
    if (status === 'done') return false;
    return visit.date !== date;
  });
  store.visits.push({
    id: domNextId('dvisit', store.visits),
    patientId,
    planId: plan.id,
    date,
    status,
    professionalName,
    notes: String(values.notes || '').trim(),
    createdAt: new Date().toISOString()
  });
  if (status === 'done') {
    plan.lastVisitDate = domMaxISO(plan.lastVisitDate || '', date);
    plan.notBefore = '';
    if (plan.kind === 'first') plan.active = false;
  } else {
    plan.notBefore = addDays(date, 1);
  }
  savePrefs();
  closeModal();
  render(true);
  toast(status === 'done' ? 'Visita realizada registrada.' : 'Visita não realizada. O plano segue para a próxima vaga.');
}

function openDomicilioLock(patientId, date) {
  const store = domicilioStore();
  const options = [];
  if (patientId) {
    const patient = patientById(patientId);
    if (patient) options.push(patient);
  }
  if (!options.length) {
    domicilioMemberIdsFromFocus().forEach(id => {
      const patient = patientById(id);
      if (patient) options.push(patient);
    });
  }
  if (!options.length) { toast('Nenhuma pessoa na lista de domiciliados.', 'error'); return; }
  showModal({
    title: 'Fixar visita na agenda',
    subtitle: 'A visita fixada é preservada no recálculo e ocupa uma vaga do dia.',
    size: 'modal-sm',
    body: `<form class="form-stack" data-form="domicilio-lock" id="dom-lock-form">
      <label class="field"><span>Pessoa</span>
        <select class="select input-block" name="patient">
          ${options.map(patient => `<option value="${esc(patient.id)}" ${patientId === patient.id ? 'selected' : ''}>${esc(patient.name)} — ${esc(patient.cadastro)}</option>`).join('')}
        </select>
      </label>
      <label class="field"><span>Data</span><input class="input" type="date" name="date" value="${esc(date || addDays(domTodayISO(), 1))}" min="${domTodayISO()}"></label>
      <label class="field"><span>Observação</span><input class="input input-block" type="text" name="notes" placeholder="Ex.: visitar junto com a enfermeira"></label>
      <div class="note">${icon('info')} Só uma visita fixada por plano. Se a pessoa já tiver uma, a nova substitui a anterior.</div>
    </form>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" type="submit" form="dom-lock-form">${icon('calendar')}Fixar</button>`
  });
}

function domicilioMemberIdsFromFocus() {
  const group = state.groupFocus ? groupById(state.groupFocus) : null;
  return group ? [...domicilioMemberIds(group)] : [];
}

function saveDomicilioLock(form) {
  const store = domicilioStore();
  const values = formValues(form);
  const patient = patientById(values.patient);
  const date = values.date || addDays(domTodayISO(), 1);
  if (!patient) { toast('Escolha a pessoa.', 'error'); return; }
  if (date < domTodayISO()) { toast('Escolha uma data de hoje em diante.', 'error'); return; }
  const plan = domicilioActivePlan(patient.id);
  if (!plan) { toast('Crie um plano de visitas antes de fixar.', 'error'); return; }
  store.visits = store.visits.filter(visit => !(visit.planId === plan.id && visit.status === 'scheduled'));
  store.visits.push({
    id: domNextId('dvisit', store.visits),
    patientId: patient.id,
    planId: plan.id,
    date,
    status: 'scheduled',
    locked: true,
    professionalName: plan.professionalName || '',
    notes: String(values.notes || '').trim(),
    createdAt: new Date().toISOString()
  });
  savePrefs();
  closeModal();
  render(true);
  toast(`Visita de ${patient.name} fixada em ${fmtDate(date)}.`);
}

function saveDomicilioSettings(form) {
  const store = domicilioStore();
  const values = formValues(form);
  const rawDays = values.visitWeekday;
  const days = (rawDays === undefined ? [] : (Array.isArray(rawDays) ? rawDays : [rawDays]))
    .map(Number).filter(day => day >= 0 && day <= 6);
  store.settings.visitWeekdays = [...new Set(days)].sort((a, b) => a - b);
  store.settings.dailyCapacity = Math.max(0, Math.min(30, Number(values.dailyCapacity) || 0));
  store.settings.horizonDays = Math.max(30, Math.min(365, Number(values.horizonDays) || 180));
  store.settings.evaluator = String(values.evaluator || '').trim();
  store.settings.showScores = Boolean(form.querySelector('[name="showScores"]')?.checked);
  savePrefs();
  render(true);
  toast('Dias e capacidade salvos. Agenda recalculada.');
}

function saveDomicilioBlock(form) {
  const store = domicilioStore();
  const values = formValues(form);
  const date = values.date || '';
  if (!date) { toast('Escolha a data a bloquear.', 'error'); return; }
  if (!store.settings.blockedDates.some(item => item.date === date)) {
    store.settings.blockedDates.push({ date, reason: String(values.reason || '').trim() });
    store.settings.blockedDates.sort((a, b) => a.date.localeCompare(b.date));
  }
  store.visits = store.visits.map(visit => {
    if (visit.status === 'scheduled' && visit.date === date) {
      return Object.assign({}, visit, { status: 'cancelled', reason: 'Data bloqueada pela equipe' });
    }
    return visit;
  });
  savePrefs();
  closeModal();
  render(true);
  toast(`Dia ${fmtDate(date)} bloqueado. As visitas foram remanejadas.`);
}

function domicilioUnblockDate(date) {
  const store = domicilioStore();
  store.settings.blockedDates = (store.settings.blockedDates || []).filter(item => item.date !== date);
  savePrefs();
  render(true);
  toast(`Dia ${fmtDate(date)} liberado.`);
}

/* ---------- Impressão ---------- */

function domPrintWrap(title, body) {
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(title)} — Jaci</title><style>${DOMICILIO_PRINT_CSS}</style></head><body>${body}<p class="foot">Documento gerado localmente pelo Jaci. Uso restrito à equipe de saúde.</p></body></html>`;
}

function domPrintHead(title, subtitle) {
  return `<div class="head"><h1>${esc(title)}</h1><span class="muted">${esc(subtitle)}</span><div class="meta"><span>Unidade: ${esc(state.integrations && state.integrations.siss ? state.integrations.siss.unit : '')}</span><span>Emitido em ${fmtDate(domTodayISO())}</span></div></div>`;
}

function domSheetHtml(assessment) {
  const patient = patientById(assessment.patientId) || { name: 'Cadastro removido', cadastro: '—' };
  const instrument = assessment.instrumentSnapshot || domicilioInstrument();
  const classification = domFindClass(instrument, assessment.classificationId);
  const forced = domFindClass(instrument, assessment.forcedClassificationId);
  const details = assessment.details || domEvaluate(instrument, assessment.answers || {}).details;
  const sections = (instrument.sections || []).map(section => `<h2>${esc(section.title)}</h2>${(section.questions || []).map(question => {
    const detail = (details || []).find(item => item.questionId === question.id);
    const answer = detail && detail.answerText ? detail.answerText : 'Em branco';
    return `<div class="q"><strong>${esc(question.text)}</strong><div class="answer">${esc(answer)}${detail && detail.scored ? ` <span class="score">(${detail.points} ponto${detail.points === 1 ? '' : 's'})</span>` : ''}</div></div>`;
  }).join('')}`).join('');
  const frequencies = (classification && classification.professionalFrequencies || []).map(role => `${esc(role.role)} a cada ${role.days} dias`).join(' • ');
  return domPrintWrap('Ficha de classificação', `${domPrintHead('Ficha de classificação', `${assessment.instrumentSnapshot ? assessment.instrumentSnapshot.name : instrument.name} • versão ${assessment.instrumentVersion}`)}
    <h2 style="border:0;margin-top:0">${esc(patient.name)}</h2>
    <div class="meta">
      <span>Cadastro: ${esc(patient.cadastro || '—')}</span>
      <span>Nascimento: ${patient.birth ? fmtDate(patient.birth) : 'não informado'}</span>
      <span>Data da visita: ${assessment.visitDate ? fmtDate(assessment.visitDate) : 'não informada'}</span>
      <span>Avaliador: ${esc(assessment.evaluator || '—')}</span>
    </div>
    ${sections}
    <div class="total"><div><div class="muted">Pontuação total</div><strong>${Number(assessment.total) || 0} pontos</strong></div><div><div class="muted">Classificação</div><strong>${esc(assessment.classificationLabel || (classification ? classification.label : 'Sem classificação'))}</strong>${assessment.partial ? '<div class="muted">avaliação parcial</div>' : ''}</div><div><div class="muted">Plano sugerido</div><strong>${classification && classification.frequencyDays > 0 ? `a cada ${classification.frequencyDays} dias` : 'sem plano automático'}</strong><div class="muted">${esc(frequencies || '')}</div></div></div>
    ${forced ? `<p><strong>Gatilho:</strong> ${esc(forced.label)} prevalece sobre a soma.</p>` : ''}
    <h2>Justificativa</h2>
    <div class="note">${esc(assessment.justification || 'Sem justificativa registrada.')}</div>
    <h2>Reavaliação</h2>
    <p>${assessment.nextReviewAt ? `Próxima reavaliação sugerida em ${fmtDate(assessment.nextReviewAt)}.` : 'Sem data de reavaliação definida.'}</p>
    <div class="sign"><div>Profissional avaliador</div><div>Responsável pela equipe</div></div>`);
}

function printDomicilioSheet(assessmentId) {
  const assessment = domicilioStore().assessments.find(item => item.id === assessmentId);
  if (!assessment) { toast('Avaliação não encontrada.', 'error'); return; }
  printHtmlDocument('Ficha de classificação', domSheetHtml(assessment));
}

function domQuestionnaireHtml() {
  const instrument = domicilioInstrument();
  const sections = (instrument.sections || []).map(section => `<h2>${esc(section.title)}</h2>${section.description ? `<p class="muted">${esc(section.description)}</p>` : ''}${(section.questions || []).map(question => {
    if (question.type === 'text') {
      return `<div class="q"><strong>${esc(question.text)}</strong><div class="answer"><span class="line"></span></div></div>`;
    }
    return `<div class="q"><strong>${esc(question.text)}</strong>${question.help ? `<small>${esc(question.help)}</small>` : ''}<div class="answer">${(question.options || []).map(option => `<div><span class="box"></span>${esc(option.text)}</div>`).join('')}</div></div>`;
  }).join('')}`).join('');
  return domPrintWrap('Questionário Savassi em branco', `${domPrintHead('Questionário Savassi em branco', `${instrument.name} • versão ${instrument.version}`)}
    <div class="meta">
      <span>Nome: <span class="line"></span></span>
      <span>Cadastro: <span class="line" style="min-width:90px"></span></span>
      <span>Data da visita: <span class="line" style="min-width:90px"></span></span>
    </div>
    <p class="muted">Marque uma resposta por critério. Deixe em branco o que não foi possível observar; a avaliação parcial é permitida.</p>
    ${sections}
    <h2>Contexto e observações</h2>
    <div class="q"><strong>Motivo da visita e o que a equipe encontrou</strong><div class="answer"><span class="line" style="min-width:100%"></span><br><span class="line" style="min-width:100%"></span><br><span class="line" style="min-width:100%"></span></div></div>
    <div class="total"><div><div class="muted">Pontuação total</div><strong>______ pontos</strong></div><div><div class="muted">Classificação</div><strong>________________</strong></div></div>
    <div class="sign"><div>Profissional avaliador</div><div>Responsável pela equipe</div></div>`);
}

function printDomicilioQuestionnaire() {
  printHtmlDocument('Questionário Savassi em branco', domQuestionnaireHtml());
}

function printDomicilioPanel(group) {
  if (!group) { toast('Lista não encontrada.', 'error'); return; }
  const summary = domicilioSummary(group);
  const rows = summary.people.map(item => `<tr>
    <td><strong>${esc(item.patient.name)}</strong><br><span class="muted">${esc(item.patient.cadastro)}</span></td>
    <td>${esc(item.level || 'Sem avaliação')}${item.score !== null ? `<br><span class="muted">${item.score} pontos</span>` : ''}</td>
    <td>${item.plan ? (item.priority === 10 ? 'Primeira' : `Nível ${item.priority}`) : '—'}</td>
    <td>${item.last ? fmtDateShort(item.last) : 'Nunca'}</td>
    <td>${item.next ? fmtDateShort(item.next.date) : item.due ? `<span class="late">${fmtDateShort(item.due)}</span>` : '—'}</td>
    <td>${esc((item.plan && item.plan.professionalName) || '—')}</td>
    <td>${esc(item.record.note || '—')}</td>
  </tr>`).join('');
  const html = domPrintWrap('Painel de domiciliados', `${domPrintHead(`Painel de domiciliados — ${group.name}`, `${summary.people.length} pessoas • ${summary.late} atrasadas • ${summary.upcoming} na agenda • ${summary.schedule.unscheduled.length} sem vaga`)}
    <table><thead><tr><th>Pessoa</th><th>Classificação</th><th>Prioridade</th><th>Última visita</th><th>Data esperada</th><th>Profissional</th><th>Observação</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="7">Nenhuma pessoa na lista.</td></tr>'}</tbody></table>
    <h2>Dias de visita</h2>
    <p>${esc((domicilioStore().settings.visitWeekdays || []).map(day => WEEKDAYS_FULL[Number(day)]).join(', ') || 'Nenhum dia configurado')} • ${Number(domicilioStore().settings.dailyCapacity)} visitas por dia.</p>`);
  printHtmlDocument('Painel de domiciliados', html);
}

function printDomicilioRoute(group) {
  if (!group) { toast('Lista não encontrada.', 'error'); return; }
  const summary = domicilioSummary(group);
  const settings = domicilioStore().settings;
  const visits = summary.schedule.visits
    .filter(visit => visit.status === 'scheduled')
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date));
  const byDate = new Map();
  visits.forEach(visit => {
    if (!byDate.has(visit.date)) byDate.set(visit.date, []);
    byDate.get(visit.date).push(visit);
  });
  const dayNames = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  const body = visits.length ? [...byDate.keys()].sort().map(date => {
    const rows = byDate.get(date).map(visit => {
      const item = summary.people.find(person => person.patient.id === visit.patientId);
      if (!item) return '';
      const address = [item.patient.address, item.patient.neighborhood].filter(Boolean).join(' — ');
      return `<tr>
        <td><strong>${esc(item.patient.name)}</strong><br><span class="muted">Cadastro ${esc(item.patient.cadastro)}</span></td>
        <td>${esc(address || 'Endereço não informado')}<br><span class="muted">${esc(item.patient.phone || 'sem telefone')}</span></td>
        <td>${esc(item.level || 'Sem avaliação')}${item.score !== null ? `<br><span class="muted">${item.score} pontos</span>` : ''}</td>
        <td>${esc((item.plan && item.plan.professionalName) || 'Equipe')}</td>
        <td><span class="box"></span> realizada &nbsp; <span class="box"></span> não realizada</td>
        <td></td>
      </tr>`;
    }).join('');
    return `<h2>${esc(dayNames[weekdayOf(date)] || '')}, ${fmtDate(date)}</h2>
      <table><thead><tr><th>Pessoa</th><th>Endereço</th><th>Classificação</th><th>Profissional</th><th>Resultado</th><th>Observação</th></tr></thead><tbody>${rows}</tbody></table>`;
  }).join('') : '<p class="muted">Nenhuma visita programada no momento.</p>';
  const html = domPrintWrap('Roteiro de visitas', `${domPrintHead(`Roteiro de visitas — ${group.name}`, `${visits.length} visita${visits.length === 1 ? '' : 's'} programada${visits.length === 1 ? '' : 's'} • ${esc((settings.visitWeekdays || []).map(day => WEEKDAYS_FULL[Number(day)]).join(', ') || 'sem dias configurados')} • até ${Number(settings.dailyCapacity)} por dia`)}
    ${body}
    <p class="foot">Leve este roteiro no dia. A ficha de classificação de cada pessoa pode ser impressa na aba Avaliações.</p>`);
  printHtmlDocument('Roteiro de visitas', html);
}

/* Pontuação ao vivo enquanto o questionário está aberto. */
document.addEventListener('change', event => {
  if (!event.target.closest('#dom-assess-form')) return;
  const form = document.getElementById('dom-assess-form');
  if (!form) return;
  const store = domicilioStore();
  if (!store.settings.showScores) return;
  const assessment = store.assessments.find(item => item.id === form.dataset.assess);
  if (!assessment) return;
  const instrument = assessment.instrumentSnapshot || store.instrument;
  const { answers } = domAnswersFromForm(instrument, form);
  const result = domEvaluate(instrument, answers);
  const box = document.getElementById('dom-assess-score');
  if (box) box.textContent = `Pontuação parcial: ${result.total} pontos • ${result.classificationLabel || 'sem faixa'}${result.partial ? ' (parcial)' : ''}`;
});
