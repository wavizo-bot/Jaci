'use strict';

/* ============================================================
   Relatórios baixados do SISS
   ============================================================
   Um lugar só para responder "o que já veio e quando". Cada captura
   registra aqui o relatório, o período pedido, quantas linhas vieram e
   se deu erro. Os dados continuam nos seus lugares de sempre (agenda,
   atendimentos e base de cadastros); esta lista é só o histórico.

   Nada sai deste computador.
   ============================================================ */

const SISS_REPORT_CATALOG = [
  /* futuro: true  = o relatório tem programação no futuro e o período
     precisa incluir os próximos dias;
     futuro: false = só passado, não há o que vir depois;
     futuro: null  = arquivo de cadastro, não usa período. */
  { code: 'AT0019', nome: 'Atendimentos Ambulatoriais', grupo: 'Atendimentos', futuro: true, origem: 'SissOnline' },
  { code: 'PC0004', nome: 'Pacientes Atendidos por Procedimentos', grupo: 'Atendimentos', futuro: false, origem: 'SissOnline' },
  { code: 'PC0005', nome: 'Estatística de Procedimento Ambulatorial', grupo: 'Dimensionamento', futuro: false, origem: 'SissOnline' },
  { code: 'PROCEDIMENTOS', nome: 'Monitoramento de Procedimentos Lançados (Power BI)', grupo: 'Dimensionamento', futuro: false, origem: 'Power BI' },
  { code: 'TEMPO-AMB', nome: 'Monitoramento do Tempo de Admissão e Atendimento — AMB', grupo: 'Dimensionamento', futuro: false, origem: 'SissOnline' },
  { code: 'ADMISSOES', nome: 'Monitoramento de Atendimentos (Admissões) — Atenção Básica e Especializada', grupo: 'Atendimentos', futuro: false, origem: 'SissOnline' },
  { code: 'AT0056', nome: 'Pacientes Admitidos', grupo: 'Atendimentos', futuro: false, origem: 'SissOnline' },
  { code: 'AT0008', nome: 'Ficha de Atendimentos Ambulatoriais', grupo: 'Atendimentos', futuro: true, origem: 'SissOnline' },
  { code: 'AT0005', nome: 'Pacientes Atendidos', grupo: 'Atendimentos', futuro: false, origem: 'SissOnline' },
  { code: 'AT0024', nome: 'Atendimento por Ocupação e Profissional', grupo: 'Atendimentos', futuro: false, origem: 'SissOnline' },
  { code: 'AT0016', nome: 'Atendimento por Diagnóstico', grupo: 'Atendimentos', futuro: false, origem: 'SissOnline' },
  { code: 'AG0005', nome: 'Agendamentos', grupo: 'Agenda', futuro: true, origem: 'SissOnline' },
  { code: 'AT0000', nome: 'Listagem de Agendamentos', grupo: 'Agenda', futuro: true, origem: 'SissOnline' },
  { code: 'AG0042', nome: 'Listagem de Agendamentos com Campo de Observação', grupo: 'Agenda', futuro: true, origem: 'SissOnline' },
  { code: 'AG0030', nome: 'Relatório Simplificado de Agendamento', grupo: 'Agenda', futuro: true, origem: 'SissOnline' },
  { code: 'AG0012', nome: 'Agendamentos da Fila de Espera', grupo: 'Agenda', futuro: false, origem: 'SissOnline' },
  { code: 'CADASTRO', nome: 'Cadastro Individual — Análise Detalhada', grupo: 'Cadastros', futuro: null, origem: 'Power BI' },
  { code: 'CONDICOES', nome: 'Cadastro Individual — Questionário Auto Referido', grupo: 'Cadastros', futuro: null, origem: 'Power BI' },
  { code: 'USUARIO', nome: 'Cadastro Individual — Usuário Saúde Análise Detalhada', grupo: 'Cadastros', futuro: null, origem: 'Power BI' },
  { code: 'DUPLICIDADES', nome: 'Cadastros Detalhados', grupo: 'Cadastros', futuro: null, origem: 'Power BI' }
];

/* Nomes dos arquivos de cadastro que o capturador devolve. */
const SISS_CADASTRO_CODES = { cadastro: 'CADASTRO', condicoes: 'CONDICOES', usuario: 'USUARIO', duplicidades: 'DUPLICIDADES' };

function sissReportRegistry() {
  if (!state.settings) state.settings = {};
  if (!state.settings.sissReports || typeof state.settings.sissReports !== 'object') {
    state.settings.sissReports = {};
  }
  return state.settings.sissReports;
}

/* Guarda (ou atualiza) o que se sabe de um relatório. */
function sissReportRemember(code, info = {}) {
  const key = String(code || '').toUpperCase();
  if (!key) return;
  const reg = sissReportRegistry();
  const anterior = reg[key] || {};
  reg[key] = {
    at: new Date().toISOString(),
    from: info.from || anterior.from || '',
    to: info.to || anterior.to || '',
    registros: Number.isFinite(Number(info.registros)) ? Number(info.registros) : (anterior.registros || 0),
    erro: info.erro || '',
    origem: info.origem || anterior.origem || 'SissOnline'
  };
  if (typeof savePrefs === 'function') savePrefs();
}

/* Arquivos de cadastro vêm com chave (cadastro, condicoes, usuario,
   duplicidades) e a contagem de linhas do capturador. */
function sissReportRememberCadastros(arquivos) {
  (arquivos || []).forEach(item => {
    const code = SISS_CADASTRO_CODES[String(item && item.chave || '').toLowerCase()];
    if (!code) return;
    sissReportRemember(code, { registros: item.linhas, origem: 'Power BI' });
  });
}

/* ---------- Tempo e atualidade das cargas ---------- */

/* Quanto cada etapa levou neste computador. Guarda só milissegundos e a
   hora: serve para comparar máquinas e perceber o que está lento, sem
   nenhum dado do SISS. */
function sissRegistrarTempo(etapa, ms) {
  const chave = String(etapa || '').toLowerCase();
  if (!chave) return;
  if (!state.settings) state.settings = {};
  if (!state.settings.sissTempos || typeof state.settings.sissTempos !== 'object') {
    state.settings.sissTempos = {};
  }
  state.settings.sissTempos[chave] = {
    ms: Math.max(0, Math.round(Number(ms) || 0)),
    at: new Date().toISOString()
  };
  if (typeof savePrefs === 'function') savePrefs();
}

function sissTempoTexto(ms) {
  const total = Math.max(0, Math.round(Number(ms) || 0));
  if (!total) return '0s';
  if (total < 60000) return `${Math.max(1, Math.round(total / 1000))}s`;
  const minutos = Math.floor(total / 60000);
  const segundos = Math.round((total % 60000) / 1000);
  return segundos ? `${minutos} min ${segundos}s` : `${minutos} min`;
}

/* Um relatório baixado há poucas horas não precisa de outra ida ao SISS. */
function sissRelatorioRecente(code, horas = 6) {
  try {
    const chave = String(code || '').toUpperCase();
    const reg = state && state.settings && state.settings.sissReports;
    const info = reg && reg[chave];
    if (info && info.erro) return false;
    const quando = info && info.at ? new Date(info.at).getTime() : NaN;
    return Number.isFinite(quando) && (Date.now() - quando) < Math.max(1, Number(horas) || 6) * 3600000;
  } catch (error) {
    return false;
  }
}

function sissAtendimentosRecente(horas = 6) {
  try {
    const at = state && state.settings && state.settings.sissAtendimentosDate;
    const quando = at ? new Date(at).getTime() : NaN;
    return Number.isFinite(quando) && (Date.now() - quando) < Math.max(1, Number(horas) || 6) * 3600000;
  } catch (error) {
    return false;
  }
}

function sissReportWhen(value, options) {
  const texto = String(value || '').trim();
  if (!texto) return '';
  const soDia = Boolean(options && options.dateOnly);
  const jaFormatado = texto.match(/^(\d{2})\/(\d{2})(?:\/(\d{4}))?(?:\s+(\d{2})h(\d{2}))?$/);
  if (jaFormatado) {
    return soDia || !jaFormatado[4]
      ? `${jaFormatado[1]}/${jaFormatado[2]}`
      : `${jaFormatado[1]}/${jaFormatado[2]} ${jaFormatado[4]}h${jaFormatado[5]}`;
  }
  const soData = texto.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (soData) return `${soData[3]}/${soData[2]}`;
  const data = new Date(texto);
  if (Number.isNaN(data.getTime())) return texto;
  const dia = String(data.getDate()).padStart(2, '0');
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  if (soDia) return `${dia}/${mes}`;
  const hora = String(data.getHours()).padStart(2, '0');
  const minuto = String(data.getMinutes()).padStart(2, '0');
  return `${dia}/${mes} ${hora}h${minuto}`;
}

