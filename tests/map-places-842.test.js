/**
 * #842 (part 3, Austin 2026-11-30): a short list of a region's special places on its map, only for
 * regions that have any: the Dino travel doors, the Bureaucratic Hall entrances, the Community Machine
 * Rooms' doors, and the streets that are the region's only or rare source of peat, ice nubbins,
 * fireflies, jellisac growths, barnacles or fox brushing. Ours (Glitch's map had no such list):
 * public/assets/content/map-places.json is written by tools/map-places/build.mjs from the
 * encyclopedia's "Streets with…" lists and the features' own lists (no hand-kept list); a row finds
 * and focuses its street with the Map's own search pick (game.js showFoundStreet). Collapsible like
 * the Shortcuts, shut by default on a phone. Not built (waiting on Austin): new map icons, region
 * blurbs, an "Only source of…" line.
 *
 * Run: node --test tests/map-places-842.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { INVENTORY_DB } from '../tools/catalog/build.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUB = join(root, 'public');
const json = (p) => JSON.parse(readFileSync(join(PUB, p), 'utf8'));
const DATA_PATH = 'assets/content/map-places.json';
const has = existsSync(join(PUB, DATA_PATH));
const DATA = has ? json(DATA_PATH) : { hubs: {} };
const G = (t) => String(t || '').replace(/^L/, 'G');
const hubStreets = (hubId) => {
  const p = join(PUB, `assets/maps/hubs/hub-${hubId}.json`);
  return existsSync(p) ? new Set(JSON.parse(readFileSync(p, 'utf8')).streets.map((s) => G(s.tsid))) : new Set();
};
const rowOf = (hubId, tsid) => (DATA.hubs[hubId] || []).find((r) => r.tsid === tsid);

describe('#842: the places data (tools/map-places/build.mjs)', () => {
  // The builder reads the encyclopedia's data, which needs the coverage inventory (as tests/encyclopedia.test.js).
  const skipWithoutInventory = existsSync(INVENTORY_DB) ? false : `needs the coverage inventory at ${INVENTORY_DB}`;
  it('is written by its builder and current', { skip: skipWithoutInventory }, () => {
    assert.ok(has, DATA_PATH);
    const out = execFileSync(process.execPath, [join(root, 'tools/map-places/build.mjs'), '--check'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    assert.match(out, /current/);
  });

  it('the Dino travel doors, the Bureaucratic Halls and the Community Machine Rooms, on their regions\' maps', () => {
    const dinos = Object.values(DATA.hubs).flat().filter((r) => r.what.includes('Dino travel door')).map((r) => r.tsid).sort();
    assert.deepEqual(dinos, ['GA5AAB0VNKR2VRN', 'GA5GNCQ4T3137M7', 'GA9T7IFRDIA2N0K', 'GIF153KDV872SE5', 'GIFF8A7EAO72NPH', 'GIFR1RLV0G43647'], 'the six streets whose dinosaur leads into the gut');
    const halls = Object.values(DATA.hubs).flat().filter((r) => r.what.includes('Bureaucratic Hall')).map((r) => r.tsid).sort();
    assert.deepEqual(halls, ['GA5I10NJDL52TKD', 'GA91JUQT2G82GUL', 'GLI32G3NUTD100I']);
    const rooms = Object.values(DATA.hubs).flat().filter((r) => r.what.includes('Community Machine Room')).map((r) => r.tsid).sort();
    assert.deepEqual(rooms, ['GA9G6MA4P6923PH', 'GCR10K3BPJK1U6F', 'GLI23FELDHD1O3C'], 'the streets with a machine room\'s door');
    assert.ok(rowOf('56', 'GLI23FELDHD1O3C'), 'Middle Valley Clearing on the Groddle Forest map');
  });

  it('a rare resource: only where the region has it on at most a few streets', () => {
    const KINDS = ['Peat Bog', 'Ice Nubbin', 'Firefly', 'Jellisac Growth', 'Mortar Barnacle', 'Fox brushing'];
    assert.ok(DATA.rareMax >= 1 && DATA.rareMax <= 4);
    let rare = 0;
    for (const [hubId, rows] of Object.entries(DATA.hubs)) {
      for (const k of KINDS) {
        const n = rows.filter((r) => r.what.includes(k)).length;
        assert.ok(n <= DATA.rareMax, `${hubId} ${k} ${n}`);
        rare += n;
      }
    }
    assert.ok(rare > 10, `${rare} rare rows`);
  });

  it('every row is a street drawn on that region\'s map, named, and no region has an empty list', () => {
    for (const [hubId, rows] of Object.entries(DATA.hubs)) {
      assert.ok(rows.length > 0, hubId);
      const drawn = hubStreets(hubId);
      for (const r of rows) {
        // Behind a door (Austin 2026-12-01): not drawn; the street on the way there is (tests/map-places-door-only.test.js).
        if (r.door) {
          assert.ok(hubStreets(r.viaHub).has(r.via), `${hubId} ${r.street}: ${r.via} is drawn`);
          continue;
        }
        // A hidden floor (I1244) is on no map; the street its way in is on is.
        assert.ok(drawn.has(r.entry || r.tsid), `${hubId} ${r.street} is drawn`);
        assert.ok(r.street && r.what.length, r.tsid);
        for (const w of r.what) assert.doesNotMatch(w, /—/, 'no em dashes');
      }
    }
  });
});

describe('#842: the list on the Map (js/map-places.js, game.js)', () => {
  it('rows and the summary line from the data', async () => {
    const { mapPlacesFor, mapPlacesSummary, MAP_PLACES_URL, MAP_PLACES_TITLE } = await import('../public/js/map-places.js?v=aceb338a');
    assert.equal(MAP_PLACES_URL, DATA_PATH);
    assert.equal(MAP_PLACES_TITLE, 'Places');
    const data = { hubs: { 9: [{ tsid: 'GA', street: 'Alpha', what: ['Peat Bog'] }, { tsid: 'GB', street: 'Beta', what: ['Dino travel door', 'Peat Bog'] }] } };
    assert.equal(mapPlacesFor(data, '9').length, 2);
    assert.deepEqual(mapPlacesFor(data, '10'), []);
    assert.deepEqual(mapPlacesFor(null, '9'), []);
    assert.equal(mapPlacesSummary(mapPlacesFor(data, '9')), 'Peat Bog · Dino travel door');
  });

  it('game.js draws it on a region\'s map only, a row finds its street, shut by default', () => {
    const game = readFileSync(join(PUB, 'game.js'), 'utf8');
    assert.ok(/import \{[^}]*buildMapPlaces[^}]*\} from '\.\/js\/map-places\.js\?v=[0-9a-f]{8}';/.test(game), 'imported');
    const fn = game.slice(game.indexOf('function showMapPlaces('), game.indexOf('\n}\n', game.indexOf('function showMapPlaces(')));
    assert.ok(fn.includes("openMap(hubId, { find: row.entry || row.tsid })"), 'a row finds and focuses its street');
    // Austin 2026-12-03: shut by default everywhere (it opens over the map; a press elsewhere shuts it).
    assert.ok(/open: mapPlacesOpen \?\? false,/.test(fn), 'shut by default');
    const open = game.slice(game.indexOf('async function openMap('), game.indexOf('function mapZoomFor('));
    assert.ok(open.includes('showMapPlaces(panel, canvas, targetHub)'), 'on a region');
    assert.ok(open.includes('showMapPlaces(panel, canvas, null)'), 'gone in the World and Subway views');
  });

  it('both skins style it', () => {
    const css = readFileSync(join(PUB, 'style.css'), 'utf8');
    const classic = readFileSync(join(PUB, 'css/classic.css'), 'utf8');
    assert.match(css, /\.map-places \{/);
    assert.match(classic, /:root\[data-ui="classic"\] #game-root #map-panel \.map-places/);
  });

  it('an invention entry, ours (Austin 2026-11-30)', () => {
    const inv = JSON.parse(readFileSync(join(root, 'tools/inventions/inventions.json'), 'utf8'));
    const list = Array.isArray(inv) ? inv : inv.entries || inv.inventions;
    const e = list.find((x) => x.id === 'map-places');
    assert.ok(e, 'map-places');
    assert.match(e.ruling, /Austin 2026-11-30/);
  });
});
