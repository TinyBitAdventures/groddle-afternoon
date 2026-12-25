/**
 * #1242 (root R41): Camera Mode was refused in a Party Space. camera-mode-feature blocked() refused
 * any engine.instanceHold its feature did not allow through cameraHoldAllowed; the birthday room and
 * quest rooms answered it, party-spaces-feature never did, so C in a party only clicked and toasted
 * "You can't use Camera Mode right now." Glitch refused Camera Mode only with no location or a
 * no_camera_mode one (TSFrontController.as maybeStartCameraManUserMode 2064-2078), and GSJS never
 * sets that flag on a party space.
 *
 * Now js/instance-holds.js holdAllowsCamera decides: a place hold (PLACE_HOLDS: a Party Space, the
 * birthday room) lets Camera Mode in unless its feature answers false, and a game's hold (Game of
 * Crowns, Math Mayhem, Hog Haul, a quest room) keeps it out unless its feature answers true. The
 * Party Space also answers for its own hold, as the birthday room does. A census of every hold the
 * features set makes a new hold choose a side here.
 * Run: node --test tests/camera-hold-answers-1242.test.js
 */
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const listeners = {};
globalThis.window ||= { addEventListener: (t, fn) => { (listeners[t] ||= []).push(fn); }, removeEventListener() {} };

const holds = await import('../public/js/instance-holds.js?v=42271e32');
const { cameraModeFeature: F } = await import('../public/js/features/camera-mode-feature.js?fresh=1242');
const { FEATURES } = await import('../public/js/features/index.js?v=efe9ef83');
const { createFeatureHost } = await import('../public/js/feature-host.js?v=b970334f');
const { PARTY_SPACES, startParty } = await import('../public/js/party-spaces.js?v=0973232f');
const { partySpacesFeature } = await import('../public/js/features/party-spaces-feature.js?v=42771b59');
const { birthdayPartyFeature } = await import('../public/js/features/birthday-party-feature.js?v=48bdcaf8');
const { CROWNS_ID } = await import('../public/js/game-of-crowns.js?v=44ed32e6');
const { MAYHEM_ID } = await import('../public/js/math-mayhem.js?v=9c703611');
const { QUEST_INSTANCES_FEATURE_ID } = await import('../public/js/features/quest-instances-feature.js?v=23678cdd');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FEATURE_DIR = join(ROOT, 'public/js/features');

/** Camera Mode's answer under each hold, with no feature answering (null). */
const CAMERA_WITH_NO_ANSWER = {
  party: true,
  birthday: true,
  host_event: true,
  tester_lab: true,
  [CROWNS_ID]: false,
  [MAYHEM_ID]: false,
  'hog-haul-mp': false,
  [QUEST_INSTANCES_FEATURE_ID]: false,
};

/** Every hold a feature sets (engine.instanceHold = X), with its constant resolved in that file. */
function holdCensus() {
  const found = new Map();
  for (const file of readdirSync(FEATURE_DIR).filter((f) => f.endsWith('.js'))) {
    const src = readFileSync(join(FEATURE_DIR, file), 'utf8');
    for (const m of src.matchAll(/engine\.instanceHold = ([^;]+);/g)) {
      for (const part of m[1].split(/[?:]/).map((s) => s.trim())) {
        if (!part || part === 'null' || /===|street\.hold/.test(part)) continue;
        let value = /^'[^']+'$/.test(part) ? part.slice(1, -1) : null;
        if (!value) {
          const known = { CROWNS_ID, MAYHEM_ID, QUEST_INSTANCES_FEATURE_ID }[part];
          const local = src.match(new RegExp(`const ${part} = '([^']+)'`))?.[1];
          value = known || local;
        }
        assert.ok(value, `${file}: resolve the hold ${part}`);
        found.set(value, file);
      }
    }
  }
  return found;
}

