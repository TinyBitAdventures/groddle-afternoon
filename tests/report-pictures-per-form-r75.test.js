/**
 * R75 (#1076 msg 2219): pictures added in Write to us rode on the next reply to another report. The
 * desktop Reports window kept one waiting list for every composer, and Back, the window's close and
 * opening a thread all left it. Now each form has its own pictures (the new report's and each
 * thread's reply box), let go when that form sends or the player goes Back from it; a refusal keeps
 * them and says where they wait; a picture held with no form open (Shift+R in the game) joins the
 * next form shown. Fake DOM, no browser.
 * Run: node --test tests/report-pictures-per-form-r75.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PICTURE_TEXT as P } from '../public/js/report-pictures.js?v=7bb96752';
import { PICTURE_WAIT_TEXT as W, mountReportsSheet } from '../public/js/ui/reports-sheet.js?v=73a3084c';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const pic = (n) => ({ url: `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, n]).toString('base64')}`, width: 762, height: 520 });

class Node {
  constructor(tag, doc) { Object.assign(this, { tagName: String(tag).toUpperCase(), ownerDocument: doc, children: [], attrs: {}, listeners: {}, dataset: {}, hidden: false, disabled: false, value: '', className: '', _text: '', style: {} }); const self = this; this.classList = { toggle() {}, contains: (c) => self.className.split(' ').includes(c) }; }
  setAttribute(k, v) { if (k === 'hidden') { this.hidden = true; return; } if (k === 'class') { this.className = String(v); return; } if (k === 'id') this.id = String(v); if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = String(v); this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  removeAttribute(k) { delete this.attrs[k]; }
  append(...ns) { for (const n of ns) { if (typeof n !== 'string') { n.parentNode = this; this.children.push(n); } } }
  replaceChildren(...ns) { this.children = []; this.append(...ns); }
  get lastElementChild() { return this.children.at(-1) || null; }
  set textContent(t) { this.children = []; this._text = String(t); }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
  addEventListener(k, fn) { (this.listeners[k] ||= []).push(fn); }
  dispatch(k, ev = {}) { for (const fn of this.listeners[k] || []) fn({ target: this, button: 0, preventDefault() {}, stopPropagation() {}, ...ev }); }
  click() { if (!this.disabled) this.dispatch('click'); }
  focus() { this.ownerDocument.activeElement = this; }
  all() { return [this, ...this.children.flatMap((c) => c.all())]; }
  querySelector() { return null; }
}
function fakeDoc() {
  const doc = { activeElement: null };
  doc.createElement = (t) => new Node(t, doc);
  doc.createTextNode = (t) => Object.assign(new Node('#text', doc), { _text: String(t) });
  return doc;
}
const byData = (r, k, ok = () => true) => r.all().find((n) => k in n.dataset && ok(n));
const ticket = { id: 3, subject: 'Pigs float', status: 'open', lastAuthor: 'player', lastMessageAt: '2026-11-15T10:00:00Z', unread: false };

/** A sheet over a fake site: every reply and new report recorded, the reply refused once when `refuse` is set. */
function mount({ takePicture = null, refuse = false } = {}) {
  const doc = fakeDoc();
  const host = new Node('div', doc);
  const calls = { reply: [], create: [] };
  let messages = [{ id: 8, author: 'player', body: 'Pigs float', at: '2026-11-15T10:00:00Z', edited: null, picture: null }];
  let refusing = refuse;
  const api = {
    list: async () => ({ tickets: [ticket] }),
    unread: async () => ({ unread: 0 }),
    thread: async (id) => ({ ticket: { ...ticket, id }, messages, picture: null, editable: false }),
    reply: async (id, message, picture = null) => {
      calls.reply.push({ id, message, picture });
      if (picture && refusing) {
        refusing = false;
        throw Object.assign(new Error('slow'), { status: 429, code: 'groddle_report_picture_slow', data: { message: 'slow' } });
      }
      const n = 8 + messages.length;
      messages = [...messages, { id: n, author: 'player', body: message, at: '2026-11-15T10:05:00Z', edited: null, picture: picture ? { url: `/report-pictures/3/${n}`, width: 640, height: 360 } : null }];
      return { ticket: { ...ticket, id }, messages, editable: false };
    },
    create: async (message, context, picture = null) => { calls.create.push({ message, picture }); return { status: 'sent', id: 4, ticket: { ...ticket, id: 4 } }; },
    close: async () => ({ ticket, messages }),
  };
  const states = [];
  const toasts = [];
  const sheet = mountReportsSheet({ doc, host, api, capture: () => null, takePicture, onState: (s) => states.push(s), toast: (t) => toasts.push(t), now: () => Date.parse('2026-11-15T10:10:00Z') });
  return { doc, host, api, calls, sheet, states, toasts };
}

