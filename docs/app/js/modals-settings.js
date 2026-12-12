'use strict';

/* ============================================================
   Configurações, contas, backup e proteção
   ============================================================ */

function openGoogle() {
  const g = typeof guiasGoogleState === 'function' ? guiasGoogleState() : (state.guiasGoogle || {});
  const connected = typeof guiasGoogleConnected === 'function' && guiasGoogleConnected();
  const sync = state.guiasSync || {};
  const last = sync.when ? `Última leitura: ${sync.fileName || 'arquivo'} em ${fmtDateShort(String(sync.when).slice(0, 10))}.` : 'Nenhum backup do Acompanha Digital foi lido ainda.';
  showModal({
    title: 'Google Drive',
    subtitle: 'Leitura das guias de exames do Acompanha Digital.',
    body: `<div class="profile-head">
      <span class="workspace-avatar" style="width:3rem;height:3rem;border-radius:50%;background:var(--blue-soft);color:var(--blue);font-size:.8rem">G</span>
      <div><h3 style="font-family:var(--serif);font-size:1.2rem">${connected ? esc(g.email || 'Conta conectada') : 'Nenhuma conta conectada'}</h3><p class="muted small">${connected ? 'O Jaci lê o backup do Acompanha Digital nesta conta do Google.' : 'Conecte a mesma conta usada no Acompanha Digital.'}</p></div>
      ${tag(connected ? 'Conectada' : 'Desconectada', connected ? 'green' : 'gray')}
    </div>
    <div class="note" style="margin-top:.8rem">${icon('info')} O Jaci usa o Google Drive apenas para <strong>ler</strong> o arquivo <strong>acompanha-digital-backup.json</strong>. Nenhuma guia é enviada ou alterada por aqui.</div>
    <div class="note" style="margin-top:.6rem">${icon('clipboard')} ${esc(last)}</div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>
      ${connected ? `<button class="btn btn-secondary" data-guias-action="google-disconnect" type="button">Desconectar</button>
        <button class="btn btn-primary" data-guias-action="drive-sync" type="button">${icon('refresh')}Sincronizar agora</button>`
        : `<button class="btn btn-primary" data-guias-action="google-login" type="button">${icon('cloud')}Conectar Google Drive</button>`}`
  });
}
function openWhatsAppAccounts() {
  const wa = typeof waEnsureState === 'function' ? waEnsureState() : null;
  const sessions = (wa && wa.sessions) || [];
  const aliases = wa ? Object.keys(wa.accounts) : [];
  const connected = sessions.filter(session => session.connected).length;
  const rows = aliases.length
    ? aliases.map(alias => {
      const cfg = wa.accounts[alias];
      const session = sessions.find(item => item.alias === alias);
      const usados = typeof waUsos === 'function' ? waUsos(alias).length : 0;
      return `<div class="account-row">
        ${avatar(cfg.label || alias)}
        <span class="account-copy"><strong>${esc(cfg.label || alias)}</strong><span class="small muted">${session && session.connected ? 'Conectada' : 'Desconectada'} • ${usados} de ${cfg.cota || WA_COTA_PADRAO} nas últimas 24 h</span></span>
        ${tag(session && session.connected ? 'Conectada' : 'Desconectada', session && session.connected ? 'green' : 'gray')}
      </div>`;
    }).join('')
    : `<div class="note">Nenhuma conta conectada. Abra Avisos para ler o QR Code e conectar o primeiro número.</div>`;
  showModal({
    title: 'WhatsApp',
    subtitle: `${connected} conta(s) conectada(s) de ${aliases.length}.`,
    body: `<div class="stack">
      ${rows}
      <p class="small muted">Cada conta tem cota própria de 24 horas. Quando a cota de todas acaba, um aviso geral continua nos dias seguintes até terminar.</p>
    </div>
    <div class="note" style="margin-top:.8rem">${icon('shield')} Só recebe mensagem quem tem consentimento registrado. Dados clínicos não são enviados por WhatsApp.</div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>
      <button class="btn btn-primary" data-action="wa-central" type="button">${icon('whatsapp')}Abrir Avisos</button>`
  });
}
function openMemberForm(memberId = null) {
  const member = memberId ? TEAM.find(item => item.id === memberId) : null;
  const isEdit = Boolean(member);
  const m = member || { name: '', role: '', short: '', team: '', microarea: '', agenda: true, tone: 'green' };
  showModal({
    title: isEdit ? 'Editar profissional' : 'Adicionar profissional',
    subtitle: 'Cada profissional entra com o que tem: agenda, equipe e microárea são opcionais.',
    body: `<form class="form-stack" data-form="member-save" data-member="${isEdit ? m.id : ''}" id="member-form">
      <div class="form-grid">
        ${fieldBox('Nome completo', 'name', m.name, 'text', 'span-2')}
        ${fieldBox('Cargo', 'role', m.role)}
        ${fieldBox('Abreviação', 'short', m.short)}
        ${fieldBox('Equipe / área', 'team', m.team || '')}
        ${fieldBox('Microárea', 'microarea', m.microarea || '')}
      </div>
      <div class="field-hint" style="margin-top:.35rem">Microárea é do agente comunitário. Quem atende a unidade inteira deixa em branco.</div>
      <label class="check-item" style="margin-top:.4rem">
        <input type="checkbox" name="agenda" ${hasAgenda(m) ? 'checked' : ''}>
        <span><strong>Tem agenda no SISS</strong><br><span class="small muted">Desmarque para quem não recebe consultas, como o agente comunitário.</span></span>
      </label>
      <label class="field">
        <span>Cor na agenda</span>
        <select class="select input-block" name="tone">
          ${[['green', 'Verde'], ['clay', 'Terracota'], ['amber', 'Âmbar'], ['blue', 'Azul'], ['purple', 'Ameixa'], ['sage', 'Sálvia'], ['teal', 'Verde-água'], ['rose', 'Rosa'], ['indigo', 'Índigo'], ['olive', 'Oliva'], ['slate', 'Ardósia']].map(([value, label]) => `<option value="${value}" ${m.tone === value ? 'selected' : ''}>${label}</option>`).join('')}
        </select>
      </label>
    </form>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" type="submit" form="member-form">${icon('save')}${isEdit ? 'Salvar' : 'Adicionar'}</button>`
  });
}
function openUnitHours() {
  const days = unitHoursDays();
  const dayOptions = [[1, 'Seg'], [2, 'Ter'], [3, 'Qua'], [4, 'Qui'], [5, 'Sex'], [6, 'Sáb'], [0, 'Dom']];
  showModal({
    title: 'Horário da unidade',
    subtitle: 'A abertura e o fechamento valem para os avisos e para a janela de mensagens.',
    body: `<form class="form-stack" data-form="unit-hours-save" id="unit-hours-form">
      <div class="form-grid">
        <label class="field">
          <span>Abre às</span>
          <input class="input input-block" type="time" name="open" value="${esc(unitHoursOpen() || '07:00')}">
        </label>
        <label class="field">
          <span>Fecha às</span>
          <input class="input input-block" type="time" name="close" value="${esc(unitHoursClose() || '19:00')}">
        </label>
      </div>
      <label class="field"><span>Dias de funcionamento</span>
        <div class="wa-day-chips">${dayOptions.map(([value, label]) => `<label class="wa-day-chip">
          <input type="checkbox" name="days" value="${value}"${days.includes(value) ? ' checked' : ''}>
          <span>${label}</span>
        </label>`).join('')}</div>
      </label>
      <div class="field-hint">Esses horários são usados de verdade: o Jaci não pede para a pessoa chegar antes da abertura e a janela de mensagens começa com esse horário. O fechamento também aparece na agenda e nos relatórios.</div>
    </form>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" type="submit" form="unit-hours-form">${icon('save')}Salvar horário</button>`
  });
}
function openCommsWindow() {
  const { start, end } = commsWindow();
  showModal({
    title: 'Janela de mensagens',
    subtitle: 'Defina o horário em que o Jaci pode enviar avisos e lembretes.',
    size: 'modal-sm',
    body: `<form class="form-stack" data-form="comms-window-save" id="comms-window-form">
      <label class="field">
        <span>Primeiro horário</span>
        <input class="input input-block" type="time" name="start" value="${esc(start)}">
      </label>
      <label class="field">
        <span>Último horário</span>
        <input class="input input-block" type="time" name="end" value="${esc(end)}">
      </label>
      <div class="field-hint">Mensagens fora desta janela ficam na fila. Se a primeira consulta é às 07h, vale começar antes — por exemplo, 06h30.</div>
    </form>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-primary" type="submit" form="comms-window-form">${icon('save')}Salvar janela</button>`
  });
}
/* Senha de abertura: 4 caracteres, letras maiúsculas e números de 1 a 9,
   como no Acompanhamento de Consultas. O código é guardado só como hash. */
