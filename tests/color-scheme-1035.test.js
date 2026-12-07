/**
 * #1035 (Android Chrome, phone upright): the Upgrade card's words were very hard to read. The game
 * declared no colour scheme, so Chrome's auto dark theme for sites (and desktop force dark) repainted
 * the page: pale words on pale card art (1.3:1 to 2.5:1 on the card backs). Every game page now says
 * it is light only, first in <meta name="color-scheme"> (before any sheet loads) and again on :root
 * in style.css. Modern's dark parts are the game's own colours, not a scheme. The marketing site,
 * the phone companion and the restoration pages keep their own light and dark themes.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = join(import.meta.dirname, '..');
const pub = join(root, 'public');

function htmlFiles(dir, out = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) {
      if (!['vendor', 'assets', 'node_modules'].includes(n)) htmlFiles(p, out);
    } else if (n.endsWith('.html')) out.push(p);
  }
  return out;
}

/** The pages that run the game: they load game.js or the game's style.css. */
const gamePages = htmlFiles(pub).filter((p) => /\b(?:src|href)="(?:\.\.\/)*(?:game\.js|style\.css)[?"]/.test(readFileSync(p, 'utf8')));

describe('#1035 the game opts out of browser auto dark', () => {
  it('finds the play pages', () => {
    const rel = gamePages.map((p) => relative(pub, p)).sort();
    for (const want of ['play/index.html', 'play/online/index.html']) assert.ok(rel.includes(want), `${want} in ${rel.join(', ')}`);
  });

  for (const page of gamePages) {
    it(`${relative(pub, page)} declares color-scheme only light in its head`, () => {
      const html = readFileSync(page, 'utf8');
      const head = html.slice(0, html.indexOf('</head>'));
      const meta = /<meta name="color-scheme" content="([^"]*)"\s*\/?>/.exec(head);
      assert.ok(meta, 'a color-scheme meta in <head>');
      assert.equal(meta[1], 'only light');
      // Once per page; a later meta would win.
      assert.equal((html.match(/name="color-scheme"/g) || []).length, 1);
    });
  }

  it('style.css says only light on :root and nothing in the game asks for a dark scheme', () => {
    const css = readFileSync(join(pub, 'style.css'), 'utf8');
    assert.match(css, /:root\s*\{\s*color-scheme:\s*only light;?\s*\}/);
    for (const f of ['style.css', 'css/classic.css']) {
      const s = readFileSync(join(pub, f), 'utf8');
      assert.doesNotMatch(s, /color-scheme:\s*(?:light\s+)?dark/, `${f} sets a dark scheme`);
    }
  });

  it('the site, phone and restoration pages keep their own themes', () => {
    assert.match(readFileSync(join(pub, 'site/theme.js'), 'utf8'), /prefers-color-scheme: dark/);
    assert.match(readFileSync(join(pub, 'play/phone/phone.css'), 'utf8'), /color-scheme: dark/);
    assert.match(readFileSync(join(pub, 'restoration/restoration.css'), 'utf8'), /color-scheme: dark/);
    for (const p of ['play/phone/index.html', 'index.html']) {
      assert.doesNotMatch(readFileSync(join(pub, p), 'utf8'), /only light/, `${p} stays light and dark`);
    }
  });
});
