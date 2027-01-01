/**
 * Report #1189, Austin's call of 2026-12-13 (ours; js/home-campfire.js, js/yard-furniture-data.js): furniture out
 * in the yard. A player found placing the campfire in the back yard awkward; now:
 *
 * - Direct placement: in Decoration Mode the yard is a drop surface for furniture, from the tray or the room.
 * - The campfire made simple: a Fireplace let go in the yard becomes its Camp Fire Pit (free style 720) and takes
 *   its own style back inside (kept on the row as `indoorStyle`): nothing lost, nothing bought again.
 * - The outdoor list is by style: only styles that look right outside, never storage, never a wall, ceiling or rug
 *   piece.
 * - The yard's own allowance: YARD_MAX_PIECES (6); a room has no piece limit (home-decor MAX_STORAGE_STACK's note).
 * - Pieces keep off the cultivations and off each other; what can't go out is refused there with its reason and
 *   greyed in the tray while a carried piece is over the yard (R85).
 *
 * Run: systemd-run --user --scope -q -p MemoryMax=6G -p MemorySwapMax=1G -- node --test tests/yard-furniture.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { YARD_FURNITURE } from '../public/js/yard-furniture-data.js?v=ab3ef8f2';
import {
  OUTDOOR_STYLES, YARD_FIREPLACE, YARD_MAX_PIECES, YARD_PIECE_GAP, YARD_PIECE_TEXT, goesOutdoors, isYardPiece, outdoorStyle,
  YARD_FIXED_CLASSES, wearIndoorStyle, wearYardStyle, yardFixedSpans, yardPieceCount, yardPlaceText, yardRefusal, yardRefusalText, yardSpan, yardStyleFor,
} from '../public/js/home-campfire.js?v=70227af3';
import {
  fitYardPieces, furnitureDef, furnitureSize, listPlaceable, moveFurniture, normalizeHomeDecorState, pickUpFurniture, placeFurniture,
  snapPlacement, yardAround, yardRestY,
} from '../public/js/home-decor.js?v=4a327967';
import { FURNITURE_UPGRADES } from '../public/js/furniture-upgrades-data.js?v=73f8e49c';
import { isStorageClass } from '../public/js/home-storage.js?v=a388d856';
import { isTrophyCaseClass } from '../public/js/old-house-storage.js?v=220823ed';
import { lightFor } from '../public/js/home-night.js?v=9f1e9808';

const ROOT = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const PIT = '720';
const LOG_BENCH = '629';

/** A back yard left of a house whose room starts at world x 1800 (room x). */
const backYard = () => yardSpan({ left: 0, right: 1700, y: 960 }, 1800);
const room = (storage = {}, styles = {}) => normalizeHomeDecorState({ layout: 'house', wallSegments: 8, starterKit: true, storage, styles });

/** A class that holds things (a cabinet, a box, a shelf, a bookcase, a trophy case: storage of any kind). */
const holdsThings = (cls) => isStorageClass(cls) || isTrophyCaseClass(cls) || /^bag_|cabinet|shelf|bookcase|chest|trunk|display/i.test(cls);

