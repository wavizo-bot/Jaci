'use strict';

/* ============================================================
   JACI — núcleo compartilhado (datas, ícones, constantes)
   ============================================================ */

/* O dia do Jaci acompanha o relógio do computador. */
const TODAY = toISO(new Date());
const TERMS_VERSION = '1.0';
const ARBOVIROSES_URL = 'https://script.google.com/a/macros/jundiai.sp.gov.br/s/AKfycbxAzdVpQ2nwDVNOKg8YcYUawoTbJgfWAAqIRb8p3li8OHKmBDLoCILHaveNR16nr6M/exec';
/* Envio real conferido no SissOnline em 26/11/2026: 1 ficha, 3 visitas. */
const SISS_VERIFIED = { at: '26/11/2026', ficha: '190372', visits: 3 };

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const WEEKDAYS_FULL = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

function parseISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}
function toISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
function addDays(iso, n) {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}
function addMonths(iso, n) {
  const d = parseISO(iso);
  d.setMonth(d.getMonth() + n);
  return toISO(d);
}
function fmtDate(iso) {
  if (!iso) return '—';
  const d = parseISO(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}
function fmtDateShort(iso) {
  if (!iso) return '—';
  const d = parseISO(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function fmtDateLong(iso) {
  const d = parseISO(iso);
  return `${WEEKDAYS_FULL[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`;
}
function fmtTime(time) {
  return String(time || '').replace(':', 'h');
}
/* Data e hora no padrão do projeto: dd/mm/aaaa e 14h32 (nunca ":"). */
function fmtStamp(value) {
  const d = value instanceof Date ? value : new Date(value);
  if (!d || Number.isNaN(d.getTime())) return '';
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}h${String(d.getMinutes()).padStart(2, '0')}`;
}
function fmtClock(value) {
  const d = value instanceof Date ? value : new Date(value);
  if (!d || Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}h${String(d.getMinutes()).padStart(2, '0')}`;
}
function timeNow() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}h${String(d.getMinutes()).padStart(2, '0')}`;
}
function stampNow() {
  return `${fmtDateShort(TODAY)} ${timeNow()}`;
}
function nextWeekdayOf(weekday) {
  const today = weekdayOf(TODAY);
  let diff = (Number(weekday) - today + 7) % 7;
  if (diff === 0) diff = 7;
  return addDays(TODAY, diff);
}
function nextDateOfWeekdays(weekdays) {
  const days = (Array.isArray(weekdays) ? weekdays : [weekdays]).map(Number).filter(day => day >= 0 && day <= 6);
  if (!days.length) return nextWeekdayOf(3);
  for (let offset = 1; offset <= 14; offset += 1) {
    const iso = addDays(TODAY, offset);
    if (days.includes(weekdayOf(iso))) return iso;
  }
  return nextWeekdayOf(days[0]);
}
function parseDateList(value) {
  const matches = String(value || '').match(/\b(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2,4}))?\b/g) || [];
  return matches.map(text => {
    const parts = text.split(/[\/.-]/).map(Number);
    const year = parts[2] ? (parts[2] < 100 ? 2000 + parts[2] : parts[2]) : Number(TODAY.slice(0, 4));
    return `${year}-${String(parts[1]).padStart(2, '0')}-${String(parts[0]).padStart(2, '0')}`;
  }).filter(iso => !Number.isNaN(parseISO(iso).getTime()));
}
function weekdayOf(iso) {
  return parseISO(iso).getDay();
}
function weekdayShort(iso) {
  return WEEKDAYS[weekdayOf(iso)];
}
function mondayOf(iso) {
  const day = weekdayOf(iso);
  return addDays(iso, day === 0 ? -6 : 1 - day);
}
function startOfMonth(iso) {
  const d = parseISO(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}
function monthLabel(iso) {
  const d = parseISO(iso);
  return `${MONTHS[d.getMonth()]} de ${d.getFullYear()}`;
}
function getAge(birth) {
  if (!birth) return '—';
  const b = parseISO(birth);
  const t = parseISO(TODAY);
  let months = (t.getFullYear() - b.getFullYear()) * 12 + (t.getMonth() - b.getMonth());
  if (t.getDate() < b.getDate()) months -= 1;
  if (months < 0) return '—';
  if (months < 24) return `${months} ${months === 1 ? 'mês' : 'meses'}`;
  return `${Math.floor(months / 12)} anos`;
}
function ageYears(birth) {
  if (!birth) return 0;
  const b = parseISO(birth);
  const t = parseISO(TODAY);
  let years = t.getFullYear() - b.getFullYear();
  if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) years -= 1;
  return years;
}
function normalize(text) {
  return String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}
/* O número do cadastro e o CNS são documentos diferentes. Quando o relatório
   "Cadastros Detalhados" ainda não chegou, o cadastro fica vazio; mostrar o
   CNS no lugar dele confundia a equipe. */
function patientCadastroLabel(patient) {
  const cadastro = String(patient && patient.cadastro || '').trim();
  if (cadastro) return `Cadastro ${cadastro}`;
  const cns = String(patient && patient.cns || '').trim();
  return cns ? `CNS ${cns}` : 'Sem cadastro';
}
/* Busca tolerante a pontuação: "JOSE SALCEDO GARCIA 113" acha
   "José Salcedo Garcia, 113". */
function searchNormalize(text) {
  return normalize(text).replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
}
/* Distância de edição com corte: devolve max+1 assim que passa do limite.
   Serve para a busca por nome aceitar erro de digitação ("maria" ↔ "maira"). */
function editDistanceAtMost(a, b, max) {
  const left = String(a || '');
  const right = String(b || '');
  if (Math.abs(left.length - right.length) > max) return max + 1;
  if (!left.length) return right.length;
  if (!right.length) return left.length;
  let anterior = Array.from({ length: right.length + 1 }, (_, i) => i);
  for (let i = 1; i <= left.length; i += 1) {
    const atual = [i];
    let menor = i;
    for (let j = 1; j <= right.length; j += 1) {
      const custo = left[i - 1] === right[j - 1] ? 0 : 1;
      const valor = Math.min(anterior[j] + 1, atual[j - 1] + 1, anterior[j - 1] + custo);
      atual[j] = valor;
      if (valor < menor) menor = valor;
    }
    if (menor > max) return max + 1;
    anterior = atual;
  }
  return anterior[right.length];
}
/* Cada palavra digitada precisa achar uma palavra do nome (prefixo,
   trecho ou até 2 letras de diferença em palavras longas). */
function fuzzyNameMatch(name, query) {
  const tokens = searchNormalize(query).split(' ').filter(token => token.length >= 3);
  if (!tokens.length) return false;
  const words = searchNormalize(name).split(' ').filter(Boolean);
  return tokens.every(token => {
    const limite = token.length >= 8 ? 2 : token.length >= 5 ? 1 : 0;
    return words.some(word =>
      word.startsWith(token) ||
      (token.length >= 4 && word.includes(token)) ||
      (limite > 0 && editDistanceAtMost(word, token, limite) <= limite));
  });
}
function esc(text) {
  return String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function icon(name, cls = '') {
  return `<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}

