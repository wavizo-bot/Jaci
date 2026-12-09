'use strict';

/* ============================================================
   Relatórios e indicadores
   ============================================================ */

REPORTS.push(
  {
    id: 'r1', category: 'Cuidado', title: 'Faxina de cadastros', icon: 'sparkles', tone: 'clay',
    description: 'Auditoria de inconsistências, duplicidades e campos obrigatórios da ficha.',
    metric: '14', metricLabel: 'inconsistências', tag: 'Cadastro Clínico',
    columns: ['Cadastro', 'Pessoa', 'Inconsistência', 'Prioridade'],
    rows: [
      ['004827', 'Cleide Rocha', 'Sem CNS', 'Alta'],
      ['004829', 'Fernanda Souza', 'Sem telefone', 'Alta'],
      ['004832', 'Vitor Hugo Nunes', 'Endereço sem complemento', 'Média'],
      ['004822', 'José Carlos Ferreira', 'Nascimento divergente no BI', 'Média'],
      ['004825', 'Maria de Lurdes Martins', 'Telefone duplicado', 'Baixa']
    ],
    summary: [
      { value: '14', label: 'inconsistências', tone: 'clay' },
      { value: '5', label: 'críticas', tone: 'amber' },
      { value: '9', label: 'em revisão', tone: 'blue' },
      { value: '2', label: 'duplicidades', tone: 'purple' }
    ],
    note: 'A Faxina compara a base local com o BI e aponta o que impede a vinculação correta à equipe. Nenhum dado é alterado sem confirmação.'
  },
  {
    id: 'r2', category: 'Cuidado', title: 'Linha do cuidado', icon: 'heart-pulse', tone: 'green',
    description: 'Cobertura por condição e pessoas com acompanhamento em atraso.',
    metric: '82%', metricLabel: 'em dia', tag: 'Cuidado',
    columns: ['Condição', 'Pessoas', 'Em dia', 'Atrasadas'],
    rows: [
      ['Hipertensão', '186', '162', '24'],
      ['Diabetes', '94', '71', '23'],
      ['Gestação', '22', '20', '2'],
      ['Saúde mental', '38', '31', '7'],
      ['Domiciliados', '19', '14', '5']
    ],
    summary: [
      { value: '359', label: 'pessoas acompanhadas', tone: 'green' },
      { value: '82%', label: 'em dia', tone: 'blue' },
      { value: '61', label: 'atrasos', tone: 'amber' },
      { value: '19', label: 'domiciliados', tone: 'purple' }
    ]
  },
  {
    id: 'r3', category: 'Cuidado', title: 'Acompanhamento de consultas', icon: 'stethoscope', tone: 'blue',
    description: 'Solicitações, agendamentos e realização de consultas especializadas.',
    metric: '96', metricLabel: 'solicitações', tag: 'SissOnline',
    columns: ['Especialidade', 'Solicitadas', 'Agendadas', 'Realizadas'],
    rows: [
      ['Cardiologia', '14', '11', '9'],
      ['Oftalmologia', '22', '18', '15'],
      ['Neurologia', '9', '6', '4'],
      ['Ultrassonografia', '17', '15', '13'],
      ['Ortopedia', '11', '8', '6']
    ],
    summary: [
      { value: '96', label: 'solicitações', tone: 'blue' },
      { value: '62', label: 'agendadas', tone: 'green' },
      { value: '48', label: 'realizadas', tone: 'amber' },
      { value: '14', label: 'aguardando', tone: 'clay' }
    ]
  },
  {
    id: 'r4', category: 'Cuidado', title: 'Horizonte de cuidado', icon: 'target', tone: 'purple',
    description: 'Programação de 90 dias com prioridade, próxima ação e pessoas sem vaga.',
    metric: '23', metricLabel: 'no horizonte', tag: 'Planejamento',
    columns: ['Pessoa', 'Prioridade', 'Próxima ação', 'Prazo'],
    rows: [
      ['José Carlos Ferreira', 'Prioridade 1', 'Visita domiciliar', 'Atrasada 3 dias'],
      ['Raimundo Nonato', 'Prioridade 1', 'Visita domiciliar', 'Atrasada 5 dias'],
      ['Maria Aparecida', 'Prioridade 2', 'Visita mensal', 'Hoje'],
      ['Antônio Pereira', 'Prioridade 2', 'Visita mensal', 'Hoje'],
      ['Fernanda Souza', 'Prioridade 2', 'Busca ativa', '27/11']
    ],
    summary: [
      { value: '23', label: 'pessoas no horizonte', tone: 'purple' },
      { value: '5', label: 'prioridade 1', tone: 'clay' },
      { value: '2', label: 'sem vaga', tone: 'amber' },
      { value: '90', label: 'dias de planejamento', tone: 'green' }
    ]
  },
  {
    id: 'r5', category: 'Cadastros', title: 'Cadastros incompletos', icon: 'alert-circle', tone: 'amber',
    description: 'Campos obrigatórios ausentes que impedem vinculação, contato ou faturamento.',
    metric: '14', metricLabel: 'para revisar', tag: 'Qualidade',
    columns: ['Pessoa', 'Cadastro', 'Pendência', 'Desde'],
    rows: [
      ['Cleide Rocha', '004827', 'CNS', '20/11'],
      ['Fernanda Souza', '004829', 'Telefone', '30/10'],
      ['Vitor Hugo Nunes', '004832', 'Complemento do endereço', '12/11'],
      ['Joana Prado', '005041', 'Data de nascimento', '18/11'],
      ['Carlos Eduardo', '005087', 'Contato de emergência', '19/11']
    ],
    summary: [
      { value: '14', label: 'cadastros', tone: 'amber' },
      { value: '5', label: 'críticos', tone: 'clay' },
      { value: '9', label: 'em revisão', tone: 'blue' },
      { value: '96%', label: 'base completa', tone: 'green' }
    ]
  },
  {
    id: 'r6', category: 'Cadastros', title: 'Duplicidades e unificação', icon: 'copy', tone: 'purple',
    description: 'Pares com alta semelhança que podem ser unificados com segurança.',
    metric: '3', metricLabel: 'pares', tag: 'Faxina',
    columns: ['Registro A', 'Registro B', 'Semelhança', 'Situação'],
    rows: [
      ['Maria A. dos Santos • 004821', 'Maria Aparecida S. • 005102', 'CPF e nascimento', 'Revisar'],
      ['José C. Ferreira • 004822', 'José Carlos F. • 005118', 'CNS e nome', 'Revisar'],
      ['Ana B. Oliveira • 004823', 'Ana Beatriz O. • 005133', 'Telefone e endereço', 'Baixo risco']
    ],
    summary: [
      { value: '3', label: 'pares', tone: 'purple' },
      { value: '2', label: 'alta semelhança', tone: 'clay' },
      { value: '1', label: 'baixo risco', tone: 'green' },
      { value: '0', label: 'unificados hoje', tone: 'blue' }
    ],
    note: 'A unificação preserva todo o histórico dos dois registros e pode ser desfeita por 30 dias.'
  },
  {
    id: 'r7', category: 'Cadastros', title: 'Território e microáreas', icon: 'map', tone: 'green',
    description: 'Distribuição da população por microárea, ACS e cobertura estimada.',
    metric: '1.284', metricLabel: 'pessoas', tag: 'Território',
    columns: ['Microárea', 'ACS', 'Pessoas', 'Cobertura'],
    rows: [
      ['01', 'Sandra Reis', '228', '96%'],
      ['02', 'Lívia Campos', '214', '94%'],
      ['03', 'Maycon Marques dos Reis Mello', '246', '97%'],
      ['04', 'Rita Souza', '198', '92%'],
      ['05', 'João Batista', '203', '95%'],
      ['06', 'Vera Lúcia', '195', '93%']
    ],
    summary: [
      { value: '6', label: 'microáreas', tone: 'green' },
      { value: '1.284', label: 'pessoas', tone: 'blue' },
      { value: '95%', label: 'cobertura', tone: 'amber' },
      { value: '8', label: 'áreas de risco', tone: 'clay' }
    ]
  },
  {
    id: 'r8', category: 'Visitas', title: 'Produção de visitas', icon: 'map-pin', tone: 'green',
    description: 'Previstas, realizadas e cobertura por profissional no mês.',
    metric: '312', metricLabel: 'no mês', tag: 'Visitas',
    columns: ['Profissional', 'Previstas', 'Realizadas', 'Cobertura'],
    rows: [
      ['Maycon Marques dos Reis Mello', '42', '39', '93%'],
      ['Sandra Reis', '38', '34', '89%'],
      ['Lívia Campos', '30', '27', '90%'],
      ['Equipe Verde', '110', '100', '91%'],
      ['Equipe Azul', '98', '86', '88%']
    ],
    summary: [
      { value: '312', label: 'visitas no mês', tone: 'green' },
      { value: '91%', label: 'cobertura', tone: 'blue' },
      { value: '18', label: 'atrasadas', tone: 'clay' },
      { value: '2,4 km', label: 'rota média', tone: 'amber' }
    ]
  },
  {
    id: 'r9', category: 'Visitas', title: 'Classificação de risco', icon: 'activity', tone: 'clay',
    description: 'Pessoas por classificação, frequência de visita e atrasos.',
    metric: '27', metricLabel: 'em atraso', tag: 'Savassi / AD1',
    columns: ['Classificação', 'Pessoas', 'Frequência', 'Em atraso'],
    rows: [
      ['Prioridade 1', '34', 'Mensal', '6'],
      ['Prioridade 2', '87', 'Trimestral', '9'],
      ['Prioridade 3', '143', 'Semestral', '12'],
      ['Sem classificação', '3', '—', '3']
    ],
    summary: [
      { value: '264', label: 'classificados', tone: 'clay' },
      { value: '34', label: 'prioridade 1', tone: 'amber' },
      { value: '27', label: 'atrasos', tone: 'purple' },
      { value: '3', label: 'sem classificação', tone: 'blue' }
    ]
  },
  {
    id: 'r10', category: 'Comunicação', title: 'Avisos enviados', icon: 'megaphone', tone: 'blue',
    description: 'Campanhas, respostas e faltas por tipo de mensagem.',
    metric: '303', metricLabel: 'mensagens', tag: 'WhatsApp',
    columns: ['Campanha', 'Enviados', 'Respostas', 'Faltas'],
    rows: [
      ['Lembrete de consulta', '186', '112', '14'],
      ['Grupo de gestantes', '48', '39', '5'],
      ['Vacinação infantil', '42', '18', '0'],
      ['Busca ativa', '27', '11', '3']
    ],
    summary: [
      { value: '303', label: 'mensagens', tone: 'blue' },
      { value: '180', label: 'respostas', tone: 'green' },
      { value: '22', label: 'faltas', tone: 'clay' },
      { value: '87%', label: 'entrega', tone: 'amber' }
    ]
  },
  {
    id: 'r11', category: 'Comunicação', title: 'Efetividade do WhatsApp', icon: 'message', tone: 'green',
    description: 'Entrega, confirmação e uso por conta ao longo dos meses.',
    metric: '87%', metricLabel: 'entrega', tag: 'Comunicação',
    columns: ['Período', 'Enviados', 'Entregues', 'Confirmados'],
    rows: [
      ['Novembro', '303', '291', '180'],
      ['Outubro', '412', '398', '241'],
      ['Setembro', '356', '340', '201']
    ],
    summary: [
      { value: '87%', label: 'entrega', tone: 'green' },
      { value: '59%', label: 'confirmação', tone: 'blue' },
      { value: '2', label: 'contas ativas', tone: 'amber' },
      { value: '180/300', label: 'cota de hoje', tone: 'purple' }
    ]
  },
  {
    id: 'r12', category: 'Comunicação', title: 'Ligações e transcrições', icon: 'phone', tone: 'purple',
    description: 'Histórico do Telefone Chamador vinculado às fichas e às visitas.',
    metric: '42', metricLabel: 'ligações', tag: 'Android',
    columns: ['Data', 'Contato', 'Duração', 'Vinculado a'],
    rows: [
      ['24/11 08h12', 'Maria Aparecida', '02h18', 'Ficha 004821'],
      ['23/11 15h40', 'José Carlos', '04h05', 'Ficha 004822'],
      ['23/11 11h02', 'Número desconhecido', '00h48', 'Não vinculado'],
      ['22/11 09h30', 'Fernanda Souza', '01h12', 'Ficha 004829']
    ],
    summary: [
      { value: '42', label: 'ligações', tone: 'purple' },
      { value: '18', label: 'vinculadas', tone: 'green' },
      { value: '6', label: 'transcrições', tone: 'blue' },
      { value: '2h34', label: 'tempo total', tone: 'amber' }
    ]
  },
  {
    id: 'r13', category: 'Gestão', title: 'Dimensionamento de enfermagem', icon: 'calculator', tone: 'purple',
    description: 'Cálculo WISN/WPSN por categoria, com necessidade e quadro atual.',
    metric: '—', metricLabel: 'abrir dimensionamento', tag: 'WISN',
    columns: ['Categoria', 'Necessário', 'Atual', 'Razão'],
    rows: [
      ['Nenhum dimensionamento calculado', '—', '—', '—']
    ],
    summary: [
      { value: '—', label: 'quadro atual', tone: 'blue' },
      { value: '—', label: 'necessário (WISN)', tone: 'purple' },
      { value: '—', label: 'saldo', tone: 'amber' },
      { value: '—', label: 'razão WISN', tone: 'clay' }
    ],
    note: 'Abra Dimensionamento de enfermagem para informar unidade, produção e equipe. Os números são calculados com os dados reais deste computador.'
  },
  {
    id: 'r14', category: 'Gestão', title: 'Carga da equipe', icon: 'briefcase', tone: 'amber',
    description: 'Agenda, visitas e pendências por profissional na semana.',
    metric: '90', metricLabel: 'compromissos', tag: 'Equipe',
    columns: ['Profissional', 'Agenda', 'Visitas', 'Pendências'],
    rows: [
      ['Maycon Marques dos Reis Mello', '24', '18', '6'],
      ['Paula Nogueira', '19', '6', '3'],
      ['Ricardo Alves', '22', '0', '4'],
      ['Lívia Campos', '16', '8', '2'],
      ['Helena Prado', '9', '0', '1']
    ],
    summary: [
      { value: '90', label: 'compromissos', tone: 'amber' },
      { value: '32', label: 'visitas', tone: 'green' },
      { value: '16', label: 'pendências', tone: 'clay' },
      { value: '78%', label: 'ocorrência da agenda', tone: 'blue' }
    ]
  },
  {
    id: 'r15', category: 'Gestão', title: 'Indicadores Previne Brasil', icon: 'target', tone: 'green',
    description: 'Desempenho da equipe nos indicadores de financiamento da APS.',
    metric: '78%', metricLabel: 'média', tag: 'APS',
    columns: ['Indicador', 'Meta', 'Resultado', 'Situação'],
    rows: [
      ['Pré-natal — 6 consultas', '85%', '92%', 'Bom'],
      ['Vacinação infantil', '95%', '88%', 'Atenção'],
      ['Hipertensão — acompanhamento', '70%', '74%', 'Bom'],
      ['Diabetes — acompanhamento', '60%', '58%', 'Atenção'],
      ['Citopatológico', '40%', '47%', 'Bom']
    ],
    summary: [
      { value: '78%', label: 'média da equipe', tone: 'green' },
      { value: '3', label: 'acima da meta', tone: 'blue' },
      { value: '2', label: 'em atenção', tone: 'amber' },
      { value: '1', label: 'abaixo da meta', tone: 'clay' }
    ]
  }
);


