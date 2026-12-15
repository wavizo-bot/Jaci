'use strict';

/* ============================================================
   Acompanhamento de consultas
   ============================================================
   Incorpora ao Jaci o que antes vivia no programa Acompanhamento de
   Consultas: meses e profissionais armazenados, filtros de situação
   ("contém" e "última"), visão por pessoa ou por pessoa e profissional,
   ordem, modo de anotações, cópia/impressão e os relatórios quantitativos
   por profissional e por mês.

   A fonte é a agenda do SISS já guardada neste computador (SISS_AGENDA_STORED)
   com o histórico de até dois anos. Nada é inventado: quando o campo não veio
   do SISS, a linha fica sem o dado.
   ============================================================ */

const CONSULTA_STATUS_ORDER = [
  'AGENDADO', 'RESERVADO', 'AGENDA RESERVA', 'ADMITIDO',
  'FALTOU', 'CANCELADO', 'TRANSFERIDO', 'RESERVA CANCELADA', 'NÃO REALIZADO'
];

const CONSULTA_STATUS_FROM_JACI = {
  realizado: 'ADMITIDO',
  falta: 'FALTOU',
  cancelado: 'CANCELADO',
  confirmado: 'AGENDADO'
};

const CONSULTA_ORDER_LABELS = {
  alpha: 'ordem alfabética',
  recent: 'mais recentes primeiro',
  old: 'mais antigos primeiro',
  frequent: 'mais habituais primeiro',
  infrequent: 'menos habituais primeiro'
};

function consultaEnsureState() {
  if (!state.consultas || typeof state.consultas !== 'object') state.consultas = {};
  const defaults = {
    months: [], monthsTouched: false, profs: [], viewMode: 'junto', contains: 'TODAS', last: 'TODAS',
    type: 'todos', order: 'recent', notesMode: false, query: '', reportPercent: false, limit: 200,
    specialty: '', focusProf: '', filtersOpen: true
  };
  Object.keys(defaults).forEach(key => {
    if (!Object.prototype.hasOwnProperty.call(state.consultas, key)) state.consultas[key] = defaults[key];
  });
  if (!Array.isArray(state.consultas.months)) state.consultas.months = [];
  if (!Array.isArray(state.consultas.profs)) state.consultas.profs = [];
  if (!state.consultasNotes || typeof state.consultasNotes !== 'object') state.consultasNotes = {};
}