/* ============================================================
   Fase da Lua do dia
   ============================================================
   A marca do Jaci é a Lua. O desenho acompanha o ciclo real (mês
   sinódico de 29,5306 dias, contado a partir de uma lua nova
   conhecida) e é feito para o hemisfério sul: na fase crescente a
   parte iluminada fica à esquerda. Muda sozinho quando vira o dia.
   ============================================================ */
const MOON_SYNODIC_DAYS = 29.530588853;
const MOON_NEW_EPOCH = Date.UTC(2000, 0, 6, 18, 14);
const MOON_PHASES = [
  { nome: 'Lua nova', desenho: '' },
  { nome: 'Lua crescente', desenho: '<path d="M20 7A13 13 0 0 0 20 33A5.2 13 0 0 0 20 7Z" fill="currentColor"/>' },
  { nome: 'Quarto crescente', desenho: '<path d="M20 7A13 13 0 0 0 20 33Z" fill="currentColor"/>' },
  { nome: 'Lua crescente gibosa', desenho: '<path d="M20 7A13 13 0 0 0 20 33A7.6 13 0 0 1 20 7Z" fill="currentColor"/>' },
  { nome: 'Lua cheia', desenho: '<circle cx="20" cy="20" r="13" fill="currentColor"/>' },
  { nome: 'Lua minguante gibosa', desenho: '<path d="M20 7A13 13 0 0 1 20 33A7.6 13 0 0 0 20 7Z" fill="currentColor"/>' },
  { nome: 'Quarto minguante', desenho: '<path d="M20 7A13 13 0 0 1 20 33Z" fill="currentColor"/>' },
  { nome: 'Lua minguante', desenho: '<path d="M20 7A13 13 0 0 1 20 33A5.2 13 0 0 1 20 7Z" fill="currentColor"/>' }
];

function moonAgeDays(date) {
  const quando = date instanceof Date ? date : new Date(date);
  const meioDia = Date.UTC(quando.getFullYear(), quando.getMonth(), quando.getDate(), 12, 0, 0);
  const dias = (meioDia - MOON_NEW_EPOCH) / 86400000;
  return ((dias % MOON_SYNODIC_DAYS) + MOON_SYNODIC_DAYS) % MOON_SYNODIC_DAYS;
}

function moonPhaseIndex(date) {
  const fracao = moonAgeDays(date) / MOON_SYNODIC_DAYS;
  return Math.round(fracao * 8) % 8;
}

function renderBrandMoon() {
  const alvo = document.getElementById('brand-moon');
  if (!alvo) return;
  const agora = new Date();
  const indice = moonPhaseIndex(agora);
  const fase = MOON_PHASES[indice];
  const dia = `${String(agora.getDate()).padStart(2, '0')}/${String(agora.getMonth() + 1).padStart(2, '0')}/${agora.getFullYear()}`;
  /* A marca do menu lateral é SEMPRE a Lua. O J é só o ícone do Windows
     (barra de título, atalho e barra de tarefas), escolhido em Aparência. */
  const estilo = typeof activeMoonStyle === 'function' ? activeMoonStyle() : 'classico';
  if (estilo !== 'classico' && typeof moonIconSvg === 'function') {
    alvo.innerHTML = moonIconSvg(estilo, indice, 'marca');
  } else {
    alvo.innerHTML = `<svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true">
      ${fase.desenho}
    </svg>`;
  }
  alvo.setAttribute('aria-label', `${fase.nome} em ${dia}`);
  alvo.setAttribute('title', `${fase.nome} • ${dia}`);
}

/* ============================================================
   Ícone do Windows (barra de título, atalho e barra de tarefas)
   ============================================================
   O seletor de Aparência escolhe entre o J e a mesma Lua do
   programa. O desenho é rasterizado aqui, em vários tamanhos, e
   entregue ao host, que troca o ícone da janela em tempo real.
   ============================================================ */
