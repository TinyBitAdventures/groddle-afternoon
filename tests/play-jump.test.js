/**
 * The community maps' fixed jump (Austin 2026-11-29): every ?mapdraft=, ?map= and ?draft= play uses
 * the classic 142 px plain jump, whoever plays (a fresh practice character or a visit as the online
 * character, High Jumper or not), and the validator judges ledges by the same number
 * (js/builder/play-jump.js PLAY_JUMP). Mount Ashomel's first steps (94-96 px) were out of a fresh
 * practice character's 69 px reach.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PLAY_JUMP, playJumpFixed, setPlayJump } from '../public/js/builder/play-jump.js?v=a55134ee';
import { imaginationFeature } from '../public/js/features/imagination-feature.js?v=05e9669e';
import { plainApex, LEDGE_RISE } from '../public/js/builder/validate.js?v=ade5625f';
import { REACH_LIMITS, streetBuff } from '../public/js/builder/reach-graph.js?v=39abefe9';
import { startDraftPlay } from '../public/js/builder/draft-play.js?v=a3304a5c';
import { setCommunityMap } from '../public/js/community-map.js?v=b19fffb9';
import { clearStreetCache, clearStreetIndex } from '../public/js/street-loader.js?v=b8ea30df';
import { getStreetEcologyCatalog, setStreetEcologyCatalog } from '../public/js/street-ecology.js?v=fcb2cbd3';
import { communityMapZone, playBundle, MAP_DRAFT_ID } from './fixtures/builder/community-map.mjs';
import { jumpApex } from '../public/js/avatar-step.js?v=af87f39f';

describe('the community maps\' fixed jump (Austin 2026-11-29)', () => {
  const engine = (owned) => ({
    mode: 'solo',
    streetTsid: 'GZ0000000000001',
    pc: { imaginationUpgrades: [...owned], energy: 80, imagination: 100 },
    setData() {},
    param: () => null,
    inScene: () => false,
    transientInstance: () => false,
    query: () => null,
  });

  it('is the classic 142 px plain jump, and the validator judges ledges by it', () => {
    assert.equal(PLAY_JUMP, 1);
    assert.equal(Math.round(jumpApex(PLAY_JUMP) * 10) / 10, 142.5);
    assert.equal(plainApex(), jumpApex(PLAY_JUMP));
    assert.equal(LEDGE_RISE, Math.floor(jumpApex(PLAY_JUMP)) - 8);
    assert.equal(streetBuff({}).buff.jump, PLAY_JUMP);
    assert.match(REACH_LIMITS[0], /fixed jump/);
    assert.doesNotMatch(REACH_LIMITS.join(' '), /new player/);
  });

  it('a fresh character, a High Jumper III and anyone between jump PLAY_JUMP on a map or draft', () => {
    try {
      assert.equal(playJumpFixed(), false);
      assert.equal(imaginationFeature.physics(engine([])).jump, 0.7105, 'a fresh character off a map');
      setPlayJump(true);
      assert.equal(imaginationFeature.physics(engine([])).jump, PLAY_JUMP, 'a fresh character on a map');
      assert.equal(imaginationFeature.physics(engine(['jump_1'])).jump, PLAY_JUMP, 'High Jumper I');
      assert.equal(imaginationFeature.physics(engine(['jump_1', 'jump_2', 'jump_3'])).jump, PLAY_JUMP, 'High Jumper III');
    } finally {
      setPlayJump(false);
    }
  });

  it('a map that loads turns the fixed jump on; one refused leaves the player\'s own', async () => {
    const realFetch = globalThis.fetch;
    const realLocation = globalThis.location;
    const before = getStreetEcologyCatalog();
    try {
      globalThis.location = { origin: 'https://groddle.localhost' };
      globalThis.fetch = async (url) => (String(url).includes('rest-nonce') ? new Response('0123456789') : new Response('{}', { status: 404 }));
      setPlayJump(false);
      assert.deepEqual(await startDraftPlay(`?mapdraft=${MAP_DRAFT_ID}`), { refused: 'That map is not available.' });
      assert.equal(playJumpFixed(), false);
      const bundle = playBundle(communityMapZone());
      globalThis.fetch = async (url) => (String(url).includes('rest-nonce') ? new Response('0123456789') : Response.json(bundle));
      const r = await startDraftPlay(`?mapdraft=${MAP_DRAFT_ID}&street=lane`);
      assert.equal(r.kind, 'map');
      assert.equal(playJumpFixed(), true);
    } finally {
      setStreetEcologyCatalog(before);
      setPlayJump(false);
      setCommunityMap(null);
      clearStreetIndex();
      clearStreetCache();
      globalThis.fetch = realFetch;
      if (realLocation === undefined) delete globalThis.location; else globalThis.location = realLocation;
    }
  });
});
