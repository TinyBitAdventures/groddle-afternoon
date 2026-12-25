/**
 * Housing Style Showroom (#1536):
 * - practice-mode.js isolation (groddle-practice:showroom:, zero writes to real localStorage)
 * - map-visit.js online visit support (?showroom=...&as=online) & /play/online/ redirect
 * - housing-showroom.js normalization, style lists, and sandbox seeding
 * - switching across House Street, House 1F/2F/3F + frames, Tower Apt, Bog Apt (4 layouts), Treehouse (Hanging/Ground)
 * - Testers' Lab prototype entry & Blueprint Workbench button, bug report context, zero em/en-dashes
 */
import assert from 'node:assert/strict';
import { describe, it, afterEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import {
  SHOWROOM_BOG_STYLES,
  SHOWROOM_EXTRA_FURNITURE_CLASSES,
  SHOWROOM_FEATURE_ID,
  SHOWROOM_FLOORS,
  SHOWROOM_FRAME_STYLES,
  SHOWROOM_NUDGERY_SKILLS,
  SHOWROOM_PLACES,
  SHOWROOM_PLACE_TABS,
  SHOWROOM_STOCK_QTY,
  SHOWROOM_TEXT,
  SHOWROOM_TREE_LAYOUTS,
  normalizeShowroomBogStyle,
  normalizeShowroomFloor,
  normalizeShowroomFrameStyle,
  normalizeShowroomPlace,
  normalizeShowroomTreeLayout,
  seedShowroomSandbox,
  showroomDetail,
  showroomFurnitureClasses,
  showroomParams,
  showroomTreeStyleFor,
} from '../public/js/housing-showroom.js?v=0ee65a46';
import {
  _setShowroomTestState,
  housingShowroomFeature,
} from '../public/js/features/housing-showroom-feature.js?v=2df2caee';
import { homesFeature, showroomEnterPlace, showroomResetRoom } from '../public/js/features/homes-feature.js?v=ddf41a76';
import { FEATURES } from '../public/js/features/index.js?v=194ba6a2';
import { FURNITURE_CATALOG } from '../public/js/homes-catalog.js?v=4c14cf75';
import { SNAPSHOTTERY } from '../public/js/snaps.js?v=6b6ed85c';
import { bootMapVisit, clearMapVisit, mapVisitParams } from '../public/js/map-visit.js?v=d4dd803e';
import { createBrowserSaveStore } from '../public/js/save-store.js?v=7701f9f1';
import { TESTER_LAB_PROTOTYPES } from '../public/js/tester-lab.js?v=2c033b96';
import { openTeleporterModal, openWorkbenchModal, closeModal } from '../public/js/features/tester-lab-feature.js?v=d6312aea';
import { reportContext } from '../public/js/features/bug-report-feature.js?v=63dfbfbb';
import { HOME_APARTMENT_TSID, HOME_INTERIOR_TSID, HOME_STREET_TSID, HOME_TREEHOUSE_TSID } from '../public/js/homes.js?v=f24a4bd2';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const practiceSrc = readFileSync(join(root, 'public/js/practice-mode.js'), 'utf8');

function memoryStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    m,
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(String(k)) ? m.get(String(k)) : null),
    setItem: (k, v) => m.set(String(k), String(v)),
    removeItem: (k) => m.delete(String(k)),
    clear: () => m.clear(),
  };
}

function runPracticeMode(search, real, tab, mode = 'solo') {
  const badgeNodes = [];
  let replacedUrl = null;
  const doc = {
    documentElement: { dataset: {} },
    body: { append(node) { badgeNodes.push(node); } },
    getElementById: () => null,
    createElement: (tag) => ({
      tag,
      id: '',
      textContent: '',
      style: { cssText: '' },
      attrs: {},
      setAttribute(k, v) { this.attrs[k] = v; },
    }),
    addEventListener() {},
  };
  const win = {
    GRODDLE_MODE: mode,
    location: { pathname: '/play/', search, hash: '' },
    history: {
      state: null,
      replaceState(_st, _t, url) {
        replacedUrl = url;
        const q = String(url).indexOf('?');
        win.location.search = q >= 0 ? String(url).slice(q) : '';
      },
    },
    localStorage: real,
    sessionStorage: tab,
    document: doc,
    URLSearchParams,
  };
  win.window = win;
  vm.runInNewContext(practiceSrc, {
    window: win,
    document: doc,
    location: win.location,
    history: win.history,
    URLSearchParams,
  });
  return { win, badgeNodes, replacedUrl };
}

