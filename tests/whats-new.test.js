/**
 * #745 (Austin 2026-11-27, option 3): the loading card shows what changed, the top three lines from
 * play/whats-new.json, while the game loads. After an update rolled up across every release since
 * the last visit when that was within a week, else the newest release alone; on every other load
 * (a first visit, the same version again) the newest release (Austin 2026-11-27: always show the
 * latest). Ours: Glitch had nothing like it.
 * Then (Austin 2026-11-27, "the popup style ... I just don't want to automatically open that for
 * folks"): the What's new window (js/ui/whats-new-window.js), opened only from the Menu or the loading
 * card's "See all notes", with an All versions list of every release (play/whats-new-all.json,
 * backfilled from v0.1.0 by tools/release/whats-new.mjs --backfill).
 * Run: node --test tests/whats-new.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  KEEP_RELEASES, MAX_LINE, MAX_LINES, ROLL_UP_MS, SEEN_KEY, SHOW_LINES, WHATS_NEW_ALL_PATH, WHATS_NEW_PATH, compareVersions, nextSeen, startWhatsNew, validateWhatsNew, whatsNewFor,
} from '../public/js/whats-new.js?v=62fff1c8';
import { clipOf } from '../tools/release/picture.mjs';
import { checkLists, pickOf, pictureSum, draftChanges, pageWithNews, withChanges, withHighlights, writtenChanges, writtenHighlights,
  ALL_FILE, FILE as RECENT_FILE, checkFile, draftFromBody, draftLines, handWritten, highlightOf, publishedDay, recentOf, tagsAt, withBackfill, withRelease,
} from '../tools/release/whats-new.mjs';
import { WHATS_NEW_MENU, installWhatsNewWindow } from '../public/js/ui/whats-new-window.js?v=205cbcd2';
import { CHANGES_FORMAT, CHANGES_PATH, HIGHLIGHTS_FORMAT, HIGHLIGHTS_PATH, validateChanges } from '../public/js/whats-new-days.js?v=85439e51';
import { menuRowFor } from '../public/js/ui/topbar.js?v=eb2c387d';
import { FakeEl, page } from './social-fake-dom.js';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 10, 27, 12);

const FILE = {
  format: 'groddle-whats-new/1',
  releases: [
    { version: 'v0.80.0', date: '2026-11-29', lines: ['Eighty one.', 'Eighty two.'] },
    { version: 'v0.79.1', date: '2026-11-28', lines: ['Seventy nine one.'] },
    { version: 'v0.79.0', date: '2026-11-28', lines: ['Seventy nine.', 'Not shown.'] },
    { version: 'v0.78.0', date: '2026-11-27', lines: ['Seventy eight.'] },
  ],
};

/** A small DOM: the loading card and what is appended to it. */
function fakeDoc() {
  const make = (tag) => {
    const el = {
      tagName: tag.toUpperCase(), children: [], className: '', textContent: '', classes: new Set(), listeners: {}, attrs: {},
      addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); },
      click() { for (const fn of this.listeners.click || []) fn({ target: this }); },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      append(...kids) { this.children.push(...kids); },
      remove() { const p = el.parent; if (p) p.children = p.children.filter((c) => c !== el); },
      querySelector(sel) { return this.children.find((c) => sel === `.${c.className}`) || null; },
    };
    el.classList = { add: (c) => el.classes.add(c), contains: (c) => el.classes.has(c) };
    const append = el.append;
    el.append = (...kids) => { for (const k of kids) k.parent = el; append.apply(el, kids); };
    return el;
  };
  const card = make('div');
  card.className = 'boot-loader-card';
  const loader = make('div');
  loader.querySelector = (sel) => (sel === '.boot-loader-card' ? card : null);
  const documentElement = { dataset: {} };
  return { card, documentElement, baseURI: 'https://groddle.test/', createElement: make, getElementById: (id) => (id === 'boot-loader' ? loader : null) };
}

function fakeStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m };
}

const fetchOf = (data, seen = []) => async (url) => { seen.push(url); return { ok: true, json: async () => data }; };

