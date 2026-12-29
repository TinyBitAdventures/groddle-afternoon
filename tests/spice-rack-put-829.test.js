/**
 * #829 (Austin 2026-11-30): a spice in the pack never offered "Put in Spice Rack": the item menu's
 * Put in listed bags with room first and stopped at three, so eight Bigger Bags hid the rack.
 * Glitch had no menu row (drag only, PackDisplayManager.as 725); this is our own menu. Ruling:
 * bags that take only one kind (Spice Rack, toolbox: holds is not 'any') come first when the item
 * fits them, and no bag is left out (past three, one "Put in another bag" second level).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { bagsFeature } from '../public/js/features/bags-feature.js?v=4b209882';

function engineWith(inv) {
  const data = {};
  const e = { mode: 'solo', started: true, inv, data, setData: (k, v) => { data[k] = v; }, param: () => null,
    pushActivity() {}, toast() {}, updateHud() {}, refreshPack() {}, playSound() {}, save() {} };
  e.query = (h, ...a) => (typeof bagsFeature[h] === 'function' ? bagsFeature[h](...a) : null);
  return e;
}

/** n Bigger Bags (the first holding an apple) and a Spice Rack in the pack, Allspice and Black Pepper loose (the report's pack). */
function kit(n = 8, rack = []) {
  const keys = Array.from({ length: n }, (_, i) => `b${i + 1}`);
  const inv = { bag_bigger: n, bag_spicerack: 1, all_spice: 250, black_pepper: 2 + rack.length, apple: 1 };
  const prefs = {
    bags: [...keys.map((key) => ({ key, cls: 'bag_bigger' })), { key: 'sr', cls: 'bag_spicerack' }],
    place: { pack: [...keys.map((k) => `@${k}`), '@sr', 'all_spice', 'black_pepper'], ...Object.fromEntries(keys.map((k, i) => [k, i ? [] : ['apple']])), sr: rack.map(() => 'black_pepper') },
    n: { pack: [...keys.map(() => 0), 0, 250, 2], ...Object.fromEntries(keys.map((k, i) => [k, i ? [] : [1]])), sr: rack.map(() => 1) },
  };
  const engine = engineWith(inv);
  bagsFeature.restore({ v: 1, prefs, migrated: true }, engine);
  return engine;
}

/** The bags on offer: the second level's, or the row's own when there is one. */
const putIn = (verbs) => (verbs || []).flatMap((v) => (v.id === 'bags_put_more' ? v.sub : /^bags_put:/.test(v.id) ? [v] : []));

