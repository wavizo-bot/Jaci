/* =============================================================================
 * Jaci — motor de preenchimento automático (SissOnline + Arboviroses)
 * v0.4 — UMA aba, vários dias, calibrado contra o site real (sondas 21/10/2026):
 *   https://pec.jundiai.sp.gov.br/cds/fichavisitadomiciliar
 *
 * Três telas do site (mesma URL, WebForms):
 *   1) "Visita Domiciliar e Territorial" (listagem): o + (grdFichaVisitaDomiciliar)
 *      leva para a tela 2 — é para cá que o site volta ao fim do dia.
 *   2) "Dados do Profissional": data, profissional (autocomplete + Enter +
 *      icBgOk), + da grade de visitas (grdVisitas), Salvar do dia => modal
 *      "Sucesso!" (#popup_ok) => tela 1.
 *   3) "Ficha": CNS (o site resolve sexo/DN), checkboxes, Salvar => volta à 2.
 * Datas futuras são BLOQUEADAS pelo site: dias > hoje são pulados com aviso.
 * Salvamentos/trocas podem recarregar a página (postback ASP.NET): o motor
 * trabalha por "retomadas" — o fundo re-injeta e o cursor sobrevive em
 * chrome.storage + sessionStorage da aba.
 *
 * Regras de exceção (nunca preenchidas, só listadas no final):
 *   pessoa "manual" no plano · CNS com DV inválido · site não resolve o CNS.
 * ==========================================================================*/
