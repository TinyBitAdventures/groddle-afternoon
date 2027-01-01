/**
 * The website's command palette (Austin 2027-01-01; public/site/palette.js, its button and keys in site/theme.js):
 * what a search brings up, from the real indexes, and that every row leads somewhere.
 * Run: node --test tests/site-palette.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LIMIT, PALETTE_TEXT, buildIndex, furtherRows, matches, pagesOf, startRows, toRow } from '../public/site/palette.js?v=900bd9df';

const pub = join(import.meta.dirname, '..', 'public');
const read = (f) => readFileSync(join(pub, f), 'utf8');
const ency = JSON.parse(read('encyclopedia/search.json'));
const guide = JSON.parse(read('guide/search.json'));
const PAGES = [
  { href: '/play/online/', name: 'Play' }, { href: '/whats-new/', name: "What's New", note: 'Every change, by day or version' },
  { href: '/guide/', name: 'Guide', note: 'How everything on the screen works' }, { href: '/chat/', name: 'Community boards', note: 'Chat, questions and ideas' },
  { href: '/contribute/', name: 'Contribute', note: 'Ways to help out' }, { href: '/restoration/maps/', name: 'Maps' },
];
const index = buildIndex(PAGES, ency, guide);
const find = (q) => matches(index, q, { ency });
const first = (q) => find(q)[0];

describe('the palette finds', () => {
  it('a thing by its very name before anything else that holds the word', () => {
    assert.deepEqual([first('pick').name, first('pick').kind, first('pick').href], ['Pick', 'Item', '/encyclopedia/items/pick/']);
    assert.deepEqual([first('piggy').name, first('piggy').kind], ['Piggy', 'Animal']);
    assert.equal(first('maps').href, '/restoration/maps/');
  });
  it('a street with a typo in it, and says its region', () => {
    assert.deepEqual([first('gregarius grange').name, first('gregarius grange').note], ['Gregarious Grange', 'Groddle Meadow']);
  });
  it('a page by words that are not in its name', () => {
    assert.equal(first('release notes').href, '/whats-new/');
    assert.equal(first('donate').href, '/contribute/');
    assert.ok(find('chat').slice(0, 2).some((r) => r.href === '/chat/'), 'beside the Guide\'s page called Chat');
  });
  it('the Guide: a whole page, and a part of one with the page it is on', () => {
    assert.ok(find('keyboard').some((r) => r.href === '/guide/keyboard/' && r.kind === 'Guide'));
    assert.ok(find('upgrade card').some((r) => r.section === 'guide' && r.href.includes('#') && r.note));
  });
  it('the theme, as something to do and not a link', () => {
    assert.deepEqual([first('dark').mode, first('dark').href], ['dark', '']);
  });
  it('a question', () => assert.match(first('how do i sell').name, /^How do I sell/));
  it('nothing for nonsense or an empty box, and never more than its limit', () => {
    assert.deepEqual(find('zzzzqq'), []);
    assert.deepEqual(find('   '), []);
    assert.equal(find('a').length, LIMIT);
  });
  it('says when the game does not have a thing', () => {
    const out = ency.entries.find((e) => e.s === 'items' && !ency.inRemake.includes(e.st));
    assert.match(toRow(out, ency).kind, /^Item, \S/);
  });
  it('still finds the pages and the theme when neither index loads', () => {
    assert.equal(matches(buildIndex(PAGES), 'guide')[0].href, '/guide/');
  });
});

describe('the palette leads somewhere', () => {
  it('every Guide and Encyclopedia row is a page that was built', () => {
    for (const e of index.entries) {
      const { href } = toRow(e, ency);
      if (!/^\/(guide|encyclopedia)\//.test(href)) continue;
      assert.ok(existsSync(join(pub, href.split('#')[0], 'index.html')), href);
    }
  });
  it('the last rows take the words, safely written, to the searches with more in them', () => {
    const rows = furtherRows(' fish & chips ');
    assert.deepEqual(rows.map((r) => r.href), ['/encyclopedia/?q=fish%20%26%20chips', '/chat/search/?q=fish%20%26%20chips', '/players/?q=fish%20%26%20chips']);
    assert.deepEqual(furtherRows(' '), []);
  });
  it('before anything is typed: Play, then the pages the menu leads with', () => {
    assert.deepEqual(startRows([{ href: '/players/', name: 'Players' }, ...PAGES]).map((r) => r.name), ['Play', "What's New", 'Guide', 'Community boards', 'Contribute']);
  });
});

describe('the pages come from the header and footer', () => {
  const link = (href, name, small = '') => ({
    getAttribute: () => href,
    cloneNode: () => {
      let text = `${name} ${small}`;
      return { querySelector: () => (small ? { textContent: small } : null), querySelectorAll: () => (small ? [{ remove: () => { text = name; } }] : []), get textContent() { return text; } };
    },
  });
  it('each once, by the name in its panel, and no outside links', () => {
    const sets = { '.site-nav-panel a': [link('/whats-new/', "What's New", 'Every change')], '.site-nav-sub > a': [link('/whats-new/', 'The Game')], 'footer a': [link('https://example.com', 'Out'), link('//example.com', 'Out'), link('/credits/', 'Credits')] };
    assert.deepEqual(pagesOf({ querySelectorAll: (s) => sets[s] || [] }), [{ href: '/whats-new/', name: "What's New", note: 'Every change' }, { href: '/credits/', name: 'Credits', note: '' }]);
  });
});

describe('the button and the keys (site/theme.js)', () => {
  const theme = read('site/theme.js');
  const src = read('site/palette.js');
  it('loads the palette only when asked, and falls back to the Encyclopedia\'s search', () => {
    assert.match(theme, /const open = \(\) => import\('\.\/palette\.js\?v=[0-9a-f]{8}'\)\.then\(\(m\) => m\.togglePalette\(\)\)\.catch\(/);
  });
  it('takes Ctrl+K or Cmd+K on a page with the site header, never in the game', () => {
    assert.match(theme, /!\(mac \? e\.metaKey : e\.ctrlKey\) \|\| e\.altKey \|\| e\.shiftKey \|\| e\.defaultPrevented/);
    assert.match(theme, /!document\.querySelector\('\.site-nav'\) \|\| document\.getElementById\('game-root'\)/);
  });
  it('draws names as text, never as markup, and says its state to a screen reader', () => {
    assert.doesNotMatch(src, /innerHTML|insertAdjacentHTML/);
    for (const part of ["role: 'combobox'", "'role', 'listbox'", "'role', 'option'", "'role', 'status'", 'aria-activedescendant', 'showModal()']) assert.ok(src.includes(part), part);
  });
  it('its words have no dashes', () => { for (const t of Object.values(PALETTE_TEXT)) assert.doesNotMatch(t, /[\u2013\u2014]/); });
});
