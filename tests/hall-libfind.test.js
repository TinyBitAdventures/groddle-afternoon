/**
 * Lane libfind (Austin 2026-12-12). Hall 689's group (Bureau of Imagination, Groddle Meadow) could not
 * find how to start their Library: its only way in was the hall street's project board, which stood at
 * x 5142 on the 6000 px street, about 3,500 px from the hall (and 220 px from wherever you came in when
 * the page reached the hall street before the server's hall rows did).
 *
 * (a) On every hall street the board for the hall's projects stands by the Bookcase, where the
 *     Library's build stage and Annex go up (js/group-hall-board.js hallBoardSpot), clear of the
 *     Bookcase, the stage and Annex, the charter, the hall and its door, trees, the request board, the
 *     seed, the shrine, the garden and the rocks; at every level, for every Library state, and when
 *     the hall's rows come after the street (features/street-jobs-feature.js hallBoardPoint).
 * (b) The hall bar's Hall project button (features/group-hall-social-feature.js renderBar): the hall's
 *     next project for its founder and officers, the one under way for every member, gone when nothing
 *     is left to build; it opens the project's window (Start this project, or how it stands).
 *
 * Run: node --test tests/hall-libfind.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { HALL_BOARD, hallBoardBlocks, hallBoardHit, hallBoardPlanned, hallBoardSpot } from '../public/js/group-hall-board.js?v=0b6b4c0f';
import { HALL_STREET_JOBS, hallStreetEcology } from '../public/js/group-hall-street.js?v=22ed396c';
import { HALL_LIBRARY, HALL_UPGRADE_TEXT, hallStreetAt, hallUpgradeCounts, hallUpgradeId } from '../public/js/group-hall-upgrades.js?v=39c307d6';
import { HALL_BOOK_PLACES } from '../public/js/group-hall-books.js?v=f91e741a';
import { LIBRARY_ANNEX } from '../public/js/group-hall-library.js?v=2a2c2d1b';
import { walkY } from '../public/js/group-hall-template.js?v=b27cd498';
import { HALL_TEXT } from '../public/js/group-hall-social.js?v=e2866a58';
import { setHallFeatures } from '../public/js/group-hall-lot.js?v=69600f67';
import { PLACEMENT_FOOTPRINTS, planStreetPlacements, populationForStreet, setStreetEcologyCatalog, streetReservedSpots } from '../public/js/street-ecology.js?v=c5988860';
import { platformsScreen, streetWidth } from '../public/js/street-model.js?v=4ded635c';
import { creatureRequests, setCreatureEcology } from '../tools/build-realtime-objects.mjs';
import { streetJobsFeature, projectApi } from '../public/js/features/street-jobs-feature.js?v=09875855';
import { resetGroupHallStreet } from '../public/js/features/group-hall-street-feature.js?v=3bc01800';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

setHallFeatures(true);

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const catalog = JSON.parse(read('public/assets/content/street-ecology.json'));
setStreetEcologyCatalog(catalog);
setCreatureEcology(catalog);
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const rawStreet = (job) => JSON.parse(read(`public/assets/streets/${HALL_STREET_JOBS[job].tsid}.json`));
const LIBRARY_W = Math.max(...Object.values(LIBRARY_ANNEX).map((a) => a.w));
const HALF = HALL_BOARD.w / 2;
/** Hall 689's Bookcase on its street (screen px): 5580 (world 2580) since #1505 moved it onto the flat right terrace. */
const BOOK = 5580;
/** Right beside the Library's footprint: the board's edge within 25 px of the stage's or the Annex's. */
const NEXT_TO = LIBRARY_W / 2 + HALF + 25;

/** Hall `job`'s street at `level` as a page draws and plans it: the street, its planner's groups. */
function planned(job, level) {
  const tsid = HALL_STREET_JOBS[job].tsid;
  const street = hallStreetAt(structuredClone(rawStreet(job)), level);
  const pop = populationForStreet(tsid, hallStreetEcology(tsid, hallUpgradeCounts(level)), {});
  const plan = planStreetPlacements(platformsScreen(street), creatureRequests(pop, street, catalog), { worldW: streetWidth(street), seed: tsid, reserved: streetReservedSpots(street) });
  return { street, groups: plan.groups };
}

// Hall streets where the board cannot stand right beside the Library's footprint in some state, and why
// (it stands at the nearest clear spot instead; the bar's Hall project button is the way in from anywhere).
const CROWDED = Object.freeze({
  697: 'laid by hand: the hall, tree stacks, the shrine and (level 2) a planned rock fill both sides of the Bookcase',
});

