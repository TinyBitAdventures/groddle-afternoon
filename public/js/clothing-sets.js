/**
 * Saved clothing sets ("Saved outfits"): clothing-only snapshots that swap
 * your clothes without changing your face, hair, skin, or facial proportions.
 *
 * Original Glitch split clothing slots (config_base.js clothing_slots:
 * hat, coat, shirt, pants, dress, skirt, shoes) from face slots (eyes, ears,
 * nose, mouth, hair, skin/hair colors, scaling), and its Your Looks
 * (ImaginationYourLooksUI.as, js/your-looks.js) auto-saved full avatars after
 * 5 minutes worn. Saved outfits extends that with intentional, named,
 * clothing-only sets you can switch in one click or with /clothing <N|name>
 * (or /outfit <N|name>).
 *
 * Pure rules only (no DOM). The feature slice lives in the character save at
 * systems.features['clothing-sets'] (features/clothing-sets-feature.js).
 */
import { normalizeVectorFields } from './avatar-looks.js?v=5375d90f';

/** Glitch's 7 clothing slots (glitch-GameServerJS config_base.js clothing_slots), glasses (ours, #1741) and the bracelet it never gave one (I325). */
export const CLOTHING_TYPES = Object.freeze(['hat', 'glasses', 'bracelet', 'coat', 'shirt', 'pants', 'dress', 'skirt', 'shoes']);
const CLOTHING_SET = new Set(CLOTHING_TYPES);
/** Slots the default look leaves empty: one taken off is the same as one never worn, so an outfit saved before the slot existed still matches. */
const EMPTY_BY_DEFAULT = new Set(['glasses', 'bracelet']);

/** Exact 6 face, hair & makeup article slots (complement of CLOTHING_TYPES in LOOK_TYPES). */
export const FACE_LOOK_TYPES = Object.freeze(['hair', 'eyes', 'mouth', 'nose', 'ears', 'lines']);
const FACE_LOOK_SET = new Set(FACE_LOOK_TYPES);

/** Maximum saved outfits per character (20 sets fit in ~3 KB of save JSON). */
export const CLOTHING_SETS_MAX = 20;
/** Maximum saved facial/hair/makeup looks per character (#1383). */
export const FACE_LOOKS_MAX = 20;
/** Maximum length of an outfit's or look's custom name. */
export const CLOTHING_SET_NAME_MAX = 24;
export const CLOTHING_SETS_VERSION = 1;

export const CLOTHING_SETS_TEXT = Object.freeze({
  title: 'Saved outfits',
  subtitle: 'Your clothes (hat, glasses, bracelet, coat, top, bottom, shoes), each shown with the look picked below. Click one to wear it. Type /clothing 1 in chat to switch anytime.',
  count: (n, max = CLOTHING_SETS_MAX) => `${n} / ${max}`,
  empty: 'No saved outfits yet. Put together an outfit and click Save outfit at the top, or type /clothing save in chat.',
  namePlaceholder: 'Outfit name (optional)',
  saveButton: 'Save outfit',
  // I736: one button for all of it (asked during the Nekkid Feat).
  takeOffButton: 'Take everything off',
  takeOffTip: 'Take off your hat, glasses, bracelet, coat, top, bottom and shoes. Your face and hair stay. Click Wear to keep it',
  takeOffNothing: 'You have nothing on',
  wearingBadge: 'Wearing',
  wearTip: (label, num) => `Wear ${label} (/clothing ${num})`,
  updateButton: 'Update',
  updateTip: (label) => `Update ${label} with your current clothes`,
  renameButton: 'Rename',
  renameTip: (label) => `Rename ${label}`,
  removeButton: 'Remove',
  removeTip: (label) => `Remove ${label}`,
  moveLeftTip: 'Move earlier in list',
  moveRightTip: 'Move later in list',
  confirmTitle: (label) => `Remove "${label}"?`,
  confirmText: 'This deletes the saved outfit slot. Your other outfits will stay saved.',
  confirmNo: 'Cancel',
  confirmYes: 'Remove outfit',
  full: `You already have ${CLOTHING_SETS_MAX} saved outfits. Remove or update one first.`,
  saved: (label, num) => `Saved outfit #${num}: ${label}. Type /clothing ${num} to wear it.`,
  updated: (label, num) => `Updated outfit #${num}: ${label}.`,
  renamed: (label, num) => `Renamed outfit #${num} to ${label}.`,
  removed: (label) => `Removed outfit: ${label}.`,
  worn: (label) => `Changed into ${label}.`,
  notFound: (query) => `No saved outfit matching "${query}". Type /clothing to see your list.`,
  listEmpty: 'You have no saved outfits yet. Save one in the Character builder (L) or type /clothing save [name].',
  listHead: 'Your saved outfits (type /clothing <number or name> to wear):',
  listFooter: 'Type /clothing save [name] to save what you are wearing.',
  // I706 (Austin 2026-12-21: "some parts need to be in both. Like hair"): an outfit may keep its own hair.
  hairButton: 'Hair',
  hairTipOn: (label) => `${label} keeps the hair it was saved with. Click to use the look's hair instead`,
  hairTipOff: (label) => `Keep the hair ${label} was saved with`,
  hairBadge: 'Own hair',
  wornWith: (label, look) => `Changed into ${label} with ${look}.`,
  noLook: 'your current look',
});

