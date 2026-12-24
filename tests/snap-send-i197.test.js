/**
 * I197: Send to… on one of your Snaps in the viewer (js/snap-send.js, features/snaps-feature.js): an IM that
 * holds the link to its page, which every IM already draws as the picture's card.
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { SNAP_SEND_TEXT as T, sendRows, sendSnapLink } from '../public/js/snap-send.js?v=58275deb';
import { SNAP_COPY, viewerActions } from '../public/js/snaps.js?v=6b6ed85c';
import { snapEmbedSegments } from '../public/js/snap-links.js?v=413ce5e8';
import { snapsFeature } from '../public/js/features/snaps-feature.js?fresh=i197';

const ME = 910;

/** The realtime client as a panel needs it: what it sent, and the server's messages by hand. */
function fakeClient(over = {}) {
  const on = new Map();
  const c = {
    state: 'online',
    me: { id: ME },
    sent: [],
    send(t, body) { c.sent.push({ t, ...body }); return true; },
    on(type, fn) { if (!on.has(type)) on.set(type, new Set()); on.get(type).add(fn); return () => on.get(type).delete(fn); },
    say(type, msg) { for (const fn of [...(on.get(type) || [])]) fn(msg); },
    listeners: () => [...on.values()].reduce((n, s) => n + s.size, 0),
    ...over,
  };
  return c;
}

describe('sending the link and reading the answer', () => {
  const link = 'https://groddle.localhost/players/zz-ada/snaps/3/';
  it('is one ordinary IM, and is sent once the server gives that line back', async () => {
    const c = fakeClient();
    let out = null;
    const p = sendSnapLink(c, { to: 5, name: 'Zz Bea', link }).then((r) => { out = r; });
    assert.deepEqual(c.sent, [{ t: 'im_send', to: 5, text: link }]);
    c.say('msg:im', { with: { id: 5 }, line: { id: 1, from: 5, text: link } });
    c.say('msg:im', { with: { id: 6 }, line: { id: 1, from: ME, text: link } });
    c.say('msg:im', { with: { id: 5 }, line: { id: 2, from: ME, text: 'hello' } });
    await null;
    assert.equal(out, null, 'their line, another player\'s conversation and another line are not the answer');
    c.say('msg:im', { with: { id: 5 }, line: { id: 3, from: ME, text: link } });
    await p;
    assert.deepEqual(out, { ok: true });
    assert.equal(c.listeners(), 0, 'nothing listens after it');
  });

  it('says why the server refused', async () => {
    const c = fakeClient();
    const p = sendSnapLink(c, { to: 5, name: 'Zz Bea', link });
    c.say('msg:im_no', { with: 6, reason: 'full' });
    c.say('msg:im_no', { with: 5, reason: 'ignoring you' });
    assert.deepEqual(await p, { ok: false, message: 'Zz Bea is ignoring you.' });
    const q = sendSnapLink(c, { to: 5, name: 'Zz Bea', link });
    c.say('msg:im_no', { with: 5, reason: 'offline' });
    assert.match((await q).message, /Zz Bea is offline\. You can send them Mail/);
  });

  it('offline or with no answer, it never says it went', async () => {
    assert.equal((await sendSnapLink(fakeClient({ state: 'offline' }), { to: 5, link })).message, T.notSent);
    assert.equal((await sendSnapLink(fakeClient({ send: () => false }), { to: 5, link })).message, T.notSent);
    assert.equal((await sendSnapLink(fakeClient(), { to: 5, link: '' })).ok, false);
    const c = fakeClient();
    assert.equal((await sendSnapLink(c, { to: 5, link, waitMs: 1 })).message, T.noAnswer);
    assert.equal(c.listeners(), 0);
  });

  it('the line is one an IM draws as the picture\'s card', () => {
    const seg = snapEmbedSegments(link, { hosts: ['groddle.localhost'] });
    assert.ok(JSON.stringify(seg).includes('zz-ada'), JSON.stringify(seg));
  });

  it('buddies as the Buddies tab lists them, by name', () => {
    const rows = [{ id: 5, name: 'Zz Bea', online: true, where: 'Online: Hechey Track', face: '/players/5/tile' }, { id: 6, name: 'Zz Cy', online: false, where: 'Offline' }];
    assert.deepEqual(sendRows(rows).map((r) => [r.id, r.where]), [[5, 'Online: Hechey Track'], [6, T.offline]]);
    assert.deepEqual(sendRows(rows, ' cy').map((r) => r.id), [6]);
    assert.deepEqual(sendRows(null), []);
  });

  it('Send is there only with IMs on, and never on a Snap moderators hid', () => {
    const snap = { id: 1, public: false, download: '/players/9/snaps/1/download' };
    assert.ok(!viewerActions(snap).includes('send'));
    assert.equal(viewerActions(snap, { send: true })[0], 'send');
    assert.ok(!viewerActions({ ...snap, hidden: true }, { send: true }).includes('send'));
  });

  it('the words: no dashes, and the private question says where a public Snap shows', () => {
    const words = Object.values(T).map((w) => (typeof w === 'function' ? w('Zz Bea') : w));
    for (const w of words) assert.doesNotMatch(w, /[\u2013\u2014]/);
    assert.match(T.privateBody, /website's Snaps page/);
    assert.equal(T.makePublic, SNAP_COPY.makePublic);
  });
});

/* ------------------------------------------------------------------ */
/* In the viewer, on a fake page                                        */
/* ------------------------------------------------------------------ */

class FakeEl {
  constructor(tag) {
    Object.assign(this, { tag, tagName: tag.toUpperCase(), attrs: {}, children: [], listeners: {}, parent: null, hidden: false, textContent: '', value: '', src: '', alt: '' });
    if (tag === 'button' || tag === 'input') this.disabled = false;
    const cls = new Set();
    this.classList = { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c), toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) };
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
    if (k === 'hidden') this.hidden = true;
    if (k === 'id') this.id = String(v);
  }
  get isConnected() { let n = this; while (n.parent) n = n.parent; return n.tag === 'body'; }
  append(...kids) { for (const k of kids) { if (k && typeof k === 'object') { k.parent = this; this.children.push(k); } } }
  replaceChildren(...kids) { this.children = []; this.append(...kids); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); this.parent = null; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  fire(type, e = {}) { return Promise.all((this.listeners[type] || []).map((fn) => fn({ target: this, stopPropagation() {}, preventDefault() {}, ...e }))); }
  click() { return this.disabled ? null : this.fire('click'); }
  focus() { globalThis.document.activeElement = this; }
  all() { return this.children.flatMap((c) => [c, ...c.all()]); }
  querySelector(sel) {
    return this.all().find((n) => {
      if (!sel.startsWith('[')) return sel.startsWith('#') ? n.id === sel.slice(1) : sel.startsWith('.') ? String(n.attrs.class || '').split(' ').includes(sel.slice(1)) : n.tag === sel;
      const [k, v] = sel.slice(1, -1).split('=');
      return Object.hasOwn(n.attrs, k) && (v === undefined || n.attrs[k] === v.replace(/^"|"$/g, ''));
    }) || null;
  }
}
const flush = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r)); };