function fakeDom() {
  const byId = new Map();
  const makeNode = (tag = 'div') => {
    const node = {
      tag: String(tag).toLowerCase(),
      id: '',
      className: '',
      textContent: '',
      hidden: false,
      disabled: false,
      attrs: {},
      dataset: {},
      style: {},
      children: [],
      parentElement: null,
      isConnected: true,
      listeners: {},
      setAttribute(k, v) {
        this.attrs[k] = String(v);
        if (k === 'id') { this.id = String(v); byId.set(this.id, this); }
        if (k.startsWith('data-')) {
          const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
          this.dataset[camel] = String(v);
        }
      },
      getAttribute(k) { return this.attrs[k] ?? null; },
      addEventListener(ev, fn) { (this.listeners[ev] ||= []).push(fn); },
      append(...nodes) {
        for (const n of nodes) {
          if (typeof n === 'string') {
            this.children.push({ textContent: n, children: [], attrs: {} });
          } else if (n) {
            n.parentElement = this;
            this.children.push(n);
          }
        }
      },
      appendChild(n) { this.append(n); return n; },
      replaceChildren(...nodes) {
        const markDisconnected = (n) => {
          if (!n || typeof n !== 'object') return;
          n.isConnected = false;
          for (const c of n.children || []) markDisconnected(c);
        };
        for (const old of this.children) markDisconnected(old);
        this.children = [];
        this.append(...nodes);
      },
      remove() {},
      focus() {},
      classList: {
        set: new Set(),
        toggle(c, on) { if (on) this.set.add(c); else this.set.delete(c); },
      },
    };
    return node;
  };
  const body = makeNode('body');
  const head = makeNode('head');
  const doc = {
    body,
    head,
    baseURI: 'https://groddle.localhost/',
    createElement: (tag) => makeNode(tag),
    createTextNode: (t) => ({ textContent: String(t), children: [], attrs: {} }),
    getElementById: (id) => byId.get(id) || null,
    addEventListener() {},
  };
  const findAll = (rootNode, pred, out = []) => {
    if (!rootNode) return out;
    if (pred(rootNode)) out.push(rootNode);
    for (const c of rootNode.children || []) findAll(c, pred, out);
    return out;
  };
  return { doc, body, findAll };
}

afterEach(() => {
  _setShowroomTestState(null);
  clearMapVisit();
});