(function (global) {
  'use strict';

  const VERSAO = '0.1.1.10';

  /* ---------------------------- utilitários ------------------------------ */
  const norm = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/\s+/g, ' ').trim();
  const dormir = ms => new Promise(r => setTimeout(r, ms));
  const visivel = el => !!el && el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0;

  function esperarPor(fn, { tentativaMs = 140, timeoutMs = 12000, desc = 'elemento' } = {}) {
    return new Promise((resolve, reject) => {
      const t0 = Date.now();
      (function loop() {
        let v; try { v = fn(); } catch (e) { /* página em transição */ }
        if (v) return resolve(v);
        if (Date.now() - t0 > timeoutMs) return reject(new Error('Tempo esgotado esperando: ' + desc));
        setTimeout(loop, tentativaMs);
      })();
    });
  }

  function setValor(el, v) {
    el.focus();
    const proto = el.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, '');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    for (const ch of String(v)) {
      setter.call(el, el.value + ch);
      el.dispatchEvent(new KeyboardEvent('keydown', { key: ch, bubbles: true }));
      el.dispatchEvent(new KeyboardEvent('keypress', { key: ch, bubbles: true }));
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new KeyboardEvent('keyup', { key: ch, bubbles: true }));
    }
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
  }

  function marcarPorTexto(doc, tipo, texto, log) {
    const alvo = norm(texto);
    let porInclusao = null;
    for (const el of doc.querySelectorAll('input[type="' + tipo + '"]')) {
      let rot = '';
      try {
        if (el.id) { const l = doc.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (l) rot = l.textContent; }
        if (!rot && el.closest('label')) rot = el.closest('label').textContent;
        if (!rot && el.title) rot = el.title;
        if (!rot && el.parentElement && el.parentElement.textContent) rot = el.parentElement.textContent;
      } catch (e) { }
      rot = norm(rot);
      if (rot === alvo) { if (!el.checked) el.click(); return el; }
      if (!porInclusao && rot && (rot.includes(alvo) || alvo.includes(rot))) porInclusao = el;
    }
    if (porInclusao) { if (!porInclusao.checked) porInclusao.click(); return porInclusao; }
    if (log) log('não achei ' + tipo + ' com rótulo "' + texto + '"', 'aviso');
    return null;
  }

  /* ------------------- mapa rótulo -> id (site real) ---------------------- */
  const CK = {
    'Cadastramento / Atualização': 'ckbCadastramento', 'Visita Periódica': 'ckbVisitaPeriodica',
    'Consulta': 'ckbConsulta', 'Exame': 'ckbExame', 'Vacina': 'ckbVacina',
    'Condicionalidades do bolsa família': 'ckbBolsaFamilia',
    'Gestante': 'ckbGestante', 'Puérpera': 'ckbPuerpera', 'Recém-nascido': 'ckbRecemNascido',
    'Criança': 'ckbCrianca', 'Pessoa com desnutrição': 'ckbPessoaDesnutricao',
    'Pessoa em reabilitação ou com deficiência': 'ckbPessoaReabilitacao',
    'Pessoa com hipertensão': 'ckbPessoaHipertensao', 'Pessoa com diabetes': 'ckbPessoaDiabetes',
    'Pessoa com asma': 'ckbPessoaAsma', 'Pessoa com DPOC / enfisema': 'ckbPessoaDPOC',
    'Pessoa com câncer': 'ckbCancer', 'Pessoa com outras doenças crônicas': 'ckbOutrasDoencas',
    'Pessoa com hanseníase': 'ckbHanseniase', 'Pessoa com tuberculose': 'ckbTuberculose',
    'Sintomáticos respiratórios': 'ckbSintomaticos', 'Tabagista': 'ckbTabagista',
    'Domiciliados / Acamados': 'ckbAcamados', 'Condições de vulnerabilidade social': 'ckbCondicoesVulnerabilidade',
    'Condicionalidades do bolsa familia': 'ckbCondBolsaFamilia', 'Saúde Mental': 'ckbSaudeMental',
    'Usuário de álcool': 'ckbUsuarioAlcool', 'Usuário de outras drogas': 'ckbUsuarioOutrasDrogras',
    'Pessoa Idosa': 'ckbPessoaIdosa',
    'Ação educativa': 'ckbAcaoEducativa', 'Imóvel em Foco': 'ckbImovelEmFoco',
    'Ação Mecânica': 'ckbAcaoMecanica', 'Tratamento focal': 'ckbTratamentoFocal',
    'Egresso de internação': 'ckbEngressoInternacao', 'Controle de ambientes / vetores': 'ckbControleAmbiente',
    'Convite para atividades coletivas / campanha de saúde': 'ckbConviteAtividadesColetivas',
    'Orientação / Prevenção': 'ckbOrientacao', 'Outros': 'ckbOutros'
  };

  /* --------------------------- validação de CNS --------------------------- */
  // soma(d[i] × peso 15..1) % 11 == 0 — validado com 17 CNSs reais (17/17)
  function validarCns(cns) {
    const d = String(cns || '').replace(/\D/g, '');
    if (d.length !== 15) return { ok: false, motivo: 'CNS não tem 15 dígitos' };
    let soma = 0;
    for (let i = 0; i < 15; i++) soma += Number(d[i]) * (15 - i);
    if (soma % 11 !== 0) return { ok: false, motivo: 'dígito verificador inválido' };
    return { ok: true, cns: d };
  }

  /* o SissOnline NÃO permite visitas futuras — dias > hoje são bloqueados */
  function diaFutura(ddmmaaaa) {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(ddmmaaaa || '').trim());
    if (!m) return false;
    const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    return d.getTime() > hoje.getTime();
  }

  function idadeDe(ddmmaaaa, ref) {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(ddmmaaaa || '').trim());
    if (!m) return null;
    const nasc = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    let idade = ref.getFullYear() - nasc.getFullYear();
    const mm = ref.getMonth() - nasc.getMonth();
    if (mm < 0 || (mm === 0 && ref.getDate() < nasc.getDate())) idade--;
    return (idade >= 0 && idade < 130) ? idade : null;
  }

  /* ------------------------------ padrões --------------------------------- */
  const PADRAO = {
    sel: {
      data: ['#txtFichaDataVisita'],
      addProf: ['#grdProfissionalResponsavel_Table_DataTableButtonAdd', 'button[id*="DataTableButtonAdd"]'],
      buscaProf: ['#uProfissionalResponsavel_txtResponsavelSearch', '[id="uProfissionalResponsavel$txtResponsavelSearch"]'],
      okProf: ['.jquery-input-icon.icBgOk', '.icBgOk'],
      gridProf: ['#grdProfissionalResponsavel'],
      plusthick: ['#grdVisitas .ui-icon-plusthick', '.ui-icon.ui-icon-plusthick'],
      cns: ['#txtCartaoSUS'],
      dn: ['#txtDtNascimento'],
      sexoM: ['#rdnSexoM'], sexoF: ['#rdnSexoF'],
      turnoManha: ['#rdnTurnoM'],
      realizada: ['#rblDesfecho_0'],
      tipoImovel: ['#ddlTipoDeImovel'],
      microArea: ['#txtMicroArea'],
      banner: ['.ui-dialog:visible', '.modal:visible', '#bannerSucesso', 'div[class*="sucesso" i]']
    },
    tipoImovelPadrao: 'Domicílio',
    ritmoMs: 100,            // pausa curta entre ações (o robô espera a tela mudar; só ajuste em máquina muito lenta)
    margemMs: 200,           // folga extra
    timeoutPassoMs: 12000,
    tempoResolucaoCnsMs: 9000,
    // o site real NUNCA mostra o profissional na grade a tempo (falso
    // negativo em todos os runs reais — a prova real é o Salvar do dia,
    // que funcionou sempre): espera curta e segue. Suba se quiser.
    tempoProfissionalMs: 4000,
    // descanso antes do 1º clique do Salvar do dia: o site "engole" o
    // clique se a página ainda está com o AJAX da última ficha (ao vivo
    // 22/10: o 1º clique morria sempre e o 2º, ~12s depois, funcionava)
    pausaAntesSalvarDiaMs: 2500,
    timeoutBannerMs: 7000,
    retentativas: 2
  };

  const CHAVE_MARCADOR = 'sisAutoMarcador';

  /* ------------------------------ motor ----------------------------------- */
  function criar(cfgUser, ao) {
    const cfg = Object.assign({}, PADRAO, cfgUser || {});
    cfg.sel = Object.assign({}, PADRAO.sel, (cfgUser && cfgUser.sel) || {});
    const S = { cfg, ao, parado: false, rodando: false };
    const log = (t, tipo) => ao && ao.log && ao.log(t, tipo || 'info');

    /* ---- passos do site ---- */
    const passoAtual = (doc) => {
      const cartao = doc.getElementById('txtCartaoSUS');
      if (cartao && visivel(cartao)) return 'visita';
      const data = doc.getElementById('txtFichaDataVisita');
      if (data && visivel(data)) return 'profissional';
      const addFicha = doc.getElementById('grdFichaVisitaDomiciliar_Table_DataTableButtonAdd');
      if (addFicha && visivel(addFicha)) return 'lista';
      return 'desconhecido';
    };

    const acharCk = (doc, id) => doc.getElementById(id);

    const marcarCk = (doc, entrada) => {
      // entrada pode ser id direto ("ckbX") ou rótulo legado
      let el = null;
      if (typeof entrada === 'string' && entrada.startsWith('ckb')) el = acharCk(doc, entrada);
      if (!el && CK[entrada]) el = acharCk(doc, CK[entrada]);
      if (!el) el = marcarPorTexto(doc, 'checkbox', entrada, log);
      if (!el) return null;
      if (!el.checked) el.click();
      return el;
    };

    const acharSalvar = (doc) => {
      for (const d of doc.querySelectorAll('.jquery-divider-right, .jquery-button-span, span, div')) {
        if (!visivel(d)) continue;
        if (norm(d.textContent) === 'salvar') {
          // o rótulo "Salvar" fica ao lado (ou dentro do) botão
          let cand = d.nextElementSibling;
          if (cand && cand.classList && cand.classList.contains('jquery-button-span') && visivel(cand)) return cand;
          const pai = d.parentElement;
          if (pai) {
            const b = pai.querySelector('.jquery-button-span');
            if (b && visivel(b)) return b;
          }
          if (d.classList.contains('jquery-button-span')) return d;
        }
      }
      for (const b of doc.querySelectorAll('.jquery-button-span')) {
        if (visivel(b) && norm(b.textContent).includes('salvar')) return b;
      }
      return null;
    };

    const acharCancelar = (doc) => {
      for (const d of doc.querySelectorAll('.jquery-divider-right, .jquery-button-span, span, div')) {
        if (!visivel(d)) continue;
        if (norm(d.textContent) === 'cancelar') {
          let cand = d.nextElementSibling;
          if (cand && cand.classList && cand.classList.contains('jquery-button-span') && visivel(cand)) return cand;
          const pai = d.parentElement;
          if (pai) {
            const b = pai.querySelector('.jquery-button-span');
            if (b && visivel(b)) return b;
          }
          if (d.classList.contains('jquery-button-span')) return d;
        }
      }
      return null;
    };

    /* NO SITE REAL EXISTEM DOIS "Salvar": o do DIA (div#btnSalvar com um
     * .icBgOk dentro — fornecido pelo usuário em 21/10) e o da FICHA aberta.
     * A busca genérica casava o errado: ao vivo, o dia NUNCA foi confirmado e
     * o div#btnSalvar ficou intocado. Cada etapa aponta para o SEU botão. */
    const acharSalvarDia = (doc) => {
      const d = doc.getElementById('btnSalvar');
      if (d && visivel(d)) {
        const ic = d.querySelector('.icBgOk');
        return (ic && visivel(ic)) ? ic : d; // clique no ícone cobre os dois vínculos do site
      }
      return null;
    };
    const dentroDoDia = (doc, el) => {
      const dia = doc.getElementById('btnSalvar');
      const diaC = doc.getElementById('btnCancelar');
      return !!(el && ((dia && dia.contains(el)) || (diaC && diaC.contains(el))));
    };
    /* Salvar da FICHA: o "Salvar" visível que NÃO é o do dia */
    const acharSalvarFicha = (doc) => {
      for (const b of doc.querySelectorAll('.jquery-button-span')) {
        if (!visivel(b) || !norm(b.textContent).includes('salvar')) continue;
        if (dentroDoDia(doc, b)) continue;
        return b;
      }
      return acharSalvar(doc); // compat: réplica antiga sem #btnSalvar
    };
    /* Cancelar da FICHA: o "Cancelar" visível que NÃO é o do dia */
    const acharCancelarFicha = (doc) => {
      for (const b of doc.querySelectorAll('.jquery-button-span')) {
        if (!visivel(b) || !norm(b.textContent).includes('cancelar')) continue;
        if (dentroDoDia(doc, b)) continue;
        return b;
      }
      return acharCancelar(doc); // compat
    };

    const acharPopupOk = (doc) => {
      const b = doc.getElementById('popup_ok');
      if (b && visivel(b)) return b;
      const c = doc.getElementById('popup_container');
      if (c && visivel(c)) {
        const i = c.querySelector('input[type="button"], input[type="submit"], button');
        if (i && visivel(i)) return i;
      }
      return null;
    };

    /* pós-salvar de UMA FICHA: o site pode abrir modal (#popup_ok), mostrar
     * banner, OU voltar direto para a tela de profissional — o que vier
     * primeiro sai (saída antecipada = cada ficha custa o mínimo possível) */
    const fecharBanner = async () => {
      const r = await esperarPor(() => {
        const ok = acharPopupOk(document);
        if (ok) return { tipo: 'modal', el: ok };
        if (passoAtual(document) === 'profissional') return { tipo: 'voltou' };
        for (const d of document.querySelectorAll('.ui-dialog, .modal, div, span')) {
          if (!visivel(d)) continue;
          const t = norm(d.textContent);
          if (t && t.length < 200 && /sucesso|gravad|salvo|registrad/.test(t)) return { tipo: 'banner', el: d };
        }
        return null;
      }, { tentativaMs: 120, timeoutMs: cfg.timeoutBannerMs, desc: 'confirmação do salvamento' }).catch(() => null);
      if (!r) { log('sem confirmação visível (seguindo)', 'aviso'); return false; }
      if (r.tipo === 'voltou') return true;
      try {
        r.el.click();
        if (r.tipo === 'banner') {
          const fechar = r.el.querySelector && r.el.querySelector('.ui-dialog-titlebar-close, .close, [class*="close"]');
          if (fechar && visivel(fechar)) fechar.click();
        }
        log(r.tipo === 'modal' ? 'modal de sucesso confirmado' : 'confirmação do salvamento fechada');
      } catch (e) { }
      return true;
    };

    /* loga o que a tela mostra quando algo falha (evita sonda manual) */
    const descreverTela = (assunto) => {
      const d = document.getElementById('txtFichaDataVisita');
      const avisos = [];
      for (const el of document.querySelectorAll('.ui-dialog, .ui-widget-overlay, [id*="banner"], [class*="alert"], [class*="erro"]')) {
        if (!visivel(el)) continue;
        const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
        if (t && t.length < 300 && avisos.indexOf(t) < 0) avisos.push(t);
        if (avisos.length >= 3) break;
      }
      log(assunto + ' | tela=' + passoAtual(document) + ' | data=' + (d ? d.value : '?') +
        (avisos.length ? ' | avisos na tela: ' + avisos.join(' // ') : ' | sem avisos visíveis'), 'erro');
    };

    /* modal "Sucesso!" do fim do dia (#popup_container / #popup_ok) */
    const fecharPopupSucesso = async (timeoutMs) => {
      const b = await esperarPor(() => acharPopupOk(document),
        { tentativaMs: 150, timeoutMs: timeoutMs || cfg.timeoutBannerMs, desc: 'modal de sucesso do dia (Confirmar)' }).catch(() => null);
      if (!b) return false;
      b.click();
      log('modal de sucesso confirmado (Confirmar)');
      return true;
    };

    /* há fichas lançadas na grade da tela 2? (se não há, não vale Salvar) */
    const temVisitasNaGrade = () => {
      for (const g of document.querySelectorAll('[id*="grdVisitas"]')) {
        const linhas = [...g.querySelectorAll('tbody tr')].filter(tr => tr.getBoundingClientRect().height > 0 && tr.textContent.trim());
        if (linhas.length) return true;
      }
      return false;
    };

    /* tela 1 (listagem) => tela 2: o + da listagem abre os dados do profissional */
    const irParaTelaProfissional = async () => {
      const plu = await esperarPor(() => {
        const b = document.getElementById('grdFichaVisitaDomiciliar_Table_DataTableButtonAdd');
        return b && visivel(b) ? b : null;
      }, { timeoutMs: cfg.timeoutPassoMs, desc: 'botão + da tela "Visita Domiciliar e Territorial"' });
      plu.click();
      await esperarPor(() => passoAtual(document) === 'profissional',
        { timeoutMs: cfg.timeoutPassoMs, desc: 'abertura da tela de dados do profissional' });
    };

    /* confirma TODAS as visitas do dia (tela 2): #btnSalvar => modal => tela 1 */
    const salvarDia = async (ctx) => {
      log('fichas do dia prontas — confirmando o dia (Salvar da tela de dados do profissional)');
      // nunca com ficha aberta: o "Salvar" errado (o da ficha) era o que o
      // site recebia — e o div#btnSalvar continuava intocado (ao vivo 21/10)
      if (passoAtual(document) === 'visita') await cancelarFichaAberta();
      const btn = await esperarPor(() => acharSalvarDia(document),
        { timeoutMs: cfg.timeoutPassoMs, desc: 'botão Salvar do dia (div#btnSalvar)' });
      // marcador ANTES do clique: se o site recarregar, a retomada sabe em que pé está
      gravarMarcador({ fase: 'salvandoDia', diaIdx: ctx.diaIdx, runId: ctx.runId });
      // descansa antes do 1º clique: o site engole o clique se o AJAX da
      // última ficha ainda está rodando (com descanso, o 1º clique passa)
      await dormir(cfg.pausaAntesSalvarDiaMs);
      // o site real pode não reagir ao 1º clique (ajax engasgado): até 3
      // tentativas, esperando o modal ~10s cada — e loga a TELA quando nada
      // vem, para diagnosticar sem precisar de sonda
      let confirmou = false;
      for (let tentativa = 1; tentativa <= 3 && !confirmou; tentativa++) {
        if (tentativa > 1) {
          log('o site não reagiu ao Salvar do dia — clicando de novo (tentativa ' + tentativa + ' de 3)', 'aviso');
          await dormir(2500);
          const deNovo = acharSalvarDia(document);
          if (!deNovo) break;
          gravarMarcador({ fase: 'salvandoDia', diaIdx: ctx.diaIdx, runId: ctx.runId });
          deNovo.click();
        } else {
          btn.click();
        }
        confirmou = await fecharPopupSucesso(10000);
        // listagem SEM modal não vale como confirmado (falso sucesso da v0.4)
        if (!confirmou && passoAtual(document) === 'lista') break;
      }
      if (!confirmou) descreverTela('o site não reagiu ao Salvar do dia');
      const listou = await esperarPor(() => passoAtual(document) === 'lista',
        { tentativaMs: 200, timeoutMs: cfg.timeoutPassoMs, desc: 'volta à listagem após salvar o dia' }).catch(() => null);
      if (!listou && !confirmou) throw new Error('o site não confirmou o salvamento do dia — confira a tela e use "Continuar"');
      if (!listou) log('não vi a tela de listagem após confirmar (seguindo)', 'aviso');
      // SITE REAL: depois de confirmar, o servidor TRAVA o contexto do dia e a
      // DATA reverte (visto ao vivo 21/10: o 2º dia nunca salvava porque o
      // campo voltava para o dia já confirmado). Recarrega a página quando há
      // mais dias, para o próximo começar com contexto limpo — seguro porque o
      // dia JÁ foi confirmado; quem continua é a retomada pelo fundo.
      if (confirmou && Number.isInteger(ctx.totalDias) && ctx.diaIdx + 1 < ctx.totalDias) {
        log('página recarregada para o próximo dia (o servidor trava a data após confirmar)');
        gravarMarcador({ fase: 'idle', diaIdx: ctx.diaIdx + 1, indice: 0, runId: ctx.runId });
        location.reload();
        await new Promise(() => { }); // nunca resolve: esta instância morre com a página
      }
    };

    /* cabeçalho do dia: data (troca entre dias) + profissional (só se a grade
     * ainda estiver vazia — o profissional já escolhido à mão é aproveitado) */
    const garantirCabecalho = async (profissional, dia) => {
      const dataEl = await esperarPor(() => {
        const el = document.getElementById('txtFichaDataVisita');
        return visivel(el) ? el : null;
      }, { timeoutMs: cfg.timeoutPassoMs, desc: 'campo DATA DA VISITA (esta aba não parece a ficha de visita)' });
      const dataOk = !dia.data || dataEl.value === dia.data;
      if (!dataOk) {
        log('mudando a data para ' + dia.data);
        // SITE REAL: após digitar, o site dispara um postback AJAX que
        // RE-RENDERIZA o campo com o valor do servidor — o texto digitado
        // some depois do meu "confirmação da data" (visto ao vivo 21/10: a
        // data voltava para o dia já confirmado e as fichas do dia novo
        // morriam em silêncio). Espera o postback assentar e RELÊ o campo;
        // se reverteu, digita de novo (até 3x).
        for (let tent = 1; tent <= 3; tent++) {
          setValor(dataEl, dia.data);
          await dormir(2600);
          if (dataEl.value === dia.data) break;
          log('o site reverteu a data para ' + (dataEl.value || '(vazio)') + ' — digitando de novo (' + tent + '/3)', 'aviso');
        }
        if (dataEl.value !== dia.data) {
          const e = new Error('o site recusou a troca da data (continua em ' + (dataEl.value || '(vazio)') + ') — nada foi lançado nesta data');
          e.estrutural = true; throw e;
        }
      }

      // profissional: só preenche se a tela ainda não tiver o nome. PROVAS
      // FORTES apenas: nome na grade commitada, o + da grade que virou ×,
      // select visível com o nome, campo visível com o nome (NUNCA o campo
      // de busca — texto digitado lá não é profissional adicionado). No site
      // real existe um closethick solto dentro de um contêiner "Profissional"
      // mesmo com a grade vazia: casá-lo dava falso positivo e o robô
      // pulava a etapa em silêncio (regressão da v0.4, achada ao vivo).
      const temProf = () => {
        if (!profissional) return true;
        const token = norm(profissional).split(' ')[0];
        const grid = document.getElementById('grdProfissionalResponsavel');
        if (grid) {
          const t = norm(grid.textContent || '');
          if (t && t.includes(token)) return true;
        }
        // o + da grade vira × quando o profissional é commitado (calibração)
        const liAdd = document.getElementById('grdProfissionalResponsavel_Table_DataTableButtonAdd');
        if (liAdd && liAdd.querySelector('[class*="closethick"]')) return true;
        for (const el of document.querySelectorAll('select, input, textarea')) {
          try {
            if (!visivel(el)) continue;
            if (el.id === 'uProfissionalResponsavel_txtResponsavelSearch') continue; // busca, não resultado
            if (el.tagName === 'SELECT') {
              const o = el.selectedOptions && el.selectedOptions[0];
              if (o && norm(o.text).includes(token)) return true;
            } else if (el.value && norm(el.value).includes(token)) return true;
          } catch (e) { }
        }
        return false;
      };
      if (temProf()) { log('profissional já presente na tela — aproveitando', 'aviso'); return; }

      const btnAdd = await esperarPor(() => {
        const b = document.getElementById('grdProfissionalResponsavel_Table_DataTableButtonAdd');
        return b && visivel(b) ? b : null;
      }, { tentativaMs: 300, timeoutMs: 3500, desc: 'botão de adicionar profissional (+ da grade de responsável)' })
        .catch(() => null);
      if (!btnAdd) {
        if (temProf()) { log('profissional já presente (adicionado à mão?) — aproveitando', 'aviso'); return; }
        throw new Error('não achei o botão de adicionar profissional (+ da grade de responsável)');
      }
      btnAdd.click();

      const busca = await esperarPor(() => {
        const el = document.getElementById('uProfissionalResponsavel_txtResponsavelSearch');
        return el && visivel(el) ? el : null;
      }, { timeoutMs: cfg.timeoutPassoMs, desc: 'campo de busca do profissional' });
      setValor(busca, profissional);

      // FLUXO REAL do site (calibrado com o usuário + sonda):
      //  1) digitar o nome abre a opção do autocomplete;
      //  2) ENTER (com keyCode de verdade — o site ignora evento sintético
      //     sem keyCode/which) confirma e FAZ APARECER o icBgOk;
      //  3) icBgOk é quem adiciona o profissional de verdade
      //     (depois disso o + da grade vira × / closethick).
      const tecla = (el, nome, codigo) => {
        for (const tipo of ['keydown', 'keypress', 'keyup']) {
          el.dispatchEvent(new KeyboardEvent(tipo, { key: nome, code: nome, keyCode: codigo, which: codigo, bubbles: true, cancelable: true }));
        }
      };
      const acharOk = () => {
        const el = document.querySelector('.jquery-input-icon.icBgOk, .icBgOk');
        return (el && visivel(el)) ? el : null;
      };
      const acharOpcao = () => {
        const token = norm(profissional).split(' ')[0];
        const criterio = (el) => {
          try {
            if (!visivel(el) || el === busca || el.contains(busca)) return false;
            if (el.id === 'UserName' || el.id === 'DadosAcesso') return false; // cabeçalho do sistema
            const r = el.getBoundingClientRect();
            if (r.height <= 0 || r.height > 70) return false;
            const t = norm(el.textContent);
            return !!(t && t.includes(token) && t.length < 130 && !t.includes('agente comunit'));
          } catch (e) { return false; }
        };
        for (const el of document.querySelectorAll('li, [role="option"]')) if (criterio(el)) return el;
        for (const el of document.querySelectorAll('div, a, tr')) if (criterio(el)) return el;
        return null;
      };

      // o blur do setValor pode fechar a lista: foca e reanuncia o valor
      busca.focus();
      busca.dispatchEvent(new Event('input', { bubbles: true }));

      // passo A: marcar a opção da lista assim que ela aparecer (saída antecipada)
      const opcao = await esperarPor(acharOpcao, { tentativaMs: 130, timeoutMs: 2000 }).catch(() => null);
      if (opcao) { opcao.click(); log('opção do autocomplete marcada'); }

      // passo B: ENTER faz o icBgOk aparecer
      busca.focus();
      tecla(busca, 'Enter', 13);
      let okBtn = await esperarPor(acharOk, { tentativaMs: 150, timeoutMs: 6000, desc: 'botão de confirmar profissional (icBgOk)' }).catch(() => null);

      // passo C (reserva): se não apareceu, clica a opção de novo e reconfirma
      if (!okBtn) {
        const opcao2 = acharOpcao();
        if (opcao2) { opcao2.click(); }
        busca.focus();
        tecla(busca, 'Enter', 13);
        okBtn = await esperarPor(acharOk, { tentativaMs: 150, timeoutMs: 6000, desc: 'botão de confirmar profissional (icBgOk)' }).catch(() => null);
      }
      if (okBtn) {
        okBtn.click();
        log('icBgOk acionado — adicionando o profissional');
        await esperarPor(temProf, { tentativaMs: 150, timeoutMs: cfg.tempoProfissionalMs }).catch(() => { });
      } else {
        log('não vi o icBgOk aparecer — se o profissional não ficar selecionado, complete à mão e use "Continuar"', 'aviso');
      }

      if (temProf()) log('profissional confirmado: ' + profissional);
      else log('profissional: o site não mostrou o nome na grade a tempo (seguindo — o Salvar do dia é a prova real): ' + profissional, 'aviso');
    };

    /* botão de ADICIONAR VISITA: no site real o + da grade de PROFISSIONAIS
     * (que vira × quando já há profissional) NÃO é o de visita — procuramos
     * o + da grade de visitas e nunca clicamos no do profissional */
    const acharAddVisita = (doc) => {
      const b = doc.getElementById('grdVisitas_Table_DataTableButtonAdd');
      if (b && visivel(b)) return b;
      for (const el of doc.querySelectorAll('#grdVisitas .ui-icon-plusthick, [id*="grdVisitas"] .ui-icon-plusthick')) {
        if (visivel(el)) return el;
      }
      for (const el of doc.querySelectorAll('.ui-icon-plusthick')) {
        if (!visivel(el)) continue;
        if (el.closest('[id*="Profissional"], [id*="profissional"], .ui-dialog')) continue;
        return el;
      }
      return null;
    };

    /* cancela uma ficha aberta (tela 3) e volta para a tela 2. Se a ficha
     * foi mexida, o site pergunta "descartar alterações?" (popup_ok = Sim;
     * sonda real 21/10 21:17Z) — o modal é tratado CONCORRENTEMENTE com a
     * espera da volta (antes o esperávamos fechar sozinho e perdíamos 12s
     * de timeout à toa no meio do caminho) */
    const cancelarFichaAberta = async () => {
      const cancelar = acharCancelarFicha(document);
      if (!cancelar) return false;
      cancelar.click();
      const r = await esperarPor(() => {
        const ok = acharPopupOk(document);
        if (ok) return { el: ok };
        if (passoAtual(document) !== 'visita') return { el: null };
        return null;
      }, { tentativaMs: 200, timeoutMs: cfg.timeoutPassoMs }).catch(() => null);
      if (r && r.el) {
        r.el.click(); // "Sim" = descartar as alterações
        log('modal de descarte confirmado (Sim)');
      }
      const voltou = await esperarPor(() => passoAtual(document) !== 'visita',
        { tentativaMs: 200, timeoutMs: cfg.timeoutPassoMs }).catch(() => null);
      if (!voltou) log('a ficha continuou aberta após o Cancelar', 'aviso');
      return !!voltou;
    };

    const abrirVisita = async () => {
      const plu = await esperarPor(() => acharAddVisita(document), { timeoutMs: cfg.timeoutPassoMs, desc: 'botão de adicionar visita (+)' });
      plu.click();
      // se o site recarregar a página aqui, esta invocação morre e o fundo retoma
      await esperarPor(() => passoAtual(document) === 'visita',
        { timeoutMs: cfg.timeoutPassoMs, desc: 'abertura do formulário da visita' });
    };

    const preencherVisita = async (pessoa, ctx) => {
      const doc = document;
      if (S.parado) { const e = new Error('parado pelo usuário'); e.parado = true; throw e; }
      if (passoAtual(doc) !== 'visita') {
        const err = new Error('o formulário da visita não está aberto — complete a etapa na tela e clique em "Continuar"');
        err.estrutural = true; throw err;
      }
      const refData = (function () {
        const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(ctx.dia && ctx.dia.data || '');
        return m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : new Date();
      })();

      // turno manhã + visita realizada
      const turno = doc.getElementById('rdnTurnoM');
      if (turno && !turno.checked) turno.click();
      const desfecho = doc.getElementById('rblDesfecho_0');
      if (desfecho && !desfecho.checked) desfecho.click();

      // tipo de imóvel: Domicílio
      const imovel = doc.getElementById('ddlTipoDeImovel');
      if (imovel) {
        const alvo = norm(cfg.tipoImovel || cfg.tipoImovelPadrao);
        for (const o of imovel.options) {
          if (norm(o.text) === alvo) {
            if (o.value !== imovel.value) {
              imovel.value = o.value;
              imovel.dispatchEvent(new Event('change', { bubbles: true }));
            }
            break;
          }
        }
      }

      // microárea: se vazia e o plano trouxe número, tenta preencher (se editável)
      const micro = doc.getElementById('txtMicroArea');
      if (micro && !micro.value && ctx.microarea && !micro.readOnly && !micro.disabled) {
        setValor(micro, String(ctx.microarea));
      }

      // CNS: valida DV antes de digitar; depois espera o site resolver sexo/DN
      const dv = validarCns(pessoa.cns);
      if (!dv.ok) {
        const err = new Error('CNS ' + pessoa.cns + ' com ' + dv.motivo + ' — não digitei, resolver manualmente');
        err.excecao = true; throw err;
      }
      const cnsEl = await esperarPor(() => {
        const el = doc.getElementById('txtCartaoSUS');
        return el && visivel(el) ? el : null;
      }, { timeoutMs: cfg.timeoutPassoMs, desc: 'campo do CNS' });
      setValor(cnsEl, pessoa.cns);
      log('CNS ' + pessoa.cns + ' digitado; aguardando o site resolver a ficha...');

      const resolvido = await esperarPor(() => {
        const dn = doc.getElementById('txtDtNascimento');
        const sexoM = doc.getElementById('rdnSexoM');
        const sexoF = doc.getElementById('rdnSexoF');
        const dnOk = dn && dn.value && dn.value.length >= 8;
        const sexoOk = (sexoM && sexoM.checked) || (sexoF && sexoF.checked);
        return (dnOk && sexoOk) ? { dn: dn.value } : null;
      }, { timeoutMs: cfg.tempoResolucaoCnsMs + cfg.margemMs, desc: 'resolução do CNS pelo site (sexo + data de nascimento)' })
        .catch(() => null);
      if (!resolvido) {
        const err = new Error('o site não resolveu o CNS ' + pessoa.cns + ' (sem sexo/DN) — passar manualmente');
        err.excecao = true; throw err;
      }
      log('site resolveu: DN=' + resolvido.dn);

      // checkboxes de padrão
      marcarCk(doc, 'ckbCadastramento');
      marcarCk(doc, 'ckbVisitaPeriodica');

      // acompanhamento: etiquetas do plano + crianca/idoso calculados da DN
      const etiquetas = new Set(pessoa.acompanhamento || []);
      const idade = idadeDe(resolvido.dn, refData);
      if (idade !== null) {
        if (idade < 13) etiquetas.add('ckbCrianca');
        if (idade >= 60) etiquetas.add('ckbPessoaIdosa');
      }
      const marcadas = [];
      for (const t of etiquetas) { if (marcarCk(doc, t)) marcadas.push(t); }

      // controle ambiental padrão
      marcarCk(doc, 'ckbAcaoEducativa');
      marcarCk(doc, 'ckbConviteAtividadesColetivas');
      marcarCk(doc, 'ckbOrientacao');
      log('marcado: 2 motivos + ' + marcadas.length + ' acompanhamentos + 3 controle ambiental');

      // salvar (parar antes do clique: a ficha NÃO vai para a fila do site)
      if (S.parado) { const e = new Error('parado pelo usuário — a ficha NÃO foi salva'); e.parado = true; throw e; }
      const salvarBtn = await esperarPor(() => acharSalvarFicha(doc), { timeoutMs: cfg.timeoutPassoMs, desc: 'botão Salvar da ficha' });
      // marcador ANTES do clique: se a página recarregar, a retomada sabe em que pé está
      gravarMarcador({ fase: 'salvando', diaIdx: ctx.diaIdx, indice: ctx.indice, cns: pessoa.cns, runId: ctx.runId });
      salvarBtn.click();
      log('salvando ficha de ' + pessoa.cns + '...');
    };

    /* ---- marcador na aba (sobrevive a recargas) ---- */
    const gravarMarcador = (m) => { try { global.sessionStorage.setItem(CHAVE_MARCADOR, JSON.stringify(m)); } catch (e) { } };
    const lerMarcador = () => { try { return JSON.parse(global.sessionStorage.getItem(CHAVE_MARCADOR) || 'null'); } catch (e) { return null; } };

    /* ---- laço principal (uma "retomada"; varre todos os dias selecionados) ---- */
    async function rodar(exec) {
      if (global.__sisAutoRodando) { log('motor já em execução nesta página (ignorando retomada duplicada)', 'aviso'); return; }
      global.__sisAutoRodando = true;
      S.rodando = true;
      // SITE REAL: o servidor trava o contexto do dia após uma rodada (a data
      // reverte — visto ao vivo 21/10). Um run novo numa página que já viveu
      // outra rodada começa com contexto sujo => recarrega ANTES de começar.
      // Uma retomada (mesmo runId no marcador) NÃO recarrega: a página é a
      // continuação legítima do próprio run.
      try {
        const marc0 = lerMarcador();
        const emRetomada = !!(marc0 && marc0.runId === exec.runId);
        if (global.sessionStorage.getItem('sisAutoPaginaJaRodou') && !emRetomada) {
          global.sessionStorage.removeItem('sisAutoPaginaJaRodou');
          gravarMarcador({ fase: 'idle', diaIdx: 0, indice: 0, runId: exec.runId });
          log('página já usada por outra rodada — recarregando para começar com contexto limpo');
          location.reload();
          await new Promise(() => { }); // quem continua é a retomada pelo fundo
        }
        global.sessionStorage.setItem('sisAutoPaginaJaRodou', '1');
      } catch (e) { }
      const dias = (exec.dias && exec.dias.length) ? exec.dias : (exec.dia ? [exec.dia] : []);
      let diaIdx = Number.isInteger(exec.diaIdx) ? exec.diaIdx : 0;
      let indice = Number.isInteger(exec.indice) ? exec.indice : 0;
      const totalGeral = dias.reduce((s, d) => s + ((d.pessoas || []).length), 0);
      log('Jaci v' + VERSAO + ' — ' + dias.length + (dias.length === 1 ? ' dia' : ' dias') + ', ' + totalGeral + ' visitas na fila');
      try {
        // 1) marcador da aba (sobrevive a recargas): reconcilia o cursor e
        //    confirma salvamentos que ficaram pendentes de reporte
        const marcar = (m) => gravarMarcador(Object.assign({ runId: exec.runId }, m));
        const marc = lerMarcador();
        const marcDoRun = (marc && marc.runId === exec.runId) ? marc : null;
        const atrasado = (d, i) => (d > diaIdx || (d === diaIdx && i > indice));
        if (marcDoRun) {
          if (marcDoRun.fase === 'idle' && atrasado(marcDoRun.diaIdx, marcDoRun.indice)) {
            diaIdx = marcDoRun.diaIdx; indice = marcDoRun.indice; // a página sabe mais que o armazenamento
          }
          if (marcDoRun.fase === 'salvando' &&
              (atrasado(marcDoRun.diaIdx, marcDoRun.indice) || (marcDoRun.diaIdx === diaIdx && marcDoRun.indice === indice))) {
            // a página é a verdade: ou o armazenamento está para trás (virada
            // de dia), ou coincidem — ou seja, este salvamento sofreu postback
            diaIdx = marcDoRun.diaIdx; indice = marcDoRun.indice;
            const achou = await fecharBanner();
            if (achou || passoAtual(document) === 'profissional') {
              ao && ao.pessoa && ao.pessoa({ resultado: 'ok', cns: marcDoRun.cns, det: 'confirmado após recarga', indice, diaIdx, data: (dias[diaIdx] || {}).data });
              indice++;
              marcar({ fase: 'idle', diaIdx, indice });
            }
          }
          if (marcDoRun.fase === 'salvandoDia') {
            // a confirmação do dia sofreu recarga no meio: a página é a verdade
            diaIdx = marcDoRun.diaIdx; indice = ((dias[diaIdx] || {}).pessoas || []).length;
            if (passoAtual(document) === 'lista') {
              log('dia confirmado (retomada após recarga)');
              marcar({ fase: 'idle', diaIdx: diaIdx + 1, indice: 0 });
              diaIdx++; indice = 0;
            } else if (await fecharPopupSucesso()) {
              await esperarPor(() => passoAtual(document) === 'lista',
                { tentativaMs: 250, timeoutMs: cfg.timeoutPassoMs }).catch(() => { });
              log('dia confirmado (modal fechado na retomada)');
              marcar({ fase: 'idle', diaIdx: diaIdx + 1, indice: 0 });
              diaIdx++; indice = 0;
            } else {
              log('confirmação do dia ficou pendente — refaz no fluxo normal', 'aviso');
              marcar({ fase: 'idle', diaIdx, indice });
            }
          }
        } else {
          // tolera banner esquecido de uma rodada anterior (sem esperar à toa)
          for (const d of document.querySelectorAll('.ui-dialog, .modal, div, span')) {
            if (!visivel(d)) continue;
            const t = norm(d.textContent);
            if (t && t.length < 200 && /sucesso|gravad|salvo|registrad/.test(t)) { d.click(); break; }
          }
        }

        // 2) varre os dias; em cada um abre a visita e preenche as pessoas
        while (diaIdx < dias.length) {
          if (S.parado) { log('PARADO pelo usuário', 'aviso'); break; }
          const dia = dias[diaIdx] || { data: '', pessoas: [] };
          const pessoas = dia.pessoas || [];
          ao && ao.dia && ao.dia({ diaI: diaIdx + 1, diaTotal: dias.length, data: dia.data, total: pessoas.length });

          // o SissOnline BLOQUEIA data futura: pula o dia inteiro com aviso
          if (diaFutura(dia.data)) {
            log('dia ' + dia.data + ' é FUTURO — o site não permite visitas futuras; pulando o dia inteiro', 'aviso');
            for (let k = 0; k < pessoas.length; k++) {
              ao && ao.pessoa && ao.pessoa({ resultado: 'excecao', cns: pessoas[k].cns, det: 'dia ' + dia.data + ' no futuro — o site não permite inserir', indice: k, diaIdx, data: dia.data });
            }
            marcar({ fase: 'idle', diaIdx: diaIdx + 1, indice: 0 });
            diaIdx++; indice = 0;
            continue;
          }

          let passo = passoAtual(document);
          if (passo === 'lista') {
            log('tela de listagem: abrindo a tela de dados do profissional (+ da listagem)');
            await irParaTelaProfissional();
            passo = 'profissional';
          }
          if (passo === 'desconhecido') {
            log('esta página não é a ficha de visita — parando para não preencher no lugar errado', 'erro');
            ao && ao.fim && ao.fim({ paradoPorPagina: true });
            return;
          }
          // formulário aberto é de OUTRO dia? cancela e abre o do dia certo
          if (passo === 'visita' && dia.data) {
            const df = document.getElementById('txtDataFicha');
            const dataForm = df ? String(df.value || '') : '';
            if (dataForm && dataForm !== dia.data) {
              log('formulário aberto é do dia ' + dataForm + '; cancelando para abrir o de ' + dia.data, 'aviso');
              await cancelarFichaAberta();
              passo = passoAtual(document);
              // o descarte pode ter recarregado a página na LISTAGEM: reentra
              if (passo === 'lista') {
                log('descarte levou à listagem — reabrindo a tela de dados do profissional');
                await irParaTelaProfissional();
                passo = 'profissional';
              }
            }
          }
          if (passo === 'profissional') {
            await garantirCabecalho(exec.profissional, dia);
          }

          while (indice < pessoas.length) {
            if (S.parado) { log('PARADO pelo usuário', 'aviso'); break; }
            const pessoa = pessoas[indice];
            const ctx = { dia, diaIdx, indice, microarea: exec.microarea, runId: exec.runId };
            ao && ao.progresso && ao.progresso({ diaI: diaIdx + 1, diaTotal: dias.length, data: dia.data, i: indice + 1, total: pessoas.length });

            if (pessoa.manual) {
              ao && ao.pessoa && ao.pessoa({ resultado: 'pulada', cns: pessoa.cns, det: pessoa.obs || 'marcada como manual no plano', indice, diaIdx, data: dia.data });
              indice++; marcar({ fase: 'idle', diaIdx, indice });
              continue;
            }
            try {
              // abre o formulário na HORA CERTA: nunca para quem é manual
              // (a abertura antecipada consumia o "+" de um caso manual e
              // deixava fichas sujas abertas à toa — visto ao vivo 21/10)
              let pAgora = passoAtual(document);
              if (pAgora === 'lista') {
                log('página caiu na listagem no meio do dia — reabrindo a tela de dados');
                await irParaTelaProfissional();
                await garantirCabecalho(exec.profissional, dia);
                pAgora = 'profissional';
              }
              if (pAgora !== 'visita') await abrirVisita();
              await preencherVisita(pessoa, ctx);
              const achou = await fecharBanner();
              if (!achou && passoAtual(document) === 'visita') {
                // pode ser recarga em voo (a página vai morrer e a retomada
                // pós-recarga assume): só é falha REAL se o marcador ainda
                // apontar ESTA pessoa — senão, outra instância já assumiu
                const m2 = lerMarcador();
                if (m2 && m2.fase === 'salvando' && m2.cns === pessoa.cns &&
                    m2.diaIdx === ctx.diaIdx && m2.indice === ctx.indice) {
                  throw new Error('o site não confirmou o salvamento (formulário ainda aberto)');
                }
                const eSub = new Error('salvamento já assumido pela retomada');
                eSub.substituido = true; throw eSub;
              }
              marcar({ fase: 'idle', diaIdx, indice: indice + 1 });
              ao && ao.pessoa && ao.pessoa({ resultado: 'ok', cns: pessoa.cns, det: '', indice, diaIdx, data: dia.data });
              indice++;
              // a próxima abre no topo do laço (e quem é manual não abre ficha)
            } catch (e) {
              if (e && (e.estrutural || e.parado)) throw e;  // estrutural/parar: não conta como falha e não avança
              if (e && e.substituido) throw e;               // a retomada assumiu: quem roda agora reporta
              const excecao = !!(e && e.excecao);
              log('pessoa ' + (indice + 1) + ' (' + pessoa.cns + '): ' + (e && e.message), excecao ? 'aviso' : 'erro');
              ao && ao.pessoa && ao.pessoa({ resultado: excecao ? 'excecao' : 'falha', cns: pessoa.cns, det: e ? e.message : '', indice, diaIdx, data: dia.data });
              indice++; marcar({ fase: 'idle', diaIdx, indice });
              // NUNCA para o fluxo: segue para a próxima (o topo do laço
              // abre o formulário de quem for preenchida)
              try { await fecharBanner(); } catch (e2) { /* a retomada pelo fundo cuida disso */ }
            }
          }

          if (S.parado) break;
          // se ficou uma ficha aberta no fim do dia (ex.: o último caso virou
          // exceção), cancela — a confirmação do dia é na tela 2
          if (passoAtual(document) === 'visita') {
            log('uma ficha ficou aberta no fim do dia — cancelando para voltar à tela de dados');
            await cancelarFichaAberta();
          }
          // o descarte (ou um postback) pode ter deixado a página na listagem:
          // o Salvar do dia fica na tela 2, então reentra antes de confirmar
          if (passoAtual(document) === 'lista') {
            log('página na listagem — reabrindo a tela de dados para confirmar o dia');
            await irParaTelaProfissional();
            await garantirCabecalho(exec.profissional, dia);
          }
          // fim do dia: confirma TODAS as visitas no site (Salvar + modal
          // "Sucesso!"); o site volta para a tela de listagem e SÓ ENTÃO
          // o dia avança. Se falhar, para com erro e "Continuar" refaz.
          if (pessoas.length && pessoas.some(p => !p.manual)) {
            if (temVisitasNaGrade()) {
              try {
                await salvarDia({ diaIdx, totalDias: dias.length, runId: exec.runId });
              } catch (e) {
                if (e && e.parado) throw e;
                log('falha ao confirmar o dia: ' + (e && e.message), 'erro');
                ao && ao.fim && ao.fim({ erro: 'dia ' + (dia.data || (diaIdx + 1)) + ': ' + (e && e.message), paradoPorErro: true });
                return;
              }
            } else {
              log('nenhuma ficha neste dia — não há nada para confirmar', 'aviso');
            }
          }
          diaIdx++; indice = 0;
          marcar({ fase: 'idle', diaIdx, indice });
          log('dia concluído' + (diaIdx < dias.length ? '; seguindo para o próximo dia' : ''));
        }

        if (S.parado) { ao && ao.fim && ao.fim({ paradoPeloUsuario: true }); return; }
        if (diaIdx >= dias.length) {
          ao && ao.fim && ao.fim({});
        }
      } catch (e) {
        if (e && e.substituido) {
          // a página recarregou e a instância da retomada assumiu o
          // trabalho: sai em silêncio — o "fim" legítimo virá dela
          log('recarga assumiu a execução (esta instância sai para não duplicar)', 'aviso');
          return;
        }
        if (e && e.parado) {
          log('PARADO pelo usuário — o que já foi salvo permanece salvo; clique em "Continuar de onde parou" para retomar', 'aviso');
          ao && ao.fim && ao.fim({ paradoPeloUsuario: true });
        } else {
          log('erro geral do motor: ' + (e && e.message), 'erro');
          ao && ao.fim && ao.fim({ erro: String(e && e.message), paradoPorErro: true });
        }
      } finally {
        global.__sisAutoRodando = false;
        S.rodando = false;
      }
    }

    return {
      rodar,
      parar: () => { S.parado = true; },
      util: { validarCns, idadeDe, marcarPorTexto, esperarPor, setValor, norm, passoAtual }
    };
  }

  /* ================= Arboviroses — Apps Script Web App ===================== */
  /* Um envio = um imóvel, e o robô ENVIA SOZINHO. Preenche apenas: unidade
   * (escolhida no AD — sem opção casada é erro ESTRUTURAL e nada é enviado),
   * agente, bairro, rua, número, complemento (''), data e o radio
   * Trabalhado|Fechado ("não realizada" => Fechado; Recusa => manual, fora
   * do robô). Todo o resto FICA INTOCADO (criadouros/água/larva, controle
   * mec./alt., zoonoses, observações) = exceção manual do usuário.
   * Envio pendente (modal "Ok" não reconhecido / recarga no meio) NUNCA é
   * reenviado às cegas: vira exceção e o usuário confere no site. */
  const PADRAO_ARBO = {
    sel: {
      unidade: '#unidade', agente: '#agente', bairro: '#bairro',
      rua: '#rua', numero: '#numero', complemento: '#complemento',
      data: '#data', situacaoTrabalhado: 'Trabalhado', situacaoFechado: 'Fechado',
      enviar: 'button.bt'
    },
    ritmoMs: 200,            // folga entre ações (formulário leve)
    margemMs: 400,
    timeoutPassoMs: 15000,
    timeoutModalMs: 20000,   // espera do modal "Ok" após o Enviar
    pausaAposOkMs: 800       // formulário recicla antes da próxima casa
  };

  function criarArbo(cfgUser, ao) {
    const cfg = Object.assign({}, PADRAO_ARBO, cfgUser || {});
    cfg.sel = Object.assign({}, PADRAO_ARBO.sel, (cfgUser && cfgUser.sel) || {});
    const S = { cfg, ao, parado: false, rodando: false };
    const log = (t, tipo) => ao && ao.log && ao.log(t, tipo || 'info');

    const gravarMarcador = (m) => { try { global.sessionStorage.setItem(CHAVE_MARCADOR, JSON.stringify(m)); } catch (e) { } };
    const lerMarcador = () => { try { return JSON.parse(global.sessionStorage.getItem(CHAVE_MARCADOR) || 'null'); } catch (e) { return null; } };

    const excecao = (msg) => { const e = new Error(msg); e.excecao = true; return e; };
    const estrutural = (msg) => { const e = new Error(msg); e.estrutural = true; return e; };
    const parado = (msg) => { const e = new Error(msg || 'PARADO pelo usuário'); e.parado = true; return e; };

    const campo = (id) => document.getElementById(id);
    const formVisivel = () => visivel(campo('unidade'));
    const obrig = (id) => {
      const el = campo(id);
      if (!el) throw estrutural('campo #' + id + ' não existe mais no formulário (o site mudou) — nada foi enviado');
      return el;
    };

    /* botão por rótulo EXATO normalizado ("Enviar" / "Ok"). O modal do Apps
     * Script nem sempre é <button>: se não achar em botões, procura o
     * elemento visível cujo texto inteiro é o rótulo e clica nele. */
    const acharBotao = (rotulos) => {
      const alvos = Array.isArray(rotulos) ? rotulos : [rotulos];
      for (const b of document.querySelectorAll('button, input[type=button], input[type=submit], [role=button]')) {
        if (!visivel(b)) continue;
        const t = norm(b.textContent || b.value || '');
        if (alvos.indexOf(t) >= 0) return b;
      }
      for (const b of document.querySelectorAll('a, span, div')) {
        if (!visivel(b)) continue;
        const t = norm(b.textContent || '');
        if (alvos.indexOf(t) >= 0) return b;
      }
      return null;
    };

    const MODAL_OK = ['ok', 'okay', 'entendi', 'fechar'];

    /* diálogos NATIVOS (alert/confirm do Apps Script) interceptados pelo hook
     * em world MAIN do background e repassados via postMessage — o Arboviroses
     * não dá retorno nenhum ao usuário, então a MENSAGEM do form é ouro */
    let nAlertas = 0, ultimoAlerta = '';

    /* diÁlogo = overlay de confirmação/erro do próprio form. O contêiner que
     * tem #unidade dentro É o form (nunca um modal) — sem essa exclusão o
     * form inteiro pareceria um diÁlogo e o Enviar seria clicado à toa. */
    const dialogoAberto = () => {
      for (const d of document.querySelectorAll('[role=dialog], [role=alertdialog], .modal, .dialog, .goog-modaloverlay, [class*=modal], [class*=Modal], [class*=dialog], [class*=Dialog], [class*=popup], [class*=overlay]')) {
        if (!visivel(d)) continue;
        if (d.querySelector('#unidade')) continue;
        const t = (d.innerText || '').replace(/\s+/g, ' ').trim();
        if (t) return d;
      }
      return null;
    };

    /* UM botão visível dentro do diÁlogo => é fechamento/ack. Um "sim/não"
     * de confirmação sempre tem 2 botões — por isso NUNCA clicamos genérico:
     * adivinhar "sim" poderia reenviar ou cancelar algo. */
    const botaoUnicoDeDialogo = () => {
      const d = dialogoAberto();
      if (!d) return null;
      const bs = [];
      for (const b of d.querySelectorAll('button, [role=button], input[type=button], input[type=submit], a')) {
        if (visivel(b)) bs.push(b);
      }
      return bs.length === 1 ? bs[0] : null;
    };

    /* fecha modal pendurado (início do run, topo do laço, fim de falha);
     * só age com um diÁlogo ABERTO e rótulo de fechamento — devolve o clicado */
    const fecharModalPendente = () => {
      const d = dialogoAberto();
      if (!d) return null;
      let b = null;
      for (const cand of d.querySelectorAll('button, [role=button], input[type=button], input[type=submit], a, span, div')) {
        if (!visivel(cand)) continue;
        const t = norm(cand.textContent || cand.value || '');
        if (MODAL_OK.indexOf(t) >= 0) { b = cand; break; }
      }
      if (!b) b = botaoUnicoDeDialogo();
      if (b) { try { b.click(); } catch (e) { } }
      return b;
    };

    /* "o que há na tela" para o log quando nada casa — a prova que a próxima
     * tentativa usa para calibrar (diálogo, botões, se a data/form voltaram) */
    const descreverTela = () => {
      const v = (id) => { const el = campo(id); return el ? String(el.value || '(vazio)').slice(0, 30) : '(sem campo)'; };
      const d = dialogoAberto();
      const bts = [];
      for (const b of document.querySelectorAll('button, [role=button], input[type=button], input[type=submit], a')) {
        if (!visivel(b)) continue;
        const t = norm(b.textContent || b.value || '');
        if (t && bts.indexOf(t) < 0) bts.push(t);
        if (bts.length >= 14) break;
      }
      const situ = campo('Trabalhado') && campo('Trabalhado').checked ? 'Trabalhado'
        : (campo('Fechado') && campo('Fechado').checked ? 'Fechado' : 'nenhum');
      return (d ? 'diálogo: "' + (d.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 200) + '"' : 'diálogo: nenhum') +
        ' · botões: [' + bts.join(', ') + '] · campos: data=' + v('data') +
        ' rua=' + v('rua') + ' n=' + v('numero') + ' · rádio=' + situ +
        ' · diálogos nativos: ' + nAlertas + (ultimoAlerta ? ' (último: "' + ultimoAlerta.slice(0, 80) + '")' : '') +
        ' · iframes=' + document.querySelectorAll('iframe').length;
    };

    /* unidade: o placeholder "Escolha uma unidade" NÃO é opção. Casa o texto
     * do plano com o rótulo real da <option> (igualdade, ou inclusão única
     * quando o digitado é parcial); nada casado => erro ESTRUTURAL que para
     * tudo sem enviar, listando as opções do site para o usuário corrigir. */
    const escolherUnidade = (texto) => {
      const sel = campo('unidade');
      if (!sel || sel.tagName !== 'SELECT') throw estrutural('campo #unidade não encontrado — esta tela não é o formulário do Arboviroses; nada foi enviado');
      const alvo = norm(texto);
      if (!alvo) throw estrutural('unidade vazia no plano — escolha no AD (Configurações → Nome do funcionário → Unidade) e exporte de novo');
      let achada = null, unica = null, nParcial = 0;
      for (const o of sel.options) {
        const t = norm(o.textContent);
        if (t === alvo || norm(o.value) === alvo) { achada = o; break; }
        if (t && t.indexOf(alvo) >= 0) { nParcial++; unica = o; }
      }
      if (!achada && nParcial === 1) achada = unica;   // parcial só se for ÚNICA
      if (!achada) {
        const lista = Array.from(sel.options).slice(0, 12).map(o => norm(o.textContent)).filter(Boolean).join(' · ');
        throw estrutural('unidade "' + texto + '" não encontrada no formulário (opções: ' + (lista || 'nenhuma') + ') — corrija no AD e re-exporte; nada foi enviado');
      }
      if (sel.value !== achada.value) {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
        setter.call(sel, achada.value);
        sel.dispatchEvent(new Event('input', { bubbles: true }));
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return achada;
    };

    /* input[type=date] NÃO aceita digitação tecla a tecla: setter direto */
    const setData = (el, iso) => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(el, iso);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      if (el.value !== iso) throw excecao('o campo de data recusou ' + iso);
    };
    const paraIso = (br) => {
      const s = String(br || '').trim();
      const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
      if (m) return m[3] + '-' + m[2] + '-' + m[1];
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
      return null;
    };

    const marcarSituacao = (status) => {
      const id = status === 'realizada' ? cfg.sel.situacaoTrabalhado
        : (status === 'nao' ? cfg.sel.situacaoFechado : null);
      if (!id) throw excecao('status "' + status + '" fora do escopo do robô (só trabalhada / não realizada) — resolva à mão');
      const el = campo(id);
      if (!el) throw estrutural('radio #' + id + ' não existe mais no formulário (o site mudou) — nada foi enviado');
      if (!el.checked) el.click();
      if (!el.checked) throw excecao('o radio ' + id + ' não marcou');
    };

    /* só OS NOSSOS campos; todo o resto do formulário fica intocado */
    const preencherImovel = (pessoa, exec, ctx) => {
      escolherUnidade(exec.unidade); // 1ª trava: sem unidade, nada segue
      if (!formVisivel()) throw excecao('formulário não está visível');
      // agente/bairro: constantes da rodada; valor vazio NÃO apaga o que o
      // formulário já trouxe (só avisa — nunca destruir pré-preenchimento)
      if (String(exec.profissional || '').trim()) setValor(obrig('agente'), String(exec.profissional));
      else log('agente vazio no plano — mantendo o valor que o formulário trouxe', 'aviso');
      if (String(exec.bairro || '').trim()) setValor(obrig('bairro'), String(exec.bairro));
      if (!norm(pessoa.rua)) throw excecao('imóvel sem rua no plano — resolva no AD e re-exporte');
      setValor(obrig('rua'), String(pessoa.rua || ''));
      setValor(obrig('numero'), String(pessoa.numero || ''));
      const comp = campo('complemento');        // complemento é sempre ''
      if (comp) setValor(comp, '');
      const iso = paraIso(ctx.dia.data);
      if (!iso) throw excecao('data "' + ctx.dia.data + '" fora do formato dd/mm/aaaa');
      setData(obrig('data'), iso);
      marcarSituacao(pessoa.status);
      // conferência DEPOIS de todos os eventos: um handler do form (alert de
      // validação, por exemplo) pode ter ESVAZIADO/devolvido um campo depois
      // de a gente preencher — pegar AQUI, antes do Enviar (nunca manda errado)
      const naoVazio = (id) => {
        const el = campo(id);
        if (el && !String(el.value || '').trim()) throw excecao('o form esvaziou #' + id + ' depois de preenchido (validação do próprio form) — nada foi enviado');
      };
      naoVazio('rua'); naoVazio('numero');
      if (String(exec.profissional || '').trim()) naoVazio('agente');
      if (String(exec.bairro || '').trim()) naoVazio('bairro');
      const dEl = campo('data');
      if (!dEl || dEl.value !== iso) throw excecao('a data voltou para "' + (dEl ? dEl.value : '(sem campo)') + '" depois de preenchida (o form recusou) — nada foi enviado');
      const st = campo('Trabalhado'), sf = campo('Fechado');
      const marcado = (pessoa.status === 'realizada' ? st : sf);
      if (!marcado || !marcado.checked) throw excecao('o rádio de situação não ficou marcado — nada foi enviado');
    };

    /* clica Enviar e fecha o modal "Ok"; marcador 'enviando' cobre o intervalo:
     * se a página morrer no meio, a retomada decide (modal => confirma;
     * sem modal => exceção — nunca reenvia às cegas) */
    const enviarEConfirmar = async (ctx) => {
      // sobra de etapa anterior: fecha ANTES de tudo (nunca clica com overlay)
      if (fecharModalPendente()) await dormir(cfg.pausaAposOkMs);
      const dAberto = dialogoAberto();
      if (dAberto) throw estrutural('há um diálogo aberto que não dá para fechar com segurança: "' +
        (dAberto.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 150) + '" — feche à mão e use "Continuar de onde parou"; nada foi enviado');
      const btn = acharBotao('enviar');
      if (!btn) throw excecao('botão "Enviar" não encontrado');
      const estadoAntes = String((campo('rua') || {}).value || '');
      gravarMarcador({ fase: 'enviando', diaIdx: ctx.diaIdx, indice: ctx.indice, cns: ctx.cns, rua: ctx.rua, numero: ctx.numero, runId: ctx.runId });
      await dormir(cfg.ritmoMs + cfg.margemMs);
      const nAntes = nAlertas;
      btn.click();
      log('enviando ' + (ctx.rua || '') + ' ' + (ctx.numero || '') + ' — esperando a confirmação');
      let modal = null, viaAlerta = false;
      try {
        // o "Ok" do Arboviroses é DIÁLOGO NATIVO (alert/confirm — não vive no
        // DOM): o hook do background responde e avisa por postMessage; o
        // esperarPor ora acha o "Ok" no DOM ora recebe esse aviso
        modal = await esperarPor(() => {
          if (nAlertas > nAntes) return { alerta: true };
          return acharBotao(MODAL_OK);
        }, { tentativaMs: 250, timeoutMs: cfg.timeoutModalMs, desc: 'confirmação do envio' });
        if (modal && modal.alerta) { viaAlerta = true; modal = null; }
      } catch (e) { modal = null; }
      if (viaAlerta) {
        log('confirmação recebida como diálogo nativo (o form não mostra modal no DOM): "' + ultimoAlerta + '"', 'aviso');
        await esperarPor(() => formVisivel(), { tentativaMs: 250, timeoutMs: cfg.timeoutPassoMs, desc: 'formulário para a próxima casa' }).catch(() => { });
        gravarMarcador({ fase: 'idle', diaIdx: ctx.diaIdx, indice: ctx.indice + 1, runId: ctx.runId });
        return;
      }
      if (!modal) modal = botaoUnicoDeDialogo();   // rótulo fora do padrão + 1 botão só = ack seguro
      if (!modal) {
        // o Apps Script só limpa o form no callback de SUCESSO: form zerado
        // e sem diÁlogo = confirmação implícita (reportada com a ressalva)
        const depois = String((campo('rua') || {}).value || '');
        if (estadoAntes && !depois) {
          log('formulário reiniciou sem modal — confirmação implícita do envio (confirme o imóvel no site)', 'aviso');
          await esperarPor(() => formVisivel(), { tentativaMs: 250, timeoutMs: cfg.timeoutPassoMs, desc: 'formulário para a próxima casa' }).catch(() => { });
          gravarMarcador({ fase: 'idle', diaIdx: ctx.diaIdx, indice: ctx.indice + 1, runId: ctx.runId });
          return;
        }
        throw estrutural('o modal "Ok" não apareceu após o Enviar — o envio PODE TER SIDO FEITO (nada foi reenviado); na tela: ' +
          descreverTela() + ' — confira o imóvel no site e use "Continuar de onde parou"');
      }
      modal.click();
      await dormir(cfg.pausaAposOkMs);
      await esperarPor(() => formVisivel(), { tentativaMs: 250, timeoutMs: cfg.timeoutPassoMs, desc: 'formulário para a próxima casa' }).catch(() => { });
      gravarMarcador({ fase: 'idle', diaIdx: ctx.diaIdx, indice: ctx.indice + 1, runId: ctx.runId });
    };

    async function rodar(exec) {
      if (global.__sisAutoRodando) { log('motor já em execução nesta página (ignorando retomada duplicada)', 'aviso'); return; }
      global.__sisAutoRodando = true;
      S.rodando = true;
      const diasBrutos = (exec.dias && exec.dias.length) ? exec.dias : (exec.dia ? [exec.dia] : []);
      // O ARBOVIROSES REGISTRA O IMÓVEL, NÃO A PESSOA: o plano vem por pessoa
      // (o SissOnline precisa do CNS de cada morador) e a mesma casa com N
      // moradores viraria N registros iguais (visto 22/10: a casa 15 foi
      // enviada 8×). Aqui cada dia vira lista de IMÓVEIS: 1 endereço = 1 envio
      // (o primeiro morador que NÃO está como manual representa; os demais
      // seguem como "pulados" com a explicação no resumo).
      const chaveCasa = (p) => norm(String(p.rua || '')) + '|' + norm(String(p.numero || '').replace(/^0+(?=\d)/, ''));
      const dias = diasBrutos.map(dia => {
        const vistas = {};
        const pessoas = (dia.pessoas || []).map(p => {
          const k = chaveCasa(p);
          if (vistas[k]) return { manual: true, cns: p.cns, rua: p.rua, numero: p.numero, obs: 'mesma casa de ' + vistas[k] + ' — 1 registro por imóvel no Arboviroses' };
          if (!p.manual) vistas[k] = p.nome || p.cns || '?';
          return p;
        });
        return Object.assign({}, dia, { pessoas });
      });
      let diaIdx = Number.isInteger(exec.diaIdx) ? exec.diaIdx : 0;
      let indice = Number.isInteger(exec.indice) ? exec.indice : 0;
      const totalGeral = diasBrutos.reduce((s, d) => s + ((d.pessoas || []).length), 0);
      const totalImoveis = dias.reduce((s, d) => s + ((d.pessoas || []).filter(p => !p.manual).length), 0);
      log('Jaci Arboviroses v' + VERSAO + ' — ' + dias.length + (dias.length === 1 ? ' dia' : ' dias') + ', ' + totalImoveis + ' imóveis (' + totalGeral + ' pessoas no plano; moradores da mesma casa viram 1 envio só), envio automático (unidade: ' + (exec.unidade || '?') + ')');
      // escuta os diálogos nativos respondidos pelo hook (world MAIN) do fundo:
      // sem ela o form congela tudo e não há como saber o que ele disse
      const aoAlerta = (ev) => {
        const d = ev && ev.data;
        if (!d || !d.sisautoAlerta) return;
        nAlertas++; ultimoAlerta = d.sisautoAlerta.msg || '';
        log('o form exibiu ' + (d.sisautoAlerta.tipo || 'diálogo') + ': "' + ultimoAlerta + '" (respondido automaticamente)', 'aviso');
      };
      global.addEventListener('message', aoAlerta);
      try {
        // segunda trava do frame: o fundo já filtra, aqui é a confirmação local
        if (!campo('unidade')) throw estrutural('esta página não tem o formulário do Arboviroses (#unidade) — nada foi feito');
        const marcar = (m) => gravarMarcador(Object.assign({ runId: exec.runId }, m));
        const marc = lerMarcador();
        const marcDoRun = (marc && marc.runId === exec.runId) ? marc : null;
        const atrasado = (d, i) => (d > diaIdx || (d === diaIdx && i > indice));
        if (marcDoRun && marcDoRun.fase === 'enviando' &&
            (atrasado(marcDoRun.diaIdx, marcDoRun.indice) || (marcDoRun.diaIdx === diaIdx && marcDoRun.indice === indice))) {
          // recarga NO MEIO do envio: modal aberto => era a confirmação dele;
          // sem modal => envio PENDENTE (exceção — o usuário confere no site)
          diaIdx = marcDoRun.diaIdx; indice = marcDoRun.indice;
          const modal = acharBotao(MODAL_OK) || botaoUnicoDeDialogo();
          if (modal) {
            modal.click(); await dormir(cfg.pausaAposOkMs);
            log('retomada: confirmação do envio anterior confirmada');
            ao && ao.pessoa && ao.pessoa({ resultado: 'ok', cns: marcDoRun.cns || '', det: 'confirmado na retomada', indice, diaIdx, data: (dias[diaIdx] || {}).data });
          } else {
            log('retomada: envio ficou PENDENTE (nenhum modal) — não vou reenviar às cegas; confira o imóvel no site', 'aviso');
            ao && ao.pessoa && ao.pessoa({ resultado: 'excecao', cns: marcDoRun.cns || '', det: 'envio pendente (recarga no meio) — confira o imóvel no site antes de repetir', indice, diaIdx, data: (dias[diaIdx] || {}).data });
          }
          indice++;
          marcar({ fase: 'idle', diaIdx, indice });
        } else if (!marcDoRun) {
          // confirmação esquecida de uma rodada anterior: só fecha (já foi)
          const sobra = fecharModalPendente();
          if (sobra) { log('fechando confirmação esquecida de uma rodada anterior'); await dormir(cfg.pausaAposOkMs); }
        }

        while (diaIdx < dias.length) {
          if (S.parado) { log('PARADO pelo usuário', 'aviso'); break; }
          const dia = dias[diaIdx] || { data: '', pessoas: [] };
          const pessoas = dia.pessoas || [];
          ao && ao.dia && ao.dia({ diaI: diaIdx + 1, diaTotal: dias.length, data: dia.data, total: pessoas.length });

          while (indice < pessoas.length) {
            if (S.parado) { log('PARADO pelo usuário', 'aviso'); break; }
            const pessoa = pessoas[indice];
            const ctx = { dia, diaIdx, indice, microarea: exec.microarea, runId: exec.runId, cns: pessoa.cns, rua: pessoa.rua, numero: pessoa.numero };
            ao && ao.progresso && ao.progresso({ diaI: diaIdx + 1, diaTotal: dias.length, data: dia.data, i: indice + 1, total: pessoas.length });

            if (pessoa.manual) {
              ao && ao.pessoa && ao.pessoa({ resultado: 'pulada', cns: pessoa.cns, det: pessoa.obs || 'marcada como manual no plano', indice, diaIdx, data: dia.data });
              indice++; marcar({ fase: 'idle', diaIdx, indice });
              continue;
            }
            try {
              // a tela precisa ser o formulário; sumiu => ESTRUTURAL (para tudo)
              await esperarPor(() => formVisivel(), { tentativaMs: 250, timeoutMs: cfg.timeoutPassoMs, desc: 'formulário do Arboviroses' })
                .catch(() => { throw estrutural('o formulário do Arboviroses sumiu da tela — nada foi enviado; reabra a página e use "Continuar de onde parou"'); });
              if (fecharModalPendente()) { log('modal do passo anterior fechado antes de continuar'); await dormir(cfg.pausaAposOkMs); }
              log('preenchendo imóvel ' + (indice + 1) + '/' + pessoas.length + ' (' + (pessoa.rua || '') + ' ' + (pessoa.numero || '') + ')');
              preencherImovel(pessoa, exec, ctx);
              await dormir(cfg.ritmoMs + cfg.margemMs);
              await enviarEConfirmar(ctx);
              ao && ao.pessoa && ao.pessoa({ resultado: 'ok', cns: pessoa.cns, det: '', indice, diaIdx, data: dia.data });
              indice++;
              marcar({ fase: 'idle', diaIdx, indice });
            } catch (e) {
              if (e && (e.estrutural || e.parado)) throw e;  // para tudo (sem avançar)
              const ehExcecao = !!(e && e.excecao);
              log('imóvel ' + (indice + 1) + ' (' + (pessoa.rua || '') + ' ' + (pessoa.numero || '') + '): ' + (e && e.message), ehExcecao ? 'aviso' : 'erro');
              ao && ao.pessoa && ao.pessoa({ resultado: ehExcecao ? 'excecao' : 'falha', cns: pessoa.cns, det: e ? e.message : '', indice, diaIdx, data: dia.data });
              indice++; marcar({ fase: 'idle', diaIdx, indice });
              // a próxima casa re-preenche tudo que é nosso; sobra de modal, fecha
              try { fecharModalPendente(); } catch (e2) { }
            }
          }
          if (S.parado) break;
          diaIdx++; indice = 0;
          marcar({ fase: 'idle', diaIdx, indice });
          log('dia concluído' + (diaIdx < dias.length ? '; seguindo para o próximo dia' : ''));
        }

        if (S.parado) { ao && ao.fim && ao.fim({ paradoPeloUsuario: true }); return; }
        if (diaIdx >= dias.length) ao && ao.fim && ao.fim({});
      } catch (e) {
        if (e && e.parado) {
          log('PARADO pelo usuário — o que já foi enviado permanece no site; "Continuar de onde parou" retoma', 'aviso');
          ao && ao.fim && ao.fim({ paradoPeloUsuario: true });
        } else {
          log('erro geral do motor Arboviroses: ' + (e && e.message), 'erro');
          ao && ao.fim && ao.fim({ erro: String(e && e.message), paradoPorErro: true });
        }
      } finally {
        global.removeEventListener('message', aoAlerta);
        global.__sisAutoRodando = false;
        S.rodando = false;
      }
    }

    return {
      rodar,
      parar: () => { S.parado = true; },
      util: { escolherUnidade, paraIso, marcarSituacao, acharBotao, esperarPor, setValor, norm }
    };
  }

  global.SisMotor = { criar, criarArbo, validarCns, idadeDe, PADRAO, PADRAO_ARBO, VERSAO, CK };
})(typeof window !== 'undefined' ? window : globalThis);
