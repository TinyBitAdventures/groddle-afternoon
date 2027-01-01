/**
 * I886: a hall vote where members can pick more than one. A switch on the form that starts it, off by default; one
 * more row per pick in a table of its own; shares are of the members who voted; the setting is fixed once someone
 * has voted; and an older game, which sends and shows one pick, still works on such a vote.
 *
 * Run: node --test tests/hall-multi-vote-i886.test.js
 */
import assert from 'node:assert/strict';
import { afterEach, before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { Display, FakeEl, fakePixi } from './fake-scene.js';
import { GAME_DIR, HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { HALL_GOALS_TEXT, hallMotionResultSummary, normalizeHallMotions, setHallGoals } from '../public/js/hall-goals.js?v=6f2fb5d8';
import { createMinnAccount } from '../public/js/minn-account.js?v=ff61d470';
import { hallGoalsFeature, openBoard } from '../public/js/features/hall-goals-feature.js?v=9e194f8e';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=22ed396c';
import { setHallFeatures } from '../public/js/group-hall-lot.js?v=69600f67';
import { setHallDemo } from '../public/js/hall-demo.js?v=b6c20447';
import { closeNoteView } from '../public/js/note-view.js?v=8406cba4';

function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const text = readFileSync(cfg, 'utf8');
  const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  return def('DB_HOST') && def('DB_USER') ? { host: def('DB_HOST'), user: def('DB_USER'), pass: def('DB_PASSWORD') || '' } : null;
}
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const wait = (ms = 15) => new Promise((r) => setTimeout(r, ms));
const phpArgs = HAS_PHP && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = (!HAS_SITE && 'no site repo') || phpSkip('mysqli') || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found') || (!reachable && 'no MariaDB (set GRODDLE_TEST_MYSQL)');


describe('I886 site: several picks a member', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(GAME_DIR, 'tests/fixtures/hall-multi-vote/hall-multi-vote.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 60000 }).toString());
    assert.equal(r.error, undefined, r.error);
  });

  it('the tables grow by a column and a table, once, and a vote already in stays as it is', () => {
    assert.ok(r.upgrade.some((k) => k.includes('motions.multi')), r.upgrade.join());
    assert.ok(r.upgrade.some((k) => k.includes('motion_picks')), r.upgrade.join());
    assert.equal(r.upgrade.length, 2, r.upgrade.join());
    assert.deepEqual(r.upgradeAgain, []);
    assert.deepEqual(r.old, { tallies: [0, 1], totalVotes: 1, myVote: 1, multi: false, voters: 1, myVotes: [1], canSetMulti: false });
    assert.deepEqual([r.oldMoved.tallies, r.oldWithOn.tallies, r.oldWithOn.myVote], [[1, 0], [1, 0], 0], 'one vote a member');
  });

  it('off by default; who started it or an officer can change it until the first vote is in', () => {
    assert.equal(r.canMulti, true);
    assert.equal(r.plainByDefault, false);
    assert.equal(r.setByOther.status, 403);
    assert.equal(r.setWrong.status, 400);
    assert.equal(r.setByAuthor.multi, true);
    assert.equal(r.setByOfficer.multi, false);
    assert.deepEqual([r.setAfterVote.status, r.setAfterVote.message], [409, 'Someone has voted already, so how many can be picked stays as it is.']);
    assert.equal(r.fixed.status, 409);
    assert.equal(r.sameIsFine.multi, true, 'sent again it changes nothing');
    assert.equal(r.setClosed.status, 409);
  });

  it('a pick is ticked and taken back, once however often it is sent', () => {
    assert.deepEqual([r.many.multi, r.many.voters, r.many.canSetMulti], [true, 0, true], 'whoever started it can still change it');
    assert.deepEqual([r.bea1.tallies, r.bea1Again.tallies], [[0, 1, 0], [0, 1, 0]]);
    assert.deepEqual([r.bea0.tallies, r.bea0.myVotes, r.bea0.voters], [[1, 1, 0], [0, 1], 1]);
    assert.deepEqual([r.cy1.tallies, r.cy1.myVotes, r.cy1.voters], [[1, 2, 0], [1], 2], 'more picks than members who voted');
    assert.deepEqual([r.beaBack.tallies, r.beaBackAgain.tallies, r.beaBack.myVotes], [[0, 2, 0], [0, 2, 0], [1]]);
    assert.deepEqual([r.badChoice.status, r.badOn.status, r.closed.status], [400, 400, 409]);
    assert.deepEqual([r.allBack.tallies, r.allBack.voters, r.allBack.myVote, r.allBack.canSetMulti], [[0, 0, 0], 0, null, true]);
  });

  it('an older game sends one choice, and it is then that member\'s only pick', () => {
    assert.deepEqual([r.olderGame.tallies, r.olderGame.myVotes, r.olderGame.myVote], [[0, 1, 1], [2], 2]);
  });

  it('picks go with their vote, and with the hall', () => {
    assert.deepEqual(r.picksGone, [1, 0]);
    assert.equal(r.releasedPicks, 0);
  });
});

