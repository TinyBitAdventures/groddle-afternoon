#!/usr/bin/env node
/**
 * #906's browser check: a save write that never answers, on an iPhone-sized WebKit page, against
 * stubbed site routes (as tools/qa/alt-characters-check.mjs: no Groddle site, no database). Every
 * save PUT hangs from the start; the page must give each up at SAVE_WRITE_TIMEOUT_MS and send it
 * again (more than one PUT), the pack's cloud must go calm-gold first (slow) and the card must show
 * at about 30 s (stuck). Then the site answers again and the page comes back into view (pageshow):
 * a write lands and the card clears itself.
 *
 *   node tools/qa/save-hang-check.mjs [--port=8929] [--shots=<folder>] [--engine=webkit|chromium]
 *
 * One browser at a time (tools/qa/browser.mjs openBrowser takes the lock); about 50 s.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { startServer } from './serve.mjs';
import { openBrowser } from './browser.mjs';

const ROOT = join(import.meta.dirname, '..', '..');
const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const PORT = Number(arg('port', 8929));
const SHOTS = arg('shots', '');
const ENGINE = arg('engine', 'webkit');
/** --healthy: every save answers; from the page's first moment to 25 s in, the cloud never goes gold (the review of #906). */
const HEALTHY = process.argv.includes('--healthy');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const ADA = { id: 54, name: 'Ada', level: 12, lastPlayedAt: 1_762_900_000, retired: false, first: true };
const PAST_TUTORIAL = {
  kind: 'groddle-multiplayer',
  format: 1,
  entries: {
    playerState: JSON.stringify({ savedAt: 5, inventory: {}, player: { currants: 0, level: 2, xp: 150 }, systems: { quests: { active: {}, completed: [], story: {} }, features: { newxp: { status: 'done', stage: 'done' } } } }),
    location: JSON.stringify({ tsid: 'LIF12PMQ5121D68' }),
  },
};

