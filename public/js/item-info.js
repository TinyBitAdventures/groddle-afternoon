/**
 * The Get Info window's lines (the item card): what Glitch's ItemInfoUI drew for an item
 * (glitch-client com/tinyspeck/engine/port/ItemInfoUI.as 184-246), worked out from the remake's
 * own data so the card never says something the game does not do.
 *
 *  - body: the item's description (ItemDetails.info, the item's GSJS `description`).
 *  - warnings and tips: the item's getDescExtras (assets/content/item-info.json, written by
 *    tools/item-info/build.mjs), each kept when its guard holds for the player now
 *    (players/inc_admin.js adminGetItemDescExtras 1133-1140 passed the player).
 *  - the four info rows, in ItemInfoUI's order (setBody 215-235, jigger 248-292):
 *    "Worth about <b>N currants</b>" (or "Vendors will not buy this item"), "Fits up to <b>N</b> in a
 *    backpack slot" (the Buy pane's own line, js/pack-slots.js slotFitHtml, so the two never drift),
 *    "Durable for around <b>N</b> units of wear", "Takes around <b>T</b> to fully grow".
 *  - the use row (ours, report #812 and the Ideas thread "Energy/mood visible on recipes"): what
 *    eating or drinking it gives, in the words of Glitch's verb tooltips: include/food.js
 *    food_eat_tooltip 232-258 "Eating gives N energy" (+ " and N iMG" with a variety bonus) and
 *    include/drink.js drink_get_tooltip 1-15 "Gives $mood mood & $energy energy". The card gives the
 *    whole amount, where the tooltip gave only what the tank had room for.
 */
import { slotFitHtml } from './pack-slots.js?v=faee49b7';

/** Glitch's own icons (glitch-client TSEngineAssets/src/assets/graphics, CC0). */
export const ITEM_INFO_ART = Object.freeze({
  currants: 'assets/ui/item-info/item_info_currants.png',
  pack_slot: 'assets/ui/item-info/item_info_pack_slot.png',
  durable: 'assets/ui/item-info/item_info_durable.png',
  grow_time: 'assets/ui/item-info/item_info_grow_time.png',
  use: 'assets/ui/item-info/energy_bolt.png',
  warn: 'assets/ui/item-info/info_warn.png',
  tip: 'assets/ui/item-info/info_tip.png',
  making_info: 'assets/ui/item-info/making_info.png',
  // #861: the burst behind a new item's picture (TSEngineAssets item_info_burst.swf shape 1, exported as SVG).
  burst: 'assets/ui/item-info/item_info_burst.svg',
  // Ours (Austin 2026-11-30): a vector "i" for the icon-only button, sharp at any size.
  // Austin 2027-01-01 (picked E of five looks): an open book, as it opens facts about the thing.
  info_icon: 'assets/ui/item-info/info-book.svg',
});

/** The window's words (GetInfoDialog.as, ItemInfoUI.as, TrophyGetInfoDialog.as). */
export const ITEM_INFO_TEXT = Object.freeze({
  infoButton: 'Info',
  infoTip: 'Get information.',
  ok: 'OK!',
  // ItemInfoUI.as 176, 189.
  noInfo: "Hmm, something went kind of wrong, can't seem to find information on this thing.",
  loading: 'Loading info...',
  // TrophyGetInfoDialog.as 170-171.
  noDate: 'Date acquired unknown',
  noDesc: 'No description available',
  // trophy_base verbs.examine (items/trophy_gem.js 103-111).
  examine: 'Examine',
  examineTip: 'Have a look at the trophies',
});

/**
 * Whether an extra's guard holds for the player (tools/item-info/build.mjs parseGuard shapes).
 * ctx: { skill(id), recipeKnown(id), has(cls, n), badge(id), level, energy }.
 */
export function guardHolds(guard, ctx = {}) {
  if (!guard) return true;
  const [op, a, b] = guard;
  switch (op) {
    case 'and':
      return guardHolds(a, ctx) && guardHolds(b, ctx);
    case 'not':
      return !guardHolds(a, ctx);
    case 'skill':
      return Boolean(ctx.skill?.(a));
    case 'recipe':
      return ctx.recipeKnown ? Boolean(ctx.recipeKnown(a)) : true;
    case 'has':
      return Boolean(ctx.has?.(a, b));
    case 'badge':
      return Boolean(ctx.badge?.(a));
    case 'lt':
      return (Number(ctx[a]) || 0) < Number(b);
    default:
      return false;
  }
}

/** The extras that hold now, split as ItemInfoUI drew them: type 1 warnings, the rest tips. */
export function extrasFor(rows, ctx = {}) {
  const warnings = [];
  const tips = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!guardHolds(row[2], ctx)) continue;
    (row[0] === 1 ? warnings : tips).push(row[1]);
  }
  return { warnings, tips };
}

/**
 * I1114: what stops the player using a shop's good yet, as plain words with the skill in bold: the item's
 * warnings that hold now (StoreDialog.as 548-576 marked a shelf button whose item had any). A warning about
 * the moment's energy (the Fancy Pick's tequila joke) is no reason not to buy, so it stays in the Info window.
 */
export function shopWarnings(rows, ctx = {}) {
  const lasting = (Array.isArray(rows) ? rows : []).filter((r) => !(r[2]?.[0] === 'lt' && r[2][1] === 'energy'));
  return extrasFor(lasting, ctx).warnings.map((w) => String(w).replace(/<a\b[^>]*>/g, '<b>').replace(/<\/a>/g, '</b>'));
}

/**
 * StringUtil.formatTime(sec) with its defaults (glitch-client StringUtil.as 177-224):
 * "4 mins 30 secs", "1 hour 9 mins", "2 days 3 hours".
 */
