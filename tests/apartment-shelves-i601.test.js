/**
 * I601 (reports #1411, #1423): the wall shelves a Fen (Bog) apartment came with move in Decorate, as the exit door,
 * light switch and lanterns do (tests/apartment-fixtures-1715.test.js). What stands on a shelf goes with it, on undo
 * and Put it back too; a save without a moved shelf is exactly as before.
 *
 * Run: node --test tests/apartment-shelves-i601.test.js
 */
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';

import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';
import { buybackRoom } from '../public/js/home-buyback.js?v=27d68d17';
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
const { setBogApartment } = await import('../public/js/apartment.js?v=4f5422f5');
const { FIXTURE_TEXT, fixtureBoxes, fixtureLimits } = await import('../public/js/apartment-fixtures.js?v=a7728a7d');
const {
  BOG_APARTMENT,
  BOG_APARTMENT_STYLES,
  bogBuiltInShelves,
  bogPodFrameRow,
  bogStyleSpec,
  setActiveBogStyle,
} = await import('../public/js/bog-apartment.js?v=0be8c568');
const {
  fitBogApartmentFurniture,
  moveBogFixture,
  normalizeHomeDecorState,
  resetBogFixtures,
  setBogApartmentLayout,
  setBogExit,
  settleStacks,
  snapPlacement,
} = await import('../public/js/home-decor.js?v=befb6ceb');
const { homesFeature, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=3ba29e57');

after(() => {
  setBogApartment(false);
  setActiveBogStyle('twin');
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

const nodes = (node, out = []) => {
  if (!node) return out;
  out.push(node);
  for (const c of node.children || []) nodes(c, out);
  return out;
};
const byLabel = (root, label) => nodes(root).filter((n) => n.label === label);
const apt = (more = {}) => normalizeHomeDecorState({ place: 'apartment', starterKit: true, ...more });
const rt = (state) => normalizeHomeDecorState(JSON.parse(JSON.stringify(state)));

function homeEngine() {
  const registered = [];
  const data = {};
  const base = {
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    param: () => null,
    save() {},
    refreshHomeScene() {},
    setData: (k, v) => { data[k] = v; },
    toast() {},
    playSound() {},
    pushActivity() {},
    inv: {},
    pc: { level: 60, imagination: 1_000_000 },
    player: { x: BOG_APARTMENT.arriveX, y: BOG_APARTMENT.floorY },
    homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'firebog' }),
    homeOwned: () => true,
    register(t) { registered.push(t); return t; },
    unregister(t) { const i = registered.indexOf(t); if (i >= 0) registered.splice(i, 1); },
    spawnGarden(opts) { return { sprite: new Display(), state: { garden: opts.garden || {} } }; },
    query: () => null,
    streetSlot: () => ({}),
    homeTravel: () => Promise.resolve({ ok: true }),
    registered,
    data,
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

function ownerScene(apartment) {
  const eng = homeEngine();
  homesFeature.restore({
    apartmentAt: { street: FROUGHTFUL_VILLA_TSID, lot: 101, label: '101 Froughtful Villa Apartments', hall: 'Froughtful Villa Apartments' },
    apartment,
  }, eng);
  const built = homesFeature.homeScene('interior', eng);
  built.spawnTargets();
  built.enter();
  return { eng, built };
}


const T0 = { twin: 'bog-wall-shelf', stacked: 'bog-wall-shelf-upper', grand: 'bog-wall-shelf', loft: 'bog-wall-shelf', den: 'bog-wall-shelf' };
const shelfAt = (layout, state, id = T0[layout]) => bogBuiltInShelves(layout, state?.bogFixtures).find((s) => s.id === id);
const boxesNow = (layout, state) => fixtureBoxes(bogStyleSpec(layout, state.bogFixtures));
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** `layout` with a decoration, a lamp and a trophy on its shelf `id`. */
function stocked(layout, id = T0[layout]) {
  const d = apt({ bogLayout: layout });
  d.placed = [];
  const s = shelfAt(layout, d, id);
  ['furniture_tabledeco', 'furniture_tablelamp', 'trophy_gem'].forEach((cls, i) => {
    const at = snapPlacement(d, cls, { x: s.left + 40 + i * 55, y: s.top - 5, bogStyle: layout }, null, '');
    assert.equal(at.builtInShelf, true, `${layout}: ${cls} goes on the shelf`);
    d.placed.push({ id: i + 1, classTsid: cls, slot: at.slot, x: at.x, y: at.y, facingRight: true, z: i + 1, on: null, builtInShelf: true });
  });
  const chair = snapPlacement(d, 'furniture_chair', { x: s.left + 60, y: 9999, bogStyle: layout }, null, '');
  d.placed.push({ id: 9, classTsid: 'furniture_chair', slot: 'floor', x: chair.x, y: chair.y, facingRight: true, z: 9, on: null, plat: chair.plat });
  return rt(d);
}
const onShelf = (d) => d.placed.filter((p) => p.builtInShelf);
const spots = (d) => d.placed.map(({ id, x, y, on, builtInShelf }) => ({ id, x, y, on, builtInShelf }));

describe('I601 the built-in wall shelves move', () => {
  for (const layout of BOG_APARTMENT_STYLES) {
    it(`${layout}: anywhere on a wall it fits, clear of the other built-in things, kept, and what stands on it comes along`, () => {
      let moved = 0;
      for (const { id } of bogBuiltInShelves(layout)) {
        for (const pod of bogStyleSpec(layout).pods) {
          for (let x = pod.inner.x; x <= pod.inner.x + pod.inner.w; x += 37) {
            for (const y of [pod.inner.y + 20, pod.inner.y + 140, pod.floorY - 60]) {
              const d = stocked(layout, id);
              const was = shelfAt(layout, d, id);
              const before = onShelf(d).map((p) => ({ ...p }));
              const chair = JSON.stringify(d.placed.find((p) => p.id === 9));
              const r = moveBogFixture(d, layout, `shelf:${id}`, x, y);
              const what = `${layout} ${id} ${pod.id} ${x},${y}`;
              if (!r.ok) {
                assert.ok(r.msg, `${what}: says why`);
                assert.deepEqual(onShelf(d), before, `${what}: refused, nothing moves`);
                assert.equal('bogFixtures' in d, false);
                continue;
              }
              const s = shelfAt(layout, d, id);
              if (s.left !== was.left || s.top !== was.top) moved += 1;
              for (const p of onShelf(d)) {
                const b = before.find((q) => q.id === p.id);
                assert.deepEqual([p.x - b.x, p.y - b.y], [s.left - was.left, s.top - was.top], `${what}: comes along`);
                assert.equal(p.y, s.top);
              }
              assert.equal(JSON.stringify(d.placed.find((p) => p.id === 9)), chair, `${what}: nothing else moves`);
              const boxes = boxesNow(layout, d);
              const me = boxes.find((b) => b.key === `shelf:${id}`);
              for (const b of boxes) if (b !== me) assert.equal(overlap(me, b), false, `${what}: clear of ${b.key}`);
              for (const l of bogStyleSpec(layout).ladders) if (l.x > pod.inner.x && l.x < pod.inner.x + pod.inner.w) assert.ok(me.x >= l.x + 29 || me.x + me.w <= l.x - 29, `${what}: clear of the ladder`);
              const back = rt(d);
              assert.deepEqual(back.bogFixtures, d.bogFixtures, `${what}: a reload keeps it`);
              assert.equal(fitBogApartmentFurniture(back, layout), 0, `${what}: and the room fits as it is`);
              assert.deepEqual(spots(back), spots(d));
              // The rest of the layout is as drawn.
              const spec = bogStyleSpec(layout, d.bogFixtures);
              assert.deepEqual([spec.door, spec.wallSwitch, spec.lanterns], [bogStyleSpec(layout).door, bogStyleSpec(layout).wallSwitch, bogStyleSpec(layout).lanterns]);
              // Put back.
              const reset = resetBogFixtures(d, layout, `shelf:${id}`);
              assert.ok(reset.ok || reset.reason === 'same');
              assert.deepEqual(onShelf(d), before, `${what}: put back with everything on it`);
              assert.equal('bogFixtures' in d, false);
            }
          }
        }
      }
      assert.ok(moved > 20, `${layout}: ${moved} spots`);
    });

    it(`${layout}: with every way out and every door spot, moving one never moves another`, () => {
      const d = apt({ bogLayout: layout });
      d.placed = [];
      let seed = 7;
      const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
      for (let i = 0; i < 400; i += 1) {
        const before = new Map(boxesNow(layout, d).map((b) => [b.key, b]));
        const keys = [...before.keys()];
        const key = keys[rnd(keys.length)];
        const step = rnd(10);
        let r;
        if (step === 0) r = setBogExit(d, layout, ['door', 'ladder'][rnd(2)]);
        else if (step === 1) r = resetBogFixtures(d, layout, key);
        else r = moveBogFixture(d, layout, key, rnd(1440), rnd(700));
        const after = boxesNow(layout, d);
        const what = `${layout} step ${i} ${step} ${key} ${JSON.stringify(d.bogFixtures)}`;
        if (r.ok) {
          for (const b of after) {
            const was = before.get(b.key);
            // The switch steps aside for a door or shelf put in or back; the rest never do.
            if (was && b.key !== key && b.key !== 'switch') assert.deepEqual(b, was, `${what}: ${b.key} stays`);
          }
        }
        const solid = after.filter((b) => b.key === 'door' || b.key.startsWith('shelf:'));
        for (const a of solid) for (const b of after) if (a !== b && !b.key.startsWith('light:')) assert.equal(overlap(a, b), false, `${what}: ${a.key} on ${b.key}`);
        const again = rt(d);
        assert.deepEqual(again.bogFixtures, d.bogFixtures, `${what}: cleans to itself`);
      }
      resetBogFixtures(d, layout);
      assert.deepEqual(Object.keys(d.bogFixtures?.[layout] || {}).filter((k) => k !== 'exit'), [], `${layout}: Put all back puts everything back in an empty room`);
    });
  }

  it('an old save, with the switch, lanterns or door moved, is just as it was', () => {
    const old = { grand: { exit: 'ladder', door: { pod: 'upperRight', x: 956 }, switch: { pod: 'lowerLeft', x: 300, y: 450 }, lights: { lowerLeft: { pod: 'upperRight', x: 800 } } } };
    const d = apt({ bogLayout: 'grand', bogFixtures: old });
    assert.deepEqual(d.bogFixtures, old);
    assert.equal(bogStyleSpec('grand', d.bogFixtures).pods, bogStyleSpec('grand').pods, 'the shelf where it was drawn');
  });

  it('what rests on a piece on the shelf comes too, and a piece on the floor of the same room does not', () => {
    const d = stocked('loft');
    d.placed.push({ id: 20, classTsid: 'trophy_gem', slot: 'floor', x: d.placed[0].x, y: d.placed[0].y - 30, facingRight: true, z: 20, on: 1 });
    assert.equal(moveBogFixture(d, 'loft', 'shelf:bog-wall-shelf', 985, 300).ok, true);
    const s = shelfAt('loft', d);
    assert.equal(s.podId, 'right');
    assert.equal(d.placed.find((p) => p.id === 20).y, s.top - 30);
    assert.equal(d.placed.find((p) => p.id === 20).x, d.placed[0].x);
  });

  it('two shelves in one room: each keeps its own things, on a reload too', () => {
    const d = stocked('den', 'bog-wall-shelf-den');
    const up = moveBogFixture(d, 'den', 'shelf:bog-wall-shelf', 1000, 460);
    assert.equal(up.ok, true);
    const [a, b] = ['bog-wall-shelf', 'bog-wall-shelf-den'].map((id) => shelfAt('den', d, id));
    assert.deepEqual([a.podId, b.podId], ['downstairs', 'downstairs']);
    assert.deepEqual(onShelf(d).map((p) => p.y), [b.top, b.top, b.top]);
    const before = JSON.stringify(spots(d));
    assert.equal(fitBogApartmentFurniture(d, 'den'), 0);
    // The empty one moves alone, the full one with its things.
    moveBogFixture(d, 'den', 'shelf:bog-wall-shelf', 1010, 470);
    assert.equal(JSON.stringify(spots(d)), before);
    moveBogFixture(d, 'den', 'shelf:bog-wall-shelf-den', 760, 520);
    const now = shelfAt('den', d, 'bog-wall-shelf-den');
    assert.deepEqual(onShelf(rt(d)).map((p) => p.y), [now.top, now.top, now.top]);
  });

  it('a tall thing keeps the shelf low enough for it', () => {
    const d = stocked('den');
    d.placed[1].classTsid = 'library_furniture_lamp';
    const s = shelfAt('den', d);
    d.placed[1].y = s.top - 60; // as if raised: it reaches near the ceiling
    d.placed[1].on = 1;
    delete d.placed[1].builtInShelf;
    const before = JSON.stringify(spots(d));
    const r = moveBogFixture(d, 'den', 'shelf:bog-wall-shelf', 985, 60);
    assert.equal(r.reason, 'too_tall');
    assert.match(r.msg, /would not fit under the ceiling/);
    assert.equal(JSON.stringify(spots(d)), before);
    assert.equal(moveBogFixture(d, 'den', 'shelf:bog-wall-shelf', 985, 230).ok, true, 'lower is fine');
  });

  it('back where it was: refused while the door stands there, and all back sorts them out together', () => {
    const d = apt({ bogLayout: 'grand' });
    d.placed = [];
    assert.equal(moveBogFixture(d, 'grand', 'shelf:bog-wall-shelf', 420, 460).ok, true, 'to the lower room');
    assert.equal(moveBogFixture(d, 'grand', 'door', 770, 200).ok, true, 'the door at the far left of the top right room, where the shelf hung');
    assert.equal(bogStyleSpec('grand', d.bogFixtures).door.x, 770);
    const r = resetBogFixtures(d, 'grand', 'shelf:bog-wall-shelf');
    assert.equal(r.ok, false);
    assert.equal(r.msg, FIXTURE_TEXT.inTheWay('Exit Door'));
    assert.equal(bogStyleSpec('grand', d.bogFixtures).door.x, 770);
    assert.equal(resetBogFixtures(d, 'grand').ok, true);
    assert.equal('bogFixtures' in d, false);
  });

  it('the switch, a lantern and a door keep off a shelf where it is now; furniture lands on it there', () => {
    const d = apt({ bogLayout: 'loft' });
    d.placed = [];
    moveBogFixture(d, 'loft', 'shelf:bog-wall-shelf', 985, 330);
    for (const [key, y] of [['switch', 330], ['light:left', 200]]) {
      assert.equal(moveBogFixture(d, 'loft', key, 985, y).ok, true);
      const boxes = boxesNow('loft', d);
      assert.equal(overlap(boxes.find((b) => b.key === key), boxes.find((b) => b.key === 'shelf:bog-wall-shelf')), false, key);
    }
    assert.equal(setBogExit(d, 'loft', 'door').ok, true);
    const boxes = boxesNow('loft', d);
    assert.equal(overlap(boxes.find((b) => b.key === 'door'), boxes.find((b) => b.key === 'shelf:bog-wall-shelf')), false, 'the door goes beside it');
    const s = shelfAt('loft', d);
    const at = snapPlacement(d, 'furniture_tabledeco', { x: (s.left + s.right) / 2, y: s.top - 8, bogStyle: 'loft' }, null, '');
    assert.deepEqual([at.y, at.builtInShelf], [s.top, true]);
    const old = shelfAt('loft', null);
    assert.notEqual(snapPlacement(d, 'furniture_tabledeco', { x: (old.left + old.right) / 2, y: old.top - 8, bogStyle: 'loft' }, null, '').builtInShelf, true, 'nothing to stand on where it was');
  });

  it('other layouts keep their own shelves, and changing layouts and back shows this one again', () => {
    const d = stocked('loft');
    moveBogFixture(d, 'loft', 'shelf:bog-wall-shelf', 985, 330);
    const kept = JSON.stringify(d.bogFixtures);
    const count = d.placed.length;
    for (const layout of ['twin', 'den', 'stacked', 'grand', 'loft']) {
      setBogApartmentLayout(d, layout);
      assert.equal(JSON.stringify(d.bogFixtures), kept);
      assert.equal(d.placed.length, count, 'nothing lost');
      const spec = bogStyleSpec(layout, d.bogFixtures);
      for (const p of d.placed) {
        const s = p.builtInShelf && bogBuiltInShelves(layout, d.bogFixtures).find((q) => q.top === p.y && p.x >= q.left && p.x <= q.right);
        assert.ok(!p.builtInShelf || s, `${layout}: on a shelf that is there`);
        assert.ok(p.builtInShelf || spec.pods.some((pod) => Math.abs(pod.floorY - spec.y0 - p.y) < 80), `${layout}: or on a floor`);
      }
    }
    assert.equal(bogStyleSpec('loft', d.bogFixtures).pods.find((p) => p.id === 'right').decor.some((q) => q.label === 'bog-wall-shelf'), true);
  });

  it('nonsense is dropped, and a spot out of bounds goes to the nearest one inside', () => {
    for (const bad of [5, [], null, { nope: { pod: 'right', x: 900, y: 300 } }, { 'bog-wall-shelf': { pod: 'attic', x: 1, y: 1 } }, { 'bog-wall-shelf': { pod: 'right', x: 900 } }, { 'bog-wall-shelf': { pod: 'right', x: '900', y: 300 } }, { __proto__: { 'bog-wall-shelf': { pod: 'right', x: 900, y: 300 } } }, { 'bog-wall-shelf': { pod: 'left', x: 300, y: 250 } }]) {
      assert.equal('bogFixtures' in apt({ bogLayout: 'twin', bogFixtures: { twin: { shelves: bad } } }), false, JSON.stringify(bad));
    }
    const d = apt({ bogLayout: 'twin', bogFixtures: { twin: { shelves: { 'bog-wall-shelf': { pod: 'right', x: 1e9, y: -1e9 } } } } });
    assert.deepEqual(d.bogFixtures.twin.shelves['bog-wall-shelf'].pod, 'right');
    assert.ok(d.bogFixtures.twin.shelves['bog-wall-shelf'].x < 1264);
  });

  it('a stack on a moved shelf stays there, whatever stands before the wall under it', () => {
    const d = apt({ bogLayout: 'loft' });
    d.placed = [];
    moveBogFixture(d, 'loft', 'shelf:bog-wall-shelf', 985, 416);
    const s = shelfAt('loft', d);
    const at = snapPlacement(d, 'furniture_cabinet', { x: s.left + 100, y: 9999, bogStyle: 'loft' }, null, '');
    if (at) d.placed.push({ id: 1, classTsid: 'furniture_cabinet', slot: 'floor', x: at.x, y: at.y, facingRight: true, z: 1, on: null });
    const rows = [{ id: 'a', classTsid: 'apple', count: 1, x: s.worldLeft + 100, y: s.worldTop }];
    const spec = bogStyleSpec('loft');
    assert.equal(settleStacks(d, rows, spec.x0, spec.y0), 0);
    assert.deepEqual([rows[0].y, rows[0].on], [s.worldTop, undefined]);
  });

  it('player words have no em or en dashes and no "we"', () => {
    assert.equal(/[—–]|\bwe\b/i.test(JSON.stringify([FIXTURE_TEXT, FIXTURE_TEXT.tooTall('Lamp')])), false);
  });
});

describe('I601 the room itself', () => {
  it('Decorate: the furniture, the stacks and the shelf go together; undo and redo take all of it, and a later thing too', () => {
    const d = stocked('den');
    const s = shelfAt('den', d);
    const { eng } = ownerScene({ ...JSON.parse(JSON.stringify(d)) });
    const saved = () => homesFeature.save(eng).apartment;
    const rowsNow = () => saved().placed.filter((p) => p.builtInShelf).map((p) => [p.id, p.x, p.y]);
    const before = rowsNow();
    assert.equal(before.length, 3);
    homesFeature._setMode(eng, 'decorate');
    const r = homesFeature.moveBuiltin('shelf:bog-wall-shelf', 985, 200, eng);
    assert.equal(r.ok, true);
    const to = bogBuiltInShelves('den', saved().bogFixtures).find((q) => q.id === s.id);
    const after = rowsNow();
    assert.deepEqual(after, before.map(([id, x, y]) => [id, x + to.left - s.left, y + to.top - s.top]));
    // One set on it after the move goes back with it too: nothing is left in the air.
    const live = homesFeature._state().decor;
    live.placed.push({ id: 50, classTsid: 'furniture_tabledeco', slot: 'floor', x: to.left + 10, y: to.top, facingRight: true, z: 50, on: null, builtInShelf: true });
    assert.equal(homesFeature.homeArrange('undo', eng).ok, true);
    assert.equal('bogFixtures' in saved(), false);
    assert.deepEqual(rowsNow(), [...before, [50, s.left + 10, s.top]]);
    assert.equal(homesFeature.homeArrange('redo', eng).ok, true);
    assert.deepEqual(rowsNow(), [...after, [50, to.left + 10, to.top]]);
    homesFeature._setMode(eng, null);
  });

  it('is drawn, stood on and seen by a visitor where it is now', () => {
    const d = stocked('loft');
    moveBogFixture(d, 'loft', 'shelf:bog-wall-shelf', 985, 330);
    const s = shelfAt('loft', d);
    const check = (background) => {
      const plat = background.platformsScreen.filter((p) => String(p.id).startsWith('bog-shelf-'));
      assert.deepEqual(plat.map((p) => [p.x1, p.y1, p.x2]), [[s.worldLeft, s.worldTop, s.worldRight]]);
      const art = byLabel(background, 'bog-wall-shelf');
      assert.deepEqual(art.map((n) => n.x), [985]);
    };
    check(ownerScene(JSON.parse(JSON.stringify(d))).built.background);
    const v = visitorHomeScene(homeEngine(), {
      owner: { id: 42, name: 'BogHost' },
      apartment: { street: FROUGHTFUL_VILLA_TSID, lot: 101 },
      homes: { apartment: JSON.parse(JSON.stringify(d)) },
    }, 'apartment');
    check(v.background);
  });

  it('a home sold and bought back keeps it', () => {
    const d = apt({ bogLayout: 'loft' });
    moveBogFixture(d, 'loft', 'shelf:bog-wall-shelf', 985, 330);
    assert.deepEqual(buybackRoom(d).bogFixtures, d.bogFixtures);
  });
});

describe('I601 the site', () => {
  const skip = skipWithoutSite || phpSkip();
  const file = join(SITE_DIR, 'src/ApartmentFixtures.php');
  const clean = (value) => JSON.parse(execFileSync(PHP, ['-r', `require ${JSON.stringify(file)}; echo json_encode(Groddle\\Minn\\ApartmentFixtures::clean(json_decode(stream_get_contents(STDIN))));`], { input: JSON.stringify(value), encoding: 'utf8' }));
  // The limits the site shipped with in v0.120.0: a save it took must still pass.
  const BEFORE = {
    twin: { left: { door: [437, 461] }, right: { door: [729, 1098] } },
    stacked: { lower: { door: [299, 583] } },
    grand: { lowerLeft: { door: [286, 551] }, upperRight: { door: [956, 1145] } },
    loft: { left: { door: [362, 611] }, right: { door: [829, 1143] } },
    den: { mainLeft: { door: [288, 613] }, mainRight: { door: [1095, 1145] }, downstairs: { door: [875, 1145] } },
  };

  it('keeps a shelf\'s spot as the game does, clamps one out of bounds, drops one it does not know', { skip }, () => {
    for (const layout of BOG_APARTMENT_STYLES) {
      for (const pod of bogStyleSpec(layout).pods) {
        const d = apt({ bogLayout: layout });
        d.placed = [];
        if (!moveBogFixture(d, layout, `shelf:${T0[layout]}`, pod.inner.x + pod.inner.w / 2, pod.floorY - 120).ok || !d.bogFixtures) continue;
        assert.deepEqual(clean(d.bogFixtures), d.bogFixtures, `${layout} ${pod.id}`);
      }
    }
    assert.deepEqual(clean({ twin: { shelves: { 'bog-wall-shelf': { pod: 'right', x: 99999, y: -5, sell: 1 }, extra: { pod: 'right', x: 900, y: 300 } } } }), { twin: { shelves: { 'bog-wall-shelf': { pod: 'right', x: 1148, y: 246 } } } });
    for (const shelves of [5, [], 'x', { 'bog-wall-shelf': { pod: 'left', x: 300, y: 250 } }, { 'bog-wall-shelf': { pod: 'right', x: 900 } }]) assert.equal(clean({ twin: { shelves } }), null);
  });

  it('every spot it took before still passes unchanged', { skip }, () => {
    for (const [layout, pods] of Object.entries(BEFORE)) {
      for (const [pod, { door }] of Object.entries(pods)) {
        for (const x of door) {
          const row = { [layout]: { exit: 'door', door: { pod, x } } };
          assert.deepEqual(clean(row), row);
          assert.equal(bogStyleSpec(layout, row).door.x, x, `${layout} ${pod} ${x}: and the game draws it there`);
        }
        const now = fixtureLimits(bogStyleSpec(layout), bogPodFrameRow).pods[pod].door;
        assert.ok(now[0] <= door[0] && now[1] >= door[1]);
      }
    }
  });
});
