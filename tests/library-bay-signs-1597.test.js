/**
 * #1597 (The Catface, the Library's reading room: "Are the bay numbers necessary? They kind of pull you out of the
 * game as they appear more labely than signy."; Austin's call 12 A and his note: "I think the issue is a visual
 * problem where it's showing in front of the player not behind."):
 * - a bay nobody has named shows only its number, small, on its arch's crown (no "Bay 1" on the plinth);
 * - a named bay keeps its name on the plinth; renamed or unnamed, the sign moves between the two;
 * - every sign is painted on the back wall: in the room's backdrop, not the entity layer, so the avatars and the
 *   furniture stand in front of it, and the night's lift (js/home-night.js liftText, the entity layer's words
 *   only) never draws it over them.
 *
 * Run: node --test tests/library-bay-signs-1597.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Display, fakePixi } from './fake-scene.js';
import { LIBRARY_BAY_LABEL, LIBRARY_BAY_NUMBER, LIBRARY_ROOM, LIBRARY_TEXT, libraryBayPlaque, libraryBaySign, libraryBays } from '../public/js/group-hall-library.js?v=2a2c2d1b';
import { demoAccount } from '../public/js/features/hall-books-feature.js?v=32a0f3e4';
import { BAY_LABEL_Z, hallLibraryFeature as L } from '../public/js/features/hall-library-feature.js?v=f754b03a';

globalThis.PIXI = fakePixi;
const wait = (ms = 10) => new Promise((r) => setTimeout(r, ms));

/** True when `node` sits anywhere under `root`. */
const under = (node, root) => {
  for (let n = node; n; n = n.parent) if (n === root) return true;
  return false;
};

describe('#1597 libraryBaySign (pure)', () => {
  it('unnamed: its number alone on the arch\'s keystone, on a plaque, big enough to read (2x the old 11 px)', () => {
    for (const B of LIBRARY_ROOM.bays) {
      const s = libraryBaySign(B.bay, '');
      assert.equal(s.at, 'arch');
      assert.equal(s.text, String(B.bay));
      assert.doesNotMatch(s.text, /Bay/);
      assert.equal(s.x, B.outer[0] + B.outer[2] / 2, 'the arch\'s middle');
      assert.ok(s.y > B.outer[1] && s.y < B.inner[1] + 10, `on the keystone (${B.outer[1]}..${B.inner[1]}): ${s.y}`);
      assert.ok(s.fontSize >= 2 * 11, `readable: ${s.fontSize}`);
      const p = libraryBayPlaque(B.bay);
      assert.ok(p.x < s.x - s.fontSize * 0.3 && p.x + p.w > s.x + s.fontSize * 0.3 && p.y < s.y - s.fontSize / 2 + 3 && p.y + p.h > s.y + s.fontSize / 2 - 3, 'the plaque under the number');
      assert.notEqual(LIBRARY_BAY_NUMBER.fill, LIBRARY_BAY_NUMBER.plaque.fill);
      assert.deepEqual(libraryBaySign(B.bay, '   '), s, 'blank is unnamed');
    }
  });

  it('named: its name on the plinth, as before', () => {
    const s = libraryBaySign(2, '  Poetry ');
    const B = LIBRARY_ROOM.bays[1];
    assert.deepEqual(s, { at: 'ledge', text: 'Poetry', x: B.outer[0] + B.outer[2] / 2, y: B.outer[1] + B.outer[3] + LIBRARY_BAY_LABEL.dy, fontSize: LIBRARY_BAY_LABEL.fontSize, stroke: LIBRARY_BAY_LABEL.stroke });
    assert.equal(libraryBaySign(4, 'x'), null);
  });

  it('libraryBays gives each bay its sign; its menu label stays "Bay n" or its name', () => {
    const bays = libraryBays({ bays: [{ bay: 1, name: 'Maps', count: 3 }] });
    assert.deepEqual(bays.map((b) => [b.label, b.sign.at, b.sign.text]), [['Maps', 'ledge', 'Maps'], [LIBRARY_TEXT.bay(2), 'arch', '2'], [LIBRARY_TEXT.bay(3), 'arch', '3']]);
    assert.equal(LIBRARY_BAY_NUMBER.dy > 0, true);
  });
});