function brandIconSvg(kind, size) {
  const root = document.documentElement;
  const css = getComputedStyle(root);
  const green = (css.getPropertyValue('--green') || '#174a3a').trim() || '#174a3a';
  const paper = (css.getPropertyValue('--paper') || '#f6f1e6').trim() || '#f6f1e6';
  if (kind === 'j') {
    const dark = typeof resolvedTheme === 'function' && resolvedTheme() === 'dark';
    const letter = dark ? paper : '#fff8ec';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="13" fill="${green}"/>
      <text x="32" y="49" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="44" fill="${letter}">J</text>
    </svg>`;
  }
  const estilo = typeof activeMoonStyle === 'function' ? activeMoonStyle() : 'classico';
  let svg;
  if (estilo !== 'classico' && typeof moonIconSvg === 'function') {
    svg = moonIconSvg(estilo, moonPhaseIndex(new Date()), 'windows');
  } else {
    const fase = MOON_PHASES[moonPhaseIndex(new Date())];
    svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="100%" height="100%">
      ${fase.desenho.replace(/currentColor/g, green)}
    </svg>`;
  }
  return svg.replace(/<svg\b([^>]*)>/, (match, attrs) => {
    const limpo = String(attrs).replace(/\s(?:width|height)="[^"]*"/g, '');
    return `<svg${limpo} width="${size}" height="${size}">`;
  });
}
function svgPngBase64(svg, size) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, size, size);
        ctx.drawImage(img, 0, 0, size, size);
        resolve(canvas.toDataURL('image/png').split(',')[1] || '');
      } catch (error) { reject(error); }
    };
    img.onerror = reject;
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}
let brandIconSyncToken = 0;
let brandIconSyncSignature = '';
async function syncWindowsBrandIcon() {
  const host = window.chrome && window.chrome.webview && window.chrome.webview.hostObjects
    ? window.chrome.webview.hostObjects.jaciHost : null;
  if (!host || !host.SetWindowIcon) return;
  const kind = typeof state !== 'undefined' && state && state.brandIcon === 'j' ? 'j' : 'lua';
  const signature = [
    kind,
    typeof state !== 'undefined' && state ? state.palette : '',
    typeof state !== 'undefined' && state ? state.moonStyle : '',
    typeof resolvedTheme === 'function' ? resolvedTheme() : '',
    moonPhaseIndex(new Date())
  ].join('|');
  if (signature === brandIconSyncSignature) return;
  const token = ++brandIconSyncToken;
  try {
    const sizes = [16, 24, 32, 48, 64, 128, 256];
    const frames = [];
    for (const size of sizes) {
      const png = await svgPngBase64(brandIconSvg(kind, size), size);
      if (!png) continue;
      frames.push(`${size}:${png}`);
    }
    if (token !== brandIconSyncToken) return;
    if (!frames.length) return;
    const retorno = host.SetWindowIcon(kind, frames.join(';'));
    if (retorno && typeof retorno.then === 'function') Promise.resolve(retorno).catch(() => {});
    brandIconSyncSignature = signature;
  } catch (error) {
    /* prévia no navegador ou SVG bloqueado: a janela mantém o ícone do pacote */
  }
}
function initials(name) {
  const parts = String(name || '').replace(/[^\p{L}\s]/gu, '').split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
function firstName(name) {
  return String(name || '').split(' ')[0];
}
function onlyDigits(value) {
  return String(value || '').replace(/\D/g, '');
}
function copyText(text) {
  const value = String(text);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(value).catch(() => fallbackCopy(value));
  }
  return Promise.resolve(fallbackCopy(value));
}
function fallbackCopy(value) {
  const area = document.createElement('textarea');
  area.value = value;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  try { document.execCommand('copy'); } catch (error) { /* silencioso */ }
  document.body.removeChild(area);
}

/* ---------- Constantes de domínio ---------- */

const TOTAL_CADASTROS = 1284;
const COMPLETE_PCT = 96;

const EVENT_META = {
  visita: { label: 'Visita domiciliar', tone: 'green', icon: 'map-pin' },
  consulta: { label: 'Consulta', tone: 'blue', icon: 'stethoscope' },
  exame: { label: 'Exame', tone: 'amber', icon: 'droplet' },
  grupo: { label: 'Grupo', tone: 'purple', icon: 'users' },
  reuniao: { label: 'Reunião', tone: 'clay', icon: 'briefcase' }
};

const TEAM = [
  { id: 't1', name: 'Maycon Marques dos Reis Mello', role: 'Agente comunitário de saúde', short: 'ACS', team: '', microarea: '', agenda: false, tone: 'green' },
  { id: 't2', name: 'Paula Nogueira', role: 'Enfermeira da equipe', short: 'Enfermeira', team: '', microarea: '', agenda: true, tone: 'clay' },
  { id: 't3', name: 'Ricardo Alves', role: 'Médico da família', short: 'Médico', team: '', microarea: '', agenda: true, tone: 'blue' },
  { id: 't4', name: 'Lívia Campos', role: 'Técnica de enfermagem', short: 'Técnica', team: '', microarea: '', agenda: true, tone: 'amber' },
  { id: 't5', name: 'Sandra Reis', role: 'Agente comunitária de saúde', short: 'ACS', team: '', microarea: '', agenda: false, tone: 'purple' },
  { id: 't6', name: 'Helena Prado', role: 'Psicóloga — NASF', short: 'NASF', team: 'Unidade inteira', microarea: '', agenda: true, tone: 'sage' }
];

/* Área da equipe de quem está usando, sem a abrangência de unidade inteira. */
function teamCurrentArea() {
  const me = typeof currentProfessional === 'function' ? currentProfessional() : null;
  const team = String(me && me.team || '').trim();
  if (team && team !== 'Unidade inteira') return team;
  if (typeof currentTerritoryArea === 'function') {
    const area = currentTerritoryArea();
    if (area) return String(area).trim();
  }
  return '';
}
/* Nomes para seletores: sempre a equipe/área atual. Um nome já escolhido num
   registro antigo continua disponível para não reescrever o histórico, mas
   profissional confirmadamente de outra área não entra. */
function teamProfessionalNames(extra = []) {
  const area = teamCurrentArea();
  const sameArea = name => {
    if (!area) return true;
    const proArea = typeof professionalArea === 'function' ? String(professionalArea(name) || '').trim() : '';
    return !proArea || normalize(proArea) === normalize(area);
  };
  const names = TEAM.filter(member => {
    if (!member || !member.name) return false;
    if (!area) return true;
    if (!sameArea(member.name)) return false;
    const memberTeam = String(member.team || '').trim();
    return !memberTeam || normalize(memberTeam) === normalize(area) || normalize(memberTeam) === 'unidade inteira';
  }).map(member => member.name).filter(Boolean);
  extra.filter(Boolean).forEach(name => {
    if (!sameArea(name)) return;
    if (!names.includes(name)) names.push(name);
  });
  return names;
}

/* Cada profissional tem o que tem: agenda, equipe e microárea são opcionais. */
function hasMicroarea(member) {
  const value = member && member.microarea;
  return Boolean(value) && value !== '—' && value !== '-';
}
/* Quem está usando o programa: a identidade escolhida na abertura ou no
   perfil. O cadastro da equipe é só a lista de colegas; não define quem é
   o usuário. */
