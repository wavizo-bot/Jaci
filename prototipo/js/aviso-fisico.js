'use strict';

/* ============================================================
   Aviso físico — ficha de agendamento ou retorno para imprimir
   ============================================================
   Absorve a Ficha de Agendamento Local dentro do Jaci. A pessoa é
   buscada na base real, o endereço, a equipe, o ACS e o próximo
   compromisso vêm preenchidos, e a fila é impressa em folhas A4
   (quatro fichas por página) para entregar em mãos.
   O logo é escolhido por quem usa o computador e fica salvo só aqui.
   ============================================================ */

const AF_TITLE_DEFAULT = 'AGENDAMENTO';
const AF_RECURRING_KEYS = ['professional', 'specialty', 'date', 'time', 'title'];
const AF_RECURRING_LABELS = { professional: 'Profissional', specialty: 'Especialidade', date: 'Data', time: 'Hora', title: 'Título' };

function afNorm(value) {
  return String(value || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toUpperCase().replace(/[^A-Z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
}
function afDigits(value) {
  return String(value || '').replace(/\D/g, '');
}
function afTodayIso() {
  const today = typeof TODAY !== 'undefined' ? TODAY : new Date().toISOString().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(today) ? today : new Date().toISOString().slice(0, 10);
}
function afBlankForm() {
  return { registration: '', name: '', professional: '', specialty: '', date: afTodayIso(), time: '', address: '', acs: '', team: '', title: AF_TITLE_DEFAULT };
}
function afUnitFullName() {
  try {
    return String(
      (state.integrations && state.integrations.sissauto && state.integrations.sissauto.unidade) ||
      (state.integrations && state.integrations.siss && state.integrations.siss.unit) ||
      (state.identity && state.identity.unit) ||
      ''
    ).trim();
  } catch (error) {
    return '';
  }
}
/* O nome curto é o mesmo que aparece no canto da barra lateral. */
function afUnitDisplayName() {
  try {
    const node = document.querySelector('.workspace-copy strong');
    const name = node ? String(node.textContent || '').replace(/\s+/g, ' ').trim() : '';
    if (name) return name;
  } catch (error) { /* prévia sem a barra lateral */ }
  return afUnitFullName().replace(/\s+[—-]\s+.*$/, '').trim();
}
function afDefaultLines() {
  return ['PREFEITURA DE JUNDIAÍ', 'SECRETARIA MUNICIPAL DE PROMOÇÃO À SAÚDE', afUnitDisplayName()];
}
const AF_LOGOS = [
  { id: 'clinica-transp', name: 'Clínica (transparente)', file: 'af-logo-clinica-transp.png' },
  { id: 'clinica-maior', name: 'Clínica (maior)', file: 'af-logo-clinica-maior.jpg' },
  { id: 'prefeitura', name: 'Prefeitura', file: 'af-logo-prefeitura.png' },
  { id: 'almerinda', name: 'Almerinda', file: 'af-logo-almerinda.png' },
  { id: 'brasao-nome', name: 'Brasão e nome', file: 'af-logo-brasao-nome.png' },
  { id: 'brasao-jundiai', name: 'Brasão de Jundiaí', file: 'brasao-jundiai.png' }
];
function afLogoPreset(id) {
  return AF_LOGOS.find(item => item.id === id) || null;
}
function afEnsureState() {
  if (!state.avisoFisico || typeof state.avisoFisico !== 'object') {
    state.avisoFisico = {
      queue: [], editingId: '', logo: '', logoMode: 'default',
      lines: afDefaultLines(), form: afBlankForm(),
      recurring: { professional: false, specialty: false, date: false, time: false, title: false }
    };
  }
  const af = state.avisoFisico;
  if (!Array.isArray(af.queue)) af.queue = [];
  if (typeof af.editingId !== 'string') af.editingId = '';
  if (typeof af.logo !== 'string') af.logo = '';
  const modoValido = af.logoMode === 'default' || af.logoMode === 'custom' || af.logoMode === 'none'
    || (String(af.logoMode).startsWith('preset:') && afLogoPreset(String(af.logoMode).slice(7)));
  if (!modoValido) af.logoMode = af.logo ? 'custom' : 'default';
  if (!Array.isArray(af.lines) || af.lines.length !== 3) {
    af.lines = afDefaultLines();
  } else {
    /* Antes a terceira linha trazia o nome completo do SISS. O cabeçalho
       impresso fica mais limpo com o mesmo nome curto da barra lateral. */
    const full = afUnitFullName();
    const short = afUnitDisplayName();
    if (short && (!af.lines[2] || (full && af.lines[2] === full))) af.lines[2] = short;
  }
  if (!af.form || typeof af.form !== 'object') af.form = afBlankForm();
  af.form = Object.assign(afBlankForm(), af.form);
  if (!af.form.date) af.form.date = afTodayIso();
  if (!af.recurring || typeof af.recurring !== 'object') af.recurring = {};
  AF_RECURRING_KEYS.forEach(key => { af.recurring[key] = Boolean(af.recurring[key]); });
  return af;
}
function afLogoUrl() {
  const af = afEnsureState();
  if (af.logoMode === 'none') return '';
  if (af.logoMode === 'custom' && af.logo) return af.logo;
  const presetId = String(af.logoMode).startsWith('preset:') ? String(af.logoMode).slice(7) : 'clinica-transp';
  const preset = afLogoPreset(presetId) || afLogoPreset('clinica-transp');
  const file = preset ? preset.file : 'af-logo-clinica-transp.png';
  try { return new URL(`assets/${file}`, location.href).href; }
  catch (error) { return `assets/${file}`; }
}
function afAvatar(patient) {
  if (typeof areaAvatar === 'function') return areaAvatar(patient);
  return typeof avatar === 'function' ? avatar(patient.name) : '';
}

/* ---------- busca de pessoas ---------- */

function afScorePatient(patient, q, digits) {
  if (!patient) return 99;
  const name = afNorm(patient.name);
  if (digits) {
    const cadastro = afDigits(patient.cadastro);
    const cpf = afDigits(patient.cpf);
    const cns = afDigits(patient.cns);
    if (cadastro === digits) return 0;
    if (cpf === digits) return 0;
    if (cns === digits) return 0;
    if (cadastro.startsWith(digits)) return 1;
    if (cns.startsWith(digits)) return 1;
    if (cpf.startsWith(digits)) return 1;
  }
  if (!q) return 99;
  if (name === q) return 0;
  if (name.startsWith(q)) return 1;
  if (name.split(' ').some(part => part.startsWith(q))) return 2;
  if (name.includes(q)) return 3;
  if (afNorm(patient.address).includes(q)) return 5;
  return 99;
}
function afSearchPatients(query) {
  const q = afNorm(query);
  const digits = afDigits(query);
  if (!q && !digits) return [];
  const found = [];
  for (let index = 0; index < PATIENTS.length; index += 1) {
    const patient = PATIENTS[index];
    const score = afScorePatient(patient, q, digits);
    if (score < 99) found.push({ patient, score });
    if (found.length > 80) break;
  }
  return found
    .sort((a, b) => a.score - b.score || String(a.patient.name).localeCompare(String(b.patient.name), 'pt-BR'))
    .slice(0, 8)
    .map(entry => entry.patient);
}
function afPatientById(id) {
  return typeof patientById === 'function' ? patientById(id) : PATIENTS.find(patient => patient.id === id) || null;
}
function afAcsFor(patient) {
  if (!patient || typeof TEAM === 'undefined' || !Array.isArray(TEAM)) return '';
  const micro = String(patient.microarea || '').trim();
  const team = String(patient.team || '').trim();
  const isAcs = member => /AGENTE COMUNIT/i.test(String(member.role || member.short || ''));
  const candidates = TEAM.filter(isAcs);
  const byMicro = micro && micro !== '00' ? candidates.find(member => String(member.microarea || '').trim() === micro) : null;
  if (byMicro) return byMicro.name;
  const byTeam = team ? candidates.find(member => String(member.team || '').trim() === team) : null;
  if (byTeam) return byTeam.name;
  const me = typeof currentProfessional === 'function' ? currentProfessional() : null;
  if (me && isAcs(me)) return me.name;
  return candidates.length ? candidates[0].name : '';
}
function afNextEvent(patient) {
  if (!patient || typeof sissAgendaEvents !== 'function') return null;
  const events = sissAgendaEvents();
  if (!Array.isArray(events) || !events.length) return null;
  const cadastro = afDigits(patient.cadastro);
  const cns = afDigits(patient.cns);
  const name = afNorm(patient.name);
  const matches = events.filter(event => {
    if (!event) return false;
    if (cadastro && afDigits(event.cadastro) === cadastro) return true;
    if (cns && afDigits(event.cns) === cns) return true;
    return name && afNorm(event.title) === name;
  });
  if (!matches.length) return null;
  const today = typeof TODAY !== 'undefined' ? TODAY : new Date().toISOString().slice(0, 10);
  const future = matches
    .filter(event => event.date && event.date >= today)
    .sort((a, b) => String(a.date + (a.start || '')).localeCompare(String(b.date + (b.start || ''))));
  if (future.length) return future[0];
  return matches.sort((a, b) => String(b.date + (b.start || '')).localeCompare(String(a.date + (a.start || ''))))[0];
}
function afSpecialtyFor(professionalName) {
  const name = afNorm(professionalName);
  if (!name) return '';
  const list = [
    ...(typeof sissHistoryProfessionals === 'function' ? sissHistoryProfessionals() : []),
    ...(typeof sissActiveProfessionals === 'function' ? sissActiveProfessionals() : [])
  ];
  const found = list.find(item => afNorm(item.name) === name);
  return found ? String(found.specialty || found.sissSpecialty || '').trim() : '';
}
/* Data em ISO para o campo nativo (calendário), aceitando também o antigo
   DD/MM guardado nas fichas. */
function afDateIso(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  let match = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[1]}-${match[2]}-${match[3]}`;
  match = text.match(/^(\d{2})\/(\d{2})(?:\/(\d{4}))?/);
  if (match) return `${match[3] || new Date().getFullYear()}-${match[2]}-${match[1]}`;
  return '';
}
function afDateBr(value) {
  const iso = afDateIso(value);
  if (!iso) return String(value || '');
  const parts = iso.split('-');
  return `${parts[2]}/${parts[1]}`;
}
/* Na ficha impressa e na fila o agente aparece pelo primeiro nome: "Maria
   Aparecida da Silva" vira "Maria". */
function afFirstName(value) {
  return String(value || '').trim().split(/\s+/)[0] || '';
}
function afIsoToDate(iso) {
  return afDateIso(iso);
}
/* Ao digitar, o “h” aparece entre a hora e os minutos. Com 3 dígitos,
   entende 930 como 9h30; com 4, 0930 como 09h30. */
function afTimeParts(digits) {
  if (digits.length <= 2) return { hour: digits, minute: '' };
  if (digits.length === 3) return { hour: digits.slice(0, 1), minute: digits.slice(1) };
  return { hour: digits.slice(0, 2), minute: digits.slice(2) };
}
function afMaskTime(value) {
  const digits = afDigits(value).slice(0, 4);
  if (digits.length < 3) return digits;
  const parts = afTimeParts(digits);
  return `${parts.hour}h${parts.minute}`;
}
/* Sem os minutos, presume a hora cheia: 8 vira 08h00. */
function afCompleteTime(value) {
  const digits = afDigits(value).slice(0, 4);
  if (!digits) return '';
  if (digits.length <= 2) {
    const hour = Number(digits);
    return hour >= 1 && hour <= 23 ? `${String(hour).padStart(2, '0')}h00` : digits;
  }
  const parts = afTimeParts(digits);
  return `${parts.hour.padStart(2, '0')}h${parts.minute}`;
}
function afHoraToTime(start) {
  const match = String(start || '').match(/^(\d{1,2}):(\d{2})/);
  return match ? `${String(match[1]).padStart(2, '0')}h${match[2]}` : '';
}

/* ---------- preenchimento do formulário ---------- */

function afSetValue(id, value) {
  const input = document.getElementById(id);
  if (input) input.value = value == null ? '' : String(value);
}
function afPickPatient(id) {
  const patient = afPatientById(id);
  if (!patient) return;
  const hidden = document.getElementById('af-patient-id');
  if (hidden) hidden.value = patient.id;
  afSetValue('af-registration', patient.cadastro || '');
  afSetValue('af-name', patient.name || '');
  afSetValue('af-address', patient.address || '');
  afSetValue('af-team', patient.team || (typeof patientTerritory === 'function' && patientTerritory(patient) ? patientTerritory(patient).area : ''));
  afSetValue('af-acs', afFirstName(afAcsFor(patient)));
  const event = afNextEvent(patient);
  if (event) {
    if (event.professional) afSetValue('af-professional', event.professional);
    const specialty = afSpecialtyFor(event.professional);
    if (specialty) afSetValue('af-specialty', specialty);
    if (event.date) afSetValue('af-date', afIsoToDate(event.date));
    if (event.start) afSetValue('af-time', afHoraToTime(event.start));
  }
  afHideSuggest();
  const nameInput = document.getElementById('af-name');
  if (nameInput) nameInput.focus();
  const note = document.getElementById('af-pick-note');
  if (note) {
    note.hidden = false;
    note.textContent = event
      ? `Dados da ficha preenchidos. Próximo compromisso: ${event.date ? afDateBr(event.date) : ''}${event.start ? ` às ${afHoraToTime(event.start)}` : ''}${event.professional ? ` com ${event.professional}` : ''}.`
      : 'Dados do cadastro preenchidos. Nenhum compromisso futuro encontrado na agenda; informe profissional e data.';
  }
}
function afShowSuggest(query) {
  const box = document.getElementById('af-suggest');
  if (!box) return;
  const list = afSearchPatients(query);
  if (!list.length) {
    box.hidden = true;
    box.innerHTML = '';
    return;
  }
  box.hidden = false;
  box.innerHTML = list.map(patient => `<button class="af-suggest-item" data-af-pick="${esc(patient.id)}" type="button">
    ${afAvatar(patient)}
    <span class="af-suggest-copy"><strong>${esc(patient.name)}</strong><small>${esc(patient.cadastro || 'sem cadastro')} • ${esc(patient.address || 'sem endereço')}</small></span>
  </button>`).join('');
}
function afHideSuggest() {
  const box = document.getElementById('af-suggest');
  if (box) { box.hidden = true; box.innerHTML = ''; }
}
let afSuggestTimer = null;
function afScheduleSuggest(value) {
  clearTimeout(afSuggestTimer);
  afSuggestTimer = setTimeout(() => afShowSuggest(value), 120);
}
function afReadForm() {
  const get = id => {
    const el = document.getElementById(id);
    return el ? String(el.value || '').trim() : '';
  };
  const patientId = get('af-patient-id');
  return {
    patientId,
    registration: afDigits(get('af-registration')),
    name: get('af-name'),
    professional: get('af-professional'),
    specialty: get('af-specialty'),
    date: afDateIso(get('af-date')),
    time: afCompleteTime(get('af-time')),
    address: get('af-address'),
    acs: afFirstName(get('af-acs')),
    team: get('af-team'),
    title: get('af-title').toUpperCase() || AF_TITLE_DEFAULT
  };
}

/* ---------- fila ---------- */

function afSaveFicha() {
  const af = afEnsureState();
  const item = afReadForm();
  if (!item.name) {
    if (typeof toast === 'function') toast('Informe o nome da pessoa antes de adicionar a ficha.', 'error');
    const name = document.getElementById('af-name');
    if (name) name.focus();
    return;
  }
  if (af.editingId) {
    af.queue = af.queue.map(ficha => ficha.id === af.editingId ? Object.assign({}, item, { id: af.editingId }) : ficha);
    af.editingId = '';
    if (typeof toast === 'function') toast('Ficha atualizada na fila.');
  } else {
    af.queue.push(Object.assign({}, item, { id: `af-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` }));
    if (typeof toast === 'function') toast('Ficha adicionada à fila.');
  }
  const next = afBlankForm();
  AF_RECURRING_KEYS.forEach(key => { if (af.recurring[key]) next[key] = item[key]; });
  af.form = next;
  if (typeof savePrefs === 'function') savePrefs();
  if (typeof render === 'function') render();
}
function afEditFicha(id) {
  const af = afEnsureState();
  const item = af.queue.find(ficha => ficha.id === id);
  if (!item) return;
  af.editingId = id;
  af.form = Object.assign(afBlankForm(), item);
  if (typeof render === 'function') render();
  setTimeout(() => {
    const form = document.querySelector('form[data-af-form="ficha"]');
    if (form) form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 30);
}
function afRemoveFicha(id) {
  const af = afEnsureState();
  af.queue = af.queue.filter(ficha => ficha.id !== id);
  if (af.editingId === id) { af.editingId = ''; af.form = afBlankForm(); }
  if (typeof savePrefs === 'function') savePrefs();
  if (typeof render === 'function') render();
  if (typeof toast === 'function') toast('Ficha removida da fila.');
}
function afClearQueue() {
  const af = afEnsureState();
  af.queue = [];
  af.editingId = '';
  af.form = afBlankForm();
  if (typeof savePrefs === 'function') savePrefs();
  if (typeof render === 'function') render();
  if (typeof toast === 'function') toast('Fila de avisos físicos limpa.');
}

/* ---------- logo ---------- */

function afApplyLogo(file) {
  if (!file || !String(file.type || '').startsWith('image/')) {
    if (typeof toast === 'function') toast('Escolha um arquivo de imagem para o logo.', 'error');
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const image = new Image();
    image.onload = () => {
      const max = 420;
      const scale = Math.min(1, max / Math.max(image.width || 1, image.height || 1));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round((image.width || max) * scale));
      canvas.height = Math.max(1, Math.round((image.height || max) * scale));
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      const af = afEnsureState();
      let data = '';
      try { data = canvas.toDataURL('image/png'); } catch (error) { data = String(reader.result || ''); }
      af.logo = data;
      af.logoMode = 'custom';
      if (typeof savePrefs === 'function') savePrefs();
      if (typeof render === 'function') render();
      if (typeof toast === 'function') toast('Logo da unidade salvo neste computador.');
    };
    image.onerror = () => { if (typeof toast === 'function') toast('Não foi possível ler esta imagem.', 'error'); };
    image.src = String(reader.result || '');
  };
  reader.onerror = () => { if (typeof toast === 'function') toast('Não foi possível abrir o arquivo.', 'error'); };
  reader.readAsDataURL(file);
}
function afLogoPreviewHtml() {
  const af = afEnsureState();
  if (af.logoMode === 'none') return `<span class="af-logo-empty">${icon('file-text')}<em>Sem logo</em></span>`;
  return `<img src="${esc(afLogoUrl())}" alt="Logo que será impresso no aviso">`;
}

/* ---------- impressão ---------- */

function afPrintHtml() {
  const af = afEnsureState();
  const logo = afLogoUrl();
  const lines = af.lines.map(line => String(line || ''));
  const sheets = af.queue.map(ficha => `<article class="print-sheet">
    <header class="print-header">
      <div class="print-brand">
        ${logo ? `<div class="print-logo"><img src="${esc(logo)}" alt=""></div>` : ''}
        <div class="print-institution">
          <p>${esc(lines[0] || ' ')}</p>
          <p>${esc(lines[1] || ' ')}</p>
          <p>${esc(lines[2] || ' ')}</p>
        </div>
      </div>
      <dl class="print-meta">
        <div><dt>CADASTRO</dt><dd>${esc(ficha.registration || '—')}</dd></div>
        <div><dt>AGENTE</dt><dd>${esc(afFirstName(ficha.acs) || '—')}</dd></div>
        <div><dt>EQUIPE</dt><dd>${esc(ficha.team || '—')}</dd></div>
      </dl>
    </header>
    <h1 class="print-title">${esc(ficha.title || AF_TITLE_DEFAULT)}</h1>
    <div class="print-rule"></div>
    <div class="print-fields">
      <p class="print-line"><strong>Nome:</strong><span>${esc(ficha.name || ' ')}</span></p>
      <div class="print-pair">
        <p class="print-line"><strong>Profissional:</strong><span>${esc(ficha.professional || ' ')}</span></p>
        <p class="print-line"><strong>Especialidade:</strong><span>${esc(ficha.specialty || ' ')}</span></p>
      </div>
      <div class="print-address">
        <p class="print-line"><strong>Data:</strong><span>${esc(afDateBr(ficha.date) || ' ')}</span></p>
        <p class="print-line"><strong>Hora:</strong><span>${esc(ficha.time || ' ')}</span></p>
        <p class="print-line"><strong>Endereço:</strong><span>${esc(ficha.address || ' ')}</span></p>
      </div>
    </div>
  </article>`).join('');
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Aviso físico — Jaci</title>
    <style>
      * { box-sizing: border-box; }
      @page { size: A4 portrait; margin: 10mm; }
      html, body { margin: 0; padding: 0; background: #fff; color: #000; font-family: Arial, Helvetica, sans-serif; }
      .print-sheet { width: 189mm; height: 60mm; margin: 0 auto; padding: 3.5mm 4.5mm; overflow: hidden; break-inside: avoid; page-break-inside: avoid; border: .28mm solid #111; }
      .print-sheet:not(:last-child) { margin-bottom: 3mm; }
      .print-sheet:not(:last-child):nth-child(4n) { break-after: page; page-break-after: always; }
      .print-header { display: flex; justify-content: space-between; gap: 5mm; align-items: flex-start; }
      .print-brand { display: flex; gap: 3mm; align-items: center; min-width: 0; }
      .print-logo { width: 23mm; height: 20mm; display: grid; place-items: center; flex: none; overflow: hidden; }
      .print-logo img { display: block; width: 100%; height: 100%; object-fit: contain; }
      .print-institution { padding-top: .3mm; }
      .print-institution p { margin: 0 0 .65mm; font-size: 8pt; font-weight: 700; line-height: 1.1; letter-spacing: .11mm; }
      .print-meta { min-width: 42mm; margin: 0; }
      .print-meta div { display: flex; justify-content: space-between; gap: 2.3mm; padding: .45mm 0; border-bottom: .2mm solid #a2a2a2; }
      .print-meta dt { font-size: 6.2pt; font-weight: 700; letter-spacing: .1mm; }
      .print-meta dd { margin: 0; max-width: 27mm; font-size: 7.2pt; font-weight: 700; text-align: right; }
      .print-title { margin: 1.35mm 0 1.3mm; font: 700 15pt Georgia, serif; letter-spacing: .38mm; text-align: center; }
      .print-rule { height: .35mm; margin-bottom: 2.4mm; background: #000; }
      .print-fields { display: grid; gap: 3.1mm; }
      .print-line { display: flex; gap: 1.8mm; align-items: baseline; min-width: 0; margin: 0; font-size: 10pt; }
      .print-line strong { flex: none; }
      .print-line span { min-width: 0; flex: 1; padding: 0 .65mm .55mm; line-height: 1.08; border-bottom: .22mm solid #000; }
      .print-pair, .print-address { display: grid; gap: 3.5mm; }
      .print-pair { grid-template-columns: 1fr 1fr; }
      .print-address { grid-template-columns: 20mm 19mm minmax(0, 1fr); }
    </style></head><body>${sheets}</body></html>`;
}
function afPrint() {
  const af = afEnsureState();
  if (!af.queue.length) {
    if (typeof toast === 'function') toast('Adicione pelo menos uma ficha antes de imprimir.', 'error');
    return;
  }
  if (typeof printHtmlDocument === 'function') printHtmlDocument('Aviso físico', afPrintHtml());
}
function afPrintOne(id) {
  const af = afEnsureState();
  const ficha = af.queue.find(item => item.id === id);
  if (!ficha) return;
  const previous = af.queue;
  af.queue = [ficha];
  const html = afPrintHtml();
  af.queue = previous;
  if (typeof printHtmlDocument === 'function') printHtmlDocument('Aviso físico', html);
}

/* ---------- página ---------- */

function afProfessionalOptions() {
  const names = new Set();
  if (typeof TEAM !== 'undefined' && Array.isArray(TEAM)) {
    TEAM.forEach(member => { if (member && member.name) names.add(String(member.name)); });
  }
  if (typeof sissAgendaEvents === 'function') {
    sissAgendaEvents().forEach(event => { if (event && event.professional) names.add(String(event.professional)); });
  }
  return [...names].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}
function afSpecialtyOptions() {
  const names = new Set();
  const list = [
    ...(typeof sissHistoryProfessionals === 'function' ? sissHistoryProfessionals() : []),
    ...(typeof sissActiveProfessionals === 'function' ? sissActiveProfessionals() : [])
  ];
  list.forEach(item => {
    const specialty = String((item && (item.specialty || item.sissSpecialty)) || '').trim();
    if (specialty) names.add(specialty);
  });
  return [...names].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}
function afRecurringHtml() {
  const af = afEnsureState();
  return `<div class="af-recurring">
    <span class="tiny muted">Manter para as próximas fichas:</span>
    ${AF_RECURRING_KEYS.map(key => `<label class="af-check"><input type="checkbox" data-af-keep="${key}" ${af.recurring[key] ? 'checked' : ''}><span>${AF_RECURRING_LABELS[key]}</span></label>`).join('')}
  </div>`;
}
function afQueueHtml() {
  const af = afEnsureState();
  if (!af.queue.length) {
    return `<div class="af-queue-empty">${icon('clipboard')}<span><strong>Nenhuma ficha na fila.</strong> Preencha acima e adicione. A impressão sai em folhas A4, quatro fichas por página.</span></div>`;
  }
  return `<div class="af-queue">${af.queue.map((ficha, index) => `<article class="af-queue-item">
    <span class="af-queue-index">${String(index + 1).padStart(2, '0')}</span>
    <div class="af-queue-copy">
      <strong>${esc(ficha.name)}</strong>
      <span>${esc(ficha.registration || 'sem cadastro')} • ${esc(ficha.address || 'sem endereço')}</span>
      <span>${esc(afDateBr(ficha.date) || 'sem data')}${ficha.time ? ` às ${esc(ficha.time)}` : ''} • ${esc(ficha.professional || 'profissional não informado')}${ficha.specialty ? ` • ${esc(ficha.specialty)}` : ''}</span>
      <span class="tiny muted">Agente: ${esc(afFirstName(ficha.acs) || '—')} • Equipe: ${esc(ficha.team || '—')} • ${esc(ficha.title || AF_TITLE_DEFAULT)}</span>
    </div>
    <div class="af-queue-actions">
      <button class="btn btn-ghost btn-sm" data-af-action="edit" data-id="${esc(ficha.id)}" type="button">Editar</button>
      <button class="btn btn-ghost btn-sm" data-af-action="print-one" data-id="${esc(ficha.id)}" type="button">Imprimir</button>
      <button class="btn btn-ghost btn-sm" data-af-action="remove" data-id="${esc(ficha.id)}" type="button">Remover</button>
    </div>
  </article>`).join('')}</div>`;
}
function renderAvisoFisico() {
  const af = afEnsureState();
  const f = af.form;
  const editing = Boolean(af.editingId);
  const professionals = afProfessionalOptions();
  const specialties = afSpecialtyOptions();
  const line = (index, label) => `<label class="field span-2"><span>${label}</span><input class="input input-block" id="af-line-${index + 1}" value="${esc(af.lines[index] || '')}" maxlength="90"></label>`;
  return `<div class="page af-page">
    ${pageHeader({
      eyebrow: 'Avisos em papel',
      title: 'Aviso físico',
      description: 'Ficha para entregar em mãos a quem não usa WhatsApp. A pessoa, o endereço, a equipe e o próximo compromisso vêm da base do Jaci; tudo pode ser corrigido antes de imprimir.',
      actions: `<button class="btn btn-secondary" data-nav="avisos" type="button">${icon('arrow-left')}Voltar aos avisos</button>
        <button class="btn btn-primary" data-af-action="print" type="button">${icon('printer')}Imprimir fila (${af.queue.length})</button>`
    })}
    <div class="af-layout">
      <section class="card af-form-card">
        <div class="card-head"><div><h2>${editing ? 'Editar ficha' : 'Nova ficha'}</h2><p>Busque pelo nome ou pelo cadastro. Depois confira os campos.</p></div>${tag(editing ? 'Editando' : 'Rascunho', editing ? 'amber' : 'gray')}</div>
        <div class="card-body">
          <form data-af-form="ficha" autocomplete="off">
            <input type="hidden" id="af-patient-id" value="${esc(f.patientId || '')}">
            <div class="form-grid af-form-grid">
              <label class="field span-2"><span>Título da ficha</span><input class="input input-block" id="af-title" placeholder="AGENDAMENTO" value="${esc(f.title || AF_TITLE_DEFAULT)}"></label>
              <label class="field"><span>Profissional</span><input class="input input-block" id="af-professional" list="af-professionals" placeholder="Ex.: Dra. Mariana" value="${esc(f.professional || '')}"></label>
              <label class="field"><span>Especialidade</span><input class="input input-block" id="af-specialty" list="af-specialties" placeholder="Ex.: Cardiologia" value="${esc(f.specialty || '')}"></label>
              <div class="af-date-row span-2">
                <label class="field"><span>Data</span><input class="input input-block" id="af-date" type="date" value="${esc(afDateIso(f.date))}"></label>
                <label class="field"><span>Hora</span><input class="input input-block" id="af-time" inputmode="numeric" placeholder="00h00" maxlength="5" value="${esc(f.time || '')}"></label>
                <label class="field"><span>Cadastro</span><input class="input input-block" id="af-registration" inputmode="numeric" placeholder="Ex.: 145056" value="${esc(f.registration || '')}"></label>
              </div>
              <label class="field af-name-field"><span>Nome da pessoa</span><input class="input input-block" id="af-name" placeholder="Digite para buscar na base do Jaci" value="${esc(f.name || '')}" autocomplete="off"></label>
              <label class="field af-address-field"><span>Endereço</span><input class="input input-block" id="af-address" placeholder="Rua, número e complemento" value="${esc(f.address || '')}"></label>
              <label class="field"><span>Agente</span><input class="input input-block" id="af-acs" placeholder="Agente comunitário de saúde" value="${esc(f.acs || '')}"></label>
              <label class="field"><span>Equipe</span><input class="input input-block" id="af-team" placeholder="Ex.: Ipê" value="${esc(f.team || '')}"></label>
            </div>
            <datalist id="af-professionals">${professionals.map(name => `<option value="${esc(name)}"></option>`).join('')}</datalist>
            <datalist id="af-specialties">${specialties.map(name => `<option value="${esc(name)}"></option>`).join('')}</datalist>
            <div class="af-title-chips">
              ${['AGENDAMENTO', 'RETORNO', 'EXAME', 'CONSULTA', 'VACINA'].map(title => `<button class="chip" data-af-title="${title}" type="button">${title}</button>`).join('')}
            </div>
            <div id="af-suggest" class="af-suggest" hidden></div>
            <p id="af-pick-note" class="af-pick-note" hidden></p>
            ${afRecurringHtml()}
            <div class="af-form-actions">
              <button class="btn btn-primary" type="submit">${icon('check')}${editing ? 'Salvar alterações' : 'Adicionar à fila'}</button>
              ${editing ? `<button class="btn btn-secondary" data-af-action="cancel-edit" type="button">Cancelar edição</button>` : ''}
              <span class="tiny muted">Enter no formulário adiciona a ficha. Nada é enviado para fora do computador.</span>
            </div>
          </form>
        </div>
      </section>

      <aside class="af-side">
        <section class="card">
          <div class="card-head"><div><h2>Logo da unidade</h2><p>Aparece no cabeçalho impresso.</p></div></div>
          <div class="card-body">
            <div class="af-logo-preview">${afLogoPreviewHtml()}</div>
            <input type="file" id="af-logo-input" accept="image/*" hidden>
            <div class="af-logo-actions">
              <button class="btn btn-secondary btn-sm" data-af-action="choose-logo" type="button">${icon('upload')}Escolher imagem</button>
              ${AF_LOGOS.map(item => `<button class="btn btn-ghost btn-sm" data-af-action="preset-logo" data-logo="${esc(item.id)}" type="button">${esc(item.name)}</button>`).join('')}
              <button class="btn btn-ghost btn-sm" data-af-action="remove-logo" type="button">Sem logo</button>
            </div>
            <p class="tiny muted">O logo fica salvo só neste computador. O padrão é a logo da clínica transparente; o Brasão de Jundiaí continua como opção.</p>
          </div>
        </section>
        <section class="card">
          <div class="card-head"><div><h2>Linhas institucionais</h2><p>Três linhas do cabeçalho.</p></div></div>
          <div class="card-body">
            <form data-af-form="institution">
              <div class="form-grid">${line(0, 'Linha 1')}${line(1, 'Linha 2')}${line(2, 'Linha 3')}</div>
              <div class="af-form-actions"><button class="btn btn-secondary btn-sm" type="submit">${icon('save')}Salvar cabeçalho</button></div>
            </form>
          </div>
        </section>
      </aside>
    </div>

    <section class="card af-queue-card">
      <div class="card-head">
        <div><h2>Fila para imprimir</h2><p>${af.queue.length ? `${af.queue.length} ficha${af.queue.length === 1 ? '' : 's'} pronta${af.queue.length === 1 ? '' : 's'}. Quatro por folha A4.` : 'As fichas adicionadas aparecem aqui.'}</p></div>
        <div class="af-queue-head-actions">
          ${af.queue.length ? `<button class="btn btn-ghost btn-sm" data-af-action="clear" type="button">Limpar fila</button>` : ''}
          <button class="btn btn-primary btn-sm" data-af-action="print" type="button" ${af.queue.length ? '' : 'disabled'}>${icon('printer')}Imprimir ou salvar em PDF</button>
        </div>
      </div>
      <div class="card-body">${afQueueHtml()}</div>
    </section>
  </div>`;
}

/* ---------- eventos ---------- */

document.addEventListener('input', event => {
  if (state.page !== 'aviso-fisico') return;
  const el = event.target;
  if (!el || !el.id) return;
  if (el.id === 'af-registration') {
    el.value = afDigits(el.value).slice(0, 12);
    afScheduleSuggest(el.value);
    return;
  }
  if (el.id === 'af-name') { afScheduleSuggest(el.value); return; }
  if (el.id === 'af-time') { el.value = afMaskTime(el.value); }
});

document.addEventListener('keydown', event => {
  if (state.page !== 'aviso-fisico') return;
  const el = event.target;
  if (el && el.id === 'af-time' && (event.key === 'Enter' || event.key === 'Tab')) {
    el.value = afCompleteTime(el.value);
  }
});

document.addEventListener('change', event => {
  if (state.page !== 'aviso-fisico') return;
  const el = event.target;
  if (el && el.id === 'af-time') { el.value = afCompleteTime(el.value); return; }
  if (el && el.id === 'af-logo-input' && el.files && el.files[0]) afApplyLogo(el.files[0]);
  if (el && el.matches('[data-af-keep]')) {
    const af = afEnsureState();
    af.recurring[el.dataset.afKeep] = Boolean(el.checked);
    if (typeof savePrefs === 'function') savePrefs();
  }
});

document.addEventListener('submit', event => {
  const form = event.target.closest('form[data-af-form]');
  if (!form) return;
  event.preventDefault();
  if (form.dataset.afForm === 'institution') {
    const af = afEnsureState();
    af.lines = [1, 2, 3].map(index => {
      const input = document.getElementById(`af-line-${index}`);
      return input ? String(input.value || '').trim() : '';
    });
    if (typeof savePrefs === 'function') savePrefs();
    if (typeof render === 'function') render();
    if (typeof toast === 'function') toast('Cabeçalho do aviso salvo.');
    return;
  }
  afSaveFicha();
});

document.addEventListener('click', event => {
  if (state.page !== 'aviso-fisico') return;
  const title = event.target.closest('[data-af-title]');
  if (title) {
    event.preventDefault();
    afSetValue('af-title', title.dataset.afTitle);
    return;
  }
  const pick = event.target.closest('[data-af-pick]');
  if (pick) {
    event.preventDefault();
    afPickPatient(pick.dataset.afPick);
    return;
  }
  const button = event.target.closest('[data-af-action]');
  if (!button) {
    if (!event.target.closest('#af-suggest, #af-name, #af-registration')) afHideSuggest();
    return;
  }
  event.preventDefault();
  const af = afEnsureState();
  const action = button.dataset.afAction;
  if (action === 'print') { afPrint(); return; }
  if (action === 'print-one') { afPrintOne(button.dataset.id); return; }
  if (action === 'edit') { afEditFicha(button.dataset.id); return; }
  if (action === 'remove') { afRemoveFicha(button.dataset.id); return; }
  if (action === 'clear') { afClearQueue(); return; }
  if (action === 'cancel-edit') {
    af.editingId = '';
    af.form = afBlankForm();
    if (typeof render === 'function') render();
    return;
  }
  if (action === 'choose-logo') {
    const input = document.getElementById('af-logo-input');
    if (input) input.click();
    return;
  }
  if (action === 'preset-logo') {
    const id = String(button.dataset.logo || '');
    if (!afLogoPreset(id)) return;
    af.logo = '';
    af.logoMode = `preset:${id}`;
    if (typeof savePrefs === 'function') savePrefs();
    if (typeof render === 'function') render();
    return;
  }
  if (action === 'default-logo') {
    af.logo = '';
    af.logoMode = 'preset:brasao-jundiai';
    if (typeof savePrefs === 'function') savePrefs();
    if (typeof render === 'function') render();
    return;
  }
  if (action === 'remove-logo') {
    af.logo = '';
    af.logoMode = 'none';
    if (typeof savePrefs === 'function') savePrefs();
    if (typeof render === 'function') render();
  }
});