describe('the panel in the viewer', () => {
  let body;
  let client;
  let calls;
  let album;
  let engine;
  const row = (id, pub) => ({ id, url: `/players/${ME}/snaps/${id}/picture`, small: `/players/${ME}/snaps/${id}/small`, download: `/players/${ME}/snaps/${id}/download`, street: '', caption: `Snap ${id}`, width: 960, height: 600, at: '2026-11-24T13:37:28Z', public: pub, page: pub ? `/players/zz-ada/snaps/${id}/` : null });
  beforeEach(async () => {
    body = new FakeEl('body');
    const head = new FakeEl('head');
    const more = new FakeEl('div');
    more.id = 'more-list';
    body.append(more);
    calls = [];
    client = fakeClient();
    album = [row(3, true), row(2, false)];
    globalThis.document = { baseURI: 'https://groddle.localhost/', body, head, activeElement: null, createElement: (t) => new FakeEl(t), createTextNode: (t) => Object.assign(new FakeEl('#text'), { textContent: t }), getElementById: (id) => [...body.all(), ...head.all()].find((n) => n.id === id) || null };
    globalThis.requestAnimationFrame = (fn) => fn();
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.groddleBuddies = { drawerView: () => ({ rows: [{ id: 5, name: 'Zz Bea', online: true, where: 'Online', face: '/players/5/tile' }] }) };
    globalThis.fetch = async (url, init = {}) => {
      const u = new URL(url);
      const path = u.pathname.replace(/^\/wp-json\/groddle\/v1\//, '');
      const sent = init.body ? JSON.parse(init.body) : undefined;
      calls.push({ path, body: sent });
      let out = { snaps: album, max: 60 };
      const m = path.match(/^snaps\/(\d+)\/public$/);
      if (m) {
        album = album.map((x) => (x.id === Number(m[1]) ? row(x.id, sent.public) : x));
        out = { snaps: album, max: 60 };
      }
      if (path === 'chat/people/find') out = { player: u.searchParams.get('name') === 'Zz Dee' ? { id: 7, name: 'Zz Dee' } : null };
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => out, text: async () => '' };
    };
    engine = { mode: 'multiplayer', started: true, inv: {}, pc: { imaginationUpgrades: [] }, setData() {}, toast() {}, playSound() {}, query: (name) => (name === 'imReady' ? true : name === 'realtimeClient' ? client : null) };
    snapsFeature.init(engine);
    await globalThis.groddleSnaps.album();
  });
  afterEach(() => { for (const k of ['document', 'requestAnimationFrame', 'GRODDLE_MP_BOOT', 'fetch', 'groddleSnaps', 'groddleBuddies']) delete globalThis[k]; });

  const viewer = () => body.querySelector('[data-snap-viewer]');
  const panel = () => body.querySelector('[data-snap-send]');
  const act = (a) => viewer().querySelector(`[data-snap-action="${a}"]`);

  it('a public Snap goes to a buddy, and the button says Sent', async () => {
    globalThis.groddleSnaps.openViewer(0);
    act('send').click();
    assert.ok(panel());
    assert.equal(act('send').attrs['aria-expanded'], 'true');
    const b = panel().querySelector('[data-snap-send-button="5"]');
    b.click();
    b.click();
    await flush();
    assert.deepEqual(client.sent, [{ t: 'im_send', to: 5, text: 'https://groddle.localhost/players/zz-ada/snaps/3/' }], 'pressed twice, sent once');
    client.say('msg:im', { with: { id: 5 }, line: { id: 3, from: ME, text: client.sent[0].text } });
    await flush();
    assert.equal(b.textContent, T.sent);
    assert.equal(panel().querySelector('[data-snap-send-said]').textContent, 'Sent to Zz Bea.');
    b.click();
    assert.equal(client.sent.length, 1);
  });

  it('anyone else is found by their whole name', async () => {
    globalThis.groddleSnaps.openViewer(0);
    act('send').click();
    const input = panel().querySelector('[data-snap-send-find]');
    input.value = 'Zz Nobody';
    await panel().querySelector('form').fire('submit');
    assert.equal(panel().querySelector('[data-snap-send-said]').textContent, 'No player named "Zz Nobody" was found.');
    input.value = 'Zz Dee';
    await panel().querySelector('form').fire('submit');
    panel().querySelector('[data-snap-send-button="7"]').click();
    assert.equal(client.sent[0].to, 7);
  });

  it('a private Snap asks first: Cancel changes nothing; Make public says so to the site and then lists who', async () => {
    globalThis.groddleSnaps.openViewer(1);
    act('send').click();
    assert.equal(panel().querySelector('[data-snap-send-button="5"]'), null, 'nobody to send to yet');
    panel().querySelector('[data-snap-send-cancel]').click();
    assert.equal(panel(), null);
    assert.equal(calls.filter((c) => c.path.endsWith('/public')).length, 0);
    act('send').click();
    await panel().querySelector('[data-snap-send-public]').click();
    await flush();
    assert.equal(calls.at(-1).body.public, true);
    panel().querySelector('[data-snap-send-button="5"]').click();
    assert.equal(client.sent[0].text, 'https://groddle.localhost/players/zz-ada/snaps/2/');
  });

  it('Escape closes the panel, then the viewer; another Snap closes it too', () => {
    globalThis.groddleSnaps.openViewer(0);
    act('send').click();
    viewer().fire('keydown', { key: 'ArrowRight' });
    assert.equal(panel(), null);
    act('send').click();
    viewer().fire('keydown', { key: 'Escape' });
    assert.equal(panel(), null);
    assert.ok(viewer());
    viewer().fire('keydown', { key: 'Escape' });
    assert.equal(viewer(), null);
  });

  it('no Send without IMs', () => {
    engine.query = () => null;
    globalThis.groddleSnaps.openViewer(0);
    assert.equal(act('send'), null);
  });
});
