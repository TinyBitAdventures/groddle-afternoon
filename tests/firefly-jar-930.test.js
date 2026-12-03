/**
 * #930 (Austin's call 2026-12-03): Glitch's Firefly Jar. It is opened from the pack, the whistle
 * (FIREFLY_WHISTLE_1/2/3) costs 5 energy a second, the Fireflies already inside escape onto the street
 * and stay there, and the ones near are drawn in over time until the jar is full, 12 s pass, energy is
 * at 10 or less, or none are near. The Firefly itself has no one-tap verb any more.
 *
 * Source: glitch-GameServerJS items/firefly_jar.js verbs.open 129-236, addFirefly 237-262, endAttract
 * 281-304, onAttract 362-415, removeFirefly 444-470; items/npc_firefly.js attractTo 248-259,
 * escaping_onEnter 261-288, wandering_onMsg player_enter 440-443.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  FIREFLY_JAR_MAX,
  JAR_LINES,
  JAR_RULES,
  WHISTLE_SOUNDS,
  escapeTarget,
  jarAdd,
  jarEnd,
  jarOpenConditions,
  jarRelease,
  jarTick,
  openJar,
  thinReleased,
} from '../public/js/firefly-jar.js?v=6373d351';
import { getResourceNodeDef, harvestResourceNode, createResourceNode } from '../public/js/resource-nodes.js?v=0b42a934';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const JAR_JS = join(root, '..', 'glitch-GameServerJS', 'items', 'firefly_jar.js');

/** Run a whole whistle the way the feature does: open, then one tick a second. */
function whistle({ inside = 0, energy = 100, near = () => 1, arrive = () => 0 } = {}) {
  const open = openJar(inside, { rng: () => 0 });
  const s = open.session;
  let e = energy - open.energy;
  for (const _ of open.releaseAt) jarRelease(s);
  const ticks = [];
  for (let k = 0; k < 30 && s.capturing; k += 1) {
    for (let i = 0; i < arrive(k); i += 1) jarAdd(s);
    const out = jarTick(s, { energy: e, near: near(k) });
    e -= out.energy;
    ticks.push(out);
    if (out.end) jarEnd(s);
  }
  return { open, s, energy: e, ticks };
}

describe('opening the jar (verbs.open)', () => {
  it('is refused without the badge, while open, at 20 energy or less, or with no Firefly near', () => {
    const ok = { achievements: ['firefly_whistling'], energy: 50, near: 1 };
    assert.deepEqual(jarOpenConditions(ok), { state: 'enabled' });
    assert.equal(jarOpenConditions({ ...ok, achievements: [] }).reason, JAR_LINES.badge);
    assert.equal(jarOpenConditions({ ...ok, capturing: true }).reason, 'It is already open.');
    assert.equal(jarOpenConditions({ ...ok, energy: 20 }).reason, "You don't have enough energy to do that.");
    assert.equal(jarOpenConditions({ ...ok, near: 0 }).reason, 'There are no Fireflies nearby.');
  });

  it('whistles one of the three whistles (not the Butterfly song) and costs 5 energy', () => {
    for (const r of [0, 0.4, 0.99]) assert.ok(WHISTLE_SOUNDS.includes(openJar(0, { rng: () => r }).sound));
    assert.deepEqual([...WHISTLE_SOUNDS], ['FIREFLY_WHISTLE_1', 'FIREFLY_WHISTLE_2', 'FIREFLY_WHISTLE_3']);
    assert.equal(openJar(0).energy, 5);
    for (const k of WHISTLE_SOUNDS) assert.ok(existsSync(join(root, 'public', 'assets', 'audio', 'sfx', `${k}.mp3`)), k);
  });

  it('lets every Firefly inside out, one each 0.3 s, and says so', () => {
    const open = openJar(5);
    assert.deepEqual(open.releaseAt, [0, 300, 600, 900, 1200]);
    assert.ok(open.msgs.includes('5 Fireflies escaped!'));
    assert.deepEqual(openJar(1).msgs.at(-1), '1 Firefly escaped!');
    assert.equal(openJar(0).msgs.length, 1);
    // Five out, then the one near goes in: the jar holds 1, not 6 (the trace's case).
    const { s } = whistle({ inside: 5, arrive: (k) => (k === 1 ? 1 : 0), near: (k) => (k < 2 ? 1 : 0) });
    assert.equal(s.flies, 1);
  });
});