describe('Housing Style Showroom (#1536): practice-mode & map-visit isolation', () => {
  it('isolates ?showroom= under groddle-practice:showroom: with zero writes to real localStorage', () => {
    const real = memoryStorage({
      'groddle.playerState.v1': '{"pc":{"currants":42}}',
      'groddle.climblab.records.v1': '{"novice":1000}',
    });
    const tab = memoryStorage({
      'groddle-practice:showroom:stale': 'old',
      'groddle-practice:keep': 'plain-practice',
    });

    const { win, badgeNodes, replacedUrl } = runPracticeMode('?showroom=bog', real, tab);
    assert.equal(win.groddlePractice, true);
    assert.equal(tab.getItem('groddle-practice:showroom:stale'), null, 'clears previous showroom state on entry');
    assert.equal(tab.getItem('groddle-practice:keep'), 'plain-practice', 'does not touch plain practice store');

    // Writes go only to sessionStorage under groddle-practice:showroom:, never to real localStorage.
    win.localStorage.setItem('groddle.playerState.v1', '{"pc":{"currants":999999999}}');
    win.localStorage.setItem('groddle.climblab.records.v1', '{"novice":1}');
    win.localStorage.setItem('groddle.edgereview.marks', '[]');
    assert.equal(real.getItem('groddle.playerState.v1'), '{"pc":{"currants":42}}');
    assert.equal(real.getItem('groddle.climblab.records.v1'), '{"novice":1000}');
    assert.equal(real.getItem('groddle.edgereview.marks'), null);
    assert.equal(tab.getItem('groddle-practice:showroom:groddle.playerState.v1'), '{"pc":{"currants":999999999}}');

    // Auto-filled clean params for solo showroom include fresh=1 and resetgame=1.
    assert.ok(replacedUrl.includes('autostart=1'));
    assert.ok(replacedUrl.includes('fresh=1'));
    assert.ok(replacedUrl.includes('resetgame=1'));
    assert.ok(replacedUrl.includes('questoffer=off'));
    assert.ok(replacedUrl.includes('seasonnotice=off'));
    assert.ok(replacedUrl.includes('qurazy=off'));
    assert.ok(replacedUrl.includes('hstip=0'));
    assert.ok(replacedUrl.includes('prompt=off'));

    // Bottom badge text matches requirement and has no em/en-dashes.
    assert.equal(badgeNodes[0]?.textContent, 'Housing Showroom · your character and bags are untouched');
    assert.doesNotMatch(badgeNodes[0]?.textContent || '', /[—–]/);
  });

  it('drops fresh/resetgame when ?showroom=...&as=online and never activates in multiplayer mode', () => {
    const real = memoryStorage();
    const tab = memoryStorage();
    const { replacedUrl } = runPracticeMode('?showroom=house&as=online&fresh=1&resetgame=1', real, tab);
    assert.ok(replacedUrl.includes('autostart=1'));
    assert.ok(!replacedUrl.includes('fresh=1'));
    assert.ok(!replacedUrl.includes('resetgame=1'));

    const mpReal = memoryStorage();
    const mpTab = memoryStorage();
    const { win: mpWin } = runPracticeMode('?showroom=bog', mpReal, mpTab, 'multiplayer');
    assert.equal(mpWin.groddlePractice, undefined);
  });

  it('accepts ?showroom=...&as=online in mapVisitParams and forwards /play/online/?showroom= cleanly', async () => {
    assert.deepEqual(mapVisitParams('?showroom=bog&as=online'), { kind: 'showroom', map: 'bog' });
    assert.deepEqual(mapVisitParams('?showroom=house&as=online'), { kind: 'showroom', map: 'house' });
    assert.deepEqual(mapVisitParams('?showroom=street&as=online'), { kind: 'showroom', map: 'street' });
    assert.deepEqual(mapVisitParams('?showroom=apartment&as=online'), { kind: 'showroom', map: 'apartment' });
    assert.deepEqual(mapVisitParams('?showroom=treehouse&as=online'), { kind: 'showroom', map: 'treehouse' });
    assert.deepEqual(mapVisitParams('?showroom=unknown&as=online'), { kind: 'showroom', map: 'house' });
    assert.equal(mapVisitParams('?showroom=bog'), null);
    assert.equal(mapVisitParams('?showroom=bog&as=online&draft=x'), null);

    // bootMapVisit succeeds against mocked online account and seeds only practice store.
    const mem = memoryStorage();
    const store = createBrowserSaveStore({ storage: mem });
    const fakeFetch = async (url) => {
      const u = new URL(url);
      const res = (body, text) => ({ status: 200, ok: true, headers: { get: () => null }, json: async () => body, text: async () => text ?? JSON.stringify(body) });
      if (u.pathname.endsWith('/admin-ajax.php')) return res(null, '0123456789');
      if (u.pathname.endsWith('/groddle/v1/me')) return res({ signedIn: true, player: { id: 9, name: 'Tester' } });
      if (u.pathname.endsWith('/groddle/v1/save')) {
        return res({ version: 3, data: { entries: { playerState: JSON.stringify({ v: 7, pc: { level: 12 } }) } } });
      }
      return { status: 404, ok: false, headers: { get: () => null }, json: async () => ({}), text: async () => '' };
    };
    const v = await bootMapVisit({
      win: {
        GRODDLE_MODE: 'solo',
        groddlePractice: true,
        location: { href: 'https://groddle.localhost/play/?showroom=bog&as=online', search: '?showroom=bog&as=online', origin: 'https://groddle.localhost' },
        document: { documentElement: { setAttribute() {} } },
      },
      doc: { baseURI: 'https://groddle.localhost/' },
      fetch: fakeFetch,
      store,
    });
    assert.equal(v?.kind, 'showroom');
    assert.equal(v?.map, 'bog');
    assert.equal(v?.name, 'Tester');

    // /play/online/?showroom=... redirects to ../play/?showroom=...&as=online.
    const onlineHtml = readFileSync(join(root, 'public/play/online/index.html'), 'utf8');
    const script = onlineHtml.match(/<script id="mode-entry">([\s\S]*?)<\/script>/)[1];
    const calls = [];
    const location = { pathname: '/play/online/', search: '?showroom=bog&bogstyle=loft&resetgame=1', hash: '', replace(url) { calls.push(url); } };
    vm.runInNewContext(script, {
      window: { location, history: { state: null, replaceState() {} } },
      document: { documentElement: { getAttribute: (n) => (n === 'data-mode' ? 'multiplayer' : null) } },
    });
    assert.deepEqual(calls, ['../?showroom=bog&bogstyle=loft&as=online']);
  });
});

