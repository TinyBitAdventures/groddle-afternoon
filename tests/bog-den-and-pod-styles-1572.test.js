/**
 * #1572 (Osprey; #1411), Austin 2026-12-19, Explainer dec-19-afternoon-check:
 * - call 7: Change Style in a Bog apartment opens Decorate on the Layout tab (other apartments: Walls).
 * - call 9: a fifth layout, Downstairs Den ('den'): a wide main floor plus a roomy downstairs pod, joined by
 *   one ladder down to the root cellar. Switching layouts keeps every piece, none lost or doubled.
 * - call 8 (I571): walls, floors and ceilings per pod ("This room"), saved per layout and pod with the
 *   apartment's own as the fallback for old saves, drawn per pod for owner and visitor.
 *
 * Run: node --test tests/bog-den-and-pod-styles-1572.test.js
 */
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';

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
const { setBogApartment } = await import('../public/js/apartment.js?v=9acdc1e8');
const { apartmentRoom } = await import('../public/js/apartment-style.js?v=6ccc40d5');
const {
  BOG_APARTMENT_STYLES,
  BOG_APARTMENT_TEXT,
  BOG_STYLE_META,
  bogAllPodBounds,
  bogApartmentClimbWalls,
  bogApartmentFloorLines,
  bogCellarLadderX,
  bogLayoutPreview,
  bogPodAt,
  bogPodLook,
  bogPodRoomPlacement,
  bogStyleSpec,
  resolveBogStyle,
  setActiveBogStyle,
} = await import('../public/js/bog-apartment.js?v=ca0c13b6');
const {
  BOG_APARTMENT_LAYOUTS,
  listTextures,
  normalizeHomeDecorState,
  placeFurniture,
  setBogApartmentLayout,
  setBogPodTexture,
  setBogTextureEverywhere,
  setHomeTexture,
} = await import('../public/js/home-decor.js?v=61fa3d1f');
const { BOG_CELLAR_BED } = await import('../public/js/home-cultivation.js?v=c54846a0');
const {
  applyBogSwatch,
  aptStyleTabFor,
  bogPodSwatchLine,
  bogStampRects,
  bogStampTargetAt,
  visitorHomeScene,
} = await import('../public/js/features/homes-feature.js?v=dc7cd418');

