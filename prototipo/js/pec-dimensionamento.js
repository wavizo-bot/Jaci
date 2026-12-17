'use strict';

/* ============================================================
   Relatórios do PEC dentro do dimensionamento
   ============================================================
   PC0005 — procedimentos e quantidades no período. Serve para a
   produção anual do WISN/WPSN, mas só é buscado quando alguém pede.
   PC0004 — pessoas atendidas por procedimento, com CNS e nome.
   Serve para conferir os cadastros; o Jaci não altera a base sozinho.

   Nada aqui roda em segundo plano. O período é sempre o do projeto e
   o resultado fica neste computador.
   ============================================================ */

let dimPecBusy = false;
let dimPecOpen = false;
let dimPecFila = [];
let dimPecFilaRodando = false;
let dimPecFilter = 'all';
let dimPec4Result = null;
let dimPecEvidenceCache = { key: '', value: null };
let dimPecUltimoResultado = { at: '', lidos: 0, falhas: [], itens: {} };
let dimPbiExtrasUltimo = { tempo: false, admissoes: false, faltando: [] };

/* ---------- classificação guardada ---------- */

function dimPecMap() {
  if (!state.dim || typeof state.dim !== 'object') {
    state.dim = { projects: [], activeId: '', step: 0, report: '' };
  }
  if (!state.dim.procedureMap || typeof state.dim.procedureMap !== 'object') {
    state.dim.procedureMap = {};
  }
  return state.dim.procedureMap;
}
function dimPecSaved(name) {
  const key = dimNorm(name);
  if (!key) return null;
  const map = dimPecMap();
  return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null;
}
function dimPecSaveRow(name, patch) {
  const key = dimNorm(name);
  if (!key) return;
  const map = dimPecMap();
  map[key] = Object.assign({ group: '', category: '' }, map[key] || {}, patch);
  if (typeof savePrefs === 'function') savePrefs();
}
function dimPecIsOutOfScope(name) {
  const clean = dimCleanProcedure(name);
  if (!clean) return false;
  return DIM_OTHER_PROFESSIONAL.some(test => test.test(clean));
}
function dimPecGroupLabel(key) {
  const found = DIM_PROCEDURES.find(item => item.key === key);
  return found ? found.short : '';
}

/* ---------- histórico de quem fez cada procedimento ----------
   O painel “MONITORAMENTO DE PROCEDIMENTOS LANÇADOS”, do Power BI do
   PEC, mostra a produção por estabelecimento, ocupação, profissional e
   procedimento. A planilha exportada dali é lida aqui, só quando alguém
   escolhe o arquivo, e vira uma média de quem realizou cada item.
   Nenhum nome de paciente e nenhum profissional são guardados: o Jaci
   fica apenas com a contagem por ocupação. */

let dimPbiCache = { key: '', value: null };

function dimPbiIndex(project) {
  const data = project && project.source ? project.source.pbi : null;
  if (!data || !Array.isArray(data.rows) || !data.rows.length) return null;
  const key = `${data.at || ''}|${data.rows.length}`;
  if (dimPbiCache.key === key && dimPbiCache.value) return dimPbiCache.value;
  const map = new Map();
  data.rows.forEach(row => {
    const name = dimNorm(row.name || row.key);
    if (!name) return;
    map.set(name, row);
  });
  dimPbiCache = { key, value: map };
  return map;
}
function dimPbiLookup(project, name) {
  const map = dimPbiIndex(project);
  if (!map) return null;
  return map.get(dimNorm(dimCleanProcedure(name))) || null;
}
function dimPbiShare(row) {
  const nursing = Number(row.enf || 0) + Number(row.tec || 0);
  if (!nursing) return { enf: 0, tec: 0, nursing: 0 };
  return {
    enf: Number(row.enf || 0) / nursing,
    tec: Number(row.tec || 0) / nursing,
    nursing
  };
}
function dimPbiSuggestion(row) {
  if (!row) return null;
  const share = dimPbiShare(row);
  const nursing = share.nursing;
  const other = Number(row.other || 0);
  const total = nursing + other;
  if (!nursing) {
    return {
      category: '',
      source: 'pbi',
      note: `No histórico do Power BI, este item foi lançado só por outras profissões (${other.toLocaleString('pt-BR')} registros).`
    };
  }
  const category = share.enf >= share.tec ? 'enf' : 'tec';
  const major = Math.max(share.enf, share.tec);
  const label = category === 'enf' ? 'enfermagem' : 'técnico/auxiliar';
  const low = total > 0 && nursing / total < 0.25;
  return {
    category,
    source: 'pbi',
    low,
    note: `Histórico do Power BI: ${dimPct(major)} ${label} entre os registros de enfermagem (${nursing.toLocaleString('pt-BR')} de ${total.toLocaleString('pt-BR')} no total).${low ? ' A maior parte foi lançada por outras profissões; confira antes de contar.' : ''}`
  };
}

/* ---------- leitura da planilha exportada do Power BI ---------- */

function dimPbiU16(view, offset) { return view.getUint16(offset, true); }
function dimPbiU32(view, offset) { return view.getUint32(offset, true); }

