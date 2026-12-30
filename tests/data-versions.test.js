/**
 * Content keys on data and art URLs (2026-10-28). Ruta Asuncion's ladder stayed without art after
 * db23e995 changed seven street JSON files: street-loader.js fetched assets/streets/<tsid>.json with no
 * version and the browser (and Kinsta's CDN, max-age=31536000 on JSON) kept the old copy until a hard
 * refresh. tools/data-versions/build.mjs writes public/js/data-versions.js (a key for each file changed
 * since the epoch commit), and public/js/data-urls.js puts the key on every same-origin data or art
 * fetch and every <img>.src set from script.
 */
import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, normalize } from 'node:path';
import vm from 'node:vm';
import {
  BUILT,
  EXT,
  MAP_PATH,
  HOOK_SRC,
  buildDataVersions,
  committedMap,
  currentEpoch,
  keyAssetUrls,
  keyedFiles,
  mapPages,
  parseFiles,
  shortHash,
  staleAssetFiles,
  stalePages,
} from '../tools/data-versions/build.mjs';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', maxBuffer: 1 << 28 });
const HOOK = read('public/js/data-urls.js');

/** A browser-ish global with the map and the hook installed; fetches, <img> attributes and HTML are recorded. */
function browser(mapSource, { scriptSrc = 'https://groddle.test/js/data-versions.js?v=x', baseURI = 'https://groddle.test/' } = {}) {
  const fetched = [];
  class FakeElement {
    constructor() { this.attrs = {}; this.html = ''; }
    setAttribute(name, value) { this.attrs[name] = String(value); }
    getAttribute(name) { return this.attrs[name] ?? null; }
    insertAdjacentHTML(where, html) { this.html += html; }
  }
  Object.defineProperty(FakeElement.prototype, 'innerHTML', {
    configurable: true,
    enumerable: true,
    get() { return this.html; },
    set(v) { this.html = String(v); },
  });
  class FakeImage extends FakeElement {}
  for (const name of ['src', 'srcset']) {
    Object.defineProperty(FakeImage.prototype, name, {
      configurable: true,
      enumerable: true,
      get() { return this.attrs[name] ?? ''; },
      set(v) { this.attrs[name] = String(v); },
    });
  }
  const g = {
    URL,
    Request,
    Element: FakeElement,
    HTMLImageElement: FakeImage,
    document: { baseURI, currentScript: { src: scriptSrc } },
    fetch(input, init) {
      fetched.push({ url: input instanceof Request ? input.url : String(input), method: (init && init.method) || (input instanceof Request ? input.method : 'GET') });
      return Promise.resolve({ ok: true });
    },
  };
  g.globalThis = g;
  const ctx = vm.createContext(g);
  vm.runInContext(mapSource, ctx);
  g.document.currentScript = null;
  vm.runInContext(HOOK, ctx);
  return {
    g,
    fetched,
    FakeElement,
    FakeImage,
    url: (p) => g.groddleDataUrl(p),
    fetch: (p, init) => { g.fetch(p, init); return fetched.at(-1); },
    img: (src) => { const i = new FakeImage(); i.src = src; return i.src; },
  };
}

const mapSource = (files, epoch = 'e0e0e0e0') => [
  '(function (g) {',
  '  var s = g.document && g.document.currentScript;',
  `  g.GRODDLE_DATA_VERSIONS = { root: s && s.src ? new URL('../', s.src).href : '', epoch: '${epoch}', files: ${JSON.stringify(files)} };`,
  '})(globalThis);',
].join('\n');

/** A browser-ish global with element.style (a CSSStyleDeclaration with accessors), Node.textContent and <style>. */
function cssBrowser(mapSource) {
  class FakeNode {
    constructor() { this.text = ''; }
  }
  Object.defineProperty(FakeNode.prototype, 'textContent', { configurable: true, enumerable: true, get() { return this.text; }, set(v) { this.text = String(v); } });
  class FakeDecl {
    constructor() { this.props = {}; this.priority = {}; }
    setProperty(name, value, priority) { this.props[name] = String(value); if (priority) this.priority[name] = priority; }
  }
  for (const name of ['background', 'backgroundImage', 'cssText']) {
    Object.defineProperty(FakeDecl.prototype, name, { configurable: true, enumerable: true, get() { return this.props[name] ?? ''; }, set(v) { this.props[name] = String(v); } });
  }
  class FakeElement extends FakeNode {
    constructor() { super(); this.attrs = {}; this.html = ''; this.style = new FakeDecl(); }
    setAttribute(name, value) { this.attrs[name] = String(value); }
    getAttribute(name) { return this.attrs[name] ?? null; }
  }
  Object.defineProperty(FakeElement.prototype, 'innerHTML', { configurable: true, enumerable: true, get() { return this.html; }, set(v) { this.html = String(v); } });
  class FakeStyleElement extends FakeElement {}
  class FakeImage extends FakeElement {}
  const g = {
    URL,
    Node: FakeNode,
    Element: FakeElement,
    HTMLImageElement: FakeImage,
    HTMLStyleElement: FakeStyleElement,
    CSSStyleDeclaration: FakeDecl,
    document: { baseURI: 'https://groddle.test/', currentScript: { src: 'https://groddle.test/js/data-versions.js?v=x' }, documentElement: { style: new FakeDecl() } },
  };
  g.globalThis = g;
  const ctx = vm.createContext(g);
  vm.runInContext(mapSource, ctx);
  g.document.currentScript = null;
  vm.runInContext(HOOK, ctx);
  return { g, FakeElement, FakeStyleElement };
}

