/**
 * ICONSK (Austin 2026-11-30, the Modern Menu at 2x: "A few of the icons like home, what's new, Encyclopedia
 * and Stuck look blurry. Should we just maybe redo the icons with our own modern illustration set?"): every
 * Modern Menu and top bar control wears one drawn SVG set (tools/menu-icons SET), built on the item menu's
 * Info icon. Before, Home was a 17 x 14 client bitmap, Encyclopedia 28 x 18, I'm stuck 20 x 21, What's new
 * 25 x 25, all shown at 20 to 24 px, beside thin line icons. Game things keep Tiny Speck's art (the Skills
 * brain, the Feat badge, Badges, Buffs, Look, the iMG cloud, the report beetle); Classic is untouched.
 * Run: node --test tests/menu-icons-set.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import '../tools/qa/playwright-env.mjs';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const css = read('public/style.css');
const block = (from, to) => css.slice(css.indexOf(from), css.indexOf(to));
const MENU_CSS = block('/* === MENU822 (lane menuk) === */', '/* === end MENU822 === */');
const BAR_CSS = css.indexOf('/* === ICONSK') >= 0 ? block('/* === ICONSK (lane iconsk) === */', '/* === end ICONSK === */') : '';
const bare = (u) => u.replace(/\?v=[0-9a-f]+$/, '');

/** Menu rows that are controls (not game things), by their selector in the MENU822 block. */
const CONTROL_ROWS = ['#img-btn', ':is(#projects-btn, #menu-featured-btn)', '#encyclopedia-btn', '#stuck-btn', '#menu-quest-btn', '#menu-make-btn',
  '#menu-map-btn', '#menu-mail-btn', '#menu-imagination-btn', '#menu-sound-btn', '#menu-camera-btn', '#player-card-btn', '#home-btn', '#snaps-btn',
  '#buddies-btn', '#groups-btn', '#auctions-btn', '#trade-request-btn', '#keys-btn', '#settings-btn', '#whats-new-btn', '#support-btn',
  '#switch-character-btn', '#signout-btn', '#multiplayer-btn', '#account-btn', '#phone-page-btn'];
/** Game things: selector -> the Tiny Speck art they keep. */
const GAME_ROWS = {
  ':is(#skills-btn, #menu-study-btn)': 'assets/ui/menu/study.svg', // the brain card
  '#feat-btn': 'assets/sprites/feat_badge_small.svg', // a hand trace of the client's 30 x 25 bitmap
  '#achieve-btn': 'assets/ui/menu/badges.svg', // the achievement card
  '#buffs-btn': 'assets/sprites/icons/spinach@3x.webp',
  '#avatar-btn': 'assets/ui/menu/look.svg', // the walking Glitch card
};
const BAR_BUTTONS = ['quest-btn', 'make-btn', 'map-btn', 'mail-btn', 'sound-btn', 'more-btn'];

/** The icon URL a rule in `text` gives `selector` (var `prop`). */
function iconFor(text, selector, prop) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = text.match(new RegExp(`${esc} \\{ ${prop}: url\\("([^"]+)"\\); \\}`));
  return m ? bare(m[1]) : null;
}
/** True when `rel` is a file of our set: a 24 px SVG with the Info icon's make (gradient, shine, outline). */
function inSet(rel) {
  if (!/^assets\/ui\/menu\/[a-z]+\.svg$/.test(rel) || !existsSync(join(root, 'public', rel))) return false;
  const svg = read(`public/${rel}`);
  return /viewBox="0 0 24 24"/.test(svg) && /<linearGradient id="w"/.test(svg) && /clip-path="url\(#c\d+\)"/.test(svg) && /stroke-width="1\.3"/.test(svg);
}

