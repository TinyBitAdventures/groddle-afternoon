/**
 * Everybody on the street sees who comes to visit (I829, Austin 2026-12-26; the rules, the words and
 * what Glitch did are js/street-visitors.js). Online only, one mechanism for the Rube, a Juju Bandit,
 * the AFLC mail Frog and the Smuggler:
 *
 *  - yours: the feature that runs a visitor answers `streetVisitors()` with where it stands and what
 *    it is doing; this one tells the server on a change (groddle-afternoon-server visitors.go).
 *  - the others': drawn from the same sheets, not solid, with the Talk to row the source gave other
 *    players. Nothing else can be done with one: no trade, gift, quest or reward is reachable from it,
 *    and its class (street_visitor) is none any other feature knows.
 *
 * A server without visitors.go never sends the `visitors` frame, so nothing is sent to it; an older
 * game ignores the three kinds. A player you block has no visitors here (nor yours there: the server).
 *
 * Canvas: streetVisitors (id:kind:clip:x,y of the others' visitors drawn here), streetVisitorsSent.
 */

import {
  VISITORS,
  VISITOR_CLASS,
  createVisitorBook,
  createVisitorSender,
  visitorLine,
  visitorLineMs,
  visitorVerbs,
} from '../street-visitors.js?v=9ef3e39b';
import { COURIER } from '../mail-courier.js?v=7c89de1f';
import { createTrack, pushSample, sampleTrack } from '../realtime-client.js?v=fd0f7a47';
import { sharedStreet } from '../shared-street.js?v=576f48a9';
import { isLoaded } from '../textures.js?v=b452b019';
import { rubeVisitorArt } from './rube-feature.js?v=89c775ed';
import { jujuVisitorArt } from './juju-bandits-feature.js?v=817ccd9a';
import { frogVisitorArt } from './mail-courier-feature.js?v=7e2c99c8';
import { smugglerVisitorArt } from './smuggling-feature.js?v=fcb7a155';

export const STREET_VISITORS_FEATURE_ID = 'street-visitors';
const ART = { rube: rubeVisitorArt, juju: jujuVisitorArt, frog: frogVisitorArt, smuggler: smugglerVisitorArt };
/** Drawn this much later than the realtime track's own delay: their places come each 150 ms, not each 100. */
const LATE_MS = 100;

const book = createVisitorBook();
const sender = createVisitorSender();
/** The others' visitors drawn here: key -> { v, sprite, body, talker, target, track, clip, out, line }. */
const drawn = new Map();
let client = null;
let offs = [];
let frames = 0;
let published = '';

const clock = () => performance.now();

/** The body a bubble sits on (juju-bandits-feature spawn: a body, not its 254 px frame). */
function bodyFor(engine, v) {
  const { PIXI } = engine;
  const body = new PIXI.Container();
  body.eventMode = 'none';
  body.addChild(new PIXI.Graphics().rect(-28, -76, 56, 76).fill({ color: 0xffffff, alpha: 0.001 }));
  body.position.set(v.x, v.y);
  engine.entityLayer.addChild(body);
  return body;
}

function draw(engine, v) {
  const { PIXI } = engine;
  const def = VISITORS[v.kind];
  const sprite = new PIXI.AnimatedSprite([PIXI.Texture.EMPTY]);
  sprite.position.set(v.x, v.y);
  sprite.visible = false; // until its sheet is here
  if (def.hit) {
    sprite._worldHitW = def.hit.w;
    sprite._worldHitH = def.hit.h;
  }
  engine.entityLayer.addChild(sprite);
  const d = { v, sprite, body: null, talker: null, target: null, track: createTrack(pose(v), clock()), clip: '', look: '', out: null, line: null };
  if (def.talk) {
    d.target = engine.register({ classId: VISITOR_CLASS, featureId: STREET_VISITORS_FEATURE_ID, label: def.label, subtitle: def.subtitle, sprite });
    d.talker = d.target;
  } else {
    // The Juju Bandit had no verb: nothing to click, as your own.
    d.body = bodyFor(engine, v);
    d.talker = { sprite: d.body, label: def.label };
  }
  drawn.set(v.key, d);
  return d;
}

const pose = (v) => ({ x: v.x, y: v.y, dir: v.dir, anim: v.clip });

