/**
 * Small items with their own verbs (register row G155), as a feature module
 * (see js/feature-host.js). Rules and source lines live in js/small-items.js.
 *
 * - Fortune Cookie: "Add a note" puts a written Note from the pack inside
 *   (street-furniture-feature's carried notes), "Break" turns the cookie into
 *   a Fortune that keeps the note's text. The pack card reads "Cookie with
 *   Fortune" / "Empty Fortune Cookie" (itemDisplayName).
 * - Fortune: "Read" opens the note card titled "A fortune!".
 * - Plate of Beans: `/beans` in Local chat (the chatCommand hook game.js asks
 *   before saying a line) gives one; "Overthink" asks, and asks again after
 *   1, 2, 4, 8... seconds with one more "really" each time.
 * - Ball: Glitch's on Plexus, ours on Nandu Pitha (small-items.js header). Hit (key E, the
 *   default verb, instant as ball.js's handler) knocks it away from you, or the way you face
 *   when you stand on it, with a bounce (reimagined motion). Solo: your own ball, kept where it
 *   lands in the street slot. Online: the street's ball (the realtime server's balls.go): a hit
 *   is sent as ball_kick {dir}, everyone there (you too) gets ball_kicked {x0, x1, t0, ms, dir}
 *   and draws the same flight on the server's clock; an arrival gets ball_state. A server that
 *   sends no ball_state (an older one) leaves each player their own ball, as before.
 * QA: ?autostart=1&fresh=1&resetgame=1&questoffer=off&smallitemdemo=fortune|beans|ball|axe
 *     (&smallitemautoplay=1 runs add note -> break -> read / /beans -> overthink
 *     Yes! twice / one hit; axe swaps the Hatchet for a Class Axe, pair it with
 *     &wooddemo=1&woodmaturity=6&woodreset=1). The real balls: &streetdemo=GHVDIELDQQ7228K (Plexus)
 *     or GA9DURMSIAA2S1T (Nandu Pitha). Canvas data: smallItemsLast,
 *     smallItemsCookies, smallItemsFortunes, smallItemsThink, smallItemsBall,
 *     smallItemsBallX, smallItemsBallShared ('1' online with the server's ball).
 */

import { ITEM_CATALOG, addItem, countItem, ensureItem, removeItem } from '../inventory.js?v=a765eb41';
import { createSheetLoader, pixiSpeed } from '../sprite-sheets.js?v=9f5a6427';
import { nearestSurfaceY } from '../walk-surface.js?v=fa5ff992';
import { openNoteView, openNotePicker } from '../note-view.js?v=e6c257ae';
import { giveCarriedNote, takeCarriedNote, writtenCarriedNotes } from './street-furniture-feature.js?v=839696ec';
import {
  BALL,
  BALL_HIT,
  BEANS_TEXT,
  FORTUNE,
  FORTUNE_COOKIE,
  FORTUNE_TEXT,
  PLATE_OF_BEANS,
  addNoteToCookie,
  ballBounds,
  ballHitPose,
  ballKickDir,
  ballLegX,
  ballPlanFromLeg,
  ballStreet,
  breakCookie,
  chatCommand,
  cookieLabel,
  cookieVerbs,
  fortuneView,
  normalizeFortuneState,
  overthinkAnswer,
  overthinkPrompt,
  planBallHit,
  reconcileFortunes,
} from '../small-items.js?v=55744f88';
import { itemZ } from '../item-bands.js?v=66a98f62';
import { standOnFeet } from '../sprite-feet.js?v=94f0a60e';
import { worldToScreen } from '../street-model.js?v=b305b14d';
import { clockOffset } from '../street-creatures.js?v=8867f7c9';
import { offlineLine, sharedOffline } from '../online-request.js?v=5fa7a635';

export const SMALL_ITEMS_FEATURE_ID = 'small-items';
const BALL_GROUP = 'smallItemsBall';
const BALL_SHEET = Object.freeze({ path: BALL_HIT.art.url, fw: BALL_HIT.art.fw, fh: BALL_HIT.art.fh, cols: BALL_HIT.art.cols, frames: BALL_HIT.art.frames });

