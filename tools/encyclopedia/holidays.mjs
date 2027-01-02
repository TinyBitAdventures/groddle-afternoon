/**
 * Holidays (tools/encyclopedia/sections.mjs): one page per holiday in Ur,
 * derived directly from the game's seasonal rules, store stock, seeds,
 * recipes and achievements.
 *
 * Sources (read only):
 *  - public/js/seasons.js (SEASONS, EGG_HUNT, SEASONAL_STOCK, CARVED_CLASSES,
 *    LIT_CLASSES, CANDY_CLASSES, EGG_CLASSES, YETI_DOLLS, SEASON_FOOD_BUFFS)
 *  - public/js/garden.js (SEASONAL_SEEDS)
 *  - public/js/pot-luck.js (COSTUME_CLASSES, FANCY_FEATHER, POT_LUCK_ITEMS)
 *  - public/js/pot-luck-feast.js (STUFFING, KEEPSAKE, STUFFING_ITEM, KEEPSAKE_ITEM, QUEST)
 *  - public/js/new-ur-party.js (POPPERS, BUBBLY, KEEPSAKE, BADGE, NEW_UR_ITEMS)
 *  - public/js/glitchmas-keepsake.js (KEEPSAKE_CLASS, STRING_CLASS, KEEPSAKE_ITEM, STRING_ITEM)
 *  - public/assets/content/achievements.json
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CANDY_CLASSES, CARVED_CLASSES, EGG_CLASSES, EGG_HUNT, LIT_CLASSES,
  SEASONS, SEASONAL_STOCK, SEASON_FOOD_BUFFS, YETI_DOLLS,
} from '../../public/js/seasons.js?v=05dd1fae';
import { SEASONAL_SEEDS } from '../../public/js/garden.js?v=ff2fe975';
import { COSTUME_CLASSES, FANCY_FEATHER, POT_LUCK_ITEMS } from '../../public/js/pot-luck.js?v=e704c060';
import {
  KEEPSAKE as POT_LUCK_KEEPSAKE, KEEPSAKE_ITEM as POT_LUCK_KEEPSAKE_ITEM,
  QUEST as POT_LUCK_QUEST, STUFFING, STUFFING_ITEM,
} from '../../public/js/pot-luck-feast.js?v=971888be';
import {
  BADGE as NEW_UR_BADGE, BUBBLY, KEEPSAKE as NEW_UR_KEEPSAKE, NEW_UR_ITEMS, POPPERS,
} from '../../public/js/new-ur-party.js?v=fe83c9fc';
import {
  KEEPSAKE_CLASS as GLITCHMAS_TREE, KEEPSAKE_ITEM as GLITCHMAS_TREE_ITEM,
  STRING_CLASS as GLITCHMAS_STRING, STRING_ITEM as GLITCHMAS_STRING_ITEM,
} from '../../public/js/glitchmas-keepsake.js?v=d540a171';
import { VENDOR_PROFILES } from '../../public/js/vendor.js?v=28a3e057';
import { esc } from './parts.mjs';

const ACHIEVEMENTS_JSON = join(import.meta.dirname, '..', '..', 'public', 'assets', 'content', 'achievements.json');

const GIANT_NAMES = Object.freeze({
  alph: 'Alph', cosma: 'Cosma', friendly: 'Friendly', grendaline: 'Grendaline', humbaba: 'Humbaba',
  lem: 'Lem', mab: 'Mab', pot: 'Pot', spriggan: 'Spriggan', ti: 'Tii', zille: 'Zille',
});
const giantIconSrc = (g) => `assets/sprites/giant-icons/icon_${g === 'ti' ? 'tii' : g}.webp`;

const uniq = (list) => [...new Set(list.filter(Boolean))];
const seedsFor = (seasonId) => Object.entries(SEASONAL_SEEDS)
  .filter(([, seasons]) => seasons.includes(seasonId))
  .map(([seedId]) => seedId);
const stockIdsFor = (seasonId) => uniq(
  Object.values(SEASONAL_STOCK[seasonId] || {}).flat().map((o) => o.classTsid)
);

/** Fallback metadata for seasonal items that do not have an Encyclopedia item page yet. */
const FALLBACK_ITEM_DEFS = Object.freeze({
  ...POT_LUCK_ITEMS,
  [STUFFING]: STUFFING_ITEM,
  [POT_LUCK_KEEPSAKE]: POT_LUCK_KEEPSAKE_ITEM,
  ...NEW_UR_ITEMS,
  [GLITCHMAS_TREE]: GLITCHMAS_TREE_ITEM,
  [GLITCHMAS_STRING]: GLITCHMAS_STRING_ITEM,
});

