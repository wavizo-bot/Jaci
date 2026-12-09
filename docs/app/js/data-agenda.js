'use strict';

/* ============================================================
   Agenda e visitas
   ============================================================ */

/* Profissionais cuja agenda é buscada no SissOnline.
   A lista real vem do cadastro do SISS; aqui ficam os da equipe da unidade. */
const SISS_PROFESSIONALS = [
  { id: 'fernanda', name: 'Fernanda Torres Albino', role: 'Médica', team: 'Equipe Ipê', cbo: '225125', tone: 'blue', synced: '24/11 • 06h42' },
  { id: 'mariana', name: 'Mariana Chults Travagin Juliano', role: 'Enfermeira', team: 'Equipe Ipê', cbo: '223505', tone: 'green', synced: '24/11 • 06h42' },
  { id: 'maico', name: 'Maycon Marques dos Reis Mello', role: 'Agente comunitário', team: '', cbo: '515105', tone: 'amber', synced: '24/11 • 06h40' },
  { id: 'paula', name: 'Paula Nogueira', role: 'Enfermeira', team: '', cbo: '223505', tone: 'clay', synced: '24/11 • 06h40' }
];

EVENTS.push(
  { id: 'e1', date: '2026-11-23', start: '08:00', end: '09:00', type: 'reuniao', title: 'Reunião de equipe', patientId: null, professional: 'Toda a unidade', place: 'Sala 2', status: 'realizado' },
  { id: 'e2', date: '2026-11-23', start: '09:30', end: '10:15', type: 'visita', title: 'Visita domiciliar', patientId: 'p2', professional: 'Maycon Marques dos Reis Mello', place: 'Rua das Palmeiras, 42', status: 'realizado' },
  { id: 'e3', date: '2026-11-23', start: '14:00', end: '14:40', type: 'consulta', title: 'Pré-natal — 26 semanas', patientId: 'p3', professional: 'Paula Nogueira', place: 'Sala 3', status: 'realizado' },
  { id: 'e4', date: '2026-11-24', start: '08:00', end: '12:00', type: 'consulta', title: 'Acolhimento e demanda espontânea', patientId: null, professional: 'Ricardo Alves', place: 'Recepção', status: 'confirmado' },
  { id: 'e5', date: '2026-11-24', start: '09:30', end: '10:15', type: 'visita', title: 'Visita domiciliar', patientId: 'p1', professional: 'Maycon Marques dos Reis Mello', place: 'Rua das Acácias, 128', status: 'confirmado' },
  { id: 'e6', date: '2026-11-24', start: '10:00', end: '10:30', type: 'consulta', title: 'Consulta de hipertensão', patientId: 'p7', professional: 'Ricardo Alves', place: 'Sala 2', status: 'falta' },
  { id: 'e7', date: '2026-11-24', start: '11:00', end: '11:45', type: 'visita', title: 'Curativo e controle glicêmico', patientId: 'p5', professional: 'Maycon Marques dos Reis Mello', place: 'Rua dos Ipês, 87', status: 'confirmado' },
  { id: 'e8', date: '2026-11-24', start: '14:00', end: '14:45', type: 'visita', title: 'Avaliação de mobilidade', patientId: 'p10', professional: 'Maycon Marques dos Reis Mello', place: 'Rua São Bento, 210', status: 'confirmado' },
  { id: 'e9', date: '2026-11-24', start: '15:30', end: '16:30', type: 'grupo', title: 'Grupo saúde mental', patientId: 'p6', professional: 'Helena Prado', place: 'Sala de grupo 1', status: 'confirmado' },
  { id: 'e10', date: '2026-11-25', start: '08:30', end: '09:10', type: 'consulta', title: 'Consulta em saúde mental', patientId: 'p6', professional: 'Ricardo Alves', place: 'Sala 2', status: 'confirmado' },
  { id: 'e11', date: '2026-11-25', start: '10:00', end: '10:30', type: 'exame', title: 'Coleta de exames', patientId: 'p1', professional: 'Laboratório Municipal', place: 'Laboratório Municipal', status: 'confirmado' },
  { id: 'e12', date: '2026-11-25', start: '13:30', end: '15:00', type: 'grupo', title: 'Grupo de gestantes', patientId: 'p3', professional: 'Paula Nogueira', place: 'Sala de grupo 2', status: 'confirmado' },
  { id: 'e13', date: '2026-11-25', start: '16:00', end: '17:00', type: 'reuniao', title: 'Reunião com NASF', patientId: null, professional: 'Helena Prado', place: 'Sala 1', status: 'confirmado' },
  { id: 'e14', date: '2026-11-26', start: '09:00', end: '09:45', type: 'visita', title: 'Visita de puericultura', patientId: 'p4', professional: 'Maycon Marques dos Reis Mello', place: 'Rua dos Ipês, 310, apto. 12', status: 'confirmado' },
  { id: 'e15', date: '2026-11-26', start: '14:00', end: '14:40', type: 'consulta', title: 'Pré-natal — 28 semanas', patientId: 'p3', professional: 'Paula Nogueira', place: 'Sala 3', status: 'confirmado' },
  { id: 'e16', date: '2026-11-26', start: '15:00', end: '15:45', type: 'visita', title: 'Visita domiciliar', patientId: 'p8', professional: 'Sandra Reis', place: 'Rua São Bento, 77', status: 'confirmado' },
  { id: 'e17', date: '2026-11-27', start: '08:00', end: '08:30', type: 'exame', title: 'Exames de rotina', patientId: 'p2', professional: 'Laboratório Municipal', place: 'Laboratório Municipal', status: 'confirmado' },
  { id: 'e18', date: '2026-11-27', start: '09:30', end: '10:15', type: 'visita', title: 'Busca ativa', patientId: 'p9', professional: 'Maycon Marques dos Reis Mello', place: 'Rua das Violetas, 53', status: 'confirmado' },
  { id: 'e19', date: '2026-11-27', start: '11:00', end: '11:30', type: 'consulta', title: 'Puericultura', patientId: 'p12', professional: 'Ricardo Alves', place: 'Sala 2', status: 'confirmado' },
  { id: 'e20', date: '2026-11-27', start: '13:00', end: '14:00', type: 'reuniao', title: 'Fechamento da semana', patientId: null, professional: 'Toda a unidade', place: 'Sala 1', status: 'confirmado' },
  { id: 'e21', date: '2026-11-28', start: '09:00', end: '10:30', type: 'grupo', title: 'Grupo bebês', patientId: 'p4', professional: 'Paula Nogueira', place: 'Sala de grupo 2', status: 'confirmado' },
  { id: 'e22', date: '2026-11-30', start: '10:00', end: '11:30', type: 'grupo', title: 'Grupo domiciliados', patientId: 'p10', professional: 'Paula Nogueira', place: 'Sala de grupo 1', status: 'confirmado' },
  { id: 'e23', date: '2026-12-01', start: '09:00', end: '09:45', type: 'visita', title: 'Busca ativa', patientId: 'p7', professional: 'Maycon Marques dos Reis Mello', place: 'Rua das Begônias, 240', status: 'confirmado' },
  { id: 'e24', date: '2026-12-02', start: '14:00', end: '15:30', type: 'grupo', title: 'Hipertensão e diabetes', patientId: 'p1', professional: 'Paula Nogueira', place: 'Sala de grupo 1', status: 'confirmado' },
  { id: 'e25', date: '2026-12-03', start: '08:30', end: '09:10', type: 'consulta', title: 'Consulta em saúde mental', patientId: 'p11', professional: 'Ricardo Alves', place: 'Sala 2', status: 'confirmado' },
  { id: 'e26', date: '2026-12-04', start: '10:00', end: '10:45', type: 'visita', title: 'Visita domiciliar', patientId: 'p10', professional: 'Maycon Marques dos Reis Mello', place: 'Rua São Bento, 210', status: 'confirmado' },
  { id: 'e27', date: '2026-12-09', start: '09:00', end: '09:30', type: 'consulta', title: 'Consulta de rotina', patientId: 'p5', professional: 'Paula Nogueira', place: 'Sala 3', status: 'confirmado' }
);