describe('(a) the hall board by the Bookcase, on every hall street (pure)', () => {
  const LEVELS = [0, 1, 2];
  const LIBRARY = [null, 'build', 'built'];
  const cases = [];
  for (const job of Object.keys(HALL_STREET_JOBS)) {
    for (const level of LEVELS) {
      const { street, groups } = planned(job, level);
      const plannedPts = hallBoardPlanned({ gardens: groups.gardens, rocks: groups.rocks });
      for (const library of LIBRARY) cases.push({ job, level, library, street, groups, plannedPts, spot: hallBoardSpot(job, { street, level, library, planned: plannedPts }) });
    }
  }

  it('every hall street, level and Library state has a spot, on the Bookcase\'s floor', () => {
    assert.equal(Object.keys(HALL_STREET_JOBS).length, 10);
    for (const c of cases) {
      const at = `${c.job} level ${c.level} library ${c.library}`;
      assert.ok(c.spot, at);
      const book = HALL_BOOK_PLACES[c.job].bookcase;
      assert.equal(walkY(c.street.platforms, c.spot.x, c.spot.y), c.spot.y, `${at}: on the walk line`);
      assert.ok(Math.abs(c.spot.y - book.y) <= HALL_BOARD.floor, `${at}: the Bookcase's floor`);
      assert.ok(c.spot.x > c.street.bounds.l + 100 && c.spot.x < c.street.bounds.r - 100, `${at}: on the street`);
    }
  });

  it('it stands on nothing: the Bookcase, the stage and Annex once started, the charter, the hall and its door, trees, the request board, seed, shrine, garden, rocks', () => {
    for (const c of cases) {
      const at = `${c.job} level ${c.level} library ${c.library} (${c.spot.by})`;
      // While the Library is not started its footprint is open ground the board may use (by: 'bookcase').
      const blocks = hallBoardBlocks(c.job, { street: c.street, level: c.level, library: c.library !== null || c.spot.by !== 'bookcase', planned: c.plannedPts });
      const hit = hallBoardHit(blocks, c.spot.x, c.spot.y);
      assert.equal(hit, null, `${at}: on ${hit?.what}`);
      const book = HALL_BOOK_PLACES[c.job].bookcase.x;
      if (c.library) assert.ok(Math.abs(c.spot.x - book) >= LIBRARY_W / 2 + HALF, `${at}: clear of the stage and the Annex`);
      const kinds = new Set(blocks.map((b) => b.what.replace(/:.*/, '')));
      for (const k of ['bookcase', 'charter', 'hall', 'request', 'seed', 'shrine']) assert.ok(kinds.has(k), `${at}: keeps clear of the ${k}`);
      if (c.level >= 1) assert.ok(kinds.has('garden'), `${at}: the garden`);
      if (c.level >= 2) assert.ok(kinds.has('rock') || c.plannedPts.some((p) => p.what === 'rock'), `${at}: the rocks`);
    }
  });

  it('nothing the street plans stands on it (the planner\'s gardens, rocks, music blocks and the rest)', () => {
    for (const c of cases) {
      const sx = c.spot.x - c.street.bounds.l;
      for (const [key, pts] of Object.entries(c.groups)) {
        if (key === 'player' || key === 'apples' || key === 'quoins') continue; // no art: the arrival, Glitch's empty apple spots, quoins in the air
        for (const p of pts || []) {
          const w = PLACEMENT_FOOTPRINTS[key] || 60;
          if (Math.abs(p.y - (c.spot.y - c.street.bounds.t)) > 200) continue;
          assert.ok(Math.abs(p.x - sx) >= w / 2 + HALF, `${c.job} level ${c.level} library ${c.library}: the ${key} at ${Math.round(p.x)} under the board at ${sx}`);
        }
      }
    }
  });

  it('beside the Library\'s footprint, or by the Bookcase while it is not started; only the crowded streets further', () => {
    for (const c of cases) {
      const at = `${c.job} level ${c.level} library ${c.library}`;
      const dx = Math.abs(c.spot.x - HALL_BOOK_PLACES[c.job].bookcase.x);
      if (c.spot.by === 'far') {
        assert.ok(CROWDED[c.job], `${at}: ${dx} px from the Bookcase on a street not listed as crowded`);
        // 1900: 697's board at level 2 stands left of its request board (-480), 1860 px from the Bookcase since the
        // Library moved clear of the mansion (art job 31; it was 1680 from 1200).
        assert.ok(dx <= 1900, `${at}: ${dx} px`);
      } else assert.ok(dx <= HALL_BOARD.reach, `${at}: ${dx} px`);
    }
    // Every hall not crowded has its board right beside the Library's footprint whatever the Library's state.
    for (const c of cases.filter((x) => !CROWDED[x.job])) assert.equal(c.spot.by, 'library', `${c.job} level ${c.level} library ${c.library}`);
  });

  it('hall 689 (the report): at its level, the Library not started, the board stands by the Bookcase at street x about 5580', () => {
    const c = cases.find((x) => x.job === '689' && x.level === 2 && x.library === null);
    const sx = c.spot.x - c.street.bounds.l;
    assert.equal(HALL_BOOK_PLACES['689'].bookcase.x - c.street.bounds.l, BOOK);
    // Beside the Library's footprint on the flat right terrace (#1505).
    assert.ok(Math.abs(sx - BOOK) <= NEXT_TO, `x ${sx}`);
    assert.equal(c.spot.by, 'library');
    // Its earlier spot (the planner's) was x 5142, far from the Bookcase.
    assert.notEqual(sx, 5142);
    // Started, the stage goes up there and the board stays where it stood.
    const b = cases.find((x) => x.job === '689' && x.level === 2 && x.library === 'build');
    assert.equal(b.spot.x, c.spot.x);
  });
});

