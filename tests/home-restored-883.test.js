/**
 * #883 (Austin 2026-12-01: "a visitor's restore shows for everyone at once, like Glitch"). In Glitch a
 * finished restoration put the item back in the location at once, for everyone there, owner online or
 * not (GameServerJS quest.js doJobEffects 1871-1890). Before: only the absent owner was owed
 * home_restored, the visitors on the street kept seeing the Dirt Pile, and two hours on the same job
 * could be restored again for free.
 *
 * Now (server home_restored_site.go): the realtime server picks the end item once (choose_one, from
 * data/projects.json restorations `ends`, written by tools/build-realtime-projects.mjs), asks the site
 * to write it to the owner's home (src/HomeRestored.php, kept until the stored save has it, applied on
 * every read of the save, so visitors see it and no new restoration is signed for it), then tells
 * everyone at the home home_refresh "home"; the owner's game applies home_restored with that same end.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cultivationDef, restoreCultivation } from '../public/js/home-cultivation.js?v=acb16b09';
import { HAS_SERVER, HAS_SITE, SITE_DIR, serverPath } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const skipSite = !HAS_SITE ? 'no groddle-afternoon-site checkout' : !HAS_PHP ? 'no php' : false;

function php(body) {
  const code = `require ${JSON.stringify(SITE_DIR)} . "/src/HomeRestored.php"; use Groddle\\Minn\\HomeRestored; ${body}`;
  return JSON.parse(execFileSync(PHP, ['-r', code]).toString());
}

describe('#883 the owner\'s game restores with the end item the server chose', () => {
  it('restoreCultivation takes opts.endClass when it is one of the proto\'s end items', () => {
    const ends = cultivationDef('proto_metal_rock').endItems;
    assert.ok(ends.length > 1);
    const fresh = () => ({ items: [{ id: 12, protoClass: 'proto_metal_rock', endClass: ends[0], depleted: true, cycle: 1, wear: 9, lifeSteps: 1 }] });
    const st = fresh();
    const r = restoreCultivation(st, 12, { byMe: false, endClass: ends[2], rng: () => 0 });
    assert.equal(r.ok, true);
    assert.equal(st.items[0].endClass, ends[2]);
    assert.equal(st.items[0].depleted, undefined);
    assert.equal(st.items[0].lifeSteps, 2);
    // Not one of its end items: choose_one as before.
    const other = fresh();
    restoreCultivation(other, 12, { byMe: false, endClass: 'apple', rng: () => 0 });
    assert.equal(other.items[0].endClass, ends[0]);
  });

  it('home_restored hands its end to the project\'s hook, and the hook to finishRestore', () => {
    assert.match(read('public/js/features/home-street-mp-feature.js'), /projectApi\.restored\(engine, String\(msg\.job \|\| ''\), \{ end: typeof msg\.end === 'string' \? msg\.end : '', byMe \}\)/);
    const jobs = read('public/js/features/street-jobs-feature.js');
    assert.match(jobs, /restored\(engine, wire, \{ end = '', byMe = false \} = \{\}\) \{/);
    assert.match(jobs, /byMe: byMe === true, end \}\);/);
    const homes = read('public/js/features/homes-feature.js');
    assert.match(homes, /finishRestore\(eng, item\.id, jobId, st, \{ byMe: info\?\.byMe !== false, endClass: info\?\.end \}\)/);
    assert.match(homes, /restoreCultivation\(st, id, \{ now: Date\.now\(\), byMe, timesBest, endClass \}\)/);
  });

  it('the realtime server\'s restorations carry each proto\'s end items', { skip: !HAS_SERVER && 'no groddle-afternoon-server checkout' }, () => {
    const data = JSON.parse(readFileSync(serverPath('data', 'projects.json'), 'utf8'));
    for (const [proto, row] of Object.entries(data.restorations)) {
      assert.deepEqual(row.ends, [...cultivationDef(proto).endItems], proto);
    }
  });
});

describe('#883 the site keeps a finished home project until the owner\'s save has it', { skip: skipSite }, () => {
  it('takes only a job that names the owner, its yard and a proto, or a Tower floor', () => {
    const out = php(`echo json_encode([
      HomeRestored::parse(['owner' => 7, 'job' => 'h7-c-1', 'kind' => 'restore', 'proto' => 'proto_metal_rock', 'yard' => 'street', 'end' => 'rock_metal_2']),
      HomeRestored::parse(['owner' => 8, 'job' => 'h7-c-1', 'kind' => 'restore', 'proto' => 'proto_metal_rock', 'yard' => 'street', 'end' => '']),
      HomeRestored::parse(['owner' => 7, 'job' => 'y7-c-1', 'kind' => 'restore', 'proto' => 'proto_metal_rock', 'yard' => 'street', 'end' => '']),
      HomeRestored::parse(['owner' => 35, 'job' => 'tz-3', 'kind' => 'tower', 'floor' => 3]),
      HomeRestored::parse(['owner' => 35, 'job' => 'tz-3', 'kind' => 'tower', 'floor' => 4]),
    ]);`);
    assert.deepEqual(out[0], { job: 'h7-c-1', owner: 7, kind: 'restore', proto: 'proto_metal_rock', yard: 'street', end: 'rock_metal_2', floor: 0 });
    assert.equal(out[1], null);
    assert.equal(out[2], null);
    assert.equal(out[3].floor, 3);
    assert.equal(out[4], null);
  });

  it('applies it to a read of the save as the owner\'s game would, and lets it go once the save has it', () => {
    const out = php(`
      $state = json_decode('{"systems":{"features":{"homes":{"cult":{"items":[{"id":12,"protoClass":"proto_metal_rock","endClass":"rock_metal_1","depleted":true,"cycle":1,"wear":40,"lifeSteps":1,"restorer":true}]}},"home-tower":{"built":true,"floors":2,"expanding":true,"expansion":{"got":{}}}}}}');
      $row = ['job' => 'h7-c-1', 'kind' => 'restore', 'end' => 'rock_metal_3', 'floor' => 0, 'at' => 1700000000000];
      $first = HomeRestored::applyRow($state, $row);
      $item = $state->systems->features->homes->cult->items[0];
      $again = HomeRestored::applyRow($state, $row);
      $tower = HomeRestored::applyRow($state, ['job' => 't7-3', 'kind' => 'tower', 'end' => '', 'floor' => 3, 'at' => 0]);
      $towerAgain = HomeRestored::applyRow($state, ['job' => 't7-3', 'kind' => 'tower', 'end' => '', 'floor' => 3, 'at' => 0]);
      $later = json_decode('{"systems":{"features":{"homes":{"cult":{"items":[{"id":12,"protoClass":"proto_metal_rock","depleted":true,"cycle":2}]}}}}}');
      echo json_encode(['first' => $first, 'item' => $item, 'again' => $again, 'tower' => $tower, 'floors' => $state->systems->features->{'home-tower'}->floors, 'expanding' => $state->systems->features->{'home-tower'}->expanding, 'towerAgain' => $towerAgain, 'later' => HomeRestored::applyRow($later, $row)]);
    `);
    assert.equal(out.first, 'applied');
    assert.deepEqual(out.item, { id: 12, protoClass: 'proto_metal_rock', endClass: 'rock_metal_3', cycle: 1, wear: 0, lifeSteps: 2, placedAt: 1700000000000 });
    // The save (here: the copy it was applied to) has it now: the row can go.
    assert.equal(out.again, 'stale');
    assert.equal(out.tower, 'applied');
    assert.equal(out.floors, 3);
    assert.equal(out.expanding, false);
    assert.equal(out.towerAgain, 'stale');
    // Worn out again since (a later cycle): that row is long past.
    assert.equal(out.later, 'stale');
  });

  it('every read of a save has it, the realtime server\'s call is signed, and its table is declared', () => {
    const n = readFileSync(join(SITE_DIR, 'src/Neighbours.php'), 'utf8');
    assert.match(n, /return is_object\(\$state\) \? HomeRestored::apply\(\$db, \$id, \$state\) : null;/);
    const h = readFileSync(join(SITE_DIR, 'src/HomeRestored.php'), 'utf8');
    assert.match(h, /ServiceCall::verify\(\$request->header\(ServiceCall::HEADER\), 'POST', self::ROUTE, \$request->body, \$secret, time\(\)\)/);
    assert.match(h, /INSERT IGNORE INTO/);
    assert.match(readFileSync(join(SITE_DIR, 'src/Extension.php'), 'utf8'), /new HomeRestored\(\$minn\)/);
    const manifest = JSON.parse(readFileSync(join(SITE_DIR, 'minn.json'), 'utf8'));
    assert.ok(manifest.tables.groddle_home_restored.includes('PRIMARY KEY  (job)'));
  });
});
