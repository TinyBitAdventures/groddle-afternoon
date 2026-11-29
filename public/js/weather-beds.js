/**
 * WEATHER SOUND (#796, ours; solo preview only): quiet looping beds under the weather presets,
 * made in Web Audio. No Tiny Speck rain, wind or thunder recording survives (sound-keys.json and
 * the audio folders hold none: RAIN plays only a short synth recipe, CAMERA_WIND and
 * CUBIMAL_WIND_* are wind-up toys), so the wind, air and roar beds are filtered noise; the rain
 * can also be built from Tiny Speck's own Waterfall_Background_1.1 (AMBIENT_WATERFALL, c2 CDN via
 * the Wayback CDX), processed live. Nothing is sampled from videos or taken from any outside
 * recording. Austin 2026-11-29: "Do the new weather effects have corresponding sound effects? If
 * not we should add some subtle background sound effects." Then, after listening: "Blizzard sound
 * is good. I don't like the rain or thunderstorm sounds." (flurries, blizzard, fog, smoky haze
 * and the fire presets stay exactly as they were.)
 *
 *   light rain    the rain's quieter, sparser sibling
 *   rain          one of three candidates (RAIN_CANDIDATES, the solo QA switch &weathersound=a|b|c):
 *                 a  Tiny Speck's waterfall, pitched up, band-limited to the splashes, thinned by a
 *                    downward expander so mostly the drops are left, softened and slowly swayed
 *                 b  synthesized: soft droplet ticks, each one varied (pitch, brightness, distance,
 *                    pan), scheduled a moment ahead on a small pool of voices, plus a few heavier
 *                    drips off the leaves, over a very quiet airy wash
 *                 c  (the default) b's drops over a hint of a's waterfall, which fills between them
 *   thunderstorm  the candidate's rain, a little heavier, plus a distant roll 1-2 s after each
 *                 lightning flash the view draws: a softened leading crackle, a 150-400 Hz roll (so
 *                 a phone speaker carries it) and a low rumble with the longest tail, drifting a
 *                 little across the stereo field; 5-9 s in all
 *   flurries      a faint airy breeze
 *   blizzard      gusting wind with slow swells
 *   fog           the faintest low air
 *   smoky haze    a faint low wind
 *   naraka        a faint low roar under the fireplace crackle; embers and firebog keep only the
 *                 crackle (Tiny Speck's Fireplace_1.1, played by the sound board as before)
 *
 * Cheap on purpose: the noise beds share one noise buffer per AudioContext (BED_NOISE_SECONDS of
 * three channels at BED_SAMPLE_RATE, seeded, the loop seamless), one looping source, a filter and
 * a gain per layer and at most two slow LFOs. The drops share one small bank of pre-made grains
 * (DROP_GRAINS short bursts in one buffer) and a pool of DROP_VOICES panner+gain chains: a drop
 * is one short-lived buffer source on the next voice, scheduled DROP_LOOKAHEAD_SEC ahead by a
 * timer. The waterfall is fetched and decoded once a page, cut to RECORDING.seconds of rain in an
 * OfflineAudioContext and a JS pass, and the decoded file let go (two small stereo loops stay).
 * A thunder roll is a dozen short-lived nodes on one shared texture buffer.
 *
 * Route: layers -> bed gain (level x the board's SFX volume) -> muffle lowpass -> fade -> the SFX
 * bus, so the Effects slider and Mute (the master, js/audio-buses.js) hold it like every sound.
 * It fades in and out over BED_FADE_SEC on a preset change, stops at once when the game is muted
 * (no nodes left) or the page is hidden, and is muffled (MUFFLE_HZ lowpass, quieter) indoors,
 * where the view shows no weather ('indoors': a home's rooms, interior ecology rows); anywhere
 * else the view hides the weather it is silent. prefers-reduced-motion changes nothing here:
 * a storm still rumbles when its flash is not drawn. Never in multiplayer: weather-view.js is
 * only loaded on a solo page.
 */

/** Seconds of a fade in or out on a preset change. */
export const BED_FADE_SEC = 1.5;
/** The shared noise buffer: 3 channels of BED_NOISE_SECONDS at BED_SAMPLE_RATE (about 1.7 MB). */
export const BED_SAMPLE_RATE = 24000;
export const BED_NOISE_SECONDS = 6;
/** Indoors: a lowpass at this many Hz and the bed at this share of its level. */
export const MUFFLE_HZ = 480;
export const MUFFLE_LEVEL = 0.5;
/**
 * The ceiling every noise bed stays under: its level times the sum of its layers' gains times the
 * largest LFO swell (tests pin it). With the board's SFX volume (0.7) the loudest bed measures
 * well under the quietest street music (shots/weather-sound/levels.json).
 */
export const BED_GAIN_CEILING = 0.03;

/**
 * The noise beds. Layer: `ch` 0 white noise, 1 sparse drops, 2 dense drops; a biquad `filter` at
 * `f` Hz with `q`; `gain`; optional `mod` [lfo index, depth] (gain swings by gain x depth) and
 * `fmod` [lfo index, Hz] (the filter's frequency swings). `lfos` are the bed's LFO rates in Hz.
 * The three rain beds name a `rain` kind instead (RAIN_RECIPES, by candidate). Keep the key order:
 * each noise bed starts at its own place in the loop by its index here.
 */
export const WEATHER_BEDS = Object.freeze({
  'light-rain': Object.freeze({ level: 1, rain: 'light' }),
  rain: Object.freeze({ level: 1, rain: 'rain' }),
  thunderstorm: Object.freeze({ level: 1, rain: 'storm', thunder: true }),
  flurries: Object.freeze({
    level: 1,
    lfos: [0.047, 0.029],
    layers: [
      { ch: 0, filter: 'bandpass', f: 650, q: 0.8, gain: 0.006, mod: [0, 0.55], fmod: [1, 220] },
      { ch: 0, filter: 'highpass', f: 3200, q: 0.5, gain: 0.0012, mod: [1, 0.5] },
    ],
  }),
  blizzard: Object.freeze({
    level: 1,
    lfos: [0.11, 0.043],
    layers: [
      { ch: 0, filter: 'bandpass', f: 520, q: 0.9, gain: 0.0098, mod: [0, 0.45], fmod: [1, 260] },
      { ch: 0, filter: 'bandpass', f: 1500, q: 2.5, gain: 0.0028, mod: [1, 0.6] },
      { ch: 0, filter: 'lowpass', f: 180, q: 0.5, gain: 0.0084 },
    ],
  }),
  fog: Object.freeze({
    level: 1,
    lfos: [0.033],
    layers: [{ ch: 0, filter: 'lowpass', f: 200, q: 0.5, gain: 0.0045, mod: [0, 0.4] }],
  }),
  'smoky-haze': Object.freeze({
    level: 1,
    lfos: [0.041, 0.023],
    layers: [{ ch: 0, filter: 'bandpass', f: 300, q: 0.7, gain: 0.0055, mod: [0, 0.5], fmod: [1, 90] }],
  }),
  naraka: Object.freeze({
    level: 1,
    lfos: [0.052, 0.019],
    layers: [
      { ch: 0, filter: 'lowpass', f: 150, q: 0.6, gain: 0.014, mod: [0, 0.35] },
      { ch: 0, filter: 'bandpass', f: 320, q: 1.2, gain: 0.003, mod: [1, 0.5] },
    ],
  }),
});

