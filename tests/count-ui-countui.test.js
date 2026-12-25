/**
 * COUNTUI (Austin's review of live v0.107.0, 2026-12-13, Modern, a storage box in his house): "Deposit
 * how many Planks?" drew an oversized count field with a focus ring and a selection in two blues, a +
 * that read as gone, and "Deposit 65" as a taller pale pill crowded at the left, its box overlapping Just
 * One. "Deposit buttons could use some UI work."
 *
 * Every How many is now one layout (js/ui/count-chooser.js, style.css .count-pop, css/classic.css):
 * - the step row: − and + the same square, the count as wide as five digits, Max beside it;
 * - the footer under a rule, right-aligned: Cancel or Back (quiet), Just One (outlined), then the one
 *   primary with the verb and the count, always last (the DOM's last button and the rightmost); one
 *   height token (--control-h) for every control; on a phone the buttons share the width;
 * - Enter is the primary, Esc closes; a label too long for the row takes its own line and never runs
 *   out of the card;
 * - a count of one shows no step row and no Just One: only the primary, which takes the focus.
 * Classic draws the step row as the client's QuantityPicker (one field, red minus, green plus, Max
 * inside; QuantityPicker.as, QuantityPickerSpecial.as) and keeps OK last, where its go button sat.
 *
 * Run: node --test tests/count-ui-countui.test.js (the browser part takes the shared browser lock).
 */
