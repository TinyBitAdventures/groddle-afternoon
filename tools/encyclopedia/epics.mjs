/**
 * The Epics (I1359, Austin 2026-12-31): a page for each series of Feats Tiny Speck ran by name, and the world
 * goals and results of every Feat, for the Feat pages (tools/encyclopedia/feats.mjs, which registers both).
 *
 * Sources (read only):
 *  - public/js/solo-feats.js SOLO_FEATS epic_id (GSJS inc_data_feats_prod.js): which Feats an Epic held. The
 *    data numbers the two Epics 2 and 4 and names neither.
 *  - Blog 2012-10-12 "The Epic of Feats": what an Epic is, its name, a make-up Feat for a missed goal.
 *  - Blog 2012-10-18 "The First Epic Ends with a Blarngft!" and 2012-11-01 "The Abstrixian Releases": what
 *    each Epic opened. Change log 2012-10-29: "… And Ask Nothing in Return" was the second one's last Feat.
 *  - The Glitchen wiki's Feat page (research/community/raw/glitchen/wikitext-main.json): the goals and the
 *    results, and what the first Epic's Feats were about. The legends themselves are not quoted (Austin's
 *    call: tell the story in new words).
 */
import { REWARD_ITEM } from '../../public/js/solo-feats.js?v=1c57d8b9';
import { esc, fmt } from './parts.mjs';

export const EPICS_GROUP = 'Epics';
/** A drawing in SVG is sharp at any size, so it is given a size to be drawn at (data.mjs picture reads bitmaps only). */
const svg = (src, w, h) => ({ src, w, h, hi: null, caption: '' });
const FEAT_BADGE = svg('assets/sprites/feat_badge_small.svg', 90, 75);

/** By the number the Feats' data gives each Epic. */
export const EPICS = Object.freeze({
  2: {
    id: 'epic_penyahtewan_assembly',
    name: 'The Penyahtewan Assembly',
    lead: 'The Giants’ minds had drifted apart, and the world they imagined afterwards was a different one. Glitchen came from everywhere to see how it worked now.',
    story: [
      'Now and then something disturbs the eleven Giants, and their minds drift apart. When they come together again, the world they imagine is not quite the one from before. The Penyahtewan Assembly met just after that had happened, when Glitchen from every part of Ur gathered to meet each other and find out what had changed.',
      'Its Feats follow the gathering from start to end. Hispikulus could not sit still and ran off to see every street. The rest remembered the ones the Giants had forgotten, then called their friends to the feast. Sparkla thanked the Giants with rock she had mined herself. They closed with contests, and walked home agreeing that it was all a bit absurd, and that they liked it.',
    ],
    after: 'One goal was missed. The Call to Feast asked for 10,243 invitations and got 3,058, so a make-up Feat was added, The Incantations of Absurdity. It ran last and passed its highest goal at the final minute.',
    opened: ['places:ormonos', 'places:jal', 'places:lida', 'quests:join_club', 'quests:puzzle_level_color_blockage', 'item:play_cube'],
    openedWords: 'Finishing it opened three regions, two quests and the Play Cube, and put a set of Giant outfits in the Wardrobe.',
    remake: 'Three of its six Feats run in the remake, so it can’t be finished yet.',
    status: 'partial',
  },
  4: {
    id: 'epic_abstrixian_aside',
    name: 'An Abstrixian Aside',
    lead: 'Abstrixia was kind for its own sake: a greeting for everyone, a present for every new home, and a hand for every plant and animal.',
    story: [
      'Abstrixia was a Glitchen who liked being kind and wanted nothing for it. She was so glad to greet people that every hello she gave took a shape of its own, which is where hi signs come from. She called on anyone new and left a little present. Where she walked she watered the trees and petted the animals, and she never harvested one of them.',
      'The Epic was a short one, held over a few days, and it asked everyone to do as she did.',
    ],
    after: 'All three goals were met. Players later listed The Lucky Streak with this Epic, but Tiny Speck called “… And Ask Nothing in Return” its last Feat, and the game’s data agrees.',
    opened: ['places:vantalu', 'places:nottis', 'quests:an_autumn_day', 'quests:btc_room_3', 'people:bag_butler'],
    openedWords: 'Finishing it opened the road north through Vantalu to icy Nottis, and two quests. Butlers had learned to send hi signs along the way, when A Fine How-Do-You-Do passed its bonus goal.',
    remake: 'All three of its Feats take their turn in multiplayer, so it can be finished there. On your own you can do two of them, because The Good Neighbor needs a neighbour.',
    status: 'multiplayer',
  },
});

