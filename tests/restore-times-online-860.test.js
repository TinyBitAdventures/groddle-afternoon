/**
 * #860 reopened: "I've now restored the same item 2 times (barnacle pods) and I'm still not seeing the
 * Loyal Tender or Dedicated Restorationizer badges ticking up." Glitch: the player whose contribution
 * finishes a restoration becomes the item's restorer, and finishing it again counts times_restored
 * (quest.js doJobEffects 1897-1904). Online the owner's game heard home_restored before its own
 * project_reward, with no word of who finished it, so it applied the restore as someone else's (byMe
 * false: restorer wiped) and the late reward found the item live: times never counted. The realtime
 * server now names the finisher (home_restored "by"; groddle-afternoon-server home_projects.go, its
 * TestHomeRestoredNamesWhoFinishedIt), and the owner's game takes byMe from it.
 *
 * Run: node --test tests/restore-times-online-860.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Display, FakeEl, fakePixi } from './fake-scene.js';
import { createCultivationState, cultivate, depleteCultivation, restoreCultivation } from '../public/js/home-cultivation.js?v=18feef44';
import { streetJobsFeature, projectApi } from '../public/js/features/street-jobs-feature.js?v=068eb461';
import { HAS_SERVER, serverPath } from '../tools/repos.mjs';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const pc = { imagination: 1e9, level: 60, skills: ['cultivation_1', 'cultivation_2', 'cultivation_3', 'cultivation_4', 'cultivation_5'] };

describe('#860: the owner who finishes their own restore twice counts times_restored 2 online', () => {
  it('home_restored first (by me), the late project_reward a no-op: Loyal Tender reads 2', () => {
    const state = createCultivationState({ yardRight: 4 });
    const { item } = cultivate(state, pc, 'proto_barnacle_pod', 600, { now: 1, rng: () => 0 });
    let gained = 0;
    for (let n = 0; n < 2; n += 1) {
      depleteCultivation(state, item.id);
      gained += restoreCultivation(state, item.id, { byMe: true }).timesGain || 0; // home_restored, by: me
      assert.equal(restoreCultivation(state, item.id, { byMe: true }).ok, false); // project_reward: live already
    }
    assert.equal(gained, 2);
  });

  describe('projectApi.restored hands the server\'s byMe to the project\'s hook', () => {
    const saved = {};
    before(async () => {
      for (const k of ['document', 'window', 'fetch', 'PIXI']) saved[k] = globalThis[k];
      globalThis.window = { addEventListener() {}, removeEventListener() {} };
      globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
      globalThis.PIXI = fakePixi;
      globalThis.fetch = async (url) => {
        try {
          return { ok: true, status: 200, json: async () => JSON.parse(read(join('public', String(url).split('?')[0].replace(/^\//, '')))) };
        } catch {
          return { ok: false, status: 404, json: async () => null };
        }
      };
      const engine = { mode: 'solo', PIXI: fakePixi, entityLayer: new Display(), fxLayer: new Display(), streetTsid: 'HOME_7', street: { tsid: 'HOME_7' }, player: { x: 0, y: 0 }, param: () => null, query: () => null, setData() {}, save() {}, pushActivity() {}, toast() {} };
      streetJobsFeature.init(engine);
      streetJobsFeature.restore({}, engine);
      await projectApi.ready();
    });
    after(() => {
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete globalThis[k];
        else globalThis[k] = v;
      }
    });

    it('by me: byMe true; by someone else or not said: false', () => {
      const cls = Object.keys(JSON.parse(read('public/assets/content/street-jobs.json')).classes || {})[0];
      assert.ok(cls, 'a phase class');
      const seen = [];
      for (const [i, opts] of [{ byMe: true }, { byMe: false }, {}].entries()) {
        const jobId = `test-860-${i}`;
        assert.equal(projectApi.register(jobId, { title: 'Restore', phases: [{ classTsid: cls }] }, { onDone: (eng, info) => seen.push(info.byMe) }), true);
        assert.equal(projectApi.restored({}, jobId, { end: '', ...opts }), true);
      }
      assert.deepEqual(seen, [true, false, false]);
    });
  });

  it('the owner\'s game takes byMe from home_restored\'s by', () => {
    const src = read('public/js/features/home-street-mp-feature.js');
    assert.match(src, /const byMe = Number\(msg\.by\) > 0 && Number\(msg\.by\) === Number\(me\(\)\);/);
  });

  it('the realtime server names the finisher in home_restored', { skip: !HAS_SERVER && 'no groddle-afternoon-server checkout' }, () => {
    const go = readFileSync(serverPath('home_projects.go'), 'utf8');
    assert.match(go, /"t": "home_restored",[^\n]*"end": end, "by": by\}/);
  });
});
