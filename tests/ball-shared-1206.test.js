/**
 * Lane ball1206 (Austin 2026-12-06): Glitch's Ball restored on Plexus, ours on Nandu Pitha, both one
 * ball the whole street shares online (the realtime server's balls.go), with two faults fixed: a hit
 * now goes the way you face when you stand on the ball (before, only the side you stood on counted),
 * and the ball rests no nearer a street's end than the avatar can get behind it (before: 40 px from
 * the end, the avatar 24 px, so it stuck where nobody could reach behind it).
 * Run: node --test tests/ball-shared-1206.test.js
 */
import { afterEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AVATAR_END_MARGIN,
  BALL_END_CLEAR,
  BALL_HIT,
  BALL_ITEM,
  BALL_NANDU_NOTE,
  BALL_NANDU_OURS,
  BALL_STREETS,
  ballBounds,
  ballFlight,
  ballHitPose,
  ballKickDir,
  ballLegX,
  ballPlanFromLeg,
  planBallHit,
} from '../public/js/small-items.js?v=55744f88';
import { BALL_KICK, hitBall, smallItemsFeature } from '../public/js/features/small-items-feature.js?v=33e22d21';
import { EDGE_MARGIN } from '../public/js/avatar-step.js?v=8e037b52';
import { serverPath, skipWithoutServer } from '../tools/repos.mjs';
import { ballsData } from '../tools/build-realtime-balls.mjs';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

