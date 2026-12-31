#!/usr/bin/env node
/**
 * Runs the races from beginning to end in the real online game, on this computer's own multiplayer (groddle.localhost).
 *
 *   node tools/qa/race-through.mjs --out=<folder> [--only=canyon_run,time_warp] [--lose=lava_leap] [--pace=0.4]
 *
 * A throwaway player (zz-smoke-…@groddle.localhost, removed at the end by smoke-cleanup.mjs) stands on Cranbury Coppice,
 * buys each ticket from the Race Ticket Dispenser there, challenges the street, and Race Buddy (race-buddy.mjs) accepts.
 * The page then runs the course by its keys along the course's own route: arrows held, Space to jump, Up on a rock face.
 * It writes the banner, the ready card, the countdown, the course, the winner's splash and the street again as pictures,
 * and checks who won, the 100 currants, the ticket gone, the place it brings you back to and that no page error came up.
 * The Great Hog Haul and Game of Crowns are played too: the way between sacks, Piggies and the pen comes from js/nav-graph.js,
 * and two more buddies make up the crowns' four.
 * --lose names the courses where Race Buddy runs fast and the player waits, so the loser's splash is seen too.
 *
 * The game's files come from this checkout. Never the live site: the address is written here and nowhere else.
 */
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { openBrowser } from './browser.mjs';
import { runCleanup, throwawayPattern } from './smoke-cleanup.mjs';
import { RACES } from '../../public/js/races.js?v=060fe935';

