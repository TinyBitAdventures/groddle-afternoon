/**
 * I390 (report #1087, Austin 2026-12-08): online, I'm stuck and /stuck also tell the team where the player got
 * stuck, quietly: js/stuck-report.js (the payload, the day's limit, the picture without other players or chat),
 * features/slash-commands-feature.js (taken before the move, sent after it, the one line), and the site's
 * src/StuckPresses.php + src/StuckPictures.php (the route, the console's Stuck tab, the pictures) on a throwaway
 * database (tests/fixtures/stuck/stuck.php).
 *
 * Run: GRODDLE_SITE_DIR=<site checkout> node --test tests/stuck-report-i390.test.js
 */
import assert from 'node:assert/strict';
import { afterEach, before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { GAME_DIR, HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { STUCK_PICTURE, STUCK_REPORT, allowStuckSend, prepareStuckNote, privatePicture, readSent, stuckPayload, stuckSentKey, trailOut, trailPush, underFeet } from '../public/js/stuck-report.js?v=787e08ca';
import { STUCK_TEXT } from '../public/js/slash-commands.js?v=e0d12407';
import { slashCommandsFeature } from '../public/js/features/slash-commands-feature.js?v=22d17b98';
import { REPORT_PICTURE } from '../public/js/reports.js?v=fc9e6aee';

const site = (rel) => (HAS_SITE ? readFileSync(join(SITE_DIR, rel), 'utf8') : '');
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const settle = async () => { for (let i = 0; i < 6; i++) await flush(); };

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m };
}

const FLOORS = [
  { id: 'plat_ceiling', x1: 500, y1: 300, x2: 800, y2: 300, pcPerm: 1 },
  { id: 'pad_floor_7450', x1: 600, y1: 520, x2: 900, y2: 520, pcPerm: -1 },
  { id: 'plat_deep', x1: 0, y1: 900, x2: 2000, y2: 900 },
];

describe('the payload (js/stuck-report.js)', () => {
  it('the trail keeps the newest samples, sent as ms before the press', () => {
    const trail = [];
    for (let i = 0; i < 12; i++) trailPush(trail, { x: 600 + i, y: 329.234, vx: -4.5, vy: 0.1, onGround: false }, 1000 + i * 250);
    assert.equal(trail.length, STUCK_REPORT.trailMax);
    assert.equal(trail[0].x, 604, 'the oldest dropped');
    trailPush(trail, { x: NaN, y: 1 }, 9999);
    assert.equal(trail.length, STUCK_REPORT.trailMax, 'a place that is not a number is not a sample');
    const out = trailOut(trail, 1000 + 11 * 250);
    assert.deepEqual(out.at(-1), { t: 0, x: 611, y: 329.23, vx: -4.5, vy: 0.1, g: false });
    assert.equal(out[0].t, -1750);
  });

  it('the line under the feet is the nearest at or below them, with its permeability', () => {
    assert.deepEqual(underFeet(FLOORS, 700, 329.23), { id: 'pad_floor_7450', y: 520, dy: 190.77, perm: -1 });
    assert.deepEqual(underFeet(FLOORS, 700, 299), { id: 'plat_ceiling', y: 300, dy: 1, perm: 1 }, 'a head pressed on an underside stands at it');
    assert.equal(underFeet(FLOORS, 700, 950), null, 'nothing below');
    assert.equal(underFeet(FLOORS, 3000, 100), null, 'no line runs under x');
    assert.equal(underFeet(FLOORS, 100, 100, 600)?.id, undefined, 'only within the reach');
  });

  it('carries the street, place, build and screen, gravity, speed, trail and line, and nothing else', () => {
    const body = stuckPayload({
      plan: 'arrival',
      context: { street: 'GHVP7QOKT403F5Q', streetName: 'Purplysa', x: '627', y: '329', build: 'v0.99.0', screen: '1486x933' },
      player: { x: 626.5, y: 329.234, vx: 0, vy: -0.25, onGround: false },
      gravity: -0.1,
      physics: ['gravity'],
      questRoom: 'Purplysa',
      trail: [{ at: 750, x: 640, y: 329, vx: -4.5, vy: 0, g: false }],
      under: underFeet(FLOORS, 626.5, 329.234),
      picture: { url: 'data:image/jpeg;base64,AAAA', width: 640, height: 360 },
      now: 1000,
    });
    assert.deepEqual(Object.keys(body).sort(), ['context', 'picture', 'plan', 'stuck']);
    assert.equal(body.picture, 'data:image/jpeg;base64,AAAA');
    assert.deepEqual(body.stuck, {
      x: 626.5, y: 329.23, vx: 0, vy: -0.25, onGround: false, gravity: -0.1, physics: ['gravity'],
      under: { id: 'pad_floor_7450', y: 520, dy: 190.77, perm: -1 },
      trail: [{ t: -250, x: 640, y: 329, vx: -4.5, vy: 0, g: false }],
      questRoom: 'Purplysa',
    });
    assert.ok(!JSON.stringify(body).match(/chat|im_|buddies|players/i), 'no chat, IMs or other players');
    assert.equal('picture' in stuckPayload({ plan: 'arrival' }), false, 'no picture: no key');
  });

  it('the picture is small and within the site\'s report picture checks', () => {
    assert.ok(STUCK_PICTURE.maxWidth <= REPORT_PICTURE.maxWidth && STUCK_PICTURE.maxBytes < REPORT_PICTURE.maxBytes);
    assert.equal(STUCK_PICTURE.type, 'image/jpeg');
  });

  it('other players\' Glitches and speech bubbles are hidden while it is drawn, then shown again', () => {
    const other = { visible: true };
    const bubble = { visible: true, _speechFx: {} };
    const spark = { visible: true };
    const hiddenBefore = { visible: false };
    const engine = { collect: (hook) => (hook === 'remoteAvatars' ? [other, hiddenBefore] : []), fxLayer: { children: [bubble, spark] } };
    let seen = null;
    const pic = privatePicture(engine, () => { seen = [other.visible, bubble.visible, spark.visible]; return { url: 'x' }; });
    assert.deepEqual(seen, [false, false, true]);
    assert.deepEqual(pic, { url: 'x' });
    assert.deepEqual([other.visible, bubble.visible, spark.visible, hiddenBefore.visible], [true, true, true, false]);
    assert.equal(privatePicture(engine, () => { throw new Error('no GPU'); }), null);
    assert.equal(other.visible, true, 'shown again after a failed draw');
  });
});

