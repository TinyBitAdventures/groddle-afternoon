/**
 * The save interface (multiplayer phase 1): every read and write of a
 * character's saved game goes through one store with named entries, so the
 * game never cares where its save lives.
 *
 * - Solo: the browser store, over localStorage with the exact keys the game
 *   has always used. No migration: a save written before this module loads
 *   untouched. It reads globalThis.localStorage on every call, so practice
 *   copies (js/practice-mode.js swaps window.localStorage for a per-tab
 *   store) keep working.
 * - Multiplayer (phase 2): Minn owns the save. /play/online/ (js/online-boot.js)
 *   loads the whole save from groddle/v1/save into window.GRODDLE_MP_BOOT
 *   before game.js loads; the store serves get/set from memory and writes the
 *   whole save back in the background (debounced, plus a keepalive write when
 *   the page is hidden or closed), announcing "saving / saved / offline" as
 *   a groddle:save-state event. It never touches localStorage: a solo save
 *   never goes online. Without that boot data it refuses every call.
 * - Solo backups: soloSaveSnapshot() and restoreSoloSave() move a solo save
 *   to and from a backup on the player's account (js/features/account-
 *   backup-feature.js). A backup only ever comes back as a solo save.
 *
 * Values are the raw strings the game serializes (player-save.js,
 * world-items.js, ...); the store never parses or rewrites them.
 *
 * Device preferences that are not part of a character stay on localStorage
 * directly and are not entries here: the mute choice (groddle.audio.muted,
 * js/audio-pref.js) and the /compare/ page theme (groddle-compare-theme).
 */

import { GAME_MODE, MULTIPLAYER } from './game-mode.js?v=3c344dd8';
import { leaveHandoff, leaveSpot, listenForClaims, newWriterId, newerSpot } from './save-claim.js?v=079df520';
import { CHARACTER_CHANGED_EVENT, characterHeaders, characterId, isCharacterChanged } from './character-guard.js?v=510034a7';
import { buildRefuses, cleanBuild, pageBuild } from './save-build.js?v=588eae75';
import { reportSaveError, saveErrorsUrlFrom } from './save-error-report.js?v=0e45040e';
import { syncServerClock } from './server-clock.js?v=ba574e50';

export { newWriterId };

/** Save entry name -> localStorage key. These keys must never change. */
export const SAVE_KEYS = Object.freeze({
  /** Pack, metabolics, every saved system and the per-street world snapshot (player-save.js). */
  playerState: 'groddle_player_state_v1',
  /** Last street and x/y. */
  location: 'groddle_player_location',
  /** Stacks the player dropped on streets (world-items.js). */
  droppedItems: 'groddle_dropped_items_v1',
  /** The opt-in stand-in Glitches (?companions=1|0, remembered): a solo world setting. */
  companions: 'groddle:companions',
  /** Last acknowledged new game day (game-day.js). */
  lastNewDayTs: 'groddle_last_new_day_ts',
  lastNewDayKey: 'groddle_last_new_day_key',
  /** The avatar look (character-builder.js). */
  appearance: 'groddle.avatar.appearance.v1',
});

export const SAVE_ENTRY_NAMES = Object.freeze(Object.keys(SAVE_KEYS));

export const MULTIPLAYER_SAVE_UNAVAILABLE = 'Multiplayer saves are not available yet';

/** The kind and format a save carries on the server (groddle-afternoon-site/src/SaveShape.php). */
export const MULTIPLAYER_SAVE_KIND = 'groddle-multiplayer';
export const SOLO_SAVE_KIND = 'groddle-solo';
export const SAVE_FORMAT = 1;

/**
 * What the multiplayer store says about its save, on window as the
 * groddle:save-state event and <html data-save-state>:
 * saved, pending (a change waits for the next write), saving, offline (the
 * last write failed; it retries), conflict (someone else saved over the
 * copy this page loaded), elsewhere (the character was opened in another
 * window or device since), signed-out (the session ended), error (the
 * server refused the save). In conflict and elsewhere the page keeps its
 * game in memory and writes nothing until the player chooses (js/online-
 * boot.js asks): keep this window's game (takeover) or load the saved one;
 * error waits for "Try again" (retry). held (G737): the game asked this page never to write (the
 * stored save could not be read, or a newer version wrote it; game.js holdSaves says why on the
 * game's own save card); nothing writes again until a reload. outdated (G737): a newer build of
 * the game saved this character since (the site's 409 groddle_save_outdated, or the loaded save
 * names a newer build than this page, js/save-build.js); nothing writes again, the player reloads.
 * None of them is ever silent.
 */
export const SAVE_STATES = Object.freeze(['saved', 'pending', 'saving', 'offline', 'conflict', 'elsewhere', 'signed-out', 'error', 'held', 'outdated']);

/** The states that stop writing until the player acts (online-boot.js shows each one). */
export const SAVE_STOPPED = Object.freeze(['conflict', 'elsewhere', 'signed-out', 'error', 'held', 'outdated']);

/** The player's answer to a stopped save, as a groddle:save-choice event: keep (this window's game), retry. */
export const SAVE_CHOICE_EVENT = 'groddle:save-choice';

/** keepalive requests may carry about 64 KB; bigger writes go as ordinary requests. */
const KEEPALIVE_LIMIT = 60_000;
/** Compress ordinary PUT /groddle/v1/save bodies at or above this byte size using gzip (~7x smaller over the wire). */
const GZIP_MIN_BYTES = 8_192;
/** Fall back from gzip octet-stream PUT to plain JSON after this many consecutive save timeouts (iPadOS CriOS / WebKit HTTP/2 stalls). */
export const GZIP_TIMEOUT_FALLBACK = 2;

/**
 * Compress a UTF-8 JSON string into a gzip Uint8Array using the browser's CompressionStream,
 * or return null if unsupported or compression does not shrink the payload.
 */
export async function gzipJsonBody(text) {
  if (typeof text !== 'string' || text.length < GZIP_MIN_BYTES) return null;
  if (typeof globalThis.CompressionStream !== 'function' || typeof globalThis.TextEncoder !== 'function') return null;
  try {
    const raw = new globalThis.TextEncoder().encode(text);
    if (raw.byteLength < GZIP_MIN_BYTES) return null;
    const cs = new globalThis.CompressionStream('gzip');
    const writer = cs.writable.getWriter();
    const writePromise = writer.write(raw).then(() => writer.close());
    const reader = cs.readable.getReader();
    const chunks = [];
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value && value.byteLength) {
        chunks.push(value);
        total += value.byteLength;
      }
    }
    await writePromise;
    if (!total || total >= raw.byteLength) return null;
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.byteLength;
    }
    return out;
  } catch {
    return null;
  }
}

