/**
 * #1582 (Austin 2026-12-19): the character builder's wardrobe pane was taller than its window. The
 * card was 560 x 640 with a 340 tall scrolling pane inside it, so on a 1621 x 967 window the page
 * arrows sat half hidden, a top's colours were below the fold, scrolling to them hid the search and
 * the Top / Dress switch, and the colour row coming and going (a top of one colour) moved the pane.
 * Now the card is wide, the pane has no scroll of its own, tiles go six across, and the colour row,
 * the arrows' room and a full page's height are always kept. Plus the review's small fixes: the
 * header says where the look is saved (online: with the character on the account), the tabs take
 * the arrow keys, the hair search reads "hair styles", the Start fresh arrows sit by their names.
 *
 * Run: node --test tests/character-builder-layout-1582.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const css = read('public/style.css');
const classic = read('public/css/classic.css');
const game = read('public/game.js');
const solo = read('public/play/index.html');
const online = read('public/play/online/index.html');

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

const between = (src, a, b) => src.slice(src.indexOf(a), src.indexOf(b, src.indexOf(a)));
const panelOf = (html) => between(html, '<div id="avatar-panel"', '<!-- Street nameplate');

describe('#1582 the builder lays out in one view (static)', () => {
  it('the card is wide and one height; the parts pane has no scroll of its own', () => {
    assert.match(css, /\.avatar-panel \.avatar-card \{[^}]*width: min\(840px, calc\(100vw - 24px\)\);[^}]*height: min\(calc\(100% - 16px\), 780px\);/);
    const pane = between(css, '.avatar-swatches[data-mode="parts"] {', '}');
    assert.doesNotMatch(pane, /max-height|overflow/, pane);
    assert.match(pane, /container-type: inline-size;/);
  });

  it('tiles go six across in a wide pane, and a short page keeps a full page and the arrows keep their room', () => {
    assert.match(css, /@container \(min-width: 420px\) \{\s*\.avatar-tile-row \{ grid-template-columns: repeat\(6, minmax\(0, 1fr\)\); \}/);
    assert.match(css, /\[data-ui="modern"\] #avatar-swatches \.avatar-tile-row \{[^}]*min-height: calc\(/);
    assert.match(css, /\[data-ui="modern"\] #avatar-swatches \.avatar-pager\[hidden\] \{ display: flex; visibility: hidden; \}/);
    assert.match(css, /\.avatar-colourways \{[^}]*min-height: 28px;/);
    assert.match(css, /\.avatar-hat-note\[data-off\] \{ visibility: hidden; \}/);
  });

  it('clothes always get the colour row (Only one colour holds its place); face parts do not', () => {
    const fn = between(game, 'function renderStyleChips(', '// —— Builder preview ——');
    assert.match(game, /const COLOURWAY_TYPES = Object\.freeze\(\['hat', 'glasses', 'bracelet', 'coat', 'shirt', 'dress', 'pants', 'skirt', 'shoes'\]\);/);
    assert.match(fn, /const clothes = COLOURWAY_TYPES\.includes\(type\);/);
    assert.match(fn, /colours\.className = 'avatar-colourways';/);
    assert.match(fn, /item \? 'Only one colour' : 'Nothing worn'/);
    assert.match(fn, /\(colours \|\| box\)\.appendChild\(swatches\);/);
    // The hat note's line is kept while it is off.
    assert.match(fn, /note\.dataset\.off = '1';/);
  });

  it('a rebuild keeps the card where it was scrolled', () => {
    const fn = between(game, 'function renderVectorControls(box)', 'function renderVectorPane(box)');
    assert.match(fn, /const cardTop = card \? card\.scrollTop : 0;[\s\S]*renderVectorPane\(box\);[\s\S]*card\.scrollTop = cardTop;/);
  });

  it('the header says where the look is saved: this device solo, the account online', () => {
    assert.match(game, /const AVATAR_PANEL_META = `[^`]*\$\{isSolo\(\) \? 'Saved on this device\.' : 'Saved with this character on your account\.'\}`;/);
    assert.match(game, /if \(meta\) meta\.textContent = AVATAR_PANEL_META;/);
    assert.doesNotMatch(game, /textContent = 'Pick hair, face, clothes and colours from the original wardrobe\. Saved on this device\.'/);
    for (const html of [solo, online]) assert.doesNotMatch(panelOf(html), /Saved on this device/);
  });

  it('the two play pages carry the same builder markup, with a real group role (not a listbox of buttons)', () => {
    assert.equal(panelOf(solo), panelOf(online));
    assert.match(panelOf(solo), /id="avatar-tabs" role="tablist" aria-label="Parts"/);
    assert.match(panelOf(solo), /id="avatar-swatches" role="group" aria-label="Wardrobe"/);
  });

  it('the tabs take the arrows, Home and End', () => {
    const at = game.indexOf("document.getElementById('avatar-tabs')?.addEventListener('keydown'");
    assert.ok(at > 0);
    const fn = game.slice(at, at + 700);
    assert.match(fn, /ArrowRight: i \+ 1, ArrowLeft: i - 1, Home: 0, End: tabs\.length - 1/);
    assert.match(fn, /showBuilderTab\(tab\.dataset\.slot \|\| 'hair'\);\s*tab\.focus\(\);/);
  });

  it('small review fixes: the hair search, the Start fresh rows, the face slider names, Classic names the colour row', () => {
    assert.match(game, /if \(tab === 'hair'\) renderStyleChips\(box, 'hair', 'Hair'\);/);
    assert.match(css, /\.avatar-starter-row \{[^}]*grid-template-columns: minmax\(8\.5em, max-content\) auto auto auto;\s*justify-content: start;/);
    assert.match(css, /\.avatar-dims-part \{ display: flex; flex-direction: column-reverse; justify-content: flex-end;/);
    assert.match(classic, /:root\[data-ui="classic"\] #avatar-panel \.avatar-colourways-label \{/);
  });

  it('Look and Outfit are rows with their names in front, not on lines over the tabs (Austin 2026-12-24)', () => {
    assert.match(css, /\[data-ui="modern"\] \.avatar-tab-group \{[^}]*display: flex; align-items: center;/);
    assert.doesNotMatch(css.match(/\.avatar-tab-group-name \{[^}]*\}/)[0], /border|absolute/);
    assert.match(game, /set\.className = 'avatar-tab-set';\s*group\.append\(name, set\);/);
    assert.match(classic, /:is\(\.avatar-tab-group, \.avatar-tab-set\) \{ display: contents; \}/);
  });

  it('player words carry no long dashes', () => {
    for (const s of ['Only one colour', 'Nothing worn', 'Saved with this character on your account.', 'This hat hides your hair.']) {
      assert.ok(game.includes(s), s);
      assert.doesNotMatch(s, /[–—]/);
    }
  });
});

describe('#1582 in the browser (Modern, solo)', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'character-builder-layout-1582', waitMs: 30 * 60_000 });
  });
  after(async () => {
    await h.chrome?.close();
    if (h.server?.stop) await h.server.stop();
    else h.server?.close();
  });

  async function openTop(page) {
    await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&questfx=0&hstip=0`);
    await page.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 60_000 });
    await page.waitForTimeout(600);
    await page.evaluate(() => document.getElementById('avatar-btn')?.click());
    await page.waitForSelector('#avatar-panel:not([hidden]) .avatar-tab[data-slot="top"]', { timeout: 15_000 });
    await page.click('.avatar-tab[data-slot="top"]');
    await page.waitForSelector('.avatar-tile[data-type="shirt"]', { timeout: 15_000 });
  }
  async function pick(page, label) {
    for (let i = 0; i < 12 && await page.$('.avatar-page-prev:not(:disabled)'); i++) await page.click('.avatar-page-prev');
    for (let i = 0; i < 12; i++) {
      const t = await page.$(`.avatar-tile[title="${label}"]`);
      if (t) { await t.click(); await page.waitForTimeout(250); return; }
      await page.click('.avatar-page-next');
    }
    assert.fail(`no tile ${label}`);
  }
  /** Each part's box in the window, and the card's and pane's scroll. */
  const place = (page) => page.evaluate(() => {
    const box = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; };
    const card = document.querySelector('#avatar-panel .avatar-card');
    const pane = document.getElementById('avatar-swatches');
    return {
      vh: innerHeight,
      cardBottom: card.getBoundingClientRect().bottom,
      paneScrolls: pane.scrollHeight > pane.clientHeight + 1,
      pane: box('#avatar-swatches'),
      parts: ['.avatar-subtabs', '.avatar-search', '.avatar-tile-row', '.avatar-pager', '.avatar-colourways'].map((s) => [s, box(s)]),
      colours: document.querySelector('.avatar-colourways')?.dataset.colours,
    };
  });

  for (const [w, hgt] of [[1621, 967], [1352, 802], [1280, 720]]) {
    it(`${w}x${hgt}: the switch, search, tiles, arrows and colours all show at once, and a pick never moves them`, { timeout: 150_000 }, async () => {
      const page = await h.chrome.browser.newPage({ viewport: { width: w, height: hgt } });
      try {
        await openTop(page);
        const seen = [];
        for (const label of ['Classic undershirt', 'Turtle neck', 'Xmas sweater', 'Candy cane sweater']) {
          await pick(page, label);
          const p = await place(page);
          assert.equal(p.paneScrolls, false, `${label}: the pane does not scroll`);
          for (const [s, b] of p.parts) {
            assert.ok(b, `${label}: ${s} is there`);
            assert.ok(b.top >= 0 && b.bottom <= Math.min(p.vh, p.cardBottom) + 0.5, `${label}: ${s} in view (${Math.round(b.top)} to ${Math.round(b.bottom)}, card ends ${Math.round(p.cardBottom)})`);
          }
          seen.push(p);
        }
        assert.equal(seen[2].colours, '1', 'the Xmas sweater has one colour');
        assert.ok(Number(seen[3].colours) > 1, 'the Candy cane sweater has colours');
        const key = (p) => JSON.stringify(p.parts.map(([, b]) => [Math.round(b.top), Math.round(b.bottom)]));
        assert.equal(new Set(seen.map(key)).size, 1, 'nothing moves from pick to pick');
      } finally {
        await page.close();
      }
    });
  }
});
