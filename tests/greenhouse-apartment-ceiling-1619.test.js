/**
 * #1619: the Tester Lab's Test Greenhouse Ceiling (test_greenhouse_ceiling, #1382) applied in an apartment
 * drew only the wooden rafters: their glass panes are keyed out (homes-feature.js greenhouseRafterTexture)
 * and the glass and sky behind them (paintGreenhouseCeilingSky) was never mounted, so the panes showed the
 * room's own art through holes.
 * - Bog (Froughtful Villa) apartments: drawBogPodStyles (bog-apartment.js) drew each pod's pieces with no
 *   greenhouse sky at all.
 * - Tower apartments: drawApartmentRoom (homes-feature.js) looks for ceiling rows by `target: 'ceiling'`,
 *   which apartmentRoom (apartment-style.js) set on the Apt Suite ceiling only, never on a house ceiling.
 *
 * Run: node --test tests/greenhouse-apartment-ceiling-1619.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, describe, it } from 'node:test';

import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
class FakeContainer extends Display { constructor() { super(); delete this.anchor; } }
const testPixi = new Proxy(
  {
    Container: FakeContainer,
    ImageSource: FakeSource,
    Texture: FakeTexture,
    Sprite: FakeTexSprite,
    Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } },
  },
  { get: (t, k) => (k in t ? t[k] : fakePixi[k]) },
);
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
globalThis.document = {
  baseURI: 'https://groddle.localhost/',
  createElement: (t) => new FakeEl(t),
  createTextNode: (t) => ({ text: t }),
  head: new FakeEl('head'),
  body: new FakeEl('body'),
  getElementById: () => null,
  querySelector: () => null,
};

const { FROUGHTFUL_VILLA_TSID } = await import('../public/js/bog-apartments.js?v=6451e660');
const { APARTMENT, setBogApartment, apartmentDecorSeed } = await import('../public/js/apartment.js?v=4bdacb64');
const { APT_LOOK, apartmentRoom } = await import('../public/js/apartment-style.js?v=6ccc40d5');
const { BOG_GLASS_SKY, bogStyleSpec, setActiveBogStyle } = await import('../public/js/bog-apartment.js?v=92d31b5d');
const { BOG_APARTMENT_LAYOUTS, createHomeDecorState, normalizeHomeDecorState, setBogPodTexture, setHomeTexture } = await import('../public/js/home-decor.js?v=2d828121');
const { greenhouseSkyPalette, isGreenhouseCeiling, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=7e6a3ae0');
const { skyLook } = await import('../public/js/sky-clock.js?v=1cff67cf');

after(() => {
  setBogApartment(false);
  setActiveBogStyle('twin');
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

const GH = 'test_greenhouse_ceiling';
const LAB = { includeLab: true, labTier: 1 };

function collect(node, out = []) {
  if (!node) return out;
  out.push(node);
  for (const c of node.children || []) collect(c, out);
  return out;
}

function visitEngine(params = {}) {
  const data = {};
  const base = {
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    param: (k) => params[k] ?? null,
    setData: (k, v) => { data[k] = v; },
    data,
    homeContext: () => ({ inHome: false, owned: true, room: 'apartment', style: 'firebog' }),
    query: () => null,
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

function bogVisit(saved, params) {
  const eng = visitEngine(params);
  const built = visitorHomeScene(eng, {
    owner: { id: 7, name: 'Host' },
    apartment: { street: FROUGHTFUL_VILLA_TSID, lot: 201 },
    homes: { apartment: JSON.parse(JSON.stringify(saved)) },
  }, 'apartment');
  return { eng, built, labels: collect(built.background).map((n) => n.label) };
}

describe('#1619 the Test Greenhouse Ceiling in an apartment shows its glass and sky', () => {
  it('apartmentRoom marks a house ceiling\'s tiles as the ceiling (as the Apt Suite ceiling\'s)', () => {
    const apt = createHomeDecorState(apartmentDecorSeed());
    assert.equal(setHomeTexture(apt, 'ceiling', GH, LAB).ok, true, 'a Tier 1 tester may apply it');
    const ceil = apartmentRoom(apt).pieces.filter((p) => p.target === 'ceiling');
    assert.equal(ceil.length, 7, 'one ceiling tile per segment');
    assert.ok(ceil.every((p) => !p.apt && isGreenhouseCeiling(p.piece)), ceil.map((p) => p.piece).join());
  });

  it('a Tower apartment mounts the greenhouse sky behind the rafters', () => {
    const apt = createHomeDecorState(apartmentDecorSeed());
    setHomeTexture(apt, 'ceiling', GH, LAB);
    const built = visitorHomeScene(visitEngine(), {
      owner: { id: 7, name: 'Host' },
      home: { owned: true, style: 'meadow' },
      homes: { decor: { placed: [] }, cult: { items: [] }, apartment: { look: APT_LOOK, ...JSON.parse(JSON.stringify(apt)) } },
      key: true,
      inside: true,
      pass: { token: 'pass.sig', expiresIn: 1800 },
    }, 'apartment');
    assert.match(built.background.aptRoom.summary, /\|test_greenhouse_ceiling$/);
    assert.ok(collect(built.background).some((n) => n.label === 'greenhouse-ceiling-sky'), 'glass and sky behind the rafters');
  });

  for (const layout of BOG_APARTMENT_LAYOUTS) {
    it(`a Bog apartment (${layout}) draws glass and sky in every pod under the whole-apartment ceiling`, () => {
      const st = normalizeHomeDecorState({ place: 'apartment', starterKit: true, bogLayout: layout });
      assert.equal(setHomeTexture(st, 'ceiling', GH, LAB).ok, true);
      const { built, labels, eng } = bogVisit(st);
      assert.equal(built.bogStyle, layout);
      const pods = bogStyleSpec(layout).pods.map((p) => p.id);
      for (const id of pods) {
        assert.ok(labels.includes(`bog-pod-style-ceiling-${id}`), `${id}: its ceiling drawn`);
        assert.ok(labels.includes(`bog-greenhouse-sky-${id}`), `${id}: glass and sky behind the rafters`);
      }
      assert.match(eng.data.homeBogGreenhouse, new RegExp(`^${pods.join(',')}$`));
      // The pod's ceiling shadows would dim the glass (the house's room drops them the same way).
      const ceilings = collect(built.background).filter((n) => /^bog-pod-style-ceiling-/.test(n.label));
      for (const top of ceilings) assert.equal(top.children[0].label.startsWith('bog-greenhouse-sky-'), true, 'the sky is behind the rafters');
    });
  }

  it('only the pod with the greenhouse ceiling ("This room") gets the sky; the sky follows the clock', () => {
    const st = normalizeHomeDecorState({ place: 'apartment', starterKit: true, bogLayout: 'twin' });
    assert.equal(setBogPodTexture(st, 'twin', 'left', 'ceiling', GH, LAB).ok, true);
    const { built, labels, eng } = bogVisit(st);
    assert.ok(labels.includes('bog-greenhouse-sky-left'));
    assert.equal(labels.includes('bog-greenhouse-sky-right'), false);
    assert.equal(eng.data.homeBogGreenhouse, 'left');
    const night = { key: 'night:23', day: false, stars: 0.9, at: 0.5, stops: [0x101936, 0x1c2b52, 0x2c4070] };
    built.background.setSkyLook(night);
    assert.equal(built.background.skyLookNow(), night, 'the sky look is kept for a redraw');
    built.background.redraw();
    assert.ok(collect(built.background).some((n) => n.label === 'bog-greenhouse-sky-left'), 'redrawn with the room');
  });

  it('call 190: underground the glass follows the clock as the house\'s does: night sky and stars at night', () => {
    const st = normalizeHomeDecorState({ place: 'apartment', starterKit: true, bogLayout: 'twin' });
    setHomeTexture(st, 'ceiling', GH, LAB);
    const { built } = bogVisit(st);
    const root = built.background;
    // The sky the glass shows (#1895: the Bog's own yellow green), for game.js to light by the clock.
    assert.deepEqual(root.glassSkyGradient, BOG_GLASS_SKY);
    assert.deepEqual(root.glassSkyGradient, { top: '#858200', bottom: '#9ead63' });
    const at = (hour) => skyLook(root.glassSkyGradient.top, root.glassSkyGradient.bottom, hour);
    // The house's day and night (sky-clock.js SKY_KEYS): day at noon, night at 8:31 PM (the report) and 11 PM.
    assert.equal(greenhouseSkyPalette(at(12)).phase, 'day');
    assert.equal(greenhouseSkyPalette(at(20 + 31 / 60)).phase, 'night');
    assert.equal(greenhouseSkyPalette(at(19.5)).phase, 'dusk');
    assert.equal(greenhouseSkyPalette(at(23)).phase, 'night');
    assert.equal(greenhouseSkyPalette(at(2)).phase, 'night');
    // setSkyLook repaints the pod's glass: night colours and stars.
    const sky = collect(root).find((n) => n.label === 'bog-greenhouse-sky-left');
    const fills = [];
    const shape = () => ({ fill: (o) => { fills.push(o.color); return sky; } });
    Object.assign(sky, { clear: () => { fills.length = 0; return sky; }, rect: shape, ellipse: shape, circle: shape, poly: shape });
    const night = at(23);
    root.setSkyLook(night);
    const own = APARTMENT.bog.glassSky;
    assert.deepEqual(own.night.filter((c) => fills.includes(c)), [...own.night], 'its own dark green night');
    assert.ok(fills.includes(own.star) && !fills.includes(0xf4f8ff), 'cool blue stars');
    root.setSkyLook(at(12));
    assert.ok(fills.includes(own.top) && fills.includes(own.bottom) && !fills.includes(0x6cbbe8), 'by day: yellow green');
    assert.equal(fills.includes(own.star), false, 'and no stars');
    root.setSkyLook(at(19.5));
    assert.ok(at(19.5).stops.every((c) => fills.includes(c)), 'the clock\'s sunset');
    // game.js applySkyClock hands the clock's look for that sky to a scene with none of its own (patch bog-game.js).
    const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
    const fn = game.slice(game.indexOf('function applySkyClock('), game.indexOf('function weatherRequest('));
    assert.match(fn, /view\.glassSkyGradient/, 'applySkyClock reads the glass sky');
    assert.match(fn, /skyLook\(glass\.top, glass\.bottom, minute \/ 60\)/, 'and lights it by the clock');
  });

  it('#1895: only the Bog\'s glass is yellow green: the house\'s and the Tower\'s sky is as it was, at every hour', () => {
    const { sky, bog } = APARTMENT;
    const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
    for (const hour of [2, 6, 12, 18, 19.5, 20.5, 21, 23]) {
      const look = skyLook(hex(sky.top), hex(sky.bottom), hour);
      const pal = greenhouseSkyPalette(look);
      assert.equal('starColor' in pal, false);
      const want = look.day ? [0x6cbbe8, 0x9bd6f6, 0xcbeeff] : look.stops;
      assert.deepEqual([pal.top, pal.mid, pal.bot], want, `hour ${hour}`);
    }
    // Dusk to night has no step in the Bog's: a game minute changes no channel by more than a few.
    const at = (h) => greenhouseSkyPalette(skyLook(hex(bog.glassSky.top), hex(bog.glassSky.bottom), h), bog.glassSky);
    for (let h = 17; h < 22; h += 1 / 60) {
      for (const k of ['top', 'mid', 'bot']) for (const sh of [16, 8, 0]) assert.ok(Math.abs(((at(h)[k] >> sh) & 255) - ((at(h + 1 / 60)[k] >> sh) & 255)) <= 6, `${k} at ${h}`);
    }
  });

  it('no greenhouse ceiling, no sky; &greenhouseglass=0 keeps the plain rafters', () => {
    const plain = normalizeHomeDecorState({ place: 'apartment', starterKit: true, bogLayout: 'twin' });
    assert.equal(bogVisit(plain).labels.some((l) => /^bog-greenhouse-sky-/.test(l || '')), false);
    const st = normalizeHomeDecorState({ place: 'apartment', starterKit: true, bogLayout: 'twin' });
    setHomeTexture(st, 'ceiling', GH, LAB);
    const off = bogVisit(st, { greenhouseglass: '0' });
    assert.equal(off.labels.some((l) => /^bog-greenhouse-sky-/.test(l || '')), false);
    assert.ok(off.labels.includes('bog-pod-style-ceiling-left'), 'the rafters still drawn');
  });
});
