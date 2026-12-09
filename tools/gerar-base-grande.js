'use strict';

/*
  Gerador da base grande de demonstração do Jaci.

  Lê os relatórios do SISS em C:\APPS\Banco de dados apenas para extrair a
  DISTRIBUIÇÃO do território (ruas, bairros, equipes e microáreas) e o volume
  real da base (~15 mil pessoas). Nenhum nome, CNS, CPF ou data de nascimento
  real é copiado: os registros gerados são fictícios.

  Uso: node tools/gerar-base-grande.js "C:\APPS\Banco de dados" 15000
*/

const fs = require('fs');
const path = require('path');

const source = process.argv[2] || 'C:\\APPS\\Banco de dados';
const total = Number(process.argv[3] || 15000);
const output = path.join(__dirname, '..', 'prototipo', 'js', 'data-people-large.js');

function readTsv(name) {
  const text = fs.readFileSync(path.join(source, name), 'utf8');
  const lines = text.split(/\r?\n/).filter(Boolean);
  const head = lines[0].split('\t');
  return { head, rows: lines.slice(1).map(line => line.split('\t')) };
}
function column(head, name) {
  const target = name.trim().toLowerCase();
  return head.findIndex(item => String(item).trim().toLowerCase() === target);
}
function topValues(rows, index, max) {
  const map = new Map();
  rows.forEach(row => {
    const value = String(row[index] || '').trim();
    if (!value) return;
    map.set(value, (map.get(value) || 0) + 1);
  });
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([value]) => value);
}
function weighted(list) {
  return list[Math.floor(Math.random() * list.length)];
}

const cadastro = readTsv('1cf2a.tsv');
const usuarios = readTsv('4cf2a.tsv');

const streets = topValues(cadastro.rows, column(cadastro.head, 'LOGRADOURO'), 160);
const neighborhoods = topValues(cadastro.rows, column(cadastro.head, 'BAIRRO'), 30);
const teams = topValues(usuarios.rows, column(usuarios.head, 'EQUIPE NOME'), 12);
const microareas = topValues(usuarios.rows, column(usuarios.head, 'MICROAREA'), 30)
  .filter(value => /^\d{1,2}$/.test(value));

if (!streets.length || !neighborhoods.length || !teams.length || !microareas.length) {
  throw new Error('Não foi possível extrair a distribuição do território.');
}

const maleFirst = ['José', 'João', 'Antônio', 'Francisco', 'Carlos', 'Paulo', 'Pedro', 'Lucas', 'Luiz', 'Marcos', 'Gabriel', 'Rafael', 'Daniel', 'Marcelo', 'Bruno', 'Eduardo', 'Felipe', 'Raimundo', 'Rodrigo', 'Manoel', 'Mateus', 'André', 'Fernando', 'Fábio', 'Leonardo', 'Thiago', 'Gustavo', 'Vitor', 'Miguel', 'Davi', 'Arthur', 'Bernardo', 'Heitor', 'Théo', 'Enzo', 'Samuel', 'Henrique', 'Caio', 'Otávio', 'Benício'];
const femaleFirst = ['Maria', 'Ana', 'Francisca', 'Antônia', 'Adriana', 'Juliana', 'Márcia', 'Fernanda', 'Patrícia', 'Aline', 'Camila', 'Amanda', 'Bruna', 'Jéssica', 'Letícia', 'Larissa', 'Gabriela', 'Rafaela', 'Vanessa', 'Beatriz', 'Carolina', 'Cláudia', 'Denise', 'Eliane', 'Helena', 'Isabela', 'Joana', 'Lúcia', 'Michele', 'Natália', 'Paula', 'Renata', 'Sandra', 'Simone', 'Tatiane', 'Vitória', 'Alice', 'Sophia', 'Laura', 'Manuela', 'Cecília'];
const surnames = ['Silva', 'Santos', 'Oliveira', 'Souza', 'Rodrigues', 'Ferreira', 'Alves', 'Pereira', 'Lima', 'Gomes', 'Costa', 'Ribeiro', 'Martins', 'Carvalho', 'Almeida', 'Lopes', 'Soares', 'Fernandes', 'Vieira', 'Barbosa', 'Rocha', 'Dias', 'Nascimento', 'Andrade', 'Moreira', 'Nunes', 'Marques', 'Machado', 'Mendes', 'Freitas', 'Cardoso', 'Ramos', 'Gonçalves', 'Santana', 'Teixeira', 'Araújo', 'Correia', 'Cavalcanti', 'Monteiro', 'Moura', 'Batista', 'Pinto', 'Castro', 'Campos', 'Duarte', 'Rezende', 'Prado', 'Tavares', 'Fonseca', 'Borges'];

function seeded(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}
const random = seeded(20261124);
function pick(list) { return list[Math.floor(random() * list.length)]; }
function pad(value, size) { return String(value).padStart(size, '0'); }

function makeBirth() {
  const age = Math.pow(random(), 0.72) * 88;
  const base = new Date(2026, 10, 24);
  base.setDate(base.getDate() - Math.round(age * 365.25) - Math.floor(random() * 365));
  return `${base.getFullYear()}-${pad(base.getMonth() + 1, 2)}-${pad(base.getDate(), 2)}`;
}
function ageOf(birth) {
  const [y, m, d] = birth.split('-').map(Number);
  const today = new Date(2026, 10, 24);
  let months = (today.getFullYear() - y) * 12 + (today.getMonth() - (m - 1));
  if (today.getDate() < d) months -= 1;
  return Math.max(0, Math.floor(months / 12));
}
function conditionFor(age, female) {
  if (age < 6) return 'infantil';
  if (female && age >= 15 && age <= 44 && random() < 0.035) return 'gestante';
  if (age >= 60 && random() < 0.14) return 'domiciliado';
  if (age >= 45 && random() < 0.5) return 'cronico';
  if (age >= 18 && random() < 0.035) return 'mental';
  return '';
}

