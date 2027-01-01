/**
 * #1715 (ideas I726, I517, I580): the built-in things of a Fen (Bog) apartment, set by its owner: a door or a
 * ladder out on any layout, and the exit door, light switch and stock lanterns moved in Decorate
 * (js/apartment-fixtures.js). The rules that matter most: a save without them is exactly as before, nothing of
 * the player's ever moves for them, and wherever they are the way out is reached from the floor you arrive on.
 *
 * Run: node --test tests/apartment-fixtures-1715.test.js
 */
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';
import { buybackRoom, normalizeBuyback } from '../public/js/home-buyback.js?v=96013a9e';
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

const { FROUGHTFUL_VILLA_TSID } = await import('../public/js/bog-apartments.js?v=1f5b2a60');
const { setBogApartment } = await import('../public/js/apartment.js?v=fc07f816');
const { FIXTURE_TEXT, doorSpots, dropFixture, exitOf, fixtureBoxes, fixtureLimits, fixtureSpec } = await import('../public/js/apartment-fixtures.js?v=a7728a7d');
const {
  BOG_APARTMENT,
  BOG_APARTMENT_STYLES,
  bogAllPodBounds,
  bogLanternsIn,
  bogPodFrameRow,
  bogStyleSpec,
  setActiveBogStyle,
} = await import('../public/js/bog-apartment.js?v=fcbbc9a2');
const {
  bogDoorBlocker,
  fitBogApartmentFurniture,
  moveBogFixture,
  normalizeHomeDecorState,
  resetBogFixtures,
  setBogApartmentLayout,
  setBogExit,
  snapPlacement,
} = await import('../public/js/home-decor.js?v=08d31b27');
const { homesFeature, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=52730219');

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

const own = (layout) => exitOf(bogStyleSpec(layout), null);
const other = (layout) => (own(layout) === 'door' ? 'ladder' : 'door');
const placedNow = (d) => JSON.stringify(d.placed.map(({ id, x, y, slot, on, plat }) => ({ id, x, y, slot, on, plat })));
const box = (layout, state, key) => fixtureBoxes(bogStyleSpec(layout, state.bogFixtures)).find((b) => b.key === key);

/** A room with furniture set along every pod's floor, walls and ceilings of `layout`, as the page would set it down. */
function furnished(layout, step = 170) {
  const d = apt({ bogLayout: layout });
  d.placed = [];
  let id = 1;
  let start = 0;
  for (const pod of bogAllPodBounds(layout)) {
    start += 3;
    for (let x = pod.left + 60, i = 0; x < pod.right - 40; x += step, i += 1) {
      const cls = ['furniture_chair', 'furniture_floorlamp', 'furniture_rug', 'furniture_walldeco', 'furniture_ceilinglamp', 'furniture_bookcase'][(i + start) % 6];
      const s = snapPlacement(d, cls, { x, y: cls === 'furniture_ceilinglamp' ? pod.ceilingY + 30 : pod.floorY - 40, bogStyle: layout }, null, '');
      if (s) d.placed.push({ id: id++, classTsid: cls, slot: s.slot, x: s.x, y: s.y, facingRight: true, z: id, on: s.on ?? null, ...(s.plat ? { plat: s.plat } : {}) });
    }
  }
  const out = rt(d);
  assert.deepEqual([...new Set(out.placed.map((p) => p.slot))].sort(), ['ceiling', 'floor', 'rug', 'wall'], `${layout}: furniture of every kind went down`);
  return out;
}

describe('#1715 a save from before is untouched', () => {
  for (const layout of BOG_APARTMENT_STYLES) {
    it(`${layout}: no field, no change`, () => {
      const plain = bogStyleSpec(layout);
      for (const none of [null, undefined, {}, { [layout]: null }, { [layout]: 'x' }, { other: { exit: 'ladder' } }]) assert.equal(bogStyleSpec(layout, none), plain, 'the very same layout');
      const d = rt(apt({ bogLayout: layout }));
      assert.equal('bogFixtures' in d, false, 'nothing added to the save');
      assert.deepEqual(bogAllPodBounds(layout, d.bogFixtures), bogAllPodBounds(layout));
    });
  }

  it('nonsense falls back to the spots as drawn', () => {
    for (const layout of BOG_APARTMENT_STYLES) {
      for (const bad of [
        7, 'ladder', [], { exit: 'window' }, { exit: 1 }, { door: { pod: 'attic', x: 500 } }, { door: { pod: 'left' } }, { door: { pod: '__proto__', x: 1 } },
        { switch: { pod: 'right', x: '900', y: 400 } }, { switch: { pod: 'right', x: NaN, y: 400 } }, { lights: { nope: { pod: 'left', x: 300 } } }, { lights: [1] }, { lights: { right: null } },
      ]) {
        const d = apt({ bogLayout: layout, bogFixtures: { [layout]: bad, attic: { exit: 'ladder' }, constructor: { exit: 'ladder' } } });
        assert.equal('bogFixtures' in d, false, `${layout} ${JSON.stringify(bad)}`);
      }
      assert.equal('bogFixtures' in apt({ bogLayout: layout, bogFixtures: 'x' }), false);
    }
  });

  it('a place out of bounds goes to the nearest one inside, and a cleaned save cleans to itself', () => {
    for (const layout of BOG_APARTMENT_STYLES) {
      const spec = bogStyleSpec(layout);
      for (const pod of spec.pods) {
        for (const x of [-1e9, 0, 455, 700, 1240, 1e9]) {
          for (const y of [-1e9, 300, 1e9]) {
            const lights = Object.fromEntries(spec.lanterns.map((l) => [l.id, { pod: pod.id, x }]));
            const d = apt({ bogLayout: layout, bogFixtures: { [layout]: { exit: 'door', door: { pod: pod.id, x }, switch: { pod: pod.id, x, y }, lights } } });
            assert.deepEqual(rt(d).bogFixtures, d.bogFixtures, `${layout} ${pod.id} ${x}`);
            const limits = fixtureLimits(spec, bogPodFrameRow).pods;
            const mine = d.bogFixtures?.[layout] || {};
            for (const [kind, at] of [['door', mine.door], ['switch', mine.switch], ...Object.values(mine.lights || {}).map((l) => ['light', l])]) {
              if (at) assert.ok(at.x >= limits[at.pod][kind][0] && at.x <= limits[at.pod][kind][1], `${layout} ${kind} ${JSON.stringify(at)}`);
            }
          }
        }
      }
    }
  });
});

describe('#1715 door or ladder, on every layout', () => {
  for (const layout of BOG_APARTMENT_STYLES) {
    it(`${layout}: ${own(layout)} to ${other(layout)} and back`, () => {
      const d = rt(apt({ bogLayout: layout }));
      assert.equal(setBogExit(d, layout, own(layout)).reason, 'same');
      assert.equal(setBogExit(d, layout, other(layout)).ok, true);
      const now = rt(d);
      assert.equal(now.bogFixtures[layout].exit, other(layout), 'kept');
      const spec = bogStyleSpec(layout, now.bogFixtures);
      assert.equal(Boolean(spec.door.ceilingExit), other(layout) === 'ladder');
      // What the walls, floors and the rest of the save are measured from never changes.
      for (const key of ['x0', 'y0', 'floorY', 'floors', 'pods', 'cellarLadderX']) assert.equal(spec[key], bogStyleSpec(layout)[key], key);
      assert.equal(setBogExit(now, layout, own(layout)).ok, true);
      assert.equal('bogFixtures' in now, false, 'back to the layout as drawn');
    });

    it(`${layout}: you arrive on a floor, beside the way out, and can use it`, () => {
      const spots = [null, { exit: 'ladder' }, { exit: 'door' }, ...doorSpots(bogStyleSpec(layout), null, bogPodFrameRow).map((door) => ({ exit: 'door', door }))];
      for (const saved of spots) {
        const spec = bogStyleSpec(layout, saved && { [layout]: saved });
        const y = spec.arriveY ?? spec.floorY;
        const what = `${layout} ${JSON.stringify(saved)}`;
        const floor = spec.floors.find((f) => f.x1 <= spec.arriveX && f.x2 >= spec.arriveX && f.y1 === y && f.y2 === y);
        assert.ok(floor, `${what}: a floor under you`);
        for (const w of spec.walls || []) assert.ok(Math.abs(w.x - spec.arriveX) > 20 || w.y > y || w.y + w.h < y - 100, `${what}: not in a wall`);
        if (spec.door.ceilingExit) {
          const ladder = spec.ladders.find((l) => l.x === spec.door.x);
          assert.ok(ladder && ladder.yBot >= y && ladder.yTop - spec.door.y <= 101, `${what}: the ladder goes from the floor to the hatch`);
          assert.ok(floor.x1 <= ladder.x && floor.x2 >= ladder.x, `${what}: the ladder's foot is on your floor`);
          for (const c of spec.ceilings) assert.ok(c.x2 <= ladder.x - 40 || c.x1 >= ladder.x + 40 || Math.max(c.y1, c.y2) < spec.door.y - 60 || c.y1 > y, `${what}: open over the ladder`);
          const tops = ladder.segments.map((s) => [s.y - s.h, s.y]).sort((a, b) => a[0] - b[0]);
          for (let i = 1; i < tops.length; i += 1) assert.ok(tops[i][0] <= tops[i - 1][1], `${what}: no gap in the ladder`);
        } else {
          assert.equal(spec.arriveX, spec.door.x, `${what}: in front of the door`);
          assert.ok(floor.x1 <= spec.door.x - 40 && floor.x2 >= spec.door.x + 40);
          for (const l of spec.ladders) assert.ok(y < l.yTop - 4 || y > l.yBot || Math.abs(l.x - spec.door.x) >= spec.door.w / 2 + 29, `${what}: clear of the ladder`);
        }
      }
    });
  }

  it('with no clear spot for a door, the ladder stays and nothing moves', () => {
    const d = furnished('loft', 60);
    const before = placedNow(d);
    const r = setBogExit(d, 'loft', 'door');
    if (!r.ok) assert.equal('bogFixtures' in d, false);
    assert.equal(placedNow(d), before);
    assert.equal(placedNow(rt(d)), before);
  });

  it('is refused in a room that is not a Bog apartment', () => {
    assert.equal(setBogExit(normalizeHomeDecorState({ place: 'house' }), 'den', 'ladder').ok, false);
    assert.equal(setBogExit(apt(), 'attic', 'ladder').ok, false);
    assert.equal(setBogExit(apt(), 'den', 'window').ok, false);
  });
});

describe('#1715 nothing of the player\'s ever moves', () => {
  for (const layout of BOG_APARTMENT_STYLES) {
    it(`${layout}: every door spot taken, every exit change, reloaded`, () => {
      const d = furnished(layout);
      const before = placedNow(d);
      let moved = 0;
      let refused = 0;
      const check = (what) => {
        assert.equal(placedNow(d), before, what);
        const back = rt(d);
        assert.equal(fitBogApartmentFurniture(back, layout), 0, `${what}: the room fits as it is`);
        assert.equal(placedNow(back), before, `${what}, after a reload`);
      };
      for (const exit of [other(layout), own(layout), other(layout), 'door']) {
        setBogExit(d, layout, exit);
        check(`${layout} ${exit}`);
      }
      const spec = bogStyleSpec(layout);
      for (const pod of spec.pods) {
        for (let x = pod.inner.x; x <= pod.inner.x + pod.inner.w; x += 23) {
          const r = moveBogFixture(d, layout, 'door', x, pod.floorY - 80);
          if (r.ok) moved += 1;
          else {
            refused += 1;
            assert.ok(r.msg, 'a refusal says why');
          }
          check(`${layout} door ${pod.id} ${x}`);
        }
      }
      if (exitOf(spec, d.bogFixtures?.[layout]) === 'door') assert.ok(moved + refused > 0);
      resetBogFixtures(d, layout);
      check(`${layout} reset`);
    });
  }

  it('a door is refused where a piece stands, by name, and goes in once it is moved', () => {
    const d = apt({ bogLayout: 'twin' });
    const s = snapPlacement(d, 'furniture_bookcase', { x: 1000 - 400, y: 560, bogStyle: 'twin' }, null, '');
    d.placed = [{ id: 1, classTsid: 'furniture_bookcase', slot: 'floor', x: 800 - 400, y: s.y, facingRight: true, z: 1, on: null }];
    fitBogApartmentFurniture(d, 'twin');
    assert.equal(fitBogApartmentFurniture(d, 'twin'), 0);
    const r = moveBogFixture(d, 'twin', 'door', 800, 400);
    assert.equal(r.ok, false);
    assert.equal(r.id, 1);
    assert.match(r.msg, /is in the way/);
    assert.equal('bogFixtures' in d, false);
    d.placed = [];
    assert.equal(moveBogFixture(d, 'twin', 'door', 800, 400).ok, true);
    assert.deepEqual(d.bogFixtures, { twin: { door: { pod: 'right', x: 800 } } });
  });

  it('furniture set down later keeps clear of the door where it is now', () => {
    const d = apt({ bogLayout: 'den' });
    d.placed = [];
    assert.equal(moveBogFixture(d, 'den', 'door', 1000, 560).ok, true, 'down in the den');
    const s = snapPlacement(d, 'furniture_chair', { x: 1000 + 105, y: 900, bogStyle: 'den' }, null, '');
    d.placed = [{ id: 1, classTsid: 'furniture_chair', slot: 'floor', x: s.x, y: s.y, facingRight: true, z: 1, on: null }];
    assert.equal(bogDoorBlocker(d, 'den', bogStyleSpec('den', d.bogFixtures).door), null);
    // And the old spot upstairs is free to use.
    const up = snapPlacement(d, 'furniture_chair', { x: 300 + 105, y: 590, bogStyle: 'den' }, null, '');
    assert.equal(up.x, 405);
  });

  it('each layout keeps its own; changing layouts and back shows them again', () => {
    const d = apt({ bogLayout: 'den' });
    setBogExit(d, 'den', 'ladder');
    moveBogFixture(d, 'den', 'switch', 900, 200);
    const kept = JSON.stringify(d.bogFixtures);
    setBogApartmentLayout(d, 'twin');
    assert.equal(JSON.stringify(d.bogFixtures), kept);
    assert.equal(bogStyleSpec('twin', d.bogFixtures), bogStyleSpec('twin'));
    setBogApartmentLayout(d, 'den');
    assert.equal(bogStyleSpec('den', rt(d).bogFixtures).door.ceilingExit, true);
  });
});

describe('#1715 the switch and the lanterns', () => {
  it('the switch goes on any pod\'s wall, clear of the door and ladder, and steps aside for a door', () => {
    for (const layout of BOG_APARTMENT_STYLES) {
      for (const pod of bogStyleSpec(layout).pods) {
        for (let x = pod.inner.x; x < pod.inner.x + pod.inner.w; x += 31) {
          const d = apt({ bogLayout: layout });
          const r = moveBogFixture(d, layout, 'switch', x, pod.floorY - 120);
          assert.equal(r.ok, true, `${layout} ${pod.id} ${x}`);
          const b = box(layout, d, 'switch');
          for (const l of bogStyleSpec(layout).ladders) if (b.y < l.yBot && b.y + b.h > l.yTop) assert.ok(b.x >= l.x + 29 || b.x + b.w <= l.x - 29, `${layout}: clear of the ladder`);
          const door = box(layout, d, 'door');
          if (door) assert.ok(b.x >= door.x + door.w || b.x + b.w <= door.x || b.y >= door.y + door.h || b.y + b.h <= door.y, `${layout}: clear of the door`);
        }
      }
    }
    const d = apt({ bogLayout: 'twin' });
    d.placed = [];
    assert.equal(moveBogFixture(d, 'twin', 'door', 1050, 400).ok, true, 'over the stock switch\'s spot');
    const b = box('twin', d, 'switch');
    const door = box('twin', d, 'door');
    assert.ok(b.x >= door.x + door.w || b.x + b.w <= door.x);
    resetBogFixtures(d, 'twin', 'door');
    assert.equal(bogStyleSpec('twin', d.bogFixtures).wallSwitch, bogStyleSpec('twin').wallSwitch, 'and goes back with it');
  });

  it('a lantern hangs from a ceiling, as far down as it did, and goes with its new room\'s light toggle', () => {
    const d = apt({ bogLayout: 'den' });
    assert.equal(moveBogFixture(d, 'den', 'light:downstairs', 420, 90).ok, true);
    const spec = bogStyleSpec('den', rt(d).bogFixtures);
    const lamp = spec.lanterns.find((l) => l.id === 'downstairs');
    assert.deepEqual([lamp.x, lamp.y, lamp.bulbY, lamp.podId], [420, 79, 102, 'mainLeft']);
    assert.deepEqual(bogLanternsIn(d, 'den', 'mainLeft'), ['mainLeft', 'downstairs']);
    assert.deepEqual(bogLanternsIn(d, 'den', 'downstairs'), []);
    // Not onto the other lantern.
    moveBogFixture(d, 'den', 'light:downstairs', 612, 90);
    const [a, b] = ['mainLeft', 'downstairs'].map((id) => box('den', d, `light:${id}`));
    assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x);
  });

  it('#1896: the lantern by the door in Grand and the Den moves and switches as the others do', () => {
    for (const [layout, id] of [['grand', 'upperRight'], ['den', 'mainRight']]) {
      const d = apt({ bogLayout: layout });
      assert.ok(box(layout, d, `light:${id}`), `${layout}: something to take hold of`);
      assert.equal(moveBogFixture(d, layout, `light:${id}`, 850, 90).ok, true);
      const lamp = bogStyleSpec(layout, rt(d).bogFixtures).lanterns.find((l) => l.id === id);
      const own = bogStyleSpec(layout).lanterns.find((l) => l.id === id);
      assert.deepEqual([lamp.x, lamp.bulbY - lamp.y], [850, own.bulbY - own.y], `${layout}: hung there, and there after a reload`);
      assert.equal(resetBogFixtures(d, layout, `light:${id}`).ok, true);
      // The other lantern, dragged into this pod, is never set down on it.
      const other = layout === 'den' ? 'downstairs' : 'lowerLeft';
      moveBogFixture(d, layout, `light:${other}`, own.x, 90);
      const [a, b] = [id, other].map((k) => box(layout, d, `light:${k}`));
      assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x, `${layout}: ${a.x} and ${b.x}`);
    }
  });

  it('there is nothing else to take hold of, and an unknown key does nothing', () => {
    const d = apt({ bogLayout: 'grand' });
    assert.deepEqual(fixtureBoxes(bogStyleSpec('grand')).map((b) => b.key).sort(), ['door', 'light:lowerLeft', 'light:upperRight', 'shelf:bog-wall-shelf', 'switch']);
    for (const key of ['light:x', 'ladder', '', 'light:__proto__']) assert.equal(moveBogFixture(d, 'grand', key, 300, 400).ok, false, key);
    assert.equal(dropFixture(bogStyleSpec('loft'), null, 'door', 900, 400, bogPodFrameRow), null, 'no door while the ladder is the way out');
    assert.equal('bogFixtures' in d, false);
  });

  it('back where they started: one, or all, the way out chosen kept', () => {
    const d = apt({ bogLayout: 'den' });
    d.placed = [];
    setBogExit(d, 'den', 'ladder');
    moveBogFixture(d, 'den', 'switch', 900, 200);
    moveBogFixture(d, 'den', 'light:mainLeft', 300, 90);
    assert.equal(resetBogFixtures(d, 'den', 'light:mainLeft').ok, true);
    assert.deepEqual(Object.keys(d.bogFixtures.den).sort(), ['exit', 'switch']);
    assert.equal(resetBogFixtures(d, 'den').ok, true);
    assert.deepEqual(d.bogFixtures, { den: { exit: 'ladder' } });
    assert.equal(resetBogFixtures(d, 'den').reason, 'same');
  });

  it('player words have no em or en dashes and no "we"', () => {
    const words = JSON.stringify({ ...FIXTURE_TEXT, a: FIXTURE_TEXT.inTheWay('Bookcase') });
    assert.equal(/[—–]|\bwe\b/i.test(words), false);
  });
});

