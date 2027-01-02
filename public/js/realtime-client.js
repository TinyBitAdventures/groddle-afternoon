/**
 * The realtime connection for multiplayer (phase 3, Austin's plan of
 * 2026-10-25): who else is on this street, where they stand, chat and emotes.
 * Pure: no DOM, no Pixi, so tests drive it with a fake WebSocket, a fake
 * ticket source and fake timers (tests/realtime-client.test.js). The feature
 * that draws other players and the chat (js/features/realtime-feature.js)
 * is the only user, and only in multiplayer.
 *
 * The protocol is the header comment of groddle-afternoon-server/hub.go: a ticket from Minn
 * (groddle/v1/realtime, single use) is the first frame, then join / move /
 * chat / emote / leave / ping. Close codes: 4001 this character connected
 * somewhere else (never reconnect), 4003 bad or used ticket (fetch a new one
 * and retry), 4008 too slow (reconnect), 4010 an administrator signed you out
 * and 4011 this account is suspended (groddle-afternoon-server admin.go:
 * neither reconnects), 4012 another character of this login came online
 * (alternate characters, Austin 2026-11-12: one character of a login online
 * at a time; never reconnect).
 *
 * States: 'idle' (not started), 'connecting', 'online', 'offline' (retrying
 * with backoff), 'replaced' (4001, or another tab of this browser took the
 * character: yieldedToTab; stopped), 'signed-out' (the ticket route
 * said 401, stopped), 'off' (503: the site has no realtime, stopped),
 * 'booted' (4010, stopped for this page), 'suspended' (4011, or the ticket
 * route's 403 groddle_suspended, stopped), 'other-character' (4012, or the
 * ticket route's 409 character_changed: another character of this login
 * plays now, stopped), 'asleep' (#670: no frame for SLEPT_MS, a laptop that
 * slept or a long silence: it does not reconnect by itself, Play here does),
 * 'stopped' (stop() was called).
 */
import { UNNAMED_PLAYER } from './player-names.js?v=f9b78094';
import { chatLines } from './chat-lines.js?v=1b7abda1';
import { setCopyTagSelf } from './copy-tags.js?v=d8bf1c61';
import { OID_RE } from './owed-book.js?v=fbbefb52';
import { POSE_STATES } from './avatar-anims.js?v=67a1e88f';

export const CLOSE_REPLACED = 4001;
export const CLOSE_TICKET = 4003;
export const CLOSE_SLOW = 4008;
/** An administrator signed this character out (the console); this page does not reconnect. */
export const CLOSE_BOOTED = 4010;
/** The account is suspended (the console's ban); nothing reconnects. */
export const CLOSE_BANNED = 4011;
/** Another character of this login came online (a second window switched character); nothing reconnects. */
export const CLOSE_OTHER_CHARACTER = 4012;
/** Our own close for a socket that went quiet (no frame for QUIET_MS). */
export const CLOSE_QUIET = 4000;

/** Moves go out at most this often on normal streets (the server drops beyond 20/s). */
export const MOVE_EVERY_MS = 100;
/** Adaptive move cadence on crowded streets cuts O(N^2) broadcast fanout while keeping forced stops instant. */
export function moveEveryForCrowd(others) {
  const n = Number(others) || 0;
  if (n >= 25) return 175;
  if (n >= 15) return 140;
  return MOVE_EVERY_MS;
}
export const PING_EVERY_MS = 20000;
/** No frame at all for this long: the socket is dead even if it never closed. */
export const QUIET_MS = 50000;
/**
 * #676 (Austin's ruling 2026-11-25): a request with no answer asks whether the socket is still there
 * (probe()): a ping, and no frame back within this long drops the socket and connects again at once.
 * A phone that lost its connection had waited QUIET_MS (and the answer's whole wait) to notice.
 */
export const PROBE_TIMEOUT_MS = 2500;
/**
 * #670 (Austin's ruling 2026-11-26, G1324): no frame for this long and the socket is gone: the window
 * slept (a closed laptop lid) or the line was silent a long time. It does not connect again by itself,
 * since a fresh ticket would take the character from the device the player is using now (the server's
 * newest wins); it waits on Play here (state 'asleep'). A short drop still reconnects. Glitch asked for
 * a reload after 3.5 minutes of silence and never reconnected silently (NetController.as
 * disconnectHandler 596-603: "It's been a while since I spoke to the game server").
 */
export const SLEPT_MS = 3.5 * 60 * 1000;
export const BACKOFF_MIN_MS = 1000;
export const BACKOFF_MAX_MS = 30000;
/** The server's limits (hub.go maxChat; maxLook is 4096 bytes of JSON). */
export const MAX_CHAT = 1000;
export const MAX_LOOK_BYTES = 4096;

/** Emotes a player can send: the Glitch emotion animations (avatar-anims.js EMOTIONS). */
/** Kinds the client sends through its own methods; send() refuses them. */
export const CORE_KINDS = Object.freeze(new Set(['auth', 'join', 'look', 'move', 'chat', 'typing', 'emote', 'leave', 'ping']));

export const EMOTES = Object.freeze(['happy', 'surprise', 'angry']);

/**
 * G387: words that ride the emote message but are no emotion: a state another
 * player's client draws over your Glitch. 'eyeballing' is Camera Mode's
 * bubble (main.js doCameraModeStarted 6853-6868, sent to everyone else on
 * the street), 'eyeballing_done' takes it down (doCameraModeEnded 6896-6899).
 * They arrive as the client's 'overlay' event, never 'emoted'. Like the
 * source's announcement, a player who arrives later does not see it.
 */
