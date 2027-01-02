/**
 * G206: the Enter chooser, "Choose the thing you want to interact with:".
 *
 * The original client (glitch-client, com/tinyspeck/engine):
 * - view/renderer/LocationInputHandler.as 209-238 (_beginInteractionAfterEnterKey):
 *   Enter takes every sprite the avatar touches (apo._interaction_spV, the same
 *   set that glows and that the one-target case uses), drops ladders ("there is
 *   no point responding to enter key to get on a ladder"), gardens the player
 *   does not own, and other players where the location has no_pc_interactions.
 *   One left opens it directly; two or more open the disambiguator.
 * - control/engine/AvatarController.as 454-482 (_beginInteractionAfterUpKey): the
 *   Up/W path, where a ladder in the set wins outright (it climbs). The remake's
 *   Up already climbs at a ladder, so ladders never reach this chooser.
 * - control/InteractionMenuController.as 68-100 (startLocationDisambiguator):
 *   sortOn disambugate_sort_on, then a trailing 'x' (cancel) choice, then
 *   present('Choose the thing you want to interact with:'); 102-126: a choice
 *   calls startInteractionWith(target), the target's own menu.
 * - view/itemstack/LocationItemstackView.as 342-357: street spirit 10, npc vendor
 *   20, shrine 30, trant 40, patch 50, other npc 60, anything else 100;
 *   LadderView.as 20 (70), SignpostView.as 74 (80), DoorView.as 46 (90),
 *   PCView.as 70 (110). AS3 Array.sortOn is not stable, so ties had no order;
 *   the remake breaks them nearest first.
 * - view/ui/InteractionMenu.as 474-610 (buildTargetItemCUIs): a grid of 50 px icon
 *   buttons, the 'x' tile last; 1957-2003 (updateAfterCUIFocus): the line under
 *   the title names the focused choice ("label (count)", "Signpost to A, B",
 *   "Door to X", "Cancel..."); 1196-1222: the first choice has focus;
 *   1631-1678: Left/A and Right/D step back and forth with wrap, Up/W and
 *   Down/S move a row only when there is more than one row, Enter chooses,
 *   Esc cancels; 1680-1712: hover focuses, a click chooses; 1352-1355: a
 *   choice plays CLICK_SUCCESS. No number keys (key_hash is only filled for
 *   verb menus, 829). 1149-1153: placed in the middle of the location view.
 */

import { LOCK_ICON } from './ui/verb-menu.js?v=97431108';

export const ENTER_CHOOSER_TITLE = 'Choose the thing you want to interact with:';

/** disambugate_sort_on, by kind (TSSprite.as 87 returns 0 for anything without an override). */
export const SORT_VALUES = Object.freeze({
  street_spirit: 10,
  vendor: 20,
  shrine: 30,
  trant: 40,
  patch: 50,
  animal: 60,
  ladder: 70,
  signpost: 80,
  door: 90,
  item: 100,
  pc: 110,
});

const DOOR_CLASS = /(^|_)door$/;

/** What kind of thing a remake interactable is, in the client's terms. */
export function choiceKind(target) {
  if (!target) return 'item';
  if (target.chooserKind) return target.chooserKind;
  const id = String(target.classId || '');
  if (/ladder/.test(id)) return 'ladder';
  if (/^pc_/.test(id)) return 'pc';
  if (DOOR_CLASS.test(id)) return 'door';
  return 'item';
}

/** LocationItemstackView.disambugate_sort_on, string tests on the item class tsid. */
export function itemSortValue(classId, { shrine = false } = {}) {
  const id = String(classId || '');
  if (id.indexOf('street_spirit') > -1) return SORT_VALUES.street_spirit;
  if (id.indexOf('npc') === 0 && id.indexOf('vendor') > -1) return SORT_VALUES.vendor;
  // _item.is_shrine: every GSJS shrine class is npc_shrine_*.
  if (shrine || id.indexOf('npc_shrine') === 0) return SORT_VALUES.shrine;
  if (id.indexOf('trant') === 0) return SORT_VALUES.trant;
  if (id.indexOf('patch') === 0) return SORT_VALUES.patch;
  if (id.indexOf('npc') === 0) return SORT_VALUES.animal;
  return SORT_VALUES.item;
}

export function sortValue(choice) {
  const kind = choice?.kind || 'item';
  if (kind === 'item') return itemSortValue(choice.classId, { shrine: Boolean(choice.target?.isShrine) });
  return SORT_VALUES[kind] ?? SORT_VALUES.item;
}

/** The client's order; ties nearest first, then the order they were found. */
export function orderChoices(choices) {
  return choices
    .map((choice, index) => ({ choice, index, value: sortValue(choice) }))
    .sort((a, b) => a.value - b.value
      || (a.choice.distance ?? 0) - (b.choice.distance ?? 0)
      || a.index - b.index)
    .map((row) => row.choice);
}

/**
 * Garden plots are cells of one GardenView in the client (one interaction
 * sprite), so the chooser lists the garden once. Choosing it opens the plot
 * or bed the remake's nearest-first rule picks, as Enter does today.
 */
