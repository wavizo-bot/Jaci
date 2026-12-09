'use strict';

/* ============================================================
   Descoberta de quem realmente tem agenda no SissOnline
   ============================================================
   Aprendido com o Acompanhamento de Consultas: o relatório
   "AGENDA - RELATÓRIO DE AGENDAMENTOS" do PEC lista todos os
   profissionais e todas as marcações do período. Uma linha com
   paciente identificado é agendamento; "NÃO REALIZADO" sem paciente
   é horário vago e não conta.

   Duas janelas, dois usos:
   - Agenda ativa: 30 dias antes + 30 dias depois de hoje. Quem tem
     pelo menos 1 agendamento aí está trabalhando na unidade (férias
     curtas não excluem). Quem nunca teve agenda, ou saiu há meses,
     fica de fora.
   - Histórico: 730 dias antes + 60 dias depois. Todos os que
     realizaram/agendaram alguma consulta no período, mesmo por um
     dia só, para ligar cada consulta ao cadastro do paciente.

   O resultado guardado contém apenas nomes de profissionais e
   contagens — nunca nome, CNS ou CPF de paciente.
   ============================================================ */

const SISS_DISCOVERY_KEY = 'jaci-siss-agenda-v1';
let SISS_ACTIVE_DAYS_BEFORE = 30;
let SISS_ACTIVE_DAYS_AFTER = 30;
let SISS_HISTORY_DAYS_BEFORE = 730;
let SISS_HISTORY_DAYS_AFTER = 60;

/* Recalcula as janelas a partir das regras editáveis em Configurações.
   Chamado ao carregar as preferências e sempre que a regra é salva. */
function sissApplyPeriodRules() {
  if (typeof sissHistoryDaysBefore === 'function') {
    SISS_HISTORY_DAYS_BEFORE = sissHistoryDaysBefore();
    SISS_HISTORY_DAYS_AFTER = sissHistoryDaysAfter();
  }
  if (typeof sissActiveDaysBefore === 'function') {
    SISS_ACTIVE_DAYS_BEFORE = sissActiveDaysBefore();
    SISS_ACTIVE_DAYS_AFTER = sissActiveDaysAfter();
  }
}

function sissDiscoveryParseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\r') { /* ignora */ }
    else if (ch === '\n') { row.push(field); field = ''; rows.push(row); row = []; }
    else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

function sissDiscoveryAddDays(iso, days) {
  const [y, m, d] = String(iso).split('-').map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + days);
  const pad = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const SISS_NAME_CONNECTORS = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
