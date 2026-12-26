/**
 * Regression suite for batch:
 * - #1443: Testers' Lab directReturn (return directly to Group Hall street / HALLCLUB_ /
 *   HALLLIB_ / GHALLROOM / Own Home room on leaveTesterLab, while keeping placeReturnTo
 *   and X -> B anchored to the world street and falling back cleanly on failure or reload).
 * - #1446: Prevent Map / Encyclopedia "Get information" from replacing /play/online/ in the
 *   same tab (openSitePage self-target guard + play/index.html & play/online/index.html boot
 *   window.name clear + Resource Finder openEncyclopedia object argument).
 * - #1447 & #1439: Resource Finder capped resourceNodeClasses counts (Fjarcke = 14 Jellisac
 *   Growths, parity across all public streets), no misleading "Ready" badge, honest footer.
 * - #1455: Filter Bag Vendor / Gentle Island (hub 129) / PRIVATE_STREETS / unlistedStreet
 *   out of both Vendor Finder (vendorKinds) and Resource Finder (finder.json).
 *
 * Run: node --test tests/check-batch-1439-1443-1446-1447-1455.test.js
 */
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const pub = join(root, 'public');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

// Minimal DOM & PIXI setup for tester-lab-feature
const byId = new Map();
const head = new FakeEl('head');
const body = new FakeEl('body');
const gameRoot = new FakeEl('div');
gameRoot.id = 'game-root';
const hogHud = new FakeEl('section');
hogHud.id = 'hog-haul-hud';
gameRoot.appendChild(hogHud);
byId.set('game-root', gameRoot);
byId.set('hog-haul-hud', hogHud);

globalThis.document ??= {
  baseURI: 'https://groddle.localhost/',
  head,
  body,
  createElement: (tag) => {
    const node = new FakeEl(tag);
    node.isConnected = true;
    const origAppend = node.append.bind(node);
    node.append = (...kids) => {
      for (const k of kids) if (k && typeof k === 'object' && k.id) byId.set(k.id, k);
      return origAppend(...kids);
    };
    return node;
  },
  createTextNode: (t) => ({ text: t }),
  getElementById: (id) => byId.get(id) || null,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: () => {},
  removeEventListener: () => {},
};

class FakeTexture extends Display {
  constructor(opts = {}) { super(); this.source = opts.source; }
}
FakeTexture.EMPTY = new Display();
FakeTexture.from = (src) => new FakeTexture({ source: src });
globalThis.PIXI ??= new Proxy(
  { Container: Display, Graphics: Display, Sprite: Display, Text: Display, TilingSprite: Display, ImageSource: Display, Texture: FakeTexture },
  { get: (t, k) => (k in t ? t[k] : fakePixi[k]) },
);
globalThis.Image ??= class { set src(_) {} };

const { TESTER_LAB_TSID, TESTER_LAB_WEIRD_ROOMS } = await import('../public/js/tester-lab.js?v=d7b07149');
const { enterTesterLab, enterWeirdRoom, leaveTesterLab, returnFromWeirdRoom, testerLabFeature } = await import('../public/js/features/tester-lab-feature.js?v=e982887f');
const { HALL_STREET_JOBS } = await import('../public/js/group-hall-street.js?v=22ed396c');
const { hallRoomTsid } = await import('../public/js/group-hall-social.js?v=9eb3f823');
const { libraryTsid } = await import('../public/js/group-hall-library.js?v=218f2bf6');
const { hallRoomTsid: machineRoomTsid } = await import('../public/js/group-hall-room.js?v=bd836a40');
const { HOME_STREET_TSID, HOME_INTERIOR_TSID, HOME_APARTMENT_TSID, HOME_TREEHOUSE_TSID } = await import('../public/js/homes.js?v=428eeafd');
const { openSitePage } = await import('../public/js/site-pages.js?v=639cc988');
const { vendorKinds } = await import('../public/js/vendor-finder.js?v=83adfdea');
const { PUBLIC_HUBS, unlistedStreet } = await import('../public/js/map-graph.js?v=f5249433');
const { PRIVATE_STREETS, isPrivateStreet } = await import('../public/js/private-streets.js?v=e0a38930');
const { populationForStreet, setStreetEcologyCatalog } = await import('../public/js/street-ecology.js?v=ae5a0d6d');
const { FINDER_TEXT } = await import('../public/js/finder.js?v=2fab4688');