const motion = (over = {}) => ({ id: 5, title: 'Which nights suit you for a party?', body: '', options: ['Friday', 'Saturday', 'Sunday'], tallies: [6, 6, 3], voters: 8, multi: true, myVote: 0, myVotes: [0, 1], status: 'open', author: { id: 2, name: 'Zz Bea' }, at: '2026-12-29T10:00:00Z', closesAt: null, canClose: true, canDelete: false, canSetMulti: false, ...over });

describe('I886 game: what the board says', () => {
  it('counts members, not picks, and names a tie plainly', () => {
    const m = normalizeHallMotions({ canMulti: true, motions: [motion()] }).motions[0];
    assert.deepEqual([m.voters, m.totalVotes, m.myVotes], [8, 15, [0, 1]]);
    assert.equal(HALL_GOALS_TEXT.motionsShare(6, 8), '6 of 8 (75%)');
    assert.equal(hallMotionResultSummary(m).text, 'Tie: Friday, Saturday (6 of 8 members each)');
    assert.equal(hallMotionResultSummary({ ...m, tallies: [2, 6, 3] }).text, 'Most picked: Saturday (6 of 8 members)');
    for (const [k, v] of Object.entries(HALL_GOALS_TEXT)) if (/Mult|Allow|Now|Pick|Share|Members/.test(k)) assert.doesNotMatch(String(typeof v === 'function' ? v('a', 1, 2) : v), /[\u2013\u2014]/, k);
  });

  it('a site that does not know these votes answers as before', () => {
    const d = normalizeHallMotions({ motions: [motion({ multi: undefined, voters: undefined, myVotes: undefined, tallies: [2, 1, 0], myVote: 1 })] });
    assert.equal(d.canMulti, false);
    assert.deepEqual([d.motions[0].multi, d.motions[0].voters, d.motions[0].myVotes, d.motions[0].canSetMulti], [false, 3, [1], false]);
  });

  it('sends which way a pick goes only for a vote that takes several', async () => {
    const sent = [];
    const account = createMinnAccount({ baseUri: 'https://groddle.test/play/', nonce: 'n', fetch: async (url, o) => { sent.push([String(url), o?.body ? JSON.parse(o.body) : null]); return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }); } });
    await account.voteHallBoardMotion(7, 5, 1);
    await account.voteHallBoardMotion(7, 5, 1, false);
    await account.setHallBoardMotionMulti(7, 5, true);
    assert.deepEqual(sent.map((s) => s[1]), [{ choice: 1 }, { choice: 1, on: false }, { multi: true }]);
    assert.match(sent[2][0], /halls\/7\/motions\/5\/multi/);
  });
});

function withFakeDom(fn) {
  const saved = { document: globalThis.document, window: globalThis.window, PIXI: globalThis.PIXI };
  const made = [];
  globalThis.PIXI = fakePixi;
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
  globalThis.document = {
    baseURI: 'http://localhost/',
    createElement: (tag) => {
      const el = new FakeEl(tag);
      made.push(el);
      return el;
    },
    getElementById: () => null,
    querySelector: () => null,
    head: { appendChild() {}, append() {} },
    body: { appendChild(n) { return n; }, append() {} },
    addEventListener() {},
    removeEventListener() {},
  };
  return Promise.resolve()
    .then(() => fn(made))
    .finally(() => {
      closeNoteView({ silent: true });
      globalThis.document = saved.document;
      globalThis.window = saved.window;
      globalThis.PIXI = saved.PIXI;
    });
}

