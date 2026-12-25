/**
 * #1720, I729 (Austin 2026-12-22, "Match Glitch: 6 to 30 minutes, and say when") and I730 (the broken
 * tool shown at the tree). The server's half: trees_tend_window_test.go.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TRANT_TEND_MINUTES, openTrantTend, performTrantCare, quoteTrantCare, tendAgainLine, trantTendMs } from '../public/js/trant-care.js?v=031e2999';
import { createTrantState, resetTrantDay, trantStatusLabel } from '../public/js/trants.js?v=b9577da7';
import { applyTreeState } from '../public/js/street-objects.js?v=7db83da8';
import { pickTendBubble, tendVerbStates } from '../public/js/tend-status.js?v=2c8dbc38';
import { brokenToolIcon, createToolConditionState, setToolRemaining } from '../public/js/tools.js?v=bcb5bbee';
import { verbRowInner } from '../public/js/ui/verb-menu.js?v=d8cf0e09';
import { getVerbsFor } from '../public/content.js?v=e3c8c747';

const T0 = 1_700_000_000_000;
const tree = (over = {}) => ({ ...createTrantState('trant_fruit', { maturity: 10, health: 7 }), ...over });
const ctx = (over = {}) => ({ pc: { energy: 500, maxEnergy: 500 }, inv: { watering_can: 1 }, learned: ['light_green_thumb_1'], tools: createToolConditionState({ watering_can: 1 }), random: () => 0, now: T0, streetTree: true, ...over });

test('the page and the server keep the same table', () => {
  const go = readFileSync(new URL('../../groddle-afternoon-server/trees.go', import.meta.url), 'utf8');
  const row = /treeTendMinutes = \[11\]int64\{([^}]+)\}/.exec(go);
  assert.deepEqual(row[1].split(',').map(Number), [...TRANT_TEND_MINUTES]);
  assert.equal(trantTendMs(3), 9 * 60_000);
  assert.equal(trantTendMs(10), 6 * 60_000);
});

test('a street tree petted says when it takes another, and opens then', () => {
  const s = tree();
  assert.equal(performTrantCare(s, 'trant_fruit', 'pet', ctx()).ok, true);
  assert.equal(s.tendOpenAt, T0 + 6 * 60_000);
  const no = quoteTrantCare(s, 'trant_fruit', 'pet', ctx({ now: T0 + 60_000 }));
  assert.equal(no.ok, false);
  assert.equal(no.msg, "I don't want to be petted right now! Try again in 5 minutes.");
  // Both in: the clock starts again.
  assert.equal(performTrantCare(s, 'trant_fruit', 'water', ctx({ now: T0 + 120_000 })).ok, true);
  assert.equal(s.tendOpenAt, T0 + 8 * 60_000);
  assert.match(trantStatusLabel(s, undefined, T0 + 130_000), /petted|watered/i);
  assert.doesNotMatch(trantStatusLabel(s, undefined, T0 + 8 * 60_000), /petted|watered/i);
  assert.equal(quoteTrantCare(s, 'trant_fruit', 'pet', ctx({ now: T0 + 8 * 60_000 })).ok, true);
  assert.equal(s.petted || s.watered, false);
});

test('a home yard tree keeps the game day', () => {
  const s = tree();
  performTrantCare(s, 'trant_fruit', 'pet', ctx({ streetTree: false }));
  assert.ok(!s.tendOpenAt);
  assert.equal(openTrantTend(s, T0 + 10 * 3_600_000), false);
  assert.equal(quoteTrantCare(s, 'trant_fruit', 'pet', ctx({ streetTree: false, now: T0 + 3_600_000 })).msg, "I don't want to be petted!");
  resetTrantDay(s);
  assert.equal(s.petted, false);
});

test("the server's window is the page's; an older server's marks last the day", () => {
  const s = tree();
  applyTreeState(s, { maturity: 10, health: 7, fruit: 3, cap: 80, petted: true, watered: false, reset: 90_000 }, T0);
  assert.equal(s.tendOpenAt, T0 + 90_000);
  applyTreeState(s, { maturity: 10, health: 7, fruit: 3, cap: 80, petted: true, watered: false }, T0);
  assert.equal(s.tendOpenAt, 0);
  assert.equal(s.petted, true);
  assert.equal(tendAgainLine(20_000), 'Try again in a minute.');
});

test('a worn-out Watering Can shows broken on the row and over the tree', () => {
  const tools = createToolConditionState({ watering_can: 1 });
  setToolRemaining(tools, 'watering_can', 0);
  const target = { classId: 'trant_fruit', treeIndex: 0, state: tree({ petted: true, tendOpenAt: Date.now() + 60_000 }) };
  const c = ctx({ tools, now: undefined });
  const verbs = getVerbsFor(target, { ...c, skills: { learned: c.learned } });
  const water = verbs.find((v) => v.id === 'water');
  assert.equal(water.enabled, false);
  assert.equal(water.brokenTool, 'watering_can');
  const html = verbRowInner({ key: '2', label: 'water', disabled: true, brokenIcon: brokenToolIcon('watering_can') });
  assert.match(html, /watering_can_broken\.webp.*alt="Broken"/);
  assert.doesNotMatch(html, /vm-lock/);
  const bubble = pickTendBubble(tendVerbStates(target, verbs));
  assert.deepEqual([bubble.verb, bubble.icon, bubble.brokenTool, bubble.text], ['water', 'broken', 'watering_can', 'Broken!']);
  // Watered already: it wants nothing, so nothing shows.
  target.state.watered = true;
  assert.equal(pickTendBubble(tendVerbStates(target, verbs)), null);
});
