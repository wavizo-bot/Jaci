'use strict';

/*
  Gera o arquivo público da equipe/território a partir do território local.

  Só entram nomes de profissionais (já públicos no Portal da Transparência),
  áreas, microáreas, faixas de casas, ruas e CEP. Nada de pacientes.

  Uso:
    node tools/gerar-territorio-publico.js
*/

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..', 'prototipo', 'js');
const context = {
  console,
  Date,
  JSON,
  Math,
  TextDecoder,
  Uint8Array,
  localStorage: { getItem: () => null, setItem: () => {} },
  document: { addEventListener: () => {} },
  window: { addEventListener: () => {} },
  navigator: {},
  state: {},
  location: { search: '' }
};
vm.createContext(context);
['core.js', 'data-territory.js', 'data-territory-default.js'].forEach(file => {
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
});

const rows = vm.runInContext(`
  const list = DEFAULT_TERRITORY.rows.map((row, index) => territoryNormalizeRow(row, index));
  const aliases = streetAliases();
  list.forEach(row => {
    const alias = aliases.find(item => {
      const targets = String(item.from || '').split(',').map(normalizeStreetBase).filter(Boolean);
      const base = normalizeStreetBase(row.street);
      if (!targets.includes(base)) return false;
      const max = item.max ? Number(item.max) : null;
      const number = Number(row.from || row.to || 0);
      return !max || !number || number <= max;
    });
    if (alias) {
      row.street = String(alias.to || '').toUpperCase();
      row.streetKey = territoryStreetKey(row.street, Number(row.from || row.to || 0));
    }
  });
  list;
`, context);

/* Junta faixas idênticas depois da padronização (ex.: Rua 8 e Rua Oito). */
const merged = [];
const seen = new Map();
rows.forEach(row => {
  const key = [row.area, row.microarea, row.from, row.to, row.streetKey, row.side].join('|');
  if (seen.has(key)) return;
  seen.set(key, true);
  merged.push(row);
});

const head = ['Flor', 'Cor', 'Cor Hex', 'Cor do texto para contraste', 'ENFERMEIRA', 'MÉDICA', 'ACS', 'Microárea', '>', '<', 'RUA, AVENIDA ou ESTRADA', 'CEP', 'OBS'];
const quote = value => `"${String(value ?? '').replace(/"/g, '""')}"`;
const lines = [head.map(quote).join(';')].concat(merged.map(row => [
  row.area,
  row.color,
  row.colorHex,
  row.textColor,
  row.nurse,
  row.doctor,
  row.chw,
  row.microarea,
  row.from,
  row.to,
  row.street,
  row.cep,
  row.side === 'impar' ? 'IMPARES' : row.side === 'par' ? 'PARES' : ''
].map(quote).join(';')));

const outDir = path.join(__dirname, '..', 'territorio-publico');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'equipes.csv'), lines.join('\r\n'), 'utf8');
fs.writeFileSync(path.join(outDir, 'LEIA-ME.md'), `# Território da Clínica da Família II Almerinda Chaves Varjão

Arquivo público usado pelo Jaci quando o estabelecimento selecionado no PEC é
**CLINICA DA FAMILIA II ALMERINDA CHAVES VARJAO**.

Contém apenas nomes de profissionais (já públicos no Portal da Transparência),
áreas, microáreas, faixas de casas, ruas e CEP. Não contém dados de pacientes.

Colunas: Flor (área), Cor, Cor Hex, Cor do texto, ENFERMEIRA, MÉDICA, ACS,
Microárea, > (casa inicial), < (casa final), Rua, CEP, OBS (ÍMPARES/PARES).

Atualizado em ${new Date().toLocaleString('pt-BR')}.
`, 'utf8');

console.log(`Arquivo público gerado: ${merged.length} linhas (${rows.length} antes da padronização).`);
console.log(path.join(outDir, 'equipes.csv'));
