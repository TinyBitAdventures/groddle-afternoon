/**
 * G1374: on a phone held sideways (812 x 402, 667 x 375) the Favor panel ran past the screen's foot and
 * could not be scrolled, so the last Giants (Tii, Zille) were cut. It now stops above the pack row and
 * scrolls (style.css .favor-pop), its foot fading while Giants wait below (topbar.js fadeWhileMoreBelow).
 * Its sibling Sound (opened from the Menu on a phone) ran 4 px past the foot at 812 x 402 and is capped the same.
 * Classic is desktop only (ui-mode.js: under 960 x 540 a Classic choice shows Modern), so a player who
 * chose Classic sees the same panel here; the test checks both choices.
 * Browser part at the player's screen, Safari's engine (WebKit, iPhone context). Holds the browser lock.
 * Run: node --test tests/favor-panel-sideways-g1374.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
let pw = null;
try { await import('../tools/qa/playwright-env.mjs'); pw = await import('playwright'); } catch { /* no Playwright */ }

const FAVOR = { alph: 962, cosma: 914, friendly: 829, grendaline: 1133, humbaba: 1226, lem: 268, mab: 41, pot: 1032, spriggan: 1064, tii: 1099, zille: 0 };
const SIZES = [{ width: 812, height: 402 }, { width: 667, height: 375 }];

describe('G1374 the Favor panel fits a sideways phone', () => {
  it('the panel has a height cap and scrolls (style.css)', () => {
    const css = readFileSync(join(root, 'public/style.css'), 'utf8');
    const rule = css.match(/\[data-ui="modern"\] \.favor-pop \{([^}]*)\}/)?.[1] || '';
    assert.match(rule, /max-height: calc\(100dvh - var\(--hud-h\) - 96px - var\(--safe-t\)\)/);
    assert.match(rule, /overflow-y: auto/);
    assert.match(css, /\[data-ui="modern"\] \.favor-pop\[data-more-below\] \{/);
  });

  describe('in the browser', { skip: !pw && 'no Playwright' }, () => {
    const h = {};
    before(async () => {
      const { startServer } = await import(join(root, 'tools/qa/serve.mjs'));
      h.server = await startServer({ root: join(root, 'public') });
      h.openBrowser = (await import(join(root, 'tools/qa/browser.mjs'))).openBrowser;
    });
    after(async () => { await h.server?.stop(); });

    it('every Giant (and every Sound control) can be seen, Modern and a Classic choice, at 812 x 402 and 667 x 375', { timeout: 300_000 }, async () => {
      const engine = process.env.GRODDLE_BROWSER_ENGINE || 'webkit';
      const b = await h.openBrowser({ label: `G1374 ${engine}`, waitMs: 30 * 60_000, engine });
      const out = {};
      const hard = setTimeout(() => b.close(), 58_000);
      try {
        const ctx = await b.browser.newContext({ ...pw.devices['iPhone 15 Pro'], viewport: SIZES[0] });
        await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* none */ } });
        const page = await ctx.newPage();
        page.setDefaultTimeout(20000);
        const url = `http://127.0.0.1:${h.server.address().port}/play/?autostart=1&questoffer=off&hstip=0&seasonnotice=off`;
        const ready = () => page.waitForFunction(() => document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 30_000 });
        await page.goto(url);
        await ready();
        await page.waitForTimeout(1500);
        // Favor with every Giant, written before the game's scripts on the next load.
        const seeded = await page.evaluate((pts) => {
          const k = Object.keys(localStorage).find((x) => x.startsWith('groddle_player_state_v1'));
          const st = JSON.parse(localStorage.getItem(k));
          const sh = st.systems?.shrines;
          if (sh) sh.favor = { ...(sh.favor || {}), ...pts };
          else st.favor = { ...(st.favor || {}), ...pts };
          return [k, JSON.stringify(st)];
        }, FAVOR);
        await ctx.addInitScript(([k, v]) => { if (!sessionStorage.getItem('seed1374')) { sessionStorage.setItem('seed1374', '1'); localStorage.setItem(k, v); } }, seeded);
        const measure = () => page.evaluate(async () => {
          const wait = (ms) => new Promise((r) => setTimeout(r, ms));
          const chip = document.getElementById('favor-stat');
          const pop = document.getElementById('favor-pop');
          if (!pop.hidden) chip.click();
          await wait(100);
          chip.click();
          await wait(450);
          const box = pop.getBoundingClientRect();
          const fadeAtTop = pop.dataset.moreBelow === '1';
          pop.scrollTop = pop.scrollHeight;
          // The fade clears on the panel's scroll event, which WebKit sends with its next frame: under a full
          // suite's load that came after a fixed 150 ms wait (fadeAtEnd true with Zille's row inside the panel).
          await new Promise((done) => { pop.addEventListener('scroll', done, { once: true }); setTimeout(done, 2000); });
          await wait(50);
          const rows = [...pop.querySelectorAll('.favor-row')];
          const last = rows.at(-1).getBoundingClientRect();
          const r = {
            ui: document.documentElement.dataset.ui,
            rows: rows.length,
            bottom: Math.round(box.bottom),
            vh: innerHeight,
            lastBottom: Math.round(last.bottom),
            popBottom: Math.round(pop.getBoundingClientRect().bottom),
            lastName: rows.at(-1).querySelector('.favor-name')?.textContent,
            fadeAtTop,
            fadeAtEnd: pop.dataset.moreBelow === '1',
          };
          chip.click();
          await wait(150);
          // The sibling: Sound, which a phone opens from the Menu (its bar button is not drawn there).
          if (document.getElementById('more-list').hidden) document.getElementById('more-btn').click();
          await wait(300);
          document.getElementById('menu-sound-btn').click();
          await wait(450);
          const sp = document.getElementById('sound-pop');
          sp.scrollTop = sp.scrollHeight;
          await wait(150);
          const sb = sp.getBoundingClientRect();
          const ctl = [...sp.querySelectorAll('button, input')].filter((e) => e.getClientRects().length).at(-1)?.getBoundingClientRect();
          r.sound = { open: !sp.hidden, bottom: Math.round(sb.bottom), lastBottom: Math.round(ctl?.bottom ?? 1e4) };
          if (!sp.hidden) document.getElementById('sound-btn').click();
          await wait(150);
          if (!document.getElementById('more-list').hidden) document.getElementById('more-btn').click();
          await wait(150);
          return r;
        });
        for (const pref of ['modern', 'classic']) {
          if (pref === 'classic') await page.evaluate(() => localStorage.setItem('groddle.ui', 'classic'));
          await page.setViewportSize(SIZES[0]);
          await page.reload();
          await ready();
          await page.waitForTimeout(1500);
          for (const vp of SIZES) {
            await page.setViewportSize(vp);
            await page.waitForTimeout(400);
            out[`${pref} ${vp.width}x${vp.height}`] = await measure();
          }
        }
        await ctx.close();
      } finally { clearTimeout(hard); await b.close(); }
      const bad = Object.entries(out).filter(([, r]) => r.ui !== 'modern' || r.rows !== 11 || r.bottom > r.vh
        || r.lastBottom > r.popBottom + 1 || r.lastName !== 'Zille' || !(r.fadeAtTop && !r.fadeAtEnd)
        || !r.sound.open || r.sound.bottom > r.vh || r.sound.lastBottom > r.sound.bottom + 1);
      assert.deepEqual(bad, [], JSON.stringify(out));
    });
  });
});
