/**
 * #1536 Housing Showroom notice (Austin's pick A, 2026-12-18): the showroom is the answer to wanting
 * more apartments or other styles, and it says plainly that nothing done in it is saved, in the
 * Testers' Lab's words ("Nothing saves to your character or bags": js/tester-lab.js, the
 * housing-showroom prototype). Good for trying styles out.
 */
import assert from 'node:assert/strict';
import { describe, it, afterEach } from 'node:test';

import { SHOWROOM_TEXT } from '../public/js/housing-showroom.js?v=30612ca2';
import { _setShowroomTestState, housingShowroomFeature } from '../public/js/features/housing-showroom-feature.js?v=0c436879';
import { TESTER_LAB_PROTOTYPES } from '../public/js/tester-lab.js?v=2c033b96';

function fakeDom() {
  const byId = new Map();
  const makeNode = (tag = 'div') => ({
    tag,
    id: '',
    className: '',
    textContent: '',
    hidden: false,
    attrs: {},
    style: {},
    children: [],
    isConnected: true,
    setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'id') { this.id = String(v); byId.set(this.id, this); } },
    getAttribute(k) { return this.attrs[k] ?? null; },
    addEventListener() {},
    append(...nodes) { for (const n of nodes) if (n) this.children.push(typeof n === 'string' ? { textContent: n, children: [], attrs: {} } : n); },
    appendChild(n) { this.append(n); return n; },
    replaceChildren(...nodes) { this.children = []; this.append(...nodes); },
    remove() {},
    classList: { set: new Set(), toggle(c, on) { if (on) this.set.add(c); else this.set.delete(c); } },
  });
  const body = makeNode('body');
  const doc = {
    body,
    head: makeNode('head'),
    documentElement: { dataset: {} },
    createElement: (tag) => makeNode(tag),
    createTextNode: (t) => ({ textContent: String(t), children: [], attrs: {} }),
    getElementById: (id) => byId.get(id) || null,
  };
  const findAll = (node, pred, out = []) => {
    if (!node) return out;
    if (pred(node)) out.push(node);
    for (const c of node.children || []) findAll(c, pred, out);
    return out;
  };
  const text = (node) => (node.children?.length ? node.children.map(text).join('') : node.textContent || '');
  return { doc, body, findAll, text };
}

function renderOpen() {
  const dom = fakeDom();
  const prev = globalThis.document;
  globalThis.document = dom.doc;
  try {
    _setShowroomTestState({ active: true, booted: true, place: 'bog' });
    const engine = { mode: 'solo', setData() {}, query: () => null };
    housingShowroomFeature.onSceneEnter(engine);
    return dom;
  } finally {
    globalThis.document = prev;
  }
}

afterEach(() => _setShowroomTestState(null));

describe('#1536 Housing Showroom notice: nothing here is saved', () => {
  it('has a friendly notice in the Testers\' Lab words, with no em or en dashes', () => {
    const lab = TESTER_LAB_PROTOTYPES.find((p) => p.id === 'housing-showroom');
    assert.match(lab.desc, /Nothing saves to your character or bags\./);
    assert.equal(typeof SHOWROOM_TEXT.notice, 'string');
    assert.match(SHOWROOM_TEXT.notice, /nothing saves to your character or bags/i);
    assert.match(SHOWROOM_TEXT.notice, /trying styles out/i);
    assert.match(SHOWROOM_TEXT.notice, /nothing you do here is saved/i);
    for (const v of Object.values(SHOWROOM_TEXT)) assert.doesNotMatch(String(v), /[\u2014\u2013]/);
  });

  it('shows the notice in the open showroom bar as plain text', () => {
    const { body, findAll, text } = renderOpen();
    const notes = findAll(body, (n) => n.attrs?.['data-showroom-notice'] === '1');
    assert.equal(notes.length, 1);
    assert.equal(text(notes[0]), SHOWROOM_TEXT.notice);
    assert.equal(notes[0].attrs.role, 'note');
  });
});
