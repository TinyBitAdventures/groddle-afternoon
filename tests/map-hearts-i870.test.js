/**
 * I870: hearts for your favorite streets on the Map. The rules (ten at most, one a street, a safe load, streets
 * that are gone or closed passed over), where a heart stands (never over a name, an icon, a GO button, the star
 * or a sign, on every region of the game), the save slice, and the hooks in game.js and Routes.
 *
 * Run: node --test tests/map-hearts-i870.test.js
 */
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  HEART_TEXT,
  STREET_HEARTS_MAX,
  cleanHearts,
  hasHeart,
  heartCountsSvg,
  heartMarksSvg,
  heartObstacles,
  heartRow,
  heartsByRegion,
  heartsShown,
  layoutStreetHearts,
  toggleHeart,
} from '../public/js/map-hearts.js?v=35e44fb7';
import { mapHeartsFeature } from '../public/js/features/map-hearts-feature.js?v=7b19becd';
import { boxQuad, buildHubMapView, layoutHubMapMarks, listHubsFromIndex, quadsOverlap } from '../public/js/map-graph.js?v=2aa28e61';
import { applyStreetIndex } from '../public/js/street-loader.js?v=d2ec8002';
import { WORLD_MAP } from '../public/js/map-views-data.js?v=07734585';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const INDEX = JSON.parse(read('public/assets/streets/index.json'));
const MAPS = JSON.parse(read('public/assets/maps/index.json'));
const known = (t) => (/^[GL]GONE/.test(t) ? null : { tsid: t, label: `Street ${t}`, hubId: '56', hubName: 'Groddle Forest' });
const opts = { streetOf: known, now: 5 };
const ten = Array.from({ length: 10 }, (_, i) => ({ tsid: `GS${i}`, at: i + 1 }));

describe('the list', () => {
  it('adds, removes, and knows a street by its G and its L name', () => {
    const a = toggleHeart([], 'GAA1', opts);
    assert.deepEqual([a.ok, a.on, a.shown, a.list], [true, true, 1, [{ tsid: 'GAA1', at: 5 }]]);
    assert.ok(hasHeart(a.list, 'LAA1'));
    const b = toggleHeart(a.list, 'LAA1', opts);
    assert.deepEqual([b.ok, b.on, b.shown, b.list], [true, false, 0, []]);
  });

  it('stops at ten and says so; removing one makes room', () => {
    const no = toggleHeart(ten, 'GNEW', opts);
    assert.equal(no.ok, false);
    assert.equal(no.error, HEART_TEXT.full);
    assert.equal(no.list.length, STREET_HEARTS_MAX);
    const row = heartRow(ten, 'GNEW', opts);
    assert.deepEqual([row.disabled, row.reason], [true, HEART_TEXT.full]);
    assert.equal(heartRow(ten, 'GS3', opts).id, 'heart_off', 'a street with a heart can always give it up');
    assert.equal(toggleHeart(toggleHeart(ten, 'GS3', opts).list, 'GNEW', opts).ok, true);
  });

  it('a heart whose street is gone is passed over, fills no place, and comes back with its street', () => {
    const list = [{ tsid: 'GGONE1', at: 1 }, ...ten.slice(0, 9)];
    assert.equal(heartsShown(list, known).length, 9);
    assert.equal(heartsShown(cleanHearts(list), (t) => ({ tsid: t })).length, 10, 'still in the save');
    const res = toggleHeart(list, 'GNEW', opts);
    assert.deepEqual([res.ok, res.shown, res.list.length, hasHeart(res.list, 'GGONE1')], [true, 10, 10, false]);
    assert.equal(toggleHeart([], 'GGONE2', opts).ok, false);
  });

  it('a stored list is made safe: junk out, one heart a street, ten at most', () => {
    for (const bad of [null, undefined, 'GAA1', 7, {}, [null, 4, {}, { tsid: '<b>' }, { tsid: 'X12' }, ['G']]]) assert.deepEqual(cleanHearts(bad), []);
    assert.deepEqual(cleanHearts([{ tsid: 'gaa1', at: '9' }, 'LAA1', { tsid: 'GBB', at: -1 }]), [{ tsid: 'GAA1', at: 9 }, { tsid: 'GBB', at: 0 }]);
    assert.equal(cleanHearts(Array.from({ length: 5000 }, (_, i) => `G${i}`)).length, 10);
  });
});

