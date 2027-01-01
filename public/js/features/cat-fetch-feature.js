/**
 * Fetch with the giant cat in the world (I1393; the rules and what Glitch had: js/cat-fetch.js, the cat drawn to
 * move: js/cat-fetch-view.js).
 *
 *  - On the Giant Living Room the scenery's cat and tennis ball are taken out (prepareStreet) and drawn here.
 *  - Ball: Pick up puts it over your head, where it sways as the Great Hog Haul's Piggy does (hog-haul-mp-feature
 *    drawCarry); Put it down leaves it where you stand.
 *  - Cat: Give it the ball, up on the table or the sofa; Pet purrs, for you alone.
 *  - Online the ball and the cat are the street's (cat_fetch.go): every page draws the server's state on the
 *    server's clock. With a server from before the cat they lie there as scenery, and say so. Solo they are yours.
 *  - Carrying ends when you leave the street.
 *
 * QA: ?streetdemo=GA9S04AB15F3H53. window.groddleCatFetch (qa-gate): state(), act(pick|drop|give|pet), skip(ms) (solo).
 * Canvas: catFetch (mode), catFetchPose, catFetchThrows, catFetchBallX, catFetchLast.
 */
import { avatarHitBox } from '../reach.js?v=1cb48301';
import { clockOffset } from '../street-creatures.js?v=e5e32d32';
import { getGameDayKey } from '../game-day.js?v=fbd5cf0d';
import { reducedMotion } from '../furniture-anim-core.js?v=940ad4a7';
import { shiftMetabolic } from '../metabolics.js?v=48f784bf';
import { landingY, nearestSurfaceY } from '../walk-surface.js?v=b3938bb1';
import { offlineLine } from '../online-request.js?v=5fa7a635';
import { onLoaded, textureFromUrl } from '../textures.js?v=11bd5173';
import { exposeQA } from '../qa-gate.js?v=49b01be4';
import { createCatView } from '../cat-fetch-view.js?v=ed7be268';
import {
  CAT_FETCH,
  CAT_FETCH_DECOS,
  CAT_FETCH_ID,
  CAT_FETCH_LINES as LINES,
  CAT_FETCH_NAPPED,
  CAT_FETCH_STREET,
  ballPose,
  byTheCat,
  canPick,
  catPose,
  givenPose,
  restState,
  soloDrop,
  soloDue,
  soloGive,
  soloPick,
  stateFromMsg,
  throwMood,
} from '../cat-fetch.js?v=0bd67d82';

const BALL_ART = 'assets/sprites/cat-fetch/ball.webp';
const BALL_PX = 46;
/** How far over the feet the carried ball sits: on the hair, over the hit box's top. */
const OVER_BOX = 16;
const BALL_HIT = 60;
/** Held, its box comes down to your head, so that Enter finds it (js/reach.js bodyReachDistance). */
const HELD_BELOW = 40;
// Under the player at rest (normal items), over everybody in the air, in the foremost holder on a head (js/item-bands.js).
const BALL_Z = Object.freeze({ rest: 34, air: 52, held: 60 });
const SYNC_MS = 5000;
const SYNC_TRIES = 3;

let state = restState();
let heard = false; // online: the server has said where the ball is on this visit
let client = null;
let offs = [];
let clock = [];
let offset = 0;
let syncAt = 0;
let syncs = 0;
let moodDay = null;
let view = null; // { cat, catTarget, ball, ballTarget, pose }
let last = '';
let skipped = 0;

const multiplayer = (engine) => engine?.mode === 'multiplayer';
const isHere = (tsid) => String(tsid || '').slice(1) === CAT_FETCH_STREET.slice(1);
const liveClient = (engine) => (multiplayer(engine) ? engine.query?.('realtimeClient') || null : null);
const myId = (engine) => (multiplayer(engine) ? Number(client?.me?.id) || 0 : 1);
const clockNow = (engine) => Date.now() + (multiplayer(engine) ? offset : skipped);
const mine = (engine) => state.mode === 'held' && state.by === myId(engine) && myId(engine) > 0;
/** Whether an act can be taken now: solo always, online once the server has spoken. */
const open = (engine) => !multiplayer(engine) || (heard && liveClient(engine)?.state === 'online');

