/**
 * Small faults traced from what players said in chat on December 29 (W312):
 * the House Radio's button names the home you stand in, a further Quarter lot's radio is heard, a private snap says
 * how to get a link, a machine is not set down from the roof, and going away by itself works in a shared hall.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { HOUSE_RADIO_TEXT } from '../public/js/house-radio.js?v=38b3635f';
import { HOME_MACHINE_TEXT, placeCheck } from '../public/js/home-machines.js?v=798e2eb7';
import { SNAP_COPY } from '../public/js/snaps.js?v=ef73cea3';

const read = (p) => readFileSync(join(import.meta.dirname, '..', p), 'utf8');

describe('December 29 chat faults (W312)', () => {
  it('the radio button names the home', () => {
    const T = HOUSE_RADIO_TEXT;
    assert.deepEqual([T.playInHouse, T.playInTower, T.playInApartment, T.playInTreehouse, T.playInModel], ['Play in my house', 'Play in my Tower', 'Play in my apartment', 'Play in my treehouse', 'Play in my estate']);
    const radio = read('public/js/features/vine-radio-feature.js');
    assert.match(radio, /house \? playInWords\(here\)/);
    assert.match(radio, /\['model', 'lot'\]\.includes\(homeRoomOfKey\(room\)\?\.kind\)\) return houseHere\(engine\)/, 'a further Quarter lot is heard as an estate is');
  });

  it('a private snap says that making it public gives a link', () => {
    assert.match(SNAP_COPY.privateNote, /Make public gives it a link to copy/);
  });

  it('a machine is not set down from the roof; a jump on the floor is fine', () => {
    const at = (dy) => placeCheck({ machines: [], rx: 520, span: { lo: 0, hi: 1050 }, classTsid: 'fuelmaker', from: { rx: 520, dy } });
    assert.equal(at(0).ok, true);
    assert.equal(at(-180).ok, true);
    assert.equal(at(-636).why, 'roof');
    assert.equal(at(-636).msg, HOME_MACHINE_TEXT.placeRoof('Fuelmaker'));
  });

  it('auto-away asks whether the place is shared before it skips an instance', () => {
    assert.match(read('public/game.js'), /!engine\.transientInstance\(\) \|\| features\.query\('sharedInstance', engine\) === true\)\) goAfk\(now\)/);
    assert.match(read('public/js/features/hell-feature.js'), /sharedInstance\(engine\) \{\n\s+return sharedInstanceHere\(engine\) \|\| null;/);
  });
});
