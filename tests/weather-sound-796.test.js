/**
 * #796 weather sound (ours; solo preview only). Austin 2026-11-29: "Do the new weather effects
 * have corresponding sound effects? If not we should add some subtle background sound effects."
 * Then, after listening: "Blizzard sound is good. I don't like the rain or thunderstorm sounds."
 * js/weather-beds.js: the wind and air beds stay exactly as they were (filtered noise); the rain
 * has three candidates behind the solo QA switch &weathersound=a|b|c (a Tiny Speck's waterfall
 * processed live, b synthesized droplets, c both, the default); the thunder is a distant roll.
 * - the table: every preset is a bed, a crackle or both; levels under pinned ceilings; the noise
 *   beds unchanged; the three candidates and the switch;
 * - a fake AudioContext: fades of BED_FADE_SEC, a roll a second or two after each flash (a soft
 *   crackle, a 150-400 Hz roll, a low rumble, drifting across), muted = no nodes, hidden =
 *   stopped, indoors = muffled, shared buffers, pooled drop voices, the waterfall loaded once;
 * - the pure parts: droplet grains, the expander, the seamless loop;
 * - weather-view.js hands every flash to the sound, drawn or not, and passes the switch.
 * Run: node --test tests/weather-sound-796.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BED_FADE_SEC,
  BED_GAIN_CEILING,
  BED_NOISE_SECONDS,
  DEFAULT_RAIN_CANDIDATE,
  DROP_GRAINS,
  DROP_GRAIN_SEC,
  DROP_TICK_MS,
  DROP_VOICES,
  MUFFLE_HZ,
  RAIN_CANDIDATES,
  RAIN_GAIN_CEILING,
  RAIN_RECIPES,
  RECORDING,
  THUNDER,
  THUNDER_CEILING,
  THUNDER_GAIN,
  WEATHER_BEDS,
  WEATHER_CRACKLE,
  bedGainBound,
  bedNoiseBuffer,
  createWeatherSound,
  crossfadeLoop,
  dripVoice,
  dropGrainBank,
  dropVoice,
  loadRainRecording,
  makeDropGrains,
  rainCandidate,
  rainRecipe,
  resetRainRecording,
  shapeRecording,
  startBed,
  thinChannel,
  thunderPlan,
  weatherSoundFor,
} from '../public/js/weather-beds.js?v=299379fb';
import { FIRE_PRESETS, WEATHER_NAMES } from '../public/js/weather.js?v=5f181cf9';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

/** A Web Audio stand-in that records nodes, connections, starts and param automation. */
function fakeContext() {
  const ctx = {
    currentTime: 10,
    sampleRate: 48000,
    nodes: [],
    buffers: 0,
  };
  const param = (value = 0) => ({
    value,
    events: [],
    setValueAtTime(v, t) { this.events.push(['set', v, t]); this.value = v; },
    linearRampToValueAtTime(v, t) { this.events.push(['linear', v, t]); },
    exponentialRampToValueAtTime(v, t) { this.events.push(['exp', v, t]); },
    setTargetAtTime(v, t, k) { this.events.push(['target', v, t, k]); },
    cancelScheduledValues(t) { this.events.push(['cancel', null, t]); },
  });
  const node = (kind, extra = {}) => {
    const n = {
      kind,
      outputs: [],
      disconnected: false,
      connect(to, out = 0, input = 0) { n.outputs.push({ to, out, input }); return to; },
      disconnect() { n.disconnected = true; n.outputs = []; },
      ...extra,
    };
    ctx.nodes.push(n);
    return n;
  };
  ctx.createGain = () => node('gain', { gain: param(1) });
  ctx.createBiquadFilter = () => node('filter', { type: 'lowpass', frequency: param(350), Q: param(1) });
  ctx.createOscillator = () => node('osc', { type: 'sine', frequency: param(440), starts: [], stops: [], start(t) { this.starts.push(t); }, stop(t) { this.stops.push(t); } });
  ctx.createChannelSplitter = (n) => node('split', { channels: n });
  ctx.createChannelMerger = (n) => node('merge', { channels: n });
  ctx.createStereoPanner = () => node('pan', { pan: param(0) });
  ctx.createBufferSource = () => node('source', {
    buffer: null, loop: false, playbackRate: param(1), starts: [], stops: [], onended: null,
    start(t, offset, dur) { this.starts.push([t, offset, dur]); },
    stop(t) { this.stops.push(t); },
  });
  ctx.createBuffer = (channels, length, sampleRate) => {
    ctx.buffers += 1;
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { numberOfChannels: channels, length, sampleRate, duration: length / sampleRate, getChannelData: (c) => data[c] };
  };
  ctx.sfx = { kind: 'sfx-bus', connect() {}, disconnect() {} };
  return ctx;
}

const live = (ctx) => ctx.nodes.filter((n) => !n.disconnected);
const sources = (ctx) => ctx.nodes.filter((n) => n.kind === 'source');

/** Timers the test turns by hand. */
function fakeTimers() {
  const t = {
    intervals: new Map(),
    next: 1,
    setInterval(fn, ms) { const id = t.next++; t.intervals.set(id, { fn, ms }); return id; },
    clearInterval(id) { t.intervals.delete(id); },
    tick() { for (const { fn } of t.intervals.values()) fn(); },
  };
  return t;
}

