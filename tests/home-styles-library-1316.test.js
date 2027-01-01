import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  START_STREET_STYLE,
  START_YARD_STYLE,
  changeForLabel,
  confirmText,
  normalizeOwnedStyles,
  quoteStyleSwitch,
  styleChoices,
  switchStreetStyle,
  switchYardStyle,
  yardStyleChoices,
} from '../public/js/home-styles.js?v=b142872e';

describe('Report #1316 (I485): owned home street and yard style library', () => {
  it('records starter and bought street styles and lets players switch back for 0 iMG', () => {
    const list = styleChoices(START_STREET_STYLE, 10);
    const second = list.choices.find((c) => c.key !== START_STREET_STYLE);
    assert.ok(second, 'has a second built street style');
    assert.equal(list.choices.find((c) => c.key === START_STREET_STYLE).owned, true);
    assert.equal(second.owned, false);
    assert.equal(second.cost, 100);

    const state = { streetStyle: START_STREET_STYLE };
    const pc = { level: 10, imagination: 100 };
    const buy = switchStreetStyle(state, pc, second.key, { atHome: true });
    assert.equal(buy.ok, true);
    assert.equal(buy.cost, 100);
    assert.equal(pc.imagination, 0);
    assert.deepEqual(state.ownedStreetStyles.sort(), [START_STREET_STYLE, second.key].sort());

    // Even with 0 iMG left, switching back to the previously owned starter style is free.
    const back = switchStreetStyle(state, pc, START_STREET_STYLE, { atHome: true });
    assert.equal(back.ok, true);
    assert.equal(back.cost, 0);
    assert.equal(back.owned, true);
    assert.equal(pc.imagination, 0);

    // And switching forward to the bought style again is also free.
    const again = switchStreetStyle(state, pc, second.key, { atHome: true });
    assert.equal(again.ok, true);
    assert.equal(again.cost, 0);
    assert.equal(again.owned, true);

    // A third unowned style still charges normal iMG and fails when short.
    const third = list.choices.find((c) => c.key !== START_STREET_STYLE && c.key !== second.key);
    if (third) {
      const denied = quoteStyleSwitch({ atHome: true, current: state.streetStyle, key: third.key, imagination: 0, level: 10, owned: state.ownedStreetStyles });
      assert.equal(denied.ok, false);
      assert.equal(denied.error, 'not_enough_img');
      assert.equal(denied.cost, 100);
    }
  });

  it('tracks owned yard styles the same way and formats free switch labels', () => {
    const list = yardStyleChoices(START_YARD_STYLE, 5);
    const other = list.choices.find((c) => c.key !== START_YARD_STYLE);
    assert.ok(other, 'has a second built yard style');
    const state = { yardStyle: START_YARD_STYLE };
    const pc = { level: 5, imagination: 50 };
    const bought = switchYardStyle(state, pc, other.key, { atHome: true });
    assert.equal(bought.ok, true);
    assert.equal(bought.cost, 50);
    assert.equal(pc.imagination, 0);

    const back = switchYardStyle(state, pc, START_YARD_STYLE, { atHome: true });
    assert.equal(back.ok, true);
    assert.equal(back.cost, 0);
    assert.equal(changeForLabel(0), 'Switch (owned)');
    assert.match(confirmText(0, 'street'), /free/i);
    assert.deepEqual(normalizeOwnedStyles(['nonexistent_bogus_key', other.key], START_YARD_STYLE, true).sort(), [START_YARD_STYLE, other.key].sort());
  });
});
