'use strict';

/* ============================================================
   Lançamento no SissOnline dentro do Jaci
   ============================================================
   O Jaci abre uma sessão própria do SissOnline (WebView2, cookies
   separados da captura) e injeta o motor de preenchimento das visitas.
   Tudo roda em segundo plano: nenhum modal bloqueia a tela. O andamento
   aparece no cartão da barra lateral (etapa e "visita X de N") e a pessoa
   pode continuar usando o Jaci enquanto o site salva as fichas. */

function sissLancamentoHost() {
  try {
    return window.chrome && window.chrome.webview && window.chrome.webview.hostObjects
      ? window.chrome.webview.hostObjects.jaciLancamento
      : null;
  } catch (error) {
    return null;
  }
}

function sissLancamentoDisponivel() {
  const host = sissLancamentoHost();
  return Boolean(host && typeof host.Start === 'function');
}

const SISS_LANC_JOB = 'siss-visitas';
let SISS_LANC_POLL = null;
let SISS_LANC_ULTIMO_ESTADO = '';
let SISS_LANC_IDS = [];
let SISS_LANC_DATAS = [];
let SISS_LANC_MARCADO = false;
let SISS_LANC_JANELA_PEDIDA = false;
let SISS_LANC_LEITURAS_VAZIAS = 0;

function sissLancamentoPlano(plans) {
  const base = plans[0].plano;
  const plano = Object.assign({}, base, { alvo: ['issonline'] });
  plano.dias = plans
    .flatMap(item => item.plano.dias || [])
    .slice()
    .sort((a, b) => String(a.data).localeCompare(String(b.data)));
  return plano;
}

function sissLancamentoTotal(plano) {
  return (plano.dias || []).reduce((soma, dia) => soma + (dia.pessoas || []).length, 0);
}

/* Posição na fila: usa o cursor do dia atual para continuar certo mesmo
   quando o site recarrega e o motor retoma do ponto salvo. */
function sissLancamentoPosicao(info) {
  const porDia = Array.isArray(info.pessoasPorDia) ? info.pessoasPorDia : [];
  const diaIdx = Math.max(0, Number(info.diaIdx || 0));
  const antes = porDia.slice(0, diaIdx).reduce((soma, n) => soma + Number(n || 0), 0);
  const total = Number(info.total || 0) || porDia.reduce((soma, n) => soma + Number(n || 0), 0);
  const indice = Math.max(0, Number(info.indice || 0));
  const concluido = String(info.estado || '') === 'concluido';
  let atual = concluido ? total : antes + indice + 1;
  if (total > 0) atual = Math.max(1, Math.min(atual, total));
  return {
    atual: total > 0 ? atual : 0,
    total,
    dia: diaIdx + 1,
    diaTotal: Number(info.diaTotal || porDia.length || 0)
  };
}

function sissLancamentoDetalhe(info) {
  const estado = String(info.estado || '');
  if (estado === 'login') return 'O site pediu login — entre na janela do Jaci';
  if (estado === 'erro') return info.ultimoErro ? String(info.ultimoErro) : 'O envio parou. Veja a janela do SissOnline.';
  if (estado === 'parado') return 'Interrompido. O que já foi salvo no site permanece.';
  const pos = sissLancamentoPosicao(info);
  const partes = [];
  if (estado === 'concluido') partes.push('Concluído');
  else if (estado === 'rodando') partes.push('Preenchendo as fichas');
  else partes.push('Abrindo a sessão do SissOnline');
  if (pos.total > 0) partes.push(`visita ${pos.atual} de ${pos.total}`);
  if (pos.diaTotal > 1) partes.push(`dia ${pos.dia} de ${pos.diaTotal}`);
  return partes.join(' • ');
}

function sissLancamentoPercentual(info) {
  if (String(info.estado || '') === 'concluido') return 100;
  const pos = sissLancamentoPosicao(info);
  if (!pos.total) return 4;
  return Math.max(3, Math.min(99, Math.round(((pos.atual - 1) / pos.total) * 100)));
}

function sissLancamentoAcoes(info) {
  const estado = String(info.estado || '');
  if (estado === 'parado' || estado === 'erro') {
    return [
      { action: 'lanc-resume', label: 'Continuar' },
      { action: 'lanc-show', label: 'Janela' }
    ];
  }
  return [
    { action: 'lanc-show', label: 'Janela' },
    { action: 'lanc-stop', label: 'Parar' }
  ];
}