export function groupHead(target) {
  return target?.state?.gardenEntity || target;
}

/**
 * @param {{ near: { target: any, distance: number }[], signpost?: { signpost: any, distance: number, labels?: string[] } | null }} input
 * @returns {any[]} ordered choices (no cancel tile)
 */
export function buildEnterChoices({ near = [], signpost = null } = {}) {
  const groups = new Map();
  // Ours: on a roof hatch (js/snow-hatch.js `enterFirst`) the front door of the house under your feet is no choice.
  const onHatch = near.some((row) => row?.target?.enterFirst === true);
  for (const row of near) {
    const target = row?.target;
    if (!target) continue;
    if (onHatch && target.enterFirst !== true && (choiceKind(target) === 'door' || target.quarterLot)) continue;
    if (choiceKind(target) === 'ladder') continue;
    const head = groupHead(target);
    const have = groups.get(head);
    if (!have) {
      groups.set(head, { target: head, open: target, distance: row.distance });
    } else if (row.distance < have.distance) {
      have.open = target;
      have.distance = row.distance;
    }
  }
  const choices = [];
  for (const g of groups.values()) {
    choices.push({
      kind: choiceKind(g.target),
      classId: g.target.classId || '',
      label: playerName(g.target),
      target: g.target,
      open: g.open,
      distance: g.distance,
    });
  }
  if (signpost?.signpost) {
    choices.push({
      kind: 'signpost',
      classId: 'signpost',
      label: 'Signpost',
      signpost: signpost.signpost,
      labels: signpost.labels || [],
      distance: signpost.distance ?? 0,
    });
  }
  return orderChoices(choices);
}

/** One target opens directly; two or more need the chooser. */
export function planEnter(choices) {
  if (!choices?.length) return { mode: 'none', choices: [] };
  if (choices.length === 1) return { mode: 'single', choice: choices[0], choices };
  return { mode: 'chooser', choices };
}

/**
 * True when a target's verb menu has no active work verbs left open: either every
 * enabled row is passive `inspect` (with at least one other verb locked, e.g. a
 * freshly scraped Ice Nubbin or Barnacle) or nothing at all is enabled.
 */
export function onlyInspectOpen(verbs) {
  if (!Array.isArray(verbs) || verbs.length === 0) return false;
  const enabled = verbs.filter((v) => v && v.enabled);
  if (enabled.length === 0) return true;
  return verbs.length > enabled.length && enabled.every((v) => String(v.id || '').toLowerCase() === 'inspect');
}

/**
 * Track consecutive passive-inspect attempts on the sticky stand-still target.
 * Running a real work verb (scrape, mine, pet, etc.) resets the count to 0 so
 * chaining work verbs (scrape -> scrape, pet -> nibble) stays sticky; inspecting
 * increments the count so the 2nd attempt yields to the selection window.
 */
export function nextRecentInspectAttempts({ prevTarget = null, target = null, verbId = '', prevAttempts = 0 } = {}) {
  const isInspect = String(verbId || '').toLowerCase() === 'inspect';
  if (target !== prevTarget) return isInspect ? 1 : 0;
  return isInspect ? Math.max(0, Number(prevAttempts) || 0) + 1 : 0;
}

/**
 * Whether pressing Enter/Act on the sticky `recentInteractionTarget` should
 * yield to the selection window instead of looping forever on an inspect-only
 * depleted node (e.g. Barnacles / Ice Nubbins): yields on the 2nd attempt
 * whenever at least one other interactable is in reach.
 */
export function shouldYieldRecentToChooser({ inspectAttempts = 0, verbs = null, choices = [] } = {}) {
  return Array.isArray(choices) && choices.length > 1 && (Number(inspectAttempts) || 0) >= 1 && onlyInspectOpen(verbs);
}

/**
 * Which tile the chooser focuses first. Normally 0 (Glitch's order). When opened
 * by yielding from an exhausted sticky target (`avoidTarget`), pre-focuses the
 * first other target that has non-inspect work open (or any other target) so
 * pressing Enter right away moves smoothly to the fresh sibling node.
 * I863: `preferTarget`, the last thing used before a walk, is lit first while it is still a choice.
 */
export function chooserStartIndex(list, counts = [], { avoidTarget = null, preferTarget = null } = {}) {
  if (preferTarget && !avoidTarget && Array.isArray(list)) {
    const at = list.findIndex((c) => c && (c.target === preferTarget || c.open === preferTarget));
    if (at > 0) return at;
  }
  if (!avoidTarget || !Array.isArray(list) || list.length <= 1) return 0;
  const isAvoid = (c) => c && (c.target === avoidTarget || c.open === avoidTarget);
  for (let i = 0; i < list.length; i++) {
    if (isAvoid(list[i])) continue;
    const own = counts[i];
    if (!own) return i;
    const hasWork = own.open.some((label) => String(label || '').toLowerCase() !== 'inspect');
    if (hasWork) return i;
  }
  for (let i = 0; i < list.length; i++) {
    if (!isAvoid(list[i])) return i;
  }
  return 0;
}

