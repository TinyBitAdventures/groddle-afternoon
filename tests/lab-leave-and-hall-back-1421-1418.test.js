/**
 * #1421 & #1418:
 * - #1421: Testers' Lab `Leave lab` WebKit click-drop fix (diff-guarded renderHud in tester-lab-feature
 *   and quest-instances-feature), `#tester-lab-hud` inset centering between `--inset-l` and `--inset-r`,
 *   free exit from Lab via teleports / `/home` / `/house` / `/tower` / `/apartment` / `/treehouse` / `/hall`
 *   / Map House shortcut / `X -> B` (`homeVisitWayOut`), clean hold release, and preserving saved origin
 *   in `homeTripSource` rather than storing `GIFTESTERSLAB01`.
 * - #1418: Group Hall `goHall` snapshots origin street into `hallReturnTo` (preserving upstream origin
 *   from Home / Lab / another Hall, never storing hall/library/Lab/home TSIDs), keeps it across all 4
 *   places of the hall (`HALLCLUB_`, `HALLLIB_`, hall street, machine room), clears only after leaving
 *   all places of the hall, exposes `homeVisitWayOut` for `X -> B` ("Back to world") while keeping the
 *   physical left Exit Door going to `hall.lot`, and returns `hallReturnTo` from `homeReturnTo` /
 *   `placeReturnTo` for Hall -> Home -> Back to world.
 *
 * Run: node --test tests/lab-leave-and-hall-back-1421-1418.test.js
 */
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');

class TrackedEl extends FakeEl {
  constructor(tag) {
    super(tag);
    this._writes = { textContent: 0, title: 0, hidden: 0, datasetSet: 0, datasetDelete: 0 };
    this._text = '';
    this._title = '';
    this._hidden = false;
    const rawDataset = {};
    this.dataset = new Proxy(rawDataset, {
      set: (target, prop, value) => {
        this._writes.datasetSet += 1;
        target[prop] = String(value);
        return true;
      },
      deleteProperty: (target, prop) => {
        this._writes.datasetDelete += 1;
        delete target[prop];
        return true;
      },
    });
  }
  get textContent() { return this._text ?? ''; }
  set textContent(v) { if (this._writes) this._writes.textContent += 1; this._text = String(v ?? ''); }
  get title() { return this._title ?? ''; }
  set title(v) { if (this._writes) this._writes.title += 1; this._title = String(v ?? ''); }
  get hidden() { return Boolean(this._hidden); }
  set hidden(v) { if (this._writes) this._writes.hidden += 1; this._hidden = Boolean(v); }
  get isConnected() { return true; }
  click() {
    for (const fn of this.listeners.click || []) fn({ target: this, preventDefault() {}, stopPropagation() {} });
  }
  resetWriteCounts() {
    this._writes = { textContent: 0, title: 0, hidden: 0, datasetSet: 0, datasetDelete: 0 };
  }
}

const byId = new Map();
const head = new TrackedEl('head');
const body = new TrackedEl('body');
const gameRoot = new TrackedEl('div');
gameRoot.id = 'game-root';
const hogHud = new TrackedEl('section');
hogHud.id = 'hog-haul-hud';
gameRoot.appendChild(hogHud);
byId.set('game-root', gameRoot);
byId.set('hog-haul-hud', hogHud);

globalThis.document = {
  baseURI: 'https://groddle.localhost/',
  head,
  body,
  createElement: (tag) => {
    const node = new TrackedEl(tag);
    const origAppend = node.append.bind(node);
    node.append = (...kids) => {
      for (const k of kids) {
        if (k && typeof k === 'object' && k.id) byId.set(k.id, k);
      }
      return origAppend(...kids);
    };
    return node;
  },
  createTextNode: (t) => ({ text: t }),
  getElementById: (id) => {
    if (byId.has(id)) return byId.get(id);
    for (const rootEl of [head, body, gameRoot]) {
      const found = findById(rootEl, id);
      if (found) return found;
    }
    return null;
  },
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: () => {},
  removeEventListener: () => {},
};
function findById(node, id) {
  if (!node) return null;
  if (node.id === id) return node;
  for (const c of node.children || []) {
    const hit = findById(c, id);
    if (hit) return hit;
  }
  return null;
}
function findButton(node, predicate) {
  if (!node) return null;
  if (predicate(node)) return node;
  for (const c of node.children || []) {
    const hit = findButton(c, predicate);
    if (hit) return hit;
  }
  return null;
}

