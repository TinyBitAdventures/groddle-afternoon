// Release red-team 2026-12-19: ?questdate= opened the scheduled quests early in live online saves.
// The QA date works on solo pages only; online the schedule reads the server's clock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { questScheduleNow, onlineQuestPage, parseQuestDate, questScheduledOpen } from '../public/js/quest-schedule.js?v=952459e0';

const future = '2099-01-01';

test('online play ignores ?questdate=', () => {
  const now = questScheduleNow({ pathname: '/play/online/', search: `?questdate=${future}` });
  assert.ok(now < parseQuestDate(future));
  assert.equal(questScheduledOpen('finding_your_way', now, { finding_your_way: '2098-06-01' }), false);
  assert.ok(questScheduleNow({ pathname: '/play/online', search: `?questdate=${future}` }) < parseQuestDate(future));
});

test('solo pages keep the QA date', () => {
  assert.equal(questScheduleNow({ pathname: '/play/', search: `?questdate=${future}` }), parseQuestDate(future));
  assert.equal(onlineQuestPage('/play/'), false);
  assert.equal(onlineQuestPage('/play/online/'), true);
  assert.equal(onlineQuestPage('/play/onlinex/'), false);
});