/**
 * #906 (R26): a save write that has not answered after this long is given up (aborted) and sent
 * again. Live writes took 0.3 to 4.2 s (p99 3.3 s, 2,901 PUTs on 2026-12-01/02); a write that never
 * answers (iOS suspended the tab mid-request) used to hold every later write behind it for good.
 */
export const SAVE_WRITE_TIMEOUT_MS = 20_000;

/** #906: a write still out this long when the page comes back into view is sent again at once. */
export const SAVE_RESUME_STALE_MS = 3_000;

/**
 * #906: how far behind the save is (save-lag event, <html data-save-lag>): 'ok', 'slow' (a write
 * sent SAVE_SLOW_AFTER_MS ago, and every one since, has not landed: the pack's cloud says so) or
 * 'stuck' (SAVE_STUCK_AFTER_MS: js/online-boot.js shows a card). Counted from the send, so the
 * debounce and the game's own setting up (boot, a street change) never read as slow. A stopped save (SAVE_STOPPED) has its own
 * card and reads 'ok' here.
 */
export const SAVE_LAG_EVENT = 'groddle:save-lag';
export const SAVE_SLOW_AFTER_MS = 10_000;
export const SAVE_STUCK_AFTER_MS = 30_000;
const LAG_TICK_MS = 5_000;

/** Node's timers keep a process alive; a page's never matter (unref is Node only). */
const unref = (t) => {
  try { t?.unref?.(); } catch { /* not Node */ }
  return t;
};

function keyFor(name) {
  const key = Object.prototype.hasOwnProperty.call(SAVE_KEYS, name) ? SAVE_KEYS[name] : null;
  if (!key) throw new Error(`Unknown save entry: ${name}`);
  return key;
}

/**
 * The solo store. get() returns the stored string or null; set() stores a
 * string; remove() deletes. Storage errors (private windows, quota) throw
 * as localStorage does; call sites keep their own try/catch.
 * @param {{ storage?: Storage | (() => Storage|null) }} [opts] a Storage or a getter (tests)
 */
export function createBrowserSaveStore(opts = {}) {
  const storage = () => {
    const s = typeof opts.storage === 'function' ? opts.storage() : opts.storage;
    return s || globalThis.localStorage || null;
  };
  return Object.freeze({
    kind: 'browser',
    keyFor,
    get(name) {
      const key = keyFor(name);
      const s = storage();
      return s ? s.getItem(key) : null;
    },
    set(name, value) {
      const key = keyFor(name);
      const s = storage();
      if (!s) throw new Error('Browser storage is unavailable');
      s.setItem(key, String(value));
    },
    remove(name) {
      const key = keyFor(name);
      const s = storage();
      if (s) s.removeItem(key);
    },
  });
}

/** The multiplayer store with no save loaded: every call refuses, so the game never runs online without its server save. */
function createRefusingMultiplayerStore() {
  const refuse = (name) => {
    keyFor(name);
    throw new Error(MULTIPLAYER_SAVE_UNAVAILABLE);
  };
  return Object.freeze({
    kind: 'multiplayer',
    keyFor,
    get: refuse,
    set: refuse,
    remove: refuse,
    ready: false,
  });
}

/** Known entries of a save body, as strings (anything else is dropped). */
function entriesOf(value) {
  const out = new Map();
  if (!value || typeof value !== 'object') return out;
  for (const name of SAVE_ENTRY_NAMES) {
    if (Object.prototype.hasOwnProperty.call(value, name) && typeof value[name] === 'string') out.set(name, value[name]);
  }
  return out;
}

/**
 * Background writer for the multiplayer save: one whole-save PUT at a time
 * to groddle/v1/save, naming the version it was made from, this page's
 * writer id and a number that grows with each write (seq). A change waits
 * debounceMs for more changes (never longer than maxWaitMs in all); a
 * failed write retries with backoff. The site lets the page that loaded the
 * save last keep writing whatever version it names, as long as each write
 * is newer than its last (so a write whose answer was lost, or a keepalive
 * write beside one in flight, never stops this page: ticket 21); an older
 * one comes back "superseded" and changes nothing. A 409 says another page
 * claimed the save (elsewhere) or someone else wrote over it (conflict):
 * writing stops, the game goes on in memory, and the player chooses;
 * takeover() writes this copy back over the other (the site first applies
 * the trades this copy missed, MultiplayerSave.php). When that changed the
 * copy, the answer says reload (G1329, report #670): what came in (a Still put
 * back on the floor, a gift, a trade) is in the stored save only, and this
 * page's next write of its own copy would take it out again. So nothing more
 * is written, keepalive copies included, and onReload() loads the stored save
 * (ours: Glitch kept one copy per player on its server). The REST nonce the
 * server hands back on each answer is kept. An answer whose ledger corrected
 * the save (groddle-afternoon-site src/Ledger.php, G335: what the site could
 * not account for was taken out of the stored save) goes to
 * onLedger({ corrected: { items, currants }, text }).
 *
 * A window that slept (#670, Austin's ruling 2026-11-26: windowSlept(), from the realtime 'asleep'
 * state, js/realtime-client.js SLEPT_MS) never keeps its own game over another save: takeover()
 * writes nothing, and every state it announces says slept, so the card offers only the stored
 * save. Its copy is from before the sleep and would replace what was played on the other device
 * since. Glitch asked for a reload after 3.5 minutes of silence (NetController.as 596-603).
 *
 * Writes are counted: mark() is the number of the first write that holds
 * everything set so far, and written the newest write the site accepted, so
 * written >= mark() says a change is in the stored save even when more
 * changes keep the state from ever settling on "saved" (savedThrough).
 *
 * Alternate characters (2026-11-12): every write, the nonce retry's too, names the character
 * this page plays (character, X-Groddle-Character). The site's 409 character_changed (another
 * tab of this browser switched character) stops the page for good: state elsewhere with
 * by: 'character', and neither takeover() nor retry() writes again, so a write can never land
 * on another character. characterChanged() does the same when another call heard it first.
 */