class FakeTexture extends Display {
  constructor(opts = {}) {
    super();
    this.source = opts.source;
  }
}
FakeTexture.EMPTY = new Display();
FakeTexture.from = (src) => new FakeTexture({ source: src });
globalThis.PIXI = new Proxy(
  { Container: Display, Graphics: Display, Sprite: Display, Text: Display, TilingSprite: Display, ImageSource: Display, Texture: FakeTexture },
  { get: (t, k) => (k in t ? t[k] : fakePixi[k]) },
);
globalThis.Image ??= class { set src(_) {} };

const {
  TESTER_LAB_LABEL,
  TESTER_LAB_TEXT,
  TESTER_LAB_TSID,
  TESTER_LAB_WEIRD_ROOMS,
} = await import('../public/js/tester-lab.js?v=afa6dc08');
const {
  enterTesterLab,
  enterWeirdRoom,
  leaveTesterLab,
  testerLabFeature,
} = await import('../public/js/features/tester-lab-feature.js?v=8812650a');
const { teleportationFeature } = await import('../public/js/features/teleportation-feature.js?v=8a066212');
const { SLASH_TEXT, slashPlan } = await import('../public/js/slash-commands.js?v=1c51f55a');
const { runSlashCommand, slashCommandsFeature, slashContext } = await import('../public/js/features/slash-commands-feature.js?v=97b7e46c');
const { HALL_STREET_JOBS } = await import('../public/js/group-hall-street.js?v=22ed396c');
const { hallRoomTsid } = await import('../public/js/group-hall-social.js?v=2a280eb1');
const { hallRoomTsid: machineRoomTsid } = await import('../public/js/group-hall-room.js?v=bd836a40');
const { libraryTsid } = await import('../public/js/group-hall-library.js?v=688cbc3d');
const { setHallFeatures } = await import('../public/js/group-hall-lot.js?v=69600f67');
const { HOME_STREET_TSID } = await import('../public/js/homes.js?v=428eeafd');
const {
  groupHallSocialFeature,
  hallSocialState,
  resetHallSocial,
} = await import('../public/js/features/group-hall-social-feature.js?v=c6077b58');
const {
  enterHall,
  groupHallStreetFeature,
  resetGroupHallStreet,
} = await import('../public/js/features/group-hall-street-feature.js?v=6aa4f82b');

const ORIGIN = { tsid: 'GLI2V0UN7RD1T2J', label: 'Groddle Meadow', hubName: 'Groddle Forest', x: 420, y: 710 };
const WEIRD_TSID = TESTER_LAB_WEIRD_ROOMS[0].tsid;