describe('I886 game: the board', () => {
  afterEach(() => {
    closeNoteView({ silent: true });
    hallGoalsFeature._reset();
    setHallFeatures(false);
    setHallDemo(null);
  });
  const boardOf = async (made, api = null) => {
    setHallFeatures(true);
    setHallGoals(true);
    setHallDemo('?halldemo=garden&hallstart=street&hallgoalsopen=votes');
    if (api) hallGoalsFeature._setMotionsApi(api);
    const streetTsid = HALL_STREET_JOBS[692].tsid;
    const engine = { mode: 'solo', streetTsid, PIXI: fakePixi, entityLayer: new Display(), platforms: [{ x1: -3000, y1: 0, x2: 3000, y2: 0 }], inv: {}, param: () => null, setData() {}, toast() {}, pushActivity() {}, register: (t) => t, unregister() {}, query: () => null };
    hallGoalsFeature.onStreetEnter({ tsid: streetTsid, bounds: { l: -3000, t: -1000, r: 3000, b: 0 } }, engine);
    await wait(160);
    assert.equal(openBoard(engine, 'votes'), true);
    await wait(25);
    const card = made.find((n) => n.dataset?.hallGoalBoard);
    return { find: (k, v = '') => card.all().find((n) => n.attrs[k] === v), all: () => card.all() };
  };

  it('starts such a vote from the form, takes several picks and gives one back', async () => {
    await withFakeDom(async (made) => {
      const b = await boardOf(made);
      const sw = b.find('data-hall-motion-multi');
      assert.equal(sw.checked, false, 'off by default');
      const title = b.find('data-hall-motion-title');
      title.value = 'Which nights suit you?';
      title.fire('input');
      sw.checked = true;
      sw.fire('change');
      // Voting on another motion draws the board again: what is being written stays.
      b.find('data-hall-motion-vote', '1:0').fire('click');
      await wait(20);
      assert.equal(b.find('data-hall-motion-title').value, 'Which nights suit you?');
      assert.equal(b.find('data-hall-motion-multi').checked, true);
      b.find('data-hall-motion-form').fire('submit', { preventDefault() {} });
      await wait(20);
      assert.ok(b.find('data-hall-motion-many', '3'), 'the card says several can be picked');
      assert.equal(b.find('data-hall-motion-title').value, '', 'and the form is empty again');
      assert.equal(b.find('data-hall-motion-set-multi', '3').textContent, HALL_GOALS_TEXT.motionsAllowOne);

      const mine = () => ['3:0', '3:1'].filter((k) => b.find('data-hall-motion-my-vote', k));
      const [yes, no] = ['3:0', '3:1'].map((k) => b.find('data-hall-motion-vote', k));
      yes.fire('click');
      no.fire('click'); // at once
      await wait(30);
      assert.deepEqual(mine(), ['3:0', '3:1']);
      assert.ok(b.all().some((n) => n.textContent === '1 of 1 (100%)'));
      assert.equal(b.find('data-hall-motion-set-multi', '3'), undefined, 'fixed once someone has voted');
      b.find('data-hall-motion-vote', '3:0').fire('click');
      await wait(20);
      assert.deepEqual(mine(), ['3:1']);
      assert.equal(b.find('data-hall-motion-vote', '3:0').attrs['aria-pressed'], 'false');
    });
  });

  it('has no switch on a site that does not know these votes', async () => {
    await withFakeDom(async (made) => {
      const b = await boardOf(made, { async hallBoardMotions() { return { motions: [], canPropose: true }; } });
      assert.ok(b.find('data-hall-motion-form'));
      assert.equal(b.find('data-hall-motion-multi'), undefined);
    });
  });
});
