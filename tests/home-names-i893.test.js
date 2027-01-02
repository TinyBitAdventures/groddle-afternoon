/**
 * I893: your own private names for your homes (js/home-names.js, features/home-names-feature.js).
 * Run: node --test tests/home-names-i893.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { cleanHomeNames, homeNameKey, homeNameOf, HOME_NAMES_TEXT, moveHomeName, readHomeName, withHomeName } from '../public/js/home-names.js?v=71835cad';
import { homeName, keyHomes, namedHome, receivedName, yourHome } from '../public/js/home-keys.js?v=bee72e54';
import { finderWhere } from '../public/js/item-finder.js?v=87471188';
import { homeNamesFeature as F } from '../public/js/features/home-names-feature.js?v=f3d83a79';

const APT = { kind: 'apartment', street: 'GDOBRNDMU2V2Q34', lot: 240 };
const BOG = { kind: 'apartment', street: 'GQF0100000001', lot: 303 };
const KEYS = {
  exact: true,
  homes: [{ place: 'house', street: '', lot: 0 }, { place: 'apartment', street: APT.street, lot: 240 }, { place: 'apartment:1', street: BOG.street, lot: 303 }],
  given: [], received: [],
};

describe('I893 a name belongs to one home', () => {
  it('is kept by the address, not by the room number a sold home gives back', () => {
    const names = withHomeName({}, APT, 'The Garden Flat');
    // Sold; the next apartment gets the same room (place "apartment"), at another address.
    const next = { ...KEYS, homes: [{ place: 'apartment', street: BOG.street, lot: 303 }] };
    assert.equal(homeName(KEYS, 'apartment', names).label, 'The Garden Flat');
    assert.equal(homeName(next, 'apartment', names).label, homeName(next, 'apartment').label);
    // The other kinds at one number are other homes, and a street's G and L ids are one.
    assert.equal(homeNameOf(names, { ...APT, kind: 'treehouse' }), '');
    assert.equal(homeNameOf(names, { ...APT, street: `L${APT.street.slice(1)}` }), 'The Garden Flat');
  });

  it('goes along when the home moves, and none is left for it at the new address', () => {
    const names = { ...withHomeName(withHomeName({}, APT, 'Snail Room'), BOG, 'Old Bog') };
    const after = moveHomeName(names, 'apartment', APT, BOG);
    assert.deepEqual([homeNameOf(after, APT), homeNameOf(after, BOG)], ['', 'Snail Room']);
    assert.deepEqual(moveHomeName(withHomeName({}, BOG, 'Old Bog'), 'apartment', APT, BOG), {}, 'a home with no name takes no other one');
    assert.deepEqual(moveHomeName(names, 'apartment', APT, { street: '', lot: 0 }), names);
  });

  it('a move heard twice (the site says it again until it is saved) keeps the name', () => {
    F.restore({ v: 1, names: withHomeName({}, APT, 'Snail Room') });
    F.homeNameMoved('apartment', APT, BOG);
    F.restore(F.save());
    F.homeNameMoved('apartment', APT, BOG);
    assert.equal(F.homeNameOf(BOG), 'Snail Room');
    assert.equal(F.homeNameOf(APT), null, 'none is null, so another feature may answer');
  });

  it('up to 25 letters, cleaned; empty takes it away; the save is checked', () => {
    assert.equal([...readHomeName('x'.repeat(40)).name].length, 25);
    assert.deepEqual(readHomeName('  '), { name: '', stripped: false, ok: true });
    assert.equal(readHomeName('!!!').ok, false);
    assert.equal(readHomeName('<b>Nest</b>').name, 'bNestb');
    assert.deepEqual(withHomeName({ house: 'Nest' }, { kind: 'house' }, ''), {});
    assert.deepEqual(cleanHomeNames({ house: 'Nest', 'apartment:nope:3': 'x', __proto__x: 'y', [homeNameKey(APT)]: 7, [homeNameKey(BOG)]: 'Bog' }), { house: 'Nest', [homeNameKey(BOG)]: 'Bog' });
    for (const bad of [null, 'x', [], undefined]) assert.deepEqual(cleanHomeNames(bad), {});
    F.restore(undefined);
    assert.deepEqual(F.save(), { v: 1, names: {} }, 'another character starts with none');
  });
});

describe('I893 what is shown', () => {
  it('your name, with the address under it; the address again when cleared', () => {
    const names = { house: 'The Burrow', [homeNameKey(BOG)]: 'Snail Room' };
    assert.deepEqual(keyHomes(KEYS, names).map((h) => [h.label, h.sub]), [
      ['The Burrow', 'Your house'], ['240 Gregarious Towers', 'Apartment'], ['Snail Room', '303 Froughtful Villa Apartments'],
    ]);
    assert.deepEqual(keyHomes(KEYS).map((h) => h.label), ['Your house', '240 Gregarious Towers', '303 Froughtful Villa Apartments']);
    assert.equal(namedHome({ homes: [] }, 'apartment'), null, 'no pencil for a home whose address is not known');
    assert.equal(finderWhere({ zone: 'house', homeName: 'The Burrow', floorLabel: 'ground floor' }), 'House, The Burrow, ground floor');
    assert.equal(finderWhere({ zone: 'apartment', floorLabel: 'Snail Room, 303 Froughtful Villa Apartments' }), 'Apartment, Snail Room, 303 Froughtful Villa Apartments');
  });

  it('a friend with a key, and what is said when you give one, has the address', () => {
    assert.equal(receivedName({ place: 'apartment', street: APT.street, lot: 240, homeName: 'x' }).label, '240 Gregarious Towers');
    assert.equal(yourHome(KEYS, 'apartment'), 'your apartment at 240 Gregarious Towers');
  });

  it('is in the save alone: no message, no request', () => {
    const src = readFileSync(new URL('../public/js/features/home-names-feature.js', import.meta.url), 'utf8');
    assert.doesNotMatch(src, /\.send\(|fetch\(|realtimeClient|account\./);
    // Visitors are sent named parts of a save (Neighbours.php feature()): the site's code names every one, and never this.
    const site = new URL('../../groddle-afternoon-site/src/', import.meta.url);
    if (existsSync(site)) for (const f of readdirSync(site)) if (f.endsWith('.php')) assert.doesNotMatch(readFileSync(new URL(f, site), 'utf8'), /home-names/, f);
    assert.doesNotMatch(JSON.stringify(Object.values(HOME_NAMES_TEXT).map((t) => (typeof t === 'function' ? t('x') : t))), /[–—]/);
  });
});
