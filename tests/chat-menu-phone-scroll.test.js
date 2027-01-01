/**
 * The chat app's header and the site's one phone menu (#899). /chat/, the console and the editor's shell
 * (/maps/make/, /console/builder/) draw the chat app's header (groddle-afternoon-site src/SiteNav.php app
 * layout). On a phone its menu used to be its own: community.css opened every section at once (the
 * Encyclopedia's three groups, Multiplayer and Project, a list three screens long) and three page scripts
 * (community.js, console.js, app-header.js) each ran its button. Now its links open as the rest of the
 * site's phone menu (site/site-nav.css, site/theme.js), each section folded behind its toggle, held to the
 * screen under the bar and scrolling inside itself, while the app keeps its own bar (the bell, its menu
 * button, Play in the list). On a desktop the app's header marks its section and carries the Console
 * link's word as /console/ does (Austin 2026-12-02: /chat/ looked wrong beside the console).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { sitePath, skipWithoutSite } from '../tools/repos.mjs';

const pub = join(import.meta.dirname, '..', 'public');
const read = (p) => readFileSync(p, 'utf8');
const noComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const siteNav = noComments(read(join(pub, 'site/site-nav.css')));
const theme = read(join(pub, 'site/theme.js'));
/** Every rule as [selector, body]. */
const rules = (css) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, s, b]) => [s.trim(), b]);
/** The body of the first rule whose selector is exactly `selector`. */
const rule = (css, selector) => rules(css).find(([s]) => s === selector)?.[1] ?? '';
/** The phone menu block of site-nav.css (the one that draws the Menu button). */
const phoneBlock = (() => {
  const at = siteNav.indexOf(':root[data-site-menu] .site-nav-menu-btn {');
  return siteNav.slice(siteNav.lastIndexOf('@media', at), siteNav.indexOf('@media (prefers-reduced-motion', at));
})();

describe('the site\'s one phone menu (#899)', () => {
  it('folds at one width for every header', () => {
    assert.match(phoneBlock, /^@media \(max-width: 720px\) \{/, 'the site\'s header ran past the screen at 641-720 px, where the chat app\'s already folded');
    assert.match(theme, /matchMedia\('\(max-width: 720px\)'\)/, 'the script closes the menu at the same width');
  });

  it('draws the panel, its sections and their toggles for the chat app\'s header too', () => {
    for (const selector of [
      ':root[data-site-menu] .site-nav .site-nav-links',
      ':root[data-site-menu] .site-nav .site-nav-links.is-open',
      ':root[data-site-menu] .site-nav .site-nav-sub',
      ':root[data-site-menu] .site-nav .site-nav-toggle',
      ':root[data-site-menu] .site-nav .site-nav-panel',
    ]) assert.ok(rule(phoneBlock, selector), `${selector}: every header's, not only the site's`);
    assert.match(rule(phoneBlock, ':root[data-site-menu] .site-nav .site-nav-toggle'), /width: 46px; height: 46px;/, 'a toggle a thumb can hit');
    assert.match(rule(siteNav, '.site-nav-panel[hidden]'), /display: none;/, 'a section stays folded until its toggle opens it');
    // Only the bar is the site's own: Play in the bar, the built Menu button, the bar's sizes.
    for (const [s] of rules(phoneBlock)) {
      if (/\.site-nav-(panel|toggle|sub)\b/.test(s)) assert.doesNotMatch(s, /:not\(\.site-nav-app\)/, `${s}: the chat app's sections fold too`);
    }
  });

  it('is held to the screen under the bar and scrolls inside itself', () => {
    const list = rule(phoneBlock, ':root[data-site-menu] .site-nav .site-nav-links');
    assert.match(list, /max-height: calc\(100dvh - var\(--site-nav-h\) - var\(--site-nav-inset-top, 0px\)\);/, 'under the bar, less any safe area the bar pads');
    assert.match(list, /box-sizing: border-box;/, 'its padding inside the cap');
    assert.match(list, /overflow: hidden auto;/, 'scrolls down, never sideways');
    assert.match(list, /overscroll-behavior: contain;/, 'a fling at the end does not move the page behind');
  });

  it('one script runs every header\'s menu, the chat app\'s with its own button', () => {
    assert.match(theme, /document\.querySelectorAll\('\.site-nav'\)\.forEach\(wire\);/);
    assert.match(theme, /let button = app \? nav\.querySelector\('\.site-nav-menu'\) : null;/, 'the app\'s button, drawn hidden by SiteNav');
    assert.match(theme, /button\.hidden = false;/);
    assert.match(theme, /if \(app\) nav\.dataset\.menu = open \? 'open' : 'closed';/, 'what the app\'s bar styles read');
  });
});

/** A stand-in element: what site/theme.js's phone menu touches. */
const el = (extra = {}) => {
  const classes = new Set(extra.classes || []);
  return {
    attrs: {}, dataset: {}, hidden: false, listeners: {},
    classList: { contains: (c) => classes.has(c), add: (c) => classes.add(c), toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) },
    setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k] ?? null; }, removeAttribute(k) { delete this.attrs[k]; },
    addEventListener(t, f) { this.listeners[t] = f; }, focus() {}, append() {}, contains() { return false; },
    querySelector: () => null, querySelectorAll: () => [], ...extra,
  };
};

