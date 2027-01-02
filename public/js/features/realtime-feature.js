/**
 * Other players on the street (multiplayer phase 3, Austin's plan of
 * 2026-10-25): their Glitches walk, jump and climb where they really are,
 * with name plates; Local chat reaches them (bubbles over the speaker, the
 * dock's lines, a short chat log) and emotes play on their Glitch. The
 * connection is js/realtime-client.js; the server is groddle-afternoon-server (Go), opened
 * with a ticket from Minn (groddle/v1/realtime).
 *
 * Multiplayer only (engine.mode). In solo this feature does nothing at all:
 * no socket, no UI, no hooks answer.
 *
 * - The street is engine.streetTsid; private places (transient instances,
 *   quest rooms, scenes, the player's home) leave the street, so nobody
 *   sees you there and you see nobody.
 * - Local chat: the dock's input is the chat; "/" focuses it, Escape leaves
 *   it (game.js keydown already ignores keys typed in an input). Your own
 *   lines show under your account name (playerChatName). /happy, /surprise
 *   and /angry (or /emote <name>) play an emote, as do the log's buttons.
 * - The dock gets a status row: Connecting, "N here", Offline retrying,
 *   "Playing somewhere else" (close 4001: never reconnects by itself; Play
 *   here reloads, for the newest save, and takes the character back), and
 *   the chat log toggle.
 * - The typing mark (G366, main.js doLocalChatStart 1677-1694): starting a
 *   Local chat line (the input gets text that is no slash command, with the
 *   Local tab in front) tells the street once per line, at most each 4 s
 *   (ChatArea.as 529-537, ACTIVITY_TIMER 4000); the others see a small "…"
 *   over your head for 5 s (duration 5000), gone as soon as your line comes
 *   (doLocalChat 1758 overlay_dismiss). The typer never sees their own
 *   (apiSendAnnouncementX). G892: the mark is Tiny Speck's own
 *   typing_in_location_overlay (glitch-overlays/Elip_while_typing.fla, its source:
 *   tools/overlays/build.mjs), white dots coming in one by one, 40 px wide (the
 *   source's width), standing over the name plate (ours: the source's delta_y -130
 *   sat where the remake's plate is). A blocked player's mark never shows.
 *   QA: &typingdemo=1 draws it over your own Glitch, solo or online.
 * - The modern skin's Social drawer (engine.social, js/ui/social-drawer.js)
 *   is the chat log there: the state pill and Play here sit in its head, the
 *   arrivals and notes go to its Local tab with the emote buttons over them,
 *   and "/" is the drawer's.
 *
 * - An administrator's teleport (v0.2.2, js/admin-teleport.js): the server's
 *   {"t":"teleport","street","x"?,"y"?,"by":"admin"} (sent only on the site's
 *   signed call, groddle-afternoon-server teleport.go) has already taken you
 *   off your street; the game enters the new one the ordinary way, quietly
 *   (at the spot when one came, else where an arrival lands), says
 *   "An administrator moved you to <street>." and saves. Nothing joins a
 *   street until the move is done.
 *
 * - The administrators' console (js/admin-console-mp.js, groddle-afternoon-server
 *   admin.go): admin_message opens "Message from an administrator"; booted
 *   says "An administrator signed you out: <reason>." and the client stops
 *   reconnecting (4010 'booted'; a ban 4011 'suspended'); admin_give applies a
 *   ledger give once (ledgerReceipt) to the pack and purse; admin_refill fills
 *   mood and energy. Like the teleport, only the site's signed calls send them.
 *
 * QA: canvas data realtimeState, realtimeHere, realtimePlayers,
 * realtimeStreet, realtimeLastSaid, realtimeTypingSent (marks sent),
 * realtimeTyping (ids showing the mark), realtimeNames (ids whose names are drawn, I1479), realtimeTeleport (the street an
 * administrator sent you to, once there); window.groddleRealtime in multiplayer.
 */

import { chatBubble, putSlash } from '../ui/chat-input.js?v=f9d7e0d3';
import { createMinnAccount } from '../minn-account.js?v=d29d2312';
import { EMOTES, bindPageLifecycle, createRealtimeClient, createTrack, pushSample, sampleTrack } from '../realtime-client.js?v=896ae350';
import { DANCE_POSE, danceStep, danceStill } from '../dance.js?v=3984a4c4';
import { ANIM_FPS, EMOTION_MS, animForState, crowdScaleX, poseSheetFor } from '../avatar-anims.js?v=67a1e88f';
import { redrawFrame } from '../avatar-pack.js?v=33f84057';
import { movedLine } from '../admin-teleport.js?v=c4d28509';
import { ADMIN_TEXT, applyAdminGive, applyAdminRefill, showAdminMessage, showBooted } from '../admin-console-mp.js?v=8d6c6e44';
import { savedThrough, saveStore } from '../save-store.js?v=26cb01ad';
import { createOwedBook } from '../owed-book.js?v=fbbefb52';
import { STREET_INDEX } from '../street-loader.js?v=cb1145ad';
import { HOME_APARTMENT_TSID, HOME_INTERIOR_TSID, HOME_STREET_TSID, HOME_TREEHOUSE_TSID, isHomePlaceTsid } from '../homes.js?v=25fc3f8b';
import { homeRoomKey, readRoomStreet } from '../home-rooms.js?v=6bb87bd6';
import { HALL_STREET_JOBS } from '../group-hall-street.js?v=e3313d1f';
import { hallRoomJob } from '../group-hall-social.js?v=7d9994bc';
import { appendLinkedText } from '../chat-links.js?v=b227b1a5';
import { lineKey } from '../chat-reactions.js?v=e2534d9c';
import { isPhoneDevice, isTabletDevice } from '../touch-controls.js?v=d0066540';
import { playOverlay } from '../overlays.js?v=fdf747d6';
import { sharedStreet } from '../shared-street.js?v=db8ffbbe';
import { anchorBottomCentre } from '../sprite-feet.js?v=d14cf546';
import { NAMEPLATE_STYLE } from '../world-text.js?v=965e337a';
import { createCrowdNames, NAME_RANK } from '../crowd-names.js?v=7050029d';
import { PUBLIC_HIDE } from '../public-picture.js?v=1a0b03fa';
import { PLAY_HERE_STATES } from '../online-request.js?v=5fa7a635';
import { createPlayHerePrompt } from '../play-here-prompt.js?v=9f330d0d';
import { createRemoteIdles, remoteIdleCap } from '../remote-idles.js?v=6b4eb708';
import { madeId, madeVersion, ownMade } from '../made-for-you.js?v=e835cd16';

/** The street the server knows you on (js/shared-street.js, R31); kept here for its callers. */
export { sharedStreet };

export const REALTIME_FEATURE_ID = 'realtime';
/** Lines kept in the chat log. */
export const LOG_LINES = 40;
const BUBBLE_MS = 7200;
/** #349: another player's rise and fall (js/avatar-anims.js; Ticket 71's liftTriple), when bubbles keep off where they stood. */
const SPEECH_AIRBORNE = new Set(['lift', 'liftTriple', 'fall']);
const LOOK_CHECK_MS = 2000;
const PLATE_Y = -150;
/** Ours: px a seated (sit) or lying (lie, nap) Glitch's name plate comes down (its head is that much lower). */
const POSE_PLATE_DROP = Object.freeze({ sit: 24, lie: 50, nap: 50 });
/** G366: the mark lasts this long (main.js:1682 duration 5000) unless the line comes first. */
export const TYPING_MS = 5000;
/** One mark per line, and no sooner than this after the last (ChatArea.as:65 ACTIVITY_TIMER). */
export const TYPING_EVERY_MS = 4000;
/** The mark's foot, just over the name plate. */
export const TYPING_Y = PLATE_Y - 24;
/** G892: main.js doLocalChatStart 1680-1694: typing_in_location_overlay, width 40, height 40, no bubble. */
export const TYPING_OVERLAY = Object.freeze({ key: 'typing_in_location_overlay', wh: 40 });

/**
 * Whether a line in the chat input should show the typing mark: some text, no
 * slash command (ChatArea.as:534 skips the slash key: a command is no line),
 * and Local in front (a party, group or Butler chat is not the street).
 */
export function typingCounts(text, localTab = true) {
  const t = String(text || '').trim();
  return Boolean(t) && !t.startsWith('/') && localTab !== false;
}

