/**
 * G1073 (chat 2026-11-20, Austin's ruling: explain the board, no balance change): players at a
 * street project board read "needs Master Chef II" on a work step that had not opened yet as a rule
 * for joining, and nothing said that anyone can give the items or where an item comes from.
 *
 * In Glitch an item ask needs no skill (quest.js 1471: any player with the item can contribute);
 * only tool work needs the tool and the skill (quest.js 942-986, 1489). So the board:
 * - says so in one line (JOB_ASK_TEXT.rule) while the project takes contributions;
 * - names a work step's skill only once that step is open (a locked step says it opens later);
 *   G802 (Austin 2026-11-21, approved after G1073) then puts it back on a locked step too: players
 *   gathered a phase's items and only learned at the work step that they lacked its skill. So every
 *   work step not done names its skill, and says so when you have not learned it (Glitch's "You don't
 *   know <skill>." from quest.js 978, shown here before the step opens); the rule line above the asks
 *   still says that skills are only for tool work, so it does not read as a rule for joining;
 * - links each item ask still open to the item's Encyclopedia page, at its "In the remake" part
 *   (How to get it: vendors, gardens, recipes; tools/encyclopedia), the page the pack's item card
 *   links to (js/encyclopedia-links.js). An item with no page gets no link; nothing is made up here.
 */

import { SITE_PAGE_WHERE } from './site-pages.js?v=9b3049cf';

export const JOB_ASK_TEXT = Object.freeze({
  rule: 'Anyone can give items. Skills are only needed for tool work.',
  getIt: 'Where to get it',
  /** `where`: js/site-pages.js sitePageWhere (over the game in the Home Screen app, else in a new tab). */
  getItTip: (where = SITE_PAGE_WHERE.tab) => `Opens its Encyclopedia page ${where}`,
  // Chat 12-04: the phase on the board, linked to its own class page (ours, inventions project-phase-ency).
  phasePage: 'This phase in the Encyclopedia',
  noSkillNearStart: 'no skill needed this close to the start',
  // G802: after the skill's name when you have not learned it.
  notLearned: "you don't know it yet",
  // #904 (R60): what a tap on an ask you can't give to yet says (it said nothing on a phone).
  whyNoItem: (plural, left) => `You have no ${plural} to give. This step needs ${Number(left).toLocaleString('en-US')} more.`,
  whyNoCurrants: 'You have no currants to give.',
  whyLocked: 'This step opens once the steps above it are done.',
  whyGiving: 'Your last gift is still being counted.',
  whyHire: (cost) => `You need ${Number(cost).toLocaleString('en-US')} currants to hire a hand.`,
});

/**
 * #904 (R60): why an open project's ask can't take anything from you right now, for a tap on it, or ''
 * when it can (or is done). `ctx`: `{ open, unclaimed, have, left, busy, work: { ok, msg }, plural,
 * lockedText }` where `have` is what you hold (items or currants) and `left` what the step still needs.
 */
export function askOffReason(r, ctx = {}) {
  if (!r || r.done) return '';
  if (ctx.unclaimed) return ctx.lockedText || JOB_ASK_TEXT.whyLocked;
  if (!r.open) return JOB_ASK_TEXT.whyLocked;
  if (!ctx.open) return '';
  if (r.type === 'work') return ctx.work && !ctx.work.ok ? String(ctx.work.msg || '') : '';
  if (!(Number(ctx.left) > 0)) return '';
  if (!((Number(ctx.have) || 0) > 0)) return r.type === 'currants' ? JOB_ASK_TEXT.whyNoCurrants : JOB_ASK_TEXT.whyNoItem(ctx.plural || 'items', ctx.left);
  return ctx.busy ? JOB_ASK_TEXT.whyGiving : '';
}

/**
 * #641: what an item ask's part takes to make, on the project row itself. Glitch's job window named
 * each item as a link (JobDetailsUI.as 195-197: "We need 16 more Wall Segments"), and the item's info
 * card it opened said how it is made and with which skills; a player gathering a Tower's parts only
 * learned at the Construction Tool that Wall Segments need Furnituremaking II. The row now says it:
 * the tool, every skill the recipe takes, and the ones you have not learned.
 * @param {object} r a requirement row ({ type, classId, done })
 * @param {{ recipesFor: (cls: string) => object[], skillLabel?: (id: string) => string, itemName?: (cls: string) => string, learned?: string[] }} ctx
 * @returns {{ text: string, missing: string[] } | null}
 */
export function itemMakeNote(r, { recipesFor, skillLabel = (id) => String(id), itemName = (id) => String(id), learned = [] } = {}) {
  if (!r || r.type !== 'item' || r.done || !r.classId || typeof recipesFor !== 'function') return null;
  const known = new Set(learned || []);
  const skillsOf = (x) => [...new Set((x.skills?.length ? x.skills : [x.skill]).filter(Boolean))];
  // The recipe you are closest to: fewest skills you lack, then fewest skills.
  const ways = (recipesFor(r.classId) || []).map((x) => ({ x, skills: skillsOf(x) }))
    .map((w) => ({ ...w, missing: w.skills.filter((s) => !known.has(s)) }))
    .sort((a, b) => a.missing.length - b.missing.length || a.skills.length - b.skills.length);
  const best = ways[0];
  if (!best || !best.skills.length) return null;
  const list = (ids) => {
    const names = ids.map(skillLabel);
    return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  };
  const tool = best.x.tool ? itemName(best.x.tool) : '';
  const made = tool ? `made with ${/^[aeiou]/i.test(tool) ? 'an' : 'a'} ${tool}, ` : '';
  const lack = best.missing.length ? `; you don't know ${list(best.missing)} yet` : '';
  const text = `${made}needs ${list(best.skills)}${lack}`;
  return { text: text[0].toUpperCase() + text.slice(1), missing: best.missing };
}