describe('Housing Style Showroom (#1536): pure rules, seeding, and feature registration', () => {
  it('normalizes places, styles, floors, and parses params only in solo practice mode', () => {
    assert.deepEqual(SHOWROOM_PLACES, ['street', 'house', 'apartment', 'bog', 'treehouse']);
    assert.equal(SHOWROOM_PLACE_TABS.length, 5);
    assert.equal(SHOWROOM_BOG_STYLES.length, 5);
    assert.equal(SHOWROOM_FRAME_STYLES.length, 3);
    assert.equal(SHOWROOM_TREE_LAYOUTS.length, 2);
    assert.equal(SHOWROOM_FLOORS.length, 3);

    assert.equal(normalizeShowroomPlace('bog'), 'bog');
    assert.equal(normalizeShowroomPlace('street'), 'street');
    assert.equal(normalizeShowroomPlace('apartment'), 'apartment');
    assert.equal(normalizeShowroomPlace('treehouse'), 'treehouse');
    assert.equal(normalizeShowroomPlace('invalid'), 'house');

    assert.equal(normalizeShowroomBogStyle('loft'), 'loft');
    assert.equal(normalizeShowroomBogStyle('bog5'), 'den');
    assert.equal(normalizeShowroomBogStyle('stacked'), 'stacked');
    assert.equal(normalizeShowroomBogStyle('grand'), 'grand');
    assert.equal(normalizeShowroomBogStyle('other'), 'twin');

    assert.equal(normalizeShowroomFrameStyle('andra'), 'andra');
    assert.equal(normalizeShowroomFrameStyle('firebog'), 'firebog');
    assert.equal(normalizeShowroomFrameStyle('unknown'), 'groddle');

    assert.equal(normalizeShowroomTreeLayout('ground'), 'ground');
    assert.equal(normalizeShowroomTreeLayout('gf07'), 'ground');
    assert.equal(normalizeShowroomTreeLayout('hanging'), 'hanging');
    assert.equal(showroomTreeStyleFor('hanging'), 'gf02');
    assert.equal(showroomTreeStyleFor('ground'), 'gf07');

    assert.equal(normalizeShowroomFloor(0), 0);
    assert.equal(normalizeShowroomFloor(2), 2);
    assert.equal(normalizeShowroomFloor('2f'), 1);
    assert.equal(normalizeShowroomFloor('3f'), 2);
    assert.equal(normalizeShowroomFloor(99), 0);

    assert.equal(showroomParams('?showroom=bog', { practice: false }), null);
    assert.equal(showroomParams('?showroom=bog', { practice: true, multiplayer: true }), null);
    assert.equal(showroomParams('?showroom=bog&draft=1', { practice: true }), null);
    assert.deepEqual(
      showroomParams('?showroom=bog&bogstyle=loft&framestyle=firebog&floor=2&treestyle=ground', { practice: true }),
      { place: 'bog', bogStyle: 'loft', frameStyle: 'firebog', floor: 2, treeLayout: 'ground' },
    );
  });

  it('stocks every FURNITURE_CATALOG and extra class, unlocks Lab Tier 5, Nudgery I-III, Snapshottery, and 3 floors', () => {
    const classes = showroomFurnitureClasses();
    for (const cls of Object.keys(FURNITURE_CATALOG)) {
      assert.ok(classes.includes(cls), `includes catalog class ${cls}`);
    }
    for (const cls of SHOWROOM_EXTRA_FURNITURE_CLASSES) {
      assert.ok(classes.includes(cls), `includes extra class ${cls}`);
    }

    let grantedHome = false;
    let seededArgs = null;
    const labStateBacking = { unlockedTier: 0, stylesUnlocked: false, keepsakes: [], wallJumpLab: false };
    const engine = {
      mode: 'solo',
      pc: { currants: 10, imagination: 5, level: 3, imaginationUpgrades: [] },
      inv: {},
      learnedSkills: [],
      get testerLabState() { return labStateBacking; },
      grantHome() { grantedHome = true; return true; },
      grantSkill(id) { this.learnedSkills.push(id); },
      query(hook, opts, eng) {
        if (hook === 'showroomSeed') {
          seededArgs = opts;
          return homesFeature.showroomSeed(opts, eng);
        }
        return null;
      },
      updateHud() {},
      refreshPack() {},
      setData() {},
    };

    const res = seedShowroomSandbox(engine);
    assert.equal(res.ok, true);
    assert.equal(grantedHome, true);
    assert.equal(engine.pc.currants, 999_999_999);
    assert.equal(engine.pc.imagination, 999_999_999);
    assert.equal(engine.pc.level, 60);
    assert.equal(engine.inv.wall_segment, 50);
    assert.equal(engine.inv.construction_tool, 1);
    assert.deepEqual(engine.testerLabState, { unlockedTier: 5, stylesUnlocked: true, keepsakes: [], wallJumpLab: false });
    for (const s of SHOWROOM_NUDGERY_SKILLS) assert.ok(engine.learnedSkills.includes(s));
    assert.ok(engine.pc.imaginationUpgrades.includes(SNAPSHOTTERY));
    assert.equal(seededArgs.count, SHOWROOM_STOCK_QTY);

    const hState = homesFeature._state();
    assert.equal(hState.floors.upper.length, 2, 'house has 3 floors total (1F + 2 upper)');
    for (const cls of Object.keys(FURNITURE_CATALOG)) {
      assert.ok((hState.houseDecor.storage[cls] || 0) >= 20, `storage has >= 20 ${cls}`);
    }
    assert.ok((hState.houseDecor.storage.bag_trophycase_made || 0) >= 20);
    assert.ok((hState.houseDecor.storage.bag_furniture_refrigerator || 0) >= 20);
    assert.ok((hState.houseDecor.storage.glitchmas_tree || 0) >= 20);

    // Refuses to seed in multiplayer mode.
    assert.equal(seedShowroomSandbox({ mode: 'multiplayer' }).ok, false);
  });

  it('registers housingShowroomFeature before treehouseFeature and overrides treehouseHeld only when active', () => {
    const srIdx = FEATURES.findIndex((f) => f.id === SHOWROOM_FEATURE_ID);
    const thIdx = FEATURES.findIndex((f) => f.id === 'treehouse');
    assert.ok(srIdx >= 0, 'housingShowroomFeature registered in FEATURES');
    assert.ok(thIdx >= 0, 'treehouseFeature registered in FEATURES');
    assert.ok(srIdx < thIdx, 'housingShowroomFeature registered BEFORE treehouseFeature');

    // Inert by default: treehouseHeld returns null.
    assert.equal(housingShowroomFeature.treehouseHeld(), null);

    // Active: returns gf02 for hanging and gf07 for ground.
    _setShowroomTestState({ active: true, place: 'treehouse', treeLayout: 'hanging' });
    assert.equal(housingShowroomFeature.treehouseHeld()?.style, 'gf02');
    _setShowroomTestState({ active: true, place: 'treehouse', treeLayout: 'ground' });
    assert.equal(housingShowroomFeature.treehouseHeld()?.style, 'gf07');
  });

  it('switches cleanly across House Street, House 1F/2F/3F + frames, Tower Apt, Bog Apt (all 4 layouts), and Treehouse', async () => {
    const entered = [];
    const engine = {
      mode: 'solo',
      setData() {},
      save() {},
      playSound() {},
      refreshHomeScene() {},
      async enter(tsid, opts = {}) {
        entered.push({ tsid, opts });
        return homesFeature.prepareHomePlace(tsid, opts, this) !== false;
      },
    };

    // House Street
    assert.equal(await showroomEnterPlace({ place: 'street' }, engine), true);
    assert.equal(entered.at(-1).tsid, HOME_STREET_TSID);

    // House Interior 1F, 2F, 3F + Frames
    for (const [floor, frameStyle] of [[0, 'groddle'], [1, 'andra'], [2, 'firebog']]) {
      assert.equal(await showroomEnterPlace({ place: 'house', floor, frameStyle }, engine), true);
      assert.equal(entered.at(-1).tsid, HOME_INTERIOR_TSID);
      assert.equal(entered.at(-1).opts.homeFloor, floor);
      const st = homesFeature._state();
      assert.equal(st.floors.at, floor);
      const floorDecor = floor === 0 ? st.houseDecor : st.floors.upper[floor - 1];
      assert.equal(floorDecor.frameStyle || 'groddle', frameStyle);
    }

    // Tower Apt
    assert.equal(await showroomEnterPlace({ place: 'apartment' }, engine), true);
    assert.equal(entered.at(-1).tsid, HOME_APARTMENT_TSID);
    assert.equal(homesFeature._state().aptAt?.lot, 240);

    // Bog Apt: all 4 layouts
    for (const bogStyle of ['twin', 'stacked', 'grand', 'loft', 'den']) {
      assert.equal(await showroomEnterPlace({ place: 'bog', bogStyle }, engine), true);
      assert.equal(entered.at(-1).tsid, HOME_APARTMENT_TSID);
      assert.equal(homesFeature._state().aptAt?.lot, 101);
      assert.equal(homesFeature._state().aptDecor?.bogLayout, bogStyle);
    }

    // Treehouse: Hanging & Ground
    _setShowroomTestState({ active: true, place: 'treehouse', treeLayout: 'hanging' });
    assert.equal(await showroomEnterPlace({ place: 'treehouse', treeLayout: 'hanging' }, engine), true);
    assert.equal(entered.at(-1).tsid, HOME_TREEHOUSE_TSID);
    assert.equal(housingShowroomFeature.treehouseHeld()?.style, 'gf02');

    _setShowroomTestState({ active: true, place: 'treehouse', treeLayout: 'ground' });
    assert.equal(await showroomEnterPlace({ place: 'treehouse', treeLayout: 'ground' }, engine), true);
    assert.equal(entered.at(-1).tsid, HOME_TREEHOUSE_TSID);
    assert.equal(housingShowroomFeature.treehouseHeld()?.style, 'gf07');

    // Reset room clears placed pieces and restocks storage
    const st = homesFeature._state();
    st.decor.placed.push({ id: 9999, classTsid: 'furniture_chair', slot: 'floor', x: 300, y: 600 });
    st.houseDecor.storage.furniture_chair = 1;
    assert.equal(showroomResetRoom(engine, ['furniture_chair'], 20), true);
    assert.ok(!st.decor.placed.some((p) => p.id === 9999));
    assert.equal(st.houseDecor.storage.furniture_chair, 20);
  });
});