describe('where hearts stand', () => {
  const views = listHubsFromIndex(MAPS).map((h) => buildHubMapView({ ...JSON.parse(read(`public/${MAPS.hubs[h.hubId].file}`)), hubId: h.hubId }, '', INDEX.streets));
  const covers = (view, placed, marks) => {
    const solid = heartObstacles(view, marks);
    return placed.filter((p) => solid.some((q) => quadsOverlap(boxQuad({ x0: p.x - 7.5, y0: p.y - 7, x1: p.x + 7.5, y1: p.y + 7 }), q)));
  };

  it('on every region: one heart on any street covers no name, icon, GO button or sign', () => {
    assert.ok(views.length >= 50);
    const bad = [];
    let n = 0;
    for (const view of views) {
      const marks = layoutHubMapMarks(view);
      const solid = heartObstacles(view, marks);
      for (const s of view.streets.filter((x) => x.loaded && !x.hidden)) {
        const placed = layoutStreetHearts(view, [{ tsid: s.loadedTsid || s.tsid }], solid);
        n += 1;
        if (!placed.length || placed.some((p) => p.crowded) || covers(view, placed, marks).length) bad.push(`${view.hubName}: ${s.label}`);
      }
    }
    assert.ok(n > 700, `${n} streets`);
    assert.deepEqual(bad, []);
  });

  it('on every region: ten together cover nothing, nor each other', () => {
    const bad = [];
    for (const view of views) {
      const marks = layoutHubMapMarks(view);
      const list = view.streets.filter((x) => x.loaded && !x.hidden).slice(0, 10).map((s) => ({ tsid: s.loadedTsid || s.tsid }));
      const placed = layoutStreetHearts(view, list, heartObstacles(view, marks));
      if (placed.some((p) => p.crowded) || covers(view, placed, marks).length) bad.push(view.hubName);
      for (let i = 0; i < placed.length; i++) for (let j = 0; j < i; j++) if (Math.abs(placed[i].x - placed[j].x) < 15 && Math.abs(placed[i].y - placed[j].y) < 14) bad.push(`${view.hubName}: ${placed[i].name}, ${placed[j].name}`);
    }
    assert.deepEqual(bad, []);
  });

  it('keeps off the You star, a project sign, a season\'s pin and the route\'s marks', () => {
    const at = (extra) => ({ hubs: [], streets: [{ tsid: 'GA', loaded: true, label: 'A', x1: 100, y1: 200, x2: 300, y2: 200, mx: 200, my: 200, ...extra }] });
    for (const extra of [{ current: true }, { building: true }, { eventPin: { icon: 'x.png' } }]) {
      const view = at(extra);
      const placed = layoutStreetHearts(view, [{ tsid: 'GA' }], heartObstacles(view, {}));
      assert.equal(placed[0].crowded, false);
      assert.equal(covers(view, placed, {}).length, 0);
    }
    const box = { x0: 180, y0: 180, x1: 220, y1: 200 };
    const placed = layoutStreetHearts(at({}), [{ tsid: 'GA' }], heartObstacles(at({}), { boxes: [box] }));
    assert.equal(quadsOverlap(boxQuad(box), boxQuad({ x0: placed[0].x - 7, y0: placed[0].y - 7, x1: placed[0].x + 7, y1: placed[0].y + 7 })), false);
  });

  it('names are escaped, and the World map counts hearts a region', () => {
    assert.doesNotMatch(heartMarksSvg([{ tsid: 'GA', segment: 'GA', name: '<img onerror=x>', x: 1, y: 2 }]), /<img/);
    const counts = heartsByRegion([{ hubId: '56' }, { hubId: 56 }, { hubId: '58' }, { hubId: '9999' }]);
    assert.deepEqual([...counts], [['56', 2], ['58', 1], ['9999', 1]]);
    const svg = heartCountsSvg(counts, WORLD_MAP.regions);
    assert.equal((svg.match(/map-heart-count"/g) || []).length, 2, 'a region the World map does not draw is passed over');
    assert.match(svg, /data-hub="56"[\s\S]*?>2<\/text>/);
  });
});

describe('the feature', () => {
  const A = Object.keys(INDEX.streets).find((t) => INDEX.streets[t].hubId && INDEX.streets[t].label);
  const engineFor = (closed = []) => {
    const said = [];
    let saves = 0;
    return { said, saves: () => saves, toast: (t) => said.push(t), save: () => { saves += 1; }, query: (hook, tsid) => (hook === 'streetUnderConstruction' && closed.includes(tsid) ? { note: 'closed' } : null) };
  };
  beforeEach(() => { applyStreetIndex(INDEX); mapHeartsFeature._reset(); });

  it('the menu line toggles, saves and speaks; the save goes round, and another character\'s hearts replace it whole', () => {
    const engine = engineFor();
    assert.equal(mapHeartsFeature.mapHearts('row', { tsid: A }, engine).id, 'heart_on');
    assert.equal(mapHeartsFeature.mapHearts('toggle', { tsid: A }, engine).on, true);
    assert.equal(mapHeartsFeature.mapHearts('row', { tsid: A }, engine).id, 'heart_off');
    assert.equal(engine.saves(), 1);
    assert.match(engine.said[0], /is a favorite street now \(1 of 10\)\./);
    const slice = JSON.parse(JSON.stringify(mapHeartsFeature.save()));
    mapHeartsFeature.restore({ streets: [] });
    assert.deepEqual(mapHeartsFeature.save(), { streets: [] });
    mapHeartsFeature.restore(slice);
    assert.deepEqual(mapHeartsFeature.save(), slice);
    mapHeartsFeature.restore(undefined);
    assert.deepEqual(mapHeartsFeature.save(), { streets: [] }, 'a save from before hearts');
  });

  it('a street still being built or not in the game has no line, and a heart there is not listed but is kept', () => {
    const engine = engineFor([A]);
    assert.equal(mapHeartsFeature.mapHearts('row', { tsid: A }, engine), null);
    assert.equal(mapHeartsFeature.mapHearts('row', { tsid: 'GNOSUCHSTREET' }, engine), null);
    mapHeartsFeature.restore({ streets: [{ tsid: A, at: 1 }, { tsid: 'GNOSUCHSTREET', at: 2 }] });
    assert.deepEqual(mapHeartsFeature.mapHearts('list', {}, engine), []);
    assert.equal(mapHeartsFeature.save().streets.length, 2);
  });

  it('is wired: last in the street menu, drawn after the route, listed under Routes', () => {
    const game = read('public/game.js');
    assert.match(game, /if \(heart\) rows\.push\(heart\);/);
    assert.match(game, /if \(id === 'heart_on' \|\| id === 'heart_off'\)/);
    assert.match(game, /features\.query\('mapHearts', 'drawn', \{ view \}, engine\);/);
    const order = read('public/js/features/index.js');
    assert.ok(order.indexOf('push(mapHeartsFeature)') > order.indexOf('push(mapRoutesFeature)'));
    assert.match(read('public/js/features/map-routes-feature.js'), /'mapHearts', 'section'/);
  });

  it('plain words, no dashes', () => {
    for (const v of Object.values(HEART_TEXT)) assert.doesNotMatch(typeof v === 'function' ? v('A', 2) : v, /[—–]|Glitch/);
  });
});
