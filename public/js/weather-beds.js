/**
 * WEATHER SOUND (#796, ours; solo preview only): quiet looping beds under the weather presets,
 * made in Web Audio from filtered noise, because no Tiny Speck rain, wind or thunder recording
 * survives (sound-keys.json and the audio folders hold none: RAIN plays only a short synth
 * recipe, CAMERA_WIND and CUBIMAL_WIND_* are wind-up toys). Nothing is sampled from videos or
 * taken from any outside recording. Austin 2026-11-29: "Do the new weather effects have
 * corresponding sound effects? If not we should add some subtle background sound effects."
 *
 *   light rain    soft sparse patter
 *   rain          fuller patter over a low wash
 *   thunderstorm  rain, plus a distant rumble (a low noise swell of 2-6 s) a second or two after
 *                 each lightning flash the view draws; never a crack
 *   flurries      a faint airy breeze
 *   blizzard      gusting wind with slow swells
 *   fog           the faintest low air
 *   smoky haze    a faint low wind
 *   naraka        a faint low roar under the fireplace crackle; embers and firebog keep only the
 *                 crackle (Tiny Speck's Fireplace_1.1, played by the sound board as before)
 *
 * Cheap on purpose: one shared noise buffer per AudioContext (BED_NOISE_SECONDS of three channels
 * at BED_SAMPLE_RATE: white noise, sparse drops, dense drops, all from a seeded generator, the
 * drops' tails wrapped round the end so the loop has no seam); a bed is one looping source, a
 * channel splitter, a filter and a gain per layer and at most two slow LFOs (incommensurate rates,
 * so the swells never line up into a beat), about a dozen nodes; no per-drop scheduling and no
 * timers. A thunder rumble is five short-lived nodes started once per flash.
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
 * The ceiling every bed stays under: its level times the sum of its layers' gains times the
 * largest LFO swell (tests pin it). With the board's SFX volume (0.7) the loudest bed measures
 * well under the quietest street music (shots/weather-sound/levels.json).
 */
export const BED_GAIN_CEILING = 0.03;

/**
 * Thunder: a rumble starts delaySec after the flash, swells over attackSec (never a sharp crack:
 * two lowpasses at cutoffHz on white noise), rolls, and is gone after `seconds`.
 */
export const THUNDER = Object.freeze({
  delaySec: Object.freeze([1, 2]),
  seconds: Object.freeze([2, 6]),
  attackSec: Object.freeze([0.5, 1.2]),
  cutoffHz: Object.freeze([130, 250]),
  peak: Object.freeze([0.5, 0.9]), // times THUNDER_GAIN
});
export const THUNDER_GAIN = 0.045;
/** A rumble's gain ceiling: two lowpasses near 150 Hz leave little of white noise's energy. */
export const THUNDER_CEILING = 0.05;

/**
 * The beds. Layer: `ch` 0 white noise, 1 sparse drops, 2 dense drops; a biquad `filter` at `f`
 * Hz with `q`; `gain`; optional `mod` [lfo index, depth] (gain swings by gain x depth) and `fmod`
 * [lfo index, Hz] (the filter's frequency swings). `lfos` are the bed's LFO rates in Hz.
 */