const ORIGIN = { tsid: 'GLI2V0UN7RD1T2J', label: 'Groddle Meadow', hubName: 'Groddle Forest', x: 420, y: 710 };
const DOON_JOB = '697';
const DOON_HALL = HALL_STREET_JOBS[DOON_JOB];
const DASH = /[—–]/;

function makeEngine({
  streetTsid = ORIGIN.tsid,
  streetLabel = ORIGIN.label,
  hubName = ORIGIN.hubName,
  x = 123,
  y = -45,
  inScene = false,
  homeCtx = { inHome: false, room: 'street', owned: true },
  upstreamReturn = null,
  hallRoomEnterOk = true,
  hallLibraryEnterOk = true,
  homeTravelOk = true,
  apartmentOk = true,
  treehouseOk = true,
} = {}) {
  const calls = [];
  const registered = [];
  const engine = {
    mode: 'solo',
    started: true,
    streetTsid,
    street: { tsid: streetTsid, label: streetLabel, hubName },
    player: { x, y, facing: 'right', onGround: true },
    instanceHold: null,
    PIXI: globalThis.PIXI,
    entityLayer: new Display(),
    fxLayer: new Display(),
    bgLayer: new Display(),
    calls,
    registered,
    param: (k) => (k === 'qa' ? 'testerlab' : k === 'labtier' ? '5' : null),
    inScene: () => inScene && engine.streetTsid === streetTsid,
    homeContext: () => ({
      ...homeCtx,
      inHome: Boolean(homeCtx.inHome && engine.streetTsid === streetTsid),
      returnLocation: homeCtx.returnLocation || (homeCtx.inHome ? ORIGIN : null),
      wayOut: homeCtx.wayOut || ORIGIN,
    }),
    toast: () => {},
    pushActivity: () => {},
    setData: () => {},
    save: () => {},
    playSound: () => {},
    register: (t) => { registered.push(t); return t; },
    unregister: () => {},
    homeTravel: async (step) => {
      calls.push({ kind: 'homeTravel', step });
      if (!homeTravelOk) return false;
      const target = step === 'teleport-inside' ? HOME_INTERIOR_TSID : HOME_STREET_TSID;
      engine.streetTsid = target;
      engine.street = { tsid: target, label: step === 'teleport-inside' ? 'Your House' : 'Your Home Street', hubName: '' };
      testerLabFeature.onSceneEnter(engine);
      return { ok: true };
    },
    query: (name, ...args) => {
      if (name === 'placeReturnTo') {
        if (engine.streetTsid === TESTER_LAB_TSID) return testerLabFeature.placeReturnTo(engine);
        return upstreamReturn;
      }
      if (name === 'hallRoomEnter') {
        calls.push({ kind: 'hallRoomEnter', job: args[0] });
        if (!hallRoomEnterOk) return false;
        const tsid = hallRoomTsid(args[0]);
        engine.streetTsid = tsid;
        engine.street = { tsid, label: 'Doon Hall Room', hubName: DOON_HALL.hubName };
        testerLabFeature.onSceneEnter(engine);
        return true;
      }
      if (name === 'hallLibraryEnter') {
        calls.push({ kind: 'hallLibraryEnter', job: args[0] });
        if (!hallLibraryEnterOk) return false;
        const tsid = libraryTsid(args[0]);
        engine.streetTsid = tsid;
        engine.street = { tsid, label: 'Doon Hall Library', hubName: DOON_HALL.hubName };
        testerLabFeature.onSceneEnter(engine);
        return true;
      }
      if (name === 'apartmentShortcutGo') {
        calls.push({ kind: 'apartmentShortcutGo' });
        if (!apartmentOk) return false;
        engine.streetTsid = HOME_APARTMENT_TSID;
        testerLabFeature.onSceneEnter(engine);
        return true;
      }
      if (name === 'treehouseShortcutGo') {
        calls.push({ kind: 'treehouseShortcutGo' });
        if (!treehouseOk) return false;
        engine.streetTsid = HOME_TREEHOUSE_TSID;
        testerLabFeature.onSceneEnter(engine);
        return true;
      }
      return null;
    },
    enter: async (tsid, opts = {}) => {
      calls.push({ kind: 'enter', tsid, opts });
      engine.streetTsid = tsid;
      engine.street = { tsid, label: tsid === ORIGIN.tsid ? ORIGIN.label : tsid, hubName: '' };
      testerLabFeature.onStreetEnter(engine.street, engine);
      return true;
    },
  };
  return engine;
}

