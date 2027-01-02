/**
 * W415 (#2185 remaining scope): hold Level-Up and street project completion modals
 * via features.query('holdsScreens', engine) during:
 *   1. Active Smuggling runs / active Deimaginator chases (smuggling-feature.js)
 *   2. Active quest instance rooms (quest-instances-feature.js), releasing on solve,
 *      exit, party-trip hold, or in-room turnIn() so completion awards NEVER deadlock.
 *
 * Run: node --test tests/holds-screens-smuggling-quests-w415.test.js
 */
import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createFeatureHost } from '../public/js/feature-host.js?v=658580e9';
import { screenQueueHold, waitForScreenGates } from '../public/js/screen-queue.js?v=14576d36';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=3a86ad8f';
import { applyStreetIndex } from '../public/js/street-loader.js?v=59ab0eb2';
import { createInventory, addItem } from '../public/js/inventory.js?v=f2b875a0';
import { createQuestState } from '../public/js/quests.js?v=58d15107';
import { acceptOffer, ensureQuestOfferState } from '../public/js/quest-offers.js?v=1178b682';
import { CONTRABAND, DEIMAGINATOR, SMUGGLING_QUEST } from '../public/js/smuggling.js?v=0c9a3870';
import { smugglingFeature } from '../public/js/features/smuggling-feature.js?v=414482d7';
import { closeQuestRoomConverse, questInstancesFeature } from '../public/js/features/quest-instances-feature.js?v=b614ef80';
import { CROWN_Y } from '../public/js/quest-rooms/top-of-tree.js?v=6392c69d';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUB = join(root, 'public');
const read = (rel) => readFileSync(join(PUB, rel), 'utf8');

const EAST_SPICE = 'LM413SQ6LRN58';
const EAST_SPICE_G = 'GM413SQ6LRN58';
const SOGGY_BOTTOMS = 'LTJ11KEKAKO196V';
const SOGGY_BOTTOMS_G = 'GTJ11KEKAKO196V';
const ORDINARY_STREET = 'GLI32G3NUTD100I';

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

function makeMockElement(tag = 'div') {
  const listeners = new Map();
  const children = [];
  const classes = new Set();
  const attrs = new Map();
  const node = {
    tagName: String(tag).toUpperCase(),
    id: '',
    hidden: false,
    style: { setProperty() {}, removeProperty() {} },
    dataset: {},
    children,
    isConnected: true,
    _textContent: '',
    _innerHTML: '',
    get textContent() { return this._textContent; },
    set textContent(v) { this._textContent = String(v ?? ''); },
    get innerHTML() { return this._innerHTML; },
    set innerHTML(v) { this._innerHTML = String(v ?? ''); },
    get className() { return [...classes].join(' '); },
    set className(v) {
      classes.clear();
      for (const c of String(v || '').split(/\s+/).filter(Boolean)) classes.add(c);
    },
    classList: {
      add: (...cs) => cs.forEach((c) => classes.add(c)),
      remove: (...cs) => cs.forEach((c) => classes.delete(c)),
      toggle: (c, on) => {
        const next = on === undefined ? !classes.has(c) : Boolean(on);
        if (next) classes.add(c);
        else classes.delete(c);
        return next;
      },
      contains: (c) => classes.has(c),
    },
    setAttribute(k, v) {
      attrs.set(k, String(v));
      if (k === 'hidden') node.hidden = true;
    },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    removeAttribute(k) {
      attrs.delete(k);
      if (k === 'hidden') node.hidden = false;
    },
    appendChild(c) { c.parentElement = node; c.parentNode = node; children.push(c); return c; },
    append(...cs) { cs.forEach((c) => this.appendChild(c)); },
    prepend(c) { c.parentElement = node; c.parentNode = node; children.unshift(c); return c; },
    removeChild(c) { const i = children.indexOf(c); if (i >= 0) children.splice(i, 1); },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    click() {
      for (const fn of [...(listeners.get('click') || [])]) fn({ target: node, preventDefault() {}, stopPropagation() {} });
    },
    focus() {},
    querySelector(sel) {
      if (sel === 'button') {
        const btn = children.find((c) => c.tagName === 'BUTTON');
        if (btn) return btn;
        const stub = makeMockElement('button');
        this.appendChild(stub);
        return stub;
      }
      return makeMockElement('div');
    },
    querySelectorAll() { return []; },
  };
  return node;
}