describe('#1189 the outdoor list (js/yard-furniture-data.js)', () => {
  const entries = Object.entries(YARD_FURNITURE).flatMap(([cls, rows]) => Object.entries(rows).map(([id, name]) => ({ cls, id, name })));

  it('every entry is a real style with its art, named as the catalog names it', () => {
    assert.ok(entries.length >= 20, `a list worth having (${entries.length})`);
    for (const { cls, id, name } of entries) {
      const def = furnitureDef(cls);
      assert.ok(def, `${cls} is furniture`);
      if (id === '') {
        assert.ok(def.art?.path, `${cls}'s plain piece has its art`);
        assert.equal(name, def.label, cls);
      } else {
        const row = FURNITURE_UPGRADES[cls]?.upgrades?.[id];
        assert.ok(row?.art?.path, `${cls} ${id} has its art`);
        assert.equal(name, row.name, `${cls} ${id}`);
      }
    }
  });

  it('no storage of any kind, and nothing hung on a wall or a ceiling or laid as a rug', () => {
    for (const { cls, id } of entries) {
      assert.equal(holdsThings(cls), false, `${cls} ${id} holds things: storage stays indoors`);
      assert.equal(furnitureDef(cls).slot, 'floor', `${cls} ${id} is a ${furnitureDef(cls).slot} piece`);
      assert.ok(!furnitureDef(cls).tabletop || ['furniture_tablelamp'].includes(cls), `${cls} ${id}: a tabletop piece rests on a table`);
    }
  });

  it('a comment per entry in the data file', () => {
    const src = read('public/js/yard-furniture-data.js');
    const lines = src.split('\n');
    let count = 0;
    lines.forEach((line, i) => {
      if (!/^\s+(?:'\w*'|\d+): '/.test(line)) return;
      count += 1;
      assert.match(lines[i - 1], /^\s+\/\/ \S/, `a comment above "${line.trim()}"`);
    });
    assert.equal(count, entries.length);
  });

  it('these named styles are out there; these stay in (wall, ceiling, cushions, storage)', () => {
    for (const [cls, id] of [['furniture_bench', LOG_BENCH], ['furniture_bench', '334'], ['furniture_floorlamp', '430'], ['furniture_tablelamp', '282'],
      ['furniture_floorlamp', '638'], ['furniture_floorlamp', '639'], ['furniture_tablelamp', '633'], ['furniture_coffeetable', '54'], ['furniture_sidetable', '89'],
      ['furniture_roomdeco', '686'], ['furniture_roomdeco', '436'], ['furniture_roomdeco', '663'], ['furniture_roomdeco', '137'], ['furniture_roomdeco', '331'],
      ['furniture_roomdeco', '683'], ['furniture_roomdeco', '634'], ['furniture_table', '631'], ['furniture_bench', '524'], ['furniture_bench', '124'],
      ['furniture_bench', '161'], ['furniture_bench', '515'], ['furniture_fireplace', PIT]]) {
      assert.equal(outdoorStyle(cls, id), true, `${cls} ${id}`);
    }
    for (const [cls, id] of [['furniture_ceilinglamp', '357'], ['furniture_walldeco', '296'], ['furniture_walllamp', '431'], ['furniture_bench', '361'],
      ['furniture_bench', '29'], ['furniture_bed', '87'], ['furniture_rug', ''], ['bag_furniture_cabinet', '626'], ['bag_furniture_smallcabinet', '348'],
      ['furniture_shelf', '123'], ['furniture_bookcase', ''], ['furniture_loveseat', '643'], ['furniture_chair', '']]) {
      assert.equal(goesOutdoors(cls, id), false, `${cls} ${id}`);
    }
  });

  it('outdoor-ready Fireplaces keep their own style outdoors while indoor Fireplaces wear Camp Fire Pit; OUTDOOR_STYLES is the data by class', () => {
    assert.deepEqual(YARD_FIREPLACE, { classTsid: 'furniture_fireplace', upgradeId: PIT });
    for (const id of ['', ...Object.keys(FURNITURE_UPGRADES.furniture_fireplace.upgrades)]) {
      const want = outdoorStyle('furniture_fireplace', id) ? id : PIT;
      assert.equal(yardStyleFor('furniture_fireplace', id), want, id);
    }
    assert.equal(yardStyleFor('furniture_bench', LOG_BENCH), LOG_BENCH);
    assert.equal(yardStyleFor('furniture_bench', '361'), null);
    assert.deepEqual(OUTDOOR_STYLES.furniture_bench, Object.keys(YARD_FURNITURE.furniture_bench));
  });

  it('the lamps on it light at night (home-night lights them; out there, the outdoor pool and halo)', () => {
    for (const [cls, rows] of Object.entries(YARD_FURNITURE)) {
      if (!/lamp/.test(cls)) continue;
      for (const id of Object.keys(rows)) assert.ok(lightFor(cls, id), `${cls} ${id} gives light`);
    }
    assert.ok(lightFor('furniture_fireplace', PIT));
  });
});

describe('#1189 dropped in the yard (Decoration Mode: the yard is a drop surface)', () => {
  it('a Mossy Uralia Log Bench from storage, let go over the yard, stands on its ground in its own style', () => {
    const st = room({ furniture_bench: 1 }, { furniture_bench: [{ upgradeId: LOG_BENCH }] });
    const yard = backYard();
    const res = placeFurniture(st, {}, 'furniture_bench', { x: -900, y: 900, yard }, { style: 0 });
    assert.equal(res.ok, true);
    assert.equal(res.item.yard, true);
    assert.equal(res.item.upgradeId, LOG_BENCH);
    assert.equal(res.item.indoorStyle, undefined, 'it looks right outside as it is');
    assert.equal(res.item.y, yardRestY(yard, 'furniture_bench', LOG_BENCH));
    assert.equal(st.storage.furniture_bench, undefined, 'out of storage');
  });

  it('a piece that stays indoors is refused over the yard with "That stays indoors." and stays in storage', () => {
    const st = room({ furniture_chair: 1 });
    const res = placeFurniture(st, {}, 'furniture_chair', { x: -900, yard: backYard() });
    assert.equal(res.ok, false);
    assert.equal(res.reason, 'indoor');
    assert.equal(res.msg, 'That stays indoors.');
    assert.equal(st.storage.furniture_chair, 1);
    assert.equal(st.placed.some((r) => r.classTsid === 'furniture_chair'), false);
    // A room piece dragged over the yard: refused, where it was.
    const bed = placeFurniture(room({ furniture_bed: 1 }), {}, 'furniture_bed', { x: 600 });
    const st2 = room({ furniture_bed: 1 });
    const placed = placeFurniture(st2, {}, 'furniture_bed', { x: 600 }).item;
    const was = placed.x;
    const moved = moveFurniture(st2, placed.id, { x: -700, yard: backYard() });
    assert.equal(moved.ok, false);
    assert.equal(moved.msg, YARD_PIECE_TEXT.staysIndoors);
    assert.equal(placed.x, was);
    assert.ok(bed.ok);
  });

  it('over the room the yard changes nothing: a bench there is a room piece', () => {
    const st = room({ furniture_bench: 1 }, { furniture_bench: [{ upgradeId: LOG_BENCH }] });
    const res = placeFurniture(st, {}, 'furniture_bench', { x: 600, yard: backYard() }, { style: 0 });
    assert.equal(res.ok, true);
    assert.equal(isYardPiece(res.item), false);
  });
});

describe('#1189 a Fireplace becomes the Camp Fire Pit outside and takes its style back inside', () => {
  it('out: wears 720 and keeps its own style; the save keeps both; in: its own again, history untouched', () => {
    const hist = [{ from: '0', to: '717', when: 1765000000 }];
    const st = room({ furniture_fireplace: 1 }, { furniture_fireplace: [{ upgradeId: '717', upgradeHistory: hist }] });
    const yard = backYard();
    const row = placeFurniture(st, {}, 'furniture_fireplace', { x: 600 }, { style: 0 }).item;
    assert.equal(row.upgradeId, '717');
    assert.equal(moveFurniture(st, row.id, { x: -800, yard }).ok, true);
    assert.equal(row.yard, true);
    assert.equal(row.upgradeId, PIT, 'the Camp Fire Pit out there');
    assert.equal(row.indoorStyle, '717');
    assert.equal(row.y, yardRestY(yard, 'furniture_fireplace', PIT));
    const loaded = normalizeHomeDecorState(JSON.parse(JSON.stringify(st)));
    const back = loaded.placed.find((r) => r.id === row.id);
    assert.equal(back.yard, true);
    assert.equal(back.upgradeId, PIT);
    assert.equal(back.indoorStyle, '717', 'kept with the save');
    // Moved along the yard it stays the pit and keeps its style for later.
    assert.equal(moveFurniture(st, row.id, { x: -1200, yard }).ok, true);
    assert.equal(row.indoorStyle, '717');
    // Brought inside: its own style again, and its history as it was (nothing bought twice).
    assert.equal(moveFurniture(st, row.id, { x: 700 }).ok, true);
    assert.equal(isYardPiece(row), false);
    assert.equal(row.upgradeId, '717');
    assert.equal(row.indoorStyle, undefined);
    assert.deepEqual(row.upgradeHistory, hist);
    assert.ok(row.x >= 150);
  });

  it('a plain Fireplace comes back plain; a Camp Fire Pit stays a Camp Fire Pit', () => {
    const st = room({ furniture_fireplace: 2 }, { furniture_fireplace: [{ upgradeId: PIT }] });
    const yard = backYard();
    const plain = placeFurniture(st, {}, 'furniture_fireplace', { x: -500, yard }).item;
    assert.equal(plain.upgradeId, PIT);
    assert.equal(plain.indoorStyle, '');
    moveFurniture(st, plain.id, { x: 500 });
    assert.equal(plain.upgradeId, undefined, 'plain again');
    const pit = placeFurniture(st, {}, 'furniture_fireplace', { x: -500, yard }, { style: 0 }).item;
    assert.equal(pit.upgradeId, PIT);
    assert.equal(pit.indoorStyle, undefined);
    moveFurniture(st, pit.id, { x: 800 });
    assert.equal(pit.upgradeId, PIT);
  });

  it('picked up out in the yard, it goes into storage in its own style', () => {
    const st = room({ furniture_fireplace: 1 }, { furniture_fireplace: [{ upgradeId: '269' }] });
    const row = placeFurniture(st, {}, 'furniture_fireplace', { x: -700, yard: backYard() }, { style: 0 }).item;
    assert.equal(row.upgradeId, PIT);
    assert.equal(pickUpFurniture(st, row.id).ok, true);
    assert.deepEqual(st.styles.furniture_fireplace.map((s) => s.upgradeId), ['269']);
    assert.ok(listPlaceable(st).some((r) => r.classTsid === 'furniture_fireplace' && r.upgradeId === '269'));
  });

  it('wearYardStyle / wearIndoorStyle are each other\'s undoing', () => {
    const row = { classTsid: 'furniture_fireplace', upgradeId: '413' };
    wearYardStyle(row, PIT);
    assert.deepEqual(row, { classTsid: 'furniture_fireplace', upgradeId: PIT, indoorStyle: '413', yard: true });
    wearIndoorStyle(row);
    assert.deepEqual(row, { classTsid: 'furniture_fireplace', upgradeId: '413' });
  });
});

describe('#1189 the yard\'s own allowance and its ground', () => {
  const benches = (n) => room({ furniture_bench: n, furniture_fireplace: 1 }, { furniture_bench: Array.from({ length: n }, () => ({ upgradeId: LOG_BENCH })) });

  it(`the yard holds ${YARD_MAX_PIECES}; one more is refused with "The yard has room for 6 pieces." (the room has no limit)`, () => {
    assert.equal(YARD_MAX_PIECES, 6);
    assert.equal(YARD_PIECE_TEXT.yardFull, 'The yard has room for 6 pieces.');
    const st = benches(7);
    const yard = { ...yardSpan({ left: 0, right: 3600, y: 960 }, 3700) };
    for (let i = 0; i < 6; i += 1) assert.equal(placeFurniture(st, {}, 'furniture_bench', { x: -3400 + i * 500, yard }, { style: 0 }).ok, true, `piece ${i + 1}`);
    assert.equal(yardPieceCount(st.placed), 6);
    const seventh = placeFurniture(st, {}, 'furniture_bench', { x: -300, yard }, { style: 0 });
    assert.equal(seventh.ok, false);
    assert.equal(seventh.reason, 'full');
    assert.equal(seventh.msg, YARD_PIECE_TEXT.yardFull);
    assert.equal(st.storage.furniture_bench, 1, 'still in storage');
    // A Fireplace in the room can't be carried out either; one out there still moves about.
    const fire = placeFurniture(st, {}, 'furniture_fireplace', { x: 600 }).item;
    assert.equal(yardRefusal(st.placed, 'furniture_fireplace', '', fire.id), 'full');
    assert.equal(moveFurniture(st, fire.id, { x: -300, yard }).msg, YARD_PIECE_TEXT.yardFull);
    const out = st.placed.find(isYardPiece);
    assert.equal(moveFurniture(st, out.id, { x: out.x + 40, yard }).ok, true);
    // Into the room, any number (no room limit): the seventh bench goes in.
    assert.equal(placeFurniture(st, {}, 'furniture_bench', { x: 700 }, { style: 0 }).ok, true);
  });

  it('pieces keep off each other (and off the cultivations), at the nearest clear spot', () => {
    const st = benches(2);
    const yard = yardSpan({ left: 0, right: 1700, y: 960, spans: [{ x1: 300, x2: 600 }] }, 1800);
    const a = placeFurniture(st, {}, 'furniture_bench', { x: -900, yard }, { style: 0 }).item;
    const b = placeFurniture(st, {}, 'furniture_bench', { x: -900, yard }, { style: 0 }).item;
    const half = Math.ceil(furnitureSize('furniture_bench', LOG_BENCH).w / 2);
    assert.ok(Math.abs(a.x - b.x) >= half * 2 + YARD_PIECE_GAP - 1, `apart: ${a.x} and ${b.x}`);
    assert.equal(yardAround(st, yard, a.id).blocked.length, 2, 'the cultivation and the other bench');
    // Dropped on the cultivation's ground: beside it.
    const st2 = benches(1);
    const c = placeFurniture(st2, {}, 'furniture_bench', { x: -1350, yard }, { style: 0 }).item;
    assert.ok(c.x + half + YARD_PIECE_GAP <= -1500 || c.x - half - YARD_PIECE_GAP >= -1200, `off the cultivation: ${c.x}`);
    // fitYardPieces keeps them apart too.
    b.x = a.x;
    fitYardPieces(st, yard);
    assert.ok(Math.abs(a.x - b.x) >= half * 2, 'fitted apart');
  });

  it('pieces keep clear of the yard\'s fixed things (the Magic Rock, a Craftybot\'s box), at the nearest clear spot', () => {
    assert.deepEqual([...YARD_FIXED_CLASSES], ['magic_rock', 'butler_box']);
    // The house's room starts at world x 1800; the rock reads at 1771, the delivery box stands at the rock's x - 124.
    const ground = { left: 0, right: 1776, y: 960 };
    const things = [
      { classId: 'butler_box', x1: 1600, x2: 1694, y: 960 },
      { classId: 'magic_rock', x1: 1744, x2: 1786, y: 964 },
      { classId: 'npc_crafty_bot', x1: 900, x2: 960, y: 960 }, // the bot walks about: not a fixed thing
      { classId: 'butler_box', x1: 1600, x2: 1694, y: 600 }, // up on the room's floor, not the yard's ground
    ];
    const spans = yardFixedSpans(things, ground);
    assert.deepEqual(spans, [{ x1: 1600, x2: 1694 }, { x1: 1744, x2: 1786 }]);
    const yard = yardSpan({ ...ground, spans }, 1800);
    const st = room({ furniture_fireplace: 1 });
    const half = Math.ceil(furnitureSize('furniture_fireplace', PIT).w / 2);
    // Let go right over the box: it stands beside it, its fire in view.
    const pit = placeFurniture(st, {}, 'furniture_fireplace', { x: 1647 - 1800, yard }).item;
    assert.equal(pit.yard, true);
    const box = { l: 1600 - 1800, r: 1694 - 1800 };
    assert.ok(pit.x + half + YARD_PIECE_GAP <= box.l || pit.x - half - YARD_PIECE_GAP >= box.r, `clear of the box: ${pit.x} (half ${half})`);
    assert.ok(pit.x + half + YARD_PIECE_GAP <= 1744 - 1800, 'and of the rock');
    // One saved behind the box before (the box drawn after it) is fitted clear of it.
    pit.x = 1647 - 1800;
    assert.equal(fitYardPieces(st, yard), 1);
    assert.ok(pit.x + half + YARD_PIECE_GAP <= box.l || pit.x - half - YARD_PIECE_GAP >= box.r, `fitted clear: ${pit.x}`);
    assert.deepEqual(yardFixedSpans(things, null), []);
  });

  it('the game hands its yard the fixed things on show, and fits the yard again once they are drawn', () => {
    const src = read('public/js/features/homes-feature.js');
    assert.match(src, /spans: \[\.\.\.yardCultSpans\(activeCult\(\)\), \.\.\.yardThingSpans\(ground\)\]/);
    assert.match(src, /spans: \[\.\.\.yardCultSpans\(treeYardCult\(\)\), \.\.\.yardThingSpans\(ground\)\]/);
    assert.match(src, /if \(scene\.yardRefit !== true && decor\.placed\.some\(isYardPiece\)\) \{/);
  });

  it('yardRefusalText says each reason', () => {
    assert.equal(yardRefusalText('indoor'), 'That stays indoors.');
    assert.equal(yardRefusalText('full'), 'The yard has room for 6 pieces.');
    assert.equal(yardRefusalText(''), '');
  });

  it('a room has no piece limit, so the yard\'s is its own', () => {
    assert.match(read('public/js/home-decor.js'), /No cap on the pieces a room holds/);
  });
});

describe('#1189 the game shows it (R85: greyed with the reason)', () => {
  const src = read('public/js/features/homes-feature.js');
  const builder = read('public/js/ui/home-builder.js');

  it('the tray greys what stays indoors while a carried piece is over the yard, and says why', () => {
    assert.match(src, /function trayYardReason\(row\) \{\n {2}if \(!trayYard\) return '';\n {2}if \(!goesOutdoors\(row\.classTsid, row\.upgradeId \|\| ''\)\) return YARD_PIECE_TEXT\.staysIndoors;/);
    assert.match(src, /off: Boolean\(yardOff\),\n {8}reason: yardOff,/);
    assert.match(src, /setTrayYard\(engine, snap\.yardRefused === 'full' \? 'full' : snap\.yard \|\| snap\.yardRefused \? 'over' : ''\);/);
    assert.match(builder, /if \(t\.off\) \{\n {6}markOff\(node, t\.reason \|\| t\.title \|\| ''\);/);
  });

  it('the carried piece over the yard wears its yard style, or fades with its reason by the pointer', () => {
    // #1531 routed the choice through carriedStyle (a previewed style wins too; tests/decorate-drag-style-1531.test.js
    // checks carriedStyle itself): over the yard the ghost still wears snap.upgradeId, elsewhere its own style.
    assert.match(src, /ghostWear\(g, placing\.classTsid, carriedStyle\(\{\n {8}own,\n {8}preview,\n {8}yard: Boolean\(snap\.yard\),\n {8}yardStyle: snap\.upgradeId,/);
    assert.match(src, /if \(drag && e && placing\?\.kind === 'furniture' && drag\.over === 'room'\) return showWorldDropTip\(yardGhost, true, e\.clientX, e\.clientY\);/);
  });

  it('Carry out to the yard stays in the menu (phones) and in Decorate\'s actions, greyed with the reason when the yard is full', () => {
    assert.match(src, /\.\.\.\(why \? \{ disabled: true, reason: yardRefusalText\(why, yard\) \} : \{\}\)/);
    assert.match(src, /\.\.\.lightButtons\(engine, item\),\n {4}\.\.\.yardButtons\(engine, item\),/);
  });

  it('yardPlaceText names the back yard (walk left) and root cellar clearly and carryYardPiece toasts where it went', () => {
    const back = yardPlaceText('back');
    assert.equal(back.carryOut, 'Carry to the back yard');
    assert.match(back.carryOutTip, /back yard \(to the left\)/i);
    assert.match(back.outToast('Glitchmas Tree', false), /back yard.*walk left/i);
    assert.match(back.inToast('Glitchmas Tree', true), /back inside the house/i);

    const cellar = yardPlaceText('cellar');
    assert.equal(cellar.carryOut, 'Carry to the root cellar');
    assert.match(cellar.outToast('Glitchmas Tree', false), /root cellar/i);

    const tree = yardPlaceText('treehouse');
    assert.equal(tree.carryOut, YARD_PIECE_TEXT.carryOut);
    assert.match(tree.outToast('Glitchmas Tree', false), /treehouse yard.*walk left/i);

    // A yard of any other home names no home it is not.
    for (const kind of ['model', 'shed']) {
      const other = yardPlaceText(kind);
      assert.deepEqual(Object.keys(other).sort(), Object.keys(back).sort());
      for (const word of Object.values(other)) assert.doesNotMatch(typeof word === 'function' ? `${word('Tree', false)} ${word('Tree', true)}` : word, /house|cellar|apartment|undefined/i);
    }

    assert.match(src, /engine\.toast\?\.\(out \? copy\.outToast\(name, meInYard\) : copy\.inToast\(name, meInYard\), 4500\);/);
  });
});
