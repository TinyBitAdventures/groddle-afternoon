/**
 * #1141 (R73): Le Voyage Violet "just kicks out". Back to a world street the way out is a street trip
 * under the loading card's crossfade (game.js streetTripTo, LoadingLocationView); back to a home (#1116)
 * journeyOver calls engine.enter(home, { quiet: true }) with no pol, and engine.enter's home branch ran
 * renderHomeScene straight away: the home appeared in one frame. Glitch's on_remove was a plain
 * instances_exit (catalog_buffs.js 2027-2031), a location move like any other, drawn with the client's
 * loading view. The same cut ended every other way back to a home from away (Game of Crowns, races,
 * puzzles, Hog Haul, a visit), so the fix is in engine.enter: a trip from away into one of your home
 * places gets the home card (js/homes.js homeEnterTransition), as a street trip home does (arriveInHome).
 * Run: node --test tests/voyage-violet-exit-1141.test.js
 */
import { before, after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readFileSync, readdirSync } from 'node:fs';
import { fakePixi, FakeEl } from './fake-scene.js';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=6d0bf013';
import { purpleJourneyFeature as F, VOYAGE_SCENE } from '../public/js/features/purple-journey-feature.js?v=923e80da';
import { JOURNEY_BUFF, purpleTimeline } from '../public/js/purple-journey.js?v=5e078ed8';
import * as homes from '../public/js/homes.js?v=f24a4bd2';

const SPIKE = join(import.meta.dirname, '..');
const { HOME_STREET_TSID, HOME_INTERIOR_TSID, HOME_APARTMENT_TSID, HOME_TREEHOUSE_TSID, homeEnterTransition } = homes;
const TL = purpleTimeline();
const ENTER = TL.findIndex((r) => r.enter);
const kept = {};
before(async () => {
  await loadContentCatalogsFromDir(join(SPIKE, 'public/assets/content'));
  kept.d = globalThis.document; kept.P = globalThis.PIXI;
  globalThis.PIXI = fakePixi;
  globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
});
after(() => { globalThis.document = kept.d; globalThis.PIXI = kept.P; });

/** engine.enter's home branch as game.js runs it: the transition homeEnterTransition gives, or a cut. */
const transitionFor = (to, opts, here) => (typeof homeEnterTransition === 'function' ? homeEnterTransition(to, { here, pol: opts.pol, useTransition: opts.useTransition }) : null);