/** Runs site/theme.js on a stand-in page holding `navs` (a phone: the menu's width matches); returns the document's listeners. */
function runTheme(navs) {
  const on = {};
  const document = {
    readyState: 'complete', documentElement: el(), body: el(),
    addEventListener: (t, f) => { (on[t] ||= []).push(f); },
    querySelectorAll: (s) => (s === '.site-nav' ? navs.map((n) => n.nav) : []),
    querySelector: () => null, getElementById: () => null, createElement: () => el(),
  };
  const window = { matchMedia: () => ({ matches: true, addEventListener() {} }), addEventListener() {}, innerWidth: 402 };
  vm.runInNewContext(theme, { window, document, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, location: { pathname: '/chat/' }, navigator: {}, setTimeout, clearTimeout, fetch: async () => ({ ok: false }) });
  return on;
}

/** A header: the chat app's with its menu button drawn hidden (SiteNav app layout), or the site's own. */
function header(app, buttonHidden = true) {
  const placed = [];
  const links = el({ id: 'site-nav-links' });
  // The command palette's button (tests/site-palette.test.js) is not this menu's.
  const place = (where) => (x) => { if (x.className !== 'site-nav-search') placed.push([where, x]); };
  const theme = el({ before: place('before'), after: place('after') });
  const button = app ? el({ hidden: buttonHidden }) : null;
  const nav = el({ classes: ['site-nav', ...(app ? ['site-nav-app'] : [])], querySelector: (s) => ({ '.site-nav-links': links, '.site-nav-theme': theme, '.site-nav-menu': button })[s] ?? null });
  links.contains = (t) => t === links;
  if (button) button.contains = (t) => t === button;
  return { nav, links, button, placed };
}

describe('site/theme.js runs the chat app\'s phone menu (#899)', () => {
  it('shows the app\'s own button, opens and closes the links, and tells the app\'s bar', () => {
    const app = header(true);
    const on = runTheme([app]);
    assert.equal(app.button.hidden, false, 'the menu button shows once the script runs');
    assert.equal(app.nav.dataset.menu, 'closed', 'its bar\'s styles read data-menu');
    assert.equal(app.button.attrs['aria-controls'], 'site-nav-links');
    assert.deepEqual(app.placed, [], 'no Play or second button in the app\'s bar');
    app.button.listeners.click();
    assert.ok(app.links.classList.contains('is-open'), 'open: the site menu\'s own state, which site-nav.css draws');
    assert.equal(app.nav.dataset.menu, 'open');
    assert.equal(app.button.attrs['aria-expanded'], 'true');
    for (const f of on.pointerdown) f({ target: {} });
    assert.ok(!app.links.classList.contains('is-open'), 'a press outside closes it');
    assert.equal(app.nav.dataset.menu, 'closed');
  });

  it('leaves a header an older page script already runs, and builds the site\'s own button elsewhere', () => {
    const older = header(true, false);
    const site = header(false);
    runTheme([older, site]);
    assert.equal(older.nav.dataset.menuWired, undefined, 'one script per menu, never two toggling it');
    assert.equal(site.nav.dataset.menuWired, '1');
    assert.deepEqual(site.placed.map(([where]) => where), ['after'], 'the Menu button after the theme button');
  });
});

