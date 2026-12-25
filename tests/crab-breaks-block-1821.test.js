/**
 * #1672 and #1821 (Austin 2026-12-24): online, a Crab that hears the same tune twice in a row breaks
 * the Musicblock (npc_crab.js 530). The rule stays; the game now says the block is gone, in a card and
 * in Activity. Glitch only gave the crab's line.
 * Run: node --test tests/crab-breaks-block-1821.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import * as crabs from '../public/js/crabs.js?v=7cdcd1df';
import { MUSICBLOCK_CATALOG } from '../public/js/musicblocks.js?v=fcc5c313';
import { countItem, createInventory, addItem, removeItem } from '../public/js/inventory.js?v=f2b875a0';

const src = readFileSync(new URL('../public/js/features/crabs-feature.js', import.meta.url), 'utf8');
const at = src.indexOf('function onSettle(engine, row)');
const body = src.slice(at, src.indexOf('\n}\n', at) + 2);
const BLOCK = 'musicblock_goodnight_groddle';

function settle(mode, plays) {
  const memory = crabs.normalizeCrabMemory();
  let heard;
  plays.forEach((id, i) => { heard = crabs.crabHearBlock(memory, id, 1_000_000 + i * 60_000); });
  const inv = createInventory({}); addItem(inv, BLOCK, 1); addItem(inv, 'musicblock_b_brown_01', 1);
  const said = [], cards = [];
  const engine = { mode, inv, pc: { mood: 50, energy: 50, currants: 0 }, hasBuff: () => false, pushActivity: (l) => said.push(l), prompt: (c) => cards.push(c), updateHud() {}, refreshPack() {}, save() {} };
  const scope = { ...crabs, MUSICBLOCK_CATALOG, countItem, removeItem, CRABPHONES: 'crabphones', CRAB_ITEMS: { crabphones: { label: 'CrabPod Headphones' } }, CRAB_STATE_OF_MIND: 'crab_state_of_mind', loseMood() {}, gainMetabolic: () => 0, grantMoodXp: () => 0, noteCurrants() {}, live: () => false, radioQuestCard() {} };
  new Function(...Object.keys(scope), `let last; ${body}; return onSettle;`)(...Object.values(scope))(engine, { heard, crab: null });
  return { inv, said, cards, heard };
}

describe('a Crab that breaks a Musicblock says so', () => {
  it('online, the same tune twice in a row: the block goes, a card and Activity name it', () => {
    const r = settle('multiplayer', [BLOCK, BLOCK]);
    assert.equal(r.heard.outcome, 'repeat');
    assert.equal(countItem(r.inv, BLOCK), 0);
    assert.equal(r.cards.length, 1);
    assert.match(r.cards[0].text, /Musicblock GNG/);
    assert.match(r.cards[0].text, /will not come back/);
    assert.ok(r.said.includes(r.cards[0].text));
  });
  it('a tune in between keeps the block, with no card', () => {
    const r = settle('multiplayer', [BLOCK, 'musicblock_b_brown_01', BLOCK]);
    assert.equal(countItem(r.inv, BLOCK), 1);
    assert.equal(r.cards.length, 0);
  });
  it('solo keeps the block, so says nothing more', () => {
    const r = settle('solo', [BLOCK, BLOCK]);
    assert.equal(countItem(r.inv, BLOCK), 1);
    assert.equal(r.cards.length, 0);
  });
});
