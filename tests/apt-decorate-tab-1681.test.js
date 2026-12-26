import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decorateButtonTab, aptStyleTabFor } from '../public/js/features/homes-feature.js?v=3ba29e57';

// #1681 (Osprey): in an apartment Decorate and Change Style opened the same tab, because Decorate kept
// the Walls/Layout tab Change Style had left. Decorate opens on Furniture there; Change Style on its own.
test('in an apartment Decorate opens Furniture whatever tab Change Style left', () => {
  for (const left of ['layout', 'wall', 'floor', 'furniture']) assert.equal(decorateButtonTab(true, left), 'furniture');
  assert.notEqual(decorateButtonTab(true, aptStyleTabFor(true)), aptStyleTabFor(true));
  assert.notEqual(decorateButtonTab(true, aptStyleTabFor(false)), aptStyleTabFor(false));
});

test('outside an apartment Decorate keeps the last tab', () => {
  assert.equal(decorateButtonTab(false, 'wall'), 'wall');
  assert.equal(decorateButtonTab(false, 'furniture'), 'furniture');
});
