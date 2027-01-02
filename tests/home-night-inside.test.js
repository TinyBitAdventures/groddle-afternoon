/**
 * Homes at night darken only inside (Austin 2026-12-09, at 11:30 PM on a thatch-roofed house's roof with
 * ?homenight=1): the dark was a half-plane from the house's x on, so the open sky over the house was darker
 * than the sky over the yard (a vertical seam), and the avatar on the roof was under it with its lift (a
 * purple halo). Now the dark is the room's inside only (js/home-night.js homeNightScope's area).
 *
 * - The area, from each scene's own geometry: a one-floor house past its back yard (with and without a roof
 *   top), a Tower's top floor (its dark cap above), the treehouse and the apartment past their ledges: no
 *   point over the roof line (or the room's top) and none in the yard or on the ledge is inside; the room is.
 * - Roofs keep the outdoor night too (Austin 2026-12-09: "I'd like the roofs to also stay light as the
 *   outdoors"): no point on a house's roof top (any style), its plain beam's top rail or the basement under
 *   it is inside, nor any of the treehouse's log ends (its ring, its roof's, its eave's); the attic, the deck
 *   and the round room are.
 * - The lift: removed (no blurry radial halo around avatars anywhere, inside or outside).
 * - The light map on the vendored Pixi: every texel over the roof line and over the yard is the open air's
 *   own colour (the Dametime atmosphere's, so the sky keeps the world's night with no seam), the room's are
 *   dark, the soft step lies inside the room, a lamp out in the yard lights nothing, and the map says what
 *   it covers (game.js keeps the atmosphere off exactly that). Lite (an eighth) the same.
 * Run: node --test tests/home-night-inside.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

import { homeNightAmbient, homeNightGrid, homeNightInside, homeNightScope, insideHomeNight, outsideInk } from '../public/js/home-night.js?v=9f1e9808';
import { roomPieces } from '../public/js/home-wallpaper.js?v=95782d61';
import { INTERIOR } from '../public/js/home-decor.js?v=17036bfa';
import { TREEHOUSE, TREEHOUSE_GROUND_DECK, TREEHOUSE_GROUND_FOOT_DY, treehouseInside, treehouseNightInside, treehouseRoof } from '../public/js/treehouse.js?v=fa707e58';
import { APARTMENT } from '../public/js/apartment.js?v=ad662d81';

const ROOT = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

const HOUSE = { walls: Array(7).fill('creamy_stripes'), floor: 'woodpanel', ceiling: 'whitewood_ceiling' };
const TOWER = { layout: 'tower', walls: [], wall: 'creamy_stripes', floor: 'woodpanel', ceiling: 'whitewood_ceiling' };
/** The back yard's width the demo house stands past (homes-feature houseX0: homeStreetLayout(backCult).houseX). */
const YARD_W = 750;

/** A one-floor house past its back yard, as homes-feature interiorBackground({ yard: true }) draws it. */
function yardHouse(roof) {
  const room = roomPieces(HOUSE, { floorY: INTERIOR.floorY, leftOpen: true, above: null, roof });
  return { street: { homePlace: 'yard' }, view: { houseX: YARD_W, room, house: { y: 0 } }, room };
}
const scopeOf = ({ street, view }) => homeNightScope(street, { houseX: view.houseX, outsideX: view.outsideX, houseY: view.house?.y, room: view.room, inside: view.nightInside });

