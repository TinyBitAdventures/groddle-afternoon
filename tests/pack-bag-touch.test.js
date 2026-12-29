/**
 * Bags on touch (chat 2026-11-29, an iPad: "I picked up someone's spice box and I can't drop it"). A bag's
 * menu (Rename, Drop) was reachable on touch only through its open tray's 28 px "..." button: a tap opens
 * the tray, right-click is a mouse's, a long press lifts the bag to drag. Glitch put the bag's menu one
 * click away on the slot's opener strip (glitch-client PackSlot.as 84, 185-189); here a click or tap on
 * the strip under the bag (Modern draws it as the fill bar) opens the same menu, in both skins, on a hit
 * area as tall as Glitch's 18 px strip. A bag dragged onto the street drops at your feet
 * (LocationInputHandler.as 686-690), and one holding something locked to you says so as it is dragged
 * and stays (takeable.js 104-135). A long press still lifts the bag to drag (tests/pack-bag-menu.test.js).
 * Browser QA: WebKit iPad Pro 11 and desktop Chrome, Modern and Classic (lane nov29r, scratch bag.mjs).
 *
 * #825 (a v0.83.0 regression from the strip above): on a phone Modern's strip is 18 of the bag's 44 px,
 * so taps meant to open or switch bags opened the bag's menu. A Modern tap on the strip opens the menu
 * only on the open bag (or closes its own menu); on a closed bag it opens that bag. The iPad's way to
 * Drop stays: open the bag, then tap its strip (or the tray's "..."). Classic's drawn strip keeps Glitch's
 * click; in Modern a mouse click low on a bag opens it like the rest of it (right-click opens its menu, Austin
 * 2026-11-30). The browser checks below tap a real WebKit at 430x932 and on an iPad.
 * `PACK_BAG_SHOTS=<dir>` saves their screenshots there.
 * Run: node --test tests/pack-bag-touch.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
// Before playwright loads: its Linux build choice for WebKit (tools/qa/setup-webkit.sh).
import '../tools/qa/playwright-env.mjs';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const game = read('public/game.js');
const css = read('public/style.css');
const classic = read('public/css/classic.css');
const world = read('public/js/features/world-drop-feature.js');

/** The body of the first CSS rule whose selector is exactly `sel`. */
function rule(text, sel) {
  const at = text.indexOf(`${sel} {`);
  assert.ok(at >= 0, sel);
  return text.slice(at, text.indexOf('}', at));
}

function fnSource(name) {
  const at = game.indexOf(`\nfunction ${name}(`);
  assert.ok(at >= 0, name);
  return game.slice(at, game.indexOf('\n}\n', at) + 2);
}

