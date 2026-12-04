/**
 * #977 (iPhone, 402 x 812 and 812 x 402): the open Favor panel jumped left and right. updateHud wrote
 * #street-name ("Street · Hub") every tick; topbar.js shaped it into street and region only later, from a
 * MutationObserver, and renderTopBar -> the Favor panel's place() measured the chip beside the unshaped
 * caption in between (chip at 273 px, then 185 px once shaped). Now the name is written only when it
 * changes and shaped as it is written (topbar.js writeStreetName).
 * Samples the panel's left for 3 s with it open, in both orientations; fails when it moves.
 * Browser part at the player's screen, Safari's engine (WebKit, iPhone context). Holds the browser lock.
 * Run: node --test tests/favor-panel-still-977.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
let pw = null;
try { await import('../tools/qa/playwright-env.mjs'); pw = await import('playwright'); } catch { /* no Playwright */ }

const FAVOR = { alph: 962, cosma: 914, friendly: 829, grendaline: 1133, humbaba: 1226, lem: 268, mab: 41, pot: 1032, spriggan: 1064, tii: 1099, zille: 0 };

describe('#977 the Favor panel holds still on a phone', { skip: !pw && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { startServer } = await import(join(root, 'tools/qa/serve.mjs'));
    h.server = await startServer({ root: join(root, 'public') });
    h.openBrowser = (await import(join(root, 'tools/qa/browser.mjs'))).openBrowser;
  });
  after(async () => { await h.server?.stop(); });

  it('its left edge does not change while it is open (portrait and landscape)', { timeout: 300_000 }, async () => {
    const engine = process.env.GRODDLE_BROWSER_ENGINE || 'webkit';
    const b = await h.openBrowser({ label: `977 ${engine}`, waitMs: 30 * 60_000, engine });
    const out = {};
    try {
      for (const vp of [{ width: 402, height: 812 }, { width: 812, height: 402 }]) {
        const ctx = await b.browser.newContext({ ...pw.devices['iPhone 15 Pro'], viewport: vp });
        await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* none */ } });
        const page = await ctx.newPage();
        page.setDefaultTimeout(20000);
        const url = `http://127.0.0.1:${h.server.address().port}/play/?autostart=1&questoffer=off&hstip=0&seasonnotice=off`;
        const ready = () => page.waitForFunction(() => document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 60_000 });
        await page.goto(url);
        await ready();
        await page.waitForTimeout(2500);
        // Favor with every Giant, as the reporter had, written before the game's scripts on the next load.
        const seeded = await page.evaluate((pts) => {
          const k = Object.keys(localStorage).find((x) => x.startsWith('groddle_player_state_v1'));
          const st = JSON.parse(localStorage.getItem(k));
          const sh = st.systems?.shrines;
          if (sh) sh.favor = { ...(sh.favor || {}), ...pts };
          else st.favor = { ...(st.favor || {}), ...pts };
          return [k, JSON.stringify(st)];
        }, FAVOR);
        await ctx.addInitScript(([k, v]) => { if (!sessionStorage.getItem('seed977')) { sessionStorage.setItem('seed977', '1'); localStorage.setItem(k, v); } }, seeded);
        await page.reload();
        await ready();
        await page.waitForTimeout(2500);
        out[`${vp.width}x${vp.height}`] = await page.evaluate(() => new Promise((done) => {
          const chip = document.getElementById('favor-stat');
          const pop = document.getElementById('favor-pop');
          chip.click();
          const seen = [];
          const t0 = performance.now();
          const tick = () => {
            seen.push(`${pop.hidden ? 'shut' : 'open'} ${pop.style.left}`);
            if (performance.now() - t0 < 3000) requestAnimationFrame(tick);
            else done({ frames: seen.length, changes: seen.filter((s, i) => i && s !== seen[i - 1]).length, states: [...new Set(seen)] });
          };
          requestAnimationFrame(tick);
        }));
        await ctx.close();
      }
    } finally { await b.close(); }
    for (const r of Object.values(out)) assert.ok(r.frames > 8 && r.states.every((s) => s.startsWith('open')), JSON.stringify(out));
    const bad = Object.entries(out).filter(([, r]) => r.changes > 0).map(([vp, r]) => `${vp}: ${r.changes} moves in ${r.frames} frames, ${r.states.join(' | ')}`);
    assert.deepEqual(bad, [], JSON.stringify(out));
  });
});
