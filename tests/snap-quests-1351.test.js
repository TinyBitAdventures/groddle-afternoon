/**
 * #1351 (idea I498): all 7 "Never Finished" Glitch Camera / Snap Quests:
 *   1. say_cheese (Say Cheese)
 *   2. questswhere_the_heart_isjs (Where the Heart Is)
 *   3. snappy_explorer (Snappy Explorer)
 *   4. animal_qrazy (Animal Q-razy)
 *   5. omg_bacon (OMG, Bacon!)
 *   6. wierd_n_wild (Weird n' Wild)
 *   7. dead_head (Dead Head)
 *
 * Covers pure subject analysis (public/js/snap-subjects.js), feature hooks
 * (snaps-feature.js, mail-courier-feature.js), and full 7-quest chain progression
 * (quest-offers.js over rebuilt quests.json).
 *
 * Run: node --test tests/snap-quests-1351.test.js
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { inSnapFrame, analyzeSnapSubjects } from '../public/js/snap-subjects.js?v=8ead6553';
import { loadContentCatalogsFromDir, resetContentCatalogs, getQuestCatalog } from '../public/js/content-catalogs.js?v=86521b97';
import { createQuestState } from '../public/js/quests.js?v=285e30b1';
import {
  acceptOffer,
  offerNeedsMet,
  pendingQuestOffers,
  routeQuestEvent,
  turnInQuest,
} from '../public/js/quest-offers.js?v=8c1e73c7';
import { snapsFeature } from '../public/js/features/snaps-feature.js?fresh=snap1351';
import { mailCourierFeature } from '../public/js/features/mail-courier-feature.js?fresh=snap1351';

const CONTENT = join(dirname(fileURLToPath(import.meta.url)), '../public/assets/content');

const CAM = { x: 100, y: 100, w: 960, h: 600 };

const entity = (classId, x, y, extra = {}) => ({
  classId,
  sprite: {
    x,
    y,
    _worldHitW: 60,
    _worldHitH: 60,
    anchor: { x: 0.5, y: 1 },
    visible: true,
    destroyed: false,
    alpha: 1,
    ...(extra.sprite || {}),
  },
  state: extra.state || {},
});

before(async () => {
  resetContentCatalogs();
  await loadContentCatalogsFromDir(CONTENT);
});

/* ------------------------------------------------------------------ */
/* Geometry: inSnapFrame                                                */
/* ------------------------------------------------------------------ */

describe('inSnapFrame', () => {
  it('detects overlap, partial overlap, outside boxes, and zero-size points', () => {
    assert.equal(inSnapFrame({ x: 200, y: 200, w: 50, h: 50 }, CAM), true);
    assert.equal(inSnapFrame({ x: 80, y: 90, w: 40, h: 40 }, CAM), true, 'partial corner overlap');
    assert.equal(inSnapFrame({ x: 0, y: 200, w: 90, h: 50 }, CAM), false, 'left of frame');
    assert.equal(inSnapFrame({ x: 1060, y: 200, w: 50, h: 50 }, CAM), false, 'touching right edge is outside');
    assert.equal(inSnapFrame({ x: 500, y: 500, w: 0, h: 0 }, CAM), true, 'point inside frame');
    assert.equal(inSnapFrame({ x: 50, y: 500, w: 0, h: 0 }, CAM), false, 'point outside frame');
    assert.equal(inSnapFrame(null, CAM), false);
    assert.equal(inSnapFrame({ x: 200, y: 200, w: 50, h: 50 }, null), false);
  });
});

/* ------------------------------------------------------------------ */
/* Subject analysis for all 7 camera quests                             */
/* ------------------------------------------------------------------ */

