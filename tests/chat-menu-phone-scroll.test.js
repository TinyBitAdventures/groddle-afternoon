/**
 * The chat app's phone menu reaches its last link (#899). /chat/, the console and the editor's shell
 * (/maps/make/, /console/builder/) draw the chat app's header (community/community.css) and lock the
 * page's own scroll, so the open menu, a list taller than a phone's screen, has to scroll inside itself:
 * held to the screen under the bar, as the rest of the site's phone menu is (site/site-nav.css).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sitePath, skipWithoutSite } from '../tools/repos.mjs';

const pub = join(import.meta.dirname, '..', 'public');
const read = (p) => readFileSync(p, 'utf8');
/** The body of the first rule whose selector is exactly `selector`. */
const rule = (css, selector) => {
  const at = css.indexOf(`${selector} {`);
  return at < 0 ? '' : css.slice(at + selector.length + 2, css.indexOf('}', at));
};

describe('the chat app\'s phone menu', { skip: skipWithoutSite }, () => {
  it('is held to the screen under the bar and scrolls inside itself', () => {
    const css = read(sitePath('community/community.css'));
    const list = rule(css, '  .site-nav-app[data-menu] .site-nav-links');
    assert.ok(list, 'the phone rule for the open list');
    assert.match(list, /max-height: calc\(100dvh - var\(--site-nav-h\) - env\(safe-area-inset-top\)\);/, 'capped at the screen under the bar (the bar pads the safe area)');
    assert.match(list, /box-sizing: border-box;/, 'its padding inside the cap');
    assert.match(list, /overflow: hidden auto;/, 'scrolls down, never sideways');
    assert.match(list, /overscroll-behavior: contain;/, 'a fling at the end does not move the page behind');
    assert.doesNotMatch(list, /overflow: visible/);
  });

  it('matches the rest of the site\'s phone menu', () => {
    const nav = rule(read(join(pub, 'site/site-nav.css')), '  :root[data-site-menu] .site-nav:not(.site-nav-app) .site-nav-links');
    assert.match(nav, /max-height: calc\(100dvh - var\(--site-nav-h\)\); overflow: hidden auto; overscroll-behavior: contain;/);
  });

  it('every page with the header names the bar\'s height on a phone and nothing undoes the cap', () => {
    const pages = {
      chat: read(sitePath('community/community.css')),
      console: read(sitePath('console/console.css')),
      editor: read(sitePath('community/app-header.css')),
    };
    assert.match(pages.chat, /\.community-page \{ --site-nav-h: 46px; \}/);
    assert.match(pages.console, /\.console-page \{ --site-nav-h: 46px; \}/);
    assert.match(pages.editor, /\.builder-page \{ --site-nav-h: 46px; \}/);
    const builder = read(join(pub, 'css/builder.css'));
    for (const [name, css] of Object.entries({ ...pages, builder })) {
      for (const m of css.matchAll(/([^{}]*\.site-nav-links)\s*\{([^}]*)\}/g)) {
        if (!/\.site-nav-app|builder|console|community/.test(m[1])) continue;
        if (m[1].trim() === '.site-nav-app[data-menu] .site-nav-links') continue;
        assert.doesNotMatch(m[2], /max-height:\s*none|overflow(-y)?:\s*visible/, `${name}: ${m[1].trim()} undoes the menu's scroll`);
      }
    }
  });

  it('the stylesheet\'s key moved with it', () => {
    const key = read(sitePath('src/CommunityPages.php')).match(/ASSET_KEY = '([^']+)'/)?.[1];
    assert.equal(key, 'community-26', 'community.css changed, so its key moved');
  });
});
