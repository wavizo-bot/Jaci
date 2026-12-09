'use strict';

/* ============================================================
   Ícones da Lua — 12 estilos artísticos + o clássico
   ============================================================
   Cada estilo desenha a fase atual da Lua em SVG. O mesmo desenho
   aparece na marca da barra lateral e no seletor de Aparência.
   Nada depende de internet: são vetores gerados aqui.
   ============================================================ */

const MOON_ICON_STYLES = [
  { id: 'aleatorio', label: 'Aleatório', note: 'Escolhe um estilo diferente a cada dia.' },
  { id: 'classico', label: 'Clássico', note: 'A lua simples, na cor do texto.' },
  { id: 'surrealismo', label: 'Surrealismo', note: 'Símbolos oníricos, ouro e índigo.' },
  { id: 'rococo', label: 'Rococó', note: 'Volutas douradas e tons pastel.' },
  { id: 'romantismo', label: 'Romantismo', note: 'Luar dramático sobre o mar.' },
  { id: 'impressionismo', label: 'Impressionismo', note: 'Pinceladas curtas e vibrantes.' },
  { id: 'tropicalismo', label: 'Tropicalismo', note: 'Verde, amarelo e terracota.' },
  { id: 'art-deco', label: 'Art Déco', note: 'Geometria simétrica em ouro.' },
  { id: 'linoleogravura', label: 'Linoleogravura', note: 'Alto contraste, tinta e creme.' },
  { id: 'astrolabio', label: 'Astrolábio', note: 'Anéis, graus e órbitas.' },
  { id: 'art-nouveau', label: 'Art Nouveau', note: 'Curvas orgânicas e halo.' },
  { id: 'pop-art', label: 'Pop Art', note: 'Contornos grossos e cores primárias.' },
  { id: 'dadaismo', label: 'Dadaísmo', note: 'Colagem, recortes e contraste.' },
  { id: 'xilogravura', label: 'Xilogravura', note: 'Hachuras finas e papel antigo.' }
];

/* Seletor de luas usado nas Configurações e na abertura do programa.
   A opção Aleatório aparece primeiro e mostra a lua sorteada para hoje. */
function moonPickerHtml(selecionada, action = 'moon-style-set') {
  return `<div class="moon-styles">
    ${MOON_ICON_STYLES.map(style => `<button class="moon-style ${selecionada === style.id ? 'is-active' : ''}" data-action="${action}" data-moon-style="${style.id}" type="button" title="${esc(style.note)}">
      <span class="moon-style-art">${moonIconSvg(style.id === 'aleatorio' ? activeMoonStyle() : style.id, moonPhaseIndex(new Date()), `preview-${style.id}`)}</span>
      <strong>${esc(style.label)}</strong>
    </button>`).join('')}
  </div>`;
}

function moonLitPath(phaseIndex, cx, cy, r) {
  const top = `${cx},${cy - r}`;
  const bottom = `${cx},${cy + r}`;
  switch (phaseIndex) {
    case 0: return '';
    case 1: return `M ${top} A ${r} ${r} 0 0 1 ${bottom} A ${r * 0.48} ${r} 0 0 0 ${top} Z`;
    case 2: return `M ${top} A ${r} ${r} 0 0 1 ${bottom} L ${top} Z`;
    case 3: return `M ${top} A ${r} ${r} 0 0 1 ${bottom} A ${r * 0.48} ${r} 0 0 1 ${top} Z`;
    case 4: return `M ${cx - r},${cy} A ${r} ${r} 0 1 0 ${cx + r},${cy} A ${r} ${r} 0 1 0 ${cx - r},${cy} Z`;
    case 5: return `M ${top} A ${r} ${r} 0 0 0 ${bottom} A ${r * 0.48} ${r} 0 0 0 ${top} Z`;
    case 6: return `M ${top} A ${r} ${r} 0 0 0 ${bottom} L ${top} Z`;
    case 7: return `M ${top} A ${r} ${r} 0 0 0 ${bottom} A ${r * 0.48} ${r} 0 0 1 ${top} Z`;
    default: return '';
  }
}

