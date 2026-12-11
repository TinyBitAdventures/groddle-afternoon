// The lanes check (tools/release/lanes-check.mjs, stranded-lanes audit 2026-12-11): every unmerged lane
// younger than 21 days is running, held or dropped in tools/release/lanes.json, and no lane is half landed
// across the game, server and site. Six approved lanes sat unmerged for days before it (isalan3, promised
// on #1098, among them), and paired repos landed one half (bdaybanner's site half).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { BUILD_SUBJECT, MAX_AGE_DAYS, NOT_A_LANE, judgeLanes, laneOf, readLanes, repoBranches, rowProblem, versionNumber } from '../tools/release/lanes-check.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const b = (repo, branch, { ageDays = 2, onMain = false, worked = true, real = [] } = {}) => ({ repo, branch, ageDays, onMain, worked, real });
const c = (subject) => ({ hash: 'abc1234', subject });

describe('lanes.json rows', () => {
  it('each state needs its fields: held a ruling and a target, dropped a ruling and a reason', () => {
    assert.equal(rowProblem('a', { state: 'running', since: '2026-12-11' }), '');
    assert.equal(rowProblem('a', { state: 'held', ruling: 'Austin 11-27', target: 'v0.105.0' }), '');
    assert.equal(rowProblem('a', { state: 'held', ruling: 'Austin 11-27', target: 'later' }), '');
    assert.match(rowProblem('a', { state: 'held', target: 'later' }), /ruling/);
    assert.match(rowProblem('a', { state: 'held', ruling: 'x' }), /target/);
    assert.match(rowProblem('a', { state: 'held', ruling: 'x', target: 'soon' }), /target/);
    assert.match(rowProblem('a', { state: 'dropped', ruling: 'x' }), /reason/);
    assert.match(rowProblem('a', { state: 'parked' }), /state must be/);
  });

  it('the seeded file: mem1204 held by Austin\'s "health later", today\'s lanes running, the audit\'s superseded and preview branches dropped', () => {
    const { lanes } = readLanes(join(ROOT, 'tools/release/lanes.json'));
    for (const [name, row] of Object.entries(lanes)) assert.equal(rowProblem(name, row), '', name);
    assert.deepEqual([lanes.mem1204.state, lanes.mem1204.ruling], ['held', 'Austin 11-27: health later']);
    for (const l of ['flames', 'campfire', 'trees1175', 'callfixes', 'auditfix', 'fireflies930']) assert.equal(lanes[l]?.state, 'running', l);
    for (const l of ['ext4b', 'edge1202b', 'trayk-dropped', 'lane-fixa', 'hold-485', 'lane-lite-fits', 'quick2-answers', 'v102-preview', 'preview-ice1206', 'preview1205', 'preview-maps', 'gardens2-backup', 'preview1206']) {
      assert.equal(lanes[l]?.state, 'dropped', l);
      assert.match(lanes[l].reason, /^(SUPERSEDED|PREVIEW|BACKUP):/, l);
    }
  });
});

describe('judging the branches', () => {
  it('a lane with work main has not got and no row is unaccounted; a row of any state accounts for it', () => {
    const branches = [b('game', 'isalan3', { real: [c('📦 NEW: the 1300 block')] })];
    assert.match(judgeLanes({ branches, lanes: {} }).problems.join('\n'), /isalan3: unaccounted lane/);
    assert.deepEqual(judgeLanes({ branches, lanes: { isalan3: { state: 'held', ruling: 'Austin 12-08', target: 'later' } } }).problems, []);
    assert.deepEqual(judgeLanes({ branches, lanes: { isalan3: { state: 'running', since: '2026-12-11' } } }).problems, []);
  });

  it('older than 21 days, a preview or backup, or nothing off main: not a lane', () => {
    const branches = [
      b('game', 'old', { ageDays: MAX_AGE_DAYS + 1, real: [c('📦 NEW: x')] }),
      b('game', 'v102-preview', { real: [c('🔀 x')] }),
      b('game', 'preview-ice1206', { real: [c('🔀 x')] }),
      b('site', 'preview1206-site', { real: [c('x')] }),
      b('game', 'gardens2-backup', { real: [c('x')] }),
      b('game', 'strandcheck-ball', { real: [c('x')] }),
      b('game', 'fire1173', { real: [] }),
    ];
    assert.deepEqual(judgeLanes({ branches, lanes: {} }).problems, []);
    assert.ok(NOT_A_LANE.test('preview-maps-site') && NOT_A_LANE.test('v102-preview') && !NOT_A_LANE.test('reviews1201'));
  });

  it('a half-landed pair fails: one repo\'s half on main, the other still carrying work (bdaybanner, isalan3-server)', () => {
    const branches = [
      b('game', 'bdaybanner', { real: [c('📦 NEW: A treehouse shows an occasion banner')] }),
      b('site', 'bdaybanner', { onMain: true }),
    ];
    const running = judgeLanes({ branches, lanes: { bdaybanner: { state: 'running', since: '2026-12-07' } } });
    assert.match(running.problems.join('\n'), /bdaybanner: half landed: site bdaybanner on main, game bdaybanner not/);
    assert.deepEqual(judgeLanes({ branches, lanes: { bdaybanner: { state: 'dropped', ruling: 'Austin', reason: 'not wanted' } } }).problems, []);
    // The server half waiting on its game half: game landed by patch (nothing real left), server not.
    const pair = [b('game', 'ball1206', { real: [] }), b('server', 'ball1206-server', { real: [c('📦 NEW: One Ball')] })];
    assert.match(judgeLanes({ branches: pair, lanes: { ball1206: { state: 'held', ruling: 'x', target: 'later' } } }).problems.join('\n'), /ball1206: half landed: game ball1206 on main, server ball1206-server not/);
  });

  it('a branch made at main and never committed on is an empty half, not a landed one', () => {
    const branches = [b('game', 'fireflies930', { onMain: true, worked: false }), b('server', 'fireflies930', { real: [c('📦 NEW: Fireflies')] })];
    assert.deepEqual(judgeLanes({ branches, lanes: { fireflies930: { state: 'running', since: '2026-12-11' } } }).problems, []);
  });

  it('with --release, a held lane whose target is this release (or an earlier one) fails; "later" never does', () => {
    const branches = [b('game', 'mem1204', { real: [c('📦 NEW: Trees show their health on their leaves')] })];
    const held = (target) => judgeLanes({ branches, lanes: { mem1204: { state: 'held', ruling: 'Austin 11-27: health later', target } }, release: 'v0.105.0' }).problems;
    assert.match(held('v0.105.0').join('\n'), /mem1204: held for v0\.105\.0, and v0\.105\.0 is being cut/);
    assert.match(held('v0.104.0').join('\n'), /held for v0\.104\.0/);
    assert.deepEqual(held('v0.106.0'), []);
    assert.deepEqual(held('later'), []);
    assert.ok(versionNumber('v0.105.0') > versionNumber('v0.99.9'));
  });

  it('a row whose lane has nothing left off main is only a note', () => {
    const r = judgeLanes({ branches: [b('game', 'trees1175', { onMain: true })], lanes: { trees1175: { state: 'running', since: '2026-12-11' } } });
    assert.deepEqual(r.problems, []);
    assert.match(r.notes.join('\n'), /trees1175: listed as running, but nothing of it is left off main/);
  });

  it('lane names pair across repos: <lane>, <lane>-server, <lane>-site', () => {
    assert.deepEqual(['isalan3', 'isalan3-server', 'mail1206-site', 'seam1114'].map(laneOf), ['isalan3', 'isalan3', 'mail1206', 'seam1114']);
    assert.ok(BUILD_SUBJECT.test('🔧 BUILD: Module keys') && BUILD_SUBJECT.test('📦 BUILD: Module keys') && !BUILD_SUBJECT.test('📦 NEW: x'));
  });
});