describe('the day\'s limit (js/stuck-report.js)', () => {
  const DAY = STUCK_REPORT.dayMs;
  it('at most 10 in any 24 hours; older ones drop off', () => {
    const now = 10 * DAY;
    const nine = Array.from({ length: 9 }, (_, i) => now - i * 1000);
    assert.equal(allowStuckSend(nine, now).ok, true);
    const ten = [...nine, now - DAY + 5000];
    assert.equal(allowStuckSend(ten, now).ok, false);
    assert.equal(allowStuckSend(ten, now + 5001).ok, true, 'the oldest is a day old');
    assert.deepEqual(allowStuckSend([now - DAY - 1, 'x', now + 50, now - 1], now).sent, [now - 1], 'old, future and broken times are dropped');
    assert.equal(STUCK_REPORT.perDay, 10);
  });

  it('a press is counted only once the site kept it, per character', async () => {
    const storage = memoryStorage();
    const posted = [];
    const engine = { mode: 'multiplayer', player: { x: 1, y: 2 }, platforms: [] };
    const deps = (ok) => ({ storage, playerId: 7, now: 5 * DAY, post: async (b) => { posted.push(b); return ok ? { status: 'noted', id: posted.length } : Promise.reject(new Error('429')); } });
    assert.equal(await prepareStuckNote(engine, 'arrival', deps(false)).send(), false);
    assert.deepEqual(readSent(storage, stuckSentKey(7)), [], 'a refused press is not counted');
    for (let i = 0; i < 10; i++) assert.equal(await prepareStuckNote(engine, 'arrival', deps(true)).send(), true);
    assert.equal(readSent(storage, stuckSentKey(7)).length, 10);
    assert.equal(prepareStuckNote(engine, 'arrival', deps(true)), null, 'the eleventh is not sent');
    assert.equal(posted.length, 11);
    assert.notEqual(prepareStuckNote(engine, 'arrival', { ...deps(true), playerId: 8 }), null, 'another character has its own day');
    assert.equal(prepareStuckNote({ ...engine, mode: 'solo' }, 'arrival', deps(true)), null, 'solo sends nothing');
  });
});

