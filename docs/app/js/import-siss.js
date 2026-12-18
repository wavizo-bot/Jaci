'use strict';

/* ============================================================
   Importação local da base do SISS
   ============================================================

   Lê os relatórios exportados do SISS/Power BI (TSV, TXT ou CSV),
   reconhece cada relatório pelo cabeçalho e une as pessoas por CNS,
   CPF e nome + nascimento — as mesmas regras do importador usado
   para gerar a base real de teste.

   Nada sai deste computador: a base montada fica no IndexedDB do
   navegador ou, no MSIX, num arquivo em %LOCALAPPDATA%\wavizo\Jaci.
   ============================================================ */

const SISS_STORE = 'siss-base';
const SISS_FONTES_KEY = 'siss-fontes';
const SISS_DB = 'jaci-base-local';
const SISS_FONTES_KINDS = ['cadastro', 'saude', 'cidadao', 'obito', 'equipes'];
const SISS_CADASTRO_ARQUIVOS = ['cadastro', 'condicoes', 'usuario', 'duplicidades'];
const SISS_CADASTRO_ARQUIVO_NOMES = {
  cadastro: 'Cadastro Individual — Análise Detalhada',
  condicoes: 'Cadastro Individual — Questionário Auto Referido',
  usuario: 'Cadastro Individual — Usuário Saúde Análise Detalhada',
  duplicidades: 'Cadastros Detalhados (Cadastros de Usuários da Saúde)'
};
/* O relatório "Cadastros Detalhados" (DUPLICIDADES no Power BI) é o único
   que traz número de cadastro, equipe, microárea e telefones. Sem ele, a
   base funciona com o CNS, mas não tem o número do cadastro — e o CNS nunca
   deve aparecer rotulado como cadastro. */
function sissFaltaDetalhados(settings = typeof state !== 'undefined' && state ? state.settings : null) {
  const alvo = /Detalhados|DUPLICIDADES/i;
  let lista = [];
  if (settings && Array.isArray(settings.sissCadastrosFaltando)) {
    lista = settings.sissCadastrosFaltando;
  } else if (typeof sissFontesFaltandoCache === 'function') {
    const cache = sissFontesFaltandoCache();
    if (Array.isArray(cache)) lista = cache.map(chave => SISS_CADASTRO_ARQUIVO_NOMES[chave] || chave);
  }
  return lista.some(nome => alvo.test(String(nome || '')));
}

const SISS_REPORT_LABELS = {
  cadastro: 'Cadastro Análise Detalhada',
  saude: 'Usuário Saúde Análise Detalhada',
  cidadao: 'Cidadão / equipe',
  obito: 'Óbitos',
  equipes: 'Equipes'
};
let sissPendingBase = null;
let sissPendingFontes = null;

/* ---------- Leitura dos arquivos ---------- */

function sissNorm(value) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}
function sissOnlyDigits(value) {
  return String(value ?? '').replace(/\D/g, '');
}
function sissIsSim(value) {
  return ['SIM', 'S', 'X', 'TRUE', 'VERDADEIRO', '1', 'YES', 'OK'].includes(String(value ?? '').trim().toUpperCase());
}
function sissIsPresenca(value) {
  const text = sissNorm(value);
  return text !== '' && text !== 'nao informado';
}
/* O SISS grava o sexo como Masculino/Feminino (às vezes M/F ou em caixa
   alta). Qualquer outro valor fica vazio para não virar um sexo por engano. */
function sissNormalizeSexo(value) {
  const text = sissNorm(value).replace(/\.$/, '');
  if (['m', 'masc', 'masculino'].includes(text)) return 'M';
  if (['f', 'fem', 'feminino'].includes(text)) return 'F';
  return '';
}
function sissDecode(buffer) {
  const bytes = new Uint8Array(buffer);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '');
  } catch (error) {
    return new TextDecoder('windows-1252').decode(bytes).replace(/^\uFEFF/, '');
  }
}
function sissSplitLine(line, delimiter) {
  if (delimiter !== ',' || line.indexOf('"') === -1) return line.split(delimiter).map(item => item.trim());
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
function sissDelimiter(headerLine) {
  const tabs = (headerLine.match(/\t/g) || []).length;
  const semis = (headerLine.match(/;/g) || []).length;
  const commas = (headerLine.match(/,/g) || []).length;
  if (tabs >= semis && tabs >= commas && tabs > 0) return '\t';
  if (semis >= commas && semis > 0) return ';';
  if (commas > 0) return ',';
  return '\t';
}
/* Lê o texto respeitando aspas: campos entre aspas podem conter o separador
   e quebras de linha. O CSV exportado pelo Power BI usa vírgula e aspas. */
function sissParseRows(text, delimiter) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') { cell += '"'; index += 1; }
        else quoted = false;
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"' && cell === '') { quoted = true; continue; }
    if (char === delimiter) { row.push(cell.trim()); cell = ''; continue; }
    if (char === '\r') continue;
    if (char === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; continue; }
    cell += char;
  }
  if (cell.length || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows.filter(items => items.some(value => value !== ''));
}
function sissParseText(text, name, mtime) {
  const value = String(text).replace(/^\uFEFF/, '');
  const rows = sissParseRows(value, sissDelimiter(value.split(/\r?\n/, 1)[0]));
  if (!rows.length) return null;
  const head = rows[0];
  return { file: name, mtime: mtime || 0, head, rows: rows.slice(1).filter(row => row.some(cell => cell !== '')) };
}
function sissColumn(head, name) {
  const names = Array.isArray(name) ? name : [name];
  for (const candidate of names) {
    const target = sissNorm(candidate);
    const index = head.findIndex(item => sissNorm(item) === target);
    if (index >= 0) return index;
  }
  return -1;
}
function sissClassifyReport(head) {
  const keys = head.map(sissNorm);
  const has = name => keys.includes(sissNorm(name));
  if (has('RUA, AVENIDA ou ESTRADA') || (has('Flor') && has('ENFERMEIRA'))) return 'equipes';
  if (has('ESTABELECIMENTO') && has('LOGRADOURO')) return 'cadastro';
  if (has('CIDADÃO NOME') && (has('EQUIPE NOME') || has('MICROAREA'))) return 'cidadao';
  /* O relatório "Usuário Saúde — Análise Detalhada" também traz a coluna
     ÓBITO: o que o define é o bloco de condições de saúde. */
  if (has('USUÁRIO SAÚDE NOME') || has('ESTÁ DOMICILIADO') ||
      has('DOENÇA CARDÍACA') || has('TEM DOENÇA RESPIRATÓRIA')) return 'saude';
  if (has('OBITO') || has('ÓBITO')) return 'obito';
  return '';
}
async function sissReadFiles(fileList, onProgress) {
  const files = [...fileList];
  const found = { cadastro: [], saude: [], cidadao: [], obito: [], equipes: [], ignored: [] };
  for (let index = 0; index < files.length; index += 1) {
    const file = files[index];
    if (onProgress) onProgress(index + 1, files.length, file.name);
    /* Deixa a interface pintar o progresso antes do próximo arquivo. */
    await new Promise(resolve => setTimeout(resolve, 16));
    let report = null;
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const ehXlsx = /\.xlsx$/i.test(file.name)
        || (bytes.length > 3 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04);
      report = ehXlsx
        ? await sissReadXlsx(buffer, file.name, file.lastModified)
        : sissParseText(sissDecode(buffer), file.name, file.lastModified);
    } catch (error) {
      found.ignored.push({ file: file.name, reason: 'não foi possível ler' });
      continue;
    }
    if (!report || !report.rows.length) {
      found.ignored.push({ file: file.name, reason: 'arquivo vazio' });
      continue;
    }
    let kind = sissClassifyReport(report.head);
    if (!kind) {
      found.ignored.push({ file: file.name, reason: 'cabeçalho não reconhecido' });
      continue;
    }
    /* Arquivos baixados pelo próprio Jaci usam a chave como nome
       (cadastro.csv, condicoes.csv, usuario.csv, duplicidades.csv). O nome
       ajuda quando duas páginas do Power BI têm cabeçalhos parecidos. */
    const base = String(file.name || '').replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '').trim().toLowerCase();
    if (base === 'cadastro') kind = 'cadastro';
    else if (base === 'condicoes' || base === 'usuario') kind = 'saude';
    else if (base === 'duplicidades') kind = 'cidadao';
    found[kind].push(report);
  }
  return found;
}