function makeMockPixi() {
  class DisplayObject {
    constructor() {
      this.x = 0;
      this.y = 0;
      this.zIndex = 0;
      this.visible = true;
      this.alpha = 1;
      this.destroyed = false;
      this.children = [];
      this.parent = null;
      this.anchor = { x: 0, y: 0, set(ax, ay = ax) { this.x = ax; this.y = ay; } };
      this.scale = { x: 1, y: 1, set(sx, sy = sx) { this.x = sx; this.y = sy; } };
    }
    addChild(c) {
      if (c) { c.parent = this; this.children.push(c); }
      return c;
    }
    removeChild(c) {
      const i = this.children.indexOf(c);
      if (i >= 0) this.children.splice(i, 1);
      if (c) c.parent = null;
      return c;
    }
    destroy() { this.destroyed = true; }
  }
  class Container extends DisplayObject {}
  class Sprite extends DisplayObject {
    constructor(tex) { super(); this.texture = tex; }
  }
  class AnimatedSprite extends Sprite {
    constructor(textures = []) {
      super(textures[0]);
      this.textures = textures;
      this.loop = false;
      this.animationSpeed = 1;
      this.onComplete = null;
    }
    gotoAndPlay() {}
    play() {}
    stop() {}
  }
  class Graphics extends DisplayObject {
    rect() { return this; }
    roundRect() { return this; }
    circle() { return this; }
    fill() { return this; }
    stroke() { return this; }
    clear() { return this; }
    moveTo() { return this; }
    lineTo() { return this; }
  }
  class Text extends DisplayObject {
    constructor(opts) { super(); this.text = typeof opts === 'string' ? opts : opts?.text || ''; }
  }
  class Rectangle {
    constructor(x, y, w, h) { this.x = x; this.y = y; this.width = w; this.height = h; }
  }
  class ImageSource {
    constructor(opts = {}) {
      this.resource = opts.resource || { width: 1, height: 1 };
      this.label = opts.label || '';
      this.resolution = opts.resolution || 1;
      this.width = 251;
      this.height = 186;
      this.destroyed = false;
    }
    update() {}
    resize() { return true; }
    emit() {}
    on() {}
    off() {}
    destroy() { this.destroyed = true; }
  }
  class Texture {
    constructor(opts = {}) {
      this.opts = opts;
      this.source = opts.source || new ImageSource();
      this.frame = opts.frame || new Rectangle(0, 0, 1, 1);
      this.width = this.frame.width || 1;
      this.height = this.frame.height || 1;
    }
    destroy() {}
  }
  Texture.EMPTY = new Texture({});
  Texture.from = () => Texture.EMPTY;
  return { Container, Sprite, AnimatedSprite, Graphics, Text, Rectangle, ImageSource, Texture };
}

