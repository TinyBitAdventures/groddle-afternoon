/**
 * #1101: "if you act on a rock and then don't move, your next action defaults to the rock ... Dirt piles
 * bring up the selection screen every time." Enter (the phone's Act) opens the target a verb just ran on
 * for 6 s while you stand in reach (ours: Glitch's Enter always asked when several things were in reach,
 * LocationInputHandler.as _beginInteractionAfterEnterKey; inventions stand-still-target). Only the core
 * verbs' tail in runVerbFinish remembered it; a feature's verb (resource-nodes: Dirt Pile, Peat, barnacles,
 * jellisacs, ice knobs) returned before it. Now both paths remember through one helper.
 *
 * Run: node --test tests/stand-still-target-1101.test.js
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const game = readFileSync(join(root, 'public/game.js'), 'utf8');
const body = (name) => {
  const at = game.indexOf(`\nfunction ${name}(`);
  assert.ok(at >= 0, `${name} not found`);
  return game.slice(at, game.indexOf('\n}\n', at) + 2);
};

it('one helper remembers a target while you stand by it (I863; a garden 6 s), only while its sprite stands', () => {
  const helper = body('rememberInteractionTarget');
  assert.match(helper, /if \(!target\?\.sprite \|\| target\.sprite\.destroyed \|\| target\.classId === 'garden_plot'\) return;/);
  assert.match(helper, /recentInteractionUntil = isGardenThing\(target\) \? now \+ 6000 : Infinity;/);
});

it('#1101: a feature-run verb (a Dirt Pile dig) remembers its target, as a core verb (a rock) does', () => {
  const finish = body('runVerbFinish');
  const at = finish.indexOf('if (features.runVerb(target, verbId, engine)) {');
  assert.ok(at >= 0, 'the feature branch');
  const branch = finish.slice(at, finish.indexOf('\n  }\n', at));
  assert.match(branch, /rememberInteractionTarget\(target\);\n\s+return;/);
  assert.match(finish, /if \(!result\.remove\) rememberInteractionTarget\(target\);/);
});

it('the memory is in the inventions register', () => {
  const inv = JSON.parse(readFileSync(join(root, 'tools/inventions/inventions.json'), 'utf8'));
  const e = inv.entries.find((x) => x.id === 'stand-still-target');
  assert.ok(e, 'stand-still-target');
  assert.ok(e.where.some((w) => w.symbol === 'rememberInteractionTarget'));
});
