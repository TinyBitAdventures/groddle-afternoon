/**
 * #1022: the phantom heartbeat is too quiet. Reproduces the gain the HEARTBEAT loop reaches the
 * speakers at, with the player's settings (Effects slider at 100, Music down), and compares it with
 * Glitch: SoundMaster.as playSound 233-238 plays a server play_sound at sfx_volume (0..1) and
 * nothing else; AnnouncementController.as 1005-1008 passes no volume; no distance term anywhere.
 * Run: node --test <this file>   (fails on main 233abe6ff46 / v0.94.0)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const SPIKE = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const { createSoundBoard, DEFAULT_SFX_VOLUME } = await import(`${SPIKE}/public/js/sound-board.js`);
const game = readFileSync(`${SPIKE}/public/game.js`, 'utf8');
const db = (g) => 20 * Math.log10(g);

function fakeCtx(gains) {
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
  const node = (x = {}) => ({ connect() {}, disconnect() {}, ...x });
  return {
    currentTime: 0, sampleRate: 8000,
    createGain() { const g = node({ gain: param() }); gains.push(g); return g; },
    createOscillator() { return node({ frequency: param(), detune: param(), start() {}, stop() {} }); },
    createBiquadFilter() { return node({ frequency: param(), Q: param() }); },
    createBufferSource() { return node({ playbackRate: param(), start() {}, stop() {} }); },
    createBuffer(c, n) { const d = new Float32Array(n); return { duration: n / 8000, getChannelData: () => d }; },
    decodeAudioData: async () => ({ duration: 21.05 }),
  };
}

/** Gain from the HEARTBEAT file to the effects bus, as startPhantomHeartbeat calls it (Effects 100). */
async function heartbeatGain({ playerToPhantomPx }) {
  void playerToPhantomPx; // no distance input exists in startPhantomHeartbeat or the board
  const m = game.match(/function startPhantomHeartbeat\(\) \{[\s\S]*?playSoundLoop\('HEARTBEAT', \{([^}]*)\}\)/);
  assert.ok(m, 'startPhantomHeartbeat');
  const opts = Function(`return {${m[1]}}`)();
  const gains = [];
  const ctx = fakeCtx(gains);
  const effectsBus = ctx.createGain(); effectsBus.gain.value = 1; // Effects slider at 100
  const board = createSoundBoard({ getContext: () => ctx, getDestination: () => effectsBus, volume: DEFAULT_SFX_VOLUME, now: () => 0,
    fetchImpl: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }) });
  await board.preload(['HEARTBEAT']);
  const loop = board.loop('HEARTBEAT', opts);
  const [, boardBus, voice] = gains; // effects bus, board bus (0.7), the voice
  loop.stop();
  return effectsBus.gain.value * boardBus.gain.value * voice.gain.value;
}

test('the heartbeat next to the phantom (Dalsan Detach, ~80 px) is as loud as Glitch played it', async () => {
  const remake = await heartbeatGain({ playerToPhantomPx: 80 });
  const glitch = 1.0; // SoundMaster.as 236: volume = sfx_volume, slider at max
  assert.ok(db(remake) >= db(glitch) - 1, `remake ${remake.toFixed(3)} (${db(remake).toFixed(1)} dB) vs Glitch ${glitch} (0 dB)`);
});

test('the heartbeat is no quieter than a default effect (Glitch played every SFX at one level)', async () => {
  const remake = await heartbeatGain({ playerToPhantomPx: 80 });
  const defaultEffect = 1 * DEFAULT_SFX_VOLUME * 0.8; // board.play default volume ?? 0.8
  assert.ok(remake >= defaultEffect - 1e-9, `heartbeat ${remake.toFixed(3)} < default effect ${defaultEffect.toFixed(3)} (${db(remake / defaultEffect).toFixed(1)} dB)`);
});

test('distance to the phantom changes nothing, as in Glitch (a street-wide loop)', async () => {
  assert.equal(await heartbeatGain({ playerToPhantomPx: 0 }), await heartbeatGain({ playerToPhantomPx: 3000 }));
});

test('the stand-in beat before the file loads is audible on a laptop: a voice above 120 Hz at a real level', async () => {
  const { SYNTH_RECIPES } = await import(`${SPIKE}/public/js/synth-sfx.js`);
  const voices = [];
  const param = (rec) => ({ value: 0, setValueAtTime(v) { rec.push(v); }, linearRampToValueAtTime(v) { rec.push(v); }, exponentialRampToValueAtTime(v) { rec.push(v); }, cancelScheduledValues() {}, setTargetAtTime() {} });
  const node = (x = {}) => ({ connect() {}, disconnect() {}, start() {}, stop() {}, ...x });
  const ctx = {
    currentTime: 0, sampleRate: 8000,
    createGain() { const levels = []; const g = node({ gain: param(levels), levels }); voices.at(-1) && !voices.at(-1).gain && (voices.at(-1).gain = g); return g; },
    createOscillator() { const f = []; const v = node({ kind: 'osc', type: 'sine', frequency: param(f), detune: param([]), f }); voices.push(v); return v; },
    createBiquadFilter() { const f = []; const v = node({ kind: 'noise', type: '', frequency: param(f), Q: param([]), f }); voices.push(v); return v; },
    createBufferSource() { return node({ playbackRate: param([]) }); },
    createBuffer(c, n) { const d = new Float32Array(n); return { getChannelData: () => d }; },
  };
  SYNTH_RECIPES.heartbeat(ctx, node(), 0, { r: 1 });
  const loud = voices.filter((v) => v.kind === 'osc' && Math.max(...v.f) >= 120 && Math.max(...(v.gain?.levels || [0])) >= 0.1);
  assert.ok(loud.length >= 2, `voices above 120 Hz at 0.1 or more: ${loud.length} (${JSON.stringify(voices.map((v) => [v.kind, v.type, Math.max(...v.f), Math.max(...(v.gain?.levels || [0]))]))})`);
});
