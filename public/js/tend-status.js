/**
 * Tend-verb bubbles: the small pill over an animal or tree that names the one thing it wants
 * from you now (Feed, Pet, Water, Massage, Milk, Squeeze, Nibble), with a red rim when it is
 * urgent. Pure rules; features/tend-bubbles-feature.js draws them.
 *
 * Where it comes from (Tiny Speck's CC0 source):
 * - GSJS items/item.js 303-323 broadcastStatus: an item with onStatus(pc) sends each player on
 *   the street `itemstack_status { itemstack_tsid, status }`, status = { verb_states: { <verb>:
 *   { enabled, disabled_reason, warning, item_class? } } }. 21 classes define onStatus
 *   (TEND_STATUS_CLASSES below, each with its lines).
 * - glitch-client AIVManager.as 41-120 buildActionIndicators: only enabled verbs, never hug or
 *   kiss, sorted by name, and only the first one is drawn (max = min(n, 1)); warning and
 *   item_class ride along.
 * - AIVManager.as 222-243 showHideAIVs: hidden while the bubbles are off for the place
 *   (TSFrontController.as 3002-3015: the street's no_status_bubbles, editing, cultivate mode),
 *   under an announcement overlay, unless the mouse is on the thing (the proximity rule is
 *   commented out: "we have turned off showing action indicators unless you mouseover a stack",
 *   LocationRenderer.as 1201-1227), under a speech bubble of the thing's own, when it is not
 *   drawn, when a window or menu has the focus (focused_component not the main view), and while
 *   the street is under a Rook attack (rooked_status).
 * - ItemstackActionIndicatorView.as: a white circle of radius 13 with the verb's icon (action_pet,
 *   action_water, action_feed, action_massage; any other verb shows its item_class's icon,
 *   ItemIconView at 36 px, masked to a 22 px circle), a 6 px point under it (pointy_y 25), a black
 *   2 px drop shadow (StaticFilters black2px90Degrees_DropShadow: distance 2, alpha .6) and, when
 *   warning, a red 2 px glow instead (red2px_Glow 0xc24c31). Hovered 600 ms (AIVManager 141-156)
 *   it opens into a pill with "Feed?" (getText: the verb capitalised, then "?"). A click does
 *   the verb (onActionIndicatorClick: TSFrontController.doVerb, which walks over first).
 *
 * In the remake the state each rule reads is the target's own (target.state). Online, a street
 * tree's petted, watered and health and a street Piggy's mood and hunger are the server's
 * (js/street-objects.js applyTreeState, applyPigState write them onto target.state), so another
 * player's tending shows here as the server knows it, as broadcastStatus did; each player's own
 * Animal Kinship counters stay on their client, as GSJS kept petters/massagers per player.
 */

import { LOW_FUEL_LEVEL } from './machine-art.js?v=233ae16e';

/**
 * Every GSJS class with an onStatus, and what the remake does with it.
 * live: drawn here (a machine where it stands: placed at a home or a hall, or in a machine room).
 * absent: not in the remake. empty: its onStatus returns no verbs.
 */
export const TEND_STATUS_CLASSES = Object.freeze({
  npc_piggy: Object.freeze({ src: 'items/npc_piggy.js 1166-1210', use: 'live' }),
  npc_butterfly: Object.freeze({ src: 'items/npc_butterfly.js onStatus', use: 'live' }),
  npc_chicken: Object.freeze({ src: 'items/npc_chicken.js onStatus', use: 'live' }),
  npc_batterfly: Object.freeze({ src: 'items/npc_batterfly.js 1600-1626', use: 'live' }),
  trant_fruit: Object.freeze({ src: 'items/trant_fruit.js 699, include/trants.js getStatus', use: 'live' }),
  trant_egg: Object.freeze({ src: 'items/trant_egg.js 699, include/trants.js getStatus', use: 'live' }),
  trant_bean: Object.freeze({ src: 'items/trant_bean.js 696, include/trants.js getStatus', use: 'live' }),
  trant_bubble: Object.freeze({ src: 'items/trant_bubble.js 700, include/trants.js getStatus', use: 'live' }),
  trant_spice: Object.freeze({ src: 'items/trant_spice.js 699, include/trants.js getStatus', use: 'live' }),
  trant_gas: Object.freeze({ src: 'items/trant_gas.js 699, include/trants.js getStatus', use: 'live' }),
  wood_tree: Object.freeze({ src: 'items/wood_tree.js getStatus', use: 'live' }),
  paper_tree: Object.freeze({ src: 'items/paper_tree.js onStatus', use: 'live' }),
  patch_seedling: Object.freeze({ src: 'items/patch_seedling.js 258-268', use: 'live' }),
  blockmaker: Object.freeze({ src: 'items/blockmaker.js onStatus (machine_base)', use: 'live' }),
  fuelmaker: Object.freeze({ src: 'items/fuelmaker.js onStatus (machine_base)', use: 'live' }),
  metalmaker: Object.freeze({ src: 'items/metalmaker.js onStatus (machine_base)', use: 'live' }),
  woodworker: Object.freeze({ src: 'items/woodworker.js onStatus (machine_base)', use: 'live' }),
  wood_tree_enchanted: Object.freeze({ src: 'items/wood_tree_enchanted.js 941', use: 'absent' }),
  npc_kitty_chicken: Object.freeze({ src: 'items/npc_kitty_chicken.js onStatus', use: 'empty' }),
  npc_test: Object.freeze({ src: 'items/npc_test.js onStatus', use: 'empty' }),
  item: Object.freeze({ src: 'items/item.js broadcastStatus (the base)', use: 'empty' }),
});

