/**
 * The website's What's New page (idea I967, Austin 2026-12-29: players "can't keep up with all of the improvements and
 * changes"). The site draws /whats-new/ (src/WhatsNewPage.php, whats-new/) from the game's own lists in play/.
 *
 * - the server's page reads without JavaScript: the highlights with their pictures and the newest releases' lines
 * - live ships the site and the game separately: with changes.json or highlights.json missing it still has the lines
 * - a newest release with few pictures says the rest of its news in words
 *
 * Run: node --test tests/whats-new-page.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';

const skip = skipWithoutSite || phpSkip();
const body = (dir) => execFileSync(PHP, ['-r', `namespace Groddle\\Minn; require ${JSON.stringify(SITE_DIR)} . '/src/AssetKeys.php'; require ${JSON.stringify(SITE_DIR)} . '/src/WhatsNewPage.php'; echo WhatsNewPage::body(WhatsNewPage::data(${JSON.stringify(dir)}));`], { maxBuffer: 1 << 24 }).toString();

const ALL = { releases: [
  { version: 'v0.3.0', date: '2026-12-20', lines: ['Three zero.', 'Three <one>.', 'Three two.'] },
  { version: 'v0.2.0', date: '2026-12-18', lines: ['Two.'] },
  { version: 'v0.1.0', date: '2026-10-27', lines: ['One.'] },
] };
const CHANGES = { releases: [
  { version: 'v0.3.0', date: '2026-12-20', changes: [['homes', 'new', 'A.'], ['world', 'fixed', 'B.']] },
  { version: 'v0.2.0', date: '2026-12-18', changes: [['items', 'better', 'C.']] },
] };
const light = (id, version, size, covers) => ({ id, version, size, covers, area: 'homes', name: `Name ${id}`, short: id, text: 'Words.', find: 'Here.', file: `${id}.webp`, alt: 'A picture' });

describe("the website's What's New page", { skip }, () => {
  let root;
  const at = (name, files) => {
    const dir = join(root, name);
    mkdirSync(join(dir, 'play'), { recursive: true });
    for (const [file, data] of Object.entries(files)) writeFileSync(join(dir, 'play', file), typeof data === 'string' ? data : JSON.stringify(data));
    return body(dir);
  };
  before(() => { root = mkdtempSync(join(tmpdir(), 'whats-new-page-')); });
  after(() => rmSync(root, { recursive: true, force: true }));

  it('has the counts, the pictures (the last week by size, then older ones) and the newest lines', () => {
    const html = at('full', { 'whats-new-all.json': ALL, 'changes.json': CHANGES, 'highlights.json': { highlights: [light('b', 'v0.3.0', 1, [1]), light('a', 'v0.2.0', 3, [0]), light('old', 'v0.1.0', 3, [0])] } });
    assert.match(html, /<b>3<\/b> changes in <b>2<\/b> days/);
    assert.deepEqual([...html.matchAll(/data-e="(\w+)"/g)].map((m) => m[1]), ['a', 'b', 'old']);
    assert.match(html, /data-changes="\/play\/changes\.json\?v=[0-9a-f]{8}"/);
    assert.match(html, /<h3 id="v0\.3\.0">v0\.3\.0 <small>December 20<\/small>/);
    // One picture speaks for its line; the newest release's other two are in words.
    const words = /<section class="wnp-text"><h2>New in v0\.3\.0<\/h2>(.*?)<\/section>/.exec(html)[1];
    assert.deepEqual([...words.matchAll(/<li>(.*?)<\/li>/g)].map((m) => m[1]), ['Three zero.', 'Three two.']);
    assert.ok(html.includes('Three &lt;one&gt;.'));
  });

  it('a release with no pictures leads with its own lines', () => {
    const html = at('text', { 'whats-new-all.json': ALL, 'changes.json': CHANGES, 'highlights.json': { highlights: [light('a', 'v0.2.0', 3, [0])] } });
    assert.equal((/New in v0\.3\.0.*?<\/ul>/s.exec(html)[0].match(/<li>/g) || []).length, 3);
  });

  it('without the two newer files, or with broken ones, it still has every release\'s lines', () => {
    for (const files of [{ 'whats-new-all.json': ALL }, { 'whats-new-all.json': ALL, 'changes.json': '{', 'highlights.json': 'null' }]) {
      const html = at(`missing${Object.keys(files).length}`, files);
      assert.doesNotMatch(html, /data-changes|data-highlights|data-hi|changes in/);
      assert.match(html, /data-releases="\/play\/whats-new-all\.json/);
      assert.match(html, /New in v0\.3\.0/);
      assert.ok(html.includes('<li>Two.</li>'));
    }
    assert.match(at('nothing', {}), /not here right now/);
  });

  it('no long dashes in its words, in the page or its script', () => {
    const js = readFileSync(join(SITE_DIR, 'whats-new/whats-new.js'), 'utf8');
    for (const text of [at('words', { 'whats-new-all.json': ALL, 'changes.json': CHANGES }), js]) assert.doesNotMatch(text, /[–—]|&#821[12];/);
    assert.match(js, /localStorage\.setItem\('groddle-whats-new-read', JSON\.stringify\(\{ version: VS\[0\]\.v, at: Date\.now\(\) \}\)\)/, 'being here is reading: the menu dot goes');
  });
});