let fortunes = normalizeFortuneState({});
let thinkCount = 0;
let thinkTimer = null;
let last = '';
let loader = null;
let ball = null; // { sprite, target, x, y, plan, frame, slot, tsid }
// Online: the realtime client, its listeners, the server's clock and each street's last flight.
let mp = { client: null, offs: [], clock: [], offset: 0, legs: new Map() };
export const BALL_KICK = 'ball_kick';
let demoDone = false;

function ensureItems() {
  // fortune_cookie.js description (the store row had a placeholder).
  ensureItem(FORTUNE_COOKIE, { desc: 'Comes with or without a note inside. Add your own and give it to a friend!', tags: ['cookie', 'toys'] });
  ensureItem(FORTUNE, {
    label: 'Fortune',
    desc: 'For those who believe their fate is predetermined, this fortune holds your destiny.\n\nPlus, your lucky lottery numbers!',
    baseCost: 0,
    stackMax: 1,
    tags: ['fortune', 'toys', 'no_auction', 'no_trade'],
    namePlural: 'Fortunes',
    sellable: false,
  });
  ensureItem(PLATE_OF_BEANS, {
    label: 'Plate of Beans',
    desc: 'Just a plate of beans, as you can see.',
    baseCost: 0,
    stackMax: 1,
    tags: ['no_rube', 'no_trade'],
    namePlural: 'Plates of Beans',
    sellable: false,
  });
}

const COOKIE_ICONS = Object.freeze({
  iconic: 'assets/sprites/icons/fortune_cookie.webp',
  // OGA fortune_cookie__x1_withnote_iconic (buildState 'withnote_iconic').
  withnote: 'assets/sprites/icons/fortune_cookie_withnote.webp',
});

function sync(engine) {
  fortunes = reconcileFortunes(fortunes, countItem(engine.inv, FORTUNE_COOKIE), countItem(engine.inv, FORTUNE));
  const icon = cookieLabel(fortunes) === FORTUNE_TEXT.withNote ? COOKIE_ICONS.withnote : COOKIE_ICONS.iconic;
  if (ITEM_CATALOG[FORTUNE_COOKIE] && ITEM_CATALOG[FORTUNE_COOKIE].icon !== icon) ITEM_CATALOG[FORTUNE_COOKIE].icon = icon;
}

function publish(engine) {
  const c = fortunes.cookies;
  engine.setData?.('smallItemsLast', last);
  engine.setData?.('smallItemsCookies', `${c.filter(Boolean).length}/${c.length}`);
  engine.setData?.('smallItemsFortunes', String(fortunes.fortunes.length));
  engine.setData?.('smallItemsThink', String(thinkCount));
  engine.setData?.('smallItemsBall', ball ? 'placed' : '');
  engine.setData?.('smallItemsBallX', ball ? String(Math.round(ball.sprite && ball.plan ? ball.sprite.x : ball.x)) : '');
  engine.setData?.('smallItemsBallShared', ball && sharedBall(engine) ? '1' : '');
}

function say(engine, text) {
  if (!text) return;
  engine.pushActivity?.(text);
  engine.toast?.(text, 3200);
}

function changed(engine) {
  engine.refreshPack?.();
  engine.save?.();
  publish(engine);
}

/* ------------------------------------------------------------ fortunes */

/** fortune_cookie.js add_note: pick a written note, move its text inside. */
export function addNote(engine, noteId = null) {
  sync(engine);
  const notes = writtenCarriedNotes(engine);
  if (!notes.length) {
    say(engine, FORTUNE_TEXT.noNotes);
    return false;
  }
  const put = (id) => {
    const note = notes.find((n) => n.id === id);
    if (!note) return false;
    const out = addNoteToCookie(fortunes, note);
    if (!out.ok) {
      if (out.msg) say(engine, out.msg);
      return false;
    }
    takeCarriedNote(engine, id);
    fortunes = out.state;
    sync(engine);
    say(engine, out.msg);
    last = 'fortune_cookie:add_note';
    changed(engine);
    return true;
  };
  if (noteId || notes.length === 1) return put(noteId || notes[0].id);
  openNotePicker({ kicker: FORTUNE_TEXT.addLabel, title: 'Which note?', notes: notes.map((n) => ({ id: n.id, title: n.title })), onPick: put });
  return true;
}

