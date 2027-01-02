/**
 * Report #1189 (idea I436; ours, Austin 2026-12-11: "build it"; js/home-campfire.js): a Camp Fire Pit out in
 * the garden yard. Glitch's yards took only Cultivate's classes and its furniture stood indoors; here the
 * Fireplace's Camp Fire Pit style (upgrade 720) may stand on the ground of a yard that is part of the room's
 * place: your treehouse's garden yard and your house's back yard.
 *
 * - The rule: the Camp Fire Pit is the Fireplace's outdoor style; let go over the yard (or carried out by its verb)
 *   it stands on the yard's ground, between the yard's ends. Since Austin's call of 2026-12-13 a Fireplace in any
 *   style goes out and wears its Camp Fire Pit there, and other outdoor styles join it (tests/yard-furniture.test.js);
 *   a piece that stays indoors is refused over the yard.
 * - Its row keeps `yard: true`, saved and loaded with the room (a visitor gets the row whole from the site);
 *   a style that may not stand outdoors comes back in.
 * - Out only with nothing resting on it; out there it holds nothing and keeps its style.
 * - At night, lit, it glows over the yard (home-night's outdoor pool and halo); out, no glow; a light with no
 *   outdoor mark out in the open air still lights nothing.
 *
 * Run: systemd-run --user --scope -q -p MemoryMax=6G -p MemorySwapMax=1G -- node --test tests/campfire-yard-1189.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

import { OUTDOOR_POOL } from '../public/js/home-night.js?v=9f1e9808';
import { OUTDOOR_STYLES, YARD_PIECE_TEXT, goesOutdoors, isYardPiece, overYard, yardSpan, yardStyleFor, yardX } from '../public/js/home-campfire.js?v=70227af3';
import {
  fitYardPieces, furnitureSize, moveFurniture, normalizeHomeDecorState, placeFurniture, restLines, snapPlacement, yardRestY,
} from '../public/js/home-decor.js?v=9f15b655';
import { FURNITURE_UPGRADES } from '../public/js/furniture-upgrades-data.js?v=73f8e49c';
import { TREEHOUSE, treehouseBackGate, treehouseYard } from '../public/js/treehouse.js?v=fa707e58';
import { SITE_DIR, HAS_SITE } from '../tools/repos.mjs';

const ROOT = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const PIT = '720';

/** The treehouse's yard as homes-feature furnitureYard gives it (room x from TREEHOUSE.x0). */
const treeYard = () => {
  const Y = treehouseYard();
  const gate = treehouseBackGate();
  return yardSpan({ left: gate.x + gate.half, right: Math.min(Y.right, TREEHOUSE.back.wallX), y: Y.floorY }, TREEHOUSE.x0);
};

const room = () => normalizeHomeDecorState({ layout: 'house', wallSegments: 8, starterKit: true, storage: { furniture_fireplace: 2, furniture_chair: 1 } });

describe('#1189 the rule: the Camp Fire Pit is the Fireplace outdoors', () => {
  it('the Camp Fire Pit (720) and outdoor-ready Fireplaces keep their look outdoors; indoor Fireplaces wear 720 there (#1334)', () => {
    assert.equal(FURNITURE_UPGRADES.furniture_fireplace.upgrades[PIT].name, 'Camp Fire Pit');
    assert.equal(FURNITURE_UPGRADES.furniture_fireplace.upgrades[PIT].credits, 0, 'a free style of a Fireplace you own');
    assert.ok(OUTDOOR_STYLES.furniture_fireplace.includes(PIT), 'Camp Fire Pit is outdoor-ready');
    assert.equal(goesOutdoors('furniture_fireplace', PIT), true);
    // Outdoor-ready fireplace styles keep their own look in the yard (#1334).
    for (const id of ['395', '413', '715', '716', '720', '721']) {
      assert.equal(goesOutdoors('furniture_fireplace', id), true, id);
      assert.equal(yardStyleFor('furniture_fireplace', id), id, id);
    }
    // Indoor-only fireplace styles wear the Camp Fire Pit (720) outdoors and restore indoors.
    for (const id of ['', '269', '713', '714', '717', '719']) {
      assert.equal(goesOutdoors('furniture_fireplace', id), true, id);
      assert.equal(yardStyleFor('furniture_fireplace', id), PIT, id);
    }
    assert.equal(goesOutdoors('furniture_chair', ''), false);
  });

  it('the treehouse yard: from past the Back Gate to the round wall, on the yard floor', () => {
    const y = treeYard();
    const gate = treehouseBackGate();
    assert.ok(y.left > gate.x + gate.half - TREEHOUSE.x0, 'past the Back Gate');
    assert.ok(y.right + TREEHOUSE.x0 < TREEHOUSE.back.wallX, 'short of the round wall');
    assert.equal(y.y, treehouseYard().floorY);
    assert.equal(overYard(y, y.right), true);
    assert.equal(overYard(y, y.right + 1), false);
    assert.equal(yardX(y, -99999, 80), y.left + 80);
    assert.equal(yardX(y, 99999, 80), y.right - 80);
  });

  it('it keeps clear of the yard\'s cultivations (the garden and the Patches), at the nearest clear spot', () => {
    const y = yardSpan({ left: -1700, right: 60, y: 960, spans: [{ x1: -1000, x2: -600 }, { x1: -520, x2: -430 }] }, 100);
    assert.deepEqual(y.blocked, [{ l: -1100, r: -700 }, { l: -620, r: -530 }]);
    assert.equal(yardX(y, -300, 80), -300, 'clear ground: where it is let go');
    assert.equal(yardX(y, -900, 80), -1100 - 80 - 8, 'over the garden: beside it, the nearer side');
    assert.equal(yardX(y, -760, 80), -530 + 88, 'between two with no room between: the nearest spot that fits');
    assert.equal(yardX(y, -575, 80), -530 + 88, 'over a Patch: past it');
  });
});

