/**
 * tutleak (Austin 2026-12-07, a fresh character): "I was going through the tutorial and somehow
 * managed to get out to Groddle Meadow on the main junction streets, but I was still in the
 * tutorial ... It did eventually bounce me back." Reproduced solo and online (1440x900, Modern): in
 * the house stage the Magic Rock's "Give me a minute" leaves you free on the new home street, and its
 * signpost's top arm (Back to Hechey Track, the home's way out) took you to Hechey Track, Groddle
 * Meadow, with the tutorial still running; a reload's resume (runHouse) then put you back home.
 * The travel gate held a player only on Gentle Island and in the scenes, so every other tutorial
 * place (the home street, the house, the practice streets) had open ways out, and the island's exit
 * box sent a player on any island step off the island.
 *
 * The fix is one rule (js/newxp.js tutorialHold): while the tutorial runs, from one of its places
 * you may only go to another. game.js asks it wherever a street or your home starts to load
 * (tutorialHoldFor: streetTripTo, enterStreet, engine.enter's home rooms, the home's way out), and
 * the feature's travelGate and homeTripGate ask the same rule, so each exit is refused before it
 * starts, with a line saying what to finish first.
 *
 * Glitch: the scenes and Gentle Island were newxp instances (config newxp_locations,
 * newbie_island.js is_newxp) whose one way out was the exit box behind street4_check (9-29); the
 * home's way out led back to the island while On to the Big Time was to do (inc_houses.js
 * houses_get_previous_location 1312-1325, houses_leave 1295); /home waited for the go-home step
 * (main.js 1873-1903); a visit, a party and a croak waited for the intro (inc_houses.js 1019-1032,
 * inc_party.js 8, groups/party.js 66, player.js croak 1250).
 *
 * Browser part (Chrome, 1440x900, holds the browser lock).
 * Run: node --test tests/tutorial-leak-tutleak.test.js
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  FIRST_SKILLS,
  GENTLE_ISLAND,
  GENTLE_ISLAND_TSIDS,
  ISLAND_STEPS,
  SCENE_TSIDS,
  TUTORIAL_HOME_TSIDS,
  exitBoxAction,
  normalizeNewxpSave,
  tutorialHold,
  tutorialHoldLine,
  tutorialPlace,
} from '../public/js/newxp.js?v=da65876b';
import { __newxpTest, newxpFeature } from '../public/js/features/newxp-feature.js?v=775bc7be';
import { createFeatureHost } from '../public/js/feature-host.js?v=658580e9';
import { FEATURES } from '../public/js/features/index.js?v=0c5ff694';
import { TripHeld, tripWithRetry } from '../public/js/street-trip.js?v=4ec34cee';
import { canCroak } from '../public/js/hell.js?v=500c9a3c';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const game = read('public/game.js');
const gsjs = join(root, '..', 'glitch-GameServerJS');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

const HOME = 'RH_HOME_EXT';
const HOUSE = 'RH_HOME_INT';
const HECHEY = 'GLI2V0UN7RD1T2J'; // Hechey Track, Groddle Meadow: where Austin came out
const WORLD = [HECHEY, 'GLI32G3NUTD100I', 'GA5134UPLRU29OH', 'LLI2V0UN7RD1T2J'];
const PRACTICE = FIRST_SKILLS.map((s) => s.street);
// Every stage and island step the tutorial runs, with the places it has sent you to by then.
const RUNNING = [
  ...['clouds', 'training1', 'training2'].map((stage) => ({ save: { stage }, at: [SCENE_TSIDS[stage]] })),
  { save: { stage: 'house' }, at: [HOME, HOUSE] },
  { save: { stage: 'skill', skill: 'animalkinship_1' }, at: PRACTICE },
  ...ISLAND_STEPS.filter((s) => s !== 'exited').map((island) => ({
    save: { stage: 'island', island },
    at: ['go_home', 'home_done', 'leaving'].includes(island) ? [...GENTLE_ISLAND_TSIDS, HOME, HOUSE] : GENTLE_ISLAND_TSIDS,
  })),
].map((r) => ({ ...r, save: normalizeNewxpSave({ status: 'active', ...r.save }) }));
const label = (save) => `${save.stage}${save.stage === 'island' ? `:${save.island}` : ''}`;
// Every way a trip is asked for (travelTo's via, the features' own).
const VIA = [undefined, 'signpost', 'door', 'follow', 'teleport', 'teleporter', 'race', 'nostalgia', 'party'];
const engineOn = (streetTsid, extra = {}) => ({ streetTsid, inScene: () => false, mode: 'multiplayer', homeContext: () => ({ inHome: TUTORIAL_HOME_TSIDS.includes(streetTsid) }), ...extra });

describe('tutleak: one rule keeps a running tutorial on its own places', () => {
  afterEach(() => { __newxpTest.save = normalizeNewxpSave({ status: 'off' }); });

  it('the tutorial\'s places: scenes, the island, practice streets, home only once it sends you there', () => {
    for (const { save, at } of RUNNING) {
      for (const t of at) assert.equal(tutorialPlace(save, t), true, `${label(save)} ${t}`);
      for (const t of WORLD) assert.equal(tutorialPlace(save, t), false, `${label(save)} ${t}`);
    }
    for (const island of ['arrive', 'quest_given', 'bags_done']) assert.equal(tutorialPlace(normalizeNewxpSave({ status: 'active', stage: 'island', island }), HOME), false, island);
    for (const stage of ['clouds', 'training1', 'training2', 'skill']) assert.equal(tutorialPlace(normalizeNewxpSave({ status: 'active', stage }), HOME), false, stage);
    // Old L ids count as their imported G streets.
    assert.equal(tutorialPlace(RUNNING.at(-1).save, 'LA94UK1BH3D3FJL'), true);
  });

  it('Austin\'s path: the house stage\'s home way out to Hechey Track is refused with what to finish first', () => {
    const save = normalizeNewxpSave({ status: 'active', stage: 'house' });
    const held = tutorialHold(save, { from: HOME, to: HECHEY });
    assert.deepEqual(held, { ok: false, msg: "You can't leave the tutorial yet. Talk to your Magic Rock and choose your first skill first." });
    assert.deepEqual(tutorialHold(save, { from: HOUSE, to: HECHEY }), held, 'from the house too');
    assert.equal(tutorialHold(save, { from: HOME, to: HOUSE }), null, 'the house door stays open');
  });

  it('from every tutorial place, at every step, every world street is refused with a plain line', () => {
    for (const { save, at } of RUNNING) {
      for (const from of at) {
        for (const to of WORLD) {
          const held = tutorialHold(save, { from, to });
          assert.equal(held?.ok, false, `${label(save)} ${from} -> ${to}`);
          assert.match(held.msg, /^You can't leave the tutorial yet\. .+ first/, label(save));
          assert.doesNotMatch(held.msg, /—/);
        }
      }
    }
  });

  it('every exit asks the same rule: travelGate (every via), homeTripGate, the hook game.js asks, the exit box', () => {
    const host = createFeatureHost(FEATURES);
    for (const { save, at } of RUNNING) {
      __newxpTest.save = save;
      for (const from of at.filter((t) => !Object.values(SCENE_TSIDS).includes(t))) {
        const engine = engineOn(from);
        for (const via of VIA) {
          for (const to of WORLD) {
            assert.equal(host.travelGate(to, engine, { via }).ok, false, `${label(save)} ${from} ${via} -> ${to}`);
          }
        }
        assert.equal(host.query('tutorialHold', HECHEY, engine)?.ok, false, `${label(save)} hook from ${from}`);
        // A visit to anyone's home waits for the end, whatever the step (inc_houses.js 1027-1032).
        assert.equal(host.query('homeTripGate', engine, { visit: true })?.ok, false, `${label(save)} visit`);
      }
      // Home: the trip home, the ticket's trip (via 'home') and the rule agree.
      const homeOpen = tutorialPlace(save, HOME);
      const engine = engineOn(at[0]);
      assert.equal(host.query('homeTripGate', engine) === null, homeOpen, `${label(save)} home trip`);
      assert.equal(host.travelGate(HOME, engine, { via: 'home' }).ok, homeOpen, `${label(save)} home ticket`);
      if (!homeOpen) assert.match(host.query('homeTripGate', engine).msg, /^You can't go home yet\. .+ first/);
      if (save.stage === 'island' && save.island !== 'leaving') assert.equal(exitBoxAction(save), 'held', label(save));
    }
  });

  it('inside the tutorial\'s places nothing is refused', () => {
    for (const { save, at } of RUNNING) {
      __newxpTest.save = save;
      for (const from of at) for (const to of at) assert.equal(tutorialHold(save, { from, to }), null, `${label(save)} ${from} -> ${to}`);
    }
    // The Doonboggle Trail door to Ethereal Endeavour (the island's own door).
    __newxpTest.save = normalizeNewxpSave({ status: 'active', stage: 'island', island: 'quest_given' });
    assert.equal(newxpFeature.travelGate(GENTLE_ISLAND.ethereal_endeavour, engineOn(GENTLE_ISLAND.doonboggle_trail), { via: 'door' }), null);
  });

  it('after the tutorial (done, skipped, left by the exit, paused, never begun) every exit is open', () => {
    const host = createFeatureHost(FEATURES);
    for (const seed of [
      { status: 'done', stage: 'done', island: 'exited' },
      { status: 'skipped', stage: 'house' },
      { status: 'active', stage: 'island', island: 'exited' },
      { status: 'paused', stage: 'island', island: 'quest_given' },
      { status: 'off' },
    ]) {
      const save = normalizeNewxpSave(seed);
      __newxpTest.save = save;
      for (const from of [HOME, HOUSE, ...GENTLE_ISLAND_TSIDS, ...PRACTICE]) {
        for (const to of WORLD) {
          assert.equal(tutorialHold(save, { from, to }), null, `${seed.status} ${from} -> ${to}`);
          for (const via of VIA) assert.equal(host.travelGate(to, engineOn(from), { via }).ok, true, `${seed.status} ${via}`);
        }
        assert.equal(host.query('tutorialHold', HECHEY, engineOn(from)), null);
      }
      assert.equal(host.query('homeTripGate', engineOn(HECHEY)), null, seed.status);
      // A visit waits for On to the Big Time itself (inc_houses.js 1027-1032), the 15 s after the exit too.
      if (seed.status !== 'active') assert.equal(host.query('homeTripGate', engineOn(HECHEY), { visit: true }), null, seed.status);
      assert.notEqual(exitBoxAction(save), 'held', seed.status);
    }
  });

  it('a player already off the tutorial\'s places (a save from before the rule) is never stranded (G1319)', () => {
    for (const { save } of RUNNING) assert.equal(tutorialHold(save, { from: 'GDONEDVHC4030KF', to: HECHEY }), null, label(save));
  });

  it('the lines say what the step asks next', () => {
    const line = (seed, opts) => tutorialHoldLine(normalizeNewxpSave({ status: 'active', ...seed }), opts);
    assert.match(line({ stage: 'clouds' }), /Finish your training first\./);
    assert.match(line({ stage: 'skill', skill: 'light_green_thumb_1' }), /Finish practising Light Green Thumb first, then head right to the EXIT\./);
    assert.match(line({ stage: 'island', island: 'quest_given' }), /Buy your two bags on Progress Way first\./);
    assert.match(line({ stage: 'island', island: 'go_home' }), /Head home first/);
    assert.match(line({ stage: 'island', island: 'go_home' }, { atHome: true }), /Talk to your Magic Rock first\./);
    assert.match(line({ stage: 'island', island: 'leaving' }), /Gentle Island Exit first/);
    assert.match(line({ stage: 'island', island: 'arrive' }, { home: true }), /^You can't go home yet\./);
  });
});

describe('tutleak: game.js asks the rule wherever a street or home starts to load', () => {
  const body = (start, end = '\n}\n') => {
    const i = game.indexOf(start);
    assert.ok(i >= 0, start);
    return game.slice(i, game.indexOf(end, i));
  };

  it('streetTripTo and enterStreet stop a held trip first, before the card, the sound or a gate bypass', () => {
    assert.match(body('async function streetTripTo('), /^async function streetTripTo\(tsid, opts = \{\}\) \{\n(\s*\/\/.*\n)*\s+stopHeldTrip\(tsid\);/);
    assert.match(body('async function enterStreet('), /^async function enterStreet\(tsid, opts = \{\}\) \{\n(\s*\/\/.*\n)*\s+stopHeldTrip\(tsid\);/);
    const stop = body('function stopHeldTrip(');
    assert.match(stop, /const held = tutorialHoldFor\(tsid\);[\s\S]*toast\(held\.msg, 4000\);[\s\S]*throw new TripHeld\(held\.msg\);/);
    assert.match(body('function tutorialHoldFor('), /features\.query\('tutorialHold', tsid, engine\)/);
  });

  it('engine.enter into a home room and the home\'s way out ask it too, before anything changes', () => {
    const enter = body('  async enter(tsid, opts = {}) {', '\n  },\n');
    assert.match(enter, /if \(isHomePlaceTsid\(tsid\)\) \{\n(\s*\/\/.*\n)*\s+const held = tutorialHoldFor\(tsid\);\n\s+if \(held\) \{\n\s+toast\(held\.msg, 4000\);\n\s+return false;/);
    const out = body('async function returnFromHome() {');
    assert.ok(out.indexOf('tutorialHoldFor(homeReturnDestination().tsid)') > 0);
    assert.ok(out.indexOf('tutorialHoldFor(') < out.indexOf('streetMove.run('), 'before the stay at home ends');
  });

  it('a held trip is not a failed one: never tried again, put back or said twice', async () => {
    let loads = 0;
    let restored = 0;
    const said = [];
    await assert.rejects(tripWithRetry({
      load: () => { loads += 1; throw new TripHeld('x'); },
      snapshot: () => ({}),
      changed: () => true,
      restore: () => { restored += 1; },
      say: (l) => said.push(l),
      wait: () => Promise.resolve(),
    }), (err) => err.held === true && err.said === true);
    assert.deepEqual({ loads, restored, said }, { loads: 1, restored: 0, said: [] });
  });

  it('no croak, so no Naraka, while the tutorial runs or on Gentle Island (player.js croak 1250)', () => {
    const hell = read('public/js/features/hell-feature.js');
    const ctx = hell.slice(hell.indexOf('function croakContext(engine) {'), hell.indexOf('function doCroak('));
    assert.match(ctx, /introDone: engine\.query\?\.\('tutorialRunning', engine\) !== true,/);
    assert.match(ctx, /newbieIsland: GENTLE_ISLAND_TSIDS\.includes\(engine\.streetTsid\),/);
    assert.deepEqual(canCroak({}, { introDone: false }), { ok: false, reason: 'intro' });
    assert.deepEqual(canCroak({}, { newbieIsland: true }), { ok: false, reason: 'intro' });
  });

  it('Glitch kept new players on the tutorial\'s places', { skip: !existsSync(gsjs) && 'no GSJS checkout' }, () => {
    const g = (f) => readFileSync(join(gsjs, f), 'utf8');
    assert.match(g('locations/newbie_island.js'), /if \(!pc\.has_done_intro \|\| leave_status != 'todo'\)\{/);
    assert.match(g('players/inc_houses.js'), /\/\/ Newxp forcing to newbie island\n\tif \(this\.getQuestStatus\('leave_gentle_island'\) == 'todo' && !config\.is_dev\)\{/);
    assert.match(g('players/inc_houses.js'), /if \(!this\.has_done_intro \|\| this\.getQuestStatus\('leave_gentle_island'\) == 'todo'\) return this\.sendActivity\("You can't do that yet"\);/);
    assert.match(g('players/inc_party.js'), /if \(!this\.has_done_intro\)\{\n\t\treturn false;/);
    assert.match(g('players/player.js'), /if \(!this\.has_done_intro \|\| this\.location\.class_tsid == 'newbie_island'\) return 0;/);
    assert.match(g('items/magic_rock.js'), /exterior\.homes_set_newxp\(\);/);
  });
});

describe('tutleak in the browser (Chrome 1440x900, Modern, solo)', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'tutorial-leak-tutleak', waitMs: 30 * 60_000 });
  });
  after(async () => {
    await h.chrome?.close();
    await h.server?.stop();
  });

  const where = (page) => page.evaluate(() => {
    const c = document.querySelector('canvas')?.dataset || {};
    return { tsid: document.getElementById('street-name')?.dataset.tsid, status: c.newxpStatus, stage: c.newxpStage, held: c.tutorialHeld || '' };
  });

  /** The house stage on the new home street, past the rock's "Give me a minute" (free to walk). */
  async function houseStage() {
    const ctx = await h.chrome.browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    page.setDefaultTimeout(30_000);
    page.on('dialog', (d) => d.accept());
    await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&newxp=house`);
    await page.waitForFunction(() => document.querySelector('#newxp-bubble:not([hidden]) button'), null, { timeout: 90_000 });
    for (let i = 0; i < 12; i += 1) {
      const choices = await page.$$eval('#newxp-bubble:not([hidden]) button', (bs) => bs.map((b) => b.dataset.nxChoice));
      if (choices.includes('give-me-a-minute')) {
        await page.click('#newxp-bubble button[data-nx-choice="give-me-a-minute"]');
        await page.waitForSelector('#newxp-bubble:not([hidden]) button');
        await page.click('#newxp-bubble:not([hidden]) button');
        break;
      }
      if (choices.length) await page.click('#newxp-bubble:not([hidden]) button');
      await page.waitForTimeout(400);
    }
    await page.waitForFunction(() => document.getElementById('newxp-bubble')?.hidden, null, { timeout: 10_000 });
    return { ctx, page };
  }

  /** Clicks the home signpost's top arm (Back to <street>, the home's way out). */
  async function wayOut(page) {
    const arm = (await page.evaluate(() => window.groddleQA.signArms())).find((a) => /^Back to/.test(a.label));
    assert.ok(arm, 'the home street has its way-out arm');
    const box = await page.$eval('canvas', (c) => { const r = c.getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width }; });
    const k = box.w / (await page.evaluate(() => window.groddleQA.cameraFrame().viewW));
    await page.mouse.click(box.l + arm.x * k, box.t + arm.y * k);
    await page.waitForTimeout(6000);
  }

  it('in the tutorial the home\'s way out keeps you home and says what to finish first', { timeout: 180_000 }, async () => {
    const { ctx, page } = await houseStage();
    try {
      assert.deepEqual(await where(page), { tsid: 'RH_HOME_EXT', status: 'active', stage: 'house', held: '' });
      await wayOut(page);
      const w = await where(page);
      assert.equal(w.tsid, 'RH_HOME_EXT', `the tutorial character reached ${w.tsid}`);
      assert.equal(w.status, 'active');
      assert.equal(w.held, 'home-way-out');
      const notices = (await page.evaluate(() => window.groddleQA.notify.notices())).map((n) => n.text);
      assert.ok(notices.includes("You can't leave the tutorial yet. Talk to your Magic Rock and choose your first skill first."), JSON.stringify(notices));
      assert.ok(!notices.some((t) => /Back in Ur|Returned from home/.test(t)), JSON.stringify(notices));
    } finally {
      await ctx.close();
    }
  });

  it('once the tutorial is over (skipped here) the same way out goes to Hechey Track', { timeout: 180_000 }, async () => {
    const { ctx, page } = await houseStage();
    try {
      await page.click('#newxp-pill [data-nx-skip]');
      await page.click('#quest-dialogue:not([hidden]) #quest-dialogue-next'); // Skip the tutorial? Skip it
      await page.waitForFunction(() => document.querySelector('canvas')?.dataset.newxpStatus === 'skipped', null, { timeout: 10_000 });
      await wayOut(page);
      assert.equal((await where(page)).tsid, HECHEY);
    } finally {
      await ctx.close();
    }
  });
});
