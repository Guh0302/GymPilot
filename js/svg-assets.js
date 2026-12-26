/**
 * GymPilot SVG Assets Engine
 * - Dual-view anatomical muscle map (front & back silhouettes) with neon lime (primary) & orange (secondary) highlights
 * - Custom vector illustrations for each gym movement pattern & equipment with animated motion vectors
 */

const PRIMARY_COLOR = '#FF5722';
const SECONDARY_COLOR = '#FFB300';
const BASE_MUSCLE = '#252F3F';
const BODY_FILL = '#161C25';
const BODY_STROKE = '#3B4A62';

function getMuscleFill(region, primaryList = [], secondaryList = []) {
  if (primaryList.includes(region)) return PRIMARY_COLOR;
  if (secondaryList.includes(region)) return SECONDARY_COLOR;
  return BASE_MUSCLE;
}

function getMuscleOpacity(region, primaryList = [], secondaryList = []) {
  if (primaryList.includes(region)) return '0.95';
  if (secondaryList.includes(region)) return '0.88';
  return '0.65';
}

const BACK_ONLY_MUSCLES = new Set(['lats', 'upper_back', 'lower_back', 'glutes', 'hamstrings', 'rear_delts', 'triceps', 'calves']);

/**
 * Renders simplified anatomical muscle map SVG.
 * @param {string[]} primaryMuscles
 * @param {string[]} secondaryMuscles
 * @param {{ compact?: boolean, showBoth?: boolean }} opts
 */