/** Display name (and plural) for a remake-made seasonal item, or null. */
export function seasonalItemDef(id) {
  return FALLBACK_ITEM_DEFS[String(id || '')] || null;
}

/** Grouped seasonal items per holiday, derived from the game's seasonal modules. */
const HOLIDAY_ITEM_GROUPS = Object.freeze({
  zilloween: Object.freeze([
    Object.freeze({ title: 'Carvings and lanterns', ids: Object.freeze([...CARVED_CLASSES, ...LIT_CLASSES]) }),
    Object.freeze({
      title: 'Candies and foods',
      ids: Object.freeze(uniq([
        ...CANDY_CLASSES,
        'pumpkin',
        ...(SEASON_FOOD_BUFFS.full_of_pie || []),
        'pumpkin_ale',
        ...(SEASON_FOOD_BUFFS.smug_healthy_glow || []),
      ])),
    }),
    Object.freeze({ title: 'Seeds', ids: Object.freeze(seedsFor('zilloween')) }),
  ]),
  glitchmas: Object.freeze([
    Object.freeze({
      title: 'Keepsakes and decorations',
      ids: Object.freeze(uniq([GLITCHMAS_TREE, GLITCHMAS_STRING, 'glitchmas_present', ...YETI_DOLLS])),
    }),
    Object.freeze({
      title: 'Toys and party packs',
      ids: Object.freeze(uniq([
        ...stockIdsFor('glitchmas').filter((id) => id !== GLITCHMAS_TREE && id !== GLITCHMAS_STRING),
        'glitchmas_cracker_joke',
        'glitchmas_cracker_factoid',
      ])),
    }),
  ]),
  pi_day: Object.freeze([
    Object.freeze({ title: 'Foods', ids: Object.freeze(['pi']) }),
  ]),
  egg_hunt: Object.freeze([
    Object.freeze({ title: 'Chocolate eggs', ids: Object.freeze([...EGG_CLASSES]) }),
    Object.freeze({ title: 'Trophies', ids: Object.freeze([EGG_HUNT.trophy]) }),
  ]),
  pot_luck_day: Object.freeze([
    Object.freeze({
      title: 'Costumes and keepsakes',
      ids: Object.freeze(uniq([...COSTUME_CLASSES, FANCY_FEATHER, POT_LUCK_KEEPSAKE])),
    }),
    Object.freeze({
      title: 'Foods and seeds',
      ids: Object.freeze(uniq([STUFFING, ...seedsFor('pot_luck_day')])),
    }),
  ]),
  new_ur: Object.freeze([
    Object.freeze({
      title: 'Party toys and keepsakes',
      ids: Object.freeze(uniq([...POPPERS, NEW_UR_KEEPSAKE])),
    }),
    Object.freeze({ title: 'Drinks', ids: Object.freeze([BUBBLY]) }),
  ]),
});

/** Holiday metadata for all 6 holidays (4 from the original game, 2 made for Groddle). */
export const HOLIDAY_DEFS = Object.freeze([
  Object.freeze({ ...SEASONS.zilloween, group: 'From the original game', status: 'source' }),
  Object.freeze({ ...SEASONS.glitchmas, group: 'From the original game', status: 'source' }),
  Object.freeze({ ...SEASONS.pi_day, group: 'From the original game', status: 'source' }),
  Object.freeze({ ...EGG_HUNT, window: 'All year, from petting Egg Plants', group: 'From the original game', status: 'source' }),
  Object.freeze({ ...SEASONS.pot_luck_day, group: 'Made for Groddle', status: 'new_remake' }),
  Object.freeze({ ...SEASONS.new_ur, group: 'Made for Groddle', status: 'new_remake' }),
]);

const HOLIDAY_BY_ID = Object.freeze(Object.fromEntries(HOLIDAY_DEFS.map((h) => [h.id, h])));