describe('#1715 the room itself', () => {
  const visit = (apartment) => visitorHomeScene(homeEngine(), {
    owner: { id: 42, name: 'BogHost' },
    apartment: { street: FROUGHTFUL_VILLA_TSID, lot: 101 },
    homes: { apartment: { place: 'apartment', starterKit: true, ...apartment } },
  }, 'apartment');

  it('the owner arrives by the way out as set, wakes there, and stays put through a rebuild', () => {
    const { built } = ownerScene({ place: 'apartment', bogLayout: 'den', starterKit: true, bogFixtures: { den: { door: { pod: 'downstairs', x: 1000 } } } });
    assert.equal(built.spawnFor({}), 1000);
    assert.equal(built.spawnYFor(1000, {}), 616);
    assert.equal(built.spawnYFor(500, { arrive: 'exact', spawnX: 500 }), undefined);
    assert.equal(built.groundY, bogStyleSpec('den').floorY, 'the room itself measures as before');
    assert.equal(ownerScene({ place: 'apartment', bogLayout: 'den', starterKit: true }).built.spawnYFor(300, {}), undefined);
  });

  it('a visitor sees and arrives by the same', () => {
    const v = visit({ bogLayout: 'den', bogFixtures: { den: { exit: 'ladder' } } });
    assert.equal(v.spawnX, 1165);
    assert.equal(v.spawnYFor(v.spawnX), 310);
    const down = visit({ bogLayout: 'den', bogFixtures: { den: { door: { pod: 'downstairs', x: 1000 } } } });
    assert.deepEqual([down.spawnX, down.spawnYFor(1000)], [1000, 616]);
    const old = visit({ bogLayout: 'den' });
    assert.deepEqual([old.spawnX, old.spawnYFor(old.spawnX)], [300, undefined]);
  });

  it('Decorate: change the way out, move a thing, undo and redo; nothing enters the furniture or the pack', () => {
    const { eng } = ownerScene({ place: 'apartment', bogLayout: 'den', starterKit: true });
    const saved = () => homesFeature.save(eng).apartment;
    const placed = JSON.stringify(saved().placed);
    const storage = JSON.stringify(homesFeature.save(eng).decor?.storage);
    assert.equal(homesFeature.setBogExit('ladder', eng).ok, true);
    assert.deepEqual(saved().bogFixtures, { den: { exit: 'ladder' } });
    assert.equal(homesFeature.setBogExit('door', eng).ok, true);
    assert.equal(homesFeature.moveBuiltin('switch', 900, 200, eng).ok, true);
    assert.equal(saved().bogFixtures.den.switch.pod, 'mainRight');
    assert.equal(JSON.stringify(saved().placed), placed);
    assert.equal(JSON.stringify(homesFeature.save(eng).decor?.storage), storage);
    assert.deepEqual(eng.inv, {});
    // One undo each, newest first.
    homesFeature._setMode(eng, 'decorate');
    assert.equal(homesFeature.homeArrange('undo', eng).ok, true);
    assert.equal('bogFixtures' in saved(), false);
    assert.equal(homesFeature.homeArrange('undo', eng).ok, true);
    assert.deepEqual(saved().bogFixtures, { den: { exit: 'ladder' } });
    assert.equal(homesFeature.homeArrange('redo', eng).ok, true);
    assert.equal('bogFixtures' in saved(), false);
    homesFeature._setMode(eng, null);
  });
});