/** The rain candidates for the solo QA switch &weathersound=a|b|c, and the one heard without it. */
export const RAIN_CANDIDATES = Object.freeze(['a', 'b', 'c']);
export const DEFAULT_RAIN_CANDIDATE = 'c';

/** PURE: a QA switch value to a candidate (anything else is the default). */
export function rainCandidate(value) {
  const v = String(value || '').trim().toLowerCase();
  return RAIN_CANDIDATES.includes(v) ? v : DEFAULT_RAIN_CANDIDATE;
}

/**
 * The waterfall rain (candidate a, and the hint under c): Tiny Speck's Waterfall_Background_1.1.
 * Two takes from different minutes, each played faster (`rate`: the splashes get smaller and
 * lighter, a waterfall's scale becomes rain's), band-limited to `highpass`..`lowpass` (the roar
 * and gurgle sit under 900 Hz in the file and go), one to each ear; a quiet `body` from a third
 * take keeps a little weight. Then a downward expander thins it: under `k` x the envelope's median
 * the level falls by `ratio`, so mostly the drops are left (`full` for rain, `sparse` for light
 * rain). Each loop is `seconds` long, its end crossfaded into its start over `crossfade`.
 */
export const RECORDING = Object.freeze({
  key: 'AMBIENT_WATERFALL',
  file: 'assets/audio/sfx/AMBIENT_WATERFALL.mp3',
  sampleRate: 22050,
  seconds: 12,
  crossfade: 1,
  /** Only the file's first bytes are decoded (about 70 s of its 111 s): the takes need 66 s. */
  bytes: 1_400_000,
  takes: Object.freeze([Object.freeze({ at: 6, rate: 1.7 }), Object.freeze({ at: 30, rate: 1.45 })]),
  highpass: 1700,
  lowpass: 6500,
  body: Object.freeze({ at: 50, rate: 1.25, highpass: 350, lowpass: 900, gain: 0.025 }),
  thin: Object.freeze({
    full: Object.freeze({ k: 1.25, ratio: 1.6 }),
    sparse: Object.freeze({ k: 2.1, ratio: 3 }),
  }),
});

/** The droplet grains: DROP_GRAINS bursts of up to DROP_GRAIN_SEC each, in one buffer. */
export const DROP_GRAINS = 32;
export const DROP_GRAIN_SEC = 0.07;
/** Drops play on a pool of this many panner+gain voices, round and round. */
export const DROP_VOICES = 8;
/** Drops are scheduled this far ahead, by a timer every DROP_TICK_MS. */
export const DROP_LOOKAHEAD_SEC = 0.45;
export const DROP_TICK_MS = 150;

/**
 * The rain recipes, by candidate and kind. `recording` (a): the waterfall loop (`variant` full or
 * sparse) at `gain`, through a soft lowpass at `lowpass` swayed by `fsweep` Hz, its level swaying
 * by `sway` [rate Hz, depth]. `drops` (b): `rate` drops a second (swelling by `swell` [rate Hz,
 * depth]) at `gain` for the nearest, plus `drips` heavier drops a second off the leaves. `wash`:
 * the white noise through a broad bandpass at `f`, `gain`, swaying by `sway`.
 */
export const RAIN_RECIPES = Object.freeze({
  a: Object.freeze({
    light: Object.freeze({ recording: { variant: 'sparse', gain: 0.008, lowpass: 4200, fsweep: 900, sway: [0.061, 0.3] } }),
    rain: Object.freeze({ recording: { variant: 'full', gain: 0.0108, lowpass: 5000, fsweep: 1100, sway: [0.053, 0.25] } }),
    storm: Object.freeze({ recording: { variant: 'full', gain: 0.0112, lowpass: 5200, fsweep: 1200, sway: [0.047, 0.3] } }),
  }),
  b: Object.freeze({
    light: Object.freeze({
      drops: { rate: 9, gain: 0.048, drips: 0.5, swell: [0.071, 0.35] },
      wash: { f: 1800, q: 0.5, gain: 0.0019, sway: [0.043, 0.4] },
    }),
    rain: Object.freeze({
      drops: { rate: 26, gain: 0.05, drips: 1.1, swell: [0.063, 0.3] },
      wash: { f: 1700, q: 0.5, gain: 0.0032, sway: [0.037, 0.35] },
    }),
    storm: Object.freeze({
      drops: { rate: 34, gain: 0.051, drips: 1.4, swell: [0.057, 0.3] },
      wash: { f: 1600, q: 0.5, gain: 0.0038, sway: [0.031, 0.4] },
    }),
  }),
  c: Object.freeze({
    light: Object.freeze({
      drops: { rate: 8, gain: 0.039, drips: 0.45, swell: [0.071, 0.35] },
      recording: { variant: 'sparse', gain: 0.0058, lowpass: 3800, fsweep: 700, sway: [0.049, 0.35] },
    }),
    rain: Object.freeze({
      drops: { rate: 22, gain: 0.04, drips: 1, swell: [0.063, 0.3] },
      recording: { variant: 'full', gain: 0.0068, lowpass: 4400, fsweep: 900, sway: [0.043, 0.3] },
    }),
    storm: Object.freeze({
      drops: { rate: 29, gain: 0.041, drips: 1.3, swell: [0.057, 0.3] },
      recording: { variant: 'full', gain: 0.0078, lowpass: 4600, fsweep: 1000, sway: [0.039, 0.3] },
    }),
  }),
});

/** A rain recipe's gain ceiling (the sum of its layers at the top of their sways, x the level). */
export const RAIN_GAIN_CEILING = 0.08;

/**
 * Thunder, a distant roll: delaySec after the flash a softened crackle swells over crackleAttack
 * (never a sharp crack: band-limited to about 300-1700 Hz and slow to rise) and dies over
 * crackleDecay; a 150-400 Hz roll (bandpass at rollHz) swells over rollAttack and rolls in two or
 * three lumps; a low rumble (lowpass at lowHz, the texture played slower) swells over lowAttack
 * and has the longest tail; the roll and rumble drift from one side towards the other. Gone after
 * `seconds`. Levels are times THUNDER_GAIN.
 */
