'use strict';

/* ============================================================
   Pessoas — parte 1 (fichas 004821 a 004826)
   ============================================================ */

PATIENTS.push(
  {
    id: 'p1',
    cadastro: '004821',
    name: 'Maria Aparecida dos Santos',
    cpf: '412.885.730-21',
    cns: '898 0012 3456 789',
    birth: '1958-03-12',
    phone: '(11) 98765-4321',
    phone2: '(11) 3345-1180',
    address: 'Rua das Acácias, 128',
    neighborhood: 'Jardim Tarumã',
    city: 'Jundiaí — SP',
    team: 'Equipe Verde',
    microarea: '03',
    tags: [['Hipertensão', 'red'], ['Diabetes', 'amber'], ['Visita mensal', 'green']],
    conditions: ['cronico'],
    incomplete: false,
    lastVisit: '2026-10-27',
    nextVisit: '2026-11-24',
    risk: 'Médio',
    summary: 'Hipertensa e diabética, acompanhada em visita mensal. Mora com a filha e o neto. Prefere atendimento pela manhã.',
    alerts: [
      { tone: 'warning', icon: 'droplet', title: 'Exame de sangue amanhã', detail: 'Laboratório Municipal • 25/11 às 08h00 • jejum de 8 horas' },
      { tone: 'info', icon: 'map-pin', title: 'Visita domiciliar hoje', detail: '09h30 • aferição de pressão, glicemia e adesão medicamentosa' },
      { tone: 'info', icon: 'file-text', title: 'Receita de losartana vence em 12 dias', detail: 'Renovação pode ser solicitada na próxima consulta' }
    ],
    programs: [
      { name: 'Hipertensão arterial', detail: 'Última aferição 142/88 mmHg em 27/10', progress: 72, tone: 'green', icon: 'heart-pulse' },
      { name: 'Diabetes mellitus', detail: 'HbA1c 7,4% em setembro/2026', progress: 68, tone: 'amber', icon: 'droplet' },
      { name: 'Visita em dia', detail: 'Próxima visita hoje às 09h30', progress: 80, tone: 'clay', icon: 'map-pin' }
    ],
    history: [
      { date: '2026-11-24', title: 'Visita domiciliar prevista', detail: 'Aferição de PA, glicemia capilar e revisão da adesão medicamentosa', tone: 'info' },
      { date: '2026-11-18', title: 'Consulta na UBS', detail: 'Renovação de losartana e metformina • sem queixas novas', tone: 'done' },
      { date: '2026-10-27', title: 'Visita domiciliar', detail: 'PA 142/88 mmHg • glicemia 138 mg/dL • orientação alimentar', tone: 'done' },
      { date: '2026-09-15', title: 'Exame de controle', detail: 'HbA1c 7,4% • creatinina e ureia dentro da referência', tone: 'done' },
      { date: '2026-08-20', title: 'Grupo de hipertensão e diabetes', detail: 'Participou do encontro mensal na sala de grupo 1', tone: 'info' }
    ],
    household: [
      { name: 'Sônia Maria dos Santos', relation: 'Filha', age: '46 anos' },
      { name: 'Davi dos Santos Lima', relation: 'Neto', age: '14 anos' }
    ],
    notesList: [
      { text: 'Prefere ser visitada antes das 10h. A filha acompanha as consultas e ajuda na organização dos medicamentos.', author: 'Maycon Marques dos Reis Mello', date: '18/11/2026', time: '10h42' },
      { text: 'Relatou tontura ao levantar. Orientada a levantar devagar e aferir a pressão antes do café da manhã.', author: 'Paula Nogueira', date: '27/10/2026', time: '15h08' }
    ]
  },
  {
    id: 'p2',
    cadastro: '004822',
    name: 'José Carlos Ferreira',
    cpf: '318.442.190-05',
    cns: '897 0044 2210 336',
    birth: '1949-07-04',
    phone: '(11) 98120-7743',
    phone2: '',
    address: 'Rua das Palmeiras, 42',
    neighborhood: 'Vila Esperança',
    city: 'Jundiaí — SP',
    team: 'Equipe Verde',
    microarea: '03',
    tags: [['Acamado', 'purple'], ['Hipertensão', 'red'], ['Visita atrasada', 'clay']],
    conditions: ['cronico', 'domiciliado'],
    incomplete: false,
    lastVisit: '2026-10-30',
    nextVisit: '2026-11-21',
    risk: 'Alto',
    summary: 'Paciente acamado após fratura de fêmur. Hipertenso, depende da esposa para cuidados diários. Visita domiciliar atrasada há 3 dias.',
    alerts: [
      { tone: 'alert', icon: 'alert-triangle', title: 'Visita atrasada há 3 dias', detail: 'Prevista para 21/11 • prioridade 1 • acamado' },
      { tone: 'warning', icon: 'file-text', title: 'Receita de anti-hipertensivo vence em 5 dias', detail: 'Sem consulta agendada na unidade' },
      { tone: 'info', icon: 'droplet', title: 'Exames de rotina em 27/11', detail: 'Coleta às 08h00 no Laboratório Municipal' }
    ],
    programs: [
      { name: 'Pessoa acamada', detail: 'Prevenção de úlceras por pressão • mudança de decúbito', progress: 45, tone: 'purple', icon: 'home' },
      { name: 'Hipertensão arterial', detail: 'Última PA 158/92 mmHg em 30/10', progress: 52, tone: 'red', icon: 'heart-pulse' },
      { name: 'Visita em dia', detail: 'Atrasada há 3 dias • prioridade 1', progress: 30, tone: 'clay', icon: 'map-pin' }
    ],
    history: [
      { date: '2026-11-21', title: 'Visita não realizada', detail: 'Equipe sem vaga no dia • visita permanece na fila de atrasadas', tone: 'alert' },
      { date: '2026-10-30', title: 'Consulta médica', detail: 'Ajuste de anti-hipertensivo • solicitados exames de controle', tone: 'done' },
      { date: '2026-10-02', title: 'Visita domiciliar', detail: 'PA 158/92 mmHg • orientação sobre adesão e cuidados com a pele', tone: 'warning' },
      { date: '2026-09-05', title: 'Avaliação de enfermagem', detail: 'Sem lesões por pressão • vacinação em dia', tone: 'done' }
    ],
    household: [
      { name: 'Conceição Ferreira', relation: 'Esposa e cuidadora', age: '74 anos' }
    ],
    notesList: [
      { text: 'A esposa refere dificuldade para administrar os comprimidos no horário correto. Sugerido organizador semanal de medicação.', author: 'Sandra Reis', date: '02/10/2026', time: '11h20' }
    ]
  },
  {
    id: 'p3',
    cadastro: '004823',
    name: 'Ana Beatriz Oliveira',
    cpf: '702.118.460-90',
    cns: '896 0021 7744 120',
    birth: '1998-05-22',
    phone: '(11) 99654-2098',
    phone2: '',
    address: 'Rua dos Ipês, 310, apto. 12',
    neighborhood: 'Jardim Tarumã',
    city: 'Jundiaí — SP',
    team: 'Equipe Verde',
    microarea: '03',
    tags: [['Gestante', 'clay'], ['Pré-natal', 'green'], ['Grupo', 'amber']],
    conditions: ['gestante'],
    incomplete: false,
    lastVisit: '2026-11-12',
    nextVisit: '2026-11-26',
    risk: 'Baixo',
    summary: 'Gestante de 28 semanas, pré-natal de baixo risco. Mãe do Miguel. Participa do grupo de gestantes às quartas-feiras.',
    alerts: [
      { tone: 'info', icon: 'stethoscope', title: 'Pré-natal em 26/11 às 14h', detail: 'Enfermeira Paula • sala 3 • 28 semanas' },
      { tone: 'info', icon: 'users', title: 'Grupo de gestantes em 25/11', detail: '13h30 • sala de grupo 2 • tema: amamentação' },
      { tone: 'warning', icon: 'message', title: 'Confirmação de presença pendente', detail: 'Lembrete enviado há 2 dias, sem resposta' }
    ],
    programs: [
      { name: 'Pré-natal', detail: '28 semanas • 7 consultas realizadas • risco habitual', progress: 72, tone: 'green', icon: 'heart-pulse' },
      { name: 'Grupo de gestantes', detail: '8 de 10 encontros previstos', progress: 80, tone: 'clay', icon: 'users' },
      { name: 'Puericultura do Miguel', detail: 'Acompanhamento do filho • 8 meses', progress: 60, tone: 'amber', icon: 'baby' }
    ],
    history: [
      { date: '2026-11-26', title: 'Pré-natal — 28 semanas', detail: 'Consulta com enfermeira • sala 3 • 14h00', tone: 'info' },
      { date: '2026-11-12', title: 'Pré-natal — 26 semanas', detail: 'Peso +1,2 kg • PA 110/70 mmHg • movimentos fetais presentes', tone: 'done' },
      { date: '2026-10-29', title: 'Grupo de gestantes', detail: 'Encontro sobre amamentação e rede de apoio', tone: 'info' },
      { date: '2026-10-15', title: 'Ultrassonografia obstétrica', detail: 'Exame sem alterações • crescimento adequado', tone: 'done' }
    ],
    household: [
      { name: 'Miguel Oliveira', relation: 'Filho', age: '8 meses', patientId: 'p4' },
      { name: 'Rafael Lima', relation: 'Companheiro', age: '31 anos' }
    ],
    notesList: [
      { text: 'Relata sono fragmentado por causa do Miguel. Orientada sobre rede de apoio e alternância de turnos com o companheiro.', author: 'Paula Nogueira', date: '12/11/2026', time: '15h10' }
    ]
  },
  {
    id: 'p4',
    cadastro: '004824',
    name: 'Miguel Oliveira',
    cpf: '—',
    cns: '895 0088 1200 447',
    birth: '2026-03-18',
    phone: '(11) 99654-2098',
    phone2: '',
    address: 'Rua dos Ipês, 310, apto. 12',
    neighborhood: 'Jardim Tarumã',
    city: 'Jundiaí — SP',
    team: 'Equipe Verde',
    microarea: '03',
    tags: [['Bebê', 'amber'], ['Puericultura', 'green'], ['Vacina atrasada', 'clay']],
    conditions: ['infantil'],
    incomplete: false,
    lastVisit: '2026-09-22',
    nextVisit: '2026-11-27',
    risk: 'Médio',
    summary: 'Lactente de 8 meses, acompanhado em puericultura. Tríplice viral em atraso. Mãe é a Ana Beatriz, também acompanhada pela equipe.',
    alerts: [
      { tone: 'alert', icon: 'alert-circle', title: 'Vacina tríplice viral atrasada', detail: 'Dose prevista aos 6 meses • atraso de 18 dias' },
      { tone: 'info', icon: 'map-pin', title: 'Visita de puericultura em 27/11', detail: '09h00 • crescimento, desenvolvimento e vacinação' },
      { tone: 'info', icon: 'baby', title: 'Introdução alimentar em andamento', detail: 'Frutas e papas salgadas • sem sinais de alergia' }
    ],
    programs: [
      { name: 'Puericultura', detail: '8 meses • peso 8,1 kg • desenvolvimento adequado', progress: 60, tone: 'green', icon: 'baby' },
      { name: 'Vacinação', detail: 'Tríplice viral em atraso há 18 dias', progress: 50, tone: 'clay', icon: 'shield' },
      { name: 'Grupo bebês', detail: 'Próximo encontro em 28/11', progress: 40, tone: 'amber', icon: 'users' }
    ],
    history: [
      { date: '2026-11-27', title: 'Visita de puericultura', detail: 'Avaliação de crescimento e atualização vacinal', tone: 'info' },
      { date: '2026-10-18', title: 'Vacinação', detail: 'Tríplice viral não aplicada • mãe relata febre no dia', tone: 'warning' },
      { date: '2026-09-22', title: 'Consulta de puericultura', detail: 'Peso 8,1 kg • comprimento 70 cm • desenvolvimento adequado', tone: 'done' },
      { date: '2026-07-20', title: 'Vacinação', detail: 'Pentavalente e VIP aplicadas • sem reações', tone: 'done' }
    ],
    household: [
      { name: 'Ana Beatriz Oliveira', relation: 'Mãe', age: '28 anos', patientId: 'p3' },
      { name: 'Rafael Lima', relation: 'Pai', age: '31 anos' }
    ],
    notesList: [
      { text: 'Mãe informou que o bebê aceitou bem a papa de legumes. Reforçada a importância de manter o aleitamento materno até os 2 anos.', author: 'Paula Nogueira', date: '22/09/2026', time: '10h05' }
    ]
  },
  {
    id: 'p5',
    cadastro: '004825',
    name: 'Maria de Lurdes Martins',
    cpf: '509.773.120-44',
    cns: '894 0033 8871 002',
    birth: '1952-01-09',
    phone: '(11) 97442-8830',
    phone2: '(11) 3322-7741',
    address: 'Rua dos Ipês, 87',
    neighborhood: 'Vila Esperança',
    city: 'Jundiaí — SP',
    team: 'Equipe Verde',
    microarea: '02',
    tags: [['Domiciliada', 'blue'], ['Diabetes', 'amber'], ['Curativo', 'clay']],
    conditions: ['cronico', 'domiciliado'],
    incomplete: false,
    lastVisit: '2026-11-17',
    nextVisit: '2026-11-24',
    risk: 'Alto',
    summary: 'Idosa domiciliada com diabetes e ferida crônica na perna direita. Recebe curativo semanal e apoio da sobrinha. Mora sozinha.',
    alerts: [
      { tone: 'info', icon: 'map-pin', title: 'Visita domiciliar hoje às 11h', detail: 'Curativo em ferida de perna direita • controle glicêmico' },
      { tone: 'warning', icon: 'droplet', title: 'Glicemia capilar acima da meta', detail: 'Última medida 214 mg/dL em 17/11' },
      { tone: 'info', icon: 'stethoscope', title: 'Consulta na UBS em 02/12', detail: 'Avaliação da ferida e ajuste do tratamento' }
    ],
    programs: [
      { name: 'Diabetes mellitus', detail: 'Glicemia 214 mg/dL • em ajuste terapêutico', progress: 48, tone: 'amber', icon: 'droplet' },
      { name: 'Ferida crônica', detail: 'Curativo semanal • redução de 30% desde outubro', progress: 58, tone: 'clay', icon: 'activity' },
      { name: 'Domiciliados', detail: 'Visita semanal • apoio da sobrinha', progress: 75, tone: 'blue', icon: 'home' }
    ],
    history: [
      { date: '2026-11-24', title: 'Visita domiciliar prevista', detail: 'Troca de curativo e aferição de glicemia capilar', tone: 'info' },
      { date: '2026-11-17', title: 'Visita domiciliar', detail: 'Curativo trocado • ferida em redução • glicemia 214 mg/dL', tone: 'warning' },
      { date: '2026-11-03', title: 'Consulta na UBS', detail: 'Avaliação da ferida • ajuste da insulina noturna', tone: 'done' },
      { date: '2026-10-20', title: 'Visita domiciliar', detail: 'Orientação sobre cuidados com os pés e alimentação', tone: 'done' }
    ],
    household: [
      { name: 'Marta Martins', relation: 'Sobrinha e apoiadora', age: '51 anos' }
    ],
    notesList: [
      { text: 'Mora sozinha. A sobrinha passa nos fins de semana e ajuda com compras e medicação. Deixar orientações por escrito em letras grandes.', author: 'Maycon Marques dos Reis Mello', date: '17/11/2026', time: '11h55' }
    ]
  },
  {
    id: 'p6',
    cadastro: '004826',
    name: 'Pedro Henrique Lima',
    cpf: '055.901.337-62',
    cns: '893 0077 4410 998',
    birth: '1992-02-17',
    phone: '(11) 98220-6614',
    phone2: '',
    address: 'Rua das Hortênsias, 19',
    neighborhood: 'Jardim Tarumã',
    city: 'Jundiaí — SP',
    team: 'Equipe Verde',
    microarea: '03',
    tags: [['Saúde mental', 'purple'], ['Grupo semanal', 'green']],
    conditions: ['mental'],
    incomplete: false,
    lastVisit: '2026-11-18',
    nextVisit: '2026-11-25',
    risk: 'Médio',
    summary: 'Acompanhamento em saúde mental compartilhado com o NASF. Participa do grupo semanal e mantém consultas regulares. Mora com a mãe.',
    alerts: [
      { tone: 'info', icon: 'stethoscope', title: 'Consulta em 25/11 às 08h30', detail: 'Dr. Ricardo • sala 2 • revisão de medicação' },
      { tone: 'info', icon: 'users', title: 'Grupo saúde mental hoje às 15h30', detail: 'Sala de grupo 1 • encontro semanal' },
      { tone: 'warning', icon: 'clock', title: 'Retirada de medicação até 30/11', detail: 'Receita disponível na farmácia da unidade' }
    ],
    programs: [
      { name: 'Saúde mental', detail: 'Acompanhamento compartilhado com NASF • estável', progress: 66, tone: 'purple', icon: 'brain' },
      { name: 'Grupo de acompanhamento', detail: 'Presença em 6 dos últimos 7 encontros', progress: 70, tone: 'green', icon: 'users' },
      { name: 'Projeto de vida', detail: 'Retomou curso profissionalizante em outubro', progress: 55, tone: 'blue', icon: 'target' }
    ],
    history: [
      { date: '2026-11-25', title: 'Consulta em saúde mental', detail: 'Revisão de medicação e plano de cuidado', tone: 'info' },
      { date: '2026-11-18', title: 'Grupo saúde mental', detail: 'Participou do encontro • relata melhora do sono', tone: 'done' },
      { date: '2026-10-28', title: 'Consulta', detail: 'Ajuste de medicação • sono melhor • sem efeitos adversos', tone: 'done' },
      { date: '2026-10-07', title: 'Atendimento com NASF', detail: 'Escuta qualificada • metas de curto prazo revisadas', tone: 'done' }
    ],
    household: [
      { name: 'Neusa Lima', relation: 'Mãe', age: '61 anos' }
    ],
    notesList: [
      { text: 'Relatou melhora do sono após ajuste da medicação. Está frequentando o curso de logística e quer retomar o estágio.', author: 'Helena Prado', date: '28/10/2026', time: '16h30' }
    ]
  }
);
