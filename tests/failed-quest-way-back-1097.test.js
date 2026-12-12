/**
 * #1097 (live report): a Street Spirit's reminisce listed Summer and Winter but never An Autumn Day.
 * The player's part 1 (an_autumn_day) failed 147 s in and stayed active and failed: the quest log
 * hides it (hide_questlog, quests.js listQuestLog), so its Try again row was never drawn, no giver
 * offers a failed quest (quest-offers.js offerableStatus), and the repeat waits on part 1 done
 * (prereqQuests; an_autumn_day_part2.js canOffer 75-77 part1.ts_done). Stuck for good.
 *
 * Glitch's failQuest (players/inc_quests.js 456-465) moved a failed repeatable out of the todo list
 * into a fail_repeat store, so it could be offered again. Now a failed quest with no Try again row
 * of its own (a repeat, or a part the log hides) leaves the log and goes back to its giver
 * (quest-offers.js releaseFailedQuest): its own NPC triggers, or for a part no NPC offers (Autumn)
 * the givers of the quest it opens (the street spirits). A save already stuck is let go when a
 * giver is asked and at the quest sync (releaseStuckFailedQuests). Nothing is marked done.
 * Run: node --test tests/failed-quest-way-back-1097.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=b36fc6a0';
import {
  ensureQuestOfferState,
  failedQuestHasNoWayBack,
  npcQuestOffers,
  questStatus,
  releaseFailedQuest,
  releaseStuckFailedQuests,
  acceptOffer,
} from '../public/js/quest-offers.js?v=4e81d5e5';
import { listQuestLog } from '../public/js/quests.js?v=a75225f5';

const root = join(import.meta.dirname, '..');
await loadContentCatalogsFromDir(join(root, 'public/assets/content'));

const T0 = Date.parse('2026-11-30T01:01:57Z');
const SPIRIT = 'street_spirit_groddle';
const ctx = { level: 60, customPrereq: () => true, includeCustom: true, now: T0 + 4 * 3600_000 };
const offeredBy = (qs, npc = SPIRIT) => npcQuestOffers(qs, npc, { level: 60 }, ctx).offered.map((c) => c.classTsid);

/** A save with `id` active and failed (quest-instances failQuest's 'log' mark), the rest done. */
function stuck(id, completed) {
  const qs = { active: { [id]: { classTsid: id, progress: { leave: 0 }, startedAt: T0 } }, completed: [...completed] };
  const o = ensureQuestOfferState(qs);
  o.failed[id] = T0 + 147_000;
  o.managed[id] = T0;
  return qs;
}

// [season, part 1, what part 1 needs done]
const SEASONS = [
  ['Summer', 'blue_and_white_part1', []],
  ['Winter', 'winter_walk', ['blue_and_white_part1']],
  ['Autumn', 'an_autumn_day', ['blue_and_white_part1', 'winter_walk', 'blue_and_white_part2', 'winter_walk_part2']],
];