export const THUNDER = Object.freeze({
  delaySec: Object.freeze([1, 2]),
  seconds: Object.freeze([5, 9]),
  crackleAttack: Object.freeze([0.05, 0.1]),
  crackleDecay: Object.freeze([0.25, 0.45]),
  crackle: Object.freeze([0.5, 0.75]),
  rollHz: Object.freeze([210, 290]),
  rollAttack: Object.freeze([0.25, 0.5]),
  roll: Object.freeze([0.8, 1]),
  lowHz: Object.freeze([95, 130]),
  lowAttack: Object.freeze([0.6, 1.1]),
  low: Object.freeze([0.17, 0.23]),
  pan: Object.freeze([0.2, 0.5]),
});
export const THUNDER_GAIN = 0.1;
/** A roll's gain ceiling (THUNDER_GAIN x its loudest layer). */
export const THUNDER_CEILING = 0.1;
/** The thunder texture: 2 channels (crackle, rumble) of THUNDER_TEXTURE_SECONDS at BED_SAMPLE_RATE. */
export const THUNDER_TEXTURE_SECONDS = 8;

/** The fire presets crackle with Tiny Speck's Fireplace recording (quietly), as before. */
export const WEATHER_CRACKLE = Object.freeze({
  naraka: Object.freeze({ key: 'AMBIENT_FIREPLACE', volume: 0.22 }),
  embers: Object.freeze({ key: 'AMBIENT_FIREPLACE', volume: 0.14 }),
  firebog: Object.freeze({ key: 'AMBIENT_FIREPLACE', volume: 0.14 }),
});

/** PURE: what a preset sounds like: { bed (a WEATHER_BEDS name or null), crackle (a key or null), thunder }. */
export function weatherSoundFor(name) {
  const key = String(name || '');
  const bed = Object.prototype.hasOwnProperty.call(WEATHER_BEDS, key) ? key : null;
  return { bed, crackle: WEATHER_CRACKLE[key]?.key || null, thunder: Boolean(bed && WEATHER_BEDS[bed].thunder) };
}

/** PURE: a rain bed's recipe for a candidate (null for a noise bed). */
export function rainRecipe(bed, candidate = DEFAULT_RAIN_CANDIDATE) {
  if (!bed?.rain) return null;
  return RAIN_RECIPES[rainCandidate(candidate)][bed.rain] || null;
}

/** PURE: a bed's loudest possible gain (level x the sum of layer gains at the top of their swings). */
export function bedGainBound(bed, candidate = DEFAULT_RAIN_CANDIDATE) {
  if (!bed) return 0;
  const recipe = rainRecipe(bed, candidate);
  if (recipe) {
    const top = (layer, sway) => (layer ? layer.gain * (1 + (layer[sway]?.[1] || 0)) : 0);
    return (bed.level ?? 1) * (top(recipe.recording, 'sway') + top(recipe.drops, 'swell') + top(recipe.wash, 'sway'));
  }
  return (bed.level ?? 1) * (bed.layers || []).reduce((n, L) => n + L.gain * (1 + (L.mod ? L.mod[1] : 0)), 0);
}

/** PURE: one roll's shape from `rand` (0..1 draws). */
export function thunderPlan(rand = Math.random) {
  const pick = ([a, b]) => a + (b - a) * rand();
  const seconds = pick(THUNDER.seconds);
  const side = rand() < 0.5 ? -1 : 1;
  return {
    delaySec: pick(THUNDER.delaySec),
    seconds,
    crackle: {
      attack: pick(THUNDER.crackleAttack),
      decay: pick(THUNDER.crackleDecay),
      peak: pick(THUNDER.crackle) * THUNDER_GAIN,
    },
    roll: {
      hz: pick(THUNDER.rollHz),
      attack: pick(THUNDER.rollAttack),
      peak: pick(THUNDER.roll) * THUNDER_GAIN,
      // Softer lumps after the first, as [time share of the roll's part, level share].
      lumps: [[0.22 + rand() * 0.1, 0.45 + rand() * 0.2], [0.38 + rand() * 0.1, 0.7 + rand() * 0.3], [0.6 + rand() * 0.12, 0.3 + rand() * 0.25]],
      end: 0.72 + rand() * 0.1, // share of `seconds`
    },
    low: {
      hz: pick(THUNDER.lowHz),
      attack: pick(THUNDER.lowAttack),
      peak: pick(THUNDER.low) * THUNDER_GAIN,
      lumps: [[0.35 + rand() * 0.15, 0.6 + rand() * 0.3], [0.6 + rand() * 0.15, 0.35 + rand() * 0.25]],
    },
    // From `from` towards `to` (the other side, not as far): the storm moving past.
    pan: { from: side * pick(THUNDER.pan), to: -side * pick(THUNDER.pan) * 0.6 },
    offsets: [rand(), rand(), rand()].map((r) => r * THUNDER_TEXTURE_SECONDS),
  };
}

