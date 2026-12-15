'use strict';

/* ============================================================
   Relatórios do território
   ============================================================
   Atendimentos de medicina, enfermagem, técnicos/auxiliares, odontologia
   e E-multi (equipe multiprofissional), além dos diagnósticos registrados.
   Tudo sai dos atendimentos que o
   Jaci já baixou do SissOnline e dos cadastros que estão neste
   computador. Nada é inventado: quando um campo não veio no relatório
   (sexo, CID, nascimento), ele aparece como "não informado".

   A quebra é por unidade, área ou microárea, com o total de pessoas
   cadastradas em cada território para calcular a proporção de
   atendimentos por pessoa. A faixa etária e o gênero acompanham cada
   bloco.
   ============================================================ */

const TERR_AGE_BANDS = [
  { id: '0-2', label: '0 a 2', min: 0, max: 2 },
  { id: '3-6', label: '3 a 6', min: 3, max: 6 },
  { id: '7-11', label: '7 a 11', min: 7, max: 11 },
  { id: '12-17', label: '12 a 17', min: 12, max: 17 },
  { id: '18-29', label: '18 a 29', min: 18, max: 29 },
  { id: '30-59', label: '30 a 59', min: 30, max: 59 },
  { id: '60-79', label: '60 a 79', min: 60, max: 79 },
  { id: '80+', label: '80 ou mais', min: 80, max: 200 }
];

const TERR_DIAG_GROUPS = [
  { id: 'ansiedade', label: 'Transtornos ansiosos e pânico (F40-F48)', cid: [['F', 40, 48]], text: /ansiedad|nervos|p[âa]nico/i },
  { id: 'depressao', label: 'Depressão e transtornos do humor (F30-F39)', cid: [['F', 30, 39]], text: /depress|humor|bipolar/i },
  { id: 'substancias', label: 'Álcool e outras substâncias (F10-F19)', cid: [['F', 10, 19]], text: /[áa]lcool|drogas?|subst[âa]ncia/i },
  { id: 'infancia', label: 'Saúde mental na infância e adolescência (F90-F98)', cid: [['F', 90, 98]], text: /comportament|emocional|infantojuvenil|infantil/i },
  { id: 'hipertensao', label: 'Hipertensão e condições cardiovasculares (I10-I15)', cid: [['I', 10, 15]], text: /hipertens|press[ãa]o alta|cardiovascular/i },
  { id: 'diabetes', label: 'Diabetes e hiperglicemia (E10-E14)', cid: [['E', 10, 14]], text: /diabet|hiperglicemia/i },
  { id: 'obesidade', label: 'Excesso de peso e obesidade (E66)', cid: [['E', 66, 66]], text: /obesidade|sobrepeso|excesso de peso/i },
  { id: 'respiratorias', label: 'Condições respiratórias (J00-J99)', cid: [['J', 0, 99]], text: /asma|bronquit|dpoc|respirat[óo]ri/i },
  { id: 'dor', label: 'Dor e condições musculoesqueléticas (M00-M99)', cid: [['M', 0, 99]], text: /dor lombar|lombalgia|artrite|artrose|mialgia|muscular/i },
  { id: 'gestacao', label: 'Gestação, parto e puerpério (O00-O99)', cid: [['O', 0, 99]], text: /gesta|pr[ée]-?natal|gravidez|puerp[ée]rio/i },
  { id: 'sexual', label: 'Saúde sexual e reprodutiva (Z30-Z39 e N70-N77)', cid: [['Z', 30, 39], ['N', 70, 77]], text: /contracep|reprodut|p[ée]lvic/i },
  { id: 'neoplasias', label: 'Neoplasias malignas (C00-C97)', cid: [['C', 0, 97]], text: /neoplas|c[âa]ncer/i },
  { id: 'infecciosas', label: 'Doenças infecciosas e parasitárias (A00-B99)', cid: [['A', 0, 99], ['B', 0, 99]], text: /infec[çc]|parasit|virose/i },
  { id: 'renal', label: 'Doença renal crônica (N18)', cid: [['N', 18, 18]], text: /doen[çc]a renal|renal cr[ôo]nic/i }
];

/* ---------------- estado da tela ---------------- */

