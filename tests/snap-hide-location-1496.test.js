/**
 * #1496 (Austin's Decision #5): Snap option "Hide location" showing "Somewhere in Ur".
 *
 * Covers:
 * - Pure helpers in js/snaps.js, js/snap-darkroom.js, js/snap-frame.js, js/snap-links.js, js/ui/chat-snap-viewer.js
 * - Zero em-dashes / en-dashes in player-facing copy
 * - Camera Mode Snap save dialog ("Hide location" checkbox wiring) + album + viewer + Darkroom toggle
 * - End-to-end site routes in groddle-afternoon-site (Snaps, PlayerPages, SnapCards, SnapModeration) on a
 *   throwaway MariaDB database: REST JSON, Snap page HTML, OG tags, profile gallery, download filename,
 *   SnapCards chat preview, Camera random exclusion, Snap Frame, report ticket privacy, and Darkroom toggle.
 *
 * Run: node --test tests/snap-hide-location-1496.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import {
  HIDDEN_LOCATION,
  SNAP_COPY,
  snapLocationLabel,
} from '../public/js/snaps.js?v=ef73cea3';
import { darkroomChange } from '../public/js/snap-darkroom.js?v=bc208165';
import { snapFrameChoices } from '../public/js/snap-frame.js?v=6b274150';
import { fillSnapCard, snapCardElement } from '../public/js/snap-links.js?v=c4348ddc';
import { chatSnapMeta } from '../public/js/ui/chat-snap-viewer.js?v=9fd7df49';
import { snapsFeature } from '../public/js/features/snaps-feature.js?fresh=hide1496';
import { GAME_DIR, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const site = (f) => readFileSync(join(SITE_DIR, f), 'utf8');
const HAS_SITE = existsSync(join(SITE_DIR, 'src/Snaps.php'));

/* ------------------------------------------------------------------ */
/* Pure helpers & copy checks                                           */
/* ------------------------------------------------------------------ */

describe('#1496 Hide location pure helpers and copy', () => {
  it('uses "Somewhere in Ur" and has zero em/en-dashes in player-facing copy', () => {
    assert.equal(HIDDEN_LOCATION, 'Somewhere in Ur');
    assert.equal(SNAP_COPY.hiddenLocation, 'Somewhere in Ur');
    assert.equal(SNAP_COPY.hideLocation, 'Hide location');
    assert.match(SNAP_COPY.hideLocationHelp, /Somewhere in Ur/);
    for (const text of [SNAP_COPY.hiddenLocation, SNAP_COPY.hideLocation, SNAP_COPY.hideLocationHelp]) {
      assert.doesNotMatch(text, /[—–]/, `No em/en-dash allowed in: ${text}`);
    }
  });

  it('snapLocationLabel masks street/hub/place to "Somewhere in Ur" when hideLocation is truthy', () => {
    const meta = { label: 'Hechey Track', hubName: 'Groddle Forest' };
    assert.equal(snapLocationLabel({ street: 'LLI32G3NUTD100I', hideLocation: true }, meta), 'Somewhere in Ur');
    assert.equal(snapLocationLabel({ street: 'LLI32G3NUTD100I', hide_location: true }, meta), 'Somewhere in Ur');
    assert.equal(snapLocationLabel({ street: 'LLI32G3NUTD100I', hide_location: 1 }, meta), 'Somewhere in Ur');
    assert.equal(snapLocationLabel({ street: '', place: "Flask's birthday party", hideLocation: true }, null), 'Somewhere in Ur');
    assert.equal(snapLocationLabel({ street: 'LLI32G3NUTD100I', hideLocation: false }, meta), 'Hechey Track, Groddle Forest');
    assert.equal(snapLocationLabel({ street: '', place: "Flask's birthday party" }, null), "Flask's birthday party");
  });

  it('darkroomChange detects toggling hideLocation independently of caption or picture', () => {
    assert.equal(darkroomChange({ caption: 'Hi', was: 'Hi', hideLocation: false, wasHideLocation: false }), null);
    assert.deepEqual(darkroomChange({ caption: 'Hi', was: 'Hi', hideLocation: true, wasHideLocation: false }), { hideLocation: true });
    assert.deepEqual(darkroomChange({ caption: 'Hi', was: 'Hi', hideLocation: false, wasHideLocation: true }), { hideLocation: false });
    assert.deepEqual(darkroomChange({ caption: 'New', was: 'Old', hideLocation: true, wasHideLocation: false }), { caption: 'New', hideLocation: true });
  });

  it('snapFrameChoices clears street when hideLocation is set', () => {
    const rows = snapFrameChoices([
      { id: 1, url: '/players/1/snaps/1/picture', small: '/players/1/snaps/1/small', street: 'LLI32G3NUTD100I', public: true, hideLocation: true },
      { id: 2, url: '/players/1/snaps/2/picture', small: '/players/1/snaps/2/small', street: 'LLI32G3NUTD100I', public: true, hideLocation: false },
    ]);
    assert.equal(rows[0].street, '');
    assert.equal(rows[0].hideLocation, true);
    assert.equal(rows[1].street, 'LLI32G3NUTD100I');
    assert.equal(rows[1].hideLocation, false);
  });

  it('chat Snap card and viewer show "Somewhere in Ur" line cleanly', () => {
    const card = {
      caption: 'Mystery spot',
      line: 'Somewhere in Ur · December 18, 2026 · by Zz Ada',
      name: 'Zz Ada',
      small: '/players/960/snaps/1/small',
      picture: '/players/960/snaps/1/picture',
      page: '/players/zz-ada/snaps/1/',
      width: 640,
      height: 360,
      mine: false,
      shown: true,
      hidden: false,
    };
    const fakeDoc = { createElement: (tag) => new FakeEl(tag) };
    const a = snapCardElement(fakeDoc, { key: 'zz-ada/1' }, { href: 'https://groddle.test/players/zz-ada/snaps/1/' });
    fillSnapCard(a, { state: 'ready', card }, { doc: fakeDoc });
    assert.equal(a.attrs.title, 'Somewhere in Ur · December 18, 2026 · by Zz Ada');
    assert.equal(chatSnapMeta(card, 0, 1), 'Somewhere in Ur · December 18, 2026 · by Zz Ada');
  });
});

