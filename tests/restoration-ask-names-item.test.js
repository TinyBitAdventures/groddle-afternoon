/**
 * #944 (R5): a restoration project's item asks read "Add fortitude", "Add value", "Add crystals" (the
 * archive's requirement line) and never named the item; only the icon told. Glitch's job window said
 * "We need 2 more Essences of Gandlevery" (glitch-client JobDetailsUI.as 193-198) and kept the line as
 * the icon's tooltip (JobRequirementsUI.as 244). Every item ask of the 16 restorations now names its item.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { itemAskWords } from '../public/js/street-job-asks.js?v=6f9c24ff';
import { streetJobsFeature, projectApi } from '../public/js/features/street-jobs-feature.js?v=b13510c5';
import { createToolConditionState } from '../public/js/tools.js?v=566a4559';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const catalog = JSON.parse(readFileSync(join(root, 'public/assets/content/street-jobs.json'), 'utf8'));
const label = (cls, n = 1) => {
  const m = catalog.items?.[cls];
  return m ? (n === 1 ? m.label : m.namePlural || m.label) : null;
};
const restoreAsks = [];
for (const [proto, r] of Object.entries(catalog.restorations)) {
  for (const ph of r.phases) for (const q of catalog.classes[ph.classTsid].requirements) if (q.type === 'item') restoreAsks.push({ proto, cls: ph.classTsid, q });
}

describe('#944: a restoration ask names the item it wants', () => {
  it('every item ask of the 16 restorations has the item name and plural in the catalog', () => {
    assert.equal(Object.keys(catalog.restorations).length, 16);
    assert.ok(restoreAsks.length >= 60, `${restoreAsks.length} asks`);
    const unnamed = restoreAsks.filter(({ q }) => !label(q.classId, 1) || !label(q.classId, 2)).map(({ cls, q }) => `${cls}: ${q.classId}`);
    assert.deepEqual(unnamed, []);
  });

  it('reads as Glitch: "We need N more <items>", "Done! N <items>" once given', () => {
    const q = { type: 'item', classId: 'essence_of_gandlevery', need: 2, got: 0 };
    assert.equal(itemAskWords(q, label), 'We need 2 more Essences of Gandlevery');
    assert.equal(itemAskWords({ ...q, got: 1 }, label), 'We need 1 more Essence of Gandlevery');
    assert.equal(itemAskWords({ ...q, got: 2, done: true }, label), 'Done! 2 Essences of Gandlevery');
    assert.equal(itemAskWords({ type: 'work', classId: 'pick' }, label), '');
    for (const { cls, q: r } of restoreAsks) {
      const words = itemAskWords({ ...r, need: r.num, got: 0 }, label);
      assert.ok(words.includes(label(r.classId, r.num)), `${cls} ${r.desc}: ${words}`);
    }
  });

  describe('the project window (Beryl Rock, job_cult_beryl_rock_2)', () => {
    let engine;
    const saved = {};
    before(async () => {
      for (const k of ['document', 'window', 'fetch', 'PIXI']) saved[k] = globalThis[k];
      globalThis.window = { addEventListener() {}, removeEventListener() {} };
      const body = new FakeEl('body');
      globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
      globalThis.PIXI = fakePixi;
      globalThis.fetch = async (url) => {
        const rel = String(url).split('?')[0].replace(/^\//, '');
        try {
          return { ok: true, status: 200, json: async () => JSON.parse(readFileSync(join(root, 'public', rel), 'utf8')) };
        } catch {
          return { ok: false, status: 404, json: async () => null };
        }
      };
      engine = {
        mode: 'solo', PIXI: fakePixi, entityLayer: new Display(), fxLayer: new Display(),
        streetTsid: 'RH_HOME_EXT', street: { tsid: 'RH_HOME_EXT' }, player: { x: 500, y: 800 },
        interactables: [], inv: {}, pc: { level: 1, energy: 100, mood: 100, currants: 0 }, learnedSkills: [], unlockedAchievements: [],
        param: () => null, placement: () => [], toolState: createToolConditionState(), query: () => null, register: (t) => t,
        say() {}, setData() {}, toast() {}, prompt() {}, pushActivity() {}, floatText() {}, updateHud() {}, refreshPack() {}, playSound() {},
        award() {}, save() {}, achievement() {}, grantAchievement() {},
      };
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

    it('names each item in the row and keeps "Add fortitude" as its tooltip', () => {
      assert.equal(projectApi.register('t944-beryl', {
        kind: 'restore', title: 'Beryl Rock', label: 'Beryl Rock', desc: 'This project is to create a Beryl Rock.',
        phases: [{ classTsid: 'job_cult_beryl_rock_2', order: 1, delaySeconds: 60, label: 'Beryl Rock' }], divisor: 1, rewardMultiplier: 1,
      }), true);
      projectApi.open(engine, 't944-beryl');
      const nodes = globalThis.document.body.all();
      const texts = nodes.map((n) => n.textContent || '').filter(Boolean);
      for (const want of ['We need 2 more Essences of Gandlevery', 'We need 1 more Essence of Silvertongue', 'We need 1 more Plain Crystal']) {
        assert.ok(texts.includes(want), `${want} in ${JSON.stringify(texts.slice(0, 40))}`);
      }
      assert.ok(!texts.includes('Add fortitude'), 'the archive line is no longer the row title');
      const rows = nodes.filter((n) => n.tagName === 'LI' && /\bsj-req\b/.test(n.className || ''));
      const tips = rows.map((n) => n.title || n.attrs?.title).filter(Boolean);
      assert.ok(tips.includes('Add fortitude') && tips.includes('Add value') && tips.includes('Add crystals'), JSON.stringify(tips));
    });
  });
});