afterEach(() => {
  testerLabFeature._reset();
});

describe('#1443: Testers Lab directReturn to Group Hall places & Home', () => {
  it('entering Lab from Doon Group Hall street returns directly there on leaveTesterLab while placeReturnTo keeps ORIGIN', async () => {
    const engine = makeEngine({
      streetTsid: DOON_HALL.tsid,
      streetLabel: "Doon Way's Group Hall",
      hubName: DOON_HALL.hubName,
      x: -510,
      y: -120,
      upstreamReturn: ORIGIN,
    });

    assert.equal(await enterTesterLab(engine), true);
    assert.equal(engine.streetTsid, TESTER_LAB_TSID);
    assert.equal(testerLabFeature.placeReturnTo(engine)?.tsid, ORIGIN.tsid, 'placeReturnTo keeps world street');
    assert.equal(testerLabFeature.homeVisitWayOut(engine)?.tsid, ORIGIN.tsid, 'X -> B keeps world street');

    const door = engine.registered.find((t) => t.classId === 'tester_lab_door');
    assert.ok(door, 'exit door registered');
    assert.equal(door.subtitle, "Return to Doon Way's Group Hall");
    const [verb] = testerLabFeature.verbsFor(door);
    assert.equal(verb.label, "Return to Doon Way's Group Hall");
    assert.equal(verb.tooltip, "Leave the lab and return to Doon Way's Group Hall.");
    assert.doesNotMatch(verb.label, DASH);
    assert.doesNotMatch(verb.tooltip, DASH);

    assert.equal(await leaveTesterLab(engine), true);
    assert.equal(engine.streetTsid, DOON_HALL.tsid);
    const lastEnter = engine.calls.at(-1);
    assert.equal(lastEnter.kind, 'enter');
    assert.equal(lastEnter.tsid, DOON_HALL.tsid);
    assert.equal(lastEnter.opts.spawnX, -510);
    assert.equal(lastEnter.opts.spawnY, -120);
    assert.equal(testerLabFeature._state().directReturn, null);
  });

  it('entering Lab from HALLCLUB_697 returns via hallRoomEnter while placeReturnTo keeps ORIGIN', async () => {
    const engine = makeEngine({
      streetTsid: hallRoomTsid(DOON_JOB),
      streetLabel: "Doon's Hall Room",
      hubName: DOON_HALL.hubName,
      inScene: true,
      upstreamReturn: ORIGIN,
    });

    assert.equal(await enterTesterLab(engine), true);
    assert.equal(testerLabFeature.placeReturnTo(engine)?.tsid, ORIGIN.tsid);
    assert.equal(testerLabFeature._state().directReturn?.kind, 'hall_room');
    assert.equal(testerLabFeature._state().directReturn?.job, DOON_JOB);

    assert.equal(await leaveTesterLab(engine), true);
    assert.equal(engine.streetTsid, hallRoomTsid(DOON_JOB));
    assert.deepEqual(engine.calls.at(-1), { kind: 'hallRoomEnter', job: DOON_JOB });
  });

  it('entering Lab from HALLLIB_697 returns via hallLibraryEnter while placeReturnTo keeps ORIGIN', async () => {
    const engine = makeEngine({
      streetTsid: libraryTsid(DOON_JOB),
      streetLabel: "Doon's Hall Library",
      hubName: DOON_HALL.hubName,
      inScene: true,
      upstreamReturn: ORIGIN,
    });

    assert.equal(await enterTesterLab(engine), true);
    assert.equal(testerLabFeature.placeReturnTo(engine)?.tsid, ORIGIN.tsid);
    assert.equal(testerLabFeature._state().directReturn?.kind, 'hall_library');

    assert.equal(await leaveTesterLab(engine), true);
    assert.equal(engine.streetTsid, libraryTsid(DOON_JOB));
    assert.deepEqual(engine.calls.at(-1), { kind: 'hallLibraryEnter', job: DOON_JOB });
  });

  it('entering Lab from GHALLROOM00697 (Community Machine Room) returns directly to machine room while placeReturnTo keeps ORIGIN', async () => {
    const machTsid = machineRoomTsid(DOON_JOB);
    const engine = makeEngine({
      streetTsid: machTsid,
      streetLabel: 'Community Machine Room',
      hubName: DOON_HALL.hubName,
      x: 340,
      y: -150,
      upstreamReturn: ORIGIN,
    });

    assert.equal(await enterTesterLab(engine), true);
    assert.equal(testerLabFeature.placeReturnTo(engine)?.tsid, ORIGIN.tsid);
    assert.equal(await leaveTesterLab(engine), true);
    assert.equal(engine.streetTsid, machTsid);
    assert.equal(engine.calls.at(-1).opts.spawnX, 340);
    assert.equal(engine.calls.at(-1).opts.spawnY, -150);
  });

  it('entering Lab from Own Home (street, interior, apartment, treehouse) returns to that room and falls back to returnTo on failure or reload', async () => {
    for (const [room, tsid, expectedCall] of [
      ['street', HOME_STREET_TSID, { kind: 'homeTravel', step: 'teleport' }],
      ['interior', HOME_INTERIOR_TSID, { kind: 'homeTravel', step: 'teleport-inside' }],
      ['apartment', HOME_APARTMENT_TSID, { kind: 'apartmentShortcutGo' }],
      ['treehouse', HOME_TREEHOUSE_TSID, { kind: 'treehouseShortcutGo' }],
    ]) {
      testerLabFeature._reset();
      const engine = makeEngine({
        streetTsid: tsid,
        streetLabel: `Home ${room}`,
        inScene: true,
        homeCtx: { inHome: true, room, owned: true, returnLocation: ORIGIN },
      });
      assert.equal(await enterTesterLab(engine), true);
      assert.equal(testerLabFeature.placeReturnTo(engine)?.tsid, ORIGIN.tsid);
      assert.equal(await leaveTesterLab(engine), true);
      assert.deepEqual(engine.calls.at(-1), expectedCall, `home room ${room}`);
    }

    // Direct return failure falls back cleanly to returnTo (ORIGIN)
    testerLabFeature._reset();
    const failEng = makeEngine({
      streetTsid: hallRoomTsid(DOON_JOB),
      streetLabel: "Doon's Hall Room",
      inScene: true,
      upstreamReturn: ORIGIN,
      hallRoomEnterOk: false,
    });
    await enterTesterLab(failEng);
    assert.equal(await leaveTesterLab(failEng), true);
    assert.equal(failEng.streetTsid, ORIGIN.tsid);

    // Reload (save + restore) clears in-session directReturn and falls back to persisted returnTo
    testerLabFeature._reset();
    const reloadEng = makeEngine({
      streetTsid: DOON_HALL.tsid,
      streetLabel: "Doon Way's Group Hall",
      upstreamReturn: ORIGIN,
    });
    await enterTesterLab(reloadEng);
    const saved = testerLabFeature.save();
    assert.equal(saved.returnTo?.tsid, ORIGIN.tsid);
    testerLabFeature.restore(saved, reloadEng);
    assert.equal(testerLabFeature._state().directReturn, null);
    assert.equal(await leaveTesterLab(reloadEng), true);
    assert.equal(reloadEng.streetTsid, ORIGIN.tsid);
  });

  it('Weird Door round-trip preserves directReturn, while X -> B goes to world ORIGIN', async () => {
    const engine = makeEngine({
      streetTsid: hallRoomTsid(DOON_JOB),
      streetLabel: "Doon's Hall Room",
      inScene: true,
      upstreamReturn: ORIGIN,
    });
    await enterTesterLab(engine);
    await enterWeirdRoom(engine, TESTER_LAB_WEIRD_ROOMS[0].tsid);
    await returnFromWeirdRoom(engine);
    assert.equal(testerLabFeature._state().directReturn?.kind, 'hall_room');
    assert.equal(await leaveTesterLab(engine), true);
    assert.equal(engine.streetTsid, hallRoomTsid(DOON_JOB));

    // X -> B ("Back to world") returns to ORIGIN world street directly
    testerLabFeature._reset();
    const engine2 = makeEngine({
      streetTsid: DOON_HALL.tsid,
      streetLabel: "Doon Way's Group Hall",
      upstreamReturn: ORIGIN,
    });
    await enterTesterLab(engine2);
    const way = testerLabFeature.homeVisitWayOut(engine2);
    assert.equal(way?.tsid, ORIGIN.tsid);
    await way.go();
    assert.equal(engine2.streetTsid, ORIGIN.tsid);
  });
});

