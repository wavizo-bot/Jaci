'use strict';

/*
 * Gera a PRÉVIA LOCAL da agenda (prototipo/js/data-agenda-siss.js) a partir
 * do CSV do relatório "AGENDA - RELATÓRIO DE AGENDAMENTOS" do PEC
 * (pec.jundiai.sp.gov.br/reportviewer) — o mesmo arquivo usado por
 * tools/gerar-profissionais-agenda.js.
 *
 * O que entra: somente linhas com paciente (agendamento de verdade). Horário
 * vago ("NÃO REALIZADO" sem paciente) não é compromisso de ninguém.
 *
 * O arquivo gerado contém nomes de pacientes e é LOCAL: não entra no Git, no
 * docs/app nem no MSIX (o build troca por um stub vazio).
 *
 * Uso:
 *   node tools/gerar-preview-agenda.js <agenda.csv>
 */

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const target = path.join(root, 'prototipo', 'js', 'data-agenda-siss.js');

const csvPath = process.argv.slice(2).find(arg => !arg.startsWith('--'));
if (!csvPath) {
  console.error('Uso: node tools/gerar-preview-agenda.js <agenda.csv>');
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

const CONNECTORS = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
function titleCase(value) {
  return String(value || '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word, index) => (index > 0 && CONNECTORS.has(word)) ? word : word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function parseWhen(raw) {
  const match = String(raw || '').match(/^(\d{2})-(\d{2})-(\d{4})\s+(\d{2}):(\d{2})/);
  if (!match) return null;
  const [, d, m, y, hh, mm] = match;
  return {
    date: `${y}-${m}-${d}`,
    start: `${hh}:${mm}`,
    minutes: Number(hh) * 60 + Number(mm)
  };
}

function endOf(start, minutes) {
  const total = minutes + 20;
  return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

const STATUS = [
  [/^ADMITIDO/i, 'realizado'],
  [/^FALTOU/i, 'falta'],
  [/^CANCELADO/i, 'cancelado'],
  [/^TRANSFERIDO/i, 'cancelado'],
  [/^RESERVADO/i, 'confirmado'],
  [/^AGENDADO/i, 'confirmado']
];
function statusOf(raw) {
  const value = String(raw || '').trim();
  const found = STATUS.find(([re]) => re.test(value));
  return found ? found[1] : 'confirmado';
}

function patientName(raw) {
  const lines = String(raw || '').split(/\n+/).map(line => line.trim()).filter(Boolean);
  if (!lines.length) return '';
  /* O campo mistura CNS/CPF e o nome: o nome é a última linha sem rótulo. */
  const named = lines.filter(line => !/^\[?(CNS|CPF)\]?\s*:?/i.test(line));
  return titleCase(named[named.length - 1] || '');
}

function strip(value, prefix) {
  return String(value || '').replace(new RegExp('^' + prefix + '\\s*:?\\s*', 'i'), '').trim();
}

const text = fs.readFileSync(csvPath, 'utf8');
const rows = parseCSV(text);

const events = [];
let skippedSlots = 0;
const seen = new Set();

for (const row of rows) {
  if (row.length < 13) continue;
  const when = parseWhen(row[4]);
  if (!when) continue;
  const statusRaw = String(row[6] || '').trim();
  const name = patientName(row[12]);
  if (!name || /^N[ÃA]O REALIZADO$/i.test(statusRaw)) { skippedSlots++; continue; }
  const professional = titleCase(strip(row[3], 'PROFISSIONAL'));
  if (!professional) continue;
  const key = `${when.date}|${when.start}|${professional}|${name}`;
  if (seen.has(key)) continue;
  seen.add(key);
  events.push({
    date: when.date,
    start: when.start,
    end: endOf(when.start, when.minutes),
    professional,
    specialty: strip(row[2], 'ESPECIALIDADE'),
    title: name,
    status: statusOf(statusRaw)
  });
}

events.sort((a, b) =>
  a.date.localeCompare(b.date) ||
  a.start.localeCompare(b.start) ||
  a.professional.localeCompare(b.professional, 'pt-BR') ||
  a.title.localeCompare(b.title, 'pt-BR'));

const lines = events.map((event, index) => {
  const s = JSON.stringify;
  return `  { id: 'siss-preview-${index + 1}', date: ${s(event.date)}, start: ${s(event.start)}, end: ${s(event.end)}, type: 'consulta', title: ${s(event.title)}, patientId: null, professional: ${s(event.professional)}, place: 'SissOnline', status: ${s(event.status)}, siss: true }`;
});

const first = events[0] ? events[0].date : '';
const last = events.length ? events[events.length - 1].date : '';

const content = `'use strict';
/* PRÉVIA LOCAL - agendas reais lidas do relatório de agendamentos do PEC
   (${first} a ${last}). Gerada por tools/gerar-preview-agenda.js.
   Este arquivo NÃO entra no MSIX nem na versão pública: o build troca por um
   stub vazio. Contém nomes de pacientes: use só neste computador. */
const SISS_AGENDA_EVENTS = [
${lines.join(',\n')}
];
`;

fs.writeFileSync(target, content, 'utf8');

const byPro = events.reduce((acc, event) => {
  acc[event.professional] = (acc[event.professional] || 0) + 1;
  return acc;
}, {});

console.log(`Eventos com paciente: ${events.length}`);
console.log(`Horários vagos ignorados: ${skippedSlots}`);
console.log(`Profissionais: ${Object.keys(byPro).length}`);
console.log(`Período: ${first} a ${last}`);
console.log(`Gravado em ${path.relative(root, target)}`);