function makeLabEngine(overrides = {}) {
  const entered = [];
  const toasts = [];
  const log = [];
  const engine = {
    mode: 'solo',
    started: true,
    streetTsid: ORIGIN.tsid,
    street: { tsid: ORIGIN.tsid, label: ORIGIN.label, hubName: ORIGIN.hubName },
    player: { x: ORIGIN.x, y: ORIGIN.y, facing: 'right', onGround: true },
    pc: { energy: 100, max_energy: 100 },
    inv: {},
    learnedSkills: ['teleportation_1', 'teleportation_2', 'teleportation_3', 'teleportation_4'],
    instanceHold: null,
    PIXI: globalThis.PIXI,
    entityLayer: new Display(),
    fxLayer: new Display(),
    bgLayer: new Display(),
    entered,
    toasts,
    log,
    param: (k) => (k === 'qa' ? 'testerlab' : k === 'labtier' ? '5' : null),
    inScene: () => false,
    sceneLeavesFree: () => false,
    transientInstance: () => Boolean(engine.instanceHold) || engine.inScene(),
    homeTripBlock: () => null,
    questInstanceHere: () => false,
    homeContext: () => ({ inHome: false, room: 'street', owned: true }),
    whoIsHere: () => ['Ur'],
    acting: () => false,
    visitedStreets: () => [ORIGIN.tsid, 'GCR10K3667L18G1'],
    toast: (m) => toasts.push(m),
    pushActivity: (m) => log.push(m),
    setData: () => {},
    save: () => {},
    playSound: () => {},
    playHit: () => {},
    updateHud: () => {},
    closeMap: () => {},
    register: (t) => t,
    unregister: () => {},
    travelGate: (tsid, meta) => testerLabFeature.travelGate(tsid, engine, meta) || { ok: true },
    query: (name, ...args) => {
      if (name === 'placeHoldLeavesFree') return testerLabFeature.placeHoldLeavesFree(engine);
      if (name === 'placeReturnTo') return testerLabFeature.placeReturnTo(engine) || groupHallSocialFeature.placeReturnTo(engine);
      if (name === 'homeVisitWayOut') return testerLabFeature.homeVisitWayOut(engine) || groupHallSocialFeature.homeVisitWayOut(engine);
      if (name === 'apartmentShortcut') return { street: 'GCR_APT' };
      if (name === 'treehouseShortcut') return { street: 'GCR_TREE' };
      if (name === 'apartmentShortcutGo') { entered.push('APARTMENT_GO'); return true; }
      if (name === 'treehouseShortcutGo') { entered.push('TREEHOUSE_GO'); return true; }
      if (name === 'hallGo') { entered.push('HALL_GO'); return true; }
      return null;
    },
    homeTravel: async (step) => { entered.push(`HOME:${step}`); return { ok: true }; },
    enter: async (tsid, opts = {}) => {
      entered.push({ tsid, opts });
      engine.streetTsid = tsid;
      engine.street = { tsid, label: tsid === ORIGIN.tsid ? ORIGIN.label : tsid, hubName: tsid === ORIGIN.tsid ? ORIGIN.hubName : '' };
      testerLabFeature.onStreetEnter(engine.street, engine);
      return true;
    },
    ...overrides,
  };
  return engine;
}

afterEach(() => {
  testerLabFeature._reset();
  slashCommandsFeature._reset();
  resetHallSocial();
  resetGroupHallStreet();
});

