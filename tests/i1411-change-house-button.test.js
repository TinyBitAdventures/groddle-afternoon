// I1411: Change House in the Your street window and on the home street's Magic Rock, never in the yard.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { HOUSE_SIGN, ROCK_VERB_IDS, houseSignArt, houseSignButtons, normalizeRockFlags, rockVerbs } from '../public/js/magic-rock-home.js?v=f1756e00';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const dialog = new URL('../glitch-client/com/tinyspeck/engine/port/HouseSignDialog.as', root);
const rock = new URL('../glitch-GameServerJS/items/magic_rock.js', root);

describe('Change House (I1411)', () => {
  it('is the Your street window\'s fourth button, on the home street only', () => {
    assert.deepEqual(houseSignButtons('street').map((row) => row.label), ['Expand', 'Change Style', 'Cultivate Land', 'Change House']);
    assert.deepEqual(houseSignButtons('yard').map((row) => row.label), ['Expand', 'Change Style', 'Cultivate Land']);
    for (const state of ['', 'hover', 'disabled']) assert.ok(existsSync(new URL(`public/${houseSignArt(HOUSE_SIGN.buttons[3].art, state)}`, root)), state);
    if (existsSync(dialog)) assert.match(readFileSync(dialog, 'utf8'), /change_house_bt\.visible = is_exterior;/);
  });

  it('is on the street\'s Magic Rock from the start, before change style, and not on the yard\'s', () => {
    const ids = (flags, opts) => rockVerbs(normalizeRockFlags(flags), opts).map((row) => row.id);
    assert.deepEqual(ids({}, { level: 1, room: 'street' }), ['howto_changestyle', 'howto_expand', 'howto_cultivate', 'customize']);
    assert.deepEqual(ids({}, { level: 6, room: 'street' }), ['customize', 'change_style', 'expand', 'cultivate_land']);
    assert.ok(!ids({}, { level: 6, room: 'yard' }).includes('customize'));
    assert.equal(rockVerbs({}, { level: 6, room: 'street' })[0].label, 'change house');
    assert.ok(ROCK_VERB_IDS.includes('customize'), 'the feature runs it');
    if (existsSync(rock)) assert.match(readFileSync(rock, 'utf8'), /verbs\.customize = \{[\s\S]{0,420}"sort_on"\s*: 57,/);
  });

  it('both open the house\'s own window, which keeps its own rules about where', () => {
    const src = read('public/js/features/homes-feature.js');
    assert.match(src, /change_house: \(\) => openHouseCustomize\(engine\),/);
    assert.match(src, /if \(verbId === 'customize'\) return openHouseCustomize\(engine\) \|\| true;/);
    assert.match(src, /if \(!away && \(!onOwnHomeStreet\(\) \|\| !engine\.homeContext\?\.\(\)\.inHome\)\) \{/);
  });
});
