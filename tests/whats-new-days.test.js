/**
 * What's New by day (I967, Austin 2026-12-29): the three tabs' pure half (js/whats-new-days.js), what this
 * browser has read about (js/whats-new.js unreadSince), the welcome card's line (js/ui/whats-new-line.js)
 * and the rules the release tool holds play/changes.json and play/highlights.json to.
 * Run: node --test tests/whats-new-days.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as D from '../public/js/whats-new-days.js?v=85439e51';
import { READ_KEY, SEEN_KEY, markWhatsNewRead, startWhatsNew, unreadSince, whatsNewSince } from '../public/js/whats-new.js?v=62fff1c8';
import { START_NEWS_ID, mountStartNews, startNewsLine } from '../public/js/ui/whats-new-line.js?v=b6486544';
import { FakeEl, memoryStore, page } from './social-fake-dom.js';

const root = join(import.meta.dirname, '..');
const json = (rel) => JSON.parse(readFileSync(join(root, 'public/play', rel), 'utf8'));
const RELEASES = [
  { version: 'v0.4.0', date: '2026-12-29', lines: ['Four a.', 'Four b.'] },
  { version: 'v0.3.0', date: '2026-12-26', lines: ['Three a.', 'Three b.'] },
  { version: 'v0.2.0', date: '2026-12-10', lines: ['Two.'] },
];
const FILE = { format: 'groddle-whats-new/1', releases: RELEASES };
const pic = (id, version, covers, size) => ({ id, version, covers, size, area: 'homes', name: `The ${id}`, short: `a ${id}`, text: 'Words.', find: 'Here.', file: `${id}.webp`, alt: 'A thing' });
const NOW = new Date(2026, 11, 29, 14).getTime();
const at = (d, h = 9) => new Date(2026, 11, d, h).getTime();

describe("What's New by day: what comes first", () => {
  it('pictures first, the biggest news, then the newest; a line no picture speaks for shows as text', () => {
    const highlights = [pic('lamp', 'v0.4.0', [1], 1), pic('rook', 'v0.3.0', [0], 3)];
    const p = D.pickHighlights({ highlights, releases: RELEASES, since: 'v0.2.0' });
    assert.equal(p.fresh, true);
    assert.deepEqual(p.pictures.map((h) => h.id), ['rook', 'lamp']);
    assert.deepEqual(p.lines.map((l) => l.text), ['Four a.', 'Three b.']);
    assert.equal(D.lineWords(p), 'A rook, a lamp and more');
    assert.equal(D.pickHighlights({ highlights, releases: RELEASES, since: 'v0.3.0' }).pictures.length, 1, 'only what is newer');
  });

  it("a release with no picture falls back to its own text lines (Austin 2026-12-29)", () => {
    const p = D.pickHighlights({ highlights: [], releases: RELEASES, since: 'v0.3.0' });
    assert.deepEqual(p, { fresh: true, pictures: [], lines: [{ text: 'Four a.', version: 'v0.4.0' }, { text: 'Four b.', version: 'v0.4.0' }] });
    assert.equal(D.lineWords(p), 'Four a.');
  });

  it('with nothing new, the last week; never more than five in all', () => {
    const p = D.pickHighlights({ highlights: [], releases: RELEASES, since: 'v0.4.0' });
    assert.equal(p.fresh, false);
    assert.deepEqual(p.lines.map((l) => l.version), ['v0.4.0', 'v0.4.0', 'v0.3.0', 'v0.3.0']);
    const many = Array.from({ length: 9 }, (_, i) => pic(`p${i}`, 'v0.4.0', [0], 2));
    const q = D.pickHighlights({ highlights: many, releases: RELEASES, since: 'v0.2.0' });
    assert.equal(q.pictures.length + q.lines.length, D.SHOW_HIGHLIGHTS);
    assert.deepEqual(D.pickHighlights({ releases: [] }), { fresh: false, pictures: [], lines: [] });
  });

  it('says when in plain words', () => {
    assert.equal(D.sinceWords(at(29), NOW), 'earlier today');
    assert.equal(D.sinceWords(at(28, 23), NOW), 'yesterday');
    assert.equal(D.sinceWords(at(26), NOW), 'Saturday');
    assert.equal(D.sinceWords(at(20), NOW), 'December 20');
    assert.equal(D.sinceWords(new Date(2026, 2, 3).getTime(), NOW), 'March 3, 2026');
    for (const bad of [0, null, NOW + 1, NaN]) assert.equal(D.sinceWords(bad, NOW), '');
  });
});

describe("What's New by day: what this browser has read about", () => {
  it('starts from the last visit, follows visits with nothing new, and holds still until the notes are opened', () => {
    assert.deepEqual(unreadSince(FILE, null, null, NOW), { since: null, read: { version: 'v0.4.0', at: NOW } }, 'a first visit has nothing to catch up on');
    const first = unreadSince(FILE, null, { version: 'v0.3.0', at: at(26) }, NOW);
    assert.deepEqual(first.since, { version: 'v0.3.0', at: at(26) }, 'the first load with this code');
    assert.deepEqual(unreadSince(FILE, first.read, { version: 'v0.4.0', at: NOW }, NOW + 1000).since, first.since, 'a reload before reading keeps it');
    assert.deepEqual(unreadSince(FILE, { version: 'v0.4.0', at: at(20) }, null, NOW), { since: null, read: { version: 'v0.4.0', at: NOW } });
    assert.equal(unreadSince({}, null, null, NOW).since, null);
  });

  it('a load finds it, and opening the notes settles it for the next one', async () => {
    const { doc } = page();
    const loader = new FakeEl('div');
    loader.id = 'boot-loader';
    doc.body.append(loader);
    const storage = memoryStore({ [SEEN_KEY]: JSON.stringify({ version: 'v0.3.0', at: at(26) }) });
    await startWhatsNew(doc, { fetch: async () => ({ ok: true, json: async () => FILE }), storage, now: () => NOW });
    assert.deepEqual(await whatsNewSince(doc), { version: 'v0.3.0', at: at(26) });
    markWhatsNewRead(doc, NOW);
    assert.deepEqual(JSON.parse(storage.getItem(READ_KEY)), { version: 'v0.4.0', at: NOW });
    assert.deepEqual(await whatsNewSince(doc), { version: 'v0.3.0', at: at(26) }, 'the window reads the same when opened again');
  });
});

describe('the welcome card has one line', () => {
  const news = (pictures, lines = []) => ({ since: { version: 'v0.2.0', at: at(26) }, picks: { fresh: true, pictures, lines } });
  it('a picture and two names, or the text line; nothing with nothing to say', () => {
    const { doc } = page();
    const line = startNewsLine(doc, news([pic('rook', 'v0.4.0', [0], 3), pic('lamp', 'v0.4.0', [1], 1)]), NOW);
    assert.equal(line.querySelector('b').textContent, 'New since Saturday');
    assert.equal(line.querySelector('small').textContent, 'A rook and a lamp');
    assert.equal(line.querySelector('img').getAttribute('src'), 'play/whats-new/rook.webp');
    const text = startNewsLine(doc, news([], [{ text: 'Four a.', version: 'v0.4.0' }]), NOW);
    assert.equal(text.querySelector('img'), null);
    assert.equal(text.querySelector('small').textContent, 'Four a.');
    for (const none of [null, news([])]) { // W392: with nothing new, the plain way in
      const plain = startNewsLine(doc, none);
      assert.equal(plain.querySelector('b').textContent, "What's new");
      assert.equal(plain.querySelector('small').textContent, 'Every change, day by day');
      assert.equal(plain.querySelector('img'), null);
    }
  });

  it('goes under the goal, opens the window only on a press, and is not there without a start card', async () => {
    const { doc } = page();
    let opened = 0;
    const notes = { news: async () => news([], [{ text: 'Four a.' }]), open: () => { opened += 1; } };
    assert.equal(await mountStartNews(doc, notes), null);
    const overlay = new FakeEl('div');
    overlay.id = 'overlay';
    const main = new FakeEl('div');
    main.className = 'start-main';
    const goal = new FakeEl('section');
    goal.className = 'start-goal';
    const hint = new FakeEl('p');
    main.append(goal, hint);
    overlay.append(main);
    doc.body.append(overlay);
    await mountStartNews(doc, notes);
    assert.deepEqual(main.children.map((c) => c.id || c.className), ['start-goal', START_NEWS_ID, '']);
    assert.equal(opened, 0);
    doc.getElementById(START_NEWS_ID).click();
    assert.equal(opened, 1);
    for (const none of [async () => { throw new Error('x'); }, async () => null]) { // W392: always a way in
      const line = await mountStartNews(doc, { ...notes, news: none });
      assert.equal(line.querySelector('b').textContent, "What's new");
      assert.equal(main.children.filter((c) => c.id === START_NEWS_ID).length, 1);
      line.click();
    }
    assert.equal(opened, 3);
  });
});

describe("What's New by day: the lists", () => {
  const changes = D.changesOf({ releases: [
    { version: 'v0.3.0', date: '2026-12-26', changes: [['world', 'fixed', 'A rook fix.']] },
    { version: 'v0.4.0', date: '2026-12-29', changes: [['homes', 'fixed', 'A door.'], ['homes', 'new', 'A new Rook.'], ['nowhere', 'new', 'Bad.'], ['homes', 'better', '']] },
  ] });
  it('newest first, bad rows left out, counted, searched and grouped', () => {
    assert.deepEqual(changes.map((c) => c.text), ['A door.', 'A new Rook.', 'A rook fix.']);
    assert.deepEqual(D.tally(changes), { '2026-12-29': 2, '2026-12-26': 1 });
    assert.deepEqual(D.tally(changes, 'version'), { 'v0.4.0': 2, 'v0.3.0': 1 });
    assert.deepEqual(D.filterChanges(changes, { query: ' ROOK' }).length, 2);
    assert.deepEqual(D.filterChanges(changes, { query: 'rook', area: 'world' }).length, 1);
    assert.deepEqual(D.groupChanges(changes).map((g) => [g.area, g.changes.map((c) => c.kind)]), [['homes', ['new', 'fixed']], ['world', ['fixed']]]);
    assert.deepEqual(D.markHits('A new Rook.', 'rook'), [{ text: 'A new ', hit: false }, { text: 'Rook', hit: true }, { text: '.', hit: false }]);
  });

  it('a month is whole weeks, Sunday first, days outside the history off', () => {
    const cells = D.monthCells('2026-12', { '2026-12-29': 2 }, '2026-12-05', '2026-12-29');
    assert.equal(cells.length % 7, 0);
    assert.deepEqual([cells[0], cells[1], cells[2].day], [null, null, '2026-12-01']);
    assert.equal(cells.find((c) => c?.day === '2026-12-04').off, true);
    assert.equal(cells.find((c) => c?.day === '2026-12-29').count, 2);
    assert.equal(cells.find((c) => c?.day === '2026-12-31').off, true);
    const shade = D.shades({ a: 5, b: 10, c: 20, d: 100 });
    assert.deepEqual([0, 5, 10, 20, 100].map(shade), [0, 1, 2, 3, 4]);
  });
});

describe("What's New by day: the files", () => {
  const all = json('whats-new-all.json');
  const has = (f) => existsSync(join(root, 'public/play/whats-new', f));
  it('the committed ones follow the rules, and the newest release has its changes', () => {
    const changes = json('changes.json');
    assert.deepEqual(D.validateChanges(changes), []);
    assert.deepEqual(D.validateHighlights(json('highlights.json'), all, has), []);
    assert.equal(changes.releases[0].version, all.releases[0].version);
    const versions = new Set(all.releases.map((r) => r.version));
    assert.ok(changes.releases.every((r) => versions.has(r.version)));
    assert.equal(readFileSync(join(root, 'public/play/changes.json'), 'utf8'), D.formatChanges(changes), 'one change a line');
  });

  it('the rules catch a bad one', () => {
    const bad = D.validateChanges({ format: D.CHANGES_FORMAT, releases: [{ version: 'v0.1.0', date: 'x', changes: [['sky', 'old', 'A dash \u2014 here, #12.'], ['homes', 'new', 'Twice.'], ['homes', 'new', 'Twice.']] }, { version: 'v0.2.0', date: '2026-12-01', changes: [] }] }).join('\n');
    for (const want of ['date is not', 'not a part of the game', 'not new, better or fixed', 'a dash', 'ticket number', 'said twice', 'not newest first', 'no changes']) assert.match(bad, new RegExp(want));
    const h = D.validateHighlights({ format: D.HIGHLIGHTS_FORMAT, highlights: [{ ...pic('x', 'v0.4.0', [7], 9), more: ['Out', 'https://x.y'] }] }, FILE, () => false).join('\n');
    for (const want of ['covers a line', 'size is not', 'more is not', 'no picture']) assert.match(h, new RegExp(want));
  });
});
