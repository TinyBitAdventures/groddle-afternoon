/**
 * Austin 2026-12-09: a home quarter closes with its parent street's project, one rule (js/home-quarter-road.js) for
 * the treehouse quarters and the Quarters alike. Fairgower Lane (job 43, offered on GLI2V30ECRD1GAU), Mien Evoke
 * (job 300) and Isalan Interval (job 284) are street projects, closed in a fresh world until built (js/open-roads.js;
 * all three are built on live). While a parent is closed for everyone nothing offers its quarter's lots: the
 * treehouse listing (solo and the realtime server's), the Groddle Gazette, the For Sale boards and houses, a
 * purchase, a way in by teleport, following or the signpost, and the Map's line for a block names the road. A trip
 * home, and your own home's block, are never refused. Once built everything is as before. The site's Homes page has
 * no world state, so it says nothing of the road (the in-game Homes, Map and Gazette do).
 *
 * Run: node --test tests/home-quarter-closed-road.test.js
 */
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Display, FakeEl, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
const root = join(import.meta.dirname, '..');
const fetchBefore = globalThis.fetch;
globalThis.fetch = async (url) => {
  const path = String(url).split('?')[0].replace(/^.*?assets\//, 'assets/');
  try {
    const body = readFileSync(join(root, 'public', path), 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body };
  } catch {
    return { ok: false, status: 404, json: async () => null, text: async () => '' };
  }
};

const treehouse = await import('../public/js/treehouse.js?v=fa707e58');
const road = await import('../public/js/home-quarter-road.js?v=adc359fe');
const { QUARTERS, QUARTER_TEXT } = await import('../public/js/quarter.js?v=73dca239');
const { quarterFeature, _resetQuarter } = await import('../public/js/features/quarter-feature.js?v=759da0ec');
const { TREEHOUSE_QUARTERS, TREEHOUSE_LOTS } = treehouse;
const { treehouseListing, listingDay, LISTING_EPOCH_MS, LISTING_DAY_MS } = await import('../public/js/treehouse-listing.js?v=64292848');
const { gazettePage } = await import('../public/js/gazette.js?v=baa2adef');
const { treehouseFeature, resetTreehouseForTests, buyTreehouse } = await import('../public/js/features/treehouse-feature.js?v=e9ccc9c8');
const { loadStreetData } = await import('../public/js/street-loader.js?v=cb1145ad');
const { HAS_SERVER, serverPath, SITE_DIR, skipWithoutSite } = await import('../tools/repos.mjs');
const { PHP, phpSkip } = await import('./php.js');
const { execFileSync } = await import('node:child_process');

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
  globalThis.fetch = fetchBefore;
});

const FAIRGOWER = 'GCR103UREMK11MT';
const MIEN_EVOKE = 'GHVLCNLR783251B';
const ISALAN = 'GCR137T2HK123RR';
const FL_BLOCK = 'GTRFL1100BLOCK1';
const FL = TREEHOUSE_QUARTERS.find((q) => q.parent === FAIRGOWER);
const ME = QUARTERS.find((q) => q.parent === MIEN_EVOKE);
const II = QUARTERS.find((q) => q.parent === ISALAN);
/** The three parents that are street projects: their job, their quarter, a block of it. */
const PARENTS = [
  { job: '43', parent: FAIRGOWER, label: 'Fairgower Lane', quarter: FL, block: FL_BLOCK, words: 'so Fairgower Lane Treehouses are not open yet. They open when the road is built.' },
  { job: '300', parent: MIEN_EVOKE, label: 'Mien Evoke', quarter: ME, block: 'GQRME1100BLOCK1', words: 'so Mien Evoke Quarter is not open yet. It opens when the road is built.' },
  { job: '284', parent: ISALAN, label: 'Isalan Interval', quarter: II, block: 'GQRII1200BLOCK1', words: 'so Isalan Interval Quarter is not open yet. It opens when the road is built.' },
];
const PROJECT_PARENTS = new Set(PARENTS.map((p) => p.parent));
const jobs = JSON.parse(readFileSync(join(root, 'public/assets/content/street-jobs.json'), 'utf8')).jobs;
const NOW = LISTING_EPOCH_MS + 38750 * LISTING_DAY_MS + 1000;
const DAY = listingDay(NOW);
const realNow = Date.now;
const settle = () => new Promise((r) => setTimeout(r, 0));
/** The world rule as street-jobs-feature streetLocked answers it: true while jobs 43, 284 and 300 are not built, else null. */
const lockedWhile = (closed) => (tsid) => (closed && PROJECT_PARENTS.has(String(tsid).replace(/^L/, 'G')) ? true : null);