const LOCK_CODE_LENGTH = 4;
function normalizeLockCode(value) {
  return String(value || '').toUpperCase().replace(/[^A-Z1-9]/g, '').slice(0, LOCK_CODE_LENGTH);
}
function isLockCodeValid(value) {
  return new RegExp(`^[A-Z1-9]{${LOCK_CODE_LENGTH}}$`).test(String(value || ''));
}
function lockPasswordHash(text) {
  const value = normalizeLockCode(text);
  if (window.crypto && crypto.subtle && window.TextEncoder) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)).then(buffer =>
      Array.from(new Uint8Array(buffer)).map(byte => byte.toString(16).padStart(2, '0')).join(''));
  }
  /* Reserva simples para navegadores sem SHA-256 (não é usada no WebView2). */
  let hash = 5381;
  for (let i = 0; i < value.length; i += 1) hash = ((hash << 5) + hash + value.charCodeAt(i)) >>> 0;
  return Promise.resolve('djb2-' + hash.toString(16));
}
function lockCodeInput(name, autocomplete = 'off') {
  return `<input class="input input-block lock-code-input" type="password" name="${name}" maxlength="${LOCK_CODE_LENGTH}" data-lock-code autocomplete="${autocomplete}" spellcheck="false">`;
}
function openPasswordModal() {
  const hasPassword = Boolean(state.lockHash);
  showModal({
    title: 'Senha de abertura',
    subtitle: 'A senha protege este computador. Ela não é enviada para nenhum servidor.',
    body: `<form class="form-stack" data-form="password-save" id="password-form">
      ${hasPassword ? `<label class="field"><span>Senha atual</span>${lockCodeInput('current', 'current-password')}<span class="field-hint">Obrigatória para trocar ou remover a senha já definida.</span></label>` : ''}
      <label class="field"><span>Nova senha</span>${lockCodeInput('next', 'new-password')}<span class="field-hint">4 caracteres: letras maiúsculas e números de 1 a 9. Ex.: A1B2.</span></label>
      <label class="field"><span>Confirmar nova senha</span>${lockCodeInput('confirm', 'new-password')}</label>
      <div class="note">${icon('shield')} Depois de ativada, o Jaci pede essa senha toda vez que é aberto. Os dados continuam neste computador.</div>
    </form>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      ${hasPassword ? `<button class="btn btn-ghost" data-action="password-remove" type="button">Remover senha</button>` : ''}
      <button class="btn btn-primary" type="submit" form="password-form">${icon('lock')}Salvar nova senha</button>`
  });
}

