/**
 * #813 (leftover): papering one wall section said "You changed your one wall to Red Brick.".
 * A section now says it is a section; whole-room wallpaper, floor and ceiling keep their lines.
 */
import { it } from 'node:test';
import assert from 'node:assert/strict';

import { swatchLine } from '../public/js/features/homes-feature.js?v=79485389';

it('one papered wall section says a section of your wall', () => {
  const line = swatchLine('wall', { name: 'Red Brick', segment: 3 });
  assert.equal(line, 'You changed a section of your wall to Red Brick.');
  assert.doesNotMatch(line, /one wall/);
  assert.equal(swatchLine('wall', { name: 'Red Brick', segment: 0 }), 'You changed a section of your wall to Red Brick.', 'section 0 is a section too');
});

it('the whole room, the floor and the ceiling keep their lines', () => {
  assert.equal(swatchLine('wall', { name: 'Brown Molding' }), 'You changed your wallpaper to Brown Molding.');
  assert.equal(swatchLine('floor', { name: 'Wood Panel' }), 'You changed your floor to Wood Panel.');
  assert.equal(swatchLine('ceiling', { name: 'Wood' }), 'You changed your ceiling to Wood.');
});