/* ---------- Montagem da base ---------- */

function sissLargest(list) {
  return list.slice().sort((a, b) => b.rows.length - a.rows.length)[0] || { head: [], rows: [], file: '' };
}
function sissCell(row, index) {
  return index >= 0 ? String(row[index] ?? '').trim() : '';
}
const SISS_CONECTIVOS = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
const SISS_TIPO_LOGR = ['rua', 'r', 'avenida', 'av', 'aven', 'estrada', 'est', 'travessa', 'tv', 'alameda', 'al', 'praca', 'pca', 'beco', 'viela', 'rodovia', 'rod', 'via', 'caminho'];
function sissCaixaTitulo(value) {
  return String(value ?? '').toLowerCase().replace(/\s+/g, ' ').trim().split(' ')
    .filter(Boolean)
    .map((word, index) => (index > 0 && SISS_CONECTIVOS.has(word)) ? word : word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}
function sissStripTipoLogradouro(value) {
  let text = String(value ?? '').trim();
  for (let round = 0; round < 3; round += 1) {
    const parts = text.split(/\s+/);
    if (parts.length > 1 && SISS_TIPO_LOGR.includes(sissNorm(parts[0]).replace(/\.$/, ''))) text = parts.slice(1).join(' ');
    else break;
  }
  return text.trim();
}
function sissListaCns(value) {
  const parts = String(value ?? '').split(/[^0-9]+/).filter(item => item.length >= 10);
  return parts.filter((item, index) => parts.indexOf(item) === index);
}
function sissPadronizarRua(value, numero) {
  const nome = sissNorm(sissStripTipoLogradouro(value));
  if (['estrada municipal do varjao', 'municipal do varjao', 'do varjao', 'varjao'].includes(nome)) return 'Varjão';
  if (['8', 'oito', 'rua 8', 'rua oito'].includes(nome)) return 'Dario Bocchino';
  const num = String(numero ?? '').replace(/\D/g, '');
  if (['agusta teixeira rodrigues', 'augusta teixeira rodrigues'].includes(nome) && (!num || Number(num) <= 4080)) return 'Dario Bocchino';
  return sissCaixaTitulo(sissStripTipoLogradouro(value) || '');
}
function sissCnsPrincipal(list) {
  if (!list.length) return '';
  const seven = list.filter(item => item.charAt(0) === '7');
  const scope = seven.length ? seven : list;
  return scope.slice().sort((a, b) => (b.length - a.length) || String(b).localeCompare(String(a)))[0];
}
function sissParseDate(value) {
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
function sissFormatCns(value) {
  const digits = sissOnlyDigits(value).padStart(15, '0').slice(-15);
  return digits.replace(/(\d{3})(\d{4})(\d{4})(\d{4})/, '$1 $2 $3 $4');
}
function sissFormatCpf(value) {
  const digits = sissOnlyDigits(value);
  if (digits.length !== 11) return '';
  return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
}
function sissFormatPhone(value) {
  const digits = sissOnlyDigits(value);
  if (digits.length < 8 || digits.length > 11) return '';
  if (digits.length === 11) return digits.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3');
  if (digits.length === 10) return digits.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3');
  return digits;
}
function sissAgeFromBirth(birth) {
  if (!birth) return 0;
  const [year, month, day] = birth.split('-').map(Number);
  const today = new Date();
  let months = (today.getFullYear() - year) * 12 + (today.getMonth() - (month - 1));
  if (today.getDate() < day) months -= 1;
  return Math.max(0, Math.floor(months / 12));
}

function sissBuildBase(found) {
  const reportS1 = sissLargest(found.cadastro || []);
  const reportS3 = sissLargest(found.cidadao || []);
  const temSaude = Boolean(sissLargest(found.saude || []).rows.length);
  const temObito = Boolean(sissLargest(found.obito || []).rows.length);
  if (!reportS1.rows.length && !reportS3.rows.length && !temSaude && !temObito) {
    throw new Error('Não encontrei nenhum relatório reconhecido do SISS. Selecione pelo menos um dos arquivos de cadastro, saúde, cidadão/equipe ou óbitos.');
  }

  const records = [];
  const addRecord = record => {
    if (!record.nome) return;
    if (!record.cnsTodos.length && !record.cpf && !record.nascimento) return;
    records.push(record);
  };

  const processCadastro = report => {
    report.rows.forEach(row => {
      const cns = sissListaCns(sissCell(row, sissColumn(report.head, ['CADASTRO CNS', 'CNS'])));
      const rua = sissCell(row, sissColumn(report.head, 'LOGRADOURO'));
      addRecord({
        origem: 's1',
        nome: sissCell(row, sissColumn(report.head, ['CADASTRO NOME', 'NOME'])),
        nascimento: sissParseDate(sissCell(row, sissColumn(report.head, ['CADASTRO DN', 'DN', 'DATA NASCIMENTO']))),
        cnsTodos: cns,
        cpf: sissOnlyDigits(sissCell(row, sissColumn(report.head, 'CPF'))),
        sexo: sissNormalizeSexo(sissCell(row, sissColumn(report.head, ['SEXO', 'CADASTRO SEXO']))),
        mae: sissCell(row, sissColumn(report.head, 'NOME DA MÃE')),
        rua,
        tipoLogradouro: sissCell(row, sissColumn(report.head, 'TIPO LOGRADOURO')),
        numero: sissCell(row, sissColumn(report.head, 'NÚMERO IMÓVEL')),
        unidade: sissCell(row, sissColumn(report.head, 'ESTABELECIMENTO')),
        complemento: sissCell(row, sissColumn(report.head, 'COMPLEMENTO')),
        bairro: sissCell(row, sissColumn(report.head, 'BAIRRO')),
        cep: sissCell(row, sissColumn(report.head, 'CEP'))
      });
    });
  };
  const processSaude = report => {
    report.rows.forEach(row => {
      const cns = sissListaCns(sissCell(row, sissColumn(report.head, ['CNS', 'CADASTRO CNS'])));
      addRecord({
        origem: 's2',
        nome: sissCell(row, sissColumn(report.head, ['USUÁRIO SAÚDE NOME', 'CADASTRO NOME', 'NOME'])),
        nascimento: sissParseDate(sissCell(row, sissColumn(report.head, ['DATA NASCIMENTO', 'CADASTRO DN', 'DN']))),
        cnsTodos: cns,
        cpf: sissOnlyDigits(sissCell(row, sissColumn(report.head, ['CPF', 'CADASTRO CPF']))),
        sexo: sissNormalizeSexo(sissCell(row, sissColumn(report.head, ['SEXO', 'CADASTRO SEXO']))),
        obito: sissIsSim(sissCell(row, sissColumn(report.head, ['ÓBITO', 'OBITO']))),
        flags: {
          cardiaca: sissIsPresenca(sissCell(row, sissColumn(report.head, 'DOENÇA CARDÍACA'))),
          respiratoria: sissIsSim(sissCell(row, sissColumn(report.head, 'TEM DOENÇA RESPIRATÓRIA'))),
          domiciliado: sissIsSim(sissCell(row, sissColumn(report.head, 'ESTÁ DOMICILIADO'))),
          acamado: sissIsSim(sissCell(row, sissColumn(report.head, 'ESTÁ ACAMADO'))),
          gestante: sissIsSim(sissCell(row, sissColumn(report.head, 'ESTÁ GESTANTE'))),
          hipertensao: sissIsSim(sissCell(row, sissColumn(report.head, 'HIPERTENSÃO'))),
          diabetes: sissIsSim(sissCell(row, sissColumn(report.head, 'DIABETES'))),
          fumante: sissIsSim(sissCell(row, sissColumn(report.head, 'FUMANTE'))),
          alcool: sissIsSim(sissCell(row, sissColumn(report.head, 'USA ALCOOL'))),
          drogas: sissIsSim(sissCell(row, sissColumn(report.head, 'USA DROGAS'))),
          cancer: sissIsSim(sissCell(row, sissColumn(report.head, 'CANCER'))),
          hansen: sissIsSim(sissCell(row, sissColumn(report.head, 'HANSENIASE'))),
          tuberculose: sissIsSim(sissCell(row, sissColumn(report.head, 'TUBERCULOSE'))),
          rins: sissIsSim(sissCell(row, sissColumn(report.head, 'TEM PROBLEMA RINS'))),
          avc: sissIsSim(sissCell(row, sissColumn(report.head, 'AVC / DERRAME'))),
          infarto: sissIsSim(sissCell(row, sissColumn(report.head, 'INFARTO'))),
          mental: /(depress|ansiedad|ansied|bipolar|esquizofren|mental|psic)/.test(sissNorm(`${sissCell(row, sissColumn(report.head, 'DIAGNÓSTICO PROBLEMA DE SAÚDE'))} ${sissCell(row, sissColumn(report.head, 'OUTRA CONDIÇÃO DE SAÚDE'))}`))
        }
      });
    });
  };
  const processCidadao = report => {
    report.rows.forEach(row => {
      const cns = sissListaCns(sissCell(row, sissColumn(report.head, ['CNS', 'CADASTRO CNS'])));
      const obito = sissIsSim(sissCell(row, sissColumn(report.head, ['ÓBITO', 'OBITO'])));
      const cartao = sissOnlyDigits(sissCell(row, sissColumn(report.head, 'CARTÃO CIDADÃO')));
      const phones = ['TEL. CELULAR', 'TEL. RESIDENCIAL', 'TEL. RECADO', 'TEL. COMERCIAL']
        .map(name => sissOnlyDigits(sissCell(row, sissColumn(report.head, name))))
        .filter(value => value.length >= 8 && value.length <= 11);
      addRecord({
        origem: 's3',
        nome: sissCell(row, sissColumn(report.head, 'CIDADÃO NOME')),
        nascimento: sissParseDate(sissCell(row, sissColumn(report.head, ['CIDADÃO DN', 'DN', 'DATA NASCIMENTO']))),
        cnsTodos: cns,
        cpf: sissOnlyDigits(sissCell(row, sissColumn(report.head, 'CPF'))),
        sexo: sissNormalizeSexo(sissCell(row, sissColumn(report.head, ['SEXO', 'CADASTRO SEXO']))),
        cadastro: cartao,
        mae: sissCell(row, sissColumn(report.head, 'NOME DA MÃE')),
        equipe: sissCell(row, sissColumn(report.head, 'EQUIPE NOME')),
        microarea: sissCell(row, sissColumn(report.head, 'MICROAREA')),
        unidade: sissCell(row, sissColumn(report.head, 'UNIDADE')),
        telefones: phones,
        obito,
        completo: !/^não$/i.test(sissCell(row, sissColumn(report.head, 'CADASTRO COMPLETO')))
      });
    });
  };
  const processObito = report => {
    report.rows.forEach(row => {
      const cns = sissListaCns(sissCell(row, sissColumn(report.head, ['CADASTRO CNS', 'CNS'])));
      addRecord({
        origem: 's4',
        nome: sissCell(row, sissColumn(report.head, ['CADASTRO NOME', 'NOME'])),
        nascimento: sissParseDate(sissCell(row, sissColumn(report.head, ['CADASTRO DN', 'DN']))),
        cnsTodos: cns,
        sexo: sissNormalizeSexo(sissCell(row, sissColumn(report.head, ['SEXO', 'CADASTRO SEXO']))),
        mae: sissCell(row, sissColumn(report.head, 'NOME DA MÃE')),
        obito: sissIsSim(sissCell(row, sissColumn(report.head, ['OBITO', 'ÓBITO']))),
        flags: {
          respiratoria: sissIsPresenca(sissCell(row, sissColumn(report.head, 'DOENÇA RESPIRATÓRIA'))),
          cardiaca: sissIsPresenca(sissCell(row, sissColumn(report.head, 'DOENÇA CARDÍACA'))),
          gestante: sissIsSim(sissCell(row, sissColumn(report.head, 'GESTANTE')))
        }
      });
    });
  };

  const byNewest = (a, b) => (b.mtime || 0) - (a.mtime || 0);
  (found.cadastro || []).slice().sort(byNewest).forEach(processCadastro);
  (found.saude || []).slice().sort(byNewest).forEach(processSaude);
  (found.cidadao || []).slice().sort(byNewest).forEach(processCidadao);
  (found.obito || []).slice().sort(byNewest).forEach(processObito);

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
    const key = record.nome && record.nascimento ? `${sissNorm(record.nome)}|${record.nascimento}` : '';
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
    cardiaca: 'Doença cardíaca', respiratoria: 'Doença respiratória', hipertensao: 'Hipertensão',
    diabetes: 'Diabetes', cancer: 'Câncer', hansen: 'Hanseníase', tuberculose: 'Tuberculose',
    rins: 'Doença renal', avc: 'AVC', infarto: 'Infarto', mental: 'Saúde mental',
    fumante: 'Tabagista', alcool: 'Uso de álcool', drogas: 'Uso de drogas'
  };

  /* Se o relatório de cidadão vier sem o filtro da unidade (a API do Power BI
     pode exportar a cidade inteira), não deixa essas pessoas entrarem na base:
     só vale quem tem cadastro individual da unidade ou quem o próprio cidadão
     identifica como sendo da mesma unidade. */
  const unidadesBase = new Set(records
    .filter(record => record.origem === 's1')
    .map(record => sissNorm(record.unidade))
    .filter(Boolean));

  groups.forEach(indices => {
    const members = indices.map(index => records[index]);
    if (members.some(member => member.obito)) { excludedObito += 1; return; }

    if (unidadesBase.size && !members.some(member => member.origem === 's1')) {
      const unidade = sissNorm(members.map(member => member.unidade).find(Boolean) || '');
      if (!unidade || !unidadesBase.has(unidade)) return;
    }

    const s3 = members.find(member => member.origem === 's3');
    const s1 = members.find(member => member.origem === 's1');
    const s4 = members.find(member => member.origem === 's4');
    const nome = sissCaixaTitulo(members.map(member => member.nome).find(Boolean) || '');
    if (!nome) return;

    const allCns = [];
    members.forEach(member => member.cnsTodos.forEach(cns => { if (!allCns.includes(cns)) allCns.push(cns); }));
    const cns = sissCnsPrincipal(allCns);
    const cpf = members.map(member => member.cpf).find(Boolean) || '';
    const nascimento = [s3, s1, s4].map(member => member && member.nascimento).find(Boolean) || members.map(member => member.nascimento).find(Boolean) || '';
    const age = sissAgeFromBirth(nascimento);

    const flags = new Set();
    members.forEach(member => {
      if (!member.flags) return;
      Object.keys(member.flags).forEach(key => { if (member.flags[key]) flags.add(key); });
    });

    const streetRaw = s1 ? [s1.tipoLogradouro, s1.rua].filter(Boolean).join(' ') : '';
    const number = s1 ? s1.numero : '';
    const street = sissPadronizarRua(streetRaw, number);
    const complement = s1 ? s1.complemento : '';
    const neighborhood = s1 ? sissCaixaTitulo(s1.bairro) : '';
    const cep = s1 ? sissOnlyDigits(s1.cep) : '';
    if (!street) withoutAddress += 1;

    const equipe = s3 && s3.equipe ? s3.equipe : '';
    const microarea = s3 && s3.microarea ? s3.microarea : '00';
    const cadastro = (s3 && s3.cadastro) || '';
    const telefones = s3 ? s3.telefones : [];
    /* Nome da mãe vem do próprio SISS e é o dado mais fiel para a ficha do
       bebê; a convivência só é usada quando este campo falta. */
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
      sissFormatCns(cns),
      sissFormatCpf(cpf),
      street || 'Endereço não informado',
      number,
      neighborhood || 'Bairro não informado',
      sissCaixaTitulo(equipe) || 'Equipe não informada',
      microarea,
      displayFlags.join('|'),
      incomplete ? '1' : '0',
      sissFormatPhone(telefones[0]),
      cadastro,
      complement,
      cep,
      mae,
      sexo
    ]);
  });

  const meta = {
    total: rows.length,
    generatedAt: new Date().toISOString().slice(0, 10),
    source: 'Base local do SISS (relatórios de cadastro, saúde e cidadão unidos por CNS, CPF e nome + nascimento)',
    real: true,
    obitosExcluidos: excludedObito,
    semEndereco: withoutAddress,
    incompletos: incompleteCount,
    note: 'Cadastros reais importados dos relatórios do SISS. Ficam só neste computador.'
  };

  return {
    meta,
    rows,
    details: {
      records: records.length,
      cadastro: (found.cadastro || []).map(report => ({ file: report.file, rows: report.rows.length })),
      saude: (found.saude || []).map(report => ({ file: report.file, rows: report.rows.length })),
      cidadao: (found.cidadao || []).map(report => ({ file: report.file, rows: report.rows.length })),
      obito: (found.obito || []).map(report => ({ file: report.file, rows: report.rows.length })),
      ignored: found.ignored || []
    }
  };
}

