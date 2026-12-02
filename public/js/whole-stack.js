/**
 * R63 (#873): one stack copied whole, wherever it moves. Before, each move between stores copied the
 * fields its author thought of (class, count, wear), so a path that forgot one destroyed it: giving up
 * an apartment brought its bags back empty, under their class names, and what a cabinet's bag held came
 * out loose. Glitch moved the itemstack object itself (bag_moving_box.js consume 165-210 addItemStack,
 * unpack 220-239 apiPutItemIntoPosition), so a bag kept what it held and the name it was given.
 *
 * A stack, wherever the remake keeps one (a dropped stack, a cabinet slot, a stored bag's row, a Moving
 * Box row), is these fields and no others:
 * - classTsid (a pack row's `cls` is read as it), count;
 * - points: each copy's own wear, lined up with its first units, null for a full one (js/tools.js);
 * - tags: each copy's own words, lined up the same way (js/tools.js copyTagKind): a Cubimal's name, a
 *   note's title, words and writer (#891), at most COPY_TAG_JSON_MAX of JSON each;
 * - contents: what a bag holds, each a whole stack itself (js/world-items.js cleanContents,
 *   js/home-storage.js cleanHeldList);
 * - name: a bag's own name (js/bag-names.js), sort and sortNamed: its specialization (js/pack-slots.js
 *   bagKeep). A bag that has any of these, or contents, is one bag (count 1).
 * Where it lies (id, x, y, on, decor, droppedAt, shared) is the place's, not the stack's, and is left
 * to the place.
 *
 * wholeStack copies one (cleaned, JSON-safe, deep, never sharing arrays with what it came from), or
 * null when it is no stack. Every move between stores goes through it; a new per-stack field goes in
 * STACK_FIELDS and here, and tests/whole-stack.test.js sends a renamed bag that holds things through
 * every path and compares.
 */

import { cleanBagName } from './bag-names.js?v=a93d53c4';
import { COPY_TAG_JSON_MAX } from './copy-tags.js?v=93c2fa98';

/** The fields a stack is (the rest is where it lies). */
export const STACK_FIELDS = Object.freeze(['classTsid', 'count', 'points', 'tags', 'contents', 'name', 'sort', 'sortNamed']);

/** The most stacks a bag's contents keep (js/home-storage.js BAG_HELD_MAX). */
export const WHOLE_CONTENTS_MAX = 64;

/** How deep contents go: a cabinet slot's bag and what it holds (a bag never holds a bag). */
const DEPTH = 2;

/** The most one stack counts (js/home-storage.js SDB_COUNT_MAX, js/world-items.js FLOOR_PILE_MAX). */
const COUNT_MAX = 9999;

const cleanKey = (v) => String(v ?? '').trim().replace(/[^a-zA-Z0-9_:-]/g, '').slice(0, 64);

function cleanCount(v) {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(n, COUNT_MAX) : 0;
}

/** Each copy's wear, null for a full one; null when none has any. */
function cleanPoints(value, count) {
  if (!Array.isArray(value)) return null;
  const out = value.slice(0, count).map((p) => (p == null || !Number.isFinite(Number(p)) ? null : Math.max(0, Math.floor(Number(p)))));
  return out.some((p) => p != null) ? out : null;
}

/** One copy's words, JSON-safe and small (as js/world-items.js cleanTags), else null. */
function cleanTag(t) {
  if (t == null) return null;
  try {
    const text = JSON.stringify(t);
    return text && text.length <= COPY_TAG_JSON_MAX ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

function cleanTags(value, count) {
  if (!Array.isArray(value)) return null;
  const out = value.slice(0, count).map(cleanTag);
  return out.some((t) => t != null) ? out : null;
}

/**
 * One stack copied whole: { classTsid, count, points?, tags?, contents?, name?, sort?, sortNamed? },
 * or null. `raw` may be any store's row (a pack row with `cls`, a dropped stack, a cabinet slot).
 */
export function wholeStack(raw, depth = DEPTH) {
  if (!raw || typeof raw !== 'object') return null;
  const classTsid = cleanKey(raw.classTsid ?? raw.cls);
  const count = cleanCount(raw.count);
  if (!classTsid || !count) return null;
  const out = { classTsid, count };
  const points = cleanPoints(raw.points, count);
  if (points) out.points = points;
  const tags = cleanTags(raw.tags, count);
  if (tags) out.tags = tags;
  if (count === 1) {
    const contents = depth > 0 ? wholeStacks(raw.contents, depth - 1).slice(0, WHOLE_CONTENTS_MAX) : [];
    if (contents.length) out.contents = contents;
    const name = cleanBagName(raw.name);
    if (name) out.name = name;
    const sort = cleanKey(raw.sort);
    if (sort) {
      out.sort = sort;
      if (raw.sortNamed === true && !name) out.sortNamed = true;
    }
  }
  return out;
}

/** A list of stacks copied whole (rows that are no stack, nulls included, left out). */
export function wholeStacks(list, depth = DEPTH) {
  return (Array.isArray(list) ? list : []).map((s) => wholeStack(s, depth)).filter(Boolean);
}

/** Whether a stack is a bag that moves only whole (it holds something, or has a name or a sort). */
export function isWholeBag(stack) {
  return Boolean(stack && (stack.contents?.length || stack.name || stack.sort));
}

/** class -> count over a stack and everything in it (a bag and what it holds). */
export function stackUnits(stack, into = {}) {
  const s = wholeStack(stack);
  if (!s) return into;
  into[s.classTsid] = (into[s.classTsid] || 0) + s.count;
  for (const c of s.contents || []) stackUnits(c, into);
  return into;
}

/**
 * The census of what a list of rows holds, class -> count, a bag's contents included (to any depth).
 * Read straight from the rows as any store keeps them (`classTsid` or a pack row's `cls`, `count`,
 * `contents`), never through wholeStack: a move compares the census of what leaves a place with the
 * census of what arrives, so a copy that forgets a field (R63) shows as something missing.
 */
export function stackCensus(rows, into = {}) {
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || typeof r !== 'object') continue;
    const cls = String(r.classTsid ?? r.cls ?? '');
    const n = Math.floor(Number(r.count));
    if (cls && Number.isFinite(n) && n > 0) into[cls] = (into[cls] || 0) + n;
    if (Array.isArray(r.contents)) stackCensus(r.contents, into);
  }
  return into;
}

/** What `got` lacks of `want` (two censuses): [{ classTsid, missing }], empty when nothing is short. */
export function censusShort(want = {}, got = {}) {
  return Object.entries(want)
    .map(([classTsid, n]) => ({ classTsid, missing: n - (got[classTsid] || 0) }))
    .filter((r) => r.missing > 0)
    .sort((a, b) => a.classTsid.localeCompare(b.classTsid));
}