/** #1383 (I508): copy for Saved Looks (Face, Hair & Makeup) beside Saved Outfits. */
export const FACE_LOOKS_TEXT = Object.freeze({
  tabOutfits: 'Saved outfits',
  tabLooks: 'Saved looks',
  title: 'Saved looks',
  subtitle: 'Your face, hair and skin. Click one to see it on every outfit above, or Wear to put it on now.',
  count: (n, max = FACE_LOOKS_MAX) => `${n} / ${max}`,
  empty: 'No saved looks yet. Make a face, hair and skin you like and click Save look at the top.',
  namePlaceholder: 'Look name (e.g. Base face)',
  saveButton: 'Save look',
  wearingBadge: 'Active',
  wearTip: (label) => `Apply ${label} (face, hair & makeup only)`,
  updateButton: 'Update',
  updateTip: (label) => `Update ${label} with your current face, hair & makeup`,
  renameButton: 'Rename',
  renameTip: (label) => `Rename ${label}`,
  removeButton: 'Remove',
  removeTip: (label) => `Remove ${label}`,
  moveLeftTip: 'Move earlier in list',
  moveRightTip: 'Move later in list',
  confirmTitle: (label) => `Remove "${label}"?`,
  confirmText: 'This deletes the saved look slot. Your other saved looks and outfits will stay saved.',
  confirmNo: 'Cancel',
  confirmYes: 'Remove look',
  full: `You already have ${FACE_LOOKS_MAX} saved looks. Remove or update one first.`,
  saved: (label, num) => `Saved look #${num}: ${label}.`,
  updated: (label, num) => `Updated look #${num}: ${label}.`,
  renamed: (label, num) => `Renamed look #${num} to ${label}.`,
  removed: (label) => `Removed look: ${label}.`,
  worn: (label) => `Switched look to ${label}.`,
  // I706: a look picked is shown on every outfit; Wear puts it on.
  showTip: (label) => `Show ${label} on every outfit above`,
  hideTip: (label) => `${label} is shown on the outfits. Click to show your current look instead`,
  showingBadge: 'Showing',
  wearButton: 'Wear',
  wearButtonTip: (label) => `Wear ${label} now (face, hair and skin only)`,
  dressLabel: 'Shown in',
  dressNone: 'No outfit',
  dressWorn: 'What you have on',
});

function finite(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function sorted(value) {
  if (Array.isArray(value)) return value.map(sorted);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map((k) => [k, sorted(value[k])]));
}

