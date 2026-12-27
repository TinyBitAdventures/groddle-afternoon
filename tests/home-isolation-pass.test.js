/**
 * A home whose owner hides their name there stays unknown to a visitor (Neighbours::accessShown), and the visit pass
 * says no more than the answer does (the two-browser run of 2026-12-26, leak 6: a stranger read "apartment:2 locked"
 * in the pass, whose claims anybody can read). The realtime server still holds that door to its setting: it is in
 * the pass sealed ("acx"), the same length whatever it says, groddle-afternoon-server home_access_seal.go opens it.
 *
 * Run: node --test tests/home-isolation-pass.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';

const skip = (!HAS_SITE && 'no groddle-afternoon-site checkout') || phpSkip('openssl');
const LOAD = `define('SRC', ${JSON.stringify(SITE_DIR)} . '/src/'); spl_autoload_register(function ($c) { $f = SRC . basename(str_replace('\\\\', '/', $c)) . '.php'; if (is_file($f)) require $f; });`;
const run = (body, input = null) => JSON.parse(execFileSync(PHP, ['-r', `${LOAD} use Groddle\\Minn\\{Neighbours, PlaceAccess, LedgerDrop, GroundNotes, HomeKinds}; $in = json_decode(stream_get_contents(STDIN), true); ${body}`], { input: JSON.stringify(input) }).toString());

const SECRET = 'a-secret-of-at-least-thirty-two-bytes';
const claims = (all, shown) => run(`echo json_encode(PlaceAccess::passClaims($in[0], $in[1], ${JSON.stringify(SECRET)}));`, [all, shown]);
const unseal = (acx) => run(`$b = base64_decode(strtr($in, '-_', '+/')); echo trim((string) openssl_decrypt(substr($b, 12, -16), 'aes-256-gcm', hash_hmac('sha256', PlaceAccess::SEAL_KEY, ${JSON.stringify(SECRET)}, true), OPENSSL_RAW_DATA, substr($b, 0, 12), substr($b, -16)));`, acx);

describe('the visit pass and a hidden home', { skip }, () => {
  const all = { house: 'knock', apartment: 'open', treehouse: 'knock', 'apartment:1': 'locked', 'model:2': 'locked', 'treehouse:1': 'knock' };
  const shown = { house: 'knock', apartment: 'open', treehouse: 'knock' };

  it('names only the settings the answer shows; the rest are sealed', () => {
    const c = claims(all, shown);
    assert.deepEqual(c.acc, { apartment: 'open' });
    assert.doesNotMatch(JSON.stringify(c), /apartment:1|model:2|locked/);
    assert.deepEqual(unseal(c.acx), { 'apartment:1': 'locked', 'model:2': 'locked' });
  });

  it('says as much with nothing hidden: the same length, never the same letters', () => {
    const none = claims(shown, shown);
    const some = claims(all, shown);
    assert.equal(none.acx.length, some.acx.length);
    assert.notEqual(none.acx, claims(shown, shown).acx);
    assert.deepEqual(Object.keys(none).sort(), ['acc', 'acx']);
  });
});

describe('the site knows a home\'s own floor (LedgerDrop)', { skip }, () => {
  it('each room of an apartment, a treehouse and a model home is its owner\'s floor, and nothing like one is', () => {
    const streets = ['APT-7', 'APT-7-1', 'TREE-7-99', 'MODEL-7-1', 'HOUSE-7-1', 'TOWER-7-0', 'MODEL-7', 'APT-7-0', 'APT-7-01', 'APT-7-100', 'APT-07', 'CABIN-7', 'APT-7-1-1', 'LA5101HF7F429V'];
    assert.deepEqual(run('echo json_encode(array_map(LedgerDrop::floorOwner(...), $in));', streets), [7, 7, 7, 7, 7, 7, 0, 0, 0, 0, 0, 0, 0, 0]);
    assert.deepEqual(run('echo json_encode(array_map(LedgerDrop::houseOwner(...), $in));', ['APT-7-1', 'MODEL-7-1', 'HOUSE-7-1']), [0, 0, 7], 'only a house is carried');
  });

  it('a note lying there is said to be in that kind of home', () => {
    assert.deepEqual(run('echo json_encode(array_map(fn ($s) => GroundNotes::placeLabel($s, [], [7 => "Ada"]), $in));', ['APT-7-1', 'TREE-7', 'MODEL-7-2', 'HOUSE-7']), ["Ada's apartment", "Ada's treehouse", "Ada's model home", "Ada's house"]);
  });
});
