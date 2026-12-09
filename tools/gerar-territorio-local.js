'use strict';

/*
  Gera o território padrão deste computador a partir da planilha da equipe.

  O arquivo gerado (prototipo/js/data-territory-default.js) contém dados
  reais de servidores e ruas: fica no .gitignore, não entra no docs/app e
  não acompanha o MSIX. Serve para o Jaci abrir já com o território da
  unidade, sem precisar importar a planilha a cada nova origem do navegador.

  Uso:
    node tools/gerar-territorio-local.js ["caminho\equipes2.csv"]
  Sem argumento, usa a planilha da pasta BASE do usuário.
*/

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const fallback = fs.existsSync('C:\\APPS\\Banco de dados\\equipes-completas.csv')
  ? 'C:\\APPS\\Banco de dados\\equipes-completas.csv'
  : 'C:\\Users\\Maycon\\Downloads\\Dados varios formatos\\BASE\\equipes2.csv';
const source = process.argv[2] || fallback;
if (!fs.existsSync(source)) {
  console.error('Planilha não encontrada: ' + source);
  process.exit(1);
}

const root = path.join(__dirname, '..', 'prototipo', 'js');
const context = {
  console,
  Date,
  JSON,
  Math,
  TextDecoder,
  Uint8Array,
  state: { streetAliases: [] },
  localStorage: { getItem: () => null, setItem: () => {} },
  document: { addEventListener: () => {} },
  window: { addEventListener: () => {} },
  navigator: {}
};
vm.createContext(context);
['core.js', 'data-territory.js'].forEach(file => {
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
});

const csv = fs.readFileSync(source, 'utf8');
const rows = vm.runInContext(`parseTerritoryText(${JSON.stringify(csv)}, ${JSON.stringify(path.basename(source))})`, context);
if (!rows.length) {
  console.error('Nenhuma linha de território reconhecida em ' + source);
  process.exit(1);
}

const areas = [...new Set(rows.map(row => row.area))];
const payload = {
  meta: {
    importedAt: new Date().toLocaleString('pt-BR'),
    source: path.basename(source),
    rows: rows.length
  },
  rows
};

const output = path.join(root, 'data-territory-default.js');
const body = `'use strict';\n\n/* Gerado por tools/gerar-territorio-local.js a partir de ${path.basename(source)}.\n   Dados reais da equipe: arquivo local, fora do Git, do docs/app e do MSIX. */\nconst DEFAULT_TERRITORY = ${JSON.stringify(payload, null, 1)};\n`;
fs.writeFileSync(output, body, 'utf8');

console.log(`Território padrão gerado: ${rows.length} linhas, ${areas.length} áreas (${areas.join(', ')})`);
console.log(output);