export const WEATHER_BEDS = Object.freeze({
  'light-rain': Object.freeze({
    level: 1,
    lfos: [0.071, 0.043],
    layers: [
      { ch: 1, filter: 'bandpass', f: 2600, q: 0.7, gain: 0.0117, mod: [0, 0.3] },
      { ch: 0, filter: 'bandpass', f: 5200, q: 0.6, gain: 0.001, mod: [1, 0.4] },
    ],
  }),
  rain: Object.freeze({
    level: 1,
    lfos: [0.063, 0.037],
    layers: [
      { ch: 2, filter: 'bandpass', f: 2900, q: 0.6, gain: 0.0135, mod: [0, 0.25] },
      { ch: 0, filter: 'lowpass', f: 850, q: 0.5, gain: 0.0049, mod: [1, 0.35] },
      { ch: 0, filter: 'bandpass', f: 4800, q: 0.7, gain: 0.0014 },
    ],
  }),
  thunderstorm: Object.freeze({
    level: 1,
    thunder: true,
    lfos: [0.057, 0.031],
    layers: [
      { ch: 2, filter: 'bandpass', f: 2700, q: 0.6, gain: 0.0143, mod: [0, 0.3] },
      { ch: 0, filter: 'lowpass', f: 750, q: 0.5, gain: 0.0059, mod: [1, 0.4] },
      { ch: 0, filter: 'bandpass', f: 4500, q: 0.7, gain: 0.0015 },
    ],
  }),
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

/** PURE: a bed's loudest possible gain (level x the sum of layer gains at the top of their swings). */
export function bedGainBound(bed) {
  if (!bed) return 0;
  return (bed.level ?? 1) * bed.layers.reduce((n, L) => n + L.gain * (1 + (L.mod ? L.mod[1] : 0)), 0);
}

/** PURE: one rumble's shape from `rand` (0..1 draws): delay, length, attack, cutoff, peak and two rolls. */
export function thunderPlan(rand = Math.random) {
  const pick = ([a, b]) => a + (b - a) * rand();
  const seconds = pick(THUNDER.seconds);
  const attackSec = Math.min(pick(THUNDER.attackSec), seconds * 0.4);
  return {
    delaySec: pick(THUNDER.delaySec),
    seconds,
    attackSec,
    cutoffHz: pick(THUNDER.cutoffHz),
    peak: pick(THUNDER.peak) * THUNDER_GAIN,
    // Two softer swells after the first (a rumble rolls), as [time share, level share].
    rolls: [[0.4 + rand() * 0.15, 0.55 + rand() * 0.3], [0.62 + rand() * 0.15, 0.35 + rand() * 0.35]],
    offset: rand() * BED_NOISE_SECONDS,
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
 * Start a bed on `destination` (the SFX bus). Returns { name, nodes, muffled, muffle(on),
 * thunder(plan), stop(fadeSec) } or null for a name with no bed. `volume` is the board's SFX
 * volume; it fades in over `fadeSec`.
 */
export function startBed(ctx, destination, name, { volume = 0.7, muffled = false, fadeSec = BED_FADE_SEC } = {}) {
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

  const temps = new Set();
  let stopped = false;
  const handle = {
    name,
    muffled: Boolean(muffled),
    get nodes() { return nodes.length + temps.size; },
    /** Muffle (indoors) or open up, over 0.4 s. */
    muffle(on) {
      if (stopped || Boolean(on) === handle.muffled) return;
      handle.muffled = Boolean(on);
      rampTo(muffler.frequency, on ? MUFFLE_HZ : 16000, 0.4, ctx);
      rampTo(bus.gain, level * (on ? MUFFLE_LEVEL : 1), 0.4, ctx);
    },
    /** A rumble `plan.delaySec` from now (thunderPlan). Returns its start time, or null. */
    thunder(plan) {
      if (stopped || !plan) return null;
      const at = ctx.currentTime + plan.delaySec;
      const end = at + plan.seconds;
      const s = ctx.createBufferSource();
      s.buffer = buffer;
      s.loop = true;
      const sp = ctx.createChannelSplitter(3);
      const lp1 = ctx.createBiquadFilter();
      const lp2 = ctx.createBiquadFilter();
      for (const lp of [lp1, lp2]) {
        lp.type = 'lowpass';
        lp.frequency.value = plan.cutoffHz;
        lp.Q.value = 0.6;
      }
      const env = ctx.createGain();
      const g = env.gain;
      g.setValueAtTime(0, at);
      g.linearRampToValueAtTime(plan.peak, at + plan.attackSec);
      const tail = plan.seconds - plan.attackSec;
      for (const [share, lvl] of plan.rolls || []) {
        g.linearRampToValueAtTime(plan.peak * lvl, at + plan.attackSec + tail * share);
      }
      g.linearRampToValueAtTime(0, end);
      s.connect(sp);
      sp.connect(lp1, 0, 0);
      lp1.connect(lp2);
      lp2.connect(env);
      env.connect(bus);
      const parts = [s, sp, lp1, lp2, env];
      for (const p of parts) temps.add(p);
      s.onended = () => { for (const p of parts) { safeDisconnect(p); temps.delete(p); } };
      s.start(at, (plan.offset || 0) % BED_NOISE_SECONDS);
      s.stop(end + 0.05);
      return at;
    },
    /** Fade out over `fadeSec` (0: now) and let every node go. */
    stop(fadeSec = BED_FADE_SEC) {
      if (stopped) return;
      stopped = true;
      const t = ctx.currentTime;
      const all = [...nodes, ...temps];
      if (fadeSec > 0) {
        rampTo(fade.gain, 0, fadeSec, ctx);
        const end = t + fadeSec + 0.05;
        src.onended = () => { for (const node of all) safeDisconnect(node); };
        for (const node of [src, ...lfos]) { try { node.stop(end); } catch { /* not started */ } }
        for (const node of temps) { if (typeof node.stop === 'function') { try { node.stop(end); } catch { /* stopped */ } } }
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
 * (the SFX bus and the board's volume), isMuted(), playSoundLoop(key, opts), mode, rand.
 * sync({ name, shown, where, hidden }) every frame (cheap when nothing changed); strike() at each
 * lightning flash (drawn or not); stop() when the weather goes.
 */
export function createWeatherSound(host = {}) {
  const rand = host.rand || Math.random;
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
      if (bedName) st.bed = startBed(out.ctx, out.destination, bedName, { volume: out.volume ?? 0.7, muffled: indoors });
    } else if (st.bed) st.bed.muffle(indoors);
  }

  return {
    sync,
    /** A lightning flash: the storm's rumble follows a second or two later. */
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
      crackle: st.crackleKey ? st.crackleKey.split(':')[0] : 'none',
      muffled: Boolean(st.bed?.muffled),
      thunders: st.thunders,
      nodes: st.bed ? st.bed.nodes : 0,
    }),
  };
}
