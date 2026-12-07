/**
 * Live chat 2026-12-01 (a player): the Map's menu for a street still being built said "This location does
 * not allow navigation" and nothing about the project board. Since 1bf226b2ca2 (v0.85.0) Create Link for
 * Chat is the street menu's first row (InteractionMenuController.as 160-166); on a street being built
 * every row is greyed, so focus fell on that first row and its line filled the footer, and "Help build it
 * at the project board on X" showed only with Set as Destination focused. game.js openMapStreetMenu now
 * focuses Set as Destination on a street being built.
 * Run: node --test tests/map-building-board.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FakeEl, matches } from './social-fake-dom.js';
import { createContextMenu } from '../public/js/ui/context-menu.js?v=4fc8bdbd';

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '../public');

class El extends FakeEl {
  get className() { return this.attrs.class || ''; }
  set className(v) { this.attrs.class = String(v); }
  hasAttribute(k) { return k in this.attrs; }
  blur() { if (globalThis.document.activeElement === this) globalThis.document.activeElement = globalThis.document.body; }
  closest(sel) {
    for (let n = this; n; n = n.parentElement) if (n instanceof FakeEl && matches(n, sel)) return n;
    return null;
  }
  get ownerDocument() { return globalThis.document; }
  replaceWith(n) {
    const p = this.parentElement;
    const i = p.children.indexOf(this);
    p.adopt([n]);
    p.children.splice(i, 1, n);
    this.parentElement = null;
  }
  get isConnected() { for (let n = this; n; n = n.parentElement) if (n === globalThis.document.body) return true; return false; }
}

function setup() {
  const listeners = {};
  const doc = {
    activeElement: null,
    listeners,
    createElement: (t) => new El(t),
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    body: new El('body'),
  };
  globalThis.document = doc;
  const root = new El('div');
  root.id = 'game-root';
  root.rect = { left: 0, top: 60, right: 1280, bottom: 800, width: 1280, height: 740 };
  const card = new El('div');
  card.setAttribute('data-ctx', 'card');
  card.rect = { left: 400, top: 200, right: 640, bottom: 260, width: 240, height: 60 };
  root.append(card);
  doc.body.append(root);
  const data = {};
  const menu = createContextMenu({ doc, host: root, setData: (k, v) => { data[k] = v; } });
  return { doc, root, card, menu, data };
}


const game = readFileSync(join(PUBLIC, 'game.js'), 'utf8');
const body = (name) => {
  const i = game.indexOf(`\nfunction ${name}(`);
  assert.ok(i >= 0, name);
  return game.slice(i, game.indexOf('\n}\n', i));
};

/** The rows game.js openMapStreetMenu builds for a street being built, in its order. */
const NOTE = 'Still under construction. Help build it at the project board on Kalavana Kuta.';
const BUILDING_ROWS = [
  { id: 'chat_link', label: 'Create Link for Chat', disabled: true, reason: 'This location does not allow navigation' },
  { id: 'destination', label: 'Set as Destination', disabled: true, reason: NOTE },
  { id: 'teleport', label: 'Teleport Here', disabled: true, reason: 'Your teleportation target is unavailable.' },
];

/** The focusIndex openMapStreetMenu passes for these rows, worked out by its own lines. */
function gameFocusIndex(rows, building) {
  const fn = body('openMapStreetMenu');
  const m = fn.match(/const focusIndex = ([^;]+);/);
  if (!m) return null;
  const pass = fn.match(/focusIndex: ([^,\n]+),/);
  // eslint-disable-next-line no-new-func
  const focusIndex = new Function('rows', 'building', `return ${m[1]};`)(rows, building);
  return new Function('focusIndex', `return ${pass ? pass[1] : 'null'};`)(focusIndex);
}

describe('Live chat 12-01: the Map menu of a street being built names the board that builds it', () => {
  it('the footer says where to help build it when the menu opens (game.js openMapStreetMenu rows)', () => {
    const s = setup();
    s.menu.open({ title: 'Desmona Dr', at: { x: 300, y: 220 }, rows: BUILDING_ROWS, focusIndex: gameFocusIndex(BUILDING_ROWS, { note: NOTE }) });
    const detail = s.menu.element().querySelector('.vm-detail');
    assert.match(detail.textContent, /Help build it/, 'footer on open: ' + detail.textContent);
    delete globalThis.document;
  });

  it('a street that is open keeps the first row it can do (no focusIndex)', () => {
    assert.equal(gameFocusIndex(BUILDING_ROWS, null), null);
  });

  it('game.js keeps Create Link for Chat first and passes the focus to open()', () => {
    const fn = body('openMapStreetMenu');
    assert.ok(fn.indexOf("id: 'chat_link'") < fn.indexOf("id: 'destination'"), 'the source order stays (InteractionMenuController.as 160-166)');
    assert.match(fn, /mapStreetContextMenu\(\)\.open\(\{[\s\S]*focusIndex:/);
  });
});
