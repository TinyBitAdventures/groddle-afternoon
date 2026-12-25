import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  activeOwnIncubations,
  incubationLeavePromptText,
  incubationLostNotice,
} from '../public/js/animal-husbandry.js?v=54ff1ea2';
import { animalHusbandryFeature } from '../public/js/features/animal-husbandry-feature.js?v=494fc0d2';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('#1408: activeOwnIncubations returns only own active Chicken eggs', () => {
  const interactables = [
    { classId: 'npc_chicken', state: { incubatingEgg: 'butterfly_egg', incubationStartedAt: 999999 } },
    { classId: 'npc_chicken', state: { incubatingEgg: 'piggy_egg', incubationStartedAt: 999999 } },
    { classId: 'npc_chicken', state: { incubatingEgg: 'chicken_egg', incubationStartedAt: 999999, incubBy: 42 } },
    { classId: 'npc_chicken', state: { incubatingEgg: null, incubationStartedAt: 0 } },
    { classId: 'npc_piggy', state: { incubatingEgg: 'butterfly_egg' } },
  ];
  assert.deepEqual(activeOwnIncubations(interactables), ['butterfly_egg', 'piggy_egg']);
  assert.deepEqual(activeOwnIncubations([]), []);
});

test('#1408: incubationLeavePromptText and incubationLostNotice format 1, many same, and mixed eggs cleanly', () => {
  const singlePrompt = incubationLeavePromptText(['butterfly_egg']);
  assert.match(singlePrompt, /A Chicken here is still incubating your Butterfly Egg\. Leaving now will lose it\./);

  const ninePrompt = incubationLeavePromptText(Array(9).fill('butterfly_egg'));
  assert.match(ninePrompt, /9 Chickens here are still incubating your Butterfly Eggs\. Leaving now will lose them\./);

  const mixedPrompt = incubationLeavePromptText(['butterfly_egg', 'piggy_egg']);
  assert.match(mixedPrompt, /2 Chickens here are still incubating your eggs\. Leaving now will lose them\./);

  const singleLost = incubationLostNotice(['butterfly_egg']);
  assert.match(singleLost, /Butterfly Egg, so the egg was lost\./);

  const nineLost = incubationLostNotice(Array(9).fill('butterfly_egg'));
  assert.match(nineLost, /9 Butterfly Eggs, so the eggs were lost\./);

  const mixedLost = incubationLostNotice(['butterfly_egg', 'piggy_egg']);
  assert.match(mixedLost, /2 eggs, so the eggs were lost\./);

  for (const s of [singlePrompt, ninePrompt, mixedPrompt, singleLost, nineLost, mixedLost]) {
    assert.ok(!/[—–]/.test(s), `no em/en dashes in player copy: ${s}`);
  }
});

test('#1408: incubationLeaveGuard prompts on departure and skips forced/quiet/same-street/other-player states', () => {
  const mkEngine = (interactables, overrides = {}) => ({
    started: true,
    streetTsid: 'RH_HOME_TREE',
    interactables,
    ...overrides,
  });

  const ownChicken = { classId: 'npc_chicken', state: { incubatingEgg: 'butterfly_egg', incubationStartedAt: 123456 } };
  const otherChicken = { classId: 'npc_chicken', state: { incubatingEgg: 'butterfly_egg', incubationStartedAt: 123456, incubBy: 99 } };

  const guard = animalHusbandryFeature.incubationLeaveGuard('GTRPP1100BLOCK1', {}, mkEngine([ownChicken]));
  assert.ok(guard);
  assert.deepEqual(guard.eggs, ['butterfly_egg']);
  assert.match(guard.text, /Butterfly Egg/);

  // Same street without floorChange skips; floorChange triggers
  assert.equal(animalHusbandryFeature.incubationLeaveGuard('RH_HOME_TREE', {}, mkEngine([ownChicken])), null);
  assert.ok(animalHusbandryFeature.incubationLeaveGuard('RH_HOME_TREE', { floorChange: true }, mkEngine([ownChicken])));

  // Forced / quiet / unstarted / other player's egg skip
  assert.equal(animalHusbandryFeature.incubationLeaveGuard('GTRPP1100BLOCK1', { forceLeave: true }, mkEngine([ownChicken])), null);
  assert.equal(animalHusbandryFeature.incubationLeaveGuard('GTRPP1100BLOCK1', { bypassFeatureGates: true }, mkEngine([ownChicken])), null);
  assert.equal(animalHusbandryFeature.incubationLeaveGuard('GTRPP1100BLOCK1', { quiet: true }, mkEngine([ownChicken])), null);
  assert.equal(animalHusbandryFeature.incubationLeaveGuard('GTRPP1100BLOCK1', {}, mkEngine([ownChicken], { started: false })), null);
  assert.equal(animalHusbandryFeature.incubationLeaveGuard('GTRPP1100BLOCK1', {}, mkEngine([otherChicken])), null);
});