export const LIVING_TRANTS = Object.freeze(['trant_fruit', 'trant_egg', 'trant_bean', 'trant_bubble', 'trant_spice', 'trant_gas']);

/** The machines that stand in the world (machine_base's four). */
export const TEND_MACHINES = Object.freeze(['blockmaker', 'fuelmaker', 'metalmaker', 'woodworker']);

/** Verbs whose item is drawn whole in the circle, not cut to it (I1658, Austin 2027-01-01: a cut Metal Rod is only a grey bar). */
export const TEND_WHOLE_VERBS = Object.freeze(['collect', 'refuel']);

/** The verbs with a picture of their own (ItemstackActionIndicatorView.as IMG_ICONS). */
export const TEND_ACTION_ICONS = Object.freeze({
  pet: Object.freeze({ url: 'assets/ui/tend/action_pet.webp', w: 18, h: 18, src: 'graphics/action_pet.png' }),
  water: Object.freeze({ url: 'assets/ui/tend/action_water.webp', w: 14, h: 18, src: 'graphics/action_water.png' }),
  feed: Object.freeze({ url: 'assets/ui/tend/action_feed.webp', w: 10, h: 18, src: 'graphics/action_feed.png' }),
  massage: Object.freeze({ url: 'assets/ui/tend/action_massage.webp', w: 18, h: 18, src: 'graphics/action_massage.png' }),
});

/** AIVManager.as 55: "I am not sure why we do not show hug/kiss". */
export const TEND_HIDDEN_VERBS = Object.freeze(['hug', 'kiss']);

/** ItemstackActionIndicatorView.as and StaticFilters.as numbers. */
export const TEND_BUBBLE = Object.freeze({
  radius: 13,
  pointyWidth: 6,
  pointyY: 25,
  iconMask: 22,
  itemIcon: 36,
  textGap: 4,
  padding: 7,
  shadow: Object.freeze({ color: 0x000000, alpha: 0.6, distance: 2 }),
  warning: 0xc24c31,
  glowAfterMs: 600,
  unglowAfterMs: 500,
  catcher: Object.freeze({ w: 100, h: 30 }),
});

/**
 * The 38 streets whose location XML sets no_status_bubbles (the "And so it begins..." and
 * "The Next Step" tutorial streets; Location.as 105-109 show_status_bubbles,
 * TSFrontController.as 3012). tests/tend-bubbles.test.js checks the list against the archive.
 */