/* ------------------------------------------------------------------ */
/* Fake DOM UI wiring tests (save dialog, album, viewer, Darkroom)      */
/* ------------------------------------------------------------------ */

class FakeEl {
  constructor(tag) {
    this.tag = tag;
    this.tagName = tag.toUpperCase();
    this.attrs = {};
    this.children = [];
    this.listeners = {};
    this.parent = null;
    this.hidden = false;
    this.textContent = '';
    this.value = '';
    this.checked = false;
    this.src = '';
    this.alt = '';
    this.dataset = {};
    this.style = {};
    if (tag === 'button' || tag === 'input') this.disabled = false;
    const cls = new Set();
    this.classList = {
      add: (c) => cls.add(c),
      remove: (c) => cls.delete(c),
      contains: (c) => cls.has(c),
      toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)),
    };
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
    if (k === 'hidden') this.hidden = true;
    if (k === 'disabled') this.disabled = true;
    if (k === 'id') this.id = String(v);
    if (k === 'href') this.href = String(v);
  }
  getAttribute(k) { return Object.hasOwn(this.attrs, k) ? this.attrs[k] : null; }
  removeAttribute(k) { delete this.attrs[k]; }
  get isConnected() { let n = this; while (n.parent) n = n.parent; return n.tag === 'body'; }
  append(...kids) { for (const k of kids) { if (k && typeof k === 'object') { k.parent = this; this.children.push(k); } } }
  insertBefore(k) { this.append(k); }
  after(k) { this.parent.append(k); }
  replaceChildren(...kids) { this.children = []; this.append(...kids); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); this.parent = null; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  fire(type, e = {}) { for (const fn of this.listeners[type] || []) fn({ target: this, stopPropagation() {}, preventDefault() {}, ...e }); }
  click() { if (!this.disabled) this.fire('click'); }
  focus() { globalThis.document.activeElement = this; }
  querySelector(sel) { return this.all().find((n) => matches(n, sel)) || null; }
  querySelectorAll(sel) { return this.all().filter((n) => matches(n, sel)); }
  all() { return this.children.flatMap((c) => [c, ...c.all()]); }
}

function matches(n, sel) {
  if (sel.startsWith('[')) {
    const [k, v] = sel.slice(1, -1).split('=');
    return Object.hasOwn(n.attrs, k) && (v === undefined || n.attrs[k] === v.replace(/^"|"$/g, ''));
  }
  if (sel.startsWith('.')) return String(n.attrs.class || '').split(' ').includes(sel.slice(1));
  if (sel.startsWith('#')) return n.id === sel.slice(1);
  return n.tag === sel;
}

