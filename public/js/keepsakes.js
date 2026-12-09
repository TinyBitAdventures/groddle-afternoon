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