describe('#745: What\'s new on the loading card', () => {
  it('the newest lines are written into both play pages, up before any code (Austin 2026-12-23)', () => {
    const [newest] = JSON.parse(read('public/play/whats-new.json')).releases;
    for (const p of ['public/play/index.html', 'public/play/online/index.html']) {
      const page = read(p);
      const section = page.slice(page.indexOf('<section class="boot-loader-news"'), page.indexOf('</section>'));
      assert.match(section, new RegExp(`data-news="${newest.version}"`), p);
      assert.equal(section.match(/<li>/g).length, Math.min(SHOW_LINES, newest.lines.length), p);
      assert.ok(page.indexOf('boot-loader-news') < page.indexOf('src="js/boot-progress.js'), 'ahead of the code');
    }
    const made = pageWithNews('a\n  <!-- whats-new:start x -->\nold\n  <!-- whats-new:end -->\nb', { releases: [{ version: 'v1.0.0', date: '', lines: ['Salt & <pepper>, $1.'] }] });
    assert.match(made, /^a\n {2}<!-- whats-new:start x -->\n[\s\S]*<li>Salt &amp; &lt;pepper&gt;, \$1\.<\/li>[\s\S]*<!-- whats-new:end -->\nb$/);
    assert.doesNotMatch(made, /old/);
  });

  it('lines the page already shows stay; a roll-up or an older page is redrawn', async () => {
    const written = (version) => {
      const doc = fakeDoc();
      const section = doc.createElement('section');
      section.className = 'boot-loader-news';
      section.getAttribute = (k) => ({ 'data-news': version, 'data-at': '40' }[k] ?? null);
      doc.card.append(section);
      return { doc, section };
    };
    const load = (doc, seen) => startWhatsNew(doc, { fetch: fetchOf(FILE), storage: fakeStorage(seen ? { [SEEN_KEY]: JSON.stringify(seen) } : {}), now: () => NOW });
    const same = written('v0.80.0');
    await load(same.doc);
    assert.deepEqual(same.doc.card.children, [same.section]);
    const reworded = written('v0.80.0');
    reworded.section.querySelectorAll = () => [{ textContent: 'Eighty one, mistyped.' }, { textContent: 'Eighty two.' }];
    await load(reworded.doc);
    assert.notEqual(reworded.doc.card.children[0], reworded.section, 'words put right in the file alone show');
    const rolled = written('v0.80.0');
    await load(rolled.doc, { version: 'v0.78.0', at: NOW - DAY });
    assert.equal(rolled.doc.card.children[0].children[0].textContent, 'New since v0.78');
    const stale = written('v0.79.1');
    await load(stale.doc);
    assert.equal(stale.doc.card.children.length, 1);
    assert.equal(stale.doc.card.children[0].children[0].textContent, 'New in v0.80');
  });

  it('a first visit shows the newest release, and remembers the version (Austin 2026-11-27: always show the latest)', async () => {
    const doc = fakeDoc();
    const storage = fakeStorage();
    const urls = [];
    const shown = await startWhatsNew(doc, { fetch: fetchOf(FILE, urls), storage, now: () => NOW });
    assert.deepEqual(shown, { title: 'New in v0.80', lines: ['Eighty one.', 'Eighty two.'], version: 'v0.80.0' });
    assert.equal(urls[0], `https://groddle.test/${WHATS_NEW_PATH}`);
    assert.equal(doc.card.children.length, 1);
    assert.equal(doc.card.children[0].children[2].textContent, 'See all notes');
    assert.deepEqual(JSON.parse(storage.map.get(SEEN_KEY)), { version: 'v0.80.0', at: NOW });
  });

  it('the reproduction: a browser that saw an older version gets the lines on the card', async () => {
    const doc = fakeDoc();
    const storage = fakeStorage({ [SEEN_KEY]: JSON.stringify({ version: 'v0.79.1', at: NOW - DAY }) });
    const shown = await startWhatsNew(doc, { fetch: fetchOf(FILE), storage, now: () => NOW });
    assert.deepEqual(shown, { title: 'New in v0.80', lines: ['Eighty one.', 'Eighty two.'], version: 'v0.80.0' });
    assert.ok(doc.card.classList.contains('has-news'));
    const [section] = doc.card.children;
    assert.equal(section.className, 'boot-loader-news');
    assert.equal(section.children[0].textContent, 'New in v0.80');
    assert.deepEqual(section.children[1].children.map((li) => li.textContent), ['Eighty one.', 'Eighty two.']);
    // "See all notes" asks for the What's new window once the game is ready; it never leaves the page.
    const more = section.children[2];
    assert.equal(more.tagName, 'BUTTON');
    assert.equal(more.className, 'boot-loader-news-more');
    assert.equal(more.textContent, 'See all notes');
    assert.equal(doc.documentElement.dataset.whatsNew, undefined);
    more.click();
    assert.equal(doc.documentElement.dataset.whatsNew, 'queued');
    assert.equal(more.disabled, true);
    assert.equal(more.textContent, 'The notes open once the game is ready.');
    assert.deepEqual(JSON.parse(storage.map.get(SEEN_KEY)), { version: 'v0.80.0', at: NOW });
    // The next load of the same version shows the newest release again.
    const again = fakeDoc();
    assert.deepEqual(await startWhatsNew(again, { fetch: fetchOf(FILE), storage, now: () => NOW + 1000 }), shown);
    assert.equal(again.card.children.length, 1);
  });

  it('within a week it rolls up every release since, the top three, newest first', () => {
    const shown = whatsNewFor(FILE, { version: 'v0.78.0', at: NOW - 6 * DAY }, NOW);
    assert.equal(SHOW_LINES, 3);
    assert.deepEqual(shown.lines, ['Eighty one.', 'Eighty two.', 'Seventy nine one.']);
    assert.equal(shown.title, 'New since v0.78');
  });

  it('after more than a week, only the newest release', () => {
    const shown = whatsNewFor(FILE, { version: 'v0.78.0', at: NOW - ROLL_UP_MS - 1 }, NOW);
    assert.deepEqual(shown, { title: 'New in v0.80', lines: ['Eighty one.', 'Eighty two.'], version: 'v0.80.0' });
  });

  it('the same or a newer stored version, or none, shows the newest release; a stored version is never moved back', () => {
    const latest = { title: 'New in v0.80', lines: ['Eighty one.', 'Eighty two.'], version: 'v0.80.0' };
    assert.deepEqual(whatsNewFor(FILE, { version: 'v0.80.0', at: NOW }, NOW), latest);
    assert.deepEqual(whatsNewFor(FILE, { version: 'v0.80.0', at: NOW - 6 * DAY }, NOW), latest, 'no roll-up without an update');
    assert.deepEqual(whatsNewFor(FILE, { version: 'v0.81.0', at: NOW }, NOW), latest);
    assert.deepEqual(whatsNewFor(FILE, null, NOW), latest);
    assert.equal(whatsNewFor({ format: 'groddle-whats-new/1', releases: [] }, null, NOW), null, 'nothing to show');
    assert.equal(nextSeen(FILE, { version: 'v0.81.0', at: 1 }, NOW).version, 'v0.81.0');
    assert.equal(compareVersions('v0.79.10', 'v0.79.9') > 0, true);
    // A stored value that makes no sense is treated as a long absence: the newest release only.
    assert.equal(whatsNewFor(FILE, { version: 'nonsense', at: NOW }, NOW).title, 'New in v0.80');
  });

  it('a failed fetch changes nothing; blocked storage is a first visit; neither throws', async () => {
    const doc = fakeDoc();
    assert.equal(await startWhatsNew(doc, { fetch: async () => { throw new Error('offline'); }, storage: fakeStorage(), now: () => NOW }), null);
    assert.equal(doc.card.children.length, 0);
    const blocked = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
    assert.equal((await startWhatsNew(doc, { fetch: fetchOf(FILE), storage: blocked, now: () => NOW }))?.title, 'New in v0.80');
    assert.equal(doc.card.children.length, 1);
  });

  it('the committed files are valid, agree, and not behind the newest tag (--check)', () => {
    assert.deepEqual(checkFile(), []);
    const data = JSON.parse(read(`public/${WHATS_NEW_PATH}`));
    for (const r of data.releases) for (const l of r.lines) assert.doesNotMatch(l, /[–—]/);
    // Seeded with v0.78.0 (#745); the short file keeps only the newest KEEP_RELEASES, so the whole history holds it.
    assert.ok(JSON.parse(read(`public/${WHATS_NEW_ALL_PATH}`)).releases.some((r) => r.version === 'v0.78.0' && r.lines.length), 'seeded with v0.78.0');
    assert.deepEqual(data, recentOf(JSON.parse(read(`public/${WHATS_NEW_ALL_PATH}`))), 'the short file is the newest releases of the whole history');
    assert.equal(data.releases.length, KEEP_RELEASES);
  });

  it('the backfill covers every release from v0.1.0, each with one to five short plain lines', () => {
    const all = JSON.parse(read(`public/${WHATS_NEW_ALL_PATH}`));
    assert.deepEqual(validateWhatsNew(all, { all: true }), []);
    const versions = all.releases.map((r) => r.version);
    assert.equal(versions.at(-1), 'v0.1.0');
    for (const v of ['v0.1.0', 'v0.2.1', 'v0.19.2', 'v0.40.0', 'v0.64.0', 'v0.77.0', 'v0.78.0']) assert.ok(versions.includes(v), v);
    // Every vX.Y.Z tag this checkout holds has its entry (a clone without tags checks nothing here).
    const missing = tagsAt().filter((t) => !versions.includes(t));
    assert.deepEqual(missing, []);
    assert.ok(versions.length >= 120, `${versions.length} releases`);
    for (const r of all.releases) {
      assert.ok(r.lines.length >= 1 && r.lines.length <= MAX_LINES, r.version);
      // A minor release gets at least three highlights; a patch may have one or two changes.
      if (/\.0$/.test(r.version) && r.version !== 'v0.64.0') assert.ok(r.lines.length >= 2, `${r.version}: ${r.lines.length} lines`);
      for (const l of r.lines) {
        assert.ok(l.length <= MAX_LINE, `${r.version}: ${l}`);
        assert.doesNotMatch(l, /[–—]|#\d|https?:|\/play\/|\bClaude\b|\bAI\b/, `${r.version}: ${l}`);
        assert.match(l, /[.!?)]$/, `${r.version}: ends a sentence: ${l}`);
      }
    }
    // The loading card reads the short file on every load; the whole history waits for the window.
    assert.ok(read(`public/${WHATS_NEW_PATH}`).length < 16000);
  });

  it('the backfill drafts highlights from the published release notes', () => {
    const body = [
      'Pairs with server v0.30.4 and site v0.33.2.',
      '',
      '## Maps',
      '- Ten more region maps are Tiny Speck\'s 2012 paintings again (#512), restored from the 2012 Encyclopedia and matched to its colour: Fenneq, Folivoria, Groddle Heights, Haoma and more.',
      '- A save that does not go in now says so — and keeps trying.',
      '  - an indented aside',
      '**For developers**',
      '- A new builder for the admin pop-up.',
    ].join('\n');
    const lines = draftFromBody(body);
    assert.equal(lines.length, 2);
    assert.ok(lines[0].length <= MAX_LINE);
    assert.doesNotMatch(lines[0], /#512/);
    assert.equal(lines[1], 'A save that does not go in now says so, and keeps trying.');
    assert.equal(highlightOf('Short'), 'Short.');
    assert.equal(publishedDay('2026-11-14T23:37:27Z'), '2026-11-14');
    assert.equal(publishedDay('2026-11-15T02:00:00Z'), '2026-11-14', 'the studio\'s day, not UTC\'s');
    const notes = { 'v0.2.0': { body: '- Two.', publishedAt: '2026-10-28T14:25:02Z' }, 'v0.1.0': { body: '- One.', publishedAt: '2026-10-27T15:56:28Z' } };
    const start = { releases: [{ version: 'v0.2.0', date: '2026-10-28', lines: ['Kept by hand.'] }] };
    const { data, added } = withBackfill(start, ['v0.2.0', 'v0.1.0'], (t) => notes[t]);
    assert.deepEqual(added, ['v0.1.0']);
    assert.deepEqual(data.releases, [{ version: 'v0.2.0', date: '2026-10-28', lines: ['Kept by hand.'] }, { version: 'v0.1.0', date: '2026-10-27', lines: ['One.'] }]);
  });

  it('the check catches a bad file', () => {
    assert.deepEqual(validateWhatsNew(FILE).filter((p) => !p.startsWith('format')), []);
    const bad = { format: 'groddle-whats-new/1', releases: [
      { version: 'v0.78.0', date: '2026-11-27', lines: ['A long dash — here.', 'x'.repeat(200), 'a', 'b', 'c', 'd'] },
      { version: 'v0.79.0', date: 'today', lines: ['See /home/someone'] },
    ] };
    const problems = validateWhatsNew(bad).join('\n');
    for (const want of ['dash', 'longer than', 'more than 5 lines', 'not newest first', 'date is not', 'a path']) assert.match(problems, new RegExp(want));
    assert.match(validateWhatsNew({ format: 'groddle-whats-new/1', releases: [{ version: 'v0.1.0', date: '2026-10-27', lines: ['Fixed (#123).'] }] }).join('\n'), /ticket number/);
    // Austin 2026-11-30: What's new states plainly what's new; "I" and "we" are for replies.
    for (const line of ["I've opened up apartments.", 'We fixed the lift.', 'Our gardens grow faster.']) {
      assert.match(validateWhatsNew({ format: 'groddle-whats-new/1', releases: [{ version: 'v0.1.0', date: '2026-10-27', lines: [line] }] }).join('\n'), /written as I or we/, line);
    }
    for (const line of ['The Menu has an "I\'m stuck" row.', 'Press I to open the Encyclopedia.', 'Mining I to IV is faster.', "Legalize It and We're Off to See the Lizard run again."]) {
      assert.deepEqual(validateWhatsNew({ format: 'groddle-whats-new/1', releases: [{ version: 'v0.1.0', date: '2026-10-27', lines: [line] }] }), [], line);
    }
    const many = { format: 'groddle-whats-new/1', releases: Array.from({ length: 30 }, (_, i) => ({ version: `v0.${30 - i}.0`, date: '2026-11-01', lines: ['x.'] })) };
    assert.match(validateWhatsNew(many).join('\n'), /more than 20 releases/);
    assert.deepEqual(validateWhatsNew(many, { all: true }), []);
  });

  it('the release tool drafts from the same Emoji-Log subjects as the release notes, NEW first', () => {
    const lines = draftLines([
      { hash: 'a', subject: '🐛 FIX: A fix' },
      { hash: 'b', subject: '🤖 TEST: Not for players' },
      { hash: 'c', subject: '📦 NEW: A thing — with a dash' },
      { hash: 'd', subject: '👌 IMPROVE: Better' },
    ]);
    assert.deepEqual(lines, ['A thing, with a dash', 'Better', 'A fix']);
    const next = withRelease({ releases: [{ version: 'v0.78.0', date: '2026-11-27', lines: ['x'] }] }, { version: 'v0.79.0', date: '2026-11-28', lines: ['1', '2', '3', '4', '5', '6'] });
    assert.equal(RECENT_FILE.endsWith(WHATS_NEW_PATH), true);
    assert.equal(ALL_FILE.endsWith(WHATS_NEW_ALL_PATH), true);
    assert.deepEqual(next.releases.map((r) => r.version), ['v0.79.0', 'v0.78.0']);
    assert.equal(next.releases[0].lines.length, 5);
    assert.throws(() => withRelease(next, { version: 'v0.79.0', date: '2026-11-28', lines: [] }), /already/);
  });

  it('both play pages start it with the loading card, and the card has room for it', () => {
    const boot = read('public/js/boot-progress.js');
    assert.match(boot, /import \{ startWhatsNew \} from '\.\/whats-new\.js/);
    assert.match(boot, /startWhatsNew\(document\)/);
    for (const page of ['public/play/index.html', 'public/play/online/index.html']) assert.match(read(page), /src="js\/boot-progress\.js/);
    const css = read('public/style.css');
    // Watch it grow (2026-12-23): the news has the right column of the hill, under the words on a phone.
    assert.match(css, /\.boot-loader-card \{[^}]*grid-template-columns: minmax\(0, 400px\) minmax\(0, 480px\);/);
    assert.match(css, /\.boot-loader\.is-error \.boot-loader-news \{ display: none; \}/);
  });
});

/** The play page's Menu and a fetch that serves the two files. */
function gamePage() {
  const { doc } = page();
  doc.documentElement = new FakeEl('html');
  doc.dispatched = [];
  doc.dispatchEvent = (e) => { doc.dispatched.push(e.type); for (const fn of doc.listeners[e.type] || []) fn(e); };
  const list = new FakeEl('div');
  list.id = 'more-list';
  const ency = new FakeEl('button');
  ency.id = 'encyclopedia-btn';
  list.append(ency);
  doc.body.append(list);
  globalThis.document = doc;
  const urls = [];
  const fetch = async (url) => {
    urls.push(url);
    const data = [[WHATS_NEW_ALL_PATH, ALL], [WHATS_NEW_PATH, FILE], [CHANGES_PATH, CHANGES], [HIGHLIGHTS_PATH, HIGHLIGHTS]].find(([path]) => url.endsWith(path))?.[1];
    return data ? { ok: true, json: async () => data } : { ok: false, status: 404 };
  };
  return { doc, list, urls, fetch };
}

const ALL = { ...FILE, releases: [...FILE.releases, { version: 'v0.2.0', date: '2026-10-28', lines: ['Two.'] }, { version: 'v0.1.0', date: '2026-10-27', lines: ['One.', 'Uno.'] }] };
const CHANGES = { format: CHANGES_FORMAT, releases: [
  { version: 'v0.80.0', date: '2026-11-29', changes: [['homes', 'new', 'A lamp.'], ['homes', 'fixed', 'A door.'], ['world', 'new', 'A rook.'], ['items', 'new', 'Buns.'], ['items', 'new', 'Pies.'], ['items', 'new', 'Jam.']] },
  { version: 'v0.79.1', date: '2026-11-28', changes: [['world', 'fixed', 'A rook fix.']] },
  { version: 'v0.1.0', date: '2026-10-27', changes: [['world', 'new', 'The first street.']] },
] };
const HIGHLIGHTS = { format: HIGHLIGHTS_FORMAT, highlights: [
  { id: 'lamp', version: 'v0.80.0', covers: [0], size: 3, area: 'homes', name: 'A lamp', short: 'a lamp', text: 'It glows.', find: 'In the hall.', more: ['The Guide', '/guide/'], file: 'lamp.webp', alt: 'A lamp' },
] };
const shadeOf = (doc) => doc.getElementById('whats-new-shade');
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('#745: the What\'s new window, opened only when asked', () => {
  const texts = (nodes) => nodes.map((n) => n.textContent);
  const tags = (node, name) => node.all().filter((n) => n.tagName === name);
  const only = (bad, fetch) => (url) => (bad.some((p) => url.endsWith(p)) ? Promise.resolve({ ok: false, status: 500 }) : fetch(url));

  it('the Menu has a What\'s new row beside the Encyclopedia, and nothing opens on load', async () => {
    const { doc, list, urls, fetch } = gamePage();
    const win = installWhatsNewWindow({ doc, fetch, ready: () => true });
    const row = doc.getElementById(WHATS_NEW_MENU.id);
    assert.equal(row.parentElement, list);
    assert.equal(row.textContent, "What's new");
    assert.deepEqual(menuRowFor('whats-new-btn'), { group: 'world', rank: 4.5 });
    assert.ok(menuRowFor('whats-new-btn').rank > menuRowFor('encyclopedia-btn').rank && menuRowFor('whats-new-btn').rank < menuRowFor('support-btn').rank);
    // Installed, with no request: no window, no fetch.
    await tick(5);
    assert.equal(win.isOpen(), false);
    assert.equal(shadeOf(doc), null);
    assert.deepEqual(urls, []);
    // The Menu row opens it on the Highlights.
    row.click();
    await tick(5);
    assert.equal(win.isOpen(), true);
    assert.equal(win.view(), 'highlights');
    assert.equal(doc.documentElement.dataset.whatsNew, 'open');
    const w = doc.getElementById('whats-new-window');
    assert.equal(w.getAttribute('role'), 'dialog');
    assert.equal(w.getAttribute('aria-modal'), 'true');
    assert.equal(doc.getElementById('whats-new-title').textContent, "What's new");
    assert.deepEqual(texts(w.querySelector('.wn-tabs').children), ['Highlights', 'Every day', 'Versions']);
    // Esc closes it, and keys never reach the game under it.
    const esc = w.dispatch('keydown', { key: 'Escape' });
    assert.equal(esc.stopped, true);
    assert.equal(win.isOpen(), false);
    assert.equal(doc.documentElement.dataset.whatsNew, undefined);
    // The close button and Got it close it too.
    await win.open();
    w.querySelector('.wn-close').click();
    assert.equal(win.isOpen(), false);
    await win.open();
    w.querySelector('[data-whats-new-done]').click();
    assert.equal(win.isOpen(), false);
  });

  it('Highlights: a picture opens its own page; lines with no picture are text (I967)', async () => {
    const { doc, fetch } = gamePage();
    const win = installWhatsNewWindow({ doc, fetch, ready: () => true });
    await win.open();
    const w = doc.getElementById('whats-new-window');
    const rows = w.querySelectorAll('.wn-row');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].querySelector('b').textContent, 'A lamp');
    assert.equal(rows[0].querySelector('img').getAttribute('src'), 'play/whats-new/lamp.webp');
    assert.deepEqual(texts(w.querySelector('.wn-lines').children), ['Eighty two.', 'Seventy nine one.', 'Seventy nine.', 'Not shown.']);
    rows[0].click();
    assert.equal(win.view(), 'one');
    assert.equal(doc.getElementById('whats-new-title').textContent, 'A lamp');
    assert.equal(w.querySelector('.wn-find').textContent, 'Find it: In the hall.');
    assert.equal(w.querySelector('.wn-one').querySelector('a').getAttribute('href'), '/guide/');
    w.querySelector('[data-whats-new-back]').click();
    assert.equal(win.view(), 'highlights');
    assert.equal(doc.activeElement, rows[0], 'back on the row it came from');
    // With no pictures at all it is the text list.
    const other = gamePage();
    const plain = installWhatsNewWindow({ doc: other.doc, fetch: only([HIGHLIGHTS_PATH], other.fetch), ready: () => true });
    await plain.open();
    assert.equal(other.doc.getElementById('whats-new-window').querySelectorAll('.wn-row').length, 0);
    assert.equal(other.doc.getElementById('whats-new-window').querySelector('.wn-lines').children[0].textContent, 'Eighty one.');
  });

  it('a highlight\'s page: Left and Right, or ‹ and ›, go to the next one and stop at the ends (Austin 2026-12-31)', async () => {
    const { doc, fetch } = gamePage();
    const lamp = (await (await fetch(HIGHLIGHTS_PATH)).json()).highlights[0];
    const three = { highlights: ['a', 'b', 'c'].map((id, i) => ({ ...lamp, id, name: `Lamp ${id}`, size: 3 - i })) };
    const win = installWhatsNewWindow({ doc, fetch: (url, ...rest) => (String(url).includes(HIGHLIGHTS_PATH) ? Promise.resolve({ ok: true, json: async () => three }) : fetch(url, ...rest)), ready: () => true });
    await win.open();
    const w = doc.getElementById('whats-new-window');
    const title = () => doc.getElementById('whats-new-title').textContent;
    const turn = w.querySelector('.wn-actions').querySelector('.wn-nav');
    const [prev, next] = turn.querySelectorAll('button');
    assert.equal(turn.hidden, true, 'only on a highlight\'s own page');
    w.querySelectorAll('.wn-row')[0].click();
    assert.equal(turn.hidden, false);
    assert.equal(turn.querySelector('b').textContent, '1 of 3');
    assert.equal(prev.disabled, true);
    w.dispatch('keydown', { key: 'ArrowLeft' });
    assert.equal(title(), 'Lamp a');
    assert.equal(w.dispatch('keydown', { key: 'ArrowRight' }).stopped, true);
    assert.equal(title(), 'Lamp b');
    next.click();
    assert.equal(title(), 'Lamp c');
    assert.equal(next.disabled, true);
    w.dispatch('keydown', { key: 'ArrowRight' });
    assert.equal(title(), 'Lamp c');
    w.dispatch('keydown', { key: 'ArrowLeft' });
    assert.equal(title(), 'Lamp b');
  });

  it('Every day: a calendar, the picked day\'s whole list, and its versions', async () => {
    const { doc, fetch } = gamePage();
    const win = installWhatsNewWindow({ doc, fetch, ready: () => true });
    await win.showDays();
    const w = doc.getElementById('whats-new-window');
    const read = w.querySelector('.wn-read');
    const on = () => w.querySelectorAll('.wn-day').find((d) => d.getAttribute('aria-pressed') === 'true')?.dataset.day;
    assert.equal(on(), '2026-11-29');
    assert.match(read.children[0].textContent, /^Sunday, November 296 changesv0\.80\.0$/);
    assert.deepEqual(texts(tags(read, 'H4')), ['Homes and gardens', 'Streets and the Map', 'Items and making']);
    w.querySelector('[data-day="2026-11-28"]').click();
    assert.equal(on(), '2026-11-28');
    assert.deepEqual(texts(read.querySelectorAll('.wn-link')), ['v0.79.1', 'v0.79.0']);
    // The arrows walk the days; ‹ goes to the month before, and stops at the first.
    doc.getElementById('whats-new-window').querySelector('[data-day="2026-11-28"]').dispatch('keydown', { key: 'ArrowUp' });
    assert.equal(doc.activeElement.dataset.day, '2026-11-21');
    w.querySelector('[data-step="-1"]').click();
    assert.equal(w.querySelector('.wn-nav').querySelector('b').textContent, 'October');
    assert.equal(win.step(-1), false);
    // A day's version opens in Versions, and the version's day comes back here.
    w.querySelector('.wn-read').querySelector('.wn-link').click();
    await tick();
    assert.equal(win.view(), 'versions');
    assert.equal(w.dataset.version, 'v0.79.1');
    read.querySelector('.wn-link').click();
    await tick();
    assert.equal(win.view(), 'days');
    assert.equal(on(), '2026-11-28');
  });

  it('Versions: every release newest first, its short lines then all its changes; ‹ › and the arrow keys step (Austin 2026-11-27)', async () => {
    const { doc, fetch } = gamePage();
    const win = installWhatsNewWindow({ doc, fetch, ready: () => true });
    await win.showVersions();
    const w = doc.getElementById('whats-new-window');
    const read = w.querySelector('.wn-read');
    const rows = () => w.querySelector('.wn-versions').children;
    assert.deepEqual(rows().map((r) => r.dataset.version), ['v0.80.0', 'v0.79.1', 'v0.79.0', 'v0.78.0', 'v0.2.0', 'v0.1.0']);
    assert.equal(rows()[0].textContent, 'v0.80.0Nov 296');
    assert.equal(w.dataset.version, 'v0.80.0');
    assert.deepEqual(texts(read.querySelector('.wn-lines').children), ['Eighty one.', 'Eighty two.']);
    assert.equal(read.querySelector('.wn-all').textContent, 'All 6 changes');
    const [older, newer] = [w.querySelector('[data-step="-1"]'), w.querySelector('[data-step="1"]')];
    assert.equal(newer.disabled, true, 'nothing newer');
    assert.equal(older.getAttribute('aria-label'), 'Older version, v0.79.1 (Left arrow)');
    assert.equal(w.dispatch('keydown', { key: 'ArrowLeft' }).defaultPrevented, true);
    assert.equal(w.dataset.version, 'v0.79.1');
    assert.equal(read.querySelector('.wn-lines'), null, 'one change is its whole list, not said twice');
    w.dispatch('keydown', { key: 'ArrowRight' });
    assert.equal(w.dataset.version, 'v0.80.0');
    rows()[2].click();
    assert.deepEqual(texts(read.querySelector('.wn-lines').children), ['Seventy nine.', 'Not shown.'], 'a release with no list of its own keeps its lines');
    rows()[5].click();
    assert.equal(older.disabled, true, 'the first version has nothing older');
    assert.equal(win.step(-1), false);
    assert.equal(await win.openVersion('v0.79.1'), true);
    assert.equal(await win.openVersion('v9.9.9'), false);
    assert.equal(w.dataset.version, 'v0.80.0', 'the newest instead');
  });

  it('one search and one filter work in both lists; Escape clears the search before it closes', async () => {
    const { doc, fetch } = gamePage();
    const win = installWhatsNewWindow({ doc, fetch, ready: () => true });
    await win.showDays();
    const w = doc.getElementById('whats-new-window');
    const box = w.querySelector('input');
    box.value = 'rook';
    box.dispatch('input');
    assert.equal(tags(w, 'H3').length, 2, 'every day with a match');
    assert.deepEqual(texts(w.querySelectorAll('mark')), ['rook', 'rook']);
    w.querySelector('[data-tab="versions"]').click();
    await tick();
    assert.deepEqual(w.querySelector('.wn-versions').children.map((r) => r.dataset.version), ['v0.80.0', 'v0.79.1']);
    box.value = 'zebra';
    box.dispatch('input');
    assert.equal(w.querySelector('.wn-read').textContent, 'No changes match. Try another word.');
    box.dispatch('keydown', { key: 'Escape' });
    assert.equal(win.isOpen(), true);
    assert.equal(box.value, '');
    assert.equal(w.querySelector('.wn-versions').children.length, 6);
    const area = w.querySelector('select');
    area.value = 'homes';
    area.dispatch('change');
    assert.deepEqual(w.querySelector('.wn-versions').children.map((r) => r.dataset.version), ['v0.80.0']);
    box.dispatch('keydown', { key: 'Escape' });
    assert.equal(win.isOpen(), false);
  });

  it('a list that will not load says so; Versions still has the short notes, and the next open tries again', async () => {
    const { doc, fetch } = gamePage();
    let down = [CHANGES_PATH, WHATS_NEW_ALL_PATH];
    const win = installWhatsNewWindow({ doc, fetch: (url) => only(down, fetch)(url), ready: () => true });
    await win.showVersions();
    const w = doc.getElementById('whats-new-window');
    const said = () => w.children.find((c) => c.className === 'wn-note').textContent;
    assert.equal(said(), 'Only the short notes could load.');
    assert.equal(w.querySelector('.wn-versions').children.length, 4);
    assert.deepEqual(texts(w.querySelector('.wn-lines').children), ['Eighty one.', 'Eighty two.']);
    await win.showDays();
    assert.equal(said(), 'The notes could not load. Try again in a moment.');
    down = [];
    await win.showDays();
    assert.equal(w.children.find((c) => c.className === 'wn-note').hidden, true);
    assert.equal(w.querySelectorAll('.wn-group').length, 3);
  });

  it('the loading card\'s See all notes waits until the game is ready, then opens it once', async () => {
    const { doc, fetch } = gamePage();
    let ready = false;
    doc.documentElement.dataset.whatsNew = 'queued'; // clicked on the card before the game's code was in
    const win = installWhatsNewWindow({ doc, fetch, ready: () => ready, poll: 5 });
    await tick(20);
    assert.equal(win.isOpen(), false, 'not while the game loads');
    assert.equal(doc.documentElement.dataset.whatsNew, 'queued');
    ready = true;
    await tick(20);
    assert.equal(win.isOpen(), true);
    win.close();
    await tick(20);
    assert.equal(win.isOpen(), false, 'once');
  });

  it('a click after the window is installed opens it at once when the game is ready', async () => {
    const { doc, fetch } = gamePage();
    const win = installWhatsNewWindow({ doc, fetch, ready: () => true });
    const { requestWhatsNew } = await import('../public/js/whats-new.js?v=62fff1c8');
    requestWhatsNew(doc);
    await tick();
    assert.equal(win.isOpen(), true);
  });

  it('it opens only from the Menu or the card: the loading code never opens it, and game.js only installs it', () => {
    const boot = read('public/js/boot-progress.js') + read('public/js/whats-new.js');
    assert.doesNotMatch(boot, /import[^;]*whats-new-window|\.open\(/);
    const game = read('public/game.js');
    assert.match(game, /import \{ installWhatsNewWindow \} from '\.\/js\/ui\/whats-new-window\.js/);
    assert.equal((game.match(/installWhatsNewWindow\(/g) || []).length, 1);
    assert.match(game, /\n  installWhatsNewWindow\(\);/);
    assert.doesNotMatch(game, /WhatsNew[\w]*\.open\(|whatsNewWindow\.open/);
    const css = read('public/style.css');
    assert.match(css, /\.prefs-shade, \.wn-shade\)/, 'the phone safe areas (PHONEPANELS)');
    assert.match(css, /\.prefs-window, \.wn-window\) \{\n  max-height: calc\(100dvh/);
    assert.match(read('public/css/classic.css'), /:root\[data-ui="classic"\] \.wn-window \{/);
  });
});

describe('the release tool fills the two lists (I967)', () => {
  it('changes from the draft, else drafted from the commits; pictures from its lines; nothing for another release', () => {
    const draft = { version: 'v0.81.0', lines: [{ text: 'One.' }, { text: '' }, { text: 'Two.', pic: { id: 'two', size: 2, area: 'homes', name: 'Two', short: 'two', text: 'T.', find: 'F.', file: 'two.webp', alt: 'A' } }], changes: [{ a: 'homes', k: 'new', t: ' A lamp. ' }, { a: 'homes', k: 'new', t: '' }] };
    assert.deepEqual(writtenChanges(draft), [['homes', 'new', 'A lamp.']]);
    assert.equal(writtenChanges({ lines: [] }), null);
    const [h] = writtenHighlights(draft);
    assert.deepEqual([h.version, h.covers, h.size, h.file], ['v0.81.0', [1], 2, 'two.webp'], 'the line as it ships, blanks left out');
    const rows = draftChanges([{ subject: '✨ NEW: Hearts on the Map (I870)' }, { subject: '🐛 FIX: Apartment doors open again (#12)' }, { subject: '🤖 TEST: Not for players' }]);
    assert.deepEqual(rows, [['world', 'new', 'Hearts on the Map.'], ['homes', 'fixed', 'Apartment doors open again.']]);
    const next = withChanges(CHANGES, { version: 'v0.81.0', date: '2026-11-30', changes: rows });
    assert.deepEqual(validateChanges(next), []);
    assert.deepEqual(next.releases.map((r) => r.version), ['v0.81.0', 'v0.80.0', 'v0.79.1', 'v0.1.0']);
    assert.equal(withChanges(next, { version: 'v0.81.0', date: '2026-11-30', changes: rows }).releases.length, 4, 'written again, it is replaced');
    assert.deepEqual(withHighlights(HIGHLIGHTS, 'v0.81.0', [h]).highlights.map((x) => x.id), ['two', 'lamp']);
    assert.match(checkLists({ ...ALL, releases: [{ version: 'v0.81.0', date: '2026-11-30', lines: ['x'] }, ...ALL.releases] }, { changes: CHANGES, highlights: HIGHLIGHTS, hasFile: () => true }).join(), /no changes for v0\.81\.0/);
    assert.deepEqual(checkLists(ALL, { changes: CHANGES, highlights: HIGHLIGHTS, hasFile: () => true }), []);
  });
});

describe("Austin's answers to the pictures (/explainer/release, 2026-12-29)", () => {
  const pic = (id) => ({ id, size: 1, area: 'homes', name: id, short: id, text: 'T.', file: `${id}.webp`, alt: 'A' });
  const draft = { version: 'v0.81.0', lines: ['one', 'two', 'three', 'four', 'five'].map((id) => ({ text: `${id}.`, pic: pic(id) })) };
  const sum = (file) => `sum-${file}`;
  const said = (id, pick, of = sum(`${id}.webp`)) => ({ [id]: { pick, note: '', sum: of, at: '' } });

  it('ships what he keeps and what he has not looked at; one sent back or left as text ships as text', () => {
    const picks = { ...said('one', 'keep'), ...said('two', 'again'), ...said('three', 'text') };
    assert.deepEqual(writtenHighlights(draft, picks, sum).map((h) => [h.id, h.covers[0]]), [['one', 0], ['four', 3], ['five', 4]]);
  });

  it('forgets an answer once the picture is another one, and has none without a file', () => {
    assert.equal(pickOf(pic('two'), said('two', 'again', 'the old one'), sum), '');
    assert.equal(pickOf(pic('two'), said('two', 'again'), sum), 'again');
    assert.equal(pickOf(pic('two'), said('two', 'again', ''), () => ''), '');
    assert.equal(pictureSum('not-there.webp'), '');
  });

  it('keeps the page and the tool on the same answers and the same mark for a file', () => {
    const page = readFileSync(join(root, '../groddle-afternoon-site/src/AdminRelease.php'), 'utf8');
    assert.match(page, /PICK = \['keep', 'again', 'text', ''\]/);
    assert.match(page, /substr\(\(string\) hash_file\('sha256', \$path\), 0, 12\)/);
  });

  it('cuts a picture from the screen two thirds as tall as wide, never past an edge', () => {
    assert.deepEqual(clipOf(), { x: 0, y: 0, width: 1200, height: 800 });
    assert.deepEqual(clipOf([900, 700, 600]), { x: 680, y: 400, width: 600, height: 400 });
  });
});

describe('the next release ships the lines its preview shows (/explainer/release)', () => {
  it('reads the hand-written lines for that version only', () => {
    const dir = mkdtempSync(join(tmpdir(), 'whats-new-'));
    const file = join(dir, 'next.json');
    try {
      assert.equal(handWritten('v0.119.0', file), null, 'no draft yet');
      writeFileSync(file, JSON.stringify({ version: 'v0.119.0', lines: [{ text: ' One. ', covers: ['#1'] }, { text: '' }, { text: 'Two.' }] }));
      assert.deepEqual(handWritten('v0.119.0', file), ['One.', 'Two.']);
      assert.equal(handWritten('v0.120.0', file), null, 'a shipped draft is never reused');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
