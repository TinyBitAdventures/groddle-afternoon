/**
 * own-a-model-home, the streets (js/quarter.js WAITING_QUARTERS and QUARTER_ENDS_OPEN, tools/quarter-streets.mjs,
 * tools/waiting-streets.mjs): Alakol Estates is ready and not open.
 *
 * - While it waits nothing the game, the site or the server reads names it, and every street file is as it was.
 * - Built beside the game: two streets of homes, their numbers, prices and houses, and signposts that lead on from the
 *   model homes to the 1100, the 2100 and out, whatever blocks come between; the older quarters' blocks too.
 * - What a model home costs, brings back and refuses, in the page's own rules and words.
 *
 * Run: node --test tests/model-quarter.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  ABODE_ALL_KINDS, MODEL_TEXT, QUARTERS, QUARTER_ALL_LOTS, QUARTER_BLOCKS, QUARTER_ENDS_OPEN, QUARTER_PARENT_SIGN_ID, QUARTER_TEXT, WAITING_QUARTERS,
  abodeSlotSummary, blockChoice, blockLots, blockOf, blockOfLot, blockOrder, composeBlockBase, endPostXs, homeArm, homeKind, homeSlot, isModelStreet, judgeClaim, lotHouseOf, lotName, lotPrice,
  modelLayoutOf, modelSizeOf, normalizeHoldings, normalizeQuarterSlice, quarterById, quarterEnds, quarterSliceSave, quarterStreet, quarterTextFor, refusalText, sellBack, sellBackWords,
} from '../public/js/quarter.js?v=bad597fd';
import { MOVE_TEXT, canMove, homeShape, moveKind, moveWhy } from '../public/js/home-move.js?v=3c18f8f9';
import { homeSaleDialog, homeSaleLines, homeSaleLost, homeSaleText } from '../public/js/home-sale.js?v=c64933a4';
import { ABODE_TEXT, abodeDeedModel, abodeRows, abodeSlotsHtml } from '../public/js/ui/abode-slots.js?v=6583e136';
import { buybackKey, buybackLine, buybackPut, buybackTake, homeBuybackSnapshot, normalizeBuyback } from '../public/js/home-buyback.js?v=f4b60dd8';
import { lookInsideHome } from '../public/js/housing-showroom.js?v=4d9f102b';
import { HOME_KINDS } from '../public/js/home-kinds.js?v=c82a73fb';
import { MODEL_HOMES, homeRow, modelHomeCard, modelHomeRows, nextHome } from '../public/js/model-home.js?v=a21769f4';
import { arrivalInTarget } from '../public/js/location-navigation.js?v=68e6d462';
import { assertStreetGeometry } from '../public/js/street-model.js?v=4ded635c';
import { buildQuarter } from '../tools/quarter-streets.mjs';
import { buildWaiting, writeWaiting } from '../tools/waiting-streets.mjs';
import { quartersData } from '../tools/build-realtime-quarters.mjs';
import { HAS_SERVER, HAS_SITE, SERVER_DIR, SITE_DIR } from '../tools/repos.mjs';

const root = join(import.meta.dirname, '..');
const streetsDir = join(root, 'public/assets/streets');
const text = (file) => readFileSync(join(streetsDir, file), 'utf8');
const read = (file) => JSON.parse(text(file));
const AM = quarterById('AM');
const [LARGE, LARGE_2, MEDIUM, MEDIUM_2] = AM.blocks;
const waits = WAITING_QUARTERS.includes(AM);
const built = buildWaiting();
/** A street as it will be: built beside the game while they wait, the game's own once they are open. */
const street = (tsid) => built.streets[tsid] || (existsSync(join(streetsDir, `${tsid}.json`)) ? read(`${tsid}.json`) : undefined);
const g = (tsid) => `G${tsid.slice(1)}`;
/** Its posts, left to right, as [x, the arms' words]. */
const posts = (s) => [...s.signposts].sort((a, b) => a.x - b.x).map((p) => p.connects.map((c) => c.label));