function sissReportPeriodo(from, to) {
  const de = sissReportWhen(from, { dateOnly: true });
  const ate = sissReportWhen(to, { dateOnly: true });
  if (!de && !ate) return '';
  if (de && ate) return `${de} a ${ate}`;
  return de || ate;
}

/* Junta o registro explícito com o que dá para deduzir dos dados já
   guardados — assim instalações antigas também aparecem preenchidas. */
function sissReportsSnapshot() {
  const reg = sissReportRegistry();
  const porFonte = {};
  const periodoFonte = {};
  if (typeof SISS_ATENDIMENTOS_STORED !== 'undefined' && SISS_ATENDIMENTOS_STORED.length) {
    SISS_ATENDIMENTOS_STORED.forEach(item => {
      const fonte = String(item && item.fonte || '').toUpperCase();
      if (!fonte) return;
      porFonte[fonte] = (porFonte[fonte] || 0) + 1;
      const data = String(item && item.date || '');
      if (!data) return;
      const atual = periodoFonte[fonte] || (periodoFonte[fonte] = { from: data, to: data });
      if (data < atual.from) atual.from = data;
      if (data > atual.to) atual.to = data;
    });
  }
  const atdAt = (state.settings && state.settings.sissAtendimentosDate) || '';
  const atdDe = (state.settings && state.settings.sissAtendimentosFrom) || '';
  const atdAte = (state.settings && state.settings.sissAtendimentosTo) || '';
  const meta = typeof LARGE_BASE_META !== 'undefined' ? LARGE_BASE_META : null;

  return SISS_REPORT_CATALOG.map(item => {
    let info = { ...(reg[item.code] || {}) };
    if (porFonte[item.code]) {
      /* O período mostrado é o que aquele relatório realmente tem gravado.
         Sem isso, um relatório baixado só para os últimos dias herdava a
         janela inteira dos atendimentos e parecia cobrir meses que faltam. */
      const periodo = periodoFonte[item.code] || {};
      info = {
        ...info,
        at: info.at || atdAt,
        from: periodo.from || info.from || atdDe,
        to: periodo.to || info.to || atdAte,
        registros: porFonte[item.code],
        origem: info.origem || 'SissOnline'
      };
    }
    if (!info.at && item.code === 'AG0005') {
      /* Só o que veio da agenda do SISS. Os atendimentos também aparecem na
         agenda, mas são de outra fonte (AT0019, AT0008, AT0056). */
      const preview = typeof SISS_AGENDA_EVENTS !== 'undefined' && Array.isArray(SISS_AGENDA_EVENTS) ? SISS_AGENDA_EVENTS : [];
      const stored = typeof SISS_AGENDA_STORED !== 'undefined' && Array.isArray(SISS_AGENDA_STORED) ? SISS_AGENDA_STORED : [];
      const agenda = [...preview, ...stored];
      const siss = (state.integrations && state.integrations.siss) || {};
      if (agenda.length) {
        const datas = agenda.map(event => event.date).filter(Boolean).sort();
        info = { at: siss.lastSync || '', from: datas[0] || '', to: datas[datas.length - 1] || '', registros: agenda.length, origem: 'SissOnline' };
      }
    }
    const arquivoCadastro = Object.keys(SISS_CADASTRO_CODES).find(chave => SISS_CADASTRO_CODES[chave] === item.code);
    if (!info.at && arquivoCadastro && meta && meta.real && meta.total) {
      /* A base real só prova que aquele arquivo veio se a chave dele estiver
         guardada em siss-fontes (ou fora da lista de fontes que faltam).
         Sem isso, o cartão inventava 4/4 mesmo com arquivos faltando. */
      let presente = null;
      if (Array.isArray(sissFontesChavesCache)) {
        presente = sissFontesChavesCache.includes(arquivoCadastro);
      } else if (state.settings && Array.isArray(state.settings.sissCadastrosFaltando)) {
        const nomesFaltando = state.settings.sissCadastrosFaltando.map(nome => String(nome));
        const nomeArquivo = typeof SISS_CADASTRO_ARQUIVO_NOMES !== 'undefined'
          ? SISS_CADASTRO_ARQUIVO_NOMES[arquivoCadastro]
          : arquivoCadastro;
        presente = !nomesFaltando.includes(nomeArquivo) && !nomesFaltando.includes(arquivoCadastro);
      }
      if (presente === true) {
        const linhasFonte = typeof sissFontesLinhasCache !== 'undefined' && sissFontesLinhasCache
          ? Number(sissFontesLinhasCache[arquivoCadastro])
          : NaN;
        info = {
          at: meta.generatedAt || '',
          registros: Number.isFinite(linhasFonte) && linhasFonte > 0 ? linhasFonte : meta.total,
          origem: 'Power BI'
        };
      }
    }
    return {
      ...item,
      at: info.at || '',
      from: info.from || '',
      to: info.to || '',
      registros: Number(info.registros) || 0,
      erro: info.erro || '',
      origem: info.origem || item.origem || ''
    };
  });
}

function sissReportsResumo() {
  const lista = sissReportsSnapshot();
  const baixados = lista.filter(item => item.at);
  return {
    lista,
    baixados: baixados.length,
    total: lista.length,
    ultimo: baixados.map(item => item.at).sort().pop() || ''
  };
}

function sissReportDuring(item) {
  if (item && item.futuro === true) {
    return { iconName: 'calendar', label: 'Tem programação no futuro', hint: 'O período precisa incluir os próximos dias.' };
  }
  if (item && item.futuro === false) {
    return { iconName: 'clock', label: 'Só passado', hint: 'Não tem programação no futuro.' };
  }
  return { iconName: 'layers', label: 'Não usa período', hint: 'Arquivo de cadastro: basta baixar uma vez e atualizar quando mudar.' };
}

function sissReportRow(item) {
  const quando = sissReportWhen(item.at, { dateOnly: item.grupo === 'Cadastros' });
  const periodo = sissReportPeriodo(item.from, item.to);
  const durante = sissReportDuring(item);
  const totalRegistros = item.registros ? Number(item.registros) : 0;
  const registros = totalRegistros
    ? `<span class="small siss-download-count" title="${esc(`${totalRegistros.toLocaleString('pt-BR')} ${totalRegistros === 1 ? 'linha' : 'linhas'}`)}"><span class="siss-download-count-num">${totalRegistros.toLocaleString('pt-BR')}</span> <span class="siss-download-count-unit">${totalRegistros === 1 ? 'linha' : 'linhas'}</span></span>`
    : '';
  const estado = item.erro
    ? `<span class="tag amber" title="${esc(item.erro)}">${esc(item.erro)}</span>`
    : item.at
      ? `<span class="tag green">baixado</span>`
      : `<span class="tag gray">ainda não baixado</span>`;
  return `<div class="siss-download-row">
    <span class="siss-download-kind" title="${esc(durante.label)} — ${esc(durante.hint)}" aria-label="${esc(durante.label)}">${icon(durante.iconName)}</span>
    <div class="siss-download-name">
      <strong>${esc(item.nome)}</strong>
      <span class="tiny muted">${esc(item.code)}${item.origem ? ` • ${esc(item.origem)}` : ''}${periodo ? ` • ${esc(periodo)}` : ''}</span>
    </div>
    <div class="siss-download-meta">${registros || '<span class="small muted">—</span>'}</div>
    <div class="siss-download-when"><span class="small">${quando ? esc(quando) : '—'}</span></div>
    <div class="siss-download-state">${estado}</div>
    <button class="icon-btn icon-btn-sm siss-download-again" data-action="siss-report-download" data-code="${esc(item.code)}" type="button" title="Baixar este relatório de novo" aria-label="Baixar ${esc(item.nome)} de novo">${icon('refresh')}</button>
  </div>`;
}

