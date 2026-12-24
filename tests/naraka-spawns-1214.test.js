/**
 * #1214 (Austin 2026-12-12): Naraka's two other spawns a player collected there, Ancestral Spirits on
 * the spire in Valuka Himsa's round spiky room (IeNVxro7HvY 185-187 s shows the bottle and its Pick up
 * tag) and a Cauldron in Panka Surazu (the player's report; #1267 moved it onto the high rock shelf a
 * player footage frame shows). Both are GSJS takeables picked up within 800 px
 * (potion_ancestral_spirits.js and cauldron.js verbs.pickup proximity_override), and they follow the
 * #965 drinks' rules: one at a time, back on the next trip into Naraka (inventions naraka-ledge-drinks).
 * Run: node --test tests/naraka-spawns-1214.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { page } from './social-fake-dom.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const street = (tsid) => JSON.parse(readFileSync(join(ROOT, 'public/assets/streets', `${tsid}.json`), 'utf8'));

// The drink's art is a real Pixi sprite (textures.js draws a 1 x 1 placeholder until it loads).
const fake = page();
fake.doc.removeEventListener = () => {};
const make = fake.doc.createElement;
fake.doc.createElement = (tag) => Object.assign(make(tag), tag === 'canvas' ? { getContext: () => ({}) } : {});
globalThis.document = fake.doc;
function loadPixi() {
  const g = { console, setTimeout, clearTimeout, navigator: { userAgent: 'node' }, performance };
  g.window = g;
  g.self = g;
  g.globalThis = g;
  vm.createContext(g);
  vm.runInContext(readFileSync(join(ROOT, 'public/vendor/pixi/pixi-8.23.0.min.js'), 'utf8'), g);
  return g.PIXI;
}
const PIXI = loadPixi();
globalThis.PIXI = PIXI;
globalThis.Image = class { constructor() { this.naturalWidth = 40; this.naturalHeight = 40; } };
const { installPixiFixes } = await import('../public/js/pixi-fixes.js?v=61fd7b8a');
installPixiFixes(PIXI);

const drinks = await import('../public/js/naraka-drinks.js?v=256271e6');
const { narakaStreet, NARAKA_STREETS } = await import('../public/js/hell.js?v=2dc2024b');
const { countItem, ITEM_CATALOG } = await import('../public/js/inventory.js?v=f2b875a0');
const { narakaDrinksFeature, NARAKA_DRINK_CLASS } = await import('../public/js/features/naraka-drinks-feature.js?v=00f3985e');
const { FEATURES } = await import('../public/js/features/index.js?v=6c2d78a8');

const { NARAKA_DRINKS, NARAKA_DRINK_REACH, narakaDrinkPoint, narakaDrinksOn } = drinks;

const PANKA = 'GA5RPAFK9OE28GN';
const VALUKA = 'GA5S44RM9OE2416';
const GSJS = join(ROOT, '..', 'glitch-GameServerJS');
const row = (id) => NARAKA_DRINKS.find((d) => d.id === id);

/** The floor under source x, below source y: the one you stand on. */
function floorUnder(s, sourceX, aboveY) {
  return Math.min(...s.platforms
    .filter((p) => sourceX >= Math.min(p.x1, p.x2) && sourceX <= Math.max(p.x1, p.x2))
    .map((p) => p.y1 + ((sourceX - p.x1) / (p.x2 - p.x1)) * (p.y2 - p.y1))
    .filter((y) => y > aboveY + 20));
}

describe('#1214 Ancestral Spirits on the Valuka Himsa spire', () => {
  it('stands on the street\'s highest platform, the spire in the round room, read from the footage', () => {
    const d = row('valuka-himsa-ancestral-spirits');
    assert.ok(d, 'a spot');
    assert.equal(d.classTsid, 'potion_ancestral_spirits');
    assert.deepEqual(d.footage, ['IeNVxro7HvY@186']);
    assert.deepEqual(narakaDrinksOn(VALUKA).map((r) => r.id), [d.id]);
    const s = street(VALUKA);
    const top = Math.min(...s.platforms.map((p) => Math.min(p.y1, p.y2)));
    assert.equal(s.platforms.find((p) => p.id === d.platform).y1, top);
    assert.deepEqual(narakaDrinkPoint(d, s), { x: 1928, y: 164, sourceX: -72, sourceY: -836 });
    const height = floorUnder(s, d.x, -836) + 836;
    assert.ok(height > 600 && height < NARAKA_DRINK_REACH, `${height} px over the floor, in GSJS's 800 px`);
  });
});

