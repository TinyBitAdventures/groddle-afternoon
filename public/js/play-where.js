/**
 * "Play where I am" (player idea I375, a player's report #1037; Austin 2026-12-06). Ours: Glitch had
 * no radio a player could own (js/vine-radio.js). A third music choice on each radio, the Vine Radio
 * on the home street and both House Radios: visitors on the owner's home hear the music the owner is
 * hearing now, wherever the owner is, at the same point in the track.
 *
 * - The switch: the radio's pick WHERE_PICK, saved with the radio like its other choices (cult.radio,
 *   decor.houseRadio, homes.apartment.houseRadio). Off by default.
 * - The owner's game (multiplayer only), while any radio is on it: sends the realtime server the track
 *   playing and how far into it (createWhereSender), again when the music changes or drifts, "" when it
 *   goes quiet, when the owner is at home (they hear their own music; no loop) or when no radio is on
 *   it. Never a street, region or tsid (ownerPayload: only track and pos).
 * - The server (groddle-afternoon-server listen.go) holds it while the owner is connected and tells the
 *   visitors on the owner's home street, house and apartment, with the start on its own clock.
 * - A visitor's radio on it plays that track from that point (wherePlaylist), crossfading as the
 *   owner's music changes. It falls back to the radio's normal music: the Vine Radio to the street's
 *   own, a House Radio to "Same as my street radio", when the owner is offline or hidden, quiet, or at
 *   home. "Hear street music instead" still wins.
 * - Display (Austin): never the region. The radio reads "Playing where <owner> is" and no track title
 *   is shown at all: the libraries' and tracks' names name regions (assets/content/ambient-music.json:
 *   "Uralia library", AMBIENT_URALIA1.mp3).
 *
 * Pure: no Pixi, no DOM.
 */

export const WHERE_PICK = 'where';

/** Every word it shows (plain, short, no em dashes). */
export const WHERE_TEXT = Object.freeze({
  name: 'Play where I am',
  line: "Visitors hear the music you're hearing, wherever you are. Your location isn't shown.",
  label: (owner) => `Playing where ${owner || 'its owner'} is`,
  ownerSub: 'Play where I am: visitors hear your music',
  chosenLine: "Your radio plays where you are for your visitors. Your location isn't shown.",
  visitLine: (ownerPossessive, owner) => `${ownerPossessive} radio is playing where ${owner} is.`,
});

/** How often the owner's game looks, the least gap between two sends, and the drift that resends. */
export const WHERE_LOOK_MS = 1000;
export const WHERE_MIN_GAP_MS = 1500;
export const WHERE_DRIFT_MS = 3000;

/** A track id: a sound file the game ships (as the server's listenTrack), or ''. */
export function listenTrackId(url) {
  const s = String(url || '').split('?')[0];
  if (!/^assets\/audio\/[A-Za-z0-9_][A-Za-z0-9_./-]{0,150}\.mp3$/.test(s) || s.includes('..') || s.includes('//')) return '';
  return s;
}

/**
 * What the owner's game says it is playing (a track id, or '' for nothing to follow). `where` any
 * radio of theirs is on Play where I am (homes-feature homeRadioWhereOn), `atHome` they stand in one
 * of their own places (street, house, Tower, apartment), `now` game.js streetMusicNow().
 */
export function ownerListenTrack({ where = false, atHome = false, now = null } = {}) {
  if (!where || atHome || !now) return '';
  if (now.theme === 'silence') return '';
  return listenTrackId(now.url);
}

/** The listen_set payload: the track and pos (ms into it), nothing else; '' alone to go quiet. */
export function ownerPayload(track, posMs = 0) {
  const t = listenTrackId(track);
  if (!t) return { track: '' };
  return { track: t, pos: Math.max(0, Math.round(Number(posMs) || 0)) };
}

/**
 * The owner's sender: update(track, posMs, at) gives a payload to send now, or null. Sends on a new
 * track, on '' after a track, and when the position drifts WHERE_DRIFT_MS from where it should be
 * (a seek, a page that slept); never two within WHERE_MIN_GAP_MS (the next look sends the latest).
 * posMs null (the music muted: no element plays) counts on from the last send. reset() for a new
 * socket: the next look sends again.
 */
export function createWhereSender() {
  let last = { track: '', pos: 0, at: 0 };
  let sentAt = -Infinity;
  return {
    update(track, posMs, at) {
      const t = listenTrackId(track);
      const same = last && last.track === t;
      const expected = same && t ? last.pos + (at - last.at) : 0;
      const pos = posMs == null || !Number.isFinite(Number(posMs)) ? expected : Number(posMs);
      if (same && (!t || Math.abs(pos - expected) < WHERE_DRIFT_MS)) return null;
      if (at - sentAt < WHERE_MIN_GAP_MS) return null;
      sentAt = at;
      last = { track: t, pos, at };
      return ownerPayload(t, pos);
    },
    reset() {
      last = null;
      sentAt = -Infinity;
    },
    get last() {
      return last ? last.track : '';
    },
  };
}

/** A listen_now message as kept: { owner, track, at, now, recvAt }, or null for "" or a bad one. */
export function readListenNow(msg, recvAt) {
  const owner = Number(msg?.owner);
  const track = listenTrackId(msg?.track);
  const at = Number(msg?.at);
  const now = Number(msg?.now);
  if (!(owner > 0) || !track || !Number.isFinite(at) || !Number.isFinite(now)) return null;
  return { owner: String(owner), track, at, now, recvAt: Number(recvAt) || 0 };
}

/** Seconds into the track a visitor starts at: the server's (now - at), plus the time since it came. */
export function listenOffsetSec(heard, clientNow) {
  if (!heard) return 0;
  const ms = heard.now - heard.at + Math.max(0, (Number(clientNow) || 0) - heard.recvAt);
  return Math.max(0, ms) / 1000;
}

/**
 * The tracks a visitor will play: every file the game's music data names (the region libraries, the
 * themes, the downloads page) and the musicblocks (`extra`). A track not in it is never played.
 */
export function knownListenTracks(config, extra = []) {
  const out = new Set();
  for (const t of Object.values(config?.themes || {})) for (const u of t?.tracks || []) if (listenTrackId(u)) out.add(listenTrackId(u));
  for (const d of config?.downloads || []) if (d?.file) out.add(`assets/audio/ambient/${d.file}`);
  for (const u of extra) if (listenTrackId(u)) out.add(listenTrackId(u));
  return out;
}

/**
 * A visitor's playlist for a radio on Play where I am: the owner's track from where it is now, looped
 * (the owner's next track comes as a change), or null (fall back to the radio's normal music). `heard`
 * readListenNow's record for this owner (none: offline, hidden, quiet or at home), `owner` their name.
 */
export function wherePlaylist({ heard = null, owner = '', known = null, clientNow = 0 } = {}) {
  if (!heard || !heard.track) return null;
  if (known && !known.has(heard.track)) return null;
  return {
    key: `where:${heard.track}`,
    label: WHERE_TEXT.label(owner),
    tracks: [heard.track],
    loop: true,
    gapSec: 0,
    seek: listenOffsetSec(heard, clientNow),
    where: true,
  };
}