describe('(a) the board when the hall\'s rows come after the street, and (b) the bar\'s project (multiplayer, Node)', () => {
  const JOB = '689';
  const HALL = HALL_STREET_JOBS[JOB].tsid;
  let engine;
  const data = {};
  const targets = [];
  const saved = {};
  const listeners = new Map();
  const emit = (msg) => { for (const fn of listeners.get(`msg:${msg.t}`) || []) fn(msg); };
  const now = Date.now();
  const owned = { phase: 1, got: {}, mine: {}, held: {}, votes: {}, top: [], count: 2, started: 1, ready: 0, done: now - 1000, option: '', hall: { claim: 200, minutes: 180, claimed: true, claiming: false, owned: true, until: 0, by: { id: 7, name: 'Bo' }, group: { id: 51, name: 'Bureau of Imagination' } } };
  const built = { phase: 0, got: {}, mine: {}, top: [], count: 2, started: now - 9000, done: now - 5000, begun: true };
  const street = hallStreetAt(structuredClone(rawStreet(JOB)), 2);
  const boardSprite = () => targets.find((t) => t.label === 'Group Hall Project')?.sprite;
  const spotX = (level, library) => hallBoardSpot(JOB, { street, level, library, planned: [] }).x - street.bounds.l;

  before(async () => {
    for (const k of ['document', 'window', 'fetch', 'PIXI']) saved[k] = globalThis[k];
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
    globalThis.PIXI = fakePixi;
    globalThis.fetch = async (url) => {
      const rel = String(url).split('?')[0].replace(/^\//, '');
      try {
        return { ok: true, status: 200, json: async () => JSON.parse(read(`public/${rel}`)) };
      } catch {
        return { ok: false, status: 404, json: async () => null };
      }
    };
    resetGroupHallStreet();
    const client = {
      state: 'online',
      me: { id: 1, name: 'Ada' },
      on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
      send(t) { if (t === 'project_sync') queueMicrotask(() => emit({ t: 'project_world', now: Date.now(), built: { [JOB]: { at: now - 1000, option: '' } }, rest: {} })); return true; },
    };
    engine = {
      mode: 'multiplayer',
      started: true,
      PIXI: fakePixi,
      entityLayer: new Display(),
      fxLayer: new Display(),
      streetTsid: HALL,
      street,
      platforms: platformsScreen(street),
      // You came in at the street's left end (x 360), and the planner planned no board (the hall's rows came later).
      player: { x: 360, y: 900 },
      interactables: [],
      inv: {},
      pc: { level: 10, energy: 500, mood: 100, currants: 0 },
      learnedSkills: [],
      unlockedAchievements: ['you_have_papers'],
      param: () => null,
      placement: () => [],
      query(hook, ...args) {
        if (hook === 'realtimeClient') return client;
        if (typeof streetJobsFeature[hook] === 'function') return streetJobsFeature[hook](...args);
        if (hook === 'myGroupIds') return [51];
        return null;
      },
      register: (t) => { targets.push(t); return t; },
      unregister: (t) => t.sprite?.destroy?.(),
      busy: () => false,
      enter: () => true,
      travel() {},
      say() {},
      setData: (k, v) => { data[k] = v; },
      toast() {},
      award() {},
      playSound() {},
      prompt() {},
      pushActivity() {},
      floatText() {},
      updateHud() {},
      refreshPack() {},
      save() {},
      achievement() {},
      grantAchievement() {},
      visitedStreets: () => [HALL],
    };
    streetJobsFeature.init(engine);
    streetJobsFeature.restore({}, engine);
    await projectApi.ready();
    streetJobsFeature.onStreetEnter(engine.street, engine);
    await wait(5);
  });

  after(() => {
    streetJobsFeature.onStreetClear(engine);
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  it('before the hall\'s rows: the board already stands by the Bookcase, not 220 px from where you came in', () => {
    const spr = boardSprite();
    assert.ok(spr, targets.map((t) => t.label).join(' | '));
    assert.notEqual(spr.x, engine.player.x + 220);
    assert.equal(spr.x, spotX(0, null));
    assert.ok(Math.abs(spr.x - BOOK) <= HALL_BOARD.reach, `x ${spr.x}`);
  });

  it('(b) the bar\'s project: the garden first, while nothing is built', () => {
    emit({ t: 'project_street', now: Date.now(), jobs: { [JOB]: owned, [hallUpgradeId(JOB, 'garden')]: { phase: 0, got: {}, mine: {}, begun: false } } });
    assert.deepEqual(streetJobsFeature.groupHallProject(JOB), { id: hallUpgradeId(JOB, 'garden'), title: 'Plant a Community Garden', begun: false });
  });

  it('the hall\'s rows come (garden and mining built, the Library not started): the board moves to its level\'s spot by the Bookcase', () => {
    emit({ t: 'project_street', now: Date.now(), jobs: { [JOB]: owned, [hallUpgradeId(JOB, 'garden')]: built, [hallUpgradeId(JOB, 'mining')]: built, [hallUpgradeId(JOB, HALL_LIBRARY.key)]: { phase: 0, got: {}, mine: {}, begun: false } } });
    assert.equal(streetJobsFeature.groupHallLevel(JOB), 2);
    assert.equal(boardSprite().x, spotX(2, null));
    assert.ok(Math.abs(boardSprite().x - BOOK) <= NEXT_TO, `x ${boardSprite().x}`);
    assert.equal(data.streetJobBoardX, String(Math.round(boardSprite().x)));
  });

  it('(b) the bar\'s project: Build a Library, not started', () => {
    assert.deepEqual(streetJobsFeature.groupHallProject(JOB), { id: hallUpgradeId(JOB, HALL_LIBRARY.key), title: 'Build a Library', begun: false });
  });

  it('the Library started: the build stage goes up by the Bookcase and the board steps out of its way', async () => {
    emit({ t: 'project_state', now: Date.now(), job: hallUpgradeId(JOB, HALL_LIBRARY.key), row: { phase: 0, got: {}, mine: {}, started: Date.now(), begun: true } });
    // project_state redraws at most every REFRESH_MS (R59b).
    await wait(300);
    const x = boardSprite().x;
    assert.equal(x, spotX(2, 'build'));
    assert.ok(Math.abs(x - BOOK) >= LIBRARY_W / 2 + HALF, `x ${x}`);
    assert.deepEqual(streetJobsFeature.groupHallProject(JOB), { id: hallUpgradeId(JOB, HALL_LIBRARY.key), title: 'Build a Library', begun: true });
  });

  it('(b) nothing left to build: no project for the bar', () => {
    emit({ t: 'project_state', now: Date.now(), job: hallUpgradeId(JOB, HALL_LIBRARY.key), row: built });
    assert.equal(streetJobsFeature.groupHallProject(JOB), null);
  });
});

describe('(b) the words and the wiring', () => {
  const bar = read('public/js/features/group-hall-social-feature.js');
  it('the button names the project; a started one opened away from the street says where things go in', () => {
    assert.equal(HALL_TEXT.project('Build a Library'), 'Hall project: Build a Library');
    assert.match(HALL_UPGRADE_TEXT.atBoard, /project board, by the Bookcase on the hall street/);
  });
  it('What next names the Library', () => {
    assert.ok(HALL_TEXT.next.some((l) => /^Build a Library: /.test(l)), HALL_TEXT.next.join(' | '));
  });
  it('plain words, no em-dashes', () => {
    for (const t of [HALL_TEXT.project('X'), HALL_TEXT.projectTip, HALL_UPGRADE_TEXT.atBoard, ...HALL_TEXT.next]) assert.doesNotMatch(t, /—|–/);
  });
  it('founders and officers see a project not started; every member a started one; nobody else', () => {
    assert.match(bar, /if \(!a\?\.member\) return null;/);
    assert.match(bar, /return p\.begun \|\| mayLead\(a\.role\) \? p : null;/);
    assert.match(bar, /engine\.query\?\.\('openHallProject', project\.id, engine\)/);
  });
});

let chromium = null;
if (process.env.GRODDLE_TEST_PURE !== '1') {
  try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }
}

describe('in Chrome: hall 689\'s street and the hall bar (the hall demo)', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  let server = null;
  let chrome = null;
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'hall-libfind test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: join(root, 'public') });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  after(async () => {
    await chrome?.close();
    await server?.stop();
  });

  async function open(query) {
    const ctx = await chrome.browser.newContext({ viewport: { width: 1600, height: 900 } });
    await ctx.addInitScript(() => localStorage.setItem('groddle-play-device', 'qa-game'));
    const tab = await ctx.newPage();
    const errors = [];
    tab.on('pageerror', (e) => errors.push(e.message));
    await tab.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&fresh=1&questoffer=off&seasonnotice=off&awardautoclose=1&halljob=689&${query}`);
    await tab.waitForFunction(() => document.querySelector('[data-hall-bar]:not([hidden])'), null, { timeout: 60_000 });
    await tab.waitForTimeout(1500);
    return { ctx, tab, errors };
  }
  const canvas = (tab) => tab.evaluate(() => ({ ...[...document.querySelectorAll('canvas')].find((x) => x.dataset?.playerX !== undefined)?.dataset }));
  const projectButton = (tab) => tab.evaluate(() => {
    const b = document.querySelector('[data-hall-bar] [data-hall-project]');
    return b && b.getClientRects().length ? { text: b.textContent, id: b.dataset.hallProject, begun: b.dataset.hallProjectBegun } : null;
  });

  it('an officer on the street: the board by the Bookcase, Hall project: Build a Library, opening its Start', { timeout: 120_000 }, async () => {
    const { ctx, tab, errors } = await open('halldemo=mansion&hallstart=library&hallrole=officer');
    const d = await canvas(tab);
    assert.equal(d.streetJobBoard, 'hall689-library');
    // Beside the Library's footprint (the Bookcase at screen 5580 since #1505; at level 2 the board stands right beside the Annex).
    assert.ok(Math.abs(Number(d.streetJobBoardX) - BOOK) <= NEXT_TO, `board x ${d.streetJobBoardX}`);
    assert.deepEqual(await projectButton(tab), { text: 'Hall project: Build a Library', id: 'hall689-library', begun: '0' });
    await tab.click('[data-hall-bar] [data-hall-project]');
    await tab.waitForSelector('[data-sj-act="hall-upgrade-start"]', { state: 'visible', timeout: 10_000 });
    assert.match(await tab.textContent('[data-sj-title]'), /Build a Library/);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('a member: no button for a project not started (only the founder or an officer can start it)', { timeout: 120_000 }, async () => {
    const { ctx, tab, errors } = await open('halldemo=mansion&hallstart=library&hallrole=member');
    assert.equal(await projectButton(tab), null);
    assert.ok(Math.abs(Number((await canvas(tab)).streetJobBoardX) - BOOK) <= NEXT_TO);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('a member in the Hall Room, the Library under way: the button opens how it stands, things going in at the board', { timeout: 120_000 }, async () => {
    const { ctx, tab, errors } = await open('halldemo=mansion&hallstart=room&halllib=build&hallrole=member');
    assert.deepEqual(await projectButton(tab), { text: 'Hall project: Build a Library', id: 'hall689-library', begun: '1' });
    await tab.click('[data-hall-bar] [data-hall-project]');
    await tab.waitForSelector('[data-sj-status]', { state: 'visible', timeout: 10_000 });
    assert.equal(await tab.textContent('[data-sj-status]'), HALL_UPGRADE_TEXT.atBoard);
    assert.equal(await tab.locator('[data-sj-act="hall-upgrade-start"]').count(), 0);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('Classic: the same button for an officer in the Hall Room, opening its Start', { timeout: 120_000 }, async () => {
    const { ctx, tab, errors } = await open('halldemo=mansion&hallstart=room&hallrole=officer&ui=classic');
    assert.equal(await tab.evaluate(() => document.documentElement.dataset.ui), 'classic');
    assert.deepEqual(await projectButton(tab), { text: 'Hall project: Build a Library', id: 'hall689-library', begun: '0' });
    await tab.click('[data-hall-bar] [data-hall-project]');
    await tab.waitForSelector('[data-sj-act="hall-upgrade-start"]', { state: 'visible', timeout: 10_000 });
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('nothing left to build: no button', { timeout: 120_000 }, async () => {
    const { ctx, tab, errors } = await open('halldemo=mansion&hallstart=street&halllib=built&hallrole=officer');
    assert.equal(await projectButton(tab), null);
    assert.deepEqual(errors, []);
    await ctx.close();
  });
});