describe('#1097: a failed hidden part 1 goes back to the street spirits', () => {
  it('the reporter\'s save: Autumn part 1 failed, hidden, not offered (before: stuck)', () => {
    const qs = stuck('an_autumn_day', SEASONS[2][2]);
    assert.equal(listQuestLog(qs).some((r) => (r.def?.classTsid || r.classTsid) === 'an_autumn_day'), false, 'no Try again row: the log hides it');
    assert.equal(failedQuestHasNoWayBack(qs, 'an_autumn_day'), true);
    assert.ok(offeredBy(qs).includes('an_autumn_day'), 'the spirit offers part 1 again');
    assert.equal(questStatus(qs, 'an_autumn_day'), 'none', 'out of the log');
    assert.equal(qs.completed.includes('an_autumn_day'), false, 'nothing marked done');
    assert.equal(ensureQuestOfferState(qs).failRepeat.an_autumn_day > 0, true, 'the failure is kept on record');
  });

  for (const [season, id, done] of SEASONS) {
    it(`${season}: a stuck save is let go and the spirits offer part 1 again`, () => {
      const qs = stuck(id, done);
      assert.equal(questStatus(qs, id), 'failed');
      assert.equal(failedQuestHasNoWayBack(qs, id), true, 'hidden: no Try again row');
      assert.deepEqual(releaseStuckFailedQuests(qs, T0 + 3600_000), [id]);
      assert.equal(qs.active[id], undefined);
      assert.equal(qs.completed.includes(id), false, 'nothing marked done');
      for (const npc of ['street_spirit', 'street_spirit_firebog', 'street_spirit_groddle', 'street_spirit_ix', 'street_spirit_zutto']) {
        assert.ok(offeredBy(qs, npc).includes(id), `${npc} offers ${id}`);
      }
      assert.equal(offeredBy(qs, 'npc_juju_grandma').includes(id), false, 'not some other NPC');
      // Taken again: a fresh run, off the failure record.
      assert.equal(acceptOffer(qs, id, ctx).ok, true);
      assert.equal(questStatus(qs, id), 'active');
      assert.equal(ensureQuestOfferState(qs).failRepeat[id], undefined);
    });
  }

  it('a part 1 that never failed is not offered by the spirits in place of the familiar (Autumn)', () => {
    const qs = { active: {}, completed: [...SEASONS[2][2]] };
    assert.equal(offeredBy(qs).includes('an_autumn_day'), false);
  });

  it('a visible failed quest keeps its Try again row and stays put', () => {
    const qs = stuck('high_jump', []);
    assert.equal(failedQuestHasNoWayBack(qs, 'high_jump'), false);
    assert.deepEqual(releaseStuckFailedQuests(qs), []);
    assert.equal(questStatus(qs, 'high_jump'), 'failed');
    assert.ok(listQuestLog(qs).some((r) => (r.def?.classTsid || r.classTsid) === 'high_jump'));
  });
});

describe('#1097: a failed repeat leaves "active" and is offered again (inc_quests.js 456-465)', () => {
  for (const [repeat, part1, done] of [
    ['an_autumn_day_part2', 'an_autumn_day', SEASONS[2][2]],
    ['mental_block_rem', 'mental_block_2', ['mental_block', 'mental_block_2']],
  ]) {
    it(`${repeat}: failed, let go, offered again by its giver; part 1 stays done`, () => {
      const qs = { active: {}, completed: [...done, part1, repeat] };
      const giver = repeat === 'mental_block_rem' ? 'play_cube' : SPIRIT;
      assert.ok(offeredBy(qs, giver).includes(repeat), 'offered before');
      assert.equal(acceptOffer(qs, repeat, ctx).ok, true);
      // The run fails (quest-instances failQuest: the room's Leave or time out).
      ensureQuestOfferState(qs).failed[repeat] = T0;
      assert.equal(failedQuestHasNoWayBack(qs, repeat), true);
      assert.equal(releaseFailedQuest(qs, repeat, T0), true);
      assert.equal(questStatus(qs, repeat), 'none');
      assert.ok(qs.completed.includes(part1), 'part 1 still done');
      assert.ok(offeredBy(qs, giver).includes(repeat), 'offered again');
    });
  }
});

describe('#1097: the game wires the release', () => {
  const src = (p) => readFileSync(join(root, 'public', p), 'utf8');
  it('a room quest that fails goes back to its giver when it is a repeat or a hidden part', () => {
    const s = src('js/features/quest-instances-feature.js');
    assert.match(s, /if \(releasesToGiver\(questId\)\) \{[\s\S]{0,120}releaseFailedQuest\(engine\.questState, questId\);/);
    assert.match(s, /def\.isRepeatable \|\| def\.hideQuestlog\) && !RETRY_PROMPT_QUESTS\.has\(questId\)/);
  });
  it('the quest sync lets a stuck save go (the load-time repair)', () => {
    assert.match(src('js/features/quest-offers-feature.js'), /if \(releaseStuckFailedQuests\(qs, now\)\.length\) \{\s*engine\.save\(\);/);
  });
  it('the spirit\'s reminisce offers a released Autumn part 1 in its repeat\'s place', () => {
    const s = src('js/features/street-spirits-feature.js');
    assert.match(s, /offered\.find\(\(c\) => c\.classTsid === AUTUMN_REPEAT\) \|\| offered\.find\(\(c\) => c\.classTsid === AUTUMN_PART1\)/);
    assert.match(s, /acceptOffer\(engine\.questState, card\.classTsid,/);
  });
});
