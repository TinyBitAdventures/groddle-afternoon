/**
 * Report #1886: two Elemental Pouches, 120 Red Elements in one and 260 in the other. Disperse from the
 * 260's menu (which says x260) destroyed 380: the class's whole count, every pouch's.
 *
 * Source (CC0): main.js doVerb 2946-2992 finds the one itemstack by msg.itemstack_tsid and 3229-3242
 * caps the count at that stack's; element_red.js 129-133 deletes `this` and pays msg.count / 20 iMG.
 * The same rule for a storage window's Put in <cabinet> (CabinetDialog.as moved one stack).
 *
 * The real pack (features/bags-feature.js). Run: node --test tests/disperse-one-stack-1886.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { bagsFeature } from '../public/js/features/bags-feature.js?v=676fff06';
import { countStart } from '../public/js/ui/count-chooser.js?v=2c09f704';
import { disperseElements } from '../public/js/item-verbs-more.js?v=7d65b653';
import { itemVerbsMoreFeature } from '../public/js/features/item-verbs-more-feature.js?v=3e504ae0';

function start({ pack = [], inv = {} } = {}) {
  const e = {
    mode: 'solo', started: true, said: [], counters: [],
    inv: { bag_elemental_pouch: 2, element_red: 380, element_blue: 40, ...inv },
    pc: { mood: 100, maxMood: 100, energy: 100, maxEnergy: 100, xp: 0, imagination: 0 },
    setData() {}, pushActivity(t) { this.said.push(t); }, toast() {}, param: () => null, save() {}, updateHud() {}, refreshPack() {}, playSound() {},
    achievement(c, n) { this.counters.push([c, n]); },
    query(hook, ...args) { return typeof bagsFeature[hook] === 'function' ? bagsFeature[hook](...args) : null; },
  };
  const prefs = {
    bags: [{ key: 'p1', cls: 'bag_elemental_pouch' }, { key: 'p2', cls: 'bag_elemental_pouch' }],
    place: { pack: ['@p1', '@p2', ...pack], p1: ['element_red', 'element_blue'], p2: ['element_red'] },
    n: { pack: [0, 0, ...pack.map((c) => e.inv[c])], p1: [120, 40], p2: [260] },
  };
  bagsFeature.restore(JSON.parse(JSON.stringify({ v: 1, prefs, rock: {}, open: 'p2', migrated: true, starter: 'none', packing: 'fixed' })), e);
  bagsFeature.packLayout(e);
  return e;
}
const pouch = (e, key) => bagsFeature.packLayout(e).bags[key].slots.filter((s) => s.kind === 'stack').map((s) => `${s.cls}:${s.count}`);

/** game.js: the menu opens on a slot (packFocus), the press marks its stack (packVerbOn), the verb runs. */
function disperse(e, container, index, cls = 'element_red', verbId = 'disperse') {
  assert.ok(bagsFeature.packFocus({ cls, container, index }, e), 'the menu is about that stack');
  bagsFeature.packVerbOn({ cls, container, index }, e);
  return itemVerbsMoreFeature.runPackVerb(cls, verbId, e);
}

