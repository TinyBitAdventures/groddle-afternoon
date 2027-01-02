/**
 * #1075 (live report): Esquibeth's quest blocked the game until a reload. Her narration layer
 * (.esq-vog, full screen at z 86) had an inline display:flex and was put away with the hidden
 * attribute, which the inline display beat, so an invisible layer took every click (menus, the chat
 * window, Leave, teleport) even after the quest. Now the layer's display goes with hidden
 * (esquibeth.js showVog), and style.css says once for every element that hidden means gone
 * ([hidden] { display: none !important }), so the class cannot come back (vp-overlay.js had it too).
 *
 * The quest's sound warning (turn_up_sound_overlay) also gains a "Turn sound on" button while sound
 * is off (Glitch showed only the words; tools/inventions/inventions.json esquibeth-sound-button).
 *
 * Browser part (1536 x 702, solo, ?questdemo=last_pilgrimage_of_esquibeth&questfx=0&questoffer=off: the demo
 * enters the room on load, before the Glitchmas Tree's season card, which a player meets and closes first, so
 * &questoffer=off holds it, as tests/glitchmas-notice-qa.test.js has it): the intro's
 * two lines clicked through, then the top bar and Leave must take clicks; muted, the button sits
 * above the narration and turns sound on. Holds the browser lock.
 * Run: node --test tests/esquibeth-vog-1075.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const mod = await import('../public/js/quest-rooms/esquibeth.js?v=84c18db0');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

/** The Sound popover's Mute and Effects name, as play/index.html and topbar.js leave them. */
function fakeSoundDoc({ muted = false, effectsOff = false } = {}) {
  const button = (pressed, onClick) => {
    const b = { pressed, clicks: 0, getAttribute: (a) => (a === 'aria-pressed' ? String(b.pressed) : null), click() { b.clicks += 1; onClick(b); } };
    return b;
  };
  const mute = button(muted, (b) => { b.pressed = !b.pressed; });
  const effects = button(effectsOff, (b) => { b.pressed = !b.pressed; });
  return {
    mute, effects,
    getElementById: (id) => (id === 'mute-btn' ? mute : null),
    querySelector: (sel) => (sel === '[data-sound-toggle="effects"]' ? effects : null),
  };
}