/* Agenda buscada no SISS para Fernanda e Mariana (Equipe Ipê). */
EVENTS.push(
  { id: 's1', siss: true, date: '2026-11-23', start: '10:00', end: '10:40', type: 'consulta', title: 'Consulta de hipertensão', patientId: 'p7', professional: 'Fernanda Torres Albino', place: 'Sala 2', status: 'realizado' },
  { id: 's2', siss: true, date: '2026-11-24', start: '08:00', end: '09:30', type: 'consulta', title: 'Acolhimento e demanda espontânea', patientId: null, professional: 'Fernanda Torres Albino', place: 'Recepção', status: 'confirmado' },
  { id: 's3', siss: true, date: '2026-11-24', start: '10:30', end: '11:10', type: 'consulta', title: 'Pré-natal — 26 semanas', patientId: 'p3', professional: 'Fernanda Torres Albino', place: 'Sala 3', status: 'confirmado' },
  { id: 's4', siss: true, date: '2026-11-25', start: '09:00', end: '09:40', type: 'consulta', title: 'Puericultura', patientId: 'p4', professional: 'Fernanda Torres Albino', place: 'Sala 2', status: 'confirmado' },
  { id: 's5', siss: true, date: '2026-11-26', start: '10:30', end: '11:10', type: 'consulta', title: 'Pré-natal — 28 semanas', patientId: 'p3', professional: 'Fernanda Torres Albino', place: 'Sala 3', status: 'confirmado' },
  { id: 's6', siss: true, date: '2026-11-27', start: '08:30', end: '09:10', type: 'consulta', title: 'Consulta em saúde mental', patientId: 'p6', professional: 'Fernanda Torres Albino', place: 'Sala 2', status: 'confirmado' },
  { id: 's7', siss: true, date: '2026-11-23', start: '09:00', end: '09:45', type: 'visita', title: 'Visita de puericultura', patientId: 'p4', professional: 'Mariana Chults Travagin Juliano', place: 'Rua dos Ipês, 310, apto. 12', status: 'realizado' },
  { id: 's8', siss: true, date: '2026-11-24', start: '09:00', end: '09:40', type: 'visita', title: 'Curativo e controle glicêmico', patientId: 'p5', professional: 'Mariana Chults Travagin Juliano', place: 'Rua dos Ipês, 87', status: 'confirmado' },
  { id: 's9', siss: true, date: '2026-11-24', start: '11:00', end: '11:40', type: 'visita', title: 'Visita domiciliar', patientId: 'p8', professional: 'Mariana Chults Travagin Juliano', place: 'Rua São Bento, 77', status: 'confirmado' },
  { id: 's10', siss: true, date: '2026-11-25', start: '13:30', end: '15:00', type: 'grupo', title: 'Grupo de gestantes', patientId: 'p3', professional: 'Mariana Chults Travagin Juliano', place: 'Sala de grupo 2', status: 'confirmado' },
  { id: 's11', siss: true, date: '2026-11-26', start: '08:30', end: '09:10', type: 'consulta', title: 'Consulta de enfermagem', patientId: 'p11', professional: 'Mariana Chults Travagin Juliano', place: 'Sala 1', status: 'confirmado' },
  { id: 's12', siss: true, date: '2026-11-27', start: '10:00', end: '10:40', type: 'visita', title: 'Visita de acompanhamento', patientId: 'p10', professional: 'Mariana Chults Travagin Juliano', place: 'Rua São Bento, 210', status: 'confirmado' }
);