describe('analyzeSnapSubjects rules for all 7 camera quests', () => {
  it('1. Say Cheese (snap:self): avatar in frame, or whole-home snap in own home', () => {
    const onScreen = analyzeSnapSubjects({ cam: CAM, player: { x: 500, y: 500 } });
    assert.equal(onScreen.self, true);
    assert.ok(onScreen.events.includes('snap:self'));

    const pannedAway = analyzeSnapSubjects({ cam: CAM, player: { x: 2000, y: 500 } });
    assert.equal(pannedAway.self, false);
    assert.ok(!pannedAway.events.includes('snap:self'));

    const wholeOwn = analyzeSnapSubjects({
      cam: null,
      player: { x: 2000, y: 500 },
      home: { inHome: true, owned: true, place: 'house' },
      whole: true,
    });
    assert.equal(wholeOwn.self, true);
    assert.ok(wholeOwn.events.includes('snap:self'));

    const wholeVisit = analyzeSnapSubjects({
      cam: null,
      player: { x: 2000, y: 500 },
      home: { inHome: true, owned: true, place: 'house' },
      visiting: true,
      whole: true,
    });
    assert.equal(wholeVisit.self, false);
    assert.ok(!wholeVisit.events.includes('snap:self'));
  });

  it('2. Where the Heart Is (snap:home_interior): own house/tower/apartment/treehouse only, never street or visit', () => {
    for (const place of ['house', 'tower', 'apartment', 'treehouse']) {
      const r = analyzeSnapSubjects({ cam: CAM, home: { inHome: true, owned: true, place }, visiting: false });
      assert.equal(r.homeInterior, true, place);
      assert.ok(r.events.includes('snap:home_interior'), place);
    }
    const homeStreet = analyzeSnapSubjects({ cam: CAM, home: { inHome: true, owned: true, place: 'street' } });
    assert.equal(homeStreet.homeInterior, false);
    assert.ok(!homeStreet.events.includes('snap:home_interior'));

    const visiting = analyzeSnapSubjects({ cam: CAM, home: { inHome: true, owned: true, place: 'house' }, visiting: true });
    assert.equal(visiting.homeInterior, false);
    assert.ok(!visiting.events.includes('snap:home_interior'));

    const notOwned = analyzeSnapSubjects({ cam: CAM, home: { inHome: true, owned: false, place: 'house' } });
    assert.equal(notOwned.homeInterior, false);
  });

  it('3. Snappy Explorer (snap_hub:aranna|cauda|uralia): hubId or hubName, never in home or transient instance', () => {
    assert.ok(analyzeSnapSubjects({ cam: CAM, street: { hubId: '101' } }).events.includes('snap_hub:aranna'));
    assert.ok(analyzeSnapSubjects({ cam: CAM, street: { hubId: '120' } }).events.includes('snap_hub:cauda'));
    assert.ok(analyzeSnapSubjects({ cam: CAM, street: { hubId: '51' } }).events.includes('snap_hub:uralia'));
    assert.equal(analyzeSnapSubjects({ cam: CAM, street: { hubName: 'Uralia' } }).hub, 'uralia');
    assert.equal(analyzeSnapSubjects({ cam: CAM, street: { hubId: '56', hubName: 'Groddle Forest' } }).hub, null);

    // Home or transient instance does not credit a hub snap.
    const inHome = analyzeSnapSubjects({ cam: CAM, street: { hubId: '101' }, home: { inHome: true, owned: true, place: 'house' } });
    assert.equal(inHome.hub, null);
    assert.ok(!inHome.events.includes('snap_hub:aranna'));

    const inInstance = analyzeSnapSubjects({ cam: CAM, street: { hubId: '51' }, transient: true });
    assert.equal(inInstance.hub, null);
    assert.ok(!inInstance.events.includes('snap_hub:uralia'));
  });

  it('4. Animal Q-razy (snap:animal_qrazy): exact 2 chickens, 3 piggies, 2 butterflies; skips off-screen, invisible, destroyed', () => {
    const exact = [
      entity('npc_chicken', 200, 500),
      entity('npc_chicken', 260, 500),
      entity('npc_piggy', 340, 500),
      entity('npc_piggy', 420, 500),
      entity('npc_piggy', 500, 500),
      entity('npc_butterfly', 600, 300),
      entity('npc_butterfly', 680, 320),
      // Ignored extras: off-screen, invisible, alpha 0, hidden parent, destroyed.
      entity('npc_chicken', 2500, 500),
      entity('npc_piggy', 400, 500, { sprite: { visible: false } }),
      entity('npc_butterfly', 500, 300, { sprite: { destroyed: true } }),
      entity('npc_chicken', 300, 500, { sprite: { alpha: 0 } }),
      entity('npc_piggy', 350, 500, { sprite: { parent: { visible: false } } }),
    ];
    const ok = analyzeSnapSubjects({ cam: CAM, interactables: exact });
    assert.deepEqual(
      { c: ok.counts.npc_chicken, p: ok.counts.npc_piggy, b: ok.counts.npc_butterfly },
      { c: 2, p: 3, b: 2 }
    );
    assert.ok(ok.events.includes('snap:animal_qrazy'));

    // One extra visible chicken breaks the exact-count requirement.
    const tooMany = analyzeSnapSubjects({ cam: CAM, interactables: [...exact, entity('npc_chicken', 720, 500)] });
    assert.equal(tooMany.counts.npc_chicken, 3);
    assert.ok(!tooMany.events.includes('snap:animal_qrazy'));

    // One piggy short fails.
    const tooFew = analyzeSnapSubjects({ cam: CAM, interactables: exact.filter((_, i) => i !== 2) });
    assert.equal(tooFew.counts.npc_piggy, 2);
    assert.ok(!tooFew.events.includes('snap:animal_qrazy'));
  });

  it('5. OMG, Bacon! (snap:omg_bacon): piggy + piglet + hogtied piggy (dropped OR carried in inv while avatar in frame per R64)', () => {
    const droppedPiglet = entity('dropped_item', 400, 500, { state: { classTsid: 'piglet' } });
    const piggy = entity('npc_piggy', 300, 500);

    // Carried hogtied_piggy in pack with player avatar in frame (R64: hogtied piggies cannot be dropped).
    const carriedOk = analyzeSnapSubjects({
      cam: CAM,
      player: { x: 500, y: 500 },
      interactables: [piggy, droppedPiglet],
      inv: { hogtied_piggy: 1 },
    });
    assert.ok(carriedOk.events.includes('snap:omg_bacon'));

    // Explorer variant also counts.
    const explorerOk = analyzeSnapSubjects({
      cam: CAM,
      player: { x: 500, y: 500 },
      interactables: [piggy, entity('piglet', 420, 500)],
      inv: { hogtied_piggy_explorer: 1 },
    });
    assert.ok(explorerOk.events.includes('snap:omg_bacon'));

    // Carrying in pack when player avatar is panned OUT of frame does NOT count.
    const carriedOffscreen = analyzeSnapSubjects({
      cam: CAM,
      player: { x: 2000, y: 500 },
      interactables: [piggy, droppedPiglet],
      inv: { hogtied_piggy: 1 },
    });
    assert.ok(!carriedOffscreen.events.includes('snap:omg_bacon'));

    // Dropped hogtied_piggy on the ground counts even if avatar is off-frame.
    const droppedHogtied = entity('dropped_item', 520, 500, { state: { classTsid: 'hogtied_piggy' } });
    const groundOk = analyzeSnapSubjects({
      cam: CAM,
      player: { x: 2000, y: 500 },
      interactables: [piggy, droppedPiglet, droppedHogtied],
      inv: {},
    });
    assert.ok(groundOk.events.includes('snap:omg_bacon'));

    // Missing piglet fails.
    const noPiglet = analyzeSnapSubjects({
      cam: CAM,
      player: { x: 500, y: 500 },
      interactables: [piggy],
      inv: { hogtied_piggy: 1 },
    });
    assert.ok(!noPiglet.events.includes('snap:omg_bacon'));
  });

  it('6. Weird n\' Wild (snap_subject:npc_fox|npc_sloth|npc_yoga_frog): interactables and extraEntities, deduped', () => {
    const frog = entity('npc_yoga_frog', 600, 450);
    const report = analyzeSnapSubjects({
      cam: CAM,
      interactables: [entity('npc_fox', 250, 500), entity('npc_sloth', 450, 300), frog],
      extraEntities: [frog],
    });
    assert.equal(report.counts.npc_fox, 1);
    assert.equal(report.counts.npc_sloth, 1);
    assert.equal(report.counts.npc_yoga_frog, 1, 'same sprite is not double-counted');
    assert.ok(report.events.includes('snap_subject:npc_fox'));
    assert.ok(report.events.includes('snap_subject:npc_sloth'));
    assert.ok(report.events.includes('snap_subject:npc_yoga_frog'));

    // Pickup frog supplied solely via extraEntities (Mail Dispatcher).
    const pickupOnly = analyzeSnapSubjects({
      cam: CAM,
      interactables: [],
      extraEntities: [{ classId: 'npc_yoga_frog', sprite: { x: 400, y: 400, _worldHitW: 70, _worldHitH: 80, visible: true } }],
    });
    assert.ok(pickupOnly.events.includes('snap_subject:npc_yoga_frog'));
  });

  it('7. Dead Head (snap:dead_naraka): dead in Naraka (hub 40) with player in frame', () => {
    const ok = analyzeSnapSubjects({ cam: CAM, player: { x: 500, y: 500 }, street: { hubId: '40', hubName: 'Naraka' }, dead: true });
    assert.equal(ok.deadInNaraka, true);
    assert.ok(ok.events.includes('snap:dead_naraka'));

    const byName = analyzeSnapSubjects({ cam: CAM, player: { x: 500, y: 500 }, street: { hubName: 'Naraka' }, dead: true });
    assert.equal(byName.deadInNaraka, true);
    assert.ok(byName.events.includes('snap:dead_naraka'));

    const alive = analyzeSnapSubjects({ cam: CAM, player: { x: 500, y: 500 }, street: { hubId: '40' }, dead: false });
    assert.equal(alive.deadInNaraka, false);
    assert.ok(!alive.events.includes('snap:dead_naraka'));

    const wrongHub = analyzeSnapSubjects({ cam: CAM, player: { x: 500, y: 500 }, street: { hubId: '56' }, dead: true });
    assert.equal(wrongHub.deadInNaraka, false);

    const pannedAway = analyzeSnapSubjects({ cam: CAM, player: { x: 2500, y: 500 }, street: { hubId: '40' }, dead: true });
    assert.equal(pannedAway.deadInNaraka, false);
  });
});