function sissTitleName(value) {
  return String(value || '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word, index) => (index > 0 && SISS_NAME_CONNECTORS.has(word)) ? word : word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

const SISS_SPECIALTY_MAP = [
  [/^ginecologia/i, 'Ginecologia e obstetrícia'],
  [/^odontologia/i, 'Odontologia'],
  [/^cirurgi[aã]o.?dentista/i, 'Odontologia'],
  [/^enfermeiro/i, 'Enfermeira da equipe'],
  [/^auxiliar de enfermagem/i, 'Auxiliar de enfermagem'],
  [/^m[eé]dico do (programa|psf)/i, 'Médico da família'],
  [/^m[eé]dico/i, 'Médico'],
  [/^psic[oó]logo/i, 'Psicologia'],
  [/^psiquiatria/i, 'Psiquiatria'],
  [/^pediatria/i, 'Pediatria'],
  [/^nutricionista/i, 'Nutrição'],
  [/^farmac[eê]utico/i, 'Farmácia']
];
function sissFriendlySpecialty(raw) {
  const value = String(raw || '').trim();
  const found = SISS_SPECIALTY_MAP.find(([re]) => re.test(value));
  return found ? found[1] : value;
}

function sissStripPrefix(value, prefix) {
  return String(value || '').replace(new RegExp('^' + prefix + '\\s*:?\\s*', 'i'), '').trim();
}

/* Lê o relatório em CSV do PEC (20 colunas) ou o texto colado do mesmo
   relatório, devolvendo uma linha por agendamento com paciente. */
function sissDiscoveryRows(text) {
  const raw = String(text || '');
  if (!raw.trim()) return { rows: [], error: 'Cole o relatório do SissOnline primeiro.' };
  const parsed = sissDiscoveryParseCSV(raw);
  const rows = [];
  let ignored = 0;
  for (const row of parsed) {
    if (row.length < 7) continue;
    const when = row[4] || '';
    if (!/^\d{2}-\d{2}-\d{4} \d{2}:\d{2}/.test(when)) continue;
    const status = (row[6] || '').trim();
    const patient = (row[12] || '').trim();
    /* Horário vago não é agendamento de ninguém. */
    if (!patient || /^N[ÃA]O REALIZADO$/i.test(status)) { ignored++; continue; }
    const [dmy] = when.split(' ');
    const [d, m, y] = dmy.split('-');
    const iso = `${y}-${m}-${d}`;
    const name = sissStripPrefix(row[3], 'PROFISSIONAL');
    if (!name) { ignored++; continue; }
    rows.push({
      name,
      specialty: sissFriendlySpecialty(sissStripPrefix(row[2], 'ESPECIALIDADE')),
      sissSpecialty: sissStripPrefix(row[2], 'ESPECIALIDADE'),
      status,
      date: iso
    });
  }
  if (!rows.length) {
    return { rows: [], ignored, error: 'Nenhum agendamento com paciente encontrado. Confira se o relatório veio completo e com "Profissional: TODOS".' };
  }
  return { rows, ignored, error: '' };
}

function sissDiscoveryGroup(rows, from, to) {
  const byName = new Map();
  let appointments = 0;
  for (const row of rows) {
    if (row.date < from || row.date > to) continue;
    const key = row.name.toLowerCase();
    if (!byName.has(key)) {
      byName.set(key, {
        name: sissTitleName(row.name),
        specialty: row.specialty,
        sissSpecialty: row.sissSpecialty,
        appointments: 0,
        from: row.date,
        to: row.date,
        statuses: {}
      });
    }
    const item = byName.get(key);
    item.appointments++;
    if (row.date < item.from) item.from = row.date;
    if (row.date > item.to) item.to = row.date;
    item.statuses[row.status] = (item.statuses[row.status] || 0) + 1;
    appointments++;
  }
  return {
    professionals: [...byName.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    appointments
  };
}

/* Descobre as duas listas a partir das linhas já normalizadas (CSV do PEC ou
   o texto convertido que o capturador do Acompanhamento devolve). */
function sissDiscoveryFromRows(rows, options = {}) {
  const referenceDate = options.referenceDate || (typeof TODAY !== 'undefined' ? TODAY : new Date().toISOString().slice(0, 10));
  const activeFrom = sissDiscoveryAddDays(referenceDate, -SISS_ACTIVE_DAYS_BEFORE);
  const activeTo = sissDiscoveryAddDays(referenceDate, SISS_ACTIVE_DAYS_AFTER);
  const historyFrom = sissDiscoveryAddDays(referenceDate, -SISS_HISTORY_DAYS_BEFORE);
  const historyTo = sissDiscoveryAddDays(referenceDate, SISS_HISTORY_DAYS_AFTER);
  const active = sissDiscoveryGroup(rows, activeFrom, activeTo);
  const history = sissDiscoveryGroup(rows, historyFrom, historyTo);
  return {
    ok: true,
    ignored: options.ignored || 0,
    active: active.professionals,
    history: history.professionals,
    meta: {
      source: 'SissOnline — relatório de agendamentos',
      referenceDate,
      windowFrom: activeFrom,
      windowTo: activeTo,
      professionals: active.professionals.length,
      appointments: active.appointments,
      generatedAt: new Date().toISOString()
    },
    historyMeta: {
      from: historyFrom,
      to: historyTo,
      professionals: history.professionals.length,
      appointments: history.appointments
    }
  };
}

/* Descobre as duas listas a partir do relatório. `referenceDate` é o dia
   do sistema (AAAA-MM-DD). */
function discoverSissProfessionals(text, options = {}) {
  const parsed = sissDiscoveryRows(text);
  if (parsed.error) return { ok: false, error: parsed.error, ignored: parsed.ignored };
  return sissDiscoveryFromRows(parsed.rows, { ...options, ignored: parsed.ignored });
}

function sissDiscoveryGet() {
  try {
    const saved = JSON.parse(localStorage.getItem(SISS_DISCOVERY_KEY) || 'null');
    return saved && Array.isArray(saved.active) ? saved : null;
  } catch {
    return null;
  }
}

function sissDiscoverySave(result) {
  if (!result || !result.ok) return false;
  try {
    localStorage.setItem(SISS_DISCOVERY_KEY, JSON.stringify({
      active: result.active,
      history: result.history,
      meta: result.meta,
      historyMeta: result.historyMeta
    }));
    return true;
  } catch {
    return false;
  }
}

/* Preferência: a última descoberta feita no computador; sem ela, a lista
   real que veio junto com o programa. */
function sissActiveProfessionals() {
  const found = sissDiscoveryGet();
  if (found && found.active.length) return found.active;
  return typeof SISS_AGENDA_PROFESSIONALS !== 'undefined' && Array.isArray(SISS_AGENDA_PROFESSIONALS)
    ? SISS_AGENDA_PROFESSIONALS
    : [];
}
function sissActiveMeta() {
  const found = sissDiscoveryGet();
  if (found && found.meta) return found.meta;
  return typeof SISS_AGENDA_META !== 'undefined' && SISS_AGENDA_META ? SISS_AGENDA_META : null;
}
function sissHistoryProfessionals() {
  const found = sissDiscoveryGet();
  return found && Array.isArray(found.history) ? found.history : [];
}
