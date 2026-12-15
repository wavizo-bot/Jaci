'use strict';

/* ============================================================
   Atendimentos reais do SissOnline
   ============================================================
   A agenda do SISS (AG0005) mostra o que foi marcado. Estes
   relatórios mostram o que de fato aconteceu:

     AT0019 — atendimentos com profissional, cadastro, CNS, CPF,
              nome, data e procedimento;
     PC0004 — procedimentos por período, sem o profissional;
     AT0056 — pacientes admitidos: demanda espontânea, com o
              profissional que atendeu e a situação do atendimento;
     AT0008 — ficha do atendimento (idade, sexo, CID, descrição);
     AT0005 — serviços realizados por profissional;
     AT0000 — listagem de agendamentos;
     AG0042 — listagem de agendamentos com uma linha em branco para
              anotação à mão na versão impressa (o SISS não guarda esse
              texto), que também
              revela os horários vagos de cada agenda.

   Regra de negócio: uma pessoa pode ser atendida por mais de um
   profissional no mesmo dia, mas não é atendida duas vezes pelo
   mesmo profissional. Por isso a chave de duplicidade é
   data + profissional + pessoa.

   Tudo fica em IndexedDB neste computador e nunca vai para o Git,
   para a documentação publicada ou para o pacote.
   ============================================================ */

let SISS_ATENDIMENTOS_STORED = [];
const SISS_ATENDIMENTOS_DB = 'jaci-siss-agenda';
const SISS_ATENDIMENTOS_STORE = 'atendimentos';
const SISS_DIAG_STORE = 'diagnosticos';

/* ---------------- leitura do CSV do Report Viewer ---------------- */

function atdDelimiter(linha) {
  let melhor = ',';
  let maior = -1;
  [';', ',', '\t'].forEach(candidato => {
    const total = linha.split(candidato).length;
    if (total > maior) { maior = total; melhor = candidato; }
  });
  return melhor;
}

