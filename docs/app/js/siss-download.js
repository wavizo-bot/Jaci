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
  const lote = typeof sissAcessoLote === 'function' ? sissAcessoLote() : null;
  if (lote && lote.user && lote.password && lote.challenge) return lote;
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

/* Alvo da nova tentativa: só o que ficou de fora (cadastro, duplicidades ou
   os dois quando o acesso não viu nenhum relatório). */
function sissAlvoFaltante() {
  const nomes = (sissFaltandoAgora || []).map(nome => String(nome));
  const necessarias = new Set();
  const nomesConhecidos = typeof SISS_CADASTRO_ARQUIVO_NOMES !== 'undefined' ? SISS_CADASTRO_ARQUIVO_NOMES : {};
  Object.keys(nomesConhecidos).forEach(chave => {
    if (nomes.some(nome => nome === nomesConhecidos[chave] || nome.toLowerCase() === chave)) necessarias.add(chave);
  });
  if (nomes.some(nome => /FICHA DE CADASTRO INDIVIDUAL/i.test(nome))) {
    necessarias.add('cadastro');
    necessarias.add('condicoes');
    necessarias.add('usuario');
  }
  if (nomes.some(nome => /CADASTROS DE USU[ÁA]RIOS DA SA[ÚU]DE/i.test(nome))) necessarias.add('duplicidades');
  if (!necessarias.size) return 'todos';
  return sissAlvoCadastrosPara(necessarias);
}

const SISS_CAD_AQUIVOS = ['cadastro', 'condicoes', 'usuario', 'duplicidades'];

/* Contas disponíveis para cadastros, ordenadas pelo que já provaram ver:
   a conta que dá menos trabalho (vê os dois relatórios) é tentada primeiro. */
function sissContasCadastroList(acessoInicial) {
  /* No lote paralelo existe UMA conta só para todas as abas. */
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
  push(acessoInicial);
  if (typeof sissAccessLoad === 'function') push(sissAccessLoad());
  if (typeof sissAccountRead === 'function') {
    push(sissAccountRead('principal'));
    push(sissAccountRead('apoio'));
  }
  push(sissExtraLoad());
  const score = item => {
    const caps = item && item.caps && typeof item.caps === 'object' ? item.caps : {};
    let total = 0;
    if (caps.cadastros === true) total += 4;
    else if (caps.cadastros === false) total -= 4;
    if (caps.duplicidades === true) total += 4;
    else if (caps.duplicidades === false) total -= 4;
    return total;
  };
  return lista
    .map((item, index) => ({ item, index, score: score(item) }))
    .sort((a, b) => (b.score - a.score) || (a.index - b.index))
    .map(entry => entry.item);
}

async function sissCadastrosPendentesChaves() {
  try {
    if (typeof sissFontesResumo === 'function') {
      const resumo = await sissFontesResumo();
      if (resumo && Array.isArray(resumo.faltando)) return resumo.faltando.slice();
    }
  } catch (error) { /* usa a lista completa */ }
  return SISS_CAD_AQUIVOS.slice();
}

function sissAlvoCadastrosPara(necessarias) {
  const faltaCadastro = necessarias.has('cadastro') || necessarias.has('condicoes') || necessarias.has('usuario');
  const faltaDuplicidades = necessarias.has('duplicidades');
  if (faltaCadastro && faltaDuplicidades) return 'todos';
  if (faltaCadastro) return 'cadastro';
  if (faltaDuplicidades) return 'duplicidades';
  return 'todos';
}

/* Guarda o que cada conta provou ver nos cadastros: evita tentar de novo uma
   conta que já se sabe sem acesso e faz o planejador começar pela conta que
   dá menos trabalho. */
function sissCadastroCapsMarcar(acesso, arquivosResposta, faltandoInfo) {
  if (!acesso || !acesso.user || typeof sissMarkCapability !== 'function') return;
  const chaves = (arquivosResposta || []).map(item => String(item && item.chave || '').toLowerCase());
  const temCadastro = chaves.some(chave => ['cadastro', 'condicoes', 'usuario'].includes(chave));
  const temDuplicidades = chaves.includes('duplicidades');
  /* Baixar não é a mesma coisa que provar que a conta não vê: uma falha
     passageira ou um alvo parcial não podem gravar "sem acesso" e fazer o
     Jaci pular essa conta nas próximas tentativas. Quem marca ausência é
     somente o teste de acesso pela lista do Power BI (sissTestarAcessoAgora). */
  if (temCadastro) sissMarkCapability(acesso.user, 'cadastros', true);
  if (temDuplicidades) sissMarkCapability(acesso.user, 'duplicidades', true);
}

/* Alguma conta salva ainda pode completar o que falta? Contas com a
   capacidade marcada como falsa para todo o tipo pendente não são chamadas. */
