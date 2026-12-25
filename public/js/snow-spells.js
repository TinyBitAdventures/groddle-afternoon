/**
 * SNOW IN SPELLS (ours, Austin 2026-12-12: "We should make the snow a bit more random. It shouldn't always be
 * on."): the Glitchmas snow (features/seasons-feature.js) comes and goes in spells instead of falling whenever
 * Glitchmas is on, from a few flurries to a fuller fall.
 *
 * Glitch had no snow to copy: GSJS and glitch-client have no weather, rain or snow code (see the weather preview), so the
 * Glitchmas snow was already ours, and always on; its spells are ours too.
 *
 * The schedule is the shared game clock's: time from the game epoch is cut into slots of SNOW_SLOT_MS (five game
 * hours, 50 real minutes), and each slot of each region rolls once from a seeded PRNG (js/seeded-roll.js
 * hashString and seededRandom, the weather preview's roll): whether it snows (SNOW_SPELL.chance), how long (one
 * to four game hours), when in the slot (never touching its ends, so two spells always have a gap) and how hard.
 * The region is the weather table's (js/weather-regions.js weatherRegionOf: the snowfields, the alpine peaks, Groddle...) or the hub
 * itself where the table has none, so it can snow in one region and not in the next. Every client computes the
 * same spell from the same clock and street: everyone on a street online sees the same weather at the same time,
 * and nothing is sent to the server.
 *
 * About 40 % of game time snows (0.8 of slots x 2.5 of 5 game hours). A spell fades in and out over SNOW_SPELL.fadeH
 * (a quarter of a game hour, two and a half real minutes): the level rises from 0 and falls back to 0, and the
 * view (seasons-feature.js) lets new flakes fall in from the top as it rises and lets the last ones fall out of
 * view as it falls, never popping. The level scales the depth bands' flake counts (snowDensity: from 0.3 of the
 * snow's base to 1.5 of it) and their fall speed (0.8 to 1.25).
 *
 * QA (solo only): `?snow=on` (the spell's level, or 0.6 between spells), `?snow=off`, `?snow=<0-1>` pins the level.
 *
 * Pure: numbers only.
 */

import { GAME_EPOCH_MS, GAME_HOUR_MS } from './game-day.js?v=fe327301';
import { hashString, seededRandom } from './seeded-roll.js?v=ed1273c2';
import { weatherRegionOf } from './weather-regions.js?v=79b2bdb3';

/** One roll per region per slot: five game hours. */
export const SNOW_SLOT_MS = 5 * GAME_HOUR_MS;

/**
 * The spells: `chance` a slot snows; a spell lasts `minH` to `maxH` game hours, starts at least `marginH` into
 * its slot and ends at least `marginH` before its end; it fades in and out over `fadeH`; its intensity is from
 * `light` to 1, light spells likelier (`skew`).
 */
export const SNOW_SPELL = Object.freeze({ chance: 0.8, minH: 1, maxH: 4, marginH: 0.25, fadeH: 0.25, light: 0.15, skew: 1.5 });

/** `?snow=on` between spells shows this level. */
export const SNOW_ON_LEVEL = 0.6;

/** PURE: the key a hub's spells are seeded by: its weather region, else the hub itself. */
export function snowRegionKey(hubId) {
  const region = weatherRegionOf(hubId);
  return region ? `region:${region}` : `hub:${String(hubId ?? '')}`;
}

/** PURE: which slot `now` falls in (counted from the game epoch). */
export function snowSlot(now = Date.now()) {
  return Math.floor((Number(now) - GAME_EPOCH_MS) / SNOW_SLOT_MS);
}

/** PURE: the spell of a region key's slot, { start, end, intensity } in ms, or null when that slot stays clear. */
export function snowSpellIn(key, slot, spell = SNOW_SPELL) {
  const rand = seededRandom(hashString(`snow:${key}:${slot}`));
  rand(); // the first draw of a fresh mulberry32 seed is the least mixed
  const snows = rand() < spell.chance;
  const lenH = spell.minH + rand() * (spell.maxH - spell.minH);
  const slotH = SNOW_SLOT_MS / GAME_HOUR_MS;
  const startH = spell.marginH + rand() * Math.max(0, slotH - 2 * spell.marginH - lenH);
  const intensity = spell.light + (1 - spell.light) * rand() ** spell.skew;
  if (!snows) return null;
  const slotStart = GAME_EPOCH_MS + slot * SNOW_SLOT_MS;
  const start = slotStart + startH * GAME_HOUR_MS;
  return { start, end: start + lenH * GAME_HOUR_MS, intensity: Math.round(intensity * 1000) / 1000 };
}

/** PURE: 0 to 1, how far into its fades a spell is at `now` (1 between them, 0 outside it). */
export function spellRamp(spell, now, fadeMs = SNOW_SPELL.fadeH * GAME_HOUR_MS) {
  if (!spell || now < spell.start || now >= spell.end) return 0;
  return Math.min(1, (now - spell.start) / fadeMs, (spell.end - now) / fadeMs);
}

/**
 * PURE: the snow over a hub at `now`: { key, slot, spell (or null), level (0 to 1: the spell's intensity through
 * its fades), until (ms: when the spell ends, or when the next slot begins between spells) }.
 */
export function snowSpellAt(hubId, now = Date.now()) {
  const key = snowRegionKey(hubId);
  const slot = snowSlot(now);
  const spell = snowSpellIn(key, slot);
  const ramp = spellRamp(spell, now);
  const level = ramp > 0 ? Math.round(spell.intensity * ramp * 1000) / 1000 : 0;
  const slotEnd = GAME_EPOCH_MS + (slot + 1) * SNOW_SLOT_MS;
  const until = spell && now < spell.end ? (now < spell.start ? spell.start : spell.end) : slotEnd;
  return { key, slot, spell, level, until };
}

/** PURE: the `?snow=` flag: 'on', 'off', a pinned level 0 to 1, or null (none, or unreadable). */
export function snowFlag(text) {
  const s = String(text ?? '').trim().toLowerCase();
  if (s === 'on') return 'on';
  if (s === 'off') return 'off';
  if (/^(0(\.\d+)?|1(\.0+)?|\.\d+)$/.test(s)) return Number(s);
  return null;
}

/** PURE: the level shown for a scheduled level and a flag (snowFlag): off 0, a number itself, on at least SNOW_ON_LEVEL. */
export function snowLevelWith(level, flag) {
  if (flag === 'off') return 0;
  if (typeof flag === 'number') return Math.min(1, Math.max(0, flag));
  if (flag === 'on') return level > 0 ? level : SNOW_ON_LEVEL;
  return level;
}

/** The flake counts' and fall speed's span: a level just over 0 is `few` of the base, 1 is `full`. */
export const SNOW_DENSITY = Object.freeze({ few: 0.3, full: 1.5, slow: 0.8, fast: 1.25 });

/** PURE: for a level 0 to 1, the share of the snow's base flakes (js/world-particles.js snowBandCounts) and the fall speed factor. */
export function snowDensity(level) {
  const l = Math.min(1, Math.max(0, Number(level) || 0));
  if (l <= 0) return { count: 0, speed: SNOW_DENSITY.slow };
  return { count: SNOW_DENSITY.few + (SNOW_DENSITY.full - SNOW_DENSITY.few) * l, speed: SNOW_DENSITY.slow + (SNOW_DENSITY.fast - SNOW_DENSITY.slow) * l };
}