/** A seeded 0..1 generator (Park-Miller), so a page always makes the same buffers. */
function seeded(seed) {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const noiseCache = new WeakMap();

/**
 * The one shared noise buffer for a context: channel 0 white noise, 1 sparse drops (~14 a
 * second), 2 dense drops (~55 a second). Seeded, so every page hears the same loop; a drop's
 * tail runs round the end to the start, so the loop point is as smooth as anywhere else.
 */
export function bedNoiseBuffer(ctx) {
  let buffer = noiseCache.get(ctx);
  if (buffer) return buffer;
  const sr = BED_SAMPLE_RATE;
  const n = Math.floor(sr * BED_NOISE_SECONDS);
  buffer = ctx.createBuffer(3, n, sr);
  let seed = 0x2f6b1d;
  const rnd = () => {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    return (seed >>> 8) / 16777216;
  };
  const white = buffer.getChannelData(0);
  for (let i = 0; i < n; i++) white[i] = rnd() * 2 - 1;
  const drops = (data, perSecond) => {
    const count = Math.round(perSecond * BED_NOISE_SECONDS);
    for (let d = 0; d < count; d++) {
      const at = Math.floor(rnd() * n);
      const amp = 0.25 + 0.75 * rnd() * rnd();
      const tau = (0.0015 + rnd() * 0.004) * sr; // samples
      const f = (1300 + rnd() * 2600) / sr; // a faint pitch: a drop on a leaf
      const len = Math.ceil(tau * 6);
      for (let k = 0; k < len; k++) {
        const env = amp * Math.exp(-k / tau) * (k < 6 ? k / 6 : 1);
        const v = env * (0.55 * (rnd() * 2 - 1) + 0.45 * Math.sin(2 * Math.PI * f * k));
        data[(at + k) % n] += v;
      }
    }
    // Same loudness for both channels whatever the count (RMS 0.25).
    let sum = 0;
    for (let i = 0; i < n; i++) sum += data[i] * data[i];
    const k = 0.25 / Math.sqrt(sum / n || 1);
    for (let i = 0; i < n; i++) data[i] *= k;
  };
  drops(buffer.getChannelData(1), 14);
  drops(buffer.getChannelData(2), 55);
  noiseCache.set(ctx, buffer);
  return buffer;
}

/**
 * PURE: the droplet grains at `sr`: one Float32Array of DROP_GRAINS slots of DROP_GRAIN_SEC, and
 * each grain's { offset, dur (seconds), bright (0 dull .. 1 bright), kind }. Most are taps (a
 * noise burst through a resonance between 900 and 5200 Hz, a soft half-millisecond-plus rise, a
 * 2-9 ms fall); some are plinks (a short sine chirping up, under a little noise). Each grain's peak
 * is 1; the brightest are the shortest. Seeded.
 */
export function makeDropGrains(sr = BED_SAMPLE_RATE, seed = 0x51ab) {
  const rnd = seeded(seed);
  const slot = Math.floor(sr * DROP_GRAIN_SEC);
  const data = new Float32Array(slot * DROP_GRAINS);
  const grains = [];
  for (let g = 0; g < DROP_GRAINS; g++) {
    const base = g * slot;
    const bright = g / (DROP_GRAINS - 1); // grain 0 the dullest
    const plink = g % 5 === 3;
    const fc = 900 + bright * 4300 * (0.85 + 0.3 * rnd());
    const attack = Math.max(4, Math.round(sr * (0.0011 - bright * 0.0006) * (0.8 + 0.4 * rnd())));
    const tau = sr * (0.009 - bright * 0.0065) * (0.75 + 0.5 * rnd());
    const len = Math.min(slot, Math.ceil(attack + tau * 7));
    // A two-pole resonator at fc (a drop's faint pitch), Q from 1.5 to 4.
    const q = 1.5 + 2.5 * rnd();
    const w = (2 * Math.PI * fc) / sr;
    const r = Math.exp(-w / (2 * q));
    const a1 = 2 * r * Math.cos(w);
    const a2 = -r * r;
    let y1 = 0;
    let y2 = 0;
    let peak = 0;
    const f0 = (1700 + 2200 * bright) * (0.9 + 0.2 * rnd());
    let phase = 0;
    for (let k = 0; k < len; k++) {
      const env = (k < attack ? k / attack : Math.exp(-(k - attack) / tau));
      let v;
      if (plink) {
        const f = f0 * (1 + 0.35 * Math.min(1, k / (sr * 0.015)));
        phase += (2 * Math.PI * f) / sr;
        v = env * (0.8 * Math.sin(phase) + 0.2 * (rnd() * 2 - 1));
      } else {
        const y = (rnd() * 2 - 1) * (1 - r) + a1 * y1 + a2 * y2;
        y2 = y1;
        y1 = y;
        v = env * y;
      }
      data[base + k] = v;
      peak = Math.max(peak, Math.abs(v));
    }
    // Fade the last 2 ms to nothing so a cut-off tail never clicks.
    const fadeN = Math.min(len, Math.round(sr * 0.002));
    for (let k = 0; k < fadeN; k++) data[base + len - 1 - k] *= k / fadeN;
    const norm = peak > 0 ? 1 / peak : 0;
    for (let k = 0; k < len; k++) data[base + k] *= norm;
    grains.push({ offset: base / sr, dur: len / sr, bright, kind: plink ? 'plink' : 'tap' });
  }
  return { data, grains, sampleRate: sr };
}

const grainCache = new WeakMap();

/** The droplet grain bank for a context (one small mono buffer), made once. */
export function dropGrainBank(ctx) {
  let bank = grainCache.get(ctx);
  if (bank) return bank;
  const made = makeDropGrains(BED_SAMPLE_RATE);
  const buffer = ctx.createBuffer(1, made.data.length, made.sampleRate);
  buffer.getChannelData(0).set(made.data);
  bank = { buffer, grains: made.grains };
  grainCache.set(ctx, bank);
  return bank;
}

/**
 * PURE: one drop at a distance: { grain index, gain, rate, pan }, from three draws. Most drops are
 * far (faint, duller grains, a narrower pan); a few are near (louder, brighter, a wider pan).
 */
export function dropVoice(u1, u2, u3, gain, grains = DROP_GRAINS) {
  const near = Math.pow(u1, 2.4); // 0 far .. 1 near; most far
  const amp = gain * (0.12 + 0.88 * near);
  const bright = Math.min(1, Math.max(0, 0.15 + 0.7 * near + 0.3 * (u2 - 0.5)));
  const grain = Math.min(grains - 1, Math.max(0, Math.round(bright * (grains - 1))));
  return { grain, gain: amp, rate: 0.86 + 0.32 * u3, pan: (u2 * 2 - 1) * (0.5 + 0.4 * near) };
}

/** PURE: a heavier drip off a leaf: a duller grain played lower, near, louder. */
export function dripVoice(u1, u2, gain, grains = DROP_GRAINS) {
  return {
    grain: Math.round(u1 * (grains - 1) * 0.3),
    gain: gain * (0.55 + 0.35 * u2),
    rate: 0.6 + 0.16 * u1,
    pan: (u2 * 2 - 1) * 0.7,
  };
}

/**
 * PURE: a downward expander over one channel, in place: an envelope follower (attackMs, releaseMs)
 * and, under `k` x the envelope's median, a gain of (env / threshold) ^ ratio, opening at once and
 * closing over smoothMs, applied lookMs ahead. Mostly the transients (the drops) are left.
 */
export function thinChannel(data, sr, { k = 1.25, ratio = 1.6, attackMs = 0.6, releaseMs = 25, smoothMs = 2, lookMs = 3 } = {}) {
  const n = data.length;
  const env = new Float32Array(n);
  const att = Math.exp(-1 / (sr * attackMs / 1000));
  const rel = Math.exp(-1 / (sr * releaseMs / 1000));
  let e = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.abs(data[i]);
    e = a > e ? att * e + (1 - att) * a : rel * e + (1 - rel) * a;
    env[i] = e;
  }
  const step = Math.max(1, Math.floor(n / 20000));
  const sample = [];
  for (let i = 0; i < n; i += step) sample.push(env[i]);
  sample.sort((x, y) => x - y);
  const threshold = (sample[Math.floor(sample.length / 2)] || 0) * k;
  if (!(threshold > 0)) return data;
  // The gain, smoothed, is applied lookMs early (it is all offline), so a drop's onset is never dulled.
  const sm = Math.exp(-1 / (sr * smoothMs / 1000));
  const look = Math.round(sr * lookMs / 1000);
  let g = 1;
  for (let i = 0; i < n; i++) {
    const want = env[i] >= threshold ? 1 : Math.pow(env[i] / threshold, ratio);
    g = want > g ? want : sm * g + (1 - sm) * want; // opens at once, closes over smoothMs
    env[i] = g;
  }
  for (let i = 0; i < n; i++) data[i] *= env[Math.min(n - 1, i + look)];
  return data;
}

