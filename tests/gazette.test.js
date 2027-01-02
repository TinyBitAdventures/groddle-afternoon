/**
 * The Groddle Gazette (lane treehome1206, ours; Austin 2026-12-06: "the random paper to actually acquire a
 * treehouse and also the random place to look for the location of the random paper"): js/gazette.js (the
 * spots, the day's pick, the page), features/gazette-feature.js (the copy on its street, the pack, the
 * loading card's tip), features/treehouse-feature.js buyWhy 'paper'.
 *
 * Run: node --test tests/gazette.test.js
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Display, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite }, { get: (t, k) => (k in t ? t[k] : fakePixi[k]) });
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };

const root = join(import.meta.dirname, '..');
const street = (tsid) => JSON.parse(readFileSync(join(root, 'public/assets/streets', `${tsid.replace(/^L/, 'G')}.json`), 'utf8'));

const { GAZETTE_CLASS, GAZETTE_HUBS, GAZETTE_SPOTS, GAZETTE_TEXT, gazetteDay, gazettePage, gazetteSpot, gazetteTagDay, hasTodaysGazette } = await import('../public/js/gazette.js?v=baa2adef');
const { gazetteFeature, resetGazetteForTests, GAZETTE_SPOT_CLASS } = await import('../public/js/features/gazette-feature.js?v=33aa92a1');
const { LISTING_SEEDS, listingDayEnds, treehouseListing } = await import('../public/js/treehouse-listing.js?v=64292848');
const { TREEHOUSE_QUARTER, TREEHOUSE_BLOCKS, TREEHOUSE_LOTS, treehouseQuarterOf } = await import('../public/js/treehouse.js?v=fa707e58');
const { floorYAt } = await import('../public/js/treehouse-quarter.js?v=823d8e20');
const { ITEM_CATALOG, addItem, countItem } = await import('../public/js/inventory.js?v=f2b875a0');
const { bindToolInventory, copyTags, createToolConditionState, setCopyTag } = await import('../public/js/tools.js?v=b7d8e78e');

const INDEX = JSON.parse(readFileSync(join(root, 'public/assets/streets/index.json'), 'utf8')).streets;

/** A page's engine on a street (`mode` 'solo' or 'multiplayer'). */
function engineOn(tsid, { mode = 'solo', query = null } = {}) {
  const targets = new Set();
  const log = { toasts: [], activity: [], data: {}, saves: 0 };
  const inv = {};
  const toolState = bindToolInventory(createToolConditionState(), inv);
  const e = {
    log, targets, mode, started: true, PIXI: testPixi, entityLayer: new Display(), inv, toolState,
    street: tsid ? street(tsid) : null,
    setData: (k, v) => { log.data[k] = v; },
    save() { log.saves += 1; },
    toast: (t) => log.toasts.push(t),
    pushActivity: (t) => log.activity.push(t),
    refreshPack() {},
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    query: (hook, ...args) => (query ? query(hook, ...args) : null),
  };
  return e;
}
const spotTarget = (e) => [...e.targets].find((t) => t.classId === GAZETTE_SPOT_CLASS) || null;