/**
 * G678: a letter indicator over a Glitch (Thornfad Layers' letters, announce_add_indicator
 * 'letter_<x>_overlay'): letter_a .. letter_z, letter_heart, and letter_off to take it down. The
 * server relays any emote word (hub.go word: [a-z0-9_]{1,24}), so no server change. The sender
 * repeats its word when someone joins the street, as GSJS sent indicators again on arrival.
 */
export const LETTER_WORD_OFF = 'letter_off';
export const LETTER_WORDS = Object.freeze([...'abcdefghijklmnopqrstuvwxyz', 'heart'].map((c) => `letter_${c}`).concat(LETTER_WORD_OFF));
/**
 * #807: 'quarter_lot', a Quarter lot's owner changed its look or name sign: every other player on the
 * block reads the block again (features/quarter-feature.js; js/quarter-lot-look.js QUARTER_LOT_WORD).
 * Nothing is drawn over the sender.
 */
/**
 * The staff pet cat (js/pet-cat.js): 'pet_cat', someone petted the cat on this home street (the others' copies
 * curl up too); 'pet_cat_name', its owner renamed it (everyone else there reads the name again).
 */
export const OVERLAY_EMOTES = Object.freeze(['eyeballing', 'eyeballing_done', ...LETTER_WORDS, 'quarter_lot', 'pet_cat', 'pet_cat_name']);
/**
 * G892: a skill-package word over a Glitch at work, sp_<overlay>_<seconds> (js/skill-bubbles.js
 * skillBubbleWord; players/inc_skill_packages.js 294-314). Also an 'overlay' event, never 'emoted'.
 */
export const SKILL_BUBBLE_WORD = /^sp_[a-z_]{1,19}_\d{1,2}$/;
const overlayWord = (e) => OVERLAY_EMOTES.includes(e) || SKILL_BUBBLE_WORD.test(String(e || ''));

/** The wire word for a letter ('A'..'Z' or 'heart'), or letter_off. */
export function letterWord(letter) {
  const s = String(letter || '').toLowerCase();
  return /^([a-z]|heart)$/.test(s) ? `letter_${s}` : LETTER_WORD_OFF;
}

/** The letter a wire word carries ('A'..'Z' or 'heart'), '' for letter_off, null for any other word. */
export function letterFromWord(word) {
  if (word === LETTER_WORD_OFF) return '';
  const m = /^letter_([a-z]|heart)$/.exec(String(word || ''));
  if (!m) return null;
  return m[1] === 'heart' ? 'heart' : m[1].toUpperCase();
}

/**
 * Avatar sheet states travel as the server's anim words (lower case, digits
 * and _, at most 24). Every state avatar-anims.js avatarAnimState returns is
 * already one except climbPause. liftTriple is the rise of a triple jump
 * (ticket 71: a follower takes the same triple-jump step); it is drawn as lift.
 */
const ANIM_WORDS = Object.freeze({ climbPause: 'climb_pause', liftTriple: 'lift_triple' });
const ANIM_STATES = Object.freeze(Object.fromEntries(Object.entries(ANIM_WORDS).map(([s, w]) => [w, s])));
// Ours: sitting, lying down and napping (js/avatar-anims.js POSE_STATES) travel as their own words.
const KNOWN_STATES = new Set(['stand', 'idle0', 'idle1', 'idle2', 'idle3', 'idle4', 'afk', 'wake', 'walk1x', 'walk2x', 'climb', 'climbPause', 'lift', 'liftTriple', 'fall', 'land', 'hit1', 'hit2', 'happy', 'surprise', 'angry', ...POSE_STATES, 'nap_wake']);
/** The wire word of a triple jump's rise. */
export const TRIPLE_LIFT_WORD = ANIM_WORDS.liftTriple;

/** The wire word for an avatar state (unknown states stand). */
export function encodeAnim(state) {
  const s = KNOWN_STATES.has(state) ? state : 'stand';
  return ANIM_WORDS[s] || s;
}

/** The avatar state a wire word names (unknown words stand; a triple jump's rise is lift). */
export function decodeAnim(word) {
  const s = ANIM_STATES[word] || word;
  if (s === 'liftTriple') return 'lift';
  return KNOWN_STATES.has(s) ? s : 'stand';
}

/**
 * The socket URL for a ticket: its url when the site names the realtime
 * server's own address (GRODDLE_REALTIME_URL, a ws:// or wss:// URL on
 * another host), else its path on the page's own host (wss on https).
 */
export function socketUrl(path, baseUri) {
  const url = new URL(path || '/ws', baseUri);
  if (url.protocol === 'wss:' || url.protocol === 'ws:') return url.href;
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.href;
}

/** A look the server will pass on (JSON of at most MAX_LOOK_BYTES), else null. */
export function fitLook(look) {
  if (look == null) return null;
  try {
    const json = JSON.stringify(look);
    return json && new TextEncoder().encode(json).length <= MAX_LOOK_BYTES ? JSON.parse(json) : null;
  } catch {
    return null;
  }
}

/** Retry delay after `attempt` failures in a row: doubling from BACKOFF_MIN_MS, capped, with +-25% jitter. */
export function backoffMs(attempt, random = Math.random) {
  const base = Math.min(BACKOFF_MAX_MS, BACKOFF_MIN_MS * 2 ** Math.max(0, attempt));
  return Math.round(base * (0.75 + 0.5 * random()));
}