function openJaciLancamento(plans) {
  if (!sissLancamentoDisponivel()) {
    toast('Esta versão não tem a sessão de lançamento do SissOnline.', 'error');
    return;
  }
  if (!plans || !plans.length) {
    toast('Marque ao menos uma visita como realizada ou não realizada.', 'error');
    return;
  }
  const plano = sissLancamentoPlano(plans);
  if (!String(plano.profissional || '').trim()) {
    toast('Informe o nome do profissional em Configurações → Integrações antes de lançar.', 'error');
    return;
  }
  const total = sissLancamentoTotal(plano);
  const selecionadas = (typeof selectedConferenceVisits === 'function' ? selectedConferenceVisits() : [])
    .filter(visit => ['realizada', 'nao'].includes(visitOutcome(visit)));
  const metaAnterior = { ids: SISS_LANC_IDS, datas: SISS_LANC_DATAS };
  SISS_LANC_IDS = selecionadas.map(visit => visit.id);
  SISS_LANC_DATAS = [...new Set(selecionadas.map(visit => visit.date))];
  SISS_LANC_ULTIMO_ESTADO = '';
  SISS_LANC_MARCADO = false;
  SISS_LANC_JANELA_PEDIDA = false;
  SISS_LANC_LEITURAS_VAZIAS = 0;

  jaciJobStart(SISS_LANC_JOB, 'SissOnline — fichas de visita', [
    { action: 'lanc-show', label: 'Janela' },
    { action: 'lanc-stop', label: 'Parar' }
  ]);
  jaciJobUpdate(SISS_LANC_JOB, 3,
    `Abrindo a sessão do SissOnline • ${total} visita${total === 1 ? '' : 's'} na fila`);

  /* O mesmo cartão/senha/desafio que o Jaci usa para buscar a agenda entra
     sozinho na janela de lançamento. Eles vão direto para o host (memória),
     nunca para o plano, para o log ou para a tela. */
  const acesso = (typeof sissAccessComplete === 'function' && sissAccessComplete() && typeof sissAccessLoad === 'function')
    ? sissAccessLoad()
    : null;
  const host = sissLancamentoHost();
  Promise.resolve(host.Start(
    JSON.stringify(plano),
    acesso ? acesso.user : '',
    acesso ? acesso.password : '',
    acesso ? acesso.challenge : ''
  ))
    .then(resposta => {
      if (resposta === 'ocupado') {
        SISS_LANC_IDS = metaAnterior.ids;
        SISS_LANC_DATAS = metaAnterior.datas;
        toast('Já existe um envio ao SissOnline em andamento. Acompanhe na barra lateral.');
      } else if (String(resposta || '').indexOf('erro') === 0) {
        sissLancamentoFalhar(String(resposta).replace(/^erro:\s*/i, ''));
      }
    })
    .catch(error => sissLancamentoFalhar(String(error && error.message || error)));
  sissLancamentoAcompanhar();
}

function sissLancamentoFalhar(motivo) {
  jaciJobFinish(SISS_LANC_JOB, motivo || 'O envio não iniciou.', false);
  toast(`SissOnline: ${motivo || 'o envio não iniciou.'}`, 'error');
}

function sissLancamentoAcompanhar() {
  if (SISS_LANC_POLL) clearInterval(SISS_LANC_POLL);
  SISS_LANC_POLL = setInterval(async () => {
    const host = sissLancamentoHost();
    if (!host) {
      clearInterval(SISS_LANC_POLL);
      SISS_LANC_POLL = null;
      return;
    }
    let info = null;
    try {
      info = JSON.parse(await host.Info());
    } catch (error) {
      SISS_LANC_LEITURAS_VAZIAS += 1;
      if (SISS_LANC_LEITURAS_VAZIAS >= 6) sissLancamentoFalhar('Perdi a sessão do SissOnline.');
      return;
    }
    SISS_LANC_LEITURAS_VAZIAS = 0;
    sissLancamentoPintarJob(info);
    if (!info.execucao && ['concluido', 'erro', 'parado'].includes(String(info.estado || ''))) {
      clearInterval(SISS_LANC_POLL);
      SISS_LANC_POLL = null;
    }
  }, 900);
}

function sissLancamentoPintarJob(info) {
  if (!info) return;
  const estado = String(info.estado || '');
  if (!estado) return;

  if (estado === 'login' && !SISS_LANC_JANELA_PEDIDA) {
    /* Só abre a janela quando o site realmente precisa da pessoa. O caminho
       automático continua invisível. */
    SISS_LANC_JANELA_PEDIDA = true;
    sissLancamentoShow();
  }

  if (estado === 'concluido') {
    sissLancamentoConcluir(info);
    return;
  }
  if (estado === 'erro') {
    sissLancamentoMarcarDia(info);
    jaciJobPause(SISS_LANC_JOB, sissLancamentoDetalhe(info), sissLancamentoAcoes(info));
    if (SISS_LANC_ULTIMO_ESTADO !== 'erro') toast(`SissOnline: ${sissLancamentoDetalhe(info)}`, 'error');
    SISS_LANC_ULTIMO_ESTADO = 'erro';
    return;
  }
  if (estado === 'parado') {
    sissLancamentoMarcarDia(info);
    jaciJobPause(SISS_LANC_JOB, sissLancamentoDetalhe(info), sissLancamentoAcoes(info));
    SISS_LANC_ULTIMO_ESTADO = 'parado';
    return;
  }

  jaciJobUpdate(SISS_LANC_JOB, sissLancamentoPercentual(info), sissLancamentoDetalhe(info));
  if (estado !== SISS_LANC_ULTIMO_ESTADO) {
    jaciJobActions(SISS_LANC_JOB, sissLancamentoAcoes(info));
    if (estado === 'login' && SISS_LANC_ULTIMO_ESTADO !== 'login') {
      toast('O SissOnline pediu login. Entre na janela do Jaci; o envio continua sozinho.');
    }
    SISS_LANC_ULTIMO_ESTADO = estado;
  }
}