/** main.js doLocalChat 1709, the same words the channels answer (groddle-afternoon-server channels.go). */
export const LOCAL_SUSPENDED = "Sorry, you're currently suspended from this chat.";

/**
 * G892: play the typing mark in `layer` standing on `at()` (a remote player's root, at its
 * TYPING_Y, so it moves with them) while `alive()` holds; the overlay loops its 50 frames at
 * 36 fps. Returns the overlay handle.
 */
export function playTypingMark(PIXI, layer, at, alive) {
  return playOverlay(PIXI, TYPING_OVERLAY.key, { layer, at, wh: TYPING_OVERLAY.wh, durationMs: 0, loop: true, alive });
}

/**
 * Close code 4012 (alternate characters, Austin 2026-11-12): another character of this login came
 * online, here or on another device, so this window's Glitch left the streets and does not come back.
 */
export const OTHER_CHARACTER_TEXT = Object.freeze({
  state: 'Playing as another character',
  note: "You're playing as another character in another window.",
});

/**
 * #670 (G1324): the window slept or went silent a long time, so it did not connect again by itself
 * (realtime-client.js SLEPT_MS; Glitch asked to reload, NetController.as 596-603). Play here does.
 */
export const ASLEEP_TEXT = Object.freeze({
  state: 'This window was asleep',
  note: 'This window was asleep. Play here?',
});

/** #733: what a greyed emote says while the window waits on Play here. */
export const PLAY_HERE_TIP = 'Press Play here to play in this window again';

/**
 * #733 (Austin 2026-11-27): while the window waits on Play here (js/online-request.js
 * PLAY_HERE_STATES) the emote buttons (and a phone's Hi) reach nobody, the client having left every
 * street: they are greyed with PLAY_HERE_TIP, so Play here is the one thing to press. Back online,
 * each gets its own tip back.
 */
export function greyForPlayHere(buttons, state) {
  const waiting = PLAY_HERE_STATES.has(state);
  for (const b of buttons || []) {
    if (Boolean(b.disabled) === waiting) continue;
    b.disabled = waiting;
    if (waiting) {
      b.dataset.playHereTitle = b.getAttribute('title') || '';
      b.setAttribute('title', PLAY_HERE_TIP);
    } else if (b.dataset.playHereTitle !== undefined) {
      if (b.dataset.playHereTitle) b.setAttribute('title', b.dataset.playHereTitle);
      else b.removeAttribute('title');
      delete b.dataset.playHereTitle;
    }
  }
  return waiting;
}

/**
 * Welcome card tab (2026-11-27): the save's yield to another tab of this browser (js/save-store.js
 * yieldTo: 'elsewhere' by 'window', which offers only Play here). A save taken on another device
 * offers Keep this window's game, so it is not one.
 */
export function tabYielded(detail) {
  return detail?.state === 'elsewhere' && detail?.by === 'window';
}

/** The pill's words for a client state (plain remake copy, no em-dashes). */
export function statusText(state, { here = 0, attempt = 0 } = {}) {
  switch (state) {
    case 'online': return here > 1 ? `${here} here` : 'Just you here';
    case 'connecting': return attempt > 0 ? 'Offline, retrying' : 'Connecting';
    case 'offline': return 'Offline, retrying';
    case 'replaced': return 'Playing somewhere else';
    case 'asleep': return ASLEEP_TEXT.state;
    case 'other-character': return OTHER_CHARACTER_TEXT.state;
    case 'signed-out': return 'Signed out';
    case 'off': return 'Others are off on this site';
    case 'booted': return ADMIN_TEXT.stateBooted;
    case 'suspended': return ADMIN_TEXT.stateSuspended;
    case 'stopped': return 'Offline';
    default: return 'Connecting';
  }
}

/** The emote a chat line asks for (/happy, /surprise, /angry, /emote <name>), or null. */
export function emoteCommand(text) {
  const m = /^\/(?:emote\s+)?([a-z]+)\s*$/i.exec(String(text || '').trim());
  if (!m) return null;
  const word = m[1].toLowerCase();
  const e = word === 'surprised' ? 'surprise' : word;
  return EMOTES.includes(e) ? e : null;
}

/** Bureaucratic Hall scene street -> the street its door stands on (bureaucratic-halls-feature HALL_DOORS). */
const HALL_SCENE_BACK = Object.freeze({
  HALL_LIF101O8CDQ1AMU: 'GLI32G3NUTD100I',
  HALL_LDOCV86VHCD245F: 'GA5I10NJDL52TKD',
  HALL_LIF2E3LVGK82J7Q: 'GA91JUQT2G82GUL',
});

/**
 * Own realtime home street (HOME_<me>, HOUSE_<me>[_<1|2>], TOWER_<me>_<0-9>, APT_<me>, TREE_<me>, MODEL_<me>_<n>)
 * -> { tsid, opts } for engine.enter, or null when `street` is not `me`'s own home.
 */
function ownHomeReturn(street, me) {
  if (!(Number(me) > 0)) return null;
  const s = String(street || '').replace(/^((?:APT|TREE)_[1-9][0-9]{0,17})_[1-9][0-9]?$/, '$1');
  // A model home is told by its own number, for each has a scene of its own (js/home-rooms.js).
  const own = readRoomStreet(street);
  if (own?.kind === 'model') return own.owner === Number(me) ? { tsid: homeRoomKey(own.kind, own.room), opts: {} } : null;
  // R99: a second apartment or treehouse (APT_<me>_1) goes back as the first does: the room last shown.
  const m = /^(HOME|HOUSE|APT|TREE)_([1-9][0-9]{0,17})$|^HOUSE_([1-9][0-9]{0,17})_([12])$|^TOWER_([1-9][0-9]{0,17})_([0-9])$/.exec(s);
  if (!m) return null;
  const owner = Number(m[2] || m[3] || m[5]);
  if (owner !== Number(me)) return null;
  if (m[5]) return { tsid: HOME_INTERIOR_TSID, opts: { towerFloor: Number(m[6]) } };
  if (m[3]) return { tsid: HOME_INTERIOR_TSID, opts: { homeFloor: Number(m[4]) } };
  if (m[1] === 'HOME') return { tsid: HOME_STREET_TSID, opts: {} };
  if (m[1] === 'HOUSE') return { tsid: HOME_INTERIOR_TSID, opts: { homeFloor: 0 } };
  if (m[1] === 'APT') return { tsid: HOME_APARTMENT_TSID, opts: {} };
  if (m[1] === 'TREE') return { tsid: HOME_TREEHOUSE_TSID, opts: {} };
  return null;
}

/**
 * Where streetRefused sends the player when the server refuses `client.wanted`: back to the street
 * or own home place the server last confirmed (`client.street || client.lastStreet`), never the
 * starter street unless no known place can be resolved.
 */
export function refusedBackTarget(engine, client) {
  const asked = String(client?.wanted || '');
  const was = String(client?.street || client?.lastStreet || '');
  const me = Number(client?.me?.id) || 0;
  if (was && was !== asked) {
    if (engine.streetExists?.(was)) {
      return { tsid: was, opts: was === HOME_INTERIOR_TSID ? { homePlace: 'house' } : {} };
    }
    const ownHome = ownHomeReturn(was, me);
    if (ownHome && ownHome.tsid !== asked && engine.streetExists?.(ownHome.tsid)) return ownHome;
    const clubJob = hallRoomJob(was);
    const hallTsid = clubJob ? HALL_STREET_JOBS[clubJob]?.tsid : HALL_SCENE_BACK[was] || '';
    if (hallTsid && hallTsid !== asked && engine.streetExists?.(hallTsid)) return { tsid: hallTsid, opts: {} };
  }
  const ret = String(engine?.sceneReturnTo?.tsid || '');
  if (ret && ret !== asked && engine.streetExists?.(ret)) return { tsid: ret, opts: {} };
  return { tsid: STREET_INDEX.default, opts: {} };
}

/**
 * Lane tphard (groddle-afternoon-server streetgate.go): the server refused the street this game asked
 * to stand on with others (a street a normal game never shares), "street_unavailable" with Glitch's
 * "Your teleportation target is unavailable." (players/inc_teleportation.js 228). The player goes
 * back to the street or own home place the server last had them on, as the home and hall refusals
 * send a visitor back (neighbours-mp-feature goBack); a game that never had one goes to the starter
 * street. Only once per street asked for, so a refusal never bounces back and forth. Returns where
 * it sent them, or ''.
 */
