'use strict';

/* ============================================================
   Modais de pessoa: cadastro, unificação, mensagem, importação
   ============================================================ */

function nextId(prefix, list) {
  const max = list.reduce((value, item) => {
    const match = String(item.id || '').match(/(\d+)$/);
    return Math.max(value, match ? Number(match[1]) : 0);
  }, 0);
  return `${prefix}${max + 1}`;
}
function nextCadastro() {
  const max = PATIENTS.reduce((value, patient) => Math.max(value, Number(onlyDigits(patient.cadastro)) || 0), 0);
  return String(max + 1).padStart(6, '0');
}
function patientOptions(selected = '', allowEmpty = false) {
  return `${allowEmpty ? '<option value="">Sem pessoa vinculada</option>' : ''}
    ${[...PATIENTS].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')).map(patient =>
      `<option value="${patient.id}" ${selected === patient.id ? 'selected' : ''}>${esc(patient.name)} — ${esc(patient.cadastro)}</option>`
    ).join('')}`;
}
function formValues(form) {
  const data = {};
  new FormData(form).forEach((value, key) => {
    if (Object.prototype.hasOwnProperty.call(data, key)) {
      if (!Array.isArray(data[key])) data[key] = [data[key]];
      data[key].push(String(value));
    } else {
      data[key] = String(value);
    }
  });
  return data;
}
function fieldBox(labelText, name, value = '', type = 'text', extra = '', readonly = false) {
  return `<label class="field ${extra}">
    <span>${esc(labelText)}</span>
    <input class="input input-block" type="${type}" name="${name}" value="${esc(value)}" ${readonly ? 'readonly aria-readonly="true" title="Gerado pelo Jaci; não editável"' : ''}>
  </label>`;
}
function selectBox(labelText, name, options, selected = '', extra = '') {
  return `<label class="field ${extra}">
    <span>${esc(labelText)}</span>
    <select class="select input-block" name="${name}">
      ${options.map(([value, label]) => `<option value="${esc(value)}" ${String(selected) === String(value) ? 'selected' : ''}>${esc(label)}</option>`).join('')}
    </select>
  </label>`;
}
function textAreaBox(labelText, name, value = '', extra = '', placeholder = '') {
  return `<label class="field ${extra}">
    <span>${esc(labelText)}</span>
    <textarea class="input input-block" name="${name}" placeholder="${esc(placeholder)}">${esc(value)}</textarea>
  </label>`;
}
function checkItem(name, value, labelText, checked = false) {
  return `<label class="check-item">
    <input type="checkbox" name="${name}" value="${value}" ${checked ? 'checked' : ''}>
    <span class="check-box">${icon('check')}</span>
    <span>${esc(labelText)}</span>
  </label>`;
}

/* ---------- Formulário de cadastro ---------- */

