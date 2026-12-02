/**
 * #743 (a phone and a computer, Decoration Mode then the Furniture Store):
 * - the Expand / Un-expand bar sat over the open Furniture Store and took its taps: the phone layout counted
 *   only `side-panel` sheets, so the vendor and Make sheets kept their computer place under the bar, and the
 *   bar and the store shared z-index 35 (the bar, added later, won). Now the phone layout docks the vendor
 *   and Make as it docks Quests, under the bar's row and above the tray, and an open sheet is over the builder;
 * - the Decoration Mode tray stepped right by the whole width of an open left sheet even when the sheet ended
 *   far above it (a computer lost about 280 px of tiles): it takes the pack row's reach rule
 *   (js/ui/pack-row.js packRowClearance, the one copy) and keeps its width;
 * - Austin's ruling: the Furniture Store button is a toggle, pressed while the store is open, and a tap closes it;
 * - Austin's ruling: prices read the number then Glitch's ₡ (StoreDialog.as 390) in the shops, the vendors,
 *   the Furniture Store, Make and the auctions (js/price.js priceText); the top bar keeps its coin.
 * Run: node --test tests/decorate-store-743.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { GAP, boxesOverlap, phoneRegions } from '../public/js/ui/phone-layout.js?v=f245d279';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const css = read('public/style.css');
const game = read('public/game.js');

describe('#743 the phone layout docks the Furniture Store and Make, clear of the banner and the tray', () => {
  // Decoration Mode at 402x812 in the Home Screen app: the banner's row under the caption, the tray at the foot (no pack row).
  const at = { width: 402, height: 812, safe: { t: 86, b: 34 }, packShown: false, homes: { w: 232, h: 54 } };
  const tray = { left: 8, top: 632, right: 394, bottom: 804 };

  it('upright, a half sheet starts under the banner\'s row and ends above the tray', () => {
    const r = phoneRegions({ ...at, sheet: 'half', tray });
    assert.ok(r.sheet.bottom <= tray.top - GAP, `sheet ends at ${r.sheet.bottom}, the tray starts at ${tray.top}`);
    assert.ok(r.sheet.top >= r.homes.bottom + GAP, `sheet starts at ${r.sheet.top}, the banner's row ends at ${r.homes.bottom}`);
    assert.equal(boxesOverlap(r.sheet, r.homes), false);
    // Without the builder the sheet runs to the home bar (FULL SHEETS, Austin's iPhone 2026-12-01).
    const plain = phoneRegions({ ...at, sheet: 'half' });
    assert.equal(plain.sheet.bottom, 812 - 34);
  });

  it('sideways the column keeps its height (the tray steps aside instead: the pack row\'s reach rule)', () => {
    const side = { width: 812, height: 402, safe: { l: 62, r: 62 }, packShown: false, homes: { w: 232, h: 54 } };
    const a = phoneRegions({ ...side, sheet: 'half' });
    const b = phoneRegions({ ...side, sheet: 'half', tray: { left: 70, top: 260, right: 742, bottom: 394 } });
    assert.deepEqual(b.sheet, a.sheet);
  });

  it('game.js counts Make and the vendor as sheets, style.css docks them, and an open sheet is over the builder', () => {
    assert.match(game, /const PHONE_SHEET_PANELS = Object\.freeze\(\['make-panel', 'vendor-panel'\]\);/);
    assert.match(game, /sheet\.classList\.contains\('side-panel'\) \|\| PHONE_SHEET_PANELS\.includes\(id\)/);
    assert.match(css, /\[data-phone-sheet="half"\] #game-root :is\(\.side-panel, #make-panel, #vendor-panel, #local-chat-dock\.is-open\):not\(\[hidden\]\),/);
    assert.match(css, /#game-root \.homes-bar\.hb-builder \{ position: absolute; inset: 0; z-index: calc\(var\(--z-panel\) - 1\);/);
    assert.match(read('public/js/ui/phone-layout.js'), /tray: \(\(\) => \{\n\s+const el = doc\.querySelector\('#game-root \.hb-builder:not\(\[hidden\]\) \.hb-tray:not\(\[hidden\]\)'\);/);
  });
});


let playwright = null;
// R52: the WebKit build on a non-Ubuntu Linux needs its environment before Playwright loads.
try { await import('../tools/qa/playwright-env.mjs'); playwright = await import('playwright'); } catch { /* no Playwright */ }

