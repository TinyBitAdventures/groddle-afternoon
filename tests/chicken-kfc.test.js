/**
 * "KFC" in Local chat scares the Chickens near the speaker (report #777).
 * Source: main.js doLocalChat 1718-1720, locations/location.js scareChickens 4261-4267,
 * items/npc_chicken.js fly 820-881 (glitch-GameServerJS, CC0).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { KFC_SCARE, isKfcLine, kfcDelayMs, kfcFlies, kfcHears } from '../public/js/chicken-scare.js?v=892df30c';
import { chickenScareFeature } from '../public/js/features/chicken-scare-feature.js?v=e91040f0';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, 'public', rel), 'utf8');
const BIRD_SCALE = 0.702; // game.js ENTITY_SCALE.chicken

describe('the KFC rules', () => {
  it('a line that starts with KFC once trimmed (txt.substr(0,3) == "KFC"), in any capitals (ours)', () => {
    for (const yes of ['KFC', 'KFC!', 'KFCs are near', '  KFC ', 'KFC is coming for you', 'kfc', 'Kfc', ' kFc!', 'kfcs are near']) assert.equal(isKfcLine(yes), true, yes);
    for (const no of ['I love KFC', 'i love kfc', 'kf c', 'K F C', 'KF', '', null, undefined]) assert.equal(isKfcLine(no), false, String(no));
  });

  it('800 px from the speaker, straight line, feet to feet (config verb_radius, distanceFromPlayer)', () => {
    assert.equal(KFC_SCARE.radius, 800);
    assert.equal(kfcHears({ x: 800, y: 0 }, { x: 0, y: 0 }), true);
    assert.equal(kfcHears({ x: 801, y: 0 }, { x: 0, y: 0 }), false);
    assert.equal(kfcHears({ x: 600, y: 500 }, { x: 0, y: 0 }), true); // 781 px
    assert.equal(kfcHears({ x: 600, y: 600 }, { x: 0, y: 0 }), false); // 849 px
    assert.equal(kfcHears({ x: Number.NaN, y: 0 }, { x: 0, y: 0 }), false);
  });

  it('each one waits randInt(1,10)*100 ms', () => {
    assert.equal(kfcDelayMs(() => 0), 100);
    assert.equal(kfcDelayMs(() => 0.999), 1000);
    for (let i = 0; i < 200; i += 1) {
      const ms = kfcDelayMs();
      assert.ok(ms >= 100 && ms <= 1000 && ms % 100 === 0, String(ms));
    }
  });

  it('fly() stays put when rooked, sad or waited on; no Squawk either way', () => {
    assert.deepEqual(kfcFlies({}), { fly: true, why: 'kfc' });
    assert.equal(kfcFlies({ rooked: true }).fly, false);
    assert.equal(kfcFlies({ sad: true }).fly, false);
    assert.equal(kfcFlies({ waiting: true }).fly, false);
  });
});

describe('the feature', () => {
  function world({ shared = false, rooked = false, acting = false, remotes = {} } = {}) {
    const said = [];
    const counted = [];
    const hen = (x, extra = {}) => {
      const sprite = { x, y: 500, baseScale: BIRD_SCALE, scale: { x: BIRD_SCALE, y: BIRD_SCALE }, pivot: { y: 0 }, baseX: x, range: 100, vx: 0.5, walkPose() {} };
      if (shared) sprite._path = () => true;
      return { classId: 'npc_chicken', label: 'Chicken', classIndex: x, state: {}, sprite, ...extra };
    };
    const engine = {
      started: true,
      player: { x: 1000, y: 500 },
      interactables: [hen(1500), hen(300), hen(2000)],
      platforms: [{ x1: 0, y1: 500, x2: 6000, y2: 500 }],
      worldW: 6000,
      learnedSkills: [],
      param: () => null,
      say: (target, text) => said.push(text),
      achievement: (counter) => counted.push(counter),
      actingOn: () => acting,
      setData() {},
      query(hook, ...args) {
        if (hook === 'targetRooked') return rooked || null;
        if (hook === 'remoteAvatar') return remotes[args[0]] || null;
        return null;
      },
    };
    chickenScareFeature.onStreetClear();
    const tick = (ms = 1000 / 60) => chickenScareFeature.onTick(ms, 0, engine);
    const wait = (ms) => {
      for (let t = 0; t < ms; t += 1000 / 60) tick();
    };
    const up = () => engine.interactables.map((t) => Boolean(t.sprite._scareFlight));
    return { engine, said, counted, tick, wait, up, hen };
  }

  it('your own KFC: the Chickens within 800 px take off within a second, the far one stays', () => {
    const w = world();
    w.tick();
    assert.equal(chickenScareFeature.localChatSaid('KFC', w.engine), null, 'leaves the line to other features');
    assert.equal(chickenScareFeature.debug().kfcPending, 2);
    assert.deepEqual(w.up(), [false, false, false], 'not before the timer');
    w.wait(1050);
    assert.deepEqual(w.up(), [true, true, false]);
    assert.equal(chickenScareFeature.debug().flights, 2);
    assert.equal(chickenScareFeature.debug().kfcPending, 0);
    assert.deepEqual([w.said, w.counted], [[], []], 'no Squawk, no counter');
  });

  it('kfc in small letters scares them as KFC does, yours and another player\'s', () => {
    const w = world();
    chickenScareFeature.localChatSaid('kfc', w.engine);
    assert.equal(chickenScareFeature.debug().kfcPending, 2);
    w.wait(1200);
    assert.deepEqual(w.up(), [true, true, false]);
    const v = world({ remotes: { 7: { x: 1700, y: 700 } } });
    chickenScareFeature.localChatHeard('Kfc!', { speaker: 'Someone', playerId: 7 }, v.engine);
    assert.ok(chickenScareFeature.debug().kfcPending > 0);
  });

  it('KFC later in the line does nothing', () => {
    const w = world();
    chickenScareFeature.localChatSaid('I want KFC', w.engine);
    w.wait(1200);
    assert.deepEqual(w.up(), [false, false, false]);
  });

  it("another player's KFC scares the Chickens near their Glitch, not near you", () => {
    const w = world({ remotes: { 7: { x: 2300, y: 500 } } });
    chickenScareFeature.localChatHeard('KFC', { speaker: 'Someone', playerId: 7 }, w.engine);
    w.wait(1050);
    assert.deepEqual(w.up(), [true, false, true]);
    const gone = world();
    chickenScareFeature.localChatHeard('KFC', { speaker: 'Someone', playerId: 9 }, gone.engine);
    gone.wait(1050);
    assert.deepEqual(gone.up(), [false, false, false], 'a speaker not drawn here scares nothing');
  });

  it('rooked, sad or waited on when its turn comes: it stays put', () => {
    for (const opts of [{ rooked: true }, { acting: true }]) {
      const w = world(opts);
      chickenScareFeature.localChatSaid('KFC', w.engine);
      w.wait(1050);
      assert.deepEqual(w.up(), [false, false, false], JSON.stringify(opts));
    }
    const sad = world();
    sad.engine.interactables[0].state.crowdSadUntil = Date.now() + 60000;
    chickenScareFeature.localChatSaid('KFC', sad.engine);
    sad.wait(1050);
    assert.deepEqual(sad.up(), [false, true, false]);
  });

  it('on the shared path online it hops where it is', () => {
    const w = world({ shared: true });
    chickenScareFeature.localChatSaid('KFC', w.engine);
    w.wait(1050);
    assert.equal(chickenScareFeature.debug().hops, 2);
    assert.equal(chickenScareFeature.debug().flights, 0);
    assert.deepEqual(w.engine.interactables.map((t) => t.sprite.x), [1500, 300, 2000]);
  });

  it('leaving the street drops the timers; a Chicken gone before its turn is skipped', () => {
    const w = world();
    chickenScareFeature.localChatSaid('KFC', w.engine);
    chickenScareFeature.onStreetClear();
    assert.equal(chickenScareFeature.debug().kfcPending, 0);
    const v = world();
    chickenScareFeature.localChatSaid('KFC', v.engine);
    v.engine.interactables.splice(0, 1);
    v.wait(1050);
    assert.equal(chickenScareFeature.debug().flights, 1);
  });

  it('every Chicken counts: one of yours too', () => {
    const w = world();
    w.engine.interactables.push(w.hen(1100, { husbandryAnimal: 3 }));
    chickenScareFeature.localChatSaid('KFC', w.engine);
    w.wait(1050);
    assert.equal(w.engine.interactables[3].sprite._scareFlight, true);
  });
});

describe('the wiring', () => {
  it('your line reaches the feature after the cone of silence; theirs from hearLocalChat', () => {
    const game = read('game.js');
    const say = game.slice(game.indexOf('function sayLocalChat('), game.indexOf('function hearLocalChat('));
    assert.ok(say.indexOf("features.query('localChatRefused'") < say.indexOf("features.query('localChatSaid', typed, engine)"));
    const hear = game.slice(game.indexOf('function hearLocalChat('), game.indexOf('function finishAssistedFeatChain('));
    assert.match(hear, /features\.query\('localChatHeard', text, \{ speaker, playerId: Number\(playerId\) \|\| 0 \}, engine\);/);
  });

  it('only the realtime and chicken-scare features take the lines, and both pass them on (null)', () => {
    const dir = join(root, 'public', 'js', 'features');
    const takers = readdirSync(dir).filter((f) => f.endsWith('.js')
      && /^\s+localChat(Said|Heard)\(/m.test(readFileSync(join(dir, f), 'utf8'))).sort();
    assert.deepEqual(takers, ['chicken-scare-feature.js', 'realtime-feature.js']);
    assert.match(read('js/features/realtime-feature.js'), /localChatSaid\(text\) \{\s+session\?\.said\(text\);\s+return null;/);
  });
});