export function renderMuscleMapSVG(primaryMuscles = [], secondaryMuscles = [], opts = {}) {
  const { compact = false, showBoth = !compact } = opts;
  const f = (id) => `fill="${getMuscleFill(id, primaryMuscles, secondaryMuscles)}" fill-opacity="${getMuscleOpacity(id, primaryMuscles, secondaryMuscles)}"`;

  const frontGroup = `
    <g transform="translate(0,0)">
      <!-- Silhouette Base Front -->
      <circle cx="42" cy="15" r="8.5" fill="${BODY_FILL}" stroke="${BODY_STROKE}" stroke-width="1.4"/>
      <path d="M37 24 L47 24 L56 30 L64 42 L61 74 L55 74 L53 48 L52 75 L56 116 L47 116 L42 84 L37 116 L28 116 L32 75 L31 48 L29 74 L23 74 L20 42 L28 30 Z"
        fill="${BODY_FILL}" stroke="${BODY_STROKE}" stroke-width="1.3" stroke-linejoin="round"/>
      <!-- Delts Front & Side -->
      <ellipse cx="26.5" cy="34" rx="4.5" ry="5.5" ${f('front_delts')}/>
      <ellipse cx="57.5" cy="34" rx="4.5" ry="5.5" ${f('front_delts')}/>
      <ellipse cx="24" cy="35" rx="2.5" ry="5" ${f('side_delts')}/>
      <ellipse cx="60" cy="35" rx="2.5" ry="5" ${f('side_delts')}/>
      <!-- Chest -->
      <path d="M31 32 Q42 30 41.5 43 Q35 45 30.5 40 Z" ${f('chest')}/>
      <path d="M53 32 Q42 30 42.5 43 Q49 45 53.5 40 Z" ${f('chest')}/>
      <!-- Biceps -->
      <ellipse cx="25" cy="48" rx="3.2" ry="7.2" ${f('biceps')}/>
      <ellipse cx="59" cy="48" rx="3.2" ry="7.2" ${f('biceps')}/>
      <!-- Forearms -->
      <ellipse cx="24" cy="63" rx="2.6" ry="7" ${f('forearms')}/>
      <ellipse cx="60" cy="63" rx="2.6" ry="7" ${f('forearms')}/>
      <!-- Abs -->
      <rect x="36.5" y="45" width="11" height="23" rx="4" ${f('abs')}/>
      <line x1="42" y1="46" x2="42" y2="67" stroke="#0B0E14" stroke-width="1"/>
      <line x1="37" y1="52" x2="47" y2="52" stroke="#0B0E14" stroke-width="1"/>
      <line x1="37" y1="59" x2="47" y2="59" stroke="#0B0E14" stroke-width="1"/>
      <!-- Quads -->
      <path d="M32 76 L40.5 76 L39.5 100 L31.5 98 Z" ${f('quads')}/>
      <path d="M43.5 76 L52 76 L52.5 98 L44.5 100 Z" ${f('quads')}/>
      <!-- Calves Front hint -->
      <ellipse cx="34.5" cy="109" rx="3" ry="6" ${f('calves')}/>
      <ellipse cx="49.5" cy="109" rx="3" ry="6" ${f('calves')}/>
      ${showBoth ? '<text x="42" y="128" text-anchor="middle" fill="#7D8CA3" font-size="8" font-weight="700">FRENTE</text>' : ''}
    </g>
  `;

  const backGroup = `
    <g transform="translate(${showBoth ? 86 : 0},0)">
      <!-- Silhouette Base Back -->
      <circle cx="42" cy="15" r="8.5" fill="${BODY_FILL}" stroke="${BODY_STROKE}" stroke-width="1.4"/>
      <path d="M37 24 L47 24 L56 30 L64 42 L61 74 L55 74 L53 48 L52 75 L56 116 L47 116 L42 84 L37 116 L28 116 L32 75 L31 48 L29 74 L23 74 L20 42 L28 30 Z"
        fill="${BODY_FILL}" stroke="${BODY_STROKE}" stroke-width="1.3" stroke-linejoin="round"/>
      <!-- Upper Back / Traps -->
      <path d="M36 25 L48 25 L54 37 L42 44 L30 37 Z" ${f('upper_back')}/>
      <!-- Rear Delts -->
      <ellipse cx="26.5" cy="34" rx="4.2" ry="5" ${f('rear_delts')}/>
      <ellipse cx="57.5" cy="34" rx="4.2" ry="5" ${f('rear_delts')}/>
      <!-- Lats -->
      <path d="M30.5 39 L41 44 L39 59 L32 54 Z" ${f('lats')}/>
      <path d="M53.5 39 L43 44 L45 59 L52 54 Z" ${f('lats')}/>
      <!-- Lower Back -->
      <rect x="37" y="55" width="10" height="12" rx="3.5" ${f('lower_back')}/>
      <!-- Triceps -->
      <ellipse cx="25" cy="48" rx="3.3" ry="7.4" ${f('triceps')}/>
      <ellipse cx="59" cy="48" rx="3.3" ry="7.4" ${f('triceps')}/>
      <!-- Forearms -->
      <ellipse cx="24" cy="63" rx="2.5" ry="6.8" ${f('forearms')}/>
      <ellipse cx="60" cy="63" rx="2.5" ry="6.8" ${f('forearms')}/>
      <!-- Glutes -->
      <ellipse cx="37" cy="74" rx="5.5" ry="6.5" ${f('glutes')}/>
      <ellipse cx="47" cy="74" rx="5.5" ry="6.5" ${f('glutes')}/>
      <!-- Hamstrings -->
      <path d="M32 82 L40.5 82 L39.5 101 L32 99 Z" ${f('hamstrings')}/>
      <path d="M43.5 82 L52 82 L52 99 L44.5 101 Z" ${f('hamstrings')}/>
      <!-- Calves -->
      <ellipse cx="34.5" cy="109" rx="3.8" ry="7" ${f('calves')}/>
      <ellipse cx="49.5" cy="109" rx="3.8" ry="7" ${f('calves')}/>
      ${showBoth ? '<text x="42" y="128" text-anchor="middle" fill="#7D8CA3" font-size="8" font-weight="700">COSTAS</text>' : ''}
    </g>
  `;

  if (showBoth) {
    return `
      <svg viewBox="0 0 170 134" width="100%" height="100%" aria-label="Mapa muscular anatômico">
        ${frontGroup}
        ${backGroup}
      </svg>
    `;
  }

  // Compact single-view: auto-choose front or back based on primary muscle
  const primaryIsBack = primaryMuscles.some((m) => BACK_ONLY_MUSCLES.has(m));
  return `
    <svg viewBox="10 4 64 118" width="100%" height="100%" aria-label="Destaque muscular">
      ${primaryIsBack ? backGroup : frontGroup}
    </svg>
  `;
}

/**
 * Renders a crisp high-contrast athletic vector diagram for each exercise type.
 */