describe('Disperse takes the stack its menu is about (#1886)', () => {
  it('the second pouch: 260 go, the first pouch keeps its 120', () => {
    const e = start();
    assert.equal(disperse(e, 'p2', 0), true);
    assert.equal(e.inv.element_red, 120);
    assert.deepEqual(pouch(e, 'p1'), ['element_red:120', 'element_blue:40']);
    assert.deepEqual(pouch(e, 'p2'), []);
  });

  it('the count taken, said and paid for is one count', () => {
    const e = start();
    disperse(e, 'p2', 0);
    const line = e.said.at(-1);
    assert.match(line, /^You dispersed 260 Red Elements\. /);
    const said = Number(/dispersed (\d+)/.exec(line)[1]);
    assert.equal(380 - e.inv.element_red, said, 'what the save (and so the ledger) loses is what was said');
    assert.deepEqual(e.counters.filter(([c]) => c === 'element_red:disperse'), [['element_red:disperse', 1]], 'one use, whatever the stack');
    const paid = { mood: 100, maxMood: 100, energy: 100, maxEnergy: 100, xp: 0, imagination: 0 };
    disperseElements(paid, 'element_red', said);
    assert.equal(e.pc.imagination, paid.imagination, 'said / 20 with the mood bonus');
    assert.ok(line.includes(`(+${paid.imagination} iMG)`));
  });

  it('the first pouch: 120 go; then the other, with its own menu: 260', () => {
    const e = start();
    disperse(e, 'p1', 0);
    assert.deepEqual([e.inv.element_red, pouch(e, 'p2')], [260, ['element_red:260']]);
    disperse(e, 'p2', 0);
    assert.equal(e.inv.element_red, 0);
    assert.equal(e.inv.element_blue, 40, 'no other element');
  });

  it('one stack only: all of it, as before', () => {
    const e = start();
    disperse(e, 'p1', 1, 'element_blue');
    assert.deepEqual([e.inv.element_blue, e.inv.element_red], [0, 380]);
  });
});

describe('Disperse asks how many, as Glitch\'s client did (InteractionMenuController.as 976-995)', () => {
  const row = (e, stackCount) => itemVerbsMoreFeature.packVerbs('element_red', e, { stackCount }).find((v) => v.id === 'disperse');

  it('up to the clicked stack, from all of it', () => {
    const e = start();
    bagsFeature.packFocus({ cls: 'element_red', container: 'p2', index: 0 }, e);
    const { count } = row(e, 260);
    assert.deepEqual([count.max, count.verb, count.plural, count.idPrefix], [260, 'Disperse', 'Red Elements', 'disperse']);
    assert.equal(countStart(count.kind, count.max), 260);
  });

  it('one element: no question', () => {
    const e = start({ inv: { element_red: 121 } });
    e.inv.element_blue = 1;
    bagsFeature.packLayout(e);
    bagsFeature.packFocus({ cls: 'element_blue', container: 'p1', index: 1 }, e);
    assert.equal(itemVerbsMoreFeature.packVerbs('element_blue', e)[0].count, undefined);
  });

  it('some of the second pouch: those come off that pouch', () => {
    const e = start();
    assert.equal(disperse(e, 'p2', 0, 'element_red', 'disperse:100'), true);
    assert.equal(e.inv.element_red, 280);
    assert.deepEqual([pouch(e, 'p1')[0], pouch(e, 'p2')], ['element_red:120', ['element_red:160']]);
    assert.match(e.said.at(-1), /^You dispersed 100 Red Elements\. /);
  });

  it('never more than the stack, whatever is asked, and nothing for a bad count', () => {
    const e = start();
    disperse(e, 'p2', 0, 'element_red', 'disperse:9999');
    assert.equal(e.inv.element_red, 120);
    for (const bad of ['disperse:0', 'disperse:-5', 'disperse:1.5', 'disperse:', 'disperse:x']) assert.equal(disperse(e, 'p1', 0, 'element_red', bad), false, bad);
    assert.equal(e.inv.element_red, 120);
  });

  it('game.js starts the chooser where the row says', () => {
    const game = readFileSync(join(import.meta.dirname, '../public/game.js'), 'utf8');
    assert.match(game, /data-count-kind="\$\{escapeHtml\(verb\.count\.kind \|\| ''\)\}"/);
    assert.match(game, /packCountQty = button\.dataset\.countKind \? countStart\(button\.dataset\.countKind, stackCount\) : countStart\('packVerb'\);/);
  });
});

describe('Put in <cabinet> from a stack\'s menu moves that stack (the same cause)', () => {
  it('asks for the menu\'s stack, not a stackmax of the class', () => {
    const src = readFileSync(join(import.meta.dirname, '../public/js/features/home-storage-feature.js'), 'utf8');
    const body = src.slice(src.indexOf("verbId !== 'cabinet_put'"), src.indexOf('I345 (features/item-finder-feature.js)'));
    assert.match(body, /Math\.min\(held, engine\.query\?\.\('packFocused', classTsid, engine\)\?\.count \|\| held, /);
  });
});