const arg = (n, d) => { const a = process.argv.find((x) => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
const SITE = 'https://groddle.localhost';
const WP = join(homedir(), 'Cove', 'Sites', 'groddle.localhost', 'public');
const ROOT = resolve(import.meta.dirname, '../..');
const GAME = join(ROOT, 'public');
const OUT = resolve(arg('out', '/tmp/race-through'));
const COURSES = arg('only', [...Object.keys(RACES), 'hogtie_piggy', 'it_game'].join(',')).split(',').filter(Boolean);
const LOSE = new Set(arg('lose', '').split(',').filter(Boolean));
const PACE = arg('pace', '0.4');
const STREET = { tsid: 'GLI2HHRC84F1TJ6', name: 'Cranbury Coppice' };
const STAMP = String(Date.now() % 1000000).padStart(6, '0');
const PAT = throwawayPattern('local', STAMP);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const q = (sql) => execFileSync('wp', ['db', 'query', '--skip-column-names'], { cwd: WP, input: sql, encoding: 'utf8', timeout: 120000 }).trim();
const T0 = Date.now();
const say = (...a) => console.log(((Date.now() - T0) / 1000).toFixed(1).padStart(6), ...a);
mkdirSync(OUT, { recursive: true });

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const HOOK = 'app.stage.addChild(world);';

/** The game's paths come from this checkout, the site's own (wp-*, console) from the site. */
async function routeGame(ctx) {
  const top = new Set(readdirSync(GAME).filter((n) => !/^(wp-|minn$|index\.php$|console$|wp-json$)/.test(n)));
  await ctx.route((url) => url.origin === SITE && top.has(decodeURIComponent(url.pathname.split('/')[1] || '')), async (route) => {
    let file = resolve(join(GAME, decodeURIComponent(new URL(route.request().url()).pathname)));
    if (!file.startsWith(GAME)) return route.fulfill({ status: 403, body: '' });
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) return route.fulfill({ status: 404, body: 'not found' });
    let body = readFileSync(file);
    if (file === join(GAME, 'game.js')) {
      const code = String(body);
      if (!code.includes(HOOK)) throw new Error('game.js no longer adds the world where this looks');
      body = code.replace(HOOK, `${HOOK} window.__race = { app, world, get player() { return player; }, get climb() { return climb; }, get platforms() { return streetPlatforms; }, get walls() { return streetWalls; }, enter: (t) => enterStreet(t) };`);
    }
    return route.fulfill({ status: 200, body, headers: { 'content-type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' } });
  });
}

/** In the page: runs `route` by the keys. window.__pilot = { state, log, stop } */
function pilot({ nodes, gravity, leg = false }) {
  const G = window.__race;
  const held = new Set();
  const key = (k, down) => {
    if (down === held.has(k)) return;
    if (down) held.add(k); else held.delete(k);
    window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { key: k === 'Space' ? ' ' : k, code: k, bubbles: true }));
  };
  const free = () => { for (const k of [...held]) key(k, false); };
  const g = (1190 / 3600) * gravity;
  const out = { state: 'running', log: [], falls: 0, i: 1, frames: 0 };
  window.__pilot = out;
  let i = 1; let since = performance.now(); let best = Infinity; let mode = 'go'; let ladder = false; let upAt = 0; let jumpAt = 0; let lastY = G.player.y;
  const note = (t) => out.log.length < 12 && out.log.push(`${t} at ${Math.round(G.player.x)},${Math.round(G.player.y)} (stop ${i} ${nodes[i]?.mode} ${nodes[i]?.x},${nodes[i]?.y})`);
  const next = (n = i + 1) => { i = n; out.i = i; best = Infinity; since = performance.now(); mode = 'go'; };
  /** After a fall: the furthest stop on this ground, or the nearest one. */
  const replan = (why) => {
    note(why); out.falls += 1; free(); ladder = false;
    if (leg) { out.state = 'again'; return; } // a leg of a wider hunt: the way is worked out afresh from here
    const p = G.player;
    const near = nodes.map((n, k) => ({ k, dx: Math.abs(n.x - p.x), dy: Math.abs(n.y - p.y) })).filter((n) => n.k < nodes.length - 1);
    const here = near.filter((n) => n.dy < 60 && n.dx < 700 && n.k <= i + 1).sort((a, b) => a.dx - b.dx)[0] || near.sort((a, b) => a.dx + a.dy * 2 - (b.dx + b.dy * 2))[0];
    next(Math.max(1, here.k)); mode = 'back';
  };
  /** Where the way between two stops is at x: stairs and slopes rise a long way from one to the next. */
  const lineY = (a, b, x) => { const w = b.x - a.x; const t = Math.abs(w) < 1 ? 1 : Math.max(0, Math.min(1, (x - a.x) / w)); return a.y + (b.y - a.y) * t; };
  const tick = () => {
    if (out.state !== 'running') { free(); return; }
    const p = G.player; const now = performance.now(); out.frames += 1;
    const said = document.querySelector('#game-root canvas').dataset;
    const status = leg ? (/running/.test(`${said.hogMpStatus}${said.crownsMp}`) ? 'running' : 'lost') : said.raceStatus;
    if (status !== 'running') { if (/won|lost|forfeit/.test(status)) { out.state = status; free(); return; } requestAnimationFrame(tick); return; }
    if (Math.hypot(p.x - (out.px ?? p.x), p.y - (out.py ?? p.y)) > 500) { note('sent back'); replan('after it'); }
    out.px = p.x; out.py = p.y;
    const to = nodes[i];
    if (!to) { out.state = 'end of the route'; free(); return; }
    if (leg && i === nodes.length - 1 && Math.abs(to.x - p.x) < 24 && Math.abs(to.y - p.y) < 40) { out.state = 'there'; free(); return; }
    const gap = to.x - p.x; const d = Math.hypot(gap, to.y - p.y);
    if (d < best - 8) { best = d; since = now; }
    if (now - since > 5000) { replan('stuck'); requestAnimationFrame(tick); return; }
    const climbing = G.climb.active;
    const dir = (s, dead = 0) => { key('ArrowRight', s > dead); key('ArrowLeft', s < -dead); };
    if (mode === 'back') { // walk to the stop, jump at anything in the way
      dir(gap, 14);
      if (p.onGround && Math.abs(gap) < 24 && Math.abs(p.y - to.y) < 60) next(i + 1);
      else if (p.onGround && Math.abs(p.vx) < 0.4 && now - jumpAt > 900 && now - since > 500) { key('Space', true); jumpAt = now; } else if (now - jumpAt > 200) key('Space', false);
    } else if (to.mode === 'climb' && climbing && to.y > p.y + 8) {
      dir(0); key('ArrowUp', false); key('ArrowDown', true);
      if (nodes[i + 1]?.mode !== 'climb' && to.y - p.y < 16) { key('ArrowDown', false); ladder = true; next(); }
    } else if (to.mode === 'climb' && !climbing && to.y > p.y + 24 && Math.abs(gap) <= 10) { // on at a ladder's top
      dir(0); key('ArrowDown', true);
    } else if (to.mode === 'climb') {
      key('ArrowDown', false);
      if (!climbing && Math.abs(gap) > 10) { dir(gap, 6); key('ArrowUp', false); } else if (climbing || p.y > to.y + 6) {
        dir(0); if (!climbing && now - upAt > 250) { key('ArrowUp', false); upAt = now; } else key('ArrowUp', true);
      }
      if (p.y <= to.y + 8 && to.y - p.y < 24) { key('ArrowUp', false); ladder = climbing; next(); }
    } else {
      const way = Math.sign(gap) || 1;
      if (to.mode === 'jump' && mode === 'go') {
        if (p.onGround || climbing || ladder) { dir(to.x - nodes[i - 1].x); key('Space', false); mode = 'press'; } else dir(gap, 10);
      } else if (mode === 'press') { dir(to.x - p.x); key('Space', true); jumpAt = now; mode = 'air'; ladder = false; key('ArrowUp', false); } else if (!p.onGround && !climbing) {
        if (now - jumpAt > 180) key('Space', false);
        const frames = Math.max(1, (-p.vy + Math.sqrt(Math.max(0, p.vy * p.vy + 2 * g * Math.max(0, to.y - p.y)))) / g);
        const off = gap / frames - p.vx; dir(off, 0.3);
      } else {
        key('Space', false);
        if (mode === 'air' && now - jumpAt > 250 && Math.abs(p.y - to.y) > 45) { replan('fell short'); requestAnimationFrame(tick); return; }
        dir(gap, 4);
        const last = i === nodes.length - 1;
        if (!last && Math.abs(p.y - to.y) < 60 && (gap * (to.x - nodes[i - 1].x || 1) <= 0 || Math.abs(gap) < 7)) next();
        else if (!last && to.mode !== 'jump' && p.y - lineY(nodes[i - 1], to, p.x) > 140) { replan('off the way'); requestAnimationFrame(tick); return; }
        void way;
      }
    }
    lastY = p.y;
    requestAnimationFrame(tick);
  };
  // The first stop on this racer's own ground.
  const p = G.player;
  if (Math.hypot(nodes[0].x - p.x, nodes[0].y - p.y) > 60) { const k = nodes.findIndex((n, j) => j && Math.abs(n.y - p.y) < 40 && n.x > p.x); if (k > 0) { i = k; out.i = k; } }
  void lastY;
  requestAnimationFrame(tick);
}

