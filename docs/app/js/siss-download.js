'use strict';

/* Download dos cadastros direto do SissOnline.
   Dois acessos possíveis: o "acesso de cadastros" (guardado à parte, para
   logins que veem todos os relatórios do Power BI) e o acesso normal da
   agenda. O Jaci tenta um e pede o outro só quando falta relatório. */

const SISS_EXTRA_KEY = 'jaci-siss-cadastros-acesso';

function sissExtraLoad() {
  try {
    const saved = JSON.parse(localStorage.getItem(SISS_EXTRA_KEY) || 'null');
    if (!saved || typeof saved !== 'object') return null;
    return {
      user: String(saved.user || ''),
      password: String(saved.password || ''),
      challenge: String(saved.challenge || ''),
      caps: saved.caps && typeof saved.caps === 'object' ? saved.caps : {},
      updatedAt: String(saved.updatedAt || '')
    };
  } catch {
    return null;
  }
}

function sissExtraSave(values = {}) {
  const current = sissExtraLoad() || {};
  const next = {
    user: String(values.user || '').trim(),
    password: String(values.password || ''),
    challenge: String(values.challenge || ''),
    caps: values.caps !== undefined ? values.caps : (current.caps || {}),
    updatedAt: new Date().toISOString()
  };
  try { localStorage.setItem(SISS_EXTRA_KEY, JSON.stringify(next)); } catch { /* segue sem guardar */ }
  return next;
}

function sissExtraClear() {
  try { localStorage.removeItem(SISS_EXTRA_KEY); } catch { /* nada a fazer */ }
}

function sissAcessoDoCadastro() {
  const extra = sissExtraLoad();
  const principal = typeof sissAccessLoad === 'function' ? sissAccessLoad() : null;
  const completo = item => item && typeof sissAccessComplete === 'function' && sissAccessComplete(item);
  /* Se o Jaci já descobriu qual conta vê os cadastros, começa por ela. */
  if (completo(extra) && extra.caps && extra.caps.cadastros === true) return extra;
  if (completo(principal) && principal.caps && principal.caps.cadastros === true) return principal;
  if (completo(extra)) return extra;
  return principal;
}

function sissExtraDisponivel() {
  return Boolean(sissExtraLoad());
}

let sissArquivosBaixados = [];
let sissFaltandoAgora = [];
let sissBaixando = false;
let sissAcessosTentados = new Set();
let sissCancelarDownload = false;
let sissCancelarGeracao = 0;
let sissUltimoResultadoCadastros = { arquivos: 0, faltando: [], acessosComFalha: 0, erro: '' };
let sissCadastrosChain = Promise.resolve();

/* Os pedidos de cadastros entram numa fila única: se já houver um download
   em andamento, o próximo espera a vez em vez de ser recusado. */
function sissCadastrosNaFila(executar) {
  const geracao = sissCancelarGeracao;
  const run = sissCadastrosChain.then(
    () => sissCancelarGeracao === geracao ? executar() : { ok: false, cancelado: true },
    () => sissCancelarGeracao === geracao ? executar() : { ok: false, cancelado: true }
  );
  sissCadastrosChain = run.then(() => {}, () => {});
  return run;
}

/* Interrompe a rodada em andamento e descarta o que já veio. Usado quando o
   usuário escolhe começar o Jaci em branco. */
function sissAbortarDownload() {
  sissCancelarDownload = true;
  sissCancelarGeracao += 1;
  if (typeof sissPlanoCancelarGeracao === 'number') sissPlanoCancelarGeracao += 1;
  sissArquivosBaixados = [];
  sissFaltandoAgora = [];
  sissPendingBase = null;
}

/* Alvo da nova tentativa: só o relatório que ficou de fora. */
function sissAlvoFaltante() {
  return sissFaltandoAgora.some(nome => /FICHA DE CADASTRO INDIVIDUAL/i.test(nome))
    ? 'cadastro'
    : 'duplicidades';
}

