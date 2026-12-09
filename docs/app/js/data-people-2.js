'use strict';

/* ============================================================
   Pessoas — parte 2 (fichas 004827 a 004832)
   ============================================================ */

PATIENTS.push(
  {
    id: 'p7',
    cadastro: '004827',
    name: 'Cleide Rocha',
    cpf: '663.220.841-17',
    cns: '',
    birth: '1981-09-14',
    phone: '(11) 98871-2093',
    phone2: '',
    address: 'Rua das Begônias, 240',
    neighborhood: 'Vila Esperança',
    city: 'Jundiaí — SP',
    team: 'Equipe Verde',
    microarea: '01',
    tags: [['Hipertensão', 'red'], ['Cadastro incompleto', 'clay']],
    conditions: ['cronico'],
    incomplete: true,
    lastVisit: '2026-10-20',
    nextVisit: '2026-11-24',
    risk: 'Médio',
    summary: 'Hipertensa em tratamento recente. Cadastro sem CNS e sem contato de emergência. Faltou à consulta de hoje.',
    alerts: [
      { tone: 'alert', icon: 'alert-circle', title: 'Cadastro sem CNS', detail: 'Campo obrigatório para vinculação à equipe e faturamento' },
      { tone: 'alert', icon: 'calendar', title: 'Faltou à consulta de hoje', detail: 'Consulta às 10h00 com Dr. Ricardo • busca ativa necessária' },
      { tone: 'warning', icon: 'heart-pulse', title: 'Pressão acima da meta', detail: 'PA 150/95 mmHg em 20/10 • terapia combinada iniciada' }
    ],
    programs: [
      { name: 'Hipertensão arterial', detail: 'Terapia combinada iniciada em outubro', progress: 42, tone: 'red', icon: 'heart-pulse' },
      { name: 'Cadastro completo', detail: 'Falta CNS e contato de emergência', progress: 35, tone: 'clay', icon: 'user' },
      { name: 'Busca ativa', detail: 'Falta na consulta de 24/11', progress: 20, tone: 'amber', icon: 'phone' }
    ],
    history: [
      { date: '2026-11-24', title: 'Consulta não compareceu', detail: 'Falta registrada às 10h00 • equipe deve fazer busca ativa', tone: 'alert' },
      { date: '2026-10-20', title: 'Consulta na UBS', detail: 'PA 150/95 mmHg • iniciada terapia combinada', tone: 'warning' },
      { date: '2026-09-08', title: 'Aferição na UBS', detail: 'PA 138/86 mmHg • orientação sobre sal e atividade física', tone: 'done' }
    ],
    household: [
      { name: 'Lucas Rocha', relation: 'Filho', age: '16 anos' }
    ],
    notesList: [
      { text: 'Cadastro importado do BI sem CNS. Precisa de conferência na recepção antes do próximo atendimento.', author: 'Sistema', date: '23/11/2026', time: '18h02' }
    ]
  },
  {
    id: 'p8',
    cadastro: '004828',
    name: 'Raimundo Nonato da Silva',
    cpf: '287.554.009-38',
    cns: '892 0019 5520 771',
    birth: '1965-06-30',
    phone: '(11) 97330-1184',
    phone2: '',
    address: 'Rua São Bento, 77',
    neighborhood: 'Centro',
    city: 'Jundiaí — SP',
    team: 'Equipe Verde',
    microarea: '01',
    tags: [['DPOC', 'purple'], ['Oxigênio domiciliar', 'blue'], ['Visita atrasada', 'clay']],
    conditions: ['cronico', 'domiciliado'],
    incomplete: false,
    lastVisit: '2026-10-15',
    nextVisit: '2026-11-19',
    risk: 'Alto',
    summary: 'DPOC grave com oxigenoterapia domiciliar. Visita atrasada há 5 dias. Mora com a esposa, que é a cuidadora principal.',
    alerts: [
      { tone: 'alert', icon: 'alert-triangle', title: 'Visita atrasada há 5 dias', detail: 'Prevista para 19/11 • prioridade 1 • uso de oxigênio' },
      { tone: 'warning', icon: 'activity', title: 'Dispneia aos esforços', detail: 'Relato da esposa em contato telefônico em 21/11' },
      { tone: 'info', icon: 'stethoscope', title: 'Consulta médica em 03/12', detail: 'Avaliação respiratória • sala 2 • 10h00' }
    ],
    programs: [
      { name: 'DPOC', detail: 'Oxigenoterapia domiciliar • dispneia aos esforços', progress: 40, tone: 'purple', icon: 'activity' },
      { name: 'Visita em dia', detail: 'Atrasada há 5 dias • prioridade 1', progress: 25, tone: 'clay', icon: 'map-pin' },
      { name: 'Cuidador principal', detail: 'Esposa Iracema • orientações de suporte', progress: 55, tone: 'blue', icon: 'users' }
    ],
    history: [
      { date: '2026-11-19', title: 'Visita não realizada', detail: 'Atrasada há 5 dias • equipe sem vaga na semana', tone: 'alert' },
      { date: '2026-10-15', title: 'Visita domiciliar', detail: 'Uso de O2 domiciliar • dispneia aos esforços • orientações', tone: 'warning' },
      { date: '2026-09-10', title: 'Consulta médica', detail: 'Espirometria solicitada • ajuste de broncodilatador', tone: 'done' },
      { date: '2026-08-12', title: 'Visita domiciliar', detail: 'Sem febre • saturação 92% em ar ambiente', tone: 'done' }
    ],
    household: [
      { name: 'Iracema da Silva', relation: 'Esposa e cuidadora', age: '58 anos' }
    ],
    notesList: [
      { text: 'A esposa relatou piora da falta de ar em esforços leves. Orientada a procurar a UBS se houver febre ou piora súbita.', author: 'Sandra Reis', date: '21/11/2026', time: '09h40' }
    ]
  },
  {
    id: 'p9',
    cadastro: '004829',
    name: 'Fernanda Souza',
    cpf: '741.209.556-80',
    cns: '891 0055 2091 663',
    birth: '1997-08-03',
    phone: '',
    phone2: '',
    address: 'Rua das Violetas, 53',
    neighborhood: 'Jardim Tarumã',
    city: 'Jundiaí — SP',
    team: 'Equipe Verde',
    microarea: '03',
    tags: [['Gestante', 'clay'], ['Cadastro incompleto', 'amber'], ['Busca ativa', 'blue']],
    conditions: ['gestante'],
    incomplete: true,
    lastVisit: '2026-11-05',
    nextVisit: '2026-11-27',
    risk: 'Médio',
    summary: 'Gestante de 12 semanas, primeiro pré-natal. Cadastro sem telefone, o que dificulta lembretes e busca ativa. Visita agendada para 27/11.',
    alerts: [
      { tone: 'alert', icon: 'phone', title: 'Cadastro sem telefone', detail: 'Não é possível enviar lembretes por WhatsApp ou SMS' },
      { tone: 'info', icon: 'map-pin', title: 'Visita de busca ativa em 27/11', detail: '09h30 • confirmar endereço e dados de contato' },
      { tone: 'info', icon: 'heart-pulse', title: 'Pré-natal de 12 semanas', detail: 'Primeira consulta realizada em 05/11 • exames solicitados' }
    ],
    programs: [
      { name: 'Pré-natal', detail: '12 semanas • primeiro acompanhamento', progress: 30, tone: 'green', icon: 'heart-pulse' },
      { name: 'Cadastro completo', detail: 'Falta telefone e contato de emergência', progress: 45, tone: 'amber', icon: 'user' },
      { name: 'Busca ativa', detail: 'Visita domiciliar em 27/11', progress: 40, tone: 'blue', icon: 'map-pin' }
    ],
    history: [
      { date: '2026-11-27', title: 'Visita de busca ativa', detail: 'Confirmar telefone, endereço e vínculo com o pré-natal', tone: 'info' },
      { date: '2026-11-05', title: 'Teste de gravidez e acolhimento', detail: 'Gestação confirmada • encaminhada ao pré-natal', tone: 'done' },
      { date: '2026-10-30', title: 'Cadastro na unidade', detail: 'Importado do BI sem telefone • endereço a confirmar', tone: 'warning' }
    ],
    household: [
      { name: 'Diego Almeida', relation: 'Companheiro', age: '32 anos' }
    ],
    notesList: [
      { text: 'Cadastro veio do BI sem telefone. Tentativa de contato por vizinha não confirmou o número. Priorizar visita para atualizar os dados.', author: 'Maycon Marques dos Reis Mello', date: '22/11/2026', time: '14h25' }
    ]
  },
  {
    id: 'p10',
    cadastro: '004830',
    name: 'Antônio Pereira',
    cpf: '174.630.882-09',
    cns: '890 0066 3310 224',
    birth: '1956-04-21',
    phone: '(11) 99175-4420',
    phone2: '(11) 3377-2098',
    address: 'Rua São Bento, 210',
    neighborhood: 'Centro',
    city: 'Jundiaí — SP',
    team: 'Equipe Verde',
    microarea: '01',
    tags: [['Pós-AVC', 'purple'], ['Domiciliado', 'blue'], ['Risco de queda', 'clay']],
    conditions: ['cronico', 'domiciliado'],
    incomplete: false,
    lastVisit: '2026-11-10',
    nextVisit: '2026-11-24',
    risk: 'Alto',
    summary: 'Pós-AVC com hemiparesia à direita e risco de queda. Domiciliado, recebe apoio da filha. Visita hoje às 14h para avaliação de mobilidade.',
    alerts: [
      { tone: 'info', icon: 'map-pin', title: 'Visita domiciliar hoje às 14h', detail: 'Avaliação de mobilidade e prevenção de quedas' },
      { tone: 'warning', icon: 'alert-triangle', title: 'Risco de queda elevado', detail: 'Banheiro sem barra de apoio • tapetes soltos na sala' },
      { tone: 'info', icon: 'activity', title: 'Fisioterapia duas vezes por semana', detail: 'Encaminhamento renovado em 14/10' }
    ],
    programs: [
      { name: 'Pós-AVC', detail: 'Hemiparesia à direita • acompanhamento multiprofissional', progress: 52, tone: 'purple', icon: 'activity' },
      { name: 'Domiciliados', detail: 'Visita mensal • apoio da filha', progress: 70, tone: 'blue', icon: 'home' },
      { name: 'Prevenção de quedas', detail: 'Adaptações no domicílio pendentes', progress: 35, tone: 'clay', icon: 'shield' }
    ],
    history: [
      { date: '2026-11-24', title: 'Visita domiciliar prevista', detail: 'Avaliação de mobilidade, pele e risco de queda', tone: 'info' },
      { date: '2026-11-10', title: 'Visita domiciliar', detail: 'Avaliação de mobilidade • sem úlceras • fisioterapia em dia', tone: 'done' },
      { date: '2026-10-14', title: 'Fisioterapia', detail: 'Encaminhamento renovado • duas sessões semanais', tone: 'done' },
      { date: '2026-09-16', title: 'Consulta médica', detail: 'Controle de fatores de risco • sem novos déficits', tone: 'done' }
    ],
    household: [
      { name: 'Renata Pereira', relation: 'Filha e cuidadora', age: '39 anos' }
    ],
    notesList: [
      { text: 'A filha pediu orientação sobre adaptações no banheiro. Informada sobre o fluxo de avaliação da fisioterapia e apoio da assistência social.', author: 'Maycon Marques dos Reis Mello', date: '10/11/2026', time: '15h15' }
    ]
  },
  {
    id: 'p11',
    cadastro: '004831',
    name: 'Juliana Alves',
    cpf: '820.447.113-56',
    cns: '889 0022 7710 445',
    birth: '1990-12-11',
    phone: '(11) 98520-3390',
    phone2: '',
    address: 'Rua das Hortênsias, 301, fundos',
    neighborhood: 'Jardim Tarumã',
    city: 'Jundiaí — SP',
    team: 'Equipe Verde',
    microarea: '03',
    tags: [['Saúde mental', 'purple'], ['Grupo', 'green'], ['Acompanhamento', 'blue']],
    conditions: ['mental'],
    incomplete: false,
    lastVisit: '2026-11-23',
    nextVisit: '2026-12-03',
    risk: 'Médio',
    summary: 'Acompanhamento em saúde mental com apoio do NASF. Participa do grupo semanal e mantém consultas mensais. Mora sozinha, com apoio da irmã.',
    alerts: [
      { tone: 'info', icon: 'stethoscope', title: 'Consulta em 03/12 às 08h30', detail: 'Dr. Ricardo • revisão do plano terapêutico' },
      { tone: 'info', icon: 'users', title: 'Grupo saúde mental hoje às 15h30', detail: 'Sala de grupo 1 • presença confirmada' },
      { tone: 'info', icon: 'file-text', title: 'Receita de medicação renovada', detail: 'Retirar na farmácia até 10/12' }
    ],
    programs: [
      { name: 'Saúde mental', detail: 'Acompanhamento mensal • quadro estável', progress: 62, tone: 'purple', icon: 'brain' },
      { name: 'Grupo de acompanhamento', detail: 'Presença em 8 dos últimos 10 encontros', progress: 78, tone: 'green', icon: 'users' },
      { name: 'Rede de apoio', detail: 'Irmã participa das consultas de revisão', progress: 60, tone: 'blue', icon: 'heart' }
    ],
    history: [
      { date: '2026-12-03', title: 'Consulta em saúde mental', detail: 'Revisão do plano terapêutico • sala 2', tone: 'info' },
      { date: '2026-11-23', title: 'Visita domiciliar', detail: 'Escuta e adesão medicamentosa • sem intercorrências', tone: 'done' },
      { date: '2026-11-09', title: 'Grupo saúde mental', detail: 'Participou do encontro sobre manejo da ansiedade', tone: 'info' },
      { date: '2026-10-26', title: 'Consulta', detail: 'Mantido plano terapêutico • boa adesão', tone: 'done' }
    ],
    household: [
      { name: 'Patrícia Alves', relation: 'Irmã e apoio próximo', age: '42 anos' }
    ],
    notesList: [
      { text: 'Relata que o grupo tem ajudado a organizar a rotina. Mantém o trabalho de meio período e pediu orientação sobre direitos trabalhistas.', author: 'Helena Prado', date: '09/11/2026', time: '16h45' }
    ]
  },
  {
    id: 'p12',
    cadastro: '004832',
    name: 'Vitor Hugo Nunes',
    cpf: '—',
    cns: '888 0044 1200 881',
    birth: '2022-10-05',
    phone: '(11) 99208-7741',
    phone2: '(11) 3344-8890',
    address: 'Rua das Begônias, 88',
    neighborhood: 'Vila Esperança',
    city: 'Jundiaí — SP',
    team: 'Equipe Verde',
    microarea: '01',
    tags: [['Asma', 'blue'], ['Infantil', 'amber'], ['Puericultura', 'green']],
    conditions: ['infantil'],
    incomplete: false,
    lastVisit: '2026-11-02',
    nextVisit: '2026-11-27',
    risk: 'Médio',
    summary: 'Criança de 4 anos com asma leve intermitente. Usa bombinha de resgate conforme necessidade. Consulta de puericultura em 27/11.',
    alerts: [
      { tone: 'info', icon: 'stethoscope', title: 'Puericultura em 27/11 às 11h', detail: 'Dr. Ricardo • crescimento e controle da asma' },
      { tone: 'warning', icon: 'activity', title: 'Crise de asma em 02/11', detail: 'Uso de salbutamol • sem necessidade de pronto atendimento' },
      { tone: 'info', icon: 'shield', title: 'Vacina influenza aplicada', detail: 'Dose anual em 30/09 • sem reações' }
    ],
    programs: [
      { name: 'Asma', detail: 'Leve intermitente • plano de ação entregue à mãe', progress: 58, tone: 'blue', icon: 'activity' },
      { name: 'Puericultura', detail: '4 anos • crescimento adequado', progress: 65, tone: 'green', icon: 'baby' },
      { name: 'Vacinação', detail: 'Calendário infantil em dia', progress: 95, tone: 'amber', icon: 'shield' }
    ],
    history: [
      { date: '2026-11-27', title: 'Consulta de puericultura', detail: 'Avaliação de crescimento e controle da asma', tone: 'info' },
      { date: '2026-11-02', title: 'Visita domiciliar', detail: 'Crise de asma leve • orientado uso de bombinha', tone: 'warning' },
      { date: '2026-09-30', title: 'Vacinação', detail: 'Vacina influenza aplicada • sem reações', tone: 'done' },
      { date: '2026-08-14', title: 'Consulta de puericultura', detail: 'Peso e altura adequados • desenvolvimento normal', tone: 'done' }
    ],
    household: [
      { name: 'Patrícia Nunes', relation: 'Mãe', age: '33 anos' },
      { name: 'Marcos Nunes', relation: 'Pai', age: '36 anos' }
    ],
    notesList: [
      { text: 'Mãe recebeu o plano de ação para crises e foi orientada sobre os sinais de gravidade. Mantém a bombinha na mochila da escola.', author: 'Paula Nogueira', date: '02/11/2026', time: '09h30' }
    ]
  }
);