function openPatientForm(patientId = null) {
  const patient = patientId ? patientById(patientId) : null;
  const isEdit = Boolean(patient);
  const p = patient || {
    name: '', cadastro: nextCadastro(), cpf: '', cns: '', birth: '', phone: '', phone2: '',
    address: '', neighborhood: '', microarea: '03', risk: 'Baixo', conditions: [], summary: ''
  };
  showModal({
    title: isEdit ? 'Editar cadastro' : 'Novo cadastro',
    subtitle: isEdit
      ? `Ficha ${esc(p.cadastro)} • as alterações ficam no registro de ações.`
      : 'O número do cadastro é gerado pelo Jaci. Você pode completar os dados depois.',
    size: 'modal-lg',
    body: `<form class="form-stack" data-form="patient-save" data-patient="${isEdit ? p.id : ''}" id="patient-form">
      <div class="form-section">
        <div class="form-section-head"><h3>Identificação</h3><span>Uma pessoa, um cadastro</span></div>
        <div class="form-grid">
          ${fieldBox('Nome completo', 'name', p.name, 'text', 'span-2')}
          ${fieldBox('Cadastro', 'cadastro', p.cadastro, 'text', '', true)}
          ${fieldBox('Data de nascimento', 'birth', p.birth, 'date')}
          ${fieldBox('CPF', 'cpf', p.cpf === '—' ? '' : p.cpf)}
          ${fieldBox('CNS', 'cns', p.cns)}
          ${fieldBox('Telefone principal', 'phone', p.phone, 'tel')}
          ${fieldBox('Telefone alternativo', 'phone2', p.phone2 || '', 'tel')}
        </div>
        <div class="note note-compact">${icon('shield')} O CPF e o CNS são usados apenas para vincular a pessoa ao BI e evitar duplicidade. A conferência nunca altera a ficha sem confirmação.</div>
      </div>

      <div class="form-section">
        <div class="form-section-head"><h3>Endereço e equipe</h3><span>Território e vínculo</span></div>
        <div class="form-grid">
          ${fieldBox('Endereço', 'address', p.address, 'text', 'span-2')}
          ${fieldBox('Cidade / UF', 'city', p.city || 'Jundiaí — SP')}
          ${fieldBox('Microárea', 'microarea', p.microarea || '')}
          ${selectBox('Risco', 'risk', [['Baixo', 'Baixo'], ['Médio', 'Médio'], ['Alto', 'Alto']], p.risk)}
        </div>
      </div>

      <div class="form-section">
        <div class="form-section-head"><h3>Condições acompanhadas</h3><span>Isso cria as etiquetas e os programas da ficha</span></div>
        <div class="check-grid">
          ${checkItem('conditions', 'gestante', 'Gestante', p.conditions.includes('gestante'))}
          ${checkItem('conditions', 'cronico', 'Condição crônica', p.conditions.includes('cronico'))}
          ${checkItem('conditions', 'domiciliado', 'Domiciliado / acamado', p.conditions.includes('domiciliado'))}
          ${checkItem('conditions', 'mental', 'Saúde mental', p.conditions.includes('mental'))}
          ${checkItem('conditions', 'infantil', 'Criança de 0 a 5 anos', p.conditions.includes('infantil'))}
        </div>
      </div>

      <div class="form-section">
        <div class="form-section-head"><h3>Observações da equipe</h3><span>Opcional</span></div>
        ${textAreaBox('Resumo do cuidado', 'summary', p.summary, '', 'O que a equipe precisa saber sobre esta pessoa?')}
      </div>
    </form>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" type="submit" form="patient-form">${icon('save')}${isEdit ? 'Salvar alterações' : 'Criar cadastro'}</button>`
  });
}

/* ---------- Menu da ficha ---------- */

function openPatientMenu(patientId) {
  const patient = patientById(patientId);
  if (!patient) return;
  showModal({
    title: 'Ações da ficha',
    subtitle: `${esc(patient.name)} • cadastro ${esc(patient.cadastro)}`,
    size: 'modal-sm',
    body: `<div class="stack">
      <button class="menu-action" data-action="schedule-visit" data-patient="${patient.id}" type="button">
        <span class="stat-icon green">${icon('calendar')}</span>
        <span><strong>Agendar cuidado</strong><small>Visita, consulta, exame ou grupo</small></span>
      </button>
      <button class="menu-action" data-action="message-patient" data-patient="${patient.id}" type="button">
        <span class="stat-icon blue">${icon('whatsapp')}</span>
        <span><strong>Enviar mensagem</strong><small>WhatsApp, modelo ou fila local</small></span>
      </button>
      <button class="menu-action" data-action="edit-patient" data-patient="${patient.id}" type="button">
        <span class="stat-icon amber">${icon('edit')}</span>
        <span><strong>Editar cadastro</strong><small>Identificação, endereço e condições</small></span>
      </button>
      <button class="menu-action" data-action="print-patient" data-patient="${patient.id}" type="button">
        <span class="stat-icon purple">${icon('printer')}</span>
        <span><strong>Imprimir ficha</strong><small>Resumo do cuidado em uma página</small></span>
      </button>
      <button class="menu-action" data-action="merge-patient" type="button">
        <span class="stat-icon clay">${icon('copy')}</span>
        <span><strong>Unificar cadastros</strong><small>Revisar duplicidade com segurança</small></span>
      </button>
      <div class="divider"></div>
      <button class="menu-action is-danger" data-action="archive-patient" data-patient="${patient.id}" type="button">
        <span class="stat-icon clay">${icon('trash')}</span>
        <span><strong>Arquivar cadastro</strong><small>Some das listas, mas o histórico é preservado</small></span>
      </button>
    </div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>`
  });
}