function openBackup() {
  const days = (state.savedVisitDays || []).length;
  const notes = Object.keys(state.consultasNotes || {}).length;
  const groups = (state.customGroups || []).length;
  const dims = state.dim && Array.isArray(state.dim.projects) ? state.dim.projects.length : 0;
  const google = state.integrations && state.integrations.google ? state.integrations.google : {};
  const account = typeof gacctActive === 'function' ? gacctActive() : null;
  const cloudText = account
    ? `Nuvem: <strong>${esc(account.email)}</strong> — pasta privada do aplicativo no Google Drive`
    : 'Nuvem: <strong>não configurada</strong> — nenhuma conta está conectada';
  showModal({
    title: 'Cópia local do trabalho',
    subtitle: 'Um arquivo JSON apenas com o que foi produzido neste computador.',
    body: `<div class="import-summary">
      <div class="summary-tile green"><strong>${days}</strong><span>dia${days === 1 ? '' : 's'} de visita salvo${days === 1 ? '' : 's'}</span></div>
      <div class="summary-tile blue"><strong>${notes}</strong><span>anotaç${notes === 1 ? 'ão' : 'ões'} de consulta</span></div>
      <div class="summary-tile amber"><strong>${groups}</strong><span>grupo${groups === 1 ? '' : 's'} criado${groups === 1 ? '' : 's'}</span></div>
      <div class="summary-tile purple"><strong>${dims}</strong><span>dimensionamento${dims === 1 ? '' : 's'}</span></div>
    </div>
    <div class="modal-section" style="margin-top:1rem">
      <h3>Destino</h3>
      <div class="modal-list">
        <div class="modal-list-item">${icon('download')}<span>Arquivo <strong>jaci-producao-local.json</strong> na pasta de downloads deste computador</span></div>
        <div class="modal-list-item">${icon('cloud')}<span>${cloudText}</span></div>
      </div>
    </div>
    <div class="note" style="margin-top:.8rem">${icon('shield')} A cópia não inclui cadastros, agenda, atendimentos nem relatórios obtidos do SissOnline. Esses dados continuam só na base local e no site oficial.</div>
    <div class="note" style="margin-top:.6rem">${icon('alert-triangle')} O arquivo sai sem senha. Guarde em local seguro: mesmo sem a base do SISS, ele contém registros de saúde das visitas e dos grupos.</div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Fechar</button>
      ${account ? `<button class="btn btn-secondary" data-action="google-backup-now" type="button">${icon('cloud')}Enviar ao Google Drive</button>` : ''}
      <button class="btn btn-primary" data-action="backup-run" type="button">${icon('download')}Salvar cópia agora</button>`
  });
}
function runBackup() {
  closeModal();
  if (typeof exportAllData === 'function') exportAllData();
}
/* Retira a senha de abertura: exige a senha atual e desliga a exigência. */
async function removeLockPassword() {
  if (!state.lockHash) {
    closeModal();
    return;
  }
  const input = document.querySelector('#password-form input[name="current"]');
  const typed = input ? input.value : '';
  if (!typed) {
    toast('Digite a senha atual para remover a proteção.', 'error');
    if (input) input.focus();
    return;
  }
  const hash = await lockPasswordHash(typed);
  if (hash !== state.lockHash) {
    toast('A senha atual não confere.', 'error');
    if (input) { input.value = ''; input.focus(); }
    return;
  }
  state.lockHash = '';
  state.settings['open-password'] = false;
  savePrefs();
  addLog((currentProfessional() || {}).name || 'Usuário', 'Removeu a senha de abertura do programa', 'Segurança');
  closeModal();
  render(true);
  toast('Senha removida. O Jaci volta a abrir direto.');
}

