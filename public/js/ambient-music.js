/**
 * Hub-tuned ambient music — from GSJS main.js ambient_library + ambient_hub_map.
 *
 * Original flow:
 * 1. Login payload sends ambient_hub_map[hubId] → set name (e.g. "caverns")
 * 2. Client SoundMaster.changeAmbientSet starts the set at its first track; each
 *    track plays once and the next follows, round the set (SoundMaster.as 474-499,
 *    onSoundComplete 616-640): ambientPlaylist, for themes with order 'library'
 * 3. Optional per-street override: location.geometry.music_file → announce_music
 *    (location.js 481-482, loop_count 999): one recording, looped
 *
 * This module resolves theme + track list; the game streams them (game.js setAmbientForStreet).
 */

import { fetchRetry } from './load-retry.js?v=477aa7a7';
import { MUSIC_GAINS } from './music-gains-data.js?v=fba2a565';

/**
 * How much a street track is turned up (1: played as it is). Ours: the client played every file at the
 * slider's level, and the recordings themselves differ by up to 40 LU, so the quiet ones come up
 * towards the middle, never a loud one and never past full scale (tools/sound/build-music-gains.mjs).
 * The slider above its middle: js/music-scale.js musicRoom.
 */
export function musicTrackGain(url) {
  return MUSIC_GAINS[url] || 1;
}

/**
 * @typedef {{
 *   defaultTheme: string,
 *   themes: Record<string, { label: string, tracks: string[], gsjsKeys?: string[] }>,
 *   hubMap: Record<string, string>,
 *   hubNameHints?: Record<string, string>,
 * }} AmbientMusicConfig
 */

/** @type {AmbientMusicConfig|null} */
let config = null;

/**
 * @param {AmbientMusicConfig} data
 */
export function setAmbientMusicConfig(data) {
  config = data && typeof data === 'object' ? data : null;
  return config;
}

export function getAmbientMusicConfig() {
  return config;
}

/**
 * @param {string} [url]
 * @param {typeof fetch} [fetchImpl]
 */
export async function loadAmbientMusicConfig(
  url = 'assets/content/ambient-music.json',
  fetchImpl = globalThis.fetch && fetchRetry
) {
  if (!fetchImpl) return null;
  try {
    const res = await fetchImpl(url);
    if (!res.ok) return null;
    const data = await res.json();
    return setAmbientMusicConfig(data);
  } catch {
    return null;
  }
}

/** Theme id for streets whose music_file is NO_MUSIC. */
export const SILENT_THEME = 'silence';

/**
 * #661: a scene's musicFile for "no music_file of its own: the hub's default set". Glitch's POL hubs
 * (home streets and houses) had no ambient_hub_map row (main.js 456), so a home street whose
 * template carried no music_file played ambient_library.default (FOREST_AMBIENT1-4, main.js 332-336)
 * as a playlist. A named key, so the scene still names its music (#474: the last place's never
 * carries in) and a floor named like a hub ("Uralia") never picks that hub's music.
 */
export const HUB_DEFAULT_MUSIC = 'HUB_DEFAULT';

/**
 * #1188 (root R6, Austin 2026-12-11): the music a place names on arrival. Its own music_file
 * when it has one (NO_MUSIC included); else Glitch's default set, as a move into a hub with no
 * ambient_hub_map row played (NetController.as 1843-1850: changeAmbientSet('default')), never the
 * last place's. Every quest template sat in a quest hub with no row (61, 67, 79, 125, 132, 135;
 * quest-rooms/catalog.js ROOM_HUBS), the Bureaucratic Halls in hub 69 and the POL hubs had none.
 * @param {string|null|undefined} musicFile
 */
export function arrivalMusicFile(musicFile) {
  return String(musicFile || '').trim() || HUB_DEFAULT_MUSIC;
}

/**
 * Resolve ambient theme id for a hub.
 * @param {{ hubId?: string|number, hubName?: string, musicFile?: string|null }} street
 * @returns {string}
 */
export function resolveAmbientTheme(street = {}) {
  const cfg = config;
  const fallback = cfg?.defaultTheme || 'default';
  if (!cfg) return fallback;

  // geometry.music_file: NO_MUSIC keeps the street quiet (Piano Party plays
  // its own notes); a key with recovered stand-ins uses them; any other key's
  // library is lost, so the street keeps its hub's music.
  const musicKey = String(street.musicFile || '').trim();
  if (musicKey === 'NO_MUSIC') return SILENT_THEME;
  if (musicKey === HUB_DEFAULT_MUSIC) return fallback;
  // A lost key the remake keeps quiet rather than stand in for (#303: SUBWAY_CAR_HUM, under the train loop).
  if (musicKey && cfg.streetMusic?.[musicKey] === SILENT_THEME) return SILENT_THEME;
  if (musicKey && cfg.streetMusic?.[musicKey] && cfg.themes?.[cfg.streetMusic[musicKey]]) {
    return `street:${musicKey}`;
  }

  const hid = street.hubId != null ? String(street.hubId) : '';
  if (hid && cfg.hubMap && cfg.hubMap[hid]) {
    return cfg.hubMap[hid];
  }

  const name = street.hubName || '';
  if (name && cfg.hubNameHints) {
    for (const [hint, theme] of Object.entries(cfg.hubNameHints)) {
      if (name.toLowerCase().includes(hint.toLowerCase())) return theme;
    }
  }
  return fallback;
}

