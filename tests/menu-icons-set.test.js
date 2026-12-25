/**
 * ICONSK: Modern's icons are one hand-written set (tools/menu-icons SET).
 * - Austin 2026-11-30, the Modern Menu at 2x: "A few of the icons like home, what's new, Encyclopedia and Stuck
 *   look blurry." Home was a 17 x 14 client bitmap, Encyclopedia 28 x 18, I'm stuck 20 x 21, What's new 25 x 25,
 *   shown at 20 to 24 px beside thin line icons and card art.
 * - Then, after the preview: "For the modern interface, can we just redo all of the icons using the outline 2
 *   color style?" Every icon in Modern's Menu and top bar is a 24 px outline icon in exactly two colours (ink =
 *   --text, accent = --accent), game things included; only the Player card's face stays a picture. Classic is
 *   untouched. The loading card's Qurazy Quoin is the traced vector.
 * Run: node --test tests/menu-icons-set.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import '../tools/qa/playwright-env.mjs';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const css = read('public/style.css');
const block = (from, to) => css.slice(css.indexOf(from), css.indexOf(to));
const MENU_CSS = block('/* === MENU822 (lane menuk) === */', '/* === end MENU822 === */');
const BAR_CSS = css.indexOf('/* === ICONSK') >= 0 ? block('/* === ICONSK (lane iconsk) === */', '/* === end ICONSK === */') : '';
const bare = (u) => u.replace(/\?v=[0-9a-f]+$/, '');

/** Every Modern Menu row, by its selector in the MENU822 block (game things included). */
const MENU_ROWS = [':is(#skills-btn, #menu-study-btn)', '#img-btn', ':is(#projects-btn, #menu-featured-btn)', '#feat-btn', '#calendar-btn', '#encyclopedia-btn',
  '#stuck-btn', '#menu-quest-btn', '#menu-make-btn', '#menu-map-btn', '#menu-mail-btn', '#menu-imagination-btn', '#menu-sound-btn',
  '#menu-camera-btn', '#player-card-btn', '#achieve-btn', '#buffs-btn', '#avatar-btn', '#home-btn', '#snaps-btn', '#quoin-focus-btn', '#buddies-btn', '#groups-btn',
  '#auctions-btn', '#trade-request-btn', '#keys-btn', '#settings-btn', '#whats-new-btn', '#guide-btn', '#support-btn', '#idea-list-btn', '#switch-character-btn', '#signout-btn',
  '#multiplayer-btn', '#account-btn', '#phone-page-btn'];
/** Every Modern top bar button with an icon (the iMG cloud and the report beetle included). */
const BAR_BUTTONS = ['quest-btn', 'make-btn', 'map-btn', 'imagination-btn', 'mail-btn', 'bug-btn', 'sound-btn', 'more-btn', 'quest-pins-btn', 'fullscreen-btn', 'social-btn'];
const BAR_SHOWN = ['quest-btn', 'make-btn', 'map-btn', 'imagination-btn', 'mail-btn', 'bug-btn', 'sound-btn', 'more-btn'];

/** A token's colour, following var() into the palette. */
function token(name) {
  const m = css.match(new RegExp(`\\n\\s+${name}:\\s*([^;]+);`));
  assert.ok(m, `token ${name}`);
  const v = m[1].trim();
  const ref = v.match(/^var\((--[\w-]+)\)$/);
  return ref ? token(ref[1]) : v.toLowerCase();
}
const INK = token('--text');
const ACCENT = token('--accent');