function identityProfessional() {
  const id = typeof state !== 'undefined' && state ? state.identity : null;
  if (!id || !String(id.name || '').trim()) return null;
  const key = normalize(id.name);
  const found = TEAM.find(member => normalize(member.name) === key);
  if (found) {
    /* A identidade manda, inclusive quando o campo está vazio (visitante ou
       profissional que atende a unidade inteira). Não reaproveita área ou
       microárea antiga do cadastro da equipe. */
    if (Object.prototype.hasOwnProperty.call(id, 'team')) found.team = String(id.team || '').trim();
    if (Object.prototype.hasOwnProperty.call(id, 'microarea')) found.microarea = String(id.microarea || '').trim();
    if (id.source === 'visitor') { found.team = ''; found.microarea = ''; found.agenda = false; found.role = 'Visitante'; found.short = 'Visitante'; }
    if (id.specialty && id.source !== 'visitor') { found.role = id.specialty; found.short = id.specialty; }
    return found;
  }
  if (id.source === 'visitor') {
    /* Visitante nunca herda equipe/microárea de um cadastro antigo: a
       identidade de visitante não marca microárea fantasma. */
    return {
      id: 'me',
      name: String(id.name).trim(),
      role: 'Visitante',
      short: 'Visitante',
      team: '',
      microarea: '',
      specialty: '',
      agenda: false,
      tone: 'green'
    };
  }
  return {
    id: 'me',
    name: String(id.name).trim(),
    role: String(id.specialty || '').trim() || 'Profissional',
    short: String(id.specialty || '').trim() || 'Profissional',
    team: String(id.team || '').trim(),
    microarea: String(id.microarea || '').trim(),
    agenda: id.source !== 'visitor',
    tone: 'green'
  };
}
function currentProfessional() {
  return identityProfessional() || TEAM.find(member => member.id === 't1') || TEAM[0] || null;
}
function localTeamMember(name) {
  const key = normalize(name);
  if (!key) return null;
  return TEAM.find(member => normalize(member.name) === key) || null;
}
function hasAgenda(member) {
  return Boolean(member) && member.agenda !== false;
}
/* Área de um profissional pelo território: o nome inteiro precisa bater
   com a enfermeira, a médica ou o ACS daquela área. É o que evita mostrar
   na Gestão gente de outra equipe por coincidência de primeiro nome. */
function professionalArea(name) {
  const clean = String(name || '').replace(/\s+/g, ' ').trim();
  const key = normalize(clean);
  if (!key) return '';
  if (typeof territoryAssignmentFor === 'function' && typeof TERRITORY !== 'undefined' && TERRITORY.length) {
    const assignment = territoryAssignmentFor(clean);
    if (assignment && assignment.area) return String(assignment.area).trim();
  }
  /* A lista de profissionais da equipe também guarda a área de cada um. */
  const members = typeof TEAM !== 'undefined' && Array.isArray(TEAM) ? TEAM : [];
  const exact = members.find(item => normalize(String(item.name || '').trim()) === key);
  if (exact) return String(exact.team || '').trim();
  const first = key.split(/\s+/)[0];
  const singles = members.filter(item => normalize(String(item.name || '').trim()) === first);
  return singles.length === 1 ? String(singles[0].team || '').trim() : '';
}
function teamLabel(team) {
  const value = String(team || '').trim();
  if (!value) return '';
  return value.replace(/^esf\b/i, 'ESF');
}
function unitHoursRaw() {
  return String((state.settings && state.settings.unitHours) || '').trim();
}
/* O horário da unidade deixou de ser só um texto decorativo: abertura e
   fechamento ficam em campos próprios e alimentam a janela de mensagens e
   o limite de "chegar antes". O texto antigo continua sendo lido para quem
   já tinha um horário salvo. */
function unitHoursParse(text) {
  const out = { open: '', close: '' };
  const matches = String(text || '').match(/(\d{1,2})(?::|h)(\d{2})?/gi) || [];
  const times = matches.map(item => {
    const parts = String(item).match(/(\d{1,2})(?::|h)(\d{2})?/i);
    if (!parts) return '';
    const hour = Math.min(23, Math.max(0, Number(parts[1])));
    const minute = Math.min(59, Math.max(0, Number(parts[2] || 0)));
    return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  }).filter(Boolean);
  if (times[0]) out.open = times[0];
  if (times[1]) out.close = times[1];
  return out;
}
function unitHoursOpen() {
  const settings = state.settings || {};
  if (/^\d{2}:\d{2}$/.test(settings.unitHoursOpen || '')) return settings.unitHoursOpen;
  return unitHoursParse(settings.unitHours).open;
}
function unitHoursClose() {
  const settings = state.settings || {};
  if (/^\d{2}:\d{2}$/.test(settings.unitHoursClose || '')) return settings.unitHoursClose;
  return unitHoursParse(settings.unitHours).close;
}
function unitHoursDays() {
  const settings = state.settings || {};
  const days = Array.isArray(settings.unitHoursDays)
    ? settings.unitHoursDays.map(Number).filter(day => Number.isInteger(day) && day >= 0 && day <= 6)
    : [];
  return days.length ? Array.from(new Set(days)) : [1, 2, 3, 4, 5];
}
function unitHoursDaysLabel(days) {
  const list = Array.isArray(days) ? Array.from(new Set(days.map(Number))).sort((a, b) => a - b) : [];
  const key = list.join(',');
  if (!list.length) return 'Todos os dias';
  if (key === '0,1,2,3,4,5,6') return 'Todos os dias';
  if (key === '1,2,3,4,5') return 'Segunda a sexta';
  if (key === '1,2,3,4,5,6') return 'Segunda a sábado';
  if (key === '0,6') return 'Fim de semana';
  const names = { 0: 'Dom', 1: 'Seg', 2: 'Ter', 3: 'Qua', 4: 'Qui', 5: 'Sex', 6: 'Sáb' };
  return list.map(day => names[day] || '').filter(Boolean).join(', ');
}
function unitHoursLabel(open, close, days) {
  if (!/^\d{2}:\d{2}$/.test(open || '') || !/^\d{2}:\d{2}$/.test(close || '')) return '';
  return `${unitHoursDaysLabel(days || unitHoursDays())}, ${commsTimeLabel(open)} às ${commsTimeLabel(close)}`;
}
function unitHours() {
  const label = unitHoursLabel(unitHoursOpen(), unitHoursClose(), unitHoursDays());
  return label || unitHoursRaw() || 'Horário não informado';
}
function commsWindow() {
  const settings = state.settings || {};
  const start = /^\d{2}:\d{2}$/.test(settings.commsStart || '') ? settings.commsStart : (unitHoursOpen() || '08:00');
  let end = /^\d{2}:\d{2}$/.test(settings.commsEnd || '') ? settings.commsEnd : (unitHoursClose() || '19:00');
  if (end <= start) end = '19:00';
  return { start, end };
}
function commsTimeLabel(value) {
  const text = String(value || '');
  return text.endsWith(':00') ? `${text.slice(0, 2)}h` : text.replace(':', 'h');
}
function commsWindowLabel() {
  const { start, end } = commsWindow();
  return `${commsTimeLabel(start)} às ${commsTimeLabel(end)}`;
}

