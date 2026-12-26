/**
 * #1834 (Kshandra), #1857 (Adamarie): Find on the Map sent players to Wood Trees felled long ago. It read
 * the built counts only. Austin 2026-12-25: "I think that's okay to not have realtime as that makes
 * hunting for them a bit more tricky. However it needs a threshold. Maybe updated once per 'happy new day'?"
 * One count a game day, the same for everybody (site src/StreetLive.php today), shown by js/finder-day.js.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GAME_DAY_MS, GAME_EPOCH_MS } from '../public/js/game-day.js?v=7985047b';
import { FINDER_DAY_RETRY_MS, FINDER_DAY_SETTLE_MS, FINDER_DAY_SPREAD_MS, createFinderDay, finderDayFrom, gameDayIndex } from '../public/js/finder-day.js?v=4a40b646';
import { FINDER_TEXT, finderCatalogWithDay, finderCatalogWithOverrides, rankFinderStreets, searchFinder } from '../public/js/finder.js?v=f398e811';
import { finderFeature } from '../public/js/features/finder-feature.js?v=a3b0b91d';
import { SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const DAY = 38866;
const dayAt = (d) => GAME_EPOCH_MS + d * GAME_DAY_MS;
const flush = async () => { for (let i = 0; i < 10; i += 1) await new Promise((r) => setImmediate(r)); };
const catalog = {
  things: [
    { id: 'wood_tree', kind: 'Trees and plants', name: 'Wood Tree', plural: 'Wood Trees', gives: [], streets: [['GFELLED1', 3], ['GSOME1', 3], ['GUNCOUNTED1', 1]] },
    { id: 'rock_metal_1', kind: 'Rocks', name: 'Metal Rock', plural: 'Metal Rocks', gives: [], streets: [['GFELLED1', 2]] },
  ],
  items: {}, made: {},
};
const streets = { GFELLED1: { wood_tree: 0, trant_bean: 1 }, GSOME1: { wood_tree: 1 }, GPLANTED1: { wood_tree: 2 }, GHIDDEN1: { wood_tree: 4 } };

describe('the catalog with the day\'s trees (finder.js finderCatalogWithDay)', () => {
  const out = finderCatalogWithDay(catalog, streets, (t) => t === 'GPLANTED1');
  it('drops felled streets, takes the day\'s numbers, adds trees players grew where the Map draws the street', () => {
    assert.deepEqual(out.things[0].streets, [['GSOME1', 1], ['GUNCOUNTED1', 1], ['GPLANTED1', 2]]);
    assert.equal(out.things[0].dayCount, true);
    assert.equal(out.things[1], catalog.things[1], 'rocks are as they were');
    assert.deepEqual(catalog.things[0].streets[0], ['GFELLED1', 3], 'the built catalog is untouched');
  });
  it('no count: the built catalog', () => assert.equal(finderCatalogWithDay(catalog, null), catalog));
  it('a finished street upgrade does not bring felled trees back', () => {
    const up = finderCatalogWithOverrides(catalog, [{ tsid: 'GFELLED1', counts: { wood_tree: 5 }, baseCounts: { wood_tree: 3 } }]);
    assert.ok(!finderCatalogWithDay(up, streets).things[0].streets.some(([t]) => t === 'GFELLED1'));
  });
  it('none standing anywhere: not in the search, and the ranking is empty', () => {
    const none = finderCatalogWithDay(catalog, { GFELLED1: { wood_tree: 0 }, GSOME1: { wood_tree: 0 }, GUNCOUNTED1: { wood_tree: 0 } });
    assert.equal(searchFinder(none, 'wood tree').hits.length, 0);
    assert.equal(rankFinderStreets(none, 'wood_tree').totalStreets, 0);
  });
  it('the lines under the results say so', () => {
    for (const line of [FINDER_TEXT.footerDay('Otterlane'), FINDER_TEXT.footerDay('Otterlane', false)]) {
      assert.match(line, /on foot from Otterlane\. Trees were counted at the start of /);
      assert.doesNotMatch(line, /[–—]|Glitch/);
    }
  });
});

describe('asking for the count (finder-day.js)', () => {
  const make = (answers, start = dayAt(DAY) + 1000) => {
    const box = { t: start, asked: [] };
    box.day = createFinderDay({
      now: () => box.t,
      random: () => 0.5,
      baseUri: () => 'https://groddle.localhost/play/online/',
      fetch: async (url) => { box.asked.push(url); const a = answers.shift(); if (a instanceof Error) throw a; return { ok: Boolean(a), json: async () => a }; },
    });
    return box;
  };

  it('counts game days from the epoch', () => {
    assert.equal(gameDayIndex(dayAt(DAY)), DAY);
    assert.equal(gameDayIndex(dayAt(DAY) - 1), DAY - 1);
  });

  it('checks every value', () => {
    assert.deepEqual(finderDayFrom({ day: 5, streets: { GA1: { wood_tree: 2, trant_bean: -1, evil: 3, trant_gas: '4' }, 'bad id': { wood_tree: 1 } } }), { day: 5, streets: { GA1: { wood_tree: 2 } } });
    for (const bad of [null, {}, { day: null }, { day: 5 }, { day: 5, streets: {} }, { day: '5', streets: { GA1: {} } }]) assert.equal(finderDayFrom(bad), null);
  });

  it('asks once after signing in, keeps that count all day, and asks again only after the next new day', async () => {
    const b = make([{ day: DAY, streets }, { day: DAY + 1, streets: { GSOME1: { wood_tree: 3 } } }]);
    const heard = [];
    b.day.onChange((d) => heard.push(d.day));
    b.day.tick();
    assert.equal(b.asked.length, 0, 'not on the spot');
    b.t += FINDER_DAY_SETTLE_MS + FINDER_DAY_SPREAD_MS;
    b.day.tick(); await flush();
    assert.deepEqual(b.asked, [`https://groddle.localhost/play/online/wp-json/groddle/v1/streets/today?day=${DAY}`]);
    assert.equal(b.day.isToday(), true);
    b.t = dayAt(DAY + 1) - 1;
    b.day.tick(); await b.day.ready(); await flush();
    assert.equal(b.asked.length, 1, 'never fresher during the day, Find opened or not');
    b.t = dayAt(DAY + 1) + 1;
    b.day.tick();
    assert.equal(b.asked.length, 1);
    assert.equal(b.day.current().day, DAY, 'the last count shows until the new one is in');
    assert.equal(b.day.isToday(), false);
    b.t += FINDER_DAY_SETTLE_MS + FINDER_DAY_SPREAD_MS;
    b.day.tick(); await flush();
    assert.equal(b.day.current().day, DAY + 1);
    assert.deepEqual(heard, [DAY, DAY + 1]);
  });

  it('no answer: nothing to show, asked again a minute later, and Find does not wait on it meanwhile', async () => {
    const b = make([new Error('offline'), null, { day: DAY - 1, streets }, { day: DAY, streets }]);
    await b.day.ready();
    assert.equal(b.day.current(), null);
    await b.day.ready(); b.day.tick(); await flush();
    assert.equal(b.asked.length, 1);
    for (let i = 0; i < 2; i += 1) { b.t += FINDER_DAY_RETRY_MS; b.day.tick(); await flush(); }
    assert.equal(b.day.current().day, DAY - 1, 'the day before\'s count, said to be that');
    assert.equal(b.day.isToday(), false);
    b.t += FINDER_DAY_RETRY_MS; b.day.tick(); await flush();
    assert.equal(b.day.isToday(), true);
  });

  it('a count two days old is not shown', async () => {
    const b = make([{ day: DAY, streets }]);
    await b.day.ready();
    b.t = dayAt(DAY + 2) + 1;
    assert.equal(b.day.current(), null);
  });
});

describe('Find (finder-feature.js): online takes the count, solo keeps the built numbers', () => {
  it('Where to find it', async () => {
    const now = Date.now();
    const day = createFinderDay({ now: () => now, baseUri: () => 'https://x.test/', fetch: async () => ({ ok: true, json: async () => ({ day: gameDayIndex(now), streets }) }) });
    await day.ready();
    finderFeature._useCatalog({ ...catalog, items: { plank: { name: 'Plank', sources: ['wood_tree'] } } });
    finderFeature._useDay(day);
    try {
      const engine = (mode) => ({ mode, streetTsid: 'GFELLED1', streetIndex: { streets: {} }, param: () => '', query: () => null });
      const at = (mode) => finderFeature.finderForItem('plank', engine(mode)).thing.streets.map(([t]) => t);
      assert.deepEqual(at('multiplayer'), ['GSOME1', 'GUNCOUNTED1']);
      assert.deepEqual(at('solo'), ['GFELLED1', 'GSOME1', 'GUNCOUNTED1']);
    } finally {
      finderFeature._useDay(null);
      finderFeature._useCatalog(null);
      finderFeature._reset();
    }
  });
});

describe('the site\'s count of the day (src/StreetLive.php)', { skip: skipWithoutSite || (!HAS_PHP && 'needs the php CLI') }, () => {
  const php = (code) => JSON.parse(String(execFileSync(PHP, ['-r', `require ${JSON.stringify(`${SITE_DIR}/src/StreetLive.php`)}; use Groddle\\Minn\\StreetLive; echo json_encode(${code});`])));
  it('turns with the game\'s own day', () => {
    const s = dayAt(DAY) / 1000;
    assert.deepEqual(php(`[StreetLive::gameDay(${s} - 1), StreetLive::gameDay(${s}), StreetLive::dayStart(${DAY})]`), [DAY - 1, DAY, s]);
  });
  it('adds the trees grown in Patches to the street\'s own, and keeps a felled class at 0', () => {
    assert.deepEqual(php(`StreetLive::trees(['checked' => 1, 'streets' => [
      'GA1' => ['trees' => ['wood_tree' => [0, 3], 'trant_bean' => [1, 1]], 'patches' => ['empty' => 2, 'grown' => ['trant_bean' => 1, 'trant_gas' => 2]]],
      'GA2' => ['patches' => ['empty' => 4]]]])`), { GA1: { trant_bean: 2, trant_gas: 2, wood_tree: 0 } });
  });
  it('one row a day, the first one in stays; the table is declared', () => {
    const src = readFileSync(sitePath('src/StreetLive.php'), 'utf8');
    assert.match(src, /'\/groddle\/v1\/streets\/today', policy: new Policy\(Access::Public\)/);
    assert.match(src, /INSERT IGNORE INTO \{\$table\} \(day, counts\)/);
    const tables = JSON.parse(readFileSync(sitePath('minn.json'), 'utf8')).tables;
    assert.deepEqual(tables.groddle_street_days, ['day int(10) unsigned NOT NULL', 'counts mediumtext NOT NULL', 'PRIMARY KEY  (day)']);
  });
});
