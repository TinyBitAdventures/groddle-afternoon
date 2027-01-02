/**
 * Austin's review of the preview (2026-12-01, desktop, Modern, 2x screen), the verb menu's How many
 * for a Fuelmaker (a community machine, Refuel): "Can you fix the text layout issues?"
 * 1. the head kept an empty icon's room (title and subtitle indented), and "Community machine · Fuel
 *    100/200" broke before 100/200, which sat alone on a line;
 * 2. the OK button ("Refuel 1") wrapped onto two lines in its pill;
 * 3. the "Esc back" hint ran past the card's left edge, crowded against Just One;
 * 4. an empty beige box filled the bottom of the menu (the footer, locked to the Back row's line while
 *    the focus sat in the count field, which has none).
 * The causes were in the shared pieces (root R17, hand-typed styles; R1): each How many site had patched
 * its own button row (#832: the pack's and Feed's), the verb menu's head waited forever on a picture that
 * never came, and the footer lock drew an empty box. Now (js/ui/verb-menu.js, js/ui/count-chooser.js
 * CSS in style.css): every How many button is as wide as its words, the key hint is a line of its own
 * under the buttons, a level whose panel says it all draws no footer (setVerbMenuNoDetail), the head
 * line breaks only between phrases (phraseMarkup), and a head picture that can't load leaves no room.
 * Glitch's menu had no picture in its head and no footer of this kind (InteractionMenu.as), so the
 * layout is ours.
 *
 * The browser part opens the Fuelmaker's Refuel How many in a machine room (Chrome 1440x900 at 2x,
 * Modern and Classic, and WebKit at 402x812), then the sweep: Feed a Batterfly how many, a vendor's
 * Sell count and the pack's Drop.
 * Run: node --test tests/how-many-layout-chooser1201.test.js
 */
import { after as afterAll, before as beforeAll, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lockVerbMenuSize, phraseMarkup, setVerbMenuIcon, setVerbMenuNoDetail } from '../public/js/ui/verb-menu.js?v=97431108';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

