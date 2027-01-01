import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { ALERT_GAP_MS, ALERT_KEY, ALERT_WAIT_LIMIT, createAlertQueue } from '../public/js/alert-sound.js?v=293c8dd9';
import { SOUND_FILES } from '../public/js/sound-keys.js?v=205d42d6';

function clock() {
  let t = 1000;
  const jobs = [];
  const played = [];
  const q = createAlertQueue({ play: () => played.push(t), now: () => t, later: (fn, ms) => jobs.push({ fn, at: t + ms }) });
  const run = (ms) => {
    const end = t + ms;
    for (;;) {
      jobs.sort((a, b) => a.at - b.at);
      if (!jobs.length || jobs[0].at > end) break;
      const j = jobs.shift();
      t = Math.max(t, j.at);
      j.fn();
    }
    t = end;
  };
  return { q, played, run };
}

test('alerts take turns, a gap apart, and a crowd of them is not a rattle', () => {
  const { q, played, run } = clock();
  const rang = Array.from({ length: 8 }, () => q.ring());
  assert.deepEqual(played, [1000], 'the first sounds at once, the rest wait');
  assert.equal(rang.filter(Boolean).length, 1 + ALERT_WAIT_LIMIT);
  run(10000);
  assert.deepEqual(played, [1000, 1000 + ALERT_GAP_MS, 1000 + 2 * ALERT_GAP_MS]);
  assert.equal(q.waiting, 0);
  q.ring();
  assert.equal(played.length, 4, 'and it sounds at once again when it is quiet');
});

test('an alert held up too long is dropped, not played late', () => {
  let t = 0;
  let job = null;
  let n = 0;
  const q = createAlertQueue({ play: () => { n += 1; }, now: () => t, later: (fn) => { job = fn; } });
  q.ring();
  q.ring();
  t = 60000; // the computer slept
  job();
  assert.equal(n, 1);
});

test('the sound ships, and the chat call and the invitation use it', () => {
  assert.equal(ALERT_KEY, 'NOTICE_ALERT');
  assert.ok(existsSync(new URL(`../public/${SOUND_FILES[ALERT_KEY]}`, import.meta.url)));
  const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
  assert.match(game, /called you in[\s\S]{0,120}alertSound\.ring\(\)/);
  const host = readFileSync(new URL('../public/js/features/host-event-feature.js', import.meta.url), 'utf8');
  assert.match(host, /invited everyone to[\s\S]{0,120}alertSound\?\.\(\)/);
});
