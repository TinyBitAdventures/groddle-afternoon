/**
 * #905: a worn-out cultivated item's own menu had only Restore and Pour Wine of the Dead; Remove was
 * only in Cultivate's selection pop, which players didn't find. Glitch's every proto_*.js lists
 * verbs.remove first (sort_on 50, restore 52), owner only, refused while a project runs, then
 * "Please Confirm!" (items/proto_herb_garden_large.js 32-80). Every one of the 16 worn-out types.
 *
 * Run: node --test tests/proto-remove-905.test.js
 */
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

globalThis.PIXI = fakePixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };

const { CULTIVATION_CLASSES } = await import('../public/js/homes-catalog.js?v=ecb4b58a');
const { homesFeature } = await import('../public/js/features/homes-feature.js?v=ecc75c1d');

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

const gsjs = join(import.meta.dirname, '..', '..', 'glitch-GameServerJS');

function engine() {
  const said = [];
  const base = {
    PIXI: fakePixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    param: () => null,
    save() {},
    data: {},
    setData(k, v) { this.data[k] = v; },
    toast() {},
    playSound() {},
    pushActivity() {},
    refreshHomeScene() {},
    inv: {},
    pc: { level: 60, imagination: 1_000_000 },
    learnedSkills: [],
    player: { x: 0, y: 650 },
    homeOwned: () => true,
    register(t) { return t; },
    unregister() {},
    query: () => null,
    streetWorld: () => null,
    streetSlot: () => ({}),
    scriptedDialogue(d) { said.push(d); },
    said,
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

const PROTOS = Object.keys(CULTIVATION_CLASSES);

describe('#905 Remove on a worn-out item\'s own menu', () => {
  it('Glitch: the proto lists an owner-only remove before restore', { skip: !existsSync(gsjs) && 'no glitch-GameServerJS checkout' }, () => {
    const s = readFileSync(join(gsjs, 'items/proto_herb_garden_large.js'), 'utf8');
    assert.match(s, /verbs\.remove = \{[\s\S]*?"sort_on"\t\t\t: 50,/);
    assert.match(s, /verbs\.restore = \{[\s\S]*?"sort_on"\t\t\t: 52,/);
    assert.match(s, /if \(!this\.container\.pols_is_owner\(pc\)\) return \{state: null\};/);
  });

  for (const [i, protoClass] of PROTOS.entries()) {
    it(`${protoClass}: remove first, then restore; Remove asks, then takes it out of the yard`, () => {
      const id = 50 + i;
      homesFeature.restore({ cult: { items: [{ id, protoClass, rx: 400, depleted: true, cycle: 1 }] } }, engine());
      const eng = engine();
      const target = { classId: protoClass, state: { cultivationId: id } };
      const verbs = homesFeature.verbsFor(target, eng);
      assert.deepEqual(verbs.map((v) => v.id).slice(0, 2), ['remove', 'restore'], JSON.stringify(verbs.map((v) => v.id)));
      assert.equal(verbs[0].enabled, true);
      assert.equal(homesFeature.runVerb(target, 'remove', eng), true);
      const ask = eng.said.at(-1);
      assert.equal(ask?.title, 'Please Confirm!');
      assert.match(ask.beats[0].text, /^Are you really sure you want to remove this /);
      assert.ok(homesFeature._state().cult.items.some((r) => r.id === id), 'nothing removed before Yes');
      ask.onComplete();
      assert.equal(homesFeature._state().cult.items.some((r) => r.id === id), false, 'removed on Yes');
    });
  }
});