describe('a bag on touch', () => {
  it('the opener strip takes a tap, on an 18 px band, and the bar looks as before', () => {
    const opener = rule(css, '.pack-bag-opener');
    assert.doesNotMatch(opener, /pointer-events:\s*none/);
    assert.match(opener, /height:\s*18px/);
    assert.match(opener, /bottom:\s*0/);
    // The bar is drawn inside the band, where and as it was (8 px in, 6 px up, 4 px tall, the fill).
    const bar = rule(css, '.pack-bag-opener::before');
    for (const w of [/left:\s*8px; right:\s*8px; bottom:\s*6px;/, /height:\s*4px/, /var\(--pack-fill, 0\)/]) assert.match(bar, w);
    assert.match(css, /\.pack-bag-opener\.is-full::before \{ background: var\(--accent\); \}/);
    // Classic's strip is the 18 px band itself (PackSlot.as 119-170): no Modern bar on it, and it takes a tap too.
    assert.match(classic, /:root\[data-ui="classic"\] #game-root \.pack-bag-opener::before \{ content: none; \}/);
    assert.doesNotMatch(rule(classic, ':root[data-ui="classic"] #game-root .pack-bag-opener'), /pointer-events:\s*none/);
  });

  it('a click on the strip opens the bag\'s menu, and again closes it; a Modern tap does so only on the open bag (#825)', () => {
    const row = fnSource('renderPackRow');
    assert.match(row, /if \(s\.bag && event\.target\?\.closest\?\.\('\[data-pack-opener\]'\) && packStripOpensMenu\(s\.bag\.key, event\)\) \{[\s\S]*?if \(isPackPopoverOpen\(\) && packSelectedBag === s\.bag\.key\) closePackPopover\(\);\s*else openPackBagOptions\(s, slot, \{ keys: event\.detail === 0 \}\);[\s\S]*?return;/);
    // The strip's branch comes before the running verb is cancelled (opening a menu never cancels it, R9).
    assert.ok(row.indexOf('packStripOpensMenu(s.bag.key, event)) {') < row.indexOf('if (currentAction) cancelCurrentAction'));
    // Anything else on a bag (a tap on a closed bag's strip too) opens or closes it.
    assert.match(row, /if \(s\.bag\) \{\s*closePackPopover\(\);[\s\S]*?features\.query\('packToggleBag', s\.bag\.key, engine\)/);
    // The press says what pointed (WebKit's click after a tap doesn't).
    assert.match(row, /slot\.addEventListener\('pointerdown', \(event\) => \{ packBagPointer = event\.pointerType \|\| 'mouse'; \}\);/);
    const opens = fnSource('packStripOpensMenu');
    assert.match(opens, /if \(pointer !== 'touch' && pointer !== 'pen'\) return false;/);
    assert.match(opens, /dataset\.ui === 'classic'\) return true;/);
    assert.ok(opens.indexOf("=== 'classic'") < opens.indexOf("pointer !== 'touch'"), 'Classic is asked first');
    assert.match(opens, /return features\.query\('packOpenBag'\) === key \|\| \(isPackPopoverOpen\(\) && packSelectedBag === key\);/);
  });

  it('a bag dragged onto the street drops at your feet, and one holding something locked to you is refused as it hovers', () => {
    // The street target takes any pack stack, a bag too, and asks Drop's conditions with the stack (its bag key).
    assert.match(world, /feet = st\.from === 'pack' && st\.cls && typeof engine\.dropDraggedAtFeet === 'function'/);
    assert.match(world, /engine\.packDropBlocked\?\.\(feet\.cls, feet\)/);
    // #1177: only a soulbound content keeps the bag (takeable.js 122-130), not a quest item or no_drop keepsake.
    assert.match(fnSource('packBagDropBlockReason'), /tradeRefusal\(s\.cls\) === 'soulbound'/);
    assert.doesNotMatch(fnSource('packBagDropBlockReason'), /packDropBlockReason\(s\.cls/);
    assert.match(game, /packDropBlocked\(classTsid, stack = null\) \{\s*return packDropBlockReason\(classTsid, stack \? \{[^}]*bag: stack\.bag \|\| '' \} : null\) \|\| \(stack\?\.bag \? packBagDropBlockReason\(classTsid, stack\.bag\) : ''\);/);
    // Drop from the menu keeps the same rule, in the same words.
    assert.match(fnSource('dropPackBag'), /const locked = packBagDropBlockReason\(classTsid, bagKey\);/);
    assert.match(game, /PACK_BAG_LOCKED = "This contains items locked to you and can't be dropped\."/);
    assert.match(game, /if \(stack\.bag\) \{\s*dropPackBag\(cls, stack\.bag\);/);
  });
});

let webkit = null;
let devices = {};
try {
  ({ webkit, devices } = await import('playwright'));
} catch {
  webkit = null;
}

/**
 * #825 in a real WebKit: taps on the bags of the default save (the Red Toolbox and three Bigger Bags), at
 * the strip's height (the slot's lower part), on a phone 430 px wide and on an iPad, Modern; Classic on
 * an iPad on its side keeps Glitch's strip click, and a mouse in Modern opens the bag from anywhere on it.
 */
describe('#825: taps on the bags in WebKit', { skip: !webkit && 'no playwright' }, () => {
  const SHOTS = process.env.PACK_BAG_SHOTS || '';
  let server = null;
  let browser = null;
  let base = '';
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: join(root, 'public') });
    base = `http://127.0.0.1:${server.address().port}`;
    browser = await openBrowser({ engine: 'webkit', label: 'pack bag touch 825 test', waitMs: 30 * 60_000 });
    if (SHOTS) mkdirSync(SHOTS, { recursive: true });
  }, { timeout: 31 * 60_000 });
  after(async () => {
    await browser?.close();
    await server?.stop?.();
  });

  /** A tab on a fresh game in `device`'s context, `ui` Modern or Classic, with the bags drawn. */
  async function open(device, ui = 'modern') {
    const ctx = await browser.browser.newContext(device);
    await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    const tab = await ctx.newPage();
    const errors = [];
    tab.on('pageerror', (e) => errors.push(e.message));
    await tab.goto(`${base}/play/?autostart=1&questoffer=off&hstip=0&seasonnotice=off&ui=${ui}`);
    await tab.waitForFunction(() => document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 60_000 });
    await tab.waitForFunction(() => document.querySelectorAll('#pack-row .pack-bag').length >= 2, null, { timeout: 30_000 });
    await tab.waitForTimeout(1200);
    return { ctx, tab, errors };
  }
  /** Which bag is open and whose menu is up (its bag key), from the page. */
  const state = (tab) => tab.evaluate(() => {
    const pop = document.getElementById('pack-popover');
    const menuUp = Boolean(pop && !pop.hidden && pop.offsetParent !== null);
    return {
      open: document.querySelector('#pack-row .pack-bag.is-open')?.dataset.packBag || '',
      menu: menuUp ? document.querySelector('canvas')?.dataset.packBagMenu || '?' : '',
      drop: menuUp && [...pop.querySelectorAll('button, [role="menuitem"]')].some((b) => /(^|\d)Drop$/.test(b.textContent.trim())),
      rows: menuUp ? [...pop.querySelectorAll('button, [role="menuitem"]')].map((b) => b.textContent.trim()).join(' | ') : '',
    };
  });
  /** The point `fy` of the way down bag `i`'s slot, and its key (0.8: inside the 18 px strip). */
  const at = (tab, i, fy) => tab.evaluate(([n, f]) => {
    const b = document.querySelectorAll('#pack-row .pack-bag')[n];
    const r = b.getBoundingClientRect();
    const o = b.querySelector('[data-pack-opener]').getBoundingClientRect();
    const y = r.top + r.height * f;
    return { key: b.dataset.packBag, x: r.left + r.width / 2, y, onStrip: y >= o.top && y <= o.bottom };
  }, [i, fy]);
  const tap = async (tab, i, fy, how = 'tap') => {
    const p = await at(tab, i, fy);
    if (how === 'tap') await tab.touchscreen.tap(p.x, p.y);
    else await tab.mouse.click(p.x, p.y);
    await tab.waitForTimeout(450);
    return { ...p, ...(await state(tab)) };
  };
  const shot = (tab, name) => (SHOTS ? tab.screenshot({ path: join(SHOTS, `${name}.png`) }) : null);

  const modern = [
    ['an iPhone, 430x932', 'phone', { ...devices['iPhone 15 Pro Max'], viewport: { width: 430, height: 932 } }],
    ['an iPad', 'ipad', devices['iPad Pro 11']],
  ];
  for (const [label, tag, device] of modern) {
    it(`${label}, Modern: a tap low on a closed bag opens it, on the open bag's strip opens its menu`, { timeout: 150_000 }, async () => {
      const { ctx, tab, errors } = await open(device);
      try {
        // A tap in the lower half of a closed bag (on its strip) opens its tray, no menu.
        const first = await tap(tab, 0, 0.8);
        assert.ok(first.onStrip, 'the tap is on the strip');
        assert.equal(first.open, first.key, 'the closed bag opens');
        assert.equal(first.menu, '', 'no menu');
        await shot(tab, `${tag}-1-low-tap-opens`);
        // Another bag's strip, with the first open: it switches to that bag.
        const second = await tap(tab, 1, 0.8);
        assert.equal(second.open, second.key, 'the other bag opens');
        assert.equal(second.menu, '', 'no menu');
        await shot(tab, `${tag}-2-low-tap-switches`);
        // The open bag's strip opens its menu, with Drop (the iPad player's need); the tray stays open.
        const menu = await tap(tab, 1, 0.8);
        assert.equal(menu.menu, menu.key, 'the open bag\'s menu');
        assert.equal(menu.open, menu.key, 'its tray stays open');
        await shot(tab, `${tag}-3-open-strip-menu`);
        assert.ok(menu.drop, `the menu has Drop (${menu.rows})`);
        // Again, it closes the menu.
        const closed = await tap(tab, 1, 0.8);
        assert.equal(closed.menu, '', 'a second tap closes the menu');
        // The top of the open bag still closes it.
        const shut = await tap(tab, 1, 0.3);
        assert.equal(shut.open, '', 'the bag closes');
        assert.equal(shut.menu, '');
        assert.deepEqual(errors, []);
      } finally {
        await ctx.close();
      }
    });
  }

  // Classic is desktop only (960 x 540 and up: js/classic/ui-mode.js), so the iPad lies on its side.
  it('an iPad on its side, Classic: a tap on a closed bag\'s drawn strip still opens its menu (Glitch\'s strip)', { timeout: 150_000 }, async () => {
    const { ctx, tab, errors } = await open(devices['iPad Pro 11 landscape'], 'classic');
    try {
      assert.equal(await tab.evaluate(() => document.documentElement.dataset.ui), 'classic');
      const low = await tap(tab, 0, 0.85);
      assert.ok(low.onStrip, 'the tap is on the strip');
      assert.equal(low.menu, low.key, 'the bag\'s menu');
      assert.equal(low.open, '', 'the bag stays closed');
      await shot(tab, 'ipad-classic-strip-menu');
      await tab.keyboard.press('Escape');
      const top = await tap(tab, 0, 0.3);
      assert.equal(top.open, top.key, 'a tap on the box opens it');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  it('a mouse on a desktop, Modern: a click low on a bag opens and closes it like the rest of it', { timeout: 150_000 }, async () => {
    // Austin 2026-11-30: clicks low on a bag kept opening its menu instead of the bag; right-click opens it.
    const { ctx, tab, errors } = await open({ viewport: { width: 1280, height: 800 } });
    try {
      const low = await tap(tab, 0, 0.85, 'mouse');
      assert.ok(low.onStrip, 'the click is on the strip');
      assert.equal(low.menu, '', 'no menu');
      assert.equal(low.open, low.key, 'the bag opens');
      const again = await tap(tab, 0, 0.85, 'mouse');
      assert.equal(again.menu, '', 'still no menu on the open bag');
      assert.equal(again.open, '', 'again, it closes');
      const top = await tap(tab, 0, 0.3, 'mouse');
      assert.equal(top.open, top.key, 'a click higher up opens it too');
      const other = await tap(tab, 1, 0.85, 'mouse');
      assert.equal(other.open, other.key, 'a click low on another bag switches to it');
      assert.equal(other.menu, '', 'no menu');
      await shot(tab, 'desktop-mouse');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });
});
