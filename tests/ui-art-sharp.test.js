/**
 * Sharp pictures in the game's own UI (Austin 2026-12-01, a 2x desktop screenshot of the start card:
 * "The Feat icon is blurry."). The Today list drew the Feat badge from the client's 30 x 25 bitmap at
 * 40 css px, 80 device px on a 2x screen, though the game already had its vector trace
 * (assets/sprites/feat_badge_small.svg). The website pages have tests/page-art-sharp.test.js ("a page
 * never draws a picture bigger than its sharpest file"); this is the same rule for the game's start card,
 * HUD and panels, measured in Chrome at 1440 x 900, 2x (tools/qa/ui-sharp.mjs): a picture may be drawn at
 * most SHARP_SLACK (1.25) device px a file px, and never from a smaller file when the game has a sharper one.
 * Reproduction: fails on e72542c095d (the start card's and the Feat panel's Feat badge, 2.67 and 1.84).
 * Run: node --test tests/ui-art-sharp.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import '../tools/qa/playwright-env.mjs';
import { judgePictures, picturesOnPage, publicPath, rate, sharpestWidth, SHARP_SLACK } from '../tools/qa/ui-sharp.mjs';
import { ART_SLACK, artFit, pageArtUrl, sharpestArtUrl } from '../public/js/sharp-art.js?fresh=ui-art-sharp';
import { source as pageArtListSource } from '../tools/page-art/game-list.mjs';

const root = join(import.meta.dirname, '..');
const pub = join(root, 'public');
const read = (p) => readFileSync(join(root, p), 'utf8');

/**
 * Pictures the HUD and panels draw bigger than any file the game has for them (no @3x, no vector): left
 * as they are, each with why. A new picture drawn too big fails until it is drawn from a sharper file or
 * named here.
 */
const NO_SHARPER_FILE = {
  'assets/ui/familiar/quests_small.webp': 'the client\'s 32 x 32 quest book bitmap (the Quests header at 28 css px, the quest dialogue at 32): no larger original',
  'assets/imagination/ui/redeal.webp': 'the client\'s 16 x 16 re-deal arrow on the Upgrades hand, drawn at its own size: no larger original',
};

describe('the rule', () => {
  it('a picture is too big past 1.25 device px a file px; an .svg is never too big', () => {
    assert.equal(SHARP_SLACK, 1.25);
    const row = (url, natural, drawn, dpr = 2) => ({ where: 'x', url, natural, drawn, dpr });
    // The start card's Feat badge before the fix: 30 px drawn at 40 css px on a 2x screen.
    const feat = rate(row('http://h/assets/sprites/feat_badge_small.webp?v=1', 30, 40), pub);
    assert.equal(feat.over, 2.67);
    assert.equal(feat.best, 'assets/sprites/feat_badge_small.svg', 'its vector twin is the sharpest file');
    assert.equal(feat.sharper, true);
    assert.equal(judgePictures([row('/assets/sprites/feat_badge_small.svg', 30, 400)], pub).length, 0);
    // The Construction Tool icon: 48 px at 40 css px is 1.67 over; its @3x (144 px) and its page-art
    // render (432 px, js/sharp-art.js) are in the game, the render the sharpest.
    const tool = rate(row('/assets/sprites/icons/construction_tool.webp', 48, 40), pub);
    assert.equal(tool.sharper, true);
    assert.equal(tool.best, 'assets/page-art/sprites/icons/construction_tool@9x.webp');
    assert.equal(judgePictures([row('/assets/sprites/icons/construction_tool@3x.webp', 144, 40)], pub).length, 0);
    assert.deepEqual(sharpestWidth('assets/sprites/icons/construction_tool.webp', 48, pub), { width: 432, file: 'assets/page-art/sprites/icons/construction_tool@9x.webp' });
    assert.deepEqual(sharpestWidth('assets/sprites/icons/construction_tool@3x.webp', 144, pub), { width: 432, file: 'assets/page-art/sprites/icons/construction_tool@9x.webp' });
    assert.deepEqual(sharpestWidth('assets/page-art/sprites/icons/construction_tool@9x.webp', 432, pub), { width: 432, file: 'assets/page-art/sprites/icons/construction_tool@9x.webp' });
    assert.equal(publicPath('http://127.0.0.1:1/assets/a%20b.webp?v=12'), 'assets/a b.webp');
  });

  it('the start card and the Feat panel name the sharp files (the project tile shows online only)', () => {
    const today = read('public/js/features/start-today-feature.js');
    assert.match(today, /const FEAT_ICON = 'assets\/sprites\/feat_badge_small\.svg';/);
    assert.match(today, /const PROJECT_ICON = 'assets\/sprites\/icons\/construction_tool@3x\.webp';/);
    assert.match(today, /const IDLE_SKILL_ICON = 'assets\/imagination\/cards\/art_brain\.svg';/);
    for (const page of ['public/play/index.html', 'public/play/online/index.html']) {
      assert.match(read(page), /<img src="assets\/sprites\/feat_badge_small\.svg\?v=[0-9a-f]{8}" class="ui-sheet-icon"/, page);
      assert.doesNotMatch(read(page), /feat_badge_small\.webp/, page);
    }
  });
});