/** Map of holiday id -> unique array of seasonal item class ids. */
export const HOLIDAY_ITEMS = Object.freeze(
  Object.fromEntries(
    HOLIDAY_DEFS.map((h) => [
      h.id,
      Object.freeze(uniq([
        ...stockIdsFor(h.id),
        ...(HOLIDAY_ITEM_GROUPS[h.id] || []).flatMap((g) => g.ids),
      ])),
    ])
  )
);

const ITEM_TO_HOLIDAYS = new Map();
for (const h of HOLIDAY_DEFS) {
  for (const id of HOLIDAY_ITEMS[h.id]) {
    if (!ITEM_TO_HOLIDAYS.has(id)) ITEM_TO_HOLIDAYS.set(id, []);
    ITEM_TO_HOLIDAYS.get(id).push({ id: h.id, label: h.label, window: h.window });
  }
}

/**
 * Pure helper: the holidays associated with item class `id`, as [{ id, label, window }].
 */
export function holidaysOfItem(id) {
  return ITEM_TO_HOLIDAYS.get(String(id || '')) || [];
}

/**
 * Pure helper: turn a `season:*` conversion or source tag into the holiday's display name
 * ("Zilloween", "Glitchmas", "Pot Luck Day", "Happy New Ur", "Pi Day", "Egg Hunt"),
 * or "its holiday" when the source tag names no specific holiday.
 */
export function holidayNameForSource(source) {
  const s = String(source || '');
  if (/^season:zilloween/.test(s)) return HOLIDAY_BY_ID.zilloween.label;
  if (/^season:glitchmas/.test(s)) return HOLIDAY_BY_ID.glitchmas.label;
  if (/^season:pot_luck/.test(s)) return HOLIDAY_BY_ID.pot_luck_day.label;
  if (/^season:new_ur/.test(s)) return HOLIDAY_BY_ID.new_ur.label;
  if (/^season:pi_day/.test(s)) return HOLIDAY_BY_ID.pi_day.label;
  if (/^season:egg_hunt/.test(s)) return HOLIDAY_BY_ID.egg_hunt.label;
  return 'its holiday';
}

const HIGHLIGHTS = Object.freeze({
  zilloween: Object.freeze([
    'Carve a Pumpkin with a Pick and a Knife & Board to get one of five faces, 5 Roasted Pepitas and a Clump of Jellisac.',
    'Light a carved pumpkin with a full Firefly Jar to make a Jack-O-Lantern you can place at home and teach up to three phrases.',
    'Visit street Jack-O-Lanterns once a game day for a trick or treat, eat candy for a Sugar Rush (up to 11 a day before toothache), and give candy away to friends and street creatures.',
    'Plant Pumpkin Seeds in garden plots while Zilloween is on (they also grow during Pot Luck Day).',
  ]),
  glitchmas: Object.freeze([
    'Snow falls in spells across Ur and candy canes stand beside the signposts.',
    'Help raise, trim and string 66 bulbs on the town Glitchmas Tree in Groddle Forest Junction for a felt Glitchmas Tree keepsake and a String of Lights.',
    'Pull Glitchmas Crackers with other players for jokes and fun facts, sign Glitchmas Cards, and use Nog on an Egg once a game day for 11 iMG.',
    'Say "yay" in local chat for the holiday quest A Holiday Thing, and watch for the Yeti’s letter from December 24.',
  ]),
  pi_day: Object.freeze([
    'Anyone with a Frying Pan can cook Pi while it is March 14 anywhere on Earth.',
    'Use Estimate Pi on a Pi in your pack for favor with Tii on your first estimate each calendar year, and mood on later estimates.',
  ]),
  egg_hunt: Object.freeze([
    'Runs all year rather than in a fixed date window: pet an Egg Plant for a chance to drop one of five chocolate eggs.',
    'Eating any chocolate egg starts the Chocolate High buff, followed by a Sugar Crash when it wears off.',
    'Collect all five kinds of chocolate egg to earn the Egg Hunter Trophy achievement and exchange one of each for the Egg Hunter Trophy.',
  ]),
  pot_luck_day: Object.freeze([
    'Buy Turkey Tailfans and Rooster Plumes from the Toy Vendor to dress up street Chickens; squeezing a dressed Chicken can drop a Fancy Feather, which turns into a Lump of Loam when the holiday ends.',
    'Cook Harvest Stuffing in an Awesome Pot and lay dishes or crops on the Harvest Table in Groddle Forest Junction for mood and favor with Pot.',
    'Take Pot’s Empty Table from the Magic Rock to earn Pot’s Cornucopia, and plant Pumpkin Seeds in garden plots while Pot Luck Day is on.',
  ]),
  new_ur: Object.freeze([
    'On December 31 every Groddle midnight gets a countdown, sparkles and fireworks for everyone online, with the big party at Unnu Slight near 1 PM Pacific.',
    'While Happy New Ur is on, lay any cooked dish or mixed drink on the party table at Unnu Slight for everyone: each has three bites, and you can have eleven bites a day.',
    'Witness a December 31 Groddle midnight to earn a Midnight Sparkly keepsake and the Rang In the New Ur badge.',
    'Pop Confetti Poppers from the Toy Vendor (or roll coloured ones with a Tinkertool) and shake Bubbly in a Cocktail Shaker to toast with players nearby.',
  ]),
});