function moonIconSvg(styleId, phaseIndex, seed) {
  const id = String(styleId || 'classico');
  const fase = ((Number(phaseIndex) || 0) % 8 + 8) % 8;
  const marca = String(seed || 'icone').replace(/[^a-z0-9-]/gi, '');

  if (id === 'classico') {
    const desenhos = [
      '',
      '<path d="M20 7A13 13 0 0 0 20 33A5.2 13 0 0 0 20 7Z" fill="currentColor"/>',
      '<path d="M20 7A13 13 0 0 0 20 33Z" fill="currentColor"/>',
      '<path d="M20 7A13 13 0 0 0 20 33A7.6 13 0 0 1 20 7Z" fill="currentColor"/>',
      '<circle cx="20" cy="20" r="13" fill="currentColor"/>',
      '<path d="M20 7A13 13 0 0 1 20 33A7.6 13 0 0 0 20 7Z" fill="currentColor"/>',
      '<path d="M20 7A13 13 0 0 1 20 33Z" fill="currentColor"/>',
      '<path d="M20 7A13 13 0 0 1 20 33A5.2 13 0 0 1 20 7Z" fill="currentColor"/>'
    ];
    return `<svg viewBox="0 0 40 40" width="100%" height="100%" aria-hidden="true">
      ${desenhos[fase]}
    </svg>`;
  }

  const uid = `${id}-${fase}-${marca}`;
  const cx = 60;
  const cy = 58;
  const r = 24;
  const lit = moonLitPath(fase, cx, cy, r);

  if (id === 'surrealismo') {
    const dripOffset = [0, 8, 4, -5, 0, -6, -4, -8][fase];
    const eyeOpen = fase !== 0;
    return `
      <svg viewBox="0 0 120 120" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <radialGradient id="sur-bg-${uid}" cx="50%" cy="45%" r="65%">
            <stop offset="0%" stop-color="#1e1b4b"/>
            <stop offset="100%" stop-color="#070913"/>
          </radialGradient>
          <linearGradient id="sur-gold-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fef3c7"/>
            <stop offset="55%" stop-color="#f59e0b"/>
            <stop offset="100%" stop-color="#b45309"/>
          </linearGradient>
        </defs>
        <rect width="120" height="120" fill="url(#sur-bg-${uid})"/>
        <circle cx="60" cy="58" r="44" fill="none" stroke="#f59e0b" stroke-width="0.6" stroke-dasharray="2 3" opacity="0.55"/>
        <circle cx="60" cy="58" r="35" fill="none" stroke="#94a3b8" stroke-width="0.5" opacity="0.35"/>
        <line x1="12" y1="58" x2="108" y2="58" stroke="#f59e0b" stroke-width="0.4" opacity="0.3"/>
        <line x1="60" y1="10" x2="60" y2="106" stroke="#f59e0b" stroke-width="0.4" opacity="0.3"/>
        <path d="M 18 76 Q 34 69 48 75 T 82 74 T 104 78" fill="none" stroke="#cbd5e1" stroke-width="1.2" opacity="0.45"/>
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="#0f172a" stroke="#f59e0b" stroke-width="1"/>
        ${lit ? `<path d="${lit}" fill="url(#sur-gold-${uid})"/>` : ''}
        <path d="M ${cx + dripOffset} ${cy + r - 1} Q ${cx + dripOffset + 2} ${cy + r + 10} ${cx + dripOffset} ${cy + r + 15} Q ${cx + dripOffset - 2} ${cy + r + 10} ${cx + dripOffset} ${cy + r - 1}" fill="#fbbf24" opacity="0.85"/>
        ${eyeOpen ? `
          <g transform="translate(${cx}, ${cy})">
            <path d="M -11 0 Q 0 -7 11 0 Q 0 7 -11 0 Z" fill="#090d1f" stroke="#fef3c7" stroke-width="1"/>
            <circle cx="0" cy="0" r="3.2" fill="#f59e0b"/>
            <circle cx="0" cy="0" r="1.3" fill="#090d1f"/>
          </g>
        ` : `
          <g transform="translate(${cx}, ${cy})">
            <path d="M -10 -1 Q 0 6 10 -1" fill="none" stroke="#fbbf24" stroke-width="1.2"/>
          </g>
        `}
        <path d="M 26 26 L 27.5 30.5 L 32 32 L 27.5 33.5 L 26 38 L 24.5 33.5 L 20 32 L 24.5 30.5 Z" fill="#fef3c7" opacity="0.85"/>
      </svg>`;
  }

  if (id === 'rococo') {
    const rRococo = 20;
    const litRococo = moonLitPath(fase, cx, cy, rRococo);
    return `
      <svg viewBox="0 0 120 120" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <radialGradient id="roc-bg-${uid}" cx="50%" cy="45%" r="65%">
            <stop offset="0%" stop-color="#fff5f5"/>
            <stop offset="65%" stop-color="#f5e1e4"/>
            <stop offset="100%" stop-color="#e2c6cc"/>
          </radialGradient>
          <linearGradient id="roc-gold-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#d4af37"/>
            <stop offset="50%" stop-color="#f3e5ab"/>
            <stop offset="100%" stop-color="#996515"/>
          </linearGradient>
        </defs>
        <rect width="120" height="120" fill="url(#roc-bg-${uid})"/>
        <path d="M 60 12 C 84 12, 106 30, 104 56 C 102 82, 85 106, 60 106 C 34 106, 15 84, 17 56 C 19 30, 38 14, 60 12 Z" fill="none" stroke="url(#roc-gold-${uid})" stroke-width="2.2"/>
        <path d="M 24 38 C 12 28, 22 14, 36 22 C 44 26, 36 36, 28 31" fill="none" stroke="#b08d57" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M 96 38 C 108 28, 98 14, 84 22 C 76 26, 84 36, 92 31" fill="none" stroke="#b08d57" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M 22 76 C 10 88, 22 104, 38 95 C 46 90, 38 80, 30 85" fill="none" stroke="#b08d57" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M 98 76 C 110 88, 98 104, 82 95 C 74 90, 82 80, 90 85" fill="none" stroke="#b08d57" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M 52 14 Q 60 5 68 14 Q 60 19 52 14 Z" fill="#d4af37"/>
        <circle cx="${cx}" cy="${cy}" r="${rRococo}" fill="#cfa7b0" stroke="#996515" stroke-width="1.1"/>
        ${litRococo ? `<path d="${litRococo}" fill="#fffdf7" stroke="#b08d57" stroke-width="0.6"/>` : ''}
      </svg>`;
  }

  if (id === 'romantismo') {
    const rRom = 21;
    const litRom = moonLitPath(fase, cx, 44, rRom);
    const glow = [0.12, 0.25, 0.35, 0.48, 0.65, 0.48, 0.35, 0.25][fase];
    return `
      <svg viewBox="0 0 120 120" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <linearGradient id="rom-sky-${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#090d16"/>
            <stop offset="55%" stop-color="#1e293b"/>
            <stop offset="100%" stop-color="#334155"/>
          </linearGradient>
          <radialGradient id="rom-halo-${uid}" cx="50%" cy="36%" r="48%">
            <stop offset="0%" stop-color="#e2e8f0" stop-opacity="${glow}"/>
            <stop offset="100%" stop-color="#0f172a" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <rect width="120" height="120" fill="url(#rom-sky-${uid})"/>
        <rect width="120" height="120" fill="url(#rom-halo-${uid})"/>
        <circle cx="${cx}" cy="44" r="${rRom}" fill="#111827" stroke="#475569" stroke-width="0.6"/>
        ${litRom ? `<path d="${litRom}" fill="#f8fafc"/>` : ''}
        <path d="M 8 52 Q 28 45 45 51 T 84 49 T 114 54 L 114 63 L 8 63 Z" fill="#0f172a" opacity="0.55"/>
        <path d="M 0 86 L 24 67 L 44 79 L 68 63 L 92 78 L 120 66 L 120 92 L 0 92 Z" fill="#0b1120"/>
        <rect x="0" y="88" width="120" height="32" fill="#060911"/>
        ${fase !== 0 ? `
          <line x1="54" y1="92" x2="66" y2="92" stroke="#e2e8f0" stroke-width="1.3" opacity="0.6"/>
          <line x1="50" y1="97" x2="70" y2="97" stroke="#cbd5e1" stroke-width="1.5" opacity="0.45"/>
          <line x1="46" y1="103" x2="74" y2="103" stroke="#94a3b8" stroke-width="1.6" opacity="0.35"/>
        ` : ''}
      </svg>`;
  }

  if (id === 'impressionismo') {
    const clipId = `imp-clip-${uid}`;
    return `
      <svg viewBox="0 0 120 120" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <clipPath id="${clipId}">
            ${lit ? `<path d="${lit}"/>` : '<circle cx="0" cy="0" r="0"/>'}
          </clipPath>
        </defs>
        <rect width="120" height="120" fill="#1d356b"/>
        <g stroke-linecap="round">
          <line x1="10" y1="16" x2="26" y2="14" stroke="#2b4c9b" stroke-width="5"/>
          <line x1="34" y1="12" x2="54" y2="15" stroke="#4338ca" stroke-width="5"/>
          <line x1="68" y1="14" x2="88" y2="12" stroke="#2563eb" stroke-width="5"/>
          <line x1="94" y1="18" x2="112" y2="16" stroke="#4f46e5" stroke-width="5"/>
          <line x1="12" y1="32" x2="30" y2="30" stroke="#3b82f6" stroke-width="5"/>
          <line x1="88" y1="34" x2="108" y2="31" stroke="#6366f1" stroke-width="5"/>
          <line x1="8" y1="54" x2="26" y2="56" stroke="#4f46e5" stroke-width="5"/>
          <line x1="92" y1="52" x2="112" y2="55" stroke="#3b82f6" stroke-width="5"/>
          <line x1="14" y1="78" x2="34" y2="75" stroke="#6d28d9" stroke-width="5"/>
          <line x1="86" y1="76" x2="108" y2="79" stroke="#2563eb" stroke-width="5"/>
          <line x1="10" y1="98" x2="32" y2="96" stroke="#312e81" stroke-width="6"/>
          <line x1="40" y1="102" x2="64" y2="99" stroke="#4338ca" stroke-width="5"/>
          <line x1="72" y1="100" x2="96" y2="103" stroke="#2563eb" stroke-width="5"/>
          <line x1="36" y1="30" x2="46" y2="26" stroke="#a78bfa" stroke-width="3.5" opacity="0.7"/>
          <line x1="74" y1="27" x2="84" y2="32" stroke="#c4b5fd" stroke-width="3.5" opacity="0.7"/>
        </g>
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="#2e266d" opacity="0.85"/>
        ${lit ? `
          <g clip-path="url(#${clipId})">
            <rect x="30" y="30" width="60" height="60" fill="#fef08a"/>
            <line x1="36" y1="40" x2="84" y2="38" stroke="#fde047" stroke-width="5" stroke-linecap="round"/>
            <line x1="36" y1="50" x2="84" y2="52" stroke="#fef9c3" stroke-width="5" stroke-linecap="round"/>
            <line x1="36" y1="64" x2="84" y2="62" stroke="#facc15" stroke-width="5" stroke-linecap="round"/>
          </g>
        ` : ''}
      </svg>`;
  }

  if (id === 'tropicalismo') {
    const rTrop = 22;
    const litTrop = moonLitPath(fase, cx, cy, rTrop);
    return `
      <svg viewBox="0 0 120 120" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect width="120" height="120" fill="#064e3b"/>
        <path d="M 0 0 L 72 0 C 66 28, 34 26, 28 54 C 22 82, 0 74, 0 92 Z" fill="#1d4ed8"/>
        <path d="M 120 120 L 42 120 C 52 94, 84 98, 92 70 C 100 42, 120 50, 120 26 Z" fill="#c2410c"/>
        <path d="M 0 96 Q 32 82 60 98 T 120 92 L 120 120 L 0 120 Z" fill="#047857"/>
        <path d="M 18 76 C 14 54, 28 38, 44 42 C 34 52, 30 66, 36 80 Z" fill="#10b981"/>
        <circle cx="${cx}" cy="${cy}" r="31" fill="none" stroke="#facc15" stroke-width="2.2" stroke-dasharray="6 4"/>
        <circle cx="${cx}" cy="${cy}" r="${rTrop}" fill="#1e1b4b" stroke="#facc15" stroke-width="1.5"/>
        ${litTrop ? `<path d="${litTrop}" fill="#facc15"/>` : ''}
        <path d="M 60 14 L 62.5 20.5 L 69 23 L 62.5 25.5 L 60 32 L 57.5 25.5 L 51 23 L 57.5 20.5 Z" fill="#fef08a"/>
      </svg>`;
  }

  if (id === 'art-deco') {
    const rDeco = 21;
    const litDeco = moonLitPath(fase, cx, cy, rDeco);
    return `
      <svg viewBox="0 0 120 120" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <linearGradient id="deco-gold-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fde68a"/>
            <stop offset="50%" stop-color="#d97706"/>
            <stop offset="100%" stop-color="#fef3c7"/>
          </linearGradient>
        </defs>
        <rect width="120" height="120" fill="#070d19"/>
        <rect x="8" y="8" width="104" height="104" fill="none" stroke="url(#deco-gold-${uid})" stroke-width="1.4"/>
        <g stroke="url(#deco-gold-${uid})" stroke-width="1" opacity="0.75">
          <line x1="60" y1="13" x2="60" y2="107"/>
          <line x1="13" y1="58" x2="107" y2="58"/>
          <line x1="22" y1="20" x2="98" y2="96"/>
          <line x1="98" y1="20" x2="22" y2="96"/>
        </g>
        <polygon points="60,16 102,58 60,100 18,58" fill="#0b1324" stroke="url(#deco-gold-${uid})" stroke-width="1.4"/>
        <circle cx="${cx}" cy="${cy}" r="31" fill="#070d19" stroke="url(#deco-gold-${uid})" stroke-width="1.2"/>
        <circle cx="${cx}" cy="${cy}" r="${rDeco}" fill="#111c33" stroke="url(#deco-gold-${uid})" stroke-width="1.3"/>
        ${litDeco ? `<path d="${litDeco}" fill="url(#deco-gold-${uid})"/>` : ''}
      </svg>`;
  }

  if (id === 'linoleogravura') {
    const rLino = 23;
    const litLino = moonLitPath(fase, cx, cy, rLino);
    return `
      <svg viewBox="0 0 120 120" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect width="120" height="120" fill="#f5efe0"/>
        <rect x="7" y="7" width="106" height="106" rx="6" fill="#141413"/>
        <g stroke="#f5efe0" stroke-width="2.4" stroke-linecap="round">
          <line x1="60" y1="14" x2="60" y2="25"/>
          <line x1="60" y1="91" x2="60" y2="103"/>
          <line x1="15" y1="58" x2="27" y2="58"/>
          <line x1="93" y1="58" x2="105" y2="58"/>
          <line x1="27" y1="25" x2="36" y2="34"/>
          <line x1="93" y1="25" x2="84" y2="34"/>
          <line x1="27" y1="91" x2="36" y2="82"/>
          <line x1="93" y1="91" x2="84" y2="82"/>
        </g>
        <circle cx="${cx}" cy="${cy}" r="29" fill="none" stroke="#f5efe0" stroke-width="2.2" stroke-dasharray="10 4"/>
        <circle cx="${cx}" cy="${cy}" r="${rLino}" fill="#141413" stroke="#f5efe0" stroke-width="2.6"/>
        ${litLino ? `<path d="${litLino}" fill="#f5efe0"/>` : ''}
        <polygon points="33,44 35,48 39,50 35,52 33,56 31,52 27,50 31,48" fill="#f5efe0"/>
      </svg>`;
  }

  if (id === 'astrolabio') {
    const rAstro = 19;
    const litAstro = moonLitPath(fase, cx, cy, rAstro);
    const pointerAngle = fase * 45;
    return `
      <svg viewBox="0 0 120 120" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <radialGradient id="astro-bg-${uid}" cx="50%" cy="50%" r="65%">
            <stop offset="0%" stop-color="#172554"/>
            <stop offset="100%" stop-color="#060b19"/>
          </radialGradient>
        </defs>
        <rect width="120" height="120" fill="url(#astro-bg-${uid})"/>
        <circle cx="60" cy="58" r="48" fill="none" stroke="#d4af37" stroke-width="1.6"/>
        <circle cx="60" cy="58" r="43" fill="none" stroke="#b45309" stroke-width="1" stroke-dasharray="1.5 2.5"/>
        <circle cx="63" cy="55" r="34" fill="none" stroke="#f59e0b" stroke-width="0.9" opacity="0.85"/>
        <line x1="8" y1="58" x2="112" y2="58" stroke="#d4af37" stroke-width="0.7" opacity="0.65"/>
        <line x1="60" y1="6" x2="60" y2="110" stroke="#d4af37" stroke-width="0.7" opacity="0.65"/>
        <g transform="rotate(${pointerAngle}, 60, 58)">
          <line x1="60" y1="12" x2="60" y2="104" stroke="#fbbf24" stroke-width="1.1"/>
          <polygon points="60,10 63,17 57,17" fill="#fbbf24"/>
        </g>
        <circle cx="${cx}" cy="${cy}" r="${rAstro}" fill="#090f24" stroke="#d4af37" stroke-width="1.3"/>
        ${litAstro ? `<path d="${litAstro}" fill="#fef3c7" stroke="#d4af37" stroke-width="0.5"/>` : ''}
      </svg>`;
  }

  if (id === 'art-nouveau') {
    const rNouveau = 20;
    const litNouveau = moonLitPath(fase, cx, cy, rNouveau);
    return `
      <svg viewBox="0 0 120 120" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <radialGradient id="nouv-bg-${uid}" cx="50%" cy="45%" r="65%">
            <stop offset="0%" stop-color="#064e3b"/>
            <stop offset="65%" stop-color="#042f2e"/>
            <stop offset="100%" stop-color="#02171b"/>
          </radialGradient>
          <linearGradient id="nouv-gold-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fef3c7"/>
            <stop offset="50%" stop-color="#eab308"/>
            <stop offset="100%" stop-color="#b45309"/>
          </linearGradient>
        </defs>
        <rect width="120" height="120" fill="url(#nouv-bg-${uid})"/>
        <path d="M 16 108 L 16 54 A 44 44 0 0 1 104 54 L 104 108 Z" fill="#06373a" stroke="url(#nouv-gold-${uid})" stroke-width="1.6"/>
        <circle cx="${cx}" cy="${cy}" r="33" fill="none" stroke="url(#nouv-gold-${uid})" stroke-width="1.8"/>
        <path d="M 24 88 C 18 68, 28 52, 34 62 C 38 69, 28 76, 36 86 C 43 94, 52 92, 60 96" fill="none" stroke="url(#nouv-gold-${uid})" stroke-width="1.5" stroke-linecap="round"/>
        <path d="M 96 88 C 102 68, 92 52, 86 62 C 82 69, 92 76, 84 86 C 77 94, 68 92, 60 96" fill="none" stroke="url(#nouv-gold-${uid})" stroke-width="1.5" stroke-linecap="round"/>
        <circle cx="${cx}" cy="${cy}" r="${rNouveau}" fill="#052e2b" stroke="url(#nouv-gold-${uid})" stroke-width="1.4"/>
        ${litNouveau ? `<path d="${litNouveau}" fill="#fef9c3"/>` : ''}
      </svg>`;
  }

  if (id === 'pop-art') {
    const rPop = 23;
    const litPop = moonLitPath(fase, cx, cy, rPop);
    const patId = `pop-dots-${uid}`;
    return `
      <svg viewBox="0 0 120 120" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <pattern id="${patId}" x="0" y="0" width="7" height="7" patternUnits="userSpaceOnUse">
            <circle cx="3.5" cy="3.5" r="1.7" fill="#db2777" opacity="0.55"/>
          </pattern>
        </defs>
        <rect width="120" height="120" fill="#06b6d4"/>
        <rect width="120" height="120" fill="url(#${patId})"/>
        <rect x="6" y="6" width="108" height="108" fill="none" stroke="#09090b" stroke-width="4.5"/>
        <polygon points="60,12 71,32 95,24 85,46 106,58 85,70 95,92 71,84 60,104 49,84 25,92 35,70 14,58 35,46 25,24 49,32" fill="#ffffff" stroke="#09090b" stroke-width="3.2" stroke-linejoin="round"/>
        <circle cx="${cx}" cy="${cy}" r="${rPop}" fill="#1d4ed8" stroke="#09090b" stroke-width="3.5"/>
        ${litPop ? `<path d="${litPop}" fill="#facc15" stroke="#09090b" stroke-width="3" stroke-linejoin="round"/>` : ''}
      </svg>`;
  }

  if (id === 'dadaismo') {
    const rDada = 22;
    const litDada = moonLitPath(fase, cx, cy, rDada);
    return `
      <svg viewBox="0 0 120 120" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect width="120" height="120" fill="#e7dec8"/>
        <polygon points="8,14 68,6 56,54 12,48" fill="#1c1917"/>
        <polygon points="64,66 114,58 108,112 52,106" fill="#b91c1c"/>
        <rect x="18" y="74" width="46" height="30" fill="#faf5e8" stroke="#292524" stroke-width="1" transform="rotate(-6, 41, 89)"/>
        <circle cx="${cx}" cy="${cy}" r="${rDada}" fill="#1c1917"/>
        ${litDada ? `<path d="${litDada}" fill="#f59e0b"/>` : ''}
        <g transform="translate(${cx + 4}, ${cy - 2}) rotate(-10)">
          <polygon points="-11,0 -4,-6 5,-6 11,0 4,6 -5,6" fill="#ffffff" stroke="#1c1917" stroke-width="1.3"/>
          <circle cx="0" cy="0" r="3.2" fill="#b91c1c"/>
        </g>
      </svg>`;
  }

  if (id === 'xilogravura') {
    const rXilo = 22;
    const litXilo = moonLitPath(fase, cx, cy, rXilo);
    const hatchId = `xilo-hatch-${uid}`;
    const shadowHatchId = `xilo-shadow-${uid}`;
    return `
      <svg viewBox="0 0 120 120" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <pattern id="${hatchId}" x="0" y="0" width="4" height="4" patternUnits="userSpaceOnUse">
            <line x1="0" y1="2" x2="4" y2="2" stroke="#1c1917" stroke-width="1.3"/>
          </pattern>
          <pattern id="${shadowHatchId}" x="0" y="0" width="3.5" height="3.5" patternUnits="userSpaceOnUse">
            <rect width="3.5" height="3.5" fill="#1c1917"/>
            <line x1="0" y1="1.5" x2="3.5" y2="1.5" stroke="#f3ead3" stroke-width="0.65"/>
          </pattern>
        </defs>
        <rect width="120" height="120" fill="#f3ead3"/>
        <rect x="7" y="7" width="106" height="106" fill="none" stroke="#1c1917" stroke-width="2.4"/>
        <rect x="11" y="11" width="98" height="98" fill="none" stroke="#1c1917" stroke-width="0.9"/>
        <rect x="13" y="13" width="94" height="94" fill="url(#${hatchId})" opacity="0.55"/>
        <circle cx="${cx}" cy="${cy}" r="27" fill="#f3ead3" stroke="#1c1917" stroke-width="1.2"/>
        <circle cx="${cx}" cy="${cy}" r="${rXilo}" fill="url(#${shadowHatchId})" stroke="#1c1917" stroke-width="1.8"/>
        ${litXilo ? `<path d="${litXilo}" fill="#f7f1e1" stroke="#1c1917" stroke-width="1.3"/>` : ''}
      </svg>`;
  }

  return moonIconSvg('classico', fase, marca);
}

function currentMoonStyle() {
  const id = typeof state !== 'undefined' && state ? state.moonStyle : '';
  if (id === 'aleatorio') return 'aleatorio';
  return MOON_ICON_STYLES.some(item => item.id === id) ? id : 'aleatorio';
}

/* O estilo "aleatório" troca a cada dia, mas fica estável durante o dia:
   assim a marca não muda a cada tela aberta. */
function randomMoonStyleFor(date) {
  const quando = date instanceof Date ? date : new Date();
  const dia = `${quando.getFullYear()}-${quando.getMonth() + 1}-${quando.getDate()}`;
  let hash = 0;
  for (let i = 0; i < dia.length; i++) hash = (hash * 31 + dia.charCodeAt(i)) >>> 0;
  const pool = MOON_ICON_STYLES.filter(item => item.id !== 'aleatorio');
  return pool[hash % pool.length].id;
}

function activeMoonStyle(date) {
  const escolhido = currentMoonStyle();
  if (escolhido === 'aleatorio') return randomMoonStyleFor(date || new Date());
  return escolhido;
}
