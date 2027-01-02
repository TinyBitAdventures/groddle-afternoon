/** I1220: a home's loading card shows its owner and up to five neighbours, each when it has come, and waits for none. */
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { polVisitLine, runStreetTransition } from '../public/js/screen-fx.js?v=c3dcfbad';
import { signpostFaces } from '../public/js/home-street-mp.js?v=da081497';
import { homeYardFeatures } from '../public/js/exploration.js?v=22f7a4f4';
import { playerStillUrl } from '../public/js/buddy-list.js?v=cf1b1f9d';

const POST = [{ position: 3, id: 14, name: 'Bramble' }, { position: 0, id: 11, name: 'Moss' }, { position: 1, id: 12, name: 'Clover' }];

it('the neighbours are the signpost friends, in the order of its arms, less anyone you block', () => {
  assert.deepEqual(signpostFaces(POST), [{ name: 'Moss', faceUrl: '/players/11/tile' }, { name: 'Clover', faceUrl: '/players/12/tile' }, { name: 'Bramble', faceUrl: '/players/14/tile' }]);
  assert.deepEqual(signpostFaces(POST, (id) => id === 12).map((n) => n.name), ['Moss', 'Bramble']);
  assert.deepEqual(signpostFaces(null), []);
  assert.equal(playerStillUrl(9), '/players/9/avatar');
  assert.equal(playerStillUrl(0), '');
});

it('the last visit is told in two sentences, with no dash', () => {
  assert.equal(polVisitLine({ visitCount: 6, lastVisitMins: 90 }), 'Last here <b>1 hour 30 mins ago</b>. This is your 7th visit');
});

/** The card's page: a row of faces and the owner's picture, as the browser holds them. */
function cardPage() {
  const row = { dataset: {}, hidden: true, faces: [], querySelectorAll: () => row.faces.map((f) => ({ remove: () => { row.faces = row.faces.filter((x) => x !== f); } })), append: (f) => row.faces.push(f) };
  const owner = { dataset: {}, style: {}, hidden: true, src: '', removeAttribute() { this.src = ''; } };
  const root = Object.assign(new EventTarget(), { hidden: true, style: { setProperty() {} }, dataset: {}, setAttribute() {}, querySelector: (s) => (s === '[data-st-pol-owner]' ? owner : s === '[data-st-pol-neighbours]' ? row : null) });
  const el = Object.assign(new EventTarget(), {
    dataset: {}, style: {}, hidden: true, setAttribute() {}, classList: { add() {}, remove() {} },
    ownerDocument: { createElement: () => { const img = { hidden: false, remove: () => { row.faces = row.faces.filter((x) => x !== img); } }; return img; } },
    querySelector: (s) => (s === '[data-st-pol]' ? root : /^\[data-st-pol-(owner|neighbours)\]$/.test(s) ? root.querySelector(s) : null),
  });
  return { el, row, owner };
}

it('a card whose pictures never come goes at its own pace, and late faces fill in one by one', async () => {
  const saved = [globalThis.document, globalThis.requestAnimationFrame, globalThis.window];
  globalThis.document = { documentElement: Object.assign(new EventTarget(), { dataset: {} }) };
  globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0);
  globalThis.window = new EventTarget();
  try {
    const never = new Promise(() => {});
    const slow = cardPage();
    const t0 = Date.now();
    await runStreetTransition(slow.el, { pol: { type: 'exterior', ownerName: 'Tansy', ownerImg: never, neighbours: () => never } });
    assert.ok(Date.now() - t0 < 3000);
    assert.equal(slow.row.hidden, true);
    assert.equal(slow.owner.hidden, true);

    const { el, row, owner } = cardPage();
    let seen = null;
    await runStreetTransition(el, {
      pol: { type: 'exterior', ownerName: 'Tansy', ownerImg: '/players/9/avatar', neighbours: () => Promise.resolve(signpostFaces(POST)) },
      onMid: async () => {
        await new Promise((r) => setTimeout(r, 5));
        assert.equal(row.hidden, true, 'no row before a face has loaded');
        const [a, b] = row.faces;
        a.onload();
        b.onerror();
        owner.onload();
        seen = { row: row.hidden, faces: row.faces.map((f) => `${f.alt}${f.hidden ? ' (coming)' : ''}`), owner: owner.hidden };
      },
    });
    assert.deepEqual(seen, { row: false, faces: ['Moss', 'Bramble (coming)'], owner: false });

    const broken = cardPage();
    await runStreetTransition(broken.el, { pol: { type: 'exterior', neighbours: () => Promise.reject(new Error('offline')) } });
    assert.equal(broken.row.hidden, true);
  } finally {
    [globalThis.document, globalThis.requestAnimationFrame, globalThis.window] = saved;
  }
});