describe('#1214 a Cauldron on Panka Surazu (moved by #1267)', () => {
  it('stands on a ledge, read from a player footage frame (tests/naraka-cauldron-shelf-1267.test.js)', () => {
    const d = row('panka-surazu-cauldron');
    assert.ok(d, 'a spot');
    assert.equal(d.classTsid, 'cauldron');
    assert.equal(d.report, 1267);
    assert.ok(narakaDrinkPoint(d, street(PANKA)));
    assert.deepEqual(narakaDrinksOn(PANKA).map((r) => r.classTsid), ['spicy_grog', 'cauldron']);
  });
});

describe('#1214 as GSJS has them', () => {
  it('both pick up within 800 px', { skip: existsSync(GSJS) ? false : `needs glitch-GameServerJS at ${GSJS}` }, () => {
    for (const cls of ['potion_ancestral_spirits', 'cauldron']) {
      const js = readFileSync(join(GSJS, 'items', `${cls}.js`), 'utf8');
      const pickup = js.slice(js.indexOf('verbs.pickup'), js.indexOf('verbs.pickup') + 900);
      assert.match(pickup, /"proximity_override"\s*:\s*800/, cls);
      assert.match(pickup, /"tooltip"\s*:\s*"Put it in your pack"/, cls);
    }
    assert.equal(NARAKA_DRINK_REACH, 800);
  });
});

/** Enough engine for the feature: targets, a pack, the player's feet. */
function fakeEngine(tsid, player, { dead = false } = {}) {
  const data = {};
  const targets = [];
  return {
    data,
    targets,
    dead,
    PIXI,
    streetTsid: tsid,
    player,
    inv: {},
    entityLayer: { addChild() {} },
    register(t) {
      targets.push(t);
      return t;
    },
    unregister(t) {
      const i = targets.indexOf(t);
      if (i >= 0) targets.splice(i, 1);
    },
    setData(k, v) {
      data[k] = String(v);
    },
    save() {},
    toast(text) {
      data.toast = text;
    },
    floatText() {},
    playSound() {},
    pushActivity() {},
    refreshPack() {},
  };
}

describe('#1214 the feature: picked up into the pack, back on the next trip', () => {
  for (const [tsid, cls, id] of [[VALUKA, 'potion_ancestral_spirits', 'valuka-himsa-ancestral-spirits'], [PANKA, 'cauldron', 'panka-surazu-cauldron']]) {
    it(`${cls}`, () => {
      const s = street(tsid);
      const d = row(id);
      const at = narakaDrinkPoint(d, s);
      const feet = { x: at.x + 20, y: floorUnder(s, d.x + 20, at.sourceY) - s.bounds.t };
      narakaDrinksFeature.restore({});
      const engine = fakeEngine(tsid, feet);
      narakaDrinksFeature.onStreetEnter(s, engine);
      const t = engine.targets.find((x) => x.narakaDrink === id);
      assert.ok(t, 'spawned');
      assert.equal(t.classId, NARAKA_DRINK_CLASS);
      assert.equal(t.label, cls === 'cauldron' ? 'Cauldron' : 'Ancestral Spirits');
      assert.equal(narakaDrinksFeature.verbsFor(t, engine)[0].enabled, true);
      narakaDrinksFeature.runVerb(t, 'pickup', engine);
      assert.equal(countItem(engine.inv, cls), 1);
      assert.ok(!engine.targets.some((x) => x.narakaDrink === id));
      narakaDrinksFeature.onStreetClear(engine);
      const again = fakeEngine(tsid, feet);
      narakaDrinksFeature.onStreetEnter(s, again);
      assert.ok(!again.targets.some((x) => x.narakaDrink === id), 'not again this trip');
      narakaDrinksFeature.onStreetEnter({ tsid: 'GCR10K3BPJK1U6F', bounds: { l: 0, t: 0 }, platforms: [] }, fakeEngine('GCR10K3BPJK1U6F', feet));
      const back = fakeEngine(tsid, feet);
      narakaDrinksFeature.onStreetEnter(s, back);
      assert.ok(back.targets.some((x) => x.narakaDrink === id), 'back on the next trip');
    });
  }
});
