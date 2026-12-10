/**
 * #1056: a Patch verb's Activity line names what it gave and took. Clearing a dead tree put 25
 * Planks in the pack but logged only "You cleared a Dead Fruit Tree. Only a Patch remains.";
 * Glitch's line (trant_*_dead.js onClearComplete 157-182, item.js buildVerbMessage 26-75) was
 * "You cleared a Dead Fruit Tree. -20 Energy +25 Planks". Digging had the same gap (Earth).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';

import { createPlot, performPlotVerb, plotVerbGains } from '../public/js/patches.js?v=63ea81b3';
import { createToolConditionState } from '../public/js/tools.js?v=8e4a8635';
import { logPlotVerb, plotVerbLogEntry } from '../public/js/features/patches-feature.js?v=fb405a4a';
import { gainLineText } from '../public/js/notify.js?v=c9d79ec5';

const ctx = (inv) => ({
  inv, pc: { energy: 100, mood: 50, xp: 0, imagination: 0, currants: 0 },
  skills: [], upgrades: [], buffs: [], toolState: createToolConditionState(), hubId: 76, now: 1_000_000, rng: () => 0,
});

function fakeEngine() {
  const gains = [];
  const plain = [];
  return {
    gains,
    plain,
    itemLabelOf: (id) => id,
    notify: { gain: (text, opts) => gains.push({ text, tokens: opts.tokens }) },
    pushActivity: (msg) => plain.push(msg),
  };
}

describe('#1056 a Patch verb logs what it gave', () => {
  it('clearing a dead tree gives 25 Planks and its line says so', () => {
    const c = ctx({ hatchet: 1 });
    const r = performPlotVerb(createPlot('trant_fruit_dead'), 'clear', c);
    assert.equal(r.ok, true);
    assert.equal(c.inv.plank, 25);
    assert.equal(plotVerbGains(r).items.plank, 25);
    const { text, tokens } = plotVerbLogEntry(r);
    const line = gainLineText(text, tokens);
    assert.match(line, /^You cleared a Dead Fruit Tree\./);
    assert.match(line, /\+25 Planks/);
    assert.match(line, new RegExp(`-${r.costs.energy} energy`));
  });

  it('digging a Patch names its Earth (and its energy)', () => {
    const c = ctx({ shovel: 1 });
    const patch = createPlot('patch');
    const r = performPlotVerb(patch, 'dig', c);
    assert.equal(r.ok, true, r.msg);
    const line = gainLineText(...Object.values(plotVerbLogEntry(r)));
    const earth = r.outputs.find((o) => o.classTsid === 'earth');
    assert.ok(earth, 'dig gives Earth with no drop');
    assert.match(line, new RegExp(`\\+${earth.qty} (Earth|Lumps of Earth)`, 'i'));
    assert.match(line, /-\d+ energy/);
  });

  it('logs the line once, as a gain (the floats stay the verb\'s own), and planting stays plain', () => {
    const e = fakeEngine();
    const r = performPlotVerb(createPlot('trant_fruit_dead'), 'clear', ctx({ hatchet: 1 }));
    logPlotVerb(e, r);
    assert.equal(e.gains.length, 1);
    assert.equal(e.plain.length, 0);
    assert.ok(e.gains[0].tokens.some((t) => t.n === 25 && t.unit === 'Planks'));
    const e2 = fakeEngine();
    logPlotVerb(e2, { ok: true, verbId: 'plant', costs: {}, outputs: [], activity: 'You planted that bean real good. Congrats!' });
    assert.deepEqual(e2.plain, ['You planted that bean real good. Congrats!']);
    assert.equal(e2.gains.length, 0);
  });

  it('online, the server-confirmed verb runs (and logs) once: the answer adds no line of its own', () => {
    const feature = readFileSync(new URL('../public/js/features/patches-feature.js', import.meta.url), 'utf8');
    const perform = feature.slice(feature.indexOf('function performVerb('), feature.indexOf('const PACK_PLANT_RADIUS'));
    assert.equal((perform.match(/logPlotVerb\(/g) || []).length, 1);
    assert.doesNotMatch(perform, /pushActivity\(result\.activity\)/);
    const shared = readFileSync(new URL('../public/js/features/shared-patches-feature.js', import.meta.url), 'utf8');
    const answered = shared.slice(shared.indexOf('function answered('), shared.indexOf('async function finishGrant('));
    assert.equal((answered.match(/runSharedVerb/g) || []).length, 1);
    assert.doesNotMatch(answered.split('runSharedVerb')[1], /pushActivity/);
    const grant = shared.slice(shared.indexOf('async function finishGrant('), shared.indexOf('async function applyLateGrant('));
    assert.doesNotMatch(grant, /pushActivity|notify\./);
  });
});