async function dimPbiInflate(bytes, method) {
  if (method === 0) return bytes;
  if (method !== 8) throw new Error('A planilha usa uma compactação não reconhecida.');
  if (typeof DecompressionStream !== 'function') {
    throw new Error('Este navegador não consegue abrir a planilha .xlsx. Use o Jaci instalado.');
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function dimPbiUnzip(buffer, wanted) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= 0 && i >= bytes.length - 65558; i -= 1) {
    if (dimPbiU32(view, i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('O arquivo não parece ser uma planilha .xlsx.');
  const total = dimPbiU16(view, eocd + 10);
  let offset = dimPbiU32(view, eocd + 16);
  const files = {};
  for (let index = 0; index < total; index += 1) {
    if (dimPbiU32(view, offset) !== 0x02014b50) break;
    const method = dimPbiU16(view, offset + 10);
    const compressed = dimPbiU32(view, offset + 20);
    const nameLength = dimPbiU16(view, offset + 28);
    const extraLength = dimPbiU16(view, offset + 30);
    const commentLength = dimPbiU16(view, offset + 32);
    const local = dimPbiU32(view, offset + 42);
    const name = new TextDecoder('utf-8').decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    if (wanted.some(test => test.test(name))) {
      const localName = dimPbiU16(view, local + 26);
      const localExtra = dimPbiU16(view, local + 28);
      const start = local + 30 + localName + localExtra;
      files[name] = await dimPbiInflate(bytes.subarray(start, start + compressed), method);
    }
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return files;
}

function dimPbiXml(bytes) {
  if (!bytes) return null;
  const text = new TextDecoder('utf-8').decode(bytes);
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  return doc && !doc.querySelector('parsererror') ? doc : null;
}
function dimPbiCell(cell, shared) {
  if (!cell) return '';
  const type = cell.getAttribute('t');
  if (type === 'inlineStr') {
    const t = cell.getElementsByTagNameNS('*', 't')[0];
    return t ? t.textContent : '';
  }
  const v = cell.getElementsByTagNameNS('*', 'v')[0];
  const raw = v ? v.textContent : '';
  if (type === 's') {
    const index = Number(raw);
    return Number.isFinite(index) && shared[index] !== undefined ? shared[index] : '';
  }
  return raw;
}
function dimPbiSheetRows(doc, shared) {
  const rows = [];
  const rowNodes = Array.from(doc.getElementsByTagNameNS('*', 'row'));
  rowNodes.forEach(rowNode => {
    const cells = Array.from(rowNode.getElementsByTagNameNS('*', 'c'));
    const values = [];
    cells.forEach((cell, index) => {
      const ref = String(cell.getAttribute('r') || '');
      const match = ref.match(/^([A-Z]+)/);
      let position = index;
      if (match) {
        let column = 0;
        for (let i = 0; i < match[1].length; i += 1) column = column * 26 + (match[1].charCodeAt(i) - 64);
        position = column - 1;
      }
      values[position] = dimPbiCell(cell, shared);
    });
    for (let i = 0; i < values.length; i += 1) if (values[i] === undefined) values[i] = '';
    rows.push(values);
  });
  return rows;
}
function dimPbiSerialMonth(value) {
  const serial = Number(String(value || '').replace(',', '.'));
  if (!Number.isFinite(serial) || serial < 20000) return '';
  const date = new Date(Date.UTC(1899, 11, 30) + serial * 86400000);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}
function dimPbiMonth(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  if (/^\d{4}-\d{2}/.test(text)) return text.slice(0, 7);
  let match = text.match(/^(\d{1,2})\/(\d{4})$/);
  if (match) return `${match[2]}-${match[1].padStart(2, '0')}`;
  match = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (match) return `${match[3]}-${match[2].padStart(2, '0')}`;
  return dimPbiSerialMonth(text);
}

function dimPbiCsvRows(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '');
  const lines = clean.split(/\r?\n/);
  const headerLine = lines.find(line => /ESTABELECIMENTO/i.test(line) && /PROCEDIMENTO_PAI/i.test(line)) || lines[0] || '';
  const delim = [';', ',', '\t'].reduce((best, candidate) =>
    headerLine.split(candidate).length > headerLine.split(best).length ? candidate : best, ',');
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (ch === '"') {
      if (quoted && clean[i + 1] === '"') { cell += '"'; i += 1; }
      else quoted = !quoted;
      continue;
    }
    if (!quoted && ch === delim) { row.push(cell); cell = ''; continue; }
    if (!quoted && (ch === '\n' || ch === '\r')) {
      if (ch === '\r' && clean[i + 1] === '\n') i += 1;
      row.push(cell);
      cell = '';
      if (row.some(value => String(value).trim() !== '')) rows.push(row);
      row = [];
      continue;
    }
    cell += ch;
  }
  row.push(cell);
  if (row.some(value => String(value).trim() !== '')) rows.push(row);
  return rows;
}

function dimPbiRowsFromTable(rows) {
  const headerIndex = rows.findIndex(row =>
    row.some(cell => dimNorm(cell) === 'ESTABELECIMENTO')
    && row.some(cell => dimNorm(cell) === 'PROCEDIMENTO_PAI'));
  if (headerIndex < 0) {
    throw new Error('O arquivo não tem as colunas do relatório de procedimentos (ESTABELECIMENTO, OCUPAÇÃO, PROFISSIONAIS, PROCEDIMENTO_PAI). Use “Dados resumidos” ao exportar.');
  }
  const header = rows[headerIndex].map(cell => dimNorm(cell));
  const column = name => header.indexOf(name);
  const colEstab = column('ESTABELECIMENTO');
  const colOcup = column('OCUPACAO');
  const colProf = column('PROFISSIONAIS');
  const colProc = column('PROCEDIMENTO_PAI');
  const colMonth = column('MES/ANO');
  const firstTotal = header.findIndex(cell => /TOTAL PROCEDIMENTOS/.test(cell));
  if (colProc < 0 || colOcup < 0 || firstTotal < 0) {
    throw new Error('O arquivo não tem as colunas esperadas do Power BI. Use “Dados resumidos” ao exportar.');
  }
  const dateRow = headerIndex > 0 ? rows[headerIndex - 1] : [];
  const result = [];
  for (let r = headerIndex + 1; r < rows.length; r += 1) {
    const row = rows[r];
    const procedure = String(row[colProc] || '').trim();
    if (!procedure) continue;
    const occupation = String(row[colOcup] || '').trim();
    const professional = colProf >= 0 ? String(row[colProf] || '').trim() : '';
    for (let m = firstTotal; m < row.length; m += 1) {
      const quantity = dimNum(row[m]);
      if (quantity <= 0) continue;
      result.push({
        month: colMonth >= 0 ? dimPbiMonth(row[colMonth]) : dimPbiSerialMonth(dateRow[m]),
        establishment: colEstab >= 0 ? String(row[colEstab] || '').trim() : '',
        occupation,
        professional,
        procedure,
        quantity
      });
    }
  }
  if (!result.length) throw new Error('O arquivo não trouxe nenhuma quantidade de procedimento.');
  return result;
}

async function dimPbiReadFile(file) {
  const name = String(file && file.name || '').toLowerCase();
  if (/\.csv$/i.test(name) || /csv/.test(String(file && file.type || ''))) {
    return dimPbiRowsFromTable(dimPbiCsvRows(await file.text()));
  }
  const buffer = await file.arrayBuffer();
  const files = await dimPbiUnzip(buffer, [/sharedStrings\.xml$/i, /sheet1\.xml$/i]);
  const sharedDoc = dimPbiXml(files['xl/sharedStrings.xml']);
  const shared = sharedDoc
    ? Array.from(sharedDoc.getElementsByTagNameNS('*', 'si')).map(si =>
        Array.from(si.getElementsByTagNameNS('*', 't')).map(t => t.textContent).join(''))
    : [];
  const sheetName = Object.keys(files).find(entry => /sheet1\.xml$/i.test(entry));
  const sheetDoc = dimPbiXml(files[sheetName]);
  if (!sheetDoc) throw new Error('Não consegui ler a primeira aba da planilha.');
  return dimPbiRowsFromTable(dimPbiSheetRows(sheetDoc, shared));
}

function dimPbiSummary(raw) {
  const map = new Map();
  (raw || []).forEach(item => {
    const name = dimCleanProcedure(item.procedure);
    const key = dimNorm(name);
    if (!key) return;
    const current = map.get(key) || {
      key, name, enf: 0, tec: 0, other: 0, months: new Set(), occupations: new Set()
    };
    if (dimRoleFromText(item.occupation) === 'Enfermeiro') current.enf += item.quantity;
    else if (dimRoleFromText(item.occupation)) current.tec += item.quantity;
    else current.other += item.quantity;
    if (item.month) current.months.add(item.month);
    if (item.occupation) current.occupations.add(item.occupation);
    map.set(key, current);
  });
  const rows = [...map.values()].map(item => {
    const nursing = item.enf + item.tec;
    const chosen = item.enf >= item.tec ? 'enf' : 'tec';
    return {
      key: item.key,
      name: item.name,
      enf: item.enf,
      tec: item.tec,
      other: item.other,
      category: nursing ? chosen : 'out',
      months: [...item.months].sort(),
      occupations: item.occupations.size
    };
  });
  rows.sort((a, b) => (b.enf + b.tec + b.other) - (a.enf + a.tec + a.other));
  return rows;
}

/* Nomes e ocupação que o Power BI traz. Eles não são descartados: entram na
   equipe nominal quando ainda não foram informados pelo SISS, pelo Perfil ou
   pela equipe do território. Se todos já forem conhecidos, nada é duplicado. */
function dimPbiPeople(raw) {
  const map = new Map();
  (raw || []).forEach(item => {
    const name = String(item.professional || '').replace(/\s+/g, ' ').trim();
    if (!name) return;
    const occupation = String(item.occupation || '').replace(/\s+/g, ' ').trim();
    const role = dimRoleFromText(occupation);
    if (!role) return;
    const key = dimNorm(name);
    const current = map.get(key) || {
      key, name, occupation, role, total: 0, months: new Set()
    };
    current.total += Number(item.quantity) || 0;
    if (!current.occupation && occupation) current.occupation = occupation;
    if (item.month) current.months.add(item.month);
    map.set(key, current);
  });
  return [...map.values()]
    .map(item => ({
      key: item.key,
      name: item.name,
      occupation: item.occupation,
      role: item.role,
      total: item.total,
      months: [...item.months].sort()
    }))
    .sort((a, b) => b.total - a.total);
}

/* Acrescenta só os nomes do Power BI que ainda não estão na equipe. Devolve
   quantos entraram e quantos já estavam cobertos por outro meio. */
function dimPbiMergeTeam(people) {
  const project = dimEnsure();
  const listed = Array.isArray(people) ? people : [];
  const seen = new Set(project.team.map(member => dimNorm(member.name)));
  let added = 0;
  listed.forEach(person => {
    const key = dimNorm(person.name);
    if (!key || seen.has(key)) return;
    seen.add(key);
    project.team.push({
      id: dimUid('dimt'),
      name: person.name,
      role: person.role,
      status: 'active',
      weeklyHours: 40,
      note: person.occupation ? `Ocupação no Power BI: ${person.occupation}` : 'Vindo do Power BI',
      origin: 'pbi'
    });
    added += 1;
  });
  return { added, covered: listed.length - added };
}

/* “ignore” é uma escolha explícita: o item está resolvido, só não entra. */
function dimPecGroupKnown(group) {
  return group === 'ignore' || DIM_PROCEDURES.some(item => item.key === group);
}
function dimPecPending(row) {
  if (row.outOfScope) return false;
  if (!dimPecGroupKnown(row.group)) return true;
  if (row.group === 'ignore') return false;
  return !row.category;
}

/* ---------- evidência: quem já fez cada procedimento ---------- */

function dimPecEvidence() {
  const stored = typeof sissAtendimentos === 'function' ? sissAtendimentos() : [];
  const key = `${stored.length}|${stored.length ? stored[stored.length - 1].date : ''}`;
  if (dimPecEvidenceCache.key === key && dimPecEvidenceCache.value) return dimPecEvidenceCache.value;

  const byName = new Map();
  const byGroup = new Map();
  const add = (map, id, category) => {
    if (!id) return;
    const current = map.get(id) || { enf: 0, tec: 0 };
    current[category] += 1;
    map.set(id, current);
  };
  const roleMap = dimProfessionalRoleMap();
  stored.forEach(record => {
    if (!record || record.agendaList) return;
    const category = dimCatOfRole(dimRecordRole(record, roleMap));
    if (!category) return;
    const names = [];
    [record.procedure, ...(record.procedures || []), record.servico, ...(record.servicos || [])].forEach(value => {
      const clean = String(value || '').replace(/\s+/g, ' ').trim();
      if (clean && !names.some(item => dimNorm(item) === dimNorm(clean))) names.push(clean);
    });
    names.forEach(name => {
      add(byName, dimNorm(name), category);
      const group = dimMapProcedure(name);
      if (group) add(byGroup, group, category);
    });
  });
  dimPecEvidenceCache = { key, value: { byName, byGroup } };
  return dimPecEvidenceCache.value;
}

function dimPecMajority(counts) {
  if (!counts) return null;
  const total = counts.enf + counts.tec;
  if (!total) return null;
  const category = counts.enf >= counts.tec ? 'enf' : 'tec';
  const major = Math.max(counts.enf, counts.tec);
  return { category, total, major };
}

function dimPecSuggestion(row, evidence, project) {
  const historic = dimPbiSuggestion(dimPbiLookup(project, row.name));
  if (historic) return historic;
  const exact = dimPecMajority(evidence.byName.get(dimNorm(row.name)));
  if (exact && exact.major / exact.total >= 0.6) {
    return {
      category: exact.category,
      note: `${DIM_CAT_SHORT[exact.category]} em ${exact.major} de ${exact.total} atendimentos com esse nome.`
    };
  }
  const group = dimMapProcedure(row.name);
  const fromGroup = dimPecMajority(group ? evidence.byGroup.get(group) : null);
  if (fromGroup && fromGroup.major / fromGroup.total >= 0.6) {
    return {
      category: fromGroup.category,
      note: `Pelo grupo “${dimPecGroupLabel(group)}”: ${DIM_CAT_SHORT[fromGroup.category]} em ${fromGroup.major} de ${fromGroup.total}.`
    };
  }
  return { category: '', note: '' };
}

/* ---------- leitura do PC0005 ---------- */

function dimPecParse5(texto) {
  const rows = [];
  const doc = typeof atdXmlDoc === 'function' ? atdXmlDoc(texto) : null;
  if (doc) {
    let groups = [];
    try { groups = Array.from(doc.getElementsByTagNameNS('*', 'Group1')); } catch (error) { groups = []; }
    if (!groups.length) groups = Array.from(doc.getElementsByTagName('Group1'));
    groups.forEach(el => {
      if (!el || !el.attributes) return;
      let procedimento = '';
      let quantidade = null;
      for (let index = 0; index < el.attributes.length; index += 1) {
        const attr = el.attributes[index];
        const nome = String(attr.name || '');
        const valor = String(attr.value || '').trim();
        if (/PROCEDIMENTO/i.test(nome) && /\d{4,}\s*-/.test(valor)) {
          procedimento = valor;
          continue;
        }
        if (/PERCENT/i.test(nome)) continue;
        if (quantidade === null && /QTD|QUANT|TOTAL|OCUPACAO/i.test(nome)) {
          const numero = dimNum(valor.replace(/\./g, ','));
          if (numero > 0) quantidade = numero;
        }
      }
      const match = procedimento.match(/^(\d{4,})\s*-\s*(.+)$/);
      if (!match || quantidade === null) return;
      rows.push({ code: match[1], name: match[2].replace(/\s+/g, ' ').trim(), quantity: quantidade });
    });
  }
  if (!rows.length) {
    /* Reserva para quando o texto vier em CSV: procura “código - nome” e um
       número na mesma linha. */
    String(texto || '').split(/\r?\n/).forEach(line => {
      const match = line.match(/(\d{4,})\s*-\s*([^;,"]+)[;,"\t]+([\d.,]+)/);
      if (!match) return;
      const quantidade = dimNum(match[3]);
      if (quantidade > 0) {
        rows.push({ code: match[1], name: match[2].replace(/"/g, '').replace(/\s+/g, ' ').trim(), quantity: quantidade });
      }
    });
  }
  const merged = new Map();
  rows.forEach(row => {
    const key = `${row.code}|${dimNorm(row.name)}`;
    const current = merged.get(key) || { code: row.code, name: row.name, quantity: 0 };
    current.quantity += row.quantity;
    merged.set(key, current);
  });
  return [...merged.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

/* ---------- linhas com classificação ---------- */

function dimPecRows(project) {
  const data = project && project.source ? project.source.pec5 : null;
  if (!data || !Array.isArray(data.rows)) return [];
  const evidence = dimPecEvidence();
  return data.rows.map(row => {
    const saved = dimPecSaved(row.name);
    const suggestion = dimPecSuggestion(row, evidence, project);
    const automaticGroup = dimMapProcedure(row.name);
    const historic = dimPbiLookup(project, row.name);
    const onlyOther = Boolean(historic) && (Number(historic.enf || 0) + Number(historic.tec || 0)) === 0;
    /* Só outras profissões no histórico: entra como “não contar”, mas
       continua na lista para quem quiser incluir depois. */
    const autoIgnore = onlyOther && !saved;
    const group = saved ? String(saved.group || '') : (autoIgnore ? 'ignore' : automaticGroup);
    const category = saved ? String(saved.category || '') : suggestion.category;
    return {
      code: row.code,
      name: row.name,
      quantity: dimNum(row.quantity),
      outOfScope: dimPecIsOutOfScope(row.name),
      autoIgnore,
      group,
      category,
      automatic: !saved,
      automaticGroup: Boolean(automaticGroup),
      suggestion,
      saved
    };
  });
}
function dimPecUsableRows(project) {
  return dimPecRows(project).filter(row =>
    !row.outOfScope
    && DIM_PROCEDURES.some(item => item.key === row.group)
    && (row.category === 'enf' || row.category === 'tec')
  );
}
function dimPecTotals(rows) {
  const sums = { enf: {}, tec: {} };
  let quantity = 0;
  rows.forEach(row => {
    if (!DIM_PROCEDURES.some(item => item.key === row.group)) return;
    if (row.category !== 'enf' && row.category !== 'tec') return;
    sums[row.category][row.group] = (sums[row.category][row.group] || 0) + row.quantity;
    quantity += row.quantity;
  });
  return { sums, quantity };
}

/* ---------- cartão na etapa 3 ---------- */

function dimPecPbiRows(project) {
  const source = project && project.source ? project.source.pbi : null;
  return source && Array.isArray(source.rows) ? source.rows : [];
}

/* O PC0004 conferido fica no projeto local para não se perder ao fechar o
   Jaci: nome, CNS e o que ainda precisa ser conferido. */
function dimPecReport4(project) {
  if (dimPec4Result) return dimPec4Result;
  const saved = project && project.source ? project.source.pec4 : null;
  return saved && Array.isArray(saved.missing) ? saved : null;
}
function dimPecCard(project) {
  const source = project.source || {};
  const imported = source.pec5 && Array.isArray(source.pec5.rows) ? source.pec5 : null;
  const rows = imported ? dimPecRows(project) : [];
  const visible = dimPecFilter === 'unmapped'
    ? rows.filter(row => dimPecPending(row))
    : rows;
  const inScope = rows.filter(row => !row.outOfScope);
  const needsWork = inScope.filter(row => dimPecPending(row)).length;
  const autoIgnored = inScope.filter(row => row.autoIgnore).length;
  const counted = inScope.filter(row => !row.autoIgnore && row.group !== 'ignore' && (row.category === 'enf' || row.category === 'tec')).length;
  const outOfScope = rows.length - inScope.length;
  const totals = dimPecTotals(rows);
  const native = typeof sissNativeAvailable === 'function' && sissNativeAvailable();
  const report4 = dimPecReport4(project);

  const resumoPec = [
    imported ? 'PC0005 importado' : '',
    report4 ? 'PC0004 conferido' : '',
    source.pbi ? 'Power BI aprendido' : '',
    source.tempoAmb ? 'Tempo e admissões' : ''
  ].filter(Boolean).join(' • ');
  return `<section class="card dim-card dim-pec-card">
    <div class="card-head">
      <div><h2>Relatórios do PEC</h2><p>Baixados junto com a atualização do SISS, no período deste dimensionamento.</p></div>
      <div class="dim-pec-head-actions">
        <span class="tag green">automático</span>
        <button class="btn btn-ghost btn-sm" data-dim-pec="toggle-card" type="button">${dimPecOpen ? 'Recolher' : `Abrir${resumoPec ? ` (${esc(resumoPec)})` : ''}`}</button>
      </div>
    </div>
    ${dimPecOpen ? `<div class="card-body">
      <div class="dim-note">${icon('info')}<span><strong>Estes relatórios entram sozinhos na primeira carga.</strong> O Jaci consulta o PEC junto com a atualização automática e usa sempre o período do projeto (${esc(project.periodLabel || project.startDate || '')}), em blocos de até 3 meses. Os botões abaixo servem para buscar de novo quando você quiser.</span></div>

      <div class="dim-pec-sources">
        <article class="dim-pec-source">
          <div class="dim-pec-source-head">
            <div><strong>PC0005 — Procedimentos e quantidades</strong><span>Produção agregada, sem nomes de pacientes.</span></div>
            ${imported ? `<span class="tag green">importado</span>` : `<span class="tag gray">não importado</span>`}
          </div>
          <p class="tiny muted">Traz cada procedimento e quantas vezes foi realizado. É a base mais direta para a produção anual do dimensionamento. Odontologia e procedimentos médicos ficam fora da conta de enfermagem.</p>
          <div class="dim-pec-actions">
            <button class="btn btn-secondary btn-sm" data-dim-pec="import5" type="button" ${native ? '' : 'disabled title="Disponível no Jaci instalado"'}>${icon('download')}Buscar PC0005</button>
            ${imported ? `<button class="btn btn-ghost btn-sm" data-dim-pec="discard5" type="button">Descartar importação</button>` : ''}
          </div>
          ${imported ? `<p class="tiny muted">Última busca: ${esc(fmtDate(dimStampDate(imported.at)))} • ${Number(imported.rows.length).toLocaleString('pt-BR')} procedimentos${source.pec5AppliedAt ? ` • aplicado à produção em ${esc(fmtDate(dimStampDate(source.pec5AppliedAt)))}` : ''}.</p>` : `<p class="tiny muted">${native ? 'O PEC precisa do acesso do SissOnline já configurado.' : 'Disponível apenas no Jaci instalado.'}</p>`}
        </article>

        <article class="dim-pec-source">
          <div class="dim-pec-source-head">
            <div><strong>PC0004 — Pessoas por procedimento</strong><span>Confere CNS e nome completo nos cadastros.</span></div>
            ${report4 ? `<span class="tag green">conferido</span>` : `<span class="tag gray">não conferido</span>`}
          </div>
          <p class="tiny muted">Lista quem foi atendido em cada procedimento, com CNS e nome. O Jaci usa isso só para apontar pessoas que ainda não estão nos cadastros; a base não é alterada.</p>
          <div class="dim-pec-actions">
            <button class="btn btn-secondary btn-sm" data-dim-pec="import4" type="button" ${native ? '' : 'disabled title="Disponível no Jaci instalado"'}>${icon('users')}Conferir cadastros</button>
            ${report4 ? `<button class="btn btn-ghost btn-sm" data-dim-pec="clear4" type="button">Fechar conferência</button>` : ''}
          </div>
          ${report4 ? `<p class="tiny muted">${Number(report4.total).toLocaleString('pt-BR')} pessoas no período • ${Number(report4.found).toLocaleString('pt-BR')} já estão nos cadastros • ${Number(report4.missing.length).toLocaleString('pt-BR')} para conferir.</p>` : `<p class="tiny muted">${native ? 'A leitura pode demorar: é um relatório grande.' : 'Disponível apenas no Jaci instalado.'}</p>`}
        </article>

        <article class="dim-pec-source">
          <div class="dim-pec-source-head">
            <div><strong>Power BI — Procedimentos por profissional</strong><span>Vem do Power BI: procedimentos e quem realizou.</span></div>
            ${source.pbi ? `<span class="tag green">aprendido</span>` : `<span class="tag gray">aguardando a próxima carga</span>`}
          </div>
          <p class="tiny muted">O Jaci busca o painel <strong>MONITORAMENTO DE PROCEDIMENTOS LANÇADOS</strong> dentro do SissOnline, na mesma sessão do PEC. Se a exportação automática for recusada, use “Exportar dados” → <strong>Dados resumidos</strong> e traga o arquivo. O Jaci guarda as contagens por procedimento e os nomes com a ocupação de quem realizou; nomes de pacientes não entram.</p>
          <div class="dim-pec-actions">
            <button class="btn btn-secondary btn-sm" data-dim-pec="import-pbi-siss" type="button" ${native ? '' : 'disabled title="Disponível no Jaci instalado"'}>${icon('download')}Buscar no SissOnline</button>
            <button class="btn btn-ghost btn-sm" data-dim-pec="import-pbi" type="button">${icon('upload')}Trazer arquivo do SissOnline</button>
            ${source.pbi ? `<button class="btn btn-ghost btn-sm" data-dim-pec="discard-pbi" type="button">Esquecer histórico</button>` : ''}
          </div>
          <input type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" id="dim-pbi-file" hidden>
          <p class="tiny muted">A busca automática abre o painel numa janela oculta e não trava o Jaci. O arquivo continua valendo para quando o SissOnline recusar a exportação direta.</p>
          ${source.pbi ? `<p class="tiny muted">Planilha lida em ${esc(fmtDate(dimStampDate(source.pbi.at)))} • ${Number(source.pbi.rows.length).toLocaleString('pt-BR')} procedimentos com histórico${source.pbi.from ? ` • ${esc(source.pbi.from)} a ${esc(source.pbi.to)}` : ''}.</p>` : `<p class="tiny muted">Entra automaticamente na próxima carga; enquanto isso, a classificação usa o que o Jaci já sabe dos atendimentos.</p>`}
          ${source.pbi && Array.isArray(source.pbi.people) && source.pbi.people.length ? `<p class="tiny muted">${Number(source.pbi.people.length).toLocaleString('pt-BR')} ${source.pbi.people.length === 1 ? 'profissional' : 'profissionais'} no Power BI • ${Number(source.pbi.teamAdded || 0).toLocaleString('pt-BR')} acrescentado${Number(source.pbi.teamAdded || 0) === 1 ? '' : 's'} à equipe • ${Number(source.pbi.teamCovered || 0).toLocaleString('pt-BR')} já ${Number(source.pbi.teamCovered || 0) === 1 ? 'estava informado' : 'estavam informados'} pelo SISS, pelo Perfil ou pela equipe.</p>` : ''}
        </article>

        <article class="dim-pec-source">
          <div class="dim-pec-source-head">
            <div><strong>Power BI — Tempo de admissão e admissões</strong><span>Dois painéis que completam o dimensionamento.</span></div>
            ${source.tempoAmb && (state.sissDiagCatalog || (state.settings && state.settings.sissDiagMeta)) ? `<span class="tag green">lidos</span>` : `<span class="tag gray">aguardando a próxima carga</span>`}
          </div>
          <p class="tiny muted"><strong>Tempo de admissão e atendimento - AMB:</strong> traz a média de tempo por profissional e especialidade. Quando o recorte tiver uma coluna de código, só entram ${DIM_ADMISSAO_CODIGOS.join(', ')}; ficam de fora ${DIM_ADMISSAO_FORA.join(', ')}. <strong>Admissões da atenção básica e especializada:</strong> a página de diagnóstico, faixa etária e sexo completa CID-10/CIAP2/CIPESC/NANDA dos atendimentos que vieram só com o nome do diagnóstico.</p>
          <div class="dim-pec-actions">
            <button class="btn btn-secondary btn-sm" data-dim-pec="import-extras" type="button" ${native ? '' : 'disabled title="Disponível no Jaci instalado"'}>${icon('download')}Buscar no SissOnline</button>
            <button class="btn btn-ghost btn-sm" data-dim-pec="import-tempo-file" type="button">${icon('upload')}Tempo (arquivo)</button>
            <button class="btn btn-ghost btn-sm" data-dim-pec="import-admissoes-file" type="button">${icon('upload')}Admissões (arquivo)</button>
            ${(source.tempoAmb || state.sissDiagCatalog || (state.settings && state.settings.sissDiagMeta)) ? `<button class="btn btn-ghost btn-sm" data-dim-pec="discard-extras" type="button">Esquecer</button>` : ''}
          </div>
          <input type="file" accept=".xlsx,.csv,text/csv" id="dim-tempo-file" hidden>
          <input type="file" accept=".xlsx,.csv,text/csv" id="dim-admissoes-file" hidden>
          ${source.tempoAmb ? `<p class="tiny muted">Tempo de atendimento: ${Number((source.tempoAmb.rows || []).length).toLocaleString('pt-BR')} profissionais/especialidades lidos${source.tempoAmb.porCodigo && source.tempoAmb.porCodigo.length ? ` • códigos: ${source.tempoAmb.porCodigo.map(item => `${item.codigo}: ${Number(item.quantidade).toLocaleString('pt-BR')}${item.conta ? '' : ' (fora)'}`).join(' • ')}` : ` • ${Number((source.tempoAmb.porEspecialidade || []).length).toLocaleString('pt-BR')} especialidades`}.</p>` : ''}
          ${state.sissDiagCatalog ? `<p class="tiny muted">Admissões: ${Number(state.sissDiagCatalog.rows.length).toLocaleString('pt-BR')} combinações de diagnóstico, faixa e sexo • catálogo com ${dimDiagCatalogoResumo(state.sissDiagCatalog)}.</p>` : (state.settings && state.settings.sissDiagMeta ? `<p class="tiny muted">Admissões: ${Number(state.settings.sissDiagMeta.combinacoes || 0).toLocaleString('pt-BR')} combinações lidas em ${esc(fmtDate(dimStampDate(state.settings.sissDiagMeta.at)))} • ${dimDiagCatalogoResumo(null, state.settings.sissDiagMeta)} no catálogo.</p>` : '')}
        </article>
      </div>

      ${imported ? `<div class="dim-pec-result">
        <div class="dim-pec-result-head">
          <div><strong>PC0005 importado</strong><span class="tiny muted">${dimPecFmt(imported.from)} a ${dimPecFmt(imported.to)} • ${esc(imported.unidade || '')}</span></div>
          <div class="dim-pec-actions">
            <button class="btn ${dimPecFilter === 'unmapped' ? 'btn-primary' : 'btn-ghost'} btn-sm" data-dim-pec="filter" type="button">${dimPecFilter === 'unmapped' ? 'Mostrando só para conferir' : `Mostrar só para conferir${needsWork ? ` (${needsWork})` : ''}`}</button>
            <button class="btn btn-primary btn-sm" data-dim-pec="apply" type="button" ${totals.quantity > 0 ? '' : 'disabled'}>${icon('check')}Aplicar à produção</button>
          </div>
        </div>
        <div class="dim-pec-tiles">
          <div class="dim-pec-tile"><strong>${counted.toLocaleString('pt-BR')}</strong><span>procedimentos na conta</span></div>
          <div class="dim-pec-tile"><strong>${needsWork.toLocaleString('pt-BR')}</strong><span>para conferir</span></div>
          <div class="dim-pec-tile"><strong>${totals.quantity.toLocaleString('pt-BR')}</strong><span>quantidade classificada</span></div>
          ${outOfScope ? `<div class="dim-pec-tile"><strong>${outOfScope.toLocaleString('pt-BR')}</strong><span>fora da enfermagem</span></div>` : ''}
          ${autoIgnored ? `<div class="dim-pec-tile"><strong>${autoIgnored.toLocaleString('pt-BR')}</strong><span>só outras profissões</span></div>` : ''}
        </div>
        ${outOfScope ? `<p class="tiny muted">Odontologia e procedimentos médicos foram reconhecidos pelo nome e não entram na conta. Se algum item da enfermagem ficou de fora, classifique-o manualmente.</p>` : ''}
        ${autoIgnored ? `<p class="tiny muted">${autoIgnored.toLocaleString('pt-BR')} ${autoIgnored === 1 ? 'item aparece' : 'itens aparecem'} como “Não contar” porque, no Power BI, só outras profissões lançaram. Se algum for da enfermagem, troque o grupo e a categoria na tabela.</p>` : ''}
        <div class="dim-pec-table-wrap">
          <table class="dim-pec-table">
            <thead><tr><th>Procedimento</th><th>Qtd.</th><th>Grupo WISN</th><th>Categoria</th><th>Origem</th></tr></thead>
            <tbody>
              ${visible.length ? visible.map(row => dimPecRowHtml(row)).join('') : `<tr><td colspan="5" class="dim-pec-empty">${dimPecFilter === 'unmapped' ? 'Nada pendente: todos os itens da enfermagem já têm grupo e categoria.' : 'Nenhum procedimento importado.'}</td></tr>`}
            </tbody>
          </table>
        </div>
        <p class="tiny muted">A classificação fica guardada neste computador e vale para as próximas importações. “Aplicar à produção” substitui as quantidades dos grupos classificados; os demais grupos continuam como estão.</p>
      </div>` : ''}

      ${source.pbi ? dimPbiHtml(source.pbi) : ''}

      ${report4 ? dimPec4Html(report4) : ''}
    </div>` : ''}
  </section>`;
}

function dimPbiHtml(pbi) {
  const rows = Array.isArray(pbi.rows) ? pbi.rows : [];
  const nurse = rows.filter(row => row.category === 'enf').length;
  const tech = rows.filter(row => row.category === 'tec').length;
  const other = rows.filter(row => row.category === 'out').length;
  const top = rows.slice(0, 24);
  return `<div class="dim-pec-result dim-pbi-result">
    <div class="dim-pec-result-head">
      <div><strong>Histórico do Power BI</strong><span class="tiny muted">${Number(rows.length).toLocaleString('pt-BR')} procedimentos • ${esc(pbi.file || 'planilha exportada')}</span></div>
    </div>
    <div class="dim-pec-tiles">
      <div class="dim-pec-tile"><strong>${nurse.toLocaleString('pt-BR')}</strong><span>mais de enfermagem</span></div>
      <div class="dim-pec-tile"><strong>${tech.toLocaleString('pt-BR')}</strong><span>mais de técnico/auxiliar</span></div>
      <div class="dim-pec-tile"><strong>${other.toLocaleString('pt-BR')}</strong><span>de outras profissões</span></div>
    </div>
    <div class="dim-pec-table-wrap">
      <table class="dim-pec-table dim-pbi-table">
        <thead><tr><th>Procedimento</th><th>Enfermagem</th><th>Técnico/auxiliar</th><th>Outras</th><th>Leitura</th></tr></thead>
        <tbody>${top.map(row => {
          const share = dimPbiShare(row);
          const total = Number(row.enf || 0) + Number(row.tec || 0) + Number(row.other || 0);
          const coverage = total ? (Number(row.enf || 0) + Number(row.tec || 0)) / total : 0;
          const reading = row.category === 'out'
            ? 'fora da enfermagem'
            : `${DIM_CAT_SHORT[row.category]} ${dimPct(Math.max(share.enf, share.tec))} • ${dimPct(coverage)} pela enfermagem`;
          return `<tr>
            <td><span class="dim-proc-name">${esc(row.name)}</span></td>
            <td class="num">${Number(row.enf || 0).toLocaleString('pt-BR')}</td>
            <td class="num">${Number(row.tec || 0).toLocaleString('pt-BR')}</td>
            <td class="num">${Number(row.other || 0).toLocaleString('pt-BR')}</td>
            <td>${esc(reading)}</td>
          </tr>`;
        }).join('')}</tbody>
      </table>
    </div>
    ${rows.length > top.length ? `<p class="tiny muted">Mostrando os ${top.length} itens com mais registros. A classificação completa vale para todos.</p>` : ''}
    <p class="tiny muted">O histórico é uma média do que já foi lançado no PEC; ele sugere a categoria, mas você pode trocar item por item na tabela do PC0005.</p>
  </div>`;
}

function dimPecFmt(iso) {
  return iso ? String(iso).split('-').reverse().join('/') : '';
}

function dimPecRowHtml(row) {
  if (row.outOfScope) return '';
  const groupMissing = !dimPecGroupKnown(row.group);
  const categoryMissing = row.group !== 'ignore' && !row.category;
  const groupOptions = [
    `<option value=""${row.group === '' ? ' selected' : ''}>Escolher grupo</option>`,
    ...DIM_PROCEDURES.map(item => `<option value="${item.key}"${row.group === item.key ? ' selected' : ''}>${esc(item.short)}</option>`),
    `<option value="ignore"${row.group === 'ignore' ? ' selected' : ''}>Não contar</option>`
  ].join('');
  const categoryOptions = [
    `<option value=""${row.category === '' ? ' selected' : ''}>Escolher</option>`,
    `<option value="enf"${row.category === 'enf' ? ' selected' : ''}>Enfermeiro(a)</option>`,
    `<option value="tec"${row.category === 'tec' ? ' selected' : ''}>Técnico(a) / Auxiliar</option>`
  ].join('');
  const origem = row.saved
    ? `<span class="tag green">definido por você</span>`
    : row.suggestion.note
      ? `<span class="tag ${row.suggestion.source === 'pbi' ? 'purple' : 'blue'}">${row.suggestion.source === 'pbi' ? 'Power BI' : 'sugerido'}</span><span class="dim-pec-note">${esc(row.suggestion.note)}</span>`
      : `<span class="tag gray">sem histórico</span>`;
  return `<tr class="${groupMissing || categoryMissing ? 'is-pending' : ''}">
    <td><span class="dim-proc-name">${esc(row.name)}</span><span class="dim-proc-note">${esc(row.code || '')}</span></td>
    <td class="num">${row.quantity.toLocaleString('pt-BR')}</td>
    <td><select class="select dim-pec-select" data-dim-pec-group="${esc(row.name)}">${groupOptions}</select></td>
    <td><select class="select dim-pec-select" data-dim-pec-cat="${esc(row.name)}">${categoryOptions}</select></td>
    <td class="dim-pec-origin">${origem}</td>
  </tr>`;
}

function dimPec4Html(report) {
  const missing = report.missing.slice(0, 30);
  return `<div class="dim-pec-result dim-pec4">
    <div class="dim-pec-result-head">
      <div><strong>PC0004 — conferência de cadastros</strong><span class="tiny muted">${dimPecFmt(report.from)} a ${dimPecFmt(report.to)} • ${esc(report.unidade || '')}</span></div>
      <div class="dim-pec-actions">
        ${report.missing.length ? `<button class="btn btn-secondary btn-sm" data-dim-pec="download4" type="button">${icon('download')}Baixar lista (${report.missing.length})</button>` : ''}
      </div>
    </div>
    <div class="dim-pec-tiles">
      <div class="dim-pec-tile"><strong>${report.total.toLocaleString('pt-BR')}</strong><span>pessoas no relatório</span></div>
      <div class="dim-pec-tile"><strong>${report.found.toLocaleString('pt-BR')}</strong><span>já nos cadastros</span></div>
      <div class="dim-pec-tile"><strong>${report.missing.length.toLocaleString('pt-BR')}</strong><span>para conferir</span></div>
    </div>
    ${report.missing.length ? `<div class="dim-pec-table-wrap">
      <table class="dim-pec-table dim-pec4-table">
        <thead><tr><th>Nome no PEC</th><th>CNS</th><th>Cadastro</th><th>Último procedimento</th></tr></thead>
        <tbody>${missing.map(person => `<tr>
          <td>${esc(person.name || 'sem nome')}</td>
          <td class="num">${esc(person.cns || '—')}</td>
          <td class="num">${esc(person.cadastro || '—')}</td>
          <td><span class="dim-proc-name">${esc(person.procedure || '—')}</span><span class="dim-proc-note">${esc(person.date || '')}</span></td>
        </tr>`).join('')}</tbody>
      </table>
    </div>
    ${report.missing.length > missing.length ? `<p class="tiny muted">Mostrando as ${missing.length} primeiras de ${report.missing.length}. A lista completa sai no arquivo CSV.</p>` : ''}` : `<div class="dim-note">${icon('check-circle')}<span>Todas as pessoas do relatório já aparecem nos cadastros.</span></div>`}
    <p class="tiny muted">O Jaci não altera os cadastros sozinho. Use a lista para completar CNS, nome ou vínculo com a equipe.</p>
  </div>`;
}

/* ---------- análise do PC0004 ---------- */

function dimPec4Analyze(records, meta) {
  const people = new Map();
  (records || []).forEach(record => {
    if (!record) return;
    const cns = String(record.cns || '').replace(/\D/g, '');
    const cadastro = String(record.cadastro || '').replace(/\D/g, '');
    const name = String(record.patient || '').replace(/\s+/g, ' ').trim();
    const key = cns ? `s:${cns}` : cadastro ? `n:${cadastro}` : name ? `u:${dimNorm(name)}` : '';
    if (!key || key === 'u:') return;
    const current = people.get(key) || { name, cns, cadastro, procedure: '', date: '', count: 0 };
    if (!current.name && name) current.name = name;
    if (!current.cns && cns) current.cns = cns;
    if (!current.cadastro && cadastro) current.cadastro = cadastro;
    current.count += 1;
    if (!current.date || String(record.date || '') >= current.date) {
      current.date = String(record.date || '');
      current.procedure = String(record.procedure || '').trim();
    }
    people.set(key, current);
  });

  const byCns = new Set();
  const byCadastro = new Set();
  const byName = new Set();
  (typeof PATIENTS !== 'undefined' ? PATIENTS : []).forEach(patient => {
    if (!patient) return;
    const cns = String(patient.cns || '').replace(/\D/g, '');
    const cadastro = String(patient.cadastro || '').replace(/\D/g, '');
    if (cns) byCns.add(cns);
    if (cadastro) byCadastro.add(cadastro);
    if (patient.name) byName.add(dimNorm(patient.name));
  });

  const missing = [];
  let found = 0;
  people.forEach(person => {
    const match = (person.cns && byCns.has(person.cns))
      || (person.cadastro && byCadastro.has(person.cadastro))
      || (person.name && byName.has(dimNorm(person.name)));
    if (match) { found += 1; return; }
    missing.push({
      name: person.name,
      cns: person.cns,
      cadastro: person.cadastro,
      procedure: person.procedure,
      date: person.date ? String(person.date).split('-').reverse().join('/') : ''
    });
  });
  missing.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR'));
  return {
    at: new Date().toISOString(),
    from: meta.from,
    to: meta.to,
    unidade: meta.unidade || '',
    total: people.size,
    found,
    missing
  };
}

/* ---------- importação ---------- */

function dimPecUnitDefault(project) {
  return String(
    (state.integrations && state.integrations.siss && state.integrations.siss.unit) ||
    (state.integrations && state.integrations.sissauto && state.integrations.sissauto.unidade) ||
    (project && project.unitName) ||
    ''
  ).trim();
}
function dimPecAccess() {
  const lote = typeof sissAcessoLote === 'function' ? sissAcessoLote() : null;
  if (lote && lote.user && lote.password && lote.challenge) return lote;
  const acesso = typeof sissAccessLoad === 'function' ? sissAccessLoad() : null;
  return acesso && acesso.user ? acesso : null;
}
function dimPecPeriodProblem(project) {
  if (!dimParseIso(project.startDate) || !dimParseIso(project.endDate) || project.endDate < project.startDate) {
    return 'Confira o período do dimensionamento antes de buscar o relatório.';
  }
  return '';
}

/* As buscas do SissOnline usam uma janela só. Em vez de recusar o segundo
   pedido, ele espera na fila e começa quando o anterior terminar. A fila
   devolve uma promessa que resolve quando a tarefa termina. */
function dimPecEnfileirar(rotulo, tarefa) {
  const vaiEsperar = dimPecFilaRodando || dimPecBusy || dimPecFila.length > 0;
  let resolver;
  let rejeitar;
  const promessa = new Promise((resolve, reject) => { resolver = resolve; rejeitar = reject; });
  dimPecFila.push({ rotulo, tarefa, resolver, rejeitar });
  if (vaiEsperar && typeof toast === 'function') toast(`${rotulo} entrou na fila.`);
  dimPecRodarFila();
  return promessa;
}
/* Espera a janela do SissOnline ficar livre. Assim um pedido feito no meio
   de outro não é recusado: ele aguarda a vez e segue depois. */
async function dimPecWaitIdle() {
  let voltas = 0;
  while (dimPecBusy && voltas < 600) {
    await new Promise(resolve => setTimeout(resolve, 500));
    voltas += 1;
  }
}
async function dimPecRodarFila() {
  if (dimPecFilaRodando) return;
  dimPecFilaRodando = true;
  while (dimPecFila.length) {
    const item = dimPecFila.shift();
    try {
      const resultado = await item.tarefa();
      if (typeof item.resolver === 'function') item.resolver(resultado);
    } catch (error) {
      console.warn('Busca do PEC na fila:', error);
      if (typeof item.rejeitar === 'function') item.rejeitar(error);
    }
  }
  dimPecFilaRodando = false;
}
function dimPecOpenImport(kind) {
  dimPecRun(kind);
}

/* O PEC responde melhor em janelas curtas. Divide o período do projeto em
   blocos de até 3 meses; um projeto sem período (ou curto) vira um só bloco. */
function dimPecChunks(from, to) {
  const dia = data => {
    const p = n => String(n).padStart(2, '0');
    return `${data.getFullYear()}-${p(data.getMonth() + 1)}-${p(data.getDate())}`;
  };
  const inicio = new Date(`${from}T12:00:00`);
  const fim = new Date(`${to}T12:00:00`);
  if (!from || !to || isNaN(inicio) || isNaN(fim) || inicio > fim) return [{ from, to }];
  const blocos = [];
  let cursor = inicio;
  while (cursor <= fim) {
    const proximo = new Date(cursor);
    proximo.setMonth(proximo.getMonth() + 3);
    proximo.setDate(proximo.getDate() - 1);
    const fecha = proximo > fim ? fim : proximo;
    blocos.push({ from: dia(cursor), to: dia(fecha) });
    const depois = new Date(fecha);
    depois.setDate(depois.getDate() + 1);
    cursor = depois;
  }
  return blocos;
}

/* Contas que já provaram acesso ao relatório pedido, da que dá menos
   trabalho para a que ainda não tem resultado conhecido. Inclui principal e
   apoio salvas nos dois formatos, sem exigir que a principal veja tudo. */
function dimPecAccountCandidates(preferCode) {
  /* Durante o lote paralelo todas as abas usam a mesma conta escolhida para
     a sessão. Nunca troca de cartão no meio para não derrubar os cookies. */
  const loteAtivo = typeof sissAcessoLote === 'function' ? sissAcessoLote() : null;
  if (loteAtivo && loteAtivo.user && loteAtivo.password && loteAtivo.challenge) {
    return [loteAtivo];
  }
  const lista = [];
  const vistos = new Set();
  const push = item => {
    if (!item || !item.user || vistos.has(item.user)) return;
    if (typeof sissAccessComplete === 'function' && !sissAccessComplete(item)) return;
    vistos.add(item.user);
    lista.push(item);
  };
  if (typeof sissAccountRead === 'function') {
    push(sissAccountRead('principal'));
    push(sissAccountRead('apoio'));
  }
  if (typeof sissAccessLoad === 'function') push(sissAccessLoad());
  if (typeof sissExtraLoad === 'function') push(sissExtraLoad());
  const score = item => {
    const caps = item && item.caps && typeof item.caps === 'object' ? item.caps : {};
    const mapa = typeof sissCapsAtendimentoCodigos === 'function' ? sissCapsAtendimentoCodigos(caps) : {};
    let total = 0;
    if (preferCode && preferCode !== 'extras') {
      if (mapa[preferCode] === true) total += 8;
      else if (mapa[preferCode] === false) total -= 8;
    }
    if (preferCode === 'PC0004' || preferCode === 'PC0005') {
      if (caps.atendimentos === true) total += 2;
      else if (caps.atendimentos === false) total -= 2;
    }
    if (preferCode === 'procedimentos') {
      if (caps.procedimentos === true) total += 4;
      else if (caps.procedimentos === false) total -= 4;
    }
    if (preferCode === 'extras') {
      if (caps.tempoAmb === true) total += 4;
      else if (caps.tempoAmb === false) total -= 4;
      if (caps.admissoes === true) total += 4;
      else if (caps.admissoes === false) total -= 4;
    }
    return total;
  };
  return lista
    .map((item, index) => ({ item, index, score: score(item) }))
    .sort((a, b) => (b.score - a.score) || (a.index - b.index))
    .map(entry => entry.item);
}
function dimPecAccessFor(codigo) {
  const lista = dimPecAccountCandidates(codigo);
  return lista[0] || dimPecAccess();
}

/* Lê um relatório do PEC usando a janela oculta do SissOnline. Devolve o
   texto (um bloco) ou as linhas já somadas (vários blocos); quem chama decide
   o que guardar. Se uma conta não vê o relatório, tenta a outra conta salva. */
async function dimPecCapture(kind, onStep, unitOverride, acessoFixo) {
  const project = dimEnsure();
  const codigo = kind === '4' ? 'PC0004' : 'PC0005';
  const loteAtivo = typeof sissAcessoLote === 'function' ? sissAcessoLote() : null;
  /* Com conta fixa (lote paralelo) todas as tarefas usam o mesmo cartão;
     não escolhe outra conta por conta própria. */
  const candidatos = (acessoFixo && acessoFixo.user)
    ? [acessoFixo]
    : dimPecAccountCandidates(codigo);
  if (!candidatos.length && !(loteAtivo && loteAtivo.user) && !(acessoFixo && acessoFixo.user)) {
    const antigo = dimPecAccess();
    if (antigo) candidatos.push(antigo);
  }
  if (!candidatos.length) throw new Error('Salve o cartão, a senha e o desafio do SissOnline antes de buscar o relatório do PEC.');
  const unidade = String(unitOverride || dimPecUnitDefault(project)).trim();
  const from = project.startDate;
  const to = project.endDate;
  const blocos = dimPecChunks(from, to);
  const capturar = async (acesso, bloco, rotulo) => {
    if (typeof onStep === 'function') onStep(`${rotulo}Entrando no SissOnline para ler o ${codigo}…`);
    const resposta = await sissNativeAtendimentos({
      user: acesso.user,
      password: acesso.password,
      challenge: acesso.challenge,
      from: bloco.from,
      to: bloco.to,
      unidade,
      codigos: codigo,
      jobKey: typeof sissProximoJob === 'function' ? sissProximoJob('pec-' + codigo.toLowerCase()) : undefined,
      onStep: mensagem => { if (typeof onStep === 'function') onStep(`${rotulo}${mensagem}`); }
    });
    const relatorio = (resposta.relatorios || []).find(item => item && item.codigo === codigo);
    if (!relatorio || !relatorio.texto) {
      throw new Error((relatorio && relatorio.erro) || `O PEC não devolveu o ${codigo} em ${bloco.from} a ${bloco.to}.`);
    }
    return relatorio.texto;
  };
  const falhas = [];
  for (const acesso of candidatos) {
    try {
      if (blocos.length <= 1) {
        const texto = await capturar(acesso, blocos[0] || { from, to }, '');
        return { codigo, texto, unidade, from, to };
      }
      /* Vários blocos do mesmo relatório podem ser lidos em abas
         diferentes; a junção é feita na ordem cronológica dos blocos. */
      const leituras = new Array(blocos.length);
      const totalAbas = Math.max(1, Math.min(
        blocos.length,
        typeof sissConcorrenciaSiss === 'function' ? sissConcorrenciaSiss() : 1
      ));
      let proximo = 0;
      const trabalhadores = [];
      for (let t = 0; t < totalAbas; t += 1) {
        trabalhadores.push((async () => {
          while (true) {
            const indice = proximo;
            proximo += 1;
            if (indice >= blocos.length) return;
            const bloco = blocos[indice];
            const rotulo = `Bloco ${indice + 1} de ${blocos.length} (${bloco.from} a ${bloco.to}) — `;
            try {
              const texto = await capturar(acesso, bloco, rotulo);
              leituras[indice] = { ok: true, bloco, texto };
            } catch (error) {
              leituras[indice] = { ok: false, bloco, erro: String(error && error.message || error) };
            }
          }
        })());
      }
      await Promise.all(trabalhadores);
      const linhas5 = new Map();
      const registros4 = [];
      for (let indice = 0; indice < blocos.length; indice += 1) {
        const leitura = leituras[indice];
        const bloco = leitura && leitura.bloco ? leitura.bloco : blocos[indice];
        if (!leitura || !leitura.ok) {
          throw new Error((leitura && leitura.erro)
            || `O PEC não devolveu o ${codigo} em ${bloco.from} a ${bloco.to}.`);
        }
        const texto = leitura.texto;
        if (codigo === 'PC0005') {
          dimPecParse5(texto).forEach(row => {
            const atual = linhas5.get(row.code);
            if (atual) atual.quantity += row.quantity;
            else linhas5.set(row.code, { ...row });
          });
        } else if (typeof atdParseRelatorio === 'function') {
          const parsed = atdParseRelatorio('PC0004', texto, { unidade, from: bloco.from, to: bloco.to });
          (parsed.registros || []).forEach(item => registros4.push(item));
        }
      }
      return {
        codigo,
        unidade,
        from,
        to,
        rows5: codigo === 'PC0005' ? [...linhas5.values()] : [],
        registros4
      };
    } catch (error) {
      const mensagem = String(error && error.message || error).slice(0, 160);
      falhas.push(`${typeof sissMaskUser === 'function' ? sissMaskUser(acesso.user) : 'conta'}: ${mensagem}`);
      if (typeof sissMarkCapability === 'function' && /não apareceu|nao apareceu|não viu|nao viu|não encontrado/i.test(mensagem)) {
        /* Mantém a capacidade como desconhecida: a mensagem pode ser falha
           temporária do SissOnline. */
      }
    }
  }
  throw new Error(falhas.join(' • ') || `O PEC não devolveu o ${codigo}.`);
}

function dimPecStore(captura) {
  const project = dimEnsure();
  if (captura.codigo === 'PC0004') {
    const registros = Array.isArray(captura.registros4) && captura.registros4.length
      ? captura.registros4
      : (typeof atdParseRelatorio === 'function'
        ? (atdParseRelatorio('PC0004', captura.texto, { unidade: captura.unidade, from: captura.from, to: captura.to }).registros || [])
        : []);
    if (!registros.length) throw new Error('O PC0004 veio sem pessoas reconhecíveis.');
    dimPec4Result = dimPec4Analyze(registros, { from: captura.from, to: captura.to, unidade: captura.unidade });
    project.source = project.source || {};
    project.source.pec4 = dimPec4Result;
    dimTouch();
    if (typeof sissReportRemember === 'function') {
      sissReportRemember('PC0004', { from: captura.from, to: captura.to, registros: registros.length, origem: 'PEC (pedido no dimensionamento)' });
    }
    return registros.length;
  }
  const rows = Array.isArray(captura.rows5) && captura.rows5.length
    ? captura.rows5
    : dimPecParse5(captura.texto);
  if (!rows.length) throw new Error('O PC0005 veio sem procedimentos reconhecíveis.');
  project.source = project.source || {};
  project.source.pec5 = { at: new Date().toISOString(), from: captura.from, to: captura.to, unidade: captura.unidade, rows };
  project.source.pec5AppliedAt = '';
  dimTouch();
  if (typeof sissReportRemember === 'function') {
    sissReportRemember('PC0005', { from: captura.from, to: captura.to, registros: rows.length, origem: 'PEC (pedido no dimensionamento)' });
  }
  return rows.length;
}

/* Busca avulsa de um relatório. Fica na barra de trabalhos da lateral e não
   trava a tela: a pessoa pode continuar no Jaci enquanto o PEC responde. */
function dimPecRun(kind) {
  const codigo = kind === '4' ? 'PC0004' : 'PC0005';
  dimPecEnfileirar(`Busca do ${codigo}`, () => dimPecRunNow(kind));
}
async function dimPecRunNow(kind) {
  await dimPecWaitIdle();
  const codigo = kind === '4' ? 'PC0004' : 'PC0005';
  const jobId = `dim-pec-${kind}`;
  dimPecBusy = true;
  if (typeof jaciJobStart === 'function') jaciJobStart(jobId, `Lendo ${codigo} no PEC`);
  const passo = mensagem => {
    if (typeof jaciJobUpdate === 'function') jaciJobUpdate(jobId, null, mensagem);
  };
  if (typeof sissAguardarLeituraLivre === 'function') {
    await sissAguardarLeituraLivre(() => passo(`Esperando a leitura do SISS terminar para buscar o ${codigo}…`));
  }
  if (typeof sissNativeAvailable !== 'function' || !sissNativeAvailable()) {
    toast('A busca no PEC só funciona no Jaci instalado.', 'error');
    dimPecBusy = false;
    if (typeof jaciJobFinish === 'function') jaciJobFinish(jobId, 'Recurso disponível só no Jaci instalado', false);
    return;
  }
  const project = dimEnsure();
  const problema = dimPecPeriodProblem(project);
  if (problema) {
    toast(problema, 'error');
    dimPecBusy = false;
    if (typeof jaciJobFinish === 'function') jaciJobFinish(jobId, problema, false);
    return;
  }
  if (!dimPecAccess()) {
    dimPecBusy = false;
    if (typeof jaciJobFinish === 'function') jaciJobFinish(jobId, 'Falta o acesso ao SissOnline', false);
    showModal({
      title: 'Falta o acesso ao SissOnline',
      size: 'modal-sm',
      body: `<div class="stack"><div class="note">${icon('lock')}<span>Salve o cartão, a senha e o desafio do SissOnline antes de buscar o relatório do PEC.</span></div></div>`,
      foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>
        <button class="btn btn-primary" data-action="siss-settings" type="button">${icon('settings')}Configurar acesso</button>`
    });
    return;
  }
  try {
    passo(`Entrando no SissOnline para ler o ${codigo}…`);
    const captura = await dimPecCapture(kind, passo);
    const total = dimPecStore(captura);
    if (typeof jaciJobFinish === 'function') {
      jaciJobFinish(jobId, `${codigo} pronto: ${Number(total).toLocaleString('pt-BR')} linha${total === 1 ? '' : 's'}`);
    }
    toast(kind === '4'
      ? 'Conferência de cadastros pronta.'
      : `${Number(total).toLocaleString('pt-BR')} procedimentos importados. Classifique e aplique à produção.`);
  } catch (error) {
    const mensagem = String(error && error.message || error);
    if (typeof jaciJobFinish === 'function') jaciJobFinish(jobId, mensagem, false);
    toast(`Não foi possível ler o ${codigo}: ${mensagem}`, 'error');
  } finally {
    dimPecBusy = false;
    render();
  }
}

/* Chamado pelos botões "Preencher com o SISS" e "Buscar no SISS e na equipe".
   Consulta PC0005, PC0004 e usa o histórico do Power BI já aprendido. Tudo
   em segundo plano, com a barra de progresso da lateral. */
async function dimPecPullAll({ include4 = true, include5 = true, includePbi = true, jobId = 'dim-pec-all', skipWait = false, lote = false } = {}) {
  if (!skipWait) await dimPecWaitIdle();
  if (typeof sissNativeAvailable !== 'function' || !sissNativeAvailable()) return false;
  const project = dimEnsure();
  if (dimPecPeriodProblem(project)) return false;
  /* Pode rodar só com a conta de apoio: qualquer conta salva que leia o
     relatório serve, sem exigir que a principal tenha acesso. Uma única
     conta é escolhida para as quatro leituras paralelas: todas as abas
     compartilham a mesma sessão WebView2 e nunca alternam de cartão. */
  const loteAtivo = typeof sissAcessoLote === 'function' ? sissAcessoLote() : null;
  let contaFixa = (loteAtivo && loteAtivo.user) ? loteAtivo : null;
  if (!contaFixa && typeof sissEscolherContaUnica === 'function') {
    contaFixa = sissEscolherContaUnica(dimPecAccess());
  }
  if (!contaFixa || !contaFixa.user) {
    contaFixa = dimPecAccountCandidates('PC0005')[0]
      || dimPecAccountCandidates('PC0004')[0]
      || null;
  }
  if (!contaFixa || !contaFixa.user) return false;
  dimPecBusy = true;
  if (typeof jaciJobStart === 'function') jaciJobStart(jobId, 'Buscando os relatórios do PEC');
  const passo = mensagem => {
    if (typeof jaciJobUpdate === 'function') jaciJobUpdate(jobId, null, mensagem);
  };
  if (!skipWait && !lote && typeof sissAguardarLeituraLivre === 'function') {
    await sissAguardarLeituraLivre(() => passo('Aguardando a leitura do SISS que já está em andamento…'));
  }
  const falhas = [];
  const itens = {};
  let lidos = 0;
  const lembrarErro = (codigo, erro) => {
    if (typeof sissReportRemember === 'function') sissReportRemember(codigo, { erro: String(erro || '').slice(0, 140) });
  };
  const coletas = {};
  try {
    /* PC0005, PC0004, Power BI e os relatórios novos são independentes: as
       abas leem em paralelo, cada uma no seu login já compartilhado. A
       coleta não altera o projeto; a gravação acontece depois, em ordem. */
    const tarefas = [];
    if (include5) {
      tarefas.push((async () => {
        try {
          passo('Lendo o PC0005 — procedimentos e quantidades…');
          coletas.PC0005 = { ok: true, captura: await dimPecCapture('5', passo, null, contaFixa) };
        } catch (error) {
          coletas.PC0005 = { ok: false, erro: String(error && error.message || error) };
        }
      })());
    }
    if (include4) {
      tarefas.push((async () => {
        try {
          passo('Lendo o PC0004 — pessoas por procedimento…');
          coletas.PC0004 = { ok: true, captura: await dimPecCapture('4', passo, null, contaFixa) };
        } catch (error) {
          coletas.PC0004 = { ok: false, erro: String(error && error.message || error) };
        }
      })());
    }
    if (includePbi) {
      tarefas.push((async () => {
        try {
          passo('Lendo o Power BI — procedimentos por profissional…');
          coletas.PROCEDIMENTOS = { ok: true, captura: await dimPbiCapturarProcedimentosSiss(passo, contaFixa) };
        } catch (error) {
          coletas.PROCEDIMENTOS = { ok: false, erro: String(error && error.message || error) };
        }
      })());
      tarefas.push((async () => {
        try {
          passo('Lendo o Power BI — tempo de admissão e diagnósticos…');
          coletas.EXTRAS = { ok: true, captura: await dimPbiCapturarExtrasSiss(passo, contaFixa) };
        } catch (error) {
          coletas.EXTRAS = { ok: false, erro: String(error && error.message || error) };
        }
      })());
    }
    await Promise.all(tarefas);

    if (include5) {
      const coleta = coletas.PC0005 || { ok: false, erro: 'leitura não concluída' };
      if (coleta.ok) {
        try {
          dimPecStore(coleta.captura);
          itens.PC0005 = true;
          lidos += 1;
        } catch (error) {
          const motivo = String(error && error.message || error);
          itens.PC0005 = false;
          falhas.push(`PC0005: ${motivo}`);
          lembrarErro('PC0005', motivo);
        }
      } else {
        const motivo = String(coleta.erro || 'leitura não concluída');
        itens.PC0005 = false;
        falhas.push(`PC0005: ${motivo}`);
        lembrarErro('PC0005', motivo);
      }
    }
    if (include4) {
      const coleta = coletas.PC0004 || { ok: false, erro: 'leitura não concluída' };
      if (coleta.ok) {
        try {
          dimPecStore(coleta.captura);
          itens.PC0004 = true;
          lidos += 1;
        } catch (error) {
          const motivo = String(error && error.message || error);
          itens.PC0004 = false;
          falhas.push(`PC0004: ${motivo}`);
          lembrarErro('PC0004', motivo);
        }
      } else {
        const motivo = String(coleta.erro || 'leitura não concluída');
        itens.PC0004 = false;
        falhas.push(`PC0004: ${motivo}`);
        lembrarErro('PC0004', motivo);
      }
    }
    if (includePbi) {
      const coletaProc = coletas.PROCEDIMENTOS || { ok: false, erro: 'leitura não concluída' };
      if (coletaProc.ok) {
        try {
          dimPbiAplicarProcedimentosSiss(coletaProc.captura);
          itens.PROCEDIMENTOS = true;
          lidos += 1;
        } catch (error) {
          const motivo = String(error && error.message || error);
          itens.PROCEDIMENTOS = false;
          falhas.push(`Power BI: ${motivo}`);
          lembrarErro('PROCEDIMENTOS', motivo);
        }
      } else {
        const motivo = String(coletaProc.erro || 'leitura não concluída');
        itens.PROCEDIMENTOS = false;
        falhas.push(`Power BI: ${motivo}`);
        lembrarErro('PROCEDIMENTOS', motivo);
      }
      dimPbiExtrasUltimo = { tempo: false, admissoes: false, faltando: [] };
      try {
        const coletaExtra = coletas.EXTRAS || { ok: false, erro: 'leitura não concluída' };
        if (!coletaExtra.ok) throw new Error(coletaExtra.erro || 'O SissOnline não devolveu os relatórios novos.');
        dimPbiAplicarExtrasSiss(coletaExtra.captura);
        const tempoOk = Boolean(dimPbiExtrasUltimo && dimPbiExtrasUltimo.tempo);
        const admissoesOk = Boolean(dimPbiExtrasUltimo && dimPbiExtrasUltimo.admissoes);
        itens['TEMPO-AMB'] = tempoOk;
        itens.ADMISSOES = admissoesOk;
        if (tempoOk) lidos += 1;
        else {
          falhas.push('TEMPO-AMB: não veio');
          lembrarErro('TEMPO-AMB', 'O SissOnline não devolveu o relatório de tempo de admissão.');
        }
        if (admissoesOk) lidos += 1;
        else {
          falhas.push('ADMISSOES: não veio');
          lembrarErro('ADMISSOES', 'O SissOnline não devolveu o relatório de admissões.');
        }
      } catch (error) {
        const motivo = String(error && error.message || error);
        itens['TEMPO-AMB'] = false;
        itens.ADMISSOES = false;
        falhas.push(`Power BI (novos): ${motivo}`);
        lembrarErro('TEMPO-AMB', motivo);
        lembrarErro('ADMISSOES', motivo);
      }
    }
  } finally {
    dimPecUltimoResultado = {
      at: new Date().toISOString(),
      lidos,
      falhas: falhas.slice(),
      itens: { ...itens }
    };
    dimPecBusy = false;
    if (typeof jaciJobFinish === 'function') {
      jaciJobFinish(jobId, falhas.length ? falhas.join(' • ') : `${lidos} relatório${lidos === 1 ? '' : 's'} do PEC pronto${lidos === 1 ? '' : 's'}`, falhas.length === 0);
    }
    render();
  }
  if (falhas.length) toast(`PEC: ${falhas[0]}`, 'error');
  return lidos > 0;
}

function dimPecApplySilent() {
  const project = dimEnsure();
  const rows = dimPecUsableRows(project);
  if (!rows.length) return false;
  const totals = dimPecTotals(rows);
  DIM_CATEGORIES.forEach(key => {
    Object.keys(totals.sums[key]).forEach(group => {
      project.categories[key].production[group] = totals.sums[key][group];
    });
  });
  project.source = project.source || {};
  project.source.pec5AppliedAt = new Date().toISOString();
  project.reviewedAt = '';
  dimTouch();
  return true;
}

function dimPecAutoFromButtons(scope) {
  if (!dimPecAccess()) return;
  dimPecEnfileirar('Relatórios do PEC', () => dimPecAutoFromButtonsNow(scope));
}
async function dimPecAutoFromButtonsNow(scope, options = {}) {
  const ok = await dimPecPullAll({
    include4: true,
    include5: true,
    jobId: 'dim-pec-all',
    skipWait: Boolean(options && options.skipWait),
    lote: Boolean(options && options.lote)
  });
  if (!ok) return false;
  const project = dimEnsure();
  const historico = project.source && project.source.pbi ? project.source.pbi : null;
  if (scope === 'production' && dimPecApplySilent()) {
    toast(`PC0005 aplicado à produção${historico ? ' com o histórico do Power BI' : ''}. Confira os itens sem grupo.`);
    render();
  } else if (scope === 'team') {
    toast('Relatórios do PEC atualizados junto com a equipe.');
    render();
  }
  return true;
}

/* ---------- aplicar à produção ---------- */

function dimPecApply() {
  const project = dimEnsure();
  const rows = dimPecUsableRows(project);
  const totals = dimPecTotals(rows);
  if (!rows.length) {
    toast('Classifique ao menos um procedimento antes de aplicar.', 'error');
    return;
  }
  const linhas = DIM_CATEGORIES.map(key => {
    const groups = Object.keys(totals.sums[key]);
    if (!groups.length) return '';
    return `<li><strong>${esc(DIM_CAT_LABEL[key])}</strong>: ${groups.map(group => `${esc(dimPecGroupLabel(group))} (${totals.sums[key][group].toLocaleString('pt-BR')})`).join(', ')}.</li>`;
  }).filter(Boolean).join('');
  showModal({
    title: 'Aplicar o PC0005 à produção',
    subtitle: `${rows.length} procedimento${rows.length === 1 ? '' : 's'} classificado${rows.length === 1 ? '' : 's'}`,
    size: 'modal-md',
    body: `<div class="stack">
      <p class="small muted">As quantidades abaixo vão substituir os valores atuais dos grupos correspondentes. Os grupos que não aparecem ficam como estão.</p>
      <ul class="dim-pec-apply-list">${linhas}</ul>
      <div class="note">${icon('info')}<span>Confira se o período do PC0005 é o mesmo do dimensionamento e se nenhum procedimento importante ficou sem grupo. O tempo por procedimento continua o da etapa 3.</span></div>
    </div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" data-dim-pec="apply-confirm" type="button">${icon('check')}Aplicar à produção</button>`
  });
}
function dimPecApplyConfirm() {
  const project = dimEnsure();
  const rows = dimPecUsableRows(project);
  const totals = dimPecTotals(rows);
  DIM_CATEGORIES.forEach(key => {
    Object.keys(totals.sums[key]).forEach(group => {
      project.categories[key].production[group] = totals.sums[key][group];
    });
  });
  project.source = project.source || {};
  project.source.pec5AppliedAt = new Date().toISOString();
  project.reviewedAt = '';
  dimTouch();
  closeModal();
  render();
  toast('Produção atualizada com o PC0005. Confira os tempos e o resultado.');
}

function dimPecDiscard5() {
  const project = dimEnsure();
  showModal({
    title: 'Descartar o PC0005 importado',
    size: 'modal-sm',
    body: `<p class="small muted">Os procedimentos importados e a classificação usada nesta importação saem deste projeto. A classificação guardada no computador continua para as próximas.</p>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-danger" data-dim-pec="discard5-confirm" type="button">Descartar</button>`
  });
}

function dimPecDownload4() {
  const report = dimPecReport4(dimEnsure());
  if (!report || !report.missing.length) { toast('Não há pessoas para conferir.', 'error'); return; }
  const linhas = [
    ['Nome no PEC', 'CNS', 'Cadastro', 'Último procedimento', 'Última data'].map(csvCell).join(';'),
    ...report.missing.map(person => [
      person.name, person.cns, person.cadastro, person.procedure, person.date
    ].map(csvCell).join(';'))
  ];
  downloadFile('jaci-cadastros-a-completar.csv', `\ufeff${linhas.join('\r\n')}`, 'text/csv;charset=utf-8');
  toast('Lista baixada. Nada foi enviado para fora do computador.');
}

/* ---------- eventos ---------- */

document.addEventListener('change', event => {
  if (state.page !== 'dimensionamento') return;
  const group = event.target.closest('[data-dim-pec-group]');
  if (group) {
    dimPecSaveRow(group.dataset.dimPecGroup, { group: String(group.value || '') });
    dimPecRerender();
    return;
  }
  const category = event.target.closest('[data-dim-pec-cat]');
  if (category) {
    dimPecSaveRow(category.dataset.dimPecCat, { category: String(category.value || '') });
    dimPecRerender();
  }
});

function dimPecRerender() {
  const y = window.scrollY;
  render();
  requestAnimationFrame(() => window.scrollTo(0, y));
}

document.addEventListener('change', event => {
  if (event.target && event.target.id === 'dim-pbi-file') {
    dimPbiImportFile(event.target.files && event.target.files[0]);
    return;
  }
  if (event.target && event.target.id === 'dim-tempo-file') {
    dimPbiImportTempo(event.target.files && event.target.files[0]);
    return;
  }
  if (event.target && event.target.id === 'dim-admissoes-file') {
    dimPbiImportAdmissoes(event.target.files && event.target.files[0]);
    return;
  }
});

async function dimPbiImportFile(file) {
  if (!file) return;
  const project = dimEnsure();
  try {
    const raw = await dimPbiReadFile(file);
    dimPbiStoreRaw(raw, file.name);
  } catch (error) {
    showModal({
      title: 'Não foi possível ler o arquivo',
      size: 'modal-md',
      body: `<div class="stack">
        <div class="note">${icon('alert-circle')}<span>${esc(String(error && error.message || error))}</span></div>
        <p class="small muted">No Power BI, use “Exportar dados” → “Dados resumidos” (.csv ou .xlsx). Não é preciso expandir a tabela nem escolher “Dados com layout atual”. Nada foi gravado.</p>
      </div>`,
      foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>`
    });
  } finally {
    const input = document.getElementById('dim-pbi-file');
    if (input) input.value = '';
  }
}

function dimPbiStoreRaw(raw, file) {
  const project = dimEnsure();
  const rows = dimPbiSummary(raw);
  if (!rows.length) throw new Error('A exportação não trouxe procedimentos reconhecíveis.');
  const people = dimPbiPeople(raw);
  const months = (raw || []).map(item => item.month).filter(Boolean).sort();
  project.source = project.source || {};
  project.source.pbi = {
    at: new Date().toISOString(),
    file: file || 'SissOnline',
    from: months[0] || '',
    to: months[months.length - 1] || '',
    rows
  };
  const team = dimPbiMergeTeam(people);
  project.source.pbi.people = people;
  project.source.pbi.teamAdded = team.added;
  project.source.pbi.teamCovered = team.covered;
  dimPbiCache = { key: '', value: null };
  dimTouch();
  if (typeof sissReportRemember === 'function') {
    sissReportRemember('PROCEDIMENTOS', {
      from: months[0] || '',
      to: months[months.length - 1] || '',
      registros: (raw || []).length,
      origem: String(file || '').indexOf('SissOnline') === 0 ? 'SissOnline' : 'Power BI (arquivo)'
    });
  }
  render();
  return rows.length;
}

/* ============================================================
   Relatórios novos do Power BI
   ============================================================
   1) MONITORAMENTO DO TEMPO DE ADMISSÃO E ATENDIMENTO - AMB
      Só os códigos 03,04,06,07,08,09,10,11,12 e 14 entram na conta do
      dimensionamento. 01,02,05,17 e 18 ficam de fora.
   2) MONITORAMENTO DE ATENDIMENTOS (ADMISSÕES) - ATENÇÃO BÁSICA E
      ESPECIALIZADA — página ATENDIMENTOS POR DIAGNÓSTICO, FAIXA ETÁRIA
      E SEXO. Serve para completar o CID-10/CIAP2/CIPESC/NANDA dos atendimentos.

   O layout exato do Power BI pode mudar. Por isso a leitura procura as
   colunas pelo nome (sem acento, maiúsculas) e guarda o que encontrou.
   ============================================================ */

const DIM_ADMISSAO_CODIGOS = ['03', '04', '06', '07', '08', '09', '10', '11', '12', '14'];
const DIM_ADMISSAO_FORA = ['01', '02', '05', '17', '18'];

function dimCodigoAdmissao(value) {
  const digitos = String(value || '').replace(/[^0-9]/g, '');
  if (!digitos) return '';
  return digitos.length === 1 ? `0${digitos}` : digitos.slice(-2);
}
function dimAdmissaoConta(value) {
  return DIM_ADMISSAO_CODIGOS.includes(dimCodigoAdmissao(value));
}

/* Cabeçalho genérico: procura a primeira linha em que todas as pistas
   aparecem e devolve o índice de cada coluna. */
function dimTabelaGenerica(texto, pistas) {
  const rows = dimPbiCsvRows(texto);
  const alvos = (pistas || []).map(pista => dimNorm(pista));
  const headerIndex = rows.findIndex(row => {
    const cells = row.map(cell => dimNorm(cell));
    return alvos.length && alvos.every(alvo => cells.some(cell => cell.includes(alvo)));
  });
  if (headerIndex < 0) return null;
  const header = rows[headerIndex].map(cell => dimNorm(cell));
  const body = rows.slice(headerIndex + 1).filter(row => row.some(cell => String(cell).trim()));
  return { header, body };
}
function dimColuna(header, ...pistas) {
  for (const pista of pistas) {
    const alvo = dimNorm(pista);
    const exato = header.indexOf(alvo);
    if (exato >= 0) return exato;
  }
  for (const pista of pistas) {
    const alvo = dimNorm(pista);
    const parcial = header.findIndex(cell => cell.includes(alvo));
    if (parcial >= 0) return parcial;
  }
  return -1;
}

/* ---- 1) tempo de admissão e atendimento ---- */
function dimTempoAmbRows(texto) {
  /* O painel exporta, por profissional: estabelecimento, especialidade,
     profissional e a média de tempo de atendimento em minutos. Alguns
     recortes podem trazer também um código do tipo de admissão; quando
     vier, ele é respeitado. */
  const tabela = dimTabelaGenerica(texto, ['ESPECIALIDADE'])
    || dimTabelaGenerica(texto, ['PROFISSIONAL'])
    || dimTabelaGenerica(texto, ['CODIGO'])
    || dimTabelaGenerica(texto, ['TIPO']);
  if (!tabela) {
    throw new Error('O arquivo não tem as colunas do tempo de atendimento (ESTABELECIMENTO, ESPECIALIDADE, PROFISSIONAL). Use “Dados resumidos” ao exportar.');
  }
  const { header, body } = tabela;
  const colCodigo = dimColuna(header, 'CODIGO', 'CÓDIGO', 'TIPO');
  const colEstab = dimColuna(header, 'ESTABELECIMENTO', 'UNIDADE');
  const colEsp = dimColuna(header, 'ESPECIALIDADE', 'OCUPACAO', 'OCUPAÇÃO');
  const colProf = dimColuna(header, 'PROFISSIONAL', 'NOME');
  const colTempo = dimColuna(header, 'MEDIA TEMPO ATENDIMENTO', 'TEMPO DE ATENDIMENTO', 'TEMPO ATENDIMENTO', 'TEMPO');
  const colQtd = dimColuna(header, 'QUANTIDADE', 'QTD', 'TOTAL', 'ATENDIMENTOS', 'ADMISSOES');
  const rows = [];
  body.forEach(row => {
    const profissional = colProf >= 0 ? String(row[colProf] || '').trim() : '';
    const especialidade = colEsp >= 0 ? String(row[colEsp] || '').trim() : '';
    const estabelecimento = colEstab >= 0 ? String(row[colEstab] || '').trim() : '';
    const tempo = colTempo >= 0 ? dimNum(row[colTempo]) : null;
    const codigo = colCodigo >= 0 ? String(row[colCodigo] || '').trim() : '';
    if (!profissional && !especialidade && (tempo === null || !Number.isFinite(tempo))) return;
    const norm = dimCodigoAdmissao(codigo);
    rows.push({
      codigo: norm,
      conta: norm ? dimAdmissaoConta(norm) : true,
      quantidade: colQtd >= 0 ? (dimNum(row[colQtd]) || 1) : 1,
      estabelecimento,
      especialidade,
      profissional,
      tempoAtendimento: Number.isFinite(tempo) ? tempo : null
    });
  });
  if (!rows.length) throw new Error('O arquivo não trouxe nenhuma linha de tempo de atendimento.');
  return rows;
}

function dimPbiStoreTempoAmb(texto, arquivo, rowsPreparadas) {
  const projeto = dimEnsure();
  const rows = Array.isArray(rowsPreparadas) ? rowsPreparadas : dimTempoAmbRows(texto);
  const porCodigo = {};
  const porEspecialidade = {};
  rows.forEach(row => {
    if (row.codigo) {
      const atual = porCodigo[row.codigo] || { codigo: row.codigo, conta: row.conta, quantidade: 0 };
      atual.quantidade += row.quantidade;
      porCodigo[row.codigo] = atual;
    }
    if (row.especialidade) {
      const chave = dimNorm(row.especialidade);
      const atual = porEspecialidade[chave] || { especialidade: row.especialidade, profissionais: new Set(), tempo: 0, n: 0 };
      if (row.profissional) atual.profissionais.add(row.profissional);
      if (Number.isFinite(row.tempoAtendimento)) { atual.tempo += row.tempoAtendimento; atual.n += 1; }
      porEspecialidade[chave] = atual;
    }
  });
  const contados = rows.filter(row => row.conta);
  const ignorados = rows.filter(row => !row.conta);
  projeto.source = projeto.source || {};
  projeto.source.tempoAmb = {
    at: new Date().toISOString(),
    file: arquivo || 'SissOnline',
    rows,
    porCodigo: Object.values(porCodigo).sort((a, b) => a.codigo.localeCompare(b.codigo)),
    porEspecialidade: Object.values(porEspecialidade).map(item => ({
      especialidade: item.especialidade,
      profissionais: item.profissionais.size,
      tempoMedio: item.n ? item.tempo / item.n : null
    })).sort((a, b) => b.profissionais - a.profissionais),
    total: rows.reduce((soma, row) => soma + row.quantidade, 0),
    contados: contados.reduce((soma, row) => soma + row.quantidade, 0),
    ignorados: ignorados.reduce((soma, row) => soma + row.quantidade, 0),
    regra: { entram: DIM_ADMISSAO_CODIGOS.slice(), fora: DIM_ADMISSAO_FORA.slice() }
  };
  dimTouch();
  if (typeof sissReportRemember === 'function') {
    sissReportRemember('TEMPO-AMB', {
      registros: rows.length,
      origem: String(arquivo || '').indexOf('SissOnline') === 0 ? 'SissOnline' : 'Power BI (arquivo)'
    });
  }
  return rows.length;
}

/* ---- 2) admissões: diagnóstico, faixa etária e sexo ---- */
function dimDiagCatalogoResumo(catalogo, meta) {
  const counts = catalogo && typeof sissDiagCatalogCounts === 'function'
    ? sissDiagCatalogCounts(catalogo)
    : null;
  const cid = counts ? counts.cid : Number(catalogo && catalogo.byCid && Object.keys(catalogo.byCid).length || meta && meta.cids || 0);
  const ciap = counts ? counts.ciap : Number(meta && meta.ciaps || 0);
  const cipesc = counts ? counts.cipesc : Number(meta && meta.cipescs || 0);
  const nanda = counts ? counts.nanda : Number(meta && meta.nandas || 0);
  return `${cid.toLocaleString('pt-BR')} CID-10 • ${ciap.toLocaleString('pt-BR')} CIAP2 • ${cipesc.toLocaleString('pt-BR')} CIPESC • ${nanda.toLocaleString('pt-BR')} NANDA`;
}
function dimAdmissoesRows(texto) {
  const tabela = dimTabelaGenerica(texto, ['DIAGNOSTICO'])
    || dimTabelaGenerica(texto, ['CID'])
    || dimTabelaGenerica(texto, ['CIAP']);
  if (!tabela) {
    throw new Error('O arquivo não tem diagnóstico/CID/CIAP. Use a página ATENDIMENTOS POR DIAGNÓSTICO, FAIXA ETÁRIA E SEXO e exporte “Dados resumidos”.');
  }
  const { header, body } = tabela;
  const colDiag = dimColuna(header, 'DIAGNOSTICO', 'DIAGNÓSTICO', 'DESCRICAO', 'DESCRIÇÃO');
  const colTabela = dimColuna(header, 'TABELA DIAGNOSTICO', 'TABELA DIAGNÓSTICO');
  const colCid = dimColuna(header, 'CID');
  const colCiap = dimColuna(header, 'CIAP');
  const colCipesc = dimColuna(header, 'CIPESC');
  const colNanda = dimColuna(header, 'NANDA');
  const colFaixa = dimColuna(header, 'FAIXA');
  const colSexo = dimColuna(header, 'SEXO');
  const colMes = dimColuna(header, 'MESANO', 'MÊSANO', 'MES/ANO');
  const colQtd = dimColuna(header, 'QUANTIDADE', 'QTD', 'TOTAL', 'ATENDIMENTOS', 'ADMISSOES');
  const normTabela = t => typeof sissDiagTabelaNormalizar === 'function'
    ? sissDiagTabelaNormalizar(t)
    : String(t || '').trim().toUpperCase().replace(/.*CIPESC.*/, 'CIPESC').replace(/.*CIAP.*/, 'CIAP2').replace(/.*CID.*/, 'CID10').replace(/.*NANDA.*/, 'NANDA');
  const rows = [];
  body.forEach(row => {
    const diagnostico = colDiag >= 0 ? String(row[colDiag] || '').trim() : '';
    const tabelaBruta = colTabela >= 0 ? String(row[colTabela] || '').trim().toUpperCase() : '';
    const tabelaNorm = normTabela(tabelaBruta);
    const tabelaConhecida = typeof sissDiagTabelaConhecida === 'function'
      ? sissDiagTabelaConhecida(tabelaNorm)
      : ['CID10', 'CIAP2', 'CIPESC', 'NANDA'].includes(tabelaNorm);
    const brutos = [
      ['cid', colCid],
      ['ciap', colCiap],
      ['cipesc', colCipesc],
      ['nanda', colNanda]
    ];
    const campos = { cid: [], ciap: [], cipesc: [], nanda: [] };
    const adicionar = (codigo, origem) => {
      const c = String(codigo || '').trim().replace(',', '.').replace(/\.$/, '').toUpperCase();
      if (!c) return;
      const tipo = typeof sissDiagTipoCodigo === 'function' ? sissDiagTipoCodigo(c) : '';
      let destino = '';
      if (tabelaConhecida && typeof sissDiagCampoPorTabela === 'function') {
        /* A coluna TABELA DIAGNÓSTICO manda: CIAP2 com letra (R05, A01) é
           CIAP2, CIPESC com ponto é CIPESC, CID-10 é CID-10. */
        destino = sissDiagCampoPorTabela(tabelaNorm);
      } else if (origem === 'ciap' && (tipo === 'alpha' || tipo === 'inteiro' || tipo === 'decimal')) {
        destino = 'ciap';
      } else if (origem === 'cipesc' && tipo) {
        destino = 'cipesc';
      } else if (origem === 'nanda' && tipo === 'inteiro') {
        destino = 'nanda';
      } else if (origem === 'cid' && tipo === 'alpha') {
        destino = 'cid';
      } else if (typeof sissDiagCampoPorTabela === 'function') {
        destino = sissDiagCampoPorTabela(sissDiagTabelaPorTipo(c)) || origem || 'cid';
      } else {
        destino = origem || 'cid';
      }
      if (!campos[destino]) destino = 'cid';
      if (!campos[destino].includes(c)) campos[destino].push(c);
    };
    if (tabelaConhecida && typeof sissDiagRowCodigo === 'function') {
      /* Tabela declarada: o mesmo leitor do catálogo escolhe o código certo
         (CIAP2 em coluna CID por versão antiga, CIPESC \"10.10\" no lugar do
         truncado \"10\", NANDA no texto). */
      const codigo = sissDiagRowCodigo({
        tabela: tabelaBruta || tabelaNorm,
        diagnostico,
        cid: colCid >= 0 ? String(row[colCid] || '').trim() : '',
        ciap: colCiap >= 0 ? String(row[colCiap] || '').trim() : '',
        cipesc: colCipesc >= 0 ? String(row[colCipesc] || '').trim() : '',
        nanda: colNanda >= 0 ? String(row[colNanda] || '').trim() : '',
        codigo: ''
      });
      if (codigo) adicionar(codigo, typeof sissDiagCampoPorTabela === 'function' ? sissDiagCampoPorTabela(tabelaNorm) : '');
    } else {
      brutos.forEach(([origem, coluna]) => {
        if (coluna < 0) return;
        const bruto = String(row[coluna] || '').trim();
        if (!bruto) return;
        const lista = typeof sissDiagCampoCodigosLista === 'function'
          ? sissDiagCampoCodigosLista(bruto)
          : [bruto];
        lista.forEach(codigo => adicionar(codigo, origem));
      });
      const temCodigo = Object.values(campos).some(lista => lista.length);
      if (!temCodigo && diagnostico) {
        if (typeof sissDiagInfoTexto === 'function') {
          const info = sissDiagInfoTexto(diagnostico);
          if (info.codigo) adicionar(info.codigo, info.tabela ? (typeof sissDiagCampoPorTabela === 'function' ? sissDiagCampoPorTabela(info.tabela) : '') : '');
        } else if (typeof sissDiagCodigo === 'function') {
          const codigo = sissDiagCodigo(diagnostico, tabelaNorm);
          if (codigo) adicionar(codigo, /CIAP/.test(tabelaNorm) ? 'ciap' : /CIPESC/.test(tabelaNorm) ? 'cipesc' : 'cid');
        }
      }
    }
    const temCodigo = Object.values(campos).some(lista => lista.length);
    if (!diagnostico && !temCodigo) return;
    const quantidade = colQtd >= 0 ? dimNum(row[colQtd]) : 1;
    const registro = {
      /* Mantém o hífen dos códigos CIAP2 negativos (-30, -46); só limpa
         apóstrofo/espaço e traços usados como marcador antes do nome. */
      diagnostico: diagnostico.replace(/^['\u2019\s]+/, '').replace(/^[-\u2013]\s*(?=[A-Za-z\u00c0-\u00ff])/, ''),
      tabela: tabelaNorm || tabelaBruta,
      cid: campos.cid.join(', '),
      ciap: campos.ciap.join(', '),
      cipesc: campos.cipesc.join(', '),
      nanda: campos.nanda.join(', '),
      faixa: colFaixa >= 0 ? String(row[colFaixa] || '').trim() : '',
      sexo: colSexo >= 0 ? String(row[colSexo] || '').trim() : '',
      mes: colMes >= 0 ? String(row[colMes] || '').trim() : '',
      quantidade: Number.isFinite(quantidade) ? quantidade : 1
    };
    rows.push(registro);
  });
  if (!rows.length) throw new Error('O arquivo não trouxe nenhuma linha de diagnóstico.');
  return rows;
}

function dimPbiStoreAdmissoes(texto, arquivo, rowsPreparadas) {
  const project = dimEnsure();
  const rows = Array.isArray(rowsPreparadas) ? rowsPreparadas : dimAdmissoesRows(texto);
  const catalogo = {
    at: new Date().toISOString(),
    file: arquivo || 'SissOnline',
    rows,
    byCid: {},
    byCiap: {},
    byCipesc: {},
    byNanda: {},
    byDescription: {},
    total: rows.reduce((soma, row) => soma + row.quantidade, 0)
  };
  if (typeof sissDiagMapasCatalogo === 'function') {
    const mapas = sissDiagMapasCatalogo(catalogo);
    catalogo.byCid = mapas.porCid;
    catalogo.byCiap = mapas.porCiap;
    catalogo.byCipesc = mapas.porCipesc;
    catalogo.byNanda = mapas.porNanda;
    catalogo.byDescription = mapas.porDescricao;
  }
  state.sissDiagCatalog = catalogo;
  if (typeof sissDiagCatalogSalvar === 'function') sissDiagCatalogSalvar(catalogo);
  if (!state.settings) state.settings = {};
  const counts = typeof sissDiagCatalogCounts === 'function'
    ? sissDiagCatalogCounts(catalogo)
    : { cid: Object.keys(catalogo.byCid || {}).length, ciap: 0, cipesc: 0, nanda: 0 };
  state.settings.sissDiagMeta = {
    at: catalogo.at,
    file: catalogo.file,
    combinacoes: rows.length,
    total: catalogo.total,
    cids: counts.cid,
    ciaps: counts.ciap,
    cipescs: counts.cipesc,
    nandas: counts.nanda
  };
  if (typeof savePrefs === 'function') savePrefs();
  let aplicados = 0;
  if (typeof sissAplicarCatalogoDiagnosticos === 'function') {
    aplicados = sissAplicarCatalogoDiagnosticos(catalogo);
  }
  if (typeof sissReportRemember === 'function') {
    sissReportRemember('ADMISSOES', {
      registros: rows.length,
      origem: String(arquivo || '').indexOf('SissOnline') === 0 ? 'SissOnline' : 'Power BI (arquivo)'
    });
  }
  dimTouch();
  return aplicados;
}

async function dimPbiCapturarExtrasSiss(onStep, acessoFixo) {
  if (typeof sissNativeCadastros !== 'function') throw new Error('Esta versão não sabe buscar o Power BI dentro do SissOnline.');
  const loteAtivo = typeof sissAcessoLote === 'function' ? sissAcessoLote() : null;
  const candidatos = (acessoFixo && acessoFixo.user)
    ? [acessoFixo]
    : dimPecAccountCandidates('extras');
  if (!candidatos.length && !(loteAtivo && loteAtivo.user) && !(acessoFixo && acessoFixo.user)) {
    const principal = dimPecAccess();
    if (principal) candidatos.push(principal);
    const apoio = typeof sissExtraLoad === 'function' ? sissExtraLoad() : null;
    if (apoio && typeof sissAccessComplete === 'function' && sissAccessComplete(apoio)
        && !candidatos.some(item => item.user === apoio.user)) {
      candidatos.push(apoio);
    }
  }
  if (!candidatos.length) throw new Error('Salve o cartão, a senha e o desafio do SissOnline antes de buscar o Power BI.');
  const falhas = [];
  let achouTempo = false;
  let achouAdmissoes = false;
  let tempo = null;
  let admissoes = null;
  for (const acesso of candidatos) {
    if (achouTempo && achouAdmissoes) break;
    const rotuloConta = typeof sissMaskUser === 'function' ? sissMaskUser(acesso.user) : 'conta';
    try {
      const resposta = await sissNativeCadastros({
        user: acesso.user,
        password: acesso.password,
        challenge: acesso.challenge,
        alvo: 'extras',
        jobKey: typeof sissProximoJob === 'function' ? sissProximoJob('pbi-extra') : undefined,
        onStep
      });
      const arquivos = (resposta && resposta.arquivos) || [];
      const arqTempo = arquivos.find(item => /tempo/i.test(String(item.chave || '')));
      const arqAdmissoes = arquivos.find(item => /admiss/i.test(String(item.chave || '')));
      if (!achouTempo && arqTempo && arqTempo.texto) {
        try {
          const rows = dimTempoAmbRows(arqTempo.texto);
          tempo = { texto: arqTempo.texto, arquivo: 'SissOnline • tempo de admissão', rows, user: acesso.user };
          achouTempo = true;
        } catch (error) {
          falhas.push(`${rotuloConta}: ${String(error && error.message || error)}`);
        }
      }
      if (!achouAdmissoes && arqAdmissoes && arqAdmissoes.texto) {
        try {
          const rows = dimAdmissoesRows(arqAdmissoes.texto);
          admissoes = { texto: arqAdmissoes.texto, arquivo: 'SissOnline • admissões', rows, user: acesso.user };
          achouAdmissoes = true;
        } catch (error) {
          falhas.push(`${rotuloConta}: ${String(error && error.message || error)}`);
        }
      }
      if (!achouTempo || !achouAdmissoes) {
        const faltando = (resposta && resposta.info && resposta.info.faltando) || [];
        falhas.push(`${rotuloConta}: ${!achouTempo && !achouAdmissoes ? 'sem as tabelas novas' : 'faltou ' + [!achouTempo ? 'tempo de admissão' : '', !achouAdmissoes ? 'admissões' : ''].filter(Boolean).join(' e ')}${faltando.length ? ' (' + faltando.join(', ') + ')' : ''}`);
      }
    } catch (error) {
      falhas.push(`${rotuloConta}: ${String(error && error.message || error)}`);
    }
  }
  return { tempo, admissoes, falhas };
}

function dimPbiAplicarExtrasSiss(captura) {
  let achouTempo = false;
  let achouAdmissoes = false;
  if (captura && captura.tempo && captura.tempo.texto) {
    dimPbiStoreTempoAmb(captura.tempo.texto, captura.tempo.arquivo, captura.tempo.rows);
    achouTempo = true;
    if (captura.tempo.user && typeof sissMarkCapability === 'function') {
      sissMarkCapability(captura.tempo.user, 'tempoAmb', true);
    }
  }
  if (captura && captura.admissoes && captura.admissoes.texto) {
    dimPbiStoreAdmissoes(captura.admissoes.texto, captura.admissoes.arquivo, captura.admissoes.rows);
    achouAdmissoes = true;
    if (captura.admissoes.user && typeof sissMarkCapability === 'function') {
      sissMarkCapability(captura.admissoes.user, 'admissoes', true);
    }
  }
  const falhas = captura && Array.isArray(captura.falhas) ? captura.falhas.slice() : [];
  dimPbiExtrasUltimo = { tempo: achouTempo, admissoes: achouAdmissoes, faltando: falhas.slice() };
  const lidos = (achouTempo ? 1 : 0) + (achouAdmissoes ? 1 : 0);
  if (lidos) return lidos;
  throw new Error(falhas.join(' • ') || 'O SissOnline não devolveu os relatórios novos.');
}

/* Busca os dois relatórios novos na mesma sessão do SissOnline. */
async function dimPbiExtrasFromSiss(onStep) {
  return dimPbiAplicarExtrasSiss(await dimPbiCapturarExtrasSiss(onStep));
}

async function dimPbiCapturarProcedimentosSiss(onStep, acessoFixo) {
  if (typeof sissNativeCadastros !== 'function') throw new Error('Esta versão não sabe buscar o Power BI dentro do SissOnline.');
  const loteAtivo = typeof sissAcessoLote === 'function' ? sissAcessoLote() : null;
  const candidatos = (acessoFixo && acessoFixo.user)
    ? [acessoFixo]
    : dimPecAccountCandidates('procedimentos');
  if (!candidatos.length && !(loteAtivo && loteAtivo.user) && !(acessoFixo && acessoFixo.user)) {
    const principal = dimPecAccess();
    if (principal) candidatos.push(principal);
    /* O cartão da agenda pode não ver o painel de procedimentos. Quando o
       acesso de cadastros é outro, ele entra como segunda tentativa. */
    const apoio = typeof sissExtraLoad === 'function' ? sissExtraLoad() : null;
    if (apoio && typeof sissAccessComplete === 'function' && sissAccessComplete(apoio)
        && !candidatos.some(item => item.user === apoio.user)) {
      candidatos.push(apoio);
    }
  }
  if (!candidatos.length) throw new Error('Salve o cartão, a senha e o desafio do SissOnline antes de buscar o Power BI.');
  const falhas = [];
  for (const acesso of candidatos) {
    try {
      const resposta = await sissNativeCadastros({
        user: acesso.user,
        password: acesso.password,
        challenge: acesso.challenge,
        alvo: 'procedimentos',
        jobKey: typeof sissProximoJob === 'function' ? sissProximoJob('pbi-proc') : undefined,
        onStep
      });
      const arquivos = (resposta && resposta.arquivos) || [];
      const arquivo = arquivos.find(item => item && /procedimento/i.test(String(item.chave || item.nome || '')))
        || arquivos[0];
      if (!arquivo || !arquivo.texto) {
        const faltando = (resposta && resposta.info && resposta.info.faltando) || [];
        /* Download vazio não prova falta de acesso: a capacidade só é
           marcada como positiva quando o relatório chega. */
        falhas.push(`${typeof sissMaskUser === 'function' ? sissMaskUser(acesso.user) : 'conta'}: ${faltando.length ? faltando.join(', ') : 'sem a tabela de procedimentos'}`);
        continue;
      }
      const raw = dimPbiRowsFromTable(dimPbiCsvRows(arquivo.texto));
      if (!dimPbiSummary(raw).length) {
        falhas.push(`${typeof sissMaskUser === 'function' ? sissMaskUser(acesso.user) : 'conta'}: a exportação não trouxe procedimentos reconhecíveis`);
        continue;
      }
      return { raw, file: 'SissOnline • procedimentos', user: acesso.user };
    } catch (error) {
      falhas.push(`${typeof sissMaskUser === 'function' ? sissMaskUser(acesso.user) : 'conta'}: ${String(error && error.message || error)}`);
    }
  }
  throw new Error(falhas.join(' • ') || 'O SissOnline não devolveu a tabela de procedimentos.');
}

function dimPbiAplicarProcedimentosSiss(captura) {
  if (!captura) throw new Error('O SissOnline não devolveu a tabela de procedimentos.');
  const total = dimPbiStoreRaw(captura.raw, captura.file);
  if (captura.user && typeof sissMarkCapability === 'function') {
    sissMarkCapability(captura.user, 'procedimentos', true);
  }
  return total;
}

/* Busca o painel “MONITORAMENTO DE PROCEDIMENTOS LANÇADOS” dentro do
   SissOnline, na mesma sessão usada pelo PEC. O C# abre o relatório e
   exporta a tabela; aqui a gente só converte o CSV. */
async function dimPbiFromSiss(onStep) {
  return dimPbiAplicarProcedimentosSiss(await dimPbiCapturarProcedimentosSiss(onStep));
}

function dimPbiRunFromSiss() {
  dimPecEnfileirar('Busca do Power BI', dimPbiRunFromSissNow);
}
async function dimPbiRunFromSissNow() {
  await dimPecWaitIdle();
  if (typeof sissNativeAvailable !== 'function' || !sissNativeAvailable()) {
    toast('A busca no Power BI só funciona no Jaci instalado.', 'error');
    return;
  }
  if (!dimPecAccess()) {
    showModal({
      title: 'Falta o acesso ao SissOnline',
      size: 'modal-sm',
      body: `<div class="stack"><div class="note">${icon('lock')}<span>Salve o cartão, a senha e o desafio do SissOnline antes de buscar o painel.</span></div></div>`,
      foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>
        <button class="btn btn-primary" data-action="siss-settings" type="button">${icon('settings')}Configurar acesso</button>`
    });
    return;
  }
  dimPecBusy = true;
  const jobId = 'dim-pbi-siss';
  if (typeof jaciJobStart === 'function') jaciJobStart(jobId, 'Buscando procedimentos no SissOnline');
  const passo = mensagem => {
    if (typeof jaciJobUpdate === 'function') jaciJobUpdate(jobId, null, mensagem);
  };
  try {
    passo('Abrindo o painel de procedimentos no SissOnline…');
    const total = await dimPbiFromSiss(passo);
    if (typeof jaciJobFinish === 'function') jaciJobFinish(jobId, `Power BI pronto: ${Number(total).toLocaleString('pt-BR')} procedimentos`);
    toast(`Power BI aprendido: ${Number(total).toLocaleString('pt-BR')} procedimentos com a ocupação de quem realizou.`);
  } catch (error) {
    const mensagem = String(error && error.message || error);
    if (typeof jaciJobFinish === 'function') jaciJobFinish(jobId, mensagem, false);
    toast(`Não foi possível buscar o Power BI: ${mensagem}`, 'error');
  } finally {
    dimPecBusy = false;
    render();
  }
}

function dimPbiExtrasRun() {
  dimPecEnfileirar('Busca dos relatórios novos', dimPbiExtrasRunNow);
}
async function dimPbiExtrasRunNow() {
  await dimPecWaitIdle();
  if (typeof sissNativeAvailable !== 'function' || !sissNativeAvailable()) {
    toast('A busca no Power BI só funciona no Jaci instalado.', 'error');
    return;
  }
  if (!dimPecAccess()) {
    toast('Salve o cartão, a senha e o desafio do SissOnline antes de buscar o painel.', 'error');
    return;
  }
  dimPecBusy = true;
  const jobId = 'dim-pbi-extras';
  if (typeof jaciJobStart === 'function') jaciJobStart(jobId, 'Buscando tempo de admissão e admissões');
  const passo = mensagem => {
    if (typeof jaciJobUpdate === 'function') jaciJobUpdate(jobId, null, mensagem);
  };
  try {
    passo('Abrindo os painéis novos no SissOnline…');
    const total = await dimPbiExtrasFromSiss(passo);
    if (typeof jaciJobFinish === 'function') jaciJobFinish(jobId, `Relatórios novos prontos: ${total}`);
    toast('Relatórios novos lidos. Confira os códigos aceitos e o catálogo de diagnósticos.');
  } catch (error) {
    const mensagem = String(error && error.message || error);
    if (typeof jaciJobFinish === 'function') jaciJobFinish(jobId, mensagem, false);
    toast(`Não foi possível buscar os relatórios novos: ${mensagem}`, 'error');
  } finally {
    dimPecBusy = false;
    render();
  }
}

async function dimPbiImportTempo(file) {
  if (!file) return;
  try {
    const texto = /\.csv$/i.test(file.name) ? await file.text() : '';
    if (!texto) throw new Error('Traga o arquivo em CSV (“Dados resumidos”). A planilha .xlsx deste painel não é lida aqui.');
    const total = dimPbiStoreTempoAmb(texto, file.name);
    toast(`Tempo de admissão lido: ${total.toLocaleString('pt-BR')} linhas.`);
    render();
  } catch (error) {
    toast(String(error && error.message || error), 'error');
  } finally {
    const input = document.getElementById('dim-tempo-file');
    if (input) input.value = '';
  }
}

async function dimPbiImportAdmissoes(file) {
  if (!file) return;
  try {
    const texto = /\.csv$/i.test(file.name) ? await file.text() : '';
    if (!texto) throw new Error('Traga o arquivo em CSV (“Dados resumidos”). A planilha .xlsx deste painel não é lida aqui.');
    const aplicados = dimPbiStoreAdmissoes(texto, file.name);
    toast(`Admissões lidas: ${aplicados.toLocaleString('pt-BR')} atendimento${aplicados === 1 ? '' : 's'} completado${aplicados === 1 ? '' : 's'} com diagnóstico (CID-10, CIAP2, CIPESC ou NANDA).`);
    render();
  } catch (error) {
    toast(String(error && error.message || error), 'error');
  } finally {
    const input = document.getElementById('dim-admissoes-file');
    if (input) input.value = '';
  }
}

document.addEventListener('click', event => {
  if (state.page !== 'dimensionamento') return;
  const button = event.target.closest('[data-dim-pec]');
  if (!button) return;
  event.preventDefault();
  const action = button.dataset.dimPec;
  if (action === 'toggle-card') { dimPecOpen = !dimPecOpen; render(); return; }
  if (action === 'import5') { dimPecOpenImport('5'); return; }
  if (action === 'import4') { dimPecOpenImport('4'); return; }
  if (action === 'import-pbi-siss') { dimPbiRunFromSiss(); return; }
  if (action === 'import-extras') { dimPbiExtrasRun(); return; }
  if (action === 'import-tempo-file') {
    const input = document.getElementById('dim-tempo-file');
    if (input) input.click();
    return;
  }
  if (action === 'import-admissoes-file') {
    const input = document.getElementById('dim-admissoes-file');
    if (input) input.click();
    return;
  }
  if (action === 'discard-extras') {
    const projeto = dimEnsure();
    if (projeto.source) delete projeto.source.tempoAmb;
    if (state.sissDiagCatalog) delete state.sissDiagCatalog;
    if (state.settings) delete state.settings.sissDiagMeta;
    if (typeof savePrefs === 'function') savePrefs();
    dimTouch();
    render();
    toast('Relatórios novos esquecidos. Os atendimentos não foram alterados.');
    return;
  }
  if (action === 'import-pbi') {
    const input = document.getElementById('dim-pbi-file');
    if (input) input.click();
    return;
  }
  if (action === 'discard-pbi') {
    showModal({
      title: 'Esquecer o histórico do Power BI',
      size: 'modal-sm',
      body: `<p class="small muted">As contagens aprendidas com a planilha saem deste projeto. O PC0005 e a produção não mudam.</p>`,
      foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
        <button class="btn btn-danger" data-dim-pec="discard-pbi-confirm" type="button">Esquecer</button>`
    });
    return;
  }
  if (action === 'discard-pbi-confirm') {
    const project = dimEnsure();
    if (project.source) delete project.source.pbi;
    dimPbiCache = { key: '', value: null };
    dimTouch();
    closeModal();
    render();
    toast('Histórico do Power BI removido deste projeto.');
    return;
  }
  if (action === 'run-5') { dimPecRun('5'); return; }
  if (action === 'run-4') { dimPecRun('4'); return; }
  if (action === 'apply') { dimPecApply(); return; }
  if (action === 'apply-confirm') { dimPecApplyConfirm(); return; }
  if (action === 'discard5') { dimPecDiscard5(); return; }
  if (action === 'discard5-confirm') {
    const project = dimEnsure();
    if (project.source) {
      delete project.source.pec5;
      delete project.source.pec5AppliedAt;
    }
    dimTouch();
    closeModal();
    render();
    toast('Importação do PC0005 descartada.');
    return;
  }
  if (action === 'filter') {
    dimPecFilter = dimPecFilter === 'unmapped' ? 'all' : 'unmapped';
    dimPecRerender();
    return;
  }
  if (action === 'download4') { dimPecDownload4(); return; }
  if (action === 'clear4') {
    dimPec4Result = null;
    const projeto = dimEnsure();
    if (projeto.source) delete projeto.source.pec4;
    dimTouch();
    dimPecRerender();
  }
});