/** Clean a user-supplied outfit name (single line, trimmed, capped). */
export function sanitizeOutfitName(raw) {
  const cleaned = String(raw ?? '')
    .replace(/[\r\n\t\x00-\x1f\x7f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, CLOTHING_SET_NAME_MAX).trim();
}

/** PURE: extract only the clothing slots (+ their colourways & tints) from a vector look. */
export function extractClothing(vector) {
  const norm = normalizeVectorFields(vector && typeof vector === 'object' ? vector : {});
  const outfit = {};
  const variant = {};
  const tint = {};
  for (const type of CLOTHING_TYPES) {
    if (norm.outfit[type] !== undefined) outfit[type] = norm.outfit[type];
    if (norm.variant[type] !== undefined) variant[type] = norm.variant[type];
    if (norm.tint[type] !== undefined) tint[type] = norm.tint[type];
  }
  const out = { outfit };
  if (Object.keys(variant).length) out.variant = variant;
  if (Object.keys(tint).length) out.tint = tint;
  return sorted(out);
}

/**
 * #2056 / #2074 (Austin's pick A, 2026-12-29): the Made for you piece an outfit was saved with
 * (js/made-for-you.js; a Lab coat's number too), 0 for none. An outfit saved before it was kept has
 * no `made` at all: wearing it leaves the piece as it is, and Update records one.
 */
export const outfitMade = (v) => (Number.isSafeInteger(v) && v > 0 ? v : 0);

/** PURE: whether saved outfit `set` is what `vector` and the Made for you piece `made` have on (an old outfit: its clothes alone). */
export function outfitWorn(set, vector, made = 0) {
  return clothingKey(set?.clothes || {}) === clothingKey(vector) && (set?.made === undefined || set.made === outfitMade(made));
}

/** PURE: stable canonical key for comparing two clothing sets. */
export function clothingKey(clothes) {
  const c = extractClothing(clothes);
  for (const type of EMPTY_BY_DEFAULT) if (c.outfit[type] === 'none') delete c.outfit[type];
  return JSON.stringify(c);
}

/**
 * PURE: merge a saved clothing set onto `baseVector`, replacing ONLY the
 * clothing slots (+ their variants & tints) and preserving every face, hair,
 * skin, and facial-dimension field untouched.
 */
export function applyClothing(baseVector, clothes) {
  const base = normalizeVectorFields(baseVector && typeof baseVector === 'object' ? baseVector : {});
  const c = extractClothing(clothes);
  const outfit = {};
  const variant = {};
  const tint = {};
  for (const [k, v] of Object.entries(base.outfit)) if (!CLOTHING_SET.has(k)) outfit[k] = v;
  for (const [k, v] of Object.entries(base.variant)) if (!CLOTHING_SET.has(k)) variant[k] = v;
  for (const [k, v] of Object.entries(base.tint)) if (!CLOTHING_SET.has(k)) tint[k] = v;
  for (const type of CLOTHING_TYPES) {
    if (c.outfit?.[type] !== undefined) outfit[type] = c.outfit[type];
    if (c.variant?.[type] !== undefined) variant[type] = c.variant[type];
    if (c.tint?.[type] !== undefined) tint[type] = c.tint[type];
  }
  const next = { ...base, outfit, variant, tint };
  return normalizeVectorFields(next);
}

/** I736: no clothes at all. A slot left out falls back to the catalog's default clothes, so each says 'none'. */
export const NO_CLOTHES = Object.freeze({ outfit: Object.freeze(Object.fromEntries(CLOTHING_TYPES.map((t) => [t, 'none']))) });

/** PURE (I736): `baseVector` with every piece of clothing off; face, hair and skin stay. */
export function takeOffClothes(baseVector) {
  return applyClothing(baseVector, NO_CLOTHES);
}

/** I706: the hair an outfit may keep (its style, colourway and tint, and the hair colour). */
export function extractOutfitHair(vector) {
  const norm = normalizeVectorFields(vector && typeof vector === 'object' ? vector : {});
  const out = { outfit: {} };
  if (norm.outfit.hair !== undefined) out.outfit.hair = norm.outfit.hair;
  if (norm.variant.hair !== undefined) out.variant = { hair: norm.variant.hair };
  if (norm.tint.hair !== undefined) out.tint = { hair: norm.tint.hair };
  if (norm.hairColor !== undefined) out.hairColor = norm.hairColor;
  if (norm.hairTint !== undefined) out.hairTint = norm.hairTint;
  return sorted(out);
}

/** PURE (I706): `baseVector` with the hair of `hair` (extractOutfitHair's fields) in place of its own. */
export function applyOutfitHair(baseVector, hair) {
  const base = normalizeVectorFields(baseVector && typeof baseVector === 'object' ? baseVector : {});
  if (!hair || typeof hair !== 'object') return base;
  const h = extractOutfitHair(hair);
  const next = { ...base, outfit: { ...base.outfit }, variant: { ...base.variant }, tint: { ...base.tint } };
  delete next.outfit.hair;
  delete next.variant.hair;
  delete next.tint.hair;
  delete next.hairColor;
  delete next.hairTint;
  if (h.outfit.hair !== undefined) next.outfit.hair = h.outfit.hair;
  if (h.variant?.hair !== undefined) next.variant.hair = h.variant.hair;
  if (h.tint?.hair !== undefined) next.tint.hair = h.tint.hair;
  if (h.hairColor !== undefined) next.hairColor = h.hairColor;
  if (h.hairTint !== undefined) next.hairTint = h.hairTint;
  return normalizeVectorFields(next);
}

/**
 * PURE (I706): wear a saved outfit over `baseVector`: its clothes, and its own hair when it keeps it
 * (withHair; Austin 2026-12-21: "some parts need to be in both. Like hair might need to change").
 */
export function applyOutfit(baseVector, set) {
  const v = applyClothing(baseVector, set?.clothes || {});
  return set?.withHair && set.hair ? applyOutfitHair(v, set.hair) : v;
}

/** PURE: display name for slot `index` (0-based). */
export function outfitDisplayName(set, index) {
  const custom = sanitizeOutfitName(set?.name);
  return custom || `Outfit ${index + 1}`;
}

/**
 * PURE (#1383): extract only facial, hair, skin, and makeup properties from a
 * vector look (eyes, mouth, nose, ears, hair + their colourways/tints, skin &
 * hair colours/tints, and facial proportions), leaving every clothing slot out.
 */
export function extractFaceLook(vector) {
  const norm = normalizeVectorFields(vector && typeof vector === 'object' ? vector : {});
  const outfit = {};
  const variant = {};
  const tint = {};
  for (const type of FACE_LOOK_TYPES) {
    if (norm.outfit[type] !== undefined) outfit[type] = norm.outfit[type];
    if (norm.variant[type] !== undefined) variant[type] = norm.variant[type];
    if (norm.tint[type] !== undefined) tint[type] = norm.tint[type];
  }
  const out = { outfit };
  if (Object.keys(variant).length) out.variant = variant;
  if (Object.keys(tint).length) out.tint = tint;
  if (norm.skinColor !== undefined) out.skinColor = norm.skinColor;
  if (norm.hairColor !== undefined) out.hairColor = norm.hairColor;
  if (norm.skinTint !== undefined) out.skinTint = norm.skinTint;
  if (norm.hairTint !== undefined) out.hairTint = norm.hairTint;
  if (norm.face && Object.keys(norm.face).length) out.face = { ...norm.face };
  return sorted(out);
}

/** PURE (#1383): stable canonical key for comparing two saved face/hair/makeup looks. */
export function faceLookKey(look) {
  return JSON.stringify(extractFaceLook(look));
}

/**
 * PURE (#1383): merge a saved face/hair/makeup look onto `baseVector`, replacing
 * ONLY facial/hair/makeup fields and preserving every clothing slot (+ their
 * variants and tints) untouched.
 */
export function applyFaceLook(baseVector, look) {
  const base = normalizeVectorFields(baseVector && typeof baseVector === 'object' ? baseVector : {});
  const f = extractFaceLook(look);
  const outfit = {};
  const variant = {};
  const tint = {};
  for (const [k, v] of Object.entries(base.outfit)) if (!FACE_LOOK_SET.has(k)) outfit[k] = v;
  for (const [k, v] of Object.entries(base.variant)) if (!FACE_LOOK_SET.has(k)) variant[k] = v;
  for (const [k, v] of Object.entries(base.tint)) if (!FACE_LOOK_SET.has(k)) tint[k] = v;
  for (const type of FACE_LOOK_TYPES) {
    if (f.outfit?.[type] !== undefined) outfit[type] = f.outfit[type];
    if (f.variant?.[type] !== undefined) variant[type] = f.variant[type];
    if (f.tint?.[type] !== undefined) tint[type] = f.tint[type];
  }
  const next = { outfit, variant, tint, face: f.face ? { ...f.face } : {} };
  if (f.skinColor !== undefined) next.skinColor = f.skinColor;
  if (f.hairColor !== undefined) next.hairColor = f.hairColor;
  if (f.skinTint !== undefined) next.skinTint = f.skinTint;
  if (f.hairTint !== undefined) next.hairTint = f.hairTint;
  return normalizeVectorFields(next);
}

/** PURE (#1383): display name for a saved look at 0-based `index`. */
export function faceLookDisplayName(entry, index) {
  const custom = sanitizeOutfitName(entry?.name);
  return custom || `Look ${index + 1}`;
}

/** PURE: an empty record (saved outfits + saved looks). */
export function createClothingSets() {
  return { v: CLOTHING_SETS_VERSION, sets: [], looks: [], show: { look: '', dress: '' } };
}

/** PURE: normalize a saved record safely (outfits + facial/hair/makeup looks). */
export function normalizeClothingSets(seed) {
  const out = createClothingSets();
  if (!seed || typeof seed !== 'object') return out;
  const raw = Array.isArray(seed.sets) ? seed.sets : [];
  let seq = 1;
  const seenIds = new Set();
  for (const entry of raw) {
    if (out.sets.length >= CLOTHING_SETS_MAX) break;
    if (!entry || typeof entry !== 'object') continue;
    const rawClothes = entry.clothes && typeof entry.clothes === 'object' ? entry.clothes : entry;
    const clothes = extractClothing(rawClothes);
    let id = typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim().slice(0, 32) : '';
    while (!id || seenIds.has(id)) id = `s${seq++}`;
    seenIds.add(id);
    const set = {
      id,
      name: sanitizeOutfitName(entry.name),
      clothes,
      at: Math.max(0, Math.floor(finite(entry.at, 0))),
    };
    // #2056: the Made for you piece it goes with (0: none); left out on an outfit saved before.
    if (entry.made !== undefined) set.made = outfitMade(entry.made);
    // I706: the hair it was saved with, and whether it wears it.
    if (entry.hair && typeof entry.hair === 'object') {
      set.hair = extractOutfitHair(entry.hair);
      if (entry.withHair === true) set.withHair = true;
    }
    out.sets.push(set);
  }
  const rawLooks = Array.isArray(seed.looks) ? seed.looks : [];
  let lseq = 1;
  const seenLookIds = new Set();
  for (const entry of rawLooks) {
    if (out.looks.length >= FACE_LOOKS_MAX) break;
    if (!entry || typeof entry !== 'object') continue;
    const rawLook = entry.look && typeof entry.look === 'object' ? entry.look : entry;
    const look = extractFaceLook(rawLook);
    let id = typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim().slice(0, 32) : '';
    while (!id || seenLookIds.has(id)) id = `l${lseq++}`;
    seenLookIds.add(id);
    out.looks.push({
      id,
      name: sanitizeOutfitName(entry.name),
      look,
      at: Math.max(0, Math.floor(finite(entry.at, 0))),
    });
  }
  // I706: which saved look the outfits are shown with ('' your current look), and which saved outfit the
  // looks are shown in ('' the clothes you have on, 'none' no outfit).
  const show = seed.show && typeof seed.show === 'object' ? seed.show : {};
  if (typeof show.look === 'string' && out.looks.some((l) => l.id === show.look)) out.show.look = show.look;
  if (show.dress === 'none' || (typeof show.dress === 'string' && out.sets.some((x) => x.id === show.dress))) out.show.dress = show.dress;
  return out;
}

/**
 * PURE (#1892): whether the saved outfits and saved looks already hold `vector`: a saved look (its face, hair and
 * skin) in a saved outfit's clothes is what it has on. `keyOf`: js/your-looks.js wornKey, what is worn as one string.
 */
export function isLookSaved(state, vector, keyOf) {
  const looks = state?.looks || [];
  if (!looks.length || !state?.sets?.length) return false;
  const key = keyOf(vector);
  return state.sets.some((set) => keyOf(applyClothing(vector, set.clothes)) === key
    && looks.some((l) => keyOf(applyOutfit(applyFaceLook(vector, l.look), set)) === key));
}

/** PURE (I706): the saved look shown on the outfits, or null for your current look. */
export function shownLook(state) {
  const id = state?.show?.look || '';
  return (state?.looks || []).find((l) => l.id === id) || null;
}

/** I706: show the saved look `id` on every outfit ('' or an unknown id: your current look). */
export function setShownLook(state, id) {
  if (!state.show) state.show = { look: '', dress: '' };
  state.show.look = (state.looks || []).some((l) => l.id === id) ? id : '';
  return state.show.look;
}

/** I706: dress every saved look in the saved outfit `id` ('none': no outfit; '': the clothes you have on). */
export function setLookDress(state, id) {
  if (!state.show) state.show = { look: '', dress: '' };
  state.show.dress = id === 'none' || state.sets.some((x) => x.id === id) ? id : '';
  return state.show.dress;
}

/**
 * PURE (I706): the picture of saved outfit `set` (the shown look's face, hair and skin, else `current`'s)
 * and of saved look `entry` (dressed as setLookDress says), so neither row changes as you try things on.
 */
export function outfitPreview(state, set, current) {
  const look = shownLook(state);
  return applyOutfit(look ? applyFaceLook(current, look.look) : current, set);
}

export function lookPreview(state, entry, current) {
  const dress = state?.show?.dress || '';
  const set = dress && dress !== 'none' ? state.sets.find((x) => x.id === dress) : null;
  let base = current;
  if (dress === 'none') base = takeOffClothes(current);
  else if (set) base = applyClothing(current, set.clothes);
  // The look's own hair wins here, even under an outfit that keeps its own.
  return applyFaceLook(base, entry.look);
}

/** I706: an outfit wears the hair it was saved with (on), or the look's (off). */
export function setOutfitHair(state, index, on) {
  if (!Number.isInteger(index) || index < 0 || index >= state.sets.length) return { ok: false, reason: 'missing' };
  const set = state.sets[index];
  if (on && !set.hair) return { ok: false, reason: 'no-hair' };
  if (on) set.withHair = true;
  else delete set.withHair;
  return { ok: true, index, set };
}

function nextId(state, now) {
  const used = new Set(state.sets.map((s) => s.id));
  let n = state.sets.length + 1;
  let id = `s${now.toString(36)}_${n}`;
  while (used.has(id)) {
    n += 1;
    id = `s${now.toString(36)}_${n}`;
  }
  return id;
}

/** Append a new clothing set from `vector`, with the Made for you piece `made` worn (0: none). */
export function saveClothingSet(state, vector, name = '', now = Date.now(), made = 0) {
  if (state.sets.length >= CLOTHING_SETS_MAX) return { ok: false, reason: 'full' };
  const set = {
    id: nextId(state, Math.max(0, Math.floor(finite(now, 0)))),
    name: sanitizeOutfitName(name),
    clothes: extractClothing(vector),
    // I706: kept for an outfit that wears its own hair (setOutfitHair).
    hair: extractOutfitHair(vector),
    made: outfitMade(made),
    at: Math.max(0, Math.floor(finite(now, 0))),
  };
  state.sets.push(set);
  return { ok: true, index: state.sets.length - 1, set };
}

/** Overwrite the clothes (and Made for you piece) of an existing set at 0-based `index`, keeping its name and slot. */
export function overwriteClothingSet(state, index, vector, now = Date.now(), made = 0) {
  if (!Number.isInteger(index) || index < 0 || index >= state.sets.length) return { ok: false, reason: 'missing' };
  const set = state.sets[index];
  set.clothes = extractClothing(vector);
  set.hair = extractOutfitHair(vector);
  set.made = outfitMade(made);
  set.at = Math.max(0, Math.floor(finite(now, 0)));
  return { ok: true, index, set };
}

/** Rename an existing set at 0-based `index`. */
export function renameClothingSet(state, index, name) {
  if (!Number.isInteger(index) || index < 0 || index >= state.sets.length) return { ok: false, reason: 'missing' };
  const set = state.sets[index];
  set.name = sanitizeOutfitName(name);
  return { ok: true, index, set };
}

/** Reorder a set from `fromIndex` to `toIndex` (0-based). */
export function moveClothingSet(state, fromIndex, toIndex) {
  const len = state.sets.length;
  if (!Number.isInteger(fromIndex) || !Number.isInteger(toIndex)) return false;
  if (fromIndex < 0 || fromIndex >= len || toIndex < 0 || toIndex >= len || fromIndex === toIndex) return false;
  const [moved] = state.sets.splice(fromIndex, 1);
  state.sets.splice(toIndex, 0, moved);
  return true;
}

/** Remove the set at 0-based `index`. */
export function removeClothingSet(state, index) {
  if (!Number.isInteger(index) || index < 0 || index >= state.sets.length) return null;
  const gone = state.sets.splice(index, 1)[0] || null;
  if (gone && state.show?.dress === gone.id) state.show.dress = '';
  return gone;
}

function ensureLooksList(state) {
  if (!Array.isArray(state.looks)) state.looks = [];
  return state.looks;
}

function nextLookId(state, now) {
  const looks = ensureLooksList(state);
  const used = new Set(looks.map((l) => l.id));
  let n = looks.length + 1;
  let id = `l${now.toString(36)}_${n}`;
  while (used.has(id)) {
    n += 1;
    id = `l${now.toString(36)}_${n}`;
  }
  return id;
}

/** Append a new saved face/hair/makeup look from `vector` (#1383). */
export function saveFaceLook(state, vector, name = '', now = Date.now()) {
  const looks = ensureLooksList(state);
  if (looks.length >= FACE_LOOKS_MAX) return { ok: false, reason: 'full' };
  const ts = Math.max(0, Math.floor(finite(now, 0)));
  const entry = {
    id: nextLookId(state, ts),
    name: sanitizeOutfitName(name),
    look: extractFaceLook(vector),
    at: ts,
  };
  looks.push(entry);
  return { ok: true, index: looks.length - 1, entry };
}

/** Overwrite the face/hair/makeup look at 0-based `index`, keeping its name and slot (#1383). */
export function overwriteFaceLook(state, index, vector, now = Date.now()) {
  const looks = ensureLooksList(state);
  if (!Number.isInteger(index) || index < 0 || index >= looks.length) return { ok: false, reason: 'missing' };
  const entry = looks[index];
  entry.look = extractFaceLook(vector);
  entry.at = Math.max(0, Math.floor(finite(now, 0)));
  return { ok: true, index, entry };
}

/** Rename an existing saved look at 0-based `index` (#1383). */
export function renameFaceLook(state, index, name) {
  const looks = ensureLooksList(state);
  if (!Number.isInteger(index) || index < 0 || index >= looks.length) return { ok: false, reason: 'missing' };
  const entry = looks[index];
  entry.name = sanitizeOutfitName(name);
  return { ok: true, index, entry };
}

/** Reorder a saved look from `fromIndex` to `toIndex` (0-based) (#1383). */
export function moveFaceLook(state, fromIndex, toIndex) {
  const looks = ensureLooksList(state);
  const len = looks.length;
  if (!Number.isInteger(fromIndex) || !Number.isInteger(toIndex)) return false;
  if (fromIndex < 0 || fromIndex >= len || toIndex < 0 || toIndex >= len || fromIndex === toIndex) return false;
  const [moved] = looks.splice(fromIndex, 1);
  looks.splice(toIndex, 0, moved);
  return true;
}

/** Remove the saved look at 0-based `index` (#1383). */
export function removeFaceLook(state, index) {
  const looks = ensureLooksList(state);
  if (!Number.isInteger(index) || index < 0 || index >= looks.length) return null;
  const gone = looks.splice(index, 1)[0] || null;
  if (gone && state.show?.look === gone.id) state.show.look = '';
  return gone;
}

/** Find a saved look by 1-based slot number or name (exact then prefix) (#1383). */
export function findFaceLook(state, query) {
  const looks = state?.looks || [];
  const q = sanitizeOutfitName(query);
  if (!q || !looks.length) return null;
  if (/^\d+$/.test(q)) {
    const num = Number(q);
    if (Number.isInteger(num) && num >= 1 && num <= looks.length) {
      return { index: num - 1, entry: looks[num - 1] };
    }
    return null;
  }
  const low = q.toLowerCase();
  for (let i = 0; i < looks.length; i += 1) {
    const entry = looks[i];
    if (entry.name && entry.name.toLowerCase() === low) return { index: i, entry };
    if (faceLookDisplayName(entry, i).toLowerCase() === low) return { index: i, entry };
  }
  for (let i = 0; i < looks.length; i += 1) {
    const entry = looks[i];
    if (entry.name && entry.name.toLowerCase().startsWith(low)) return { index: i, entry };
  }
  return null;
}

/**
 * Find a saved set by 1-based slot number ("1", "2") or by name
 * (case-insensitive exact match first, then case-insensitive prefix match).
 */
export function findClothingSet(state, query) {
  const q = sanitizeOutfitName(query);
  if (!q || !state?.sets?.length) return null;
  if (/^\d+$/.test(q)) {
    const num = Number(q);
    if (Number.isInteger(num) && num >= 1 && num <= state.sets.length) {
      return { index: num - 1, set: state.sets[num - 1] };
    }
    return null;
  }
  const low = q.toLowerCase();
  for (let i = 0; i < state.sets.length; i += 1) {
    const set = state.sets[i];
    if (set.name && set.name.toLowerCase() === low) return { index: i, set };
    if (outfitDisplayName(set, i).toLowerCase() === low) return { index: i, set };
  }
  for (let i = 0; i < state.sets.length; i += 1) {
    const set = state.sets[i];
    if (set.name && set.name.toLowerCase().startsWith(low)) return { index: i, set };
  }
  return null;
}

/**
 * Parse a `/clothing ...` or `/outfit ...` slash command line.
 * Returns null if the line is not a clothing command, otherwise:
 *   { action: 'list' }
 *   { action: 'save', name }
 *   { action: 'wear', query }
 */
export function parseClothingCommand(text) {
  const trimmed = String(text ?? '').trim();
  const m = /^\/(?:clothing|outfit)(?:\s+(.*))?$/i.exec(trimmed);
  if (!m) return null;
  const rest = (m[1] || '').trim();
  if (!rest || /^list$/i.test(rest)) return { action: 'list' };
  const saveMatch = /^save(?:\s+(.*))?$/i.exec(rest);
  if (saveMatch) return { action: 'save', name: sanitizeOutfitName(saveMatch[1] || '') };
  return { action: 'wear', query: rest };
}

/** Format the chat/activity list for `/clothing` (with no arguments). */
export function clothingListLines(state, currentVector = null, made = 0) {
  const sets = state?.sets || [];
  if (!sets.length) return [CLOTHING_SETS_TEXT.listEmpty];
  const lines = [CLOTHING_SETS_TEXT.listHead];
  sets.forEach((set, i) => {
    const label = outfitDisplayName(set, i);
    const active = currentVector && outfitWorn(set, currentVector, made) ? ' (wearing)' : '';
    lines.push(`${i + 1}. ${label}${active}`);
  });
  lines.push(CLOTHING_SETS_TEXT.listFooter);
  return lines;
}
