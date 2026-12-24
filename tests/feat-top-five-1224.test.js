/**
 * #1224 (I458, Osprey): Top 5 Featsters in the F Feat window for the previous day's feat results.
 * Run: node --test tests/feat-top-five-1224.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MP_TEXT, lastFromServer, topRowsFromServer } from '../public/js/feats-mp.js?v=ba7074c4';

function fakeEl(tag) {
  const node = {
    tag: tag.toUpperCase(),
    id: '',
    className: '',
    dataset: {},
    style: { setProperty() {} },
    hidden: false,
    children: [],
    parentElement: null,
    _text: '',
    attrs: {},
    classList: {
      add(...cls) {
        const set = new Set((node.className || '').split(/\s+/).filter(Boolean));
        for (const c of cls) set.add(c);
        node.className = [...set].join(' ');
      },
      contains(c) {
        return (node.className || '').split(/\s+/).includes(c);
      },
    },
    setAttribute(k, v) { node.attrs[k] = String(v); },
    getAttribute(k) { return node.attrs[k] ?? null; },
    appendChild(child) {
      child.parentElement = node;
      node.children.push(child);
      return child;
    },
    append(...kids) { for (const k of kids) node.appendChild(k); },
    prepend(child) {
      child.parentElement = node;
      node.children.unshift(child);
    },
    remove() {
      if (!node.parentElement) return;
      node.parentElement.children = node.parentElement.children.filter((c) => c !== node);
      node.parentElement = null;
    },
    set textContent(v) {
      node._text = String(v ?? '');
      if (v === '') node.children = [];
    },
    get textContent() {
      if (node.children.length) return node.children.map((c) => c.textContent).join(' ');
      return node._text;
    },
    set innerHTML(html) {
      node.children = [];
      if (html.includes('data-world-feat-ends')) {
        const ends = fakeEl('small');
        ends.attrs['data-world-feat-ends'] = '';
        node.appendChild(ends);
      }
      if (html.includes('data-world-feat>')) {
        const list = fakeEl('div');
        list.attrs['data-world-feat'] = '';
        node.appendChild(list);
      }
    },
    querySelector(sel) {
      for (const c of node.children) {
        if (matches(c, sel)) return c;
        const found = c.querySelector(sel);
        if (found) return found;
      }
      return null;
    },
    querySelectorAll(sel) {
      const out = [];
      for (const c of node.children) {
        if (matches(c, sel)) out.push(c);
        out.push(...c.querySelectorAll(sel));
      }
      return out;
    },
  };
  return node;
}

function matches(el, sel) {
  if (sel === '.solo-feats') return el.classList.contains('solo-feats');
  if (sel === '.ui-sheet-body') return el.classList.contains('ui-sheet-body');
  if (sel === '.side-head') return el.classList.contains('side-head');
  if (sel === '.feat-card') return el.classList.contains('feat-card');
  if (sel === '[data-world-feat]') return 'data-world-feat' in el.attrs;
  if (sel === '[data-world-feat-ends]') return 'data-world-feat-ends' in el.attrs;
  if (sel === '[data-world-feat-prev]') return el.dataset.worldFeatPrev != null;
  if (sel === '[data-world-feat-prev-top]') return el.dataset.worldFeatPrevTop != null;
  if (sel === 'li') return el.tag === 'LI';
  return false;
}

const featPanel = fakeEl('div');
featPanel.id = 'feat-panel';
const featCard = fakeEl('div');
featCard.className = 'feat-card';
const sheetBody = fakeEl('div');
sheetBody.className = 'ui-sheet-body';
featCard.appendChild(sheetBody);
featPanel.appendChild(featCard);

globalThis.document = {
  head: fakeEl('head'),
  body: fakeEl('body'),
  createElement: fakeEl,
  getElementById(id) {
    if (id === 'feat-panel') return featPanel;
    if (id === 'solo-feats-style') return null;
    return null;
  },
  querySelector(sel) {
    if (sel === '#feat-panel .feat-card') return featCard;
    return null;
  },
};

const { soloFeatsFeature } = await import('../public/js/features/solo-feats-feature.js?v=4d8244f1');

describe('#1224 top 5 featsters in previous day feat results', () => {
  it('topRowsFromServer and lastFromServer normalize up to 5 top featsters cleanly', () => {
    const rawTop = [
      { id: 1, name: 'Osprey', n: 412 },
      { id: 2, name: 'Flask', n: 350 },
      { id: 3, name: 'Montuos', n: 299 },
      { id: 4, name: 'Kevbob', n: 201 },
      { id: 5, name: 'Cy', n: 150 },
      { id: 6, name: 'SixthPlayer', n: 10 },
    ];
    assert.equal(topRowsFromServer(rawTop).length, 5);
    const last = lastFromServer({
      run: 41,
      feat: 'animal_love',
      total: 1500,
      goal: 300,
      tier: 3,
      count: 42,
      top: rawTop,
    });
    assert.equal(last.feat, 'animal_love');
    assert.equal(last.tier, 3);
    assert.equal(last.top.length, 5);
    assert.deepEqual(last.top[0], { id: 1, name: 'Osprey', n: 412 });
    assert.deepEqual(last.top[4], { id: 5, name: 'Cy', n: 150 });
    assert.ok(!/[—–]/.test(MP_TEXT.previousTop), 'no em-dash or en-dash in heading');
  });

  it('renders previous day top 5 featsters in the Feat window and highlights the current player', () => {
    const listeners = new Map();
    const client = {
      state: 'online',
      me: { id: 2, name: 'Flask' },
      on(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      send() { return true; },
      emit(ev, msg) {
        for (const fn of listeners.get(ev) || []) fn(msg);
      },
    };
    const engine = {
      mode: 'multiplayer',
      started: true,
      query(name) { return name === 'realtimeClient' ? client : null; },
      setData() {},
      save() {},
      pushActivity() {},
      toast() {},
    };

    soloFeatsFeature.init(engine);
    soloFeatsFeature.onStreetEnter({ tsid: 'GA5101' }, engine);

    client.emit('msg:feat_state', {
      now: Date.now(),
      run: 42,
      feat: 'tottlys_toys',
      start: Date.now() - 3600_000,
      end: Date.now() + 20 * 3600_000,
      total: 25,
      goal: 100,
      bonus: 200,
      super: 300,
      count: 3,
      mine: 5,
      place: 2,
      top: [{ id: 1, name: 'Osprey', n: 12 }],
      last: {
        run: 41,
        feat: 'animal_love',
        total: 1412,
        goal: 300,
        tier: 3,
        count: 19,
        top: [
          { id: 1, name: 'Osprey', n: 412 },
          { id: 2, name: 'Flask', n: 350 },
          { id: 3, name: 'Montuos', n: 299 },
          { id: 4, name: 'Kevbob', n: 201 },
          { id: 5, name: 'Cy', n: 150 },
          { id: 6, name: 'HiddenSixth', n: 20 },
        ],
      },
    });

    const prevCard = featCard.querySelector('[data-world-feat-prev]');
    assert.ok(prevCard, 'previous day feat card rendered');
    const prevTop = prevCard.querySelector('[data-world-feat-prev-top]');
    assert.ok(prevTop, 'previous day top 5 list rendered');
    const rows = prevTop.querySelectorAll('li');
    assert.equal(rows.length, 5, 'shows exactly top 5 featsters');
    assert.equal(rows[0].textContent, 'Osprey: 412');
    assert.equal(rows[1].textContent, 'Flask: 350');
    assert.equal(rows[1].className, 'me', 'highlights current player');
    assert.equal(rows[4].textContent, 'Cy: 150');
  });
});
