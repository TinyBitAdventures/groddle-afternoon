/**
 * I363: new adverts in the subway car (pure; features/subway-feature.js prepareStreet hangs them).
 *
 * Glitch's car had five wide adverts and never changed them (subway1.swf subway_ad_1..5, js/subway.js carArt).
 * They all stay. The row is seven panels long, so its end repeats the first two: the last panel (a second "Got
 * crabs?") now holds one of ours for something in the game a newer player may have walked past, and in a holiday
 * the one before it holds the holiday's own. So at most two panels of the row are ours, and the holiday's goes
 * back to Glitch's when the holiday does.
 *
 * Ours: the eight pictures (tools/subway-adverts/build.mjs: Tiny Speck's frame and art, our layouts and jokes),
 * the two slots and the turn. Everybody in a car sees the same two: both go by the date on Ur's clock and the
 * holiday calendar (js/seasons.js), never by chance or by the player.
 *
 * To add one when something big ships: draw it in build.mjs, add its row here.
 */

import { activeSeasons, urDate } from './seasons.js?v=f56d18d5';
import { SUBWAY_ART_BASE } from './subway.js?v=a5efa28d';

const advert = (id, words, extra = {}) => Object.freeze({ id, file: `subway_ad_${id}@4x.webp`, w: 290, h: 81, words, ...extra });

/** For things already in the game, one a day in turn. `words`: what the picture says. */
export const FEATURE_ADVERTS = Object.freeze([
  advert('treehouses', 'TREEHOUSES. Ground floors are over.'),
  advert('cubimals', 'CUBIMAL RACING. Up to ten seconds of action!'),
  advert('lotion', 'Is your butterfly tense? Rub first. Milk later.'),
]);

/** For the holiday calendar: one for every dated event, by its season id. */
export const HOLIDAY_ADVERTS = Object.freeze({
  zilloween: advert('zilloween', 'PUMPKINS. Now with faces!'),
  glitchmas: advert('glitchmas', "GLITCHMAS. Trees don't light themselves."),
  pi_day: advert('pi', 'One day only. Fresh PI. Goes on forever.'),
  pot_luck_day: advert('potluck', '100% TURKEY* *chicken'),
  new_ur: advert('newur', 'Introducing the all new... UR. Same as the old one, only later.'),
});

/** The holiday to advertise: the one that leads the calendar, but Happy New Ur takes over from Glitchmas until the year has turned. */
export function advertSeason(now, opts = {}) {
  const { ids, primary, via } = activeSeasons(now, opts);
  if (via === 'calendar' && ids.includes('new_ur')) return urDate(now).m === 12 ? 'new_ur' : ids.find((id) => id !== 'new_ur') || null;
  return primary;
}

/** The two for a time: { feature, holiday } (holiday null outside the calendar). */
export function advertsFor(now, opts = {}) {
  const { y, m, d } = urDate(now);
  const day = Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
  return { feature: FEATURE_ADVERTS[day % FEATURE_ADVERTS.length], holiday: HOLIDAY_ADVERTS[advertSeason(now, opts)] || null };
}

/** The row's wide panels (carDecos `subway_subway_ad_<1-5>_<n>`), left to right. */
const PANEL = /^subway_subway_ad_[1-5]_\d+$/;
const panels = (street) => (street?.layers || []).flatMap((l) => l.decos || []).filter((d) => PANEL.test(d?.id || '')).sort((a, b) => a.x - b.x);

/** What Glitch hung there, kept so a street used again goes back to it. */
const originals = new WeakMap();

function hang(deco, ad) {
  if (!originals.has(deco)) originals.set(deco, { sprite: deco.sprite, src: deco.src, w: deco.w, h: deco.h });
  Object.assign(deco, ad ? { sprite: `subway_ad_${ad.id}`, src: SUBWAY_ART_BASE + ad.file, w: ad.w, h: ad.h } : originals.get(deco));
}

/** Hang the day's two in the car's street data (in place). Returns the ids hung; [] when the row is not as expected. */
export function hangAdverts(street, now, opts = {}) {
  const row = panels(street);
  if (row.length < 7) return [];
  const { feature, holiday } = advertsFor(now, opts);
  hang(row[row.length - 1], feature);
  hang(row[row.length - 2], holiday);
  return [holiday?.id, feature.id].filter(Boolean);
}
