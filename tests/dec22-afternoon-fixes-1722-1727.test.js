/**
 * Regression tests for Dec 22 afternoon Neon fixes:
 * - #1722 (R22/R2): Trabriz Tale + 6 Kajuu wide-viewport ground-hole siblings in street-fixes.js
 * - #1727 (R59/#1006): Spinning Wheel + 3 game.js quest siblings (Phantom, Bureaucrats, Mr. Hairball)
 *   waking 1x lazy sheets via whenLoaded and guarding clip swaps with isLoaded()
 * - Online crab settle reactUntil polish in crabs-feature.js
 * - Group Hall cabinet filled-bag guard (R63/R76) via packSaleBags in group-hall-social-feature.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyStreetFixes, streetFixFor } from '../public/js/street-fixes.js?v=68034705';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

describe('#1722 Trabriz Tale & Kajuu ground-gap street fixes', () => {
  const kajuuTargets = [
    ['GHV144684H42FI4', 'T_1308788122485', 'fix_1722_trabriz_ground_backing'],
    ['GHV14CBAO352I1I', 'T_1308589170049', 'fix_1722_uppma_ground_backing'],
    ['GHV43I0BI352TG6', 'T_1308589170049', 'fix_1722_sadam_ground_backing'],
    ['GHV5B9093K42J9S', 'T_1308780325301', 'fix_1722_piyaz_ground_backing'],
    ['GHV9BF0AUJ42CLQ', 'T_1308777036538', 'fix_1722_robenaa_ground_backing'],
    ['GHVB16RSG652GJ4', 'T_1308777036538', 'fix_1722_tonga_ground_backing'],
    ['GHVE9CULH652BV2', 'T_1308777036538', 'fix_1722_pitika_ground_backing'],
  ];

  for (const [tsid, layerId, decoId] of kajuuTargets) {
    it(`applies ${decoId} cleanly and idempotently on ${tsid} (${layerId})`, () => {
      const fix = streetFixFor(tsid);
      assert.ok(fix, `expected STREET_FIXES entry for ${tsid}`);
      const street = JSON.parse(read(`public/assets/streets/${tsid}.json`));
      const layer = street.layers.find((l) => l.id === layerId);
      assert.ok(layer, `expected layer ${layerId} in ${tsid}.json`);
      const before = layer.decos.length;
      const applied = applyStreetFixes(street);
      assert.ok(applied >= 1, `expected >=1 fix applied on ${tsid}`);
      const added = layer.decos.find((d) => d.id === decoId);
      assert.ok(added, `expected ${decoId} inserted into ${layerId}`);
      assert.equal(added.z, -1, 'backing deco must sit behind layer decos at z=-1');
      assert.equal(layer.decos.length, before + 1);
      // Idempotency: second call adds 0
      assert.equal(applyStreetFixes(street), 0);
      assert.equal(layer.decos.length, before + 1);
    });
  }
});

describe('#1727 game.js lazy sheet wake & clip-switch guards (R59/#1006)', () => {
  const gameSrc = read('public/game.js');

  it('unwraps split hiresSheet sources and wakes 1x lazy sheets unconditionally in wakeGameSheets', () => {
    assert.match(gameSrc, /function gameSheetSource\(key\)[\s\S]*?source\.hiresSheet \|\| source/);
    assert.match(gameSrc, /function wakeGameSheets\(keys\)[\s\S]*?whenLoaded\(base\);\s*upgradeSource\(base,\s*SHEETS\[key\]\.url,\s*whenLoaded\)/);
    assert.match(gameSrc, /function preloadWheelSheets\(keys\)\s*\{\s*wakeGameSheets\(keys\);/);
  });

  it('guards setSpinningWheelVisual against swapping onto an unloaded 1x1 lazy placeholder', () => {
    const start = gameSrc.indexOf('function setSpinningWheelVisual(');
    const body = gameSrc.slice(start, start + 1400);
    const guardIdx = body.indexOf('if (nextBase && !isLoaded(nextBase) && curBase && isLoaded(curBase))');
    const lastPhaseIdx = body.indexOf('spinningWheelLastPhase = phase;');
    assert.ok(guardIdx > 0, 'setSpinningWheelVisual must guard unloaded lazy sheets');
    assert.ok(guardIdx < lastPhaseIdx, 'lazy guard must return before setting spinningWheelLastPhase');
  });

  it('wakes and guards the 3 direct game.js quest siblings (Phantom, Bureaucrats, Mr. Hairball)', () => {
    assert.match(gameSrc, /wakeGameSheets\(encounter\.kind === 'final' \? \['phantomAppear', 'phantomGiveHeart'\] : \['phantomAppear'\]\)/);
    assert.match(gameSrc, /const handoffBase = gameSheetSource\('phantomGiveHeart'\);[\s\S]*?!isLoaded\(handoffBase\)[\s\S]*?onLoaded\(handoffBase,/);
    assert.match(gameSrc, /wakeGameSheets\(\[`bureaucrat\$\{index\}Idle`, `bureaucrat\$\{index\}Talk`, `bureaucrat\$\{index\}Walk1`, `bureaucrat\$\{index\}Walk2`\]\)/);
    assert.match(gameSrc, /function setLegalizeBureaucratAnimation[\s\S]*?!isLoaded\(nextBase\)[\s\S]*?onLoaded\(nextBase,/);
    assert.match(gameSrc, /wakeGameSheets\(\['dustBunnyIdle', 'dustBunnyTalk'\]\)/);
    assert.match(gameSrc, /function setMrHairballAnimation[\s\S]*?!isLoaded\(nextBase\)[\s\S]*?onLoaded\(nextBase,/);
  });
});

describe('Dec 22 bonus polish: crab online settle reactUntil & Group Hall cabinet bag guard', () => {
  it('crabs-feature onSettle holds reactUntil before resume so online walkShared preserves settle pose', () => {
    const src = read('public/js/features/crabs-feature.js');
    assert.match(src, /row\.crab\.reactUntil = now\(\) \+ CRAB_RESUME_MS;\s*resume\(row\.crab, CRAB_RESUME_MS\);/);
  });

  it('group-hall-social-feature checks packSaleBags in accepts and cabinetMove to block filled bags', () => {
    const src = read('public/js/features/group-hall-social-feature.js');
    assert.match(src, /accepts: \(cls\) => \{[\s\S]*?packSaleBags[\s\S]*?Empty a bag before putting it in the group cabinet/);
    assert.match(src, /function cabinetMove[\s\S]*?packSaleBags[\s\S]*?count > empty[\s\S]*?Empty a bag before putting it in the group cabinet/);
  });
});