it('an owner who hides their name has neither picture nor neighbours on the card', () => {
  const src = readFileSync(new URL('../public/js/features/neighbours-mp-feature.js', import.meta.url), 'utf8');
  assert.ok(/function cardPeople\(room\) \{\s*if \(visit\.hideName \|\| !\(visit\.owner > 0\)\) return \{\};/.test(src));
  assert.ok(/\.\.\.cardPeople\(room\) \}\),/.test(src));
});

it('I1669: a home street\'s animals, grown Patches, rocks, nodes and gardens, told as on your own home\'s card', () => {
  const many = (n, row) => Array.from({ length: n }, () => row);
  assert.deepEqual(homeYardFeatures({ animals: many(18, { classId: 'npc_chicken' }), nodes: many(51, { classTsid: 'mortar_barnacle' }) }), ['<b>18 Chickens</b>, and <b>51 Mortar Barnacles</b>.']);
  const all = homeYardFeatures({
    animals: [{ classId: 'npc_piggy' }],
    patches: [{ kind: 'patch', tree: 'trant_bean' }, { kind: 'patch_dark', tree: '' }, { kind: 'patch', tree: '' }],
    rocks: [{ classId: 'rock_beryl_1' }],
    nodes: [{ classTsid: 'peat_1' }],
    gardens: [{ gardenType: 'herb', cols: 3, rows: 2 }, { gardenType: 'default', cols: 5, rows: 3 }],
  })[0].replace(/<[^>]+>/g, '');
  for (const words of ['1 Piggy', '1 Patch', '1 Dark Patch', '1 Peat Bog', '1 Bean Tree', '1 Beryl Rock for mining', '6 Herb Garden plots', '15 Crop Garden plots']) assert.ok(all.includes(words), `${words}: ${all}`);
  assert.deepEqual(homeYardFeatures(), [], 'a bare street has no line');
});

it('I1669: the line is on the card, holds it a second at most, and a slow or refused answer leaves the card as it was', async () => {
  const saved = [globalThis.document, globalThis.requestAnimationFrame, globalThis.window];
  globalThis.document = { documentElement: Object.assign(new EventTarget(), { dataset: {} }) };
  globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0);
  globalThis.window = new EventTarget();
  try {
    const ride = async (asked) => {
      const { el } = cardPage();
      let holds = null;
      await runStreetTransition(el, { pol: { type: 'exterior', ownerName: 'Tansy' }, early: () => Promise.resolve(asked).then((features) => (holds = features ? { features } : null)), details: () => holds, listHoldMs: 1000, onMid: () => new Promise((r) => setTimeout(r, 20)) });
      return el.dataset;
    };
    const told = await ride(['<b>18 Chickens</b>, and <b>51 Mortar Barnacles</b>.']);
    assert.match(told.stPolFeatures, /18 Chickens, and 51 Mortar Barnacles/);
    assert.ok(Number(told.stHoldMs) <= 1000, `held ${told.stHoldMs} ms`);
    for (const never of [new Promise(() => {}), null]) {
      const plain = await ride(never);
      assert.equal(plain.stPolFeatures || '', '');
      assert.ok(Number(plain.stHoldMs) < 500);
    }
  } finally {
    [globalThis.document, globalThis.requestAnimationFrame, globalThis.window] = saved;
  }
});

it('I1669: the yard asked for by the card is the one the street opens with, and hidden owners have the line too', () => {
  const yard = readFileSync(new URL('../public/js/features/yard-verbs-mp-feature.js', import.meta.url), 'utf8');
  assert.match(yard, /yardView\(await visitAnswer\(scene\.owner, place\), place\)/);
  const card = readFileSync(new URL('../public/js/features/neighbours-mp-feature.js', import.meta.url), 'utf8');
  assert.match(card, /const asked = room === 'street' \? engine\.query\?\.\('homeYardAhead', visit\.owner, engine\) : null;/);
});