/** fortune_cookie.js break_it -> replaceWith('fortune'). */
export function breakFortuneCookie(engine) {
  sync(engine);
  const out = breakCookie(fortunes);
  if (!out.ok) return false;
  removeItem(engine.inv, FORTUNE_COOKIE, 1);
  addItem(engine.inv, FORTUNE, 1);
  fortunes = out.state;
  sync(engine);
  say(engine, out.msg);
  last = 'fortune_cookie:break_it';
  changed(engine);
  return true;
}

/** fortune.js read: one card per Fortune, the newest first when there are several. */
export function readFortune(engine) {
  sync(engine);
  const list = fortunes.fortunes;
  const open = (i) => {
    const view = fortuneView(list[i]);
    openNoteView({ kicker: 'Fortune', title: view.title, body: view.body, byline: `Written by ${view.author}`, reason: view.reason, editable: false });
    engine.pushActivity?.(FORTUNE_TEXT.read);
    last = 'fortune:read';
    publish(engine);
  };
  if (!list.length) {
    openNoteView({ kicker: 'Fortune', title: FORTUNE_TEXT.readTitle, body: '', reason: FORTUNE_TEXT.readReason, editable: false });
    last = 'fortune:read';
    publish(engine);
    return true;
  }
  if (list.length === 1) open(0);
  else openNotePicker({ kicker: 'Fortune', title: 'Which fortune?', notes: list.map((f, i) => ({ id: String(i), title: f.text.slice(0, 40) })), onPick: (id) => open(Number(id)) });
  return true;
}

/* ---------------------------------------------------------------- beans */

function askOverthink(engine, prompt) {
  engine.scriptedDialogue({
    title: 'Plate of Beans',
    kicker: 'Plate of Beans',
    beats: [{ text: prompt.text, response: prompt.yes }],
    cancelable: true,
    primaryLabel: prompt.yes,
    cancelLabel: prompt.no,
    onComplete: () => answerOverthink(engine, 'ok'),
    onCancel: () => answerOverthink(engine, 'cancel'),
  });
  last = `plate_of_beans:ask:${thinkCount}`;
  publish(engine);
}

/** plate_of_beans.js modal_callback. */
export function answerOverthink(engine, value) {
  const out = overthinkAnswer(thinkCount, value);
  thinkCount = out.count;
  clearTimeout(thinkTimer);
  thinkTimer = null;
  if (out.next) {
    thinkTimer = setTimeout(() => {
      thinkTimer = null;
      if (countItem(engine.inv, PLATE_OF_BEANS) < 1) return;
      askOverthink(engine, out.next);
    }, out.next.delayMs);
  }
  last = `plate_of_beans:${value === 'ok' ? 'yes' : 'no'}:${thinkCount}`;
  publish(engine);
  return out;
}

export function overthink(engine) {
  if (countItem(engine.inv, PLATE_OF_BEANS) < 1) return false;
  clearTimeout(thinkTimer);
  thinkTimer = null;
  askOverthink(engine, overthinkPrompt());
  return true;
}

/** main.js /beans: pc.createItemFromFamiliar('plate_of_beans', 1). */
export function runChatCommand(engine, text) {
  const cmd = chatCommand(text);
  if (!cmd) return null;
  for (const [cls, n] of Object.entries(cmd.give)) addItem(engine.inv, cls, n);
  const p = engine.player;
  if (p) engine.floatText?.(p.x, p.y - 100, '+1 Plate of Beans', 0xffd36b);
  last = `chat:${cmd.command}`;
  changed(engine);
  return true;
}

/* ----------------------------------------------------------------- ball */