const rows = [];
const usedNames = new Set();
for (let index = 0; index < total; index += 1) {
  const female = random() < 0.515;
  const first = pick(female ? femaleFirst : maleFirst);
  let name = `${first} ${pick(surnames)} ${pick(surnames)}`;
  if (usedNames.has(name)) name = `${name} ${pick(surnames)}`;
  usedNames.add(name);
  const birth = makeBirth();
  const age = ageOf(birth);
  const condition = conditionFor(age, female);
  const street = pick(streets);
  const number = 1 + Math.floor(random() * 1800);
  const neighborhood = pick(neighborhoods);
  const team = pick(teams);
  const microarea = pick(microareas);
  const cns = `7${pad(Math.floor(random() * 1e14), 14)}`;
  const cpf = `${pad(Math.floor(random() * 999), 3)}${pad(Math.floor(random() * 999), 3)}${pad(Math.floor(random() * 999), 3)}${pad(Math.floor(random() * 99), 2)}`;
  const incomplete = random() < 0.04 ? '1' : '0';
  rows.push([
    name, birth, cns, cpf, street, number, neighborhood, team, microarea, condition, incomplete,
    index % 17 === 0 ? '1' : '0'
  ]);
}

const payload = `'use strict';

/* ============================================================
   Base grande de demonstração — ${total} pessoas fictícias
   Gerada por tools/gerar-base-grande.js a partir da distribuição
   territorial do SISS. Nomes, CNS, CPF e nascimentos são fictícios.
   ============================================================ */

const LARGE_BASE_META = {
  total: ${total},
  generatedAt: '${new Date().toISOString().slice(0, 10)}',
  note: 'Pessoas fictícias distribuídas nas ruas, bairros, equipes e microáreas reais do território.'
};

const LARGE_PATIENTS_COMPACT = ${JSON.stringify(rows)};

function expandLargePatients() {
  const today = '2026-11-24';
  const result = new Array(LARGE_PATIENTS_COMPACT.length);
  for (let index = 0; index < LARGE_PATIENTS_COMPACT.length; index += 1) {
    const row = LARGE_PATIENTS_COMPACT[index];
    const [name, birth, cns, cpf, street, number, neighborhood, team, microarea, condition, incomplete, mentalFlag] = row;
    const tags = [];
    const conditions = [];
    if (condition === 'infantil') { tags.push(['Criança', 'amber'], ['Puericultura', 'green']); conditions.push('infantil'); }
    else if (condition === 'gestante') { tags.push(['Gestante', 'clay'], ['Pré-natal', 'green']); conditions.push('gestante'); }
    else if (condition === 'domiciliado') { tags.push(['Domiciliado', 'blue'], ['Visita em dia', 'clay']); conditions.push('domiciliado', 'cronico'); }
    else if (condition === 'cronico') { tags.push(['Condição crônica', 'amber'], ['Acompanhamento', 'green']); conditions.push('cronico'); }
    else if (condition === 'mental') { tags.push(['Saúde mental', 'purple']); conditions.push('mental'); }
    else { tags.push(['Cadastro ativo', 'gray']); }
    if (mentalFlag === '1') { tags.push(['Busca ativa', 'clay']); }
    const cadastro = String(100001 + index);
    const cnsFmt = cns.replace(/(\\d{4})(?=\\d)/g, '$1 ').trim();
    const cpfFmt = cpf.replace(/(\\d{3})(\\d{3})(\\d{3})(\\d{2})/, '$1.$2.$3-$4');
    const risk = conditions.includes('domiciliado') || conditions.includes('gestante') ? 'Alto' : conditions.includes('cronico') ? 'Médio' : 'Baixo';
    result[index] = {
      id: 'pg' + (index + 1),
      cadastro,
      name: name.toUpperCase().replace(/(^|\\s)([A-ZÀ-Ú])/g, (m, space, letter) => space + letter.toUpperCase()),
      cpf: cpfFmt,
      cns: cnsFmt,
      birth,
      phone: '(11) 9' + String(80000000 + index).slice(0, 8),
      phone2: '',
      address: street + ', ' + number,
      neighborhood,
      city: 'Jundiaí — SP',
      team,
      microarea,
      tags,
      conditions,
      incomplete: incomplete === '1',
      lastVisit: today,
      nextVisit: '',
      risk,
      summary: 'Cadastro fictício da base grande de demonstração, usado para testar busca, filtros e desempenho com milhares de pessoas.',
      alerts: [{ tone: 'info', icon: 'database', title: 'Registro de demonstração', detail: 'Este cadastro não corresponde a uma pessoa real.' }],
      programs: [{ name: conditions.includes('gestante') ? 'Pré-natal' : conditions.includes('domiciliado') ? 'Visita em dia' : conditions.includes('infantil') ? 'Puericultura' : 'Acompanhamento', detail: 'Base de demonstração', progress: 50, tone: 'green', icon: 'activity' }],
      history: [{ date: today, title: 'Cadastro na base de demonstração', detail: 'Registro fictício para teste de volume', tone: 'info' }],
      household: [],
      notesList: []
    };
  }
  return result;
}
`;

fs.writeFileSync(output, payload, { encoding: 'utf8' });
const bytes = fs.statSync(output).size;
console.log(`OK ${output} — ${total} registros, ${(bytes / 1024 / 1024).toFixed(2)} MB`);
console.log(`Ruas: ${streets.length} • bairros: ${neighborhoods.length} • equipes: ${teams.length} • microáreas: ${microareas.length}`);