after(() => {
  setBogApartment(false);
  setActiveBogStyle('twin');
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

const DASHES = /[–—]/;

function collect(node, out = []) {
  if (!node) return out;
  out.push(node);
  for (const c of node.children || []) collect(c, out);
  return out;
}

function visitEngine() {
  const data = {};
  const base = {
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    param: () => null,
    setData: (k, v) => { data[k] = v; },
    data,
    homeContext: () => ({ inHome: false, owned: true, room: 'apartment', style: 'firebog' }),
    query: () => null,
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

function aptState(layout, extra = {}) {
  return normalizeHomeDecorState({ place: 'apartment', starterKit: true, bogLayout: layout, ...extra });
}

const WALLS = listTextures('wall', { place: 'apartment' }).filter((r) => !r.labOnly).map((r) => r.key);
const FLOORS = listTextures('floor', { place: 'apartment' }).filter((r) => !r.labOnly).map((r) => r.key);
const CEILINGS = listTextures('ceiling', { place: 'apartment' }).filter((r) => !r.labOnly).map((r) => r.key);

describe('call 7: Change Style opens the Layout tab in a Bog apartment', () => {
  it('Bog apartments open on Layout, other apartments still on Walls', () => {
    assert.equal(aptStyleTabFor(true), 'layout');
    assert.equal(aptStyleTabFor(false), 'wall');
    assert.equal(DASHES.test(BOG_APARTMENT_TEXT.styleTip), false);
    assert.match(BOG_APARTMENT_TEXT.styleTip, /layout/i);
  });
});

describe('call 9: Downstairs Den, the fifth layout', () => {
  it('is registered everywhere a layout is chosen, with its own plan tile and plain words', () => {
    assert.equal(BOG_APARTMENT_STYLES.at(-1), 'den');
    assert.equal(BOG_APARTMENT_LAYOUTS.at(-1), 'den');
    const meta = BOG_STYLE_META.den;
    assert.equal(meta.name, 'Downstairs Den');
    assert.equal(DASHES.test(meta.desc) || DASHES.test(meta.name), false);
    assert.equal(meta.preview, bogLayoutPreview('den'));
    assert.notEqual(meta.preview, bogLayoutPreview('loft'));
    for (const ov of ['den', 'bog5', '5']) assert.equal(resolveBogStyle({}, { lot: 101 }, ov), 'den');
    assert.equal(DASHES.test(BOG_APARTMENT_TEXT.layoutNote), false);
  });

  it('existing apartments keep their layout: no floor defaults to the den, a saved layout stays', () => {
    for (const lot of [101, 150, 201, 250, 301, 350, null]) assert.notEqual(resolveBogStyle({}, { lot }), 'den');
    for (const layout of ['twin', 'stacked', 'grand', 'loft']) {
      assert.equal(resolveBogStyle(aptState(layout), { lot: 101 }), layout);
      assert.equal(normalizeHomeDecorState(aptState(layout)).bogLayout, layout);
    }
    assert.equal(normalizeHomeDecorState(aptState('den')).bogLayout, 'den');
  });

  it('has a wide main floor and a roomy downstairs pod under it, joined by one ladder to the root cellar', () => {
    const spec = bogStyleSpec('den');
    const main = spec.pods.filter((p) => p.floorY === spec.floorY);
    const down = spec.pods.find((p) => p.id === 'downstairs');
    assert.equal(main.length, 2, 'two level pods make the main floor');
    const mainW = Math.max(...main.map((p) => p.inner.x + p.inner.w)) - Math.min(...main.map((p) => p.inner.x));
    assert.ok(mainW >= 1100, `main floor is wide (${mainW})`);
    assert.ok(down.floorY > spec.floorY + 200, 'downstairs is a floor below');
    assert.ok(down.inner.w >= Math.max(...bogStyleSpec('grand').pods.map((p) => p.inner.w)), 'downstairs pod is the roomiest lower pod of any layout');
    assert.ok(down.floorY < 855 - 150, 'the root cellar stays below it');
    const [lad] = bogApartmentClimbWalls('den');
    assert.equal(bogApartmentClimbWalls('den').length, 1);
    assert.equal(lad.yTop, spec.floorY);
    assert.equal(lad.yBot, 855);
    assert.ok(lad.x > down.inner.x + 29 && lad.x < down.inner.x + down.inner.w - 29, 'the ladder passes inside the downstairs pod');
    const floors = bogApartmentFloorLines('den');
    assert.ok(floors.some((f) => f.y1 === down.floorY && f.x1 <= lad.x && f.x2 >= lad.x), 'downstairs floor under the ladder');
    // The ladder foot is the loft's and grand's: clear of the root cellar's starter garden and Patches.
    assert.equal(bogCellarLadderX('den'), 1240);
    const half = BOG_CELLAR_BED.ladderHalf;
    for (const p of BOG_CELLAR_BED.patches) assert.ok(Math.abs(p.rx - 1240) > half + 60, `patch ${p.rx} clear of the ladder`);
    assert.ok(Math.abs(BOG_CELLAR_BED.garden.rx - 1240) > 300);
    // Furniture bounds: every den pod is a place to put things, the downstairs one included.
    const bounds = bogAllPodBounds('den');
    assert.deepEqual(bounds.map((b) => b.podId), ['mainLeft', 'mainRight', 'downstairs']);
    assert.equal(bounds.filter((b) => b.entrance).length, 1);
    assert.ok(bounds.find((b) => b.podId === 'downstairs').width > 700);
  });

  it('switching layouts keeps every piece: none lost, none doubled, each in a pod (den to all, all to den)', () => {
    const fill = (layout) => {
      const st = aptState(layout, { storage: { furniture_armchair: 9, furniture_coffeetable: 9, furniture_tabledeco: 9, furniture_painting: 9, furniture_ceilinglamp: 9 } });
      for (const pod of bogAllPodBounds(layout)) {
        const cx = Math.round((pod.left + pod.right) / 2);
        placeFurniture(st, {}, 'furniture_armchair', { x: pod.left + 50, y: pod.floorY - 10, bogStyle: layout });
        const table = placeFurniture(st, {}, 'furniture_coffeetable', { x: cx + 60, y: pod.floorY - 10, bogStyle: layout }).item;
        if (table) placeFurniture(st, {}, 'furniture_tabledeco', { x: table.x, y: table.y - 40, bogStyle: layout });
        placeFurniture(st, {}, 'furniture_painting', { x: cx - 80, y: pod.floorY - 120, bogStyle: layout });
        placeFurniture(st, {}, 'furniture_ceilinglamp', { x: cx, y: pod.ceilingY + 4, bogStyle: layout });
      }
      return st;
    };
    const census = (st) => {
      const ids = st.placed.map((r) => r.id);
      const byClass = {};
      for (const r of st.placed) byClass[r.classTsid] = (byClass[r.classTsid] || 0) + 1;
      for (const [k, n] of Object.entries(st.storage || {})) byClass[`stored:${k}`] = n;
      return { ids: [...ids].sort((a, b) => a - b), byClass };
    };
    for (const start of BOG_APARTMENT_LAYOUTS) {
      const st = fill(start);
      assert.ok(st.placed.length >= 3 * bogAllPodBounds(start).length, `${start}: furnished`);
      const before = census(st);
      assert.equal(new Set(before.ids).size, before.ids.length);
      const route = start === 'den' ? BOG_APARTMENT_LAYOUTS.filter((l) => l !== 'den') : ['den'];
      for (const next of [...route, start]) {
        assert.equal(setBogApartmentLayout(st, next).ok, true, `${start} -> ${next}`);
        const now = census(st);
        assert.deepEqual(now, before, `${start} -> ${next}: same pieces, same storage`);
        const reloaded = normalizeHomeDecorState(JSON.parse(JSON.stringify(st)));
        assert.deepEqual(census(reloaded), before, `${start} -> ${next}: reload keeps them`);
        const byId = new Map(st.placed.map((r) => [r.id, r]));
        for (const row of st.placed) {
          if (row.on && byId.has(row.on)) continue;
          assert.ok(bogPodAt(next, row.x, row.slot === 'ceiling' ? row.y + 4 : row.y), `${start} -> ${next}: ${row.classTsid} #${row.id} stands in a pod`);
        }
      }
    }
  });
});

describe('call 8 (I571): walls, floors and ceilings per pod', () => {
  it('an old save (no pod looks) draws every pod in the apartment look', () => {
    const st = aptState('grand');
    setHomeTexture(st, 'wall', WALLS[2]);
    assert.equal(st.bogPodStyles, undefined);
    for (const pod of bogStyleSpec('grand').pods) {
      const look = bogPodLook(st, 'grand', pod.id);
      assert.equal(look.wall, WALLS[2]);
      assert.equal(look.floor, st.floor);
      assert.equal(look.ceiling, st.ceiling);
    }
  });

  it('"This room" papers one pod only, kept per layout and pod, round-trips a reload', () => {
    const st = aptState('den');
    const wide = { wall: st.wall, floor: st.floor, ceiling: st.ceiling };
    assert.equal(setBogPodTexture(st, 'den', 'downstairs', 'wall', WALLS[3]).ok, true);
    assert.equal(setBogPodTexture(st, 'den', 'downstairs', 'floor', FLOORS[4]).ok, true);
    assert.equal(setBogPodTexture(st, 'den', 'mainLeft', 'ceiling', CEILINGS[2]).ok, true);
    assert.deepEqual({ wall: st.wall, floor: st.floor, ceiling: st.ceiling }, wide, 'the apartment look is untouched');
    assert.equal(bogPodLook(st, 'den', 'downstairs').wall, WALLS[3]);
    assert.equal(bogPodLook(st, 'den', 'downstairs').floor, FLOORS[4]);
    assert.equal(bogPodLook(st, 'den', 'downstairs').ceiling, wide.ceiling);
    assert.equal(bogPodLook(st, 'den', 'mainRight').wall, wide.wall);
    assert.equal(bogPodLook(st, 'den', 'mainLeft').ceiling, CEILINGS[2]);
    // One section of one pod.
    const seg = setBogPodTexture(st, 'den', 'mainRight', 'wall', WALLS[1], { segment: 3 });
    assert.equal(seg.ok, true);
    assert.equal(seg.segment, 3);
    const mr = bogPodLook(st, 'den', 'mainRight').walls;
    assert.equal(mr[3], WALLS[1]);
    assert.equal(mr.filter((k) => k === WALLS[1]).length, 1);
    // Another layout's pods are their own; switching layouts and back keeps them.
    assert.equal(bogPodLook(st, 'twin', 'left').wall, wide.wall);
    setBogApartmentLayout(st, 'twin');
    setBogApartmentLayout(st, 'den');
    const reloaded = normalizeHomeDecorState(JSON.parse(JSON.stringify(st)));
    assert.deepEqual(reloaded.bogPodStyles, st.bogPodStyles);
    assert.equal(bogPodLook(reloaded, 'den', 'downstairs').floor, FLOORS[4]);
    // Same again is no change; a pod set back to the apartment's look drops its own.
    assert.equal(setBogPodTexture(st, 'den', 'downstairs', 'floor', FLOORS[4]).reason, 'same');
    assert.equal(setBogPodTexture(st, 'den', 'downstairs', 'floor', wide.floor).ok, true);
    assert.equal(st.bogPodStyles.den.downstairs.floor, undefined);
  });

  it('"Whole apartment" reaches every pod, pods with their own look included', () => {
    const st = aptState('grand');
    setBogPodTexture(st, 'grand', 'lowerLeft', 'wall', WALLS[3]);
    setBogPodTexture(st, 'loft', 'right', 'wall', WALLS[4]);
    setBogPodTexture(st, 'grand', 'lowerLeft', 'floor', FLOORS[3]);
    const res = setBogTextureEverywhere(st, 'wall', WALLS[5]);
    assert.equal(res.ok, true);
    for (const layout of ['grand', 'loft']) for (const pod of bogStyleSpec(layout).pods) assert.equal(bogPodLook(st, layout, pod.id).wall, WALLS[5]);
    assert.equal(bogPodLook(st, 'grand', 'lowerLeft').floor, FLOORS[3], 'another kind of its own stays');
    assert.deepEqual(Object.keys(st.bogPodStyles), ['grand']);
    // The apartment already in that look: a pod of its own still takes it.
    setBogPodTexture(st, 'grand', 'upperLeft', 'wall', WALLS[2]);
    assert.equal(setBogTextureEverywhere(st, 'wall', WALLS[5]).ok, true);
    assert.equal(bogPodLook(st, 'grand', 'upperLeft').wall, WALLS[5]);
    assert.equal(setBogTextureEverywhere(st, 'wall', WALLS[5]).reason, 'same');
  });

  it('no free Lab swatches: a pod takes only what the room may (same tier checks), and junk saves are cleaned', () => {
    const st = aptState('twin');
    const lab = 'test_greenhouse_ceiling';
    assert.equal(setBogPodTexture(st, 'twin', 'left', 'ceiling', lab).ok, false, 'Lab swatch refused without the tier');
    assert.equal(setBogTextureEverywhere(st, 'ceiling', lab).ok, false);
    assert.equal(setHomeTexture(aptState('twin'), 'ceiling', lab).ok, false, 'as the room itself refuses it');
    assert.equal(setBogPodTexture(st, 'twin', 'left', 'ceiling', lab, { includeLab: true, labTier: 5 }).ok, setHomeTexture(aptState('twin'), 'ceiling', lab, { includeLab: true, labTier: 5 }).ok);
    assert.equal(setBogPodTexture(st, 'twin', 'nope', 'wall', WALLS[2]).reason, 'unknown_pod');
    assert.equal(setBogPodTexture(st, 'castle', 'left', 'wall', WALLS[2]).reason, 'unknown_layout');
    assert.equal(setBogPodTexture(st, 'twin', 'left', 'roof', WALLS[2]).reason, 'bad_kind');
    assert.equal(setBogPodTexture(st, 'twin', 'left', 'wall', 'no_such_paper').ok, false);
    assert.equal(setBogPodTexture({ place: '' }, 'twin', 'left', 'wall', WALLS[2]).reason, 'not_apartment');
    const dirty = normalizeHomeDecorState({
      place: 'apartment',
      bogLayout: 'den',
      bogPodStyles: {
        den: {
          downstairs: { wall: WALLS[3], walls: [WALLS[3], 'junk', ...Array(40).fill(WALLS[2])], floor: 'junk', ceiling: CEILINGS[1], extra: 'x' },
          attic: { wall: WALLS[2] },
          mainLeft: 'nope',
        },
        castle: { left: { wall: WALLS[2] } },
        twin: [],
      },
    });
    assert.deepEqual(Object.keys(dirty.bogPodStyles), ['den']);
    assert.deepEqual(Object.keys(dirty.bogPodStyles.den), ['downstairs']);
    const row = dirty.bogPodStyles.den.downstairs;
    assert.deepEqual(Object.keys(row).sort(), ['ceiling', 'wall', 'walls']);
    assert.equal(row.walls.length, dirty.walls.length);
    assert.equal(row.walls[1], WALLS[3], 'a junk section falls back to the pod wall');
    assert.equal(normalizeHomeDecorState({ place: '', bogPodStyles: { den: { downstairs: { wall: WALLS[3] } } } }).bogPodStyles, undefined, 'only apartments keep pod looks');
  });

  it('every pod of every layout has stamping targets inside it, the ceiling now inside the pod', () => {
    const room = apartmentRoom({});
    for (const layout of BOG_APARTMENT_LAYOUTS) {
      const spec = bogStyleSpec(layout);
      for (const pod of spec.pods) {
        const t = bogPodRoomPlacement(spec, pod, room, 620);
        const inBox = (r) => r.x >= t.box.x && r.y >= t.box.y && r.x + r.w <= t.box.x + t.box.w && r.y + r.h <= t.box.y + t.box.h;
        assert.ok(t.walls.length >= 3, `${layout}/${pod.id}: wall sections`);
        assert.ok(t.walls.every(inBox), `${layout}/${pod.id}: walls inside`);
        assert.ok(t.floor.w > 0 && inBox(t.floor), `${layout}/${pod.id}: floor inside`);
        assert.ok(t.ceiling.w > 0 && inBox(t.ceiling), `${layout}/${pod.id}: ceiling inside`);
        assert.ok(t.ceiling.y + t.ceiling.h <= Math.min(...t.walls.map((w) => w.y)), `${layout}/${pod.id}: ceiling above the walls`);
        assert.ok(t.floor.y >= t.ceiling.y + t.ceiling.h, `${layout}/${pod.id}: floor below the ceiling`);
        // The stamp in the middle of each band finds this pod.
        const mid = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
        const all = spec.pods.map((p) => bogPodRoomPlacement(spec, p, room, 620));
        assert.equal(bogStampTargetAt(all, 'floor', mid(t.floor))?.podId, pod.id, `${layout}/${pod.id}: floor stamp`);
        assert.equal(bogStampTargetAt(all, 'ceiling', mid(t.ceiling))?.podId, pod.id, `${layout}/${pod.id}: ceiling stamp`);
        const w = t.walls[Math.floor(t.walls.length / 2)];
        const hit = bogStampTargetAt(all, 'wall', mid(w));
        assert.equal(hit?.podId, pod.id, `${layout}/${pod.id}: wall stamp`);
        assert.equal(hit.segment, w.segment);
        // "This room" lights that pod only; "Whole apartment" every pod.
        assert.ok(bogStampRects(all, { kind: 'floor', podId: pod.id }, 'room').every((r) => r === t.floor || (r.x === t.floor.x && r.y === t.floor.y)));
        assert.equal(bogStampRects(all, { kind: 'floor', podId: pod.id }, 'all').length, spec.pods.length);
      }
    }
  });

  it('applyBogSwatch: This room changes the stamped pod, Whole apartment the apartment', () => {
    const st = aptState('stacked');
    const one = applyBogSwatch(st, 'stacked', 'room', 'floor', FLOORS[5], { podId: 'upper' });
    assert.equal(one.ok, true);
    assert.equal(one.podId, 'upper');
    assert.equal(bogPodLook(st, 'stacked', 'upper').floor, FLOORS[5]);
    assert.notEqual(st.floor, FLOORS[5]);
    assert.match(bogPodSwatchLine('floor', one), /one room of your apartment/);
    assert.equal(DASHES.test(bogPodSwatchLine('wall', { name: 'X', segment: 2 })), false);
    const all = applyBogSwatch(st, 'stacked', 'all', 'floor', FLOORS[6], { podId: 'upper' });
    assert.equal(all.ok, true);
    assert.equal(all.podId, undefined);
    assert.equal(st.floor, FLOORS[6]);
    assert.equal(bogPodLook(st, 'stacked', 'upper').floor, FLOORS[6]);
    assert.equal(applyBogSwatch(st, 'stacked', 'room', 'floor', 'test_greenhouse_ceiling', { podId: 'upper' }).ok, false);
  });

  it('visitors see each pod in its own look (and change nothing)', () => {
    const owner = aptState('den');
    setBogPodTexture(owner, 'den', 'downstairs', 'wall', WALLS[3]);
    setBogPodTexture(owner, 'den', 'mainRight', 'ceiling', CEILINGS[2]);
    const saved = JSON.parse(JSON.stringify(owner));
    const snapshot = JSON.stringify(saved);
    const eng = visitEngine();
    const built = visitorHomeScene(eng, {
      owner: { id: 7, name: 'Host' },
      apartment: { street: FROUGHTFUL_VILLA_TSID, lot: 101 },
      homes: { apartment: saved },
    }, 'apartment');
    assert.equal(built.bogStyle, 'den');
    const labels = collect(built.background).map((n) => n.label);
    assert.ok(labels.includes('bog-pod-style-downstairs'), 'downstairs drawn in its own wallpaper');
    assert.ok(labels.includes('bog-pod-style-mainRight'), 'main right drawn with its own ceiling');
    assert.ok(labels.includes('bog-pod-style-ceiling-mainRight'));
    assert.equal(labels.includes('bog-pod-style-mainLeft'), false, 'main left keeps the Apt Suite look (the pod art)');
    assert.match(eng.data.homeBogPodStyles, new RegExp(`downstairs=${WALLS[3]}`));
    assert.equal(JSON.stringify(saved), snapshot, "the owner's save is not changed by a visit");
  });
});
