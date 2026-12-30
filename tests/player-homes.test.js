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
import { HOUSE_LAYOUT_LOT_STYLES, houseLayoutStyle, lotHouse, normalizeHouse } from '../public/js/home-house.js?v=389e2c38';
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
    assert.deepEqual(Object.keys(HOUSE_LAYOUT_LOT_STYLES), ['lot_meadow', 'lot_alakol', 'lot_ice', 'lot_cabin']);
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

describe('the homes section: a card per home, outsides only, hidden ones left out (src/PlayerHomes.php)', { skip: skipWithoutSite }, () => {
  const out = noEngine ? null : runFixture('player-homes.php');
  const kinds = (list) => list.map((h) => `${h.kind}${h.hidden ? ':hidden' : ''}`);

  it('a visitor sees the homes whose name shows; the owner sees every one, the hidden one marked (php)', { skip: noEngine }, () => {
    if (!out) return;
    assert.deepEqual(kinds(out.visitor), ['lot', 'treehouse'], 'the hidden apartment and a lot the build no longer has are left out');
    assert.deepEqual(kinds(out.owner), ['lot', 'apartment:hidden', 'treehouse']);
    assert.equal(out.owner[0].lotName, 'Pine Rest');
    assert.doesNotMatch(out.visitorHtml, /data-home="apartment"|Gregarious/);
    assert.match(out.ownerHtml, /data-home="apartment" data-hidden=""[^>]*><h3 id="ph-apartment">Apartment<\/h3><p class="ph-where">Apartment 110, Gregarious Towers, floor 1<\/p><p class="ph-hidden">Only you see this card\./);
  });

  it('draws each outside from the game\'s own art: the street, the lot\'s house, the hall door, the treehouse on its lot (php)', { skip: noEngine }, () => {
    if (!out) return;
    const html = out.visitorHtml;
    assert.match(html, /<h2 id="profile-home">Zz &lt;b&gt;Owner&lt;\/b&gt;'s homes<\/h2>/);
    assert.match(html, /<article class="ph-card ph-card-wide" data-home="house"[^>]*><h3 id="ph-house">House<\/h3><p class="ph-where">Meadow House on Zz &lt;b&gt;Owner&lt;\/b&gt;&#039;s home street<\/p>/);
    assert.match(html, /data-home="tower"[^>]*><h3 id="ph-tower">Tower<\/h3><p class="ph-where">Spire · Tower · 4 floors<\/p>\n\s*<figure class="profile-home">TOWER<\/figure>/);
    // The lot's house is the lot's deco when the owner's house style is the lot's own house.
    assert.match(html, /<p class="ph-where">Lot 1105, Mien Evoke Quarter, 1100 block · Pine Rest<\/p>\n\s*<div class="ph-pic ph-pic-lot"><img class="ph-art ph-house" src="\/assets\/decos\/groddle\/door_asset_house_medium_04\.webp" alt=""/);
    assert.match(html, /src="\/assets\/decos\/groddle\/door_asset_treehouse_01\.webp" srcset="[^"]+door_asset_treehouse_01@1\.5x\.webp 1\.5x"/, 'a twin only where it ships');
    assert.match(out.ownerHtml, /<span class="ph-door"><img class="ph-art ph-door-art" src="\/assets\/decos\/groddle\/door_asset_apartment_pol\.webp" alt=""[^>]*\/><span class="ph-door-no" aria-hidden="true">110<\/span><\/span>/);
    assert.doesNotMatch(out.ownerHtml, /door_asset_apartment_pol@1\.5x/, 'no twin named that is not there');
    for (const h of [html, out.ownerHtml, out.bareHtml]) {
      assert.doesNotMatch(h, /—/, 'no em-dashes');
      assert.doesNotMatch(h, /interior|apartment_room|inside/i, 'never a room inside');
    }
    assert.doesNotMatch(out.bareHtml, /data-home="(?!house)/, 'only the house when nothing else is held');
  });

  it('the View <Tower> button sits in the Tower card, not under whichever card wraps below it (#1226, php)', { skip: noEngine }, () => {
    if (!out) return;
    const html = out.towerLinkHtml;
    const card = /<article class="ph-card[^"]*" data-home="tower"[\s\S]*?<\/article>/.exec(html)?.[0] ?? '';
    assert.match(card, /<figure class="profile-home">TOWER<\/figure>\n\s*<p class="profile-visit-home"><a class="button-tiny" href="\/players\/zz-owner\/tower\/">View Chez Zz<\/a><\/p>\n\s*<\/article>/, 'under the Tower\'s picture, in its card');
    assert.equal(html.split('View Chez Zz').length, 2, 'drawn once');
    assert.ok(html.indexOf('View Chez Zz') < html.indexOf('data-home="treehouse"'), 'before the cards after the Tower');
    assert.doesNotMatch(html.slice(html.lastIndexOf('</article>')), /profile-visit-home/, 'nothing after the grid');
    assert.match(out.noTowerLinkHtml, /<\/div>\n {6}<p class="profile-visit-home">[^\n]*View Chez Zz[^\n]*<\/p>\n {4}<\/section>/, 'below the grid when no Tower card is drawn');
  });

  it('the Tower card is the home street seen through a narrower view centred on the Tower (php)', { skip: noEngine }, () => {
    if (!out) return;
    assert.equal(out.spotOf, 1);
    assert.equal(out.spotOfNone, null);
    assert.deepEqual([out.focused.w, out.focused.cx], [760, 1770]);
    assert.deepEqual([out.focusedEnd.w, out.focusedEnd.cx], [760, 2240], 'kept inside the street');
    assert.equal(out.focusedEdge.w, 1680, 'never wider than the street was taken');
    assert.equal(out.focusedV1, null, 'a layout of the view alone has no street to centre on');
  });

  it('the profile draws it, the Tower view with its own hint, and the page\'s styles cover both themes and phones', () => {
    const pages = site('src/PlayerPages.php');
    assert.match(pages, /return \$near\n\s*\. \$this->homesSection\(\$who\)\n\s*\. self::snapsSection/);
    assert.match(pages, /'focus' => \$towerAt, 'hintId' => 'hd-hint-tower'/);
    assert.match(pages, /PlayerHomes::found\(\(new HomesMap\(\$this->minn, \$this->root\)\)->places\(\), PlayerHomes::claims\(\$db, \$id\), \$who\['own'\]\)/);
    const css = site('style.css');
    assert.match(css, /\.profile-homes \{ display: grid; grid-template-columns: repeat\(auto-fill, minmax\(min\(100%, 280px\), 1fr\)\);/);
    const block = css.slice(css.indexOf('.profile-homes {'), css.indexOf('.ph-card .profile-home'));
    assert.doesNotMatch(block, /#[0-9a-f]{3,6}\b|rgb\(/i, 'colours from the theme tokens (light and dark)');
    assert.doesNotMatch(site('src/PlayerHomes.php'), /—/);
  });
});