function clearBall(engine) {
  if (!ball) return;
  engine?.unregister?.(ball.target);
  if (ball.sprite && !ball.sprite.destroyed) ball.sprite.destroy();
  ball = null;
}

function groundAt(engine, x, refY) {
  const y = nearestSurfaceY(engine.platforms, x, refY);
  return Number.isFinite(y) ? y : refY;
}

/** The street's Ball home in screen pixels (small-items.js BALL_STREETS). */
function ballHome(street) {
  const row = ballStreet(street?.tsid);
  if (!row?.home || !street?.bounds) return null;
  return worldToScreen(street, row.home.x, row.home.y);
}

function spawnBall(engine, point, { persist = true, tsid = '' } = {}) {
  const { PIXI } = engine;
  if (!PIXI || !engine.entityLayer || !point) return;
  loader ||= createSheetLoader(PIXI);
  // A QA ball (smallitemdemo=ball) lives in a throwaway slot.
  const slot = persist ? engine.streetSlot(SMALL_ITEMS_FEATURE_ID) : {};
  // The first placement sticks (the street slot), so the Ball waits where you left it.
  if (slot.ballX == null || !Number.isFinite(Number(slot.ballX))) {
    slot.ballX = Math.round(point.x);
    slot.ballY = Math.round(point.y);
    if (persist) engine.save?.();
  }
  // A ball left in the old end trap (40 px from the end) comes out to where you can get behind it.
  const { minX, maxX } = ballBounds(engine.worldW || Number(slot.ballX) + BALL_HIT.distance);
  const x = Math.max(minX, Math.min(maxX, Number(slot.ballX)));
  const y = groundAt(engine, x, Number(slot.ballY));
  const sprite = new PIXI.AnimatedSprite([PIXI.Texture.EMPTY]);
  standOnFeet(sprite);
  sprite.x = x;
  sprite.y = y - BALL_HIT.draw.lift;
  sprite.width = BALL_HIT.draw.w;
  sprite.height = BALL_HIT.draw.h;
  sprite.zIndex = itemZ(BALL, 2);
  sprite.eventMode = 'static';
  sprite.cursor = 'pointer';
  engine.entityLayer.addChild(sprite);
  const target = engine.register({ classId: BALL, featureId: SMALL_ITEMS_FEATURE_ID, label: 'Ball', sprite });
  ball = { sprite, target, x, y, plan: null, frame: 0, slot, tsid, lift: 0 };
  loader.load(BALL_SHEET).then(() => {
    if (!ball || ball.sprite !== sprite || sprite.destroyed) return;
    const frames = loader.frames(BALL_SHEET);
    if (!frames.length) return;
    sprite.textures = frames;
    sprite.width = BALL_HIT.draw.w;
    sprite.height = BALL_HIT.draw.h;
    sprite.animationSpeed = pixiSpeed(24);
    sprite.play();
  });
  // Online the server's word may have come while the street loaded.
  const leg = mp.legs.get(tsid);
  if (leg) applyLeg(engine, leg);
}

/* ------------------------------------------------------- ball online */

function liveClient(engine) {
  return engine?.mode === 'multiplayer' ? engine.query?.('realtimeClient') || null : null;
}

/** Online with a server that keeps this street's ball (it sent ball_state or ball_kicked here). */
function sharedBall(engine) {
  const c = liveClient(engine);
  return Boolean(c && c.state === 'online' && ball?.tsid && mp.legs.has(ball.tsid));
}

function serverNow() {
  return Date.now() + (mp.offset || 0);
}

/** How high a flight may go: under the street's top (y 0). */
function ballCeiling(y) {
  return Math.max(0, y - BALL_HIT.draw.h - BALL_HIT.draw.lift);
}