/** The player's phone in #906: 430 x 873, Safari. */
const PHONE = {
  viewport: { width: 430, height: 873 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
};

let failures = 0;
const ok = (cond, what) => {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}`);
  if (!cond) failures += 1;
};

async function stubSite(ctx, state) {
  const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', headers: { 'X-WP-Nonce': 'abcdef0123' }, body: JSON.stringify(body) });
  await ctx.route('**/wp-admin/admin-ajax.php?action=heartbeat', (r) => json(r, 200, { success: false }));
  await ctx.route('**/wp-admin/admin-ajax.php?action=rest-nonce', (r) => r.fulfill({ status: 200, contentType: 'text/plain', body: 'abcdef0123' }));
  await ctx.route('**/wp-json/groddle/v1/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.replace(/^.*\/wp-json\/groddle\/v1\//, '');
    const method = req.method();
    if (path === 'me') return json(route, 200, { signedIn: true, player: { id: 54, name: 'Ada' }, account: { email: 'qa@example.com' }, backups: null, suspended: false });
    if (path === 'characters' && method === 'GET') return json(route, 200, { login: 54, current: 54, limit: 3, canCreate: false, nextCreateAt: 1_763_000_000, characters: [ADA] });
    if (/^characters\/\d+\/play$/.test(path)) return json(route, 200, { ok: true, nonce: '0123456789' });
    if (path.startsWith('save') && method === 'GET') return json(route, 200, { version: 1, updatedAt: '2026-12-02T09:00:00Z', data: PAST_TUTORIAL });
    if (path === 'save' && method === 'PUT') {
      state.puts.push({ at: Date.now(), hung: state.hang });
      // A write the site never answers (iOS suspended the tab mid-request): the route is left open.
      if (state.hang) return undefined;
      state.version += 1;
      return json(route, 200, { version: state.version, updatedAt: '2026-12-02T10:00:00Z' });
    }
    if (path === 'realtime' && method === 'POST') return json(route, 503, { code: 'groddle_realtime_off', message: 'Off.' });
    return json(route, 200, {});
  });
}

const look = (page) => page.evaluate(() => {
  const pill = document.getElementById('save-pill');
  const card = document.querySelector('[data-save-lag-card]');
  return {
    state: document.documentElement.dataset.saveState || '',
    lag: document.documentElement.dataset.saveLag || '',
    pill: pill?.dataset.state || '',
    tip: pill?.dataset.tip || '',
    card: Boolean(card && !card.hidden && card.getClientRects().length),
    cardText: card?.textContent || '',
    // The top bar's vitals and Menu stay in sight under the card.
    overBar: Boolean(card && !card.hidden) && [...document.querySelectorAll('.top-bar')].some((b) => {
      const r = b.getBoundingClientRect();
      const c = card.getBoundingClientRect();
      return r.width > 0 && r.left < c.right && c.left < r.right && r.top < c.bottom && c.top < r.bottom;
    }),
    cardBox: card ? (({ x, y, width, height }) => ({ x: Math.round(x), y: Math.round(y), w: Math.round(width), h: Math.round(height) }))(card.getBoundingClientRect()) : null,
  };
});

async function intoGame(page) {
  for (let i = 0; i < 120; i++) {
    const st = await page.evaluate(() => {
      const play = document.querySelector('[data-online-characters] button.online-character');
      if (play && !document.getElementById('online-gate')?.hidden) { play.click(); return 'card'; }
      const started = document.getElementById('overlay')?.classList.contains('hidden');
      const b = document.getElementById('start-btn');
      if (b && !started && !document.body.classList.contains('is-booting') && b.getClientRects().length) { b.click(); return 'start'; }
      return started && document.querySelector('#game-root canvas') && !document.body.classList.contains('is-booting') ? 'in' : 'wait';
    }).catch(() => 'wait');
    if (st === 'in') return true;
    await page.waitForTimeout(500);
  }
  return false;
}

const server = await startServer({ root: join(ROOT, 'public'), port: PORT });
const t0 = Date.now();
const { browser, close } = await openBrowser({ engine: ENGINE, label: 'save hang check (#906)' });
const tLock = Date.now();
try {
  const ctx = await browser.newContext(PHONE);
  await ctx.addInitScript(() => { try { localStorage.setItem('groddle.ui', 'modern'); localStorage.setItem('groddle-play-device', 'qa-game'); } catch {} });
  const state = { hang: !HEALTHY, puts: [], version: 1 };
  await stubSite(ctx, state);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e?.message || e)));
  if (HEALTHY) {
    // Every few hundred ms from the first moment: the pill and the lag as the page saw them.
    await ctx.addInitScript(() => {
      window.__lagSeen = [];
      const t0 = performance.now();
      const note = () => {
        const pill = document.getElementById('save-pill');
        const k = `${document.documentElement.dataset.saveLag || ''}/${pill?.dataset.state || ''}`;
        if (window.__lagSeen.at(-1)?.k !== k) window.__lagSeen.push({ k, s: Math.round((performance.now() - t0) / 100) / 10 });
      };
      setInterval(note, 200);
    });
    await page.goto(`http://127.0.0.1:${PORT}/play/online/`);
    ok(await intoGame(page), 'into the game (stubbed site, every save answers)');
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(1500);
    await page.keyboard.up('ArrowRight');
    await page.waitForTimeout(Math.max(0, 25_000 - (Date.now() - tLock)));
    const seen = await page.evaluate(() => window.__lagSeen);
    console.log('pill/lag from the page\'s first moment:', JSON.stringify(seen), `${state.puts.length} PUTs at ${state.puts.map((p) => ((p.at - tLock) / 1000).toFixed(1)).join(', ')} s`);
    ok(!seen.some((x) => /slow|stuck|offline/.test(x.k)), 'the cloud never went gold or red while the game set itself up');
    ok(state.puts.length >= 1, 'the save wrote');
    ok(errors.length === 0, `no page errors (${errors.slice(0, 3).join(' | ')})`);
    await ctx.close();
    throw Object.assign(new Error('done'), { done: true });
  }
  await page.goto(`http://127.0.0.1:${PORT}/play/online/`);
  ok(await intoGame(page), 'into the game (stubbed site, every save PUT hanging)');
  // A change to save: walk a little (the location autosave).
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(1200);
  await page.keyboard.up('ArrowRight');
  const seen = [];
  let firstPut = 0;
  let slowAt = 0;
  let stuckAt = 0;
  for (let i = 0; i < 50 && !stuckAt; i++) {
    const l = await look(page);
    if (!firstPut && state.puts.length) firstPut = state.puts[0].at;
    const key = `${l.state}/${l.lag}/${l.pill}/${l.card ? 'card' : '-'}`;
    if (seen.at(-1)?.key !== key) seen.push({ key, s: firstPut ? Math.round((Date.now() - firstPut) / 1000) : null });
    if (!slowAt && l.pill === 'slow') slowAt = Date.now();
    if (l.card) stuckAt = Date.now();
    else await page.waitForTimeout(1000);
  }
  console.log('timeline (s from the first hanging PUT):', JSON.stringify(seen));
  ok(state.puts.length >= 2, `a hanging write is given up and sent again (${state.puts.length} PUTs, ${state.puts.map((p) => Math.round((p.at - firstPut) / 1000)).join(', ')} s)`);
  ok(slowAt > 0 && (!stuckAt || slowAt <= stuckAt), `the cloud goes calm first (slow at ${slowAt ? Math.round((slowAt - firstPut) / 1000) : '-'} s)`);
  const stuck = await look(page);
  ok(Boolean(stuckAt), `the card shows (${stuckAt ? Math.round((stuckAt - firstPut) / 1000) : '-'} s): "${stuck.cardText}"`);
  ok(stuck.cardText === "Your game isn't saving right now. Keep this tab open; it'll keep trying.", 'the card says it plainly');
  ok(stuck.cardBox && stuck.cardBox.x >= 0 && stuck.cardBox.x + stuck.cardBox.w <= PHONE.viewport.width, `the card fits the 430 px phone (${JSON.stringify(stuck.cardBox)})`);
  ok(!stuck.overBar, 'the card sits under the top bar, not over it');
  ok(stuck.tip.includes('Offline') || stuck.pill === 'offline', `the cloud is red once stuck (${stuck.pill}: ${stuck.tip})`);
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'save-hang-card.png') });
  // The site answers again and the page is back in view: a write lands, the card clears itself.
  state.hang = false;
  // A write only just sent is left alone (SAVE_RESUME_STALE_MS 3 s): come back once the last one has hung a while.
  const lastPut = state.puts.at(-1)?.at || Date.now();
  await page.waitForTimeout(Math.max(0, lastPut + 3500 - Date.now()));
  const before = state.puts.length;
  await page.evaluate(() => window.dispatchEvent(new Event('pageshow')));
  let cleared = null;
  for (let i = 0; i < 20; i++) {
    const l = await look(page);
    if (!l.card && l.state === 'saved') { cleared = l; break; }
    await page.waitForTimeout(250);
  }
  ok(Boolean(cleared), `back in view: a write lands at once and the card clears (${state.puts.length - before} PUT, ${JSON.stringify(cleared || await look(page))})`);
  ok(cleared?.lag === 'ok' && cleared?.pill === 'saved', 'the cloud is saved again');
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'save-hang-cleared.png') });
  ok(errors.length === 0, `no page errors (${errors.slice(0, 3).join(' | ')})`);
  await ctx.close();
} catch (err) {
  if (!err?.done) throw err;
} finally {
  await close();
  server.close();
  console.log(`browser lock held ${Math.round((Date.now() - tLock) / 1000)} s (${Math.round((Date.now() - t0) / 1000)} s in all)`);
}
console.log(failures ? `${failures} FAILED` : 'all ok');
process.exit(failures ? 1 : 0);
