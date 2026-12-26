/**
 * The Music slider's scale (ours; asked for 2026-12-26). The street music plays at 0.26 of full scale
 * (game.js STREET_MUSIC_MIX), and the slider used to stop there, so nobody could turn it up. Now that
 * level is the middle of the slider (MUSIC_DEFAULT) and the right end is four times it (+12 dB, about
 * the recording as Glitch played it with its own slider full). Every kept level was moved once to the
 * place that sounds the same (js/audio-pref.js).
 *
 * The slider sets the music bus (js/audio-buses.js), so the street music, the Vine Radio, party spaces
 * and the music cues (meditation, the Rube, the quest rooms) move together, as they did.
 *
 * Nothing clips: a recording's true peak (js/music-gains-data.js MUSIC_PEAKS, measured by
 * tools/sound/build-music-gains.mjs) may reach MUSIC_PEAK_ROOM and no further, which leaves the other
 * half of full scale for the effects: the loudest one, at the usual loudest volume (0.7) through the
 * sound board's bus (0.7), peaks at 0.49. A loud recording therefore stops rising before a quiet one
 * does. A voice is never held under what it plays at MUSIC_DEFAULT.
 *
 * Pure: no storage, no Web Audio.
 */
import { MUSIC_PEAKS } from './music-gains-data.js?v=fba2a565';

/** The slider's place for the level the game always had: a new player's, and the old scale's 100. */
export const MUSIC_DEFAULT = 50;
/** The music bus at 100, times that level. */
export const MUSIC_TOP = 4;
/** The highest true peak the music may reach at the speakers (full scale is 1). */
export const MUSIC_PEAK_ROOM = 0.5;

/** 0..100, a whole number (`parts` 10: tenths, a moved music level's own); anything that is not a number is `fallback`. */
export function sliderLevel(v, fallback = 100, parts = 1) {
  const n = v === null || v === undefined || v === '' || typeof v === 'boolean' ? NaN : Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n * parts) / parts)) : fallback;
}

/** The music bus's gain at a slider level: a square, so the quiet end has room too. 1 at MUSIC_DEFAULT. */
export function musicBusGain(level) {
  return MUSIC_TOP * (sliderLevel(level, MUSIC_DEFAULT, 10) / 100) ** 2;
}

/** A level kept on the old scale (0..100, a straight line, 100 or nothing kept the game's own mix) on this one. */
export function musicLevelFromOld(old) {
  return sliderLevel(100 * Math.sqrt(sliderLevel(old, 100) / 100 / MUSIC_TOP), MUSIC_DEFAULT, 10);
}

/** A recording's true peak, 1 being full scale. One nobody measured counts as full scale. */
export function musicPeak(url) {
  const db = MUSIC_PEAKS[url];
  return Number.isFinite(db) ? 10 ** (db / 20) : 1;
}

/**
 * What a music voice's own gain is multiplied by with the bus at `bus`, so its peak keeps to
 * MUSIC_PEAK_ROOM. `peak`: what the voice peaks at with the bus at 1 (its gain times musicPeak).
 */
export function musicRoom(bus, peak) {
  if (!(bus > 1) || !(peak > 0)) return 1;
  return Math.min(1, Math.max(1, MUSIC_PEAK_ROOM / peak) / bus);
}
