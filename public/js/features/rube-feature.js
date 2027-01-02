/**
 * The Rube (js/rube.js) as a feature module.
 *
 * On each street entry he may appear (0.5%, Rubeweed and a long dry spell
 * double it, Rube Radar makes it 1%) to the RUBE_APPEARS cue (the server's
 * own X_yappi_youpi.mp3, levelled to the published Rube Song it replaced),
 * spawns in, walks to you and calls out. Talk to him for his
 * offer: "Sounds great!" trades, "What else do you have?" re-deals (five
 * offers at most), "No thanks." sends him off. He fades out 4.3 s after the
 * deal ends, or as soon as you leave the street. Two trades a game day, none
 * within an hour of the last. Essence of Rubeweed (pack: Imbibe) lures him
 * within five seconds, once a game day.
 *
 * QA: ?autostart=1&fresh=1&resetgame=1&questoffer=off&rubedemo=1 spawns him
 *     next to you with a pack of tradeable goods (&rubeseed=N fixes the deal
 *     RNG, &rubelevel=N the level floor). &rubeautoplay=1 talks, asks for
 *     another offer, then accepts (=decline says No thanks, =offer stops on
 *     the open offer, =lure imbibes Essence of Rubeweed instead of the demo
 *     spawn). Canvas: rubeState, rubeOffer, rubeOffers, rubeTrades,
 *     rubeLast, rubeAutoplay, rubeChance.
 */

import { itemName } from '../item-names.js?v=02574403';
import { fetchRetry } from '../load-retry.js?v=477aa7a7';
import { ITEM_CATALOG, ensureItem } from '../inventory.js?v=f2b875a0';
import { keptGives } from '../kept-items.js?v=bbd9c621';
import { saveStore } from '../save-store.js?v=26cb01ad';
import { getGameDayKey } from '../game-day.js?v=fbd5cf0d';
import { hellFeature } from './hell-feature.js?v=79cedf3f';
import { hallStreetJob } from '../group-hall-street.js?v=e3313d1f';
import { hallRoomJob as machineRoomJob } from '../group-hall-room.js?v=455924f5';
import { hallRoomJob as hallClubJob } from '../group-hall-social.js?v=7d9994bc';
import { libraryJob } from '../group-hall-library.js?v=b98aeac4';
import { RUBE_OFFER_RANGE_PX, RUBE_PACE, rubeBeside, rubeNav, rubePath, rubeSpawnSpot } from '../rube-path.js?v=74289f96';
import { navStepMs, navStepPoint } from '../nav-graph.js?v=1b4ad0b8';
import { wallsScreen } from '../street-model.js?v=baab7932';
import { pageArtUrl } from '../sharp-art.js?v=c21a3d1c';
import { dressDialogCard } from '../ui/dialog-card.js?v=88d134b3';
import {
  RUBE_CLASS,
  RUBE_FADE_MS,
  RUBE_LEAVE_MS,
  RUBE_LURE_TICK_MS,
  RUBE_MAX_OFFERS,
  RUBE_SMUGGLING_BUFF,
  RUBE_TEXT,
  createRubeState,
  createRubeVisit,
  imbibeCheck,
  imbibeRubeweed,
  rollRubeDay,
  rubeAccept,
  rubeDecline,
  rubeEntryCheck,
  rubeRedo,
  rubeSpawnChance,
  rubeTalk,
  streetCanHostRube,
} from '../rube.js?v=a09bd964';
import { frameTexture, isLoaded, onLoaded, sourceFromUrl } from '../textures.js?v=11bd5173';
import { itemZ } from '../item-bands.js?v=ef8603a4';
import { standOnFeet } from '../sprite-feet.js?v=d14cf546';
import { pcLabel } from '../pc-label.js?v=d54da634';
import { SOUND_FILES } from '../sound-keys.js?v=205d42d6';
import { ENTER_CHOICE, ENTER_PRIMARY, armEnterCard, resetEnterHighlight } from '../ui/enter-primary.js?v=79f0c30f';

export const RUBE_FEATURE_ID = 'rube';
/** RUBE_APPEARS: the server's own 1317492698-X_yappi_youpi.mp3 (tools/sound/sounds-zip-map.json). */
const SONG = SOUND_FILES.RUBE_APPEARS;
const ART = 'assets/sprites/rube/';
const CELL = { w: 108, h: 154 };
/** Sheet grids measured from the OGA npc_rube PNGs (108x154 cells). */
const CLIPS = {
  spawn_in: { file: 'rube_spawn_in.webp', cols: 9, frames: 205, fps: 30, loop: false },
  walk: { file: 'rube_walk.webp', cols: 8, frames: 15, fps: 30, loop: true },
  walk_end: { file: 'rube_walk_end.webp', cols: 7, frames: 14, fps: 30, loop: false },
  talk: { file: 'rube_talk.webp', cols: 7, frames: 20, fps: 24, loop: true },
  offer_trade: { file: 'rube_offer_trade.webp', cols: 34, frames: 340, fps: 30, loop: true },
  offer_accept: { file: 'rube_offer_accept.webp', cols: 9, frames: 70, fps: 30, loop: false },
  offer_reject: { file: 'rube_offer_reject.webp', cols: 9, frames: 130, fps: 30, loop: false },
  fade_out: { file: 'rube_fade_out.webp', cols: 9, frames: 98, fps: 30, loop: false }, // OGA npc_rube fade_out: 98 cells (G276)
};
const START_MOVING_MS = 8000;
/** onPathing: how often a stopped Rube looks again for a walk to the player (ms). */
const REPATH_MS = 1500;
/** With no way over the walk graph to the player, the Rube comes round (the fallback) after this (ms). */
const COME_ROUND_MS = 6000;

