/**
 * Report #1325: Fernucopia (GHVQMS17V813FN7) and all 7 Underground Colour Puzzle streets:
 * 1. Exit door uses verb id 'enter' (label 'Exit') so GLITCH_ONE_CLICK_DOORS & Enter work in one step.
 * 2. Clicking/entering an already-complete exit door still exits via doorEnter (never softlocks),
 *    and doorsFeature.doorEnter returns false when enterDoor refuses instead of unconditionally true.
 * 3. Colour-level exit doors carry a clear "Exit <Name>" label instead of "An Unknown Destination".
 * 4. Amberlyza (GHVDKQ2O6S23LVJ) cold-load race: once puzzle-triggers.json loads asynchronously,
 *    puzzlesFeature calls engine.query('refreshDoors', street, engine) so doorsFeature builds the door.
 * 5. A lightweight #puzzle-leave-hud pill with "Leave <Name>" shows on NO_EXIT_PUZZLE_STREETS,
 *    hides if #quest-instance-hud is visible, and hides on leave / onStreetClear.
 *
 * Run: node --test tests/puzzle-exit-doors-1325.test.js
 */
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { doorTooltip } from '../public/js/doors.js?v=c68aff30';
import { COLOUR_LEVEL_STREETS, NO_EXIT_PUZZLE_STREETS } from '../public/js/puzzle-triggers.js?v=7a6034de';
import { oneClickChoice } from '../public/js/world-context-menu.js?v=d0650ab9';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const rawPuzzles = JSON.parse(readFileSync(join(root, 'public/assets/content/puzzle-triggers.json'), 'utf8'));
const streetJson = (tsid) => JSON.parse(readFileSync(join(root, `public/assets/streets/${tsid}.json`), 'utf8'));

const FERNUCOPIA = 'GHVQMS17V813FN7';
const AMBERLYZA = 'GHVDKQ2O6S23LVJ';
const UMBRA = 'GDOSHD9J6NT2HUJ';
const PIANO = 'GA96OS42D6F3M9P';
const HECHEY = 'GLI2V0UN7RD1T2J';

function makePixi() {
  class Display {
    constructor() {
      this.anchor = { set() {} };
      this.scale = { set() {} };
      this.children = [];
      this.x = 0;
      this.y = 0;
      this.visible = true;
      this.alpha = 1;
      this.destroyed = false;
    }
    addChild(c) {
      c.parent = this;
      this.children.push(c);
      return c;
    }
    removeChild(c) {
      const i = this.children.indexOf(c);
      if (i >= 0) this.children.splice(i, 1);
      c.parent = null;
      return c;
    }
    rect() { return this; }
    roundRect() { return this; }
    circle() { return this; }
    fill() { return this; }
    stroke() { return this; }
    destroy() { this.destroyed = true; }
  }
  class Texture {
    constructor(o) { Object.assign(this, o); }
    static from(source) { return new Texture({ source }); }
  }
  class ImageSource { constructor(o) { Object.assign(this, o, { width: 1, height: 1 }); } on() { return this; } }
  class Sprite extends Display { constructor(texture) { super(); this.texture = texture; } }
  class Text extends Display { constructor(o) { super(); this.text = o?.text || ''; } }
  return { Sprite, Container: Display, Graphics: Display, Text, Texture, ImageSource, Rectangle: class {} };
}

function makeFakeDom() {
  const byId = new Map();
  const makeNode = (tag) => {
    const node = {
      tagName: String(tag).toUpperCase(),
      _id: '',
      get id() { return this._id; },
      set id(v) {
        if (this._id) byId.delete(this._id);
        this._id = String(v || '');
        if (this._id) byId.set(this._id, this);
      },
      className: '',
      textContent: '',
      title: '',
      type: '',
      hidden: false,
      attrs: {},
      children: [],
      parentElement: null,
      listeners: {},
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k] ?? null; },
      appendChild(child) {
        child.parentElement = this;
        this.children.push(child);
        return child;
      },
      addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); },
      click() { for (const fn of this.listeners.click || []) fn(); },
    };
    if (String(tag).toLowerCase() === 'canvas') {
      node.width = 64;
      node.height = 64;
      node.getContext = () => ({
        clearRect() {},
        fillRect() {},
        strokeRect() {},
        beginPath() {},
        arc() {},
        moveTo() {},
        lineTo() {},
        closePath() {},
        fill() {},
        stroke() {},
        save() {},
        restore() {},
        translate() {},
        scale() {},
        drawImage() {},
        createLinearGradient: () => ({ addColorStop() {} }),
      });
    }
    return node;
  };
  const head = makeNode('head');
  const body = makeNode('body');
  const gameRoot = makeNode('div');
  gameRoot.id = 'game-root';
  body.appendChild(gameRoot);
  const doc = {
    head,
    body,
    createElement: makeNode,
    getElementById: (id) => byId.get(id) || null,
  };
  return { doc, byId, gameRoot, makeNode };
}

