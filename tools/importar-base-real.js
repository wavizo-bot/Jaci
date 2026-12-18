'use strict';

/*
  Importador da base real do SISS — mesma lógica dos programas existentes.

  Esta rotina reaproveita as regras já validadas em Cadastro Clínico
  (client/src/lib/biImport.ts) e no Acompanha Digital:

  - lê os quatro relatórios por conteúdo de cabeçalho;
  - entende CNS com vários números na mesma célula e escolhe o principal
    pela regra do "7";
  - une os registros por CNS, CPF e nome + nascimento (union-find), então
    a mesma pessoa vinda de relatórios diferentes vira uma ficha só;
  - usa o endereço do Cadastro Análise Detalhada, a equipe/microárea dos
    Cadastros Detalhados e as condições do Questionário e do Usuário Saúde;
  - exclui óbitos quando qualquer relatório marcar óbito.

  O resultado é um arquivo LOCAL de teste. Contém dados pessoais reais:
  não publicar, não versionar e não incluir no pacote MSIX.

  Uso: node tools/importar-base-real.js "C:\APPS\Banco de dados" "C:\Users\Maycon\Downloads\Dados varios formatos\TXT"
  Várias pastas são unidas: relatórios repetidos não duplicam pessoas.
*/

const fs = require('fs');
const path = require('path');

const sources = process.argv.slice(2).filter(Boolean);
if (!sources.length) sources.push(
  'C:\\APPS\\Banco de dados',
  'C:\\Users\\Maycon\\Downloads\\Dados varios formatos\\TXT',
  'C:\\Users\\Maycon\\Downloads\\Dados varios formatos\\BASE'
);
const output = path.join(__dirname, '..', 'prototipo', 'js', 'data-people-large.js');

const norm = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const onlyDigits = value => String(value ?? '').replace(/\D/g, '');
const isSim = value => ['SIM', 'S', 'X', 'TRUE', 'VERDADEIRO', '1', 'YES', 'OK'].includes(String(value ?? '').trim().toUpperCase());
const isPresenca = value => {
  const text = norm(value);
  return text !== '' && text !== 'nao informado';
};
function normalizeSexo(value) {
  const text = norm(value).replace(/\.$/, '');
  if (['m', 'masc', 'masculino'].includes(text)) return 'M';
  if (['f', 'fem', 'feminino'].includes(text)) return 'F';
  return '';
}
const CONECTIVOS = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
const TIPO_LOGR = ['rua', 'r', 'avenida', 'av', 'aven', 'estrada', 'est', 'travessa', 'tv', 'alameda', 'al', 'praca', 'pca', 'beco', 'viela', 'rodovia', 'rod', 'via', 'caminho'];

function readReport(file) {
  const buffer = fs.readFileSync(file);
  let text = buffer.toString('utf8').replace(/^\uFEFF/, '');
  if (text.includes('\uFFFD')) text = buffer.toString('latin1');
  const lines = text.split(/\r?\n/).filter(line => line.length);
  const head = lines[0].split('\t').map(item => item.trim());
  return { file: path.basename(file), mtime: fs.statSync(file).mtimeMs, head, rows: lines.slice(1).map(line => line.split('\t')) };
}
function column(head, name) {
  const names = Array.isArray(name) ? name : [name];
  for (const candidate of names) {
    const target = norm(candidate);
    const index = head.findIndex(item => norm(item) === target);
    if (index >= 0) return index;
  }
  return -1;
}
/* Reconhece o relatório pelo conteúdo do cabeçalho, não pelo nome do arquivo.
   Assim funcionam tanto os TSV de C:\APPS\Banco de dados quanto os TXT
   exportados em "Dados varios formatos". */
