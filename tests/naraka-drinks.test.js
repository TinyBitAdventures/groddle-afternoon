/**
 * #965 (Austin 2026-12-04): the drinks Glitch footage shows on Naraka's high ledges, without any
 * Wine of the Dead. A Spicy Grog on Panka Surazu's high rock mound (KFjgqf9hTIM ~534 s, 1qsoo4vYM74
 * ~225 s) and an Earthshaker on a high ledge in Mada Tamaha (KFjgqf9hTIM ~384 s), placed by us from
 * that footage (inventions naraka-ledge-drinks).
 *
 * Checks: each drink stands at its spot on its ledge, high over the floor and inside the 800 px
 * pick-up reach from the floor below (spicy_grog.js / earthshaker.js verbs.pickup
 * proximity_override 800); one at a time, gone for the rest of the trip once taken and back on the
 * next trip into Naraka (as the grapes are); picked up into the pack from the floor below, dead or
 * alive, with no wine; nowhere else.
 * Run: node --test tests/naraka-drinks.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
const { narakaStreet, NARAKA_STREETS } = await import('../public/js/hell.js?v=42a17d2a');
const { countItem, ITEM_CATALOG } = await import('../public/js/inventory.js?v=f2b875a0');
const { narakaDrinksFeature, NARAKA_DRINK_CLASS } = await import('../public/js/features/naraka-drinks-feature.js?v=18016ffc');
const { FEATURES } = await import('../public/js/features/index.js?v=0ea89014');

const {
  NARAKA_DRINKS,
  NARAKA_DRINK_REACH,
  narakaDrinkPoint,
  narakaDrinkPresent,
  narakaDrinksHere,
  narakaDrinksOn,
  normalizeNarakaDrinks,
  noteNarakaArrival,
  takeNarakaDrink,
} = drinks;

const PANKA = 'GA5RPAFK9OE28GN';
const MADA = 'GA524M0OMOE2OGT';
const VALUKA = 'GA5S44RM9OE2416';
/** #965's two drinks (#1214's Ancestral Spirits and Cauldron are tests/naraka-spawns-1214.test.js). */
const DRINKS = NARAKA_DRINKS.filter((d) => d.classTsid === 'spicy_grog' || d.classTsid === 'earthshaker');
/** The drink spot ids lying on a street now. */
const drinksHere = (s, tsid) => narakaDrinksHere(s, tsid).filter((d) => DRINKS.includes(d)).map((d) => d.id);

/** The highest walkable floor under x lower than (screen y greater than) the drink: the one you stand on. */
function floorUnder(s, sourceX, aboveY) {
  const ys = s.platforms
    .filter((p) => p.pc_perm == null || p.pc_perm === -1)
    .filter((p) => sourceX >= Math.min(p.x1, p.x2) && sourceX <= Math.max(p.x1, p.x2))
    .map((p) => p.y1 + ((sourceX - p.x1) / (p.x2 - p.x1)) * (p.y2 - p.y1))
    .filter((y) => y > aboveY + 20);
  return Math.min(...ys);
}

describe('#965 drinks on Naraka high ledges: where they stand', () => {
  it('a Spicy Grog in Panka Surazu and an Earthshaker in Mada Tamaha, nowhere else', () => {
    assert.deepEqual(DRINKS.map((d) => [d.street, d.classTsid]), [[PANKA, 'spicy_grog'], [MADA, 'earthshaker']]);
    assert.equal(narakaStreet(PANKA)?.label, 'Panka Surazu');
    assert.equal(narakaStreet(MADA)?.label, 'Mada Tamaha');
    const elsewhere = (NARAKA_STREETS || []).map((r) => r.tsid).filter((t) => t !== PANKA && t !== MADA && t !== VALUKA);
    for (const t of [...elsewhere, 'GA5PPFP86NF2FOS', 'GCR10K3BPJK1U6F']) assert.deepEqual(narakaDrinksOn(t), [], t);
  });

  it('each spot names its footage', () => {
    for (const d of DRINKS) assert.ok(d.footage.length && d.footage.every((f) => /^[\w-]{11}@\d+$/.test(f)), d.id);
    assert.deepEqual(DRINKS[0].footage, ['KFjgqf9hTIM@534', '1qsoo4vYM74@225']);
    assert.deepEqual(DRINKS[1].footage, ['KFjgqf9hTIM@384']);
  });

  it('stands on its high ledge, far over the floor below and in pick-up reach from it', () => {
    for (const d of DRINKS) {
      const s = street(d.street);
      const at = narakaDrinkPoint(d, s);
      assert.ok(at, `${d.id}: its ledge ${d.platform} spans x ${d.x}`);
      assert.equal(at.x, d.x - s.bounds.l);
      assert.equal(at.y, at.sourceY - s.bounds.t);
      const floor = floorUnder(s, d.x, at.sourceY);
      const height = floor - at.sourceY;
      assert.ok(height > 200, `${d.id}: ${height} px over the floor`);
      assert.ok(height < NARAKA_DRINK_REACH, `${d.id}: reachable from the floor below`);
    }
    // The measured spots (frames matched by minimap and landmarks): the mound and the long ledge.
    assert.deepEqual(narakaDrinkPoint(DRINKS[0], street(PANKA)), { x: 1005, y: 349, sourceX: -995, sourceY: -401 });
    assert.deepEqual(narakaDrinkPoint(DRINKS[1], street(MADA)), { x: 1260, y: 365, sourceX: -1240, sourceY: -835 });
  });
});