const CAPACITY = {
  1: { limit: 8, note: 'Agenda aberta' },
  2: { limit: 8, note: 'Agenda aberta' },
  3: { limit: 8, note: 'Agenda aberta' },
  4: { limit: 8, note: 'Agenda aberta' },
  5: { limit: 8, note: 'Fecha às 13h' },
  6: { limit: 4, note: 'Somente manhã' },
  0: { limit: 0, note: 'Sem atendimento' }
};

const AGENDA_EXCEPTIONS = [];

/* ---------- Paletas de cores ----------
   As paletas partem do estudo de cores do visualizador de paletas: cada uma
   traz seis superfícies (barra lateral, seleção, realce, topo, fundo e
   blocos). Texto, linhas e estados são derivados delas para manter contraste
   no tema claro e no escuro. */
function paletteRgb(hex) {
  const limpo = String(hex || '').replace('#', '');
  const cheio = limpo.length === 3 ? limpo.split('').map(c => c + c).join('') : limpo;
  return [
    parseInt(cheio.slice(0, 2), 16) || 0,
    parseInt(cheio.slice(2, 4), 16) || 0,
    parseInt(cheio.slice(4, 6), 16) || 0
  ];
}
function paletteHex(r, g, b) {
  const parte = valor => Math.max(0, Math.min(255, Math.round(valor))).toString(16).padStart(2, '0');
  return `#${parte(r)}${parte(g)}${parte(b)}`;
}
/* mistura(a, b, peso): peso 0 devolve a, peso 1 devolve b. */
function paletteMix(a, b, peso) {
  const w = Math.max(0, Math.min(1, Number(peso) || 0));
  const A = paletteRgb(a);
  const B = paletteRgb(b);
  return paletteHex(A[0] + (B[0] - A[0]) * w, A[1] + (B[1] - A[1]) * w, A[2] + (B[2] - A[2]) * w);
}
function paletteRgba(hex, alpha) {
  const [r, g, b] = paletteRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
function paletteLum(hex) {
  const [r, g, b] = paletteRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}
function paletteToHsl(hex) {
  const [r0, g0, b0] = paletteRgb(hex);
  const r = r0 / 255, g = g0 / 255, b = b0 / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > .5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: h / 6, s, l };
}
function paletteHsl(h, s, l) {
  h = ((h % 1) + 1) % 1;
  s = Math.max(0, Math.min(1, s));
  l = Math.max(0, Math.min(1, l));
  if (s === 0) return paletteHex(l * 255, l * 255, l * 255);
  const q = l < .5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const canal = t => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return paletteHex(canal(h + 1 / 3) * 255, canal(h) * 255, canal(h - 1 / 3) * 255);
}
/* A barra lateral é a cor de identidade. Quando ela é clara demais para
   servir de destaque, escurecemos mantendo o matiz. */