/** #689: states a page may leave in and connect again from when the back/forward cache brings it back. */
export const PAGE_RETURN_STATES = Object.freeze(new Set(['idle', 'connecting', 'online', 'offline']));

/**
 * #689 (R25, the page lifecycle): pagehide stops the client (the street hears you leave, and a page
 * holding an open socket can't go into the back/forward cache). A pageshow with `persisted` is the
 * same page brought back by Chrome's or Safari's back/forward cache, still playing and saving: the
 * client starts again the way a first connect does (start(): a new ticket, the socket, hello), so the
 * street is joined again from the one wanted and every system re-syncs on its own hello/state
 * listeners, as after a dropped socket. Only a page that left live or trying to be: one that left
 * replaced (4001), booted, signed out, suspended or for another character stays as it was.
 * Chrome's `resume` (after a freeze stopped the timers) probes the socket: a dead one connects at once.
 * #670: a page shown again after being hidden SLEPT_MS or more probes too, so a socket that died in
 * the meantime is found now; with nothing heard for that long the client waits on Play here.
 * `win` and `doc` are the window and document (event targets). Returns an unbind.
 */
export function bindPageLifecycle(client, win = globalThis.window, doc = globalThis.document, now = () => Date.now()) {
  let returnTo = false;
  let hiddenAt = doc?.visibilityState === 'hidden' ? now() : 0;
  const onHide = () => {
    returnTo = PAGE_RETURN_STATES.has(client.state);
    client.stop();
  };
  const onShow = (event) => {
    if (!event?.persisted) return;
    const again = returnTo;
    returnTo = false;
    if (again && client.state === 'stopped') client.start();
  };
  const onResume = () => {
    if (client.state === 'online') client.probe?.();
  };
  const onVisibility = () => {
    if (doc?.visibilityState === 'hidden') {
      hiddenAt = now();
      return;
    }
    const away = hiddenAt ? now() - hiddenAt : 0;
    hiddenAt = 0;
    if (away >= SLEPT_MS) onResume();
  };
  win?.addEventListener?.('pagehide', onHide);
  win?.addEventListener?.('pageshow', onShow);
  doc?.addEventListener?.('resume', onResume);
  doc?.addEventListener?.('visibilitychange', onVisibility);
  return () => {
    win?.removeEventListener?.('pagehide', onHide);
    win?.removeEventListener?.('pageshow', onShow);
    doc?.removeEventListener?.('resume', onResume);
    doc?.removeEventListener?.('visibilitychange', onVisibility);
  };
}

const sameMove = (a, b) => Boolean(a && b) && a.x === b.x && a.y === b.y && a.dir === b.dir && a.anim === b.anim;
const round1 = (n) => Math.round((Number(n) || 0) * 10) / 10;

/**
 * @param {object} opts
 * @param {() => Promise<{ ticket: string, path?: string, url?: string }>} opts.ticket
 *   a fresh ticket (minn-account.js realtimeTicket); throws with .status
 *   401 (signed out), 503 (no realtime here), anything else to retry.
 * @param {string} opts.baseUri the page's base URI, for the socket host
 * @param {typeof WebSocket} [opts.WebSocket]
 * @param {(fn: () => void, ms: number) => any} [opts.setTimeout]
 * @param {(id: any) => void} [opts.clearTimeout]
 * @param {() => number} [opts.now] ms clock
 * @param {() => number} [opts.random] for the backoff jitter
 */