function host(ctx, over = {}) {
  const loops = [];
  return {
    loops,
    mode: 'solo',
    rand: () => 0.5,
    timers: fakeTimers(),
    audio: () => ({ ctx, destination: ctx.sfx, volume: 0.7 }),
    isMuted: () => false,
    playSoundLoop(key, opts) {
      const l = { key, opts, stopped: false, stop() { this.stopped = true; } };
      loops.push(l);
      return l;
    },
    ...over,
  };
}

const NOISE_BEDS = ['flurries', 'blizzard', 'fog', 'smoky-haze', 'naraka'];
const RAIN_BEDS = ['light-rain', 'rain', 'thunderstorm'];

describe('#796 weather sound: the table', () => {
  it('every preset is a bed, a crackle or both; only the storm thunders', () => {
    for (const name of WEATHER_NAMES) {
      const s = weatherSoundFor(name);
      assert.ok(s.bed || s.crackle, `${name} has a sound`);
      assert.equal(Boolean(s.crackle), FIRE_PRESETS.includes(name), `${name}: crackle only on fire`);
      assert.equal(s.thunder, name === 'thunderstorm');
    }
    for (const name of [...RAIN_BEDS, 'flurries', 'blizzard', 'fog', 'smoky-haze']) {
      assert.equal(weatherSoundFor(name).bed, name);
    }
    assert.deepEqual(weatherSoundFor('naraka'), { bed: 'naraka', crackle: 'AMBIENT_FIREPLACE', thunder: false }, 'a low roar under the crackle');
    assert.equal(weatherSoundFor('embers').bed, null);
    assert.equal(weatherSoundFor('firebog').bed, null);
    assert.deepEqual(weatherSoundFor('clear'), { bed: null, crackle: null, thunder: false });
    // The crackle is still Tiny Speck's own Fireplace_1.1, at its old levels.
    const row = JSON.parse(read('public/assets/content/sound-keys.json')).keys.AMBIENT_FIREPLACE;
    assert.equal(row.zipFile, '1350094056-Fireplace_1.1.mp3');
    assert.deepEqual(Object.keys(WEATHER_CRACKLE).sort(), [...FIRE_PRESETS].sort());
    for (const c of Object.values(WEATHER_CRACKLE)) assert.ok(c.volume <= 0.22);
  });

  it('the wind, air and roar beds are exactly as Austin heard and kept them (and keep their loop places)', () => {
    // Austin 2026-11-29: "Blizzard sound is good." Flurries, fog, haze and Naraka are kept too.
    assert.deepEqual(JSON.parse(JSON.stringify(WEATHER_BEDS.blizzard)), {
      level: 1,
      lfos: [0.11, 0.043],
      layers: [
        { ch: 0, filter: 'bandpass', f: 520, q: 0.9, gain: 0.0098, mod: [0, 0.45], fmod: [1, 260] },
        { ch: 0, filter: 'bandpass', f: 1500, q: 2.5, gain: 0.0028, mod: [1, 0.6] },
        { ch: 0, filter: 'lowpass', f: 180, q: 0.5, gain: 0.0084 },
      ],
    });
    assert.deepEqual(JSON.parse(JSON.stringify(WEATHER_BEDS.flurries)).layers.map((L) => [L.filter, L.f, L.gain]), [['bandpass', 650, 0.006], ['highpass', 3200, 0.0012]]);
    assert.deepEqual(JSON.parse(JSON.stringify(WEATHER_BEDS.fog)).layers.map((L) => [L.filter, L.f, L.gain]), [['lowpass', 200, 0.0045]]);
    assert.deepEqual(JSON.parse(JSON.stringify(WEATHER_BEDS['smoky-haze'])).layers.map((L) => [L.filter, L.f, L.gain]), [['bandpass', 300, 0.0055]]);
    assert.deepEqual(JSON.parse(JSON.stringify(WEATHER_BEDS.naraka)).layers.map((L) => [L.filter, L.f, L.gain]), [['lowpass', 150, 0.014], ['bandpass', 320, 0.003]]);
    assert.deepEqual(Object.keys(WEATHER_BEDS), ['light-rain', 'rain', 'thunderstorm', 'flurries', 'blizzard', 'fog', 'smoky-haze', 'naraka']);
    // The same nodes and the same loop offset whichever rain candidate is asked for.
    const shape = (candidate) => {
      const ctx = fakeContext();
      startBed(ctx, ctx.sfx, 'blizzard', { candidate, timers: false });
      return JSON.stringify(ctx.nodes.map((n) => [n.kind, n.type, n.frequency?.value, n.gain?.value, n.starts]));
    };
    assert.equal(shape('a'), shape('b'));
    assert.equal(shape('b'), shape('c'));
    const ctx = fakeContext();
    startBed(ctx, ctx.sfx, 'blizzard');
    assert.deepEqual(sources(ctx)[0].starts[0], [10, (4 * 0.83) % BED_NOISE_SECONDS, undefined]);
  });

  it('three rain candidates, c the default; anything else asked for is the default', () => {
    assert.deepEqual([...RAIN_CANDIDATES], ['a', 'b', 'c']);
    assert.equal(DEFAULT_RAIN_CANDIDATE, 'c');
    assert.equal(rainCandidate('A'), 'a');
    assert.equal(rainCandidate('b'), 'b');
    for (const v of [undefined, '', 'z', 'ab', 3]) assert.equal(rainCandidate(v), 'c');
    // a: the waterfall only; b: drops over a wash, no recording; c: drops over a hint of the waterfall.
    for (const kind of ['light', 'rain', 'storm']) {
      assert.ok(RAIN_RECIPES.a[kind].recording && !RAIN_RECIPES.a[kind].drops);
      assert.ok(RAIN_RECIPES.b[kind].drops && RAIN_RECIPES.b[kind].wash && !RAIN_RECIPES.b[kind].recording);
      assert.ok(RAIN_RECIPES.c[kind].drops && RAIN_RECIPES.c[kind].recording);
      assert.ok(RAIN_RECIPES.c[kind].recording.gain < RAIN_RECIPES.a[kind].recording.gain, 'c: only a hint of the waterfall');
    }
    assert.equal(RAIN_RECIPES.a.light.recording.variant, 'sparse', 'light rain is the thinner take');
    assert.equal(RAIN_RECIPES.a.rain.recording.variant, 'full');
    assert.equal(rainRecipe(WEATHER_BEDS.rain), RAIN_RECIPES.c.rain);
    assert.equal(rainRecipe(WEATHER_BEDS.thunderstorm, 'a'), RAIN_RECIPES.a.storm);
    assert.equal(rainRecipe(WEATHER_BEDS.blizzard, 'a'), null);
  });

  it('the waterfall is Tiny Speck\'s own Waterfall_Background_1.1, as shipped', () => {
    const row = JSON.parse(read('public/assets/content/sound-keys.json')).keys[RECORDING.key];
    assert.equal(row.file, RECORDING.file);
    assert.match(row.url, /c2\.glitch\.bz\/sounds\/2012-09\/\d+-Waterfall_Background_1\.1\.mp3$/);
    assert.ok(readFileSync(join(root, 'public', RECORDING.file)).length > RECORDING.bytes, 'the file is longer than the part decoded');
    // The takes fit in the part decoded (about 70 s at the file's 158 kbps).
    for (const t of [...RECORDING.takes, RECORDING.body]) {
      assert.ok(t.at + (RECORDING.seconds + RECORDING.crossfade) * t.rate < 70, JSON.stringify(t));
      assert.ok(t.rate >= 1, 'played faster, never slower: smaller splashes');
    }
    assert.ok(RECORDING.highpass >= 1400, 'the roar and gurgle (under 900 Hz in the file) go');
    assert.ok(RECORDING.thin.sparse.k > RECORDING.thin.full.k && RECORDING.thin.sparse.ratio > RECORDING.thin.full.ratio);
  });

  it('quiet: every bed and every roll stays under its pinned ceiling; light < rain < storm', () => {
    assert.equal(BED_GAIN_CEILING, 0.03);
    assert.equal(RAIN_GAIN_CEILING, 0.08);
    assert.equal(THUNDER_CEILING, 0.1);
    for (const name of NOISE_BEDS) {
      const bed = WEATHER_BEDS[name];
      const bound = bedGainBound(bed);
      assert.ok(bound > 0 && bound <= BED_GAIN_CEILING, `${name}: ${bound}`);
      assert.ok((bed.lfos || []).length <= 2, `${name}: at most two LFOs`);
      for (const L of bed.layers) {
        if (L.mod) assert.ok(L.mod[1] < 1, `${name}: a swing never turns the gain over`);
        if (L.fmod) assert.ok(L.fmod[1] < L.f, `${name}: the filter never sweeps below 0 Hz`);
      }
    }
    for (const c of RAIN_CANDIDATES) {
      const b = (name) => bedGainBound(WEATHER_BEDS[name], c);
      for (const name of RAIN_BEDS) assert.ok(b(name) > 0 && b(name) <= RAIN_GAIN_CEILING, `${c} ${name}: ${b(name)}`);
      assert.ok(b('light-rain') < b('rain') && b('rain') < b('thunderstorm'), c);
      for (const kind of ['light', 'rain', 'storm']) {
        const r = RAIN_RECIPES[c][kind];
        for (const layer of [r.recording, r.wash]) if (layer?.sway) assert.ok(layer.sway[1] < 1);
        if (r.recording?.fsweep) assert.ok(r.recording.fsweep < r.recording.lowpass);
        if (r.drops) {
          assert.ok(r.drops.swell[1] < 1);
          if (kind === 'light') assert.ok(r.drops.rate <= 10, 'light rain: sparse');
          if (kind !== 'light') assert.ok(r.drops.rate > RAIN_RECIPES[c].light.drops.rate * 2);
        }
      }
    }
    assert.ok(bedGainBound(WEATHER_BEDS.fog) < bedGainBound(WEATHER_BEDS.flurries));
    assert.ok(bedGainBound(WEATHER_BEDS.flurries) < bedGainBound(WEATHER_BEDS.blizzard));
    for (const k of ['crackle', 'roll', 'low']) assert.ok(THUNDER_GAIN * THUNDER[k][1] <= THUNDER_CEILING, k);
  });

  it('a distant roll: 1-2 s after the flash, 5-9 s long, a soft crackle, a 150-400 Hz roll, a low tail, drifting across', () => {
    for (const r of [0, 0.3, 0.999]) {
      const p = thunderPlan(() => r);
      assert.ok(p.delaySec >= 1 && p.delaySec <= 2, `delay ${p.delaySec}`);
      assert.ok(p.seconds >= 5 && p.seconds <= 9, `length ${p.seconds}`);
      assert.ok(p.crackle.attack >= 0.05, `the crackle swells, never a crack: ${p.crackle.attack}`);
      assert.ok(p.crackle.decay <= 0.5);
      assert.ok(p.roll.hz >= 150 && p.roll.hz <= 400, `a phone speaker carries the roll: ${p.roll.hz}`);
      assert.ok(p.low.hz <= 150);
      assert.ok(p.low.attack > p.roll.attack, 'the low rumble comes up last');
      assert.ok(p.roll.end < 1, 'the roll ends before the rumble: the tail is low');
      assert.ok(p.crackle.peak < p.roll.peak, 'the roll leads, the crackle only starts it');
      for (const k of ['crackle', 'roll', 'low']) assert.ok(p[k].peak <= THUNDER_CEILING);
      assert.ok(Math.sign(p.pan.from) !== Math.sign(p.pan.to), 'it drifts towards the other side');
      assert.ok(Math.abs(p.pan.from) <= 0.5 && Math.abs(p.pan.to) < Math.abs(p.pan.from) + 0.01, 'only slightly');
    }
  });
});