let catalog = null;
let catalogPromise = null;
let state = createRubeState();
let rube = null; // live visit on this street
let modal = null;
let last = '';
let rng = Math.random;
let demoDone = false;
let autoplayAt = 0;
let autoplayStep = 0;
let lureAt = 0;
const frameCache = new Map();

const dayKey = () => getGameDayKey();

function seeded(seed) {
  let s = (Number(seed) >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function loadCatalog() {
  if (catalog) return Promise.resolve(catalog);
  catalogPromise ||= fetchRetry('assets/content/rube-catalog.json?v=rube-1')
    .then((r) => r.json())
    .then((json) => {
      catalog = json.items || {};
      return catalog;
    })
    .catch(() => {
      catalog = {};
      return catalog;
    });
  return catalogPromise;
}

function frames(engine, clip) {
  const def = CLIPS[clip];
  if (frameCache.has(clip)) return frameCache.get(clip);
  const { PIXI } = engine;
  const base = sourceFromUrl(ART + def.file);
  const list = [];
  for (let i = 0; i < def.frames; i += 1) {
    const x = (i % def.cols) * CELL.w;
    const y = Math.floor(i / def.cols) * CELL.h;
    list.push(frameTexture(base, new PIXI.Rectangle(x, y, CELL.w, CELL.h)));
  }
  frameCache.set(clip, list);
  return list;
}

/** I829: the art of somebody else's Rube (features/street-visitors-feature.js), the same sheets. */
export const rubeVisitorArt = (engine, _look, clip) => ({ frames: frames(engine, clip), loop: CLIPS[clip].loop, fps: CLIPS[clip].fps, z: itemZ(RUBE_CLASS, 0), faces: 1, stand: standOnFeet });

function setClip(engine, clip, onComplete = null) {
  if (!rube?.sprite || rube.sprite.destroyed) return;
  const def = CLIPS[clip];
  const spr = rube.sprite;
  const list = frames(engine, clip);
  // A sheet still decoding draws a blank placeholder: keep the current clip until it arrives.
  if (rube.clip && isLoaded(spr.texture) && !isLoaded(list[0])) {
    rube.pendingClip = clip;
    onLoaded(list[0], () => {
      if (rube?.pendingClip === clip) setClip(engine, clip, onComplete);
    });
    return;
  }
  rube.pendingClip = null;
  spr.textures = list;
  spr.loop = def.loop;
  spr.animationSpeed = def.fps / 60;
  spr.onComplete = onComplete;
  spr.gotoAndPlay(0);
  rube.clip = clip;
  publish(engine);
}

function publish(engine) {
  if (!engine?.setData) return;
  engine.setData('rubeState', rube ? `${rube.phase}:${rube.clip}` : 'none');
  const v = rube?.visit;
  engine.setData('rubeOffer', v?.offerGive ? `${v.offerGive}<-${v.offerReceive}` : 'none');
  engine.setData('rubeOffers', String(v?.offerCount || 0));
  engine.setData('rubeTrades', `${state.tradesToday}/${state.totalTrades}`);
  engine.setData('rubeLast', last || 'none');
  engine.setData('rubeLure', state.lureActive ? 'active' : state.lureDisabled ? 'used' : 'ready');
}

function streetCtx(engine) {
  const street = engine.street || {};
  const tsid = engine.streetTsid || street.tsid || '';
  // #2351 (Glitch inc_npcs.js can_spawn_rube): Group Hall streets, machine rooms, club rooms, and libraries are POLs (owner_type 2) where Rube cannot spawn.
  const inGroupHall = Boolean(hallStreetJob(tsid) || machineRoomJob(tsid) || hallClubJob(tsid) || libraryJob(tsid));
  return {
    instance: Boolean(engine.transientInstance?.()),
    home: Boolean(engine.homeContext?.().inHome || inGroupHall),
    hell: Boolean(hellFeature.inHell?.(engine.streetTsid) || hellFeature.isDead?.()),
    hubId: String(street.hubId || ''),
  };
}

/** How long a street entry waits online for the street's roster before counting what it has. */
const ROSTER_WAIT_MS = 4000;

/**
 * location_spawns' getNumActivePlayers() (Austin 2026-12-11, #1193): the players on the street counting you.
 * Solo is 1. Online the server's list for the new street comes a moment after entry (realtime-feature joins
 * on its next tick, and on the first street only once the socket is up), so this waits for the first roster
 * of a street other than the one an online client stood on (or ROSTER_WAIT_MS, for a street entered again)
 * and counts client.here then.
 */
export function streetPlayersOnEntry(engine, { waitMs = ROSTER_WAIT_MS, pollMs = 250 } = {}) {
  const first = engine.query?.('realtimeClient');
  if (engine.mode !== 'multiplayer' && !first) return Promise.resolve(1);
  return new Promise((resolve) => {
    let done = false;
    let off = null;
    let poll = null;
    let client = null;
    let was = '';
    const finish = () => {
      if (done) return;
      done = true;
      off?.();
      clearTimeout(timer);
      clearInterval(poll);
      resolve(Math.max(1, Number(client?.here) || 1));
    };
    const listen = (c) => {
      if (!c || typeof c.on !== 'function') return false;
      client = c;
      was = c.state === 'online' ? c.street : '';
      off = c.on('roster', ({ street } = {}) => { if (street && street !== was) finish(); });
      return true;
    };
    const timer = setTimeout(finish, waitMs);
    // Before the session starts there is no client yet: look again until there is.
    if (!listen(first)) poll = setInterval(() => { if (listen(engine.query?.('realtimeClient'))) clearInterval(poll); }, pollMs);
  });
}

function offerCtx(engine) {
  return { inv: keptGives(engine.inv), catalog: catalog || {}, level: Number(engine.pc?.level) || 1, upgrades: engine.pc?.imaginationUpgrades || [] };
}

/* ------------------------------------------------------------ spawn */

function spawnRube(engine, { summoned = false, near = false } = {}) {
  if (rube || !engine.PIXI || !engine.player) return false;
  const { PIXI } = engine;
  const p = engine.player;
  // spawn_rube / spawn_npc (inc_npcs.js 48-93): a floor the player can reach, or he does not come
  // (and no notice goes out: the lure tries again in 5 s). #836: a random x with the player's own
  // height as a fallback put him in walls and on floors he could never walk off.
  const spot = rubeSpawnSpot(engine.platforms, engine.worldW || 2000, p, rng, { near, graph: navFor(engine) });
  if (!spot) {
    last = 'no-spot';
    publish(engine);
    return false;
  }
  const { x, y: ground } = spot;
  const spawnFrames = frames(engine, 'spawn_in');
  const spr = new PIXI.AnimatedSprite(spawnFrames);
  standOnFeet(spr);
  spr.x = x;
  spr.y = ground;
  spr.zIndex = itemZ(RUBE_CLASS, 0);
  spr._worldHitW = 70;
  spr._worldHitH = 140;
  engine.entityLayer.addChild(spr);
  const target = engine.register({
    classId: RUBE_CLASS,
    featureId: RUBE_FEATURE_ID,
    label: 'The Rube',
    subtitle: 'Is bad at trading',
    sprite: spr,
  });
  rube = {
    sprite: spr,
    target,
    visit: createRubeVisit({ summoned }),
    phase: 'spawn_in',
    clip: '',
    pendingClip: null,
    spawnedAt: Date.now(),
    leaveAt: 0,
    removeAt: 0,
    stopSong: null,
    called: false,
    facing: 1,
    stuckAt: 0,
    repathAt: 0,
    path: null,
    seg: 1,
    segT: 0,
    goal: null,
  };
  const startSpawn = () => {
    if (!rube || rube.sprite !== spr || spr.destroyed) return;
    spr.visible = true;
    rube.spawnedAt = Date.now();
    if (rube.phase === 'spawn_in') setClip(engine, 'spawn_in', () => {
      if (rube?.phase === 'spawn_in') {
        rube.phase = 'walk';
        setClip(engine, 'walk');
      }
    });
    // Then every other clip's sheet, so none opens on a blank frame.
    for (const clip of Object.keys(CLIPS)) frames(engine, clip);
  };
  // He appears once his spawn sheet has arrived (a blank placeholder until then), and his clock starts there.
  if (isLoaded(spawnFrames[0])) startSpawn();
  else {
    spr.visible = false;
    onLoaded(spawnFrames[0], startSpawn);
  }
  state.visits += 1;
  last = RUBE_TEXT.arrived;
  engine.pushActivity?.(RUBE_TEXT.arrived);
  // RUBE_APPEARS (npc_rube.js:651, X_yappi_youpi.mp3, an exclusive sound) stops the street music until it ends (#1188).
  Promise.resolve(engine.playCue?.(SONG, { volume: 0.55 })).then((stop) => {
    if (rube) rube.stopSong = stop;
    else if (typeof stop === 'function') stop();
  });
  publish(engine);
  return true;
}

function removeRube(engine) {
  if (!rube) return;
  if (typeof rube.stopSong === 'function') rube.stopSong();
  closeModal();
  engine.unregister?.(rube.target);
  rube = null;
  publish(engine);
}

/** resetOffer(pc): done, then die 4.3 s later (fade_out, removed 6 s after that). */
function endVisit(engine, clip) {
  if (!rube) return;
  rube.visit.done = true;
  rube.phase = 'leaving';
  rube.target.subtitle = RUBE_TEXT.done;
  if (clip) setClip(engine, clip, () => rube && rube.phase === 'leaving' && setClip(engine, 'talk'));
  rube.leaveAt = Date.now() + RUBE_LEAVE_MS;
  engine.save?.();
}

function die(engine) {
  if (!rube || rube.phase === 'fading') return;
  rube.phase = 'fading';
  setClip(engine, 'fade_out');
  rube.removeAt = Date.now() + RUBE_FADE_MS;
}

/* ------------------------------------------------------------ walk */

/** The street's ladders for the walk graph (street-model.js wallsScreen: the climb zones). */
const streetLadders = (engine) => (engine.street ? wallsScreen(engine.street) : []);
/** The shared walk graph for this street (js/nav-graph.js, kept per street by rube-path.js). */
const navFor = (engine) => rubeNav(engine.platforms || [], ladderCache(engine));
let laddersFor = null;
let ladders = [];
function ladderCache(engine) {
  if (laddersFor !== engine.platforms) {
    laddersFor = engine.platforms;
    ladders = streetLadders(engine);
  }
  return ladders;
}

/** He has arrived beside the player: stop, and call out the first time. */
function arrive(engine) {
  rube.phase = 'waiting';
  rube.path = null;
  rube.stuckAt = 0;
  rube.repathAt = Date.now() + REPATH_MS;
  setClip(engine, 'walk_end', () => rube?.phase === 'waiting' && setClip(engine, 'talk'));
  if (!rube.called) {
    rube.called = true;
    rube.said = { n: 1, say: 'hello' }; // makeOffer's sendBubble names no player: the street hears it (I829)
    engine.say?.(rube.target, RUBE_TEXT.hello(pcLabel(engine)), 20000);
  }
}

/**
 * pathToPlayer (npc_rube.js 596-616, apiFindPath): his steps from where he stands toward the
 * player over the walk graph. False when no step brings him nearer.
 */
function planPath(engine) {
  const spr = rube.sprite;
  const p = engine.player;
  const path = rubePath(navFor(engine), engine.platforms || [], { x: spr.x, y: spr.y }, p);
  rube.path = path.length > 1 ? path : null;
  rube.seg = 1;
  rube.segT = 0;
  rube.goal = { x: p.x, y: p.y };
  return Boolean(rube.path);
}

/** Cut off from the player (no step nearer): he waits and looks again. */
function getStuck(engine, now) {
  rube.phase = 'stuck';
  rube.path = null;
  rube.stuckAt ||= now;
  rube.repathAt = now + REPATH_MS;
  setClip(engine, 'walk_end', () => rube?.phase === 'stuck' && setClip(engine, 'talk'));
}

/**
 * One frame of his walk along the path: walking at npc_walk_speed, jumping up or across and dropping
 * off ends as the Crowns stand-ins do (nav-graph.js navStepMs, navStepPoint), his walk clip all the
 * way. onPathing: at the end of the path he calls out within 300 px of the player, else paths again;
 * a player who moves on is followed from the next step.
 */
function walkTick(engine, dtMs, now) {
  const spr = rube.sprite;
  const p = engine.player;
  // Never mid-step (in the air on a jump or a drop).
  if ((!rube.path || rube.segT === 0) && rubeBeside(engine.platforms || [], { x: spr.x, y: spr.y }, p)) return arrive(engine);
  if (!rube.path && !planPath(engine)) {
    if (Math.hypot(p.x - spr.x, p.y - spr.y) <= RUBE_OFFER_RANGE_PX) return arrive(engine);
    return getStuck(engine, now);
  }
  let left = dtMs;
  while (left > 0 && rube.path && rube.seg < rube.path.length) {
    const A = rube.path[rube.seg - 1];
    const B = rube.path[rube.seg];
    const dur = navStepMs(A, B, RUBE_PACE);
    const take = Math.min(left, dur - rube.segT);
    rube.segT += take;
    left -= take;
    const at = navStepPoint(A, B, rube.segT / dur);
    spr.x = at.x;
    spr.y = at.y;
    if (B.x !== A.x) rube.facing = B.x < A.x ? -1 : 1;
    if (rube.segT < dur) break;
    rube.seg += 1;
    rube.segT = 0;
    // A step done: the player moved on (120 px from where he aimed), or he is beside them now.
    if (rubeBeside(engine.platforms || [], { x: spr.x, y: spr.y }, p)) return arrive(engine);
    if (Math.hypot(p.x - rube.goal.x, p.y - rube.goal.y) > 120 && now >= rube.repathAt) {
      rube.repathAt = now + REPATH_MS;
      planPath(engine);
    }
  }
  if (rube.path && rube.seg >= rube.path.length) {
    rube.path = null;
    if (Math.hypot(p.x - spr.x, p.y - spr.y) <= RUBE_OFFER_RANGE_PX) return arrive(engine);
    if (!planPath(engine)) getStuck(engine, now);
  }
}

/**
 * onPathing / pathToPlayer (npc_rube.js 548-616): a stopped Rube paths to the player again once
 * the player is out of offer range; one cut off from the player (no step nearer) goes when a way
 * opens, and after COME_ROUND_MS with none comes round (fades and steps in again on a floor that
 * leads to the player). Never while the trade window is open or the deal is done.
 */
function repath(engine, now) {
  rube.repathAt = now + REPATH_MS;
  if (modal?.open || rube.visit.done) return;
  const spr = rube.sprite;
  const p = engine.player;
  const dist = Math.hypot(p.x - spr.x, p.y - spr.y);
  if (rube.phase === 'stuck' && (dist <= RUBE_OFFER_RANGE_PX || rubeBeside(engine.platforms || [], { x: spr.x, y: spr.y }, p))) return arrive(engine);
  if (rube.phase === 'waiting' && dist <= RUBE_OFFER_RANGE_PX) return;
  if (planPath(engine)) {
    rube.phase = 'walk';
    rube.stuckAt = 0;
    setClip(engine, 'walk');
    return;
  }
  if (rube.phase === 'waiting') return getStuck(engine, now);
  if (now - rube.stuckAt >= COME_ROUND_MS) comeRound(engine);
}

/**
 * The fallback when no way leads to the player: fades out where he stands and steps in again on a
 * floor that does (none: he waits on).
 * Ours: Glitch's server path finder had no such case to handle; the walk graph has one-way drops,
 * so a Rube on a floor below with no way up steps in again near you instead.
 */
function comeRound(engine) {
  const spot = rubeSpawnSpot(engine.platforms, engine.worldW || 2000, engine.player, rng, { graph: navFor(engine) });
  if (!spot) return;
  const spr = rube.sprite;
  rube.phase = 'coming_round';
  rube.path = null;
  last = 'come-round';
  setClip(engine, 'fade_out', () => {
    if (!rube || rube.sprite !== spr || rube.phase !== 'coming_round') return;
    spr.x = spot.x;
    spr.y = spot.y;
    rube.phase = 'spawn_in';
    rube.spawnedAt = Date.now();
    rube.stuckAt = 0;
    setClip(engine, 'spawn_in', () => {
      if (rube?.phase === 'spawn_in') {
        rube.phase = 'walk';
        setClip(engine, 'walk');
      }
    });
  });
}

/* ------------------------------------------------------------ trade UI */

function closeModal() {
  if (modal?.el) modal.el.hidden = true;
  if (modal) modal.open = false;
}

const RUBE_NAME = 'The Rube';
const RUBE_ART = 'assets/sprites/icons/npc_rube@3x.webp';
/** The two arrows between what you get and what he wants. */
const SWAP_ICON = '<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M3 8h26M23 2l6 6-6 6M29 17H3M9 11l-6 6 6 6"/></svg>';

function iconFor(id) {
  return ITEM_CATALOG[id]?.icon || `assets/sprites/icons/${id}.webp`;
}

function ensureModal() {
  if (modal?.el?.isConnected) return modal;
  const host = document.getElementById('quest-dialogue')?.parentNode || document.body;
  const el = document.createElement('div');
  el.id = 'rube-trade';
  el.className = 'quest-dialogue glitch-modal';
  el.dataset.look = 'plain'; // the dialog card (style.css "DIALOG CARD"; Classic draws its own)
  el.hidden = true;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.innerHTML = `
    <div class="quest-dialogue-shade"></div>
    <div class="quest-dialogue-card">
      <p class="mr-kicker"></p>
      <h2></h2>
      <p data-rube-copy class="quest-dialogue-copy"></p>
      <div data-rube-items class="qd-trade"></div>
      <div data-rube-buttons class="quest-dialogue-actions"></div>
    </div>`;
  host.appendChild(el);
  // DIALOGENTER: Escape is the card's way out, No thanks (or OK); game.js escapeOpenFeatureDialog hands it the key.
  el.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || el.hidden) return;
    const out = el.querySelector('[data-rube="no"], [data-rube="ok"]');
    if (!out) return;
    event.preventDefault();
    event.stopPropagation();
    out.click();
  });
  modal = { el, open: false, onClose: null };
  return modal;
}