describe('#1597 in the reading room (features/hall-library-feature.js)', () => {
  /** The room up with a backdrop as homes-feature interiorBackground builds it (its house: the wall pieces). */
  async function inRoom() {
    const layer = new Display();
    const acc = demoAccount({ groupName: 'Zebra Club', library: true, officer: true });
    const engine = { mode: 'multiplayer', PIXI: fakePixi, entityLayer: layer, data: {}, setData() {}, toast() {}, register: (t) => t, unregister() {}, streetTsid: 'HALLLIB_692', query: (hook) => (hook === 'hallBooksAccount' ? acc : null) };
    const house = new Display();
    house.addChild(new Display(), new Display());
    const background = new Display();
    background.addChild(house);
    L._reset();
    L.hallLibraryShown({ job: '692', group: 1, name: 'Zebra Club', groundY: 620, width: 1500, background }, engine);
    await wait();
    const sign = (n) => house.children.find((c) => c.label === `hall-library-bay-${n}-name`);
    return { engine, layer, house, sign };
  }

  it('the signs are on the back wall (the backdrop), never in the entity layer with the avatars', async () => {
    const { layer, house, sign } = await inRoom();
    for (const B of LIBRARY_ROOM.bays) {
      const s = sign(B.bay);
      assert.ok(s, `bay ${B.bay}'s sign in the backdrop`);
      assert.equal(under(s, layer), false, 'not under the entity layer (home-night lifts its words over the avatars)');
      assert.equal(house.children.indexOf(s) > 1, true, 'over the wall\'s pieces');
      assert.equal(layer.children.some((c) => c.label === `hall-library-bay-${B.bay}-name`), false);
      const plaque = house.children.find((c) => c.label === `hall-library-bay-${B.bay}-plaque`);
      assert.ok(plaque && house.children.indexOf(plaque) < house.children.indexOf(s), 'its plaque on the wall, under the number');
      assert.equal(plaque.visible, true);
    }
    // The shelves and the bays' click boxes stay in the entity layer.
    assert.ok(layer.children.find((c) => c.label === 'hall-library-bay-1-books'));
    assert.ok(layer.children.find((c) => c.label === 'hall-library-bay-1'));
    L._reset();
  });

  it('unnamed bays show their numbers on the arch; named, the name moves to the plinth; unnamed again, back to the arch', async () => {
    const { engine, sign } = await inRoom();
    const B = LIBRARY_ROOM.bays[1];
    assert.deepEqual([1, 2, 3].map((n) => sign(n).text), ['1', '2', '3']);
    assert.equal(sign(2).y, B.outer[1] + LIBRARY_BAY_NUMBER.dy);
    await L._api(engine).nameBay(2, 'Poetry');
    assert.equal(sign(2).text, 'Poetry');
    assert.equal(sign(2).y, B.outer[1] + B.outer[3] + LIBRARY_BAY_LABEL.dy, 'on the plinth');
    assert.equal(sign(2).style.fontSize, LIBRARY_BAY_LABEL.fontSize);
    assert.equal(sign(2).plaque.visible, false, 'a name on the plinth has no plaque');
    await L._api(engine).nameBay(2, '');
    assert.equal(sign(2).text, '2');
    assert.equal(sign(2).y, B.outer[1] + LIBRARY_BAY_NUMBER.dy, 'back on the arch');
    assert.equal(sign(2).style.fontSize, LIBRARY_BAY_NUMBER.fontSize);
    assert.equal(sign(2).plaque.visible, true);
    assert.equal(sign(2).style.fill, LIBRARY_BAY_NUMBER.fill);
    L._reset();
  });

  it('with no backdrop: in the entity layer, under the furniture holders (12) and the avatars (50)', () => {
    const layer = new Display();
    const engine = { PIXI: fakePixi, entityLayer: layer, setData() {}, register: (t) => t, unregister() {}, query: () => null };
    L._reset();
    L.hallLibraryShown({ job: '692', group: 1, name: 'Zebra Club', background: null }, engine);
    const s = layer.children.find((c) => c.label === 'hall-library-bay-1-name');
    assert.equal(s.zIndex, BAY_LABEL_Z);
    assert.ok(BAY_LABEL_Z < 12);
    L._reset();
  });
});
