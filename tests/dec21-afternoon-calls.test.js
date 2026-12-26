/**
 * Round 27 afternoon call fixes (Austin 2026-12-21):
 * - #1691: Treehouse & Apartment 'Return to Ur' shortcut + origin preservation
 * - I582 / owe#206: Turn off AI stand-in mourning in multiplayer when others are online
 *
 * Run: node --test tests/dec21-afternoon-calls.test.js
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  abodeReturnStillValid,
  cleanAbodeOriginSpot,
  snapshotAbodeOrigin,
} from '../public/js/abode-return.js?v=a1236db2';
import { HOME_APARTMENT_TSID, HOME_TREEHOUSE_TSID } from '../public/js/homes.js?v=42f864ac';
import {
  treehouseFeature,
  resetTreehouseForTests,
  _treehouseStreetForTests,
} from '../public/js/features/treehouse-feature.js?v=5401a3ce';
import { quarterFeature, _resetQuarter } from '../public/js/features/quarter-feature.js?v=5efac96c';
import {
  companionMourningAllowed,
} from '../public/js/hell-tickets.js?v=194d4706';
import { hellTicketsFeature } from '../public/js/features/hell-tickets-feature.js?v=90ae0ff6';
import { hellFeature } from '../public/js/features/hell-feature.js?v=f69bdda9';
import { HELL_LOCATION, createHellState, croak } from '../public/js/hell.js?v=28a3c81f';
import { createQuestState } from '../public/js/quests.js?v=cf81edba';
import { clearStreetCache, clearStreetIndex } from '../public/js/street-loader.js?v=d2ec8002';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUB = join(ROOT, 'public');
const readPub = (rel) => readFileSync(join(PUB, rel), 'utf8');
const TREE_BLOCK = 'GTRFL1100BLOCK1';
const APT_BLOCK = 'GDOBRNDMU2V2Q34';
const UR_STREET = 'GLI32HBOUTD1GQV';
const HELL_ONE = HELL_LOCATION.tsid;

describe('#1691 abode-return pure rules', () => {
  it('cleans valid Ur streets and rejects internal home/lab/apartment spots', () => {
    assert.deepEqual(
      cleanAbodeOriginSpot({ tsid: UR_STREET, label: 'Marylpole Mount', hubName: 'Groddle Meadow', x: 123.6, y: -40.2 }),
      { tsid: UR_STREET, label: 'Marylpole Mount', hubName: 'Groddle Meadow', x: 124, y: -40 }
    );
    assert.equal(cleanAbodeOriginSpot({ tsid: 'RH_HOME_EXT', label: 'Home' }), null);
    assert.equal(cleanAbodeOriginSpot({ tsid: HOME_TREEHOUSE_TSID, label: 'Treehouse' }), null);
    assert.equal(cleanAbodeOriginSpot({ tsid: 'GIFTESTERSLAB01', label: 'Lab' }), null);
    assert.equal(cleanAbodeOriginSpot({ tsid: APT_BLOCK, apartment: { street: APT_BLOCK, lot: 240 } }), null);
  });

  it('snapshots Ur street, preserves upstream placeReturnTo/home origin, and skips self-block', () => {
    const urEngine = {
      streetTsid: UR_STREET,
      street: { tsid: UR_STREET, label: 'Marylpole Mount', hubName: 'Groddle Meadow' },
      player: { x: 400, y: 100 },
      homeContext: () => ({ inHome: false }),
      query: () => null,
    };
    assert.deepEqual(
      snapshotAbodeOrigin(urEngine, { targetBlock: TREE_BLOCK }),
      { tsid: UR_STREET, label: 'Marylpole Mount', hubName: 'Groddle Meadow', x: 400, y: 100 }
    );

    // Hopping from Home preserves home's Ur returnLocation
    const homeEngine = {
      streetTsid: 'RH_HOME_EXT',
      street: { tsid: 'RH_HOME_EXT', label: 'Your Home Street' },
      homeContext: () => ({
        inHome: true,
        returnLocation: { tsid: UR_STREET, label: 'Marylpole Mount', hubName: 'Groddle Meadow', x: 250, y: 80 },
      }),
      query: () => null,
    };
    assert.equal(snapshotAbodeOrigin(homeEngine, { targetBlock: TREE_BLOCK })?.tsid, UR_STREET);

    // Hopping from a Group Hall / Lab / another shortcutted abode preserves placeReturnTo
    const hallEngine = {
      streetTsid: 'LHVQ8RJ4P0T2CNI',
      homeContext: () => ({ inHome: false }),
      query: (k) => (k === 'placeReturnTo' ? { tsid: UR_STREET, label: 'Marylpole Mount', hubName: 'Groddle Meadow', x: 10, y: 20 } : null),
    };
    assert.equal(snapshotAbodeOrigin(hallEngine, { targetBlock: TREE_BLOCK })?.tsid, UR_STREET);

    // Already standing on target block without a shortcut: does not save targetBlock as origin
    const onBlockEngine = {
      streetTsid: TREE_BLOCK,
      street: { tsid: TREE_BLOCK, label: 'Doon Way Treehouses' },
      homeContext: () => ({ inHome: false }),
      query: () => null,
    };
    assert.equal(snapshotAbodeOrigin(onBlockEngine, { targetBlock: TREE_BLOCK }), null);
  });

  it('abodeReturnStillValid stays true on target block and inside interior, false elsewhere', () => {
    const saved = { block: TREE_BLOCK, tsid: UR_STREET, label: 'Marylpole Mount', hubName: 'Groddle Meadow', x: 100, y: 200 };
    assert.equal(abodeReturnStillValid(saved, TREE_BLOCK, { interiorTsid: HOME_TREEHOUSE_TSID }), true);
    assert.equal(abodeReturnStillValid(saved, HOME_TREEHOUSE_TSID, { interiorTsid: HOME_TREEHOUSE_TSID }), true);
    assert.equal(abodeReturnStillValid(saved, 'RH_HOME_EXT', { interiorTsid: HOME_TREEHOUSE_TSID }), false);
    assert.equal(abodeReturnStillValid(saved, 'GLI32G3NUTD100I', { interiorTsid: HOME_TREEHOUSE_TSID }), false);
  });
});

describe('#1691 treehouse and apartment shortcut return lifecycle', () => {
  beforeEach(() => {
    resetTreehouseForTests();
    _resetQuarter();
  });

  it('treehouseShortcutGo saves Ur origin across porch -> interior, exposes Return to Ur + placeReturnTo, clears on leaving', async () => {
    const treeStreet = JSON.parse(readPub(`assets/streets/${TREE_BLOCK}.json`));
    _treehouseStreetForTests(treeStreet);
    const trips = [];
    const engine = {
      mode: 'solo',
      streetTsid: UR_STREET,
      street: { tsid: UR_STREET, label: 'Marylpole Mount', hubName: 'Groddle Meadow' },
      player: { x: 310, y: 120 },
      homeContext: () => ({ owned: true, inHome: false }),
      homeTripBlock: () => null,
      setData() {},
      param: () => null,
      toast() {},
      pushActivity() {},
      query: () => null,
      enter: async (tsid, opts) => {
        trips.push([tsid, opts]);
        engine.streetTsid = tsid;
        engine.street = { tsid, label: tsid };
        return true;
      },
    };
    treehouseFeature.restore({ v: 1, held: { street: TREE_BLOCK, lot: 1125, style: 'gf02' } }, engine);
    assert.equal(treehouseFeature.treehouseShortcutGo(engine), true);
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(trips[0][0], TREE_BLOCK);

    // On the porch: placeReturnTo and abodeReturnWay both point back to Marylpole Mount
    treehouseFeature.onStreetEnter({ tsid: TREE_BLOCK }, engine);
    assert.equal(treehouseFeature.placeReturnTo(engine)?.tsid, UR_STREET);
    assert.equal(treehouseFeature.abodeReturnWay(engine)?.label, 'Marylpole Mount');
    assert.equal(treehouseFeature.homeVisitWayOut(engine)?.tsid, UR_STREET);

    // Walk inside the treehouse: still remembers Marylpole Mount
    engine.streetTsid = HOME_TREEHOUSE_TSID;
    engine.street = { tsid: HOME_TREEHOUSE_TSID, label: 'Your Treehouse' };
    treehouseFeature.onStreetEnter({ tsid: HOME_TREEHOUSE_TSID }, engine);
    assert.equal(treehouseFeature.placeReturnTo(engine)?.tsid, UR_STREET);
    const way = treehouseFeature.abodeReturnWay(engine);
    assert.equal(way?.tsid, UR_STREET);

    // Clicking Return to Ur teleports straight back to Marylpole Mount and clears saved return
    assert.equal(await way.go(), true);
    assert.equal(trips.at(-1)[0], UR_STREET);
    assert.equal(trips.at(-1)[1].spawnX, 310);
    assert.equal(trips.at(-1)[1].spawnY, 120);
    assert.equal(treehouseFeature.placeReturnTo(engine), null);
  });

  it('walking into treehouse without using shortcut has no abodeReturnWay or placeReturnTo', () => {
    const engine = {
      mode: 'solo',
      streetTsid: HOME_TREEHOUSE_TSID,
      street: { tsid: HOME_TREEHOUSE_TSID, label: 'Your Treehouse' },
      homeContext: () => ({ owned: true, inHome: true, place: 'treehouse' }),
    };
    assert.equal(treehouseFeature.placeReturnTo(engine), null);
    assert.equal(treehouseFeature.abodeReturnWay(engine), null);
    assert.equal(treehouseFeature.homeVisitWayOut(engine), null);
  });

  it('apartmentShortcutGo saves Ur origin across floor -> interior, clears when walking away', async () => {
    const savedFetch = globalThis.fetch;
    clearStreetIndex();
    clearStreetCache();
    globalThis.fetch = async (url) => {
      const file = join(PUB, String(url).replace(/^\/+/, '').replace(/\?.*$/, ''));
      const text = readFileSync(file, 'utf8');
      return { ok: true, status: 200, json: async () => JSON.parse(text) };
    };
    try {
      const trips = [];
      const engine = {
        mode: 'solo',
        streetTsid: UR_STREET,
        street: { tsid: UR_STREET, label: 'Marylpole Mount', hubName: 'Groddle Meadow' },
        player: { x: 510, y: 95 },
        homeContext: () => ({ owned: true, inHome: false }),
        homeTripBlock: () => null,
        setData() {},
        param: () => null,
        save() {},
        toast() {},
        pushActivity() {},
        homeShortcutsChanged() {},
        query: () => null,
        enter: async (tsid, opts) => {
          trips.push([tsid, opts]);
          engine.streetTsid = tsid;
          engine.street = { tsid, label: tsid };
          return true;
        },
      };
      quarterFeature.restore({ apartment: { street: APT_BLOCK, lot: 240, paid: 1500 } }, engine);
      assert.equal(quarterFeature.apartmentShortcutGo(engine), true);
      await new Promise((r) => setTimeout(r, 30));
      assert.equal(trips[0][0], APT_BLOCK);

      // Inside apartment: remembers Ur origin
      engine.streetTsid = HOME_APARTMENT_TSID;
      engine.street = { tsid: HOME_APARTMENT_TSID, label: '240 Gregarious Towers' };
      quarterFeature.onStreetEnter({ tsid: HOME_APARTMENT_TSID }, engine);
      assert.equal(quarterFeature.placeReturnTo(engine)?.tsid, UR_STREET);
      assert.equal(quarterFeature.abodeReturnWay(engine)?.label, 'Marylpole Mount');

      // Walking off to another street clears it
      engine.streetTsid = 'GLI32G3NUTD100I';
      quarterFeature.onStreetEnter({ tsid: 'GLI32G3NUTD100I' }, engine);
      assert.equal(quarterFeature.placeReturnTo(engine), null);
      assert.equal(quarterFeature.abodeReturnWay(engine), null);
    } finally {
      globalThis.fetch = savedFetch;
      clearStreetIndex();
      clearStreetCache();
    }
  });

  it('game.js wires abodeReturnWay in Map Shortcuts and preserves placeReturnTo when leaving apartment for home', () => {
    const game = readPub('game.js');
    assert.match(game, /const shortcutWay = !atHome \? features\.query\('abodeReturnWay', engine\) : null;/);
    assert.match(game, /backBtn\.textContent = 'Return to Ur';/);
    assert.match(game, /if \(homePlaceHere\(\) === 'apartment' && !placeBack\?\.tsid\) return teleportHomeFromApartment\(\{ room, onTrip \}\);/);
  });
});

describe('I582: AI stand-in mourning suppressed in multiplayer when others are online', () => {
  it('pure policy: solo/empty-server/QA allow; others online suppress; online pending presence waits', () => {
    assert.equal(companionMourningAllowed({ mode: 'solo', othersOnline: 5 }), 'allow');
    assert.equal(companionMourningAllowed({ mode: 'multiplayer', force: true, othersOnline: 10 }), 'allow');
    assert.equal(companionMourningAllowed({ mode: 'multiplayer', othersOnline: 0, clientState: 'online' }), 'allow');
    assert.equal(companionMourningAllowed({ mode: 'multiplayer', othersOnline: 1, clientState: 'online' }), 'suppress');
    assert.equal(companionMourningAllowed({ mode: 'multiplayer', othersOnline: 0, streetOthers: 1, clientState: 'online' }), 'suppress');
    assert.equal(companionMourningAllowed({ mode: 'multiplayer', othersOnline: null, clientState: 'online' }), 'wait');
    assert.equal(companionMourningAllowed({ mode: 'multiplayer', othersOnline: null, clientState: 'offline' }), 'wait');
    assert.equal(companionMourningAllowed({ mode: 'multiplayer', othersOnline: 0, clientState: 'offline' }), 'wait');
  });

  function mpEngine({ presenceCount = 2, players = [], clientState = 'online' } = {}) {
    const state = { presenceCount, players, clientState };
    const client = {
      get state() { return state.clientState; },
      me: { id: 7, name: 'Ada' },
      get players() { return state.players; },
    };
    const log = { offers: [], prompts: [], toasts: [], activity: [] };
    const engine = {
      started: true,
      mode: 'multiplayer',
      pc: { level: 5, energy: 0, energyMax: 100, mood: 0, moodMax: 100 },
      inv: {},
      questState: createQuestState(),
      streetTsid: HELL_ONE,
      street: { tsid: HELL_ONE, hubId: '40', label: 'Hell One' },
      player: { x: 300, y: 500 },
      data: {},
      log,
      _mp: state,
      param: () => null,
      setData(k, v) { engine.data[k] = v; },
      busy: () => false,
      questDialogueOpen: () => false,
      playSound() {},
      save() {},
      refreshPack() {},
      toast: (t) => log.toasts.push(t),
      pushActivity: (t) => log.activity.push(t),
      prompt: (p) => log.prompts.push(p),
      offerQuestDialogue: (o) => log.offers.push(o),
      query: (name) => (name === 'realtimeClient' ? client : name === 'presenceCount' ? state.presenceCount : null),
    };
    return engine;
  }

  beforeEach(() => {
    hellTicketsFeature._reset();
    hellTicketsFeature.restore({});
    hellFeature.restore({});
  });

  it('does not schedule or fire stand-in mourning when others are online, but still delivers real remote mourning', () => {
    const now = Date.now();
    const engine = mpEngine({ presenceCount: 3 });
    hellTicketsFeature.init(engine);
    hellFeature.restore(croak(createHellState(), { streetTsid: UR_STREET, x: 100, y: 200, now }).state);
    hellTicketsFeature.onStreetEnter(engine.street, engine);

    // Advance well past the 20-50s window: no stand-in visit planned or fired
    hellTicketsFeature.onTick(16, now + 5000, engine);
    assert.equal(hellTicketsFeature._state().visit, null);
    hellTicketsFeature.onTick(16, now + 120_000, engine);
    assert.equal(hellTicketsFeature._state().visit, null);
    assert.equal(engine.log.offers.length, 0);

    // Real player mourns online: remoteRecognition lands immediately!
    const ok = hellTicketsFeature.remoteRecognition(engine, {
      type: 'mourn',
      recognizer: 'Bunny',
      croak: hellFeature._state().visitId,
    });
    assert.equal(ok, true);
    hellTicketsFeature.onTick(16, now + 125_000, engine);
    assert.equal(engine.log.offers.length, 1);
    assert.match(engine.log.offers[0].beats[0].text, /Bunny/);
  });

  it('allows stand-in mourning when the multiplayer server is empty (0 others online), and cancels it if someone joins', () => {
    const now = Date.now();
    const engine = mpEngine({ presenceCount: 0 });
    hellTicketsFeature.init(engine);
    hellFeature.restore(croak(createHellState(), { streetTsid: UR_STREET, x: 100, y: 200, now }).state);
    hellTicketsFeature.onStreetEnter(engine.street, engine);

    // Empty server: stand-in visit IS planned (100% before Beelzebooze)
    hellTicketsFeature.onTick(16, now + 3000, engine);
    assert.ok(hellTicketsFeature._state().visit, 'planned when server is empty');
    assert.ok(!hellTicketsFeature._state().visit.remote);

    // Another player joins before it fires: stand-in steps aside!
    engine._mp.presenceCount = 1;
    hellTicketsFeature.onTick(16, now + 4000, engine);
    assert.equal(hellTicketsFeature._state().visit, null, 'stand-in cancelled when another player joined');

    // Everyone logs off again while still dead: stand-in re-arms and eventually fires
    engine._mp.presenceCount = 0;
    hellTicketsFeature.onTick(16, now + 5000, engine);
    const v = hellTicketsFeature._state().visit;
    assert.ok(v, 'stand-in re-arms once alone again');
    hellTicketsFeature.onTick(16, v.at + 100, engine);
    assert.equal(engine.log.offers.length, 1);
  });
});