/* ------------------------------------------------------------------ */
/* Feature hooks: snaps-feature & mail-courier-feature                  */
/* ------------------------------------------------------------------ */

describe('feature hooks: snaps-feature and mail-courier-feature', () => {
  it('snaps-feature dispatches snap subject events, sets snapSubjects data, and exposes lastSubjects in QA state', () => {
    const body = { children: [], append() {}, all: () => [] };
    const head = { children: [], append() {}, all: () => [] };
    const fakeCanvas = (w = 640, h = 400) => ({
      width: w,
      height: h,
      getContext: () => ({ fillRect() {}, drawImage() {}, set fillStyle(_) {}, set imageSmoothingEnabled(_) {}, set imageSmoothingQuality(_) {} }),
      toDataURL: () => `data:image/jpeg;base64,${'A'.repeat(2000)}`,
    });
    const fakeEl = (tag) => (tag === 'canvas' ? fakeCanvas() : {
      tag,
      style: {},
      classList: { add() {}, remove() {}, toggle() {} },
      setAttribute() {},
      append() {},
      remove() {},
      addEventListener() {},
      querySelector: () => null,
    });
    globalThis.document = {
      baseURI: 'https://groddle.localhost/play/',
      body,
      head,
      createElement: fakeEl,
      getElementById: () => null,
    };
    globalThis.requestAnimationFrame = () => {};
    try {
      const achieved = [];
      const data = {};
      const pickupFrog = { classId: 'npc_yoga_frog', sprite: { x: 400, y: 400, _worldHitW: 70, _worldHitH: 80, visible: true } };
      const engine = {
        mode: 'solo',
        viewWidth: 960,
        renderer: { resolution: 1 },
        camera: CAM,
        player: { x: 500, y: 500 },
        interactables: [entity('npc_fox', 300, 500)],
        street: { label: 'Aranna Trail', hubId: '101', hubName: 'Aranna' },
        pc: { imaginationUpgrades: ['snapshotting'] },
        inv: {},
        homeContext: () => ({ inHome: false, owned: false, place: '' }),
        transientInstance: () => false,
        snapshotView: () => fakeCanvas(960, 540),
        collect: (hook) => (hook === 'snapExtraEntities' ? [pickupFrog] : []),
        query: () => null,
        achievement: (ev, n) => achieved.push([ev, n]),
        setData: (k, v) => { data[k] = v; },
        playSound() {},
        toast() {},
      };
      snapsFeature.init(engine);
      assert.equal(snapsFeature.cameraSnap(engine, {}), true);
      assert.deepEqual(achieved, [
        ['snap:self', 1],
        ['snap_hub:aranna', 1],
        ['snap_subject:npc_fox', 1],
        ['snap_subject:npc_yoga_frog', 1],
      ]);
      assert.equal(data.snapSubjects, 'snap:self,snap_hub:aranna,snap_subject:npc_fox,snap_subject:npc_yoga_frog');
      assert.deepEqual(globalThis.groddleSnaps.state().lastSubjects.events, [
        'snap:self',
        'snap_hub:aranna',
        'snap_subject:npc_fox',
        'snap_subject:npc_yoga_frog',
      ]);
    } finally {
      delete globalThis.document;
      delete globalThis.requestAnimationFrame;
      delete globalThis.groddleSnaps;
    }
  });

  it('mail-courier-feature exposes snapExtraEntities only when a Mail Dispatcher pickup frog is visible', () => {
    assert.equal(mailCourierFeature.snapExtraEntities(), null);
  });
});

