/**
 * Play clock (Major Player badge): Glitch counted every logged-in second, login to logout
 * (player.js 269-276, achievements/major_player.js group_sum time_played 39600). The remake's
 * notePlayedTime ran only from the animation loop (stopped in a hidden tab) and counted a gap of
 * 10 s at most. Now it counts wall-clock gaps up to 5 min from a timer of its own, the
 * animation loop and visibilitychange; a longer gap (sleep, suspend) counts nothing. Forward only.
 * Fails on main 233abe6ff46 (a minute's gap counts 10 s; no timer outside the ticker).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import * as ach from '../public/js/achievements.js?v=84f4f1e3';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const game = readFileSync(join(root, 'public/game.js'), 'utf8');
const fnText = game.slice(game.indexOf('function notePlayedTime'), game.indexOf('\n}\n', game.indexOf('function notePlayedTime')) + 3);

/** notePlayedTime as game.js has it, with the badge counter recorded. */
function clock() {
  const fed = [];
  const ctx = vm.createContext({
    state: { started: true },
    pc: { playedSeconds: 0, imaginedAt: 1 },
    achieveState: {},
    NEW_DAY_SCREEN_PLAYED_S: 3600,
    timePlayedCounter: ach.timePlayedCounter,
    playedGapSeconds: ach.playedGapSeconds,
    applyAchievementProgress: (_s, counter, n) => (fed.push([counter, n]), []),
    announceAchievementUpdates: () => {},
    Math,
    Number,
    Date,
  });
  vm.runInContext(`let playedTickAt = 0; let playedBadgeSeconds = 0;\n${fnText}`, ctx);
  return { tick: (now) => vm.runInContext(`notePlayedTime(${now})`, ctx), ctx, fed };
}

describe('the play clock counts logged-in time, hidden tab included', () => {
  it('a minute between looks (a hidden tab\'s slowed timer) counts the whole minute', () => {
    const c = clock();
    const t0 = Date.UTC(2026, 11, 5, 15);
    c.tick(t0);
    c.tick(t0 + 60_000);
    assert.equal(c.ctx.pc.playedSeconds, 60);
    assert.equal(c.fed.reduce((n, [, s]) => n + s, 0), 60, 'Major Player gets the minute too');
  });

  it('a gap over 5 minutes (sleep, suspend, a frozen tab) counts nothing, and nothing is backfilled', () => {
    const c = clock();
    const t0 = Date.UTC(2026, 11, 5, 15);
    c.tick(t0);
    assert.equal(c.ctx.pc.playedSeconds, 0, 'the first look after a load counts nothing');
    c.tick(t0 + 3 * 3600_000);
    assert.equal(c.ctx.pc.playedSeconds, 0);
    c.tick(t0 + 3 * 3600_000 + 5000);
    assert.equal(c.ctx.pc.playedSeconds, 5);
    assert.equal(ach.playedGapSeconds(t0, t0 + 300_000), 300);
    assert.equal(ach.playedGapSeconds(t0, t0 + 300_001), 0);
    assert.equal(ach.playedGapSeconds(t0, t0 - 5000), 0, 'a clock set back');
  });

  it('a timer of its own and visibilitychange look at the clock, not only the animation loop', () => {
    const install = game.slice(game.indexOf('function installPlayedClock'), game.indexOf('\n}\n', game.indexOf('function installPlayedClock')));
    assert.match(install, /setInterval\(\(\) => notePlayedTime\(\), PLAYED_CLOCK_MS\)/);
    assert.match(install, /addEventListener\('visibilitychange', \(\) => notePlayedTime\(\)\)/);
    const main = game.slice(game.indexOf('async function main()'));
    assert.match(main, /\n {2}installPlayedClock\(\);\n/, 'main() starts it');
  });
});
