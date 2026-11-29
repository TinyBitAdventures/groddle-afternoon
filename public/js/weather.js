/**
 * WEATHER (#796, ours; solo preview only): rain, fog, snow, Firebog smoke and embers, and Naraka's
 * fire, drawn over the street as particles and tints.
 *
 * Glitch had no weather: GSJS has no weather, rain or snow system (the words appear only in
 * clothing names such as rain_boots and in lore lines), and the client (glitch-client) has no
 * weather, rain, snow or particle code. A player's design (#796) asked for it, built like the
 * day/night skies (#749) and the meteor showers: drawn in code, no new art, layered with the
 * day/night tint. Austin 2026-11-29: "fully add them in but only viewable via solo links for
 * testing and not wired in the multiplayer game right now".
 *
 * The switch is the solo page's `?weather=<name>` (WEATHER_NAMES, or `auto`). game.js loads
 * js/weather-view.js only when that parameter is there and the page is solo; /play/online/ never
 * loads it (online-boot.js sets GRODDLE_WEATHER 'off' and strips the query before game.js runs).
 *
 * Pure: presets, the region table, the seeded roll, where weather may show and how many particles
 * a screen gets. js/weather-view.js draws them.
 */

import { GAME_EPOCH_MS, GAME_HOUR_MS } from './game-day.js?v=57fecfcb';
import { ownSkyReason } from './sky-clock.js?v=dbd21266';

/**
 * Each preset: particle layers (`rain`, `snow`, `ember`), a fog overlay, tints and flashes.
 * A particle layer's `density` is particles for a 960 x 540 view at full budget (particleBudget
 * scales it by screen and device); speeds are world px a second, `wind` the sideways drift.
 * A tint is laid over the street under the day/night tint (multiply darkens, normal pales), so the
 * two combine. `glow` is a warm light rising from the bottom of the view (add).
 *
 * Austin 2026-11-29: fog and the Firebog's smoky haze (smoky-haze and firebog) toned down about a
 * third so signposts read clearly through them (fog 0.36/0.08 to 0.24/0.05, smoky haze 0.42/0.3 to
 * 0.28/0.2, firebog 0.38/0.26 to 0.25/0.17, fog/tint alpha), and flurries about a third denser
 * (130 to 175) so they show against white snow.
 */
export const WEATHER_PRESETS = Object.freeze({
  'light-rain': Object.freeze({
    label: 'Light rain',
    particles: [{ kind: 'rain', density: 150, speed: [520, 640], wind: -40, alpha: [0.22, 0.4], scale: [0.7, 1] }],
    tint: { mode: 'multiply', color: 0xc8d0dc, alpha: 0.18 },
  }),
  rain: Object.freeze({
    label: 'Rain',
    particles: [{ kind: 'rain', density: 420, speed: [700, 860], wind: -70, alpha: [0.25, 0.5], scale: [0.8, 1.2] }],
    tint: { mode: 'multiply', color: 0xaab4c4, alpha: 0.3 },
  }),
  thunderstorm: Object.freeze({
    label: 'Thunderstorm',
    particles: [{ kind: 'rain', density: 520, speed: [820, 980], wind: -120, alpha: [0.25, 0.55], scale: [0.9, 1.3] }],
    tint: { mode: 'multiply', color: 0x7c8598, alpha: 0.5 },
    flashes: { minGapMs: 8000, maxGapMs: 19000, peak: 0.32 },
  }),
  fog: Object.freeze({
    label: 'Fog',
    particles: [],
    fog: { color: 0xe6ebee, alpha: 0.24, puffs: 14, drift: 14, low: true },
    tint: { mode: 'normal', color: 0xdfe5e8, alpha: 0.05 },
  }),
  flurries: Object.freeze({
    label: 'Flurries',
    particles: [{ kind: 'snow', density: 175, speed: [45, 80], wind: 18, sway: 22, alpha: [0.6, 0.95], scale: [0.6, 1.1] }],
    tint: { mode: 'multiply', color: 0xe4ecf4, alpha: 0.12 },
  }),
  blizzard: Object.freeze({
    label: 'Blizzard',
    particles: [{ kind: 'snow', density: 640, speed: [170, 280], wind: 330, sway: 40, alpha: [0.5, 0.95], scale: [0.4, 1.05] }],
    tint: { mode: 'normal', color: 0xf4f8fc, alpha: 0.28 },
    fog: { color: 0xf6f9fc, alpha: 0.35, puffs: 10, drift: 160, low: false },
  }),
  'smoky-haze': Object.freeze({
    label: 'Smoky haze',
    particles: [],
    fog: { color: 0x8a7a68, alpha: 0.28, puffs: 12, drift: 10, low: true },
    tint: { mode: 'multiply', color: 0xb8a894, alpha: 0.2 },
  }),
  embers: Object.freeze({
    label: 'Embers',
    particles: [{ kind: 'ember', density: 80, speed: [-60, -28], wind: 10, sway: 26, alpha: [0.6, 1], scale: [0.65, 1.25] }],
    glow: { color: 0xff8a3a, alpha: 0.12 },
  }),
  firebog: Object.freeze({
    label: 'Firebog smoke and embers',
    particles: [{ kind: 'ember', density: 80, speed: [-60, -28], wind: 10, sway: 26, alpha: [0.6, 1], scale: [0.65, 1.25] }],
    fog: { color: 0x8a7a68, alpha: 0.25, puffs: 12, drift: 10, low: true },
    tint: { mode: 'multiply', color: 0xb8a894, alpha: 0.17 },
    glow: { color: 0xff8a3a, alpha: 0.1 },
  }),
  naraka: Object.freeze({
    label: 'Naraka fire',
    particles: [{ kind: 'ember', density: 150, speed: [-95, -40], wind: 0, sway: 34, alpha: [0.6, 1], scale: [0.7, 1.5] }],
    glow: { color: 0xff5a1e, alpha: 0.22 },
    tint: { mode: 'multiply', color: 0xffc8a0, alpha: 0.12 },
  }),
});