export function renderExerciseSVG(svgType = 'generic') {
  const diagrams = {
    bench_press: `
      <rect x="18" y="68" width="64" height="7" rx="3" fill="#2A3547"/>
      <line x1="26" y1="75" x2="26" y2="88" stroke="#3D4C64" stroke-width="4" stroke-linecap="round"/>
      <line x1="74" y1="75" x2="74" y2="88" stroke="#3D4C64" stroke-width="4" stroke-linecap="round"/>
      <circle cx="30" cy="60" r="6" fill="#E6EEF8"/>
      <line x1="36" y1="62" x2="68" y2="62" stroke="#E6EEF8" stroke-width="6" stroke-linecap="round"/>
      <line x1="68" y1="62" x2="80" y2="84" stroke="#98A6B9" stroke-width="5" stroke-linecap="round"/>
      <line x1="46" y1="60" x2="46" y2="32" stroke="#FF5722" stroke-width="4.5" stroke-linecap="round"/>
      <line x1="24" y1="30" x2="68" y2="30" stroke="#F5F7FA" stroke-width="3.5" stroke-linecap="round"/>
      <rect x="20" y="21" width="6" height="18" rx="2" fill="#FFB300"/>
      <rect x="66" y="21" width="6" height="18" rx="2" fill="#FFB300"/>
      <path class="svg-motion-arrow" d="M46 12 L46 22 M41 16 L46 11 L51 16" stroke="#FF5722" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    `,
    incline_dumbbell_press: `
      <line x1="22" y1="84" x2="76" y2="84" stroke="#2A3547" stroke-width="4" stroke-linecap="round"/>
      <line x1="28" y1="82" x2="54" y2="56" stroke="#3D4C64" stroke-width="6" stroke-linecap="round"/>
      <circle cx="52" cy="46" r="6" fill="#E6EEF8"/>
      <line x1="48" y1="53" x2="34" y2="70" stroke="#E6EEF8" stroke-width="6" stroke-linecap="round"/>
      <line x1="34" y1="70" x2="22" y2="84" stroke="#98A6B9" stroke-width="5" stroke-linecap="round"/>
      <line x1="46" y1="55" x2="60" y2="28" stroke="#FF5722" stroke-width="4.5" stroke-linecap="round"/>
      <rect x="52" y="22" width="16" height="7" rx="2.5" fill="#FFB300"/>
      <path class="svg-motion-arrow" d="M68 18 L74 12 M68 12 L74 12 L74 18" stroke="#FF5722" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    `,
    chest_press_machine: `
      <rect x="20" y="20" width="8" height="66" rx="3" fill="#2A3547"/>
      <rect x="28" y="64" width="24" height="6" rx="3" fill="#3D4C64"/>
      <circle cx="40" cy="36" r="6" fill="#E6EEF8"/>
      <line x1="38" y1="43" x2="38" y2="62" stroke="#E6EEF8" stroke-width="6" stroke-linecap="round"/>
      <line x1="38" y1="62" x2="52" y2="84" stroke="#98A6B9" stroke-width="5" stroke-linecap="round"/>
      <line x1="40" y1="46" x2="72" y2="46" stroke="#FF5722" stroke-width="4.5" stroke-linecap="round"/>
      <line x1="68" y1="24" x2="74" y2="54" stroke="#FFB300" stroke-width="4" stroke-linecap="round"/>
      <path class="svg-motion-arrow" d="M77 46 L88 46 M84 41 L89 46 L84 51" stroke="#FF5722" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    `,
    cable_crossover: `
      <line x1="14" y1="16" x2="14" y2="86" stroke="#3D4C64" stroke-width="4" stroke-linecap="round"/>
      <line x1="86" y1="16" x2="86" y2="86" stroke="#3D4C64" stroke-width="4" stroke-linecap="round"/>
      <line x1="14" y1="26" x2="38" y2="50" stroke="#FFB300" stroke-width="2" stroke-dasharray="3 2"/>
      <line x1="86" y1="26" x2="62" y2="50" stroke="#FFB300" stroke-width="2" stroke-dasharray="3 2"/>
      <circle cx="50" cy="30" r="6" fill="#E6EEF8"/>
      <line x1="50" y1="37" x2="50" y2="62" stroke="#E6EEF8" stroke-width="6" stroke-linecap="round"/>
      <line x1="50" y1="62" x2="42" y2="85" stroke="#98A6B9" stroke-width="4.5" stroke-linecap="round"/>
      <line x1="50" y1="62" x2="58" y2="85" stroke="#98A6B9" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M50 41 Q38 43 38 51" stroke="#FF5722" stroke-width="4" fill="none" stroke-linecap="round"/>
      <path d="M50 41 Q62 43 62 51" stroke="#FF5722" stroke-width="4" fill="none" stroke-linecap="round"/>
      <path class="svg-motion-arrow" d="M35 58 Q50 64 65 58" stroke="#FF5722" stroke-width="2.3" fill="none" stroke-linecap="round"/>
    `,
    peck_deck: `
      <rect x="44" y="24" width="12" height="58" rx="4" fill="#2A3547"/>
      <circle cx="50" cy="32" r="6" fill="#E6EEF8"/>
      <path d="M22 44 Q32 54 44 48" stroke="#FF5722" stroke-width="4.5" fill="none" stroke-linecap="round"/>
      <path d="M78 44 Q68 54 56 48" stroke="#FF5722" stroke-width="4.5" fill="none" stroke-linecap="round"/>
      <line x1="20" y1="30" x2="20" y2="54" stroke="#FFB300" stroke-width="4.5" stroke-linecap="round"/>
      <line x1="80" y1="30" x2="80" y2="54" stroke="#FFB300" stroke-width="4.5" stroke-linecap="round"/>
      <path class="svg-motion-arrow" d="M28 65 Q50 76 72 65" stroke="#FF5722" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    `,
    lat_pulldown: `
      <line x1="50" y1="10" x2="50" y2="26" stroke="#FFB300" stroke-width="2.5"/>
      <path d="M24 28 Q50 22 76 28" stroke="#F5F7FA" stroke-width="4" fill="none" stroke-linecap="round"/>
      <circle cx="50" cy="43" r="6" fill="#E6EEF8"/>
      <line x1="50" y1="50" x2="50" y2="74" stroke="#E6EEF8" stroke-width="6" stroke-linecap="round"/>
      <path d="M50 53 L34 42 L28 28" stroke="#FF5722" stroke-width="4.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M50 53 L66 42 L72 28" stroke="#FF5722" stroke-width="4.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="34" y="75" width="32" height="6" rx="3" fill="#3D4C64"/>
      <path class="svg-motion-arrow" d="M18 32 L18 50 M13 45 L18 51 L23 45" stroke="#FF5722" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    `,
    barbell_row: `
      <circle cx="66" cy="34" r="6" fill="#E6EEF8"/>
      <line x1="60" y1="40" x2="36" y2="56" stroke="#E6EEF8" stroke-width="6.5" stroke-linecap="round"/>
      <line x1="36" y1="56" x2="32" y2="85" stroke="#98A6B9" stroke-width="5" stroke-linecap="round"/>
      <line x1="36" y1="56" x2="46" y2="85" stroke="#98A6B9" stroke-width="5" stroke-linecap="round"/>
      <line x1="56" y1="43" x2="56" y2="72" stroke="#FF5722" stroke-width="4.5" stroke-linecap="round"/>
      <circle cx="56" cy="74" r="9" fill="none" stroke="#FFB300" stroke-width="4"/>
      <path class="svg-motion-arrow" d="M74 70 L74 52 M69 57 L74 51 L79 57" stroke="#FF5722" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    `,
    seated_row: `
      <line x1="16" y1="18" x2="16" y2="82" stroke="#3D4C64" stroke-width="4" stroke-linecap="round"/>
      <line x1="16" y1="56" x2="48" y2="56" stroke="#FFB300" stroke-width="2.5" stroke-dasharray="4 2"/>
      <circle cx="64" cy="34" r="6" fill="#E6EEF8"/>
      <line x1="64" y1="41" x2="64" y2="68" stroke="#E6EEF8" stroke-width="6" stroke-linecap="round"/>
      <line x1="64" y1="68" x2="28" y2="76" stroke="#98A6B9" stroke-width="5" stroke-linecap="round"/>
      <line x1="64" y1="47" x2="46" y2="56" stroke="#FF5722" stroke-width="4.5" stroke-linecap="round"/>
      <path class="svg-motion-arrow" d="M44 43 L60 43 M55 38 L61 43 L55 48" stroke="#FF5722" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    `,
    dumbbell_row: `
      <rect x="20" y="62" width="54" height="7" rx="3" fill="#2A3547"/>
      <line x1="26" y1="69" x2="26" y2="86" stroke="#3D4C64" stroke-width="4" stroke-linecap="round"/>
      <line x1="68" y1="69" x2="68" y2="86" stroke="#3D4C64" stroke-width="4" stroke-linecap="round"/>
      <circle cx="70" cy="40" r="6" fill="#E6EEF8"/>
      <line x1="63" y1="44" x2="36" y2="50" stroke="#E6EEF8" stroke-width="6" stroke-linecap="round"/>
      <line x1="60" y1="46" x2="60" y2="62" stroke="#98A6B9" stroke-width="4" stroke-linecap="round"/>
      <line x1="48" y1="48" x2="48" y2="76" stroke="#FF5722" stroke-width="4.5" stroke-linecap="round"/>
      <rect x="40" y="74" width="16" height="7" rx="2.5" fill="#FFB300"/>
      <path class="svg-motion-arrow" d="M78 74 L78 56 M73 61 L78 55 L83 61" stroke="#FF5722" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    `,
    straight_arm_pulldown: `
      <line x1="20" y1="14" x2="20" y2="86" stroke="#3D4C64" stroke-width="4" stroke-linecap="round"/>
      <line x1="20" y1="22" x2="48" y2="50" stroke="#FFB300" stroke-width="2.2" stroke-dasharray="4 2"/>
      <circle cx="64" cy="30" r="6" fill="#E6EEF8"/>
      <line x1="64" y1="37" x2="70" y2="62" stroke="#E6EEF8" stroke-width="6" stroke-linecap="round"/>
      <line x1="70" y1="62" x2="66" y2="85" stroke="#98A6B9" stroke-width="5" stroke-linecap="round"/>
      <line x1="64" y1="41" x2="44" y2="56" stroke="#FF5722" stroke-width="4.5" stroke-linecap="round"/>
      <path class="svg-motion-arrow" d="M36 38 Q34 54 46 66" stroke="#FF5722" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    `,
    barbell_squat: `
      <line x1="20" y1="30" x2="80" y2="30" stroke="#F5F7FA" stroke-width="3.5" stroke-linecap="round"/>
      <rect x="16" y="21" width="6" height="18" rx="2" fill="#FFB300"/>
      <rect x="78" y="21" width="6" height="18" rx="2" fill="#FFB300"/>
      <circle cx="50" cy="22" r="6" fill="#E6EEF8"/>
      <line x1="50" y1="30" x2="46" y2="54" stroke="#E6EEF8" stroke-width="6.5" stroke-linecap="round"/>
      <path d="M46 54 L60 64 L52 86" stroke="#FF5722" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M46 54 L36 65 L38 86" stroke="#98A6B9" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path class="svg-motion-arrow" d="M84 44 L84 68 M79 62 L84 68 L89 62" stroke="#FF5722" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    `,
    leg_press: `
      <line x1="18" y1="78" x2="54" y2="78" stroke="#3D4C64" stroke-width="5" stroke-linecap="round"/>
      <line x1="22" y1="76" x2="36" y2="54" stroke="#3D4C64" stroke-width="6" stroke-linecap="round"/>
      <circle cx="28" cy="52" r="5.5" fill="#E6EEF8"/>
      <line x1="34" y1="58" x2="46" y2="70" stroke="#E6EEF8" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M46 70 L54 52 L70 36" stroke="#FF5722" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <line x1="66" y1="24" x2="80" y2="42" stroke="#FFB300" stroke-width="5.5" stroke-linecap="round"/>
      <path class="svg-motion-arrow" d="M72 22 L84 14 M78 13 L85 13 L83 20" stroke="#FF5722" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    `,
    hack_squat: `
      <line x1="28" y1="84" x2="72" y2="20" stroke="#2A3547" stroke-width="6" stroke-linecap="round"/>
      <circle cx="58" cy="30" r="5.5" fill="#E6EEF8"/>
      <line x1="54" y1="37" x2="42" y2="56" stroke="#E6EEF8" stroke-width="6" stroke-linecap="round"/>
      <path d="M42 56 L58 64 L48 84" stroke="#FF5722" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="64" y="28" width="12" height="10" rx="3" fill="#FFB300"/>
      <path class="svg-motion-arrow" d="M22 64 L32 48 M25 50 L33 47 L33 55" stroke="#FF5722" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    `,
    leg_extension: `
      <rect x="24" y="34" width="8" height="34" rx="3" fill="#2A3547"/>
      <rect x="28" y="62" width="26" height="7" rx="3" fill="#3D4C64"/>
      <circle cx="40" cy="32" r="6" fill="#E6EEF8"/>
      <line x1="40" y1="39" x2="40" y2="62" stroke="#E6EEF8" stroke-width="6" stroke-linecap="round"/>
      <path d="M42 62 L58 62 L76 54" stroke="#FF5722" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="75" cy="54" r="5" fill="#FFB300"/>
      <path class="svg-motion-arrow" d="M68 78 Q80 68 82 52" stroke="#FF5722" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    `,
    leg_curl: `
      <rect x="18" y="64" width="58" height="7" rx="3" fill="#2A3547"/>
      <circle cx="26" cy="56" r="5.5" fill="#E6EEF8"/>
      <line x1="33" y1="59" x2="62" y2="59" stroke="#E6EEF8" stroke-width="6" stroke-linecap="round"/>
      <path d="M62 59 L74 59 L64 38" stroke="#FF5722" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="64" cy="38" r="5" fill="#FFB300"/>
      <path class="svg-motion-arrow" d="M84 56 Q82 38 68 30" stroke="#FF5722" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    `,
    rdl: `
      <circle cx="68" cy="34" r="6" fill="#E6EEF8"/>
      <line x1="62" y1="39" x2="36" y2="50" stroke="#E6EEF8" stroke-width="6.5" stroke-linecap="round"/>
      <line x1="36" y1="50" x2="40" y2="85" stroke="#FF5722" stroke-width="5.5" stroke-linecap="round"/>
      <line x1="58" y1="42" x2="54" y2="74" stroke="#98A6B9" stroke-width="4.5" stroke-linecap="round"/>
      <rect x="46" y="72" width="16" height="7" rx="2.5" fill="#FFB300"/>
      <path class="svg-motion-arrow" d="M24 50 L14 50 M18 45 L13 50 L18 55" stroke="#FF5722" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    `,
    calf_raise: `
      <rect x="28" y="78" width="44" height="10" rx="3" fill="#2A3547"/>
      <circle cx="50" cy="20" r="6" fill="#E6EEF8"/>
      <line x1="50" y1="27" x2="50" y2="52" stroke="#E6EEF8" stroke-width="6" stroke-linecap="round"/>
      <line x1="50" y1="52" x2="46" y2="78" stroke="#FF5722" stroke-width="5" stroke-linecap="round"/>
      <line x1="50" y1="52" x2="56" y2="78" stroke="#FF5722" stroke-width="5" stroke-linecap="round"/>
      <rect x="34" y="26" width="32" height="5" rx="2" fill="#FFB300"/>
      <path class="svg-motion-arrow" d="M76 74 L76 52 M71 57 L76 51 L81 57" stroke="#FF5722" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    `,
    shoulder_press: `
      <rect x="38" y="42" width="24" height="44" rx="4" fill="#2A3547"/>
      <circle cx="50" cy="36" r="6" fill="#E6EEF8"/>
      <path d="M44 45 L30 42 L30 24" stroke="#FF5722" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M56 45 L70 42 L70 24" stroke="#FF5722" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="22" y="18" width="16" height="6" rx="2.5" fill="#FFB300"/>
      <rect x="62" y="18" width="16" height="6" rx="2.5" fill="#FFB300"/>
      <path class="svg-motion-arrow" d="M50 22 L50 10 M45 15 L50 9 L55 15" stroke="#FF5722" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    `,
    shoulder_press_machine: `
      <rect x="20" y="22" width="8" height="64" rx="3" fill="#2A3547"/>
      <circle cx="46" cy="40" r="6" fill="#E6EEF8"/>
      <line x1="46" y1="47" x2="46" y2="74" stroke="#E6EEF8" stroke-width="6" stroke-linecap="round"/>
      <line x1="46" y1="50" x2="54" y2="24" stroke="#FF5722" stroke-width="4.5" stroke-linecap="round"/>
      <line x1="28" y1="26" x2="68" y2="22" stroke="#FFB300" stroke-width="4.5" stroke-linecap="round"/>
      <path class="svg-motion-arrow" d="M74 34 L74 16 M69 21 L74 15 L79 21" stroke="#FF5722" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    `,
    lateral_raise: `
      <circle cx="50" cy="24" r="6" fill="#E6EEF8"/>
      <line x1="50" y1="31" x2="50" y2="62" stroke="#E6EEF8" stroke-width="6" stroke-linecap="round"/>
      <line x1="50" y1="62" x2="43" y2="86" stroke="#98A6B9" stroke-width="4.5" stroke-linecap="round"/>
      <line x1="50" y1="62" x2="57" y2="86" stroke="#98A6B9" stroke-width="4.5" stroke-linecap="round"/>
      <line x1="50" y1="36" x2="20" y2="38" stroke="#FF5722" stroke-width="4.5" stroke-linecap="round"/>
      <line x1="50" y1="36" x2="80" y2="38" stroke="#FF5722" stroke-width="4.5" stroke-linecap="round"/>
      <rect x="14" y="34" width="10" height="8" rx="2.5" fill="#FFB300"/>
      <rect x="76" y="34" width="10" height="8" rx="2.5" fill="#FFB300"/>
      <path class="svg-motion-arrow" d="M22 54 Q18 46 20 42 M78 54 Q82 46 80 42" stroke="#FF5722" stroke-width="2.3" fill="none" stroke-linecap="round"/>
    `,
    face_pull: `
      <line x1="16" y1="16" x2="16" y2="86" stroke="#3D4C64" stroke-width="4" stroke-linecap="round"/>
      <line x1="16" y1="34" x2="56" y2="34" stroke="#FFB300" stroke-width="2.5" stroke-dasharray="4 2"/>
      <circle cx="66" cy="30" r="6" fill="#E6EEF8"/>
      <line x1="66" y1="37" x2="66" y2="64" stroke="#E6EEF8" stroke-width="6" stroke-linecap="round"/>
      <line x1="66" y1="64" x2="58" y2="86" stroke="#98A6B9" stroke-width="4.5" stroke-linecap="round"/>
      <line x1="66" y1="64" x2="74" y2="86" stroke="#98A6B9" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M66 42 L56 42 L56 32" stroke="#FF5722" stroke-width="4.2" fill="none" stroke-linecap="round"/>
      <path class="svg-motion-arrow" d="M36 22 L52 22 M47 17 L53 22 L47 27" stroke="#FF5722" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    `,
    biceps_curl: `
      <circle cx="48" cy="22" r="6" fill="#E6EEF8"/>
      <line x1="48" y1="29" x2="48" y2="60" stroke="#E6EEF8" stroke-width="6" stroke-linecap="round"/>
      <line x1="48" y1="60" x2="44" y2="86" stroke="#98A6B9" stroke-width="5" stroke-linecap="round"/>
      <line x1="48" y1="60" x2="54" y2="86" stroke="#98A6B9" stroke-width="5" stroke-linecap="round"/>
      <path d="M48 35 L48 52 L66 42" stroke="#FF5722" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="68" cy="40" r="6" fill="#FFB300"/>
      <path class="svg-motion-arrow" d="M68 62 Q78 52 74 44" stroke="#FF5722" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    `,
    hammer_curl: `
      <circle cx="48" cy="22" r="6" fill="#E6EEF8"/>
      <line x1="48" y1="29" x2="48" y2="60" stroke="#E6EEF8" stroke-width="6" stroke-linecap="round"/>
      <line x1="48" y1="60" x2="44" y2="86" stroke="#98A6B9" stroke-width="5" stroke-linecap="round"/>
      <line x1="48" y1="60" x2="54" y2="86" stroke="#98A6B9" stroke-width="5" stroke-linecap="round"/>
      <path d="M48 35 L48 52 L65 44" stroke="#FF5722" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="63" y="34" width="7" height="16" rx="2.5" fill="#FFB300"/>
      <path class="svg-motion-arrow" d="M76 58 L76 38 M71 43 L76 37 L81 43" stroke="#FF5722" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    `,
    preacher_curl: `
      <line x1="34" y1="74" x2="58" y2="48" stroke="#3D4C64" stroke-width="7" stroke-linecap="round"/>
      <circle cx="34" cy="34" r="6" fill="#E6EEF8"/>
      <line x1="36" y1="41" x2="36" y2="72" stroke="#E6EEF8" stroke-width="6" stroke-linecap="round"/>
      <path d="M38 44 L54 58 L68 42" stroke="#FF5722" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="70" cy="40" r="6" fill="#FFB300"/>
      <path class="svg-motion-arrow" d="M74 62 Q82 50 76 42" stroke="#FF5722" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    `,
    triceps_pushdown: `
      <line x1="22" y1="14" x2="22" y2="86" stroke="#3D4C64" stroke-width="4" stroke-linecap="round"/>
      <line x1="22" y1="22" x2="44" y2="54" stroke="#FFB300" stroke-width="2.5" stroke-dasharray="4 2"/>
      <circle cx="62" cy="24" r="6" fill="#E6EEF8"/>
      <line x1="62" y1="31" x2="62" y2="62" stroke="#E6EEF8" stroke-width="6" stroke-linecap="round"/>
      <line x1="62" y1="62" x2="58" y2="86" stroke="#98A6B9" stroke-width="5" stroke-linecap="round"/>
      <path d="M62 36 L58 50 L44 62" stroke="#FF5722" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path class="svg-motion-arrow" d="M36 46 L36 68 M31 63 L36 69 L41 63" stroke="#FF5722" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    `,
    skullcrusher: `
      <rect x="18" y="68" width="64" height="7" rx="3" fill="#2A3547"/>
      <circle cx="32" cy="60" r="5.5" fill="#E6EEF8"/>
      <line x1="38" y1="62" x2="70" y2="62" stroke="#E6EEF8" stroke-width="6" stroke-linecap="round"/>
      <path d="M46 60 L44 38 L28 42" stroke="#FF5722" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="26" cy="42" r="5.5" fill="#FFB300"/>
      <path class="svg-motion-arrow" d="M24 32 Q36 22 46 28" stroke="#FF5722" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    `,
    overhead_triceps: `
      <circle cx="50" cy="36" r="6" fill="#E6EEF8"/>
      <line x1="50" y1="43" x2="50" y2="76" stroke="#E6EEF8" stroke-width="6" stroke-linecap="round"/>
      <path d="M50 47 L56 26 L44 20" stroke="#FF5722" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="34" y="14" width="16" height="7" rx="2.5" fill="#FFB300"/>
      <path class="svg-motion-arrow" d="M68 28 L68 12 M63 17 L68 11 L73 17" stroke="#FF5722" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    `,
    plank: `
      <line x1="12" y1="76" x2="88" y2="76" stroke="#2A3547" stroke-width="4" stroke-linecap="round"/>
      <circle cx="24" cy="54" r="5.5" fill="#E6EEF8"/>
      <line x1="30" y1="56" x2="78" y2="72" stroke="#FF5722" stroke-width="6" stroke-linecap="round"/>
      <path d="M34 57 L34 72 L24 72" stroke="#FFB300" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path class="svg-motion-arrow" d="M46 46 L62 52" stroke="#FF5722" stroke-width="2.5" stroke-dasharray="4 3" stroke-linecap="round"/>
    `,
    cable_crunch: `
      <line x1="18" y1="14" x2="18" y2="86" stroke="#3D4C64" stroke-width="4" stroke-linecap="round"/>
      <line x1="18" y1="22" x2="52" y2="48" stroke="#FFB300" stroke-width="2.5" stroke-dasharray="4 2"/>
      <circle cx="52" cy="48" r="5.5" fill="#E6EEF8"/>
      <path d="M54 54 Q66 56 68 74 L52 82" stroke="#FF5722" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path class="svg-motion-arrow" d="M44 58 Q44 70 52 76" stroke="#FF5722" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    `,
    generic: `
      <line x1="20" y1="50" x2="80" y2="50" stroke="#F5F7FA" stroke-width="4.5" stroke-linecap="round"/>
      <rect x="14" y="34" width="9" height="32" rx="3" fill="#FF5722"/>
      <rect x="77" y="34" width="9" height="32" rx="3" fill="#FF5722"/>
      <rect x="26" y="40" width="7" height="20" rx="2.5" fill="#FFB300"/>
      <rect x="67" y="40" width="7" height="20" rx="2.5" fill="#FFB300"/>
    `
  };

  const inner = diagrams[svgType] || diagrams.generic;
  return `
    <svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true">
      <defs>
        <radialGradient id="bgGlow" cx="50%" cy="50%" r="55%">
          <stop offset="0%" stop-color="#1D2634" stop-opacity="0.7"/>
          <stop offset="100%" stop-color="#0B0F15" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="100" height="100" rx="14" fill="url(#bgGlow)"/>
      ${inner}
    </svg>
  `;
}

/**
 * Utility: Parse any YouTube link (watch, youtu.be, shorts, embed) into an embeddable URL + orientation.
 */
export function parseYouTubeUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return { embedUrl: '', orientation: 'horizontal' };
  const trimmed = rawUrl.trim();
  if (!trimmed) return { embedUrl: '', orientation: 'horizontal' };

  let videoId = '';
  let orientation = 'horizontal';

  try {
    const url = new URL(trimmed);
    if (url.pathname.includes('/shorts/')) {
      videoId = url.pathname.split('/shorts/')[1].split(/[/?#]/)[0];
      orientation = 'vertical';
    } else if (url.pathname.includes('/embed/')) {
      videoId = url.pathname.split('/embed/')[1].split(/[/?#]/)[0];
    } else if (url.hostname.includes('youtu.be')) {
      videoId = url.pathname.replace('/', '').split(/[/?#]/)[0];
    } else {
      videoId = url.searchParams.get('v') || '';
    }
  } catch {
    return { embedUrl: trimmed, orientation: 'horizontal' };
  }

  if (!videoId) return { embedUrl: trimmed, orientation };
  return {
    embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1`,
    orientation
  };
}
