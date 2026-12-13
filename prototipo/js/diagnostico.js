'use strict';

/* ============================================================
   Registro técnico (diagnóstico)
   ============================================================
   Cada linha responde a uma pergunta prática: o que o Jaci tentou
   fazer, quando, quanto tempo levou e o que voltou do SissOnline,
   do motor do WhatsApp ou do host. É o lugar para descobrir por que
   uma carga não veio, o que foi pulado e por quê, e o que falhou
   sem aparecer na tela.

   O que NUNCA é gravado:
   - nomes, endereços, CNS, CPF, telefone ou qualquer dado de pessoa;
   - senha, cartão, desafio, token, conteúdo de mensagem ou de arquivo;
   - conteúdo de planilhas e backups.
   Só entram contagens, códigos de relatório, períodos, duração,
   versões e a mensagem técnica do erro, já higienizada.

   O registro fica neste computador (localStorage), limitado a 800
   linhas; as mais antigas saem sozinhas. Nada é enviado para fora.
   ============================================================ */

const JACI_DIAG_KEY = 'jaci-registro-tecnico-v1';
const JACI_DIAG_MAX = 800;

const JACI_DIAG_AREAS = [
  ['app', 'Aplicativo'],
  ['siss', 'SISS'],
  ['base', 'Base local'],
  ['importacao', 'Importação'],
  ['agenda', 'Agenda'],
  ['whatsapp', 'WhatsApp'],
  ['regras', 'Regras'],
  ['backup', 'Backup'],
  ['relatorios', 'Relatórios']
];

let JACI_DIAG_CACHE = null;
let jaciDiagSaveTimer = 0;
let jaciDiagBindingFeito = false;

/* ---------- Higienização ---------- */

