/**
 * Report #824: a 2012 visit to Symphonious Maximus on video (QsV4XRlJ-mI, no
 * music), every sound matched by waveform cross-correlation against Sounds.zip
 * (NCC 0.97-1.00) and who touched what read off its frames. The street plays
 * what that footage hears: the island stars the wm_ note set, the middle big
 * star Uralia_Big_Star_2.2, a low drum on every bounce out of craters c6 and
 * c7, bongos and congas on c6's orbs, bluips on c7's, beeps at the left end,
 * and guiro_short_1.2 through the oval of light over the blue mushroom tree.
 * Run: node --test tests/symphonious-footage.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as SM from '../public/js/symphonious-maximus.js?v=3c61f67b';
import { inEventBox, runLocationEvent, createEventRuntime, sharedSoundEvents } from '../public/js/location-events.js?v=48938c8f';

/** A stand-in PIXI for js/textures.js (sprites are made, never drawn), as tests/symphonious-drums.test.js. */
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
    set(o, k, v) { o[k] = v; return true; },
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
const { symphoniousMaximusFeature: feature } = await import('../public/js/features/symphonious-maximus-feature.js?v=4b4f522d');

const { STARS, BIG_STARS, CRATERS, GLOW_ORBS, SYMPHONIOUS_TSID, SYMPHONIOUS_BOUNDS } = SM;
const spike = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(spike, 'public');
const sym = JSON.parse(readFileSync(join(pub, `assets/streets/${SYMPHONIOUS_TSID}.json`), 'utf8'));
const zipMap = JSON.parse(readFileSync(join(spike, 'tools/sound/sounds-zip-map.json'), 'utf8'));
const catalog = JSON.parse(readFileSync(join(pub, 'assets/content/sound-keys.json'), 'utf8')).keys;
const md5 = (p) => createHash('md5').update(readFileSync(p)).digest('hex');
const row = (where) => STARS.filter((s) => s.where === where).sort((a, b) => a.x - b.x).map((s) => s.sound);
const screen = (x, y) => ({ x: x - SYMPHONIOUS_BOUNDS.l, y: y - SYMPHONIOUS_BOUNDS.t });

test('teal island stars play the wm_ note set, e2 c3 a2 e3 left to right (0:54-1:21)', () => {
  assert.deepEqual(row('teal island'), ['WM_E2', 'WM_C3', 'WM_A2', 'WM_E3']);
});

test('the first yellow island plays a1 b1 c2 e2 on its low row and g2 a2 on its high row (1:44-2:10)', () => {
  assert.deepEqual(row('first yellow island'), ['WM_A1', 'WM_B1', 'WM_C2', 'WM_E2']);
  const high = row('first yellow island, high');
  assert.deepEqual(high.slice(1), ['WM_G2', 'WM_A2']);
  assert.equal(high[0], 'LITTLE_STAR_4', 'never touched in the footage: keeps the earlier note');
});

test('stars the footage never touches keep their notes: grid, trees, lilac and ladder islands', () => {
  for (const s of STARS.filter((x) => x.where === 'grid' || /lilac|ladder/.test(x.where))) assert.match(s.sound, /^LITTLE_STAR_\d+$/, s.id);
  for (const s of STARS.filter((x) => x.where === 'mushroom trees')) assert.match(s.sound, /^BIG_STAR_\d+$/, s.id);
});

test('the middle big star (between the first yellow and lilac islands) plays Uralia_Big_Star_2.2 (2:59.6-3:06)', () => {
  const mid = BIG_STARS.find((b) => b.id === 'big_star_2');
  assert.equal(mid.sound, 'URALIA_BIG_STAR_2');
  assert.equal(BIG_STARS.find((b) => b.id === 'big_star_1').sound, 'URALIA_BIG_STAR_2', 'not in the footage: kept');
  assert.equal(BIG_STARS.find((b) => b.id === 'big_star_3').sound, 'URALIA_BIG_STAR_3', 'not in the footage: kept');
});

/** A feature engine: records what plays; `others` are other players online (minimapPlayers). */
function engine(others = []) {
  const played = [];
  const slot = {};
  class Sprite { constructor() { this.anchor = { set() {} }; } destroy() {} }
  class Graphics { circle() { return this; } fill() { return this; } destroy() {} }
  return {
    played,
    PIXI: { Sprite, Graphics },
    entityLayer: { addChild() {} },
    player: { x: -9999, y: -9999 },
    param: () => null,
    streetSlot: () => slot,
    setData() {},
    playSound: (key) => played.push(key),
    transientInstance: () => false,
    homeContext: () => ({ inHome: false }),
    decoViews: new Map(),
    query: (name) => (name === 'minimapPlayers' ? others : null),
  };
}
function tickAt(e, ms) {
  const real = Date.now;
  Date.now = () => ms;
  try { feature.onTick(16, ms, e); } finally { Date.now = real; }
}

