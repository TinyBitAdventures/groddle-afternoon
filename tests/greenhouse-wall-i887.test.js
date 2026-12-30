/**
 * Idea I887 (Austin 2026-12-29: "a greenhouse wall to go with the greenhouse ceiling"): js/greenhouse-wall.js, a
 * wallpaper like any other (one stretch or the whole room, in houses, Towers, apartments and Bog pods), its panes
 * over the greenhouse ceiling's own sky, painted again only when the clock changes it (js/greenhouse-wall-view.js).
 *
 * Run: node --test tests/greenhouse-wall-i887.test.js
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { GREENHOUSE_PIECES, GREENHOUSE_TEXTURES, GREENHOUSE_WALL, GREENHOUSE_WALL_FOR, GREENHOUSE_WALL_MAP, greenhousePieceUrl, greenhouseRows, greenhouseSkyAt, greenhouseSkyPatches, greenhouseViewKey, greenhouseViewLight } from '../public/js/greenhouse-wall.js?v=085af5c9';
import { createGreenhouseViews } from '../public/js/greenhouse-wall-view.js?v=ca6224e6';
import { hasPiece, pieceUrl, roomPieces, swatchPiece, textureHash } from '../public/js/home-wallpaper.js?v=91b61c3d';
import { apartmentRoom } from '../public/js/apartment-style.js?v=242b26f4';
import { createHomeDecorState, listTextures, setHomeTexture, textureConfig } from '../public/js/home-decor.js?v=e708da46';
import { greenhouseSkyPalette } from '../public/js/features/homes-feature.js?v=5b4a8917';
import { APARTMENT } from '../public/js/apartment.js?v=163ae23a';
import { fakePixi } from './fake-scene.js';

const PUB = join(import.meta.dirname, '../public');
const HOUSE = (walls) => ({ walls, wall: walls[0], floor: 'woodpanel', ceiling: 'test_greenhouse_ceiling', wallSegments: walls.length });
const G = GREENHOUSE_WALL;
const frames = (room) => room.pieces.filter((p) => !p.view && p.piece.startsWith('greenhouse_') && !p.above).map((p) => p.piece);

describe('the Greenhouse Wall is a wallpaper', () => {
  it('open to everyone by one word, free to put up as every swatch is, and never said to have been Glitch\'s', () => {
    assert.equal(GREENHOUSE_WALL_FOR, 'everyone');
    const row = listTextures('wall').find((r) => r.key === G);
    assert.ok(row, 'in the tray with no Lab tier');
    assert.deepEqual([row.name, row.category, row.costCredits, row.labOnly], ['Greenhouse Wall', 'Nature', 0, undefined]);
    assert.equal(textureConfig('wall', G), GREENHOUSE_TEXTURES.walls[G]);
    for (const kind of ['floor', 'ceiling']) assert.equal(listTextures(kind).some((r) => r.key === G), false);
    assert.ok(listTextures('wall', { place: 'apartment' }).some((r) => r.key === G), 'in an apartment');
    // The word is the switch: 'testers' makes it a Lab swatch like the ceiling it goes with.
    assert.match(readFileSync(join(PUB, 'js/greenhouse-wall.js'), 'utf8'), /GREENHOUSE_WALL_FOR === 'testers' \? \{ labOnly: true \}/);
  });

  it('every piece has its files, small ones, and its swatch', () => {
    for (const [piece, [, , hi]] of Object.entries(GREENHOUSE_PIECES)) {
      assert.equal(hasPiece(piece), true, piece);
      for (const wants of hi ? [false, true] : [false]) {
        const file = join(PUB, greenhousePieceUrl(piece, wants));
        assert.ok(existsSync(file), file);
        assert.ok(statSync(file).size < 60000, `${file} ${statSync(file).size}`);
      }
      if (!hi) assert.equal(pieceUrl(piece, true), pieceUrl(piece, false), 'no 3x asked for');
    }
    for (const v of Object.values(GREENHOUSE_WALL_MAP)) assert.ok(GREENHOUSE_PIECES[v.split(',')[0]], v);
    assert.equal(pieceUrl(swatchPiece('wall', G)), 'assets/homes/greenhouse/greenhouse_wall_swatch@2x.webp');
    assert.equal(textureHash('wall', G), GREENHOUSE_WALL_MAP);
  });

  it('papers the whole room, or one stretch with a post at each side of it; a saved room keeps it', () => {
    const decor = createHomeDecorState();
    assert.equal(setHomeTexture(decor, 'wall', G, { segment: 2 }).ok, true);
    assert.deepEqual(decor.walls.map((w) => w === G), decor.walls.map((_, i) => i === 2));
    assert.deepEqual(frames(roomPieces(decor)), ['greenhouse_wall_single']);
    setHomeTexture(decor, 'wall', G, { segment: 3 });
    assert.deepEqual(frames(roomPieces(decor)), ['greenhouse_wall_first', 'greenhouse_wall_last']);
    assert.equal(setHomeTexture(decor, 'wall', G).ok, true);
    assert.equal(decor.wall, G);
    const all = frames(roomPieces(decor));
    assert.equal(all.length, decor.walls.length);
    assert.deepEqual([all[0], all[1], all.at(-2), all.at(-1)], ['greenhouse_end', 'greenhouse_wall_first', 'greenhouse_wall_last', 'greenhouse_end']);
    const back = createHomeDecorState(JSON.parse(JSON.stringify(decor)));
    assert.deepEqual([back.wall, back.walls], [decor.wall, decor.walls]);
  });

  it('each frame has its hills behind it, joined from one stretch to the next, and the sky behind them', () => {
    const room = roomPieces(HOUSE(Array(8).fill(G)), { leftOpen: true });
    const own = room.pieces.filter((p) => p.piece.startsWith('greenhouse_') && !p.above);
    let group = [];
    const turns = [];
    for (const row of own) {
      group.push(row);
      if (row.view) continue;
      assert.equal(group[0].view, 'sky', row.piece);
      assert.equal(group.filter((g) => g.view === 'sky').length, 1);
      assert.equal(group.filter((g) => g.view === 'hills').length, 1);
      for (const g of group) assert.deepEqual([g.x, g.y, g.w, g.h, g.flip, g.segment], [row.x, row.y, row.w, row.h, row.flip, row.segment]);
      const hills = group.find((g) => g.view === 'hills').piece;
      if (/_\d$/.test(hills)) turns.push(Number(hills.slice(-1)));
      group = [];
    }
    for (let i = 1; i < turns.length; i += 1) assert.equal(turns[i], (turns[i - 1] % 3) + 1, 'the hills run on');
    assert.equal(own.find((p) => p.view === 'hills' && p.segment === 0).piece, 'greenhouse_hills_end_open', "the open side's own, none in its doorway");
    const plain = { piece: 'bacon_wall', x: 0 };
    assert.deepEqual(greenhouseRows(plain), [plain], 'any other wallpaper is as it was');
  });

  it('the room\'s night shade covers its panes as it does its wood: a solid picture behind each (js/home-night.js drawShapes)', () => {
    const night = readFileSync(join(PUB, 'js/home-night.js'), 'utf8');
    assert.match(night, /The room art's own alpha on `ctx`/, 'the shade goes by pictures: if that changes, look here again');
    for (const row of roomPieces(HOUSE(Array(8).fill(G)), { leftOpen: true }).pieces) {
      if (row.view === 'sky') assert.ok(existsSync(join(PUB, pieceUrl(row.piece))), row.piece);
    }
  });

  it('in a Tower and in an apartment too, on the apartment\'s own bands', () => {
    const tower = roomPieces({ ...HOUSE(Array(7).fill(G)), layout: 'tower' });
    assert.ok(frames(tower).length >= 7, frames(tower).join());
    const apt = apartmentRoom({ walls: Array(7).fill(G), floor: 'apt_suite_floor', ceiling: 'apt_suite_ceiling' });
    const rows = apt.pieces.filter((p) => p.piece.startsWith('greenhouse_'));
    assert.equal(rows.filter((r) => !r.view).length, 7);
    for (const r of rows) assert.ok(r.srcW === 150 && r.strips.length, `${r.piece} is cut from its own 150 px`);
    assert.ok(rows.some((r) => r.view === 'sky'));
  });
});

describe('its view follows the ceiling\'s sky', () => {
  const day = greenhouseSkyPalette(null);
  const night = greenhouseSkyPalette('night');
  const dusk = greenhouseSkyPalette('dusk');
  const own = APARTMENT.bog.glassSky;
  const lum = (c) => 0.3 * ((c >> 16) & 255) + 0.59 * ((c >> 8) & 255) + 0.11 * (c & 255);

  it('its top is the ceiling\'s; the hills are their own green by day, warm at dusk, dark at night; no clouds at night', () => {
    for (const pal of [day, dusk, night]) assert.equal(greenhouseSkyAt(pal, 0), pal.top);
    assert.equal(greenhouseViewLight(day).hills, 0xffffff);
    assert.ok(lum(greenhouseViewLight(dusk).hills) < 245);
    assert.ok(lum(greenhouseViewLight(night).hills) < 120, 'dark hills under the stars');
    assert.equal(greenhouseViewLight(night).cloudAlpha, 0);
    assert.ok(greenhouseViewLight(day).cloudAlpha > 0.5);
    const bog = greenhouseViewLight(greenhouseSkyPalette(null, own), own).hills;
    assert.ok((bog & 255) < ((bog >> 8) & 255), "the Bog's yellow green over the hills");
  });

  it('the sky stays inside an end wall in perspective, and out of the open side\'s doorway', () => {
    const [end] = greenhouseSkyPatches('greenhouse_end');
    assert.ok(end.x0 > 0.1 && end.top1 > end.top0 && end.foot1 < end.foot0, 'leaning as the wall does');
    const open = greenhouseSkyPatches('greenhouse_end_open');
    assert.equal(open.length, 2);
    const foot = (open[0].top0 + (open[0].foot0 - open[0].top0) * open[0].v1) * 393;
    assert.ok(foot < 227, `over the lintel (${foot})`);
    assert.equal(open[0].x1, open[1].x0);
  });

  it('paints when made and only again when the sky has changed', () => {
    let painted = 0;
    class G2 extends fakePixi.Graphics { clear() { painted += 1; return this; } }
    const PIXI = { Graphics: G2, Container: fakePixi.Container };
    const views = createGreenhouseViews(PIXI, (look) => greenhouseSkyPalette(look), { look: null });
    const row = greenhouseRows({ piece: 'greenhouse_wall', x: 150, y: 0, w: 150, h: 300 });
    const hills = {};
    views.dress(row[0], {});
    const clouds = {};
    views.dress(row.find((r) => r.view === 'clouds'), clouds);
    views.dress(row.find((r) => r.view === 'hills'), hills);
    const at = painted;
    assert.ok(at >= 1);
    for (let i = 0; i < 100; i += 1) assert.equal(views.paint(null), false, 'the same sky: nothing drawn');
    assert.equal(painted, at);
    assert.equal(views.paint('night'), true);
    assert.equal(painted, at * 2);
    assert.ok(lum(hills.tint) < 120);
    assert.equal(clouds.alpha, 0);
    assert.notEqual(greenhouseViewKey(day), greenhouseViewKey(night));
  });
});
