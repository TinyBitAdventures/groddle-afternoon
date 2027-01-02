/**
 * #789 (Classic, a Safari Mac at about 1710x1073): in Classic Decoration Mode in a Tower the player could
 * not find how to build more floors. The button was there, but drawn as a dark slab with no icon, the
 * same look as the notices, and its "can't" state looked the same; the Classic banner also covered the
 * header's Mail and Menu buttons.
 *
 * Austin's ruling (2026-11-30): in Classic make it Glitch's. DecorateToolbarUI.as 125-144 drew "Add floor"
 * with the expand_floor art over its label and opened HouseExpandDialog TYPE_FLOOR (322-336): the next
 * floor's costs (tower.js tower_get_expand_costs 1190-1222) and "Click here to get going!"
 * (HouseExpandDialog.as 332, LINK_ADD_TOWER_FLOOR -> houses_expand_tower, inc_houses.js 1579-1589,
 * tower.js tower_start_expand 57-79). Off when it can't start a floor, with the reason; a chip while a
 * floor is being built; the banner clear of Mail and Menu. Modern keeps its Build a New Floor.
 *
 * The browser part plays it at 1710x1073 (Chrome and WebKit) and 1352x802 in Classic and checks Modern.
 * Run: node --test tests/r789-classic-add-floor.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { TOWER_CONFIG, TOWER_FLOOR_DIALOG, expandCosts, towerFloorCountText, towerFloorView } from '../public/js/home-tower.js?v=fef4b497';
import { FINE_TOUCH_TEACHES } from '../public/js/nudgery.js?v=a3bb1e8a';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

let playwright = null;
try {
  // Before Playwright loads: on this Linux WebKit runs the Ubuntu 24.04 build (tools/qa/setup-webkit.sh).
  await import('../tools/qa/playwright-env.mjs');
  playwright = await import('playwright');
} catch {
  playwright = null;
}

const tower = (floors, expanding = false) => ({ built: true, floors, expanding, expansion: {}, floorLabels: {} });
const label = (cls) => ({ wall_segment: 'Wall Segment', grade_aa_earth_block: 'Urth Block', construction_tool: 'Construction Tool', tinkertool: 'Tinkertool' }[cls] || cls);

describe('the Add floor dialog (js/home-tower.js towerFloorView)', () => {
  it('speaks Glitch\'s words, plainly, no em dashes', () => {
    assert.equal(TOWER_FLOOR_DIALOG.button, 'Add floor');
    assert.equal(TOWER_FLOOR_DIALOG.title, 'To add another floor, you’ll need:');
    assert.equal(TOWER_FLOOR_DIALOG.start, 'Click here to get going!');
    assert.equal(TOWER_FLOOR_DIALOG.max, 'Your tower is already sooo tall!');
    for (const v of Object.values(TOWER_FLOOR_DIALOG)) assert.doesNotMatch(v, /—|glitch|\bwe\b/i, v);
    assert.equal(towerFloorCountText(6), 'This building can have 6 more floors added.');
    assert.equal(towerFloorCountText(1), 'This building can have 1 more floor added.');
    assert.equal(towerFloorCountText(0), 'This building can’t have any more floors added.');
  });

  it('ready: the next floor\'s items with what you hold, its work, and the start button', () => {
    const costs = expandCosts(tower(3));
    assert.equal(costs.count, TOWER_CONFIG.MAX_FLOORS - 3);
    const v = towerFloorView(costs, { wall_segment: 3, grade_aa_earth_block: 999 }, label);
    assert.equal(v.state, 'ready');
    assert.equal(v.title, TOWER_FLOOR_DIALOG.title);
    const wall = v.rows.find((r) => r.classTsid === 'wall_segment');
    assert.deepEqual([wall.label, wall.count, wall.have, wall.need], ['Wall Segment', costs.items.wall_segment, 3, costs.items.wall_segment - 3]);
    assert.equal(v.rows.find((r) => r.classTsid === 'grade_aa_earth_block').need, 0);
    assert.ok(v.work.includes(`and ${costs.work.construction_tool} work units with a Construction Tool`), v.work.join(' | '));
    assert.deepEqual(v.button, { label: 'Click here to get going!', start: true });
    assert.equal(v.count, 'This building can have 6 more floors added.');
  });

  it('building or full: no costs, the reason, and Okay', () => {
    const b = towerFloorView(expandCosts(tower(3, true)), {}, label);
    assert.equal(b.state, 'building');
    assert.deepEqual([b.rows.length, b.button.start, b.button.label], [0, false, 'Okay']);
    assert.match(b.count, /^Head to the top floor of your tower/);
    const m = towerFloorView(expandCosts(tower(TOWER_CONFIG.MAX_FLOORS)), {}, label);
    assert.deepEqual([m.state, m.title, m.button.start, m.count], ['max', 'Your tower is already sooo tall!', false, 'This building can’t have any more floors added.']);
  });

  it('Classic and Modern each draw their own button; the art is the client\'s CC0 expand_floor', () => {
    const feature = read('public/js/features/homes-feature.js');
    assert.match(feature, /art: 'expand_floor'/);
    assert.match(feature, /className: 'hb-skin-classic hb-art-bt'/);
    assert.match(feature, /className: 'hb-skin-modern'/);
    assert.match(read('tools/classic-art/manifest.json'), /"name": "expand_floor", "src": "graphics\/expand_floor.png"/);
    assert.match(read('public/css/classic.css'), /\.hb-skin-modern/);
    assert.match(read('public/style.css'), /:root:not\(\[data-ui="classic"\]\) #game-root \.hb-skin-classic \{ display: none !important; \}/);
  });

  it('A player (12-05): Modern\'s Build a New Floor opens the cost dialog, as Classic\'s Add floor does, and starts nothing', () => {
    const feature = read('public/js/features/homes-feature.js');
    const start = feature.indexOf("label: costs.locked ? 'A floor is under construction'");
    const modern = feature.slice(start, feature.indexOf('}, classic', start));
    assert.ok(modern.length > 0, 'the Modern button');
    assert.match(modern, /onClick: \(\) => openHouseExpandDialog\(engine, 'tower'\)/);
    assert.doesNotMatch(modern, /beginExpansion/, 'one click no longer starts the floor');
  });
});

/** What a Decoration Mode banner in a Tower looks like right now. */
function look(page) {
  return page.evaluate(() => {
    const lum = (rgb) => {
      const [r, g, b] = (rgb.match(/\d+(\.\d+)?/g) || []).slice(0, 3).map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const bgOf = (n) => { const s = getComputedStyle(n); const g = s.backgroundImage.match(/rgba?\([^)]*\)/g); return g ? g[g.length - 1] : s.backgroundColor; };
    const b = [...document.querySelectorAll('[data-tower-expand]')].find((x) => x.getBoundingClientRect().width);
    const r = b?.getBoundingClientRect();
    const hit = r ? document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) : null;
    const notice = [...document.querySelectorAll('.notify-notices *')].find((n) => n.getBoundingClientRect().width && lum(bgOf(n)) < 0.2 && !/rgba\(0, 0, 0, 0\)/.test(bgOf(n)));
    const covered = ['mail-btn', 'more-btn', 'map-btn', 'make-btn', 'quest-btn'].filter((id) => {
      const n = document.getElementById(id);
      const q = n?.getBoundingClientRect();
      if (!q?.width) return false;
      const h = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2);
      return !(h === n || n.contains(h));
    });
    const art = b?.querySelector('.hb-btn-art');
    const note = document.getElementById('homes-banner-note');
    const canvas = [...document.querySelectorAll('canvas')].find((c) => c.dataset.towerFloors);
    return {
      count: document.querySelectorAll('[data-tower-expand]').length,
      text: b?.querySelector('.hb-btn-label')?.textContent ?? b?.textContent,
      inView: !!r && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth,
      clickable: !!b && (hit === b || b.contains(hit)),
      art: art ? getComputedStyle(art).backgroundImage : '',
      artBox: art ? [Math.round(art.getBoundingClientRect().width), Math.round(art.getBoundingClientRect().height)] : null,
      btnBgLum: b ? lum(bgOf(b)) : null,
      noticeBgLum: notice ? lum(bgOf(notice)) : null,
      off: b?.getAttribute('aria-disabled') === 'true' || !!b?.disabled,
      state: b?.dataset.towerAddFloor || '',
      border: b ? getComputedStyle(b).borderTopStyle : '',
      chip: b?.querySelector('.hb-btn-chip')?.textContent || '',
      note: note && note.getBoundingClientRect().width ? note.textContent : '',
      covered,
      expanding: canvas?.dataset.towerExpanding || '',
      floors: canvas?.dataset.towerFloors || '',
    };
  });
}