/* ---------- Unificação segura ---------- */

const DUPLICATE_PAIRS = [
  {
    id: 'dup1',
    left: { cadastro: '004821', name: 'Maria Aparecida dos Santos', birth: '12/03/1958', cns: '898 0012 3456 789', cpf: '412.885.730-21', phone: '(11) 98765-4321' },
    right: { cadastro: '005102', name: 'Maria Aparecida S.', birth: '12/03/1958', cns: '898 0012 3456 789', cpf: '—', phone: '(11) 98765-4321' },
    match: 'CPF e nascimento', risk: 'Alto', tone: 'clay'
  },
  {
    id: 'dup2',
    left: { cadastro: '004822', name: 'José Carlos Ferreira', birth: '04/07/1949', cns: '897 0044 2210 336', cpf: '318.442.190-05', phone: '(11) 98120-7743' },
    right: { cadastro: '005118', name: 'José Carlos F.', birth: '04/07/1949', cns: '897 0044 2210 336', cpf: '—', phone: '—' },
    match: 'CNS e nome', risk: 'Alto', tone: 'clay'
  },
  {
    id: 'dup3',
    left: { cadastro: '004823', name: 'Ana Beatriz Oliveira', birth: '22/05/1998', cns: '896 0021 7744 120', cpf: '702.118.460-90', phone: '(11) 99654-2098' },
    right: { cadastro: '005133', name: 'Ana Beatriz O.', birth: '22/05/1998', cns: '—', cpf: '—', phone: '(11) 99654-2098' },
    match: 'Telefone e endereço', risk: 'Baixo', tone: 'amber'
  }
];

