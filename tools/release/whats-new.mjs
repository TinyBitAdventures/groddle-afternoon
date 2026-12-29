#!/usr/bin/env node
/**
 * What's new (#745): the few player-facing lines per release that the loading card shows after an
 * update and the What's new window shows from the Menu (js/whats-new.js, js/ui/whats-new-window.js).
 * Two files, the same format: public/play/whats-new-all.json holds every release since v0.1.0 (the
 * window's All versions list, fetched only when it opens) and public/play/whats-new.json its newest
 * KEEP_RELEASES (read on every load). This tool writes both from the first. The lines start from
 * the release notes draft (tools/release/notes.mjs, the same Emoji-Log subjects tools/release/status.mjs
 * --notes prints).
 *
 *   node tools/release/whats-new.mjs                    print the draft for the next release, write nothing
 *   node tools/release/whats-new.mjs --release=vX.Y.Z   add the release's entry (today's date, and the lines
 *                                                       research/release/whats-new-next.json holds for that
 *                                                       version, previewed at /explainer/release; else the first
 *                                                       MAX_LINES drafted lines, NEW first) and print it;
 *                                                       then trim it in whats-new-all.json to what players
 *                                                       will notice most, in short plain words, rerun with
 *                                                       --sync, and rerun tools/data-versions/build.mjs
 *   node tools/release/whats-new.mjs --backfill         draft an entry for every vX.Y.Z tag the file lacks
 *                                                       from its published GitHub release notes (gh release
 *                                                       view; --from=DIR reads DIR/<tag>.json saved from
 *                                                       `gh release view <tag> --json body,publishedAt,tagName`
 *                                                       instead), dated the day it was published; --print
 *                                                       shows the drafts and writes nothing. Edit the lines
 *                                                       by hand after, as for --release.
 *   node tools/release/whats-new.mjs --sync             rewrite whats-new.json from whats-new-all.json
 *   node tools/release/whats-new.mjs --check            exit 1 when a file is malformed, the two disagree,
 *                                                       a tag has no entry or the newest is behind the tag
 *                                                       (tests/whats-new.test.js runs it)
 *
 * I967 (Austin 2026-12-29): two more files feed the window's tabs and the website's What's New page.
 * --release adds the release to both from whats-new-next.json:
 *   play/changes.json     every change a player would notice, a short line each: the draft's
 *                         changes: [{ "a": part of the game, "k": "new"|"better"|"fixed", "t": words }]
 *                         (js/whats-new-days.js AREAS), else drafted from the commit subjects, to trim.
 *   play/highlights.json  the lines with a picture: a line's own "pic": { id, size, area, name, short,
 *                         text, find, more, file, clip, alt }, its picture (1080 x 720 webp) already in
 *                         public/play/whats-new/ (tools/release/picture.mjs takes one). A line without one
 *                         shows as text, and so does one whose picture Austin sent back or left out on
 *                         /explainer/release (research/release/picture-picks.json).
 * --check holds both to validateChanges and validateHighlights, and to having the newest release.
 *
 * Each write also puts the newest release's lines into both play pages (pageWithNews), so the loading
 * card shows them the moment it is drawn.
 *
 * --release and --backfill never overwrite an entry the file already has (a hand-trimmed entry stays)
 * unless --force. --date=YYYY-MM-DD sets --release's date.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildOnlinePage } from '../play-online/build.mjs';
import {
  CHANGES_FORMAT, CHANGES_PATH, HIGHLIGHTS_FORMAT, HIGHLIGHTS_PATH, MAX_CHANGE, PICTURES_PATH, formatChanges, validateChanges, validateHighlights,
} from '../../public/js/whats-new-days.js?v=85439e51';
import { GAME_DIR } from '../repos.mjs';
import { forNotes, git, heldBack, lastTag, nextVersion, noteText, since } from './notes.mjs';
import {
  KEEP_RELEASES, MAX_LINE, MAX_LINES, WHATS_NEW_ALL_PATH, WHATS_NEW_FORMAT, WHATS_NEW_PATH, WHATS_NEW_REQUEST_EVENT, WHATS_NEW_TEXT, compareVersions, validateWhatsNew, whatsNewFor,
} from '../../public/js/whats-new.js?v=62fff1c8';

export const FILE = join(GAME_DIR, 'public', WHATS_NEW_PATH);
export const ALL_FILE = join(GAME_DIR, 'public', WHATS_NEW_ALL_PATH);
/** The next release's lines as they are written, previewed at /explainer/release: research, outside git. */
const PLAY_PAGE = join(GAME_DIR, 'public/play/index.html');
const ONLINE_PAGE = join(GAME_DIR, 'public/play/online/index.html');
export const NEXT_FILE = join(GAME_DIR, '../research/release/whats-new-next.json');
const PICKS_FILE = join(NEXT_FILE, '../picture-picks.json');