/** In the page: Grab 'Em Good. Nearest quoin first, by walking, jumping and the branches; it only has to take some. */
function grabber() {
  const G = window.__race; const held = new Set();
  const key = (k, down) => { if (down === held.has(k)) return; if (down) held.add(k); else held.delete(k); window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { key: k === 'Space' ? ' ' : k, code: k, bubbles: true })); };
  const out = { state: 'running', log: [], falls: 0, frames: 0 }; window.__pilot = out;
  let way = 1; let jumpAt = 0; let x0 = G.player.x; let t0 = performance.now();
  const tick = () => {
    const status = document.querySelector('#game-root canvas').dataset.raceStatus; out.frames += 1;
    if (/won|lost|forfeit/.test(status)) { out.state = status; for (const k of [...held]) key(k, false); return; }
    if (status === 'running') {
      const now = performance.now(); const p = G.player;
      if (now - t0 > 2600) { if (Math.abs(p.x - x0) < 60 || Math.random() < 0.3) way = -way; x0 = p.x; t0 = now; }
      key('ArrowRight', way > 0); key('ArrowLeft', way < 0);
      if (p.onGround && now - jumpAt > 420) { key('Space', true); jumpAt = now; } else if (now - jumpAt > 200) key('Space', false);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/** In the page: the way from the player's feet to a spot on this street, by js/nav-graph.js, as the pilot's stops. */
async function wayTo({ x, y, spots = null }) {
  const { buildNavGraph, nearestNavNode, findNavPathToward } = await import('/js/nav-graph.js').catch(() => import('/game/js/nav-graph.js'));
  const G = window.__race; const walls = (G.walls || []).map((w) => ({ id: w.id, x: w.x, yTop: w.yTop ?? w.y1 ?? w.y, yBot: w.yBot ?? w.y2 ?? w.y + w.h }));
  if (!window.__nav) { // both arenas ignore the jump cards (imagination.js NO_UPGRADE_PHYSICS_STREETS)
    const nav = buildNavGraph(G.platforms, walls, { jumpScale: 0.9 });
    // A line's end is often not the ledge's: no fall where another line carries on at the same height, or lies between.
    const yOf = (q, at) => q.y1 + ((at - q.x1) / ((q.x2 - q.x1) || 1)) * (q.y2 - q.y1);
    const floorOver = (at, top, low) => G.platforms.some((q) => at >= Math.min(q.x1, q.x2) && at <= Math.max(q.x1, q.x2) && yOf(q, at) > top && yOf(q, at) < low);
    nav.edges = nav.edges.map((out, i) => out.filter((e) => { const a = nav.nodes[i]; const b = nav.nodes[e.to]; return e.mode === 'climb' || b.y - a.y < 30 || !floorOver(b.x, a.y - 40, b.y - 20); }));
    // A ladder's ends meet ledges up to a step away: on at the top to go down, off at the foot.
    const rungs = nav.nodes.filter((n) => n.wall);
    for (const r of rungs) for (const n of nav.nodes) {
      if (n.wall || Math.abs(n.x - r.x) > 130 || Math.abs(n.y - r.y) > 40 || nav.edges[n.id].some((e) => e.to === r.id)) continue;
      nav.edges[n.id].push({ to: r.id, mode: 'climb', cost: 30 }); nav.edges[r.id].push({ to: n.id, mode: 'climb', cost: 30 });
    }
    window.__nav = nav;
  }
  const from = nearestNavNode(window.__nav, G.player.x, G.player.y);
  // Of several spots, the one with the shortest way that gets there.
  if (spots) return spots.map((q) => { const w = findNavPathToward(window.__nav, from, q[0], q[1]); const e = w.at(-1); return { q, n: w.length + (e && Math.hypot(e.x - q[0], e.y - q[1]) < 90 ? 0 : 1000) }; }).sort((a, b) => a.n - b.n).map((r) => r.q);
  const path = findNavPathToward(window.__nav, from, x, y).map((n) => ({ ...n, mode: n.mode === 'drop' ? 'fall' : n.mode }));
  if (!path.length) return [{ x: G.player.x, y: G.player.y, mode: 'start' }, { x, y: G.player.y, mode: 'walk' }];
  const end = path.at(-1);
  if (Math.abs(end.x - x) > 12 && Math.abs(end.y - y) < 60) path.push({ x, y: end.y, mode: 'walk' });
  return path;
}

const EXTRA = {
  hogtie_piggy: { ticket: 'race_ticket_hogtie_piggy', status: 'hogMpStatus', ready: '#hog-mp-ready', start: '[data-hog-mp-ready-btn]', count: '#hog-mp-countdown' },
  it_game: { ticket: 'race_ticket_it_game', status: 'crownsMp', ready: '#crowns-ready', start: '[data-crowns-ready]', count: '#crowns-countdown' },
};
const MIN_ID = Number(q('SELECT COALESCE(MAX(ID), 0) FROM wp_users'));
const results = [];
let session; let buddy; let id = 0; const more = [];
/** A buddy of the test's own: the usual Race Buddy may be out with somebody playing here, and one account can't be in twice. */
let buddyId = 0;
const startBuddy = (pace) => {
  buddy?.kill();
  buddy = spawn(process.execPath, [join(ROOT, 'tools/qa/race-buddy.mjs'), `--id=${buddyId}`, `--follow=${id}`, `--pace=${pace}`], { stdio: ['ignore', 'pipe', 'inherit'] });
  buddy.stdout.on('data', (d) => String(d).trim().split('\n').forEach((l) => say('  buddy:', l)));
};
try {
  session = await openBrowser({ online: true, label: 'race-through', waitMs: 1800000 });
  const ctx = await session.browser.newContext({ viewport: { width: 1280, height: 800 }, ignoreHTTPSErrors: true });
  try { await ctx.grantPermissions(['local-network-access'], { origin: SITE }); } catch { /* older Chrome */ }
  await routeGame(ctx);
  const up = await ctx.request.post(`${SITE}/wp-json/groddle/v1/players`, { data: { email: PAT.email('a'), password: `zz-smoke-${randomBytes(9).toString('hex')}`, name: `Zz Racer ${STAMP}` }, timeout: 120000 });
  if (up.status() !== 201) throw new Error(`sign-up: ${up.status()} ${(await up.text()).slice(0, 200)}`);
  id = Number((await up.json()).player.id);
  if (!(id > MIN_ID)) throw new Error(`unexpected id ${id}`);
  const mate = await (await session.browser.newContext({ ignoreHTTPSErrors: true })).request.post(`${SITE}/wp-json/groddle/v1/players`, { data: { email: PAT.email('d'), password: `zz-smoke-${randomBytes(9).toString('hex')}`, name: `Zz Mate ${STAMP}` }, timeout: 120000 });
  buddyId = Number((await mate.json()).player?.id); if (!(buddyId > MIN_ID)) throw new Error(`the buddy's sign-up: ${mate.status()}`);
  const nonce = (await (await ctx.request.get(`${SITE}/wp-admin/admin-ajax.php?action=rest-nonce`)).text()).trim();
  const player = { currants: 900, level: 2, xp: 150 };
  const playerState = { savedAt: 5, inventory: {}, player, systems: { quests: { active: {}, completed: [], story: {} }, features: { newxp: { status: 'done', stage: 'done' } } } };
  const save = { kind: 'groddle-multiplayer', format: 1, entries: { playerState: JSON.stringify(playerState), location: JSON.stringify({ tsid: STREET.tsid }) } };
  for (let i = 0; i < 4; i += 1) {
    const cur = await (await ctx.request.get(`${SITE}/wp-json/groddle/v1/save`, { headers: { 'X-WP-Nonce': nonce } })).json().catch(() => ({}));
    const r = await ctx.request.put(`${SITE}/wp-json/groddle/v1/save`, { headers: { 'X-WP-Nonce': nonce }, data: { version: cur.version || 0, data: cur.data?.build ? { ...save, build: cur.data.build } : save } });
    if (r.status() === 200) { say('seeded', q(`SELECT currants,seeded FROM wp_groddle_ledger WHERE user_id=${id}`)); break; }
    say('seed', r.status(), (await r.text()).slice(0, 200)); await wait(1200);
  }
  // The ledger's own row (made by the first save) gets the currants the save shows.
  q(`UPDATE wp_groddle_ledger SET currants=900 WHERE user_id=${id}`);
  const page = await ctx.newPage();
  // The haul's and the crowns' own messages: who holds what comes from the server, as the page hears it.
  const heard = { match: null, gone: { bait: new Set(), pig: new Set() }, carry: '', it: 0, end: null };
  page.on('websocket', (ws) => ws.on('framereceived', ({ payload }) => {
    let m; try { m = JSON.parse(String(payload)); } catch { return; }
    if ((m.t === 'race_match' && m.kind === 'pigs') || m.t === 'crown_match') Object.assign(heard, { match: m, gone: { bait: new Set(), pig: new Set() }, carry: '', end: null });
    if (m.t === 'race_hog') { heard.gone[m.what]?.add(m.i); if (m.id === id) heard.carry = m.what === 'pen' ? '' : m.what; }
    if (m.t === 'race_hog_refused' && m.why === 'gone') heard.gone[m.what]?.add(m.i);
    if (m.it != null) heard.it = m.it;
    if (m.t === 'race_end' || m.t === 'crown_end') heard.end = m;
  }));
  const errors = [];
  page.on('pageerror', (e) => { errors.push(e.message.slice(0, 300)); say('PAGE ERROR', e.message.slice(0, 300)); });
  page.on('response', async (r) => { if (/groddle\/v1\/save/.test(r.url()) && r.status() >= 400) say('SAVE', r.request().method(), r.status(), (await r.text().catch(() => '')).slice(0, 260)); });
  page.on('dialog', (d) => { say('dialog', d.message()); d.accept(); });
  const data = () => page.evaluate(() => ({ ...(document.querySelector('#game-root canvas')?.dataset || {}) }));
  const shot = async (name) => { await page.screenshot({ path: join(OUT, `${name}.png`) }); };
  const until = async (what, fn, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await page.evaluate(fn).catch(() => null); if (v) return v; await wait(120); } throw new Error(`waited ${ms / 1000} s for ${what}`); };
  await page.goto(`${SITE}/play/online/`, { waitUntil: 'load', timeout: 90000 });
  await until('the street', () => {
    if (document.querySelector('#game-root canvas')?.dataset.realtimeState === 'online' && window.__race?.player) return true;
    const c = document.querySelector('[data-online-continue]'); if (c?.getClientRects().length && !c.dataset.qa) { c.dataset.qa = 1; c.click(); }
    const b = document.getElementById('start-btn'); if (b && !b.hidden && b.getClientRects().length) b.click();
    return false;
  }, 150000);
  say('on the street, player', id);
  const clear = async () => { for (let i = 0; i < 12; i += 1) { const did = await page.evaluate(() => { for (const s of ['#quest-dialogue-cancel', '#quest-dialogue-close', '#quest-dialogue-next', '[data-award-close]', '[data-award-next]', '[data-nd-ok]', '#award-screen button', '.award-screen button']) { const e = document.querySelector(s); if (e && !e.hidden && e.getClientRects().length) { e.click(); return s; } } return null; }); if (!did) break; await wait(500); } };
  await wait(2000); await clear();
  await page.evaluate((t) => window.__race.enter(t), STREET.tsid); await wait(5000); await clear();
  startBuddy(PACE);
  await until('Race Buddy', () => Number(document.querySelector('#game-root canvas').dataset.realtimeHere || 0) >= 1, 30000).catch((e) => say(e.message));
  /** One leg: works out the way, runs it by the keys, and again from wherever a slip left it. */
  const go = async (x, y, still = () => true) => {
    for (let n = 0; n < 8 && still(); n += 1) {
      await page.evaluate(pilot, { nodes: await page.evaluate(wayTo, { x, y }), gravity: 1, leg: true });
      for (;;) { const st = await page.evaluate(() => window.__pilot.state); if (st === 'there') return true; if (st !== 'running' || !still()) break; await wait(80); }
      await page.evaluate(() => { if (window.__pilot.state === 'running') window.__pilot.state = 'stopped'; }); await wait(60);
    }
    return false;
  };
  async function playExtra(course, extra, row) {
    const seen = (sel) => page.waitForSelector(sel, { state: 'visible', timeout: 60000 });
    await wait(1500); await shot(`${course}-1-banner`);
    await seen(extra.ready); await wait(1500); await shot(`${course}-2-ready`);
    await page.evaluate(() => { window.__nav = null; });
    await clear(); await page.click(extra.start);
    await seen(extra.count); await wait(7500); await shot(`${course}-3-countdown`);
    await page.waitForFunction((k) => /running/.test(document.querySelector('#game-root canvas').dataset[k]), extra.status, { timeout: 30000 });
    const t = Date.now(); let k = 0; let shots = 0; const legs = [];
    const snap = setInterval(() => { if (shots++ < 14) shot(`${course}-4-run-${String(shots).padStart(2, '0')}`).catch(() => {}); }, 7000);
    try {
      while (!heard.end && Date.now() - t < 420000 && k++ < 400) {
        const p = await page.evaluate(() => ({ x: window.__race.player.x, y: window.__race.player.y }));
        const m = heard.match;
        if (course === 'hogtie_piggy') {
          const what = heard.carry === 'pig' ? 'pen' : heard.carry === 'bait' ? 'pig' : 'bait';
          const spots = what === 'pen' ? [[...m.pen, -1]] : m[`${what}s`].map(([x, y], i) => [x, y, i]).filter(([, , i]) => !heard.gone[what].has(i));
          const [x, y] = (await page.evaluate(wayTo, { spots }))[(legs.at(-1)?.miss || 0) % spots.length];
          const had = heard.carry;
          const there = await go(x, y, () => !heard.end && heard.carry === had);
          for (let w = 0; w < 10 && heard.carry === had && !heard.end; w += 1) await wait(120);
          legs.push({ what, x, y, there, got: heard.carry !== had, from: `${Math.round(p.x)},${Math.round(p.y)}`, log: await page.evaluate(() => window.__pilot.log.slice(-2)), miss: heard.carry !== had ? 0 : (legs.at(-1)?.miss || 0) + 1 });
        } else {
          // Down from the start past the play line, then stand and hold it; the others come to be rid of the crown.
          if (p.y < m.playLine + 60) { const [x, y] = m.locks[1]; await go(x, y, () => !heard.end); legs.push({ x, y }); } else await wait(400);
        }
      }
    } finally { clearInterval(snap); }
    Object.assign(row, { got: heard.end ? (heard.end.winner?.id === id ? 'won' : `lost to ${heard.end.winner?.name || heard.end.why}`) : 'no end', seconds: Math.round((Date.now() - t) / 1000), legs, scores: heard.end?.scores });
    if (row.got !== 'won') row.problems.push(`ended ${row.got}`);
    await wait(3200); await shot(`${course}-5-end`);
    const left = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((e) => /^leave the game$/i.test(e.textContent.trim()) && e.getClientRects().length); b?.click(); return Boolean(b); });
    if (!left) row.problems.push('no way to leave');
    await wait(7000); await clear(); await shot(`${course}-6-back`);
    row.back = await page.evaluate(() => `${document.querySelector('#game-root canvas').dataset.streetTsid || ''} ${Math.round(window.__race.player.x)},${Math.round(window.__race.player.y)}`);
    row.ledger = q(`SELECT currants FROM wp_groddle_ledger WHERE user_id=${id}`); row.tickets = q(`SELECT COALESCE(SUM(count),0) FROM wp_groddle_ledger_items WHERE user_id=${id} AND class_tsid='${extra.ticket}'`);
  }
  for (const course of COURSES) {
    const extra = EXTRA[course]; const race = RACES[course] || extra; const lose = LOSE.has(course); const n0 = errors.length; const row = { course, want: lose ? 'lost' : 'won', problems: [] };
    results.push(row);
    try {
      if (lose) { startBuddy(1.4); await wait(6000); }
      if (course === 'it_game') { // four players: two more buddies, each a throwaway of its own
        for (const [n, look] of [[2, 3], [3, 5]]) {
          const r = await (await session.browser.newContext({ ignoreHTTPSErrors: true })).request.post(`${SITE}/wp-json/groddle/v1/players`, { data: { email: PAT.email('abc'[n - 1]), password: `zz-smoke-${randomBytes(9).toString('hex')}`, name: `Zz Buddy ${n} ${STAMP}` }, timeout: 120000 });
          const bid = Number((await r.json()).player?.id); if (!(bid > MIN_ID)) throw new Error(`buddy ${n}: ${r.status()}`);
          more.push(spawn(process.execPath, [join(ROOT, 'tools/qa/race-buddy.mjs'), `--id=${bid}`, `--name=Race Buddy ${n}`, `--look=${look}`, `--follow=${id}`, `--pace=${PACE}`], { stdio: 'ignore' }));
        }
        await wait(7000);
      }
      await clear();
      const before = await page.evaluate(() => ({ x: Math.round(window.__race.player.x), y: Math.round(window.__race.player.y), currants: document.querySelector('#game-root canvas').dataset.currants }));
      // To the dispenser, and its own click: the sprite's middle on the screen.
      const at = await page.evaluate(() => {
        const find = (n) => { const u = String(n.texture?.source?.label || n.texture?.label || ''); if (/race_ticket_dispenser/.test(u)) return n; for (const c of n.children || []) { const r = find(c); if (r) return r; } return null; };
        const s = find(window.__race.world); if (!s) return null;
        const p = s.getGlobalPosition(); const w = window.__race.world.toLocal(p); Object.assign(window.__race.player, { x: w.x - 60, vx: 0 }); return { x: w.x, y: w.y };
      });
      if (!at) throw new Error('no dispenser on the street');
      await wait(1200);
      const pt = await page.evaluate(() => {
        const find = (n) => { const u = String(n.texture?.source?.label || n.texture?.label || ''); if (/race_ticket_dispenser/.test(u)) return n; for (const c of n.children || []) { const r = find(c); if (r) return r; } return null; };
        const b = find(window.__race.world).getBounds(); const c = document.querySelector('#game-root canvas').getBoundingClientRect(); const s = c.width / window.__race.app.screen.width; return [c.left + (b.x + b.width / 2) * s, c.top + (b.y + b.height / 2) * s];
      });
      await page.mouse.click(...pt); await wait(700);
      if (course === COURSES[0]) await shot('0-dispenser');
      await page.evaluate(() => { const r = [...document.querySelectorAll('.vm-row')].find((e) => /purchase|buy/i.test(e.innerText)); r?.click(); });
      await until('the store', () => document.querySelector('#game-root canvas').dataset.raceStore === 'open', 6000);
      if (course === COURSES[0]) await shot('0-store');
      await clear(); // a badge from the last race comes up over the store
      await page.click(`[data-race-buy="${race.ticket}"]`); await wait(1800); // the ledger hears of it
      await page.click(`[data-race-activate="${race.ticket}"]`);
      if (extra) { await playExtra(course, extra, row); row.problems.push(...errors.slice(n0)); say(JSON.stringify(row)); await wait(3500); continue; }
      await until('the banner', () => { const b = document.getElementById('race-start-banner'); return b && !b.hidden && b.textContent; }, 20000).then((t) => { row.banner = t; });
      await shot(`${course}-1-banner`);
      await until('the ready card', () => { const b = document.getElementById('race-ready'); return b && !b.hidden; }, 25000);
      await wait(1500); await shot(`${course}-2-ready`);
      await clear();
      await page.click('[data-race-ready-btn]');
      await until('the countdown', () => document.querySelector('#game-root canvas').dataset.raceStarting === 'countdown', 20000);
      await wait(1900); await shot(`${course}-3-countdown`);
      const c = (await import('../../public/js/race-courses.js?v=cf27faf7')).raceCourse(course);
      const p0 = await page.evaluate(() => ({ x: window.__race.player.x, y: window.__race.player.y }));
      const way = [c.route, c.rivalRoute].filter((r) => r?.length).sort((a, b) => Math.hypot(a[0].x - p0.x, a[0].y - p0.y) - Math.hypot(b[0].x - p0.x, b[0].y - p0.y))[0];
      if (!lose) { if (c.kind === 'quoins') await page.evaluate(grabber); else await page.evaluate(pilot, { nodes: way, gravity: c.gravity ?? 1 }); }
      const t = Date.now(); let k = 0; let st;
      for (;;) {
        st = await data();
        if (/won|lost|forfeit/.test(st.raceStatus) || Date.now() - t > 170000) break;
        await wait(k ? 5000 : 3500); if (k < 12) await shot(`${course}-4-run-${String(k).padStart(2, '0')}`); k += 1;
      }
      row.got = st.raceStatus; row.seconds = Math.round((Date.now() - t) / 1000);
      const pl = await page.evaluate(() => (window.__pilot ? { state: window.__pilot.state, falls: window.__pilot.falls, log: window.__pilot.log.slice(0, 40), frames: window.__pilot.frames } : null)); if (!lose) Object.assign(row, { pilot: pl });
      if (st.raceStatus !== row.want) row.problems.push(`ended ${st.raceStatus}, wanted ${row.want}`);
      await wait(3200); await shot(`${course}-5-end`);
      // Words that float up are gone three seconds after they were raised.
      row.leftUp = await page.evaluate(() => { const out = []; const walk = (n) => { if (n.text && /^(Checkpoint!|Whoops!|Ouch!|Lost in)/.test(n.text)) out.push(n.text); (n.children || []).forEach(walk); }; walk(window.__race.world); return out; });
      if (row.leftUp.length) row.problems.push(`still up: ${row.leftUp.join(', ')}`);
      row.log = await page.evaluate(() => [...document.querySelectorAll('[data-activity-log] li, .activity-log li')].slice(-6).map((e) => e.textContent.trim()));
      const leave = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((e) => /^leave the (game|race)|^leave race$/i.test(e.textContent.trim()) && e.getClientRects().length); b?.click(); return b?.textContent.trim() || ''; });
      if (!leave) row.problems.push('no way to leave');
      await until('the street again', () => { const d = document.querySelector('#game-root canvas').dataset; return d.raceStatus === 'left' || d.raceStatus === 'idle'; }, 20000);
      await wait(3500); await clear(); await shot(`${course}-6-back`);
      const after = await page.evaluate(() => ({ x: Math.round(window.__race.player.x), y: Math.round(window.__race.player.y) }));
      row.back = `${after.x},${after.y}`; row.left = `${Math.round(at.x - 60)},${before.y}`;
      row.ledger = q(`SELECT currants FROM wp_groddle_ledger WHERE user_id=${id}`); row.tickets = q(`SELECT COALESCE(SUM(count),0) FROM wp_groddle_ledger_items WHERE user_id=${id} AND class_tsid='${race.ticket}'`);
    } catch (e) { row.problems.push(e.message.slice(0, 300)); await shot(`${course}-x-problem`).catch(() => {}); await clear().catch(() => {}); await page.evaluate((t) => { document.querySelector('[data-race-forfeit]')?.click(); return window.__race.enter(t); }, STREET.tsid).catch(() => {}); await wait(5000); }
    if (errors.length > n0) row.problems.push(...errors.slice(n0));
    say(JSON.stringify(row));
    if (lose) startBuddy(PACE);
    await wait(3500);
  }
} catch (e) { say('STOPPED', e.message); results.push({ stopped: e.message }); } finally {
  buddy?.kill(); more.forEach((b) => b.kill());
  await session?.close();
  await wait(4000);
  const r = runCleanup(q, { like: PAT.like, re: PAT.re, minId: MIN_ID });
  say('cleaned up', JSON.stringify(r.left));
  writeFileSync(join(OUT, 'results.json'), JSON.stringify(results, null, 2));
}
process.exit(results.some((r) => r.stopped || r.problems?.length) ? 1 : 0);
