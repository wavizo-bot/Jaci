'use strict';

/* ============================================================
   Lançamento no SissOnline dentro do Jaci
   ============================================================
   O Jaci abre uma sessão própria do SissOnline (WebView2, cookies
   separados da captura) e injeta o motor de preenchimento das visitas.
   Antes isso era feito por uma extensão externa; agora o próprio Jaci
   lança as fichas e mostra o progresso ficha a ficha.

   Nada é marcado como enviado sem a confirmação da pessoa no fim —
   o resumo mostra o que o site salvou e o botão "Já lancei" registra
   o dia no Jaci. */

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

let SISS_LANC_POLL = null;
let SISS_LANC_LOG = 0;
let SISS_LANC_INICIO = 0;
let SISS_LANC_ULTIMO_ESTADO = '';
let SISS_LANC_ULTIMO_LOG = '';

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
  /* O mesmo cartão/senha/desafio que o Jaci usa para buscar a agenda entra
     sozinho na janela de lançamento. Eles vão direto para o host (memória),
     nunca para o plano, para o log ou para a tela. */
  const acesso = (typeof sissAccessComplete === 'function' && sissAccessComplete() && typeof sissAccessLoad === 'function')
    ? sissAccessLoad()
    : null;
  SISS_LANC_LOG = 0;
  SISS_LANC_INICIO = Date.now();
  SISS_LANC_ULTIMO_ESTADO = '';
  SISS_LANC_ULTIMO_LOG = '';
  showModal({
    title: 'Lançando no SissOnline',
    subtitle: 'O Jaci abre o site numa janela própria, preenche as fichas e confirma o dia. Você acompanha cada etapa.',
    size: 'modal-lg',
    body: `<div class="send-progress" data-lanc>
      <div class="send-progress-head">
        <span class="send-spinner" aria-hidden="true"></span>
        <div class="send-progress-copy">
          <strong data-lanc-etapa>Abrindo a sessão do SissOnline</strong>
          <span data-lanc-detalhe>${total} ficha${total === 1 ? '' : 's'} na fila</span>
        </div>
        <span class="send-clock" data-lanc-clock>00:00</span>
      </div>
      <div class="send-track"><span class="send-bar" data-lanc-bar style="width:4%"></span></div>
      <div class="import-summary" style="margin-top:.9rem">
        <div class="summary-tile"><strong data-lanc-ok>0</strong><span>fichas salvas</span></div>
        <div class="summary-tile clay"><strong data-lanc-problemas>0</strong><span>exceções e falhas</span></div>
        <div class="summary-tile amber"><strong data-lanc-dia>—</strong><span>dias</span></div>
        <div class="summary-tile blue"><strong data-lanc-pessoa>—</strong><span>pessoas</span></div>
      </div>
      <div class="note tiny" data-lanc-log style="margin-top:.8rem;max-height:150px;overflow:auto"></div>
      <p class="tiny muted" style="margin-top:.6rem">O Jaci entra com o login guardado neste computador. Se a sessão tiver expirado, entre na janela com o cartão e o desafio: o preenchimento começa sozinho e continua de onde parou se a página recarregar.</p>
    </div>`,
    foot: `<button class="btn btn-secondary" data-action="lanc-show" type="button">${icon('external')}Abrir a janela do SissOnline</button>
      <button class="btn btn-secondary" data-action="lanc-stop" type="button">${icon('pause')}Parar</button>
      <button class="btn btn-secondary" data-action="lanc-resume" type="button" hidden>${icon('play')}Continuar de onde parou</button>
      <span class="spacer"></span>
      <button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>
      <button class="btn btn-primary" data-action="visit-send-register" data-channel="siss" type="button">${icon('check')}Já lancei — registrar o dia</button>`
  });
  const host = sissLancamentoHost();
  Promise.resolve(host.Start(
    JSON.stringify(plano),
    acesso ? acesso.user : '',
    acesso ? acesso.password : '',
    acesso ? acesso.challenge : ''
  ))
    .then(resposta => {
      if (resposta === 'ocupado') toast('Já existe um lançamento em andamento. Acompanhe o progresso abaixo.');
    })
    .catch(error => {
      sissLancamentoPintar({
        estado: 'erro',
        ultimoErro: String(error && error.message || error),
        diaIdx: 0, diaTotal: plano.dias.length, indice: 0, total,
        ok: 0, excecoes: [], falhas: []
      });
    });
  sissLancamentoAcompanhar();
}

