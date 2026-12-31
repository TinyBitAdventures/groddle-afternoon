/**
 * The day's history (players/inc_daily_history.js), kept for the New Day screen's look back at
 * yesterday (players/player.js doNewDay 908-971, NewDayView.as 296-305 and buildElements).
 *
 * Glitch counted each change where it happened (stats_add_xp, metabolics_lose_energy, quests,
 * skills, badges). The remake changes those values in many places, so this feature looks at the
 * player every frame and records what changed (js/daily-history.js sampleDelta): energy that went
 * down was spent, imagination that went up was gained, a level up, and quests, skills and badges new
 * to their lists. The record goes in the save (a slice under systems.features['daily-history']),
 * keyed by the game day the game is still on (getLastNewDayKey: the day the next new day turns
 * away from, Glitch's last_online_gameday), so it survives reloads and time away.
 *
 * game.js asks `newDayRecap` while a New Day screen is being made, before the refill, and the
 * record is emptied once read (daily_history_reset after the new_day message, player.js 970).
 * A new day with no screen (under an hour played, the tutorial) keeps it, as Glitch did.
 *
 * Left as Glitch did not: a repeat quest finished again the same day counts once (the save keeps
 * a quest's completion once).
 *
 * QA: ?autostart=1&fresh=1&newdaydemo=yesterday seeds yesterday's record (37,338 imagination,
 * 6,052 energy, a level, a skill, a badge, a collection, three quests) and turns the day, so the
 * New Day screen shows it (&awardautoclose=0 keeps it up). Canvas: dailyHistory (today's
 * imagination:energy), newDayYesterday (the screen's line), newDayElements (its boxes).
 */
import {
  createDailyHistory,
  dailyIncrement,
  dailyPush,
  newDayRecap,
  normalizeDailyHistory,
  resetDailyHistory,
  sampleDelta,
} from '../daily-history.js?v=cee053ed';
import { getGameDayKey, getLastNewDayKey } from '../game-day.js?v=fbd5cf0d';
import { levelInfoForXp } from '../progression.js?v=03407362';

export const DAILY_HISTORY_FEATURE_ID = 'daily-history';

let history = createDailyHistory();
let last = null; // the last look: { pc, energy, imagination, xp, level, quests, skills, badges }
let demoDone = false;

/** The game day the record is on: the one the game has not turned away from yet. */
function currentDayKey(now = Date.now()) {
  return getLastNewDayKey() || getGameDayKey(now);
}

function listOf(v) {
  return Array.isArray(v) ? v : [];
}

/** One look at the player; lists are copied only when they changed length (every frame otherwise). */
function look(engine, prev) {
  const pc = engine.pc;
  if (!pc) return null;
  const xp = Number(pc.xp) || 0;
  const level = prev && prev.pc === pc && prev.xp === xp ? prev.level : levelInfoForXp(xp)?.level || 0;
  const lists = {
    quests: listOf(engine.questState?.completed),
    skills: listOf(engine.learnedSkills),
    badges: listOf(engine.badgesUnlocked),
  };
  const out = { pc, energy: Number(pc.energy) || 0, imagination: Number(pc.imagination) || 0, xp, level };
  for (const k of Object.keys(lists)) {
    out[k] = prev && prev.pc === pc && prev[k].length === lists[k].length ? prev[k] : [...lists[k]];
  }
  return out;
}

/** Record what changed since the last look. A new pc (a save loaded in place) starts over. */
export function sampleDailyHistory(engine, now = Date.now()) {
  const next = look(engine, last);
  if (!next) return null;
  const prev = last && last.pc === next.pc ? last : null;
  last = next;
  if (!prev) return null;
  const d = sampleDelta(prev, next);
  if (!d.energy && !d.imagination && !d.levels && !d.quests.length && !d.skills.length && !d.badges.length) return d;
  const key = currentDayKey(now);
  dailyIncrement(history, key, 'energy_consumed', d.energy);
  dailyIncrement(history, key, 'imagination', d.imagination);
  dailyIncrement(history, key, 'level_up', d.levels);
  for (const id of d.quests) dailyPush(history, key, 'quests_completed', id);
  for (const id of d.skills) dailyPush(history, key, 'skills_learned', id);
  for (const id of d.badges) dailyPush(history, key, 'achievements', id);
  const day = history.days[key] || {};
  engine.setData?.('dailyHistory', `${day.imagination || 0}:${day.energy_consumed || 0}`);
  return d;
}

/** QA: yesterday's record as in two players' snaps (refs.db 36826, 35954). */
function seedDemo(engine) {
  const key = currentDayKey();
  history = createDailyHistory();
  dailyIncrement(history, key, 'imagination', 37338);
  dailyIncrement(history, key, 'energy_consumed', 6052);
  dailyIncrement(history, key, 'level_up', 1);
  dailyPush(history, key, 'skills_learned', 'animalkinship_1');
  dailyPush(history, key, 'achievements', 'novice_fruit_metamorphosizer');
  dailyPush(history, key, 'achievements', 'collection_musicblocks_dg');
  for (const q of ['animalkinship_pet_piggies', 'animalkinship_milk_butterflies', 'animal_friend']) dailyPush(history, key, 'quests_completed', q);
  // The day turns once the boot's own new-day check is done (it would be busy now).
  setTimeout(() => engine.runNewDay?.(), 1500);
}

export const dailyHistoryFeature = {
  id: DAILY_HISTORY_FEATURE_ID,

  onTick(_dt, _now, engine) {
    if (!engine?.started) return;
    if (!demoDone) {
      demoDone = true;
      if (engine.param?.('newdaydemo') === 'yesterday') seedDemo(engine);
    }
    sampleDailyHistory(engine);
  },

  /**
   * doNewDay's read of the day just ended, for the New Day screen (game.js maybeNewDay, before the
   * refill and before the day key moves on). `reset` empties the record once read.
   */
  newDayRecap(engine, { level = 0, isCollection, reset = true } = {}) {
    sampleDailyHistory(engine);
    const key = currentDayKey();
    const recap = newDayRecap(history, key, { level, isCollection });
    if (reset) resetDailyHistory(history);
    return recap;
  },

  /** I971: what the game day now under way came to so far, for the clock's window (js/clock-day-lines.js). */
  dayTotals(engine) {
    if (!engine?.pc) return null;
    const day = history.days[currentDayKey()] || {};
    return { energy: Number(day.energy_consumed) || 0, imagination: Number(day.imagination) || 0 };
  },

  save() {
    return normalizeDailyHistory(history);
  },

  restore(slice) {
    history = normalizeDailyHistory(slice);
    last = null;
  },
};

/** Tests: the record as it stands, and a fresh start. */
export function _dailyHistoryForTest() {
  return history;
}
export function _resetDailyHistoryForTest() {
  history = createDailyHistory();
  last = null;
  demoDone = false;
}
