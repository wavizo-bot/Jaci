'use strict';

/* ============================================================
   Componentes e telas: Hoje + Agenda
   ============================================================ */

const AVATAR_TONES = ['avatar-green', 'avatar-clay', 'avatar-amber', 'avatar-blue', 'avatar-purple', 'avatar-sage'];

function hashString(value) {
  let hash = 0;
  for (let i = 0; i < String(value).length; i += 1) {
    hash = (hash * 31 + String(value).charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}
function avatar(name, extra = '') {
  const tone = AVATAR_TONES[hashString(name) % AVATAR_TONES.length];
  const letras = initials(name);
  const tamanho = String(letras).length <= 1 ? ' avatar-single' : '';
  return `<span class="avatar ${tone}${tamanho} ${extra}" aria-hidden="true">${esc(letras)}</span>`;
}
/* Nos resultados e listas, o avatar mostra a área do território: a letra é a
   área e o fundo é a cor dela. Sem território, cai nas iniciais da pessoa. */
function areaColor(area) {
  if (!area || typeof TERRITORY === 'undefined' || !TERRITORY.length) return '';
  const row = TERRITORY.find(item => item.area === area);
  return row ? row.colorHex : '';
}
function areaAvatarFor(area, color, extra = '') {
  if (!area) return '';
  const hex = color || areaColor(area) || '#617787';
  const text = typeof territoryTextColor === 'function' ? territoryTextColor(hex) : '#ffffff';
  return `<span class="avatar avatar-area avatar-single ${extra}" style="background:${esc(hex)};color:${esc(text)}" title="Área ${esc(area)}" aria-hidden="true">${esc(String(area).trim().charAt(0).toUpperCase())}</span>`;
}
function areaAvatar(patient, extra = '') {
  if (!patient || typeof patientTerritory !== 'function') return avatar(patient ? patient.name : '', extra);
  const match = patientTerritory(patient);
  if (!match || !match.area) return avatar(patient.name, extra);
  return areaAvatarFor(match.area, match.color, extra);
}
function tag(label, tone = 'gray') {
  return `<span class="tag tag-${tone}">${esc(label)}</span>`;
}
let patientIndexMap = new Map();
let patientIndexLength = -1;
function rebuildPatientIndex() {
  patientIndexMap = new Map(PATIENTS.map(patient => [patient.id, patient]));
  patientIndexLength = PATIENTS.length;
}
function patientById(id) {
  if (patientIndexLength !== PATIENTS.length) rebuildPatientIndex();
  return patientIndexMap.get(id) || null;
}
function groupById(id) {
  return GROUPS.find(g => g.id === id) || null;
}
function threadById(id) {
  return THREADS.find(t => t.id === id) || null;
}
function pageHeader({ eyebrow = '', title, description = '', actions = '' }) {
  return `<header class="page-header">
    <div class="page-header-copy">
      ${eyebrow ? `<div class="eyebrow">${eyebrow}</div>` : ''}
      <h1 class="page-title">${title}</h1>
      ${description ? `<p class="page-description">${description}</p>` : ''}
    </div>
    ${actions ? `<div class="page-actions">${actions}</div>` : ''}
  </header>`;
}
function statCard(iconName, value, label, tone = '') {
  return `<div class="stat">
    <span class="stat-icon ${tone}">${icon(iconName)}</span>
    <span class="stat-copy"><span class="stat-value">${value}</span><span class="stat-label">${label}</span></span>
  </div>`;
}
function emptyState(iconName, title, text, action = '') {
  return `<div class="empty-state">
    <div class="empty-icon">${icon(iconName)}</div>
    <h3>${title}</h3>
    <p>${text}</p>
    ${action ? `<div style="margin-top:.9rem">${action}</div>` : ''}
  </div>`;
}
function progressBar(value, tone = '') {
  return `<div class="progress"><span class="progress-bar ${tone}" style="width:${Math.max(0, Math.min(100, value))}%"></span></div>`;
}
function eventPerson(event) {
  if (event.patientId) {
    const patient = patientById(event.patientId);
    return patient ? patient.name : event.title;
  }
  return event.title;
}
function eventSubtitle(event) {
  return `${EVENT_META[event.type].label} • ${event.professional}`;
}
function toneVar(tone) {
  return `var(--${tone})`;
}
function sortEvents(list) {
  return [...list].sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`));
}

/* ============================================================
   HOJE
   ============================================================ */

/* Hoje com a base real: nada de nomes ou endereços inventados. As listas saem
   dos 16.000 cadastros do SISS local e das visitas reais do dia. */
function renderHojeReal() {
  const meta = LARGE_BASE_META;
  const total = PATIENTS.length;
  const incomplete = Number(meta.incompletos || 0);
  const noAddress = Number(meta.semEndereco || 0);
  const completePct = total ? Math.round(((total - incomplete) / total) * 100) : 0;
  const todayVisits = typeof dayVisits === 'function' ? dayVisits(TODAY) : [];
  const addressGroups = typeof visitAddressGroups === 'function' ? visitAddressGroups(todayVisits) : [];
  const pendingGroups = addressGroups.filter(group => addressOutcome(group) === 'pendente');
  const markedGroups = addressGroups.filter(group => ['realizada', 'nao'].includes(addressOutcome(group)));
  const chosenGestantes = typeof careGroupPatients === 'function' ? careGroupPatients('gestante') : null;
  const chosenBebes = typeof careGroupPatients === 'function' ? careGroupPatients('crianca') : null;
  const chosenDomiciliados = typeof careGroupPatients === 'function' ? careGroupPatients('domicilio') : null;
  const gestantes = (chosenGestantes || PATIENTS.filter(patient => (patient.conditions || []).includes('gestante'))).length;
  const bebes = (chosenBebes || PATIENTS.filter(patient => (patient.conditions || []).includes('infantil'))).length;
  const domiciliados = (chosenDomiciliados || PATIENTS.filter(patient => (patient.conditions || []).includes('domiciliado'))).length;
  const sissEvents = sissAgendaEvents().filter(event =>
    event.date === TODAY && agendaProfessionalMatches(event.professional));
  const area = typeof currentProfessional === 'function' && currentProfessional()
    ? String(currentProfessional().team || '').trim()
    : '';
  const meName = typeof currentProfessional === 'function' && currentProfessional()
    ? String(currentProfessional().name || '').trim().split(/\s+/)[0]
    : '';
  const areaText = area ? `Área ${area}` : 'Toda a unidade';
  const areaScope = area ? 'na área de visita' : 'na unidade';
  const lastPatient = state.patientId ? patientById(state.patientId) : null;
  const pending = pendingGroups.length + (noAddress ? 1 : 0) + (incomplete ? 1 : 0);

  return `<div class="page">
    ${pageHeader({
      eyebrow: fmtDateLong(TODAY),
      title: meName ? `Bom dia, ${esc(meName)}.` : 'Bom dia.',
      description: `${esc(areaText)} • ${addressGroups.length.toLocaleString('pt-BR')} endereços reais ${esc(areaScope)} e ${markedGroups.length.toLocaleString('pt-BR')} já marcados hoje. Tudo sai da base do SISS que está neste computador.`
    })}

    <div class="stat-row">
      ${statCard('alert-triangle', pending.toLocaleString('pt-BR'), 'pendências reais no território', 'clay')}
      ${statCard('map-pin', addressGroups.length.toLocaleString('pt-BR'), 'endereços na área', '')}
      ${statCard('user', incomplete.toLocaleString('pt-BR'), 'cadastros incompletos', 'amber')}
      ${statCard('home', noAddress.toLocaleString('pt-BR'), 'sem endereço no cadastro', 'blue')}
    </div>

    <div class="today-grid">
      <div class="stack">
        <section class="card priority-card">
          <div class="card-head">
            <div>
              <h2>Para resolver hoje</h2>
              <p>Tirado da base real: endereços do dia, pendências de cadastro e listas de cuidado.</p>
            </div>
            ${tag(`${pending.toLocaleString('pt-BR')} pendências`, 'clay')}
          </div>
          <div class="priority-list">
            <article class="priority-item is-urgent">
              <span class="priority-icon">${icon('map-pin')}</span>
              <div class="priority-copy">
                <h3>${pendingGroups.length.toLocaleString('pt-BR')} endereços sem marcação</h3>
                <p>Casas reais ${area ? `da área ${esc(area)}` : 'da unidade'} que ainda não foram marcadas como realizadas ou não realizadas neste dia.</p>
                <div class="priority-meta">
                  ${tag('Visitas', 'green')}
                  ${tag('Hoje', 'gray')}
                  ${tag(`${addressGroups.length} endereços`, 'gray')}
                </div>
              </div>
              <div class="priority-action">
                <button class="btn btn-secondary btn-sm" data-nav="visitas" type="button">Ver visitas ${icon('arrow-right')}</button>
              </div>
            </article>

            <article class="priority-item is-urgent">
              <span class="priority-icon">${icon('alert-triangle')}</span>
              <div class="priority-copy">
                <h3>${noAddress.toLocaleString('pt-BR')} cadastros sem endereço</h3>
                <p>Sem rua e número, a visita domiciliar não chega. A Faxina mostra quem está sem endereço para corrigir na ficha.</p>
                <div class="priority-meta">
                  ${tag('Cadastros', 'amber')}
                  ${tag('Faxina', 'clay')}
                </div>
              </div>
              <div class="priority-action">
                <button class="btn btn-secondary btn-sm" data-nav="relatorios" type="button">Abrir Faxina ${icon('arrow-right')}</button>
              </div>
            </article>

            <article class="priority-item is-warning">
              <span class="priority-icon">${icon('user')}</span>
              <div class="priority-copy">
                <h3>${incomplete.toLocaleString('pt-BR')} cadastros incompletos</h3>
                <p>Faltam CNS, telefone, complemento ou outro campo. A revisão usa a própria base, sem digitar nada de novo.</p>
                <div class="priority-meta">
                  ${tag('Cadastros', 'amber')}
                  ${tag('Revisão', 'gray')}
                </div>
              </div>
              <div class="priority-action">
                <button class="btn btn-secondary btn-sm" data-nav="cadastros" data-filter="incompletos" type="button">Revisar ${icon('arrow-right')}</button>
              </div>
            </article>

            <article class="priority-item is-info">
              <span class="priority-icon">${icon('heart-pulse')}</span>
              <div class="priority-copy">
                <h3>${gestantes} gestantes em acompanhamento</h3>
                <p>Somente quem a equipe escolheu na lista do Caderno de Cuidado da Gestante. Abra para ver quem está na lista e o que falta registrar.</p>
                <div class="priority-meta">
                  ${tag('Gestantes', 'clay')}
                  ${tag('Lista escolhida', 'green')}
                </div>
              </div>
              <div class="priority-action">
                <button class="btn btn-secondary btn-sm" data-group="g1" type="button">Ver lista ${icon('arrow-right')}</button>
              </div>
            </article>

            <article class="priority-item is-info">
              <span class="priority-icon">${icon('baby')}</span>
              <div class="priority-copy">
                <h3>${bebes} bebês em puericultura</h3>
                <p>Somente quem a equipe escolheu na lista do Caderno de Cuidado do Bebê. A lista acompanha crianças menores de 2 anos.</p>
                <div class="priority-meta">
                  ${tag('Bebês', 'clay')}
                  ${tag('Lista escolhida', 'green')}
                </div>
              </div>
              <div class="priority-action">
                <button class="btn btn-secondary btn-sm" data-group="g2" type="button">Ver lista ${icon('arrow-right')}</button>
              </div>
            </article>

            <article class="priority-item is-info">
              <span class="priority-icon">${icon('home')}</span>
              <div class="priority-copy">
                <h3>${domiciliados} pessoas domiciliadas</h3>
                <p>Somente quem a equipe escolheu na lista de Domiciliados. Confira a lista antes de sair para o território.</p>
                <div class="priority-meta">
                  ${tag('Domiciliados', 'blue')}
                  ${tag('Lista escolhida', 'green')}
                </div>
              </div>
              <div class="priority-action">
                <button class="btn btn-secondary btn-sm" data-group="g3" type="button">Ver lista ${icon('arrow-right')}</button>
              </div>
            </article>
          </div>
        </section>

        ${lastPatient ? `<div class="card continue-card">
          ${avatar(lastPatient.name)}
          <div class="continue-copy">
            <strong>Continuar de onde parou</strong>
            <span>Ficha de ${esc(lastPatient.name)} • cadastro ${esc(lastPatient.cadastro)}</span>
          </div>
          <button class="btn btn-secondary btn-sm" data-patient="${esc(lastPatient.id)}" type="button">Abrir ficha ${icon('arrow-right')}</button>
        </div>` : ''}
      </div>

      <aside class="today-rail">
        <section class="rail-card">
          <div class="rail-card-head">
            <div><h2>Consultas reais de hoje</h2><p>${sissEvents.length} ${sissEvents.length === 1 ? 'consulta' : 'consultas'} do SISS</p></div>
            <button class="section-link" data-nav="agenda" type="button">Ver agenda ${icon('arrow-right')}</button>
          </div>
          <div class="rail-card-body">
            ${sissEvents.length ? `<div class="mini-agenda">
              ${sortEvents(sissEvents).slice(0, 4).map(event => `
                <button class="mini-item" data-nav="agenda" type="button">
                  <span class="mini-time">${fmtTime(event.start)}</span>
                  <span class="mini-dot" style="background:${toneVar(sissProfessionalTone(event.professional))}"></span>
                  <span class="mini-copy">
                    <strong>${esc(event.title)}</strong>
                    <span>${esc(event.professional)}</span>
                  </span>
                </button>`).join('')}
            </div>` : `<p class="small muted">A agenda local do SISS não tem consultas para hoje. Abra a Agenda para ver a semana completa.</p>`}
          </div>
        </section>

        <section class="rail-card">
          <div class="rail-card-head"><div><h2>Qualidade dos cadastros</h2><p>Base real do SISS</p></div></div>
          <div class="rail-card-body">
            <div class="quality-meter">
              <div class="quality-top"><strong>${completePct}%</strong><span>${(total - incomplete).toLocaleString('pt-BR')} de ${total.toLocaleString('pt-BR')} completos</span></div>
              ${progressBar(completePct)}
              <div class="quality-legend"><span>${incomplete.toLocaleString('pt-BR')} incompletos</span><span>${noAddress.toLocaleString('pt-BR')} sem endereço</span></div>
              <button class="btn btn-ghost btn-sm btn-block" data-nav="relatorios" type="button">Abrir Faxina de cadastros ${icon('arrow-right')}</button>
            </div>
          </div>
        </section>

        <section class="rail-card tip-card">
          <div class="rail-card-body">
            ${icon('sparkles')}
            <p><strong>Atalho:</strong> use <span class="kbd">Ctrl</span> + <span class="kbd">F</span> para buscar qualquer pessoa, cadastro, CPF, CNS ou ação na base real.</p>
          </div>
        </section>
      </aside>
    </div>
  </div>`;
}
function renderHojeSemBase() {
  return `<div class="page">
    ${pageHeader({
      eyebrow: fmtDateLong(TODAY),
      title: (() => { const me = typeof currentProfessional === 'function' ? currentProfessional() : null; const n = me ? String(me.name || '').trim().split(/\s+/)[0] : ''; return n ? `Bom dia, ${esc(n)}.` : 'Bom dia.'; })(),
      description: 'Este computador ainda não tem a base do SISS. Importe os relatórios uma vez para ver cadastros, agenda e visitas reais — nada é enviado para a internet.',
      actions: `<button class="btn btn-primary" data-action="import-siss-base" type="button">${icon('upload')}Importar base do SISS</button>`
    })}
    <section class="card" style="padding:1.4rem">
      <div class="stack" style="max-width:44rem">
        <div class="row" style="align-items:center;gap:.7rem">
          <span class="record-empty-icon" style="margin:0">${icon('database')}</span>
          <div>
            <h2 style="margin:0;font-size:1.1rem">Comece pela base real da unidade</h2>
            <p class="small muted" style="margin:.2rem 0 0">O Jaci instalado não acompanha dados de pessoas. A base fica neste computador e é usada por todas as telas.</p>
          </div>
        </div>
        <div class="modal-list" style="margin-top:.6rem">
          <div class="modal-list-item">${icon('file-text')}<span><strong>1.</strong> Exporte os relatórios do SISS: Cadastro, Usuário Saúde, Cidadão/equipe e Óbitos.</span></div>
          <div class="modal-list-item">${icon('filter')}<span><strong>2.</strong> Selecione os arquivos .tsv, .txt ou .csv no Jaci. As pessoas são unidas por CNS, CPF e nome + nascimento.</span></div>
          <div class="modal-list-item">${icon('shield')}<span><strong>3.</strong> Confira o resumo e aplique. Depois, para atualizar, use “Atualizar base” em Cadastros.</span></div>
        </div>
        <div class="row" style="gap:.5rem;margin-top:.4rem;flex-wrap:wrap">
          <button class="btn btn-primary" data-action="import-siss-base" type="button">${icon('upload')}Importar base do SISS</button>
          <button class="btn btn-secondary" data-action="siss-capture" type="button">${icon('external')}Como buscar no SISS</button>
        </div>
      </div>
    </section>
  </div>`;
}
function renderHoje() {
  if (state.largeBase && typeof LARGE_BASE_META !== 'undefined' && LARGE_BASE_META.total > 0) return renderHojeReal();
  if (state.largeBase && typeof LARGE_BASE_META !== 'undefined' && LARGE_BASE_META.packaged && !(LARGE_BASE_META.total > 0)) return renderHojeSemBase();
  const todayEvents = sortEvents(EVENTS.filter(e => e.date === TODAY && agendaProfessionalMatches(e.professional)));
  const visitsToday = VISITS.filter(v => v.date === TODAY && v.status === 'pendente');
  const lateVisits = VISITS.filter(v => v.status === 'atrasada');
  const pending = 5;

  return `<div class="page">
    ${pageHeader({
      eyebrow: fmtDateLong(TODAY),
      title: (() => { const me = typeof currentProfessional === 'function' ? currentProfessional() : null; const n = me ? String(me.name || '').trim().split(/\s+/)[0] : ''; return n ? `Bom dia, ${esc(n)}.` : 'Bom dia.'; })(),
      description: `${(() => { const me = typeof currentProfessional === 'function' ? currentProfessional() : null; const area = me ? String(me.team || '').trim() : ''; return area ? `Área ${esc(area)}` : 'Toda a unidade'; })()} tem ${visitsToday.length} visitas e ${pending} pendências para hoje. O trabalho de campo está pronto para uso offline.`
    })}

    <div class="stat-row">
      ${statCard('alert-triangle', pending, 'pendências para hoje', 'clay')}
      ${statCard('map-pin', visitsToday.length, 'visitas domiciliares hoje', '')}
      ${statCard('user', '14', 'cadastros para revisar', 'amber')}
      ${statCard('megaphone', '3', 'avisos agendados', 'blue')}
    </div>

    <div class="today-grid">
      <div class="stack">
        <section class="card priority-card">
          <div class="card-head">
            <div>
              <h2>Para resolver hoje</h2>
              <p>Ordenado pelo impacto no cuidado. Cada item leva direto à ação.</p>
            </div>
            ${tag('5 pendências', 'clay')}
          </div>
          <div class="priority-list">
            <article class="priority-item is-urgent">
              <span class="priority-icon">${icon('alert-triangle')}</span>
              <div class="priority-copy">
                <h3>${lateVisits.length} visitas domiciliares atrasadas</h3>
                <p>José Carlos está sem visita há 3 dias e Raimundo Nonato há 5 dias. Ambos são prioridade 1.</p>
                <div class="priority-meta">
                  ${tag('Visitas', 'green')}
                  ${tag('Prioridade 1', 'clay')}
                  ${tag('2 pessoas', 'gray')}
                </div>
              </div>
              <div class="priority-action">
                <button class="btn btn-secondary btn-sm" data-nav="visitas" type="button">Ver visitas ${icon('arrow-right')}</button>
              </div>
            </article>

            <article class="priority-item is-urgent">
              <span class="priority-icon">${icon('user')}</span>
              <div class="priority-copy">
                <h3>Cadastros com pendência crítica</h3>
                <p>Cleide Rocha está sem CNS, Fernanda Souza sem telefone e Vitor Hugo sem o complemento do endereço.</p>
                <div class="priority-meta">
                  ${tag('Cadastros', 'amber')}
                  ${tag('Faxina', 'clay')}
                  ${tag('14 na fila', 'gray')}
                </div>
              </div>
              <div class="priority-action">
                <button class="btn btn-secondary btn-sm" data-nav="cadastros" data-filter="incompletos" type="button">Revisar ${icon('arrow-right')}</button>
              </div>
            </article>

            <article class="priority-item is-warning">
              <span class="priority-icon">${icon('droplet')}</span>
              <div class="priority-copy">
                <h3>Exame de Maria Aparecida amanhã</h3>
                <p>Coleta no Laboratório Municipal às 08h00, em jejum. O lembrete por WhatsApp já foi confirmado.</p>
                <div class="priority-meta">
                  ${tag('Exame', 'amber')}
                  ${tag('25/11', 'gray')}
                  ${tag('Maria Aparecida', 'green')}
                </div>
              </div>
              <div class="priority-action">
                <button class="btn btn-secondary btn-sm" data-patient="p1" type="button">Abrir ficha ${icon('arrow-right')}</button>
              </div>
            </article>

            <article class="priority-item is-warning">
              <span class="priority-icon">${icon('calendar')}</span>
              <div class="priority-copy">
                <h3>Confirmar consulta de Ana Beatriz</h3>
                <p>Pré-natal na quinta-feira, 26/11, às 14h. O lembrete foi enviado, mas ainda não há confirmação.</p>
                <div class="priority-meta">
                  ${tag('Consulta', 'blue')}
                  ${tag('26/11', 'gray')}
                  ${tag('Gestante', 'clay')}
                </div>
              </div>
              <div class="priority-action">
                <button class="btn btn-secondary btn-sm" data-action="message-patient" data-patient="p3" type="button">${icon('message')}Enviar lembrete</button>
              </div>
            </article>

            <article class="priority-item is-info">
              <span class="priority-icon">${icon('users')}</span>
              <div class="priority-copy">
                <h3>Grupo de gestantes amanhã às 13h30</h3>
                <p>9 presenças confirmadas de 12 participantes. O tema do encontro é amamentação e rede de apoio.</p>
                <div class="priority-meta">
                  ${tag('Grupo', 'clay')}
                  ${tag('25/11', 'gray')}
                  ${tag('Sala de grupo 2', 'gray')}
                </div>
              </div>
              <div class="priority-action">
                <button class="btn btn-secondary btn-sm" data-group="g1" type="button">Ver grupo ${icon('arrow-right')}</button>
              </div>
            </article>
          </div>
        </section>

        <div class="card continue-card">
          ${avatar('Maria Aparecida dos Santos')}
          <div class="continue-copy">
            <strong>Continuar de onde parou</strong>
            <span>Ficha de Maria Aparecida • atualizada hoje às 08h12 • visita às 09h30</span>
          </div>
          <button class="btn btn-secondary btn-sm" data-patient="p1" type="button">Abrir ficha ${icon('arrow-right')}</button>
        </div>
      </div>

      <aside class="today-rail">
        <section class="rail-card">
          <div class="rail-card-head">
            <div><h2>Na agenda de hoje</h2><p>${todayEvents.length} compromissos</p></div>
            <button class="section-link" data-nav="agenda" type="button">Ver tudo ${icon('arrow-right')}</button>
          </div>
          <div class="rail-card-body">
            <div class="mini-agenda">
              ${todayEvents.slice(0, 4).map(event => `
                <button class="mini-item" data-event="${event.id}" type="button">
                  <span class="mini-time">${fmtTime(event.start)}</span>
                  <span class="mini-dot" style="background:${toneVar(EVENT_META[event.type].tone)}"></span>
                  <span class="mini-copy">
                    <strong>${esc(eventPerson(event))}</strong>
                    <span>${EVENT_META[event.type].label} • ${esc(event.professional)}</span>
                  </span>
                </button>`).join('')}
            </div>
            ${todayEvents.length > 4 ? `<button class="section-link" data-nav="agenda" type="button" style="margin-top:.35rem">+ ${todayEvents.length - 4} compromissos ${icon('arrow-right')}</button>` : ''}
          </div>
        </section>

        <section class="rail-card">
          <div class="rail-card-head"><div><h2>Qualidade dos cadastros</h2><p>Base da unidade</p></div></div>
          <div class="rail-card-body">
            ${(() => {
              const total = PATIENTS.length;
              const pct = typeof realCompletePct === 'function' ? realCompletePct() : null;
              if (!total || pct === null) {
                return `<div class="note">A qualidade aparece depois que a base real do SISS estiver neste computador. O Jaci não estima percentual sem dados.</div>`;
              }
              const incomplete = PATIENTS.filter(patient => patient.incomplete).length;
              const critical = PATIENTS.filter(patient => patient.incomplete && !String(patient.cns || '').trim()).length;
              return `<div class="quality-meter">
                <div class="quality-top"><strong>${pct}%</strong><span>${(total - incomplete).toLocaleString('pt-BR')} de ${total.toLocaleString('pt-BR')} completos</span></div>
                ${progressBar(pct)}
                <div class="quality-legend"><span>${incomplete.toLocaleString('pt-BR')} para revisar</span><span>${critical.toLocaleString('pt-BR')} com pendência crítica</span></div>
                <button class="btn btn-ghost btn-sm btn-block" data-nav="relatorios" type="button">Abrir Faxina de cadastros ${icon('arrow-right')}</button>
              </div>`;
            })()}
          </div>
        </section>

        <section class="rail-card tip-card">
          <div class="rail-card-body">
            ${icon('sparkles')}
            <p><strong>Atalho:</strong> use <span class="kbd">Ctrl</span> + <span class="kbd">F</span> para buscar qualquer pessoa, cadastro, CPF, CNS ou ação. A busca também entende “faxina”, “siss” e “backup”.</p>
          </div>
        </section>
      </aside>
    </div>
  </div>`;
}

/* ============================================================
   AGENDA
   ============================================================ */

function sissPreviewActive() {
  return Boolean(state.agendaSissPreview || state.largeBase) && sissAgendaHasEvents();
}
function agendaEventSource() {
  const hasSiss = sissAgendaHasEvents();
  /* Com a base real, a agenda mostra as consultas reais do SISS; os
     compromissos de demonstração (nomes inventados) não entram. */
  if (hasSiss && sissPreviewActive()) return sissAgendaEvents();
  return EVENTS;
}

/* Liga o compromisso ao cadastro pelo id, pelo número do prontuário (o
   "Cadastro" do Jaci = prontuário do SISS), por CNS/CPF e, por último, pelo
   nome. O prontuário é a chave mais segura: não depende de acento, nome
   repetido ou mudança de sobrenome. */
let agendaNameIndex = { size: -1, map: null };
let agendaRecordIndex = { size: -1, cadastro: null, cns: null, cpf: null };
function agendaPatientIndexInvalidate() {
  agendaNameIndex = { size: -1, map: null };
  agendaRecordIndex = { size: -1, cadastro: null, cns: null, cpf: null };
}
function sissDigits(value) {
  return String(value || '').replace(/\D/g, '');
}
function agendaPatientForEvent(event) {
  if (!event) return null;
  if (event.patientId && typeof patientById === 'function') {
    const found = patientById(event.patientId);
    if (found) return found;
  }
  if (typeof PATIENTS === 'undefined' || !PATIENTS.length) return null;

  if (agendaRecordIndex.size !== PATIENTS.length) {
    const cadastro = new Map();
    const cns = new Map();
    const cpf = new Map();
    PATIENTS.forEach(patient => {
      const record = sissDigits(patient.cadastro);
      if (record && !cadastro.has(record)) cadastro.set(record, patient);
      const cnsKey = sissDigits(patient.cns);
      if (cnsKey && !cns.has(cnsKey)) cns.set(cnsKey, patient);
      const cpfKey = sissDigits(patient.cpf);
      if (cpfKey && !cpf.has(cpfKey)) cpf.set(cpfKey, patient);
    });
    agendaRecordIndex = { size: PATIENTS.length, cadastro, cns, cpf };
  }
  const record = sissDigits(event.cadastro);
  if (record) {
    const byRecord = agendaRecordIndex.cadastro.get(record);
    if (byRecord) return byRecord;
  }
  const cns = sissDigits(event.cns);
  if (cns.length === 15) {
    const byCns = agendaRecordIndex.cns.get(cns);
    if (byCns) return byCns;
  }
  const cpf = sissDigits(event.cpf);
  if (cpf.length === 11) {
    const byCpf = agendaRecordIndex.cpf.get(cpf);
    if (byCpf) return byCpf;
  }

  if (!event.title) return null;
  if (!agendaNameIndex.map || agendaNameIndex.size !== PATIENTS.length) {
    const map = new Map();
    PATIENTS.forEach(patient => {
      const key = normalize(patient.name);
      if (key && !map.has(key)) map.set(key, patient);
    });
    agendaNameIndex = { size: PATIENTS.length, map };
  }
  return agendaNameIndex.map.get(normalize(event.title)) || null;
}

function agendaScopeSanitize(raw) {
  if (!raw || typeof raw !== 'object') return { mode: 'all' };
  if (raw.mode === 'team') {
    const areas = typeof territoryAreas === 'function' ? territoryAreas() : [];
    const team = String(raw.team || '').trim();
    const found = team ? areas.find(item => normalize(item) === normalize(team)) : '';
    return found ? { mode: 'team', team: found } : { mode: 'all' };
  }
  if (raw.mode === 'microarea') {
    const micros = typeof territoryMicroareas === 'function' ? territoryMicroareas() : [];
    const microarea = String(raw.microarea || '').trim();
    return microarea && micros.includes(microarea) ? { mode: 'microarea', microarea } : { mode: 'all' };
  }
  return { mode: 'all' };
}
function agendaScopeForMode(mode, me) {
  if (mode === 'team') {
    const areas = typeof territoryAreas === 'function' ? territoryAreas() : [];
    const own = String(me && me.team || '').trim();
    const team = areas.find(item => normalize(item) === normalize(own)) || areas[0] || '';
    return team ? { mode: 'team', team } : { mode: 'all' };
  }
  if (mode === 'microarea') {
    const micros = typeof territoryMicroareas === 'function' ? territoryMicroareas() : [];
    const own = String(me && me.microarea || '').trim();
    const microarea = micros.includes(own) ? own : micros[0] || '';
    return microarea ? { mode: 'microarea', microarea } : { mode: 'all' };
  }
  return { mode: 'all' };
}
function agendaScopeFor(name) {
  const scopes = state.agendaScopes || {};
  if (scopes[name]) return agendaScopeSanitize(scopes[name]);
  const key = normalize(name);
  if (!key) return { mode: 'all' };
  const found = Object.keys(scopes).find(item => normalize(item) === key);
  return agendaScopeSanitize((found && scopes[found]) || null);
}
function agendaSanitizeScopes() {
  if (!state.agendaScopes || typeof state.agendaScopes !== 'object') return false;
  let changed = false;
  Object.keys(state.agendaScopes).forEach(name => {
    const raw = state.agendaScopes[name];
    const clean = agendaScopeSanitize(raw);
    const same = Boolean(raw) && raw.mode === clean.mode
      && (clean.mode !== 'team' || normalize(raw.team || '') === normalize(clean.team || ''))
      && (clean.mode !== 'microarea' || String(raw.microarea || '').trim() === clean.microarea);
    if (!same) {
      state.agendaScopes[name] = clean;
      changed = true;
    }
  });
  return changed;
}
function agendaScopeName(name) {
  const scopes = state.agendaScopes || {};
  if (scopes[name]) return name;
  const key = normalize(name);
  if (!key) return name;
  return Object.keys(scopes).find(item => normalize(item) === key) || name;
}
/* Área/equipe de quem usa o Jaci. A agenda não pode mostrar profissionais
   confirmadamente de outra área/equipe, mesmo que venham no relatório do
   SISS ou em preferências antigas. */
function agendaProfessionalAllowed(name) {
  if (!name) return false;
  const me = typeof currentProfessional === 'function' ? currentProfessional() : null;
  if (me && normalize(me.name) === normalize(name)) return true;
  const proArea = typeof professionalArea === 'function' ? String(professionalArea(name) || '').trim() : '';
  if (!proArea) return true;
  const area = typeof teamCurrentArea === 'function'
    ? teamCurrentArea()
    : String(me && me.team || '').trim();
  if (!area) return true;
  return normalize(proArea) === normalize(area);
}
function agendaProfessionalSelected(name) {
  const key = normalize(name);
  if (!key) return false;
  return (state.agendaProfessionals || []).some(item => normalize(item) === key);
}
function agendaProfessionalIsCurrent(name) {
  if (!state.agendaProfessional || state.agendaProfessional === 'todos') return true;
  return normalize(state.agendaProfessional) === normalize(name);
}
/* Preferências antigas podiam guardar profissionais de outra conta/equipe.
   Ao abrir depois da planilha carregada, a seleção fica só com quem é da
   área atual; se sobrou vazia e havia nomes de fora, chama a equipe da área. */
function agendaSanitizeProfessionals() {
  if (!state || !Array.isArray(state.agendaProfessionals)) return false;
  const scopesChanged = typeof agendaSanitizeScopes === 'function' ? agendaSanitizeScopes() : false;
  const before = state.agendaProfessionals.slice();
  const kept = before.filter(name => agendaProfessionalAllowed(name));
  let next = kept;
  if (before.length && !kept.length) {
    const area = typeof teamCurrentArea === 'function' ? teamCurrentArea() : '';
    if (area && typeof territoryAreaProfessionals === 'function') {
      next = territoryAreaProfessionals(area)
        .filter(item => item.kind === 'nurse' || item.kind === 'doctor')
        .map(item => item.name);
    }
  }
  const changed = before.length !== next.length || before.some((name, index) => name !== next[index]);
  if (changed) {
    state.agendaProfessionals = next;
    if (state.agendaProfessional && state.agendaProfessional !== 'todos' && !agendaProfessionalAllowed(state.agendaProfessional)) {
      state.agendaProfessional = 'todos';
    }
    if (typeof savePrefs === 'function') savePrefs();
  } else if (scopesChanged && typeof savePrefs === 'function') {
    savePrefs();
  }
  return changed || scopesChanged;
}

function agendaEventMatchesScope(event) {
  const scope = agendaScopeFor(event.professional);
  if (scope.mode === 'all' || !scope.mode) return true;
  const patient = agendaPatientForEvent(event);
  /* Sem cadastro ligado, o Jaci não esconde o compromisso: a regra só vale
     quando dá para conferir a equipe ou a microárea da pessoa. */
  if (!patient) return true;
  if (scope.mode === 'microarea') {
    const micro = String(scope.microarea || '').trim();
    return !micro || String(patient.microarea || '').trim() === micro;
  }
  if (scope.mode === 'team') {
    const team = String(scope.team || '').trim();
    if (!team) return true;
    return normalize(patient.territoryArea || patient.team) === normalize(team);
  }
  return true;
}

/* Mesmo recorte de profissionais usado na Agenda e na capacidade: quando há
   alguém escolhido em "Agenda do SISS" ou "Minha agenda", o resumo do Hoje
   não pode voltar a mostrar a unidade inteira. */
function agendaProfessionalMatches(name) {
  const alvo = normalize(name);
  if (!alvo) return false;
  if (agendaProfessionalIsCurrent(name)) {
    if (state.agendaProfessionals.length) return agendaProfessionalSelected(name);
    return true;
  }
  return false;
}

function agendaFilteredEvents() {
  const selected = (state.agendaProfessionals || []).map(normalize).filter(Boolean);
  const single = state.agendaProfessional && state.agendaProfessional !== 'todos' ? normalize(state.agendaProfessional) : '';
  return agendaEventSource().filter(event => {
    if (!agendaProfessionalAllowed(event.professional)) return false;
    const key = normalize(event.professional);
    if (selected.length && !selected.includes(key)) return false;
    if (single && key !== single) return false;
    if (state.agendaType !== 'todos' && event.type !== state.agendaType) return false;
    if (!agendaEventMatchesScope(event)) return false;
    return true;
  });
}
function agendaProsLabel() {
  const selected = state.agendaProfessionals;
  if (!selected.length) return 'toda a equipe';
  if (selected.length === 1) return selected[0];
  return `${selected.slice(0, -1).join(', ')} e ${selected[selected.length - 1]}`;
}
function professionalToneFor(name) {
  const tones = ['green', 'clay', 'amber', 'blue', 'purple', 'sage'];
  const text = String(name || '');
  let sum = 0;
  for (let index = 0; index < text.length; index += 1) sum += text.charCodeAt(index);
  return tones[sum % tones.length];
}
/* Janela de sugestão: quem teve pelo menos um agendamento 30 dias antes ou
   30 dias depois do relógio do computador. Se a agenda disponível não cobrir
   essa janela, usa a agenda inteira que existe localmente. */
function agendaWindowEvents(days = 30) {
  const source = sissAgendaHasEvents() ? sissAgendaEvents() : agendaEventSource();
  const from = addDays(TODAY, -days);
  const to = addDays(TODAY, days);
  const inWindow = source.filter(event => event.professional && event.date && event.date >= from && event.date <= to);
  return inWindow.length ? inWindow : source;
}
function agendaCoverage() {
  const source = sissAgendaHasEvents() ? sissAgendaEvents() : agendaEventSource();
  const dates = source.map(event => event.date).filter(Boolean).sort();
  return {
    from: dates[0] || '',
    to: dates[dates.length - 1] || '',
    professionals: new Set(source.map(event => event.professional).filter(Boolean)).size,
    events: source.length
  };
}
function agendaCoverageLabel() {
  const cover = agendaCoverage();
  if (!cover.from) return '';
  return cover.from === cover.to ? fmtDateShort(cover.from) : `${fmtDateShort(cover.from)} a ${fmtDateShort(cover.to)}`;
}
/* Lista real descoberta no SissOnline: profissionais com pelo menos um
   agendamento com paciente na janela de 30 dias antes a 30 dias depois de
   hoje. Quem só tem histórico antigo entra na importação de 2 anos, não na
   lista de agendas ativas. */
function agendaRealProfessionals() {
  if (typeof sissActiveProfessionals === 'function') {
    const discovered = sissActiveProfessionals();
    if (discovered.length) return discovered;
  }
  return typeof SISS_AGENDA_PROFESSIONALS !== 'undefined' && Array.isArray(SISS_AGENDA_PROFESSIONALS)
    ? SISS_AGENDA_PROFESSIONALS
    : [];
}
function agendaRealMeta() {
  if (typeof sissActiveMeta === 'function') {
    const discovered = sissActiveMeta();
    if (discovered) return discovered;
  }
  return typeof SISS_AGENDA_META !== 'undefined' && SISS_AGENDA_META ? SISS_AGENDA_META : null;
}
function agendaProfessionalsWithAppointments() {
  return buildAgendaProfessionalList(true);
}
function agendaProfessionalsWithoutAppointments() {
  const active = new Set(buildAgendaProfessionalList(true).map(pro => normalize(pro.name)));
  return buildAgendaProfessionalList(false).filter(pro => !active.has(normalize(pro.name)));
}
function buildAgendaProfessionalList(filterByAgenda = true) {
  const removed = new Set(state.removedProfessionals || []);
  if (state.largeBase) {
    /* Agenda real: a lista de escolha mostra quem tem pelo menos um
       agendamento na janela de ±30 dias, mais o próprio usuário e quem já
       está escolhido. A importação usa a lista completa, porque é justamente
       ela que vai buscar o histórico de quem não tem agenda agora. */
    const map = new Map();
    const firstNames = new Map();
    const firstOf = name => String(name || '').trim().split(/\s+/)[0].toLowerCase();
    const source = sissAgendaHasEvents() ? sissAgendaEvents() : agendaEventSource();
    const realAgenda = agendaRealProfessionals();
    const withAgenda = new Set(realAgenda.map(item => item.name));
    agendaWindowEvents().forEach(event => { if (event.professional) withAgenda.add(event.professional); });
    const allEventNames = new Set(source.map(event => event.professional).filter(Boolean));
    const knownNames = new Set([...withAgenda, ...allEventNames]);
    const me = typeof currentProfessional === 'function' ? currentProfessional() : null;
    const keep = name => !filterByAgenda
      || withAgenda.has(name)
      || agendaProfessionalSelected(name)
      || Boolean(me && normalize(me.name) === normalize(name));
    const allowedFirst = new Set([...(filterByAgenda ? withAgenda : knownNames), ...(state.agendaProfessionals || [])]
      .map(firstOf)
      .filter(Boolean));
    if (me && me.name) allowedFirst.add(firstOf(me.name));
    const add = (name, extra = {}) => {
      const clean = String(name || '').trim();
      if (!clean || removed.has(clean) || !agendaProfessionalAllowed(clean)) return;
      const first = firstOf(clean);
      if (firstNames.has(first)) {
        const existing = map.get(firstNames.get(first));
        if (existing && extra.tone) existing.tone = extra.tone;
        if (existing && !existing.team && extra.team) existing.team = extra.team;
        if (existing && !existing.role && extra.role) existing.role = extra.role;
        if (existing && !existing.specialty && (extra.specialty || extra.role)) existing.specialty = extra.specialty || extra.role;
        return;
      }
      firstNames.set(first, clean);
      map.set(clean, Object.assign({
        name: clean, role: '', specialty: '', team: '', tone: professionalToneFor(clean), synced: 'SISS'
      }, extra, { specialty: extra.specialty || extra.role || '' }));
    };
    const realMeta = name => realAgenda.find(item => normalize(item.name) === normalize(name));
    (filterByAgenda ? withAgenda : knownNames).forEach(name => {
      const meta = realMeta(name);
      add(name, meta ? {
        specialty: meta.specialty || '',
        appointments: meta.appointments,
        windowFrom: meta.from,
        windowTo: meta.to
      } : {});
    });
    TEAM.forEach(member => {
      /* A planilha costuma trazer só o primeiro nome. Ela serve para completar
         área/especialidade de quem já entrou pela agenda, mas não cria card
         de profissional sem agendamento. */
      const first = firstOf(member.name);
      if (!keep(member.name) && !allowedFirst.has(first)) return;
      add(member.name, { role: member.role, specialty: member.specialty || member.role, team: member.team, microarea: member.microarea, tone: member.tone, synced: 'Território' });
    });
    if (me) add(me.name, { role: me.role, specialty: me.specialty || me.role, team: me.team, microarea: me.microarea, tone: me.tone, synced: 'Território' });
    if (typeof ONBOARDING !== 'undefined' && Array.isArray(ONBOARDING.names)) {
      ONBOARDING.names.forEach(item => {
        const pro = map.get(item.name);
        if (pro && !pro.specialty && item.specialty) pro.specialty = item.specialty;
      });
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }
  const all = typeof SISS_PROFESSIONALS !== 'undefined' ? SISS_PROFESSIONALS : [];
  const teamNames = new Set(TEAM.map(member => normalize(member.name)));
  const eventNames = new Set(agendaEventSource().map(event => normalize(event.professional)).filter(Boolean));
  return all.filter(pro => !removed.has(pro.name) && agendaProfessionalAllowed(pro.name)
    && (!state.largeBase || teamNames.has(normalize(pro.name)) || eventNames.has(normalize(pro.name))));
}
function agendaProfessionalList() {
  return buildAgendaProfessionalList(true);
}
function agendaKnownProfessionals() {
  return buildAgendaProfessionalList(false);
}
function sissProfessionalTone(name) {
  const list = typeof agendaProfessionalList === 'function' ? agendaProfessionalList() : [];
  const pro = list.find(item => item.name === name);
  return pro && pro.tone ? pro.tone : 'blue';
}
function sissPreviewLegend() {
  const list = agendaProfessionalList();
  const chosen = list.filter(pro => agendaProfessionalSelected(pro.name));
  const visible = chosen.length ? chosen : list;
  const shown = visible.slice(0, 6);
  const rest = visible.length - shown.length;
  return `<div class="chip-row siss-legend">
    ${shown.map(pro => `<span class="legend-item"><span class="legend-dot" style="background:${toneVar(pro.tone)}"></span>${esc(firstName(pro.name))}</span>`).join('')}
    ${rest > 0 ? `<span class="legend-item legend-more">+${rest} profissionais</span>` : ''}
    <span class="legend-item"><span class="legend-dot" style="background:var(--red)"></span>Faltou</span>
  </div>`;
}
function agendaProButton(pro) {
  const on = agendaProfessionalSelected(pro.name);
  const local = typeof localTeamMember === 'function' ? localTeamMember(pro.name) : null;
  const area = local ? teamLabel(local.team) : (teamLabel(pro.team) || pro.team);
  const micro = local && hasMicroarea(local) ? ` • microárea ${local.microarea}` : '';
  const scope = agendaScopeFor(pro.name);
  const me = typeof currentProfessional === 'function' ? currentProfessional() : null;
  const areaList = typeof territoryAreas === 'function' ? territoryAreas() : [];
  const microList = typeof territoryMicroareas === 'function' ? territoryMicroareas() : [];
  const canTeam = areaList.length > 0;
  const canMicro = microList.length > 0;
  const hasScopeChoice = canTeam || canMicro;
  const currentArea = scope.team || (me ? me.team : '');
  const currentMicro = scope.microarea || '';
  const previewCount = typeof sissAgendaEvents === 'function'
    ? sissAgendaEvents().filter(event => event.professional === pro.name).length
    : 0;
  const count = pro.appointments || previewCount;
  const countLabel = pro.appointments
    ? `${pro.appointments} agendamento${pro.appointments === 1 ? '' : 's'} na janela de 30 dias`
    : (previewCount ? `${previewCount} compromisso${previewCount === 1 ? '' : 's'} na prévia local` : 'Sem agendamento na prévia local');
  return `<div class="siss-pro ${on ? 'is-on' : ''}">
    <button class="siss-pro-main" data-action="agenda-pro-toggle" data-pro="${esc(pro.name)}" type="button" aria-pressed="${on}" title="${esc(countLabel)}">
      <span class="siss-pro-check">${on ? icon('check') : ''}</span>
      <span class="siss-pro-copy">
        <strong>${esc(pro.name)}</strong>
        <span>${esc(specialtyLabel(pro.specialty || pro.role) || 'Sem especialidade informada')} • ${esc(area || 'Sem área')}${esc(micro)}</span>
      </span>
      <span class="siss-pro-count">${count || '—'}</span>
    </button>
    ${on ? `<div class="siss-pro-scope">
      ${hasScopeChoice ? `<label class="siss-pro-scope-label">Ver
        <select class="select select-sm" data-agenda-scope="${esc(pro.name)}" aria-label="O que mostrar de ${esc(pro.name)}">
          <option value="all" ${scope.mode === 'all' ? 'selected' : ''}>Todos</option>
          ${canTeam ? `<option value="team" ${scope.mode === 'team' ? 'selected' : ''}>Uma área</option>` : ''}
          ${canMicro ? `<option value="microarea" ${scope.mode === 'microarea' ? 'selected' : ''}>Uma microárea</option>` : ''}
        </select>
      </label>` : '<span class="siss-pro-note">Sem áreas ou microáreas no território para filtrar.</span>'}
      ${scope.mode === 'team' && canTeam ? `<label class="siss-pro-scope-label">Área
        <select class="select select-sm" data-agenda-scope-team="${esc(pro.name)}" aria-label="Área de ${esc(pro.name)}">
          ${areaList.map(item => `<option value="${esc(item)}" ${normalize(item) === normalize(currentArea) ? 'selected' : ''}>${esc(item)}</option>`).join('')}
        </select>
      </label>` : ''}
      ${scope.mode === 'microarea' && canMicro ? `<label class="siss-pro-scope-label">Microárea
        <select class="select select-sm" data-agenda-scope-micro="${esc(pro.name)}" aria-label="Microárea de ${esc(pro.name)}">
          ${microList.map(item => `<option value="${esc(item)}" ${String(item) === String(currentMicro) ? 'selected' : ''}>${esc(item)}</option>`).join('')}
        </select>
      </label>` : ''}
      ${pro.appointments && !previewCount ? `<span class="siss-pro-note" title="A prévia local deste computador ainda não tem os compromissos deste profissional.">sem prévia local</span>` : ''}
    </div>` : ''}
  </div>`;
}
function specialtyLabel(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  const key = normalize(text);
  if (key === 'acs' || key.includes('agente comunit')) return 'Agente comunitário de saúde';
  if (key.startsWith('medic') || key.startsWith('médic')) return 'Médico da família';
  if (key.startsWith('enfermeir')) return 'Enfermeira da equipe';
  if (key.startsWith('odonto') || key.includes('dentist') || key.includes('cirurgiao dentista')) return 'Odontologia';
  if (key.startsWith('psicolog')) return 'Psicologia';
  if (key.startsWith('psiquiat')) return 'Psiquiatria';
  return text;
}

function agendaGroupedProfessionals() {
  const map = new Map();
  agendaProfessionalList().forEach(pro => {
    const specialty = specialtyLabel(pro.specialty || pro.role) || 'Sem especialidade informada';
    if (!map.has(specialty)) map.set(specialty, []);
    map.get(specialty).push(pro);
  });
  return [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'))
    .map(([specialty, pros]) => ({
      specialty,
      pros: pros.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    }));
}
function agendaSuggestedProfessionals(days = 30) {
  const names = new Set(agendaWindowEvents(days).map(event => event.professional).filter(Boolean));
  return [...names].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}
/* Quem realmente tem agenda: lista descoberta no SissOnline (±30 dias).
   Sem a descoberta, cai nos nomes que aparecem na prévia de eventos. */
function agendaActiveCount() {
  return agendaRealProfessionals().length || agendaSuggestedProfessionals().length;
}
function agendaActiveWindowLabel() {
  const meta = agendaRealMeta();
  return meta && meta.windowFrom ? `${fmtDateShort(meta.windowFrom)} a ${fmtDateShort(meta.windowTo)}` : '±30 dias';
}
function agendaLabel() {
  if (state.agendaView === 'dia') {
    return `${fmtDateLong(state.agendaDate)} de ${parseISO(state.agendaDate).getFullYear()}`;
  }
  if (state.agendaView === 'mes') {
    return monthLabel(state.agendaDate);
  }
  const start = mondayOf(state.agendaDate);
  const end = addDays(start, 6);
  const s = parseISO(start);
  const e = parseISO(end);
  if (s.getMonth() === e.getMonth()) {
    return `${s.getDate()} a ${e.getDate()} de ${MONTHS[s.getMonth()]} de ${s.getFullYear()}`;
  }
  return `${fmtDateShort(start)} a ${fmtDateShort(end)} de ${e.getFullYear()}`;
}
/* Desfecho real do atendimento. "Confirmado" é só a confirmação da marcação:
   num dia que já passou, o Jaci não transforma isso em presença nem em falta. */
function eventOutcome(event) {
  const status = normalize(event.status || '');
  const past = Boolean(event.date && event.date < TODAY);
  if (status === 'realizado' || status === 'realizada' || status === 'atendido' || status === 'concluido') {
    return { key: 'done', label: 'Realizado', tone: 'green' };
  }
  if (status === 'falta' || status === 'faltou' || status === 'ausente') {
    return { key: 'missed', label: 'Faltou', tone: 'red' };
  }
  if (status === 'cancelado' || status === 'cancelada' || status === 'desmarcado') {
    return { key: 'cancelled', label: 'Cancelado', tone: 'amber' };
  }
  if (past) return { key: 'unknown', label: 'Sem registro de presença', tone: 'amber' };
  if (status === 'confirmado') return { key: 'scheduled', label: 'Confirmado', tone: 'blue' };
  return { key: 'scheduled', label: 'Agendado', tone: 'blue' };
}

function weekEvent(event) {
  const person = eventPerson(event);
  const outcome = eventOutcome(event);
  const start = fmtTime(event.start);
  const end = event.end ? fmtTime(event.end) : '';
  const duration = event.start && event.end
    ? (Number(event.end.split(':')[0]) * 60 + Number(event.end.split(':')[1])) - (Number(event.start.split(':')[0]) * 60 + Number(event.start.split(':')[1]))
    : 0;
  const durationLabel = duration > 0 && duration < 60 ? `${duration} min` : '';
  const preview = sissPreviewActive();
  const previewTone = preview ? sissProfessionalTone(event.professional) : '';
  const proFirst = String(event.professional || '').split(/\s+/)[0] || '';
  const statusLabel = outcome.key === 'done' || outcome.key === 'scheduled' ? '' : ` • ${outcome.label.toLowerCase()}`;
  const label = `${start}${end ? `–${end}` : ''} • ${person} • ${EVENT_META[event.type].label}${event.espontanea ? ' (espontânea)' : ''}${preview ? ` • ${event.professional}` : ''}${statusLabel}`;
  const proLine = preview
    ? `<span class="week-event-pro"><i class="pro-dot" style="background:${toneVar(previewTone)}"></i>${esc(proFirst)}</span>`
    : `<span>${EVENT_META[event.type].label}${event.siss ? ' • SISS' : ''}</span>`;
  return `<button class="week-event is-${event.type} ${previewTone ? `is-siss-${previewTone}` : ''} ${outcome.key === 'done' ? 'is-past' : ''} ${outcome.key === 'missed' ? 'is-missed' : ''} ${outcome.key === 'unknown' ? 'is-unknown' : ''}" data-event="${event.id}" type="button" title="${esc(label)}" aria-label="${esc(label)}">
    <strong>${esc(person)}</strong>
    <span class="week-event-time">${start}${end ? `–${end}` : ''}${!preview && durationLabel ? ` • ${durationLabel}` : ''}</span>
    ${proLine}
  </button>`;
}
function dayEvent(event) {
  const patient = agendaPatientForEvent(event);
  const outcome = eventOutcome(event);
  const previewTone = sissPreviewActive() ? sissProfessionalTone(event.professional) : '';
  const label = `${fmtTime(event.start)} • ${event.title}${patient ? ` — ${patient.name}` : ''} • ${event.professional} • ${outcome.label}`;
  const statusTag = tag(outcome.label, outcome.tone);
  return `<button class="day-event ${previewTone ? `is-siss-${previewTone}` : ''}" data-event="${event.id}" type="button" title="${esc(label)}" aria-label="${esc(label)}">
    <span class="mini-dot" style="background:${toneVar(EVENT_META[event.type].tone)};margin-top:.35rem"></span>
    <span class="day-event-copy">
      <strong>${esc(event.title)}${patient && normalize(patient.name) !== normalize(event.title) ? ` — ${esc(patient.name)}` : ''}</strong>
      <span>${esc(event.professional)} • ${esc(event.place)}${event.end ? ` • até ${esc(fmtTime(event.end))}` : ''}</span>
      ${patient ? `<span class="tiny muted">${esc(patientCadastroLabel(patient))}${patient.team ? ` • ${esc(teamLabel(patient.team) || patient.team)}` : ''}${hasMicroarea(patient) ? ` • microárea ${esc(patient.microarea)}` : ''}</span>` : ''}
      <span style="display:flex;gap:.3rem;flex-wrap:wrap;margin-top:.35rem">
        ${tag(EVENT_META[event.type].label, EVENT_META[event.type].tone)}
        ${event.espontanea ? tag('espontânea', 'clay') : ''}
        ${statusTag}
      </span>
    </span>
    <span style="color:var(--muted-2)">${icon('chevron-right')}</span>
  </button>`;
}
function dayRows(date) {
  const events = sortEvents(agendaFilteredEvents().filter(e => e.date === date));
  /* Horários vagos só aparecem quando o relatório de agendas do SISS
     realmente trouxer a grade livre. Sem esse dado, nada é inventado. E só
     aparecem os profissionais que estão marcados para serem exibidos: um
     horário livre de quem foi escondido também sai da visão do dia. */
  const vagas = (typeof sissAgendaSlots === 'function' ? (sissAgendaSlots(date) || []) : [])
    .filter(vaga => {
      if (!vaga) return false;
      if (!agendaProfessionalAllowed(vaga.professional)) return false;
      if (state.agendaProfessionals.length && !agendaProfessionalSelected(vaga.professional)) return false;
      if (!agendaProfessionalIsCurrent(vaga.professional)) return false;
      return true;
    });
  const times = new Map();
  const touch = time => {
    const key = time || '—';
    if (!times.has(key)) times.set(key, { time: key, events: [], vagas: [] });
    return times.get(key);
  };
  events.forEach(event => touch(fmtTime(event.start)).events.push(event));
  vagas.forEach(vaga => touch(fmtTime(vaga.start) || String(vaga.start || '')).vagas.push(vaga));
  return [...times.values()].sort((a, b) => a.time.localeCompare(b.time));
}

function daySlotFree(vaga) {
  const nome = vaga && vaga.professional ? ` • ${esc(vaga.professional)}` : '';
  return `<span class="day-slot-free" title="Horário vago na agenda do SISS">${icon('clock')}Livre${nome}</span>`;
}

function dayList(date) {
  const rows = dayRows(date);
  const totalEvents = rows.reduce((sum, row) => sum + row.events.length, 0);
  if (!rows.length) {
    return emptyState('calendar', 'Nenhum compromisso neste dia', 'A agenda está livre para visitas, encaixes ou planejamento de cuidado.',
      `<button class="btn btn-secondary btn-sm" data-action="new-appointment" type="button">${icon('plus')}Novo compromisso</button>`);
  }
  /* Compromissos do mesmo horário ficam lado a lado: dá para ver de uma vez
     o que cada profissional está fazendo às 14h, inclusive os horários que
     continuam livres. */
  return `<div class="day-list">${rows.map(row => {
    const paralelo = row.events.length + row.vagas.length > 1 ? ' has-parallel' : '';
    return `<div class="day-row${paralelo}">
      <span class="day-row-time">${esc(row.time)}</span>
      <div class="day-row-events">
        ${row.events.map(dayEvent).join('')}
        ${row.vagas.map(daySlotFree).join('')}
      </div>
    </div>`;
  }).join('')}${totalEvents ? '' : ''}</div>`;
}
function agendaHiddenWeekdays() {
  const hidden = new Set();
  if (!state.settings) return hidden;
  if (state.settings.hideSunday) hidden.add(0);
  if (state.settings.hideSaturday) hidden.add(6);
  return hidden;
}

function agendaVisibleWeekdays() {
  const hidden = agendaHiddenWeekdays();
  return [0, 1, 2, 3, 4, 5, 6].filter(day => !hidden.has(day));
}

/* Pula sábado e domingo quando eles estão ocultos. A navegação por dia usa
   isso para não parar num dia que a pessoa escolheu não ver. */
function agendaSnapVisible(date, direction = 1) {
  const hidden = agendaHiddenWeekdays();
  if (!hidden.size) return date;
  let cursor = date;
  for (let guard = 0; guard < 14; guard += 1) {
    if (!hidden.has(parseISO(cursor).getDay())) return cursor;
    cursor = addDays(cursor, direction >= 0 ? 1 : -1);
  }
  return date;
}

function renderWeekGrid() {
  const start = mondayOf(state.agendaDate);
  const hidden = agendaHiddenWeekdays();
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))
    .filter(date => !hidden.has(parseISO(date).getDay()));
  const hours = [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
  const events = agendaFilteredEvents();
  let html = `<div class="week-grid" style="--week-days:${days.length}">`;
  html += `<div class="week-head" aria-hidden="true"></div>`;
  days.forEach(date => {
    const d = parseISO(date);
    html += `<div class="week-head ${date === TODAY ? 'is-today' : ''}">
      <span class="weekday">${WEEKDAYS[d.getDay()]}</span>
      <span class="daynum">${d.getDate()}</span>
    </div>`;
  });
  hours.forEach(hour => {
    html += `<div class="week-time">${String(hour).padStart(2, '0')}h</div>`;
    days.forEach(date => {
      const slotEvents = sortEvents(events.filter(e => e.date === date && Number(e.start.split(':')[0]) === hour));
      html += `<div class="week-cell">${slotEvents.map(weekEvent).join('')}</div>`;
    });
  });
  html += `</div>`;
  return html;
}
function renderMonthGrid() {
  const first = startOfMonth(state.agendaDate);
  const firstDate = parseISO(first);
  const hidden = agendaHiddenWeekdays();
  const weekdays = agendaVisibleWeekdays();
  /* A grade do mês começa no primeiro dia visível da semana que contém o dia 1.
     Se o próprio dia 1 cair num sábado ou domingo oculto, recua até um dia
     visível antes de alinhar a coluna. */
  let start = first;
  let guard = 0;
  while (hidden.has(parseISO(start).getDay()) && guard < 14) {
    start = addDays(start, -1);
    guard += 1;
  }
  start = addDays(start, -weekdays.indexOf(parseISO(start).getDay()));
  let leading = 0;
  for (let date = start; date < first; date = addDays(date, 1)) {
    if (!hidden.has(parseISO(date).getDay())) leading += 1;
  }
  const daysInMonth = new Date(firstDate.getFullYear(), firstDate.getMonth() + 1, 0).getDate();
  const rows = Math.max(5, Math.ceil((leading + daysInMonth) / weekdays.length));
  const total = rows * weekdays.length;
  const days = [];
  let cursor = start;
  let scan = 0;
  while (days.length < total && scan < 70) {
    if (!hidden.has(parseISO(cursor).getDay())) days.push(cursor);
    cursor = addDays(cursor, 1);
    scan += 1;
  }
  const events = agendaFilteredEvents();
  const selectedMonth = firstDate.getMonth();
  let html = `<div class="month-grid" style="--month-cols:${weekdays.length}">`;
  weekdays.forEach(day => { html += `<div class="month-weekday">${WEEKDAYS[day]}</div>`; });
  days.forEach(date => {
    const d = parseISO(date);
    const outside = d.getMonth() !== selectedMonth;
    const dayEvents = events.filter(e => e.date === date);
    const dots = [...new Set(dayEvents.map(e => e.type))];
    const pros = [...new Set(dayEvents.map(e => e.professional).filter(Boolean))].slice(0, 5);
    html += `<button class="month-day ${outside ? 'is-outside' : ''} ${date === TODAY ? 'is-today' : ''} ${date === state.agendaDate ? 'is-selected' : ''}" data-action="agenda-day" data-date="${date}" type="button" aria-label="${d.getDate()}: ${dayEvents.length} compromissos">
      <span class="month-day-num">${d.getDate()}</span>
      <span class="month-dots">${dots.map(type => `<span class="month-dot ${type}"></span>`).join('')}${dayEvents.length ? `<span class="month-count">${dayEvents.length}</span>` : ''}</span>
      ${pros.length ? `<span class="month-pros" aria-hidden="true">${pros.map(name => `<i style="background:${toneVar(sissProfessionalTone(name))}" title="${esc(name)}"></i>`).join('')}</span>` : ''}
    </button>`;
  });
  html += `</div>`;
  return html;
}
/* A Agenda abre na agenda própria do Jaci. A visão antiga, que junta as
   agendas do SISS, fica a um clique e continua sendo a mesma tela. */
function renderAgenda() {
  if (state.agendaMode !== 'siss' && typeof apRenderAgenda === 'function') return apRenderAgenda();
  return renderAgendaSiss();
}

function renderAgendaSiss() {
  const typeOptions = [['todos', 'Todos os tipos'], ...Object.entries(EVENT_META).map(([key, meta]) => [key, meta.label])];
  const filtered = agendaFilteredEvents();
  const weekStart = mondayOf(state.agendaDate);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  return `<div class="page">
    ${pageHeader({
      eyebrow: 'Agenda única da equipe',
      title: 'Agenda da equipe',
      description: 'Visitas, consultas, exames, grupos e reuniões no mesmo lugar. A capacidade e as exceções vêm do plano de cuidado.',
      actions: `<button class="btn btn-secondary" data-action="ap-mode-propria" type="button">${icon('calendar')}Minha agenda</button>
        <button class="btn btn-primary" data-action="new-appointment" type="button">${icon('plus')}Novo compromisso</button>`
    })}

    <div class="card card-pad" style="margin-bottom:1.1rem">
      <div class="toolbar" style="margin-bottom:0">
        <div class="row">
          <button class="icon-btn" data-action="agenda-prev" type="button" aria-label="Período anterior">${icon('chevron-left')}</button>
          <button class="icon-btn" data-action="agenda-next" type="button" aria-label="Próximo período">${icon('chevron-right')}</button>
          <button class="btn btn-secondary btn-sm" data-action="agenda-today" type="button">Hoje</button>
        </div>
        <strong style="font-size:.92rem">${agendaLabel()}</strong>
        <span class="spacer"></span>
        <div class="segmented" role="group" aria-label="Visualização da agenda">
          <button class="${state.agendaView === 'dia' ? 'is-active' : ''}" data-action="agenda-view" data-view="dia" type="button">Dia</button>
          <button class="${state.agendaView === 'semana' ? 'is-active' : ''}" data-action="agenda-view" data-view="semana" type="button">Semana</button>
        </div>
        <button class="btn btn-sm agenda-saturday-toggle ${state.settings.hideSaturday ? 'btn-ghost' : 'btn-secondary'}" data-action="agenda-toggle-saturday" type="button" aria-pressed="${state.settings.hideSaturday ? 'false' : 'true'}" title="${state.settings.hideSaturday ? 'Mostrar sábado' : 'Ocultar sábado'}">Sáb</button>
        <button class="btn btn-sm agenda-sunday-toggle ${state.settings.hideSunday ? 'btn-ghost' : 'btn-secondary'}" data-action="agenda-toggle-sunday" type="button" aria-pressed="${state.settings.hideSunday ? 'false' : 'true'}" title="${state.settings.hideSunday ? 'Mostrar domingo' : 'Ocultar domingo'}">Dom</button>
        <select class="select" data-agenda-type aria-label="Filtrar por tipo">
          ${typeOptions.map(([value, label]) => `<option value="${value}" ${state.agendaType === value ? 'selected' : ''}>${esc(label)}</option>`).join('')}
        </select>
      </div>
    </div>

    <section class="card siss-pros-card ${state.sissProsOpen ? 'is-open' : 'is-collapsed'}" aria-labelledby="siss-pros-title">
      <div class="siss-pros-head">
        <div class="siss-pros-title">
          <span class="stat-icon blue">${icon('link')}</span>
          <div>
            <h2 id="siss-pros-title">Agendas do SISS</h2>
            <p>${state.agendaProfessionals.length ? `${state.agendaProfessionals.length} ${state.agendaProfessionals.length === 1 ? 'profissional escolhido' : 'profissionais escolhidos'} • ${filtered.length} compromissos no período` : 'Escolha os profissionais para juntar as agendas do SissOnline nesta tela.'}</p>
          </div>
        </div>
        <div class="siss-pros-actions">
          <span class="credential-status">${sissPreviewActive() ? `${icon('info')}Prévia local ${agendaCoverageLabel()} • ${agendaActiveCount()} ${agendaActiveCount() === 1 ? 'profissional' : 'profissionais'} com agenda entre ${agendaActiveWindowLabel()}` : `${icon('check-circle')}${state.largeBase ? 'Agenda local do SISS' : 'Agenda de demonstração'}`}</span>
          <button class="btn btn-ghost btn-sm" data-action="siss-pros-toggle" type="button" aria-expanded="${state.sissProsOpen ? 'true' : 'false'}" aria-controls="siss-pro-grid">${icon(state.sissProsOpen ? 'chevron-up' : 'chevron-down')}${state.sissProsOpen ? 'Recolher' : 'Escolher profissionais'}</button>
        </div>
      </div>
      <div class="siss-pro-grid" id="siss-pro-grid" ${state.sissProsOpen ? '' : 'hidden'}>
        ${agendaProfessionalList()
          .slice()
          .sort((a, b) => {
            const sa = specialtyLabel(a.specialty || a.role) || '';
            const sb = specialtyLabel(b.specialty || b.role) || '';
            return sa.localeCompare(sb, 'pt-BR') || a.name.localeCompare(b.name, 'pt-BR');
          })
          .map(agendaProButton).join('')}
      </div>
      <div class="siss-pros-foot">
        <span class="small muted">${state.agendaProfessionals.length ? `${state.agendaProfessionals.length} ${state.agendaProfessionals.length === 1 ? 'profissional' : 'profissionais'} na agenda • ${filtered.length} compromissos no período` : 'Toda a equipe na agenda • as agendas do SISS continuam disponíveis offline'}</span>
        <span class="spacer"></span>
        ${state.agendaProfessionals.length ? `<button class="btn btn-ghost btn-sm" data-action="agenda-pro-clear" type="button">${icon('users')}Ver toda a equipe</button>` : `<button class="btn btn-ghost btn-sm" data-action="agenda-pro-all" type="button">${icon('check')}Selecionar os do SISS</button>`}
        <button class="btn btn-ghost btn-sm" data-action="agenda-pro-suggest" type="button">${icon('sparkles')}Sugerir quem tem agenda</button>
        <button class="btn btn-secondary btn-sm" data-action="siss-sync" type="button">${icon('refresh')}Buscar agora</button>
      </div>
    </section>

    <div class="agenda-layout">
      <section class="card agenda-card">
        <div class="agenda-card-head">
          <div>
            <h2>${sissPreviewActive() ? 'Semana real do SISS' : state.agendaView === 'semana' ? 'Semana de cuidado' : state.agendaView === 'mes' ? 'Visão do mês' : 'Compromissos do dia'}</h2>
            <p>${filtered.length} compromissos no período • ${esc(agendaProsLabel())}</p>
          </div>
          <div class="agenda-head-actions">
            ${sissPreviewActive() ? sissPreviewLegend() : `<div class="chip-row">
              ${tag('Visita', 'green')}${tag('Consulta', 'blue')}${tag('Exame', 'amber')}${tag('Grupo', 'clay')}${tag('Reunião', 'purple')}
            </div>`}
            ${sissAgendaHasEvents() && !state.largeBase ? `<button class="btn ${sissPreviewActive() ? 'btn-secondary' : 'btn-ghost'} btn-sm" data-action="agenda-siss-preview" type="button" aria-pressed="${sissPreviewActive() ? 'true' : 'false'}">${icon(state.agendaSissPreview ? 'calendar' : 'link')}${sissPreviewActive() ? 'Voltar à demonstração' : 'Prévia com agendas do SISS'}</button>` : ''}
          </div>
        </div>
        ${sissPreviewActive() ? `<div class="agenda-preview-note">${icon('info')}<span><strong>Prévia local.</strong> ${filtered.length} consultas de ${agendaCoverageLabel()}, lidas dos relatórios do SISS neste computador — a agenda mostra os agendamentos e os atendimentos (inclusive a ficha AT0008 e a demanda espontânea) dos últimos 30 dias. Só aparecem aqui os profissionais com movimento nessa janela; use <strong>Buscar agora</strong> para trazer todas as agendas do SISS.</span></div>` : ''}
        ${state.agendaView === 'semana' ? `<div class="week-scroll ${sissPreviewActive() ? 'is-preview' : ''}">${renderWeekGrid()}</div>` : ''}
        ${state.agendaView === 'dia' ? dayList(state.agendaDate) : ''}
        ${state.agendaView === 'mes' ? `<div style="padding:.9rem">${renderMonthGrid()}</div><div style="border-top:1px solid var(--line)">${dayList(state.agendaDate)}</div>` : ''}
      </section>

      <aside class="agenda-rail">
        <section class="rail-card">
          <div class="rail-card-head"><div><h2>Capacidade da semana</h2><p>Utilizadas, com impedimento e disponíveis</p></div>${(() => { const me = typeof currentProfessional === 'function' ? currentProfessional() : null; const area = me ? String(me.team || '').trim() : ''; return tag(area || 'Sem área', area ? 'green' : 'gray'); })()}</div>
          <div class="rail-card-body">
            <div class="capacity-list">
              ${weekDays
                .filter(date => !(state.settings.hideSunday && parseISO(date).getDay() === 0))
                .filter(date => !(state.settings.hideSaturday && parseISO(date).getDay() === 6))
                .map(date => {
                const d = parseISO(date);
                /* Esta é a Agenda do SISS: a barra reflete a agenda real que
                   está na tela. A capacidade da Minha agenda tem a própria
                   tela e não pode sobrescrever os números do SISS — era isso
                   que deixava a semana com os mesmos totais e sem movimento. */
                const dayEvents = filtered.filter(e => e.date === date);
                const profissionalVisivel = nome => agendaProfessionalMatches(nome);
                const impedimento = /CANCELAD|FALTOU|FALTA\b|TRANSFERID|N.O REALIZAD|IMPEDIMENT|BLOQUE|MANUTEN/i;
                const used = dayEvents.filter(e => !impedimento.test(String(e.sissStatus || ''))).length;
                const blockedEvents = dayEvents.filter(e => impedimento.test(String(e.sissStatus || ''))).length;
                const freeSlots = typeof sissAgendaSlots === 'function' ? (sissAgendaSlots(date) || []).filter(vaga => profissionalVisivel(vaga.professional)).length : 0;
                const blockedSlots = typeof sissAgendaImpediments === 'function' ? (sissAgendaImpediments(date) || []).filter(vaga => profissionalVisivel(vaga.professional)).length : 0;
                const blocked = blockedEvents + blockedSlots;
                const total = used + blocked + freeSlots;
                const pct = n => (total > 0 ? Math.round((n / total) * 100) : 0);
                const parts = total > 0
                  ? `${used ? `<span class="cap-used" style="width:${pct(used)}%"></span>` : ''}${blocked ? `<span class="cap-impediment" style="width:${pct(blocked)}%"></span>` : ''}${freeSlots ? `<span class="cap-free" style="width:${pct(freeSlots)}%"></span>` : ''}`
                  : '';
                const detalhe = total > 0
                  ? `${used} utilizada${used === 1 ? '' : 's'} • ${blocked} com impedimento • ${freeSlots} dispon${freeSlots === 1 ? 'ível' : 'íveis'}`
                  : `${used} compromisso${used === 1 ? '' : 's'}, sem grade de vagas neste dia`;
                return `<div class="capacity-row">
                  <span class="capacity-day">${WEEKDAYS[d.getDay()]} ${String(d.getDate()).padStart(2, '0')}</span>
                  <span class="capacity-bar" title="${esc(detalhe)}">${parts}</span>
                  <span class="capacity-value" title="${esc(detalhe)}">${total > 0 ? `${used}/${total}` : `${used}`}</span>
                </div>`;
              }).join('')}
            </div>
            <div class="divider"></div>
            <div class="row small muted">${icon('info')} ${(() => {
              if (typeof apClosureFor === 'function') {
                const closure = weekDays.map(dia => apClosureFor(dia)).find(Boolean);
                if (closure) return esc(`${closure.reason || 'Fechamento na agenda própria'}${closure.note ? `: ${closure.note}` : ''}.`);
              }
              return 'A barra soma o que está marcado, o que ficou impedido e as vagas livres que o SISS informou. Sem grade de vagas, aparece só a quantidade de compromissos — nada é inventado.';
            })()}</div>
          </div>
        </section>

        <section class="rail-card">
          <div class="rail-card-head"><div><h2>Próximas vagas</h2><p>Encaixes e visitas</p></div></div>
          <div class="rail-card-body">
            <div class="slot-list">
              ${state.largeBase ? '<div class="note">As vagas aparecem quando a agenda real do SISS estiver sincronizada. O Jaci não inventa horários livres.</div>' : `<div class="slot-item">
                <span class="mini-dot" style="background:var(--green)"></span>
                <span class="slot-copy"><strong>25/11 • 11h00</strong><span>Visita domiciliar • ${esc((() => { const me = typeof currentProfessional === 'function' ? currentProfessional() : null; return me ? String(me.name || '').trim().split(/\s+/)[0] : ''; })())}</span></span>
                <button class="btn btn-ghost btn-sm" data-action="find-slot" type="button">Usar</button>
              </div>
              <div class="slot-item">
                <span class="mini-dot" style="background:var(--blue)"></span>
                <span class="slot-copy"><strong>26/11 • 10h30</strong><span>Consulta • sala 2</span></span>
                <button class="btn btn-ghost btn-sm" data-action="find-slot" type="button">Usar</button>
              </div>
              <div class="slot-item">
                <span class="mini-dot" style="background:var(--clay)"></span>
                <span class="slot-copy"><strong>27/11 • 08h30</strong><span>Visita domiciliar • Sandra</span></span>
                <button class="btn btn-ghost btn-sm" data-action="find-slot" type="button">Usar</button>
              </div>`}
            </div>
            ${state.largeBase ? '' : `<button class="btn btn-secondary btn-sm btn-block" data-action="find-slot" type="button" style="margin-top:.6rem">${icon('search')}Encontrar a melhor vaga</button>`}
          </div>
        </section>

        <section class="rail-card">
          <div class="rail-card-head"><div><h2>Exceções</h2><p>Datas que alteram a agenda</p></div><button class="icon-btn icon-btn-sm" data-action="agenda-exception-add" type="button" aria-label="Adicionar exceção na agenda">${icon('plus')}</button></div>
          <div class="rail-card-body">
            ${AGENDA_EXCEPTIONS.map((item, index) => {
              const d = parseISO(item.date);
              return `<div class="exception-row">
                <span class="exception-date"><strong>${String(d.getDate()).padStart(2, '0')}</strong><span>${MONTHS_SHORT[d.getMonth()]}</span></span>
                <span class="exception-copy"><strong>${esc(item.title)}</strong><span>${esc(item.detail)}</span></span>
                <button class="icon-btn icon-btn-sm is-danger" data-action="agenda-exception-remove" data-index="${index}" type="button" aria-label="Remover a exceção ${esc(item.title)}">${icon('trash')}</button>
              </div>`;
            }).join('')}
            <button class="btn btn-ghost btn-sm btn-block" data-action="agenda-exception-add" type="button" style="margin-top:.5rem">${icon('plus')}Adicionar exceção</button>
          </div>
        </section>

        <section class="rail-card">
          <div class="rail-card-head"><div><h2>Horizonte de cuidado</h2><p>Planejamento dos próximos 90 dias</p></div></div>
          <div class="rail-card-body">
            <div class="quality-top"><strong>23</strong><span>pessoas no horizonte</span></div>
            ${progressBar(78, 'purple')}
            <div class="quality-legend" style="margin-top:.4rem"><span>2 sem vaga</span><span>5 prioridade 1</span></div>
            <button class="btn btn-ghost btn-sm btn-block" data-report="r4" type="button" style="margin-top:.5rem">Abrir programação ${icon('arrow-right')}</button>
          </div>
        </section>
      </aside>
    </div>
  </div>`;
}
