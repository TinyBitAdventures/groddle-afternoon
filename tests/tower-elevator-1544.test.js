/**
 * #1544: the Tower's elevator took three steps across the screen: a click on the column (bottom
 * left), its one-verb menu (Ride) at the column's top, then the floors in the middle of the view.
 *
 * - The floors now open beside the column that was clicked (home-tower-feature besideColumn,
 *   placeNearColumn), not in the middle.
 * - Glitch had no Ride step: the elevator was a signpost with quarter_info (GSJS locations/tower.js
 *   tower_build_elevator 584-680) and a click on it opened the floor chooser at once
 *   (TSFrontController.as startInteractionWith 3586-3592, LocationSelectorDialog). That part needs a
 *   one-click entry in js/world-context-menu.js (not this lane's file): the todo below passes once
 *   it is there.
 * Browser part (keyboard only, a two-floor Tower) holds the browser lock; GRODDLE_SHOTS=<dir> for a picture.
 * Run: node --test tests/tower-elevator-1544.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { besideColumn, defaultFloor, elevatorKey, homeTowerFeature } from '../public/js/features/home-tower-feature.js?v=c9d0a811';
import { GLITCH_ONE_CLICK_DOORS, isOneClickDoor, oneClickChoice, oneClickVerbId } from '../public/js/world-context-menu.js?v=461badc8';

let chromium = null;
try {
  ({ chromium } = await import('playwright'));
} catch {}

const ROOT = join(import.meta.dirname, '..');
const AREA = { left: 0, top: 0, width: 1280, height: 655 };
const CARD = { width: 440, height: 356 };

describe('#1544: the elevator\'s floors open beside the column', () => {
  it('right of the column, level with its door', () => {
    const at = besideColumn({ left: 0, right: 230, doorY: 300 }, CARD, AREA);
    assert.equal(at.left, 242);
    assert.equal(at.top, 300 - CARD.height / 2);
  });

  it('kept inside the panel: a door low on the screen lifts the card above the pack', () => {
    const at = besideColumn({ left: 0, right: 230, doorY: 640 }, CARD, AREA);
    assert.equal(at.top, AREA.height - CARD.height - 8);
  });

  it('left of the column when there is no room on its right', () => {
    const at = besideColumn({ left: 1000, right: 1230, doorY: 300 }, CARD, AREA);
    assert.equal(at.left, 1000 - 12 - CARD.width);
  });

  it('a panel narrower than the card: its left edge stays in view', () => {
    const at = besideColumn({ left: 0, right: 120, doorY: 200 }, CARD, { left: 0, top: 0, width: 390, height: 600 });
    assert.equal(at.left, 8);
  });

  it('Ride passes the clicked column to the panel', () => {
    const src = readFileSync(join(ROOT, 'public/js/features/home-tower-feature.js'), 'utf8');
    assert.match(src, /case 'tower_elevator':\s*openPanel\(engine, 'elevator', \{ near: target\.sprite \}\);/);
  });

  it('a click on the elevator opens the floors at once, as Glitch\'s did (no Ride menu)', () => {
    const target = { classId: 'tower_elevator', state: { floor: 1 } };
    const one = oneClickChoice(target, () => homeTowerFeature.verbsFor(target, {}));
    assert.equal(one?.kind, 'run');
    assert.equal(one.verb.id, 'ride');
  });
});

/**
 * #1544 (live check 12-18, keyboard only at a two-floor Tower): the floors window took only Escape;
 * Enter fell through to the street and opened Ride over it, again and again. Glitch's floor chooser
 * held the keys (LocationSelectorDialog.as): the arrows move between the floors, round the ends
 * (focusNextChoice / focusPrevChoice 868-886), Enter takes the lit one (enterKeyHandler 589-592), the
 * last floor in its list lit first (getDefaultChoiceIndex 550-551), the floor you are on refused
 * (onButtonChosen 626). And Enter at the elevator opens the floors at once, as a click does
 * (TSFrontController.as startInteractionWith 3586-3592 for keys and clicks alike).
 */
/**
 * #1544 (Austin's pick 12-18): the floor lit first is the one you would most likely ride to. With
 * two floors that is Enter, Enter wherever you stand. Glitch lit the last floor in the list
 * (getDefaultChoiceIndex 550-551), kept when you stand elsewhere; on the last floor, the one above.
 */