/**
 * G217: the Enter hint chip's words. The client drew no words here: every
 * thing in reach glows (MiddleGroundRenderer.as _findInteractionSprites
 * 1091-1130) and Enter asks which. So with several in reach the chip says
 * Enter will ask, instead of naming only the nearest; one names that thing.
 */
export function enterPromptLabel(plan, fallback = 'interact') {
  if (plan?.mode === 'chooser') return `choose from ${plan.choices.length}`;
  if (plan?.mode === 'single') return plan.choice?.label || fallback;
  return fallback;
}

/**
 * #669 (G1304, Austin 2026-11-25): what the Enter hint names this frame. On a computer Glitch put
 * no words over things as you walked past them: what the avatar touched glowed
 * (MiddleGroundRenderer.as _findInteractionSprites 1092-1131, glowRenderer 1157-1167) and a thing
 * was named only under the mouse (LocationItemstackView.as getTip 503-533, TipDisplayManager). So
 * on a computer the hint is for the keyboard chain's thing (`recent`) or the thing under the mouse
 * (`hover`: with Enter while Enter takes it, `hoverInReach`, else its name alone). The walk-past
 * chip over the nearest thing ("Tap · choose from 4") is kept on a phone only, where it is how
 * Act's choices are found (the inventions register: enter-walk-past-chip). A target with noHoverName
 * is never picked (#1001).
 * @returns {{ target: any, via: 'recent' | 'hover' | 'name' | 'walk-past' } | null}
 */
export function enterHintPick({ recent = null, hover = null, hoverInReach = false, nearest = null, phone = false } = {}) {
  // #1001: a thing Glitch gave no tip (noHoverName: the street toys, clickable_broadcaster.js's empty
  // tooltip) is never the chip's, under the mouse, just clicked or nearest; it keeps its label elsewhere.
  if (recent?.noHoverName) recent = null;
  if (hover?.noHoverName) hover = null;
  if (nearest?.noHoverName) nearest = null;
  if (recent) return { target: recent, via: 'recent' };
  if (hover && hoverInReach) return { target: hover, via: 'hover' };
  if (phone) return nearest ? { target: nearest, via: 'walk-past' } : null;
  return hover ? { target: hover, via: 'name' } : null;
}

/**
 * #729 (G1331, Austin 2026-11-27): what the hover says over a thing, Glitch's location tip
 * (Itemstack.as getLocationTip 576-581): a put-down stack of more than one is its count and the
 * item's own plural, "12 Cherries"; one is its name. The Enter hint chip shows it (hoverText).
 * @param {{ count?: number, label: string, plural?: string }} stack
 */
export function stackHoverLabel({ count = 1, label, plural = '' } = {}) {
  const n = Math.floor(Number(count) || 0);
  return n > 1 ? `${n} ${plural || `${label}s`}` : label;
}

/**
 * #729 (G1331): a Storage Display Box's hover (Itemstack.as getLocationTip 509-521, 583-585): what it
 * holds by count, the item's name for 1 and its plural otherwise, then the box, "12 Cherries (in a
 * Storage Display Box)"; a selling box "Cherries selling for 5₡ (12 remaining)"; an empty one its name.
 * @param {{ name: string, count?: number, label?: string, plural?: string, selling?: boolean, price?: string }} box
 *   price: the price already written (js/price.js priceText).
 */
export function sdbHoverLabel({ name, count = 0, label = '', plural = '', selling = false, price = '', notForSale = false, words = [] } = {}) {
  const n = Math.floor(Number(count) || 0);
  if (!label || n < 1) return name;
  const many = plural || `${label}s`;
  // #1055 (ours): the copies' own words after it, the first three ("“Rufus” · Level 3, “Bo”, and 2 more").
  const list = (Array.isArray(words) ? words : []).filter((w) => typeof w === 'string' && w);
  const tail = list.length ? `: ${list.slice(0, 3).join(', ')}${list.length > 3 ? `, and ${list.length - 3} more` : ''}` : '';
  if (selling && price) return `${many} selling for ${price} (${n} remaining)${tail}`;
  // calls1203: the owner's box holding what may not trade (G1353) says so.
  if (notForSale) return `${n} ${n === 1 ? label : many} (in a ${name}, not for sale)${tail}`;
  return `${n} ${n === 1 ? label : many} (in a ${name})${tail}`;
}

/** A raw class id (lowercase words joined by underscores), never shown to a player as it is. */
export const RAW_CLASS_ID = /^[a-z0-9]+(?:_[a-z0-9]+)+$/;

/**
 * A target's name for the player: its label, else its class id made readable ("Clickable broadcaster"),
 * never the raw id (release review 2026-12-03: Gaare Grims' lights hovered as "clickable_broadcaster").
 */
