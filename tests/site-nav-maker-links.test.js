/** tools/site-nav/drop-maker-links.mjs: the makers leave the header menu, and their parent page still leads to them. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { it } from 'node:test';
import { parseMenu } from '../tools/site-nav/apply.mjs';
import { dropMakerLinks } from '../tools/site-nav/drop-maker-links.mjs';
import { SITE_DIR } from '../tools/repos.mjs';

const link = (label, url) => `<!-- wp:navigation-link {"label":"${label}","url":"${url}","kind":"custom"} /-->`;
const group = (inner) => `<!-- wp:navigation-submenu {"label":"Community Creations","url":"/creations/","kind":"custom"} -->\n${inner}\n<!-- /wp:navigation-submenu -->`;
const menu = (inner) => `<!-- wp:navigation-submenu {"label":"Multiplayer","url":"/players/","kind":"custom"} -->\n${link('Community boards', '/chat/')}\n\n${inner}\n<!-- /wp:navigation-submenu -->`;
const makers = `${link('Map maker', '/map-maker/')}\n\n${link('Clothing maker', '/clothing-maker/')}`;

it('leaves Community Creations as a plain link, every other byte kept, and is safe to run twice', () => {
  const out = dropMakerLinks(menu(group(makers)));
  assert.equal(out.markup, menu(link('Community Creations', '/creations/')));
  assert.deepEqual(parseMenu(out.markup)[0].children.map((l) => [l.href, (l.children || []).length]), [['/chat/', 0], ['/creations/', 0]]);
  assert.equal(dropMakerLinks(out.markup).changed, false);
});

it('refuses a group with anything else in it, and maker links standing elsewhere', () => {
  assert.throws(() => dropMakerLinks(menu(group(`${makers}\n\n${link('Other', '/other/')}`))), /something else/);
  assert.throws(() => dropMakerLinks(menu(makers)), /found 0/);
});

it('the parent page links to all three', () => {
  const php = readFileSync(join(SITE_DIR, 'src/MapsPages.php'), 'utf8');
  const cards = php.slice(php.indexOf('MAKER_CARDS = ['), php.indexOf('];', php.indexOf('MAKER_CARDS = [')));
  for (const s of ["['/clothing-maker/', 'Make clothes'", "[self::PATH, 'Make a map'", "['/map-maker/', 'About the map maker']"]) assert.ok(cards.includes(s), s);
});