function makeEngine(over = {}) {
  const PIXI = makeMockPixi();
  const entityLayer = new PIXI.Container();
  const fxLayer = new PIXI.Container();
  const data = {};
  const activity = [];
  const awards = [];
  const params = new Map(Object.entries(over.params || {}));
  let sceneTsid = null;
  let inSceneFlag = false;

  const engine = {
    PIXI,
    entityLayer,
    fxLayer,
    started: true,
    mode: 'solo',
    worldW: 2000,
    viewWidth: 1200,
    resolution: 1,
    streetTsid: ORDINARY_STREET,
    street: { tsid: ORDINARY_STREET, label: 'Hechey Track', hubId: '58', hubName: 'Groddle Forest', signposts: [], boxes: [] },
    platforms: [{ x1: 0, y1: 600, x2: 2000, y2: 600, solid: true }],
    inv: createInventory(),
    pc: { level: 15, xp: 5000, currants: 500, energy: 100, maxEnergy: 100, mood: 100, maxMood: 100, imagination: 0, imaginationUpgrades: [] },
    quoinState: { day: 1, collected: 0, limit: 100 },
    questState: createQuestState(),
    learnedSkills: [],
    unlockedAchievements: [],
    toolState: {},
    player: { x: 400, y: 600, vx: 0, vy: 0, onGround: true, facing: 'right', baseScale: 1, scale: { x: 1, y: 1, set(x, y = x) { this.x = x; this.y = y; } } },
    instanceHold: null,
    get sceneTsid() { return sceneTsid; },
    inScene: () => inSceneFlag,
    param: (k) => params.get(k) ?? null,
    setData: (k, v) => { data[k] = v; },
    data,
    activity,
    awards,
    save() {},
    updateHud() {},
    refreshPack() {},
    toast() {},
    pushActivity: (line) => activity.push(line),
    floatText() {},
    playSound() {},
    say() {},
    snapCamera() {},
    stopFollowing() {},
    closeMap() {},
    openMap() {},
    acting: () => false,
    busy: () => false,
    questDialogueOpen: () => false,
    transientInstance: () => inSceneFlag,
    homeContext: () => ({ owned: false, inHome: false, room: 'street' }),
    homeOwned: () => false,
    isDead: () => false,
    hasBuff: () => false,
    register: (target) => ({ ...target }),
    unregister() {},
    prompt: () => 'p1',
    removePrompt() {},
    scriptedDialogue() {},
    buildStreetScene: () => new PIXI.Container(),
    releaseSceneGpu() {},
    enterScene(cfg) {
      sceneTsid = cfg.tsid;
      inSceneFlag = true;
      engine.streetTsid = cfg.tsid;
      engine.street = { tsid: cfg.tsid, label: cfg.label, hubId: '', hubName: '', platforms: cfg.platforms || [], boxes: [] };
      engine.platforms = cfg.platforms || [];
      if (cfg.spawn) {
        engine.player.x = cfg.spawn.x;
        engine.player.y = cfg.spawn.y;
      }
    },
    parkScene: (bundle) => ({ sceneTsid, bundle }),
    resumeScene: (parked, at) => {
      sceneTsid = parked.sceneTsid;
      inSceneFlag = true;
      engine.streetTsid = parked.sceneTsid;
      if (at) { engine.player.x = at.x; engine.player.y = at.y; }
      return true;
    },
    async enter(tsid, opts = {}) {
      sceneTsid = null;
      inSceneFlag = false;
      engine.streetTsid = tsid;
      engine.street = { tsid, label: tsid, hubId: '58', hubName: 'Groddle Forest', signposts: [], boxes: [] };
      if (opts.spawnX != null) engine.player.x = opts.spawnX;
      if (opts.spawnY != null) engine.player.y = opts.spawnY;
      return true;
    },
    async award(payload) {
      awards.push(payload);
    },
    query: () => null,
    ...over,
  };
  return engine;
}

const savedGlobals = {};
const testIntervals = new Set();

before(async () => {
  for (const k of ['document', 'window', 'fetch', 'PIXI', 'Image', 'setInterval', 'clearInterval']) savedGlobals[k] = globalThis[k];
  const realSetInterval = globalThis.setInterval;
  const realClearInterval = globalThis.clearInterval;
  globalThis.setInterval = (...args) => {
    const id = realSetInterval(...args);
    id?.unref?.();
    testIntervals.add(id);
    return id;
  };
  globalThis.clearInterval = (id) => {
    testIntervals.delete(id);
    return realClearInterval(id);
  };
  globalThis.PIXI = makeMockPixi();
  globalThis.Image = class {
    constructor() {
      this.naturalWidth = 251;
      this.naturalHeight = 186;
      this.width = 251;
      this.height = 186;
      this.complete = true;
      this._listeners = new Map();
    }
    addEventListener(type, fn) {
      if (!this._listeners.has(type)) this._listeners.set(type, new Set());
      this._listeners.get(type).add(fn);
    }
    removeEventListener(type, fn) {
      this._listeners.get(type)?.delete(fn);
    }
    decode() { return Promise.resolve(); }
    set src(v) {
      this._src = v;
      queueMicrotask(() => {
        this.onload?.();
        for (const fn of [...(this._listeners.get('load') || [])]) fn();
      });
    }
    get src() { return this._src; }
  };
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
  const body = makeMockElement('body');
  const head = makeMockElement('head');
  globalThis.document = {
    body,
    head,
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: (tag) => {
      const el = makeMockElement(tag);
      if (tag === 'canvas') {
        el.width = 1;
        el.height = 1;
        el.getContext = () => ({ clearRect() {}, fillRect() {}, drawImage() {} });
      }
      return el;
    },
  };
  globalThis.fetch = async (url) => ({
    ok: true,
    json: async () => JSON.parse(read(String(url).split('?')[0])),
  });
  applyStreetIndex(JSON.parse(read('assets/streets/index.json')));
  await loadContentCatalogsFromDir(join(root, 'public/assets/content'));
});

