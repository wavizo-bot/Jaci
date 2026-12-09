'use strict';

/* ============================================================
   Agenda real do SissOnline — armazenamento local
   ============================================================
   Guarda os compromissos importados (inclusive o histórico de 2 anos)
   em IndexedDB, fora do Git, do docs/app e do MSIX. A interface usa
   SISS_AGENDA_STORED quando ele existe; sem importação real, cai na
   prévia local que veio junto com o programa.
   ============================================================ */

let SISS_AGENDA_STORED = [];
/* Cache da prévia + importado já juntos. */
let SISS_EVENTS_MERGED = null;
const SISS_EVENTS_DB = 'jaci-siss-agenda';
const SISS_EVENTS_STORE = 'events';

/* Demanda espontânea não é agendada, então não existe na agenda do SISS.
   Ela entra na agenda só perto do dia em que aconteceu: o dia corrente
   mostra quem foi atendido sem horário marcado. O histórico completo
   continua na página Consultas. */
const SISS_ESPONTANEA_DIAS = 30;

function sissIsoLocal(data) {
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`;
}

/* Atendimentos que ainda não estavam na agenda — a demanda espontânea do
   AT0056 e a ficha do AT0008 — entram no calendário só nos últimos 30
   dias. Serve também de critério para mostrar o profissional na Agenda. */
function sissEventosEspontaneos() {
  if (typeof SISS_ATENDIMENTOS_STORED === 'undefined' || !SISS_ATENDIMENTOS_STORED.length) return [];
  const hoje = new Date();
  const inicio = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - SISS_ESPONTANEA_DIAS);
  const de = sissIsoLocal(inicio);
  const ate = sissIsoLocal(hoje);
  const vistos = new Set();
  return SISS_ATENDIMENTOS_STORED
    .filter(item => item && (item.tipo === 'espontanea' || item.fonte === 'AT0008') && item.date >= de && item.date <= ate)
    .filter(item => {
      /* O mesmo atendimento pode vir do AT0019 e da ficha AT0008. */
      const dia = `${item.date}|${normalize(item.professional)}`;
      const chave = item.cadastro
        ? `${dia}|n:${String(item.cadastro).replace(/\D/g, '')}`
        : item.cns
          ? `${dia}|s:${String(item.cns).replace(/\D/g, '')}`
          : `${dia}|u:${normalize(item.patient)}`;
      if (vistos.has(chave)) return false;
      vistos.add(chave);
      return true;
    })
    .map(item => {
      /* A hora do AT0056 vem com segundos: a agenda usa HH:MM. */
      const hora = String(item.start || '').match(/^(\d{1,2}):(\d{2})/);
      return {
        id: `siss-esp-${item.id || `${item.date}-${item.professional}-${item.patient}`}`,
        date: item.date,
        start: hora ? `${String(hora[1]).padStart(2, '0')}:${hora[2]}` : '',
        end: '',
        type: 'consulta',
        title: item.patient || '',
        patientId: null,
        professional: item.professional || '',
        place: 'SissOnline',
        status: 'realizado',
        siss: true,
        atendimento: true,
        espontanea: item.tipo === 'espontanea',
        cadastro: item.cadastro || '',
        cns: item.cns || '',
        cpf: item.cpf || ''
      };
    });
}

function sissEventsInvalidate() {
  SISS_EVENTS_MERGED = null;
}

/* A chave é o compromisso em si (data+hora+profissional+paciente), não o id:
   a mesma consulta pode vir da prévia e de uma importação com ids diferentes. */
function sissEventsKey(event) {
  if (!event) return '';
  return [event.date || '', event.start || '', event.professional || '', event.title || ''].join('|');
}

/* A prévia do relatório do PEC e o que foi importado são a mesma agenda em
   recortes diferentes. Somar (em vez de trocar) evita que uma importação
   parcial esconda os compromissos que já estavam no computador. */
function sissAgendaEvents() {
  if (SISS_EVENTS_MERGED) return SISS_EVENTS_MERGED;
  const preview = typeof SISS_AGENDA_EVENTS !== 'undefined' && Array.isArray(SISS_AGENDA_EVENTS)
    ? SISS_AGENDA_EVENTS
    : [];
  const map = new Map();
  preview.forEach(event => map.set(sissEventsKey(event), event));
  SISS_AGENDA_STORED.forEach(event => map.set(sissEventsKey(event), event));
  /* Agendamento do mesmo dia e profissional já conta a consulta: não
     duplica quando o atendimento também aparece como demanda espontânea.
     Cadastro e CNS são mais seguros que o nome, que pode variar. */
  const chaves = new Set();
  [...map.values()].forEach(event => {
    const dia = `${event.date || ''}|${normalize(event.professional)}`;
    chaves.add(`${dia}|n:${String(event.cadastro || '').replace(/\D/g, '')}`);
    chaves.add(`${dia}|s:${String(event.cns || '').replace(/\D/g, '')}`);
    chaves.add(`${dia}|u:${normalize(event.title)}`);
  });
  sissEventosEspontaneos().forEach(event => {
    const dia = `${event.date}|${normalize(event.professional)}`;
    const cadastro = String(event.cadastro || '').replace(/\D/g, '');
    const cns = String(event.cns || '').replace(/\D/g, '');
    const nome = normalize(event.title);
    if ((cadastro && chaves.has(`${dia}|n:${cadastro}`)) ||
        (cns && chaves.has(`${dia}|s:${cns}`)) ||
        (nome && chaves.has(`${dia}|u:${nome}`))) return;
    map.set(event.id, event);
    chaves.add(`${dia}|u:${nome}`);
  });
  SISS_EVENTS_MERGED = [...map.values()].sort((a, b) =>
    String((a.date || '') + (a.start || '')).localeCompare(String((b.date || '') + (b.start || ''))));
  return SISS_EVENTS_MERGED;
}
function sissAgendaHasEvents() {
  return sissAgendaEvents().length > 0;
}

function sissEventsOpen() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponível'));
      return;
    }
    const request = indexedDB.open(SISS_EVENTS_DB, 3);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(SISS_EVENTS_STORE)) db.createObjectStore(SISS_EVENTS_STORE);
      /* O mesmo banco guarda os atendimentos e o catálogo de diagnósticos.
         Criar as três lojas em qualquer abertura evita uma versão sem elas. */
      if (!db.objectStoreNames.contains('atendimentos')) db.createObjectStore('atendimentos');
      if (!db.objectStoreNames.contains('diagnosticos')) db.createObjectStore('diagnosticos');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Falha ao abrir a agenda local'));
  });
}

async function sissStoreLoad() {
  try {
    const db = await sissEventsOpen();
    const list = await new Promise((resolve, reject) => {
      const store = db.transaction(SISS_EVENTS_STORE, 'readonly').objectStore(SISS_EVENTS_STORE);
      const request = store.get('all');
      request.onsuccess = () => resolve(Array.isArray(request.result) ? request.result : []);
      request.onerror = () => reject(request.error);
    });
    db.close();
    if (list.length) { SISS_AGENDA_STORED = list; SISS_EVENTS_MERGED = null; }
    return list;
  } catch (error) {
    return [];
  }
}

/* Junta o que já estava guardado com o período recém-importado, sem apagar
   meses anteriores. A chave é o id do evento (ou data+hora+profissional). */
async function sissStoreMerge(events) {
  const incoming = Array.isArray(events) ? events.filter(Boolean) : [];
  if (!incoming.length) return SISS_AGENDA_STORED;
  const byKey = new Map(SISS_AGENDA_STORED.map(event => [sissEventsKey(event), event]));
  incoming.forEach(event => byKey.set(sissEventsKey(event), event));
  SISS_AGENDA_STORED = [...byKey.values()].sort((a, b) =>
    String((a.date || '') + (a.start || '')).localeCompare(String((b.date || '') + (b.start || ''))));
  SISS_EVENTS_MERGED = null;
  try {
    const db = await sissEventsOpen();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(SISS_EVENTS_STORE, 'readwrite');
      tx.objectStore(SISS_EVENTS_STORE).put(SISS_AGENDA_STORED, 'all');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (error) {
    /* Fica só na memória desta sessão; a interface continua funcionando. */
  }
  return SISS_AGENDA_STORED;
}

async function sissStoreClear() {
  SISS_AGENDA_STORED = [];
  SISS_EVENTS_MERGED = null;
  try {
    const db = await sissEventsOpen();
    await new Promise(resolve => {
      const tx = db.transaction(SISS_EVENTS_STORE, 'readwrite');
      tx.objectStore(SISS_EVENTS_STORE).delete('all');
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch (error) {
    /* sem banco local: nada a apagar */
  }
}

function sissStoreStats() {
  const events = sissAgendaEvents();
  const dates = events.map(event => event.date).filter(Boolean).sort();
  return {
    events: events.length,
    stored: SISS_AGENDA_STORED.length,
    from: dates[0] || '',
    to: dates[dates.length - 1] || '',
    professionals: new Set(events.map(event => event.professional).filter(Boolean)).size
  };
}


/* Horarios livres da agenda do SISS.
   O relatorio de agendas (AG0042) traz as vagas em aberto por profissional e
   horario. Enquanto esse relatorio nao foi importado, a lista fica vazia e a
   agenda do dia nao inventa nenhum horario livre. */
function sissAgendaSlots(date) {
  try {
    const mapa = state && state.settings ? state.settings.sissSlots : null;
    if (!mapa || !date) return [];
    const lista = mapa[date];
    return Array.isArray(lista) ? lista.filter(item => item && item.start && !item.blocked) : [];
  } catch (error) {
    return [];
  }
}

/* Bloqueios que o relatorio de agendas trouxe (impedimento, manutencao):
   entram na barra de capacidade como "com impedimento", nunca como vaga. */
function sissAgendaImpediments(date) {
  try {
    const mapa = state && state.settings ? state.settings.sissSlots : null;
    if (!mapa || !date) return [];
    const lista = mapa[date];
    return Array.isArray(lista) ? lista.filter(item => item && item.start && item.blocked) : [];
  } catch (error) {
    return [];
  }
}

