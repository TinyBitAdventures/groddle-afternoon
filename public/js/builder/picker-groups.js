/**
 * LEVEL BUILDER deco picker: plain theme groups and the Recent row (the LocoDeco video review,
 * research/coverage/locodeco-video-review-2026-11-29.md item 4). LocoDeco listed its art in named
 * groups (DECOGROUPS: trees, plants, ground, hill, clouds, creatures, ...); a beginner does not
 * know what the art is called, so the picker offers the same groups as chips beside its search.
 * Pure: no DOM (js/builder/editor-picker.js draws the chips).
 *
 * A deco's groups come from its family and the words of its name (deco-search.js tokensOf), read
 * against each group's word list. A deco can sit in more than one group (grass_surface is Ground
 * and Plants); one that matches no word sits in none and is still found by search.
 *
 * Recent: the last RECENT_MAX decos placed, newest first, kept in localStorage (RECENT_KEY) by the
 * editor, shared by every draft (the designer in the video reused the same few chunks).
 */
import { tokensOf } from './deco-search.js?v=fda9b16b';

/** The groups, in the order the chips show them. `words` are whole tokens (or a family). */
export const THEME_GROUPS = Object.freeze([
  Object.freeze({ id: 'trees', label: 'Trees', words: ['tree', 'trees', 'trunk', 'treetop', 'pine', 'pinecluster', 'willow', 'bottletree', 'palm', 'conifer', 'coniferous', 'birch', 'oak', 'treemoss', 'climbingtree', 'canopy', 'branch', 'stump', 'log', 'treehouse', 'forest', 'forestshape'] }),
  Object.freeze({ id: 'plants', label: 'Plants', words: ['bush', 'shrub', 'plant', 'plants', 'flower', 'flowers', 'wildflowers', 'grass', 'grassdots', 'fern', 'vine', 'vines', 'liana', 'mushroom', 'mushrooms', 'fungus', 'cattail', 'cacti', 'cactus', 'moss', 'leaf', 'leaves', 'reed', 'reeds', 'pampas', 'roots', 'weed', 'weeds', 'clover', 'draping', 'coalleaf', 'firebean', 'pod', 'tuft', 'hedge', 'sprout', 'wildmushrooms', 'lilypad', 'braches', 'branches'] }),
  Object.freeze({ id: 'ground', label: 'Ground', words: ['ground', 'dirt', 'soil', 'land', 'patch', 'floor', 'earth', 'earthdot', 'gravel', 'evenground', 'surface', 'terrain', 'mud', 'path', 'crosssection', 'grassslice', 'snow', 'whitesnow', 'sand', 'beach', 'underground', 'chunk'] }),
  Object.freeze({ id: 'hills', label: 'Hills', words: ['hill', 'hills', 'hiil', 'backhill', 'backhill1', 'backhill2', 'backhill3', 'mountain', 'mountains', 'craggymountain', 'cliff', 'cliffs', 'cliffside', 'mound', 'heights', 'pinehills', 'slope', 'ridge', 'dune', 'valley', 'mesa', 'icehill', 'snowcap', 'peak'] }),
  Object.freeze({ id: 'rocks', label: 'Rocks', words: ['rock', 'rocks', 'stone', 'stones', 'boulder', 'boulders', 'rubble', 'stalagmite', 'stalactite', 'pebble', 'pebbles', 'crystal', 'crystals', 'geode', 'stonepillar', 'debris', 'crag', 'ore', 'icicle'] }),
  Object.freeze({ id: 'clouds', label: 'Clouds', words: ['cloud', 'clouds', 'clouds1', 'clouds2', 'clouds3', 'clouds4', 'clouds5', 'clouds6', 'clouds7', 'clouds8', 'clouds9', 'haze', 'fog', 'mist', 'windfog', 'windcurl', 'fluffy'] }),
  Object.freeze({ id: 'creatures', label: 'Creatures', words: ['creature', 'creatures', 'dino', 'owl', 'fox', 'monster', 'serpent', 'bugs', 'bug', 'bird', 'birds', 'butterfly', 'fish', 'piggy', 'pig', 'chicken', 'cattle', 'bat', 'frog', 'snail', 'worm', 'rook', 'critter', 'bee', 'bees', 'deer', 'flitterbug', 'squirrel', 'cat', 'kitty', 'dragon', 'whale', 'jellyfish', 'crab'] }),
  Object.freeze({ id: 'platforms', label: 'Platforms', words: ['platform', 'platforms', 'plat', 'floatingplatform', 'floating', 'ledge', 'bridge', 'walkway', 'stairs', 'step', 'steps', 'columnplatform', 'shelf', 'scaffold', 'ladder', 'deck', 'flying'] }),
  Object.freeze({ id: 'signs', label: 'Signs', words: ['sign', 'signs', 'signpost', 'arrow', 'graffiti', 'plaque', 'notice', 'poster', 'banner', 'billboard', 'newxptext', 'text', 'letters'] }),
  Object.freeze({ id: 'sky', label: 'Sky', words: ['sky', 'sun', 'moon', 'star', 'stars', 'skycrack', 'gradient', 'rainbow', 'aurora', 'sunset', 'comet', 'planet', 'groundstars', 'starfield', 'glints'] }),
]);

export const GROUP_IDS = Object.freeze(THEME_GROUPS.map((g) => g.id));
const WORDS = new Map(THEME_GROUPS.map((g) => [g.id, new Set(g.words)]));

/** PURE: the theme groups a picker row sits in (ids in THEME_GROUPS order; may be empty). */
export function themesOf(row) {
  const tokens = new Set(tokensOf(row?.name));
  const family = String(row?.family || '').toLowerCase();
  if (family) tokens.add(family);
  const out = [];
  for (const g of THEME_GROUPS) {
    const words = WORDS.get(g.id);
    for (const t of tokens) {
      if (words.has(t)) { out.push(g.id); break; }
    }
  }
  return out;
}

/** PURE: whether a row is in a group ('' is every row). */
export function inGroup(row, group) {
  return !group || themesOf(row).includes(group);
}

/** PURE: how many rows each group holds: { trees: n, ... } (every group, zero included). */
export function groupCounts(rows) {
  const out = Object.fromEntries(GROUP_IDS.map((id) => [id, 0]));
  for (const row of rows || []) for (const id of themesOf(row)) out[id] += 1;
  return out;
}

// —— Recent ——

export const RECENT_KEY = 'groddle.builder.recent';
export const RECENT_MAX = 12;

/** PURE: the recent list as stored, cleaned: names only, no repeats, at most `max`. */
export function readRecent(stored, max = RECENT_MAX) {
  const out = [];
  for (const n of Array.isArray(stored) ? stored : []) {
    const name = typeof n === 'string' ? n.trim() : '';
    if (name && !out.includes(name)) out.push(name);
    if (out.length >= max) break;
  }
  return out;
}

/** PURE: the recent list after placing `name`: it goes first, an older copy of it goes, the oldest drops past `max`. */
export function pushRecent(list, name, max = RECENT_MAX) {
  const n = typeof name === 'string' ? name.trim() : '';
  const rest = readRecent(list, max).filter((x) => x !== n);
  return n ? [n, ...rest].slice(0, max) : rest;
}

/** PURE: the picker rows of a recent list, newest first (names with no row, art gone, are left out). */
export function recentRows(names, rows) {
  const byName = rows instanceof Map ? rows : new Map((rows || []).map((r) => [r.name, r]));
  return readRecent(names).map((n) => byName.get(n)).filter(Boolean);
}