const TINY_JPEG_B64 = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]).toString('base64');

function fakeCanvas(w = 640, h = 360) {
  const c = new FakeEl('canvas');
  c.width = w;
  c.height = h;
  c.getContext = () => ({
    fillStyle: '',
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'high',
    fillRect() {},
    drawImage() {},
    getImageData: (_x, _y, width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
    putImageData() {},
  });
  c.toDataURL = () => `data:image/jpeg;base64,${TINY_JPEG_B64}`;
  return c;
}

function fakePage(routes = () => null, calls = []) {
  const body = new FakeEl('body');
  const head = new FakeEl('head');
  const gameRoot = new FakeEl('div');
  gameRoot.id = 'game-root';
  const more = new FakeEl('div');
  more.id = 'more-list';
  body.append(gameRoot, more);
  globalThis.document = {
    baseURI: 'https://groddle.localhost/',
    body,
    head,
    activeElement: null,
    createElement: (tag) => (tag === 'canvas' ? fakeCanvas() : new FakeEl(tag)),
    createTextNode: (t) => Object.assign(new FakeEl('#text'), { textContent: t }),
    getElementById: (id) => [body, head, ...body.all(), ...head.all()].find((n) => n.id === id) || null,
  };
  globalThis.Image = class FakeImage {
    set src(v) {
      this._src = v;
      this.naturalWidth = 640;
      this.naturalHeight = 360;
      setTimeout(() => this.onload?.(), 0);
    }
    get src() { return this._src; }
  };
  globalThis.requestAnimationFrame = (fn) => fn();
  globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
  globalThis.fetch = async (url, init = {}) => {
    const method = init.method || 'GET';
    const body2 = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ url, method, body: body2 });
    const path = new URL(url).pathname.replace(/^\/wp-json\/groddle\/v1\//, '');
    const answer = routes(path, method, body2) || { status: 404, body: { code: 'nope', message: 'nope' } };
    return { status: answer.status || 200, ok: (answer.status || 200) < 300, headers: { get: () => null }, json: async () => answer.body, text: async () => '' };
  };
  return {
    body,
    done() {
      for (const k of ['document', 'Image', 'requestAnimationFrame', 'GRODDLE_MP_BOOT', 'fetch', 'groddleSnaps']) delete globalThis[k];
    },
  };
}

