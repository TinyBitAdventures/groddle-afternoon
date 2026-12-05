/**
 * Sno Cones (items/sno_cone_blue|green|orange|red|purple|rainbow.js over
 * their shared include sno_cone_base), as pure rules.
 * js/features/sno-cones-feature.js binds them to the pack and the street.
 *
 * sno_cone_base replaces food's Eat: no energy at all, but iMG (classProps
 * eat_xp), a level gate (classProps eat_min_level) and, from the fourth cone
 * of a game day, a 50% brain freeze that empties your mood instead of the
 * iMG and counts brain:frozen (The Walking Frozed). The food variety verbs
 * (Eat • Bonus iMG) never show: sno cones lack the foodbonus tag
 * (include/food.js food_gives_bonus returns "none").
 *
 * A dropped cone: Pick up only at home ("You can't unscramble an egg"),
 * Bemoan for a little iMG (and the cone is gone), and it melts away 30
 * minutes after the drop (drop handler apiSetTimer onMelt).
 *
 * The Rainbo Sno Cone's eat_min_level is 0 (the sno_cone_base default) though
 * its info page says level 15; the eat handler reads the classProp, so any
 * level may eat one.
 */

import { grantMoodXp } from './mood-xp.js?v=e311b45c';
import { loseMood } from './metabolics.js?v=48f784bf';

/** name_single, classProps eat_min_level / eat_xp and the bemoan verb's iMG and line, per cone. */
export const SNO_CONES = Object.freeze({
  sno_cone_blue: Object.freeze({ name: 'Blue Sno Cone', minLevel: 2, xp: 37, bemoanXp: 19, bemoan: 'Sigh. You should have known not to drop a cone.' }),
  sno_cone_green: Object.freeze({ name: 'Green Sno Cone', minLevel: 4, xp: 75, bemoanXp: 37, bemoan: 'Oy. A dropped cone is a real wasted opportunity.' }),
  sno_cone_orange: Object.freeze({ name: 'Orange Sno Cone', minLevel: 6, xp: 150, bemoanXp: 75, bemoan: 'Drat, drat, drat. A dropped cone. I hope you learned something.' }),
  sno_cone_red: Object.freeze({ name: 'Red Sno Cone', minLevel: 8, xp: 300, bemoanXp: 150, bemoan: 'Grrr. Pffft. A dropped sno cone is a painful thing to behold.' }),
  sno_cone_purple: Object.freeze({ name: 'Purple Sno Cone', minLevel: 11, xp: 550, bemoanXp: 275, bemoan: 'Aiy! Wail!! That is an expensive lesson.' }),
  sno_cone_rainbow: Object.freeze({ name: 'Rainbo Sno Cone', minLevel: 0, xp: 1100, bemoanXp: 550, bemoan: 'Aiy! Wail!! That is an expensive lesson.' }),
});

export const SNO_CONE_TEXT = Object.freeze({
  eatTooltip: 'Gives some iMG',
  eatTooltipRisky: 'Careful! Eating this might freeze your brain, which will cost you all your mood!',
  almost: 'This Sno Cone almost gave you a Brain Freeze! I would consider carefully before eating another one today.',
  froze: 'Aiiiiiii! Can\'t… feel… my brain?!? Brain freeze!',
  lucky: 'Huh! No brain freeze! Lucky!',
  // sno_cone_*.js 314-316: the mood bonus (stats_add_xp) left nothing of the cone's iMG.
  noXp: 'You gain 0 iMG due to low mood. Unlucky!',
  level: (n) => `You must be at least level ${n} to eat this sno cone.`,
  bemoanTooltip: 'Grieve, for you cannot eat it',
  bemoanOff: "You can't bemoan that right now.", // ours (#1023): a shared cone with no server to ask
  pickupTooltip: 'You saved it!',
  pickupRefused: "You can't unscramble an egg. And once you drop a sno cone, you're out of luck.",
});

/** sno_cone_base drop: apiSetTimer('onMelt', 30 * 60 * 1000). */
export const SNO_CONE_MELT_MS = 30 * 60 * 1000;

/** Brain freeze odds from the fourth cone of the day: is_chance(0.5). */
export const BRAIN_FREEZE_CHANCE = 0.5;

export function isSnoCone(classTsid) {
  return Object.prototype.hasOwnProperty.call(SNO_CONES, String(classTsid || ''));
}

/** achievements_get_daily_group_sum('sno_cones_eaten') for `day` ({ day, eaten }). */
export function conesEatenToday(state, day) {
  return state && state.day === day ? Math.max(0, Math.floor(Number(state.eaten) || 0)) : 0;
}

/**
 * The Eat button: the handler has no conditions (the level check fails inside
 * it), and get_tooltip warns once more than three cones went down today.
 */
