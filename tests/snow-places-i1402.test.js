/** I1402: gentle snow all year on the winter quarter's street and in its homes' open air, and nowhere new. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { GENTLE, snowsAllYear } from '../public/js/snow-places.js?v=055c1b45';
import { SNOW_MODEL_STREET, SNOW_SHOW_HOMES, withSnowHome } from '../public/js/snow-homes.js?v=4369ad32';
import { buildSnowInteriors } from '../tools/model-home/build.mjs';

const file = (tsid) => JSON.parse(readFileSync(new URL(`../public/assets/streets/${tsid}.json`, import.meta.url), 'utf8'));

describe('where it snows all year (I1402)', () => {
  it('the street of model houses, its four homes, and an owner\'s home whichever house it is', () => {
    assert.ok(snowsAllYear(file(SNOW_MODEL_STREET.tsid)));
    for (const { tsid, house } of SNOW_SHOW_HOMES) {
      assert.ok(snowsAllYear(file(tsid)), tsid);
      assert.ok(snowsAllYear({ ...withSnowHome(JSON.parse(Object.values(buildSnowInteriors())[0]), house), tsid: 'RH_HOME_1' }), house);
    }
  });
  it('no other street, model home or nothing at all', () => {
    for (const tsid of ['GHV7EKEL4MA3L56', 'GM5MODELALAKOL1', 'GHV38BSD7G32CMQ']) {
      let street = null;
      try { street = file(tsid); } catch { continue; }
      assert.equal(snowsAllYear(street), false, tsid);
    }
    for (const no of [null, undefined, '', {}, { tsid: '' }]) assert.equal(snowsAllYear(no), false);
  });
  it('out of season a spell is flurries', () => assert.ok(GENTLE > 0 && GENTLE <= 0.5));
});