/**
 * Track URL list for a theme (existing files preferred by caller).
 * @param {string} themeId
 * @returns {string[]}
 */
export function tracksForTheme(themeId) {
  const cfg = config;
  if (!cfg?.themes) return [];
  if (themeId && themeId.startsWith('street:')) {
    // geometry.music_file keys map to a theme of recovered stand-ins
    // (streetMusic); unknown keys keep the default library.
    const mapped = cfg.streetMusic?.[themeId.slice(7)];
    return tracksForTheme(mapped && cfg.themes[mapped] ? mapped : cfg.defaultTheme || 'default');
  }
  const theme = cfg.themes[themeId] || cfg.themes[cfg.defaultTheme] || cfg.themes.default;
  return Array.isArray(theme?.tracks) ? theme.tracks.filter(Boolean) : [];
}

/**
 * Pick a track URL for the theme (stable by hub so re-enter same song, or random).
 * @param {string} themeId
 * @param {{ hubId?: string|number, random?: boolean, rng?: () => number }} [opts]
 */
export function pickAmbientTrack(themeId, opts = {}) {
  const tracks = tracksForTheme(themeId);
  if (!tracks.length) return null;
  if (opts.random) {
    const rng = opts.rng || Math.random;
    return tracks[Math.floor(rng() * tracks.length) % tracks.length];
  }
  // Stable pick from hub id so a hub keeps the same track within a session
  const seed = String(opts.hubId || themeId || '0');
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return tracks[h % tracks.length];
}

/**
 * Human label for UI/toast.
 * @param {string} themeId
 */
export function themeLabel(themeId) {
  const t = themeEntry(themeId);
  return t?.label || themeId || 'default';
}

/** A theme's entry; a street: theme is the theme its music_file maps to. */
function themeEntry(themeId) {
  const cfg = config;
  if (!cfg?.themes || !themeId) return null;
  if (themeId.startsWith('street:')) return cfg.themes[cfg.streetMusic?.[themeId.slice(7)]] || null;
  return cfg.themes[themeId] || null;
}

/**
 * Glitch shuffled each track set once per session: SoundMaster.as `set ambient_library` (509-515)
 * runs SortTools.shuffleArray over every set as the library arrives, and nothing shuffles it
 * again. shuffleArray takes a random track out of the set until none is left; this is that.
 * @template T
 * @param {T[]} list
 * @param {() => number} rng
 * @returns {T[]}
 */
export function shuffleTracks(list, rng = Math.random) {
  const left = list.slice();
  const out = [];
  while (left.length) out.push(left.splice(Math.min(left.length - 1, Math.floor(rng() * left.length)), 1)[0]);
  return out;
}

/** This session's order of each library set (theme id: shuffled tracks), made on first play. */
const sessionOrder = new Map();
let shuffleRng = Math.random;

/**
 * Sets the random source for the session's shuffles and forgets the orders made so far (tests,
 * and `&musicshuffle=off` in the game, which passes () => 0: every set in its library order).
 * @param {(() => number) | null} [rng] null or nothing: Math.random again
 */
export function setAmbientShuffle(rng) {
  shuffleRng = typeof rng === 'function' ? rng : Math.random;
  sessionOrder.clear();
}

/**
 * What the street music plays for a theme: an original library (order 'library')
 * is a playlist from the first track of this session's shuffled order, each once, then the
 * next (SoundMaster.as: the sets are shuffled once a session, 509-515; changeAmbientSet 491
 * resets ambient_track_index to 0; onSoundComplete 627-639 plays the next and wraps). A
 * player's 2012 footage (OT-ogX7zIEo) hears Firebog's set as 1, 6, 3, 2, 4, 5, 7, then 1
 * again. A street's music_file and every stand-in theme loop one track (announce_music
 * loop_count 999; the stand-ins pick theirs by hub).
 * @param {string} themeId
 * @param {{ hubId?: string|number }} [opts]
 * @returns {{ tracks: string[], start: number, loop: boolean }}
 */
export function ambientPlaylist(themeId, opts = {}) {
  const tracks = tracksForTheme(themeId);
  if (!tracks.length) return { tracks: [], start: 0, loop: true };
  const library = !String(themeId).startsWith('street:') && themeEntry(themeId)?.order === 'library';
  if (library && tracks.length > 1) {
    const key = `${themeId}\n${tracks.join('\n')}`;
    if (!sessionOrder.has(key)) sessionOrder.set(key, shuffleTracks(tracks, shuffleRng));
    return { tracks: sessionOrder.get(key).slice(), start: 0, loop: false };
  }
  const pick = pickAmbientTrack(themeId, { hubId: opts.hubId });
  return { tracks: [pick], start: 0, loop: true };
}

/**
 * All unique track URLs referenced by config (for preloading).
 * @returns {string[]}
 */
export function allAmbientTrackUrls() {
  const cfg = config;
  if (!cfg?.themes) return [];
  const set = new Set();
  for (const t of Object.values(cfg.themes)) {
    for (const u of t.tracks || []) set.add(u);
  }
  return [...set];
}