function sissLancamentoAcompanhar() {
  if (SISS_LANC_POLL) clearInterval(SISS_LANC_POLL);
  SISS_LANC_POLL = setInterval(async () => {
    const caixa = document.querySelector('[data-lanc]');
    if (!caixa) {
      clearInterval(SISS_LANC_POLL);
      SISS_LANC_POLL = null;
      return;
    }
    const host = sissLancamentoHost();
    if (!host) return;
    let info = null;
    try {
      info = JSON.parse(await host.Info());
    } catch (error) {
      return;
    }
    sissLancamentoPintar(info);
    try {
      const linhas = JSON.parse(await host.Log(SISS_LANC_LOG));
      sissLancamentoLog(linhas);
    } catch (error) { }
  }, 900);
}

function sissLancamentoLog(pacote) {
  if (!pacote || !Array.isArray(pacote.linhas) || !pacote.linhas.length) return;
  const caixa = document.querySelector('[data-lanc-log]');
  if (!caixa) return;
  pacote.linhas.forEach(linha => {
    SISS_LANC_ULTIMO_LOG += `<div><span class="tiny muted">${esc(linha.t || '')}</span> ${esc(linha.texto || '')}</div>`;
  });
  SISS_LANC_LOG = Number(pacote.total) || SISS_LANC_LOG + pacote.linhas.length;
  caixa.innerHTML = SISS_LANC_ULTIMO_LOG;
  caixa.scrollTop = caixa.scrollHeight;
}

