/**
 * Gwendolyn's Task quick fixes toward the Snaps (Austin 2026-12-19, quick fixes after #1576):
 * the Inner Mind's EXIT is Tiny Speck's arbito_arrow_1 (arbito1.swf), its floor has no grey line,
 * and the Chamber fades its trees into black near the floor, with no exit glow and a soft, tight
 * halo round Gwendolyn (research/wayback/raw/snaps/gwendolyn_inner_mind/, gwendolyn_chamber/).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as kit from '../public/js/quest-rooms/kit.js?v=797b52c2';
import { GWENDOLYN_INNER_FILES } from '../public/js/quest-rooms/gwendolyn-inner-art.js?v=c2506968';
import { CHAMBER_FADE, GWEN_HALO, INNER_FLOOR_BLEND, innerLayout } from '../public/js/quest-rooms/gwendolyn.js?v=eab16d27';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = (p) => join(root, 'public', p);
const src = readFileSync(pub('js/quest-rooms/gwendolyn.js'), 'utf8');
const fnBody = (name) => {
  const at = src.indexOf(`function ${name}(`);
  assert.ok(at >= 0, name);
  return src.slice(at, src.indexOf('\n}\n', at));
};
const sha16 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 16);

describe('The Inner Mind EXIT is arbito1.swf arbito_arrow_1', () => {
  const plan = JSON.parse(readFileSync(join(root, 'tools/room-art/gwendolyn_inner_mind.json'), 'utf8'));

  it('builds the arrow in the gwendolyn_inner_mind room-art set', () => {
    const row = plan.pieces.arbito_arrow_1;
    assert.ok(row, 'arbito_arrow_1 in the plan');
    assert.equal(row.swf, 'bundle:arbito1.swf#arbito_arrow_1');
    const [file, w, h] = GWENDOLYN_INNER_FILES.arbito_arrow_1;
    assert.deepEqual([file, w, h], [row.file, ...row.world]);
    const path = pub(`assets/sprites/quest-rooms/gwendolyn/inner_mind/${file}`);
    assert.ok(existsSync(path), file);
    assert.equal(sha16(path), row.sha);
    // About the size the hand-drawn arrow had (134 x 68).
    assert.ok(w > 100 && w < 180 && h > 60 && h < 120, `${w} x ${h}`);
  });

  it('draws the arrow sprite with the EXIT label, no hand-drawn arrow', () => {
    const body = fnBody('drawExitArrow');
    assert.match(body, /GWENDOLYN_INNER_FILES\.arbito_arrow_1/);
    assert.match(body, /'EXIT'/);
    assert.doesNotMatch(body, /PIXI\.Graphics|lineTo\(/);
  });
});

describe('The Inner Mind floor has no line', () => {
  it('draws the white floor without the 3 px grey line, and keeps the walkable floor', () => {
    const body = fnBody('buildInner');
    assert.doesNotMatch(body, /0xe9e5f6/);
    assert.doesNotMatch(body, /rect\(0, L\.FLOOR, L\.W, 3\)/);
    assert.ok(INNER_FLOOR_BLEND > 0 && INNER_FLOOR_BLEND <= 80);
    const L = innerLayout(kit);
    const floor = L.platforms.find((p) => p.id === 'im_floor');
    assert.deepEqual([floor.x1, floor.x2, floor.y1], [0, L.W, L.FLOOR]);
  });
});

describe("Gwendolyn's Chamber looks as its Snaps do", () => {
  it('fades the trees and sprigs into black toward the floor', () => {
    const stops = CHAMBER_FADE.stops;
    assert.equal(stops[0][1], 0, 'clear at the top of the fade');
    assert.ok(stops.at(-1)[1] >= 0.85, 'near black at the floor');
    for (let i = 1; i < stops.length; i++) {
      assert.ok(stops[i][0] > stops[i - 1][0] && stops[i][1] >= stops[i - 1][1], 'darkening downward');
    }
    // About the view's bottom third over the floor.
    assert.ok(CHAMBER_FADE.top >= 180 && CHAMBER_FADE.top <= 320, `${CHAMBER_FADE.top}`);
    assert.match(fnBody('buildChamber'), /chamberFloorFade\(PIXI, L\)/);
  });

  it('has no stepped glow at the exit', () => {
    assert.doesNotMatch(fnBody('buildChamber'), /exitGlow|ellipse\(/);
  });

  it("gives Gwendolyn a tight, smooth halo, not stepped ellipses", () => {
    const body = fnBody('enterChamber');
    assert.doesNotMatch(body, /ellipse\(/);
    assert.match(body, /gwenHalo\(PIXI\)/);
    assert.match(fnBody('gwenHalo'), /createRadialGradient/);
    assert.ok(GWEN_HALO.w <= 160 && GWEN_HALO.h <= 220, 'tight round her');
    assert.ok(GWEN_HALO.alpha > 0 && GWEN_HALO.alpha < 0.6, 'soft');
  });
});