describe('CHOOSER1201: the shared pieces', () => {
  it('phraseMarkup keeps a number with its words and a · with its phrase; the words are unchanged', () => {
    assert.equal(phraseMarkup('Community machine · Fuel 100/200'), 'Community <span class="vm-keep">machine ·</span> <span class="vm-keep">Fuel 100/200</span>');
    assert.equal(phraseMarkup('What do you want to do?'), 'What do you want to do?');
    assert.equal(phraseMarkup('Feed how many Cherries?'), 'Feed how many Cherries?');
    assert.equal(phraseMarkup('5 Fuel Cells & <b>'), '<span class="vm-keep">5 Fuel</span> Cells &amp; &lt;b&gt;');
    for (const t of ['Community machine · Fuel 100/200', 'Level 3 · 12 of 20 left', 'A Piggy Named Wilbur']) {
      assert.equal(phraseMarkup(t).replace(/<[^>]+>/g, ''), t, 'the text a reader gets is the same');
    }
  });

  it('the head picture shows once loaded though the page keys its src; one that can\'t load leaves no room', () => {
    // js/data-urls.js keys every picture set from script: the src read back is "<url>?v=<key>".
    const img = { hidden: true, dataset: {}, onload: null, onerror: null, complete: false, naturalWidth: 0, attrs: {} };
    img.getAttribute = (k) => img.attrs[k] ?? null;
    Object.defineProperty(img, 'src', { set(v) { img.attrs.src = `${v}?v=4774a7f0`; img.complete = false; img.naturalWidth = 0; }, get() { return img.attrs.src; } });
    setVerbMenuIcon(img, 'assets/sprites/icons/fuelmaker.webp');
    assert.equal(img.dataset.vmIconWait, '1', 'unseen while it loads (#601)');
    img.complete = true;
    img.naturalWidth = 118;
    img.onload();
    assert.equal(img.dataset.vmIconWait, undefined, 'loaded: shown (it stayed unseen, its room kept, before)');
    assert.equal(img.hidden, false);
    setVerbMenuIcon(img, 'assets/sprites/icons/fuelmaker.webp');
    assert.equal(img.dataset.vmIconWait, undefined, 'the same picture again stays shown');
    setVerbMenuIcon(img, 'assets/sprites/icons/nothing_here.webp');
    img.onerror();
    assert.equal(img.hidden, true, 'a picture that fails gives its room back');
    assert.equal(img.dataset.vmIconWait, undefined);
    setVerbMenuIcon(img, 'assets/sprites/icons/nothing_here.webp');
    assert.equal(img.hidden, true, 'and stays gone when asked again');
  });

  it('a How many level draws no footer: no empty box, no locked height', () => {
    const detail = { hidden: false, textContent: '', style: { minHeight: '30px', maxHeight: '' }, dataset: { vmLockH: '30' }, offsetHeight: 30 };
    const el = { dataset: { vmLock: 'x' }, querySelector: (s) => (s === '.vm-detail' ? detail : null), querySelectorAll: () => [] };
    setVerbMenuNoDetail(el, true);
    lockVerbMenuSize(el);
    assert.equal(detail.hidden, true);
    assert.equal(detail.style.minHeight, '');
    assert.equal(el.dataset.vmLock, undefined);
    setVerbMenuNoDetail(el, false);
    assert.equal(el.dataset.vmNoDetail, undefined);
  });

  it('game.js: the head line keeps its phrases, a How many level has no footer', () => {
    const game = read('public/game.js');
    assert.match(game, /setPhraseText\(sub, level \? level\.title : target\.subtitle \|\| 'What do you want to do\?'\);/);
    assert.match(game, /setVerbMenuNoDetail\(menu, Boolean\(level\?\.chooser\)\);/);
  });

  it('style.css: one rule for every How many (buttons one line, the hint under them), no per-site patches', () => {
    const css = read('public/style.css');
    assert.match(css, /\.count-pop :is\(button, \.count-pop-go,[^{]*\{ white-space: nowrap; \}/);
    assert.match(css, /\[data-ui="modern"\] \.count-pop \.count-pop-actions > \.count-pop-esc \{ order: 3; flex: 1 0 100%;/);
    assert.doesNotMatch(css, /#pack-popover \.count-pop \.count-pop-actions:has\(\.count-pop-one\) \.count-pop-esc/);
    assert.doesNotMatch(css, /#feed-picker \.feed-picker-qty-actions:has\(\.count-pop-one/);
    assert.doesNotMatch(css, /#verb-menu\[data-vm-level="pickup"\] \.vm-detail/);
  });
});

/**
 * PAGE: what is wrong with the layout of the card at `sel` (strings; none is right): a part outside the
 * card, a button whose words take two lines, a head picture's empty room, a head line that broke inside a
 * kept phrase or left a number alone on a line, an empty footer box.
 */
function layoutFaults({ sel, classic = false }) {
  const card = document.querySelector(sel);
  if (!card || !card.getClientRects().length) return [`no card ${sel}`];
  const faults = [];
  const cr = card.getBoundingClientRect();
  const shown = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const name = (e) => `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}.${String(e.className || '').split(' ').filter(Boolean).join('.')} "${e.textContent.trim().slice(0, 24)}"`;
  // Lines a box's own words take (text inside a key cap is its own box).
  const lines = (e) => {
    const tops = [];
    const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!n.textContent.trim() || n.parentElement.closest('.kcap')) continue;
      const r = document.createRange();
      r.selectNodeContents(n);
      for (const b of r.getClientRects()) if (b.width > 1 && !tops.some((t) => Math.abs(t - b.bottom) < 4)) tops.push(b.bottom);
    }
    return tops.length;
  };
  // 04b3153a23f4: the card's info button hangs off its top edge on purpose, as in Glitch.
  for (const e of card.querySelectorAll('button, input, output, .count-pop-esc, .count-pop-title, .count-pop-of, p, h3, .verb-menu-title, .vm-detail')) {
    if (!shown(e)) continue;
    const b = e.getBoundingClientRect();
    if (b.width < 1) continue;
    if (!e.matches('.pack-pop-info') && (b.left < cr.left - 1 || b.right > cr.right + 1 || b.top < cr.top - 1 || b.bottom > cr.bottom + 1)) faults.push(`outside the card: ${name(e)} [${Math.round(b.left)}..${Math.round(b.right)} in ${Math.round(cr.left)}..${Math.round(cr.right)}]`);
  }
  for (const e of card.querySelectorAll('button')) {
    if (!shown(e) || e.classList.contains('vm-row')) continue;
    // Classic draws Just One as the client's two-line count button ("Just" over "One") on purpose.
    if (classic && e.classList.contains('count-pop-one')) continue;
    if (lines(e) > 1) faults.push(`button on ${lines(e)} lines: ${name(e)}`);
  }
  const icon = card.querySelector('.verb-menu-head .vm-icon');
  if (icon) {
    const room = icon.getBoundingClientRect().width > 0;
    if (room && (getComputedStyle(icon).visibility === 'hidden' || !(icon.naturalWidth > 0))) faults.push(`head icon room with no picture (src ${icon.getAttribute('src')})`);
  }
  const sub = card.querySelector('.verb-menu-sub');
  if (sub && shown(sub)) {
    for (const k of sub.querySelectorAll('.vm-keep')) if (k.getClientRects().length > 1) faults.push(`head line broke inside "${k.textContent}"`);
    // Each line's words: none may be a number alone.
    const byLine = new Map();
    const walk = document.createTreeWalker(sub, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      for (const m of n.textContent.matchAll(/\S+/g)) {
        const r = document.createRange();
        r.setStart(n, m.index);
        r.setEnd(n, m.index + m[0].length);
        const top = Math.round(r.getBoundingClientRect().top / 4);
        byLine.set(top, [...(byLine.get(top) || []), m[0]]);
      }
    }
    for (const words of byLine.values()) if (words.every((w) => /^[\d/.,%:+-]+$/.test(w))) faults.push(`a number alone on a head line: "${words.join(' ')}"`);
  }
  for (const d of card.querySelectorAll('.vm-detail')) if (shown(d) && !d.textContent.trim()) faults.push(`an empty footer box (${Math.round(d.getBoundingClientRect().height)} px)`);
  return faults;
}

let pw = null;
// playwright-env first: the WebKit build on this non-Ubuntu Linux (R52), read when playwright loads.
try { await import('../tools/qa/playwright-env.mjs'); pw = await import('playwright'); } catch { /* no Playwright */ }
const LOCK_WAIT_MS = 30 * 60_000;
const ROOM = '/play/?autostart=1&questoffer=off&hstip=0&awardautoclose=1&doordemo=GCR10K3BPJK1U6F&doorindex=0&doorautoplay=1&machineroomdemo=fuelmaker';

describe('CHOOSER1201 in the browser: the Fuelmaker\'s Refuel How many and the other How many', { skip: !pw && 'no playwright', timeout: 4 * LOCK_WAIT_MS }, () => {
  let server = null;
  let base = '';
  beforeAll(async () => {
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: join(root, 'public') });
    base = `http://127.0.0.1:${server.port ?? server.address().port}`;
  });
  afterAll(async () => { await server?.stop(); });

  /** One browser (its own hold of the shared lock, kept short), one page, `fn(tab)`. */
  async function withPage(label, { engine = 'chromium', phone = false } = {}, fn) {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const b = await openBrowser({ label: `how-many-layout ${label}`, engine, waitMs: LOCK_WAIT_MS });
    try {
      const ctx = phone
        ? await b.browser.newContext({ ...pw.devices['iPhone 15 Pro'], viewport: { width: 402, height: 812 } })
        : await b.browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
      // A phone opens the phone page first; QA goes straight to the game (tests/decorate-pan-swatch-869.test.js).
      if (phone) await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
      const tab = await ctx.newPage();
      tab.setDefaultTimeout(8000);
      return await fn(tab);
    } finally {
      await b.close();
    }
  }

  const booted = (tab) => tab.waitForFunction(() => !document.body.classList.contains('is-booting') && window.groddleQA?.snapshot?.()?.interactables?.length, null, { timeout: 60_000 });

  /** The Fuelmaker's menu, then Refuel: its How many. Returns the faults and what the head says. */
  async function refuelFaults(tab, ui, shot) {
    await tab.goto(`${base}${ROOM}&ui=${ui}`);
    await tab.waitForFunction(() => document.querySelector('canvas')?.dataset.machineRoom && window.groddleQA?.snapshot?.()?.interactables?.some((i) => i.classId === 'fuelmaker'), null, { timeout: 60_000 });
    await tab.waitForTimeout(2200);
    const fm = (await tab.evaluate(() => window.groddleQA.snapshot().interactables.filter((i) => i.classId === 'fuelmaker')))[0];
    await tab.mouse.click(fm.page.x, fm.page.y);
    await tab.waitForFunction(() => !document.getElementById('verb-menu').hidden && document.querySelector('#verb-menu [data-verb="refuel"]'));
    // A tap's menu fills its foot about 0.3 s after it opens (the first row's words); a foot that never fills still fails.
    await tab.waitForFunction(() => document.querySelector('#verb-menu .vm-detail')?.textContent.trim(), null, { timeout: 3000 }).catch(() => {});
    const headFaults = await tab.evaluate(layoutFaults, { sel: '#verb-menu .verb-menu-card', classic: ui === 'classic' });
    await tab.click('#verb-menu [data-verb="refuel"]');
    await tab.waitForSelector('#verb-menu [data-verb-count-panel]');
    await tab.waitForTimeout(400);
    if (shot) await tab.locator('#verb-menu .verb-menu-card').screenshot({ path: shot }).catch(() => {});
    const faults = await tab.evaluate(layoutFaults, { sel: '#verb-menu .verb-menu-card', classic: ui === 'classic' });
    const head = await tab.evaluate(() => ({ sub: document.getElementById('verb-menu-sub').textContent, icon: document.getElementById('verb-menu-icon').getAttribute('src') }));
    return { faults: [...headFaults.map((f) => `menu: ${f}`), ...faults], head };
  }

  it('Chrome 1440x900 at 2x, Modern: the Refuel How many lays out (one-line buttons, no icon gap, all inside, no empty box)', { timeout: LOCK_WAIT_MS + 120_000 }, async () => {
    const r = await withPage('modern refuel', {}, (tab) => refuelFaults(tab, 'modern', process.env.CHOOSER_SHOTS ? join(process.env.CHOOSER_SHOTS, 'refuel-modern.png') : ''));
    assert.match(r.head.sub, /^Community machine · Fuel \d+\/200$/, 'the head says what it is');
    assert.deepEqual(r.faults, []);
  });

  it('Chrome 1440x900 at 2x, Classic: the same How many lays out', { timeout: LOCK_WAIT_MS + 120_000 }, async () => {
    const r = await withPage('classic refuel', {}, (tab) => refuelFaults(tab, 'classic', process.env.CHOOSER_SHOTS ? join(process.env.CHOOSER_SHOTS, 'refuel-classic.png') : ''));
    assert.deepEqual(r.faults, []);
  });

  it('WebKit 402x812 (iPhone): the same How many lays out', { timeout: LOCK_WAIT_MS + 120_000 }, async () => {
    const r = await withPage('webkit refuel', { engine: 'webkit', phone: true }, (tab) => refuelFaults(tab, 'modern', process.env.CHOOSER_SHOTS ? join(process.env.CHOOSER_SHOTS, 'refuel-webkit.png') : ''));
    assert.deepEqual(r.faults, []);
  });

  it('the sweep, Chrome 1440x900 at 2x: Feed a Batterfly how many, a vendor\'s Sell count, the pack\'s Drop', { timeout: 3 * LOCK_WAIT_MS }, async () => {
    const shots = process.env.CHOOSER_SHOTS || '';
    const out = {};
    // Feed what? then How many (animal-husbandry-feature: animalautoplay=picker holds on the count).
    out.feed = await withPage('feed', {}, async (tab) => {
      await tab.goto(`${base}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&awardautoclose=1&animaldemo=batterfly&animalautoplay=picker`);
      await booted(tab);
      await tab.waitForFunction(() => {
        const q = document.getElementById('feed-picker-qty');
        return q && !q.hidden && q.getClientRects().length;
      }, null, { timeout: 40_000 });
      await tab.waitForTimeout(400);
      if (shots) await tab.locator('#feed-picker .feed-picker-card').screenshot({ path: join(shots, 'feed.png') }).catch(() => {});
      return tab.evaluate(layoutFaults, { sel: '#feed-picker .feed-picker-card' });
    });
    // A vendor's Sell: walk to the starter street's vendor, Browse goods, the Sell tab, a stack.
    out.sell = await withPage('sell', {}, async (tab) => {
      await tab.goto(`${base}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&awardautoclose=1`);
      await booted(tab);
      await tab.waitForTimeout(2000);
      const snap = () => tab.evaluate(() => window.groddleQA.snapshot());
      let s = await snap();
      const v = s.interactables.find((i) => /street_spirit|vendor/.test(i.classId));
      assert.ok(v, 'the starter street has its vendor');
      for (let k = 0; k < 40; k += 1) {
        s = await snap();
        const dx = v.x - s.player.x;
        if (Math.abs(dx) < 40) break;
        const key = dx > 0 ? 'd' : 'a';
        await tab.keyboard.down(key);
        await tab.waitForTimeout(Math.min(400, Math.abs(dx) * 1.2));
        await tab.keyboard.up(key);
      }
      const live = (await snap()).interactables.find((i) => i.classId === v.classId);
      await tab.mouse.click(live.page.x, live.page.y);
      await tab.waitForTimeout(700);
      // A click that lands beside it opens nothing: E, and the vendor in the Enter chooser when one asks.
      if (!(await tab.evaluate(() => document.querySelectorAll('#verb-menu .vm-row').length))) {
        await tab.keyboard.press('e');
        await tab.waitForTimeout(700);
        await tab.evaluate(() => { const box = document.getElementById('enter-chooser'); if (box && !box.hidden) [...box.querySelectorAll('.feed-picker-choice[data-kind]')].find((b) => /spirit|vendor|groc/i.test(b.textContent + b.dataset.classId))?.click(); });
        await tab.waitForTimeout(500);
      }
      await tab.evaluate(() => [...document.querySelectorAll('#verb-menu .vm-row')].find((el) => /browse|goods/i.test(el.textContent))?.click());
      await tab.click('.vendor-tab[data-tab="sell"]');
      await tab.waitForTimeout(400);
      await tab.locator('#vendor-list [data-vendor-item]').first().click();
      await tab.waitForSelector('#vendor-detail.count-pop:not([hidden]) [data-v-go]');
      await tab.waitForTimeout(400);
      if (shots) await tab.locator('#vendor-detail').screenshot({ path: join(shots, 'sell.png') }).catch(() => {});
      const faults = await tab.evaluate(layoutFaults, { sel: '#vendor-detail' });
      // #1766: at 1 and at Max, Just One and Sell stand where they stood (a stack whose price grows by digits).
      await tab.evaluate(() => window.groddlePack.grant('milk_butterfly', 250));
      await tab.evaluate(() => { document.querySelector('.vendor-tab[data-tab="buy"]').click(); document.querySelector('.vendor-tab[data-tab="sell"]').click(); });
      await tab.waitForTimeout(400);
      await tab.locator('#vendor-list [data-vendor-item="milk_butterfly"]').first().click();
      const at = () => tab.evaluate(() => ['[data-v-one]', '[data-v-go]', '[data-vq="max"]'].map((q) => { const r = document.querySelector(`#vendor-detail ${q}`).getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(' '); }));
      await tab.waitForTimeout(400);
      const one = await at();
      if (shots) await tab.locator('#vendor-detail').screenshot({ path: join(shots, 'sell-one.png') });
      await tab.click('#vendor-detail [data-vq="max"]');
      await tab.waitForTimeout(300);
      const max = await at();
      if (shots) await tab.locator('#vendor-detail').screenshot({ path: join(shots, 'sell-max.png') });
      if (one.join() !== max.join()) faults.push(`the buttons moved: ${one.join(' | ')} then ${max.join(' | ')}`);
      faults.push(...(await tab.evaluate(layoutFaults, { sel: '#vendor-detail' })));
      // #1766 again: one in the pack, so there is no count and no Just One. Sell keeps the row, its words whole.
      await tab.evaluate(() => window.groddlePack.grant('hatchet', 1));
      await tab.evaluate(() => { document.querySelector('.vendor-tab[data-tab="buy"]').click(); document.querySelector('.vendor-tab[data-tab="sell"]').click(); });
      await tab.waitForTimeout(400);
      await tab.locator('#vendor-list [data-vendor-item="hatchet"]').first().click();
      await tab.waitForTimeout(400);
      if (shots) await tab.locator('#vendor-detail').screenshot({ path: join(shots, 'sell-single.png') });
      const single = await tab.evaluate(() => { const go = document.querySelector('#vendor-detail [data-v-go]'); return { single: Boolean(go.closest('[data-count-single]')), need: go.scrollWidth, has: go.clientWidth }; });
      if (!single.single) faults.push('the Hatchet should have no count');
      if (single.need > single.has) faults.push(`Sell's words are cut off: ${single.need} in ${single.has}`);
      return [...faults, ...(await tab.evaluate(layoutFaults, { sel: '#vendor-detail' }))];
    });
    // The pack's Drop how many (the stack's own card), 30 Butterfly Milks in the pack.
    out.drop = await withPage('drop', {}, async (tab) => {
      await tab.goto(`${base}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&awardautoclose=1`);
      await tab.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden') && window.groddlePack?.grant, null, { timeout: 60_000 });
      await tab.evaluate(() => {
        for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === 'Got it' && b.offsetParent) b.click();
        window.groddlePack.grant('milk_butterfly', 30);
      });
      // The stack lands in a bag: open bags until it shows, then its card (tests/count-caret-666.test.js).
      await tab.evaluate(async () => {
        const wait = () => new Promise((d) => setTimeout(d, 200));
        const find = () => document.querySelector('.pack-slot[data-tsid="milk_butterfly"]');
        if (!find()) for (const b of document.querySelectorAll('.pack-slot[data-pack-bag]')) { b.click(); await wait(); if (find()) break; b.click(); await wait(); }
        find()?.click();
        await wait();
      });
      await tab.click('#pack-popover [data-pack-drop]');
      await tab.waitForSelector('#pack-popover [data-pack-drop-panel]');
      await tab.waitForTimeout(400);
      if (shots) await tab.locator('#pack-popover').screenshot({ path: join(shots, 'drop.png') }).catch(() => {});
      const faults = await tab.evaluate(layoutFaults, { sel: '#pack-popover' });
      // #1766: a long count keeps Just One and Drop on their line.
      const wrapped = await tab.evaluate(() => {
        const row = document.querySelector('#pack-popover .count-pop-actions');
        const go = row.querySelector('.count-pop-go');
        go.textContent = go.textContent.replace(/\d+/, '2,500');
        return Math.abs(row.querySelector('.count-pop-one').getBoundingClientRect().top - go.getBoundingClientRect().top) > 4 ? [`Drop wrapped at "${go.textContent.trim()}"`] : [];
      });
      return [...faults, ...wrapped];
    });
    assert.deepEqual(out, { feed: [], sell: [], drop: [] });
  });
});