/* Bloqueio por inatividade: só existe quando a senha de abertura está ativa
   e o usuário escolheu um tempo. Qualquer uso do programa reinicia a espera. */
let lockIdleTimer = null;
function lockIdleArm() {
  if (lockIdleTimer) {
    clearTimeout(lockIdleTimer);
    lockIdleTimer = null;
  }
  const minutes = Number(state.settings && state.settings.lockMinutes) || 0;
  if (!minutes || !state.lockHash || !state.settings['open-password']) return;
  if (document.getElementById('lock-screen')) return;
  lockIdleTimer = setTimeout(() => {
    lockIdleTimer = null;
    if (!document.getElementById('lock-screen')) lockApp({ idle: true });
  }, minutes * 60000);
}
['pointerdown', 'keydown', 'input', 'touchstart'].forEach(evt => {
  document.addEventListener(evt, () => {
    if (lockIdleTimer) lockIdleArm();
  }, { passive: true });
});

function lockApp(options = {}) {
  closeModal();
  closeDrawer();
  let screen = document.getElementById('lock-screen');
  if (screen) return;
  if (lockIdleTimer) {
    clearTimeout(lockIdleTimer);
    lockIdleTimer = null;
  }
  screen = document.createElement('div');
  screen.id = 'lock-screen';
  screen.className = 'lock-screen';
  screen.innerHTML = `<div class="lock-card">
    <div class="lock-brand">
      <svg viewBox="0 0 40 40" width="44" height="44" aria-hidden="true">
        <circle cx="20" cy="20" r="19" fill="currentColor" opacity=".12"/>
        <path d="M25.5 8.5a12 12 0 1 0 6 21.2A13.5 13.5 0 0 1 25.5 8.5Z" fill="currentColor"/>
        <circle cx="28.5" cy="11" r="1.7" fill="#c86b4a"/>
      </svg>
      <strong>Jaci</strong>
    </div>
    <h2>Programa protegido</h2>
    <p>${options.idle ? 'O programa ficou parado. Digite a senha para continuar.' : 'Digite a senha de abertura para voltar ao cuidado.'}</p>
    <form data-form="unlock-app" class="lock-form">
      <input class="input input-block lock-code-input" type="password" name="password" placeholder="4 caracteres" maxlength="4" data-lock-code autocomplete="off" spellcheck="false" required autofocus>
      <button class="btn btn-primary btn-block" type="submit">${icon('lock')}Desbloquear</button>
    </form>
    <span class="lock-hint">4 caracteres: letras maiúsculas e números de 1 a 9.</span>
    <span class="lock-local">${icon('shield')} Os dados continuam neste computador.</span>
  </div>`;
  document.body.appendChild(screen);
  document.body.classList.add('modal-open');
  const input = screen.querySelector('input');
  if (input) setTimeout(() => input.focus(), 60);
}
async function unlockApp() {
  const screen = document.getElementById('lock-screen');
  if (!screen) return;
  const input = screen.querySelector('input');
  const typed = input ? String(input.value || '') : '';
  if (state.lockHash) {
    if (!typed) {
      toast('Digite a senha de abertura.', 'error');
      if (input) input.focus();
      return;
    }
    const hash = await lockPasswordHash(typed);
    if (hash !== state.lockHash) {
      toast('Senha incorreta.', 'error');
      if (input) { input.value = ''; input.focus(); }
      return;
    }
  }
  screen.remove();
  document.body.classList.remove('modal-open');
  lockIdleArm();
  const me = typeof currentProfessional === 'function' ? currentProfessional() : null;
  const first = me ? String(me.name || '').trim().split(/\s+/)[0] : '';
  toast(first ? `Bem-vindo de volta, ${first}.` : 'Bem-vindo de volta.');
}
function openArchiveConfirm(patientId) {
  const patient = patientById(patientId);
  if (!patient) return;
  showModal({
    title: 'Arquivar cadastro',
    subtitle: `${esc(patient.name)} • ${esc(patient.cadastro)}`,
    size: 'modal-sm',
    body: `<div class="note"><span class="strong">O histórico não é apagado.</span> A ficha sai das listas e da agenda, mas continua disponível na busca por 90 dias. A ação fica no registro.</div>
      <div class="modal-section" style="margin-top:.8rem">
        <h3>Antes de arquivar</h3>
        <div class="modal-list">
          <div class="modal-list-item">${icon('calendar')}<span>${patientNextEvent(patient) ? 'Existe cuidado futuro agendado.' : 'Não há cuidado futuro agendado.'}</span></div>
          <div class="modal-list-item">${icon('message')}<span>${THREADS.some(thread => thread.patientId === patient.id) ? 'Existe conversa vinculada.' : 'Não há conversa vinculada.'}</span></div>
        </div>
      </div>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-danger" data-action="archive-confirm" data-patient="${patient.id}" type="button">${icon('trash')}Arquivar mesmo assim</button>`
  });
}
function openResetConfirm() {
  showModal({
    title: 'Limpar todos os dados do Jaci',
    subtitle: 'Esta ação reinicia o Jaci do zero neste computador.',
    size: 'modal-sm',
    body: `<div class="note"><span class="strong">Será apagado deste computador:</span> preferências, nome e equipe, visitas, grupos, base de cadastros, agenda, atendimentos, relatórios e os acessos salvos do SissOnline (cartão, senha e desafio).</div>
      <p class="small muted" style="margin-top:.7rem">Nada é apagado do SissOnline. A próxima abertura começa como uma instalação nova, com os termos e a escolha dos dados.</p>`,
    foot: `<button class="btn btn-secondary" data-action="close-modal" type="button">Cancelar</button>
      <button class="btn btn-danger" data-action="reset-confirm" type="button">${icon('trash')}Apagar tudo</button>`
  });
}