test('craters c6 and c7 sound a low drum on every bounce (2:20-4:04, 4:06-5:11)', () => {
  const c = Object.fromEntries(CRATERS.map((x) => [x.id, x.sound]));
  assert.equal(c.c6, 'LOW_DRUM_1_2');
  assert.equal(c.c7, 'LOW_DRUM_2_2');
  for (const id of ['c1', 'c2', 'c3', 'c4', 'c5', 'c8']) assert.equal(c[id], undefined, `${id} is not in the footage: silent as before`);
  // In the street: the drum's pad is the crater's own bounce box, so the drum sounds as the bounce fires.
  for (const [id, drum] of [['c6', 'LOW_DRUM_1_2'], ['c7', 'LOW_DRUM_2_2']]) {
    const box = sym.eventBoxes.find((b) => b.id === `bounce_${id}`);
    const pad = sym.soundPads.find((b) => b.id === `drum_${id}`);
    assert.deepEqual([pad.x, pad.y, pad.w, pad.h], [box.x, box.y, box.w, box.h], id);
    assert.equal(pad.sound, drum);
    const e = engine();
    feature.onStreetEnter(sym, e);
    for (let i = 0; i < 2; i += 1) {
      Object.assign(e.player, { x: box.x, y: box.y }); // in the bowl: the bounce event fires here
      assert.equal(inEventBox(box, e.player.x, e.player.y), true);
      tickAt(e, 10_000 + i * 3000);
      Object.assign(e.player, { x: box.x, y: box.y - 600 }); // thrown into the sky
      tickAt(e, 10_500 + i * 3000);
    }
    assert.deepEqual(e.played, [drum, drum], `${id}: a drum on each bounce`);
    feature.onStreetClear();
  }
  // Another player's bounce is heard too (their position is on the street; nothing new goes over the wire).
  const box = sym.eventBoxes.find((b) => b.id === 'bounce_c6');
  const others = [{ id: 7, x: -9999, y: -9999 }];
  const e = engine(others);
  feature.onStreetEnter(sym, e);
  Object.assign(others[0], { x: box.x, y: box.y });
  tickAt(e, 20_000);
  assert.deepEqual(e.played, ['LOW_DRUM_1_2']);
  feature.onStreetClear();
  // c1 bounces without a sound.
  const c1 = sym.eventBoxes.find((b) => b.id === 'bounce_c1');
  const e1 = engine();
  feature.onStreetEnter(sym, e1);
  Object.assign(e1.player, { x: c1.x, y: c1.y });
  tickAt(e1, 30_000);
  assert.deepEqual(e1.played, []);
  feature.onStreetClear();
  assert.deepEqual(runLocationEvent(createEventRuntime(), sym.events, 'crater_bounce', { now: 0, target: true }).map((f) => f.type), ['physics']);
  assert.deepEqual(sharedSoundEvents(sym.events), [], 'no street event for the realtime server to relay');
});

test('orbs over c7 play the bluip set (4:06-5:12)', () => {
  const c7 = CRATERS.find((x) => x.id === 'c7');
  const near = GLOW_ORBS.filter((o) => Math.abs(o.x - c7.x) < 300).map((o) => o.sound);
  assert.ok(near.some((s) => /BLUIP/.test(s)), `c7 orbs: ${near.join(', ')}`);
  const over = GLOW_ORBS.filter((o) => Math.abs(o.x - c7.x) <= c7.w / 2);
  assert.deepEqual(over.map((o) => o.sound).sort(), ['BLUIP_2_2', 'BLUIP_3_2', 'BLUIP_4_2', 'BLUIP_6_2', 'BLUIP_7_2']);
});

test('orbs over c6 play bongos and congas, no low drums (2:20-4:04)', () => {
  const c6 = CRATERS.find((x) => x.id === 'c6');
  const over = GLOW_ORBS.filter((o) => Math.abs(o.x - c6.x) <= c6.w / 2 + 60);
  assert.equal(over.length, 4);
  for (const o of over) assert.match(o.sound, /^(BONGO|CONGA)_/, o.id);
  assert.ok(GLOW_ORBS.every((o) => o.x < c6.x - c6.w / 2 - 60 || !/^LOW_DRUM_[12]_2$/.test(o.sound)), 'the craters\' drums are off the orbs');
});