/* ---------- Fontes parciais ----------
   Cada rodada pode trazer só um subconjunto dos arquivos do SISS (a conta
   não vê tudo). Guardamos os relatórios brutos reconhecidos neste
   computador e reconstruímos a base com a união das rodadas: um arquivo que
   faltou pode chegar depois, de outra conta, sem apagar o que já veio. */
function sissReportChave(kind, report) {
  const base = String(report && report.file || '').replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '').trim().toLowerCase();
  if (SISS_CADASTRO_ARQUIVOS.includes(base)) return base;
  if (base === 'tempo-amb' || base === 'admissoes' || base === 'procedimentos') return base;
  if (kind === 'cadastro') return 'cadastro';
  if (kind === 'cidadao') return 'duplicidades';
  if (kind === 'saude') {
    const head = (report && Array.isArray(report.head) ? report.head : []).map(sissNorm);
    const has = name => head.includes(sissNorm(name));
    if (has('CADASTRO CNS') || has('OBITO') || has('ÓBITO')) return 'usuario';
    if (has('ESTÁ DOMICILIADO') || has('ESTA DOMICILIADO') || has('DOENÇA CARDÍACA') || has('DOENCA CARDIACA')) return 'condicoes';
    return 'saude';
  }
  return kind || 'relatorio';
}
function sissFontesVazio() {
  const empty = { ignored: [] };
  SISS_FONTES_KINDS.forEach(kind => { empty[kind] = []; });
  return empty;
}
async function sissFontesLoad() {
  try {
    const saved = await sissIdbGet(SISS_FONTES_KEY);
    if (!saved || typeof saved !== 'object') return sissFontesVazio();
    const out = sissFontesVazio();
    SISS_FONTES_KINDS.forEach(kind => {
      out[kind] = Array.isArray(saved[kind]) ? saved[kind] : [];
    });
    return out;
  } catch (error) {
    return sissFontesVazio();
  }
}
let sissFontesChavesCache = null;
let sissFontesLinhasCache = null;
async function sissFontesMerge(found, persist = true) {
  const saved = await sissFontesLoad();
  SISS_FONTES_KINDS.forEach(kind => {
    const novos = Array.isArray(found && found[kind]) ? found[kind] : [];
    novos.forEach(report => {
      if (!report || !Array.isArray(report.rows) || !Array.isArray(report.head)) return;
      const chave = sissReportChave(kind, report);
      const atual = { file: String(report.file || ''), mtime: Number(report.mtime) || 0, head: report.head, rows: report.rows };
      const index = saved[kind].findIndex(item => sissReportChave(kind, item) === chave);
      if (index >= 0) saved[kind][index] = atual;
      else saved[kind].push(atual);
    });
  });
  const chaves = new Set();
  const linhas = {};
  SISS_FONTES_KINDS.forEach(kind => saved[kind].forEach(report => {
    const chave = sissReportChave(kind, report);
    chaves.add(chave);
    linhas[chave] = Array.isArray(report.rows) ? report.rows.length : 0;
  }));
  const faltando = SISS_CADASTRO_ARQUIVOS.filter(chave => !chaves.has(chave));
  if (persist) {
    await sissIdbPut(SISS_FONTES_KEY, saved);
    sissFontesChavesCache = [...chaves];
    sissFontesLinhasCache = linhas;
  }
  return {
    ...saved,
    ignored: Array.isArray(found && found.ignored) ? found.ignored : [],
    fontesFaltando: faltando,
    fontesFaltandoNomes: faltando.map(chave => SISS_CADASTRO_ARQUIVO_NOMES[chave] || chave)
  };
}
async function sissFontesResumo() {
  const saved = await sissFontesLoad();
  const chaves = new Set();
  const linhas = {};
  SISS_FONTES_KINDS.forEach(kind => saved[kind].forEach(report => {
    const chave = sissReportChave(kind, report);
    chaves.add(chave);
    linhas[chave] = Array.isArray(report.rows) ? report.rows.length : 0;
  }));
  sissFontesChavesCache = [...chaves];
  sissFontesLinhasCache = linhas;
  const faltando = SISS_CADASTRO_ARQUIVOS.filter(chave => !chaves.has(chave));
  return {
    chaves: [...chaves],
    linhas: { ...linhas },
    faltando,
    faltandoNomes: faltando.map(chave => SISS_CADASTRO_ARQUIVO_NOMES[chave] || chave)
  };
}
function sissFontesFaltandoCache() {
  if (!Array.isArray(sissFontesChavesCache)) return null;
  return SISS_CADASTRO_ARQUIVOS.filter(chave => !sissFontesChavesCache.includes(chave));
}
async function sissPrepararFontes(found, persist = true) {
  try {
    return await sissFontesMerge(found, persist);
  } catch (error) {
    return found;
  }
}
async function sissRegistrarFontesPendentes() {
  try {
    const resumo = await sissFontesResumo();
    if (typeof state !== 'undefined' && state && state.settings) {
      state.settings.sissCadastrosFaltando = resumo.faltandoNomes.slice();
      if (typeof savePrefs === 'function') savePrefs();
    }
    return resumo;
  } catch (error) {
    return { chaves: [], faltando: SISS_CADASTRO_ARQUIVOS.slice(), faltandoNomes: SISS_CADASTRO_ARQUIVOS.map(chave => SISS_CADASTRO_ARQUIVO_NOMES[chave] || chave) };
  }
}

