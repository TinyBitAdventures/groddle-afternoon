/**
 * THE NEXT STREET TRACK, READY BEFORE IT IS NEEDED (#1011, compostghost on a phone: a silent gap
 * between two street music tracks).
 *
 * A hub's library plays its tracks one after another (game.js setAmbientForStreet, SoundMaster.as
 * onSoundComplete 612-640). The next track's <audio> element was made when the one before ended, so
 * its file was fetched from nothing and the music stopped until enough of it arrived. The Flash
 * client kept every track it had loaded (SoundMaster.as `loaded`, 632-637: a loaded track plays at
 * once, a new one is added and played as it loads).
 *
 * Here the next track's element is made and loads about LEAD seconds before the current one ends,
 * so the switch is gapless or near it; an element that played to its end is kept for a later round
 * of the library (a few, never on a phone: one prepared element at most there). Nothing is made
 * while the music may not play (muted, Music 0, other apps' music, a hidden page): game.js asks
 * only then, and drops what is held when the music goes off.
 *
 * `make(url)` -> { url, el, node, gain } (the element loading, silent) or null; `drop(item)` lets
 * one go. Pure apart from those two.
 */

/** The next track starts loading this many seconds before the current one ends. */
export const MUSIC_NEXT_LEAD_SEC = 20;

/** Played elements kept for a later round of the library (desktop; 0 on a phone). */
export const MUSIC_KEEP_MAX = 4;

/** PURE: is it time to ready the next track? (`duration` unknown or a stream: no.) */
export function musicNextDue({ duration, time, lead = MUSIC_NEXT_LEAD_SEC }) {
  const d = Number(duration);
  const t = Number(time) || 0;
  if (!(d > 0) || !Number.isFinite(d)) return false;
  return d - t <= lead;
}

/** PURE: the track a playlist plays after its current one ({ tracks, index, loop }), or ''. */
export function nextTrackUrl(list) {
  if (!list || list.loop || !list.tracks?.length) return '';
  return list.tracks[(Number(list.index) + 1) % list.tracks.length] || '';
}

export function createMusicNext({ make, drop, keep = MUSIC_KEEP_MAX, lead = MUSIC_NEXT_LEAD_SEC } = {}) {
  let prepared = null;
  const pool = new Map();
  const letGo = (item) => {
    try { drop?.(item); } catch { /* gone */ }
  };
  const api = {
    lead,
    keepMax: Math.max(0, keep | 0),
    /** Make `url`'s element now (it loads). False when it is held already, or cannot be made. */
    prepare(url) {
      if (!url || prepared?.url === url || pool.has(url)) return false;
      if (prepared) letGo(prepared);
      prepared = null;
      const item = make?.(url) || null;
      if (!item) return false;
      prepared = item;
      return true;
    },
    /** The current track's time: the next one readied once it is due (`allowed`: the music may play). */
    tick({ list, duration, time, allowed = true }) {
      if (!allowed || !musicNextDue({ duration, time, lead })) return false;
      return api.prepare(nextTrackUrl(list));
    },
    /** `url`'s element if one is ready (taken out), else null. A prepared one for another track goes. */
    take(url) {
      if (prepared?.url === url) {
        const item = prepared;
        prepared = null;
        return item;
      }
      if (prepared) letGo(prepared);
      prepared = null;
      if (pool.has(url)) {
        const item = pool.get(url);
        pool.delete(url);
        return item;
      }
      return null;
    },
    /** A track that played to its end: kept for a later round (the oldest goes past keepMax), or let go. */
    keep(item) {
      if (!item) return false;
      if (api.keepMax <= 0) {
        letGo(item);
        return false;
      }
      if (pool.has(item.url) && pool.get(item.url) !== item) letGo(pool.get(item.url));
      pool.delete(item.url);
      pool.set(item.url, item);
      while (pool.size > api.keepMax) {
        const [url, old] = pool.entries().next().value;
        pool.delete(url);
        letGo(old);
      }
      return true;
    },
    /** The music went off (or the page let go of it): every held element goes. */
    clear() {
      if (prepared) letGo(prepared);
      prepared = null;
      for (const item of pool.values()) letGo(item);
      pool.clear();
    },
    /** QA: { prepared: url | null, kept: [urls] }. */
    state() {
      return { prepared: prepared?.url || null, kept: [...pool.keys()] };
    },
  };
  return api;
}
