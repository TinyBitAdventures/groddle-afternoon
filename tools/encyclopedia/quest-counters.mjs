/**
 * #937 (R35, Tiny Speck's unshipped data trusted word for word): a quest step that counts something
 * (requirements type 'counter', inc_quests.js quests_inc_counter) carries a class_id that is only the
 * picture Tiny Speck's quest log drew beside the step (QuestRequirement icon), not a thing the step asks
 * for. Mini Me, Mini You! counts any 7 cubimals given to the characters they depict, under a Chick
 * Cubimal picture, so the page read "x7 Chick Cubimal". Harvest 50 Potatoes shows a Potato Seed,
 * Mine 15 times a Pick, Make an Icon of your choice an Icon of Friendly.
 *
 * The page keeps the picture, with its count, only when the step's own words name that thing ("Massage
 * 7 Butterflies" under a Butterfly, "Refine 50 Red Elements" under a Red Element); otherwise it shows
 * none, and the thing is not listed as one the quest involves.
 */

/** Lower case, letters and digits only, single spaces. */
function words(s) {
  return ` ${String(s || '').toLowerCase().replace(/<[^>]*>/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim()} `;
}

/** A name's stem for matching: "Piggy" matches "Piggies", "Butterfly" "Butterflies", "Carrot" "Carrots". */
function stem(name) {
  const w = words(name).trim();
  return w.endsWith('y') ? w.slice(0, -1) : w;
}

/**
 * PURE: whether a counter step's class_id picture is the thing its words count. `names` are that
 * thing's names (singular, plural; empty ones ignored).
 */
export function counterNamesThing(desc, names) {
  const text = words(desc);
  return (names || []).filter(Boolean).some((n) => {
    const s = stem(n);
    return s.length > 1 && text.includes(` ${s}`);
  });
}
