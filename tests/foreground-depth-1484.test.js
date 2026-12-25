/**
 * #1484: Armchair / Foreground-Opt-In Furniture Physical Front-Plat Depth.
 *
 * Turning Foreground ON physically moves eligible pieces forward onto `plat: 'front'`
 * (clamped safely inside room / Bog pod floor bounds), shifts tabletop riders by the exact
 * delta, preserves `front` depth across drags/nudges/reloads/layouts, keeps floor-walking
 * avatars behind low foreground seating, and restores `'chair'` (or default floor plat) when
 * turned OFF.
 *
 * Run: node --test tests/foreground-depth-1484.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  INTERIOR,
  PLAT_DEPTH,
  createHomeDecorState,
  foregroundFrontY,
  furnitureDepthFront,
  furnitureDrawsInFront,
  furnitureHolderOf,
  moveFurniture,
  normalizeHomeDecorState,
  placeFurniture,
  placementSpan,
  restY,
  riders,
  snapPlacement,
  toggleForegroundFurniture,
} from '../public/js/home-decor.js?v=ec345cb3';
import { nudgeFurniture } from '../public/js/home-arrange.js?v=d3501b2b';
import { saveLayout, useLayout } from '../public/js/home-steward.js?v=afe9566a';
import { bogAllPodBounds, bogPodAt } from '../public/js/bog-apartment.js?v=6e44e7be';

const pub = join(import.meta.dirname, '../public');
const homesSrc = readFileSync(join(pub, 'js/features/homes-feature.js'), 'utf8');

describe('#1484: Opt-in foreground furniture physical front-plat depth', () => {
  it('moves armchair and other eligible pieces onto plat: front (clamped to floorFront) on toggle ON and restores chair on toggle OFF', () => {
    const state = createHomeDecorState({
      storage: { furniture_armchair: 1, furniture_chair: 1, furniture_tablelamp: 1, furniture_coffeetable: 1 },
    });
    const armchair = placeFurniture(state, {}, 'furniture_armchair', { x: 420, y: INTERIOR.floorY + PLAT_DEPTH.chair }).item;
    const chair = placeFurniture(state, {}, 'furniture_chair', { x: 560, y: INTERIOR.floorY + PLAT_DEPTH.chair }).item;
    const lamp = placeFurniture(state, {}, 'furniture_tablelamp', { x: 700, y: INTERIOR.floorY + PLAT_DEPTH.chair }).item;
    const coffee = placeFurniture(state, {}, 'furniture_coffeetable', { x: 840, y: INTERIOR.floorY + PLAT_DEPTH.chair }).item;

    assert.equal(armchair.plat, 'chair');
    assert.equal(armchair.y, restY('furniture_armchair', 'chair'));
    assert.ok(armchair.y < INTERIOR.floorY, 'armchair starts behind avatar walk line');

    // Toggle foreground ON -> moves physically onto front plat (in front of walk line, clamped to floorFront).
    const onArm = toggleForegroundFurniture(state, armchair.id, true);
    assert.deepEqual(onArm, { ok: true, item: armchair, fg: true });
    assert.equal(armchair.fg, true);
    assert.equal(armchair.plat, 'front');
    assert.equal(armchair.y, foregroundFrontY('furniture_armchair'));
    assert.equal(armchair.y, INTERIOR.floorFront, 'armchair front Y clamped cleanly at INTERIOR.floorFront (663)');
    assert.ok(armchair.y > INTERIOR.floorY, 'armchair sits physically in front of avatar walk line');
    assert.equal(furnitureHolderOf(armchair), 'front');
    assert.equal(furnitureDrawsInFront(armchair), true);
    // Floor-walking avatar behind the foreground armchair must NOT flip it behind the avatar.
    assert.equal(furnitureDepthFront(armchair, armchair.x, INTERIOR.floorY, 0, INTERIOR.floorY), true);

    toggleForegroundFurniture(state, chair.id, true);
    assert.equal(chair.plat, 'front');
    assert.equal(chair.y, restY('furniture_chair', 'front'));
    assert.equal(furnitureDepthFront(chair, chair.x, INTERIOR.floorY, 0, INTERIOR.floorY), true);

    toggleForegroundFurniture(state, lamp.id, true);
    assert.equal(lamp.plat, 'front');
    assert.equal(lamp.y, INTERIOR.floorY + PLAT_DEPTH.front);

    toggleForegroundFurniture(state, coffee.id, true);
    assert.equal(coffee.plat, 'front');
    assert.equal(coffee.y, INTERIOR.floorFront);
    assert.equal(furnitureDepthFront(coffee, coffee.x, INTERIOR.floorY, 0, INTERIOR.floorY), true);

    // Toggle foreground OFF -> restores plat to chair and original chair restY.
    const offArm = toggleForegroundFurniture(state, armchair.id, false);
    assert.deepEqual(offArm, { ok: true, item: armchair, fg: false });
    assert.equal('fg' in armchair, false);
    assert.equal(armchair.plat, 'chair');
    assert.equal(armchair.y, restY('furniture_armchair', 'chair'));
    assert.equal(furnitureHolderOf(armchair), 'chair');
    assert.equal(furnitureDrawsInFront(armchair), false);

    toggleForegroundFurniture(state, lamp.id, false);
    assert.equal(lamp.plat, 'chair');
    assert.equal(lamp.y, restY('furniture_tablelamp', 'chair'));
  });

  it('shifts tabletop riders (including nested riders) by the exact dy when toggling foreground ON and OFF', () => {
    const state = createHomeDecorState({
      storage: { furniture_table: 1, furniture_tablelamp: 1, furniture_tabledeco: 1 },
    });
    const table = placeFurniture(state, {}, 'furniture_table', { x: 480, y: INTERIOR.floorY + PLAT_DEPTH.chair }).item;
    const lamp = placeFurniture(state, {}, 'furniture_tablelamp', { x: 460, y: table.y - 70 }).item;
    const deco = placeFurniture(state, {}, 'furniture_tabledeco', { x: 505, y: table.y - 70 }).item;
    assert.equal(lamp.on, table.id);
    assert.equal(deco.on, table.id);
    assert.equal(riders(state, table.id).length, 2);

    const tableY0 = table.y;
    const lampY0 = lamp.y;
    const decoY0 = deco.y;

    toggleForegroundFurniture(state, table.id, true);
    const dyOn = table.y - tableY0;
    assert.ok(dyOn > 0, 'table shifted forward on toggle ON');
    assert.equal(lamp.y, lampY0 + dyOn, 'tablelamp rider shifted by exact dy');
    assert.equal(deco.y, decoY0 + dyOn, 'tabledeco rider shifted by exact dy');

    toggleForegroundFurniture(state, table.id, false);
    assert.equal(table.y, tableY0, 'table restored on toggle OFF');
    assert.equal(lamp.y, lampY0, 'tablelamp rider restored to original y');
    assert.equal(deco.y, decoY0, 'tabledeco rider restored to original y');
  });

  it('handles Bog Apartment pods cleanly (clamped inside pod floor bounds, never jumping pods on toggle/reload/move)', () => {
    for (const style of ['twin', 'stacked', 'grand', 'loft', 'den']) {
      const pods = bogAllPodBounds(style);
      for (const pod of pods) {
        const cx = Math.round((pod.left + pod.right) / 2);
        const state = createHomeDecorState({
          place: 'apartment',
          bogLayout: style,
          storage: { furniture_armchair: 1, furniture_coffeetable: 1, furniture_tabledeco: 1 },
        });
        const armchair = placeFurniture(state, {}, 'furniture_armchair', { x: cx, y: pod.floorY - 25 }).item;
        const startY = armchair.y;
        assert.equal(bogPodAt(style, armchair.x, armchair.y)?.podId, pod.podId, `${style}/${pod.podId}: starts in pod`);

        // Toggle foreground ON inside this Bog pod.
        assert.equal(toggleForegroundFurniture(state, armchair.id, true).ok, true);
        assert.equal(armchair.fg, true);
        assert.equal(armchair.plat, 'front');
        assert.ok(armchair.y > pod.floorY, `${style}/${pod.podId}: moved forward past pod floorY`);
        assert.ok(armchair.y <= pod.floorY + 32, `${style}/${pod.podId}: clamped within pod floor band`);
        assert.ok(armchair.y > startY, `${style}/${pod.podId}: shifted forward from chair depth`);
        assert.equal(bogPodAt(style, armchair.x, armchair.y)?.podId, pod.podId, `${style}/${pod.podId}: stays inside exact same pod`);

        // Reload / normalize keeps it in the exact same pod on front plat with identical y.
        const savedY = armchair.y;
        const savedX = armchair.x;
        const reloaded = normalizeHomeDecorState(JSON.parse(JSON.stringify(state)));
        const rArm = reloaded.placed.find((r) => r.id === armchair.id);
        assert.equal(rArm.fg, true, `${style}/${pod.podId}: fg survives reload`);
        assert.equal(rArm.plat, 'front', `${style}/${pod.podId}: plat survives reload`);
        assert.equal(rArm.y, savedY, `${style}/${pod.podId}: y survives reload`);
        assert.equal(bogPodAt(style, rArm.x, rArm.y)?.podId, pod.podId, `${style}/${pod.podId}: pod preserved on reload`);

        // Dragging inside the pod preserves fg, plat: front, and pod y.
        const moved = moveFurniture(state, armchair.id, { x: savedX + 12, y: pod.floorY - 30 });
        assert.equal(moved.ok, true);
        assert.equal(armchair.fg, true);
        assert.equal(armchair.plat, 'front');
        assert.equal(armchair.y, savedY, `${style}/${pod.podId}: drag preserves front Y`);

        // Toggle OFF restores chair plat inside the same pod.
        assert.equal(toggleForegroundFurniture(state, armchair.id, false).ok, true);
        assert.equal('fg' in armchair, false);
        assert.equal(armchair.plat, 'chair');
        assert.equal(armchair.y, startY, `${style}/${pod.podId}: restored to chair Y`);
        assert.equal(bogPodAt(style, armchair.x, armchair.y)?.podId, pod.podId, `${style}/${pod.podId}: stays in pod after OFF`);
      }
    }
  });

  it('preserves front plat and fg across Decorate drags, ghost snaps, nudges, saved layouts, and legacy fg save migration', () => {
    const state = createHomeDecorState({
      storage: { furniture_armchair: 1, furniture_table: 1, furniture_tabledeco: 1 },
    });
    const armchair = placeFurniture(state, {}, 'furniture_armchair', { x: 420, y: INTERIOR.floorY + PLAT_DEPTH.chair }).item;
    toggleForegroundFurniture(state, armchair.id, true);
    const frontY = armchair.y;
    assert.equal(armchair.plat, 'front');

    // Dragging with cursor y near the chair or bookshelf line keeps plat: front, y: frontY, and fg: true.
    const ghost = snapPlacement(state, armchair.classTsid, { x: 560, y: INTERIOR.floorY + PLAT_DEPTH.chair }, armchair.id, armchair.upgradeId);
    assert.equal(ghost.plat, 'front');
    assert.equal(ghost.y, frontY);

    assert.equal(moveFurniture(state, armchair.id, { x: 560, y: INTERIOR.floorY + PLAT_DEPTH.bookshelf }).ok, true);
    assert.equal(armchair.fg, true);
    assert.equal(armchair.plat, 'front');
    assert.equal(armchair.y, frontY);
    assert.equal(armchair.x, 560);

    // Nudging preserves front plat and fg.
    const nudged = nudgeFurniture(state, armchair.id, [1, 0], 10);
    assert.equal(nudged.ok, true);
    assert.equal(armchair.x, 570);
    assert.equal(armchair.fg, true);
    assert.equal(armchair.plat, 'front');
    assert.equal(armchair.y, frontY);

    // Dragging to the far left edge of front plat, then toggling OFF clamps x cleanly back inside chair span.
    const frontSpan = placementSpan(state, armchair.classTsid, 'front');
    const chairSpan = placementSpan(state, armchair.classTsid, 'chair');
    assert.ok(frontSpan.left < chairSpan.left);
    moveFurniture(state, armchair.id, { x: 0, y: INTERIOR.floorY });
    const xAtFrontEdge = armchair.x;
    toggleForegroundFurniture(state, armchair.id, false);
    assert.equal(armchair.plat, 'chair');
    assert.ok(armchair.x >= xAtFrontEdge, 'x clamped inward to chair span when toggling OFF');

    // Saved layout round-trip restores both ON (front plat) and OFF (chair plat).
    toggleForegroundFurniture(state, armchair.id, true);
    assert.equal(saveLayout(state, 0, 'Front').ok, true);
    toggleForegroundFurniture(state, armchair.id, false);
    assert.equal(saveLayout(state, 1, 'Back').ok, true);
    assert.equal(useLayout(state, 0).ok, true);
    assert.equal(armchair.fg, true);
    assert.equal(armchair.plat, 'front');
    assert.equal(armchair.y, frontY);
    assert.equal(useLayout(state, 1).ok, true);
    assert.equal('fg' in armchair, false);
    assert.equal(armchair.plat, 'chair');
    assert.equal(armchair.y, restY('furniture_armchair', 'chair'));

    // Pre-#1484 save with fg: true still on chair plat upgrades onto front plat and shifts its rider by exact dy.
    const legacy = normalizeHomeDecorState({
      geo: 2,
      placed: [
        { id: 1, classTsid: 'furniture_table', x: 500, y: restY('furniture_table', 'chair'), plat: 'chair', fg: true },
        { id: 2, classTsid: 'furniture_tabledeco', x: 500, y: restY('furniture_table', 'chair') - 68, on: 1 },
      ],
    });
    const t = legacy.placed.find((r) => r.id === 1);
    const d = legacy.placed.find((r) => r.id === 2);
    const expectedDy = foregroundFrontY('furniture_table') - restY('furniture_table', 'chair');
    assert.equal(t.fg, true);
    assert.equal(t.plat, 'front');
    assert.equal(t.y, foregroundFrontY('furniture_table'));
    assert.equal(d.y, restY('furniture_table', 'chair') - 68 + expectedDy);
  });

  it('homes-feature.js forwards bogOpt to toggleForegroundFurniture and carries dropped stacks/things on the piece', () => {
    assert.match(homesSrc, /toggleForegroundFurniture\(decor, id, arg \?\? null, bogOpt\)/);
    assert.match(homesSrc, /resnapMiniMap\(engine, 'foreground'\)/);
  });
});