after(() => {
  smugglingFeature._reset();
  for (const id of testIntervals) savedGlobals.clearInterval?.(id);
  testIntervals.clear();
  for (const [k, v] of Object.entries(savedGlobals)) {
    if (v === undefined) delete globalThis[k];
    else globalThis[k] = v;
  }
});

describe('W415 (#2185): smugglingFeature.holdsScreens()', () => {
  afterEach(() => {
    smugglingFeature._reset();
  });

  it('returns null (not holding) when idle, and does not shadow later features in features.query', () => {
    smugglingFeature._reset();
    const engine = makeEngine({ streetTsid: EAST_SPICE_G });
    assert.equal(smugglingFeature.holdsScreens(engine), null);
    assert.equal(Boolean(smugglingFeature.holdsScreens(engine)), false);

    // Must return null (not false) so feature-host.query continues to later features (e.g. hog-haul-mp).
    const laterFeature = { id: 'later-race', holdsScreens: () => true };
    const host = createFeatureHost([smugglingFeature, laterFeature]);
    assert.equal(host.query('holdsScreens', engine), true);
  });

  it('holds screens during an active smuggling run and flushes immediately on drop', async () => {
    smugglingFeature._reset();
    const engine = makeEngine({ streetTsid: EAST_SPICE_G });
    engine.questState.active[SMUGGLING_QUEST] = { progress: {} };
    addItem(engine.inv, CONTRABAND, 1);
    smugglingFeature.restore({ run: { from: EAST_SPICE, destination: SOGGY_BOTTOMS, startedAt: Date.now() } });

    assert.equal(smugglingFeature.holdsScreens(engine), true);
    const host = createFeatureHost([smugglingFeature]);
    const probe = () => ({ race: Boolean(host.query('holdsScreens', engine)) });
    assert.equal(screenQueueHold(probe()), 'in a race');

    let flushed = false;
    const waitPromise = waitForScreenGates(probe, {
      setTimer: () => 1,
      clearTimer() {},
    }).then(() => { flushed = true; });
    await Promise.resolve();
    assert.equal(flushed, false, 'queued Level-Up / project modal stays held during active smuggling run');

    // Dropping the package ends the run and immediately pokes the screen queue.
    assert.equal(smugglingFeature.runPackVerb(CONTRABAND, 'drop', engine), true);
    assert.equal(smugglingFeature._state().state.run, null);
    assert.equal(smugglingFeature.holdsScreens(engine), null);
    await waitPromise;
    assert.equal(flushed, true, 'queued modal flushes immediately once smuggling run is dropped');
  });

  it('holds screens while a Deimaginator is spawned/chasing, and releases after capture finishes or street clears', async () => {
    smugglingFeature._reset();
    const engine = makeEngine({
      streetTsid: EAST_SPICE_G,
      params: { smugglingdemo: 'deim' },
    });
    smugglingFeature.init(engine);
    smugglingFeature.onStreetEnter(engine.street, engine);
    // demoSetup loads the street graph asynchronously before placing the Deimaginator.
    for (let i = 0; i < 50 && !smugglingFeature._state().deim; i += 1) await wait(10);

    const st = smugglingFeature._state();
    assert.ok(st.state.run, 'smuggling run is active');
    assert.ok(st.deim, 'Deimaginator spawned');
    assert.equal(smugglingFeature.holdsScreens(engine), true);

    // Advance into chase state (appear + follow) and verify hold remains active.
    const t0 = Date.now();
    smugglingFeature.onTick(16, t0 + DEIMAGINATOR.appearMs + 50, engine);
    smugglingFeature.onTick(16, t0 + DEIMAGINATOR.followMs + 50, engine);
    assert.equal(smugglingFeature._state().deim.ready, true);
    assert.equal(smugglingFeature.holdsScreens(engine), true);

    // Walk into Deimaginator: caught starts 2s confiscation animation while run is still live.
    engine.player.x = smugglingFeature._state().deim.x;
    engine.player.y = smugglingFeature._state().deim.y;
    smugglingFeature.onTick(16, t0 + DEIMAGINATOR.followMs + 100, engine);
    assert.equal(smugglingFeature._state().deim.state, 'caught');
    assert.equal(smugglingFeature.holdsScreens(engine), true, 'still held during 2s catch animation');

    // After finishMs, failRun clears state.run -> holdsScreens releases even before deim finishes idling out.
    smugglingFeature.onTick(16, Date.now() + DEIMAGINATOR.finishMs + 50, engine);
    assert.equal(smugglingFeature._state().state.run, null);
    assert.equal(smugglingFeature.holdsScreens(engine), null, 'released once capture fails the run');

    // Leaving street clears deim completely.
    smugglingFeature.onStreetClear(engine);
    assert.equal(smugglingFeature._state().deim, null);
    assert.equal(smugglingFeature.holdsScreens(engine), null);
  });

  it('holds screens on the destination street until delivery completes, then releases cleanly', async () => {
    smugglingFeature._reset();
    const engine = makeEngine({ streetTsid: SOGGY_BOTTOMS_G });
    engine.questState.active[SMUGGLING_QUEST] = { progress: {} };
    addItem(engine.inv, CONTRABAND, 1);
    smugglingFeature.restore({ run: { from: EAST_SPICE, destination: SOGGY_BOTTOMS, startedAt: Date.now() } });
    smugglingFeature.onStreetEnter(engine.street, engine);

    assert.equal(smugglingFeature.holdsScreens(engine), true, 'held while carrying contraband on destination street');

    // Simulate delivery completing (quest removed from active log & package handed over -> reconcile clears run).
    delete engine.questState.active[SMUGGLING_QUEST];
    smugglingFeature.onStreetEnter(engine.street, engine);
    assert.equal(smugglingFeature._state().state.run, null);
    assert.equal(smugglingFeature.holdsScreens(engine), null, 'released after delivery/completion');
  });
});