describe('#1715 the site keeps the same limits', () => {
  const file = join(SITE_DIR, 'src/ApartmentFixtures.php');
  const skip = skipWithoutSite || phpSkip() || (existsSync(file) ? false : 'the site has no ApartmentFixtures yet');
  const php = (code, input) => JSON.parse(execFileSync(PHP, ['-r', `require ${JSON.stringify(file)}; use Groddle\\Minn\\ApartmentFixtures as F; $in = stream_get_contents(STDIN); ${code}`], { input, encoding: 'utf8' }));
  const save = (bogFixtures) => JSON.stringify({ a: {}, b: [], n: 1.5, systems: { features: { homes: { apartment: { place: 'apartment', placed: [{ id: 1, x: 2 }], empty: {}, bogFixtures } } } } });
  const clean = (value) => JSON.parse(php("echo json_encode(F::cleanSave(['playerState' => $in, 'z' => 'q']));", save(value)).playerState);

  it('its table is the game\'s', { skip }, () => {
    const table = Object.fromEntries(BOG_APARTMENT_STYLES.map((id) => [id, fixtureLimits(bogStyleSpec(id), bogPodFrameRow)]));
    assert.deepEqual(php('echo json_encode(F::LAYOUTS);', ''), table);
  });

  it('passes every place the game keeps, and clamps or drops the rest', { skip }, () => {
    for (const layout of BOG_APARTMENT_STYLES) {
      const spec = bogStyleSpec(layout);
      for (const pod of spec.pods) {
        const lights = Object.fromEntries(spec.lanterns.map((l) => [l.id, { pod: pod.id, x: 700 }]));
        const d = apt({ bogLayout: layout, bogFixtures: { [layout]: { exit: other(layout), door: { pod: pod.id, x: 600 }, switch: { pod: pod.id, x: 600, y: 300 }, lights } } });
        assert.deepEqual(clean(d.bogFixtures).systems.features.homes.apartment.bogFixtures, d.bogFixtures);
      }
    }
    const room = clean({
      den: { exit: 'trapdoor', door: { pod: 'downstairs', x: 99999, sell: 5 }, switch: { pod: 'attic', x: 1, y: 1 }, lights: { downstairs: { pod: 'mainLeft', x: -5.5 }, extra: { pod: 'mainLeft', x: 1 } }, items: [1, 2] },
      attic: { exit: 'door' },
      twin: 'x',
    }).systems.features.homes.apartment;
    assert.deepEqual(room.bogFixtures, { den: { door: { pod: 'downstairs', x: 1145 }, lights: { downstairs: { pod: 'mainLeft', x: 150 } } } });
    assert.deepEqual([room.placed, room.empty], [[{ id: 1, x: 2 }], {}], 'the rest of the room as it was');
    for (const bad of [null, 5, [], 'x', { den: { exit: 5 } }]) assert.equal('bogFixtures' in clean(bad).systems.features.homes.apartment, false);
  });

  it('a save without them is the same text', { skip }, () => {
    const text = '{"systems":{"features":{"homes":{"apartment":{"placed":[],"q":1.0}}}},"o":{}}';
    assert.equal(php("echo json_encode(F::cleanSave(['playerState' => $in]));", text).playerState, text);
    const ok = save({ den: { exit: 'ladder' } });
    assert.equal(php("echo json_encode(F::cleanSave(['playerState' => $in]));", ok).playerState, ok);
  });
});

describe('#1715 a sale and a quick rebuy', () => {
  it('the snapshot keeps the built-ins, cleaned, and a room without them has none', () => {
    const room = buybackRoom({ placed: [], bogFixtures: { den: { exit: 'ladder', junk: 1 }, attic: { exit: 'door' } } });
    assert.deepEqual(room.bogFixtures, { den: { exit: 'ladder' } });
    const saved = JSON.parse(JSON.stringify({ apartment: { street: 'LABC', lot: 1, at: 1000, room } }));
    // #2071: a snapshot is kept by its home's address, and an older save's plain `apartment` row moves to it.
    const back = normalizeBuyback(saved, 2000);
    assert.deepEqual(Object.keys(back), ['apartment:ABC:1']);
    assert.deepEqual(back['apartment:ABC:1'].room.bogFixtures, { den: { exit: 'ladder' } });
    assert.equal('bogFixtures' in buybackRoom({ placed: [] }), false);
  });
});