export function createSaveSync({
  url,
  nonce = '',
  nonceUrl = '',
  version = 0,
  writer = '',
  character = 0,
  confirmedAt = null,
  payload,
  beforeFlush = null,
  fetch: fetchFn = globalThis.fetch?.bind(globalThis),
  timers = { setTimeout: globalThis.setTimeout.bind(globalThis), clearTimeout: globalThis.clearTimeout.bind(globalThis) },
  now = () => Date.now(),
  debounceMs = 5000,
  maxWaitMs = 45000,
  onState = () => {},
  onLedger = () => {},
  onFinal = () => {},
  onReload = () => {},
  onLag = () => {},
  onVersion = () => {},
  onError = () => {},
  requirePlayerState = false,
  compress = true,
  writeTimeoutMs = SAVE_WRITE_TIMEOUT_MS,
  slowAfterMs = SAVE_SLOW_AFTER_MS,
  stuckAfterMs = SAVE_STUCK_AFTER_MS,
} = {}) {
  let state = 'saved';
  let dirty = false;
  let firstDirtyAt = 0;
  let timer = null;
  let inFlight = null;
  let failures = 0;
  let nonceRetried = false;
  let gzipAllowed = Boolean(compress);
  let lastWireBytes = 0;
  let lastUsedGzip = false;
  let seq = 0;
  let started = 0; // writes begun (flush; not the keepalive copies beside one)
  let landed = 0; // the newest of them the site accepted
  let takingOver = false;
  let yielding = false;
  /** G1329: a takeover's answer said the stored save holds more than this page: nothing more is written. */
  let reloading = false;
  let current = { version, nonce, confirmedAt };
  let lastError = null;
  let refused = {};
  /** Another character is signed in now: this page never writes again. */
  let characterGone = false;
  /** #670: the window slept; it never takes the save back with its own copy. */
  let slept = false;
  /** The detail of the state announced last, so a sleep can announce it again. */
  let said = {};
  /** #906: when the write in flight began, and how to give it up (null: none out). */
  let inFlightAt = 0;
  let stopInFlight = null;
  /** At most one bounded keepalive sidecar PUT beside an in-flight write (prevents upload pileup on slow links). */
  let sidecarInFlight = null;
  /** #906: since when a change has waited for a write to land (0: none waits), and what was said of it. */
  let behindSince = 0;
  let lag = 'ok';
  let lagTimer = null;
  /** #906: writes given up because they never answered. */
  let timedOut = 0;
  let consecutiveTimeouts = 0;
  const playing = characterId(character);
  const blocked = () => SAVE_STOPPED.includes(state) || yielding || reloading;
  /** Never write a brand-new version=0 save before playerState exists (prevents empty location-only stub lockouts). */
  const missingInitialPlayerState = () => {
    if (!requirePlayerState || current.version !== 0) return false;
    const p = payload();
    const ps = p?.entries?.playerState;
    return typeof ps !== 'string' || !ps.trim();
  };
  const setState = (next, detail = {}) => {
    if (next === state && !detail.force) return;
    state = next;
    said = detail;
    onState(next, { version: current.version, ...detail, ...(slept ? { slept: true } : {}) });
  };
  const clear = () => {
    if (timer !== null) timers.clearTimeout(timer);
    timer = null;
  };
  const schedule = (ms) => {
    clear();
    timer = timers.setTimeout(() => {
      timer = null;
      flush();
    }, Math.max(0, ms));
  };
  const takeNonce = (res) => {
    const fresh = res?.headers?.get?.('X-WP-Nonce');
    if (fresh) current.nonce = fresh;
  };
  async function refreshNonce() {
    if (!nonceUrl || !fetchFn) return false;
    try {
      const res = await fetchFn(nonceUrl, { credentials: 'same-origin', cache: 'no-store' });
      const text = String(await res.text()).trim();
      if (res.ok && /^[0-9a-f]{10}$/.test(text)) {
        current.nonce = text;
        return true;
      }
    } catch { /* offline */ }
    return false;
  }
  /** The next write's body: this copy, its version, this page and a number newer than any before. */
  function body(extra = {}) {
    seq += 1;
    return JSON.stringify({ version: current.version, ...(writer ? { writer, seq } : {}), ...extra, data: payload() });
  }
  function put(text, keepalive, signal = null, { skipFinal = false, unloading = false } = {}) {
    // A write sent as the page goes away may land after the next page has read the save, or not
    // at all (a body over the keepalive limit is cancelled with the page): it is handed on too.
    if (keepalive && !skipFinal) {
      try { onFinal(text); } catch { /* the page is going */ }
    }
    const headers = { 'Content-Type': 'application/json', 'X-WP-Nonce': current.nonce, ...characterHeaders(playing) };
    // Keep pagehide (unloading) and <= 60 KB keepalive writes synchronous so fetch starts in the
    // same event tick. For > 60 KB visibilitychange/background flushes (unloading=false), keepalive
    // would be off on raw JSON anyway: gzip shrinks 100 KB-1.24 MB saves ~10x and re-enables
    // keepalive whenever the compressed bytes fit under KEEPALIVE_LIMIT.
    const mustBeSync = Boolean(keepalive) && (unloading || text.length <= KEEPALIVE_LIMIT);
    const send = (wireBody, extraHeaders = null) => {
      const wireBytes = typeof wireBody === 'string' ? wireBody.length : wireBody.byteLength;
      lastWireBytes = wireBytes;
      lastUsedGzip = Boolean(extraHeaders && extraHeaders['X-Groddle-Encoding'] === 'gzip');
      const useKeepalive = Boolean(keepalive) && wireBytes <= KEEPALIVE_LIMIT;
      return fetchFn(url, {
        method: 'PUT',
        credentials: 'same-origin',
        cache: 'no-store',
        keepalive: useKeepalive,
        headers: extraHeaders ? { ...headers, ...extraHeaders } : headers,
        body: wireBody,
        ...(signal ? { signal } : {}),
      });
    };
    if (!mustBeSync && gzipAllowed && text.length >= GZIP_MIN_BYTES) {
      return gzipJsonBody(text).then((gz) => (gz
        ? send(gz, { 'Content-Type': 'application/octet-stream', 'X-Groddle-Encoding': 'gzip' })
        : send(text)));
    }
    return send(text);
  }
  /**
   * #906: runs one write (the request and reading its answer) for at most writeTimeoutMs. A write
   * that never answers is aborted and counts as offline, so it is sent again with backoff and the
   * writes after it never wait behind it. resume() gives one up early (stopInFlight).
   */
  function bounded(run) {
    return new Promise((resolve, reject) => {
      let ctrl = null;
      try { ctrl = typeof AbortController === 'function' ? new AbortController() : null; } catch { ctrl = null; }
      let over = false;
      let t = null;
      const end = (fn, v) => {
        if (over) return;
        over = true;
        if (t !== null) timers.clearTimeout(t);
        stopInFlight = null;
        fn(v);
      };
      const giveUp = (why) => {
        try { ctrl?.abort(); } catch { /* gone */ }
        end(reject, Object.assign(new Error(why), { why }));
      };
      t = unref(timers.setTimeout(() => { timedOut += 1; giveUp('timeout'); }, writeTimeoutMs));
      stopInFlight = () => giveUp('resumed');
      let p;
      try { p = Promise.resolve(run(ctrl?.signal || null)); } catch (err) { end(reject, err); return; }
      p.then((v) => end(resolve, v), (err) => end(reject, err));
    });
  }
  /** #906: how far behind the save is, said once per change of level. */
  function setLag(next) {
    if (next === lag) return;
    lag = next;
    try { onLag(next, { since: behindSince, timedOut }); } catch { /* a listener's trouble is not the save's */ }
  }
  function stopLagTimer() {
    if (lagTimer !== null) timers.clearTimeout(lagTimer);
    lagTimer = null;
  }
  /**
   * A write goes out: the save is behind from now, unless an earlier write is still not in. Only
   * from a send, never from a change (review of #906): the debounce, and the game setting itself up
   * at boot or on a street change (up to maxWaitMs of changes), is no saving trouble.
   */
  function noteBehind(at = now()) {
    if (!behindSince) behindSince = at;
    if (lagTimer === null) lagTimer = unref(timers.setTimeout(lagTick, LAG_TICK_MS));
  }
  /** Everything set so far is in a landed write. */
  function caughtUp() {
    behindSince = 0;
    stopLagTimer();
    setLag('ok');
  }
  /**
   * #906's watchdog: every few seconds while a change waits. A change with no write on its way and
   * none scheduled goes now (the queue never stalls), and the lag level is said again.
   */
  function lagTick() {
    lagTimer = null;
    if (!behindSince) return setLag('ok');
    if (SAVE_STOPPED.includes(state) || reloading) {
      // A stopped save has its own card; the watch starts again with the next write.
      setLag('ok');
      return undefined;
    }
    if (dirty && !inFlight && timer === null && !yielding) flush();
    const behind = now() - behindSince;
    setLag(behind >= stuckAfterMs ? 'stuck' : behind >= slowAfterMs ? 'slow' : 'ok');
    lagTimer = unref(timers.setTimeout(lagTick, LAG_TICK_MS));
    return undefined;
  }
  async function answer(res, live = () => true) {
    let data = null;
    try { data = await res.json(); } catch { /* not JSON */ }
    // #906: the write was given up meanwhile (timed out, or sent again on return): its late answer changes nothing.
    if (!live()) return 'stale';
    takeNonce(res);
    // H3: keep the monotonic game-day clock anchored to server time on every answer (including 409).
    const srvNow = data?.serverNow ?? data?.data?.serverNow;
    if (Number.isFinite(Number(srvNow)) && Number(srvNow) > 0) syncServerClock(Number(srvNow));
    if (res.ok && Number.isInteger(data?.version)) {
      // A superseded answer: a newer write of this page is in already; nothing else to do.
      const prevVersion = current.version;
      if (!data.superseded || data.version > current.version) current.version = data.version;
      if (typeof data.updatedAt === 'string') current.confirmedAt = data.updatedAt;
      if (data.ledger?.corrected && typeof data.ledger.corrected === 'object') {
        try { onLedger(data.ledger); } catch { /* a listener's trouble is not the save's */ }
      }
      if (data.took === true && data.reload === true) reloading = true;
      if (!reloading && current.version !== prevVersion) {
        try { onVersion(current.version); } catch { /* a listener's trouble is not the save's */ }
      }
      failures = 0;
      nonceRetried = false;
      lastError = null;
      return 'ok';
    }
    lastError = { status: res.status, code: data?.code || '', message: typeof data?.message === 'string' ? data.message : '' };
    if (isCharacterChanged(res.status, data)) {
      characterGone = true;
      return 'character';
    }
    if (res.status === 409 && data?.code === 'groddle_save_outdated') return 'outdated';
    if (res.status === 409) {
      current.serverVersion = Number(data?.data?.version) || 0;
      refused = { serverVersion: current.serverVersion, otherUpdatedAt: data?.data?.updatedAt || null, otherSavedAt: Number(data?.data?.savedAt) || 0 };
      return data?.code === 'groddle_save_elsewhere' ? 'elsewhere' : 'conflict';
    }
    if (
      ((res.status === 403 && data?.code === 'rest_cookie_invalid_nonce')
        || (res.status === 401 && data?.code === 'rest_not_logged_in'))
      && !nonceRetried
    ) {
      nonceRetried = true;
      return (await refreshNonce()) ? 'retry' : 'signed-out';
    }
    if (res.status === 400 && data?.code === 'groddle_save_gzip' && gzipAllowed) {
      gzipAllowed = false;
      return 'retry';
    }
    if (res.status === 401 || res.status === 403) return 'signed-out';
    if (res.status >= 400 && res.status < 500) return 'error';
    return 'offline';
  }
  /** Writes now (when something changed and nothing blocks); resolves when this write is done. */
  function flush({ keepalive = false, unloading = false } = {}) {
    if (!fetchFn || SAVE_STOPPED.includes(state) || reloading) return inFlight || Promise.resolve(state);
    if (inFlight) {
      if (keepalive && !takingOver) {
        // #1360 (R95): flush any savePace-deferred playerState before building a keepalive snapshot.
        if (typeof beforeFlush === 'function') {
          try { beforeFlush(); } catch { /* the store writes what it has */ }
        }
        if (dirty && !missingInitialPlayerState()) {
          // The page is going away mid-write: always leave the newest copy in the tab handoff so a
          // reload delivers it, and send at most one bounded keepalive copy beside the slow write
          // when it fits under KEEPALIVE_LIMIT (never stack duplicate non-keepalive uploads on top of
          // an active write on slow connections or repeated tab switches).
          const text = body();
          try { onFinal(text); } catch { /* the page is going */ }
          if (text.length <= KEEPALIVE_LIMIT && !sidecarInFlight) {
            let ctrl = null;
            try { ctrl = typeof AbortController === 'function' ? new AbortController() : null; } catch { ctrl = null; }
            const entry = { ctrl, stop: () => { try { ctrl?.abort(); } catch { /* gone */ } } };
            sidecarInFlight = entry;
            const st = unref(timers.setTimeout(() => entry.stop(), writeTimeoutMs));
            try {
              Promise.resolve(put(text, true, ctrl?.signal || null, { skipFinal: true }))
                .catch(() => {})
                .finally(() => {
                  timers.clearTimeout(st);
                  if (sidecarInFlight === entry) sidecarInFlight = null;
                });
            } catch {
              timers.clearTimeout(st);
              if (sidecarInFlight === entry) sidecarInFlight = null;
            }
          }
        }
      }
      return inFlight;
    }
    // #1360 (R95): settle deferred entries (e.g. savePace / savePlayerState) BEFORE checking dirty or
    // building payload() so PUT /groddle/v1/save can never send a torn multi-entry snapshot.
    if (typeof beforeFlush === 'function') {
      try { beforeFlush(); } catch { /* the store writes what it has */ }
    }
    if (!dirty && !takingOver) return Promise.resolve(state);
    if (missingInitialPlayerState()) return Promise.resolve(state);
    clear();
    dirty = false;
    firstDirtyAt = 0;
    const text = takingOver ? body({ takeover: true, since: current.confirmedAt || null }) : body();
    started += 1;
    const number = started;
    // #906: everything set before this write waits for it (or a later one) to land.
    noteBehind();
    setState('saving');
    inFlightAt = now();
    inFlight = (async () => {
      let outcome;
      let live = true;
      let resumed = false;
      // Review 906b: whether the write failed at the network (fetch itself threw), not a timeout or a server answer.
      let network = false;
      let catchErr = null;
      try {
        outcome = await bounded(async (signal) => answer(await put(text, keepalive, signal, { unloading }), () => live));
      } catch (err) {
        outcome = 'offline';
        catchErr = err;
        resumed = err?.why === 'resumed';
        network = !err?.why;
      } finally {
        live = false;
      }
      inFlight = null;
      inFlightAt = 0;
      if (characterGone) {
        // Stopped while this write was out: it may have landed (it named this page's character), but nothing follows it.
        if (outcome === 'ok') landed = Math.max(landed, number);
        takingOver = false;
        clear();
        if (state !== 'elsewhere') setState('elsewhere', { by: 'character', confirmedAt: current.confirmedAt });
        return state;
      }
      if (state === 'held') {
        // Held while this write was out: it was the last.
        if (outcome === 'ok') landed = Math.max(landed, number);
        return state;
      }
      if (outcome === 'ok' && reloading) {
        // G1329: the stored save is this copy and what the takeover added; the page loads it.
        landed = Math.max(landed, number);
        takingOver = false;
        clear();
        setState('saved', { force: true, reload: true });
        try { onReload(); } catch { /* the stored save is right; a manual reload loads it */ }
        return state;
      }
      if (outcome === 'ok') {
        consecutiveTimeouts = 0;
        gzipAllowed = true;
        // A superseded answer is ok too: a newer copy of this page's is in already.
        landed = Math.max(landed, number);
        takingOver = false;
        if (dirty && !yielding) {
          // #906: this write is in; what changed meanwhile counts once its own write goes.
          caughtUp();
          setState('pending');
          schedule(debounceMs);
        } else {
          caughtUp();
          setState('saved', { force: true });
        }
      } else if (outcome === 'retry') {
        dirty = true;
        return flush();
      } else if (outcome === 'offline' && resumed && !yielding) {
        // #906: the page came back with this write still out: it goes again now, not after a backoff.
        dirty = true;
        return flush();
      } else if (outcome === 'offline') {
        dirty = true;
        failures += 1;
        const isTimeout = catchErr?.why === 'timeout';
        const usedGzip = lastUsedGzip;
        if (isTimeout) {
          consecutiveTimeouts += 1;
          if (gzipAllowed && consecutiveTimeouts >= GZIP_TIMEOUT_FALLBACK) gzipAllowed = false;
        } else {
          consecutiveTimeouts = 0;
        }
        setState('offline', { failures, network, ...(timedOut ? { timedOut } : {}), ...(said?.network !== network ? { force: true } : {}) });
        if (failures === 1 || failures === 3 || (isTimeout && failures % 3 === 0)) {
          try {
            onError({
              kind: isTimeout ? 'write_timeout' : 'write_failed',
              status: Number(lastError?.status) || 0,
              code: String(lastError?.code || catchErr?.why || catchErr?.name || (network ? 'network' : 'http_5xx')),
              message: String(lastError?.message || catchErr?.message || (isTimeout ? 'Save write timed out' : network ? 'Network error while saving' : 'Server error while saving')),
              saveBytes: text.length,
              version: current.version,
              detail: { failures, network, timedOut, seq, wireBytes: lastWireBytes, gzip: usedGzip },
            });
          } catch { /* best-effort diagnostic */ }
        }
        if (!yielding) schedule(Math.min(30_000, 2000 * 2 ** Math.min(failures - 1, 4)));
      } else {
        takingOver = false;
        dirty = true;
        setState(outcome, { ...refused, ...lastError, confirmedAt: current.confirmedAt });
        if (outcome === 'error') {
          try {
            onError({
              kind: 'write_failed',
              status: Number(lastError?.status) || 400,
              code: String(lastError?.code || 'save_error'),
              message: String(lastError?.message || 'Save write refused'),
              saveBytes: text.length,
              version: current.version,
              detail: { seq },
            });
          } catch { /* best-effort diagnostic */ }
        }
      }
      return state;
    })();
    return inFlight;
  }
  /** A save entry changed: write it soon. */
  function changed() {
    dirty = true;
    if (blocked()) return;
    const t = now();
    if (!firstDirtyAt) firstDirtyAt = t;
    if (inFlight) return;
    if (state !== 'offline') setState('pending');
    const waited = t - firstDirtyAt;
    schedule(waited >= maxWaitMs ? 0 : Math.min(debounceMs, maxWaitMs - waited));
  }
  /**
   * #906: the page is in view again (visibilitychange, pageshow). A write still out from before
   * (iOS suspends a hidden tab's requests, and one may never answer) is given up and sent again
   * at once; a change waiting on a backoff goes now.
   */
  function resume() {
    if (!fetchFn || blocked() || characterGone) return Promise.resolve(state);
    if (inFlight) {
      if (stopInFlight && inFlightAt && now() - inFlightAt >= SAVE_RESUME_STALE_MS) {
        sidecarInFlight?.stop();
        stopInFlight();
      }
      return inFlight;
    }
    if (dirty) return flush();
    return Promise.resolve(state);
  }
  /**
   * The player keeps this window's game over the copy saved elsewhere: written at once,
   * claiming the save back (the other window then stops writing and says so).
   */
  function takeover() {
    if (!['conflict', 'elsewhere'].includes(state) || yielding || characterGone || reloading || slept) return Promise.resolve(state);
    takingOver = true;
    dirty = true;
    state = 'pending';
    return flush();
  }
  /** "Try again" after the site refused a write (error): the next write goes now. */
  function retry() {
    if (state !== 'error' || characterGone) return Promise.resolve(state);
    state = 'pending';
    dirty = true;
    return flush();
  }
  /**
   * Another window of this browser takes the character (js/save-claim.js): the last change
   * is written first, then this page stops writing and says so.
   */
  async function yieldTo(detail = {}) {
    if (yielding || SAVE_STOPPED.includes(state)) return state;
    yielding = true;
    clear();
    try {
      await inFlight;
      if (!SAVE_STOPPED.includes(state)) await flush();
    } catch { /* offline: the other window loads what the site has */ }
    yielding = false;
    if (!SAVE_STOPPED.includes(state)) {
      // The last change still unwritten (offline): the alert must not say it saved.
      const unsaved = dirty;
      clear();
      setState('elsewhere', { by: 'window', confirmedAt: current.confirmedAt, ...detail, ...(unsaved ? { unsaved: true } : {}) });
    }
    return state;
  }
  /** G737: the game must not write this save at all (held): nothing more goes out, a write in flight is the last. */
  function hold(reason = '') {
    if (characterGone || state === 'held') return state;
    clear();
    takingOver = false;
    setState('held', { reason, force: true });
    return state;
  }
  /** The save was stored by a newer build than this page (G737): stop now, as the site's refusal would. */
  function outdated() {
    if (characterGone || SAVE_STOPPED.includes(state)) return state;
    clear();
    setState('outdated', { confirmedAt: current.confirmedAt, force: true });
    return state;
  }
  /**
   * #670: the window slept (the realtime 'asleep' state). Its game never goes back over another
   * save; a stopped save says so again, so the card offers only the stored save.
   */
  function windowSlept() {
    if (slept) return state;
    slept = true;
    if (SAVE_STOPPED.includes(state)) setState(state, { ...said, force: true });
    return state;
  }
  /** Another call heard the site's character_changed: stop writing now, as a refused write would. */
  function characterChanged() {
    if (characterGone) return state;
    characterGone = true;
    clear();
    takingOver = false;
    setState('elsewhere', { by: 'character', confirmedAt: current.confirmedAt, force: true });
    return state;
  }
  return {
    changed,
    flush,
    resume,
    takeover,
    retry,
    yieldTo,
    hold,
    outdated,
    characterChanged,
    windowSlept,
    /** #670: the window slept, so takeover() writes nothing. */
    get slept() { return slept; },
    /** The character every write names (0: none). */
    get character() { return playing; },
    /** The first write that holds everything set so far: the next one while a change waits, else the last begun (0: the loaded save). */
    mark: () => (dirty ? started + 1 : started),
    /** The newest write the site accepted (see mark). */
    get written() { return landed; },
    get state() { return state; },
    /** #906: 'ok', 'slow' or 'stuck' (SAVE_LAG_EVENT). */
    get lag() { return lag; },
    /** #906: writes given up because they never answered. */
    get timedOut() { return timedOut; },
    get version() { return current.version; },
    get nonce() { return current.nonce; },
    get dirty() { return dirty; },
    /** G1329: the takeover's answer asked for the stored save; this page writes nothing more. */
    get reloading() { return reloading; },
    get lastError() { return lastError; },
    get writer() { return writer; },
    /** The site's time of this page's last save that it confirmed (or of the boot read). */
    get confirmedAt() { return current.confirmedAt; },
  };
}