function sissDownloadsListHtml() {
  const resumo = sissReportsResumo();
  const stats = state && state.settings ? state.settings.sissDownloadStats : null;
  const tempo = stats && stats.ms
    ? (stats.ms < 60000 ? `${Math.round(stats.ms / 1000)}s` : `${Math.floor(stats.ms / 60000)} min ${Math.round((stats.ms % 60000) / 1000)}s`)
    : '';
  const statsLine = stats && stats.at
    ? `<div class="siss-download-run ${stats.relatoriosFalhos ? 'is-warn' : 'is-ok'}">
        ${icon(stats.relatoriosFalhos ? 'alert-triangle' : 'check-circle')}
        <span>Última leitura em ${esc(sissReportWhen(stats.at))}: ${esc(tempo)} • ${stats.etapasOk || 0} de ${stats.etapas || 0} etapas • ${stats.relatoriosLidos || 0} relatório${stats.relatoriosLidos === 1 ? '' : 's'} lido${stats.relatoriosLidos === 1 ? '' : 's'}${stats.relatoriosFalhos ? ` • ${stats.relatoriosFalhos} falha${stats.relatoriosFalhos === 1 ? '' : 's'}` : ''}.</span>
      </div>`
    : '';
  /* Tempos da última carga por etapa: o mesmo número em outra máquina
     mostra se a demora é do SissOnline ou deste computador. */
  const tempos = state && state.settings ? state.settings.sissTempos : null;
  const rotulosTempo = [['cadastros', 'Cadastros'], ['agenda', 'Agenda'], ['atendimentos', 'Atendimentos'], ['dimensionamento', 'Dimensionamento']];
  const temposPartes = tempos
    ? rotulosTempo.filter(([chave]) => tempos[chave] && Number(tempos[chave].ms) > 0)
      .map(([chave, rotulo]) => `${rotulo} ${sissTempoTexto(tempos[chave].ms)}`)
    : [];
  const temposLine = temposPartes.length
    ? `<div class="siss-download-run is-ok">${icon('clock')}<span>Tempos da última carga neste computador: ${esc(temposPartes.join(' • '))}.</span></div>`
    : '';
  const grupos = ['Atendimentos', 'Agenda', 'Cadastros', 'Dimensionamento'];
  const partes = grupos.map(grupo => {
    const itens = resumo.lista.filter(item => item.grupo === grupo);
    if (!itens.length) return '';
    return `<div class="siss-download-group">
      <div class="siss-download-group-head"><strong>${esc(grupo)}</strong><span class="tiny muted">${itens.filter(i => i.at).length} de ${itens.length}</span></div>
      ${itens.map(sissReportRow).join('')}
    </div>`;
  }).join('');
  return `<div class="siss-downloads">
    <p class="small muted">${resumo.baixados} de ${resumo.total} relatórios já baixados neste computador${resumo.ultimo ? ` • último em ${esc(sissReportWhen(resumo.ultimo))}` : ''}. Todos são automáticos: o Jaci cuida da ordem e do período.</p>
    ${statsLine}
    ${temposLine}
    ${partes}
    <p class="tiny muted">A lista é só um histórico: os dados ficam na agenda, nos atendimentos e na base de cadastros. Nada é enviado para a internet.</p>
  </div>`;
}

function sissDownloadsCardHtml() {
  const resumo = sissReportsResumo();
  return `<details class="card siss-downloads-card">
    <summary>${icon('download')}<span>Relatórios baixados</span><span class="siss-downloads-count">${resumo.baixados}/${resumo.total}</span><span class="spacer"></span><span class="tiny muted">${resumo.ultimo ? `último em ${esc(sissReportWhen(resumo.ultimo))}` : 'nenhum ainda'}</span></summary>
    <div class="card-pad">${sissDownloadsListHtml()}</div>
  </details>`;
}