function makeEngine(street, { travelGate = () => ({ ok: true }), query = () => null } = {}) {
  const PIXI = makePixi();
  const log = { entered: [], toasts: [], awards: [], activity: [], said: [], data: {}, registered: [], unregistered: [], queries: [] };
  const entityLayer = new PIXI.Container();
  const engine = {
    PIXI,
    log,
    started: true,
    streetTsid: street.tsid,
    street,
    platforms: (street.platforms || []).map((p) => ({ ...p })),
    player: { x: 150, y: 835, vx: 0, vy: 0, onGround: true },
    pc: { level: 10, xp: 0, imagination: 0, currants: 0, energy: 100, energyMax: 500, mood: 100, moodMax: 500, giantFavor: {} },
    inv: { slots: [] },
    quoinState: {},
    entityLayer,
    interactables: [],
    setData: (k, v) => { log.data[k] = v; },
    param: () => null,
    save() {},
    updateHud() {},
    refreshPack() {},
    snapCamera() {},
    closeMap() {},
    busy: () => false,
    transientInstance: () => false,
    heldInstance: () => null,
    homeContext: () => ({ inHome: false }),
    streetExists: () => true,
    travelGate,
    toast: (msg) => log.toasts.push(msg),
    say: (_t, msg) => log.said.push(msg),
    award: (card) => log.awards.push(card),
    pushActivity: (msg) => log.activity.push(msg),
    floatText() {},
    playSound() {},
    register(t) {
      log.registered.push(t);
      engine.interactables.push(t);
      return t;
    },
    unregister(t) {
      log.unregistered.push(t);
      const i = engine.interactables.indexOf(t);
      if (i >= 0) engine.interactables.splice(i, 1);
      if (t?.sprite?.parent) t.sprite.parent.removeChild(t.sprite);
    },
    query(hook, ...args) {
      log.queries.push([hook, args]);
      return query(hook, ...args);
    },
    async enter(to, opts) {
      log.entered.push([to, opts]);
      engine.streetTsid = to;
      engine.street = { tsid: to, label: to, doors: [] };
      return true;
    },
  };
  return engine;
}