export function createRealtimeClient({
  ticket,
  baseUri,
  WebSocket: WS = globalThis.WebSocket,
  setTimeout: later = globalThis.setTimeout?.bind(globalThis),
  clearTimeout: cancel = globalThis.clearTimeout?.bind(globalThis),
  now = () => Date.now(),
  random = Math.random,
} = {}) {
  const listeners = new Map();
  let state = 'idle';
  let ws = null;
  let me = null;
  /** R26: hello's wait (ms) for a shared act's answer, the server's worst case; 0 when it did not say. */
  let answerWait = 0;
  /** #935: the server takes a new outfit as a look frame (hello "look"). */
  let looks = false;
  let attempt = 0;
  let ticketRetries = 0;
  let retryTimer = null;
  let pingTimer = null;
  let moveTimer = null;
  let lastFrameAt = 0;
  let generation = 0;
  /** The street we want to be on and how we stand there (re-sent after every reconnect). */
  let want = null;
  /** True between sending join and the server's street answer: other streets' frames are dropped. */
  let awaitingStreet = false;
  let street = '';
  /** The last street the server confirmed us on (kept by sendJoin and leave, so street_unavailable knows where we came from). */
  let lastStreet = '';
  const players = new Map();
  let lastMove = null;
  let lastMoveAt = -Infinity;
  let pendingMove = null;
  let closeCode = 0;
  let lastError = '';
  /** #676: a probe's timer while its ping is out, whether a frame came since, and whether this page has been online. */
  let probeTimer = null;
  let probeHeard = false;
  let wasOnline = false;
  /** R3 owed results (js/owed-book.js, the server's owe.go): handlers by kind, the applied book, oids in hand. */
  const owedFns = new Map();
  let owedStore = null;
  const owedBusy = new Set();

  function emit(type, detail) {
    for (const fn of listeners.get(type) || []) {
      try { fn(detail); } catch (err) { console.warn('[realtime]', type, err); }
    }
  }

  function setState(next, extra = {}) {
    if (state === next) return;
    state = next;
    emit('state', { state, attempt, ...extra });
  }

  function clearTimers() {
    if (retryTimer != null) cancel?.(retryTimer);
    if (pingTimer != null) cancel?.(pingTimer);
    if (moveTimer != null) cancel?.(moveTimer);
    retryTimer = pingTimer = moveTimer = null;
    pendingMove = null;
    clearProbe();
  }

  function clearProbe() {
    if (probeTimer != null) cancel?.(probeTimer);
    probeTimer = null;
  }

  /** #676: the socket answered nothing: drop it and connect again now (no backoff), saying it reconnects. */
  function dropDead() {
    const socket = ws;
    ws = null;
    try { socket?.close(CLOSE_QUIET, 'no pong'); } catch { /* gone */ }
    closed(CLOSE_QUIET, { now: true });
  }

  function resetStreet() {
    const had = players.size > 0 || street !== '';
    players.clear();
    street = '';
    if (had) emit('roster', { street, players: [] });
  }

  function send(msg) {
    if (!ws || state !== 'online' || ws.readyState !== 1) return false;
    try {
      ws.send(JSON.stringify(msg));
      return true;
    } catch {
      return false;
    }
  }

  function scheduleRetry(delay) {
    if (retryTimer != null) cancel?.(retryTimer);
    retryTimer = later(() => {
      retryTimer = null;
      connect();
    }, delay);
  }

  function stopFor(next) {
    generation += 1;
    clearTimers();
    if (ws) {
      const old = ws;
      ws = null;
      try { old.close(1000, 'bye'); } catch { /* already closed */ }
    }
    resetStreet();
    setState(next);
  }

  function retryLater() {
    setState('offline');
    scheduleRetry(backoffMs(attempt, random));
    attempt += 1;
  }

  /** #670: this page was online and has heard nothing for SLEPT_MS (it slept, or a long silence). */
  function slept() {
    return wasOnline && lastFrameAt > 0 && now() - lastFrameAt > SLEPT_MS;
  }

  async function connect() {
    if (['replaced', 'signed-out', 'off', 'booted', 'suspended', 'other-character', 'asleep', 'stopped'].includes(state)) return;
    // #670: a retry that comes due after a long sleep or silence waits on Play here.
    if (slept()) return stopFor('asleep');
    const gen = ++generation;
    setState('connecting');
    let t;
    try {
      t = await ticket();
    } catch (err) {
      if (gen !== generation) return;
      lastError = err?.status ? `ticket:${err.status}${err.code ? `:${err.code}` : ''}` : `ticket:${err?.name || 'error'}`;
      if (err?.status === 401) return stopFor('signed-out');
      if (err?.status === 503) return stopFor('off');
      if (err?.status === 403 && err?.code === 'groddle_suspended') return stopFor('suspended');
      if (err?.status === 409 && err?.code === 'character_changed') return stopFor('other-character');
      return retryLater();
    }
    if (gen !== generation) return;
    let socket;
    try {
      socket = new WS(socketUrl(t?.url || t?.path, baseUri));
    } catch (err) {
      lastError = `ws:${err?.name || 'error'}`;
      return retryLater();
    }
    ws = socket;
    closeCode = 0;
    socket.onopen = () => {
      if (ws !== socket) return;
      lastError = '';
      lastFrameAt = now();
      socket.send(JSON.stringify({ t: 'auth', ticket: t.ticket }));
    };
    socket.onmessage = (event) => {
      if (ws !== socket) return;
      lastFrameAt = now();
      probeHeard = true;
      let msg;
      try { msg = JSON.parse(String(event.data)); } catch { return; }
      if (msg && typeof msg.t === 'string') handle(msg);
    };
    socket.onclose = (event) => {
      if (ws !== socket) return;
      ws = null;
      closed(Number(event?.code) || 1006);
    };
    socket.onerror = () => { /* onclose follows */ };
  }

  function closed(code, { now: soon = false } = {}) {
    closeCode = code;
    if (code) lastError = `close:${code}`;
    if (pingTimer != null) cancel?.(pingTimer);
    if (moveTimer != null) cancel?.(moveTimer);
    pingTimer = moveTimer = null;
    clearProbe();
    pendingMove = null;
    lastMove = null;
    resetStreet();
    lastStreet = '';
    me = null;
    if (code === CLOSE_REPLACED) return setState('replaced', { code });
    if (code === CLOSE_BOOTED) return setState('booted', { code });
    if (code === CLOSE_BANNED) return setState('suspended', { code });
    if (code === CLOSE_OTHER_CHARACTER) return setState('other-character', { code });
    if (state === 'stopped') return;
    // #670: the socket went with nothing heard for SLEPT_MS: no reconnect by itself, Play here does.
    if (slept()) return stopFor('asleep');
    if (code === CLOSE_TICKET && ticketRetries < 2) {
      // A used or expired ticket: a new one straight away (twice, then back off).
      ticketRetries += 1;
      setState('connecting', { code });
      scheduleRetry(0);
      return;
    }
    if (soon) {
      // #676: a socket found dead by a probe connects again at once.
      setState('offline', { code, reconnecting: true });
      scheduleRetry(0);
      return;
    }
    retryLater();
  }

  function sendJoin() {
    if (!want) return;
    awaitingStreet = true;
    resetStreet();
    send({ t: 'join', street: want.street, x: want.x, y: want.y, dir: want.dir, anim: want.anim, look: want.look ?? undefined });
    lastMove = { x: want.x, y: want.y, dir: want.dir, anim: want.anim };
    lastMoveAt = now();
  }

  function pingLoop() {
    if (pingTimer != null) cancel?.(pingTimer);
    pingTimer = later(() => {
      pingTimer = null;
      if (state !== 'online' || !ws) return;
      if (now() - lastFrameAt >= QUIET_MS) {
        const socket = ws;
        ws = null;
        try { socket.close(CLOSE_QUIET, 'quiet'); } catch { /* gone */ }
        closed(CLOSE_QUIET);
        return;
      }
      send({ t: 'ping' });
      pingLoop();
    }, PING_EVERY_MS);
  }

  function handle(msg) {
    switch (msg.t) {
      case 'hello':
        // off: the account's "Appear offline" (groddle-afternoon-server presence.go), as the ticket said.
        // cone: the chat cone of silence (hub.go, G480), as the ticket or the player's groups list said.
        // halls: the server's group hall switch (hall_features.go; false = its kill switch is on).
        // aptTowers: the apartment towers whose restoration an administrator started (apt_towers.go; none while dormant).
        // upkeep: the running daily cleanup job id (upkeep.go; '' when none).
        // crowd: the server counts who has a crowd quest and takes the ask (crowd_quests.go, I787).
        // raceAll: a race challenge may ask everybody online (race_everybody.go).
        // swears: ordinary swearing in chat comes as typed (swears.go); absent from a server without the switch.
        me = { ...(typeof msg.swears === 'boolean' ? { swears: msg.swears } : {}), id: Number(msg.you?.id), name: String(msg.you?.name || ''), off: msg.off === true, crowd: msg.crowd === true, raceAll: msg.raceAll === true, cone: msg.cone === true, halls: msg.halls === true, hallExtras: msg.hallExtras === true, aptTowers: Array.isArray(msg.aptTowers) ? msg.aptTowers.map(String) : [], upkeep: typeof msg.upkeep === 'string' ? msg.upkeep : '' };
        // R63: a note of yours that comes back (an auction ended, a letter returned) is yours again.
        setCopyTagSelf(me.id);
        answerWait = Number(msg.wait) > 0 ? Number(msg.wait) : 0;
        // #935: the server takes a new outfit as a look frame (hub.go "look"); an older one needs a join again.
        looks = msg.look === true;
        attempt = 0;
        ticketRetries = 0;
        wasOnline = true;
        setState('online');
        emit('hello', me);
        pingLoop();
        sendJoin();
        return;
      case 'street':
        if (!want || msg.street !== want.street) return;
        awaitingStreet = false;
        street = msg.street;
        lastStreet = street;
        players.clear();
        for (const p of Array.isArray(msg.players) ? msg.players : []) if (p && p.id !== me?.id) players.set(Number(p.id), normPlayer(p));
        emit('roster', { street, players: [...players.values()] });
        return;
      case 'joined': {
        if (awaitingStreet || !msg.player || msg.player.id === me?.id) return;
        const p = normPlayer(msg.player);
        players.set(p.id, p);
        emit('joined', p);
        emit('roster', { street, players: [...players.values()] });
        return;
      }
      case 'left': {
        if (awaitingStreet) return;
        const id = Number(msg.id);
        if (!players.delete(id)) return;
        emit('left', { id });
        emit('roster', { street, players: [...players.values()] });
        return;
      }
      case 'looked': {
        // #935: someone here changed their outfit (hub.go "looked", Glitch's avatar_update): only the look.
        if (awaitingStreet) return;
        const p = players.get(Number(msg.id));
        if (!p) return;
        p.look = msg.look && typeof msg.look === 'object' ? msg.look : null;
        emit('looked', p);
        return;
      }
      case 'moved': {
        if (awaitingStreet) return;
        const p = players.get(Number(msg.id));
        if (!p) return;
        p.x = Number(msg.x) || 0;
        p.y = Number(msg.y) || 0;
        p.dir = msg.dir < 0 ? -1 : 1;
        p.anim = decodeAnim(msg.anim);
        const ts = Number(msg.ts);
        if (Number.isFinite(ts) && ts > 0) p.ts = ts;
        else delete p.ts;
        // Ticket 71: a triple jump's rise (a follower takes the same step).
        if (msg.anim === TRIPLE_LIFT_WORD) p.triple = true;
        else delete p.triple;
        emit('moved', p);
        return;
      }
      case 'said': {
        const mine = Number(msg.id) === me?.id;
        if (awaitingStreet && !mine) return;
        // lid: the line's id for reactions (groddle-afternoon-server reactions.go); 0 from a server without them.
        emit('said', { id: Number(msg.id), name: String(msg.name || ''), text: String(msg.text || ''), at: Number(msg.at) || now(), mine, lid: Math.max(0, Math.floor(Number(msg.lid)) || 0) });
        return;
      }
      case 'typing': {
        // G366: another player started a Local chat line (hub.go "typing"; no text travels).
        if (awaitingStreet) return;
        const p = players.get(Number(msg.id));
        if (p) emit('typing', { id: p.id, player: p });
        return;
      }
      case 'emoted': {
        if (awaitingStreet) return;
        const p = players.get(Number(msg.id));
        if (p && overlayWord(msg.e)) {
          emit('overlay', { id: p.id, e: msg.e, player: p });
          return;
        }
        if (!p || !EMOTES.includes(msg.e)) return;
        emit('emoted', { id: p.id, e: msg.e, player: p });
        return;
      }
      case 'renamed': {
        // G1213: a character changed their name (groddle-afternoon-server rename.go, to every socket).
        const id = Number(msg.id);
        const name = String(msg.name || '').trim();
        if (!(id > 0) || !name) return;
        const was = String(msg.was || '');
        const mine = id === me?.id;
        if (mine) me = { ...me, name };
        const p = players.get(id);
        if (p) p.name = name;
        emit('renamed', { id, name, was, mine, here: Boolean(p) });
        if (p && !awaitingStreet) emit('roster', { street, players: [...players.values()] });
        return;
      }
      case 'error':
        // A thread reply's refusal names its line (groddle-afternoon-server threads.go refuseReply, R5).
        emit('error', { code: String(msg.code || ''), message: String(msg.message || ''), ...(msg.parent ? { parent: Number(msg.parent), channel: String(msg.channel || ''), old: msg.old === true } : {}) });
        return;
      default:
        // R3: an owed result (it carries an oid) goes to the kind's owed handlers, applied once and acked.
        if (typeof msg.oid === 'string' && owedFns.get(msg.t)?.size) {
          takeOwed(msg);
          return;
        }
        if (msg.t === 'apt_towers' && me && Array.isArray(msg.on)) {
          me = { ...me, aptTowers: msg.on.map(String) };
        }
        if (msg.t === 'upkeep' && me) {
          me = { ...me, upkeep: typeof msg.job === 'string' ? msg.job : '' };
        }
        // pong, and the kinds the server's modules send (groddle-afternoon-server/modules.go):
        // a feature listens with on('msg:<kind>', fn).
        if (typeof msg.t === 'string' && msg.t && msg.t !== 'pong') emit(`msg:${msg.t}`, msg);
    }
  }

  /**
   * R3: one owed result. An oid the save already holds is acked again (its save landed, the ack did
   * not); a new one runs every handler of its kind, goes into the book, and is acked once the save
   * holding it has landed (the store's persist). A handler that returns false leaves it for the next
   * time the server sends it (a connect or a street join).
   */
  async function takeOwed(msg) {
    const oid = msg.oid;
    if (!OID_RE.test(oid) || owedBusy.has(oid)) return;
    owedBusy.add(oid);
    try {
      if (!owedStore?.has(oid)) {
        let taken = true;
        for (const fn of [...(owedFns.get(msg.t) || [])]) {
          try {
            if ((await fn(msg)) === false) taken = false;
          } catch (err) {
            console.warn('[realtime] owed', msg.t, err);
            taken = false;
          }
        }
        if (!taken) return;
        owedStore?.add(oid);
      }
      let saved = true;
      try { saved = owedStore?.persist ? (await owedStore.persist()) !== false : true; } catch { saved = false; }
      if (saved) send({ t: 'owed_ack', id: oid });
    } finally {
      owedBusy.delete(oid);
    }
  }

  function normPlayer(p) {
    return {
      id: Number(p.id),
      name: String(p.name || UNNAMED_PLAYER),
      x: Number(p.x) || 0,
      y: Number(p.y) || 0,
      dir: p.dir < 0 ? -1 : 1,
      anim: decodeAnim(p.anim),
      look: p.look && typeof p.look === 'object' ? p.look : null,
    };
  }

  function sendMove({ x, y, dir = 1, anim = 'stand', force = false }, { force: forceOpt = false } = {}) {
    if (!want) return false;
    const m = { x: round1(x), y: round1(y), dir: dir < 0 ? -1 : 1, anim: encodeAnim(anim) };
    want.x = m.x;
    want.y = m.y;
    want.dir = m.dir;
    want.anim = m.anim;
    if (state !== 'online') return false;
    if (sameMove(m, lastMove)) {
      if (moveTimer != null) cancel?.(moveTimer);
      moveTimer = null;
      pendingMove = null;
      return false;
    }
    const immediate = Boolean(force || forceOpt);
    const wait = lastMoveAt + moveEveryForCrowd(players.size) - now();
    if (immediate || (wait <= 0 && moveTimer == null)) {
      if (moveTimer != null) cancel?.(moveTimer);
      moveTimer = null;
      pendingMove = null;
      if (send({ t: 'move', ...m })) {
        lastMove = m;
        lastMoveAt = now();
        return true;
      }
      return false;
    }
    pendingMove = m;
    if (moveTimer == null) moveTimer = later(flushMove, Math.max(0, wait));
    return false;
  }

  function flushMove() {
    moveTimer = null;
    const m = pendingMove;
    pendingMove = null;
    if (!m || sameMove(m, lastMove)) return;
    if (send({ t: 'move', ...m })) {
      lastMove = m;
      lastMoveAt = now();
    }
  }

  return {
    get state() { return state; },
    get me() { return me; },
    /** R26: how long the server says a shared act's answer can take (js/online-request.js answerWaitMs). */
    get answerWaitMs() { return answerWait; },

    /**
     * R3: handle an owed result of this kind (groddle-afternoon-server owe.go; js/owed-book.js): fn(msg)
     * applies it, once per oid across reloads; it is acked after the save holding it lands. Return false
     * to leave it for later. Returns the unsubscribe. A message of the kind without an oid (an older
     * server) still goes to on('msg:<kind>').
     */
    owed(kind, fn) {
      if (typeof kind !== 'string' || typeof fn !== 'function') return () => {};
      if (!owedFns.has(kind)) owedFns.set(kind, new Set());
      owedFns.get(kind).add(fn);
      return () => owedFns.get(kind)?.delete(fn);
    },

    /** R3: the applied book and how to save: { has(oid), add(oid), persist() -> Promise<boolean> } (realtime-feature). */
    useOwedStore(store) {
      owedStore = store && typeof store.has === 'function' && typeof store.add === 'function' ? store : null;
    },
    get street() { return street; },
    get lastStreet() { return lastStreet; },
    get players() { return [...players.values()]; },
    /** How many are on this street counting you (0 when not on one). */
    get here() { return street ? players.size + 1 : 0; },
    get closeCode() { return closeCode; },
    /** #2029: last ticket/socket failure reason (cleared once a socket opens). */
    get lastError() { return lastError; },
    /** Failed connects in a row (0 once online). */
    get attempt() { return attempt; },
    /** #676: connecting again after this page was online (the words say "Reconnecting..."). */
    get reconnecting() { return wasOnline && (state === 'offline' || state === 'connecting'); },
    /** #676: a probe's ping is out, its answer not yet in. */
    get probing() { return probeTimer != null; },

    /**
     * #676: is the socket still there? A ping goes out; a frame back within PROBE_TIMEOUT_MS says yes,
     * none drops the socket and connects again at once (state 'offline' with reconnecting: true). A
     * ping that cannot go out drops it now. One probe at a time. False when not online.
     */
    probe() {
      if (state !== 'online' || !ws) return false;
      if (probeTimer != null) return true;
      const socket = ws;
      probeHeard = false;
      if (!send({ t: 'ping' })) {
        dropDead();
        return true;
      }
      probeTimer = later(() => {
        probeTimer = null;
        if (ws !== socket || state !== 'online') return;
        if (!probeHeard) dropDead();
      }, PROBE_TIMEOUT_MS);
      return true;
    },

    on(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
      return () => listeners.get(type)?.delete(fn);
    },

    start() {
      if (state !== 'idle' && state !== 'stopped') return;
      state = 'idle';
      attempt = 0;
      ticketRetries = 0;
      lastFrameAt = 0;
      connect();
    },

    /**
     * Connect again now, from any state (Play here after 4001 takes the
     * character back from the other window, or after a sleep). The street wanted is kept.
     */
    restart() {
      stopFor('stopped');
      state = 'idle';
      attempt = 0;
      ticketRetries = 0;
      lastFrameAt = 0;
      connect();
    },

    /**
     * Another tab of this browser took the character (js/save-claim.js, the save's yield): leave the
     * street and wait on Play here now ('replaced'), as the server's 4001 would once that tab
     * connects. A page still on its Welcome card (idle) never connects, so its Start does not take
     * the character back. An ended state is kept.
     */
    yieldedToTab() {
      if (!['idle', 'connecting', 'online', 'offline'].includes(state)) return;
      if (ws && state === 'online') send({ t: 'leave' });
      stopFor('replaced');
    },

    /** Close for good (page leaving). */
    stop() {
      if (ws && state === 'online') send({ t: 'leave' });
      stopFor('stopped');
    },

    /**
     * Stand on a street (sent now when online, and again after any
     * reconnect). look is the avatar appearance others draw.
     */
    join({ street: tsid, x = 0, y = 0, dir = 1, anim = 'stand', look = null }) {
      want = { street: String(tsid || ''), x: round1(x), y: round1(y), dir: dir < 0 ? -1 : 1, anim: encodeAnim(anim), look: fitLook(look) };
      if (!want.street) {
        want = null;
        return false;
      }
      if (moveTimer != null) cancel?.(moveTimer);
      moveTimer = null;
      pendingMove = null;
      if (state === 'online') sendJoin();
      return true;
    },

    /**
     * #935: a new outfit on the street joined, as Glitch's avatar_update (players/inc_avatar.js
     * 704-714): the street hears the look and nobody sees you leave or arrive. A join after a
     * reconnect carries it too. False when the server takes no look frame (hello said nothing of it):
     * the caller joins again.
     */
    look(look) {
      if (!want || !looks) return false;
      want.look = fitLook(look);
      if (state === 'online') send({ t: 'look', look: want.look ?? null });
      return true;
    },

    /** Off every street (a private instance, home), still connected. */
    leave() {
      if (!want) return;
      want = null;
      awaitingStreet = false;
      if (moveTimer != null) cancel?.(moveTimer);
      moveTimer = null;
      pendingMove = null;
      lastMove = null;
      send({ t: 'leave' });
      // #1160: the street left from stays known, so a join refused after a one-player instance or a
      // home (streetRefused) goes back there, never to the starter street.
      resetStreet();
    },

    /** The street joined (or asked for), or ''. */
    get wanted() { return want?.street || ''; },

    /**
     * Where the player is now; call it every frame. Sends only changes, at
     * most every MOVE_EVERY_MS, and always the last one (a trailing send).
     * Pass `force: true` (or `{ force: true }` as the second arg) to flush
     * immediately, bypassing MOVE_EVERY_MS (#1384, TSMainView.as:548 stopAvatar).
     */
    move(pose, opts) {
      return sendMove(pose, opts);
    },

    /**
     * #1384 (TSMainView.as:548 stopAvatar(..., and_send_movexy=true)): send a pose
     * (or any queued throttled move) immediately without waiting for MOVE_EVERY_MS.
     */
    flushMove(pose = null) {
      if (!want || state !== 'online') return false;
      if (pose) return sendMove(pose, { force: true });
      if (!pendingMove) return false;
      if (moveTimer != null) cancel?.(moveTimer);
      moveTimer = null;
      const m = pendingMove;
      pendingMove = null;
      if (sameMove(m, lastMove)) return false;
      if (send({ t: 'move', ...m })) {
        lastMove = m;
        lastMoveAt = now();
        return true;
      }
      return false;
    },

    /** Say a line to the street; false when it could not go (offline, no street, empty). */
    /**
     * Sends one message of a kind a server module handles (groddle-afternoon-server/modules.go),
     * e.g. send('quoin', { id }). Core kinds go through their own methods.
     * False when not online.
     */
    send(kind, payload = {}) {
      if (typeof kind !== 'string' || !/^[a-z][a-z_]{0,31}$/.test(kind) || CORE_KINDS.has(kind)) return false;
      return send({ ...payload, t: kind });
    },

    chat(text) {
      const line = chatLines(text).slice(0, MAX_CHAT); // I899: its line breaks go too
      if (!line || !want || !street) return false;
      return send({ t: 'chat', text: line });
    },

    /** G366: you started a Local chat line (main.js doLocalChatStart); false when it could not go. */
    typing() {
      if (!want || !street) return false;
      return send({ t: 'typing' });
    },

    emote(e) {
      if ((!EMOTES.includes(e) && !overlayWord(e)) || !want || !street) return false;
      return send({ t: 'emote', e });
    },
  };
}

