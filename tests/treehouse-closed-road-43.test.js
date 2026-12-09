/**
 * Austin 2026-12-09: "Fairgower Lane can start closed, then be unlocked after a street project (like live)."
 * Fairgower Lane (GCR103UREMK11MT) is street project 43, offered on GLI2V30ECRD1GAU; a fresh world keeps it
 * closed until it is built (js/open-roads.js). Fairgower Lane Treehouses are reached by its QUARTER signpost,
 * so while the road is closed for everyone nothing offers their lots: the listing (solo and the realtime
 * server's), the Groddle Gazette, the For Sale boards, a way in by teleport or following, the Map's line for
 * the block, and the "How do I get a treehouse?" guide says so. Once job 43 is built everything is as before.
 *
 * Run: node --test tests/treehouse-closed-road-43.test.js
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

const treehouse = await import('../public/js/treehouse.js?v=a11728f3');
const { TREEHOUSE_QUARTERS, TREEHOUSE_LOTS } = treehouse;
const { treehouseListing, listingDay, LISTING_EPOCH_MS, LISTING_DAY_MS } = await import('../public/js/treehouse-listing.js?v=b5c51d82');
const { gazettePage } = await import('../public/js/gazette.js?v=bccc23de');
const { treehouseFeature, resetTreehouseForTests, buyTreehouse } = await import('../public/js/features/treehouse-feature.js?v=3cd1bba4');
const { loadStreetData } = await import('../public/js/street-loader.js?v=9319d081');
const { HAS_SERVER, serverPath, SITE_DIR, skipWithoutSite } = await import('../tools/repos.mjs');
const { PHP, phpSkip } = await import('./php.js');
const { execFileSync } = await import('node:child_process');

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
  globalThis.fetch = fetchBefore;
});

const FAIRGOWER = 'GCR103UREMK11MT';
const FL_BLOCK = 'GTRFL1100BLOCK1';
const FL = TREEHOUSE_QUARTERS.find((q) => q.parent === FAIRGOWER);
const jobs = JSON.parse(readFileSync(join(root, 'public/assets/content/street-jobs.json'), 'utf8')).jobs;
const NOW = LISTING_EPOCH_MS + 38750 * LISTING_DAY_MS + 1000;
const DAY = listingDay(NOW);
const realNow = Date.now;
const settle = () => new Promise((r) => setTimeout(r, 0));
/** The world rule as street-jobs-feature streetLocked answers it: true while job 43 is not built, else null. */
const lockedWhile = (closed) => (tsid) => (closed && String(tsid).replace(/^L/, 'G') === FAIRGOWER ? true : null);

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

beforeEach(() => resetTreehouseForTests());