describe('I\'m stuck online (features/slash-commands-feature.js)', () => {
  afterEach(() => {
    slashCommandsFeature._reset();
    slashCommandsFeature._setClock(null);
  });

  function engineFor(mode) {
    const log = [];
    const engine = {
      mode,
      started: true,
      data: {},
      log,
      player: { x: 626.5, y: 329.23, vx: 0, vy: -0.25, onGround: false },
      platforms: FLOORS,
      setData(k, v) { this.data[k] = v; },
      pushActivity: (t) => log.push(t),
      toast: () => {},
      save: () => {},
      homeContext: () => ({ owned: true, inHome: false, room: 'street' }),
      whoIsHere: () => ['Ur'],
      acting: () => false,
      transientInstance: () => false,
      stuckReturn() { this.player = { x: 300, y: 682, vx: 0, vy: 0, onGround: true }; return { ok: true, x: 300, y: 682, from: 'arrival' }; },
    };
    return engine;
  }

  it('takes the place and picture before the move, sends after it, and shows the one line', async () => {
    let t = 10 * STUCK_REPORT.dayMs;
    slashCommandsFeature._setClock(() => t);
    const engine = engineFor('multiplayer');
    const posted = [];
    let pictureAt = null;
    slashCommandsFeature._setStuckDeps({
      storage: memoryStorage(),
      playerId: 3,
      context: () => ({ street: 'GHVP7QOKT403F5Q', build: 'v0.99.0', screen: '1486x933' }),
      capture: () => { pictureAt = { ...engine.player }; return { url: 'data:image/jpeg;base64,AAAA' }; },
      physics: () => ({ gravity: -0.1, names: ['gravity'] }),
      post: async (b) => { posted.push({ body: b, playerNow: { ...engine.player } }); return { status: 'noted', id: 1 }; },
    });
    for (let i = 0; i < 4; i++) { t += 300; slashCommandsFeature.onTick(16, t, engine); }
    assert.equal(slashCommandsFeature._state().stuckTrail.length, 4, 'sampled every 250 ms online');
    slashCommandsFeature.chatCommand('/stuck', engine);
    await settle();
    assert.equal(pictureAt.x, 626.5, 'the picture was taken where the player got stuck');
    assert.equal(posted.length, 1);
    assert.equal(posted[0].playerNow.x, 300, 'sent after the move');
    assert.equal(posted[0].body.plan, 'arrival');
    assert.equal(posted[0].body.stuck.x, 626.5);
    assert.equal(posted[0].body.stuck.gravity, -0.1);
    assert.equal(posted[0].body.stuck.under.id, 'pad_floor_7450');
    assert.equal(posted[0].body.stuck.trail.length, 4);
    assert.deepEqual(engine.log, ["Moved you back. We've noted where you got stuck."], 'one line and nothing else');
    assert.equal(STUCK_TEXT.noted, "Moved you back. We've noted where you got stuck.");
  });

  it('a press the site did not keep shows the move\'s usual line', async () => {
    const engine = engineFor('multiplayer');
    slashCommandsFeature._setStuckDeps({ storage: memoryStorage(), playerId: 3, post: async () => { throw new Error('offline'); } });
    slashCommandsFeature.chatCommand('/stuck', engine);
    await settle();
    assert.deepEqual(engine.log, [STUCK_TEXT.done]);
  });

  it('solo keeps today\'s behaviour and sends nothing, no trail either', async () => {
    const engine = engineFor('solo');
    let posts = 0;
    slashCommandsFeature._setStuckDeps({ storage: memoryStorage(), post: async () => { posts++; return { status: 'noted' }; } });
    slashCommandsFeature.onTick(16, 1000, engine);
    assert.equal(slashCommandsFeature._state().stuckTrail.length, 0);
    slashCommandsFeature.chatCommand('/stuck', engine);
    await settle();
    assert.equal(posts, 0);
    assert.deepEqual(engine.log, [STUCK_TEXT.done]);
  });

  it('a refused /stuck (the cooldown) sends nothing', async () => {
    const engine = engineFor('multiplayer');
    let posts = 0;
    slashCommandsFeature._setStuckDeps({ storage: memoryStorage(), post: async () => { posts++; return { status: 'noted' }; } });
    slashCommandsFeature.chatCommand('/stuck', engine);
    await settle();
    slashCommandsFeature.chatCommand('/stuck', engine);
    await settle();
    assert.equal(posts, 1);
  });
});

