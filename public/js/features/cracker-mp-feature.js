/**
 * Glitchmas Crackers pulled between players online (#1257, G947; items/glitchmas_cracker.js, the
 * realtime server's cracker.go settles it).
 *
 * - Your Pull (features/seasons-feature.js pullCracker asks crackerMpPull) sends cracker_pull; your own
 *   cracker waits over your head as before, and nobody but a player can help (no critter, as Glitch).
 *   Stop waiting sends cracker_stop. Leaving the street or going offline ends it (the server's word).
 * - Everyone else on the street sees your cracker over your Glitch, clickable, with the hover tip
 *   "Click to help pull the Glitchmas Cracker." (glitchmas_cracker.js 192-215); a player who
 *   arrives while it waits sees it too. A click sends cracker_help once (allow_multiple_clicks false).
 * - The first click switches the cracker to grab for the whole street (overlay_state, 336); the
 *   helper and the puller hear GLITCHMAS_CRACKER (337-346). It pops 3167 ms later (cracker_end).
 * - The prizes are owed until saved (owe.go): the helper's joke or fun fact (cracker_note), the
 *   puller's toy with the cracker used up through the ledger (cracker_toy); seasons-feature applies
 *   them (crackerOnlinePrize).
 * Solo is unchanged: the critters help there.
 *
 * Canvas data: crackerMp (the last event: sent, waiting, offer:<id>, grab:<owner>:<role>, end:<owner>:<why>,
 * no:<code>, toy, note), crackerMpShown (others' crackers drawn), crackerMpHelpSent (the owner a click went to).
 */

import { playOverlay } from '../overlays.js?v=fdf747d6';
import { makeWorldLabel, markWorldLabel, WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';
import { anchorBottomCentre } from '../sprite-feet.js?v=d14cf546';
import { exposeQA } from '../qa-gate.js?v=49b01be4';
import { CRACKER_ART_H, CRACKER_HELP_TEXT, CRACKER_HELP_TEXT_DY, CRACKER_LIFT, CRACKER_MINE_TEXT, crackerMineLine, crackerOwnerId, crackerRole, crackerWho } from '../cracker-mp.js?v=b0382468';

export const CRACKER_MP_FEATURE_ID = 'cracker-mp';

/** Others' crackers on this street: owner id -> { who, handle, hit, tip, grabbed, clicked }. */
const shown = new Map();
/** #1839: the words and hit area over your own waiting cracker: { handle, hit, tip }, or null. */
let mine = null;
let watched = null;
let offs = [];
let qaFor = null;

function clientOf(engine) {
  return engine.mode === 'multiplayer' ? engine.query?.('realtimeClient') || null : null;
}

function note(engine, what) {
  engine.setData?.('crackerMp', what);
  engine.setData?.('crackerMpShown', String(shown.size));
}

function dropShown(id) {
  const s = shown.get(id);
  if (!s) return;
  s.handle?.stop();
  for (const g of [s.hit, s.tip]) if (g && !g.destroyed) g.destroy({ children: true });
  shown.delete(id);
}

function dropAll() {
  for (const id of [...shown.keys()]) dropShown(id);
}

function dropMine() {
  for (const g of [mine?.hit, mine?.tip]) if (g && !g.destroyed) g.destroy({ children: true });
  mine = null;
}

/** The clickable copy's hit area and hover tip (AbstractAnnouncementOverlay mouse.is_clickable, txt); your own (#1839) keeps its words up. */
function clickable(engine, s, { text = CRACKER_HELP_TEXT, always = false, name = `cracker:help:${s.who?.id}`, onClick = () => help(engine, s.who.id) } = {}) {
  const { PIXI } = engine;
  if (!PIXI?.Graphics || !engine.fxLayer) return;
  const hit = new PIXI.Graphics().rect(-40, -60, 80, 60).fill({ color: 0xffffff, alpha: 0.001 });
  hit.eventMode = 'static';
  hit.cursor = 'pointer';
  hit.zIndex = 100001;
  hit.label = name;
  const tip = markWorldLabel(new PIXI.Container());
  const words = makeWorldLabel(PIXI, { text, style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 12, fontWeight: '700', fill: 0x2a2a2a } });
  anchorBottomCentre(words, 'text');
  const pad = 6;
  const box = new PIXI.Graphics().roundRect(-words.width / 2 - pad, -words.height - pad * 2, words.width + pad * 2, words.height + pad * 2, 5).fill({ color: 0xfffbe8, alpha: 0.96 }).stroke({ width: 1, color: 0x8c7b4f, alpha: 0.9 });
  words.y = -pad;
  tip.addChild(box, words);
  const rest = always || engine.param?.('crackertip') === '1';
  tip.visible = rest;
  tip.eventMode = always ? 'static' : 'none';
  if (always) {
    tip.cursor = 'pointer';
    tip.on?.('pointerdown', (ev) => {
      ev?.stopPropagation?.();
      ev?.nativeEvent?.stopImmediatePropagation?.();
      onClick();
    });
  }
  tip.zIndex = 100002;
  hit.on('pointerover', () => { tip.visible = true; });
  hit.on('pointerout', () => { tip.visible = rest; });
  hit.on('pointerdown', (ev) => {
    ev?.stopPropagation?.();
    ev?.nativeEvent?.stopImmediatePropagation?.();
    onClick();
  });
  engine.fxLayer.addChild(hit, tip);
  s.hit = hit;
  s.tip = tip;
}