/** Draw a flight (or a rest) the server sent. */
function applyLeg(engine, leg) {
  if (!ball || ball.sprite?.destroyed) return;
  const plan = ballPlanFromLeg(leg, {
    gravity: engine.query?.('streetGravity', engine) ?? undefined,
    maxLift: ballCeiling(ball.y),
    lift0: ball.plan ? ball.lift : 0,
  });
  const now = serverNow();
  if (!plan || now >= plan.t0 + plan.ms) {
    // At rest (or it landed before this page heard): where the server has it.
    const x = Number.isFinite(Number(leg.x1)) && Number(leg.ms) > 0 ? Number(leg.x1) : Number(leg.x0);
    if (!Number.isFinite(x)) return;
    ball.plan = null;
    ball.lift = 0;
    ball.x = x;
    ball.y = groundAt(engine, x, ball.y);
    ball.sprite.x = x;
    ball.sprite.y = ball.y - BALL_HIT.draw.lift;
    publish(engine);
    return;
  }
  ball.plan = plan;
  ball.fromY = groundAt(engine, plan.from, ball.y);
  ball.toY = groundAt(engine, plan.to, ball.y);
  last = `ball:hit:${plan.dir > 0 ? 'right' : 'left'}`;
  publish(engine);
}

function takeLeg(engine, msg) {
  if (Number(msg?.now) > 0) mp.offset = clockOffset(mp.clock, Number(msg.now), Date.now());
  const tsid = String(msg?.street || '');
  if (!ballStreet(tsid)) return;
  const leg = { x0: Number(msg.x0), x1: Number(msg.x1), t0: Number(msg.t0) || 0, ms: Number(msg.ms) || 0, dir: Number(msg.dir) < 0 ? -1 : 1 };
  if (!Number.isFinite(leg.x0)) return;
  mp.legs.set(tsid, leg);
  if (ball && ball.tsid === tsid) applyLeg(engine, leg);
}

/** Listen from the first frame online (a ball_state may come before the street's first tick). */
function watchBall(engine) {
  const c = liveClient(engine);
  if (c === mp.client) return;
  for (const off of mp.offs) off?.();
  mp = { client: c, offs: [], clock: [], offset: 0, legs: new Map() };
  if (!c?.on) return;
  mp.offs.push(c.on('msg:ball_state', (msg) => takeLeg(engine, msg)));
  mp.offs.push(c.on('msg:ball_kicked', (msg) => takeLeg(engine, msg)));
}

/* ------------------------------------------------------------- ball hit */

/** Where the ball is drawn now (in flight, its pose). */
function ballNowX() {
  return ball?.plan ? ball.sprite.x : ball?.x;
}

/** ball.js verbs.hit (offered always: the source's verb has no conditions, so a flying ball can be hit). */
export function hitBall(engine) {
  if (!ball || ball.sprite?.destroyed) return false;
  const p = engine.player;
  const fromX = ballNowX();
  const dir = ballKickDir(fromX, p?.x, p?.facing);
  // You turn to the ball (standing on it you already face the way it goes).
  if (p) p.facing = dir > 0 ? 'right' : 'left';
  const c = liveClient(engine);
  if (sharedBall(engine)) {
    // Online the ball is the street's: the server sends everyone (you too) the flight.
    if (c.send(BALL_KICK, { dir })) {
      last = `ball:kick:${dir > 0 ? 'right' : 'left'}`;
      publish(engine);
      return true;
    }
  }
  if (ball.tsid && mp.legs.has(ball.tsid) && sharedOffline(c)) {
    // G1306: a shared ball is not hit on this page's own rules while the street is not live.
    engine.toast?.(offlineLine(c), 2400);
    return true;
  }
  // #737: it flies by the street's gravity (features/location-events-feature.js streetGravity; normal
  // when the street has none) and stays under the street's top (y 0). Solo it is your own ball.
  const plan = planBallHit(fromX, p?.x, {
    ...ballBounds(engine.worldW || fromX + 400),
    gravity: engine.query?.('streetGravity', engine) ?? undefined,
    maxLift: ballCeiling(ball.y),
    dir,
    lift0: ball.plan ? ball.lift : 0,
  });
  if (ball.plan) {
    ball.x = fromX;
    ball.y = groundAt(engine, fromX, ball.y);
  }
  ball.plan = plan;
  ball.frame = 0;
  ball.fromY = ball.y;
  ball.toY = groundAt(engine, plan.to, ball.y);
  last = `ball:hit:${plan.dir > 0 ? 'right' : 'left'}`;
  publish(engine);
  return true;
}