/**
 * PURE: a seamless loop of `loopLen` samples from `data` (which holds loopLen + xfLen): the first
 * xfLen samples are an equal-power crossfade from the end run-on into the start, so sample
 * loopLen - 1 runs straight into sample 0.
 */
export function crossfadeLoop(data, loopLen, xfLen) {
  const out = new Float32Array(loopLen);
  out.set(data.subarray(0, loopLen));
  const x = Math.min(xfLen, data.length - loopLen, loopLen);
  for (let i = 0; i < x; i++) {
    const t = i / x;
    out[i] = data[i] * Math.sqrt(t) + data[loopLen + i] * Math.sqrt(1 - t);
  }
  return out;
}

/** PURE: scale channels together to an RMS of `target`. */
export function normalizeRms(channels, target = 0.25) {
  let sum = 0;
  let n = 0;
  for (const d of channels) {
    for (let i = 0; i < d.length; i++) sum += d[i] * d[i];
    n += d.length;
  }
  const k = target / Math.sqrt(sum / (n || 1) || 1);
  for (const d of channels) for (let i = 0; i < d.length; i++) d[i] *= k;
  return channels;
}

/**
 * PURE: from the band-limited stereo render (`channels`, RECORDING.seconds + crossfade long) to a
 * thinned, seamless, normalized loop for each variant: { full: [L, R], sparse: [L, R] }.
 */
export function shapeRecording(channels, sr, rec = RECORDING) {
  const loopLen = Math.floor(rec.seconds * sr);
  const xf = Math.floor(rec.crossfade * sr);
  const out = {};
  for (const [variant, thin] of Object.entries(rec.thin)) {
    const shaped = channels.map((c) => crossfadeLoop(thinChannel(Float32Array.from(c), sr, thin), loopLen, xf));
    out[variant] = normalizeRms(shaped, 0.25);
  }
  return out;
}

let recordingLoad = null; // a promise of { full, sparse } AudioBuffers (or null), once a page
let recordingReady = null;

/** The waterfall's address: beside this module, whatever page loaded it. */
function recordingUrl() {
  try { return new URL(`../${RECORDING.file}`, import.meta.url).href; } catch { return RECORDING.file; }
}

/**
 * The waterfall rain loops, made once a page: fetch, decode (the file's first RECORDING.bytes, or
 * all of it if that does not decode), two takes and the body through filters in an
 * OfflineAudioContext, then shapeRecording. Resolves { full, sparse } (stereo AudioBuffers, usable
 * in any context) or null when it cannot (no fetch, no OfflineAudioContext, a failed load).
 * `deps` (tests): { fetchImpl, OfflineContext }.
 */
export function loadRainRecording(ctx, deps = {}) {
  if (recordingLoad) return recordingLoad;
  const fetchImpl = deps.fetchImpl || globalThis.fetch?.bind(globalThis);
  const Offline = deps.OfflineContext || globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if (!ctx || !fetchImpl || !Offline) return Promise.resolve(null);
  const rec = RECORDING;
  recordingLoad = (async () => {
    const res = await fetchImpl(recordingUrl());
    if (!res?.ok) throw new Error('no waterfall');
    const bytes = await res.arrayBuffer();
    const decode = (b) => new Promise((resolve, reject) => {
      const p = ctx.decodeAudioData(b, resolve, reject);
      if (p?.then) p.then(resolve, reject);
    });
    let decoded = null;
    if (bytes.byteLength > rec.bytes) {
      try { decoded = await decode(bytes.slice(0, rec.bytes)); } catch { decoded = null; }
      if (decoded && decoded.duration < rec.body.at + (rec.seconds + rec.crossfade) * rec.body.rate) decoded = null;
    }
    if (!decoded) decoded = await decode(bytes);
    const sr = rec.sampleRate;
    const len = Math.ceil((rec.seconds + rec.crossfade) * sr);
    const off = new Offline(2, len, sr);
    const merge = off.createChannelMerger(2);
    merge.connect(off.destination);
    const take = ({ at, rate }, hp, lp, gain, outs) => {
      const s = off.createBufferSource();
      s.buffer = decoded;
      s.playbackRate.value = rate;
      let node = s;
      for (const [type, f] of [['highpass', hp], ['highpass', hp], ['highpass', hp], ['lowpass', lp]]) {
        const b = off.createBiquadFilter();
        b.type = type;
        b.frequency.value = f;
        b.Q.value = 0.707;
        node.connect(b);
        node = b;
      }
      const g = off.createGain();
      g.gain.value = gain;
      node.connect(g);
      for (const o of outs) g.connect(merge, 0, o);
      s.start(0, at);
    };
    rec.takes.forEach((t, i) => take(t, rec.highpass, rec.lowpass, 1, [i % 2]));
    take(rec.body, rec.body.highpass, rec.body.lowpass, rec.body.gain, [0, 1]);
    const rendered = await off.startRendering();
    decoded = null; // the decoded file goes; only the two loops stay
    const shaped = shapeRecording([rendered.getChannelData(0), rendered.getChannelData(1)], sr);
    const out = {};
    for (const [variant, chans] of Object.entries(shaped)) {
      const b = ctx.createBuffer(2, chans[0].length, sr);
      b.getChannelData(0).set(chans[0]);
      b.getChannelData(1).set(chans[1]);
      out[variant] = b;
    }
    recordingReady = out;
    return out;
  })().catch(() => {
    recordingLoad = null; // try again next time
    return null;
  });
  return recordingLoad;
}

/** The waterfall loops if they are already made (or null). */
export function rainRecordingReady() {
  return recordingReady;
}

/** Tests: forget the waterfall loops. */
export function resetRainRecording() {
  recordingLoad = null;
  recordingReady = null;
}

const thunderCache = new WeakMap();

/**
 * The thunder texture for a context, made once: channel 0 a crackle (sparse impulses of every
 * size, each a short decaying burst), channel 1 a rumble (brown noise under slow random lumps).
 * Seeded; each channel normalized to RMS 0.25.
 */
