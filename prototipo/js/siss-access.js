'use strict';

/* ============================================================
   Teste real de acesso ao SissOnline
   ============================================================
   O botão antigo só verificava se o site respondia. Este teste entra
   de verdade com o cartão, a senha e o desafio, lê a agenda, os
   atendimentos, os cadastros e o painel de procedimentos, e guarda em
   `caps` o que cada conta alcançou. Assim o Jaci sabe o que pedir para
   a conta principal e o que deixar para a conta de apoio.
   ============================================================ */

const SISS_ACESSO_ROTULOS = {
  agenda: 'Agenda',
  atendimentos: 'Atendimentos',
  cadastros: 'Cadastros',
  duplicidades: 'Duplicidades',
  procedimentos: 'Procedimentos (Power BI)'
};

function sissAcessoAddDias(iso, dias) {
  const data = new Date(`${iso}T12:00:00`);
  data.setDate(data.getDate() + Number(dias || 0));
  const p = n => String(n).padStart(2, '0');
  return `${data.getFullYear()}-${p(data.getMonth() + 1)}-${p(data.getDate())}`;
}

async function sissAcessoOcupado() {
  const host = typeof sissNativeHost === 'function' ? sissNativeHost() : null;
  if (!host) return false;
  const estados = [];
  try { estados.push(String(await host.CaptureState())); } catch { /* sem estado */ }
  try { estados.push(String(await host.CadastroState())); } catch { /* sem estado */ }
  try { estados.push(String(await host.AtendimentosState())); } catch { /* sem estado */ }
  return estados.some(estado => estado === 'running');
}

function sissAcessoCodigosDaConta(slot) {
  const todos = typeof SISS_ATENDIMENTOS_CODIGOS !== 'undefined' ? SISS_ATENDIMENTOS_CODIGOS : [];
  /* O PC0005 abre no SISS, mas o Report Viewer fica sem responder na conta
     de apoio. Ele é testado na principal, onde falha rápido por não estar
     na lista; na apoio, fica marcado como não testado para não prender a
     sessão por vinte minutos. */
  if (slot === 'apoio') return todos.filter(codigo => codigo !== 'PC0005');
  return todos.slice();
}

function sissAcessoDelegacao(capsTestada, capsOutra, testadaSlot) {
  const linhas = [];
  const outraRole = testadaSlot === 'apoio' ? 'principal' : 'apoio';
  ['agenda', 'atendimentos', 'cadastros', 'duplicidades', 'procedimentos'].forEach(cap => {
    if (capsTestada && capsTestada[cap] === false) {
      const rotulo = SISS_ACESSO_ROTULOS[cap] || cap;
      if (capsOutra && capsOutra[cap] === true) {
        linhas.push({ tipo: 'outra', texto: `${rotulo}: ${outraRole}` });
      } else {
        linhas.push({ tipo: 'sem', texto: `${rotulo}: nenhuma conta confirmou` });
      }
    }
  });
  const codigosTestada = typeof sissCapsAtendimentoCodigos === 'function' ? sissCapsAtendimentoCodigos(capsTestada) : {};
  const codigosOutra = typeof sissCapsAtendimentoCodigos === 'function' ? sissCapsAtendimentoCodigos(capsOutra) : {};
  Object.keys(codigosTestada).forEach(codigo => {
    if (codigosTestada[codigo] !== false) return;
    if (codigosOutra[codigo] === true) {
      linhas.push({ tipo: 'outra', texto: `${codigo}: ${outraRole}` });
    } else if (codigosOutra[codigo] === false) {
      linhas.push({ tipo: 'sem', texto: `${codigo}: nenhuma conta confirmou` });
    } else {
      linhas.push({ tipo: 'sem', texto: `${codigo}: ainda não testado na outra conta` });
    }
  });
  return linhas;
}