describe('Housing Style Showroom (#1536): Testers Lab entry points, bug report context, and clean copy', () => {
  it('exposes Housing Style Showroom in TESTER_LAB_PROTOTYPES and Blueprint Workbench with zero em/en-dashes', async () => {
    const proto = TESTER_LAB_PROTOTYPES.find((p) => p.id === 'housing-showroom');
    assert.ok(proto, 'housing-showroom prototype exists');
    assert.equal(proto.name, 'Housing Style Showroom');
    assert.ok(proto.extraLinks.length >= 4);
    for (const s of [proto.name, proto.desc, proto.tag, ...proto.extraLinks.map((l) => l.label)]) {
      assert.doesNotMatch(s, /[—–]/, `no em/en-dashes in: ${s}`);
    }
    for (const v of Object.values(SHOWROOM_TEXT)) {
      assert.doesNotMatch(String(v), /[—–]/, `no em/en-dashes in SHOWROOM_TEXT: ${v}`);
    }

    // Render Teleporter & Workbench modals in fake DOM for both online and solo modes.
    const prevDoc = globalThis.document;
    const { doc, body, findAll } = fakeDom();
    globalThis.document = doc;
    try {
      const onlineEngine = { mode: 'multiplayer', setData() {}, account: {} };
      openTeleporterModal(onlineEngine);
      const onlineLinks = findAll(body, (n) => n.attrs?.['data-tlab-showroom']);
      assert.ok(onlineLinks.length >= 4);
      assert.ok(onlineLinks.every((a) => a.attrs.href.includes('as=online') && a.attrs.target === '_blank'));

      openWorkbenchModal(onlineEngine);
      const wbOnline = findAll(body, (n) => n.attrs?.['data-tlab-open-showroom'] === '1');
      assert.equal(wbOnline.length, 1);
      assert.equal(wbOnline[0].textContent, 'Try in Housing Showroom');
      assert.equal(wbOnline[0].attrs.href, '/play/?showroom=house&as=online');
      assert.equal(wbOnline[0].attrs.target, '_blank');

      const soloEngine = { mode: 'solo', param: (k) => (k === 'qa' ? 'testerlab' : ''), setData() {} };
      openTeleporterModal(soloEngine);
      const soloLinks = findAll(body, (n) => n.attrs?.['data-tlab-showroom']);
      assert.ok(soloLinks.every((a) => !a.attrs.href.includes('as=online') && a.attrs.target === '_blank'));

      openWorkbenchModal(soloEngine);
      const wbSolo = findAll(body, (n) => n.attrs?.['data-tlab-open-showroom'] === '1');
      assert.equal(wbSolo.length, 1);
      assert.equal(wbSolo[0].attrs.href, '/play/?showroom=house');

      closeModal();
      await Promise.resolve();
      await Promise.resolve();
    } finally {
      globalThis.document = prevDoc;
    }
  });

  it('includes showroom:<place>/<detail> in bug report context', () => {
    assert.equal(showroomDetail({ place: 'bog', bogStyle: 'loft' }), 'loft');
    assert.equal(showroomDetail({ place: 'house', floor: 1, frameStyle: 'andra' }), '2F/andra');
    assert.equal(showroomDetail({ place: 'treehouse', treeLayout: 'ground' }), 'ground');
    assert.equal(showroomDetail({ place: 'street' }), '');

    const ctx = reportContext(
      { mode: 'solo', street: { tsid: HOME_APARTMENT_TSID, label: '101 Froughtful Villa Apartments' }, player: { x: 400, y: 500 } },
      [],
      { groddleShowroom: { state: () => ({ place: 'bog', detail: 'loft' }) } },
    );
    assert.match(ctx.panels, /showroom:bog\/loft/);
  });
});