export function playerName(target, fallback = '') {
  const label = String(target?.label || '').trim();
  if (label) return label;
  const id = String(target?.classId || '').trim();
  if (!id) return fallback;
  if (!RAW_CLASS_ID.test(id) && !/^[a-z0-9]+$/.test(id)) return id;
  const words = id.replace(/^npc_/, '').replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** #729: the hover words a target gives (its hoverLabel, a string or a function read now), else its label. */
export function hoverText(target, fallback = 'interact') {
  let own = target?.hoverLabel;
  if (typeof own === 'function') {
    try {
      own = own();
    } catch {
      own = '';
    }
  }
  return own || playerName(target, fallback);
}

/**
 * #701/#702 (2026-11-25): only a Sprite with a real texture can take the cyan rim. A target drawn as
 * a PIXI.Graphics hit box (the home street's house door) has no art to trace; a rim copy given its
 * non-texture threw inside Pixi's render with the rim's filter pushed, and every later frame broke
 * (the world blinked out or went blank until a reload).
 * @param {any} spr the target's sprite
 * @param {{ Sprite: Function, Texture: { EMPTY: any } }} PIXI
 */
export function spriteHasRimArt(spr, PIXI) {
  const tex = spr && !spr.destroyed && spr instanceof PIXI.Sprite ? spr.texture : null;
  return Boolean(tex && tex !== PIXI.Texture.EMPTY && !tex.destroyed && tex.orig && tex.source);
}

/**
 * #712 (2026-11-25): the art a target's rim traces. A target that is a Sprite with art is its own;
 * a target registered as a Container (a mine rock's root around its rockSprite, a Street Spirit
 * around its body and name, the magic rock, a garden plot) gives the art Sprites inside it, as
 * Glitch glowed every interaction sprite in reach whatever it was built from
 * (MiddleGroundRenderer.as _findInteractionSprites 1092-1131). Never a Graphics box, a texture-less
 * sprite (spriteHasRimArt), a hidden part (a spirit's spare body), a shadow, a rim itself, or a
 * part marked `noRim` (#1013: a project board's job bubble, whose "!" is a sprite).
 * A Container may name its art instead (`rimArt`), as an invisible hit box over art drawn elsewhere.
 * @param {any} spr the target's sprite
 * @param {{ Sprite: Function, Graphics?: Function, Texture: { EMPTY: any } }} PIXI
 * @returns {any[]}
 */
export function rimArtParts(spr, PIXI) {
  if (spriteHasRimArt(spr, PIXI)) return [spr];
  // An invisible hit box over art drawn elsewhere names that art (rimArt: a sprite, or a function
  // that finds it now; a home's storage box gives its piece's art in the room).
  if (spr && !spr.destroyed && spr.rimArt) {
    let own = null;
    try {
      own = typeof spr.rimArt === 'function' ? spr.rimArt() : spr.rimArt;
    } catch {
      own = null;
    }
    return (Array.isArray(own) ? own : [own]).filter((part) => spriteHasRimArt(part, PIXI));
  }
  const out = [];
  const walk = (node, depth) => {
    if (!node || node.destroyed || !Array.isArray(node.children) || depth > 3) return;
    if (PIXI.Graphics && node instanceof PIXI.Graphics) return;
    for (const child of node.children) {
      if (!child || child.destroyed || child.visible === false || child.label === 'hover-outline' || child.noRim) continue;
      if (/shadow/i.test(String(child.label || ''))) continue;
      if (spriteHasRimArt(child, PIXI)) out.push(child);
      else walk(child, depth + 1);
    }
  };
  walk(spr, 0);
  return out;
}

/**
 * #757: whether a thing's rims still trace its art parts (rimArtParts), one each. A Street Spirit
 * dressed while it glowed hid the beehive its rim traced and showed the real spirit: the rim must
 * be made again, on the spirit.
 * @param {any[]} rims each with its _outlineSource
 * @param {any[]} parts rimArtParts of the thing now
 */
export function rimsTraceParts(rims = [], parts = []) {
  if (rims.length !== parts.length) return false;
  const srcs = new Set(rims.map((rim) => rim?._outlineSource));
  return parts.every((part) => srcs.has(part));
}

/**
 * #669 (Austin 2026-11-26): whether the thing under the mouse takes its rim. On a computer a
 * mouse-over rims it only in reach (the in-reach glow's rule), as Glitch glowed only what the avatar
 * touched (MiddleGroundRenderer.as glowRenderer 1157-1165) and a mouse-over only named a thing
 * (LocationItemstackView.as _mouseOverHandler 665-668). A phone, a click, a garden's tend focus and
 * a drop target keep their rim at any distance.
 * @param {{ pointer?: boolean, phone?: boolean, inReach?: boolean }} o
 */
export function hoverRimShown({ pointer = false, phone = false, inReach = false } = {}) {
  return !pointer || phone || inReach;
}

/**
 * #669: the things that glow because they are in reach, as the client glowed each sprite in
 * _interaction_spV (computers only, beside enterHintPick). One per garden (groupHead), never the
 * thing under the mouse (it has its own hover rim), never while climbing (the client glowed
 * nothing on a ladder, _findInteractionSprites 1097).
 * @param {{ target: any, distance: number }[]} near
 */
export function reachGlowTargets(near = [], { hover = null, climbing = false } = {}) {
  if (climbing) return [];
  const out = [];
  for (const row of near) {
    const head = groupHead(row?.target);
    if (!head || head === hover || out.includes(head)) continue;
    out.push(head);
  }
  return out;
}

/** The line under the title (InteractionMenu.updateAfterCUIFocus, TYPE_LOC_DISAMBIGUATOR). */
export function describeChoice(choice) {
  if (!choice) return '';
  if (choice.kind === 'cancel') return 'Cancel';
  if (choice.kind === 'signpost') {
    const labels = (choice.labels || []).filter(Boolean);
    return labels.length ? `Signpost to ${labels.join(', ')}` : 'Signpost';
  }
  if (choice.kind === 'door') {
    const to = choice.target?.destinationLabel || choice.target?.state?.destinationLabel;
    return to ? `Door to ${to}` : (choice.label || 'Door');
  }
  const count = choice.target?.classId === 'dropped_item' ? Number(choice.target?.state?.count) : 0;
  return count > 1 ? `${choice.label} (${count})` : choice.label;
}

/**
 * CHOOSERLOCK (Austin 2026-12-05, ours: Glitch's disambiguator showed no verbs, only the focused
 * thing's name; the inventions register: chooser-lock-counts): which of a thing's verbs its menu
 * will show open and which locked, from the very list the verb menu draws (game.js menuVerbsFor;
 * renderVerbMenu greys a row with the lock when `!v.enabled`). Verbs the menu hides never reach
 * that list, so they are not counted. null when there is no list (no menu opens: a signpost, a
 * garden that is tended).
 * @param {{ label?: string, id?: string, enabled?: boolean }[] | null | undefined} verbs
 * @returns {{ open: string[], locked: string[], total: number } | null}
 */
export function verbLockCounts(verbs) {
  if (!Array.isArray(verbs)) return null;
  const open = [];
  const locked = [];
  for (const v of verbs) {
    if (!v) continue;
    // As the menu shows it: Modern's row capitalises its first letter (style.css .vm-label::first-letter).
    const label = String(v.label ?? v.id ?? '').trim();
    (v.enabled ? open : locked).push(label.charAt(0).toUpperCase() + label.slice(1));
  }
  return { open, locked, total: open.length + locked.length };
}

/** Words joined as a sentence says them: "A", "A and B", "A, B and C". */
export function joinWords(list = []) {
  const words = list.filter(Boolean);
  if (words.length <= 1) return words[0] || '';
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/** CHOOSERLOCK: the pill's words, locked over all ("3/4"), '' when nothing is locked. */
export function lockPillText(counts) {
  return counts && counts.locked.length ? `${counts.locked.length}/${counts.total}` : '';
}

/** CHOOSERLOCK: a tile is dimmed when its menu has nothing open (it still opens, to say why). */
export function nothingOpen(counts) {
  return Boolean(counts) && counts.open.length === 0;
}

/**
 * CHOOSERLOCK: the line under the title for the focused thing, its name then its verbs in plain
 * words: "Piggy Hammurabi · Talk to is open · Pet, Nibble and Give a cubimal to are locked",
 * "Herb Garden · everything is open". Without counts it is describeChoice's line, as before.
 * @returns {{ name: string, rest: string }} rest '' when there is nothing to add
 */
export function chooserLockLine(choice, counts) {
  const name = describeChoice(choice);
  if (!counts || !choice || choice.kind === 'cancel') return { name, rest: '' };
  if (!counts.total) return { name, rest: 'nothing to do here' };
  if (!counts.locked.length) return { name, rest: 'everything is open' };
  const be = (list) => (list.length === 1 ? 'is' : 'are');
  const parts = [];
  if (counts.open.length) parts.push(`${joinWords(counts.open)} ${be(counts.open)} open`);
  parts.push(`${joinWords(counts.locked)} ${be(counts.locked)} locked`);
  return { name, rest: parts.join(' · ') };
}

/** CHOOSERLOCK: the line as one string ("Name · rest"). */
export function chooserLockText(choice, counts) {
  const { name, rest } = chooserLockLine(choice, counts);
  return rest ? `${name} · ${rest}` : name;
}

/**
 * CHOOSERLOCK: a tile's accessible name, with what its pill and its dim say:
 * "Piggy Hammurabi, 3 of 4 actions locked", "Crop Garden, nothing open, 3 of 3 actions locked".
 */
export function chooserTileName(choice, counts) {
  const name = describeChoice(choice);
  if (!counts || !choice || choice.kind === 'cancel') return name;
  if (!counts.total) return `${name}, nothing to do`;
  if (!counts.locked.length) return name;
  const n = counts.locked.length;
  const of = `${n} of ${counts.total} ${counts.total === 1 ? 'action' : 'actions'} locked`;
  return nothingOpen(counts) ? `${name}, nothing open, ${of}` : `${name}, ${of}`;
}

/** buildTargetItemCUIs: up to 7 in one row, more in a wider grid. */
export function clientGridColumns(count) {
  return count > 7 ? Math.max(4, Math.floor(Math.sqrt(count)) + 4) : Math.min(7, count);
}

/**
 * Keyboard focus moves (InteractionMenu.as 1631-1678, 2011-2097). `count`
 * includes the cancel tile; `cols` is the grid as drawn.
 * @returns {number} the new index (unchanged when the key does not move)
 */
export function gridMove(index, key, count, cols) {
  if (count <= 0) return -1;
  const i = Math.max(0, Math.min(count - 1, index));
  const k = String(key || '');
  if (k === 'ArrowRight' || k === 'd' || k === 'D') return i + 1 >= count ? 0 : i + 1;
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') return i - 1 < 0 ? count - 1 : i - 1;
  const c = Math.max(1, cols | 0);
  const rows = Math.ceil(count / c);
  if (rows <= 1) return i;
  const row = Math.floor(i / c);
  const col = i % c;
  if (k === 'ArrowUp' || k === 'w' || k === 'W') {
    if (row === 0) {
      let to = (rows - 1) * c + col;
      if (to > count - 1) to -= c;
      return to;
    }
    return i - c;
  }
  if (k === 'ArrowDown' || k === 's' || k === 'S') {
    if (row === rows - 1) return col;
    const to = i + c;
    return to > count - 1 ? col : to;
  }
  return i;
}

/** The box of pixels with any alpha in an RGBA buffer (null when empty). */
export function alphaBox(rgba, width, height) {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (rgba[(y * width + x) * 4 + 3] > 8) {
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
  }
  return right < 0 ? null : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

/** A drawn thing as a tile icon, cropped to its art (frames carry empty margins). */
export function trimmedIconUrl(canvas) {
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true }) || canvas.getContext('2d');
    const box = ctx && alphaBox(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
    if (!box) return null;
    if (box.width === canvas.width && box.height === canvas.height) return canvas.toDataURL('image/png');
    const out = canvas.ownerDocument.createElement('canvas');
    out.width = box.width;
    out.height = box.height;
    (out.getContext('2d', { willReadFrequently: true }) || out.getContext('2d')).drawImage(canvas, box.x, box.y, box.width, box.height, 0, 0, box.width, box.height);
    return out.toDataURL('image/png');
  } catch (_) {
    return canvas.toDataURL?.('image/png') || null;
  }
}

/** A tile picture's edge in CSS px (style.css .feed-picker-choice img). */
export const TILE_ICON_CSS = 50;

/**
 * The resolution that draws a thing's art at its tile's real pixel size: the art (the trimmed box,
 * not the frame round it) fills TILE_ICON_CSS at the device pixel ratio (1 to 3). Capped so a
 * drawn frame of `frameMax` local units stays at most `maxCanvas` px on its longer side.
 */
export function tileArtResolution(artMax, frameMax = artMax, { dpr = 1, size = TILE_ICON_CSS, maxResolution = 4, maxCanvas = 1024 } = {}) {
  if (!(artMax > 0)) return 1;
  const ratio = Math.max(1, Math.min(3, Number(dpr) || 1));
  const cap = frameMax > 0 ? maxCanvas / frameMax : maxResolution;
  return Math.max(0.05, Math.min(maxResolution, (size * ratio) / artMax, cap));
}

/**
 * Report 2026-11-12 (a young Bean Tree's tile was blocky): a thing as drawn, sharp at its tile's
 * size. A frame often carries wide empty margins (a trant cell is about 270 units tall at every
 * growth stage, a young tree a few dozen rows at its foot), so a resolution picked from the frame
 * drew the art a few px across and the tile stretched it. Two passes: a small one finds the art
 * in the frame, then only the art is drawn, at the resolution that fills the tile at the device
 * pixel ratio (the texture's own 3x copy, js/sprite-hires.js, is what the renderer samples).
 * `extract({ resolution, frame })` draws the thing's local `frame` (all of it when absent) to a
 * canvas; `bounds` is its local bounds. Returns a canvas cropped to the art, or null.
 */
export function drawTileArt({ extract, bounds, dpr = 1, size = TILE_ICON_CSS, probe = 256 } = {}) {
  const frameMax = Math.max(Number(bounds?.width) || 0, Number(bounds?.height) || 0);
  if (!(frameMax > 0) || typeof extract !== 'function') return null;
  const res0 = Math.min(1, probe / frameMax);
  const first = extract({ resolution: res0 });
  const box = first && boxOf(first);
  if (!box) return null;
  // The art in local units, a probe pixel wider each side (rounding), kept inside the bounds.
  const pad = 1 / res0;
  const x0 = Math.max(bounds.x, bounds.x + box.x / res0 - pad);
  const y0 = Math.max(bounds.y, bounds.y + box.y / res0 - pad);
  const x1 = Math.min(bounds.x + bounds.width, bounds.x + (box.x + box.width) / res0 + pad);
  const y1 = Math.min(bounds.y + bounds.height, bounds.y + (box.y + box.height) / res0 + pad);
  const frame = { x: x0, y: y0, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0) };
  // The resolution from the art's own size (the padding aside), so the art itself fills the tile.
  const artMax = Math.max(box.width, box.height) / res0;
  const resolution = tileArtResolution(artMax, Math.max(frame.width, frame.height), { dpr, size });
  return extract({ resolution, frame }) || null;
}