function undraw(engine, key) {
  const d = drawn.get(key);
  if (!d) return;
  drawn.delete(key);
  engine.closeSay?.(d.talker, { now: true });
  if (d.target) engine.unregister?.(d.target);
  for (const obj of [d.sprite, d.body]) {
    if (!obj || obj.destroyed) continue;
    obj.parent?.removeChild(obj);
    obj.destroy({ children: true });
  }
}

function speak(engine, d, say, item = '') {
  const text = visitorLine(d.v.kind, say, d.v.name, item);
  if (text) engine.say?.(d.talker, text, visitorLineMs(d.v.kind, say));
}

/** A frame about one of them: its new place, its clip, its line. */
function heard(engine, v) {
  const d = drawn.get(v.key);
  if (!d) return;
  // Back again before its way out had played: it starts afresh.
  if (d.out) return undraw(engine, v.key);
  const was = d.v;
  d.v = v;
  pushSample(d.track, pose(v), clock());
  const sound = VISITORS[v.kind].sounds?.[v.clip];
  if (sound && was.clip !== v.clip) engine.playSound?.(sound, { volume: 0.5 });
  if (v.say) speak(engine, d, v.say, v.item);
}

/** visitor_gone: ended, it goes at once (its way out was played); its player gone, it plays it now. */
function leave(engine, v) {
  const d = drawn.get(v.key);
  if (!d || d.out) return;
  if (v.gone === 'done') return undraw(engine, v.key);
  // Nobody left to call to.
  engine.closeSay?.(d.talker);
  const now = clock();
  const out = VISITORS[v.kind].out(d.v);
  // Already on its way out: it only finishes.
  d.out = { ...out, steps: VISITORS[v.kind].ending(d.v) ? [] : [...out.steps], from: now, x: d.sprite.x, y: d.sprite.y, side: Math.random() < 0.5 ? -1 : 1 };
}

/** npc_yoga_frog.js leave 472-511: 300 px aside and 75 up at 200 px/s, then as far again and 500 up at 400. */
function flyOut(d, ms) {
  const { side, x, y } = d.out;
  const t = Math.max(0, ms - COURIER.leaveStartMs) / 1000;
  const legs = [[side * COURIER.leaveDx, COURIER.leaveDy, COURIER.leaveSpeed], [side * COURIER.leaveDx2, COURIER.leaveDy2, COURIER.leaveSpeed2]];
  let at = { x, y };
  let left = t;
  for (const [dx, dy, speed] of legs) {
    const dur = Math.hypot(dx, dy) / speed;
    const k = Math.min(1, left / dur);
    at = { x: at.x + dx * k, y: at.y + dy * k };
    left -= dur;
    if (left <= 0) break;
  }
  return { ...at, dir: side };
}

/** The clip's sheet on the sprite once it is loaded (until then it keeps the one it has). */
function show(engine, d, clip) {
  if (d.clip === clip && d.look === d.v.look) return;
  const art = ART[d.v.kind](engine, d.v.look, clip);
  if (!art.frames.length || !isLoaded(art.frames[0])) return;
  const { sprite } = d;
  sprite.textures = art.frames;
  if (art.anchor) sprite.anchor.set(art.anchor.x, art.anchor.y);
  else if (!d.clip) art.stand?.(sprite);
  sprite.loop = art.loop;
  sprite.animationSpeed = art.fps / 60;
  sprite.zIndex = art.z;
  sprite.onFrameChange = art.loop && art.loopFrom
    ? (f) => { if (f === art.frames.length - 1) sprite.gotoAndPlay(art.loopFrom); }
    : null;
  sprite.gotoAndPlay(0);
  sprite.visible = true;
  d.faces = art.faces;
  d.clip = clip;
  d.look = d.v.look;
}

function step(engine, key, d) {
  const now = clock();
  let at = sampleTrack(d.track, now - LATE_MS);
  let clip = at.anim;
  if (d.out) {
    const ms = now - d.out.from;
    if (ms >= d.out.ms) return undraw(engine, key);
    while (d.out.steps.length && ms >= d.out.steps[0][0]) {
      const [, next, say] = d.out.steps.shift();
      d.out.clip = next;
      const sound = VISITORS[d.v.kind].sounds?.[next];
      if (sound) engine.playSound?.(sound, { volume: 0.5 });
      if (say) speak(engine, d, say);
    }
    clip = d.out.clip || d.v.clip;
    if (d.out.fly) at = flyOut(d, ms);
    else at = { x: d.out.x, y: d.out.y, dir: at.dir };
  }
  show(engine, d, clip);
  d.sprite.position.set(at.x, at.y);
  d.body?.position.set(at.x, at.y);
  if (d.faces) d.sprite.scale.x = at.dir * d.faces;
  return undefined;
}