function floorFor(engine) {
  return (x, y) => {
    const home = Math.abs(y - CAT_FETCH.home.y) < 1;
    const at = home ? null : landingY(engine.platforms, x, y - 4);
    return at ?? nearestSurfaceY(engine.platforms, x, y) ?? y;
  };
}

function note(engine, what) {
  last = what;
  engine.setData?.('catFetchLast', what);
}

function say(engine, text, effects = null) {
  if (!text) return;
  engine.toast?.(text, 3000);
  engine.pushActivity?.(effects ? { base: text.replace(/\.$/, ''), effects } : text);
}

/* ---------------------------------------------------------------- what happened */

/** A state and what led to it, from the server or solo's own reducer. */
function take(engine, what, next, who) {
  const threw = what === 'throw' ? Math.max(1, next.throws) : 0;
  state = next;
  if (view) view.pose = null;
  const me = myId(engine);
  if (what === 'pick' && who === me) {
    say(engine, LINES.got);
    engine.playSfx?.('pickup', { volume: 0.7 });
  } else if (what === 'drop' && who === me) {
    engine.playSound?.('ITEM_DROP', { volume: 0.5 });
  } else if (what === 'give' && who === me) {
    say(engine, LINES.give1[Math.min(next.throws, LINES.give1.length - 1)]);
  } else if (what === 'throw') {
    engine.playSound?.('FLYING_KITTY_MEW', { volume: 0.45 });
    if (who === me) paid(engine, threw);
  } else if (what === 'nap') {
    engine.playSound?.('FLYING_KITTY_PURR', { volume: 0.5 });
    if (next.round.includes(me)) {
      say(engine, LINES.nap);
      engine.achievement?.(CAT_FETCH_NAPPED, 1);
      engine.save?.();
    }
  } else if (what === 'roll') {
    engine.toast?.(LINES.rolled, 3000);
  } else if (what === 'home' && who === me) {
    say(engine, LINES.lost);
  }
  note(engine, `${what}:${who || 0}`);
  draw(engine, 0);
}

/** Your throw: a little mood, for the day's first few. */
function paid(engine, n) {
  const day = throwMood(moodDay, getGameDayKey());
  moodDay = day.slice;
  const got = day.mood && engine.pc ? Math.round(shiftMetabolic(engine.pc, 'mood', day.mood)) : 0;
  say(engine, LINES.thrown[Math.min(n, LINES.thrown.length) - 1], got ? { mood: got } : null);
  if (got) engine.updateHud?.();
  engine.save?.();
}

/* ----------------------------------------------------------------------- online */

function watch(engine) {
  const c = liveClient(engine);
  if (c === client) return;
  for (const off of offs) off?.();
  offs = [];
  clock = [];
  offset = 0;
  client = c;
  heard = false;
  if (!c?.on) return;
  offs.push(c.on('msg:fetch_state', (msg) => {
    if (!isHere(msg?.street) || String(msg.street) !== String(engine.streetTsid || msg.street)) return;
    const next = stateFromMsg(msg);
    if (!next) return;
    if (Number(msg.now) > 0) offset = clockOffset(clock, Number(msg.now), Date.now());
    heard = true;
    take(engine, String(msg.what || 'join'), next, next.by);
  }));
}

/* ------------------------------------------------------------------------- acts */

function act(engine, what) {
  const p = engine.player;
  if (!p) return false;
  if (what === 'pet') {
    view?.cat.twitch();
    engine.playSound?.('FLYING_KITTY_PURR', { volume: 0.5 });
    say(engine, LINES.purr);
    note(engine, 'pet');
    return true;
  }
  if (!open(engine)) {
    engine.toast?.(offlineLine(liveClient(engine)), 2400);
    return false;
  }
  if (multiplayer(engine)) return Boolean(client.send(`fetch_${what}`, {}));
  const now = clockNow(engine);
  if (what === 'pick' && state.mode === 'free') take(engine, 'pick', soloPick(state, 1, now), 1);
  else if (what === 'drop' && mine(engine)) take(engine, 'drop', soloDrop(state, p.x, p.y, now), 1);
  else if (what === 'give' && mine(engine) && byTheCat(p.x, p.y)) take(engine, 'give', soloGive(state, p.x, p.y, now), 1);
  else return false;
  return true;
}

