/**
 * #842 (part 1): the Map's street menu has Glitch's "Get information." row. glitch-client
 * InteractionMenuController.as 287-295 put it at the top of a street's menu on the map (left out where
 * the street was no destination, not_a_destination, or had no_info), and 319-321 opened the street's
 * page (root_url + 'locations/<tsid>/') in its own window ('locationinfo'), which listed what the street
 * was home to (GSJS locations/location.js 3410-3650: its vendor, shrine, animals, trees, rocks, peat,
 * barnacles, jellisacs, fireflies, ice nubbins...). The remake's page for a street is its Encyclopedia
 * page (tools/encyclopedia/streets.mjs, "What is here"), so the row opens that, in the Encyclopedia's
 * window as every other Encyclopedia link does (js/encyclopedia-links.js), never in the game's own.
 * Pages are found by the street's tsid in the encyclopedia's own index (search.json `t`).
 *
 * Run: node --test tests/map-street-info-842.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ENCYCLOPEDIA_INDEX,
  ENCYCLOPEDIA_WINDOW,
  buildEncyclopediaIndex,
  createEncyclopedia,
  encyclopediaHref,
  encyclopediaPage,
} from '../public/js/encyclopedia-links.js?v=ab4fa21e';

const here = dirname(fileURLToPath(import.meta.url));
// #1153: the streets the encyclopedia leaves off every list on purpose (no way in, Start streets, hall streets).
const { unlistedStreet } = await import(join(here, '../public/js/map-graph.js'));
const PUB = join(here, '../public');
const read = (p) => readFileSync(join(PUB, p), 'utf8');
const json = (p) => JSON.parse(read(p));
const SEARCH = json(ENCYCLOPEDIA_INDEX);
const index = buildEncyclopediaIndex(SEARCH);
const STREETS = json('assets/streets/index.json');
const built = (h) => existsSync(join(PUB, h.replace(/[?#].*$/, ''), 'index.html'));
const game = read('game.js');
const menu = game.slice(game.indexOf('function openMapStreetMenu('), game.indexOf('function routeThroughConstruction('));

describe('#842: a street\'s Encyclopedia page by its tsid', () => {
  it('every street page in search.json names its street (t), and each opens by it', () => {
    const streets = SEARCH.entries.filter((e) => e.s === 'streets');
    assert.ok(streets.length > 1000);
    for (const e of streets) {
      assert.match(String(e.t || ''), /^G[A-Z0-9]+$/, `${e.id} names its street`);
      assert.equal(encyclopediaPage(index, { section: 'streets', tsid: e.t }), e.h, e.id);
    }
    assert.equal(index.streets.size, streets.length, 'one page per street');
  });

  it('the starting street and a street of the Map (its L tsid too) open their pages', () => {
    const home = STREETS.default;
    const h = encyclopediaPage(index, { section: 'streets', tsid: home });
    assert.ok(h && built(h), h);
    assert.equal(encyclopediaPage(index, { section: 'streets', tsid: `L${home.slice(1)}` }), h, 'an L tsid is its G street');
    // Almost every street the remake has has a page (the encyclopedia leaves a few out with a reason).
    // The Group Halls' streets and machine rooms (members' places, on since v0.100.0) are not counted, nor the
    // streets nothing leads to and the Start streets (#1153: named on the Lost streets page instead).
    const all = Object.keys(STREETS.streets).filter((t) => STREETS.streets[t].label !== 'A Group Hall' && !/^GHALLROOM\d{5}$/.test(t) && !unlistedStreet(t, STREETS.streets[t].hubId));
    const missing = all.filter((t) => !encyclopediaPage(index, { section: 'streets', tsid: t }));
    assert.ok(missing.length < all.length * 0.05, `${missing.length} of ${all.length} without a page`);
  });

  it('no page, or no index yet: the search for its name among the streets', () => {
    assert.equal(encyclopediaHref(index, { section: 'streets', tsid: 'GNOSUCHSTREET', name: 'Nowhere Lane' }), 'encyclopedia/?q=Nowhere+Lane&s=streets');
    assert.equal(encyclopediaHref(null, { section: 'streets', tsid: STREETS.default, name: 'Hechey Track' }), 'encyclopedia/?q=Hechey+Track&s=streets');
  });

  it('opens in the Encyclopedia\'s window, never the game\'s own', () => {
    const opened = [];
    const ency = createEncyclopedia({ fetchJson: async () => SEARCH, openWindow: (url, name) => opened.push([url, name]), resolve: (h) => `https://example.test/${h}` });
    return ency.load().then(() => {
      ency.open({ section: 'streets', tsid: STREETS.default, name: 'Hechey Track' });
      assert.equal(opened.length, 1);
      assert.equal(opened[0][1], ENCYCLOPEDIA_WINDOW);
      assert.equal(opened[0][0], `https://example.test/${encyclopediaPage(index, { section: 'streets', tsid: STREETS.default })}`);
    });
  });
});

describe('#842: "Get information." on the Map\'s street menu (InteractionMenuController.as 287-295, 319-321)', () => {
  it('the first row, in Glitch\'s words, left out for a street still being built (not_a_destination)', () => {
    assert.ok(game.includes("const MAP_STREET_INFO = 'Get information.';"), 'Glitch\'s words');
    const rows = menu.slice(menu.indexOf('const rows = ['));
    assert.ok(rows.indexOf("id: 'info'") > 0 && rows.indexOf("id: 'info'") < rows.indexOf("id: 'chat_link'"), 'first, as Glitch unshifted it last');
    assert.ok(/\.\.\.\(building \? \[\] : \[\{\n\s+id: 'info',\n\s+label: MAP_STREET_INFO,/.test(menu), 'left out while it is built');
  });

  it('opens the street\'s Encyclopedia page (by tsid, with its name for the search)', () => {
    assert.ok(/if \(id === 'info'\) \{\n\s+openEncyclopedia\(\{ section: 'streets', tsid: street\.tsid, name: street\.label \}\);\n\s+return;\n\s+\}/.test(menu), 'opens its page');
  });
});

describe('#842: the street pages show what the street is home to (location.js 3410-3650)', () => {
  // A street whose file holds fireflies, jellisacs, barnacles and peat (street-ecology.json counts).
  const eco = json('assets/content/street-ecology.json').streets;
  const tsid = Object.keys(eco).find((t) => ['npc_firefly', 'jellisac', 'mortar_barnacle', 'peat_1'].every((c) => eco[t].counts?.[c]) && encyclopediaPage(index, { section: 'streets', tsid: t }));
  it('fireflies, jellisacs, barnacles and peat link from its page', () => {
    assert.ok(tsid, 'such a street has a page');
    const html = read(join(encyclopediaPage(index, { section: 'streets', tsid }), 'index.html'));
    assert.match(html, /What is here/);
    for (const page of ['animals/npc_firefly/', 'items/jellisac/']) assert.ok(html.includes(page), page);
    // A Mortar Barnacle shares the Barnacle's page, a Peat Bog its own (data.mjs folds).
    assert.match(html, /items\/(mortar_)?barnacle\//);
    assert.match(html, /items\/peat[_a-z0-9]*\//);
  });

  it('ice nubbins, salmon, sloths, batterflies, dirt piles and patches each show on some street\'s page', () => {
    const dir = join(PUB, 'encyclopedia/streets');
    const pages = readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).map((s) => readFileSync(join(dir, s, 'index.html'), 'utf8'));
    for (const page of ['items/ice_knob/', 'animals/npc_salmon/', 'animals/npc_sloth/', 'animals/npc_batterfly/', 'items/dirt_pile/', 'items/patch/']) {
      assert.ok(pages.some((h) => h.includes(page)), page);
    }
  });
});
