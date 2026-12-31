/**
 * I1329 (Austin 2026-12-31): a Petrified Rock's card says how to crack it, with what, and that larger rocks
 * hold more; the greyed out Crack names the tools too. Run: node --test tests/petrified-rock-hint-i1329.test.js
 */
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CRACK_COPY, CRACK_STEPS, CRACK_TOOLS, ROCK_IDS, canCrack } from '../public/js/artifacts.js?v=00000000';
import { CRACK_TIP } from '../tools/item-info/fixes.mjs';

const root = join(import.meta.dirname, '..');
const items = JSON.parse(readFileSync(join(root, 'public/assets/content/item-info.json'), 'utf8')).items;
/** Each tool that cracks a rock -> the kind of tool the words name. */
const KIND = {
  pick: 'Pick', fancy_pick: 'Pick', hatchet: 'Hatchet', class_axe: 'Hatchet', shovel: 'Shovel', ace_of_spades: 'Shovel',
  hoe: 'Hoe', high_class_hoe: 'Hoe', ore_grinder: 'Grinder', grand_ol_grinder: 'Grinder',
};

it('all three sizes open with the crack tip and keep the Feats line', () => {
  for (const id of ROCK_IDS) {
    assert.deepEqual(items[id].map((row) => row[1]), [CRACK_TIP, 'Petrified Rocks are awarded for contributing to Feats.'], id);
    assert.equal(items[id][0][0], 2, `${id}: a tip`);
  }
});

it('the tip and the greyed out Crack name every kind of tool that works', () => {
  assert.deepEqual([...CRACK_TOOLS].sort(), Object.keys(KIND).sort());
  for (const kind of new Set(Object.values(KIND))) {
    assert.ok(CRACK_TIP.includes(kind), kind);
    assert.ok(CRACK_COPY.noTool.includes(kind), kind);
  }
  for (const id of ROCK_IDS) assert.deepEqual(canCrack({ [id]: 1 }, id), { ok: false, msg: CRACK_COPY.noTool });
  assert.equal(canCrack({ petrified_rock_small: 1, pick: 1 }, 'petrified_rock_small', () => false).msg, CRACK_COPY.noTool, 'a broken Pick alone');
});

it('larger rocks do hold more', () => {
  const steps = ROCK_IDS.map((id) => CRACK_STEPS[id].reduce((n, s) => n + (s.chance ?? 1), 0));
  assert.ok(steps[0] < steps[1] && steps[1] < steps[2], steps.join(' < '));
});