function itemTile(id, caption) {
  const label = catalog?.[id]?.label || itemName(id);
  const icon = iconFor(id);
  return `<figure><span><img src="${pageArtUrl(icon) || icon}" alt="" /></span><figcaption>${caption}<b>${label}</b></figcaption></figure>`;
}

function showModal(engine, text, { offer = true } = {}) {
  const m = ensureModal();
  const v = rube?.visit;
  const items = m.el.querySelector('[data-rube-items]');
  items.innerHTML = offer && v?.offerGive
    ? `${itemTile(v.offerGive, 'You get')}${SWAP_ICON}${itemTile(v.offerReceive, 'He wants')}`
    : '';
  items.hidden = !items.innerHTML;
  m.el.querySelector('.mr-kicker').textContent = RUBE_NAME;
  m.el.querySelector('h2').textContent = RUBE_NAME;
  m.el.querySelector('[data-rube-copy]').textContent = text;
  dressDialogCard(m.el, { title: RUBE_NAME, kicker: RUBE_NAME, text, card: { art: RUBE_ART } });
  const buttons = m.el.querySelector('[data-rube-buttons]');
  buttons.toggleAttribute('data-out-below', offer);
  if (offer) {
    buttons.innerHTML = `
      <button type="button" class="btn-glitch-primary" data-rube="yes">${RUBE_TEXT.yes}</button>
      <button type="button" data-rube="redo">${RUBE_TEXT.redo}</button>
      <button type="button" class="quest-dialogue-cancel" data-rube="no" data-enter-cancel>${RUBE_TEXT.no}</button>`;
  } else {
    // callfixes: data-enter-cancel is the way out Escape clicks (js/ui/enter-primary.js ENTER_CANCEL).
    buttons.innerHTML = '<button type="button" class="btn-glitch-primary" data-rube="ok" data-enter-cancel>OK</button>';
  }
  buttons.querySelectorAll('[data-rube]').forEach((b) => b.addEventListener('click', () => choose(engine, b.dataset.rube)));
  // DIALOGENTER (js/ui/enter-primary.js): Enter is the first choice, as the Rube's ChoicesDialog default was
  // (npc_rube.js 246-251: Sounds great!, What else do you have?, No thanks.); the arrows and Tab move the ring.
  buttons.querySelectorAll('[data-rube]').forEach((b, i) => b.setAttribute(i === 0 ? ENTER_PRIMARY : ENTER_CHOICE, ''));
  if (m.el.hidden) armEnterCard(m.el);
  m.el.hidden = false;
  resetEnterHighlight(m.el);
  m.open = true;
  engine.setData?.('rubeModal', offer ? 'offer' : 'reply');
}

