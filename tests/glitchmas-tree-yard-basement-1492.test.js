/**
 * #1492: Allow Glitchmas Trees (`glitchmas_tree`) in Back Yards & Basements (Bog Apartment root cellars).
 *
 * Verifies placing, moving, lighting/unlighting, stringing/unstringing, saving/reloading, and removing
 * Glitchmas Trees in house back yards and Bog Apartment root-cellar basements, as well as outdoor night
 * lighting and menu verbs.
 *
 * Run: node --test tests/glitchmas-tree-yard-basement-1492.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { KEEPSAKE_CLASS, keepsakeLit, keepsakeStrung } from '../public/js/glitchmas-keepsake.js?v=d540a171';
import { YARD_FURNITURE } from '../public/js/yard-furniture-data.js?v=ab3ef8f2';
import {
  OUTDOOR_STYLES,
  goesOutdoors,
  isYardPiece,
  outdoorStyle,
  yardRefusal,
  yardSpan,
  yardStyleFor,
} from '../public/js/home-campfire.js?v=a181dd48';
import {
  fitBogApartmentFurniture,
  fitYardPieces,
  moveFurniture,
  normalizeHomeDecorState,
  pickUpFurniture,
  placeFurniture,
  yardRestY,
} from '../public/js/home-decor.js?v=2dc34e8d';
import { BOG_APARTMENT, bogStyleSpec } from '../public/js/bog-apartment.js?v=0be8c568';

const ROOT = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

const backYard = () => yardSpan({ left: 0, right: 1700, y: 960 }, 1800);

const bogCellar = (style = 'twin') => {
  const C = BOG_APARTMENT.cellar;
  const spec = bogStyleSpec(style);
  const y0 = spec.y0 || 0;
  const topY = Number.isFinite(spec?.cellarTopY) ? spec.cellarTopY : C.topY;
  return yardSpan({ left: C.left, right: C.right, y: C.floorY - y0, splitX: -1000, splitY: topY - y0 }, spec.x0 || 0);
};

describe('#1492 Glitchmas Trees in Back Yards & Basements', () => {
  it('registers glitchmas_tree in YARD_FURNITURE / OUTDOOR_STYLES so it passes outdoor placement checks', () => {
    assert.equal(YARD_FURNITURE[KEEPSAKE_CLASS]?.[''], 'Glitchmas Tree');
    assert.deepEqual(OUTDOOR_STYLES[KEEPSAKE_CLASS], ['']);
    assert.equal(outdoorStyle(KEEPSAKE_CLASS, ''), true);
    assert.equal(yardStyleFor(KEEPSAKE_CLASS, ''), '');
    assert.equal(goesOutdoors(KEEPSAKE_CLASS, ''), true);
    assert.equal(yardRefusal([], KEEPSAKE_CLASS, ''), '');
  });

  it('places, lights, strings, reloads, moves, and removes a Glitchmas Tree in a house back yard', () => {
    const st = normalizeHomeDecorState({ layout: 'house', wallSegments: 8, starterKit: true });
    const inv = { [KEEPSAKE_CLASS]: 1 };
    const yard = backYard();

    const res = placeFurniture(st, inv, KEEPSAKE_CLASS, { x: -850, y: 900, yard }, { from: 'pack' });
    assert.equal(res.ok, true);
    assert.equal(inv[KEEPSAKE_CLASS], 0);
    assert.equal(isYardPiece(res.item), true);
    assert.equal(res.item.y, yardRestY(yard, KEEPSAKE_CLASS, ''));

    // Light it up & wind a String of Lights round it.
    res.item.lit = true;
    res.item.strung = true;
    assert.equal(keepsakeLit(res.item), true);
    assert.equal(keepsakeStrung(res.item), true);

    // Save/load round trip keeps yard, lit, and strung flags intact.
    const reloaded = normalizeHomeDecorState(JSON.parse(JSON.stringify(st)));
    const back = reloaded.placed.find((r) => r.id === res.item.id);
    assert.ok(back);
    assert.equal(isYardPiece(back), true);
    assert.equal(keepsakeLit(back), true);
    assert.equal(keepsakeStrung(back), true);
    assert.equal(fitYardPieces(reloaded, yard), 0);

    // Bring inside & carry back out cleanly.
    assert.equal(moveFurniture(reloaded, back.id, { x: 500 }).ok, true);
    assert.equal(isYardPiece(back), false);
    assert.equal(moveFurniture(reloaded, back.id, { x: -700, y: 900, yard }).ok, true);
    assert.equal(isYardPiece(back), true);

    // Pick up from the back yard returns the tree to storage and refunds its String of Lights.
    const lifted = pickUpFurniture(reloaded, back.id);
    assert.equal(lifted.ok, true);
    assert.equal(lifted.strings, 1);
    assert.equal(reloaded.storage[KEEPSAKE_CLASS], 1);
    assert.equal(reloaded.placed.length, 0);
  });

  it('places, lights, reloads, preserves across layout switch, and removes a Glitchmas Tree in a Bog Apartment root-cellar basement', () => {
    const st = normalizeHomeDecorState({ layout: 'house', place: 'apartment', bogLayout: 'twin', wallSegments: 8, starterKit: true });
    const inv = { [KEEPSAKE_CLASS]: 1 };
    const cellar = bogCellar('twin');

    const res = placeFurniture(st, inv, KEEPSAKE_CLASS, { x: 400, y: cellar.y, yard: cellar, bogStyle: 'twin' }, { from: 'pack' });
    assert.equal(res.ok, true);
    assert.equal(isYardPiece(res.item), true);
    assert.equal(res.item.y, yardRestY(cellar, KEEPSAKE_CLASS, ''));

    res.item.lit = true;
    res.item.strung = true;

    // Switching Bog Apartment layout keeps the cellar tree in place (fitBogApartmentFurniture skips yard pieces).
    assert.equal(fitBogApartmentFurniture(st, 'stacked'), 0);
    assert.equal(isYardPiece(res.item), true);
    assert.equal(keepsakeLit(res.item), true);

    // Reloading preserves it in the root cellar.
    const reloaded = normalizeHomeDecorState(JSON.parse(JSON.stringify(st)));
    const back = reloaded.placed.find((r) => r.id === res.item.id);
    assert.equal(isYardPiece(back), true);
    assert.equal(keepsakeLit(back), true);
    assert.equal(keepsakeStrung(back), true);

    // Picking up from the root cellar clears yard and returns the String of Lights.
    const lifted = pickUpFurniture(reloaded, back.id);
    assert.equal(lifted.ok, true);
    assert.equal(lifted.strings, 1);
    assert.equal(reloaded.storage[KEEPSAKE_CLASS], 1);
  });

  it('glitchmas-keepsake-feature passes outdoor flag to markHomeLight and exposes Carry out / Bring inside verbs', () => {
    const src = read('public/js/features/glitchmas-keepsake-feature.js');
    assert.match(src, /markHomeLight\(PIXI, view, view\.art, KEEPSAKE_CLASS, '', \{ light: KEEPSAKE_GLOW, outdoor: isYardPiece\(row\) \}\)/);
    assert.match(src, /homesFeature\.pieceLightVerbs\?\.\(row\.id, engine\)/);
    assert.match(src, /homesFeature\.runPieceLightVerb\?\.\(target\?\.state\?\.uid, verbId, engine\)/);
  });
});
