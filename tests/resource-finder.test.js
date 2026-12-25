/**
 * Verification for Resource Finder (for everyone since 2026-12-19; it began in The Testers' Lab):
 * - finder.json catalog parity & verified CC0 icons on disk
 * - Search ranking, item-to-source, made-not-found, and 1-typo fuzzy suggestions
 * - Real Otterlane distance ranking (Open / Being built / Unreachable)
 * - Map + Route note + Item Info wiring (no Lab flag left: tests/resource-finder-for-everyone.test.js)
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { streetGraph, _useStreetGraph } from '../public/js/street-graph.js?v=f8e1e050';
import {
  FINDER_HARVEST_KEY,
  FINDER_KIND_ORDER,
  FINDER_TEXT,
  finderForItem,
  finderThingFromEvent,
  loadFinderHarvests,
  rankFinderStreets,
  recordFinderHarvest,
  searchFinder,
  streetHarvestStatus,
} from '../public/js/finder.js?v=d7b5b1ea';
import { GAME_DAY_MS } from '../public/js/game-day.js?v=7985047b';
import { currentStartTsid, finderFeature, openFindMode } from '../public/js/features/finder-feature.js?v=172c9dd3';
import { testerLabFeature } from '../public/js/features/tester-lab-feature.js?v=84117297';
import { TESTER_LAB_TSID, TESTER_LAB_MP_STREET } from '../public/js/tester-lab.js?v=2c033b96';
import { INTERROGATION_FALLBACK } from '../public/js/interrogation-room.js?v=f621c3b9';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const catalog = JSON.parse(readFileSync(join(pub, 'assets/content/finder.json'), 'utf8'));
const idx = JSON.parse(readFileSync(join(pub, 'assets/streets/index.json'), 'utf8'));
const rawGraph = JSON.parse(readFileSync(join(pub, 'assets/content/signpost-graph.json'), 'utf8'));
const DASH = /[—–]/;

describe('Resource Finder catalog & pure rules', () => {
  it('ships finder.json with 294 Metal Rock streets in 24 regions, butterflies, jellisac_clump, and verified CC0 icons on disk', () => {
    const metal = catalog.things.find((t) => t.id === 'rock_metal_1');
    assert.ok(metal);
    assert.equal(metal.streets.length, 294);
    // #1392: Butterfly uses flyingButterflies (was 0 streets) and Jellisac yields jellisac_clump.
    const butterfly = catalog.things.find((t) => t.id === 'npc_butterfly');
    assert.ok(butterfly && butterfly.streets.length > 500, `expected >500 Butterfly streets, got ${butterfly?.streets?.length}`);
    const jellisac = catalog.things.find((t) => t.id === 'jellisac');
    assert.ok(jellisac && jellisac.streets.length > 0);
    // #1447: capped resource node counts match populationForStreet().resourceNodeClasses (e.g. Fjarcke = 14).
    const fjarcke = jellisac.streets.find(([tsid]) => tsid === 'GTJ12E6VSFQ1V4E');
    assert.deepEqual(fjarcke, ['GTJ12E6VSFQ1V4E', 14]);
    // #1455: Gentle Island / Bag Vendor excluded from finder.json.
    assert.equal(catalog.things.some((t) => t.id === 'vendor_bags'), false);
    assert.equal(jellisac.gives[0]?.id, 'jellisac_clump');
    assert.ok(catalog.items.jellisac_clump?.sources?.includes('jellisac'));
    assert.equal(catalog.items.jellisac_mound, undefined);
    for (const th of catalog.things) {
      assert.ok(th.streets.length > 0, `thing ${th.id} has 0 streets`);
      assert.ok(existsSync(join(pub, th.icon)), `missing icon ${th.icon} for ${th.id}`);
    }
    for (const m of Object.values(catalog.made)) {
      assert.ok(existsSync(join(pub, m.icon)), `missing made icon ${m.icon}`);
    }
  });

  it('lists all indexed resources grouped by kind on empty query, raises search cap, and deduplicates exact item+thing matches (#1392)', () => {
    const empty = searchFinder(catalog, '');
    assert.equal(empty.hits.length, catalog.things.length, 'empty query includes all indexed resources');
    for (const mustHave of ['jellisac', 'mortar_barnacle', 'rock_sparkly_1', 'npc_butterfly']) {
      assert.ok(empty.hits.some((h) => h.id === mustHave), `empty dropdown includes ${mustHave}`);
    }
    // Verify grouped kind ordering
    let lastRank = -1;
    for (const h of empty.hits) {
      const rank = FINDER_KIND_ORDER.indexOf(h.thing.kind);
      assert.ok(rank >= lastRank, `expected kind order non-decreasing at ${h.id} (${h.thing.kind})`);
      lastRank = rank;
    }

    // Typed query is not capped to 6
    const shrines = searchFinder(catalog, 'shrine');
    assert.ok(shrines.hits.length >= 11, `expected >=11 shrines, got ${shrines.hits.length}`);

    // #1524: Shrine to Tii spells the Giant "Tii" while keeping shrine_ti / emblem_ti and matching both "ti" and "tii".
    const tii = catalog.things.find((t) => t.id === 'shrine_ti');
    assert.ok(tii, 'shrine_ti present in finder.json');
    assert.equal(tii.name, 'Shrine to Tii');
    assert.equal(tii.plural, 'Shrines to Tii');
    assert.match(tii.icon, /emblem_ti/);
    assert.ok(searchFinder(catalog, 'tii').hits.some((h) => h.id === 'shrine_ti'), 'query "tii" finds shrine_ti');
    assert.ok(searchFinder(catalog, 'ti').hits.some((h) => h.id === 'shrine_ti'), 'query "ti" finds shrine_ti');

    // Deduplicated exact item+thing matches: each thing.id appears at most once across thing + item hits
    for (const q of ['salmon', 'firefly', 'plank', 'metal rock', 'barnacle', 'ice', 'jellisac', 'jellisac clump', 'butterfly']) {
      const { hits } = searchFinder(catalog, q);
      assert.ok(hits.length > 0, `expected hits for "${q}"`);
      const nonMade = hits.filter((h) => h.type !== 'made').map((h) => h.thing?.id);
      assert.equal(new Set(nonMade).size, nonMade.length, `duplicate thing hits for "${q}": ${nonMade.join(', ')}`);
    }
  });

  it('inserts .rf-pin-layer before the GO circles and .map-you so finder pins never cover the red player star (#1392, #1706)', () => {
    const featSrc = readFileSync(join(pub, 'js/features/finder-feature.js'), 'utf8');
    assert.match(featSrc, /svg\.querySelector\('g\.map-hub-go'\)\s*\|\|\s*svg\.querySelector\('\.map-you'\)/);
    assert.match(featSrc, /svg\.insertBefore\(layer,\s*before\)/);
  });

  it('tracks per-street daily harvests and attaches Harvested today / Ready status badges (I511)', () => {
    assert.equal(finderThingFromEvent('nodes_mined:metal_rock'), 'rock_metal_1');
    assert.equal(finderThingFromEvent('rock_dullite_2:mine'), 'rock_dullite_1');
    assert.equal(finderThingFromEvent('trants_harvested:trant_fruit'), 'trant_fruit');
    assert.equal(finderThingFromEvent('completed_harvest:wood_tree'), 'wood_tree');
    assert.equal(finderThingFromEvent('jellisac:scoop'), 'jellisac');
    assert.equal(finderThingFromEvent('npc_butterfly:milk'), 'npc_butterfly');
    assert.equal(finderThingFromEvent('garden_harvest:tomato'), 'community_garden');
    assert.equal(finderThingFromEvent('movement:jumped'), null);

    const store = new Map();
    const storage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    };
    const now = Date.UTC(2026, 11, 15, 12, 0, 0);
    const otterlane = Object.entries(idx.streets).find(([, s]) => s.label === 'Otterlane')[0];
    const bmb = Object.entries(idx.streets).find(([, s]) => s.label === 'Blue Mountain Bore')[0];

    const h0 = loadFinderHarvests(now, storage);
    assert.equal(streetHarvestStatus(h0, bmb, 'rock_metal_1', { now }), 'ready');

    recordFinderHarvest(bmb, 'rock_metal_1', { now, storage });
    assert.ok(store.has(FINDER_HARVEST_KEY));
    const h1 = loadFinderHarvests(now, storage);
    assert.equal(streetHarvestStatus(h1, bmb, 'rock_metal_1', { now }), 'harvested');
    assert.equal(streetHarvestStatus(h1, bmb, 'rock_beryl_1', { now }), 'ready');

    // Resets automatically on the next game day
    const nextDay = now + GAME_DAY_MS + 1000;
    assert.equal(streetHarvestStatus(h1, bmb, 'rock_metal_1', { now: nextDay }), 'ready');
    const hNext = loadFinderHarvests(nextDay, storage);
    assert.deepEqual(hNext.streets, {});

    // rankFinderStreets populates harvestStatus for harvestable things and null for vendors
    const g = streetGraph(rawGraph, { closed: [] });
    const ranked = rankFinderStreets(catalog, 'rock_metal_1', { graph: g, fromTsid: otterlane, streetIndex: idx, harvests: h1, now });
    const bmbRow = ranked.open.find((r) => r.tsid === bmb);
    assert.equal(bmbRow?.harvestStatus, 'harvested');
    const otherRow = ranked.open.find((r) => r.tsid !== bmb);
    assert.equal(otherRow?.harvestStatus, 'ready');

    const vendorThing = catalog.things.find((t) => t.kind === 'Vendors');
    const vendorRanked = rankFinderStreets(catalog, vendorThing.id, { graph: g, fromTsid: otterlane, streetIndex: idx, harvests: h1, now });
    assert.equal(vendorRanked.open[0]?.harvestStatus, null);

    // finderFeature.onEvent records harvests on public streets and skips scenes
    const prevStorage = globalThis.localStorage;
    globalThis.localStorage = storage;
    try {
      store.clear();
      finderFeature.onEvent('jellisac:scoop', 1, { streetTsid: bmb, inScene: () => false });
      assert.equal(streetHarvestStatus(loadFinderHarvests(), bmb, 'jellisac'), 'harvested');
      finderFeature.onEvent('nodes_mined:beryl', 1, { streetTsid: bmb, inScene: () => true });
      assert.equal(streetHarvestStatus(loadFinderHarvests(), bmb, 'rock_beryl_1'), 'ready');
    } finally {
      globalThis.localStorage = prevStorage;
    }
  });

  it('searches things, yielded items, made-not-found, and 1-typo fuzzy suggestions', () => {
    const rMetal = searchFinder(catalog, 'metal rock');
    assert.equal(rMetal.hits[0]?.thing?.id, 'rock_metal_1');

    const rChunk = searchFinder(catalog, 'Chunk of Metal Rock');
    assert.equal(rChunk.hits[0]?.thing?.id, 'rock_metal_1');

    const rPlank = searchFinder(catalog, 'plank');
    assert.equal(rPlank.hits[0]?.thing?.id, 'wood_tree');

    const rMade = searchFinder(catalog, 'plain metal');
    assert.equal(rMade.hits[0]?.type, 'made');
    assert.equal(rMade.hits[0]?.thing?.id, 'rock_metal_1');

    const rTypo = searchFinder(catalog, 'metl');
    assert.equal(rTypo.hits.length, 0);
    assert.equal(rTypo.didYouMean?.id, 'rock_metal_1');
  });

  it('ranks Metal Rocks from Otterlane into Open vs Being built and resolves Item Info card lookup', () => {
    const otterlane = Object.entries(idx.streets).find(([, s]) => s.label === 'Otterlane')[0];
    const wickdoon = Object.entries(idx.streets).find(([, s]) => s.label === 'Wickdoon Mood')[0];
    const g = streetGraph(rawGraph, { closed: [wickdoon] });
    const ranked = rankFinderStreets(catalog, 'rock_metal_1', { graph: g, fromTsid: otterlane, streetIndex: idx });
    assert.equal(ranked.totalStreets, 294);
    assert.equal(ranked.totalRegions, 24);
    assert.equal(ranked.nearest?.label, 'Blue Mountain Bore');
    assert.equal(ranked.nearest?.hops, 4);
    assert.ok(ranked.building.some((r) => r.label === 'Wickdoon Mood'));

    const itemHit = finderForItem(catalog, 'metal_rock', { graph: g, fromTsid: otterlane, streetIndex: idx });
    assert.equal(itemHit?.thing?.id, 'rock_metal_1');
    assert.equal(itemHit?.nearest?.label, 'Blue Mountain Bore');
  });

  it('wires Map, route note, and Item Info cleanly with dash-free copy', () => {
    for (const [k, v] of Object.entries(FINDER_TEXT)) {
      if (typeof v === 'string') assert.doesNotMatch(v, DASH, `dash in FINDER_TEXT.${k}`);
    }
    assert.equal('readyTag' in FINDER_TEXT, false, '#1439: no misleading Ready tag');
    const foot = FINDER_TEXT.footer('Otterlane');
    assert.doesNotMatch(foot, DASH);
    assert.match(foot, /online streets are shared/);
    const idxSrc = readFileSync(join(pub, 'js/features/index.js'), 'utf8');
    assert.match(idxSrc, /finderFeature/);
    const itemSrc = readFileSync(join(pub, 'js/ui/item-info-window.js'), 'utf8');
    assert.match(itemSrc, /item-info-finder/);
    const routeSrc = readFileSync(join(pub, 'js/features/map-routes-feature.js'), 'utf8');
    assert.match(routeSrc, /findNote/);
  });

  it('#1489: resolves start street across apartments, lobbies, own/visited homes, subway, and Testers Lab', () => {
    const otterlane = Object.entries(idx.streets).find(([, s]) => s.label === 'Otterlane')[0];
    const g = streetGraph(rawGraph, { closed: [] });

    // 1. Apartment interior RH_HOME_APT in Froughtful Villa (GQF0100000001) -> parent road GTJ103U2KJK1BLG
    const inAptWayOut = {
      streetTsid: 'RH_HOME_APT',
      homeWayOut: () => ({ tsid: 'GQF0100000001', label: 'Froughtful Villa Apartments' }),
      homeContext: () => ({ inHome: true, room: 'apartment', wayOut: { tsid: 'GQF0100000001' } }),
    };
    assert.equal(currentStartTsid(inAptWayOut), 'GTJ103U2KJK1BLG');
    const aptRanked = rankFinderStreets(catalog, 'rock_metal_1', { graph: g, fromTsid: currentStartTsid(inAptWayOut), streetIndex: idx });
    assert.ok(aptRanked.open.length > 0, 'apartment resolves onto open roads instead of 0 open');
    assert.equal(aptRanked.nearest?.label, 'Switchback');
    assert.equal(aptRanked.nearest?.hops, 4);

    // 2. Apartment interior fallback via homeContext().wayOut when homeWayOut is absent
    const inAptCtxOnly = {
      streetTsid: 'RH_HOME_APT',
      homeContext: () => ({ inHome: true, room: 'apartment', wayOut: { tsid: 'GDOBRNDMU2V2Q34' } }),
    };
    assert.equal(currentStartTsid(inAptCtxOnly), 'GA5134UPLRU29OH', 'Gregarious Towers floor 2 maps to lobby road');

    // 3. Standing directly in apartment lobby GQF0100000001 (not inHome) -> parent road GTJ103U2KJK1BLG
    const inLobby = {
      streetTsid: 'GQF0100000001',
      homeWayOut: () => null,
      homeContext: () => ({ inHome: false, wayOut: { tsid: otterlane } }),
    };
    assert.equal(currentStartTsid(inLobby), 'GTJ103U2KJK1BLG');

    // 4. Own home (RH_HOME_EXT / RH_HOME_INT / RH_HOME_TREE)
    for (const homeTsid of ['RH_HOME_EXT', 'RH_HOME_INT', 'RH_HOME_TREE']) {
      const ownHome = {
        streetTsid: homeTsid,
        homeWayOut: () => ({ tsid: otterlane, label: 'Otterlane' }),
        homeContext: () => ({ inHome: true, wayOut: { tsid: otterlane } }),
      };
      assert.equal(currentStartTsid(ownHome), otterlane, homeTsid);
    }

    // 5. Visited home (MPH_*)
    const visitedHome = {
      streetTsid: 'MPH_buddy42_ext',
      homeWayOut: () => ({ tsid: otterlane, label: 'Otterlane' }),
      homeContext: () => ({ inHome: false, wayOut: { tsid: 'GLI2V0UN7RD1T2J' } }),
    };
    assert.equal(currentStartTsid(visitedHome), otterlane);

    // 6. Normal world street MUST ignore homeContext().wayOut when inHome is false
    const onStreet = {
      streetTsid: 'GTJ103U2KJK1BLG',
      homeWayOut: () => null,
      homeContext: () => ({ inHome: false, wayOut: { tsid: otterlane } }),
    };
    assert.equal(currentStartTsid(onStreet), 'GTJ103U2KJK1BLG');

    // 7. Testers' Lab mapStreet returns origin street (or fallback) and resolves through offMapStreet
    testerLabFeature._reset();
    try {
      const labFresh = { streetTsid: TESTER_LAB_TSID, streetIndex: idx };
      assert.equal(testerLabFeature.mapStreet(labFresh)?.tsid, INTERROGATION_FALLBACK.tsid);
      assert.equal(testerLabFeature.mapStreet({ streetTsid: TESTER_LAB_MP_STREET, streetIndex: idx })?.tsid, INTERROGATION_FALLBACK.tsid);
      assert.equal(testerLabFeature.mapStreet({ streetTsid: otterlane, streetIndex: idx }), null, 'null outside the Lab');

      const labFromLobby = {
        mode: 'solo',
        param: (k) => (k === 'qa' ? 'testerlab' : ''),
        streetTsid: 'GQF0100000001',
        street: { tsid: 'GQF0100000001', label: 'Froughtful Villa Apartments', hubId: '63', hubName: 'Shimla Mirch' },
        streetIndex: idx,
        player: { x: 200, y: 400 },
        enter: async (tsid) => { labFromLobby.streetTsid = tsid; return true; },
      };
      testerLabFeature.enterTesterLab(labFromLobby);
      labFromLobby.streetTsid = TESTER_LAB_TSID;
      assert.deepEqual(testerLabFeature.mapStreet(labFromLobby), { tsid: 'GTJ103U2KJK1BLG', hubId: '63' });
      const labEngineWithQuery = {
        streetTsid: TESTER_LAB_TSID,
        streetIndex: idx,
        query: (name, ...args) => (name === 'mapStreet' ? testerLabFeature.mapStreet(...args) : null),
      };
      assert.equal(currentStartTsid(labEngineWithQuery), 'GTJ103U2KJK1BLG');
    } finally {
      testerLabFeature._reset();
    }
  });

  it('#1489: refreshes Find bar and results list on street change, map reopen, and svgObs without looping', async () => {
    const otterlane = Object.entries(idx.streets).find(([, s]) => s.label === 'Otterlane')[0];
    const bmb = Object.entries(idx.streets).find(([, s]) => s.label === 'Blue Mountain Bore')[0];

    const observers = [];
    class FakeNode {
      constructor(tag) {
        this.tagName = tag.toUpperCase();
        this.children = [];
        this.parentElement = null;
        this.parentNode = null;
        this.dataset = {};
        this.style = {};
        this.attributes = {};
        this.hidden = false;
        this.className = '';
        this._text = '';
        this._html = '';
        this.offsetTop = 40;
        this.offsetLeft = 0;
        this.offsetHeight = 400;
        this.classList = {
          _set: new Set(),
          add: (...cs) => cs.forEach((c) => this.classList._set.add(c)),
          remove: (...cs) => cs.forEach((c) => this.classList._set.delete(c)),
          toggle: (c, f) => (f === undefined ? (this.classList._set.has(c) ? this.classList._set.delete(c) : this.classList._set.add(c)) : (f ? this.classList._set.add(c) : this.classList._set.delete(c))),
          contains: (c) => this.classList._set.has(c),
        };
      }
      set textContent(v) { this._text = String(v ?? ''); this.children = []; }
      get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
      set innerHTML(v) { this._html = String(v ?? ''); this._text = this._html.replace(/<[^>]+>/g, ''); this.children = []; }
      get innerHTML() { return this._html; }
      get nextSibling() {
        const siblings = this.parentElement?.children || [];
        const i = siblings.indexOf(this);
        return i >= 0 ? siblings[i + 1] || null : null;
      }
      setAttribute(k, v) { this.attributes[k] = String(v); if (k === 'class') this.className = String(v); }
      getAttribute(k) { return this.attributes[k] ?? null; }
      addEventListener() {}
      getBoundingClientRect() { return { left: 10, bottom: 40, width: 240, height: 30 }; }
      appendChild(c) {
        if (c && typeof c === 'object') {
          c.parentElement = this;
          c.parentNode = this;
          this.children.push(c);
        }
        return c;
      }
      append(...nodes) { for (const n of nodes) this.appendChild(n); }
      prepend(c) { c.parentElement = this; c.parentNode = this; this.children.unshift(c); return c; }
      insertBefore(c, ref) {
        c.parentElement = this;
        c.parentNode = this;
        const i = this.children.indexOf(ref);
        if (i >= 0) this.children.splice(i, 0, c);
        else this.children.push(c);
        return c;
      }
      replaceChildren(...nodes) { this.children = []; this._text = ''; this._html = ''; for (const n of nodes) this.appendChild(n); }
      remove() {
        const list = this.parentElement?.children;
        if (list) { const i = list.indexOf(this); if (i >= 0) list.splice(i, 1); }
        this.parentElement = null;
        this.parentNode = null;
      }
      _matches(sel) {
        if (sel === '[data-rf-head-btn]') return this.dataset.rfHeadBtn === '1';
        if (sel === '[data-rf-bar]') return this.dataset.rfBar === '1';
        if (sel === '[data-rf-list]') return this.dataset.rfList === '1';
        if (sel === '.map-head') return this.className.includes('map-head');
        if (sel === '.map-card') return this.className.includes('map-card');
        if (sel === '.rf-nearest-btn') return this.className.includes('rf-nearest-btn');
        if (sel === '.rf-foot') return this.className.includes('rf-foot');
        if (sel === '.rf-pin-layer') return this.className.includes('rf-pin-layer');
        if (sel === '.rf-pin') return this.className.includes('rf-pin');
        if (sel === '.rf-search-input') return this.className.includes('rf-search-input');
        if (sel === '.rf-x') return this.className.split(/\s+/).includes('rf-x');
        return false;
      }
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const c of n.children || []) {
            if (c._matches?.(sel)) out.push(c);
            walk(c);
          }
        };
        walk(this);
        return out;
      }
    }

    const head = new FakeNode('div'); head.className = 'map-head';
    const canvas = new FakeNode('div'); canvas.id = 'map-canvas';
    const svg = new FakeNode('svg'); canvas.appendChild(svg);
    const card = new FakeNode('div'); card.className = 'map-card';
    card.appendChild(head);
    card.appendChild(canvas);
    const panel = new FakeNode('div'); panel.id = 'map-panel';
    panel.appendChild(card);

    const prevDoc = globalThis.document;
    const prevWin = globalThis.window;
    const prevMO = globalThis.MutationObserver;
    const prevGCS = globalThis.getComputedStyle;
    const prevRAF = globalThis.requestAnimationFrame;

    globalThis.document = {
      head: new FakeNode('head'),
      getElementById: (id) => (id === 'map-panel' ? panel : id === 'map-canvas' ? canvas : null),
      createElement: (tag) => new FakeNode(tag),
      createElementNS: (_ns, tag) => new FakeNode(tag),
      createTextNode: (t) => ({ textContent: String(t) }),
      querySelector: (sel) => (sel === '#map-canvas svg' ? svg : null),
      querySelectorAll: (sel) => (sel === '#map-canvas svg .rf-pin' ? svg.querySelectorAll('.rf-pin') : []),
      addEventListener() {},
    };
    globalThis.window = { innerWidth: 1280, innerHeight: 800, addEventListener() {}, dispatchEvent() {} };
    globalThis.getComputedStyle = () => ({ position: 'relative' });
    globalThis.requestAnimationFrame = () => 0;
    globalThis.MutationObserver = class {
      constructor(cb) { this.cb = cb; this.target = null; observers.push(this); }
      observe(target) { this.target = target; }
      disconnect() { this.disconnected = true; }
    };

    try {
      finderFeature._reset();
      finderFeature._useCatalog(catalog);
      _useStreetGraph(rawGraph);

      const engine = {
        started: true,
        mode: 'solo',
        param: (k) => (k === 'finder' ? '1' : ''),
        streetTsid: 'RH_HOME_APT',
        streetIndex: idx,
        homeWayOut: () => ({ tsid: 'GQF0100000001' }),
        homeContext: () => ({ inHome: true, wayOut: { tsid: 'GQF0100000001' } }),
        openMap: async () => { panel.hidden = false; },
      };

      finderFeature.onTick(16, Date.now(), engine);
      const mapObs = observers.find((o) => o.target === panel);
      const svgObs = observers.find((o) => o.target === canvas);
      assert.ok(mapObs && svgObs, 'mapObserver and svgObserver attached');

      // 1. Open Find mode inside apartment -> resolves to GTJ103U2KJK1BLG (Switchback · 4 streets)
      await openFindMode(engine, { thingId: 'rock_metal_1' });
      assert.equal(finderFeature._state().lastRenderedStreet, 'GTJ103U2KJK1BLG');
      assert.match(panel.querySelector('.rf-nearest-btn')?.textContent || '', /Switchback · 4 streets/);
      assert.match(panel.querySelector('.rf-foot')?.textContent || '', new RegExp(idx.streets.GTJ103U2KJK1BLG.label));

      // #1499: .rf-x is an explicitly labeled pill button, distinct from the bare × map close button
      const closeBtn = panel.querySelector('.rf-x');
      assert.ok(closeBtn, '.rf-x button is rendered in the Find bar');
      assert.equal(closeBtn.getAttribute('aria-label'), 'Close Find mode');
      assert.equal(closeBtn.textContent.trim(), FINDER_TEXT.exitFind);
      assert.notEqual(closeBtn.textContent.trim(), '×', '.rf-x must not be a bare ×');
      assert.doesNotMatch(closeBtn.textContent, DASH);

      // 2. Walk to Otterlane -> onStreetEnter immediately refreshes bar & sidebar
      engine.streetTsid = otterlane;
      engine.homeWayOut = () => null;
      engine.homeContext = () => ({ inHome: false, wayOut: { tsid: 'GQF0100000001' } });
      finderFeature.onStreetEnter({ tsid: otterlane }, engine);
      assert.equal(finderFeature._state().lastRenderedStreet, otterlane);
      assert.match(panel.querySelector('.rf-nearest-btn')?.textContent || '', /Wickdoon Mood · 2 streets/);
      assert.match(panel.querySelector('.rf-foot')?.textContent || '', /Otterlane/);

      // 3. Reopening #map-panel on a new street (Blue Mountain Bore) refreshes Find UI automatically
      panel.hidden = true;
      engine.streetTsid = bmb;
      panel.hidden = false;
      mapObs.cb();
      await Promise.resolve();
      await Promise.resolve();
      assert.equal(finderFeature._state().lastRenderedStreet, bmb);
      assert.match(panel.querySelector('.rf-nearest-btn')?.textContent || '', /Blue Mountain Bore · Here/);
      assert.match(panel.querySelector('.rf-foot')?.textContent || '', /Blue Mountain Bore/);

      // 4. svgObs does NOT re-render bar on same street (prevents loops), DOES re-render when start street changes
      const bar = panel.querySelector('[data-rf-bar]');
      let replaceCalls = 0;
      const origReplace = bar.replaceChildren.bind(bar);
      bar.replaceChildren = (...a) => { replaceCalls += 1; return origReplace(...a); };

      svgObs.cb();
      assert.equal(replaceCalls, 0, 'svgObs skips renderFindUi when start street unchanged');

      engine.streetTsid = otterlane;
      svgObs.cb();
      assert.equal(replaceCalls, 1, 'svgObs re-renders once when start street changed');
      assert.equal(finderFeature._state().lastRenderedStreet, otterlane);

      svgObs.cb();
      assert.equal(replaceCalls, 1, 'subsequent svgObs on same street does not loop');
    } finally {
      finderFeature._reset();
      globalThis.document = prevDoc;
      globalThis.window = prevWin;
      globalThis.MutationObserver = prevMO;
      globalThis.getComputedStyle = prevGCS;
      globalThis.requestAnimationFrame = prevRAF;
    }
  });
});