describe('R75: each form has its own pictures', () => {
  it('four maps added in Write to us, then Back and a reply on another report: the reply carries none', async () => {
    const { host, sheet, calls } = mount({ takePicture: () => {} });
    sheet.open('new');
    await wait(20);
    for (let i = 1; i <= 4; i++) sheet.hold(pic(i));
    assert.equal(sheet.pictures.length, 4, 'four maps waiting in the new report');
    byData(host, 'reportsBack').click();
    assert.equal(sheet.view, 'list');
    await sheet.openTicket(3);
    byData(host, 'reportsReplyText').value = 'fantastic.';
    byData(host, 'reportsSendReply').click();
    await wait(30);
    assert.equal(calls.reply.length, 1);
    assert.equal(calls.reply[0].picture, null, `the reply carried ${Array.isArray(calls.reply[0].picture) ? calls.reply[0].picture.length : 1} picture(s) meant for the new report`);
  });
  it('closing the window does not empty them either (they wait across close and reopen)', async () => {
    const { sheet } = mount({ takePicture: () => {} });
    sheet.open('new');
    await wait(20);
    for (let i = 1; i <= 4; i++) sheet.hold(pic(i));
    sheet.close();
    await sheet.openTicket(3);
    assert.equal(sheet.pictures.length, 0, `still ${sheet.pictures.length} waiting under the reply box`);
  });

  it('a thread\'s pictures stay with its own reply box: another report\'s reply carries none, and they are back on return', async () => {
    const { host, sheet, calls } = mount({ takePicture: () => {} });
    await sheet.openTicket(3);
    sheet.hold(pic(1));
    sheet.hold(pic(2));
    await sheet.openTicket(4);
    assert.equal(sheet.pictures.length, 0, 'report 4\'s box is empty');
    byData(host, 'reportsReplyText').value = 'On four.';
    byData(host, 'reportsSendReply').click();
    await wait(30);
    assert.deepEqual(calls.reply.map((c) => [c.id, c.picture]), [[4, null]]);
    await sheet.openTicket(3);
    assert.equal(sheet.pictures.length, 2, 'report 3\'s two are still under its box');
  });

  it('Back from a thread lets its pictures go', async () => {
    const { host, sheet } = mount({ takePicture: () => {} });
    await sheet.openTicket(3);
    sheet.hold(pic(1));
    byData(host, 'reportsBack').click();
    await sheet.openTicket(3);
    assert.equal(sheet.pictures.length, 0);
  });

  it('closing the window keeps a form\'s pictures with it: Write to us shows them again', async () => {
    const { sheet } = mount({ takePicture: () => {} });
    sheet.open('new');
    await wait(20);
    sheet.hold(pic(1));
    sheet.close();
    sheet.open('new');
    await wait(20);
    assert.equal(sheet.pictures.length, 1);
  });

  it('a refused reply keeps its pictures and says so in the toast', async () => {
    const { host, sheet, calls, toasts } = mount({ takePicture: () => {}, refuse: true });
    await sheet.openTicket(3);
    sheet.hold(pic(1));
    sheet.hold(pic(2));
    byData(host, 'reportsReplyText').value = 'Again';
    byData(host, 'reportsSendReply').click();
    await wait(30);
    assert.equal(calls.reply.length, 2, 'the words went again without them');
    assert.equal(sheet.pictures.length, 2);
    assert.equal(toasts.at(-1), `${P.replyWithout} ${W.waitingReply(2)}`);
  });

  it('a picture held with no form open (Shift+R in the game) goes with the next form shown, once', async () => {
    const { host, sheet, calls } = mount({ takePicture: () => {} });
    assert.equal(sheet.hold(pic(1)), true);
    assert.equal(sheet.pictures.length, 1, 'waiting loose');
    await sheet.openTicket(3);
    assert.equal(sheet.pictures.length, 1, 'joined report 3\'s box');
    byData(host, 'reportsReplyText').value = 'Here.';
    byData(host, 'reportsSendReply').click();
    await wait(30);
    assert.ok(calls.reply[0].picture, 'went with the reply');
    sheet.open('new');
    await wait(20);
    assert.equal(sheet.pictures.length, 0, 'not again in Write to us');
  });
});