// The ball's sheet loads through textures.js, which reads globalThis.PIXI (as tests/apartment-balcony.test.js).
class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
globalThis.PIXI = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
globalThis.Image ??= class { set src(_) {} };
globalThis.document ??= { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const gsjs = join(root, '..', 'glitch-GameServerJS');
const LOCATION_XML = decodeURIComponent(new URL('../../streets/mnt/stos/location_data', import.meta.url).pathname);
const street = (tsid) => JSON.parse(readFileSync(join(root, 'public/assets/streets', `${tsid}.json`), 'utf8'));
const PLEXUS = 'GHVDIELDQQ7228K';
const NANDU = 'GA9DURMSIAA2S1T';
const FLOOR = 887;

describe('Plexus: Glitch\'s Ball, as items/ball.js has it', () => {
  it('the item and its hit verb: words and numbers from ball.js', { skip: existsSync(join(gsjs, 'items/ball.js')) ? false : 'needs glitch-GameServerJS' }, () => {
    const src = readFileSync(join(gsjs, 'items/ball.js'), 'utf8');
    assert.match(src, new RegExp(`var label = "${BALL_ITEM.label}";`));
    assert.match(src, new RegExp(`var name_plural = "${BALL_ITEM.plural}";`));
    assert.match(src, new RegExp(`var description = "${BALL_ITEM.desc}";`));
    assert.match(src, new RegExp(`var stackmax = ${BALL_ITEM.stackmax};`));
    assert.match(src, new RegExp(`var item_height=${BALL_ITEM.height};\\s*var item_width=${BALL_ITEM.width};`));
    for (const tag of BALL_ITEM.tags) assert.ok(src.includes(`"${tag}"`), tag);
    const verb = src.slice(src.indexOf('verbs.hit = {'), src.indexOf('// global block from ball'));
    assert.match(verb, new RegExp(`"name"\\s+: "${BALL_HIT.verb}"`));
    assert.match(verb, new RegExp(`"ok_states"\\s+: \\["${BALL_HIT.okStates[0]}"\\]`));
    assert.match(verb, /"is_default"\s+: true/);
    assert.equal(BALL_HIT.isDefault, true);
    assert.match(verb, new RegExp(`"sort_on"\\s+: ${BALL_HIT.sortOn},`));
    assert.match(verb, new RegExp(`"tooltip"\\s+: "${BALL_HIT.tooltip}"`));
    // No conditions: the verb is offered whenever the ball is on the street (in flight too), and the handler is instant.
    assert.doesNotMatch(verb, /conditions/);
    assert.match(verb, /this\.apiHitTheBall\(200,10,0\.5\);\s*return true;/);
    assert.deepEqual(BALL_HIT.args, [200, 10, 0.5]);
    assert.match(src, new RegExp(`"${BALL_HIT.key}"\\s+: "hit"`));
    assert.match(src, /'position': \{"x":-38,"y":-90,"w":76,"h":71\}/);
    assert.deepEqual([BALL_HIT.draw.w, BALL_HIT.draw.h], [76, 71]);
  });

  it('is Glitch\'s one placed Ball (Plexus\'s items objrefs); Nandu Pitha\'s "Ball" is a player, so its ball is ours', () => {
    assert.equal(BALL_STREETS[PLEXUS].origin, 'glitch');
    assert.equal(BALL_STREETS[PLEXUS].item, 'IHVOUEH1GT72GUM');
    assert.equal(BALL_STREETS[NANDU].origin, 'ours');
    assert.equal(BALL_STREETS[NANDU].item, null);
    if (!existsSync(LOCATION_XML)) return;
    const plexus = readFileSync(join(LOCATION_XML, 'LHVDIELDQQ7228K.xml'), 'utf8');
    const items = plexus.slice(plexus.indexOf('<objrefs id="items">'), plexus.indexOf('<objrefs id="players">'));
    assert.ok(items.includes('<objref tsid="IHVOUEH1GT72GUM" label="Ball"/>'));
    const nandu = readFileSync(join(LOCATION_XML, 'LA9DURMSIAA2S1T.xml'), 'utf8');
    const players = nandu.slice(nandu.indexOf('<objrefs id="players">'));
    assert.ok(players.includes('<objref tsid="PUVMJA4CDI93TFG" label="Ball"/>'));
    assert.ok(!nandu.slice(0, nandu.indexOf('<objrefs id="players">')).includes('label="Ball"'));
  });

  it('starts at the Kanji Sink end where footage 31RQQ2jCgm0 shows it, on a floor, inside the ends', () => {
    const s = street(PLEXUS);
    const kanji = s.signposts.find((p) => p.connects?.some((c) => c.label === 'Kanji Sink'));
    const home = BALL_STREETS[PLEXUS].home;
    assert.ok(home.x < kanji.x && kanji.x - home.x < 600, `${home.x} vs the signpost at ${kanji.x}`);
    const floors = s.platforms.filter((p) => Math.min(p.x1, p.x2) <= home.x && Math.max(p.x1, p.x2) >= home.x);
    assert.ok(floors.some((p) => Math.abs(p.y1 + ((home.x - p.x1) / (p.x2 - p.x1)) * (p.y2 - p.y1) - home.y) < 4), 'on the floor');
    for (const [tsid, row] of Object.entries(BALL_STREETS)) {
      const { l, r } = street(tsid).bounds;
      const { minX, maxX } = ballBounds(r - l);
      assert.ok(row.home.x - l >= minX && row.home.x - l <= maxX, tsid);
    }
  });
});

describe('the two faults fixed', () => {
  it('standing on the ball, a hit goes the way you face; standing off it, away from you', () => {
    const half = BALL_HIT.draw.w / 2;
    assert.equal(ballKickDir(1000, 1000, 'left'), -1);
    assert.equal(ballKickDir(1000, 1000, 'right'), 1);
    assert.equal(ballKickDir(1000, 1000 + half, 'left'), -1);
    assert.equal(ballKickDir(1000, 1000 - half, 'right'), 1);
    // Off the ball the side decides, whichever way you face (you turn to it).
    assert.equal(ballKickDir(1000, 1000 - half - 1, 'left'), 1);
    assert.equal(ballKickDir(1000, 1000 + half + 1, 'right'), -1);
    assert.equal(planBallHit(1000, 1000, { minX: 0, maxX: 6000, dir: -1 }).to, 800);
  });

  it('the ball rests no nearer an end than the avatar\'s margin plus its width, so you can stand behind it', () => {
    assert.equal(AVATAR_END_MARGIN, EDGE_MARGIN);
    assert.equal(BALL_END_CLEAR, EDGE_MARGIN + BALL_HIT.draw.w);
    const { minX, maxX } = ballBounds(6000);
    assert.deepEqual([minX, maxX], [100, 5900]);
    // The avatar's farthest feet are clear of the ball's body at either end: behind it, off it.
    assert.ok(6000 - EDGE_MARGIN - maxX > BALL_HIT.draw.w / 2);
    assert.ok(minX - EDGE_MARGIN > BALL_HIT.draw.w / 2);
    assert.equal(ballKickDir(maxX, 6000 - EDGE_MARGIN, 'right'), -1);
    assert.equal(ballKickDir(minX, EDGE_MARGIN, 'left'), 1);
    assert.equal(planBallHit(5850, 5800, { ...ballBounds(6000) }).to, 5900);
  });
});

/* ------------------------------------------------------------- feature */

class FakeSprite {
  constructor(textures) { this.textures = textures; this.x = 0; this.y = 0; this.destroyed = false; }
  destroy() { this.destroyed = true; }
  play() {}
}

function fakeEngine(over = {}) {
  const data = {};
  const toasts = [];
  const slots = {};
  return {
    PIXI: { AnimatedSprite: FakeSprite, Texture: { EMPTY: {} } },
    entityLayer: { addChild() {} },
    register: (t) => t,
    unregister() {},
    inv: {},
    pc: {},
    player: { x: 4300, y: FLOOR, facing: 'right' },
    worldW: 6000,
    platforms: [{ x1: 0, y1: FLOOR, x2: 6000, y2: FLOOR, item_perm: -1 }],
    data,
    toasts,
    slots,
    setData: (k, v) => { data[k] = v; },
    streetSlot: (id) => (slots[id] ||= {}),
    placement: () => [{ x: 3000, y: FLOOR }],
    toast: (t) => toasts.push(t),
    pushActivity() {},
    refreshPack() {},
    save() {},
    param: () => null,
    query: () => null,
    ...over,
  };
}

const NANDU_STREET = { tsid: NANDU, bounds: { l: -3000, r: 3000, t: -1000, b: 0 } };
const tick = (engine, ms = 1000 / 60) => smallItemsFeature.onTick(ms, Date.now(), engine);

describe('solo: your own ball', () => {
  afterEach(() => smallItemsFeature._reset());

  it('starts at its home, flies 200 px, lands, and is kept in the street slot', () => {
    const engine = fakeEngine();
    smallItemsFeature.onStreetEnter(NANDU_STREET, engine);
    const { ball } = smallItemsFeature._state();
    assert.equal(ball.x, 4400);
    assert.equal(ball.y, FLOOR);
    assert.equal(engine.data.smallItemsBallShared, '');
    assert.equal(hitBall(engine), true);
    assert.equal(engine.data.smallItemsLast, 'ball:hit:right');
    for (let i = 0; i < 60 && smallItemsFeature._state().ball.plan; i++) tick(engine);
    assert.equal(smallItemsFeature._state().ball.x, 4600);
    assert.equal(engine.slots['small-items'].ballX, 4600);
  });

  it('standing on it facing left sends it left; standing right of it turns you to it', () => {
    const engine = fakeEngine({ player: { x: 4400, y: FLOOR, facing: 'left' } });
    smallItemsFeature.onStreetEnter(NANDU_STREET, engine);
    hitBall(engine);
    assert.equal(smallItemsFeature._state().ball.plan.to, 4200);
    assert.equal(engine.player.facing, 'left');
    smallItemsFeature._reset();
    const e2 = fakeEngine({ player: { x: 4500, y: FLOOR, facing: 'right' } });
    smallItemsFeature.onStreetEnter(NANDU_STREET, e2);
    hitBall(e2);
    assert.equal(smallItemsFeature._state().ball.plan.to, 4200);
    assert.equal(e2.player.facing, 'left');
  });

  it('a ball left in the old end trap (a save from before) comes out to where you can get behind it', () => {
    const engine = fakeEngine();
    engine.slots['small-items'] = { ballX: 5960, ballY: FLOOR };
    smallItemsFeature.onStreetEnter(NANDU_STREET, engine);
    assert.equal(smallItemsFeature._state().ball.x, 5900);
  });

  it('can be hit again in mid-air (ball.js hit has no conditions), from where it is, without a jump in height', () => {
    const engine = fakeEngine({ player: { x: 4350, y: FLOOR, facing: 'right' } });
    smallItemsFeature.onStreetEnter(NANDU_STREET, engine);
    hitBall(engine);
    for (let i = 0; i < 10; i++) tick(engine);
    const { ball } = smallItemsFeature._state();
    const x = ball.sprite.x;
    const lift = ball.lift;
    assert.ok(lift > 0);
    assert.ok(smallItemsFeature.verbsFor({ classId: 'ball', featureId: 'small-items' })[0].enabled);
    engine.player.x = x - 100;
    hitBall(engine);
    const plan = smallItemsFeature._state().ball.plan;
    assert.equal(plan.from, x);
    assert.ok(Math.abs(ballHitPose(plan, 0).lift - lift) < 1e-6);
  });
});

describe('online: the street\'s ball (balls.go)', () => {
  afterEach(() => {
    smallItemsFeature._reset();
    mock.timers.reset();
  });

  function fakeClient() {
    const handlers = new Map();
    const sent = [];
    return {
      state: 'online',
      sent,
      on(kind, fn) { handlers.set(kind, fn); return () => handlers.delete(kind); },
      emit(kind, msg) { handlers.get(`msg:${kind}`)?.(msg); },
      send(kind, payload) { sent.push([kind, payload]); return true; },
    };
  }

  it('draws the server\'s ball, sends a kick instead of moving it, and flies the flight everyone gets', () => {
    mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 });
    const c = fakeClient();
    const engine = fakeEngine({ mode: 'multiplayer', query: (name) => (name === 'realtimeClient' ? c : null) });
    smallItemsFeature.onStreetEnter(NANDU_STREET, engine);
    const now = Date.now();
    c.emit('ball_state', { t: 'ball_state', street: NANDU, x0: 4520, x1: 4520, t0: 0, ms: 0, dir: 1, now });
    assert.equal(smallItemsFeature._state().ball.x, 4520);
    assert.equal(engine.data.smallItemsBallShared, '1');
    // Standing on it facing left: the kick names the way; the ball waits for the server.
    engine.player.x = 4520;
    engine.player.facing = 'left';
    hitBall(engine);
    assert.deepEqual(c.sent, [[BALL_KICK, { dir: -1 }]]);
    assert.equal(smallItemsFeature._state().ball.plan, null);
    c.emit('ball_kicked', { t: 'ball_kicked', street: NANDU, x0: 4520, x1: 4320, t0: now, ms: 667, dir: -1, by: 7, now });
    mock.timers.tick(333);
    tick(engine);
    const mid = smallItemsFeature._state().ball.sprite.x;
    assert.ok(Math.abs(mid - ballLegX({ x0: 4520, x1: 4320, t0: now, ms: 667 }, now + 333)) < 0.5, String(mid));
    mock.timers.tick(400);
    tick(engine);
    assert.equal(smallItemsFeature._state().ball.x, 4320);
    assert.equal(smallItemsFeature._state().ball.plan, null);
    // The solo slot is untouched online.
    assert.equal(engine.slots['small-items']?.ballX, 4400);
  });

  it('an arrival mid-flight joins the flight; an older server (no ball_state) leaves each their own ball; offline it refuses', () => {
    mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 });
    const c = fakeClient();
    const engine = fakeEngine({ mode: 'multiplayer', query: (name) => (name === 'realtimeClient' ? c : null) });
    const now = Date.now();
    c.emit('ball_state', {}); // nothing yet: no listener until the street is entered
    smallItemsFeature.onStreetEnter(NANDU_STREET, engine);
    hitBall(engine);
    assert.deepEqual(c.sent, [], 'no ball_state: your own ball, as before');
    assert.ok(smallItemsFeature._state().ball.plan);
    c.emit('ball_state', { street: NANDU, x0: 4000, x1: 4200, t0: now - 300, ms: 667, dir: 1, now });
    const plan = smallItemsFeature._state().ball.plan;
    assert.equal(plan.from, 4000);
    assert.equal(plan.to, 4200);
    c.state = 'reconnecting';
    hitBall(engine);
    assert.equal(c.sent.length, 0);
    assert.equal(engine.toasts.length, 1);
  });

  it('a server flight is drawn with this page\'s gravity for its height, the server\'s x and time', () => {
    const plan = ballPlanFromLeg({ x0: 100, x1: 790, t0: 5, ms: 2300, dir: 1 }, { gravity: 345 });
    assert.equal(plan.to, 790);
    assert.equal(plan.frames, 138);
    assert.equal(plan.frames, ballFlight(345).frames);
    assert.equal(ballPlanFromLeg({ x0: 100, x1: 100, ms: 0 }), null);
    assert.equal(ballLegX({ x0: 100, x1: 300, t0: 0, ms: 1000 }, 500), 250);
  });
});

