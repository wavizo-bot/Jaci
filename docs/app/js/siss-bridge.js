'use strict';

/* ============================================================
   Ponte com o SissOnline (versão instalada)
   ============================================================
   O host WebView2 expõe `window.chrome.webview.hostObjects.jaciSiss`.
   Ele chama o capturador do Acompanhamento de Consultas (JaciSiss.dll),
   que faz o login por cartão + senha + desafio e exporta a agenda do PEC.
   Aqui o texto capturado é convertido em profissionais e compromissos,
   reaproveitando a mesma descoberta de ±30 dias / 730 dias.
   ============================================================ */

function sissNativeHost() {
  try {
    return window.chrome && window.chrome.webview && window.chrome.webview.hostObjects
      ? window.chrome.webview.hostObjects.jaciSiss
      : null;
  } catch {
    return null;
  }
}

function sissNativeAvailable() {
  return Boolean(sissNativeHost());
}

/* ---------------- acesso salvo ----------------
   Mesmo comportamento do Acompanhamento de Consultas: o cartão, a senha e
   o desafio ficam neste computador (localStorage) para a busca automática
   do dia. Não saem do computador e podem ser apagados em "Apagar acesso
   salvo". O desafio é o mapa fixo de 16 células do cartão, não um código
   de uso único. */
const SISS_ACCESS_KEY = 'jaci-siss-acesso';