/** Classify seasonal achievements from public/assets/content/achievements.json by holiday id. */
function holidayAchievements(allAchs) {
  const byHoliday = Object.fromEntries(HOLIDAY_DEFS.map((h) => [h.id, []]));
  const push = (hid, a) => { if (a && !byHoliday[hid].some((x) => x.classTsid === a.classTsid)) byHoliday[hid].push(a); };
  for (const a of Object.values(allAchs || {})) {
    const id = a.classTsid;
    if (id === EGG_HUNT.badge) { push('egg_hunt', a); continue; }
    if (id === NEW_UR_BADGE || id.startsWith('nu_')) { push('new_ur', a); continue; }
    if (id.startsWith('pld_')) { push('pot_luck_day', a); continue; }
    if (id === 'pop_star' || id === 'gx_tree_lighter') { push('glitchmas', a); continue; }
    if (a.category === 'seasonal' && (/zilloween|candy|tricksy|pumpkin|lantern/i.test(`${id} ${a.name} ${a.desc}`))) {
      push('zilloween', a);
    }
  }
  for (const list of Object.values(byHoliday)) list.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
  return byHoliday;
}

function holidayQuests(hid) {
  if (hid === 'glitchmas') return [{ key: 'quests:glitchmas2010', title: 'A Holiday Thing', sub: 'say "yay" in local chat' }];
  if (hid === 'pot_luck_day') return [{ key: `quests:${POT_LUCK_QUEST.id}`, title: POT_LUCK_QUEST.title, sub: 'offered by the Magic Rock during Pot Luck Day' }];
  return [];
}

function add({ add: addEntry, picture, itemIcon }) {
  const allAchs = JSON.parse(readFileSync(ACHIEVEMENTS_JSON, 'utf8'));
  const achsByHoliday = holidayAchievements(allAchs);
  for (const h of HOLIDAY_DEFS) {
    const stock = Object.entries(SEASONAL_STOCK[h.id] || {}).map(([storeKey, offers]) => ({
      storeKey,
      storeLabel: VENDOR_PROFILES[storeKey]?.label || storeKey,
      offers: offers.map((o) => ({
        classTsid: o.classTsid,
        label: o.label || FALLBACK_ITEM_DEFS[o.classTsid]?.label || o.classTsid,
        cost: o.cost,
      })),
    }));
    const itemGroups = (HOLIDAY_ITEM_GROUPS[h.id] || []).filter((g) => g.ids.length);
    const quests = holidayQuests(h.id);
    const achievements = achsByHoliday[h.id] || [];
    addEntry('holidays', h.id, {
      name: h.label,
      status: h.status,
      register: '',
      group: h.group,
      icon: itemIcon(h.icon),
      desc: h.blurb,
      holiday: {
        window: h.window,
        giant: h.giant || '',
        highlights: HIGHLIGHTS[h.id] || [],
        stock,
        itemGroups,
        quests,
        achievements,
        questIcon: picture('assets/ui/quest-book.webp'),
      },
    });
  }
}

function itemPicFor(id, info, picture) {
  const existing = info(`item:${id}`);
  if (existing?.icon) return existing.icon;
  const def = FALLBACK_ITEM_DEFS[id];
  if (def?.icon) return picture(def.icon);
  return picture(`assets/sprites/icons/${id}.webp`);
}