/** Announces a save state on the page: the groddle:save-state event and <html data-save-state>. */
function announceSaveState(scope, state, detail) {
  try {
    const root = scope?.document?.documentElement;
    if (root?.dataset) root.dataset.saveState = state;
    if (typeof scope?.dispatchEvent === 'function' && typeof scope.CustomEvent === 'function') {
      scope.dispatchEvent(new scope.CustomEvent('groddle:save-state', { detail: { state, ...detail } }));
    }
  } catch { /* no page */ }
}

/** #906: announces how far behind the save is: the save-lag event and <html data-save-lag>. */
function announceSaveLag(scope, lag, detail) {
  try {
    const root = scope?.document?.documentElement;
    if (root?.dataset) root.dataset.saveLag = lag;
    if (typeof scope?.dispatchEvent === 'function' && typeof scope.CustomEvent === 'function') {
      scope.dispatchEvent(new scope.CustomEvent(SAVE_LAG_EVENT, { detail: { lag, ...detail } }));
    }
  } catch { /* no page */ }
}

/** The event a ledger correction arrives as (js/features/ledger-feature.js applies it to the page). */
export const LEDGER_CORRECTED_EVENT = 'groddle:ledger-corrected';

/** Announces a ledger correction on the page. */
function announceLedger(scope, ledger) {
  try {
    if (typeof scope?.dispatchEvent === 'function' && typeof scope.CustomEvent === 'function') {
      scope.dispatchEvent(new scope.CustomEvent(LEDGER_CORRECTED_EVENT, { detail: ledger }));
    }
  } catch { /* no page */ }
}