/** Every name `?weather=` takes (plus `auto`). */
export const WEATHER_NAMES = Object.freeze(Object.keys(WEATHER_PRESETS));

/** Presets that are fire, not sky: they also show in Naraka, which has no open sky. */
export const FIRE_PRESETS = Object.freeze(['naraka', 'embers', 'firebog']);

/** PURE: the preset for a name (case and spaces forgiven), or null. */
export function weatherPreset(name) {
  const key = String(name ?? '').trim().toLowerCase().replace(/[\s_]+/g, '-');
  return Object.prototype.hasOwnProperty.call(WEATHER_PRESETS, key) ? { name: key, ...WEATHER_PRESETS[key] } : null;
}

/** A weather roll holds this long: three game hours (30 real minutes), from the game epoch. */
export const WEATHER_PERIOD_MS = 3 * GAME_HOUR_MS;

/**
 * The regions' weather for `?weather=auto`, from #796's table (hub ids, inc_data_maps_prod.js).
 * Each state is [preset or 'clear', weight]. Regions with no row stay clear.
 */
export const WEATHER_REGIONS = Object.freeze({
  groddle: Object.freeze({
    label: 'Groddle',
    hubs: ['56', '58', '64', '28', '52'], // Groddle Forest, Meadow, Heights, Old Groddle Forest, The New Start
    states: [['clear', 2], ['light-rain', 3], ['fog', 3]],
  }),
  highlands: Object.freeze({
    label: 'the green highlands',
    hubs: ['76', '105'], // Alakol, Lida
    states: [['clear', 2], ['light-rain', 3], ['fog', 3]],
  }),
  conifer: Object.freeze({
    label: 'the conifer forests',
    hubs: ['98', '75', '120', '123', '88', '97', '93', '121', '92', '100'], // Besara, Bortola, Cauda, Fenneq, Karnata, Muufo, Salatu, Sura, Tamila, Vantalu
    states: [['clear', 2], ['rain', 3], ['thunderstorm', 2], ['fog', 1]],
  }),
  plateau: Object.freeze({
    label: 'the dry plateau',
    hubs: ['114', '112', '109'], // Firozi, Brillah, Rasana
    states: [['clear', 4], ['flurries', 2]],
  }),
  alpine: Object.freeze({
    label: 'the alpine peaks',
    hubs: ['101', '116'], // Aranna, Haraiva
    states: [['clear', 2], ['flurries', 3], ['blizzard', 1]],
  }),
  savanna: Object.freeze({
    label: 'the savanna',
    hubs: ['86', '90', '95', '91', '119', '85'], // Baqala, Choru, Xalanga, Zhambu, Folivoria, Kajuu
    states: [['clear', 4], ['rain', 2]],
  }),
  snow: Object.freeze({
    label: 'the snowfields',
    hubs: ['137', '141'], // Nottis, Drifa
    states: [['flurries', 3], ['blizzard', 2], ['clear', 1]],
  }),
  firebog: Object.freeze({
    label: 'the Firebog',
    hubs: ['72', '71', '99', '63'], // Chakra Phool, Jethimadh, Kalavana, Shimla Mirch
    states: [['firebog', 3], ['smoky-haze', 2], ['embers', 1], ['light-rain', 1]],
  }),
  naraka: Object.freeze({
    label: 'Naraka',
    hubs: ['40'],
    states: [['naraka', 1]],
  }),
});

/** PURE: the region key for a hub id, or null. */
export function weatherRegionOf(hubId) {
  const hub = String(hubId ?? '');
  for (const [key, r] of Object.entries(WEATHER_REGIONS)) if (r.hubs.includes(hub)) return key;
  return null;
}

