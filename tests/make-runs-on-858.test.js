/**
 * Report #858 (desktop 1440x727, live v0.87.0, at home): "Opening the feat menu stops any current crafting.
 * This also occurs with things like achievements/badges."
 *
 * Cause: closeMakePanel (game.js) cancelled the job under way (cancelMakeCraft), and every window that takes
 * Make's place closes it: the panel shell keeps one side sheet open (js/ui/panel-shell.js onShown closes the
 * other sheet), so Feats, Badges, Skills, Quests, Buffs, the vendor, the Projects and radio sheets all shut
 * Make; Look (openAvatarPanel), shrines, gardens, travel, Esc and N did it directly. A browser probe at
 * 1440x727 on 5d1c79fcb10: Feats, Badges, Skills, Quests, Buffs and Look cancelled; the Map, Encyclopedia,
 * Upgrades, Mail, Home and the player card did not (they are centred windows, never side sheets).
 * Now shutting Make only hides it: the job runs on, finishes with its toast and Activity line, and Make
 * opens on it again (or on the result it finished with). Only the job's own Cancel stops it.
 *
 * Glitch: a known recipe was a server timer on the player (players/inc_making.js 486-493, finishMakingKnown)
 * that no client window cancelled, and MakingDialog.as end() 191-196 refused to close while the tool
 * worked ("Let it finish!").
 * Run: node --test tests/make-runs-on-858.test.js
 */
import { after as afterAll, before as beforeAll, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const game = readFileSync(join(root, 'public/game.js'), 'utf8');
const fnSrc = (name) => {
  const at = game.indexOf(`function ${name}(`);
  return at < 0 ? '' : game.slice(at, game.indexOf('\n}\n', at) + 2);
};

describe('#858: shutting Make never stops the job under way', () => {
  it('closeMakePanel only hides the window while a job or a Test Tube try runs (fails before)', () => {
    const close = fnSrc('closeMakePanel');
    assert.doesNotMatch(close, /cancelMakeCraft/);
    assert.match(close, /if \(makingNow\(\)\) \{\s*if \(panel\) panel\.hidden = true;\s*return;\s*\}/);
  });
  it('only the job\'s own Cancel button cancels it', () => {
    const calls = game.match(/cancelMakeCraft\(/g) || [];
    // The definition and the Cancel button's click.
    assert.equal(calls.length, 2);
    assert.match(game, /querySelector\('\[data-make-cancel\]'\)\?\.addEventListener\('click', \(\) => cancelMakeCraft\(\)\)/);
  });
  it('Make opens again on the job, or on the result it finished with while shut', () => {
    const open = fnSrc('openMakePanel');
    assert.match(open, /if \(!station && \(makingNow\(\) \|\| \(makeResultWhileShut && !tool\)\)\) \{/);
    assert.match(fnSrc('finishMakeCraft'), /const shut = !isMakeOpen\(\);[\s\S]{0,160}makeResultWhileShut = shut;/);
  });
});

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('in Chrome at 1440x727: start a make, open Feats, Badges, Skills and Quests, the items arrive', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  let chrome = null;
  let server = null;
  beforeAll(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'make-runs-on-858 test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: join(root, 'public') });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  afterAll(async () => {
    await chrome?.close();
    await server?.stop();
  });

  for (const ui of ['modern', 'classic']) {
    it(`${ui}: the job runs on behind the other windows and its result waits in Make`, { timeout: 120_000 }, async () => {
      const base = `http://127.0.0.1:${server.address().port}`;
      const ctx = await chrome.browser.newContext({ viewport: { width: 1440, height: 727 } });
      const tab = await ctx.newPage();
      tab.setDefaultTimeout(8000);
      const errors = [];
      tab.on('pageerror', (e) => errors.push(e.message));
      await tab.goto(`${base}/play/?autostart=1&questoffer=off&hstip=0&resetgame=1&ui=${ui}`);
      await tab.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden') && window.groddlePack?.grant, null, { timeout: 60_000 });
      assert.equal(await tab.evaluate(() => document.documentElement.dataset.ui), ui);
      const counts = () => tab.evaluate(() => window.groddlePack.counts());
      await tab.evaluate(() => {
        window.groddlePack.grant('sparkly', 4);
        window.groddlePack.grant('bag_elemental_pouch', 1);
        for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === 'Got it' && b.offsetParent) b.click();
      });
      const red = (await counts()).element_red || 0;

      // Make: Crush Sparkly, all four (1.2 s each).
      await tab.evaluate(() => document.getElementById('make-btn').click());
      await tab.fill('#make-search', 'Crush Sparkly');
      await tab.evaluate(() => document.querySelector('#make-list [data-make-recipe="crush_sparkly"]').click());
      await tab.evaluate(() => document.querySelector('#make-panel [data-mq="max"]').click());
      await tab.evaluate(() => document.querySelector('#make-panel [data-make-go]').click());
      await tab.waitForSelector('#make-progress:not([hidden]) [data-make-cancel]');

      // The windows from the report, then two more side sheets, one after another as the job runs.
      for (const id of ['feat-btn', 'achieve-btn', 'skills-btn', 'quest-btn']) {
        await tab.evaluate((i) => document.getElementById(i).click(), id);
        await tab.waitForTimeout(250);
        const state = await tab.evaluate(() => ({
          make: document.getElementById('make-panel').hidden,
          running: Boolean(document.querySelector('#make-progress [data-make-cancel]')),
        }));
        assert.equal(state.make, true, `${id} took Make's place`);
        if ((await counts()).sparkly) assert.equal(state.running, true, `the job still runs behind ${id}`);
      }

      // Every unit is made and arrives in the pack.
      await tab.waitForFunction(() => !window.groddlePack.counts().sparkly, null, { timeout: 30_000 });
      await tab.waitForFunction((r) => (window.groddlePack.counts().element_red || 0) >= r + 20, red, { timeout: 10_000 });
      assert.equal((await counts()).element_red - red, 20, 'four crushes of five red each');
      const activity = await tab.evaluate(() => document.body.innerText);
      assert.doesNotMatch(activity, /Making cancelled/);

      // Make opens on the finished result.
      await tab.evaluate(() => document.getElementById('make-btn').click());
      await tab.waitForSelector('#make-panel:not([hidden]) #make-result:not([hidden]) [data-mr-more]');
      assert.deepEqual(errors, []);
      await ctx.close();
    });
  }
});