const data = {};
const toasts = [];
function partyEngine(host, party) {
  const tsid = PARTY_SPACES[party.template].streetTsid;
  return {
    mode: 'solo',
    started: true,
    instanceHold: 'party',
    streetTsid: tsid,
    street: { tsid, label: 'Party', hubId: '58', bounds: { l: 0, r: 3000 } },
    player: { x: 100, y: -90 },
    pc: { energy: 80, mood: 50, imaginationUpgrades: [] },
    inv: {},
    interactables: [],
    learnedSkills: [],
    homeContext: () => ({ inHome: false, owned: false }),
    inScene: () => false,
    transientInstance() { return Boolean(this.instanceHold); },
    // game.js busy({ ignoreInstance: true }): a place hold is not busy (instance-holds holdKeepsBusy).
    busy({ leaving = false, ignoreHold = false } = {}) { return !ignoreHold && holds.holdKeepsBusy(this.instanceHold, { leaving }); },
    acting: () => false,
    query(hook, ...args) { return host.query(hook, ...args); },
    param: () => null,
    setData: (k, v) => { data[k] = v; },
    setCameraLook() {},
    save() {}, pushActivity() {}, playSound() {},
    toast: (m) => toasts.push(m),
  };
}

const press = (key) => {
  const e = { key, target: null, shiftKey: false, metaKey: false, ctrlKey: false, altKey: false, repeat: false, preventDefault() {}, stopImmediatePropagation() {} };
  for (const fn of listeners.keydown || []) fn(e);
};

describe('#1242 Camera Mode in a Party Space', () => {
  afterEach(() => {
    if (data.cameraMode === '1') press('c');
    partySpacesFeature.restore({});
    birthdayPartyFeature.restore({});
  });

  it('C opens Camera Mode inside a live Party Space, with every feature asked', () => {
    const party = startParty(null, 'party_pack_toxic_moon', { now: Date.now() }).party;
    party.inside = true;
    partySpacesFeature.restore(JSON.parse(JSON.stringify({ instructionsRead: true, party })));
    const host = createFeatureHost(FEATURES);
    const engine = partyEngine(host, party);
    F.init(engine);
    toasts.length = 0;
    press('c');
    assert.deepEqual(toasts, [], 'no refusal toast');
    assert.equal(data.cameraMode, '1');
  });

  it('the Party Space answers for its own hold, as the birthday room does', () => {
    const party = startParty(null, 'party_pack_toxic_moon', { now: Date.now() }).party;
    party.inside = true;
    partySpacesFeature.restore(JSON.parse(JSON.stringify({ instructionsRead: true, party })));
    const engine = partyEngine(createFeatureHost([]), party);
    assert.equal(partySpacesFeature.cameraHoldAllowed(engine), true);
    engine.instanceHold = CROWNS_ID;
    assert.equal(partySpacesFeature.cameraHoldAllowed(engine), null, 'only its own hold');
    engine.instanceHold = 'party';
    engine.streetTsid = 'GLI32G3NUTD100I';
    assert.equal(partySpacesFeature.cameraHoldAllowed(engine), null, 'only on its own street');
  });
});

describe('#1242 every hold has a camera answer', () => {
  it('the census of holds the features set is the table here (a new hold must choose)', () => {
    assert.deepEqual([...holdCensus().keys()].sort(), Object.keys(CAMERA_WITH_NO_ANSWER).sort());
  });

  it('PLACE_HOLDS are the holds that allow the camera with no answer', () => {
    const allow = Object.entries(CAMERA_WITH_NO_ANSWER).filter(([, v]) => v).map(([k]) => k).sort();
    assert.deepEqual([...holds.PLACE_HOLDS].sort(), allow);
  });

  for (const [hold, open] of Object.entries(CAMERA_WITH_NO_ANSWER)) {
    it(`'${hold}': ${open ? 'allowed unless its feature says no' : 'refused unless its feature says yes'}`, () => {
      assert.equal(holds.holdAllowsCamera(hold, null), open);
      assert.equal(holds.holdAllowsCamera(hold, undefined), open);
      assert.equal(holds.holdAllowsCamera(hold, false), false);
      assert.equal(holds.holdAllowsCamera(hold, true), true);
    });
  }

  it('no hold: nothing to allow (Camera Mode checks the hold only when there is one)', () => {
    assert.equal(holds.holdAllowsCamera(null, true), false);
    assert.equal(holds.holdAllowsCamera('', null), false);
  });

  it('camera-mode-feature asks holdAllowsCamera, not the bare answer', () => {
    const cam = readFileSync(join(FEATURE_DIR, 'camera-mode-feature.js'), 'utf8');
    assert.match(cam, /holdAllowsCamera\(engine\.instanceHold, engine\.query\?\.\('cameraHoldAllowed', engine\)\)/);
  });
});