describe('big pictures from the sharpest art (R59b, lane disc1202b)', () => {
  // Austin 2026-12-02, the first-time item discovery card at 2x: "This icon is blurry." The card drew the
  // Bugsbury Creme Egg's 72 x 57 @3x icon across 88 css px, 2.44 device px a file px.
  it('an icon takes its page-art render, else its @3x, else itself', () => {
    assert.equal(ART_SLACK, SHARP_SLACK);
    assert.equal(sharpestArtUrl('assets/sprites/icons/egghunt_egg_2.webp'), 'assets/page-art/sprites/icons/egghunt_egg_2@9x.webp');
    assert.equal(sharpestArtUrl('assets/sprites/icons/egghunt_egg_2@3x.webp'), 'assets/page-art/sprites/icons/egghunt_egg_2@9x.webp');
    assert.equal(pageArtUrl('assets/badges/1star_cuisinartist.webp'), 'assets/page-art/badges/1star_cuisinartist@2x.webp');
    // No page art (no vector source drew it sharper than its @3x): the @3x.
    assert.equal(sharpestArtUrl('assets/sprites/icons/focusing_orb.webp'), 'assets/sprites/icons/focusing_orb@3x.webp');
    // The remade Batterfly Bar has page art from its own drawing since W528; a picture with one file is itself.
    assert.equal(sharpestArtUrl('assets/sprites/icons/batterfly_bar.webp'), 'assets/page-art/sprites/icons/batterfly_bar@9x.webp');
    assert.equal(sharpestArtUrl('assets/sprites/icons/one_file_only.webp'), 'assets/sprites/icons/one_file_only.webp');
    assert.equal(sharpestArtUrl(''), '');
  });

  it('a picture fills its box only as far as its file is sharp', () => {
    // The egg's page art (216 x 171) fills the 88 px box on a 2x screen.
    assert.deepEqual(artFit({ w: 216, h: 171, boxW: 88, boxH: 88, dpr: 2 }), { w: 88, h: 69.67, capped: false });
    // Its @3x (72 x 57) would be held to 45 css px: 1.25 device px a file px.
    assert.deepEqual(artFit({ w: 72, h: 57, boxW: 88, boxH: 88, dpr: 2 }), { w: 45, h: 35.63, capped: true });
    assert.equal(artFit({ w: 30, h: 30, boxW: 88, boxH: 88, dpr: 2, url: 'a.svg' }).capped, false);
    assert.equal(artFit({ w: 0, h: 10, boxW: 88, boxH: 88 }), null);
  });

  it('js/page-art-list.js lists the page art on disk (node tools/page-art/game-list.mjs)', () => {
    assert.equal(read('public/js/page-art-list.js'), pageArtListSource(pub));
  });
});

let chromium = null;
try {
  ({ chromium } = await import('playwright'));
} catch {
  chromium = null;
}