/* ------------------------------------------------------------------------ world */

function clear(engine) {
  if (!view) return;
  engine.unregister?.(view.catTarget);
  engine.unregister?.(view.ballTarget);
  for (const root of [view.cat.root, view.ball]) if (!root.destroyed) root.destroy({ children: true });
  view = null;
}

function spawn(engine) {
  clear(engine);
  const { PIXI } = engine;
  if (!PIXI || !engine.entityLayer) return;
  const cat = createCatView(PIXI, { ballUrl: BALL_ART });
  cat.still = reducedMotion();
  cat.root.zIndex = 2;
  cat.root._promptLift = 150;
  const ball = new PIXI.Container();
  const tex = textureFromUrl(BALL_ART);
  const skin = new PIXI.Sprite(tex);
  skin.anchor.set(0.5);
  skin.y = -BALL_PX / 2;
  onLoaded(tex, () => {
    skin.width = BALL_PX;
    skin.height = BALL_PX;
  }, { owner: skin });
  ball.addChild(skin);
  ball.skin = skin;
  ball._worldHitW = 62;
  ball._worldHitH = BALL_HIT;
  engine.entityLayer.addChild(cat.root);
  engine.entityLayer.addChild(ball);
  const common = { featureId: CAT_FETCH_ID, subtitle: '' };
  view = {
    cat,
    ball,
    pose: null,
    // Its own verbs say when you are too low (byTheCat): the sofa's lines are between it and the table, and nothing walks to a cat.
    catTarget: engine.register({ ...common, classId: 'giant_cat', label: LINES.cat, sprite: cat.root, reachAnywhere: true }),
    ballTarget: engine.register({ ...common, classId: 'giant_cat_ball', label: LINES.ball, sprite: ball }),
  };
  draw(engine, 0);
}

/** Where whoever holds the ball is drawn: { x, y } of their feet and their size, or null. */
function carrier(engine) {
  if (state.mode !== 'held') return null;
  if (mine(engine)) return engine.player ? { x: engine.player.x, y: engine.player.y, k: engine.query?.('avatarBodyScale', engine) ?? 1 } : null;
  const root = engine.query?.('remoteAvatar', state.by);
  if (root) return { x: root.x, y: root.y, k: 1 };
  const p = (client?.players || []).find((q) => q.id === state.by);
  return p ? { x: p.x, y: p.y, k: 1 } : null;
}

function draw(engine, dtMs) {
  if (!view || view.ball.destroyed) return;
  const now = clockNow(engine);
  const { ball, cat, ballTarget, catTarget } = view;
  const by = carrier(engine);
  const name = catPose(state, now, by ? by.x : null);
  const keeps = state.mode === 'nap' || (state.mode === 'give' && name === 'pleased');
  let p = null;
  let z = BALL_Z.rest;
  if (by) {
    p = { x: by.x, y: avatarHitBox(by.x, by.y, by.k).top - OVER_BOX * by.k, turn: cat.still ? 0 : Math.sin(Date.now() / 240) * 0.14 };
    z = BALL_Z.held;
  } else if (state.mode === 'give') {
    p = givenPose(state, now);
  } else if (state.mode === 'free') {
    // A ball at rest is placed once (view.pose), not looked for under the floor every frame.
    p = view.pose || ballPose(state, now, floorFor(engine));
    if (p.moving) z = BALL_Z.air;
    else view.pose = p;
  }
  ball.visible = Boolean(p) && !keeps;
  if (p) {
    ball.x = p.x;
    ball.y = p.y;
    ball.skin.rotation = p.turn;
    if (ball.zIndex !== z) ball.zIndex = z;
  }
  const me = engine.player;
  const nearCat = Boolean(me && byTheCat(me.x, me.y));
  ballTarget.absent = !ball.visible || state.mode === 'give' || (state.mode === 'held' && !mine(engine));
  // Over your own head it is never behind a floor (the sofa's edge runs between your feet and it).
  ballTarget.reachAnywhere = mine(engine);
  ball._worldHitBelow = mine(engine) ? HELD_BELOW : 0;
  ball._worldHitH = BALL_HIT + ball._worldHitBelow;
  // By the cat with the ball, Enter takes the ball over your head (it can be given from there); the cat is still there for a click.
  catTarget.clickOnly = nearCat && mine(engine);
  cat.step(dtMs, name, p || { x: CAT_FETCH.paw.x + 60, y: CAT_FETCH.paw.y }, { keeps });
  engine.setData?.('catFetch', state.mode);
  engine.setData?.('catFetchPose', name);
  engine.setData?.('catFetchThrows', String(state.throws));
  engine.setData?.('catFetchBallX', p ? String(Math.round(p.x)) : '');
}

