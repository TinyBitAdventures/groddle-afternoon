/** The films (/films/): the site's page for each one, shown only where the film's file is. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SITE_DIR } from '../tools/repos.mjs';
import { addFilmsLink } from '../tools/site-nav/add-films-link.mjs';

const link = (label, url) => `<!-- wp:navigation-link ${JSON.stringify({ label, url, kind: 'custom' })} /-->`;

describe('the films', () => {
  it('go after Early beginnings in the menu, once', () => {
    const menu = `${link('Early beginnings', '/early-beginnings/')}\n\n${link('Code', '/code/')}`;
    const out = addFilmsLink(menu);
    assert.equal(out.markup, `${link('Early beginnings', '/early-beginnings/')}\n\n<!-- wp:navigation-link {"label":"Films","url":"/films/","kind":"custom","description":"Short comic book films"} /-->\n\n${link('Code', '/code/')}`);
    assert.equal(addFilmsLink(out.markup).changed, false);
    assert.throws(() => addFilmsLink(link('Code', '/code/')), /Early beginnings/);
  });

  it('keep their files out of the public repository, and say when one is there', { skip: !existsSync(join(SITE_DIR, 'films')) }, () => {
    const tracked = execFileSync('git', ['ls-files', 'films'], { cwd: SITE_DIR, encoding: 'utf8' });
    assert.doesNotMatch(tracked, /\.(mp4|jpg|webp|png)$/m);
    const php = readFileSync(join(SITE_DIR, 'src/FilmsPage.php'), 'utf8');
    for (const [, name] of php.matchAll(/^ {8}'([a-z-]+)' => \['/gm)) {
      const words = readFileSync(join(SITE_DIR, `films/${name}.html`), 'utf8');
      assert.ok(words.includes(`{{${name}.mp4}}`), name);
      assert.doesNotMatch(words, /[—–]/);
      for (const [tag] of words.matchAll(/<img [^>]*>/g)) assert.match(tag, / alt="/);
    }
    assert.match(php, /throw new RouteMiss\(\)/);
  });
});
