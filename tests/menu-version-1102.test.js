/**
 * #1102 (a player, 12-08: "I would love it if the current release version appeared on the hamburger menu"): a
 * small line at the top of the Menu, both skins, says which release this page runs ("Groddle Afternoon v0.100"),
 * read as What's new reads it (the newest release in play/whats-new.json). Fails on main 8697a88294b (no line).
 * The browser part was checked by hand at 1372x801, Modern and Classic.
 * Run: node --test tests/menu-version-1102.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import * as wn from '../public/js/ui/whats-new-window.js?v=14f24360';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

class El {
  constructor(tag) { this.tag = tag; this.children = []; this.attrs = {}; this.dataset = {}; this.hidden = false; this.textContent = ''; }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'id') this.id = String(v); if (k === 'hidden') this.hidden = true; }
  prepend(c) { this.children.unshift(c); }
}
function fakeDoc() {
  const list = new El('div');
  list.children.push(new El('div'));
  return {
    list,
    createElement: (t) => new El(t),
    getElementById: (id) => (id === 'more-list' ? list : list.children.find((c) => c.id === id) || null),
  };
}

describe('#1102 the release version at the top of the Menu', () => {
  it('reads the newest release from What\'s new and shows it first in the Menu, once', async () => {
    assert.equal(typeof wn.mountMenuVersion, 'function', 'whats-new-window.js mountMenuVersion');
    const doc = fakeDoc();
    let asked = 0;
    const notes = { latestVersion: async () => { asked += 1; return 'v0.101.0'; } };
    assert.equal(await wn.mountMenuVersion(doc, notes), 'v0.101.0');
    const line = doc.list.children[0];
    assert.equal(line.id, 'menu-version');
    assert.equal(line.textContent, 'Groddle Afternoon v0.101');
    assert.equal(line.attrs.title, 'This is version 0.101.0');
    assert.equal(line.hidden, false);
    await wn.mountMenuVersion(doc, { latestVersion: async () => 'v0.101.2' });
    assert.equal(doc.list.children.filter((c) => c.id === 'menu-version').length, 1);
    assert.equal(doc.list.children[0].textContent, 'Groddle Afternoon v0.101.2', 'a patch keeps its third number');
    assert.equal(asked, 1);
  });

  it('has its place as the Menu opens, before the number comes and without it, so no row moves (#2330)', async () => {
    const doc = fakeDoc();
    assert.equal(await wn.mountMenuVersion(doc, { latestVersion: async () => { throw new Error('offline'); } }), '');
    assert.equal(doc.list.children[0].hidden, false);
    assert.equal(doc.list.children[0].textContent, 'Groddle Afternoon');
    const slow = fakeDoc();
    wn.mountMenuVersion(slow, { latestVersion: () => new Promise(() => {}) });
    assert.equal(slow.list.children[0].textContent, 'Groddle Afternoon');
  });

  it('the window reads the newest release from play/whats-new.json; the Menu line is read the first time the Menu opens; both skins style it', async () => {
    const data = { format: wn.WHATS_NEW_FORMAT, releases: [{ version: 'v0.100.0', date: '2026-12-08', lines: ['x'] }, { version: 'v0.99.0', date: '2026-12-07', lines: ['y'] }] };
    const urls = [];
    const notes = wn.createWhatsNewWindow({ baseURI: 'http://x/' }, { fetch: async (u) => (urls.push(u), { ok: true, json: async () => data }) });
    assert.equal(await notes.latestVersion(), 'v0.100.0');
    assert.deepEqual(urls, ['http://x/play/whats-new.json']);
    assert.match(read('public/js/ui/whats-new-window.js'), /getElementById\?\.\('more-btn'\)\?\.addEventListener\?\.\('click', \(\) => \{ mountMenuVersion\(doc, notes\); \}, \{ once: true \}\)/);
    assert.match(read('public/style.css'), /\.more-list \.menu-version \{ grid-column: 1 \/ -1;/);
    assert.match(read('public/css/classic.css'), /:root\[data-ui="classic"\] \.top-bar #more-list \.menu-version \{/);
  });
});