export const NO_STATUS_BUBBLE_STREETS = Object.freeze([
  'GA614AEMKBD2UCC', 'GA6O2N340CD2UR1', 'GA6PEOMJBCD2A4G', 'GDOFNLU5E4D2GU8', 'GDOHEG60GPD2DA8',
  'GDOLRG1QCVC2N8L', 'GDOMTGCFGPD2I0B', 'GHF8VIHL8SD2L74', 'GHF9P0DP8SD2ARR', 'GIF101PQNFD27KG',
  'GIF27HPR8G33AD4', 'GIF2UTJJ5A430U6', 'GIF308UN8B331V0', 'GIF4H4L0AV230P1', 'GIF4P3IV53433MB',
  'GIF8IL082533N9E', 'GIFBDFK9CT2328R', 'GIFE286NG1N1UV2', 'GIFFROE6JT33M4C', 'GIFHL4IIOC33NIH',
  'GIFKOS1LGT23LV2', 'GIFOU5Q1E543GP3', 'GNV3S9NG1753RIP', 'GNV46OP0PT43QUH', 'GNV9KHOHMS43HS3',
  'GNV9MOOSG7536ON', 'GNVGAPNLR853T60', 'GNVH31BMDU43J91', 'GNVHNGRRS653B70', 'GNVI6S4T7953BGP',
  'GNVKJ047LP4376N', 'GNVP5D07KS43HEG', 'GNVQI3U2165393E', 'GNVQLVGM6453665', 'GNVR5OJ8ES43SBV',
  'GNVSCF6SM653Q94', 'GNVUFE6P7453SAB', 'GNVUJ0AB5U43JR5',
]);
const NO_BUBBLES = new Set(NO_STATUS_BUBBLE_STREETS);

/** Whether a street shows tend bubbles at all (no_status_bubbles). */
export function streetShowsTendBubbles(tsid) {
  return !NO_BUBBLES.has(String(tsid || ''));
}

/**
 * A refusal that is only about your energy. GSJS's onStatus never asked about energy (canPet,
 * wantsWater and the rest gate the thing, not you), so a tired player still sees what a tree
 * wants; the verb itself then says you are too tired.
 */
export function energyOnlyReason(reason) {
  const r = String(reason || '');
  return /^Needs \d+ energy/.test(r) || r === "You're too tired to do that." || r === "You don't have enough energy to do that.";
}

/** A verb from the target's menu that the thing would take now (enabled, or refused only for energy). */
function wanted(verbs, id) {
  const v = verbs.find((x) => x && x.id === id);
  if (!v) return false;
  return v.enabled !== false || energyOnlyReason(v.reason);
}

/** A sad animal's own refusals (js/animal-crowding.js CROWD_SAD_REASONS, js/animal-mood.js PIGGY_LINES.sad). */
function sadIn(verbs, sadLines) {
  if (!sadLines?.size) return false;
  return verbs.some((v) => v && v.enabled === false && sadLines.has(String(v.reason || '')));
}

const row = (warning = false, itemClass = '') => ({ enabled: true, warning: Boolean(warning), ...(itemClass ? { itemClass } : {}) });

/**
 * I730, ours (Glitch drew nothing: wantsWater needs a working can): a tree that would take water from a
 * worn-out Watering Can shows the broken can, so it is seen at the tree. A click says why, as the menu does.
 */
function brokenRow(verbs, id) {
  const tool = verbs.find((x) => x && x.id === id)?.brokenTool;
  return tool ? { [id]: { ...row(), brokenTool: tool } } : {};
}

/**
 * The verb states an onStatus would send for this target: { <verb>: { enabled, warning, itemClass? } }.
 * `verbs` is the target's menu (game.js menuVerbsFor: content.js plus the features' overrides, so a
 * rooked thing has only its Rook verbs and none of these). ctx:
 *   sadLines   a Set of the refusal lines that mean "sad" (the animal's isSad())
 *   akRank     the player's Animal Kinship rank (a Butterfly needs no massage from VI, npc_butterfly.js)
 *   tendState  a feature's own state for the thing (a seedling's petted count; a machine's { fuel, waitingClass })
 */
