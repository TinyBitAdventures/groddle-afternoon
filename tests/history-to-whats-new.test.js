/**
 * /restoration/history/ gave way to What's New (Austin 2026-12-30). Its address leads there, old links to a day still
 * open the day, nothing of ours links the old page, and the menu tool takes out that one link and no other byte.
 *
 * Run: node --test tests/history-to-whats-new.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { dropHistory, relink } from '../tools/site-nav/drop-history.mjs';
import { parseMenu } from '../tools/site-nav/apply.mjs';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';

const menu = readFileSync(join(import.meta.dirname, 'fixtures/site-nav/the-game.html'), 'utf8');

describe('the header menu', () => {
  it('loses History and nothing else, and a second run changes nothing', () => {
    const out = dropHistory(menu);
    assert.equal(out.changed, true);
    const links = (m) => JSON.stringify(parseMenu(m)).match(/"href":"[^"]+"/g);
    assert.deepEqual(links(out.markup), links(menu).filter((l) => l !== '"href":"/restoration/history/"'));
    assert.equal(menu.length - out.markup.length, menu.match(/<!-- wp:navigation-link \{"label":"History"[^\n]*\n\s*/)[0].length);
    assert.equal(dropHistory(out.markup).changed, false);
  });
  it('changes only the address in the report', () => {
    const html = '<p><a href="/restoration/history/">See every change, day by day</a> · <a href="/early-beginnings/">Early beginnings</a></p>';
    assert.equal(relink(html).markup, html.replace('/restoration/history/', '/whats-new/'));
    assert.equal(relink(relink(html).markup).changed, false);
  });
});

describe('the site', { skip: skipWithoutSite }, () => {
  const read = (f) => readFileSync(join(SITE_DIR, f), 'utf8');
  it('sends the old address, with and without its slash, to What\'s New', () => {
    const php = read('src/WhatsNewPage.php');
    assert.match(php, /OLD = '\/restoration\/history\/'/);
    assert.match(php, /Route\(Method::Get, '\/restoration\/history'[\s\S]{0,140}Route\(Method::Get, self::OLD[\s\S]{0,160}redirect\(self::PATH, 301\)/);
    assert.match(php, /id=\\?"before\\?"/);
  });
  it('links the old page nowhere', () => {
    const files = [...readdirSync(join(SITE_DIR, 'templates')).map((f) => `templates/${f}`), 'parts/footer.html', 'src/NumbersPage.php', 'numbers/numbers.js'];
    for (const f of files) assert.ok(!read(f).includes('href="/restoration/history/'), f);
    assert.ok(!read('numbers/numbers.js').includes('/restoration/history/'));
  });
  it('opens the day an old link names', () => {
    const [, rx] = read('whats-new/whats-new.js').match(/given\.match\(\/(.+?)\/\)\?\.\[1\]/);
    const day = (h) => h.match(new RegExp(rx))?.[1] || h;
    assert.equal(day('day=2026-12-10'), '2026-12-10');
    assert.equal(day('fix&day=2026-12-10'), '2026-12-10');
    assert.equal(day('d-2026-12-10'), '2026-12-10');
    assert.equal(day('2026-12-10'), '2026-12-10');
    assert.equal(day('v0.100.0'), 'v0.100.0');
  });
});
