/** I823: the notice that counts down to a server restart (groddle-afternoon-server restart_notice.go). */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GIVE_UP_MS, RESTART_TEXT, countText, createRestartNotice, noticeLine } from '../public/js/features/restart-notice-feature.js?v=2b4c2d8a';
import { SERVER_DIR, skipWithoutServer } from '../tools/repos.mjs';

const pub = (...p) => readFileSync(join(import.meta.dirname, '..', 'public', ...p), 'utf8');
function made() {
  const said = [];
  return { n: createRestartNotice((l) => said.push(l)), said };
}

describe('the restart notice', () => {
  it('counts, says it once, restarts, and goes when you are back', () => {
    const { n, said } = made();
    assert.equal(n.view(0), null);
    n.heard(30, 1000);
    assert.deepEqual(said, ['The game restarts for an update in 30 seconds. You will be back in a few seconds.']);
    assert.deepEqual(n.view(1000), { phase: 'counting', count: '0:30', title: RESTART_TEXT.soon });
    assert.equal(n.view(30_500).count, '0:01');
    assert.equal(n.view(31_000).phase, 'restarting');
    n.state('offline', 31_500);
    n.state('connecting', 32_000);
    assert.equal(n.view(32_000).phase, 'restarting');
    n.state('online', 34_000);
    assert.equal(n.view(34_000), null);
    assert.deepEqual(said.slice(1), [RESTART_TEXT.isBack]);
    n.state('offline', 90_000);
    n.state('online', 91_000);
    assert.equal(said.length, 2, 'a later drop says nothing of a restart');
  });

  it('your own short drop in the count changes nothing, and the server puts the count right', () => {
    const { n, said } = made();
    n.heard(30, 0);
    n.state('offline', 5000);
    n.state('connecting', 6000);
    n.state('online', 8000);
    assert.equal(n.view(8000).phase, 'counting');
    n.heard(21, 8100);
    assert.equal(n.view(8100).count, '0:21');
    assert.equal(said.length, 1);
    n.state('online', 29_500);
    assert.ok(n.view(29_500), 'still online is not back');
  });

  it('called off, given up, and left to the words of another state', () => {
    const { n, said } = made();
    n.heard(0, 0);
    assert.equal(said.length, 0, 'nothing to call off');
    n.heard(30, 0);
    n.heard(0, 90_000);
    assert.equal(n.view(90_000), null);
    assert.equal(said.at(-1), RESTART_TEXT.off);
    n.heard(30, 100_000);
    assert.ok(n.view(130_000 + GIVE_UP_MS));
    assert.equal(n.view(130_001 + GIVE_UP_MS), null, 'the connection’s own words go on');
    n.heard(30, 300_000);
    n.state('replaced', 301_000);
    assert.equal(n.view(301_000), null);
  });

  it('plain words and numbers', () => {
    assert.equal(countText(61_000), '1:01');
    assert.equal(countText(-5), '0:00');
    assert.match(noticeLine(1), /in 1 second\./);
    for (const t of Object.values(RESTART_TEXT)) assert.doesNotMatch(t, /[–—]|Glitch/);
  });

  it('takes no presses, is wired, and the server sends what it reads', { skip: skipWithoutServer }, () => {
    assert.match(pub('js', 'features', 'restart-notice-feature.js'), /pointer-events: none/);
    assert.match(pub('js', 'features', 'index.js'), /FEATURES\.push\(restartNoticeFeature\);/);
    assert.match(pub('js', 'features', 'realtime-feature.js'), /realtimeNote\(text\)/);
    const go = readFileSync(join(SERVER_DIR, 'restart_notice.go'), 'utf8');
    assert.match(go, /"t": "restart_notice", "in": int\(restartIn \/ time\.Second\)/);
    assert.match(go, /restartIn\s+= 30 \* time\.Second/);
    // The server calls it off before the page gives up.
    assert.ok(GIVE_UP_MS > Number(/restartGrace = (\d+) \* time\.Second/.exec(go)[1]) * 1000);
  });
});