/** Why there are only two: the same on both pages. */
const UNKNOWN = [
  'These are the only two Epics known. The game’s data numbers them 2 and 4, and its badges ask for 1, 3, 7 and 13 Epics, so many more must have been planned. No names or Feats for others have been found, and no sign of an Epic for one Giant.',
  'Players used the name The End Is Neigh for the last three Feats of 2012: Tottly’s Toys, Heebo’s Happy Accident and The First Glimmer of the Giants’ Awakening. The game’s data puts those in no Epic.',
];

/**
 * Each Feat's world goals in 2012 and what the players reached, in the units they were counted in: `goals` is
 * [minimum, bonus, supermegabonus], or the one goal of the first two Feats, or the minimum alone where the
 * others are not known.
 */
export const FEAT_RESULTS = Object.freeze({
  meditation_of_groddlocritus: { goals: [11113], reached: 24971, unit: 'minutes of meditation', did: 'Meditating' },
  mihceal_conch: { goals: [27179], reached: 45753, unit: 'plays of the Conch', did: 'Playing the Conch for others' },
  qurazy_quoin_collecting: { goals: [13331, 131311, 503131], reached: 138704, unit: 'qurazy quoins', did: 'Collecting qurazy quoins', pic: svg('assets/sprites/loading/qurazy_quoin.svg', 75, 72) },
  graves_celebrating_mourning: { goals: [9109, 23003, 54319], reached: 54785, unit: 'graves', did: 'Mourning and celebrating at graves', pic: 'assets/sprites/icons/graveside_marker.webp' },
  inviting_friends: { goals: [10243], reached: 3058, unit: 'invitations', did: 'Inviting friends', othersLost: true },
  donate_sparkly: { goals: [1234577, 11111117, 33333331], reached: 9434634, unit: 'chunks of Sparkly', did: 'Donating Sparkly', pic: 'assets/sprites/icons/sparkly.webp' },
  reminscequests: { goals: [17191, 33301, 57751], reached: 49672, unit: 'quests', did: 'Completing quests' },
  makeup_feat_1: { goals: [10007, 49999, 333331], reached: 335934, unit: 'incantation points', did: 'Saying three lines in turn' },
  hi_signs_1: { goals: [31121, 109001, 303307], reached: 173731, unit: 'hi signs', did: 'Sending hi signs' },
  visiting_stones: { goals: [24203, 177787, 666667], reached: 528368, unit: 'visiting points', did: 'Visiting and leaving gifts' },
  pet_only: { goals: [37337, 373371, 3173371], reached: 2154100, unit: 'kindnesses', did: 'Petting and watering' },
  streaking: { goals: [25523, 123323, 277787], reached: 348781, unit: 'streets', did: 'Streaking' },
  tottlys_toys: { goals: [55579, 255253, 775531], reached: 1002361, unit: 'playful moments', did: 'Playing with toys' },
  animal_love: { goals: [7577, 73999, 1333101], reached: 1362968, unit: 'animal interactions', did: 'Tending animals' },
  makeup_feat_redux: { goals: [8783, 37781, 169769], reached: 170613, unit: 'incantation points', did: 'Saying three lines in turn' },
});

/** PURE: how far the players got, as words: "past the bonus goal of 131,311". */
export function howFar({ goals, reached }) {
  const met = goals.filter((g) => reached >= g).length;
  if (!met) return `short of the ${goals.length > 1 ? 'minimum ' : ''}goal of ${fmt(goals[0])}`;
  return `past the ${goals.length > 1 ? ['minimum', 'bonus', 'supermegabonus'][met - 1] : ''}${goals.length > 1 ? ' ' : ''}goal of ${fmt(goals[met - 1])}`;
}

/** The world goals and the result of a Feat, for its own page. `ours`: the remake runs it, with goals of its own. */
export function resultHtml(id, ours) {
  const r = FEAT_RESULTS[id];
  if (!r) return '';
  const goals = r.goals.length > 1
    ? `The minimum goal was ${fmt(r.goals[0])} ${r.unit}, the bonus goal ${fmt(r.goals[1])} and the supermegabonus goal ${fmt(r.goals[2])}.`
    : `The ${r.othersLost ? 'minimum ' : ''}goal was ${fmt(r.goals[0])} ${r.unit}.${r.othersLost ? ' The other two are not known.' : ''}`;
  return `<p>${esc(`${goals} Together the players reached ${fmt(r.reached)}${r.reached < r.goals[0] ? ', so it failed' : ''}.`)}</p>
        <p class="cat-source">${esc(`The goals and the result come from the players’ wiki.${ours ? ' The remake sets its own, smaller goals.' : ''}`)}</p>`;
}