function openMerge(selectedId = 'dup1') {
  if (state.largeBase) {
    showModal({
      title: 'Unificar cadastros',
      subtitle: 'A base real chegou unificada por CNS, CPF e nome + nascimento.',
      body: `<div class="note">${icon('check-circle')}<span><strong>Nenhum par pendente.</strong> Os 16.000 cadastros reais já foram unidos na importação. Se aparecer uma duplicidade nova, ela entra aqui para revisão.</span></div>`,
      foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>`
    });
    return;
  }
  const pair = DUPLICATE_PAIRS.find(item => item.id === selectedId) || DUPLICATE_PAIRS[0];
  showModal({
    title: 'Unificar cadastros',
    subtitle: 'A unificação preserva todo o histórico dos dois registros e pode ser desfeita por 30 dias.',
    size: 'modal-lg',
    body: `<form data-form="merge-confirm" id="merge-form">
      <div class="form-section">
        <div class="form-section-head"><h3>Pares encontrados pela Faxina</h3><span>${DUPLICATE_PAIRS.length} revisões pendentes</span></div>
        <div class="merge-pairs">
          ${DUPLICATE_PAIRS.map(item => `<label class="merge-pair ${item.id === pair.id ? 'is-active' : ''}">
            <input type="radio" name="pair" value="${item.id}" ${item.id === pair.id ? 'checked' : ''}>
            <span class="merge-pair-copy">
              <strong>${esc(item.left.name)} <span class="muted">×</span> ${esc(item.right.name)}</strong>
              <span>${esc(item.left.cadastro)} e ${esc(item.right.cadastro)} • ${esc(item.match)}</span>
            </span>
            ${tag(item.risk, item.tone)}
          </label>`).join('')}
        </div>
      </div>

      <div class="form-section">
        <div class="form-section-head"><h3>Conferência lado a lado</h3><span>Escolha qual dado permanece</span></div>
        <div class="merge-compare">
          <div class="merge-side">
            <div class="merge-side-head"><strong>${esc(pair.left.name)}</strong>${tag(`Cadastro ${pair.left.cadastro}`, 'green')}</div>
            <dl class="merge-list">
              <div><dt>Nascimento</dt><dd>${esc(pair.left.birth)}</dd></div>
              <div><dt>CNS</dt><dd>${esc(pair.left.cns)}</dd></div>
              <div><dt>CPF</dt><dd>${esc(pair.left.cpf)}</dd></div>
              <div><dt>Telefone</dt><dd>${esc(pair.left.phone)}</dd></div>
            </dl>
          </div>
          <div class="merge-side is-other">
            <div class="merge-side-head"><strong>${esc(pair.right.name)}</strong>${tag(`Cadastro ${pair.right.cadastro}`, 'gray')}</div>
            <dl class="merge-list">
              <div><dt>Nascimento</dt><dd>${esc(pair.right.birth)}</dd></div>
              <div><dt>CNS</dt><dd>${esc(pair.right.cns)}</dd></div>
              <div><dt>CPF</dt><dd>${esc(pair.right.cpf)}</dd></div>
              <div><dt>Telefone</dt><dd>${esc(pair.right.phone)}</dd></div>
            </dl>
          </div>
        </div>
      </div>

      <div class="form-grid">
        ${selectBox('Manter como cadastro principal', 'keeper', [[pair.left.cadastro, `${pair.left.name} — ${pair.left.cadastro}`], [pair.right.cadastro, `${pair.right.name} — ${pair.right.cadastro}`]], pair.left.cadastro)}
        ${selectBox('Estratégia de dados', 'strategy', [['completar', 'Completar campos vazios com o outro registro'], ['manual', 'Revisar campo por campo depois']], 'completar')}
      </div>
      <div class="check-grid" style="margin-top:.7rem">
        ${checkItem('transfer', 'history', 'Transferir visitas, mensagens e anotações', true)}
        ${checkItem('transfer', 'notes', 'Manter uma nota explicando a unificação', true)}
      </div>
      <div class="note" style="margin-top:.8rem"><span class="strong">Nada é apagado agora.</span> O Jaci cria uma versão unificada, mantém os dois registros por 30 dias e registra a ação no histórico. A equipe pode desfazer.</div>
    </form>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" type="submit" form="merge-form">${icon('copy')}Unificar com revisão</button>`
  });
}

/* ---------- Mensagem para a pessoa ---------- */

function ensureThread(patient) {
  let thread = THREADS.find(item => item.patientId === patient.id);
  if (!thread) {
    thread = {
      id: nextId('th', THREADS),
      name: patient.name,
      patientId: patient.id,
      channel: 'WhatsApp',
      unread: 0,
      preview: '',
      time: '',
      messages: []
    };
    THREADS.unshift(thread);
  }
  return thread;
}
function sendPatientMessage(patient, text, from = 'me') {
  const thread = ensureThread(patient);
  const time = timeNow();
  thread.messages.push({ from, text, time });
  thread.preview = text;
  thread.time = time;
  thread.unread = from === 'patient' ? (thread.unread || 0) + 1 : 0;
  return thread;
}
function whatsappLink(phone, text) {
  let digits = onlyDigits(phone);
  if (digits.length <= 11) digits = `55${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
function openMessage(patientId) {
  const patient = patientById(patientId);
  if (!patient) return;
  const thread = THREADS.find(item => item.patientId === patient.id);
  const last = thread && thread.messages.length ? thread.messages[thread.messages.length - 1].text : '';
  showModal({
    title: 'Mensagem para a pessoa',
    subtitle: `${esc(patient.name)} • ${patient.phone ? esc(patient.phone) : 'sem telefone cadastrado'}`,
    body: `<form data-form="message-send" data-patient="${patient.id}" id="message-form">
      ${patient.phone ? '' : `<div class="note"><span class="strong">Sem telefone.</span> Complete o cadastro antes de enviar uma mensagem.</div>`}
      <div class="template-mini-row">
        ${TEMPLATES.slice(0, 4).map(template => `<button class="chip" type="button" data-action="template-insert" data-template="${esc(template.text)}">${icon('file-text')}${esc(template.title)}</button>`).join('')}
      </div>
      <label class="field" style="margin-top:.7rem">
        <span>Mensagem</span>
        <textarea class="input input-block" name="message" required placeholder="Escreva com calma. O texto fica na ficha da pessoa.">${esc(last ? '' : '')}</textarea>
        <span class="field-hint">A mensagem é registrada na ficha e no registro de ações. Nenhum dado clínico deve ser enviado por WhatsApp.</span>
      </label>
      <div class="note" style="margin-top:.7rem">${icon('shield')} <span class="strong">Privacidade:</span> só envie o necessário para o cuidado. O Jaci mantém a conversa vinculada ao cadastro.</div>
    </form>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-secondary" type="submit" form="message-form">${icon('clock')}Salvar na fila</button>
      <button class="btn btn-primary" data-action="whatsapp-open" data-patient="${patient.id}" type="button">${icon('whatsapp')}Abrir WhatsApp</button>`
  });
}

/* ---------- Importação do BI ---------- */

function openImportBI() {
  showModal({
    title: 'Importar do BI / e-SUS',
    subtitle: 'O Jaci importa os relatórios exportados do SISS e do Power BI.',
    body: `<div class="note">${icon('info')}<span><strong>A importação real é feita pelos relatórios do SISS.</strong> O Jaci reconhece Cadastro, Usuário Saúde, Cidadão/equipe e Óbitos, e une as pessoas por CNS, CPF e nome com nascimento. Não há base de exemplo.</span></div>
    <div class="modal-list" style="margin-top:.8rem">
      <div class="modal-list-item">${icon('file-text')}<span>Relatórios exportados em TSV, CSV ou TXT.</span></div>
      <div class="modal-list-item">${icon('shield')}<span>Os arquivos ficam só neste computador.</span></div>
    </div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" data-action="import-siss-base" type="button">${icon('upload')}Importar relatórios do SISS</button>`
  });
}

