/**
 * Load mined GSJS content catalogs (quests, achievements, skills, buffs).
 * Browser: fetch assets/content/*.json
 * Node tests: loadFromDir(fs path)
 *
 * The skill catalog also gets Better Learning I to V (better-learning.js,
 * register G62): 2011 skills the late inc_data_skills.js no longer has, and Nudgery II, Fine
 * Touch (nudgery.js, Austin 2026-12-12), Groddle's own second Nudgery rank.
 * The quest catalog also gets our own quests (G1245: Tunes for Crabs, the Vine
 * Radio's, js/vine-radio.js withOursQuests; Back to Gentle Island, a skipped
 * tutorial played later, js/newxp-replay.js withReplayQuest; the Crafty Bot's two,
 * js/crafty-bot-quests.js withCraftyBotQuests); quests.json keeps
 * Tiny Speck's only.
 */

import { fetchRetry } from './load-retry.js?v=477aa7a7';
import { withBetterLearning } from './better-learning.js?v=044ff9ff';
import { withNudgery } from './nudgery.js?v=50f81283';
import { withOursQuests } from './vine-radio.js?v=73986513';
import { withReplayQuest } from './newxp-replay.js?v=001eaf9c';
import { withRefrigeratorQuest } from './refrigerator.js?v=80989f10';
// Ours (Austin 2026-12-19, Explainer dec-19-crafty-bot-polish call 3): the Crafty Bot's two quests.
import { withCraftyBotQuests } from './crafty-bot-quests.js?v=b3122661';
// Ours (Austin 2026-12-19, Explainer dec-19-quests-for-finished-features calls 2 and 3): the Magic Rock's
// Group Hall tour and Make It Yours.
import { withMakeItYoursQuest } from './make-it-yours-quest.js?v=88ef7cd2';
import { withHallTourQuest } from './hall-tour-quest.js?v=23f35141';
// Ours (Austin 2026-12-19, Explainer dec-19-quests-for-finished-features call 1): the Magic Rock's Finding Your Way.
import { withEveryToolQuest } from './big-toolbox.js?v=a21145b8';
import { withFindingYourWayQuest } from './finding-your-way-quest.js?v=0e088913';
// Tiny Speck's A Day's Work with the steps they never wrote (Austin 2026-12-24, Explainer dec-24-bugs-for-later call 6, A).
import { withDaysWorkQuest } from './days-work-quest.js?v=81795a51';
// Ours (I502, Austin Option A): hard-earned extra abode slot deed quests (real_estate_deed_1 & real_estate_deed_2).
import { withAbodeDeedQuests } from './abode-deed-quests.js?v=868c8370';

const CACHE = {
  quests: null,
  achievements: null,
  skills: null,
  buffs: null,
  meta: null,
  ready: false,
};

export const CONTENT_BASE = 'assets/content';

let loading = null;

/**
 * @param {typeof fetch} [fetchImpl]
 */
export async function loadContentCatalogs(fetchImpl = globalThis.fetch && fetchRetry) {
  if (CACHE.ready) return CACHE;
  const defaultFetch = globalThis.fetch && fetchRetry;
  if (loading && fetchImpl === defaultFetch) return loading;
  const load = async (name) => {
    const res = await fetchImpl(`${CONTENT_BASE}/${name}.json`);
    if (!res.ok) throw new Error(`Failed to load content/${name}.json: ${res.status}`);
    return res.json();
  };
  const run = (async () => {
    const [quests, achievements, skills, buffs, meta] = await Promise.all([
      load('quests'),
      load('achievements'),
      load('skills'),
      load('buffs'),
      load('meta').catch(() => null),
    ]);
    CACHE.quests = withEveryToolQuest(withAbodeDeedQuests(withFindingYourWayQuest(withHallTourQuest(withMakeItYoursQuest(withCraftyBotQuests(withRefrigeratorQuest(withReplayQuest(withOursQuests(withDaysWorkQuest(quests))))))))));
    CACHE.achievements = achievements;
    CACHE.skills = withBetterLearning(withNudgery(skills));
    CACHE.buffs = buffs;
    CACHE.meta = meta;
    CACHE.ready = true;
    return CACHE;
  })();
  if (fetchImpl === defaultFetch) {
    loading = run.catch((err) => {
      loading = null;
      throw err;
    });
    return loading;
  }
  return run;
}

/**
 * Sync load for Node tests.
 * @param {string} dir absolute path to assets/content
 */
export async function loadContentCatalogsFromDir(dir) {
  const { readFile } = await import('node:fs/promises');
  const { join } = await import('node:path');
  CACHE.quests = withEveryToolQuest(withAbodeDeedQuests(withFindingYourWayQuest(withHallTourQuest(withMakeItYoursQuest(withCraftyBotQuests(withRefrigeratorQuest(withReplayQuest(withOursQuests(withDaysWorkQuest(JSON.parse(await readFile(join(dir, 'quests.json'), 'utf8'))))))))))));
  CACHE.achievements = JSON.parse(await readFile(join(dir, 'achievements.json'), 'utf8'));
  CACHE.skills = withBetterLearning(withNudgery(JSON.parse(await readFile(join(dir, 'skills.json'), 'utf8'))));
  CACHE.buffs = JSON.parse(await readFile(join(dir, 'buffs.json'), 'utf8'));
  try {
    CACHE.meta = JSON.parse(await readFile(join(dir, 'meta.json'), 'utf8'));
  } catch {
    CACHE.meta = null;
  }
  CACHE.ready = true;
  return CACHE;
}

export function getQuestCatalog() {
  return CACHE.quests || {};
}

export function getAchievementCatalog() {
  return CACHE.achievements || {};
}

export function getSkillCatalog() {
  return CACHE.skills || {};
}

export function getBuffCatalog() {
  return CACHE.buffs || {};
}

export function getContentMeta() {
  return CACHE.meta;
}

export function isContentReady() {
  return CACHE.ready;
}

/** Test helper */
export function resetContentCatalogs() {
  CACHE.quests = null;
  CACHE.achievements = null;
  CACHE.skills = null;
  CACHE.buffs = null;
  CACHE.meta = null;
  CACHE.ready = false;
}

/**
 * Inject catalogs synchronously (tests / offline).
 */
export function setContentCatalogs({ quests, achievements, skills, buffs, meta }) {
  if (quests) CACHE.quests = quests;
  if (achievements) CACHE.achievements = achievements;
  if (skills) CACHE.skills = skills;
  if (buffs) CACHE.buffs = buffs;
  if (meta) CACHE.meta = meta;
  CACHE.ready = !!(CACHE.quests && CACHE.achievements && CACHE.skills && CACHE.buffs);
}