function choose(engine, choice) {
  if (!rube) return closeModal();
  const v = rube.visit;
  if (choice === 'ok') {
    closeModal();
    engine.setData?.('rubeModal', 'closed');
    return;
  }
  if (choice === 'yes') {
    const res = rubeAccept(v, state, engine.inv, Date.now());
    if (res.ok) {
      const label = (id) => catalog?.[id]?.label || id;
      const meta = catalog?.[res.give];
      if (!ITEM_CATALOG[res.give] || /^Item /.test(ITEM_CATALOG[res.give].desc || '')) {
        ensureItem(res.give, { label: meta?.label, namePlural: meta?.plural, baseCost: meta?.baseCost });
      }
      engine.achievement?.(`rube_trades:${dayKey()}`, 1);
      engine.playSound?.('TRADE_COMPLETED', { volume: 0.6 });
      engine.pushActivity?.(`You traded one ${label(res.receive)} to the Rube for ${meta?.article || 'a'} ${label(res.give)}.`);
      engine.refreshPack?.();
      // #498: the Rube's item flies from him into the pack (npc_rube.js 436 pc.createItemFromSource).
      engine.flyToPack?.(res.give, 1, rube.sprite);
    }
    last = res.text;
    engine.say?.(rube.target, res.text, 4000);
    showModal(engine, res.text, { offer: false });
    endVisit(engine, res.state);
  } else if (choice === 'redo') {
    const res = rubeRedo(v, offerCtx(engine), rng);
    last = res.text;
    if (res.ok) showModal(engine, res.text);
    else {
      showModal(engine, res.text, { offer: false });
      endVisit(engine, 'offer_reject');
    }
  } else if (choice === 'no') {
    rubeDecline(v);
    last = RUBE_TEXT.no;
    closeModal();
    endVisit(engine, 'offer_reject');
  }
  publish(engine);
}

