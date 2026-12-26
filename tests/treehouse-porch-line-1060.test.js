/**
 * #1060 follow-up (players walked below the porch's branch boards, not on them): the walk line over the boards
 * (js/treehouse.js TREEHOUSE_PORCH_LINE) is Tiny Speck's, along the middle of the boards' top face, measured
 * from every placed platform_branch_boards_01_g1 in the 2012 street files (tools/build-treehouse-porch-line.mjs).
 * It sat 46 px under the boards' top edge before. Every porch of Doon Way Treehouses and the treehouse's back
 * ledge stand on it; the door's foot and the name plank under the porch's end stay right.
 *
 * Run: node --test tests/treehouse-porch-line-1060.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const { TREEHOUSE, TREEHOUSE_BLOCKS, TREEHOUSE_BOARDS_NATIVE_H, TREEHOUSE_PORCH_LINE, treehouseFloorLines, treehouseLedge, treehouseLedgeY } = await import('../public/js/treehouse.js?v=2073ab2a');
const { PORCH_DOOR_FOOT, PORCH_DOOR_FX, PORCH_RISE, QUARTER_ART, quarterLotLayouts } = await import('../public/js/treehouse-quarter.js?v=88d306ba');
const { TREEHOUSE_PLANK, plankAt } = await import('../public/js/treehouse-name-plank.js?v=98c7e1ef');
const { LOCATION_XML, measureAll, measureLocation } = await import('../tools/build-treehouse-porch-line.mjs');

const QUARTER = JSON.parse(readFileSync(join(root, 'public/assets/streets', `${TREEHOUSE_BLOCKS[0].tsid}.json`), 'utf8'));
/** Glitch's medians over the boards (224 placed copies on the 2012 streets; px above the deco's foot, native). */
const GLITCH = { 0.15: 126, 0.25: 148, 0.35: 165, 0.45: 164, 0.55: 156, 0.65: 123, 0.75: 88, 0.85: 66 };
const yAt = (line, x) => {
  for (let i = 1; i < line.length; i += 1) {
    const a = line[i - 1];
    const b = line[i];
    if (x >= Math.min(a.x, b.x) && x <= Math.max(a.x, b.x)) return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x || 1);
  }
  return null;
};

describe("#1060: the porch boards' walk line is Glitch's, on the boards' top face", () => {
  it("within 10 px of Glitch's walk lines over the boards at every fraction (it was 20-33 px under them)", () => {
    for (const [fx, up] of TREEHOUSE_PORCH_LINE) {
      if (GLITCH[fx] == null) continue;
      assert.ok(Math.abs(up - GLITCH[fx]) <= 10, `fx ${fx}: ours ${up} px above the deco foot, Glitch ${GLITCH[fx]}`);
    }
  });

  it('is what the street files say (tools/build-treehouse-porch-line.mjs), not a hand trace', { skip: existsSync(LOCATION_XML) ? false : `no street files at ${LOCATION_XML}` }, () => {
    const got = measureAll();
    assert.deepEqual(TREEHOUSE_PORCH_LINE.map((r) => [...r]), got.line);
    assert.ok(got.counts.every((n) => n >= 100), `enough copies at each fraction: ${got.counts}`);
  });

  it('the measure reads a street file: a flipped copy is read back to the art\'s own left; the higher of two lines', () => {
    const xml = `<object id="middleground"><object id="platform_lines">
      <object id="p1"><object id="start"><int id="x">-400</int><int id="y">-150</int></object><object id="end"><int id="x">400</int><int id="y">-150</int></object></object>
      <object id="p2"><object id="start"><int id="x">-400</int><int id="y">-20</int></object><object id="end"><int id="x">400</int><int id="y">-20</int></object></object>
    </object><object id="decos"><object id="b"><int id="x">0</int><int id="y">0</int><int id="w">600</int><int id="h">184</int><bool id="h_flip">true</bool><str id="sprite_class">platform_branch_boards_01_g1</str></object></object></object>`;
    const got = measureLocation(xml);
    assert.equal(got.length, 10);
    for (const { up } of got) assert.equal(Math.round(up), Math.round((150 * TREEHOUSE_BOARDS_NATIVE_H) / 184));
  });
});