/** The icon URL a rule in `text` gives `selector` (var `prop`). */
function iconFor(text, selector, prop) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = text.match(new RegExp(`${esc} \\{ ${prop}: url\\("([^"]+)"\\); \\}`));
  return m ? bare(m[1]) : null;
}
/** The colours a file uses. */
const coloursOf = (svg) => new Set([...svg.matchAll(/#[0-9a-fA-F]{3,6}\b/g)].map((m) => m[0].toLowerCase()));
/** True when `rel` is an outline icon of the set: 24 px grid, one 1.75 stroke, round, no gradient, ink and accent only. */
function inSet(rel) {
  if (!/^assets\/ui\/menu\/[a-z]+\.svg$/.test(rel) || !existsSync(join(root, 'public', rel))) return false;
  const svg = read(`public/${rel}`);
  const colours = coloursOf(svg);
  return /viewBox="0 0 24 24"/.test(svg) && /<svg [^>]*fill="none"/.test(svg) && /<svg [^>]*stroke-width="1\.75"/.test(svg)
    && /stroke-linecap="round" stroke-linejoin="round"/.test(svg) && !/Gradient|clip-path|opacity|<image/.test(svg)
    && colours.has(INK) && colours.has(ACCENT) && [...colours].every((c) => c === INK || c === ACCENT);
}

describe('one two-colour outline icon set for Modern', () => {
  it('the set is two colours across every file: Modern\'s ink and its accent', () => {
    assert.equal(INK, '#33241a');
    assert.equal(ACCENT, '#6b4c9e');
    const files = readdirSync(join(root, 'public/assets/ui/menu')).filter((f) => f.endsWith('.svg'));
    assert.ok(files.length >= 40, `${files.length} icons`);
    const all = new Set();
    for (const f of files) {
      assert.ok(inSet(`assets/ui/menu/${f}`), `${f} is an outline icon in ink and accent`);
      for (const c of coloursOf(read(`public/assets/ui/menu/${f}`))) all.add(c);
    }
    assert.deepEqual([...all].sort(), [ACCENT, INK].sort());
    assert.deepEqual(readdirSync(join(root, 'public/assets/ui/menu')).filter((f) => !f.endsWith('.svg')), [], 'no bitmaps');
  });
  it('every Menu row is from the set, game things included (no picture but your own face)', () => {
    for (const sel of MENU_ROWS) {
      const url = iconFor(MENU_CSS, sel, '--menu-icon');
      assert.ok(url && inSet(url), `${sel}: ${url} is from the set`);
    }
    assert.equal(iconFor(MENU_CSS, '#feat-btn', '--menu-icon'), 'assets/ui/menu/feat.svg', 'Feat is the outline Feat');
    const urls = [...MENU_CSS.matchAll(/url\("([^"]+)"\)/g)].map((m) => bare(m[1]));
    assert.ok(urls.length >= 32 && urls.every(inSet), `every icon URL in the Menu block is from the set: ${urls.filter((u) => !inSet(u))}`);
    // The Player card shows your own face over its fallback icon.
    assert.match(MENU_CSS, /#player-card-btn\[data-menu-face\] \{ padding-left: var\(--space-2\); background-image: none; \}/);
  });
  it('the top bar wears the same set at rest, the iMG cloud and the beetle included, no hover swap', () => {
    assert.ok(BAR_CSS, 'the top bar has its icon block');
    for (const id of BAR_BUTTONS) {
      const url = iconFor(BAR_CSS, `[data-ui="modern"] .top-bar #${id}`, '--bar-icon');
      assert.ok(url && inSet(url), `#${id}: ${url} is from the set`);
    }
    assert.ok(inSet(iconFor(BAR_CSS, '[data-ui="modern"] .top-bar #sound-btn[data-muted="true"]', '--bar-icon')), 'muted has its own icon');
    assert.ok(inSet(iconFor(BAR_CSS, '[data-ui="modern"] .top-bar #fullscreen-btn[aria-pressed="true"]', '--bar-icon')), 'leave full screen');
    assert.equal(iconFor(BAR_CSS, '[data-ui="modern"] .top-bar #quest-btn', '--bar-icon'), iconFor(MENU_CSS, '#menu-quest-btn', '--menu-icon'));
    assert.doesNotMatch(BAR_CSS, /:hover|:focus-visible/, 'the icons show at rest (no grey-at-rest swap)');
    // The Settings window's icons are the set's too.
    for (const m of css.matchAll(/\.settings-(?:window \.set-link-icon\[data-icon="\w+"\]|icon) \{[^}]*url\("([^"]+)"\)/g)) assert.ok(inSet(bare(m[1])), m[1]);
  });
  it('Classic keeps its own art: the line SVGs and pictures stay in the markup, every icon rule is Modern-only', () => {
    const html = read('public/play/index.html');
    for (const id of ['quest-btn', 'make-btn', 'map-btn', 'mail-btn', 'more-btn']) assert.match(html, new RegExp(`id="${id}"[^>]*><svg viewBox="0 0 20 20"`), `#${id} keeps its line SVG`);
    assert.match(html, /id="imagination-btn"[^>]*><img src="assets\/imagination\/ui\/imagination_button\.webp/);
    assert.match(read('public/js/features/bug-report-feature.js'), /el\('img', \{ src: 'assets\/ui\/bug_icon\.webp'/);
    for (const line of BAR_CSS.split('\n').filter((l) => /\{/.test(l) && !l.startsWith('/*') && !l.startsWith(' '))) assert.match(line, /^\[data-ui="modern"\]/, line);
    assert.doesNotMatch(read('public/css/classic.css'), /assets\/ui\/menu\//);
  });
  it('the Feat trace stays a file (the Menu uses the outline Feat); the loading card\'s Qurazy is the traced vector', async () => {
    const feat = read('public/assets/sprites/feat_badge_small.svg');
    assert.match(feat, /viewBox="0 0 30 25"/);
    assert.match(feat, /feat_badge_small\.png/);
    // Austin 2026-11-30: "This icon on the loading screen looks blurry. In-game it looks fine." (a 31 x 33 bitmap)
    const fx = read('public/js/screen-fx.js');
    assert.match(fx, /<img class="st-qurazy" data-st-qurazy src="assets\/sprites\/loading\/qurazy_quoin\.svg"/);
    assert.ok(!existsSync(join(root, 'public/assets/sprites/loading/qurazy_quoin.webp')), 'the bitmap is gone');
    const { loadingSvg, LOADING_URL } = await import('../tools/quoin-art/loading.mjs');
    assert.equal(LOADING_URL, 'assets/sprites/loading/qurazy_quoin.svg');
    assert.equal(read(`public/${LOADING_URL}`), loadingSvg(), 'current (node tools/quoin-art/loading.mjs)');
    assert.match(css, /\.st-qurazy \{ width: calc\(31px \* var\(--st-k\)\); height: calc\(33px \* var\(--st-k\)\); \}/, 'the same box');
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
    await page.waitForFunction(() => window.groddlePack?.grant && document.getElementById('more-list') && document.getElementById('bug-btn'), null, { timeout: 60_000 });
    await page.waitForTimeout(1200);
    return { ctx, page };
  };

  it('Modern: every shown Menu row and top bar button paints a set icon, at rest', { timeout: 150_000 }, async () => {
    const { ctx, page } = await open('modern');
    try {
      const bar = await page.evaluate((ids) => ids.map((id) => {
        const b = document.getElementById(id);
        const art = b.querySelector(':scope > svg:not(.menu-study-ring), :scope > img');
        return [id, getComputedStyle(b, '::before').backgroundImage, art ? getComputedStyle(art).display : 'none'];
      }), BAR_SHOWN);
      for (const [id, bg, artShown] of bar) {
        assert.match(bg, /\/assets\/ui\/menu\/[a-z]+\.svg/, `#${id} paints a set icon at rest`);
        assert.equal(artShown, 'none', `#${id}'s Classic art is hidden in Modern`);
      }
      await page.locator('#more-btn').click();
      await page.waitForTimeout(400);
      const rows = await page.evaluate(() => [...document.querySelectorAll('#more-list .menu-section > :is(button, a[href])')]
        .filter((b) => b.getClientRects().length).map((b) => [b.id, getComputedStyle(b).backgroundImage]));
      assert.ok(rows.length >= 12, `${rows.length} rows`);
      for (const [id, bg] of rows) {
        if (id === 'player-card-btn' && bg === 'none') continue; // your face
        assert.match(bg, /\/assets\/ui\/menu\/[a-z]+\.svg(\?v=[0-9a-f]+)?"\)$/, `${id}: ${bg}`);
      }
      assert.ok(rows.some(([id]) => id === 'feat-btn'), 'Feat is shown');
    } finally {
      await ctx.close();
    }
  });

  it('Classic: the top bar keeps its line SVGs and pictures and paints no set icon', { timeout: 150_000 }, async () => {
    const { ctx, page } = await open('classic');
    try {
      const bar = await page.evaluate((ids) => ids.filter((id) => !['sound-btn', 'imagination-btn'].includes(id)).map((id) => {
        const b = document.getElementById(id);
        return [id, getComputedStyle(b, '::before').backgroundImage, getComputedStyle(b.querySelector(':scope > svg, :scope > img')).display];
      }), BAR_SHOWN);
      for (const [id, bg, shown] of bar) {
        assert.doesNotMatch(bg, /assets\/ui\/menu\//, `#${id}`);
        assert.notEqual(shown, 'none', `#${id} keeps its own art`);
      }
    } finally {
      await ctx.close();
    }
  });
});
