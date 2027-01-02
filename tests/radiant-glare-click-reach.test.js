/**
 * Report #318 (Radiant Glare, floor 3): the room's hint says clicking a bulb works from anywhere,
 * but a click on the totem's top bank from the two-tone disc (the intended way to switch to
 * purple) was refused: the bank hangs just under the disc the player stands on, so game.js's
 * click guard (behindFloorFromPlayer) saw a floor between them, and the verb's 300 px range
 * (verbReachFrom) applied too. This runs game.js's own two reach checks, the ones the click
 * handler and requestVerb make, against the room's real floor 3 with blue lit.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { avatarHitBox, behindFloor } from '../public/js/reach.js?v=1cb48301';
import { avatarHeadReach } from '../public/js/street-model.js?v=baab7932';
import { gardenPlotDist, inVerbReach, verbRange } from '../public/js/walk-over.js?v=bd424f33';
import { initialLight, litByTier, radiantLayout, walkable } from '../public/js/quest-rooms/radiant-glare.js?v=f0d07694';

const root = join(import.meta.dirname, '..');
const game = readFileSync(join(root, 'public/game.js'), 'utf8');
const roomSrc = readFileSync(join(root, 'public/js/quest-rooms/radiant-glare.js'), 'utf8');

/** A top-level function's source from game.js. */
function fnSource(name) {
  const start = game.indexOf(`\nfunction ${name}(`);
  assert.ok(start >= 0, name);
  const end = game.indexOf('\n}\n', start);
  return game.slice(start, end + 3);
}

/** The button's hit area (radiant-glare.js buttonSprite: rect over the button and its lanterns). */
const hitBox = (s) => { const [left, top, right, bottom] = radiantLayout().buttons.find((b) => (b.box[0] + b.box[2]) / 2 === s.x && b.box[3] === s.y).box; return { left, top, right, bottom }; };

function reachChecks(platforms) {
  const deps = {
    streetPlatforms: platforms,
    features: { query: () => undefined },
    engine: {},
    avatarHeadReach,
    avatarHitBox,
    behindFloor,
    gardenPlotDist,
    inVerbReach,
    spriteWorldHitBox: (s) => hitBox(s),
    verbWalkRange: (t, v) => verbRange(t?.classId, v),
    interactDistance: (t, px, py) => {
      const b = hitBox(t.sprite);
      return Math.hypot(Math.min(Math.max(px, b.left), b.right) - px, Math.min(Math.max(py, b.top), b.bottom) - py);
    },
  };
  const names = Object.keys(deps);
  const body = `let player = null;\n${fnSource('behindFloorFromPlayer')}\n${fnSource('verbReachFrom')}\nreturn { behindFloorFromPlayer, verbReachFrom };`;
  return new Function(...names, body)(...names.map((n) => deps[n]));
}

describe('#318 Radiant Glare buttons click from anywhere', () => {
  const layout = radiantLayout();
  const light = { ...initialLight(), totem: { a: 'blue', b: null } };
  const platforms = walkable(layout, litByTier(light));
  const upper = layout.platforms.find((p) => p.id === 'totem_blue_2');
  const stand = { x: upper.cx, y: upper.y };
  const button = layout.buttons.find((b) => b.id === 'totem_b');
  const { behindFloorFromPlayer, verbReachFrom } = reachChecks(platforms);
  const target = (b, extra = {}) => ({ classId: 'radiant_button', sprite: { x: (b.box[0] + b.box[2]) / 2, y: b.box[3], destroyed: false }, rgButton: b, ...extra });

  it('from the blue dish over the totem its upper button hangs below you, where players press it', () => {
    assert.ok(platforms.some((p) => p.id === `rg_${upper.id}`));
    assert.ok(button.y > upper.y);
  });

  it('a button without the exemption is out of the verb\'s range from there (the refusal players met)', () => {
    const far = { x: 930, y: 1008 };
    assert.equal(verbReachFrom(target(button), 'press', far), false);
  });

  it('the lower totem button is in Enter\'s reach from the floor under it', () => {
    const b = layout.buttons.find((x) => x.id === 'totem_a');
    assert.ok(1595 - b.box[3] < 100 && b.box[0] < b.x && b.box[2] > b.x);
    // Each covers its three lanterns and never its neighbour's.
    for (const m of layout.buttons) for (const o of layout.buttons) if (m !== o) assert.ok(m.box[2] < o.box[0] || o.box[2] < m.box[0] || m.box[3] < o.box[1] || o.box[3] < m.box[1]);
  });

  it('the room registers its buttons as reachable from anywhere', () => {
    assert.match(roomSrc, /classId: 'radiant_button',[\s\S]{0,400}reachAnywhere: true,/);
  });

  it('every button passes the click guard and the verb reach, from the dish and from the far end of the room', () => {
    for (const b of layout.buttons) for (const at of [stand, { x: 40, y: 3687 }]) {
      const t = target(b, { reachAnywhere: true });
      assert.equal(behindFloorFromPlayer(t, at), false, b.id);
      assert.equal(verbReachFrom(t, 'press', at), true, b.id);
    }
  });

  it('the click handler and requestVerb still go through these two checks', () => {
    assert.match(game, /if \(!\/\^pc_\/\.test\(String\(best\.classId \|\| ''\)\) && behindFloorFromPlayer\(best\) && !walkOverReaches\(best\)\) \{/);
    assert.match(game, /function requestVerb\(target, verb, \{ label = '', run = null \} = \{\}\) \{[\s\S]{0,320}if \(verbReachFrom\(target, verb\.id\)\) return [^;]*go\(\);/);
  });
});