async function sissTestarAcesso({ slot = 'principal', user, password, challenge, codigos, onStep } = {}) {
  if (state.sissAccessTesting) {
    toast('Já existe um teste de acesso em andamento.', 'error');
    return null;
  }
  const conta = typeof sissAccountRead === 'function' ? sissAccountRead(slot) : null;
  const acesso = {
    user: String(user || (conta && conta.user) || '').trim(),
    password: String(password !== undefined && password !== null ? password : (conta && conta.password) || ''),
    challenge: String(challenge !== undefined && challenge !== null ? challenge : (conta && conta.challenge) || '')
  };
  if (!acesso.user || !acesso.password || !acesso.challenge) {
    toast(`A conta ${slot === 'apoio' ? 'de apoio' : 'principal'} está incompleta. Preencha usuário, senha e desafio.`, 'error');
    return null;
  }
  if (typeof sissChallengeValid === 'function' && !sissChallengeValid(acesso.challenge)) {
    toast('O desafio precisa ter as 16 células do cartão.', 'error');
    return null;
  }
  if (typeof sissNativeAvailable !== 'function' || !sissNativeAvailable()) {
    toast('O teste real do SissOnline só funciona no Jaci instalado.', 'error');
    return null;
  }
  if (await sissAcessoOcupado()) {
    toast('Já existe uma leitura do SissOnline em andamento. Espere terminar e tente de novo.', 'error');
    return null;
  }

  state.sissAccessTesting = true;
  const jobId = 'siss-acesso';
  const inicio = Date.now();
  const passo = mensagem => {
    if (typeof onStep === 'function') onStep(mensagem);
    if (typeof jaciJobUpdate === 'function') jaciJobUpdate(jobId, null, mensagem);
  };
  if (typeof jaciJobStart === 'function') {
    jaciJobStart(jobId, `Testando a conta ${slot === 'apoio' ? 'de apoio' : 'principal'}`);
  }

  const resultado = {
    ok: false,
    slot,
    user: acesso.user,
    inicio: new Date().toISOString(),
    fim: '',
    ms: 0,
    itens: [],
    caps: {},
    faltando: []
  };
  const capsAtuais = conta && conta.caps ? conta.caps : {};
  const anotar = (cap, ok, extra) => {
    resultado.caps[cap] = Boolean(ok);
    if (extra && typeof extra === 'object') Object.assign(resultado.caps, extra);
    if (typeof sissMarkCapability === 'function') sissMarkCapability(acesso.user, cap, ok, extra || null);
  };
  const item = (key, label, ok, detalhe) => {
    resultado.itens.push({ key, label, ok: ok === null ? null : Boolean(ok), detalhe: String(detalhe || '') });
    if (ok === false) resultado.faltando.push(label);
  };

  try {
    const hoje = typeof TODAY !== 'undefined' && TODAY ? TODAY : new Date().toISOString().slice(0, 10);

    passo('Conferindo a agenda no SissOnline…');
    try {
      await sissNativeCapture({
        user: acesso.user,
        password: acesso.password,
        challenge: acesso.challenge,
        from: sissAcessoAddDias(hoje, -7),
        to: sissAcessoAddDias(hoje, 1),
        onStep: passo
      });
      anotar('agenda', true);
      item('agenda', 'Agenda', true, 'Login e relatório AG0005 lidos.');
    } catch (error) {
      const detalhe = String(error && error.message || error);
      anotar('agenda', false);
      item('agenda', 'Agenda', false, detalhe);
    }

    passo('Conferindo os atendimentos no SissOnline…');
    const listaCodigos = Array.isArray(codigos) && codigos.length ? codigos : sissAcessoCodigosDaConta(slot);
    const mapa = {};
    let relatorios = [];
    let erroAtendimentos = '';
    try {
      const resposta = await sissNativeAtendimentos({
        user: acesso.user,
        password: acesso.password,
        challenge: acesso.challenge,
        from: sissAcessoAddDias(hoje, -7),
        to: hoje,
        codigos: listaCodigos.join(','),
        onStep: passo,
        pullText: false,
        markCaps: false
      });
      relatorios = resposta.relatorios || [];
    } catch (error) {
      erroAtendimentos = String(error && error.message || error);
    }
    listaCodigos.forEach(codigo => {
      const relatorio = relatorios.find(item => item && item.codigo === codigo);
      mapa[codigo] = Boolean(relatorio && !relatorio.erro && (Number(relatorio.chars) > 0 || String(relatorio.texto || '').length > 0));
    });
    /* Quando a sessão interna nem abriu, nenhum código foi realmente
       testado. Não apaga o que já estava comprovado: mostra "não testado" e
       deixa a próxima tentativa confirmar. */
    const falhaGlobal = Boolean(erroAtendimentos) && relatorios.length === 0;
    const mapaFinal = Object.assign({}, typeof sissCapsAtendimentoCodigos === 'function' ? sissCapsAtendimentoCodigos(capsAtuais) : {}, mapa);
    if (falhaGlobal) {
      Object.keys(mapaFinal).forEach(codigo => {
        if (mapaFinal[codigo] === false && (capsAtuais.atendimentosCodigos || {})[codigo] === true) {
          mapaFinal[codigo] = true;
        }
      });
    }
    /* A conta de apoio abre o PC0005, mas o Report Viewer fica travado. O
       teste não repete essa espera; registra como sem acesso confirmado. */
    if (slot === 'apoio' && !listaCodigos.includes('PC0005')) mapaFinal.PC0005 = false;
    const algumAtendimento = falhaGlobal ? null : listaCodigos.some(codigo => mapa[codigo] === true);
    if (falhaGlobal) {
      resultado.caps.atendimentos = capsAtuais.atendimentos === true;
      resultado.caps.atendimentosCodigos = mapaFinal;
    } else {
      anotar('atendimentos', algumAtendimento, { atendimentosCodigos: mapaFinal });
    }
    const lidos = listaCodigos.filter(codigo => mapa[codigo] === true);
    const semAcesso = listaCodigos.filter(codigo => mapa[codigo] !== true);
    item('atendimentos', 'Atendimentos', algumAtendimento,
      erroAtendimentos || `${lidos.length}/${listaCodigos.length} relatórios lidos${semAcesso.length ? `; sem ${semAcesso.join(', ')}` : ''}.`);
    if (!falhaGlobal && algumAtendimento && semAcesso.length) resultado.faltando.push(`Atendimentos: sem ${semAcesso.join(', ')}`);
    if (slot === 'apoio' && !listaCodigos.includes('PC0005')) {
      resultado.itens.push({
        key: 'pc0005',
        label: 'PC0005',
        ok: null,
        detalhe: 'Não testado nesta conta: na última tentativa o SissOnline travou o relatório por mais de dez minutos.'
      });
      resultado.faltando.push('PC0005 não testado');
    }

    passo('Conferindo os cadastros do Power BI…');
    let arquivosCadastro = {};
    try {
      const resposta = await sissNativeCadastros({
        user: acesso.user,
        password: acesso.password,
        challenge: acesso.challenge,
        alvo: 'todos',
        onStep: passo,
        pullText: false,
        markCaps: false
      });
      const chaves = new Set((resposta.arquivos || []).map(item => item.chave));
      arquivosCadastro = {
        cadastro: chaves.has('cadastro'),
        condicoes: chaves.has('condicoes'),
        usuario: chaves.has('usuario'),
        duplicidades: chaves.has('duplicidades')
      };
      const arquivosFinal = Object.assign({}, capsAtuais.cadastrosArquivos || {}, arquivosCadastro);
      const cadastroOk = arquivosCadastro.cadastro || arquivosCadastro.condicoes || arquivosCadastro.usuario;
      const duplicidadesOk = arquivosCadastro.duplicidades;
      anotar('cadastros', cadastroOk, { cadastrosArquivos: arquivosFinal });
      anotar('duplicidades', duplicidadesOk, { cadastrosArquivos: arquivosFinal });
      const quantos = ['cadastro', 'condicoes', 'usuario'].filter(chave => arquivosCadastro[chave]).length;
      const faltando = (resposta.info && resposta.info.faltando) || [];
      item('cadastros', 'Cadastros', cadastroOk,
        `${quantos}/3 arquivos lidos${faltando.length ? `; o SISS não mostrou ${faltando.join(', ')}` : ''}.`);
      if (cadastroOk && quantos < 3) resultado.faltando.push(`Cadastros: ${quantos}/3`);
      item('duplicidades', 'Duplicidades', duplicidadesOk,
        duplicidadesOk ? 'Relatório de duplicidades lido.' : 'O SISS não mostrou o relatório de duplicidades para esta conta.');
    } catch (error) {
      const detalhe = String(error && error.message || error);
      anotar('cadastros', false);
      anotar('duplicidades', false);
      item('cadastros', 'Cadastros', false, detalhe);
      item('duplicidades', 'Duplicidades', false, detalhe);
    }

    passo('Conferindo o painel de procedimentos…');
    try {
      const resposta = await sissNativeCadastros({
        user: acesso.user,
        password: acesso.password,
        challenge: acesso.challenge,
        alvo: 'procedimentos',
        onStep: passo,
        pullText: false,
        markCaps: false
      });
      const ok = (resposta.arquivos || []).some(item => item && item.chave === 'procedimentos');
      anotar('procedimentos', ok);
      item('procedimentos', 'Procedimentos (Power BI)', ok,
        ok ? 'Painel de procedimentos lido.' : 'O SissOnline não devolveu o painel de procedimentos.');
    } catch (error) {
      anotar('procedimentos', false);
      item('procedimentos', 'Procedimentos (Power BI)', false, String(error && error.message || error));
    }

    resultado.ok = resultado.itens.some(item => item.ok === true);
  } finally {
    resultado.ms = Date.now() - inicio;
    resultado.fim = new Date().toISOString();
    state.sissAccessTesting = false;
    if (typeof jaciJobFinish === 'function') {
      const resumo = resultado.faltando.length
        ? `Acesso conferido; sem ${resultado.faltando.join(', ')}`
        : 'Acesso conferido por inteiro';
      jaciJobFinish(jobId, resumo, resultado.ok);
    }
    if (slot === 'principal') {
      state.integrations.siss.status = resultado.ok ? 'connected' : 'erro';
      state.integrations.siss.lastSync = typeof stampNow === 'function' ? stampNow() : new Date().toISOString();
      state.integrations.siss.accessTest = {
        at: resultado.fim,
        slot,
        ok: resultado.ok,
        ms: resultado.ms,
        caps: resultado.caps,
        faltando: resultado.faltando
      };
      if (typeof savePrefs === 'function') savePrefs();
    }
    if (typeof addLog === 'function') {
      addLog('Sistema', `Testou o acesso da conta ${slot === 'apoio' ? 'de apoio' : 'principal'} no SissOnline`, 'Integrações');
    }
    if (state.page === 'config' && state.settingsTab === 'integracoes' && typeof render === 'function') render(true);
  }
  return resultado;
}

