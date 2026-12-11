/**
 * #996 (reopened 2026-12-06): a Storage Display Box still refused the Ancestral Paperweight, which
 * the player had as Carry That Weight II's reward. Carry That Weight II takes the Paperweight back and hands it over again as its reward
 * (quests/help_juju_bandits_2.js 48, createItemFromFamiliar), but it keeps its quest-item tag, so the
 * display box refused it as something that may not leave the pack (home-storage-feature metaOf,
 * homes-feature displayMeta). Glitch refused it too (items/juju_paperweight.js canDrop false).
 * Austin 2026-12-06: it goes in a display box once help_juju_bandits_2 is done, display only (it is
 * never tradeable, and still cannot be dropped or given); the box's rules are otherwise the same
 * (inventions ours-sdb-display-only).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import '../public/js/features/index.js?v=7f4690ad'; // the item catalog
import { ITEM_CATALOG } from '../public/js/inventory.js?v=a765eb41';
import { DISPLAY_AFTER_QUEST, createHomeDecorState, displayDeposit, displayQuestReward, displayRefusal, displayWithdraw } from '../public/js/home-decor.js?v=4c8e5147';
import { depositChoices } from '../public/js/features/home-storage-feature.js?v=85c054ac';
import { SDB_CLASS, sdbSelling, sdbUntradeable, sdbVerbs } from '../public/js/home-storage.js?v=12ef7ca1';
import { canBeTraded } from '../public/js/tradeable.js?v=e54cf7bd';
import { ITEMS as JUJU_ITEMS } from '../public/js/quest-rooms/juju-camp.js?v=2033d66b';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const PW = 'juju_paperweight';
const Q2 = 'help_juju_bandits_2';

function withPaperweight(fn) {
  const had = ITEM_CATALOG[PW];
  if (!had) ITEM_CATALOG[PW] = { ...JUJU_ITEMS[PW], icon: '' };
  try {
    return fn();
  } finally {
    if (!had) delete ITEM_CATALOG[PW];
  }
}

const box = () => ({ id: 'b1', classTsid: SDB_CLASS });
const engineWith = (completed) => ({ mode: 'solo', inv: { [PW]: 1 }, questState: { active: {}, completed } });

describe('#996 the Ancestral Paperweight in a display box', () => {
  it('it is a quest item, the quest\'s reward, and untradeable', () => {
    assert.ok(JUJU_ITEMS[PW].tags.includes('quest-item'));
    assert.match(read('../glitch-GameServerJS/quests/help_juju_bandits_2.js'), /createItemFromFamiliar\("juju_paperweight", 1\)/);
    assert.equal(DISPLAY_AFTER_QUEST[PW], Q2);
    assert.equal(canBeTraded(PW), false);
  });

  it('repro: before Carry That Weight II is done, the box does not offer it (and the rule refuses it)', () => {
    withPaperweight(() => {
      assert.deepEqual(depositChoices(engineWith([]), box()).map((c) => c.cls), []);
      assert.deepEqual(depositChoices(engineWith(['help_juju_bandits']), box()).map((c) => c.cls), []);
    });
    assert.equal(displayQuestReward(PW, []), false);
    assert.equal(displayRefusal(box(), PW, { blocked: true })?.reason, 'bad_item');
  });

  it('once help_juju_bandits_2 is done, the box offers it and takes it', () => {
    withPaperweight(() => {
      assert.deepEqual(depositChoices(engineWith([Q2]), box()).map((c) => c.cls), [PW]);
    });
    assert.equal(displayQuestReward(PW, [Q2]), true);
    const state = createHomeDecorState({});
    state.placed.length = 0;
    state.placed.push({ id: 8, classTsid: SDB_CLASS, slot: 'wall', x: 767, y: 524, facingRight: true, z: 8, on: null });
    const inv = { [PW]: 1 };
    const res = displayDeposit(state, inv, 8, PW, 1);
    assert.equal(res.ok, true, JSON.stringify(res));
    assert.equal(inv[PW], 0);
    const out = displayWithdraw(state, inv, 8);
    assert.deepEqual([out.ok, out.classTsid, inv[PW]], [true, PW, 1]);
  });

  it('it is display only: never selling, a visitor cannot buy it', () => {
    const shown = { classTsid: SDB_CLASS, display: { classTsid: PW, count: 1, plural: 'Ancestral Paperweight' }, selling: true, price: 50 };
    assert.equal(sdbUntradeable(shown), true);
    assert.equal(sdbSelling(shown), false);
    const visitor = sdbVerbs(shown, { owner: false });
    assert.deepEqual(visitor.map((v) => [v.id, v.enabled]), [['sdb_purchase', false]]);
  });

  it('only quest rewards whose quest is done: other quest items stay out, and nothing else loosens', () => {
    assert.equal(displayQuestReward('note_hint', [Q2, 'help_juju_bandits']), false);
    assert.equal(displayQuestReward('juju_trowel', [Q2]), false);
    assert.deepEqual(Object.keys(DISPLAY_AFTER_QUEST), [PW]);
    // Dropping and giving still go by the quest-item and no_trade tags (game.js, js/tradeable.js).
    assert.match(read('public/game.js'), /if \(tags\.includes\('quest-item'\)\) return/);
  });

  it('both box paths ask the same rule (the Display button and verbs, and a drag onto the box)', () => {
    assert.match(read('public/js/features/home-storage-feature.js'), /const displayBlocked = \(engine, cls\) => \{\n  const meta = metaOf\(cls, engine\);\n  return \(meta\.blocked \|\| meta\.questItem\) && !displayQuestReward\(cls, engine\?\.questState\?\.completed\);/);
    const homes = read('public/js/features/homes-feature.js');
    assert.match(homes, /&& !displayQuestReward\(cls, engine\?\.questState\?\.completed\)/);
    assert.doesNotMatch(homes, /displayMeta\(cls\)\)/);
  });

  it('the inventions entry names the Paperweight and Austin\'s ruling', () => {
    const inv = JSON.parse(read('tools/inventions/inventions.json'));
    const e = inv.entries.find((x) => x.id === 'ours-sdb-display-only');
    assert.match(e.why, /juju_paperweight\.js canDrop/);
    assert.match(e.ruling, /2026-12-06/);
    assert.ok(e.where.some((w) => w.symbol === 'displayQuestReward'));
  });
});
