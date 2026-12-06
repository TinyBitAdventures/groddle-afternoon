/**
 * "Play it" links for /restoration/: every system, quest room and designer
 * level opens the game straight on it, in practice mode (?practice=1, see
 * public/js/practice-mode.js), so a fan's saved game is never touched.
 *
 * Most links come from the screenshot routes in shots.mjs (each one is
 * captured, so it is known to open). playRoute() turns a capture route into a
 * player route: it drops what only a camera needs (autoplay, preview and hold
 * freezes, skipped intro effects, fixed camera looks, mid-quest stages).
 * PLAY_ROUTES covers systems with no screenshot; NO_PLAY lists ones with
 * nothing to open here: lost systems, and the multiplayer-only ones (chat,
 * trading), which open from /play/online/ and never from a practice link.
 */
import { SHOTS } from './shots.mjs';

const BASE = '?autostart=1&fresh=1&resetgame=1&questoffer=off';

/** Query keys that only make sense for a screenshot. */
const CAMERA_ONLY = /^(?:.*autoplay|.*preview|.*hold|.*fx|cameralook|esqstage|raceassist|racerivalseconds|growx|growstate|growtier|subwayfast)$/;

/** Systems without a screenshot route, by checklist id. */
export const PLAY_ROUTES = Object.freeze({
  dametime: `${BASE}&timedemo=dusk`,
  // A mystery quoin one step away: grab it to see what it turns into.
  'mystery-quoins': `${BASE}&quoindemo=mystery`,
  map: `${BASE}`,
  music: `${BASE}&soundtest=1`,
  avatar: `${BASE}`,
  newxp: '?autostart=1&resetgame=1&questoffer=off&newxp=1',
  secrets: `${BASE}&secretdemo=1`,
  // West of Ilmenskie's cave mouth with Big 'Un Triple Jump: run right, hop onto the slope, the mushroom cap, and Triple Jump off it.
  'hidden-floors': `${BASE}&streetdemo=GIF102FDNU11314&streetx=4800&streety=810&jumpdemo=big`,
  chickens: `${BASE}&animaldemo=chicken&animalrank=7`,
  ecology: `${BASE}&streetdemo=GCR10K3BPJK1U6F`,
  machines: `${BASE}&supplydemo=1`,
  powders: `${BASE}&powderdemo=1`,
  potions: `${BASE}&potiondemo=1`,
  'purple-journey': `${BASE}&purpledemo=1`,
  'bureaucratic-halls': `${BASE}&doordemo=GA5I10NJDL52TKD`,
  resources: `${BASE}&resdemo=peat_1`,
  tools: `${BASE}&tooldemo=pick&toolremaining=94`,
  vendors: `${BASE}&vendor=toys`,
  // G152: a full pack with an empty Generic Bag: click the bag, drag a stack in.
  bags: `${BASE}&bagdemo=1`,
  'better-learning': `${BASE}&skilltree=betterlearning_1`,
  // Dust Path 1A in Baqala with a minute of Ancestral Nostalgia left: wait for the kick, or trigger a Dust Trap first.
  'ancestral-lands': `${BASE}&streetdemo=GA5P9MNTJK42IJS&nostalgiademo=60`,
  levels: `${BASE}&leveldemo=1`,
  feats: `${BASE}&companiondemo=feat`,
  seasons: `${BASE}&season=zilloween&seasondemo=1`,
  mail: `${BASE}&homedemo=mail`,
  // A furnished room with Decorate open: drag, flip and restyle the pieces.
  furniture: `${BASE}&homedemo=decorate`,
  // A Note on the ground and a Notice Board beside you.
  notes: `${BASE}&notedemo=1`,
  tower: `${BASE}&homedemo=home&towerdemo=built&towerfloors=5`,
  craftybot: `${BASE}&homedemo=interior&homex=-200&craftybotdemo=bot`,
  artifacts: `${BASE}&artifactdemo=rocks`,
  'door-drink': `${BASE}&doordrinkdemo=1`,
  crabs: `${BASE}&crabdemo=1&crabblocks=3`,
  // A Ball beside you to hit (Glitch's is on Plexus; the one on Nandu Pitha is ours).
  'small-items': `${BASE}&smallitemdemo=ball`,
  // Beside a Fruit Tree with its first story offered (convodemo meets its level and shrine terms, dev offer rules).
  conversations: `${BASE}&convodemo=brief_thoughts_of_the_fruit_tree_1`,
  // Snowed In by the lift (G157); its neighbours behind locked doors open with doordemo + doorkey.
  'picture-rooms': `${BASE}&streetdemo=GA9RLGSQ05F3Q69&streetx=1644&streety=527`,
});

/** Nothing to open: lost and multiplayer-only systems, and the quest-rooms row (the rooms section links each room). */
export const NO_PLAY = new Set(['auctions', 'chat', 'trading', 'snaps', 'quest-rooms']);

/** A capture route with the camera-only parameters removed. */
export function playRoute(route) {
  const params = new URLSearchParams(String(route).replace(/^\?/, ''));
  for (const key of [...params.keys()]) {
    if (CAMERA_ONLY.test(key) || params.get(key) === 'hold') params.delete(key);
  }
  return `?${params.toString()}`;
}

/** The page-relative play link for a route: the game at /play/, in practice mode. */
export function playHref(route) {
  const params = new URLSearchParams(String(route).replace(/^\?/, ''));
  params.set('practice', '1');
  return `../play/?${params.toString()}`;
}

/** The play link for a checklist item or a shots.mjs key (room:<id>, level:<id>), or null. */
export function playFor(key) {
  if (NO_PLAY.has(key)) return null;
  if (PLAY_ROUTES[key]) return playHref(PLAY_ROUTES[key]);
  const shot = SHOTS[key];
  return shot ? playHref(playRoute(shot.route)) : null;
}