/** The hand-written lines for `version` ({ version, lines: [{ text }] }), or null when the draft is for another release. */
export function handWritten(version, file = NEXT_FILE) {
  if (!existsSync(file)) return null;
  const draft = JSON.parse(readFileSync(file, 'utf8'));
  const lines = draft.version === version ? (draft.lines || []).map((l) => String(l?.text || '').trim()).filter(Boolean) : [];
  return lines.length ? lines : null;
}

export const CHANGES_FILE = join(GAME_DIR, 'public', CHANGES_PATH);
export const HIGHLIGHTS_FILE = join(GAME_DIR, 'public', HIGHLIGHTS_PATH);

/** The whole draft for `version`, or null when it is for another release. */
export function nextDraft(version, file = NEXT_FILE) {
  if (!existsSync(file)) return null;
  const draft = JSON.parse(readFileSync(file, 'utf8'));
  return draft.version === version ? draft : null;
}

const ABOUT = 'What the loading card shows after an update (#745): per release, newest first, up to five short player-facing lines. Written by tools/release/whats-new.mjs.';
const ABOUT_ALL = "Every release's few player-facing lines, newest first, for the What's new window's All versions list (#745). whats-new.json is its newest releases. Written by tools/release/whats-new.mjs.";

const ORDER = ['📦 NEW', '👌 IMPROVE', '🐛 FIX'];

/** The drafted lines for the commits since the last tag: NEW, then IMPROVE, then FIX, newest first in each. */
export function draftLines(commits) {
  const rank = (c) => ORDER.findIndex((p) => c.subject.startsWith(p));
  return commits
    .filter(forNotes)
    .map((c, i) => ({ c, i }))
    .sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i)
    .map(({ c }) => noteText(c.subject).replace(/\s*[–—]\s*/g, ', '));
}

export function readFile(file = ALL_FILE) {
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { format: WHATS_NEW_FORMAT, about: file === FILE ? ABOUT : ABOUT_ALL, releases: [] };
}

export const formatFile = (data) => `${JSON.stringify(data, null, 2)}\n`;

/** PURE: the short file (whats-new.json) from the whole history: its newest KEEP_RELEASES releases. */
export function recentOf(all) {
  return { format: WHATS_NEW_FORMAT, about: ABOUT, releases: (all?.releases || []).slice(0, KEEP_RELEASES) };
}

const NEWS_BLOCK = /( *<!-- whats-new:start [^\n]*-->\n)[\s\S]*?( *<!-- whats-new:end -->)/;
const html = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * PURE: the newest release's lines as the play page's own markup, the same section js/whats-new.js
 * mountWhatsNew builds, with See all notes working before the game's code is in.
 */
