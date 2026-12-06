/**
 * #1005 (compostghost, "Text on load"): every load said "A new afternoon begins on <street>", at any hour and
 * in any place (game.js since the first commit). Austin 2026-12-05: "follow the clock". The line names the
 * part of the Groddle day and says "in" a house, Tower floor, apartment or interior, "on" a street.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { timestampForGameHour } from '../public/js/game-day.js?v=1d62b128';
import { HOME_APARTMENT_TSID, HOME_INTERIOR_TSID, HOME_STREET_TSID } from '../public/js/homes.js?v=1e14d7c6';
import { QUARTERS } from '../public/js/quarter.js?v=066b6528';

const mod = await import('../public/js/arrival-line.js?v=6ba8a50b').catch(() => ({}));
const at = (h, m = 0) => timestampForGameHour(Date.now(), h, m);

describe('#1005 the arrival line follows the clock', () => {
  it('names the part of the day by Groddle time (morning 5-12, afternoon 12-18, evening 18-21, night 21-5)', () => {
    assert.equal(typeof mod.arrivalLine, 'function', 'js/arrival-line.js arrivalLine');
    const rows = [[0, 'night'], [4, 'night'], [5, 'morning'], [11, 'morning'], [12, 'afternoon'], [17, 'afternoon'], [18, 'evening'], [20, 'evening'], [21, 'night'], [23, 'night']];
    for (const [h, part] of rows) {
      assert.equal(mod.arrivalLine('Hechey Track', { now: at(h, 30) }), `A new ${part} begins on Hechey Track.`, `${h}:30`);
    }
  });

  it('says in for a house, Tower floor, apartment or interior and on for a street, home streets included', () => {
    assert.equal(typeof mod.arrivalInside, 'function');
    const inside = mod.arrivalInside;
    assert.equal(inside({ tsid: HOME_STREET_TSID, homeInstanced: true }), false, 'Your Home Street');
    assert.equal(inside({ tsid: HOME_INTERIOR_TSID, homeInstanced: true }), true, 'your house or Tower floor');
    assert.equal(inside({ tsid: HOME_APARTMENT_TSID, homeInstanced: true }), true, 'your apartment');
    assert.equal(inside({ tsid: 'MPH_42' }), false, "a visit's home street");
    for (const t of ['MPH_42_IN', 'MPH_42_IN2', 'MPH_42_T3', 'MPH_42_APT']) assert.equal(inside({ tsid: t }), true, t);
    const apt = QUARTERS.find((q) => q.style === 'apartment');
    assert.ok(apt, 'an apartment quarter');
    assert.equal(inside({ tsid: apt.blocks[0].tsid }), true, 'an apartment tower floor');
    assert.equal(inside({ tsid: 'GA5101HF7F429V1', interior: true }), true, 'an interior street');
    assert.equal(inside({ tsid: 'LHOUSE', isHouse: true }), true, 'a house location');
    assert.equal(inside({ tsid: 'GA5101HF7F429V1' }), false, 'a street');
    assert.equal(mod.arrivalLine('Your House', { now: at(19), inside: true }), 'A new evening begins in Your House.');
  });

  it('game.js writes the line from the clock, not a fixed afternoon', () => {
    const src = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
    assert.doesNotMatch(src, /A new afternoon begins on \$\{/);
    assert.match(src, /pushActivity\(arrivalLine\(currentStreet\?\.label, \{\s*now: dametimeDisplayNow\(\)/);
  });
});
