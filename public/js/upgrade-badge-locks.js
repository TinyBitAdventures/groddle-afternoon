/**
 * Upgrade cards locked behind badges (#828, Austin 2026-11-30): which badges a card waits on, and
 * which of them the player has, so the Skills panel and the Upgrades window can say so.
 *
 * In Glitch a card entered the deck only when every condition it names was met
 * (inc_imagination.js imagination_get_all; js/imagination.js upgradeStatus): a type 5 condition is
 * a badge (achievement_id). Watering Whiz and Tendy Gonzales, which Master Gardener needs, wait on
 * Aggressive Agrarian (157 herbs planted) and Not-So-Grim Reaper (151 crops planted), and nothing
 * in the game said so. Glitch never listed a card's badge gates anywhere; the lines are ours. The
 * gates are read from the card data (js/imagination-data.js), never typed by hand.
 */
import { IMAGINATION_UPGRADES } from './imagination-data.js?v=97e742bd';
import { DEALT_SECRET_CARDS, upgradeStatus } from './imagination.js?v=0ac9a0f1';
import { getAchievementCatalog, getQuestCatalog, getSkillCatalog } from './content-catalogs.js?v=752f542b';

const asSet = (v) => (v instanceof Set ? v : new Set(Array.isArray(v) ? v : []));

/** A card's name as a player reads it: an option card's "{amount}" left out ("Increase your Brain Capacity"). */
export function upgradeCardName(id) {
  const u = IMAGINATION_UPGRADES[id];
  if (!u) return String(id || '').replace(/_/g, ' ');
  return String(u.name || id).replace(/\s*(by\s+)?\{amount\}%?/g, '').replace(/\s+/g, ' ').trim();
}

/** The badges (achievement ids) a card names as conditions, in the data's order. */
export function cardBadgeGates(id) {
  return (IMAGINATION_UPGRADES[id]?.conditions || []).filter((c) => c?.type === 5 && c.achievement_id).map((c) => c.achievement_id);
}

/** Every card with a badge gate that can ever be dealt (secret cards never are, but for DEALT_SECRET_CARDS). */
export function badgeGatedCards() {
  return Object.keys(IMAGINATION_UPGRADES).filter((id) => {
    const u = IMAGINATION_UPGRADES[id];
    return cardBadgeGates(id).length > 0 && (!u.is_secret || DEALT_SECRET_CARDS.has(id));
  });
}

/** A badge as the lines name it: a secret one not yet earned is only "a secret badge" (the Badges panel's rule). */
function badgeRow(id, have, catalog) {
  const def = catalog?.[id];
  const secret = Boolean(def?.isSecret) && !have;
  return {
    id,
    have,
    name: secret ? 'a secret badge' : def?.name || id.replace(/_/g, ' '),
    desc: secret ? '' : String(def?.desc || '').replace(/[.\s]+$/, ''),
  };
}

/** What else a card waits on besides badges, in short words (a level, a skill, a card, a quest, an energy tank). */
function otherNeed(r, names) {
  if (r.type === 2) return `Level ${r.need}`;
  if (r.type === 3) return `the ${upgradeCardName(r.imagination_id)} card`;
  if (r.type === 4) return names.skill(r.skill_id);
  if (r.type === 6) return `the quest ${names.quest(r.quest_id)}`;
  if (r.type === 7) return `${r.need} max energy`;
  return '';
}

function defaultNames() {
  return {
    skill: (id) => getSkillCatalog()[id]?.name || id.replace(/_/g, ' '),
    quest: (id) => getQuestCatalog()[id]?.title || id.replace(/_/g, ' '),
  };
}

/**
 * One card's badge lock, or null when it names no badge: { id, name, badges: [{ id, name, desc,
 * have }], missing (badges not yet earned), others (its other unmet needs, words), got }.
 * ctx is js/imagination.js's context (achievements, owned, level, learned, questsDone, maxEnergy).
 */
export function cardBadgeLock(id, ctx = {}, opts = {}) {
  const gates = cardBadgeGates(id);
  if (!gates.length) return null;
  const catalog = opts.achievements || getAchievementCatalog();
  const names = { ...defaultNames(), ...(opts.names || {}) };
  const have = asSet(ctx.achievements);
  const badges = gates.map((b) => badgeRow(b, have.has(b), catalog));
  const status = upgradeStatus(id, ctx);
  const others = (status?.reqs || []).filter((r) => !r.ok && r.type !== 5 && r.type !== 1).map((r) => otherNeed(r, names)).filter(Boolean);
  return { id, name: upgradeCardName(id), badges, missing: badges.filter((b) => !b.have).length, others, got: Boolean(status?.got) };
}