/** Is (x, y) inside a flat [x, y, ...] outline (even-odd)? */
function inPoly(pts, x, y) {
  let inside = false;
  for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
    const [xi, yi, xj, yj] = [pts[i], pts[i + 1], pts[j], pts[j + 1]];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Every point on a grid over the scene that the dark takes in. */
function insidePoints(area, { l, r, t, b }, step = 10) {
  const out = [];
  for (let x = l; x <= r; x += step) for (let y = t; y <= b; y += step) if (insideHomeNight(area, x, y)) out.push([x, y]);
  return out;
}

describe('homes at night: only the inside of a room darkens', () => {
  for (const roof of ['cottage', 'frog', 'hominid', 'firebog', 'bone', null]) {
    it(`a one-floor house past its back yard (${roof ? `${roof} roof top` : 'plain beam frame'}): nothing on the roof or over it, nothing in the yard or the basement`, () => {
      const s = yardHouse(roof);
      const { area } = scopeOf(s);
      const roofY = s.room.roofY;
      assert.ok(Number.isFinite(roofY), 'the house has a roof line');
      assert.equal(area.t, s.room.insideTop, 'the dark starts under the roof');
      assert.ok(area.t > roofY, 'well under the roof line');
      assert.equal(area.l, YARD_W, 'and at the house\'s outer wall');
      assert.equal(area.b, s.room.insideBottom, 'and stops at the floor frame\'s foot');
      assert.equal(area.b, s.room.bound);
      const pts = insidePoints(area, { l: -200, r: YARD_W + s.room.width + 400, t: roofY - 600, b: 1000 });
      assert.ok(pts.length > 1000, 'the room darkens');
      assert.equal(pts.filter(([, y]) => y <= roofY).length, 0, 'no point on or over the roof line');
      assert.equal(pts.filter(([x]) => x < YARD_W).length, 0, 'no point in the back yard');
      // The roof: every roof top piece (the eave, the middles, the closing feature) and the plain beam's top rail.
      const roofPieces = s.room.pieces.filter((p) => p.layer === 'roof');
      assert.equal(roofPieces.length > 0, Boolean(roof), 'a roof top where the style has one');
      for (const p of roofPieces) {
        assert.equal(pts.filter(([x, y]) => x >= YARD_W + p.x && x <= YARD_W + p.x + p.w && y >= p.y && y < p.y + p.h).length, 0, `nothing on the roof top's ${p.piece}`);
      }
      const atticTop = s.room.frameTop - 208;
      assert.equal(insideHomeNight(area, YARD_W + 300, atticTop + 10), false, 'the attic art\'s top rail is the roof\'s beam');
      assert.equal(insideHomeNight(area, YARD_W + 300, s.room.bound + 20), false, 'the basement under the floor');
      // The avatar: on the roof (feet on the line), up in a jump, in the yard, in the room, in the attic.
      const mid = YARD_W + s.room.width / 2;
      assert.equal(insideHomeNight(area, mid, roofY), false, 'standing on the roof: no lift');
      assert.equal(insideHomeNight(area, mid, roofY - 80), false, 'jumping on the roof: no lift');
      assert.equal(insideHomeNight(area, YARD_W - 300, INTERIOR.floorY + 37), false, 'in the yard: no lift');
      assert.equal(insideHomeNight(area, mid, INTERIOR.floorY), true, 'in the room: the lift');
      assert.equal(insideHomeNight(area, mid, s.room.atticFloorY), true, 'in the attic: the lift');
    });
  }

  it('a two-floor house\'s ground floor past its yard: up to the floor above\'s top, never the sky over it; its top floor up to under the attic\'s top rail', () => {
    const upper = { walls: Array(7).fill('creamy_stripes'), floor: 'woodpanel', ceiling: 'whitewood_ceiling' };
    const room = roomPieces(HOUSE, { floorY: INTERIOR.floorY, leftOpen: true, above: upper });
    const { area } = homeNightScope({ homePlace: 'yard' }, { houseX: YARD_W, room });
    assert.equal(room.roofY, undefined);
    assert.equal(area.t, room.top);
    assert.equal(insideHomeNight(area, YARD_W + 300, room.top - 1), false);
    assert.equal(insideHomeNight(area, YARD_W - 1, INTERIOR.floorY), false);
    // The top floor (a room scene with its attic, no yard): the attic darkens, its top rail (the roof's beam) does not.
    const top = roomPieces(upper, { floorY: INTERIOR.floorY });
    const over = homeNightScope({ homePlace: 'room' }, { houseX: 0, room: top }).area;
    assert.equal(over.t, top.top + 24, 'under the attic art\'s top rail');
    assert.equal(insideHomeNight(over, 300, top.top + 10), false, 'the rail');
    assert.equal(insideHomeNight(over, 300, top.atticFloorY), true, 'in the attic');
    assert.equal(insideHomeNight(over, 300, INTERIOR.floorY), true, 'in the room');
  });

  it('a Tower\'s top floor: the room up to its top frame, never the cap (the roof) over it; a floor with one above takes that floor in', () => {
    const top = roomPieces(TOWER, { floorY: INTERIOR.floorY, cap: true });
    assert.ok(top.cap, 'the top floor has its dark cap');
    const { area } = homeNightScope({ homePlace: 'room' }, { houseX: 0, room: top });
    assert.equal(area.t, top.cap.bottom, 'the dark stops at the top frame, where the cap starts');
    assert.equal(area.l, 0);
    assert.equal(area.r, top.width);
    const pts = insidePoints(area, { l: -700, r: top.width + 700, t: top.cap.bottom - 900, b: 1000 });
    assert.ok(pts.length > 1000);
    assert.equal(pts.filter(([, y]) => y <= top.cap.bottom).length, 0, 'nothing in the cap');
    assert.equal(pts.filter(([x]) => x < 0 || x > top.width).length, 0, 'nothing on the timber past the ends');
    const lower = roomPieces(TOWER, { floorY: INTERIOR.floorY, above: { state: TOWER } });
    const below = homeNightScope({ homePlace: 'room' }, { houseX: 0, room: lower }).area;
    assert.equal(below.t, lower.top, 'a lower floor takes the floor above it in (it is inside the Tower)');
    assert.ok(below.t < area.t);
  });

  it('the treehouse past its back ledge: the round room inside its log ring, never a log end, the roof, the ledge or the yard under it', () => {
    const T = TREEHOUSE;
    const R = treehouseRoof();
    const homes = read('public/js/features/homes-feature.js');
    // The scene says where its inside is (homes-feature treehouseScene), from its own geometry (js/treehouse.js)
    // intersected with the room art's alpha (#1150: the round window stays outdoor night).
    assert.match(homes, /root\.nightInside = \{ \.\.\.treehouseNightInside\(INTERIOR\.floorY, groundHouse\), shapes: \[art, \.\.\.root\.edges, roof\.wall\] \};/);
    const inside = treehouseNightInside(INTERIOR.floorY, false);
    assert.deepEqual(inside.polys.slice(0, -1), treehouseInside(INTERIOR.floorY).polys, 'hanging: the room inside its log ring, and the store under its deck (I883)');
    const scope = homeNightScope({ homePlace: 'balcony' }, { houseX: T.x0, outsideX: T.back.wallX, room: roomPieces(HOUSE, { floorY: INTERIOR.floorY }), inside });
    assert.equal(scope.edge, T.back.wallX);
    assert.deepEqual(scope.polys, inside.polys, 'the dark is the room\'s outline');
    const dark = (x, y) => insideHomeNight(scope.area, x, y) && scope.polys.some((p) => inPoly(p, x, y));
    // Every log end: the roof's (its middle and its inner half), the eave's past the art's cut, and the art's own (roof.ends, art px).
    for (const log of R.logs) {
      assert.equal(dark(log.x, log.y), false, `the roof's log end at (${log.x}, ${log.y})`);
      assert.equal(dark(log.x, log.y + log.h / 2 - 1), false, 'just over its foot');
    }
    for (const end of T.roof.ends) {
      const [x0, y0, x1, y1] = end.box;
      assert.equal(dark((x0 + x1) / 2, T.artTop + (y0 + y1) / 2), false, `the art's log end ${end.name}`);
    }
    assert.ok(R.top < scope.area.t, 'nothing over the roof');
    assert.equal(dark(T.x0 + 200, R.top - 1), false, 'over the roof');
    // The room: the deck's walk from door to door, the round wall's middle (its window), the wall drawn on past the cut.
    for (let x = T.walkLeft; x <= T.walkRight; x += 25) assert.equal(dark(x, INTERIOR.floorY + 4), true, `the deck at ${x}`);
    for (let x = 430; x <= 1170; x += 20) assert.ok(dark(x, 700) && dark(x, 823), `the store under the deck at ${x}`);
    assert.equal(dark(T.roof.cx, T.artTop + 100), true, 'the round wall');
    assert.equal(dark(T.artW + T.edge.w / 2, INTERIOR.floorY - 150), true, 'the wall past the cut');
    assert.equal(dark(T.artW + 200, T.artTop + T.roof.eave.y), false, 'the eave over it');
    // The lift: the room's box, past the ledge's edge.
    assert.equal(homeNightInside(scope, T.back.wallX - 20, INTERIOR.floorY), false, 'on the ledge: no lift');
    assert.equal(homeNightInside(scope, 300, T.yard.floorY), false, 'in the yard under the room: no lift');
    assert.equal(homeNightInside(scope, T.x0 + 200, INTERIOR.floorY), true, 'in the room: the lift');
  });

  it('a Ground treehouse (lane treeq): the dark stops at the forest floor in front of the room\'s underside', () => {
    const homes = read('public/js/features/homes-feature.js');
    // The forest floor drawn in front of the underside (treehouse-ground-foot) starts where the dark stops, but for the hollow in it (I883).
    assert.match(homes, /treehouseStoreEarth\(PIXI, \{ top: INTERIOR\.floorY \+ TREEHOUSE_GROUND_FOOT_DY,/);
    const inside = treehouseNightInside(INTERIOR.floorY, true);
    const ring = treehouseInside(INTERIOR.floorY);
    const foot = INTERIOR.floorY + TREEHOUSE_GROUND_FOOT_DY;
    assert.ok(inside.polys.slice(0, -1).every((p) => p.every((v, i) => !(i % 2) || v <= foot)), 'nothing of the room itself under the earth\'s top');
    assert.deepEqual(inside.polys[0], ring.polys[0].map((v, i) => (i % 2 ? Math.min(v, foot) : v)), 'the same room inside its log ring');
    const dark = (x, y) => insideHomeNight(inside.area, x, y) && inside.polys.some((p) => inPoly(p, x, y));
    for (let x = 430; x <= 1170; x += 20) assert.ok(dark(x, 700) && dark(x, 823), `the store in its hollow at ${x}`);
    assert.ok(!dark(100, 700) && !dark(250, 830) && !dark(700, 890) && !dark(1340, 830), 'the earth round it is the yard\'s open air');
    assert.equal(ring.polys.filter((p) => p[0] === 0).length, 1, 'one outline starts at the art\'s left end: the deck');
    assert.ok(inside.polys.every((p) => p.every((v, i) => i % 2 || v >= TREEHOUSE_GROUND_DECK.foot)), 'nothing left of the deck\'s rounded end (the yard in front)');
    assert.deepEqual(inside.polys.find((p) => p.length === 10).slice(0, 2), [TREEHOUSE_GROUND_DECK.top, INTERIOR.floorY], 'the deck from its rounded end at the walk line');
    assert.equal(inside.area.l, TREEHOUSE_GROUND_DECK.foot);
    assert.equal(homeNightInside(homeNightScope({ homePlace: 'balcony' }, { houseX: TREEHOUSE.x0, outsideX: TREEHOUSE.back.wallX, inside }), 10, INTERIOR.floorY), false, 'in the yard at the door: no lift');
    const scope = homeNightScope({ homePlace: 'balcony' }, { houseX: TREEHOUSE.x0, outsideX: TREEHOUSE.back.wallX, inside });
    assert.equal(homeNightInside(scope, TREEHOUSE.x0 + 200, INTERIOR.floorY), true, 'in the room: the lift');
    assert.equal(homeNightInside(scope, TREEHOUSE.x0 + 200, 900), false, 'on the forest floor in front of the room');
  });

  it('the apartment past its balcony: from the room on, down to its foot (the tower\'s wall under it is open air)', () => {
    const A = APARTMENT;
    const homes = read('public/js/features/homes-feature.js');
    assert.match(homes, /root\.nightInside = \{ area: \{ l: A\.wallLeft, t: A\.roomTop, b: A\.roomBottom \}, polys: \[apartmentInsidePoly\(\)\] \};/);
    const scope = homeNightScope({ homePlace: 'balcony' }, { houseX: A.x0, outsideX: A.wallLeft, inside: { area: { l: A.wallLeft, t: A.roomTop, b: A.roomBottom } } });
    assert.equal(homeNightInside(scope, A.x0 - 50, INTERIOR.floorY), false, 'the balcony');
    assert.equal(homeNightInside(scope, A.x0 + 100, A.roomTop - 20), false, 'exterior wall above ceiling');
    assert.equal(homeNightInside(scope, A.x0 + 100, A.roomBottom + 10), false, 'exterior wall under the floor beam');
    assert.equal(homeNightInside(scope, A.x0 + 100, INTERIOR.floorY), true);
  });

  it('a party space with no room drawn is the whole place, as before', () => {
    const { area } = homeNightScope({ hubId: '108' });
    assert.deepEqual(area, { l: -Infinity, t: -Infinity, r: Infinity, b: Infinity });
    assert.equal(homeNightInside(homeNightScope({ hubId: '108' }), 10, 10), true);
  });

  it('game.js hands the scene\'s geometry over and keeps the atmosphere off what the map covers', () => {
    const game = read('public/game.js');
    const tick = game.slice(game.indexOf('function tickHomeNight()'), game.indexOf('globalThis.groddleHomeNight'));
    assert.match(tick, /room: bgLayer\?\.room, inside: bgLayer\?\.nightInside/);
    assert.match(tick, /\n {4}scope,\n/);
    assert.match(tick, /outside: homeNightOutside\(\),/);
    assert.match(tick, /shapeAtmosphere\(st\.active \? st\.rect : null\)/);
    assert.doesNotMatch(tick, /scope\??\.edge/);
  });
});

/* ------------------------------------------------------------------ */
/* The light map on the vendored Pixi                                  */
/* ------------------------------------------------------------------ */

function loadPixi() {
  const g = { console, setTimeout, clearTimeout, navigator: { userAgent: 'node' }, performance };
  g.window = g;
  g.self = g;
  g.globalThis = g;
  vm.createContext(g);
  vm.runInContext(read('public/vendor/pixi/pixi-8.23.0.min.js'), g);
  return g.PIXI;
}

const parse = (s) => {
  const m = /rgba?\(([^)]+)\)/.exec(s);
  const p = m[1].split(',').map(Number);
  return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
};

/** A canvas whose 2D context keeps its pixels: plain fills, and radial gradients added ('lighter') as their middle colour, inside their radius. */
function fakeDoc() {
  const canvases = [];
  return {
    canvases,
    createElement() {
      const c = {
        width: 0,
        height: 0,
        px: null,
        getContext() {
          if (!c.px || c.px.length !== c.width * c.height * 3) c.px = new Float64Array(c.width * c.height * 3);
          const ctx = {
            globalCompositeOperation: 'source-over',
            fillStyle: null,
            createRadialGradient(x0, y0, r0, x1, y1, r1) {
              const stops = [];
              return { x: x1, y: y1, r: r1, stops, addColorStop: (o, col) => stops.push([o, col]) };
            },
            fillRect(x, y, w, h) {
              const f = ctx.fillStyle;
              for (let j = Math.max(0, Math.floor(y)); j < Math.min(c.height, Math.ceil(y + h)); j++) {
                for (let i = Math.max(0, Math.floor(x)); i < Math.min(c.width, Math.ceil(x + w)); i++) {
                  let col = typeof f === 'string' ? parse(f) : null;
                  if (!col) {
                    const d = Math.hypot(i + 0.5 - f.x, j + 0.5 - f.y) / f.r;
                    col = d < 1 ? parse(f.stops[0][1]).map((v, k) => (k < 3 ? v * (1 - d) : 1)) : [0, 0, 0, 0];
                  }
                  for (let k = 0; k < 3; k++) {
                    const at = (j * c.width + i) * 3 + k;
                    c.px[at] = ctx.globalCompositeOperation === 'lighter' ? Math.min(255, c.px[at] + col[k] * col[3]) : col[k];
                  }
                }
              }
            },
            save() {}, restore() {}, translate() {}, scale() {},
          };
          return ctx;
        },
      };
      canvases.push(c);
      return c;
    },
  };
}

describe('homes at night: the light map keeps the open air the world\'s own night', () => {
  for (const lite of [false, true]) {
    it(`over the roof and the yard the map is the atmosphere's colour, in the room the dark${lite ? ' (lite)' : ''}`, async () => {
      const PIXI = loadPixi();
      globalThis.PIXI = PIXI;
      const { createHomeNightView, enableHomeNight, markHomeLight } = await import(`../public/js/home-night.js?fresh=inside${lite ? 'lite' : ''}`);
      enableHomeNight(true);
      const world = new PIXI.Container();
      const bg = new PIXI.Container();
      const entities = new PIXI.Container();
      const fx = new PIXI.Container();
      world.addChild(bg, entities, fx);
      const lamp = (x, y) => {
        const box = new PIXI.Container();
        const spr = new PIXI.Sprite(new PIXI.Texture({ source: new PIXI.TextureSource({ width: 66, height: 182 }) }));
        spr.anchor.set(0.5, 1);
        box.addChild(spr);
        box.x = x;
        box.y = y;
        bg.addChild(box);
        assert.ok(markHomeLight(PIXI, box, spr, 'furniture_floorlamp', '83'));
        return box;
      };
      const s = yardHouse('cottage');
      const roofY = s.room.roofY;
      const houseR = YARD_W + s.room.width;
      lamp(YARD_W + 160, INTERIOR.floorY); // just inside the house's left wall, its pool reaching the yard
      lamp(YARD_W + 520, INTERIOR.floorY); // under the roof, its pool reaching up through it
      lamp(300, INTERIOR.floorY + 37); // out in the yard
      const doc = fakeDoc();
      let t = 0;
      const makeTexture = (cv) => new PIXI.Texture({ source: new PIXI.TextureSource({ width: cv.width, height: cv.height }) });
      const view = createHomeNightView({ PIXI, world, before: fx, doc, now: () => t, makeTexture });
      const scope = scopeOf(s);
      const { area } = scope;
      // The dark's top is under the roof top (Austin 2026-12-09: roofs keep the outdoor night), its foot the floor frame's.
      const roofFoot = area.t;
      const foot = area.b;
      const bounds = { l: 0, r: houseR, t: -320, b: s.room.bottom };
      const atmo = { color: [18, 28, 68], opacity: 0.3 };
      const onRoof = { x: YARD_W + 400, y: roofY };
      const inRoom = { x: YARD_W + 400, y: INTERIOR.floorY };
      const st = view.update({ active: true, hour: 23.5, scope, bounds, outside: atmo, avatars: [onRoof], lite });
      assert.equal(st.active, true);
      assert.equal(st.lights, 2, 'the two lamps in the room, not the one in the yard');
      assert.equal(st.lifts, 0, 'no lift for the avatar on the roof');
      assert.equal(view.host.children.find((c) => c.label === 'home-night-lifts').children.length, 0);
      t += 300;
      const withRoom = view.update({ active: true, hour: 23.5, scope, bounds, outside: atmo, avatars: [onRoof, inRoom], lite });
      assert.equal(withRoom.lifts, 0, 'no blurry lift blob around avatars even inside the room');
      assert.equal(view.host.children.find((c) => c.label === 'home-night-lifts').children.length, 0);

      const dark = view.host.children.find((c) => c.label === 'home-night-dark');
      const c = doc.canvases.find((x) => x.px && x.width > 20);
      const grid = homeNightGrid(area, bounds, lite ? 8 : 4);
      assert.equal(c.width, grid.x.count);
      assert.equal(c.height, grid.y.count);
      assert.ok(Math.abs(dark.x - grid.x.origin) < 1e-9 && Math.abs(dark.width - c.width * grid.x.step) < 1e-6, 'the sprite sits on the grid');
      assert.deepEqual(st.rect, { x: dark.x, y: dark.y, w: dark.width, h: dark.height }, 'the map says what it covers');
      assert.ok(st.rect.x < YARD_W - grid.x.step && st.rect.x + st.rect.w > houseR + grid.x.step && st.rect.y < roofFoot - grid.y.step, 'it covers the room and a little open air round it');
      assert.ok(st.rect.y + st.rect.h > foot + grid.y.step, 'and under its floor frame');
      assert.ok(st.rect.x > bounds.l && st.rect.y > roofY, 'not the yard or the sky over the roof (the atmosphere washes those)');

      const ink = outsideInk(atmo.color, atmo.opacity);
      const ambient = homeNightAmbient(23.5);
      const texel = (i, j) => [0, 1, 2].map((k) => c.px[(j * c.width + i) * 3 + k]);
      // Texel i's middle in world px; the texture's linear filter blends between middles, so a texel whose
      // middle is on or past an edge, and every texel nearer the open air, must be the open air's own colour.
      const midX = (i) => grid.x.origin + (i + 0.5) * grid.x.step;
      const midY = (j) => grid.y.origin + (j + 0.5) * grid.y.step;
      let open = 0;
      let room = 0;
      for (let j = 0; j < c.height; j++) {
        for (let i = 0; i < c.width; i++) {
          const x = midX(i);
          const y = midY(j);
          const px = texel(i, j);
          if (y <= roofFoot + 1e-6 || y >= foot - 1e-6 || x <= YARD_W + 1e-6 || x >= houseR - 1e-6) {
            assert.deepEqual(px, ink, `open air (the roof, the basement, the yard) at (${x.toFixed(1)}, ${y.toFixed(1)}) is the atmosphere's colour`);
            open++;
          } else if (y > roofFoot + grid.y.step && y < foot - grid.y.step && x > YARD_W + grid.x.step && x < houseR - grid.x.step) {
            for (let k = 0; k < 3; k++) assert.ok(px[k] >= ambient[k] - 1e-9, `room at (${x.toFixed(1)}, ${y.toFixed(1)}) dark ${px}`);
            if (px.every((v, k) => v === ambient[k])) room++;
          }
        }
      }
      assert.ok(open > 100 && room > 100, `${open} open-air texels, ${room} room texels`);
      // The soft step lies inside the room: the first dark row's middle is under the roof, within a texel.
      const firstDarkY = midY(grid.y.dark0);
      assert.ok(firstDarkY > roofFoot && firstDarkY <= roofFoot + grid.y.step + 1e-6, `first dark row at ${firstDarkY} under the roof's foot ${roofFoot}`);
      const lastDarkY = midY(grid.y.dark1 - 1);
      assert.ok(lastDarkY < foot && lastDarkY >= foot - grid.y.step - 1e-6, `last dark row at ${lastDarkY} over the floor frame's foot ${foot}`);
      const firstDarkX = midX(grid.x.dark0);
      assert.ok(firstDarkX > YARD_W && firstDarkX <= YARD_W + grid.x.step + 1e-6);
      delete globalThis.PIXI;
    });
  }

  it('by day the open air is the clear atmosphere (white), and the map does not go over the scene twice', () => {
    assert.deepEqual(outsideInk([255, 255, 255], 0), [255, 255, 255]);
    assert.deepEqual(outsideInk([18, 28, 68], 0.3), [184, 187, 199]);
    const area = { l: 750, t: -66, r: 1800, b: Infinity };
    const g = homeNightGrid(area, { l: 0, r: 1800, t: -320, b: 800 }, 4);
    const mid = (ax, i) => ax.origin + (i + 0.5) * ax.step;
    assert.ok(Math.abs(mid(g.x, g.x.dark1) - area.r) < 1e-6, 'the house\'s right end is an edge: its texel is the open air\'s');
    assert.ok(Math.abs(mid(g.x, g.x.dark0 - 1) - area.l) < 1e-6 && Math.abs(mid(g.y, g.y.dark0 - 1) - area.t) < 1e-6, 'the wall and the roof line are edges');
    assert.equal(g.y.dark1, g.y.count, 'no edge under the house: the dark runs to the map\'s foot');
    // An open side reaches as far as the camera sees past the bounds (a wide view), a closed one does not need to.
    const wide = homeNightGrid(area, { l: 0, r: 1800, t: -320, b: 800 }, 4, { x: 1400, y: 900 });
    assert.ok(mid(wide.y, wide.y.count - 1) >= 800 + 900 - 1e-6, 'under the house: as far down as the view reaches');
    assert.ok(Math.abs(wide.x.origin - g.x.origin) < 1e-9, 'the yard side is the open air\'s anyway');
    assert.equal(homeNightGrid({ l: 0, t: 0, r: 4, b: 4 }, { l: 0, r: 100, t: 0, b: 100 }, 4), null, 'a sliver of room: nothing');
  });
});
