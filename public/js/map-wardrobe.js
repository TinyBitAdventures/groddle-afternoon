/**
 * COMMUNITY MAPS: the clothes a map lends (Austin 2026-12-22: "Can we tie the 2 systems together? Like a person
 * uses Claude to generate a bunch of clothing which is also useable within a community map?"). A map's zone may
 * hold outfit drawings (js/outfit-rules.js); something on the map, a costume rack or a zookeeper, offers one
 * (a creature's verb with `wear`), and the visitor's own Glitch wears it over their clothes until they take it
 * off or leave. It is only ever drawn: a visit changes nothing in a saved game, and nothing goes in a pack.
 *
 * js/builder/draft-play.js hands the map's wardrobe over; features/map-creatures-feature.js answers the verb;
 * game.js draws the player with outfitLook() (its own look only) and paints again on onOutfitChange.
 */
import { drawnArticle, normalizeDrawnRecord, readOutfit } from './outfit-svg.js?v=d3925df4';
import { registerCustomArticle } from './avatar-compositor.js?v=bf0d5537';
import { OUTFIT_ID, outfitRefusal, WARDROBE_LIMITS } from './outfit-rules.js?v=4cd223b2';

const outfits = new Map();
let worn = '';
let onChange = null;

/** The map's outfits for this play (null or [] clears). Answers the ids that can be worn. */
export function setMapWardrobe(list, { map = 'map', register = registerCustomArticle } = {}) {
  outfits.clear();
  worn = '';
  for (const o of (Array.isArray(list) ? list : []).slice(0, WARDROBE_LIMITS.outfits)) {
    if (!OUTFIT_ID.test(String(o?.id || '')) || outfits.has(o.id) || outfitRefusal(o.svg)) continue;
    const got = readOutfit(o.svg);
    if (!got.ok) continue;
    const pieces = got.pieces.map((p, i) => normalizeDrawnRecord({ ...p, id: `${map}_${o.id}_${i}` })).filter(Boolean).map(drawnArticle);
    for (const a of pieces) register(a.name, { data: a.data, source: a.source });
    if (pieces.length) outfits.set(o.id, Object.freeze({ id: o.id, name: String(o.name || got.name).trim().slice(0, WARDROBE_LIMITS.name) || got.name, pieces }));
  }
  return [...outfits.keys()];
}

export const mapOutfit = (id) => outfits.get(String(id || '')) || null;
export const wornOutfit = () => mapOutfit(worn);
/** game.js: called when the outfit worn changes. */
export function onOutfitChange(fn) { onChange = fn; }

/** Put one of the map's outfits on, or ('' or the one worn already) take it off. Answers what is worn now, or null. */
export function wearOutfit(id) {
  const next = id && id !== worn && outfits.has(id) ? id : '';
  if (next !== worn) { worn = next; onChange?.(wornOutfit()); }
  return wornOutfit();
}

/** PURE but for what is worn: a resolved look (avatar-looks.js) with the outfit over it, or the look itself. */
export function outfitLook(look, outfit = wornOutfit()) {
  if (!outfit) return look;
  const next = { ...(look?.outfit || {}) };
  // A whole outfit goes on by itself: a coat over an astronaut's armour would hide it.
  if (outfit.pieces.length > 2) for (const slot of ['coat', 'necklace', 'gloves', 'bracelet']) delete next[slot];
  for (const a of outfit.pieces) for (const slot of a.clears) delete next[slot];
  for (const a of outfit.pieces) next[a.type] = a.outfitEntry;
  return { ...look, outfit: next };
}