/**
 * The multiplayer store: the whole save in memory from boot data
 * (window.GRODDLE_MP_BOOT, set by js/online-boot.js from groddle/v1/save),
 * written back through createSaveSync. With no boot data it refuses.
 * @param {{ boot?: object, scope?: object, fetch?: Function, timers?: object, now?: () => number, debounceMs?: number, maxWaitMs?: number, reload?: Function }} [opts]
 */
export function createMultiplayerSaveStore(opts = {}) {
  const scope = opts.scope ?? globalThis;
  const boot = 'boot' in opts ? opts.boot : scope?.GRODDLE_MP_BOOT;
  if (!boot || typeof boot !== 'object' || typeof boot.saveUrl !== 'string') return createRefusingMultiplayerStore();
  if (Number.isFinite(Number(boot.serverNow)) && Number(boot.serverNow) > 0) {
    const receivedAt = Number(boot.serverNowAt);
    syncServerClock(Number(boot.serverNow), Number.isFinite(receivedAt) ? { receivedAt } : {});
  }
  const entries = entriesOf(boot.entries);
  const bootVersion = Number.isInteger(boot.version) && boot.version >= 0 ? boot.version : null;
  // G1202 / #1633 (R97): the spot this tab saved last, when the save holds an older one at the
  // same server revision (js/save-claim.js newerSpot). A newer server revision always wins.
  const tabSpot = newerSpot({
    scope,
    player: boot.player?.id,
    location: entries.has('location') ? entries.get('location') : null,
    ...(bootVersion !== null ? { version: bootVersion } : {}),
  });
  if (tabSpot) entries.set('location', tabSpot);
  let spotLeft = Boolean(tabSpot);
  const writer = typeof boot.writer === 'string' && /^[A-Za-z0-9]{8,32}$/.test(boot.writer) ? boot.writer : newWriterId();
  // G737: every write names this page's build; the site keeps it with the save (SaveShape build).
  const build = cleanBuild('build' in opts ? opts.build : pageBuild(scope?.document));
  const timers = opts.timers || { setTimeout: globalThis.setTimeout.bind(globalThis), clearTimeout: globalThis.clearTimeout.bind(globalThis) };
  // #811 / #1360 (R95): the game builds its save when something changed, a little after (game.js
  // savePace), so before ANY write goes out (debounced flush, explicit flush, hidden, closed, or
  // another tab taking the character) it asks the game to set everything now (whenLeaving).
  const leaving = [];
  let settling = false;
  const settle = () => {
    if (settling) return;
    settling = true;
    try {
      for (const fn of leaving) {
        try { fn(); } catch { /* the store writes what it has */ }
      }
    } finally {
      settling = false;
    }
  };
  const sync = createSaveSync({
    url: boot.saveUrl,
    nonce: boot.nonce || '',
    nonceUrl: boot.nonceUrl || '',
    version: Number.isInteger(boot.version) ? boot.version : 0,
    writer,
    character: boot.player?.id,
    confirmedAt: typeof boot.updatedAt === 'string' ? boot.updatedAt : null,
    payload: () => ({ kind: MULTIPLAYER_SAVE_KIND, format: SAVE_FORMAT, ...(build ? { build } : {}), entries: Object.fromEntries(entries) }),
    beforeFlush: settle,
    requirePlayerState: true,
    fetch: opts.fetch ?? scope?.fetch?.bind(scope),
    timers,
    now: opts.now,
    debounceMs: opts.debounceMs,
    maxWaitMs: opts.maxWaitMs,
    ...(opts.writeTimeoutMs ? { writeTimeoutMs: opts.writeTimeoutMs } : {}),
    onState: (state, detail) => announceSaveState(scope, state, detail),
    onLag: (lag, detail) => announceSaveLag(scope, lag, detail),
    onLedger: (ledger) => announceLedger(scope, ledger),
    onFinal: (body) => leaveHandoff({ scope, player: boot.player?.id, body }),
    // #1633 (R97): keep the tab spot stamped with this page's confirmed server revision so a
    // spot moved while an earlier write was in flight is not mistaken for a pre-switch spot.
    onVersion: (version) => {
      if (spotLeft && entries.has('location')) {
        leaveSpot({ scope, player: boot.player?.id, location: entries.get('location'), version });
      }
    },
    // G1329: the kept game plus what the site added since: load it, as "Load the other save" does.
    onReload: () => {
      if (typeof opts.reload === 'function') opts.reload();
      else scope?.location?.reload?.();
    },
    onError: (ev) => {
      if (typeof opts.onError === 'function') opts.onError(ev);
      const shouldReport = opts.reportErrors === true || (opts.reportErrors !== false && !('fetch' in opts));
      if (!shouldReport) return;
      const errUrl = saveErrorsUrlFrom(boot.saveUrl);
      if (errUrl) {
        const buildId = typeof build === 'string' ? build : (typeof build?.id === 'string' ? build.id : '');
        reportSaveError({
          url: errUrl,
          nonce: boot.nonce || '',
          character: boot.player?.id,
          fetch: opts.fetch ?? scope?.fetch?.bind(scope),
          event: { ...ev, ...(buildId ? { build: buildId } : {}) },
        });
      }
    },
  });
  if (typeof scope?.addEventListener === 'function') {
    scope.addEventListener('pagehide', () => { sync.flush({ keepalive: true, unloading: true }); });
    scope.document?.addEventListener?.('visibilitychange', () => {
      if (scope.document.visibilityState === 'hidden') {
        sync.flush({ keepalive: true });
      } else if (scope.document.visibilityState === 'visible') {
        // #906: back in view: a write left hanging while hidden goes again now.
        sync.resume();
      }
    });
    scope.addEventListener('pageshow', () => { sync.resume(); });
    // The player's answer to a stopped save (js/online-boot.js): keep this window's game, or try again.
    scope.addEventListener(SAVE_CHOICE_EVENT, (e) => {
      if (e?.detail?.choice === 'keep') sync.takeover();
      else if (e?.detail?.choice === 'retry') sync.retry();
    });
    // Another call of this page (mail, an auction, the realtime ticket) heard that another character is signed in.
    scope.addEventListener(CHARACTER_CHANGED_EVENT, () => { sync.characterChanged(); });
  }
  // The save was loaded from a newer build than this page (an old copy of the page): it never writes.
  if (buildRefuses(boot.build, build)) sync.outdated();
  // G1202: the newer spot goes into the stored save too.
  if (tabSpot) sync.changed();
  // Another tab of this browser opening the same character asks this one to save and stand down first.
  const claims = listenForClaims({ scope, player: boot.player?.id, writer, onClaim: () => sync.yieldTo() });
  const check = (name) => {
    keyFor(name);
    return name;
  };
  return Object.freeze({
    kind: 'multiplayer',
    keyFor,
    ready: true,
    get(name) {
      check(name);
      return entries.has(name) ? entries.get(name) : null;
    },
    set(name, value) {
      check(name);
      const text = String(value);
      // G1202 / #1633 (R97): every spot saved is left in the tab too, stamped with the server
      // revision this page is on, however later writes fare (never during a takeover reload).
      if (name === 'location' && !sync.reloading) {
        if (leaveSpot({ scope, player: boot.player?.id, location: text, version: sync.version })) spotLeft = true;
      }
      if (entries.get(name) === text) return;
      entries.set(name, text);
      sync.changed();
    },
    remove(name) {
      check(name);
      if (!entries.has(name)) return;
      entries.delete(name);
      sync.changed();
    },
    /** Writes any pending change now; resolves to the save state. */
    flush: (o) => sync.flush(o),
    /** #906: the page is in view again: a write left hanging goes again now. */
    resume: () => sync.resume(),
    /** #906: 'ok', 'slow' or 'stuck' (SAVE_LAG_EVENT). */
    get lag() { return sync.lag; },
    /** The timers the store writes on (savedThrough's limit uses them too). */
    timers,
    /** #811: `fn` sets the game's newest save before this page's last writes (hidden, closed, a claim). */
    whenLeaving: (fn) => { if (typeof fn === 'function') leaving.push(fn); },
    /** The write that will hold everything set so far, and the newest the site accepted (savedThrough). */
    mark: () => sync.mark(),
    get written() { return sync.written; },
    /** Keeps this window's game over a copy saved elsewhere (state conflict or elsewhere). */
    takeover: () => sync.takeover(),
    /** Writes again after the site refused a write (state error). */
    retry: () => sync.retry(),
    /** #670: the window slept (realtime 'asleep'): it never keeps its own game over another save. */
    windowSlept: () => sync.windowSlept(),
    get slept() { return sync.slept; },
    /** Saves the last change, then stops writing: another window plays now. */
    yieldTo: (detail) => sync.yieldTo(detail),
    /** G737: never writes again from this page (game.js holdSaves). */
    hold: (reason) => sync.hold(reason),
    get state() { return sync.state; },
    get version() { return sync.version; },
    /** G1329: reloading the stored save after a takeover; nothing more is written. */
    get reloading() { return sync.reloading; },
    /** This page's name on the save (MultiplayerSave.php writer). */
    writer,
    /** Stops answering other tabs' claims (tests). */
    close: () => claims.close(),
    /** The save entries as they are in memory (QA and tests). */
    snapshot: () => Object.fromEntries(entries),
    player: boot.player || null,
  });
}

