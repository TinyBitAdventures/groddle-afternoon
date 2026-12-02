/**
 * #902: a Salmon released from a pack is one-shot, as Glitch's. salmon.js:71 createItemStack made a
 * new npc_salmon on Release, and npc_salmon.js:224 apiDelete()d it once pocketed; only a street's
 * own spawner brought Salmon back. Before the fix each release added a private Salmon with the
 * street's 10 s respawn, so 37 releases grew the school by 37.
 * Also: Heebo's Happy Accident says either a catch or a release counts (Glitch's own words).
 * Run: node --test tests/salmon-release-one-shot.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  createResourceNode,
  harvestResourceNode,
  normalizeResourceNode,
  pickReleasedSalmon,
  resourceNodeStatusLabel,
  swimmingSalmonCount,
  tickResourceNode,
} from '../public/js/resource-nodes.js?v=2c60fe77';
import { SOLO_FEATS, eventIncrements } from '../public/js/solo-feats.js?v=60dae717';

const ROOT = join(import.meta.dirname, '..');
const pocket = (node, now) => harvestResourceNode(node, {}, { energy: 50 }, { now, dayKey: 'd', rng: () => 0.5 });

describe('#902 released Salmon', () => {
  it('a pocketed released Salmon is gone for good (npc_salmon.js:224 apiDelete)', () => {
    const node = createResourceNode('npc_salmon', { seed: 'GUVH137RPTC3IJ6:release:1', now: 0, released: true });
    assert.equal(node.depleted, false);
    assert.equal(pocket(node, 1_000).ok, true);
    assert.equal(node.depleted, true);
    tickResourceNode(node, 12_000);
    assert.equal(node.depleted, true, 'it swam back 10 s after being pocketed');
    tickResourceNode(node, 24 * 3600_000);
    assert.equal(node.depleted, true);
    assert.equal(resourceNodeStatusLabel(node, 12_000), 'Gone');
  });

  it('a street\'s own Salmon still swims back after its 10 s', () => {
    const node = createResourceNode('npc_salmon', { seed: 'GUVH137RPTC3IJ6:npc_salmon:0', now: 0 });
    assert.equal(node.released, undefined);
    pocket(node, 1_000);
    assert.equal(node.respawnAt, 11_000);
    tickResourceNode(node, 11_000);
    assert.equal(node.depleted, false);
  });

  it('37 releases, each pocketed, leave the school as it was', () => {
    const rows = [0, 1, 2].map((i) => ({ classTsid: 'npc_salmon', x: i * 300, node: createResourceNode('npc_salmon', { seed: `s${i}` }) }));
    for (let i = 1; i <= 37; i++) {
      const row = { classTsid: 'npc_salmon', x: 500, node: createResourceNode('npc_salmon', { seed: `release:${i}`, released: true }) };
      rows.push(row);
      pocket(row.node, i * 1_000);
    }
    for (const row of rows) tickResourceNode(row.node, 100_000);
    assert.equal(swimmingSalmonCount(rows), 3);
    // Release brings back a pocketed street Salmon first (solo), never a released one.
    assert.equal(pickReleasedSalmon(rows, 500), null);
  });

  it('keeps the one-shot mark through a save', () => {
    const node = createResourceNode('npc_salmon', { seed: 'r', released: true });
    pocket(node, 1_000);
    const back = normalizeResourceNode(JSON.parse(JSON.stringify(node)));
    assert.equal(back.released, true);
    tickResourceNode(back, 50_000);
    assert.equal(back.depleted, true);
    // Only a Salmon takes the mark.
    assert.equal(createResourceNode('npc_firefly', { seed: 'f', released: true }).released, undefined);
  });

  it('the Pack Release makes one-shot Salmon and drops each once pocketed', () => {
    const src = readFileSync(join(ROOT, 'public/js/features/resource-nodes-feature.js'), 'utf8');
    const back = src.slice(src.indexOf('function salmonBackInWater'), src.indexOf('export function runSalmonRelease'));
    assert.match(back, /createResourceNode\('npc_salmon', \{ seed: [^\n]*, released: true \}\)/);
    const apply = src.slice(src.indexOf('function applyResult'), src.indexOf('export function slothsChewing'));
    assert.match(apply, /entity\.node\.released && entity\.node\.depleted[\s\S]{0,120}entities = entities\.filter/);
  });
});

describe('#902 Heebo\'s Happy Accident wording', () => {
  const feat = SOLO_FEATS.find((f) => f.id === 'animal_love');

  it('says a catch counts and a release counts, in Glitch\'s words', () => {
    assert.ok(feat, 'animal_love feat');
    assert.doesNotMatch(feat.what, /pocket and release a Salmon/);
    assert.match(feat.what, /catch and release salmen: a catch counts, and so does a release\./);
    assert.doesNotMatch(feat.what, /—/);
  });

  it('counts each pocket and each release one (npc_salmon.js:207, salmon.js:92)', () => {
    for (const counter of ['npc_salmon:pocket', 'salmon:release']) {
      assert.deepEqual(eventIncrements(counter).map((r) => `${r.featId}:${r.amount}`), ['animal_love:1']);
    }
  });
});