describe('#1544: the floor lit first is the other floor', () => {
  it('two floors (list: 1, L): the one you are not on', () => {
    assert.equal(defaultFloor(2, 1), 0, 'on the Ground Floor: floor 1 lit');
    assert.equal(defaultFloor(2, 0), 1, 'on floor 1: the Ground Floor lit');
  });

  it('more floors: the last in the list unless you are on it, then the one above you', () => {
    // List top first: 3, 2, 1, L.
    assert.equal(defaultFloor(4, 3), 2, 'on L: floor 1');
    assert.equal(defaultFloor(4, 0), 3, 'on 3: L');
    assert.equal(defaultFloor(4, 1), 3, 'on 2: L');
    assert.equal(defaultFloor(4, 2), 3, 'on 1: L');
    assert.equal(defaultFloor(4, -1), 3, 'not inside: L');
  });

  it('one floor or none', () => {
    assert.equal(defaultFloor(1, 0), 0);
    assert.equal(defaultFloor(0, -1), -1);
  });

  it('with no floor lit, an arrow or Enter lights the same floor', () => {
    assert.deepEqual(elevatorKey({ key: 'ArrowDown' }, { count: 2, here: 1 }), { move: 0 });
    assert.deepEqual(elevatorKey({ key: 'Enter' }, { count: 2, here: 1 }), { move: 0 });
    assert.deepEqual(elevatorKey({ key: 'Enter' }, { count: 3, here: 0 }), { move: 2 });
    assert.deepEqual(elevatorKey({ key: 'End' }, { count: 2, here: 1 }), { move: 1 }, 'End is still the last');
  });

  it('the window opens on defaultFloor', () => {
    const src = readFileSync(join(ROOT, 'public/js/features/home-tower-feature.js'), 'utf8');
    assert.match(src, /focusFloor\(defaultFloor\(floorButtons\(\)\.length, hereFloor\(\)\)\)/);
  });
});