function sissLancamentoConcluir(info) {
  const ok = Number(info.ok || 0);
  const total = Number(info.total || 0);
  const excecoes = Array.isArray(info.excecoes) ? info.excecoes.length : 0;
  const falhas = Array.isArray(info.falhas) ? info.falhas.length : 0;
  const puladas = Number(info.puladas || 0);
  const pendencias = excecoes + falhas + puladas;
  sissLancamentoMarcarDia(info);
  if (SISS_LANC_ULTIMO_ESTADO === 'concluido') return;
  SISS_LANC_ULTIMO_ESTADO = 'concluido';
  const sucesso = pendencias === 0 && (total === 0 || ok > 0);
  jaciJobFinish(SISS_LANC_JOB,
    `${ok} de ${total} ficha${total === 1 ? '' : 's'} salva${ok === 1 ? '' : 's'}${pendencias ? ` • ${pendencias} pendência${pendencias === 1 ? '' : 's'}` : ''}`,
    sucesso);
  toast(`SissOnline: ${ok} de ${total} ficha${total === 1 ? '' : 's'} salva${ok === 1 ? '' : 's'}${pendencias ? ` • ${pendencias} pendência${pendencias === 1 ? '' : 's'}` : ''}.`);
}

/* Quando o site confirma o fim (ou uma parada), o Jaci guarda o comprovante
   local do dia. Só marca quando ao menos uma ficha foi salva; se a pessoa
   continuar depois, o selo pode subir de parcial para completo. */
function sissLancamentoMarcarDia(info) {
  const ok = Number(info && info.ok || 0);
  const total = Number(info && info.total || 0);
  const ids = SISS_LANC_IDS.slice();
  const datas = SISS_LANC_DATAS.slice();
  if (!ids.length || !datas.length || ok <= 0) return;
  try {
    if (typeof applyVisitOutcomes === 'function') applyVisitOutcomes(ids, '');
  } catch (error) { }
  const completo = total > 0 && ok >= total;
  datas.forEach(date => {
    const atual = state.visitSent[date] || {};
    if (atual.siss === 'completo') return;
    state.visitSent[date] = Object.assign({}, atual, { siss: completo ? 'completo' : 'parcial' });
  });
  savePrefs();
  if (!SISS_LANC_MARCADO) {
    SISS_LANC_MARCADO = true;
    addLog('Maycon Marques dos Reis Mello',
      `SissOnline: ${ok} de ${total} ficha${total === 1 ? '' : 's'} salva${ok === 1 ? '' : 's'}`, 'Integrações');
  }
  if (typeof render === 'function') render(true);
}

function sissLancamentoShow() {
  const host = sissLancamentoHost();
  if (host) Promise.resolve(host.Show()).catch(() => { });
}

function sissLancamentoStop() {
  const host = sissLancamentoHost();
  if (host) Promise.resolve(host.Stop()).catch(() => { });
  jaciJobUpdate(SISS_LANC_JOB, null, 'Parando no próximo limite seguro…');
  jaciJobActions(SISS_LANC_JOB, [
    { action: 'lanc-resume', label: 'Continuar' },
    { action: 'lanc-show', label: 'Janela' }
  ]);
}

function sissLancamentoResume() {
  const host = sissLancamentoHost();
  if (host) Promise.resolve(host.Resume()).catch(() => { });
  SISS_LANC_ULTIMO_ESTADO = '';
  jaciJobStart(SISS_LANC_JOB, 'SissOnline — fichas de visita', [
    { action: 'lanc-show', label: 'Janela' },
    { action: 'lanc-stop', label: 'Parar' }
  ]);
  jaciJobUpdate(SISS_LANC_JOB, null, 'Retomando de onde parou…');
  sissLancamentoAcompanhar();
}

/* O host avisa quando o estado muda; o painel já consulta sozinho, isto
   serve para reagir na hora, sem esperar o próximo ciclo. */
try {
  if (window.chrome && window.chrome.webview && window.chrome.webview.addEventListener) {
    window.chrome.webview.addEventListener('message', event => {
      const dados = event && event.data;
      if (!dados || dados.source !== 'jaciLancamento') return;
      if (dados.ev !== 'estado') return;
      if (dados.estado === 'login') {
        sissLancamentoPintarJob({ estado: 'login', execucao: true });
      }
      if (dados.estado === 'concluido' && !SISS_LANC_POLL) sissLancamentoAcompanhar();
    });
  }
} catch (error) { }
