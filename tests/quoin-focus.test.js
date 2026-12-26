/**
 * Quoin Focus (#1710, idea I722): the upgrade card, the rules of js/quoin-focus.js, and the feature
 * against a stand-in engine (nothing asked for, nothing taken, the look put back).
 * In Chrome: tests/quoin-focus-browser.test.js.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { CARD_ART_LAYERS, IMAGINATION_UPGRADES } from '../public/js/imagination.js?v=0ac9a0f1';
import { IMAGINATION_UPGRADES as SOURCE } from '../public/js/imagination-data.js?v=97e742bd';
import { REMAKE_CARDS } from '../public/js/imagination-remake-cards.js?v=f255632a';
import { QUOIN_TYPES } from '../public/js/quoins.js?v=b62bc1e6';
import * as QF from '../public/js/quoin-focus.js?v=918205c0';
import { MODERN_MENU_ROWS, menuRowFor } from '../public/js/ui/topbar.js?v=ad09762f';
import { WINDOW_BUTTONS } from '../public/js/window-gate.js?v=a4ba8d6a';
import { QUOIN_FOCUS_MENU_ID, quoinFocusFeature as feature } from '../public/js/features/quoin-focus-feature.js?v=5b06800f';

const root = join(import.meta.dirname, '..');
const none = QF.normalizeQuoinFocus();

describe('the Quoin Focus card', () => {
  it('is beside the source cards, never over one, and says it is the remake\'s', () => {
    for (const [id, card] of Object.entries(REMAKE_CARDS)) {
      assert.equal(id in SOURCE, false, id);
      assert.equal(card.remakeOnly, true);
      assert.equal(IMAGINATION_UPGRADES[id], card);
      assert.ok(CARD_ART_LAYERS, 'art layers');
      for (const layer of [`art_${card.config.art}`, `bg_${card.config.bg}`, `pattern_${card.config.pattern}`, `suit_${card.config.suit}`, `icon_${card.config.icon}`]) {
        assert.ok(readFileSync(join(root, 'public/assets/imagination/cards', `${layer}.svg`)).length > 0, layer);
      }
    }
    assert.equal(Object.keys(IMAGINATION_UPGRADES).length, Object.keys(SOURCE).length + Object.keys(REMAKE_CARDS).length);
  });

  it('gives no items or iMG back, so there is nothing for the site to credit', () => {
    assert.deepEqual(REMAKE_CARDS.quoin_focus.rewards, []);
    assert.equal(REMAKE_CARDS.quoin_focus.max_uses, 1);
  });
});

describe('the rules', () => {
  it('names every kind there is', () => {
    assert.deepEqual([...QF.FOCUS_KINDS], Object.keys(QUOIN_TYPES));
    for (const kind of QF.FOCUS_KINDS) assert.ok(QF.kindLabel(kind), kind);
    assert.equal(QF.kindWord('energy'), 'energy');
    assert.equal(QF.kindWord('xp'), 'iMG');
  });

  it('reads any saved slice into known kinds, once each', () => {
    assert.deepEqual(QF.normalizeQuoinFocus(null), { ignored: [] });
    assert.deepEqual(QF.normalizeQuoinFocus({ ignored: 'mood' }), { ignored: [] });
    assert.deepEqual(QF.normalizeQuoinFocus({ ignored: ['energy', 'nope', 'mood', 'energy', '__proto__'] }), { ignored: ['mood', 'energy'] });
  });

  it('focuses on a kind by ignoring the others, Qurazy left as it was', () => {
    const s = QF.focusOn(none, 'xp');
    assert.deepEqual(s.ignored, ['mood', 'energy', 'currants', 'mystery', 'favor', 'time']);
    assert.equal(QF.isFocusedOn(s, 'xp'), true);
    assert.equal(QF.isFocusedOn(none, 'xp'), false);
    assert.ok(QF.isIgnored(QF.focusOn(QF.setIgnored(none, 'qurazy', true), 'xp'), 'qurazy'), 'a Qurazy ignored on its own stays ignored');
    assert.equal(QF.isIgnored(QF.focusOn(none, 'qurazy'), 'qurazy'), false);
    assert.equal(QF.focusOn(none, 'qurazy').ignored.length, 7);
    assert.equal(QF.focusOn(none, 'nope'), none);
  });

  it('ignores one kind and collects it again', () => {
    const s = QF.setIgnored(none, 'mood', true);
    assert.deepEqual(s, { ignored: ['mood'] });
    assert.deepEqual(QF.setIgnored(s, 'mood', false), none);
    assert.deepEqual(none, { ignored: [] }, 'a state is never changed in place');
  });

  it('leaves a quoin only with the card, only where it works, and never a quest\'s own', () => {
    const s = QF.setIgnored(none, 'mood', true);
    const q = { typeId: 'mood' };
    assert.equal(QF.quoinIgnored(s, q, { owned: true }), true);
    assert.equal(QF.quoinIgnored(s, q, { owned: false }), false);
    assert.equal(QF.quoinIgnored(s, q, { owned: true, here: false }), false);
    assert.equal(QF.quoinIgnored(s, { typeId: 'energy' }, { owned: true }), false);
    assert.equal(QF.quoinIgnored(s, { typeId: 'mood', summersDayBonusIndex: 0 }, { owned: true }), false);
    assert.equal(QF.quoinIgnored(s, { typeId: 'mood', summersDayRewardIndex: 0 }, { owned: true }), false);
    assert.equal(QF.focusWorksHere({}), true);
    assert.equal(QF.focusWorksHere({ instance: true }), false);
    assert.equal(QF.focusWorksHere({ party: true }), false);
  });

  it('offers rows that do what they say', () => {
    const ids = (s, k) => QF.quoinMenuRows(s, k).map((r) => r.id);
    assert.deepEqual(ids(none, 'mood'), ['focus', 'ignore', 'choose']);
    const off = QF.applyQuoinRow(none, 'mood', 'ignore');
    assert.deepEqual(off.ignored, ['mood']);
    assert.deepEqual(ids(off, 'mood'), ['focus', 'collect', 'all', 'choose']);
    assert.deepEqual(QF.applyQuoinRow(off, 'mood', 'collect'), none);
    assert.deepEqual(QF.applyQuoinRow(QF.focusOn(none, 'xp'), 'mood', 'all'), none);
    assert.equal(QF.applyQuoinRow(off, 'mood', 'choose'), off);
    const focused = QF.applyQuoinRow(none, 'mood', 'focus');
    assert.equal(QF.quoinMenuRows(focused, 'mood')[0].disabled, true);
  });

  it('keeps dashes out of the copy', () => {
    const copy = [...Object.values(QF.QUOIN_FOCUS_TEXT), REMAKE_CARDS.quoin_focus.desc,
      ...QF.FOCUS_KINDS.flatMap((k) => QF.quoinMenuRows(QF.focusOn(none, k), k).flatMap((r) => [r.label, r.tip, r.reason || '']))];
    for (const line of copy) assert.doesNotMatch(line, /[–—]|\b[Ww]e\b/, line);
  });
});

describe('the feature', () => {
  /** A street with one quoin of each kind given. */
  function street(kinds, { cards = ['quoin_focus'], instance = null, tsid = 'LTEST' } = {}) {
    const parent = { children: [], getChildIndex(s) { return this.children.indexOf(s); } };
    const quoins = kinds.map((typeId, i) => ({ typeId, x: i * 100, y: 0, alpha: 1, filters: null, parent }));
    parent.children.push(...quoins);
    const engine = {
      PIXI: { GlProgram: { from: () => ({}) }, GpuProgram: { from: () => ({}) }, UniformGroup: class { constructor(u) { this.uniforms = u; } update() {} }, Filter: class {} },
      pc: { imaginationUpgrades: cards },
      quoins,
      streetTsid: tsid,
      saves: 0,
      data: {},
      menus: [],
      transientInstance: () => instance,
      query: () => null,
      save() { this.saves += 1; },
      setData(k, v) { this.data[k] = v; },
      openWorldMenu(o) { this.menus.push(o); return true; },
    };
    return engine;
  }
  let clock = 1e6;
  const tick = (engine) => feature.onTick(16, (clock += 1000), engine);

  it('greys an ignored kind, leaves it, and puts it back at once', () => {
    const engine = street(['mood', 'energy', 'mood']);
    feature.restore({ ignored: ['mood'] });
    feature.onStreetEnter({}, engine);
    tick(engine);
    assert.deepEqual(engine.quoins.map((q) => q.alpha), [QF.GREY_ALPHA, 1, QF.GREY_ALPHA]);
    assert.equal(engine.quoins[0].filters[0], engine.quoins[2].filters[0], 'one filter for all of them');
    assert.equal(engine.data.quoinFocusGrey, '2');
    assert.equal(feature.quoinIgnored(engine.quoins[0], engine), true);
    assert.equal(feature.quoinIgnored(engine.quoins[1], engine), null);

    assert.equal(feature.quoinPress({ x: 3, y: 3, at: { x: 0, y: 0 } }, engine), true);
    assert.equal(engine.menus[0].title, 'Mood quoin');
    engine.menus[0].onPick('all');
    assert.equal(feature.quoinIgnored(engine.quoins[0], engine), null, 'collected from the same moment');
    feature.onTick(16, clock + 1, engine);
    assert.deepEqual(engine.quoins.map((q) => [q.alpha, q.filters]), [[1, null], [1, null], [1, null]]);
    assert.equal(engine.saves, 1);
    assert.deepEqual(feature.save(), { ignored: [] });
  });

  it('does nothing without the card, in an instance, or on a Party Space', () => {
    feature.restore({ ignored: ['mood'] });
    for (const engine of [street(['mood'], { cards: [] }), street(['mood'], { instance: { kind: 'paradise' } })]) {
      tick(engine);
      assert.equal(engine.quoins[0].alpha, 1);
      assert.equal(feature.quoinIgnored(engine.quoins[0], engine), null);
      assert.equal(feature.quoinPress({ x: 0, y: 0, at: { x: 0, y: 0 } }, engine), null);
    }
    assert.deepEqual(feature.save(), { ignored: ['mood'] }, 'the setting itself is kept');
    feature.restore(null);
  });

  it('gives a press to the thing drawn over the coin, and a finger a little room', () => {
    const engine = street(['mood']);
    const tree = { parent: engine.quoins[0].parent };
    tree.parent.children.push(tree);
    feature.restore(null);
    assert.equal(feature.quoinPress({ x: 0, y: 0, at: {}, thing: { sprite: tree } }, engine), null);
    const wide = QF.TOUCH_PAD + 12;
    assert.equal(feature.quoinPress({ x: wide, y: 0, at: {} }, engine), null);
    assert.equal(feature.quoinPress({ x: wide, y: 0, at: {}, touch: true }, engine), true);
  });

  it('has its row in both Menus and closes them like any window', () => {
    assert.equal(menuRowFor(QUOIN_FOCUS_MENU_ID).group, 'me');
    assert.equal(MODERN_MENU_ROWS[QUOIN_FOCUS_MENU_ID].section, 'm-you');
    assert.equal(WINDOW_BUTTONS[QUOIN_FOCUS_MENU_ID], 'quoin-focus');
  });

  it('is asked before the pickup asks the server or takes the quoin', () => {
    const src = readFileSync(join(root, 'public/game.js'), 'utf8');
    const ignored = src.indexOf("features.query('quoinIgnored'");
    const touched = src.indexOf("features.query('quoinTouched'");
    assert.ok(ignored > 0 && ignored < touched && touched - ignored < 400);
  });
});