describe('#1544: the floors take the keys', () => {
  it('the arrows move round the floors, the last one lit when none is (standing elsewhere)', () => {
    const key = (k, o = {}) => elevatorKey({ key: k, ...o.e }, { count: 3, ...o });
    assert.deepEqual(key('ArrowDown'), { move: 2 });
    assert.deepEqual(key('ArrowUp', { at: 2 }), { move: 1 });
    assert.deepEqual(key('ArrowUp', { at: 0 }), { move: 2 });
    assert.deepEqual(key('ArrowDown', { at: 2 }), { move: 0 });
    assert.deepEqual(key('ArrowRight', { at: 0 }), { move: 1 });
    assert.deepEqual(key('ArrowLeft', { at: 1 }), { move: 0 });
    assert.deepEqual(key('Home', { at: 1 }), { move: 0 });
    assert.deepEqual(key('End', { at: 0 }), { move: 2 });
  });

  it('Enter takes the lit floor; off the window it lights the default, never rides; a held Enter does nothing', () => {
    assert.deepEqual(elevatorKey({ key: 'Enter' }, { count: 2, at: 0 }), { go: true });
    assert.deepEqual(elevatorKey({ key: ' ' }, { count: 2, at: 1 }), { go: true });
    assert.deepEqual(elevatorKey({ key: 'Enter' }, { count: 2 }), { move: 1 });
    assert.deepEqual(elevatorKey({ key: 'Enter', repeat: true }, { count: 2, at: 0 }), { hold: true });
    // Rename or Close focused: its own Enter, kept from the street.
    assert.deepEqual(elevatorKey({ key: 'Enter' }, { count: 2, inPanel: true }), { hold: true, native: true });
  });

  it('the street\'s keys stay out; typing a floor name, Escape and Tab are left alone', () => {
    for (const k of ['w', 'a', 's', 'd', 'e', 'E']) assert.deepEqual(elevatorKey({ key: k }, { count: 2, at: 0 }), { hold: true }, k);
    assert.equal(elevatorKey({ key: 'Enter' }, { count: 2, at: 0, typing: true }), null);
    assert.equal(elevatorKey({ key: 'ArrowUp' }, { count: 2, at: 0, typing: true }), null);
    assert.equal(elevatorKey({ key: 'Escape' }, { count: 2, at: 0 }), null);
    assert.equal(elevatorKey({ key: 'Tab' }, { count: 2, at: 0 }), null);
    assert.equal(elevatorKey({ key: 'r', ctrlKey: true }, { count: 2, at: 0 }), null);
  });

  it('Enter at the elevator runs Ride at once (game.js openMenuOrDoor), the doors\' list unchanged', () => {
    assert.equal(isOneClickDoor({ classId: 'tower_elevator' }), true);
    assert.equal(oneClickVerbId({ classId: 'tower_elevator' }), 'ride');
    assert.deepEqual(GLITCH_ONE_CLICK_DOORS, { street_door: 'enter', paradise_exit: 'leave' });
    const game = readFileSync(join(ROOT, 'public/game.js'), 'utf8');
    assert.match(game, /function openMenuOrDoor\(target\) \{[\s\S]{0,400}?if \(\(isOneClickDoor\(target\) \|\| isModelHomeDoor\(target\)\) && !currentAction\) \{\s*const one = oneClickChoice\(target, \(\) => menuVerbsFor\(target\)\);\s*if \(one\?\.kind === 'run'\) \{/);
  });

  it('the floor you are on stays in the keys\' path (aria-disabled) and its press is refused', () => {
    const src = readFileSync(join(ROOT, 'public/js/features/home-tower-feature.js'), 'utf8');
    assert.match(src, /'aria-disabled': here \? 'true' : false/);
    assert.match(src, /if \(stop\.index !== tower\.floor\) goToFloor\(engine, stop\.index\);\s*else engine\.playSound\?\.\('CLICK_FAILURE'\);/);
    // Ahead of the game's keys: held from init, before game.js main adds its keydown.
    assert.match(src, /init\(engine\) \{\s*engineRef = engine;\s*holdElevatorKeys\(\);/);
  });
});

describe('#1544 in the browser: keyboard only at a two-floor Tower', { skip: !chromium && 'no Playwright' }, () => {
  it('Enter opens the floors (the other floor lit), Enter, Enter rides both ways, the floor you are on refuses, the arrows stay in the window', { timeout: 180_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(ROOT, 'public') });
    const chrome = await openBrowser({ label: 'tower-elevator-1544', waitMs: 30 * 60_000 });
    try {
      const ctx = await chrome.browser.newContext({ viewport: { width: 1621, height: 922 } });
      const tab = await ctx.newPage();
      await tab.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&homedemo=home&towerdemo=inside&towerfloors=2`);
      await tab.waitForFunction(() => window.groddleQA?.snapshot?.()?.interactables?.some((t) => t.classId === 'tower_elevator'), null, { timeout: 60_000 });
      await tab.waitForTimeout(800);
      const el = await tab.evaluate(() => window.groddleQA.snapshot().interactables.find((t) => t.classId === 'tower_elevator'));
      await tab.evaluate(([x, y]) => window.groddleQA.placeAvatar(x + 30, y - 10), [el.x, el.y]);
      await tab.mouse.move(5, 5);
      await tab.waitForTimeout(500);
      const look = () => tab.evaluate(() => {
        const m = document.getElementById('verb-menu');
        const p = document.getElementById('home-tower-panel');
        const a = document.activeElement;
        return {
          menu: Boolean(m && !m.hidden),
          floors: Boolean(p && !p.hidden),
          lit: a?.closest?.('[data-ht-stop]')?.dataset.htStop ?? '',
          text: (a?.textContent || '').trim(),
          floor: document.querySelector('canvas')?.dataset?.towerFloor ?? '',
          x: Math.round(window.groddleQA.snapshot().player.x),
        };
      });
      const press = async (k, ms = 500) => {
        await tab.keyboard.press(k);
        await tab.waitForTimeout(ms);
        return look();
      };
      let at = await press('Enter');
      assert.deepEqual([at.menu, at.floors, at.lit, at.text, at.floor], [false, true, '1', 'Go', '0'], 'Enter opens the floors at once, the other floor (1) lit');
      if (process.env.GRODDLE_SHOTS) await tab.screenshot({ path: join(process.env.GRODDLE_SHOTS, 'tower-elevator-1544-floor-lit.png') });
      at = await press('ArrowDown');
      assert.deepEqual([at.lit, at.text], ['0', 'You are here'], 'Down lights the floor you are on');
      at = await press('Enter');
      assert.deepEqual([at.menu, at.floors, at.floor], [false, true, '0'], 'Enter on the floor you are on: no Ride over it, no ride');
      const x0 = at.x;
      at = await press('ArrowDown');
      assert.equal(at.lit, '1', 'Down from the bottom goes round to the top');
      at = await press('ArrowRight');
      assert.equal(at.lit, '0');
      at = await press('ArrowUp');
      assert.deepEqual([at.lit, at.text, at.floors], ['1', 'Go', true]);
      await tab.keyboard.down('ArrowLeft');
      await tab.waitForTimeout(400);
      await tab.keyboard.up('ArrowLeft');
      at = await look();
      assert.equal(at.lit, '0', 'Left lights the floor before');
      assert.equal(at.x, x0, 'the arrows never walk the avatar while the floors are open');
      await press('Escape');
      at = await press('Enter');
      assert.deepEqual([at.floors, at.lit, at.text], [true, '1', 'Go'], 'opened again: floor 1 lit again');
      at = await press('Enter', 2500);
      assert.deepEqual([at.floors, at.floor], [false, '1'], 'Enter, Enter rides up');
      await tab.waitForFunction(() => window.groddleQA?.snapshot?.()?.interactables?.some((t) => t.classId === 'tower_elevator'), null, { timeout: 30_000 });
      const el1 = await tab.evaluate(() => window.groddleQA.snapshot().interactables.find((t) => t.classId === 'tower_elevator'));
      await tab.evaluate(([x, y]) => window.groddleQA.placeAvatar(x + 30, y - 10), [el1.x, el1.y]);
      await tab.waitForTimeout(500);
      at = await press('Enter');
      assert.deepEqual([at.menu, at.floors, at.lit, at.text, at.floor], [false, true, '0', 'Go', '1'], 'on floor 1: the Ground Floor lit');
      if (process.env.GRODDLE_SHOTS) await tab.screenshot({ path: join(process.env.GRODDLE_SHOTS, 'tower-elevator-1544-floor-lit-up.png') });
      at = await press('Enter', 2500);
      assert.deepEqual([at.floors, at.floor], [false, '0'], 'Enter, Enter rides back down');
      await ctx.close();
    } finally {
      await chrome.close();
      await server.stop();
    }
  });
});