function paletteAccent(barra) {
  const hsl = paletteToHsl(barra);
  if (hsl.l > .58) return paletteHsl(hsl.h, Math.max(.34, hsl.s), .32);
  if (hsl.l < .12) return paletteHsl(hsl.h, Math.min(.8, hsl.s), .18);
  return barra;
}
function paletteAccentLight(barra) {
  const hsl = paletteToHsl(barra);
  return paletteHsl(hsl.h, Math.min(.55, Math.max(.18, hsl.s)), .68);
}
function paletteDark(barra, lightness) {
  const hsl = paletteToHsl(barra);
  return paletteHsl(hsl.h, Math.min(.42, hsl.s * .55), lightness);
}
function paletteDoodleColor(paleta) {
  const barra = paleta.colors[0];
  const accent = paletteAccent(barra);
  return paletteLum(barra) < .5
    ? paletteMix(accent, '#ffffff', .50)
    : paletteMix(accent, '#ffffff', .20);
}
function paletteSidebarVars(barra, accent) {
  if (paletteLum(barra) < .5) {
    return {
      '--sidebar-ink': paletteMix(barra, '#f7f1e3', .88),
      '--sidebar-muted': paletteMix(barra, '#f7f1e3', .66),
      '--sidebar-faint': paletteMix(barra, '#f7f1e3', .48),
      '--sidebar-strong': paletteMix(barra, '#f7f1e3', .95),
      '--sidebar-line': 'rgba(247, 241, 227, .14)',
      '--sidebar-hover-bg': 'rgba(255, 255, 255, .07)',
      '--sidebar-badge-bg': 'rgba(255, 255, 255, .14)',
      '--sidebar-badge-ink': '#f7f1e3',
      '--sidebar-card-bg': 'rgba(255, 255, 255, .055)',
      '--sidebar-card-border': 'rgba(255, 255, 255, .14)',
      '--sidebar-icon': paletteMix(barra, '#a9bda9', .82),
      '--sidebar-ok': '#7fb38b',
      '--sidebar-active-bg': paletteMix('#f6f1e6', accent, .12),
      '--sidebar-active-ink': paletteMix(accent, '#000000', .16),
      '--sidebar-chip-bg': paletteMix('#f6f1e6', accent, .10),
      '--sidebar-chip-ink': paletteMix(accent, '#000000', .16)
    };
  }
  return {
    '--sidebar-ink': paletteMix(barra, '#202a25', .84),
    '--sidebar-muted': paletteMix(barra, '#3f4a43', .72),
    '--sidebar-faint': paletteMix(barra, '#3f4a43', .58),
    '--sidebar-strong': paletteMix(barra, '#161d18', .90),
    '--sidebar-line': 'rgba(32, 42, 37, .14)',
    '--sidebar-hover-bg': 'rgba(32, 42, 37, .07)',
    '--sidebar-badge-bg': 'rgba(32, 42, 37, .12)',
    '--sidebar-badge-ink': paletteMix(barra, '#202a25', .84),
    '--sidebar-card-bg': 'rgba(255, 255, 255, .40)',
    '--sidebar-card-border': 'rgba(32, 42, 37, .16)',
    '--sidebar-icon': paletteMix(barra, '#202a25', .70),
    '--sidebar-ok': '#2f6b46',
    '--sidebar-active-bg': paletteMix(barra, accent, .20),
    '--sidebar-active-ink': paletteMix(accent, '#000000', .18),
    '--sidebar-chip-bg': paletteMix(barra, '#ffffff', .35),
    '--sidebar-chip-ink': paletteMix(accent, '#000000', .18)
  };
}
function paletteCssVars(paleta, mode) {
  const [barra, selecao, realce, topo, fundo, blocos] = paleta.colors;
  const accent = paletteAccent(barra);
  if (mode === 'dark') {
    const accentLuz = paletteAccentLight(barra);
    const hslBarra = paletteToHsl(barra);
    const sidebarBg = paletteDark(barra, .05);
    const cartao = paletteDark(barra, .13);
    const vars = {
      '--paper': paletteDark(barra, .08),
      '--paper-deep': paletteDark(barra, .055),
      '--paper-soft': paletteDark(barra, .105),
      '--card': cartao,
      '--card-strong': paletteDark(barra, .145),
      '--ink': '#f1ecdf',
      '--ink-soft': '#d6d0c2',
      '--muted': '#a4aa9f',
      '--muted-2': '#8a9287',
      '--line': paletteDark(barra, .22),
      '--line-strong': paletteDark(barra, .30),
      '--green': accentLuz,
      '--green-deep': paletteHsl(hslBarra.h, Math.min(.55, Math.max(.18, hslBarra.s)), .80),
      '--green-soft': paletteMix(cartao, accent, .18),
      '--sage': paletteHsl(hslBarra.h, .22, .72),
      '--sage-soft': paletteMix(cartao, accent, .12),
      '--sidebar-bg': sidebarBg,
      '--focus': `0 0 0 3px ${paletteRgba(accentLuz, .22)}`
    };
    return Object.assign(vars, paletteSidebarVars(sidebarBg, accent));
  }
  const ink = paletteMix('#202a25', barra, .08);
  const cartao = paletteMix(blocos, '#ffffff', .45);
  const vars = {
    '--paper': fundo,
    '--paper-deep': realce,
    '--paper-soft': topo,
    '--card': cartao,
    '--card-strong': paletteMix(blocos, '#ffffff', .22),
    '--ink': ink,
    '--ink-soft': paletteMix(ink, fundo, .28),
    '--muted': paletteMix(ink, fundo, .40),
    '--muted-2': paletteMix(ink, fundo, .45),
    '--line': paletteMix(fundo, ink, .13),
    '--line-strong': paletteMix(fundo, ink, .24),
    '--green': accent,
    '--green-deep': paletteMix(accent, '#000000', .18),
    '--green-soft': paletteMix(selecao, '#ffffff', .12),
    '--sage': paletteMix(accent, ink, .22),
    '--sage-soft': realce,
    '--sidebar-bg': barra,
    '--focus': `0 0 0 3px ${paletteRgba(accent, .18)}`
  };
  return Object.assign(vars, paletteSidebarVars(barra, accent));
}
function activePalette(id) {
  return PALETTES.find(item => item.id === id) || PALETTES[0];
}
function paletteApplyToDocument(id, mode) {
  const paleta = activePalette(id);
  const vars = paletteCssVars(paleta, mode === 'dark' ? 'dark' : 'light');
  const root = document.documentElement;
  Object.keys(vars).forEach(key => root.style.setProperty(key, vars[key]));
  root.dataset.palette = paleta.id;
  root.style.setProperty('--sidebar-doodles', doodleWallpaper(paleta.id));
  return paleta;
}
function palettePickerHtml(selecionada, options = {}) {
  const acao = options.action || 'palette-set';
  return `<div class="palette-grid ${options.compact ? 'is-compact' : ''}">
    ${PALETTES.map(paleta => `<button class="palette-card ${paleta.id === selecionada ? 'is-active' : ''}" data-action="${acao}" data-palette="${paleta.id}" type="button" title="${esc(paleta.label)} — ${esc(paleta.tag)}">
      <span class="palette-bar" aria-hidden="true">${paleta.colors.map(cor => `<i style="background:${cor}"></i>`).join('')}</span>
      <span class="palette-card-copy"><strong>${esc(paleta.label)}</strong><small>${esc(paleta.tag)}</small></span>
    </button>`).join('')}
  </div>`;
}