describe('reading a repo (git)', () => {
  it('real commits are the ones main has not got by patch or subject; BUILD commits and merged or empty branches carry none', () => {
    const dir = mkdtempSync(join(tmpdir(), 'groddle-lanes-'));
    try {
      const g = (...args) => execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { encoding: 'utf8' }).trim();
      const commit = (file, text, subject) => { writeFileSync(join(dir, file), text); g('add', file); g('commit', '-q', '-m', subject); };
      g('init', '-q', '-b', 'main');
      commit('a.txt', 'a\n', '📦 NEW: start');
      g('branch', 'empty');
      g('checkout', '-q', '-b', 'lane');
      commit('b.txt', 'b\n', '📦 NEW: the lane\'s own work');
      commit('k.txt', 'k\n', '🔧 BUILD: Module keys');
      g('checkout', '-q', '-b', 'picked', 'main');
      commit('c.txt', 'c\n', '🐛 FIX: picked onto main');
      g('checkout', '-q', '-b', 'resaid', 'main');
      commit('e.txt', 'e1\n', '👌 IMPROVE: landed again in other words');
      g('checkout', '-q', '-b', 'landed', 'main');
      commit('d.txt', 'd\n', '🐛 FIX: landed by merge');
      g('checkout', '-q', 'main');
      commit('c.txt', 'c\n', '🐛 FIX: picked onto main, by cherry-pick'); // the same patch
      commit('e.txt', 'e2\n', '👌 IMPROVE: landed again in other words'); // the same subject
      g('merge', '-q', '--no-ff', '-m', '🔀 MERGE: landed', 'landed');
      const rows = Object.fromEntries(repoBranches(dir, 'game').map((r) => [r.branch, r]));
      assert.deepEqual(rows.lane.real.map((x) => x.subject), ['📦 NEW: the lane\'s own work']);
      assert.deepEqual([rows.picked.onMain, rows.picked.real], [false, []]);
      assert.deepEqual([rows.resaid.onMain, rows.resaid.real], [false, []]);
      assert.deepEqual([rows.landed.onMain, rows.landed.worked], [true, true]);
      assert.deepEqual([rows.empty.onMain, rows.empty.worked], [true, false]);
      assert.ok(rows.lane.ageDays < 1);
      // Judged at an older commit (the release gate's HEAD): a branch made from today's main carries main's
      // newer commits, not work of its own; the lane's own commit still counts.
      const release = g('rev-parse', 'main~2');
      g('branch', 'fresh', 'main');
      const atRelease = Object.fromEntries(repoBranches(dir, 'game', { main: release }).map((r) => [r.branch, r]));
      assert.deepEqual([atRelease.fresh.onMain, atRelease.fresh.real], [false, []]);
      assert.deepEqual(atRelease.lane.real.map((x) => x.subject), ['📦 NEW: the lane\'s own work']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('the release gate runs it', () => {
  it('before the tiers, stopping the gate on a failure (printed only with --dry-run)', () => {
    const gate = readFileSync(join(ROOT, 'tools/release/gate.mjs'), 'utf8');
    assert.match(gate, /import \{ runLanesCheck \} from '\.\/lanes-check\.mjs';/);
    const at = gate.indexOf('await runLanesCheck(');
    assert.ok(at > 0 && at < gate.indexOf("results.tier1 = await runTier("));
    assert.match(gate.slice(at, at + 600), /if \(lanesCode !== 0\) \{[\s\S]*return 1;/);
  });
});