describe('#965 one at a time, back on the next trip into Naraka (as the grapes)', () => {
  it('is there on arrival, gone once taken, still gone on the same trip, back on the next', () => {
    let s = normalizeNarakaDrinks();
    assert.equal(narakaDrinkPresent(s, 'panka-surazu-grog'), false, 'not before you are in Naraka');
    s = noteNarakaArrival(s, true);
    assert.equal(s.trip, 1);
    assert.deepEqual(drinksHere(s, PANKA), ['panka-surazu-grog']);
    const got = takeNarakaDrink(s, 'panka-surazu-grog');
    assert.equal(got.ok, true);
    assert.equal(got.classTsid, 'spicy_grog');
    s = got.state;
    assert.equal(takeNarakaDrink(s, 'panka-surazu-grog').ok, false, 'one at a time: no second Grog');
    assert.deepEqual(drinksHere(s, PANKA), []);
    assert.deepEqual(drinksHere(s, MADA), ['mada-tamaha-earthshaker'], 'the other spot keeps its own');
    // Another Naraka street, then back: the same trip.
    s = noteNarakaArrival(noteNarakaArrival(s, true), true);
    assert.equal(s.trip, 1);
    assert.deepEqual(drinksHere(s, PANKA), []);
    // A reload keeps it (the save slice round-trips).
    s = normalizeNarakaDrinks(JSON.parse(JSON.stringify(s)));
    assert.deepEqual(drinksHere(noteNarakaArrival(s, true), PANKA), []);
    // Out of Naraka and back in (a croak, the Hell Hole): a new trip, the Grog is back.
    s = noteNarakaArrival(s, false);
    assert.equal(s.inNaraka, false);
    s = noteNarakaArrival(s, true);
    assert.equal(s.trip, 2);
    assert.deepEqual(drinksHere(s, PANKA), ['panka-surazu-grog']);
  });

  it('drops junk from a saved slice', () => {
    const s = normalizeNarakaDrinks({ trip: 3, inNaraka: true, taken: { 'panka-surazu-grog': 3, nope: 1, 'mada-tamaha-earthshaker': 9 } });
    assert.deepEqual(s, { trip: 3, inNaraka: true, taken: { 'panka-surazu-grog': 3 } });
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

describe('#965 the feature: spawns at its spot, picked up from below, respawns next trip', () => {
  it('is registered', () => {
    assert.ok(FEATURES.includes(narakaDrinksFeature));
  });

  for (const [tsid, cls, id] of [[PANKA, 'spicy_grog', 'panka-surazu-grog'], [MADA, 'earthshaker', 'mada-tamaha-earthshaker']]) {
    it(`${ITEM_CATALOG[cls]?.label || cls}: from the floor below, dead, with no wine`, () => {
      const s = street(tsid);
      const row = NARAKA_DRINKS.find((d) => d.id === id);
      const at = narakaDrinkPoint(row, s);
      const feet = { x: at.x + 40, y: floorUnder(s, row.x + 40, at.sourceY) - s.bounds.t };
      narakaDrinksFeature.restore({});
      const engine = fakeEngine(tsid, feet, { dead: true });
      narakaDrinksFeature.onStreetEnter(s, engine);
      const drink = engine.targets.find((t) => t.classId === NARAKA_DRINK_CLASS && t.narakaDrink === id);
      assert.ok(drink, 'spawned');
      assert.equal(drink.sprite.x, at.x);
      assert.equal(drink.sprite.y, at.y);
      assert.equal(drink.reachAnywhere, true, 'the ledge never hides it (no floor check)');
      assert.ok(engine.data.narakaDrinks.split(',').includes(`${id}:here`), engine.data.narakaDrinks);
      assert.equal(countItem(engine.inv, 'wine_of_the_dead'), 0);

      // Too far (over 800 px): the verb is there but off, with the client's line.
      const far = { x: at.x + 900, y: feet.y };
      engine.player = far;
      const [off] = narakaDrinksFeature.verbsFor(drink, engine);
      assert.equal(off.id, 'pickup');
      assert.equal(off.enabled, false);
      assert.equal(off.reason, 'Could not get close enough :(');

      engine.player = feet;
      const [on] = narakaDrinksFeature.verbsFor(drink, engine);
      assert.equal(on.enabled, true, `${Math.round(Math.hypot(at.x - feet.x, at.y - feet.y))} px up`);
      assert.equal(narakaDrinksFeature.runVerb(drink, 'pickup', engine), true);
      assert.equal(countItem(engine.inv, cls), 1, 'in the pack');
      assert.ok(!engine.targets.some((t) => t.narakaDrink === id), 'gone from the ledge');
      assert.ok(engine.data.narakaDrinks.split(',').includes(`${id}:gone`), engine.data.narakaDrinks);
      assert.equal(engine.data.narakaDrinkLast, `got:${id}`);

      // Same trip: the street again shows nothing.
      narakaDrinksFeature.onStreetClear(engine);
      const again = fakeEngine(tsid, feet);
      narakaDrinksFeature.onStreetEnter(s, again);
      assert.ok(!again.targets.some((t) => t.narakaDrink === id));

      // Up to the world and back down: it has respawned.
      narakaDrinksFeature.onStreetEnter({ tsid: 'GCR10K3BPJK1U6F', bounds: { l: 0, t: 0 }, platforms: [] }, fakeEngine('GCR10K3BPJK1U6F', feet));
      const back = fakeEngine(tsid, feet);
      narakaDrinksFeature.onStreetEnter(s, back);
      assert.ok(back.targets.some((t) => t.narakaDrink === id));
      assert.ok(back.data.narakaDrinks.split(',').includes(`${id}:here`), back.data.narakaDrinks);
      assert.equal(back.data.narakaDrinkTrip, '2');
    });
  }
});