describe('#1189 setting it out and bringing it in', () => {
  it('a Camp Fire Pit let go over the yard stands on its ground; a plain Fireplace goes out as one; a chair is refused there', () => {
    const st = room();
    const yard = treeYard();
    const at = { x: -900, y: 900, yard };
    const pit = snapPlacement(st, 'furniture_fireplace', at, null, PIT);
    assert.equal(pit.yard, true);
    assert.equal(pit.x, -900);
    assert.equal(pit.y, yardRestY(yard, 'furniture_fireplace', PIT));
    assert.ok(pit.y > yard.y - 40 && pit.y < yard.y + 40, `on the yard's ground (${pit.y} by ${yard.y})`);
    // Austin 2026-12-13: a plain Fireplace goes out too, wearing its Camp Fire Pit there.
    const plain = snapPlacement(st, 'furniture_fireplace', at, null, '');
    assert.equal(plain.yard, true);
    assert.equal(plain.upgradeId, PIT);
    // A chair stays indoors: the room's spot, refused there with its reason.
    const chair = snapPlacement(st, 'furniture_chair', at);
    assert.equal(chair.yard, undefined);
    assert.equal(chair.yardRefused, 'indoor');
    assert.equal(chair.msg, YARD_PIECE_TEXT.staysIndoors);
    // Over the room it is a room piece as ever.
    assert.equal(snapPlacement(st, 'furniture_fireplace', { x: 600, yard }, null, PIT).yard, undefined);
  });

  it('carried out and back in: the row keeps yard while out, loses it inside; kept between the yard\'s ends', () => {
    const st = room();
    const yard = treeYard();
    const row = placeFurniture(st, {}, 'furniture_fireplace', { x: 500 }, { from: 'storage' }).item;
    row.upgradeId = PIT;
    const half = Math.ceil(furnitureSize('furniture_fireplace', PIT).w / 2);
    assert.equal(moveFurniture(st, row.id, { x: -5000, yard }).ok, true);
    assert.equal(isYardPiece(row), true);
    assert.equal(row.x, yard.left + half, 'not past the Back Gate');
    assert.equal(row.plat, undefined, 'no room plat out there');
    assert.deepEqual(restLines(row), [], 'out there it holds nothing');
    assert.equal(moveFurniture(st, row.id, { x: 700 }).ok, true);
    assert.equal(isYardPiece(row), false);
    assert.ok(row.x >= 150 && row.y < 700, 'back on the room\'s floor');
  });

  it('placed straight from storage over the yard (a styled one) it goes out too', () => {
    const st = normalizeHomeDecorState({ layout: 'house', wallSegments: 8, starterKit: true, storage: { furniture_fireplace: 1 }, styles: { furniture_fireplace: [{ upgradeId: PIT }] } });
    const res = placeFurniture(st, {}, 'furniture_fireplace', { x: -700, yard: treeYard() }, { style: 0 });
    assert.equal(res.ok, true);
    assert.equal(res.item.upgradeId, PIT);
    assert.equal(res.item.yard, true);
  });

  it('not out while something rests on it', () => {
    const st = room();
    const row = placeFurniture(st, {}, 'furniture_fireplace', { x: 500 }, { from: 'storage' }).item;
    row.upgradeId = PIT;
    st.placed.push({ id: 99, classTsid: 'furniture_tabledeco', slot: 'floor', x: 500, y: 520, facingRight: true, z: 9, on: row.id });
    const res = moveFurniture(st, row.id, { x: -900, yard: treeYard() });
    assert.equal(res.ok, false);
    assert.equal(res.msg, YARD_PIECE_TEXT.notEmpty);
    assert.equal(isYardPiece(row), false);
  });
});

