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

function sissReportWhen(value) {  const texto = String(value || '').trim();
  if (!texto) return '';
  if (/^\d{2}\/\d{2}(\/\d{4})?(\s+\d{2}h\d{2})?$/.test(texto)) return texto;
  const soData = texto.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (soData) return `${soData[3]}/${soData[2]}/${soData[1]}`;
  const data = new Date(texto);
  if (Number.isNaN(data.getTime())) return texto;
  const dia = String(data.getDate()).padStart(2, '0');
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const hora = String(data.getHours()).padStart(2, '0');
  const minuto = String(data.getMinutes()).padStart(2, '0');
  return `${dia}/${mes} ${hora}h${minuto}`;
}

function sissReportPeriodo(from, to) {
  const de = sissReportWhen(from);
  const ate = sissReportWhen(to);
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
      info = { at: meta.generatedAt || '', registros: meta.total, origem: 'Power BI' };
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
  const quando = sissReportWhen(item.at);
  const periodo = sissReportPeriodo(item.from, item.to);
  const durante = sissReportDuring(item);
  const registros = item.registros ? `${Number(item.registros).toLocaleString('pt-BR')} ${Number(item.registros) === 1 ? 'linha' : 'linhas'}` : '';
  const estado = item.erro
    ? `<span class="tag amber">${esc(item.erro)}</span>`
    : item.at
      ? `<span class="tag green">baixado</span>`
      : `<span class="tag gray">ainda não baixado</span>`;
  return `<div class="siss-download-row">
    <span class="siss-download-kind" title="${esc(durante.label)} — ${esc(durante.hint)}" aria-label="${esc(durante.label)}">${icon(durante.iconName)}</span>
    <div class="siss-download-name">
      <strong>${esc(item.nome)}</strong>
      <span class="tiny muted">${esc(item.code)}${item.origem ? ` • ${esc(item.origem)}` : ''}${periodo ? ` • ${esc(periodo)}` : ''}</span>
    </div>
    <div class="siss-download-meta">${registros ? `<span class="small">${registros}</span>` : '<span class="small muted">—</span>'}</div>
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
    size: 'modal-md',
    body: sissDownloadsListHtml(),
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>
      <button class="btn btn-primary" data-action="siss-refresh-all" type="button">${icon('refresh')}Atualizar todos agora</button>`
  });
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
      toast('Relatórios do SISS atualizados: cadastros, agenda, atendimentos e dimensionamento.');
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
const SISS_PLANO_VERSAO = 1;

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
    /* Já concluiu a primeira carga: segue com a rotina diária da agenda. */
    return typeof sissAutoRefresh === 'function' ? sissAutoRefresh() : { ok: false, reason: 'feito' };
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
       pessoa, baixa de novo. */
    const basePronta = typeof LARGE_BASE_META !== 'undefined' && LARGE_BASE_META && Number(LARGE_BASE_META.total) > 0;
    if (!skipCadastros && (!basePronta || force) && typeof sissBaixarCadastrosSilencioso === 'function') {
      aviso(etapa(1, 'Baixando os cadastros do Power BI…'), 5);
      const inicioCadastros = Date.now();
      const baixados = await sissBaixarCadastrosSilencioso(acesso, {
        onStep: mensagem => aviso(etapa(1, mensagem), 12),
        onProgress: percent => aviso(etapa(1, 'Baixando os cadastros do Power BI…'), 5 + Math.round(percent * 0.35))
      });
      if (cancelado()) return { ok: false, cancelado: true };
      if (baixados && baixados.ok && typeof sissRegistrarTempo === 'function') {
        sissRegistrarTempo('cadastros', Date.now() - inicioCadastros);
      }
      if (baixados && baixados.ok) {
        operacao.etapa(`cadastros baixados (${Number(baixados.built && baixados.built.meta && baixados.built.meta.total || 0).toLocaleString('pt-BR')} pessoas)`, {
          ms: Date.now() - inicioCadastros
        });
      } else {
        diagAviso('siss', 'Os cadastros não foram aplicados nesta carga', {
          erro: String(baixados && baixados.error || 'sem retorno do download'),
          arquivos: baixados && baixados.arquivos,
          faltando: baixados && baixados.faltando
        });
      }
      aviso(etapa(1, 'Cadastros concluídos.'), 42);
    } else {
      aviso(etapa(1, skipCadastros && !basePronta ? 'Cadastros ainda não baixados; seguindo com a agenda e os demais relatórios.' : 'Cadastros já estão neste computador.'), 42);
      operacao.etapa(skipCadastros && !basePronta ? 'cadastros pulados nesta rodada' : 'cadastros pulados: a base já estava neste computador');
    }
    if (cancelado()) return { ok: false, cancelado: true };

    /* 2. Agenda: 2 meses atrás, 1 mês à frente. Se o login da primeira
       abertura já baixou a agenda há poucas horas, não repete a ida ao
       SISS só para buscar o mesmo período. */
    const agendaDe = typeof sissDiscoveryAddDays === 'function' ? sissDiscoveryAddDays(hoje, -62) : hoje;
    const agendaAte = typeof sissDiscoveryAddDays === 'function' ? sissDiscoveryAddDays(hoje, 31) : hoje;
    let agendaOk = false;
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
        operacao.etapa(`agenda recebida (${Number(aplicado && aplicado.events || 0)} compromissos)`, {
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
    if (typeof sissBaixarAtendimentos === 'function') {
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

    /* 4. Dimensionamento: só quando já existe um projeto; os relatórios do
       PEC usam o período do projeto e agora entram sozinhos. skipWait evita
       que a carga espere por ela mesma na fila do SISS. */
    let dimensionamentoOk = false;
    if (cancelado()) return { ok: false, cancelado: true };
    if (typeof dimActive === 'function' && dimActive()) {
      const dimOcupado = typeof dimPecBusy !== 'undefined' && dimPecBusy;
      if (typeof dimPecAutoFromButtonsNow === 'function' && !dimOcupado) {
        aviso(etapa(4, 'Baixando os relatórios do dimensionamento…'), 78);
        try {
          const inicioDim = Date.now();
          await dimPecAutoFromButtonsNow('production', { skipWait: true });
          if (typeof sissRegistrarTempo === 'function') sissRegistrarTempo('dimensionamento', Date.now() - inicioDim);
          dimensionamentoOk = true;
          aviso(etapa(4, 'Relatórios do dimensionamento concluídos.'), 96);
          operacao.etapa('dimensionamento recebido', { ms: Date.now() - inicioDim });
        } catch (error) {
          const motivo = String(error && error.message || error).slice(0, 160);
          aviso(etapa(4, `O dimensionamento não terminou agora: ${motivo}`), 90);
          diagAviso('siss', 'O dimensionamento não veio nesta carga', { erro: motivo });
        }
      }
    }

    aviso('Conferindo os dados baixados…', 96);

    /* Só considera a primeira carga concluída quando a agenda veio. Se o
       login ou a agenda falharem, a próxima abertura tenta de novo. Os
       atendimentos e o dimensionamento não bloqueiam: a agenda diária e o
       botão "Atualizar todos agora" continuam disponíveis. */
    const baseOk = basePronta || (typeof LARGE_BASE_META !== 'undefined' && LARGE_BASE_META && Number(LARGE_BASE_META.total) > 0);
    state.settings.sissPlanoVersao = agendaOk && baseOk ? SISS_PLANO_VERSAO : 0;
    state.settings.sissPlanoData = stampNow();
    if (typeof savePrefs === 'function') savePrefs();
    if (typeof jaciJobFinish === 'function') jaciJobFinish('plano-siss', 'Primeira carga concluída', true);
    if (typeof render === 'function') render(true);
    operacao.ok('carga encerrada', {
      agenda: agendaOk,
      atendimentos: atendimentosOk,
      dimensionamento: dimensionamentoOk,
      etapaFinal: 'conferência'
    });
    return { ok: true, agenda: agendaOk, atendimentos: atendimentosOk, dimensionamento: dimensionamentoOk };
  } catch (error) {
    if (typeof jaciJobFinish === 'function') jaciJobFinish('plano-siss', error && error.message, false);
    operacao.falhou(error);
    return { ok: false, reason: 'erro', error: String(error && error.message || error) };
  } finally {
    state.sissPlanoBusy = false;
  }
}