/** PURE: a 32-bit hash of a string (FNV-1a). */
export function hashString(s) {
  let h = 0x811c9dc5;
  for (const ch of String(s)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** PURE: a seeded PRNG (mulberry32), numbers in [0, 1). */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** PURE: which three-game-hour period `now` falls in (counted from the game epoch). */
export function weatherPeriod(now = Date.now()) {
  return Math.floor((Number(now) - GAME_EPOCH_MS) / WEATHER_PERIOD_MS);
}

/**
 * PURE: the auto weather of a hub at `now`: { region, preset ('clear' or a preset name), period,
 * until (ms when the roll ends) }. One roll per region per period from a seeded PRNG, so every
 * street of a region shares it and it holds three game hours; `seed` shifts every roll (QA).
 */
export function autoWeather(hubId, now = Date.now(), seed = 0) {
  const region = weatherRegionOf(hubId);
  const period = weatherPeriod(now);
  const until = GAME_EPOCH_MS + (period + 1) * WEATHER_PERIOD_MS;
  if (!region) return { region: null, preset: 'clear', period, until };
  const { states } = WEATHER_REGIONS[region];
  const total = states.reduce((n, [, w]) => n + w, 0);
  const rand = seededRandom(hashString(`${region}:${period}:${Number(seed) || 0}`));
  rand(); // the first draw of a fresh mulberry32 seed is the least mixed
  let pick = rand() * total;
  for (const [preset, w] of states) {
    pick -= w;
    if (pick < 0) return { region, preset, period, until };
  }
  return { region, preset: states[states.length - 1][0], period, until };
}

/** Street names that read as a cave even under a dark sky Tiny Speck painted. */
export const CAVE_WORDS = /\b(cave|caves|cavern|caverns|grotto|tunnel|tunnels|hollow|deeps|abyss|mine|mines|burrow|underground|basement|subway)\b/i;

/**
 * PURE: whether weather shows on a street, and why not. The day/night skies' rule (#749
 * sky-clock.js ownSkyReason: indoor ecology rows, homes' rooms, scenes, quest rooms, places with
 * their own light, the cave, Seams, party, Vortex and Moshi hubs) with two differences:
 *  - a dark sky Tiny Speck painted (the night streets of Nottis, Drifa and the Firebog) still has
 *    weather, unless the street's name reads as a cave (CAVE_WORDS);
 *  - Naraka has no sky but takes the fire presets (FIRE_PRESETS) only.
 * NIGHT TINT does not matter here. `place` is the home scene's place (homePlaceAt): 'room' is indoors.
 */
export function weatherPlace(street, { interior = false, place = null, preset = '' } = {}) {
  if (!street) return { ok: false, reason: 'no street' };
  if (place === 'room') return { ok: false, reason: 'indoors' };
  const reason = ownSkyReason(street, { interior });
  if (reason === null) return { ok: true, reason: 'open sky' };
  if (reason === 'a dark sky of its own') {
    if (CAVE_WORDS.test(String(street.label || ''))) return { ok: false, reason: 'a cave' };
    return { ok: true, reason: 'a dark sky of its own' };
  }
  if (String(street.hubId ?? '') === '40' && !street.ownLight && !interior) {
    return FIRE_PRESETS.includes(preset)
      ? { ok: true, reason: 'Naraka' }
      : { ok: false, reason: 'Naraka has no sky (fire only)' };
  }
  return { ok: false, reason };
}

/** The screen area the full budget is for (CSS px): a 1440 x 900 desktop window. */
export const FULL_BUDGET_AREA = 1440 * 900;

/**
 * PURE: the share of a preset's particles a screen gets: by its CSS area (a window smaller than
 * 1440 x 900 gets fewer, down to half; bigger gets no more), a phone 0.35 of that, and
 * prefers-reduced-motion 0.35 again.
 */
export function particleBudget({ cssWidth = 1440, cssHeight = 900, phone = false, reduced = false } = {}) {
  const area = Math.max(1, Number(cssWidth) || 0) * Math.max(1, Number(cssHeight) || 0);
  let k = Math.min(1, Math.max(0.5, area / FULL_BUDGET_AREA));
  if (phone) k *= 0.35;
  if (reduced) k *= 0.35;
  return k;
}

/** Never more than this many particles in one layer, whatever the preset says. */
export const MAX_PARTICLES = 900;

/** PURE: how many particles a layer draws for a budget share. */
export function particleCount(layer, share) {
  return Math.max(0, Math.min(MAX_PARTICLES, Math.round((Number(layer?.density) || 0) * share)));
}

/**
 * PURE: the next lightning flash's start after `afterMs` for a preset's `flashes`, from `rand`.
 * Flashes are at least minGapMs apart (8 s for the thunderstorm), so they never strobe.
 */
export function nextFlashAt(flashes, afterMs, rand = Math.random) {
  if (!flashes) return Infinity;
  return afterMs + flashes.minGapMs + rand() * (flashes.maxGapMs - flashes.minGapMs);
}

/**
 * PURE: a flash's brightness `t` ms after it starts: a quick rise, a dip, one smaller flicker and a
 * soft fade (about 0.9 s in all), never over `peak`.
 */
export const FLASH_MS = 900;
export function flashLevel(t, peak = 0.3) {
  if (!(t >= 0) || t >= FLASH_MS) return 0;
  if (t < 70) return peak * (t / 70);
  if (t < 160) return peak * (1 - 0.7 * ((t - 70) / 90));
  if (t < 230) return peak * (0.3 + 0.35 * ((t - 160) / 70));
  return peak * 0.65 * (1 - (t - 230) / (FLASH_MS - 230));
}
