/**
 * Idea I431 (report #1184): the Encyclopedia's furniture styles page, /encyclopedia/furniture/
 * (tools/encyclopedia/furniture.mjs, written by tools/encyclopedia/build.mjs; its --check is
 * tests/encyclopedia.test.js "is current", and its links and pictures are checked there with every page's).
 * Here: every style the style picker offers appears once, with its picture and price, linking its piece's
 * item page at the style; every piece has a group with how to get it; the filters count what they filter;
 * the home, the search and the item pages lead to it.
 * Run: node --test tests/encyclopedia-furniture-i431.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FURNITURE_UPGRADES as CATALOG_UPGRADES } from '../public/js/furniture-upgrades-data.js?v=73f8e49c';
import { FURNITURE_UPGRADES } from '../public/js/furniture-upgrades.js?v=c996f0ee';
import { FURNITURE_CATALOG } from '../public/js/homes-catalog.js?v=b0793a8f';
import { SNAP_FRAME_UPGRADES } from '../public/js/snap-frame.js?v=6b274150';
import { REFRIGERATOR_UPGRADES } from '../public/js/refrigerator.js?v=80989f10';
import { MADE_CASE, TROPHY_CASE_STYLES, TROPHY_CASE_UPGRADES } from '../public/js/trophy-case-styles.js?v=e411193a';
import { hiddenCatalogUpgradeTier } from '../public/js/tester-lab.js?v=6200c5ef';
import { styleLabBadge, stylePrice, stylesOf } from '../tools/catalog/styles.mjs';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, 'public', p), 'utf8');
const page = read('encyclopedia/furniture/index.html');
const unkey = (s) => s.replace(/\?v=[0-9a-f]{8}/g, '');
const cards = [...page.matchAll(/<li data-name="([^"]*)" data-here="(yes|no)">([\s\S]*?)<\/li>/g)].map((m) => ({ name: m[1], here: m[2], html: unkey(m[3]) }));
const groups = [...page.matchAll(/<section class="ency-group furn-piece" id="([a-z0-9_]+)"[^>]*data-group="([^"]+)">([\s\S]*?)<\/section>/g)].map((m) => ({ id: m[1], name: m[2], html: unkey(m[3]) }));
const group = (id) => groups.find((g) => g.id === id);
/**
 * The pieces with styles: the catalog's furniture, the Snap Frame's sizes (I342, 2301ea6bd35: ours, styles of a
 * piece the catalog has none for) and the made Trophy Case (a home's own case offers the same styles).
 */
const STYLED = [...Object.keys(CATALOG_UPGRADES), ...Object.keys(SNAP_FRAME_UPGRADES), ...Object.keys(REFRIGERATOR_UPGRADES), MADE_CASE];

