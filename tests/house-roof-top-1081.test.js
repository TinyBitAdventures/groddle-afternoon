/**
 * #1081 roof tops (ours, inventions house-roof-walk): Grok Bot's job 16 (2026-12-08, Austin approved wiring it in)
 * drew each house style's roof top; tools/house-roof-top/build.py cut it into a left end, a middle that repeats
 * and a right end with the style's closing feature. A one-floor house's room wears its style's roof top along the
 * attic's top and the roof line runs on its flat top (players stand on the roof, not in it); the feature closes
 * the roof's right end; a Quarter lot's house keeps the attic's beam frame. The joins of the shipped pieces show
 * no column (build.py --seams).
 * Run: node --test tests/house-roof-top-1081.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Display, FakeEl, fakePixi } from './fake-scene.js';

globalThis.document ??= { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
class FakeTexture extends Display {
  constructor(opts = {}) {
    super();
    this.source = opts.source;
  }
}
FakeTexture.EMPTY = new Display();
FakeTexture.from = (src) => new FakeTexture({ source: src });
const pixi = new Proxy({ Container: Display, Graphics: Display, Sprite: Display, Text: Display, TilingSprite: Display, ImageSource: Display, Texture: FakeTexture }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
globalThis.PIXI = pixi;
globalThis.Image ??= class { set src(_) {} };

const { HOUSE_ROOF_CAMERA_REACH, houseBarriers, housePlatforms, houseRoofCameraReach, houseRoofWalkTop, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=f11ed419');
const { INTERIOR, createHomeDecorState } = await import('../public/js/home-decor.js?v=5f46d8b6');
const { roomPieces, pieceUrl, HOUSE_ROOF_INSET, LAYERS } = await import('../public/js/home-wallpaper.js?v=95782d61');
const { ROOF_TOP, ROOF_TOP_STYLES, isRoofTopPiece, roofTopRows, roofTopStyle, roofTopUrl } = await import('../public/js/house-roof-top.js?v=f4dee98d');
const { ROOF_TOP_ART } = await import('../public/js/house-roof-top-art.js?v=b3646164');
const { HOUSE_STYLE_IDS } = await import('../public/js/home-house.js?v=2bd26d01');
const { LOT_HOUSE_CHASSIS, LOT_HOUSE_ROOFS, QUARTER_HOUSES } = await import('../public/js/lot-houses.js?v=dd492347');
const { homePlaceAt } = await import('../public/js/sky-clock.js?v=1cff67cf');
const { houseHatchX, interiorRoofExit } = await import('../public/js/roof-hatch.js?v=5028f4fd');
const { roofJumpStep } = await import('../public/js/rooftop.js?v=b2264ed0');
const { NORMAL_BUFF, avatarGround, stepAvatar, steerBody } = await import('../public/js/avatar-step.js?v=bc7656c0');
const { barriersScreen } = await import('../public/js/street-model.js?v=4ded635c');

const root = join(import.meta.dirname, '..');
const FLOOR = INTERIOR.floorY;
const YARD_W = 900;

/** A one-floor house `segs` wide wearing `style`'s roof top (null: the beam frame), as the scene builds it. */
function place(style, segs = 7) {
  const ground = createHomeDecorState({});
  ground.wallSegments = segs;
  ground.walls = Array(segs).fill(ground.wall);
  const room = roomPieces(ground, { floorY: FLOOR, leftOpen: true, above: null, roof: style });
  const x0 = YARD_W;
  const width = x0 + room.width;
  const lines = housePlatforms(room, x0, width, null);
  const barriers = barriersScreen({ bounds: { l: 0, r: width, t: 0, b: room.bottom }, barriers: houseBarriers(room, x0) });
  return { room, x0, width, lines, barriers, worldH: room.bottom, worldT: houseRoofWalkTop(room) };
}

function run(body, p, frames, dir = () => 0, { jumpAt = -1 } = {}) {
  const ground = (x, y, vy) => avatarGround(p.lines, x, y, vy, { fallback: FLOOR });
  const trail = [];
  let watch = null;
  let landed = false;
  for (let i = 0; i < frames; i += 1) {
    steerBody(body, dir(i), NORMAL_BUFF);
    if (i === jumpAt && body.onGround) {
      body.vy = -7.4;
      body.onGround = false;
    }
    stepAvatar(body, { platforms: p.lines, barriers: p.barriers, worldW: p.width, worldT: p.worldT, worldH: p.worldH, ground });
    const step = roofJumpStep(watch, body, p.lines);
    watch = step.state;
    landed ||= step.landed;
    trail.push({ x: body.x, y: body.y });
  }
  return { body, trail, landed };
}

