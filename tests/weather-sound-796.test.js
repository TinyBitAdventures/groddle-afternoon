/**
 * #796 weather sound (ours; solo preview only). Austin 2026-11-29: "Do the new weather effects
 * have corresponding sound effects? If not we should add some subtle background sound effects."
 * No Tiny Speck rain, wind or thunder recording survives, so js/weather-beds.js makes quiet
 * looping beds from filtered noise; the fire presets keep Tiny Speck's Fireplace crackle.
 * - the table: every preset is a bed, a crackle or both; levels under a pinned ceiling;
 * - a fake AudioContext: fades of BED_FADE_SEC, thunder a second or two after each flash (never a
 *   crack), muted = no nodes, hidden = stopped, indoors = muffled, one shared noise buffer, a
 *   handful of nodes a bed, a seamless loop;
 * - weather-view.js hands every flash to the sound, drawn or not (reduced motion is visual only).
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
  MUFFLE_HZ,
  THUNDER,
  THUNDER_CEILING,
  THUNDER_GAIN,
  WEATHER_BEDS,
  WEATHER_CRACKLE,
  bedGainBound,
  bedNoiseBuffer,
  createWeatherSound,
  startBed,
  thunderPlan,
  weatherSoundFor,
} from '../public/js/weather-beds.js?v=5fa3edf7';
import { FIRE_PRESETS, WEATHER_NAMES } from '../public/js/weather.js?v=35a226aa';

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
    setTargetAtTime(v, t) { this.events.push(['target', v, t]); },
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
  ctx.createBufferSource = () => node('source', {
    buffer: null, loop: false, playbackRate: param(1), starts: [], stops: [], onended: null,
    start(t, offset) { this.starts.push([t, offset]); },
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

function host(ctx, over = {}) {
  const loops = [];
  return {
    loops,
    mode: 'solo',
    rand: () => 0.5,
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

describe('#796 weather sound: the table', () => {
  it('every preset is a bed, a crackle or both; only the storm thunders', () => {
    for (const name of WEATHER_NAMES) {
      const s = weatherSoundFor(name);
      assert.ok(s.bed || s.crackle, `${name} has a sound`);
      assert.equal(Boolean(s.crackle), FIRE_PRESETS.includes(name), `${name}: crackle only on fire`);
      assert.equal(s.thunder, name === 'thunderstorm');
    }
    for (const name of ['light-rain', 'rain', 'thunderstorm', 'flurries', 'blizzard', 'fog', 'smoky-haze']) {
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

  it('quiet: every bed and every rumble stays under the pinned ceiling', () => {
    assert.equal(BED_GAIN_CEILING, 0.03);
    assert.equal(THUNDER_CEILING, 0.05);
    for (const [name, bed] of Object.entries(WEATHER_BEDS)) {
      const bound = bedGainBound(bed);
      assert.ok(bound > 0 && bound <= BED_GAIN_CEILING, `${name}: ${bound}`);
      assert.ok((bed.lfos || []).length <= 2, `${name}: at most two LFOs`);
      for (const L of bed.layers) {
        if (L.mod) assert.ok(L.mod[1] < 1, `${name}: a swing never turns the gain over`);
        if (L.fmod) assert.ok(L.fmod[1] < L.f, `${name}: the filter never sweeps below 0 Hz`);
      }
    }
    // The faintest beds really are the faintest.
    assert.ok(bedGainBound(WEATHER_BEDS.fog) < bedGainBound(WEATHER_BEDS['light-rain']));
    assert.ok(bedGainBound(WEATHER_BEDS['light-rain']) < bedGainBound(WEATHER_BEDS.rain));
    assert.ok(bedGainBound(WEATHER_BEDS.flurries) < bedGainBound(WEATHER_BEDS.blizzard));
    assert.ok(THUNDER_GAIN * THUNDER.peak[1] <= THUNDER_CEILING);
  });

  it('a rumble, never a crack: low, slow to swell, 2-6 s, a second or two after the flash', () => {
    for (const r of [0, 0.3, 0.999]) {
      const p = thunderPlan(() => r);
      assert.ok(p.delaySec >= 1 && p.delaySec <= 2, `delay ${p.delaySec}`);
      assert.ok(p.seconds >= 2 && p.seconds <= 6, `length ${p.seconds}`);
      assert.ok(p.attackSec >= 0.5, `attack ${p.attackSec}`);
      assert.ok(p.cutoffHz <= 250, `cutoff ${p.cutoffHz}`);
      assert.ok(p.peak <= THUNDER_GAIN);
    }
  });
});

describe('#796 weather sound: in a (fake) AudioContext', () => {
  it('a bed fades in over 1.5 s, out over 1.5 s, and its sources stop after the fade', () => {
    const ctx = fakeContext();
    const bed = startBed(ctx, ctx.sfx, 'rain', { volume: 0.7 });
    const fade = ctx.nodes.find((n) => n.outputs.some((o) => o.to === ctx.sfx));
    assert.ok(fade, 'the bed reaches the SFX bus');
    assert.deepEqual(fade.gain.events.slice(0, 2), [['set', 0, 10], ['linear', 1, 10 + BED_FADE_SEC]]);
    assert.equal(BED_FADE_SEC, 1.5);
    ctx.currentTime = 20;
    bed.stop();
    assert.deepEqual(fade.gain.events.at(-1), ['linear', 0, 20 + BED_FADE_SEC]);
    for (const s of [...sources(ctx), ...ctx.nodes.filter((n) => n.kind === 'osc')]) {
      assert.ok(s.stops.at(-1) >= 20 + BED_FADE_SEC, 'stops after the fade, not before');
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

  it('thunder follows each flash a second or two later, as a low swell; rain never thunders', () => {
    const ctx = fakeContext();
    const snd = createWeatherSound(host(ctx, { rand: () => 0.25 }));
    snd.sync({ name: 'thunderstorm', shown: true, where: 'open sky' });
    const before = sources(ctx).length;
    ctx.currentTime = 50;
    const at = snd.strike();
    assert.ok(at >= 51 && at <= 52, `rumble at ${at}`);
    const rumble = sources(ctx).slice(before);
    assert.equal(rumble.length, 1, 'one source a flash, no per-drop storm');
    assert.equal(rumble[0].starts[0][0], at);
    const env = ctx.nodes.filter((n) => n.kind === 'gain').at(-1);
    const [set0, swell] = env.gain.events;
    assert.deepEqual(set0.slice(0, 3), ['set', 0, at]);
    assert.ok(swell[2] - at >= 0.5, 'swells over half a second or more');
    const lows = ctx.nodes.filter((n) => n.kind === 'filter').slice(-2);
    for (const f of lows) assert.ok(f.type === 'lowpass' && f.frequency.value <= 250);
    assert.ok(rumble[0].stops[0] - at >= 2 && rumble[0].stops[0] - at <= 6.1);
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
    assert.equal(ctx.nodes.length, 0);
    assert.equal(h.loops.length, 0);
  });

  it('cheap: one shared noise buffer for every bed and rumble, a handful of nodes a bed', () => {
    const ctx = fakeContext();
    const counts = {};
    for (const name of Object.keys(WEATHER_BEDS)) {
      const before = ctx.nodes.length;
      const bed = startBed(ctx, ctx.sfx, name);
      counts[name] = ctx.nodes.length - before;
      assert.equal(bed.nodes, counts[name]);
      assert.equal(sources(ctx).filter((s) => ctx.nodes.indexOf(s) >= before).length, 1, `${name}: one looping source`);
      bed.thunder(thunderPlan(() => 0.5));
      bed.stop(0);
    }
    assert.equal(ctx.buffers, 1, 'one buffer');
    for (const [name, n] of Object.entries(counts)) assert.ok(n <= 16, `${name}: ${n} nodes`);
    for (const s of sources(ctx)) assert.equal(s.buffer, sources(ctx)[0].buffer);
  });

  it('the loop has no seam: each channel wraps round as smoothly as it runs', () => {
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

describe('#796 weather sound: weather-view.js', () => {
  it('hands every flash to the sound whether or not it is drawn, and goes through the SFX bus', () => {
    const view = read('public/js/weather-view.js');
    assert.match(view, /import \{[^}]*createWeatherSound[^}]*\} from '\.\/weather-beds\.js/);
    const strike = view.indexOf('sound.strike()');
    assert.ok(strike > 0, 'a flash strikes the sound');
    // The strike is scheduled regardless of reduced motion; only the drawn flash checks it.
    const block = view.slice(view.lastIndexOf('if (tMs >= run.flashAt)', strike), strike + 40);
    assert.doesNotMatch(block.split('sound.strike()')[0], /reducedMotion\(\)\s*\?\s*Infinity/);
    const game = read('public/game.js');
    assert.match(game, /audio: \(\) => \(\{ ctx: audio\.ctx, destination: audio\.sfxGain, volume: audio\.board\?\.volume \}\)/);
  });
});