/* ---------- Persistência local ---------- */

function sissHost() {
  try {
    return window.chrome && window.chrome.webview && window.chrome.webview.hostObjects
      ? window.chrome.webview.hostObjects.jaciHost
      : null;
  } catch (error) {
    return null;
  }
}
function sissIdbOpen() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(SISS_DB, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains('base')) request.result.createObjectStore('base');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function sissIdbGet(key) {
  return sissIdbOpen().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction('base', 'readonly');
    const request = tx.objectStore('base').get(key);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
  }));
}
function sissIdbPut(key, value) {
  return sissIdbOpen().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction('base', 'readwrite');
    tx.objectStore('base').put(value, key);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  }));
}
async function sissSaveBase(meta, rows) {
  const payload = { meta, rows };
  const host = sissHost();
  try {
    if (host && host.SaveSissBase) {
      const result = String(await host.SaveSissBase(JSON.stringify(payload)));
      if (!result.toLowerCase().startsWith('ok')) throw new Error(result || 'O aplicativo não confirmou a gravação da base.');
      diagInfo('base', 'Base de cadastros gravada no aplicativo', {
        pessoas: Number(meta && meta.total) || 0,
        onde: 'arquivo do host'
      });
      return 'host';
    }
    await sissIdbPut(SISS_STORE, payload);
    diagInfo('base', 'Base de cadastros gravada no navegador', {
      pessoas: Number(meta && meta.total) || 0,
      onde: 'IndexedDB'
    });
    return 'indexeddb';
  } catch (error) {
    diagErro('base', 'Não foi possível gravar a base de cadastros', {
      erro: jaciDiagMensagemErro(error),
      pessoas: Number(meta && meta.total) || 0
    });
    throw error;
  }
}
async function sissLoadSavedBase() {
  try {
    const host = sissHost();
    if (host && host.GetSissBase) {
      const raw = await host.GetSissBase();
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.meta && Array.isArray(parsed.rows)) return parsed;
      }
    }
  } catch (error) { /* sem host: tenta IndexedDB */ }
  try {
    return await sissIdbGet(SISS_STORE);
  } catch (error) {
    return null;
  }
}
/* Chamado antes de renderizar a primeira tela: se não há base de teste,
   aplica a última base importada neste computador. */