/** The item page's "In the remake" heading (tools/encyclopedia: How to get it is under it). */
export const ITEM_GET_ANCHOR = '#remake-h';

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

/** PURE: 'furnituremaking_2' -> 'Furnituremaking II' (the source's requirement wording); `skills` is the skill catalog. */
export function skillRankLabel(id, skills = null) {
  const name = skills?.[id]?.name || String(id).replace(/_\d+$/, '').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
  const rank = Number(String(id).match(/_(\d+)$/)?.[1]);
  return rank ? `${name} ${ROMAN[rank] || rank}` : name;
}

/** PURE: true when the board shows the rule line: the project takes contributions and asks for items or work. */
export function showAskRule(reqs, open) {
  return Boolean(open) && (reqs || []).some((r) => !r.done && (r.type === 'item' || r.type === 'work'));
}

/**
 * PURE: the skill words on a work row, '' for none. G802: every work step not done names its skill,
 * the locked ones too, so a player sees it before gathering the phase's items; with `learned` (the
 * skills you know) a skill you lack says so. Report #425: solo near the start the skill is lower
 * (skillWas the source's) or waived.
 * @param {object} r a phaseRequirements row
 * @param {(id: string) => string} [skillLabel]
 * @param {string[]|null} [learned] the skills you know, or null to leave the mark out
 */
export function workSkillNote(r, skillLabel = (id) => String(id), learned = null) {
  if (!r || r.type !== 'work' || r.done) return '';
  if (r.skillWas && !r.skill) return JOB_ASK_TEXT.noSkillNearStart;
  if (!r.skill) return '';
  const was = r.skillWas ? ` (${ROMAN[Number(String(r.skillWas).match(/_(\d+)$/)?.[1])] || skillLabel(r.skillWas)} further out)` : '';
  const lack = Array.isArray(learned) && !learned.includes(r.skill) ? `, ${JOB_ASK_TEXT.notLearned}` : '';
  return `needs ${skillLabel(r.skill)}${was}${lack}`;
}

/** PURE: true when a work row asks for a skill you have not learned (G802: the row's mark). */
export function workSkillMissing(r, learned = []) {
  return Boolean(r && r.type === 'work' && !r.done && r.skill && !(learned || []).includes(r.skill));
}

/**
 * PURE #944 (R5): a restoration's item ask in Glitch's words. The archive's requirement line for a
 * restoration ("Add fortitude", "Add crystals") never names the item; Glitch's job window said "We need
 * 2 more Essences of Gandlevery" (glitch-client JobDetailsUI.as 193-198) and kept the line only as the
 * icon's tooltip, "Done! 2 Essences of Gandlevery" once given (JobRequirementsUI.as 236-244).
 * `itemLabel(cls, n)` gives the item's name for n of it (one or plural). Not an item ask: ''.
 */
export function itemAskWords(r, itemLabel = (cls) => String(cls)) {
  if (!r || r.type !== 'item' || !r.classId) return '';
  const need = Math.max(0, Number(r.need ?? r.num) || 0);
  const got = Math.max(0, Number(r.got) || 0);
  const left = Math.max(0, need - got);
  const n = (x) => Number(x).toLocaleString('en-US');
  if (r.done || left === 0) return `Done! ${n(need)} ${itemLabel(r.classId, need)}`;
  return `We need ${n(left)} more ${itemLabel(r.classId, left)}`;
}

/**
 * Chat 12-04 (players on Kikal Kalzo; Austin approved the link 12-04): a board names its phase in
 * its own words ("Gas!"), and the same words stand for phases asking other amounts, so a search
 * could land on the wrong page. The board links the page of the class this phase really uses
 * (tools/encyclopedia/feats.mjs, one page per phase class). PURE: that page's subject, or null.
 */
export function phasePageSubject(phase) {
  const id = String(phase?.classTsid || '');
  return id ? { section: 'feats', id } : null;
}

/** PURE: the Encyclopedia subject for an item ask still open, or null (js/encyclopedia-links.js subjects). */
export function itemAskSubject(r, itemName = (id) => String(id)) {
  if (!r || r.type !== 'item' || r.done || !r.classId) return null;
  return { id: String(r.classId), name: String(itemName(r.classId) || r.classId) };
}

/** PURE: an Encyclopedia page address taken to its How to get it part. */
export function itemGetHref(href) {
  const h = String(href || '');
  if (!h) return '';
  return `${h.replace(/#.*$/, '')}${ITEM_GET_ANCHOR}`;
}