async function blockPage(tsid, { closed }) {
  const street = await loadStreetData(tsid);
  const targets = new Set();
  const log = { data: {}, toasts: [] };
  const locked = lockedWhile(closed);
  const e = {
    mode: 'solo', started: true, PIXI: testPixi, entityLayer: new Display(), street, streetTsid: tsid, log,
    player: { x: 0, y: 0, vx: 0, vy: 0 },
    pc: { currants: 5000 },
    inv: {},
    param: () => null,
    setData: (k, v) => { log.data[k] = v; },
    save() {},
    toast: (t) => log.toasts.push(t),
    pushActivity() {},
    playSound() {},
    updateHud() {},
    refreshPack() {},
    busy: () => false,
    acting: () => false,
    homeContext: () => ({ inHome: false, owned: true }),
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    targets,
    scriptedDialogue: (o) => o.onComplete(),
    query: (hook, ...args) => {
      if (hook === 'streetLocked') return locked(args[0]);
      if (hook === 'treehouseGiveBack') return { ok: true };
      return null;
    },
  };
  treehouseFeature.init(e);
  treehouseFeature.restore(undefined, e);
  treehouseFeature.onStreetEnter(street, e);
  await settle();
  await settle();
  return e;
}
const doors = (e) => [...e.targets].filter((t) => t.classId === 'treehouse_door');

/** A Quarter block's page, solo (quarter-feature), with the world rule; `held` is a save's Quarter slice. */
async function quarterPage(tsid, { closed, held } = {}) {
  const street = await loadStreetData(tsid);
  const targets = new Set();
  const log = { toasts: [] };
  const locked = lockedWhile(closed);
  const e = {
    mode: 'solo', started: true, PIXI: testPixi, entityLayer: new Display(), street, streetTsid: tsid, log, targets,
    pc: { name: 'Ur', currants: 100000 },
    setData() {},
    param: () => null,
    save() {},
    toast: (t) => log.toasts.push(t),
    pushActivity() {},
    updateHud() {},
    homeContext: () => ({ owned: true, style: 'meadow', house: { chassis: 'frog', config: {}, facingRight: false } }),
    homeTravel: () => Promise.resolve(true),
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    query: (hook, ...args) => (hook === 'streetLocked' ? locked(args[0]) : null),
  };
  quarterFeature.restore(held, e);
  quarterFeature.onStreetEnter(street, e);
  return e;
}
const lotTarget = (e, lot) => [...e.targets].find((t) => t.quarterLot === lot);

beforeEach(() => resetTreehouseForTests());

