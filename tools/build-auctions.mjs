/**
 * The Auction House between real players (register G333): which classes may
 * be listed and the category each is browsed under, for the site
 * (groddle-afternoon-site data/auctions.json, read by src/LedgerAuction.php).
 * The game reads the categories from the site's answers, so this is the one
 * copy.
 *
 * Source rules (glitch-GameServerJS, read as text, nothing evaluated):
 *  - Only what the ledger carries can be listed: the tradeable classes of
 *    public/assets/content/trade-items.json (tools/build-realtime-trade.mjs,
 *    the same set as the site's data/economy.json), so soulbound and no_trade
 *    items are already out (inc_auctions.js:107-112 stack_is_soulbound).
 *  - players/inc_auctions.js admin_auctions_start (764-820, 789) refuses a stack
 *    tagged no_auction or bag (not_allowed), with
 *    the tags of items/<id>.js `var tags` plus items/catalog_tags.js.
 *  - Categories: glitch.com's auction pages browsed by item tag. The keys and
 *    names are the 2012 site's Glitch.Auctions.category_map (Wayback
 *    www.glitch.com/auctions/page2/ 20120801095711, saved under
 *    research/wayback/raw/auctions/pages/), in its order; a class goes under
 *    the first key it carries as a tag, furniture under Furniture (the 2012
 *    site's /auctions/cat-furniture/, whose sub-categories cannot be read
 *    from the item files), anything else under Other.
 *
 * The game reads the site's refusals from public/js/auction-refused-data.js,
 * written here from the site's own data/auctions.json `refused` (#849: one
 * list; a refused class offers no auction verbs, as Glitch's client, Item.as
 * 145-149 is_auctionable).
 *
 * Run from the game repo root:
 *   node tools/build-auctions.mjs           writes the site repo's data/auctions.json, then the game's copy of its refusals
 *   node tools/build-auctions.mjs --game    writes only the game's copy, from the site's file as it stands
 *   node tools/build-auctions.mjs --check   exits 1 when either is stale
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireSite, sitePath } from './repos.mjs';
import { readItemTags, readItems } from './inventory/gsjs-data.mjs';
import { MADE_CASE, MADE_CASE_ITEM } from '../public/js/trophy-case-styles.js?v=e411193a';
import { REFRIGERATOR_CLASS, REFRIGERATOR_ITEM } from '../public/js/refrigerator.js?v=80989f10';
import { NEW_UR_ITEMS } from '../public/js/new-ur-party.js?v=fe83c9fc';
import { POCKET_SIZE, POCKET_SIZE_ITEM } from '../public/js/small-potion.js?v=c918e6d0';
import { BOG_SAC_POWDER, BOG_SAC_ITEM } from '../public/js/powders.js?v=e41aff0a';
import { BIG_TOOLBOX, BIG_TOOLBOX_ITEM } from '../public/js/big-toolbox.js?v=21d6429e';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const GSJS = join(root, '..', 'glitch-GameServerJS');
export const TRADE = join(root, 'public/assets/content/trade-items.json');
export const OUT = sitePath('data', 'auctions.json');
export const GAME_OUT = join(root, 'public/js/auction-refused-data.js');

/** Glitch.Auctions.category_map (2012), in its order; Furniture and Other last. */
export const CATEGORIES = Object.freeze([
  ['advanced_resource', 'Advanced Resources'],
  ['alchemy', 'Alchemical Compounds & Powders'],
  ['basic_resource', 'Basic Resources'],
  ['collectible', 'Collectibles'],
  ['croppery_gardening_supplies', 'Croppery & Gardening Supplies'],
  ['drink', 'Drink'],
  ['emblems_icons', 'Emblems & Icons'],
  ['food', 'Food'],
  ['gassesbubbles', 'Gasses & Bubbles'],
  ['herbalism_supplies', 'Herbalism Supplies'],
  ['herdkeepingsupplies', 'Herdkeeping Supplies'],
  ['key', 'Keys'],
  ['bureaucracy', 'Licenses & Permits'],
  ['machineparts_products', 'Machines & Fuel'],
  ['spice', 'Spices'],
  ['tinctures_potions', 'Tinctures & Potions'],
  ['tool', 'Tools'],
  ['toys', 'Toys'],
  ['upgrade_card', 'Upgrade Cards'],
  ['furniture', 'Furniture'],
  ['other', 'Other'],
]);