/* [barra lateral, seleção, realce, topo, fundo, blocos] */
const PALETTES = [
  { id: 'verde', label: 'Brotinho', tag: 'Verde sereno', doodleStyle: 'verde', colors: ['#10372B', '#E4ECE2', '#EFE7D8', '#FAF4EA', '#F6F1E6', '#FFFDF8'] },
  { id: 'azul', label: 'Soneca', tag: 'Azul profundo', doodleStyle: 'azul', colors: ['#16303A', '#E2EDF0', '#EFE7D8', '#FAF4EA', '#F6F1E6', '#FFFDF8'] },
  { id: 'ameixa', label: 'Sussurro', tag: 'Ameixa suave', doodleStyle: 'ameixa', colors: ['#2F2740', '#ECE8F4', '#EFE7D8', '#FAF4EA', '#F6F1E6', '#FFFDF8'] },
  { id: 'lavanda', label: 'Lavanda calma', tag: 'Lilás claro', doodleStyle: 'ameixa', colors: ['#E5DCED', '#FCF9FD', '#F3EFF7', '#FAF7FC', '#F3EEF6', '#D9CCE2'] },
  { id: 'brisa', label: 'Brisa azul', tag: 'Azul claro', doodleStyle: 'azul', colors: ['#D9E9EE', '#F9FDFE', '#EEF5F7', '#F7FCFD', '#ECF4F6', '#C8E0E7'] },
  { id: 'mel', label: 'Mel da manhã', tag: 'Dourado suave', doodleStyle: 'amarelo', colors: ['#F3E1B8', '#FFFAF0', '#FAF1DF', '#FFFAEF', '#FFF4DC', '#F2D69F'] },
  { id: 'pessego', label: 'Pêssego sereno', tag: 'Pêssego claro', doodleStyle: 'rosa', colors: ['#F2DED7', '#FFFAF7', '#F9F0ED', '#FFF7F2', '#FFF3EC', '#EFD3CA'] },
  { id: 'folha', label: 'Folha de cuidado', tag: 'Areia e verde', doodleStyle: 'terracota', colors: ['#E9DDCE', '#FCF8F1', '#F5F0E9', '#FAF5ED', '#F4EDE2', '#E6D7C5'] },
  { id: 'alecrim', label: 'Alecrim claro', tag: 'Verde claro', doodleStyle: 'verde', colors: ['#E2EAD9', '#FBFCF4', '#F2F6EE', '#F6F8EE', '#ECEFE4', '#DBE6CF'] },
  { id: 'ametista', label: 'Ametista & Mel', tag: 'Roxo + amarelo', doodleStyle: 'ameixa', colors: ['#322449', '#F6E6BD', '#F4EEDB', '#FCF8EE', '#F7F2E4', '#FFFDF7'] },
  { id: 'lavanda-girassol', label: 'Lavanda & Girassol', tag: 'Lilás + amarelo', doodleStyle: 'amarelo', colors: ['#E8DDF5', '#FFF7DC', '#F6EED6', '#FCF8EC', '#F8F3E6', '#EFE3FA'] },
  { id: 'bosque', label: 'Bosque & Terracota', tag: 'Verde + terracota', doodleStyle: 'terracota', colors: ['#1A3A32', '#F7DFD6', '#F2E7E0', '#FAF4F0', '#F5EDE7', '#FFFBF8'] },
  { id: 'hortela', label: 'Hortelã & Framboesa', tag: 'Verde + rosa', doodleStyle: 'rosa', colors: ['#DCEEE6', '#FCE6EE', '#F5E8ED', '#FBF4F7', '#F6EDF1', '#E6F2EC'] },
  { id: 'figo', label: 'Figo & Pistache', tag: 'Ameixa + pistache', doodleStyle: 'ameixa', colors: ['#442338', '#E2F0DF', '#EAEFE3', '#F5F9F2', '#EFF4EA', '#FCFDF9'] },
  { id: 'oceano', label: 'Oceano & Damasco', tag: 'Azul + damasco', doodleStyle: 'azul', colors: ['#183446', '#FBE5D4', '#F4EAE0', '#FCF6F0', '#F7EFE6', '#FFFBF7'] },
  { id: 'ceu', label: 'Céu & Pêssego', tag: 'Azul + pêssego', doodleStyle: 'azul', colors: ['#DCEBF5', '#FDE8DE', '#F5ECE6', '#FCF6F2', '#F7F0EB', '#E5F0F7'] },
  { id: 'turquesa', label: 'Turquesa & Coral', tag: 'Petróleo + coral', doodleStyle: 'azul', colors: ['#143B42', '#FDE2DC', '#F4E9E4', '#FCF6F3', '#F7EFEA', '#FFFBF9'] },
  { id: 'uva', label: 'Uva & Sálvia', tag: 'Roxo + sálvia', doodleStyle: 'ameixa', colors: ['#3A2542', '#E3EDE4', '#EAEFE7', '#F5F9F4', '#EFF4EE', '#FCFDFB'] },
  { id: 'salvia', label: 'Sálvia & Orquídea', tag: 'Verde + lilás', doodleStyle: 'verde', colors: ['#DCE8DD', '#F5E6F7', '#EFE7F2', '#F9F4FA', '#F4EEF5', '#E4EFE5'] }
];

/* Papel de parede da barra lateral: desenhos simples espalhados, um conjunto
   por paleta. Ficam atrás do menu, bem apagados, para não atrapalhar a
   leitura e manter o contraste dos textos. */
const DOODLE_SHAPES = {
  verde: [
    '<path d="M30 50c0-14 10-24 24-26-1 15-10 24-24 26Z"/><path d="M30 50c8-2 14-7 18-14"/>',
    '<path d="M96 34c6-8 18-8 24 0-6 8-18 8-24 0Z"/><path d="M108 34v14"/>',
    '<path d="M52 96c-6 6-6 14 0 20 6-6 6-14 0-20Z"/>',
    '<path d="M150 100c-8 0-14 6-14 14s6 14 14 14 14-6 14-14-6-14-14-14Z"/><path d="M150 114v20"/>',
    '<path d="M200 42c8 2 12 10 9 18"/><path d="M209 60c-8 2-16-2-18-10"/>'
  ],
  terracota: [
    '<circle cx="42" cy="44" r="10"/><path d="M42 20v8M42 60v8M18 44h8M58 44h8M25 27l6 6M53 55l6 6M59 27l-6 6M31 55l-6 6"/>',
    '<path d="M100 70V50l18-14 18 14v20Z"/><path d="M112 70V58h12v12"/>',
    '<path d="M168 40c0 16 10 26 22 26s22-10 22-26"/><path d="M190 66v18"/>',
    '<path d="M44 108c8-12 20-12 28 0-8 12-20 12-28 0Z"/><path d="M58 108v22"/>',
    '<path d="M200 112h26M200 122h26M200 132h18"/>'
  ],
  azul: [
    '<path d="M28 44c4-8 16-8 20 0 6-2 12 2 12 8H16c0-6 6-10 12-8Z"/>',
    '<path d="M84 120c8-8 16-8 24 0 8-8 16-8 24 0"/><path d="M84 132c8-8 16-8 24 0 8-8 16-8 24 0"/>',
    '<path d="M168 40c10 0 14 8 14 16 0 8-8 14-16 12l-6 8-2-10c-4-2-6-6-6-10 0-8 6-16 16-16Z"/><circle cx="176" cy="50" r="2"/>',
    '<path d="M44 100c-8 0-14 6-14 14s6 14 14 14 14-6 14-14-6-14-14-14Z"/><path d="M44 114v20"/>',
    '<path d="M198 108c10 4 14 12 12 22-12 0-20-8-20-18"/>'
  ],
  ameixa: [
    '<path d="M40 24l4 10 10 4-10 4-4 10-4-10-10-4 10-4Z"/>',
    '<path d="M104 100l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z"/>',
    '<path d="M104 34a14 14 0 1 1 0 28 14 14 0 0 1 0-28Z"/><path d="M118 34a14 14 0 0 0 0 28 14 14 0 0 0 0-28Z"/>',
    '<path d="M170 110c-8 0-14 6-14 14s6 14 14 14 14-6 14-14-6-14-14-14Z"/><path d="M170 122c4-4 8-4 12 0"/>',
    '<path d="M206 40l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z"/>'
  ],
  laranja: [
    '<circle cx="44" cy="44" r="14"/><path d="M44 20v10M44 58v10M20 44h10M58 44h10M27 27l7 7M54 54l7 7M61 27l-7 7M34 54l-7 7"/>',
    '<path d="M100 100a18 18 0 0 1 36 0Z"/><path d="M118 100V84"/>',
    '<path d="M100 40c0-10 8-18 18-18s18 8 18 18-8 18-18 18-18-8-18-18Z"/><path d="M118 22v36M100 40h36"/>',
    '<path d="M180 110c10-6 20-2 24 8-8 8-20 8-28 0"/>',
    '<path d="M208 40l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z"/>'
  ],
  rosa: [
    '<path d="M40 40c0-8 10-12 16-6 6-6 16-2 16 6 0 10-16 20-16 20S40 50 40 40Z"/>',
    '<path d="M108 104c-6 0-10 4-10 10s4 10 10 10 10-4 10-10-4-10-10-10Z"/><circle cx="108" cy="114" r="3"/>',
    '<path d="M108 30c-6 6-6 14 0 20 6-6 6-14 0-20Z"/><path d="M108 50c-8-4-16 0-18 8 8 4 16 0 18-8Z"/><path d="M108 50c8-4 16 0 18 8-8 4-16 0-18-8Z"/>',
    '<path d="M170 40c-8 0-14 6-14 14s6 14 14 14 14-6 14-14-6-14-14-14Z"/><path d="M170 54v14"/>',
    '<path d="M208 108l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z"/>'
  ],
  amarelo: [
    '<circle cx="42" cy="42" r="12"/><path d="M42 18v10M42 56v10M18 42h10M56 42h10M25 25l7 7M52 52l7 7M59 25l-7 7M32 52l-7 7"/>',
    '<path d="M104 32l4 10 10 4-10 4-4 10-4-10-10-4 10-4Z"/>',
    '<path d="M168 40c-6 0-10 4-10 10 0 8 10 14 10 14s10-6 10-14c0-6-4-10-10-10Z"/><path d="M168 64v14"/>',
    '<path d="M40 104c8-10 22-10 30 0-8 10-22 10-30 0Z"/><path d="M55 104v20"/>',
    '<path d="M200 108h28M200 118h28M200 128h20"/>'
  ],
  vermelho: [
    '<path d="M40 38c0-8 10-12 16-6 6-6 16-2 16 6 0 10-16 20-16 20S40 48 40 38Z"/>',
    '<path d="M108 30v32M92 46h32"/>',
    '<path d="M108 108c-8 0-14 6-14 14s6 14 14 14 14-6 14-14-6-14-14-14Z"/><path d="M108 108c0-8 4-12 10-14"/>',
    '<path d="M170 40c-8 0-14 6-14 14s6 14 14 14 14-6 14-14-6-14-14-14Z"/><path d="M170 54v14"/>',
    '<path d="M208 108l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z"/>'
  ]
};