export function newsHtml(data) {
  const shown = whatsNewFor(data, null);
  if (!shown) return '';
  return `        <section class="boot-loader-news" data-news="${html(shown.version)}">
          <h3>${html(shown.title)}</h3>
          <ul>
${shown.lines.map((l) => `            <li>${html(l)}</li>`).join('\n')}
          </ul>
          <button type="button" class="boot-loader-news-more">${WHATS_NEW_TEXT.more}</button>
        </section>
        <script id="boot-news">
          (function bootNews(w, d) {
            var news = d.querySelector('.boot-loader-news');
            var more = news.querySelector('button');
            news.setAttribute('data-at', String(w.performance ? w.performance.now() : 0));
            more.addEventListener('click', function () {
              d.documentElement.dataset.whatsNew = 'queued';
              d.dispatchEvent(new Event('${WHATS_NEW_REQUEST_EVENT}'));
              more.textContent = '${WHATS_NEW_TEXT.queued}';
              more.disabled = true;
            });
          })(window, document);
        </script>
`;
}

/** PURE: the play page with those lines between its whats-new marks. */
export function pageWithNews(page, data) {
  if (!NEWS_BLOCK.test(page)) throw new Error('play/index.html has no whats-new:start and whats-new:end marks');
  return page.replace(NEWS_BLOCK, (m, start, end) => `${start}${newsHtml(data)}${end}`);
}

/** Writes the newest lines into both play pages (the multiplayer one is built from the solo one). */
export function writePages(data) {
  const page = pageWithNews(readFileSync(PLAY_PAGE, 'utf8'), data);
  writeFileSync(PLAY_PAGE, page);
  writeFileSync(ONLINE_PAGE, buildOnlinePage(page));
}

/** Writes the whole history, the short file from it, and the newest lines into the play pages. */
export function writeFiles(all, { file = FILE, allFile = ALL_FILE } = {}) {
  const whole = { format: WHATS_NEW_FORMAT, about: all.about || ABOUT_ALL, releases: all.releases };
  writeFileSync(allFile, formatFile(whole));
  writeFileSync(file, formatFile(recentOf(whole)));
  if (file === FILE) writePages(whole);
}

/** Every vX.Y.Z tag reachable from `ref`, newest first. */
export function tagsAt(dir = GAME_DIR, ref = 'HEAD') {
  let out = '';
  try {
    out = git(dir, 'tag', '--merged', ref, '--list', 'v[0-9]*');
  } catch {
    return [];
  }
  return out.split('\n').filter((t) => /^v\d+\.\d+\.\d+$/.test(t)).sort((a, b) => compareVersions(b, a));
}

/** The words a player would not want on a highlight: the pairing line, links, developer asides. */
const NOT_FOR_PLAYERS = /pairs with|groddle-afternoon-(server|site)|\b(server|site) v\d|https?:|\/users\/|\/home\/|pull request|\bCI\b|\btests?\b/i;
/** A section a player would not read for what changed in the game. */
const DEV_SECTION = /developer|contributor|under the hood|internal/i;

