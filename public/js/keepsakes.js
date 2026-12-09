/**
 * #1051: quest items a chain hands back to keep. The Ancestral Paperweight is Carry That Weight's
 * find, Grandma takes it in Part II (npc_juju_grandma.js 331-357) and Part II gives it back as its
 * reward (quests/help_juju_bandits_2.js 48), so it stays in the pack with its quest-item tag once the
 * chain is done. Glitch kept it in the pack for good: canDrop() and canGive() return false
 * (items/juju_paperweight.js 140-158), so takeable_drop_conditions hid Drop ({state: null},
 * items/include/takeable.js 110-116), and Give was refused as "needed for a quest" (takeable.js 235)
 * even with no quest left. Drop is hidden here too (DROP_HIDDEN); the words stay "needed for a
 * quest" only while a quest of its chain is in the log, and say what is true after that
 * (inventions ours-keepsake-words).
 */

/** Classes whose canDrop() returns false in the source: no Drop row at all (takeable.js 110-116). */
export const DROP_HIDDEN = Object.freeze(new Set(['juju_paperweight', 'juju_trowel']));

/** A kept quest item: the quests that may still need it, and the words once none does. */
export const KEEPSAKES = Object.freeze({
  juju_paperweight: Object.freeze({
    quests: Object.freeze(['help_juju_bandits', 'help_juju_bandits_2']),
    // home-decor.js DISPLAY_AFTER_QUEST: a display box takes it once this quest is done (#996).
    displayAfter: 'help_juju_bandits_2',
    words: "The Ancestral Paperweight is Grandma's keepsake; it can't leave your keeping.",
    display: 'It fits in a cabinet or a display box.',
  }),
});

/** PURE: whether a quest is in the log (under way, put off or offered). */
function inLog(questState, id) {
  const offers = questState?.offers || {};
  return Boolean(questState?.active?.[id] || offers.declined?.[id] || offers.offered?.[id]);
}

/**
 * PURE: why a kept quest item can't be dropped or given, when no quest in the log needs it; '' when
 * one does (or the class is not a keepsake), so the caller keeps Glitch's "needed for a quest".
 */
export function keepsakeReason(classTsid, questState) {
  const row = KEEPSAKES[String(classTsid || '')];
  if (!row || row.quests.some((id) => inLog(questState, id))) return '';
  const done = Array.isArray(questState?.completed) && questState.completed.includes(row.displayAfter);
  return done ? `${row.words} ${row.display}` : row.words;
}

/**
 * Glitch's quest items (items/catalog_tags.js 3774-3782, the "quest-item" tag) and the quests that look
 * for each in the pack. Glitch's cabinets refused none of them by that tag (bag_furniture_cabinet.js
 * canContain 437-444: contraband by class, elements, trophies, what cannot be taken, no_bag), and its
 * quests never looked in a cabinet: pc.items_has and the item requirements count the pack and the bags
 * in it (players/inc_items.js 3-7, items/bag.js countItemClass 615-640), never the house. So a cabinet
 * takes each of them, except while one of its quests may still want it, when it says why (ours: Glitch
 * let it in and the quest waited, but here Juju Grandma would hand the Trowel and a Hint over again,
 * juju-camp.js enter / bumpGrandma). Contraband stays out always (canContain's class_id check), and
 * Manor Mystery's note and the Ranger's apology are not in the game.
 *
 * `quests`: [quest id, title]; `when`: 'log' (under way, put off or offered: a Juju quest reads the
 * pack to decide what Grandma does next) or 'active' (under way: an item requirement that rises again
 * when the item comes back, quest-offers.js syncItemRequirements).
 */
export const QUEST_ITEM_HOLDS = Object.freeze({
  juju_trowel: Object.freeze({ when: 'log', quests: Object.freeze([['help_juju_bandits', 'Carry That Weight'], ['help_juju_bandits_2', 'Carry That Weight II']]) }),
  note_hint: Object.freeze({ when: 'log', quests: Object.freeze([['help_juju_bandits', 'Carry That Weight']]) }),
  juju_paperweight: Object.freeze({ when: 'log', quests: Object.freeze([['help_juju_bandits', 'Carry That Weight'], ['help_juju_bandits_2', 'Carry That Weight II']]) }),
  small_worthless: Object.freeze({ when: 'active', quests: Object.freeze([['find_shiny_intrinsic_object', 'Seeker of the Shiny'], ['de_embiggenify_part2', 'De-Embiggenify II']]) }),
});

/**
 * PURE: why a cabinet does not take `classTsid` now ("Carry That Weight needs the Juju Trowel in your
 * pack."), or '' when it may go in (no quest of it open, or not a quest item).
 */
export function questHoldReason(classTsid, questState, label = '') {
  const row = QUEST_ITEM_HOLDS[String(classTsid || '')];
  if (!row) return '';
  const open = row.quests.find(([id]) => (row.when === 'active' ? Boolean(questState?.active?.[id]) : inLog(questState, id)));
  if (!open) return '';
  const name = label || String(classTsid).replace(/_/g, ' ');
  // A name in sentence case ("Small shiny object with no intrinsic value") reads mid-sentence in lower case.
  return `${open[1]} needs the ${/^[A-Z][a-z]+ [a-z]/.test(name) ? name[0].toLowerCase() + name.slice(1) : name} in your pack.`;
}