describe('#1060: every Doon Way porch stands on it, the door and the plank with it', () => {
  const lots = QUARTER.treehouses.lots;
  const P = QUARTER_ART.porch;
  const k = P.h / TREEHOUSE_BOARDS_NATIVE_H;
  const built = new Map(QUARTER.treehouses.lots.map((l) => [l.lot, l]));
  const layouts = quarterLotLayouts(QUARTER.platforms.filter((p) => !String(p.id).startsWith('plat_treehouse_')), TREEHOUSE_BLOCKS[0]).filter(Boolean);

  it('all seven lots: the built street is current, its walk line on the boards\' face, the door at its foot over the line', () => {
    assert.equal(lots.length, 7);
    for (const l of lots) {
      const porch = QUARTER.layers.flatMap((L) => L.decos || []).find((d) => d.id === `treehouse_porch_${l.lot}`);
      assert.ok(porch, `lot ${l.lot}: its porch deco`);
      // The line's every point stands TREEHOUSE_PORCH_LINE above the porch deco's foot (drawn px).
      const walk = QUARTER.platforms.filter((p) => String(p.id).startsWith(`plat_treehouse_${l.lot}_`));
      assert.ok(walk.length >= 9, `lot ${l.lot}: its porch walk line`);
      const sill = l.floorY - PORCH_RISE;
      assert.equal(l.door.y, sill + PORCH_DOOR_FOOT, `lot ${l.lot}: the door's foot`);
      const pts = walk.flatMap((p) => [{ x: p.x1, y: p.y1 }, { x: p.x2, y: p.y2 }]).sort((a, b) => a.x - b.x);
      const doorY = yAt(pts, l.door.x);
      assert.ok(Math.abs(doorY - l.door.y) <= 1, `lot ${l.lot}: feet at the door's foot (${doorY} vs ${l.door.y})`);
      {
        const foot = porch.y;
        for (const [fx, up] of TREEHOUSE_PORCH_LINE) {
          const x = porch.x + (fx - 0.5) * P.w;
          const y = yAt(pts, x);
          if (y != null) assert.ok(Math.abs(foot - y - up * k) <= 1.5, `lot ${l.lot} fx ${fx}`);
        }
      }
    }
  });

  it("the layout's line: no dip at the door, Glitch's shape all along; the porch's foot set so the door's foot is on it", () => {
    for (const lay of layouts) {
      const atDoor = lay.porch.line[TREEHOUSE_PORCH_LINE.findIndex(([f]) => f === PORCH_DOOR_FX)];
      assert.equal(atDoor.y, lay.door.y, `lot ${lay.lot}`);
      TREEHOUSE_PORCH_LINE.forEach(([, up], i) => assert.ok(Math.abs(lay.porch.y - lay.porch.line[i].y - up * k) <= 1, `lot ${lay.lot} point ${i}`));
      assert.equal(lay.vine.top, (lay.trunkSide === 'right' ? lay.porch.line[1] : lay.porch.line.at(-2)).y - 6);
      const b = built.get(lay.lot);
      assert.deepEqual({ door: b.door, vine: b.vine }, { door: lay.door, vine: { x: lay.vine.x, top: lay.vine.top } }, `lot ${lay.lot}: the built street is current`);
    }
  });

  it("the name plank still hangs right under the porch's end: its top under the walk line there, within a board's depth", () => {
    for (const l of lots) {
      const lay = layouts.find((x) => x.lot === l.lot);
      for (const w of [TREEHOUSE_PLANK.w, TREEHOUSE_PLANK.wMax]) {
        const at = plankAt(l, { l: 0, t: 0 }, w);
        const lineY = yAt(lay.porch.line, at.x);
        assert.ok(lineY != null, `lot ${l.lot}: the plank is under the porch`);
        const top = at.y - at.h / 2;
        assert.ok(top > lineY - 12 && top < lineY + 40, `lot ${l.lot} w ${w}: plank top ${top} vs walk line ${lineY}`);
      }
    }
  });
});

describe("#1060: the treehouse's back ledge stands on the same line, and its drop still lands", () => {
  it('its line runs from the ragged end in to the deck, on the boards\' face, the deck\'s floor at the join', () => {
    const L = treehouseLedge(620);
    const S = TREEHOUSE.back.ledge;
    const doorY = 620 + TREEHOUSE.back.doorDip;
    const k = (S.h / TREEHOUSE_BOARDS_NATIVE_H) * S.scale;
    assert.equal(L.line.at(-1).x, 0);
    assert.equal(L.line.at(-1).y, doorY);
    const used = TREEHOUSE_PORCH_LINE.filter(([fx]) => fx <= S.joinFx);
    used.forEach(([, up], i) => assert.ok(Math.abs(L.y - L.line[i].y - up * k) <= 1, `point ${i}`));
    assert.ok(L.line.every((p) => p.y >= doorY - 2 && p.y - doorY <= 80), 'never over the doorway porch, the ragged end at most 80 px down');
    assert.equal(treehouseLedgeY(L.endX - 1), null, 'past the ragged end: nothing under you');
    // Lane treeyard: off the end you fall clear, down to the yard's floor (nothing else under the landing's end).
    const under = treehouseFloorLines(620).filter((l) => Math.min(l.x1, l.x2) <= L.endX - 50 && Math.max(l.x1, l.x2) >= L.endX - 50);
    assert.deepEqual(under.map((l) => l.id), ['treehouse-yard-floor'], 'off the end you fall clear, to the yard');
  });
});