describe('W415 (#2185): questInstancesFeature.holdsScreens()', () => {
  let activeEngine = null;

  afterEach(async () => {
    closeQuestRoomConverse();
    if (questInstancesFeature._state().run && activeEngine) {
      await questInstancesFeature.questRoomLeave(activeEngine, { transition: false });
    }
    closeQuestRoomConverse();
    activeEngine = null;
  });

  async function enterQuestRoom(questId, extraEngine = {}) {
    const engine = makeEngine({
      params: { questfx: '0', ...(extraEngine.params || {}) },
      ...extraEngine,
    });
    activeEngine = engine;
    questInstancesFeature.init(engine);
    questInstancesFeature.restore({});
    const offers = ensureQuestOfferState(engine.questState);
    const res = acceptOffer(engine.questState, questId, {
      inv: engine.inv,
      pc: engine.pc,
      addItem,
      removeItem: () => true,
      countItem: () => 0,
      now: Date.now(),
    });
    assert.equal(res.ok, true, `accepted ${questId}: ${res.reason}`);
    offers.managed[questId] = Date.now();
    // Tick once to load room module, then advance past START_DELAY_MS (1400 ms) to enter.
    const t0 = Date.now();
    questInstancesFeature.onTick(16, t0, engine);
    for (let i = 0; i < 40 && !questInstancesFeature._state().run; i += 1) {
      await wait(15);
      questInstancesFeature.onTick(16, t0 + 2000 + i * 50, engine);
    }
    assert.ok(questInstancesFeature._state().run, `entered room for ${questId}`);
    return engine;
  }

  it('returns null outside a quest room and does not shadow later features in features.query', () => {
    const engine = makeEngine();
    questInstancesFeature.init(engine);
    questInstancesFeature.restore({});
    assert.equal(questInstancesFeature.holdsScreens(engine), null);
    assert.equal(Boolean(questInstancesFeature.holdsScreens(engine)), false);

    // Ensure null does not block smugglingFeature (registered after questInstancesFeature).
    smugglingFeature._reset();
    smugglingFeature.restore({ run: { from: EAST_SPICE, destination: SOGGY_BOTTOMS, startedAt: Date.now() } });
    const host = createFeatureHost([questInstancesFeature, smugglingFeature]);
    assert.equal(host.query('holdsScreens', engine), true);
    smugglingFeature._reset();
  });

  it('holds screens during an active timed quest room (Rainbow Run) and flushes cleanly once exited', async () => {
    const engine = await enterQuestRoom('numismatic_hustle');
    assert.equal(questInstancesFeature._state().room, 'rainbow_run');
    assert.equal(questInstancesFeature._state().run.status, 'active');
    assert.equal(questInstancesFeature.holdsScreens(engine), true);

    const host = createFeatureHost([questInstancesFeature]);
    const probe = () => ({ race: Boolean(host.query('holdsScreens', engine)) });
    assert.equal(screenQueueHold(probe()), 'in a race');

    let modalShown = false;
    const waitPromise = waitForScreenGates(probe, {
      setTimer: () => 1,
      clearTimer() {},
    }).then(() => { modalShown = true; });
    await Promise.resolve();
    assert.equal(modalShown, false, 'Level-Up / project modal waits during active Rainbow Run');

    // Leaving the room releases the hold and immediately wakes the queued modal.
    await questInstancesFeature.questRoomLeave(engine, { transition: false });
    assert.equal(questInstancesFeature._state().run, null);
    assert.equal(questInstancesFeature.holdsScreens(engine), null);
    await waitPromise;
    assert.equal(modalShown, true, 'queued modal flushes immediately after leaving Rainbow Run');
  });

  it('holds screens during a dexterity quest room (Top of the Tree) and NEVER deadlocks its in-room turnIn award', async () => {
    let awardGateHeld = null;
    let awardResolved = false;
    const host = createFeatureHost([questInstancesFeature]);

    const engine = await enterQuestRoom('high_jump', {
      async award(payload) {
        // Real game.js routes engine.award through waitForScreenGates(screenGateState) which checks holdsScreens()!
        const probe = () => ({ race: Boolean(host.query('holdsScreens', engine)) });
        awardGateHeld = screenQueueHold(probe());
        await waitForScreenGates(probe, {
          setTimer: () => 1,
          clearTimer() {},
        });
        engine.awards.push(payload);
        awardResolved = true;
      },
    });
    assert.equal(questInstancesFeature._state().room, 'top_of_tree');
    assert.equal(questInstancesFeature.holdsScreens(engine), true, 'held while climbing Top of the Tree');

    // Reaching the crown triggers ctx.solve() + ctx.turnIn() -> engine.award() inside the room!
    engine.player.onGround = true;
    engine.player.y = CROWN_Y;
    questInstancesFeature.onTick(16, Date.now(), engine);
    for (let i = 0; i < 40 && !awardResolved; i += 1) await wait(10);

    assert.equal(questInstancesFeature._state().run.status, 'solved');
    assert.equal(questInstancesFeature.holdsScreens(engine), null, 'released once solved');
    assert.equal(awardGateHeld, '', 'in-room completion award is NEVER held/deadlocked');
    assert.equal(awardResolved, true, 'in-room turnIn() resolved cleanly');
    assert.equal(engine.awards.length, 1);
  });

  it('releases holdsScreens while away at a party trip and restores it upon return', async () => {
    const engine = await enterQuestRoom('numismatic_hustle');
    assert.equal(questInstancesFeature.holdsScreens(engine), true);

    const back = questInstancesFeature.partyTrip('depart', engine);
    assert.ok(back, 'party trip departed with held run');
    assert.equal(questInstancesFeature.holdsScreens(engine), null, 'released while away at a party');

    await questInstancesFeature.partyTrip('resume', engine, back);
    assert.equal(questInstancesFeature.holdsScreens(engine), true, 're-held after returning to active room');
  });

  it('source guard: in-room turnIn() releases holdsScreens via turningIn even when called before ctx.solve()', () => {
    // Rooms like le_miserable, gwendolyn, penalty and firefly_whistle await ctx.turnIn() BEFORE ctx.solve().
    // Pin the turningIn guard in quest-instances-feature.js so those in-room turn-ins can never deadlock.
    const src = read('js/features/quest-instances-feature.js');
    assert.match(src, /turningIn \+= 1;\s*pokeScreenQueue\(\);\s*try \{\s*await engine\.award\(payload\);\s*\} finally \{\s*turningIn = Math\.max\(0, turningIn - 1\);\s*\}/);
    assert.match(src, /holdsScreens\(\)\s*\{\s*if \(!run \|\| heldNow\(\) \|\| turningIn > 0\) return null;/);
  });
});