function tickBall(dtMs, engine) {
  if (!ball?.plan || ball.sprite.destroyed) return;
  if (ball.plan.ms > 0) {
    // The server's flight, on the server's clock.
    ball.frame = ((serverNow() - ball.plan.t0) / ball.plan.ms) * ball.plan.frames;
  } else {
    ball.frame += Math.max(0.25, Math.min(3, dtMs / (1000 / 60)));
  }
  const pose = ballHitPose(ball.plan, ball.frame);
  const t = Math.max(0, Math.min(1, ball.frame / ball.plan.frames));
  const restY = ball.fromY + (ball.toY - ball.fromY) * t;
  ball.lift = pose.lift;
  ball.sprite.x = pose.x;
  ball.sprite.y = restY - BALL_HIT.draw.lift - pose.lift;
  if (pose.done) {
    const online = ball.plan.ms > 0;
    ball.x = ball.plan.to;
    ball.y = ball.toY;
    ball.plan = null;
    ball.lift = 0;
    if (!online) {
      ball.slot.ballX = Math.round(ball.x);
      ball.slot.ballY = Math.round(ball.y);
      engine.save?.();
    }
    publish(engine);
  }
}

/* ----------------------------------------------------------------- demo */

function setupDemo(engine) {
  const demo = engine.param?.('smallitemdemo');
  if (demoDone || !demo) return;
  demoDone = true;
  const auto = engine.param?.('smallitemautoplay') === '1';
  if (demo === 'fortune') {
    addItem(engine.inv, FORTUNE_COOKIE, 1);
    giveCarriedNote(engine, { title: 'For you', body: 'You will find a Piggy where you least expect one.', lastEditor: 'player' });
    sync(engine);
    changed(engine);
    if (auto) {
      setTimeout(() => addNote(engine), 900);
      setTimeout(() => breakFortuneCookie(engine), 1800);
      setTimeout(() => readFortune(engine), 2700);
    }
  } else if (demo === 'beans') {
    if (auto) {
      setTimeout(() => {
        const input = document.getElementById('local-chat-input');
        const form = document.getElementById('local-chat-form');
        if (input && form) {
          input.value = BEANS_TEXT.command;
          form.requestSubmit();
        } else runChatCommand(engine, BEANS_TEXT.command);
      }, 900);
      setTimeout(() => overthink(engine), 1600);
      setTimeout(() => answerOverthink(engine, 'ok'), 2400);
    }
  } else if (demo === 'axe') {
    // Class Axe QA (pair with &wooddemo=1&woodreset=1): only the axe in the pack.
    setTimeout(() => {
      engine.inv.hatchet = 0;
      engine.inv.class_axe = Math.max(1, engine.inv.class_axe || 0);
      last = 'class_axe:demo';
      changed(engine);
    }, 400);
  } else if (demo === 'ball') {
    const p = engine.player;
    clearBall(engine);
    if (p) spawnBall(engine, { x: p.x + 120, y: p.y }, { persist: false, tsid: '' });
    if (auto) setTimeout(() => hitBall(engine), 1500);
  }
}

/* -------------------------------------------------------------- feature */