/* ============================================================
   Relatórios com a base real
   ============================================================ */

/* Substitui as amostras de demonstração por números e nomes que saem dos
   cadastros reais deste computador. Onde a base não tem o dado, a coluna
   fica sem número em vez de inventar. */
const REPORTS_DEMO_SNAPSHOT = JSON.parse(JSON.stringify(REPORTS));

function restoreDemoReports() {
  REPORTS.length = 0;
  JSON.parse(JSON.stringify(REPORTS_DEMO_SNAPSHOT)).forEach(report => REPORTS.push(report));
}

function missingFieldReason(patient) {
  const text = value => String(value || '').trim();
  const semInformacao = value => !text(value) || /n[ãa]o informad[oa]/i.test(text(value));
  if (!text(patient.cns)) return 'Sem CNS';
  if (!text(patient.phone)) return 'Sem telefone';
  if (semInformacao(patient.address)) return 'Sem endereço';
  if (!/,\s*\d/.test(text(patient.address))) return 'Endereço sem número';
  if (!text(patient.birth)) return 'Sem data de nascimento';
  if (!text(patient.cpf).replace(/\D/g, '')) return 'Sem CPF';
  if (!text(patient.mae)) return 'Sem nome da mãe';
  if (semInformacao(patient.team)) return 'Sem equipe';
  if (!text(patient.microarea) || text(patient.microarea) === '00') return 'Sem microárea';
  if (semInformacao(patient.neighborhood)) return 'Sem bairro';
  if (!text(patient.cep).replace(/\D/g, '')) return 'Sem CEP';
  return 'Ficha do SISS marcada como incompleta';
}
function syncReportsToRealBase() {
  if (typeof LARGE_BASE_META === 'undefined' || !LARGE_BASE_META.total || !PATIENTS.length) return;
  const reportById = id => REPORTS.find(report => report.id === id);
  const total = PATIENTS.length;
  const incomplete = PATIENTS.filter(patient => patient.incomplete);
  const noNumber = PATIENTS.filter(patient => !/,\s*\d/.test(String(patient.address || '')));
  const countCondition = name => PATIENTS.filter(patient => (patient.conditions || []).includes(name)).length;
  const completePct = total ? Math.round(((total - incomplete.length) / total) * 100) : 0;
  const num = value => Number(value || 0).toLocaleString('pt-BR');

  const r1 = reportById('r1');
  if (r1) {
    const serious = incomplete.filter(patient => /Sem CNS|Sem telefone|Sem CPF/.test(missingFieldReason(patient)));
    r1.metric = num(incomplete.length);
    r1.metricLabel = 'inconsistências';
    r1.rows = incomplete.slice(0, 6).map(patient => {
      const reason = missingFieldReason(patient);
      const priority = /Sem CNS|Sem telefone|Sem CPF/.test(reason) ? 'Alta' : /Endereço|nascimento|equipe|microárea|bairro|CEP/.test(reason) ? 'Média' : 'Baixa';
      return [patient.cadastro, patient.name, reason, priority];
    });
    r1.summary = [
      { value: num(incomplete.length), label: 'inconsistências', tone: 'clay' },
      { value: num(serious.length), label: 'críticas', tone: 'amber' },
      { value: num(incomplete.length - serious.length), label: 'em revisão', tone: 'blue' },
      { value: '0', label: 'duplicidades', tone: 'purple' }
    ];
    r1.note = 'A Faxina usa a base real do SISS deste computador. A união por CNS, CPF e nome + nascimento já foi feita na importação; por isso não há duplicidades pendentes.';
  }

  const r2 = reportById('r2');
  if (r2) {
    const lines = [
      ['Hipertensão', 'hipertensao'],
      ['Diabetes', 'diabetes'],
      ['Gestação', 'gestante'],
      ['Saúde mental', 'mental'],
      ['Domiciliados', 'domiciliado'],
      ['Crianças', 'infantil']
    ];
    r2.metric = num(lines.reduce((sum, [, key]) => sum + countCondition(key), 0));
    r2.metricLabel = 'pessoas acompanhadas';
    r2.rows = lines.map(([label, key]) => [label, num(countCondition(key)), '—', '—']);
    r2.summary = [
      { value: num(total), label: 'cadastros na base', tone: 'green' },
      { value: num(incomplete.length), label: 'incompletos', tone: 'amber' },
      { value: num(countCondition('gestante')), label: 'gestantes', tone: 'clay' },
      { value: num(countCondition('domiciliado')), label: 'domiciliados', tone: 'purple' }
    ];
    r2.note = 'As colunas “Em dia” e “Atrasadas” só são preenchidas quando o histórico de consultas e visitas estiver sincronizado. Os totais por condição já são reais.';
  }

  const r3 = reportById('r3');
  if (r3) {
    const entries = typeof consultaEntries === 'function' ? consultaEntries() : [];
    const pessoas = new Set(entries.map(entry => consultaIdentity(entry))).size;
    const realizadas = entries.filter(entry => entry.status === 'ADMITIDO').length;
    const faltas = entries.filter(entry => entry.status === 'FALTOU').length;
    const canceladas = entries.filter(entry => entry.status === 'CANCELADO' || entry.status === 'TRANSFERIDO' || entry.status === 'RESERVA CANCELADA').length;
    const espontaneas = entries.filter(entry => entry.type === 'espontanea').length;
    const porProf = new Map();
    entries.forEach(entry => {
      if (!entry.professional) return;
      const item = porProf.get(entry.professional) || { total: 0, realizadas: 0, faltas: 0 };
      item.total += 1;
      if (entry.status === 'ADMITIDO') item.realizadas += 1;
      if (entry.status === 'FALTOU') item.faltas += 1;
      porProf.set(entry.professional, item);
    });
    const rows = [...porProf.entries()]
      .sort((a, b) => b[1].total - a[1].total)
      .slice(0, 8)
      .map(([name, item]) => [name, num(item.total), num(item.realizadas), num(item.faltas)]);
    r3.metric = num(entries.length);
    r3.metricLabel = 'consultas na agenda';
    r3.description = 'Consultas agendadas e demanda espontânea: quem faltou, quem cancelou, quem voltou a agendar e os totais por profissional e mês.';
    r3.columns = ['Profissional', 'Consultas', 'Realizadas', 'Faltas'];
    r3.tag = 'SissOnline';
    r3.rows = rows;
    r3.summary = [
      { value: num(entries.length), label: 'consultas na agenda', tone: 'blue' },
      { value: num(pessoas), label: 'pessoas', tone: 'green' },
      { value: num(realizadas), label: 'admitidas', tone: 'amber' },
      { value: num(faltas + canceladas), label: 'faltas e cancelamentos', tone: 'clay' }
    ];
    r3.note = entries.length
      ? `A agenda real tem ${num(entries.length)} consultas de ${num(porProf.size)} profissionais, sendo ${num(espontaneas)} de demanda espontânea. Os filtros, anotações e relatórios ficam na página Consultas.`
      : 'Ainda não há agenda do SISS guardada neste computador. A página Consultas fica vazia até a primeira busca real.';
  }

  const r4 = reportById('r4');
  if (r4) {
    r4.metric = num(noNumber.length);
    r4.metricLabel = 'endereços a completar';
    r4.rows = noNumber.slice(0, 6).map(patient => [patient.name, 'Prioridade 1', 'Completar número do endereço', '—']);
    r4.summary = [
      { value: num(noNumber.length), label: 'pessoas no horizonte', tone: 'purple' },
      { value: num(noNumber.filter(patient => patient.risk === 'Alto').length), label: 'prioridade 1', tone: 'clay' },
      { value: num(incomplete.length), label: 'cadastros a revisar', tone: 'amber' },
      { value: '90', label: 'dias de planejamento', tone: 'green' }
    ];
    r4.note = 'O horizonte lista pessoas reais sem número no endereço — o que impede a visita chegar. Sem data de consulta sincronizada, o prazo fica em aberto.';
  }

  const r5 = reportById('r5');
  if (r5) {
    r5.metric = num(incomplete.length);
    r5.metricLabel = 'para revisar';
    r5.columns = ['Pessoa', 'Cadastro', 'Pendência'];
    r5.rows = incomplete.slice(0, 6).map(patient => [patient.name, patient.cadastro, missingFieldReason(patient)]);
    r5.summary = [
      { value: num(incomplete.length), label: 'cadastros', tone: 'amber' },
      { value: num(incomplete.filter(patient => /Sem CNS/.test(missingFieldReason(patient))).length), label: 'sem CNS', tone: 'clay' },
      { value: num(incomplete.filter(patient => /Sem telefone/.test(missingFieldReason(patient))).length), label: 'sem telefone', tone: 'blue' },
      { value: completePct + '%', label: 'base completa', tone: 'green' }
    ];
  }

  const r6 = reportById('r6');
  if (r6) {
    r6.metric = '0';
    r6.metricLabel = 'pares';
    r6.rows = [];
    r6.summary = [
      { value: '0', label: 'pares', tone: 'purple' },
      { value: '0', label: 'alta semelhança', tone: 'clay' },
      { value: '0', label: 'baixo risco', tone: 'green' },
      { value: num(total), label: 'cadastros unificados', tone: 'blue' }
    ];
    r6.note = 'A base real já chega unificada por CNS, CPF e nome + nascimento. Nenhum par duplicado ficou pendente.';
  }

  const r7 = reportById('r7');
  if (r7) {
    const micro = new Map();
    PATIENTS.forEach(patient => {
      const key = String(patient.microarea || 'sem microárea').trim() || 'sem microárea';
      if (!micro.has(key)) micro.set(key, { total: 0, withNumber: 0 });
      const item = micro.get(key);
      item.total += 1;
      if (/,\s*\d/.test(String(patient.address || ''))) item.withNumber += 1;
    });
    const rows = [...micro.entries()].sort((a, b) => String(a[0]).localeCompare(String(b[0]), 'pt-BR', { numeric: true }));
    r7.metric = num(total);
    r7.metricLabel = 'pessoas';
    r7.columns = ['Microárea', 'Pessoas', 'Com número', 'Sem número'];
    r7.rows = rows.slice(0, 10).map(([key, item]) => [key === 'sem microárea' ? 'Sem microárea' : 'Microárea ' + key, num(item.total), num(item.withNumber), num(item.total - item.withNumber)]);
    r7.summary = [
      { value: num(micro.size), label: 'microáreas', tone: 'green' },
      { value: num(total), label: 'pessoas', tone: 'blue' },
      { value: num(noNumber.length), label: 'sem número', tone: 'amber' },
      { value: num(new Set(PATIENTS.map(patient => String(patient.address || '').replace(/,\s*\d.*$/, '').trim()).filter(Boolean)).size), label: 'ruas', tone: 'purple' }
    ];
  }

  const r8 = reportById('r8');
  if (r8) {
    const marked = Object.keys(state.visitOutcomes || {}).length;
    const savedDays = Array.isArray(state.savedVisitDays) ? state.savedVisitDays.length : 0;
    r8.metric = num(marked);
    r8.metricLabel = 'marcações';
    r8.rows = [];
    r8.summary = [
      { value: num(marked), label: 'endereços marcados', tone: 'green' },
      { value: num(savedDays), label: 'dias salvos', tone: 'blue' },
      { value: '0', label: 'enviados ao SISS', tone: 'amber' },
      { value: '0', label: 'pendentes', tone: 'clay' }
    ];
    r8.note = 'A produção começa a aparecer quando você marca os endereços do dia e salva a visita. Nenhum número de demonstração entra aqui.';
  }

  const r9 = reportById('r9');
  if (r9) {
    const groups = [
      ['Domiciliados', countCondition('domiciliado')],
      ['Condições crônicas', countCondition('cronico')],
      ['Gestantes', countCondition('gestante')],
      ['Saúde mental', countCondition('mental')],
      ['Crianças', countCondition('infantil')]
    ];
    r9.metric = num(groups.reduce((sum, [, value]) => sum + value, 0));
    r9.metricLabel = 'pessoas em acompanhamento';
    r9.columns = ['Grupo', 'Pessoas', 'Sem número no endereço', 'Prioridade'];
    r9.rows = groups.map(([label, value]) => {
      const members = PATIENTS.filter(patient => {
        if (label === 'Domiciliados') return (patient.conditions || []).includes('domiciliado');
        if (label === 'Condições crônicas') return (patient.conditions || []).includes('cronico');
        if (label === 'Gestantes') return (patient.conditions || []).includes('gestante');
        if (label === 'Saúde mental') return (patient.conditions || []).includes('mental');
        return (patient.conditions || []).includes('infantil');
      });
      return [label, num(value), num(members.filter(patient => !/,\s*\d/.test(String(patient.address || ''))).length), value ? 'Acompanhar' : '—'];
    });
  }

  const r12 = reportById('r12');
  if (r12) {
    r12.metric = '0';
    r12.metricLabel = 'ligações';
    r12.rows = [];
    r12.summary = [
      { value: '0', label: 'ligações no período', tone: 'purple' },
      { value: '0', label: 'transcrições', tone: 'blue' },
      { value: '0', label: 'retornos pendentes', tone: 'amber' },
      { value: '—', label: 'duração média', tone: 'green' }
    ];
    r12.note = 'Este computador ainda não registra ligações. A tela fica vazia até o primeiro registro, em vez de mostrar nomes de exemplo.';
  }
}
