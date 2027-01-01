/** I1220: a home's loading card shows its owner and up to five neighbours, each when it has come, and waits for none. */
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { polVisitLine, runStreetTransition } from '../public/js/screen-fx.js?v=eb088714';
import { signpostFaces } from '../public/js/home-street-mp.js?v=4c44bde1';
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