export function thunderTexture(ctx) {
  let buffer = thunderCache.get(ctx);
  if (buffer) return buffer;
  const sr = BED_SAMPLE_RATE;
  const n = Math.floor(sr * THUNDER_TEXTURE_SECONDS);
  buffer = ctx.createBuffer(2, n, sr);
  const rnd = seeded(0x7d2e);
  const crackle = buffer.getChannelData(0);
  const count = Math.round(140 * THUNDER_TEXTURE_SECONDS);
  for (let c = 0; c < count; c++) {
    const at = Math.floor(rnd() * n);
    const amp = Math.pow(rnd(), 3);
    const tau = (0.001 + rnd() * 0.006) * sr;
    const len = Math.ceil(tau * 6);
    for (let k = 0; k < len; k++) crackle[(at + k) % n] += amp * Math.exp(-k / tau) * (rnd() * 2 - 1);
  }
  const rumble = buffer.getChannelData(1);
  let b = 0;
  const lumps = Array.from({ length: 5 }, () => ({ f: 0.4 + rnd() * 2.6, p: rnd() * 2 * Math.PI }));
  for (let i = 0; i < n; i++) {
    b = 0.995 * b + 0.06 * (rnd() * 2 - 1);
    // Whole cycles of each lump over the buffer, so the loop is seamless.
    let m = 0;
    for (const L of lumps) m += Math.sin((2 * Math.PI * Math.round(L.f * THUNDER_TEXTURE_SECONDS) * i) / n + L.p);
    rumble[i] = b * (0.55 + 0.45 * Math.max(-1, Math.min(1, m / 2.2)));
  }
  for (const d of [crackle, rumble]) normalizeRms([d], 0.25);
  thunderCache.set(ctx, buffer);
  return buffer;
}

function safeDisconnect(node) {
  try { node.disconnect(); } catch { /* already gone */ }
}

function rampTo(param, value, seconds, ctx) {
  const t = ctx.currentTime;
  try {
    param.cancelScheduledValues(t);
    param.setValueAtTime(param.value, t);
    if (seconds > 0) param.linearRampToValueAtTime(value, t + seconds);
    else param.setValueAtTime(value, t);
  } catch {
    param.value = value;
  }
}

/**
 * Start a bed on `destination` (the SFX bus). Returns { name, candidate, nodes, muffled,
 * muffle(on), thunder(plan), scheduleUntil(t), stop(fadeSec) } or null for a name with no bed.
 * `volume` is the board's SFX volume; it fades in over `fadeSec`. Rain beds take `candidate`
 * (a, b, c), `seed` (the drops' draws), `timers` ({ setInterval, clearInterval }: the drop
 * scheduler; false for none, as an offline render schedules itself) and `deps` (loadRainRecording).
 */
