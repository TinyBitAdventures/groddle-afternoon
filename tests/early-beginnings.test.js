/** Early beginnings (/early-beginnings/): the site's page that tells the weeks before the first release, in place of the Notes. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { SITE_DIR } from '../tools/repos.mjs';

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
