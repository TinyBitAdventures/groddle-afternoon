/**
 * The map maker's header (Austin 2026-11-29, looking at /maps/make/: "The map maker should have the expanded
 * header treatment, same as the community pages"). The editor's shell (groddle-afternoon-site
 * src/AdminBuilderPage.php shell, drawn by MapsPages at /maps/make/ and by the level builder at
 * /console/builder/) draws the chat app's header, as /chat/ and the console do: SiteNav::nav with the app
 * layout, full width over the editor, the bell for a signed-in reader, the Console link for an administrator
 * (the page being read on the level builder, under /console/), and the phone menu button. It loads only the
 * header's parts of the chat app (community.css, app-header.css, app-header.js, which loads the bell's panel,
 * community/notifications.js), never chat-app.js. The reading pages (/maps/, /maps/agents/ and the maker's
 * plain notes) keep the site's centred header.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';

const root = join(import.meta.dirname, '..');
const engine = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const site = (p) => readFileSync(sitePath(p), 'utf8');
const noCss = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const noEngine = !existsSync(join(engine, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)';

let drawn = null;
/** The fixture's JSON: the shell's header per path and reader, its assets and its documents. */
function draw() {
  if (drawn) return drawn;
  const fixtures = join(root, 'tests/fixtures');
  drawn = JSON.parse(execFileSync(PHP, [join(fixtures, 'maker-header/maker-header.php'), engine, sitePath(''), join(fixtures, 'site-nav/header-menu.html')], { encoding: 'utf8' }));
  return drawn;
}