describe('#1421: Testers Lab WebKit click-drop fix & HUD inset layout', () => {
  it('renderHud diff-guards every DOM write so 60fps onTick performs zero textContent/title/dataset writes on steady frames', async () => {
    const engine = makeLabEngine();
    await enterTesterLab(engine);
    assert.equal(engine.streetTsid, TESTER_LAB_TSID);
    const bar = document.getElementById('tester-lab-hud');
    assert.ok(bar, '#tester-lab-hud mounted');
    const leaveBtn = findButton(bar, (n) => n.tagName === 'BUTTON' && n.textContent === TESTER_LAB_TEXT.leave);
    const titleSpan = findButton(bar, (n) => n.tagName === 'SPAN' && n.textContent === TESTER_LAB_LABEL);
    const tierBadge = findButton(bar, (n) => n.className === 'tlab-tier-pill');
    assert.ok(leaveBtn && titleSpan && tierBadge, 'HUD elements built');

    // Run one warm-up tick, then reset write counters and simulate 15 frames at 60fps.
    testerLabFeature.onTick(16, 10_000, engine);
    for (const el of [bar, leaveBtn, titleSpan, tierBadge]) el.resetWriteCounts();
    for (let i = 1; i <= 15; i += 1) {
      testerLabFeature.onTick(16, 10_000 + i * 16, engine);
    }
    assert.equal(leaveBtn._writes.textContent, 0, 'leaveBtn.textContent untouched across 15 steady frames');
    assert.equal(leaveBtn._writes.title, 0, 'leaveBtn.title untouched across 15 steady frames');
    assert.equal(leaveBtn._writes.datasetSet, 0, 'leaveBtn.dataset not written on steady frames');
    assert.equal(leaveBtn._writes.datasetDelete, 0, 'leaveBtn.dataset not deleted on steady frames');
    assert.equal(titleSpan._writes.textContent, 0, 'title.textContent untouched across 15 steady frames');
    assert.equal(tierBadge._writes.textContent, 0, 'tierBadge.textContent untouched across 15 steady frames');
    assert.equal(bar._writes.hidden, 0, 'bar.hidden untouched across 15 steady frames');

    // Clicking Leave lab works and returns to ORIGIN.
    leaveBtn.click();
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(engine.streetTsid, ORIGIN.tsid);
    assert.equal(engine.instanceHold, null);
  });

  it('Weird Door room updates Leave button once and does zero steady-state writes on subsequent ticks', async () => {
    const engine = makeLabEngine();
    await enterTesterLab(engine);
    await enterWeirdRoom(engine, WEIRD_TSID);
    const bar = document.getElementById('tester-lab-hud');
    const leaveBtn = findButton(bar, (n) => n.tagName === 'BUTTON' && n.dataset.tlabReturnLab === '1');
    assert.ok(leaveBtn, 'Leave button switched to Return to Lab');
    assert.equal(leaveBtn.textContent, TESTER_LAB_TEXT.returnToLab);

    leaveBtn.resetWriteCounts();
    for (let i = 1; i <= 10; i += 1) {
      testerLabFeature.onTick(16, 20_000 + i * 16, engine);
    }
    assert.equal(leaveBtn._writes.textContent, 0);
    assert.equal(leaveBtn._writes.title, 0);
    assert.equal(leaveBtn._writes.datasetSet, 0);
  });

  it('quest-instances-feature renderHud diff-guards hud.leave.textContent and sibling text/attribute writes', () => {
    const src = readFileSync(join(root, 'public/js/features/quest-instances-feature.js'), 'utf8');
    const fn = src.slice(src.indexOf('function renderHud('), src.indexOf('function publish('));
    assert.match(fn, /if \(hud\.leave\.textContent !== leave\.label\) hud\.leave\.textContent = leave\.label;/);
    assert.match(fn, /if \(hud\.leave\.hidden !== leave\.hidden\) hud\.leave\.hidden = leave\.hidden;/);
    assert.match(fn, /if \(hud\.title\.textContent !== titleText\) hud\.title\.textContent = titleText;/);
    assert.match(fn, /if \(hud\.stage\.textContent !== stageText\) hud\.stage\.textContent = stageText;/);
    assert.match(fn, /if \(hud\.timer\.textContent !== timerText\) hud\.timer\.textContent = timerText;/);
    assert.match(fn, /if \(hud\.objective\.textContent !== objText\) hud\.objective\.textContent = objText;/);
  });

  it('public/style.css centers #tester-lab-hud between --inset-l and --inset-r and allows wrapping on narrow viewports', () => {
    const css = readFileSync(join(root, 'public/style.css'), 'utf8');
    const at = css.indexOf('#game-root #tester-lab-hud');
    assert.ok(at >= 0, '#game-root #tester-lab-hud rule present in style.css');
    const rule = css.slice(at, css.indexOf('}', at) + 1);
    assert.match(rule, /left:\s*calc\(50%\s*\+\s*\(var\(--inset-l,\s*0px\)\s*-\s*var\(--inset-r,\s*0px\)\)\s*\/\s*2\);/);
    assert.match(rule, /max-width:\s*calc\(100%\s*-\s*var\(--inset-l,\s*0px\)\s*-\s*var\(--inset-r,\s*0px\)\s*-\s*24px\);/);
    assert.match(rule, /flex-wrap:\s*wrap;/);
  });
});