test('#1408: onStreetClear resets and notifies on departure, but preserves eggs on in-place home refresh', () => {
  const activities = [];
  const toasts = [];
  let saves = 0;

  const ownState = { incubatingEgg: 'butterfly_egg', incubationStartedAt: 999999 };
  const otherState = { incubatingEgg: 'piggy_egg', incubationStartedAt: 999999, incubBy: 77 };
  const engine = {
    started: true,
    streetTsid: 'RH_HOME_TREE',
    interactables: [
      { classId: 'npc_chicken', state: ownState },
      { classId: 'npc_chicken', state: otherState },
    ],
    pushActivity: (line) => activities.push(line),
    toast: (line) => toasts.push(line),
    save: () => { saves += 1; },
  };

  // In-place decorate/cultivate refresh must preserve incubating eggs and emit no loss notice
  animalHusbandryFeature.onStreetClear(engine, { inPlace: true });
  assert.equal(ownState.incubatingEgg, 'butterfly_egg');
  assert.equal(activities.length, 0);
  assert.equal(toasts.length, 0);
  assert.equal(saves, 0);

  // Real departure resets own egg, leaves other player's egg alone, and logs + toasts + saves
  animalHusbandryFeature.onStreetClear(engine, { inPlace: false });
  assert.ok(!ownState.incubatingEgg);
  assert.ok(!ownState.incubationStartedAt);
  assert.equal(otherState.incubatingEgg, 'piggy_egg');
  assert.equal(activities.length, 1);
  assert.match(activities[0], /Butterfly Egg, so the egg was lost\./);
  assert.equal(toasts.length, 1);
  assert.equal(saves, 1);
});

test('#1408: game.js and street-objects-feature.js wire leave confirmation and server-lost notices', () => {
  const gameSrc = fs.readFileSync(path.join(ROOT, 'public/game.js'), 'utf8');
  assert.match(gameSrc, /async function confirmIncubationLeave\(/);
  assert.match(gameSrc, /async function enterStreetWithTransition\(tsid, opts = \{\}\) \{\s*\/\/ #1408:[^\n]*\n\s*if \(!\(await confirmIncubationLeave\(tsid, opts\)\)\) return false;/);
  assert.match(gameSrc, /if \(!\(await confirmIncubationLeave\(tsid, \{ \.\.\.opts, floorChange: tsid === currentStreetTsid \}\)\)\) return false;/);
  assert.match(gameSrc, /if \(!\(await confirmIncubationLeave\(resolved, opts\)\)\) return false;/);
  assert.match(gameSrc, /if \(!\(await confirmIncubationLeave\(homeReturnDestination\(\)\.tsid\)\)\) return false;/);
  assert.match(gameSrc, /features\.streetClear\(engine, \{ arriving, inPlace: keepWindows === true \}\);/);
  assert.match(gameSrc, /if \(opts\.completing !== true && incubationLeaveCancel\) incubationLeaveCancel\(\);/);

  const objSrc = fs.readFileSync(path.join(ROOT, 'public/js/features/street-objects-feature.js'), 'utf8');
  assert.match(objSrc, /ev === 'lost'[\s\S]{0,400}incubationLostNotice\(\[lostEgg\]\)/);
});