const roofOf = (lines) => lines.find((l) => l.id === 'home-roof');

function webpSize(rel) {
  const b = readFileSync(join(root, 'public', rel));
  assert.equal(b.toString('ascii', 0, 4), 'RIFF', rel);
  const id = b.toString('ascii', 12, 16);
  if (id === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  assert.equal(id, 'VP8L', rel);
  const bits = b.readUInt32LE(21);
  return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
}

describe('#1081 roof tops: the art', () => {
  it('one roof top for each of the ten house styles, and none for a Quarter lot\'s house', () => {
    assert.deepEqual([...ROOF_TOP_STYLES].sort(), [...HOUSE_STYLE_IDS].sort());
    for (const id of HOUSE_STYLE_IDS) assert.equal(roofTopStyle({ chassis: id }), id);
    for (const sprite of Object.keys(QUARTER_HOUSES)) assert.equal(roofTopStyle({ chassis: LOT_HOUSE_CHASSIS, config: { sprite } }), null, sprite);
    assert.equal(roofTopStyle(null), null);
    assert.equal(roofTopStyle({ chassis: 'toString' }), null);
  });

  it('every piece ships at 2x and 3x at its size: the left end 150 + its overhang wide, the middle and the right end 150', () => {
    for (const style of ROOF_TOP_STYLES) {
      const art = ROOF_TOP_ART[style];
      for (const [part, w] of [['left', 150 + art.overhang], ['mid', 150], ['right', 150]]) {
        for (const hires of [false, true]) {
          const rel = roofTopUrl(`roof_top_${style}_${part}`, hires);
          assert.equal(rel, `assets/sprites/made/house-roof/${style}_${part}@${hires ? 3 : 2}x.webp`);
          assert.ok(existsSync(join(root, 'public', rel)), rel);
          const k = hires ? 3 : 2;
          assert.deepEqual(webpSize(rel), [w * k, art.h * k], rel);
        }
        assert.equal(pieceUrl(`roof_top_${style}_${part}`, true), roofTopUrl(`roof_top_${style}_${part}`, true), 'home-wallpaper.js pieceUrl knows them');
      }
      // One body height in every style (the Cottage's), so the roof line is one line whatever the style.
      assert.ok(Math.abs(art.body - ROOF_TOP.body) < 1, `${style}: body ${art.body}`);
      // The closing feature stands in the right end, over the flat top.
      assert.ok(art.feature.x > 30 && art.feature.x < 150, `${style}: feature at ${art.feature.x}`);
      assert.ok(art.feature.top < art.surface - 20, `${style}: the feature stands over the roof`);
    }
    assert.equal(isRoofTopPiece('attic_tile'), false);
    assert.equal(pieceUrl('attic_tile'), 'assets/homes/wallpaper/attic_tile@2x.webp');
  });

  it('the middles tile with no visible column at any join, at 2x and 3x (tools/house-roof-top/build.py --seams), and the builder is current', () => {
    for (const mode of ['--seams', '--check']) {
      let out;
      try {
        out = execFileSync('python3', ['-I', join(root, 'tools/house-roof-top/build.py'), mode], { encoding: 'utf8', maxBuffer: 1 << 24 });
      } catch (err) {
        if (/ENOENT|No module named/.test(String(err.stderr || err))) return;
        throw new Error(String(err.stdout || err));
      }
      if (mode === '--seams') {
        const { joins, bad } = JSON.parse(out);
        assert.deepEqual(bad, []);
        assert.equal(Object.keys(joins).length, ROOF_TOP_STYLES.length * 2);
        for (const [key, row] of Object.entries(joins)) {
          for (const j of ['left|mid', 'mid|mid', 'mid|right']) {
            assert.ok(row[j].diff <= row.limit, `${key} ${j}: ${row[j].diff} over ${row.limit}`);
            assert.ok(row[j].top <= row.topStep, `${key} ${j}: the top steps ${row[j].top}`);
          }
        }
      } else {
        assert.match(out, /house-roof-top: 60 files up to date/);
      }
    }
  });
});

describe('#1081 roof tops: on the house', () => {
  it('every style and width 7-20: left end, the middle repeated, right end, along the attic\'s top', () => {
    for (const style of ROOF_TOP_STYLES) {
      for (let segs = 7; segs <= 20; segs += 1) {
        const { room } = place(style, segs);
        const rows = room.pieces.filter((r) => r.layer === 'roof');
        assert.equal(rows.length, segs, `${style} ${segs}`);
        assert.equal(rows[0].piece, `roof_top_${style}_left`);
        assert.ok(rows.slice(1, -1).every((r) => r.piece === `roof_top_${style}_mid`));
        assert.equal(rows.at(-1).piece, `roof_top_${style}_right`);
        assert.equal(rows[0].x, -ROOF_TOP_ART[style].overhang);
        rows.slice(1).forEach((r, i) => assert.equal(r.x, 150 * (i + 1), `${style} ${segs}: segment ${i + 1} on the attic's`));
        assert.equal(rows.at(-1).x + rows.at(-1).w, room.width, 'to the house\'s right end');
        assert.ok(rows.every((r) => r.y === rows[0].y && r.h === ROOF_TOP_ART[style].h));
        // The roof's flat top and its beam's foot: over the attic, the foot over the attic art's top rail.
        const top = rows[0].y + ROOF_TOP_ART[style].surface;
        assert.equal(room.roofTop.top, top);
        assert.ok(Math.abs(top + ROOF_TOP_ART[style].body - (room.top + ROOF_TOP.rail)) <= 1, `${style}: the foot over the rail`);
        // Drawn last, over the attic.
        assert.equal(room.pieces.at(-1).layer, 'roof');
        assert.equal(LAYERS.at(-1), 'roof');
      }
    }
  });

  it('the walk line sits on the visible top surface: feet stand on the flat top, not in the roof', () => {
    for (const style of ROOF_TOP_STYLES) {
      const p = place(style);
      const roof = roofOf(p.lines);
      assert.equal(roof.y1, p.room.roofY);
      assert.equal(roof.y1, p.room.roofTop.top + ROOF_TOP.foot, `${style}: ${ROOF_TOP.foot} px into the flat top`);
      assert.ok(roof.y1 < p.room.top + HOUSE_ROOF_INSET - 40, `${style}: well over the beam frame's line`);
      assert.equal(p.room.wallTop, roof.y1, 'the outer wall stops at the roof');
      // Standing there, the feet are on the art's top: every piece of the roof is under the line or the feature.
      const rows = p.room.pieces.filter((r) => r.layer === 'roof');
      assert.ok(rows.every((r) => r.y + ROOF_TOP_ART[style].surface === p.room.roofTop.top));
    }
  });

  it('without a style (a Quarter lot\'s house) the beam frame and its line, as before', () => {
    const p = place(null);
    assert.equal(p.room.pieces.some((r) => r.layer === 'roof'), false);
    assert.equal(p.room.roofTop, undefined);
    assert.equal(roofOf(p.lines).y1, p.room.top + HOUSE_ROOF_INSET);
    assert.equal(houseRoofCameraReach(p.room), HOUSE_ROOF_CAMERA_REACH);
    assert.deepEqual(houseBarriers(p.room, p.x0).map((b) => b.id), ['home-outer-wall', 'home-frame-wall', 'home-right-wall']);
    assert.equal(roofTopRows(null, 7, 0), null);
    assert.equal(roofTopRows('cottage', 1, 0), null);
  });

  it('a taller house wears one over its top floor only when asked (I745 roofWalk), never over a lower floor', () => {
    const ground = createHomeDecorState({});
    const upper = roomPieces(ground, { floorY: FLOOR, leftOpen: false, above: null, roof: 'cottage' });
    assert.equal(upper.pieces.some((r) => r.layer === 'roof'), false);
    assert.equal(upper.roofY, undefined);
    const top = roomPieces(ground, { floorY: FLOOR, leftOpen: false, above: null, roof: 'cottage', roofWalk: true });
    const one = roomPieces(ground, { floorY: FLOOR, leftOpen: true, above: null, roof: 'cottage' });
    assert.equal(top.roofY, one.roofY, 'the line a one-floor house stands');
    assert.deepEqual(top.roofTop, one.roofTop);
    assert.deepEqual(top.pieces.filter((r) => r.layer === 'roof'), one.pieces.filter((r) => r.layer === 'roof'));
    assert.equal(top.leftOpen, undefined, 'its left end stays closed');
    assert.equal(roomPieces(ground, { floorY: FLOOR, above: ground, roof: 'cottage', roofWalk: true }).roofY, undefined, 'a floor over it');
    const lower = roomPieces(ground, { floorY: FLOOR, leftOpen: true, above: ground, roof: 'cottage' });
    assert.equal(lower.pieces.some((r) => r.layer === 'roof'), false);
    assert.equal(lower.roofY, undefined);
  });

  it('the camera rises as much more as the roof top stands over the beam frame', () => {
    for (const style of ROOF_TOP_STYLES) {
      const p = place(style);
      const roof = roofOf(p.lines);
      const reach = houseRoofCameraReach(p.room);
      assert.equal(reach, HOUSE_ROOF_CAMERA_REACH + (p.room.top + HOUSE_ROOF_INSET - roof.y1));
      assert.equal(roof.y1 + reach, place(null).room.roofY + HOUSE_ROOF_CAMERA_REACH, 'the feet as far under the view\'s top as on the frame');
      assert.ok(houseRoofWalkTop(p.room) < roof.y1 - 150, 'room over the roof for a jump');
    }
  });
});

describe('#1081 roof tops: walking them', () => {
  it('climbing out of the hatch stands you on the roof top, over the hatch, at every width', () => {
    for (const style of ['cottage', 'frog', 'bone']) {
      for (let segs = 7; segs <= 20; segs += 1) {
        const p = place(style, segs);
        const hatch = p.x0 + houseHatchX({ house: { chassis: style }, floor: 0, floors: 1, width: p.room.width, avoidX: [p.room.width - 84] });
        const at = interiorRoofExit(p.lines, hatch);
        assert.ok(at && Math.abs(at.x - hatch) <= 1, `${style} ${segs}`);
        assert.equal(at.y, p.room.roofY);
        assert.ok(at.x < p.x0 + p.room.roofTop.end.x - 40, `${style} ${segs}: left of the closing feature`);
      }
    }
  });

  it('walking right stops at the closing feature\'s face, still on the roof; a jump does not get past it', () => {
    for (const style of ROOF_TOP_STYLES) {
      const p = place(style);
      const roof = roofOf(p.lines);
      const face = p.x0 + p.room.roofTop.end.x;
      const body = { x: p.width - 400, y: roof.y1, vx: 0, vy: 0, onGround: true };
      const { trail } = run(body, p, 240, () => 1, { jumpAt: 150 });
      assert.ok(body.onGround && Math.abs(body.y - roof.y1) < 1, `${style}: still on the roof (feet ${body.y})`);
      assert.ok(trail.every((t) => t.x < face), `${style}: never past the feature's face (${Math.round(Math.max(...trail.map((t) => t.x)))} vs ${face})`);
    }
  });

  it('walking off the left end drops into the back yard, never into the attic', () => {
    for (const style of ROOF_TOP_STYLES) {
      for (const segs of [7, 20]) {
        const p = place(style, segs);
        const roof = roofOf(p.lines);
        const body = { x: p.x0 + 120, y: roof.y1, vx: 0, vy: 0, onGround: true };
        const { trail, landed } = run(body, p, 400, (i) => (i < 60 ? -1 : 0));
        assert.ok(body.onGround && body.x < p.x0, `${style} ${segs}: in the yard`);
        assert.ok(Math.abs(body.y - p.room.groundY) < 1, `${style} ${segs}: on the yard's ground`);
        assert.equal(landed, true);
        assert.deepEqual(trail.filter((t) => t.x >= p.x0 && t.y > roof.y1 + 2 && t.y < INTERIOR.ceilingY), [], `${style} ${segs}: never inside`);
      }
    }
  });

  it('a jump on the roof top comes back down on it', () => {
    const p = place('cottage');
    const roof = roofOf(p.lines);
    const body = { x: p.x0 + 400, y: roof.y1, vx: 0, vy: 0, onGround: true };
    const { trail } = run(body, p, 120, () => 0, { jumpAt: 1 });
    assert.ok(Math.min(...trail.map((t) => t.y)) < roof.y1 - 60);
    assert.ok(Math.min(...trail.map((t) => t.y)) >= p.worldT);
    assert.ok(body.onGround && Math.abs(body.y - roof.y1) < 1);
  });
});

describe('#1081 roof tops: the scene wears the house\'s own', () => {
  const engineFor = (ctx) => {
    const base = { PIXI: pixi, entityLayer: new Display(), fxLayer: new Display(), spawnGarden: () => null, homeContext: () => ctx };
    return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' || String(k).startsWith('spawn') ? undefined : new Display()) });
  };

  it('a visitor sees the owner\'s style\'s roof top and walks its line; a visited lot house keeps the beam frame', () => {
    // A home keeps its Glitch house; a Quarter lot's house it picked rides beside it (home.lotHouse).
    const lot = { street: 'LIF101', lot: 1, sprite: Object.keys(QUARTER_HOUSES)[0] };
    for (const [house, want, lotHouse] of [[{ chassis: 'orient' }, 'orient'], [{ chassis: 'tipi' }, 'tipi'], [null, 'cottage'], [{ chassis: 'bone' }, null, lot]]) {
      const view = { owner: { id: 7, name: 'Owner' }, home: { style: 'meadow', house, ...(lotHouse ? { lotHouse } : {}) }, homes: { cult: { items: [] }, backYard: { items: [] }, decor: { wallSegments: 9, placed: [] } } };
      const scene = visitorHomeScene(engineFor({}), view, 'interior');
      const room = scene.background.room;
      assert.equal(room.roofTop?.style ?? null, want, JSON.stringify(house));
      const roof = scene.platforms.find((l) => l.id === 'home-roof');
      assert.equal(roof.y1, room.roofY);
      assert.equal(scene.background.barriers.some((b) => b.id === 'home-roof-end'), want !== null);
    }
  });

  it('I745: a taller house wears it on its top floor alone, the sky over it, and a flat house none', () => {
    const flat = { street: 'LIF101', lot: 1, sprite: Object.keys(LOT_HOUSE_ROOFS)[0] };
    for (const n of [2, 3]) {
      for (const lotHouse of [null, flat]) {
        const walks = !lotHouse;
        const house = { chassis: 'orient' };
        const upper = Array.from({ length: n - 1 }, () => ({ wallSegments: 9, placed: [] }));
        const links = upper.map((_, i) => ({ floor: i, up: 3 + i, down: 1, upX: 600, downX: 300 }));
        const view = { owner: { id: 7, name: 'Owner' }, home: { style: 'meadow', house, ...(lotHouse ? { lotHouse } : {}) }, homes: { cult: { items: [] }, backYard: { items: [] }, decor: { wallSegments: 9, placed: [] }, floors: { upper, links } } };
        for (let floor = 0; floor < n; floor += 1) {
          const scene = visitorHomeScene(engineFor({}), view, 'interior', { floor });
          const bg = scene.background;
          const label = `${lotHouse ? 'flat lot' : 'orient'} ${floor} of ${n}`;
          const roof = scene.platforms.find((l) => l.id === 'home-roof');
          assert.equal(Boolean(roof), walks && floor === n - 1, label);
          if (!roof) continue;
          assert.equal(bg.room.roofTop.style, 'orient');
          assert.equal(typeof bg.setSkyLook, 'function');
          assert.ok(bg.cameraTopReach >= 300 && bg.worldTop < 0, label);
          // Outdoors over the roof line only: never in the room, whatever its x.
          const at = (x, y) => homePlaceAt(bg.homePlace, { houseX: bg.houseX, outsideX: bg.outsideX, roofY: bg.room.roofY, x, y });
          assert.deepEqual([at(500, bg.room.roofY), at(500, 620), at(5, 620)], ['yard', 'room', 'room'], label);
        }
      }
    }
  });

  it('the owner\'s scene asks the house the street shows (homes-feature roofTopOf)', () => {
    const src = readFileSync(join(root, 'public/js/features/homes-feature.js'), 'utf8');
    assert.match(src, /return ctx\.lotHouse \? shownOwnHouse\(engine\) : houseOf\(ctx\.house \|\| ctx\.style \|\| 'meadow'\);/);
    assert.match(src, /roof: roofTopOf\(engine(?:, opts)?\),/);
    assert.match(src, /const room = shellRoom\(opts, engine\);/);
  });
});