function boxOf(canvas) {
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true }) || canvas.getContext('2d');
    return ctx ? alphaBox(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height) : null;
  } catch (_) {
    return null;
  }
}

/**
 * #953: the one picture a chooser tile shows when its target has none to draw: a hit area that the
 * street's art paints (Your House's door, a visitor's Butler, a Rook to prime, about 20 such targets),
 * or a picture that will not load. Tiny Speck's Get Info burst (TSEngineAssets item_info_burst.swf,
 * CC0, the item window's js/item-info.js), so no tile is an empty box.
 */
export const CHOOSER_FALLBACK_PICTURE = 'assets/ui/item-info/item_info_burst.svg';

/** #953: a tile's picture: its own, else the shared one. */
export function chooserTilePicture(url) {
  return typeof url === 'string' && url.trim() ? url : CHOOSER_FALLBACK_PICTURE;
}

const MOVE_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'W', 'a', 'A', 's', 'S', 'd', 'D']);
const CHOOSE_KEYS = new Set(['Enter', ' ', 'e', 'E']);

/**
 * The chooser card, built on the verb menu and target-item picker styles.
 * @param {{
 *   document: Document,
 *   mount?: Element | null,
 *   iconFor?: (choice: any) => string | null,
 *   onChoose?: (choice: any) => void,
 *   onCancel?: () => void,
 *   playSound?: (key: string) => void,
 *   setData?: (key: string, value: string) => void,
 *   verbsFor?: (choice: any) => any[] | null,
 *   yieldKeys?: () => boolean,
 *   win?: Window,
 * }} opts
 */