VISITS.push(
  {
    id: 'v1', patientId: 'p1', date: '2026-11-24', time: '09:30', status: 'pendente', priority: 'Prioridade 2',
    type: 'Visita mensal', reason: 'Hipertensão e diabetes — aferição de pressão, glicemia e adesão medicamentosa.'
  },
  {
    id: 'v2', patientId: 'p5', date: '2026-11-24', time: '11:00', status: 'pendente', priority: 'Prioridade 1',
    type: 'Curativo', reason: 'Troca de curativo em ferida de perna direita e controle glicêmico.'
  },
  {
    id: 'v3', patientId: 'p10', date: '2026-11-24', time: '14:00', status: 'pendente', priority: 'Prioridade 1',
    type: 'Visita mensal', reason: 'Pós-AVC — avaliação de mobilidade, pele e prevenção de quedas.'
  },
  {
    id: 'v4', patientId: 'p2', date: '2026-11-21', time: '10:00', status: 'atrasada', priority: 'Prioridade 1', daysLate: 3,
    type: 'Visita mensal', reason: 'Paciente acamado • hipertensão • prevenção de lesões por pressão.'
  },
  {
    id: 'v5', patientId: 'p8', date: '2026-11-19', time: '09:00', status: 'atrasada', priority: 'Prioridade 1', daysLate: 5,
    type: 'Visita mensal', reason: 'DPOC grave com oxigenoterapia domiciliar • dispneia aos esforços.'
  },
  {
    id: 'v6', patientId: 'p4', date: '2026-11-26', time: '09:00', status: 'proxima', priority: 'Prioridade 2',
    type: 'Puericultura', reason: 'Crescimento, desenvolvimento e atualização da vacina tríplice viral.'
  },
  {
    id: 'v7', patientId: 'p9', date: '2026-11-27', time: '09:30', status: 'proxima', priority: 'Prioridade 2',
    type: 'Busca ativa', reason: 'Confirmar telefone e endereço • gestante de 12 semanas sem contato.'
  },
  {
    id: 'v8', patientId: 'p11', date: '2026-11-23', time: '15:00', status: 'concluida', priority: 'Prioridade 3',
    type: 'Visita de acompanhamento', reason: 'Saúde mental — escuta e adesão medicamentosa.', completedAt: '15h35'
  },
  {
    id: 'v9', patientId: 'p5', date: '2026-11-17', time: '11:00', status: 'concluida', priority: 'Prioridade 1',
    type: 'Curativo', reason: 'Troca de curativo e aferição de glicemia capilar.', completedAt: '11h50'
  },
  {
    id: 'v10', patientId: 'p12', date: '2026-11-22', time: '10:00', status: 'ausente', priority: 'Prioridade 3',
    type: 'Puericultura', reason: 'Mãe informou viagem; visita reagendada para 27/11.', completedAt: '10h10'
  }
);
