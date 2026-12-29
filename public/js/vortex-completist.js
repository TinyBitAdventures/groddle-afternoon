/**
 * I815 (Austin 2026-12-29, ours): the Vortex of Random Completist. Glitch had a Completist for fifty regions and none
 * for the Vortex (hub 143, opened in its last weeks; no achievements/*_completist.js counts number_143).
 * It works as every other region's does: js/exploration.js counts the 22 streets of the hub's list the game can load
 * (the 23rd, GA9Q52R0V4F3VQ9, is Tiny Speck's unnamed "main street for hub 143", inc_data_maps_prod.js 17858, and no
 * place to visit), streets already seen are counted on load (topUpCompletists), and a street that ever closes for good
 * (exploration.js NO_WAY_IN) leaves the list without making the badge impossible.
 * The pay is the one most regions of about twenty streets give (Balzare, Cauda, Fenneq, Nottis: 150 xp and 20 favor
 * with Lem, times a quarter of your level past level 4).
 */
export const VORTEX_HUB = '143';
export const VORTEX_COMPLETIST = 'vortex_completist';

/** The badge (achievements.json's shape, added by tools/achievement-overrides.mjs DESIGNED_ACHIEVEMENTS). */
export const VORTEX_BADGES = Object.freeze({
  [VORTEX_COMPLETIST]: Object.freeze({
    classTsid: VORTEX_COMPLETIST,
    name: 'Vortex of Random Completist',
    desc: 'Visited every location in the Vortex of Random',
    statusText: "Kitchens for Giants, apartments inside a tree, a jail, a cemetery and a piano or two. You let the Vortex spit you out in every last corner of it, in no particular order, because it hasn't got one. That makes you a Vortex of Random Completist. Well wandered!",
    category: 'exploring',
    url: 'vortex-completist',
    isSecret: false,
    conditions: Object.freeze([
      Object.freeze({ id: '815', type: 'counter', group: 'streets_visited_in_hub', name: `number_${VORTEX_HUB}`, num: 22, desc: `number_${VORTEX_HUB}` }),
    ]),
    rewards: Object.freeze({ xp: 150, favor: Object.freeze({ giant: 'lem', points: 20 }) }),
    icons: Object.freeze({}),
  }),
});
