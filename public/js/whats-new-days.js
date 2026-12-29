/**
 * What's New by day (I967, Austin 2026-12-29: players "can't keep up with all of the improvements and
 * changes"). Ours: Glitch had nothing like it. The pure half of the What's new window's tabs
 * (js/ui/whats-new-window.js) and the welcome card's line (js/ui/whats-new-line.js):
 *
 * - play/changes.json: every change a player would notice, one short line each, under the release that
 *   brought it: { version, date, changes: [[area, kind, text]] }, newest first. Fetched only when the
 *   window opens.
 * - play/highlights.json: the few with a picture (play/whats-new/<file>): { id, version, covers, size,
 *   area, name, short, text, find, more, file, clip, alt }, newest first. `covers` are the release's
 *   lines in play/whats-new.json it speaks for, `size` 3 is the biggest news. A line no picture speaks
 *   for shows as text, so a release without pictures still has its highlights (Austin 2026-12-29).
 *
 * tools/release/whats-new.mjs --release adds both at each release and --check holds them to these rules.
 * Tested in tests/whats-new-days.test.js.
 */
import { compareVersions, releasesOf } from './whats-new.js?v=62fff1c8';

export const CHANGES_PATH = 'play/changes.json';
export const HIGHLIGHTS_PATH = 'play/highlights.json';
export const CHANGES_FORMAT = 'groddle-changes/1';
export const HIGHLIGHTS_FORMAT = 'groddle-highlights/1';
/** The highlights' pictures, from the site root. */
export const PICTURES_PATH = 'play/whats-new/';
export const MAX_CHANGE = 160;
/** The Highlights tab shows at most this many, pictures and text lines together. */
export const SHOW_HIGHLIGHTS = 5;
/** A window opened with nothing new shows the highlights of this many days before the newest release. */
export const RECENT_DAYS = 7;

/** The parts of the game a change is filed under, in the order they are listed. */
export const AREAS = Object.freeze([
  ['homes', 'Homes and gardens'], ['world', 'Streets and the Map'], ['nature', 'Animals and nature'], ['items', 'Items and making'],
  ['quests', 'Quests and skills'], ['looks', 'Clothes and looks'], ['people', 'Friends and chat'], ['screen', 'Screen and controls'], ['site', 'The website'],
].map((a) => Object.freeze(a)));
export const KINDS = Object.freeze([['new', 'New'], ['better', 'Better'], ['fixed', 'Fixed']].map((k) => Object.freeze(k)));
const AREA_NAME = Object.fromEntries(AREAS);
const KIND_NAME = Object.fromEntries(KINDS);
export const kindName = (k) => KIND_NAME[k] || '';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

/* == Days: plain calendar days (YYYY-MM-DD), never shifted by a time zone == */
const utc = (day) => new Date(`${day}T12:00:00Z`);
export const addDays = (day, n) => new Date(utc(day).getTime() + n * DAY_MS).toISOString().slice(0, 10);
const say = (day, how) => utc(day).toLocaleDateString('en-US', { timeZone: 'UTC', ...how });
export const longDay = (day) => say(day, { weekday: 'long', month: 'long', day: 'numeric' });
export const shortDay = (day) => say(day, { month: 'short', day: 'numeric' });
export const monthName = (ym) => say(`${ym}-01`, { month: 'long' });
/** "1 change", "1,498 changes". */
export const countWords = (n) => `${Number(n).toLocaleString('en-US')} ${n === 1 ? 'change' : 'changes'}`;