describe('the site\'s route, console tab and picture (declared)', { skip: !HAS_SITE && 'no site repo' }, () => {
  it('a table, a signed-in route, administrator routes and a picture route, registered', () => {
    const tables = JSON.parse(site('minn.json')).tables;
    assert.ok(tables.groddle_stuck_presses.includes('KEY spot (street,spot_x,spot_y)'));
    assert.ok(tables.groddle_stuck_presses.includes('picture mediumblob NULL'));
    const src = site('src/StuckPresses.php');
    assert.match(src, /#\[Route\(Method::Post, '\/groddle\/v1\/stuck', policy: new Policy\(Access::SignedIn\)\)\]/);
    assert.match(src, /#\[Route\(Method::Get, '\/groddle\/v1\/admin\/stuck', policy: new Policy\(Access::Cap, self::ADMIN\)\)\]/);
    assert.match(src, /#\[Route\(Method::Get, '\/groddle\/v1\/admin\/stuck\/presses', policy: new Policy\(Access::Cap, self::ADMIN\)\)\]/);
    assert.match(src, /public const PER_DAY = 10;/);
    assert.match(site('src/Extension.php'), /new StuckPresses\(\$minn\)/);
    assert.match(site('src/Extension.php'), /\$minn->routes\(new StuckPictures\(\$minn\)\);/);
    assert.doesNotMatch(src + site('src/StuckPictures.php'), /im_lines|ChatHistory|chatlog/, 'never reads chat or IMs');
  });

  it('the console has a Stuck tab beside Reports, with its own module', () => {
    const page = site('src/AdminConsolePage.php');
    const rail = page.slice(page.indexOf('<nav class="console-rail"'), page.indexOf('</nav>', page.indexOf('<nav class="console-rail"')));
    assert.ok(rail.indexOf('data-console-tab="stuck">Stuck</button>') > rail.indexOf('data-console-tab="reports"'));
    assert.ok(rail.indexOf('data-console-tab="stuck">Stuck</button>') < rail.indexOf('data-console-tab="chat"'));
    assert.match(page, /id="console-stuck" role="tabpanel" aria-labelledby="console-tab-stuck" data-console-tabpanel="stuck" hidden/);
    assert.match(page, /stuck\.js\?v=" \. self::STUCK_ASSET_KEY/);
    const js = site('console/stuck.js');
    assert.match(js, /api\.call\(`admin\/stuck\?days=\$\{state\.days\}`\)/);
    assert.doesNotMatch(js, /location\.hash/, 'the address is console.js\'s');
  });

  it('the tab\'s words: a spot, a press\'s facts', async () => {
    const mod = await import(join(SITE_DIR, 'console/stuck.js'));
    assert.equal(mod.spotWords({ x: 600, y: 300 }), 'x 600 to 700, y 300 to 400');
    const rows = Object.fromEntries(mod.pressRows({
      plan: 'arrival', x: 627, y: 329,
      context: { build: 'v0.99.0', screen: '1486x933' },
      stuck: { x: 626.5, y: 329.23, vx: 0, vy: -0.25, onGround: false, gravity: -0.1, physics: ['gravity'], under: { id: 'pad_floor_7450', y: 520, dy: 190.77, perm: -1 }, trail: [{ t: -300, x: 640, y: 329, vx: -4.5, vy: 0, g: false }] },
    }));
    assert.equal(rows.Place, '626.5, 329.2');
    assert.equal(rows.Gravity, '-0.1 (gravity)');
    assert.equal(rows['Under the feet'], 'pad_floor_7450 at y 520 (190.8 px below, perm -1)');
    assert.equal(rows['Last positions'], '-0.3s 640,329 (-4.5,0) air');
    assert.equal(rows.Moved, 'back to the arrival');
  });
});

function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const text = readFileSync(cfg, 'utf8');
  const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  const host = def('DB_HOST');
  const user = def('DB_USER');
  return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
}
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = (!HAS_SITE && 'no site repo')
  || phpSkip('mysqli') || phpSkip('gd')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('stuck presses on a throwaway database (src/StuckPresses.php)', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(GAME_DIR, 'tests/fixtures/stuck/stuck.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 60000 }).toString());
  });

  it('a press is one row: the place, its spot, the picture written again, the context kept to known keys', () => {
    assert.equal(r.first.status, 201);
    assert.equal(r.first.body.status, 'noted');
    const row = r.firstRow;
    assert.deepEqual([Number(row.player_user_id), row.street, row.street_name, Number(row.x), Number(row.y), Number(row.spot_x), Number(row.spot_y), row.plan], [970, 'GHVP7QOKT403F5Q', 'Purplysa', 627, 329, 600, 300, 'arrival']);
    assert.deepEqual([Number(row.width), Number(row.height)], [320, 200]);
    assert.ok(Number(row.bytes) > 100);
    const ctx = JSON.parse(row.context);
    assert.equal(ctx.report.build, 'v0.99.0');
    assert.equal(ctx.report.chat, undefined, 'unknown context keys are dropped');
    assert.deepEqual(ctx.stuck.physics, ['gravity']);
    assert.equal(ctx.stuck.gravity, -0.1);
    assert.equal(ctx.stuck.im, undefined);
    assert.equal(ctx.stuck.others, undefined, 'nothing about other players');
    assert.equal(ctx.stuck.trail.length, 2, 'a sample with no place is dropped');
    assert.deepEqual(ctx.stuck.under, { id: 'pad_floor_7450', y: 520.5, dy: 191.27, perm: -1 });
  });

  it('refuses a move /stuck does not make; keeps a press whose picture is refused, without it', () => {
    assert.equal(r.badPlan.status, 400);
    assert.equal(r.badPlan.code, 'groddle_stuck_plan');
    assert.equal(r.badPicture.status, 201);
    assert.deepEqual([Number(r.badPictureRow.width), Number(r.badPictureRow.none)], [0, 1]);
  });

  it('ten presses a player in any 24 hours, then 429; room again a day later', () => {
    assert.deepEqual(r.ada, Array(9).fill(201));
    assert.equal(r.eleventh.status, 429);
    assert.equal(r.eleventh.code, 'groddle_stuck_limit');
    assert.equal(r.afterDay, 201);
  });

  it('the console\'s spots: by street and spot, most pressed first, players named for administrators', () => {
    const { spots, total, days } = r.spots.body;
    assert.equal(days, 7);
    assert.equal(total, 13);
    assert.equal(spots[0].street, 'GHVP7QOKT403F5Q');
    assert.deepEqual(spots[0].spot, { x: 600, y: 300 });
    assert.equal(spots[0].count, 12);
    assert.equal(spots[0].players, 2);
    assert.equal(spots[0].presses.length, 5);
    assert.deepEqual(spots[0].presses[0].player, { id: 970, name: 'Zz Ada' });
    assert.ok(spots.some((s) => s.spot.x === -1300 && s.spot.y === 0 && s.count === 1 && s.presses[0].plan === 'quest-room'), 'a spot left of 0 floors down');
    assert.equal(spots[0].presses[0].picture, null, 'the newest press there came with no picture');
  });

  it('/groddle-check\'s list: presses after an id, oldest first, with their context', () => {
    assert.equal(r.presses.body.presses.length, 13);
    assert.equal(r.presses.body.presses[0].stuck.x, 626.5);
    assert.deepEqual(r.presses.body.presses[0].picture, { url: `/stuck-pictures/${r.first.body.id}`, width: 320, height: 200 });
    assert.equal(r.presses.body.maxId, r.presses.body.presses.at(-1).id);
    assert.equal(r.pressesAfter.body.presses.length, 10);
    assert.equal(r.pressesBad.status, 400);
  });

  it('a press\'s picture goes to administrators only', () => {
    assert.deepEqual(r.picture.admin, { status: 200, type: 'image/jpeg', cache: 'private, no-store', jpeg: true });
    assert.equal(r.picture['own player'].status, 404);
    assert.equal(r.picture['other player'].status, 404);
    assert.equal(r.picture['signed out'].status, 404);
    assert.equal(r.picture['no picture'].status, 404);
  });
});
