'use strict';

/*
 * Gera docs/app/ a partir de prototipo/, que é a versão web pública.
 * A base real do SISS NUNCA é copiada: no lugar dela vai um stub vazio.
 * Uso: node tools/gerar-docs-app.js
 */

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const source = path.join(root, 'prototipo');
const target = path.join(root, 'docs', 'app');

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    if (entry.name === '.DS_Store' || entry.name === 'Thumbs.db') continue;
    const src = path.join(from, entry.name);
    const dst = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(src, dst);
    else if (!['data-people-large.js', 'data-agenda-siss.js', 'data-agenda-profissionais.js', 'data-territory-default.js'].includes(entry.name)) fs.copyFileSync(src, dst);
  }
}

fs.rmSync(target, { recursive: true, force: true });
copyDir(source, target);

/* O rodapé do app publicado mostra a mesma versão do pacote mais recente. */
const buildScript = fs.readFileSync(path.join(root, 'MSIX', 'Build-MSIX.ps1'), 'utf8');
const versionMatch = buildScript.match(/\$appVersion\s*=\s*'([0-9.]+)'/);
const version = versionMatch ? versionMatch[1] : '';
if (version) {
  const indexPath = path.join(target, 'index.html');
  const html = fs.readFileSync(indexPath, 'utf8')
    .replace(/(id="app-version">Vers[^<]*?)[0-9]+(?:\.[0-9]+){2,3}/, `$1${version}`);
  fs.writeFileSync(indexPath, html, 'utf8');
}

const stub = `'use strict';
/* Versao web publica: a base real do SISS fica apenas no computador da equipe. */
var LARGE_BASE_META = (typeof LARGE_BASE_META !== 'undefined' && LARGE_BASE_META && LARGE_BASE_META.total > 0)
  ? LARGE_BASE_META
  : { total: 0, real: false, note: 'Base real fora da versao publica.' };
var LARGE_PATIENTS_COMPACT = (typeof LARGE_PATIENTS_COMPACT !== 'undefined' && Array.isArray(LARGE_PATIENTS_COMPACT))
  ? LARGE_PATIENTS_COMPACT
  : [];
`;
fs.writeFileSync(path.join(target, 'js', 'data-people-large.js'), stub, 'utf8');

const agendaStub = `'use strict';
/* Versao web publica: a previa local das agendas reais fica fora do site. */
const SISS_AGENDA_EVENTS = [];
`;
fs.writeFileSync(path.join(target, 'js', 'data-agenda-siss.js'), agendaStub, 'utf8');

const prosStub = `'use strict';
/* Versao web publica: a lista real de quem tem agenda no SissOnline fica fora
   do site. A descoberta acontece no computador da equipe. */
const SISS_AGENDA_PROFESSIONALS = [];
const SISS_AGENDA_META = null;
`;
fs.writeFileSync(path.join(target, 'js', 'data-agenda-profissionais.js'), prosStub, 'utf8');

const territoryStub = `'use strict';
/* Versao web publica: o territorio real da equipe fica apenas no computador. */
const DEFAULT_TERRITORY = { meta: { importedAt: '', source: '', rows: 0 }, rows: [] };
`;
fs.writeFileSync(path.join(target, 'js', 'data-territory-default.js'), territoryStub, 'utf8');

console.log('docs/app gerado a partir de prototipo/, sem a base real.');