function sissLancamentoPintar(info) {
  const caixa = document.querySelector('[data-lanc]');
  if (!caixa || !info) return;
  const estado = String(info.estado || '');
  const excecoes = Array.isArray(info.excecoes) ? info.excecoes.length : 0;
  const falhas = Array.isArray(info.falhas) ? info.falhas.length : 0;
  const feitas = Number(info.feitas || 0);
  const total = Number(info.total || 0);
  const diaTotal = Number(info.diaTotal || 0);
  const diaIdx = Number(info.diaIdx || 0);
  const indice = Number(info.indice || 0);

  const textos = {
    abrindo: ['Abrindo a sessão do SissOnline', 'Usando a sessão própria do Jaci, separada da captura.'],
    login: ['Entrando no SissOnline', 'Usando o login guardado neste computador. Se a sessão expirou, entre na janela com o cartão e o desafio.'],
    rodando: ['Preenchendo as fichas de visita', 'O Jaci salva uma pessoa por vez e confirma o dia no fim.'],
    parado: ['Lançamento parado', 'O que já foi salvo no site permanece. Use Continuar de onde parou.'],
    erro: ['O lançamento parou', info.ultimoErro || 'Veja o log abaixo e use Continuar de onde parou depois de corrigir.'],
    concluido: ['Lançamento concluído', 'Confira o resumo e registre o dia no Jaci.']
  };
  const texto = textos[estado] || ['Lançamento no SissOnline', 'Acompanhando a sessão do site.'];
  const etapa = caixa.querySelector('[data-lanc-etapa]');
  const detalhe = caixa.querySelector('[data-lanc-detalhe]');
  if (etapa) etapa.textContent = texto[0];
  if (detalhe) detalhe.textContent = texto[1];

  const barra = caixa.querySelector('[data-lanc-bar]');
  if (barra) {
    const pct = total > 0 ? Math.max(4, Math.min(100, Math.round((feitas / total) * 100))) : 4;
    barra.style.width = `${pct}%`;
  }
  const relogio = caixa.querySelector('[data-lanc-clock]');
  if (relogio) {
    const segundos = Math.floor((Date.now() - SISS_LANC_INICIO) / 1000);
    relogio.textContent = `${String(Math.floor(segundos / 60)).padStart(2, '0')}:${String(segundos % 60).padStart(2, '0')}`;
  }
  const ok = caixa.querySelector('[data-lanc-ok]');
  if (ok) ok.textContent = Number(info.ok || 0).toLocaleString('pt-BR');
  const problemas = caixa.querySelector('[data-lanc-problemas]');
  if (problemas) problemas.textContent = (excecoes + falhas).toLocaleString('pt-BR');
  const dia = caixa.querySelector('[data-lanc-dia]');
  if (dia) dia.textContent = diaTotal > 0 ? `${Math.min(diaIdx + 1, diaTotal)} de ${diaTotal}` : '—';
  const pessoa = caixa.querySelector('[data-lanc-pessoa]');
  if (pessoa) pessoa.textContent = total > 0 ? `${Math.min(indice + 1, total)} de ${total}` : '—';

  const spinner = caixa.querySelector('.send-spinner');
  if (spinner) spinner.style.display = (estado === 'concluido' || estado === 'erro' || estado === 'parado') ? 'none' : '';
  const parar = document.querySelector('[data-action="lanc-stop"]');
  if (parar) parar.disabled = (estado === 'concluido' || estado === 'erro' || estado === 'parado');
  const continuar = document.querySelector('[data-action="lanc-resume"]');
  if (continuar) continuar.hidden = !(estado === 'parado' || estado === 'erro');

  if (estado && estado !== SISS_LANC_ULTIMO_ESTADO) {
    if (estado === 'concluido') {
      toast(`SissOnline: ${Number(info.ok || 0)} ficha${Number(info.ok || 0) === 1 ? '' : 's'} salva${Number(info.ok || 0) === 1 ? '' : 's'}${excecoes + falhas ? `, ${excecoes + falhas} pendência${excecoes + falhas === 1 ? '' : 's'}` : ''}. Confira e registre o dia.`);
    }
    if (estado === 'erro' && info.ultimoErro) toast(info.ultimoErro, 'error');
    SISS_LANC_ULTIMO_ESTADO = estado;
  }
}

function sissLancamentoShow() {
  const host = sissLancamentoHost();
  if (host) Promise.resolve(host.Show()).catch(() => { });
}

function sissLancamentoStop() {
  const host = sissLancamentoHost();
  if (host) Promise.resolve(host.Stop()).catch(() => { });
  const parar = document.querySelector('[data-action="lanc-stop"]');
  if (parar) parar.disabled = true;
  const continuar = document.querySelector('[data-action="lanc-resume"]');
  if (continuar) continuar.hidden = false;
}

function sissLancamentoResume() {
  const host = sissLancamentoHost();
  if (host) Promise.resolve(host.Resume()).catch(() => { });
  SISS_LANC_ULTIMO_ESTADO = '';
  sissLancamentoAcompanhar();
}

/* O host avisa quando o estado muda; o painel já consulta sozinho, isto
   serve para o caso de a janela do modal ter sido fechada. */
try {
  if (window.chrome && window.chrome.webview && window.chrome.webview.addEventListener) {
    window.chrome.webview.addEventListener('message', event => {
      const dados = event && event.data;
      if (!dados || dados.source !== 'jaciLancamento') return;
      if (dados.ev === 'estado' && dados.estado === 'concluido' && !document.querySelector('[data-lanc]')) {
        toast('O lançamento no SissOnline terminou. Abra Visitas para conferir o dia.');
      }
    });
  }
} catch (error) { }