describe('#796 weather sound: the pure parts', () => {
  it('droplet grains: 32 varied bursts, soft at both ends, the brightest the shortest', () => {
    const sr = 24000;
    const g = makeDropGrains(sr);
    assert.equal(g.grains.length, DROP_GRAINS);
    assert.equal(g.data.length, DROP_GRAINS * Math.floor(sr * DROP_GRAIN_SEC));
    assert.equal(JSON.stringify(makeDropGrains(sr)), JSON.stringify(g), 'seeded');
    const kinds = new Set(g.grains.map((x) => x.kind));
    assert.deepEqual([...kinds].sort(), ['plink', 'tap']);
    assert.ok(g.grains.filter((x) => x.kind === 'plink').length < DROP_GRAINS / 3, 'mostly taps');
    for (const x of g.grains) {
      const a = Math.round(x.offset * sr);
      const n = Math.round(x.dur * sr);
      let peak = 0;
      for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(g.data[a + i]));
      assert.ok(Math.abs(peak - 1) < 1e-6, 'peak 1');
      assert.ok(Math.abs(g.data[a]) < 0.05 && Math.abs(g.data[a + 1]) < 0.3, 'a soft start, never a click');
      assert.ok(Math.abs(g.data[a + n - 1]) < 1e-6, 'faded to nothing');
      assert.ok(x.dur <= DROP_GRAIN_SEC);
    }
    const third = Math.floor(DROP_GRAINS / 3);
    const avg = (xs) => xs.reduce((s, x) => s + x.dur, 0) / xs.length;
    assert.ok(avg(g.grains.slice(-third)) < avg(g.grains.slice(0, third)), 'bright drops are short ticks');
  });

  it('drops at a distance: most far and faint, a few near and bright; drips heavier and lower', () => {
    let far = 0;
    let rnd = 1;
    const r = () => { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647; };
    const vs = Array.from({ length: 2000 }, () => dropVoice(r(), r(), r(), 0.05));
    for (const v of vs) {
      if (v.gain < 0.05 * 0.4) far++;
      assert.ok(v.gain > 0 && v.gain <= 0.05);
      assert.ok(v.rate >= 0.86 && v.rate <= 1.18);
      assert.ok(Math.abs(v.pan) <= 0.9);
      assert.ok(v.grain >= 0 && v.grain < DROP_GRAINS);
    }
    assert.ok(far > vs.length * 0.6, `most are far: ${far}`);
    assert.ok(new Set(vs.map((v) => v.grain)).size > DROP_GRAINS / 2, 'many different grains');
    const loud = vs.filter((v) => v.gain > 0.04);
    const quiet = vs.filter((v) => v.gain < 0.01);
    const meanGrain = (xs) => xs.reduce((s, v) => s + v.grain, 0) / xs.length;
    assert.ok(meanGrain(loud) > meanGrain(quiet), 'near drops are brighter');
    const d = dripVoice(0.5, 0.5, 0.05);
    assert.ok(d.rate < 0.86 && d.gain >= 0.05 * 0.55 && d.grain < DROP_GRAINS * 0.3);
  });

  it('the expander thins: a steady floor drops away, the drops stay', () => {
    const sr = 22050;
    const n = sr * 2;
    const x = new Float32Array(n);
    let s = 3;
    const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647 * 2 - 1; };
    for (let i = 0; i < n; i++) x[i] = 0.05 * r();
    const hits = [];
    for (let k = 1; k < 40; k++) {
      const at = Math.floor((k / 40) * n);
      hits.push(at);
      for (let j = 0; j < 200; j++) x[at + j] += 0.8 * Math.exp(-j / 40) * r();
    }
    const floorBefore = Math.abs(x[Math.floor(hits[3] + (hits[4] - hits[3]) / 2)]);
    const y = thinChannel(Float32Array.from(x), sr, { k: 1.25, ratio: 2 });
    const rms = (a, from, to) => { let t = 0; for (let i = from; i < to; i++) t += a[i] * a[i]; return Math.sqrt(t / (to - from)); };
    const gapFrom = hits[10] + 400;
    const gapTo = hits[11] - 50;
    assert.ok(rms(y, gapFrom, gapTo) < rms(x, gapFrom, gapTo) * 0.6, 'the floor between drops is lower');
    assert.ok(rms(y, hits[10], hits[10] + 120) > rms(x, hits[10], hits[10] + 120) * 0.8, 'the drop itself stays');
    assert.ok(floorBefore >= 0);
  });

  it('the loop: its end runs straight into its start', () => {
    const sr = 1000;
    const loopLen = 800;
    const data = Float32Array.from({ length: 1000 }, (_, i) => Math.sin(i * 0.37) + 0.3 * Math.sin(i * 0.011));
    const out = crossfadeLoop(data, loopLen, 200);
    assert.equal(out.length, loopLen);
    // out[0] is (almost) the sample that would follow out[loopLen-1] in the source.
    assert.ok(Math.abs(out[0] - data[loopLen]) < 1e-6);
    assert.ok(Math.abs(out[loopLen - 1] - data[loopLen - 1]) < 1e-6);
    const shaped = shapeRecording([data.map((v) => v * 0.1), data.map((v) => v * 0.2)], sr, {
      ...RECORDING, seconds: 0.8, crossfade: 0.2,
    });
    for (const variant of ['full', 'sparse']) {
      const [L, R] = shaped[variant];
      assert.equal(L.length, loopLen);
      let sum = 0;
      for (let i = 0; i < loopLen; i++) sum += L[i] * L[i] + R[i] * R[i];
      assert.ok(Math.abs(Math.sqrt(sum / (2 * loopLen)) - 0.25) < 1e-3, 'normalized');
    }
  });
});

