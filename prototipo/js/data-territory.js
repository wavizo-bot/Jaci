'use strict';

/* ============================================================
   Território real da unidade
   ============================================================
   As áreas do Jaci vêm da planilha da equipe (flor, cor, enfermeira,
   médica, ACS, microárea, faixa de casas, rua e CEP), não dos nomes
   de equipe do SISS. O arquivo é importado e editado no próprio
   computador; nada é publicado nem acompanha o instalador.
   ============================================================ */

const TERRITORY_KEY = 'jaci-territorio-v1';
const TERRITORY = [];
let TERRITORY_META = { importedAt: '', source: '', rows: 0 };

/* Endereços legados do SISS que já são a mesma rua. A lista é editável no
   Jaci (Território → Padronização de ruas) e vale para a planilha e para os
   cadastros. Ruas sem acento ou com o tipo do logradouro na frente são a
   mesma rua. */
const DEFAULT_STREET_ALIASES = [
  { id: 'al-1', from: '8, oito, rua 8, rua oito', to: 'DARIO BOCCHINO', note: 'Rua 8 / Rua Oito / 8 / Oito' },
  { id: 'al-2', from: 'agusta teixeira rodrigues, augusta teixeira rodrigues', to: 'DARIO BOCCHINO', max: '4080', note: 'Da Augusta Teixeira Rodrigues até o número 4080' },
  { id: 'al-3', from: 'estrada municipal do varjao, do varjao, varjao', to: 'VARJAO', note: 'Estrada Municipal do Varjão / Do Varjão' }
];

