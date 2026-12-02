/**
 * #850: "I have two butlers!" on the home street. The Butler feature draws its Butler when you are
 * at home on the home street and lets go of it when you are not (onTick). A trip begun on the home
 * street ends the stay at home before the street changes (engine.enter: homeState.inHome false,
 * then the loading card, then the street load). Letting go only forgot the Butler: its sprite stayed
 * drawn and clickable on the street still showing. When the trip did not go through (the stay put
 * back, the home street never cleared) the next frame drew a second Butler beside the first.
 * Now the Butler stays while the home street is still the one on screen, and letting go of it
 * takes its sprite with it, so the home street always shows one Butler, with its packages.
 * Glitch: one bag_butler per player, on its owner's home street (players/inc_butler.js 93,
 * items/bag_butler.js).
 * Run: node --test tests/butler-one-at-home-850.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

import { BUTLER, takeVisitorDelivery } from '../public/js/butler.js?v=8aebae35';
import { butlerFeature } from '../public/js/features/butler-feature.js?v=dbdb2584';
import { Display, fakePixi } from './fake-scene.js';

const HOME = 'RH_HOME_EXT';
const NOW = Date.UTC(2026, 11, 1, 3, 50);

function makeEngine() {
  const entityLayer = new Display();
  const engine = {
    started: true,
    mode: 'multiplayer',
    PIXI: fakePixi,
    entityLayer,
    groundY: 870,
    streetTsid: HOME,
    inHome: true,
    player: { x: 2192, y: 870 },
    interactables: [],
    param: (k) => (k === 'butlerart' ? 'oga' : null),
    homeContext: () => ({ inHome: engine.inHome, room: 'street', owned: true }),
    register(t) { engine.interactables.push(t); return t; },
    unregister(t) {
      engine.interactables = engine.interactables.filter((x) => x !== t);
      t?.sprite?.parent?.removeChild(t.sprite);
      if (t?.sprite && !t.sprite.destroyed) t.sprite.destroy({ children: true });
    },
    /** game.js clearWorldEntities: sprites off the stage, then the features hear it, the targets go. */
    clearStreet() {
      for (const s of [...entityLayer.children]) entityLayer.removeChild(s);
      butlerFeature.onStreetClear(engine);
      engine.interactables = [];
    },
    setData() {},
    save() {},
    say() {},
    pushActivity() {},
    playSound() {},
    mailUnread: () => 0,
  };
  return engine;
}

const tick = (engine, n = 1) => { for (let i = 0; i < n; i += 1) butlerFeature.onTick(16, 0, engine); };
const butlerTargets = (engine) => engine.interactables.filter((t) => t.classId === BUTLER.CLASS);

describe('one Butler on the home street (#850)', () => {
  const saved = {};
  before(() => {
    saved.PIXI = globalThis.PIXI;
    globalThis.PIXI = fakePixi;
  });
  after(() => {
    if (saved.PIXI === undefined) delete globalThis.PIXI;
    else globalThis.PIXI = saved.PIXI;
  });
  beforeEach(() => {
    butlerFeature._reset();
    const slice = { owned: true, introDone: true, createdAt: NOW - 86_400_000, name: 'Jeeves' };
    butlerFeature.restore(slice);
    const { st } = butlerFeature._state();
    assert.equal(takeVisitorDelivery(st, { from: 'dorrit', fromName: 'Dorrit', attachment: { classTsid: 'cherry', count: 3 }, text: 'for you', now: NOW }).ok, true);
  });

  it('a trip from the home street that does not go through leaves one Butler', () => {
    const engine = makeEngine();
    tick(engine, 3);
    assert.equal(butlerTargets(engine).length, 1, 'at home: the Butler');
    assert.equal(engine.entityLayer.children.length, 1);
    // engine.enter(<a street>) from home: the stay ends as the trip starts, the loading card fades in.
    engine.inHome = false;
    tick(engine, 20);
    // The trip failed (R46): the stay is put back and the home street was never cleared.
    engine.inHome = true;
    tick(engine, 20);
    assert.equal(engine.entityLayer.children.length, 1, 'one Butler drawn, not two');
    assert.equal(butlerTargets(engine).length, 1, 'one Butler to click');
    assert.equal(butlerFeature._state().view?.butler?.target, butlerTargets(engine)[0], 'the one drawn is the one that answers');
    assert.equal(butlerFeature._state().st.packages.length, 1, 'it keeps its package');
  });

  it('the stay ending and coming back again and again never adds a Butler', () => {
    const engine = makeEngine();
    tick(engine, 2);
    for (let i = 0; i < 4; i += 1) {
      engine.inHome = !engine.inHome;
      tick(engine, 5);
    }
    engine.inHome = true;
    tick(engine, 5);
    assert.equal(engine.entityLayer.children.length, 1);
    assert.equal(butlerTargets(engine).length, 1);
  });

  it('a trip that goes through takes the Butler with the street, and coming home brings one back', () => {
    const engine = makeEngine();
    tick(engine, 2);
    engine.inHome = false;
    tick(engine, 5);
    engine.clearStreet();
    engine.streetTsid = 'GLI2V0UN7RD1T2J';
    tick(engine, 5);
    assert.equal(engine.entityLayer.children.length, 0, 'no Butler on a world street');
    assert.equal(butlerTargets(engine).length, 0);
    // Teleport home: the stay begins with the trip, the home scene is drawn after the card.
    engine.inHome = true;
    tick(engine, 5);
    engine.clearStreet();
    engine.streetTsid = HOME;
    tick(engine, 5);
    assert.equal(engine.entityLayer.children.length, 1);
    assert.equal(butlerTargets(engine).length, 1);
    assert.equal(butlerFeature._state().st.packages.length, 1);
  });

  it('a Butler let go of while still on the stage goes with it', () => {
    const engine = makeEngine();
    tick(engine, 2);
    // Leaving the home street by a scene that keeps nothing of it (another player's home): the
    // street changes; the old Butler must not stay behind, drawn and clickable.
    engine.inHome = false;
    engine.streetTsid = 'MPH_7_street';
    tick(engine, 3);
    assert.equal(butlerTargets(engine).length, 0);
    assert.equal(engine.entityLayer.children.filter((s) => !s.destroyed).length, 0);
  });
});