describe('one illustrated icon set for Modern\'s controls', () => {
  it('every Menu control row is an SVG from the set (no client bitmap scaled up)', () => {
    for (const sel of CONTROL_ROWS) {
      const url = iconFor(MENU_CSS, sel, '--menu-icon');
      assert.ok(url, `${sel} has an icon`);
      assert.ok(inSet(url), `${sel}: ${url} is from the set`);
    }
    // Nothing in the block is a raster under 48 px other than the game things.
    const rasters = [...MENU_CSS.matchAll(/\.more-list (.+?) \{ --menu-icon: url\("([^"]+\.(?:webp|png))(?:\?v=[0-9a-f]+)?"\)/g)].map((m) => m[1]);
    assert.deepEqual(rasters.sort(), ['#buffs-btn']);
  });
  it('the game things keep Tiny Speck\'s art', () => {
    for (const [sel, want] of Object.entries(GAME_ROWS)) assert.equal(iconFor(MENU_CSS, sel, '--menu-icon'), want, sel);
    for (const [name, card] of [['study', 'art_brain'], ['badges', 'art_achievement'], ['look', 'art_avatar_walking']]) {
      assert.match(read(`public/assets/ui/menu/${name}.svg`), /ffdec/, `${name}.svg is the ${card} card picture, cut`);
    }
    // Feat: a faithful trace of Tiny Speck's feat_badge_small.png (Austin 2026-11-30: "The Feat icon still looks
    // blurry in the menu"), not restyled into the set; Classic keeps the bitmap.
    const feat = read('public/assets/sprites/feat_badge_small.svg');
    assert.match(feat, /viewBox="0 0 30 25"/);
    assert.match(feat, /feat_badge_small\.png/);
    assert.ok(!inSet('assets/sprites/feat_badge_small.svg'));
    assert.ok(existsSync(join(root, 'public/assets/sprites/feat_badge_small.webp')), 'Classic and the start card keep the bitmap');
    // The Player card shows your own face over its fallback icon.
    assert.match(MENU_CSS, /#player-card-btn\[data-menu-face\] \{ padding-left: var\(--space-2\); background-image: none; \}/);
  });
  it('the top bar\'s quest log, Make, Map, Mail, Sound and Menu are the same set; the iMG cloud and the beetle stay', () => {
    assert.ok(BAR_CSS, 'the top bar has its icon block');
    for (const id of BAR_BUTTONS) {
      const url = iconFor(BAR_CSS, `[data-ui="modern"] .top-bar #${id}`, '--bar-icon');
      assert.ok(url && inSet(url), `#${id}: ${url} is from the set`);
    }
    assert.ok(inSet(iconFor(BAR_CSS, '[data-ui="modern"] .top-bar #sound-btn[data-muted="true"]', '--bar-icon')), 'muted has its own icon');
    // Same picture in both places.
    assert.equal(iconFor(BAR_CSS, '[data-ui="modern"] .top-bar #quest-btn', '--bar-icon'), iconFor(MENU_CSS, '#menu-quest-btn', '--menu-icon'));
    assert.equal(iconFor(BAR_CSS, '[data-ui="modern"] .top-bar #map-btn', '--bar-icon'), iconFor(MENU_CSS, '#menu-map-btn', '--menu-icon'));
    assert.doesNotMatch(BAR_CSS, /#imagination-btn[^\n]*\{|#bug-btn[^\n]*\{/, 'no rule repaints the iMG cloud or the beetle');
    assert.match(read('public/play/index.html'), /id="imagination-btn"[^>]*><img src="assets\/imagination\/ui\/imagination_button\.webp/);
  });
  it('Classic keeps its own art: the line SVGs stay in the markup, every icon rule is Modern-only', () => {
    const html = read('public/play/index.html');
    for (const id of ['quest-btn', 'make-btn', 'map-btn', 'mail-btn', 'more-btn']) assert.match(html, new RegExp(`id="${id}"[^>]*><svg viewBox="0 0 20 20"`), `#${id} keeps its line SVG`);
    for (const line of BAR_CSS.split('\n').filter((l) => /\{/.test(l) && !l.startsWith('/*') && !l.startsWith(' '))) assert.match(line, /^\[data-ui="modern"\]/, line);
    assert.doesNotMatch(read('public/css/classic.css'), /assets\/ui\/menu\//);
  });
  it('the loading card\'s Qurazy Quoin is the traced vector, written by tools/quoin-art/loading.mjs', async () => {
    // Austin 2026-11-30: "This icon on the loading screen looks blurry. In-game it looks fine." (a 31 x 33 bitmap)
    const fx = read('public/js/screen-fx.js');
    assert.match(fx, /<img class="st-qurazy" data-st-qurazy src="assets\/sprites\/loading\/qurazy_quoin\.svg"/);
    assert.ok(!existsSync(join(root, 'public/assets/sprites/loading/qurazy_quoin.webp')), 'the bitmap is gone');
    const { loadingSvg, LOADING_URL } = await import('../tools/quoin-art/loading.mjs');
    assert.equal(LOADING_URL, 'assets/sprites/loading/qurazy_quoin.svg');
    assert.equal(read(`public/${LOADING_URL}`), loadingSvg(), 'current (node tools/quoin-art/loading.mjs)');
    assert.match(read(`public/${LOADING_URL}`), /<path id="cloud"/);
    assert.match(css, /\.st-qurazy \{ width: calc\(31px \* var\(--st-k\)\); height: calc\(33px \* var\(--st-k\)\); \}/, 'the same box');
  });
  it('the old client bitmaps nothing uses any more are gone', () => {
    for (const f of ['home', 'whatsnew', 'auctions', 'imagination', 'keys', 'support', 'trade']) assert.ok(!existsSync(join(root, `public/assets/ui/menu/${f}.webp`)), `${f}.webp`);
  });
});

let chromium = null;
try {
  ({ chromium } = await import('playwright'));
} catch {
  chromium = null;
}

describe('the icons in Chrome (Modern 1372 x 801 at 2x, and Classic)', { skip: !chromium && 'no playwright' }, () => {
  let server = null;
  let chrome = null;
  let base = '';
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: join(root, 'public') });
    base = `http://127.0.0.1:${server.address().port}`;
    chrome = await openBrowser({ label: 'menu icons test', waitMs: 30 * 60_000 });
  }, { timeout: 31 * 60_000 });
  after(async () => {
    await chrome?.close();
    await server?.stop?.();
  });
  const open = async (ui) => {
    const ctx = await chrome.browser.newContext({ viewport: { width: 1372, height: 801 }, deviceScaleFactor: 2 });
    await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    const page = await ctx.newPage();
    await page.goto(`${base}/play/?autostart=1&questoffer=off&hstip=0&fresh=1&resetgame=1&qurazy=off&companions=0&ui=${ui}`);
    await page.waitForFunction(() => window.groddlePack?.grant && document.getElementById('more-list'), null, { timeout: 60_000 });
    await page.waitForTimeout(1200);
    return { ctx, page };
  };

  it('Modern: every shown Menu row and top bar button paints a set SVG or its game art', { timeout: 150_000 }, async () => {
    const { ctx, page } = await open('modern');
    try {
      await page.locator('#more-btn').click();
      await page.waitForTimeout(400);
      const rows = await page.evaluate(() => [...document.querySelectorAll('#more-list .menu-section > :is(button, a[href])')]
        .filter((b) => b.getClientRects().length).map((b) => [b.id, getComputedStyle(b).backgroundImage]));
      assert.ok(rows.length >= 12, `${rows.length} rows`);
      const game = new Set(['skills-btn', 'menu-study-btn', 'feat-btn', 'achieve-btn', 'buffs-btn', 'avatar-btn']);
      for (const [id, bg] of rows) {
        const url = (bg.match(/url\("([^"]+)"\)/) || [])[1] || '';
        if (id === 'feat-btn') assert.match(url, /\/assets\/sprites\/feat_badge_small\.svg(\?v=[0-9a-f]+)?$/, 'Feat is the traced SVG');
        if (game.has(id)) continue;
        if (id === 'player-card-btn' && bg === 'none') continue; // your face
        assert.match(url, /\/assets\/ui\/menu\/[a-z]+\.svg(\?v=[0-9a-f]+)?$/, `${id}: ${bg}`);
      }
      const bar = await page.evaluate((ids) => ids.map((id) => {
        const b = document.getElementById(id);
        const svg = b.querySelector(':scope > svg');
        return [id, getComputedStyle(b, '::before').backgroundImage, svg ? getComputedStyle(svg).display : 'none'];
      }), BAR_BUTTONS);
      // Austin 2026-11-30: at rest the bar keeps its grey line icons; the coloured set icon shows on hover, focus or open.
      for (const [id, bg, svgShown] of bar) {
        assert.match(bg, /\/assets\/ui\/menu\/[a-z]+\.svg/, `#${id} has a set icon for hover`);
        if (id !== 'more-btn') assert.notEqual(svgShown, 'none', `#${id} shows its grey line SVG at rest`); // the Menu is open here: coloured
      }
      await page.hover('#map-btn');
      const hovered = await page.evaluate(() => {
        const b = document.getElementById('map-btn');
        return [getComputedStyle(b, '::before').display, getComputedStyle(b.querySelector(':scope > svg')).display];
      });
      assert.notEqual(hovered[0], 'none', 'hovered: the coloured icon shows');
      assert.equal(hovered[1], 'none', 'hovered: the line SVG steps aside');
    } finally {
      await ctx.close();
    }
  });

  it('Classic: the top bar keeps its line SVGs and paints no set icon', { timeout: 150_000 }, async () => {
    const { ctx, page } = await open('classic');
    try {
      const bar = await page.evaluate((ids) => ids.filter((id) => id !== 'sound-btn').map((id) => {
        const b = document.getElementById(id);
        return [id, getComputedStyle(b, '::before').backgroundImage, getComputedStyle(b.querySelector(':scope > svg')).display];
      }), BAR_BUTTONS);
      for (const [id, bg, svgShown] of bar) {
        assert.doesNotMatch(bg, /assets\/ui\/menu\//, `#${id}`);
        assert.notEqual(svgShown, 'none', `#${id} keeps its line SVG`);
      }
    } finally {
      await ctx.close();
    }
  });
});