describe('a home quarter closes with its parent street project (Fairgower Lane 43, Mien Evoke 300, Isalan Interval 284)', () => {
  it('jobs 43, 300 and 284 build the three parents and are not built from the start; later Bog/Bortola quarters also have project parents', () => {
    for (const p of PARENTS) {
      assert.equal(jobs[p.job]?.kind, 'street', p.job);
      assert.equal(jobs[p.job]?.street, p.parent, p.job);
      assert.ok(!jobs[p.job]?.builtFromStart, p.job);
      assert.equal(p.quarter?.parentLabel, p.label);
    }
    const projectParents = road.HOME_QUARTERS.filter((q) => Object.values(jobs).some((j) => j.kind === 'street' && j.street === q.parent && !j.builtFromStart));
    assert.deepEqual(projectParents.map((q) => q.id), ['FL', 'VB', 'ME', 'II', 'AM', 'FV', 'AV', 'OV', 'CV']);
  });

  it('one rule: the closed quarters are the ones whose parent street is closed for everyone, of either kind', () => {
    assert.deepEqual(road.closedHomeQuarters(lockedWhile(true)).map((q) => q.id), ['FL', 'ME', 'II']);
    assert.deepEqual(road.closedHomeQuarters(lockedWhile(true), 'treehouse').map((q) => q.id), ['FL']);
    assert.deepEqual(road.closedHomeQuarters(lockedWhile(true), 'quarter').map((q) => q.id), ['ME', 'II']);
    assert.deepEqual(road.closedHomeQuarters(lockedWhile(false)), []);
    assert.deepEqual(road.closedHomeQuarters(() => null), []);
    for (const p of PARENTS) {
      assert.equal(road.closedHomeQuarterOf(p.block, lockedWhile(true)), p.quarter, p.block);
      assert.equal(road.closedHomeQuarterOf(`L${p.block.slice(1)}`, lockedWhile(true)), p.quarter, 'either tsid prefix');
      assert.equal(road.closedHomeQuarterOf(p.block, lockedWhile(false)), null);
      assert.equal(road.closedRoadText(p.quarter), `The road to ${p.label} is still under construction, ${p.words}`);
    }
    assert.equal(road.closedHomeQuarterOf('GQRMM1100BLOCK1', lockedWhile(true)), null, 'Marylpole Mount is no project');
    assert.equal(road.closedHomeQuarterOf(FAIRGOWER, lockedWhile(true)), null, 'a parent street is not a block');
  });

  it('the treehouse quarters and the Quarters use the one rule, not copies of it', () => {
    const src = (p) => readFileSync(join(root, 'public', p), 'utf8');
    for (const f of ['js/features/treehouse-feature.js', 'js/features/quarter-feature.js']) {
      assert.match(src(f), /from '\.\.\/home-quarter-road\.js\?v=[0-9a-f]+'/, f);
      assert.doesNotMatch(src(f), /still under construction/, `${f} has no words of its own`);
    }
    assert.match(src('js/gazette.js'), /closedRoadText\(q\)/);
    assert.doesNotMatch(src('js/treehouse.js'), /closedTreehouseQuarters|still under construction/);
  });

  it('the listing offers no Fairgower lot while the road is closed, every lot once it is built', () => {
    const shut = treehouseListing({ day: DAY, closed: [FL] });
    assert.ok(!shut.listed.some((r) => r.street === FL_BLOCK), 'no Fairgower lot for sale');
    assert.equal(shut.listed.length, TREEHOUSE_LOTS.length - 12 - 7); // the 3100 block's twelve sell later
    assert.equal(treehouseListing({ day: DAY }).listed.length, TREEHOUSE_LOTS.length - 12);
  });

  it("the Gazette prints no Fairgower lot and says the road isn't open yet; built, it prints them", () => {
    const shut = gazettePage({ listing: treehouseListing({ day: DAY, closed: [FL] }), closed: [FL] }).body;
    assert.doesNotMatch(shut, /\d{4} Fairgower Lane Treehouses: for sale/);
    assert.match(shut, /The road to Fairgower Lane is still under construction/);
    assert.doesNotMatch(shut.split('\n')[0], /Fairgower Lane/, 'the lead names only the quarters open now');
    const open = gazettePage({ listing: treehouseListing({ day: DAY }) }).body;
    assert.match(open, /1105 Fairgower Lane Treehouses: for sale/);
    assert.doesNotMatch(open, /under construction/);
    assert.match(open.split('\n')[0], /Fairgower Lane/);
  });

  describe('on the block (solo)', () => {
    beforeEach(() => { Date.now = () => NOW; });
    after(() => { Date.now = realNow; });

    it('closed: no For Sale board, the purchase is refused with the road words, and the feature lists no Fairgower lot', async () => {
      const e = await blockPage(FL_BLOCK, { closed: true });
      assert.ok(doors(e).length === 7 && doors(e).every((d) => !d.state.sale), 'no lot shows its For Sale board');
      buyTreehouse(e, 1125);
      await settle();
      assert.equal(treehouseFeature.treehouseHeld(e), null);
      assert.ok(e.log.toasts.some((t) => /road to Fairgower Lane is still under construction/.test(t)), e.log.toasts.join(' | '));
      assert.ok(!treehouseFeature.treehouseListing(e).listed.some((r) => r.street === FL_BLOCK));
      assert.deepEqual(treehouseFeature.treehouseClosedQuarters(e).map((q) => q.id), ['FL']);
    });

    it('built: the lots are for sale and one can be bought', async () => {
      const e = await blockPage(FL_BLOCK, { closed: false });
      assert.ok(doors(e).every((d) => d.state.sale));
      buyTreehouse(e, 1125);
      await settle();
      assert.equal(treehouseFeature.treehouseHeld(e)?.street, FL_BLOCK);
    });
  });

  describe('on a Quarter block (solo): Mien Evoke Quarter and Isalan Interval Quarter', () => {
    beforeEach(() => _resetQuarter());

    for (const p of PARENTS.slice(1)) {
      it(`${p.quarter.name} closed: no For Sale house, the purchase refused with the road words; built, it sells`, async () => {
        const e = await quarterPage(p.block, { closed: true });
        const lot = e.street.quarter.lots[0].lot;
        const t = lotTarget(e, lot);
        assert.equal(t.subtitle, '', 'not shown for sale');
        assert.doesNotMatch(String(t.sprite?.texture?.label || t.sprite?.texture?.source?.label || ''), /sign/);
        const [verb] = quarterFeature.verbsFor(t, e);
        assert.equal(verb.id, 'quarter_claim');
        assert.equal(verb.enabled, false);
        assert.equal(verb.reason, `The road to ${p.label} is still under construction, ${p.words}`);
        quarterFeature.runVerb(t, 'quarter_claim', e);
        assert.equal(e.log.toasts.at(-1), verb.reason);
        assert.equal(quarterFeature.save()?.street, undefined, 'nothing bought');
        _resetQuarter();
        const open = await quarterPage(p.block, { closed: false });
        assert.equal(lotTarget(open, lot).subtitle, QUARTER_TEXT.forSale);
        quarterFeature.runVerb(lotTarget(open, lot), 'quarter_claim', open);
        assert.equal(quarterFeature.save()?.street, p.block);
      });
    }

    it('a Quarter with no project parent (Marylpole Mount) sells while the three roads are closed', async () => {
      const e = await quarterPage('GQRMM1100BLOCK1', { closed: true });
      assert.equal(quarterFeature.verbsFor(lotTarget(e, 1105), e)[0].enabled, true);
    });
  });

  it('no way onto a closed block (teleport, following, the signpost, a door) for any of the three; built, the way is open', async () => {
    const treeShut = await blockPage('GTRDW1100BLOCK1', { closed: true });
    _resetQuarter();
    const quarterShut = await quarterPage('GQRMM1100BLOCK1', { closed: true });
    const gate = (p, e, meta) => (p.quarter === FL ? treehouseFeature : quarterFeature).travelGate(p.block, p.quarter === FL ? treeShut : quarterShut, meta);
    for (const p of PARENTS) {
      for (const via of ['teleport', 'follow', 'signpost', 'door']) {
        const g = gate(p, null, { via });
        assert.equal(g?.ok, false, `${p.block} ${via}`);
        assert.equal(g.msg, `The road to ${p.label} is still under construction, ${p.words}`);
      }
      assert.equal(gate(p, null, { via: 'home' }), null, `${p.block}: a trip home is never refused`);
      const feature = p.quarter === FL ? treehouseFeature : quarterFeature;
      const e = p.quarter === FL ? treeShut : quarterShut;
      assert.match(feature.streetUnderConstruction(p.block, e)?.note || '', /under construction/, `${p.block}: the Map's line`);
      // Each feature answers only for its own kind of block.
      assert.equal((p.quarter === FL ? quarterFeature : treehouseFeature).travelGate(p.block, e, { via: 'teleport' }), null);
    }
    assert.equal(treehouseFeature.travelGate('GTRDW1100BLOCK1', treeShut, { via: 'teleport' }), null, "an open quarter's block");
    assert.equal(quarterFeature.travelGate('GQRMM1100BLOCK1', quarterShut, { via: 'teleport' }), null, 'Marylpole Mount Quarter is open');
    const treeOpen = await blockPage('GTRDW1100BLOCK1', { closed: false });
    _resetQuarter();
    const quarterOpen = await quarterPage('GQRMM1100BLOCK1', { closed: false });
    for (const p of PARENTS) {
      const [f, e] = p.quarter === FL ? [treehouseFeature, treeOpen] : [quarterFeature, quarterOpen];
      assert.equal(f.travelGate(p.block, e, { via: 'teleport' }), null, p.block);
      assert.equal(f.streetUnderConstruction(p.block, e), null, p.block);
    }
  });

  it('your own lot on a closed Quarter block is never refused (a save from before the road closed)', async () => {
    _resetQuarter();
    const e = await quarterPage('GQRMM1100BLOCK1', { closed: true, held: { street: 'GQRME1100BLOCK1', lot: 1135 } });
    assert.equal(quarterFeature.travelGate('GQRME1100BLOCK1', e, { via: 'teleport' }), null, 'your lot\'s block');
    assert.equal(quarterFeature.travelGate('LQRME1100BLOCK1', e, { via: 'signpost' }), null, 'either tsid prefix');
    assert.equal(quarterFeature.travelGate('GQRII1100BLOCK1', e, { via: 'teleport' })?.ok, false, 'another closed block is still closed');
  });

  it('"How do I get a treehouse?" says the treehouses on Fairgower Lane and Vuos Bosca open when their street projects are built', async () => {
    const { GUIDES } = await import('../tools/encyclopedia/guides.mjs');
    const guide = (Array.isArray(GUIDES) ? GUIDES : Object.values(GUIDES)).find((g) => g.slug === 'get-a-treehouse');
    const text = JSON.stringify(guide);
    assert.match(text, /Fairgower Lane and Vuos Bosca are street projects/);
  });

  it("the site's Homes page says nothing of a road: the site has no world state (job 43 is built on live)", { skip: skipWithoutSite || phpSkip() }, () => {
    const pub = join(root, 'public');
    const out = JSON.parse(execFileSync(PHP, ['-r', `foreach (["WordFilter", "Quarter", "HouseArt", "HomesMap", "HomesScenes", "HomesPages"] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\HomesMap; use Groddle\\Minn\\HomesPages;
      $pub = ${JSON.stringify(pub)};
      $places = HomesMap::placesFrom(json_decode(file_get_contents("$pub/assets/streets/index.json"), true)["streets"], fn ($f) => json_decode((string) @file_get_contents("$pub/$f"), true));
      $snap = HomesMap::build($places, [], 1764417600);
      $html = [];
      foreach ($snap["areas"] as $a) if ($a["kind"] === "treehouse") $html[$a["name"]] = HomesPages::treehouses($a, false, "/a/");
      echo json_encode($html);`], { maxBuffer: 1 << 26 }).toString());
    assert.deepEqual(Object.keys(out).sort(), ['Doon Way Treehouses', 'Fairgower Lane Treehouses', "Pasha's Place Treehouses", 'Tii Street Treehouses', 'Vuos Bosca Treehouses']);
    for (const [name, html] of Object.entries(out)) assert.doesNotMatch(html, /street project|under construction|homes-road-note/, name);
    for (const p of PARENTS) {
      const block = JSON.parse(readFileSync(join(root, 'public/assets/streets', `${p.block}.json`), 'utf8'));
      assert.equal(block.quarter.project, undefined, `${p.block}: no project field for pages without world state`);
    }
  });

  it("the realtime server's quarters data knows each block's parent street and the two labels for the road words", { skip: !HAS_SERVER && 'no groddle-afternoon-server clone beside the game' }, () => {
    const data = JSON.parse(readFileSync(serverPath('data', 'quarters.json'), 'utf8'));
    for (const p of PARENTS) {
      for (const b of p.quarter.blocks) {
        const row = data.streets[b.tsid];
        assert.deepEqual([row?.parent, row?.parentLabel, row?.quarterLabel], [p.parent, p.label, road.homeQuarterLabel(p.quarter)], b.tsid);
      }
    }
  });
});
