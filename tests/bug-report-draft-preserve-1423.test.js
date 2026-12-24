/**
 * #1423: Bug Reporter photo overwrite and duplication when taking a 2nd screenshot after annotating
 * the first. Closing Write to us after marking/typing/holding pictures, then reopening Reports
 * (via list + Write to us, Shift+R, or R / #bug-btn) must preserve the active new-report draft
 * (its lead screenshot and marks) instead of overwriting it with a fresh screenshot of the new room.
 * Backing out via Back or sending discards the draft; an untouched empty new report still captures
 * a fresh screenshot when reopened later.
 * Run: node --test tests/bug-report-draft-preserve-1423.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { mountReportsSheet } from '../public/js/ui/reports-sheet.js?v=290c27f5';

const root = join(import.meta.dirname, '..');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const waitFor = async (ok, ms = 5000) => {
  const end = Date.now() + ms;
  while (!ok() && Date.now() < end) await wait(10);
  assert.ok(ok(), 'timed out');
};
const JPEG = (tag) => `data:image/jpeg;base64,${Buffer.from(`jpeg ${tag} ${'x'.repeat(30)}`).toString('base64')}`;

// Small fake DOM with bubbling, matching tests/g808-picture-marks.test.js.
class Node {
  constructor(tag, doc) {
    Object.assign(this, {
      tagName: String(tag).toUpperCase(),
      ownerDocument: doc,
      children: [],
      attrs: {},
      listeners: {},
      dataset: {},
      parentNode: null,
      _text: '',
      hidden: false,
      disabled: false,
      value: '',
      className: '',
      style: {},
      scrollLeft: 0,
      scrollTop: 0,
      clientWidth: 0,
      clientHeight: 0,
    });
    const self = this;
    this.classList = {
      toggle(c, on) {
        const set = new Set(self.className.split(/\s+/).filter(Boolean));
        if (on) set.add(c);
        else set.delete(c);
        self.className = [...set].join(' ');
      },
      contains: (c) => self.className.split(/\s+/).includes(c),
    };
  }
  setAttribute(k, v) {
    if (k === 'hidden') { this.hidden = true; return; }
    if (k === 'class') { this.className = String(v); return; }
    if (k === 'id') this.id = String(v);
    if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = String(v);
    this.attrs[k] = String(v);
  }
  removeAttribute(k) {
    delete this.attrs[k];
    if (k.startsWith('data-')) delete this.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())];
  }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  hasAttribute(k) { return k in this.attrs; }
  append(...ns) {
    for (const n of ns) {
      const c = typeof n === 'string' ? Object.assign(new Node('#text', this.ownerDocument), { _text: n }) : n;
      if (c.parentNode) c.parentNode.children = c.parentNode.children.filter((x) => x !== c);
      c.parentNode = this;
      this.children.push(c);
    }
  }
  replaceChildren(...ns) {
    for (const c of this.children) c.parentNode = null;
    this.children = [];
    this.append(...ns);
  }
  remove() {
    if (this.parentNode) {
      this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
      this.parentNode = null;
    }
  }
  get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n === this.ownerDocument.documentElement; }
  get lastElementChild() { return this.children.at(-1) || null; }
  set textContent(t) { this.children = []; this._text = String(t); }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
  addEventListener(k, fn) { (this.listeners[k] ||= []).push(fn); }
  removeEventListener() {}
  focus() { this.ownerDocument.activeElement = this; }
  click() { if (!this.disabled) fire(this, 'click'); }
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 50 }; }
  all() { return [this, ...this.children.flatMap((c) => c.all())]; }
  find(pred) { return this.all().find(pred) || null; }
  querySelector() { return null; }
}

function fakeDoc() {
  const doc = { activeElement: null };
  doc.createElement = (t) => new Node(t, doc);
  doc.createTextNode = (t) => Object.assign(new Node('#text', doc), { _text: String(t) });
  doc.documentElement = new Node('html', doc);
  return doc;
}

function fire(node, kind, init = {}) {
  const ev = { type: kind, target: node, button: 0, detail: 1, stopped: false, prevented: false, ...init };
  ev.stopPropagation = () => { ev.stopped = true; };
  ev.preventDefault = () => { ev.prevented = true; };
  for (let n = node; n && !ev.stopped; n = n.parentNode) for (const fn of n.listeners[kind] || []) fn(ev);
  return ev;
}

const byData = (r, k, ok = () => true) => r.find((n) => k in n.dataset && ok(n));
const byId = (r, id) => r.find((n) => n.id === id);

function press(layer, [x0, y0], [x1, y1] = [x0, y0]) {
  fire(layer, 'pointerdown', { clientX: x0, clientY: y0 });
  if (x1 !== x0 || y1 !== y0) fire(layer, 'pointermove', { clientX: x1, clientY: y1 });
  fire(layer, 'pointerup', { clientX: x1, clientY: y1 });
}

function mount({ uiIdle = 10 } = {}) {
  const doc = fakeDoc();
  const page = new Node('body', doc);
  doc.documentElement.append(page);
  const host = new Node('div', doc);
  page.append(host);

  let room = 1;
  const shotsByRoom = {
    1: {
      world: { url: JPEG('room1-world'), width: 1280, height: 600 },
      ui: { url: JPEG('room1-ui'), width: 1280, height: 662 },
    },
    2: {
      world: { url: JPEG('room2-world'), width: 1280, height: 600 },
      ui: { url: JPEG('room2-ui'), width: 1280, height: 662 },
    },
  };
  const captures = [];
  const calls = [];
  const baked = [];
  let shutterHandlers = null;

  const api = {
    list: async () => ({ tickets: [] }),
    unread: async () => ({ unread: 0 }),
    thread: async () => ({}),
    reply: async () => ({}),
    close: async () => ({}),
    create: async (message, context, picture = null) => {
      calls.push({ message, picture });
      return { status: 'sent', id: 1, ticket: { id: 1, status: 'open', subject: message } };
    },
  };

  const bake = async (pic, rings) => {
    baked.push({ pic, rings });
    const tag = pic === shotsByRoom[1].ui ? 'room1-ui' : pic === shotsByRoom[1].world ? 'room1-world' : 'other';
    return { url: JPEG(`${tag}-marked-${rings.length}`), width: pic.width, height: pic.height };
  };

  const sheet = mountReportsSheet({
    doc,
    host,
    api,
    capture: ({ ui }) => {
      captures.push({ room, ui: Boolean(ui) });
      return ui ? shotsByRoom[room].ui : shotsByRoom[room].world;
    },
    takePicture: (handlers) => { shutterHandlers = handlers; },
    now: () => 0,
    uiIdle,
    bake,
  });

  const newTray = () => byData(host, 'reportsTray', (n) => n.dataset.reportsTray === 'new');
  const visibleThumbs = () => newTray().children.filter((li) => !li.hidden);

  return {
    doc,
    host,
    sheet,
    shotsByRoom,
    captures,
    calls,
    baked,
    setRoom: (r) => { room = r; },
    getShutter: () => shutterHandlers,
    preview: byData(host, 'reportsPicturePreview'),
    tag: byData(host, 'reportsThumbMarks'),
    uiBox: byId(host, 'reports-picture-ui'),
    text: byId(host, 'bug-report-text'),
    newBtn: byData(host, 'reportsNew'),
    backBtn: byData(host, 'reportsBack'),
    newTakeBtn: byData(host, 'reportsNewTake'),
    newTray,
    visibleThumbs,
    lightbox: () => byData(host, 'pictureLightbox'),
  };
}

async function addThreeMarks(m) {
  fire(m.preview, 'click', { button: 0 });
  await waitFor(() => m.lightbox());
  const layer = byData(m.lightbox(), 'pictureMarksLayer');
  press(layer, [20, 15]);
  press(layer, [50, 25]);
  press(layer, [80, 35]);
  byData(m.lightbox(), 'pictureMarksDone').click();
  await waitFor(() => !m.tag.hidden && m.tag.textContent === '3 marks');
}

describe('#1423: new-report draft preservation and 2nd screenshot flow', () => {
  it('open new (pic #1) -> 3 marks -> close -> move -> open list -> Write to us -> Take a picture (pic #2) keeps pic #1 with 3 marks + pic #2', async () => {
    const m = mount();
    m.sheet.open('new');
    await waitFor(() => m.preview.dataset.which === 'ui');
    await addThreeMarks(m);
    assert.equal(m.sheet.hasDraft, true);

    m.sheet.close();
    m.setRoom(2);

    m.sheet.open('list');
    assert.equal(m.sheet.view, 'list');
    assert.equal(m.sheet.hasDraft, true, 'draft stays active while on list');

    // Click Write to us: must keep pic #1 and its 3 marks, not capture room 2.
    const capturesBeforeReopen = m.captures.length;
    m.newBtn.click();
    await wait(80);
    assert.equal(m.sheet.view, 'new');
    assert.equal(m.captures.length, capturesBeforeReopen, 'no overwrite capture on reopening active draft');
    assert.equal(m.tag.hidden, false);
    assert.equal(m.tag.textContent, '3 marks');

    // Click Take a picture and finish with pic #2.
    m.newTakeBtn.click();
    assert.equal(m.sheet.state, 'closed');
    const pic2 = m.shotsByRoom[2].ui;
    const h = m.getShutter();
    assert.ok(h?.done);
    // Simulate bug-report-feature takeNow() holding pic2 before calling done(pic2).
    assert.equal(m.sheet.hold(pic2), true);
    h.done(pic2);
    await wait(40);

    assert.equal(m.sheet.state, 'open');
    assert.equal(m.sheet.view, 'new');
    assert.equal(m.visibleThumbs().length, 2, 'tray shows 2 distinct pictures');
    assert.equal(m.tag.hidden, false);
    assert.equal(m.tag.textContent, '3 marks', 'pic #1 keeps all 3 marks');
    assert.deepEqual(m.sheet.pictures, [pic2], 'pic #2 held once with no duplicate');

    m.text.value = 'Two screenshots from two rooms';
    await m.sheet.send();
    assert.equal(m.calls.length, 1);
    assert.deepEqual(
      m.calls[0].picture,
      [JPEG('room1-ui-marked-3'), pic2.url],
      'sends marked pic #1 followed by pic #2 with no overwrite or duplication',
    );
    assert.equal(m.sheet.hasDraft, false, 'draft cleared after successful send');
  });

  it('Shift+R while closed after marking pic #1 adds pic #2 beside marked pic #1 when reopening new', async () => {
    const m = mount();
    m.sheet.open('new');
    await waitFor(() => m.preview.dataset.which === 'ui');
    await addThreeMarks(m);
    const capturesBeforeClose = m.captures.length;

    m.sheet.close();
    m.setRoom(2);
    const pic2 = m.shotsByRoom[2].ui;
    // Shift+R with window closed holds pic #2 loose.
    assert.equal(m.sheet.hold(pic2), true);

    m.sheet.open('new');
    await wait(80);
    assert.equal(m.captures.length, capturesBeforeClose, 'pic #1 is preserved, not overwritten');
    assert.equal(m.visibleThumbs().length, 2, 'tray has marked pic #1 + Shift+R pic #2');
    assert.equal(m.tag.textContent, '3 marks');
    assert.deepEqual(m.sheet.pictures, [pic2]);

    m.text.value = 'Shift+R flow';
    await m.sheet.send();
    assert.deepEqual(m.calls[0].picture, [JPEG('room1-ui-marked-3'), pic2.url]);
  });

  it('clicking Back discards the new-report draft so the next open("new") captures a fresh pic #2', async () => {
    const m = mount();
    m.sheet.open('new');
    await waitFor(() => m.preview.dataset.which === 'ui');
    await addThreeMarks(m);
    m.sheet.hold(m.shotsByRoom[1].world);
    assert.equal(m.sheet.hasDraft, true);

    m.backBtn.click();
    assert.equal(m.sheet.view, 'list');
    assert.equal(m.sheet.hasDraft, false, 'Back discards the draft');
    assert.equal(m.sheet.pictures.length, 0, 'Back discards held pictures');

    m.setRoom(2);
    m.sheet.open('new');
    await waitFor(() => m.captures.some((c) => c.room === 2 && c.ui));
    assert.equal(m.tag.hidden, true, 'old marks are gone');
    m.text.value = 'Fresh after Back';
    await m.sheet.send();
    assert.equal(m.calls[0].picture, m.shotsByRoom[2].ui.url, 'sends fresh room 2 picture');
  });

  it('an empty untouched new report closed and reopened later captures a fresh screenshot', async () => {
    const m = mount();
    m.sheet.open('new');
    await waitFor(() => m.preview.dataset.which === 'ui');
    assert.equal(m.sheet.hasDraft, false, 'untouched new report is not a draft');

    m.sheet.close();
    m.setRoom(2);
    m.sheet.open('new');
    await waitFor(() => m.captures.some((c) => c.room === 2 && c.ui));

    m.text.value = 'After walking with untouched form';
    await m.sheet.send();
    assert.equal(m.calls[0].picture, m.shotsByRoom[2].ui.url);
  });

  it('Shift+R after closing an untouched empty new report still captures a fresh lead shot alongside the held picture', async () => {
    const m = mount();
    m.sheet.open('new');
    await waitFor(() => m.preview.dataset.which === 'ui');
    assert.equal(m.sheet.hasDraft, false);

    m.sheet.close();
    m.setRoom(2);
    const heldPic = { url: JPEG('shift-r-pic'), width: 1280, height: 720 };
    assert.equal(m.sheet.hold(heldPic), true);

    m.sheet.open('new');
    await waitFor(() => m.captures.some((c) => c.room === 2 && c.ui));
    m.text.value = 'Untouched plus Shift+R';
    await m.sheet.send();
    assert.deepEqual(m.calls[0].picture, [m.shotsByRoom[2].ui.url, heldPic.url]);
  });

  it('startTake() drops a pending UI overlay when only the world shot is ready so moving rooms cannot composite stale UI', async () => {
    const m = mount({ uiIdle: 60000 });
    m.sheet.open('new');
    await waitFor(() => m.preview.dataset.which === 'world');
    assert.deepEqual(m.captures, [{ room: 1, ui: false }]);

    m.newTakeBtn.click();
    assert.equal(m.sheet.state, 'closed');
    m.setRoom(2);
    const pic2 = m.shotsByRoom[2].ui;
    m.sheet.hold(pic2);
    m.getShutter().done(pic2);
    await wait(50);

    assert.equal(m.uiBox.checked, false, 'pending UI overlay was dropped');
    assert.equal(m.preview.dataset.which, 'world');
    assert.deepEqual(m.captures, [{ room: 1, ui: false }], 'never captured room 2 UI over room 1 world');

    m.text.value = 'World plus taken pic';
    await m.sheet.send();
    assert.deepEqual(m.calls[0].picture, [m.shotsByRoom[1].world.url, pic2.url]);
  });

  it('bug-report-feature #bug-btn cancels an open shutter and resumes an active new-report draft', () => {
    const src = readFileSync(join(root, 'public/js/features/bug-report-feature.js'), 'utf8');
    assert.match(
      src,
      /btn\.addEventListener\('click', \(\) => \{\s*if \(shutter\) \{\s*shutter\.cancel\(\);\s*return;\s*\}\s*if \(sheet\.state === 'closed'\) \{\s*if \(sheet\.hasDraft && sheet\.view === 'new'\) sheet\.open\('new', \{ keep: true \}\);\s*else sheet\.open\('list'\);\s*return;\s*\}\s*sheet\.close\(\);\s*\}\);/,
    );
  });
});