export function startBed(ctx, destination, name, {
  volume = 0.7,
  muffled = false,
  fadeSec = BED_FADE_SEC,
  candidate = DEFAULT_RAIN_CANDIDATE,
  seed,
  timers,
  deps,
} = {}) {
  const bed = WEATHER_BEDS[name];
  if (!ctx || !destination || !bed) return null;
  const nodes = [];
  const made = (node) => { nodes.push(node); return node; };
  const t0 = ctx.currentTime;
  const level = Math.max(0, Number(volume) || 0) * (bed.level ?? 1);
  const fade = made(ctx.createGain());
  fade.gain.setValueAtTime(0, t0);
  if (fadeSec > 0) fade.gain.linearRampToValueAtTime(1, t0 + fadeSec);
  else fade.gain.setValueAtTime(1, t0);
  fade.connect(destination);
  const muffler = made(ctx.createBiquadFilter());
  muffler.type = 'lowpass';
  muffler.Q.value = 0.5;
  muffler.frequency.setValueAtTime(muffled ? MUFFLE_HZ : 16000, t0);
  muffler.connect(fade);
  const bus = made(ctx.createGain());
  bus.gain.setValueAtTime(level * (muffled ? MUFFLE_LEVEL : 1), t0);
  bus.connect(muffler);

  const temps = new Set();
  const loopers = []; // sources and oscillators to stop with the bed
  let stopped = false;
  const recipe = rainRecipe(bed, candidate);
  let rain = null;
  const lfo = (rate) => {
    const osc = made(ctx.createOscillator());
    osc.type = 'sine';
    osc.frequency.value = rate;
    osc.start(t0);
    loopers.push(osc);
    return osc;
  };
  const sway = (param, osc, depth) => {
    const d = made(ctx.createGain());
    d.gain.value = depth;
    osc.connect(d);
    d.connect(param);
  };

  if (recipe) {
    rain = buildRain();
  } else {
    const buffer = bedNoiseBuffer(ctx);
    const src = made(ctx.createBufferSource());
    src.buffer = buffer;
    src.loop = true;
    const split = made(ctx.createChannelSplitter(3));
    src.connect(split);
    const lfos = (bed.lfos || []).slice(0, 2).map((rate) => {
      const osc = made(ctx.createOscillator());
      osc.type = 'sine';
      osc.frequency.value = rate;
      return osc;
    });
    for (const L of bed.layers) {
      const filter = made(ctx.createBiquadFilter());
      filter.type = L.filter;
      filter.frequency.value = L.f;
      filter.Q.value = L.q ?? 0.7;
      const g = made(ctx.createGain());
      g.gain.value = L.gain;
      split.connect(filter, L.ch, 0);
      filter.connect(g);
      g.connect(bus);
      if (L.mod && lfos[L.mod[0]]) {
        const depth = made(ctx.createGain());
        depth.gain.value = L.gain * L.mod[1];
        lfos[L.mod[0]].connect(depth);
        depth.connect(g.gain);
      }
      if (L.fmod && lfos[L.fmod[0]]) {
        const depth = made(ctx.createGain());
        depth.gain.value = L.fmod[1];
        lfos[L.fmod[0]].connect(depth);
        depth.connect(filter.frequency);
      }
    }
    // Each bed starts at its own place in the loop, so two beds never share a seam.
    const offset = (Object.keys(WEATHER_BEDS).indexOf(name) * 0.83) % BED_NOISE_SECONDS;
    src.start(t0, offset);
    for (const osc of lfos) osc.start(t0);
    loopers.push(src, ...lfos);
  }

  /** The rain: the recording (when made), the drops and the wash, as the recipe says. */
  function buildRain() {
    const out = { drops: 0, recording: 'none', timer: null, scheduleUntil: () => 0 };
    if (recipe.wash) {
      const w = recipe.wash;
      const src = made(ctx.createBufferSource());
      src.buffer = bedNoiseBuffer(ctx);
      src.loop = true;
      const split = made(ctx.createChannelSplitter(3));
      src.connect(split);
      const f = made(ctx.createBiquadFilter());
      f.type = 'bandpass';
      f.frequency.value = w.f;
      f.Q.value = w.q ?? 0.5;
      const soft = made(ctx.createBiquadFilter());
      soft.type = 'lowpass';
      soft.frequency.value = 4500;
      soft.Q.value = 0.5;
      const g = made(ctx.createGain());
      g.gain.value = w.gain;
      split.connect(f, 0, 0);
      f.connect(soft);
      soft.connect(g);
      g.connect(bus);
      if (w.sway) sway(g.gain, lfo(w.sway[0]), w.gain * w.sway[1]);
      src.start(t0, (0.83 * Object.keys(WEATHER_BEDS).indexOf(name)) % BED_NOISE_SECONDS);
      loopers.push(src);
    }
    if (recipe.recording) {
      const r = recipe.recording;
      const soft = made(ctx.createBiquadFilter());
      soft.type = 'lowpass';
      soft.frequency.value = r.lowpass;
      soft.Q.value = 0.5;
      const g = made(ctx.createGain());
      g.gain.setValueAtTime(0, t0);
      soft.connect(g);
      g.connect(bus);
      const lfoA = lfo(r.sway[0]);
      const lfoB = lfo(r.sway[0] * 0.61);
      const swing = made(ctx.createGain());
      swing.gain.value = r.gain * r.sway[1];
      lfoA.connect(swing);
      if (r.fsweep) sway(soft.frequency, lfoB, r.fsweep);
      const play = (buffers) => {
        const buffer = buffers?.[r.variant];
        if (stopped || !buffer) return;
        const s = made(ctx.createBufferSource());
        s.buffer = buffer;
        s.loop = true;
        s.connect(soft);
        const t = ctx.currentTime;
        g.gain.cancelScheduledValues?.(t);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(r.gain, t + 2);
        swing.connect(g.gain);
        s.start(t, (0.37 * buffer.duration * (r.variant === 'sparse' ? 2 : 1)) % buffer.duration);
        loopers.push(s);
        out.recording = r.variant;
      };
      const ready = rainRecordingReady();
      if (ready) play(ready);
      else {
        out.recording = 'loading';
        loadRainRecording(ctx, deps).then(play, () => { out.recording = 'none'; });
      }
    }
    if (recipe.drops) {
      const d = recipe.drops;
      const bank = dropGrainBank(ctx);
      const voices = Array.from({ length: DROP_VOICES }, () => {
        const g = made(ctx.createGain());
        g.gain.value = 0;
        g.connect(bus);
        let pan = null;
        if (typeof ctx.createStereoPanner === 'function') {
          pan = made(ctx.createStereoPanner());
          pan.connect(g);
        }
        return { g, pan, input: pan || g };
      });
      const rnd = seeded(seed ?? Math.floor(Math.random() * 2147483646));
      let vi = 0;
      const phase = rnd() * Math.PI * 2;
      let nextDrop = t0 + 0.05;
      let nextDrip = t0 + 0.3 + rnd();
      const fire = (at, v) => {
        const voice = voices[vi++ % voices.length];
        const grain = bank.grains[v.grain];
        voice.g.gain.setValueAtTime(v.gain, at);
        voice.pan?.pan.setValueAtTime(v.pan, at);
        const s = ctx.createBufferSource();
        s.buffer = bank.buffer;
        s.playbackRate.value = v.rate;
        s.connect(voice.input);
        temps.add(s);
        s.onended = () => { safeDisconnect(s); temps.delete(s); };
        s.start(at, grain.offset, grain.dur);
        out.drops += 1;
      };
      out.scheduleUntil = (tEnd) => {
        let n = 0;
        // After a stall (a slow frame, a busy page) carry on from now, never a burst of late drops.
        const now = ctx.currentTime;
        if (nextDrop < now) nextDrop = now + 0.01;
        if (nextDrip < now) nextDrip = now + 0.05 + rnd() / Math.max(0.1, d.drips);
        while (!stopped && nextDrop < tEnd) {
          fire(nextDrop, dropVoice(rnd(), rnd(), rnd(), d.gain));
          const swell = 1 + (d.swell ? d.swell[1] * Math.sin(2 * Math.PI * d.swell[0] * (nextDrop - t0) + phase) : 0);
          nextDrop += -Math.log(1 - rnd() * 0.999) / (d.rate * swell);
          n += 1;
        }
        while (!stopped && d.drips > 0 && nextDrip < tEnd) {
          fire(nextDrip, dripVoice(rnd(), rnd(), d.gain));
          nextDrip += -Math.log(1 - rnd() * 0.999) / d.drips;
          n += 1;
        }
        return n;
      };
      const tm = timers === false ? null : (timers || globalThis);
      if (tm?.setInterval) {
        out.scheduleUntil(ctx.currentTime + DROP_LOOKAHEAD_SEC);
        out.timer = tm.setInterval(() => out.scheduleUntil(ctx.currentTime + DROP_LOOKAHEAD_SEC), DROP_TICK_MS);
        out.clear = () => tm.clearInterval?.(out.timer);
      }
    }
    return out;
  }

  const handle = {
    name,
    candidate: recipe ? rainCandidate(candidate) : null,
    muffled: Boolean(muffled),
    get nodes() { return nodes.length + temps.size; },
    /** The rain's state: drops scheduled so far, the recording (none, loading, full, sparse). */
    get rain() { return rain ? { drops: rain.drops, recording: rain.recording } : null; },
    /** Schedule the drops up to `t` (an offline render; live, the timer does it). */
    scheduleUntil(t) { return rain ? rain.scheduleUntil(t) : 0; },
    /** Muffle (indoors) or open up, over 0.4 s. */
    muffle(on) {
      if (stopped || Boolean(on) === handle.muffled) return;
      handle.muffled = Boolean(on);
      rampTo(muffler.frequency, on ? MUFFLE_HZ : 16000, 0.4, ctx);
      rampTo(bus.gain, level * (on ? MUFFLE_LEVEL : 1), 0.4, ctx);
    },
    /** A distant roll `plan.delaySec` from now (thunderPlan). Returns its start time, or null. */
    thunder(plan) {
      if (stopped || !plan) return null;
      const at = ctx.currentTime + plan.delaySec;
      const end = at + plan.seconds;
      const tex = thunderTexture(ctx);
      const parts = [];
      const part = (node) => { parts.push(node); temps.add(node); return node; };
      const filt = (type, f, q = 0.7) => {
        const b = part(ctx.createBiquadFilter());
        b.type = type;
        b.frequency.value = f;
        b.Q.value = q;
        return b;
      };
      const panner = (from, to) => {
        if (typeof ctx.createStereoPanner !== 'function') return null;
        const p = part(ctx.createStereoPanner());
        p.pan.setValueAtTime(from, at);
        if (to !== from) p.pan.linearRampToValueAtTime(to, end);
        p.connect(bus);
        return p;
      };
      const layer = (ch, rate, offset, chain, out) => {
        const s = part(ctx.createBufferSource());
        s.buffer = tex;
        s.loop = true;
        s.playbackRate.value = rate;
        const sp = part(ctx.createChannelSplitter(2));
        s.connect(sp);
        sp.connect(chain[0], ch, 0);
        for (let i = 1; i < chain.length; i++) chain[i - 1].connect(chain[i]);
        const env = part(ctx.createGain());
        env.gain.setValueAtTime(0, at);
        chain.at(-1).connect(env);
        env.connect(out);
        s.start(at, offset % THUNDER_TEXTURE_SECONDS);
        s.stop(end + 0.05);
        return { s, env: env.gain };
      };
      const near = panner(plan.pan.from, plan.pan.from);
      const moving = panner(plan.pan.from, plan.pan.to);
      // The softened crackle: band-limited, a soft rise, a quick fall.
      const c = plan.crackle;
      const crack = layer(0, 1, plan.offsets[0], [filt('bandpass', 700, 0.6), filt('lowpass', 1700, 0.5)], near || bus);
      crack.env.linearRampToValueAtTime(c.peak, at + c.attack);
      crack.env.setTargetAtTime(0, at + c.attack, c.decay);
      crack.env.setValueAtTime(0, at + c.attack + c.decay * 8);
      // The roll (150-400 Hz, what a phone speaker carries), in lumps.
      const r = plan.roll;
      const rollAt = at + c.attack * 0.6;
      const rollEnd = at + plan.seconds * r.end;
      const roll = layer(1, 1, plan.offsets[1], [filt('bandpass', r.hz, 0.8), filt('lowpass', 420, 0.6)], moving || bus);
      roll.env.setValueAtTime(0, rollAt);
      roll.env.linearRampToValueAtTime(r.peak, rollAt + r.attack);
      for (const [share, lvl] of r.lumps) roll.env.linearRampToValueAtTime(r.peak * lvl, rollAt + r.attack + (rollEnd - rollAt - r.attack) * share);
      roll.env.linearRampToValueAtTime(0, rollEnd);
      // The low rumble: the texture slower, under lowHz, the longest tail.
      const l = plan.low;
      const low = layer(1, 0.55, plan.offsets[2], [filt('lowpass', l.hz, 0.6), filt('lowpass', l.hz * 1.4, 0.5)], moving || bus);
      low.env.linearRampToValueAtTime(l.peak, at + l.attack);
      for (const [share, lvl] of l.lumps) low.env.linearRampToValueAtTime(l.peak * lvl, at + l.attack + (plan.seconds - l.attack) * share);
      low.env.linearRampToValueAtTime(0, end);
      let ended = 0;
      for (const { s } of [crack, roll, low]) {
        s.onended = () => {
          ended += 1;
          if (ended < 3) return;
          for (const p of parts) { safeDisconnect(p); temps.delete(p); }
        };
      }
      return at;
    },
    /** Fade out over `fadeSec` (0: now) and let every node go. */
    stop(fadeSec = BED_FADE_SEC) {
      if (stopped) return;
      stopped = true;
      rain?.clear?.();
      const t = ctx.currentTime;
      const all = [...nodes, ...temps];
      if (fadeSec > 0) {
        rampTo(fade.gain, 0, fadeSec, ctx);
        const end = t + fadeSec + 0.05;
        let ends = 0;
        const done = () => { ends += 1; if (ends === 1) for (const node of all) safeDisconnect(node); };
        const stoppers = loopers.filter((n) => typeof n.stop === 'function');
        if (stoppers[0]) stoppers[0].onended = done;
        for (const node of stoppers) { try { node.stop(end); } catch { /* not started */ } }
        for (const node of temps) { if (typeof node.stop === 'function') { try { node.stop(end); } catch { /* stopped */ } } }
        if (!stoppers.length) for (const node of all) safeDisconnect(node);
      } else {
        for (const node of all) {
          if (typeof node.stop === 'function') { try { node.stop(t); } catch { /* not started */ } }
          safeDisconnect(node);
        }
        nodes.length = 0;
        temps.clear();
      }
    },
  };
  return handle;
}