function atdSplitLines(texto) {
  const normalizado = String(texto || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  return normalizado.split('\n').filter(linha => linha.trim().length > 0);
}

/* Lê uma linha respeitando aspas: "nome, com vírgula" continua um campo. */
function atdSplitRow(linha, delim) {
  const campos = [];
  let atual = '';
  let dentro = false;
  for (let i = 0; i < linha.length; i += 1) {
    const ch = linha[i];
    if (ch === '"') {
      if (dentro && linha[i + 1] === '"') { atual += '"'; i += 1; }
      else dentro = !dentro;
      continue;
    }
    if (ch === delim && !dentro) { campos.push(atual); atual = ''; continue; }
    atual += ch;
  }
  campos.push(atual);
  return campos.map(campo => campo.trim());
}

function atdHeaderIndex(cabecalho) {
  const chaves = cabecalho.map(coluna => normalize(coluna).replace(/[^a-z0-9]+/g, ' ').trim());
  const acha = (...trechos) => {
    for (let i = 0; i < chaves.length; i += 1) {
      if (trechos.some(trecho => chaves[i].includes(trecho))) return i;
    }
    return -1;
  };
  const nascimento = acha('nascimento');
  /* "Data de nascimento" não é a data do atendimento: procura a data
     pulando a coluna de nascimento. */
  let data = -1;
  for (let i = 0; i < chaves.length; i += 1) {
    if (i === nascimento) continue;
    if (chaves[i].includes('nascimento')) continue;
    if (chaves[i].includes('data') || chaves[i].includes('atendimento') || chaves[i].includes('competencia')) {
      data = i;
      break;
    }
  }
  let procedimento = -1;
  for (let i = 0; i < chaves.length; i += 1) {
    if (!chaves[i].includes('procedimento') && !chaves[i].includes('descricao')) continue;
    /* "Quantidade de procedimentos" é contagem, não o nome do procedimento. */
    if (/quantidade|qtd|total|numero|nº/.test(chaves[i])) continue;
    procedimento = i;
    break;
  }
  return {
    profissional: acha('profissional', 'servidor', 'executor', 'medico', 'enfermeiro'),
    cadastro: acha('cadastro'),
    cns: acha('cns', 'cartao sus', 'cartao nacional'),
    cpf: acha('cpf'),
    nome: acha('nome completo', 'nome do usuario', 'usuario nome', 'nome'),
    nascimento,
    data,
    procedimento,
    situacao: acha('situacao', 'status'),
    idade: acha('idade')
  };
}

/* Datas do SISS chegam como dd/mm/aaaa, às vezes com hora. Devolve ISO. */
function atdIsoDate(valor) {
  const texto = String(valor || '').trim();
  let m = texto.match(/^(\d{2})[/-](\d{2})[/-](\d{4})/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  m = texto.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return '';
}

function atdIsoDateTime(valor) {
  const texto = String(valor || '').trim();
  let m = texto.match(/^(\d{2})[/-](\d{2})[/-](\d{4})(?:[ T](\d{1,2}):(\d{2}))?/);
  if (m) {
    const hora = m[4] ? `${String(m[4]).padStart(2, '0')}:${m[5]}` : '';
    return { date: `${m[3]}-${m[2]}-${m[1]}`, start: hora };
  }
  m = texto.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
  if (m) return { date: `${m[1]}-${m[2]}-${m[3]}`, start: m[4] ? `${m[4]}:${m[5]}` : '' };
  return { date: '', start: '' };
}

function atdDigits(valor) {
  return String(valor || '').replace(/\D+/g, '');
}

/* ---------------- conversão de um relatório em registros ---------------- */

/* Nome do arquivo -> como o atendimento é tratado na página Consultas. */
const ATD_FONTES = {
  AT0019: { tipo: 'agendada', rotulo: 'Atendimento registrado' },
  PC0004: { tipo: 'agendada', rotulo: 'Procedimento realizado' },
  AT0056: { tipo: 'espontanea', rotulo: 'Demanda espontânea' },
  AT0008: { tipo: 'agendada', rotulo: 'Ficha de atendimento' },
  AT0005: { tipo: 'agendada', rotulo: 'Serviço realizado' },
  AT0024: { tipo: 'agendada', rotulo: 'Atendimento por ocupação' },
  AT0016: { tipo: 'agendada', rotulo: 'Atendimento por diagnóstico' },
  AT0000: { tipo: 'agendada', rotulo: 'Agendamento' },
  AG0042: { tipo: 'agendada', rotulo: 'Agendamento' },
  AG0030: { tipo: 'agendada', rotulo: 'Agendamento' },
  AG0012: { tipo: 'agendada', rotulo: 'Fila de espera' }
};

/* ---------------- leitura do XML do Report Viewer ---------------- */

/* O CSV exportado pelo Report Viewer é a imagem do relatório: linhas de
   cabeçalho, "ESTABELECIMENTO:" e colunas sem nome estável. O XML traz os
   mesmos dados com os campos identificados (CNS_PACIENTE, Textbox211...),
   então é ele que o Jaci lê. */

function atdXmlDoc(texto) {
  if (typeof DOMParser === 'undefined') return null;
  try {
    const doc = new DOMParser().parseFromString(String(texto || ''), 'text/xml');
    if (!doc || doc.getElementsByTagName('parsererror').length) return null;
    return doc;
  } catch (error) {
    return null;
  }
}

/* Junta os atributos do elemento e dos ancestrais: no AT0019 o profissional
   está num avô e a data no pai da linha. */
function atdXmlAtributos(el) {
  const mapa = {};
  let p = el;
  for (let k = 0; k < 6 && p; k += 1, p = p.parentNode) {
    if (!p.attributes) continue;
    for (let i = 0; i < p.attributes.length; i += 1) {
      const a = p.attributes[i];
      if (!(a.name in mapa)) mapa[a.name] = a.value;
    }
  }
  return mapa;
}

function atdXmlValor(mapa, padrao) {
  const nomes = Object.keys(mapa);
  for (let i = 0; i < nomes.length; i += 1) {
    if (padrao.test(nomes[i])) return mapa[nomes[i]];
  }
  return '';
}

/* "[CNS:]703...[CPF:]582...[NOME COMPLETO]" — como o AT0019 entrega a
   pessoa. Também aceita nome em campo separado. */
function atdPessoaSiss(valor) {
  const bruto = String(valor || '').replace(/\r/g, '\n');
  /* Alguns relatórios usam "[CNS:]", outros "[CNS]"; o mesmo vale para CPF
     e nascimento. */
  const cns = (bruto.match(/\[CNS\s*:?\]\s*(\d+)/i) || [])[1] || '';
  const cpf = (bruto.match(/\[CPF\s*:?\]\s*(\d+)/i) || [])[1] || '';
  const nascimento = (bruto.match(/\[Dt\.?\s*Nasc\.?\s*:?\]\s*([\d\/-]+)/i) || [])[1] || '';
  let nome = '';
  bruto.split('\n').forEach(linha => {
    let limpa = linha.replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
    /* Alguns relatórios colam CNS/CPF e o nome na mesma linha
       ("703...582...JOSE DA SILVA"): tira os dígitos da frente. */
    limpa = limpa.replace(/^[\d\s.\-]+(?=[A-Za-zÀ-ÿ]{2})/, '');
    if (!limpa || /^\d+$/.test(limpa)) return;
    if (/^\d{1,2}[\/-]\d{1,2}[\/-]\d{4}$/.test(limpa)) return;
    if (!nome && /[A-Za-zÀ-ÿ]{3}/.test(limpa) && !/^[:\-]/.test(limpa)) nome = limpa;
  });
  return { cns, cpf, nome, birth: atdIsoDate(nascimento) };
}

/* O corpo do AT0019 usa a data do servidor (11/26/2026); o cabeçalho, o
   padrão brasileiro. Descobre o formato do documento: parte > 12 no dia,
   ou a data que cai dentro do período pedido. */
function atdFormatoData(amostras, meta) {
  let guia = '';
  for (let i = 0; i < amostras.length; i += 1) {
    const m = String(amostras[i] || '').match(/(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
    if (!m) continue;
    if (Number(m[1]) > 12) return 'dmy';
    if (Number(m[2]) > 12) return 'mdy';
    if (!guia) guia = m;
  }
  if (!guia) return 'dmy';
  const interpreta = formato => {
    const dia = formato === 'mdy' ? guia[2] : guia[1];
    const mes = formato === 'mdy' ? guia[1] : guia[2];
    return `${guia[3]}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
  };
  if (meta && meta.from && meta.to) {
    const dmy = interpreta('dmy');
    if (dmy >= meta.from && dmy <= meta.to) return 'dmy';
    const mdy = interpreta('mdy');
    if (mdy >= meta.from && mdy <= meta.to) return 'mdy';
  }
  return 'dmy';
}

function atdDataXml(valor, formato) {
  const texto = String(valor || '').replace(/\s+/g, ' ').trim();
  const m = texto.match(/(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})(?:[ ,T]+(\d{1,2}):(\d{2}))?/);
  if (!m) return { date: '', start: '' };
  const dia = formato === 'mdy' ? m[2] : m[1];
  const mes = formato === 'mdy' ? m[1] : m[2];
  const hora = m[4] ? `${String(m[4]).padStart(2, '0')}:${m[5]}` : '';
  return { date: `${m[3]}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`, start: hora };
}

/* Hora "4:24 PM" / "12:56:43 PM" -> "16:24" (o SISS imprime 12 horas). */
function atdHoraTexto(valor) {
  const m = String(valor || '').match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*([AP])\.?M\.?/i);
  if (!m) {
    const simples = String(valor || '').match(/(\d{1,2}):(\d{2})/);
    return simples ? `${String(simples[1]).padStart(2, '0')}:${simples[2]}` : '';
  }
  let hora = Number(m[1]) % 12;
  if (/p/i.test(m[3])) hora += 12;
  return `${String(hora).padStart(2, '0')}:${m[2]}`;
}

/* Relatórios de AGENDAMENTO ("Listagem de Agendamentos"): AT0000 e AG0042.
   Diferente dos atendimentos, aqui aparece o que estava marcado - inclusive
   o que foi cancelado, faltou ou ficou livre. Cada relatório tem um layout
   próprio, então a leitura é por estrutura conhecida, sem inventar: só vira
   consulta a linha com data e pessoa; só vira horário livre a linha sem
   pessoa que o SISS marca como disponível/desperdício (bloqueio de agenda
   não é horário livre). */
function atdAgendaLimpar(valor) {
  return String(valor || '').replace(/[\t\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/* O profissional aparece como "Profissional: NOME" (AT0000 e AG0042) ou no
   NM_PROFISSIONAL, que às vezes traz a especialidade em vez do nome. */
function atdAgendaProfissional(mapa) {
  const chaves = ['Textbox89', 'Textbox5', 'NM_PROFISSIONAL', 'Profissional', 'Profisional'];
  for (let i = 0; i < chaves.length; i += 1) {
    const bruto = atdAgendaLimpar(mapa[chaves[i]]);
    if (!bruto) continue;
    const rotulo = bruto.match(/^(?:PROFISSIONAL|PROFISIONAL|ESPECIALIDADE)\s*:?\s*(.+)$/i);
    const limpo = rotulo ? rotulo[1].trim() : bruto;
    if (/especialidade/i.test(limpo)) continue;
    if (/[A-Za-zÀ-ÿ]{3}/.test(limpo)) return limpo;
  }
  return '';
}

function atdAgendaPessoaTexto(mapa) {
  const chaves = ['Paciente2', 'Paciente', 'NM_USUARIO_SAUDE', 'NM_PACIENTE', 'NOME_PACIENTE'];
  for (let i = 0; i < chaves.length; i += 1) {
    if (mapa[chaves[i]] && String(mapa[chaves[i]]).trim()) return String(mapa[chaves[i]]);
  }
  const nomes = Object.keys(mapa);
  for (let i = 0; i < nomes.length; i += 1) {
    if (/\[(CNS|CPF):\]/i.test(String(mapa[nomes[i]] || ''))) return String(mapa[nomes[i]]);
  }
  return '';
}

function atdParseAgendaXml(codigo, texto, meta) {
  const doc = atdXmlDoc(texto);
  if (!doc) return { registros: [], colunas: [], vagas: [] };
  const todos = Array.from(doc.getElementsByTagName('*'));
  const ehAg0042 = codigo === 'AG0042';
  const ehAg0030 = codigo === 'AG0030';
  const ehAg0012 = codigo === 'AG0012';
  const linhas = todos.filter(el => {
    const nome = String(el.localName || '').toUpperCase();
    if (codigo === 'AT0000') return nome === 'GROUP2';
    if (ehAg0012) return nome === 'GROUP3';
    /* AG0042 e AG0030 listam cada agendamento em DETALHES. */
    return nome === 'DETALHES';
  });
  /* AT0000 imprime a data no formato do servidor (11/30/2026); os outros usam
     o formato brasileiro com hora (16-11-2026 09:20). */
  const formatoData = codigo === 'AT0000' ? 'mdy' : 'dmy';
  const VAZIA = /DISPON|DESPERD|LIVRE|VAGA|EM ABERTO|SEM AGENDAMENTO/i;
  const BLOQUEADA = /IMPEDIMENTO|MANUTEN|BLOQUE/i;

  /* A especialidade é impressa no cabeçalho, uma vez por profissional. Guarda
     a última que apareceu antes de cada linha: é dela que aquele agendamento
     faz parte. */
  const especialidades = [];
  todos.forEach((el, indice) => {
    if (!el.attributes) return;
    for (let a = 0; a < el.attributes.length; a += 1) {
      const attr = el.attributes[a];
      const cru = atdAgendaLimpar(attr.value);
      let nome = '';
      if (/^especialidade$/i.test(attr.name)) nome = cru;
      else {
        const achado = cru.match(/^(?:ESPECIALIDADE|Especialidade)\s*:?\s*(.+)$/);
        if (achado) nome = atdAgendaLimpar(achado[1]);
      }
      if (nome && !/^especialidade/i.test(nome) && /[A-Za-zÀ-ÿ]{3}/.test(nome)) {
        especialidades.push({
          indice,
          nome: typeof sissFriendlySpecialty === 'function' ? sissFriendlySpecialty(nome) : nome
        });
      }
    }
  });
  const especialidadeDe = indice => {
    let achada = '';
    especialidades.forEach(item => { if (item.indice < indice) achada = item.nome; });
    return achada;
  };
  const indiceDe = new Map();
  todos.forEach((el, indice) => indiceDe.set(el, indice));

  const registros = [];
  const vagas = [];
  const vistos = new Set();

  linhas.forEach(el => {
    if (!el.attributes) return;
    const mapa = atdXmlAtributos(el);
    const specialty = especialidadeDe(indiceDe.get(el) || 0);

    const dataTexto = mapa.DT_CONSULTA2 || mapa.DT_CONSULTA || mapa.DT_CONSULTA1 || '';
    let quando = atdDataXml(dataTexto, formatoData);
    if (!quando.date) quando = atdDataXml(mapa.Textbox18 || mapa.Textbox19 || '', formatoData);
    const data = quando.date;
    if (!data) return;
    const hora = atdHoraTexto(mapa.HORA) || atdHoraTexto(mapa.Textbox18 || '') || quando.start || '';

    /* No AG0030 os campos são invertidos em relação aos outros: Paciente2 é a
       data de nascimento e o CPF+nome vêm em NM_PROCEDIMENTO1. */
    const pessoaTexto = ehAg0030
      ? (mapa.NM_PROCEDIMENTO1 || '')
      : atdAgendaPessoaTexto(mapa);
    const pessoa = atdPessoaSiss(pessoaTexto);
    const cadastro = atdDigits(mapa.VL_PRONTUARIO)
      || atdDigits(atdXmlValor(mapa, /cadastro|prontuario|prontuário/i));
    const cns = atdDigits(pessoa.cns) || atdDigits(atdXmlValor(mapa, /cns/i));
    const cpf = atdDigits(pessoa.cpf) || atdDigits(atdXmlValor(mapa, /cpf/i));
    const profissional = atdAgendaProfissional(mapa);
    /* AG0012 usa SITUACAO para o serviço e SITUACAO1 para a situação real. */
    const situacao = atdAgendaLimpar(ehAg0012
      ? (mapa.SITUACAO1 || mapa.SITUACAO)
      : (mapa.SITUACAO || mapa.IC_SITUACAO || mapa.AGENDAMENTO_SITUACAO_NOME || ''));
    const agendaNome = atdAgendaLimpar(mapa.AGENDA_SITUACAO_NOME1 || mapa.AGENDAMENTO_SITUACAO_NOME);
    const temPessoa = Boolean(pessoa.nome || cadastro || cns || cpf);

    if (!temPessoa) {
      /* Sem pessoa e sem hora não é grade: é cabeçalho. Bloqueio de agenda
         (impedimento, manutenção) não é horário livre, mas é guardado para a
         barra de capacidade mostrar o que ficou impedido. */
      if (!hora) return;
      const impedida = BLOQUEADA.test(agendaNome) || BLOQUEADA.test(situacao);
      if (!impedida && !VAZIA.test(agendaNome) && !VAZIA.test(situacao)) return;
      const chaveVaga = `${data}|${hora}|${normalize(profissional)}|${impedida ? 'b' : 'f'}`;
      if (vistos.has(chaveVaga)) return;
      vistos.add(chaveVaga);
      vagas.push({
        date: data,
        start: hora,
        professional: profissional,
        situacao: agendaNome || situacao || (impedida ? 'Impedimento' : 'Livre'),
        blocked: impedida
      });
      return;
    }

    const chave = `${data}|${hora}|${normalize(profissional)}|${atdPessoaChave({ cadastro, cns, cpf, patient: pessoa.nome })}`;
    if (vistos.has(chave)) return;
    vistos.add(chave);

    const servico = ehAg0042
      ? atdAgendaLimpar(mapa.NM_SERVICO_PRESTADO1).replace(/^SERVI[ÇC]O PRESTADO:\s*/i, '')
      : (ehAg0012 ? atdAgendaLimpar(mapa.SITUACAO) : '');
    const procedimento = ehAg0030
      ? atdAgendaLimpar(mapa.NM_PROCEDIMENTO_AGENDADO)
      : atdAgendaLimpar(mapa.NM_PROCEDIMENTO1 || mapa.NM_PROCEDIMENTO);

    registros.push({
      fonte: codigo,
      tipo: 'agendada',
      rotulo: 'Agendamento',
      agendaList: true,
      date: data,
      start: hora,
      professional: profissional,
      specialty,
      patient: pessoa.nome,
      cadastro,
      cns,
      cpf,
      birth: pessoa.birth || (ehAg0030 ? atdIsoDate(mapa.Paciente2) : ''),
      idade: '',
      sexo: '',
      cid: '',
      ciap: '',
      cipesc: '',
      nanda: '',
      descricao: '',
      servico,
      procedure: procedimento,
      situacao,
      bairro: '',
      unidade: meta && meta.unidade ? meta.unidade : ''
    });
  });

  return { registros, colunas: [], vagas };
}

function atdParseXml(codigo, texto, meta) {
  const doc = atdXmlDoc(texto);
  if (!doc) return { registros: [], colunas: [] };
  const todos = Array.from(doc.getElementsByTagName('*'));
  const fonte = ATD_FONTES[codigo] || { tipo: 'agendada', rotulo: 'Atendimento' };
  const diaUnico = Boolean(meta && meta.from && meta.from === meta.to);

  /* O relatório imprime o profissional e a data UMA vez e, abaixo deles, as
     linhas daquele profissional naquele dia. Por isso cada linha herda o
     último profissional/data que apareceu antes dela no documento — nunca
     um valor do fim da lista. */
  const profissionais = [];
  const datas = [];
  const procedimentos = [];
  const servicos = [];
  todos.forEach((el, indice) => {
    if (!el.attributes) return;
    for (let a = 0; a < el.attributes.length; a += 1) {
      const valor = String(el.attributes[a].value || '');
      const prof = valor.match(/(?:^|\n)\s*PROFISSIONAL:\s*([^\n]+)/i);
      if (prof && /[A-Za-zÁÀÂÃÉÊÍÓÔÕÚÇáàâãéêíóôõúç]{3}/.test(prof[1])) {
        profissionais.push({ indice, nome: prof[1].replace(/\s+/g, ' ').trim() });
      }
      const proc = valor.match(/^Procedimento:\s*(?:\d+\s*-\s*)?(.+)$/i);
      if (proc) procedimentos.push({ indice, nome: proc[1].replace(/\s+/g, ' ').trim() });
      const serv = valor.match(/^SERVI[ÇC]O:\s*(.+)$/i);
      if (serv) servicos.push({ indice, nome: serv[1].replace(/\s+/g, ' ').trim() });
      if (/data/i.test(valor)) {
        const dia = valor.match(/(\d{1,2}\/\d{1,2}\/\d{4})/);
        if (dia) datas.push({ indice, valor: dia[1] });
      }
    }
  });

  const linhas = [];
  /* AT0005: cada serviço traz um grupo de profissional e, embaixo, as
     pessoas atendidas em Group2. O relatório tem um "Details" no cabeçalho,
     então precisa desta regra própria antes das genéricas. */
  if (codigo === 'AT0005') {
    todos.forEach((el, indice) => {
      if (el.localName === 'Group2') linhas.push({ el, indice });
    });
  }
  /* AT0056: uma linha por procedimento, com o nome em NM_USUARIO_SAUDE.
     Vem antes do "Details" porque o cabeçalho do relatório também tem um
     elemento Details (sem pessoa) e ele não pode ser confundido com linha. */
  if (!linhas.length) todos.forEach((el, indice) => {
    if (el.attributes && el.attributes.getNamedItem('NM_USUARIO_SAUDE')) {
      linhas.push({ el, indice });
    }
  });
  if (!linhas.length) {
    todos.forEach((el, indice) => {
      if (el.localName !== 'Details') return;
      linhas.push({ el, indice });
    });
  }
  /* PC0004 agrupa por procedimento (Group1) e lista as pessoas em Group3,
     sem profissional e sem cadastro. */
  if (!linhas.length) {
    todos.forEach((el, indice) => {
      if (el.attributes && el.attributes.getNamedItem('DT_INICIO_ATENDIMENTO')) {
        linhas.push({ el, indice });
      }
    });
  }
  /* Relatórios agrupados (sem "Details") repetem um elemento por pessoa,
     como o Group3 do PC0004. */
  if (!linhas.length) {
    todos.forEach((el, indice) => {
      if (!el.attributes) return;
      for (let a = 0; a < el.attributes.length; a += 1) {
        if (/^(DT_|DT$)|nascimento|situacao|situação/i.test(el.attributes[a].name)) {
          linhas.push({ el, indice });
          return;
        }
      }
    });
  }
  /* Relatórios sem "Details": qualquer elemento que traga CNS/CPF. */
  if (!linhas.length) {
    todos.forEach((el, indice) => {
      if (!el.attributes) return;
      for (let a = 0; a < el.attributes.length; a += 1) {
        if (/\[(CNS|CPF):\]/i.test(String(el.attributes[a].value || ''))) {
          linhas.push({ el, indice });
          return;
        }
      }
    });
  }

  const formato = atdFormatoData(datas.map(item => item.valor), meta);
  const registros = [];

  linhas.forEach(linha => {
    const mapa = atdXmlAtributos(linha.el);
    const valores = Object.keys(mapa).map(k => String(mapa[k] || ''));

    const pessoaTexto = valores.find(v => /\[CNS:\]/i.test(v)) || '';
    let pessoa = atdPessoaSiss(pessoaTexto);
    /* PC0004 usa nomes de campo enganosos: Nm_Ocupacao2 traz o CNS e
       IDADE traz o nome completo da pessoa. AT0056 traz o nome em
       NM_USUARIO_SAUDE e o CNS nem sempre aparece. */
    if (!pessoa.cns && mapa.Nm_Ocupacao2 && /^\d{12,15}$/.test(atdDigits(mapa.Nm_Ocupacao2))) {
      pessoa.cns = atdDigits(mapa.Nm_Ocupacao2);
    }
    if (!pessoa.nome && mapa.NM_USUARIO_SAUDE) pessoa.nome = String(mapa.NM_USUARIO_SAUDE).replace(/\s+/g, ' ').trim();
    if (!pessoa.nome && mapa.IDADE) pessoa.nome = String(mapa.IDADE).replace(/\s+/g, ' ').trim();
    if (!pessoa.nome) {
      const nomes = valores
        .map(v => v.replace(/\s+/g, ' ').trim())
        .filter(v => /^[A-ZÁÀÂÃÉÊÍÓÔÕÚÇ][A-ZÁÀÂÃÉÊÍÓÔÕÚÇ'´ ]{5,}$/.test(v) && v.split(' ').length >= 2);
      nomes.sort((a, b) => b.length - a.length);
      pessoa = { ...pessoa, nome: nomes[0] || '' };
    }

    let profissional = '';
    for (let i = profissionais.length - 1; i >= 0; i -= 1) {
      if (profissionais[i].indice < linha.indice) { profissional = profissionais[i].nome; break; }
    }
    if (!profissional) {
      const direto = valores.map(v => String(v).match(/(?:^|\n)\s*PROFISSIONAL:\s*([^\n]+)/i)).filter(Boolean)[0];
      if (direto && /[A-Za-zÁÀÂÃÉÊÍÓÔÕÚÇáàâãéêíóôõúç]{3}/.test(direto[1])) {
        profissional = direto[1].replace(/\s+/g, ' ').trim();
      }
    }

    let dataTexto = '';
    for (let i = datas.length - 1; i >= 0; i -= 1) {
      if (datas[i].indice < linha.indice) { dataTexto = datas[i].valor; break; }
    }
    /* AT0056: a data vem do cabeçalho do grupo ("Data Consulta: 11/27/2026
       6:58:41 AM") e o campo Data da linha só traz a hora (com data
       0001-01-01). */
    let quando = atdDataXml(dataTexto, formato);
    const horaDaData = String(mapa.Data || '').match(/(\d{2}:\d{2}(?::\d{2})?)\s*$/);
    if (horaDaData) quando = { ...quando, start: horaDaData[1] };
    if (mapa.DT_INICIO_ATENDIMENTO) quando = atdIsoDateTime(mapa.DT_INICIO_ATENDIMENTO);
    /* AT0005 traz TRÊS horas por linha: entrada no sistema, atendimento e
       saída. A que interessa é a do meio. */
    if (codigo === 'AT0005' && mapa.Data) {
      const partes = String(mapa.Data).split('/').map(item => item.trim());
      const meio = atdHoraTexto(partes[1] || '');
      if (meio) quando = { ...quando, start: meio };
    }
    const hora = String(atdXmlValor(mapa, /HORA|hora/i) || '').trim();
    const data = quando.date || (diaUnico ? meta.from : '');
    if (!data) return;

    const situacao = mapa.IC_SITUACAO || atdXmlValor(mapa, /situacao|situação|status/i) || '';
    if (codigo === 'AT0056' && situacao && !/atendid/i.test(situacao)) return;
    if (codigo === 'AT0005' && situacao && !/atendid/i.test(situacao)) return;

    /* AT0019: Textbox111 = cadastro, Textbox315 = idade, Textbox314 = sexo,
       Textbox211 = procedimento. PC0004: o procedimento vem do grupo acima
       (Group1) e a idade fica em Textbox9. AT0056: NM_PROCEDIMENTO.
       AT0008 (Ficha de atendimento): Textbox128 = cadastro, IDADE e
       Textbox137 = sexo, CID = CID registrado e NM_PROCEDIMENTO = a
       descrição simples do atendimento. */
    const cadastro = atdDigits(
      (codigo === 'AT0008' ? mapa.Textbox128 : '') ||
      mapa.Textbox111 ||
      atdXmlValor(mapa, /cadastro|prontuario|prontuário/i) || '');
    let procedimento = String(mapa.Textbox211 || mapa.NM_PROCEDIMENTO || '').replace(/\s+/g, ' ').trim();
    if (!procedimento) {
      for (let i = procedimentos.length - 1; i >= 0; i -= 1) {
        if (procedimentos[i].indice < linha.indice) { procedimento = procedimentos[i].nome; break; }
      }
    }
    const nascimento = String(mapa.Textbox34 || atdXmlValor(mapa, /nascimento/i) || '');
    /* A idade só é aceita de campos que realmente guardam anos de vida.
       O AT0056 usa "IDADE" para outra coisa (e o valor 1 não é idade). */
    const idadeBruta = codigo === 'AT0008'
      ? String(mapa.IDADE || '').trim()
      : (codigo === 'AT0019' || codigo === 'PC0004' ? String(mapa.Textbox315 || mapa.Textbox9 || '').trim() : '');
    const idade = /^\d{1,3}$/.test(idadeBruta) && Number(idadeBruta) <= 130 ? idadeBruta : '';
    const cidBruto = String(mapa.CID || '').trim();
    const codigosCampo = sissDiagSepararPorTipo(sissDiagCampoCodigosLista(cidBruto).join(', '));

    if (!pessoa.nome && !cadastro && !pessoa.cns && !pessoa.cpf) return;

    /* AT0056 registra o tipo de compromisso de cada linha ("PRIMEIRA
       CONSULTA", "DEMANDA ESPONTÂNEA"...); só a demanda espontânea é
       atendimento sem agendamento. O AT0005 usa a mesma coluna. */
    let tipo = fonte.tipo;
    if ((codigo === 'AT0056' || codigo === 'AT0005') && mapa.TipoConsulta) {
      tipo = /espont/i.test(String(mapa.TipoConsulta)) ? 'espontanea' : 'agendada';
    }

    /* AT0008 não tem procedimento: o "NM_PROCEDIMENTO" dele é a descrição
       do atendimento ("PSICÓLOGO"), que fica em campo próprio para não
       poluir a contagem de procedimentos. */
    const descricao = codigo === 'AT0008'
      ? String(mapa.NM_PROCEDIMENTO || '').replace(/\s+/g, ' ').trim()
      : '';
    let procedimentoFinal = codigo === 'AT0008' ? '' : procedimento;
    if (/^(N[ÃA]O INFORMADO|-+)$/i.test(procedimentoFinal)) procedimentoFinal = '';
    /* AT0005: o serviço (Consulta clínica, Enfermagem...) agrupa as linhas. */
    let servico = '';
    if (codigo === 'AT0005') {
      for (let i = servicos.length - 1; i >= 0; i -= 1) {
        if (servicos[i].indice < linha.indice) { servico = servicos[i].nome; break; }
      }
    }

    registros.push({
      fonte: codigo,
      tipo,
      rotulo: fonte.rotulo,
      date: data,
      start: quando.start || hora,
      professional: profissional,
      patient: pessoa.nome,
      cadastro,
      cns: atdDigits(pessoa.cns),
      cpf: atdDigits(pessoa.cpf),
      birth: atdIsoDate(nascimento),
      idade,
      sexo: codigo === 'AT0008' ? String(mapa.Textbox137 || '').trim() : '',
      cid: codigosCampo.cid,
      ciap: codigosCampo.ciap,
      cipesc: codigosCampo.cipesc,
      nanda: codigosCampo.nanda,
      descricao,
      servico,
      procedure: /^\d+$/.test(procedimentoFinal) ? '' : procedimentoFinal,
      situacao,
      bairro: String((codigo === 'AT0008' ? mapa.EstabelecimentoSolicitante : '') || mapa.EstabelecimentoSolicitante3 || ''),
      unidade: meta && meta.unidade ? meta.unidade : ''
    });
  });

  return { registros, colunas: [] };
}

/* AT0024 e AT0016 são relatórios por diagnóstico. Eles não trazem
   cadastro, CNS nem CPF: só o nome completo. Por isso cada registro leva a
   marca "nomeSomente" e o diagnóstico fica em "diagnosticos". Na ficha do
   cadastro, essas informações só valem quando o nome é único na base —
   nome repetido não recebe diagnóstico de um relatório sem identificador. */
function atdDiagLimpar(valor) {
  const texto = String(valor || '').replace(/\s+/g, ' ').trim();
  if (!texto) return '';
  if (/^(N[AÃ]O INFORMADO|SEM INFORMA[CÇ][AÃ]O|IGNORADO|NENHUM|[-–—]+)$/i.test(texto)) return '';
  return texto;
}

const SISS_DIAG_TABELA_NOME = { CID10: 'CID-10', CIAP2: 'CIAP2', CIPESC: 'CIPESC', NANDA: 'NANDA' };
function sissDiagTabelaNormalizar(tabela) {
  const t = String(tabela || '').trim().toUpperCase();
  if (!t) return '';
  if (/CIPESC/.test(t)) return 'CIPESC';
  if (/CIAP/.test(t)) return 'CIAP2';
  if (/CID/.test(t)) return 'CID10';
  if (/NANDA/.test(t)) return 'NANDA';
  return t;
}
function sissDiagTabelaConhecida(tabela) {
  return tabela === 'CID10' || tabela === 'CIAP2' || tabela === 'CIPESC' || tabela === 'NANDA';
}
function sissDiagTabelaLabel(tabela) {
  const t = sissDiagTabelaNormalizar(tabela);
  return SISS_DIAG_TABELA_NOME[t] || (t || 'Diagnóstico');
}
function sissDiagTipoCodigo(codigo) {
  const c = String(codigo || '').trim().replace(',', '.').toUpperCase();
  if (!c) return '';
  /* CIPESC também usa códigos com letra e ponto ("A.2", "A.6"). */
  if (/^[A-Z]\.\d{1,2}$/.test(c)) return 'letterdot';
  if (/^[A-Z]\d{2,3}(?:\.\d{1,2})?$/.test(c)) return 'alpha';
  if (/^-?\d{1,3}\.\d{1,3}$/.test(c)) return 'decimal';
  if (/^-?\d{1,6}$/.test(c)) return 'inteiro';
  return '';
}
/* Tabela provável quando só o formato do código é conhecido. Código com
   letra + dígitos ainda pode ser CID-10 ou CIAP2; o catálogo (coluna TABELA
   DIAGNÓSTICO) é quem decide quando está presente. */
function sissDiagTabelaPorTipo(codigo) {
  const c = String(codigo || '').trim().replace(',', '.').toUpperCase();
  const tipo = sissDiagTipoCodigo(c);
  if (tipo === 'alpha') return 'CID10';
  if (tipo === 'letterdot' || tipo === 'decimal') return 'CIPESC';
  if (tipo === 'inteiro') return c.replace(/[^0-9]/g, '').length > 3 ? 'NANDA' : 'CIAP2';
  return '';
}
function sissDiagTabelaCompativel(tabela, codigo) {
  const t = sissDiagTabelaNormalizar(tabela);
  if (!t) return true;
  const c = String(codigo || '').trim().replace(',', '.').toUpperCase();
  const tipo = sissDiagTipoCodigo(c);
  if (!tipo) return false;
  if (t === 'CID10') return tipo === 'alpha';
  if (t === 'CIAP2') return tipo === 'alpha' || (tipo === 'inteiro' && c.replace(/[^0-9]/g, '').length <= 3)
    || tipo === 'decimal';
  if (t === 'CIPESC') return tipo === 'letterdot' || tipo === 'decimal' || tipo === 'inteiro';
  if (t === 'NANDA') return tipo === 'inteiro' && c.replace(/[^0-9]/g, '').length >= 4;
  return true;
}
function sissDiagCampoPorTabela(tabela) {
  const t = sissDiagTabelaNormalizar(tabela);
  if (t === 'CID10') return 'cid';
  if (t === 'CIAP2') return 'ciap';
  if (t === 'CIPESC') return 'cipesc';
  if (t === 'NANDA') return 'nanda';
  return '';
}
/* Lista de códigos separados por vírgula/espaço em um campo do atendimento.
   Só aceita a string inteira formada por códigos conhecidos; qualquer outro
   texto é descartado (não vira código por acidente). */
function sissDiagNormalizarCampoCodigos(valor) {
  const bruto = String(valor || '').trim();
  if (!bruto) return '';
  const re = /-?[A-Z]\.\d{1,2}|-?[A-Z]\d{2,3}(?:[.,]\d{1,2})?|\d{4,6}|-?\d{1,3}(?:[.,]\d{1,3})?/gi;
  let resto = bruto;
  const codigos = [];
  let achado;
  while ((achado = re.exec(bruto)) !== null) {
    codigos.push(achado[0]);
    resto = resto.replace(achado[0], ' ');
  }
  if (/[A-Za-z0-9]/.test(resto)) return '';
  return [...new Set(codigos.map(item => item.replace(',', '.').replace(/\.$/, '').toUpperCase()))].join(', ');
}
/* Leitura tolerante de um campo que pode misturar código e descrição
   ("J02 - AMIGDALITE AGUDA") ou trazer vários códigos separados. */
function sissDiagCampoCodigosLista(valor) {
  const bruto = String(valor || '').trim();
  if (!bruto) return [];
  const normalizado = sissDiagNormalizarCampoCodigos(bruto);
  if (normalizado) return normalizado.split(', ');
  const out = [];
  const vistos = new Set();
  bruto.split(/[\n;|]+|,(?=\s)/).forEach(parte => {
    const info = sissDiagInfoTexto(String(parte || '').trim());
    if (info.codigo && !vistos.has(info.codigo)) {
      vistos.add(info.codigo);
      out.push(info.codigo);
    }
  });
  return out;
}
/* Extrai o código e a tabela provável do começo de um texto de diagnóstico.
   A ordem dos formatos importa: "10.10" não pode virar "10"; "00002" é NANDA;
   "-46CONSULTA..." tem código colado ao nome. */
function sissDiagInfoTexto(texto) {
  let bruto = String(texto || '').trim().replace(/^['\u2019]\s*/, '');
  if (!bruto) return { codigo: '', tipo: '', tabela: '' };
  /* Alguns relatórios repetem o código: "10. - 10.10 INTEGRIDADE..." ou
     "A.2 - A.2 ANSIEDADE...". O segundo é o mais completo. */
  let repetido = bruto.match(/^(\d{1,3})\.\s*[-\u2013]\s*(\d{1,3}(?:[.,]\d{1,3})?)\b/);
  if (repetido) {
    const codigo = repetido[2].replace(',', '.').replace(/\.$/, '').toUpperCase();
    const tipo = sissDiagTipoCodigo(codigo);
    return { codigo, tipo, tabela: sissDiagTabelaPorTipo(codigo) };
  }
  repetido = bruto.match(/^([A-Z]\.\d{1,2})\s*[-\u2013]\s*\1\b/i);
  if (repetido) {
    const codigo = repetido[1].toUpperCase();
    return { codigo, tipo: sissDiagTipoCodigo(codigo), tabela: 'CIPESC' };
  }
  const achado = bruto.match(/^(-?[A-Z]\.\d{1,2}|-?[A-Z]\d{2,3}(?:[.,]\d{1,2})?|-?\d{4,6}|-?\d{1,3}(?:[.,]\d{1,3})?)(?![\d])/i);
  if (!achado) return { codigo: '', tipo: '', tabela: '' };
  const resto = bruto.slice(achado[0].length);
  /* Um código só é aceito no começo quando é o texto inteiro ou termina em
     separador/pontuação, ou quando a descrição vem colada em maiúsculas
     ("-46CONSULTA..."). Números soltos no meio de uma frase não valem. */
  if (resto && !/^[\s.,;:\-\u2013]/.test(resto) && !/^[A-Z\u00c0-\u00da]/.test(resto)) {
    return { codigo: '', tipo: '', tabela: '' };
  }
  const codigo = achado[1].replace(',', '.').replace(/\.$/, '').toUpperCase();
  if (/^0+$/.test(codigo)) return { codigo: '', tipo: '', tabela: '' };
  const tipo = sissDiagTipoCodigo(codigo);
  return { codigo, tipo, tabela: sissDiagTabelaPorTipo(codigo) };
}
function sissDiagJuntarCampos(a, b) {
  const lista = [...sissDiagCampoCodigosLista(a), ...sissDiagCampoCodigosLista(b)];
  return sissDiagNormalizarCampoCodigos(lista.join(', '));
}
function sissDiagPrimeiroCodigo(valor) {
  return sissDiagCampoCodigosLista(valor)[0] || '';
}
function sissDiagSepararPorTipo(valor) {
  const listas = { cid: [], ciap: [], cipesc: [], nanda: [] };
  sissDiagCampoCodigosLista(valor).forEach(codigo => {
    const campo = sissDiagCampoPorTabela(sissDiagTabelaPorTipo(codigo));
    if (campo) listas[campo].push(codigo);
  });
  const saida = {};
  Object.keys(listas).forEach(campo => { saida[campo] = sissDiagNormalizarCampoCodigos(listas[campo].join(', ')); });
  return saida;
}

/* O Power BI exporta o diagnóstico com o código junto: "K02 - CARIE
   DENTÁRIA", "4.7 - 4.7 CORRIMENTO VAGINAL", "'-30 - EXAME...". A tabela
   (CID10, CIAP2, CIPESC, NANDA) muda o formato do código: CIAP2/CIPESC usam
   números e letras de 3 posições; CID10 usa letra + 2/3 dígitos. */
function sissDiagCodigo(texto, tabela) {
  const bruto = String(texto || '').trim().replace(/^['\u2019]\s*/, '');
  if (!bruto) return '';
  const tipoTabela = sissDiagTabelaNormalizar(tabela);
  const info = sissDiagInfoTexto(bruto);
  if (!info.codigo) return '';
  if (!tipoTabela || sissDiagTabelaCompativel(tipoTabela, info.codigo)) return info.codigo;
  /* A tabela da linha manda; quando o texto não bate com ela, tenta a
     leitura genérica de um código no começo. */
  if (tipoTabela === 'CIPESC') {
    const cipesc = bruto.match(/^([A-Z]\.\d{1,2}|-?\d{1,3}[.,]\d{1,3})/i);
    if (cipesc) return cipesc[1].replace(',', '.').replace(/\.$/, '').toUpperCase();
  }
  return '';
}
function sissDiagSemCodigo(texto) {
  let s = String(texto || '').trim().replace(/^['\u2019]\s*/, '');
  /* Alguns relatórios repetem o código no começo ("1.1 - 1.1 - ...",
     "10. - 10.10 ...", "A.2 - A.2 ...") e outros colam código e nome
     ("-46CONSULTA..."). Remove só o prefixo de código. */
  for (let i = 0; i < 5; i += 1) {
    const antes = s;
    s = s
      .replace(/^\d{1,3}\.\s*[-\u2013]\s*\d{1,3}(?:[.,]\d{1,3})?\.?\s*/, '')
      .replace(/^[A-Z]\.\d{1,2}\s*[-\u2013]\s*/i, '')
      .replace(/^-?[A-Z]\.\d{1,2}\.?\s*[-\u2013]?\s*/i, '')
      .replace(/^-?[A-Z]\d{2,3}(?:[.,]\d{1,2})?\.?\s*[-\u2013]\s*/i, '')
      .replace(/^-?[A-Z]\d{2,3}(?:[.,]\d{1,2})?\.?\s+(?=[A-Z\u00c0-\u00da])/i, '')
      .replace(/^\d{4,6}\s*[-\u2013]\s*/, '')
      .replace(/^-?\d{1,3}(?:[.,]\d{1,3})?\.?\s*[-\u2013]\s*/, '')
      .replace(/^-?\d{1,3}(?:[.,]\d{1,3})?\.?\s+(?=[A-Z\u00c0-\u00da])/, '')
      .replace(/^-?\d{1,3}(?=[A-Z\u00c0-\u00da])/, '');
    if (s === antes) break;
  }
  return s.trim();
}
function atdDiagCodigoInfo(texto) {
  const info = sissDiagInfoTexto(texto);
  return { codigo: info.codigo, tipo: info.tipo, tabela: info.tabela };
}
function atdDiagCid(texto) {
  const info = sissDiagInfoTexto(texto);
  return info.tipo === 'alpha' ? info.codigo : '';
}
function atdDiagSemCodigo(texto) {
  return sissDiagSemCodigo(texto) || String(texto || '').trim();
}

/* Código de uma linha do catálogo de admissões. O catálogo guardado por
   versões antigas colocava o código CIAP2 na coluna "cid"; a tabela da linha
   manda mais que o nome da coluna. Linhas sem tabela reconhecida têm a
   tabela inferida pelo formato do código. */
function sissDiagRowTabela(row) {
  if (!row) return '';
  const declarada = sissDiagTabelaNormalizar(row.tabela);
  if (sissDiagTabelaConhecida(declarada)) return declarada;
  if (sissDiagPrimeiroCodigo(row.cipesc)) return 'CIPESC';
  if (sissDiagPrimeiroCodigo(row.ciap)) return 'CIAP2';
  if (sissDiagPrimeiroCodigo(row.nanda)) return 'NANDA';
  const doCampo = sissDiagPrimeiroCodigo(row.codigo) || sissDiagPrimeiroCodigo(row.cid);
  const doTexto = sissDiagInfoTexto(row.diagnostico).codigo;
  const primeiro = doCampo || doTexto;
  if (!primeiro) return '';
  const tipo = sissDiagTipoCodigo(primeiro);
  if (tipo === 'alpha') return sissDiagPrimeiroCodigo(row.cid) ? 'CID10' : 'CIAP2';
  return sissDiagTabelaPorTipo(primeiro);
}
function sissDiagRowCodigo(row) {
  if (!row) return '';
  const tabela = sissDiagRowTabela(row);
  const doTexto = sissDiagCodigo(row.diagnostico, tabela) || sissDiagInfoTexto(row.diagnostico).codigo;
  const campo = nome => sissDiagPrimeiroCodigo(row[nome]);
  const escolher = (...valores) => {
    for (let i = 0; i < valores.length; i += 1) {
      const c = String(valores[i] || '').trim();
      if (c) return c;
    }
    return '';
  };
  if (tabela === 'CID10') return escolher(campo('cid'), doTexto, campo('codigo'));
  if (tabela === 'CIAP2') return escolher(campo('ciap'), doTexto, campo('cid'), campo('codigo'));
  if (tabela === 'CIPESC') {
    const doCampo = campo('cipesc');
    /* "10" guardado por versão antiga perde para o "10.10" do texto. */
    if (doTexto && (!doCampo || doTexto.length > doCampo.length || doTexto.includes('.'))) return doTexto;
    return escolher(doCampo, doTexto, campo('cid'));
  }
  if (tabela === 'NANDA') return escolher(doTexto, campo('nanda'), campo('codigo'), campo('cid'));
  return escolher(campo('codigo'), campo('cid'), campo('ciap'), campo('cipesc'), doTexto);
}
/* Todos os códigos de diagnóstico de um atendimento, com a terminologia.
   Inclui os campos atuais (cid/ciap/cipesc/nanda) e, por segurança, códigos
   que ainda estejam no texto de diagnosticos de registros antigos. */
function sissDiagCodigosRegistro(record) {
  if (!record) return [];
  const out = [];
  const vistos = new Set();
  const adicionar = (codigo, tabela) => {
    const c = String(codigo || '').trim().replace(',', '.').replace(/\.$/, '').toUpperCase();
    if (!c) return;
    const t = sissDiagTabelaNormalizar(tabela);
    const chave = `${t}|${c}`;
    if (vistos.has(chave)) return;
    vistos.add(chave);
    out.push({ codigo: c, tabela: t });
  };
  const campos = [
    ['cid', 'CID10'],
    ['ciap', 'CIAP2'],
    ['cipesc', 'CIPESC'],
    ['nanda', 'NANDA']
  ];
  campos.forEach(([campo, tabela]) => {
    sissDiagCampoCodigosLista(record && record[campo]).forEach(codigo => adicionar(codigo, tabela));
  });
  const bruto = Array.isArray(record && record.diagnosticos)
    ? record.diagnosticos
    : [record && record.diagnosticos];
  bruto.forEach(texto => {
    const info = sissDiagInfoTexto(texto);
    if (!info.codigo || out.some(item => item.codigo === info.codigo)) return;
    adicionar(info.codigo, info.tabela);
  });
  return out;
}

/* O mesmo diagnóstico pode vir do AT0024 e do AT0016 com acento, caixa ou
   pontuação diferente. Guarda a primeira redação e junta as variantes. */
function atdDiagUnicos(listas) {
  const mapa = new Map();
  const adicionar = valor => {
    const texto = String(valor || '').replace(/\s+/g, ' ').trim();
    if (!texto) return;
    const chave = searchNormalize(texto);
    if (chave && !mapa.has(chave)) mapa.set(chave, texto);
  };
  (listas || []).forEach(item => {
    if (Array.isArray(item)) item.forEach(adicionar);
    else adicionar(item);
  });
  return [...mapa.values()];
}

function atdDiagRegistro(codigo, dados) {
  const fonte = ATD_FONTES[codigo] || { tipo: 'agendada', rotulo: 'Atendimento' };
  const diagBruto = atdDiagLimpar(dados.diagnostico);
  const info = atdDiagCodigoInfo(diagBruto);
  /* Código de 2/3 posições começando por letra pode ser CID10 ou CIAP2;
     fica em cid até o catálogo de admissões dizer a tabela certa. Códigos
     numéricos, com ponto (CIPESC) e com 4+ dígitos (NANDA) já entram no
     campo da sua terminologia. */
  const campo = sissDiagCampoPorTabela(info.tabela);
  const cid = campo === 'cid' ? info.codigo : '';
  const ciap = campo === 'ciap' ? info.codigo : '';
  const cipesc = campo === 'cipesc' ? info.codigo : '';
  const nanda = campo === 'nanda' ? info.codigo : '';
  const diag = atdDiagSemCodigo(diagBruto);
  return {
    fonte: codigo,
    tipo: fonte.tipo,
    rotulo: fonte.rotulo,
    date: dados.date,
    start: dados.start || '',
    professional: dados.profissional || '',
    specialty: dados.especialidade || '',
    patient: dados.patient || '',
    cadastro: '',
    cns: '',
    cpf: '',
    birth: '',
    idade: dados.idade || '',
    sexo: '',
    cid,
    ciap,
    cipesc,
    nanda,
    descricao: diag,
    diagnosticos: diag ? [diag] : [],
    procedure: '',
    situacao: 'Atendido',
    bairro: '',
    unidade: dados.unidade || '',
    nomeSomente: true,
    diagnosticoNomeSomente: true
  };
}

function atdParseDiagnosticoXml(codigo, texto, meta) {
  const doc = atdXmlDoc(texto);
  if (!doc) return { registros: [], colunas: [] };
  const todos = Array.from(doc.getElementsByTagName('*'));
  const registros = [];
  const unidade = meta && meta.unidade ? meta.unidade : '';
  let profissional = '';
  let especialidade = '';
  let patient = '';
  let idade = '';

  if (codigo === 'AT0024') {
    todos.forEach(el => {
      const nome = String(el.localName || '');
      if (nome === 'Group1') {
        const cabecalho = String(el.getAttribute('Textbox25') || '');
        const ocupacao = cabecalho.match(/Ocupa[çc][ãa]o:\s*([^\r\n]+)/i);
        const prof = cabecalho.match(/Profissional:\s*([^\r\n]+)/i);
        if (ocupacao) especialidade = ocupacao[1].replace(/\s+/g, ' ').trim();
        if (prof) profissional = prof[1].replace(/\s+/g, ' ').trim();
        return;
      }
      if (nome !== 'Group3') return;
      /* Os nomes dos campos enganam: Nm_Ocupacao2 é o paciente e
         IC_SITUACAO2 é a data do atendimento. */
      const quando = atdIsoDateTime(el.getAttribute('IC_SITUACAO2') || '');
      const pessoa = atdDiagLimpar(el.getAttribute('Nm_Ocupacao2') || '');
      if (!quando.date || !pessoa) return;
      registros.push(atdDiagRegistro(codigo, {
        date: quando.date,
        start: quando.start,
        profissional,
        especialidade,
        patient: pessoa,
        diagnostico: el.getAttribute('Diagnostico') || '',
        unidade
      }));
    });
    return { registros, colunas: [] };
  }

  /* AT0016: Group2 é o cabeçalho do paciente (nome, idade e profissional);
     Group3 é cada diagnóstico, com a data em DT_RECEPCAO. */
  todos.forEach(el => {
    const nome = String(el.localName || '');
    if (nome === 'Group2') {
      const textoPaciente = String(el.getAttribute('Textbox9') || '').replace(/\s+/g, ' ').trim();
      const idadeAchada = textoPaciente.match(/-\s*Idade:\s*(\d{1,3})/i);
      idade = idadeAchada ? idadeAchada[1] : '';
      patient = textoPaciente
        .replace(/^Paciente:\s*/i, '')
        .replace(/\s*-\s*Idade:.*$/i, '')
        .trim();
      const prof = String(el.getAttribute('Textbox18') || '').match(/Profissional:\s*(.+)$/i);
      profissional = prof ? prof[1].replace(/\s+/g, ' ').trim() : '';
      return;
    }
    if (nome !== 'Group3') return;
    const quando = atdIsoDateTime(el.getAttribute('DT_RECEPCAO') || '');
    if (!quando.date || !patient) return;
    registros.push(atdDiagRegistro(codigo, {
      date: quando.date,
      start: quando.start,
      profissional,
      especialidade,
      patient,
      idade,
      diagnostico: el.getAttribute('Nm_Ocupacao2') || '',
      unidade
    }));
  });
  return { registros, colunas: [] };
}

function atdParseRelatorio(codigo, texto, meta) {
  if ((codigo === 'AT0024' || codigo === 'AT0016') && /^\s*<\?xml|<Report[\s>]/i.test(String(texto || ''))) {
    return atdParseDiagnosticoXml(codigo, texto, meta);
  }
  if (codigo === 'AT0000' || codigo === 'AG0042' || codigo === 'AG0030' || codigo === 'AG0012') {
    if (/^\s*<\?xml|<Report[\s>]/i.test(String(texto || ''))) {
      return atdParseAgendaXml(codigo, texto, meta);
    }
  }
  if (/^\s*<\?xml|<Report[\s>]/i.test(String(texto || ''))) {
    return atdParseXml(codigo, texto, meta);
  }
  const linhas = atdSplitLines(texto);
  if (linhas.length < 2) return { registros: [], colunas: [] };
  const delim = atdDelimiter(linhas[0]);
  const colunas = atdSplitRow(linhas[0], delim);
  const idx = atdHeaderIndex(colunas);
  const fonte = ATD_FONTES[codigo] || { tipo: 'agendada', rotulo: 'Atendimento' };
  /* AT0056 pode vir sem a data de cada linha: o relatório é de um dia.
     Nesse caso a data é a do período pedido, nunca uma data inventada. */
  const diaUnico = Boolean(meta && meta.from && meta.from === meta.to);
  const registros = [];

  for (let i = 1; i < linhas.length; i += 1) {
    const campos = atdSplitRow(linhas[i], delim);
    if (!campos.length) continue;
    const pega = chave => (idx[chave] >= 0 ? String(campos[idx[chave]] || '').trim() : '');
    const quando = atdIsoDateTime(pega('data'));
    const data = quando.date || (diaUnico ? meta.from : '');
    if (!data) continue;
    const nome = pega('nome');
    const situacao = pega('situacao');
    /* AT0056 traz situação: "Atendido" é atendimento; o resto é ruído. */
    if (codigo === 'AT0056' && situacao && !/atendid/i.test(situacao)) continue;
    if (!nome && !pega('cadastro') && !pega('cns') && !pega('cpf')) continue;
    const procedimento = pega('procedimento');
    registros.push({
      fonte: codigo,
      tipo: fonte.tipo,
      rotulo: fonte.rotulo,
      date: data,
      start: quando.date ? quando.start : '',
      professional: pega('profissional'),
      patient: nome,
      cadastro: pega('cadastro'),
      cns: atdDigits(pega('cns')),
      cpf: atdDigits(pega('cpf')),
      birth: atdIsoDate(pega('nascimento')),
      idade: pega('idade'),
      procedure: /^\d+$/.test(procedimento) ? '' : procedimento,
      situacao: situacao,
      unidade: meta && meta.unidade ? meta.unidade : ''
    });
  }
  return { registros, colunas };
}

/* ---------------- pessoa e duplicidade ---------------- */

/* Ligação com o cadastro: número de cadastro, depois CNS, CPF e, por
   último, o nome. O nome basta porque o Jaci conta no máximo uma consulta
   por pessoa, profissional e dia; nascimento divergente (ou ausente) entre
   dois relatórios não pode virar duas consultas. */
function atdPessoaChave(registro) {
  if (registro.cadastro) return `n:${atdDigits(registro.cadastro)}`;
  if (registro.cns) return `s:${registro.cns}`;
  if (registro.cpf) return `c:${registro.cpf}`;
  return `u:${normalize(registro.patient)}`;
}

/* Uma pessoa pode ser atendida por mais de um profissional no mesmo dia,
   mas não duas vezes pelo mesmo profissional. */
function atdChave(registro) {
  const prof = normalize(registro.professional);
  return `${registro.date}|${prof}|${atdPessoaChave(registro)}`;
}

/* Todas as formas de reconhecer a mesma pessoa num atendimento. Serve para
   juntar o PC0004 (que não traz profissional nem cadastro) ao AT0019 do
   mesmo dia, mesmo que cada um use um identificador diferente. */
function atdChavesPessoa(registro) {
  const chaves = [];
  if (registro.cadastro) chaves.push(`n:${atdDigits(registro.cadastro)}`);
  if (registro.cns) chaves.push(`s:${registro.cns}`);
  if (registro.cpf) chaves.push(`c:${atdDigits(registro.cpf)}`);
  if (registro.birth && registro.patient) chaves.push(`d:${normalize(registro.patient)}|${registro.birth}`);
  if (registro.patient) chaves.push(`u:${normalize(registro.patient)}`);
  return chaves;
}

/* Junta dois registros do mesmo atendimento: os procedimentos e serviços
   somam, e o que existe num completa o que falta no outro. */
function atdFundir(base, item) {
  if (!base) return item;
  if (!item) return base;
  const procedimentos = new Set();
  const servicos = new Set();
  const diagnosticos = new Set();
  [base, item].forEach(origem => {
    if (!origem) return;
    if (origem.procedure) procedimentos.add(String(origem.procedure).replace(/\s+/g, ' ').trim());
    (origem.procedures || []).forEach(proc => procedimentos.add(String(proc).replace(/\s+/g, ' ').trim()));
    if (origem.servico) servicos.add(String(origem.servico).replace(/\s+/g, ' ').trim());
    (origem.servicos || []).forEach(nome => servicos.add(String(nome).replace(/\s+/g, ' ').trim()));
    (origem.diagnosticos || []).forEach(diag => diagnosticos.add(String(diag).replace(/\s+/g, ' ').trim()));
  });
  procedimentos.delete('');
  servicos.delete('');
  const diagsUnicos = atdDiagUnicos([...diagnosticos]);
  return {
    ...base,
    ...item,
    id: base.id || item.id,
    date: base.date || item.date,
    professional: base.professional || item.professional,
    patient: base.patient || item.patient,
    cadastro: base.cadastro || item.cadastro,
    cns: base.cns || item.cns,
    cpf: base.cpf || item.cpf,
    birth: base.birth || item.birth,
    specialty: base.specialty || item.specialty,
    idade: base.idade || item.idade,
    sexo: base.sexo || item.sexo,
    cid: sissDiagJuntarCampos(base.cid, item.cid),
    ciap: sissDiagJuntarCampos(base.ciap, item.ciap),
    cipesc: sissDiagJuntarCampos(base.cipesc, item.cipesc),
    nanda: sissDiagJuntarCampos(base.nanda, item.nanda),
    descricao: base.descricao || item.descricao,
    diagnosticos: diagsUnicos,
    diagnosticoNomeSomente: Boolean(base.diagnosticoNomeSomente || item.diagnosticoNomeSomente),
    nomeSomente: Boolean((base.nomeSomente || item.nomeSomente)
      && !(base.cadastro || item.cadastro || base.cns || item.cns || base.cpf || item.cpf)),
    bairro: base.bairro || item.bairro,
    situacao: base.situacao || item.situacao,
    start: base.start || item.start,
    procedure: base.procedure || item.procedure,
    procedures: [...procedimentos],
    servico: base.servico || item.servico,
    servicos: [...servicos],
    tipo: (base.tipo === 'espontanea' || item.tipo === 'espontanea') ? 'espontanea' : (base.tipo || item.tipo),
    /* Só é "listagem de agendamento" quando nenhuma fonte comprovou
       atendimento: qualquer relatório de atendimento manda mais. */
    agendaList: Boolean(base.agendaList && item.agendaList),
    rotulo: base.rotulo || item.rotulo,
    fontes: [...new Set([
      ...(base.fontes || (base.fonte ? [base.fonte] : [])),
      ...(item.fontes || (item.fonte ? [item.fonte] : []))
    ])]
  };
}

/* Junta dois registros do MESMO atendimento que chegaram por relatórios
   diferentes, cada um com um documento (cadastro, CNS, CPF, nome).
   As listas somam e o dado mais completo prevalece. */
function atdJuntarAtendimento(base, item) {
  if (!base) return item;
  if (!item) return base;
  const procedimentos = new Set();
  const servicos = new Set();
  const diagnosticos = new Set();
  [base, item].forEach(origem => {
    if (!origem) return;
    if (origem.procedure) procedimentos.add(String(origem.procedure).replace(/\s+/g, ' ').trim());
    (origem.procedures || []).forEach(proc => procedimentos.add(String(proc).replace(/\s+/g, ' ').trim()));
    if (origem.servico) servicos.add(String(origem.servico).replace(/\s+/g, ' ').trim());
    (origem.servicos || []).forEach(nome => servicos.add(String(nome).replace(/\s+/g, ' ').trim()));
    (origem.diagnosticos || []).forEach(diag => diagnosticos.add(String(diag).replace(/\s+/g, ' ').trim()));
  });
  const diagsUnicos = atdDiagUnicos([...diagnosticos]);
  const fontes = [...new Set([
    ...(base.fontes || (base.fonte ? [base.fonte] : [])),
    ...(item.fontes || (item.fonte ? [item.fonte] : []))
  ])];
  return {
    ...base,
    ...item,
    id: base.id || item.id,
    date: base.date || item.date,
    professional: base.professional || item.professional,
    patient: base.patient || item.patient,
    cadastro: base.cadastro || item.cadastro,
    cns: base.cns || item.cns,
    cpf: base.cpf || item.cpf,
    birth: base.birth || item.birth,
    specialty: base.specialty || item.specialty,
    idade: base.idade || item.idade,
    sexo: base.sexo || item.sexo,
    cid: sissDiagJuntarCampos(base.cid, item.cid),
    ciap: sissDiagJuntarCampos(base.ciap, item.ciap),
    cipesc: sissDiagJuntarCampos(base.cipesc, item.cipesc),
    nanda: sissDiagJuntarCampos(base.nanda, item.nanda),
    descricao: base.descricao || item.descricao,
    diagnosticos: diagsUnicos,
    diagnosticoNomeSomente: Boolean(base.diagnosticoNomeSomente || item.diagnosticoNomeSomente),
    nomeSomente: Boolean((base.nomeSomente || item.nomeSomente)
      && !(base.cadastro || item.cadastro || base.cns || item.cns || base.cpf || item.cpf)),
    bairro: base.bairro || item.bairro,
    situacao: atdSituacaoMelhor(base.situacao, item.situacao),
    start: base.start || item.start,
    procedure: base.procedure || item.procedure,
    procedures: [...procedimentos].filter(Boolean),
    servico: base.servico || item.servico,
    servicos: [...servicos].filter(Boolean),
    tipo: (base.tipo === 'espontanea' || item.tipo === 'espontanea') ? 'espontanea' : (base.tipo || item.tipo),
    agendaList: Boolean(base.agendaList && item.agendaList),
    rotulo: base.rotulo || item.rotulo,
    fontes
  };
}

/* Presença confirmada vale mais que falta, que vale mais que "agendado". */
function atdSituacaoMelhor(a, b) {
  const forca = valor => {
    const texto = normalize(valor);
    if (/^(admitido|atendido|realizado|agenda utilizada)/.test(texto)) return 3;
    if (/^(faltou|cancelado|nao realizado|transferido|reserva cancelada)/.test(texto)) return 2;
    if (/^agendado/.test(texto)) return 1;
    return 0;
  };
  return forca(b) > forca(a) ? b : (a || b || '');
}

/* Uma consulta por pessoa, profissional e dia — mesmo que o SISS tenha
   listado cada serviço/procedimento numa linha, e mesmo que uma fonte traga
   o número de cadastro e outra só o nome. */
function atdConsolidar(lista) {
  const entrada = (Array.isArray(lista) ? lista : []).filter(item => item && item.date);

  /* Antes de juntar pela chave final, junta o MESMO atendimento mesmo quando
     cada relatório o identifica por um documento diferente: cadastro num,
     CNS noutro, só o nome noutro. Sem isso, a listagem de agendamentos e a
     ficha de atendimento viravam duas consultas no mesmo dia. */
  const pai = new Map();
  const acha = id => {
    let raiz = id;
    while (pai.get(raiz) !== raiz) raiz = pai.get(raiz);
    let atual = id;
    while (pai.get(atual) !== raiz) {
      const proximo = pai.get(atual);
      pai.set(atual, raiz);
      atual = proximo;
    }
    return raiz;
  };
  const une = (a, b) => {
    const ra = acha(a);
    const rb = acha(b);
    if (ra !== rb) pai.set(rb, ra);
  };
  const dono = new Map();
  entrada.forEach((item, indice) => {
    pai.set(indice, indice);
    if (!item.professional) return;
    atdChavesPessoa(item).forEach(chave => {
      const composta = `${item.date}|${normalize(item.professional)}|${chave}`;
      if (dono.has(composta)) une(indice, dono.get(composta));
      else dono.set(composta, indice);
    });
  });
  const grupos = new Map();
  entrada.forEach((item, indice) => {
    const raiz = acha(indice);
    grupos.set(raiz, grupos.has(raiz) ? atdJuntarAtendimento(grupos.get(raiz), item) : { ...item });
  });

  const consolidado = new Map();
  [...grupos.values()].forEach(item => {
    const chave = atdChave(item);
    const atual = consolidado.get(chave);
    consolidado.set(chave, { ...(atual ? atdFundir(atual, item) : item), id: chave });
  });
  return [...consolidado.values()].map(item => {
    /* Idade e CID só valem quando vieram de um relatório que os traz de
       verdade (ficha AT0008, AT0019 ou PC0004). O AT0056 tem um campo
       "IDADE" que não é idade. */
    const fontes = item.fontes || (item.fonte ? [item.fonte] : []);
    const confiavel = fontes.some(fonte => fonte === 'AT0008' || fonte === 'AT0019' || fonte === 'PC0004');
    return {
      ...item,
      idade: confiavel && /^\d{1,3}$/.test(String(item.idade || '')) && Number(item.idade) <= 130 ? item.idade : '',
      cid: sissDiagNormalizarCampoCodigos(item.cid),
      ciap: sissDiagNormalizarCampoCodigos(item.ciap),
      cipesc: sissDiagNormalizarCampoCodigos(item.cipesc),
      nanda: sissDiagNormalizarCampoCodigos(item.nanda)
    };
  }).sort((a, b) =>
    String(a.date).localeCompare(String(b.date)) || String(a.professional).localeCompare(String(b.professional), 'pt-BR'));
}

async function sissAtendimentosSalvar() {
  try {
    const db = await sissAtendimentosOpen();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(SISS_ATENDIMENTOS_STORE, 'readwrite');
      tx.objectStore(SISS_ATENDIMENTOS_STORE).put(SISS_ATENDIMENTOS_STORED, 'all');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (error) {
    /* Sem banco: fica só nesta sessão; a interface continua. */
  }
}

/* O catálogo de admissões fica no mesmo banco local: assim o Jaci instalado
   continua com os diagnósticos depois de fechar, em vez de mostrar o
   relatório como baixado e perder os dados ao reiniciar. */
async function sissDiagCatalogSalvar(catalogo) {
  if (!catalogo || !Array.isArray(catalogo.rows)) return false;
  try {
    const db = await sissAtendimentosOpen();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(SISS_DIAG_STORE, 'readwrite');
      tx.objectStore(SISS_DIAG_STORE).put(catalogo, 'catalog');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return true;
  } catch (error) {
    return false;
  }
}
async function sissDiagCatalogCarregar() {
  try {
    const db = await sissAtendimentosOpen();
    const valor = await new Promise((resolve, reject) => {
      const tx = db.transaction(SISS_DIAG_STORE, 'readonly');
      const request = tx.objectStore(SISS_DIAG_STORE).get('catalog');
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return valor && Array.isArray(valor.rows) ? valor : null;
  } catch (error) {
    return null;
  }
}

/* Reorganiza o que já está guardado depois de mudar a regra de dedupe. */
async function sissAtendimentosConsolidar() {  SISS_ATENDIMENTOS_STORED = atdConsolidar(SISS_ATENDIMENTOS_STORED);
  if (typeof consultaEntriesCache !== 'undefined') consultaEntriesCache.key = '';
  if (typeof sissEventsInvalidate === 'function') sissEventsInvalidate();
  await sissAtendimentosSalvar();
  return SISS_ATENDIMENTOS_STORED;
}

function sissAtendimentos() {
  return SISS_ATENDIMENTOS_STORED;
}

/* Mapas do catálogo de admissões separados por terminologia. O CIAP2 usa
   códigos de 3 posições que podem repetir um CID10 (R05, por exemplo);
   por isso cada tabela tem o seu mapa e a descrição aponta qual tabela. */
let sissDiagMapCache = { catalogo: null, at: '', total: 0, mapas: null };
function sissDiagMapasCatalogo(catalogo) {
  const rows = (catalogo && Array.isArray(catalogo.rows)) ? catalogo.rows : [];
  if (sissDiagMapCache.catalogo === catalogo && sissDiagMapCache.at === String(catalogo && catalogo.at || '')
      && sissDiagMapCache.total === rows.length && sissDiagMapCache.mapas) {
    return sissDiagMapCache.mapas;
  }
  const normalizar = typeof searchNormalize === 'function'
    ? searchNormalize
    : texto => String(texto || '').normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const porCid = {};
  const porCiap = {};
  const porCipesc = {};
  const porNanda = {};
  const porCodigo = {};
  const porDescricao = {};
  rows.forEach(row => {
    const texto = String(row && row.diagnostico || '').trim();
    let codigo = sissDiagRowCodigo(row);
    if (!codigo) {
      const info = sissDiagInfoTexto(texto);
      codigo = info.codigo;
    }
    if (!codigo) return;
    let tabela = sissDiagRowTabela(row) || '';
    if (!sissDiagTabelaConhecida(tabela)) tabela = sissDiagTabelaPorTipo(codigo);
    const entrada = { codigo, tabela, texto };
    if (!porCodigo[codigo]) porCodigo[codigo] = [];
    if (!porCodigo[codigo].some(item => item.tabela === tabela && item.codigo === codigo)) {
      porCodigo[codigo].push(entrada);
    }
    if (tabela === 'CID10' && !porCid[codigo]) porCid[codigo] = texto;
    else if (tabela === 'CIAP2' && !porCiap[codigo]) porCiap[codigo] = texto;
    else if (tabela === 'CIPESC' && !porCipesc[codigo]) porCipesc[codigo] = texto;
    else if (tabela === 'NANDA' && !porNanda[codigo]) porNanda[codigo] = texto;
    const limpo = sissDiagSemCodigo(texto);
    const chave = normalizar(limpo);
    if (chave) {
      if (!porDescricao[chave]) porDescricao[chave] = [];
      if (!porDescricao[chave].some(item => item.tabela === tabela && item.codigo === codigo)) {
        porDescricao[chave].push(entrada);
      }
    }
  });
  const mapas = { normalizar, porCid, porCiap, porCipesc, porNanda, porCodigo, porDescricao };
  sissDiagMapCache = { catalogo, at: String(catalogo && catalogo.at || ''), total: rows.length, mapas };
  return mapas;
}

function sissDiagCatalogCounts(catalogo) {
  const mapas = sissDiagMapasCatalogo(catalogo);
  return {
    cid: Object.keys(mapas.porCid).length,
    ciap: Object.keys(mapas.porCiap).length,
    cipesc: Object.keys(mapas.porCipesc).length,
    nanda: Object.keys(mapas.porNanda).length,
    total: Object.keys(mapas.porCodigo).length
  };
}

/* Completa códigos e descrições dos atendimentos com o catálogo do Power BI
   de admissões (diagnóstico, faixa etária e sexo). Reconhece CID-10, CIAP2,
   CIPESC e NANDA: o código continua no campo da sua terminologia e a
   descrição é guardada sem repetir o código. Nunca apaga um diagnóstico que
   já veio do SISS. */
function sissAplicarCatalogoDiagnosticos(catalogo) {
  if (!catalogo || !Array.isArray(catalogo.rows) || !SISS_ATENDIMENTOS_STORED.length) return 0;
  const mapas = sissDiagMapasCatalogo(catalogo);
  const { normalizar, porCid, porCiap, porCipesc, porNanda, porCodigo, porDescricao } = mapas;
  const ordem = { CID10: 0, CIAP2: 1, CIPESC: 2, NANDA: 3 };
  const mapasTexto = { CID10: porCid, CIAP2: porCiap, CIPESC: porCipesc, NANDA: porNanda };
  const campos = { CID10: 'cid', CIAP2: 'ciap', CIPESC: 'cipesc', NANDA: 'nanda' };
  let mudou = 0;
  SISS_ATENDIMENTOS_STORED.forEach(item => {
    if (!item) return;
    let alterou = false;
    const diagsOriginais = Array.isArray(item.diagnosticos) ? item.diagnosticos.slice() : [];
    const diagsLimpos = atdDiagUnicos(diagsOriginais.map(diag => sissDiagSemCodigo(diag) || String(diag || '').trim()));
    const descNorm = new Set(diagsLimpos.map(diag => normalizar(diag)).filter(Boolean));
    const origem = [];
    Object.keys(campos).forEach(tabela => {
      sissDiagCampoCodigosLista(item[campos[tabela]]).forEach(codigo => origem.push({ codigo, origem: tabela }));
    });
    diagsOriginais.forEach(texto => {
      const info = sissDiagInfoTexto(texto);
      if (!info.codigo || origem.some(origemItem => origemItem.codigo === info.codigo)) return;
      origem.push({ codigo: info.codigo, origem: info.tabela });
    });
    const novos = { CID10: [], CIAP2: [], CIPESC: [], NANDA: [] };
    const vistos = new Set();
    origem.forEach(({ codigo, origem: origemTabela }) => {
      const entradas = porCodigo[codigo] || [];
      let tabela = '';
      if (entradas.length) {
        const porDesc = entradas.filter(entrada => descNorm.has(normalizar(sissDiagSemCodigo(entrada.texto))));
        const candidatas = porDesc.length ? porDesc : entradas;
        const tabelas = [...new Set(candidatas.map(entrada => entrada.tabela).filter(Boolean))];
        if (tabelas.length === 1) tabela = tabelas[0];
        else if (origemTabela && tabelas.includes(origemTabela)) tabela = origemTabela;
        else if (tabelas.includes('CID10') && sissDiagTipoCodigo(codigo) === 'alpha') tabela = 'CID10';
        else tabela = tabelas[0] || origemTabela || '';
      } else {
        tabela = origemTabela || '';
      }
      if (!tabela || !novos[tabela]) {
        tabela = sissDiagTabelaPorTipo(codigo) || origemTabela || 'CID10';
      }
      if (!novos[tabela]) novos[tabela] = [];
      const chave = `${tabela}|${codigo}`;
      if (vistos.has(chave)) return;
      vistos.add(chave);
      novos[tabela].push(codigo);
    });
    /* Uma descrição que veio sem código ganha o código do catálogo; quando
       o mesmo nome existe em mais de uma tabela, escolhe uma só para não
       duplicar o mesmo diagnóstico em CID10 e CIAP2. */
    diagsLimpos.forEach(desc => {
      const entradas = porDescricao[normalizar(desc)] || [];
      if (!entradas.length) return;
      if (entradas.some(entrada => vistos.has(`${entrada.tabela}|${entrada.codigo}`))) return;
      const escolhido = entradas.slice().sort((a, b) => (ordem[a.tabela] ?? 9) - (ordem[b.tabela] ?? 9))[0];
      if (!escolhido || !novos[escolhido.tabela]) return;
      if (novos.CID10.includes(escolhido.codigo) || novos.CIAP2.includes(escolhido.codigo)
          || novos.CIPESC.includes(escolhido.codigo) || novos.NANDA.includes(escolhido.codigo)) return;
      novos[escolhido.tabela].push(escolhido.codigo);
      vistos.add(`${escolhido.tabela}|${escolhido.codigo}`);
    });
    /* O catálogo antigo guardava o código CIPESC truncado (\"10\" para
       \"10.10\"). Quando o texto trouxe o código completo, fica só o
       completo, sem duplicar o mesmo diagnóstico. */
    if (novos.CIPESC.length > 1) {
      novos.CIPESC = novos.CIPESC.filter(codigo => !/^\d{1,3}$/.test(codigo)
        || !novos.CIPESC.some(outro => outro !== codigo && outro.startsWith(`${codigo}.`)));
    }
    const diagsFinal = diagsLimpos.slice();
    const jaTem = valor => diagsFinal.some(diag => normalizar(diag) === normalizar(valor));
    Object.keys(novos).forEach(tabela => {
      (novos[tabela] || []).forEach(codigo => {
        const texto = (mapasTexto[tabela] || {})[codigo] || '';
        if (!texto) return;
        const limpo = sissDiagSemCodigo(texto) || texto;
        if (!limpo || jaTem(limpo)) return;
        diagsFinal.push(limpo);
      });
    });
    const finais = atdDiagUnicos(diagsFinal);
    if (finais.join('\u0001') !== diagsOriginais.join('\u0001')) alterou = true;
    if (finais.length) item.diagnosticos = finais;
    else if (diagsOriginais.length) { item.diagnosticos = []; alterou = true; }
    Object.keys(campos).forEach(tabela => {
      const campo = campos[tabela];
      const novo = novos[tabela].join(', ');
      const atual = String(item[campo] || '');
      if (novo) {
        if (atual !== novo) { item[campo] = novo; alterou = true; }
      } else if (atual) {
        item[campo] = '';
        alterou = true;
      }
    });
    if (!item.descricao && finais.length) { item.descricao = finais[0]; alterou = true; }
    if (alterou) mudou += 1;
  });
  if (mudou) {
    SISS_ATENDIMENTOS_STORED = atdConsolidar(SISS_ATENDIMENTOS_STORED);
    if (typeof consultaEntriesCache !== 'undefined') consultaEntriesCache.key = '';
    if (typeof sissEventsInvalidate === 'function') sissEventsInvalidate();
    sissAtendimentosSalvar();
  }
  return mudou;
}

/* Reorganiza um atendimento guardado por versão antiga: separa os códigos
   por terminologia, remove o código do começo das descrições e mantém o
   texto original quando não há descrição sobrando. */
function sissDiagMigrarRegistro(item) {
  if (!item) return item;
  const campos = { cid: [], ciap: [], cipesc: [], nanda: [] };
  const adicionar = (codigo, tabela) => {
    const c = String(codigo || '').trim().replace(',', '.').replace(/\.$/, '').toUpperCase();
    if (!c) return;
    const campo = sissDiagCampoPorTabela(tabela);
    if (!campo) return;
    if (!campos[campo].includes(c)) campos[campo].push(c);
  };
  [['cid', 'CID10'], ['ciap', 'CIAP2'], ['cipesc', 'CIPESC'], ['nanda', 'NANDA']].forEach(([campo, tabela]) => {
    sissDiagCampoCodigosLista(item[campo]).forEach(codigo => {
      const tipo = sissDiagTipoCodigo(codigo);
      const doTipo = sissDiagTabelaPorTipo(codigo);
      /* Código com letra + dígitos em "cid" continua em cid até o catálogo
         decidir se é CID-10 ou CIAP2; formato claramente de outra tabela
         (número, decimal, NANDA) já vai para o campo certo. Em "cipesc",
         número inteiro positivo é código CIPESC truncado por versão antiga
         (\"10\" para \"10.10\") e não vira CIAP2. */
      if (tabela === 'CID10' && tipo !== 'alpha' && doTipo) adicionar(codigo, doTipo);
      else if (tabela === 'CIAP2' && tipo !== 'alpha' && tipo !== 'inteiro' && doTipo) adicionar(codigo, doTipo);
      else if (tabela === 'CIPESC') {
        if (tipo === 'decimal' || tipo === 'letterdot'
            || (tipo === 'inteiro' && !codigo.startsWith('-') && codigo.length <= 3)) {
          adicionar(codigo, 'CIPESC');
        } else if (doTipo) adicionar(codigo, doTipo);
        else adicionar(codigo, 'CIPESC');
      } else if (tabela === 'NANDA' && !(tipo === 'inteiro' && codigo.replace(/[^0-9]/g, '').length >= 4) && doTipo) {
        adicionar(codigo, doTipo);
      } else adicionar(codigo, tabela);
    });
  });
  const bruto = Array.isArray(item.diagnosticos) ? item.diagnosticos : (item.diagnosticos ? [item.diagnosticos] : []);
  const descricoes = [];
  bruto.forEach(diag => {
    const texto = String(diag || '').trim();
    if (!texto) return;
    const info = sissDiagInfoTexto(texto);
    if (info.codigo) adicionar(info.codigo, info.tabela);
    descricoes.push(sissDiagSemCodigo(texto) || texto);
  });
  const diagnosticos = atdDiagUnicos(descricoes);
  const descricao = sissDiagSemCodigo(item.descricao || '') || diagnosticos[0] || '';
  const saida = { ...item, diagnosticos, descricao };
  Object.keys(campos).forEach(campo => {
    saida[campo] = sissDiagNormalizarCampoCodigos(campos[campo].join(', '));
  });
  return saida;
}

function sissAtendimentosForCNS(cns) {
  const alvo = atdDigits(cns);
  if (!alvo) return [];
  return SISS_ATENDIMENTOS_STORED.filter(item => item.cns === alvo);
}

/* ---------------- armazenamento ---------------- */

function sissAtendimentosOpen() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponível'));
      return;
    }
    const request = indexedDB.open(SISS_ATENDIMENTOS_DB, 3);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('events')) db.createObjectStore('events');
      if (!db.objectStoreNames.contains(SISS_ATENDIMENTOS_STORE)) {
        db.createObjectStore(SISS_ATENDIMENTOS_STORE);
      }
      if (!db.objectStoreNames.contains(SISS_DIAG_STORE)) {
        db.createObjectStore(SISS_DIAG_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Falha ao abrir os atendimentos'));
  });
}

async function sissAtendimentosLoad() {
  try {
    /* A leitura guardada é descartada quando muda a forma de interpretar os
       relatórios (versão), para não misturar registros de um leitor antigo. */
    const VERSAO = '2';
    const CHAVE = 'jaci-siss-atendimentos-versao';
    let salva = '';
    try { salva = localStorage.getItem(CHAVE) || ''; } catch (error) { salva = VERSAO; }
    if (salva !== VERSAO) {
      await sissAtendimentosClear();
      try { localStorage.setItem(CHAVE, VERSAO); } catch (error) { /* sem localStorage */ }
      return [];
    }
    const db = await sissAtendimentosOpen();
    const lista = await new Promise((resolve, reject) => {
      const store = db.transaction(SISS_ATENDIMENTOS_STORE, 'readonly').objectStore(SISS_ATENDIMENTOS_STORE);
      const request = store.get('all');
      request.onsuccess = () => resolve(Array.isArray(request.result) ? request.result : []);
      request.onerror = () => reject(request.error);
    });
    db.close();
    SISS_ATENDIMENTOS_STORED = lista;
    /* Uma vez só: reorganiza o que já estava guardado pela regra nova, que
       reconhece a mesma pessoa por cadastro, CNS, CPF ou nome. A regra 7
       separa os códigos por terminologia (CID-10, CIAP2, CIPESC, NANDA),
       limpa o código repetido no texto e junta diagnósticos que só diferem
       em acento, caixa ou pontuação — sem apagar nenhum atendimento. */
    const REGRA = '7';
    const CHAVE_REGRA = 'jaci-siss-atendimentos-regra';
    let regraSalva = '';
    try { regraSalva = localStorage.getItem(CHAVE_REGRA) || ''; } catch (error) { regraSalva = REGRA; }
    if (regraSalva !== REGRA && lista.length) {
      try {
        SISS_ATENDIMENTOS_STORED = atdConsolidar(lista.map(sissDiagMigrarRegistro));
        await sissAtendimentosSalvar();
        try { localStorage.setItem(CHAVE_REGRA, REGRA); } catch (error) { /* sem localStorage */ }
      } catch (error) { /* mantém o que já estava */ }
    }
    if (typeof consultaEntriesCache !== 'undefined') consultaEntriesCache.key = '';
    if (typeof sissEventsInvalidate === 'function') sissEventsInvalidate();
    return SISS_ATENDIMENTOS_STORED;
  } catch (error) {
    return [];
  }
}

/* Junta o que já existia com a leitura nova. A chave é data + profissional
   + pessoa: reler o mesmo período nunca conta a mesma consulta duas vezes,
   e um profissional diferente no mesmo dia continua sendo outro atendimento. */
async function sissAtendimentosMerge(registros) {
  const entrada = Array.isArray(registros) ? registros.filter(item => item && item.date) : [];
  if (!entrada.length) return SISS_ATENDIMENTOS_STORED;
  const mapa = new Map(SISS_ATENDIMENTOS_STORED.map(item => [item.id, item]));
  entrada.forEach(registro => {
    const chave = atdChave(registro);
    const anterior = mapa.get(chave);
    /* Prefere a fonte que traz cadastro/CPF (AT0019) e some os
       procedimentos quando as duas fontes descrevem o mesmo atendimento. */
    const procedimentos = new Set();
    [anterior, registro].forEach(item => {
      if (!item) return;
      if (item.procedure) procedimentos.add(String(item.procedure).replace(/\s+/g, ' ').trim());
      (item.procedures || []).forEach(proc => procedimentos.add(String(proc).replace(/\s+/g, ' ').trim()));
    });
    const servicos = new Set();
    [anterior, registro].forEach(item => {
      if (!item) return;
      if (item.servico) servicos.add(String(item.servico).replace(/\s+/g, ' ').trim());
      (item.servicos || []).forEach(nome => servicos.add(String(nome).replace(/\s+/g, ' ').trim()));
    });
    const diagnosticos = new Set();
    [anterior, registro].forEach(item => {
      if (!item) return;
      (item.diagnosticos || []).forEach(diag => diagnosticos.add(String(diag).replace(/\s+/g, ' ').trim()));
    });
    const diagsUnicos = atdDiagUnicos([...diagnosticos]);
    mapa.set(chave, {
      ...(anterior || {}),
      ...registro,
      id: chave,
      cadastro: registro.cadastro || (anterior && anterior.cadastro) || '',
      cpf: registro.cpf || (anterior && anterior.cpf) || '',
      cns: registro.cns || (anterior && anterior.cns) || '',
      birth: registro.birth || (anterior && anterior.birth) || '',
      patient: registro.patient || (anterior && anterior.patient) || '',
      specialty: registro.specialty || (anterior && anterior.specialty) || '',
      procedure: registro.procedure || (anterior && anterior.procedure) || '',
      procedures: [...procedimentos],
      servico: registro.servico || (anterior && anterior.servico) || '',
      servicos: [...servicos],
      situacao: registro.situacao || (anterior && anterior.situacao) || '',
      idade: registro.idade || (anterior && anterior.idade) || '',
      sexo: registro.sexo || (anterior && anterior.sexo) || '',
      cid: sissDiagJuntarCampos(registro.cid, anterior && anterior.cid),
      ciap: sissDiagJuntarCampos(registro.ciap, anterior && anterior.ciap),
      cipesc: sissDiagJuntarCampos(registro.cipesc, anterior && anterior.cipesc),
      nanda: sissDiagJuntarCampos(registro.nanda, anterior && anterior.nanda),
      descricao: registro.descricao || (anterior && anterior.descricao) || '',
      diagnosticos: diagsUnicos,
      diagnosticoNomeSomente: Boolean((anterior && anterior.diagnosticoNomeSomente) || registro.diagnosticoNomeSomente),
      nomeSomente: Boolean(((anterior && anterior.nomeSomente) || registro.nomeSomente)
        && !(registro.cadastro || (anterior && anterior.cadastro) || registro.cns || (anterior && anterior.cns)
          || registro.cpf || (anterior && anterior.cpf))),
      bairro: registro.bairro || (anterior && anterior.bairro) || '',
      start: (anterior && anterior.start) || registro.start || '',
      tipo: (registro.tipo === 'espontanea' || (anterior && anterior.tipo === 'espontanea')) ? 'espontanea' : registro.tipo,
      rotulo: (anterior && anterior.rotulo) || registro.rotulo,
      fontes: [...new Set([...(anterior && anterior.fontes) || [], registro.fonte])]
    });
  });

  /* PC0004 lista procedimentos sem dizer o profissional. Quando já existe
     um atendimento da mesma pessoa no mesmo dia com profissional, os
     procedimentos entram nele em vez de virar uma segunda consulta. */
  const indicePessoa = new Map();
  mapa.forEach((item, id) => {
    if (!item.professional) return;
    atdChavesPessoa(item).forEach(chave => indicePessoa.set(`${item.date}|${chave}`, id));
  });
  Array.from(mapa.keys()).forEach(id => {
    const item = mapa.get(id);
    if (!item || item.professional) return;
    let alvo = '';
    const chaves = atdChavesPessoa(item);
    for (let i = 0; i < chaves.length; i += 1) {
      const achado = indicePessoa.get(`${item.date}|${chaves[i]}`);
      if (achado && achado !== id) { alvo = achado; break; }
    }
    if (!alvo) return;
    const base = mapa.get(alvo);
    if (!base) return;
    const procedimentos = new Set();
    [base, item].forEach(origem => {
      if (!origem) return;
      if (origem.procedure) procedimentos.add(String(origem.procedure).replace(/\s+/g, ' ').trim());
      (origem.procedures || []).forEach(proc => procedimentos.add(String(proc).replace(/\s+/g, ' ').trim()));
    });
    mapa.set(alvo, {
      ...atdJuntarAtendimento(base, item),
      id: alvo,
      procedures: [...procedimentos]
    });
    mapa.delete(id);
  });

  /* AT0005 (Pacientes Atendidos) não traz cadastro, CNS nem CPF: só o
     nome. Quando a mesma pessoa já está no mesmo dia com o mesmo
     profissional, os serviços e procedimentos entram nesse atendimento —
     nunca viram uma segunda consulta. */
  const indiceNome = new Map();
  mapa.forEach((item, id) => {
    if (!item || !item.professional || !item.patient) return;
    if (!(item.cadastro || item.cns || item.cpf)) return;
    indiceNome.set(`${item.date}|${normalize(item.professional)}|${normalize(item.patient)}`, id);
  });
  const servicosDe = item => {
    const lista = [];
    if (!item) return lista;
    if (item.servico) lista.push(item.servico);
    (item.servicos || []).forEach(nome => lista.push(nome));
    return lista;
  };
  Array.from(mapa.keys()).forEach(id => {
    const item = mapa.get(id);
    if (!item || !item.professional || !item.patient) return;
    if (item.cadastro || item.cns || item.cpf) return;
    const alvo = indiceNome.get(`${item.date}|${normalize(item.professional)}|${normalize(item.patient)}`);
    if (!alvo || alvo === id) return;
    const base = mapa.get(alvo);
    if (!base) return;
    const procedimentos = new Set();
    const servicos = new Set();
    [base, item].forEach(origem => {
      if (!origem) return;
      if (origem.procedure) procedimentos.add(String(origem.procedure).replace(/\s+/g, ' ').trim());
      (origem.procedures || []).forEach(proc => procedimentos.add(String(proc).replace(/\s+/g, ' ').trim()));
      servicosDe(origem).forEach(nome => servicos.add(String(nome).replace(/\s+/g, ' ').trim()));
    });
    /* Usa a mesma fusão do consolidado: além de procedimentos e serviços,
       preserva diagnóstico, CID e as marcas de origem por nome. */
    mapa.set(alvo, {
      ...atdJuntarAtendimento(base, item),
      id: alvo,
      procedures: [...procedimentos],
      servicos: [...servicos]
    });
    mapa.delete(id);
  });

  SISS_ATENDIMENTOS_STORED = atdConsolidar([...mapa.values()]);
  if (typeof consultaEntriesCache !== 'undefined') consultaEntriesCache.key = '';
  if (typeof sissEventsInvalidate === 'function') sissEventsInvalidate();
  await sissAtendimentosSalvar();
  return SISS_ATENDIMENTOS_STORED;
}

async function sissAtendimentosClear() {
  SISS_ATENDIMENTOS_STORED = [];
  if (typeof consultaEntriesCache !== 'undefined') consultaEntriesCache.key = '';
  if (typeof sissEventsInvalidate === 'function') sissEventsInvalidate();
  try {
    const db = await sissAtendimentosOpen();
    await new Promise(resolve => {
      const tx = db.transaction(SISS_ATENDIMENTOS_STORE, 'readwrite');
      tx.objectStore(SISS_ATENDIMENTOS_STORE).delete('all');
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch (error) { /* nada a apagar */ }
}

function sissAtendimentosStats() {
  const datas = SISS_ATENDIMENTOS_STORED.map(item => item.date).filter(Boolean).sort();
  return {
    total: SISS_ATENDIMENTOS_STORED.length,
    from: datas[0] || '',
    to: datas[datas.length - 1] || '',
    profissionais: new Set(SISS_ATENDIMENTOS_STORED.map(item => item.professional).filter(Boolean)).size,
    espontaneas: SISS_ATENDIMENTOS_STORED.filter(item => item.tipo === 'espontanea').length
  };
}

/* ---------------- ligação com o cadastro do Jaci ---------------- */

/* Índice do cadastro para os relatórios de atendimento. Sem ele, cada um dos
   milhares de registros varria a base inteira de pacientes (89 mil leituras
   viravam minutos de espera na abertura). */
let atdPatientIndex = { size: -1, cadastro: null, cns: null, cpf: null, name: null };

function atdPatientIndexInvalidate() {
  atdPatientIndex = { size: -1, cadastro: null, cns: null, cpf: null, name: null };
}

function atdPatientIndexBuild() {
  if (typeof PATIENTS === 'undefined' || !PATIENTS.length) return null;
  if (atdPatientIndex.size === PATIENTS.length) return atdPatientIndex;
  const cadastro = new Map();
  const cns = new Map();
  const cpf = new Map();
  const name = new Map();
  PATIENTS.forEach(patient => {
    const record = atdDigits(patient.cadastro);
    if (record && !cadastro.has(record)) cadastro.set(record, patient);
    const cnsKey = atdDigits(patient.cns);
    if (cnsKey && !cns.has(cnsKey)) cns.set(cnsKey, patient);
    const cpfKey = atdDigits(patient.cpf);
    if (cpfKey && !cpf.has(cpfKey)) cpf.set(cpfKey, patient);
    const nameKey = normalize(patient.name);
    if (nameKey) {
      if (!name.has(nameKey)) name.set(nameKey, []);
      name.get(nameKey).push(patient);
    }
  });
  atdPatientIndex = { size: PATIENTS.length, cadastro, cns, cpf, name };
  return atdPatientIndex;
}

/* Encontra o cadastro do Jaci para um atendimento, na mesma ordem do
   resto do programa: cadastro, CNS, CPF e nome + nascimento. */
function atdPatientFor(registro) {
  const index = atdPatientIndexBuild();
  if (!index) return null;
  const cadastro = atdDigits(registro.cadastro);
  if (cadastro) {
    const porCadastro = index.cadastro.get(cadastro);
    if (porCadastro) return porCadastro;
  }
  const cns = atdDigits(registro.cns);
  if (cns) {
    const porCns = index.cns.get(cns);
    if (porCns) return porCns;
  }
  const cpf = atdDigits(registro.cpf);
  if (cpf) {
    const porCpf = index.cpf.get(cpf);
    if (porCpf) return porCpf;
  }
  if (registro.patient) {
    const candidatos = index.name.get(normalize(registro.patient)) || [];
    if (candidatos.length === 1) return candidatos[0];
    if (candidatos.length > 1 && registro.birth) {
      const comNascimento = candidatos.find(p => p.birth && p.birth.slice(0, 10) === registro.birth);
      if (comNascimento) return comNascimento;
    }
  }
  return null;
}

/* Atendimentos de uma pessoa, do mais recente para o mais antigo. */
function atdNomeRepetido(nome) {
  const index = atdPatientIndexBuild();
  if (!index || !nome) return false;
  return (index.name.get(normalize(nome)) || []).length > 1;
}

function sissAtendimentosForPatient(patient) {
  if (!patient || !SISS_ATENDIMENTOS_STORED.length) return [];
  const cadastro = atdDigits(patient.cadastro);
  const cns = atdDigits(patient.cns);
  const cpf = atdDigits(patient.cpf);
  const nome = normalize(patient.name);
  const nomeRepetido = atdNomeRepetido(patient.name);
  return SISS_ATENDIMENTOS_STORED.filter(item => {
    /* A listagem de agendamentos só vira atendimento quando o SISS
       confirma presença; um "faltou" fica na página Consultas, não na
       ficha como se tivesse acontecido. */
    if (item.agendaList && !/atendid|admitid|realizad/i.test(String(item.situacao || ''))) return false;
    if (cadastro && atdDigits(item.cadastro) === cadastro) return true;
    if (cns && item.cns === cns) return true;
    if (cpf && atdDigits(item.cpf) === cpf) return true;
    if (!nome || normalize(item.patient) !== nome) return false;
    /* AT0024/AT0016 não têm identificador: com nome repetido na base,
       nenhum cadastro recebe esse atendimento. */
    if (item.nomeSomente && nomeRepetido) return false;
    return true;
  }).map(item => {
    /* Se o atendimento foi confirmado por outro relatório, ele continua na
       ficha; só o diagnóstico vindo de um relatório sem identificador fica
       de fora quando o nome é ambíguo. */
    if (nomeRepetido && item.diagnosticoNomeSomente) {
      return { ...item, cid: '', ciap: '', cipesc: '', nanda: '', descricao: '', diagnosticos: [] };
    }
    return item;
  }).sort((a, b) => String(b.date).localeCompare(String(a.date)));
}