/* O outro acesso já guardado (principal ou de cadastros), se ainda não foi
   tentado nesta rodada. Evita pedir de novo um cartão que o Jaci já conhece. */
function sissOutroAcessoSalvo(capability = 'cadastros') {
  const candidatos = [];
  if (typeof sissAccessLoad === 'function') candidatos.push(sissAccessLoad());
  candidatos.push(sissExtraLoad());
  const livres = candidatos.filter(acesso =>
    acesso && typeof sissAccessComplete === 'function' && sissAccessComplete(acesso)
    && !sissAcessosTentados.has(acesso.user)
    && !(acesso.caps && acesso.caps[capability] === false));
  if (!livres.length) return null;
  /* Prefere a conta que já mostrou ver esse tipo de relatório. */
  return livres.find(acesso => acesso.caps && acesso.caps[capability] === true) || livres[0];
}

async function sissBaixarDoPec() {
  if (typeof sissNativeAvailable !== 'function' || !sissNativeAvailable()) {
    showModal({
      title: 'Baixar do SissOnline',
      size: 'modal-sm',
      body: `<div class="stack"><div class="note">${icon('info')}<span>O download automático só funciona no Jaci instalado. No navegador de prévia, escolha os arquivos manualmente.</span></div></div>`,
      foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>`
    });
    return;
  }
  const acesso = sissAcessoDoCadastro();
  if (typeof sissAccessComplete !== 'function' || !sissAccessComplete(acesso)) {
    showModal({
      title: 'Falta o acesso ao SissOnline',
      size: 'modal-sm',
      body: `<div class="stack"><div class="note">${icon('lock')}<span>Salve o cartão, a senha e o desafio antes de baixar os cadastros.</span></div></div>`,
      foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>
        <button class="btn btn-primary" data-action="siss-settings" type="button">${icon('settings')}Configurar acesso</button>`
    });
    return;
  }
  sissArquivosBaixados = [];
  sissFaltandoAgora = [];
  sissAcessosTentados = new Set();
  await sissRodarDownload(acesso, 'todos');
}

function sissRodarDownload(acesso, alvo) {
  return sissCadastrosNaFila(() => sissRodarDownloadAgora(acesso, alvo));
}