function talk(engine) {
  if (!rube) return;
  const p = engine.player;
  if (p) rube.facing = p.x < rube.sprite.x ? -1 : 1;
  // onPlayerCollision / makeOffer: he stops moving to make his offer.
  if (rube.phase === 'walk' || rube.phase === 'stuck' || rube.phase === 'coming_round') {
    rube.phase = 'waiting';
    rube.path = null;
    rube.stuckAt = 0;
    rube.repathAt = Date.now() + REPATH_MS;
  }
  const res = rubeTalk(rube.visit, offerCtx(engine), rng);
  last = res.text;
  if (res.ok) {
    if (rube.phase !== 'leaving') setClip(engine, 'offer_trade');
    showModal(engine, res.text);
  } else {
    showModal(engine, res.text, { offer: false });
    if (res.ended) endVisit(engine, 'offer_reject');
  }
  publish(engine);
}

/* ------------------------------------------------------------ QA */

function demoSetup(engine) {
  const demo = engine.param?.('rubedemo');
  if (demoDone || !demo) return;
  demoDone = true;
  if (engine.param('rubeseed')) rng = seeded(engine.param('rubeseed'));
  const pc = engine.pc;
  const lvl = Number(engine.param('rubelevel'));
  if (lvl > 0) pc.level = lvl;
  // Tradeable goods across the cost bands (all in the Rube catalog).
  const goods = { cherry: 20, plank: 10, grain: 10, meat: 6, bun: 4, butterfly_lotion: 2, hatchet: 1 };
  for (const [id, n] of Object.entries(goods)) engine.inv[id] = Math.max(Number(engine.inv[id]) || 0, n);
  if (engine.param('rubeautoplay') === 'lure') {
    engine.inv.essence_of_rubeweed = Math.max(1, Number(engine.inv.essence_of_rubeweed) || 0);
  }
  engine.updateHud?.();
  loadCatalog().then(() => {
    if (engine.param('rubeautoplay') !== 'lure') spawnRube(engine, { near: true });
    if (engine.param('rubeautoplay')) autoplayAt = Date.now() + 2500;
  });
}

