/**
 * Symphonious Maximus's glow orbs are drum pads: touching one plays its
 * drum one-shot (Sounds.zip's July 2012 low drums, congas and bongos, six of
 * them heard in video 7SzDOzodeDQ around craters c6 and c7 and the ladder),
 * through the same touch path as the Star-Jinglers, for everyone on the
 * street, at most once per ORB_DRUM_COOLDOWN_MS, with no change on screen.
 * Data: js/symphonious-maximus.js ORB_DRUMS; runtime:
 * features/symphonious-maximus-feature.js.
 * Run: node --test tests/symphonious-drums.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOUND_FILES } from '../public/js/sound-keys.js?v=8bbe5a04';
// A namespace import, so the file loads (and fails on its assertions) on a build without the drums.
import * as SM from '../public/js/symphonious-maximus.js?v=3c61f67b';
import { symphoniousMaximusFeature } from '../public/js/features/symphonious-maximus-feature.js?v=b8764345';

/** A stand-in PIXI for js/textures.js: every object takes any property and call (sprites are made, never drawn). */
function stub() {
  return new Proxy(function () {}, {
    get(o, k) {
      if (k === 'then') return undefined;
      if (k === Symbol.toPrimitive) return () => 0;
      if (k === Symbol.iterator) return function* () {};
      if (typeof k === 'symbol') return o[k];
      if (!(k in o)) o[k] = stub();
      return o[k];
    },
    set(o, k, v) {
      o[k] = v;
      return true;
    },
    apply: () => stub(),
    construct: (o, args) => {
      const s = stub();
      const a = args[0];
      if (a && typeof a === 'object') for (const k of Object.keys(a)) s[k] = a[k];
      return s;
    },
  });
}
globalThis.PIXI ||= stub();
globalThis.Image ||= class { addEventListener() {} };
globalThis.document ||= { createElement: () => stub() };

const spike = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(spike, 'public');
const catalog = JSON.parse(readFileSync(join(pub, 'assets/content/sound-keys.json'), 'utf8')).keys;
const zipMap = JSON.parse(readFileSync(join(spike, 'tools/sound/sounds-zip-map.json'), 'utf8'));
const md5 = (p) => createHash('md5').update(readFileSync(p)).digest('hex');
const { CRATERS, GLOW_ORBS, LADDER, SYMPHONIOUS_BOUNDS, SYMPHONIOUS_TSID, touchesStar } = SM;
const { DRUM_AREA_X, HEARD_DRUMS = [], ORB_DRUMS = {}, ORB_TONES = {} } = SM;
const ORB_DRUM_COOLDOWN_MS = SM.ORB_DRUM_COOLDOWN_MS ?? 400;
const L = SYMPHONIOUS_BOUNDS.l;
const sym = JSON.parse(readFileSync(join(pub, `assets/streets/${SYMPHONIOUS_TSID}.json`), 'utf8'));

/** Feet that put the avatar's body over an orb (screen space). */
const feetOn = (o) => ({ x: o.x, y: o.y + 40 });
const away = { x: -9999, y: -9999 };

function engine(extra = {}) {
  const played = [];
  const data = {};
  const slot = {};
  const layer = { addChild() {} };
  class Sprite {
    constructor() { this.anchor = { set() {} }; this.visible = true; this.alpha = 1; }
    destroy() { this.destroyed = true; }
  }
  class Graphics {
    circle() { return this; }
    fill() { return this; }
    destroy() { this.destroyed = true; }
  }
  return {
    played,
    data,
    PIXI: { Sprite, Graphics },
    entityLayer: layer,
    player: { ...away },
    param: () => null,
    streetSlot: () => slot,
    setData: (k, v) => { data[k] = v; },
    playSound: (key, opts) => played.push({ key, opts }),
    transientInstance: () => false,
    homeContext: () => ({ inHome: false }),
    decoViews: new Map(),
    query: () => null,
    ...extra,
  };
}

/** Run the feature's tick with a fixed clock. */
function tickAt(e, ms) {
  const real = Date.now;
  Date.now = () => ms;
  try { symphoniousMaximusFeature.onTick(16, ms, e); } finally { Date.now = real; }
}

