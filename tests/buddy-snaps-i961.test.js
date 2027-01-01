/**
 * I961 (Austin 2026-12-30, "smaller"): a Buddies tab in the Snaps window with the snaps buddies put on the website's
 * Snaps page. Rules in js/buddy-snaps.js, drawn by features/snaps-feature.js, answered by the site's Snaps::buddies.
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { BUDDY_SNAPS_TEXT as BT, buddySnaps, joinSnaps, sharedDay } from '../public/js/buddy-snaps.js?v=068dbd46';
import { snapsFeature } from '../public/js/features/snaps-feature.js?v=9ff2a6e0';
import { GAME_DIR, SITE_DIR } from '../tools/repos.mjs';
import { dbSkip, engineDir, runFixture } from './php-db.js';

const row = (id, over = {}) => ({ id, url: `/players/2/snaps/${id}/picture`, small: `/players/2/snaps/${id}/small`, street: '', place: '', hideLocation: false, caption: `Snap ${id}`, width: 960, height: 540, owner: { id: 2, name: 'Zz Ada' }, day: '2026-12-30', more: 0, all: '/players/zz-ada/snaps/', ...over });

describe('the rules', () => {
  it('a snap says the day it was shared', () => {
    assert.equal(sharedDay('2026-12-30', '2026-12-30'), 'Today');
    assert.equal(sharedDay('2026-12-29', '2026-12-30'), 'Yesterday');
    assert.equal(sharedDay('2026-12-21', '2026-12-30'), 'December 21');
    assert.equal(sharedDay('2026-12-31', '2027-01-02'), 'December 31, 2026');
    assert.equal(sharedDay('2026-12-29T14:05:00Z', '2026-12-30'), '', 'never a time');
  });
  it('only the site\'s own pictures and addresses, each snap once', () => {
    const out = buddySnaps({ today: '2026-12-30', snaps: [row(1), row(2, { url: 'https://elsewhere.test/x.jpg' }), row(3, { owner: { id: 2, name: '' } }), row(4, { all: 'javascript:1' })] });
    assert.deepEqual(out.map((x) => [x.id, x.when, x.all]), [[1, 'Today', '/players/zz-ada/snaps/'], [4, 'Today', '']]);
    assert.deepEqual(joinSnaps([row(1), row(2)], [row(2), row(3), row(3)]).map((x) => x.id), [1, 2, 3]);
  });
  it('the words have no dashes and no "Glitch"', () => {
    for (const v of Object.values(BT)) assert.doesNotMatch(typeof v === 'function' ? v(2, 'Ada') : v, /[\u2013\u2014]|Glitch/);
  });
});

class FakeEl {
  constructor(tag) {
    Object.assign(this, { tag, attrs: {}, children: [], parent: null, listeners: {}, hidden: false, id: '', textContent: '', src: '', alt: '' });
    if (tag === 'button' || tag === 'input') this.disabled = false;
    this.classList = { add() {}, remove() {}, contains: () => false, toggle() {} };
  }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'hidden') this.hidden = true; if (k === 'disabled') this.disabled = true; if (k === 'id') this.id = String(v); }
  get isConnected() { let n = this; while (n.parent) n = n.parent; return n.tag === 'body'; }
  append(...kids) { for (const k of kids) if (k && typeof k === 'object') { k.parent = this; this.children.push(k); } }
  after() {}
  insertBefore(k) { this.append(k); }
  replaceChildren(...kids) { for (const c of this.children) c.parent = null; this.children = []; this.append(...kids); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); this.parent = null; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  fire(type, e = {}) { for (const fn of this.listeners[type] || []) fn({ target: this, stopPropagation() {}, preventDefault() {}, ...e }); }
  click() { if (!this.disabled) this.fire('click'); }
  focus() { globalThis.document.activeElement = this; }
  all() { return this.children.flatMap((c) => [c, ...c.all()]); }
  querySelector(sel) {
    const [, k, v] = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(sel) || [];
    return this.all().find((n) => (k ? Object.hasOwn(n.attrs, k) && (v === undefined || n.attrs[k] === v) : sel.startsWith('#') ? n.id === sel.slice(1) : n.tag === sel)) || null;
  }
}
const flush = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r)); };

describe('the Buddies tab', () => {
  let body;
  let calls;
  let answers;
  let log;
  const win = () => body.querySelector('[data-snaps-window]');
  const viewer = () => body.querySelector('[data-snap-viewer]');
  const start = async (im = true) => {
    const engine = { mode: 'multiplayer', started: true, inv: {}, pc: { imaginationUpgrades: ['snapshotting'] }, setData() {}, toast: (m) => log.push(['toast', m]), query: (name, ...a) => { if (name === 'imReady') return im; if (name === 'imOpen') log.push([name, a[0], a[1], Boolean(win())]); return null; } };
    snapsFeature.init(engine);
    globalThis.groddleSnaps.openAlbum();
    await flush();
    body.querySelector('[data-snaps-tab="buddies"]').click();
    await flush();
  };
  beforeEach(() => {
    calls = [];
    log = [];
    answers = { 'snaps': { snaps: [], max: 120 }, 'snaps/buddies': { today: '2026-12-30', snaps: [row(9, { more: 2 }), row(8, { hideLocation: true, day: '2026-12-29' })], next: '20816-8' }, 'snaps/buddies?before=20816-8': { today: '2026-12-30', snaps: [row(8), row(7)], next: null } };
    body = new FakeEl('body');
    const head = new FakeEl('head');
    const more = new FakeEl('div');
    more.id = 'more-list';
    body.append(more);
    globalThis.document = { baseURI: 'https://groddle.localhost/', body, head, activeElement: null, createElement: (t) => new FakeEl(t), createTextNode: (t) => Object.assign(new FakeEl('#text'), { textContent: t }), getElementById: (id) => [...body.all(), ...head.all()].find((n) => n.id === id) || null, addEventListener() {}, removeEventListener() {}, querySelector: () => null };
    globalThis.requestAnimationFrame = (fn) => fn();
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.fetch = async (url, init = {}) => {
      const u = new URL(url);
      const path = u.pathname.replace(/^\/wp-json\/groddle\/v1\//, '') + u.search;
      calls.push([init.method || 'GET', path]);
      const a = answers[path];
      return { status: a ? 200 : 404, ok: Boolean(a), headers: { get: () => null }, json: async () => a || { code: 'rest_no_route', message: 'No route was found.' }, text: async () => '' };
    };
  });
  afterEach(() => { for (const k of ['document', 'requestAnimationFrame', 'GRODDLE_MP_BOOT', 'fetch', 'groddleSnaps']) delete globalThis[k]; });

  it('says who shared each snap and the day; older ones come once', async () => {
    await start();
    assert.equal(win().querySelector('[data-snaps-count]').textContent, 'Shared by your buddies');
    const names = () => win().all().filter((n) => n.tag === 'b').map((n) => n.textContent);
    assert.deepEqual(names(), ['Zz Ada · Today', 'Zz Ada · Yesterday']);
    assert.equal(win().querySelector('[data-snap-card-all]').textContent, '2 more from Zz Ada');
    assert.equal(win().all().some((n) => 'data-snap-card-public' in n.attrs || 'data-snap-edit' in n.attrs), false, 'none of your own actions');
    win().querySelector('[data-snaps-older]').click();
    await flush();
    assert.equal(names().length, 3);
    assert.equal(win().querySelector('[data-snaps-older]'), null);
    assert.deepEqual(calls.map((c) => c[1]), ['snaps', 'snaps/buddies', 'snaps/buddies?before=20816-8']);
  });

  it('the viewer has Send an IM and Report, and no Delete, Download or Make private', async () => {
    await start();
    win().querySelector('[data-snap-card-view="8"]').click();
    assert.deepEqual(viewer().querySelector('[data-snap-actions]').children.map((b) => b.attrs['data-snap-action']), ['im', 'report']);
    assert.equal(viewer().querySelector('[data-snap-viewer-meta]').textContent, 'Zz Ada · Somewhere in Ur · Yesterday · 2 of 2');
    assert.equal(viewer().querySelector('[data-snap-viewer-state]').textContent, '');
    assert.equal(viewer().querySelector('[data-snap-edit]').hidden, true);
    viewer().querySelector('[data-snap-action="im"]').click();
    assert.deepEqual(log, [['imOpen', 2, 'Zz Ada', false]], 'the window is gone before the conversation opens');
    assert.equal(viewer(), null);
  });

  it('no IM button without IMs, an empty line with none, and an older site says where they are', async () => {
    await start(false);
    assert.equal(win().querySelector('[data-snap-card-im]'), null);
    for (const [answer, line] of [[{ today: '2026-12-30', snaps: [], next: null }, BT.empty], [undefined, BT.notYet]]) {
      answers['snaps/buddies'] = answer;
      win().querySelector('[data-snaps-tab="yours"]').click();
      await flush();
      win().querySelector('[data-snaps-tab="buddies"]').click();
      await flush();
      assert.ok(win().all().some((n) => n.textContent === line), line);
    }
  });
});

describe('the site (throwaway MariaDB)', { skip: dbSkip }, () => {
  let out;
  it('runs', () => {
    out = runFixture('snaps/buddy-snaps-i961.php', [engineDir, SITE_DIR, `${GAME_DIR}/public`]);
    assert.equal(out.error, undefined);
  });
  it('only what buddies put on the page, that this reader may see', () => {
    assert.deepEqual(out.bea.body.snaps.map((x) => x.id), [out.ids.nowhere, out.ids.plain]);
    assert.deepEqual(out.dee.body.snaps, []);
  });
  it('a day and never a time, a spot or a hidden street', () => {
    const [nowhere, plain] = out.bea.body.snaps;
    assert.equal(plain.day, out.day);
    assert.deepEqual([nowhere.street, nowhere.place], ['', 'Somewhere in Ur']);
    assert.doesNotMatch(out.bea.text, /\d\d:\d\d|"x"|"y"|"at"|LLI32G3NUTD100I.*LLI32G3NUTD100I/);
  });
  it('pages by a day and a snap, and goes on when that snap was taken off', () => {
    assert.deepEqual([out.paged.first, out.paged.second, out.paged.both, out.paged.last], [24, 8, 32, null]);
    assert.match(out.paged.next, /^\d{5}-\d+$/);
    assert.equal(out.gone, 8);
    assert.equal(out.junk, 24);
  });
});