describe('while they wait', { skip: waits ? false : 'the Alakol Estates are open' }, () => {
  it('no list has them: not the quarters, the blocks, the lots, the index or the map\'s model homes', () => {
    assert.equal(QUARTER_ENDS_OPEN, false);
    assert.ok(!QUARTERS.some((q) => q.id === 'AM' || q.kind));
    assert.ok(!QUARTER_BLOCKS.some((b) => AM.blocks.includes(b)));
    assert.equal(QUARTER_BLOCKS.length, QUARTERS.flatMap((q) => q.blocks).length);
    for (const lot of [...blockLots(LARGE), ...blockLots(MEDIUM)]) {
      assert.ok(!QUARTER_ALL_LOTS.includes(lot) || blockOfLot(lot).quarter !== 'AM');
      assert.notEqual(blockOfLot(lot)?.quarter, 'AM');
    }
    for (const b of AM.blocks) {
      assert.equal(read('index.json').streets[b.tsid], undefined);
      assert.equal(existsSync(join(streetsDir, `${b.tsid}.json`)), false);
    }
    for (const h of MODEL_HOMES) assert.ok(!('opens' in h) && !('onward' in h) && h.row !== AM.homes);
  });

  it('no built file of the game, the site or the server names them', () => {
    const names = /[GL]QRAM\d|Alakol Estates|Model Houses/;
    // Code may speak of them (it is what opens them); what a tool writes may not: every asset and page, and the
    // modules whose head says what generates them.
    const written = (path, rel) => !rel.endsWith('.js') || !/^js\//.test(rel) || /generated|built by|written by tools|do not edit/i.test(readFileSync(path, 'utf8').slice(0, 1200));
    const look = (dir, base) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, e.name);
        const rel = path.slice(base.length + 1);
        if (e.isDirectory()) { if (!['node_modules', '.git', 'vendor'].includes(e.name)) look(path, base); continue; }
        if (!/\.(js|json|html|css|php|go|txt|md)$/.test(e.name) || ['js/quarter.js', 'js/model-home.js'].includes(rel) || !written(path, rel)) continue;
        assert.doesNotMatch(readFileSync(path, 'utf8'), names, rel);
      }
    };
    look(join(root, 'public'), join(root, 'public'));
    if (HAS_SERVER) look(join(SERVER_DIR, 'data'), SERVER_DIR);
    if (HAS_SITE) look(join(SITE_DIR, 'data'), SITE_DIR);
  });

  it('every quarter street is the one the builder writes, with no post at an end that had none', () => {
    for (const q of QUARTERS.filter((x) => x.style !== 'apartment')) {
      const { rooms, parent } = buildQuarter(q, { read });
      for (const room of rooms) {
        assert.equal(`${JSON.stringify(room)}\n`, text(`${room.tsid}.json`), room.label);
        assert.equal(room.signposts.length, 1);
        assert.ok(!('ends' in room.why) && !('kind' in room.quarter));
      }
      assert.equal(`${JSON.stringify(parent)}\n`, text(`${q.parent}.json`), q.parentLabel);
    }
  });

  it('they are written only outside the game', () => {
    for (const dir of ['', join(root, 'public'), streetsDir]) assert.throws(() => writeWaiting(dir), /outside public/);
    const dir = mkdtempSync(join(tmpdir(), 'waiting-'));
    try {
      const names = writeWaiting(dir);
      assert.deepEqual(readdirSync(dir).sort(), [...names].sort());
      for (const f of ['GQRAM1100BLOCK1.json', 'GQRAM2100BLOCK1.json', 'GCR241CP4Q129I1.json', 'index.json', 'quarters.json']) assert.ok(names.includes(f), f);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('the two streets', () => {
  it('four large homes for 200,000 and seven medium for 120,000: four times Glitch\'s price, numbered by their place', () => {
    assert.deepEqual(blockLots(LARGE), [1116, 1138, 1162, 1184]);
    assert.deepEqual(blockLots(LARGE_2), [1216, 1238, 1262, 1284]);
    assert.deepEqual(blockLots(MEDIUM), [2112, 2125, 2137, 2150, 2163, 2175, 2188]);
    assert.deepEqual(blockLots(MEDIUM_2), [2212, 2225, 2237, 2250, 2263, 2275, 2288]);
    const large = [50000, ['door_asset_alakol_1', 'door_asset_alakol_4']];
    const medium = [30000, ['door_asset_alakol_2', 'door_asset_alakol_3', 'door_asset_alakol_5']];
    for (const [b, cost, houses] of [[LARGE, ...large], [LARGE_2, ...large], [MEDIUM, ...medium], [MEDIUM_2, ...medium]]) {
      const s = street(b.tsid);
      assert.deepEqual([b.pol.cost, b.pol.price], [cost, cost * 4]);
      assert.deepEqual({ ...s.quarter, lots: 0 }, { style: 'normal', label: 'Alakol Estates', cols: 2, rows: 2, block: { x: b.x, y: b.y }, parent: AM.parent, kind: 'model', layout: b.layout, price: cost * 4, pol: b.pol.uid, ...(b.soon ? { soon: true } : {}), lots: 0 });
      assert.deepEqual([...new Set(s.quarter.lots.map((l) => l.sprite))].sort(), houses);
      for (const l of s.quarter.lots) {
        assert.equal(lotPrice(s, l.lot), cost * 4);
        assert.ok(Math.abs(l.lot % 100 - (100 * (l.x + 3000)) / 6000) < 1, `${l.lot} stands at ${l.x}`);
      }
      s.quarter.lots.slice(1).forEach((l, i) => assert.ok(l.x - l.w / 2 > s.quarter.lots[i].x + s.quarter.lots[i].w / 2, `${l.lot} stands in ${s.quarter.lots[i].lot}`));
      assert.doesNotThrow(() => assertStreetGeometry(s));
      assert.ok(existsSync(join(root, `public/assets/home-interiors/${b.layout}.json`)), b.layout);
      assert.match(s.why.street, /^Ours/);
      assert.doesNotMatch(s.label + lotName(blockLots(b)[0], b.tsid), /[\u2013\u2014]|Glitch/);
    }
    assert.equal(street(LARGE.tsid).label, 'Alakol Estates, 1100 block');
    assert.equal(street(LARGE_2.tsid).label, 'Alakol Estates, 1200 block');
    assert.equal(street(MEDIUM.tsid).label, 'Alakol Estates, 2100 block');
    assert.equal(street(MEDIUM_2.tsid).label, 'Alakol Estates, 2200 block');
    assert.equal(lotName(1116, LARGE.tsid), '1116 Alakol Estates');
  });

  it('the prices are Glitch\'s own, times four', { skip: !existsSync(join(root, '../eleven-gsjs/inc_data_pols_prod.js')) }, () => {
    const pols = readFileSync(join(root, '../eleven-gsjs/inc_data_pols_prod.js'), 'utf8');
    for (const b of AM.blocks) {
      const row = new RegExp(`"uid"\\s*: "${b.pol.uid}",[\\s\\S]*?"label"\\s*: "([^"]+)",[\\s\\S]*?"cost"\\s*: "(\\d+)"`).exec(pols);
      assert.deepEqual([row[1], Number(row[2])], [b.pol.label, b.pol.cost]);
    }
  });

  it('the realtime server would read them as model homes, and an unknown kind stops the build', () => {
    assert.deepEqual(built.quarters.streets[LARGE.tsid], { label: 'Alakol Estates, 1100 block', kind: 'model', lots: blockLots(LARGE), parent: AM.parent, parentLabel: 'Torpan Cleft', quarterLabel: 'Alakol Estates', ...(LARGE.soon ? { soon: true } : {}) });
    assert.equal(built.quarters.streets.GQRII1100BLOCK1.kind, 'lot');
    const odd = { ...street(LARGE.tsid), quarter: { ...street(LARGE.tsid).quarter, kind: 'castle' } };
    const one = { 'index.json': { streets: { [LARGE.tsid]: { label: 'x', file: `assets/streets/${LARGE.tsid}.json` } } }, [`${LARGE.tsid}.json`]: odd };
    assert.throws(() => quartersData({ read: (f) => one[f] }), /castle/);
  });
});

describe('the signs lead on from street to street', () => {
  /** Follow the first way on that is not back: the walk a player takes with the signs. */
  const landsOn = (c) => {
    const to = street(g(c.tsid)) || read(`${g(c.tsid)}.json`);
    const at = arrivalInTarget(to, c.arrive.x + to.bounds.l, c.arrive.y + to.bounds.t);
    assert.ok(at?.snapped && Math.abs(at.y - c.arrive.y) <= 1, `${c.label} lands off the floor of ${to.label}: ${JSON.stringify(c.arrive)} ${JSON.stringify(at)}`);
    return to;
  };

  it('Torpan Cleft\'s sign: Model Houses first, then each block, and the model homes\' own arms are gone', () => {
    const torpan = street(AM.parent);
    const sign = torpan.signposts.find((p) => p.id === QUARTER_PARENT_SIGN_ID);
    assert.equal(sign.x, 2475);
    assert.ok(sign.y <= -120 && sign.y >= -130, 'on the lower floor');
    assert.deepEqual(sign.connects.map((c) => c.label), ['Model Houses', 'Alakol Estates, 1100 block', 'Alakol Estates, 1200 block', 'Alakol Estates, 2100 block', 'Alakol Estates, 2200 block']);
    assert.equal(blockChoice(sign.connects[0]), null, 'the model homes are no block');
    assert.deepEqual(blockChoice(sign.connects[3]), { tsid: MEDIUM.tsid, label: '2100 block', col: 2, row: 1 });
    assert.equal(landsOn(sign.connects[0]).tsid, 'GHV38BSD7G32CMQ');
    for (const c of sign.connects) landsOn(c);
    assert.deepEqual(torpan.signposts.find((p) => p.id === 'signpost_1').connects.map((c) => c.label), ['Yan Jaggery', 'Stora Rede']);
    const now = read(`${AM.parent}.json`);
    assert.deepEqual({ ...torpan, signposts: 0, stats: 0 }, { ...now, signposts: 0, stats: 0 }, 'nothing else on the street changes');
  });

  it('Model Houses, 1100, 1200, 2100, 2200, Torpan Cleft: each street\'s right end leads on, its left end back, and both out', () => {
    const [large, medium] = modelHomeRows(true).filter((h) => h.row === 'Model Houses');
    assert.deepEqual([large.layout, medium.layout], ['large-alakol', 'medium-alakol']);
    const front = (tsid) => street(tsid).doors.find((d) => d.id === 'door_model_home_front').connect;
    assert.equal(front(large.tsid).street, medium.tsid);
    assert.equal(front(medium.tsid).street, LARGE.tsid);
    assert.equal(front(medium.tsid).label, 'Alakol Estates, 1100 block');
    landsOn(front(medium.tsid));
    assert.deepEqual(posts(street(LARGE.tsid)), [['Torpan Cleft', 'Model Houses'], ['1200 block', 'Torpan Cleft']]);
    assert.deepEqual(posts(street(LARGE_2.tsid)), [['Torpan Cleft', '1100 block'], ['2100 block', 'Torpan Cleft']]);
    assert.deepEqual(posts(street(MEDIUM.tsid)), [['Torpan Cleft', '1200 block'], ['2200 block', 'Torpan Cleft']]);
    assert.deepEqual(posts(street(MEDIUM_2.tsid)), [['Torpan Cleft', '2100 block'], ['Torpan Cleft']]);
    // Each home of the row has a sign in its yard, out and to the other.
    assert.deepEqual(posts(street(large.tsid)), [['Torpan Cleft', 'Medium Alakol Model Home']]);
    assert.deepEqual(posts(street(medium.tsid)), [['Torpan Cleft', 'Large Alakol Model Home']]);
    for (const s of [...AM.blocks.map((b) => b.tsid), large.tsid, medium.tsid]) for (const c of street(s).signposts.flatMap((p) => p.connects)) landsOn(c);
  });

  it('on and back land beside the post that leads the other way, and out lands beside the sign', () => {
    const near = (from, to) => {
      const c = street(from).signposts.flatMap((p) => p.connects).find((a) => g(a.tsid) === to);
      const s = street(to);
      const back = s.signposts.find((p) => p.connects.some((a) => g(a.tsid) === from));
      assert.ok(Math.abs(c.arrive.x + s.bounds.l - back.x) <= 110, `${from} to ${to}`);
    };
    blockOrder(AM).slice(1).forEach((b, i) => { near(blockOrder(AM)[i].tsid, b.tsid); near(b.tsid, blockOrder(AM)[i].tsid); });
    for (const q of QUARTERS.filter((x) => x.style === 'normal' && x.blocks.length > 1)) blockOrder(q).slice(1).forEach((b, i) => near(blockOrder(q)[i].tsid, b.tsid));
    const out = street(LARGE.tsid).signposts[0].connects[0];
    assert.ok(Math.abs(out.arrive.x - (2475 + 3000)) <= 100);
  });

  it('a later 1300 and 2300 slip in by themselves', () => {
    const more = { ...AM, blocks: [LARGE, LARGE_2, MEDIUM, MEDIUM_2, { ...LARGE, tsid: 'GQRAM1300BLOCK1', y: 3 }, { ...MEDIUM, tsid: 'GQRAM2300BLOCK1', y: 3 }] };
    assert.deepEqual(blockOrder(more).map((b) => `${b.x}${b.y}00`), ['1100', '1200', '1300', '2100', '2200', '2300']);
    const names = (e) => [e.before, e.after].map((b) => b && `${b.x}${b.y}00`);
    assert.deepEqual(more.blocks.map((b) => names(quarterEnds(b, more))), [[null, '1200'], ['1100', '1300'], ['1300', '2200'], ['2100', '2300'], ['1200', '2100'], ['2200', null]]);
  });

  it('the older quarters: a way on at every end, their old posts where they stood, and no two at one end', () => {
    const at = (tsid) => street(tsid).signposts;
    for (const q of QUARTERS.filter((x) => x.style === 'normal')) for (const b of q.blocks) {
      const now = read(`${b.tsid}.json`);
      const s = street(b.tsid);
      assert.deepEqual({ ...s, signposts: 0, stats: 0, why: 0 }, { ...now, signposts: 0, stats: 0, why: 0 }, `${s.label}: only its signposts change`);
      const [old] = now.signposts;
      assert.deepEqual([at(b.tsid)[0].id, at(b.tsid)[0].x, at(b.tsid)[0].y], [old.id, old.x, old.y], 'the old post stands where it stood');
      assert.deepEqual(at(b.tsid)[0].connects.slice(0, old.connects.length), old.connects);
      assert.equal(s.stats.signpostCount, s.signposts.length);
      const xs = s.signposts.map((p) => p.x).sort((a, c) => a - c);
      xs.slice(1).forEach((x, i) => assert.ok(x - xs[i] > 600, `${s.label}: two posts at ${xs[i]} and ${x}`));
      assert.ok(xs[0] - s.bounds.l <= 600 && s.bounds.r - xs.at(-1) <= 600, `${s.label}: a post at each end`);
      for (const p of s.signposts) {
        assert.ok(p.connects.some((c) => g(c.tsid) === q.parent), `${s.label}: a way out at ${p.x}`);
        assert.ok(p.connects.length <= 5 && new Set(p.connects.map((c) => c.tsid)).size === p.connects.length);
        for (const c of p.connects) landsOn(c);
      }
    }
    assert.deepEqual(posts(street('GQRMM1100BLOCK1')), [['Marylpole Mount', 'Marylpole Mount Quarter, 1200 block', 'Marylpole Mount Quarter, 1300 block'], ['1200 block', 'Marylpole Mount']]);
    assert.deepEqual(posts(street('GQRMM1200BLOCK1')), [['Marylpole Mount', 'Marylpole Mount Quarter, 1100 block', 'Marylpole Mount Quarter, 1300 block'], ['1300 block', 'Marylpole Mount']]);
    assert.deepEqual(posts(street('GQRMM1300BLOCK1')), [['Marylpole Mount', 'Marylpole Mount Quarter, 1100 block', 'Marylpole Mount Quarter, 1200 block'], ['Marylpole Mount']]);
    assert.deepEqual(posts(street('GQRME1100BLOCK1')), [['Mien Evoke', 'Mien Evoke Quarter, 1200 block'], ['1200 block', 'Mien Evoke']]);
    assert.deepEqual(posts(street('GQRME1200BLOCK1')), [['Mien Evoke', 'Mien Evoke Quarter, 1100 block'], ['Mien Evoke']]);
    const mid = ['Isalan Interval', 'Isalan Interval Quarter, 1100 block', 'Isalan Interval Quarter, 1300 block', 'Isalan Interval Quarter, 1400 block', 'Isalan Interval Quarter, 1500 block'];
    assert.deepEqual(posts(street('GQRII1200BLOCK1')), [['Isalan Interval', '1100 block'], mid, ['1300 block', 'Isalan Interval']]);
  });

  it('an end post stands clear of the last house where there is room, and never off the street', () => {
    assert.deepEqual(endPostXs({ bounds: { l: -3000, r: 3000 }, lots: [{ x: -2000, w: 600 }, { x: 2700, w: 400 }] }), { left: -2750, right: 2910 });
    assert.deepEqual(endPostXs({ bounds: { l: -3000, r: 3000 }, lots: [{ x: -2000, w: 600 }, { x: 2000, w: 400 }], signX: -2700 }), { left: null, right: 2750 });
    for (const b of AM.blocks) for (const p of street(b.tsid).signposts) for (const l of street(b.tsid).quarter.lots) assert.ok(Math.abs(p.x - l.x) > l.w / 2 + 60, `${p.x} stands at ${l.lot}`);
  });

  it('a post with a house in reach of its arms draws in front of it, and no other post does', () => {
    const front = Object.entries(built.streets).filter(([t]) => /^GQR/.test(t)).flatMap(([t, s]) => s.signposts.filter((p) => p.front).map((p) => [t, p.x]));
    if (waits) assert.deepEqual(front, [['GQRMM1100BLOCK1', 2910], ['GQRME1100BLOCK1', 2910], ['GQRII1100BLOCK1', -2910], ['GQRII1100BLOCK1', 2900]]);
    const render = readFileSync(join(root, 'public/js/street-render.js'), 'utf8');
    assert.match(render, /if \(s\.front === true\) \{\s+g\.zIndex = FRONT_SIGN_Z;\s+front\.addChild\(g\);\s+\} else root\.addChild\(g\);/);
    // Only these posts are named so: every street of today draws its posts where it always did.
    if (waits) for (const f of readdirSync(streetsDir)) assert.doesNotMatch(text(f), /"front":true/, f);
  });

  it('a street with no post of its own is never laid without its end signs', () => {
    assert.throws(() => buildQuarter(AM, { read, open: false }), /no way out/);
  });

  it('the Map card for Alakol: one line for the row, and today\'s two', () => {
    assert.equal(modelHomeCard({ hubId: '76' }).homes.length, waits ? 2 : 1);
    const all = modelHomeRows(true);
    const row = homeRow(all.find((h) => h.layout === 'large-alakol'), all);
    assert.equal(row.length, 2);
    assert.equal(nextHome(row[1], all), null);
    for (const h of row) assert.doesNotMatch(Object.values(h.words).join(' '), /[\u2013\u2014]|Glitch/);
  });
});

describe('the rules of a model home', () => {
  const L = LARGE.tsid;
  it('its kind, its layout, and the Quarter lot\'s slot', () => {
    assert.deepEqual([homeKind(L), homeKind(`L${L.slice(1)}`), homeKind('GQRII1100BLOCK1'), homeKind('GDOBRNDMU2V2Q34'), homeKind('GCR241CP4Q129I1')], ['model', 'model', 'lot', 'apartment', 'lot']);
    assert.deepEqual([modelLayoutOf(L), modelLayoutOf(MEDIUM.tsid), modelLayoutOf('GQRII1100BLOCK1')], ['alakol-large', 'alakol-medium', '']);
    assert.deepEqual(['lot', 'apartment', 'treehouse', 'model', 'house', 'castle'].map(homeSlot), ['lot', 'apartment', 'treehouse', 'lot', '', '']);
    assert.equal(isModelStreet('GQRMM1100BLOCK1'), false);
    assert.equal(blockOf(L), LARGE);
    // Its look is its own street's: never a house style, and no arm on the home street's sign.
    assert.equal(lotHouseOf(L, 1116), '');
    assert.equal(homeArm({ street: L, lot: 1116 }), null);
  });

  it('half comes back, and a lot\'s and an apartment\'s 80% stay as they were', () => {
    assert.deepEqual([sellBack(200000, 'model'), sellBack(120000, 'model'), sellBack(7, 'model'), sellBack(0, 'model')], [100000, 60000, 3, 0]);
    for (const paid of [0, 1, 4000, 1500, 4003]) for (const kind of ['lot', 'apartment', 'treehouse', undefined]) assert.equal(sellBack(paid, kind), Math.floor((paid * 4) / 5));
    assert.equal(sellBack(4000, 'castle'), 0);
    assert.deepEqual(['lot', 'apartment', 'treehouse', 'model', 'house', 'castle'].map((k) => sellBackWords(k)), ['80%', '80%', '80%', 'half', '', '']);
    assert.equal(QUARTER_TEXT.sellTip(4000), 'Sell it back for 3,200 currants, 80% of the 4,000 you paid.');
    assert.equal(MODEL_TEXT.sellTip(200000), 'Sell it back for 100,000 currants, half of the 200,000 you paid.');
  });

  it('the question before you buy says half back in currants, and what you get', () => {
    const T = quarterTextFor(L);
    const ask = T.buyAsk(200000, { size: modelSizeOf(L) });
    for (const w of ['Buy this large home', "can't be made bigger", "doesn't replace", '200,000', 'half', '100,000', 'empty', 'extra abode slot']) assert.ok(ask.includes(w), w);
    assert.match(T.claimTip(120000), /half/);
    assert.equal(T.notEnough, QUARTER_TEXT.notEnough);
    assert.equal(quarterTextFor('GQRMM1100BLOCK1'), QUARTER_TEXT);
    const said = Object.values(MODEL_TEXT).map((v) => (typeof v === 'function' ? v.length > 1 ? v('1116 Alakol Estates', 200000) : v(200000) : v)).join(' ');
    assert.doesNotMatch(said, /[\u2013\u2014]|Glitch|\bwe\b|80%/);
  });

  it('buying an estate requires an extra abode slot (everyone starts with 1 house); owning an estate does not block your 1st Quarter lot', () => {
    const lots = new Map();
    const lot = { street: 'GQRII1100BLOCK1', lot: 1108 };
    const model = { street: L, lot: 1116 };
    const buy = (street, n, mine, more = {}) => judgeClaim({ lots, me: 7, lot: n, mine, street, all: blockLots(blockOf(street)), currants: 1e6, price: 1, ...more });
    assert.equal(buy(MEDIUM.tsid, 2112, 0), 'have', 'estate needs an extra slot beyond starter house');
    assert.equal(buy(MEDIUM.tsid, 2112, lot), 'have');
    assert.equal(buy(MEDIUM.tsid, 2112, model), 'have');
    assert.equal(buy('GQRMM1100BLOCK1', 1105, model), null, '1st Quarter lot places starter house even with an estate');
    assert.equal(buy('GQRMM1100BLOCK1', 1105, lot), 'have', '2nd Quarter lot needs an extra slot');
    assert.equal(buy(MEDIUM.tsid, 2112, { street: 'GDOBRNDMU2V2Q34', lot: 240 }), 'have');
    assert.equal(buy(MEDIUM.tsid, 2112, lot, { bonusRemaining: 1 }), null);
    assert.equal(buy(L, 1116, 0, { bonusRemaining: 1, currants: 199999, price: 200000 }), 'currants');
    assert.match(refusalText('have', L, { held: 'house' }), /extra abode slot/);
    assert.match(refusalText('have', L, { held: 'model' }), /already own an estate/);
    assert.match(refusalText('have', L), /extra abode slot/);
    assert.equal(refusalText('have', 'GQRMM1100BLOCK1'), QUARTER_TEXT.hasOther);
    assert.equal(refusalText('have', 'GQRMM1100BLOCK1', { held: 'lot' }), QUARTER_TEXT.hasOther);
  });

  it('the slots count starter house + estates as houses; a kind this page does not know is left out, never read as another', () => {
    const one = abodeSlotSummary(['model'], 1);
    assert.deepEqual([one.counts, one.bonusUsed, one.bonusRemaining, one.canClaim.lot, one.canClaim.model, one.totalHeld], [{ lot: 2, apartment: 0, treehouse: 0 }, 1, 0, true, false, 2]);
    const two = abodeSlotSummary(['lot', 'model', 'apartment'], 1);
    assert.deepEqual([two.counts, two.bonusUsed, two.bonusRemaining, two.canClaim.lot, two.canClaim.model], [{ lot: 2, apartment: 1, treehouse: 0 }, 1, 0, false, false]);
    assert.ok(ABODE_ALL_KINDS.includes('model'));
    const rows = normalizeHoldings([
      { street: L, lot: 1116, kind: 'model', room: 1, paid: 200000 },
      { street: L, lot: 1138, kind: 'model', paid: 200000 },
      { street: L, lot: 1138, kind: 'castle', room: 1 },
      { street: 'GQRII1100BLOCK1', lot: 1108 },
    ]);
    assert.deepEqual(rows.map((r) => [r.kind, r.lot, r.room]), [['model', 1116, 1], ['lot', 1108, undefined]]);
  });

  it('a solo save keeps it under its own name, and an older one reads as it did', () => {
    const slice = { lot: { street: '', lot: 0, paid: 0 }, apartment: { street: '', lot: 0, paid: 0 }, model: { street: L, lot: 1116, paid: 200000, room: 1 } };
    assert.deepEqual(quarterSliceSave(slice), { model: { street: L, lot: 1116, paid: 200000, room: 1 } });
    assert.deepEqual(normalizeQuarterSlice(quarterSliceSave(slice)), slice);
    assert.deepEqual(Object.keys(normalizeQuarterSlice({ street: 'GQRII1100BLOCK1', lot: 1108 })), ['lot', 'apartment']);
    assert.equal(normalizeQuarterSlice({ model: { street: L, lot: 1116, paid: 5 } }).model, undefined, 'no room number, no home');
    assert.equal(normalizeQuarterSlice({ street: L, lot: 1116 }).lot.lot, 0, 'never a lot');
  });

  it('nobody moves house into or out of one', () => {
    assert.equal(moveKind(L), 'model');
    assert.equal(homeShape(L, 1116), '');
    assert.equal(lookInsideHome(L, 1116), null, 'never a look inside another home');
    assert.deepEqual(['lot', 'apartment', 'treehouse', 'model', 'castle'].map(canMove), [true, true, true, false, false]);
    const from = { street: L, lot: 1116, paid: 200000 };
    assert.equal(moveWhy({ from, to: { street: L, lot: 1138, price: 200000 }, currants: 1e9 }), 'model');
    assert.equal(moveWhy({ from, to: { street: 'GQRII1100BLOCK1', lot: 1108, price: 4000 }, currants: 1e9 }), 'model');
    assert.equal(moveWhy({ from: { street: 'GQRII1100BLOCK1', lot: 1108, paid: 0 }, to: { street: L, lot: 1116, price: 200000 }, currants: 1e9 }), 'model');
    assert.match(MOVE_TEXT.model, /estate/);
  });

  it('`soon` on a block stops its sales with words of its own, and is in its street file', () => {
    const block = { ...LARGE, soon: true };
    const base = composeBlockBase(read(`${LARGE.compose.base}.json`), block);
    assert.equal(quarterStreet(base, { parentArrive: { x: 1, y: 1 }, block, ends: { homes: null } }).quarter.soon, true);
    const openBlock = { ...LARGE, soon: false };
    assert.ok(!('soon' in quarterStreet(base, { parentArrive: { x: 1, y: 1 }, block: openBlock, ends: { homes: null } }).quarter));
    assert.equal(Boolean(street(L).quarter.soon), Boolean(LARGE.soon));
  });
});

describe('selling one', () => {
  it('the red warning comes first and names each thing that is lost, then what is kept', () => {
    const lost = homeSaleLost('model', { paid: 200000, back: 100000 });
    const said = lost.join(' ');
    for (const w of ['100,000 of the 200,000 currants', 'garden', 'Patch', 'tree', 'imagination', 'key', 'anybody can buy it at once']) assert.ok(said.includes(w), w);
    const t = homeSaleText({ kind: 'model', label: '1116 Alakol <b>Model', back: 100000, paid: 200000 });
    assert.ok(t.startsWith('Sell 1116 Alakol bModel back for 100,000 currants?<br><br><b>You lose, and it can\'t be undone:</b>'));
    for (const line of lost) assert.ok(t.includes(`<b>• ${line}</b>`), line);
    assert.ok(t.indexOf('You lose') < t.indexOf('What you keep'));
    for (const line of homeSaleLines('model')) assert.ok(t.includes(line) && !/Nothing|80%|[\u2013\u2014]|\bwe\b/.test(line), line);
    assert.match(homeSaleLines('model').join(' '), /full price/);
    const d = homeSaleDialog({ kind: 'model', label: 'x', back: 100000, paid: 200000, onYes() {} });
    assert.deepEqual([d.title, d.danger, d.primaryLabel, d.cancelLabel], ['Sell this estate?', true, 'Sell for 100,000 currants', 'Keep it']);
    assert.match(readFileSync(join(root, 'public/style.css'), 'utf8'), /\.quest-dialogue\[data-danger\] \.quest-dialogue-copy b \{[^}]*color:/, 'the bold of a danger card is red');
  });

  it('the other homes\' questions have no red lines and read as they did; an unknown kind says nothing', () => {
    for (const kind of ['apartment', 'treehouse', 'lot']) {
      assert.deepEqual(homeSaleLost(kind, { paid: 4000, back: 3200 }), []);
      assert.doesNotMatch(homeSaleText({ kind, label: 'x', back: 3200, paid: 4000 }), /<b>|What you keep/);
    }
    assert.deepEqual(['apartment', 'treehouse', 'lot'].map((kind) => homeSaleDialog({ kind, label: 'x', back: 1 }).title), ['Sell this apartment?', 'Sell this treehouse?', 'Sell this lot?']);
    assert.deepEqual(homeSaleLines('castle'), []);
  });

  it('bought again within a game day, its furniture has a snapshot of its own', () => {
    const at = 1_000_000;
    const room = { placed: [{ id: 3, classTsid: 'furniture_chair', x: 3000, y: 912, z: 0 }], storage: {} };
    const snap = homeBuybackSnapshot({ kind: 'model', street: LARGE.tsid, lot: 1116, at, room });
    const key = 'model:QRAM1100BLOCK1:1116';
    assert.equal(buybackKey('model', { street: `L${LARGE.tsid.slice(1)}`, lot: 1116 }), key);
    const kept = normalizeBuyback({ [key]: snap, castle: snap, model: snap, 'model:QRAM1100BLOCK1:1138': snap }, at + 1000);
    assert.deepEqual(Object.keys(kept), [key]);
    assert.equal(kept[key].room.pieces.length, 1);
    assert.match(buybackLine('model', { placed: ['a'] }), /your estate is set out as you left it/);
    assert.match(buybackLine('apartment', { placed: ['a'] }), /your apartment is/);
  });

  it('two sold in one game day each keep their own, whichever is bought first (for every multi-room kind)', () => {
    const at = 1_000_000;
    const sold = (kind, street, lot, x, when = at) => homeBuybackSnapshot({ kind, street, lot, at: when, room: { placed: [{ id: 1, classTsid: 'furniture_chair', x, y: 912 }] } });
    let all = buybackPut({}, 'model', sold('model', LARGE.tsid, 1116, 3000));
    all = buybackPut(all, 'model', sold('model', MEDIUM.tsid, 2112, 2500));
    all = buybackPut(all, 'apartment', sold('apartment', 'GDOBRNDMU2V2Q34', 240, 100));
    all = normalizeBuyback(JSON.parse(JSON.stringify(all)), at + 5);
    assert.equal(Object.keys(all).length, 3);
    const other = buybackTake(all, 'model', { street: LARGE.tsid, lot: 1138 });
    assert.equal(other.snap, null);
    assert.equal(Object.keys(other.rest).length, 3, 'another model home bought uses up neither');
    const second = buybackTake(all, 'model', { street: MEDIUM.tsid, lot: 2112 });
    assert.equal(second.snap.room.pieces[0].x, 2500);
    const first = buybackTake(second.rest, 'model', { street: LARGE.tsid, lot: 1116 });
    assert.equal(first.snap.room.pieces[0].x, 3000);
    assert.deepEqual(Object.keys(first.rest), ['apartment:DOBRNDMU2V2Q34:240']);
    // Two apartments sold in one day each keep their own per-address snapshot; buying another does not wipe either.
    all = buybackPut(all, 'apartment', sold('apartment', 'GDOBRNDMU2V2Q34', 210, 700));
    assert.equal(all['apartment:DOBRNDMU2V2Q34:240'].lot, 240);
    assert.equal(all['apartment:DOBRNDMU2V2Q34:210'].lot, 210);
    assert.equal(buybackTake(all, 'apartment', { street: 'x', lot: 1 }).snap, null);
    assert.equal(buybackTake(all, 'apartment', { street: 'GDOBRNDMU2V2Q34', lot: 240 }).snap.lot, 240);
    assert.equal(buybackTake(all, 'apartment', { street: 'GDOBRNDMU2V2Q34', lot: 210 }).snap.lot, 210);
    for (let i = 0; i < 12; i += 1) all = buybackPut(all, 'model', sold('model', LARGE.tsid, 1200 + i, 1, at + i));
    assert.equal(Object.keys(all).filter((k) => k.startsWith('model:')).length, 8);
    assert.ok(all['model:QRAM1100BLOCK1:1211'] && !all['model:QRAM1100BLOCK1:1116']);
  });
});

describe('Your places', () => {
  it('a model home has its row from the first; one lot or apartment still has none here', () => {
    const rows = abodeRows([{ kind: 'model', street: LARGE.tsid, lot: 1116, label: '1116 Alakol Estates', paid: 200000, room: 1 }, { kind: 'lot', street: 'GQRII1100BLOCK1', lot: 1108, label: 'a' }, { kind: 'apartment', street: 'x', lot: 240, label: 'b' }]);
    assert.deepEqual(rows.map((r) => [r.kind, r.label, r.sub, r.room]), [['model', '1116 Alakol Estates', 'Estate', 1]]);
    const two = abodeRows([1116, 1138].map((lot, i) => ({ kind: 'model', street: LARGE.tsid, lot, label: String(lot), room: i + 1 })));
    assert.deepEqual(two.map((r) => r.sub), ['Estate 1 of 2', 'Estate 2 of 2']);
  });

  it('the slots card always shows the 3 abode types (Home, Apartment, Treehouse)', () => {
    const html = (held, bonus = 0) => abodeSlotsHtml(abodeDeedModel(abodeSlotSummary(held, bonus), []));
    assert.match(html(['model'], 1), /data-abode-kind="lot"><span>Home<\/span><b>2\/1 <small>\+1<\/small><\/b>/);
    assert.match(html(['lot'], 0), /data-abode-kind="lot"><span>Home<\/span><b>1\/1<\/b>/);
    assert.equal((html(['lot'], 0).match(/abode-kind"|abode-kind is-held"/g) || []).length, 3, 'three abode types: Home, Apartment, Treehouse');
  });
});

it('the slot it takes and the share it brings back are the kind table\'s', () => {
  assert.deepEqual([HOME_KINDS.model.slot, HOME_KINDS.model.sellBack], ['lot', [1, 2]]);
});