async function sissRodarDownloadAgora(acesso, alvo) {
  sissCancelarDownload = false;
  sissBaixando = true;
  let baixouOk = false;
  if (typeof jaciJobStart === 'function') jaciJobStart('cadastros', 'Cadastros do SISS');
  if (acesso && acesso.user) sissAcessosTentados.add(acesso.user);
  showModal({
    title: 'Baixando os cadastros do SissOnline',
    subtitle: 'O Jaci abre o SissOnline numa janela própria e não mostra os dados na tela.',
    size: 'modal-sm',
    body: `<div class="stack">
      <p class="small muted" data-siss-progress>Entrando no SissOnline…</p>
      <div data-siss-progress-bar>${progressBar(12, 'green')}</div>
      <p class="tiny muted">Pode levar alguns minutos. Não feche o Jaci.</p>
    </div>`
  });
  let progresso = 12;
  const passo = texto => {
    progresso = Math.min(92, progresso + 7);
    const label = document.querySelector('[data-siss-progress]');
    if (label) label.textContent = texto;
    const barra = document.querySelector('[data-siss-progress-bar] .progress-bar');
    if (barra) barra.style.width = `${progresso}%`;
    if (typeof jaciJobUpdate === 'function') jaciJobUpdate('cadastros', progresso, texto);
  };

  let faltaRelatorio = false;
  try {
    const resposta = await sissNativeCadastros({
      user: acesso.user,
      password: acesso.password,
      challenge: acesso.challenge,
      alvo,
      onStep: passo
    });
    (resposta.arquivos || []).forEach(item => {
      if (!sissArquivosBaixados.some(guardado => guardado.chave === item.chave)) {
        sissArquivosBaixados.push(item);
      }
    });
    sissFaltandoAgora = (resposta.info && resposta.info.faltando) || [];
    if (!sissArquivosBaixados.length) {
      throw new Error('O SissOnline não devolveu nenhum arquivo de cadastro.');
    }
    if (typeof sissReportRememberCadastros === 'function') {
      sissReportRememberCadastros(sissArquivosBaixados);
    }
    if (sissFaltandoAgora.length) {
      faltaRelatorio = true;
    } else {
      await sissAplicarBaixados();
      baixouOk = true;
    }
  } catch (error) {
    const mensagem = String(error && error.message || error);
    diagErro('siss', 'O download dos cadastros falhou', {
      conta: sissMaskUser(acesso && acesso.user),
      erro: mensagem,
      faltando: sissFaltandoAgora.slice(0, 8)
    });
    showModal({
      title: 'Não foi possível baixar os cadastros',
      size: 'modal-md',
      body: `<div class="stack">
        <div class="note">${icon('alert-circle')}<span>${esc(mensagem)}</span></div>
        <p class="small muted">A base atual não foi alterada. Se preferir, baixe os quatro arquivos pelo navegador e importe manualmente.</p>
      </div>`,
      foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>
        <button class="btn btn-primary" data-action="import-siss-base" type="button">${icon('upload')}Escolher arquivos</button>`
    });
  } finally {
    sissBaixando = false;
    if (typeof jaciJobFinish === 'function') {
      jaciJobFinish('cadastros', baixouOk ? 'Cadastros aplicados na base' : 'Download não concluído', baixouOk);
    }
  }
  /* Só tenta o outro acesso depois de liberar a trava: a nova tentativa passa
     pelo mesmo controle de "baixando". */
  if (faltaRelatorio) sissPedirOutroAcesso();
}

/* Rodada silenciosa, para a primeira abertura: tenta os acessos já salvos em
   sequência, sem abrir modal, e aplica a base direto. Devolve o resultado. */
function sissBaixarCadastrosSilencioso(acessoInicial, hooks = {}) {
  return sissCadastrosNaFila(() => sissBaixarCadastrosSilenciosoAgora(acessoInicial, hooks));
}

async function sissBaixarCadastrosSilenciosoAgora(acessoInicial, hooks = {}) {
  let progresso = 8;
  const aviso = texto => {
    progresso = Math.min(92, progresso + 7);
    if (typeof jaciJobUpdate === 'function') jaciJobUpdate('cadastros', progresso, texto);
    if (typeof hooks.onProgress === 'function') hooks.onProgress(progresso);
    if (typeof hooks.onStep === 'function') hooks.onStep(texto);
  };
  const completo = item => item && typeof sissAccessComplete === 'function' && sissAccessComplete(item);
  sissBaixando = true;
  sissCancelarDownload = false;
  sissArquivosBaixados = [];
  sissFaltandoAgora = [];
  sissAcessosTentados = new Set();
  /* Diagnóstico curto da fila de acessos: fica na memória da sessão e ajuda
     a entender por que um relatório não veio sem expor senha nem desafio. */
  const diag = [];
  try { window.__jaciCadDiag = diag; } catch { /* sem janela */ }
  let silenciosoOk = false;
  if (typeof jaciJobStart === 'function') jaciJobStart('cadastros', 'Cadastros do SISS');

  const fila = [];
  const enfileirar = item => {
    if (!completo(item) || sissAcessosTentados.has(item.user)) return;
    if (fila.some(outro => outro.user === item.user)) return;
    fila.push(item);
  };
  /* O acesso usado no login vem primeiro: é ele que corresponde à unidade
     escolhida. O acesso de cadastros entra depois, se faltar relatório. */
  enfileirar(acessoInicial);
  if (typeof sissAccessLoad === 'function') enfileirar(sissAccessLoad());
  enfileirar(sissExtraLoad());

  let ultimoErro = '';
  let faltandoFinal = [];
  let acessosComFalha = 0;
  try {
    while (fila.length) {
      if (sissCancelarDownload) return { ok: false, cancelado: true };
      const acesso = fila.shift();
      sissAcessosTentados.add(acesso.user);
      try {
        aviso('Entrando no SissOnline para baixar os cadastros…');
        const resposta = await sissNativeCadastros({
          user: acesso.user,
          password: acesso.password,
          challenge: acesso.challenge,
          alvo: 'todos',
          onStep: aviso
        });
        (resposta.arquivos || []).forEach(item => {
          if (!sissArquivosBaixados.some(guardado => guardado.chave === item.chave)) {
            sissArquivosBaixados.push(item);
          }
        });
        sissFaltandoAgora = (resposta.info && resposta.info.faltando) || [];
        diag.push({
          conta: String(acesso.user || '').slice(-3),
          vieram: (resposta.arquivos || []).length,
          faltando: sissFaltandoAgora.slice(),
          erro: ''
        });
        if (sissFaltandoAgora.length) faltandoFinal = sissFaltandoAgora.slice();
        if (sissFaltandoAgora.length) {
          diagAviso('siss', 'Um acesso não viu todos os cadastros; tentando o próximo', {
            conta: sissMaskUser(acesso.user),
            arquivos: (resposta.arquivos || []).length,
            faltando: sissFaltandoAgora.slice(0, 8)
          });
          aviso('Este acesso não viu todos os relatórios. Tentando outro acesso…');
          continue;
        }
        if (!sissArquivosBaixados.length) throw new Error('O SissOnline não devolveu nenhum arquivo de cadastro.');
        if (sissCancelarDownload) return { ok: false, cancelado: true };
        const arquivos = sissArquivosBaixados.map(item =>
          new File([item.texto], `${item.chave}.csv`, { type: 'text/csv', lastModified: Date.now() }));
        const built = await sissProcessFilesSilencioso(arquivos, aviso);
        if (!built) return { ok: false, cancelado: true };
        silenciosoOk = true;
        return { ok: true, built, usuario: String((resposta.info && resposta.info.usuario) || '') };
      } catch (error) {
        ultimoErro = String(error && error.message || error);
        acessosComFalha += 1;
        diagAviso('siss', 'Um acesso falhou ao baixar os cadastros', {
          conta: sissMaskUser(acesso.user),
          erro: ultimoErro
        });
        diag.push({
          conta: String(acesso.user || '').slice(-3),
          vieram: 0,
          faltando: [],
          erro: ultimoErro
        });
        if (sissCancelarDownload) return { ok: false, cancelado: true };
      }
    }
  } finally {
    /* Copia antes de limpar: a mensagem mostrada ao usuário precisa dizer
       exatamente quantos arquivos chegaram e o que faltou. */
    var _arquivos = sissArquivosBaixados.length;
    var _faltando = faltandoFinal.slice();
    sissArquivosBaixados = [];
    sissFaltandoAgora = [];
    sissBaixando = false;
    sissUltimoResultadoCadastros = {
      arquivos: _arquivos,
      faltando: _faltando,
      acessosComFalha,
      erro: ultimoErro
    };
    if (typeof jaciJobFinish === 'function') {
      jaciJobFinish('cadastros', silenciosoOk ? 'Cadastros aplicados na base' : 'Download não concluído', silenciosoOk);
    }
  }
  const vistos = sissUltimoResultadoCadastros.arquivos;
  diagErro('siss', 'Nenhum acesso salvou os cadastros completos', {
    tentativas: diag.length,
    arquivos: vistos,
    faltando: sissUltimoResultadoCadastros.faltando.slice(0, 8),
    erro: ultimoErro
  });
  return {
    ok: false,
    error: ultimoErro || 'Nenhum dos acessos salvos mostrou os quatro relatórios.',
    faltando: sissUltimoResultadoCadastros.faltando,
    arquivos: vistos,
    acessosComFalha
  };
}

async function sissAplicarBaixados() {
  const arquivos = sissArquivosBaixados.map(item =>
    new File([item.texto], `${item.chave}.csv`, { type: 'text/csv', lastModified: Date.now() }));
  sissArquivosBaixados = [];
  sissFaltandoAgora = [];
  await sissProcessFiles(arquivos, {
    title: 'Conferindo os cadastros baixados',
    subtitle: `${sissFormatNumber(arquivos.length)} arquivos do SissOnline`
  });
}

/* Um dos relatórios não aparece para este login (a lista do Power BI muda
   conforme o perfil). Antes de pedir outro cartão, tenta o outro acesso já
   guardado; só então mostra o formulário. */
function sissPedirOutroAcesso(motivo = '') {
  const salvo = sissOutroAcessoSalvo();
  if (salvo) {
    sissRodarDownload(salvo, sissAlvoFaltante());
    return;
  }
  const extra = sissExtraLoad();
  const faltando = sissFaltandoAgora.join(', ');
  showModal({
    title: 'Falta um relatório do SissOnline',
    subtitle: 'O mesmo login pode não ver todos os relatórios do Power BI.',
    size: 'modal-md',
    body: `<div class="stack">
      <div class="note">${icon('alert-circle')}<span>Este acesso não mostrou <strong>${esc(faltando)}</strong>. ${esc(motivo)}</span></div>
      <p class="small muted">Entre com outro cartão do SissOnline que veja esse relatório. O Jaci usa este acesso para completar o que faltou.</p>
      <div class="form-grid">
        <label class="field"><span>Usuário SissOnline</span><input class="input" id="siss-extra-user" value="${esc(extra ? extra.user : '')}" autocomplete="off"></label>
        <label class="field"><span>Senha</span><input class="input" id="siss-extra-password" type="password" value="${esc(extra ? extra.password : '')}" autocomplete="off"></label>
        <label class="field span-2"><span>Desafio (16 células)</span><input class="input" id="siss-extra-challenge" value="${esc(extra ? extra.challenge : '')}" maxlength="300" autocomplete="off" spellcheck="false"></label>
      </div>
      <label class="check-item"><input type="checkbox" id="siss-extra-save" checked><span class="check-box">${icon('check')}</span><span><strong>Guardar este acesso de cadastros</strong><span class="tiny muted">Fica só neste computador e é usado primeiro nas próximas atualizações.</span></span></label>
      <p class="tiny muted">${sissFormatNumber(sissArquivosBaixados.length)} arquivo${sissArquivosBaixados.length === 1 ? '' : 's'} já baixado${sissArquivosBaixados.length === 1 ? '' : 's'}.</p>
    </div>`,
    foot: `${extra ? `<button class="btn btn-ghost btn-sm" data-action="siss-esquecer-extra" type="button">${icon('trash')}Esquecer este acesso</button>` : ''}
      <button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>
      <button class="btn btn-primary" data-action="siss-baixar-outro" type="button">${icon('download')}Baixar o que faltou</button>`
  });
}

async function sissBaixarOutroAcesso() {
  const user = (document.getElementById('siss-extra-user') || {}).value || '';
  const password = (document.getElementById('siss-extra-password') || {}).value || '';
  const challenge = sissChallengeSaveValue((document.getElementById('siss-extra-challenge') || {}).value || '');
  const guardar = Boolean((document.getElementById('siss-extra-save') || {}).checked);
  if (!user.trim() || !password || !sissChallengeValid(challenge)) {
    toast('Informe usuário, senha e as 16 células do desafio.');
    return;
  }
  if (guardar) sissExtraSave({ user, password, challenge });
  await sissRodarDownload(
    { user: user.trim(), password, challenge: challenge.trim() },
    sissAlvoFaltante()
  );
}