describe('data-versions map (tools/data-versions/build.mjs)', () => {
  const epoch = currentEpoch(root);
  let hasEpoch = Boolean(epoch);
  if (hasEpoch) {
    try { git(root, 'cat-file', '-e', `${epoch}^{commit}`); } catch { hasEpoch = false; }
  }

  it('public/js/data-versions.js and every page that loads it are current (--check)', { skip: !hasEpoch && 'the epoch commit is not in this clone' }, () => {
    const map = buildDataVersions({ root });
    const current = read(MAP_PATH);
    if (current !== map.source) {
      const old = parseFiles(current);
      const names = [...new Set([...Object.keys(old), ...Object.keys(map.files)])].filter((n) => old[n] !== map.files[n]);
      assert.fail(`${MAP_PATH} is stale (${names.slice(0, 10).join(', ')}): run node tools/data-versions/build.mjs`);
    }
    assert.deepEqual(stalePages(root, map.key).map((p) => p.file), [], 'run node tools/data-versions/build.mjs');
  });

  it('the map leaves out the files built at deploy, and keys only versioned extensions', () => {
    const files = parseFiles(read(MAP_PATH));
    for (const b of BUILT) assert.equal(files[b], undefined, b);
    for (const f of Object.keys(files)) assert.match(f, EXT, f);
  });

  it('the deploy runs it with --built after the restoration and Code builds', () => {
    const deploy = read('tools/deploy/kinsta.sh');
    const at = deploy.indexOf('tools/data-versions/build.mjs --built');
    assert.ok(at > 0, 'kinsta.sh builds the data keys');
    assert.ok(at > deploy.indexOf('tools/build-restoration.mjs'), 'after the restoration build');
    assert.ok(at > deploy.indexOf('tools/codebase/build-data.mjs'), 'after the Code page data');
    assert.ok(at < deploy.indexOf('echo "2/6'), 'before anything is copied');
  });
});

