/**
 * The numbers page (Austin 2026-12-28, of the December month card: "Can we do an interactive version of this on the
 * website?", and "Below it we could do a similar usage chart plotting out things like new ideas, reports, releases and
 * other things being adding to the game"). The site draws /numbers/ (src/NumbersPage.php, numbers/, data/numbers.json).
 *
 * - the data is totals by day only: whole days, one number a day for each count, nothing about one player
 * - the server's page reads without JavaScript: headline, tiles, both cards' totals and the table, for any month
 *
 * Run: node --test tests/numbers-page.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';

const skip = skipWithoutSite || phpSkip();
const php = (body) => execFileSync(PHP, ['-r', `namespace Groddle\\Minn; class IdeaListPages { const BASE = '/chat/idea-list/'; } require ${JSON.stringify(SITE_DIR)} . '/src/NumbersPage.php'; $d = NumbersPage::data(${JSON.stringify(SITE_DIR)} . '/data/numbers.json'); ${body}`], { maxBuffer: 1 << 24 }).toString();
const page = (month) => php(`echo NumbersPage::body($d, NumbersPage::month($d, ${JSON.stringify(month)}), '/b.webp');`);

describe('the numbers page', { skip }, () => {
  const data = skip ? null : JSON.parse(readFileSync(join(SITE_DIR, 'data/numbers.json'), 'utf8'));

  it('the data is one whole number a day for each count, and nothing else', () => {
    assert.deepEqual(Object.keys(data), ['from', 'to', 'since', 'undated', 'versions', 'counts']);
    const days = (Date.parse(data.to) - Date.parse(data.from)) / 864e5 + 1;
    for (const [k, v] of Object.entries(data.counts)) {
      assert.equal(v.length, days, k);
      assert.ok(v.every((n) => Number.isInteger(n) && n >= 0), k);
    }
    for (const [d, v] of Object.entries(data.versions)) assert.ok(/^\d{4}-\d\d-\d\d$/.test(d) && v.every((x) => /^v\d+\.\d+\.\d+$/.test(x)), d);
  });

  it('November is as counted: 9 players before it, 150 at its end', () => {
    const html = page('2026-11');
    assert.match(html, /<h1[^>]*>From 9 to 150 players in November<\/h1>/);
    assert.match(html, /data-key="projects"[^>]*><b>505<\/b>/);
    assert.match(html, /new Towers, 39 floors/);
    assert.match(html, /<p class="nums-label" data-nums-range="">In November<\/p>/);
  });

  it('a count nobody kept yet says so, and never shows as 0', () => {
    const html = page('2026-10');
    assert.match(html, /From nobody to 9 players in October/);
    assert.match(html, /data-key="hours"[^>]*><b data-none="">Not counted yet<\/b>/);
    assert.match(html, /data-key="quoins"[^>]*><b data-none="">Not counted yet<\/b>/);
  });

  it('an unknown month is the newest one, and "all" is everything', () => {
    assert.equal(php(`echo NumbersPage::month($d, 'x"><b>'), ' ', NumbersPage::month($d, null), ' ', NumbersPage::month($d, 'all');`), `${data.to.slice(0, 7)} ${data.to.slice(0, 7)} all`);
    const sum = (k) => data.counts[k].reduce((a, b) => a + b, 0).toLocaleString('en-US');
    const html = page('all');
    for (const k of ['ideas', 'reports', 'releases', 'added', 'better', 'fixed', 'built', 'closed']) assert.ok(html.includes(`data-row="${k}"><p><b>${sum(k)}</b>`), k);
  });

  it('big counts round down with a plus, as on the card', () => {
    assert.equal(php(`echo NumbersPage::shown('hours', 6087), ' ', NumbersPage::shown('quoins', 285616), ' ', NumbersPage::shown('gifts', 1091), ' ', NumbersPage::shown('hours', 940);`), '6,000+ 285,000+ 1,091 940');
  });

  it('no long dashes in its words', () => {
    assert.doesNotMatch(page('all'), /[–—]/);
  });

  it('reads the daily copy beside the game when it counts more days, and passes over a missing or broken one (Austin 2026-12-29)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'numbers-'));
    const fresh = { ...data, to: '2099-01-01' };
    writeFileSync(join(dir, 'fresh.json'), JSON.stringify(fresh));
    writeFileSync(join(dir, 'stale.json'), JSON.stringify({ ...data, to: '2000-01-01' }));
    writeFileSync(join(dir, 'broken.json'), '{"to": ');
    const pick = (...files) => php(`echo NumbersPage::newest(${JSON.stringify([join(SITE_DIR, 'data/numbers.json'), ...files.map((f) => join(dir, f))])})['to'];`);
    assert.equal(pick('fresh.json'), '2099-01-01');
    assert.equal(pick('stale.json'), data.to);
    assert.equal(pick('broken.json', 'missing.json'), data.to);
    assert.match(readFileSync(join(SITE_DIR, 'src/NumbersPage.php'), 'utf8'), /newest\(\[\$theme \. '\/data\/numbers\.json', dirname\(StaticRoot::fromSite\(\$this->minn\)->dir\) \. '\/numbers\.json'\]\)/);
  });
});