function fakeEngine(over = {}) {
  const log = { toasts: [], data: {} };
  const engine = {
    mode: 'multiplayer',
    started: true,
    inv: {},
    pc: { imaginationUpgrades: ['snapshotting'], level: 7 },
    player: { x: 10, y: 20 },
    streetTsid: 'LLI32G3NUTD100I',
    viewWidth: 640,
    renderer: { resolution: 1 },
    snapshotView: () => fakeCanvas(640, 360),
    buffs: new Set(),
    hasBuff(id) { return this.buffs.has(id); },
    toast: (m) => log.toasts.push(m),
    playSound: () => {},
    setData: (k, v) => { log.data[k] = v; },
    query: (name) => (name === 'realtimeClient' ? { state: 'online', street: 'LLI32G3NUTD100I' } : null),
    ...over,
  };
  return { engine, log };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

describe('#1496 Camera Mode save dialog, album, viewer and Darkroom wiring', () => {
  it('shows the Hide location checkbox on save and sends hideLocation: true when checked', async () => {
    const calls = [];
    const savedAlbum = {
      snap: {
        id: 51,
        url: '/players/960/snaps/51/picture',
        small: '/players/960/snaps/51/small',
        download: '/players/960/snaps/51/download',
        street: '',
        x: 0,
        y: 0,
        caption: 'Hush',
        width: 640,
        height: 360,
        at: '2026-12-18T02:00:00Z',
        public: false,
        page: null,
        place: 'Somewhere in Ur',
        hideLocation: true,
        hidden: false,
      },
      snaps: [],
      max: 60,
    };
    savedAlbum.snaps = [savedAlbum.snap];
    const page = fakePage((path, method) => {
      if (path === 'snaps' && method === 'POST') return { status: 201, body: savedAlbum };
      if (path === 'snaps' && method === 'GET') return { status: 200, body: savedAlbum };
      return null;
    }, calls);
    const { engine } = fakeEngine();
    try {
      snapsFeature.init(engine);
      snapsFeature.cameraSnap(engine, {});
      // Flash peak opens the polaroid after 100ms
      await wait(140);
      const dialog = page.body.querySelector('[data-snap-dialog]');
      assert.ok(dialog, 'polaroid dialog opened');
      const checkbox = dialog.querySelector('[data-snap-hide-location]');
      assert.ok(checkbox, 'Hide location checkbox exists in Camera Mode save dialog');
      assert.equal(checkbox.checked, false, 'unchecked by default');
      const labelText = dialog.all().map((n) => n.textContent).join(' ');
      assert.match(labelText, /Hide location/);
      assert.match(labelText, /Somewhere in Ur/);

      const caption = dialog.querySelector('[data-snap-caption]');
      caption.value = 'Hush';
      checkbox.checked = true;
      dialog.querySelector('[data-snap-save]').click();
      await wait(40);

      const post = calls.find((c) => c.method === 'POST' && c.url.endsWith('/snaps'));
      assert.ok(post, 'saveSnap POST sent');
      assert.equal(post.body.hideLocation, true, 'sends hideLocation: true when checked');
      assert.equal(post.body.caption, 'Hush');
    } finally {
      page.done();
    }
  });

  it('omits hideLocation when unchecked and renders "Somewhere in Ur" in album, viewer, and Darkroom', async () => {
    const calls = [];
    let albumState = {
      snaps: [
        {
          id: 77,
          url: '/players/960/snaps/77/picture',
          small: '/players/960/snaps/77/small',
          download: '/players/960/snaps/77/download',
          street: '',
          x: 0,
          y: 0,
          caption: 'Secret snap',
          width: 640,
          height: 360,
          at: '2026-12-18T02:00:00Z',
          public: true,
          page: '/players/zz-ada/snaps/77/',
          place: 'Somewhere in Ur',
          hideLocation: true,
          hidden: false,
          original: '/players/960/snaps/77/picture',
          recipe: { c: null, f: '', a: 1 },
        },
      ],
      max: 60,
    };
    const page = fakePage((path, method, body) => {
      if (path === 'snaps' && method === 'GET') return { status: 200, body: albumState };
      if (path === 'snaps' && method === 'POST') return { status: 201, body: { snap: albumState.snaps[0], ...albumState } };
      if (path === 'snaps/77/edit' && method === 'POST') {
        albumState = {
          ...albumState,
          snaps: [{ ...albumState.snaps[0], hideLocation: Boolean(body.hideLocation) }],
        };
        return { status: 200, body: { snap: albumState.snaps[0], ...albumState } };
      }
      return null;
    }, calls);
    const { engine } = fakeEngine();
    try {
      snapsFeature.init(engine);
      // 1. Save with checkbox unchecked -> hideLocation omitted
      snapsFeature.cameraSnap(engine, {});
      await wait(140);
      const dialog = page.body.querySelector('[data-snap-dialog]');
      dialog.querySelector('[data-snap-save]').click();
      await wait(40);
      const post = calls.find((c) => c.method === 'POST' && c.url.endsWith('/snaps'));
      assert.equal(post.body.hideLocation, undefined, 'unchecked omits hideLocation');

      // 2. Open album -> shows "Somewhere in Ur"
      globalThis.groddleSnaps.openAlbum();
      await wait(30);
      const win = page.body.querySelector('[data-snaps-window]');
      const card = win.querySelector('[data-snap-id="77"]');
      assert.ok(card.all().some((n) => n.tag === 'b' && n.textContent === 'Somewhere in Ur'), 'album card shows Somewhere in Ur');

      // 3. Open viewer -> meta shows "Somewhere in Ur"
      globalThis.groddleSnaps.openViewer(0);
      const viewer = page.body.querySelector('[data-snap-viewer]');
      const meta = viewer.querySelector('[data-snap-viewer-meta]');
      assert.match(meta.textContent, /^Somewhere in Ur · /, 'viewer meta shows Somewhere in Ur');

      // 4. Open Darkroom -> checkbox pre-checked, unchecking saves hideLocation: false
      globalThis.groddleSnaps.openDarkroom(0);
      await wait(30);
      const darkroom = page.body.querySelector('[data-snap-darkroom="77"]');
      const darkCheck = darkroom.querySelector('[data-snap-darkroom-hide-location]');
      assert.ok(darkCheck, 'Darkroom has Hide location checkbox');
      assert.equal(darkCheck.checked, true, 'Darkroom checkbox starts checked for hidden-location Snap');
      darkCheck.checked = false;
      darkroom.querySelector('[data-snap-darkroom-save]').click();
      await wait(40);
      const edit = calls.find((c) => c.method === 'POST' && c.url.endsWith('/snaps/77/edit'));
      assert.ok(edit, 'Darkroom edit POST sent');
      assert.deepEqual(edit.body, { hideLocation: false });
    } finally {
      page.done();
    }
  });
});

describe('#1991 Make public in Edit and on the album card (bandits, Bunny: Edit had Hide location and no Make public)', () => {
  const snap = (id, over = {}) => ({
    id, url: `/players/960/snaps/${id}/picture`, small: `/players/960/snaps/${id}/small`, download: `/players/960/snaps/${id}/download`,
    street: '', x: 0, y: 0, caption: `Snap ${id}`, width: 640, height: 360, at: '2026-12-18T02:00:00Z', public: false, page: null, hidden: false,
    original: `/players/960/snaps/${id}/picture`, recipe: { c: null, f: '', a: 1 }, ...over,
  });
  /** An album the site keeps: the public and edit routes change it. Returns what was sent, in order. */
  async function album(rows, run) {
    let snaps = rows;
    const calls = [];
    const page = fakePage((path, method, body) => {
      const [, id, what] = /^snaps\/(\d+)\/(public|edit)$/.exec(path) || [];
      if (id) {
        const { page: _, public: on, ...rest } = body;
        snaps = snaps.map((x) => (x.id === Number(id) ? { ...x, ...(what === 'public' ? { public: on, snapsPage: on } : rest) } : x));
        return { status: 200, body: { snap: snaps.find((x) => x.id === Number(id)), snaps, max: 60 } };
      }
      return path === 'snaps' ? { status: 200, body: { snaps, max: 60 } } : null;
    }, calls);
    try {
      const { engine } = fakeEngine();
      snapsFeature.init(engine);
      globalThis.groddleSnaps.openAlbum();
      await wait(30);
      const card = (id) => page.body.querySelector('[data-snaps-window]').querySelector(`[data-snap-id="${id}"]`);
      await run({ page, card });
    } finally {
      page.done();
    }
    return calls.filter((c) => c.method === 'POST').map((c) => [c.url.split('/v1/')[1], c.body]);
  }

  it('Edit has a Public box; on saves it public, off makes it private before anything else changes', async () => {
    const edit = async (id, page, on, caption = null) => {
      globalThis.groddleSnaps.openDarkroom(id);
      await wait(30);
      const room = page.body.querySelector('[data-snap-darkroom]');
      const box = room.querySelector('[data-snap-darkroom-public]');
      assert.equal(box.checked, !on);
      box.checked = on;
      if (caption) room.querySelector('[data-snap-darkroom-caption]').value = caption;
      room.querySelector('[data-snap-darkroom-save]').click();
      await wait(40);
      assert.equal(page.body.querySelector('[data-snap-darkroom]'), null, 'saved and closed');
    };
    const sent = await album([snap(1), snap(2, { public: true, page: '/players/zz-ada/snaps/2/' })], async ({ page }) => {
      await edit(0, page, true, 'Hello');
      await edit(1, page, false, 'Mine');
    });
    assert.deepEqual(sent, [
      ['snaps/1/edit', { caption: 'Hello' }], ['snaps/1/public', { public: true, page: true }],
      ['snaps/2/public', { public: false }], ['snaps/2/edit', { caption: 'Mine' }],
    ]);
  });

  it('a private card has Make public, which says where it goes and asks once; a public or hidden one has View', async () => {
    const sent = await album([snap(1), snap(2, { public: true }), snap(3, { hidden: true })], async ({ page, card }) => {
      assert.equal(card(1).querySelector('[data-snap-card-view]'), null);
      assert.equal(card(2).querySelector('[data-snap-card-public]'), null);
      assert.equal(card(3).querySelector('[data-snap-card-public]'), null);
      card(1).querySelector('[data-snap-card-public]').click();
      assert.match(card(1).querySelector('[data-snap-card-ask]').querySelector('p').textContent, /profile.*Snaps page.*Cameras/);
      card(1).querySelector('[data-snap-card-no]').click();
      assert.equal(card(1).querySelector('[data-snap-card-ask]'), null);
      card(1).querySelector('[data-snap-card-public]').click();
      card(1).querySelector('[data-snap-card-yes]').click();
      await wait(30);
      assert.ok(card(1).querySelector('[data-snap-public]'), 'the Public badge');
      card(1).querySelector('[data-snap-card-view]').click();
      assert.ok(page.body.querySelector('[data-snap-viewer]'));
    });
    assert.deepEqual(sent, [['snaps/1/public', { public: true, page: true }]]);
  });
});

/* ------------------------------------------------------------------ */
/* Site repo schema + PHP / MariaDB end-to-end integration tests        */
/* ------------------------------------------------------------------ */

function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const text = readFileSync(cfg, 'utf8');
  const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  const host = def('DB_HOST');
  const user = def('DB_USER');
  return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
}

