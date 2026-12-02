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
    // The Construction Tool icon: 48 px at 40 css px is 1.67 over, its @3x (144 px) is in the game.
    const tool = rate(row('/assets/sprites/icons/construction_tool.webp', 48, 40), pub);
    assert.equal(tool.sharper, true);
    assert.equal(tool.best, 'assets/sprites/icons/construction_tool@3x.webp');
    assert.equal(judgePictures([row('/assets/sprites/icons/construction_tool@3x.webp', 144, 40)], pub).length, 0);
    assert.deepEqual(sharpestWidth('assets/sprites/icons/construction_tool.webp', 48, pub), { width: 144, file: 'assets/sprites/icons/construction_tool@3x.webp' });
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
    await page.waitForFunction(() => document.querySelector('#start-today:not([hidden]) [data-tile="feat"]:not([hidden]) img[src]')?.complete, null, { timeout: 30_000 });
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