function consultaNormalizeStatus(raw) {
  const text = String(raw || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
  if (!text) return 'AGENDADO';
  if (text.startsWith('ADMITIDO')) return 'ADMITIDO';
  if (text.startsWith('ATENDIDO')) return 'ADMITIDO';
  if (text.startsWith('FALTOU')) return 'FALTOU';
  if (text.startsWith('RESERVA CANCELADA')) return 'RESERVA CANCELADA';
  if (text.startsWith('CANCELADO')) return 'CANCELADO';
  if (text.startsWith('TRANSFERIDO')) return 'TRANSFERIDO';
  if (text.startsWith('AGENDA RESERVA')) return 'AGENDA RESERVA';
  if (text.startsWith('RESERVADO')) return 'RESERVADO';
  if (text.startsWith('NAO REALIZADO')) return 'NÃO REALIZADO';
  if (text.startsWith('AGENDADO')) return 'AGENDADO';
  return text;
}

function consultaTypeOf(event) {
  const raw = String((event && event.sissType) || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return raw.includes('demanda') || raw.includes('espont') ? 'espontanea' : 'agendada';
}

function consultaTypeLabel(type) {
  return type === 'espontanea' ? 'Demanda espontânea' : 'Consulta agendada';
}

function consultaFriendlySpecialty(value) {
  const texto = String(value || '').trim();
  if (!texto) return '';
  return typeof sissFriendlySpecialty === 'function' ? sissFriendlySpecialty(texto) : texto;
}

function consultaSpecialtyByProfessional(name) {
  const key = normalize(name);
  if (!key) return '';
  /* A especialidade pode estar na descoberta da agenda, na lista real que
     veio do SISS, na base de profissionais ou no próprio registro lido dos
     relatórios. Procura em todas antes de desistir. */
  const listas = [];
  if (typeof sissActiveProfessionals === 'function') listas.push(sissActiveProfessionals());
  if (typeof agendaRealProfessionals === 'function') listas.push(agendaRealProfessionals());
  if (typeof SISS_AGENDA_PROFESSIONALS !== 'undefined' && Array.isArray(SISS_AGENDA_PROFESSIONALS)) listas.push(SISS_AGENDA_PROFESSIONALS);
  if (typeof SISS_PROFESSIONALS !== 'undefined' && Array.isArray(SISS_PROFESSIONALS)) listas.push(SISS_PROFESSIONALS);
  for (let i = 0; i < listas.length; i += 1) {
    const lista = Array.isArray(listas[i]) ? listas[i] : [];
    const found = lista.find(item => item && normalize(item.name) === key);
    if (!found) continue;
    const especialidade = consultaFriendlySpecialty(found.specialty || found.sissSpecialty);
    if (especialidade) return especialidade;
  }
  /* Sem cadastro de profissionais, quem decide é o que o próprio SISS
     registrou nos atendimentos — sempre uma especialidade por pessoa. */
  return '';
}

/* Alguns relatórios do SISS gravam "Médico" no campo da especialidade mesmo
   para quem é psiquiatra, pediatra ou ginecologista. "Médico" é o gênero
   profissional; a especialidade concreta, quando existe, é mais específica e
   não pode conviver com a genérica na mesma pessoa. */
function consultaSpecialtyRank(specialty) {
  const text = normalize(specialty);
  if (!text) return 0;
  if (text === 'medico') return 1;
  if (text === 'medico da familia') return 2;
  return 3;
}
function consultaPickSpecialty(counts) {
  if (!counts || !counts.size) return '';
  let best = '';
  let bestRank = -1;
  let bestCount = -1;
  counts.forEach((count, specialty) => {
    const rank = consultaSpecialtyRank(specialty);
    if (rank > bestRank || (rank === bestRank && count > bestCount)) {
      best = specialty;
      bestRank = rank;
      bestCount = count;
    }
  });
  return best;
}
/* Um profissional tem UM nome e UMA especialidade em toda a tela. Junta a
   caixa alta dos relatórios antigos com o nome bonito da agenda e resolve a
   especialidade pelo cadastro do SISS; sem cadastro, usa a especialidade mais
   frequente nos registros, sem misturar "Médico" com a especialidade real. */
function consultaUnifyProfessionals(list) {
  if (!Array.isArray(list) || !list.length) return;
  const ativos = consultaActiveProfessionalMap();
  const names = new Map();
  const specs = new Map();
  list.forEach(entry => {
    const key = normalize(entry.professional);
    if (!key) return;
    if (!names.has(key)) names.set(key, new Map());
    const nameCount = names.get(key);
    nameCount.set(entry.professional, (nameCount.get(entry.professional) || 0) + 1);
    if (entry.specialty) {
      if (!specs.has(key)) specs.set(key, new Map());
      const specCount = specs.get(key);
      specCount.set(entry.specialty, (specCount.get(entry.specialty) || 0) + 1);
    }
  });
  const canonical = new Map();
  names.forEach((nameCount, key) => {
    let chosen = ativos.get(key) || '';
    if (!chosen) {
      chosen = [...nameCount.entries()].sort((a, b) => b[1] - a[1])[0][0];
    }
    canonical.set(key, typeof sissTitleName === 'function' ? sissTitleName(chosen) : chosen);
  });
  const specialtyOf = new Map();
  names.forEach((nameCount, key) => {
    const fromRegistry = consultaSpecialtyByProfessional(canonical.get(key) || key);
    specialtyOf.set(key, fromRegistry || consultaPickSpecialty(specs.get(key)));
  });
  list.forEach(entry => {
    const key = normalize(entry.professional);
    if (!key) return;
    entry.professional = canonical.get(key) || entry.professional;
    entry.specialty = specialtyOf.get(key) || '';
  });
}

let consultaEntriesCache = { key: '', list: [] };

function consultaEntries() {
  const hasSiss = typeof sissAgendaHasEvents === 'function' && sissAgendaHasEvents();
  const source = hasSiss
    ? sissAgendaEvents()
    : (typeof agendaEventSource === 'function' ? agendaEventSource() : (typeof EVENTS !== 'undefined' ? EVENTS : []));
  const atendimentos = typeof sissAtendimentos === 'function' ? sissAtendimentos() : [];
  const key = `${hasSiss ? 'siss' : 'demo'}|${source.length}|${atendimentos.length}|${PATIENTS.length}|${source.length ? (source[0].id || source[0].date) : ''}|${source.length ? (source[source.length - 1].id || source[source.length - 1].date) : ''}`;
  if (consultaEntriesCache.key === key) return consultaEntriesCache.list;

  const list = [];
  /* A especialidade do profissional não muda de um atendimento para outro.
     Sem este cache, cada um dos milhares de registros relia a lista de
     profissionais do armazenamento local na abertura do programa. */
  const especialidadeCache = new Map();
  const especialidadeDoProfissional = nome => {
    const chave = normalize(nome || '');
    if (!chave) return '';
    if (especialidadeCache.has(chave)) return especialidadeCache.get(chave);
    const valor = consultaSpecialtyByProfessional(nome);
    especialidadeCache.set(chave, valor);
    return valor;
  };
  source.forEach((event, index) => {
    if (!event || !event.date) return;
    /* A demanda espontânea e a ficha AT0008 entram na agenda para o dia
       ficar completo, mas aqui elas já vêm do relatório de atendimentos:
       contar as duas fontes duplicaria a mesma consulta. */
    if (event.atendimento || event.espontanea) return;
    const patient = typeof agendaPatientForEvent === 'function' ? agendaPatientForEvent(event) : null;
    const professional = typeof sissTitleName === 'function'
      ? sissTitleName(event.professional || '')
      : String(event.professional || '').trim();
    const status = event.sissStatus
      ? consultaNormalizeStatus(event.sissStatus)
      : (CONSULTA_STATUS_FROM_JACI[event.status] || 'AGENDADO');
    list.push({
      id: event.id || `consulta-${index}`,
      date: event.date,
      start: event.start || '',
      monthKey: String(event.date).slice(0, 7),
      status,
      statusRaw: String(event.sissStatus || '').trim(),
      type: consultaTypeOf(event),
      typeRaw: String(event.sissType || '').trim(),
      professional,
      specialty: consultaFriendlySpecialty(event.specialty) || especialidadeDoProfissional(professional),
      patient: patient ? patient.name : String(event.title || 'Não identificado').trim(),
      patientId: patient ? patient.id : '',
      cadastro: patient ? String(patient.cadastro || '').trim() : String(event.cadastro || '').trim(),
      cpf: patient ? String(patient.cpf || '').trim() : String(event.cpf || '').trim(),
      cns: patient ? String(patient.cns || '').trim() : String(event.cns || '').trim(),
      phone: patient ? String(patient.phone || '').trim() : String(event.phone || '').trim(),
      address: patient ? String(patient.address || '').trim() : '',
      procedures: [],
      sources: ['agenda']
    });
  });

  /* Atendimentos reais: confirmam consultas da agenda e trazem o que a
     agenda nunca viu (demanda espontânea). Mesma pessoa + mesmo profissional
     + mesma data é UM atendimento; profissional diferente no mesmo dia é
     outro. */
  if (atendimentos.length) {
    const porChave = new Map();
    list.forEach(entry => {
      const chave = `${entry.date}|${normalize(entry.professional)}|${consultaIdentity(entry)}`;
      if (!porChave.has(chave)) porChave.set(chave, []);
      porChave.get(chave).push(entry);
    });
    atendimentos.forEach(atendimento => {
      const pessoa = typeof atdPessoaChave === 'function' ? atdPessoaChave(atendimento) : '';
      const chave = `${atendimento.date}|${normalize(atendimento.professional)}|${pessoa}`;
      const encontrados = porChave.get(chave) || [];
      const alvo = encontrados.find(entry => entry.status !== 'ADMITIDO') || encontrados[0];
      const procedimentos = atendimento.procedures && atendimento.procedures.length
        ? atendimento.procedures
        : (atendimento.procedure ? [atendimento.procedure] : []);
      if (alvo) {
        /* A listagem de agendamentos (AT0000/AG0042) descreve o que estava
           marcado, não o que foi atendido: não pode transformar um
           agendamento em "admitido". */
        if (!atendimento.agendaList) {
          alvo.status = 'ADMITIDO';
          alvo.statusRaw = atendimento.situacao || 'ATENDIDO';
        }
        alvo.type = atendimento.tipo === 'espontanea' ? 'espontanea' : alvo.type;
        alvo.procedures = [...new Set([...(alvo.procedures || []), ...procedimentos])];
        alvo.sources = [...new Set([...(alvo.sources || ['agenda']), atendimento.fonte])];
        if (!alvo.cadastro && atendimento.cadastro) alvo.cadastro = atendimento.cadastro;
        if (!alvo.cpf && atendimento.cpf) alvo.cpf = atendimento.cpf;
        if (!alvo.cns && atendimento.cns) alvo.cns = atendimento.cns;
        if (!alvo.idade && atendimento.idade) alvo.idade = atendimento.idade;
        if (!alvo.sexo && atendimento.sexo) alvo.sexo = atendimento.sexo;
        if (!alvo.descricao && atendimento.descricao) alvo.descricao = atendimento.descricao;
        ['cid', 'ciap', 'cipesc', 'nanda'].forEach(campo => {
          if (!atendimento[campo]) return;
          alvo[campo] = typeof sissDiagJuntarCampos === 'function'
            ? sissDiagJuntarCampos(alvo[campo], atendimento[campo])
            : (alvo[campo] || atendimento[campo]);
        });
        if (Array.isArray(atendimento.diagnosticos) && atendimento.diagnosticos.length) {
          const atuais = Array.isArray(alvo.diagnosticos) ? alvo.diagnosticos : [];
          alvo.diagnosticos = [...new Set([...atuais, ...atendimento.diagnosticos])];
        }
        return;
      }
      const paciente = typeof atdPatientFor === 'function' ? atdPatientFor(atendimento) : null;
      const statusAgenda = atendimento.agendaList
        ? consultaNormalizeStatus(atendimento.situacao || 'AGENDADO')
        : 'ADMITIDO';
      const entrada = {
        id: `atd-${atendimento.id || chave}`,
        date: atendimento.date,
        start: atendimento.start || '',
        monthKey: String(atendimento.date).slice(0, 7),
        status: statusAgenda,
        statusRaw: atendimento.situacao || (atendimento.agendaList ? 'AGENDADO' : 'ATENDIDO'),
        type: atendimento.tipo === 'espontanea' ? 'espontanea' : 'agendada',
        typeRaw: atendimento.rotulo || '',
        professional: atendimento.professional || '',
        specialty: consultaFriendlySpecialty(atendimento.specialty) || especialidadeDoProfissional(atendimento.professional || ''),
        patient: paciente ? paciente.name : (atendimento.patient || 'Não identificado'),
        patientId: paciente ? paciente.id : '',
        cadastro: paciente ? String(paciente.cadastro || '').trim() : String(atendimento.cadastro || '').trim(),
        cpf: paciente ? String(paciente.cpf || '').trim() : String(atendimento.cpf || '').trim(),
        cns: paciente ? String(paciente.cns || '').trim() : String(atendimento.cns || '').trim(),
        phone: paciente ? String(paciente.phone || '').trim() : '',
        address: paciente ? String(paciente.address || '').trim() : '',
        procedures: procedimentos,
        servicos: atendimento.servicos && atendimento.servicos.length
          ? atendimento.servicos
          : (atendimento.servico ? [atendimento.servico] : []),
        idade: atendimento.idade || '',
        sexo: atendimento.sexo || '',
        cid: atendimento.cid || '',
        ciap: atendimento.ciap || '',
        cipesc: atendimento.cipesc || '',
        nanda: atendimento.nanda || '',
        diagnosticos: Array.isArray(atendimento.diagnosticos) ? atendimento.diagnosticos.slice() : [],
        descricao: atendimento.descricao || '',
        sources: [atendimento.fonte]
      };
      porChave.set(chave, [entrada]);
      list.push(entrada);
    });
  }

  /* Nome e especialidade de cada profissional ficam iguais em todas as
     linhas: a caixa alta de um relatório antigo não cria uma segunda pessoa,
     e "Médico" não convive com "Psiquiatria" na mesma profissional. */
  consultaUnifyProfessionals(list);

  list.sort((a, b) => String(a.date + a.start).localeCompare(String(b.date + b.start)));
  consultaEntriesCache = { key, list };
  return list;
}

function consultaMonthKeys(entries) {
  return [...new Set(entries.map(entry => entry.monthKey))].sort();
}

function consultaProfessionalNames(entries) {
  return [...new Set(entries.map(entry => entry.professional).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

/* Mesma regra do DIA A DIA → Agenda: só entram nos filtros de Consultas os
   profissionais com agenda próxima do dia atual. Quem atendeu há meses mas
   não tem agenda agora continua nos registros históricos; só não ocupa a
   lista de escolha. Sem descoberta carregada, não filtra nada. */
function consultaProfessionalName(item) {
  if (!item) return '';
  return String(typeof item === 'string' ? item : item.name || '').trim();
}
/* Nome normalizado → nome como aparece na agenda. A mesma pessoa pode ter
   registros antigos em caixa alta; o mapa evita duas opções para ela e mantém
   o rótulo bonito da agenda. */
function consultaActiveProfessionalMap() {
  const listas = [];
  if (typeof sissActiveProfessionals === 'function') listas.push(sissActiveProfessionals());
  if (!listas.some(lista => Array.isArray(lista) && lista.length) && typeof agendaRealProfessionals === 'function') {
    listas.push(agendaRealProfessionals());
  }
  const ativos = new Map();
  listas.forEach(lista => {
    (Array.isArray(lista) ? lista : []).forEach(item => {
      const nome = consultaProfessionalName(item);
      const chave = normalize(nome);
      if (chave && !ativos.has(chave)) ativos.set(chave, nome);
    });
  });
  return ativos;
}
function consultaActiveProfessionalSet() {
  return new Set(consultaActiveProfessionalMap().keys());
}

function consultaInScope(entries, options = {}) {
  consultaEnsureState();
  const cfg = state.consultas;
  const meses = cfg.months.length ? new Set(cfg.months) : null;
  const profs = cfg.profs.length ? new Set(cfg.profs.map(nome => normalize(nome))) : null;
  /* Janela monitorada: o histórico mais antigo que o número de meses
     configurado não entra na lista. Antes esse limite era fixo. */
  const inicio = typeof consultasWindowStart === 'function'
    ? consultasWindowStart(typeof TODAY !== 'undefined' ? TODAY : undefined)
    : '';
  return entries.filter(entry => {
    if (inicio && entry.date < inicio) return false;
    if (meses && !meses.has(entry.monthKey)) return false;
    if (cfg.specialty && entry.specialty !== cfg.specialty) return false;
    if (profs && !profs.has(normalize(entry.professional))) return false;
    if (!options.ignoreType && cfg.type !== 'todos' && entry.type !== cfg.type) return false;
    return true;
  });
}

function consultaIdentity(entry) {
  if (entry.cadastro) return `n:${onlyDigits(entry.cadastro)}`;
  if (entry.cpf) return `c:${onlyDigits(entry.cpf)}`;
  if (entry.cns) return `s:${onlyDigits(entry.cns)}`;
  return `u:${normalize(entry.patient)}`;
}

function consultaBuildPeople(entries) {
  consultaEnsureState();
  const junto = state.consultas.viewMode !== 'separado';
  const groups = new Map();
  entries.forEach(entry => {
    const identity = consultaIdentity(entry);
    const key = junto ? identity : `${entry.professional}|${identity}`;
    if (!groups.has(key)) {
      groups.set(key, {
        key: identity,
        patient: entry.patient,
        patientId: entry.patientId,
        cadastro: entry.cadastro,
        cpf: entry.cpf,
        cns: entry.cns,
        phone: entry.phone,
        address: entry.address,
        professionals: [],
        events: []
      });
    }
    const person = groups.get(key);
    if (entry.professional && !person.professionals.some(item => item.name === entry.professional)) {
      person.professionals.push({ name: entry.professional, specialty: entry.specialty });
    }
    person.events.push(entry);
    if (!person.cadastro && entry.cadastro) person.cadastro = entry.cadastro;
    if (!person.phone && entry.phone) person.phone = entry.phone;
  });
  const people = [...groups.values()].map(person => ({
    ...person,
    events: person.events.slice().sort((a, b) => String(a.date + a.start).localeCompare(String(b.date + b.start)))
  }));
  const contains = state.consultas.contains;
  const last = state.consultas.last;
  return people.filter(person => {
    if (contains !== 'TODAS' && !person.events.some(event => event.status === contains)) return false;
    if (last !== 'TODAS' && person.events[person.events.length - 1].status !== last) return false;
    return true;
  });
}

function consultaLastDate(person) {
  const last = person.events[person.events.length - 1];
  return last ? `${last.date} ${last.start || ''}`.trim() : '';
}

function consultaSortPeople(people, order) {
  const comparators = {
    alpha: (a, b) => a.patient.localeCompare(b.patient, 'pt-BR'),
    recent: (a, b) => consultaLastDate(b).localeCompare(consultaLastDate(a)) || a.patient.localeCompare(b.patient, 'pt-BR'),
    old: (a, b) => consultaLastDate(a).localeCompare(consultaLastDate(b)) || a.patient.localeCompare(b.patient, 'pt-BR'),
    frequent: (a, b) => (b.events.length - a.events.length) || consultaLastDate(b).localeCompare(consultaLastDate(a)),
    infrequent: (a, b) => (a.events.length - b.events.length) || consultaLastDate(b).localeCompare(consultaLastDate(a))
  };
  return people.slice().sort(comparators[order] || comparators.alpha);
}

function consultaFilterByQuery(people, query) {
  const term = normalize(query);
  if (!term) return people;
  const digits = onlyDigits(query);
  const match = person => {
    const haystack = normalize([
      person.patient, person.cadastro, person.cpf, person.cns, person.phone,
      person.professionals.map(item => item.name).join(' ')
    ].join(' '));
    if (haystack.includes(term)) return true;
    if (digits.length >= 4) {
      return [person.cadastro, person.cpf, person.cns, person.phone].some(value => onlyDigits(value).includes(digits));
    }
    return false;
  };
  const exact = people.filter(match);
  /* Segunda passada tolerante a erro de digitação — só quando a busca é por
     letras e a primeira tentativa trouxe pouca gente, para não misturar. */
  if (exact.length >= 6 || digits.length || term.length < 4 || typeof fuzzyNameMatch !== 'function') return exact;
  return people.filter(person => match(person) || fuzzyNameMatch(person.patient, query));
}

function consultaCountUnfinished(entries) {
  const groups = new Map();
  entries.forEach(entry => {
    const key = consultaIdentity(entry);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  });
  let total = 0;
  groups.forEach(events => {
    const ordered = events.slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const last = ordered[ordered.length - 1];
    const hadAdmit = ordered.some(event => event.status === 'ADMITIDO');
    if (hadAdmit && last && (last.status === 'CANCELADO' || last.status === 'FALTOU')) total += 1;
  });
  return total;
}

function consultaCountByStatus(entries) {
  const counts = {};
  CONSULTA_STATUS_ORDER.forEach(status => { counts[status] = 0; });
  entries.forEach(entry => { counts[entry.status] = (counts[entry.status] || 0) + 1; });
  return counts;
}

function consultaStatusTone(status) {
  if (status === 'ADMITIDO') return 'green';
  if (status === 'FALTOU') return 'clay';
  if (status === 'CANCELADO' || status === 'RESERVA CANCELADA' || status === 'NÃO REALIZADO') return 'red';
  if (status === 'TRANSFERIDO') return 'purple';
  if (status === 'AGENDADO' || status === 'RESERVADO' || status === 'AGENDA RESERVA') return 'blue';
  return 'gray';
}

/* ---------------- telas ---------------- */

function consultaMonthChips(entries) {
  consultaEnsureState();
  const months = consultaMonthKeys(entries);
  const cfg = state.consultas;
  const todosAtivo = cfg.months.length === 0;
  const chips = [`<button class="consulta-chip ${todosAtivo ? 'is-active' : ''}" data-action="consulta-month-all" type="button" aria-pressed="${todosAtivo}">Todos os meses</button>`];
  months.forEach(monthKey => {
    const ativo = cfg.months.includes(monthKey);
    const total = entries.filter(entry => entry.monthKey === monthKey).length;
    chips.push(`<button class="consulta-chip ${ativo ? 'is-active' : ''}" data-action="consulta-month" data-month="${esc(monthKey)}" type="button" aria-pressed="${ativo}">${esc(monthLabel(monthKey + '-01'))}<span class="consulta-chip-count">${total.toLocaleString('pt-BR')}</span></button>`);
  });
  return chips.join('');
}

function consultaProfChips(entries) {
  consultaEnsureState();
  const cfg = state.consultas;
  const base = cfg.specialty ? entries.filter(entry => entry.specialty === cfg.specialty) : entries;
  const ativos = consultaActiveProfessionalMap();
  /* Uma opção por pessoa: a caixa alta de registros antigos não cria um
     segundo chip com o mesmo nome. */
  const vistos = new Map();
  consultaProfessionalNames(base).forEach(nome => {
    const chave = normalize(nome);
    if (ativos.size && !ativos.has(chave)) return;
    if (!vistos.has(chave)) vistos.set(chave, ativos.get(chave) || nome);
  });
  const names = [...vistos.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  /* Um profissional escolhido que não é desta especialidade (ou que não tem
     agenda próxima de hoje) some do filtro junto com a especialidade — senão
     a lista ficaria vazia sem explicação. */
  const canonico = new Map(names.map(nome => [normalize(nome), nome]));
  cfg.profs = [...new Set(cfg.profs.map(nome => canonico.get(normalize(nome))).filter(Boolean))];
  const todosAtivo = cfg.profs.length === 0;
  const chips = [`<button class="consulta-chip ${todosAtivo ? 'is-active' : ''}" data-action="consulta-prof-all" type="button" aria-pressed="${todosAtivo}">Todos os profissionais</button>`];
  names.forEach(name => {
    const ativo = cfg.profs.includes(name);
    chips.push(`<button class="consulta-chip ${ativo ? 'is-active' : ''}" data-action="consulta-prof" data-prof="${esc(name)}" type="button" aria-pressed="${ativo}" title="${esc(name)}">${esc(name)}</button>`);
  });
  return chips.join('');
}

/* Linha curta que fica visível mesmo com o painel de filtros recolhido:
   diz o recorte atual sem precisar abrir tudo. */
function consultaFiltersSummary(entries) {
  consultaEnsureState();
  const cfg = state.consultas;
  const partes = [];
  partes.push(cfg.months.length ? `${cfg.months.length} ${cfg.months.length === 1 ? 'mês' : 'meses'}` : 'todos os meses');
  if (cfg.specialty) partes.push(cfg.specialty.toLowerCase());
  partes.push(cfg.profs.length ? `${cfg.profs.length} ${cfg.profs.length === 1 ? 'profissional' : 'profissionais'}` : 'todos os profissionais');
  if (cfg.contains !== 'TODAS') partes.push(`contém ${cfg.contains.toLowerCase()}`);
  if (cfg.last !== 'TODAS') partes.push(`última ${cfg.last.toLowerCase()}`);
  if (cfg.type !== 'todos') partes.push(consultaTypeLabel(cfg.type).toLowerCase());
  return partes.join(' • ');
}

function consultaSpecialties(entries) {
  const ativos = consultaActiveProfessionalSet();
  const nomes = ativos.size
    ? entries.filter(entry => ativos.has(normalize(entry.professional)))
    : entries;
  return [...new Set(nomes.map(entry => String(entry.specialty || '').trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

function consultaStatusFilterOptions(entries) {
  const present = new Set(entries.map(entry => entry.status).filter(status => status && status !== 'AGENDADO'));
  present.add('AGENDADO');
  const ordered = CONSULTA_STATUS_ORDER.filter(status => present.has(status));
  return `<option value="TODAS">Todas as situações</option>${ordered.map(status => `<option value="${esc(status)}">${esc(status)}</option>`).join('')}`;
}

function consultaSummaryHtml(scope) {
  const pessoas = new Set(scope.map(consultaIdentity)).size;
  const realizadas = scope.filter(entry => entry.status === 'ADMITIDO').length;
  const faltas = scope.filter(entry => entry.status === 'FALTOU').length;
  const canceladas = scope.filter(entry => entry.status === 'CANCELADO' || entry.status === 'RESERVA CANCELADA' || entry.status === 'TRANSFERIDO').length;
  const espontaneas = scope.filter(entry => entry.type === 'espontanea').length;
  return `<div class="summary-tile"><strong>${scope.length.toLocaleString('pt-BR')}</strong><span>consultas no recorte</span></div>
    <div class="summary-tile green"><strong>${pessoas.toLocaleString('pt-BR')}</strong><span>pessoas</span></div>
    <div class="summary-tile blue"><strong>${realizadas.toLocaleString('pt-BR')}</strong><span>admitidas / realizadas</span></div>
    <div class="summary-tile amber"><strong>${(faltas + canceladas).toLocaleString('pt-BR')}</strong><span>faltas e cancelamentos</span></div>
    <div class="summary-tile purple"><strong>${espontaneas.toLocaleString('pt-BR')}</strong><span>demanda espontânea</span></div>`;
}

function consultaEventPill(event) {
  const tipo = event.type === 'espontanea' ? `<span class="consulta-type-tag">espontânea</span>` : '';
  const totalProc = (event.procedures || []).length;
  const proc = totalProc
    ? `<span class="consulta-proc" title="${esc((event.procedures || []).join(' • '))}">${totalProc} ${totalProc === 1 ? 'procedimento' : 'procedimentos'}</span>`
    : '';
  /* Ficha de atendimento (AT0008): idade, sexo, diagnóstico (CID-10, CIAP2,
     CIPESC ou NANDA) e a descrição do atendimento vêm junto com a consulta. */
  const ficha = [];
  if (/^\d{1,3}$/.test(event.idade || '') && Number(event.idade) <= 130) ficha.push(`${esc(event.idade)} anos`);
  if (event.sexo) ficha.push(esc(event.sexo === 'M' ? 'masculino' : event.sexo === 'F' ? 'feminino' : event.sexo));
  if (typeof sissDiagCodigosRegistro === 'function') {
    sissDiagCodigosRegistro(event).forEach(item => {
      const rotulo = typeof sissDiagTabelaLabel === 'function' ? sissDiagTabelaLabel(item.tabela) : 'CID';
      ficha.push(`${esc(rotulo)} ${esc(item.codigo)}`);
    });
  } else if (/^[A-Z][0-9]{2,3}/i.test(event.cid || '')) {
    ficha.push(`CID ${esc(event.cid)}`);
  }
  const descricao = event.descricao
    ? `<span class="consulta-proc" title="Descrição do atendimento">${esc(event.descricao)}</span>`
    : '';
  const servico = (event.servicos && event.servicos.length)
    ? `<span class="consulta-proc" title="Serviços desta consulta">${esc(event.servicos.join(' • '))}</span>`
    : '';
  const detalhe = ficha.length
    ? `<span class="consulta-proc" title="Dados da ficha de atendimento">${ficha.join(' · ')}</span>`
    : '';
  const foco = state.consultas && state.consultas.focusProf
    && normalize(event.professional) === normalize(state.consultas.focusProf);
  const profissional = event.professional
    ? `<span class="consulta-event-prof" title="Profissional desta consulta">${esc(event.professional)}${event.specialty ? ` · ${esc(event.specialty)}` : ''}</span>`
    : `<span class="consulta-event-prof muted" title="O relatório do SISS não trouxe o profissional">profissional não informado</span>`;
  return `<span class="consulta-event${foco ? ' is-focus-prof' : ''}"><span class="consulta-event-date">${esc(fmtDateShort(event.date))}${event.start ? ` ${esc(fmtTime(event.start))}` : ''}</span><span class="consulta-status tone-${consultaStatusTone(event.status)}">${esc(event.status)}</span>${profissional}${tipo}${servico}${descricao}${detalhe}${proc}</span>`;
}

function consultaListHtml() {
  consultaEnsureState();
  const cfg = state.consultas;
  const all = consultaEntries();
  const scope = consultaInScope(all);
  const people = consultaFilterByQuery(consultaSortPeople(consultaBuildPeople(scope), cfg.order), cfg.query);
  const limit = Math.max(50, Number(cfg.limit) || 200);
  const shown = people.slice(0, limit);
  const joinProfs = cfg.viewMode !== 'separado';
  const filtros = [];
  if (cfg.contains !== 'TODAS') filtros.push(`contendo ${cfg.contains}`);
  if (cfg.last !== 'TODAS') filtros.push(`última situação ${cfg.last}`);
  if (cfg.type !== 'todos') filtros.push(consultaTypeLabel(cfg.type).toLowerCase());
  const resumo = `${people.length.toLocaleString('pt-BR')} ${people.length === 1 ? 'pessoa encontrada' : 'pessoas encontradas'} em ${cfg.months.length ? `${cfg.months.length} ${cfg.months.length === 1 ? 'mês' : 'meses'}` : 'todos os meses'} (${cfg.profs.length ? `${cfg.profs.length} ${cfg.profs.length === 1 ? 'profissional' : 'profissionais'}` : 'todos os profissionais'})${filtros.length ? `, ${filtros.join(' e ')}` : ', todas as situações'}, em ${CONSULTA_ORDER_LABELS[cfg.order] || CONSULTA_ORDER_LABELS.alpha}${joinProfs ? ', uma linha por pessoa' : ', uma linha por pessoa e profissional'}.`;

  if (!people.length) {
    return `<div class="consultas-head"><div><h2>Lista de acompanhamento</h2><p>${esc(resumo)}</p></div></div>
      <div class="registry-empty-state">
        ${icon('search')}
        <strong>Nenhuma pessoa encontrada com estes filtros</strong>
        <span>Selecione outros meses, outro profissional ou uma situação diferente. Consultas de demanda espontânea só aparecem quando o SISS as registra no relatório.</span>
      </div>`;
  }

  const rows = shown.map(person => {
    const phones = onlyDigits(person.phone);
    const phone = phones.length >= 8
      ? `<button class="consulta-phone" type="button" data-action="whatsapp-direct" data-phone="${esc(person.phone)}" title="Abrir o WhatsApp">${esc(person.phone)}</button>`
      : '<span class="muted small">Não identificado</span>';
    const cadastro = person.cadastro
      ? `<button class="consulta-cadastro" type="button" data-action="consulta-copy-cadastro" data-cadastro="${esc(person.cadastro)}" title="Copiar o número de cadastro">${esc(person.cadastro)}</button>`
      : '<span class="muted small">Não informado</span>';
    const profCell = person.professionals.length
      ? person.professionals.map(item => `<span class="consulta-prof-name">${esc(item.name)}</span>${item.specialty ? `<span class="consulta-prof-detail">${esc(item.specialty)}</span>` : ''}`).join('')
      : '<span class="muted small">Não identificado</span>';
    const noteKey = person.key;
    const lastCell = cfg.notesMode
      ? `${person.professionals.length ? `<div class="consulta-note-profs">${profCell}</div>` : ''}<textarea class="input consulta-note" rows="2" data-consulta-note="${esc(noteKey)}" placeholder="Escrever decisão…">${esc(state.consultasNotes[noteKey] || '')}</textarea>`
      : `<div class="consulta-events">${person.events.map(consultaEventPill).join('')}</div>`;
    const endereco = person.address ? `<span class="consulta-person-detail">${esc(person.address)}</span>` : '';
    const nome = person.patientId
      ? `<button class="consulta-person-name is-link" type="button" data-patient="${esc(person.patientId)}" title="Abrir o cadastro de ${esc(person.patient)}">${esc(person.patient)}</button>`
      : `<span class="consulta-person-name">${esc(person.patient)}</span>`;
    return `<tr data-consulta-key="${esc(noteKey)}">
      <td>${nome}${endereco}<span class="consulta-person-detail">CPF: ${esc(person.cpf || 'não identificado')}</span></td>
      <td class="consulta-cell-id">${cadastro}</td>
      <td>${phone}</td>
      <td>${lastCell}</td>
    </tr>`;
  }).join('');

  return `<div class="consultas-head"><div><h2>Lista de acompanhamento</h2><p>${esc(resumo)}</p></div>
      ${people.length > shown.length ? `<button class="btn btn-secondary btn-sm" data-action="consulta-more" type="button">${icon('plus')}Mostrar mais ${Math.min(200, people.length - shown.length)}</button>` : ''}
    </div>
    <div class="table-wrap consulta-table-wrap">
      <table class="table consulta-table">
        <thead><tr><th>Usuário da Saúde</th><th>Cadastro</th><th>Telefone</th><th>${cfg.notesMode ? 'Decisão' : 'Data e situação'}</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    ${people.length > shown.length ? `<p class="tiny muted" style="margin:.5rem 0 0">Mostrando ${shown.length.toLocaleString('pt-BR')} de ${people.length.toLocaleString('pt-BR')} pessoas. A cópia e a impressão incluem todas.</p>` : ''}`;
}

function consultaReportTable(rowLabel, rows, statuses, extraLabel, hideYear, percent) {
  const cell = (counts, status) => {
    const value = counts[status] || 0;
    if (!value) return '';
    if (percent && (status === 'CANCELADO' || status === 'FALTOU')) {
      const denominator = (counts.ADMITIDO || 0) + (counts.CANCELADO || 0) + (counts.FALTOU || 0);
      return denominator ? `${value} <span class="tiny muted">${Math.round((value * 100) / denominator)}%</span>` : String(value);
    }
    return String(value);
  };
  const totals = consultaCountByStatus(rows.flatMap(row => row.entries));
  const body = rows.map(row => {
    const counts = consultaCountByStatus(row.entries);
    let label;
    if (row.key) {
      label = `${esc(hideYear ? String(row.label).replace(/\s+de\s+\d{4}$/, '') : row.label)}${row.sub ? `<span class="consulta-prof-detail">${esc(row.sub)}</span>` : ''}`;
    } else if (rowLabel === 'Profissional') {
      const focado = normalize(row.label) === normalize(state.consultas.focusProf || '');
      label = `<button class="consulta-prof-focus ${focado ? 'is-focus' : ''}" type="button" data-action="consulta-focus-prof" data-prof="${esc(row.label)}" title="Destacar na lista os dias e horários deste profissional">${esc(row.label)}</button>${row.sub ? `<span class="consulta-prof-detail">${esc(row.sub)}</span>` : ''}`;
    } else {
      label = `<span class="consulta-person-name">${esc(row.label)}</span>${row.sub ? `<span class="consulta-prof-detail">${esc(row.sub)}</span>` : ''}`;
    }
    return `<tr><td>${label}</td>${statuses.map(status => `<td class="consulta-cell-id">${cell(counts, status)}</td>`).join('')}<td class="consulta-cell-id consulta-extra-cell">${extraLabel ? (row.extra || '') : ''}</td><td class="consulta-cell-id"><strong>${row.entries.length}</strong></td></tr>`;
  }).join('');
  const extraTotal = extraLabel ? `<td class="consulta-cell-id consulta-extra-cell">${rows.reduce((sum, row) => sum + (row.extra || 0), 0) || ''}</td>` : '<td class="consulta-cell-id consulta-extra-cell"></td>';
  const totalRow = `<tr class="report-total"><td>Total</td>${statuses.map(status => `<td class="consulta-cell-id">${cell(totals, status)}</td>`).join('')}${extraTotal}<td class="consulta-cell-id">${rows.reduce((sum, row) => sum + row.entries.length, 0)}</td></tr>`;
  const headExtra = `<th class="consulta-extra-cell">${extraLabel ? esc(extraLabel) : ''}</th>`;
  const head = `<tr><th>${esc(rowLabel)}</th>${statuses.map(status => `<th>${esc(status)}${percent && (status === 'CANCELADO' || status === 'FALTOU') ? ' (%)' : ''}</th>`).join('')}${headExtra}<th>Total</th></tr>`;
  return `<div class="table-wrap"><table class="table consulta-report-table"><thead>${head}</thead><tbody>${body}${totalRow}</tbody></table></div>`;
}

function consultaReportData() {
  consultaEnsureState();
  const cfg = state.consultas;
  const todas = consultaEntries();
  const escopo = consultaInScope(todas);
  /* O quadro usa o mesmo universo do filtro "Profissionais a mostrar": só
     entram os profissionais que estão naquela lista (cadastro/agenda). A
     fila de espera do município e setores como "Alto Custo" ficam de fora,
     assim como nomes de paciente que apareciam no lugar do profissional. */
  const permitidos = typeof consultaActiveProfessionalMap === 'function' ? consultaActiveProfessionalMap() : new Map();
  const entries = permitidos.size
    ? escopo.filter(entry => permitidos.has(normalize(entry.professional)))
    : escopo;
  const byProfMap = new Map();
  entries.forEach(entry => {
    const key = entry.professional || '';
    if (!byProfMap.has(key)) byProfMap.set(key, { label: key || 'Não identificado', sub: entry.specialty || '', entries: [] });
    const row = byProfMap.get(key);
    if (!row.sub && entry.specialty) row.sub = entry.specialty;
    row.entries.push(entry);
  });
  const byProf = [...byProfMap.values()].sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
  const byMonthMap = new Map();
  entries.forEach(entry => {
    if (!byMonthMap.has(entry.monthKey)) byMonthMap.set(entry.monthKey, { key: entry.monthKey, label: monthLabel(entry.monthKey + '-01'), sub: '', entries: [] });
    byMonthMap.get(entry.monthKey).entries.push(entry);
  });
  const byMonth = [...byMonthMap.values()].sort((a, b) => String(a.key).localeCompare(String(b.key)));
  const grand = consultaCountByStatus(entries);
  const statuses = CONSULTA_STATUS_ORDER.filter(status => (grand[status] || 0) > 0);
  byProf.forEach(row => { row.extra = consultaCountUnfinished(row.entries); });
  const years = new Set(byMonth.map(row => String(row.key).slice(0, 4)));
  return { entries, byProf, byMonth, statuses, hideYear: years.size === 1 };
}

function consultaReportsHtml() {
  consultaEnsureState();
  const cfg = state.consultas;
  const data = consultaReportData();
  const escopo = data.entries.length
    ? `${data.entries.length.toLocaleString('pt-BR')} ${data.entries.length === 1 ? 'consulta contada' : 'consultas contadas'} em ${cfg.months.length ? `${cfg.months.length} ${cfg.months.length === 1 ? 'mês' : 'meses'}` : 'todos os meses'} e ${cfg.profs.length ? `${cfg.profs.length} ${cfg.profs.length === 1 ? 'profissional' : 'profissionais'}` : 'todos os profissionais'}.`
    : 'Sem consultas no recorte atual.';
  return `<div class="consultas-head"><div><h2>Relatórios do mesmo recorte</h2><p>${esc(escopo)} Os quadros ignoram os filtros de situação da lista e mostram todas as situações do período.</p></div>
    <div class="row" style="gap:.4rem">
      <button class="btn btn-ghost btn-sm" data-action="consultas-report-percent" type="button" aria-pressed="${cfg.reportPercent}">${icon('percent')}${cfg.reportPercent ? 'Ocultar percentuais' : 'Mostrar percentuais'}</button>
      <button class="btn btn-secondary btn-sm" data-action="consultas-copy-report" type="button">${icon('copy')}Copiar relatório</button>
      <button class="btn btn-secondary btn-sm" data-action="consultas-print" type="button">${icon('printer')}Imprimir</button>
    </div>
  </div>
  ${data.entries.length ? `
    <div class="consultas-report-block"><h3>Por profissional × situação</h3>${consultaReportTable('Profissional', data.byProf, data.statuses, 'NÃO FINALIZADO', data.hideYear, cfg.reportPercent)}</div>
    <div class="consultas-report-block"><h3>Por mês × situação</h3>${consultaReportTable('Mês', data.byMonth, data.statuses, '', data.hideYear, cfg.reportPercent)}</div>`
    : `<div class="registry-empty-state">${icon('chart')}<strong>Sem dados para este recorte</strong><span>Escolha outros meses ou profissionais para gerar os quadros.</span></div>`}`;
}

function renderConsultas() {
  consultaEnsureState();
  const entries = consultaEntries();
  if (!entries.length) {
    return `<div class="page">
      ${pageHeader({
        eyebrow: 'Acompanhamento de consultas',
        title: 'Consultas',
        description: 'Consultas agendadas e demanda espontânea lidas do SissOnline, com meses, profissionais, situações e relatórios.'
      })}
      <div class="registry-empty-state is-base-empty" style="padding:2.5rem 1rem">
        ${icon('calendar')}
        <strong>Nenhuma consulta guardada neste computador</strong>
        <span>O Jaci busca a agenda do SISS no primeiro acesso do dia e mantém até dois anos. Se a unidade ainda não foi conectada, use Relatórios → SissOnline → buscar agenda.</span>
        <button class="btn btn-primary btn-sm" data-action="siss-import" type="button">${icon('refresh')}Buscar agenda no SissOnline</button>
      </div>
    </div>`;
  }
  const cfg = state.consultas;
  /* O padrão é o mês mais recente, não "Todos os meses": a equipe abre a tela
     já no recorte atual. Depois que a pessoa escolhe, a escolha é respeitada. */
  if (!cfg.monthsTouched) {
    const meses = [...new Set(entries.map(entry => entry.monthKey))].filter(Boolean).sort();
    /* O mês mais recente é o de hoje; se a agenda ainda não tiver o mês
       atual, vale o último mês que já começou. Mês futuro só quando não há
       nenhum mês passado na base. */
    const atual = TODAY.slice(0, 7);
    const passados = meses.filter(month => month <= atual);
    cfg.months = passados.length ? [passados[passados.length - 1]] : (meses.length ? [meses[meses.length - 1]] : []);
    cfg.monthsTouched = true;
  }
  /* Uma seleção antiga não pode esconder a agenda nova: meses ou
     profissionais que sumiram da base saem do filtro. */
  const mesesDisponiveis = new Set(entries.map(entry => entry.monthKey));
  const profsDisponiveis = new Set(entries.map(entry => normalize(entry.professional)).filter(Boolean));
  cfg.months = cfg.months.filter(month => mesesDisponiveis.has(month));
  cfg.profs = cfg.profs.filter(name => profsDisponiveis.has(normalize(name)));
  /* Situação escolhida que não existe mais no recorte volta para "todas". */
  const statusDisponiveis = new Set(entries.map(entry => entry.status));
  if (cfg.contains !== 'TODAS' && !statusDisponiveis.has(cfg.contains)) cfg.contains = 'TODAS';
  if (cfg.last !== 'TODAS' && !statusDisponiveis.has(cfg.last)) cfg.last = 'TODAS';
  const scope = consultaInScope(entries);
  return `<div class="page consultas-page">
    ${pageHeader({
      eyebrow: 'Acompanhamento de consultas',
      title: 'Consultas',
      description: 'Consultas agendadas e demanda espontânea no mesmo lugar: quem faltou, quem cancelou, quem voltou a agendar e quem precisa de busca ativa.',
      actions: `<button class="btn btn-ghost" data-action="consultas-buscar" type="button" ${state.consultasBusy ? 'disabled' : ''}>${icon('refresh')}Buscar atendimentos</button>
        <button class="btn btn-secondary" data-action="consultas-print" type="button">${icon('printer')}Imprimir</button>
        <button class="btn btn-primary" data-action="consultas-copy" type="button">${icon('copy')}Copiar lista</button>`
    })}
    <div class="import-progress" id="consultas-progress" hidden><span class="import-spinner"></span><span id="consultas-progress-text">Preparando.</span></div>
    <div class="report-summary" id="consultas-summary">${consultaSummaryHtml(scope)}</div>

    <section class="consultas-filters ${cfg.filtersOpen === false ? 'is-collapsed' : ''}" aria-label="Filtros do acompanhamento de consultas">
      <div class="consultas-filters-head">
        <span class="consultas-filter-label">${icon('filter')}Filtros</span>
        <span class="consultas-filters-summary">${esc(consultaFiltersSummary(entries))}</span>
        <span class="spacer"></span>
        <button class="btn btn-ghost btn-sm" data-action="consultas-filters-toggle" type="button" aria-expanded="${cfg.filtersOpen === false ? 'false' : 'true'}">${icon(cfg.filtersOpen === false ? 'chevron-down' : 'chevron-up')}${cfg.filtersOpen === false ? 'Mostrar filtros' : 'Recolher filtros'}</button>
      </div>
      <div class="consultas-filters-body">
      <div class="consultas-filter-block">
        <span class="consultas-filter-label">Meses a mostrar</span>
        <div class="consultas-chips">${consultaMonthChips(entries)}</div>
      </div>
      <div class="consultas-filter-block">
        <span class="consultas-filter-label">Especialidade</span>
        <select class="select consultas-specialty" data-consulta="specialty" aria-label="Filtrar profissionais por especialidade">
          <option value="">Todas as especialidades</option>
          ${consultaSpecialties(entries).map(name => `<option value="${esc(name)}" ${cfg.specialty === name ? 'selected' : ''}>${esc(name)}</option>`).join('')}
        </select>
      </div>
      <div class="consultas-filter-block">
        <span class="consultas-filter-label">Profissionais a mostrar</span>
        <div class="consultas-chips consultas-chips-scroll">${consultaProfChips(entries)}</div>
      </div>
      <div class="consultas-selects">
        <label class="field"><span>Visão da lista</span>
          <select class="select input-block" data-consulta="viewMode">
            <option value="junto" ${cfg.viewMode === 'junto' ? 'selected' : ''}>Uma linha por pessoa (todos os profissionais)</option>
            <option value="separado" ${cfg.viewMode === 'separado' ? 'selected' : ''}>Uma linha por pessoa e profissional</option>
          </select>
        </label>
        <label class="field"><span>Contém situação</span>
          <select class="select input-block" data-consulta="contains">${consultaStatusFilterOptions(entries).replace(`value="${esc(cfg.contains)}"`, `value="${esc(cfg.contains)}" selected`)}</select>
        </label>
        <label class="field"><span>Última situação</span>
          <select class="select input-block" data-consulta="last">${consultaStatusFilterOptions(entries).replace(`value="${esc(cfg.last)}"`, `value="${esc(cfg.last)}" selected`)}</select>
        </label>
        <label class="field"><span>Tipo de atendimento</span>
          <select class="select input-block" data-consulta="type">
            <option value="todos" ${cfg.type === 'todos' ? 'selected' : ''}>Consultas agendadas e demanda espontânea</option>
            <option value="agendada" ${cfg.type === 'agendada' ? 'selected' : ''}>Somente consultas agendadas</option>
            <option value="espontanea" ${cfg.type === 'espontanea' ? 'selected' : ''}>Somente demanda espontânea</option>
          </select>
        </label>
        <label class="field"><span>Ordem</span>
          <select class="select input-block" data-consulta="order">
            <option value="alpha" ${cfg.order === 'alpha' ? 'selected' : ''}>Alfabética</option>
            <option value="recent" ${cfg.order === 'recent' ? 'selected' : ''}>Recentes primeiro</option>
            <option value="old" ${cfg.order === 'old' ? 'selected' : ''}>Antigos primeiro</option>
            <option value="frequent" ${cfg.order === 'frequent' ? 'selected' : ''}>Mais habituais primeiro</option>
            <option value="infrequent" ${cfg.order === 'infrequent' ? 'selected' : ''}>Menos habituais primeiro</option>
          </select>
        </label>
      </div>
      <div class="consultas-toolbar">
        <label class="consultas-search">
          ${icon('search')}
          <input class="input" type="search" data-consulta-search value="${esc(cfg.query)}" placeholder="Buscar por nome, cadastro, CPF, CNS ou telefone" aria-label="Buscar pessoa na lista">
        </label>
        <button class="btn btn-secondary btn-sm ${cfg.notesMode ? 'is-active' : ''}" data-action="consultas-notes" type="button" aria-pressed="${cfg.notesMode}">${icon('edit')}${cfg.notesMode ? 'Sair do modo anotações' : 'Modo anotações'}</button>
        <button class="btn btn-ghost btn-sm" data-action="consultas-reset" type="button">${icon('refresh')}Limpar filtros</button>
      </div>
      </div>
    </section>

    <section class="consultas-list" id="consultas-list">${consultaListHtml()}</section>
    <section class="consultas-reports" id="consultas-reports">${consultaReportsHtml()}</section>
  </div>`;
}

function consultaRefresh() {
  const list = document.getElementById('consultas-list');
  if (list) list.innerHTML = consultaListHtml();
  const reports = document.getElementById('consultas-reports');
  if (reports) reports.innerHTML = consultaReportsHtml();
  const summary = document.getElementById('consultas-summary');
  if (summary) summary.innerHTML = consultaSummaryHtml(consultaInScope(consultaEntries()));
}

/* ---------------- ações ---------------- */

function consultaToggleMonth(month) {
  consultaEnsureState();
  const cfg = state.consultas;
  cfg.monthsTouched = true;
  cfg.months = cfg.months.includes(month) ? cfg.months.filter(item => item !== month) : cfg.months.concat(month);
  cfg.limit = 200;
  savePrefs();
  render(true);
}

function consultaToggleProf(name) {
  consultaEnsureState();
  const cfg = state.consultas;
  cfg.profs = cfg.profs.includes(name) ? cfg.profs.filter(item => item !== name) : cfg.profs.concat(name);
  cfg.limit = 200;
  savePrefs();
  render(true);
}

function consultaCopyCadastro(cadastro) {
  copyText(onlyDigits(cadastro));
  toast(`Cadastro ${cadastro} copiado.`);
}

function consultaClipboardText() {
  consultaEnsureState();
  const cfg = state.consultas;
  const scope = consultaInScope(consultaEntries());
  const people = consultaFilterByQuery(consultaSortPeople(consultaBuildPeople(scope), cfg.order), cfg.query);
  const lines = ['Pessoa\tCadastro\tCPF\tTelefone\tProfissionais\tConsultas\tDecisão'];
  people.forEach(person => {
    const events = person.events.map(event => `${fmtDateShort(event.date)} ${fmtTime(event.start)} ${event.status}${event.type === 'espontanea' ? ' (espontânea)' : ''}`.trim()).join(' | ');
    const note = String(state.consultasNotes[person.key] || '').replace(/[\t\n]+/g, ' ');
    lines.push([
      person.patient, person.cadastro, person.cpf, person.phone,
      person.professionals.map(item => item.name).join(' | '), events, note
    ].map(value => String(value || '').replace(/[\t\n]+/g, ' ')).join('\t'));
  });
  return lines.join('\n');
}

function consultaCopyList() {
  const text = consultaClipboardText();
  if (!text) { toast('Não há pessoas na lista para copiar.', 'error'); return; }
  copyText(text).then(() => toast('Lista copiada. Pode colar em uma planilha ou mensagem.'));
}

function consultaReportText() {
  const data = consultaReportData();
  const escopo = state.consultas;
  const statuses = data.statuses;
  const table = (title, rowLabel, rows, extraLabel) => {
    const header = [rowLabel, ...statuses];
    if (extraLabel) header.push(extraLabel);
    header.push('Total');
    const lines = [[title], header];
    rows.forEach(row => {
      const counts = consultaCountByStatus(row.entries);
      const line = [row.sub ? `${row.label} (${row.sub})` : row.label, ...statuses.map(status => counts[status] || 0)];
      if (extraLabel) line.push(row.extra || 0);
      line.push(row.entries.length);
      lines.push(line);
    });
    const totals = consultaCountByStatus(rows.flatMap(row => row.entries));
    const totalLine = ['Total', ...statuses.map(status => totals[status] || 0)];
    if (extraLabel) totalLine.push(rows.reduce((sum, row) => sum + (row.extra || 0), 0));
    totalLine.push(rows.reduce((sum, row) => sum + row.entries.length, 0));
    lines.push(totalLine);
    return lines.map(line => line.map(value => String(value).replace(/[\t\n]/g, ' ')).join('\t')).join('\n');
  };
  return `${escopo.months.length ? escopo.months.length + ' meses' : 'todos os meses'} • ${data.entries.length} consultas\n\n${table('Por profissional × situação', 'Profissional', data.byProf, 'NÃO FINALIZADO')}\n\n${table('Por mês × situação', 'Mês', data.byMonth, '')}`;
}

function consultaCopyReport() {
  copyText(consultaReportText()).then(() => toast('Relatório copiado em formato de tabela.'));
}

function consultaPrintHtml() {
  consultaEnsureState();
  const cfg = state.consultas;
  const scope = consultaInScope(consultaEntries());
  const people = consultaFilterByQuery(consultaSortPeople(consultaBuildPeople(scope), cfg.order), cfg.query);
  const data = consultaReportData();
  const rows = people.map(person => {
    const events = person.events.map(event => `${fmtDateShort(event.date)} ${fmtTime(event.start)} ${event.status}${event.type === 'espontanea' ? ' (espontânea)' : ''}`.trim()).join('<br>');
    const note = String(state.consultasNotes[person.key] || '').trim();
    const profs = person.professionals.map(item => item.name).join(' • ');
    const lastCell = cfg.notesMode
      ? `${profs ? `<span class="small">${esc(profs)}</span><br>` : ''}${note ? esc(note) : ''}`
      : events;
    return `<tr><td><strong>${esc(person.patient)}</strong><br><span class="small">CPF: ${esc(person.cpf || 'não identificado')}</span></td>
      <td>${esc(person.cadastro || '—')}</td><td>${esc(person.phone || '—')}</td>
      <td>${lastCell}</td></tr>`;
  }).join('');
  const reportTable = (title, rowLabel, rowsData, extraLabel) => {
    const head = [rowLabel, ...data.statuses, ...(extraLabel ? [extraLabel] : []), 'Total'];
    const body = rowsData.map(row => {
      const counts = consultaCountByStatus(row.entries);
      return `<tr><td>${esc(row.label)}${row.sub ? `<br><span class="small">${esc(row.sub)}</span>` : ''}</td>${data.statuses.map(status => `<td>${counts[status] || ''}</td>`).join('')}${extraLabel ? `<td>${row.extra || ''}</td>` : ''}<td><strong>${row.entries.length}</strong></td></tr>`;
    }).join('');
    const totals = consultaCountByStatus(rowsData.flatMap(row => row.entries));
    return `<h3>${esc(title)}</h3><table><thead><tr>${head.map(value => `<th>${esc(value)}</th>`).join('')}</tr></thead><tbody>${body}
      <tr class="total"><td>Total</td>${data.statuses.map(status => `<td>${totals[status] || ''}</td>`).join('')}${extraLabel ? `<td>${rowsData.reduce((sum, row) => sum + (row.extra || 0), 0) || ''}</td>` : ''}<td><strong>${rowsData.reduce((sum, row) => sum + row.entries.length, 0)}</strong></td></tr></tbody></table>`;
  };
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Acompanhamento de consultas — Jaci</title>
    <style>
      body{font-family:"Segoe UI",Arial,sans-serif;color:#24322b;margin:26px;font-size:11px}
      h1{font-family:Georgia,serif;font-size:22px;margin:0 0 4px}
      h3{font-family:Georgia,serif;font-size:15px;margin:18px 0 6px}
      .muted,.small{color:#6b7a70}.small{font-size:9px}
      .head{border-bottom:2px solid #174a3a;padding-bottom:10px;margin-bottom:12px}
      table{width:100%;border-collapse:collapse;margin-top:6px}
      th{text-align:left;font-size:8px;text-transform:uppercase;letter-spacing:.05em;color:#6b7a70;border-bottom:1px solid #c9c4b7;padding:5px 6px}
      td{padding:5px 6px;border-bottom:1px solid #e2ded3;vertical-align:top}
      tr.total td{border-top:2px solid #174a3a;font-weight:600}
      @media print{@page{size:landscape;margin:12mm}}
    </style></head><body>
    <div class="head"><h1>Acompanhamento de consultas</h1><span class="muted">${esc(cfg.months.length ? `${cfg.months.length} meses selecionados` : 'todos os meses')} • ${people.length} pessoas • ${data.entries.length} consultas • ${esc(fmtDate(TODAY))}</span></div>
    <p>${esc(consultaListHtmlSummary())}</p>
    <table><thead><tr><th>Usuário da Saúde</th><th>Cadastro</th><th>Telefone</th><th>${cfg.notesMode ? 'Decisão' : 'Data e situação'}</th></tr></thead><tbody>${rows || '<tr><td colspan="4">Nenhuma pessoa no recorte.</td></tr>'}</tbody></table>
    ${reportTable('Por profissional × situação', 'Profissional', data.byProf, 'NÃO FINALIZADO')}
    ${reportTable('Por mês × situação', 'Mês', data.byMonth, '')}
    <p class="small" style="margin-top:16px">Gerado localmente pelo Jaci. Uso restrito à equipe de saúde.</p>
    </body></html>`;
}

function consultaListHtmlSummary() {
  consultaEnsureState();
  const cfg = state.consultas;
  const filtros = [];
  if (cfg.contains !== 'TODAS') filtros.push(`contendo ${cfg.contains}`);
  if (cfg.last !== 'TODAS') filtros.push(`última situação ${cfg.last}`);
  if (cfg.type !== 'todos') filtros.push(consultaTypeLabel(cfg.type).toLowerCase());
  return `${cfg.profs.length ? `${cfg.profs.length} profissionais selecionados` : 'todos os profissionais'}${filtros.length ? `, ${filtros.join(' e ')}` : ', todas as situações'}, em ${CONSULTA_ORDER_LABELS[cfg.order] || CONSULTA_ORDER_LABELS.alpha}.`;
}

function consultaPrint() {
  printHtmlDocument('Acompanhamento de consultas', consultaPrintHtml());
}

function consultaReset() {
  consultaEnsureState();
  state.consultas = {
    months: [], profs: [], viewMode: 'junto', contains: 'TODAS', last: 'TODAS',
    type: 'todos', order: 'recent', notesMode: false, query: '', reportPercent: false, limit: 200,
    specialty: '', focusProf: '', filtersOpen: true
  };
  savePrefs();
  render(true);
  toast('Filtros do acompanhamento limpos.');
}

/* Busca no SissOnline os relatórios de atendimento e de agendamento e junta
   ao que já existe neste computador. A página se redesenha no fim. */
async function consultaBuscarAtendimentos() {
  if (state.consultasBusy) return;
  if (typeof sissBaixarAtendimentos !== 'function') {
    toast('Esta versão não sabe ler os atendimentos do SissOnline.', 'error');
    return;
  }
  state.consultasBusy = true;
  const box = document.getElementById('consultas-progress');
  const label = document.getElementById('consultas-progress-text');
  if (box) box.hidden = false;
  let etapa = 'Entrando no SissOnline…';
  const inicio = Date.now();
  const aviso = mensagem => {
    etapa = mensagem;
    if (label) label.textContent = mensagem;
  };
  /* O SISS fica minutos montando os relatórios sem mandar nada: o contador
     mostra que a leitura continua viva, sem travar o resto do programa. */
  const relogio = setInterval(() => {
    if (!label) return;
    const segundos = Math.floor((Date.now() - inicio) / 1000);
    const tempo = segundos < 60 ? `${segundos}s` : `${Math.floor(segundos / 60)} min ${segundos % 60}s`;
    label.textContent = `${etapa} — ${tempo}`;
  }, 2000);
  /* Se a leitura falhar no meio, a cobertura guardada volta a ser a de antes:
     uma fatia que não veio não pode fingir que o período está completo. */
  const coberturaAnterior = state.settings ? {
    from: state.settings.sissAtendimentosFrom || '',
    to: state.settings.sissAtendimentosTo || ''
  } : null;
  let coberturaFinal = null;
  try {
    /* "Aplicar agora" busca só o pedaço novo da janela: se o usuário passou
       de 24 para 25 meses, não faz sentido reler os 24 meses que já estão
       guardados. Sem a janela anterior (instalação antiga), lê tudo. */
    const pendente = state.settings && state.settings['siss-window-pending'];
    const hoje = typeof TODAY !== 'undefined' ? TODAY : new Date().toISOString().slice(0, 10);
    const faixas = [];
    let janelaNova = null;
    if (pendente && pendente.previous && typeof addMonths === 'function' && typeof addDays === 'function') {
      const diasAntes = pendente.previousDays || {
        before: monthsToDays(Number(pendente.previous.before), -1),
        after: monthsToDays(Number(pendente.previous.after), 1)
      };
      const diasNovos = {
        before: typeof SISS_HISTORY_DAYS_BEFORE !== 'undefined'
          ? SISS_HISTORY_DAYS_BEFORE
          : monthsToDays(Number(pendente.before), -1),
        after: typeof SISS_HISTORY_DAYS_AFTER !== 'undefined'
          ? SISS_HISTORY_DAYS_AFTER
          : monthsToDays(Number(pendente.after), 1)
      };
      janelaNova = {
        from: addDays(hoje, -Number(diasNovos.before)),
        to: addDays(hoje, Number(diasNovos.after))
      };
      const antiga = {
        from: addDays(hoje, -Number(diasAntes.before)),
        to: addDays(hoje, Number(diasAntes.after))
      };
      if (janelaNova.from < antiga.from) faixas.push({ from: janelaNova.from, to: addDays(antiga.from, -1) });
      if (janelaNova.to > antiga.to) faixas.push({ from: addDays(antiga.to, 1), to: janelaNova.to });
      /* Guardar a cobertura é diferente de buscar: o que já estava salvo
         continua valendo mesmo se a janela nova for menor de um lado. */
      const guardada = {
        from: coberturaAnterior && coberturaAnterior.from ? coberturaAnterior.from : antiga.from,
        to: coberturaAnterior && coberturaAnterior.to ? coberturaAnterior.to : antiga.to
      };
      coberturaFinal = {
        from: janelaNova.from < guardada.from ? janelaNova.from : guardada.from,
        to: janelaNova.to > guardada.to ? janelaNova.to : guardada.to
      };
    }
    let resultado;
    if (faixas.length) {
      const acumulado = {
        novos: 0, total: 0, avisos: [], etapas: 0, etapasOk: 0,
        relatoriosLidos: 0, relatoriosFalhos: 0, duracaoMs: 0
      };
      for (const faixa of faixas) {
        const parte = await sissBaixarAtendimentos({ from: faixa.from, to: faixa.to, onStep: aviso });
        acumulado.novos += Number(parte.novos) || 0;
        acumulado.total = Number(parte.total) || acumulado.total;
        if (parte.avisos && parte.avisos.length) acumulado.avisos.push(...parte.avisos);
        acumulado.etapas += Number(parte.etapas) || 0;
        acumulado.etapasOk += Number(parte.etapasOk) || 0;
        acumulado.relatoriosLidos += Number(parte.relatoriosLidos) || 0;
        acumulado.relatoriosFalhos += Number(parte.relatoriosFalhos) || 0;
        acumulado.duracaoMs += Number(parte.duracaoMs) || 0;
      }
      resultado = acumulado;
      /* A leitura foi só do pedaço novo, mas a cobertura guardada é a união
         do que já existia com a janela nova. */
      if (state.settings && coberturaFinal) {
        state.settings.sissAtendimentosFrom = coberturaFinal.from;
        state.settings.sissAtendimentosTo = coberturaFinal.to;
        const stats = state.settings.sissDownloadStats;
        if (stats) {
          stats.from = coberturaFinal.from;
          stats.to = coberturaFinal.to;
          stats.etapas = acumulado.etapas;
          stats.etapasOk = acumulado.etapasOk;
          stats.relatoriosLidos = acumulado.relatoriosLidos;
          stats.relatoriosFalhos = acumulado.relatoriosFalhos;
          stats.ms = acumulado.duracaoMs;
          stats.at = new Date().toISOString();
        }
        if (typeof savePrefs === 'function') savePrefs();
      }
    } else {
      resultado = await sissBaixarAtendimentos({ onStep: aviso });
    }
    clearInterval(relogio);
    consultaEntriesCache.key = '';
    state.consultasBusy = false;
    /* A leitura concluída já cobre a janela nova: "Aplicar agora" pode
       voltar a ficar desativado até uma próxima ampliação. */
    if (state.settings && state.settings['siss-window-pending']) {
      state.settings['siss-window-pending'] = null;
      if (typeof savePrefs === 'function') savePrefs();
    }
    render(true);
    const partes = [];
    partes.push(resultado.novos
      ? `${resultado.novos.toLocaleString('pt-BR')} atendimentos lidos do SissOnline`
      : 'Nenhum atendimento novo no período');
    partes.push(`${resultado.total.toLocaleString('pt-BR')} guardados neste computador`);
    if (resultado.duracaoMs) {
      const segundos = Math.round(resultado.duracaoMs / 1000);
      const tempo = segundos < 60 ? `${segundos}s` : `${Math.floor(segundos / 60)} min ${segundos % 60}s`;
      partes.push(`leitura de ${tempo} em ${resultado.etapas || 1} etapa${(resultado.etapas || 1) === 1 ? '' : 's'}`);
    }
    if (resultado.relatoriosFalhos) partes.push(`${resultado.relatoriosFalhos} relatório${resultado.relatoriosFalhos === 1 ? '' : 's'} não vieram`);
    if (resultado.avisos && resultado.avisos.length) partes.push(resultado.avisos.join(' • '));
    toast(`${partes.join('. ')}.`);
  } catch (error) {
    clearInterval(relogio);
    state.consultasBusy = false;
    if (box) box.hidden = true;
    if (state.settings && coberturaAnterior) {
      state.settings.sissAtendimentosFrom = coberturaAnterior.from;
      state.settings.sissAtendimentosTo = coberturaAnterior.to;
      if (typeof savePrefs === 'function') savePrefs();
    }
    toast(String(error && error.message || error), 'error');
  }
}