describe('the chat app\'s header (site repo)', { skip: skipWithoutSite }, () => {
  const community = noComments(read(sitePath('community/community.css')));

  it('never opens every section at once', () => {
    for (const [s, b] of rules(community)) {
      if (!/\.site-nav-app/.test(s)) continue;
      if (/\.site-nav-panel/.test(s)) assert.doesNotMatch(`${s}{${b}`, /\[hidden\]|display: (grid|block)/, `${s} forces a section open`);
      if (/\.site-nav-toggle/.test(s)) assert.doesNotMatch(b, /display: none/, `${s} hides the toggles`);
    }
  });

  it('keeps its own bar and pads the panel\'s cap by the safe area it pads', () => {
    assert.match(community, /\.site-nav-app \{ --site-nav-inset-top: env\(safe-area-inset-top\); \}/);
    assert.match(community, /\.site-nav-app\[data-menu\] \.site-nav-menu \{ order: 3; display: inline-grid;/, 'its menu button, after the bell and the theme button');
    assert.match(community, /\.site-nav-app\[data-menu\] \.site-nav-links \.site-nav-play \{ position: static;/, 'Play at the end of the list');
    const pages = {
      chat: community,
      console: read(sitePath('console/console.css')),
      editor: read(sitePath('community/app-header.css')),
    };
    assert.match(pages.chat, /\.community-page \{ --site-nav-h: 46px; \}/);
    assert.match(pages.console, /\.console-page \{ --site-nav-h: 46px; \}/);
    assert.match(pages.editor, /\.builder-page \{ --site-nav-h: 46px; \}/);
    for (const [name, css] of Object.entries({ ...pages, builder: read(join(pub, 'css/builder.css')) })) {
      for (const [s, b] of rules(noComments(css))) {
        if (!/\.site-nav-links/.test(s) || !/\.site-nav-app|builder|console|community/.test(s)) continue;
        assert.doesNotMatch(b, /max-height:\s*none|overflow(-y)?:\s*visible/, `${name}: ${s} undoes the menu's scroll`);
      }
    }
  });

  it('has no menu script of its own on any page', () => {
    for (const file of ['community/community.js', 'console/console.js', 'community/app-header.js']) {
      const js = read(sitePath(file));
      assert.doesNotMatch(js, /\.site-nav-menu'|dataset\.menu =/, `${file} runs the phone menu: site/theme.js does`);
    }
  });

  it('on a desktop marks its section and carries the Console word as /console/ does', () => {
    assert.doesNotMatch(community, /a\[aria-current="page"\] \{[^}]*background: var\(--cx-soft\)/, 'a lit pill on the section reads as a link held open');
    const marker = rules(siteNav).find(([s]) => s.includes('.site-nav-app .site-nav-links a[aria-current="page"]'));
    assert.ok(marker, 'the header\'s own underline marks the section');
    assert.match(marker[0], /\.site-nav-links \.site-nav-panel a\[aria-current="page"\]/, 'one rule with the submenus\' page being read');
    assert.match(marker[1], /text-decoration: underline;/);
    assert.match(rule(siteNav, '.site-nav-app .site-nav-console .site-nav-console-word'), /position: static;/, 'the word shows on every page with this header');
    assert.match(rule(siteNav, '.site-nav-app .site-nav-console'), /padding: 0 12px 0 9px;/);
  });

  it('the stylesheet\'s key moved with it', () => {
    const key = read(sitePath('src/CommunityPages.php')).match(/ASSET_KEY = '([^']+)'/)?.[1];
    assert.ok(Number(key?.match(/^community-(\d+)$/)?.[1]) >= 28, 'community.css changed, so its key moved (community-28 or later)');
  });
});
