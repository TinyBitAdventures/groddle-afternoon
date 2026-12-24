/**
 * The featured street project (G656, Austin 2026-11-11): js/featured-project.js (the message and
 * the words), js/ui/featured-project.js (the line in the street name bubble and the Feat panel's row), the Projects panel's
 * Featured section (js/ui/projects-sheet.js), the giver's bubble star (js/job-indicator.js), the
 * Global notices kept as notes (features/groups-feature.js) and the wiring in
 * features/street-jobs-feature.js. The server's rule is groddle-afternoon-server projects_featured.go
 * (its own tests).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FEATURED_TEXT, featuredChanged, featuredFromServer, featuredLabel, featuredPillText, featuredStatus, featuredTitle, featuredToast, featuredWaitMins, featuredWhere } from '../public/js/featured-project.js?v=58b92d25';
import { FEATURED_MENU_ID, FEATURED_PILL_ID, FEATURED_ROW_ID, renderFeaturedLine, renderFeaturedRow } from '../public/js/ui/featured-project.js?v=a4174254';
import { buildProjectsPanel, renderProjects } from '../public/js/ui/projects-sheet.js?v=39d11533';
import { jobIndicatorView } from '../public/js/job-indicator.js?v=7a3b7929';
import { normalizeStreetJobState } from '../public/js/street-jobs.js?v=3b80f664';
import { rowFromServer } from '../public/js/street-jobs-mp.js?v=afa4c4b8';
import { PROJECTS_TEXT, projectEntry } from '../public/js/projects-tracker.js?v=5abbdbf5';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const catalog = JSON.parse(read('public/assets/content/street-jobs.json'));
const NOW = Date.UTC(2026, 10, 11, 12);
const SERVER_DIR = process.env.GRODDLE_SERVER_DIR || join(root, '..', 'groddle-afternoon-server');
const serverSrc = existsSync(join(SERVER_DIR, 'projects_featured.go')) ? readFileSync(join(SERVER_DIR, 'projects_featured.go'), 'utf8') : '';
const TUMBLE = '377'; // Build Tumble Rd 1 (Choru): four phases

const MSG = {
  t: 'project_featured', now: NOW + 1000, job: TUMBLE, kind: 'street', street: 'GA5101HF7F429V3', board: 'GA5S8KFNVF42GS5',
  label: 'Tumble Rd 1', hub: 'Choru', boardLabel: 'Gelatto Lane', phase: 1, phases: 4, perc: 0.5, percent: 37, since: NOW - 5000, by: 'auto',
  row: { phase: 1, got: { r1: 2 }, held: {}, mine: {}, started: NOW - 9000, ready: 0, done: 0, option: '', votes: {}, top: [{ id: 9, name: 'Bo', cost: 40 }], count: 1 },
};

/** Just enough DOM for the two views and the panel. */
function fakeDoc() {
  class Text {
    constructor(t) { this.textContent = String(t); }
  }
  class El {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.children = [];
      this.attrs = {};
      this.dataset = {};
      this.props = {};
      this.style = { setProperty: (k, v) => { this.props[k] = v; } };
      this.listeners = {};
      this.hidden = false;
      this.className = '';
      this.parentElement = null;
      this._text = '';
    }
    get id() { return this.attrs.id || ''; }
    set id(v) { this.attrs.id = v; }
    get childElementCount() { return this.children.filter((c) => c instanceof El).length; }
    get nextSibling() { const p = this.parentElement; return p ? p.children[p.children.indexOf(this) + 1] || null : null; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return this.attrs[k] ?? null; }
    append(...nodes) { for (const n of nodes) { n.parentElement?.children && n.parentElement !== this && n.parentElement.children.splice(n.parentElement.children.indexOf(n), 1); n.parentElement = this; this.children.push(n); } }
    prepend(n) { n.parentElement = this; this.children.unshift(n); }
    after(n) {
      if (n.parentElement) n.parentElement.children.splice(n.parentElement.children.indexOf(n), 1);
      const p = this.parentElement;
      p.children.splice(p.children.indexOf(this) + 1, 0, n);
      n.parentElement = p;
    }
    replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
    click() { for (const fn of this.listeners.click || []) fn({ target: this }); }
    set textContent(v) { this.children = []; this._text = String(v); }
    get textContent() { return this._text + this.children.map((c) => c.textContent || '').join(''); }
    *walk() { for (const c of this.children) { if (!(c instanceof El)) continue; yield c; yield* c.walk(); } }
    all(fn) { return [...this.walk()].filter(fn); }
    querySelector(sel) {
      const parts = sel.trim().split(/\s+/);
      let scope = [this];
      for (const p of parts) {
        const match = (n) => (p.startsWith('#') ? n.id === p.slice(1) : p.startsWith('.') ? n.className.split(/\s+/).includes(p.slice(1)) : /^\[data-featured="1"\]$/.test(p) ? n.dataset.featured === '1' : false);
        scope = scope.flatMap((s) => s.all(match));
      }
      return scope[0] || null;
    }
  }
  const html = new El('html');
  const head = new El('head');
  const body = new El('body');
  html.append(head, body);
  const doc = {
    head,
    body,
    createElement: (tag) => new El(tag),
    createElementNS: (_ns, tag) => new El(tag),
    createTextNode: (t) => new Text(t),
    getElementById: (id) => html.all((n) => n.id === id)[0] || null,
    querySelector: (sel) => html.querySelector(sel),
  };
  return doc;
}