describe('I431: every piece of furniture and all its styles', () => {
  it('shows each style the picker offers exactly once, with its picture and its price', () => {
    let n = 0;
    for (const cls of STYLED) {
      const styles = stylesOf(cls);
      assert.ok(styles.length, cls);
      for (const s of styles) {
        // A made Trophy Case's style is an old case, whose own page it opens (as its item page's Styles do).
        const look = cls === MADE_CASE ? TROPHY_CASE_STYLES.find((t) => t.id === s.id).cls : null;
        const href = look ? `../../encyclopedia/items/${look}/"` : `../../encyclopedia/items/${cls}/#style-${s.id}"`;
        const found = cards.filter((c) => c.html.includes(`href="${href}`));
        assert.equal(found.length, 1, `${cls} style ${s.id} (${s.name}) appears once`);
        const [c] = found;
        assert.ok(c.html.includes(`<img class="ency-ic" src="../../${s.art.path}"`), `${cls} ${s.id}: its own picture`);
        assert.ok(c.html.includes(`<span class="ency-tile-name">${s.name.replace(/&/g, '&amp;').replace(/'/g, '&#39;')}</span>`) || c.html.includes(`<span class="ency-tile-name">${s.name}</span>`), `${cls} ${s.id}: its name`);
        assert.ok(c.html.includes(`<span class="ency-tile-sub">${stylePrice(s)}</span>`), `${cls} ${s.id}: ${stylePrice(s)}`);
        assert.ok(group(cls)?.html.includes(`href="${href}`), `${cls} ${s.id} is in its piece's group`);
        n += 1;
      }
    }
    // Nothing else links a style: no copy, no hidden row, no claim case twice.
    const cases = TROPHY_CASE_STYLES.length - 1;
    assert.equal((page.match(/#style-\d+"/g) || []).length, n - cases);
    assert.equal(group(MADE_CASE).html.match(/<li data-name=/g).length, 1 + cases);
    assert.ok(n > 550, `${n} styles`);
    assert.match(page, new RegExp(`their ${n.toLocaleString('en-US')} styles`));
  });

  it('shows all 46 Testers\' Lab styles (21 hidden catalog Tiers 1-2 and 25 uncataloged Tiers 3-4) with tier badges', () => {
    let labTotal = 0;
    const byTier = { 1: 0, 2: 0, 3: 0, 4: 0 };
    for (const [cls, def] of Object.entries(FURNITURE_UPGRADES)) {
      for (const [id, row] of Object.entries(def.upgrades)) {
        if (row.visible) continue;
        const tier = Number(row.labTier) || hiddenCatalogUpgradeTier(cls, id) || 0;
        assert.ok(tier >= 1 && tier <= 4, `${cls} ${id} has Lab tier 1..4`);
        labTotal += 1;
        byTier[tier] += 1;
        const badge = `Testers' Lab · Tier ${tier}`;
        const href = `../../encyclopedia/items/${cls}/#style-${id}"`;
        const found = cards.filter((c) => c.html.includes(`href="${href}`));
        assert.equal(found.length, 1, `${cls} ${id} (${row.name}) on /encyclopedia/furniture/`);
        assert.ok(found[0].html.includes(`<span class="ency-tile-sub furn-lab-badge">${badge}</span>`), `${cls} ${id}: gallery badge ${badge}`);
        const itemPage = read(`encyclopedia/items/${cls}/index.html`);
        const at = itemPage.indexOf(`<li id="style-${id}">`);
        assert.ok(at > 0, `${cls} ${id} on item page`);
        const li = itemPage.slice(at, itemPage.indexOf('</li>', at));
        assert.ok(li.includes(`<span class="ency-tile-sub furn-lab-badge">${badge}</span>`), `${cls} ${id}: item page badge ${badge}`);
      }
    }
    assert.equal(labTotal, 46);
    assert.equal(byTier[1] + byTier[2], 21, '21 hidden Tiny Speck catalog styles in Tiers 1 & 2');
    assert.equal(byTier[3] + byTier[4], 25, '25 uncataloged Lab styles in Tiers 3 & 4');
    assert.equal(styleLabBadge({ labTier: 3 }), "Testers' Lab · Tier 3");
    assert.equal(styleLabBadge({ labTier: 0 }), '');
    assert.match(page, new RegExp(`${labTotal} bonus styles are unlocked in The Testers' Lab`));
  });

  it('gives every piece a group: its plain piece first, how to get it, and the trophy cases once', () => {
    for (const cls of [...STYLED, ...Object.keys(FURNITURE_CATALOG)]) {
      const g = group(cls);
      assert.ok(g, `${cls} has a group`);
      assert.match(g.html, new RegExp(`<li data-name="[^"]*" data-here="(yes|no)"><a class="ency-tile cat-style[^"]*" href="\\.\\./\\.\\./encyclopedia/items/${cls}/">`), `${cls}: the plain piece first`);
      assert.match(g.html, /<div class="furn-how"><p>.+<\/p><\/div>/, `${cls}: how to get it`);
    }
    for (const cls of Object.keys(TROPHY_CASE_UPGRADES).filter((c) => c !== MADE_CASE)) assert.equal(group(cls), undefined, `${cls} is shown under the Trophy Case`);
    // A recipe with its tool and skill, the store with its price, the picker's verbs, the bonus cards.
    const chair = group('furniture_chair').html;
    assert.match(chair, /<a href="\.\.\/\.\.\/encyclopedia\/items\/furniture_chair\/#recipe-furniture_chair">Made<\/a> with a <a href="\.\.\/\.\.\/encyclopedia\/recipes\/construction_tool\/">Construction Tool<\/a> from 1 Wood Post, 4 Boards and 4 Snails, with <a href="\.\.\/\.\.\/encyclopedia\/skills\/furnituremaking_1\/">Furnituremaking I<\/a>\./);
    assert.match(chair, /Sold by the <a href="\.\.\/\.\.\/encyclopedia\/stores\/furniture\/">Furniture Store<\/a> for 450 currants\./);
    assert.match(chair, /in Decorate, Upgrade on a placed piece picks its style, and Change style picks another later\./);
    assert.match(chair, /imagination\/furnituremaking_bonus_upgrade_1\/[\s\S]*1 time in 20\./);
    // Only styles of 25 credits or less can come out of the Construction Tool (rollBonusUpgrade).
    for (const s of stylesOf('furniture_chair')) {
      const c = cards.find((x) => x.html.includes(`/items/furniture_chair/#style-${s.id}"`));
      assert.equal(c.html.includes('can come free'), s.credits > 0 && s.credits <= 25, `chair ${s.id}`);
    }
    assert.match(group('furniture_rug').html, /recipes\/loomer\//, 'the Rug is made on a Loomer');
    // A piece made as a variant of another is shown with it (the Red Throne Armchair, report #1184's example).
    assert.match(group('furniture_armchair').html, /href="\.\.\/\.\.\/encyclopedia\/items\/furniture_armchair_pimpchair_red\/"/);
    assert.equal(group('furniture_armchair_pimpchair_red'), undefined);
    // The House Radio's way, its price filled in everywhere (new-items.mjs).
    assert.doesNotMatch(page, /\{price\}/);
  });

  it('filters by piece and by In Groddle, counting what each option keeps', () => {
    const options = [...page.matchAll(/<option value="([^"]+)"(?: data-icon="[^"]+")?>([^<]+) \((\d+)\)<\/option>/g)];
    assert.equal(options.length, groups.length);
    for (const [, value, , count] of options) {
      const g = groups.find((x) => x.name === value);
      assert.ok(g, value);
      assert.equal((g.html.match(/<li data-name=/g) || []).length, Number(count), value);
    }
    const yes = cards.filter((c) => c.here === 'yes').length;
    assert.match(page, new RegExp(`<option value="yes" data-dot="source">In Groddle \\(${yes}\\)</option>`));
    assert.match(page, new RegExp(`<option value="no" data-dot="missing">Not in Groddle \\(${cards.length - yes}\\)</option>`));
    assert.match(page, new RegExp(`<p class="cat-count" id="count" aria-live="polite">${cards.length} pieces and styles</p>`));
    assert.match(page, /<input id="q" type="search"[^>]*data-filter \/>/);
    assert.match(page, /encyclopedia\/encyclopedia\.js\?v=[0-9a-f]{8}/, 'the section lists\' filter script');
    // A not-yet card is drawn dashed, as in the other lists.
    for (const c of cards) assert.equal(c.html.includes('ency-tile-out'), c.here === 'no', c.name);
  });

  it('is reached from the Encyclopedia home, its search and each item page with styles', () => {
    assert.match(read('encyclopedia/index.html'), /<a class="ency-card ency-card-main" href="furniture\/">[\s\S]*?Furniture <span class="count">\d+<\/span>/);
    const search = JSON.parse(read('encyclopedia/search.json'));
    const entry = search.entries.find((e) => e.s === 'furniture');
    assert.equal(entry.h, 'encyclopedia/furniture/');
    assert.ok(search.sections.some((s) => s.key === 'furniture'));
    for (const cls of STYLED.filter((c) => c !== MADE_CASE)) {
      assert.match(read(`encyclopedia/items/${cls}/index.html`), new RegExp(`href="\\.\\./\\.\\./\\.\\./encyclopedia/furniture/#${cls}">Every piece’s styles side by side</a>`), cls);
    }
    for (const cls of [MADE_CASE, 'bag_trophycase_ok']) assert.match(read(`encyclopedia/items/${cls}/index.html`), /encyclopedia\/furniture\/#bag_trophycase_made">Every piece’s styles side by side/, cls);
  });

  it('writes plain words: no em dashes, theme tokens only', () => {
    for (const f of ['tools/encyclopedia/furniture.mjs', 'public/encyclopedia/sections.css']) assert.ok(!readFileSync(join(root, f), 'utf8').includes('—'), f);
    assert.ok(!page.includes('—'));
    const css = read('encyclopedia/sections.css').split('I431')[1];
    assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgba?\(|hsl/i, 'colours come from the site tokens');
  });
});
