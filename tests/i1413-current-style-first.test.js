// I1413: HouseStylesDialog.as 172-181 put the style you have first; the ones you own come next (ours), then the rest.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { EXTERIOR_STYLES, INTERIOR_STYLES, sortStyleChoices, styleChoices, yardStyleChoices } from '../public/js/home-styles.js?v=b142872e';

const check = (rows, table, current, owned) => {
  const order = table.filter((row) => row.built).map((row) => row.key);
  const rest = order.filter((key) => key !== current && !owned.includes(key));
  assert.deepEqual(rows.map((row) => row.key), [current, ...order.filter((key) => owned.includes(key) && key !== current), ...rest]);
  assert.equal(rows.length, order.length);
};

describe('your current style comes first (I1413)', () => {
  for (const [what, table, choicesOf] of [['street', EXTERIOR_STYLES, styleChoices], ['yard', INTERIOR_STYLES, yardStyleChoices]]) {
    it(`${what}: current, then owned, then the rest in the table's order`, () => {
      const built = table.filter((row) => row.built).map((row) => row.key);
      const current = built.at(-1);
      const owned = [built[9], built[4]];
      check(choicesOf(current, 5, owned).choices, table, current, owned);
      check(choicesOf(current, 5, []).choices, table, current, []);
      check(choicesOf(built[0], 5, [built.at(-1)]).choices, table, built[0], [built.at(-1)]);
    });
  }

  it('leaves the list it is given alone', () => {
    const rows = [{ key: 'a' }, { key: 'b', isCurrent: true, owned: true }];
    assert.deepEqual(sortStyleChoices(rows).map((row) => row.key), ['b', 'a']);
    assert.equal(rows[0].key, 'a');
  });
});
