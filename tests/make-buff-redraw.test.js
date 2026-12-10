/**
 * The Face Smelter trace (2026-12-04, chat; #951's follow-up): with the Make window open, Smelt It,
 * Dealt It ending left the count uncapped and the free-smelt note up, because the window redraws only
 * when the pack's stamp (counts, currants, whole energy, wear) changes and a buff ending changes none.
 * The Make window's stamp now also names the free-unit buffs running (game.js makePanelStamp), so it
 * is drawn again when one starts or ends. game.js's own functions run here with a fake page.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { packStamp } from '../public/js/inventory.js?v=a765eb41';
import { freeUnitBuffFor } from '../public/js/making.js?v=356b81c1';

const game = readFileSync(join(import.meta.dirname, '..', 'public/game.js'), 'utf8');
const fnSrc = (name) => {
  const at = game.indexOf(`function ${name}(`);
  assert.ok(at >= 0, name);
  return game.slice(at, game.indexOf('\n}\n', at) + 2);
};
const constSrc = (name) => {
  const at = game.indexOf(`const ${name} = `);
  assert.ok(at >= 0, name);
  return game.slice(at, game.indexOf('});\n', at) + 4);
};

function harness() {
  const buffs = new Set();
  const calls = [];
  const env = {
    inv: { metal_rock: 100 },
    pc: { currants: 10, energy: 35 },
    toolState: null,
    engine: { hasBuff: (b) => buffs.has(b) },
    packPanelStamps: {},
    activeCraftSession: null,
    isMakeOpen: () => true,
    isVendorOpen: () => false,
    isShrineOpen: () => false,
    typingIn: () => false,
    document: { getElementById: () => ({ hidden: true }) },
    features: { collect() {} },
    renderMakePanel: () => { calls.push('make'); env.packPanelStamps.make = run.makePanelStamp(); },
    refreshMakeResult: () => calls.push('result'),
    renderVendorList() {}, renderShrinePanel() {},
  };
  const names = Object.keys(env);
  const run = new Function(...names, 'packStamp', `${constSrc('FREE_UNIT_NOTES')}\n${fnSrc('makePanelStamp')}\n${fnSrc('refreshPackPanels')}\nreturn { makePanelStamp, refreshPackPanels };`)(...names.map((k) => env[k]), packStamp);
  return { buffs, calls, run };
}

describe('the Make window follows Smelt It, Dealt It and Flaming Grinder', () => {
  it('the stamp names exactly the buffs the window prices (making.js freeUnitBuffFor)', () => {
    const notes = constSrc('FREE_UNIT_NOTES');
    assert.match(notes, /smelt_it_dealt_it:/);
    assert.match(notes, /flaming_grinder:/);
    assert.equal(freeUnitBuffFor({ tool: 'smelter' }), 'smelt_it_dealt_it');
  });

  it('redraws when the buff starts and when it ends, nothing else changing', () => {
    const { buffs, calls, run } = harness();
    run.refreshPackPanels();
    assert.deepEqual(calls, ['make'], 'first draw');
    run.refreshPackPanels();
    assert.deepEqual(calls, ['make'], 'nothing changed: no redraw');
    buffs.add('smelt_it_dealt_it');
    run.refreshPackPanels();
    assert.deepEqual(calls, ['make', 'make'], 'the buff started');
    buffs.delete('smelt_it_dealt_it');
    run.refreshPackPanels();
    assert.deepEqual(calls, ['make', 'make', 'make'], 'the buff ended');
  });

  it('the recipe browser stores the same stamp (renderMakePanel)', () => {
    assert.match(fnSrc('renderMakePanel'), /packPanelStamps\.make = makePanelStamp\(\);/);
  });
});