describe('the rules (js/gazette.js)', () => {
  it('every spot stands on its street\'s floor, on a street of the three hubs the signpost graph reaches', () => {
    const graph = JSON.parse(readFileSync(join(root, 'public/assets/content/signpost-graph.json'), 'utf8')).streets;
    assert.ok(GAZETTE_SPOTS.length >= 90, `${GAZETTE_SPOTS.length} spots`);
    assert.equal(new Set(GAZETTE_SPOTS.map((s) => s[0])).size, GAZETTE_SPOTS.length, 'one spot a street');
    for (const [tsid, x, y, hub] of GAZETTE_SPOTS) {
      const s = street(tsid);
      assert.equal(String(hub), INDEX[tsid].hubId, `${tsid} hub`);
      assert.ok(GAZETTE_HUBS[hub], `${tsid} hub name`);
      assert.ok(graph[tsid], `${tsid} on the signpost graph`);
      assert.ok(x > s.bounds.l && x < s.bounds.r, `${tsid} x inside the street`);
      assert.equal(floorYAt(s.platforms, x), y, `${tsid} floor under the spot`);
      assert.doesNotMatch(INDEX[tsid].label, /Subway|Machine Room|Tower|Quarter|Group Hall|Treehouses/);
    }
  });

  it('one spot a day, the same for everyone in a world, and the worlds differ', () => {
    const days = Array.from({ length: 60 }, (_, i) => 120000 + i);
    for (const d of days) assert.deepEqual(gazetteSpot(d, LISTING_SEEDS.online), gazetteSpot(d, LISTING_SEEDS.online));
    const streets = new Set(days.map((d) => gazetteSpot(d, LISTING_SEEDS.online).tsid));
    assert.ok(streets.size > 30, `${streets.size} streets in 60 days`);
    assert.ok(days.some((d) => gazetteSpot(d, LISTING_SEEDS.online).tsid !== gazetteSpot(d, LISTING_SEEDS.solo).tsid));
    const s = gazetteSpot(days[0], LISTING_SEEDS.online);
    assert.equal(s.hubName, GAZETTE_HUBS[s.hub]);
  });

  it('a copy is its day (its tag); every copy reads the listing now, whatever day it was printed', () => {
    assert.equal(gazetteTagDay('120000'), 120000);
    for (const bad of ['', 'x', '1.5', '-3', null, ' 7 ']) assert.equal(gazetteTagDay(bad), null, String(bad));
    assert.equal(hasTodaysGazette(['119999', '120000'], 120000), true);
    assert.equal(hasTodaysGazette(['119999', null], 120000), false);
    const day = 120000;
    const now = listingDayEnds(day) - 30 * 60000;
    const L = treehouseListing({ day, held: new Map([[`${TREEHOUSE_BLOCKS[0].tsid.slice(1)}#1105`, day]]) });
    const page = gazettePage({ day, today: day, listing: L, now });
    assert.equal(page.title, 'Treehouses for sale');
    // Lane treeq + Vuos Bosca: every quarter's treehouses, Doon Way's first.
    assert.match(page.body, /^Treehouse quarters in Groddle Forest and Bortola, past the signposts on Doon Way, Pasha's Place, Fairgower Lane, Tii Street and Vuos Bosca\. Every treehouse nobody holds is for sale\.$/m);
    // Austin 2026-12-07: no daily limit; every lot but the one sold today is printed for sale, and that one as sold.
    // Austin 2027-01-01: Pasha's 3100 block is open to walk round, its twelve not for sale yet.
    assert.equal(L.listed.length, TREEHOUSE_LOTS.length - 12 - 1);
    assert.match(page.body, /^Pasha's Place Treehouses, 3100 block: coming soon\. You can look around, but none there is for sale yet\.$/m);
    assert.deepEqual(L.sold.map((l) => l.lot), [1105]);
    for (const l of L.listed) assert.match(page.body, new RegExp(`${l.lot} ${treehouseQuarterOf(l.street).label}: for sale`));
    for (const l of L.sold) assert.match(page.body, new RegExp(`${l.lot} ${TREEHOUSE_QUARTER.label}: sold`));
    // Quarter by quarter, Doon Way's first; each quarter's 1105 its own line.
    const lines = page.body.split('\n').filter((t) => /: (for sale|sold)$/.test(t));
    assert.equal(lines.length, TREEHOUSE_LOTS.length - 12);
    assert.deepEqual([...new Set(lines.map((t) => t.replace(/^\d+ /, '').replace(/: .*$/, '')))], ['Doon Way Treehouses', "Pasha's Place Treehouses", 'Fairgower Lane Treehouses', 'Tii Street Treehouses', 'Vuos Bosca Treehouses']);
    assert.match(page.body, /Bring this copy to a lot with a For Sale board to buy it\./);
    // Austin 2026-12-07: "The paper is still good for treehouse purpose, even on a different day": no stale page.
    assert.deepEqual(gazettePage({ day: day - 2, today: day, listing: L, now }), page);
    assert.doesNotMatch(page.body, /\bold\b|stale|minutes/i);
    assert.match(gazettePage({ day, today: day, listing: { listed: [], sold: [] }, now }).body, /Every treehouse has an owner right now\./);
    assert.match(gazettePage({ day, today: day, listing: null, now }).body, /Checking with the realty office/);
  });
});

describe('the feature (features/gazette-feature.js)', () => {
  beforeEach(() => resetGazetteForTests());

  it('today\'s copy lies on its street until you pick yours up; one a day; tomorrow\'s is elsewhere', () => {
    const day = gazetteDay();
    const s = gazetteSpot(day, LISTING_SEEDS.solo);
    const e = engineOn(s.tsid);
    gazetteFeature.init(e);
    gazetteFeature.restore(undefined, e);
    gazetteFeature.onStreetEnter(e.street, e);
    const t = spotTarget(e);
    assert.ok(t, 'the copy is drawn');
    assert.equal(t.sprite.x, Math.round(s.x - e.street.bounds.l));
    assert.equal(t.sprite.y, Math.round(s.y - e.street.bounds.t));
    assert.equal(e.log.data.gazetteHere, '1');
    assert.deepEqual(gazetteFeature.verbsFor(t, e).map((v) => v.id), ['gazette_pick']);
    assert.equal(gazetteFeature.gazetteToday(e), false);
    assert.equal(gazetteFeature.runVerb(t, 'gazette_pick', e), true);
    assert.equal(countItem(e.inv, GAZETTE_CLASS), 1);
    assert.deepEqual(copyTags(e.toolState, GAZETTE_CLASS), [String(day)]);
    assert.equal(gazetteFeature.gazetteToday(e), true);
    assert.equal(spotTarget(e), null, 'gone for you');
    assert.equal(e.log.saves, 1);
    assert.match(e.log.toasts[0], /You picked up today's Groddle Gazette on /);
    assert.deepEqual(gazetteFeature.save(), { v: 1, day });
    // Back on the street the same day: nothing to pick up. Someone else's page still has it.
    gazetteFeature.onStreetEnter(e.street, e);
    assert.equal(spotTarget(e), null);
    resetGazetteForTests();
    const other = engineOn(s.tsid);
    gazetteFeature.init(other);
    gazetteFeature.onStreetEnter(other.street, other);
    assert.ok(spotTarget(other), 'still there for the next player');
    // Another street: no copy.
    const elsewhere = GAZETTE_SPOTS.find((x) => x[0] !== s.tsid)[0];
    const e2 = engineOn(elsewhere);
    gazetteFeature.onStreetEnter(e2.street, e2);
    assert.equal(spotTarget(e2), null);
  });

  it('the pack: its name and its read verb, today\'s and an old one', () => {
    const e = engineOn(null);
    gazetteFeature.init(e);
    assert.equal(ITEM_CATALOG[GAZETTE_CLASS].label, 'Groddle Gazette');
    assert.equal(ITEM_CATALOG[GAZETTE_CLASS].icon, 'assets/sprites/icons/note_hint.webp');
    assert.deepEqual(gazetteFeature.packVerbs(GAZETTE_CLASS, e).map((v) => v.id), ['gazette_read', 'gazette_recycle']);
    assert.equal(gazetteFeature.itemDisplayName(GAZETTE_CLASS, null, e, String(gazetteDay())).label, 'Groddle Gazette');
    assert.equal(gazetteFeature.itemDisplayName(GAZETTE_CLASS, null, e, String(gazetteDay() - 1)).label, 'Old Groddle Gazette');
    assert.equal(gazetteFeature.itemDisplayName('note', null, e, '1'), null);
  });

  it('recycle (I383): the chosen copy leaves the pack, any day\'s, nothing back; it asks first while you hold no treehouse; online it saves as any pack change', () => {
    const day = gazetteDay();
    for (const mode of ['solo', 'multiplayer']) {
      resetGazetteForTests();
      const taken = [];
      let held = { street: TREEHOUSE_BLOCKS[0].tsid, lot: 1125 };
      const e = engineOn(null, { mode, query: (hook, ...a) => (hook === 'packTakeUnit' ? taken.push(a.slice(0, 3)) : hook === 'treehouseHeld' ? held : null) });
      gazetteFeature.init(e);
      const before = { ...e.inv };
      // Three copies: two old ones and today's.
      for (const d of [day - 3, day, day - 1]) {
        addItem(e.inv, GAZETTE_CLASS, 1);
        setCopyTag(e.toolState, GAZETTE_CLASS, countItem(e.inv, GAZETTE_CLASS) - 1, String(d));
      }
      // You own a treehouse: an old copy, the one picked (pack place 2), goes at once with its own day, even with a
      // dialogue to ask in; the others stay as they were.
      e.scriptedDialogue = () => assert.fail('no question once you own a treehouse');
      assert.equal(gazetteFeature.runPackVerb(GAZETTE_CLASS, 'gazette_recycle', e, { copy: 2 }), true);
      assert.equal(countItem(e.inv, GAZETTE_CLASS), 2);
      assert.deepEqual(copyTags(e.toolState, GAZETTE_CLASS), [String(day - 3), String(day)]);
      assert.deepEqual(taken, [[GAZETTE_CLASS, 2, 1]], 'its own slot empties');
      assert.deepEqual(e.log.toasts, ['You recycled an old Groddle Gazette.']);
      assert.deepEqual(e.log.activity, ['You recycled an old Groddle Gazette.']);
      assert.equal(e.log.saves, 1, `${mode}: saved as any pack change`);
      assert.deepEqual(Object.keys(e.inv).filter((k) => k !== GAZETTE_CLASS && e.inv[k] !== before[k]), [], 'nothing given back');
      // No treehouse: any copy asks first (it is your way to buy one); "Keep it" keeps it.
      held = null;
      const asked = [];
      e.scriptedDialogue = (o) => asked.push(o);
      gazetteFeature.runPackVerb(GAZETTE_CLASS, 'gazette_recycle', e, { copy: 0 });
      assert.equal(asked.length, 1, 'an old copy asks too');
      assert.equal(countItem(e.inv, GAZETTE_CLASS), 2);
      asked.length = 0;
      e.scriptedDialogue = (o) => asked.push(o);
      gazetteFeature.runPackVerb(GAZETTE_CLASS, 'gazette_recycle', e, { copy: 1 });
      assert.equal(asked.length, 1);
      assert.equal(asked[0].title, GAZETTE_TEXT.recycleTitle);
      assert.equal(asked[0].title, 'Recycle this Groddle Gazette?');
      assert.equal(asked[0].beats[0].text, 'Buying a treehouse takes a copy of the Groddle Gazette, and you can only pick up one a day. Recycle it anyway?');
      assert.equal(asked[0].cancelLabel, 'Keep it');
      assert.equal(countItem(e.inv, GAZETTE_CLASS), 2, 'nothing goes until the yes');
      assert.equal(gazetteFeature.gazetteToday(e), true);
      // The yes: today's copy goes; the old one left still buys a treehouse, and the day's pick-up stays spent.
      asked[0].onComplete();
      assert.deepEqual(copyTags(e.toolState, GAZETTE_CLASS), [String(day - 3)]);
      assert.equal(gazetteFeature.gazetteToday(e), true, 'any day\'s copy will do');
      assert.equal(e.log.toasts.at(-1), "You recycled today's Groddle Gazette.");
      assert.equal(e.log.saves, 2);
      // The last one (no copy named: the one in use) and then none: a recycle with none is not handled.
      delete e.scriptedDialogue;
      gazetteFeature.runPackVerb(GAZETTE_CLASS, 'gazette_recycle', e, {});
      assert.equal(countItem(e.inv, GAZETTE_CLASS), 0);
      assert.equal(gazetteFeature.gazetteToday(e), false);
      assert.equal(e.log.data.gazetteCopies, '');
      assert.equal(gazetteFeature.runPackVerb(GAZETTE_CLASS, 'gazette_recycle', e, {}), true);
      assert.equal(e.log.saves, 3, 'nothing more to recycle, nothing saved');
      assert.equal(gazetteFeature.runPackVerb('note', 'gazette_recycle', e, {}), false);
    }
  });

  it('the loading card tip: Doon Way and the treehouse blocks, naming the region, ignores old copies (#1324) and clears once you hold today\'s copy', () => {
    const e = engineOn(null);
    gazetteFeature.init(e);
    const hub = gazetteSpot(gazetteDay(), LISTING_SEEDS.solo).hubName;
    // Idea I382: with the paper's picture (tests/gazette-picture-382.test.js).
    assert.equal(gazetteFeature.loadingCardTip(TREEHOUSE_QUARTER.parent, e).text, GAZETTE_TEXT.cardTip(hub));
    assert.equal(gazetteFeature.loadingCardTip(TREEHOUSE_BLOCKS[0].tsid, e).text, GAZETTE_TEXT.cardTip(hub));
    assert.equal(gazetteFeature.loadingCardTip('GA5101HF7F429V5', e), null);
    assert.equal(gazetteFeature.gazetteHint(e), hub);
    assert.equal(GAZETTE_TEXT.needPaper(hub), `Buying a treehouse takes a Groddle Gazette. Today's copy blew somewhere into ${hub}.`);
    // #1324: an old copy still lets you buy a treehouse, but does NOT hide today's region hint.
    addItem(e.inv, GAZETTE_CLASS, 1);
    setCopyTag(e.toolState, GAZETTE_CLASS, 0, String(gazetteDay() - 5));
    assert.equal(gazetteFeature.gazetteToday(e), true, 'an old copy still buys a treehouse');
    assert.equal(gazetteFeature.loadingCardTip(TREEHOUSE_BLOCKS[0].tsid, e).text, GAZETTE_TEXT.cardTip(hub), 'old copy does not hide today\'s hint');
    // Holding today's copy suppresses the loading card tip.
    addItem(e.inv, GAZETTE_CLASS, 1);
    setCopyTag(e.toolState, GAZETTE_CLASS, 1, String(gazetteDay()));
    assert.equal(gazetteFeature.loadingCardTip(TREEHOUSE_BLOCKS[0].tsid, e), null, 'today\'s copy hides the tip');
  });

  it('online the spot is the online world\'s', () => {
    const day = gazetteDay();
    const e = engineOn(gazetteSpot(day, LISTING_SEEDS.online).tsid, { mode: 'multiplayer' });
    gazetteFeature.init(e);
    gazetteFeature.onStreetEnter(e.street, e);
    assert.ok(spotTarget(e));
    assert.equal(e.log.data.gazetteSpot.split('@')[0], gazetteSpot(day, LISTING_SEEDS.online).tsid);
  });
});