function jaciDiagLimparTexto(value, limite) {
  let texto = String(value == null ? '' : value)
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  /* CPF (11 dígitos, com ou sem separadores) e CNS (15 dígitos). */
  texto = texto.replace(/\b\d{3}[.\s]?\d{3}[.\s]?\d{3}-?\d{2}\b/g, '[CPF]');
  texto = texto.replace(/\b\d{15}\b/g, '[CNS]');
  /* Telefones com DDD, fixos ou celulares, com ou sem 55. */
  texto = texto.replace(/(?:\+?55[\s-]?)?(?:\(?\d{2}\)?[\s-]?)?9?\d{4}[\s-]?\d{4}\b/g, '[telefone]');
  /* E-mail: o domínio ajuda a diagnosticar; o nome, não. */
  texto = texto.replace(/([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g, '$1***@$2');
  return texto.slice(0, Math.max(40, Number(limite) || 320));
}

function jaciDiagDetalhe(valor, profundidade) {
  const nivel = Number(profundidade) || 0;
  if (valor === undefined || valor === null || valor === '') return undefined;
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : undefined;
  if (typeof valor === 'boolean') return valor;
  if (typeof valor === 'string') return jaciDiagLimparTexto(valor);
  if (nivel >= 2) return jaciDiagLimparTexto(JSON.stringify(valor));
  if (Array.isArray(valor)) {
    return valor.slice(0, 10)
      .map(item => jaciDiagDetalhe(item, nivel + 1))
      .filter(item => item !== undefined);
  }
  if (typeof valor === 'object') {
    const saida = {};
    Object.keys(valor).slice(0, 12).forEach(chave => {
      const item = jaciDiagDetalhe(valor[chave], nivel + 1);
      if (item !== undefined) saida[jaciDiagLimparTexto(chave, 40)] = item;
    });
    return Object.keys(saida).length ? saida : undefined;
  }
  return undefined;
}

function jaciDiagDetalhes(extra) {
  const limpo = jaciDiagDetalhe(extra, 0);
  return limpo && typeof limpo === 'object' && !Array.isArray(limpo) ? limpo : null;
}

/* ---------- Persistência ---------- */

function jaciDiagCarregar() {
  if (JACI_DIAG_CACHE) return JACI_DIAG_CACHE;
  const lista = [];
  try {
    const bruto = localStorage.getItem(JACI_DIAG_KEY);
    const salvo = bruto ? JSON.parse(bruto) : null;
    if (Array.isArray(salvo)) {
      salvo.forEach(item => {
        if (!item || !item.at || !item.msg) return;
        const nivel = ['info', 'aviso', 'erro'].includes(item.lvl) ? item.lvl : 'info';
        lista.push({
          at: String(item.at),
          lvl: nivel,
          area: String(item.area || 'app'),
          msg: jaciDiagLimparTexto(item.msg),
          det: jaciDiagDetalhes(item.det),
          ms: Number.isFinite(Number(item.ms)) ? Number(item.ms) : undefined
        });
      });
    }
  } catch (error) { /* registro corrompido: começa vazio */ }
  JACI_DIAG_CACHE = lista.slice(-JACI_DIAG_MAX);
  return JACI_DIAG_CACHE;
}

function jaciDiagPersistir() {
  clearTimeout(jaciDiagSaveTimer);
  jaciDiagSaveTimer = setTimeout(jaciDiagFlush, 1200);
}

function jaciDiagFlush() {
  clearTimeout(jaciDiagSaveTimer);
  jaciDiagSaveTimer = 0;
  try {
    localStorage.setItem(JACI_DIAG_KEY, JSON.stringify(jaciDiagCarregar().slice(-JACI_DIAG_MAX)));
  } catch (error) {
    /* Sem espaço: mantém a sessão atual em memória. */
  }
}

function jaciDiagGravar(nivel, area, mensagem, extra) {
  try {
    const lista = jaciDiagCarregar();
    const item = {
      at: new Date().toISOString(),
      lvl: nivel === 'erro' || nivel === 'aviso' ? nivel : 'info',
      area: String(area || 'app'),
      msg: jaciDiagLimparTexto(mensagem, 400),
      det: jaciDiagDetalhes(extra)
    };
    if (extra && Number.isFinite(Number(extra.ms))) item.ms = Math.max(0, Math.round(Number(extra.ms)));
    if (item.det && item.det.ms !== undefined) delete item.det.ms;
    lista.push(item);
    if (lista.length > JACI_DIAG_MAX) lista.splice(0, lista.length - JACI_DIAG_MAX);
    jaciDiagPersistir();
    if (item.lvl === 'erro') console.warn('[registro]', item.area, item.msg, item.det || '');
    else if (item.lvl === 'aviso') console.info('[registro]', item.area, item.msg, item.det || '');
    return item;
  } catch (error) {
    return null;
  }
}

/* Nomes curtos usados nos pontos de instrumentação. */
function diagInfo(area, mensagem, extra) { return jaciDiagGravar('info', area, mensagem, extra); }
function diagAviso(area, mensagem, extra) { return jaciDiagGravar('aviso', area, mensagem, extra); }
function diagErro(area, mensagem, extra) { return jaciDiagGravar('erro', area, mensagem, extra); }

/* Repetições: o mesmo problema visto de 25 em 25 segundos não pode
   empurrar o resto do registro para fora. A primeira ocorrência entra
   na hora; as seguintes, só depois da janela. */
const JACI_DIAG_VISTOS = new Map();
function diagUmaVez(chave, minutos, nivel, area, mensagem, extra) {
  const agora = Date.now();
  const id = String(chave || mensagem || area || 'geral');
  const ultimo = JACI_DIAG_VISTOS.get(id) || 0;
  if (agora - ultimo < Math.max(1, Number(minutos) || 10) * 60000) return null;
  JACI_DIAG_VISTOS.set(id, agora);
  const gravar = nivel === 'erro' ? diagErro : nivel === 'aviso' ? diagAviso : diagInfo;
  return gravar(area, mensagem, extra);
}

function jaciDiagMensagemErro(error) {
  if (!error) return 'erro sem detalhe';
  if (typeof error === 'string') return jaciDiagLimparTexto(error);
  const partes = [];
  if (error.message) partes.push(String(error.message));
  if (error.name && !/^Error$/.test(error.name)) partes.push(`(${error.name})`);
  return jaciDiagLimparTexto(partes.join(' ') || String(error));
}

/* Uma operação com começo e fim. Devolve um objeto para o chamador
   registrar etapas, sucesso, aviso ou falha uma única vez. */
function diagOp(area, acao, extra) {
  const inicio = Date.now();
  const base = Object.assign({}, extra || {});
  let fechada = false;
  diagInfo(area, `${acao} — iniciado`, base);
  return {
    inicio,
    etapa(mensagem, detalhe) {
      if (fechada) return;
      diagInfo(area, `${acao}: ${mensagem}`, detalhe);
    },
    ok(mensagem, detalhe) {
      if (fechada) return;
      fechada = true;
      diagInfo(area, `${acao} — concluído${mensagem ? `: ${mensagem}` : ''}`,
        Object.assign({}, base, detalhe || {}, { ms: Date.now() - inicio }));
    },
    aviso(mensagem, detalhe) {
      if (fechada) return;
      fechada = true;
      diagAviso(area, `${acao} — ${mensagem}`,
        Object.assign({}, base, detalhe || {}, { ms: Date.now() - inicio }));
    },
    falhou(error, detalhe) {
      if (fechada) return;
      fechada = true;
      diagErro(area, `${acao} — falhou: ${jaciDiagMensagemErro(error)}`,
        Object.assign({}, base, detalhe || {}, { ms: Date.now() - inicio }));
    }
  };
}

/* ---------- Leitura e exportação ---------- */

function jaciDiagEntradas() {
  return jaciDiagCarregar().slice().reverse();
}

function jaciDiagStats() {
  const lista = jaciDiagCarregar();
  const desde = Date.now() - 24 * 3600000;
  const recentes = lista.filter(item => {
    const quando = new Date(item.at).getTime();
    return Number.isFinite(quando) && quando >= desde;
  });
  const erros = recentes.filter(item => item.lvl === 'erro');
  const avisos = recentes.filter(item => item.lvl === 'aviso');
  const ultimaFalha = lista.slice().reverse().find(item => item.lvl === 'erro');
  return {
    total: lista.length,
    erros24h: erros.length,
    avisos24h: avisos.length,
    ultimaFalha: ultimaFalha ? ultimaFalha.at : '',
    primeiro: lista.length ? lista[0].at : '',
    ultimo: lista.length ? lista[lista.length - 1].at : ''
  };
}

function jaciDiagLimpar() {
  JACI_DIAG_CACHE = [];
  try { localStorage.removeItem(JACI_DIAG_KEY); } catch (error) { /* nada a fazer */ }
}

function jaciDiagAreaRotulo(area) {
  const achado = JACI_DIAG_AREAS.find(item => item[0] === area);
  return achado ? achado[1] : String(area || 'Aplicativo');
}

function jaciDiagDataHora(iso, comSegundos) {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return String(iso || '');
  const dia = String(data.getDate()).padStart(2, '0');
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const hora = String(data.getHours()).padStart(2, '0');
  const minuto = String(data.getMinutes()).padStart(2, '0');
  const base = `${dia}/${mes}/${data.getFullYear()} ${hora}h${minuto}`;
  if (!comSegundos) return base;
  return `${base}:${String(data.getSeconds()).padStart(2, '0')}`;
}

function jaciDiagDuracao(ms) {
  const total = Math.max(0, Math.round(Number(ms) || 0));
  if (!total) return '';
  if (total < 1000) return `${total} ms`;
  if (total < 60000) return `${(total / 1000).toFixed(total < 10000 ? 1 : 0).replace('.', ',')}s`;
  const minutos = Math.floor(total / 60000);
  const segundos = Math.round((total % 60000) / 1000);
  return segundos ? `${minutos} min ${segundos}s` : `${minutos} min`;
}

function jaciDiagVersao() {
  try {
    const node = document.getElementById('app-version');
    const texto = node ? String(node.textContent || '') : '';
    const achado = texto.match(/\d+\.\d+(?:\.\d+)*(?:\.\d+)?/);
    if (achado) return achado[0];
  } catch (error) { /* sem rodapé */ }
  return '';
}

function jaciDiagAmbiente() {
  const linhas = [];
  try {
    const versao = jaciDiagVersao();
    if (versao) linhas.push(`Versão do Jaci: ${versao}`);
    const instalado = Boolean(window.chrome && window.chrome.webview && window.chrome.webview.hostObjects);
    linhas.push(`Execução: ${instalado ? 'aplicativo instalado' : 'navegador de prévia'}`);
    linhas.push(`Plataforma: ${navigator.userAgent || 'desconhecida'}`);
    linhas.push(`Idioma: ${navigator.language || ''}${navigator.languages ? ` (${navigator.languages.join(', ')})` : ''}`);
    if (window.__jaciBoot && window.__jaciBoot.ms) linhas.push(`Abertura: ${(window.__jaciBoot.ms / 1000).toFixed(1).replace('.', ',')}s`);
    if (typeof LARGE_BASE_META !== 'undefined' && LARGE_BASE_META) {
      linhas.push(`Base de cadastros: ${Number(LARGE_BASE_META.total || 0).toLocaleString('pt-BR')} pessoas`);
    }
    if (typeof PATIENTS !== 'undefined') linhas.push(`Cadastros na tela: ${PATIENTS.length.toLocaleString('pt-BR')}`);
    if (typeof EVENTS !== 'undefined') linhas.push(`Agenda na tela: ${EVENTS.length.toLocaleString('pt-BR')} compromissos`);
    if (typeof state !== 'undefined' && state) {
      const modo = state.dataMode || 'siss';
      linhas.push(`Modo de dados: ${modo === 'empty' ? 'em branco' : modo === 'demo' ? 'fictício' : 'SISS'}`);
      const siss = (state.integrations && state.integrations.siss) || {};
      if (siss.status || siss.lastSync) {
        linhas.push(`Integração SISS: ${siss.status || 'sem estado'}${siss.lastSync ? ` • última busca ${siss.lastSync}` : ''}`);
      }
      const wa = state.wa || {};
      const contas = Array.isArray(wa.sessions) ? wa.sessions.filter(item => item && item.connected).length : 0;
      linhas.push(`WhatsApp: motor ${wa.engine && wa.engine.ready ? 'pronto' : 'parado'} • ${contas} conta${contas === 1 ? '' : 's'} conectada${contas === 1 ? '' : 's'}`);
    }
  } catch (error) {
    linhas.push(`Ambiente indisponível: ${jaciDiagMensagemErro(error)}`);
  }
  return linhas;
}

function jaciDiagTextoExport() {
  const linhas = [];
  linhas.push('Jaci — registro técnico');
  linhas.push(`Gerado em: ${jaciDiagDataHora(new Date().toISOString(), true)}`);
  jaciDiagAmbiente().forEach(linha => linhas.push(linha));
  linhas.push('');
  linhas.push('Cada linha: quando • nível • área • o que o Jaci fez — resultado • detalhes técnicos.');
  linhas.push('Não contém nomes, endereços, CNS, CPF, telefone, senha nem conteúdo de arquivos.');
  linhas.push('');
  const lista = jaciDiagCarregar();
  if (!lista.length) linhas.push('(sem registros)');
  lista.forEach(item => {
    const detalhes = item.det && Object.keys(item.det).length
      ? ` — ${Object.keys(item.det).map(chave => `${chave}=${Array.isArray(item.det[chave]) ? item.det[chave].join('|') : item.det[chave]}`).join('; ')}`
      : '';
    const duracao = item.ms ? ` (${jaciDiagDuracao(item.ms)})` : '';
    linhas.push(`[${jaciDiagDataHora(item.at, true)}] [${item.lvl}] ${jaciDiagAreaRotulo(item.area)} • ${item.msg}${duracao}${detalhes}`);
  });
  return linhas.join('\r\n');
}

/* ---------- Interface: filtros e ações ---------- */

function jaciDiagNormalizar(texto) {
  return String(texto == null ? '' : texto)
    .normalize ? String(texto == null ? '' : texto).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    : String(texto == null ? '' : texto).toLowerCase();
}

function jaciDiagPeriodoInicio(periodo) {
  if (periodo === 'tudo') return 0;
  const dias = periodo === '7' ? 7 : periodo === '30' ? 30 : 1;
  const inicio = new Date();
  inicio.setHours(0, 0, 0, 0);
  inicio.setDate(inicio.getDate() - (dias - 1));
  return inicio.getTime();
}

function jaciDiagFiltrar() {
  const caixa = document.querySelector('[data-diag-toolbar]');
  if (!caixa) return;
  const nivel = caixa.dataset.diagNivelAtual || 'todos';
  const area = (caixa.querySelector('[data-diag-area]') || {}).value || 'todas';
  const periodo = (caixa.querySelector('[data-diag-periodo]') || {}).value || '7';
  const busca = jaciDiagNormalizar(((caixa.querySelector('[data-diag-busca]') || {}).value) || '').trim();
  const desde = jaciDiagPeriodoInicio(periodo);
  let visiveis = 0;
  const linhas = document.querySelectorAll('[data-diag-row]');
  linhas.forEach(linha => {
    const quando = new Date(linha.dataset.diagRow || 0).getTime();
    let mostrar = true;
    if (quando && desde && quando < desde) mostrar = false;
    if (mostrar && nivel !== 'todos' && linha.dataset.diagLvl !== nivel) mostrar = false;
    if (mostrar && area !== 'todas' && linha.dataset.diagArea !== area) mostrar = false;
    if (mostrar && busca && !String(linha.dataset.diagBusca || '').includes(busca)) mostrar = false;
    linha.hidden = !mostrar;
    if (mostrar) visiveis += 1;
  });
  /* Os detalhes abertos fecham quando o filtro muda, para não sobrar
     painel de uma linha que saiu da vista. */
  document.querySelectorAll('[data-diag-det]').forEach(detalhe => { detalhe.hidden = true; });
  const contagem = document.querySelector('[data-diag-visiveis]');
  if (contagem) contagem.textContent = `${visiveis} de ${linhas.length}`;
  const vazio = document.querySelector('[data-diag-vazio]');
  if (vazio) vazio.hidden = visiveis > 0 || !linhas.length;
}

function jaciDiagAtualizarBotoes() {
  const caixa = document.querySelector('[data-diag-toolbar]');
  if (!caixa) return;
  const nivel = caixa.dataset.diagNivelAtual || 'todos';
  caixa.querySelectorAll('[data-diag-nivel]').forEach(botao => {
    const ativo = botao.dataset.diagNivel === nivel;
    botao.classList.toggle('is-active', ativo);
    botao.setAttribute('aria-pressed', ativo ? 'true' : 'false');
  });
}

function jaciDiagBind() {
  if (jaciDiagBindingFeito) return;
  jaciDiagBindingFeito = true;

  document.addEventListener('click', event => {
    const alvo = event.target.closest('[data-diag-nivel], [data-diag-copiar], [data-diag-salvar], [data-diag-limpar], [data-diag-atualizar], [data-diag-resetar], [data-diag-toggle]');
    if (!alvo) return;
    const caixa = alvo.closest('[data-diag-toolbar]') || document.querySelector('[data-diag-toolbar]');

    if (alvo.dataset.diagToggle) {
      const detalhe = document.getElementById(alvo.dataset.diagToggle);
      if (detalhe) {
        detalhe.hidden = !detalhe.hidden;
        alvo.textContent = detalhe.hidden ? 'Detalhes' : 'Ocultar';
      }
      return;
    }
    if (alvo.dataset.diagNivel && caixa) {
      caixa.dataset.diagNivelAtual = alvo.dataset.diagNivel;
      jaciDiagAtualizarBotoes();
      jaciDiagFiltrar();
      return;
    }
    if (alvo.dataset.diagResetar !== undefined && caixa) {
      caixa.dataset.diagNivelAtual = 'todos';
      const busca = caixa.querySelector('[data-diag-busca]');
      const area = caixa.querySelector('[data-diag-area]');
      const periodo = caixa.querySelector('[data-diag-periodo]');
      if (busca) busca.value = '';
      if (area) area.value = 'todas';
      if (periodo) periodo.value = '7';
      jaciDiagAtualizarBotoes();
      jaciDiagFiltrar();
      return;
    }
    if (alvo.dataset.diagAtualizar !== undefined) {
      if (typeof render === 'function') render(true);
      return;
    }
    if (alvo.dataset.diagCopiar !== undefined) {
      const texto = jaciDiagTextoExport();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(texto)
          .then(() => { if (typeof toast === 'function') toast('Registro técnico copiado.'); })
          .catch(() => { if (typeof toast === 'function') toast('Não foi possível copiar. Use "Salvar .txt".', 'error'); });
      } else if (typeof toast === 'function') {
        toast('Não foi possível copiar. Use "Salvar .txt".', 'error');
      }
      return;
    }
    if (alvo.dataset.diagSalvar !== undefined) {
      if (typeof downloadFile === 'function') {
        const nome = `jaci-registro-tecnico-${new Date().toISOString().slice(0, 10)}.txt`;
        downloadFile(nome, jaciDiagTextoExport(), 'text/plain;charset=utf-8');
        if (typeof toast === 'function') toast('Registro técnico salvo em Downloads.');
      }
      return;
    }
    if (alvo.dataset.diagLimpar !== undefined) {
      if (alvo.dataset.diagConfirmar === '1') {
        jaciDiagLimpar();
        alvo.dataset.diagConfirmar = '';
        if (alvo.dataset.diagOriginal) alvo.innerHTML = alvo.dataset.diagOriginal;
        alvo.dataset.diagOriginal = '';
        if (typeof toast === 'function') toast('Registro técnico apagado.');
        if (typeof render === 'function') render(true);
        return;
      }
      alvo.dataset.diagOriginal = alvo.innerHTML;
      alvo.dataset.diagConfirmar = '1';
      alvo.textContent = 'Apagar mesmo';
      setTimeout(() => {
        if (!alvo.isConnected || alvo.dataset.diagConfirmar !== '1') return;
        alvo.dataset.diagConfirmar = '';
        if (alvo.dataset.diagOriginal) alvo.innerHTML = alvo.dataset.diagOriginal;
        alvo.dataset.diagOriginal = '';
      }, 5000);
    }
  });

  document.addEventListener('input', event => {
    if (event.target.matches && event.target.matches('[data-diag-busca]')) {
      jaciDiagFiltrar();
    }
  });

  document.addEventListener('change', event => {
    if (event.target.matches && event.target.matches('[data-diag-area], [data-diag-periodo]')) {
      jaciDiagFiltrar();
    }
  });
}

/* ---------- Erros não tratados ---------- */

try {
  window.addEventListener('error', evento => {
    if (!evento || !evento.message) return;
    const fonte = String(evento.filename || '').split('/').pop().split('\\').pop();
    diagErro('app', 'Erro de script não tratado', {
      mensagem: evento.message,
      fonte,
      linha: evento.lineno || 0,
      coluna: evento.colno || 0
    });
  });
  window.addEventListener('unhandledrejection', evento => {
    const motivo = evento && evento.reason;
    diagErro('app', 'Promessa rejeitada sem tratamento', {
      mensagem: motivo && motivo.message ? motivo.message : String(motivo || '')
    });
  });
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', jaciDiagBind);
  } else {
    jaciDiagBind();
  }
} catch (error) { /* sem listeners: o resto do programa segue */ }