describe('#1421: Free exit from Testers Lab (teleports, slash commands, X -> B, homeTripSource)', () => {
  it('travelGate exempts teleport, home, and race while keeping ordinary map routes gated', async () => {
    const engine = makeLabEngine();
    await enterTesterLab(engine);
    assert.equal(engine.instanceHold, 'tester_lab');
    assert.equal(testerLabFeature.travelGate('GCR10K3667L18G1', engine, { via: 'teleport' }), null);
    assert.equal(testerLabFeature.travelGate('RH_HOME_EXT', engine, { via: 'home' }), null);
    assert.equal(testerLabFeature.travelGate('GCR10K3667L18G1', engine, { via: 'race' }), null);
    assert.equal(testerLabFeature.travelGate('GCR10K3667L18G1', engine, { via: 'signpost' })?.ok, false);
    assert.equal(testerLabFeature.travelGate('GCR10K3667L18G1', engine)?.ok, false);
  });

  it('placeHoldLeavesFree and homeVisitWayOut (X -> B) work in Lab and Weird Door room, and clean up hold on departure', async () => {
    const engine = makeLabEngine();
    assert.equal(testerLabFeature.placeHoldLeavesFree(engine), null);
    assert.equal(testerLabFeature.homeVisitWayOut(engine), null);

    await enterTesterLab(engine);
    assert.equal(testerLabFeature.placeHoldLeavesFree(engine), true);
    const way = testerLabFeature.homeVisitWayOut(engine);
    assert.ok(way, 'X -> B enabled in Testers Lab');
    assert.equal(way.tsid, ORIGIN.tsid);
    assert.equal(way.label, ORIGIN.label);
    assert.equal(way.hubName, ORIGIN.hubName);

    // Leaving via X -> B returns to origin street and clears tester_lab hold.
    await way.go();
    assert.equal(engine.streetTsid, ORIGIN.tsid);
    assert.equal(engine.instanceHold, null);
    assert.equal(testerLabFeature.placeHoldLeavesFree(engine), null);

    // Also works from a Weird Door room.
    await enterTesterLab(engine);
    await enterWeirdRoom(engine, WEIRD_TSID);
    assert.equal(testerLabFeature.placeHoldLeavesFree(engine), true);
    const weirdWay = testerLabFeature.homeVisitWayOut(engine);
    assert.equal(weirdWay?.tsid, ORIGIN.tsid);
    await weirdWay.go();
    assert.equal(engine.streetTsid, ORIGIN.tsid);
    assert.equal(engine.instanceHold, null);
  });

  it('teleportationFeature allows Map teleport from inside Testers Lab while still blocking non-free holds', async () => {
    const engine = makeLabEngine();
    await enterTesterLab(engine);
    const check = teleportationFeature.mapTeleport('check', { tsid: 'GCR10K3667L18G1', label: 'Ix', hubId: '56', hubName: 'Ix' }, engine);
    assert.equal(check.ok, true, `expected map teleport ok from Lab, got: ${check.error}`);

    // A non-free instance hold (e.g. a minigame hold outside Lab) is still blocked by noExit.
    const blockedEng = makeLabEngine({ streetTsid: ORIGIN.tsid, instanceHold: 'crowns' });
    const blocked = teleportationFeature.mapTeleport('check', { tsid: 'GCR10K3667L18G1', label: 'Ix', hubId: '56', hubName: 'Ix' }, blockedEng);
    assert.equal(blocked.ok, false);
    assert.match(blocked.error, /own way out/);
  });

  it('/home, /house, /tower, /apartment, /treehouse, /hall and Map House button work from inside Testers Lab', async () => {
    setHallFeatures(true);
    const engine = makeLabEngine();
    await enterTesterLab(engine);
    const ctx = slashContext(engine);
    assert.equal(ctx.instance, true);
    assert.equal(ctx.placeHoldLeavesFree, true);

    assert.deepEqual(slashPlan('/home', ctx)?.travel, ['teleport']);
    assert.deepEqual(slashPlan('/house', ctx)?.travel, ['teleport-inside']);
    assert.deepEqual(slashPlan('/tower', { ...ctx, towerBuilt: true })?.travel, ['teleport-tower']);
    assert.equal(slashPlan('/apartment', ctx)?.apartment, true);
    assert.equal(slashPlan('/treehouse', ctx)?.treehouse, true);
    assert.equal(slashPlan('/hall', ctx)?.hall, true);

    // Run Map House shortcut (Osprey's "x t house" path) end-to-end.
    engine.entered.length = 0;
    assert.equal(runSlashCommand(engine, '/house', { typed: false }), true);
    await new Promise((r) => setTimeout(r, 0));
    assert.ok(!engine.log.includes(SLASH_TEXT.ownWayOut), `must not refuse with ownWayOut: ${engine.log.join(' | ')}`);
    assert.ok(engine.entered.includes('HOME:teleport-inside'), `expected HOME:teleport-inside, got ${JSON.stringify(engine.entered)}`);

    // And departing to a home scene cleans up the tester_lab hold cleanly.
    testerLabFeature.onSceneEnter(engine);
    assert.equal(engine.instanceHold, null);
  });

  it('homeTripSource in game.js preserves Lab returnTo via placeReturnTo rather than storing GIFTESTERSLAB01', async () => {
    const engine = makeLabEngine();
    await enterTesterLab(engine);
    const placeBack = testerLabFeature.placeReturnTo(engine);
    assert.equal(placeBack?.tsid, ORIGIN.tsid);
    assert.notEqual(placeBack?.tsid, TESTER_LAB_TSID);
    const safetyBack = testerLabFeature.homeReturnTo({ tsid: TESTER_LAB_TSID });
    assert.equal(safetyBack?.tsid, ORIGIN.tsid);

    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    const fn = game.slice(game.indexOf('function homeTripSource()'), game.indexOf('async function switchHomeRoom('));
    assert.match(fn, /features\.query\('placeReturnTo', engine\)/);
  });
});

