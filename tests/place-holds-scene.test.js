/**
 * Lane homehold (2026-12-12): no place hold (js/instance-holds.js PLACE_HOLDS: a Party Space, the
 * birthday room) survives a trip home. A home is a scene: game.js teleportHome -> renderHomeScene
 * clears the world with no street arriving and runs no onStreetEnter, so the party's own clear (its
 * onStreetEnter on any other street) never ran and the hold came home: home read as an instance, a
 * gloomy place, and the home Chickens left for good (tests/home-animals-party-hold.test.js).
 *
 * Every scene (your home street, house, treehouse and apartment, a hall room, a visited home, a
 * race, a quest room) clears through game.js clearWorldEntities; with no street arriving it runs
 * the features' onSceneEnter (feature-host streetClear), then leavePlaceHold clears any place hold
 * still left. A game's hold (Game of Crowns, Math Mayhem, a quest room) is not a place hold and stays.
 * Run: node --test tests/place-holds-scene.test.js
 */
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PLACE_HOLDS, leavePlaceHold } from '../public/js/instance-holds.js?v=42271e32';
import { FEATURES } from '../public/js/features/index.js?v=4c4c4fc8';
import { createFeatureHost } from '../public/js/feature-host.js?v=b970334f';
import { startParty } from '../public/js/party-spaces.js?v=0973232f';
import { partySpacesFeature } from '../public/js/features/party-spaces-feature.js?v=89015062';
import { birthdayPartyFeature } from '../public/js/features/birthday-party-feature.js?v=b05524dd';
import { CROWNS_ID } from '../public/js/game-of-crowns.js?v=44ed32e6';
import { MAYHEM_ID } from '../public/js/math-mayhem.js?v=9c703611';
import { QUEST_INSTANCES_FEATURE_ID } from '../public/js/features/quest-instances-feature.js?v=d2f19a14';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const game = readFileSync(join(ROOT, 'public/game.js'), 'utf8');
const HOME = 'RH_HOME_EXT';