describe('#796 weather sound: in a (fake) AudioContext', () => {
  it('a bed fades in over 1.5 s, out over 1.5 s, and its sources stop after the fade', () => {
    for (const name of ['blizzard', 'rain']) {
      const ctx = fakeContext();
      const bed = startBed(ctx, ctx.sfx, name, { volume: 0.7, timers: false });
      const fade = ctx.nodes.find((n) => n.outputs.some((o) => o.to === ctx.sfx));
      assert.ok(fade, 'the bed reaches the SFX bus');
      assert.deepEqual(fade.gain.events.slice(0, 2), [['set', 0, 10], ['linear', 1, 10 + BED_FADE_SEC]]);
      assert.equal(BED_FADE_SEC, 1.5);
      bed.scheduleUntil(12);
      ctx.currentTime = 20;
      bed.stop();
      assert.deepEqual(fade.gain.events.at(-1), ['linear', 0, 20 + BED_FADE_SEC]);
      for (const s of [...sources(ctx), ...ctx.nodes.filter((n) => n.kind === 'osc')]) {
        if (s.starts.length) assert.ok(s.stops.at(-1) >= 20 + BED_FADE_SEC, `${name}: stops after the fade, not before`);
      }
    }
  });

  it('a preset change crossfades: the old bed fades out while the new one fades in', () => {
    const ctx = fakeContext();
    const snd = createWeatherSound(host(ctx));
    snd.sync({ name: 'light-rain', shown: true, where: 'open sky' });
    const first = sources(ctx)[0];
    ctx.currentTime = 30;
    snd.sync({ name: 'blizzard', shown: true, where: 'open sky' });
    assert.ok(first.stops.at(-1) >= 30 + BED_FADE_SEC, 'light rain fades out');
    assert.equal(snd.state().bed, 'blizzard');
    const second = sources(ctx).at(-1);
    assert.notEqual(second, first);
    assert.deepEqual(second.starts[0][0], 30);
  });

  it('b and c: drops on a pool of voices from one grain bank, scheduled ahead by a timer, each varied', () => {
    for (const candidate of ['b', 'c']) {
      const ctx = fakeContext();
      const h = host(ctx, { candidate });
      const snd = createWeatherSound(h);
      snd.sync({ name: 'rain', shown: true, where: 'open sky' });
      assert.equal(snd.state().candidate, candidate);
      const [timer] = h.timers.intervals.values();
      assert.ok(timer && timer.ms === DROP_TICK_MS, 'one scheduler');
      const bank = dropGrainBank(ctx);
      const pans = ctx.nodes.filter((n) => n.kind === 'pan');
      assert.equal(pans.length, DROP_VOICES, 'a fixed pool of voices');
      // Ten seconds of ticks: roughly the recipe's rate of drops, each its own short source.
      for (let i = 0; i < 67; i++) { ctx.currentTime += DROP_TICK_MS / 1000; h.timers.tick(); }
      const drops = sources(ctx).filter((s) => s.buffer === bank.buffer);
      const rate = RAIN_RECIPES[candidate].rain.drops.rate + RAIN_RECIPES[candidate].rain.drops.drips;
      assert.ok(drops.length > rate * 10 * 0.6 && drops.length < rate * 10 * 1.5, `${drops.length} drops for ${rate}/s`);
      assert.ok(drops.every((s) => s.starts[0][0] >= 10 && s.starts[0][0] <= ctx.currentTime + 0.5), 'scheduled a moment ahead, never far');
      assert.ok(new Set(drops.map((s) => s.playbackRate.value.toFixed(6))).size > drops.length * 0.9, 'pitched each');
      assert.ok(new Set(drops.map((s) => s.starts[0][1])).size > DROP_GRAINS / 2, 'many grains');
      for (const s of drops) assert.ok(s.starts[0][2] <= DROP_GRAIN_SEC + 1e-9, 'one grain each');
      const panned = new Set(pans.flatMap((p) => p.pan.events.map((e) => e[1].toFixed(2))));
      assert.ok(panned.size > 20, 'panned each');
      // A stall: no burst of late drops, it carries on from now.
      ctx.currentTime += 5;
      const before = sources(ctx).length;
      h.timers.tick();
      assert.ok(sources(ctx).length - before < 30);
      snd.stop();
      assert.equal(h.timers.intervals.size, 0, 'the timer goes with the bed');
      assert.equal(live(ctx).length, 0);
    }
  });

  it('a and c: the waterfall is fetched and decoded once, shaped in an OfflineAudioContext, and loops in', async () => {
    resetRainRecording();
    const fetched = [];
    let decodes = 0;
    let renders = 0;
    const sr = RECORDING.sampleRate;
    class Offline {
      constructor(ch, len, rate) {
        this.ch = ch; this.len = len; this.rate = rate;
        const c = fakeContext();
        Object.assign(this, { createBufferSource: c.createBufferSource, createBiquadFilter: c.createBiquadFilter, createGain: c.createGain, createChannelMerger: c.createChannelMerger });
        this.destination = { kind: 'destination' };
        this.made = c;
      }
      async startRendering() {
        renders += 1;
        assert.equal(this.rate, sr);
        const takes = this.made.nodes.filter((n) => n.kind === 'source');
        assert.equal(takes.length, RECORDING.takes.length + 1, 'two takes and the body');
        assert.deepEqual(takes.map((t) => t.playbackRate.value), [...RECORDING.takes.map((t) => t.rate), RECORDING.body.rate]);
        const hp = this.made.nodes.filter((n) => n.kind === 'filter' && n.type === 'highpass' && n.frequency.value === RECORDING.highpass);
        assert.ok(hp.length >= 4, 'steep highpasses on both takes');
        const data = [0, 1].map((c) => Float32Array.from({ length: this.len }, (_, i) => Math.sin(i * (0.3 + c * 0.1)) * (i % 400 < 30 ? 1 : 0.05)));
        return { getChannelData: (c) => data[c] };
      }
    }
    const ctx = fakeContext();
    ctx.decodeAudioData = (bytes) => { decodes += 1; return Promise.resolve({ duration: 72, length: 72 * 44100, bytes: bytes.byteLength }); };
    const deps = {
      OfflineContext: Offline,
      fetchImpl: async (url) => { fetched.push(url); return { ok: true, arrayBuffer: async () => new ArrayBuffer(2_200_000) }; },
    };
    const h = host(ctx, { candidate: 'a', deps });
    const snd = createWeatherSound(h);
    snd.sync({ name: 'rain', shown: true, where: 'open sky' });
    assert.equal(snd.state().rain.recording, 'loading');
    assert.equal(sources(ctx).length, 0, 'a: nothing plays before the waterfall is ready (no drops)');
    const loops = await loadRainRecording(ctx, deps);
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(fetched.length, 1);
    assert.match(fetched[0], /assets\/audio\/sfx\/AMBIENT_WATERFALL\.mp3$/);
    assert.equal(decodes, 1, 'only the first bytes, decoded once');
    assert.equal(renders, 1);
    assert.equal(loops.full.numberOfChannels, 2);
    assert.equal(loops.full.length, RECORDING.seconds * sr);
    assert.equal(snd.state().rain.recording, 'full');
    const playing = sources(ctx).find((s) => s.buffer === loops.full);
    assert.ok(playing && playing.loop, 'the full loop plays, looping');
    const g = ctx.nodes.find((n) => n.kind === 'gain' && n.gain.events.some((e) => e[0] === 'linear' && e[1] === RAIN_RECIPES.a.rain.recording.gain));
    assert.ok(g, 'it fades in to its level');
    // Light rain takes the sparse loop; c's hint takes the same loops; nothing is fetched again.
    snd.sync({ name: 'light-rain', shown: true, where: 'open sky' });
    assert.ok(sources(ctx).some((s) => s.buffer === loops.sparse));
    const c = createWeatherSound(host(ctx, { candidate: 'c', deps }));
    c.sync({ name: 'thunderstorm', shown: true, where: 'open sky' });
    assert.equal(c.state().rain.recording, 'full');
    assert.equal(fetched.length, 1);
    snd.stop();
    c.stop();
    resetRainRecording();
  });

  it('without the waterfall (no OfflineAudioContext, a failed fetch) a and c stay quiet or drops-only, never throw', async () => {
    resetRainRecording();
    const ctx = fakeContext();
    const a = createWeatherSound(host(ctx, { candidate: 'a', deps: { fetchImpl: async () => ({ ok: false }), OfflineContext: class {} } }));
    a.sync({ name: 'rain', shown: true, where: 'open sky' });
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(a.state().bed, 'rain');
    a.stop();
    resetRainRecording();
  });

  it('thunder follows each flash a second or two later as a roll; rain never thunders', () => {
    const ctx = fakeContext();
    const snd = createWeatherSound(host(ctx, { rand: () => 0.25 }));
    snd.sync({ name: 'thunderstorm', shown: true, where: 'open sky' });
    const before = ctx.nodes.length;
    ctx.currentTime = 50;
    const at = snd.strike();
    assert.ok(at >= 51 && at <= 52, `roll at ${at}`);
    const made = ctx.nodes.slice(before);
    const rollSources = made.filter((n) => n.kind === 'source');
    assert.equal(rollSources.length, 3, 'a crackle, a roll and a rumble');
    assert.equal(new Set(rollSources.map((s) => s.buffer)).size, 1, 'one shared texture');
    for (const s of rollSources) {
      assert.equal(s.starts[0][0], at);
      assert.ok(s.stops[0] - at >= 5 && s.stops[0] - at <= 9.1);
    }
    assert.ok(rollSources.some((s) => s.playbackRate.value < 1), 'the rumble is the texture played slower');
    const filters = made.filter((n) => n.kind === 'filter');
    assert.ok(filters.some((f) => f.type === 'bandpass' && f.frequency.value >= 150 && f.frequency.value <= 400), 'a 150-400 Hz roll');
    assert.ok(filters.some((f) => f.type === 'lowpass' && f.frequency.value <= 150), 'a low rumble');
    assert.ok(filters.some((f) => f.type === 'lowpass' && f.frequency.value <= 2000 && f.frequency.value > 1000), 'a softened crackle');
    const envs = made.filter((n) => n.kind === 'gain');
    for (const e of envs) {
      const [set0, rise] = e.gain.events.filter((x) => x[0] !== 'cancel');
      assert.deepEqual(set0.slice(0, 2), ['set', 0]);
      const firstUp = e.gain.events.find((x) => x[0] === 'linear' && x[1] > 0);
      assert.ok(firstUp[2] - at >= 0.05, 'every layer swells, nothing cracks');
      assert.ok(rise);
    }
    const pans = made.filter((n) => n.kind === 'pan');
    assert.ok(pans.some((p) => p.pan.events.some((x) => x[0] === 'linear')), 'the roll drifts across');
    assert.equal(snd.state().thunders, 1);
    snd.sync({ name: 'rain', shown: true, where: 'open sky' });
    assert.equal(snd.strike(), null);
  });

  it('muted: no nodes at all; muting a playing bed takes every node away and stops the crackle', () => {
    const ctx = fakeContext();
    let muted = true;
    const h = host(ctx, { isMuted: () => muted });
    const snd = createWeatherSound(h);
    snd.sync({ name: 'thunderstorm', shown: true, where: 'open sky' });
    snd.sync({ name: 'naraka', shown: true, where: 'Naraka' });
    assert.equal(ctx.nodes.length, 0);
    assert.equal(h.loops.length, 0);
    muted = false;
    snd.sync({ name: 'naraka', shown: true, where: 'Naraka' });
    assert.ok(live(ctx).length > 0);
    assert.equal(h.loops.at(-1).key, 'AMBIENT_FIREPLACE');
    assert.equal(snd.state().bed, 'naraka');
    muted = true;
    snd.sync({ name: 'naraka', shown: true, where: 'Naraka' });
    assert.equal(live(ctx).length, 0, 'every node let go');
    assert.equal(h.loops.at(-1).stopped, true);
    assert.equal(snd.state().nodes, 0);
    // A storm mid-roll, muted: the roll and the drops go too.
    muted = false;
    snd.sync({ name: 'thunderstorm', shown: true, where: 'open sky' });
    h.timers.tick();
    snd.strike();
    muted = true;
    snd.sync({ name: 'thunderstorm', shown: true, where: 'open sky' });
    assert.equal(live(ctx).length, 0);
    assert.equal(h.timers.intervals.size, 0);
  });

  it('hidden (tab or pause) stops it; indoors muffles it; other places with no weather are silent', () => {
    const ctx = fakeContext();
    const snd = createWeatherSound(host(ctx));
    snd.sync({ name: 'rain', shown: true, where: 'open sky' });
    snd.sync({ name: 'rain', shown: true, where: 'open sky', hidden: true });
    assert.equal(live(ctx).length, 0);
    assert.equal(snd.state().bed, 'none');
    snd.sync({ name: 'rain', shown: false, where: 'indoors' });
    assert.equal(snd.state().bed, 'rain');
    assert.equal(snd.state().muffled, true);
    const muffler = ctx.nodes.filter((n) => n.kind === 'filter' && n.frequency.events.some((e) => e[1] === MUFFLE_HZ));
    assert.equal(muffler.length, 1, 'a lowpass indoors');
    snd.sync({ name: 'rain', shown: true, where: 'open sky' });
    assert.equal(snd.state().muffled, false, 'out the door: open again');
    snd.sync({ name: 'rain', shown: false, where: 'a cave' });
    assert.equal(snd.state().bed, 'none');
    snd.sync({ name: 'clear', shown: false, where: 'clear' });
    assert.equal(snd.state().bed, 'none');
  });

  it('never in multiplayer', () => {
    const ctx = fakeContext();
    const h = host(ctx, { mode: 'multiplayer' });
    const snd = createWeatherSound(h);
    snd.sync({ name: 'naraka', shown: true, where: 'Naraka' });
    snd.sync({ name: 'rain', shown: true, where: 'open sky' });
    assert.equal(ctx.nodes.length, 0);
    assert.equal(h.loops.length, 0);
    assert.equal(h.timers.intervals.size, 0);
  });

  it('cheap: shared buffers, a handful of nodes a noise bed, a small fixed pool for the rain', () => {
    const ctx = fakeContext();
    const counts = {};
    for (const c of RAIN_CANDIDATES) {
      for (const name of Object.keys(WEATHER_BEDS)) {
        const before = ctx.nodes.length;
        const bed = startBed(ctx, ctx.sfx, name, { candidate: c, timers: false });
        counts[`${c}:${name}`] = ctx.nodes.length - before;
        assert.equal(bed.nodes, counts[`${c}:${name}`]);
        bed.thunder(thunderPlan(() => 0.5));
        bed.stop(0);
      }
    }
    // One noise buffer, one grain bank, one thunder texture (the waterfall is not made in a fake).
    assert.equal(ctx.buffers, 3);
    for (const name of NOISE_BEDS) assert.ok(counts[`a:${name}`] <= 16, `${name}: ${counts[`a:${name}`]} nodes`);
    for (const c of RAIN_CANDIDATES) for (const name of RAIN_BEDS) assert.ok(counts[`${c}:${name}`] <= 32, `${c} ${name}: ${counts[`${c}:${name}`]} nodes`);
    assert.equal(bedNoiseBuffer(ctx), bedNoiseBuffer(ctx));
  });

  it('the noise loop has no seam: each channel wraps round as smoothly as it runs', () => {
    const ctx = fakeContext();
    const buf = bedNoiseBuffer(ctx);
    assert.equal(buf.duration, BED_NOISE_SECONDS);
    assert.equal(bedNoiseBuffer(ctx), buf, 'cached');
    for (let c = 0; c < 3; c++) {
      const d = buf.getChannelData(c);
      const n = d.length;
      const steps = [];
      for (let i = 1; i < n; i++) steps.push(Math.abs(d[i] - d[i - 1]));
      steps.sort((a, b) => a - b);
      const p999 = steps[Math.floor(steps.length * 0.999)];
      const seam = Math.abs(d[0] - d[n - 1]);
      assert.ok(seam <= p999, `channel ${c}: seam ${seam} vs 99.9% ${p999}`);
      let peak = 0;
      for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i]));
      assert.ok(peak <= 8, `channel ${c} stays sane: ${peak}`);
    }
  });
});