const verb = (id, label, tooltip, enabled = true, reason = '') => ({ id, label, tooltip, enabled, reason: enabled ? '' : reason, energy: 0, durationMs: 0 });

export const catFetchFeature = {
  id: CAT_FETCH_ID,

  init(engine) {
    exposeQA('groddleCatFetch', {
      state: () => ({ ...state, heard, pose: view?.cat.pose, last, ball: view ? { x: view.ball.x, y: view.ball.y, visible: view.ball.visible } : null }),
      act: (what) => act(engine, what),
      skip: (ms) => {
        if (!multiplayer(engine)) skipped += Number(ms) || 0;
      },
    });
  },

  /** The scenery's cat and ball make room for these. */
  prepareStreet(street) {
    if (!isHere(street?.tsid)) return;
    for (const layer of street.layers || []) {
      if (layer.decos?.some((d) => CAT_FETCH_DECOS.includes(d.sprite))) layer.decos = layer.decos.filter((d) => !CAT_FETCH_DECOS.includes(d.sprite));
    }
  },

  onStreetEnter(street, engine) {
    watch(engine);
    if (!isHere(street?.tsid)) return;
    spawn(engine);
  },

  onStreetClear(engine) {
    clear(engine);
    state = restState();
    heard = false;
    syncAt = 0;
    syncs = 0;
    skipped = 0;
  },

  onTick(dtMs, now, engine) {
    watch(engine);
    if (!view) return;
    if (multiplayer(engine)) {
      // A state sent before this page listened is asked for again.
      if (!heard && syncs < SYNC_TRIES && liveClient(engine)?.state === 'online' && now - syncAt > SYNC_MS) {
        syncAt = now;
        syncs += 1;
        client.send('fetch_sync', {});
      }
    } else {
      const due = soloDue(state, clockNow(engine));
      if (due) take(engine, due.what, due.state, due.by ?? state.by);
    }
    draw(engine, dtMs);
  },

  verbsFor(target, engine) {
    if (!view || target?.featureId !== CAT_FETCH_ID) return null;
    const ready = open(engine);
    const wait = ready ? '' : offlineLine(liveClient(engine));
    const p = engine.player;
    const up = Boolean(p && byTheCat(p.x, p.y));
    const mineVerbs = [verb('give', target === view.ballTarget ? LINES.giveBall : LINES.give, LINES.giveTip, ready && up, wait || LINES.climb), verb('drop', LINES.drop, LINES.dropTip, ready, wait)];
    if (target === view.ballTarget) {
      if (mine(engine)) return mineVerbs;
      if (state.mode !== 'free') return [verb('pick', LINES.pickBall, LINES.pickTip, false, state.mode === 'held' ? LINES.other(state.name) : LINES.busy)];
      const near = Boolean(p && canPick(state, clockNow(engine), p.x, p.y, view.ball.y));
      return [verb('pick', LINES.pickBall, LINES.pickTip, ready && near, wait || LINES.far)];
    }
    const pet = verb('pet', LINES.pet, LINES.petTip, up, LINES.climb);
    return mine(engine) ? [...mineVerbs, pet] : [pet];
  },

  runVerb(target, verbId, engine) {
    if (!view || target?.featureId !== CAT_FETCH_ID) return false;
    act(engine, verbId);
    return true;
  },

  save() {
    return moodDay ? { mood: moodDay } : {};
  },

  restore(slice) {
    const m = slice?.mood;
    moodDay = m && typeof m.day === 'string' && Number(m.n) >= 0 ? { day: m.day, n: Math.floor(Number(m.n)) } : null;
  },

  /** Tests. */
  _state: () => ({ state, heard, view, moodDay, last }),
};