/** game.js function `name`'s source, up to the next top-level function. */
function fnSource(name) {
  const at = game.search(new RegExp(`\\n(async )?function ${name}\\(`));
  assert.ok(at >= 0, `game.js has ${name}`);
  const next = game.slice(at + 1).search(/\n(async )?function \w+\(/);
  return game.slice(at, next < 0 ? undefined : at + 1 + next);
}

function engineAt(tsid, hold) {
  const data = {};
  return {
    data,
    mode: 'solo',
    started: true,
    instanceHold: hold,
    streetTsid: tsid,
    street: { tsid, label: tsid, hubId: '58', hubName: 'Groddle Forest', bounds: { l: 0, r: 3000 } },
    player: { x: 100, y: -90 },
    pc: { energy: 80, mood: 50, imaginationUpgrades: [] },
    inv: {},
    interactables: [],
    homeContext: () => ({ inHome: tsid === HOME, owned: true }),
    inScene: () => false,
    transientInstance() { return Boolean(this.instanceHold); },
    query: () => null,
    param: () => null,
    setData: (k, v) => { data[k] = v; },
    save() {}, toast() {}, pushActivity() {}, playSound() {},
  };
}

/** game.js clearWorldEntities, as far as holds go: the features' clear, then leavePlaceHold for a scene. */
function clearWorld(host, engine, { arriving = false } = {}) {
  host.streetClear(engine, { arriving });
  if (!arriving) leavePlaceHold(engine);
}

describe('every place hold is clear after a home teleport', () => {
  afterEach(() => {
    partySpacesFeature.restore({});
    birthdayPartyFeature.restore({});
  });

  it('PLACE_HOLDS is the party, birthday room, hosted event, and tester lab', () => {
    assert.deepEqual([...PLACE_HOLDS].sort(), ['birthday', 'host_event', 'party', 'tester_lab']);
  });

  for (const hold of PLACE_HOLDS) {
    it(`'${hold}': the scene clear with every game feature leaves no hold`, () => {
      const host = createFeatureHost(FEATURES);
      const engine = engineAt('GLI32G3NUTD100I', hold);
      clearWorld(host, engine);
      assert.equal(engine.instanceHold, null);
      assert.deepEqual(host.caught(), []);
    });

    it(`'${hold}': leavePlaceHold alone clears it (a place hold with no onSceneEnter of its own)`, () => {
      const engine = { instanceHold: hold };
      assert.equal(leavePlaceHold(engine), true);
      assert.equal(engine.instanceHold, null);
    });

    it(`'${hold}': a street arriving keeps it (its own onStreetEnter decides there)`, () => {
      const host = createFeatureHost(FEATURES);
      const engine = engineAt('GLI32G3NUTD100I', hold);
      clearWorld(host, engine, { arriving: true });
      assert.equal(engine.instanceHold, hold);
    });
  }

  for (const hold of [CROWNS_ID, MAYHEM_ID, QUEST_INSTANCES_FEATURE_ID, 'hog-haul']) {
    it(`a game's hold ('${hold}') is not a place hold: a scene keeps it`, () => {
      const engine = { instanceHold: hold };
      assert.equal(leavePlaceHold(engine), false);
      assert.equal(engine.instanceHold, hold);
    });
  }

  it('the Party Space lets go of its hold and of being inside (onSceneEnter)', () => {
    const now = Date.now();
    const party = startParty(null, 'party_pack_toxic_moon', { now }).party;
    party.inside = true;
    party.returnTo = { tsid: 'GLI32G3NUTD100I', label: 'Somewhere', x: 1, y: -90 };
    partySpacesFeature.restore(JSON.parse(JSON.stringify({ instructionsRead: true, party })));
    const host = createFeatureHost([partySpacesFeature]);
    const engine = engineAt(party.streetTsid || 'GDOBUP8IR8E2IPH', 'party');
    host.streetClear(engine, { arriving: false });
    assert.equal(engine.instanceHold, null);
    const saved = partySpacesFeature.save();
    assert.equal(saved.party.inside, false, 'still inside the party at home');
    assert.deepEqual(saved.party.returnTo, party.returnTo, 'the way back stays');
  });

  it('the birthday room lets go of its hold and of being inside (onSceneEnter)', () => {
    birthdayPartyFeature.restore({ event: { name: 'Ann', expiresAt: Date.now() + 3_600_000, inside: true, returnTo: { tsid: 'GLI32G3NUTD100I', x: 1, y: -90 } } });
    const host = createFeatureHost([birthdayPartyFeature]);
    const engine = engineAt('GIFBDAYPARTY001', 'birthday');
    host.streetClear(engine, { arriving: false });
    assert.equal(engine.instanceHold, null);
    assert.equal(birthdayPartyFeature.save().event.inside, false, 'still inside the birthday room at home');
  });

  it('a feature that throws in onSceneEnter is reported and the rest still run', () => {
    const seen = [];
    const host = createFeatureHost([
      { id: 'bad', onSceneEnter() { throw new Error('boom'); } },
      { id: 'good', onSceneEnter() { seen.push('good'); } },
    ], { onError: () => {} });
    host.streetClear({}, { arriving: false });
    assert.deepEqual(seen, ['good']);
    assert.deepEqual(host.caught().map((c) => c.split('|')[0]), ['bad.onSceneEnter']);
  });
});

describe("game.js: every way home clears through clearWorldEntities with no street arriving", () => {
  it('clearWorldEntities runs the features clear, then leavePlaceHold when no street is arriving', () => {
    const body = fnSource('clearWorldEntities');
    assert.match(body, /features\.streetClear\(engine, \{ arriving[^}]*\}\);\s*(\/\/[^\n]*\n\s*)*if \(!arriving\) leavePlaceHold\(engine\);/);
    assert.match(game, /import \{[^}]*\bleavePlaceHold\b[^}]*\} from '\.\/js\/instance-holds\.js\?v=/);
  });

  it('only enterStreet clears with a street arriving', () => {
    const calls = [...game.matchAll(/clearWorldEntities\(\{[^}]*arriving: true[^}]*\}\)/g)];
    assert.equal(calls.length, 1);
    assert.match(fnSource('enterStreet'), /clearWorldEntities\(\{ arriving: true \}\)/);
  });

  it('the home, the house, the treehouse and your apartment draw through renderHomeScene, a scene clear', () => {
    assert.match(fnSource('renderHomeScene'), /clearWorldEntities\(\{ keepWindows: opts\.inPlace === true \}\)/);
    for (const trip of ['teleportHome', 'teleportHomeFromApartment', 'backToApartmentTrip']) {
      assert.match(fnSource(trip), /renderHomeScene\(/, `${trip} draws the home as a scene`);
    }
  });

  it('a feature scene (a hall room, a visited home, a race) and a resumed place clear the same way', () => {
    const enterScene = game.slice(game.indexOf('  enterScene(scene) {'), game.indexOf('  enterScene(scene) {') + 400);
    assert.match(enterScene, /clearWorldEntities\(\{ keepWindows: scene\.keepWindows === true \}\)/);
    assert.match(fnSource('resumeWorld'), /clearWorldEntities\(\);/);
  });
});