/** admin_auctions_start (inc_auctions.js:789): not_allowed. */
export const REFUSED_TAGS = Object.freeze(['no_auction', 'bag']);

export function auctionTable(gsjs = GSJS) {
  const trade = JSON.parse(readFileSync(TRADE, 'utf8'));
  const tags = new Map(readItems(gsjs, readItemTags(gsjs)).map((it) => [it.id, new Set(it.tags)]));
  const keys = CATEGORIES.map(([k]) => k);
  const items = {};
  const refused = {};
  for (const c of Object.keys(trade.items).sort()) {
    // #960, #1329, I554, I699 & #2173: custom items (no GSJS file) carry their own tags.
    const t = tags.get(c) || (NEW_UR_ITEMS[c] ? new Set(NEW_UR_ITEMS[c].tags) : c === MADE_CASE ? new Set(MADE_CASE_ITEM.tags) : c === REFRIGERATOR_CLASS ? new Set(REFRIGERATOR_ITEM.tags) : c === BOG_SAC_POWDER ? new Set(BOG_SAC_ITEM.tags) : c === POCKET_SIZE ? new Set(POCKET_SIZE_ITEM.tags) : c === BIG_TOOLBOX ? new Set(BIG_TOOLBOX_ITEM.tags) : new Set());
    const why = REFUSED_TAGS.find((x) => t.has(x));
    if (why) {
      refused[c] = why;
      continue;
    }
    const cat = keys.find((k) => k !== 'other' && t.has(k)) || 'other';
    items[c] = cat;
  }
  return {
    _doc: 'Generated by the game repo\'s tools/build-auctions.mjs from glitch-GameServerJS item tags and the trade table (do not edit). cats: [key, name] in the 2012 auction pages\' order; items: listable class -> category key; refused: tradeable classes the source would not auction, and the tag why (inc_auctions.js admin_auctions_start). G333.',
    cats: CATEGORIES,
    items,
    refused,
  };
}

export function auctionJson(gsjs = GSJS) {
  const t = auctionTable(gsjs);
  const map = (o) => Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n');
  return `{"_doc":${JSON.stringify(t._doc)},\n"cats":${JSON.stringify(t.cats)},\n"items":{\n${map(t.items)}},\n"refused":{\n${map(t.refused)}}}\n`;
}

/**
 * #849: the game's copy of the site's refusals (class -> the tag why), from the text of the site's
 * data/auctions.json, so the game never keeps a list of its own.
 */
export function refusedModule(siteText) {
  const refused = JSON.parse(siteText).refused || {};
  const rows = Object.keys(refused).sort().map((c) => `  ${JSON.stringify(c)}: ${JSON.stringify(refused[c])},`);
  return `/**
 * GENERATED by tools/build-auctions.mjs from the site's data/auctions.json \`refused\` (do not edit).
 * Tradeable classes the Auction House will never list, and the source tag why (players/inc_auctions.js
 * admin_auctions_start 789-794: no_auction or bag). The site refuses them (LedgerAuction::listable), so
 * they offer no auction verbs, as Glitch's client (Item.as 145-149 is_auctionable). #849.
 */
export const AUCTION_REFUSED = Object.freeze({
${rows.join('\n')}
});
`;
}

const readOr = (path) => {
  try { return readFileSync(path, 'utf8'); } catch { return ''; }
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  requireSite();
  if (process.argv.includes('--game')) {
    writeFileSync(GAME_OUT, refusedModule(readFileSync(OUT, 'utf8')));
    process.exit(0);
  }
  const text = auctionJson();
  if (process.argv.includes('--check')) {
    let stale = false;
    if (readOr(OUT) !== text) {
      console.error(`${OUT} is stale: run node tools/build-auctions.mjs`);
      stale = true;
    }
    if (readOr(GAME_OUT) !== refusedModule(readOr(OUT) || text)) {
      console.error(`${GAME_OUT} is stale: run node tools/build-auctions.mjs`);
      stale = true;
    }
    process.exit(stale ? 1 : 0);
  }
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, text);
  writeFileSync(GAME_OUT, refusedModule(readFileSync(OUT, 'utf8')));
  const t = auctionTable();
  const per = {};
  for (const k of Object.values(t.items)) per[k] = (per[k] || 0) + 1;
  console.log(`auction table: ${Object.keys(t.items).length} listable, ${Object.keys(t.refused).length} refused; ${JSON.stringify(per)}`);
}