function sissHaContaParaCadastros(necessarias) {
  const lote = typeof sissAcessoLote === 'function' ? sissAcessoLote() : null;
  if (lote && lote.user && lote.password && lote.challenge) return true;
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
  /* Contas marcadas "sem acesso" por um teste antigo continuam elegíveis:
     o acesso pode mudar ou o teste pode ter falhado. O download silencioso
     tenta uma vez por rodada e só pula as demais contas marcadas. */
  return lista.length > 0;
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
  sissArquivosBaixados = [];
  sissFaltandoAgora = [];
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
    const arquivosResposta = (resposta && resposta.arquivos) || [];
    const faltandoResposta = (resposta.info && resposta.info.faltando) || [];
    arquivosResposta.forEach(item => {
      if (!sissArquivosBaixados.some(guardado => guardado.chave === item.chave)) {
        sissArquivosBaixados.push(item);
      }
    });
    sissFaltandoAgora = faltandoResposta.slice();
    sissCadastroCapsMarcar(acesso, arquivosResposta, faltandoResposta);
    if (!sissArquivosBaixados.length) {
      throw new Error('O SissOnline não devolveu nenhum arquivo de cadastro.');
    }
    if (typeof sissReportRememberCadastros === 'function') {
      sissReportRememberCadastros(sissArquivosBaixados);
    }
    /* Aplica já o subconjunto que veio, mesmo que falte outro relatório:
       o que chegou não é descartado e o restante é completado depois. */
    const arquivos = sissArquivosBaixados.map(item =>
      new File([item.texto], `${item.chave}.csv`, { type: 'text/csv', lastModified: Date.now() }));
    const built = await sissProcessFilesSilencioso(arquivos, passo);
    if (!built) throw new Error('O download foi interrompido.');
    baixouOk = true;
    let resumo = null;
    try {
      if (typeof sissFontesResumo === 'function') resumo = await sissFontesResumo();
    } catch (error) { /* usa o que o capturador informou */ }
    const faltandoArquivos = resumo && Array.isArray(resumo.faltandoNomes) ? resumo.faltandoNomes : [];
    if (faltandoArquivos.length) {
      sissFaltandoAgora = faltandoArquivos.slice();
      faltaRelatorio = true;
      toast(`Cadastros parciais aplicados. Faltam: ${faltandoArquivos.join(', ')}.`);
    } else {
      sissFaltandoAgora = [];
    }
    if (typeof closeModal === 'function' && document.querySelector('.modal-backdrop')) closeModal();
    if (!faltaRelatorio) toast(`Cadastros aplicados: ${Number(built.meta.total).toLocaleString('pt-BR')} pessoas.`);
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
        <p class="small muted">A base atual não foi alterada. Se preferir, baixe os arquivos pelo navegador e importe manualmente.</p>
      </div>`,
      foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>
        <button class="btn btn-primary" data-action="import-siss-base" type="button">${icon('upload')}Escolher arquivos</button>`
    });
  } finally {
    sissBaixando = false;
    if (typeof jaciJobFinish === 'function') {
      jaciJobFinish('cadastros', baixouOk
        ? (faltaRelatorio ? 'Base parcial aplicada; faltam arquivos de cadastro' : 'Cadastros aplicados na base')
        : 'Download não concluído', baixouOk);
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

  const contas = sissContasCadastroList(acessoInicial);
  /* No lote paralelo existe UMA conta só para todas as abas: trocar de
     cartão no meio derrubaria a sessão compartilhada dos atendimentos e do
     dimensionamento. */
  const loteAtivo = typeof sissAcessoLote === 'function' ? sissAcessoLote() : null;
  if (loteAtivo && loteAtivo.user && loteAtivo.password && loteAtivo.challenge) {
    contas.length = 0;
    contas.push(loteAtivo);
  }
  const necessarias = new Set(hooks && hooks.force ? SISS_CAD_AQUIVOS.slice() : await sissCadastrosPendentesChaves());
  const contaBloqueada = acesso => {
    const capsConta = acesso.caps && typeof acesso.caps === 'object' ? acesso.caps : {};
    const faltaCadAgora = ['cadastro', 'condicoes', 'usuario'].some(chave => necessarias.has(chave));
    const faltaDupAgora = necessarias.has('duplicidades');
    return !(faltaCadAgora && capsConta.cadastros !== false)
      && !(faltaDupAgora && capsConta.duplicidades !== false);
  };
  /* Se todas as contas já foram marcadas sem acesso, ainda tenta uma vez a
     melhor delas: o teste pode ter falhado e o acesso pode ter mudado. */
  let forcarConta = '';
  if (!hooks.force && contas.length && SISS_CAD_AQUIVOS.some(chave => necessarias.has(chave)) && contas.every(contaBloqueada)) {
    forcarConta = contas[0].user;
    diagAviso('siss', 'Todas as contas salvas estavam marcadas sem acesso aos arquivos que faltam; tentando uma vez de novo', {
      conta: sissMaskUser(forcarConta),
      faltando: [...necessarias].slice(0, 8)
    });
  }
  let ultimoErro = '';
  let acessosComFalha = 0;
  let usuario = '';
  let ultimasFaltas = [];
  try {
    while (contas.length) {
      if (sissCancelarDownload) return { ok: false, cancelado: true };
      if (!SISS_CAD_AQUIVOS.some(chave => necessarias.has(chave))) break;
      const acesso = contas.shift();
      sissAcessosTentados.add(acesso.user);
      if (!hooks.force && acesso.user !== forcarConta && contaBloqueada(acesso)) {
        diagAviso('siss', 'Conta já testada sem acesso aos arquivos que faltam; pulando', {
          conta: sissMaskUser(acesso.user)
        });
        continue;
      }
      const alvo = sissAlvoCadastrosPara(necessarias);
      try {
        aviso(`Entrando no SissOnline para baixar os cadastros (${sissMaskUser(acesso.user)})…`);
        const resposta = await sissNativeCadastros({
          user: acesso.user,
          password: acesso.password,
          challenge: acesso.challenge,
          alvo,
          onStep: aviso
        });
        const info = (resposta && resposta.info) || {};
        if (info.usuario) usuario = String(info.usuario || '');
        const arquivosResposta = (resposta && resposta.arquivos) || [];
        let novos = 0;
        arquivosResposta.forEach(item => {
          if (!item || !item.chave) return;
          const chave = String(item.chave).toLowerCase();
          if (SISS_CAD_AQUIVOS.includes(chave)) necessarias.delete(chave);
          const existente = sissArquivosBaixados.findIndex(guardado => guardado.chave === item.chave);
          if (existente < 0) {
            sissArquivosBaixados.push(item);
            novos += 1;
          } else if ((Number(item.linhas) || 0) > (Number(sissArquivosBaixados[existente].linhas) || 0)) {
            sissArquivosBaixados[existente] = item;
            novos += 1;
          }
        });
        const faltandoInfo = Array.isArray(info.faltando) ? info.faltando.slice() : [];
        sissCadastroCapsMarcar(acesso, arquivosResposta, faltandoInfo);
        if (faltandoInfo.length) ultimasFaltas = faltandoInfo;
        diag.push({
          conta: String(acesso.user || '').slice(-3),
          alvo,
          vieram: arquivosResposta.length,
          novos,
          faltando: faltandoInfo.slice(0, 8),
          erro: ''
        });
        if (novos && typeof sissReportRememberCadastros === 'function') {
          sissReportRememberCadastros(arquivosResposta);
        }
        if (novos) {
          const aindaFalta = SISS_CAD_AQUIVOS.some(chave => necessarias.has(chave));
          aviso(`Chegaram ${novos} arquivo${novos === 1 ? '' : 's'} de cadastro.${aindaFalta ? ' Tentando completar o que falta…' : ''}`);
        } else if (faltandoInfo.length) {
          diagAviso('siss', 'Um acesso não trouxe os arquivos de cadastro que faltam; tentando o próximo', {
            conta: sissMaskUser(acesso.user),
            faltando: faltandoInfo.slice(0, 8)
          });
        }
      } catch (error) {
        ultimoErro = String(error && error.message || error);
        acessosComFalha += 1;
        diagAviso('siss', 'Um acesso falhou ao baixar os cadastros', {
          conta: sissMaskUser(acesso.user),
          erro: ultimoErro
        });
        diag.push({
          conta: String(acesso.user || '').slice(-3),
          alvo,
          vieram: 0,
          novos: 0,
          faltando: [],
          erro: ultimoErro
        });
        if (sissCancelarDownload) return { ok: false, cancelado: true };
      }
    }
    if (!sissArquivosBaixados.length) {
      sissFaltandoAgora = ultimasFaltas.slice();
      throw new Error(ultimoErro || 'Nenhum dos acessos salvos devolveu arquivos de cadastro.');
    }
    if (sissCancelarDownload) return { ok: false, cancelado: true };
    const arquivos = sissArquivosBaixados.map(item =>
      new File([item.texto], `${item.chave}.csv`, { type: 'text/csv', lastModified: Date.now() }));
    const built = await sissProcessFilesSilencioso(arquivos, aviso);
    if (!built) return { ok: false, cancelado: true };
    silenciosoOk = true;
    let faltandoNomes = [];
    try {
      if (typeof sissFontesResumo === 'function') {
        const resumo = await sissFontesResumo();
        faltandoNomes = (resumo.faltandoNomes || []).slice();
      }
    } catch (error) { /* usa o que foi reconhecido nos arquivos */ }
    if (!faltandoNomes.length && SISS_CAD_AQUIVOS.some(chave => necessarias.has(chave))) {
      const nomes = typeof SISS_CADASTRO_ARQUIVO_NOMES !== 'undefined' ? SISS_CADASTRO_ARQUIVO_NOMES : {};
      faltandoNomes = SISS_CAD_AQUIVOS.filter(chave => necessarias.has(chave)).map(chave => nomes[chave] || chave);
    }
    sissFaltandoAgora = faltandoNomes.slice();
    const totalArquivos = sissArquivosBaixados.length;
    if (faltandoNomes.length) {
      diagAviso('siss', 'Cadastros aplicados em parte; faltam arquivos', {
        arquivos: totalArquivos,
        faltando: faltandoNomes.slice(0, 8)
      });
    }
    return {
      ok: true,
      built,
      usuario,
      faltando: faltandoNomes.slice(),
      parcial: faltandoNomes.length > 0,
      arquivos: totalArquivos
    };
  } catch (error) {
    ultimoErro = String(error && error.message || error);
    const tentativas = diag.length;
    diagErro('siss', 'Nenhum acesso salvou os cadastros completos', {
      tentativas,
      arquivos: sissArquivosBaixados.length,
      faltando: sissFaltandoAgora.slice(0, 8),
      erro: ultimoErro
    });
    return {
      ok: false,
      error: ultimoErro || 'Nenhum dos acessos salvos mostrou os arquivos de cadastro.',
      faltando: sissFaltandoAgora.slice(),
      arquivos: sissArquivosBaixados.length,
      acessosComFalha
    };
  } finally {
    /* Guarda o que veio antes de limpar: a UI e o pedido de outro acesso
       precisam saber quantos arquivos chegaram e o que faltou. */
    const _arquivos = sissArquivosBaixados.slice();
    const _faltando = sissFaltandoAgora.slice();
    sissArquivosBaixados = [];
    sissFaltandoAgora = [];
    sissBaixando = false;
    sissUltimoResultadoCadastros = {
      arquivos: _arquivos.length,
      faltando: _faltando,
      acessosComFalha,
      erro: ultimoErro
    };
    if (typeof jaciJobFinish === 'function') {
      jaciJobFinish('cadastros', silenciosoOk ? 'Cadastros aplicados na base' : 'Download não concluído', silenciosoOk);
    }
  }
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
  /* Trocar de cartão no meio do lote derrubaria a sessão das outras abas. */
  if (typeof sissEmLoteSessao === 'function' && sissEmLoteSessao()) return;
  const salvo = sissOutroAcessoSalvo();
  if (salvo) {
    sissRodarDownload(salvo, sissAlvoFaltante());
    return;
  }
  const extra = sissExtraLoad();
  const faltando = sissFaltandoAgora.map(nome => String(nome)).join(', ');
  showModal({
    title: 'Faltam arquivos de cadastro do SissOnline',
    subtitle: 'O mesmo login pode não ver todos os relatórios do Power BI.',
    size: 'modal-md',
    body: `<div class="stack">
      <div class="note">${icon('alert-circle')}<span>Este acesso não trouxe <strong>${esc(faltando || 'todos os arquivos')}</strong>. ${esc(motivo)} O que já chegou foi aplicado à base.</span></div>
      <p class="small muted">Entre com outro cartão do SissOnline que veja esse relatório. O Jaci usa este acesso para completar o que faltou, sem refazer o que já veio.</p>
      <div class="form-grid">
        <label class="field"><span>Usuário SissOnline</span><input class="input" id="siss-extra-user" value="${esc(extra ? extra.user : '')}" autocomplete="off"></label>
        <label class="field"><span>Senha</span><input class="input" id="siss-extra-password" type="password" value="${esc(extra ? extra.password : '')}" autocomplete="off"></label>
        <label class="field span-2"><span>Desafio (16 células)</span><input class="input" id="siss-extra-challenge" value="${esc(extra ? extra.challenge : '')}" maxlength="300" autocomplete="off" spellcheck="false"></label>
      </div>
      <label class="check-item"><input type="checkbox" id="siss-extra-save" checked><span class="check-box">${icon('check')}</span><span><strong>Guardar este acesso de cadastros</strong><span class="tiny muted">Fica só neste computador e é usado primeiro nas próximas atualizações.</span></span></label>
      <p class="tiny muted">${sissFormatNumber(sissArquivosBaixados.length)} arquivo${sissArquivosBaixados.length === 1 ? '' : 's'} já baixado${sissArquivosBaixados.length === 1 ? '' : 's'}${sissArquivosBaixados.length ? ' e aplicado' + (sissArquivosBaixados.length === 1 ? '' : 's') + ' à base' : ''}.</p>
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
