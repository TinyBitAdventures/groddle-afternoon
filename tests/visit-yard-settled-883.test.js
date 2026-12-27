/**
 * #883 follow-up (online review 12-02): a visitor saw a restored Dirt Pile about 40 px from where its
 * owner's game stands it, until the owner next loaded. The stored save held the pile at rx -500, over
 * the home street's signpost; the owner's game settles it off the post on load
 * (home-cultivation.js normalizeCultivationState -> settleGardens: rx -540), the site's yard rows carry
 * the stored rx. The visitor's yard (yard-verbs-mp-feature draw) now stands each row where the owner's
 * game does: the site's rx moved by its cultivation's settle (homes-feature yardRowShifts).
 *
 * Run: node --test tests/visit-yard-settled-883.test.js
 */
import assert from 'node:assert/strict';
import { after, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { FakeEl, fakePixi } from './fake-scene.js';

globalThis.PIXI = fakePixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };

const { homeStreetLayout, normalizeCultivationState } = await import('../public/js/home-cultivation.js?v=f1f2db5d');
const { yardRowShifts } = await import('../public/js/features/homes-feature.js?v=ef5f41bd');

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

it('the stored pile over the signpost stands where the owner\'s game settles it', () => {
  const raw = [
    { id: 1, protoClass: 'proto_dirt_pile', endClass: 'dirt_pile', rx: -500, wear: 0, cycle: 1, lifeSteps: 1 },
    { id: 2, protoClass: 'proto_metal_rock', endClass: 'rock_metal_1', rx: 500, wear: 0 },
    { id: 3, protoClass: 'proto_patch', endClass: 'patch', rx: 750, wear: 0 },
  ];
  const st = normalizeCultivationState({ items: JSON.parse(JSON.stringify(raw)), yardLeft: 0, yardRight: 0 });
  const owner = st.items.find((r) => r.id === 1).rx;
  assert.notEqual(owner, -500, 'the owner\'s game moves it off the post');
  const shifts = yardRowShifts(raw, st);
  const hx = homeStreetLayout(st).houseX;
  // The site's row for the pile (HomeYard homeNodes: rx + its node dx 0).
  assert.equal(hx + -500 + shifts.get('node:dirt_pile:0'), hx + owner);
  // The others stand where they were stored.
  assert.equal(shifts.get('rock:0'), 0);
  assert.equal(shifts.get('patch:0'), 0);
});

it('the visitor\'s yard draws rocks, nodes and Patches through the shifts', () => {
  const src = readFileSync(join(import.meta.dirname, '../public/js/features/yard-verbs-mp-feature.js'), 'utf8');
  assert.match(src, /const shifts = yardRowShifts\(view\.cult\?\.items, yardState\(view\)\);/);
  assert.match(src, /drawPatch\(p, at\(p\.key, p\.rx\), i\)/);
  assert.match(src, /drawRock\(row, at\(row\.id, row\.rx\)\)/);
  assert.match(src, /const nx = at\(`node:\$\{row\.key\}`, row\.rx\);/);
});