function autoplay(engine, now) {
  const mode = engine.param('rubeautoplay');
  autoplayAt = now + 1600;
  const step = autoplayStep;
  autoplayStep += 1;
  if (mode === 'lure') {
    if (step === 0) rubeFeature.runPackVerb('essence_of_rubeweed', 'imbibe', engine);
    else if (rube) {
      autoplayAt = 0;
      engine.setData('rubeAutoplay', 'lured');
    }
    return;
  }
  if (!rube) return;
  if (step === 0) {
    // Skip the long spawn-in for QA: start walking now.
    rube.phase = 'walk';
    setClip(engine, 'walk');
    return;
  }
  if (step === 1) return talk(engine);
  // &rubeoffers=4|5: press "What else do you have?" until that offer is up (the patience counter).
  const want = Math.min(RUBE_MAX_OFFERS, Number(engine.param('rubeoffers')) || 0);
  if (mode === 'offer' && want && rube.visit.offerCount < want && !rube.visit.done) {
    autoplayAt = now + 700;
    return choose(engine, 'redo');
  }
  if (mode === 'offer') {
    autoplayAt = 0;
    engine.setData('rubeAutoplay', 'offer');
    return;
  }
  if (step === 2) return choose(engine, mode === 'decline' ? 'no' : 'redo');
  if (step === 3 && mode !== 'decline') return choose(engine, 'yes');
  autoplayAt = 0;
  engine.setData('rubeAutoplay', 'done');
}