function streetAliases() {
  return Array.isArray(state.streetAliases) && state.streetAliases.length
    ? state.streetAliases
    : DEFAULT_STREET_ALIASES.map(item => ({ ...item }));
}
function normalizeStreetBase(value) {
  const tipo = ['rua', 'r', 'avenida', 'av', 'aven', 'estrada', 'est', 'municipal', 'travessa', 'tv', 'alameda', 'al', 'praca', 'pca', 'beco', 'viela', 'rodovia', 'rod', 'via', 'caminho', 'servidao', 'serv'];
  const parts = normalize(value).replace(/[.,;]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  while (parts.length > 1 && tipo.includes(parts[0])) parts.shift();
  return parts.join(' ');
}
function streetAliasFor(value, number = 0) {
  const base = normalizeStreetBase(value);
  if (!base) return null;
  for (const alias of streetAliases()) {
    const targets = String(alias.from || '').split(',').map(item => normalizeStreetBase(item)).filter(Boolean);
    if (!targets.includes(base)) continue;
    const max = alias.max ? Number(alias.max) : null;
    if (max && number && number > max) continue;
    return alias;
  }
  return null;
}
function streetDisplayName(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const allUpper = raw === raw.toUpperCase();
  const allLower = raw === raw.toLowerCase();
  if (!allUpper && !allLower) return raw;
  const conectivos = ['de', 'da', 'do', 'das', 'dos', 'e'];
  return raw.toLowerCase().split(/\s+/).map((word, index) =>
    (index > 0 && conectivos.includes(word)) ? word : word.charAt(0).toUpperCase() + word.slice(1)
  ).join(' ');
}
function territoryCanonicalStreet(key, number = 0) {
  const base = normalizeStreetBase(key);
  if (!base) return base;
  const alias = streetAliasFor(key, number);
  if (!alias) return base;
  return normalizeStreetBase(alias.to) || base;
}
function territoryStreetKey(value, number = 0) {
  return territoryCanonicalStreet(value, number);
}
/* Nome exibido na tela: usa o nome atual da regra de padronização
   quando a rua antiga do SISS foi unificada (ex.: Augusta Teixeira
   Rodrigues / Rua 8 / Rua Oito viram Dario Bocchino). */
function territoryStreetLabel(value, number = 0) {
  const raw = String(value || '').trim();
  const base = normalizeStreetBase(raw);
  if (!base) return raw;
  const alias = streetAliasFor(raw, number);
  if (!alias) return raw;
  const target = normalizeStreetBase(alias.to);
  /* Se a grafia do SISS já é a mesma do nome atual, preserva acentos
     e caixa originais (ex.: Varjão). */
  if (!target || target === base) return raw;
  return streetDisplayName(alias.to) || raw;
}
function territoryHex(value, fallback = '#c8a2c8') {
  const text = String(value || '').trim();
  return /^#[0-9a-f]{6}$/i.test(text) ? text.toLowerCase() : fallback;
}
function territoryTextColor(hex) {
  const value = territoryHex(hex, '#c8a2c8').slice(1);
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#000000' : '#ffffff';
}
function territoryCount() {
  return TERRITORY.length;
}
function territoryAreas() {
  return [...new Set(TERRITORY.map(row => row.area).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}
function isTerritoryArea(value) {
  const text = String(value || '').trim();
  return Boolean(text) && TERRITORY.some(row => row.area === text);
}
function territoryMicroareas() {
  return [...new Set(TERRITORY.map(row => String(row.microarea || '').trim()).filter(value => value && value !== '00' && value !== '—'))].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
}
function territoryStreetCount() {
  return new Set(TERRITORY.map(row => row.streetKey).filter(Boolean)).size;
}
/* Área que mais aparece na base. Usada para substituir os nomes de equipe
   do SISS nas telas; sem território importado, não há área para mostrar. */
function territoryDominantArea() {
  if (!TERRITORY.length || typeof PATIENTS === 'undefined') return '';
  const counts = new Map();
  PATIENTS.forEach(patient => {
    const area = String(patient.territoryArea || '').trim();
    if (!area) return;
    counts.set(area, (counts.get(area) || 0) + 1);
  });
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
}

/* ---------- Persistência local ---------- */

/* Impressão digital da planilha: muda quando área, microárea, ACS, rua,
   faixa ou CEP mudam. Serve para uma correção da planilha chegar aos
   computadores que já tinham a versão anterior guardada. */
function territoryFingerprint(rows) {
  const texto = (rows || []).map(row => [
    row.area, row.microarea, row.chw, row.streetKey, row.from, row.to, row.cep, row.side
  ].join('|')).join(';');
  let hash = 5381;
  for (let index = 0; index < texto.length; index += 1) {
    hash = ((hash * 33) ^ texto.charCodeAt(index)) >>> 0;
  }
  return hash.toString(36);
}

function loadTerritory() {
  const emptyBase = /(?:^|[?&])base=vazia(?:&|$)/.test(location.search);
  const temPadrao = !emptyBase
    && typeof DEFAULT_TERRITORY !== 'undefined'
    && DEFAULT_TERRITORY
    && Array.isArray(DEFAULT_TERRITORY.rows)
    && DEFAULT_TERRITORY.rows.length > 0;
  const fingerprint = temPadrao ? territoryFingerprint(DEFAULT_TERRITORY.rows) : '';
  try {
    const saved = JSON.parse(localStorage.getItem(TERRITORY_KEY) || 'null');
    if (saved && Array.isArray(saved.rows)) {
      /* Planilha importada de um arquivo próprio é preservada. Cópias
         automáticas (planilha padrão ou arquivo público) são substituídas
         quando o Jaci traz uma versão corrigida. */
      const fonte = String((saved.meta && saved.meta.source) || '');
      const automatica = /equipes(?:-completas)?(?:2)?\.csv|padr(?:ã|a)o deste computador|p[uú]blico|github/i.test(fonte);
      const desatualizada = Boolean(automatica && fingerprint && saved.meta.version !== fingerprint);
      if (!desatualizada) {
        TERRITORY.length = 0;
        saved.rows.forEach((row, index) => TERRITORY.push(territoryNormalizeRow(row, index)));
        TERRITORY_META = saved.meta && typeof saved.meta === 'object'
          ? { importedAt: saved.meta.importedAt || '', source: saved.meta.source || '', rows: TERRITORY.length, version: saved.meta.version || '' }
          : { importedAt: '', source: '', rows: TERRITORY.length, version: '' };
        return;
      }
    }
  } catch (error) {
    /* território local é opcional */
  }
  /* Sem território salvo neste navegador, usa a planilha da equipe gerada
     para este computador. Assim o Jaci abre pronto, sem reimportar a cada
     nova origem. O pacote público não traz esse arquivo. */
  if (!temPadrao) return;
  TERRITORY.length = 0;
  DEFAULT_TERRITORY.rows.forEach((row, index) => TERRITORY.push(territoryNormalizeRow(row, index)));
  const meta = DEFAULT_TERRITORY.meta || {};
  TERRITORY_META = {
    importedAt: meta.importedAt || '',
    source: (meta.source || 'planilha da equipe') + ' (padrão deste computador)',
    rows: TERRITORY.length,
    version: fingerprint
  };
  /* Guarda a versão nova para a próxima abertura não refazer o trabalho.
     Sem isso, uma cópia antiga continuaria vencendo a planilha corrigida. */
  if (typeof saveTerritory === 'function') saveTerritory();
}
function saveTerritory() {
  TERRITORY_META.rows = TERRITORY.length;
  if (!TERRITORY_META.version) TERRITORY_META.version = territoryFingerprint(TERRITORY);
  try {
    localStorage.setItem(TERRITORY_KEY, JSON.stringify({ meta: TERRITORY_META, rows: TERRITORY }));
  } catch (error) {
    toast('Não foi possível guardar o território neste computador.', 'error');
  }
}
function territorySide(value) {
  const text = normalize(value);
  if (!text) return '';
  if (text.includes('impar')) return 'impar';
  if (/^par(es)?\b/.test(text)) return 'par';
  return '';
}
function territoryNormalizeRow(row, index = 0) {
  const area = String(row.area || '').trim();
  const street = String(row.street || '').trim();
  const colorHex = territoryHex(row.colorHex);
  /* Faixas como "!2960!3028" viram início 2960 e fim 3028. */
  const fromNumbers = String(row.from ?? '').match(/\d+/g) || [];
  const toNumbers = String(row.to ?? '').match(/\d+/g) || [];
  const number = Number(fromNumbers[0] || toNumbers[0] || 0);
  return {
    id: row.id || `tr${Date.now().toString(36)}${index}`,
    area,
    color: String(row.color || '').trim(),
    colorHex,
    textColor: territoryHex(row.textColor, territoryTextColor(colorHex)),
    nurse: String(row.nurse || '').trim(),
    doctor: String(row.doctor || '').trim(),
    chw: String(row.chw || '').trim(),
    microarea: String(row.microarea || '').trim(),
    from: String(row.from ?? '').replace(/\D/g, ''),
    to: String(row.to ?? '').replace(/\D/g, ''),
    street,
    streetKey: territoryStreetKey(street, number),
    side: territorySide(row.side ?? row.obs),
    obs: String(row.obs || '').trim(),
    cep: String(row.cep || '').replace(/\D/g, '')
  };
}

/* O território diz em qual área, papel e microárea a pessoa trabalha quando
   o nome dela está na planilha da equipe (ACS, enfermeira ou médica).
   O nome é comparado inteiro (sem acento, sem diferença de maiúsculas) para
   não dar área/microárea a xará. Só aceita primeiro nome quando a planilha
   guarda apenas o primeiro nome, de forma única, e ele não é o começo de
   nenhum outro nome completo da planilha. */
function territoryAssignmentFor(name) {
  const wanted = normalize(String(name || '').replace(/\s+/g, ' ').trim());
  if (!wanted || typeof TERRITORY === 'undefined' || !Array.isArray(TERRITORY) || !TERRITORY.length) return null;
  const roles = [
    ['chw', 'chw'],
    ['nurse', 'nurse'],
    ['doctor', 'doctor']
  ];
  const exact = [];
  const single = [];
  TERRITORY.forEach(row => {
    roles.forEach(([field, role]) => {
      const stored = normalize(String(row[field] || '').replace(/\s+/g, ' ').trim());
      if (!stored) return;
      if (stored === wanted) {
        exact.push({ row, role });
        return;
      }
      if (/\s/.test(stored) || !/\s/.test(wanted)) return;
      if (stored !== wanted.split(/\s+/)[0]) return;
      single.push({ row, role, stored });
    });
  });
  let matches = exact;
  if (!matches.length && single.length) {
    const firstName = wanted.split(/\s+/)[0];
    const ambiguo = TERRITORY.some(row => [row.chw, row.nurse, row.doctor].some(value => {
      const stored = normalize(String(value || '').replace(/\s+/g, ' ').trim());
      if (!stored || stored === firstName) return false;
      return stored.split(/\s+/)[0] === firstName;
    }));
    if (!ambiguo) {
      const unico = single.every(item => item.stored === single[0].stored);
      if (unico) matches = single;
    }
  }
  if (!matches.length) return null;
  const areas = new Set(matches.map(item => String(item.row.area || '').trim()).filter(Boolean));
  if (areas.size !== 1) return null;
  const foundRoles = [...new Set(matches.map(item => item.role))];
  if (foundRoles.length !== 1) return null;
  const role = foundRoles[0];
  const area = [...areas][0];
  if (!area) return null;
  let microarea = '';
  if (role === 'chw') {
    const micros = [...new Set(matches
      .filter(item => item.role === 'chw')
      .map(item => String(item.row.microarea || '').trim())
      .filter(Boolean))];
    if (micros.length === 1) microarea = micros[0];
  }
  return { area, microarea, role };
}

function territoryPrettyName(value) {
  return String(value || '').trim().toLowerCase()
    .replace(/(^|\s)([a-zà-ÿ])/g, (match, space, letter) => space + letter.toUpperCase())
    .replace(/\b(De|Da|Do|Das|Dos|E)\b/g, word => word.toLowerCase());
}

/* Profissionais responsáveis pela área (enfermeira e médica) conforme a
   planilha do território. Devolve a lista vazia sem planilha ou sem linha
   para a área: nada de inventar equipe de outra área. */
function territoryAreaProfessionals(area) {
  const wanted = normalize(area);
  if (!wanted || typeof TERRITORY === 'undefined' || !Array.isArray(TERRITORY) || !TERRITORY.length) return [];
  const rows = TERRITORY.filter(row => normalize(row.area) === wanted);
  if (!rows.length) return [];
  const out = [];
  const seen = new Set();
  const add = (name, role, kind) => {
    const clean = territoryPrettyName(name);
    const key = normalize(clean);
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push({ name: clean, role, kind, area: rows[0].area });
  };
  rows.forEach(row => {
    add(row.nurse, 'Enfermeira', 'nurse');
    add(row.doctor, 'Médica', 'doctor');
  });
  return out;
}

/* A identidade local não inventa área nem microárea: quando o nome não está
   na planilha do território, fica sem vínculo (e sem microárea residual). */
function syncTeamWithTerritory() {
  if (!TERRITORY.length || typeof TEAM === 'undefined' || !TEAM.length) return;
  const areas = new Set(TERRITORY.map(row => row.area).filter(Boolean));
  const micros = new Set(TERRITORY.map(row => String(row.microarea || '').trim()).filter(Boolean));
  const me = typeof currentProfessional === 'function' ? currentProfessional() : TEAM[0];
  if (!me) return;
  const identidade = typeof state !== 'undefined' && state ? state.identity : null;
  if (identidade && identidade.source === 'visitor') {
    me.team = '';
    me.microarea = '';
    identidade.team = '';
    identidade.microarea = '';
    if (state.integrations && state.integrations.sissauto) {
      state.integrations.sissauto.microarea = '';
    }
    rebuildTeamFromTerritory(me);
    if (typeof agendaSanitizeProfessionals === 'function') agendaSanitizeProfessionals();
    return;
  }
  /* Sem nome na planilha, a identidade fica sem área nem microárea — o Jaci
     não sorteia a área mais comum nem herda uma microárea antiga/default.
     Um perfil salvo manualmente pode manter a área digitada (se existir na
     planilha), mas microárea só vem da planilha. */
  const assignment = territoryAssignmentFor(me.name);
  const mesmaIdentidade = identidade && identidade.source !== 'visitor' && normalize(identidade.name) === normalize(me.name);
  if (assignment) {
    me.team = assignment.area;
    /* Sem microárea única na planilha (por exemplo enfermeira/médica que
       atende a área inteira), limpa a microárea antiga em vez de manter uma
       marcação fantasma. A microárea real do ACS continua sendo preservada. */
    me.microarea = assignment.microarea || '';
  } else {
    const manual = mesmaIdentidade && identidade.source === 'manual';
    me.microarea = '';
    if (!manual) me.team = '';
  }
  if (!areas.has(String(me.team || '').trim())) me.team = '';
  if (hasMicroarea(me) && !micros.has(String(me.microarea).trim())) me.microarea = '';
  if (!me.team) me.microarea = '';
  /* A identidade salva nas preferências também acompanha a planilha.
     Sem isso, a ficha do perfil continuava mostrando a microárea antiga
     (12) enquanto a agenda e os filtros já usavam a corrigida (06), ou
     mantinha uma microárea 06 fantasma para quem não está na planilha. */
  if (mesmaIdentidade) {
    identidade.team = assignment || identidade.source === 'manual' ? me.team : '';
    identidade.microarea = me.microarea || '';
    if (state.integrations && state.integrations.sissauto) {
      state.integrations.sissauto.microarea = identidade.microarea;
    }
    if (typeof savePrefs === 'function') savePrefs();
  }
  /* Com a base real, a equipe do Jaci é a equipe do território: nomes que
     existem na planilha, sem profissionais de demonstração. */
  rebuildTeamFromTerritory(me);
  if (typeof agendaSanitizeProfessionals === 'function') agendaSanitizeProfessionals();
}

function rebuildTeamFromTerritory(me) {
  if (!TERRITORY.length || typeof TEAM === 'undefined') return;
  const keep = me && TEAM.includes(me) ? me : TEAM[0];
  const byName = new Map();
  const microByName = new Map();
  if (keep) byName.set(String(keep.name || '').trim().toLowerCase(), keep);
  const tones = ['green', 'clay', 'amber', 'blue', 'purple', 'sage'];
  const prettyName = typeof territoryPrettyName === 'function'
    ? territoryPrettyName
    : value => String(value || '').trim();
  const meFirst = keep ? String(keep.name || '').trim().split(/\s+/)[0].toLowerCase() : '';
  const add = (name, role, short, agenda, area, microarea) => {
    const clean = prettyName(name);
    if (!clean) return;
    /* A planilha às vezes repete o profissional atual só com o primeiro nome. */
    if (meFirst && clean.split(/\s+/)[0].toLowerCase() === meFirst) return;
    const key = clean.toLowerCase();
    if (microarea) {
      if (!microByName.has(key)) microByName.set(key, new Set());
      microByName.get(key).add(String(microarea).trim());
    }
    if (byName.has(key)) {
      const found = byName.get(key);
      if (found !== keep && area && !found.team) found.team = area;
      return;
    }
    const member = {
      id: `tr-${byName.size + 1}`,
      name: clean,
      role,
      short,
      team: area || '',
      microarea: '',
      agenda,
      tone: tones[byName.size % tones.length]
    };
    byName.set(key, member);
  };
  TERRITORY.forEach(row => {
    const micro = String(row.microarea || '').trim();
    add(row.chw, 'Agente comunitário de saúde', 'ACS', false, row.area, micro);
    add(row.nurse, 'Enfermeira da equipe', 'Enfermeira', true, row.area, '');
    add(row.doctor, 'Médico da família', 'Médico', true, row.area, '');
  });
  const list = [...byName.values()];
  /* A microárea só entra quando a planilha aponta uma única para o nome.
     Antes valia a primeira linha do arquivo, o que fazia a ficha mostrar
     uma microárea e o restante do Jaci trabalhar com outra. */
  list.forEach(member => {
    const micros = microByName.get(String(member.name || '').trim().toLowerCase());
    if (micros && micros.size === 1) member.microarea = [...micros][0];
    else if (member !== keep) member.microarea = '';
  });
  TEAM.length = 0;
  list.forEach(member => TEAM.push(member));
}

/* ---------- Leitura do arquivo da equipe ---------- */

function territorySplitLine(line, delimiter) {
  if (line.indexOf('"') === -1) return line.split(delimiter).map(item => item.trim());
  const cells = [];
  let current = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') { current += '"'; index += 1; }
      else quoted = !quoted;
    } else if (char === delimiter && !quoted) {
      cells.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  cells.push(current.trim());
  return cells;
}
function territoryDelimiter(header) {
  const tabs = (header.match(/\t/g) || []).length;
  const semis = (header.match(/;/g) || []).length;
  const commas = (header.match(/,/g) || []).length;
  if (tabs >= semis && tabs >= commas && tabs > 0) return '\t';
  if (semis >= commas && semis > 0) return ';';
  return ',';
}
function territoryDecode(buffer) {
  const bytes = new Uint8Array(buffer);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '');
  } catch (error) {
    return new TextDecoder('windows-1252').decode(bytes).replace(/^\uFEFF/, '');
  }
}
function territoryColumn(head, matcher) {
  return head.findIndex(cell => matcher(normalize(cell)));
}
function parseTerritoryText(text, fileName) {
  const bruto = String(text).split(/\r?\n/);
  /* Algumas planilhas trazem quebra de linha dentro de uma célula entre
     aspas (ex.: nome de rua). Junta a continuação em vez de criar uma
     linha órfã, que perderia a área e a faixa de casas. */
  const lines = [];
  bruto.forEach(line => {
    if (lines.length && ((lines[lines.length - 1].match(/"/g) || []).length % 2 === 1)) {
      lines[lines.length - 1] += ' ' + line;
      return;
    }
    if (line.trim().length) lines.push(line);
  });
  if (lines.length < 2) return [];
  const delimiter = territoryDelimiter(lines[0]);
  const head = territorySplitLine(lines[0], delimiter);
  const keys = head.map(normalize);
  const col = {
    area: keys.findIndex(key => key === 'flor' || key === 'area' || key === 'equipe'),
    color: keys.findIndex((key, index) => key === 'cor' && !keys[index + 1]?.includes('hex') && !key.includes('texto')),
    colorHex: keys.findIndex(key => key.includes('hex')),
    textColor: keys.findIndex(key => key.includes('texto') && key.includes('cor')),
    nurse: keys.findIndex(key => key.includes('enfermeir')),
    doctor: keys.findIndex(key => key.includes('medic')),
    chw: keys.findIndex(key => key === 'acs' || key === 'assistente' || key.includes('agente')),
    microarea: keys.findIndex(key => key.includes('micro')),
    from: keys.findIndex(key => key === '>' || key === 'menor' || key === 'inicio' || key === 'de'),
    to: keys.findIndex(key => key === '<' || key === 'maior' || key === 'fim' || key === 'ate'),
    street: keys.findIndex(key => key.includes('rua') || key.includes('logradouro') || key.includes('endereco')),
    cep: keys.findIndex(key => key.includes('cep')),
    obs: keys.findIndex(key => key === 'obs' || key === 'lado' || key.includes('impar') || key.includes('par'))
  };
  /* Planilhas sem cabeçalho reconhecível: detecta a ordem da planilha da equipe. */
  if (col.area < 0) col.area = 0;
  const sheetOrder = col.nurse < 0 && keys.length >= 10 && (col.colorHex === 1 || /^#?[0-9a-f]{6}$/i.test((lines[1] || '').split(delimiter)[1] || ''));
  if (sheetOrder) {
    /* Ordem da planilha da equipe: área, cor, enfermeira, médica, ACS,
       faixa de casas (de/até), rua, microárea e CEP. */
    col.colorHex = 1;
    col.nurse = 2;
    col.doctor = 3;
    col.chw = 4;
    col.from = 5;
    col.to = 6;
    col.street = 7;
    col.microarea = 8;
    col.cep = 9;
  } else {
    if (col.nurse < 0) col.nurse = 4;
    if (col.doctor < 0) col.doctor = 5;
    if (col.chw < 0) col.chw = 6;
    if (col.from < 0) col.from = 7;
    if (col.to < 0) col.to = 8;
    if (col.street < 0) col.street = 9;
    if (col.cep < 0 && head.length > 10) col.cep = head.length - 1;
  }
  const pick = (row, index) => (index >= 0 ? String(row[index] ?? '').trim() : '');
  const rows = [];
  lines.slice(1).forEach(line => {
    const cells = territorySplitLine(line, delimiter);
    const area = pick(cells, col.area);
    const street = pick(cells, col.street);
    if (!area && !street) return;
    const colorValue = pick(cells, col.color);
    const colorHex = territoryHex(pick(cells, col.colorHex) || colorValue);
    rows.push(territoryNormalizeRow({
      area,
      color: pick(cells, col.color),
      colorHex,
      textColor: territoryHex(pick(cells, col.textColor), territoryTextColor(colorHex)),
      nurse: pick(cells, col.nurse),
      doctor: pick(cells, col.doctor),
      chw: pick(cells, col.chw),
      microarea: pick(cells, col.microarea),
      from: pick(cells, col.from),
      to: pick(cells, col.to),
      street,
      obs: pick(cells, col.obs),
      side: pick(cells, col.obs),
      cep: pick(cells, col.cep)
    }, rows.length));
  });
  return rows.filter(row => row.streetKey);
}

/* ---------- Aplicação nas pessoas ---------- */

function territoryPatientNumber(patient) {
  const parts = String(patient.address || '').split(',');
  const raw = parts[1] || '';
  const digits = raw.replace(/\D/g, '');
  return digits ? Number(digits) : 0;
}
/* Área e cor de uma pessoa, já aplicadas pela importação ou resolvidas na hora. */
function patientTerritory(patient) {
  if (!patient) return null;
  if (patient.territoryArea) {
    return {
      area: patient.territoryArea,
      color: patient.territoryColor || '',
      microarea: String(patient.microarea || '').trim()
    };
  }
  if (typeof TERRITORY === 'undefined' || !TERRITORY.length) return null;
  const row = territoryMatch(patient);
  return row
    ? { area: row.area, color: row.colorHex, microarea: String(row.microarea || '').trim() }
    : null;
}

/* Área do território, nunca o nome de equipe do SISS. Onde a planilha não
   alcança a pessoa, o campo fica vazio e a tela mostra "Sem área" — em vez
   de reaproveitar um nome de equipe que não existe neste computador. */
function patientAreaLabel(patient) {
  const territory = patientTerritory(patient);
  if (territory && territory.area) return String(territory.area).trim();
  return String((patient && patient.territoryArea) || '').trim();
}

/* Microárea da planilha do território. Com território importado, só vale o
   que está nele: a microárea do SISS não pode reaparecer em quem a planilha
   não alcança. Sem território, a microárea do cadastro continua valendo. */
function patientTerritoryMicroarea(patient) {
  const hasTerritory = typeof TERRITORY !== 'undefined' && TERRITORY.length > 0;
  const territory = patientTerritory(patient);
  if (territory && territory.microarea) return String(territory.microarea).trim();
  if (hasTerritory) return '';
  return String((patient && patient.microarea) || '').trim();
}
function territorySpan(row) {
  if (!row.from && !row.to) return Number.MAX_SAFE_INTEGER;
  const from = Number(row.from || 0);
  const to = Number(row.to || 999999);
  return Math.max(0, to - from);
}
function territoryMatch(patient) {
  if (!TERRITORY.length) return null;
  const parts = String(patient.address || '').split(',');
  const number = territoryPatientNumber(patient);
  const key = territoryStreetKey(parts[0] || '', number);
  if (!key) return null;
  const byStreet = TERRITORY.filter(row => row.streetKey === key);
  if (!byStreet.length) return null;
  const inRange = byStreet.filter(row => {
    const from = row.from ? Number(row.from) : null;
    const to = row.to ? Number(row.to) : null;
    if (!number || (from === null && to === null)) return true;
    if (from === null) return number <= to;
    if (to === null) return number >= from;
    return number >= from && number <= to;
  });
  /* Só usa as faixas que cobrem o número. O fallback para a rua inteira
     valia para cadastros antigos sem número, mas dava área a casas fora
     de todas as faixas (ex.: 3906/3910 entre os trechos 3772-3860 e
     3914-4080). Sem número, o filtro acima já mantém todas as faixas. */
  if (!inRange.length) return null;
  let pool = inRange;
  if (number) {
    const parity = number % 2 === 0 ? 'par' : 'impar';
    const bySide = pool.filter(row => !row.side || row.side === parity);
    if (bySide.length) pool = bySide;
  }
  const micro = String(patient.microarea || '').trim();
  if (micro && micro !== '00') {
    const sameMicro = pool.filter(row => row.microarea && row.microarea === micro);
    if (sameMicro.length) pool = sameMicro;
  }
  const areas = [...new Set(pool.map(row => row.area))];
  if (areas.length === 1) return pool[0];
  const specific = pool.filter(row => row.from || row.to).sort((a, b) => territorySpan(a) - territorySpan(b));
  if (specific.length) return specific[0];
  return null;
}
function applyTerritoryToPatients() {
  if (!PATIENTS.length) return;
  if (!TERRITORY.length) {
    PATIENTS.forEach(patient => {
      if (patient.sissTeam) patient.team = patient.sissTeam;
      if (patient.sissMicroarea) patient.microarea = patient.sissMicroarea;
      patient.territoryArea = '';
      patient.territoryColor = '';
    });
    if (typeof registryCachesInvalidate === 'function') registryCachesInvalidate();
    if (typeof agendaPatientIndexInvalidate === 'function') agendaPatientIndexInvalidate();
    if (typeof refreshGroupsForTerritory === 'function') refreshGroupsForTerritory();
    return;
  }
  PATIENTS.forEach(patient => {
    if (!patient.sissTeam) patient.sissTeam = patient.team;
    if (!patient.sissMicroarea) patient.sissMicroarea = patient.microarea;
    /* A busca da planilha usa a microárea do SISS só como desempate entre
       faixas da mesma rua; ela não pode ficar gravada no cadastro. */
    patient.microarea = patient.sissMicroarea;
    const row = territoryMatch(patient);
    patient.territoryArea = row ? row.area : '';
    patient.territoryColor = row ? row.colorHex : '';
    /* Nomes de equipe do SISS não são usados: vale a área da planilha da equipe. */
    patient.team = row ? row.area : 'Sem área';
    /* Com território importado, microárea também é só a da planilha. Antes,
       quem não batia com a planilha herdava a microárea do SISS e aparecia
       em filtros e visitas de microáreas que não existem na unidade. */
    patient.microarea = row && row.microarea ? row.microarea : '';
  });
  /* As opções de área/microárea e a busca dos cadastros foram montadas com a
     base anterior. Sem limpar, escolher uma área nova filtrava contra os
     nomes antigos e devolvia lista vazia. */
  if (typeof registryCachesInvalidate === 'function') registryCachesInvalidate();
  if (typeof agendaPatientIndexInvalidate === 'function') agendaPatientIndexInvalidate();
  if (typeof refreshGroupsForTerritory === 'function') refreshGroupsForTerritory();
}

/* ---------- Interface ---------- */

function territoryRowHtml(row, index) {
  return `<tr>
    <td class="strong"><span class="territory-dot" style="background:${esc(row.colorHex)}"></span>${esc(row.area || '—')}</td>
    <td>${esc(row.nurse || '—')}</td>
    <td>${esc(row.doctor || '—')}</td>
    <td>${esc(row.chw || '—')}</td>
    <td>${esc(row.microarea || '—')}</td>
    <td class="territory-range">${row.from || row.to ? `${esc(row.from || 'início')}–${esc(row.to || 'fim')}` : 'todas'}</td>
    <td>${row.side ? esc(row.side === 'impar' ? 'Ímpares' : 'Pares') : '—'}</td>
    <td>${esc(row.street || '—')}</td>
    <td>${esc(row.cep || '—')}</td>
    <td class="territory-actions">
      <button class="icon-btn" data-action="territory-row-edit" data-row="${esc(row.id)}" type="button" aria-label="Editar ${esc(row.street || row.area)}">${icon('edit')}</button>
      <button class="icon-btn" data-action="territory-row-delete" data-row="${esc(row.id)}" type="button" aria-label="Excluir ${esc(row.street || row.area)}">${icon('trash')}</button>
    </td>
  </tr>`;
}
function openTerritory() {
  const areas = territoryAreas();
  const micros = territoryMicroareas();
  const streets = territoryStreetCount();
  /* Território importado por uma versão antiga: todas as áreas ficaram com a
     cor padrão. Reimportar o arquivo devolve as cores originais de cada área. */
  const needsReimport = TERRITORY.length > 1 && TERRITORY.every(row => row.colorHex === '#c8a2c8');
  const body = TERRITORY.length
    ? `<div class="report-summary" style="margin-bottom:.7rem">
        <div class="summary-tile"><strong>${areas.length.toLocaleString('pt-BR')}</strong><span>áreas</span></div>
        <div class="summary-tile green"><strong>${streets.toLocaleString('pt-BR')}</strong><span>ruas</span></div>
        <div class="summary-tile blue"><strong>${micros.length.toLocaleString('pt-BR')}</strong><span>microáreas</span></div>
        <div class="summary-tile amber"><strong>${TERRITORY.length.toLocaleString('pt-BR')}</strong><span>faixas de casas</span></div>
      </div>
      ${needsReimport ? `<div class="integration-settings-note" style="margin-bottom:.7rem">${icon('alert-circle')}<span><strong>As cores das áreas vieram da versão anterior.</strong> Importe o arquivo da equipe de novo para restaurar a cor original de cada área.</span></div>` : ''}
      <div class="territory-toolbar">
        <input class="input territory-search" id="territory-search" type="search" data-territory-search placeholder="Buscar rua, área, microárea ou profissional…" aria-label="Buscar no território">
        <span class="spacer"></span>
        <button class="btn btn-secondary btn-sm" data-action="territory-aliases" type="button">${icon('link')}Padronização de ruas</button>
        <button class="btn btn-secondary btn-sm" data-action="territory-export" type="button">${icon('download')}Exportar CSV</button>
        <button class="btn btn-primary btn-sm" data-action="territory-row-add" type="button">${icon('plus')}Adicionar rua</button>
      </div>
      <div class="table-wrap territory-table">
        <table class="table">
          <thead><tr><th>Área</th><th>Enfermeira</th><th>Médica</th><th>ACS</th><th>Microárea</th><th>Casas</th><th>Lado</th><th>Rua</th><th>CEP</th><th></th></tr></thead>
          <tbody>${TERRITORY.map(territoryRowHtml).join('')}</tbody>
        </table>
      </div>`
    : `<div class="registry-empty-state is-base-empty" style="padding:2rem 1rem">
        ${icon('map')}
        <strong>Nenhum território importado ainda</strong>
        <span>Importe o arquivo da equipe (TXT ou CSV) com as áreas, profissionais, microáreas, faixas de casas e ruas. Os nomes de equipe do SISS são ignorados.</span>
        <button class="btn btn-primary btn-sm" data-action="territory-import" type="button">${icon('upload')}Importar território</button>
      </div>`;
  showModal({
    title: 'Território e áreas',
    subtitle: TERRITORY.length
      ? 'As áreas usadas pela equipe, no lugar dos nomes de equipe do SISS.'
      : 'Importe a planilha da equipe para ver e editar as áreas.',
    size: 'modal-xl',
    body,
    foot: `<input id="territory-file" type="file" accept=".txt,.csv,.tsv" data-territory-file hidden>
      <button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>
      ${TERRITORY.length ? `<button class="btn btn-secondary" data-action="territory-import" type="button">${icon('upload')}Importar outro arquivo</button>` : ''}
      ${TERRITORY.length ? `<button class="btn btn-ghost" data-action="territory-clear" type="button">${icon('trash')}Limpar</button>` : ''}`
  });
}
function territoryImportTrigger() {
  let input = document.getElementById('territory-file');
  if (!input) {
    input = document.createElement('input');
    input.id = 'territory-file';
    input.type = 'file';
    input.accept = '.txt,.csv,.tsv';
    input.setAttribute('data-territory-file', '');
    input.hidden = true;
    document.body.appendChild(input);
  }
  input.value = '';
  input.click();
}
async function territoryHandleFiles(fileList) {
  if (!fileList || !fileList.length) return;
  let parsed = [];
  const names = [];
  for (const file of [...fileList]) {
    try {
      const rows = parseTerritoryText(territoryDecode(await file.arrayBuffer()), file.name);
      parsed = parsed.concat(rows);
      names.push(file.name);
    } catch (error) {
      toast(`Não foi possível ler ${file.name}.`, 'error');
    }
  }
  if (!parsed.length) {
    showModal({
      title: 'Território não reconhecido',
      size: 'modal-sm',
      body: `<div class="note">${icon('alert-circle')}<span>Não encontrei as colunas de área, rua e faixa de casas. Use o arquivo da equipe em TXT ou CSV, com cabeçalho.</span></div>`,
      foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>`
    });
    return;
  }
  const areas = [...new Set(parsed.map(row => row.area).filter(Boolean))];
  const streets = new Set(parsed.map(row => row.streetKey));
  const micros = [...new Set(parsed.map(row => row.microarea).filter(Boolean))];
  showModal({
    title: 'Conferir território',
    subtitle: `${areas.length.toLocaleString('pt-BR')} áreas • ${streets.size.toLocaleString('pt-BR')} ruas • ${parsed.length.toLocaleString('pt-BR')} faixas de casas`,
    size: 'modal-lg',
    body: `<div class="stack">
      <div class="import-summary siss-summary">
        <div class="summary-tile"><strong>${areas.length.toLocaleString('pt-BR')}</strong><span>áreas</span></div>
        <div class="summary-tile green"><strong>${streets.size.toLocaleString('pt-BR')}</strong><span>ruas</span></div>
        <div class="summary-tile blue"><strong>${micros.length.toLocaleString('pt-BR')}</strong><span>microáreas</span></div>
        <div class="summary-tile amber"><strong>${parsed.length.toLocaleString('pt-BR')}</strong><span>faixas de casas</span></div>
      </div>
      <div class="siss-report-row"><span>Arquivo</span><strong>${esc(names.join(', '))}</strong></div>
      <div class="table-wrap" style="max-height:14rem;overflow:auto">
        <table class="table">
          <thead><tr><th>Área</th><th>Microárea</th><th>Casas</th><th>Rua</th></tr></thead>
          <tbody>${parsed.slice(0, 40).map(row => `<tr><td class="strong"><span class="territory-dot" style="background:${esc(row.colorHex)}"></span>${esc(row.area || '—')}</td><td>${esc(row.microarea || '—')}</td><td class="territory-range">${row.from || row.to ? `${esc(row.from || 'início')}–${esc(row.to || 'fim')}` : 'todas'}</td><td>${esc(row.street || '—')}</td></tr>`).join('')}</tbody>
        </table>
      </div>
      ${parsed.length > 40 ? `<p class="tiny muted">Mostrando as primeiras 40 linhas de ${parsed.length.toLocaleString('pt-BR')}.</p>` : ''}
      <div class="integration-settings-note">${icon('alert-circle')}<span><strong>Aplicar substitui o território atual.</strong> As pessoas são ligadas à área pela rua e pelo número da casa; quando a rua ou a faixa não bate, o cadastro fica sem área.</span></div>
    </div>`,
    foot: `<button class="btn btn-secondary" data-action="territory-import" type="button">${icon('arrow-left')}Trocar arquivo</button>
      <button class="btn btn-primary" data-action="territory-import-apply" type="button">${icon('check')}Aplicar território</button>`
  });
  pendingTerritory = { rows: parsed, source: names.join(', ') };
}
let pendingTerritory = null;
function territoryApplyPending() {
  if (!pendingTerritory) return;
  TERRITORY.length = 0;
  pendingTerritory.rows.forEach((row, index) => TERRITORY.push(territoryNormalizeRow(row, index)));
  TERRITORY_META = {
    importedAt: fmtDate(TODAY),
    source: pendingTerritory.source,
    rows: TERRITORY.length
  };
  pendingTerritory = null;
  saveTerritory();
  applyTerritoryToPatients();
  closeModal();
  render();
  toast(`Território aplicado: ${territoryAreas().length.toLocaleString('pt-BR')} áreas e ${TERRITORY.length.toLocaleString('pt-BR')} ruas/faixas.`);
}
function openTerritoryRow(rowId) {
  const row = rowId ? TERRITORY.find(item => item.id === rowId) : null;
  const value = (key, fallback = '') => row ? row[key] : fallback;
  const hex = value('colorHex', '#c8a2c8');
  showModal({
    title: row ? 'Editar rua do território' : 'Adicionar rua ao território',
    subtitle: 'A área aparece no lugar do nome de equipe do SISS.',
    size: 'modal-lg',
    body: `<form class="form-grid" data-form="territory-row-save" data-row="${esc(rowId || '')}" id="territory-row-form">
      ${fieldBox('Área (flor)', 'area', value('area'), 'text', '', false)}
      ${fieldBox('Cor (nome)', 'color', value('color'), 'text', '', false)}
      <label class="field"><span>Cor HEX</span><input class="input input-block" type="color" name="colorHex" value="${esc(hex)}"></label>
      ${fieldBox('Enfermeira', 'nurse', value('nurse'))}
      ${fieldBox('Médica', 'doctor', value('doctor'))}
      ${fieldBox('ACS', 'chw', value('chw'))}
      ${fieldBox('Microárea', 'microarea', value('microarea'))}
      ${fieldBox('Rua, avenida ou estrada', 'street', value('street'))}
      ${fieldBox('Casa inicial (menor número)', 'from', value('from'))}
      ${fieldBox('Casa final (maior número)', 'to', value('to'))}
      <label class="field"><span>Lado da rua (OBS)</span>
        <select class="input input-block" name="side">
          <option value="" ${!value('side') ? 'selected' : ''}>Os dois lados</option>
          <option value="impar" ${value('side') === 'impar' ? 'selected' : ''}>Ímpares</option>
          <option value="par" ${value('side') === 'par' ? 'selected' : ''}>Pares</option>
        </select>
      </label>
      ${fieldBox('CEP', 'cep', value('cep'))}
      <p class="field-hint span-2">Sem número inicial e final, a rua inteira é da área. Só com o maior número, vale do início até ele; só com o menor, vale dele até o fim. O lado Ímpares/Pares vem da coluna OBS da planilha.</p>
    </form>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" type="submit" form="territory-row-form">${icon('check')}Salvar rua</button>`
  });
}
function territorySaveRow(values, rowId) {
  const area = String(values.area || '').trim();
  const street = String(values.street || '').trim();
  if (!area || !street) {
    toast('Informe a área e a rua.', 'error');
    return;
  }
  const normalized = territoryNormalizeRow({ ...values, id: rowId || undefined }, TERRITORY.length);
  if (rowId) {
    const index = TERRITORY.findIndex(item => item.id === rowId);
    if (index >= 0) TERRITORY[index] = normalized;
  } else {
    TERRITORY.push(normalized);
  }
  saveTerritory();
  applyTerritoryToPatients();
  closeModal();
  render();
  openTerritory();
  toast('Rua do território salva.');
}
function deleteTerritoryRow(rowId) {
  const index = TERRITORY.findIndex(item => item.id === rowId);
  if (index < 0) return;
  const [removed] = TERRITORY.splice(index, 1);
  saveTerritory();
  applyTerritoryToPatients();
  render();
  openTerritory();
  toast(`Rua removida do território: ${removed.street || removed.area}.`);
}
function territoryClear() {
  showModal({
    title: 'Limpar território',
    size: 'modal-sm',
    body: `<div class="note">${icon('alert-triangle')}<span>Isto remove todas as ${TERRITORY.length.toLocaleString('pt-BR')} faixas de casas deste computador. As pessoas e os cadastros não são apagados.</span></div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" data-action="territory-clear-confirm" type="button">${icon('trash')}Limpar território</button>`
  });
}
function territoryClearConfirm() {
  TERRITORY.length = 0;
  TERRITORY_META = { importedAt: '', source: '', rows: 0 };
  try { localStorage.removeItem(TERRITORY_KEY); } catch (error) { /* opcional */ }
  applyTerritoryToPatients();
  closeModal();
  render();
  openTerritory();
  toast('Território limpo neste computador.');
}
function territoryExport() {
  if (!TERRITORY.length) {
    toast('Não há território para exportar.', 'error');
    return;
  }
  const head = ['Flor', 'Cor', 'Cor Hex', 'Cor do texto para contraste', 'ENFERMEIRA', 'MÉDICA', 'ACS', 'Microárea', '>', '<', 'RUA, AVENIDA ou ESTRADA', 'CEP', 'OBS'];
  const quote = value => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const lines = [head.map(quote).join(';')].concat(TERRITORY.map(row => [
    row.area, row.color, row.colorHex, row.textColor, row.nurse, row.doctor, row.chw,
    row.microarea, row.from, row.to, row.street, row.cep, row.side === 'impar' ? 'IMPARES' : row.side === 'par' ? 'PARES' : ''
  ].map(quote).join(';')));
  downloadFile('jaci-territorio.csv', lines.join('\r\n'), 'text/csv;charset=utf-8');
  toast('Território exportado em CSV.');
}

/* ---------- Padronização de ruas ---------- */

function applyStreetAliases() {
  TERRITORY.forEach(row => { row.streetKey = territoryStreetKey(row.street, Number(row.from || row.to || 0)); });
  saveTerritory();
  applyTerritoryToPatients();
}
function openStreetAliases() {
  const list = streetAliases();
  showModal({
    title: 'Padronização de ruas',
    subtitle: 'Endereços antigos do SISS que hoje são a mesma rua.',
    size: 'modal-lg',
    body: `<div class="note" style="margin-bottom:.7rem">${icon('info')}O Jaci ignora acentos e o tipo do logradouro (rua, avenida, estrada, viela, rodovia, travessa, alameda, beco, servidão e via). As regras abaixo unem os nomes antigos ao nome atual.</div>
    <div class="modal-list">
      ${list.map(alias => `<div class="modal-list-item">
        <span class="step-num">${icon('link')}</span>
        <span style="min-width:0"><strong>${esc(alias.from)}</strong><span class="tiny muted" style="display:block">${esc(alias.note || '')}${alias.max ? ` • até o número ${esc(alias.max)}` : ''} → <strong>${esc(alias.to)}</strong></span></span>
        <span class="spacer"></span>
        <button class="btn btn-ghost btn-sm" data-action="street-alias-edit" data-alias="${esc(alias.id)}" type="button">${icon('edit')}Editar</button>
      </div>`).join('')}
    </div>`,
    foot: `<button class="btn btn-ghost" data-action="street-alias-reset" type="button">Restaurar padrão</button>
      <span class="spacer"></span>
      <button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>
      <button class="btn btn-primary" data-action="street-alias-add" type="button">${icon('plus')}Nova regra</button>`
  });
}
function openStreetAlias(aliasId) {
  const alias = streetAliases().find(item => item.id === aliasId) || null;
  showModal({
    title: alias ? 'Editar regra de rua' : 'Nova regra de rua',
    subtitle: 'Nomes antigos separados por vírgula viram o nome atual.',
    body: `<form class="form-stack" data-form="street-alias-save" id="street-alias-form" data-alias="${esc(aliasId || '')}">
      <label class="field"><span>Nomes antigos (separados por vírgula)</span><input class="input input-block" name="from" value="${esc(alias ? alias.from : '')}" placeholder="Rua 8, Rua Oito, 8"></label>
      <label class="field"><span>Nome atual</span><input class="input input-block" name="to" value="${esc(alias ? alias.to : '')}" placeholder="DARIO BOCCHINO"></label>
      <label class="field"><span>Vale só até o número (opcional)</span><input class="input input-block" name="max" value="${esc(alias && alias.max ? alias.max : '')}" inputmode="numeric" placeholder="4080"></label>
      <label class="field"><span>Observação</span><input class="input input-block" name="note" value="${esc(alias ? alias.note || '' : '')}" placeholder="Da Augusta até o 4080"></label>
    </form>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" type="submit" form="street-alias-form">${icon('check')}Salvar regra</button>`
  });
}
function streetAliasSave(values, aliasId) {
  const from = String(values.from || '').trim();
  const to = String(values.to || '').trim();
  if (!from || !to) {
    toast('Informe os nomes antigos e o nome atual.', 'error');
    return;
  }
  const list = streetAliases();
  const next = {
    id: aliasId || `al-${Date.now().toString(36)}`,
    from,
    to,
    max: String(values.max || '').replace(/\D/g, ''),
    note: String(values.note || '').trim()
  };
  const index = list.findIndex(item => item.id === next.id);
  if (index >= 0) list[index] = next;
  else list.push(next);
  state.streetAliases = list;
  savePrefs();
  applyStreetAliases();
  closeModal();
  openStreetAliases();
  toast('Regra de rua salva.');
}
function streetAliasDelete(aliasId) {
  state.streetAliases = streetAliases().filter(item => item.id !== aliasId);
  savePrefs();
  applyStreetAliases();
  closeModal();
  openStreetAliases();
  toast('Regra de rua removida.');
}


document.addEventListener('change', event => {
  if (event.target.matches('[data-territory-file]')) territoryHandleFiles(event.target.files);
});