describe('#1418: Group Hall origin tracking, X -> B Back to world, and Hall -> Home -> Back to world', () => {
  const JOB = '692';
  const HALL = HALL_STREET_JOBS[JOB];
  const JOB2 = '697';
  const HALL2 = HALL_STREET_JOBS[JOB2];

  function makeHallEngine({ startTsid = ORIGIN.tsid, startLabel = ORIGIN.label, startHub = ORIGIN.hubName, inHome = false, homeReturn = null } = {}) {
    setHallFeatures(true);
    const entered = [];
    const scenes = [];
    const toasts = [];
    const client = { state: 'online', on: () => {}, send: () => true };
    const groups = [
      { id: 101, name: 'Test Guild', role: 'admin', hall: { job: JOB } },
      { id: 102, name: 'Second Guild', role: 'member', hall: { job: JOB2 } },
    ];
    const engine = {
      mode: 'multiplayer',
      started: true,
      streetTsid: startTsid,
      street: { tsid: startTsid, label: startLabel, hubName: startHub },
      player: { x: ORIGIN.x, y: ORIGIN.y },
      sceneTsid: null,
      sceneReturnTo: null,
      PIXI: globalThis.PIXI,
      entityLayer: new Display(),
      fxLayer: new Display(),
      entered,
      scenes,
      toasts,
      inScene: () => Boolean(engine.sceneTsid && engine.streetTsid === engine.sceneTsid),
      homeTripBlock: () => null,
      homeContext: () => ({
        inHome,
        room: 'street',
        owned: true,
        returnLocation: homeReturn,
        wayOut: homeReturn || { tsid: ORIGIN.tsid, label: ORIGIN.label, hubName: ORIGIN.hubName },
      }),
      homeWayOut: () => groupHallSocialFeature.homeVisitWayOut(engine) || testerLabFeature.homeVisitWayOut(engine),
      toast: (m) => toasts.push(m),
      pushActivity: () => {},
      setData: () => {},
      save: () => {},
      playSound: () => {},
      register: (t) => t,
      unregister: () => {},
      travel: (tsid, opts) => {
        entered.push({ via: 'travel', tsid, opts });
        engine.sceneTsid = null;
        engine.sceneReturnTo = null;
        engine.streetTsid = tsid;
        engine.street = { tsid, label: opts?.label || tsid, hubName: '' };
        groupHallSocialFeature.onStreetEnter(engine.street, engine);
        return true;
      },
      enter: async (tsid, opts = {}) => {
        entered.push({ via: 'enter', tsid, opts });
        engine.sceneTsid = null;
        engine.sceneReturnTo = null;
        engine.streetTsid = tsid;
        engine.street = { tsid, label: tsid === ORIGIN.tsid ? ORIGIN.label : tsid, hubName: tsid === ORIGIN.tsid ? ORIGIN.hubName : '' };
        groupHallSocialFeature.onStreetEnter(engine.street, engine);
        return true;
      },
      enterScene: (scene) => {
        scenes.push(scene);
        engine.sceneTsid = scene.tsid;
        engine.sceneReturnTo = scene.returnTo || null;
        engine.streetTsid = scene.tsid;
        engine.street = { tsid: scene.tsid, label: scene.label, hubName: scene.hubName };
        groupHallSocialFeature.onSceneEnter(engine);
      },
      query: (name, ...args) => {
        if (name === 'realtimeClient') return client;
        if (name === 'myGroupList') return groups;
        if (name === 'myGroupIds') return groups.map((g) => g.id);
        if (name === 'hallOpenHouse') return false;
        if (name === 'hallReturnTo') return groupHallSocialFeature.hallReturnTo(args[0]);
        if (name === 'placeReturnTo') return testerLabFeature.placeReturnTo(engine) || groupHallSocialFeature.placeReturnTo(engine);
        if (name === 'hallRoomEnter') {
          // Simulate hallRoomEnter landing synchronously in HALLCLUB_<job> (no network needed in unit test).
          const job = String(args[0]);
          const h = HALL_STREET_JOBS[job];
          engine.enterScene({
            tsid: hallRoomTsid(job),
            label: `${job} Hall Room`,
            hubName: h.hubName,
            returnTo: { tsid: h.lot, x: h.lotOut.x, y: h.lotOut.y },
            leaveFree: true,
          });
          return true;
        }
        return null;
      },
    };
    return engine;
  }

  it('goHall snapshots origin street, keeps it across HALLCLUB_, hall street, HALLLIB_, and machine room, and X -> B returns to origin', async () => {
    const engine = makeHallEngine();
    assert.equal(groupHallSocialFeature.hallPlaceGo(JOB, engine), true);
    assert.equal(engine.streetTsid, hallRoomTsid(JOB));

    // 1. In HALLCLUB_<job>
    let way = groupHallSocialFeature.homeVisitWayOut(engine);
    assert.ok(way, 'X -> B enabled in HALLCLUB_');
    assert.equal(way.tsid, ORIGIN.tsid);
    assert.equal(way.label, ORIGIN.label);
    assert.equal(way.hubName, ORIGIN.hubName);

    // 2. Walk to hall street -> hallReturnTo preserved
    await engine.enter(HALL.tsid);
    way = groupHallSocialFeature.homeVisitWayOut(engine);
    assert.equal(way?.tsid, ORIGIN.tsid, 'preserved on hall street');

    // 3. Enter HALLLIB_<job> -> hallReturnTo preserved
    engine.enterScene({
      tsid: libraryTsid(JOB),
      label: 'Library',
      hubName: HALL.hubName,
      returnTo: { tsid: HALL.lot, x: HALL.lotOut.x, y: HALL.lotOut.y },
      leaveFree: true,
    });
    way = groupHallSocialFeature.homeVisitWayOut(engine);
    assert.equal(way?.tsid, ORIGIN.tsid, 'preserved in HALLLIB_');

    // 4. Enter Community Machine Room -> hallReturnTo preserved
    await engine.enter(machineRoomTsid(JOB));
    way = groupHallSocialFeature.homeVisitWayOut(engine);
    assert.equal(way?.tsid, ORIGIN.tsid, 'preserved in machine room');

    // 5. Return via X -> B ("Back to world")
    assert.equal(await way.go(), true);
    assert.equal(engine.streetTsid, ORIGIN.tsid);
    const lastEnter = engine.entered.at(-1);
    assert.equal(lastEnter.tsid, ORIGIN.tsid);
    assert.equal(lastEnter.opts.spawnX, ORIGIN.x);
    assert.equal(lastEnter.opts.spawnY, ORIGIN.y);
    assert.equal(hallSocialState().returnTo, null, 'hallReturnTo cleared after leaving hall');
    assert.equal(groupHallSocialFeature.homeVisitWayOut(engine), null);
  });

  it('leaving a hall via physical lot street clears hallReturnTo, and walking in from the lot sets no hallReturnTo', async () => {
    const engine = makeHallEngine();
    assert.equal(groupHallSocialFeature.hallPlaceGo(JOB, engine), true);
    assert.equal(hallSocialState().returnTo?.tsid, ORIGIN.tsid);

    // Exiting via physical left Exit Door to hall.lot clears hallReturnTo.
    await engine.enter(HALL.lot);
    assert.equal(hallSocialState().returnTo, null);
    assert.equal(groupHallSocialFeature.homeVisitWayOut(engine), null);

    // Walking in from the lot street via enterHall (not goHall) does NOT set hallReturnTo.
    assert.equal(enterHall(engine, JOB), true);
    assert.equal(engine.streetTsid, hallRoomTsid(JOB));
    assert.equal(hallSocialState().returnTo, null);
    assert.equal(groupHallSocialFeature.homeVisitWayOut(engine), null);

    // And groupHallStreetFeature.homeReturnTo falls back to hall.lot when no hallReturnTo is saved.
    const fallback = groupHallStreetFeature.homeReturnTo({ tsid: hallRoomTsid(JOB) }, engine);
    assert.equal(fallback?.tsid, HALL.lot);
    const libFallback = groupHallStreetFeature.homeReturnTo({ tsid: libraryTsid(JOB) }, engine);
    assert.equal(libFallback?.tsid, HALL.lot);
  });

  it('hopping Home -> Hall, Lab -> Hall, and Hall A -> Hall B preserves original world street and never stores hall/Lab/home TSIDs', async () => {
    // Home -> Hall
    const homeEng = makeHallEngine({
      startTsid: HOME_STREET_TSID,
      startLabel: 'Your Home Street',
      inHome: true,
      homeReturn: { tsid: ORIGIN.tsid, label: ORIGIN.label, hubName: ORIGIN.hubName, x: 111, y: 222 },
    });
    assert.equal(groupHallSocialFeature.hallPlaceGo(JOB, homeEng), true);
    assert.equal(hallSocialState().returnTo?.tsid, ORIGIN.tsid);
    assert.equal(hallSocialState().returnTo?.x, 111);

    // Hall A -> Hall B preserves ORIGIN (never stores HALLCLUB_692!)
    assert.equal(groupHallSocialFeature.hallPlaceGo(JOB2, homeEng), true);
    assert.equal(homeEng.streetTsid, hallRoomTsid(JOB2));
    assert.equal(hallSocialState().returnTo?.tsid, ORIGIN.tsid);
    assert.equal(groupHallSocialFeature.homeVisitWayOut(homeEng)?.tsid, ORIGIN.tsid);

    // Lab -> Hall preserves Lab's returnTo (never stores GIFTESTERSLAB01!)
    resetHallSocial();
    testerLabFeature._reset();
    const labEng = makeLabEngine();
    await enterTesterLab(labEng);
    const hallFromLab = makeHallEngine({ startTsid: TESTER_LAB_TSID, startLabel: TESTER_LAB_LABEL });
    hallFromLab.query = (name, ...args) => {
      if (name === 'placeReturnTo') return testerLabFeature.placeReturnTo({ streetTsid: TESTER_LAB_TSID });
      return makeHallEngine().query(name, ...args);
    };
    assert.equal(groupHallSocialFeature.hallPlaceGo(JOB, hallFromLab), true);
    assert.equal(hallSocialState().returnTo?.tsid, ORIGIN.tsid);
    assert.notEqual(hallSocialState().returnTo?.tsid, TESTER_LAB_TSID);
  });

  it('Hall -> Home -> Back to world remembers origin via placeReturnTo and groupHallStreetFeature.homeReturnTo', () => {
    const engine = makeHallEngine();
    assert.equal(groupHallSocialFeature.hallPlaceGo(JOB, engine), true);

    // placeReturnTo (used by game.js homeTripSource) returns ORIGIN before falling back to hall.lot.
    const tripSrc = groupHallSocialFeature.placeReturnTo(engine);
    assert.equal(tripSrc?.tsid, ORIGIN.tsid);
    assert.equal(tripSrc?.label, ORIGIN.label);

    // groupHallStreetFeature.homeReturnTo also checks hallReturnTo before hall.lot for HALLCLUB_, HALLLIB_, hall street, machine room.
    for (const tsid of [hallRoomTsid(JOB), libraryTsid(JOB), HALL.tsid, machineRoomTsid(JOB)]) {
      const ret = groupHallStreetFeature.homeReturnTo({ tsid }, engine);
      assert.equal(ret?.tsid, ORIGIN.tsid, `homeReturnTo(${tsid}) should return saved origin`);
    }
  });
});
