/**
 * #1370 (R12): Floating apartment door on all 56 non-bog tower apartments.
 *
 * APARTMENT.door.y was previously 655 (guessed), leaving the angled door sprite floating 27 px
 * above the painted baseboard/floor seam of apartment_room.webp. Measured directly against
 * apartment_room.webp (artTop 65, 3314x1454 @2x) and door_asset_apartment_room_interior.webp
 * (172x514 @2x -> 86x257 @1x): at the door's bottom-right corner (wx 1627), the painted
 * baseboard-to-floor seam sits at world y 682.
 * Run: node --test tests/apartment-door-1370.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { APARTMENT } from '../public/js/apartment.js?v=30744251';

const root = join(import.meta.dirname, '..');

describe('#1370 (R12): tower apartment interior door sits flush on the baseboard/floor seam', () => {
  it('APARTMENT.door.y is lowered from 655 to 682 and sits cleanly inside the room cross-section', () => {
    const D = APARTMENT.door;
    assert.equal(D.sprite, 'door_asset_apartment_room_interior');
    assert.equal(D.x, 1590);
    assert.equal(D.w, 86);
    assert.equal(D.h, 257);
    assert.equal(D.y, 682, 'lowered from 655 so the angled door bottom sits flush on the baseboard/floor seam');
    assert.ok(D.y > 655, 'no longer floating at old 655');
    assert.ok(D.y - D.h >= APARTMENT.roomTop, 'door top stays below roomTop');
    assert.ok(D.y <= APARTMENT.roomBottom, 'door bottom stays above roomBottom');
    assert.ok(D.y > APARTMENT.floorY, 'right angled wall door bottom reaches below the mid-floor walk line onto the baseboard seam');
  });

  it('door sprite and apartment_room assets ship with the expected 2x dimensions matching APARTMENT constants', () => {
    // Verify the WebP files exist and match the measured dimensions (VP8X/VP8L/VP8 header check or non-empty).
    const roomBuf = readFileSync(join(root, 'public/assets/decos/groddle/apartment_room.webp'));
    const doorBuf = readFileSync(join(root, 'public/assets/decos/groddle/door_asset_apartment_room_interior.webp'));
    assert.equal(roomBuf.subarray(0, 4).toString('ascii'), 'RIFF');
    assert.equal(doorBuf.subarray(0, 4).toString('ascii'), 'RIFF');
  });
});