describe('orb drums: data', () => {
  it('every orb has a sound from the July 2012 set, shipped byte for byte from Sounds.zip', () => {
    assert.equal(sym.glowOrbs.orbs.length, 18);
    const set = new Set(Object.keys(ORB_DRUMS));
    assert.equal(set.size, 11, 'four low drums, three congas, four bongos');
    // Report #824 (video QsV4XRlJ-mI): the orbs by c7 play bluips and the two at the left end beeps.
    const tones = new Set(Object.keys(ORB_TONES));
    assert.deepEqual([...tones].sort(), ['BEEP1_3', 'BEEP_1_2', 'BLUIP_2_2', 'BLUIP_3_2', 'BLUIP_4_2', 'BLUIP_6_2', 'BLUIP_7_2']);
    for (const o of sym.glowOrbs.orbs) {
      assert.ok(set.has(o.sound) || tones.has(o.sound), `${o.id} ${o.sound}`);
      assert.ok(o.r > 0, o.id);
    }
    for (const [key, zip] of Object.entries(ORB_TONES)) {
      const row = zipMap.files.find((r) => r.key === key);
      assert.ok(row, `${key} ships`);
      assert.equal(row.zip, zip, key);
      assert.equal(row.match, 'footage', key);
      assert.equal(md5(join(pub, SOUND_FILES[key])), row.md5, key);
      assert.ok(GLOW_ORBS.some((o) => o.sound === key), `${key} is on an orb`);
    }
    assert.deepEqual(sym.glowOrbs.orbs.map((o) => o.sound), GLOW_ORBS.map((o) => o.sound), 'street JSON from the module');
    for (const [key, zip] of Object.entries(ORB_DRUMS)) {
      assert.doesNotMatch(zip, /707|cowbell|bell/i, 'no 707 kit, cowbells or bells');
      const row = zipMap.files.find((r) => r.key === key);
      assert.ok(row, `${key} ships`);
      assert.equal(row.zip, zip, key);
      assert.equal(row.match, 'forum', key);
      assert.match(row.doubt, /The key is ours/, key);
      assert.equal(SOUND_FILES[key], `assets/audio/sfx/${key}.mp3`, key);
      assert.ok(existsSync(join(pub, SOUND_FILES[key])), key);
      assert.equal(md5(join(pub, SOUND_FILES[key])), row.md5, key);
      assert.equal(catalog[key].origin, 'sounds-zip', key);
      assert.match(catalog[key].moment, /Symphonious Maximus/, key);
    }
    // Every drum in the set is on some orb or crater (report #824 moved low_drum_1.2 and 2.2 to craters c6
    // and c7), except two: low_drum_4.2 (heard only in 7SzDOzodeDQ) and bongo_high_1.2 (heard in neither video;
    // its two orbs play report #824's beep and bluip now) play nowhere until a recording shows what played them.
    const played = new Set([...GLOW_ORBS.map((o) => o.sound), ...CRATERS.map((c) => c.sound).filter(Boolean)]);
    assert.deepEqual([...set].filter((k) => !played.has(k)).sort(), ['BONGO_HIGH_1_2', 'LOW_DRUM_4_2']);
  });

  it('the drums heard in the video sit on orbs or craters in the drum area (craters c6, c7 and the ladder)', () => {
    assert.deepEqual([...HEARD_DRUMS].sort(), ['BONGO_LOW_1_3', 'CONGA_HIGH_1_2', 'CONGA_LOW_1_2', 'LOW_DRUM_1_2', 'LOW_DRUM_2_2', 'LOW_DRUM_4_2']);
    const c6 = CRATERS.find((c) => c.id === 'c6');
    const right = (LADDER.x + LADDER.w / 2) + 200;
    assert.equal(GLOW_ORBS.filter((o) => o.x >= DRUM_AREA_X).length, 16, '16 of the 18 orbs');
    for (const key of HEARD_DRUMS.filter((k) => k !== 'LOW_DRUM_4_2')) {
      const on = [...GLOW_ORBS, ...CRATERS].filter((o) => o.sound === key);
      assert.ok(on.length >= 1, key);
      for (const o of on) assert.ok(o.x >= c6.x - c6.w / 2 - 50 && o.x <= right, `${key} on ${o.id} at ${o.x}`);
    }
    // The orb nearest the ladder plays a conga (the video's conga on the ladder, t0135).
    const byLadder = [...GLOW_ORBS].sort((a, b) => Math.abs(a.x - LADDER.x) - Math.abs(b.x - LADDER.x))[0];
    assert.match(byLadder.sound, /^CONGA_/);
    assert.equal(sym.glowOrbs.drumCooldownMs, ORB_DRUM_COOLDOWN_MS);
    assert.ok(ORB_DRUM_COOLDOWN_MS >= 300 && ORB_DRUM_COOLDOWN_MS <= 500);
  });

  it('an orb is touched within its own size', () => {
    const o = sym.glowOrbs.orbs.find((x) => x.id === 'orb_5');
    assert.equal(touchesStar(o, o.x, o.y + 40), true);
    assert.equal(touchesStar(o, o.x + o.r + 28 + 2, o.y + 40), false, 'past its ring and the body\'s half width');
    assert.equal(touchesStar(o, o.x, o.y - o.r - 1), false, 'feet above it');
    assert.ok(GLOW_ORBS.every((g) => g.x > L));
  });
});