/** Keeps a cracker's hit area and tip on its art. */
function place(s) {
  const spr = s.handle?.sprite;
  if (!spr || spr.destroyed || !spr.visible) return;
  if (s.hit && !s.hit.destroyed) {
    s.hit.x = spr.x + spr.width / 2;
    s.hit.y = spr.y + spr.height;
    s.hit.scale.set(Math.max(0.5, spr.width / 80), Math.max(0.5, spr.height / 60));
  }
  if (s.tip && !s.tip.destroyed) {
    s.tip.x = spr.x + spr.width / 2;
    s.tip.y = spr.y + spr.height - CRACKER_ART_H + CRACKER_HELP_TEXT_DY;
  }
}

/** Draws another player's cracker over their Glitch once their Glitch is here (an arrival's roster may come after). */
function draw(engine, s) {
  if (s.handle) return true;
  const root = () => engine.query?.('remoteAvatar', s.who.id);
  if (!root()) return false;
  s.handle = playOverlay(engine.PIXI, 'glitchmas_cracker', {
    layer: engine.fxLayer || engine.entityLayer,
    at: () => { const r = root(); return r ? { x: r.x, y: r.y - CRACKER_LIFT } : { x: 0, y: 0 }; },
    durationMs: 0,
    state: s.grabbed ? 'grab' : 'waiting',
    zIndex: 40,
    alive: () => Boolean(root()),
    onFrame: () => place(s),
  });
  if (!s.grabbed && !s.clicked) clickable(engine, s);
  return true;
}

function help(engine, owner) {
  const s = shown.get(owner);
  const client = clientOf(engine);
  if (!s || s.grabbed || s.clicked || !client?.send) return;
  s.clicked = true; // allow_multiple_clicks false
  client.send('cracker_help', { owner });
  engine.setData?.('crackerMpHelpSent', String(owner));
  if (s.hit && !s.hit.destroyed) s.hit.eventMode = 'none';
  if (s.tip && !s.tip.destroyed) s.tip.visible = false;
}

function onOffer(engine, msg) {
  const who = crackerWho(msg?.owner);
  const me = clientOf(engine)?.me?.id;
  if (!who || who.id === Number(me)) return;
  dropShown(who.id);
  const s = { who, handle: null, hit: null, tip: null, grabbed: false, clicked: false };
  shown.set(who.id, s);
  draw(engine, s);
  note(engine, `offer:${who.id}`);
}

function onGrab(engine, msg) {
  const me = clientOf(engine)?.me?.id;
  const role = crackerRole(msg, me);
  const owner = crackerOwnerId(msg);
  if (role === 'mine') {
    engine.query?.('crackerOnlineGrab', engine);
  } else {
    const s = shown.get(owner) || { who: crackerWho(msg.owner), handle: null, hit: null, tip: null, clicked: false };
    s.grabbed = true;
    shown.set(owner, s);
    s.handle?.setState('grab');
    for (const g of [s.hit, s.tip]) if (g && !g.destroyed) g.destroy({ children: true });
    s.hit = null;
    s.tip = null;
    if (!s.handle) draw(engine, s);
    // onOverlayClicked 337-346: the sound plays to the helper and the puller only.
    if (role === 'helping') engine.playSound?.('GLITCHMAS_CRACKER', { volume: 0.7 });
  }
  note(engine, `grab:${owner}:${role}`);
}

function onEnd(engine, msg) {
  const owner = crackerOwnerId(msg);
  const me = clientOf(engine)?.me?.id;
  if (owner && owner === Number(me)) {
    // Popped: the toy (owed) ends it there; stopped, left or failed: the line comes as cracker_no if any.
    if (msg?.why !== 'popped') engine.query?.('crackerOnlineEnd', '', engine);
  } else {
    dropShown(owner);
  }
  note(engine, `end:${owner}:${String(msg?.why || '')}`);
}

function onNo(engine, msg) {
  const code = String(msg?.code || '');
  const text = typeof msg?.text === 'string' ? msg.text : '';
  // A refused pull or a cracker the ledger did not hold: your own cracker comes down with the line.
  if (['already', 'street', 'no_item', 'no_answer', 'slow_down'].includes(code)) {
    if (!engine.query?.('crackerOnlineEnd', text, engine) && text) engine.pushActivity?.(text);
  } else if (text) {
    engine.pushActivity?.(text);
  }
  note(engine, `no:${code}`);
}

function prize(engine, kind, msg) {
  const ok = engine.query?.('crackerOnlinePrize', kind, msg, engine);
  note(engine, kind);
  return ok !== false;
}

