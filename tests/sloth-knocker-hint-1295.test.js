/**
 * #1295 (I481, Groddle Calls Dec 14 B, Call #7, Austin's exact call):
 * Keep Glitch's exact Sloth refusal ("I'm busy, you fool!" / "I'm not available right now.") on the
 * Sloth itself, AND follow up with a clear player explanation (toast + activity hint + verb menu
 * footer) pointing to the Knocker on the tree.
 * Run: node --test tests/sloth-knocker-hint-1295.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import {
  SLOTH_KNOCKER_HINT,
  createResourceNode,
  harvestResourceNode,
  resourceNodeVerbs,
  slothKnockerHint,
} from '../public/js/resource-nodes.js?v=0e54e8ce';
import {
  resourceNodesFeature,
  slothRefusedFeedback,
} from '../public/js/features/resource-nodes-feature.js?v=90ad7614';
import { bindVerbMenu } from '../public/js/ui/verb-menu.js?v=d8cf0e09';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const NOW = 1_700_000_000_000;
const SKILLS = ['animalkinship_3'];

describe('#1295 (I481): Sloth refusal keeps exact Glitch line and follows up with Knocker hint', () => {
  it('SLOTH_KNOCKER_HINT uses exact item/entity wording and has no em-dashes or en-dashes', () => {
    assert.match(SLOTH_KNOCKER_HINT, /Knocker/);
    assert.match(SLOTH_KNOCKER_HINT, /tree/);
    assert.match(SLOTH_KNOCKER_HINT, /Sloth/);
    assert.match(SLOTH_KNOCKER_HINT, /Snails/);
    assert.doesNotMatch(SLOTH_KNOCKER_HINT, /[–—]/);
  });

  it('keeps Glitch exact "I\'m busy, you fool!" and "I\'m not available right now." with hint metadata', () => {
    const node = createResourceNode('npc_sloth', { now: NOW });
    const inv = { metal_rod: 2 };
    const pc = { energy: 100 };

    // Hidden in tree: exact Glitch line + Knocker hint.
    const hiddenRes = harvestResourceNode(node, inv, pc, { verbId: 'feed', skills: SKILLS, now: NOW });
    assert.equal(hiddenRes.ok, false);
    assert.equal(hiddenRes.reason, 'hidden');
    assert.equal(hiddenRes.message, "I'm not available right now.");
    assert.equal(hiddenRes.hint, SLOTH_KNOCKER_HINT);
    assert.equal(slothKnockerHint(hiddenRes), SLOTH_KNOCKER_HINT);

    const hiddenVerb = resourceNodeVerbs(node, inv, pc, { skills: SKILLS, now: NOW }).find((v) => v.id === 'feed');
    assert.equal(hiddenVerb.enabled, false);
    assert.equal(hiddenVerb.message, "I'm not available right now.");
    assert.equal(hiddenVerb.hint, SLOTH_KNOCKER_HINT);

    // Out and busy chewing a Metal Rod: exact Glitch line + Knocker hint.
    node.out = true;
    node.busyUntil = NOW + 10_000;
    const busyRes = harvestResourceNode(node, inv, pc, { verbId: 'feed', skills: SKILLS, now: NOW + 500 });
    assert.equal(busyRes.ok, false);
    assert.equal(busyRes.reason, 'busy');
    assert.equal(busyRes.message, "I'm busy, you fool!");
    assert.equal(busyRes.hint, SLOTH_KNOCKER_HINT);
    assert.equal(slothKnockerHint(busyRes), SLOTH_KNOCKER_HINT);

    const busyVerb = resourceNodeVerbs(node, inv, pc, { skills: SKILLS, now: NOW + 500 }).find((v) => v.id === 'feed');
    assert.equal(busyVerb.enabled, false);
    assert.equal(busyVerb.message, "I'm busy, you fool!");
    assert.equal(busyVerb.hint, SLOTH_KNOCKER_HINT);

    // Full or no-rod refusals do not attach the Knocker hint.
    node.busyUntil = 0;
    node.units = 0;
    const fullRes = harvestResourceNode(node, inv, pc, { verbId: 'feed', skills: SKILLS, now: NOW + 1000 });
    assert.equal(fullRes.reason, 'full');
    assert.equal(fullRes.message, "Sod off, I'm full!");
    assert.equal(slothKnockerHint(fullRes), '');
    assert.equal(slothKnockerHint({ ok: false, classTsid: 'dirt_pile', reason: 'busy', message: 'nope' }), '');
  });

  it('slothRefusedFeedback keeps Glitch exact line in Sloth speech bubble and sends toast + activity Knocker hint', () => {
    const said = [];
    const toasts = [];
    const activity = [];
    const engine = {
      say: (target, text, ms, opts) => said.push({ target, text, ms, opts }),
      toast: (text, ms) => toasts.push({ text, ms }),
      pushActivity: (text) => activity.push(text),
    };
    const target = { classId: 'npc_sloth', label: 'Sloth' };
    const entity = { classTsid: 'npc_sloth', target };

    const shownBusy = slothRefusedFeedback(engine, entity, {
      ok: false,
      classTsid: 'npc_sloth',
      reason: 'busy',
      message: "I'm busy, you fool!",
      hint: SLOTH_KNOCKER_HINT,
    });
    assert.equal(shownBusy, true);
    assert.deepEqual(said.map((s) => [s.target, s.text, s.opts?.exact]), [[target, "I'm busy, you fool!", true]]);
    assert.deepEqual(toasts.map((t) => t.text), [SLOTH_KNOCKER_HINT]);
    assert.deepEqual(activity, [SLOTH_KNOCKER_HINT]);

    // Non-busy/non-hidden refusal returns false and emits nothing.
    const ignored = slothRefusedFeedback(engine, entity, {
      ok: false,
      classTsid: 'npc_sloth',
      reason: 'full',
      message: "Sod off, I'm full!",
    });
    assert.equal(ignored, false);
    assert.equal(said.length, 1);
    assert.equal(toasts.length, 1);
    assert.equal(activity.length, 1);
  });

  describe('verb-menu disabled click emits vm-refused and surfaces exact Glitch line + Knocker follow-up', () => {
    const saved = {};
    const docListeners = new Map();

    before(() => {
      saved.document = globalThis.document;
      saved.PIXI = globalThis.PIXI;
      globalThis.PIXI = fakePixi;
      globalThis.document = {
        createElement: (t) => new FakeEl(t),
        getElementById: () => ({ hidden: true }),
        addEventListener(type, fn) {
          if (!docListeners.has(type)) docListeners.set(type, new Set());
          docListeners.get(type).add(fn);
        },
        dispatchEvent(ev) {
          for (const fn of docListeners.get(ev.type) || []) fn(ev);
        },
      };
    });

    after(() => {
      for (const k of ['document', 'PIXI']) {
        if (saved[k] === undefined) delete globalThis[k];
        else globalThis[k] = saved[k];
      }
    });

    it('bindVerbMenu dispatches vm-refused when a disabled Feed row is clicked', () => {
      const elOn = {};
      const dispatched = [];
      const row = {
        dataset: { verb: 'feed_rod', vmReason: `I'm busy, you fool! ${SLOTH_KNOCKER_HINT}` },
        classList: { toggle() {}, contains: () => false },
        closest: (sel) => (sel === '.vm-row' ? row : null),
        getAttribute: (k) => (k === 'aria-disabled' ? 'true' : null),
        hasAttribute: () => false,
        dispatchEvent(ev) { dispatched.push(ev); },
      };
      const el = {
        dataset: {},
        ownerDocument: { addEventListener() {}, defaultView: { CustomEvent: globalThis.CustomEvent } },
        addEventListener: (t, fn) => { (elOn[t] ||= []).push(fn); },
        contains: (n) => n === row || n === el,
        querySelector: () => null,
        querySelectorAll: () => [row],
      };
      bindVerbMenu(el);
      const clickEv = { target: row, detail: 0, preventDefault() {}, stopImmediatePropagation() {} };
      for (const fn of elOn.click || []) fn(clickEv);
      assert.equal(dispatched.length, 1);
      assert.equal(dispatched[0].type, 'vm-refused');
      assert.equal(dispatched[0].detail.verb, 'feed_rod');
      assert.match(dispatched[0].detail.reason, /I'm busy, you fool!/);
      assert.match(dispatched[0].detail.reason, /Use the Knocker on the tree/);
    });

    it('resourceNodesFeature verbsFor, runVerb and vm-refused keep Glitch exact line and follow up with Knocker hint', async () => {
      const said = [];
      const toasts = [];
      const activity = [];
      const registered = [];
      const slot = {};
      const engine = {
        mode: 'solo',
        PIXI: fakePixi,
        entityLayer: new Display(),
        fxLayer: new Display(),
        streetTsid: 'GA510IHD1F426DS',
        street: { tsid: 'GA510IHD1F426DS' },
        population: { resourceNodeClasses: [] },
        player: { x: 400, y: 800 },
        platforms: [{ x1: 0, y1: 800, x2: 1200, y2: 800 }],
        inv: { metal_rod: 2 },
        pc: { energy: 100, mood: 100, imagination: 0, xp: 0 },
        learnedSkills: ['animalkinship_3'],
        unlockedAchievements: [],
        param: (k) => (k === 'resdemo' ? 'npc_sloth' : null),
        placement: () => [],
        streetSlot: () => slot,
        query: () => undefined,
        register: (t) => { registered.push(t); return t; },
        unregister() {},
        say: (target, text, ms, opts) => said.push({ target, text, ms, opts }),
        toast: (text, ms) => toasts.push({ text, ms }),
        pushActivity: (text) => activity.push(text),
        setData() {},
        floatText() {},
        playSound() {},
        refreshPack() {},
        save() {},
        updateHud() {},
        achievement() {},
        grantAchievement() {},
      };

      resourceNodesFeature.onStreetClear();
      resourceNodesFeature.init(engine);
      resourceNodesFeature.onStreetEnter(engine.street, engine);
      await new Promise((r) => setTimeout(r, 10));

      const slothTarget = registered.find((t) => t.classId === 'npc_sloth');
      assert.ok(slothTarget, 'Sloth target spawned');

      // 1. Sloth hidden in tree: verbsFor footer includes exact Glitch refusal + Knocker hint.
      const hiddenVerbs = resourceNodesFeature.verbsFor(slothTarget, engine);
      assert.equal(hiddenVerbs.length, 1);
      assert.equal(hiddenVerbs[0].id, 'feed_rod');
      assert.equal(hiddenVerbs[0].enabled, false);
      assert.equal(hiddenVerbs[0].reason, `I'm not available right now. ${SLOTH_KNOCKER_HINT}`);

      // Clicking disabled Feed in the verb menu triggers vm-refused -> Sloth speaks exact line + Knocker toast/activity.
      globalThis.document.dispatchEvent(new globalThis.CustomEvent('vm-refused', { detail: { verb: 'feed_rod', reason: hiddenVerbs[0].reason } }));
      assert.deepEqual(said.map((s) => [s.target, s.text, s.opts?.exact]), [[slothTarget, "I'm not available right now.", true]]);
      assert.deepEqual(toasts.map((t) => t.text), [SLOTH_KNOCKER_HINT]);
      assert.deepEqual(activity, [SLOTH_KNOCKER_HINT]);

      // 2. Sloth out and busy munching a Metal Rod: runVerb & vm-refused both speak "I'm busy, you fool!" + Knocker hint.
      const knockerTarget = registered.find((t) => t.classId === 'sloth_knocker');
      assert.ok(knockerTarget, 'Knocker target spawned');
      resourceNodesFeature.runVerb(knockerTarget, 'knock', engine);
      resourceNodesFeature.runVerb(slothTarget, 'feed_rod', engine);
      said.length = 0;
      toasts.length = 0;
      activity.length = 0;

      const busyVerbs = resourceNodesFeature.verbsFor(slothTarget, engine);
      assert.equal(busyVerbs[0].enabled, false);
      assert.equal(busyVerbs[0].reason, `I'm busy, you fool! ${SLOTH_KNOCKER_HINT}`);

      resourceNodesFeature.runVerb(slothTarget, 'feed_rod', engine);
      assert.deepEqual(said.map((s) => [s.target, s.text, s.opts?.exact]), [[slothTarget, "I'm busy, you fool!", true]]);
      assert.deepEqual(toasts.map((t) => t.text), [SLOTH_KNOCKER_HINT]);
      assert.deepEqual(activity, [SLOTH_KNOCKER_HINT]);

      resourceNodesFeature.onStreetClear();
    });
  });
});
