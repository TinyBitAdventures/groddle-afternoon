/**
 * I1657: a stack let go on a worn out garden or on the open project window fills in its step's count, and gives
 * nothing until Contribute (features/street-jobs-feature.js projectTakes, projectFill and the street-job drop target).
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const catalog = JSON.parse(readFileSync(join(root, 'public/assets/content/street-jobs.json'), 'utf8'));
const saved = {};
let streetJobsFeature;
let projectApi;
let engine;
const garden = { classId: 'proto_garden_new_small' };
const JOB = 'home-proto-test';

before(async () => {
  for (const k of ['document', 'window', 'fetch']) saved[k] = globalThis[k];
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
  globalThis.fetch = async (url) => (String(url).includes('street-jobs') ? { ok: true, status: 200, json: async () => structuredClone(catalog) } : { ok: false, status: 404, json: async () => null });
  ({ streetJobsFeature, projectApi } = await import('../public/js/features/street-jobs-feature.js?v=e2883b54'));
  engine = { mode: 'solo', streetTsid: 'RH_HOME_EXT', inv: { plank: 10, earth: 500, guano: 9, wine_of_the_dead: 1 }, pc: {}, interactables: [], save() {}, setData() {}, toast() {}, query: () => null, param: () => '' };
  streetJobsFeature.restore({}, engine);
  await projectApi.ready();
  const key = Object.keys(catalog.restorations).find((k) => catalog.restorations[k].phases.some((p) => p.classTsid === 'job_cult_crop_garden_small_4'));
  assert.ok(key, 'a small garden is restored by job_cult_crop_garden_small_4');
  assert.ok(projectApi.register(JOB, { kind: 'restore', title: 'Small garden', phases: catalog.restorations[key].phases, divisor: 1 }, { target: () => garden }));
});
after(() => { for (const [k, v] of Object.entries(saved)) if (v === undefined) delete globalThis[k]; else globalThis[k] = v; });

describe('I1657: what a worn out garden takes', () => {
  it('an open step\'s item, with what it still needs and what you can give', () => {
    const open = projectApi.requirements(JOB).filter((r) => r.type === 'item' && r.open);
    assert.ok(open.length);
    for (const r of open) {
      const ask = streetJobsFeature.projectTakes(garden, r.classId, engine);
      assert.equal(ask.rid, r.id);
      assert.equal(ask.left, r.need);
      assert.equal(ask.give, Math.min(r.need, engine.inv[r.classId] || 0));
    }
    assert.equal(streetJobsFeature.projectTakes(garden, 'plank', engine).left, 16);
    assert.equal(streetJobsFeature.projectTakes(garden, 'plank', engine).give, 10);
  });

  it('not what it does not need, a step not open yet, Wine of the Dead, or for another thing', () => {
    assert.equal(streetJobsFeature.projectTakes(garden, 'guano', engine), null);
    assert.equal(streetJobsFeature.projectTakes(garden, 'wine_of_the_dead', engine), null);
    assert.equal(streetJobsFeature.projectTakes({ classId: 'proto_garden_new_small' }, 'plank', engine), null);
    for (const r of projectApi.requirements(JOB).filter((x) => x.type === 'item' && !x.open)) assert.equal(streetJobsFeature.projectTakes(garden, r.classId, engine), null, r.classId);
  });

  it('asking takes nothing out of the pack', () => {
    assert.deepEqual(engine.inv, { plank: 10, earth: 500, guano: 9, wine_of_the_dead: 1 });
    assert.deepEqual(projectApi.got(JOB), {});
  });
});