function watch(engine) {
  const c = engine.mode === 'multiplayer' ? engine.query?.('realtimeClient') || null : null;
  if (c === client) return;
  for (const off of offs) off?.();
  offs = [];
  client = c;
  book.clear();
  sender.heard();
  if (!c?.on) return;
  offs.push(c.on('roster', (msg) => book.roster(msg)));
  offs.push(c.on('state', ({ state } = {}) => {
    // The socket went: the server has let go of every visitor, and says them all again on the next join.
    if (state !== 'online') book.clear();
  }));
  offs.push(c.on('msg:visitors', (msg) => {
    book.take(msg);
    sender.heard();
  }));
  offs.push(c.on('msg:visitor', (msg) => {
    const v = book.take(msg);
    if (v) heard(engine, v);
  }));
  offs.push(c.on('msg:visitor_gone', (msg) => {
    const v = book.take(msg);
    if (v) leave(engine, v);
  }));
}

function publish(engine) {
  const text = [...drawn.values()].map((d) => `${d.v.id}:${d.v.kind}:${d.out ? 'out:' : ''}${d.clip}:${Math.round(d.sprite.x)},${Math.round(d.sprite.y)}`).join(' ');
  if (text === published) return;
  published = text;
  engine.setData?.('streetVisitors', text);
}

export const streetVisitorsFeature = {
  id: STREET_VISITORS_FEATURE_ID,

  init(engine) {
    watch(engine);
  },

  onStreetClear() {
    // The street's entities are destroyed; those still there are drawn again from the book.
    drawn.clear();
  },

  onTick(_dtMs, now, engine) {
    watch(engine);
    if (!client && !drawn.size) return;
    const here = Boolean(client && client.state === 'online' && client.street && client.street === sharedStreet(engine));
    if (here && book.kinds.length) {
      for (const [kind, payload] of sender.next(book.kinds, engine.collect?.('streetVisitors', engine) || [], now)) {
        if (client.send(kind, payload)) frames += 1;
        engine.setData?.('streetVisitorsSent', String(frames));
      }
    }
    if (here && book.street === client.street) {
      for (const v of book.list()) {
        if (drawn.has(v.key) || engine.query?.('realtimeHidden', v.id)) continue;
        const d = draw(engine, v);
        // It came while you stood here: its first sound and line are heard.
        const sound = v.live ? VISITORS[v.kind].sounds?.[v.clip] : '';
        if (sound) engine.playSound?.(sound, { volume: 0.5 });
        if (v.live && v.say) speak(engine, d, v.say, v.item);
      }
    }
    for (const [key, d] of [...drawn]) {
      // Yours to leave, a dropped socket, or somebody you just blocked: gone at once.
      if ((!d.out && !(here && book.has(key))) || engine.query?.('realtimeHidden', d.v.id)) undraw(engine, key);
      else step(engine, key, d);
    }
    publish(engine);
  },

  verbsFor(target) {
    const d = [...drawn.values()].find((x) => x.target && x.target === target);
    if (!d) return [];
    // On its way out it has no more to say.
    return d.out ? [] : visitorVerbs(d.v);
  },

  runVerb(target, verbId, engine) {
    if (target?.featureId !== STREET_VISITORS_FEATURE_ID) return false;
    const d = [...drawn.values()].find((x) => x.target === target);
    const words = d && !d.out && verbId === 'talk_to' ? VISITORS[d.v.kind].reply?.(d.v.name, d.v) : '';
    if (words) engine.say?.(target, words, COURIER.bubbleMs, { exact: true });
    return true;
  },

  /** MINIMAP: MiniMapView.as ITEMS_TO_TRACK holds npc_rube, whoever he came for. */
  minimapItems() {
    return [...drawn.values()].filter((d) => VISITORS[d.v.kind].minimap && d.sprite.visible)
      .map((d) => ({ id: `npc_rube:${d.v.id}`, classTsid: 'npc_rube', label: VISITORS[d.v.kind].label, x: d.sprite.x, y: d.sprite.y }));
  },

  /** QA / tests. */
  _art: ART,
  _state: () => ({ book, drawn, sent: frames }),
};
