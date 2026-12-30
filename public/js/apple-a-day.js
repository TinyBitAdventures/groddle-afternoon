/**
 * I1322 (Austin 2026-12-30, a player's idea; ours): Keeps the Doctor Away, a badge for starting Apple a Day 101 times.
 * Apple a Day is Glitch's (items/apple.js 252, catalog_buffs.js well_fed_energy: +5 energy after 30 seconds); none of its
 * 665 badges counted it. 101 is a number Glitch often asked for (Bonbon Vivant: ate 101 meals).
 *
 * What counts: the buff starting. An apple eaten while it still runs starts it over (as Glitch did) and counts nothing,
 * and a handful eaten in one go is one start (js/features/buff-triggers-feature.js onConsume). The count is the save's,
 * as every badge's, and an apple leaves the pack once, so none is counted twice. It starts at 0 on the release day.
 */
export const DOCTOR_AWAY = 'keeps_the_doctor_away';
export const DOCTOR_AWAY_COUNT = 101;
export const APPLE_A_DAY = 'well_fed_energy';
export const APPLE_A_DAY_STARTED = 'apple_a_day:started';

/** The badge (achievements.json's shape, added by tools/achievement-overrides.mjs DESIGNED_ACHIEVEMENTS). */
export const DOCTOR_AWAY_BADGES = Object.freeze({
  [DOCTOR_AWAY]: Object.freeze({
    classTsid: DOCTOR_AWAY,
    name: 'Keeps the Doctor Away',
    desc: `Started Apple a Day ${DOCTOR_AWAY_COUNT} times`,
    statusText: "One hundred and one times an apple has seen you right, and in all that time not one doctor has come near you. They must have heard. Wear this Keeps the Doctor Away badge where they can see it.",
    category: 'cooking',
    url: 'keeps-the-doctor-away',
    isSecret: false,
    conditions: Object.freeze([
      Object.freeze({ id: '1322', type: 'counter', group: 'apple_a_day', name: 'started', num: DOCTOR_AWAY_COUNT, desc: 'started' }),
    ]),
    // What the nearest new badge pays (js/bacon-saver.js), with Mab, the Giant of harvests.
    rewards: Object.freeze({ xp: 150, favor: Object.freeze({ giant: 'mab', points: 20 }) }),
    icons: Object.freeze({}),
  }),
});