export function tendVerbStates(target, verbs = [], ctx = {}) {
  const classId = String(target?.classId || '');
  const s = ctx.tendState || target?.state || {};
  const out = {};
  if (!TEND_STATUS_CLASSES[classId] || TEND_STATUS_CLASSES[classId].use !== 'live') return out;
  const list = Array.isArray(verbs) ? verbs : [];
  if (classId === 'npc_piggy') {
    // npc_piggy.js onStatus: nothing while sad; Feed above hunger 8 (warning at 10, the croak);
    // else Pet when its mood is 0 or you have not petted it today (canPet); else Nibble at hunger 2
    // or less (canNibble), with Meat's icon.
    if (sadIn(list, ctx.sadLines)) return out;
    const hunger = Number(s.hunger) || 0;
    const mood = Number(s.mood);
    if (hunger > 8) {
      if (list.some((v) => v?.id === 'feed')) out.feed = row(hunger >= 10);
    } else if (mood === 0 || !(Number(s.petUsesToday) > 0)) {
      if (wanted(list, 'pet')) out.pet = row();
    } else if (hunger <= 2 && wanted(list, 'nibble')) {
      out.nibble = row(false, 'meat');
    }
    return out;
  }
  if (classId === 'npc_butterfly') {
    // npc_butterfly.js onStatus: massaged by you today (or Animal Kinship VI) -> Milk (Butterfly
    // Milk's icon) when canMilk; else Massage (Butterfly Lotion's icon) when canMassage and you
    // carry the lotion your rank needs.
    if (sadIn(list, ctx.sadLines)) return out;
    if (Number(s.massageUsesToday) > 0 || Number(ctx.akRank) >= 6) {
      if (wanted(list, 'milk')) out.milk = row(false, 'milk_butterfly');
    } else if (wanted(list, 'massage')) {
      out.massage = row(false, 'butterfly_lotion');
    }
    return out;
  }
  if (classId === 'npc_batterfly') {
    // npc_batterfly.js onStatus: Feed once its food_counter reaches 10 (fed a little, short of Guano).
    if ((Number(s.foodCounter) || 0) >= 10 && list.some((v) => v?.id === 'feed')) out.feed = row();
    return out;
  }
  if (classId === 'npc_chicken') {
    // npc_chicken.js onStatus: Squeeze (Grain's icon) when canSqueeze, not flying (the menu hides
    // squeeze then), not incubating, not sad.
    if (sadIn(list, ctx.sadLines) || s.incubatingEgg) return out;
    if (wanted(list, 'squeeze')) out.squeeze = row(false, 'grain');
    return out;
  }
  if (LIVING_TRANTS.includes(classId)) {
    // include/trants.js getStatus: Pet when wantsPet (not petted this period, not poisoned), Water
    // when wantsWater (a working Watering Can, not watered); both warn at health 1.
    if (s.poisonedAt || s.dead) return out;
    const warn = Number(s.health) === 1;
    if (!s.petted && wanted(list, 'pet')) out.pet = row(warn);
    if (!s.watered && wanted(list, 'water')) out.water = row(warn);
    else if (!s.watered) Object.assign(out, brokenRow(list, 'water'));
    return out;
  }
  if (classId === 'wood_tree' || classId === 'paper_tree') {
    // wood_tree.js getStatus, paper_tree.js onStatus: Water and Pet as the tree takes them; no warning.
    if (s.poisonedAt || s.dead) return out;
    if (wanted(list, 'pet')) out.pet = row();
    if (wanted(list, 'water')) out.water = row();
    else if (!s.watered) Object.assign(out, brokenRow(list, 'water'));
    return out;
  }
  if (TEND_MACHINES.includes(classId)) {
    // metalmaker.js onStatus 1565-1604: Collect with the picture of what waits for you; else, at 10
    // fuel or less, Refuel in red with the Fuel Cell, off without one in the pack. One part way apart
    // offers neither verb.
    if (wanted(list, 'collect')) out.collect = row(false, String(s.waitingClass || '') || classId);
    else if (s.fuel != null && Number(s.fuel) <= LOW_FUEL_LEVEL && wanted(list, 'refuel')) out.refuel = row(true, 'fuel_cell');
    return out;
  }
  if (classId === 'patch_seedling') {
    // patch_seedling.js onStatus: Pet while petted < 3, warning at 2 (one more makes it grow).
    if (wanted(list, 'pet')) out.pet = row(Number(s.petted) === 2);
    return out;
  }
  return out;
}

/**
 * The one bubble AIVManager draws from a status: the enabled verbs but hug and kiss, by name, the
 * first. { verb, warning, itemClass, icon, text } or null.
 */
export function pickTendBubble(states = {}) {
  const verbs = Object.keys(states)
    .filter((k) => states[k] && states[k].enabled && !TEND_HIDDEN_VERBS.includes(k))
    .sort();
  if (!verbs.length) return null;
  const verb = verbs[0];
  const st = states[verb];
  return {
    verb,
    warning: Boolean(st.warning),
    itemClass: st.itemClass || '',
    icon: st.brokenTool ? 'broken' : TEND_ACTION_ICONS[verb] ? 'action' : st.itemClass ? 'item' : 'none',
    ...(st.brokenTool ? { brokenTool: st.brokenTool } : {}),
    text: st.brokenTool ? 'Broken!' : tendBubbleText(verb),
  };
}