/**
 * Smooth motion for another player: samples aligned with server timestamps when
 * available (else local receive time), drawn INTERP_DELAY_MS behind (adapting up
 * to INTERP_DELAY_MAX_MS under network/server jitter) so there is always a pair to blend.
 */
export const INTERP_DELAY_MS = 150;
export const INTERP_DELAY_MAX_MS = 240;
/** A move this far from the last one is a teleport: no sliding across the street. */
export const SNAP_DISTANCE = 600;

const STATIONARY_ANIM_RE = /^(stand|idle\d|sit|lie|nap|sleep|happy|angry|surprise)/;
function isStationaryAnim(anim) {
  return !anim || STATIONARY_ANIM_RE.test(String(anim));
}

export function createTrack(sample, t) {
  return { samples: [{ ...sample, t }], delayMs: INTERP_DELAY_MS, clockOffset: null, lastRecvAt: t };
}

/**
 * Add a sample. After a genuine standing pause (the sender stopped sending while
 * stationary, or silent for >1.5 s) the last sample is re-stamped just behind this
 * one so the walk starts from where they stood instead of jumping. A brief jitter
 * gap while already mid-walk is interpolated directly instead of injecting a fake pause.
 */
export function pushSample(track, sample, t, { serverTs = 0 } = {}) {
  const list = track.samples;
  const last = list[list.length - 1];
  let sampleT = t;
  const ts = Number(serverTs);
  if (Number.isFinite(ts) && ts > 0) {
    const rawOffset = t - ts;
    if (track.clockOffset == null || rawOffset < track.clockOffset) track.clockOffset = rawOffset;
    else track.clockOffset += (rawOffset - track.clockOffset) * 0.05;
    const est = ts + track.clockOffset;
    sampleT = Math.min(t + 100, Math.max(t - 350, est));
    if (last && sampleT <= last.t) sampleT = last.t + 1;
  }
  const prevRecv = track.lastRecvAt ?? last?.t;
  if (last && prevRecv != null && !isStationaryAnim(last.anim)) {
    const recvGap = t - prevRecv;
    if (recvGap > 0 && recvGap < 1500) {
      const target = recvGap > 160 ? Math.min(INTERP_DELAY_MAX_MS, Math.max(INTERP_DELAY_MS, recvGap + 40)) : INTERP_DELAY_MS;
      const cur = Number.isFinite(track.delayMs) ? track.delayMs : INTERP_DELAY_MS;
      track.delayMs = cur + (target - cur) * (target > cur ? 0.4 : 0.08);
    }
  }
  track.lastRecvAt = t;
  const gap = last ? sampleT - last.t : 0;
  if (last && gap > MOVE_EVERY_MS * 2.5 && (isStationaryAnim(last.anim) || gap > 1500)) {
    list.push({ ...last, t: sampleT - MOVE_EVERY_MS });
  }
  list.push({ ...sample, t: sampleT });
  // Keep 1.2 s of history (and always the last two).
  while (list.length > 2 && list[1].t < sampleT - 1200) list.shift();
}

/** Where to draw at `t` (local ms): { x, y, dir, anim }. */
export function sampleTrack(track, t) {
  const list = track.samples;
  const delay = Number.isFinite(track?.delayMs) ? track.delayMs : INTERP_DELAY_MS;
  const at = t - delay;
  if (!list.length) return null;
  if (at <= list[0].t) return { ...list[0] };
  for (let i = 1; i < list.length; i++) {
    const b = list[i];
    if (at > b.t) continue;
    const a = list[i - 1];
    if (Math.hypot(b.x - a.x, b.y - a.y) > SNAP_DISTANCE) return { ...(at >= b.t ? b : a) };
    const k = b.t === a.t ? 1 : (at - a.t) / (b.t - a.t);
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, dir: k < 0.5 ? a.dir : b.dir, anim: k < 0.5 ? a.anim : b.anim };
  }
  const last = list[list.length - 1];
  return { x: last.x, y: last.y, dir: last.dir, anim: last.anim };
}
