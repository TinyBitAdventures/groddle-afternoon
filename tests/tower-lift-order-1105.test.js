/**
 * #1105 (a player, 12-08: "going to the top floor requires picking the bottommost option"): a visitor's Tower
 * Elevator listed the Ground Floor first and the top floor last, upside down from the owner's Elevator panel
 * (home-tower-feature renderElevator: top first) and from Glitch's elevator, which stacked its Lobby under the
 * floor buttons (LocationSelectorDialog.as 474). Now the visitor's rides go top floor first, ground floor last.
 * Failed on main 8697a88294b (ground floor first).
 * Run: node --test tests/tower-lift-order-1105.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { elevatorStops } from '../public/js/home-tower.js?v=a9ba723c';
import * as visitor from '../public/js/features/neighbours-mp-feature.js?v=94279fa6';
import { makeVerbRow, verbMenuKey, verbRowKeys } from '../public/js/ui/verb-menu.js?v=c4efbb3b';

const read = (rel) => readFileSync(join(import.meta.dirname, '..', rel), 'utf8');

function fakeDoc(rows) {
  const attrs = (m) => ({
    setAttribute(k, v) { m.set(k, String(v)); },
    getAttribute(k) { return m.get(k) ?? null; },
    hasAttribute(k) { return m.has(k); },
  });
  return {
    createElement() {
      const m = new Map();
      const cls = new Set();
      const btn = {
        ...attrs(m),
        type: '',
        className: '',
        dataset: {},
        innerHTML: '',
        hidden: false,
        clicked: 0,
        focused: 0,
        classList: { add: (c) => cls.add(c), toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)), contains: (c) => cls.has(c) },
        getClientRects: () => [1],
        focus() { btn.focused += 1; },
        click() { btn.clicked += 1; },
      };
      return btn;
    },
    activeElement: null,
  };
}

describe('#1105 the visitor\'s Tower Elevator, top floor first', () => {
  const tower = { built: true, floors: 4, floorLabels: { 3: 'Penthouse' }, expanding: true };

  it('lists the floors top first and the ground floor last, the floor you are on off', () => {
    assert.equal(typeof visitor.liftVerbs, 'function', 'neighbours-mp-feature.js liftVerbs');
    const verbs = visitor.liftVerbs(elevatorStops(tower), 2);
    assert.deepEqual(verbs.map((v) => v.label), ['ride to Under Construction', 'ride to Penthouse', 'ride to Floor 2', 'ride to Floor 1', 'ride to Ground Floor']);
    assert.deepEqual(verbs.map((v) => v.id), ['ride:4', 'ride:3', 'ride:2', 'ride:1', 'ride:0']);
    assert.deepEqual(verbs.map((v) => v.enabled), [true, true, false, true, true]);
    assert.equal(verbs[2].reason, 'You are here.');
  });

  it('number keys follow floor numbers (1 = ground floor at the bottom, up to 9, none past 9)', () => {
    const verbs = visitor.liftVerbs(elevatorStops(tower), 2);
    assert.deepEqual(verbs.map((v) => v.key), ['5', '4', '3', '2', '1']);
    assert.deepEqual(verbRowKeys(verbs), ['5', '4', '3', '2', '1']);

    // A 10-floor Tower (indices 0..9): Ground Floor = 1 .. Floor 8 = 9, Floor 9 has no digit keycap (never collides with 1).
    const tall = { built: true, floors: 10, floorLabels: {}, expanding: false };
    const tallVerbs = visitor.liftVerbs(elevatorStops(tall), 0);
    assert.deepEqual(tallVerbs.map((v) => v.key), ['', '9', '8', '7', '6', '5', '4', '3', '2', '1']);
    assert.deepEqual(verbRowKeys(tallVerbs), ['', '9', '8', '7', '6', '5', '4', '3', '2', '1']);
  });

  it('pressing 1 in the verb menu picks Ground Floor at the bottom, and 5 picks the top floor (Modern and Classic)', () => {
    const verbs = visitor.liftVerbs(elevatorStops(tower), 2);
    const keys = verbRowKeys(verbs);
    const doc = fakeDoc();
    const btns = verbs.map((v, i) => makeVerbRow(doc, { key: keys[i], label: v.label, disabled: !v.enabled, reason: v.reason }));
    const menu = {
      ownerDocument: doc,
      querySelectorAll: (sel) => (sel === '.vm-row' ? btns : []),
      querySelector: () => null,
      dataset: {},
    };
    assert.equal(btns[4].dataset.vmKey, '1', 'Ground Floor carries key 1');
    assert.equal(btns[0].dataset.vmKey, '5', 'top floor carries key 5');
    assert.equal(btns[4].getAttribute('aria-keyshortcuts'), '1');
    assert.match(btns[4].innerHTML, /vm-key kcap" aria-hidden="true">1</);
    assert.match(btns[0].innerHTML, /vm-key kcap" aria-hidden="true">5</);

    assert.equal(verbMenuKey(menu, { key: '1' }), true);
    assert.equal(btns[4].clicked, 1, 'key 1 picked Ground Floor (bottom row)');
    assert.equal(btns[0].clicked, 0, 'key 1 did not pick the top row');

    assert.equal(verbMenuKey(menu, { key: '5' }), true);
    assert.equal(btns[0].clicked, 1, 'key 5 picked Under Construction (top row)');

    assert.equal(verbMenuKey(menu, { key: '6' }), true);
    assert.equal(btns.reduce((s, b) => s + b.clicked, 0), 2, 'unused digit absorbed');

    // Classic uses the same #verb-menu and verbMenuKey handler (hiding only the .vm-key caps).
    const classic = read('public/css/classic.css');
    assert.match(classic, /:root\[data-ui="classic"\] #verb-menu :is\(\.vm-key, \.vm-lock\) \{ display: none; \}/);
    const game = read('public/game.js');
    assert.match(game, /key: keys\[i\],\s+letter: v\.key && \/\^\[a-z\]\$\/i\.test\(String\(v\.key\)\) \? String\(v\.key\) : '',/);
  });

  it('the order is the owner\'s panel\'s, and the visitor\'s menu takes it', () => {
    assert.match(read('public/js/features/home-tower-feature.js'), /for \(const stop of \[\.\.\.elevatorStops\(tower\)\]\.reverse\(\)\)/);
    assert.match(read('public/js/features/neighbours-mp-feature.js'), /if \(target\.classId === CLASS_LIFT\) return liftVerbs\(towerStops\(visitorHomeState\(visit\.view\)\.tower\), visit\.floor\);/);
  });
});
