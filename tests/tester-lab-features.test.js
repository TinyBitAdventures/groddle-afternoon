/** The Testers' Lab's Features window (Austin 2026-12-24): one switch per opt-in feature, and a visit asks about new ones. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { itemIcon } from '../public/js/inventory.js?v=f2b875a0';
import { TESTER_LAB_FLAGS, TESTER_LAB_PROTOTYPES, newLabFlags, normalizeTesterLabState } from '../public/js/tester-lab.js?v=6200c5ef';

const source = readFileSync(new URL('../public/js/features/tester-lab-feature.js', import.meta.url), 'utf8');

test('every opt-in feature has a switch, a picture, and says how to open it', () => {
  assert.deepEqual(TESTER_LAB_FLAGS.map((f) => f.id), ['currants-ledger', 'encumbered', 'places-signpost', 'home-swap', 'made-for-you']);
  for (const f of TESTER_LAB_FLAGS) {
    assert.match(source, new RegExp(`'?${f.id}'?: \\{\\s+on:`), `${f.id} has its switch in LAB_FLAGS`);
    assert.ok(f.how && f.desc, f.id);
    assert.doesNotMatch(f.how + f.desc, /[\u2013\u2014]/);
    assert.ok(existsSync(new URL(`../public/${itemIcon(f.icon).split('?')[0]}`, import.meta.url)), `${f.id}: ${f.icon}`);
  }
  for (const p of TESTER_LAB_PROTOTYPES) assert.equal(/currants-ledger|encumbered|places-signpost|home-swap|made-for-you/.test(p.action || ''), p.flag === true, p.id);
});

test('a visit asks about each feature once, and never about one that is on', () => {
  const off = () => false;
  assert.equal(newLabFlags(undefined, off).length, TESTER_LAB_FLAGS.length);
  assert.deepEqual(newLabFlags(['encumbered'], (id) => id === 'currants-ledger').map((f) => f.id), ['places-signpost', 'home-swap', 'made-for-you']);
  assert.deepEqual(newLabFlags(TESTER_LAB_FLAGS.map((f) => f.id), off), []);
});

test('what was asked is kept in the save, cleaned', () => {
  assert.deepEqual(normalizeTesterLabState({ flagsSeen: ['currants-ledger', 'library-card-catalog', 5, 'currants-ledger'] }).flagsSeen, ['currants-ledger']);
  assert.equal('flagsSeen' in normalizeTesterLabState({}), false);
  assert.equal('flagsSeen' in normalizeTesterLabState({ flagsSeen: 'currants-ledger' }), false);
  assert.equal(source.match(/flagsSeen: \[\.\.\.labState\.flagsSeen\]/g).length, 2, 'in the save and in the state the save reads');
});
