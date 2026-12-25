/**
 * Encyclopedia review (2026-12-10), the fixes a browser has to see: the pages laid out in Chrome at
 * 1440 and 390 px.
 *
 * - X8: /encyclopedia/sounds/ filtered to nothing said "0 of 668 sounds" while the By status lists
 *   below still showed every sound. One list now, and the count is what it shows.
 *
 * - B1: on a phone the hero picture hung out of its 136 px frame (the image kept its 181 px height):
 *   it now fits inside the frame on item, recipe, person, store and card pages.
 *
 * - B4: titles and tile names broke mid-word ("Overwhelmi / ng", "Gasmogrificati / on": overflow-wrap
 *   anywhere). They break between words or hyphenate, and a phone's title is a size smaller.
 *
 * - K1: the status pills were white on the tone (2.3:1 on dark mode's light green, 4.2:1 in light
 *   mode). Every pill's words now reach 4.5:1 on its fill, in both themes.
 *
 * - B2: on a phone a search showed no results on the first screen (the lead and 20 chips in eight rows
 *   filled it). The lead folds away while there is a query and the chips are one scrolling row.
 *
 * Run: node --test tests/encyclopedia-review-browser.test.js (holds the browser lock under 55 s).
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs?v=00000000'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('encyclopedia review: what the browser shows', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs?v=00000000');
    const { startServer } = await import('../tools/qa/serve.mjs?v=00000000');
    h.server = await startServer({ root: process.env.ENCY_PUBLIC || join(root, 'public') });
    h.chrome = await openBrowser({ label: 'encyclopedia-review-browser', waitMs: 30 * 60_000 });
    h.kill = setTimeout(() => h.chrome.close(), 54_000);
    h.page = async (path, { width = 1440, height = 900, theme = 'light' } = {}) => {
      const ctx = await h.chrome.browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, colorScheme: theme, isMobile: width < 600, hasTouch: width < 600 });
      const page = await ctx.newPage();
      page.setDefaultTimeout(20000);
      await page.goto(`http://127.0.0.1:${h.server.address().port}${path}`, { waitUntil: 'load' });
      return { page, close: () => ctx.close() };
    };
  });
  after(async () => {
    clearTimeout(h.kill);
    await h.chrome?.close();
    await h.server?.stop();
  });

  /** The count line, and every sound page linked where it can be seen. */
  const soundLinks = () => ({
    count: document.getElementById('count').textContent,
    links: [...document.querySelectorAll('main a[href]')].filter((a) => a.offsetParent !== null && /\/encyclopedia\/sounds\/(?!still-missing\/)[^/]+\/$/.test(new URL(a.href).pathname)).map((a) => new URL(a.href).pathname),
  });

  it('X8: the sounds filter hides every list it counts, and counts what it shows', async () => {
    const { page, close } = await h.page('/encyclopedia/sounds/?q=zzzq');
    try {
      await page.waitForFunction(() => /of/.test(document.getElementById('count').textContent));
      const seen = await page.evaluate(soundLinks);
      assert.match(seen.count, /^0 of 668 sounds$/);
      assert.equal(seen.links.length, 0, 'a sound still shows below "0 of 668"');
      await page.fill('#q', '');
      await page.dispatchEvent('#q', 'input');
      const all = await page.evaluate(soundLinks);
      assert.match(all.count, /^668 sounds$/);
      assert.equal(all.links.length, 668, 'each sound shows once');
      assert.equal(new Set(all.links).size, 668);
    } finally { await close(); }
  });
  it('B1: on a phone the hero picture stays inside its frame', async () => {
    for (const path of ['/encyclopedia/items/apple/', '/encyclopedia/recipes/blender/', '/encyclopedia/people/npc_fox_ranger/', '/encyclopedia/stores/hardware/', '/encyclopedia/imagination/jump_triple_1/', '/encyclopedia/imagination/jump_wall/', '/encyclopedia/imagination/mining_multitasking/', '/encyclopedia/imagination/map_search/', '/encyclopedia/skills/ezcooking_1/']) {
      const { page, close } = await h.page(path, { width: 390, height: 844 });
      try {
        const box = await page.evaluate(() => {
          const f = document.querySelector('.cat-hero-frame').getBoundingClientRect();
          const i = document.querySelector('.cat-hero-frame > :first-child').getBoundingClientRect();
          const s = document.querySelector('.ency-jump')?.getBoundingClientRect() || null;
          return {
            f: [f.left, f.top, f.right, f.bottom],
            i: [i.left, i.top, i.right, i.bottom],
            sBottom: s ? s.bottom : null,
            overflowX: document.documentElement.scrollWidth - window.innerWidth,
          };
        });
        assert.ok(box.i[0] >= box.f[0] - 0.5 && box.i[1] >= box.f[1] - 0.5 && box.i[2] <= box.f[2] + 0.5 && box.i[3] <= box.f[3] + 0.5, `${path}: picture ${box.i.map(Math.round)} outside frame ${box.f.map(Math.round)}`);
        if (box.sBottom !== null) assert.ok(box.sBottom <= box.f[1] + 0.5, `${path}: search box (${Math.round(box.sBottom)}) overlaps hero frame (${Math.round(box.f[1])})`);
        assert.equal(box.overflowX, 0, `${path}: horizontal overflow ${box.overflowX} px`);
      } finally { await close(); }
    }
  });
  /** Names in the page that a line break splits inside a word, as "Overwhel|ming" (a hyphenated break counts too). */
  const splitWords = () => {
    const out = [];
    for (const el of document.querySelectorAll('.cat-hero h1, .ency-tile-name, .cat-name')) {
      const t = [...el.childNodes].find((n) => n.nodeType === 3);
      if (!t) continue;
      const r = document.createRange();
      let top = null;
      for (let i = 0; i < t.length; i += 1) {
        r.setStart(t, i); r.setEnd(t, i + 1);
        const rect = r.getClientRects()[0];
        if (!rect) continue;
        if (top !== null && rect.top > top + 2 && /\w/.test(t.data[i - 1] || '') && /\w/.test(t.data[i])) out.push(`${t.data.slice(0, i)}|${t.data.slice(i)}`);
        top = rect.top;
      }
    }
    return out;
  };

  it('B4: titles and tile names never break inside a word', async () => {
    for (const [path, width] of [['/encyclopedia/buffs/ancestral_nostalgia/', 390], ['/encyclopedia/giants/alph/', 1440], ['/encyclopedia/giants/alph/', 390]]) {
      const { page, close } = await h.page(path, { width, height: 900 });
      try {
        assert.deepEqual(await page.evaluate(splitWords), [], `${path} at ${width} px`);
        assert.notEqual(await page.evaluate(() => getComputedStyle(document.querySelector('.cat-hero h1')).overflowWrap), 'anywhere');
      } finally { await close(); }
    }
  });
  /** Every status pill's text and fill contrast (WCAG), with its label. */
  const pillContrasts = () => {
    const rgb = (c) => {
      const m = /color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/.exec(c);
      if (m) return m.slice(1, 4).map((v) => Number(v) * 255);
      return (/rgba?\(([^)]+)\)/.exec(c)?.[1] || '0,0,0').split(/[ ,/]+/).slice(0, 3).map(Number);
    };
    const lum = (c) => { const [r, g, b] = rgb(c).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    return [...document.querySelectorAll('.pill')].map((el) => {
      const cs = getComputedStyle(el);
      const [a, b] = [lum(cs.color), lum(cs.backgroundColor)];
      return { label: el.textContent.trim(), ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
    });
  };

  // One page for each pill's tone: in the remake, never finished, multiplayer, retired, staff only, not yet,
  // lost, the sounds' statuses, a staff gift, new in Groddle, rebuilt.
  const PILL_PAGES = ['items/apple', 'achievements/highest_of_the_hi_skippers', 'achievements/a1_comrade', 'items/bag_cabinet_barrel', 'items/admin_widget',
    'achievements/covered_in_epic_win', 'feats/makeup_feat_1', 'sounds/forest_ambient1', 'sounds/activate_game_teleporter', 'sounds/cancel_dispatcher',
    'sounds/abandonded_apartments2', 'sounds/craftybot_idle_1', 'items/dusty_stick', 'items/bag_trophycase_made', 'people/npc_esquibeth_playback'].map((p) => `/encyclopedia/${p}/`);

  it('K1: every status pill reads at 4.5:1 or more, light and dark', async () => {
    for (const theme of ['light', 'dark']) {
      for (const path of PILL_PAGES) {
        const { page, close } = await h.page(path, { theme });
        try {
          const pills = await page.evaluate(pillContrasts);
          assert.ok(pills.length, `${path}: no pill`);
          for (const p of pills) assert.ok(p.ratio >= 4.5, `${theme} ${path} "${p.label}": ${p.ratio.toFixed(2)}:1`);
        } finally { await close(); }
      }
    }
  });
  it('B2: on a phone a search shows results on the first screen, and the chips are one row', async () => {
    for (const theme of ['light', 'dark']) {
      const { page, close } = await h.page('/encyclopedia/?q=piggy', { width: 390, height: 844, theme });
      try {
        await page.waitForSelector('#results .ency-tile');
        const seen = await page.evaluate(() => {
          const chips = [...document.querySelectorAll('#sections .chip')].map((c) => c.getBoundingClientRect().top);
          return { firstTile: document.querySelector('#results .ency-tile').getBoundingClientRect().top, rows: new Set(chips.map(Math.round)).size, lead: getComputedStyle(document.querySelector('.cat-head .lead')).display };
        });
        assert.ok(seen.firstTile < 844 - 120, `${theme}: the first result starts at ${Math.round(seen.firstTile)} px`);
        assert.equal(seen.rows, 1, `${theme}: the section chips run in ${seen.rows} rows`);
        await page.fill('#q', '');
        await page.dispatchEvent('#q', 'input');
        await page.waitForFunction(() => !document.querySelector('.cat-head').classList.contains('ency-querying'));
        assert.notEqual(await page.evaluate(() => getComputedStyle(document.querySelector('.cat-head .lead')).display), 'none', 'the lead comes back with no query');
      } finally { await close(); }
    }
    const { page, close } = await h.page('/encyclopedia/?q=piggy');
    try {
      await page.waitForSelector('#results .ency-tile');
      assert.notEqual(await page.evaluate(() => getComputedStyle(document.querySelector('.cat-head .lead')).display), 'none', 'the desktop keeps its lead');
    } finally { await close(); }
  });
});