async function hydrateLocalBase() {
  /* As fontes reais (siss-fontes) dizem quais relatórios de cadastro já
     vieram de fato. Carrega o resumo também quando a base já está pronta
     para o cartão e a lista não contarem 4/4 sem os arquivos. */
  try {
    if (typeof sissFontesResumo === 'function') {
      const resumo = await sissFontesResumo();
      if (typeof state !== 'undefined' && state && state.settings && resumo && Array.isArray(resumo.faltandoNomes)) {
        state.settings.sissCadastrosFaltando = resumo.faltandoNomes.slice();
      }
    }
  } catch (error) { /* fontes são opcionais: a base local segue */ }
  if (typeof LARGE_BASE_META !== 'undefined' && LARGE_BASE_META && LARGE_BASE_META.total > 0) {
    diagInfo('base', 'Base de teste do pacote já estava carregada', {
      pessoas: Number(LARGE_BASE_META.total) || 0
    });
    return;
  }
  try {
    const saved = await sissLoadSavedBase();
    if (saved && saved.meta && Array.isArray(saved.rows) && saved.rows.length) {
      LARGE_BASE_META = saved.meta;
      LARGE_PATIENTS_COMPACT = saved.rows;
      diagInfo('base', 'Base local carregada na abertura', {
        pessoas: Number(saved.meta.total) || saved.rows.length,
        geradaEm: saved.meta.generatedAt || undefined
      });
    } else {
      diagInfo('base', 'Nenhuma base local encontrada na abertura');
    }
  } catch (error) {
    diagErro('base', 'A base local não pôde ser lida na abertura', {
      erro: jaciDiagMensagemErro(error)
    });
    console.warn('Não foi possível carregar a base local do SISS.', error);
  }
}

