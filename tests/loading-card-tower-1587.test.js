/**
 * #1587a: the loading card of an apartment tower street shows the restored tower once it is restored
 * (Sabudana Drama, Gregarious Grange). Each tower street has a second strip rendered in its restored look
 * (tools/loading-strips/build.mjs STRIP_LOOKS), and game.js resolveLoadingStrip picks it by the word the
 * street itself is drawn from (features/apartment-tower-restore-feature.js apartmentTowerRestored).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STRIP_LOOKS, stripMap } from '../tools/loading-strips/build.mjs';
import { TOWER_RESTORES } from '../public/js/apartment-tower-restore.js?v=a0b3924b';
import { apartmentTowerRestoreFeature as towerFeature } from '../public/js/features/apartment-tower-restore-feature.js?v=4da4e355';

const pub = join(dirname(fileURLToPath(import.meta.url)), '../public');
const game = readFileSync(join(pub, 'game.js'), 'utf8');
const map = JSON.parse(readFileSync(join(pub, 'assets/content/loading-images.json'), 'utf8'));

/** The source of one top-level function of game.js. */
function fnSource(name) {
  const at = game.indexOf(`\nfunction ${name}(`);
  assert.ok(at >= 0, name);
  return game.slice(at, game.indexOf('\n}\n', at) + 2);
}

/** game.js's card lookup over the shipped map, with `features` answering as given. */
function cardLookup(features) {
  const src = ['tsidAliases', 'resolveLoadingStrip', 'stripInLook'].map(fnSource).join('\n');
  return new Function('loadingImageMap', 'features', `${src}\nreturn resolveLoadingStrip;`)(map, features);
}

const SABUDANA = TOWER_RESTORES.sabudana.street;
const GREGARIOUS = TOWER_RESTORES.gregarious.street;

describe('#1587a the tower streets have a restored loading strip', () => {
  it('each tower street names its restored strip, and the pictures are there and new', () => {
    assert.deepEqual(Object.keys(STRIP_LOOKS).sort(), Object.values(TOWER_RESTORES).map((r) => r.street).sort());
    assert.deepEqual(map, stripMap());
    for (const r of Object.values(TOWER_RESTORES)) {
      const row = map[r.street];
      assert.deepEqual(row.restored, {
        tower: r.tower,
        local: `assets/loading-strips/${r.street}.restored.webp`,
        far: `assets/loading-strips/${r.street}.restored.far.webp`,
      });
      for (const f of [row.restored.local, row.restored.far]) assert.ok(existsSync(join(pub, f)), f);
      assert.notDeepEqual(readFileSync(join(pub, row.restored.local)), readFileSync(join(pub, row.local)), `${r.street}: a different picture`);
    }
    // Only the tower streets.
    assert.deepEqual(Object.keys(map).filter((t) => map[t].restored).sort(), [GREGARIOUS, SABUDANA].sort());
  });
});

describe('#1587a the card picks the strip by the tower\'s word', () => {
  it('restored: the restored strip (its own day sky); not restored or unknown: the street\'s own strip', () => {
    for (const answer of [true, false, null, undefined]) {
      const asked = [];
      const resolve = cardLookup({ query: (hook, id) => (asked.push([hook, id]), answer) });
      for (const [tsid, tower] of [[SABUDANA, 'sabudana'], [GREGARIOUS, 'gregarious'], ['L' + GREGARIOUS.slice(1), 'gregarious']]) {
        const row = map[tsid.replace(/^L/, 'G')];
        const got = resolve(tsid);
        if (answer === true) assert.deepEqual(got, { local: row.restored.local, tsid: row.tsid, far: row.restored.far, day: row.day }, tsid);
        else assert.equal(got.local, row.local, `${tsid} with ${answer}`);
        assert.deepEqual(asked.at(-1), ['apartmentTowerRestored', tower]);
      }
    }
    // Any other street: its strip, and no question asked.
    const resolve = cardLookup({ query: () => assert.fail('asked about a street with no other look') });
    assert.equal(resolve('GCR101UN0NJ1QPQ').local, map.GCR101UN0NJ1QPQ.local);
    assert.equal(resolve('GNOSUCHSTREET'), null);
  });

  it('solo: the feature the street is drawn by answers (QA &aptrestored= shows both ways)', () => {
    for (const [qa, want] of [['all', true], ['sabudana', true], ['gregarious', false], ['none', false]]) {
      const engine = { mode: 'solo', param: (k) => (k === 'aptrestored' ? qa : null), query: () => null };
      towerFeature.init(engine);
      const resolve = cardLookup({ query: (hook, id) => towerFeature[hook]?.(id) ?? null });
      const row = map[SABUDANA];
      assert.equal(resolve(SABUDANA).local, want ? row.restored.local : row.local, `aptrestored=${qa}`);
    }
  });

  it('online: the world\'s word (project built on the street, tower started) picks the restored strip', () => {
    let built = 'restored';
    const client = { me: { aptTowers: ['sabudana'] }, on() {} };
    const engine = { mode: 'multiplayer', param: () => null, query: (hook) => (hook === 'realtimeClient' ? client : hook === 'streetUpgradeOn' ? built : null) };
    towerFeature.init(engine);
    const resolve = cardLookup({ query: (hook, id) => towerFeature[hook]?.(id) ?? null });
    assert.equal(resolve(SABUDANA).local, map[SABUDANA].restored.local);
    built = '';
    assert.equal(resolve(SABUDANA).local, map[SABUDANA].local);
  });
});
