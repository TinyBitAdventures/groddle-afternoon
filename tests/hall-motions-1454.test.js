/**
 * #1454 / I521: Group Hall Governance & General Member Voting (Motions & Votes panel
 * inside the Group Bulletin Board alongside Member Notes).
 *
 * Covers:
 * 1. Pure JS helpers in public/js/hall-goals.js (cleaners, normalizer, result summary, copy dashes).
 * 2. Bulletin Board 2-tab UI, voting, changing vote, proposing motions (with dynamic options),
 *    closing into Past Decisions, deleting, realtime `hall_board_motions` refresh, and solo demo.
 * 3. Site API client methods in public/js/minn-account.js.
 * 4. Site PHP pure helpers, schema in minn.json, and full throwaway MariaDB route/release tests.
 *
 * Run: node --test tests/hall-motions-1454.test.js
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { Display, FakeEl, fakePixi } from './fake-scene.js';
import {
  HALL_GOALS_TEXT,
  HALL_MOTIONS_MAX,
  HALL_MOTIONS_OPEN_MAX,
  HALL_MOTION_BODY_MAX,
  HALL_MOTION_DURATIONS,
  HALL_MOTION_OPTIONS_MAX,
  HALL_MOTION_OPTIONS_MIN,
  HALL_MOTION_OPTION_MAX,
  HALL_MOTION_TITLE_MAX,
  cleanHallMotionBody,
  cleanHallMotionOptions,
  cleanHallMotionTitle,
  hallMotionResultSummary,
  normalizeHallMotions,
  setHallGoals,
} from '../public/js/hall-goals.js?v=ad7399ec';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=e3313d1f';
import { setHallFeatures } from '../public/js/group-hall-lot.js?v=12bd1d08';
import { setHallDemo } from '../public/js/hall-demo.js?v=9831479c';
import { hallGoalsFeature, openBoard } from '../public/js/features/hall-goals-feature.js?v=c9a716d6';
import { closeNoteView } from '../public/js/note-view.js?v=2c43f4c5';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const root = join(import.meta.dirname, '..');
const wait = (ms = 15) => new Promise((r) => setTimeout(r, ms));

afterEach(() => {
  closeNoteView({ silent: true });
  hallGoalsFeature._reset();
  setHallFeatures(false);
  setHallDemo(null);
});

describe('#1454 (I521): pure JS helpers (js/hall-goals.js)', () => {
  it('cleans titles, bodies, and deduplicates/caps ballot options cleanly', () => {
    assert.equal(HALL_MOTIONS_MAX, 20);
    assert.equal(HALL_MOTIONS_OPEN_MAX, 5);
    assert.equal(HALL_MOTION_TITLE_MAX, 120);
    assert.equal(HALL_MOTION_BODY_MAX, 500);
    assert.equal(HALL_MOTION_OPTION_MAX, 80);
    assert.equal(HALL_MOTION_OPTIONS_MIN, 2);
    assert.equal(HALL_MOTION_OPTIONS_MAX, 5);
    assert.deepEqual([...HALL_MOTION_DURATIONS], [0, 24, 72, 168, 336]);

    assert.equal(cleanHallMotionTitle('  <b>Adopt\nBylaws?</b>  '), '<b>Adopt Bylaws?</b>');
    assert.equal(cleanHallMotionTitle('a'.repeat(200)).length, HALL_MOTION_TITLE_MAX);

    assert.equal(cleanHallMotionBody('  Line 1\r\n\r\n\r\nLine 2  '), 'Line 1\n\nLine 2');
    assert.equal(cleanHallMotionBody('b'.repeat(700)).length, HALL_MOTION_BODY_MAX);

    assert.deepEqual(
      cleanHallMotionOptions(['  Yes ', 'no', 'YES', '', '  ', 'Abstain', 'Maybe', 'Later', 'Extra']),
      ['Yes', 'no', 'Abstain', 'Maybe', 'Later'],
    );
    assert.deepEqual(cleanHallMotionOptions('not-an-array'), []);
    assert.equal(cleanHallMotionOptions(['x'.repeat(120)])[0].length, HALL_MOTION_OPTION_MAX);
  });

  it('normalizes motions payload, respects deadline expiry, and computes result summaries', () => {
    const now = Date.parse('2026-12-17T12:00:00Z');
    const norm = normalizeHallMotions({
      motions: [
        {
          id: 10,
          title: 'Open vote',
          body: 'Pick one',
          options: ['Yes', 'No'],
          tallies: [3, 1],
          myVote: 0,
          status: 'open',
          author: { id: 2, name: 'Mabbie' },
          at: '2026-12-17T10:00:00Z',
          closesAt: '2026-12-18T10:00:00Z',
          canClose: true,
          canDelete: true,
        },
        {
          id: 11,
          title: 'Expired vote',
          body: '',
          options: ['A', 'B'],
          tallies: [2, 2],
          myVote: 1,
          status: 'open',
          author: { id: 3, name: 'Tinker' },
          at: '2026-12-15T10:00:00Z',
          closesAt: '2026-12-17T11:00:00Z',
          canClose: true,
          canDelete: false,
        },
        { id: 0, title: 'Bad id', options: ['Yes', 'No'] },
        { id: 12, title: 'Too few choices', options: ['Only one'] },
      ],
    }, now);

    assert.equal(norm.motions.length, 2);
    assert.equal(norm.openCount, 1);
    assert.equal(norm.motions[0].status, 'open');
    assert.equal(norm.motions[0].totalVotes, 4);
    assert.equal(norm.motions[0].myVote, 0);
    assert.equal(norm.motions[0].canClose, true);

    assert.equal(norm.motions[1].status, 'closed', 'past deadline closes automatically');
    assert.equal(norm.motions[1].canClose, false, 'expired motion cannot be closed again');
    assert.equal(norm.motions[1].closedAt, '2026-12-17T11:00:00Z');

    // Result summary: winner, tie, no votes.
    const win = hallMotionResultSummary({ options: ['Yes', 'No'], tallies: [4, 1] });
    assert.equal(win.kind, 'winner');
    assert.equal(win.text, 'Passed: Yes (4 votes)');

    const tie = hallMotionResultSummary({ options: ['Option A', 'Option B', 'Option C'], tallies: [2, 2, 1] });
    assert.equal(tie.kind, 'tie');
    assert.equal(tie.text, 'Tie: Option A, Option B (2 votes each)');

    const none = hallMotionResultSummary({ options: ['Yes', 'No'], tallies: [0, 0] });
    assert.equal(none.kind, 'none');
    assert.equal(none.text, 'Closed with no votes');

    // Zero em-dashes or en-dashes in all HALL_GOALS_TEXT copy.
    for (const [k, v] of Object.entries(HALL_GOALS_TEXT)) {
      const sample = typeof v === 'function' ? (k === 'stageNeeds' ? v(['Water'], 2) : v('alph', 'test', 3, 20)) : String(v);
      assert.doesNotMatch(sample, /[—–]/, `no em/en dash in HALL_GOALS_TEXT.${k}: ${sample}`);
    }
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

describe('#1454 (I521): Bulletin Board Motions & Votes UI and realtime refresh', () => {
  it('supports tab switching, voting, proposing, closing, deleting, and hall_board_motions live refresh', async () => {
    await withFakeDom(async (made) => {
      setHallFeatures(true);
      setHallGoals(true);

      let nextId = 3;
      let rows = [
        {
          id: 1,
          title: 'Adopt the Hall Bylaws?',
          body: 'Keep our bylaws in Bay 1.',
          options: ['Yes', 'No', 'Abstain'],
          tallies: [2, 1, 0],
          myVote: null,
          status: 'open',
          author: { id: 2, name: 'Mabbie' },
          at: '2026-12-16T12:00:00Z',
          closesAt: new Date(Date.now() + 3600e3 * 24).toISOString(),
          closedAt: null,
          closedBy: null,
          canClose: true,
          canDelete: true,
        },
        {
          id: 2,
          title: 'Weekly social night?',
          body: '',
          options: ['Friday', 'Saturday'],
          tallies: [4, 2],
          myVote: 0,
          status: 'closed',
          author: { id: 3, name: 'Tinker' },
          at: '2026-12-10T12:00:00Z',
          closesAt: null,
          closedAt: '2026-12-12T12:00:00Z',
          closedBy: { id: 2, name: 'Mabbie' },
          canClose: false,
          canDelete: true,
        },
      ];
      const snap = () => ({
        motions: rows.map((m) => ({ ...m, options: [...m.options], tallies: [...m.tallies], totalVotes: m.tallies.reduce((a, b) => a + b, 0) })),
        openCount: rows.filter((m) => m.status === 'open').length,
        max: 20,
        maxOpen: 5,
        maxTitleChars: 120,
        maxBodyChars: 500,
        maxOptionChars: 80,
        maxOptions: 5,
        canPropose: true,
      });

      const calls = [];
      const fakeMotionsApi = {
        async hallBoardMotions(gid) { calls.push(['get', gid]); return snap(); },
        async createHallBoardMotion(gid, payload) {
          calls.push(['create', gid, payload]);
          const m = {
            id: nextId++,
            title: payload.title,
            body: payload.body || '',
            options: [...payload.options],
            tallies: payload.options.map(() => 0),
            myVote: null,
            status: 'open',
            author: { id: 1, name: 'You' },
            at: new Date().toISOString(),
            closesAt: payload.durationHours > 0 ? new Date(Date.now() + payload.durationHours * 3600e3).toISOString() : null,
            closedAt: null,
            closedBy: null,
            canClose: true,
            canDelete: true,
          };
          rows = [m, ...rows];
          return { motion: m, ...snap() };
        },
        async voteHallBoardMotion(gid, mid, choice) {
          calls.push(['vote', gid, mid, choice]);
          const m = rows.find((r) => r.id === mid);
          if (m.myVote !== null && m.myVote !== choice) m.tallies[m.myVote] -= 1;
          if (m.myVote !== choice) {
            m.tallies[choice] += 1;
            m.myVote = choice;
          }
          return { motion: m, ...snap() };
        },
        async closeHallBoardMotion(gid, mid) {
          calls.push(['close', gid, mid]);
          const m = rows.find((r) => r.id === mid);
          m.status = 'closed';
          m.closedAt = new Date().toISOString();
          m.closedBy = { id: 1, name: 'You' };
          m.canClose = false;
          return { motion: m, ...snap() };
        },
        async deleteHallBoardMotion(gid, mid) {
          calls.push(['delete', gid, mid]);
          rows = rows.filter((r) => r.id !== mid);
          return { deleted: mid, ...snap() };
        },
      };

      const listeners = new Map();
      const fakeClient = {
        state: 'online',
        me: { id: 1, name: 'You' },
        on(evt, fn) {
          listeners.set(evt, fn);
          return () => listeners.delete(evt);
        },
        send() { return true; },
      };

      const streetTsid = HALL_STREET_JOBS[692].tsid;
      const engine = {
        mode: 'multiplayer',
        streetTsid,
        PIXI: fakePixi,
        entityLayer: new Display(),
        platforms: [{ x1: -3000, y1: 0, x2: 3000, y2: 0 }],
        inv: {},
        setData() {},
        toast() {},
        pushActivity() {},
        register: (t) => t,
        unregister() {},
        query(hook) {
          if (hook === 'myGroupList') return [{ id: 7, name: 'Test Club', role: 'officer', hall: { job: '692' } }];
          if (hook === 'groupHallOwner') return { group: { id: 7, name: 'Test Club' } };
          return null;
        },
      };

      hallGoalsFeature._setMotionsApi(fakeMotionsApi);
      hallGoalsFeature._setClient(fakeClient, engine);
      hallGoalsFeature.onStreetEnter({ tsid: streetTsid, bounds: { l: -3000, t: -1000, r: 3000, b: 0 } }, engine);
      listeners.get('msg:hall_goals')({ on: true, group: 7, job: '692', week: { n: 1, start: 0, end: 0 }, active: 3, fulfilled: 2, req: null, seed: null, garden: false });

      // 1. Open to Bulletin tab by default; badge shows Motions & Votes (1).
      assert.equal(openBoard(engine), true);
      await wait(25);
      const card = made.find((n) => n.dataset?.hallGoalBoard === 'notes');
      assert.ok(card);
      const bulletinTab = card.all().find((n) => n.attrs['data-hall-board-tab'] === 'bulletin');
      const votesTab = card.all().find((n) => n.attrs['data-hall-board-tab'] === 'votes');
      const bulletinPanel = card.all().find((n) => n.attrs['data-hall-board-panel'] === 'bulletin');
      const votesPanel = card.all().find((n) => n.attrs['data-hall-board-panel'] === 'votes');
      assert.equal(bulletinTab.getAttribute('aria-selected'), 'true');
      assert.equal(votesTab.getAttribute('aria-selected'), 'false');
      assert.equal(votesTab.textContent, 'Motions & Votes (1)');
      assert.equal(bulletinPanel.hidden, false);
      assert.equal(votesPanel.hidden, true);

      // Switch to Votes tab.
      votesTab.fire('click');
      assert.equal(votesTab.getAttribute('aria-selected'), 'true');
      assert.equal(bulletinPanel.hidden, true);
      assert.equal(votesPanel.hidden, false);

      // 2. Cast vote on motion 1 option 0 ("Yes"), then change vote to option 1 ("No").
      const yesBtn = card.all().find((n) => n.attrs['data-hall-motion-vote'] === '1:0');
      assert.ok(yesBtn);
      yesBtn.fire('click');
      await wait(20);
      assert.ok(card.all().some((n) => n.attrs['data-hall-motion-my-vote'] === '1:0'), 'Your vote badge shown on Yes');
      assert.deepEqual(hallGoalsFeature._state().boardMotions.get(7).motions[0].tallies, [3, 1, 0]);

      const noBtn = card.all().find((n) => n.attrs['data-hall-motion-vote'] === '1:1');
      noBtn.fire('click');
      await wait(20);
      assert.ok(card.all().some((n) => n.attrs['data-hall-motion-my-vote'] === '1:1'), 'Vote moved to No');
      assert.deepEqual(hallGoalsFeature._state().boardMotions.get(7).motions[0].tallies, [2, 2, 0]);

      // 3. Propose a new motion with 3 choices and a 72h deadline.
      const addOptBtn = card.all().find((n) => n.attrs['data-hall-motion-add-opt'] === '');
      addOptBtn.fire('click');
      const titleInput = card.all().find((n) => n.attrs['data-hall-motion-title'] === '');
      const bodyInput = card.all().find((n) => n.attrs['data-hall-motion-body'] === '');
      const opt2 = card.all().find((n) => n.attrs['data-hall-motion-opt-input'] === '2');
      const durSelect = card.all().find((n) => n.attrs['data-hall-motion-duration'] === '');
      const form = card.all().find((n) => n.attrs['data-hall-motion-form'] === '');
      titleInput.value = 'Upgrade to Mining next?';
      bodyInput.value = 'Should we start the mining rock upgrade this weekend?';
      opt2.value = 'Wait a week';
      opt2.fire('input');
      durSelect.value = '72';
      form.fire('submit', { preventDefault() {} });
      await wait(20);
      assert.equal(votesTab.textContent, 'Motions & Votes (2)');
      assert.ok(card.all().some((n) => n.attrs['data-hall-motion'] === '3' && n.attrs['data-hall-motion-status'] === 'open'));

      // 4. Close motion 1 -> moves to Past Decisions with tie result (2 vs 2).
      const closeBtn = card.all().find((n) => n.attrs['data-hall-motion-close'] === '1');
      closeBtn.fire('click');
      await wait(20);
      assert.equal(votesTab.textContent, 'Motions & Votes (1)');
      const resultBadge = card.all().find((n) => n.attrs['data-hall-motion-result'] === '1');
      assert.ok(resultBadge);
      assert.equal(resultBadge.textContent, 'Tie: Yes, No (2 votes each)');

      // 5. Delete motion 2.
      const delBtn = card.all().find((n) => n.attrs['data-hall-motion-del'] === '2');
      delBtn.fire('click');
      await wait(20);
      assert.equal(card.all().some((n) => n.attrs['data-hall-motion'] === '2'), false);

      // 6. Realtime `msg:hall_board_motions` refreshes cache and updates open modal live!
      rows.unshift({
        id: 99,
        title: 'Remote officer motion',
        body: '',
        options: ['Agree', 'Disagree'],
        tallies: [1, 0],
        myVote: null,
        status: 'open',
        author: { id: 2, name: 'Mabbie' },
        at: new Date().toISOString(),
        closesAt: null,
        closedAt: null,
        closedBy: null,
        canClose: true,
        canDelete: true,
      });
      listeners.get('msg:hall_board_motions')({ t: 'hall_board_motions', group: 7, job: '692' });
      await wait(25);
      assert.equal(votesTab.textContent, 'Motions & Votes (2)');
      assert.ok(card.all().some((n) => n.attrs['data-hall-motion'] === '99'));
    });
  });

  it('opens directly to Votes tab in solo ?halldemo= with rich pre-seeded motions', async () => {
    await withFakeDom(async (made) => {
      setHallFeatures(true);
      setHallGoals(true);
      setHallDemo('?halldemo=garden&hallstart=street&hallgoalsopen=votes');
      const streetTsid = HALL_STREET_JOBS[692].tsid;
      const engine = {
        mode: 'solo',
        streetTsid,
        PIXI: fakePixi,
        entityLayer: new Display(),
        platforms: [{ x1: -3000, y1: 0, x2: 3000, y2: 0 }],
        inv: {},
        param: () => null,
        setData() {},
        toast() {},
        pushActivity() {},
        register: (t) => t,
        unregister() {},
        query: () => null,
      };
      hallGoalsFeature.onStreetEnter({ tsid: streetTsid, bounds: { l: -3000, t: -1000, r: 3000, b: 0 } }, engine);
      await wait(160); // wait for demoGoalsClient hall_goals_sync
      assert.equal(openBoard(engine, 'votes'), true);
      await wait(25);
      const card = made.find((n) => n.dataset?.hallGoalBoard);
      assert.ok(card);
      const votesTab = card.all().find((n) => n.attrs['data-hall-board-tab'] === 'votes');
      assert.equal(votesTab.getAttribute('aria-selected'), 'true');
      assert.equal(votesTab.textContent, 'Motions & Votes (1)');
      assert.ok(card.all().some((n) => n.textContent === 'Adopt the Hall Bylaws?'));
      assert.ok(card.all().some((n) => n.textContent === 'Weekly social night?'));
      assert.ok(card.all().some((n) => n.textContent === 'Passed: Friday evening (5 votes)'));
    });
  });

  it('exposes all 5 hall board motion methods on minn-account.js', () => {
    const src = readFileSync(join(root, 'public/js/minn-account.js'), 'utf8');
    assert.match(src, /async hallBoardMotions\(groupId\)/);
    assert.match(src, /async createHallBoardMotion\(groupId,/);
    assert.match(src, /async voteHallBoardMotion\(groupId, motionId, choice, on\)/);
    assert.match(src, /async closeHallBoardMotion\(groupId, motionId\)/);
    assert.match(src, /async deleteHallBoardMotion\(groupId, motionId\)/);
    assert.match(src, /`halls\/\$\{Number\(groupId\)\}\/motions`/);
    assert.match(src, /`halls\/\$\{Number\(groupId\)\}\/motions\/\$\{Number\(motionId\)\}\/vote`/);
    assert.match(src, /`halls\/\$\{Number\(groupId\)\}\/motions\/\$\{Number\(motionId\)\}\/close`/);
  });
});

function mysqlConfig() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const text = readFileSync(cfg, 'utf8');
  const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  const host = def('DB_HOST');
  const user = def('DB_USER');
  return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
}

const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const phpArgs = HAS_PHP && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
const dbCfg = mysqlConfig();
const dbReachable = dbCfg && HAS_PHP && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', dbCfg.host, dbCfg.user, dbCfg.pass]).status === 0;
const skipDb = (!HAS_SITE && 'no site repo')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found')
  || (!dbReachable && 'no MariaDB available');

describe('#1454 (I521): site PHP backend (minn.json & HallSocial.php)', { skip: !HAS_SITE ? 'no site checkout' : !HAS_PHP ? 'no php' : false }, () => {
  it('declares groddle_hall_motions and groddle_hall_motion_votes in minn.json', () => {
    const manifest = JSON.parse(readFileSync(join(SITE_DIR, 'minn.json'), 'utf8'));
    assert.ok(Array.isArray(manifest.tables.groddle_hall_motions));
    assert.ok(Array.isArray(manifest.tables.groddle_hall_motion_votes));
    assert.ok(manifest.tables.groddle_hall_motions.some((c) => c.startsWith('options_json ')));
    assert.ok(manifest.tables.groddle_hall_motions.some((c) => c.startsWith('closes_at ')));
    assert.ok(manifest.tables.groddle_hall_motion_votes.includes('PRIMARY KEY  (motion_id,user_id)'));
  });

  it('validates HallSocial pure motion helpers, limits, and dash-free error strings in PHP', () => {
    const script = `<?php
require ${JSON.stringify(join(SITE_DIR, 'src/WordFilter.php'))};
require ${JSON.stringify(join(SITE_DIR, 'src/LedgerGift.php'))};
require ${JSON.stringify(join(SITE_DIR, 'src/SaveShape.php'))};
require ${JSON.stringify(join(SITE_DIR, 'src/HallSocial.php'))};
use Groddle\\Minn\\HallSocial;

assert(HallSocial::MOTIONS_MAX === 20);
assert(HallSocial::MOTIONS_OPEN_MAX === 5);
assert(HallSocial::MOTION_TITLE_MAX_CHARS === 120);
assert(HallSocial::MOTION_BODY_MAX_CHARS === 500);
assert(HallSocial::MOTION_OPTION_MAX_CHARS === 80);
assert(HallSocial::MOTION_OPTIONS_MIN === 2);
assert(HallSocial::MOTION_OPTIONS_MAX === 5);
assert(HallSocial::MOTION_DURATIONS === [0, 24, 72, 168, 336]);

assert(HallSocial::cleanMotionTitle("  <b>Adopt\\nBylaws?</b>  ") === "<b>Adopt Bylaws?</b>");
assert(mb_strlen(HallSocial::cleanMotionTitle(str_repeat("a", 200))) === 120);
assert(HallSocial::cleanMotionBody("  Line 1\\nLine 2  ") === "Line 1\\nLine 2");
assert(mb_strlen(HallSocial::cleanMotionBody(str_repeat("b", 700))) === 500);
assert(HallSocial::cleanMotionOptions([" Yes ", "no", "YES", "", "Abstain", "D", "E", "F"]) === ["Yes", "no", "Abstain", "D", "E"]);
assert(HallSocial::cleanMotionOptions("nope") === []);
assert(HallSocial::cleanMotionDuration(0) === 0);
assert(HallSocial::cleanMotionDuration(72) === 72);
assert(HallSocial::cleanMotionDuration("168") === 168);
assert(HallSocial::cleanMotionDuration(99) === 0);
assert(HallSocial::cleanMotionDuration(null) === 0);

$texts = [
  HallSocial::TEXT_MOTION_MEMBER,
  HallSocial::TEXT_MOTION_TITLE,
  HallSocial::TEXT_MOTION_OPTIONS,
  HallSocial::TEXT_MOTION_FULL,
  HallSocial::TEXT_MOTION_OPEN_FULL,
  HallSocial::TEXT_MOTION_MISSING,
  HallSocial::TEXT_MOTION_CLOSED,
  HallSocial::TEXT_MOTION_CHOICE,
  HallSocial::TEXT_MOTION_CLOSE,
  HallSocial::TEXT_MOTION_DELETE,
];
foreach ($texts as $t) {
  assert(preg_match('/[—–]/u', $t) === 0, "dash in: $t");
}
echo "OK";
`;
    const out = execFileSync(PHP, ['-d', 'zend.assertions=1', '-d', 'assert.exception=1'], { input: script, encoding: 'utf8' });
    assert.equal(out.trim(), 'OK');
  });

  it('runs motions routes, voting upsert, limits, permissions, and HallSocial::release() cleanup on a throwaway MariaDB', { skip: skipDb }, () => {
    const script = `<?php
declare(strict_types=1);
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', ${JSON.stringify(engineDir)});
define('GRODDLE_HALL_FEATURES', true);
define('GRODDLE_REALTIME_SECRET', 'hall-motions-test-secret-hall-motions-test-secret');
require ${JSON.stringify(join(engineDir, 'src/Minn/Autoloader.php'))};
Minn\\Autoloader::register();
spl_autoload_register(static function (string $class): void {
  $prefix = 'Groddle\\\\Minn\\\\';
  if (str_starts_with($class, $prefix) && is_file($f = ${JSON.stringify(SITE_DIR)} . '/src/' . substr($class, strlen($prefix)) . '.php')) {
    require $f;
  }
});
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

use Groddle\\Minn\\Characters;
use Groddle\\Minn\\Groups;
use Groddle\\Minn\\HallSocial;
use Groddle\\Minn\\LedgerHall;
use Minn\\Auth\\Capabilities;
use Minn\\Content\\Reader;
use Minn\\Content\\Site;
use Minn\\Db;
use Minn\\Extension\\Seams;
use Minn\\Http\\Fake;
use Minn\\Http\\Method;
use Minn\\Http\\Request;
use Minn\\Http\\Response;
use Minn\\RestError;

$host = ${JSON.stringify(dbCfg?.host || '')};
$user = ${JSON.stringify(dbCfg?.user || '')};
$pass = ${JSON.stringify(dbCfg?.pass || '')};
$dbName = 'test_groddle_hallmot_' . bin2hex(random_bytes(4));
$root = new mysqli($host, $user, $pass);
$root->set_charset('utf8mb4');
$root->query("CREATE DATABASE \`{$dbName}\`");
try {
  $conn = new mysqli($host, $user, $pass, $dbName);
  $conn->set_charset('utf8mb4');
  $manifest = json_decode((string) file_get_contents(${JSON.stringify(join(SITE_DIR, 'minn.json'))}), true);
  foreach ($manifest['tables'] as $t => $cols) {
    $conn->query('CREATE TABLE wp_' . $t . ' (' . implode(', ', $cols) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
  }
  $conn->query("CREATE TABLE wp_users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
  $conn->query("CREATE TABLE wp_options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
  $conn->query("CREATE TABLE wp_usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id), KEY user_id (user_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

  $db = new Db($conn, 'wp_');
  $site = new Site($db);
  $site->setOption('home', 'https://groddle.test');
  $now = gmdate('Y-m-d H:i:s');
  foreach ([101 => 'Ada', 102 => 'Bea', 103 => 'Cy', 104 => 'Di'] as $id => $nm) {
    $db->execute("INSERT INTO wp_users (ID, user_login, user_pass, user_email, user_registered, display_name) VALUES (?, ?, 'x', ?, ?, ?)", [$id, "u{$id}", "u{$id}@t.test", $now, $nm]);
    $db->execute("INSERT INTO wp_usermeta (user_id, meta_key, meta_value) VALUES (?, 'wp_capabilities', ?)", [$id, serialize(['subscriber' => true])]);
    $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $nm, strtolower($nm), $now]);
  }
  $db->execute("INSERT INTO wp_groddle_groups (name, name_key, description, mode, created_by, created_at) VALUES ('Sunday Club', 'sunday club', '', 'public', 101, ?)", [$now]);
  $gid = $db->insertId();
  $db->execute("INSERT INTO wp_groddle_group_members (group_id, user_id, role, joined_at) VALUES (?, 101, 'admin', ?), (?, 102, 'member', ?), (?, 103, 'member', ?)", [$gid, $now, $gid, $now, $gid, $now]);
  $db->execute("INSERT INTO wp_groddle_group_halls (claim_id, job_id, group_id, claimer_id, currants, status, claimed_at, built_at) VALUES ('c1', '692', ?, 101, 200, 'built', ?, ?)", [$gid, $now, $now]);

  $caps = Capabilities::fromDb($db);
  $server = new Fake(['*' => static fn () => ['status' => 'ok']]);
  $req = static fn (Method $m, string $p, array $body = []): Request => new Request($m, $p, [], [], [], $body === [] ? '' : json_encode($body), true, 'groddle.test');
  $call = static function (int $uid, Method $m, string $p, string $fn, array $args, array $body = []) use ($db, $site, $caps, $server, $req): array {
    $r = $req($m, $p, $body);
    $seams = new Seams($db, $site, $r, Reader::forUser($uid, $caps, '', 'token-' . $uid), $server->http());
    $h = new HallSocial($seams);
    try {
      $res = $h->{$fn}($r, ...$args);
      return ['status' => $res->status, 'body' => json_decode($res->body, true)];
    } catch (RestError $e) {
      return ['status' => $e->status, 'code' => $e->errorCode, 'message' => $e->getMessage()];
    }
  };

  // Outsider blocked.
  $outsider = $call(104, Method::Get, "/groddle/v1/halls/{$gid}/motions", 'motionsRoute', [(string) $gid]);
  assert($outsider['status'] === 403 && $outsider['code'] === 'groddle_hall_motion_member');

  // Member Bea creates a motion.
  $created = $call(102, Method::Post, "/groddle/v1/halls/{$gid}/motions", 'createMotionRoute', [(string) $gid], [
    'title' => 'Adopt Bylaws?',
    'body' => 'Should we adopt them?',
    'options' => ['Yes', 'No', 'yes', 'Abstain'],
    'durationHours' => 24,
  ]);
  assert($created['status'] === 201);
  $mid = (int) $created['body']['motion']['id'];
  assert($created['body']['motion']['options'] === ['Yes', 'No', 'Abstain']);
  assert($created['body']['motion']['closesAt'] !== null);
  assert($created['body']['openCount'] === 1);
  $sent = $server->sent();
  $lastBody = json_decode((string) $sent[count($sent) - 1]->body, true);
  assert($lastBody['kind'] === 'board_motions');

  // Bea votes Yes, Cy votes Yes, Bea changes vote to No -> [1, 1, 0].
  $v1 = $call(102, Method::Post, "/groddle/v1/halls/{$gid}/motions/{$mid}/vote", 'voteMotionRoute', [(string) $gid, (string) $mid], ['choice' => 0]);
  assert($v1['status'] === 200 && $v1['body']['motion']['tallies'] === [1, 0, 0] && $v1['body']['motion']['myVote'] === 0);
  $v2 = $call(103, Method::Post, "/groddle/v1/halls/{$gid}/motions/{$mid}/vote", 'voteMotionRoute', [(string) $gid, (string) $mid], ['choice' => 0]);
  assert($v2['status'] === 200 && $v2['body']['motion']['tallies'] === [2, 0, 0]);
  $v3 = $call(102, Method::Post, "/groddle/v1/halls/{$gid}/motions/{$mid}/vote", 'voteMotionRoute', [(string) $gid, (string) $mid], ['choice' => 1]);
  assert($v3['status'] === 200 && $v3['body']['motion']['tallies'] === [1, 1, 0] && $v3['body']['motion']['myVote'] === 1);

  // Bad choice rejected.
  $vBad = $call(102, Method::Post, "/groddle/v1/halls/{$gid}/motions/{$mid}/vote", 'voteMotionRoute', [(string) $gid, (string) $mid], ['choice' => 9]);
  assert($vBad['status'] === 400);

  // Cy (not author, not officer) cannot close or delete Bea's motion.
  $cyClose = $call(103, Method::Post, "/groddle/v1/halls/{$gid}/motions/{$mid}/close", 'closeMotionRoute', [(string) $gid, (string) $mid]);
  assert($cyClose['status'] === 403 && $cyClose['code'] === 'groddle_hall_motion_close');
  $cyDel = $call(103, Method::Delete, "/groddle/v1/halls/{$gid}/motions/{$mid}", 'deleteMotionRoute', [(string) $gid, (string) $mid]);
  assert($cyDel['status'] === 403 && $cyDel['code'] === 'groddle_hall_motion_delete');

  // Admin Ada closes Bea's motion -> status closed, voting now 409.
  $closed = $call(101, Method::Post, "/groddle/v1/halls/{$gid}/motions/{$mid}/close", 'closeMotionRoute', [(string) $gid, (string) $mid]);
  assert($closed['status'] === 200 && $closed['body']['motion']['status'] === 'closed' && $closed['body']['motion']['closedBy']['id'] === 101);
  $voteClosed = $call(101, Method::Post, "/groddle/v1/halls/{$gid}/motions/{$mid}/vote", 'voteMotionRoute', [(string) $gid, (string) $mid], ['choice' => 0]);
  assert($voteClosed['status'] === 409 && $voteClosed['code'] === 'groddle_hall_motion_closed');

  // Open limit (5 max open at once).
  $openIds = [];
  for ($i = 1; $i <= 5; $i++) {
    $res = $call(101, Method::Post, "/groddle/v1/halls/{$gid}/motions", 'createMotionRoute', [(string) $gid], ['title' => "Open {$i}", 'options' => ['Yes', 'No']]);
    assert($res['status'] === 201);
    $openIds[] = (int) $res['body']['motion']['id'];
  }
  $sixth = $call(101, Method::Post, "/groddle/v1/halls/{$gid}/motions", 'createMotionRoute', [(string) $gid], ['title' => 'Open 6', 'options' => ['Yes', 'No']]);
  assert($sixth['status'] === 409 && $sixth['code'] === 'groddle_hall_motion_open_full');

  // Delete cascades votes.
  $del = $call(102, Method::Delete, "/groddle/v1/halls/{$gid}/motions/{$mid}", 'deleteMotionRoute', [(string) $gid, (string) $mid]);
  assert($del['status'] === 200 && $del['body']['deleted'] === $mid);
  assert((int) $db->value("SELECT COUNT(*) FROM wp_groddle_hall_motion_votes WHERE motion_id = ?", [$mid]) === 0);

  // Add a vote on an open motion, then verify HallSocial::release() clears both motions and votes.
  $vOpen = $call(101, Method::Post, "/groddle/v1/halls/{$gid}/motions/{$openIds[0]}/vote", 'voteMotionRoute', [(string) $gid, (string) $openIds[0]], ['choice' => 0]);
  assert($vOpen['status'] === 200);
  assert((int) $db->value("SELECT COUNT(*) FROM wp_groddle_hall_motion_votes") === 1);
  HallSocial::release($db, $gid, '692', 101, time());
  assert((int) $db->value("SELECT COUNT(*) FROM wp_groddle_hall_motions WHERE group_id = ?", [$gid]) === 0);
  assert((int) $db->value("SELECT COUNT(*) FROM wp_groddle_hall_motion_votes") === 0);

  echo "OK";
} finally {
  $root->query("DROP DATABASE IF EXISTS \`{$dbName}\`");
}
`;
    const out = execFileSync(PHP, [...phpArgs, '-d', 'zend.assertions=1', '-d', 'assert.exception=1'], { input: script, encoding: 'utf8', timeout: 60000 });
    assert.equal(out.trim(), 'OK');
  });
});