function openSissDownloads() {
  showModal({
    title: 'Relatórios automáticos do SISS',
    subtitle: 'O Jaci baixa sozinho, nesta ordem: cadastros, agenda, atendimentos e dimensionamento. Aqui você vê o período e o que já chegou.',
    size: 'modal-lg',
    body: `${sissPlanoPrevisaoHtml()}${sissDownloadsListHtml()}`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>
      <button class="btn btn-primary" data-action="siss-refresh-all" type="button">${icon('refresh')}Atualizar todos agora</button>`
  });
}

/* Previsão simples, em linguagem de equipe, do que falta e de quando o Jaci
   fica pronto sozinho. Usa só contagens/estados, sem dados de pacientes. */
function sissPlanoPrevisaoHtml() {
  const settings = (typeof state !== 'undefined' && state && state.settings) || {};
  const nomesArquivos = typeof SISS_CADASTRO_ARQUIVO_NOMES !== 'undefined' ? SISS_CADASTRO_ARQUIVO_NOMES : {};
  const todasChaves = typeof SISS_CADASTRO_ARQUIVOS !== 'undefined'
    ? SISS_CADASTRO_ARQUIVOS.slice()
    : ['cadastro', 'condicoes', 'usuario', 'duplicidades'];
  const basePronta = typeof LARGE_BASE_META !== 'undefined' && LARGE_BASE_META && Number(LARGE_BASE_META.total) > 0;
  let fontesFaltando = [];
  if (!basePronta) {
    fontesFaltando = todasChaves.map(chave => nomesArquivos[chave] || chave);
  } else if (Array.isArray(settings.sissCadastrosFaltando)) {
    fontesFaltando = settings.sissCadastrosFaltando.filter(Boolean);
  } else if (typeof sissFontesFaltandoCache === 'function') {
    const cache = sissFontesFaltandoCache();
    if (Array.isArray(cache)) fontesFaltando = cache.map(chave => nomesArquivos[chave] || chave);
  }
  const cadastrosOk = basePronta && fontesFaltando.length === 0;
  const faltaDetalhados = typeof sissFaltaDetalhados === 'function' && sissFaltaDetalhados(settings);
  const snapshot = typeof sissReportsSnapshot === 'function' ? sissReportsSnapshot() : [];
  const porCodigo = {};
  snapshot.forEach(item => { porCodigo[item.code] = item; });
  const feito = code => Boolean(porCodigo[code] && porCodigo[code].at && !porCodigo[code].erro);
  const agendaOk = feito('AG0005');
  const atdCodes = ['AT0019', 'AT0056', 'AT0008', 'AT0005', 'AT0024', 'AT0016', 'AT0000', 'AG0042', 'AG0030', 'AG0012'];
  const atdOk = atdCodes.filter(feito).length;
  const dimCodes = ['PC0004', 'PC0005', 'PROCEDIMENTOS', 'TEMPO-AMB', 'ADMISSOES'];
  const dimOk = dimCodes.filter(feito).length;
  const temAcesso = typeof sissAccessLoad === 'function' && typeof sissAccessComplete === 'function'
    && sissAccessComplete(sissAccessLoad());
  const contas = temAcesso && typeof sissAccounts === 'function' ? sissAccounts() : [];
  const contaApoio = contas.some(item => item.slot === 'apoio') || (typeof sissExtraLoad === 'function' && Boolean(sissExtraLoad() && sissExtraLoad().user));
  const status = settings.sissPlanoStatus && typeof settings.sissPlanoStatus === 'object' ? settings.sissPlanoStatus : null;
  const linhas = [
    {
      ok: cadastrosOk,
      titulo: `Cadastros — ${Math.max(0, todasChaves.length - fontesFaltando.length)} de ${todasChaves.length} arquivos`,
      texto: cadastrosOk
        ? 'Base completa neste computador.'
        : `Base parcial já funciona. Faltam: ${fontesFaltando.join(', ')}.${faltaDetalhados ? ' O relatório Cadastros Detalhados é o único que traz o número de cadastro, a equipe e a microárea; sem ele a base fica sem esses vínculos e nunca usa o CNS como se fosse cadastro.' : ''}`
    },
    {
      ok: agendaOk,
      titulo: 'Agenda — 1 relatório (2 meses atrás a 1 mês à frente)',
      texto: agendaOk
        ? `Baixada${porCodigo.AG0005 && porCodigo.AG0005.at ? ` em ${sissReportWhen(porCodigo.AG0005.at)}` : ''}; conferida sozinha todos os dias.`
        : 'Entra na próxima carga automática ou em “Atualizar todos agora”.'
    },
    {
      ok: atdOk >= atdCodes.length,
      titulo: `Atendimentos — ${atdOk} de ${atdCodes.length} relatórios`,
      texto: atdOk >= atdCodes.length
        ? 'Relatórios dos últimos 3 meses já estão neste computador.'
        : 'Os que faltam entram na próxima carga automática de pendências ou em “Atualizar todos agora”.'
    },
    {
      ok: dimOk >= dimCodes.length,
      titulo: `Dimensionamento — ${dimOk} de 5 relatórios`,
      texto: dimOk >= dimCodes.length
        ? 'PC0004, PC0005, procedimentos, tempo de admissão e admissões já estão aqui.'
        : 'Entram na carga inicial e em “Atualizar todos agora”, mesmo sem projeto ou conta de apoio.'
    }
  ];
  const faltam = [];
  if (!cadastrosOk) faltam.push(`cadastros (${fontesFaltando.length} arquivo${fontesFaltando.length === 1 ? '' : 's'})`);
  if (!agendaOk) faltam.push('agenda');
  if (atdOk < atdCodes.length) faltam.push(`atendimentos (${atdCodes.length - atdOk})`);
  if (dimOk < dimCodes.length) faltam.push(`dimensionamento (${dimCodes.length - dimOk})`);
  const quando = !faltam.length
    ? 'Tudo em dia. O Jaci continua conferindo a agenda todos os dias.'
    : !temAcesso
      ? 'Salve o acesso do SissOnline em Configurações → Integrações para o Jaci baixar sozinho.'
      : `O Jaci retoma sozinho na próxima abertura (no máximo a cada 6 h) usando ${contas.length > 1 ? 'as contas salvas' : 'a conta salva'}${contaApoio ? '' : ' — sem exigir conta de apoio'}. Se algum arquivo não aparece em nenhuma conta, adicione outra conta ou importe o arquivo em Cadastros.`;
  const lista = linhas.map(item => `<div class="siss-report-row">
      <span class="siss-download-kind" aria-hidden="true">${icon(item.ok ? 'check-circle' : 'clock')}</span>
      <span><strong>${esc(item.titulo)}</strong><span class="tiny muted"> ${esc(item.texto)}</span></span>
      <span class="tag ${item.ok ? 'green' : 'amber'}">${item.ok ? 'pronto' : 'pendente'}</span>
    </div>`).join('');
  return `<div class="integration-settings-note" style="margin-bottom:.8rem">${icon('download')}<span><strong>Previsão da carga automática:</strong> 1) cadastros (relatórios de cadastro, sem período), 2) agenda (2 meses atrás a 1 mês à frente), 3) atendimentos (últimos 3 meses, ${atdCodes.length + 1} relatórios), 4) dimensionamento (5 relatórios do PEC/Power BI). Tudo roda em segundo plano; você pode continuar usando o Jaci.</span></div>
    <div class="siss-plan-preview">
      ${lista}
      <div class="note tiny" style="margin-top:.5rem">${icon('info')}<span><strong>O que falta agora:</strong> ${esc(faltam.length ? faltam.join(', ') : 'nada')}. ${esc(quando)}</span></div>
    </div>`;
}

/* ============================================================
   Baixar um relatório só
   ============================================================
   A lista mostra uma seta de giro em cada linha. Ela relê apenas aquele
   relatório, no período que ele já tinha, sem mexer nos outros. É o mesmo
   caminho automático; a diferença é o pedido ser de um só. */
function sissReportIso(value, fallback) {
  const texto = String(value || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) return texto;
  const br = texto.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  return fallback;
}

function sissReportPeriodoParaBaixar(item) {
  const hoje = typeof TODAY !== 'undefined' ? TODAY : new Date().toISOString().slice(0, 10);
  const desloca = typeof sissDiscoveryAddDays === 'function'
    ? sissDiscoveryAddDays
    : (iso, dias) => {
      const data = new Date(`${iso}T12:00:00`);
      data.setDate(data.getDate() + Number(dias || 0));
      return data.toISOString().slice(0, 10);
    };
  const registro = (sissReportRegistry()[item.code] || {});
  const padraoDe = item.futuro === false ? -92 : -62;
  const padraoAte = item.futuro === true ? 31 : 0;
  let from = sissReportIso(registro.from, desloca(hoje, padraoDe));
  let to = sissReportIso(registro.to, desloca(hoje, padraoAte));
  if (from > to) [from, to] = [to, from];
  return { from, to };
}

async function sissBaixarUmRelatorio(code) {
  const item = SISS_REPORT_CATALOG.find(relatorio => relatorio.code === String(code || '').toUpperCase());
  if (!item) return;
  if (typeof jaciModoSissAtivo === 'function' && !jaciModoSissAtivo()) {
    diagAviso('siss', `Download de ${item.code} ignorado: o Jaci está sem os dados do SISS`);
    toast('O Jaci está sem os dados do SISS. Ative "Usar os dados do SISS" antes de baixar.', 'error');
    return;
  }
  if (typeof sissNativeAvailable !== 'function' || !sissNativeAvailable()) {
    diagAviso('siss', `Download de ${item.code} ignorado: sem a ponte nativa (prévia no navegador)`);
    toast('O download do SISS só funciona no Jaci instalado.', 'error');
    return;
  }
  const acesso = typeof sissAccessLoad === 'function' ? sissAccessLoad() : null;
  if (typeof sissAccessComplete === 'function' && !sissAccessComplete(acesso)) {
    diagAviso('siss', `Download de ${item.code} ignorado: falta o acesso salvo do SissOnline`);
    toast('O acesso do SissOnline ainda não está salvo. Abra Configurações → Integrações.', 'error');
    return;
  }
  const jobId = `siss-um-${item.code}`;
  const aviso = mensagem => {
    const texto = String(mensagem || '');
    const recebendo = texto.match(/Recebendo\b.*?(\d+)%/);
    let percent;
    if (recebendo) percent = 25 + Math.round(Number(recebendo[1]) * 0.65);
    else if (/Entrando no SissOnline/.test(texto)) percent = 8;
    else if (/Lendo os atendimentos|Baixando os cadastros|Lendo a agenda/i.test(texto)) percent = 20;
    if (typeof jaciJobUpdate === 'function') jaciJobUpdate(jobId, percent, texto);
  };
  if (typeof jaciJobStart === 'function') jaciJobStart(jobId, `Baixando ${item.code}`);
  if (typeof closeModal === 'function' && document.querySelector('.modal-backdrop')) closeModal();
  /* Se outra leitura do SISS já está rodando, este download espera a vez na
     fila em vez de ser recusado. */
  if (sissLeituraEmAndamento()) {
    diagInfo('siss', `Download de ${item.code} entrou na fila do SISS`);
    aviso('Outra leitura do SISS está em andamento. Este download entrou na fila…');
    await sissAguardarLeituraLivre();
  }
  const { from, to } = sissReportPeriodoParaBaixar(item);
  const operacao = diagOp('siss', `Download do relatório ${item.code}`, {
    nome: item.nome,
    periodo: `${sissDataBr(from)} a ${sissDataBr(to)}`,
    conta: sissMaskUser(acesso && acesso.user)
  });
  try {
    if (Object.keys(SISS_CADASTRO_CODES).some(chave => SISS_CADASTRO_CODES[chave] === item.code)) {
      /* Os quatro cadastros vêm do mesmo pacote do Power BI: o host baixa
         todos de uma vez e o Jaci guarda cada um com o seu nome. */
      await sissBaixarCadastrosSilencioso(acesso, { onStep: aviso });
    } else if (item.code === 'AG0005') {
      await sissPlanoBaixarAgenda(acesso, from, to, aviso);
    } else if (item.code === 'PC0005' || item.code === 'PC0004') {
      if (typeof dimPecRunNow !== 'function') throw new Error('O dimensionamento não está disponível nesta versão.');
      if (typeof jaciJobFinish === 'function') jaciJobFinish(jobId, 'Pedido enviado ao dimensionamento.', true);
      operacao.ok('pedido entregue ao dimensionamento');
      await dimPecEnfileirar(`Busca do ${item.code}`, () => dimPecRunNow(item.code === 'PC0004' ? '4' : '5'));
      return;
    } else if (item.code === 'PROCEDIMENTOS') {
      if (typeof dimPbiRunFromSissNow !== 'function') throw new Error('O Power BI não está disponível nesta versão.');
      if (typeof jaciJobFinish === 'function') jaciJobFinish(jobId, 'Pedido enviado ao Power BI.', true);
      operacao.ok('pedido entregue ao Power BI');
      await dimPecEnfileirar('Busca do Power BI', () => dimPbiRunFromSissNow());
      return;
    } else if (item.code === 'TEMPO-AMB' || item.code === 'ADMISSOES') {
      if (typeof dimPbiExtrasRunNow !== 'function') throw new Error('O Power BI não está disponível nesta versão.');
      if (typeof jaciJobFinish === 'function') jaciJobFinish(jobId, 'Pedido enviado ao Power BI.', true);
      operacao.ok('pedido entregue ao Power BI');
      await dimPecEnfileirar('Busca dos relatórios novos', () => dimPbiExtrasRunNow());
      return;
    } else {
      const lidos = await sissBaixarAtendimentos({ from, to, codigos: item.code, onStep: aviso });
      operacao.ok(`${Number(lidos && lidos.novos || 0).toLocaleString('pt-BR')} linha(s)`, {
        etapas: lidos && lidos.etapas,
        etapasOk: lidos && lidos.etapasOk,
        falhas: lidos && lidos.relatoriosFalhos
      });
    }
    if (typeof jaciJobFinish === 'function') jaciJobFinish(jobId, `${item.nome} atualizado.`, true);
    toast(`${item.nome} atualizado.`);
    if (typeof openSissDownloads === 'function') openSissDownloads();
    if (typeof render === 'function') render(true);
  } catch (error) {
    const mensagem = String(error && error.message || error);
    sissReportRemember(item.code, { erro: mensagem.slice(0, 140) });
    operacao.falhou(error);
    if (typeof jaciJobFinish === 'function') jaciJobFinish(jobId, mensagem, false);
    toast(`${item.nome}: ${mensagem}`, 'error');
    if (typeof openSissDownloads === 'function') openSissDownloads();
  }
}

/* Atualização completa: relê os atendimentos, a agenda e os cadastros do
   SissOnline com as regras de período já salvas. Cada parte avisa o que
   conseguiu; se uma falhar, a outra continua. */
async function sissAtualizarTodosAgora() {
  if (typeof jaciModoSissAtivo === 'function' && !jaciModoSissAtivo()) {
    diagAviso('siss', 'Atualização completa ignorada: o Jaci está sem os dados do SISS');
    toast('O Jaci está sem os dados do SISS. Ative "Usar os dados do SISS" antes de atualizar.', 'error');
    return;
  }
  sissRefreshAllPendentes += 1;
  state.sissRefreshAllBusy = true;
  if (sissRefreshAllPendentes > 1) {
    diagInfo('siss', 'Atualização completa já está em andamento; o pedido entrou na fila');
    toast('A atualização do SissOnline já está em andamento. Este pedido entrou na fila.');
  }
  try {
    const resultado = await sissPlanoInicial({ force: true });
    if (resultado && resultado.ok) {
      const pendencias = Array.isArray(resultado.pendencias) ? resultado.pendencias.filter(Boolean) : [];
      if (resultado.completo || !pendencias.length) {
        toast('Relatórios do SISS atualizados: cadastros, agenda, atendimentos e dimensionamento.');
      } else {
        toast(`Atualização concluída. Ainda falta: ${pendencias.join(', ')}. O Jaci tenta de novo sozinho.`);
      }
    } else if (resultado && resultado.reason === 'sem-acesso') {
      toast('O acesso do SissOnline ainda não está salvo. Abra Configurações → Integrações.', 'error');
    } else if (resultado && resultado.error) {
      toast(String(resultado.error), 'error');
    }
    if (typeof render === 'function') render(true);
  } catch (error) {
    diagErro('siss', 'Atualização completa do SISS falhou', { erro: jaciDiagMensagemErro(error) });
    toast(String(error && error.message || error), 'error');
  } finally {
    sissRefreshAllPendentes = Math.max(0, sissRefreshAllPendentes - 1);
    state.sissRefreshAllBusy = sissRefreshAllPendentes > 0;
  }
}

/* ============================================================
   Plano automático de primeira abertura
   ============================================================
   A ordem importa: sem cadastros, agenda e atendimentos não têm em quem
   se encaixar. Depois vêm os relatórios do dimensionamento.
     1. cadastros (arquivos únicos, sem período);
     2. agenda dos 2 meses anteriores até 1 mês à frente;
     3. atendimentos dos 3 meses anteriores;
     4. dimensionamento, se já existe um projeto, em blocos de até 3 meses.
   Tudo é automático; não há relatório opcional para alguém esquecer. */
const SISS_PLANO_VERSAO = 2;

function sissPlanoData(iso) {
  const d = new Date(`${iso}T12:00:00`);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

async function sissPlanoBaixarAgenda(acesso, from, to, aviso) {
  const toBr = iso => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
  const captura = await sissCapturarAgenda({
    user: acesso.user,
    password: acesso.password,
    challenge: acesso.challenge,
    from: toBr(from),
    to: toBr(to),
    onStep: aviso
  });
  const aplicado = await applySissCapture(captura.capture.text, { referenceDate: TODAY });
  if (!aplicado.ok) throw new Error(aplicado.error || 'A agenda do SISS veio vazia.');
  state.agendaSissPreview = true;
  state.integrations.siss.lastSync = stampNow();
  state.integrations.siss.status = 'connected';
  state.integrations.siss.lastSource = 'SissOnline';
  if (typeof sissReportRemember === 'function') {
    sissReportRemember('AG0005', { from, to, registros: aplicado.events, origem: 'SissOnline' });
  }
  return aplicado;
}

/* ============================================================
   Fila única do SissOnline
   ============================================================
   A janela do SISS só aceita uma leitura por vez. Antes de pedir um
   relatório avulso (o PC0005 do dimensionamento, por exemplo), espera a
   carga automática terminar em vez de responder "já existe uma leitura". */
let sissPlanoChain = Promise.resolve();
let sissPlanoPendentes = 0;
let sissRefreshAllPendentes = 0;
let sissPlanoCancelarGeracao = 0;
function sissPlanoNaFila(executar) {
  const geracao = typeof sissCancelarGeracao !== 'undefined' ? sissCancelarGeracao : 0;
  const run = sissPlanoChain.then(
    () => geracao !== sissPlanoCancelarGeracao ? { ok: false, cancelado: true } : executar(),
    () => geracao !== sissPlanoCancelarGeracao ? { ok: false, cancelado: true } : executar()
  );
  sissPlanoPendentes += 1;
  const libera = () => { sissPlanoPendentes = Math.max(0, sissPlanoPendentes - 1); };
  sissPlanoChain = run.then(libera, libera);
  return run;
}
function sissLeituraEmAndamento() {
  return Boolean(state && (state.sissPlanoBusy || state.sissRefreshAllBusy))
    || sissPlanoPendentes > 0
    || (typeof sissBaixando !== 'undefined' && Boolean(sissBaixando))
    || (typeof sissFilaSissAtiva === 'function' && sissFilaSissAtiva());
}

async function sissAguardarLeituraLivre(onWait) {
  let avisou = false;
  while (sissLeituraEmAndamento()) {
    if (!avisou && typeof onWait === 'function') {
      onWait();
      avisou = true;
    }
    await new Promise(resolve => setTimeout(resolve, 1500));
  }
}

/* Lote paralelo da primeira carga: uma conta e uma sessão WebView2 para
   cadastros, atendimentos e dimensionamento. Assim que o login/agenda termina,
   as três frentes começam juntas; o plano inicial depois só espera o que já
   está rodando em vez de começar tudo de novo. */
let sissLoteParalelo = null;

function sissLoteParaleloAtivo() {
  return Boolean(sissLoteParalelo && sissLoteParalelo.ativo);
}

/* Inicia as tarefas pesadas que não dependem da base de cadastros em
   segundo plano, depois de fixar a conta única do lote. Devolve o lote (ou
   null quando a ponte nativa não está disponível, como na prévia). */
async function sissIniciarCargaEmParalelo(acesso, unit, hooks = {}) {
  if (sissLoteParalelo && sissLoteParalelo.ativo) {
    sissLoteParalelo.participantes = (sissLoteParalelo.participantes || 1) + 1;
    return sissLoteParalelo;
  }
  if (typeof sissNativeAvailable !== 'function' || !sissNativeAvailable()) return null;
  if (typeof sissAccessComplete === 'function' && !sissAccessComplete(acesso)) return null;
  const lote = {
    ativo: true,
    participantes: 1,
    inicio: Date.now(),
    conta: null,
    tarefas: {},
    aviso: hooks && typeof hooks.onStep === 'function' ? hooks.onStep : null
  };
  sissLoteParalelo = lote;
  if (typeof sissIniciarLoteSessao === 'function') {
    try { lote.conta = await sissIniciarLoteSessao(acesso) || acesso || null; }
    catch (error) { lote.conta = acesso || null; }
  } else {
    lote.conta = acesso || null;
  }
  const conta = lote.conta || acesso;
  if (!conta || !conta.user) return lote;
  const hoje = typeof TODAY !== 'undefined' ? TODAY : new Date().toISOString().slice(0, 10);
  const avisoLote = (texto) => { try { if (typeof lote.aviso === 'function') lote.aviso(texto); } catch { /* segue */ } };

  /* Atendimentos: mesmos 3 meses do plano, agora em paralelo com os cadastros. */
  if (typeof sissBaixarAtendimentos === 'function') {
    const recente = !hooks.force && typeof sissAtendimentosRecente === 'function' && sissAtendimentosRecente(12);
    if (recente) {
      lote.tarefas.atendimentos = {
        promise: Promise.resolve({ ok: true, pulado: true, motivo: 'recente' }),
        inicio: Date.now()
      };
    } else {
      const atdDe = typeof sissDiscoveryAddDays === 'function' ? sissDiscoveryAddDays(hoje, -92) : hoje;
      const atdInicio = Date.now();
      lote.tarefas.atendimentos = {
        inicio: atdInicio,
        promise: (async () => {
          try {
            const lidos = await sissBaixarAtendimentos({
              from: atdDe,
              to: hoje,
              onStep: mensagem => avisoLote(`Atendimentos: ${mensagem}`)
            });
            return { ok: true, lidos, ms: Date.now() - atdInicio, periodo: `${atdDe} a ${hoje}` };
          } catch (error) {
            return {
              ok: false,
              erro: String(error && error.message || error).slice(0, 160),
              ms: Date.now() - atdInicio,
              periodo: `${atdDe} a ${hoje}`
            };
          }
        })()
      };
    }
  }

  /* Dimensionamento: PC0005, PC0004 e Power BI também não dependem da base. */
  if (typeof dimPecAutoFromButtonsNow === 'function') {
    const ocupado = typeof dimPecBusy !== 'undefined' && dimPecBusy;
    if (ocupado) {
      lote.tarefas.dimensionamento = {
        promise: Promise.resolve({ ok: false, pulado: true, ocupado: true }),
        inicio: Date.now()
      };
    } else {
      const dimInicio = Date.now();
      lote.tarefas.dimensionamento = {
        inicio: dimInicio,
        promise: (async () => {
          try {
            await dimPecAutoFromButtonsNow('production', { skipWait: true, lote: true });
            const ultimo = typeof dimPecUltimoResultado !== 'undefined' && dimPecUltimoResultado
              ? {
                  at: dimPecUltimoResultado.at,
                  lidos: Number(dimPecUltimoResultado.lidos) || 0,
                  itens: { ...(dimPecUltimoResultado.itens || {}) },
                  falhas: (dimPecUltimoResultado.falhas || []).slice()
                }
              : null;
            return { ok: true, ultimo, ms: Date.now() - dimInicio };
          } catch (error) {
            return { ok: false, erro: String(error && error.message || error).slice(0, 160), ms: Date.now() - dimInicio };
          }
        })()
      };
    }
  }
  return lote;
}

/* Entrega uma tarefa pré-iniciada para o plano (uma vez só). */
function sissLotePegarTarefa(nome) {
  const lote = sissLoteParalelo;
  if (!lote || !lote.ativo || !lote.tarefas) return null;
  const tarefa = lote.tarefas[nome];
  if (!tarefa || tarefa.consumida) return null;
  tarefa.consumida = true;
  return tarefa;
}

/* Encerra o lote depois que todas as tarefas pré-iniciadas terminarem; só
   então libera a conta única para ações avulsas voltarem a escolher contas. */
async function sissFinalizarCargaEmParalelo() {
  const lote = sissLoteParalelo;
  if (!lote) return;
  lote.participantes = Math.max(0, (lote.participantes || 1) - 1);
  if (lote.participantes > 0) return;
  lote.ativo = false;
  const pendentes = Object.keys(lote.tarefas || {})
    .map(nome => lote.tarefas[nome] && lote.tarefas[nome].promise)
    .filter(Boolean);
  if (pendentes.length) {
    try { await Promise.allSettled(pendentes); } catch { /* segue */ }
  }
  if (sissLoteParalelo === lote) sissLoteParalelo = null;
  if (typeof sissFinalizarLoteSessao === 'function') sissFinalizarLoteSessao();
}

function sissPlanoInicial(options = {}) {
  return sissPlanoNaFila(() => sissPlanoInicialAgora(options));
}

async function sissPlanoInicialAgora({ force = false, skipCadastros = false, permitirSemModo = false } = {}) {
  if (typeof sissNativeAvailable !== 'function' || !sissNativeAvailable()) {
    if (force) diagAviso('siss', 'Atualização do SISS ignorada: esta versão não tem a ponte nativa');
    return { ok: false, reason: 'sem-ponte' };
  }
  if (!force && !permitirSemModo && typeof jaciModoSissAtivo === 'function' && !jaciModoSissAtivo()) {
    return { ok: false, reason: 'modo-sem-siss' };
  }
  const acesso = typeof sissAccessLoad === 'function' ? sissAccessLoad() : null;
  if (typeof sissAccessComplete === 'function' && !sissAccessComplete(acesso)) {
    diagAviso('siss', 'Carga do SISS não começou: falta o acesso salvo (cartão, senha e desafio)');
    return { ok: false, reason: 'sem-acesso' };
  }
  if (!force && Number(state.settings && state.settings.sissPlanoVersao) >= SISS_PLANO_VERSAO) {
    /* Já concluiu a primeira carga: segue com a rotina diária da agenda.
       Se ficou algum relatório pendente (cadastros parciais, atendimentos ou
       dimensionamento), tenta completar em segundo plano, no máximo a cada
       6 h, sem exigir que a pessoa clique em nada. */
    let pendentes = false;
    try {
      if (typeof sissCadastrosPendentesChaves === 'function') {
        const chaves = await sissCadastrosPendentesChaves();
        if (Array.isArray(chaves) && chaves.length
            && (typeof sissHaContaParaCadastros !== 'function' || sissHaContaParaCadastros(new Set(chaves)))) {
          pendentes = true;
        }
      }
    } catch (error) { /* segue para a agenda */ }
    const statusAnterior = state.settings && state.settings.sissPlanoStatus;
    if (statusAnterior && !statusAnterior.completo) pendentes = true;
    const ultimaRotina = Date.parse((state.settings && state.settings.sissPlanoRotinaEm) || '') || 0;
    if (!pendentes || (Date.now() - ultimaRotina) < 6 * 3600 * 1000) {
      return typeof sissAutoRefresh === 'function' ? sissAutoRefresh() : { ok: false, reason: 'feito' };
    }
    state.settings = state.settings || {};
    state.settings.sissPlanoRotinaEm = new Date().toISOString();
  }
  state.sissPlanoBusy = true;
  const geracaoPlano = typeof sissCancelarGeracao !== 'undefined' ? sissCancelarGeracao : 0;
  const cancelado = () => geracaoPlano !== sissPlanoCancelarGeracao;
  const operacao = diagOp('siss', force ? 'Atualização completa do SISS pedida agora' : 'Primeira carga automática do SISS', {
    conta: sissMaskUser(acesso && acesso.user)
  });
  const aviso = (mensagem, percent) => {
    state.sissPlanoNota = mensagem;
    if (typeof jaciJobUpdate === 'function') jaciJobUpdate('plano-siss', percent, mensagem);
  };
  if (typeof jaciJobStart === 'function') jaciJobStart('plano-siss', 'Primeira carga do SISS');
  const etapa = (numero, texto) => `Etapa ${numero} de 4 — ${texto}`;
  try {
    const hoje = typeof TODAY !== 'undefined' ? TODAY : new Date().toISOString().slice(0, 10);

    /* 1. Cadastros: arquivos únicos, a base de tudo. Na primeira carga só
       baixa quando ainda não há base real; numa atualização pedida por uma
       pessoa, baixa de novo. Quando a base já existe mas faltam arquivos de
       cadastro (por exemplo, a primeira conta não via o relatório de
       duplicidades), tenta completar de tempos em tempos sem exigir que a
       pessoa clique em nada. */
    const basePronta = typeof LARGE_BASE_META !== 'undefined' && LARGE_BASE_META && Number(LARGE_BASE_META.total) > 0;
    let fontesPendentes = [];
    try {
      if (typeof sissCadastrosPendentesChaves === 'function') fontesPendentes = await sissCadastrosPendentesChaves();
    } catch (error) { fontesPendentes = []; }
    const temFontesPendentes = Array.isArray(fontesPendentes) && fontesPendentes.length > 0;
    const contasPodemCompletar = !temFontesPendentes
      || typeof sissHaContaParaCadastros !== 'function'
      || sissHaContaParaCadastros(new Set(fontesPendentes));
    const ultimaTentativaFontes = Date.parse((state.settings && state.settings.sissFontesTentativaEm) || '') || 0;
    const podeTentarCadastros = force || !basePronta
      || (temFontesPendentes && contasPodemCompletar && (Date.now() - ultimaTentativaFontes) > 6 * 3600 * 1000);
    let cadastrosOk = false;
    let cadastrosParcial = false;
    let cadastrosFaltando = [];
    let cadastrosTotal = 0;
    if (!skipCadastros && podeTentarCadastros && typeof sissBaixarCadastrosSilencioso === 'function') {
      state.settings = state.settings || {};
      state.settings.sissFontesTentativaEm = new Date().toISOString();
      aviso(etapa(1, 'Baixando os cadastros do Power BI…'), 5);
      const inicioCadastros = Date.now();
      const baixados = await sissBaixarCadastrosSilencioso(acesso, {
        force: Boolean(force),
        onStep: mensagem => aviso(etapa(1, mensagem), 12),
        onProgress: percent => aviso(etapa(1, 'Baixando os cadastros do Power BI…'), 5 + Math.round(percent * 0.35))
      });
      if (cancelado()) return { ok: false, cancelado: true };
      if (baixados && baixados.ok && typeof sissRegistrarTempo === 'function') {
        sissRegistrarTempo('cadastros', Date.now() - inicioCadastros);
      }
      if (baixados && baixados.ok) {
        cadastrosOk = true;
        cadastrosParcial = Boolean(baixados.parcial);
        cadastrosFaltando = Array.isArray(baixados.faltando) ? baixados.faltando.slice() : [];
        cadastrosTotal = Number(baixados.built && baixados.built.meta && baixados.built.meta.total) || 0;
        operacao.etapa(`cadastros baixados (${cadastrosTotal.toLocaleString('pt-BR')} pessoas${cadastrosParcial ? '; parciais' : ''})`, {
          ms: Date.now() - inicioCadastros,
          arquivos: baixados.arquivos,
          faltando: cadastrosFaltando.slice(0, 4)
        });
        aviso(etapa(1, cadastrosParcial
          ? `Cadastros parciais aplicados; faltam ${cadastrosFaltando.length} arquivo${cadastrosFaltando.length === 1 ? '' : 's'}.`
          : 'Cadastros concluídos.'), 42);
      } else {
        cadastrosFaltando = Array.isArray(baixados && baixados.faltando) ? baixados.faltando.slice() : [];
        diagAviso('siss', 'Os cadastros não foram aplicados nesta carga', {
          erro: String(baixados && baixados.error || 'sem retorno do download'),
          arquivos: baixados && baixados.arquivos,
          faltando: cadastrosFaltando.slice(0, 4)
        });
        aviso(etapa(1, 'Os cadastros não vieram agora; o Jaci tenta de novo depois.'), 42);
      }
    } else if (!skipCadastros) {
      const nomesFaltando = typeof sissFontesFaltandoCache === 'function' ? sissFontesFaltandoCache() : null;
      cadastrosOk = Boolean(basePronta);
      cadastrosParcial = Boolean(basePronta && temFontesPendentes);
      cadastrosFaltando = Array.isArray(nomesFaltando) ? nomesFaltando.slice() : [];
      aviso(etapa(1, cadastrosParcial
        ? 'Cadastros já estão neste computador; o Jaci tenta completar os arquivos que faltam na próxima atualização.'
        : 'Cadastros já estão neste computador.'), 42);
      operacao.etapa(cadastrosParcial ? 'cadastros parciais: base já estava neste computador' : 'cadastros pulados: a base já estava neste computador');
    } else {
      cadastrosOk = Boolean(basePronta);
      cadastrosParcial = Boolean(basePronta && temFontesPendentes);
      aviso(etapa(1, basePronta ? 'Cadastros já aplicados nesta abertura.' : 'Cadastros ainda não baixados; o Jaci tenta novamente depois.'), 42);
      operacao.etapa(basePronta ? 'cadastros já aplicados nesta abertura' : 'cadastros ainda pendentes');
    }
    if (cancelado()) return { ok: false, cancelado: true };

    /* 2. Agenda: 2 meses atrás, 1 mês à frente. Se o login da primeira
       abertura já baixou a agenda há poucas horas, não repete a ida ao
       SISS só para buscar o mesmo período. */
    const agendaDe = typeof sissDiscoveryAddDays === 'function' ? sissDiscoveryAddDays(hoje, -62) : hoje;
    const agendaAte = typeof sissDiscoveryAddDays === 'function' ? sissDiscoveryAddDays(hoje, 31) : hoje;
    let agendaOk = false;
    let agendaEventos = 0;
    if (!force && typeof sissRelatorioRecente === 'function' && sissRelatorioRecente('AG0005', 12)) {
      aviso(etapa(2, 'A agenda já está neste computador (baixada há pouco).'), 58);
      agendaOk = true;
      operacao.etapa('agenda pulada: baixada nas últimas 12 h');
    } else {
      aviso(etapa(2, 'Baixando a agenda do SISS (2 meses atrás, 1 mês à frente)…'), 48);
      try {
        const inicioAgenda = Date.now();
        const aplicado = await sissPlanoBaixarAgenda(acesso, agendaDe, agendaAte, aviso);
        if (typeof sissRegistrarTempo === 'function') sissRegistrarTempo('agenda', Date.now() - inicioAgenda);
        agendaOk = true;
        agendaEventos = Number(aplicado && aplicado.events || 0);
        operacao.etapa(`agenda recebida (${agendaEventos} compromissos)`, {
          ms: Date.now() - inicioAgenda
        });
      } catch (error) {
        const motivo = String(error && error.message || error).slice(0, 160);
        aviso(etapa(2, `A agenda não abriu agora: ${motivo}`), 58);
        diagAviso('siss', 'A agenda não veio nesta carga', { erro: motivo, periodo: `${agendaDe} a ${agendaAte}` });
      }
    }

    /* 3. Atendimentos: 3 meses anteriores. A agenda é baixada mesmo se este
       passo falhar; a próxima abertura tenta de novo. Depois da primeira
       abertura, os atendimentos podem já ter vindo em segundo plano. */
    let atendimentosOk = false;
    const atendimentosPre = typeof sissLotePegarTarefa === 'function' ? sissLotePegarTarefa('atendimentos') : null;
    if (atendimentosPre) {
      aviso(etapa(3, 'Os atendimentos já estão sendo baixados em paralelo…'), 62);
      const resultado = await atendimentosPre.promise;
      if (cancelado()) return { ok: false, cancelado: true };
      if (resultado && resultado.ok) {
        atendimentosOk = true;
        if (resultado.pulado) {
          aviso(etapa(3, 'Os atendimentos já estão neste computador (baixados há pouco).'), 70);
          operacao.etapa('atendimentos pulados: baixados nas últimas 12 h');
        } else {
          const lidos = resultado.lidos || {};
          if (typeof sissRegistrarTempo === 'function') sissRegistrarTempo('atendimentos', Number(resultado.ms) || 0);
          aviso(etapa(3, `Atendimentos recebidos em paralelo (${Number(lidos.novos || 0).toLocaleString('pt-BR')} linhas).`), 70);
          operacao.etapa(`atendimentos recebidos (${Number(lidos && lidos.novos || 0).toLocaleString('pt-BR')} linhas)`, {
            ms: resultado.ms,
            etapas: lidos && lidos.etapas,
            etapasOk: lidos && lidos.etapasOk,
            falhas: lidos && lidos.relatoriosFalhos,
            paralelo: true
          });
        }
      } else {
        const motivo = String(resultado && resultado.erro || 'leitura não concluída').slice(0, 160);
        aviso(etapa(3, `Os atendimentos não vieram agora: ${motivo}`), 70);
        diagAviso('siss', 'Os atendimentos não vieram nesta carga', {
          erro: motivo,
          periodo: resultado && resultado.periodo
        });
      }
    } else if (typeof sissBaixarAtendimentos === 'function') {
      const atendimentosRecentes = !force && typeof sissAtendimentosRecente === 'function' && sissAtendimentosRecente(12);
      if (atendimentosRecentes) {
        aviso(etapa(3, 'Os atendimentos já estão neste computador (baixados há pouco).'), 70);
        atendimentosOk = true;
        operacao.etapa('atendimentos pulados: baixados nas últimas 12 h');
      } else {
        aviso(etapa(3, 'Baixando os atendimentos do SISS dos últimos 3 meses…'), 62);
        const atdDe = typeof sissDiscoveryAddDays === 'function' ? sissDiscoveryAddDays(hoje, -92) : hoje;
        try {
          const inicioAtendimentos = Date.now();
          const lidos = await sissBaixarAtendimentos({ from: atdDe, to: hoje, onStep: aviso });
          /* sissBaixarAtendimentos usa o acesso salvo; a mensagem não muda. */
          if (typeof sissRegistrarTempo === 'function') sissRegistrarTempo('atendimentos', Date.now() - inicioAtendimentos);
          atendimentosOk = true;
          operacao.etapa(`atendimentos recebidos (${Number(lidos && lidos.novos || 0).toLocaleString('pt-BR')} linhas)`, {
            ms: Date.now() - inicioAtendimentos,
            etapas: lidos && lidos.etapas,
            etapasOk: lidos && lidos.etapasOk,
            falhas: lidos && lidos.relatoriosFalhos
          });
        } catch (error) {
          const motivo = String(error && error.message || error).slice(0, 160);
          aviso(etapa(3, `Os atendimentos não vieram agora: ${motivo}`), 70);
          diagAviso('siss', 'Os atendimentos não vieram nesta carga', { erro: motivo, periodo: `${atdDe} a ${hoje}` });
        }
      }
    }

    /* 4. Dimensionamento: os relatórios do PEC/Power BI usam o período do
       projeto (criado com o período padrão quando ainda não existe). Entram
       sempre na primeira carga e em "Atualizar todos agora", mesmo sem conta
       de apoio: cada relatório tenta as contas salvas e registra o que faltou.
       skipWait evita que a carga espere por ela mesma na fila do SISS. */
    let dimensionamentoOk = false;
    let dimensionamentoCompleto = false;
    let dimItens = {};
    let dimFalhas = [];
    if (cancelado()) return { ok: false, cancelado: true };
    const resumirDimensionamento = (inicioDim, ultimo) => {
      if (ultimo) {
        dimItens = { ...(ultimo.itens || {}) };
        dimFalhas = (ultimo.falhas || []).slice();
        dimensionamentoOk = Number(ultimo.lidos) > 0;
      } else {
        dimensionamentoOk = false;
      }
      const dimCodigos = ['PC0004', 'PC0005', 'PROCEDIMENTOS', 'TEMPO-AMB', 'ADMISSOES'];
      const dimEntregues = dimCodigos.filter(code => dimItens[code] === true);
      const dimFaltandoCodigos = dimCodigos.filter(code => dimItens[code] !== true);
      dimensionamentoCompleto = dimFaltandoCodigos.length === 0 && !dimFalhas.length;
      if (dimensionamentoOk) {
        aviso(etapa(4, dimensionamentoCompleto
          ? 'Relatórios do dimensionamento concluídos.'
          : `Dimensionamento parcial: ${dimEntregues.length} de 5 relatórios.`), 96);
      } else {
        aviso(etapa(4, 'Os relatórios do dimensionamento não vieram agora; o Jaci tenta de novo depois.'), 90);
        diagAviso('siss', 'O dimensionamento não veio nesta carga', { falhas: dimFalhas.slice(0, 4) });
      }
      operacao.etapa(dimensionamentoCompleto ? 'dimensionamento completo' : (dimensionamentoOk ? 'dimensionamento parcial' : 'dimensionamento não veio'), {
        ms: Date.now() - inicioDim,
        itens: dimEntregues.join(', '),
        faltando: dimFaltandoCodigos.slice(0, 5),
        falhas: dimFalhas.slice(0, 3)
      });
    };
    const dimPre = typeof sissLotePegarTarefa === 'function' ? sissLotePegarTarefa('dimensionamento') : null;
    if (dimPre) {
      aviso(etapa(4, 'Os relatórios do dimensionamento já estão sendo baixados em paralelo…'), 78);
      const resultado = await dimPre.promise;
      if (cancelado()) return { ok: false, cancelado: true };
      if (resultado && resultado.ocupado) {
        aviso(etapa(4, 'O dimensionamento já está sendo baixado em outra janela do Jaci.'), 90);
      } else if (resultado && resultado.ok) {
        if (typeof sissRegistrarTempo === 'function') sissRegistrarTempo('dimensionamento', Number(resultado.ms) || 0);
        resumirDimensionamento(Date.now() - (Number(resultado.ms) || 0), resultado.ultimo || null);
      } else {
        const motivo = String(resultado && resultado.erro || 'leitura não concluída').slice(0, 160);
        aviso(etapa(4, `O dimensionamento não terminou agora: ${motivo}`), 90);
        diagAviso('siss', 'O dimensionamento não veio nesta carga', { erro: motivo });
      }
    } else if (typeof dimPecAutoFromButtonsNow === 'function') {
      const dimOcupado = typeof dimPecBusy !== 'undefined' && dimPecBusy;
      if (!dimOcupado) {
        aviso(etapa(4, 'Baixando os relatórios do dimensionamento…'), 78);
        try {
          const inicioDim = Date.now();
          await dimPecAutoFromButtonsNow('production', { skipWait: true });
          if (typeof sissRegistrarTempo === 'function') sissRegistrarTempo('dimensionamento', Date.now() - inicioDim);
          const ultimo = typeof dimPecUltimoResultado !== 'undefined' && dimPecUltimoResultado
            ? dimPecUltimoResultado
            : null;
          resumirDimensionamento(inicioDim, ultimo);
        } catch (error) {
          const motivo = String(error && error.message || error).slice(0, 160);
          aviso(etapa(4, `O dimensionamento não terminou agora: ${motivo}`), 90);
          diagAviso('siss', 'O dimensionamento não veio nesta carga', { erro: motivo });
        }
      } else {
        aviso(etapa(4, 'O dimensionamento já está sendo baixado em outra janela do Jaci.'), 90);
      }
    }

    aviso('Conferindo os dados baixados…', 96);

    /* Só considera a primeira carga concluída quando a agenda veio e há uma
       base (mesmo parcial). Se o login ou a agenda falharem, a próxima
       abertura tenta de novo. */
    const baseOk = basePronta || (typeof LARGE_BASE_META !== 'undefined' && LARGE_BASE_META && Number(LARGE_BASE_META.total) > 0);
    const pendencias = [];
    if (!cadastrosOk) pendencias.push('cadastros');
    if (cadastrosOk && cadastrosParcial) pendencias.push('cadastros parciais');
    if (!agendaOk) pendencias.push('agenda');
    if (!atendimentosOk) pendencias.push('atendimentos');
    if (!dimensionamentoOk) pendencias.push('dimensionamento');
    else if (!dimensionamentoCompleto) pendencias.push('dimensionamento parcial');
    const completo = agendaOk && cadastrosOk && !cadastrosParcial && atendimentosOk && dimensionamentoCompleto;
    state.settings.sissPlanoVersao = agendaOk && baseOk ? SISS_PLANO_VERSAO : 0;
    state.settings.sissPlanoData = stampNow();
    state.settings.sissPlanoStatus = {
      at: new Date().toISOString(),
      cadastros: cadastrosOk,
      cadastrosParcial: cadastrosParcial,
      fontesFaltando: cadastrosFaltando.slice(),
      agenda: agendaOk,
      agendaEventos: agendaEventos,
      atendimentos: atendimentosOk,
      dimensionamento: dimensionamentoOk,
      dimensionamentoCompleto: dimensionamentoCompleto,
      dimItens: { ...dimItens },
      dimFalhas: dimFalhas.slice(),
      completo: completo,
      pendencias: pendencias.slice()
    };
    if (typeof savePrefs === 'function') savePrefs();
    if (typeof jaciJobFinish === 'function') {
      jaciJobFinish('plano-siss', completo ? 'Carga concluída' : `Carga concluída com pendências: ${pendencias.join(', ')}`, true);
    }
    if (typeof render === 'function') render(true);
    operacao.ok('carga encerrada', {
      cadastros: cadastrosOk,
      cadastrosParcial: cadastrosParcial,
      agenda: agendaOk,
      atendimentos: atendimentosOk,
      dimensionamento: dimensionamentoOk,
      pendencias: pendencias.slice(),
      etapaFinal: 'conferência'
    });
    return {
      ok: true,
      cadastros: cadastrosOk,
      cadastrosParcial: cadastrosParcial,
      cadastrosFaltando: cadastrosFaltando.slice(),
      fontesFaltando: cadastrosFaltando.slice(),
      agenda: agendaOk,
      agendaEventos: agendaEventos,
      atendimentos: atendimentosOk,
      dimensionamento: dimensionamentoOk,
      dimensionamentoCompleto: dimensionamentoCompleto,
      dimItens: { ...dimItens },
      dimFalhas: dimFalhas.slice(),
      pendencias: pendencias.slice(),
      completo: completo,
      status: { ...state.settings.sissPlanoStatus }
    };
  } catch (error) {
    if (typeof jaciJobFinish === 'function') jaciJobFinish('plano-siss', error && error.message, false);
    operacao.falhou(error);
    return { ok: false, reason: 'erro', error: String(error && error.message || error) };
  } finally {
    state.sissPlanoBusy = false;
  }
}