function doodleWallpaper(paletteId) {
  const paleta = PALETTES.find(item => item.id === paletteId) || PALETTES[0];
  const id = DOODLE_SHAPES[paleta.doodleStyle] ? paleta.doodleStyle : 'verde';
  const cor = typeof paletteDoodleColor === 'function' ? paletteDoodleColor(paleta) : '#9fc9ad';
  const formas = DOODLE_SHAPES[id].join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160" width="240" height="160">
    <g fill="none" stroke="${cor}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" opacity=".2">${formas}</g>
  </svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/* ---------- Regras de período (Agenda, SissOnline e Consultas) ----------
   Tudo o que antes ficava escondido em números fixos agora é lido daqui.
   Os limites de segurança evitam janelas gigantes por engano. */
const PERIOD_RULE_DEFAULTS = {
  'siss-history-months-before': 12,
  'siss-history-months-after': 1,
  'siss-active-days-before': 30,
  'siss-active-days-after': 30,
  'consultas-months': 12
};
function periodRuleNumber(key) {
  const raw = state && state.settings ? state.settings[key] : undefined;
  const fallback = PERIOD_RULE_DEFAULTS[key];
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}
/* Converte meses em dias de calendário, para que "12 meses" caia exatamente
   no mesmo dia um ano atrás (e "1 mês" no mesmo dia um mês à frente),
   sem depender de uma média de 30,44 dias. */
function monthsToDays(months, direction) {
  const base = new Date();
  base.setHours(12, 0, 0, 0);
  const alvo = new Date(base.getTime());
  alvo.setMonth(alvo.getMonth() + direction * months);
  return Math.max(0, Math.round(Math.abs(alvo - base) / 86400000));
}
function sissHistoryDaysBefore() { return monthsToDays(periodRuleNumber('siss-history-months-before'), -1); }
function sissHistoryDaysAfter() { return monthsToDays(periodRuleNumber('siss-history-months-after'), 1); }
function sissActiveDaysBefore() { return Math.round(periodRuleNumber('siss-active-days-before')); }
function sissActiveDaysAfter() { return Math.round(periodRuleNumber('siss-active-days-after')); }
function consultasMonthsWindow() { return Math.max(1, Math.round(periodRuleNumber('consultas-months'))); }
function consultasWindowStart(today) {
  const base = today ? new Date(`${today}T12:00:00`) : new Date();
  base.setMonth(base.getMonth() - consultasMonthsWindow());
  const pad = n => String(n).padStart(2, '0');
  return `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}`;
}

/* Nome do agente no envio: o Perfil é a fonte única. O valor antigo salvo
   em Integrações fica só como reserva para bases sem perfil. */
function sissAgentFullName() {
  const me = typeof currentProfessional === 'function' ? currentProfessional() : null;
  const perfil = me ? String(me.name || '').trim() : '';
  const salvo = state && state.integrations && state.integrations.sissauto
    ? String(state.integrations.sissauto.agente || '').trim()
    : '';
  return perfil || salvo;
}

const REPORT_CATEGORIES = ['Cuidado', 'Cadastros', 'Visitas', 'Comunicação', 'Gestão'];

/* Registro e histórico começam vazios: só entra o que o usuário fizer
   neste computador. Nada de ações, nomes ou importações inventadas. */
const ACTION_LOG = [];

const IMPORTS = [];

/* Coleções preenchidas pelos arquivos de dados */
const PATIENTS = [];
const EVENTS = [];
const VISITS = [];
const GROUPS = [];
const CAMPAIGNS = [];
const TEMPLATES = [];
const RULES = [];
const THREADS = [];
const REPORTS = [];