/** The browser's own calendar day for a time. */
function localDay(at) {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** PURE: "earlier today", "yesterday", "Saturday", "December 20" (with its year past half a year), '' with no time. */
export function sinceWords(at, now = Date.now()) {
  const t = Number(at);
  if (!Number.isFinite(t) || t <= 0 || t > now) return '';
  const day = localDay(t);
  const gone = Math.round((utc(localDay(now)) - utc(day)) / DAY_MS);
  if (gone <= 0) return 'earlier today';
  if (gone === 1) return 'yesterday';
  if (gone < 7) return say(day, { weekday: 'long' });
  return say(day, { month: 'long', day: 'numeric', ...(gone > 182 ? { year: 'numeric' } : {}) });
}

/* == The files == */
/** Every change, newest release first: { version, date, area, kind, text }. Malformed rows are left out. */
export function changesOf(data) {
  const out = [];
  for (const r of [...(Array.isArray(data?.releases) ? data.releases : [])].sort((a, b) => compareVersions(b?.version, a?.version))) {
    if (!DAY.test(String(r?.date || '')) || !Array.isArray(r.changes)) continue;
    for (const c of r.changes) {
      if (!Array.isArray(c) || !AREA_NAME[c[0]] || !KIND_NAME[c[1]] || typeof c[2] !== 'string' || !c[2].trim()) continue;
      out.push({ version: r.version, date: r.date, area: c[0], kind: c[1], text: c[2].trim() });
    }
  }
  return out;
}

/** The highlights with everything a row needs. */
export function highlightsOf(data) {
  return (Array.isArray(data?.highlights) ? data.highlights : []).filter((h) => h && h.id && h.version && h.name && h.text && /^[\w-]+\.webp$/.test(String(h.file || '')));
}

/**
 * PURE: what the Highlights tab and the welcome card show: up to `max`, the pictures first (the biggest
 * news, then the newest), then the text lines no picture speaks for. `since` is the last version the
 * player read about; with nothing newer they are the last RECENT_DAYS days' (`fresh` false).
 */
export function pickHighlights({ highlights = [], releases = [], since = '', max = SHOW_HIGHLIGHTS } = {}) {
  const newest = releases[0];
  if (!newest) return { fresh: false, pictures: [], lines: [] };
  const fresh = Boolean(since) && compareVersions(newest.version, since) > 0;
  const from = DAY.test(newest.date) ? addDays(newest.date, -RECENT_DAYS) : '';
  const recent = new Set(releases.filter((r) => r === newest || (from && r.date > from)).map((r) => r.version));
  const wanted = (v) => (fresh ? compareVersions(v, since) > 0 && compareVersions(v, newest.version) <= 0 : recent.has(v));
  const pictures = highlights
    .map((h, i) => ({ h, i }))
    .filter(({ h }) => wanted(h.version))
    .sort((a, b) => (b.h.size || 1) - (a.h.size || 1) || compareVersions(b.h.version, a.h.version) || a.i - b.i)
    .slice(0, max)
    .map(({ h }) => h);
  const lines = [];
  for (const r of releases) {
    if (!wanted(r.version)) continue;
    const told = new Set(pictures.filter((h) => h.version === r.version).flatMap((h) => h.covers || []));
    r.lines.forEach((text, i) => { if (!told.has(i) && pictures.length + lines.length < max) lines.push({ text, version: r.version }); });
  }
  return { fresh, pictures, lines };
}

/** PURE: the welcome card's line under "New since ...": two of the pictures by name, else the first text line. */
export function lineWords({ pictures = [], lines = [] } = {}) {
  if (!pictures.length) return lines[0]?.text || '';
  const [a, b] = pictures.map((h) => h.short || h.name);
  const words = !b ? (lines.length ? `${a} and more` : a) : pictures.length + lines.length > 2 ? `${a}, ${b} and more` : `${a} and ${b}`;
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}

/* == The list, filtered, counted and grouped == */
export function filterChanges(changes, { area = '', query = '' } = {}) {
  const q = String(query).trim().toLowerCase();
  return changes.filter((c) => (!area || c.area === area) && (!q || c.text.toLowerCase().includes(q)));
}

/** How many a day ('date') or a release ('version') has: { key: count }. */
export function tally(changes, by = 'date') {
  const out = {};
  for (const c of changes) out[c[by]] = (out[c[by]] || 0) + 1;
  return out;
}

/** One day's or release's changes under their areas: new things first, then better, then fixed. */
export function groupChanges(changes) {
  const rank = Object.fromEntries(KINDS.map(([k], i) => [k, i]));
  return AREAS.map(([area, name]) => ({ area, name, changes: changes.filter((c) => c.area === area).sort((a, b) => rank[a.kind] - rank[b.kind]) })).filter((g) => g.changes.length);
}

/** The calendar's shades: 0 for none, 1 to 4 by the quarter of the days that count falls in. */
export function shades(counts) {
  const v = Object.values(counts).sort((a, b) => a - b);
  const cuts = v.length ? [0.25, 0.5, 0.75].map((q) => v[Math.floor(q * (v.length - 1))]) : [0, 0, 0];
  return (n) => (n ? 1 + cuts.filter((c) => n > c).length : 0);
}

/** The months from the first change to the last, oldest first ("2026-12"). */
export function monthsOf(changes) {
  return [...new Set(changes.map((c) => c.date.slice(0, 7)))].sort();
}

/** One month as rows of seven, Sunday first: { day, count, off }, null outside the month. */
export function monthCells(ym, counts, first, last) {
  const out = [];
  const start = utc(`${ym}-01`).getUTCDay();
  for (let i = 0; i < start; i += 1) out.push(null);
  for (let day = `${ym}-01`; day.slice(0, 7) === ym; day = addDays(day, 1)) out.push({ day, count: counts[day] || 0, off: day < first || day > last });
  while (out.length % 7) out.push(null);
  return out;
}

/** A small release's few lines are its whole list, so they are not said twice. */
export const shortToo = (lines, count) => !count || count > lines + 3;

/** PURE: the text cut at the search word: { text, hit }. */
export function markHits(text, query) {
  const q = String(query || '').trim().toLowerCase();
  const at = q ? text.toLowerCase().indexOf(q) : -1;
  if (at < 0) return [{ text, hit: false }];
  return [{ text: text.slice(0, at), hit: false }, { text: text.slice(at, at + q.length), hit: true }, { text: text.slice(at + q.length), hit: false }].filter((p) => p.text);
}

/* == The rules the release tool holds the files to == */
const plain = (where, text, max) => {
  if (typeof text !== 'string' || !text.trim()) return [`${where}: empty words`];
  const out = [];
  if (text.length > max) out.push(`${where}: longer than ${max}: ${text}`);
  if (/[–—]/.test(text)) out.push(`${where}: a dash a player should not see: ${text}`);
  if (/\/Users\/|\/home\/|https?:/.test(text)) out.push(`${where}: a path or link: ${text}`);
  if (/#\d/.test(text)) out.push(`${where}: a ticket number: ${text}`);
  return out;
};

/** PURE: the problems with play/changes.json ([] when it is fine). */
export function validateChanges(data) {
  if (data?.format !== CHANGES_FORMAT) return [`format is not ${CHANGES_FORMAT}`];
  if (!Array.isArray(data.releases) || !data.releases.length) return ['no releases'];
  const out = [];
  data.releases.forEach((r, i) => {
    if (i && compareVersions(data.releases[i - 1].version, r.version) <= 0) out.push(`${r.version}: not newest first`);
    if (!DAY.test(String(r.date || ''))) out.push(`${r.version}: date is not YYYY-MM-DD`);
    if (!Array.isArray(r.changes) || !r.changes.length) { out.push(`${r.version}: no changes`); return; }
    const seen = new Set();
    for (const c of r.changes) {
      if (!AREA_NAME[c?.[0]]) out.push(`${r.version}: ${c?.[0]} is not a part of the game`);
      if (!KIND_NAME[c?.[1]]) out.push(`${r.version}: ${c?.[1]} is not new, better or fixed`);
      out.push(...plain(r.version, c?.[2], MAX_CHANGE));
      if (seen.has(c?.[2])) out.push(`${r.version}: said twice: ${c[2]}`);
      seen.add(c?.[2]);
    }
  });
  return out;
}

/** PURE: the problems with play/highlights.json: `all` is play/whats-new-all.json, `hasFile(name)` whether a picture is there. */
export function validateHighlights(data, all, hasFile = () => true) {
  if (data?.format !== HIGHLIGHTS_FORMAT) return [`format is not ${HIGHLIGHTS_FORMAT}`];
  if (!Array.isArray(data.highlights)) return ['no highlights list'];
  const releases = Object.fromEntries(releasesOf(all).map((r) => [r.version, r]));
  const out = [];
  const ids = new Set();
  data.highlights.forEach((h, i) => {
    const at = `highlight ${h?.id || i}`;
    if (!/^[a-z0-9-]+$/.test(String(h?.id || '')) || ids.has(h.id)) out.push(`${at}: no id of its own`);
    ids.add(h?.id);
    if (i && compareVersions(data.highlights[i - 1].version, h.version) < 0) out.push(`${at}: not newest first`);
    const lines = releases[h?.version]?.lines;
    if (!lines) out.push(`${at}: ${h?.version} is not a release`);
    if (!Array.isArray(h?.covers) || h.covers.some((n) => !lines?.[n])) out.push(`${at}: covers a line ${h?.version} does not have`);
    if (![1, 2, 3].includes(h?.size)) out.push(`${at}: size is not 1, 2 or 3`);
    if (!AREA_NAME[h?.area]) out.push(`${at}: ${h?.area} is not a part of the game`);
    out.push(...plain(at, h?.name, 40), ...plain(at, h?.short, 40), ...plain(at, h?.text, 200), ...plain(at, h?.alt, 160), ...plain(at, h?.find, MAX_CHANGE));
    if (h?.more && !(Array.isArray(h.more) && h.more.length === 2 && /^\/[\w/#-]+$/.test(h.more[1]))) out.push(`${at}: more is not [words, a page of the site]`);
    for (const f of [h?.file, h?.clip].filter((x, n) => n === 0 || x)) if (!/^[\w-]+\.(webp|mp4)$/.test(String(f || '')) || !hasFile(f)) out.push(`${at}: no picture ${PICTURES_PATH}${f}`);
  });
  return out;
}

/** The two files as text: a change a line, so a diff reads as a list. */
export function formatChanges(data) {
  const rel = (r) => `    {"version": ${JSON.stringify(r.version)}, "date": ${JSON.stringify(r.date)}, "changes": [\n${r.changes.map((c) => `      ${JSON.stringify(c)}`).join(',\n')}\n    ]}`;
  return `{\n  "format": ${JSON.stringify(CHANGES_FORMAT)},\n  "about": ${JSON.stringify(data.about || '')},\n  "releases": [\n${data.releases.map(rel).join(',\n')}\n  ]\n}\n`;
}