/* ------------------------------------------------------------------ */
/* Full 7-quest chain progression                                       */
/* ------------------------------------------------------------------ */

describe('full 7-quest camera chain progression', () => {
  it('fixes Uralia link in snappy_explorer and provides a clean completion string for wierd_n_wild', () => {
    const cat = getQuestCatalog();
    assert.ok(cat.snappy_explorer.desc.includes('event:location|51">Uralia</a>'));
    assert.ok(!cat.snappy_explorer.desc.includes('event:location|120">Uralia</a>'));
    assert.ok(cat.snappy_explorer.offer.includes('event:location|51">Uralia</a>'));
    assert.ok(!cat.snappy_explorer.offer.includes('event:location|120">Uralia</a>'));
    assert.ok(cat.wierd_n_wild.completion.length > 10);
    assert.ok(!/[—–]/.test(cat.wierd_n_wild.completion), 'no em-dashes or en-dashes');
  });

  it('offers, advances, and turns in all 7 quests in order with proper offerNeeds gates', () => {
    const qs = createQuestState();
    const pc = { level: 5, xp: 5000, energy: 50, mood: 50, imagination: 0, currants: 0, giantFavor: {}, imaginationUpgrades: [] };
    const ctxBase = { level: 5, xp: 5000, skills: [], upgrades: [], homeOwned: false, inv: {}, now: 100 };

    // 1. Say Cheese: held without Snapshottery upgrade, offered with it.
    assert.equal(offerNeedsMet(getQuestCatalog().say_cheese, pc, ctxBase).ok, false);
    assert.ok(!pendingQuestOffers(qs, pc, ctxBase).some((r) => r.classTsid === 'say_cheese'));

    const withCard = { ...ctxBase, upgrades: ['snapshotting'] };
    assert.ok(pendingQuestOffers(qs, pc, withCard).some((r) => r.classTsid === 'say_cheese'));
    assert.equal(acceptOffer(qs, 'say_cheese', withCard).ok, true);
    let r = routeQuestEvent(qs, 'snap:self', 1, withCard);
    assert.deepEqual(r.completable.map((x) => x.classTsid), ['say_cheese']);
    assert.equal(turnInQuest(qs, 'say_cheese', pc, withCard).ok, true);
    assert.equal(pc.currants, 200);
    assert.equal(pc.giantFavor.friendly, 100);

    // 2. Where the Heart Is: held until player owns a home.
    assert.ok(!pendingQuestOffers(qs, pc, withCard).some((r) => r.classTsid === 'questswhere_the_heart_isjs'));
    const withHome = { ...withCard, homeOwned: true };
    assert.ok(pendingQuestOffers(qs, pc, withHome).some((r) => r.classTsid === 'questswhere_the_heart_isjs'));
    assert.equal(acceptOffer(qs, 'questswhere_the_heart_isjs', withHome).ok, true);
    r = routeQuestEvent(qs, 'snap:home_interior', 1, withHome);
    assert.deepEqual(r.completable.map((x) => x.classTsid), ['questswhere_the_heart_isjs']);
    assert.equal(turnInQuest(qs, 'questswhere_the_heart_isjs', pc, withHome).ok, true);

    // 3. Snappy Explorer: requires Aranna, Cauda, and Uralia snaps.
    assert.ok(pendingQuestOffers(qs, pc, withHome).some((r) => r.classTsid === 'snappy_explorer'));
    assert.equal(acceptOffer(qs, 'snappy_explorer', withHome).ok, true);
    assert.deepEqual(routeQuestEvent(qs, 'snap_hub:aranna', 1, withHome).completable, []);
    assert.deepEqual(routeQuestEvent(qs, 'snap_hub:cauda', 1, withHome).completable, []);
    r = routeQuestEvent(qs, 'snap_hub:uralia', 1, withHome);
    assert.deepEqual(r.completable.map((x) => x.classTsid), ['snappy_explorer']);
    assert.equal(turnInQuest(qs, 'snappy_explorer', pc, withHome).ok, true);

    // 4. Animal Q-razy: single snap with exact counts.
    assert.ok(pendingQuestOffers(qs, pc, withHome).some((r) => r.classTsid === 'animal_qrazy'));
    assert.equal(acceptOffer(qs, 'animal_qrazy', withHome).ok, true);
    r = routeQuestEvent(qs, 'snap:animal_qrazy', 1, withHome);
    assert.deepEqual(r.completable.map((x) => x.classTsid), ['animal_qrazy']);
    assert.equal(turnInQuest(qs, 'animal_qrazy', pc, withHome).ok, true);

    // 5. OMG, Bacon!: held until player has Herdkeeping I.
    assert.ok(!pendingQuestOffers(qs, pc, withHome).some((r) => r.classTsid === 'omg_bacon'));
    const withHerd = { ...withHome, skills: ['herdkeeping_1'] };
    assert.ok(pendingQuestOffers(qs, pc, withHerd).some((r) => r.classTsid === 'omg_bacon'));
    assert.equal(acceptOffer(qs, 'omg_bacon', withHerd).ok, true);
    r = routeQuestEvent(qs, 'snap:omg_bacon', 1, withHerd);
    assert.deepEqual(r.completable.map((x) => x.classTsid), ['omg_bacon']);
    assert.equal(turnInQuest(qs, 'omg_bacon', pc, withHerd).ok, true);

    // 6. Weird n' Wild: requires Fox, Sloth, and AFLC Frog snaps.
    assert.ok(pendingQuestOffers(qs, pc, withHerd).some((r) => r.classTsid === 'wierd_n_wild'));
    assert.equal(acceptOffer(qs, 'wierd_n_wild', withHerd).ok, true);
    assert.deepEqual(routeQuestEvent(qs, 'snap_subject:npc_fox', 1, withHerd).completable, []);
    assert.deepEqual(routeQuestEvent(qs, 'snap_subject:npc_sloth', 1, withHerd).completable, []);
    r = routeQuestEvent(qs, 'snap_subject:npc_yoga_frog', 1, withHerd);
    assert.deepEqual(r.completable.map((x) => x.classTsid), ['wierd_n_wild']);
    const wildDone = turnInQuest(qs, 'wierd_n_wild', pc, withHerd);
    assert.equal(wildDone.ok, true);
    assert.ok(wildDone.award.steps.length >= 2, 'completion beats parsed for award screen');

    // 7. Dead Head: dead in Naraka.
    assert.ok(pendingQuestOffers(qs, pc, withHerd).some((r) => r.classTsid === 'dead_head'));
    assert.equal(acceptOffer(qs, 'dead_head', withHerd).ok, true);
    r = routeQuestEvent(qs, 'snap:dead_naraka', 1, withHerd);
    assert.deepEqual(r.completable.map((x) => x.classTsid), ['dead_head']);
    assert.equal(turnInQuest(qs, 'dead_head', pc, withHerd).ok, true);

    assert.deepEqual(qs.completed, [
      'say_cheese',
      'questswhere_the_heart_isjs',
      'snappy_explorer',
      'animal_qrazy',
      'omg_bacon',
      'wierd_n_wild',
      'dead_head',
    ]);
    assert.equal(pc.currants, 200 + 300 + 200 + 500 + 500 + 500 + 1000);
    assert.equal(pc.giantFavor.friendly, 100 + 100 + 100 + 200 + 200 + 200 + 300);
  });
});