/** The save states savedThrough gives up on: stopped until the player acts, or offline (the write will retry by itself). */
const SAVED_THROUGH_STOPS = Object.freeze(['conflict', 'elsewhere', 'signed-out', 'error', 'offline']);

/**
 * #906 (R28): savedThrough never waits longer than this. Under the 20 s a street project waits
 * for the server's answer to a give (street-jobs-feature.js GIVE_WAIT_MS), so a give that could
 * not be saved says so first.
 */
export const SAVED_THROUGH_LIMIT_MS = 15_000;

/**
 * Writes the save now and resolves true once a write holding everything set
 * so far has landed (the site accepted it), false when the save stopped or
 * went offline first. Call it right after the change is set (engine.save()).
 * A busy save is fine: changes made after this one may keep the state on
 * "pending" for as long as the game plays, and only a write begun after the
 * change counts, so true means the change is in the stored save. That is what
 * an ack of a server's owed message needs (street-jobs-feature.js persist; the
 * server sends it again until the ack, so a crash before this never loses it).
 * A store without write counting (solo, or none loaded) waits for "saved" as
 * before; one that never writes resolves true.
 *
 * #906: it never waits longer than limitMs (SAVED_THROUGH_LIMIT_MS): then it resolves false, and
 * the caller says so in its own words (a garden, a trade, a street project give) or, for an ack, lets the server send
 * its message again. The writes go on retrying by themselves.
 */