export function streetRefused(engine, client, message = '', seen = new Set()) {
  const asked = String(client?.wanted || '');
  if (!asked || seen.has(asked)) return '';
  seen.add(asked);
  const target = refusedBackTarget(engine, client);
  const back = target.tsid;
  const text = message || 'Your teleportation target is unavailable.';
  engine.toast?.(text, 4200);
  engine.pushActivity?.(text);
  if (!back || back === asked) return '';
  // R46: a false answer means the trip back failed and engine.enter already told the player why.
  const goBack = async () => {
    if ((await engine.enter?.(back, { quiet: true, bypassFeatureGates: true, ...target.opts })) !== false) return;
    console.warn('[realtime] the way back from a refused street failed', back);
    const fallback = isHomePlaceTsid(back) && back !== HOME_STREET_TSID && engine.streetExists?.(HOME_STREET_TSID)
      ? HOME_STREET_TSID
      : STREET_INDEX.default;
    if (fallback && fallback !== back && fallback !== asked) {
      if ((await engine.enter?.(fallback, { quiet: true, bypassFeatureGates: true })) === false) {
        console.warn('[realtime] fallback from a refused street failed', fallback);
      }
    }
  };
  goBack().catch((err) => console.warn('[realtime] back from a refused street', err));
  return back;
}

/** Where the player's Glitch stands, as the server takes it. */
export function poseOf(player) {
  const anim = player?.glitchState || 'stand';
  return {
    x: Number(player?.x) || 0,
    y: Number(player?.y) || 0,
    dir: player?.facing === 'left' ? -1 : 1,
    // Ticket 71: a triple jump's rise goes as its own word, so a follower takes the same step.
    anim: anim === 'lift' && player?.tripleJumping === true ? 'liftTriple' : anim,
  };
}

/** What others draw you with: the character builder's vector look. */
/**
 * #935: a new outfit on a street, as Glitch sent it (avatar_update, players/inc_avatar.js 704-714):
 * the look alone, so nobody sees "left" then "is here" and no hall line place, challenge or game grace
 * goes with it. A server without look frames (hello said nothing of them) gets the join again.
 * Returns which went: 'look' or 'join'.
 */
export function sendNewLook(client, street, pose, look) {
  if (client.look?.(look)) return 'look';
  client.join({ street, ...pose, look });
  return 'join';
}

export function lookOf(engine) {
  const vector = engine?.playerAppearance?.vector;
  // I838: the piece made for you, by its number, while it is on (js/made-for-you.js).
  const made = ownMade();
  return { v: 1, vector: vector && typeof vector === 'object' ? vector : {}, ...(made ? { made } : {}) };
}

/**
 * Draw order of another player's Glitch. The client adds each PC under its OTHER_AV marker
 * (MiddleGroundRenderer.addOtherAvatar, LayerRenderer.addUnder), so the one who arrived last is
 * drawn over the earlier ones, never by height; all of them sit over the items and under your
 * own avatar (YOUR_AVATAR, zIndex 50). `order` counts arrivals on this client.
 */
export function remoteAvatarZ(order) {
  const n = Math.max(0, Math.floor(Number(order) || 0)) % 9000;
  return 49 + n / 10000;
}

/** I1479: the player pointed at stands before the other players (still under you), so their name shows whole. */
const POINTED_Z = 49.95;

const STYLE = `
.mp-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem; margin: 0 0 0.3rem; pointer-events: auto; font: 600 var(--fs-xs)/var(--lh-snug) var(--font-system); }
.mp-state { display: inline-flex; align-items: center; gap: var(--sp-3); padding: 0.2rem 0.55rem; border-radius: var(--radius-pill); color: var(--c-green-34); background: color-mix(in srgb, var(--surface-moss) 94%, transparent); box-shadow: var(--shadow-1); }
.mp-state::before { content: ''; width: 7px; height: 7px; border-radius: var(--radius-round); background: var(--c-gold-76); }
.mp-state[data-state="online"]::before { background: var(--c-lime-67); }
.mp-state[data-state="offline"]::before, .mp-state[data-state="replaced"]::before, .mp-state[data-state="asleep"]::before, .mp-state[data-state="signed-out"]::before, .mp-state[data-state="stopped"]::before, .mp-state[data-state="booted"]::before, .mp-state[data-state="suspended"]::before, .mp-state[data-state="other-character"]::before { background: var(--c-red-59); }
.mp-state[data-state="off"]::before { background: var(--c-sand-67); }
.mp-bar button { font: inherit; border: 0; border-radius: var(--radius-pill); padding: 0.2rem var(--sp-5); cursor: pointer; color: var(--text-heading); background: color-mix(in srgb, var(--surface-card) 92%, transparent); box-shadow: var(--shadow-1); }
.mp-bar button[aria-pressed="true"] { background: var(--c-mauve-93); }
.mp-bar button[hidden] { display: none; }
.mp-log { list-style: none; margin: 0 0 0.3rem; padding: var(--sp-3) var(--sp-4); max-height: 9.5rem; overflow-y: auto; pointer-events: auto; border-radius: var(--radius-md);
  background: color-mix(in srgb, var(--surface-card) 95%, transparent); box-shadow: var(--shadow-2); color: var(--text); font: var(--fs-sm)/var(--lh-normal) var(--font-system); }
.mp-log[hidden] { display: none; }
.mp-log li { margin: var(--sp-1) 0; overflow-wrap: anywhere; white-space: pre-line; }
.mp-log li b { color: var(--c-violet-50); }
.mp-log li.is-note { color: var(--text-muted); font-style: italic; }
.mp-log .mp-emotes { display: flex; gap: 0.3rem; flex-wrap: wrap; margin-top: var(--sp-3); }
.mp-emotes button:disabled { opacity: 0.45; cursor: not-allowed; }
.social-status-slot [data-realtime-play-here] { min-height: 28px; padding: 0 var(--sp-5); border: 1px solid var(--accent); border-radius: var(--radius-pill); background: var(--accent); color: var(--accent-text); font: inherit; font-size: var(--fs-sm); font-weight: 800; cursor: pointer; }
.social-status-slot [data-realtime-play-here][hidden] { display: none; }
.mp-log .mp-emotes button { font: 600 var(--fs-xs)/var(--lh-snug) var(--font-system); border: 0; border-radius: var(--radius-pill); padding: 0.2rem var(--sp-5); cursor: pointer; color: var(--text-moss); background: var(--surface-moss); box-shadow: inset 0 0 0 1px var(--c-lime-85); }
`;

const EMOTE_LABELS = { happy: 'Happy', surprise: 'Surprised', angry: 'Angry' };

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  if (text) node.textContent = text;
  return node;
}

/**
 * The drawn Glitches still holding frames of a freed idle sheet: those drawn from a pack
 * whose anims game.js just refilled (dropIdleSheet), skipping the gone and the never drawn.
 */
export function remotesOnFreedFrames(remotes, anims) {
  const out = [];
  for (const r of remotes) {
    if (!r?.st || !r.body || r.body.destroyed || !anims?.has(r.pack?.anims)) continue;
    out.push(r);
  }
  return out;
}