/* ------------------------------------------------------------ feature */

export const rubeFeature = {
  id: RUBE_FEATURE_ID,

  /** I829: your Rube, for the others on the street (features/street-visitors-feature.js). */
  streetVisitors() {
    const spr = rube?.sprite;
    if (!spr || spr.destroyed || !spr.visible || !rube.clip) return null;
    return [{ kind: 'rube', look: '', clip: rube.clip, x: spr.x, y: spr.y, dir: rube.facing, said: rube.said }];
  },

  /** MINIMAP (G370): the street map tracks npc_rube (MiniMapView.as ITEMS_TO_TRACK) as an orange dot. */
  minimapItems() {
    const spr = rube?.sprite;
    if (!spr || spr.destroyed || spr.visible === false) return null;
    return [{ id: RUBE_CLASS, classTsid: RUBE_CLASS, label: rube.target?.label || 'The Rube', x: spr.x, y: spr.y }];
  },

  init(engine) {
    rollRubeDay(state, dayKey());
    ensureItem(RUBE_CLASS, { label: 'Rube', sellable: false, donatable: false });
    loadCatalog();
    publish(engine);
  },

  onStreetEnter(street, engine) {
    rollRubeDay(state, dayKey());
    demoSetup(engine);
    if (demoDone || rube) return publish(engine);
    // location_spawns: no QA routes (they need a quiet street).
    const params = [...new URLSearchParams(globalThis.location?.search || '').keys()];
    if (params.some((k) => /demo$|autoplay$/.test(k))) return publish(engine);
    const entered = engine.streetTsid;
    Promise.all([loadCatalog(), streetPlayersOnEntry(engine)]).then(([, players]) => {
      // Left again while the roster came: this entry's roll is gone with it.
      if (rube || engine.streetTsid !== entered) return;
      const check = rubeEntryCheck(state, {
        street: streetCtx(engine),
        inv: engine.inv,
        catalog,
        rubeweed: (engine.activeBuffIds?.() || []).includes('rubeweed'),
        upgrades: engine.pc?.imaginationUpgrades || [],
        // #1193: Glitch's two limits (inc_npcs.js 7-15): not while smuggling, not with more than 8 here.
        smuggling: Boolean(engine.hasBuff?.(RUBE_SMUGGLING_BUFF)),
        players,
      }, rng);
      engine.setData?.('rubeChance', `${check.reason}:${check.chance ?? ''}`);
      engine.setData?.('rubePlayers', String(players));
      if (check.spawn) spawnRube(engine);
    });
  },

  onStreetClear(engine) {
    // onPlayerExit: the Rube leaves with you.
    if (rube) {
      if (typeof rube.stopSong === 'function') rube.stopSong();
      closeModal();
      rube = null;
    }
    publish(engine);
  },

  onNewDay() {
    rollRubeDay(state, dayKey());
  },

  onTick(dtMs, now, engine) {
    if (autoplayAt && now >= autoplayAt) autoplay(engine, now);
    // Rube Lure buff: tryRubeLure every 5 s until he comes.
    if (state.lureActive && !rube && now >= lureAt && catalog) {
      lureAt = now + RUBE_LURE_TICK_MS;
      if (streetCanHostRube(streetCtx(engine)) && spawnRube(engine, { summoned: true })) {
        state.lureActive = false;
        // H4: persist lureActive=false right away so F5 after Offer 5/5 cannot respawn a free summoned Rube.
        engine.save?.({ flush: true });
        try { saveStore?.flush?.()?.catch?.(() => {}); } catch { /* store unavailable */ }
        publish(engine);
      }
    }
    if (!rube) return;
    const spr = rube.sprite;
    const p = engine.player;
    if (rube.removeAt && now >= rube.removeAt) return removeRube(engine);
    if (rube.leaveAt && now >= rube.leaveAt && !modal?.open) {
      rube.leaveAt = 0;
      die(engine);
    }
    if (!spr.visible) return; // waiting for his spawn sheet
    if (rube.phase === 'spawn_in' && now - rube.spawnedAt >= START_MOVING_MS) {
      rube.phase = 'walk';
      setClip(engine, 'walk');
    }
    if (rube.phase === 'walk' && p) walkTick(engine, dtMs, now);
    else if ((rube.phase === 'waiting' || rube.phase === 'stuck') && p && now >= rube.repathAt) repath(engine, now);
    // The sheets face right (as Tiny Speck drew him); flip when he walks or looks left.
    spr.scale.x = rube.facing > 0 ? 1 : -1;
  },

  verbsFor(target, engine) {
    if (target.classId !== RUBE_CLASS || !rube) return [];
    const done = rube.visit.done;
    return [{ id: 'talk_to', label: 'Talk to', enabled: !done && Boolean(catalog), reason: RUBE_TEXT.done, tooltip: RUBE_TEXT.tooltip, durationMs: 0 }];
  },

  runVerb(target, verbId, engine) {
    if (target.classId !== RUBE_CLASS || verbId !== 'talk_to') return false;
    talk(engine);
    return true;
  },

  packVerbs(classTsid, engine) {
    if (classTsid !== 'essence_of_rubeweed') return [];
    const check = imbibeCheck(state, { street: streetCtx(engine), dead: hellFeature.isDead?.() });
    return [{ id: 'imbibe', label: 'Imbibe', enabled: check.ok, reason: check.msg || '', tooltip: 'Drink to become infused with the potent (and quite unpleasant) smell of Rube', primary: check.ok }];
  },

  runPackVerb(classTsid, verbId, engine) {
    if (classTsid !== 'essence_of_rubeweed' || verbId !== 'imbibe') return false;
    const res = imbibeRubeweed(state, engine.inv, { street: streetCtx(engine), dead: hellFeature.isDead?.() });
    last = res.msg;
    engine.pushActivity?.(res.msg);
    engine.toast?.(res.msg, 3200);
    if (res.ok) {
      lureAt = Date.now() + 1000;
      loadCatalog();
      engine.refreshPack?.();
      engine.save?.();
    }
    publish(engine);
    return true;
  },

  save() {
    return { version: 1, ...state };
  },

  restore(slice) {
    state = createRubeState(slice || {});
  },

  /** QA / tests. */
  _state() {
    return { state, rube, last };
  },
  _reset() {
    state = createRubeState();
    rube = null;
    last = '';
    demoDone = false;
    autoplayAt = 0;
    autoplayStep = 0;
  },
  _spawnChance: rubeSpawnChance,
};
