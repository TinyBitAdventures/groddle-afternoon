/**
 * A player's homes on their public page (Austin 2026-12-07, lane homecard).
 *
 * 1. The bug: the profile's home street (the diorama the game sends, js/home-layout.js and the site's
 *    src/HomeLayout.php) kept showing the house picked before, and none of the trees planted since,
 *    after the owner picked their Quarter lot's own house as their house style (js/home-house.js,
 *    lot house, 2026-12-04). The game tagged that house `s: 'lot'`, a style the site did not know,
 *    and HomeLayout::accept refused the whole layout (400 "That house style is not one this site
 *    knows."), every time the owner stood on their home street. The page kept the last layout it had
 *    accepted, from before the switch. Now the game names a lot house by its kind (lot_meadow,
 *    lot_alakol), the site knows those and the older 'lot', and a style it does not know yet only
 *    loses its name (the house is called "House") instead of freezing the page.
 * 2. The homes section (src/PlayerHomes.php): one card per home the player holds, each its outside,
 *    from the data the game draws it with, never a room inside, and only where the owner shows it.
 *
 * Run: node --test tests/player-homes.test.js
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { HOUSE_LAYOUT_LOT_STYLES, houseLayoutStyle, lotHouse, normalizeHouse } from '../public/js/home-house.js?v=6f711252';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { PHP } from './php.js';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const site = (rel) => readFileSync(join(SITE_DIR, rel), 'utf8');
const engine = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const noEngine = !existsSync(join(engine, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)';

function runFixture(name, ...args) {
  try {
    return JSON.parse(execFileSync(PHP, [join(root, 'tests/fixtures/profiles', name), engine, SITE_DIR, ...args], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }));
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

describe('the home street layout names the house the street shows (game)', () => {
  it('a Quarter lot house is tagged by its kind, a Glitch house by its chassis', () => {
    assert.equal(houseLayoutStyle(lotHouse('door_asset_house_large_01')), 'lot_meadow');
    assert.equal(houseLayoutStyle(lotHouse('door_asset_alakol_2')), 'lot_alakol');
    assert.equal(houseLayoutStyle(normalizeHouse({ chassis: 'hominid' })), 'hominid');
    assert.deepEqual(Object.keys(HOUSE_LAYOUT_LOT_STYLES), ['lot_meadow', 'lot_alakol']);
  });

  it('homes-feature tags the street\'s house with it', () => {
    assert.match(read('public/js/features/homes-feature.js'), /house\.homeLayout = \{ k: 'house', s: houseLayoutStyle\(h\) \};/);
  });
});

describe('the site keeps a layout whatever the house (src/HomeLayout.php)', { skip: skipWithoutSite }, () => {
  it('knows the lot houses the game sends, with the game\'s names', () => {
    const m = /public const LOT_HOUSE_STYLES = ([^;]+);/.exec(site('src/HomeLayout.php'));
    assert.ok(m, 'LOT_HOUSE_STYLES');
    const pairs = Object.fromEntries([...m[1].matchAll(/'([a-z_]+)' => '([^']+)'/g)].map((x) => [x[1], x[2]]));
    for (const [key, name] of Object.entries(HOUSE_LAYOUT_LOT_STYLES)) assert.equal(pairs[key], name, key);
  });

  it('keeps a lot house, an older game\'s lot house and an unknown style; refuses a style that is not text (php)', { skip: noEngine }, () => {
    const out = runFixture('home-layout-lot.php');
    if (!out || out.gd === 'no') return;
    assert.deepEqual(out.meadowLot, { kept: true, s: 'lot_meadow', label: 'Meadow House', name: 'Meadow House', spots: 2 });
    assert.deepEqual(out.alakolLot, { kept: true, s: 'lot_alakol', label: 'Alakol House', name: 'Alakol House', spots: 2 });
    assert.deepEqual(out.oldLot, { kept: true, s: 'lot', label: 'House', name: 'House', spots: 2 }, 'v0.98.0 sends lot');
    assert.deepEqual(out.newStyle, { kept: true, s: null, label: 'House', name: 'House', spots: 2 }, 'a style the site does not know yet keeps the layout');
    assert.deepEqual(out.chassis, { kept: true, s: 'hominid', label: 'Tiny Hominid House', name: 'Tiny Hominid House', spots: 2 });
    assert.equal(out.notText.kept, false);
    assert.equal(out.notText.error, 'groddle_home_layout:400');
  });
});