function page(e, P, { info, kit }) {
  const { band, sub, entryHead, picture } = kit;
  const h = e.holiday;

  // Giant fact value.
  let giantHtml = '';
  if (h.giant === 'all') {
    giantHtml = '<dt>Giant</dt><dd>All eleven Giants</dd>';
  } else if (h.giant && GIANT_NAMES[h.giant]) {
    const gKey = `giants:${h.giant}`;
    const gChip = P.chip(esc(GIANT_NAMES[h.giant]), {
      pic: picture(giantIconSrc(h.giant)),
      link: info(gKey) ? P.href(gKey) : null,
    });
    giantHtml = `<dt>Giant</dt><dd>${P.chips([gChip])}</dd>`;
  }

  const aboutBody = `
        <div class="cat-cols">
          <div>
            <div class="cat-desc"><p>${esc(e.desc)}</p></div>
            ${h.highlights.length ? `<ul class="cat-list">\n              ${h.highlights.map((line) => `<li>${esc(line)}</li>`).join('\n              ')}\n            </ul>` : ''}
          </div>
          <dl class="cat-facts">
            <dt>When</dt><dd>${esc(h.window)}</dd>
            ${giantHtml}
            <dt>Origin</dt><dd>${esc(e.group)}</dd>
          </dl>
        </div>`;

  // Seasonal store stock band.
  const stockBlocks = h.stock.map((st) => {
    const sKey = `stores:${st.storeKey}`;
    const storeLink = info(sKey) ? `<a href="${P.href(sKey)}">${esc(st.storeLabel)}</a>` : esc(st.storeLabel);
    const tiles = st.offers.map((o) => {
      const iKey = `item:${o.classTsid}`;
      const has = Boolean(info(iKey));
      return P.tile(iKey, {
        name: has ? '' : o.label,
        pic: has ? null : itemPicFor(o.classTsid, info, picture),
        sub: P.currants(o.cost),
      });
    });
    return `<p class="ency-lead-small">Sold by the ${storeLink}.</p>\n        ${P.tiles(tiles, 'ency-shop')}`;
  }).join('\n        ');

  // Seasonal items and foods band.
  const itemBlocks = h.itemGroups.map((g) => {
    const tiles = g.ids.map((id) => {
      const iKey = `item:${id}`;
      const has = Boolean(info(iKey));
      const fallback = FALLBACK_ITEM_DEFS[id];
      return P.tile(iKey, {
        name: has ? '' : (fallback?.label || id.replace(/_/g, ' ')),
        pic: has ? null : itemPicFor(id, info, picture),
      });
    });
    return sub(esc(g.title), P.tiles(tiles));
  }).filter(Boolean).join('\n        ');

  // Quests and achievements band.
  const questTiles = h.quests.map((q) => {
    const has = Boolean(info(q.key));
    return P.tile(q.key, {
      name: has ? '' : q.title,
      pic: has ? null : h.questIcon,
      sub: esc(q.sub),
    });
  });
  const achTiles = h.achievements.map((a) => {
    const aKey = `achievements:${a.classTsid}`;
    const has = Boolean(info(aKey));
    return P.tile(aKey, {
      name: has ? '' : a.name,
      pic: has ? null : picture(`assets/badges/${a.classTsid}.webp`),
      sub: esc(a.desc),
    });
  });
  const qaBody = [
    questTiles.length ? sub('Quests', P.tiles(questTiles)) : '',
    achTiles.length ? sub('Achievements', P.tiles(achTiles)) : '',
  ].filter(Boolean).join('\n        ');

  return `${entryHead(e, P, { subline: esc(h.window) })}
  <main>
${band('about-h', 'About this holiday', aboutBody)}
${band('stock-h', 'Seasonal store stock', stockBlocks, { alt: true, lead: 'Only stocked while the holiday is on.' })}
${band('items-h', 'Seasonal items and foods', itemBlocks)}
${band('qa-h', 'Quests and achievements', qaBody, { alt: true })}
  </main>`;
}

export const SECTION = {
  key: 'holidays',
  label: 'Holidays',
  one: 'holiday',
  groupWord: 'Origin',
  sample: 'holidays:zilloween',
  css: 'encyclopedia/sections.css',
  blurb: 'Every holiday in Ur: when it runs, seasonal Toy Vendor stock, items and foods, and holiday quests and achievements.',
  add,
  page,
};