export const smallItemsFeature = {
  id: SMALL_ITEMS_FEATURE_ID,

  placementGroups(population, street) {
    if (!street || !ballStreet(street.tsid)) return [];
    return [{ key: BALL_GROUP, count: 1, clearance: 60 }];
  },

  onStreetEnter(street, engine) {
    ensureItems();
    clearBall(engine);
    watchBall(engine);
    if (street && ballStreet(street.tsid) && !engine.transientInstance?.()) {
      // Its home (BALL_STREETS); the planner's group stays only to keep that room on the street.
      const tsid = String(street.tsid);
      spawnBall(engine, ballHome(street) || engine.placement(BALL_GROUP)[0], { tsid });
    }
    sync(engine);
    setupDemo(engine);
    publish(engine);
  },

  onStreetClear(engine) {
    clearBall(engine);
  },

  onTick(dtMs, now, engine) {
    watchBall(engine);
    tickBall(dtMs, engine);
  },

  verbsFor(target) {
    if (target?.classId !== BALL || target.featureId !== SMALL_ITEMS_FEATURE_ID) return null;
    // ball.js verbs.hit: no conditions (offered while it flies), and an instant handler.
    return [{ id: BALL_HIT.verb, label: BALL_HIT.label, tooltip: BALL_HIT.tooltip, enabled: true, reason: '', durationMs: 0 }];
  },

  /**
   * #1055: whether the `n` copies about to leave the pack for a Storage Display Box keep words a box
   * cannot (js/home-decor.js DISPLAY_LOSES): a Fortune Cookie with a note in it (the filled ones outlive
   * the empty ones, small-items.js reconcileFortunes, so only when more go than are empty), a Fortune
   * (its text; the last ones go). Null for any other class.
   */
  boxLosesOwn(cls, n, engine) {
    if (cls !== FORTUNE_COOKIE && cls !== FORTUNE) return null;
    sync(engine);
    const k = Math.max(1, Math.floor(Number(n) || 1));
    if (cls === FORTUNE_COOKIE) return fortunes.cookies.filter(Boolean).length > fortunes.cookies.length - k || null;
    return fortunes.fortunes.slice(-k).some((f) => Boolean(f?.text)) || null;
  },

  runVerb(target, verbId, engine) {
    if (target?.classId !== BALL || target.featureId !== SMALL_ITEMS_FEATURE_ID) return false;
    if (verbId === 'hit') hitBall(engine);
    return true;
  },

  packVerbs(classTsid, engine) {
    if (classTsid === FORTUNE_COOKIE) {
      if (countItem(engine.inv, FORTUNE_COOKIE) < 1) return [];
      sync(engine);
      return cookieVerbs(fortunes, writtenCarriedNotes(engine).length);
    }
    if (classTsid === FORTUNE) {
      return [{ id: 'read', label: FORTUNE_TEXT.readLabel, tooltip: FORTUNE_TEXT.readTooltip, enabled: true, reason: '', primary: true }];
    }
    if (classTsid === PLATE_OF_BEANS) {
      return [{ id: 'overthink', label: BEANS_TEXT.label, tooltip: BEANS_TEXT.tooltip, enabled: true, reason: '' }];
    }
    return [];
  },

  runPackVerb(classTsid, verbId, engine) {
    if (classTsid === FORTUNE_COOKIE && verbId === 'break_it') return breakFortuneCookie(engine) || true;
    if (classTsid === FORTUNE_COOKIE && verbId === 'add_note') return addNote(engine) || true;
    if (classTsid === FORTUNE && verbId === 'read') return readFortune(engine);
    if (classTsid === PLATE_OF_BEANS && verbId === 'overthink') return overthink(engine) || true;
    return false;
  },

  /** fortune_cookie.js getLabel. */
  itemDisplayName(classTsid) {
    if (classTsid !== FORTUNE_COOKIE) return null;
    const label = cookieLabel(fortunes);
    return label ? { label, kind: 'Fortune Cookie' } : null;
  },

  /** game.js local chat: a slash command a feature answers (main.js doChatCommand). */
  chatCommand(text, engine) {
    return runChatCommand(engine, text);
  },

  save() {
    return { version: 1, cookies: fortunes.cookies, fortunes: fortunes.fortunes };
  },

  restore(slice) {
    fortunes = normalizeFortuneState(slice || {});
  },

  /** Tests. */
  _state() {
    return { fortunes, thinkCount, last, ball, ballLegs: mp.legs };
  },
  _reset() {
    fortunes = normalizeFortuneState({});
    thinkCount = 0;
    clearTimeout(thinkTimer);
    thinkTimer = null;
    last = '';
    ball = null;
    for (const off of mp.offs) off?.();
    mp = { client: null, offs: [], clock: [], offset: 0, legs: new Map() };
    demoDone = false;
  },
};
