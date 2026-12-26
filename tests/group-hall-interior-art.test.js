/**
 * The Group Hall's own art (inventions group-hall-interior-art; Grok Bot's hall interior pack,
 * 2026-12-07, cut by tools/hall-art/build.py): the hall room's look as three swatches the room starts
 * in, the six pieces of hall furniture a new hall's room keeps one of each of (the site seeds the
 * same), the charter, the name sign on the lot and over the hall's door, and the plaque.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

import { HALL_PIECE_SEGMENTS, HALL_STYLE, hallPieceIndex, hallSwatchUrl, isHallPiece } from '../public/js/group-hall-style.js?v=d0fdbcb9';
import { HALL_FURNITURE_CLASSES, HALL_FURNITURE_DECOR, HALL_FURNITURE_KIT, hallFurnitureItem, isHallFurniture } from '../public/js/group-hall-furniture.js?v=efc6c979';
import { HALL_ROOM_SEED, hallRoomDecor } from '../public/js/group-hall-social.js?v=93fd607a';
import { furnitureDef, listPlaceable, listTextures, normalizeHomeDecorState, setHomeTexture } from '../public/js/home-decor.js?v=e05ab4b8';
import { pieceUrl, roomPieces } from '../public/js/home-wallpaper.js?v=060cf920';
import { CHARTER_ART } from '../public/js/group-hall-books.js?v=f91e741a';
import { LOT_NAME_SIGN } from '../public/js/group-hall-lot.js?v=69600f67';
import { FOREST_HALL_BUILDINGS, HALL_DOOR_BOARD, HALL_DOOR_SIGNS, HALL_PLAQUE, doorBoardFit } from '../public/js/group-hall-upgrades.js?v=39c307d6';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';

const root = join(import.meta.dirname, '..');
const pub = (url) => join(root, 'public', url);
const built = JSON.parse(readFileSync(join(root, 'tools/hall-art/built.json'), 'utf8'));
const size1 = (name) => built.pieces[name].size;

describe('the hall room\'s look', () => {
  it('a new hall room starts in it, with ten segments', () => {
    const room = normalizeHomeDecorState(hallRoomDecor(null));
    assert.equal(room.place, 'hall');
    assert.equal(room.wall, HALL_STYLE.wall);
    assert.equal(room.floor, HALL_STYLE.floor);
    assert.equal(room.ceiling, HALL_STYLE.ceiling);
    assert.ok(room.walls.every((w) => w === HALL_STYLE.wall));
    assert.equal(room.walls.length, HALL_PIECE_SEGMENTS);
  });

  it('a hall decorated before keeps its swatches', () => {
    const room = normalizeHomeDecorState(hallRoomDecor({ wall: 'grey_unfinished', walls: Array(10).fill('grey_unfinished'), placed: [] }));
    assert.equal(room.wall, 'grey_unfinished');
  });

  it('is one choice among the homes\' swatches in the hall room, and nowhere else', () => {
    for (const kind of ['wall', 'floor', 'ceiling']) {
      const hall = listTextures(kind, { place: 'hall' });
      assert.equal(hall[0].key, HALL_STYLE[kind], kind);
      assert.ok(hall.length > 1, `${kind}: the homes' swatches too`);
      assert.equal(listTextures(kind).some((r) => r.key === HALL_STYLE[kind]), false, `${kind}: not in a house`);
      assert.ok(existsSync(pub(hallSwatchUrl(kind, HALL_STYLE[kind]))), `${kind} swatch tile`);
    }
    const room = normalizeHomeDecorState(hallRoomDecor(null));
    const other = listTextures('wall', { place: 'hall' })[1].key;
    assert.equal(setHomeTexture(room, 'wall', other, { segment: 3 }).ok, true);
    assert.equal(setHomeTexture(room, 'wall', HALL_STYLE.wall, { segment: 3 }).ok, true, 'and back');
    const house = normalizeHomeDecorState({ layout: 'house' });
    assert.equal(setHomeTexture(house, 'wall', HALL_STYLE.wall).ok, false, 'a regular house never takes it without Tier 4');
    assert.notEqual(house.wall, HALL_STYLE.wall, 'a house never takes it');
  });

  it('each segment draws its own cut of the backdrop (no shadows over it); a papered segment is the paper', () => {
    const room = normalizeHomeDecorState(hallRoomDecor(null));
    const { pieces } = roomPieces(room, { floorY: 620 });
    const hall = pieces.filter((p) => isHallPiece(p.piece));
    assert.equal(hall.length, 30);
    for (const p of hall) assert.ok(existsSync(pub(pieceUrl(p.piece))), p.piece);
    assert.equal(pieces.some((p) => /shadow/.test(p.piece)), false);
    assert.deepEqual([...Array(10).keys()].map((i) => hallPieceIndex(i, 10)), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    assert.deepEqual([...Array(12).keys()].map((i) => hallPieceIndex(i, 12)), [0, 1, 2, 3, 4, 5, 6, 7, 8, 1, 2, 9], 'a wider room repeats the middle');
    const other = listTextures('wall', { place: 'hall' })[1].key;
    setHomeTexture(room, 'wall', other, { segment: 4 });
    const after = roomPieces(room, { floorY: 620 }).pieces;
    assert.equal(after.some((p) => p.piece === 'hall_room_wall_4'), false);
    assert.ok(after.some((p) => p.piece === 'hall_room_wall_5'));
  });
});

describe('the hall\'s furniture', () => {
  it('six floor pieces, placed as house furniture, their art the pack\'s at its 1x size', () => {
    assert.equal(HALL_FURNITURE_CLASSES.length, 6);
    for (const c of HALL_FURNITURE_CLASSES) {
      const def = furnitureDef(c);
      assert.equal(def, HALL_FURNITURE_DECOR[c]);
      assert.equal(def.slot, 'floor');
      const name = c;
      assert.deepEqual([def.art.w, def.art.h], size1(name), c);
      assert.ok(existsSync(pub(def.art.path)), c);
      assert.ok(isHallFurniture(c));
      assert.ok(hallFurnitureItem(c).tags.includes('no_trade'));
    }
  });

  it('the bench is as long as its space, and the plinth\'s dome is clear glass (Austin 2026-12-08)', () => {
    assert.equal(HALL_FURNITURE_DECOR.hall_furniture_bench.art.w, 260);
    // The dome's body lets the room show through: in the plinth's top third most of its pixels are see-through.
    const png = execFileSync('python3.11', ['-c', 'import sys;from PIL import Image;im=Image.open(sys.argv[1]).convert("RGBA");w,h=im.size;a=[p[3] for p in im.crop((0,0,w,h//3)).getdata() if p[3]>0];print(sum(1 for v in a if v<200)/len(a))', pub(HALL_FURNITURE_DECOR.hall_furniture_plinth.art.path)], { encoding: 'utf8' });
    assert.ok(Number(png) > 0.5, `the dome is see-through (${png.trim()})`);
  });

  it('granted: a new hall room has one of each, stood out on its floor (hallux: no longer waiting in storage)', () => {
    assert.deepEqual(HALL_ROOM_SEED.storage, HALL_FURNITURE_KIT);
    const room = normalizeHomeDecorState(hallRoomDecor(null));
    for (const c of HALL_FURNITURE_CLASSES) assert.equal(room.placed.filter((p) => p.classTsid === c).length, 1, c);
    assert.deepEqual(room.storage, {});
    // The site's own fresh room (HallSocial.php decorOf) stands out the same, its flag not kept.
    const site = hallRoomDecor({ placed: [], storage: { ...HALL_FURNITURE_KIT }, fresh: true });
    for (const c of HALL_FURNITURE_CLASSES) assert.equal(site.placed.filter((p) => p.classTsid === c).length, 1, c);
    assert.equal(site.fresh, undefined);
    // Put away, each goes back to the hall's store, ready to place again.
    const kept = normalizeHomeDecorState(hallRoomDecor({ placed: [], storage: { ...HALL_FURNITURE_KIT } }));
    const rows = listPlaceable(kept, {});
    for (const c of HALL_FURNITURE_CLASSES) assert.equal(rows.find((r) => r.classTsid === c)?.stored, 1, c);
  });

  it('the site seeds the same kit for a hall nobody has decorated', { skip: !HAS_SITE && 'no site repo' }, () => {
    const src = readFileSync(join(SITE_DIR, 'src/HallSocial.php'), 'utf8');
    const kit = Object.fromEntries([...src.match(/HALL_KIT = \[([^\]]*)\]/)[1].matchAll(/'(\w+)' => (\d+)/g)].map((m) => [m[1], Number(m[2])]));
    assert.deepEqual(kit, { ...HALL_FURNITURE_KIT });
    // Lane library408: the Library's room seeds its own kit (tests/hall-library.test.js).
    assert.match(src, /\['placed' => \[\], 'storage' => \$lib \? self::LIBRARY_KIT : self::HALL_KIT, 'fresh' => true\]/);
  });
});

describe('the charter, the name signs and the plaque', () => {
  it('each file is there at the size the game draws it', () => {
    assert.deepEqual([CHARTER_ART.w, CHARTER_ART.h], size1('hall_charter'));
    assert.deepEqual([LOT_NAME_SIGN.art.w, LOT_NAME_SIGN.art.h], size1('hall_name_sign_post'));
    assert.deepEqual([LOT_NAME_SIGN.w, LOT_NAME_SIGN.h], [Math.round(294 * LOT_NAME_SIGN.scale), Math.round(230 * LOT_NAME_SIGN.scale)]);
    assert.deepEqual([HALL_DOOR_BOARD.w, HALL_DOOR_BOARD.h], size1('hall_name_sign_board'));
    assert.deepEqual([HALL_PLAQUE.w, HALL_PLAQUE.h], size1('hall_plaque_locked'));
    for (const url of [CHARTER_ART.url, LOT_NAME_SIGN.url, HALL_DOOR_BOARD.url, HALL_PLAQUE.locked, HALL_PLAQUE.open]) assert.ok(existsSync(pub(url)), url);
  });

  it('the names go where the art left room for them', () => {
    const t = built.pieces.hall_name_sign_post.anchors;
    assert.ok(JSON.stringify(t).includes(JSON.stringify([LOT_NAME_SIGN.text.x, LOT_NAME_SIGN.text.y, LOT_NAME_SIGN.text.w, LOT_NAME_SIGN.text.h])), 'the post sign\'s writing area');
    const b = built.pieces.hall_name_sign_board.anchors;
    assert.ok(JSON.stringify(b).includes(JSON.stringify([HALL_DOOR_BOARD.text.x, HALL_DOOR_BOARD.text.y, HALL_DOOR_BOARD.text.w, HALL_DOOR_BOARD.text.h])), 'the board\'s writing area');
    assert.deepEqual(Object.keys(HALL_DOOR_SIGNS), ['0', '1', '2']);
  });

  it('the door board is drawn to fit between its door\'s posts, its shape kept (Austin 2026-12-08)', () => {
    for (const spot of [...Object.values(HALL_DOOR_SIGNS), FOREST_HALL_BUILDINGS[1].signs, FOREST_HALL_BUILDINGS[2].signs]) {
      const fit = doorBoardFit(spot);
      assert.ok(fit.w >= 120 && fit.w < HALL_DOOR_BOARD.w, `narrower than the art's own ${HALL_DOOR_BOARD.w}: ${fit.w}`);
      assert.equal(fit.h, Math.round((HALL_DOOR_BOARD.h * fit.w) / HALL_DOOR_BOARD.w));
    }
    assert.deepEqual(doorBoardFit({}), { dx: 0, w: HALL_DOOR_BOARD.w, h: HALL_DOOR_BOARD.h, k: 1 });
  });
});
