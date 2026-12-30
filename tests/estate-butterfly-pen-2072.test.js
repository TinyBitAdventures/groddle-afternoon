/**
 * #2072: Alakol Estates have a basement pig pen (`bounds.pen === true`) that keeps ground animals
 * (piggies, chickens) inside the pen, but butterflies must fly freely across the whole estate
 * instead of being trapped in the basement pen — both when released by the owner
 * (`animal-husbandry-feature.js addExtraAnimal`) and when viewed by owner or visitors
 * (`yard-wander.js resolveAnimalBounds` / `yard-verbs-mp-feature.js`).
 *
 * Run: node --test tests/estate-butterfly-pen-2072.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { resolveAnimalBounds, yardWindow } from '../public/js/yard-wander.js?v=9c3a24ea';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const husbandrySrc = readFileSync(join(root, 'public/js/features/animal-husbandry-feature.js'), 'utf8');
const visitYardSrc = readFileSync(join(root, 'public/js/features/yard-verbs-mp-feature.js'), 'utf8');

const ALAKOL_PEN_BOUNDS = Object.freeze({
  left: 30,
  wall: 665,
  yardFloorY: 1288,
  pen: true,
});

describe('#2072: Alakol Estate basement pig pen keeps ground animals in pen, lets butterflies roam whole estate', () => {
  it('resolveAnimalBounds keeps piggies and chickens in the basement pen', () => {
    for (const classId of ['npc_piggy', 'npc_chicken']) {
      assert.deepEqual(
        resolveAnimalBounds({ classId, x: 2200, homeX: 2200, homeY: 620 }, { bounds: ALAKOL_PEN_BOUNDS, worldLeft: 0 }),
        { worldLeft: 30, wall: 665, yardSide: true, spawnRefY: 1288 },
        classId,
      );
    }
  });

  it('resolveAnimalBounds lets npc_butterfly roam the full estate and keeps its saved homeY', () => {
    const upstairs = resolveAnimalBounds(
      { classId: 'npc_butterfly', x: 2200, homeX: 2200, homeY: 620 },
      { bounds: ALAKOL_PEN_BOUNDS, worldLeft: 0 },
    );
    assert.deepEqual(upstairs, { worldLeft: 0, wall: null, yardSide: false, spawnRefY: 620 });

    const win = yardWindow({ homeX: 2200, worldLeft: upstairs.worldLeft, worldW: 3600, wall: upstairs.wall });
    assert.ok(win.right > 665 && win.right - win.left > 2000, `butterfly window should roam the whole estate (not pen <= 665), got ${JSON.stringify(win)}`);
  });

  it('resolveAnimalBounds falls back to yardFloorY when a butterfly has no saved homeY yet', () => {
    const noY = resolveAnimalBounds(
      { classId: 'npc_butterfly', x: 1800, homeX: 1800 },
      { bounds: ALAKOL_PEN_BOUNDS, worldLeft: -100 },
    );
    assert.deepEqual(noY, { worldLeft: -100, wall: null, yardSide: false, spawnRefY: 1288 });
  });

  it('animal-husbandry-feature addExtraAnimal passes classId to resolveAnimalBounds (owner release)', () => {
    assert.match(
      husbandrySrc,
      /function addExtraAnimal[\s\S]{0,650}resolveAnimalBounds\(\{\s*classId,\s*x,\s*homeX:\s*x,\s*homeY:\s*engine\.player\?\.y\s*\}/,
    );
  });

  it('yard-verbs-mp-feature passes the full animal row (including classId) to resolveAnimalBounds (visitor view)', () => {
    assert.match(
      visitYardSrc,
      /resolveAnimalBounds\(row,\s*\{\s*bounds:\s*visit\.bounds,\s*worldLeft:\s*engine\.worldLeft,\s*stick\s*\}\)/,
    );
  });
});