function dialog(page) {
  return page.evaluate(() => {
    const d = document.getElementById('homes-expand');
    if (!d || d.hidden || !d.getBoundingClientRect().width) return null;
    return {
      title: d.querySelector('#homes-expand-title')?.textContent,
      rows: d.querySelectorAll('.hb-expand-req').length,
      work: [...d.querySelectorAll('.hb-expand-work')].map((n) => n.textContent),
      go: d.querySelector('[data-home-expand-go="tower"]')?.textContent || '',
      ok: d.querySelector('[data-home-expand-ok]')?.textContent || '',
      count: d.querySelector('.hb-expand-left')?.textContent,
    };
  });
}

describe('#789 in the browser', { skip: !playwright && 'no playwright' }, () => {
  let server = null;
  let base = '';
  before(async () => {
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: join(root, 'public') });
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(async () => { await server?.stop?.(); });

  /** One browser (behind the shared lock) for one check, released at once. */
  async function withPage({ engine = 'chromium', ui, w, h, floors = 3 }, fn) {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const session = await openBrowser({ engine, label: `r789 ${engine} ${ui} ${w}x${h}`, waitMs: 30 * 60_000 });
    try {
      const ctx = await session.browser.newContext({ viewport: { width: w, height: h } });
      await ctx.addInitScript((u) => { try { localStorage.setItem('groddle.ui', u); } catch { /* none */ } }, ui);
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(`${base}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&homedemo=home&towerdemo=inside&towerfloors=${floors}`, { timeout: 60_000 });
      await page.waitForSelector('#homes-decorate-btn', { state: 'visible', timeout: 60_000 });
      await page.waitForTimeout(500);
      await page.click('#homes-decorate-btn');
      await page.waitForTimeout(700);
      await fn(page);
      assert.deepEqual(errors, []);
    } finally {
      await session.close();
    }
  }

  const classicReady = (f, size) => {
    assert.equal(f.text, 'Add floor', `${size}: ${JSON.stringify(f)}`);
    assert.ok(f.inView && f.clickable, `${size}: in view and clickable ${JSON.stringify(f)}`);
    assert.match(f.art, /assets\/classic\/expand_floor\.webp/, `${size}: the expand_floor art`);
    // Not the notices' dark slab (the old primary button wore it).
    assert.ok(f.noticeBgLum == null || Math.abs(f.btnBgLum - f.noticeBgLum) > 0.05, `${size}: button ${f.btnBgLum} vs notice ${f.noticeBgLum}`);
    assert.deepEqual(f.covered, [], `${size}: header buttons under the banner`);
  };

  it('Classic in Chrome at 1710x1073: Add floor, its cost dialog, the start, then off with a Building chip', { timeout: 31 * 60_000 }, async () => {
    await withPage({ ui: 'classic', w: 1710, h: 1073 }, async (page) => {
      const f = await look(page);
      classicReady(f, '1710x1073');
      assert.equal(f.off, false);
      assert.equal(f.chip, '');
      await page.locator('[data-tower-expand]:visible').click();
      await page.waitForTimeout(300);
      const d = await dialog(page);
      assert.ok(d, 'the dialog opens');
      assert.equal(d.title, 'To add another floor, you’ll need:');
      assert.ok(d.rows >= 3, `item rows: ${d.rows}`);
      assert.ok(d.work.some((t) => /work units with a Construction Tool$/.test(t)), d.work.join(' | '));
      assert.equal(d.go, 'Click here to get going!');
      assert.equal(d.count, 'This building can have 6 more floors added.');
      assert.equal((await look(page)).expanding, '0', 'opening the dialog starts nothing');
      await page.locator('[data-home-expand-go="tower"]').click();
      await page.waitForFunction(() => [...document.querySelectorAll('canvas')].some((c) => c.dataset.towerExpanding === '1'), null, { timeout: 15_000 });
      await page.waitForTimeout(2500);
      // Down to a finished floor by the elevator (the start takes the owner to the floor being built).
      await page.mouse.click(125, 720);
      await page.waitForTimeout(600);
      const ride = page.locator('.verb-choice:visible', { hasText: 'ride' });
      if (await ride.count()) { await ride.first().click(); await page.waitForTimeout(500); }
      await page.locator('[data-ht-stop="1"] [data-ht-act="go"]:visible').click({ timeout: 10_000 });
      await page.waitForTimeout(2500);
      await page.locator('#homes-decorate-btn:visible').click({ timeout: 15_000 });
      await page.waitForTimeout(700);
      const g = await look(page);
      assert.equal(g.text, 'Add floor');
      assert.equal(g.state, 'building');
      assert.equal(g.off, true, 'plainly off while a floor is being built');
      assert.equal(g.border, 'dashed');
      assert.equal(g.chip, 'Building');
      assert.equal(g.note, TOWER_FLOOR_DIALOG.buildingNote);
      assert.deepEqual(g.covered, []);
      // aria-disabled, not disabled: a click still opens the dialog that says why (Playwright needs force).
      await page.locator('[data-tower-expand]:visible').click({ force: true });
      await page.waitForTimeout(300);
      const e = await dialog(page);
      assert.equal(e.title, 'A floor is being built');
      assert.equal(e.ok, 'Okay');
      assert.equal(e.go, '');
    });
  });

  it('Classic in Chrome at 1352x802, a full Tower: off, the reason, the full dialog', { timeout: 31 * 60_000 }, async () => {
    await withPage({ ui: 'classic', w: 1352, h: 802, floors: TOWER_CONFIG.MAX_FLOORS }, async (page) => {
      const f = await look(page);
      classicReady(f, '1352x802');
      assert.equal(f.state, 'max');
      assert.equal(f.off, true);
      assert.equal(f.chip, '');
      assert.equal(f.note, 'This building can’t have any more floors added.');
      await page.locator('[data-tower-expand]:visible').click({ force: true });
      await page.waitForTimeout(300);
      const d = await dialog(page);
      assert.equal(d.title, 'Your tower is already sooo tall!');
      assert.equal(d.ok, 'Okay');
      assert.equal(d.rows, 0);
    });
  });

  it('Classic in WebKit (Safari) at 1710x1073: Add floor in view, the header clear, the dialog opens', { timeout: 31 * 60_000 }, async () => {
    await withPage({ engine: 'webkit', ui: 'classic', w: 1710, h: 1073 }, async (page) => {
      classicReady(await look(page), 'webkit 1710x1073');
      await page.locator('[data-tower-expand]:visible').click();
      await page.waitForTimeout(300);
      assert.equal((await dialog(page))?.go, 'Click here to get going!');
    });
  });

  it('Modern at 1710x1073: Build a New Floor opens the same cost dialog, whose button starts the floor', { timeout: 31 * 60_000 }, async () => {
    await withPage({ ui: 'modern', w: 1710, h: 1073 }, async (page) => {
      const f = await look(page);
      assert.equal(f.text, 'Build a New Floor');
      assert.equal(f.art, '');
      assert.ok(f.inView && f.clickable);
      // No floor note in Modern (its button says it); the only note is Nudgery II's (7fa581299b8) for a player without it.
      assert.ok(['', FINE_TOUCH_TEACHES].includes(f.note), `no floor note in Modern (${f.note})`);
      await page.locator('[data-tower-expand]:visible').click();
      await page.waitForTimeout(300);
      const d = await dialog(page);
      assert.ok(d, 'the dialog opens in Modern too (a player, 12-05)');
      assert.equal(d.go, 'Click here to get going!');
      assert.equal((await look(page)).expanding, '0', 'opening the dialog starts nothing');
      await page.locator('[data-home-expand-go="tower"]').click();
      await page.waitForFunction(() => [...document.querySelectorAll('canvas')].some((c) => c.dataset.towerExpanding === '1'), null, { timeout: 15_000 });
    });
  });
});