export async function savedThrough(store, { tries = 6, limitMs = SAVED_THROUGH_LIMIT_MS, timers = store?.timers || globalThis } = {}) {
  if (typeof store?.flush !== 'function') return true;
  const work = savedThroughTries(store, tries);
  if (!(limitMs > 0) || typeof timers?.setTimeout !== 'function') return work;
  // #906: bounded. A write that never answers held every caller (a street project give, its acks) for good.
  let t = null;
  const limit = new Promise((resolve) => { t = unref(timers.setTimeout(() => resolve(false), limitMs)); });
  try {
    return await Promise.race([work, limit]);
  } finally {
    timers.clearTimeout(t);
  }
}

async function savedThroughTries(store, tries) {
  const counted = typeof store.mark === 'function' && Number.isInteger(store.written);
  const need = counted ? store.mark() : 0;
  const done = () => (counted ? store.written >= need : store.state === 'saved');
  for (let i = 0; i < tries; i += 1) {
    if (counted && done()) return true;
    let st;
    try {
      st = await store.flush();
    } catch {
      return false;
    }
    if (done()) return true;
    if (SAVED_THROUGH_STOPS.includes(store.state || st)) return false;
  }
  return done();
}

export function createSaveStore(mode = GAME_MODE, opts = {}) {
  return mode === MULTIPLAYER ? createMultiplayerSaveStore(opts) : createBrowserSaveStore(opts);
}