describe('#829 Put in offers the Spice Rack', () => {
  it('lists the Spice Rack first for Allspice, ahead of eight Bigger Bags with room', () => {
    const engine = kit(8);
    const verbs = putIn(bagsFeature.packVerbs('all_spice', engine));
    assert.equal(verbs[0]?.id, 'bags_put:sr', JSON.stringify(verbs.map((v) => v.label)));
    assert.match(verbs[0].label, /^(?!Put in).+ \(0\/16\)$/);
    assert.equal(verbs[0].enabled, true);
  });

  it('offers every bag under one Put in… (Austin 2026-12-28), each with its picture', () => {
    const engine = kit(8);
    const verbs = bagsFeature.packVerbs('all_spice', engine);
    assert.deepEqual(verbs.map((v) => v.id), ['bags_put_more', 'bags_keep']);
    const more = verbs[0];
    assert.equal(more.label, 'Put in…');
    assert.ok(more.sub.every((v) => v.icon && !/^Put in/.test(v.label)), 'which bag, and only that');
    assert.equal(more.enabled, true);
    assert.deepEqual(more.sub.map((v) => v.id), ['bags_put:sr', 'bags_put:b1', 'bags_put:b2', 'bags_put:b3', 'bags_put:b4', 'bags_put:b5', 'bags_put:b6', 'bags_put:b7', 'bags_put:b8']);
    // A sub row runs as any Put in does.
    assert.equal(bagsFeature.runPackVerb('all_spice', 'bags_put:b5', engine), true);
    assert.ok(bagsFeature.packLayout(engine).bags.b5.slots.some((s) => s.cls === 'all_spice'));
  });

  it('an apple is never offered the Spice Rack, and a single bag is named on the row itself', () => {
    const engine = kit(3);
    const apple = putIn(bagsFeature.packVerbs('apple', engine));
    assert.ok(apple.every((v) => v.id !== 'bags_put:sr'), JSON.stringify(apple.map((v) => v.id)));
    const one = bagsFeature.packVerbs('all_spice', kit(0)).find((v) => /^bags_put/.test(v.id));
    assert.deepEqual([one.id, /^Put in .+ \(\d+\/16\)$/.test(one.label), 'sub' in one, 'bag' in one], ['bags_put:sr', true, false, false]);
  });

  it('a full Spice Rack still shows first, greyed with its reason', () => {
    const engine = kit(8, Array.from({ length: 16 }, () => 1));
    const verbs = putIn(bagsFeature.packVerbs('all_spice', engine));
    assert.equal(verbs[0].id, 'bags_put:sr');
    assert.equal(verbs[0].enabled, false);
    assert.match(verbs[0].reason, /no room in/);
    assert.match(verbs[0].label, /\(16\/16\)$/);
  });

  it('a tool goes to a toolbox first', () => {
    const inv = { bag_bigger: 3, bag_toolbox_red: 1, pick: 1 };
    const prefs = {
      bags: [{ key: 'b1', cls: 'bag_bigger' }, { key: 'b2', cls: 'bag_bigger' }, { key: 'b3', cls: 'bag_bigger' }, { key: 'tb', cls: 'bag_toolbox_red' }],
      place: { pack: ['@b1', '@b2', '@b3', '@tb', 'pick'], b1: [], b2: [], b3: [], tb: [] },
      n: { pack: [0, 0, 0, 0, 1], b1: [], b2: [], b3: [], tb: [] },
    };
    const engine = engineWith(inv);
    bagsFeature.restore({ v: 1, prefs, migrated: true }, engine);
    assert.equal(putIn(bagsFeature.packVerbs('pick', engine))[0].id, 'bags_put:tb');
  });

  it('#2050: a stack in a bag goes to another bag from its menu, never offered the bag it is in, with a full pack too', () => {
    const inv = { bag_bigger: 16, apple: 3, plank: 2 };
    const keys = Array.from({ length: 16 }, (_, i) => `b${i + 1}`);
    const prefs = {
      bags: keys.map((key) => ({ key, cls: 'bag_bigger' })),
      place: { pack: keys.map((k) => `@${k}`), ...Object.fromEntries(keys.map((k) => [k, k === 'b1' ? ['apple', 'plank'] : []])) },
      n: { pack: keys.map(() => 0), ...Object.fromEntries(keys.map((k) => [k, k === 'b1' ? [3, 2] : []])) },
    };
    const engine = engineWith(inv);
    bagsFeature.restore({ v: 1, prefs, migrated: true }, engine);
    const verbs = bagsFeature.packVerbs('apple', engine);
    assert.deepEqual(verbs.map((v) => [v.id, v.enabled]), [['bags_put_more', true], ['bags_take:b1', false], ['bags_keep', true]], 'before: only a greyed Take out');
    assert.deepEqual(putIn(verbs).map((v) => v.id), keys.slice(1).map((k) => `bags_put:${k}`));
    assert.equal(bagsFeature.runPackVerb('apple', 'bags_put:b7', engine), true);
    const { bags } = bagsFeature.packLayout(engine);
    assert.deepEqual([bags.b7.slots.filter((x) => x.cls).map((x) => [x.cls, x.count]), bags.b1.slots.some((x) => x.cls === 'apple')], [[['apple', 3]], false]);
    assert.deepEqual(engine.inv, inv, 'nothing made or lost');
  });
});