describe('#1075 Esquibeth: a hidden layer is gone, and a button turns sound on', () => {
  it('style.css: [hidden] is display none for every element, outside any media query', () => {
    const css = readFileSync(join(root, 'public/style.css'), 'utf8');
    const at = css.indexOf('[hidden] { display: none !important; }');
    assert.ok(at > css.indexOf('tokens:end'), 'the global rule, after the token block');
    const before = css.slice(0, at);
    const opened = (before.match(/\{/g) || []).length - (before.match(/\}/g) || []).length;
    assert.equal(opened, 0, 'at the top level of the sheet');
  });

  it('esquibeth.js: the narration layer is shown and hidden only through showVog', () => {
    const src = readFileSync(join(root, 'public/js/quest-rooms/esquibeth.js'), 'utf8');
    assert.doesNotMatch(src, /overlayEl\.hidden = (?:true|false)/, 'no bare hidden on the layer');
    assert.match(src, /function showVog\(on\) \{[\s\S]{0,120}overlayEl\.hidden = !on;\s*overlayEl\.style\.display = on \? 'flex' : 'none';/);
    assert.match(src, /z-index:86;display:none;/, 'made with no display of its own');
  });

  it('soundIsOff / turnSoundOn: Mute on or Effects at 0 is off; the button presses the same controls', () => {
    assert.equal(mod.soundIsOff(fakeSoundDoc()), false);
    assert.equal(mod.soundIsOff(fakeSoundDoc({ muted: true })), true);
    assert.equal(mod.soundIsOff(fakeSoundDoc({ effectsOff: true })), true);
    const both = fakeSoundDoc({ muted: true, effectsOff: true });
    assert.equal(mod.turnSoundOn(both), true);
    assert.deepEqual([both.mute.clicks, both.effects.clicks], [1, 1]);
    const on = fakeSoundDoc();
    assert.equal(mod.turnSoundOn(on), true);
    assert.deepEqual([on.mute.clicks, on.effects.clicks], [0, 0], 'sound already on: nothing pressed');
    assert.equal(mod.soundIsOff(undefined), false, 'no page');
  });
});

describe('#1075 in the browser (1536 x 702, solo)', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'esquibeth-vog-1075', waitMs: 30 * 60_000 });
    h.url = `http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questfx=0&questoffer=off&questdemo=last_pilgrimage_of_esquibeth`;
  });
  after(async () => {
    await h.chrome?.close();
    await h.server?.stop();
  });

  const page = async (muted) => {
    const ctx = await h.chrome.browser.newContext({ viewport: { width: 1536, height: 702 } });
    await ctx.addInitScript((m) => { try { localStorage.setItem('groddle.audio.muted', m ? '1' : '0'); } catch { /* no storage */ } }, muted);
    const p = await ctx.newPage();
    p.setDefaultTimeout(15000);
    await p.goto(h.url);
    await p.waitForSelector('.esq-vog:not([hidden])', { timeout: 30000 });
    return { ctx, p };
  };
  /** What takes a click at the middle of each control: 'ok', 'not shown', or what covers it. */
  const covered = (p, sels) => p.evaluate((list) => list.map((sel) => {
    const el = document.querySelector(sel);
    const r = el?.getBoundingClientRect();
    if (!r?.width) return 'not shown';
    const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return el === t || el.contains(t) ? 'ok' : `${t?.id || ''}.${t?.className || ''}`;
  }), sels);

  it('after the intro the top bar and Leave take clicks; the Sound panel opens', { timeout: 90_000 }, async () => {
    const { ctx, p } = await page(false);
    try {
      assert.equal(await p.evaluate(() => document.querySelector('.esq-sound:not([hidden]) [data-esq-sound-on]')), null, 'sound on: no button (I1109: the words and the icons show for everyone, as the original had them)');
      for (let i = 0; i < 8; i++) { await p.mouse.click(700, 400); await p.waitForTimeout(500); }
      const vog = await p.evaluate(() => { const v = document.querySelector('.esq-vog'); return { hidden: v.hidden, display: getComputedStyle(v).display }; });
      assert.deepEqual(vog, { hidden: true, display: 'none' }, 'narration over and gone');
      // Leave: the quest pill's own (the room card folds into the pill, features/quest-plate-feature.js).
      const sels = ['#more-btn', '#sound-btn', '#imagination-btn', '#quest-plate .qp-open', '#quest-plate .qp-leave'];
      assert.deepEqual(await covered(p, sels), sels.map(() => 'ok'));
      await p.click('#sound-btn', { timeout: 3000 });
      assert.equal(await p.evaluate(() => document.getElementById('sound-pop').hidden), false, 'Sound panel opens');
    } finally { await ctx.close(); }
  });

  it('muted: "Turn sound on" sits above the narration; a press unmutes and leaves the line up', { timeout: 90_000 }, async () => {
    const { ctx, p } = await page(true);
    try {
      await p.waitForSelector('.esq-sound:not([hidden]) [data-esq-sound-on]', { timeout: 10000 });
      assert.deepEqual(await covered(p, ['[data-esq-sound-on]']), ['ok'], 'not under the click-anywhere layer');
      assert.equal(await p.textContent('[data-esq-sound-on]'), 'Turn sound on');
      const line = await p.evaluate(() => document.querySelector('.esq-vog p').textContent);
      await p.click('[data-esq-sound-on]');
      await p.waitForTimeout(300);
      const after1 = await p.evaluate(() => ({
        muted: document.getElementById('mute-btn').getAttribute('aria-pressed'),
        stored: localStorage.getItem('groddle.audio.muted'),
        banner: document.querySelector('.esq-sound').hidden,
        line: document.querySelector('.esq-vog p').textContent,
        vog: document.querySelector('.esq-vog').hidden,
      }));
      assert.deepEqual(after1, { muted: 'false', stored: '0', banner: true, line, vog: false }, 'unmuted, banner gone, the narration line not skipped');
    } finally { await ctx.close(); }
  });
});
