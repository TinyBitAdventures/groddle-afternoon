/**
 * Dec 28 /groddle-check fixes:
 * - #1971: Multiplayer Testers' Lab earned Tier 2-5 upgrades appear automatically (incl. Tier 4 side table pedestals)
 * - #1973: Touch taps on garden plots do not leave a sticky hoverTarget that turns Act / Tap Plot into the full verb menu
 * - #1977: Wall-shroom bounce contact triggers only when descending/touching the cap (no 46 px mid-air cushion)
 * - #1978: An Autumn Day clearing bird hovers above the scrambled words (not on far stone), HUD shows sentence progress, authentic SFX
 * - W201: iPad 1112px minimap steps down when nameplate drops under the top bar; gifts sync preserves level
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { testerLabUnlockedTier } from '../public/js/tester-lab.js?v=33906e64';
import { listUpgrades } from '../public/js/furniture-upgrades.js?v=e303c04c';
import { SHROOM_TOUCH_H, inWallShroomContact } from '../public/js/location-events.js?v=51d98b1c';
import * as autumn from '../public/js/quest-rooms/an-autumn-day.js?v=f499ed98';

const root = join(import.meta.dirname, '..');
const readPub = (p) => readFileSync(join(root, 'public', p), 'utf8');

describe('#1971 Tier 4 Testers Lab furniture upgrades auto-unlock in multiplayer', () => {
  it('Tier 4 tester with stale unlockedTier: 2 gets Tier 4 side table pedestals', () => {
    const eng = { mode: 'multiplayer', testerLabState: { unlockedTier: 2, stylesUnlocked: true } };
    const tier = testerLabUnlockedTier(eng, { testerTier: 4, testerPoints: 600 });
    assert.equal(tier, 4);
    const upgrades = listUpgrades({ classTsid: 'furniture_sidetable' }, 'Side Table', { includeHidden: true, labTier: tier });
    const ids = upgrades.map((u) => u.id);
    assert.ok(ids.includes('9320'), 'Golden Pedestal (9320) available at Tier 4');
    assert.ok(ids.includes('9321'), 'Spotlight Pedestal (9321) available at Tier 4');
  });

  it('non-tester still cannot forge Tier 4 in multiplayer', () => {
    const forged = { mode: 'multiplayer', testerLabState: { unlockedTier: 5, stylesUnlocked: true } };
    assert.equal(testerLabUnlockedTier(forged, { testerTier: 0, testerPoints: 0 }), 0);
  });
});

describe('#1973 phone garden plot tap does not trigger sticky hover verb menu', () => {
  it('game.js skips sticky hoverTarget on touch garden taps and handles hovered garden plots in tryOpenNearestMenu', () => {
    const game = readPub('game.js');
    assert.match(game, /if \(!\(e\.pointerType === 'touch' && isGardenThing\(best\)\)\) setHoverTarget\(best\);/);
    assert.match(game, /if \(!nearestFirst && \/\^garden_\(new\|plot\)\$\/\.test\(hoverTarget\.classId\)\)/);
  });
});

describe('#1977 wall-shroom cap contact avoids 46 px invisible mid-air cushion', () => {
  const bounce4 = { x: 1492, y: 1765, w: 202, h: 57, source: 'wall-shroom' };

  it('ignores descending player 30 px above the cap and triggers only at cap contact', () => {
    assert.equal(SHROOM_TOUCH_H, 18);
    assert.equal(inWallShroomContact(bounce4, 1492, 1730, 5), false, '35 px above cap must not bounce in mid-air');
    assert.equal(inWallShroomContact(bounce4, 1492, 1756, 5), true, 'touching cap while descending bounces');
    assert.equal(inWallShroomContact(bounce4, 1492, 1756, -6), false, 'rising past cap does not bounce');
  });
});

describe('#1978 An Autumn Day clearing guidance, HUD counter, and authentic SFX', () => {
  it('keeps the unsolved crow over the scrambled words rather than on the far stone', () => {
    const slots = autumn.sentenceSlots();
    assert.ok(autumn.CLEARING.perch.x >= slots[0].x && autumn.CLEARING.perch.x <= slots[slots.length - 1].x);
    assert.ok(autumn.CLEARING.land.x < slots[1].x, 'then it lands under its first word, as on camera');
  });

  it('shows sentence progress instead of 6/6 words once the clearing sentence appears', () => {
    const remembered = Object.fromEntries(autumn.mainWords().map((w) => [w.id, true]));
    const obj = autumn.room.objective({
      stage: '',
      data: { sentence: [...autumn.SCRAMBLE], sentenceShown: Date.now(), remembered, birdLeft: true },
    });
    assert.deepEqual(obj.stats, [['sentence', '3/6']]);
    assert.equal(obj.hold, true);
    assert.match(obj.text, /Almost forgot this feeling of/);
  });

  it('uses authentic Glitch SFX (no LITTLE_STAR chimes or REVEAL_1 / TELEPORT_AWAY)', () => {
    const src = readPub('js/quest-rooms/an-autumn-day.js');
    assert.doesNotMatch(src, /LITTLE_STAR_/);
    assert.doesNotMatch(src, /'REVEAL_1'/);
    assert.doesNotMatch(src, /'TELEPORT_AWAY'/);
    assert.match(src, /'FLITTERBUG_COLLISION'/);
  });
});

describe('W201 iPad 1112px minimap/clock overlap and gifts sync level', () => {
  it('style.css steps street-minimap down whenever nameplate is .is-placed.is-under', () => {
    const css = readPub('style.css');
    assert.match(css, /\[data-ui="modern"\] #game-root:has\(\.street-nameplate\.is-placed\.is-under\) \.street-minimap\s*\{/);
  });

  it('#2025: the route card and the button that brings the map back step down with the map', () => {
    const css = readPub('style.css');
    const map = /has\(\.street-nameplate\.is-placed\.is-under\) \.street-minimap\s*\{ top: calc\(2 \* var\(--hud-h\) \+ var\(--space-4\) \+ var\(--safe-t\)\); \}/;
    assert.match(css, map);
    const wide = css.slice(css.indexOf('/* #2025:'), css.indexOf('/* #348: under 760 px'));
    assert.match(wide, /@media \(min-width: 761px\)/, 'a narrow window has its own stack, with the pins and buffs');
    assert.match(wide, /\.is-under\) \.route-gps \{ top: calc\(2 \* var\(--hud-h\) \+ var\(--space-4\) \+ var\(--minimap-h, 0px\) \+ var\(--safe-t\)\); \}/);
    assert.match(wide, /\.is-under\) \.smm-show \{ top: calc\(2 \* var\(--hud-h\) \+ var\(--space-4\) \+ var\(--safe-t\)\); \}/);
  });

  it('gifts-feature.js sync preserves row.level instead of passing null', () => {
    const src = readPub('js/features/gifts-feature.js');
    assert.match(src, /apply\(row,\s*row\.side === 'gave' \? 'gave' : 'got',\s*Number\(row\.level\) \|\| null/);
  });
});