describe('#743 the Decoration Mode tray keeps its width beside a sheet that ends above it', () => {
  it('home-builder.js mounts the pack row\'s reach rule on the tray, and style.css places the tray by it (no copy of the rule)', () => {
    const builder = read('public/js/ui/home-builder.js');
    assert.match(builder, /import \{ mountPackClearance \} from '\.\/pack-row\.js(\?v=[0-9a-f]+)?';/);
    assert.match(builder, /mountPackClearance\(\{ root, band: tray, row: tray, drawer: /);
    const rule = css.slice(css.indexOf('[data-ui="modern"] #game-root .hb-tray {'), css.indexOf('}', css.indexOf('[data-ui="modern"] #game-root .hb-tray {')));
    assert.match(rule, /left: calc\(var\(--pack-clear-l, 0px\) \+ var\(--hud-inset\)\);/);
    assert.match(rule, /right: calc\(var\(--pack-clear-r, 0px\) \+ var\(--hud-inset\)\);/);
    assert.doesNotMatch(rule, /--inset-l|--inset-r/);
  });

  it('the reach rule on a tray: a store ending above the tray leaves it whole, one reaching past its top moves it', async () => {
    const { mountPackClearance } = await import('../public/js/ui/pack-row.js?v=7c84d750');
    const props = {};
    const style = { setProperty: (k, v) => { props[k] = v; }, getPropertyValue: (k) => props[k] || '' };
    let sheetBottom = 338;
    const sheet = { hidden: false, getClientRects: () => [1], getBoundingClientRect: () => ({ bottom: sheetBottom }) };
    const rootEl = { dataset: { sheet: 'vendor-panel' }, style: { getPropertyValue: (k) => (k === '--inset-l' ? '376px' : '') }, ownerDocument: { getElementById: (id) => (id === 'vendor-panel' ? sheet : null) }, querySelectorAll: () => [] };
    const tray = { style, getBoundingClientRect: () => ({ top: 622, height: 172 }) };
    const was = globalThis.getComputedStyle;
    globalThis.getComputedStyle = (e) => ({ getPropertyValue: (k) => e.style.getPropertyValue(k) });
    try {
      const c = mountPackClearance({ root: rootEl, band: tray, row: tray });
      assert.equal(props['--pack-clear-l'], '0px');
      sheetBottom = 700;
      c.sync();
      assert.equal(props['--pack-clear-l'], '376px');
    } finally {
      globalThis.getComputedStyle = was;
    }
  });
});

describe('#743 the Furniture Store button is a toggle (Austin\'s ruling 2026-11-26)', () => {
  const homes = read('public/js/features/homes-feature.js');
  it('pressed while the store is open, a tap closes an open store, and it follows the store however it closes', () => {
    assert.match(homes, /\{ label: 'Furniture Store', pressed: storeOpen\(engine\), attrs: \{ 'data-home-store': '1' \}, onClick: \(\) => toggleStore\(engine\) \}/);
    assert.match(homes, /function toggleStore\(engine\) \{\n {2}if \(storeOpen\(engine\)\) engine\.closeShop\?\.\(\);\n {2}else openStore\(engine\);\n\}/);
    assert.match(homes, /return Boolean\(engine\.shopOpen\?\.\(furnitureStoreProfile\(\)\.key\)\);/);
    assert.match(homes, /\.observe\(vendor, \{ attributes: true, attributeFilter: \['hidden', 'data-vendor'\] \}\)/);
    assert.match(game, /shopOpen: \(key = ''\) => Boolean\(isVendorOpen\(\) && \(!key \|\| activeVendor\?\.key === key\)\),\n.*\n {2}closeShop\(\) \{\n {4}if \(isVendorOpen\(\)\) closeVendor\(\);/);
    // A pressed look in both skins.
    assert.match(css, /:is\(\.hb-banner, \.hb-tray, \.hb-pop\) \.hb-bt\[aria-pressed="true"\] \{/);
    // Classic (review 2026-11-26: only its text colour changed): a sunken fill and a border, as the Map's pressed view button.
    const classicPressed = read('public/css/classic.css').match(/:is\(\.hb-banner, \.hb-tray, \.hb-pop\) \.hb-bt\[aria-pressed="true"\][^{]*\{([^}]*)\}/)?.[1] || '';
    assert.match(classicPressed, /border-color: var\(--c-classic-btn-minor-label\);/);
    assert.match(classicPressed, /background: linear-gradient\(var\(--c-classic-btn-minor-bottom\), var\(--c-classic-btn-minor-top\)\);/);
    assert.match(classicPressed, /box-shadow: inset /);
    // Ours: registered.
    const reg = JSON.parse(read('tools/inventions/inventions.json'));
    assert.ok(reg.entries.find((e) => e.id === 'furniture-store-tray-toggle' && e.status === 'kept'));
  });
});

/**
 * GSJS-quoted text the price lint allows: conversation and NPC lines Tiny Speck's server wrote with "c", kept word
 * for word (coordinator 2026-11-27: the ₡ ruling covers prices our UI draws, not quoted dialogue). Each line in the
 * game carries `// GSJS quote: <source>`; add an entry here only with that comment and the GSJS file and line.
 * [game file, the words on the line, the GSJS source]
 */
const GSJS_QUOTED = [
  ['public/js/features/foxes-feature.js', "'Deal (500c)'", 'items/npc_fox_ranger.js 298'],
  ['public/js/features/game-teleporter-feature.js', 'for <b>50c</b>?', 'items/game_teleporter.js 201'],
  ['public/js/bureaucratic-hall.js', '(${it.cost}c)', 'items/npc_bureaucrat.js 230'],
  ['public/js/party-spaces.js', 'm for ${space.prices[m]}c', 'items/party_atm.js 192-200'],
];

describe('#743 prices read the number then Glitch\'s ₡ (Austin\'s ruling 2026-11-26)', () => {
  it('priceText: commas, then ₡, no space (StoreDialog.as 390, StoreBuyUI.as 520 "Price 1,234₡")', async () => {
    const { CURRANT_SIGN, priceText } = await import('../public/js/price.js?v=35cd2331');
    assert.equal(CURRANT_SIGN, '₡');
    assert.equal(priceText(450), '450₡');
    assert.equal(priceText(1250), '1,250₡');
    assert.equal(priceText(-5), '0₡');
    assert.equal(priceText('36.2'), '36.2₡');
  });

  it('no shop, vendor, mail or drop writes the old ◎ (the top bar keeps its coin), and each one uses priceText', () => {
    const files = ['public/game.js', 'public/play/index.html', 'public/play/online/index.html', 'public/js/features/drops-feature.js', 'public/js/features/mail-courier-feature.js', 'public/js/ui/storage-windows.js'];
    for (const f of files) assert.doesNotMatch(read(f), /◎/, f);
    assert.match(game, /<span class="tile-price">\$\{priceText\(row\.price\)\}<\/span>/);
    assert.match(game, /: \$\{qty\} for \$\{priceText\(unit \* qty\)\}`/);
    const auctions = read('public/js/features/auctions-feature.js');
    assert.match(auctions, /const money = priceText;/);
    assert.doesNotMatch(auctions, / ₡/);
    assert.match(read('public/js/home-storage.js'), /priceEach: \(n\) => `Price \$\{priceText\(n\)\}`/);
    assert.match(read('public/js/home-street-mp.js'), /buyTip: \(price\) => `Buy it for \$\{priceText\(price\)\}`/);
  });

  // Review 2026-11-26: a storage box's tag "450c", the storage store's "Buy: 1 for 1,234", the Bureaucratic
  // Hall, party spaces, the Giant icon tithe and the street-jobs hire button still wrote other suffixes.
  it('no game text writes a price with another suffix: "Nc", "◎ N", "N ₡" (every price goes through priceText)', () => {
    const files = [];
    const walk = (d) => {
      for (const n of readdirSync(d)) {
        const p = join(d, n);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(js|mjs|html)$/.test(n)) files.push(relative(root, p));
      }
    };
    walk(join(root, 'public/js'));
    walk(join(root, 'public/play'));
    files.push('public/game.js');
    // A number or a ${value} then "c" (before a space, a bracket, a tag, a quote or punctuation), a +'c', the old ◎, or ₡ after a space.
    const OTHER = /(\$\{[^{}]*\}|(?<![\w.,-])[1-9]\d{0,2}(?:,\d{3})*)c(?=[\s)<'"`,!?·]|$)|\+\s*'c'|◎| ₡/;
    const bad = [];
    const quoted = new Set();
    for (const f of files) {
      if (/data-versions\.js$|deco-(sharp|hires)-list\.js$/.test(f)) continue; // hashes and art names, not words
      read(f).split('\n').forEach((line, i) => {
        if (/^\s*(\*|\/\/)/.test(line)) return; // comments quote Glitch's own "c"
        if (!OTHER.test(line)) return;
        // Tiny Speck's own words, kept as GSJS wrote them (the ruling covers prices our UI draws, not quoted dialogue).
        const gsjs = GSJS_QUOTED.find(([file, words]) => file === f && line.includes(words));
        if (gsjs && line.includes(`// GSJS quote: ${gsjs[2]}`)) quoted.add(gsjs);
        else bad.push(`${f}:${i + 1}: ${line.trim().slice(0, 140)}`);
      });
    }
    assert.deepEqual(bad, []);
    // Every allowed quote is still there, marked on its line (no stale entries).
    assert.deepEqual(GSJS_QUOTED.filter((q) => !quoted.has(q)), []);
  });

  it('the vendor\'s purse line writes the number as the prices do, with its commas ("You have 1,250 currants")', async () => {
    const { currantCount } = await import('../public/js/price.js?v=35cd2331');
    assert.equal(currantCount(1250), '1,250');
    assert.equal(currantCount(undefined), '0');
    assert.match(game, /if \(vCur\) vCur\.textContent = currantCount\(pc\.currants\);/);
    assert.match(game, /if \(curEl\) curEl\.textContent = currantCount\(pc\.currants\);/);
  });

  it('the storage store\'s Buy button and its price-changed note end in ₡ (StoreBuyUI.as 250, 580)', async () => {
    const { STORAGE_TEXT: STORE_BUY_TEXT } = await import('../public/js/home-storage.js?v=edb93c1a');
    assert.equal(STORE_BUY_TEXT.buyButton(1, 1234), 'Buy: 1 for 1,234₡');
    assert.equal(STORE_BUY_TEXT.priceChanged(400, 450), 'The price for this item has just now changed, from 400₡ to 450₡. I thought you would like to know.');
  });
});

const SAFE_T = 86; // an iPhone 16 Pro's 62 px inset plus the Home Screen app's 24 px fade clearance
const SAFE_B = 34;

/** Playwright has no env() inset: the clearance is forced on :root (a sheet: the game rewrites html's style). */
const forceFrame = ([t, b]) => {
  try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* none */ }
  const add = () => {
    const st = document.createElement('style');
    st.textContent = `:root { --safe-t: ${t}px !important; --safe-b: ${b}px !important; }`;
    (document.head || document.documentElement).append(st);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add);
  else add();
};

/** The boxes that matter, and what a tap at the store's Buy and Sell tabs and its close lands on. */
const measure = () => {
  const r = (q) => {
    const e = document.querySelector(q);
    if (!e || e.hidden || !e.getClientRects().length) return null;
    const b = e.getBoundingClientRect();
    return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width };
  };
  const vendor = r('#vendor-panel');
  const hits = [...document.querySelectorAll('#vendor-panel .vendor-tab, #vendor-panel .ui-sheet-head button')].filter((e) => e.getClientRects().length).map((e) => {
    const b = e.getBoundingClientRect();
    const top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    return { what: e.textContent.trim() || e.getAttribute('aria-label') || e.className, mine: Boolean(top && (top === e || e.contains(top))) };
  });
  const store = document.querySelector('[data-home-store]');
  const sb = store?.getBoundingClientRect();
  const storeTop = sb ? document.elementFromPoint(sb.left + sb.width / 2, sb.top + sb.height / 2) : null;
  return {
    vendor,
    banner: r('#game-root .hb-builder:not([hidden]) .hb-banner'),
    tray: r('#game-root .hb-tray'),
    store: sb ? { pressed: store.getAttribute('aria-pressed'), reachable: Boolean(storeTop && (storeTop === store || store.contains(storeTop))) } : null,
    hits,
    price: document.querySelector('#vendor-panel .tile-price')?.textContent.trim() || '',
  };
};

const overlap = (a, b) => Boolean(a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom);

async function decorateThenStore(browser, ctxOpts, base, { phone }) {
  const ctx = await browser.newContext(ctxOpts);
  await ctx.addInitScript(forceFrame, phone ? [SAFE_T, SAFE_B] : [0, 0]);
  const tab = await ctx.newPage();
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  await tab.goto(`${base}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&homedemo=decorate`);
  await tab.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 60_000 });
  await tab.waitForSelector('[data-home-store]', { timeout: 30_000 });
  await tab.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === 'Got it' && b.offsetParent) b.click(); });
  await tab.waitForTimeout(1200);
  const before = await tab.evaluate(measure);
  await tab.evaluate(() => document.querySelector('[data-home-store]').click());
  await tab.waitForSelector('#vendor-panel:not([hidden])', { timeout: 10_000 });
  await tab.waitForTimeout(1200);
  const open = await tab.evaluate(measure);
  // The toggle: a second tap on the (pressed) button closes the store.
  await tab.evaluate(() => document.querySelector('[data-home-store]').click());
  await tab.waitForTimeout(800);
  const closed = await tab.evaluate(measure);
  await ctx.close();
  return { before, open, closed, errors };
}