describe('Report #1325: colour-level exit doors, cold-load refresh, and Leave HUD', () => {
  let savedDoc;
  let savedFetch;
  let savedImage;
  let savedPixi;

  beforeEach(() => {
    savedDoc = globalThis.document;
    savedFetch = globalThis.fetch;
    savedImage = globalThis.Image;
    savedPixi = globalThis.PIXI;
    globalThis.PIXI = makePixi();
    globalThis.Image = class { set src(v) { this._s = v; } decode() { return Promise.resolve(); } };
  });

  afterEach(() => {
    if (savedDoc === undefined) delete globalThis.document; else globalThis.document = savedDoc;
    if (savedFetch === undefined) delete globalThis.fetch; else globalThis.fetch = savedFetch;
    if (savedImage === undefined) delete globalThis.Image; else globalThis.Image = savedImage;
    if (savedPixi === undefined) delete globalThis.PIXI; else globalThis.PIXI = savedPixi;
  });

  it('1. one-click / one-Enter: colour-level exit doors use verb id "enter" (label "Exit") and intercept both enter and puzzle_exit', async () => {
    globalThis.fetch = async () => ({ ok: true, json: async () => rawPuzzles });
    const { puzzlesFeature } = await import(`../public/js/features/puzzles-feature.js?fresh=r1325-oneclick-${Date.now()}`);
    const fern = streetJson(FERNUCOPIA);
    const engine = makeEngine(fern);
    puzzlesFeature.restore({});
    puzzlesFeature.onStreetEnter(fern, engine);
    await new Promise((r) => setTimeout(r, 20));
    puzzlesFeature.prepareStreet(fern);

    const target = { classId: 'street_door', featureId: 'doors', door: fern.doors[0] };
    const verbs = puzzlesFeature.verbOverride(target, engine);
    assert.ok(Array.isArray(verbs) && verbs.length === 1);
    assert.equal(verbs[0].id, 'enter');
    assert.equal(verbs[0].label, 'Exit');
    assert.equal(verbs[0].enabled, true);

    const click = oneClickChoice(target, verbs);
    assert.equal(click.kind, 'run', 'left-click / Enter runs immediately with no menu');
    assert.equal(click.verb.id, 'enter');

    assert.equal(puzzlesFeature.runVerbOverride(target, 'enter', engine), true);
    assert.equal(engine.log.awards.length, 1, 'first finish awards completion');

    // Non-colour street returns null so ordinary doors are untouched.
    const hechey = { tsid: HECHEY, label: 'Hechey Track', doors: [{ id: 'd1', connect: { street: 'GX', label: 'X' } }] };
    engine.streetTsid = HECHEY;
    engine.street = hechey;
    puzzlesFeature.onStreetEnter(hechey, engine);
    assert.equal(puzzlesFeature.verbOverride({ classId: 'street_door', door: hechey.doors[0] }, engine), null);
    assert.equal(puzzlesFeature.runVerbOverride({ classId: 'street_door', door: hechey.doors[0] }, 'enter', engine), null);
  });

  it('2a. already-complete exit door never softlocks: subsequent enter / puzzle_exit still calls doorEnter without double-paying', async () => {
    globalThis.fetch = async () => ({ ok: true, json: async () => rawPuzzles });
    const { puzzlesFeature } = await import(`../public/js/features/puzzles-feature.js?fresh=r1325-complete-${Date.now()}`);
    const fern = streetJson(FERNUCOPIA);
    let doorEnterCalls = 0;
    const engine = makeEngine(fern, {
      query: (hook) => {
        if (hook === 'doorEnter') {
          doorEnterCalls += 1;
          return true;
        }
        return null;
      },
    });
    puzzlesFeature.restore({});
    puzzlesFeature.onStreetEnter(fern, engine);
    await new Promise((r) => setTimeout(r, 20));
    puzzlesFeature.prepareStreet(fern);

    const target = { classId: 'street_door', featureId: 'doors', door: fern.doors[0] };
    const xpBefore = engine.pc.xp;
    assert.equal(puzzlesFeature.runVerbOverride(target, 'enter', engine), true);
    const xpAfterFirst = engine.pc.xp;
    assert.ok(xpAfterFirst > xpBefore, 'first completion pays reward');
    assert.equal(engine.log.awards.length, 1);

    // Click the exit door again while run.complete is already true: still enters door, no double reward.
    assert.equal(puzzlesFeature.runVerbOverride(target, 'enter', engine), true);
    assert.equal(doorEnterCalls, 1, 'already-complete door still fires doorEnter');
    assert.equal(engine.pc.xp, xpAfterFirst, 'no double reward');
    assert.equal(engine.log.awards.length, 1);

    // Legacy puzzle_exit verb id also still works.
    assert.equal(puzzlesFeature.runVerbOverride(target, 'puzzle_exit', engine), true);
    assert.equal(doorEnterCalls, 2);
  });

  it('2b. doorsFeature.doorEnter returns false when enterDoor refuses (never silently true), while runVerb still handles the verb', async () => {
    const { doorsFeature } = await import(`../public/js/features/doors-feature.js?fresh=r1325-door-refuse-${Date.now()}`);
    doorsFeature.restore({});
    const fern = streetJson(FERNUCOPIA);
    const target = { classId: 'street_door', featureId: 'doors', door: fern.doors[0], sprite: null };

    // Refused by travelGate -> doorEnter returns false.
    const gated = makeEngine(fern, { travelGate: () => ({ ok: false, msg: 'Blocked by gate.' }) });
    assert.equal(doorsFeature.doorEnter(target, gated), false);
    assert.equal(gated.log.data.doorLast, 'gate');

    // Refused by missing key -> doorEnter returns false, runVerb still returns true for CLICK_FAILURE sound.
    const lockedTarget = {
      classId: 'street_door',
      featureId: 'doors',
      door: { id: 'd_lock', key_id: 5, is_locked: true, destinations: fern.doors[0].destinations },
      sprite: null,
    };
    const noKey = makeEngine(fern);
    assert.equal(doorsFeature.doorEnter(lockedTarget, noKey), false);
    assert.equal(noKey.log.data.doorLast, 'key');
    assert.equal(doorsFeature.runVerb(lockedTarget, 'enter', noKey), true);

    // Allowed door -> doorEnter returns true; a second immediate call while pending returns false.
    const okEngine = makeEngine(fern);
    assert.equal(doorsFeature.doorEnter(target, okEngine), true);
    assert.equal(okEngine.log.data.doorLast, 'open');
    assert.equal(doorsFeature.doorEnter(target, okEngine), false, 'busy while pending');
    doorsFeature.onStreetClear(okEngine);

    // Non-doors feature target returns null.
    assert.equal(doorsFeature.doorEnter({ classId: 'other', featureId: 'other' }, okEngine), null);
  });

  it('2c. complete() falls back cleanly if doorEnter refuses instead of trapping the player', async () => {
    globalThis.fetch = async () => ({ ok: true, json: async () => rawPuzzles });
    const { puzzlesFeature } = await import(`../public/js/features/puzzles-feature.js?fresh=r1325-fallback-${Date.now()}`);
    const fern = streetJson(FERNUCOPIA);
    const engine = makeEngine(fern, {
      query: (hook) => (hook === 'doorEnter' ? false : null),
    });
    puzzlesFeature.restore({ returnTo: { tsid: HECHEY, x: 400, y: 800, card: FERNUCOPIA } });
    puzzlesFeature.onStreetEnter(fern, engine);
    await new Promise((r) => setTimeout(r, 20));
    puzzlesFeature.prepareStreet(fern);

    const target = { classId: 'street_door', featureId: 'doors', door: fern.doors[0] };
    assert.equal(puzzlesFeature.runVerbOverride(target, 'enter', engine), true);
    // Wait past the 1200 ms door-enter delay.
    await new Promise((r) => setTimeout(r, 1300));
    assert.equal(engine.log.entered.at(-1)?.[0], HECHEY, 'fell back to safe way out when doorEnter returned false');
  });

  it('3. colour-level exit doors show "Exit <Name>" instead of "An Unknown Destination", while basement doors keep "An Unknown Destination"', async () => {
    globalThis.fetch = async () => ({ ok: true, json: async () => rawPuzzles });
    const { puzzlesFeature } = await import(`../public/js/features/puzzles-feature.js?fresh=r1325-labels-${Date.now()}`);
    const seed = streetJson(FERNUCOPIA);
    puzzlesFeature.onStreetEnter(seed, makeEngine(seed));
    await new Promise((r) => setTimeout(r, 20));

    for (const tsid of COLOUR_LEVEL_STREETS) {
      const st = streetJson(tsid);
      puzzlesFeature.prepareStreet(st);
      const visible = st.doors.filter((d) => !d.hidden);
      assert.equal(visible.length, 1, tsid);
      const tip = doorTooltip(visible[0]);
      assert.equal(tip, `Exit ${rawPuzzles.streets[tsid].name}`);
      assert.notEqual(tip, 'An Unknown Destination');
    }

    // Tower basement locked door (no door.label) still reads "An Unknown Destination".
    const basement = streetJson('GDONEDVHC4030KF');
    const locked = basement.doors.find((d) => d.key_id === 5);
    assert.equal(doorTooltip(locked), 'An Unknown Destination');
  });

  it('4. Amberlyza cold-load race: refreshDoors rebuilds the hidden exit door after puzzle-triggers.json loads', async () => {
    globalThis.document = makeFakeDom().doc;
    let resolvePuzzles;
    const puzzlePromise = new Promise((r) => { resolvePuzzles = r; });
    globalThis.fetch = async (url) => {
      if (String(url).includes('puzzle-triggers.json')) {
        return { ok: true, json: () => puzzlePromise };
      }
      // deco manifest for loadDecoManifest()
      return { ok: true, json: async () => ({}) };
    };

    const suffix = `r1325-cold-${Date.now()}`;
    const { puzzlesFeature } = await import(`../public/js/features/puzzles-feature.js?fresh=${suffix}`);
    const { doorsFeature } = await import(`../public/js/features/doors-feature.js?fresh=${suffix}`);

    const amberlyza = streetJson(AMBERLYZA);
    assert.equal(amberlyza.doors[0].hidden, true, 'starts hidden in source data');

    const engine = makeEngine(amberlyza, {
      query: (hook, ...args) => (typeof doorsFeature[hook] === 'function' ? doorsFeature[hook](...args) : null),
    });

    // Cold load: prepareStreet and doorsFeature.onStreetEnter run before puzzle-triggers.json arrives.
    puzzlesFeature.prepareStreet(amberlyza);
    await doorsFeature.onStreetEnter(amberlyza, engine);
    assert.equal(engine.log.data.doorCount, 0, 'before trigger data loads, Amberlyza has 0 visible doors');
    assert.equal(engine.interactables.filter((t) => t.classId === 'street_door').length, 0);

    // puzzlesFeature.onStreetEnter triggers async load().
    puzzlesFeature.onStreetEnter(amberlyza, engine);
    // Now puzzle-triggers.json arrives!
    resolvePuzzles(rawPuzzles);
    await new Promise((r) => setTimeout(r, 40));

    assert.equal(amberlyza.doors[0].hidden, false, 'patchStreet unhid Amberlyza exit door');
    assert.ok(engine.log.queries.some(([h]) => h === 'refreshDoors'), 'puzzlesFeature called refreshDoors');
    assert.equal(engine.log.data.doorCount, 1, 'doorsFeature rebuilt and published 1 visible door');
    const doors = engine.interactables.filter((t) => t.classId === 'street_door');
    assert.equal(doors.length, 1, 'Amberlyza exit door target is registered');
    assert.equal(doors[0].label, 'Exit Amberlyza');

    // Calling refreshDoors again when nothing changed is a no-op (false); stale street returns null.
    assert.equal(doorsFeature.refreshDoors(amberlyza, engine), false);
    assert.equal(doorsFeature.refreshDoors({ tsid: 'GOTHER', doors: [] }, engine), null);
  });

  it('5. visible Leave HUD pill shows on NO_EXIT_PUZZLE_STREETS, hides for #quest-instance-hud, leaves cleanly, and hides on street clear', async () => {
    const { doc, gameRoot, makeNode } = makeFakeDom();
    globalThis.document = doc;
    globalThis.fetch = async () => ({ ok: true, json: async () => rawPuzzles });
    const { puzzlesFeature } = await import(`../public/js/features/puzzles-feature.js?fresh=r1325-hud-${Date.now()}`);

    const fern = streetJson(FERNUCOPIA);
    const engine = makeEngine(fern);
    puzzlesFeature.restore({ returnTo: { tsid: HECHEY, x: 400, y: 800, card: FERNUCOPIA } });
    puzzlesFeature.onStreetEnter(fern, engine);
    await new Promise((r) => setTimeout(r, 20));

    const hud = doc.getElementById('puzzle-leave-hud');
    assert.ok(hud, '#puzzle-leave-hud is mounted');
    assert.equal(hud.hidden, false, 'visible on Fernucopia');
    const btn = hud.children[0];
    assert.equal(btn.textContent, 'Leave Fernucopia');
    assert.doesNotMatch(btn.textContent, /[—–]/, 'no em-dash or en-dash');
    assert.doesNotMatch(btn.title, /[—–]/, 'no em-dash or en-dash in tooltip');

    // Collision guard: hide when #quest-instance-hud is visible.
    const qiHud = makeNode('section');
    qiHud.id = 'quest-instance-hud';
    qiHud.hidden = false;
    gameRoot.appendChild(qiHud);
    puzzlesFeature.onTick(16, 1000, engine);
    assert.equal(hud.hidden, true, 'hides when #quest-instance-hud is visible');

    // Shows again once #quest-instance-hud hides.
    qiHud.hidden = true;
    puzzlesFeature.onTick(16, 2000, engine);
    assert.equal(hud.hidden, false, 'shows again when #quest-instance-hud hides');

    // Also shows on Umbra (another NO_EXIT_PUZZLE_STREETS member).
    const umbra = streetJson(UMBRA);
    engine.streetTsid = UMBRA;
    engine.street = umbra;
    puzzlesFeature.onStreetEnter(umbra, engine);
    assert.equal(hud.hidden, false);
    assert.equal(btn.textContent, 'Leave Umbra');

    // Hidden on Piano Party (not in NO_EXIT_PUZZLE_STREETS).
    const piano = streetJson(PIANO);
    engine.streetTsid = PIANO;
    engine.street = piano;
    puzzlesFeature.onStreetEnter(piano, engine);
    assert.equal(hud.hidden, true, 'hidden on Piano Party');

    // Back on Fernucopia: clicking Leave navigates back and hides the HUD.
    engine.streetTsid = FERNUCOPIA;
    engine.street = fern;
    puzzlesFeature.restore({ returnTo: { tsid: HECHEY, x: 400, y: 800, card: FERNUCOPIA } });
    puzzlesFeature.onStreetEnter(fern, engine);
    assert.equal(hud.hidden, false);
    btn.click();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(engine.log.entered.at(-1)[0], HECHEY);
    assert.equal(hud.hidden, true, 'hides after leaving');

    // onStreetClear hides the HUD.
    engine.streetTsid = FERNUCOPIA;
    engine.street = fern;
    puzzlesFeature.onStreetEnter(fern, engine);
    assert.equal(hud.hidden, false);
    puzzlesFeature.onStreetClear(engine);
    assert.equal(hud.hidden, true, 'hides onStreetClear');

    // Sanity check: NO_EXIT_PUZZLE_STREETS contains all 7 colour levels + Umbra + Penumbra.
    for (const t of COLOUR_LEVEL_STREETS) assert.ok(NO_EXIT_PUZZLE_STREETS.includes(t), t);
  });
});