/** PURE: one release-notes bullet in a highlight's words: plain, no ticket numbers, at most MAX_LINE characters. */
export function highlightOf(bullet) {
  let t = String(bullet)
    .replace(/\*\*|__|`/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\s*\((?:[^()]*#\d+[^()]*)\)/g, '')
    .replace(/\s*#\d+\b/g, '')
    .replace(/\s*[–—]\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!t) return '';
  if (t.length > MAX_LINE) {
    // The first sentence, else the words up to a clause break, else whole words.
    const sentence = /^(.{30,}?[.!?])\s/.exec(t);
    if (sentence && sentence[1].length <= MAX_LINE) t = sentence[1];
    else {
      const head = t.slice(0, MAX_LINE);
      const cut = Math.max(head.lastIndexOf(': '), head.lastIndexOf('; '), head.lastIndexOf(', '));
      t = `${(cut >= 40 ? head.slice(0, cut) : head.slice(0, head.lastIndexOf(' '))).replace(/[,;:\s]+$/, '')}.`;
    }
  }
  if (!/[.!?)]$/.test(t)) t += '.';
  return t.length > MAX_LINE ? `${t.slice(0, t.lastIndexOf(' ', MAX_LINE - 1))}.` : t;
}

/**
 * PURE: a release's drafted highlights from its published notes (a GitHub release body): the
 * top-level bullets in order, sections for developers left out, each made a highlight.
 */
export function draftFromBody(body) {
  const out = [];
  let dev = false;
  for (const raw of String(body || '').split('\n')) {
    const heading = /^\s*(?:#{1,6}\s+(.+)|\*\*(.+?)\*\*\s*:?\s*)$/.exec(raw);
    if (heading) {
      dev = DEV_SECTION.test(heading[1] || heading[2]);
      continue;
    }
    const bullet = /^[-*] (.+)$/.exec(raw);
    if (!bullet || dev || NOT_FOR_PLAYERS.test(bullet[1])) continue;
    const line = highlightOf(bullet[1]);
    if (line && !out.includes(line)) out.push(line);
  }
  return out;
}

/** The day a release was published (YYYY-MM-DD), on the studio's clock (US Eastern). */
export function publishedDay(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

/** A tag's published release notes: { body, publishedAt, tagName }, from DIR/<tag>.json or gh. */
export function releaseNotes(tag, { from = '' } = {}) {
  if (from) return JSON.parse(readFileSync(join(from, `${tag}.json`), 'utf8'));
  return JSON.parse(execFileSync('gh', ['release', 'view', tag, '-R', 'TinyBitAdventures/groddle-afternoon', '--json', 'body,publishedAt,tagName'], { encoding: 'utf8' }));
}

/**
 * PURE: the history with an entry for every tag it lacks, drafted from `notesOf(tag)`; `force`
 * redrafts every tag. Returns { data, added }.
 */
export function withBackfill(data, tags, notesOf, { force = false } = {}) {
  const have = new Set((data.releases || []).map((r) => r.version));
  let next = { format: WHATS_NEW_FORMAT, about: data.about || ABOUT_ALL, releases: [...(data.releases || [])] };
  const added = [];
  for (const tag of tags) {
    if (have.has(tag) && !force) continue;
    const notes = notesOf(tag);
    const lines = draftFromBody(notes.body).slice(0, MAX_LINES);
    next = withRelease(next, { version: tag, date: publishedDay(notes.publishedAt), lines, force: true, keep: Infinity });
    added.push(tag);
  }
  return { data: next, added };
}

/** Which part of the game a commit's words are about, by the words themselves; a draft to look over. */
const AREA_WORDS = [
  ['site', /\b(website|the site|Encyclopedia|Community Creations|Clothing maker|Map maker|community boards?)\b/i],
  ['looks', /\b(clothes|clothing|wardrobe|hats?|hair|glasses|Character builder|avatar)\b/i],
  ['homes', /\b(homes?|houses?|gardens?|decorate|furniture|cabinets?|towers?|yards?|treehouses?|apartments?|quarters?|halls?|doors?|walls?|floors?)\b/i],
  ['quests', /\b(quests?|skills?|badges?|feats?|races?|imagination|upgrades?|cards?|learning)\b/i],
  ['people', /\b(chat|buddies|buddy|mail|IMs?|party|parties|friends?|group|presents?|gifts?)\b/i],
  ['nature', /\b(piggy|piggies|chickens?|butterfl(?:y|ies)|animals?|rooks?|trees?|plants?|frogs?|foxes)\b/i],
  ['items', /\b(items?|pack|bags?|make|recipes?|vendors?|sell|buy|tools?|machines?|food|auctions?|currants)\b/i],
  ['screen', /\b(settings|menus?|windows?|phones?|tablets?|touch|keys?|screen|sound|music|loads?|loading|faster|smoother)\b/i],
];
export const areaOf = (text) => AREA_WORDS.find(([, re]) => re.test(text))?.[0] || 'world';
const KIND_OF = { NEW: 'new', IMPROVE: 'better', FIX: 'fixed' };

/** PURE: a release's changes drafted from its commits, for a release whose draft lists none. */
export function draftChanges(commits) {
  const out = [];
  for (const c of commits) {
    const kind = heldBack(c.subject) ? '' : KIND_OF[/^\S+ (NEW|IMPROVE|FIX): /u.exec(c.subject)?.[1]];
    let text = noteText(c.subject).replace(/\s*\((?:[^()]*(?:#|\b[WI])\d+[^()]*)\)/g, '').replace(/\s*#\d+\b/g, '').replace(/\s*[–—]\s*/g, ', ').trim();
    if (!kind || !text) continue;
    if (text.length >= MAX_CHANGE) text = text.slice(0, text.lastIndexOf(' ', MAX_CHANGE - 2)).replace(/[,;:\s]+$/, '');
    if (!/[.!?)]$/.test(text)) text += '.';
    if (!out.some((x) => x[2] === text)) out.push([areaOf(text), kind, text]);
  }
  return out;
}

/** PURE: the changes the draft lists, as the file keeps them (null when it lists none). */
export function writtenChanges(draft) {
  const rows = (draft?.changes || []).map((c) => [c?.a, c?.k, String(c?.t || '').trim()]).filter((c) => c[2]);
  return rows.length ? rows : null;
}

/** What Austin said to a picture on /explainer/release: 'keep', 'again', 'text' or ''. An answer is for the file as it was then. */
export function pickOf(pic, picks = {}, sumOf = pictureSum) {
  const said = picks?.[pic?.id];
  return said && said.sum && said.sum === sumOf(pic.file) ? said.pick : '';
}
/** The first 12 of a picture's sha256, as src/AdminRelease.php writes beside an answer ('' with no file). */
export function pictureSum(file) {
  const path = join(GAME_DIR, 'public', PICTURES_PATH, String(file || ''));
  return file && existsSync(path) ? createHash('sha256').update(readFileSync(path)).digest('hex').slice(0, 12) : '';
}
/** The answers given for `version`'s pictures: { id: { pick, note, sum, at } }. */
export function readPicks(version, file = PICKS_FILE) {
  const data = readJson(file);
  return data?.version === version ? data.picks || {} : {};
}

/**
 * PURE: the draft's lines that have a picture, as highlights.json keeps them. `index` counts only the lines that ship.
 * One Austin sent back or left as text ships as text.
 */
export function writtenHighlights(draft, picks = {}, sumOf = pictureSum) {
  const lines = (draft?.lines || []).filter((l) => String(l?.text || '').trim()).slice(0, MAX_LINES);
  return lines.flatMap((l, index) => [l.pic].flat().filter((p) => p && !['again', 'text'].includes(pickOf(p, picks, sumOf))).map(({ id, size = 1, ...rest }) => ({ id, version: draft.version, covers: [index], size, ...rest })));
}

const byVersion = (a, b) => compareVersions(b.version, a.version);
/** PURE: the changes file with `version`'s list put in (replacing one it had). */
export function withChanges(data, { version, date, changes }) {
  return { format: CHANGES_FORMAT, about: data?.about || '', releases: [{ version, date, changes }, ...(data?.releases || []).filter((r) => r.version !== version)].sort(byVersion) };
}
/** PURE: the highlights file with `version`'s pictures put in. */
export function withHighlights(data, version, highlights) {
  return { format: HIGHLIGHTS_FORMAT, about: data?.about || '', highlights: [...highlights, ...(data?.highlights || []).filter((h) => h.version !== version)].sort(byVersion) };
}

/** The problems with the two lists ([] when fine), against the whole history. */
export function checkLists(all, { changes = readJson(CHANGES_FILE), highlights = readJson(HIGHLIGHTS_FILE), hasFile = (f) => existsSync(join(GAME_DIR, 'public', PICTURES_PATH, f)) } = {}) {
  const out = [...validateChanges(changes).map((p) => `${CHANGES_PATH}: ${p}`), ...validateHighlights(highlights, all, hasFile).map((p) => `${HIGHLIGHTS_PATH}: ${p}`)];
  const newest = all?.releases?.[0]?.version;
  if (newest && changes?.releases?.[0]?.version !== newest) out.push(`${CHANGES_PATH}: no changes for ${newest}: run node tools/release/whats-new.mjs --changes=${newest}`);
  return out;
}
const readJson = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null);

/** Writes `version` into both lists from the draft (or its commits). Returns { rows, drafted, pictures }. */
export function writeLists({ version, date, commits = [] }) {
  const draft = nextDraft(version);
  const written = writtenChanges(draft);
  const rows = written || draftChanges(commits);
  if (rows.length) writeFileSync(CHANGES_FILE, formatChanges(withChanges(readJson(CHANGES_FILE), { version, date, changes: rows })));
  const pictures = writtenHighlights(draft, readPicks(version));
  if (pictures.length) writeFileSync(HIGHLIGHTS_FILE, formatFile(withHighlights(readJson(HIGHLIGHTS_FILE), version, pictures)));
  return { rows: rows.length, drafted: !written, pictures: pictures.length };
}

function parse(file, rel) {
  if (!existsSync(file)) return { problem: `${rel} is missing` };
  try {
    return { data: JSON.parse(readFileSync(file, 'utf8')) };
  } catch (err) {
    return { problem: `${rel}: ${err.message}` };
  }
}

/**
 * The problems with the two files ([] when fine): each one's shape (validateWhatsNew), the short file
 * not the newest KEEP_RELEASES of the whole history, a vX.Y.Z tag at HEAD with no entry, and the
 * newest entry older than the newest tag (a release that forgot its lines).
 */
export function checkFile(file = FILE, dir = GAME_DIR, allFile = ALL_FILE) {
  const recent = parse(file, WHATS_NEW_PATH);
  const whole = parse(allFile, WHATS_NEW_ALL_PATH);
  const out = [recent.problem, whole.problem].filter(Boolean);
  if (out.length) return out;
  out.push(...validateWhatsNew(recent.data), ...validateWhatsNew(whole.data, { all: true }).map((p) => `all: ${p}`));
  if (JSON.stringify(recent.data.releases) !== JSON.stringify(recentOf(whole.data).releases)) {
    out.push(`${WHATS_NEW_PATH} is not the newest ${KEEP_RELEASES} releases of ${WHATS_NEW_ALL_PATH}: run node tools/release/whats-new.mjs --sync`);
  }
  if (file === FILE) {
    out.push(...checkLists(whole.data));
    const page = readFileSync(PLAY_PAGE, 'utf8');
    if (page !== pageWithNews(page, recent.data)) out.push('play/index.html does not carry the newest lines: run node tools/release/whats-new.mjs --sync');
  }
  const have = new Set(whole.data.releases.map((r) => r?.version));
  const missing = tagsAt(dir, 'HEAD').filter((t) => !have.has(t));
  if (missing.length) out.push(`no entry for ${missing.join(', ')}: run node tools/release/whats-new.mjs --backfill`);
  const tag = lastTag(dir, 'HEAD');
  const newest = whole.data.releases[0]?.version;
  if (tag && newest && compareVersions(newest, tag) < 0) out.push(`newest entry ${newest} is behind the tag ${tag}: run node tools/release/whats-new.mjs --release=${tag}`);
  return out;
}

/** Adds (or with force replaces) a release's entry; returns the new data, at most `keep` releases. */
export function withRelease(data, { version, date, lines, force = false, keep = Infinity }) {
  const releases = Array.isArray(data.releases) ? data.releases.filter((r) => r.version !== version) : [];
  if (!force && releases.length !== (data.releases || []).length) throw new Error(`${version} is in ${WHATS_NEW_ALL_PATH} already (--force replaces it)`);
  releases.push({ version, date, lines: lines.slice(0, MAX_LINES) });
  releases.sort((a, b) => compareVersions(b.version, a.version));
  return { format: WHATS_NEW_FORMAT, about: data.about || ABOUT_ALL, releases: releases.slice(0, keep) };
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const opt = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
  if (args.includes('--check')) {
    const problems = checkFile();
    for (const p of problems) console.error(`whats-new: ${p}`);
    if (problems.length) process.exit(1);
    console.log(`whats-new: ${WHATS_NEW_ALL_PATH} ok (${readFile().releases.length} releases), ${WHATS_NEW_PATH} its newest ${readFile(FILE).releases.length}`);
    process.exit(0);
  }
  if (args.includes('--sync')) {
    writeFiles(readFile());
    console.log(`whats-new: wrote ${WHATS_NEW_PATH} and the play pages from ${WHATS_NEW_ALL_PATH}`);
    process.exit(0);
  }
  if (args.includes('--backfill')) {
    const from = opt('from') || '';
    const { data, added } = withBackfill(readFile(), tagsAt(), (tag) => releaseNotes(tag, { from }), { force: args.includes('--force') });
    for (const r of data.releases.filter((x) => added.includes(x.version))) {
      console.log(`${r.version} (${r.date}):`);
      for (const l of r.lines) console.log(`  - ${l}`);
    }
    if (!args.includes('--print')) writeFiles(data);
    console.log(`whats-new: ${added.length} drafted${args.includes('--print') ? ' (--print: nothing written)' : `, written to ${WHATS_NEW_ALL_PATH}; edit them to the few lines players notice most, then --sync and --check`}`);
    process.exit(0);
  }
  const tag = lastTag(GAME_DIR, 'HEAD');
  // --changes=vX.Y.Z: only the two lists, for a release that is in whats-new-all.json already.
  const listsFor = opt('changes');
  if (listsFor) {
    const releases = readFile().releases;
    const i = releases.findIndex((r) => r.version === listsFor);
    if (i < 0) {
      console.error(`whats-new: ${listsFor} is not in ${WHATS_NEW_ALL_PATH}`);
      process.exit(2);
    }
    const end = tagsAt().includes(listsFor) ? listsFor : 'HEAD';
    const r = writeLists({ version: listsFor, date: releases[i].date, commits: since(GAME_DIR, tagsAt().find((t) => compareVersions(t, listsFor) < 0) || '', end) });
    console.log(`whats-new: ${listsFor}: ${r.rows} changes${r.drafted ? ' drafted from its commits, to trim' : ''}, ${r.pictures} pictures`);
    process.exit(0);
  }
  const commits = since(GAME_DIR, tag, 'HEAD');
  const lines = draftLines(commits);
  const version = opt('release') || nextVersion(tag, commits);
  if (!opt('release')) {
    console.log(`Draft for ${version} (${lines.length} player-facing commits since ${tag || 'the start'}); --release=${version} writes the first ${MAX_LINES}:`);
    for (const l of lines) console.log(`  - ${l}${l.length > MAX_LINE ? `  (${l.length} chars: shorten)` : ''}`);
    process.exit(0);
  }
  if (!/^v\d+\.\d+\.\d+$/.test(version)) {
    console.error(`whats-new: --release=${version} is not vX.Y.Z`);
    process.exit(2);
  }
  const date = opt('date') || today();
  const written = handWritten(version);
  let next;
  try {
    next = withRelease(readFile(), { version, date, lines: written || lines, force: args.includes('--force') });
  } catch (err) {
    console.error(`whats-new: ${err.message}`);
    process.exit(1);
  }
  writeFiles(next);
  console.log(`whats-new: wrote ${version} (${date}) to ${WHATS_NEW_ALL_PATH} and ${WHATS_NEW_PATH}:`);
  for (const l of next.releases.find((r) => r.version === version).lines) console.log(`  - ${l}`);
  const lists = writeLists({ version, date, commits });
  console.log(`whats-new: ${lists.rows} changes in ${CHANGES_PATH}${lists.drafted ? ' DRAFTED from the commits: put them in plain words' : ''}, ${lists.pictures} pictures in ${HIGHLIGHTS_PATH}`);
  if (written) console.log(`Lines from ${NEXT_FILE}. Next: --check and node tools/data-versions/build.mjs.`);
  else console.log(`Trim these in ${WHATS_NEW_ALL_PATH} to the ${MAX_LINES} players will notice most (short, plain words, at most ${MAX_LINE} characters), then --sync, --check and node tools/data-versions/build.mjs.`);
  const problems = checkFile();
  for (const p of problems) console.log(`  still to fix: ${p}`);
}