function sissAcessoItemStatus(ok) {
  if (ok === null) return '<span class="tag gray">não testado</span>';
  return ok ? '<span class="tag green">ok</span>' : '<span class="tag clay">sem acesso</span>';
}

function sissMostrarResultadoAcesso(resultado) {
  if (!resultado) return;
  const role = resultado.slot === 'apoio' ? 'Conta de apoio' : 'Conta principal';
  const outraSlot = resultado.slot === 'apoio' ? 'principal' : 'apoio';
  const outraRole = outraSlot === 'apoio' ? 'conta de apoio' : 'conta principal';
  const outra = typeof sissAccountRead === 'function' ? sissAccountRead(outraSlot) : null;
  const capsTestada = resultado.caps || {};
  const capsOutra = outra && outra.caps ? outra.caps : {};
  const delegacao = sissAcessoDelegacao(capsTestada, capsOutra, resultado.slot);
  const linhas = resultado.itens.map(item => `<tr>
    <td class="strong">${esc(item.label)}</td>
    <td>${sissAcessoItemStatus(item.ok)}</td>
    <td class="small muted">${esc(item.detalhe || '—')}</td>
  </tr>`).join('');
  const delegacaoHtml = delegacao.length
    ? `<ul class="siss-access-list">${delegacao.map(linha => `<li class="${linha.tipo === 'outra' ? 'is-other' : 'is-none'}">${esc(linha.texto)}</li>`).join('')}</ul>`
    : '<p class="small muted">Esta conta alcançou tudo o que foi testado.</p>';
  const segundos = Math.max(1, Math.round(Number(resultado.ms || 0) / 1000));
  const tempo = segundos < 60 ? `${segundos}s` : `${Math.floor(segundos / 60)} min ${segundos % 60}s`;
  showModal({
    title: `Acesso conferido — ${role}`,
    size: 'modal-md',
    body: `<div class="stack">
      <div class="note">${icon(resultado.ok ? 'check-circle' : 'alert-circle')}<span><strong>${esc(role)}</strong> ${resultado.ok ? 'entrou no SissOnline e leu os relatórios abaixo.' : 'não conseguiu ler nenhum relatório. Confira o cartão, a senha e o desafio.'}</span></div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Recurso</th><th>Resultado</th><th>Detalhe</th></tr></thead>
          <tbody>${linhas}</tbody>
        </table>
      </div>
      <div>
        <strong>${resultado.slot === 'principal' ? 'O que fica para a conta de apoio' : 'Comparação com a conta principal'}</strong>
        ${delegacaoHtml}
      </div>
      <p class="small muted">Teste feito em ${esc(fmtStamp(resultado.fim || Date.now()))} • ${esc(tempo)}. As capacidades ficam guardadas neste computador e não incluem senha nem desafio.</p>
    </div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>
      ${outra ? `<button class="btn btn-primary" data-action="siss-test-access" data-slot="${outraSlot}" type="button">${icon('refresh')}Testar ${esc(outraRole)}</button>` : ''}`
  });
}

async function sissTestarContaSalva(slot = 'principal') {
  const conta = typeof sissAccountRead === 'function' ? sissAccountRead(slot) : null;
  if (!conta || !conta.user) {
    toast(`A conta ${slot === 'apoio' ? 'de apoio' : 'principal'} ainda não está salva.`, 'error');
    return null;
  }
  if (typeof sissAccessComplete === 'function' && !sissAccessComplete(conta)) {
    toast(`A conta ${slot === 'apoio' ? 'de apoio' : 'principal'} está incompleta. Preencha usuário, senha e desafio.`, 'error');
    return null;
  }
  const resultado = await sissTestarAcesso({
    slot,
    user: conta.user,
    password: conta.password,
    challenge: conta.challenge,
    codigos: sissAcessoCodigosDaConta(slot)
  });
  if (resultado) sissMostrarResultadoAcesso(resultado);
  return resultado;
}