function sissAccessLoad() {
  try {
    const saved = JSON.parse(localStorage.getItem(SISS_ACCESS_KEY) || 'null');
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

function sissAccessSave(values = {}) {
  const current = sissAccessLoad() || { user: '', password: '', challenge: '' };
  const next = {
    user: values.user !== undefined ? String(values.user || '').trim() : current.user,
    password: values.password !== undefined ? String(values.password || '') : current.password,
    challenge: values.challenge !== undefined ? sissChallengeSaveValue(values.challenge) : current.challenge,
    caps: values.caps !== undefined ? values.caps : (current.caps || {}),
    updatedAt: new Date().toISOString()
  };
  try { localStorage.setItem(SISS_ACCESS_KEY, JSON.stringify(next)); } catch { /* sem espaço? segue sem salvar */ }
  return next;
}

function sissAccessClear() {
  try { localStorage.removeItem(SISS_ACCESS_KEY); } catch { /* nada a fazer */ }
}

/* ---------------- duas contas do SissOnline ----------------
   O Jaci aceita no máximo duas contas: a principal (usada no login do dia) e
   uma de apoio, para quando a principal não vê todos os relatórios. O que cada
   conta já conseguiu acessar fica guardado em `caps` para o Jaci não repetir
   uma busca que aquela conta não vai encontrar. */
const SISS_ACCOUNT_SLOTS = { principal: SISS_ACCESS_KEY, apoio: 'jaci-siss-cadastros-acesso' };
const SISS_CAPABILITY_LABELS = {
  agenda: 'Agenda',
  atendimentos: 'Atendimentos',
  cadastros: 'Cadastros',
  duplicidades: 'Duplicidades',
  procedimentos: 'Procedimentos',
  relatorios: 'Relatórios'
};

function sissAccountRead(slot) {
  try {
    const saved = JSON.parse(localStorage.getItem(SISS_ACCOUNT_SLOTS[slot] || '') || 'null');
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

function sissAccountWrite(slot, values = {}) {
  const key = SISS_ACCOUNT_SLOTS[slot] || SISS_ACCOUNT_SLOTS.principal;
  const current = sissAccountRead(slot) || {};
  const next = {
    user: values.user !== undefined ? String(values.user || '').trim() : String(current.user || ''),
    password: values.password !== undefined ? String(values.password || '') : String(current.password || ''),
    challenge: values.challenge !== undefined ? sissChallengeSaveValue(values.challenge) : String(current.challenge || ''),
    caps: values.caps !== undefined ? values.caps : (current.caps || {}),
    updatedAt: new Date().toISOString()
  };
  try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* segue sem salvar */ }
  return next;
}

function sissAccountRemove(slot) {
  try { localStorage.removeItem(SISS_ACCOUNT_SLOTS[slot] || ''); } catch { /* nada a fazer */ }
  /* Sem principal, a conta de apoio assume o lugar dela. */
  if (slot === 'principal') {
    const apoio = sissAccountRead('apoio');
    if (apoio && apoio.user) {
      sissAccountWrite('principal', apoio);
      sissAccountRemove('apoio');
    }
  }
}

function sissAccounts() {
  const list = [];
  const vistos = new Set();
  ['principal', 'apoio'].forEach(slot => {
    const account = sissAccountRead(slot);
    if (!account || !account.user || vistos.has(account.user)) return;
    vistos.add(account.user);
    list.push(Object.assign({ slot, role: slot === 'principal' ? 'Principal' : 'Apoio' }, account));
  });
  return list;
}

function sissMarkCapability(user, capability, ok, extra = null) {
  if (!user || !capability) return;
  ['principal', 'apoio'].forEach(slot => {
    const account = sissAccountRead(slot);
    if (!account || account.user !== String(user)) return;
    const caps = Object.assign({}, account.caps || {});
    /* Mapas por código/arquivo são cumulativos: uma etapa histórica lê só
       cinco códigos e não pode apagar o que as etapas da agenda provaram. */
    if (extra && typeof extra === 'object') {
      Object.keys(extra).forEach(chave => {
        const valor = extra[chave];
        if (valor && typeof valor === 'object' && !Array.isArray(valor)) {
          caps[chave] = Object.assign({}, caps[chave] || {}, valor);
        } else {
          caps[chave] = valor;
        }
      });
    }
    caps[capability] = Boolean(ok);
    sissAccountWrite(slot, { caps });
  });
}

function sissCapsAtendimentoCodigos(caps) {
  const map = caps && caps.atendimentosCodigos;
  return map && typeof map === 'object' ? map : {};
}

function sissMaskUser(user) {
  const text = String(user || '');
  if (!text) return 'conta sem número';
  return text.length <= 4 ? '••••' : `••••${text.slice(-3)}`;
}

function sissCapabilitiesLabel(caps) {
  const known = [];
  const denied = [];
  const codigos = sissCapsAtendimentoCodigos(caps);
  const totalCodigos = Object.keys(codigos).length;
  const codigosOk = Object.keys(codigos).filter(code => codigos[code] === true);
  if (caps && caps.agenda === true) known.push('Agenda');
  else if (caps && caps.agenda === false) denied.push('Agenda');
  if (caps && caps.atendimentos === true) {
    known.push(totalCodigos ? `Atendimentos ${codigosOk.length}/${totalCodigos}` : 'Atendimentos');
  } else if (caps && caps.atendimentos === false) {
    denied.push('Atendimentos');
  }
  if (caps && caps.cadastros === true) known.push('Cadastros');
  else if (caps && caps.cadastros === false) denied.push('Cadastros');
  if (caps && caps.duplicidades === true) known.push('Duplicidades');
  else if (caps && caps.duplicidades === false) denied.push('Duplicidades');
  if (caps && caps.procedimentos === true) known.push('Procedimentos');
  else if (caps && caps.procedimentos === false) denied.push('Procedimentos');
  const negados = Object.keys(codigos).filter(code => codigos[code] === false);
  const semTeste = Object.keys(codigos).filter(code => codigos[code] !== true && codigos[code] !== false);
  const parts = [];
  if (known.length) parts.push(known.join(' · '));
  if (denied.length) parts.push(`sem ${denied.join(', ')}`);
  /* Quando a conta lê alguns relatórios, diz quais ficaram de fora pelo
     nome do relatório — antes o "sem PC0005" se misturava com as áreas. */
  if (negados.length && codigosOk.length) parts.push(`sem os relatórios ${negados.join(', ')}`);
  if (semTeste.length) parts.push(`não testados: ${semTeste.join(', ')}`);
  if (!parts.length) return 'Ainda não usada';
  return parts.join(' • ');
}

function sissAccountChipsHtml() {
  const accounts = sissAccounts();
  if (!accounts.length) return '';
  const temApoio = accounts.some(account => account.slot === 'apoio');
  return `<div class="siss-account-row">
    ${accounts.map(account => `<span class="siss-account-chip ${account.slot === 'principal' ? 'is-main' : 'is-support'}" data-action="siss-account-edit" data-slot="${account.slot}" role="button" tabindex="0" title="${esc(sissCapabilitiesLabel(account.caps))}">
      <span class="siss-account-role">${esc(account.role)}</span>
      <span class="siss-account-user">••••••</span>
      <span class="siss-account-caps">${esc(sissCapabilitiesLabel(account.caps))}</span>
      <span class="siss-account-x" data-action="siss-account-remove" data-slot="${account.slot}" title="Apagar a conta ${esc(account.role)}">×</span>
    </span>`).join('')}
    ${accounts.length < 2 ? `<button class="btn btn-ghost btn-sm" data-action="siss-add-account" type="button">${icon('plus')}Adicionar conta de apoio</button>` : ''}
    <span class="siss-account-test">
      <button class="btn btn-ghost btn-sm" data-action="siss-test-access" data-slot="principal" type="button" title="Entra de verdade no SissOnline e confere o que esta conta alcança">${icon('refresh')}Testar principal</button>
      ${temApoio ? `<button class="btn btn-ghost btn-sm" data-action="siss-test-access" data-slot="apoio" type="button" title="Entra de verdade no SissOnline e confere o que a conta de apoio alcança">${icon('refresh')}Testar apoio</button>` : ''}
    </span>
  </div>`;
}

/* O desafio do cartão é sensível a maiúsculas/minúsculas e pode ter
   símbolos. Só o formato compacto perde os espaços usados para separar os
   grupos; o formato por célula (1:A=X, 1:B=…) é guardado como digitado. */
function sissChallengeSaveValue(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  if (text.indexOf('=') >= 0) return text;
  return text.replace(/\s+/g, '').slice(0, 16);
}
function sissChallengeValid(value) {
  const text = String(value || '').trim();
  if (!text) return false;
  if (text.indexOf('=') >= 0) {
    return (text.match(/[1-4]\s*:\s*[A-Da-d]\s*=/g) || []).length >= 16;
  }
  return text.replace(/\s+/g, '').length === 16;
}

function sissAccessComplete(access = sissAccessLoad()) {
  if (!access || !access.user || !access.password || !access.challenge) return false;
  return sissChallengeValid(access.challenge);
}

/* Primeira abertura do dia: se "Manter atualizado" está ligado e o acesso
   está salvo, busca a agenda de novo antes da verificação diária. */
async function sissAutoRefresh({ force = false } = {}) {
  if (!sissNativeAvailable()) return { ok: false, reason: 'sem-ponte' };
  if (!force && typeof jaciModoSissAtivo === 'function' && !jaciModoSissAtivo()) return { ok: false, reason: 'modo-sem-siss' };
  if (!force && !(state.settings && state.settings.sissAutoRefresh)) return { ok: false, reason: 'desligado' };
  const access = sissAccessLoad();
  if (!sissAccessComplete(access)) return { ok: false, reason: 'sem-acesso' };
  const today = typeof TODAY !== 'undefined' ? TODAY : new Date().toISOString().slice(0, 10);
  if (!force && state.settings.sissAutoRefreshDate === today) return { ok: false, reason: 'hoje' };
  if (state.sissAutoRefreshing) return { ok: false, reason: 'ocupado' };

  state.sissAutoRefreshing = true;
  try {
    const from = sissDiscoveryAddDays(today, -SISS_ACTIVE_DAYS_BEFORE);
    const to = sissDiscoveryAddDays(today, SISS_ACTIVE_DAYS_AFTER);
    const toBr = iso => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
    const capture = await sissNativeCapture({
      user: access.user,
      password: access.password,
      challenge: access.challenge,
      from: toBr(from),
      to: toBr(to)
    });
    const applied = await applySissCapture(capture.text, { referenceDate: today });
    if (!applied.ok) return { ok: false, reason: 'vazio', error: applied.error };
    state.agendaSissPreview = true;
    state.integrations.siss.lastSync = stampNow();
    state.integrations.siss.status = 'connected';
    state.integrations.siss.lastSource = 'SissOnline';
    state.settings.sissAutoRefreshDate = today;
    if (typeof sissReportRemember === 'function') {
      sissReportRemember('AG0005', { from, to, registros: applied.events });
    }
    state.sissDailyCheck = sissDailyCheck(true);
    savePrefs();
    if (typeof render === 'function' && state.page === 'agenda') render(true);
    return { ok: true, events: applied.events, stored: applied.stored, active: applied.active };
  } catch (error) {
    return { ok: false, reason: 'erro', error: String(error && error.message || error) };
  } finally {
    state.sissAutoRefreshing = false;
  }
}

/* Leituras do SissOnline com concorrência controlada.

   A conta única aceita várias abas na MESMA sessão (login feito uma vez,
   janela keeper viva). Começamos com 2 abas e subimos até 4 conforme a
   máquina; se a sessão cair (SESSAO_INVALIDA) o Jaci passa a rodar uma
   leitura por vez e refaz o login automaticamente. */
let sissFilaAtiva = 0;
let sissFilaPendentes = 0;
const sissFilaEspera = [];
let sissAbasSiss = 4;
let sissModoSessaoSequencial = false;
let sissFalhaSessaoCadeia = Promise.resolve();
let sissSequenciaJob = 0;
let sissContaSessaoChave = '';
let sissAcessoLoteAtivo = null;
let sissLoteSessaoRefs = 0;
let sissOperacoesHostAtivas = 0;

function sissAcessoLote() {
  return sissAcessoLoteAtivo;
}

function sissProximoJob(base) {
  sissSequenciaJob += 1;
  return `${String(base || 'job').replace(/[^a-z0-9-]/gi, '')}-${Date.now().toString(36)}-${sissSequenciaJob}`;
}

function sissConcorrenciaSiss() {
  if (sissModoSessaoSequencial) return 1;
  let n = Number(sissAbasSiss) || 4;
  if (n < 1) n = 1;
  let teto = 4;
  try {
    const nucleos = Number(navigator && navigator.hardwareConcurrency) || 4;
    const memoria = Number(navigator && navigator.deviceMemory) || 8;
    if (nucleos <= 2 || memoria <= 4) teto = 2;
  } catch { /* sem navigator? segue com 4 */ }
  return Math.min(n, teto);
}

function sissAumentarConcorrenciaSiss() {
  sissAbasSiss = 4;
  if (typeof sissBombearFilaSiss === 'function') sissBombearFilaSiss();
}

function sissReduzirConcorrenciaSiss() {
  const atual = sissConcorrenciaSiss();
  sissAbasSiss = Math.max(1, atual - 1);
}

function sissErroSessaoInvalida(error) {
  const texto = String(error && error.message || error || '');
  if (/Outra conta do SISS/i.test(texto)) return false;
  return /SESSAO_INVALIDA/i.test(texto);
}

function sissErroOutraConta(error) {
  return /Outra conta do SISS/i.test(String(error && error.message || error || ''));
}

function sissErroMemoriaSiss(error) {
  return /mem[oó]ria|out of memory|WebView2|abrir a janela do SISS|janela do SISS fechou|perfil em 30s/i
    .test(String(error && error.message || error || ''));
}

function sissChaveConta(user, password) {
  return `${String(user || '')}\n${String(password || '')}`;
}

function sissMarcarContaSessao(user, password) {
  const chave = sissChaveConta(user, password);
  /* Com o lote ativo a sessão compartilhada é da conta única: uma chamada
     avulsa de outro cartão falha no host e não pode sobrescrever a chave. */
  if (sissAcessoLoteAtivo && sissAcessoLoteAtivo.user) {
    const chaveLote = sissChaveConta(sissAcessoLoteAtivo.user, sissAcessoLoteAtivo.password);
    if (chave !== chaveLote) return;
  }
  sissContaSessaoChave = chave;
}

function sissAcessoPontuacao(access) {
  if (!access || typeof access !== 'object') return -9999;
  const caps = access.caps && typeof access.caps === 'object' ? access.caps : {};
  let total = 0;
  ['agenda', 'atendimentos', 'cadastros', 'duplicidades', 'procedimentos', 'tempoAmb', 'admissoes']
    .forEach(chave => {
      if (caps[chave] === true) total += 2;
      else if (caps[chave] === false) total -= 2;
    });
  const codigos = caps.atendimentosCodigos && typeof caps.atendimentosCodigos === 'object'
    ? caps.atendimentosCodigos
    : {};
  Object.keys(codigos).forEach(codigo => {
    if (codigos[codigo] === true) total += 1;
    else if (codigos[codigo] === false) total -= 1;
  });
  return total;
}

/* Escolhe UMA conta para o lote inteiro: a de maior acesso comprovado.
   Assim as abas nunca alternam de cartão no meio do download. */
function sissEscolherContaUnica(preferida) {
  const lista = [];
  const vistos = new Set();
  const push = item => {
    if (!item || !item.user || !item.password || !item.challenge) return;
    if (typeof sissAccessComplete === 'function' && !sissAccessComplete(item)) return;
    const chave = sissChaveConta(item.user, item.password);
    if (vistos.has(chave)) return;
    vistos.add(chave);
    lista.push(item);
  };
  push(preferida);
  if (typeof sissAccessLoad === 'function') push(sissAccessLoad());
  if (typeof sissAccountRead === 'function') {
    push(sissAccountRead('principal'));
    push(sissAccountRead('apoio'));
  }
  if (typeof sissExtraLoad === 'function') push(sissExtraLoad());
  if (!lista.length) return preferida || null;
  return lista
    .map((item, index) => ({ item, index, score: sissAcessoPontuacao(item) }))
    .sort((a, b) => (b.score - a.score) || (a.index - b.index))[0].item;
}

async function sissPrepararContaSessao(acesso) {
  if (!acesso || !acesso.user) return;
  const chave = sissChaveConta(acesso.user, acesso.password);
  const filaVazia = sissFilaPendentes === 0;
  /* Troca de conta só pode acontecer ANTES de o lote começar. Se a sessão
     viva for de outro cartão, fecha para a nova conta entrar limpa. */
  if (sissContaSessaoChave !== chave) {
    const host = sissNativeHost();
    if (host && typeof host.EncerrarSessaoSiss === 'function') {
      try { await host.EncerrarSessaoSiss(); } catch { /* segue */ }
    }
    sissContaSessaoChave = chave;
  }
  if (filaVazia) {
    sissModoSessaoSequencial = false;
    sissAbasSiss = 4;
  }
}

/* Um lote que baixa vários relatórios ao mesmo tempo fixa UMA conta:
   todas as tarefas do lote (cadastros, atendimentos, dimensionamento e
   Power BI) usam esse mesmo cartão, na mesma sessão WebView2. Assim as
   abas nunca disputam cookies de contas diferentes. */
async function sissIniciarLoteSessao(preferida) {
  /* Um lote já ativo nunca é trocado no meio: derrubaria a sessão das abas
     que estão baixando. Cada pedido aninhado só soma uma referência. */
  if (sissAcessoLoteAtivo && sissAcessoLoteAtivo.user) {
    sissLoteSessaoRefs += 1;
    return sissAcessoLoteAtivo;
  }
  const conta = sissEscolherContaUnica(preferida) || preferida || null;
  if (!conta || !conta.user) return null;
  sissAcessoLoteAtivo = conta;
  sissLoteSessaoRefs = 1;
  await sissPrepararContaSessao(conta);
  return conta;
}
function sissFinalizarLoteSessao() {
  sissLoteSessaoRefs = Math.max(0, sissLoteSessaoRefs - 1);
  if (sissLoteSessaoRefs > 0) return;
  sissAcessoLoteAtivo = null;
}
function sissEmLoteSessao() {
  return Boolean(sissAcessoLoteAtivo && sissAcessoLoteAtivo.user);
}
function sissAcessoLoteOuSalvo(acesso) {
  if (sissAcessoLoteAtivo && sissAcessoLoteAtivo.user) return sissAcessoLoteAtivo;
  if (acesso && acesso.user) return acesso;
  return typeof sissAccessLoad === 'function' ? sissAccessLoad() : null;
}

function sissBombearFilaSiss() {
  const limite = sissConcorrenciaSiss();
  while (sissFilaEspera.length && sissFilaAtiva < limite) {
    const iniciar = sissFilaEspera.shift();
    iniciar();
  }
}

/* Repete uma vez com login novo, em série, quando a sessão compartilhada
   expirou durante a leitura. */
function sissRetrySessao(executar) {
  sissModoSessaoSequencial = true;
  let libera;
  const vez = new Promise(resolve => { libera = resolve; });
  const anterior = sissFalhaSessaoCadeia;
  sissFalhaSessaoCadeia = anterior.then(() => vez);
  return anterior.then(async () => {
    try {
      await new Promise(resolve => setTimeout(resolve, 1200));
      return await (typeof executar === 'function' ? executar() : executar);
    } finally {
      libera();
    }
  });
}

/* Fecha a sessão viva para a próxima leitura começar com outra conta. Só é
   usado fora do lote e espera as outras operações da conta anterior
   terminarem, para não derrubar uma leitura legítima em andamento. */
async function sissFecharSessaoParaOutraConta() {
  if (sissEmLoteSessao()) return false;
  const host = sissNativeHost();
  if (!host || typeof host.EncerrarSessaoSiss !== 'function') return false;
  const limite = Date.now() + 90000;
  while (sissOperacoesHostAtivas > 0 && Date.now() < limite && !sissEmLoteSessao()) {
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  if (sissOperacoesHostAtivas > 0 || sissEmLoteSessao()) return false;
  try { await host.EncerrarSessaoSiss(); } catch { /* segue */ }
  sissContaSessaoChave = '';
  return true;
}

async function sissExecutarTarefaSessao(executar, tentativa = 0) {
  sissOperacoesHostAtivas += 1;
  let valor;
  let erro = null;
  let falhou = false;
  try {
    valor = await executar();
  } catch (error) {
    falhou = true;
    erro = error;
  } finally {
    sissOperacoesHostAtivas = Math.max(0, sissOperacoesHostAtivas - 1);
  }
  if (!falhou) return valor;
  const error = erro;
  if (tentativa === 0 && sissErroSessaoInvalida(error)) {
    sissModoSessaoSequencial = true;
    const host = sissNativeHost();
    if (host && typeof host.EncerrarSessaoSiss === 'function') {
      try { await host.EncerrarSessaoSiss(); } catch { /* segue */ }
    }
    sissContaSessaoChave = '';
    return sissRetrySessao(() => sissExecutarTarefaSessao(executar, 1));
  }
  /* Fora do lote, uma troca sequencial de conta (principal -> apoio) fecha
     a sessão antiga e repete a leitura com a conta pedida. Dentro do lote a
     conta é única e a chamada de outro cartão deve falhar. */
  if (tentativa === 0 && !sissEmLoteSessao() && sissErroOutraConta(error)) {
    sissModoSessaoSequencial = true;
    return sissRetrySessao(async () => {
      const liberou = await sissFecharSessaoParaOutraConta();
      if (!liberou) throw error;
      return sissExecutarTarefaSessao(executar, 1);
    });
  }
  if (tentativa === 0 && !sissErroOutraConta(error) && sissErroMemoriaSiss(error)) {
    /* Uma aba caiu por falta de recurso: reduz a concorrência e tenta
       de novo em série, sem desistir da leitura. */
    sissReduzirConcorrenciaSiss();
    sissModoSessaoSequencial = true;
    let libera;
    const vez = new Promise(resolve => { libera = resolve; });
    const anterior = sissFalhaSessaoCadeia;
    sissFalhaSessaoCadeia = anterior.then(() => vez);
    return anterior.then(async () => {
      try {
        await new Promise(resolve => setTimeout(resolve, 600));
        return await sissExecutarTarefaSessao(executar, 1);
      } finally {
        libera();
      }
    });
  }
  throw error;
}

function sissFilaSissAtiva() {
  return sissFilaPendentes > 0;
}
function sissNaFilaSiss(executar) {
  sissFilaPendentes += 1;
  return new Promise((resolve, reject) => {
    const iniciar = () => {
      sissFilaAtiva += 1;
      Promise.resolve()
        .then(() => sissExecutarTarefaSessao(executar, 0))
        .then(
          valor => {
            sissFilaAtiva = Math.max(0, sissFilaAtiva - 1);
            sissFilaPendentes = Math.max(0, sissFilaPendentes - 1);
            sissBombearFilaSiss();
            resolve(valor);
          },
          erro => {
            sissFilaAtiva = Math.max(0, sissFilaAtiva - 1);
            sissFilaPendentes = Math.max(0, sissFilaPendentes - 1);
            sissBombearFilaSiss();
            reject(erro);
          }
        );
    };
    sissFilaEspera.push(iniciar);
    sissBombearFilaSiss();
  });
}
async function sissNativeCapture(options = {}) {
  return sissNaFilaSiss(() => sissNativeCaptureNow(options));
}
/* Executa a captura com as mesmas credenciais que o usuário já usa no
   Acompanhamento de Consultas. As credenciais ficam salvas só neste
   computador (acima) e são usadas apenas na busca. */
async function sissNativeCaptureNow({ user, password, challenge, from, to, onStep, jobKey } = {}) {
  const host = sissNativeHost();
  if (!host) throw new Error('Esta versão não tem a ponte nativa do SissOnline.');
  if (!from || !to) throw new Error('Informe o período da captura.');
  const operacao = diagOp('siss', 'Captura da agenda do SissOnline', {
    periodo: `${sissDataBr(from)} a ${sissDataBr(to)}`,
    conta: sissMaskUser(user)
  });

  if (typeof onStep === 'function') onStep('Entrando no SissOnline…');
  const dataBr = valor => /^\d{4}-\d{2}-\d{2}$/.test(String(valor || '')) ? sissDataBr(valor) : valor;
  const usaJob = typeof host.StartAgendaJob === 'function';
  const chave = usaJob ? (jobKey || sissProximoJob('agenda')) : '';
  const iniciar = () => usaJob
    ? host.StartAgendaJob(chave, user, password, challenge, dataBr(from), dataBr(to))
    : host.Start(user, password, challenge, dataBr(from), dataBr(to));
  const estadoDe = () => usaJob ? host.JobState(chave) : host.CaptureState();
  const infoDe = () => usaJob ? host.JobInfo(chave) : host.CaptureInfo();
  const textoDe = (inicio, tamanho) => usaJob
    ? host.JobText(chave, inicio, tamanho)
    : host.CaptureText(inicio, tamanho);
  try {
    let started = String(await iniciar());
    /* No host antigo a janela é única: espera a leitura anterior terminar. */
    const startDeadline = Date.now() + 10 * 60 * 1000;
    let avisouFila = false;
    while (started === 'ocupado' && Date.now() < startDeadline) {
      if (!avisouFila) {
        avisouFila = true;
        operacao.etapa('a janela do SISS estava ocupada; a captura entrou na fila');
      }
      if (typeof onStep === 'function') onStep('Outra leitura do SISS está em andamento. Esta busca entrou na fila…');
      await new Promise(resolve => setTimeout(resolve, 2500));
      started = String(await iniciar());
    }
    if (started === 'ocupado') {
      const erro = new Error('A fila do SISS não liberou. Tente de novo em instantes.');
      operacao.falhou(erro);
      throw erro;
    }
    const deadline = Date.now() + 6 * 60 * 1000;
    let state = 'running';
    while (Date.now() < deadline) {
      state = String(await estadoDe());
      if (state === 'done' || state === 'erro') break;
      if (typeof onStep === 'function') onStep('Lendo a agenda do SISS…');
      await new Promise(resolve => setTimeout(resolve, 1200));
    }
    if (state !== 'done') {
      let detail = '';
      try {
        const infoErro = JSON.parse(String(await infoDe()));
        detail = infoErro && infoErro.erro ? String(infoErro.erro) : '';
      } catch { /* sem detalhe */ }
      const erro = new Error(detail || (state === 'erro'
        ? 'O SissOnline recusou a captura da agenda.'
        : 'A captura do SissOnline não terminou. Tente de novo.'));
      operacao.falhou(erro, { estado: state });
      throw erro;
    }
    sissMarcarContaSessao(user, password);

    const info = JSON.parse(String(await infoDe()));
    const total = Number(info.chars) || 0;
    let text = '';
    const step = 200000;
    for (let offset = 0; offset < total; offset += step) {
      text += String(await textoDe(offset, step));
    }
    operacao.ok(`${total.toLocaleString('pt-BR')} caracteres`, {
      caracteres: total,
      linhas: Number(info.linhas) || undefined
    });
    return { info, text };
  } finally {
    if (usaJob && typeof host.ReleaseJob === 'function') {
      try { await host.ReleaseJob(chave); } catch { /* nada a fazer */ }
    }
  }
}

/* Captura a agenda com o acesso informado. Se o SissOnline aceitar a senha
   mas não abrir a Emissão de Relatórios (conta de cadastros, por exemplo),
   tenta o outro acesso já salvo — a agenda precisa de um usuário com
   relatórios, que pode ser diferente do login da unidade. Devolve também
   qual acesso funcionou. */
async function sissCapturarAgenda({ user, password, challenge, from, to, onStep } = {}) {
  const falhaDeAgenda = detail => /AG0005|Relatorios|reportviewer|tela vazia|página inicial/i.test(String(detail || ''));
  const aviso = mensagem => {
    if (typeof jaciJobUpdate === 'function') jaciJobUpdate('agenda', undefined, mensagem);
    if (typeof onStep === 'function') onStep(mensagem);
  };
  if (typeof jaciJobStart === 'function') jaciJobStart('agenda', 'Agenda do SISS');
  try {
    const capture = await sissNativeCapture({ user, password, challenge, from, to, onStep: aviso });
    if (typeof sissMarkCapability === 'function') sissMarkCapability(user, 'agenda', true);
    if (typeof jaciJobFinish === 'function') jaciJobFinish('agenda', 'Agenda recebida', true);
    return { capture, acesso: { user, password, challenge }, tentouOutro: false };
  } catch (error) {
    if (!falhaDeAgenda(error && error.message)) {
      if (typeof jaciJobFinish === 'function') jaciJobFinish('agenda', error && error.message, false);
      throw error;
    }
    if (typeof sissMarkCapability === 'function') sissMarkCapability(user, 'agenda', false);
    if (typeof sissEmLoteSessao === 'function' && sissEmLoteSessao()) {
      /* No lote paralelo a conta Ǹ uma s��: trocar de cartǜo agora
         derrubaria a sessǜo das abas que jǭ estǜo baixando. */
      if (typeof jaciJobFinish === 'function') jaciJobFinish('agenda', error && error.message, false);
      throw error;
    }
    const salvo = typeof sissAccessLoad === 'function' ? sissAccessLoad() : null;
    if (!salvo || salvo.user === user || typeof sissAccessComplete !== 'function' || !sissAccessComplete(salvo)) {
      if (typeof jaciJobFinish === 'function') jaciJobFinish('agenda', error && error.message, false);
      throw error;
    }
    diagAviso('siss', 'A agenda não abriu com a conta principal; tentando o acesso já salvo', {
      erro: jaciDiagMensagemErro(error),
      contaPrincipal: sissMaskUser(user),
      contaApoio: sissMaskUser(salvo.user)
    });
    if (typeof onStep === 'function') onStep('Tentando o acesso já salvo para ler a agenda…');
    try {
      const capture = await sissNativeCapture({
        user: salvo.user, password: salvo.password, challenge: salvo.challenge, from, to, onStep: aviso
      });
      if (typeof sissMarkCapability === 'function') sissMarkCapability(salvo.user, 'agenda', true);
      if (typeof jaciJobFinish === 'function') jaciJobFinish('agenda', 'Agenda recebida com o acesso de apoio', true);
      diagInfo('siss', 'Agenda recebida com o acesso de apoio', { conta: sissMaskUser(salvo.user) });
      return { capture, acesso: salvo, tentouOutro: true };
    } catch (second) {
      if (typeof sissMarkCapability === 'function') sissMarkCapability(salvo.user, 'agenda', false);
      if (typeof jaciJobFinish === 'function') jaciJobFinish('agenda', second && second.message, false);
      diagErro('siss', 'A agenda não abriu em nenhuma das contas salvas', {
        erro: jaciDiagMensagemErro(second)
      });
      throw second;
    }
  }
}

/* Baixa os cadastros do Power BI do SissOnline usando o MESMO acesso
   guardado da agenda. Devolve os arquivos já em texto (CSV com vírgula). */
async function sissNativeCadastros(options = {}) {
  return sissNaFilaSiss(() => sissNativeCadastrosNow(options));
}
async function sissNativeCadastrosNow({ user, password, challenge, alvo = 'todos', onStep, pullText = true, markCaps = true, jobKey } = {}) {
  const host = sissNativeHost();
  if (!host || typeof host.StartCadastros !== 'function') {
    throw new Error('Esta versão não tem a captura de cadastros do SissOnline.');
  }
  const operacao = diagOp('siss', alvo === 'lista'
    ? 'Lista de relatórios do Power BI'
    : 'Download dos cadastros do Power BI', {
    conta: sissMaskUser(user),
    alvo
  });

  if (typeof onStep === 'function') onStep('Entrando no SissOnline…');
  const usaJob = typeof host.StartCadastrosJob === 'function';
  const chave = usaJob ? (jobKey || sissProximoJob('cad')) : '';
  const iniciar = () => usaJob
    ? host.StartCadastrosJob(chave, user, password, challenge, alvo)
    : host.StartCadastros(user, password, challenge, alvo);
  const estadoDe = () => usaJob ? host.JobState(chave) : host.CadastroState();
  const infoDe = () => usaJob ? host.JobInfo(chave) : host.CadastroInfo();
  const chunkDe = (indice, inicio, tamanho) => usaJob
    ? host.JobChunk(chave, indice, inicio, tamanho)
    : host.CadastroChunk(indice, inicio, tamanho);
  let started = String(await iniciar());
  const startDeadline = Date.now() + 10 * 60 * 1000;
  let avisouFila = false;
  while (started === 'ocupado' && Date.now() < startDeadline) {
    if (!avisouFila) {
      avisouFila = true;
      operacao.etapa('a janela do SISS estava ocupada; a leitura entrou na fila');
    }
    if (typeof onStep === 'function') onStep('Outra leitura do SISS está em andamento. Esta busca entrou na fila…');
    await new Promise(resolve => setTimeout(resolve, 2500));
    started = String(await iniciar());
  }
  if (started === 'ocupado') {
    const erro = new Error('A fila do SISS não liberou. Tente de novo em instantes.');
    operacao.falhou(erro, { estado: 'ocupado' });
    throw erro;
  }
  let info = {};
  const arquivos = [];
  try {
    const deadline = Date.now() + 12 * 60 * 1000;
    let state = 'running';
    let avisouBaixando = false;
    while (Date.now() < deadline) {
      state = String(await estadoDe());
      if (state === 'done' || state === 'erro') break;
      if (!avisouBaixando && typeof onStep === 'function') {
        avisouBaixando = true;
        onStep(alvo === 'lista'
          ? 'Conferindo a lista de relatórios do Power BI…'
          : 'Baixando os cadastros do Power BI…');
      }
      await new Promise(resolve => setTimeout(resolve, 1500));
    }
    if (state !== 'done') {
      let detail = '';
      try {
        const infoErro = JSON.parse(String(await infoDe()));
        detail = infoErro && infoErro.erro ? String(infoErro.erro) : '';
      } catch { /* sem detalhe */ }
      const erro = new Error(detail || (state === 'erro'
        ? 'O SissOnline recusou a captura de cadastros.'
        : 'A captura de cadastros não terminou. Tente de novo.'));
      operacao.falhou(erro, { estado: state });
      throw erro;
    }
    sissMarcarContaSessao(user, password);

    info = JSON.parse(String(await infoDe()));
    const step = 200000;
    for (let indice = 0; indice < (info.arquivos || []).length; indice += 1) {
      const meta = info.arquivos[indice];
      const total = Number(meta.chars) || 0;
      let texto = '';
      if (pullText) {
        for (let offset = 0; offset < total; offset += step) {
          if (typeof onStep === 'function') onStep(`Recebendo ${meta.nome}… ${Math.min(100, Math.round((offset / Math.max(1, total)) * 100))}%`);
          texto += String(await chunkDe(indice, offset, step));
        }
      }
      arquivos.push({ chave: meta.chave, nome: meta.nome, linhas: meta.linhas, chars: total, texto });
    }
  } finally {
    if (usaJob && typeof host.ReleaseJob === 'function') {
      try { await host.ReleaseJob(chave); } catch { /* nada a fazer */ }
    }
  }
  if (markCaps && typeof sissMarkCapability === 'function') {
    /* O download só grava capacidades positivas. Ausência de arquivo aqui
       pode ser falha passageira ou alvo parcial; marcar "sem acesso" faria
       o Jaci pular uma conta que tem acesso. Quem grava ausência é o teste
       de acesso pela lista do Power BI (sissTestarAcessoAgora). */
    const chaves = new Set(arquivos.map(item => item.chave));
    if (alvo === 'procedimentos') {
      if (chaves.has('procedimentos')) sissMarkCapability(user, 'procedimentos', true);
    } else if (alvo === 'tempo-amb') {
      if (chaves.has('tempo-amb')) sissMarkCapability(user, 'tempoAmb', true);
    } else if (alvo === 'admissoes') {
      if (chaves.has('admissoes')) sissMarkCapability(user, 'admissoes', true);
    } else if (alvo === 'extras') {
      if (chaves.has('tempo-amb')) sissMarkCapability(user, 'tempoAmb', true);
      if (chaves.has('admissoes')) sissMarkCapability(user, 'admissoes', true);
    } else {
      if (alvo !== 'duplicidades' && (chaves.has('cadastro') || chaves.has('condicoes') || chaves.has('usuario'))) {
        sissMarkCapability(user, 'cadastros', true);
      }
      if (alvo !== 'cadastro' && chaves.has('duplicidades')) {
        sissMarkCapability(user, 'duplicidades', true);
      }
    }
  }
  const faltando = Array.isArray(info.faltando) ? info.faltando.slice() : [];
  const detalhes = {
    arquivos: arquivos.map(item => `${item.chave}:${Number(item.linhas) || 0}`),
    linhas: arquivos.reduce((soma, item) => soma + (Number(item.linhas) || 0), 0)
  };
  if (alvo === 'lista') {
    const lista = Array.isArray(info.relatorios) ? info.relatorios : [];
    const vistos = lista.filter(item => item && item.nalista).map(item => item.chave);
    if (vistos.length < lista.length) {
      operacao.aviso(`a conta não viu ${lista.length - vistos.length} relatório(s) do Power BI`, { vistos });
    } else {
      operacao.ok(`${vistos.length} relatórios do Power BI na lista`, { vistos });
    }
  } else if (faltando.length) {
    detalhes.faltando = faltando;
    operacao.aviso(`o acesso não viu ${faltando.length} relatório${faltando.length === 1 ? '' : 's'}`, detalhes);
  } else {
    operacao.ok(`${arquivos.length} arquivo${arquivos.length === 1 ? '' : 's'}`, detalhes);
  }
  return { info, arquivos };
}

/* Confere, sem baixar nenhum arquivo, quais relatórios do Power BI a conta
   vê. A lista do Power BI usa a mesma grade paginada do SISS e aceita mostrar
   100 registros de uma vez pelo seletor do próprio site. */
async function sissNativeListaPowerBi(options = {}) {
  return sissNaFilaSiss(() => sissNativeListaPowerBiNow(options));
}
async function sissNativeListaPowerBiNow({ user, password, challenge, onStep } = {}) {
  const resposta = await sissNativeCadastrosNow({
    user,
    password,
    challenge,
    alvo: 'lista',
    pullText: false,
    markCaps: false,
    onStep
  });
  return { relatorios: (resposta.info && resposta.info.relatorios) || [] };
}

/* ---------------- texto convertido do capturador ---------------- */

const SISS_TEXT_DATE = /^(\d{2})-(\d{2})-(\d{4}) (\d{2}):(\d{2})/;
function sissTextStatus(raw) {
  const value = String(raw || '').trim();
  if (/^ADMITIDO/i.test(value)) return 'realizado';
  if (/^FALTOU/i.test(value)) return 'falta';
  if (/^CANCELADO/i.test(value)) return 'cancelado';
  if (/^TRANSFERIDO/i.test(value)) return 'cancelado';
  if (/^RESERVADO/i.test(value) || /^AGENDADO/i.test(value)) return 'confirmado';
  if (/^N[ÃA]O REALIZADO/i.test(value)) return 'confirmado';
  return 'confirmado';
}

function sissTextEnd(start) {
  const [hh, mm] = String(start).split(':').map(Number);
  const total = hh * 60 + mm + 20;
  return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/* Converte os blocos "PROFISSIONAL:"/"ESPECIALIDADE:"/data/tipo/situação em
   linhas normalizadas + compromissos. Cada registro começa em uma linha de
   data; as linhas seguintes até a próxima data são o paciente. */
function parseSissCapture(text) {
  const lines = String(text || '').split(/\r?\n/);
  const rows = [];
  const events = [];
  let professional = '';
  let specialty = '';
  let current = null;

  function flush() {
    if (!current) return;
    const record = current;
    current = null;
    const status = sissTextStatus(record.statusRaw);
    const patient = record.patient;
    if (!patient || !patient.name) return; // horário vago ou bloco sem paciente
    rows.push({
      name: professional,
      specialty: sissFriendlySpecialty(specialty),
      sissSpecialty: specialty,
      status: record.statusRaw,
      date: record.date
    });
    events.push({
      id: `siss-native-${events.length + 1}`,
      date: record.date,
      start: record.start,
      end: sissTextEnd(record.start),
      type: 'consulta',
      title: sissTitleName(patient.name),
      patientId: null,
      professional: sissTitleName(professional),
      place: 'SissOnline',
      status,
      siss: true,
      /* Tipo e situação originais do SISS: "consulta agendada" x "demanda
         espontânea" e os rótulos AGENDADO/ADMITIDO/FALTOU/CANCELADO. */
      sissType: String(record.type || '').trim(),
      sissStatus: String(record.statusRaw || '').trim(),
      phone: patient.phone || '',
      cns: patient.cns,
      cpf: patient.cpf,
      /* Número do prontuário no SISS = campo "Cadastro" do Jaci. É por ele
         que a consulta é ligada à ficha, sem depender de nome ou CPF. */
      cadastro: record.record || ''
    });
  }

  for (const rawLine of lines) {
    const line = String(rawLine || '').trim();
    if (!line) continue;
    if (/^PROFISSIONAL\s*:/i.test(line)) {
      flush();
      professional = sissStripPrefix(line, 'PROFISSIONAL');
      continue;
    }
    if (/^ESPECIALIDADE\s*:/i.test(line)) {
      specialty = sissStripPrefix(line, 'ESPECIALIDADE');
      continue;
    }
    const dateMatch = line.match(SISS_TEXT_DATE);
    if (dateMatch) {
      flush();
      current = {
        date: `${dateMatch[3]}-${dateMatch[2]}-${dateMatch[1]}`,
        start: `${dateMatch[4]}:${dateMatch[5]}`,
        type: '',
        statusRaw: '',
        patient: null,
        record: '',
        step: 0
      };
      continue;
    }
    if (!current) continue;
    if (current.step === 0) { current.type = line; current.step = 1; continue; }
    if (current.step === 1) { current.statusRaw = line; current.step = 2; continue; }
    if (current.step < 2) continue;

    const cns = line.match(/^\[?CNS:?\]?\s*:?\s*(\d{15})/i);
    if (cns) {
      current.patient = current.patient || { name: '', cns: '', cpf: '' };
      current.patient.cns = cns[1];
      continue;
    }
    const cpf = line.match(/^\[?CPF:?\]?\s*:?\s*(\d{11})/i);
    if (cpf) {
      current.patient = current.patient || { name: '', cns: '', cpf: '' };
      current.patient.cpf = cpf[1];
      continue;
    }
    if (/^\[CEL\]/i.test(line)) {
      const digits = line.replace(/\D/g, '');
      if (digits.length >= 8) {
        current.patient = current.patient || { name: '', cns: '', cpf: '' };
        current.patient.phone = digits;
      }
      continue;
    }
    /* Prontuário: número puro (o cartão do SISS usa 6 a 10 dígitos). */
    if (/^\d{3,10}$/.test(line)) {
      if (!current.record) current.record = line;
      continue;
    }
    if (line.length < 5) continue;
    /* O nome pode vir depois de [CNS:]/[CPF:]; por isso não basta criar o
       objeto do paciente — preenche o nome quando ele ainda está vazio. */
    if (!current.patient) current.patient = { name: '', cns: '', cpf: '' };
    if (!current.patient.name) current.patient.name = line;
  }
  flush();

  return { rows, events };
}

/* Aplica a captura: guarda profissionais (±30/730) e mescla os compromissos
   no armazenamento local, sem apagar o que já existe. */
async function applySissCapture(text, options = {}) {
  const parsed = parseSissCapture(text);
  if (!parsed.rows.length) {
    diagAviso('siss', 'A agenda veio sem agendamentos com paciente', {
      caracteres: String(text || '').length,
      periodo: options && options.referenceDate ? options.referenceDate : undefined
    });
    return { ok: false, error: 'A agenda veio sem agendamentos com paciente no período.' };
  }
  const discovery = sissDiscoveryFromRows(parsed.rows, options);
  const saved = sissDiscoverySave(discovery);
  let merged = 0;
  if (typeof sissStoreMerge === 'function') {
    const list = await sissStoreMerge(parsed.events);
    merged = list.length;
  }
  diagInfo('siss', 'Agenda convertida e guardada', {
    compromissos: parsed.events.length,
    guardados: merged,
    profissionaisAtivos: discovery.active.length
  });
  return {
    ok: true,
    discovery,
    saved,
    events: parsed.events.length,
    stored: merged,
    active: discovery.active.length
  };
}

/* ---------------- verificação diária ---------------- */

const SISS_CHECK_KEY = 'jaci-siss-check-v1';
const SISS_INACTIVE_DAYS = 45;

function sissNormalizeName(value) {
  return String(value || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/\s+/g, ' ').trim();
}

/* Uma consulta "conta" para a verificação quando foi realizada ou está
   confirmada/agendada. Falta e cancelamento não provam que o profissional
   continua com agenda — podem ser justamente o sinal de que parou. */
function sissActivityStatus(status) {
  return status === 'realizado' || status === 'confirmado';
}

function sissKnownProfessionalNames() {
  const names = new Map();
  (typeof sissActiveProfessionals === 'function' ? sissActiveProfessionals() : []).forEach(item => {
    if (item && item.name) names.set(sissNormalizeName(item.name), item.name);
  });
  const saved = (state && state.settings && Array.isArray(state.settings.sissKnownProfessionals))
    ? state.settings.sissKnownProfessionals
    : [];
  saved.forEach(name => {
    if (name) names.set(sissNormalizeName(name), name);
  });
  return names;
}

/* Roda no máximo uma vez por dia (ou quando `force`). Devolve:
   - news: quem tem consulta agora e não estava na lista conhecida;
   - inactive: quem estava na lista e não tem consulta há mais de 45 dias. */
function sissDailyCheck(force = false) {
  const today = typeof TODAY !== 'undefined' ? TODAY : new Date().toISOString().slice(0, 10);
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(SISS_CHECK_KEY) || 'null'); } catch { saved = null; }
  if (!force && saved && saved.date === today) return saved;

  const events = typeof sissAgendaEvents === 'function' ? sissAgendaEvents() : [];
  const from = sissDiscoveryAddDays(today, -SISS_ACTIVE_DAYS_BEFORE);
  const to = sissDiscoveryAddDays(today, SISS_ACTIVE_DAYS_AFTER);
  const inactiveFrom = sissDiscoveryAddDays(today, -SISS_INACTIVE_DAYS);

  const activeNames = new Map();
  const lastSeen = new Map();
  const seenAny = new Map();
  const lastAny = new Map();
  events.forEach(event => {
    if (!event || !event.professional) return;
    const key = sissNormalizeName(event.professional);
    if (!lastAny.has(key) || event.date > lastAny.get(key)) lastAny.set(key, event.date);
    if (!sissActivityStatus(event.status)) return;
    if (!seenAny.has(key) || event.date > seenAny.get(key)) seenAny.set(key, event.date);
    if (event.date < from || event.date > to) return;
    activeNames.set(key, event.professional);
    if (!lastSeen.has(key) || event.date > lastSeen.get(key)) lastSeen.set(key, event.date);
  });

  const known = sissKnownProfessionalNames();
  const firstRun = !(state && state.settings && Array.isArray(state.settings.sissKnownProfessionals)
    && state.settings.sissKnownProfessionals.length);
  const storedLastSeen = (state && state.settings && state.settings.sissLastSeen) || {};
  const storedLastAny = (state && state.settings && state.settings.sissLastAny) || {};
  const lastActiveOf = key => seenAny.get(key) || storedLastSeen[key] || '';
  const lastAnyOf = key => lastAny.get(key) || storedLastAny[key] || '';

  const news = [...activeNames.entries()]
    .filter(([key]) => !known.has(key))
    .map(([, name]) => name)
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));

  /* Quem está na lista conhecida e não tem nenhuma consulta agendada ou
     realizada agora. Falta e cancelamento não contam como agenda ativa: se
     só eles aparecem, o profissional pode ter parado de atender. */
  const inactive = [...known.entries()]
    .filter(([key]) => {
      if (activeNames.has(key)) return false;
      const last = lastActiveOf(key);
      return !last || last < inactiveFrom;
    })
    .map(([key, name]) => {
      const last = lastActiveOf(key);
      const any = lastAnyOf(key);
      const onlyCancelled = !last && Boolean(any) && any >= inactiveFrom;
      return {
        name,
        last,
        any,
        reason: onlyCancelled ? 'only-cancelled' : 'stale'
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  const result = {
    date: today,
    checkedAt: new Date().toISOString(),
    firstRun,
    activeCount: activeNames.size,
    knownCount: known.size,
    news: firstRun ? [] : news,
    inactive: firstRun ? [] : inactive,
    totalEvents: events.length
  };

  /* A lista conhecida passa a incluir quem tem agenda agora: na próxima
     verificação, só quem entrou depois aparece como novo. A última data vista
     é guardada para reconhecer quem parou de ter agenda mesmo quando o
     período importado já não cobre o último atendimento. */
  if (state && state.settings) {
    const merged = new Set(state.settings.sissKnownProfessionals || []);
    [...known.values(), ...activeNames.values()].forEach(name => merged.add(name));
    state.settings.sissKnownProfessionals = [...merged];
    const dates = { ...storedLastSeen };
    seenAny.forEach((date, key) => { if (date) dates[key] = date; });
    state.settings.sissLastSeen = dates;
    const anyDates = { ...storedLastAny };
    lastAny.forEach((date, key) => { if (date) anyDates[key] = date; });
    state.settings.sissLastAny = anyDates;
    state.settings.sissCheckDate = today;
    state.sissDailyCheck = result;
    if (typeof savePrefs === 'function') savePrefs();
  }
  try { localStorage.setItem(SISS_CHECK_KEY, JSON.stringify(result)); } catch { /* sem storage */ }
  diagInfo('siss', 'Conferência diária da equipe', {
    profissionaisComAgenda: result.activeCount,
    conhecidos: result.knownCount,
    novos: result.news.length,
    semAgendaHa45Dias: result.inactive.length,
    compromissos: result.totalEvents
  });
  return result;
}


/* ============================================================
   Atendimentos e agendamentos do PEC
   ============================================================
   A agenda mostra o que foi marcado (AG0005); os relatórios abaixo mostram
   o que aconteceu e o que está marcado em detalhe:

     AT0019, PC0004, AT0056, AT0008 e AT0005 — atendimentos;
     AT0000 e AG0042 — listagem de agendamentos. O "campo de observação" do
     AG0042 é uma linha em branco para anotar à mão no papel: o SISS não
     guarda esse texto, então nada é inventado. Os dois trazem também os
     horários vagos de cada profissional.

   O texto vem em partes e é convertido pelo módulo siss-atendimentos.js,
   que cuida da duplicidade e da ligação com o cadastro de cada pessoa.
   ============================================================ */

function sissDataBr(iso) {
  if (!iso) return '';
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

const SISS_ATENDIMENTOS_CODIGOS = ['AT0019', 'PC0004', 'PC0005', 'AT0056', 'AT0008', 'AT0005', 'AT0024', 'AT0016', 'AT0000', 'AG0042', 'AG0030', 'AG0012'];
const SISS_ATENDIMENTOS_CODIGOS_PADRAO = 'AT0019,PC0004,AT0056,AT0008,AT0005,AT0024,AT0016,AT0000,AG0042,AG0030,AG0012';

async function sissNativeAtendimentos(options = {}) {
  return sissNaFilaSiss(() => sissNativeAtendimentosNow(options));
}
async function sissNativeAtendimentosNow({ user, password, challenge, from, to, unidade = '', codigos = SISS_ATENDIMENTOS_CODIGOS_PADRAO, onStep, pullText = true, markCaps = true, jobKey } = {}) {
  const host = sissNativeHost();
  if (!host || typeof host.StartAtendimentos !== 'function') {
    throw new Error('Esta versão não sabe ler os atendimentos do SissOnline.');
  }
  if (!from || !to) throw new Error('Informe o período dos atendimentos.');
  const operacao = diagOp('siss', 'Leitura dos atendimentos do SissOnline', {
    periodo: `${sissDataBr(from)} a ${sissDataBr(to)}`,
    conta: sissMaskUser(user),
    codigos: String(codigos || '').split(',').filter(Boolean).length
  });

  if (typeof onStep === 'function') onStep('Entrando no SissOnline…');
  const usaJob = typeof host.StartAtendimentosJob === 'function';
  const chave = usaJob ? (jobKey || sissProximoJob('atd')) : '';
  const iniciar = () => usaJob
    ? host.StartAtendimentosJob(chave, user, password, challenge, sissDataBr(from), sissDataBr(to), codigos, unidade || '')
    : host.StartAtendimentos(user, password, challenge, sissDataBr(from), sissDataBr(to), codigos, unidade || '');
  const estadoDe = () => usaJob ? host.JobState(chave) : host.AtendimentosState();
  const infoDe = () => usaJob ? host.JobInfo(chave) : host.AtendimentosInfo();
  const chunkDe = (indice, inicio, tamanho) => usaJob
    ? host.JobChunk(chave, indice, inicio, tamanho)
    : host.AtendimentosChunk(indice, inicio, tamanho);
  let started = String(await iniciar());
  /* A janela pode estar ocupada por uma leitura que começou fora desta fila
     (lançamento de visitas, por exemplo). Espera em vez de falhar. */
  const startDeadline = Date.now() + 10 * 60 * 1000;
  let avisouFila = false;
  while (started === 'ocupado' && Date.now() < startDeadline) {
    if (!avisouFila) {
      avisouFila = true;
      operacao.etapa('a janela do SISS estava ocupada; a leitura entrou na fila');
    }
    if (typeof onStep === 'function') onStep('Outra leitura do SISS está em andamento. Esta busca entrou na fila…');
    await new Promise(resolve => setTimeout(resolve, 2500));
    started = String(await iniciar());
  }
  if (started === 'ocupado') {
    const erro = new Error('A fila do SISS não liberou. Tente de novo em instantes.');
    operacao.falhou(erro, { estado: 'ocupado' });
    throw erro;
  }
  let info = {};
  const relatorios = [];
  try {
    const deadline = Date.now() + 30 * 60 * 1000;
    let state = 'running';
    let avisouLendo = false;
    while (Date.now() < deadline) {
      state = String(await estadoDe());
      if (state === 'done' || state === 'erro') break;
      if (!avisouLendo && typeof onStep === 'function') {
        avisouLendo = true;
        onStep('Lendo os atendimentos no SissOnline…');
      }
      await new Promise(resolve => setTimeout(resolve, 1500));
    }
    if (state !== 'done') {
      let detail = '';
      try {
        const infoErro = JSON.parse(String(await infoDe()));
        detail = infoErro && infoErro.erro ? String(infoErro.erro) : '';
      } catch { /* sem detalhe */ }
      const erro = new Error(detail || (state === 'erro'
        ? 'O SissOnline recusou a leitura dos atendimentos.'
        : 'A leitura dos atendimentos não terminou. Tente de novo.'));
      operacao.falhou(erro, { estado: state });
      throw erro;
    }
    sissMarcarContaSessao(user, password);

    info = JSON.parse(String(await infoDe()));
    const step = 200000;
    for (let indice = 0; indice < (info.arquivos || []).length; indice += 1) {
      const meta = info.arquivos[indice];
      const total = Number(meta.chars) || 0;
      let texto = '';
      if (pullText) {
        for (let offset = 0; offset < total; offset += step) {
          if (typeof onStep === 'function') {
            onStep(`Recebendo ${meta.codigo}… ${Math.min(100, Math.round((offset / Math.max(1, total)) * 100))}%`);
          }
          texto += String(await chunkDe(indice, offset, step));
        }
      }
      relatorios.push({ codigo: meta.codigo, nome: meta.nome, linhas: meta.linhas, chars: total, erro: meta.erro || '', de: meta.de || '', ate: meta.ate || '', vazio: Boolean(meta.vazio), texto });
    }
  } finally {
    if (usaJob && typeof host.ReleaseJob === 'function') {
      try { await host.ReleaseJob(chave); } catch { /* nada a fazer */ }
    }
  }
  if (markCaps && typeof sissMarkCapability === 'function') {
    const mapa = {};
    relatorios.forEach(item => {
      mapa[item.codigo] = !item.erro && (item.vazio || Number(item.chars) > 0 || String(item.texto || '').length > 0);
    });
    sissMarkCapability(user, 'atendimentos', Object.values(mapa).some(Boolean), { atendimentosCodigos: mapa });
  }
  const falhos = relatorios.filter(item => item.erro).map(item => `${item.codigo}: ${item.erro}`);
  const detalhes = {
    relatorios: relatorios.length,
    linhas: relatorios.reduce((soma, item) => soma + (Number(item.linhas) || 0), 0),
    vazios: relatorios.filter(item => item.vazio).length
  };
  if (falhos.length) {
    detalhes.falhos = falhos.slice(0, 8);
    operacao.aviso(`${falhos.length} relatório${falhos.length === 1 ? '' : 's'} com erro`, detalhes);
  } else {
    operacao.ok(`${relatorios.length} relatório${relatorios.length === 1 ? '' : 's'}`, detalhes);
  }
  return { info, relatorios };
}

/* Confere a lista de relatórios da conta em segundos: um login, /Relatorios
   e a grade. Não gera relatório, então serve para marcar o que a conta
   alcança sem esperar os doze downloads. */
async function sissNativeListaRelatorios(options = {}) {
  return sissNaFilaSiss(() => sissNativeListaRelatoriosNow(options));
}
async function sissNativeListaRelatoriosNow({ user, password, challenge, codigos = SISS_ATENDIMENTOS_CODIGOS.join(','), onStep, jobKey } = {}) {
  const host = sissNativeHost();
  if (!host || typeof host.StartListaRelatorios !== 'function') {
    throw new Error('Esta versão do Jaci não sabe conferir a lista de relatórios do SissOnline.');
  }
  const operacao = diagOp('siss', 'Conferência da lista de relatórios do SissOnline', {
    conta: sissMaskUser(user),
    codigos: String(codigos || '').split(',').filter(Boolean).length
  });

  if (typeof onStep === 'function') onStep('Entrando no SissOnline para ver a lista de relatórios…');
  const usaJob = typeof host.StartListaRelatoriosJob === 'function';
  const chave = usaJob ? (jobKey || sissProximoJob('lista')) : '';
  const iniciar = () => usaJob
    ? host.StartListaRelatoriosJob(chave, user, password, challenge, codigos)
    : host.StartListaRelatorios(user, password, challenge, codigos);
  const estadoDe = () => usaJob ? host.JobState(chave) : host.AtendimentosState();
  const infoDe = () => usaJob ? host.JobInfo(chave) : host.AtendimentosInfo();
  let started = String(await iniciar());
  const deadlineInicio = Date.now() + 5 * 60 * 1000;
  let avisouFila = false;
  while (started === 'ocupado' && Date.now() < deadlineInicio) {
    if (!avisouFila) {
      avisouFila = true;
      operacao.etapa('a janela do SISS estava ocupada; a conferência entrou na fila');
    }
    if (typeof onStep === 'function') onStep('Outra leitura do SISS está em andamento. Esta conferência entrou na fila…');
    await new Promise(resolve => setTimeout(resolve, 2500));
    started = String(await iniciar());
  }
  if (started === 'ocupado') {
    const erro = new Error('A fila do SISS não liberou. Tente de novo em instantes.');
    operacao.falhou(erro, { estado: 'ocupado' });
    throw erro;
  }
  let info = {};
  try {
    const deadline = Date.now() + 5 * 60 * 1000;
    let state = 'running';
    let avisou = false;
    while (Date.now() < deadline) {
      state = String(await estadoDe());
      if (state === 'done' || state === 'erro') break;
      if (!avisou && typeof onStep === 'function') {
        avisou = true;
        onStep('Lendo a lista de relatórios do SissOnline…');
      }
      await new Promise(resolve => setTimeout(resolve, 800));
    }
    if (state !== 'done') {
      let detalhe = '';
      try {
        const infoErro = JSON.parse(String(await infoDe()));
        detalhe = infoErro && infoErro.erro ? String(infoErro.erro) : '';
      } catch { /* sem detalhe */ }
      const erro = new Error(detalhe || (state === 'erro'
        ? 'O SissOnline recusou a lista de relatórios.'
        : 'A lista de relatórios não terminou. Tente de novo.'));
      operacao.falhou(erro, { estado: state });
      throw erro;
    }
    sissMarcarContaSessao(user, password);
    try { info = JSON.parse(String(await infoDe())) || {}; } catch { info = {}; }
  } finally {
    if (usaJob && typeof host.ReleaseJob === 'function') {
      try { await host.ReleaseJob(chave); } catch { /* nada a fazer */ }
    }
  }
  const relatorios = (info.arquivos || []).map(item => ({
    codigo: item.codigo,
    nome: item.nome,
    nalista: item.nalista === true,
    erro: item.erro || ''
  }));
  const sem = relatorios.filter(item => !item.nalista).map(item => item.codigo);
  if (sem.length) {
    operacao.aviso(`${sem.length} relatório${sem.length === 1 ? '' : 's'} fora da lista`, { sem });
  } else {
    operacao.ok(`${relatorios.length} relatórios na lista`);
  }
  return { relatorios };
}

/* A leitura de dois anos de uma vez junta dezenas de MB de XML e pode
   estourar o tempo do SISS. Em etapas de poucos meses cada parte é baixada,
   convertida e guardada antes da próxima; se uma etapa falhar, o que já veio
   fica salvo. */
const SISS_ETAPA_MESES = 3;

function sissIsoDia(date) {
  const p = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

/* Períodos curtos ficam numa etapa só; os longos são divididos em blocos de
   SISS_ETAPA_MESES meses, sem buraco nem sobreposição de datas. */
function sissEtapasPeriodo(inicio, fim) {
  const de = new Date(`${inicio}T12:00:00`);
  const ate = new Date(`${fim}T12:00:00`);
  if (Number.isNaN(de.getTime()) || Number.isNaN(ate.getTime()) || de > ate) {
    return [{ from: inicio, to: fim }];
  }
  const dias = Math.round((ate.getTime() - de.getTime()) / 86400000) + 1;
  if (dias <= 100) return [{ from: inicio, to: fim }];
  const etapas = [];
  let cursor = de;
  while (cursor <= ate) {
    const proximo = new Date(cursor.getTime());
    proximo.setMonth(proximo.getMonth() + SISS_ETAPA_MESES);
    proximo.setDate(proximo.getDate() - 1);
    const fimEtapa = proximo > ate ? ate : proximo;
    etapas.push({ from: sissIsoDia(cursor), to: sissIsoDia(fimEtapa) });
    const seguinte = new Date(fimEtapa.getTime());
    seguinte.setDate(seguinte.getDate() + 1);
    cursor = seguinte;
  }
  /* Um resto de poucos dias no fim não vale uma ida inteira ao SISS: entra
     na etapa anterior. */
  if (etapas.length > 1) {
    const ultima = etapas[etapas.length - 1];
    const dias = Math.round((new Date(`${ultima.to}T12:00:00`) - new Date(`${ultima.from}T12:00:00`)) / 86400000) + 1;
    if (dias < 15) {
      etapas[etapas.length - 2].to = ultima.to;
      etapas.pop();
    }
  }
  return etapas;
}

/* As listagens de agendamento só interessam perto de hoje e são as maiores:
   ficam só na etapa que cobre a janela de ±30 dias. A fila de espera (AG0012)
   também é grande e se repete, então entra na mesma etapa. */
/* Quando o per��odo cabe numa etapa s�� (atǸ 100 dias) mas ainda Ǹ longo,
   divide em faixas para aproveitar as abas dispon��veis. As faixas nǜo se
   sobrep��em e sǜo aplicadas em ordem, entǜo o resultado Ǹ o mesmo. */
function sissDividirPeriodoAbas(inicio, fim, maxPartes) {
  const de = new Date(`${inicio}T12:00:00`);
  const ate = new Date(`${fim}T12:00:00`);
  if (Number.isNaN(de.getTime()) || Number.isNaN(ate.getTime()) || de >= ate) {
    return [{ from: inicio, to: fim }];
  }
  const dias = Math.round((ate.getTime() - de.getTime()) / 86400000) + 1;
  const limite = Math.max(1, Number(maxPartes) || 1);
  if (dias < 28 || limite < 2) return [{ from: inicio, to: fim }];
  const partes = Math.min(limite, Math.floor(dias / 14));
  if (partes < 2) return [{ from: inicio, to: fim }];
  const faixas = [];
  let cursor = de;
  for (let i = 0; i < partes; i += 1) {
    const restantes = partes - i;
    const diasRestantes = Math.round((ate.getTime() - cursor.getTime()) / 86400000) + 1;
    const tamanho = Math.ceil(diasRestantes / restantes);
    const fimFaixa = new Date(cursor.getTime());
    fimFaixa.setDate(fimFaixa.getDate() + tamanho - 1);
    const fecha = fimFaixa > ate ? ate : fimFaixa;
    faixas.push({ from: sissIsoDia(cursor), to: sissIsoDia(fecha) });
    const seguinte = new Date(fecha.getTime());
    seguinte.setDate(seguinte.getDate() + 1);
    cursor = seguinte;
  }
  return faixas;
}

function sissCodigosEtapa(etapa) {
  const hoje = typeof TODAY !== 'undefined' ? TODAY : new Date().toISOString().slice(0, 10);
  const desloca = typeof sissDiscoveryAddDays === 'function'
    ? sissDiscoveryAddDays
    : (iso) => iso;
  const de = desloca(hoje, -30);
  const ate = desloca(hoje, 30);
  const agenda = !(etapa.to < de || etapa.from > ate);
  const codigos = ['AT0019', 'PC0004', 'AT0056', 'AT0008', 'AT0005', 'AT0024', 'AT0016'];
  if (agenda) codigos.push('AT0000', 'AG0042', 'AG0030', 'AG0012');
  return codigos.join(',');
}

/* Usa o acesso salvo (ou o informado) para baixar os relatórios de
   atendimento e de agendamento, em etapas, convertendo e guardando cada
   etapa antes de começar a próxima. */
async function sissBaixarAtendimentos({ user, password, challenge, from, to, codigos, onStep } = {}) {
  const lote = typeof sissAcessoLote === 'function' ? sissAcessoLote() : null;
  const acesso = (lote && lote.user)
    ? lote
    : ((user && password && challenge)
      ? { user, password, challenge }
      : (typeof sissAccessLoad === 'function' ? sissAccessLoad() : null));
  /* Quando a pessoa pede só um relatório pela lista, a leitura não precisa
     carregar o pacote inteiro de atendimentos e agendamentos. */
  const apenas = codigos
    ? String(codigos).split(',').map(item => item.trim().toUpperCase()).filter(Boolean)
    : [];
  if (!acesso || !acesso.user || !acesso.password || !acesso.challenge) {
    throw new Error('O Jaci ainda não tem o acesso do SissOnline salvo. Entre no SissOnline primeiro.');
  }
  const hoje = typeof TODAY !== 'undefined' ? TODAY : new Date().toISOString().slice(0, 10);
  const inicio = from || (typeof sissDiscoveryAddDays === 'function' ? sissDiscoveryAddDays(hoje, -SISS_HISTORY_DAYS_BEFORE) : hoje);
  const fim = to || (typeof sissDiscoveryAddDays === 'function' ? sissDiscoveryAddDays(hoje, SISS_HISTORY_DAYS_AFTER) : hoje);
  let etapas = sissEtapasPeriodo(inicio, fim);
  const codigosFixos = new Set(['AT0000', 'AG0042', 'AG0030']);
  if (etapas.length === 1 && !apenas.some(codigo => codigosFixos.has(codigo))) {
    const abas = typeof sissConcorrenciaSiss === 'function' ? sissConcorrenciaSiss() : 1;
    if (abas > 1) {
      const partes = sissDividirPeriodoAbas(etapas[0].from, etapas[0].to, abas);
      if (partes.length > 1) etapas = partes;
    }
  }
  const iniciadoEm = Date.now();
  const etapasDuracao = [];
  let coberturaOk = null;
  const relatoriosOk = new Set();
  const relatoriosFalhos = new Set();
  let relatoriosLidos = 0;
  if (typeof jaciJobStart === 'function') jaciJobStart('atendimentos', 'Atendimentos do SISS');
  const avisoEtapa = mensagem => {
    if (typeof jaciJobUpdate === 'function') jaciJobUpdate('atendimentos', undefined, mensagem);
  };

  const avisos = [];
  const historico = new Map();
  const registrar = (codigo, dados) => {
    const atual = historico.get(codigo) || { from: '', to: '', registros: 0, erro: '' };
    if (dados.from && (!atual.from || dados.from < atual.from)) atual.from = dados.from;
    if (dados.to && (!atual.to || dados.to > atual.to)) atual.to = dados.to;
    atual.registros += Number(dados.registros) || 0;
    if (dados.erro) atual.erro = dados.erro;
    historico.set(codigo, atual);
  };

  let novos = 0;
  let etapasOk = 0;
  let falhasSeguidas = 0;
  let ultimoErro = '';

  const leituras = new Array(etapas.length);

  async function buscarEtapa(indice) {
    const etapa = etapas[indice];
    const etapaInicio = Date.now();
    const listaCodigos = apenas.length ? apenas.join(',') : sissCodigosEtapa(etapa);
    const rotulo = etapas.length > 1
      ? `Etapa ${indice + 1} de ${etapas.length} — ${sissDataBr(etapa.from)} a ${sissDataBr(etapa.to)}`
      : `Lendo ${sissDataBr(etapa.from)} a ${sissDataBr(etapa.to)}`;
    try {
      if (typeof onStep === 'function') onStep(`${rotulo}: entrando no SissOnline…`);
      avisoEtapa(`${rotulo}: entrando no SissOnline…`);
      if (typeof jaciJobUpdate === 'function') jaciJobUpdate('atendimentos', (indice / etapas.length) * 92, rotulo);
      const leitura = await sissNativeAtendimentos({
        user: acesso.user,
        password: acesso.password,
        challenge: acesso.challenge,
        from: etapa.from,
        to: etapa.to,
        codigos: listaCodigos,
        jobKey: typeof sissProximoJob === 'function' ? sissProximoJob('atend') : undefined,
        onStep: mensagem => {
          avisoEtapa(`${rotulo}: ${mensagem}`);
          if (typeof onStep === 'function') onStep(`${rotulo}: ${mensagem}`);
        }
      });
      leituras[indice] = { etapa, etapaInicio, listaCodigos, rotulo, leitura };
    } catch (error) {
      leituras[indice] = { etapa, etapaInicio, listaCodigos, rotulo, erro: String(error && error.message || error) };
    }
  }

  let proximoIndice = 0;
  const totalAbas = Math.max(1, Math.min(etapas.length, typeof sissConcorrenciaSiss === 'function' ? sissConcorrenciaSiss() : 1));
  const trabalhadores = [];
  for (let t = 0; t < totalAbas; t += 1) {
    trabalhadores.push((async () => {
      while (true) {
        const indice = proximoIndice;
        proximoIndice += 1;
        if (indice >= etapas.length) return;
        await buscarEtapa(indice);
      }
    })());
  }
  await Promise.all(trabalhadores);

  for (let indice = 0; indice < etapas.length; indice += 1) {
    const etapa = etapas[indice];
    const obtido = leituras[indice] || { etapa, etapaInicio: Date.now(), listaCodigos: '', rotulo: `Etapa ${indice + 1}`, erro: 'leitura não concluída' };
    const etapaInicio = obtido.etapaInicio || Date.now();
    const listaCodigos = obtido.listaCodigos || (apenas.length ? apenas.join(',') : sissCodigosEtapa(etapa));
    const esperados = String(listaCodigos || '').split(',').filter(Boolean);
    const rotulo = obtido.rotulo || (etapas.length > 1
      ? `Etapa ${indice + 1} de ${etapas.length} — ${sissDataBr(etapa.from)} a ${sissDataBr(etapa.to)}`
      : `Lendo ${sissDataBr(etapa.from)} a ${sissDataBr(etapa.to)}`);
    try {
      if (obtido.erro) throw new Error(obtido.erro);
      const leitura = obtido.leitura;
      const registros = [];
      const vagasPorDia = {};
      leitura.relatorios.forEach(relatorio => {
        if (!relatorio.texto) {
          /* O SISS abriu o relatório, mas o período não tinha movimento.
             Isso não é falha: conta como lido e não entra no aviso. */
          if (relatorio.vazio) {
            const vazioDe = typeof atdIsoDate === 'function' && relatorio.de ? atdIsoDate(relatorio.de) : etapa.from;
            const vazioAte = typeof atdIsoDate === 'function' && relatorio.ate ? atdIsoDate(relatorio.ate) : etapa.to;
            relatoriosOk.add(String(relatorio.codigo || '').toUpperCase());
            registrar(relatorio.codigo, { from: vazioDe, to: vazioAte, registros: 0, vazio: true });
            return;
          }
          if (relatorio.erro) {
            avisos.push(`${rotulo} • ${relatorio.codigo}: ${relatorio.erro}`);
            relatoriosFalhos.add(String(relatorio.codigo || '').toUpperCase());
            registrar(relatorio.codigo, { erro: relatorio.erro });
          }
          return;
        }
        relatoriosLidos += 1;
        relatoriosOk.add(String(relatorio.codigo || '').toUpperCase());
        if (typeof atdParseRelatorio !== 'function') return;
        /* Cada relatório pode ter um período próprio: as listagens de
           agendamento vêm limitadas aos 30 dias em torno de hoje. */
        const relDe = typeof atdIsoDate === 'function' && relatorio.de ? atdIsoDate(relatorio.de) : etapa.from;
        const relAte = typeof atdIsoDate === 'function' && relatorio.ate ? atdIsoDate(relatorio.ate) : etapa.to;
        const parsed = atdParseRelatorio(relatorio.codigo, relatorio.texto, { unidade: state.integrations.siss.unit, from: relDe, to: relAte });
        /* AG0042/AT0000 também trazem as vagas em aberto da agenda. Elas
           alimentam os horários livres do dia, sem virar consulta. */
        (parsed.vagas || []).forEach(vaga => {
          if (!vaga || !vaga.date) return;
          if (!vagasPorDia[vaga.date]) vagasPorDia[vaga.date] = [];
          vagasPorDia[vaga.date].push(vaga);
        });
        if (!parsed.registros.length && !(parsed.vagas || []).length) {
          avisos.push(`${rotulo} • ${relatorio.codigo}: sem linhas úteis`);
          registrar(relatorio.codigo, { from: relDe, to: relAte, registros: 0, erro: 'sem linhas úteis' });
          return;
        }
        registrar(relatorio.codigo, { from: relDe, to: relAte, registros: parsed.registros.length });
        parsed.registros.forEach(registro => registros.push(registro));
      });

      esperados.forEach(codigo => {
        if (relatoriosOk.has(codigo) || relatoriosFalhos.has(codigo)) return;
        relatoriosFalhos.add(codigo);
        avisos.push(`${rotulo} • ${codigo}: não veio na leitura`);
        registrar(codigo, { erro: 'não veio na leitura' });
      });

      /* Guarda as vagas da etapa (substitui o dia inteiro quando o relatório
         trouxe a grade daquele dia). Só os dias próximos interessam à agenda;
         o resto é descartado para o ajuste não crescer sem fim. */
      if (state && state.settings) {
        if (!state.settings.sissSlots || typeof state.settings.sissSlots !== 'object') state.settings.sissSlots = {};
        const desloca = typeof sissDiscoveryAddDays === 'function' ? sissDiscoveryAddDays : iso => iso;
        const de = desloca(hoje, -45);
        const ate = desloca(hoje, 45);
        const dentro = date => date >= de && date <= ate;
        Object.keys(state.settings.sissSlots).forEach(date => {
          if (!dentro(date)) delete state.settings.sissSlots[date];
        });
        Object.keys(vagasPorDia).forEach(date => {
          if (dentro(date)) state.settings.sissSlots[date] = vagasPorDia[date];
        });
      }

      /* Guarda esta etapa agora: se a próxima falhar, o que veio não se perde. */
      if (registros.length) {
        if (typeof sissAtendimentosMerge === 'function') await sissAtendimentosMerge(registros);
        novos += registros.length;
      }
      etapasOk += 1;
      falhasSeguidas = 0;
      etapasDuracao.push({ from: etapa.from, to: etapa.to, ms: Date.now() - etapaInicio, ok: true });
      if (!coberturaOk) coberturaOk = { from: etapa.from, to: etapa.to };
      else {
        if (etapa.from < coberturaOk.from) coberturaOk.from = etapa.from;
        if (etapa.to > coberturaOk.to) coberturaOk.to = etapa.to;
      }
    } catch (error) {
      falhasSeguidas += 1;
      ultimoErro = String(error && error.message || error);
      avisos.push(`${rotulo}: ${ultimoErro}`);
      etapasDuracao.push({ from: etapa.from, to: etapa.to, ms: Date.now() - etapaInicio, ok: false });
      diagAviso('siss', `Leitura dos atendimentos: etapa ${indice + 1} de ${etapas.length} falhou`, {
        periodo: `${sissDataBr(etapa.from)} a ${sissDataBr(etapa.to)}`,
        erro: ultimoErro,
        ms: Date.now() - etapaInicio
      });
      /* As etapas já foram lidas em paralelo; uma etapa que falhou não
         descarta as seguintes que deram certo. */
      if (falhasSeguidas >= 2) {
        avisos.push('A leitura segue com as etapas que deram certo; as anteriores ficaram guardadas.');
      }
    }
  }
  /* O histórico mostra o período inteiro, não só a última etapa. */
  if (typeof sissReportRemember === 'function') {
    historico.forEach((info, codigo) => sissReportRemember(codigo, info));
  }

  const total = typeof sissAtendimentos === 'function' ? sissAtendimentos().length : 0;
  if (avisos.length) {
    diagAviso('siss', `Leitura dos atendimentos terminou com ${avisos.length} aviso${avisos.length === 1 ? '' : 's'}`, {
      etapas: etapas.length,
      etapasOk,
      relatoriosLidos,
      relatoriosFalhos: relatoriosFalhos.size,
      avisos: avisos.slice(0, 10)
    });
  } else {
    diagInfo('siss', 'Leitura dos atendimentos concluída sem avisos', {
      etapas: etapas.length,
      etapasOk,
      relatoriosLidos,
      linhas: novos,
      totalGuardado: total,
      ms: Date.now() - iniciadoEm
    });
  }
  if (!etapasOk) {
    if (typeof jaciJobFinish === 'function') jaciJobFinish('atendimentos', ultimoErro || 'A leitura não terminou', false);
    throw new Error(ultimoErro || 'A leitura dos atendimentos não terminou.');
  }
  if (typeof jaciJobFinish === 'function') {
    jaciJobFinish('atendimentos', `${total.toLocaleString('pt-BR')} atendimento(s) guardado(s)`, true);
  }

  if (state && state.settings) {
    /* A cobertura é o que foi realmente lido somado ao que já existia. Uma
       etapa que falhou não pode fingir que o período inteiro está completo. */
    const anteriorDe = state.settings.sissAtendimentosFrom || '';
    const anteriorAte = state.settings.sissAtendimentosTo || '';
    const lidoDe = coberturaOk ? coberturaOk.from : inicio;
    const lidoAte = coberturaOk ? coberturaOk.to : fim;
    state.settings.sissAtendimentosDate = new Date().toISOString();
    state.settings.sissAtendimentosFrom = anteriorDe && anteriorDe < lidoDe ? anteriorDe : lidoDe;
    state.settings.sissAtendimentosTo = anteriorAte && anteriorAte > lidoAte ? anteriorAte : lidoAte;
    state.settings.sissDownloadStats = {
      at: new Date().toISOString(),
      ms: Date.now() - iniciadoEm,
      etapas: etapas.length,
      etapasOk,
      relatoriosLidos,
      relatoriosFalhos: relatoriosFalhos.size,
      falhos: [...relatoriosFalhos],
      etapasDuracao
    };
    if (typeof savePrefs === 'function') savePrefs();
  }

  return {
    ok: true,
    novos,
    total,
    avisos,
    etapas: etapas.length,
    etapasOk,
    relatoriosLidos,
    relatoriosFalhos: relatoriosFalhos.size,
    duracaoMs: Date.now() - iniciadoEm,
    from: inicio,
    to: fim
  };
}
