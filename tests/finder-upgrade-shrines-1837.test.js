/**
 * Report #1837 (recurrence of G960/#475): Resource Finder read static finder.json and ignored
 * completed community street-upgrade overrides, so Grand Mile (GLI1BQA9PUH16A0) still appeared
 * under Shrine to Lem after its completed upgrade changed the shrine to Pot.
 *
 * Run: node --test tests/finder-upgrade-shrines-1837.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { finderCatalogWithOverrides, rankFinderStreets } from '../public/js/finder.js?v=f398e811';
import { upgradeEcologyEntry } from '../public/js/street-jobs.js?v=3b80f664';

const root = join(import.meta.dirname, '..');
const finderData = JSON.parse(readFileSync(join(root, 'public/assets/content/finder.json'), 'utf8'));
const jobsData = JSON.parse(readFileSync(join(root, 'public/assets/content/street-jobs.json'), 'utf8'));
const ecologyData = JSON.parse(readFileSync(join(root, 'public/assets/content/street-ecology.json'), 'utf8'));
const skillsSrc = readFileSync(join(root, 'public/js/skills-panel.js'), 'utf8');

describe('#1837: Resource Finder respects completed street-upgrade ecology overrides', () => {
  it('moves Grand Mile from Shrine to Lem to Shrine to Pot when upgrade option 13 is built', () => {
    const tsid = 'GLI1BQA9PUH16A0';
    const base = ecologyData.streets[tsid];
    const opt = jobsData.upgrades[tsid].options.find((o) => o.id === '13');
    assert.ok(opt, 'Grand Mile option 13 exists');
    const entry = upgradeEcologyEntry(base, opt);
    assert.equal(base.giantId, 'lem');
    assert.equal(entry.giantId, 'pot');

    const overridden = finderCatalogWithOverrides(finderData, [{
      tsid,
      giantId: entry.giantId,
      baseGiantId: base.giantId,
      counts: entry.counts,
      baseCounts: base.counts,
    }]);

    const lem = rankFinderStreets(overridden, 'shrine_lem');
    const pot = rankFinderStreets(overridden, 'shrine_pot');
    assert.equal(lem.thing.streets.some(([t]) => t === tsid), false, 'Grand Mile removed from Shrine to Lem');
    assert.equal(pot.thing.streets.some(([t]) => t === tsid), true, 'Grand Mile added to Shrine to Pot');
    // Added mining rocks from option 13 ("Mist, Flowers & Mining") also appear on Grand Mile.
    const metal = overridden.things.find((t) => t.id === 'rock_metal_1');
    const dullite = overridden.things.find((t) => t.id === 'rock_dullite_1');
    assert.ok(metal.streets.some(([t]) => t === tsid), 'Grand Mile added to Metal Rock');
    assert.ok(dullite.streets.some(([t]) => t === tsid), 'Grand Mile added to Dullite Rock');
  });

  it('handles every upgradeable street option cleanly without duplicating streets', () => {
    for (const [tsid, up] of Object.entries(jobsData.upgrades || {})) {
      const base = ecologyData.streets[tsid];
      if (!base) continue;
      for (const opt of up.options || []) {
        const entry = upgradeEcologyEntry(base, opt);
        if (!entry.giantId) continue;
        const overridden = finderCatalogWithOverrides(finderData, [{
          tsid,
          giantId: entry.giantId,
          baseGiantId: base.giantId || '',
          counts: entry.counts || {},
          baseCounts: base.counts || {},
        }]);
        const shrinesWithStreet = overridden.things
          .filter((t) => t.kind === 'Shrines' && t.streets.some(([s]) => s === tsid))
          .map((t) => t.id);
        assert.deepEqual(shrinesWithStreet, [`shrine_${entry.giantId}`], `${tsid} opt ${opt.id}`);
      }
    }
  });

  it('wires finderEcologyOverrides from street-jobs-feature into finder-feature', () => {
    const sjSrc = readFileSync(join(root, 'public/js/features/street-jobs-feature.js'), 'utf8');
    const ffSrc = readFileSync(join(root, 'public/js/features/finder-feature.js'), 'utf8');
    assert.match(sjSrc, /finderEcologyOverrides\(\)/);
    assert.match(ffSrc, /finderEcologyOverrides/);
    assert.match(ffSrc, /finderCatalogWithOverrides\(/);
  });

  it('#1842: avoids duplicate "the The" before badge names starting with "The"', () => {
    assert.match(skillsSrc, /`Needs \$\{\/\^the\\b\/i\.test\(missing\.label\) \? '' : 'the '\}\$\{missing\.label\} badge`/);
  });
});