describe('the game UI in Chrome at 1440 x 900, 2x', { skip: !chromium && 'no playwright' }, () => {
  let server = null;
  let chrome = null;
  let base = '';
  let ctx = null;
  let page = null;
  const seen = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: pub });
    base = `http://127.0.0.1:${server.address().port}`;
    chrome = await openBrowser({ label: 'ui art sharp test', waitMs: 30 * 60_000 });
    ctx = await chrome.browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    page = await ctx.newPage();
    const q = 'questoffer=off&qurazy=off&companions=0&hstip=0';
    // A save first, so the next load shows a returning player's card (the Today list).
    await page.goto(`${base}/play/?autostart=1&resetgame=1&fresh=1&${q}`);
    await page.waitForFunction(() => window.groddlePack?.grant && Object.keys(localStorage).some((k) => /player_state/.test(k)), null, { timeout: 60_000 });
    await page.waitForTimeout(1500);
    await page.goto(`${base}/play/?${q}`);
    await page.waitForFunction(() => document.querySelector('#start-today:not([hidden]) [data-tile="feat"]:not([hidden]) img[src]')?.complete && !document.body.classList.contains('is-booting'), null, { timeout: 30_000 });
    await page.waitForTimeout(600);
    seen.card = await picturesOnPage(page, '#overlay');
    await page.locator('#start-btn').click();
    await page.waitForFunction(() => document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 15_000 });
    await page.waitForTimeout(1500);
    seen.hud = await picturesOnPage(page, 'body');
    for (const [name, sel] of [['feat', '#feat-btn'], ['quests', '#quest-btn'], ['make', '#make-btn'], ['map', '#map-btn'], ['mail', '#mail-btn'], ['menu', '#more-btn'], ['skills', '#skills-btn'], ['badges', '#achieve-btn'], ['buffs', '#buffs-btn'], ['upgrades', '#img-btn']]) {
      await page.evaluate((s) => document.querySelector(s)?.click(), sel);
      await page.waitForTimeout(600);
      seen[name] = await picturesOnPage(page, 'body');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
    }
  }, { timeout: 31 * 60_000 });
  after(async () => {
    await ctx?.close();
    await chrome?.close();
    await server?.stop?.();
  });
  const show = (rows) => rows.map((r) => `${r.where}: ${r.file} (${r.natural} px) drawn at ${r.drawn.toFixed(1)} css px, ${r.over}x${r.sharper ? `, draw it from ${r.best}` : ''}`);

  it('the start card draws every picture at or under its file, the Feat badge from its vector trace', () => {
    const feat = seen.card.find((r) => /start-tile/.test(r.where) && /feat_badge_small/.test(r.url));
    assert.ok(feat, 'the Today list shows the Feat');
    assert.equal(publicPath(feat.url), 'assets/sprites/feat_badge_small.svg');
    assert.deepEqual(show(judgePictures(seen.card, pub)), []);
  });

  it('the Feat panel (H) draws its badge from the vector trace', () => {
    const icon = seen.feat.find((r) => r.where.startsWith('#feat-panel'));
    assert.ok(icon, 'the Feat panel header shows the badge');
    assert.equal(publicPath(icon.url), 'assets/sprites/feat_badge_small.svg');
    assert.deepEqual(show(judgePictures(seen.feat, pub).filter((r) => r.where.startsWith('#feat-panel'))), []);
  });

  it('the HUD and panels never draw a picture from a smaller file than the game has, and the rest are known', () => {
    const all = Object.values(seen).flat();
    assert.ok(all.length > 100, `${all.length} pictures measured`);
    const bad = judgePictures(all, pub);
    assert.deepEqual(show(bad.filter((r) => r.sharper)), [], 'a sharper file is in the game: draw from it');
    const unknown = [...new Set(bad.filter((r) => !r.sharper && !NO_SHARPER_FILE[r.file]).map((r) => show([r])[0]))];
    assert.deepEqual(unknown, [], 'drawn bigger than any file the game has: make a sharper file or name it in NO_SHARPER_FILE');
    const flagged = new Set(bad.map((r) => r.file));
    assert.deepEqual(Object.keys(NO_SHARPER_FILE).filter((f) => !flagged.has(f)), [], 'NO_SHARPER_FILE names only pictures still drawn too big');
  });
});

/**
 * The first-time item discovery card (#861) and every Get Info card share its picture (js/ui/item-info-window.js).
 * Reproduction: fails on integ090 4169f7b8245 (the Bugsbury Creme Egg's @3x drawn at 2.44 device px a file px).
 */