function problems({ before, open, closed }, { phone }) {
  const bad = [];
  if (!open.vendor) return ['the Furniture Store did not open'];
  if (overlap(open.banner, open.vendor)) bad.push(`the Expand / Un-expand bar (${Math.round(open.banner.top)} to ${Math.round(open.banner.bottom)}) lies over the store (${Math.round(open.vendor.top)} to ${Math.round(open.vendor.bottom)})`);
  for (const h of open.hits) if (!h.mine) bad.push(`a tap on the store's "${h.what}" lands on something else`);
  if (before.tray && open.tray && open.tray.width < before.tray.width - 1) bad.push(`the tray lost ${Math.round(before.tray.width - open.tray.width)} px of width beside a store that ends above it`);
  if (phone && overlap(open.tray, open.vendor)) bad.push('the store covers the tray');
  if (!open.store?.reachable) bad.push('the Furniture Store button is covered while the store is open');
  if (open.store?.pressed !== 'true') bad.push(`the Furniture Store button is not pressed while the store is open (aria-pressed ${open.store?.pressed})`);
  if (closed.vendor) bad.push('a second tap on the Furniture Store button left the store open');
  else if (closed.store?.pressed !== 'false') bad.push(`the Furniture Store button stays pressed after the store closed (aria-pressed ${closed.store?.pressed})`);
  if (!/^\d[\d,]*₡$/.test(open.price)) bad.push(`a price reads "${open.price}", not the number then ₡`);
  return bad;
}

