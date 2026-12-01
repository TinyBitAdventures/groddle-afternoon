/**
 * #874 (an iPhone, Safari, upright 402 x 812): the green OK of the small prompts (renaming a bag) read as a
 * disabled button. The OK carried an inline pale green (#e8f0dc) and no text colour, and .verb-choice sets
 * none, so iOS painted its own near-white button text on it (1.12:1). The same inline button was copied
 * into six prompts. Now they share .prompt-btn / .prompt-ok (style.css, design tokens): a darker green,
 * an explicit dark text colour, at least 4.5:1.
 * - static: the six prompts use the shared classes and carry no inline colours;
 * - the tokens: --ok-text on --ok-bg (and on the hover green) is at least 4.5:1;
 * - WebKit as an iPhone 15 Pro at 402 x 812: the Name Me! box's OK and Cancel take their text colour
 *   from the game's CSS (not the browser's own), and OK's text on its green is at least 4.5:1.
 * Run: node --test tests/prompt-ok-874.test.js
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readTokens } from '../tools/tokens/css-sources.mjs';
import { parseColour } from '../tools/tokens/colour.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PROMPTS = [
  'public/js/ui/name-prompt.js',
  'public/js/features/animal-husbandry-feature.js',
  'public/js/features/heli-kitties-feature.js',
  'public/js/features/potions-feature.js',
  'public/js/features/cubimal-race-feature.js',
  'public/js/features/player-verbs-mp-feature.js',
];

const lum = ([r, g, b]) => {
  const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe('#874: one shared OK style for the small prompts', () => {
  it('the six prompts use .prompt-btn / .prompt-ok, with no inline colours', () => {
    for (const file of PROMPTS) {
      const src = readFileSync(join(root, file), 'utf8');
      assert.doesNotMatch(src, /#e8f0dc|#9cc47a|#e4d9c4/, `${file} still carries the hand-copied button colours`);
      assert.match(src, /verb-choice prompt-btn prompt-ok/, `${file}: its OK uses the shared class`);
      assert.match(src, /verb-choice prompt-btn['"]/, `${file}: its Cancel uses the shared class`);
    }
  });

  it('--ok-text on --ok-bg and on the hover green is at least 4.5:1', () => {
    const tokens = readTokens(root);
    const colour = (name) => {
      let v = tokens.get(name);
      for (let i = 0; i < 8 && /^var\(/.test(v); i++) v = tokens.get(v.slice(4, -1));
      const c = parseColour(v);
      assert.ok(c, `${name} resolves to a colour (${v})`);
      return c;
    };
    for (const bg of ['--ok-bg', '--ok-bg-hover']) {
      const r = contrast(colour('--ok-text'), colour(bg));
      assert.ok(r >= 4.5, `--ok-text on ${bg}: ${r.toFixed(2)}:1`);
    }
  });
});

let playwright = null;
// R52: the WebKit build on a non-Ubuntu Linux needs its environment before Playwright loads.
try { await import('../tools/qa/playwright-env.mjs'); playwright = await import('playwright'); } catch { /* no Playwright */ }
const LOCK_WAIT_MS = 30 * 60_000;
let server = null;
let webkit = null;

describe('#874 on Safari\'s engine (WebKit, iPhone 15 Pro, 402 x 812)', { skip: !playwright && 'no playwright' }, () => {
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: join(root, 'public') });
    try {
      webkit = await openBrowser({ label: 'prompt-ok-874 test (WebKit)', engine: 'webkit', waitMs: LOCK_WAIT_MS });
    } catch (e) { console.error(`no WebKit: ${e.message}`); webkit = null; }
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  after(async () => {
    await webkit?.close();
    await server?.stop();
  });

  it('Name Me!: OK and Cancel take their text colour from the game; OK reads at least 4.5:1', { timeout: 60_000 }, async (t) => {
    if (!webkit) {
      t.skip('no WebKit (tools/qa/setup-webkit.sh)');
      return;
    }
    const viewport = { width: 402, height: 812 };
    const ctx = await webkit.browser.newContext({ ...playwright.devices['iPhone 15 Pro'], viewport, screen: viewport });
    const tab = await ctx.newPage();
    const errors = [];
    tab.on('pageerror', (e) => errors.push(String(e)));
    const base = `http://127.0.0.1:${server.address().port}`;
    await tab.goto(`${base}/style.css`);
    await tab.setContent(`<!doctype html><html data-ui="modern" class="touch-phone"><head>
      <meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/style.css"></head>
      <body style="margin:0"></body></html>`, { waitUntil: 'load' });
    const got = await tab.evaluate(async () => {
      const m = await import('/js/ui/name-prompt.js');
      const wrap = m.openNamePrompt({ title: 'Name Me!', label: 'My new name:', value: 'Musicblocks', onSubmit() {} });
      const [cancel, ok] = wrap.querySelectorAll('form button');
      const authorColour = (n) => {
        const found = [];
        const walk = (list) => { for (const r of list) { if (r.cssRules && !r.selectorText) walk(r.cssRules); else if (r.selectorText && r.style?.color && n.matches(r.selectorText)) found.push(r.selectorText); } };
        for (const sh of document.styleSheets) { try { walk(sh.cssRules); } catch { /* cross-origin */ } }
        return found;
      };
      const cs = (n) => { const c = getComputedStyle(n); return { color: c.color, bg: c.backgroundColor, inline: n.getAttribute('style') }; };
      ok.focus();
      return { ok: cs(ok), cancel: cs(cancel), okRules: authorColour(ok), cancelRules: authorColour(cancel) };
    });
    await ctx.close();
    const rgb = (s) => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
    assert.deepEqual(errors, []);
    assert.ok(got.okRules.length > 0, `no game rule sets OK's text colour, so iOS paints its own: ${JSON.stringify(got)}`);
    assert.ok(got.cancelRules.length > 0, `no game rule sets Cancel's text colour: ${JSON.stringify(got)}`);
    assert.equal(got.ok.inline, null, 'OK carries no inline style');
    const r = contrast(rgb(got.ok.color), rgb(got.ok.bg));
    assert.ok(r >= 4.5, `OK's text ${got.ok.color} on ${got.ok.bg}: ${r.toFixed(2)}:1`);
  });
});