function classifyReport(head) {
  const keys = head.map(norm);
  const has = name => keys.includes(norm(name));
  if (has('RUA, AVENIDA ou ESTRADA') || (has('Flor') && has('ENFERMEIRA'))) return 'equipes';
  if (has('ESTABELECIMENTO') && has('LOGRADOURO')) return 'cadastro';
  if (has('CIDADÃO NOME') && (has('EQUIPE NOME') || has('MICROAREA'))) return 'cidadao';
  if (has('USUÁRIO SAÚDE NOME') || has('ESTÁ DOMICILIADO')) return 'saude';
  if (has('OBITO') || has('ÓBITO')) return 'obito';
  return '';
}
function findReports(dir) {
  const found = { cadastro: [], saude: [], cidadao: [], obito: [], equipes: [] };
  const names = fs.readdirSync(dir).filter(name => /\.(tsv|txt)$/i.test(name));
  names.forEach(name => {
    const report = readReport(path.join(dir, name));
    const kind = classifyReport(report.head);
    if (kind && report.rows.length) found[kind].push(report);
  });
  return found;
}
function largest(list) {
  return list.slice().sort((a, b) => b.rows.length - a.rows.length)[0] || { head: [], rows: [], file: '' };
}
function cell(row, index) {
  return index >= 0 ? String(row[index] ?? '').trim() : '';
}
function caixaTitulo(value) {
  return String(value ?? '').toLowerCase().replace(/\s+/g, ' ').trim().split(' ')
    .filter(Boolean)
    .map((word, index) => (index > 0 && CONECTIVOS.has(word)) ? word : word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}
function stripTipoLogradouro(value) {
  let text = String(value ?? '').trim();
  for (let round = 0; round < 3; round += 1) {
    const parts = text.split(/\s+/);
    if (parts.length > 1 && TIPO_LOGR.includes(norm(parts[0]).replace(/\.$/, ''))) text = parts.slice(1).join(' ');
    else break;
  }
  return text.trim();
}
function listaCns(value) {
  const parts = String(value ?? '').split(/[^0-9]+/).filter(item => item.length >= 10);
  return parts.filter((item, index) => parts.indexOf(item) === index);
}
/* Mesmas regras territoriais do Cadastro Clínico / Acompanha Digital:
   Varjão tem uma grafia só, Rua 8 / Rua Oito é o nome antigo de Dario
   Bocchino e Augusta Teixeira Rodrigues até o 4080 é o mesmo trecho. */
function padronizarRua(value, numero) {
  const nome = norm(stripTipoLogradouro(value));
  if (['estrada municipal do varjao', 'municipal do varjao', 'do varjao', 'varjao'].includes(nome)) return 'Varjão';
  if (['8', 'oito', 'rua 8', 'rua oito'].includes(nome)) return 'Dario Bocchino';
  const num = String(numero ?? '').replace(/\D/g, '');
  if (['agusta teixeira rodrigues', 'augusta teixeira rodrigues'].includes(nome) && (!num || Number(num) <= 4080)) return 'Dario Bocchino';
  return caixaTitulo(stripTipoLogradouro(value) || '');
}
function cnsPrincipal(list) {
  if (!list.length) return '';
  const seven = list.filter(item => item.charAt(0) === '7');
  const scope = seven.length ? seven : list;
  return scope.slice().sort((a, b) => (b.length - a.length) || String(b).localeCompare(String(a)))[0];
}
function parseDate(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  let match = raw.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
  if (match) {
    let day = Number(match[1]);
    let month = Number(match[2]);
    let year = Number(match[3]);
    if (year < 100) year += year < 70 ? 2000 : 1900;
    if (month > 12 && day <= 12) { const swap = day; day = month; month = swap; }
    if (month < 1 || month > 12 || day < 1 || day > 31) return '';
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return '';
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  match = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return '';
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  return '';
}
function formatCns(value) {
  const digits = onlyDigits(value).padStart(15, '0').slice(-15);
  return digits.replace(/(\d{3})(\d{4})(\d{4})(\d{4})/, '$1 $2 $3 $4');
}
function formatCpf(value) {
  const digits = onlyDigits(value);
  if (digits.length !== 11) return '';
  return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
}
function formatPhone(value) {
  const digits = onlyDigits(value);
  if (digits.length < 8 || digits.length > 11) return '';
  if (digits.length === 11) return digits.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3');
  if (digits.length === 10) return digits.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3');
  return digits;
}
function ageFromBirth(birth) {
  if (!birth) return 0;
  const [year, month, day] = birth.split('-').map(Number);
  const today = new Date(2026, 10, 24);
  let months = (today.getFullYear() - year) * 12 + (today.getMonth() - (month - 1));
  if (today.getDate() < day) months -= 1;
  return Math.max(0, Math.floor(months / 12));
}

/* Relatórios: s1 = cadastro, s2 = saúde, s3 = cidadão/equipe, s4 = óbito. */
const found = { cadastro: [], saude: [], cidadao: [], obito: [], equipes: [] };
sources.forEach(dir => {
  if (!fs.existsSync(dir)) { console.warn('Pasta ignorada (não existe): ' + dir); return; }
  const part = findReports(dir);
  Object.keys(found).forEach(kind => found[kind].push(...part[kind]));
});
const reportS1 = largest(found.cadastro);
const reportS2 = largest(found.saude);
const reportS3 = largest(found.cidadao);
const reportS4 = largest(found.obito);
if (!reportS1.rows.length || !reportS3.rows.length) {
  console.error('Não encontrei os relatórios de cadastro e de cidadão nas pastas informadas.');
  process.exit(1);
}
console.log('Relatórios usados:');
['cadastro', 'saude', 'cidadao', 'obito'].forEach(kind => {
  found[kind].forEach(report => { if (report.file) console.log(`  ${kind}: ${report.file} (${report.rows.length} linhas)`); });
});

const records = [];
function addRecord(record) {
  if (!record.nome) return;
  if (!record.cnsTodos.length && !record.cpf && !record.nascimento) return;
  records.push(record);
}

function processCadastro(report) {
  report.rows.forEach(row => {
    const cns = listaCns(cell(row, column(report.head, ['CADASTRO CNS', 'CNS'])));
    const rua = cell(row, column(report.head, 'LOGRADOURO'));
    addRecord({
      origem: 's1',
      nome: cell(row, column(report.head, ['CADASTRO NOME', 'NOME'])),
      nascimento: parseDate(cell(row, column(report.head, ['CADASTRO DN', 'DN', 'DATA NASCIMENTO']))),
      cnsTodos: cns,
      cpf: '',
      sexo: normalizeSexo(cell(row, column(report.head, ['SEXO', 'CADASTRO SEXO']))),
      mae: cell(row, column(report.head, 'NOME DA MÃE')),
      rua,
      tipoLogradouro: cell(row, column(report.head, 'TIPO LOGRADOURO')),
      numero: cell(row, column(report.head, 'NÚMERO IMÓVEL')),
      complemento: cell(row, column(report.head, 'COMPLEMENTO')),
      bairro: cell(row, column(report.head, 'BAIRRO')),
      cep: cell(row, column(report.head, 'CEP'))
    });
  });
}
function processSaude(report) {
  report.rows.forEach(row => {
    const cns = listaCns(cell(row, column(report.head, 'CNS')));
    addRecord({
      origem: 's2',
      nome: cell(row, column(report.head, 'USUÁRIO SAÚDE NOME')),
      nascimento: parseDate(cell(row, column(report.head, 'DATA NASCIMENTO'))),
      cnsTodos: cns,
      cpf: onlyDigits(cell(row, column(report.head, 'CPF'))),
      sexo: normalizeSexo(cell(row, column(report.head, ['SEXO', 'CADASTRO SEXO']))),
      flags: {
        cardiaca: isPresenca(cell(row, column(report.head, 'DOENÇA CARDÍACA'))),
        respiratoria: isSim(cell(row, column(report.head, 'TEM DOENÇA RESPIRATÓRIA'))),
        domiciliado: isSim(cell(row, column(report.head, 'ESTÁ DOMICILIADO'))),
        acamado: isSim(cell(row, column(report.head, 'ESTÁ ACAMADO'))),
        gestante: isSim(cell(row, column(report.head, 'ESTÁ GESTANTE'))),
        hipertensao: isSim(cell(row, column(report.head, 'HIPERTENSÃO'))),
        diabetes: isSim(cell(row, column(report.head, 'DIABETES'))),
        fumante: isSim(cell(row, column(report.head, 'FUMANTE'))),
        alcool: isSim(cell(row, column(report.head, 'USA ALCOOL'))),
        drogas: isSim(cell(row, column(report.head, 'USA DROGAS'))),
        cancer: isSim(cell(row, column(report.head, 'CANCER'))),
        hansen: isSim(cell(row, column(report.head, 'HANSENIASE'))),
        tuberculose: isSim(cell(row, column(report.head, 'TUBERCULOSE'))),
        rins: isSim(cell(row, column(report.head, 'TEM PROBLEMA RINS'))),
        avc: isSim(cell(row, column(report.head, 'AVC / DERRAME'))),
        infarto: isSim(cell(row, column(report.head, 'INFARTO'))),
        mental: /(depress|ansiedad|ansied|bipolar|esquizofren|mental|psic)/.test(norm(`${cell(row, column(report.head, 'DIAGNÓSTICO PROBLEMA DE SAÚDE'))} ${cell(row, column(report.head, 'OUTRA CONDIÇÃO DE SAÚDE'))}`))
      }
    });
  });
}
function processCidadao(report) {
  report.rows.forEach(row => {
    const cns = listaCns(cell(row, column(report.head, ['CNS', 'CADASTRO CNS'])));
    const obito = isSim(cell(row, column(report.head, ['ÓBITO', 'OBITO'])));
    const cartao = onlyDigits(cell(row, column(report.head, 'CARTÃO CIDADÃO')));
    const phones = ['TEL. CELULAR', 'TEL. RESIDENCIAL', 'TEL. RECADO', 'TEL. COMERCIAL']
      .map(name => onlyDigits(cell(row, column(report.head, name))))
      .filter(value => value.length >= 8 && value.length <= 11);
    addRecord({
      origem: 's3',
      nome: cell(row, column(report.head, 'CIDADÃO NOME')),
      nascimento: parseDate(cell(row, column(report.head, ['CIDADÃO DN', 'DN', 'DATA NASCIMENTO']))),
      cnsTodos: cns,
      cpf: onlyDigits(cell(row, column(report.head, 'CPF'))),
      sexo: normalizeSexo(cell(row, column(report.head, ['SEXO', 'CADASTRO SEXO']))),
      cadastro: cartao,
      mae: cell(row, column(report.head, 'NOME DA MÃE')),
      equipe: cell(row, column(report.head, 'EQUIPE NOME')),
      microarea: cell(row, column(report.head, 'MICROAREA')),
      unidade: cell(row, column(report.head, 'UNIDADE')),
      telefones: phones,
      obito,
      completo: !/^não$/i.test(cell(row, column(report.head, 'CADASTRO COMPLETO')))
    });
  });
}
function processObito(report) {
  report.rows.forEach(row => {
    const cns = listaCns(cell(row, column(report.head, ['CADASTRO CNS', 'CNS'])));
    addRecord({
      origem: 's4',
      nome: cell(row, column(report.head, ['CADASTRO NOME', 'NOME'])),
      nascimento: parseDate(cell(row, column(report.head, ['CADASTRO DN', 'DN']))),
      cnsTodos: cns,
      sexo: normalizeSexo(cell(row, column(report.head, ['SEXO', 'CADASTRO SEXO']))),
      mae: cell(row, column(report.head, 'NOME DA MÃE')),
      obito: isSim(cell(row, column(report.head, ['OBITO', 'ÓBITO']))),
      flags: {
        respiratoria: isPresenca(cell(row, column(report.head, 'DOENÇA RESPIRATÓRIA'))),
        cardiaca: isPresenca(cell(row, column(report.head, 'DOENÇA CARDÍACA'))),
        gestante: isSim(cell(row, column(report.head, 'GESTANTE')))
      }
    });
  });
}
/* Mais recentes primeiro: o endereço e a equipe mais novos prevalecem. */
const byNewest = (a, b) => (b.mtime || 0) - (a.mtime || 0);
found.cadastro.slice().sort(byNewest).forEach(processCadastro);
found.saude.slice().sort(byNewest).forEach(processSaude);
found.cidadao.slice().sort(byNewest).forEach(processCidadao);
found.obito.slice().sort(byNewest).forEach(processObito);

/* Union-find: CNS (todos), CPF e nome + nascimento. */
const parent = records.map((_, index) => index);
const find = index => {
  let current = index;
  while (parent[current] !== current) {
    parent[current] = parent[parent[current]];
    current = parent[current];
  }
  return current;
};
const unir = (a, b) => {
  const rootA = find(a);
  const rootB = find(b);
  if (rootA !== rootB) parent[rootB] = rootA;
};
const byCns = new Map();
const byCpf = new Map();
const byNameBirth = new Map();
records.forEach((record, index) => {
  record.cnsTodos.forEach(cns => {
    if (byCns.has(cns)) unir(index, byCns.get(cns));
    else byCns.set(cns, index);
  });
  if (record.cpf) {
    if (byCpf.has(record.cpf)) unir(index, byCpf.get(record.cpf));
    else byCpf.set(record.cpf, index);
  }
  const key = record.nome && record.nascimento ? `${norm(record.nome)}|${record.nascimento}` : '';
  if (key) {
    if (byNameBirth.has(key)) unir(index, byNameBirth.get(key));
    else byNameBirth.set(key, index);
  }
});

const groups = new Map();
records.forEach((_, index) => {
  const root = find(index);
  if (!groups.has(root)) groups.set(root, []);
  groups.get(root).push(index);
});

const rows = [];
let excludedObito = 0;
let withoutAddress = 0;
let incompleteCount = 0;
const FLAG_NAMES = {
  cardiaca: 'Doença cardíaca',
  respiratoria: 'Doença respiratória',
  hipertensao: 'Hipertensão',
  diabetes: 'Diabetes',
  cancer: 'Câncer',
  hansen: 'Hanseníase',
  tuberculose: 'Tuberculose',
  rins: 'Doença renal',
  avc: 'AVC',
  infarto: 'Infarto',
  mental: 'Saúde mental',
  fumante: 'Tabagista',
  alcool: 'Uso de álcool',
  drogas: 'Uso de drogas'
};

groups.forEach(indices => {
  const members = indices.map(index => records[index]);
  if (members.some(member => member.obito)) { excludedObito += 1; return; }

  const s3 = members.find(member => member.origem === 's3');
  const s1 = members.find(member => member.origem === 's1');
  const s4 = members.find(member => member.origem === 's4');
  const nome = caixaTitulo(members.map(member => member.nome).find(Boolean) || '');
  if (!nome) return;

  const allCns = [];
  members.forEach(member => member.cnsTodos.forEach(cns => { if (!allCns.includes(cns)) allCns.push(cns); }));
  const cns = cnsPrincipal(allCns);
  const cpf = members.map(member => member.cpf).find(Boolean) || '';
  const nascimento = [s3, s1, s4].map(member => member && member.nascimento).find(Boolean) || members.map(member => member.nascimento).find(Boolean) || '';
  const age = ageFromBirth(nascimento);

  const flags = new Set();
  members.forEach(member => {
    if (!member.flags) return;
    Object.keys(member.flags).forEach(key => { if (member.flags[key]) flags.add(key); });
  });

  const streetRaw = s1 ? [s1.tipoLogradouro, s1.rua].filter(Boolean).join(' ') : '';
  const number = s1 ? s1.numero : '';
  const street = padronizarRua(streetRaw, number);
  const complement = s1 ? s1.complemento : '';
  const neighborhood = s1 ? caixaTitulo(s1.bairro) : '';
  const cep = s1 ? onlyDigits(s1.cep) : '';
  if (!street) withoutAddress += 1;

  const equipe = s3 && s3.equipe ? s3.equipe : '';
  const microarea = s3 && s3.microarea ? s3.microarea : '00';
  const cadastro = (s3 && s3.cadastro) || '';
  const telefones = s3 ? s3.telefones : [];
  const mae = [s1, s3, s4].map(member => member && member.mae).find(Boolean) || '';
  const sexo = [s3, s1, s4].map(member => member && member.sexo).find(Boolean) || members.map(member => member.sexo).find(Boolean) || '';
  const incomplete = !s3 || !s1 || !street || !equipe || s3.completo === false;
  if (incomplete) incompleteCount += 1;

  const displayFlags = [];
  if (flags.has('hipertensao')) displayFlags.push('Hipertensão');
  if (flags.has('diabetes')) displayFlags.push('Diabetes');
  if (flags.has('cardiaca')) displayFlags.push('Doença cardíaca');
  if (flags.has('respiratoria')) displayFlags.push('Doença respiratória');
  if (flags.has('rins')) displayFlags.push('Doença renal');
  if (flags.has('cancer')) displayFlags.push('Câncer');
  if (flags.has('avc')) displayFlags.push('AVC');
  if (flags.has('infarto')) displayFlags.push('Infarto');
  if (flags.has('tuberculose')) displayFlags.push('Tuberculose');
  if (flags.has('hansen')) displayFlags.push('Hanseníase');
  if (flags.has('mental')) displayFlags.push('Saúde mental');
if (flags.has('fumante')) displayFlags.push('Tabagista');
if (flags.has('alcool')) displayFlags.push('Uso de álcool');
if (flags.has('drogas')) displayFlags.push('Uso de drogas');
  if (flags.has('acamado')) displayFlags.push('Acamado');
  else if (flags.has('domiciliado')) displayFlags.push('Domiciliado');
  if (flags.has('gestante')) displayFlags.push('Gestante');
  if (nascimento && age < 6) displayFlags.push('Criança');

  rows.push([
    nome,
    nascimento,
    formatCns(cns),
    formatCpf(cpf),
    street || 'Endereço não informado',
    number,
    neighborhood || 'Bairro não informado',
    caixaTitulo(equipe) || 'Equipe não informada',
    microarea,
    displayFlags.join('|'),
    incomplete ? '1' : '0',
    formatPhone(telefones[0]),
    cadastro,
    complement,
    cep,
    mae,
    sexo
  ]);
});

const total = rows.length;
const payload = `'use strict';

/* ============================================================
   Base real de teste — ${total} cadastros importados do SISS local
   Gerada por tools/importar-base-real.js com a mesma união de
   relatórios usada no Cadastro Clínico e no Acompanha Digital.

   ATENÇÃO: contém dados pessoais reais. Uso local, restrito ao
   teste. Não publicar, não versionar e não incluir no MSIX.
   Nenhum cadastro foi inventado. Óbitos foram excluídos.
   ============================================================ */

var LARGE_BASE_META = {
  total: ${total},
  generatedAt: '${new Date().toISOString().slice(0, 10)}',
  source: 'Base local do SISS (relatórios de cadastro, saúde e cidadão unidos por CNS, CPF e nome + nascimento)',
  real: true,
  obitosExcluidos: ${excludedObito},
  semEndereco: ${withoutAddress},
  incompletos: ${incompleteCount},
  note: 'Cadastros reais importados dos relatórios do SISS. Arquivo local de teste; não acompanha o pacote.'
};

var LARGE_PATIENTS_COMPACT = ${JSON.stringify(rows)};

function expandLargePatients() {
  const result = new Array(LARGE_PATIENTS_COMPACT.length);
  for (let index = 0; index < LARGE_PATIENTS_COMPACT.length; index += 1) {
    const row = LARGE_PATIENTS_COMPACT[index];
    const [name, birth, cns, cpf, street, number, neighborhood, team, microarea, flagsText, incomplete, phone, cadastro, complement, cep, mae, sexRaw] = row;
    const sexText = String(sexRaw == null ? '' : sexRaw).normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().trim().replace(/\\.$/, '');
    const sex = ['m', 'masc', 'masculino'].includes(sexText) ? 'M' : ['f', 'fem', 'feminino'].includes(sexText) ? 'F' : '';
    const flags = flagsText ? flagsText.split('|') : [];
    const conditions = [];
    const tags = [];
    if (flags.includes('Gestante')) { tags.push(['Gestante', 'clay']); conditions.push('gestante'); }
    if (flags.includes('Domiciliado') || flags.includes('Acamado')) conditions.push('domiciliado');
    if (flags.includes('Acamado')) tags.push(['Acamado', 'purple']);
    else if (flags.includes('Domiciliado')) tags.push(['Domiciliado', 'blue']);
    if (flags.includes('Hipertensão')) tags.push(['Hipertensão', 'red']);
    if (flags.includes('Diabetes')) tags.push(['Diabetes', 'amber']);
    if (flags.includes('Doença cardíaca')) tags.push(['Doença cardíaca', 'clay']);
    if (flags.includes('Doença respiratória')) tags.push(['Doença respiratória', 'blue']);
    if (flags.includes('Doença renal')) tags.push(['Doença renal', 'amber']);
    if (flags.includes('Câncer')) tags.push(['Câncer', 'purple']);
    if (flags.includes('AVC') || flags.includes('Infarto')) tags.push(['Evento cardiovascular', 'red']);
    if (flags.includes('Tuberculose')) tags.push(['Tuberculose', 'amber']);
    if (flags.includes('Hanseníase')) tags.push(['Hanseníase', 'purple']);
    if (flags.includes('Saúde mental')) tags.push(['Saúde mental', 'purple']);
    if (flags.includes('Tabagista')) tags.push(['Tabagista', 'clay']);
    if (flags.includes('Uso de álcool')) tags.push(['Uso de álcool', 'amber']);
    if (flags.includes('Uso de drogas')) tags.push(['Uso de drogas', 'purple']);
    if (flags.includes('Criança')) tags.push(['Criança', 'amber']);
    if (flags.some(item => ['Hipertensão', 'Diabetes', 'Doença cardíaca', 'Doença respiratória', 'Doença renal', 'Câncer', 'AVC', 'Infarto', 'Tuberculose', 'Hanseníase'].includes(item))) conditions.push('cronico');
    if (flags.includes('Saúde mental')) conditions.push('mental');
    if (flags.includes('Criança')) conditions.push('infantil');
    if (!tags.length) tags.push(['Cadastro ativo', 'gray']);
    const chronic = conditions.includes('cronico');
    const risk = conditions.includes('domiciliado') || conditions.includes('gestante') ? 'Alto' : chronic ? 'Médio' : 'Baixo';
    const fullAddress = [street, number, complement].filter(Boolean).join(', ');
    const alerts = [];
    if (incomplete === '1') alerts.push({ tone: 'warning', icon: 'alert-triangle', title: 'Cadastro incompleto no SISS', detail: 'Confira identificação, endereço ou vínculo de equipe antes de usar a ficha.' });
    if (!phone) alerts.push({ tone: 'info', icon: 'message', title: 'Sem telefone no cadastro', detail: 'A comunicação depende do número atualizado em Contas e canais.' });
    result[index] = {
      id: 'pr' + (index + 1),
      cadastro: cadastro || cns.replace(/\\s/g, ''),
      name,
      cpf,
      cns,
      birth,
      sex,
      sexo: sex,
      phone,
      phone2: '',
      mae: mae || '',
      address: fullAddress || 'Endereço não informado',
      neighborhood,
      city: 'Jundiaí — SP',
      team,
      microarea,
      tags,
      conditions,
      incomplete: incomplete === '1',
      lastVisit: '',
      nextVisit: '',
      risk,
      summary: (tags.map(tag => tag[0]).join(', ') || 'Cadastro ativo') + '. Cadastro real importado dos relatórios do SISS. O histórico de visitas e consultas aparece quando a agenda e o Acompanhamento de Consultas forem sincronizados.',
      alerts,
      programs: [{ name: conditions.includes('gestante') ? 'Pré-natal' : conditions.includes('domiciliado') ? 'Visita em Dia' : conditions.includes('infantil') ? 'Puericultura' : 'Acompanhamento', detail: 'Base real do SISS', progress: 50, tone: 'green', icon: 'activity' }],
      history: [],
      household: [],
      notesList: []
    };
  }
  return result;
}
`;

fs.writeFileSync(output, payload, { encoding: 'utf8' });
const bytes = fs.statSync(output).size;
console.log(`OK ${output}`);
console.log(`Cadastros reais unidos: ${total}`);
console.log(`Óbitos excluídos: ${excludedObito}`);
console.log(`Sem endereço: ${withoutAddress}`);
console.log(`Incompletos: ${incompleteCount}`);
console.log(`Arquivo: ${(bytes / 1024 / 1024).toFixed(2)} MB`);
