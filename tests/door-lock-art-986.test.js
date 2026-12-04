/**
 * Report #986: Corridor Two's Room 4 door draws only a padlock. Its deco,
 * door_asset_jethimadh_tower_interior_lock02, ships as CoU's _png-2x export, which holds the lock
 * layer only (tools/deco-audit/report.json: missing 0.81 vs the SWF's frame 1, which draws the door).
 * Every visible locked door of a lock deco should draw door-lock art (door + its key's keyhole).
 * Run: node --test tests/door-lock-art-986.test.js
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { doorArt } = await import(path.join(ROOT, 'public/js/door-view.js'));
const manifest = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/decos/manifest.json'), 'utf8')));
const dir = path.join(ROOT, 'public/assets/streets');

it('every visible locked door of a lock deco draws door-lock art, not a lock-only PNG', () => {
  const bad = [];
  for (const f of fs.readdirSync(dir).filter((n) => /^G.*\.json$/.test(n))) {
    const s = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    for (const d of s.doors || []) {
      if (d.hidden || !d.key_id || !/lock/.test(d.sprite || '')) continue;
      const { art, url } = doorArt(d, manifest);
      if (art !== 'lock') bad.push(`${s.label} -> ${d.connect?.label} (${d.sprite}, key ${d.key_id}): ${art}`);
      else if (!fs.existsSync(path.join(ROOT, 'public', url))) bad.push(`${url}: missing`);
    }
  }
  assert.deepEqual(bad, []);
});

it('the Jethimadh lock decos are the whole door from the SWF, not the lock-only export (deco audit)', () => {
  const verdicts = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/deco-audit/verdicts.json'), 'utf8'));
  const report = new Map(JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/deco-audit/report.json'), 'utf8')).decos.map((r) => [r.name, r]));
  for (const n of ['door_asset_jethimadh_tower_interior_lock02', 'door_asset_jethimadh_tower_interior_lock_fix2']) {
    assert.ok(verdicts.fixed[n] && !verdicts.kept[n], n);
    const r = report.get(n);
    assert.ok(r.placed > 0, `${n}: the audit counts its doors`);
    assert.ok(r.missing < 0.08, `${n}: PNG lacks ${r.missing} of the SWF's art`);
  }
});