describe('the server\'s layout (data/balls.json)', () => {
  it('is current (node tools/build-realtime-balls.mjs)', { skip: skipWithoutServer }, async () => {
    const want = `${JSON.stringify(await ballsData(), null, 1)}\n`;
    assert.equal(readFileSync(serverPath('data', 'balls.json'), 'utf8'), want);
  });

  it('carries each street\'s home, ends and one hit under its gravity', async () => {
    const d = await ballsData();
    assert.deepEqual(d.streets[PLEXUS], { label: 'Plexus', origin: 'glitch', home: 5200, min: 100, max: 5900, distance: 690, ms: 2300 });
    assert.deepEqual(d.streets[NANDU], { label: 'Nandu Pitha', origin: 'ours', home: 4400, min: 100, max: 5900, distance: 200, ms: 667 });
    assert.equal(d.body, BALL_HIT.draw.w / 2);
  });
});

describe('the encyclopedia says who Ball was', () => {
  const page = (rel) => readFileSync(join(root, 'public/encyclopedia', rel, 'index.html'), 'utf8');
  const html = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  it('the note, word for word, on the Ball\'s page and on Nandu Pitha\'s, with no em-dash', () => {
    assert.match(BALL_NANDU_NOTE, /^The "Ball" listed on Nandu Pitha in the archived world data was a player, not an object: /);
    for (const t of [BALL_NANDU_NOTE, BALL_NANDU_OURS]) {
      assert.ok(!t.includes('—'), 'no em-dash');
      assert.ok(page('items/ball').includes(`<p class="cat-archive-note">${html(t)}</p>`), 'item page');
      assert.ok(page('streets/nandu-pitha').includes(`<p class="cat-archive-note">${html(t)}</p>`), 'street page');
    }
    assert.ok(!page('streets/plexus').includes('cat-archive-note'));
    // The public handle only: no tsid, profile or other player in what players read.
    assert.doesNotMatch(BALL_NANDU_NOTE + BALL_NANDU_OURS, /PUV|profile|level|naked/i);
  });
});