const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const gdArgs = HAS_PHP && spawnSync(PHP, ['-r', 'exit(function_exists("imagecreatetruecolor") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=gd'] : [];
const skipDb = (!HAS_SITE && 'no site repo')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('#1496 site schema (groddle-afternoon-site)', { skip: !HAS_SITE && 'no site repo' }, () => {
  it('declares hide_location on groddle_snaps with default 0 and bumped minn.json version', () => {
    const manifest = JSON.parse(site('minn.json'));
    assert.ok(manifest.tables.groddle_snaps.includes('hide_location tinyint(1) unsigned NOT NULL DEFAULT 0'));
    const [maj, min, patch] = manifest.version.split('.').map(Number);
    assert.ok(maj > 0 || min > 5 || (min === 5 && patch >= 101), manifest.version);
  });
});

describe('#1496 site Snaps, PlayerPages, SnapCards and SnapModeration on MariaDB', { skip: skipDb }, () => {
  let r;
  before(() => {
    const out = execFileSync(PHP, [
      ...gdArgs,
      join(GAME_DIR, 'tests/fixtures/snaps/snap-hide-location-route.php'),
      engineDir,
      SITE_DIR,
      join(GAME_DIR, 'public'),
      db.host,
      db.user,
      db.pass,
    ], { encoding: 'utf8', timeout: 90000 });
    r = JSON.parse(out);
  });

  it('ran on a throwaway database and dropped it cleanly', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
    assert.ok(r.streetMeta.label.length > 0, 'test street has a real label');
    assert.ok(r.streetMeta.hubName.length > 0, 'test street has a real hubName');
  });

  it('saves hideLocation: true and hide_location: true keeping real DB columns while masking REST JSON', () => {
    assert.equal(r.saveHidden.status, 201);
    assert.equal(Number(r.saveHidden.dbRow.hide_location), 1);
    assert.equal(r.saveHidden.dbRow.street, r.streetMeta.tsid, 'real street preserved in DB for moderation / unhide');
    assert.equal(Number(r.saveHidden.dbRow.x), 123);
    assert.equal(Number(r.saveHidden.dbRow.y), -45);

    const s = r.saveHidden.snap;
    assert.equal(s.hideLocation, true);
    assert.equal(s.street, '', 'REST JSON masks street tsid');
    assert.equal(s.x, 0, 'REST JSON masks x');
    assert.equal(s.y, 0, 'REST JSON masks y');
    assert.equal(s.place, 'Somewhere in Ur');

    assert.equal(r.saveSnake.status, 201);
    assert.equal(r.saveSnake.snap.hideLocation, true);
    assert.equal(r.saveSnake.snap.street, '');
    assert.equal(r.saveSnake.snap.place, 'Somewhere in Ur');

    assert.deepEqual(r.saveBadFlag, { status: 400, code: 'groddle_snap_hide_location' });
  });

  it('masks street, hub, and street TSID to "Somewhere in Ur" on Snap page, OG tags, profile gallery, download, and SnapCards', () => {
    const { label, hubName, tsid } = r.streetMeta;

    // Snap page HTML + OG description
    assert.equal(r.hiddenPage.status, 200);
    assert.ok(r.hiddenPage.html.includes('Somewhere in Ur'), 'snap page shows Somewhere in Ur');
    assert.ok(r.hiddenPage.html.includes('Taken Somewhere in Ur'), 'OG / meta description says Taken Somewhere in Ur');
    assert.equal(r.hiddenPage.html.includes(label), false, `snap page must not leak street "${label}"`);
    assert.equal(r.hiddenPage.html.includes(hubName), false, `snap page must not leak hub "${hubName}"`);
    assert.equal(r.hiddenPage.html.includes(tsid), false, `snap page must not leak tsid "${tsid}"`);

    // Profile snaps tab HTML
    assert.equal(r.hiddenProfileTab.status, 200);
    assert.ok(r.hiddenProfileTab.html.includes('Somewhere in Ur'), 'profile gallery shows Somewhere in Ur');
    assert.equal(r.hiddenProfileTab.html.includes(label), false, 'profile gallery must not leak street');
    assert.equal(r.hiddenProfileTab.html.includes(hubName), false, 'profile gallery must not leak hub');
    assert.equal(r.hiddenProfileTab.html.includes(tsid), false, 'profile gallery must not leak tsid');

    // Download filename
    assert.equal(r.hiddenDownload.status, 200);
    assert.ok(r.hiddenDownload.disposition.includes('Somewhere in Ur'), r.hiddenDownload.disposition);
    assert.equal(r.hiddenDownload.disposition.includes(label), false, 'download filename must not leak street');

    // SnapCards chat preview
    const card = r.hiddenCard.body.cards[`zz-hide-ada/${r.ids.hidden}`];
    assert.ok(card, 'SnapCards returned card');
    assert.ok(card.line.startsWith('Somewhere in Ur · '), card.line);
    assert.equal(card.line.includes(label), false, 'SnapCards must not leak street');
    assert.equal(card.line.includes(hubName), false, 'SnapCards must not leak hub');

    // Snap Frame still returns picture with no location fields
    assert.equal(r.hiddenFramed.status, 200);
    assert.equal(r.hiddenFramed.body.snap.id, r.ids.hidden);
    assert.equal(r.hiddenFramed.body.snap.street, undefined);
  });

  it('excludes hide_location snaps from Camera random travel and protects location in player report tickets while admins keep DB street', () => {
    assert.equal(r.randomOnlyHidden.status, 200);
    assert.equal(r.randomOnlyHidden.body.snap, null, 'Camera random never picks a hide_location snap');

    // Report ticket for reporter does not leak street; admin list keeps real street + hideLocation flag
    assert.equal(r.report.status, 201);
    assert.ok(r.report.ticketBody.includes('Somewhere in Ur'), r.report.ticketBody);
    assert.equal(r.report.ticketBody.includes(r.streetMeta.label), false, 'reporter ticket must not leak street');
    assert.equal(r.report.adminRow.street.tsid, r.streetMeta.tsid, 'admin moderation retains real street tsid');
    assert.equal(r.report.adminRow.hideLocation, true, 'admin moderation flags hideLocation');
  });

  it('preserves normal street/hub behavior when hideLocation is false', () => {
    const { label, hubName, tsid } = r.streetMeta;
    assert.equal(r.saveNormal.status, 201);
    assert.equal(r.saveNormal.snap.hideLocation, false);
    assert.equal(r.saveNormal.snap.street, tsid);

    assert.equal(r.normalPage.status, 200);
    assert.ok(r.normalPage.html.includes(label), 'normal snap page shows street label');
    assert.ok(r.normalPage.html.includes(hubName), 'normal snap page shows hub name');
    assert.ok(r.normalPage.html.includes(`Taken on ${label}`), 'normal OG description uses Taken on <street>');

    const card = r.normalCard.body.cards[`zz-hide-ada/${r.ids.normal}`];
    assert.ok(card.line.includes(label) && card.line.includes(hubName), card.line);

    assert.ok(r.normalDownload.disposition.includes(label), r.normalDownload.disposition);

    assert.equal(r.randomWithNormal.status, 200);
    assert.equal(r.randomWithNormal.body.snap.id, r.ids.normal, 'Camera random picks normal public snap');
  });

  it('allows toggling hideLocation via Darkroom edit route', () => {
    const { label, tsid } = r.streetMeta;
    assert.equal(r.editUnhide.status, 200);
    assert.equal(r.editUnhide.body.snap.hideLocation, false);
    assert.equal(r.editUnhide.body.snap.street, tsid);
    assert.ok(r.cardAfterUnhide.line.includes(label), 'unhidden snap restores real street on SnapCards');

    assert.equal(r.editRehide.status, 200);
    assert.equal(r.editRehide.body.snap.hideLocation, true);
    assert.equal(r.editRehide.body.snap.street, '');
    assert.equal(r.editRehide.body.snap.place, 'Somewhere in Ur');
    assert.ok(r.cardAfterRehide.line.startsWith('Somewhere in Ur · '), 're-hidden snap masks street again');
  });
});