describe('#796 weather sound: the QA switch and weather-view.js', () => {
  /** game.js's weatherRequest on its own, from its source. */
  const gate = () => {
    const m = read('public/game.js').match(/function weatherRequest\(search, mode, scope\) \{[\s\S]*?\n\}/);
    return new Function(`${m[0]}; return weatherRequest;`)();
  };

  it('&weathersound=a|b|c rides with ?weather= only, on a solo page; anything else is left out', () => {
    const g = gate();
    assert.deepEqual(g('?weather=rain&weathersound=a', 'solo', {}), { name: 'rain', seed: 0, sound: 'a' });
    assert.deepEqual(g('?weather=thunderstorm&weathersound=B', 'solo', {}), { name: 'thunderstorm', seed: 0, sound: 'b' });
    assert.deepEqual(g('?weather=rain&weathersound=z', 'solo', {}), { name: 'rain', seed: 0 });
    assert.deepEqual(g('?weather=rain', 'solo', {}), { name: 'rain', seed: 0 });
    assert.equal(g('?weathersound=a', 'solo', {}), null, 'the switch alone loads nothing');
    assert.equal(g('?weather=rain&weathersound=a', 'multiplayer', {}), null);
    // Nothing else in the game reads it.
    const hits = [];
    for (const f of ['public/game.js', 'public/js/online-boot.js', 'public/js/weather.js']) {
      if (read(f).includes('weathersound')) hits.push(f);
    }
    assert.deepEqual(hits, ['public/game.js']);
    const game = read('public/game.js');
    const from = game.lastIndexOf('/**', game.indexOf('function weatherRequest('));
    const to = game.indexOf('\n}', game.indexOf('function weatherRequest('));
    const at = [...game.matchAll(/weathersound/g)].map((m) => m.index);
    assert.ok(at.length >= 2 && at.every((i) => i > from && i < to), 'only weatherRequest (and its comments) read it');
  });

  it('weather-view.js passes the switch, hands every flash to the sound whether or not it is drawn, and goes through the SFX bus', () => {
    const view = read('public/js/weather-view.js');
    assert.match(view, /import \{[^}]*createWeatherSound[^}]*\} from '\.\/weather-beds\.js/);
    assert.match(view, /candidate: host\.request\?\.sound/);
    assert.match(view, /set\('weatherSoundCandidate', sound\.candidate\)/);
    const strike = view.indexOf('sound.strike()');
    assert.ok(strike > 0, 'a flash strikes the sound');
    // The strike is scheduled regardless of reduced motion; only the drawn flash checks it.
    const block = view.slice(view.lastIndexOf('if (tMs >= run.flashAt)', strike), strike + 40);
    assert.doesNotMatch(block.split('sound.strike()')[0], /reducedMotion\(\)\s*\?\s*Infinity/);
    const game = read('public/game.js');
    assert.match(game, /audio: \(\) => \(\{ ctx: audio\.ctx, destination: audio\.sfxGain, volume: audio\.board\?\.volume \}\)/);
  });
});