function andList(list) {
  if (list.length < 2) return list[0] || '';
  return `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}

/** "Aggressive Agrarian (Planted 157 Herbs, not yet)": a badge with what it asks and whether you have it. */
export function badgeLockPart(b) {
  const bits = [b.desc, b.have ? 'you have it' : 'not yet'].filter(Boolean);
  return `${b.name} (${bits.join(', ')})`;
}

/**
 * The line for one card: "Watering Whiz is dealt once you have the badges Aggressive Agrarian
 * (Planted 157 Herbs, not yet) and Not-So-Grim Reaper (Planted 151 Crops, you have it)." plus what
 * else it waits on. Plain words, no em dashes.
 */
export function cardBadgeLine(lock, { withName = true } = {}) {
  if (!lock) return '';
  const head = withName ? `${lock.name} is dealt` : 'Dealt';
  const noun = lock.badges.length === 1 ? 'the badge' : 'the badges';
  let line = `${head} once you have ${noun} ${andList(lock.badges.map(badgeLockPart))}.`;
  if (lock.others.length) line += ` It also needs ${andList(lock.others)}.`;
  return line;
}

/**
 * The cards still waiting on a badge, for the Upgrades window: every badge-gated card that can be
 * dealt here (ctx.offerable, as the deck asks), is not already yours for good, and lacks a badge.
 * Ordered with the cards that wait only on badges first, then by fewest badges missing, then name.
 */
export function lockedBadgeCards(ctx = {}, opts = {}) {
  const owned = asSet(ctx.owned);
  const out = [];
  for (const id of badgeGatedCards()) {
    if (typeof ctx.offerable === 'function' && !ctx.offerable(id)) continue;
    if (owned.has(id) && IMAGINATION_UPGRADES[id].max_uses) continue;
    const lock = cardBadgeLock(id, ctx, opts);
    if (lock && lock.missing > 0) out.push(lock);
  }
  return out.sort((a, b) => (a.others.length > 0) - (b.others.length > 0) || a.missing - b.missing || a.name.localeCompare(b.name));
}

function questTitleFallback(id) {
  return String(id || '').replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/** The quests (quest ids) a card names as type 6 conditions, in the data's order. */
export function cardQuestGates(id) {
  return (IMAGINATION_UPGRADES[id]?.conditions || []).filter((c) => c?.type === 6 && c.quest_id).map((c) => c.quest_id);
}

/** Every card with a quest gate that can ever be dealt (secret cards never are, but for DEALT_SECRET_CARDS). */
export function questGatedCards() {
  return Object.keys(IMAGINATION_UPGRADES).filter((id) => {
    const u = IMAGINATION_UPGRADES[id];
    return cardQuestGates(id).length > 0 && (!u.is_secret || DEALT_SECRET_CARDS.has(id));
  });
}

/**
 * #1469: one card's quest lock, or null when it names no quest: { id, name, quests: [{ id, title,
 * done }], missing (quests not yet completed), others (its other unmet needs, words), got }.
 */
export function cardQuestLock(id, ctx = {}, opts = {}) {
  const gates = cardQuestGates(id);
  if (!gates.length) return null;
  const catalog = opts.quests || getQuestCatalog();
  const resolveQuest = opts.names?.quest || ((q) => catalog?.[q]?.title || questTitleFallback(q));
  const names = { ...defaultNames(), quest: resolveQuest, ...(opts.names || {}) };
  const done = asSet(ctx.questsDone);
  const quests = gates.map((q) => ({ id: q, title: resolveQuest(q), done: done.has(q) }));
  const status = upgradeStatus(id, ctx);
  const others = (status?.reqs || []).filter((r) => !r.ok && r.type !== 6 && r.type !== 1).map((r) => otherNeed(r, names)).filter(Boolean);
  return { id, name: upgradeCardName(id), quests, missing: quests.filter((q) => !q.done).length, others, got: Boolean(status?.got) };
}

/**
 * #1469: the line for one quest-gated card: "Prepared For Ancestral Nostalgia I is dealt once you
 * complete the quest Baqalic Caesura. It also needs Level 18." Plain words, no em dashes.
 */
export function cardQuestLine(lock, { withName = true } = {}) {
  if (!lock) return '';
  const head = withName ? `${lock.name} is dealt` : 'Dealt';
  const noun = lock.quests.length === 1 ? 'the quest' : 'the quests';
  const parts = lock.quests.length === 1
    ? [lock.quests[0].title]
    : lock.quests.map((q) => `${q.title} (${q.done ? 'done' : 'not yet'})`);
  let line = `${head} once you complete ${noun} ${andList(parts)}.`;
  if (lock.others.length) line += ` It also needs ${andList(lock.others)}.`;
  return line;
}

/**
 * #1469: the cards still waiting on a quest, for the Upgrades window: every quest-gated card that
 * can be dealt here (ctx.offerable), is not already yours for good, and lacks a required quest.
 */
export function lockedQuestCards(ctx = {}, opts = {}) {
  const owned = asSet(ctx.owned);
  const out = [];
  for (const id of questGatedCards()) {
    if (typeof ctx.offerable === 'function' && !ctx.offerable(id)) continue;
    if (owned.has(id) && IMAGINATION_UPGRADES[id].max_uses) continue;
    const lock = cardQuestLock(id, ctx, opts);
    if (lock && lock.missing > 0) out.push(lock);
  }
  return out.sort((a, b) => (a.others.length > 0) - (b.others.length > 0) || a.missing - b.missing || a.name.localeCompare(b.name));
}