/** One running multiplayer session: the client, the drawn Glitches and the dock UI. */
function createSession(engine) {
  const boot = globalThis.GRODDLE_MP_BOOT || {};
  const account = createMinnAccount({ baseUri: document.baseURI, nonce: boot.nonce || '' });
  const client = createRealtimeClient({ ticket: () => account.realtimeTicket(), baseUri: document.baseURI });
  // R3: owed results are applied once by oid (the book is in this feature's save slice) and acked
  // after the save holding them lands.
  client.useOwedStore(owedStore(engine));
  const remotes = new Map();
  /** Arrivals so far, for remoteAvatarZ. */
  let arrivals = 0;
  const log = [];
  let lookJson = '';
  let lookAppRef = null;
  let lookVecRef = null;
  let lookMade = 0;
  let lookCheckAt = 0;
  /** An administrator's teleport under way: no join until the game is on the new street. */
  let teleporting = false;
  // #769: other players idle as yours does (idle4 standing, their random idles, the doze), their
  // idle sheets loaded lazily and under a cap (js/remote-idles.js).
  const idleSheets = createRemoteIdles({
    ensure: (pack, name) => engine.glitchIdleSheet?.(pack, name) ?? false,
    drop: (pack, name) => engine.dropGlitchIdleSheet?.(pack, name) === true,
    own: () => engine.player?.pack || null,
    cap: remoteIdleCap({ device: globalThis.GRODDLE_DEVICE, deviceMemory: globalThis.navigator?.deviceMemory ?? null }),
    // The sheet is in: each Glitch drawn from it starts its animation again from the real frames.
    onReady: (pack) => {
      for (const r of remotes.values()) if (r.pack.anims === pack.anims && !r.body.destroyed) r.st = null;
    },
  });

  // —— Dock UI ——
  const style = el('style', { id: 'realtime-css' });
  style.textContent = STYLE;
  document.head.append(style);
  const dock = document.getElementById('local-chat-dock');
  const form = document.getElementById('local-chat-form');
  const input = document.getElementById('local-chat-input');
  const bar = el('div', { class: 'mp-bar', 'data-realtime-bar': '' });
  const pill = el('span', { class: 'mp-state', role: 'status', 'aria-live': 'polite', 'data-state': 'connecting' }, 'Connecting');
  const logBtn = el('button', { type: 'button', 'aria-pressed': 'false', 'aria-controls': 'mp-log', 'data-realtime-log-btn': '' }, 'Chat log');
  const hereBtn = el('button', { type: 'button', hidden: true, 'data-realtime-play-here': '' }, 'Play here');
  bar.append(pill, logBtn, hereBtn);
  const logList = el('ol', { id: 'mp-log', class: 'mp-log', hidden: true, 'aria-label': 'Chat log' });
  const emoteRow = el('div', { class: 'mp-emotes' });
  for (const e of EMOTES) {
    const b = el('button', { type: 'button', 'data-emote': e }, EMOTE_LABELS[e] || e);
    b.addEventListener('click', () => emote(e));
    emoteRow.append(b);
  }
  // #1744 (I742, ours): key 4's AFK as a button, for a phone and for anyone who doesn't know the key.
  const away = el('button', { type: 'button', 'data-afk-toggle': '', title: 'Doze off, or wake up again (key 4)' }, 'Away');
  away.addEventListener('click', () => engine.toggleAfk?.());
  emoteRow.append(away);
  // A phone and a tablet (#1786) have no key 5: Hi sits beside the emotes and does what the key does (hi-signs-feature.js
  // listens for [data-say-hi]).
  if (isPhoneDevice() || isTabletDevice()) emoteRow.append(el('button', { type: 'button', 'data-say-hi': '', title: 'Say hi (key 5)' }, 'Hi'));
  const social = engine.social || null;
  if (social) {
    // The drawer's Local tab is the chat log: the pill and Play here go in its head, the emotes over Local.
    social.statusSlot?.append(pill, hereBtn);
    social.channel('local', { header: emoteRow });
  } else if (dock && form) {
    dock.insertBefore(bar, form);
    dock.insertBefore(logList, dock.firstChild);
  }
  if (input && !social) input.placeholder = 'Chat with this street (press /)';
  logBtn.addEventListener('click', () => {
    const open = logList.hidden;
    logList.hidden = !open;
    logBtn.setAttribute('aria-pressed', String(open));
    if (open) renderLog();
  });
  // The other window may have saved since this one loaded (the save pill says
  // so): reload for the newest save, which also takes the character back.
  // Play here reloads: the page loads the stored save, never keeps this window's copy over it
  // (#670: a window that slept may hold a copy from before the sleep; its store refuses a takeover).
  const playHere = () => {
    client.stop();
    location.reload();
  };
  hereBtn.addEventListener('click', playHere);
  // #1021: waiting on Play here covers the whole game with one card and its Play here (Glitch's
  // "Reload the game?", TSFrontController.as maybeReload 4557-4578), on every screen and in both
  // interfaces: never only the drawer's button and a toast. It never reconnects by itself.
  const prompt = createPlayHerePrompt({ doc: document, win: window, onPlayHere: playHere });
  /** QA: canvas data playHereScreen, '<state>:card' or '<state>:aside' (the save's card is up), '' when down. */
  let promptSaid = null;
  function syncPrompt() {
    prompt.sync(client.state);
    const said = prompt.open ? `${prompt.state}:${prompt.cardShown ? 'card' : 'aside'}` : '';
    if (said === promptSaid) return;
    promptSaid = said;
    engine.setData?.('playHereScreen', said);
  }
  // Another tab of this browser took the character as it loaded (its Welcome card up): this window
  // waits on Play here now, greyed like any replaced window, not only once that tab presses Start.
  window.addEventListener('groddle:save-state', (e) => {
    if (tabYielded(e?.detail)) client.yieldedToTab();
  });

  function renderLog() {
    if (logList.hidden) return;
    const items = log.map((line) => {
      const li = el('li', line.note ? { class: 'is-note' } : {});
      if (line.note) appendLinkedText(li, line.text, { styles: false });
      else {
        li.append(el('b', {}, `${line.name}: `));
        appendLinkedText(li, line.text);
      }
      return li;
    });
    logList.replaceChildren(...items, emoteRow);
    logList.scrollTop = logList.scrollHeight;
  }

  function addLog(line) {
    log.push(line);
    while (log.length > LOG_LINES) log.shift();
    renderLog();
    // The drawer's Local tab: notes come from here; spoken lines from engine.chatLine and game.js.
    if (line.note) social?.push('local', { note: true, text: line.text });
  }

  function publish() {
    const s = client.state;
    pill.dataset.state = s === 'connecting' && client.attempt > 0 ? 'offline' : s;
    pill.textContent = statusText(s, { here: client.here, attempt: client.attempt });
    hereBtn.hidden = !PLAY_HERE_STATES.has(s);
    greyForPlayHere(emoteRow.querySelectorAll('button'), s);
    syncPrompt();
    social?.refresh();
    engine.setData?.('realtimeState', s);
    engine.setData?.('realtimeHere', String(client.here));
    engine.setData?.('realtimeStreet', client.street);
    engine.setData?.('realtimePlayers', client.players.map((p) => p.name).join(','));
  }

  // —— Other players' Glitches ——
  const CROWD_1X_THRESHOLD = 8;
  const IDLE_STEP_EVERY_MS = 250;
  const HOLD_CHECK_MS = 1500;
  const HOLD_HYSTERESIS_PX = 120;
  let idleStepAt = 0;
  let holdCheckAt = 0;
  let pinnedIds = new Set();

  const REMOTE_PACK_CAP_LITE = 6;
  const REMOTE_PACK_CAP_DESKTOP = 24;
  const remotePackCap = () => (engine.liteMemory ? REMOTE_PACK_CAP_LITE : REMOTE_PACK_CAP_DESKTOP);
  const isCustomBakedPack = (pack) => Boolean(pack && !pack.pending && (pack.bakeScale || pack.lateLoader));

  function remotePackOpts(p, { allowBake = true } = {}) {
    // Count self (+1) so an 8+ player gathering drops remote avatar bakes to 1x instead of stalling older GPUs.
    const crowd = (client.players?.length || remotes.size) + 1 >= CROWD_1X_THRESHOLD;
    let priority = 1;
    if (crowd && engine.player) {
      const dist = Math.hypot((Number(p.x) || 0) - (Number(engine.player.x) || 0), (Number(p.y) || 0) - (Number(engine.player.y) || 0));
      priority = dist > 900 ? 2 : 1;
    }
    return { player: p.id, crowd, priority, allowBake };
  }

  function placeholderPackFor(r) {
    return engine.glitchPlaceholderPack?.(`remote-${r.id}`)
      || engine.glitchPack?.(null, { player: r.id, allowBake: false })
      || r.pack;
  }

  function demoteRemotePack(r) {
    const fallback = placeholderPackFor(r);
    if (!fallback || fallback === r.pack) return;
    r.pack = fallback;
    r.packCheckAt = 0;
    if (r.body && !r.body.destroyed) {
      const st = r.st || 'stand';
      r.st = null;
      applyAnim(r, st);
    }
  }

  function makeRemote(p, { allowBake = true } = {}) {
    const PIXI = engine.PIXI;
    const pack = engine.glitchPack(p.look, remotePackOpts(p, { allowBake }));
    const root = new PIXI.Container();
    const body = new PIXI.AnimatedSprite(pack.anims?.idle0?.length ? pack.anims.idle0 : [pack.idleFrame]);
    body.updateAnchor = true;
    body.animationSpeed = ANIM_FPS / 60;
    body.autoUpdate = true;
    body.gotoAndStop(0);
    // game.js setCulledAnimSleep detaches off-screen looping sprites from PIXI.Ticker.shared.
    root._cullAnimSprite = body;
    const name = new PIXI.Text({ text: p.name, style: NAMEPLATE_STYLE });
    anchorBottomCentre(name, 'text');
    name.y = PLATE_Y;
    const plate = new PIXI.Graphics();
    // I1479: the name's box, measured here once (js/crowd-names.js).
    const nameBox = { w: Math.ceil(name.width) + 14, h: Math.ceil(name.height) + 7, top: name.y - name.height - 4 };
    plate.roundRect(-Math.ceil(name.width / 2) - 7, name.y - name.height - 4, Math.ceil(name.width) + 14, Math.ceil(name.height) + 7, 7)
      .fill({ color: 0xfffdf5, alpha: 0.86 }).stroke({ width: 1, color: 0x5fa83a, alpha: 0.7 });
    root.addChild(body, plate, name);
    // G1283: a picture that can be shown publicly leaves another player and their name plate out.
    root.publicPicture = PUBLIC_HIDE;
    root.zIndex = remoteAvatarZ(arrivals++);
    root.eventMode = 'none';
    root.x = p.x;
    root.y = p.y;
    const r = {
      id: p.id,
      name: p.name,
      look: p.look,
      pack,
      root,
      body,
      st: null,
      track: createTrack({ x: p.x, y: p.y, dir: p.dir, anim: p.anim }, performance.now()),
      emote: null,
      emoteUntil: 0,
      typing: null,
      typingUntil: 0,
      packCheckAt: 0,
      target: { name: p.name, label: p.name, classId: 'pc_remote', sprite: root, artHeight: -PLATE_Y + 4 },
      plate,
      nameText: name,
      nameBox,
      baseZ: root.zIndex,
      plateDrop: 0,
    };
    return r;
  }

  function dropRemote(r) {
    engine.closeSay?.(r.target, { now: true });
    r.root.parent?.removeChild(r.root);
    if (!r.root.destroyed) r.root.destroy({ children: true });
    remotes.delete(r.id);
  }

  function holdPacks() {
    const all = [...remotes.values()];
    const cap = remotePackCap();
    const ownAnims = engine.player?.anims || null;
    const px = Number(engine.player?.x) || 0;
    const py = Number(engine.player?.y) || 0;
    const nextPinned = new Set();
    const heldPacks = [];
    const heldAnims = new Set();
    const customCandidates = [];
    for (const r of all) {
      // Default-look remotes and looks matching your own cost 0 extra VRAM: never consume cap slots.
      if (r.pack && !r.pack.pending && (!isCustomBakedPack(r.pack) || (ownAnims && r.pack.anims === ownAnims))) {
        nextPinned.add(r.id);
        heldPacks.push(r.pack);
        if (r.pack.anims) heldAnims.add(r.pack.anims);
        continue;
      }
      customCandidates.push(r);
    }
    if (customCandidates.length > cap && engine.player) {
      customCandidates.sort((a, b) => {
        const da = Math.hypot((a.root?.x || 0) - px, (a.root?.y || 0) - py) - (pinnedIds.has(a.id) ? HOLD_HYSTERESIS_PX : 0);
        const db = Math.hypot((b.root?.x || 0) - px, (b.root?.y || 0) - py) - (pinnedIds.has(b.id) ? HOLD_HYSTERESIS_PX : 0);
        return da - db;
      });
    }
    let customCount = 0;
    for (const r of customCandidates) {
      const sharedWithPinned = Boolean(r.pack?.anims && heldAnims.has(r.pack.anims));
      if (sharedWithPinned || customCount < cap) {
        nextPinned.add(r.id);
        if (r.pack) {
          heldPacks.push(r.pack);
          if (r.pack.anims) heldAnims.add(r.pack.anims);
        }
        if (!sharedWithPinned) customCount += 1;
      }
    }
    // #2252 / #2260: proactively demote any unpinned remote off its baked custom pack BEFORE
    // releasing it from holdGlitchPacks, so trimVectorBakes can never destroy a live sprite's texture.
    for (const r of all) {
      if (nextPinned.has(r.id)) continue;
      if (isCustomBakedPack(r.pack) && !heldAnims.has(r.pack.anims) && (!ownAnims || r.pack.anims !== ownAnims)) {
        demoteRemotePack(r);
      }
    }
    pinnedIds = nextPinned;
    engine.holdGlitchPacks?.(heldPacks);
  }

  function syncRoster() {
    const live = new Map(client.players.map((p) => [p.id, p]));
    const allowBake = live.size <= remotePackCap();
    for (const r of [...remotes.values()]) if (!live.has(r.id)) dropRemote(r);
    for (const p of live.values()) {
      // G1213: a new name (the server's renamed) redraws their Glitch with its new nameplate.
      const r = remotes.get(p.id);
      if (r && r.name !== p.name) {
        dropRemote(r);
      }
      if (!remotes.has(p.id)) remotes.set(p.id, makeRemote(p, { allowBake }));
    }
    holdPacks();
    publish();
  }

  function applyAnim(r, st) {
    // #769: standing is the idle4 loop (Glitch's STAND) once the look idles here.
    const idles = idleSheets.idles(r);
    if (r.st === st && r.idles === idles && r.body.textures) return;
    r.idles = idles;
    const { anim, loop, then, hold } = animForState(st, { idles, still: danceStill() });
    if (st === DANCE_POSE && r.st !== st) r.danceAt = performance.now();
    const anims = r.pack.anims || {};
    // A painted look paints this animation's sheet the first time someone plays it (G614): the
    // frames hold the still stand until it is in, then fill in place (framesReady).
    engine.needGlitchAnim?.(r.pack, anim);
    const frames = anims[anim]?.length ? anims[anim] : [r.pack.idleFrame];
    r.st = st;
    r.body.textures = frames;
    r.body.loop = Boolean(loop);
    r.body.onComplete = then && anims.fallLoop?.length
      ? () => {
          if (r.st !== st || r.body.destroyed) return;
          r.body.textures = anims.fallLoop;
          r.body.loop = true;
          r.body.gotoAndPlay(0);
        }
      : null;
    if (frames.length < 2 || hold) r.body.gotoAndStop(0);
    else r.body.gotoAndPlay(0);
  }

  /**
   * game.js freed an idle sheet: a Glitch with your look shares your pack, and if it is in
   * that idle its sprite still holds the old frames. Draw it again from the refilled pack
   * before the textures go (a destroyed texture stops the whole frame drawing).
   */
  function framesFreed(anims) {
    for (const r of remotesOnFreedFrames(remotes.values(), anims)) {
      const st = r.st;
      r.st = null;
      applyAnim(r, st);
    }
  }

  /**
   * game.js painted a sheet a look had left for later (a visitor's first jump, climb or emote)
   * and refilled the pack's frame lists in place: each Glitch drawn from it shows the frame it
   * is on from the new sheet, keeping its place in the animation.
   */
  function framesReady(anims) {
    for (const r of remotesOnFreedFrames(remotes.values(), new Set([anims]))) redrawFrame(r.body);
  }

  /**
   * game.js trimVectorBakes: these packs' baked sheets are about to be retired (#2252, #2260).
   * Move every live remote (even st === null) off them onto the placeholder pack before destruction.
   */
  function packsEvicted(anims) {
    if (!anims?.size) return;
    for (const r of remotes.values()) {
      if (r?.pack?.anims && anims.has(r.pack.anims)) demoteRemotePack(r);
    }
  }

  // —— Names in a crowd (I1479, js/crowd-names.js) ——
  const crowdNames = createCrowdNames();
  let namesShown = null;

  /** The player pointed at (or tapped: their menu is open), or null. */
  function pointedPlayer() {
    const at = engine.interactionTarget?.() || engine.hoverInfo?.().target;
    return at?.classId === 'pc_remote' && remotes.has(at.playerId) ? at.playerId : null;
  }

  function nameRows() {
    const party = new Set(engine.query?.('partyMemberIds') || []);
    const buddies = new Set((engine.query?.('buddyNames') || []).map((b) => Number(b.id)));
    const rows = [];
    for (const r of remotes.values()) {
      if (r.root.destroyed) continue;
      const { x, y } = r.root;
      const rank = party.has(r.id) ? NAME_RANK.party : buddies.has(Number(r.id)) ? NAME_RANK.buddy : NAME_RANK.other;
      rows.push({ id: r.id, x, y: y + r.nameBox.top + r.plateDrop, w: r.nameBox.w, h: r.nameBox.h, px: x, py: y, rank });
    }
    return rows;
  }

  function drawNames(t) {
    const point = pointedPlayer();
    const shown = crowdNames.step(t, nameRows, { me: engine.player, point });
    for (const r of remotes.values()) {
      if (r.root.destroyed) continue;
      const on = shown.has(r.id);
      if (r.plate.visible !== on) r.plate.visible = r.nameText.visible = on;
      // A seat sets its own depth (seats-feature.js), so somebody sitting is left where they are.
      if (r.id === point && !r.plateDrop) {
        if (r.root.zIndex === r.baseZ) r.root.zIndex = POINTED_Z;
      } else if (r.root.zIndex === POINTED_Z) r.root.zIndex = r.baseZ;
    }
    if (shown === namesShown) return;
    namesShown = shown;
    engine.setData?.('realtimeNames', [...shown].join(','));
  }

  function drawRemotes(t) {
    const layer = engine.entityLayer;
    const wall = Date.now();
    let swapped = false;
    if (remotes.size > remotePackCap() && t >= holdCheckAt) {
      holdCheckAt = t + HOLD_CHECK_MS;
      holdPacks();
    }
    for (const r of remotes.values()) {
      if (r.root.destroyed) {
        const p = client.players.find((q) => q.id === r.id);
        remotes.delete(r.id);
        if (p) remotes.set(p.id, makeRemote(p, { allowBake: pinnedIds.has(p.id) }));
        swapped = true;
        continue;
      }
      // Belt-and-suspenders guard (#2252, #2260): if a sprite ever ends up on a destroyed source,
      // immediately swap to the placeholder pack so it never renders invisible or loops dead draws.
      if (r.body?.texture?.source?.destroyed) {
        demoteRemotePack(r);
        swapped = true;
      }
      // A street rebuild empties the entity layer; put them back.
      if (layer && r.root.parent !== layer) layer.addChild(r.root);
      // The location's avatar filter (game.js setAvatarTone) on their Glitch, not their name.
      const tone = engine.avatarTone || null;
      if ((r.body.filters?.[0] || null) !== tone) r.body.filters = tone ? [tone] : null;
      // I838: a piece made for them came since they were drawn (js/made-for-you.js).
      const pinned = pinnedIds.has(r.id);
      if ((r.pack.pending || (madeId(r.look?.made) && r.madeAt !== madeVersion())) && t >= r.packCheckAt) {
        r.packCheckAt = t + (pinned ? 400 : 1600);
        const next = engine.glitchPack(r.look, remotePackOpts({ id: r.id, x: r.root.x, y: r.root.y }, { allowBake: pinned }));
        if (!next.pending) {
          r.madeAt = madeVersion();
          r.pack = next;
          r.st = null;
          swapped = true;
        }
      }
      const at = sampleTrack(r.track, t);
      if (!at) continue;
      r.root.x = at.x;
      r.root.y = at.y;
      // #349: speech bubbles keep off where a jumping player stood (game.js speechAvoidBoxes).
      r.target.airborne = SPEECH_AIRBORNE.has(at.anim);
      // #758: a cloud they touched scales their Glitch for everyone (potions-feature remoteAvatarScale);
      // #992: so does a region physics changer they stand in (physics-changers-feature).
      const k = Number(engine.query?.('remoteAvatarScale', r.id, at)) || 1;
      r.body.scale.set(crowdScaleX(k, at.dir, true), k);
      // I1332: a dancer's hop and turn are drawn here (js/dance.js); their name stays where it is.
      const dance = r.st === DANCE_POSE && at.anim === DANCE_POSE && !danceStill() ? danceStep((t - r.danceAt) / 1000) : null;
      r.body.y = dance ? -dance.hop * k : 0;
      if (dance) r.body.scale.x *= dance.flip;
      // Ours: sitting or lying, the name plate comes down over the lower head (js/avatar-poses.js).
      const drop = POSE_PLATE_DROP[poseSheetFor(at.anim)] || 0;
      if (drop !== r.plateDrop) {
        r.plateDrop = drop;
        r.plate.y = drop;
        r.nameText.y = PLATE_Y + drop;
        r.target.artHeight = -PLATE_Y + 4 - drop;
      }
      const standing = at.anim === 'stand' || /^idle\d$/.test(at.anim);
      applyAnim(r, r.emote && wall < r.emoteUntil && standing ? r.emote : at.anim);
      const typingNow = wall < r.typingUntil;
      if (Boolean(r.typing) !== typingNow) {
        if (typingNow) {
          // Held until the 5 s pass or the line comes (a missing sheet is not retried each frame).
          r.typing = playTypingMark(engine.PIXI, r.root, () => ({ x: 0, y: TYPING_Y }), () => Date.now() < r.typingUntil && !r.root.destroyed);
        } else {
          r.typing?.stop();
          r.typing = null;
        }
        typingChanged = true;
      }
    }
    if (swapped || t >= idleStepAt) {
      idleStepAt = t + IDLE_STEP_EVERY_MS;
      idleSheets.step(remotes.values(), t);
    }
    if (typingChanged) {
      typingChanged = false;
      engine.setData?.('realtimeTyping', [...remotes.values()].filter((r) => r.typing).map((r) => r.id).join(','));
    }
    if (swapped) holdPacks();
    drawNames(t);
  }

  // —— The cone of silence in Local chat (G480, main.js doLocalChat 1708-1710, doLocalChatStart 1679) ——
  let coneNow = false;
  const coned = () => coneNow === true;
  function setCone(on) {
    coneNow = on === true;
    engine.setData?.('realtimeCone', coneNow ? '1' : '0');
  }
  /** pc.sendActivity: the line went nowhere, and only its speaker is told. */
  function suspendedNote(message) {
    const line = message || LOCAL_SUSPENDED;
    addLog({ note: true, text: line });
    engine.pushActivity?.(line);
  }
  client.on('hello', (who) => setCone(who?.cone === true));
  client.on('msg:cone', (msg) => setCone(msg?.on === true));

  // —— The typing mark (G366) ——
  let typingChanged = false;
  /** This line already told the street; when the last mark went. */
  let typedLine = false;
  let typedAt = 0;
  let typingSent = 0;
  function localTabInFront() {
    if (social) return social.tab === 'local';
    const t = engine.query?.('chatTab');
    return t == null || t === 'street';
  }
  function onChatInput() {
    const text = input?.value || '';
    if (!String(text).trim()) {
      typedLine = false;
      return;
    }
    if (coned() || typedLine || teleporting || !typingCounts(text, localTabInFront())) return;
    const t = Date.now();
    if (t - typedAt < TYPING_EVERY_MS) return;
    if (!client.typing()) return;
    typedLine = true;
    typedAt = t;
    typingSent += 1;
    engine.setData?.('realtimeTypingSent', String(typingSent));
  }
  input?.addEventListener('input', onChatInput);
  // The line went (or the input was cleared for a command): the next line tells the street again.
  form?.addEventListener('submit', () => { typedLine = false; });

  // —— Chat and emotes ——
  function emote(e) {
    if (!EMOTES.includes(e)) return false;
    const wasSeated = Boolean(engine.playerSeat?.());
    engine.playEmotion?.(e);
    if (wasSeated && !teleporting && engine.player) {
      const street = sharedStreet(engine);
      if (street && street === client.wanted) client.move(poseOf(engine.player), { force: true });
    }
    client.emote(e);
    return true;
  }

  /** A sign-out or suspension already shown (the booted message comes before the close). */
  let bootedSaid = false;
  client.on('state', ({ state }) => {
    publish();
    if (state === 'replaced') {
      const line = 'You are playing in another window, so the street sees you there. Play here brings you back.';
      addLog({ note: true, text: line });
      engine.toast?.(line, 5200);
    }
    if (state === 'asleep') {
      // #670 (Austin's ruling 2026-11-26): the save card offers only the stored save from now on.
      saveStore.windowSlept?.();
      addLog({ note: true, text: ASLEEP_TEXT.note });
      engine.toast?.(ASLEEP_TEXT.note, 5200);
    }
    if (state === 'signed-out') addLog({ note: true, text: 'You are signed out, so others cannot see you. Log in again to rejoin.' });
    if (state === 'other-character') {
      addLog({ note: true, text: OTHER_CHARACTER_TEXT.note });
      engine.toast?.(OTHER_CHARACTER_TEXT.note, 5200);
    }
    // A ticket refused for a suspended account (no booted message came first): say so once.
    if (state === 'suspended' && !bootedSaid) {
      bootedSaid = true;
      addLog({ note: true, text: ADMIN_TEXT.suspended });
      showBooted(engine, { banned: true, reason: '' });
    }
  });
  client.on('roster', syncRoster);
  // Someone you block comes and goes unannounced (Glitch's chatUpdate dropped every line about an ignored player, RightSideManager.as 218-223).
  client.on('joined', (p) => { engine.query?.('buddyLeftSaid', p.id); if (!engine.query?.('realtimeHidden', p.id)) addLog({ note: true, text: `${p.name} is here.` }); });
  // G1213: someone on your street changed their name (your own change says so in the Account panel).
  client.on('renamed', (r) => { if (r.here && !r.mine && r.was && !engine.query?.('realtimeHidden', r.id)) addLog({ note: true, text: `${r.was} is now called ${r.name}.` }); });
  client.on('left', ({ id }) => {
    const r = remotes.get(id);
    if (!r || engine.query?.('realtimeHidden', id)) return;
    // I1360: a buddy's line says where to, once the server has said (js/buddy-trail.js).
    const say = (text) => addLog({ note: true, text });
    if (!engine.query?.('buddyLeft', { id, name: r.name }, say)) say(`${r.name} left.`);
  });
  // #935: someone here changed their outfit: their Glitch is drawn again in it, where it stands.
  client.on('looked', (p) => {
    const r = remotes.get(p.id);
    if (!r) return;
    r.look = p.look;
    r.pack = engine.glitchPack(p.look, remotePackOpts(p, { allowBake: pinnedIds.has(p.id) }));
    r.madeAt = -1;
    r.packCheckAt = 0;
    r.st = null;
    holdPacks();
    publish();
  });
  client.on('moved', (p) => {
    const r = remotes.get(p.id);
    if (r) pushSample(r.track, { x: p.x, y: p.y, dir: p.dir, anim: p.anim }, performance.now(), { serverTs: p.ts || 0 });
  });
  client.on('said', ({ id, name, text, mine, lid }) => {
    // A blocked player's words never reach you (buddies-feature: the source's buddy_ignore).
    if (!mine && engine.query?.('realtimeHidden', id)) return;
    addLog({ name, text });
    engine.setData?.('realtimeLastSaid', `${name}:${text}`);
    if (mine) return;
    const r = remotes.get(id);
    // doLocalChat 1758: the line clears the typing mark.
    if (r?.typingUntil) {
      r.typingUntil = 0;
    }
    // The bubble shows a long line's start; Local keeps every word (chatBubble).
    // NAMES (#709): the bubble's name wears the colour their id gives it in chat.
    if (r) {
      const line = chatBubble(text);
      engine.say?.(r.target, line.text, BUBBLE_MS, { speaker: name, speakerId: Number(id) || 0, runs: line.runs });
    }
    // RIGHTCLICK: who said it, so their name in Local opens their menu (js/ui/player-menu.js).
    // REACTIONS: the line's key (features/chat-reactions-feature.js claims your own lines' keys).
    (engine.hearLocal || engine.chatLine)?.(name, text, { playerId: Number(id) || 0, rk: lineKey(lid) });
  });
  client.on('typing', ({ id }) => {
    if (engine.query?.('realtimeHidden', id)) return;
    const r = remotes.get(id);
    if (r) r.typingUntil = Date.now() + TYPING_MS;
  });
  client.on('emoted', ({ id, e }) => {
    if (engine.query?.('realtimeHidden', id)) return;
    const r = remotes.get(id);
    if (!r) return;
    r.emote = e;
    r.emoteUntil = Date.now() + EMOTION_MS;
    r.st = null;
  });
  // Lane tphard: the streets the server refused since the last one it took (streetRefused).
  const refusedStreets = new Set();
  client.on('roster', ({ street } = {}) => { if (street) refusedStreets.clear(); });
  client.on('error', ({ code, message }) => {
    if (code === 'slow_down') {
      engine.toast?.(message || 'Slow down a little.', 2400);
      addLog({ note: true, text: message || 'Slow down a little.' });
    } else if (code === 'suspended') {
      setCone(true);
      suspendedNote(message);
    } else if (code === 'street_unavailable') {
      if (streetRefused(engine, client, message, refusedStreets)) addLog({ note: true, text: message });
    } else console.warn('[realtime]', code, message);
  });

  // An administrator moved you (the site's signed call; the server already took you off your street).
  client.on('msg:teleport', (msg) => {
    const street = String(msg?.street || '');
    if (!street || teleporting || !engine.streetExists?.(street)) {
      console.warn('[realtime] teleport to a street this game does not know', street);
      return;
    }
    teleporting = true;
    client.leave();
    const spot = Number.isFinite(msg.x) && Number.isFinite(msg.y) ? { spawnX: msg.x, spawnY: msg.y } : {};
    Promise.resolve()
      .then(() => engine.enter?.(street, { ...spot, quiet: true }))
      .catch((err) => console.warn('[realtime] teleport', err))
      .finally(() => {
        teleporting = false;
        const line = movedLine(STREET_INDEX.streets, street);
        addLog({ note: true, text: line });
        engine.pushActivity?.(line);
        engine.toast?.(line, 5200);
        engine.setData?.('realtimeTeleport', String(engine.streetTsid || street));
        engine.save?.();
        Promise.resolve(saveStore.flush?.()).catch(() => {});
      });
  });

  // The administrators' console (admin.go): a message, a sign-out, a give, a refill.
  client.on('msg:admin_message', (msg) => {
    if (showAdminMessage(engine, msg)) addLog({ note: true, text: `${ADMIN_TEXT.messageTitle}: ${msg.text}` });
  });
  // I928: an administrator speaks as a Giant to everyone online (shrine-hint-feature.js shows it once you are free).
  client.on('msg:giant_says', (msg) => engine.query?.('giantSays', msg, engine));
  client.on('msg:booted', (msg) => {
    bootedSaid = true;
    addLog({ note: true, text: showBooted(engine, msg) });
    engine.save?.();
    Promise.resolve(saveStore.flush?.()).catch(() => {});
  });
  client.on('msg:admin_give', (msg) => {
    if (!applyAdminGive(engine, msg)) return;
    addLog({ note: true, text: String(msg.text || ADMIN_TEXT.gave) });
    Promise.resolve(saveStore.flush?.()).catch(() => {});
  });
  client.on('msg:admin_refill', () => {
    if (applyAdminRefill(engine)) addLog({ note: true, text: ADMIN_TEXT.refilled });
  });

  // "/" focuses the chat, unless something else has the keyboard (the drawer's own "/" when there is one).
  if (!social) window.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target?.matches?.('input, textarea, select, [contenteditable="true"]')) return;
    if (!engine.started || engine.busy?.() || engine.acting?.() || !input) return;
    e.preventDefault();
    input.focus();
    putSlash(input);
  });
  // #689: pagehide stops the socket; a page the back/forward cache brings back connects again.
  bindPageLifecycle(client, window, document);

  // #2017: track grounded->jumping edge so even brief hops flush a 'lift' move immediately on take-off.
  let wasGrounded = true;

  const session = {
    client,
    remotes,
    log,
    emote,
    prompt,
    /** QA (#769): other looks' idle slots, their cap, and the sheets loaded and given back. */
    remoteIdles: () => ({ cap: idleSheets.cap, ...idleSheets.stats() }),
    get teleporting() { return teleporting; },
    start() {
      publish();
      client.start();
    },
    tick(t) {
      // #1021: the save's own card came or went: the screen's card stands aside for it or comes back.
      if (prompt.open) syncPrompt();
      if (teleporting || engine.streetArriving) {
        drawRemotes(t);
        return;
      }
      const player = engine.player;
      const street = sharedStreet(engine);
      if (street !== client.wanted) {
        engine.query?.('buddyLeftSaid');
        if (street) {
          lookAppRef = engine?.playerAppearance || null;
          lookVecRef = lookAppRef?.vector || null;
          lookMade = ownMade();
          const look = lookOf(engine);
          lookJson = JSON.stringify(look);
          lookCheckAt = t + LOOK_CHECK_MS;
          client.join({ street, ...poseOf(player), look });
        } else client.leave();
      } else if (street) {
        if (t >= lookCheckAt) {
          lookCheckAt = t + LOOK_CHECK_MS;
          const appRef = engine?.playerAppearance || null;
          const vecRef = appRef?.vector || null;
          if (appRef !== lookAppRef || vecRef !== lookVecRef || ownMade() !== lookMade) {
            lookMade = ownMade();
            lookAppRef = appRef;
            lookVecRef = vecRef;
            const look = lookOf(engine);
            const now = JSON.stringify(look);
            // #935: a new outfit goes to the street as a look (Glitch's avatar_update), never a leave and
            // a join (everyone saw "left" then "is here", and a hall line place or a challenge went with it).
            if (now !== lookJson) {
              lookJson = now;
              sendNewLook(client, street, poseOf(player), look);
            }
          }
        }
        const rising = Boolean(player && !player.onGround && !player.climbing && Number(player.vy) < -1);
        if (wasGrounded && rising) {
          const pose = poseOf(player);
          pose.anim = player.tripleJumping === true ? 'liftTriple' : 'lift';
          client.move(pose, { force: true });
        } else {
          client.move(poseOf(player));
        }
        wasGrounded = Boolean(player?.onGround);
      }
      drawRemotes(t);
    },
    /** #1384 (TSMainView.as:548 stopAvatar(..., and_send_movexy=true)): flush pose now, bypassing MOVE_EVERY_MS. */
    flushMove(player = engine.player) {
      if (teleporting || engine.streetArriving || !player) return false;
      const street = sharedStreet(engine);
      if (!street || street !== client.wanted) return false;
      return client.move(poseOf(player), { force: true });
    },
    /** game.js sayLocalChat: the player said a line in Local chat. */
    said(text) {
      if (client.chat(text)) return;
      addLog({ name: client.me?.name || boot.player?.name || 'You', text });
      addLog({ note: true, text: 'Only you heard that.' });
    },
    /** A line of the game's own in Local chat. */
    note(text) {
      addLog({ note: true, text });
    },
    /** game.js sayLocalChat, before a line shows anywhere: true when the cone of silence refuses it. */
    refuseLine() {
      if (!coned()) return false;
      suspendedNote();
      return true;
    },
    chatName() {
      return client.me?.name || boot.player?.name || null;
    },
    /** The other Glitches drawn on this street, for bubbles to keep off their heads. */
    speechTargets() {
      return [...remotes.values()].map((r) => r.target).filter((t) => t.sprite && !t.sprite.destroyed && t.sprite.visible !== false);
    },
    framesFreed,
    framesReady,
    packsEvicted,
  };
  return session;
}