export function formatInfoTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  let secTxt = s % 60 ? `${s % 60} ${s % 60 === 1 ? 'sec' : 'secs'}` : '';
  const mins = Math.floor(s / 60) % 60;
  let minTxt = mins > 0 ? `${mins} ${mins === 1 ? 'min' : 'mins'}` : '';
  const hours = Math.floor(s / 3600) % 24;
  let hourTxt = hours > 0 ? `${hours} ${hours === 1 ? 'hour' : 'hours'}` : '';
  const days = Math.floor(s / 86400);
  let dayTxt = days > 0 ? `${days.toLocaleString('en-US')} ${days === 1 ? 'day' : 'days'}` : '';
  if (minTxt && secTxt) minTxt += ' ';
  if (hourTxt && (minTxt || secTxt)) hourTxt += ' ';
  if (dayTxt && (hourTxt || minTxt || secTxt)) dayTxt += ' ';
  return dayTxt + hourTxt + minTxt + secTxt;
}

/** ItemInfoUI.as 216-223: base_cost is an int there, so a fraction of a currant is none. */
export function worthHtml(baseCost, maxStack) {
  const cost = Math.trunc(Number(baseCost) || 0);
  if (cost > 0) return `Worth about <b>${cost.toLocaleString('en-US')} ${cost !== 1 ? 'currants' : 'currant'}</b>`;
  if (Number(maxStack) > 0) return 'Vendors will not buy this item';
  return '';
}

/** ItemInfoUI.as 229-231. */
export function durableHtml(wear) {
  const n = Math.trunc(Number(wear) || 0);
  return n > 0 ? `Durable for around <b>${n.toLocaleString('en-US')}</b> units of wear` : '';
}

/** ItemInfoUI.as 233-235. */
export function growHtml(sec) {
  const n = Math.floor(Number(sec) || 0);
  return n > 0 ? `Takes around <b>${formatInfoTime(n)}</b> to fully grow` : '';
}

/**
 * The use row: food_eat_tooltip and drink_get_tooltip's words (see the header). `use` is
 * inventory.js getItemUseInfo's answer; `bonusImg` a food's variety bonus now (js/food.js).
 */
export function useHtml(use, { bonusImg = 0 } = {}) {
  if (!use?.usable) return '';
  const fx = use.effects || {};
  const energy = Math.round(Number(fx.energy) || 0);
  const mood = Math.round(Number(fx.mood) || 0);
  const xp = Math.round(Number(fx.xp) || 0);
  if (use.kind === 'drink') {
    let txt;
    if (mood && energy) txt = `Gives <b>${mood} mood</b> &amp; <b>${energy} energy</b>`;
    else if (mood) txt = `Gives <b>${mood} mood</b>`;
    else if (energy) txt = `Gives <b>${energy} energy</b>`;
    else if (!xp) return '';
    else txt = 'Gives';
    // drink_xp (orange_juice.js classProps): the tooltip left it out; ours.
    if (xp) txt += `${txt === 'Gives' ? ' ' : ' &amp; '}<b>${xp} iMG</b>`;
    return txt;
  }
  if (!energy && !mood) return '';
  let txt = energy ? `Eating gives <b>${energy} energy</b>` : `Eating gives <b>${mood} mood</b>`;
  if (energy && mood) txt += ` and <b>${mood} mood</b>`;
  const img = Math.round(Number(bonusImg) || 0);
  if (img > 0) txt += ` and <b>${img} iMG</b>`;
  return txt;
}

/**
 * The card for one item class. Everything about the remake comes in through `src`:
 *   desc, baseCost, stackMax (catalog), extras (item-info.json rows), ctx (guards),
 *   wear (a tool's capacity), growSec (a seed's time to grow here), use, bonusImg, opens (a door
 *   key's "Opens:" line, js/door-key-opens.js, shown after the description; ours, #1040).
 * Returns { body, opens, warnings, tips, rows: [{ kind, html }] }.
 */
export function itemInfoCard(cls, src = {}) {
  const catalog = src.catalog || null;
  const body = String(src.desc || '').trim();
  const { warnings, tips } = extrasFor(src.extras, src.ctx);
  const rows = [];
  const slot = slotFitHtml(cls, catalog);
  const worth = worthHtml(src.baseCost, slot ? 1 : 0);
  if (worth) rows.push({ kind: 'currants', html: worth });
  if (slot) rows.push({ kind: 'pack_slot', html: slot });
  const durable = durableHtml(src.wear);
  if (durable) rows.push({ kind: 'durable', html: durable });
  const grow = growHtml(src.growSec);
  if (grow) rows.push({ kind: 'grow_time', html: grow });
  const use = useHtml(src.use, { bonusImg: src.bonusImg });
  if (use) rows.push({ kind: 'use', html: use });
  return { body, opens: String(src.opens || '').trim(), warnings, tips, rows };
}

/**
 * The trophy card (TrophyGetInfoDialog.as 136-190): its description, when it came, and the
 * collection's pieces (items/item.js 778-807 trophy_items: the collection badge's in_inventory
 * classes, with the Musicblocks' tune to play).
 */
export function trophyInfoCard({ desc = '', date = '', pieces = [] } = {}) {
  return {
    body: String(desc || '').trim() || ITEM_INFO_TEXT.noDesc,
    date: String(date || '').trim() || ITEM_INFO_TEXT.noDate,
    pieces: pieces.filter((p) => p?.classTsid).map((p) => ({ classTsid: p.classTsid, label: p.label || p.classTsid, sound: p.sound || '' })),
  };
}
