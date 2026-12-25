/** I363: new adverts in the subway car: Glitch's five stay, at most two panels are ours, the same two for everyone. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { FEATURE_ADVERTS, HOLIDAY_ADVERTS, advertSeason, advertsFor, hangAdverts } from '../public/js/subway-adverts.js?v=d1ce27ed';
import { SEASON_IDS, parseSeasonDate } from '../public/js/seasons.js?v=f56d18d5';
import { CAR_TSID, carStreet } from '../public/js/subway.js?v=a5efa28d';

const pub = new URL('../public/', import.meta.url);
const car = () => JSON.parse(readFileSync(new URL(`assets/streets/${CAR_TSID}.json`, pub), 'utf8'));
const on = (date) => parseSeasonDate(date);
const row = (street) => street.layers.flatMap((l) => l.decos).filter((d) => /subway_ad_/.test(d.sprite) && d.sprite !== 'subway_ad_6').sort((a, b) => a.x - b.x);
const wide = (street) => row(street).map((d) => d.sprite.replace('subway_ad_', ''));
const all = [...FEATURE_ADVERTS, ...Object.values(HOLIDAY_ADVERTS)];

describe('I363 subway adverts', () => {
  it('changes one panel on a plain day and two in a holiday, and never one of the first five', () => {
    const plain = car();
    assert.deepEqual(wide(plain), ['1', '2', '3', '4', '5', '1', '2'], "Glitch's row");
    hangAdverts(plain, on('2026-07-10'));
    assert.deepEqual(wide(plain).slice(0, 6), ['1', '2', '3', '4', '5', '1']);
    assert.ok(FEATURE_ADVERTS.some((a) => a.id === wide(plain)[6]));
    const holiday = car();
    assert.deepEqual(hangAdverts(holiday, on('2026-12-20')).length, 2);
    assert.deepEqual(wide(holiday).slice(0, 6), ['1', '2', '3', '4', '5', 'glitchmas']);
  });

  it('puts the holiday panel back when the holiday is over, in the same street data', () => {
    const street = car();
    const before = structuredClone(row(street)[5]);
    hangAdverts(street, on('2026-10-31'));
    assert.equal(row(street)[5].sprite, 'subway_ad_zilloween');
    hangAdverts(street, on('2026-11-02'));
    assert.deepEqual(row(street)[5], before);
  });

  it('moves nothing: the panels keep their places and size', () => {
    const street = car();
    const at = (s) => row(s).map((d) => [d.id, d.x, d.y, d.h, d.z]);
    const before = at(street);
    hangAdverts(street, on('2026-12-20'));
    assert.deepEqual(at(street), before);
    for (const d of row(street)) assert.ok(Math.abs(d.w - 290) <= 1);
  });

  it('shows everyone the same two on a day, and each feature in turn', () => {
    const morning = Date.UTC(2026, 6, 10, 15);
    assert.deepEqual(advertsFor(morning), advertsFor(morning + 9 * 3_600_000), 'one Pacific day');
    const seen = ['2026-07-10', '2026-07-11', '2026-07-12'].map((d) => advertsFor(on(d)).feature.id);
    assert.equal(new Set(seen).size, FEATURE_ADVERTS.length);
  });

  it('has one for every holiday of the calendar, on its days', () => {
    assert.deepEqual(Object.keys(HOLIDAY_ADVERTS).sort(), [...SEASON_IDS].sort());
    const days = { '2026-10-20': 'zilloween', '2026-12-12': 'glitchmas', '2026-12-25': 'glitchmas', '2026-12-26': 'new_ur', '2026-12-31': 'new_ur', '2027-01-02': 'glitchmas', '2027-03-14': 'pi_day', '2026-11-26': 'pot_luck_day', '2027-06-01': null };
    for (const [day, id] of Object.entries(days)) assert.equal(advertSeason(on(day)), id, day);
    assert.equal(advertSeason(on('2026-06-01'), { override: 'zilloween' }), 'zilloween', 'the QA override');
    assert.equal(advertSeason(on('2026-12-20'), { override: 'none' }), null);
  });

  it('has a small picture for each, in the originals\' own size', () => {
    for (const ad of all) {
      const file = new URL(`assets/sprites/subway/${ad.file}`, pub);
      assert.ok(existsSync(file), ad.file);
      assert.ok(statSync(file).size < 60_000, `${ad.file} ${statSync(file).size} bytes`);
      const b = readFileSync(file);
      const at = b.indexOf('VP8X') + 12;
      assert.deepEqual([1 + b.readUIntLE(at, 3), 1 + b.readUIntLE(at + 3, 3)], [1161, 323], ad.file);
      assert.doesNotMatch(ad.words, /[\u2013\u2014]/, ad.id);
    }
  });

  it('leaves a street without the row alone', () => {
    assert.deepEqual(hangAdverts({ layers: [] }, on('2026-12-20')), []);
    assert.deepEqual(hangAdverts(null, on('2026-12-20')), []);
    assert.equal(hangAdverts(carStreet(), on('2026-12-20')).length, 2, 'the module\'s own street too');
  });
});