describe('asset keys written into HTML and CSS (2026-10-29)', () => {
  const epoch = currentEpoch(root);
  let hasEpoch = Boolean(epoch);
  if (hasEpoch) {
    try { git(root, 'cat-file', '-e', `${epoch}^{commit}`); } catch { hasEpoch = false; }
  }
  const map = { epoch: 'e0e0e0e0', files: { 'assets/sprites/x.webp': '99887766' } };

  it('every HTML and CSS file under public/ carries the current keys (node tools/data-versions/build.mjs)', { skip: !hasEpoch && 'the epoch commit is not in this clone' }, () => {
    const built = buildDataVersions({ root });
    const stale = staleAssetFiles(root, { epoch: built.epoch, files: built.files }).map((f) => f.file);
    assert.deepEqual(stale.slice(0, 20), [], `${stale.length} files: run node tools/data-versions/build.mjs`);
  });

  it('no data or art URL in markup, a style attribute, a <style> block or a style sheet is left without ?v=<key>', () => {
    const VERSIONED = /\.(?:json|png|webp|jpe?g|gif|svg|mp3|ogg|wav|m4a|atlas|xml|ktx2)(?:[?#]|$)/i;
    const external = (u) => /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(u) || /\$\{|\{\{/.test(u);
    const unkeyed = (u) => !external(u) && VERSIONED.test(u) && !/[?&]v=[0-9a-f]{8}(?:[&#]|$)/.test(u.replace(/&amp;/g, '&'));
    const files = keyedFiles(root);
    assert.ok(files.length > 1000, `HTML and CSS files: ${files.length}`);
    const problems = [];
    for (const f of files) {
      let text = read(f);
      if (f.endsWith('.html')) text = text.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, (m) => /^<script\b[^>]*>/i.exec(m)[0]);
      const urls = [];
      for (const m of text.matchAll(/\s(src|href|poster|data-src|xlink:href|srcset)\s*=\s*(["'])([^"']*)\2/gi)) {
        if (m[1].toLowerCase() === 'srcset') urls.push(...m[3].split(',').map((p) => p.trim().split(/\s+/)[0]));
        else urls.push(m[3]);
      }
      for (const m of text.matchAll(/url\(\s*(&quot;|&#39;|["']?)([^"'()\s]*?)\1\s*\)/gi)) urls.push(m[2]);
      for (const u of urls) if (unkeyed(u)) problems.push(`${f}: ${u}`);
    }
    assert.deepEqual(problems.slice(0, 20), [], `${problems.length} unkeyed: run node tools/data-versions/build.mjs`);
  });

  it('the page builders key their own output, so their --check agrees (catalog, changelog, play-online)', () => {
    for (const tool of ['tools/catalog/build.mjs', 'tools/changelog/build.mjs', 'tools/play-online/build.mjs']) {
      const text = read(tool);
      assert.ok(text.includes('keyAssetUrls(') && text.includes('committedMap('), `${tool} keys its pages with the committed map`);
    }
    assert.equal(committedMap(root).epoch, currentEpoch(root).slice(0, 8));
    const play = read('public/play/index.html');
    assert.match(play, /<img src="assets\/sprites\/feat_badge_small\.svg\?v=[0-9a-f]{8}"/, 'the solo shell\'s own <img> tags');
    assert.match(read('public/play/online/index.html'), /<img src="favicon\.svg\?v=[0-9a-f]{8}"/, 'the sign-in gate');
    assert.match(read('public/style.css'), /url\("assets\/sprites\/word-progress\/cancel\.svg\?v=[0-9a-f]{8}"\)/);
    assert.match(read('public/restoration/restoration.css'), /url\('\.\.\/assets\/sprites\/mining\/rock_sparkly\.webp\?v=[0-9a-f]{8}'\)/);
    assert.ok(play.includes(`<script src="${HOOK_SRC}"></script>`), 'the solo shell loads the hook under its current key');
  });

  it('resolves against the page\'s <base> or the style sheet\'s folder, and replaces a hand-made v=', () => {
    assert.equal(keyAssetUrls('<base href="../" /><img src="assets/sprites/x.webp" alt="">', 'play/index.html', map), '<base href="../" /><img src="assets/sprites/x.webp?v=99887766" alt="">');
    assert.equal(keyAssetUrls('<img src="../../assets/sprites/x.webp">', 'items/apple/index.html', map), '<img src="../../assets/sprites/x.webp?v=99887766">');
    assert.equal(keyAssetUrls('<img src="/assets/sprites/x.webp">', 'index.html', map), '<img src="/assets/sprites/x.webp?v=99887766">');
    assert.equal(keyAssetUrls('.a{background:url(../assets/sprites/x.webp)}', 'restoration/restoration.css', map), '.a{background:url(../assets/sprites/x.webp?v=99887766)}');
    assert.equal(keyAssetUrls('<link rel="icon" href="favicon.svg?v=arch&amp;t=1" />', 'index.html', map), '<link rel="icon" href="favicon.svg?v=e0e0e0e0&amp;t=1" />');
    assert.equal(keyAssetUrls('<img srcset="assets/sprites/x.webp 1x, assets/a@3x.png 3x">', 'index.html', map), '<img srcset="assets/sprites/x.webp?v=99887766 1x, assets/a@3x.png?v=e0e0e0e0 3x">');
    assert.equal(keyAssetUrls('<span style="background:url(&quot;assets/a.png&quot;)"></span><style>.b{background:url(\'assets/b.png\')}</style>', 'index.html', map), '<span style="background:url(&quot;assets/a.png?v=e0e0e0e0&quot;)"></span><style>.b{background:url(\'assets/b.png?v=e0e0e0e0\')}</style>');
  });

  it('leaves scripts, pages, other sites (the Fathom script), data: URLs and template text alone', () => {
    const html = [
      '<script src="https://cdn.usefathom.com/script.js" data-site="X" defer></script>',
      '<script>img.src = "assets/a.png"; el.innerHTML = `<img src="${p}assets/a.png">`;</script>',
      '<a href="play/">Play</a><link rel="stylesheet" href="style.css?v=g1" /><script src="js/data-urls.js?v=g1"></script>',
      '<img src="data:image/png;base64,AAAA"><img src="https://cdn.example/a.png"><img src="${p}assets/a.png"><a href="#top">top</a>',
    ].join('\n');
    assert.equal(keyAssetUrls(html, 'index.html', map), html);
    assert.equal(keyAssetUrls('const x = "assets/a.png";', 'js/x.js', map), 'const x = "assets/a.png";', 'only HTML and CSS');
  });

  it('is idempotent: keyed text keys to itself', () => {
    const once = keyAssetUrls('<img src="assets/sprites/x.webp"><i style="background:url(assets/a.png)"></i>', 'index.html', map);
    assert.equal(keyAssetUrls(once, 'index.html', map), once);
  });
});

describe('every page that runs scripts loads the map and the hook first', () => {
  // The phone companion stays small for phones (tests/phone-companion.test.js: no 260 KB data map); its
  // only data fetches (encyclopedia/items/data.json and item icons on the Mail tab) go unkeyed.
  const LIGHT_PAGES = new Set(['public/play/phone/index.html']);
  const pages = git(root, 'ls-files', 'public').split('\n').filter((f) => f.endsWith('.html') && !LIGHT_PAGES.has(f));
  const scriptTag = /<script\b([^>]*)>/g;
  const srcOf = (attrs) => /\bsrc="([^"]+)"/.exec(attrs)?.[1] || '';
  // Scripts that fetch nothing of the game's data, so they need no map: site/theme.js, and the street
  // pages' encyclopedia/street-live.js (G1277, #686), which asks only the site's streets/live route
  // (a per-street count the site keeps, no file to key). Each is held to that below.
  const SITE_ONLY = /(^|\/)(site\/theme|encyclopedia\/street-live|encyclopedia\/auctions-now)\.js$/;
  const needsHook = (html) => [...html.matchAll(scriptTag)].some((m) => {
    const src = srcOf(m[1]);
    if (src && SITE_ONLY.test(src.split('?')[0])) return false;
    return /type="module"/.test(m[1]) || Boolean(src);
  });

  it('site/theme.js (the one script the other pages load) fetches nothing but the Console link\'s question and the newest release, neither from a kept copy', () => {
    // The administrators' Console link asks /console/me, a route answered per reader and never cached (no key to give it).
    const theme = read('public/site/theme.js');
    // The dot on What's New (2026-12-29) reads the newest version. It has no key, so it asks the server each time ('no-cache').
    assert.deepEqual([...theme.matchAll(/\bfetch\s*\(([^,)]+)/g)].map((m) => m[1].trim()), ["'/play/whats-new.json'", '`${PATH}me`']);
    assert.match(theme, /fetch\('\/play\/whats-new\.json', \{ cache: 'no-cache' \}\)/);
    assert.match(theme, /const PATH = '\/console\/';/);
    assert.doesNotMatch(theme, /\.src\s*=|new Image\b/);
    // The Analytics tab's pageview beacon (groddle-afternoon-site src/Analytics.php) is the one other request.
    assert.deepEqual([...theme.matchAll(/sendBeacon\s*\(([^,)]+)/g)].map((m) => m[1].trim()), ['URL']);
    assert.match(theme, /const URL = '\/wp-json\/groddle\/v1\/hit';/);
  });

  it('encyclopedia/street-live.js fetches nothing but the site\'s street counts, imports nothing', () => {
    const live = read('public/encyclopedia/street-live.js');
    assert.deepEqual([...live.matchAll(/\bfetch(?:Fn)?\s*\(([^,)]+)/g)].map((m) => m[1].trim()), ['url', 'url']);
    assert.match(live, /const url = new URL\(el\.dataset\.liveUrl, document\.baseURI\);/);
    assert.doesNotMatch(live, /^\s*import\b|\bimport\s*\(|\.src\s*=|new Image\b/m);
    // The page names the route: the site's REST address, never a game data file.
    for (const page of git(root, 'ls-files', 'public/encyclopedia/streets').split('\n').filter((f) => f.endsWith('.html'))) {
      const url = /data-live-url="([^"]+)"/.exec(read(page))?.[1];
      if (url) assert.match(url, /^(\.\.\/)+wp-json\/groddle\/v1\/streets\/(live|today)$/, page);
    }
  });

  it('encyclopedia/auctions-now.js fetches nothing but the site\'s auction counts, imports nothing', () => {
    const now = read('public/encyclopedia/auctions-now.js');
    assert.equal([...now.matchAll(/\bfetch(?:Fn)?\s*\(/g)].length >= 1, true);
    assert.doesNotMatch(now, /^\s*import\b|\bimport\s*\(|\.src\s*=|new Image\b/m);
    for (const page of git(root, 'ls-files', 'public/encyclopedia/items').split('\n').filter((f) => f.endsWith('.html'))) {
      const url = /data-auctions-url="([^"]+)"/.exec(read(page))?.[1];
      if (url) assert.match(url, /^(\.\.\/)+wp-json\/groddle\/v1\/auctions\/now$/, page);
    }
  });

  it('js/data-versions.js then js/data-urls.js come before every script with a src and every module', () => {
    const problems = [];
    let checked = 0;
    for (const page of pages) {
      // The Guide's own pages (tools/guide/build.mjs keys what they load); none of it is in the game's map.
      if (page.startsWith('public/guide/')) continue;
      const html = read(page);
      if (!needsHook(html)) continue;
      checked += 1;
      const base = /<base href="([^"]+)"/.exec(html)?.[1] || './';
      const scripts = [...html.matchAll(scriptTag)].filter((m) => srcOf(m[1]) || /type="module"/.test(m[1]));
      const resolve = (src) => normalize(join(dirname(page), base, src.split('?')[0]));
      const [first, second] = scripts.map((m) => srcOf(m[1]));
      if (!first || resolve(first) !== normalize('public/js/data-versions.js')) problems.push(`${page}: first script is ${first || '(none)'}, not js/data-versions.js`);
      else if (!/\?v=[0-9a-f]{8}$/.test(first)) problems.push(`${page}: js/data-versions.js has no generated key`);
      if (!second || resolve(second) !== normalize('public/js/data-urls.js')) problems.push(`${page}: second script is ${second || '(none)'}, not js/data-urls.js`);
      else if (!/\?v=[^"]+$/.test(second)) problems.push(`${page}: js/data-urls.js has no key`);
    }
    assert.deepEqual(problems, []);
    assert.ok(checked >= 9, `pages checked: ${checked}`);
    assert.ok(mapPages(root).length >= checked, 'the builder finds every page that loads the map');
  });

  it('nothing in the game loads data where the hook cannot see it', () => {
    const files = git(root, 'ls-files', 'public').split('\n').filter((f) => /\.(m?js|html)$/.test(f) && !f.startsWith('public/vendor/') && !/^public\/(items|changelog)\/[^/]+\//.test(f));
    const BYPASS = /\bXMLHttpRequest\b|\bnew\s+(?:Shared)?Worker\s*\(|\bimportScripts\s*\(|navigator\.serviceWorker|\bnew\s+EventSource\s*\(/;
    // The level builder's validator worker (spec 7.1) fetches only URLs the page keyed with
    // groddleDataUrl and sent to it (editor.js posts them; validate-worker.js fetches urls[path]).
    // #1045: the picture decode worker fetches only the URL js/textures.js keyed and posted (decodeInWorker).
    // public/js/guide-pretend.js intercepts XMLHttpRequest.prototype.open solely to block real network calls in the offline Guide sandbox.
    const KEYED_BY_PAGE = new Set(['public/js/builder/editor.js', 'public/js/builder/validate-worker.js', 'public/js/image-decode-worker.js', 'public/js/guide-pretend.js']);
    assert.match(read('public/js/textures.js'), /const keyed = typeof globalThis\.groddleDataUrl === 'function' \? globalThis\.groddleDataUrl\(url\) : url;\n  const abs = new URL\(keyed,/);
    assert.match(read('public/js/builder/editor.js'), /const keyed = globalThis\.groddleDataUrl/);
    assert.match(read('public/js/builder/validate-worker.js'), /fetch\(urls\[path\] \|\|/);
    const hits = files.filter((f) => !KEYED_BY_PAGE.has(f) && BYPASS.test(read(f))).map((f) => `${f}: ${BYPASS.exec(read(f))[0]}`);
    assert.deepEqual(hits, [], 'a worker, XHR or service worker fetches around js/data-urls.js: key its URLs with groddleDataUrl()');
  });
});

describe('js/data-urls.js', () => {
  const b = browser(mapSource({ 'assets/streets/GA1.json': '1a2b3c4d', 'assets/sprites/x.webp': '99887766' }));

  it('puts a changed file\'s key, and the epoch key on the rest, on fetches', () => {
    assert.equal(b.fetch('assets/streets/GA1.json').url, 'assets/streets/GA1.json?v=1a2b3c4d');
    assert.equal(b.fetch('assets/streets/GB2.json').url, 'assets/streets/GB2.json?v=e0e0e0e0');
    assert.equal(b.fetch('assets/streets/index.json').url, 'assets/streets/index.json?v=e0e0e0e0');
  });

  it('replaces an old hand-made v= key and keeps the other parameters and the hash', () => {
    assert.equal(b.url('assets/content/recipes.json?v=fruit-machine-2&catalog=recipes-full-3'), 'assets/content/recipes.json?v=e0e0e0e0&catalog=recipes-full-3');
    assert.equal(b.url('assets/sprites/x.webp?play=5#a'), 'assets/sprites/x.webp?v=99887766&play=5#a');
  });

  it('resolves against the page base and the game root', () => {
    const page = browser(mapSource({ 'restoration/data.json': 'abcdef01' }), { baseURI: 'https://groddle.test/restoration/' });
    assert.equal(page.url('data.json'), 'data.json?v=abcdef01');
    assert.equal(page.url('../assets/streets/GA1.json'), '../assets/streets/GA1.json?v=e0e0e0e0');
    assert.equal(page.url(new URL('https://groddle.test/restoration/data.json')), 'https://groddle.test/restoration/data.json?v=abcdef01');
    const sub = browser(mapSource({}), { scriptSrc: 'https://host.test/groddle/js/data-versions.js?v=x', baseURI: 'https://host.test/groddle/play/' });
    assert.equal(sub.url('/groddle/assets/a.png'), '/groddle/assets/a.png?v=e0e0e0e0');
    assert.equal(sub.url('/elsewhere/a.png'), '/elsewhere/a.png', 'outside the game root');
  });

  it('leaves modules, pages, API calls, other sites, data: and blob: URLs and writes alone', () => {
    for (const u of ['js/street-loader.js?v=g1', 'play/', 'wp-json/groddle/v1/me', '/wp-admin/admin-ajax.php?action=rest-nonce', 'https://cdn.example/a.json', 'data:image/png;base64,AAAA', 'blob:https://groddle.test/1', 'style.css']) {
      assert.equal(b.url(u), u, u);
    }
    assert.equal(b.fetch('assets/streets/GA1.json', { method: 'POST' }).url, 'assets/streets/GA1.json', 'only GET and HEAD');
    assert.equal(b.fetch('assets/streets/GA1.json', { method: 'HEAD' }).url, 'assets/streets/GA1.json?v=1a2b3c4d');
  });

  it('keys a Request and an <img> src or srcset set from script', () => {
    assert.equal(b.fetch(new Request('https://groddle.test/assets/streets/GA1.json')).url, 'https://groddle.test/assets/streets/GA1.json?v=1a2b3c4d');
    assert.equal(b.img('assets/sprites/x.webp'), 'assets/sprites/x.webp?v=99887766');
    assert.equal(b.img('data:image/png;base64,AAAA'), 'data:image/png;base64,AAAA');
    const img = new b.FakeImage();
    img.srcset = 'assets/sprites/x.webp 1x, assets/sprites/icons/a@3x.png?v=99887766 3x';
    assert.equal(img.srcset, 'assets/sprites/x.webp?v=99887766 1x, assets/sprites/icons/a@3x.png?v=e0e0e0e0 3x', 'a 3x srcset made from its 1x src gets its own key');
    img.setAttribute('src', 'assets/sprites/x.webp');
    assert.equal(img.getAttribute('src'), 'assets/sprites/x.webp?v=99887766');
    const div = new b.FakeElement();
    div.setAttribute('src', 'assets/sprites/x.webp');
    assert.equal(div.getAttribute('src'), 'assets/sprites/x.webp', 'only <img> attributes');
  });

  it('keys <img> tags in HTML given to innerHTML and insertAdjacentHTML, and nothing else in it', () => {
    const div = new b.FakeElement();
    div.innerHTML = `<p data-src="assets/sprites/x.webp">assets/sprites/x.webp</p><img alt="" src="assets/sprites/x.webp"><IMG class="i" srcset='assets/sprites/x.webp 1x' src='assets/streets/GA1.json?v=old&amp;k=1'>`;
    assert.equal(div.innerHTML, `<p data-src="assets/sprites/x.webp">assets/sprites/x.webp</p><img alt="" src="assets/sprites/x.webp?v=99887766"><IMG class="i" srcset='assets/sprites/x.webp?v=99887766 1x' src='assets/streets/GA1.json?v=1a2b3c4d&amp;k=1'>`);
    div.innerHTML = '<b>no images</b>';
    assert.equal(div.innerHTML, '<b>no images</b>');
    div.insertAdjacentHTML('beforeend', '<img src="assets/sprites/x.webp">');
    assert.equal(div.innerHTML, '<b>no images</b><img src="assets/sprites/x.webp?v=99887766">');
  });

  it('keys CSS url() set from script: cssText, setProperty, style attributes and <style> text (2026-10-29)', () => {
    const c = cssBrowser(mapSource({ 'assets/sprites/x.webp': '99887766' }));
    const el = new c.FakeElement();
    el.style.backgroundImage = 'url("assets/sprites/x.webp")';
    assert.equal(el.style.backgroundImage, 'url("assets/sprites/x.webp?v=99887766")', 'a property on the prototype (not Chrome)');
    el.style.background = "#000 url('assets/a.png') no-repeat";
    assert.equal(el.style.background, "#000 url('assets/a.png?v=e0e0e0e0') no-repeat");
    el.style.background = 'linear-gradient(#fff, #000)';
    assert.equal(el.style.background, 'linear-gradient(#fff, #000)', 'no url(): as it was');
    el.style.cssText = 'width:4px;background-image:url(assets/sprites/x.webp?v=old)';
    assert.equal(el.style.cssText, 'width:4px;background-image:url(assets/sprites/x.webp?v=99887766)');
    el.style.setProperty('--word-progress-sheet', 'url("assets/a.png")');
    assert.equal(el.style.props['--word-progress-sheet'], 'url("assets/a.png?v=e0e0e0e0")');
    el.style.setProperty('--x', '4px', 'important');
    assert.deepEqual([el.style.props['--x'], el.style.priority['--x']], ['4px', 'important']);
    el.setAttribute('style', '--hsd-ic:url(assets/a.png)');
    assert.equal(el.getAttribute('style'), '--hsd-ic:url(assets/a.png?v=e0e0e0e0)');
    el.innerHTML = `<span class="mp-tool" style="background-image:url('assets/sprites/x.webp')"></span><span style="background:url(&quot;assets/a.png&quot;)"></span><svg><rect fill="url(#g)"/></svg>`;
    assert.equal(el.innerHTML, `<span class="mp-tool" style="background-image:url('assets/sprites/x.webp?v=99887766')"></span><span style="background:url(&quot;assets/a.png?v=e0e0e0e0&quot;)"></span><svg><rect fill="url(#g)"/></svg>`);
    const style = new c.FakeStyleElement();
    style.textContent = ".board-card { background: #c99e67 url('assets/a.png') center / cover; }";
    assert.equal(style.textContent, ".board-card { background: #c99e67 url('assets/a.png?v=e0e0e0e0') center / cover; }");
    const p = new c.FakeElement();
    p.textContent = 'url("assets/a.png")';
    assert.equal(p.textContent, 'url("assets/a.png")', 'only a <style> element\'s text');
    el.style.backgroundImage = 'url(data:image/png;base64,AAAA), url("https://cdn.example/a.png")';
    assert.equal(el.style.backgroundImage, 'url(data:image/png;base64,AAAA), url("https://cdn.example/a.png")');
  });

  it('every module that sets an image on element.style keys it first (Chrome keeps those properties out of the hook\'s reach)', () => {
    const files = git(root, 'ls-files', 'public').split('\n').filter((f) => /\.m?js$/.test(f) && !f.startsWith('public/vendor/') && f !== 'public/js/data-urls.js');
    const PROP = /\.style\.(?:background|backgroundImage|mask|maskImage|webkitMask|webkitMaskImage|borderImage|borderImageSource|listStyle|listStyleImage|content|cursor)\s*=(?!=)([^;\n]*)|\b(?:backgroundImage|maskImage|borderImageSource|listStyleImage)\s*:\s*([^,\n]*url\([^,\n]*)/g;
    const problems = [];
    for (const f of files) {
      for (const m of read(f).matchAll(PROP)) {
        const value = m[1] ?? m[2];
        if (/url\(/.test(value) && !/keyedArt\(|groddleDataUrl\(/.test(value)) problems.push(`${f}: ${m[0].trim()}`);
      }
    }
    assert.deepEqual(problems, [], 'pass the URL through groddleDataUrl (or the module\'s keyedArt) before element.style takes it');
    for (const f of ['public/js/familiar.js', 'public/js/game-splash.js', 'public/js/machine-art.js', 'public/js/features/hi-signs-feature.js']) {
      assert.match(read(f), /const keyedArt = \(url\) => \(typeof globalThis\.groddleDataUrl === 'function' \? globalThis\.groddleDataUrl\(url\) : url\);/, f);
    }
  });

  it('does nothing without a map (Node, tests, a page without js/data-versions.js)', () => {
    const g = { URL, document: { baseURI: 'https://groddle.test/play/' }, fetch: (u) => u };
    g.globalThis = g;
    vm.runInContext(HOOK, vm.createContext(g));
    assert.equal(g.groddleDataUrl('assets/streets/GA1.json'), 'assets/streets/GA1.json');
    assert.equal(g.fetch('assets/streets/GA1.json'), 'assets/streets/GA1.json');
  });

  it('the hook and the builder version the same extensions', () => {
    const hookExt = /var EXT = (\/.*\/i);/.exec(HOOK)[1];
    assert.equal(hookExt, String(EXT));
  });
});

describe('a changed file changes its URL (a scratch repository)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'groddle-data-versions-'));
  const put = (rel, text) => { mkdirSync(dirname(join(dir, rel)), { recursive: true }); writeFileSync(join(dir, rel), text); };
  const urlOf = (map, path) => browser(map.source, { baseURI: 'https://groddle.test/' }).url(path);
  after(() => rmSync(dir, { recursive: true, force: true }));
  {
    git(dir, 'init', '-q');
    put('public/assets/streets/GA1.json', '{"ladders":[{"tiling":"old"}]}');
    put('public/assets/streets/GB2.json', '{"ladders":[]}');
    put('public/assets/decos/tree.webp', 'webp-1');
    put('public/restoration/data.json', '{"n":1}');
    put('public/js/thing.js', 'export {};');
    git(dir, 'add', '-A');
    git(dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-q', '-m', 'epoch');
    const epoch = git(dir, 'rev-parse', 'HEAD').trim();
    const before = buildDataVersions({ root: dir, epoch });
    const firstUrl = urlOf(before, 'assets/streets/GA1.json');

    it('at the epoch every file has the epoch key', () => {
      assert.deepEqual(before.files, {});
      assert.equal(firstUrl, `assets/streets/GA1.json?v=${epoch.slice(0, 8)}`);
    });

    it('a rewritten street, a re-rendered image and a new file get their own keys; the rest keep theirs', () => {
      put('public/assets/streets/GA1.json', '{"ladders":[{"tiling":"new"}]}');
      put('public/assets/decos/tree.webp', 'webp-2');
      put('public/assets/decos/new.webp', 'webp-new');
      put('public/js/thing.js', 'export const x = 1;');
      put('public/restoration/data.json', '{"n":2}');
      const after = buildDataVersions({ root: dir, epoch });
      assert.deepEqual(Object.keys(after.files), ['assets/decos/new.webp', 'assets/decos/tree.webp', 'assets/streets/GA1.json']);
      assert.equal(after.files['assets/streets/GA1.json'], shortHash(Buffer.from('{"ladders":[{"tiling":"new"}]}')));
      assert.notEqual(urlOf(after, 'assets/streets/GA1.json'), firstUrl);
      assert.equal(urlOf(after, 'assets/streets/GB2.json'), `assets/streets/GB2.json?v=${epoch.slice(0, 8)}`);
      assert.notEqual(after.source, before.source);
      assert.notEqual(after.key, before.key, 'the pages load the new map under a new key');
      assert.equal(urlOf(after, 'restoration/data.json'), `restoration/data.json?v=${epoch.slice(0, 8)}`, 'built at deploy: not in the committed map');
      const deploy = buildDataVersions({ root: dir, epoch, built: true });
      assert.equal(deploy.files['restoration/data.json'], shortHash(Buffer.from('{"n":2}')), '--built keys it');
    });

    it('a second change gets a second key, and going back gives the old URL back', () => {
      put('public/assets/streets/GA1.json', '{"ladders":[{"tiling":"newer"}]}');
      const again = buildDataVersions({ root: dir, epoch });
      assert.equal(again.files['assets/streets/GA1.json'], shortHash(Buffer.from('{"ladders":[{"tiling":"newer"}]}')));
      put('public/assets/streets/GA1.json', '{"ladders":[{"tiling":"old"}]}');
      assert.equal(urlOf(buildDataVersions({ root: dir, epoch }), 'assets/streets/GA1.json'), firstUrl);
    });

    it('the map rows read back, and an epoch the clone lacks is named', () => {
      const map = buildDataVersions({ root: dir, epoch });
      assert.deepEqual(parseFiles(map.source), map.files);
      assert.throws(() => buildDataVersions({ root: dir, epoch: '0123456789abcdef0123456789abcdef01234567' }), /not in this clone/);
    });

    it('a page\'s <img> and a style sheet\'s url() follow a re-rendered image to its new key', () => {
      put('public/play/index.html', '<base href="../" />\n<img src="assets/decos/tree.webp" alt="" />\n');
      put('public/style.css', '.t { background: url("assets/decos/tree.webp"); }\n');
      const map = buildDataVersions({ root: dir, epoch });
      const stale = Object.fromEntries(staleAssetFiles(dir, map).map((f) => [f.file, f.text]));
      const key = shortHash(Buffer.from('webp-2'));
      assert.equal(stale['public/play/index.html'], `<base href="../" />\n<img src="assets/decos/tree.webp?v=${key}" alt="" />\n`);
      assert.equal(stale['public/style.css'], `.t { background: url("assets/decos/tree.webp?v=${key}"); }\n`);
      put('public/play/index.html', stale['public/play/index.html']);
      put('public/style.css', stale['public/style.css']);
      assert.deepEqual(staleAssetFiles(dir, map), [], 'current once written');
      put('public/assets/decos/tree.webp', 'webp-3');
      const next = buildDataVersions({ root: dir, epoch });
      assert.deepEqual(staleAssetFiles(dir, next).map((f) => f.file).sort(), ['public/play/index.html', 'public/style.css'], 'stale again after the image changes');
    });

    it('the pages that load the map get its key', () => {
      put('public/play/index.html', '<base href="../" />\n<script src="js/data-versions.js?v=00000000"></script>\n');
      const map = buildDataVersions({ root: dir, epoch });
      const stale = stalePages(dir, map.key);
      assert.deepEqual(stale.map((p) => p.file), ['public/play/index.html']);
      assert.match(stale[0].text, new RegExp(`data-versions\\.js\\?v=${map.key}`));
    });
  }
});
