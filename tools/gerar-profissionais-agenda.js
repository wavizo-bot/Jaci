'use strict';

/*
 * Descobre quem realmente tem agenda no SissOnline e grava a lista local
 * usada pelo Jaci (prototipo/js/data-agenda-profissionais.js).
 *
 * Entrada: o CSV exportado do relatório "AGENDA - RELATÓRIO DE AGENDAMENTOS"
 * do PEC (pec.jundiai.sp.gov.br/reportviewer), com "Profissional: TODOS",
 * "Serviço Prestado: TODOS" e "Especialidade: TODOS".
 *
 * Regra: só entra quem tem pelo menos 1 agendamento com paciente dentro da
 * janela de 30 dias antes a 30 dias depois da data de referência. Linhas de
 * "NÃO REALIZADO" sem paciente são horário vago, não agendamento.
 *
 * Uso:
 *   node tools/gerar-profissionais-agenda.js <agenda.csv> [--date 2026-11-27]
 *
 * O arquivo gerado contém nomes de profissionais (dado público do PEC) e
 * contagens — nunca nome, CNS ou CPF de paciente. Ainda assim ele fica fora
 * do Git, do docs/app e do MSIX: cada instalação gera o seu.
 */

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const target = path.join(root, 'prototipo', 'js', 'data-agenda-profissionais.js');

const args = process.argv.slice(2);
const csvPath = args.find(arg => !arg.startsWith('--'));
const dateArg = (() => {
  const i = args.indexOf('--date');
  return i >= 0 ? args[i + 1] : '';
})();

if (!csvPath) {
  console.error('Uso: node tools/gerar-profissionais-agenda.js <agenda.csv> [--date AAAA-MM-DD]');
  process.exit(1);
}

function parseCSV(text) {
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

function isoDate(date) {
  const pad = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function addDays(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + days);
  return isoDate(date);
}

const reference = dateArg || isoDate(new Date());
const windowFrom = addDays(reference, -30);
const windowTo = addDays(reference, 30);

const CONNECTORS = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
function titleCase(value) {
  return String(value || '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word, index) => (index > 0 && CONNECTORS.has(word)) ? word : word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

const SPECIALTIES = [
  [/^ginecologia/i, 'Ginecologia e obstetrícia'],
  [/^odontologia/i, 'Odontologia'],
  [/^enfermeiro/i, 'Enfermeira da equipe'],
  [/^auxiliar de enfermagem/i, 'Auxiliar de enfermagem'],
  [/^m[eé]dico do programa/i, 'Médico da família'],
  [/^m[eé]dico/i, 'Médico'],
  [/^psic[oó]logo/i, 'Psicologia'],
  [/^psiquiatria/i, 'Psiquiatria'],
  [/^pediatria/i, 'Pediatria'],
  [/^nutricionista/i, 'Nutrição'],
  [/^farmac[eê]utico/i, 'Farmácia']
];
function friendlySpecialty(raw) {
  const value = String(raw || '').trim();
  const found = SPECIALTIES.find(([re]) => re.test(value));
  return found ? found[1] : value;
}

const strip = (value, prefix) => String(value || '').replace(new RegExp('^' + prefix + '\\s*:?\\s*', 'i'), '').trim();

const csv = fs.readFileSync(csvPath, 'utf8');
const rows = parseCSV(csv);
const byName = new Map();
let ignoredSlots = 0;

for (const row of rows) {
  if (row.length < 7) continue;
  const when = row[4] || '';
  if (!/^\d{2}-\d{2}-\d{4} \d{2}:\d{2}/.test(when)) continue;
  const status = (row[6] || '').trim();
  const patient = (row[12] || '').trim();
  const [dmy] = when.split(' ');
  const [d, m, y] = dmy.split('-');
  const iso = `${y}-${m}-${d}`;
  if (iso < windowFrom || iso > windowTo) continue;
  /* Horário vago não é agendamento de ninguém. */
  if (!patient || /^N[ÃA]O REALIZADO$/i.test(status)) { ignoredSlots++; continue; }
  const name = strip(row[3], 'PROFISSIONAL');
  if (!name) continue;
  const specialty = strip(row[2], 'ESPECIALIDADE');
  if (!byName.has(name)) {
    byName.set(name, {
      name: titleCase(name),
      specialty: friendlySpecialty(specialty),
      sissSpecialty: specialty,
      appointments: 0,
      from: iso,
      to: iso,
      statuses: {}
    });
  }
  const item = byName.get(name);
  item.appointments++;
  if (iso < item.from) item.from = iso;
  if (iso > item.to) item.to = iso;
  item.statuses[status] = (item.statuses[status] || 0) + 1;
}

const professionals = [...byName.values()]
  .filter(item => item.appointments > 0)
  .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

function previousList() {
  try {
    const text = fs.readFileSync(target, 'utf8');
    const match = text.match(/const SISS_AGENDA_PROFESSIONALS = (\[[\s\S]*?\]);/);
    return match ? JSON.parse(match[1]) : [];
  } catch {
    return [];
  }
}

const before = previousList();
const beforeNames = new Set(before.map(item => item.name));
const afterNames = new Set(professionals.map(item => item.name));
const added = professionals.filter(item => !beforeNames.has(item.name)).map(item => item.name);
const removed = before.filter(item => !afterNames.has(item.name)).map(item => item.name);

const payload = professionals.map(item => ({
  name: item.name,
  specialty: item.specialty,
  sissSpecialty: item.sissSpecialty,
  appointments: item.appointments,
  from: item.from,
  to: item.to
}));

const meta = {
  source: 'SissOnline — relatório de agendamentos',
  referenceDate: reference,
  windowFrom,
  windowTo,
  professionals: payload.length,
  generatedAt: new Date().toISOString()
};

const content = `'use strict';
/* Profissionais COM agendamento no SissOnline na janela de 30 dias antes a
   30 dias depois de ${reference}. Gerado por
   tools/gerar-profissionais-agenda.js a partir do relatório do PEC.
   Contém apenas nomes de profissionais e contagens: nunca dados de paciente.
   Este arquivo é local: não entra no Git, no docs/app nem no MSIX. */
const SISS_AGENDA_PROFESSIONALS = ${JSON.stringify(payload, null, 2)};
const SISS_AGENDA_META = ${JSON.stringify(meta, null, 2)};
`;

fs.writeFileSync(target, content, 'utf8');

console.log(`Janela: ${windowFrom} a ${windowTo} (referência ${reference})`);
console.log(`Horários vagos ignorados: ${ignoredSlots}`);
console.log(`Profissionais com agendamento: ${professionals.length}`);
console.log(`Gravado em ${path.relative(root, target)}`);
if (added.length) console.log('Entraram:', added.join('; '));
if (removed.length) console.log('Saíram:', removed.join('; '));