function terrReportMonthNow() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function terrReportDefaults() {
  const year = new Date().getFullYear();
  return { from: `${year}-01`, to: `${year}-12`, scope: 'micro', group: '', query: '' };
}
function terrReportState() {
  if (!state.settings) state.settings = {};
  const padrao = terrReportDefaults();
  const salvo = state.settings.territoryReport && typeof state.settings.territoryReport === 'object'
    ? state.settings.territoryReport : {};
  state.settings.territoryReport = {
    from: /^\d{4}-\d{2}$/.test(salvo.from || '') ? salvo.from : padrao.from,
    to: /^\d{4}-\d{2}$/.test(salvo.to || '') ? salvo.to : padrao.to,
    scope: ['unidade', 'area', 'micro'].includes(salvo.scope) ? salvo.scope : padrao.scope,
    group: typeof salvo.group === 'string' ? salvo.group : '',
    query: typeof salvo.query === 'string' ? salvo.query : '',
    diagnoses: Array.isArray(salvo.diagnoses)
      ? salvo.diagnoses.map(item => String(item || '').trim()).filter(Boolean).slice(0, 12)
      : []
  };
  return state.settings.territoryReport;
}
function terrReportPeriod(cfg) {
  const [fy, fm] = String(cfg.from).split('-').map(Number);
  const [ty, tm] = String(cfg.to).split('-').map(Number);
  const from = `${cfg.from}-01`;
  const end = new Date(ty, tm, 0, 12);
  const to = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`;
  return { from: from <= to ? from : to, to: from <= to ? to : from, months: (ty * 12 + tm) - (fy * 12 + fm) + 1 };
}

/* ---------------- utilidades ---------------- */

function terrDigits(value) {
  return String(value || '').replace(/\D+/g, '');
}
/* A base do SISS usa "00" para quem não tem microárea definida. Na tela
   isso vira "Sem microárea", sem inventar um número que não existe. */
function terrMicro(value) {
  const micro = String(value || '').trim();
  return micro === '00' ? '' : micro;
}
function terrNorm(value) {
  return normalize(String(value || '')).trim();
}
function terrInt(value) {
  return Number(value || 0).toLocaleString('pt-BR');
}
function terrPct(part, total) {
  if (!total) return '—';
  return `${Math.round((part / total) * 100)}%`;
}
function terrRate(part, people) {
  if (!people) return '—';
  return (part / people).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/* ---------------- cadastros e território ---------------- */

let TERR_INDEX_CACHE = { key: 0, byCadastro: null, byCns: null, peopleByMicro: null, peopleByArea: null, areaOfMicro: null };

function terrBuildIndex() {
  const key = Array.isArray(PATIENTS) ? PATIENTS.length : 0;
  if (TERR_INDEX_CACHE.key === key && TERR_INDEX_CACHE.byCadastro) return TERR_INDEX_CACHE;
  const byCadastro = new Map();
  const byCns = new Map();
  const peopleByMicro = new Map();
  const peopleByArea = new Map();
  const areaOfMicro = new Map();
  if (typeof TERRITORY !== 'undefined' && Array.isArray(TERRITORY)) {
    TERRITORY.forEach(row => {
      const micro = terrMicro(row.microarea);
      const area = String(row.area || '').trim();
      if (micro && area && !areaOfMicro.has(micro)) areaOfMicro.set(micro, area);
    });
  }
  const list = (typeof PATIENTS !== 'undefined' && Array.isArray(PATIENTS)) ? PATIENTS : [];
  list.forEach(patient => {
    if (!patient) return;
    const cadastro = terrDigits(patient.cadastro);
    const cns = terrDigits(patient.cns);
    if (cadastro && !byCadastro.has(cadastro)) byCadastro.set(cadastro, patient);
    if (cns && !byCns.has(cns)) byCns.set(cns, patient);
    const micro = terrMicro(patient.microarea);
    if (micro) {
      peopleByMicro.set(micro, (peopleByMicro.get(micro) || 0) + 1);
      const area = String(patient.area || areaOfMicro.get(micro) || '').trim();
      if (area) peopleByArea.set(area, (peopleByArea.get(area) || 0) + 1);
    }
  });
  TERR_INDEX_CACHE = { key, byCadastro, byCns, peopleByMicro, peopleByArea, areaOfMicro };
  return TERR_INDEX_CACHE;
}

function terrPatientFor(record) {
  const index = terrBuildIndex();
  const cadastro = terrDigits(record && record.cadastro);
  if (cadastro && index.byCadastro.has(cadastro)) return index.byCadastro.get(cadastro);
  const cns = terrDigits(record && record.cns);
  if (cns && index.byCns.has(cns)) return index.byCns.get(cns);
  return null;
}

function terrPlaceFor(record) {
  const patient = terrPatientFor(record);
  const micro = terrMicro((patient && patient.microarea) || (record && record.microarea) || '');
  const index = terrBuildIndex();
  const area = String((patient && patient.area) || index.areaOfMicro.get(micro) || '').trim();
  return { micro, area };
}

function terrScopeRows(records, scope) {
  const index = terrBuildIndex();
  const groups = new Map();
  const push = (key, label, people) => {
    if (!groups.has(key)) groups.set(key, { key, label, people, total: 0 });
    return groups.get(key);
  };
  records.forEach(record => {
    const place = terrPlaceFor(record);
    if (scope === 'unidade') {
      push('unidade', 'Unidade inteira', Array.isArray(PATIENTS) ? PATIENTS.length : 0).total += 1;
    } else if (scope === 'area') {
      const area = place.area || 'Sem área';
      const people = place.area ? (index.peopleByArea.get(place.area) || 0) : 0;
      push(`a:${area}`, area, people).total += 1;
    } else {
      const micro = place.micro || 'Sem microárea';
      const people = place.micro ? (index.peopleByMicro.get(place.micro) || 0) : 0;
      const label = place.area && place.micro ? `${place.area} • microárea ${place.micro}` : (place.micro ? `Microárea ${place.micro}` : micro);
      push(`m:${place.area}:${place.micro}`, label, people).total += 1;
    }
  });
  return [...groups.values()].sort((a, b) => a.label.localeCompare(b.label, 'pt-BR', { numeric: true }));
}

/* ---------------- idade, gênero e profissional ---------------- */

function terrAgeOf(record) {
  const idade = Number(String(record && record.idade || '').trim());
  if (Number.isFinite(idade) && String(record.idade).trim() !== '' && idade >= 0 && idade <= 130) return idade;
  const patient = terrPatientFor(record);
  const birth = (record && record.birth) || (patient && patient.birth) || '';
  if (!birth) return null;
  const date = parseISO(birth);
  if (!date || Number.isNaN(date.getTime())) return null;
  const today = new Date();
  let years = today.getFullYear() - date.getFullYear();
  const before = today.getMonth() < date.getMonth() || (today.getMonth() === date.getMonth() && today.getDate() < date.getDate());
  if (before) years -= 1;
  return years >= 0 && years <= 130 ? years : null;
}
function terrAgeBand(age) {
  if (age === null || age === undefined) return null;
  return TERR_AGE_BANDS.find(band => age >= band.min && age <= band.max) || null;
}
function terrGenderOf(record) {
  const raw = terrNorm(record && record.sexo);
  if (!raw) return 'NI';
  if (/^(f|fem|feminino|mulher|2)\b/.test(raw)) return 'F';
  if (/^(m|masc|masculino|homem|1)\b/.test(raw)) return 'M';
  if (/femin/.test(raw)) return 'F';
  if (/mascul/.test(raw)) return 'M';
  return 'NI';
}

let TERR_ROLE_CACHE = { key: '', map: null };
function terrRoleMap() {
  const keyParts = [];
  if (typeof SISS_AGENDA_PROFESSIONALS !== 'undefined' && Array.isArray(SISS_AGENDA_PROFESSIONALS)) keyParts.push(SISS_AGENDA_PROFESSIONALS.length);
  if (typeof TEAM !== 'undefined' && Array.isArray(TEAM)) keyParts.push(TEAM.length);
  const key = keyParts.join('-') + '-' + (typeof state !== 'undefined' && state.team ? state.team.length : 0);
  if (TERR_ROLE_CACHE.map && TERR_ROLE_CACHE.key === key) return TERR_ROLE_CACHE.map;
  const map = new Map();
  const classify = text => {
    const value = terrNorm(text);
    if (!value) return '';
    if (/odont/.test(value)) return 'odonto';
    if (/auxiliar de enferm|tecnic[oa]? de enferm|tecnic[oa]? em enferm/.test(value)) return 'tec';
    if (/enfermeir/.test(value)) return 'enf';
    if (/fisioterap|nutricion|psicolog|psicoterap|educador fisic|assistente soc|fonoaudi|terapeuta ocup|farmac|pediatr|psiquiatr|e.?multi|nasf|multiprofission/.test(value)) return 'emulti';
    if (/medic/.test(value)) return 'med';
    return '';
  };
  const consider = (name, text) => {
    const clean = terrNorm(name);
    if (!clean || map.has(clean)) return;
    const role = classify(text);
    if (role) map.set(clean, role);
  };
  if (typeof SISS_AGENDA_PROFESSIONALS !== 'undefined' && Array.isArray(SISS_AGENDA_PROFESSIONALS)) {
    SISS_AGENDA_PROFESSIONALS.forEach(item => consider(item.name, `${item.specialty || ''} ${item.sissSpecialty || ''}`));
  }
  if (typeof TEAM !== 'undefined' && Array.isArray(TEAM)) {
    TEAM.forEach(item => consider(item.name, `${item.role || ''} ${item.short || ''}`));
  }
  if (typeof state !== 'undefined' && Array.isArray(state.team)) {
    state.team.forEach(item => consider(item.name, `${item.role || ''} ${item.short || ''}`));
  }
  TERR_ROLE_CACHE = { key, map };
  return map;
}
let TERR_ROLE_ROW_CACHE = { key: '', map: new Map() };
function terrRoleOf(record) {
  const map = terrRoleMap();
  /* A mesma pessoa e o mesmo serviço se repetem em milhares de linhas. Sem
     este cache, a classificação chama dimCatOfProfessional (que monta um
     mapa de toda a equipe) a cada atendimento e leva segundos. */
  if (TERR_ROLE_ROW_CACHE.key !== TERR_ROLE_CACHE.key) {
    TERR_ROLE_ROW_CACHE = { key: TERR_ROLE_CACHE.key, map: new Map() };
  }
  const assinatura = `${record && record.professional || ''}\u0001${record && record.servico || ''}\u0001${record && record.descricao || ''}`;
  if (TERR_ROLE_ROW_CACHE.map.has(assinatura)) return TERR_ROLE_ROW_CACHE.map.get(assinatura);
  const name = terrNorm(record && record.professional);
  let role = name && map.has(name) ? map.get(name) : '';
  if (!role) {
    const text = `${record && record.servico || ''} ${record && record.descricao || ''}`;
    const value = terrNorm(text);
    if (/odont/.test(value)) role = 'odonto';
    else if (/auxiliar de enferm|tecnic[oa]? de enferm|tecnic[oa]? em enferm/.test(value)) role = 'tec';
    else if (/enfermeir/.test(value)) role = 'enf';
    else if (/fisioterap|nutricion|psicolog|psicoterap|educador fisic|assistente soc|fonoaudi|terapeuta ocup|farmac|pediatr|psiquiatr|e.?multi|nasf|multiprofission/.test(value)) role = 'emulti';
    else if (/medic/.test(value)) role = 'med';
    else if (typeof dimCatOfProfessional === 'function') {
      const cat = dimCatOfProfessional(record && record.professional);
      if (cat === 'enf' || cat === 'tec') role = cat;
    }
  }
  if (TERR_ROLE_ROW_CACHE.map.size < 6000) TERR_ROLE_ROW_CACHE.map.set(assinatura, role);
  return role;
}

/* ---------------- diagnósticos ---------------- */

function terrCidCodes(record) {
  const raw = String(record && record.cid || '').toUpperCase();
  return (raw.match(/[A-Z]\s*\d{2,3}/g) || []).map(code => code.replace(/\s+/g, ''));
}
function terrCidInRanges(codes, ranges) {
  return codes.some(code => {
    const letter = code[0];
    const number = Number(code.slice(1, 3));
    return ranges.some(([rangeLetter, min, max]) => letter === rangeLetter && number >= min && number <= max);
  });
}
function terrDiagFieldText(record) {
  const diagnosticos = Array.isArray(record && record.diagnosticos)
    ? record.diagnosticos.join(' ')
    : String(record && record.diagnosticos || '');
  return `${record && record.cid || ''} ${record && record.ciap || ''} ${record && record.cipesc || ''} ${record && record.nanda || ''} ${record && record.descricao || ''} ${diagnosticos}`;
}
function terrDiagText(record) {
  return terrNorm(`${terrDiagFieldText(record)} ${record && record.procedure || ''} ${record && record.servico || ''}`);
}
function terrDiagTableLabel(tabela) {
  if (typeof sissDiagTabelaLabel === 'function') return sissDiagTabelaLabel(tabela);
  const t = String(tabela || '').toUpperCase();
  if (t === 'CID10') return 'CID-10';
  if (t === 'CIAP2') return 'CIAP2';
  if (t === 'CIPESC') return 'CIPESC';
  if (t === 'NANDA') return 'NANDA';
  return t || 'Diagnóstico';
}
function terrDiagToken(tabela, codigo) {
  const t = String(tabela || '').toUpperCase();
  const c = String(codigo || '').trim().replace(',', '.').toUpperCase();
  return c ? `${t}|${c}` : '';
}
function terrParseDiagCodeTerm(term) {
  let texto = String(term || '').trim();
  let tabela = '';
  const prefixo = texto.match(/^(CID[\s-]?10|CID|CIAP2|CIAP|CIPESC|NANDA)\s*[:\-]?\s*(.+)$/i);
  if (prefixo) {
    tabela = typeof sissDiagTabelaNormalizar === 'function'
      ? sissDiagTabelaNormalizar(prefixo[1])
      : (/CIPESC/.test(prefixo[1]) ? 'CIPESC' : /CIAP/.test(prefixo[1]) ? 'CIAP2' : /CID/.test(prefixo[1]) ? 'CID10' : 'NANDA');
    texto = prefixo[2].trim();
  }
  let info = null;
  if (typeof sissDiagInfoTexto === 'function') info = sissDiagInfoTexto(texto);
  let codigo = info && info.codigo ? info.codigo : '';
  if (!codigo) {
    const soCodigo = texto.match(/^(-?[A-Z]\.\d{1,2}|-?[A-Z]\d{2,3}(?:[.,]\d{1,2})?|-?\d{4,6}|-?\d{1,3}(?:[.,]\d{1,3})?)$/i);
    if (soCodigo) codigo = soCodigo[1].replace(',', '.').replace(/\.$/, '').toUpperCase();
  }
  if (!codigo) return null;
  if (!tabela && info && info.tabela && info.tabela !== 'CID10') tabela = info.tabela;
  else if (!tabela && typeof sissDiagTipoCodigo === 'function') {
    const tipo = sissDiagTipoCodigo(codigo);
    if (tipo === 'letterdot' || tipo === 'decimal') tabela = 'CIPESC';
    else if (tipo === 'inteiro') tabela = codigo.replace(/[^0-9]/g, '').length > 3 ? 'NANDA' : 'CIAP2';
  }
  return { codigo, tabela };
}
/* O catálogo de admissões traz o diagnóstico com o código ("K02 - CARIE
   DENTÁRIA", "4.7 - CORRIMENTO VAGINAL"). Quando a pessoa digita o nome do
   diagnóstico, esta ponte encontra o código e compara com o CID-10, CIAP2,
   CIPESC ou NANDA gravado no atendimento — inclusive quando o relatório de
   atendimento só trouxe o código, sem o nome por extenso. */
let terrDiagCrosswalkCache = new Map();
function terrDiagCatalogCodes(query) {
  const bruto = String(query || '').trim();
  if (!bruto) return [];
  const rows = state && state.sissDiagCatalog && Array.isArray(state.sissDiagCatalog.rows)
    ? state.sissDiagCatalog.rows : [];
  const catalogoAt = state && state.sissDiagCatalog ? String(state.sissDiagCatalog.at || '') : '';
  const key = `${rows.length}|${catalogoAt}|${bruto}`;
  if (terrDiagCrosswalkCache.has(key)) return terrDiagCrosswalkCache.get(key);
  const tokens = new Set();
  const parsed = terrParseDiagCodeTerm(bruto);
  if (parsed) {
    const acharCodigo = () => {
      let achou = false;
      rows.forEach(row => {
        const texto = String(row && row.diagnostico || '');
        let code = typeof sissDiagRowCodigo === 'function' ? sissDiagRowCodigo(row) : '';
        if (!code) code = String(row.cid || row.ciap || row.cipesc || '').trim().toUpperCase().replace(',', '.');
        if (!code) {
          const info = typeof sissDiagInfoTexto === 'function' ? sissDiagInfoTexto(texto) : null;
          code = info && info.codigo ? info.codigo : '';
        }
        if (code !== parsed.codigo) return;
        let tab = typeof sissDiagRowTabela === 'function' ? sissDiagRowTabela(row) : String(row.tabela || '').toUpperCase();
        if (typeof sissDiagTabelaConhecida === 'function' && !sissDiagTabelaConhecida(tab)) {
          tab = typeof sissDiagTabelaPorTipo === 'function' ? sissDiagTabelaPorTipo(code) : '';
        }
        if (parsed.tabela && tab && tab !== parsed.tabela) return;
        tokens.add(terrDiagToken(tab || parsed.tabela, code));
        achou = true;
      });
      return achou;
    };
    if (!rows.length || !acharCodigo()) {
      tokens.add(terrDiagToken(parsed.tabela, parsed.codigo));
    }
    if (terrDiagCrosswalkCache.size > 60) terrDiagCrosswalkCache.clear();
    const lista = [...tokens].filter(Boolean);
    terrDiagCrosswalkCache.set(key, lista);
    return lista;
  }
  const q = terrNorm(bruto);
  if (q.length < 3 || !rows.length) return [];
  rows.forEach(row => {
    const texto = String(row && row.diagnostico || '');
    const code = typeof sissDiagRowCodigo === 'function' ? sissDiagRowCodigo(row) : '';
    const codeNorm = terrNorm(code);
    if (!terrNorm(texto).includes(q) && !(codeNorm && codeNorm === q)) return;
    let tab = typeof sissDiagRowTabela === 'function' ? sissDiagRowTabela(row) : String(row.tabela || '').toUpperCase();
    if (typeof sissDiagTabelaConhecida === 'function' && !sissDiagTabelaConhecida(tab)) {
      tab = typeof sissDiagTabelaPorTipo === 'function' ? sissDiagTabelaPorTipo(code) : tab;
    }
    const token = terrDiagToken(tab, code || String(row.cid || row.ciap || row.cipesc || '').trim().toUpperCase().replace(',', '.'));
    if (token) tokens.add(token);
  });
  if (terrDiagCrosswalkCache.size > 60) terrDiagCrosswalkCache.clear();
  const lista = [...tokens];
  terrDiagCrosswalkCache.set(key, lista);
  return lista;
}
function terrDiagCodeEntries(record) {
  if (!record) return [];
  if (typeof sissDiagCodigosRegistro === 'function') return sissDiagCodigosRegistro(record);
  const out = [];
  const vistos = new Set();
  const adicionar = (codigo, tabela) => {
    const c = String(codigo || '').trim().replace(',', '.').replace(/\.$/, '').toUpperCase();
    if (!c) return;
    const t = String(tabela || '').toUpperCase();
    const chave = `${t}|${c}`;
    if (vistos.has(chave)) return;
    vistos.add(chave);
    out.push({ codigo: c, tabela: t });
  };
  [['cid', 'CID10'], ['ciap', 'CIAP2'], ['cipesc', 'CIPESC'], ['nanda', 'NANDA']].forEach(([campo, tabela]) => {
    String(record[campo] || '').toUpperCase().split(/\s*,\s*/).forEach(code => adicionar(code, tabela));
  });
  return out;
}
function terrRecordCodes(record) {
  return terrDiagCodeEntries(record).map(item => terrDiagToken(item.tabela, item.codigo)).filter(Boolean);
}
function terrCodeTokenMatch(queryToken, recordToken) {
  const [qt, qc] = String(queryToken || '').split('|');
  const [rt, rc] = String(recordToken || '').split('|');
  if (!qc || !rc) return false;
  if (qt && rt && qt !== rt) return false;
  if (rc === qc) return true;
  if (qc.length >= 3 && rc.startsWith(qc)) return true;
  if (rc.length >= 3 && qc.startsWith(rc)) return true;
  return false;
}
function terrMatchDiagnosisTerm(record, term, textoPronto) {
  const q = terrNorm(term);
  if (!q) return true;
  const text = textoPronto || terrDiagText(record);
  if (text.includes(q)) return true;
  const parsed = terrParseDiagCodeTerm(term);
  if (parsed) {
    const token = terrDiagToken(parsed.tabela, parsed.codigo);
    if (token && terrRecordCodes(record).some(item => terrCodeTokenMatch(token, item))) return true;
  }
  const codes = terrDiagCatalogCodes(term);
  if (!codes.length) return false;
  const doRegistro = terrRecordCodes(record);
  return codes.some(code => doRegistro.some(item => terrCodeTokenMatch(code, item)));
}
/* Vários diagnósticos valem como "qualquer um deles": a pessoa marca
   ansiedade e diabetes e vê os dois grupos juntos, sem perder nada. */
function terrMatchDiagnosis(record, group, query) {
  const termos = (Array.isArray(query) ? query : [query])
    .map(item => String(item || '').trim())
    .filter(Boolean);
  if (termos.length) {
    const text = terrDiagText(record);
    const achou = termos.some(term => terrMatchDiagnosisTerm(record, term, text));
    if (!achou) return false;
  }
  if (!group) return true;
  const text = terrDiagText(record);
  const codes = terrCidCodes(record);
  return terrCidInRanges(codes, group.cid) || group.text.test(text);
}
function terrDiagTerms(cfg) {
  return Array.isArray(cfg.diagnoses) ? cfg.diagnoses.slice() : [];
}

/* ---------------- blocos de relatório ---------------- */

function terrDistributionHtml(records) {
  const total = records.length;
  const counts = new Map();
  TERR_AGE_BANDS.forEach(band => counts.set(band.id, { F: 0, M: 0, NI: 0 }));
  const gender = { F: 0, M: 0, NI: 0 };
  records.forEach(record => {
    const band = terrAgeBand(terrAgeOf(record));
    const g = terrGenderOf(record);
    gender[g] += 1;
    /* Registros sem idade não formam uma faixa própria: o número já entra
       no total e nos gêneros, mas não vira uma linha "sem idade" na
       pirâmide — categoria que ninguém pediu para ver. */
    if (band) counts.get(band.id)[g] += 1;
  });
  /* Pirâmide: cada linha é uma faixa etária; o masculino cresce para a
     esquerda e o feminino para a direita, a partir do centro. A escala é a
     mesma nas duas metades para a comparação ser honesta. O número fica do
     lado de fora da barra, no tom do texto, sem pílula escura: continua
     legível mesmo quando a barra é mínima ou nula. */
  const maxSide = Math.max(1, ...[...counts.values()].map(item => Math.max(item.F, item.M)));
  const row = (label, item) => {
    const side = (value, tone) => {
      const width = Math.round((value / maxSide) * 100);
      const bar = `<span class="terr-pyramid-track"><i style="width:${width}%"></i></span>`;
      const number = `<em class="${value ? '' : 'is-zero'}">${terrInt(value)}</em>`;
      return tone === 'is-male'
        ? `<span class="terr-pyramid-side ${tone}">${number}${bar}</span>`
        : `<span class="terr-pyramid-side ${tone}">${bar}${number}</span>`;
    };
    return `<div class="terr-pyramid-row">
      ${side(item.M, 'is-male')}
      <span class="terr-pyramid-label">${esc(label)}</span>
      ${side(item.F, 'is-female')}
    </div>`;
  };
  const legendItem = (tone, label, value) => value
    ? `<span><i class="terr-dot ${tone}"></i>${label} ${terrInt(value)} <small>${terrPct(value, total)}</small></span>`
    : '';
  return `<div class="terr-pyramid">
    <div class="terr-pyramid-head">
      <span>Masculino</span>
      <span>Faixa etária</span>
      <span>Feminino</span>
    </div>
    ${[...TERR_AGE_BANDS].reverse().map(band => row(band.label, counts.get(band.id))).join('')}
    <div class="terr-pyramid-legend">
      ${legendItem('is-male', 'Masculino', gender.M)}
      ${legendItem('is-female', 'Feminino', gender.F)}
      ${legendItem('is-ni', 'Não informado', gender.NI)}
      <span class="terr-pyramid-total">${terrInt(total)} no total</span>
    </div>
  </div>`;
}

/* Nome do diagnóstico a partir do código, usando o catálogo de admissões.
   É o que faz o campo sugerir "ansiedade" e não só "F41". Aceita também o
   termo com a terminologia ("CIAP2 A01", "CIPESC 4.7", "CID-10 F41") para
   não confundir códigos iguais de tabelas diferentes (R05, A01...). */
function terrDiagCatalogLabel(code, tabelaPedida) {
  const bruto = String(code || '').trim();
  if (!bruto || !state || !state.sissDiagCatalog) return '';
  const parsed = terrParseDiagCodeTerm(bruto) || { codigo: bruto.toUpperCase().replace(',', '.'), tabela: '' };
  const alvo = parsed.codigo;
  const tabela = String(tabelaPedida || parsed.tabela || '').toUpperCase();
  if (!alvo) return '';
  const limpar = texto => typeof sissDiagSemCodigo === 'function'
    ? sissDiagSemCodigo(texto)
    : String(texto || '').replace(/^['’]?\s*-?[A-Z]?\d{1,3}(?:[.,]\d{1,2})?\s*[-–]\s*/i, '').trim();
  const catalogo = state.sissDiagCatalog;
  const mapas = typeof sissDiagMapasCatalogo === 'function' ? sissDiagMapasCatalogo(catalogo) : null;
  const mapasTabela = mapas
    ? { CID10: mapas.porCid, CIAP2: mapas.porCiap, CIPESC: mapas.porCipesc, NANDA: mapas.porNanda }
    : {
      CID10: catalogo.byCid || {},
      CIAP2: catalogo.byCiap || {},
      CIPESC: catalogo.byCipesc || {},
      NANDA: catalogo.byNanda || {}
    };
  if (tabela && mapasTabela[tabela] && mapasTabela[tabela][alvo]) {
    const texto = mapasTabela[tabela][alvo];
    return limpar(texto) || texto;
  }
  if (!tabela) {
    for (const ordem of ['CID10', 'CIAP2', 'CIPESC', 'NANDA']) {
      const texto = mapasTabela[ordem] && mapasTabela[ordem][alvo];
      if (texto) return limpar(texto) || texto;
    }
  }
  const rows = Array.isArray(catalogo.rows) ? catalogo.rows : [];
  for (const row of rows) {
    const texto = String(row && row.diagnostico || '');
    const codigo = typeof sissDiagRowCodigo === 'function'
      ? sissDiagRowCodigo(row)
      : (String(row.cid || row.ciap || row.cipesc || '').trim().toUpperCase().replace(',', '.')
        || (typeof sissDiagCodigo === 'function' ? sissDiagCodigo(texto, row.tabela) : ''));
    if (!codigo || codigo.replace(',', '.') !== alvo) continue;
    const tab = typeof sissDiagRowTabela === 'function'
      ? sissDiagRowTabela(row)
      : String(row.tabela || '').toUpperCase();
    if (tabela && tab && tab !== tabela) continue;
    return limpar(texto) || texto;
  }
  return '';
}

/* Nomes de diagnóstico que vieram no próprio atendimento. A AT0016 e o tempo
   de admissão trazem o texto; quando ele existe, serve de sugestão mesmo sem
   o catálogo de admissões carregado. */
function terrDiagNomesDoRegistro(record) {
  const bruto = Array.isArray(record && record.diagnosticos)
    ? record.diagnosticos
    : [record && record.diagnosticos];
  const nomes = [];
  const vistos = new Set();
  bruto.forEach(item => {
    let texto = String(item || '').replace(/\s+/g, ' ').trim();
    if (!texto) return;
    let sem = typeof sissDiagSemCodigo === 'function' ? sissDiagSemCodigo(texto) : texto;
    sem = String(sem || '')
      .replace(/^[\s\---;,.]+/, '')
      /* Alguns relatórios colam o código no nome ("46CONSULTA COM..."), sem
         o hífen de separação. O número inicial é código, não parte do nome. */
      .replace(/^\d{1,3}(?=[A-Za-zÀ-Ú])/, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!/[A-Za-zÀ-ÿ]{4,}/.test(sem)) return;
    const chave = terrNorm(sem);
    if (!chave || vistos.has(chave) || nomes.length >= 8) return;
    vistos.add(chave);
    nomes.push(sem);
  });
  return nomes;
}

/* Sugestões do campo de diagnóstico: códigos que existem nos atendimentos do
   período e os nomes correspondentes no catálogo ou no próprio registro.
   Cada sugestão vira uma caixa de seleção: marcar e desmarcar não mexe no
   texto digitado, então dá para escolher vários diagnósticos da mesma busca
   sem reescrever nada. */
let terrDiagSuggestCache = { key: '', items: [] };
function terrDiagnosisSuggestionItems(records) {
  const primeiro = records && records.length ? String(records[0] && records[0].date || '') : '';
  const ultimo = records && records.length ? String(records[records.length - 1] && records[records.length - 1].date || '') : '';
  const catalogLen = state && state.sissDiagCatalog && Array.isArray(state.sissDiagCatalog.rows) ? state.sissDiagCatalog.rows.length : 0;
  const catalogAt = state && state.sissDiagCatalog ? String(state.sissDiagCatalog.at || '') : '';
  const cacheKey = `${records ? records.length : 0}|${primeiro}|${ultimo}|${catalogLen}|${catalogAt}`;
  if (terrDiagSuggestCache.key === cacheKey) return terrDiagSuggestCache.items;
  const porCodigo = new Map();
  const porNome = new Map();
  records.forEach(record => {
    const rotulo = String(record && record.procedure || record && record.descricao || '').trim();
    const doRegistro = terrDiagNomesDoRegistro(record);
    terrDiagCodeEntries(record).forEach(entry => {
      const code = String(entry && entry.codigo || '').trim().replace(',', '.').toUpperCase();
      if (!code) return;
      const tabela = String(entry && entry.tabela || '').trim().toUpperCase();
      const chave = `${tabela}|${code}`;
      const rotuloCodigo = `${terrDiagTableLabel(tabela)} ${code}`.trim();
      const valor = rotuloCodigo;
      const nome = terrDiagCatalogLabel(code, tabela) || doRegistro[0] || rotulo;
      const atual = porCodigo.get(chave) || {
        value: valor,
        label: nome || rotuloCodigo,
        hint: rotuloCodigo,
        count: 0
      };
      if (nome && atual.label === rotuloCodigo) atual.label = nome;
      atual.count += 1;
      porCodigo.set(chave, atual);
    });
    doRegistro.forEach(nome => {
      const chave = terrNorm(nome);
      if (!chave) return;
      const atual = porNome.get(chave) || { value: nome, label: nome, hint: '', count: 0 };
      atual.count += 1;
      porNome.set(chave, atual);
    });
  });
  /* Um nome que já aparece como rótulo de um código não precisa de uma
     segunda caixa: a busca pelo nome continua encontrando o código. */
  const rotulos = new Set([...porCodigo.values()].map(item => terrNorm(item.label)));
  const itens = [...porCodigo.values()];
  porNome.forEach(item => {
    if (!rotulos.has(terrNorm(item.label))) itens.push(item);
  });
  itens.forEach(item => {
    item.search = terrNorm(`${item.label} ${item.hint} ${item.value}`);
  });
  itens.sort((a, b) => a.label.localeCompare(b.label, 'pt-BR', { sensitivity: 'base' }) || a.hint.localeCompare(b.hint, 'pt-BR', { numeric: true }));
  terrDiagSuggestCache = { key: cacheKey, items: itens };
  return itens;
}

/* Lista de caixas: sem busca mostra as mais frequentes; com busca filtra por
   nome ou código. O limite mantém a troca rápida em computador fraco. */
function terrDiagSuggestionPool(items, query) {
  const termo = terrNorm(query);
  if (!termo) {
    return items
      .slice()
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'pt-BR', { sensitivity: 'base' }))
      .slice(0, 24);
  }
  const tokens = termo.split(/\s+/).filter(Boolean);
  return items
    .filter(item => tokens.every(token => item.search.includes(token)))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'pt-BR', { sensitivity: 'base' }))
    .slice(0, 80);
}

function terrDiagOptionsHtml(lista, cfg) {
  if (!lista.length) return '<p class="terr-diag-option-empty">Nenhum diagnóstico corresponde a esta busca.</p>';
  const marcados = Array.isArray(cfg.diagnoses) ? cfg.diagnoses : [];
  return lista.map(item => {
    const marcado = marcados.some(term => terrTermSame(term, item.value) || terrTermSame(term, item.label));
    const detalhe = item.hint && terrNorm(item.hint) !== terrNorm(item.label) ? item.hint : '';
    return `<label class="terr-diag-option${marcado ? ' is-selected' : ''}">
      <input type="checkbox" data-terr-diag-value value="${esc(item.value)}"${marcado ? ' checked' : ''}>
      <span class="terr-diag-option-copy"><strong>${esc(item.label)}</strong>${detalhe ? `<small>${esc(detalhe)}</small>` : ''}</span>
      <span class="terr-diag-option-count">${item.count ? terrInt(item.count) : ''}</span>
    </label>`;
  }).join('');
}

function terrDiagOptionsNote(items, lista, query) {
  const termo = String(query || '').trim();
  if (!items.length) return 'Nenhum diagnóstico guardado neste período.';
  if (!termo) {
    return items.length > lista.length
      ? `Mostrando os ${lista.length} mais frequentes de ${terrInt(items.length)} diagnósticos. Digite para filtrar.`
      : `${terrInt(items.length)} diagnósticos neste período.`;
  }
  if (!lista.length) return `Nenhum diagnóstico corresponde a “${termo}”.`;
  return `${lista.length} de ${terrInt(items.length)} diagnósticos com “${termo}”.`;
}

function terrDiagSuggestionPanelHtml(items, cfg) {
  const lista = terrDiagSuggestionPool(items, cfg.query);
  return `<div class="terr-diag-options" id="terr-diag-options" role="group" aria-label="Sugestões de diagnóstico">${terrDiagOptionsHtml(lista, cfg)}</div>
    <p class="terr-diag-options-note" id="terr-diag-options-note">${esc(terrDiagOptionsNote(items, lista, cfg.query))}</p>`;
}

function terrFilterDiagnosisSuggestions(query) {
  const items = Array.isArray(terrDiagSuggestCache.items) ? terrDiagSuggestCache.items : [];
  const cfg = terrReportState();
  const lista = terrDiagSuggestionPool(items, query);
  const host = document.getElementById('terr-diag-options');
  if (host) host.innerHTML = terrDiagOptionsHtml(lista, cfg);
  const note = document.getElementById('terr-diag-options-note');
  if (note) note.textContent = terrDiagOptionsNote(items, lista, query);
}

function terrTableHtml(records, scope) {
  const rows = terrScopeRows(records, scope);
  const total = records.length;
  const scopeLabel = scope === 'unidade' ? 'Unidade' : scope === 'area' ? 'Área' : 'Território';
  return `<div class="terr-table">
    <div class="terr-table-head"><span>${scopeLabel}</span><span>Atendimentos</span><span>Pessoas cadastradas</span><span>Atend. por pessoa</span><span>Participação</span></div>
    ${rows.map(row => `<div class="terr-table-row">
      <span class="terr-table-name">${esc(row.label)}</span>
      <span>${terrInt(row.total)}</span>
      <span>${row.people ? terrInt(row.people) : '—'}</span>
      <span>${terrRate(row.total, row.people)}</span>
      <span class="terr-share"><span class="terr-share-track"><span class="terr-share-fill" style="width:${total ? Math.round((row.total / total) * 100) : 0}%"></span></span><small>${terrPct(row.total, total)}</small></span>
    </div>`).join('')}
  </div>`;
}

function terrReportBlock({ iconName, tone, title, description, records, scope, emptyNote }) {
  if (!records.length) {
    if (!emptyNote) return '';
    return `<section class="card report-card report-card--wide terr-report">
      <div class="report-card-head"><div><h3>${esc(title)}</h3><p>${esc(description)}</p></div><span class="report-icon ${esc(tone)}">${icon(iconName)}</span></div>
      <p class="tiny muted">${esc(emptyNote)}</p>
    </section>`;
  }
  return `<section class="card report-card report-card--wide terr-report">
    <div class="report-card-head">
      <div><h3>${esc(title)}</h3><p>${esc(description)}</p></div>
      <span class="report-icon ${esc(tone)}">${icon(iconName)}</span>
    </div>
    <div class="terr-total"><strong>${terrInt(records.length)}</strong><span>atendimento${records.length === 1 ? '' : 's'} no período</span></div>
    ${terrTableHtml(records, scope)}
    ${terrDistributionHtml(records)}
  </section>`;
}

/* ---------------- tela principal ---------------- */

function territoryReportsHtml() {
  const cfg = terrReportState();
  const periodo = terrReportPeriod(cfg);
  const stored = (typeof SISS_ATENDIMENTOS_STORED !== 'undefined' && Array.isArray(SISS_ATENDIMENTOS_STORED))
    ? SISS_ATENDIMENTOS_STORED
    : [];
  const inPeriod = stored.filter(item => item && item.date && item.date >= periodo.from && item.date <= periodo.to);

  const filtros = `<div class="terr-filters">
    <label>De <input class="input" type="month" id="terr-from" value="${esc(cfg.from)}"></label>
    <label>Até <input class="input" type="month" id="terr-to" value="${esc(cfg.to)}"></label>
    <label>Quebra <select class="select" id="terr-scope">
      <option value="unidade"${cfg.scope === 'unidade' ? ' selected' : ''}>Unidade</option>
      <option value="area"${cfg.scope === 'area' ? ' selected' : ''}>Área</option>
      <option value="micro"${cfg.scope === 'micro' ? ' selected' : ''}>Microárea</option>
    </select></label>
    <button class="btn btn-secondary" data-action="terr-apply" type="button">${icon('filter')}Aplicar</button>
  </div>`;

  if (!stored.length) {
    return `<section class="card report-card report-card--wide terr-report">
      <div class="report-card-head"><div><h3>Território e produção</h3><p>Atendimentos por especialidade e diagnósticos, por unidade, área e microárea.</p></div><span class="report-icon clay">${icon('map-pin')}</span></div>
      <p class="tiny muted">Os relatórios do território aparecem assim que os atendimentos do SissOnline forem baixados neste computador. Nenhum número é preenchido sem dado real.</p>
      <button class="btn btn-secondary btn-sm" data-action="download-attendances" type="button">${icon('download')}Baixar atendimentos do SISS</button>
    </section>`;
  }

  if (!inPeriod.length) {
    return `<section class="card report-card report-card--wide terr-report">
      <div class="report-card-head"><div><h3>Território e produção</h3><p>Atendimentos por especialidade e diagnósticos, por unidade, área e microárea.</p></div><span class="report-icon clay">${icon('map-pin')}</span></div>
      ${filtros}
      <p class="tiny muted">Nenhum atendimento guardado entre ${esc(terrMonthLabel(periodo.from))} e ${esc(terrMonthLabel(periodo.to))}.</p>
    </section>`;
  }

  const grupos = { med: [], enf: [], tec: [], odonto: [], emulti: [] };
  inPeriod.forEach(record => {
    const role = terrRoleOf(record);
    if (grupos[role]) grupos[role].push(record);
  });

  const diagGroup = TERR_DIAG_GROUPS.find(item => item.id === cfg.group) || null;
  const diagTerms = terrDiagTerms(cfg);
  const diagnosticos = inPeriod.filter(record => terrMatchDiagnosis(record, diagGroup, diagTerms));
  const diagTitle = diagGroup ? diagGroup.label : 'Diagnósticos registrados';
  const diagDesc = diagTerms.length
    ? `Registros que mencionam ${diagTerms.map(item => `“${terrDiagTermLabel(item)}”`).join(', ')} no CID-10, CIAP2, CIPESC, NANDA ou na descrição, por território.`
    : 'Registros com diagnóstico (CID-10, CIAP2, CIPESC, NANDA) ou descrição, por território.';

  return `<section class="card report-card report-card--wide terr-report">
    <div class="report-card-head">
      <div><h3>Território e produção</h3><p>Atendimentos de ${esc(terrMonthLabel(periodo.from))} a ${esc(terrMonthLabel(periodo.to))}, por unidade, área e microárea, com proporção por pessoa cadastrada.</p></div>
      <span class="report-icon clay">${icon('map-pin')}</span>
    </div>
    ${filtros}
    <div class="terr-summary">
      <div class="terr-summary-tile purple"><strong>${terrInt(grupos.med.length)}</strong><span>medicina</span></div>
      <div class="terr-summary-tile green"><strong>${terrInt(grupos.enf.length)}</strong><span>enfermagem</span></div>
      <div class="terr-summary-tile amber"><strong>${terrInt(grupos.tec.length)}</strong><span>técnicos/auxiliares</span></div>
      <div class="terr-summary-tile clay"><strong>${terrInt(grupos.odonto.length)}</strong><span>odontologia</span></div>
      <div class="terr-summary-tile teal"><strong>${terrInt(grupos.emulti.length)}</strong><span>E-multi</span></div>
      <div class="terr-summary-tile blue"><strong id="terr-diag-summary-count">${terrInt(diagnosticos.length)}</strong><span>registros com diagnóstico</span></div>
    </div>
  </section>

  ${terrReportBlock({
    iconName: 'stethoscope', tone: 'purple',
    title: 'Atendimentos de medicina',
    description: 'Profissionais médicos(as), por território, faixa etária e gênero.',
    records: grupos.med, scope: cfg.scope,
    emptyNote: 'Nenhum atendimento médico no período escolhido.'
  })}

  ${terrReportBlock({
    iconName: 'stethoscope', tone: 'green',
    title: 'Atendimentos de enfermagem',
    description: 'Profissionais enfermeiros, por território, faixa etária e gênero.',
    records: grupos.enf, scope: cfg.scope,
    emptyNote: 'Nenhum atendimento de enfermagem no período escolhido.'
  })}

  ${terrReportBlock({
    iconName: 'users', tone: 'amber',
    title: 'Atendimentos de técnicas e assistentes de enfermagem',
    description: 'Profissionais técnicas ou auxiliares de enfermagem, por território, faixa etária e gênero.',
    records: grupos.tec, scope: cfg.scope,
    emptyNote: 'Nenhum atendimento de técnica/auxiliar de enfermagem no período escolhido.'
  })}

  ${terrReportBlock({
    iconName: 'heart-pulse', tone: 'clay',
    title: 'Atendimentos de odontologia',
    description: 'Profissionais de odontologia, por território, faixa etária e gênero.',
    records: grupos.odonto, scope: cfg.scope,
    emptyNote: 'Nenhum atendimento de odontologia no período escolhido.'
  })}

  ${terrReportBlock({
    iconName: 'activity', tone: 'teal',
    title: 'Atendimentos do E-multi',
    description: 'Equipe multiprofissional — fisioterapia, nutrição, psicologia, assistência social, educação física e demais profissionais de nível superior que não são medicina, enfermagem ou odontologia.',
    records: grupos.emulti, scope: cfg.scope,
    emptyNote: 'Nenhum atendimento do E-multi no período escolhido.'
  })}

  <section class="card report-card report-card--wide terr-report">
    <div class="report-card-head">
      <div><h3>Diagnósticos</h3><p id="terr-diag-desc">${esc(diagDesc)}</p></div>
      <span class="report-icon blue">${icon('file-text')}</span>
    </div>
    <div class="terr-diag-filters">
      <select class="select" id="terr-diag-group">
        <option value="">Todos os diagnósticos</option>
        ${TERR_DIAG_GROUPS.map(group => `<option value="${esc(group.id)}"${group.id === cfg.group ? ' selected' : ''}>${esc(group.label)}</option>`).join('')}
      </select>
      <input class="input" id="terr-diag-query" type="search" autocomplete="off" placeholder="Filtrar por CID-10, CIAP2, CIPESC, NANDA ou descrição (ex.: I10, R05, 4.7, 00002, asma)" value="${esc(cfg.query)}" aria-controls="terr-diag-options">
    </div>
    ${terrDiagSuggestionPanelHtml(terrDiagnosisSuggestionItems(inPeriod), cfg)}
    ${terrDiagChipsHtml(cfg)}
    <div id="terr-diag-results">${terrDiagnosisResultHtml(diagnosticos, cfg, diagTitle)}</div>
  </section>`;
}

function terrDiagnosisResultHtml(diagnosticos, cfg, diagTitle) {
  return `<div class="terr-diag-title"><strong>${esc(diagTitle)}</strong><span>${terrInt(diagnosticos.length)} registro${diagnosticos.length === 1 ? '' : 's'}</span></div>
    ${diagnosticos.length ? `${terrTableHtml(diagnosticos, cfg.scope)}${terrDistributionHtml(diagnosticos)}` : '<p class="tiny muted">Nenhum registro corresponde a este filtro no período.</p>'}`;
}

function terrTermSame(a, b) {
  const na = terrNorm(a);
  const nb = terrNorm(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  const pa = terrParseDiagCodeTerm(a);
  const pb = terrParseDiagCodeTerm(b);
  if (!pa || !pb || pa.codigo !== pb.codigo) return false;
  if (pa.tabela && pb.tabela && pa.tabela !== pb.tabela) return false;
  return true;
}
/* Diagnósticos marcados: cada sugestão escolhida vira uma etiqueta que pode
   ser removida. Somar "ansiedade" e "diabetes" mostra os dois juntos. */
function terrDiagTermLabel(term) {
  const items = Array.isArray(terrDiagSuggestCache.items) ? terrDiagSuggestCache.items : [];
  const achado = items.find(item => terrTermSame(item.value, term) || terrTermSame(item.label, term));
  if (achado) {
    return achado.hint && terrNorm(achado.hint) !== terrNorm(achado.label)
      ? `${achado.label} (${achado.hint})`
      : achado.label;
  }
  const peloCodigo = typeof terrDiagCatalogLabel === 'function' ? terrDiagCatalogLabel(term) : '';
  if (peloCodigo) {
    const parsed = terrParseDiagCodeTerm(term);
    const hint = parsed && parsed.tabela ? `${terrDiagTableLabel(parsed.tabela)} ${parsed.codigo}` : '';
    return hint && terrNorm(hint) !== terrNorm(peloCodigo) ? `${peloCodigo} (${hint})` : peloCodigo;
  }
  const parsed = terrParseDiagCodeTerm(term);
  if (parsed) return `${terrDiagTableLabel(parsed.tabela)} ${parsed.codigo}`.trim();
  return String(term || '');
}
function terrDiagChipsHtml(cfg) {
  const lista = Array.isArray(cfg.diagnoses) ? cfg.diagnoses : [];
  if (!lista.length) return '';
  return `<div class="terr-diag-chips" id="terr-diag-chips">
    <span class="tiny muted">Marcados:</span>
    ${lista.map(term => {
      const rotulo = terrDiagTermLabel(term);
      return `<span class="terr-diag-chip"><span class="terr-diag-chip-label" title="${esc(rotulo)}">${esc(rotulo)}</span><button type="button" data-action="terr-diag-remove" data-term="${esc(term)}" title="Remover ${esc(rotulo)}" aria-label="Remover ${esc(rotulo)}">×</button></span>`;
    }).join('')}
    <button class="terr-diag-clear" type="button" data-action="terr-diag-clear">Limpar</button>
  </div>`;
}
function terrSyncDiagnosisChecks() {
  const cfg = terrReportState();
  const marcados = Array.isArray(cfg.diagnoses) ? cfg.diagnoses : [];
  document.querySelectorAll('input[data-terr-diag-value]').forEach(input => {
    const marcado = marcados.some(term => terrTermSame(term, input.value));
    input.checked = marcado;
    const linha = input.closest('.terr-diag-option');
    if (linha) linha.classList.toggle('is-selected', marcado);
  });
}

function terrDiagDescribe(cfg) {
  const termos = terrDiagTerms(cfg).map(term => terrDiagTermLabel(term));
  return termos.length
    ? `Registros que mencionam ${termos.map(item => `“${item}”`).join(', ')} no CID-10, CIAP2, CIPESC, NANDA ou na descrição, por território.`
    : 'Registros com diagnóstico (CID-10, CIAP2, CIPESC, NANDA) ou descrição, por território.';
}

/* Só a parte de diagnósticos, para trocar o filtro sem remontar os cinco
   blocos de especialidade (que é o que demora em computador fraco). */
function terrDiagnosticsForConfig(cfg) {
  const periodo = terrReportPeriod(cfg);
  const stored = (typeof SISS_ATENDIMENTOS_STORED !== 'undefined' && Array.isArray(SISS_ATENDIMENTOS_STORED))
    ? SISS_ATENDIMENTOS_STORED : [];
  const inPeriod = stored.filter(item => item && item.date && item.date >= periodo.from && item.date <= periodo.to);
  const diagGroup = TERR_DIAG_GROUPS.find(item => item.id === cfg.group) || null;
  const diagnosticos = inPeriod.filter(record => terrMatchDiagnosis(record, diagGroup, terrDiagTerms(cfg)));
  return { diagnosticos, diagTitle: diagGroup ? diagGroup.label : 'Diagnósticos registrados' };
}

function terrAddDiagnosis(value, options = {}) {
  const cfg = terrReportState();
  const termo = String(value || '').trim();
  if (!termo) return false;
  if (!Array.isArray(cfg.diagnoses)) cfg.diagnoses = [];
  if (!cfg.diagnoses.some(item => terrNorm(item) === terrNorm(termo))) {
    if (cfg.diagnoses.length >= 12) {
      if (!options.silent) toast('Você já marcou 12 diagnósticos. Remova um para escolher outro.', 'error');
      return false;
    }
    cfg.diagnoses.push(termo);
  }
  if (!options.keepQuery) cfg.query = '';
  savePrefs();
  return true;
}

/* Marca ou desmarca sem tocar no texto da busca: dá para escolher várias
   sugestões da mesma palavra e depois seguir para outra. */
function terrToggleDiagnosis(value, marcado) {
  const termo = String(value || '').trim();
  if (!termo) return;
  if (marcado) {
    if (!terrAddDiagnosis(termo, { keepQuery: true })) {
      terrSyncDiagnosisChecks();
      return;
    }
  } else {
    const cfg = terrReportState();
    const alvo = terrNorm(termo);
    cfg.diagnoses = (Array.isArray(cfg.diagnoses) ? cfg.diagnoses : [])
      .filter(item => terrNorm(item) !== alvo);
    savePrefs();
  }
  terrSyncDiagnosisChecks();
  territoriosApplyDiagnosis();
}

function terrRemoveDiagnosis(value) {
  const cfg = terrReportState();
  const alvo = terrNorm(value);
  cfg.diagnoses = (Array.isArray(cfg.diagnoses) ? cfg.diagnoses : [])
    .filter(item => terrNorm(item) !== alvo);
  savePrefs();
  terrSyncDiagnosisChecks();
  territoriosApplyDiagnosis();
}

function terrClearDiagnosis() {
  const cfg = terrReportState();
  cfg.diagnoses = [];
  cfg.query = '';
  savePrefs();
  const input = document.getElementById('terr-diag-query');
  if (input) input.value = '';
  terrSyncDiagnosisChecks();
  if (typeof terrFilterDiagnosisSuggestions === 'function') terrFilterDiagnosisSuggestions('');
  territoriosApplyDiagnosis();
}

function terrMonthLabel(iso) {
  const match = String(iso || '').match(/^(\d{4})-(\d{2})/);
  if (!match) return iso || '';
  return `${MONTHS[Number(match[2]) - 1]}/${match[1]}`;
}

/* Ações vindas da tela. */
function terrRefreshModal() {
  const body = document.getElementById('report-modal-body');
  if (!body) return false;
  body.innerHTML = territoryReportsHtml();
  return true;
}
function territoriosApplyFilters() {
  const cfg = terrReportState();
  const from = document.getElementById('terr-from');
  const to = document.getElementById('terr-to');
  const scope = document.getElementById('terr-scope');
  if (from && from.value) cfg.from = from.value;
  if (to && to.value) cfg.to = to.value;
  if (scope && scope.value) cfg.scope = scope.value;
  if (cfg.from > cfg.to) { const troca = cfg.from; cfg.from = cfg.to; cfg.to = troca; }
  savePrefs();
  if (!terrRefreshModal()) render(true);
}
function territoriosApplyDiagnosis() {
  const cfg = terrReportState();
  const group = document.getElementById('terr-diag-group');
  const query = document.getElementById('terr-diag-query');
  cfg.group = group ? group.value : '';
  cfg.query = query ? query.value.trim() : '';
  savePrefs();
  const alvo = document.getElementById('terr-diag-results');
  if (alvo) {
    const { diagnosticos, diagTitle } = terrDiagnosticsForConfig(cfg);
    alvo.innerHTML = terrDiagnosisResultHtml(diagnosticos, cfg, diagTitle);
    const resumo = document.getElementById('terr-diag-summary-count');
    if (resumo) resumo.textContent = terrInt(diagnosticos.length);
    const desc = document.getElementById('terr-diag-desc');
    if (desc) desc.textContent = terrDiagDescribe(cfg);
    const chips = document.getElementById('terr-diag-chips');
    if (chips) chips.outerHTML = terrDiagChipsHtml(cfg);
    else if (cfg.diagnoses.length) {
      const filtros = document.querySelector('.terr-diag-filters');
      if (filtros) filtros.insertAdjacentHTML('afterend', terrDiagChipsHtml(cfg));
    }
    return;
  }
  if (!terrRefreshModal()) render(true);
}