/* ---------- Interface de importação ---------- */

function sissFormatNumber(value) {
  return Number(value || 0).toLocaleString('pt-BR');
}
function openSissBaseImport() {
  sissPendingBase = null;
  sissPendingFontes = null;
  showModal({
    title: 'Importar base do SISS',
    subtitle: 'Escolha os relatórios exportados do SISS ou do Power BI. Os arquivos ficam neste computador.',
    size: 'modal-lg',
    body: `<div class="stack">
      ${typeof sissNativeAvailable === 'function' && sissNativeAvailable() ? `<div class="modal-section">
        <h3>Baixar direto do SissOnline</h3>
        <p class="small muted">Usa o acesso salvo (cartão, senha e desafio) e traz os arquivos de cadastro que a conta vê, sem você clicar no Power BI. Se faltar algum, o Jaci completa com outra conta ou importa o arquivo depois.</p>
        <button class="btn btn-primary" data-action="siss-baixar-cadastros" type="button">${icon('download')}Baixar os cadastros agora</button>
      </div>` : ''}
      <div class="import-drop">
        ${icon('upload')}
        <strong>Selecione os arquivos do SISS</strong>
        <span>Cadastro, Auto Referido, Usuário Saúde e Cadastros Detalhados — pode escolher só os que tiver • .xlsx, .tsv, .txt ou .csv</span>
        <input id="siss-files" type="file" multiple accept=".xlsx,.tsv,.txt,.csv" data-siss-files aria-label="Arquivos exportados do SISS">
      </div>
      <div class="integration-settings-note">${icon('shield')}<span><strong>Nada é enviado para a internet.</strong> O Jaci lê os arquivos, une as pessoas por CNS, CPF e nome + nascimento e guarda a base só neste computador. Os óbitos são excluídos. A base já funciona com um, dois ou três arquivos; os que faltarem entram depois sem apagar o que já veio.</span></div>
      <div class="modal-section">
        <h3>Relatórios que o Jaci reconhece</h3>
        <div class="modal-list">
          <div class="modal-list-item">${icon('file-text')}<span><strong>Cadastro Análise Detalhada</strong> — identificação, endereço e microárea.</span></div>
          <div class="modal-list-item">${icon('file-text')}<span><strong>Auto Referido e Usuário Saúde</strong> — condições de saúde declaradas.</span></div>
          <div class="modal-list-item">${icon('file-text')}<span><strong>Cadastros Detalhados</strong> — cadastro, CNS, CPF, telefone e vínculo de equipe.</span></div>
        </div>
      </div>
      <p class="tiny muted">Aceita .xlsx direto do Power BI, sem converter. Também aceita .csv e .tsv.</p>
    </div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>`
  });
}
async function sissHandleFiles(fileList) {
  if (!fileList || !fileList.length) return;
  await sissProcessFiles([...fileList]);
}
/* Recebe arquivos (do disco ou baixados do SissOnline) e monta a base. */
async function sissProcessFiles(fileList, options = {}) {
  if (!fileList || !fileList.length) return;
  const operacao = diagOp('importacao', 'Importação dos relatórios do SISS', {
    arquivos: fileList.length,
    origem: options && options.title ? options.title : 'arquivos escolhidos'
  });
  showModal({
    title: options.title || 'Lendo os relatórios do SISS',
    subtitle: options.subtitle || `${fileList.length} arquivo${fileList.length === 1 ? '' : 's'} selecionado${fileList.length === 1 ? '' : 's'}`,
    size: 'modal-sm',
    body: `<div class="stack">
      <p class="small muted" data-siss-progress>Preparando a leitura…</p>
      ${progressBar(8, 'green')}
      <p class="tiny muted">Arquivos grandes podem levar alguns segundos. Não feche esta janela.</p>
    </div>`
  });
  try {
    const lidos = await sissReadFiles(fileList, (current, total, name) => {
      const label = document.querySelector('[data-siss-progress]');
      if (label) label.textContent = `Lendo ${current} de ${total}: ${name}`;
    });
    const found = await sissPrepararFontes(lidos, false);
    const label = document.querySelector('[data-siss-progress]');
    if (label) label.textContent = 'Unindo os cadastros por CNS, CPF e nome + nascimento…';
    await new Promise(resolve => setTimeout(resolve, 30));
    const built = sissBuildBase(found);
    built.details.fontesFaltando = (found.fontesFaltando || []).slice();
    built.details.fontesFaltandoNomes = (found.fontesFaltandoNomes || []).slice();
    sissPendingBase = built;
    sissPendingFontes = lidos;
    operacao.ok(`${Number(built.meta.total) || 0} pessoas`, {
      pessoas: Number(built.meta.total) || 0,
      incompletos: Number(built.meta.incompletos) || 0,
      obitosExcluidos: Number(built.meta.obitosExcluidos) || 0,
      ignorados: (built.details && built.details.ignored || []).length
    });
    sissImportResult(built);
  } catch (error) {
    operacao.falhou(error);
    showModal({
      title: 'Não foi possível importar',
      size: 'modal-sm',
      body: `<div class="stack">
        <div class="note">${icon('alert-circle')}<span>${esc(error.message || 'Confira os arquivos e tente de novo.')}</span></div>
        <p class="small muted">O Jaci não alterou a base atual.</p>
      </div>`,
      foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>
        <button class="btn btn-primary" data-action="import-siss-base" type="button">${icon('upload')}Escolher arquivos</button>`
    });
  }
}
function sissImportResult(built) {
  const d = built.details;
  const faltandoFontes = Array.isArray(d.fontesFaltando)
    ? d.fontesFaltando
    : (typeof sissFontesFaltandoCache === 'function' ? sissFontesFaltandoCache() : null);
  const faltandoAgora = Array.isArray(faltandoFontes) ? faltandoFontes : [];
  const reportLine = (kind) => {
    const reports = d[kind];
    if (!reports.length) return '';
    return `<div class="siss-report-row"><span>${SISS_REPORT_LABELS[kind]}</span><strong>${reports.map(report => report.file).join(', ')}</strong><span class="tiny muted">${sissFormatNumber(reports.reduce((sum, report) => sum + report.rows, 0))} linhas</span></div>`;
  };
  showModal({
    title: 'Conferir base importada',
    subtitle: `${sissFormatNumber(built.meta.total)} pessoas reais • nada foi aplicado ainda`,
    size: 'modal-lg',
    body: `<div class="stack">
      <div class="import-summary siss-summary">
        <div class="summary-tile"><strong>${sissFormatNumber(built.meta.total)}</strong><span>pessoas na base</span></div>
        <div class="summary-tile amber"><strong>${sissFormatNumber(built.meta.incompletos)}</strong><span>cadastros incompletos</span></div>
        <div class="summary-tile blue"><strong>${sissFormatNumber(built.meta.semEndereco)}</strong><span>sem endereço</span></div>
        <div class="summary-tile"><strong>${sissFormatNumber(built.meta.obitosExcluidos)}</strong><span>óbitos excluídos</span></div>
      </div>
      <div class="modal-section">
        <h3>Relatórios reconhecidos</h3>
        <div class="siss-report-list">
          ${['cadastro', 'saude', 'cidadao', 'obito'].map(reportLine).join('')}
          ${d.ignored.length ? `<div class="siss-report-row is-ignored"><span>Ignorados</span><strong>${d.ignored.map(item => `${esc(item.file)} (${esc(item.reason)})`).join(', ')}</strong></div>` : ''}
        </div>
      </div>
      ${faltandoAgora.length ? `<div class="integration-settings-note">${icon('info')}<span><strong>Faltando ${faltandoAgora.length} relatório${faltandoAgora.length === 1 ? '' : 's'} de cadastro:</strong> ${esc(faltandoAgora.map(chave => SISS_CADASTRO_ARQUIVO_NOMES[chave] || chave).join('; '))}. A base já pode ser aplicada com o que veio; o Jaci completa o restante na próxima atualização ou com outra conta.</span></div>` : ''}
      <div class="integration-settings-note">${icon('alert-circle')}<span><strong>Aplicar atualiza a base deste computador com os relatórios unidos.</strong> A agenda, os grupos e os relatórios passam a usar estes cadastros. O arquivo original do SISS não é alterado.</span></div>
    </div>`,
    foot: `<button class="btn btn-secondary" data-action="import-siss-base" type="button">${icon('arrow-left')}Trocar arquivos</button>
      <button class="btn btn-primary" data-action="siss-apply-base" type="button">${icon('check')}Aplicar base</button>`
  });
}
/* Caminho silencioso: usado na primeira abertura, enquanto o usuário lê os
   termos. Lê os arquivos, monta a base e aplica sem abrir modal nem pedir
   confirmação. Quem chama recebe o resultado e decide o que mostrar. */
async function sissProcessFilesSilencioso(fileList, onStep) {
  const parado = () => typeof sissCancelarDownload !== 'undefined' && sissCancelarDownload;
  const lidos = await sissReadFiles(fileList, (current, total, name) => {
    if (typeof onStep === 'function') onStep(`Lendo ${current} de ${total}: ${name}`);
  });
  if (parado()) return null;
  const found = await sissPrepararFontes(lidos);
  if (typeof onStep === 'function') onStep('Unindo os cadastros por CNS, CPF e nome + nascimento…');
  await new Promise(resolve => setTimeout(resolve, 30));
  const built = sissBuildBase(found);
  if (!built.rows.length) throw new Error('Nenhum cadastro reconhecido nos arquivos.');
  const fontes = await sissRegistrarFontesPendentes();
  built.details.fontesFaltando = fontes.faltando.slice();
  built.details.fontesFaltandoNomes = fontes.faltandoNomes.slice();
  diagInfo('importacao', 'Base montada a partir dos arquivos do SISS', {
    pessoas: Number(built.meta.total) || 0,
    incompletos: Number(built.meta.incompletos) || 0,
    obitosExcluidos: Number(built.meta.obitosExcluidos) || 0,
    arquivosFaltando: fontes.faltando.length
  });
  /* O usuário pode ter escolhido começar em branco enquanto os arquivos
     eram montados: nesse caso nada é gravado nesta rodada. */
  if (parado()) return null;
  if (typeof onStep === 'function') onStep(`Gravando ${sissFormatNumber(built.meta.total)} cadastros neste computador…`);
  await sissSaveBase(built.meta, built.rows);
  LARGE_BASE_META = built.meta;
  LARGE_PATIENTS_COMPACT = built.rows;
  sissPendingBase = null;
  /* Não troca o modo escolhido no onboarding se ele não for o SISS. */
  if (typeof state !== 'undefined' && state && (state.dataMode === 'empty' || state.dataMode === 'demo')) {
    return built;
  }
  state.largeBase = true;
  state.dataMode = 'siss';
  applyLargeBase(true);
  if (typeof applyTerritoryToPatients === 'function') applyTerritoryToPatients();
  return built;
}

async function sissApplyPendingBase() {
  if (!sissPendingBase) return;
  const built = sissPendingBase;
  showModal({
    title: 'Salvando a base do SISS',
    size: 'modal-sm',
    body: `<div class="stack">
      <p class="small muted">Gravando ${sissFormatNumber(built.meta.total)} cadastros neste computador…</p>
      ${progressBar(35, 'green')}
    </div>`
  });
  try {
    const where = await sissSaveBase(built.meta, built.rows);
    if (sissPendingFontes) {
      try {
        await sissFontesMerge(sissPendingFontes, true);
        sissPendingFontes = null;
        await sissRegistrarFontesPendentes();
      } catch (error) { /* a base já foi salva; as fontes entram na próxima */ }
    }
    LARGE_BASE_META = built.meta;
    LARGE_PATIENTS_COMPACT = built.rows;
    state.largeBase = true;
    sissPendingBase = null;
    closeModal();
    applyLargeBase(true);
    if (typeof applyTerritoryToPatients === 'function') applyTerritoryToPatients();
    if (state.page === 'config') state.page = 'cadastros';
    render();
    const local = where === 'host' ? 'no aplicativo instalado' : 'neste navegador';
    toast(`Base do SISS aplicada: ${sissFormatNumber(built.meta.total)} pessoas ${local}.`);
  } catch (error) {
    diagErro('base', 'A base baixada do SISS não foi aplicada', {
      erro: jaciDiagMensagemErro(error),
      pessoas: Number(built.meta && built.meta.total) || 0
    });
    showModal({
      title: 'Não foi possível salvar a base',
      size: 'modal-sm',
      body: `<div class="note">${icon('alert-circle')}<span>${esc(error.message || 'Tente novamente.')}</span></div>`,
      foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>`
    });
  }
}
document.addEventListener('change', event => {
  if (event.target.matches('[data-siss-files]')) sissHandleFiles(event.target.files);
});