/* ---------- Cuidador(a) ---------- */

function openCaregiver(patientId) {
  const patient = patientById(patientId);
  if (!patient) return;
  const atual = patientCaregiver(patient) || {};
  const moradores = patientHousehold(patient).filter(person => person.patientId);
  const relacoes = ['Filha', 'Filho', 'Esposa', 'Esposo', 'Mãe', 'Pai', 'Irmã', 'Irmão', 'Neta', 'Neto', 'Sobrinha', 'Sobrinho', 'Vizinha', 'Vizinho', 'Outro'];
  showModal({
    title: 'Cuidador(a)',
    subtitle: `${patient.name} • cadastro ${patient.cadastro}`,
    body: `<form class="form-stack" data-form="caregiver-save" data-patient="${patient.id}" id="caregiver-form">
      ${moradores.length ? `<label class="field"><span>Quem mora no mesmo endereço</span>
        <select class="select input-block" name="member" data-caregiver-member>
          <option value="">Escolher da lista (opcional)</option>
          ${moradores.map(person => `<option value="${person.patientId}" data-phone="${esc(patientById(person.patientId)?.phone || '')}">${esc(person.name)}</option>`).join('')}
        </select>
        <span class="field-hint">Escolher aqui preenche o nome e o telefone do cadastro.</span>
      </label>` : `<div class="note note-compact">${icon('info')}<span>Nenhum outro cadastro no mesmo endereço. Você pode digitar o nome de quem cuida mesmo sem cadastro no Jaci.</span></div>`}
      ${fieldBox('Nome do cuidador(a)', 'name', atual.name || '')}
      ${selectBox('Relação com a pessoa', 'relation', relacoes.map(item => [item, item]), atual.relation || 'Filha')}
      ${fieldBox('Telefone do cuidador(a)', 'phone', atual.phone || '', 'tel')}
      <div class="note note-compact">${icon('shield')}<span>O cuidador(a) fica guardado só neste computador e aparece em Convivência e rede de apoio.</span></div>
    </form>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      ${atual.name ? `<button class="btn btn-ghost" data-action="caregiver-clear" data-patient="${patient.id}" type="button">Remover</button>` : ''}
      <button class="btn btn-primary" type="submit" form="caregiver-form">${icon('save')}Salvar cuidador(a)</button>`
  });
}