/** The two Epics as entries of the Feats section; `epics` is Epic number -> its Feats' ids, in order. */
export function addEpics({ addEntry, epics, refTo }) {
  for (const [num, epic] of Object.entries(EPICS)) {
    const feats = epics[num] || [];
    const e = addEntry('feats', epic.id, {
      name: epic.name, status: epic.status, register: '', group: EPICS_GROUP, icon: FEAT_BADGE,
      desc: epic.lead, epicOf: { ...epic, feats }, css: 'encyclopedia/sections.css', searchWords: 'epic epics series of feats story',
    });
    if (e) for (const id of feats) refTo(e, `feats:${id}`, 'epic');
  }
}

export function epicPage(e, P, { info, d, kit }, { picture, badges, inGame }) {
  const { band, sub, paras, entryHead } = kit;
  const x = e.epicOf;
  const have = x.feats.filter(inGame).length;
  const picOf = (p) => (typeof p === 'string' ? picture(p) : p || FEAT_BADGE);
  const tile = (id) => P.tile(`feats:${id}`, { sub: esc(inGame(id) ? FEAT_RESULTS[id].did : 'Not yet'), pic: picOf(FEAT_RESULTS[id].pic) });
  const went = x.feats.map((id) => {
    const r = FEAT_RESULTS[id];
    return `<div><dt>${esc(info(`feats:${id}`).name)}</dt><dd>${esc(`${fmt(r.reached)} ${r.unit}, ${howFar(r)}.`)}</dd></div>`;
  });
  const opened = x.opened.filter((k) => info(k)).map((k) => P.tile(k));
  const giants = [...d.entries.values()].filter((g) => g.section === 'giants').sort((a, b) => a.name.localeCompare(b.name))
    .map((g) => P.tile(g.key, g.portrait ? { pic: g.portrait, size: 120, cls: 'ency-tile-portrait' } : {}));
  const [first, ...bigger] = badges.map((id) => `achievements:${id}`).filter((k) => info(k));
  const rock = info(`item:${REWARD_ITEM}`);
  return `${entryHead(e, P, { subline: esc(`Epic · ${x.feats.length} Feats, one after another, in Year 25`), pill: `${have} of ${x.feats.length} Feats in the remake` })}
  <main>
${band('story-h', 'The story', paras(x.story.map(esc)))}
${band('feats-h', 'Its Feats', P.tiles(x.feats.map(tile)), { lead: 'In the order they ran. Each lasted one real day.' })}
${band('went-h', 'How it went in 2012', `<dl class="cat-verbs">${went.join('')}</dl><p>${esc(x.after)}</p><p class="cat-source">The numbers come from the players’ wiki, the rest from Tiny Speck’s blog and change log.</p>`)}
${band('opened-h', 'What it opened', P.tiles(opened), { lead: esc(x.openedWords) })}
${band('badge-h', 'Badges', `${P.tiles(first ? [P.tile(first, { sub: 'for one Epic' })] : [])}${sub('For more Epics than there are', P.tiles(bigger.map((k) => P.tile(k))))}`, { lead: 'Help with every Feat of an Epic at least once and you have finished it.' })}
${band('about-h', 'What an Epic is', `<p>A series of Feats that belong to one story. Each Feat pays its own rewards${rock ? `, such as a <a href="${P.href(`item:${REWARD_ITEM}`)}">${esc(rock.name)}</a>` : ''}, but in Tiny Speck’s game the new places and things opened only when the whole Epic was over. If a Feat missed its minimum goal, a make-up Feat was added.</p>${paras(UNKNOWN.map(esc))}`)}
${band('giants-h', 'The Giants', P.tiles(giants), { lead: 'Every Feat was said to give the Giants strength and help them remember places they had lost.' })}
${band('remake-h', 'In the remake', `<div class="cat-remake-body"><p class="cat-status-text">${esc(x.remake)}</p></div>`)}
  </main>`;
}