describe('the Get Info card\'s picture in Chrome at 1440 x 900, 2x', { skip: !chromium && 'no playwright' }, () => {
  let server = null;
  let chrome = null;
  let page = null;
  const cards = {};
  const q = 'autostart=1&resetgame=1&fresh=1&questoffer=off&qurazy=off&companions=0&hstip=0';
  // Page art, a capped @3x (focusing_orb) and our own page art (batterfly_bar): a card each since #1198 (1c80e02414b), OK brings the next.
  const BATCH = ['pickle', 'cloud_11_smoothie', 'hot_pepper', 'focusing_orb', 'batterfly_bar'];
  const measure = async () => {
    const cls = await page.evaluate(() => document.getElementById('item-info')?.dataset.itemInfo || '');
    const pic = '#item-info:not([hidden]) .item-info-pic img:not(.item-info-burst)';
    await page.waitForFunction((sel) => document.querySelector(sel)?.complete && document.querySelector(sel).naturalWidth, pic, { timeout: 15_000 });
    await page.waitForTimeout(200);
    const rows = (await picturesOnPage(page, '#item-info .item-info-pic')).filter((r) => !/burst/.test(r.url));
    const capped = await page.evaluate((sel) => document.querySelector(sel)?.dataset.artCapped || '', pic);
    cards[cls] = { row: rows[0], capped };
  };
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: pub });
    const base = `http://127.0.0.1:${server.address().port}`;
    chrome = await openBrowser({ label: 'ui art sharp test (get info)', waitMs: 30 * 60_000 });
    const ctx = await chrome.browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    page = await ctx.newPage();
    const card = () => page.waitForFunction(() => document.querySelector('#item-info:not([hidden]) .item-info-card.is-new'), null, { timeout: 45_000 });
    await page.goto(`${base}/play/?${q}&discoverydemo=1&discoveryitem=egghunt_egg_2`);
    await card();
    await measure();
    await page.goto(`${base}/play/?${q}&discoverydemo=batch&discoveryitem=${BATCH.join(',')}`);
    await card();
    for (let i = 0; i < BATCH.length; i += 1) {
      await measure();
      const shown = await page.evaluate(() => document.getElementById('item-info')?.dataset.itemInfo || '');
      await page.locator('#item-info [data-item-info-ok]').click();
      // The next card comes up in its turn (another item), or none is left.
      if (i < BATCH.length - 1) await page.waitForFunction((was) => { const el = document.getElementById('item-info'); return el && !el.hidden && el.querySelector('.item-info-card.is-new') && el.dataset.itemInfo && el.dataset.itemInfo !== was; }, shown, { timeout: 15_000 }).catch(() => {});
    }
  }, { timeout: 31 * 60_000 });
  after(async () => {
    await chrome?.close();
    await server?.stop?.();
  });

  it('the Bugsbury Creme Egg is drawn from its page-art render, filling the box, sharp', () => {
    const egg = cards.egghunt_egg_2;
    assert.ok(egg?.row, 'the discovery card shows the egg');
    const r = rate(egg.row, pub);
    assert.equal(r.file, 'assets/page-art/sprites/icons/egghunt_egg_2@9x.webp', `drawn from ${r.file}`);
    assert.ok(r.over <= SHARP_SLACK, `${r.over} device px a file px`);
    assert.ok(egg.row.drawn >= 86, `as wide as the 88 px box (${egg.row.drawn})`);
    assert.equal(egg.capped, '');
  });

  it('every card in a batch draws the sharpest file it has, never past 1.25 device px a file px', () => {
    for (const cls of BATCH) {
      const c = cards[cls];
      assert.ok(c?.row, `${cls}: its card was shown`);
      const r = rate(c.row, pub);
      assert.equal(r.sharper, false, `${cls}: ${r.file} drawn, ${r.best} is sharper`);
      assert.ok(r.over <= SHARP_SLACK, `${cls}: ${r.file} at ${r.over} device px a file px`);
    }
    // Page art fills the box; the one with no sharp file is held smaller, centred in it.
    for (const cls of ['pickle', 'cloud_11_smoothie', 'hot_pepper', 'batterfly_bar']) assert.equal(cards[cls].capped, '', cls);
    assert.equal(cards.focusing_orb.capped, '1');
    assert.equal(publicPath(cards.focusing_orb.row.url), 'assets/sprites/icons/focusing_orb@3x.webp');
  });
});