/* ---------- Impressão da ficha ---------- */

function printPatient(patientId) {
  const patient = patientById(patientId);
  if (!patient) return;
  const rows = [
    ['Cadastro', patient.cadastro], ['CPF', patient.cpf], ['CNS', patient.cns],
    ['Nascimento', `${fmtDate(patient.birth)} • ${getAge(patient.birth)}`],
    ['Telefone', patient.phone || 'Não informado'], ['Endereço', patient.address],
    ['Equipe', `${patient.team} • microárea ${patient.microarea}`]
  ];
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Ficha — ${esc(patient.name)}</title>
    <style>
      body { font-family: "Segoe UI", Arial, sans-serif; color: #24322b; margin: 32px; font-size: 12px; }
      h1 { font-family: Georgia, serif; font-size: 24px; margin: 0 0 4px; }
      .muted { color: #6b7a70; }
      .head { border-bottom: 2px solid #174a3a; padding-bottom: 12px; margin-bottom: 18px; }
      table { width: 100%; border-collapse: collapse; margin-bottom: 18px; }
      td { padding: 6px 8px; border-bottom: 1px solid #e2ded3; vertical-align: top; }
      td:first-child { color: #6b7a70; width: 28%; }
      h2 { font-family: Georgia, serif; font-size: 16px; margin: 18px 0 8px; }
      li { margin-bottom: 6px; }
      .tag { display: inline-block; border: 1px solid #cfcabb; border-radius: 99px; padding: 2px 8px; font-size: 10px; margin-right: 4px; }
    </style></head><body>
    <div class="head"><h1>${esc(patient.name)}</h1><span class="muted">Ficha de cuidado • ${esc(patient.team)} • impressa em ${fmtDate(TODAY)}</span></div>
    <table>${rows.map(([label, value]) => `<tr><td>${esc(label)}</td><td><strong>${esc(value)}</strong></td></tr>`).join('')}</table>
    <h2>Etiquetas</h2><p>${patient.tags.map(([label]) => `<span class="tag">${esc(label)}</span>`).join('')}</p>
    <h2>Resumo</h2><p>${esc(patient.summary)}</p>
    <h2>Últimos cuidados</h2><ul>${patient.history.slice(0, 6).map(item => `<li><strong>${fmtDate(item.date)}</strong> — ${esc(item.title)}: ${esc(item.detail)}</li>`).join('')}</ul>
    <h2>Anotações</h2><ul>${(patient.notesList || []).map(note => `<li>${esc(note.text)} <span class="muted">(${esc(note.author)}, ${esc(note.date)})</span></li>`).join('') || '<li>Sem anotações.</li>'}</ul>
    <p class="muted" style="margin-top:24px">Documento gerado localmente pelo Jaci. Uso restrito à equipe de saúde.</p>
    </body></html>`;
  if (typeof printHtmlDocument === 'function') {
    printHtmlDocument(`Ficha — ${patient.name}`, html);
    return;
  }
  const win = window.open('', '_blank');
  if (!win) {
    toast('O navegador bloqueou a janela de impressão.', 'error');
    return;
  }
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 250);
}