/** The bubble for a target, or null (tendVerbStates then pickTendBubble). */
export function tendBubbleFor(target, verbs, ctx) {
  return pickTendBubble(tendVerbStates(target, verbs, ctx));
}

/** getText: "Feed?" (StringUtil.capitalizeFirstLetter(type) + '?'). */
export function tendBubbleText(verb) {
  const v = String(verb || '');
  return v ? `${v[0].toUpperCase()}${v.slice(1)}?` : '';
}

/**
 * showHideAIVs as one rule. Every gate is a boolean the feature reads from the engine:
 *   off        the street has no_status_bubbles, or Decorate / Cultivate is open
 *   hovered    the mouse is on the thing (or on its bubble or the strip above the thing)
 *   speaking   a speech bubble of the thing's own is up
 *   drawn      the thing is on screen and visible
 *   focused    no window, menu, card or verb holds the focus
 *   rooked     the street is under a Rook attack
 */
export function tendBubbleShown({ off = false, hovered = false, speaking = false, drawn = true, focused = true, rooked = false } = {}) {
  return !off && hovered && !speaking && drawn && focused && !rooked;
}

/** The pill's size: a 26 px circle, or opened with its words (draw(): msg_tf.x = mask right + 4). */
export function tendBubbleWidth(textWidth = 0, open = false) {
  const d = TEND_BUBBLE.radius * 2;
  if (!open || !(textWidth > 0)) return d;
  return Math.ceil(tendBubbleTextX() + textWidth + TEND_BUBBLE.padding);
}

/** How big a finger needs a bubble to be, in screen px, and how far under its point that may reach (the animal is there). */
export const TEND_TOUCH = Object.freeze({ min: 52, below: 8 });
/**
 * PURE (#2152): the box a finger may press for a bubble `w` x `h` world px, from its own top left. The drawn
 * circle is 26 world px, about 20 on a phone, so half the presses landed on the Butterfly under it. The box grows
 * up and to both sides, and only a little down, so the animal itself can still be pressed.
 * @param {number} pxPerWorld screen px one world px takes
 */
export function tendTouchBox(w, h, pxPerWorld = 1) {
  const k = pxPerWorld > 0 ? pxPerWorld : 1;
  const min = TEND_TOUCH.min / k;
  const below = TEND_TOUCH.below / k;
  const side = Math.max(0, (min - w) / 2);
  const above = Math.max(0, min - h - below);
  return { x: -side, y: -above, w: w + side * 2, h: h + above + below };
}

/** Where the words start: the icon mask (radius*2 - 4 wide, at radius - mask/2) plus 4. */
export function tendBubbleTextX() {
  const maskLeft = Math.trunc(TEND_BUBBLE.radius - TEND_BUBBLE.iconMask / 2);
  return maskLeft + TEND_BUBBLE.iconMask + TEND_BUBBLE.textGap;
}

/**
 * Touch (Austin 2026-11-29: a phone has no mouse-over, so it gets the 2011 client's rule): for each
 * item class, the nearest stack on screen that has a bubble shows it. The rule survives commented out
 * in glitch-client LocationRenderer.as 1201-1227 (limitRenderingOfPcsAndStacks): one stack per class
 * (stackWithAIVsShowingByItem), only worth_rendering stacks, the one with the smallest dist_sq_from_pc,
 * a closer one taking over only when the shown one has no enabled bubble or the closer one has
 * (hasEnabledAIVS). Rows: { target, classId, x, y, bubble, onScreen }; returns the chosen rows.
 */
export function nearestTendPerClass(rows = [], player = { x: 0, y: 0 }) {
  const best = new Map();
  const d2 = (r) => (r.x - player.x) ** 2 + (r.y - player.y) ** 2;
  for (const r of rows) {
    if (!r || r.onScreen === false || !r.bubble) continue;
    const have = best.get(r.classId);
    if (!have || d2(r) < d2(have)) best.set(r.classId, r);
  }
  return [...best.values()];
}

/** A device with no mouse-over (a phone, or a touch screen whose primary pointer cannot hover). */
export function touchTendMode({ phone = false, hoverNone = false, forced = '' } = {}) {
  if (forced === '1') return true;
  if (forced === '0') return false;
  return Boolean(phone || hoverNone);
}