describe('#1446: Prevent Encyclopedia self-hijack & fix Resource Finder Get information arg', () => {
  it('openSitePage falls back to _blank + noopener when win.name === name', () => {
    const opened = [];
    const selfWin = {
      name: 'encyclopedia',
      document: { baseURI: 'https://groddleafternoon.com/' },
      location: { href: 'https://groddleafternoon.com/play/online/' },
      open: (...args) => { opened.push(args); return { tab: true }; },
    };
    const res = openSitePage('https://groddleafternoon.com/encyclopedia/streets/ix/', {
      name: 'encyclopedia',
      features: '',
      win: selfWin,
    });
    assert.deepEqual(res, { tab: true });
    assert.deepEqual(opened.at(-1), [
      'https://groddleafternoon.com/encyclopedia/streets/ix/',
      '_blank',
      'noopener',
    ]);

    // Normal tab with different window.name keeps named target
    const otherWin = { ...selfWin, name: '' };
    openSitePage('', { name: 'encyclopedia', features: '', win: otherWin });
    assert.deepEqual(opened.at(-1), ['', 'encyclopedia', '']);
  });

  it('play/index.html and play/online/index.html clear window.name === "encyclopedia" on boot', () => {
    for (const rel of ['public/play/index.html', 'public/play/online/index.html']) {
      const html = read(rel);
      const script = html.match(/<script id="phone-gate">([\s\S]*?)<\/script>/)?.[1];
      assert.ok(script, `${rel} has #phone-gate`);
      assert.match(script, /window\.name\s*===\s*'encyclopedia'/, `${rel} clears encyclopedia window.name`);

      const winEncy = {
        name: 'encyclopedia',
        navigator: { userAgent: 'Mozilla/5.0 (X11; Linux x86_64)', maxTouchPoints: 0 },
        matchMedia: () => ({ matches: true }),
        screen: { width: 1440, height: 900 },
        location: { pathname: '/play/online/', search: '', hash: '', replace: () => {} },
        history: { state: null, replaceState: () => {} },
        stop: () => {},
        localStorage: { getItem: () => null },
        sessionStorage: { getItem: () => null, removeItem: () => {}, setItem: () => {} },
      };
      vm.runInNewContext(script, { window: winEncy, document: { baseURI: 'https://groddle.localhost/' }, URL });
      assert.equal(winEncy.name, '', `${rel} cleared window.name === 'encyclopedia'`);

      const winOther = { ...winEncy, name: 'groddle-main' };
      vm.runInNewContext(script, { window: winOther, document: { baseURI: 'https://groddle.localhost/' }, URL });
      assert.equal(winOther.name, 'groddle-main', `${rel} preserved non-encyclopedia window.name`);
    }
  });

  it('finder-feature.js calls openEncyclopedia with { section: "streets", tsid, name }', () => {
    const src = read('public/js/features/finder-feature.js');
    assert.match(src, /engine\.openEncyclopedia\?\.\(\{\s*section:\s*'streets',\s*tsid:\s*row\.tsid,\s*name:\s*row\.label\s*\}\)/);
    assert.doesNotMatch(src, /openEncyclopedia\?\.\(`street:/);
  });
});

describe('#1447 & #1439: Resource Finder capped node counts, no Ready badge, honest shared footer', () => {
  const catalog = JSON.parse(read('public/assets/content/finder.json'));
  const idx = JSON.parse(read('public/assets/streets/index.json'));
  const ecology = JSON.parse(read('public/assets/content/street-ecology.json'));

  it('finder.json reports 14 Jellisac Growths on Fjarcke and matches populationForStreet().resourceNodeClasses everywhere', () => {
    setStreetEcologyCatalog(ecology);
    const jellisac = catalog.things.find((t) => t.id === 'jellisac');
    const fjarcke = jellisac.streets.find(([tsid]) => tsid === 'GTJ12E6VSFQ1V4E');
    assert.deepEqual(fjarcke, ['GTJ12E6VSFQ1V4E', 14]);

    // Check every resource node thing against populationForStreet().resourceNodeClasses
    const nodeIds = ['dirt_pile', 'dust_trap', 'peat_1', 'mortar_barnacle', 'jellisac', 'ice_knob', 'npc_firefly', 'npc_salmon', 'npc_sloth', 'paper_tree'];
    for (const id of nodeIds) {
      const thing = catalog.things.find((t) => t.id === id);
      assert.ok(thing, `thing ${id} exists`);
      for (const [tsid, count] of thing.streets) {
        const pop = populationForStreet(tsid, ecology.streets[tsid]);
        const expected = (pop.resourceNodeClasses || []).filter((c) => c === id).length;
        assert.equal(count, expected, `${id} on ${tsid} should equal resourceNodeClasses count (${expected}), got ${count}`);
      }
    }
  });

  it('does not render a misleading "Ready" badge and footer notes shared online streets without dashes', () => {
    const featSrc = read('public/js/features/finder-feature.js');
    assert.doesNotMatch(featSrc, /rf-harvest-badge is-ready/);
    assert.doesNotMatch(featSrc, /FINDER_TEXT\.readyTag/);
    assert.equal('readyTag' in FINDER_TEXT, false);
    const footer = FINDER_TEXT.footer('Otterlane');
    assert.equal(footer, "Nearest first, on foot from Otterlane. Counts are each street's total; online streets are shared.");
    assert.doesNotMatch(footer, DASH);
  });
});

describe('#1455: Exclude Bag Vendor, Gentle Island (hub 129), private streets, and unlisted streets', () => {
  const catalog = JSON.parse(read('public/assets/content/finder.json'));
  const idx = JSON.parse(read('public/assets/streets/index.json'));
  const ecology = JSON.parse(read('public/assets/content/street-ecology.json'));

  it('vendorKinds() excludes Bag Vendor, hub 129, PRIVATE_STREETS, and unlistedStreet', () => {
    const kinds = vendorKinds(ecology, idx);
    assert.equal(kinds.some((k) => k.key === 'bags'), false, 'vendorKinds excludes bags');
    for (const k of kinds) {
      for (const tsid of k.streets) {
        const meta = idx.streets[tsid];
        const hubId = String(meta?.hubId || '');
        assert.ok(PUBLIC_HUBS.has(hubId), `vendorKinds ${k.key}:${tsid} hub ${hubId} must be public`);
        assert.notEqual(hubId, '129', `vendorKinds ${k.key}:${tsid} must not be Gentle Island`);
        assert.equal(PRIVATE_STREETS.has(tsid), false, `vendorKinds ${k.key}:${tsid} must not be private`);
        assert.equal(isPrivateStreet(tsid), false);
        assert.equal(unlistedStreet(tsid, hubId), false, `vendorKinds ${k.key}:${tsid} must not be unlisted`);
      }
    }
  });

  it('finder.json excludes vendor_bags, hub 129 (Gentle Island), PRIVATE_STREETS, and unlistedStreet', () => {
    assert.equal(catalog.things.some((t) => t.id === 'vendor_bags'), false, 'finder.json excludes vendor_bags');
    for (const th of catalog.things) {
      for (const [tsid] of th.streets) {
        const meta = idx.streets[tsid];
        const hubId = String(meta?.hubId || '');
        assert.ok(PUBLIC_HUBS.has(hubId), `finder.json ${th.id}:${tsid} hub ${hubId} must be public`);
        assert.notEqual(hubId, '129', `finder.json ${th.id}:${tsid} must not be Gentle Island`);
        assert.equal(isPrivateStreet(tsid), false, `finder.json ${th.id}:${tsid} must not be private`);
        assert.equal(unlistedStreet(tsid, hubId), false, `finder.json ${th.id}:${tsid} must not be unlisted`);
      }
    }
  });
});