describe('#1141 a way back to a home from away crossfades', () => {
  it('the end of the voyage back to your home street is drawn as a location change, not a cut', async () => {
    F._reset();
    const set = new Set(); const trips = [];
    const e = {
      started: true, inv: { essence_of_purple: 1 }, pc: { mood: 50, moodMax: 100 }, player: { x: 640, y: 512 },
      streetTsid: HOME_STREET_TSID, unlockedAchievements: [], PIXI: new Proxy(fakePixi, { get: (t, k) => (k === 'AnimatedSprite' ? undefined : t[k]) }),
      hasBuff: (b) => set.has(b), applyBuff: (b) => (set.add(b), { ok: true }), removeBuff: (b) => set.delete(b),
      achievement() {}, pushActivity() {}, toast() {}, playEmotion() {}, playSound() {}, refreshPack() {}, save() {}, setData() {}, param: () => null,
      metabolicGate: () => ({ ok: true }), homeContext: () => ({ inHome: true }), transientInstance: () => false, busy: ({ ignoreHome = false } = {}) => !ignoreHome,
      stopFollowing() {}, closeMap() {}, query: () => null,
      enterScene(s) { e.streetTsid = s.tsid; },
      async enter(to, opts = {}) { trips.push({ to, opts, here: e.streetTsid }); e.streetTsid = to; },
    };
    F.runPackVerb('essence_of_purple', 'imbibe', e);
    F.onTick(16, F._state().startedAt + 15_000 + TL[ENTER].at + 120_000, e);
    assert.equal(e.streetTsid, VOYAGE_SCENE);
    set.delete(JOURNEY_BUFF);
    F.onTick(16, Date.now(), e);
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(trips.length, 1);
    assert.equal(trips[0].to, HOME_STREET_TSID);
    assert.deepEqual(transitionFor(trips[0].to, trips[0].opts, trips[0].here), { pol: { type: 'exterior' } }, 'the home appears in one frame');
  });

  it('engine.enter\'s home branch asks homeEnterTransition, with the place being left', () => {
    const game = readFileSync(join(SPIKE, 'public/game.js'), 'utf8');
    const home = game.slice(game.indexOf('  async enter(tsid, opts = {}) {'), game.indexOf('// Ticket 57: any trip to a world street'));
    // #1146 (gate1210): prepareHomePlace puts back the exact apartment, treehouse or floor first, after `from` is read.
    assert.match(home, /const from = currentStreetTsid;\n\s+if \(features\.query\('prepareHomePlace', tsid, opts, engine\) === false\) return false;\n\s+homeState\.inHome = true;/, 'the place left is read before the trip changes anything');
    assert.match(home, /homeEnterTransition\(tsid, \{ here: from, pol: opts\.pol, useTransition: opts\.useTransition \}\)/);
    assert.match(home, /fx \? showLocationTransition\(\{ \.\.\.card, pol: fx\.pol, load \}\) : load\(\)/);
  });

  it('every way back from away gets the home card; moves between your own places stay a cut', () => {
    const away = [VOYAGE_SCENE, 'LIF12PMQ5121D68' /* Game of Crowns' street */, 'RACE_SCENE', 'PUZZLE_SCENE', 'QI_ROOM', 'HOG_HAUL', 'VISIT_SCENE', 'LLI32G3NUTD100I', '', null];
    for (const here of away) {
      assert.deepEqual(transitionFor(HOME_STREET_TSID, { quiet: true, bypassFeatureGates: true }, here), { pol: { type: 'exterior' } }, `street from ${here}`);
      assert.deepEqual(transitionFor(HOME_INTERIOR_TSID, { quiet: true }, here), { pol: { type: 'interior' } }, `house from ${here}`);
    }
    // A house floor's Door, the Tower elevator, out of your apartment or treehouse: your own places, no card.
    for (const here of [HOME_STREET_TSID, HOME_INTERIOR_TSID, HOME_APARTMENT_TSID, HOME_TREEHOUSE_TSID]) {
      assert.equal(transitionFor(HOME_INTERIOR_TSID, {}, here), null, `from ${here}`);
      assert.equal(transitionFor(HOME_STREET_TSID, { spawnX: 10 }, here), null, `from ${here}`);
    }
    // A caller drawing its own (quest rooms' withTransition, the tutorial's fade) says so.
    assert.equal(transitionFor(HOME_STREET_TSID, { useTransition: false }, VOYAGE_SCENE), null);
    // A feature's own door card (the Tower's) is kept as given.
    const tower = { type: 'tower', customName: 'T' };
    assert.deepEqual(transitionFor(HOME_INTERIOR_TSID, { pol: tower }, HOME_STREET_TSID), { pol: tower });
    // A world street is not a home place: engine.enter's street branch has its own card.
    assert.equal(transitionFor('LIF12PMQ5121D68', {}, VOYAGE_SCENE), null);
  });

  it('no feature\'s way back turns the transition off unless it draws its own', () => {
    const dir = join(SPIKE, 'public/js/features');
    const own = new Set(['quest-instances-feature.js']);
    const found = [];
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.js'))) {
      const src = readFileSync(join(dir, f), 'utf8');
      // #1536: the Housing Style Showroom (a tester's practice copy, never the real save) swaps between home places
      // as a style comparison, on page boot and between its tabs: no way back from away, so it cuts on purpose.
      const showroom = f === 'homes-feature.js' ? src.indexOf('export async function showroomEnterPlace(') : -1;
      const showroomEnd = showroom >= 0 ? src.indexOf('\n}\n', showroom) : -1;
      for (const m of src.matchAll(/engine\.enter\((back\.tsid|tsid|info\.home|HOME_STREET_TSID|HOME_INTERIOR_TSID)\s*,\s*\{([^}]*)\}/g)) {
        found.push(f);
        if (showroom >= 0 && m.index > showroom && m.index < showroomEnd) continue;
        if (/useTransition:\s*false/.test(m[2]) && !own.has(f) && !(f === 'newxp-feature.js' && m[1] === 'HOME_STREET_TSID')) assert.fail(`${f}: ${m[0]}`);
      }
    }
    for (const f of ['purple-journey-feature.js', 'crowns-feature.js', 'races-feature.js', 'puzzle-scenes-feature.js', 'hog-haul-mp-feature.js', 'quest-instances-feature.js']) assert.ok(found.includes(f), f);
  });
});