function watch(engine) {
  const client = clientOf(engine);
  if (client === watched) return;
  for (const off of offs) off?.();
  offs = [];
  dropAll();
  watched = client;
  if (!client?.on) return;
  offs.push(
    client.on('msg:cracker_waiting', () => note(engine, 'waiting')),
    client.on('msg:cracker_offer', (m) => onOffer(engine, m)),
    client.on('msg:cracker_grab', (m) => onGrab(engine, m)),
    client.on('msg:cracker_end', (m) => onEnd(engine, m)),
    client.on('msg:cracker_no', (m) => onNo(engine, m)),
    // An older server's prize without an oid, and (R3) the owed one, applied once by oid and acked once saved.
    client.on('msg:cracker_toy', (m) => prize(engine, 'toy', m)),
    client.on('msg:cracker_note', (m) => prize(engine, 'note', m)),
    client.owed?.('cracker_toy', (m) => prize(engine, 'toy', m)),
    client.owed?.('cracker_note', (m) => prize(engine, 'note', m)),
    client.on('state', ({ state }) => {
      // The server ends a pull when the socket goes; the page's own waiting cracker goes with it.
      if (state !== 'online') {
        if (engine.query?.('crackerOnlineWaiting') === true) engine.query?.('crackerOnlineEnd', '', engine);
        dropAll();
      }
    }),
  );
}

export const crackerMpFeature = {
  id: CRACKER_MP_FEATURE_ID,

  onTick(dtMs, now, engine) {
    watch(engine);
    if (qaFor !== engine) {
      qaFor = engine;
      // QA (two-player checks on a local host only, js/qa-gate.js): the others' crackers here, where each
      // one's hit area is on the page (CSS px), and a click on one.
      exposeQA('groddleCracker', {
        shown: () => crackerMpFeature.crackerMpShown(),
        mine: () => (mine ? { drawn: Boolean(mine.handle?.sprite), words: Boolean(mine.tip && !mine.tip.destroyed && mine.tip.visible), x: mine.tip?.x, y: mine.tip?.y } : null),
        hitAt: (owner) => {
          const hit = shown.get(Number(owner))?.hit;
          const canvas = globalThis.document?.querySelector('#game-root canvas');
          if (!hit || hit.destroyed || !canvas?.width) return null;
          const b = hit.getBounds();
          const r = canvas.getBoundingClientRect();
          // Pixi's global units are the canvas's pixels over the render resolution (game.js renderResolution).
          const k = r.width / (canvas.width / (Number(canvas.dataset.renderResolution) || 1));
          return { x: r.left + (b.x + b.width / 2) * k, y: r.top + (b.y + b.height / 2) * k };
        },
        help: (owner) => help(engine, Number(owner)),
      });
    }
    for (const s of shown.values()) if (!s.handle) draw(engine, s);
    // Your own words stay on your cracker while it waits, and go with it (popped, put away, grabbed, offline).
    if (mine && engine.query?.('crackerOnlineWaiting') !== true) dropMine();
    else if (mine) place(mine);
  },

  onStreetClear() {
    dropAll();
    dropMine();
  },

  /** seasons-feature pullCracker (#1839): your own cracker is up; its words say who pulls it, and clicking it alone puts it away. */
  crackerMpMine(handle, engine) {
    if (engine.mode !== 'multiplayer' || !handle) return null;
    dropMine();
    mine = { handle, hit: null, tip: null };
    clickable(engine, mine, {
      text: CRACKER_MINE_TEXT,
      always: true,
      name: 'cracker:mine',
      onClick: () => {
        const c = clientOf(engine);
        const me = Number(c?.me?.id) || 0;
        const others = (c?.players || []).filter((p) => Number(p?.id) !== me).length;
        if (others === 0) {
          engine.query?.('crackerOnlineStop', engine);
          dropMine();
        }
        engine.toast?.(crackerMineLine(others), 4200);
      },
    });
    place(mine);
    return true;
  },

  /** seasons-feature pullCracker: true when the pull went to the street, false when offline (null: solo). */
  crackerMpPull(engine) {
    if (engine.mode !== 'multiplayer') return null;
    const client = clientOf(engine);
    if (client?.state !== 'online' || !client.street || !client.send) return false;
    client.send('cracker_pull', {});
    note(engine, 'sent');
    return true;
  },

  /** seasons-feature stopWaiting (verbs.stop_waiting). */
  crackerMpStop(engine) {
    const client = clientOf(engine);
    if (!client?.send) return null;
    client.send('cracker_stop', {});
    note(engine, 'stop');
    return true;
  },

  /** QA: the others' crackers drawn here, for screenshots and checks. */
  crackerMpShown() {
    return [...shown.values()].map((s) => ({ id: s.who.id, name: s.who.name, grabbed: Boolean(s.grabbed), clicked: Boolean(s.clicked), drawn: Boolean(s.handle?.sprite) }));
  },

  /** QA: click another player's cracker as the hit area would. */
  crackerMpHelp(owner, engine) {
    help(engine, Number(owner));
    return true;
  },
};