/**
 * The weather's sound for the weather view. `host`: audio() -> { ctx, destination, volume }
 * (the SFX bus and the board's volume), isMuted(), playSoundLoop(key, opts), mode, rand,
 * candidate (the &weathersound QA switch: a, b or c). sync({ name, shown, where, hidden }) every
 * frame (cheap when nothing changed); strike() at each lightning flash (drawn or not); stop()
 * when the weather goes.
 */
export function createWeatherSound(host = {}) {
  const rand = host.rand || Math.random;
  const candidate = rainCandidate(host.candidate);
  const st = { bed: null, bedKey: '', crackle: null, crackleKey: '', thunders: 0, lastThunderAt: null };
  const solo = host.mode !== 'multiplayer';

  function setCrackle(key, volume) {
    if (key === st.crackleKey) return;
    st.crackle?.stop?.();
    st.crackle = null;
    st.crackleKey = key;
    if (key) st.crackle = host.playSoundLoop?.(key.split(':')[0], { volume, jitter: 0 }) || null;
  }

  function sync({ name = '', shown = false, where = '', hidden = false } = {}) {
    const sound = weatherSoundFor(name);
    const muted = Boolean(host.isMuted?.());
    const out = solo && !hidden && !muted ? host.audio?.() : null;
    const audible = Boolean(out?.ctx && out?.destination);
    const indoors = !shown && where === 'indoors';
    // The crackle as before: only where the fire shows.
    const crackle = solo && shown && !hidden && !muted && sound.crackle ? sound.crackle : '';
    setCrackle(crackle ? `${crackle}:${name}` : '', WEATHER_CRACKLE[name]?.volume || 0.15);
    const bedName = audible && sound.bed && (shown || indoors) ? sound.bed : '';
    if (bedName !== st.bedKey) {
      // Muted, hidden or gone: at once (no nodes left). A preset change: a crossfade.
      st.bed?.stop(bedName && !muted && !hidden ? BED_FADE_SEC : 0);
      st.bed = null;
      st.bedKey = bedName;
      if (bedName) {
        st.bed = startBed(out.ctx, out.destination, bedName, {
          volume: out.volume ?? 0.7,
          muffled: indoors,
          candidate,
          timers: host.timers,
          deps: host.deps,
        });
      }
    } else if (st.bed) st.bed.muffle(indoors);
  }

  return {
    sync,
    candidate,
    /** A lightning flash: the storm's roll follows a second or two later. */
    strike() {
      if (!st.bed || !WEATHER_BEDS[st.bedKey]?.thunder) return null;
      const at = st.bed.thunder(thunderPlan(rand));
      if (at !== null) {
        st.thunders += 1;
        st.lastThunderAt = at;
      }
      return at;
    },
    stop() {
      st.bed?.stop(0);
      st.bed = null;
      st.bedKey = '';
      setCrackle('', 0);
    },
    state: () => ({
      bed: st.bedKey || 'none',
      candidate,
      crackle: st.crackleKey ? st.crackleKey.split(':')[0] : 'none',
      muffled: Boolean(st.bed?.muffled),
      thunders: st.thunders,
      nodes: st.bed ? st.bed.nodes : 0,
      rain: st.bed?.rain || null,
    }),
  };
}