let session = null;

/** R3: the oids of owed results this character's save has applied (js/owed-book.js). */
const owedBook = createOwedBook();

/** The realtime client's owed store: the book, and a save that waits for its write to land. */
export function owedStore(engine, store = saveStore) {
  return {
    has: (oid) => owedBook.has(oid),
    add: (oid) => owedBook.add(oid),
    async persist() {
      engine.save?.();
      return savedThrough(store);
    },
  };
}

let typingDemo = null;

export const realtimeFeature = {
  id: REALTIME_FEATURE_ID,

  /** R3: the owed results this save has applied ([[oid, at]], js/owed-book.js); none in solo. */
  save() {
    return owedBook.size ? { owed: owedBook.save() } : undefined;
  },

  restore(slice) {
    owedBook.restore(slice?.owed);
  },

  /** Tests: the book. */
  _owedBook: owedBook,

  init(engine) {
    if (engine.mode !== 'multiplayer' || typeof document === 'undefined' || typeof globalThis.WebSocket !== 'function') return;
    session = createSession(engine);
    globalThis.groddleRealtime = session;
  },

  onTick(dtMs, now, engine) {
    // QA: &typingdemo=1 shows the typing mark over your own Glitch, as the others see it (G892).
    if (!typingDemo && engine.started && engine.player && engine.param?.('typingdemo') === '1') {
      typingDemo = playTypingMark(engine.PIXI, engine.fxLayer, () => ({ x: engine.player.x, y: engine.player.y + TYPING_Y }), () => true);
    }
    if (!session || !engine.started) return;
    if (session.client.state === 'idle') session.start();
    session.tick(performance.now());
  },

  /** A line of the game's own in Local chat, such as the restart notice's (I823). */
  realtimeNote(text) {
    session?.note(String(text || ''));
    return session ? true : null;
  },

  /** game.js sayLocalChat: the cone of silence holds this line back (G480). */
  localChatRefused() {
    return session?.refuseLine() ? true : null;
  },

  /** game.js sayLocalChat, for each line the player says. */
  localChatSaid(text) {
    session?.said(text);
    return null;
  },

  /** The name the player's own chat lines show under. */
  playerChatName() {
    return session?.chatName() || null;
  },

  /**
   * The realtime client (js/realtime-client.js) for the features built on it
   * (shared quoins, street objects, parties): engine.query('realtimeClient').
   * Null in solo and before the session starts. Listen with
   * client.on('msg:<kind>', fn), send with client.send(kind, payload), and
   * client.on('roster', fn) for each street joined (and each arrival).
   */
  realtimeClient() {
    return session?.client || null;
  },

  /** #1384 (TSMainView.as:548 stopAvatar(..., and_send_movexy=true)): flush the player's current pose immediately. */
  realtimeFlushMove(engine) {
    return session ? session.flushMove(engine?.player) : null;
  },

  /** Speech bubbles keep off these players' heads (game.js positionSpeechBubble). */
  speechAvoidTargets() {
    return session ? session.speechTargets() : null;
  },

  /** I390: every other player's Glitch on this street (Pixi roots), left out of a stuck press's picture (js/stuck-report.js privatePicture). */
  remoteAvatars() {
    return session ? [...session.remotes.values()].map((r) => r.root).filter((root) => root && !root.destroyed) : [];
  },

  /** G387: another player's Glitch on this street (its Pixi root), for overlays drawn over it; null when not here. */
  remoteAvatar(id) {
    const r = session?.remotes.get(Number(id));
    return r?.root && !r.root.destroyed ? r.root : null;
  },

  /** MINIMAP (G370): the other players drawn on this street, for the street map's dots. */
  minimapPlayers() {
    if (!session) return null;
    return [...session.remotes.values()]
      .filter((r) => r.root && !r.root.destroyed && r.root.visible !== false)
      .map((r) => ({ id: r.id, label: r.name, x: r.root.x, y: r.root.y }));
  },

  /** game.js dropIdleSheet: these packs' anims were refilled and an idle sheet is about to be destroyed. */
  glitchFramesFreed(anims) {
    session?.framesFreed(anims);
    return null;
  },

  /** game.js lateSheetReady: a sheet this pack's look had left for later is painted and its frame lists refilled in place. */
  glitchFramesReady(anims) {
    session?.framesReady(anims);
    return null;
  },

  /** game.js trimVectorBakes: these packs' baked sheets are being retired (#2252, #2260). */
  glitchPacksEvicted(anims) {
    session?.packsEvicted(anims);
    return null;
  },

  /** /who: the other players on this street, without anyone you block (G884: as the Who's here list, js/whos-here.js). */
  remotePlayerNames(engine) {
    return session ? session.client.players.filter((p) => !engine?.query?.('realtimeHidden', p.id)).map((p) => p.name) : null;
  },

  /**
   * #1021 (game.js avatarHeldByScene): the window waits on Play here and its screen is up: nothing
   * walks or acts under it. Null otherwise.
   */
  playHereHolds() {
    return session?.prompt.open ? true : null;
  },

  /** G787: the number keys' emotes (game.js playEmoteKey); null when no street session is open. */
  emote(e) {
    return session ? session.emote(e) : null;
  },

  /** /happy, /surprise, /angry, /emote <name>. */
  chatCommand(text) {
    if (!session) return null;
    const e = emoteCommand(text);
    return e ? session.emote(e) : null;
  },
};