describe('#1189 saved with the room, shown to visitors', () => {
  it('the save round trip keeps it out in the yard where it stood; a style that may not go out comes back in', () => {
    const st = room();
    const yard = treeYard();
    const row = placeFurniture(st, {}, 'furniture_fireplace', { x: 500 }, { from: 'storage' }).item;
    row.upgradeId = PIT;
    row.lit = true;
    moveFurniture(st, row.id, { x: -600, yard });
    const loaded = normalizeHomeDecorState(JSON.parse(JSON.stringify(st)));
    const back = loaded.placed.find((r) => r.id === row.id);
    assert.equal(back.yard, true);
    assert.equal(back.x, -600, 'fitPlacements leaves a yard piece where it stood');
    assert.equal(back.y, row.y);
    assert.equal(back.lit, true, 'lit or out, as the owner left it');
    // A row out there in another style (by hand) loads back into the room.
    const odd = normalizeHomeDecorState(JSON.parse(JSON.stringify({ ...st, placed: [{ ...row, upgradeId: '269' }] })));
    assert.equal(odd.placed[0].yard, undefined);
    assert.ok(odd.placed[0].x >= 150);
  });

  it('fitYardPieces stands it on the yard shown now (a Ground treehouse\'s yard is at the room\'s floor)', () => {
    const st = room();
    const row = placeFurniture(st, {}, 'furniture_fireplace', { x: 500 }, { from: 'storage' }).item;
    row.upgradeId = PIT;
    moveFurniture(st, row.id, { x: -600, yard: treeYard() });
    const ground = { left: -1600, right: -150, y: 620 };
    assert.equal(fitYardPieces(st, ground), 1);
    assert.equal(row.y, yardRestY(ground, 'furniture_fireplace', PIT));
    assert.equal(fitYardPieces(st, ground), 0, 'nothing to move the second time');
    row.upgradeId = '269';
    fitYardPieces(st, ground);
    assert.equal(isYardPiece(row), false, 'restyled by hand: back in the room');
  });

  it('the site hands a visitor the treehouse\'s and the house\'s rows whole (no server change)', { skip: !HAS_SITE && 'no site checkout' }, () => {
    const php = readFileSync(join(SITE_DIR, 'src/Neighbours.php'), 'utf8');
    assert.match(php, /\$out->treehouse = clone self::withoutCabinets\(\$homes->treehouse\);/);
    assert.match(php, /foreach \(\$furniture \? \['decor', 'cult', 'backYard'\]/);
    // withoutCabinets takes only a cabinet's contents and a box's words off a row.
    const body = php.slice(php.indexOf('public static function withoutCabinets'), php.indexOf('public static function homesSlice'));
    assert.doesNotMatch(body, /unset\(\$r->(yard|x|y|lit|upgradeId)\)/);
  });
});

describe('#1189 the game wires it', () => {
  const src = read('public/js/features/homes-feature.js');
  it('the treehouse and the house\'s ground floor have a yard for it; its menu carries it out and in', () => {
    assert.match(src, /function furnitureYard\(\) \{[\s\S]*?if \(inTreehouse\(\)\)[\s\S]*?if \(inHouseOrLot\(\) && roomX0\(\) > 0\)/);
    assert.match(src, /\.\.\.pieceLightRows\(engine, item\), \.\.\.pieceYardRows\(engine, item\)/);
    assert.match(src, /if \(id === YARD_VERB\) return carryYardPiece\(engine, item\.id, !isYardPiece\(item\)\);/);
    assert.match(src, /markHomeLight\(PIXI, box, spr, item\.classTsid, upgradeId, \{ level: fireplaceGlowLevel\(item, lightLevel\), under, outdoor: isYardPiece\(item\) \}\);/);
    assert.match(src, /function pieceStyleRow\(engine, item\) \{\n {2}\/\/ #1189[^\n]*\n {2}if \(isYardPiece\(item\) && !canStyleOutdoors\(item\)\) return null;/);
  });
});

function loadPixi() {
  const g = { console, performance, setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask, URL, Promise };
  g.globalThis = g;
  g.self = g;
  g.window = g;
  g.navigator = { userAgent: 'node' };
  g.document = { createElement: () => ({ getContext: () => null, style: {} }), addEventListener() {}, removeEventListener() {} };
  vm.createContext(g);
  vm.runInContext(read('public/vendor/pixi/pixi-8.23.0.min.js'), g);
  return g.PIXI;
}

/** A canvas whose 2D context only records sizes (the room's map is not read here). */
function quietDoc() {
  return {
    createElement() {
      const c = { width: 0, height: 0 };
      c.getContext = () => ({
        globalCompositeOperation: 'source-over', fillStyle: null,
        createRadialGradient: () => ({ addColorStop() {} }),
        fillRect() {}, setTransform() {}, drawImage() {}, clearRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {},
      });
      return c;
    },
  };
}

describe('#1189 at night it glows over the yard, as the room lights glow inside', () => {
  it('a lit Camp Fire Pit out in the yard gets a warm pool and a halo over the world\'s night; out, none', async () => {
    const PIXI = loadPixi();
    globalThis.PIXI = PIXI;
    const { createHomeNightView, enableHomeNight, markHomeLight, LIGHT_KINDS } = await import('../public/js/home-night.js?fresh=campfire1189');
    enableHomeNight(true);
    const world = new PIXI.Container();
    const bg = new PIXI.Container();
    const fx = new PIXI.Container();
    world.addChild(bg, fx);
    const piece = (x, y, opts) => {
      const box = new PIXI.Container();
      const spr = new PIXI.Sprite(new PIXI.Texture({ source: new PIXI.TextureSource({ width: 166, height: 112 }) }));
      spr.anchor.set(0.5, 1);
      box.addChild(spr);
      box.x = x;
      box.y = y;
      bg.addChild(box);
      return { box, light: markHomeLight(PIXI, box, spr, 'furniture_fireplace', PIT, opts) };
    };
    // The room is x 0..1200 (a split scene's edge at 0); the yard is left of it.
    const yardFire = piece(-600, 960, { outdoor: true });
    assert.equal(yardFire.light.outdoor, true);
    const strayLamp = piece(-300, 960, {});
    const roomFire = piece(400, 600, {});
    assert.ok(strayLamp.light && roomFire.light);
    let t = 0;
    const view = createHomeNightView({ PIXI, world, before: fx, doc: quietDoc(), now: () => t, makeTexture: (cv) => new PIXI.Texture({ source: new PIXI.TextureSource({ width: Math.max(1, cv.width), height: Math.max(1, cv.height) }) }) });
    const opts = { active: true, hour: 23.5, scope: { area: { l: 0, t: 300, r: 1200, b: 640 }, edge: 0 }, bounds: { l: -2000, r: 1400, t: 0, b: 1300 }, outside: { color: [60, 70, 120], opacity: 0.55 } };
    const st = view.update(opts);
    assert.equal(st.active, true);
    assert.equal(st.lights, 1, 'the room\'s fire lights the room');
    assert.equal(st.outdoor, 1, 'the yard\'s fire glows outdoors; the unmarked one out there lights nothing');
    const out = st.points.find((p) => p.outdoor);
    assert.ok(out && out.x === -600 && out.kind === 'fire');
    const pools = view.host.children.find((c) => c.label === 'home-night-pools');
    assert.equal(pools.children.length, 2, 'its pool and its halo');
    const [pool, halo] = pools.children;
    assert.equal(pool.blendMode, 'add');
    assert.equal(pool.tint, yardFire.light.color);
    assert.ok(pool.width >= LIGHT_KINDS.fire.radius * 2, 'a pool over the ground round it');
    assert.ok(pool.y > out.y, 'lying low, over the ground');
    assert.ok(Math.abs(pool.alpha - OUTDOOR_POOL.strength) < 0.15 && halo.alpha > 0.2, `warm at full night (pool ${pool.alpha.toFixed(2)}, halo ${halo.alpha.toFixed(2)})`);
    // Phones (lite): the pool, no halo.
    t += 300;
    const lite = view.update({ ...opts, lite: true });
    assert.equal(lite.outdoor, 1);
    assert.equal(pools.children.length, 1);
    // By day: nothing.
    t += 300;
    assert.equal(view.update({ ...opts, hour: 12 }).active, false);
    assert.equal(view.host.visible, false);
    // Out (no mark, as furnitureView marks nothing for a Fireplace that is out): no glow.
    yardFire.box.homeLight = null;
    t += 300;
    const night = view.update(opts);
    assert.equal(night.outdoor, 0);
    delete globalThis.PIXI;
  });
});