export function snoConeEatButton(classTsid, eatenToday = 0) {
  if (!isSnoCone(classTsid)) return null;
  return {
    id: 'eat',
    label: 'Eat',
    tooltip: eatenToday > 3 ? SNO_CONE_TEXT.eatTooltipRisky : SNO_CONE_TEXT.eatTooltip,
    enabled: true,
    reason: '',
    primary: true,
  };
}

/**
 * What the original told the player after eat or bemoan (the handlers end in
 * pc.sendActivity(this.buildVerbMessage(...)), items/item.js 26-77 with
 * buildSimpleVerbMessage 79-125 and transformEffects 138-190): "You ate a
 * Purple Sno Cone. " (failed: "You tried to eat a ..."; several: "2 Blue Sno
 * Cones. "), then each flavour line, then the effects on you ("+550 iMG",
 * "-87 Mood"). The article and names are each cone file's own (line 5-7:
 * "an" only for the Orange Sno Cone; name_plural adds an s).
 */
export function snoConeVerbLine(classTsid, { verb = 'eat', ok = true, count = 1, msgs = [], xp = 0, moodLost = 0 } = {}) {
  const name = SNO_CONES[classTsid]?.name || 'Sno Cone';
  const past = verb === 'bemoan' ? 'bemoaned the loss of' : 'ate';
  const n = Math.max(1, Math.floor(Number(count) || 1));
  const what = n > 1 ? `${n} ${name}s` : `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;
  const effects = [];
  if (moodLost > 0) effects.push(`-${Math.abs(Math.round(moodLost))} Mood`);
  if (xp > 0) effects.push(`+${Math.abs(Math.round(xp))} iMG`);
  return [`You ${ok ? past : `tried to ${verb}`} ${what}.`, ...msgs, effects.join(' ')].filter(Boolean).join(' ');
}

/**
 * sno_cone_base eat handler for one cone (is_single). Mutates pc (xp,
 * imagination, mood) and returns { ok, msgs, eatenToday, froze, xp, moodLost,
 * achievementCounters }. A failed level check eats nothing; otherwise the
 * cone is used up (apiDelete) whether or not your brain froze.
 */
export function eatSnoCone(classTsid, pc, { eatenToday = 0, rng = Math.random } = {}) {
  const def = SNO_CONES[classTsid];
  if (!def) return { ok: false, msgs: [], eatenToday };
  const level = Math.max(0, Math.floor(Number(pc?.level) || 0));
  if (level < def.minLevel) {
    return { ok: false, reason: 'level', msgs: [SNO_CONE_TEXT.level(def.minLevel)], eatenToday, achievementCounters: [] };
  }
  const eaten = Math.max(0, Math.floor(Number(eatenToday) || 0)) + 1;
  const msgs = [];
  const rows = [];
  let froze = false;
  let moodLost = 0;
  if (eaten === 3) {
    msgs.push(SNO_CONE_TEXT.almost);
  } else if (eaten > 3) {
    if (rng() < BRAIN_FREEZE_CHANCE) {
      froze = true;
      msgs.push(SNO_CONE_TEXT.froze);
      rows.push({ counter: 'brain:frozen', amount: 1 });
      // sno_cone_orange.js 289: metabolics_set_mood(0), a metabolics_lose_mood (G300).
      moodLost = loseMood(pc, Number(pc.mood) || 0);
    } else {
      msgs.push(SNO_CONE_TEXT.lucky);
    }
  }
  let xp = 0;
  // sno_cone_*.js 305 eat, 81 bemoan: stats_add_xp(n, false) takes the mood bonus.
  if (!froze) {
    xp = grantMoodXp(pc, def.xp);
    if (!xp) msgs.push(SNO_CONE_TEXT.noXp);
  }
  return { ok: true, msgs, eatenToday: eaten, froze, xp, moodLost, achievementCounters: rows };
}

/** The bemoan verb (in location): 19-550 iMG per cone and the cones are gone. */
export function bemoanSnoCone(classTsid, pc, count = 1) {
  const def = SNO_CONES[classTsid];
  if (!def) return null;
  const n = Math.max(1, Math.floor(Number(count) || 1));
  const xp = grantMoodXp(pc, def.bemoanXp * n);
  return { ok: true, xp, count: n, msgs: [def.bemoan] };
}

/** onMelt: a dropped stack 30 minutes after its drop (droppedAt) is gone. */
export function snoConeMelted(stack, now = Date.now()) {
  if (!isSnoCone(stack?.classTsid)) return false;
  const at = Number(stack.droppedAt) || 0;
  return at > 0 && now - at >= SNO_CONE_MELT_MS;
}
