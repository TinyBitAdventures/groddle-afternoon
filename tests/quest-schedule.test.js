// New quests open a week or so apart (Austin 2026-12-19; public/js/quest-schedule.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QUEST_SCHEDULE, questOpensAt, questScheduledOpen, parseQuestDate } from '../public/js/quest-schedule.js?v=12be9cf7';
import { craftyQuestToOffer, CRAFTY_QUEST_ONE } from '../public/js/crafty-bot-quests.js?v=5c718022';

const day = (d) => Date.UTC(...d.split('-').map((n, i) => Number(n) - (i === 1 ? 1 : 0)), 20, 0, 0);

test('a scheduled quest opens at 20:00 UTC on its date, never before; an unlisted one is open', () => {
  const sched = { a: '2027-01-11' };
  assert.equal(questOpensAt('a', sched), day('2027-01-11'));
  assert.equal(questScheduledOpen('a', day('2027-01-11') - 1, sched), false);
  assert.equal(questScheduledOpen('a', day('2027-01-11'), sched), true);
  assert.equal(questScheduledOpen('b', 0, sched), true);
  assert.equal(parseQuestDate('2027-01-18'), day('2027-01-18'));
  assert.equal(parseQuestDate('soon'), null);
});

test('the schedule paces at most two new quests a week, each a real date', () => {
  const weeks = new Map();
  for (const [id, date] of Object.entries(QUEST_SCHEDULE)) {
    assert.ok(questOpensAt(id) > 0, `${id} has a date`);
    const wk = Math.floor((questOpensAt(id) - day('2026-12-21')) / (7 * 86_400_000));
    weeks.set(wk, (weeks.get(wk) || 0) + 1);
  }
  for (const [wk, n] of weeks) assert.ok(n <= 2, `week ${wk} opens ${n} quests`);
});

test('the Crafty Bot asks the schedule before it offers', () => {
  const qs = { completed: [], active: {} };
  assert.equal(craftyQuestToOffer(qs, { owned: true, now: Date.now() }), CRAFTY_QUEST_ONE);
});
