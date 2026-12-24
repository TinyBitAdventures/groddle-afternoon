/** I774: the currants ledger's past days, from the site (groddle-afternoon-site src/CurrantsHistory.php). */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { CURRANTS_KINDS } from '../public/js/currants-ledger.js?v=03a74d9a';
import { SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const ENGINE = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const skip = skipWithoutSite || (!HAS_PHP && 'no php') || (!existsSync(join(ENGINE, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)');
const at = Date.UTC(2026, 11, 20, 10);

test('each settled move reads as the right side of it, and names what it was for', { skip }, () => {
  const out = JSON.parse(execFileSync(PHP, [join(import.meta.dirname, 'fixtures/minn-accounts/currants-history.php'), ENGINE, SITE_DIR], { encoding: 'utf8' }));
  const row = (k, a, c = '', n = 0, l = '') => ({ at, k, a, c, n, l });
  assert.deepEqual(out.bought, [row('auction', -1450, 'girder', 12)]);
  assert.deepEqual(out.fee, [row('auction', -36, '', 0, 'Listing fees')]);
  assert.deepEqual(out.sale, [row('auction', 2208, 'girder', 12)]);
  assert.deepEqual(out.mine, [row('trade', -500, '', 0, 'Trade')]);
  assert.deepEqual(out.theirs, [row('trade', 500, '', 0, 'Trade')]);
  assert.deepEqual(out.box, [row('shop', -900, 'irrigator_9000', 1)]);
  assert.deepEqual(out.items, []);
  assert.deepEqual(out.unknown, [row('other', -5)]);
  assert.deepEqual(out.paid, [row('quest', 250, '', 0, 'Quest rewards'), row('quest', 100, '', 0, 'Badge rewards'), row('quest', 1360, '', 0, 'Level rewards')]);
  assert.deepEqual(out.broken, []);
});

test('the route is for the signed-in character alone, and its kinds are the ledger\'s', { skip: skipWithoutSite }, () => {
  const php = readFileSync(sitePath('src/CurrantsHistory.php'), 'utf8');
  assert.match(php, /Access::SignedIn/);
  assert.doesNotMatch(php, /\$request->(?:json|query|param|body)|INSERT |UPDATE |DELETE /);
  for (const [, k] of php.matchAll(/=> \['(\w+)', '/g)) assert.ok(CURRANTS_KINDS[k], k);
  assert.match(readFileSync(sitePath('src/Extension.php'), 'utf8'), /new CurrantsHistory\(\$minn\)/);
});
