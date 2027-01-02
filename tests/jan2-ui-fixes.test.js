/**
 * Four reports of January 2:
 *   #2344 a tall picture added to a report had a frame much wider than itself;
 *   #2345 every item in a group hall's shop boxes was pressed into a 34 px square;
 *   #2333 an Upgrade card's words showed mirrored half way through its flip (Safari);
 *   #2332 the decorating controls covered the party room, and its exit door was never drawn.
 * Run: node --test tests/jan2-ui-fixes.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EVENT_DOOR, EVENT_HALL_FLOOR_Y, eventHallStreet, eventStaffStreet } from '../public/js/host-event.js?v=1ee27fb6';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const read = (f) => readFileSync(join(root, f), 'utf8');

describe('#2344 pictures added to a report', () => {
  it('the tray has no columns, so a frame is as wide as its picture', () => {
    const src = read('js/features/bug-report-feature.js');
    const trays = [...src.matchAll(/\.reports-tray \{([^}]*)\}/g)].map((m) => m[1]);
    assert.ok(trays.some((css) => /display: flex; flex-wrap: wrap/.test(css)));
    for (const css of trays) assert.doesNotMatch(css, /grid-template-columns/);
  });
});

describe('#2345 a hall shop box', () => {
  it('fits its item with the house box\'s own scale, never a set width and height', () => {
    const src = read('js/features/group-hall-social-feature.js');
    const draw = src.slice(src.indexOf('function drawShop('), src.indexOf('box._worldHitW = art.w'));
    assert.match(draw, /icon\.scale\.set\(displayIconScale\(icon\.texture\.width, icon\.texture\.height\)\)/);
    assert.doesNotMatch(draw, /icon\.(width|height) = /);
  });
});

describe('#2333 the Upgrade card\'s flip', () => {
  const src = read('js/features/imagination-feature.js');
  it('turns each face by itself and never past edge on, so nothing can show from behind', () => {
    const turns = [...src.matchAll(/rotateY\((-?\d+)deg\)/g)].map((m) => Math.abs(Number(m[1])));
    assert.deepEqual(turns, [90, 90]);
    assert.doesNotMatch(src, /backface-visibility:|preserve-3d/);
    assert.doesNotMatch(read('style.css'), /\.img-card[^{]*\{[^}]*rotateY/);
  });
  it('hides the face that leaves at the moment it is edge on, as the other starts', () => {
    assert.match(src, /\.img-card\.flipped \.img-front\{visibility:hidden;transition:transform \.2s [^,]*(?:,[^,]*){3},visibility 0s linear \.2s\}/);
    assert.match(src, /\.img-face\{transition:transform \.28s cubic-bezier\([^)]*\) \.2s,visibility 0s linear \.2s\}/);
  });
});

describe('#2332 the party room', () => {
  const src = read('js/features/host-event-feature.js');
  it('draws the exit door inside the room, in the layer\'s own px', () => {
    for (const street of [eventHallStreet(), eventHallStreet({ wide: true }), eventStaffStreet()]) {
      const { bounds: b } = street;
      const [layer] = street.layers;
      const door = layer.decos[0];
      assert.match(layer.id, /^T_/);
      assert.equal(door.x, 160);
      assert.ok(door.x - door.w / 2 > 0 && door.x + door.w / 2 < layer.w, `${street.label}: across`);
      assert.ok(door.y - door.h > 0 && door.y < layer.h, `${street.label}: down`);
      assert.equal(door.y + b.t, street.platforms[0].y1 - EVENT_DOOR.lift, `${street.label}: stands on the floor`);
    }
    assert.equal(eventHallStreet().platforms[0].y1, EVENT_HALL_FLOOR_Y);
    assert.ok(existsSync(join(root, `assets/decos/groddle/${EVENT_DOOR.sprite}.webp`)), 'its art is in the game');
  });
  it('the street files are the builder\'s', () => {
    for (const street of [eventHallStreet(), eventStaffStreet()]) {
      assert.deepEqual(JSON.parse(read(`assets/streets/${street.tsid}.json`)).layers, street.layers);
    }
  });
  it('the tray and the swap row lie in the pack\'s place, one at a time, and the tray folds', () => {
    assert.match(src, /\.hev-tray, \.hev-swap-card \{[^}]*bottom: calc\(var\(--sp-4\) \+ var\(--safe-b\)\)/);
    assert.match(src, /:root:has\(\.hev-swap-card\) \.hev-tray \{ visibility: hidden; \}/);
    assert.match(src, /:root\.hev-decorating #game-root #pack-bar \{ visibility: hidden; \}/);
    assert.match(src, /'data-hev-fold': '1'/);
    assert.match(src, /\.hev-pill\.is-prep \{ flex-wrap: nowrap/);
  });
});