describe('the map maker draws the chat app\'s header (src/AdminBuilderPage.php)', { skip: skipWithoutSite || phpSkip() || noEngine }, () => {
  it('/maps/make/: the app layout, full width, the bell for a signed-in reader, the phone menu button', () => {
    const { header } = draw();
    const player = header['/maps/make/'].player;
    assert.match(player, /^<nav class="site-nav site-nav-app" aria-label="Site">\n  <div class="site-nav-row">\n    <a class="wordmark" href="\/">/, 'the app row, not the centred .wrap');
    assert.doesNotMatch(player, /class="wrap/);
    assert.match(player, /<button class="site-nav-menu" type="button" aria-expanded="false" aria-controls="site-nav-links" aria-label="Menu" hidden><\/button>/);
    assert.match(player, /<div class="site-nav-links" id="site-nav-links">/);
    assert.match(player, /<div class="site-nav-bell" data-notif><button class="site-nav-bell-btn" type="button" aria-haspopup="dialog" aria-expanded="false" aria-controls="site-nav-notif" data-notif-open>/);
    assert.match(player, /<span data-notif-count>2<\/span>/, 'the bell counts what the Community link counts');
    assert.ok(player.indexOf('site-nav-links') < player.indexOf('site-nav-bell') && player.indexOf('site-nav-bell') < player.indexOf('site-nav-theme'), 'links, bell, theme button');
    assert.doesNotMatch(player, /site-nav-console/, 'no Console link for a player');
    const out = header['/maps/make/'].out;
    assert.match(out, /^<nav class="site-nav site-nav-app"/);
    assert.doesNotMatch(out, /data-notif/, 'no bell signed out');
  });

  it('the Console link for an administrator: beside the bell on the maker, the page being read on the level builder', () => {
    const { header } = draw();
    const maker = header['/maps/make/'].admin;
    assert.ok(maker.includes('<a class="site-nav-console" href="/console/" title="Console"><span class="site-nav-console-word">Console</span></a>'), 'not the page being read on /maps/make/');
    assert.ok(maker.indexOf('site-nav-bell') < maker.indexOf('site-nav-console') && maker.indexOf('site-nav-console') < maker.indexOf('site-nav-theme'));
    const builder = header['/console/builder/'].admin;
    assert.match(builder, /^<nav class="site-nav site-nav-app"/);
    assert.ok(builder.includes('<a class="site-nav-console" href="/console/" title="Console" aria-current="page"><span class="site-nav-console-word">Console</span></a>'), 'the console\'s own pill under /console/');
    assert.equal((builder.match(/site-nav-console"/g) || []).length, 1);
  });

  it('the document: the header\'s assets after the site\'s head, then the editor\'s; the header over the editor', () => {
    const { assets, document: doc, noEditor } = draw();
    assert.equal(assets, '<link rel="stylesheet" href="/wp-content/themes/groddle/community/community.css?v=' + site('src/CommunityPages.php').match(/public const ASSET_KEY = '([^']+)';/)[1] + '" />\n'
      + '<link rel="stylesheet" href="/x.css?v=1" />\n'
      + '<script type="module" src="/x.js?v=2" data-community-v="' + site('src/CommunityPages.php').match(/public const ASSET_KEY = '([^']+)';/)[1] + '"></script>\n');
    const order = ['<!-- site head -->', 'community/community.css?v=', 'community/app-header.css?v=aaaa1111', 'community/app-header.js?v=bbbb2222', '/css/builder.css?v=c5c5c5c5', '/vendor/pixi/', '/js/builder/editor.js?v=e1e1e1e1', '<body class="notes builder-page builder-page-player">', '<nav class="site-nav site-nav-app"', '<main class="builder" id="builder" data-builder data-builder-mode="player"'];
    let at = -1;
    for (const bit of order) {
      const i = doc.indexOf(bit, at + 1);
      assert.ok(i > at, `${bit} in order`);
      at = i;
    }
    assert.doesNotMatch(doc, /chat-app\.js|community\.js/, 'not the chat app');
    assert.match(noEditor, /<body class="notes builder-page">\n<nav class="site-nav site-nav-app"/, 'the build without the editor keeps the same header');
  });

  it('MapsPages and the level builder draw it through shell(); the reading pages keep the centred header', () => {
    const page = site('src/AdminBuilderPage.php');
    const shell = page.slice(page.indexOf('public static function shell('), page.indexOf('public static function headerAssets('));
    assert.match(shell, /\$admin = \$user !== null && Capabilities::fromDb\(\$minn->db\)->can\(\$user->id, 'manage_options'\);/);
    assert.match(shell, /self::header\(SiteNav::links\(\$minn, 0\), \$path, SiteNav::badges\(\$minn\), \$user !== null, \$admin\)/);
    assert.match(shell, /self::headerAssets\(Extension::keyed\(self::HEADER_CSS\), Extension::keyed\(self::HEADER_JS\)\)/);
    assert.match(page, /return SiteNav::nav\(\$links, \$path, \$badges, \['bell' => \$signed \? \(\$badges\[SiteNav::COMMUNITY\] \?\? 0\) : null, 'console' => \$admin\]\);/);
    assert.match(page, /return self::shell\(\$this->minn, self::PATH, 'admin', 'Level builder'/);
    const maps = site('src/MapsPages.php');
    assert.match(maps, /'allowed' => AdminBuilderPage::shell\(\$this->minn, self::PATH, 'player', self::TITLE/);
    // /maps/ and the maker's notes: SiteNav::nav without the app layout.
    for (const call of maps.match(/SiteNav::nav\([^;]*\)/g)) assert.doesNotMatch(call, /'bell'|'console'/, call);
    assert.doesNotMatch(site('src/MapsAgentsPage.php'), /'bell' =>|'console' =>/);
    // The console link marks the page being read only under /console/.
    assert.match(site('src/SiteNav.php'), /self::consoleLink\(str_starts_with\(\$path, self::CONSOLE\)\)/);
  });
});

describe('the header\'s look and moving parts on the editor\'s shell (community/app-header.css, app-header.js)', { skip: skipWithoutSite }, () => {
  it('app-header.css: the compact row, the wordmark over the editor\'s left column, the bar\'s surface in the site\'s palette', () => {
    const css = noCss(site('community/app-header.css'));
    assert.match(css, /\.builder-page \{ --site-nav-h: 48px; --cx-rail-w: 17rem; --cx-soft: color-mix\(in srgb, var\(--accent\) 18%, transparent\); \}/);
    assert.match(readFileSync(join(root, 'public/css/builder.css'), 'utf8'), /\.builder-left,\n[^{]*\{[^}]*width: 17rem;/, 'the editor\'s left column is the rail');
    assert.match(css, /\.builder-page \.site-nav\.site-nav-app \{[^}]*position: relative;[^}]*background: var\(--surface\);[^}]*backdrop-filter: none;[^}]*border-bottom: 1px solid var\(--border\);/);
    assert.match(css, /\.builder-page \.site-nav-app \.site-nav-play \{ background: var\(--accent\); color: #1f1407; \}/, 'Play as the site draws it');
    assert.match(css, /@media \(max-width: 720px\) \{\s*\.builder-page \{ --site-nav-h: 46px; \}/);
    assert.doesNotMatch(css, /view-transition-name/, 'site/site-nav.css and community.css name the parts');
    // The View Transition names the centred header shares with this one (site/site-nav.css, community.css's bell).
    const nav = readFileSync(join(root, 'public/site/site-nav.css'), 'utf8');
    for (const name of ['site-nav', 'site-nav-mark', 'site-nav-name', 'site-nav-links', 'site-nav-theme']) assert.match(nav, new RegExp(`view-transition-name: ${name};`), name);
    assert.match(site('community/community.css'), /\.site-nav-bell \{[^}]*view-transition-name: site-nav-bell;/);
  });

  it('app-header.js: the bell\'s panel at the page\'s community key, never the chat app', () => {
    const js = site('community/app-header.js');
    assert.match(js, /document\.querySelector\('script\[data-community-v\]'\)\?\.dataset\.communityV/);
    assert.match(js, /import\(`\/wp-content\/themes\/groddle\/community\/notifications\.js\?v=\$\{encodeURIComponent\(v\)\}`\)\s*\.then\(\(m\) => m\.startNotifications\(\{ call \}\)\)/);
    assert.doesNotMatch(js, /import\([^)]*(chat-app|chat-nav|chat-menus|community\.js)/, 'imports only the bell\'s panel');
  });

  it('createCall answers in community.js\'s shape, takes a nonce once and again when it goes stale', async () => {
    const { createCall } = await import(pathToFileURL(sitePath('community/app-header.js')).href);
    const seen = [];
    let stale = true;
    const fetcher = async (url, opts) => {
      seen.push([url, opts?.headers?.['X-WP-Nonce'] ?? null]);
      if (url.includes('rest-nonce')) return { ok: true, text: async () => (seen.length < 2 ? 'aaaaaaaaaa' : 'bbbbbbbbbb') };
      if (stale) { stale = false; return { ok: false, status: 403, json: async () => ({ code: 'rest_cookie_invalid_nonce', message: 'stale' }) }; }
      if (url.endsWith('/boom')) return { ok: false, status: 500, json: async () => ({ message: 'Nope', code: 'x' }) };
      return { ok: true, status: 200, json: async () => ({ items: [] }) };
    };
    const call = createCall(fetcher);
    assert.deepEqual(await call('notifications'), { ok: true, status: 200, data: { items: [] } });
    assert.deepEqual(seen.map(([u, n]) => [u.replace(/\?.*/, ''), n]), [
      ['/wp-admin/admin-ajax.php', null], ['/wp-json/groddle/v1/notifications', 'aaaaaaaaaa'],
      ['/wp-admin/admin-ajax.php', null], ['/wp-json/groddle/v1/notifications', 'bbbbbbbbbb'],
    ]);
    assert.deepEqual(await call('boom'), { ok: false, status: 500, data: { message: 'Nope', code: 'x' } });
    const down = createCall(async () => { throw new Error('offline'); });
    assert.deepEqual(await down('notifications'), { ok: false, status: 0, data: { message: 'offline', code: '' } }, 'never a throw');
  });

  it('wireMenu: the menu button shows, opens and closes the links (community.css data-menu)', async () => {
    const { wireMenu } = await import(pathToFileURL(sitePath('community/app-header.js')).href);
    const on = {};
    const el = (extra = {}) => ({ attrs: {}, dataset: {}, hidden: true, listeners: {}, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(t, f) { this.listeners[t] = f; }, focus() {}, querySelector: () => null, contains: () => false, ...extra });
    const button = el();
    const links = el({ querySelector: (s) => (s === 'a' ? el() : null) });
    const nav = el({ querySelector: (s) => ({ '.site-nav-menu': button, '.site-nav-links': links })[s] ?? null });
    const prev = globalThis.document;
    globalThis.document = { addEventListener: (t, f) => { on[t] = f; } };
    try {
      const menu = wireMenu(nav, { matches: true, addEventListener() {} });
      assert.ok(menu);
      assert.equal(button.hidden, false, 'shown once the script runs');
      assert.equal(nav.dataset.menu, 'closed');
      button.listeners.click();
      assert.equal(nav.dataset.menu, 'open');
      assert.equal(button.attrs['aria-expanded'], 'true');
      on.pointerdown({ target: {} });
      assert.equal(nav.dataset.menu, 'closed', 'a press outside closes it');
      assert.equal(wireMenu(el({ querySelector: () => null })), null, 'no menu button: nothing to wire');
    } finally {
      globalThis.document = prev;
    }
  });
});
