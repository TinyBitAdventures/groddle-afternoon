/** Early beginnings (/early-beginnings/): the site's page that tells the weeks before the first release, in place of the Notes. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { SITE_DIR } from '../tools/repos.mjs';
import { NOTES, WORDS, renameNotes, reword } from '../tools/site-nav/early-beginnings.mjs';

const DIR = join(SITE_DIR, 'beginnings');
const PUB = new URL('../public/', import.meta.url).pathname;

describe('early beginnings', { skip: !existsSync(DIR) }, () => {
  const page = existsSync(DIR) ? readFileSync(join(DIR, 'page.html'), 'utf8') : '';
  const drawn = page.replace(/\{\{svg:([a-z]+)\}\}/g, (_, n) => readFileSync(join(DIR, `${n}.svg`), 'utf8'));

  it('has every picture it asks for, and asks for every picture there is', () => {
    const asked = new Set([...drawn.matchAll(/\{\{([\w-]+\.webp)\}\}/g)].map((m) => m[1]));
    for (const f of asked) assert.ok(existsSync(join(DIR, f)), f);
    assert.deepEqual(readdirSync(DIR).filter((f) => f.endsWith('.webp') && !asked.has(f)), []);
    assert.equal(drawn.replace(/\{\{[\w-]+\.webp\}\}/g, '').includes('{{'), false);
  });

  it('keeps a place for every old note, under its own name', () => {
    const notes = JSON.parse(readFileSync(new URL('../tools/changelog/posts.json', import.meta.url), 'utf8')).posts;
    for (const { slug } of notes) assert.ok(page.includes(`id="${slug}"`), slug);
  });

  it('is where the old Notes addresses lead: the blog, a note, the old archive', () => {
    const php = readFileSync(join(SITE_DIR, 'src/BeginningsPage.php'), 'utf8');
    for (const path of ['/changelog', '/changelog/', '/changelog.html', '/changelog/{note:[a-z0-9-]+}', '/changelog/{note:[a-z0-9-]+}/']) assert.ok(php.includes(`Route(Method::Get, '${path}'`), path);
    const ext = readFileSync(join(SITE_DIR, 'src/Extension.php'), 'utf8');
    assert.ok(ext.indexOf('new BeginningsPage(') < ext.indexOf('new StaticPages('), 'before the built folders');
    assert.deepEqual(readdirSync(join(PUB, 'changelog')), ['changelog.css'], 'only the shared stylesheet is left there');
    assert.ok(!existsSync(join(PUB, 'changelog.html')));
    for (const f of [...readdirSync(join(SITE_DIR, 'templates')).map((x) => `templates/${x}`), 'src/Lost.php', 'src/WhatsNewPage.php', 'src/SiteNav.php']) assert.doesNotMatch(readFileSync(join(SITE_DIR, f), 'utf8'), /['"]\/changelog\/['"]/, f);
    for (const f of ['index.html', 'compare/index.html', 'restoration/index.html', 'clothing-maker/index.html']) assert.doesNotMatch(readFileSync(join(PUB, f), 'utf8'), /href="(?:\.\.\/)?changelog\/"/, f);
  });

  it('opens a note for every star and a day for every flower', () => {
    for (const [svg, attr] of [['nights', 'note'], ['bloom', 'day']]) {
      const links = [...readFileSync(join(DIR, `${svg}.svg`), 'utf8').matchAll(new RegExp(`href="#([^"]+)" data-${attr}`, 'g'))].map((m) => m[1]);
      const list = page.slice(page.indexOf(attr === 'note' ? '<ol class="bg-stars">' : '<ol class="bg-days">'));
      assert.deepEqual([...list.slice(0, list.indexOf('</ol>')).matchAll(/<li id="([^"]+)"/g)].map((m) => m[1]), links);
    }
  });

  it('links to Encyclopedia pages that are there', () => {
    for (const [, path] of page.matchAll(/href="\/(encyclopedia\/[^"]*)"/g)) assert.ok(existsSync(join(PUB, path, 'index.html')), path);
  });

  it('is written plainly, with a description of every picture that says something', () => {
    assert.doesNotMatch(page, /[—–]/);
    for (const [tag] of page.matchAll(/<img [^>]*>/g)) assert.match(tag, / alt="/);
  });

  it('puts itself together in PHP', () => {
    const code = `namespace Groddle\\Minn; require 'src/AssetKeys.php'; require 'src/BeginningsPage.php'; echo BeginningsPage::body(getcwd());`;
    const html = execFileSync('php', ['-r', code], { cwd: SITE_DIR, encoding: 'utf8' });
    assert.ok(!html.includes('{{') && html.includes('<svg') && /beginnings\/tree-10\.webp\?/.test(html));
  });
});

describe('the move from the Notes (tools/site-nav/early-beginnings.mjs)', () => {
  const menu = readFileSync(new URL('./fixtures/site-nav/the-game.html', import.meta.url), 'utf8');

  it('renames the one menu link and keeps every other byte, once', () => {
    const out = renameNotes(menu);
    assert.equal(out.markup, menu.replace('"label":"Notes","url":"/changelog/"', '"label":"Early beginnings","url":"/early-beginnings/"'));
    assert.notEqual(out.markup, menu);
    assert.equal(renameNotes(out.markup).changed, false);
  });

  it('rewords the pages, once, and stops at a link it does not know', () => {
    const report = '<p><a href="/changelog/">Build notes</a> for the nights before that</p>';
    assert.equal(reword(report, WORDS.restoration).markup, '<p><a href="/early-beginnings/">Early beginnings</a> for the nights before that</p>');
    assert.equal(reword(reword(report, WORDS.restoration).markup, WORDS.restoration).changed, false);
    assert.throws(() => reword('<a href="/changelog/">Other</a>', WORDS.project), /still links/);
  });

  it('takes down the 21 notes and nothing else', () => assert.equal(NOTES.length, 21));
});