describe('Fairgower Lane is street project 43: closed in a fresh world, open once built', () => {
  it('job 43 builds Fairgower Lane, and is not built from the start', () => {
    assert.equal(jobs['43']?.kind, 'street');
    assert.equal(jobs['43']?.street, FAIRGOWER);
    assert.ok(!jobs['43']?.builtFromStart);
    assert.equal(FL?.label, 'Fairgower Lane Treehouses');
  });

  it("each quarter's parentProject is the street project that builds its parent street (none for the others)", () => {
    for (const q of TREEHOUSE_QUARTERS) {
      const job = Object.entries(jobs).find(([, j]) => j.kind === 'street' && j.street === q.parent && !j.builtFromStart)?.[0];
      assert.equal(q.parentProject, job, q.label);
      const block = JSON.parse(readFileSync(join(root, 'public/assets/streets', `${q.blocks[0].tsid}.json`), 'utf8'));
      assert.equal(block.quarter.project, job, `${q.label}'s block file says it (the site's Homes page reads it)`);
    }
  });

  it('the closed quarters are the ones whose parent street is closed for everyone', () => {
    assert.deepEqual(treehouse.closedTreehouseQuarters(lockedWhile(true)).map((q) => q.id), ['FL']);
    assert.deepEqual(treehouse.closedTreehouseQuarters(lockedWhile(false)), []);
    assert.deepEqual(treehouse.closedTreehouseQuarters(() => null), []);
  });

  it('the listing offers no Fairgower lot while the road is closed, every lot once it is built', () => {
    const shut = treehouseListing({ day: DAY, closed: [FL] });
    assert.ok(!shut.listed.some((r) => r.street === FL_BLOCK), 'no Fairgower lot for sale');
    assert.equal(shut.listed.length, TREEHOUSE_LOTS.length - 7);
    assert.equal(treehouseListing({ day: DAY }).listed.length, TREEHOUSE_LOTS.length);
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

  it('no way onto the block while the road is closed (teleport, following, the signpost); built, the way is open', async () => {
    const shut = await blockPage('GTRDW1100BLOCK1', { closed: true });
    for (const via of ['teleport', 'follow', 'signpost', 'door']) {
      const gate = treehouseFeature.travelGate(FL_BLOCK, shut, { via });
      assert.equal(gate?.ok, false, via);
      assert.match(gate.msg, /road to Fairgower Lane is still under construction/);
    }
    assert.equal(treehouseFeature.travelGate('GTRDW1100BLOCK1', shut, { via: 'teleport' }), null, "another quarter's block is open");
    assert.match(treehouseFeature.streetUnderConstruction(FL_BLOCK, shut)?.note || '', /under construction/, "the Map's line for the block");
    const open = await blockPage('GTRDW1100BLOCK1', { closed: false });
    assert.equal(treehouseFeature.travelGate(FL_BLOCK, open, { via: 'teleport' }), null);
    assert.equal(treehouseFeature.streetUnderConstruction(FL_BLOCK, open), null);
  });

  it('"How do I get a treehouse?" says Fairgower Lane Treehouses open when its street project is built', async () => {
    const { GUIDES } = await import('../tools/encyclopedia/guides.mjs');
    const guide = (Array.isArray(GUIDES) ? GUIDES : Object.values(GUIDES)).find((g) => g.slug === 'get-a-treehouse');
    const text = JSON.stringify(guide);
    assert.match(text, /Fairgower Lane is a street project/);
  });

  it("the site's Homes page says Fairgower Lane is a street project over its treehouses, and only there", { skip: skipWithoutSite || phpSkip() }, () => {
    const pub = join(root, 'public');
    const out = JSON.parse(execFileSync(PHP, ['-r', `foreach (["WordFilter", "Quarter", "HouseArt", "HomesMap", "HomesPages"] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\HomesMap; use Groddle\\Minn\\HomesPages;
      $pub = ${JSON.stringify(pub)};
      $places = HomesMap::placesFrom(json_decode(file_get_contents("$pub/assets/streets/index.json"), true)["streets"], fn ($f) => json_decode((string) @file_get_contents("$pub/$f"), true));
      $snap = HomesMap::build($places, [], 1764417600);
      $html = [];
      foreach ($snap["areas"] as $a) if ($a["kind"] === "treehouse") $html[$a["name"]] = HomesPages::treehouses($a, false, "/a/");
      echo json_encode($html);`], { maxBuffer: 1 << 26 }).toString());
    assert.deepEqual(Object.keys(out).sort(), ['Doon Way Treehouses', 'Fairgower Lane Treehouses', "Pasha's Place Treehouses", 'Tii Street Treehouses']);
    assert.match(out['Fairgower Lane Treehouses'], /Fairgower Lane is a street project: until its road is built, these treehouses are closed and none of them is for sale\./);
    for (const [name, html] of Object.entries(out)) if (name !== 'Fairgower Lane Treehouses') assert.doesNotMatch(html, /street project/, name);
  });

  it("the realtime server's quarters data knows each treehouse block's parent street", { skip: !HAS_SERVER && 'no groddle-afternoon-server clone beside the game' }, () => {
    const data = JSON.parse(readFileSync(serverPath('data', 'quarters.json'), 'utf8'));
    assert.equal(data.streets[FL_BLOCK]?.parent, FAIRGOWER);
  });
});