describe('the featured project message (js/featured-project.js)', () => {
  it('reads project_featured in this page clock, and nothing for none', () => {
    const f = featuredFromServer(MSG, 1000);
    assert.equal(f.jobId, TUMBLE);
    assert.equal(f.label, 'Tumble Rd 1');
    assert.equal(f.phase, 1);
    assert.equal(f.phases, 4);
    assert.equal(f.percent, 37);
    assert.equal(f.since, NOW - 6000);
    assert.equal(f.by, 'auto');
    assert.equal(featuredFromServer({ t: 'project_featured', job: '' }), null);
    assert.equal(featuredFromServer({ job: '<>' }), null, 'only an id survives');
    assert.equal(featuredFromServer({ ...MSG, phase: 9 }).phase, 3, 'the phase stays inside the project');
  });

  it('says where it is and how it stands, plainly', () => {
    const f = featuredFromServer(MSG);
    assert.equal(featuredPillText(f), 'Featured: Tumble Rd 1 · 37%');
    assert.equal(featuredWhere(f), 'A new street in Choru, from Gelatto Lane');
    assert.equal(featuredStatus(f, NOW), 'Phase 2 of 4 · 37% built');
    assert.equal(featuredStatus({ ...f, readyAt: NOW + 5 * 60_000 }, NOW), 'Phase 2 of 4 opens in 5 min');
    assert.equal(featuredWhere({ ...f, kind: 'upgrade', label: 'Grand Mile', hub: 'Groddle Forest' }), 'An upgrade of Grand Mile, Groddle Forest');
    // R11: with nothing left on foot the server features one the subway reaches, and says so.
    assert.equal(f.subway, false);
    const sub = featuredFromServer({ ...MSG, subway: true });
    assert.equal(sub.subway, true);
    assert.equal(featuredWhere(sub), 'A new street in Choru, from Gelatto Lane, by subway');
    assert.equal(featuredWhere({ ...sub, kind: 'upgrade', label: 'Grand Mile', hub: 'Groddle Forest' }), 'An upgrade of Grand Mile, Groddle Forest, by subway');
    assert.match(featuredLabel(sub, NOW), /from Gelatto Lane, by subway\. Phase 2 of 4/);
    assert.match(featuredLabel(f, NOW), /^Featured street project: Tumble Rd 1\./);
    assert.equal(featuredChanged(null, f), true);
    assert.equal(featuredChanged(f, { ...f, percent: 50 }), false, 'progress is not a change of project');
    for (const text of [FEATURED_TEXT.heading, FEATURED_TEXT.copy, FEATURED_TEXT.toast('X'), PROJECTS_TEXT.featuredCopy, featuredWhere(f), featuredStatus(f, NOW)]) {
      assert.ok(!/[–—]/.test(text), `no dashes: ${text}`);
    }
  });

  it('G1023: a board street resting after a build says when it opens, in the line words and its countdown', () => {
    const f = featuredFromServer({ ...MSG, phase: 0, ready: NOW + 1000 + 12 * 60_000, rest: true }, 1000);
    assert.equal(f.resting, true);
    assert.equal(f.readyAt, NOW + 12 * 60_000, 'in this page clock');
    assert.equal(featuredStatus(f, NOW), 'Opens in 12 min', 'not "the next phase": nothing has opened yet');
    assert.equal(featuredPillText(f, NOW), 'Featured: Tumble Rd 1 · opens in 12 min');
    assert.equal(featuredWaitMins(f, NOW + 11 * 60_000 + 1), 1);
    assert.equal(featuredPillText(f, NOW + 12 * 60_000), 'Featured: Tumble Rd 1 · 37%', 'the progress again once it opens');
    assert.equal(featuredStatus(f, NOW + 12 * 60_000), 'Phase 1 of 4 · 37% built');
    assert.equal(featuredFromServer({ ...MSG, ready: NOW + 60_000 }).resting, false, 'a phase wait is not the rest');
    assert.equal(featuredFromServer({ ...MSG, rest: true }).resting, false, 'no rest without its end');
    const doc = fakeDoc();
    const plate = doc.createElement('div');
    plate.id = 'street-nameplate';
    doc.body.append(plate);
    const line = renderFeaturedLine(doc, f, { now: NOW });
    assert.equal(line.dataset.tip, 'Featured: Tumble Rd 1 · opens in 12 min');
    assert.match(line.getAttribute('aria-label'), /Opens in 12 min\.$/);
    const src = read('public/js/features/street-jobs-feature.js');
    assert.match(src, /featuredTick = setTimeout\(\(\) => drawFeatured\(engine\)/, 'the minutes count down');
    assert.ok(!/[–—]/.test(FEATURED_TEXT.waiting(3)));
  });
});

describe('G1140: a stand-in while the featured project waits between phases', () => {
  const standIn = featuredFromServer({ ...MSG, back: { job: '558', label: 'Hammar Steadies', kind: 'street', ready: NOW + 1000 + 12 * 60_000 } }, 1000);
  it('reads back (the waiting one) in this page clock, and nothing without it', () => {
    assert.deepEqual(standIn.back, { jobId: '558', label: 'Hammar Steadies', kind: 'street', readyAt: NOW + 12 * 60_000 });
    assert.equal(featuredFromServer(MSG).back, null);
    assert.equal(featuredFromServer({ ...MSG, back: { job: '<>' } }).back, null, 'only an id survives');
  });
  it('says the stand-in, the waiting one coming back, and any other change in its own words', () => {
    const waiting = featuredFromServer({ ...MSG, job: '558', label: 'Hammar Steadies' });
    assert.equal(featuredToast(waiting, standIn), 'Featured street project while Hammar Steadies waits for its next phase: Tumble Rd 1.');
    assert.equal(featuredToast(standIn, waiting), 'The next phase of Hammar Steadies is open. It is the featured street project again.');
    assert.equal(featuredToast(standIn, featuredFromServer({ ...MSG, job: '12', label: 'Other Way' })), 'New featured street project: Other Way.', 'built, the next is new');
    assert.equal(featuredToast({ ...standIn, back: { ...standIn.back, kind: 'upgrade', label: 'Grand Mile' } }, { ...waiting, kind: 'upgrade', label: 'Grand Mile' }),
      'The next phase of the upgrade of Grand Mile is open. It is the featured street project again.');
    assert.equal(featuredToast(standIn, null), '');
  });
  it('the row says when the waiting one is back, counting down, and drops it once it is open', () => {
    assert.equal(featuredStatus(standIn, NOW), 'Phase 2 of 4 · 37% built · Hammar Steadies is back in 12 min');
    assert.equal(featuredStatus(standIn, NOW + 12 * 60_000), 'Phase 2 of 4 · 37% built');
    const feature = read('public/js/features/street-jobs-feature.js');
    assert.match(feature, /next\.back\.jobId = localOf\(next\.back\.jobId\)/);
    assert.match(feature, /const text = featuredToast\(prev, featured, now\);/);
    assert.match(feature, /featuredWaitMins\(f\?\.back, now\) \? f\.back\.readyAt/, 'the minutes count down');
    for (const text of [FEATURED_TEXT.standIn('A', 'B'), FEATURED_TEXT.again('A'), FEATURED_TEXT.backIn('A', 2), FEATURED_TEXT.copy, PROJECTS_TEXT.featuredCopy]) {
      assert.ok(!/[–—]/.test(text), `no dashes: ${text}`);
    }
  });
  it('the server sends back beside the stand-in and features the waiting one again (projects_featured.go)', { skip: !serverSrc && 'no server checkout' }, () => {
    assert.match(serverSrc, /msg\["back"\] = back/);
    assert.match(serverSrc, /"job": b\.Job, "label": m\.jobLabel\(m\.t\.Jobs\[b\.Job\]\), "kind": m\.t\.Jobs\[b\.Job\]\.Kind/);
    assert.match(serverSrc, /back\["ready"\] = end/);
  });
});

describe('the pill and the Feat panel row (js/ui/featured-project.js)', () => {
  it('draws the line inside the street name bubble, hides it with none, and opens on a click', () => {
    const doc = fakeDoc();
    const gameRoot = doc.createElement('div');
    gameRoot.id = 'game-root';
    const plate = doc.createElement('div');
    plate.id = 'street-nameplate';
    gameRoot.append(plate);
    doc.body.append(gameRoot);
    let opened = 0;
    let bubbled = 0;
    const line = renderFeaturedLine(doc, featuredFromServer(MSG), { onOpen: () => (opened += 1), now: NOW, needs: 'Needs: 12 Planks' });
    assert.equal(line.id, FEATURED_PILL_ID, 'the old pill id stays the QA hook');
    assert.equal(line.parentElement, plate, 'in the bubble, so notices stack under one box');
    assert.equal(gameRoot.children.length, 1, 'no separate pill over the world');
    assert.equal(line.hidden, false);
    assert.equal(line.tagName, 'BUTTON');
    assert.match(line.className, /featured-line/);
    assert.equal(line.dataset.featuredJob, TUMBLE);
    assert.equal(line.props['--p'], '37%', 'the progress');
    assert.equal(line.dataset.tip, 'Featured: Tumble Rd 1 · 37%', 'hover and focus words');
    assert.equal(line.dataset.sub, 'Needs: 12 Planks', 'ticket 240: what is left');
    assert.match(line.getAttribute('aria-label'), /^Featured street project: Tumble Rd 1\..*Needs: 12 Planks\.$/);
    assert.ok(line.all((n) => n.getAttribute('class') === 'fp-star').length, 'the star at its end');
    line.listeners.click[0]({ target: line, stopPropagation: () => (bubbled += 1) });
    assert.equal(opened, 1);
    assert.equal(bubbled, 1, 'the bubble\'s own click (the Map) does not run too');
    assert.ok(doc.getElementById('featured-project-style'), 'its stylesheet (tokens only: tests/design-tokens.test.js)');
    renderFeaturedLine(doc, { ...featuredFromServer(MSG), percent: 140 }, { now: NOW });
    assert.equal(line.props['--p'], '100%', 'never past the end');
    assert.equal(line.dataset.sub, undefined, 'no needs, no second part');
    renderFeaturedLine(doc, null);
    assert.equal(doc.getElementById(FEATURED_PILL_ID).hidden, true);
    assert.equal(doc.getElementById(FEATURED_MENU_ID), null, 'computers get no Menu row');
  });

  it('the line style keeps clear of the bubble and is not a pill over the world', () => {
    const ui = read('public/js/ui/featured-project.js');
    assert.doesNotMatch(ui, /\.featured-pill\b/);
    assert.match(ui, /\.featured-line \{ position: absolute; left: var\(--space-4\); right: var\(--space-4\); bottom: 0;/);
    assert.match(ui, /color: var\(--accent\)/, 'the project purple');
    const css = read('public/style.css');
    assert.match(css, /:root\.touch-phone\[data-ui="modern"\] #featured-project-pill \{ display: none; \}/, 'a phone keeps its Menu row');
    assert.doesNotMatch(css, /is-under\) #featured-project-pill/, 'it stays when the name drops under the pills');
    assert.match(css, /\.street-nameplate\.is-quest > :not\(\.quest-plate\) \{ display: none !important; \}/, 'a quest place hides it with the bubble');
    const classic = read('public/css/classic.css');
    const block = classic.slice(classic.indexOf('/* === bubble (lane) === */'), classic.indexOf('/* === end bubble === */'));
    assert.match(block, /\.street-nameplate > #featured-project-pill:not\(\[hidden\]\) \{ display: block;/, 'Classic shows it under Current location');
    assert.ok(classic.indexOf('/* === bubble (lane) === */') < classic.indexOf('/* == TICKETS =='));
  });

  it('puts the row under the shared Feat in the Feat panel', () => {
    const doc = fakeDoc();
    const panel = doc.createElement('div');
    panel.id = 'feat-panel';
    const body = doc.createElement('div');
    body.className = 'ui-sheet-body';
    const feat = doc.createElement('section');
    feat.id = 'solo-feats';
    const chain = doc.createElement('p');
    body.append(feat, chain);
    panel.append(body);
    doc.body.append(panel);
    let opened = 0;
    const row = renderFeaturedRow(doc, featuredFromServer(MSG), { onOpen: () => (opened += 1), now: NOW });
    assert.equal(row.id, FEATURED_ROW_ID);
    assert.equal(body.children[1], row, 'right after the Feat');
    assert.match(row.textContent, /Featured street project/);
    assert.match(row.textContent, /Tumble Rd 1/);
    assert.match(row.textContent, /Phase 2 of 4 · 37% built/);
    row.click();
    assert.equal(opened, 1);
    renderFeaturedRow(doc, null);
    assert.equal(row.hidden, true);
  });
});

describe('the Projects panel leads with it (js/ui/projects-sheet.js)', () => {
  it('a Featured section first, its card tagged, never twice', () => {
    const doc = fakeDoc();
    const gameRoot = doc.createElement('div');
    gameRoot.id = 'game-root';
    doc.body.append(gameRoot);
    buildProjectsPanel(doc, gameRoot);
    const state = normalizeStreetJobState({ initialized: true });
    const row = rowFromServer(MSG.row);
    const e = projectEntry(state, catalog, TUMBLE, row, { now: NOW });
    e.featured = true;
    e.place = e.place || 'GA5S8KFNVF42GS5';
    renderProjects(doc, { featured: e, active: [{ ...e, featured: false }], done: [], fresh: 0 }, { now: NOW });
    const box = doc.getElementById('projects-list');
    const sections = box.all((n) => n.dataset.pjSection);
    assert.deepEqual(sections.map((s) => s.dataset.pjSection), ['featured']);
    const cards = box.all((n) => n.dataset.project);
    assert.equal(cards.length, 1);
    assert.equal(cards[0].dataset.featured, '1');
    assert.match(cards[0].className, /is-featured/);
    assert.match(cards[0].textContent, /^Featured/);
    assert.ok(cards[0].all((n) => n.dataset.pjAct === 'route').length, 'it offers the way there');
  });
});

describe('the giver bubble star (js/job-indicator.js)', () => {
  it('marks the featured project only', () => {
    const head = { status: 'active', phase: 0 };
    const plain = jobIndicatorView(head, { perc: 0.2 });
    const star = jobIndicatorView(head, { perc: 0.2, featured: true });
    assert.equal(plain.featured, false);
    assert.equal(star.featured, true);
    assert.notEqual(plain.key, star.key, 'the bubble redraws when it becomes featured');
    assert.deepEqual(star.main, plain.main, 'the words stay the source bubble');
  });
});

describe('wiring', () => {
  const feature = read('public/js/features/street-jobs-feature.js');
  const groups = read('public/js/features/groups-feature.js');
  it('the board feature follows project_featured online and draws the line, the row and the star', () => {
    assert.match(feature, /client\.on\('msg:project_featured'/);
    assert.match(feature, /renderFeaturedLine\(document, f,/);
    assert.match(feature, /renderFeaturedRow\(document, f,/);
    assert.match(feature, /featured: Boolean\(featured && featured\.jobId === head\.jobId\)/);
    assert.match(feature, /const f = mpMode \|\| qaFeatured \? featured : null;/, 'solo shows nothing');
    // G805's QA look (&projectsdemo=featured) is the only solo way in, and never online.
    assert.equal((feature.match(/qaFeatured = true/g) || []).length, 1);
    assert.match(feature, /if \(qaProjectsSeeded \|\| mpMode \|\| !catalog \|\| !engine\.param\?\.\('projectsdemo'\)\) return;/);
    assert.match(feature, /list\.featured = featuredEntry\(engine, seenAt\);/);
  });
  it('Global keeps the server notices as notes', () => {
    assert.match(groups, /raw\?\.note === true && raw\.text/);
  });
});

describe('an apartment tower restoration featured (Austin 2026-12-17, Sabudana Drama Towers)', () => {
  const tower = featuredFromServer({ t: 'project_featured', job: 'apt-sabudana', kind: 'upgrade', street: 'GHV2SQS7ENA25BL', board: 'GHV2SQS7ENA25BL', label: 'Sabudana Drama', hub: 'Aranna', boardLabel: 'Sabudana Drama', phase: 0, phases: 3, perc: 0.2, percent: 6 }, 0);

  it('goes by its building, as its Projects card does, never "the upgrade of" its street', () => {
    assert.equal(featuredTitle(tower), 'Sabudana Drama Towers');
    assert.equal(featuredWhere(tower), 'An apartment tower in Aranna, on Sabudana Drama');
    assert.equal(featuredPillText(tower, NOW), 'Featured: Sabudana Drama Towers · 6%');
    assert.equal(featuredToast(null, tower, NOW), 'New featured street project: Sabudana Drama Towers.');
    assert.equal(featuredLabel(tower, NOW), 'Featured street project: Sabudana Drama Towers. An apartment tower in Aranna, on Sabudana Drama. Phase 1 of 3 · 6% built.');
    for (const line of [featuredWhere(tower), featuredLabel(tower, NOW), featuredToast(null, tower, NOW)]) assert.doesNotMatch(line, /upgrade/);
  });

  it('a street project keeps its street name', () => {
    const street = featuredFromServer({ job: '62', kind: 'upgrade', label: 'Grand Mile', hub: 'Groddle Forest', phases: 1 }, 0);
    assert.equal(featuredTitle(street), 'Grand Mile');
    assert.equal(featuredWhere(street), 'An upgrade of Grand Mile, Groddle Forest');
  });

  it('the server features a tower once started with nothing featured, and Global names the building', { skip: !serverSrc && 'no server checkout' }, () => {
    const apt = readFileSync(join(SERVER_DIR, 'apt_towers.go'), 'utf8');
    assert.match(apt, /"sabudana": "Sabudana Drama Towers"/);
    assert.match(apt, /m\.ensureFeatured\(\)/);
    assert.match(serverSrc, /the restoration of %s%s\. Help restore it!/);
  });
});