export function createEnterChooser(opts) {
  const doc = opts.document;
  const win = opts.win || doc.defaultView;
  const setData = opts.setData || (() => {});
  let root = null;
  let grid = null;
  let sub = null;
  let tiles = [];
  let choices = [];
  // CHOOSERLOCK: each choice's open and locked verbs (verbLockCounts), read once when the chooser opens.
  let counts = [];
  let index = 0;
  let open = false;

  function build() {
    if (root) return;
    root = doc.createElement('div');
    root.id = 'enter-chooser';
    root.className = 'verb-menu feed-picker enter-chooser';
    root.hidden = true;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'enter-chooser-title');
    root.innerHTML = `
      <div class="verb-menu-card feed-picker-card">
        <div class="verb-menu-head">
          <div id="enter-chooser-title" class="verb-menu-title"></div>
          <button type="button" id="enter-chooser-close" class="verb-menu-x" aria-label="Close">×</button>
        </div>
        <p id="enter-chooser-sub" class="verb-menu-sub" aria-live="polite"></p>
        <div id="enter-chooser-grid" class="feed-picker-grid" role="listbox" aria-label="Things in reach"></div>
        <p class="verb-menu-hint">Enter selects · arrow keys move · Esc cancels</p>
      </div>`;
    root.querySelector('#enter-chooser-title').textContent = ENTER_CHOOSER_TITLE;
    grid = root.querySelector('#enter-chooser-grid');
    sub = root.querySelector('#enter-chooser-sub');
    root.querySelector('#enter-chooser-close').addEventListener('click', () => cancel());
    root.addEventListener('click', (e) => {
      if (e.target === root) cancel();
    });
    (opts.mount || doc.body).appendChild(root);
  }

  function columns() {
    try {
      const n = win.getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length;
      return Math.max(1, n || 1);
    } catch (_) {
      return 4;
    }
  }

  function focus(i, { sound = false } = {}) {
    if (!tiles.length) return;
    const next = Math.max(0, Math.min(tiles.length - 1, i));
    if (sound && next !== index) opts.playSound?.('CLICK_SUCCESS');
    index = next;
    tiles.forEach((tile, n) => {
      const on = n === index;
      tile.classList.toggle('is-selected', on);
      tile.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    if (doc.activeElement !== tiles[index]) tiles[index].focus({ preventScroll: true });
    writeLine(index);
    setData('enterChooserFocus', String(index));
  }

  /** The line under the title: the focused thing's name, then (CHOOSERLOCK) what is open and locked. */
  function writeLine(i) {
    const { name, rest } = chooserLockLine(choices[i], counts[i]);
    sub.textContent = '';
    if (!rest) {
      sub.textContent = name;
    } else {
      const strong = doc.createElement('strong');
      strong.className = 'enter-chooser-name';
      strong.textContent = name;
      sub.append(strong, ` · ${rest}`);
    }
    setData('enterChooserLine', sub.textContent);
  }

  function choose(i = index) {
    const choice = choices[i];
    if (!choice) return;
    if (choice.kind === 'cancel') {
      cancel();
      return;
    }
    opts.playSound?.('CLICK_SUCCESS');
    close('chosen');
    setData('enterChooserChosen', choice.classId || choice.kind);
    opts.onChoose?.(choice);
  }

  function cancel() {
    close('cancelled');
    opts.onCancel?.();
  }

  function onKey(e) {
    if (!open) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    // A conversation or picker opened on top (a crab's offer) takes the keys.
    if (opts.yieldKeys?.()) return;
    // The chooser has focus (InteractionMenu.stops_avatar_on_focus): no key reaches the street.
    e.stopImmediatePropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      cancel();
      return;
    }
    if (CHOOSE_KEYS.has(e.key)) {
      e.preventDefault();
      if (!e.repeat) choose();
      return;
    }
    if (MOVE_KEYS.has(e.key)) {
      e.preventDefault();
      focus(gridMove(index, e.key, tiles.length, columns()), { sound: true });
    }
  }

  function render(list) {
    grid.innerHTML = '';
    tiles = list.map((choice, n) => {
      const button = doc.createElement('button');
      button.type = 'button';
      button.className = 'feed-picker-choice';
      button.dataset.index = String(n);
      button.dataset.kind = choice.kind;
      button.dataset.classId = choice.classId || '';
      button.setAttribute('role', 'option');
      button.setAttribute('aria-selected', 'false');
      // CHOOSERLOCK: the pill and the dim are in the tile's name too ("Piggy, 3 of 4 actions locked").
      const own = counts[n];
      const text = chooserTileName(choice, own);
      button.setAttribute('aria-label', text);
      button.title = text;
      const pill = lockPillText(own);
      if (pill) {
        const chip = doc.createElement('span');
        chip.className = 'enter-chooser-lock';
        chip.setAttribute('aria-hidden', 'true');
        chip.innerHTML = LOCK_ICON;
        chip.append(pill);
        button.append(chip);
        button.dataset.locked = pill;
      }
      if (nothingOpen(own)) button.classList.add('is-nothing-open');
      if (choice.kind === 'cancel') {
        const x = doc.createElement('span');
        x.textContent = '×';
        x.setAttribute('aria-hidden', 'true');
        x.style.cssText = 'font-size:2rem;line-height:50px;height:50px;color:#8a7a62;font-weight:700';
        button.append(x);
      } else {
        // #953: every tile has a picture; one with no art of its own (a door's hit area, Your House)
        // or a picture that fails to load shows the shared one (chooserTilePicture).
        const image = doc.createElement('img');
        image.src = chooserTilePicture(opts.iconFor?.(choice));
        image.alt = '';
        image.addEventListener?.('error', () => {
          if (!image.dataset.fallback) {
            image.dataset.fallback = '1';
            image.src = CHOOSER_FALLBACK_PICTURE;
          }
        });
        button.append(image);
      }
      const label = doc.createElement('span');
      label.className = 'feed-picker-choice-label';
      label.textContent = choice.kind === 'cancel' ? 'Cancel' : choice.label;
      button.append(label);
      button.addEventListener('pointerenter', () => focus(n));
      button.addEventListener('focus', () => { if (index !== n) focus(n); });
      button.addEventListener('click', (e) => {
        e.stopPropagation();
        choose(n);
      });
      grid.appendChild(button);
      return button;
    });
  }

  function show(list, showOpts = {}) {
    build();
    choices = [...list, { kind: 'cancel', classId: '', label: 'Cancel' }];
    counts = choices.map((choice) => {
      if (choice.kind === 'cancel' || !opts.verbsFor) return null;
      try {
        return verbLockCounts(opts.verbsFor(choice));
      } catch (_) {
        return null;
      }
    });
    setData('enterChooserLocks', counts.slice(0, -1).map((c) => (c ? `${c.locked.length}/${c.total}` : '-')).join(','));
    const start = chooserStartIndex(list, counts, showOpts);
    index = start;
    render(choices);
    root.hidden = false;
    open = true;
    win.addEventListener('keydown', onKey, { capture: true });
    setData('enterChooser', 'open');
    setData('enterChooserChoices', list.map((c) => c.classId || c.kind).join(','));
    setData('enterChooserChosen', '');
    writeLine(start);
    // Defer focus so the Enter that opened the chooser does not also choose.
    win.requestAnimationFrame(() => { if (open) focus(start); });
  }

  function close(result = 'closed') {
    if (!root) return;
    root.hidden = true;
    if (open) setData('enterChooser', result);
    open = false;
    win.removeEventListener('keydown', onKey, { capture: true });
  }

  return {
    open: show,
    close,
    isOpen: () => open,
    // ACTPRESS (the phone's Act, js/touch-controls.js): a drag on Act steps through the tiles in order
    // (Cancel last, no wrap) and a tap or the lift chooses the lit one, as Enter does.
    step: (n) => { if (open) focus(index + Math.trunc(Number(n) || 0), { sound: true }); },
    choose: () => { if (open) choose(); },
    focusIndex: () => index,
    choices: () => choices.slice(),
  };
}