/**
 * The solo save in this browser as a backup body: every entry the browser
 * store holds, raw. Throws when there is no player state to back up.
 * @param {ReturnType<typeof createBrowserSaveStore>} [store]
 */
export function soloSaveSnapshot(store = createBrowserSaveStore()) {
  const entries = {};
  for (const name of SAVE_ENTRY_NAMES) {
    const value = store.get(name);
    if (typeof value === 'string') entries[name] = value;
  }
  if (!entries.playerState) throw new Error('There is no solo game in this browser to back up');
  return { kind: SOLO_SAVE_KIND, format: SAVE_FORMAT, entries };
}

/** When a save's player state says it was saved (player-save.js savedAt), or 0. */
export function savedAtOf(entries) {
  try {
    const at = Number(JSON.parse(entries?.playerState || 'null')?.savedAt);
    return Number.isFinite(at) && at > 0 ? at : 0;
  } catch {
    return 0;
  }
}

/**
 * Puts a solo backup back into this browser: every entry replaced, entries
 * the backup lacks removed. Only a solo save's shape restores. The page
 * should reload right after; until it does, freezeSoloSaves() keeps the
 * running game from writing its own state over the restored one.
 * @param {{ kind: string, format: number, entries: object }} data
 * @param {ReturnType<typeof createBrowserSaveStore>} [store]
 */
export function restoreSoloSave(data, store = createBrowserSaveStore()) {
  if (!data || data.kind !== SOLO_SAVE_KIND || data.format !== SAVE_FORMAT) throw new Error('Only a solo backup restores into a solo game');
  const entries = entriesOf(data.entries);
  if (!entries.has('playerState')) throw new Error('This backup has no player state');
  for (const name of SAVE_ENTRY_NAMES) {
    if (entries.has(name)) store.set(name, entries.get(name));
    else store.remove(name);
  }
  return Object.fromEntries(entries);
}

/** G737: where a solo save the game could not read is copied before the game starts fresh. */
export const UNREADABLE_SAVE_KEY = 'groddle_player_state_unreadable_v1';

/**
 * Copies a solo player state the game could not read beside it (UNREADABLE_SAVE_KEY), so it is
 * kept even if the player later starts over. A copy kept before is never replaced. The original
 * stays where it is too: the page holding it writes nothing (freezeSoloSaves).
 */
export function keepUnreadableSave(raw, storage = globalThis.localStorage) {
  if (typeof raw !== 'string' || raw === '' || !storage) return false;
  try {
    if (storage.getItem(UNREADABLE_SAVE_KEY) != null) return false;
    storage.setItem(UNREADABLE_SAVE_KEY, JSON.stringify({ keptAt: Date.now(), key: SAVE_KEYS.playerState, raw }));
    return true;
  } catch {
    return false;
  }
}

let soloFrozen = false;

/** Stops the page's solo store writing (a restore is about to reload the page). */
export function freezeSoloSaves() {
  soloFrozen = true;
}

/** Lets the solo store write again (a restore failed, so no reload is coming). */
export function thawSoloSaves() {
  soloFrozen = false;
}

/** The store for this page's mode. In solo, writes stop once freezeSoloSaves() is called. */
export const saveStore = GAME_MODE === MULTIPLAYER
  ? createSaveStore(GAME_MODE)
  : (() => {
    const browser = createBrowserSaveStore();
    return Object.freeze({
      ...browser,
      set(name, value) {
        if (soloFrozen) return;
        browser.set(name, value);
      },
      remove(name) {
        if (soloFrozen) return;
        browser.remove(name);
      },
    });
  })();