const LOCK_WAIT_MS = 30 * 60_000;
let server = null;
const RUNS = [
  ['webkit', 'an upright iPhone in WebKit, 402x812', { phone: true }],
  ['chromium', 'a computer in Chrome, 1352x802', { phone: false }],
];
for (const [engine, label, opts] of RUNS) {
  // GRODDLE_TEST_PURE=1 runs only the checks above (no browser, no browser lock).
  describe(`#743 Decoration Mode then the Furniture Store: ${label}`, { skip: (!playwright && 'no playwright') || (process.env.GRODDLE_TEST_PURE === '1' && 'GRODDLE_TEST_PURE') }, () => {
    let br = null;
    before(async () => {
      const { openBrowser } = await import('../tools/qa/browser.mjs');
      if (!server) {
        const { startServer } = await import('../tools/qa/serve.mjs');
        server = await startServer({ root: join(root, 'public') });
      }
      try {
        br = await openBrowser({ label: `#743 test (${engine})`, waitMs: LOCK_WAIT_MS, ...(engine === 'webkit' ? { engine } : {}) });
      } catch (e) { console.error(`no ${engine}: ${e.message}`); br = null; }
    }, { timeout: LOCK_WAIT_MS + 60_000 });
    after(async () => {
      await br?.close();
      if (engine === 'chromium') await server?.stop();
    });
    it('the bar keeps off the store, the tray keeps its width, the button toggles the store, the price reads N₡', { timeout: 150_000 }, async (t) => {
      if (!br) { t.skip(`no ${engine}`); return; }
      const ctxOpts = opts.phone
        ? { ...playwright.devices['iPhone 15 Pro'], viewport: { width: 402, height: 812 } }
        : { viewport: { width: 1352, height: 802 } };
      const base = `http://127.0.0.1:${server.port ?? server.address().port}`;
      const run = await decorateThenStore(br.browser, ctxOpts, base, opts);
      console.log(engine, JSON.stringify({ before: run.before.tray, open: { vendor: run.open.vendor, banner: run.open.banner, tray: run.open.tray, store: run.open.store, price: run.open.price } }));
      assert.deepEqual(problems(run, opts), []);
      assert.deepEqual(run.errors, []);
    });
  });
}