describe('the whistle (onAttract, once a second)', () => {
  it('costs 5 energy a second from the second tick, and stops after 12 s', () => {
    const { ticks, energy, s } = whistle({ energy: 100 });
    assert.equal(ticks.length, 12);
    assert.deepEqual(ticks.map((t) => t.energy), [0, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5]);
    assert.equal(ticks.at(-1).end, 'time');
    assert.equal(energy, 100 - 5 - 55, 'up to 60 energy, as its tooltip warns');
    assert.equal(jarEnd({ ...s, ticks: 12 }), "Whew! Whistlin' is hard work. You lose 60 energy.");
  });

  it('stops at 10 energy or less', () => {
    const { ticks } = whistle({ energy: 31 });
    assert.equal(ticks.at(-1).end, 'energy');
    assert.ok(ticks.length < 12);
  });

  it('stops when no Firefly is near', () => {
    const { ticks } = whistle({ near: (k) => (k < 3 ? 1 : 0) });
    assert.equal(ticks.length, 4);
    assert.equal(ticks.at(-1).end, 'none');
  });

  it('stops when the jar is full, with the full reward; a Firefly arriving at a full or closed jar escapes', () => {
    const { s, ticks } = whistle({ arrive: (k) => (k === 0 ? 7 : 0) });
    assert.equal(s.flies, FIREFLY_JAR_MAX);
    assert.equal(s.caught, 7);
    assert.equal(ticks.at(-1).end, 'full');
    assert.equal(ticks.at(-1).full, true);
    assert.equal(JAR_RULES.fullImg, 25);
    assert.equal(jarAdd(s), false, 'closed');
    assert.equal(jarAdd({ capturing: true, flies: 7, caught: 0 }), false, 'full');
  });
});

describe('Fireflies let out (removeFirefly, escaping_onEnter)', () => {
  it('fly to the nearest spawner, else up and to one side', () => {
    assert.deepEqual(escapeTarget({ x: 0, y: 0 }, [{ x: 500, y: 0 }, { x: -100, y: -50 }]), { x: -100, y: -50 });
    const t = escapeTarget({ x: 1000, y: 400 }, [], () => 0.5);
    assert.deepEqual(t, { x: 1000, y: 200 });
  });

  it('live on the street; half go when it holds 50 or more', () => {
    const rows = Array.from({ length: 10 }, (_, n) => ({ n, x: n, y: 0 }));
    assert.equal(thinReleased(rows, 3).length, 10);
    let flip = 0;
    assert.equal(thinReleased(rows, 45, () => (flip++ % 2 ? 0.9 : 0.1)).length, 5);
  });
});

describe('the Firefly has no one-tap verb (#930)', () => {
  it('the node has no verbs, and harvesting it does nothing', () => {
    const def = getResourceNodeDef('npc_firefly');
    assert.deepEqual([...def.verbs], []);
    const r = harvestResourceNode(createResourceNode('npc_firefly'), { firefly_jar: 1 }, { energy: 100 }, { verbId: 'open', achievements: ['firefly_whistling'] });
    assert.equal(r.ok, false);
  });

  it('the jar is opened from the pack, with the whistle the feature runs', () => {
    const feat = read('public/js/features/resource-nodes-feature.js');
    assert.match(feat, /if \(classTsid === JAR && countItem\(engine\.inv, JAR\) > 0\) \{/);
    assert.match(feat, /if \(classTsid === JAR && verbId === JAR_OPEN_VERB\.id\) \{\s+openFireflyJar\(engine, opts\);/);
    assert.doesNotMatch(feat, /BUTTERFLY_SING/);
    assert.match(feat, /whistle\.sound = engine\.playSound\?\.\(res\.sound/);
    // Let-out Fireflies are kept per street and are never the street's shared nodes online.
    assert.match(feat, /const loose = jarFlyItems\(slot, /);
    assert.match(feat, /!String\(entity\.key\)\.startsWith\(JARFLY_PREFIX\)\)\.map\(\(entity\) => \(\{/);
    // A visitor's catch at someone's hive is told to the site.
    assert.match(feat, /engine\.query\?\.\('yardNodeTaken', entity\.target, 'open', engine\)/);
    assert.match(read('public/js/features/yard-verbs-mp-feature.js'), /yardNodeTaken\(target, verb\) \{/);
  });
});

describe('the source', { skip: existsSync(JAR_JS) ? false : 'clone tinyspeck/glitch-GameServerJS beside the repo' }, () => {
  const src = existsSync(JAR_JS) ? readFileSync(JAR_JS, 'utf8') : '';
  it('open is the jar\'s own default verb in the pack', () => {
    const open = src.slice(src.indexOf('verbs.open = {'), src.indexOf('function addFirefly'));
    assert.match(open, /"ok_states"\s+: \["in_pack"\]/);
    assert.match(open, /"is_default"\s+: true/);
    assert.match(open, /pc\.announce_sound\('FIREFLY_WHISTLE_'\+choose_one\(\[1,2,3\]\), 0, 0, true\);/);
    assert.match(open, /var energy = pc\.metabolics_lose_energy\(5\);/);
    assert.match(open, /this\.events_add\(\{callback: 'removeFirefly'\}, i\*0\.3\);/);
  });
  it('onAttract: energy, full, draw, cost from the 2nd tick, 12 ticks, none near', () => {
    const tick = src.slice(src.indexOf('function onAttract()'), src.indexOf('function onClose()'));
    const order = ['metabolics_get_energy() <= 10', "getInstanceProp('num_flies') >= 7", 'firefly.attractTo(this)', 'this.ticks >= 2', 'this.ticks >= 12', "findCloseStack('npc_firefly', 500)"];
    let at = -1;
    for (const bit of order) {
      const i = tick.indexOf(bit, at + 1);
      assert.ok(i > at, bit);
      at = i;
    }
    assert.match(tick, /cultivation_add_img_rewards\(pc, 25\.0\)/);
  });
});