describe('orb drums: touching', () => {
  // orb_5: the big orb over crater c6, conga_low_1.2's pad (low_drum_1.2 until report #824 gave it to the crater).
  const drumOrb = () => sym.glowOrbs.orbs.find((o) => o.id === 'orb_5');

  it('walking into a drum-area orb plays its drum', () => {
    const e = engine();
    symphoniousMaximusFeature.onStreetEnter(sym, e);
    const o = drumOrb();
    assert.ok(o.x + L >= -2000 + 2400, 'right of crater c6\'s left edge: the drum area');
    Object.assign(e.player, feetOn(o));
    tickAt(e, 10_000);
    assert.deepEqual(e.played.map((p) => p.key), ['CONGA_LOW_1_2'], 'touching the orb plays its drum');
    symphoniousMaximusFeature.onStreetClear();
  });

  it('a second touch inside the cooldown does not replay; one after it does', () => {
    const e = engine();
    symphoniousMaximusFeature.onStreetEnter(sym, e);
    const o = drumOrb();
    Object.assign(e.player, feetOn(o));
    tickAt(e, 20_000);
    tickAt(e, 20_100); // standing in it: no repeat
    Object.assign(e.player, away);
    tickAt(e, 20_150);
    Object.assign(e.player, feetOn(o));
    tickAt(e, 20_000 + ORB_DRUM_COOLDOWN_MS - 50); // back in, inside the cooldown
    assert.equal(e.played.length, 1);
    Object.assign(e.player, away);
    tickAt(e, 20_000 + ORB_DRUM_COOLDOWN_MS + 10);
    Object.assign(e.player, feetOn(o));
    tickAt(e, 20_000 + ORB_DRUM_COOLDOWN_MS + 60);
    assert.deepEqual(e.played.map((p) => p.key), ['CONGA_LOW_1_2', 'CONGA_LOW_1_2']);
    symphoniousMaximusFeature.onStreetClear();
  });

  it('a hit changes nothing on screen (no glow is set for an orb)', () => {
    const e = engine();
    symphoniousMaximusFeature.onStreetEnter(sym, e);
    const o = drumOrb();
    Object.assign(e.player, feetOn(o));
    tickAt(e, 30_000);
    assert.equal(e.played.length, 1);
    assert.equal(e.streetSlot().glowing[o.id], undefined);
    symphoniousMaximusFeature.onStreetClear();
  });

  it('online: another player hitting an orb plays its drum here too', () => {
    const others = [{ id: 9, ...away }];
    const e = engine({ query: (name) => (name === 'minimapPlayers' ? others : null) });
    symphoniousMaximusFeature.onStreetEnter(sym, e);
    const o = sym.glowOrbs.orbs.find((x) => x.id === 'orb_13'); // by the ladder: conga_low_1.2
    Object.assign(others[0], feetOn(o));
    tickAt(e, 40_000);
    tickAt(e, 40_050);
    assert.deepEqual(e.played.map((p) => p.key), ['CONGA_LOW_1_2'], 'once per touch');
    symphoniousMaximusFeature.onStreetClear();
  });
});