import { after as afterAll, before as beforeAll, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { countStepMarkup, createCountChooser, openCountField } from '../public/js/ui/count-chooser.js?v=4ac00f1c';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

/** A minimal element for createCountChooser: innerHTML is kept as text, the rest is what the chooser reads. */
class El {
  constructor(tag) {
    this.tag = tag;
    this.attrs = {};
    this.listeners = {};
    this.innerHTML = '';
    this.className = '';
    this.dataset = {};
  }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  addEventListener(t, fn) { (this.listeners[t] ||= []).push(fn); }
  /** Every part the chooser wires is a stub: the markup is read as text. */
  querySelector() { return new El('stub'); }
}

describe('COUNTUI: the chooser\'s parts', () => {
  it('a count of one draws its step row hidden (hooks kept for the site), more than one draws it shown', () => {
    const attrs = { dec: 'data-a-dec', inc: 'data-a-inc', num: 'data-a-num', max: 'data-a-max' };
    const one = countStepMarkup({ value: 1, max: 1, verb: 'Deposit', attrs });
    assert.match(one, /^<div class="count-pop-step" data-count-single hidden>/);
    for (const hook of ['data-a-dec', 'data-a-num', 'data-a-inc', 'data-a-max']) assert.ok(one.includes(hook), `${hook} kept`);
    const many = countStepMarkup({ value: 3, max: 65, verb: 'Deposit', attrs });
    assert.match(many, /^<div class="count-pop-step">/);
  });

  it('createCountChooser: OK is the last button of the footer, after Back and Just One; one of one has neither step nor Just One', () => {
    const doc = { createElement: (t) => new El(t) };
    const c = createCountChooser(doc, { title: 'Pick up how many?', max: 80, kind: 'pickup', verb: 'Pick up', hook: 'sc', back: 'Back', confirm() {}, cancel() {} });
    const html = c.panel.innerHTML;
    const foot = html.slice(html.indexOf('<div class="count-pop-actions">'));
    const buttons = [...foot.matchAll(/<button[^>]*class="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(buttons, ['count-pop-back', 'count-pop-one', 'count-pop-go'], 'Back, Just One, then OK');
    assert.ok(html.indexOf('count-pop-step') < html.indexOf('count-pop-actions'), 'the step row above the footer');
    const single = createCountChooser(doc, { title: 'Pick up how many?', max: 1, kind: 'pickup', verb: 'Pick up', hook: 'sc', confirm() {}, cancel() {} });
    assert.match(single.panel.innerHTML, /class="count-pop-step" data-count-single hidden/);
    assert.doesNotMatch(single.panel.innerHTML, /count-pop-one/);
    assert.match(single.panel.innerHTML, /class="count-pop-go"[^>]*>Pick up 1</);
  });

  it('openCountField: a hidden step row hands the focus to OK (Enter then presses it)', () => {
    const focused = [];
    const ok = { focus: () => focused.push('ok') };
    const hiddenInput = { focus: () => focused.push('input'), select() {}, closest: (s) => (/\[hidden\]/.test(s) ? {} : null) };
    assert.equal(openCountField(hiddenInput, ok), ok);
    const shownInput = { focus: () => focused.push('input'), select() {}, closest: () => null };
    assert.equal(openCountField(shownInput, ok), shownInput);
    assert.deepEqual(focused, ['ok', 'input']);
  });

  it('every site\'s primary is the chooser\'s OK (count-pop-go) and comes after its Just One', () => {
    const game = read('public/game.js');
    for (const hook of ['data-pack-drop-confirm', 'data-pack-eat-confirm', 'data-pack-count-confirm']) {
      const at = game.indexOf(`<button type="button" class="pack-pop-primary count-pop-go" ${hook}`);
      assert.ok(at > 0, hook);
      const one = game.lastIndexOf('justOneMarkup(', at);
      assert.ok(one > 0 && at - one < 200, `${hook}: Just One just before it`);
    }
    assert.match(game, /<button type="button" class="btn-glitch-primary count-pop-go" data-v-go>/, 'a vendor\'s Buy and Sell');
    assert.match(game, /<button type="button" class="btn-glitch-primary count-pop-go" data-make-go /, 'Make');
    assert.match(game, /<button type="button" class="btn-glitch-primary count-pop-go" data-shrine-donate>/, 'a shrine\'s Donate');
    const sw = read('public/js/ui/storage-windows.js');
    for (const hook of ['data-hst-take', 'data-hst-buy', 'data-hst-ok']) assert.match(sw, new RegExp(`class: 'hst-btn btn-glitch-primary[^']*count-pop-go', '${hook}'`), hook);
    // Each storage footer appends its primary last.
    assert.equal((sw.match(/actions\.append\((out|buy|ok)\);\n/g) || []).length, 3);
    assert.match(read('public/js/features/rook-attack-feature.js'), /class="rook-offer-give count-pop-go" data-rook-count-give/);
    assert.match(read('public/js/features/home-tower-feature.js'), /class: 'primary count-pop-go', dataset: \{ htAct: 'give' \}/);
    const feed = read('public/play/index.html');
    assert.ok(feed.indexOf('id="feed-picker-qty-one"') < feed.indexOf('id="feed-picker-qty-go"'), 'Feed: Just One, then Feed N');
  });

  it('style.css: one height token for every control, the primary last and the accent, the hint under the buttons', () => {
    const css = read('public/style.css');
    assert.match(css, /--control-h: 34px;/);
    assert.match(css, /--control-h-touch: 40px;/);
    assert.match(css, /\.count-pop :is\(\.count-pop-dec, \.count-pop-inc, \.feed-picker-qty-step, \.count-pop-max, \.feed-picker-qty-max, \.count-pop-num, \.feed-picker-qty-input, \.count-pop-go, [^{]*\) \{\n[^}]*height: var\(--control-h\);/);
    assert.match(css, /\[data-ui="modern"\] \.count-pop \.count-pop-go,\n\[data-ui="modern"\] \.count-pop :is\(\.feed-picker-qty-go, \[data-rook-count-give\]\) \{\n\s+order: 2;[^}]*background: var\(--accent\);/);
    assert.match(css, /\[data-ui="modern"\] \.count-pop-one \{ order: 1;/);
    assert.match(css, /\[data-ui="modern"\] \.count-pop :is\(\.count-pop-back, \.feed-picker-qty-back\) \{ order: 0;/);
    // The count's focus: its border and a soft ring, the selection a tint (not a second blue).
    assert.match(css, /:is\(\.count-pop-num, \.feed-picker-qty-input\):focus \{ outline: none; border-color: var\(--accent\); box-shadow: 0 0 0 3px var\(--accent-soft\); \}/);
    assert.match(css, /:is\(\.count-pop-num, \.feed-picker-qty-input\)::selection \{/);
    // The per-site primaries are gone (one rule styles them all).
    assert.doesNotMatch(css, /#pack-popover \.pack-drop-confirm-row \.pack-pop-primary \{/);
  });
});

let pw = null;
try { await import('../tools/qa/playwright-env.mjs'); pw = await import('playwright'); } catch { /* no Playwright */ }
const LOCK_WAIT_MS = 30 * 60_000;
const FRESH = '/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&awardautoclose=1';

/** PAGE: open a storage box's How many (js/ui/storage-windows.js openCountDialog) and measure it. */
async function measure({ max, long = false }) {
  for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === 'Got it' && b.offsetParent) b.click();
  const m = await import('/js/ui/storage-windows.js');
  window.__countOk = [];
  m.openCountDialog({ title: long ? 'Deposit how many Chunks of Beryl?' : 'Deposit how many Planks?', icon: 'assets/sprites/icons/plank.webp', label: long ? 'Chunk of Beryl' : 'Plank', max, kind: 'storageDeposit', verb: 'Deposit', onOk: (n) => window.__countOk.push(n) });
  const win = document.querySelector('.hst-win[data-hst="count"]');
  if (long) win.querySelector('[data-hst-ok]').textContent = 'Deposit 1,250 Chunks of Beryl';
  await new Promise((d) => setTimeout(d, 120));
  const shown = (e) => Boolean(e && e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none');
  const card = win.getBoundingClientRect();
  const foot = win.querySelector('.count-pop-actions');
  const buttons = [...foot.querySelectorAll('button')].filter(shown);
  const go = win.querySelector('[data-hst-ok]');
  const r = (e) => e.getBoundingClientRect();
  const controls = [...win.querySelectorAll('.count-pop-step > *, .count-pop-actions > button')].filter(shown);
  return {
    lastInDom: buttons.at(-1) === go,
    rightmost: Math.max(...buttons.map((b) => Math.round(r(b).right))) === Math.round(r(go).right),
    heights: [...new Set(controls.map((e) => Math.round(r(e).height)))],
    outside: [...win.querySelectorAll('button, input')].filter(shown).filter((e) => r(e).left < card.left - 1 || r(e).right > card.right + 1).map((e) => e.textContent.trim()),
    clipped: go.scrollWidth > go.clientWidth + 1,
    step: shown(win.querySelector('.count-pop-step')),
    one: shown(win.querySelector('[data-hst-one]')),
    focus: document.activeElement?.matches('[data-hst-num]') ? 'count' : document.activeElement?.matches('[data-hst-ok]') ? 'ok' : String(document.activeElement?.tagName),
  };
}

describe('COUNTUI in Chrome: a storage box\'s Deposit how many', { skip: !pw && 'no playwright', timeout: 2 * LOCK_WAIT_MS }, () => {
  let server = null;
  let base = '';
  beforeAll(async () => {
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: join(root, 'public') });
    base = `http://127.0.0.1:${server.port ?? server.address().port}`;
  });
  afterAll(async () => { await server?.stop(); });

  it('Modern and Classic, desktop and a 390 px phone: primary last and rightmost, Enter deposits, one height, nothing runs out, one of one shows only OK', { timeout: LOCK_WAIT_MS + 240_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const b = await openBrowser({ label: 'countui', waitMs: LOCK_WAIT_MS });
    const out = {};
    try {
      for (const ui of ['modern', 'classic']) {
        for (const [size, opts] of Object.entries({ desktop: { viewport: { width: 1352, height: 802 } }, phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } })) {
          const ctx = await b.browser.newContext(opts);
          await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
          const tab = await ctx.newPage();
          tab.setDefaultTimeout(15_000);
          await tab.goto(`${base}${FRESH}&ui=${ui}`);
          await tab.waitForFunction(() => !document.body.classList.contains('is-booting') && window.groddleQA?.snapshot, null, { timeout: 90_000 });
          const key = `${ui} ${size}`;
          out[key] = { many: await tab.evaluate(measure, { max: 65 }) };
          // Enter is the primary: the count's own field, or OK when the field is not focused (a phone).
          await tab.keyboard.press('Enter');
          await tab.waitForTimeout(150);
          out[key].enter = await tab.evaluate(() => window.__countOk);
          out[key].long = await tab.evaluate(measure, { max: 1250, long: true });
          out[key].single = await tab.evaluate(measure, { max: 1 });
          await tab.keyboard.press('Escape');
          out[key].escClosed = await tab.evaluate(() => !document.querySelector('.hst-win[data-hst="count"]'));
          await ctx.close();
        }
      }
    } finally {
      await b.close();
    }
    for (const [key, o] of Object.entries(out)) {
      assert.equal(o.many.lastInDom, true, `${key}: the primary is the footer's last button`);
      assert.equal(o.many.rightmost, true, `${key}: and the rightmost`);
      assert.deepEqual(o.enter, [65], `${key}: Enter deposits the count`);
      if (key.startsWith('modern')) assert.equal(o.many.heights.length, 1, `${key}: one height for every control (${o.many.heights})`);
      assert.deepEqual(o.long.outside, [], `${key}: a long label stays in the card`);
      assert.equal(o.long.lastInDom && o.long.rightmost, true, `${key}: the long primary is still last and rightmost`);
      assert.equal(o.single.step, false, `${key}: one of one shows no step row`);
      assert.equal(o.single.one, false, `${key}: nor Just One`);
      assert.equal(o.single.focus, 'ok', `${key}: OK has the focus (Enter presses it)`);
      assert.equal(o.escClosed, true, `${key}: Esc closes`);
    }
    assert.equal(out['modern desktop'].many.focus, 'count', 'the count field opens focused on a desktop (#666)');
    assert.equal(out['modern desktop'].long.clipped, false, 'the long label fits whole on a desktop');
  });
});