test('the left end\'s orbs beep (0:17-0:34)', () => {
  const left = GLOW_ORBS.filter((o) => o.x < CRATERS.find((c) => c.id === 'c3').x);
  assert.deepEqual(left.map((o) => o.sound).sort(), ['BEEP1_3', 'BEEP_1_2']);
});

test('passing through the oval of light over the blue mushroom tree plays guiro_short_1.2 (2:19, 4:27, 5:13, 5:25)', () => {
  const sh = SM.SHIMMER;
  const deco = sym.layers.find((l) => l.id === 'middleground').decos.find((d) => d.id === sh.id);
  assert.equal(deco.sprite, 'portal_wintry', 'Tiny Speck\'s own deco');
  assert.ok(existsSync(join(pub, 'assets/decos/groddle/portal_wintry.webp')));
  // The deco's oval (portal_wintry.png alpha x 22-154, y 31-243 of 200 x 260) covers the template's.
  const left = deco.x - deco.w / 2 + (22 / 200) * deco.w;
  const right = deco.x - deco.w / 2 + (154 / 200) * deco.w;
  const top = deco.y - deco.h + (31 / 260) * deco.h;
  const bottom = deco.y - deco.h + (243 / 260) * deco.h;
  assert.ok(Math.abs((left + right) / 2 - sh.x) < 2 && Math.abs(right - left - sh.w) < 2, 'centre and width');
  assert.ok(Math.abs(top - sh.top) < 2 && Math.abs(bottom - sh.bottom) < 2, 'top and bottom');
  const pad = sym.soundPads.find((b) => b.id === sh.id);
  assert.equal(pad.sound, 'GUIRO_SHORT_1_2');
  const mid = screen(sh.x, (sh.top + sh.bottom) / 2);
  assert.equal(SM.touchesPad(pad, mid.x, mid.y), true, 'feet in the oval');
  const headIn = screen(sh.x, sh.bottom + 100);
  assert.equal(SM.touchesPad(pad, headIn.x, headIn.y), true, 'feet under it, head inside');
  const below = screen(sh.x, sh.bottom + 200);
  assert.equal(SM.touchesPad(pad, below.x, below.y), false, 'well under it');
  const ground = screen(sh.x, SM.GROUND_Y);
  assert.equal(SM.touchesPad(pad, ground.x, ground.y), false, 'walking the floor under it plays nothing');
  // Flying up through it plays the guiro once.
  const e = engine();
  feature.onStreetEnter(sym, e);
  let t = 40_000;
  for (let y = sh.bottom + 300; y >= sh.top - 200; y -= 20) {
    Object.assign(e.player, screen(sh.x, y));
    tickAt(e, (t += 16));
  }
  assert.deepEqual(e.played, ['GUIRO_SHORT_1_2']);
  feature.onStreetClear();
});

test('every footage sound ships byte for byte from Sounds.zip and is catalogued', () => {
  const keys = new Set([
    ...STARS.map((s) => s.sound).filter((k) => k.startsWith('WM_')),
    ...GLOW_ORBS.map((o) => o.sound).filter((k) => /^(BLUIP|BEEP)/.test(k)),
    ...CRATERS.map((c) => c.sound).filter(Boolean),
    'URALIA_BIG_STAR_2',
    SM.SHIMMER.sound,
  ]);
  assert.equal(keys.size, 19);
  for (const key of keys) {
    const r = zipMap.files.find((x) => x.key === key);
    assert.ok(r, `${key} in the Sounds.zip map`);
    const file = join(pub, `assets/audio/sfx/${key}.mp3`);
    assert.ok(existsSync(file), key);
    assert.equal(md5(file), r.md5, key);
    assert.equal(catalog[key].origin, 'sounds-zip', key);
    assert.equal(catalog[key].file, `assets/audio/sfx/${key}.mp3`, key);
  }
  for (const key of ['BLUIP_2_2', 'BEEP1_3', 'GUIRO_SHORT_1_2', 'WM_C3']) {
    const r = zipMap.files.find((x) => x.key === key);
    assert.equal(r.match, 'footage', key);
    assert.match(r.why, /QsV4XRlJ-mI/, key);
    assert.match(catalog[key].moment, /Symphonious Maximus/, key);
  }
});
