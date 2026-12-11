/**
 * Report #1136 (2): from a one-floor house's roof (#1081) a click on a stack in the attic under it says
 * "Could not get close enough :(" for owner and visitor alike: the roof line (homes-feature.js shellLines,
 * id home-roof) is the one shell line without reachOpen, so js/reach.js floorBetween counts it as a floor
 * between the avatar and the attic, and walk-over.js inVerbReach refuses on `behind` even when the owner's
 * at-home pickup has no range. Fails on main (31735f4c1ad). Run: node --test tests/roof-attic-reach-1136.test.js
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { FakeEl, Display, fakePixi } from './fake-scene.js';

globalThis.document ??= { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
globalThis.PIXI = new Proxy({ Container: Display, Graphics: Display, Sprite: Display, Text: Display, TilingSprite: Display, ImageSource: Display, Texture: Display }, { get: (t, k) => (k in t ? t[k] : fakePixi[k]) });
globalThis.Image ??= class { set src(_) {} };

const { shellLines } = await import('../public/js/features/homes-feature.js?v=1544396c');
const { behindFloor } = await import('../public/js/reach.js?v=4a16bf56');
const { inVerbReach, verbRange } = await import('../public/js/walk-over.js?v=2e13eecb');

it('#1136: a stack on the attic floor is in reach from the roof right over it', () => {
  // A one-floor house: the roof's top at y -16 (feet), the attic floor at 153 (live HOUSE-602's attic stacks lie at y 153).
  const room = { ceilingY: 200, atticFloorY: 153, roofY: -16 };
  const lines = shellLines(room, 0, 900);
  assert.ok(lines.some((l) => l.roof), 'the roof line is there');
  const body = { x: 400, y: -16 - 40 };
  const behind = behindFloor(lines, body, null, { x: 420, y: 153 });
  assert.equal(behind, false, 'nothing but the roof stands between, and the roof must not hide the attic (its sibling lines are reachOpen)');
  assert.equal(inVerbReach({ dist: 210, range: verbRange('grain_bushel', 'pickup', { atHome: true }), behind }), true);
});
