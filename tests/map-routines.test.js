/**
 * COMMUNITY MAPS: creatures with a routine (public/js/map-routines.js): what the original's Piggy, Butterfly,
 * Crab, Fox and Sloth did, for a map maker's own animals.
 *
 * - The visit's memory: verbs that want something first (greyed with a reason, told off, or out of sight),
 *   things carried from one to another and never lost, what happens later, moods, friends.
 * - Noticing you, and hiding from anyone who runs about.
 * - Walkers that keep to sloping ground and turn back at a drop.
 * - The checks: the maker's (CRT-004..006), and the site's, which holds the same shapes and words.
 * - A creature without any of it is what it was.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { GAME_DIR, SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { createCreatureMind, creatureAnswer, creatureVerbs, fieldGuide, normaliseCreature, walkGround } from '../public/js/map-creatures.js?v=5f6aff06';
import { CREATURE_SOUNDS, ROUTINE_COPY, ROUTINE_LIMITS, ROUTINE_RANGES, createVisit, creatureSprites, routineProblems } from '../public/js/map-routines.js?v=6804c889';
import { createFieldGuide } from '../public/js/map-field-guide.js?v=882a5eec';
import { SOUND_ALIASES, SOUND_FILES } from '../public/js/sound-keys.js?v=c5e48df6';
import { conditionWords, flagOf, parseConditions, parseSettings, settingWords, zoneThings } from '../public/js/builder/editor-routine.js?v=b4e3af36';
import { packZone } from '../tools/maps/export-draft.mjs';
import { playerRefusal } from '../public/js/builder/player-mode.js?v=b69550ba';
import { compileSchema } from '../public/js/builder/schema-check.js?v=cc9d1af4';
import { HAS_PHP, PHP } from './php.js';

const bun = { id: 'bun', name: 'Warm bun', pic: { sprite: 'gz_u7_bun', frame: [0, 0, 40, 40], w: 30, h: 30 } };
const egg = { id: 'egg', name: 'Spotted egg' };
const clips = { idle: { from: 0, count: 2, fps: 6 }, nap: { from: 2, count: 2, fps: 2 }, eat: { from: 4, count: 4, fps: 8 }, tuck: { from: 8, count: 4, fps: 8 } };
const hen = (extra = {}) => ({
  id: 'creature_1', sprite: 'gz_u7_hen', x: 300, y: -90, w: 80, h: 70, sheet: { cols: 4, rows: 3 }, clips, name: 'Mabel', about: 'Hen', friend: 'trusts',
  moods: [{ when: ['trusts'], says: ['You again. Good.'], idle: 'nap', still: true }, { when: ['!trusts'], says: ['Bawk?'] }],
  verbs: [
    { label: 'Pet', sets: ['petted'], says: 'Bawk.' },
    { label: 'Feed', takes: 'bun', needs: ['petted'], refuse: { says: 'Bawk! (Pet it first.)', clip: 'tuck' }, sets: ['trusts'], clip: 'eat', once: true, after: { secs: 20, sets: ['laid', 'map:egg_out'], says: 'There.', gives: egg } },
    { label: 'Tickle', needs: ['trusts'], why: 'You hardly know it.' },
    { label: 'Ask a secret', needs: ['laid'], hide: true },
  ], ...extra,
});
const cart = { id: 'creature_2', sprite: 'gz_u7_cart', x: 0, y: -90, w: 80, h: 70, name: 'Bun cart', guide: false, verbs: [{ label: 'Take a bun', gives: bun }] };
const KEY = 'GZA/creature_1';
const CART = 'GZA/creature_2';
const at = { tsid: 'GZA', x: 50, y: 900 };
const setUp = (extra) => {
  const v = createVisit();
  const [n, c] = [normaliseCreature(hen(extra)), normaliseCreature(cart)];
  v.know(KEY, n);
  v.know(CART, c);
  v.stood(KEY, 300, 880);
  return { v, n, c };
};

describe('a routine (js/map-routines.js)', () => {
  it('a creature without one is as it was', () => {
    const plain = normaliseCreature({ id: 'creature_1', sprite: 'x', x: 0, y: 0, w: 10, h: 10, name: 'A', verbs: [{ label: 'Feed', says: 'Yum.' }] });
    for (const k of ['friend', 'near', 'shy', 'moods']) assert.equal(k in plain, false, k);
    assert.deepEqual(plain.verbs, [{ label: 'Feed', clip: null, says: 'Yum.' }]);
    const v = createVisit();
    assert.deepEqual(creatureVerbs(plain, '', v.rows(plain, 'a/b')), creatureVerbs(plain));
    assert.equal(v.choose(plain, 'a/b', 0, at, 0).says, 'Yum.');
  });

  it('wants something first: greyed with a reason, told off, or out of sight', () => {
    const { v, n } = setUp();
    assert.deepEqual(v.rows(n, KEY).map((r) => [n.verbs[r.i].label, r.enabled, r.reason]), [['Pet', true, ''], ['Feed', true, ''], ['Tickle', false, 'You hardly know it.']]);
    assert.deepEqual(v.choose(n, KEY, 1, at, 0), { ok: false, clip: 'tuck', says: 'Bawk! (Pet it first.)', sound: '' });
    assert.equal(v.choose(n, KEY, 2, at, 0), null, 'a greyed verb does nothing even when asked for');
    assert.equal(v.choose(n, KEY, 3, at, 0), null);
    assert.equal(v.has(KEY, 'met'), false, 'being told off is not meeting');
    const wants = normaliseCreature(hen({ verbs: [{ label: 'Feed', takes: 'bun' }, { label: 'X', needs: ['a'] }] }));
    assert.deepEqual(v.rows(wants, KEY).map((r) => r.reason), [ROUTINE_COPY.takes('Warm bun'), ROUTINE_COPY.needs]);
  });

  it('needs and takes are answered apart', () => {
    const v = createVisit();
    const c = normaliseCreature(cart);
    v.know(CART, c);
    const verb = (x) => { const n = normaliseCreature(hen({ verbs: [{ label: 'Feed', takes: 'bun', ...x }, { label: 'Pet', sets: ['petted'] }] })); return { n, row: () => v.rows(n, KEY).find((r) => r.i === 0) }; };
    const refuse = { says: 'Pet it first.' };
    const both = verb({ needs: ['petted'], refuse });
    const reason = verb({ needs: ['petted'], why: 'It hardly knows you.' });
    const hidden = verb({ needs: ['petted'], hide: true });
    const bare = verb({ refuse });
    const bareWhy = verb({ why: 'It eyes your empty hands.' });
    // Neither.
    assert.equal(v.choose(both.n, KEY, 0, at, 0).says, 'Pet it first.');
    assert.equal(reason.row().reason, 'It hardly knows you.');
    assert.equal(hidden.row(), undefined);
    // In your hands, but not petted.
    v.choose(c, CART, 0, at, 0);
    assert.equal(v.choose(both.n, KEY, 0, at, 0).says, 'Pet it first.');
    assert.equal(v.hands.id, 'bun', 'being told off takes nothing');
    v.putDown(at);
    // Petted, with nothing in your hands.
    v.choose(both.n, KEY, 1, at, 0);
    for (const x of [both, reason]) assert.deepEqual([x.row().enabled, x.row().reason], [false, ROUTINE_COPY.takes('Warm bun')]);
    assert.equal(v.choose(both.n, KEY, 0, at, 0), null);
    assert.equal(hidden.row(), undefined);
    // Takes with no needs: its own words are about the thing.
    assert.deepEqual([bare.row().enabled, v.choose(bare.n, KEY, 0, at, 0).says], [true, 'Pet it first.']);
    assert.equal(bareWhy.row().reason, 'It eyes your empty hands.');
    // Both.
    v.choose(c, CART, 0, at, 0);
    assert.equal(hidden.row().enabled, true);
    assert.equal(v.choose(both.n, KEY, 0, at, 0).took.id, 'bun');
  });

  it('pet, carry, feed, wait: friends, an egg at its feet, and new lines', () => {
    const { v, n, c } = setUp();
    assert.deepEqual(creatureAnswer(n, 'creature_hello', 0, v.mood(n, KEY)).says, 'Bawk?');
    v.choose(n, KEY, 0, at, 0);
    assert.equal(v.choose(c, CART, 0, at, 0).gave.id, 'bun');
    assert.equal(v.hands.id, 'bun');
    const fed = v.choose(n, KEY, 1, at, 1000);
    assert.deepEqual([fed.ok, fed.took.id, fed.friend, v.hands, v.friends], [true, 'bun', true, null, 1]);
    assert.equal(v.mood(n, KEY).says[0], 'You again. Good.');
    assert.equal(v.rows(n, KEY).some((r) => n.verbs[r.i].label === 'Feed'), false, 'once');
    assert.deepEqual(v.due(20999), []);
    const [late] = v.due(21000);
    assert.deepEqual([late.key, late.says, late.left.id, late.friend], [KEY, 'There.', 'egg', false]);
    assert.deepEqual(v.on('GZA').map((g) => [g.thing.id, g.x, g.y]), [['egg', 300, 880]]);
    assert.ok(v.has('GZB/creature_9', 'map:egg_out'), 'the whole map knows');
    assert.ok(v.rows(n, KEY).some((r) => n.verbs[r.i].label === 'Ask a secret'));
  });

  it('a verb waits while what it began goes on, and it still happens once you have left', () => {
    const { v, n } = setUp({ verbs: [{ label: 'Ask for an egg', after: { secs: 5, gives: egg } }] });
    v.choose(n, KEY, 0, at, 0);
    assert.deepEqual(v.rows(n, KEY).map((r) => [r.enabled, r.reason]), [[false, ROUTINE_COPY.busy]]);
    v.due(5000);
    assert.equal(v.on('GZA').length, 1);
    v.choose(n, KEY, 0, at, 6000);
    v.due(12000);
    assert.equal(v.on('GZA').length, 1, 'one of a kind a street');
  });

  it('you hold one thing, and nothing is ever lost', () => {
    const { v, n, c } = setUp({ verbs: [{ label: 'Take the egg', gives: egg, once: true }] });
    v.choose(c, CART, 0, at, 0);
    const got = v.choose(n, KEY, 0, at, 0);
    assert.deepEqual([got.gave.id, got.left.id, v.hands.id], ['egg', 'bun', 'egg']);
    const [lying] = v.on('GZA');
    assert.deepEqual([lying.thing.id, lying.x], ['bun', 50]);
    assert.equal(v.putDown({ tsid: 'GZB', x: 5, y: 5 }).id, 'egg');
    assert.equal(v.putDown(at), null);
    const swapped = v.pickUp(lying, at);
    assert.deepEqual([swapped.took.id, swapped.left, v.hands.id, v.on('GZA').length], ['bun', null, 'bun', 0]);
    assert.equal(v.pickUp(lying, at), null, 'it is taken once');
    assert.equal(v.pickUp(v.on('GZB')[0], { tsid: 'GZB', x: 1, y: 1 }).left.id, 'bun');
  });

  it('notices you walking up, once each time and not too often', () => {
    const { v, n } = setUp({ near: { dist: 100, says: ['One.', 'Two.'], rest: 10, when: ['has:bun'] } });
    const see = (dx, now) => v.sense(n, KEY, { dx, speed: 0, dt: 0.1, now });
    assert.equal(see(50, 0), null, 'empty hands');
    v.choose(normaliseCreature(cart), CART, 0, at, 0);
    assert.equal(see(50, 100).says, 'One.');
    assert.equal(see(50, 200), null);
    assert.equal(see(400, 300), null);
    assert.equal(see(50, 5000), null, 'too soon');
    assert.equal(see(50, 11000).says, 'Two.');
  });

  it('hides when you run about, and comes out when you stand still', () => {
    const { v, n } = setUp({ shy: { run: 200, back: 2, hide: 'tuck' } });
    const go = (dx, speed, dt = 0.5) => { v.sense(n, KEY, { dx, speed, dt, now: 0 }); return v.hiding(KEY); };
    assert.equal(go(500, 300), false, 'far off');
    assert.equal(go(100, 40), false, 'a slow step');
    assert.equal(go(100, 300), true);
    assert.deepEqual(v.rows(n, KEY).map((r) => r.reason), [ROUTINE_COPY.hiding, '', 'You hardly know it.']);
    assert.equal(go(100, 0, 1.5), true);
    assert.equal(go(100, 40), true, 'a step starts the wait again');
    assert.equal(go(100, 0, 1), true);
    assert.equal(go(100, 0, 1), false);
    v.sense(n, KEY, { dx: 100, speed: 300, dt: 0.1, now: 0, calm: true });
    assert.equal(v.hiding(KEY), false, 'not while you are busy together');
  });
});

describe('how it stands (createCreatureMind)', () => {
  const run = (m, s) => { for (let i = 0; i < s * 20; i += 1) m.step(0.05); return m.out; };
  it('a mood changes its idle and stops it strolling', () => {
    const n = normaliseCreature(hen({ move: { kind: 'walk', from: 0, to: 600, speed: 60 }, rest: [0.5, 1] }));
    const m = createCreatureMind(n, 's');
    m.mood(n.moods[0]);
    const x = m.out.x;
    run(m, 20);
    assert.equal(m.out.x, x);
    assert.ok([2, 3].includes(m.out.frame));
  });
  it('hides in a clip, held at its end, or fades out of sight', () => {
    const n = normaliseCreature(hen());
    const m = createCreatureMind(n, 's');
    m.hide(true, 'tuck');
    assert.deepEqual([run(m, 3).frame, m.out.shown], [11, true]);
    m.hide(false);
    assert.ok(run(m, 0.5).frame < 2);
    m.hide(true);
    assert.equal(run(m, 1).shown, false);
    m.hide(false);
    assert.equal(run(m, 1).shown, true);
  });
  it('a walker on the ground goes up and down with it, and turns back at a drop', () => {
    const platforms = [{ x1: 0, y1: -100, x2: 300, y2: -100, pc_perm: -1 }, { x1: 300, y1: -100, x2: 500, y2: -200 }, { x1: 520, y1: -200, x2: 600, y2: -200 }, { x1: 600, y1: 0, x2: 900, y2: 0 }, { x1: 0, y1: -118, x2: 900, y2: -118, pc_perm: 0 }];
    const n = normaliseCreature(hen({ x: 200, y: -115, move: { kind: 'walk', from: 0, to: 900, speed: 200, ground: true }, rest: [0.5, 0.5] }));
    const g = walkGround(n, platforms);
    assert.ok(g.from <= 0 && g.to <= 600 && g.to > 570, `${g.from}..${g.to}`);
    assert.equal(Math.round(g.rise(400)), -50);
    assert.equal(Math.round(g.rise(530)), -100, 'a crack in the floor is stepped over');
    const m = createCreatureMind(n, 's', { platforms });
    let top = 0;
    for (let i = 0; i < 4000; i += 1) { const o = m.step(0.05); assert.ok(o.x <= g.to + 0.01); assert.ok(Math.abs(o.dy - g.rise(o.x)) < 0.01); top = Math.min(top, o.dy); }
    assert.ok(top < -60);
    assert.equal(walkGround(normaliseCreature(hen({ move: { kind: 'walk', from: 0, to: 9 } })), platforms), null, 'only when asked');
  });
});

describe('friends in the field guide', () => {
  it('counts friends only where somebody can become one', () => {
    const who = fieldGuide([{ tsid: 'GZA', label: 'Lane', creatures: [hen(), { ...hen({ id: 'creature_3' }), friend: undefined }] }]);
    const g = createFieldGuide(null, who);
    assert.deepEqual([g.friend(KEY), g.friend(KEY), g.friend('GZA/creature_3'), g.friends], [true, false, false, 1]);
  });
});

describe('the checks', () => {
  const problems = (...creatures) => routineProblems([{ key: 'lane', creatures }], normaliseCreature).map((p) => p.code);
  it('finds what can never work', () => {
    assert.deepEqual(problems(hen(), cart), []);
    assert.deepEqual(problems(hen()), ['CRT-004'], 'nobody gives a bun');
    assert.deepEqual(problems(hen({ friend: 'loved', verbs: [{ label: 'A', needs: ['nope', 'map:bell', 'has:key', '!fine'] }], moods: undefined })), ['CRT-005', 'CRT-005', 'CRT-004', 'CRT-005']);
    assert.deepEqual(problems(cart, hen({ friend: undefined, moods: undefined, verbs: [{ label: 'A', takes: 'bun', needs: ['!has:bun'] }, { label: 'B', needs: ['met', '!met'] }] })), ['CRT-006', 'CRT-006']);
  });
  it('a map uses only its own pictures for what is handed over, and the pack renames them', () => {
    assert.deepEqual(creatureSprites(cart).concat(creatureSprites(hen())), ['gz_u7_cart', 'gz_u7_bun', 'gz_u7_hen']);
    const zone = { assets: { gz_u7_cart: { origin: 'player' } }, streets: [] };
    assert.match(playerRefusal([{ op: 'creature.add', street: 'lane', creature: cart }], zone), /uploaded into this map/);
    assert.match(playerRefusal([{ op: 'creature.set', street: 'lane', id: 'creature_2', set: { verbs: cart.verbs } }], zone), /uploaded into this map/);
    const { zone: packed } = packZone({ title: 'T', streets: [{ key: 'lane', street: { tsid: 'GZA', layers: [], creatures: [{ ...cart, sprite: 'gz_cart', verbs: [{ label: 'x', gives: { ...bun, pic: { ...bun.pic, sprite: 'gz_bun' } } }] }] } }], assets: { gz_cart: { origin: 'new' }, gz_bun: { origin: 'new' } } }, { owner: 7 });
    assert.equal(packed.streets[0].street.creatures[0].verbs[0].gives.pic.sprite, 'gz_u7_bun');
  });
  it('every sound is one the game has a file for, and our words have no dashes', () => {
    for (const k of Object.keys(CREATURE_SOUNDS)) assert.ok(SOUND_FILES[k] || SOUND_FILES[SOUND_ALIASES[k]], k);
    for (const f of Object.values(ROUTINE_COPY)) assert.doesNotMatch(typeof f === 'function' ? f('x', 'y') : f, /[–—]|glitch/i);
  });
  it('the schema takes a whole routine and nothing it does not know', () => {
    const schema = JSON.parse(readFileSync(join(GAME_DIR, 'docs/level-builder/zone.schema.json'), 'utf8'));
    const check = compileSchema(schema, '#/$defs/creature');
    assert.deepEqual(check(hen({ near: { dist: 100, says: ['Hi.'] }, shy: { run: 90, back: 2, hide: 'tuck' }, move: { kind: 'walk', from: 0, to: 9, ground: true } })), []);
    assert.deepEqual(check(cart), []);
    for (const verbs of [[{ label: 'x', gives: { id: 'Bad Id', name: 'x' } }], [{ label: 'x', needs: ['has space'] }], [{ label: 'x', sound: 'WILHELM' }], [{ label: 'x', script: 'y' }], [{ label: 'x', after: {} }]]) assert.ok(check(hen({ verbs })).length, JSON.stringify(verbs));
    assert.deepEqual(schema.$defs.routineSound.enum, Object.keys(CREATURE_SOUNDS));
  });
});

describe('the map maker (js/builder/editor-routine.js)', () => {
  it('what it remembers as plain words, both ways', () => {
    const needs = ['petted', '!asleep', 'has:warm_bun', '!map:bell_rung'];
    assert.equal(conditionWords(needs), 'petted, not asleep, holding warm bun, not map bell rung');
    assert.deepEqual(parseConditions(conditionWords(needs)), { list: needs });
    const sets = ['fed', '-hungry', 'map:bell_rung'];
    assert.equal(settingWords(sets), 'fed, no longer hungry, map bell rung');
    assert.deepEqual(parseSettings(settingWords(sets)), { list: sets });
    assert.deepEqual(parseConditions('Petted,, petted'), { list: ['petted'] });
    assert.match(parseConditions('petted, 77').error, /"77"/);
    assert.deepEqual(['Warm bun!', '3 eggs', 'x'.repeat(40)].map(flagOf), ['warm_bun', 'eggs', 'x'.repeat(24)]);
  });
  it('lists every thing handed over on the map, once', () => {
    assert.deepEqual(zoneThings({ streets: [{ street: { creatures: [cart, hen()] } }, { street: { creatures: [cart] } }] }).map((t) => t.id), ['bun', 'egg']);
  });
});

describe('the site (BuilderOps)', { skip: skipWithoutSite || (!HAS_PHP && 'no php') }, () => {
  const php = (body, input) => JSON.parse(execFileSync(PHP, ['-r', `spl_autoload_register(static function ($c) { $f = ${JSON.stringify(join(SITE_DIR, 'src/'))} . str_replace('Groddle\\\\Minn\\\\', '', $c) . '.php'; if (is_file($f)) { require $f; } }); ${body}`], { input: JSON.stringify(input) }).toString());
  const check = (list) => php(`$m = new ReflectionMethod('Groddle\\\\Minn\\\\BuilderOps', 'creatureProblems'); echo json_encode(array_map(static fn ($c) => $m->invoke(null, [$c], 40), json_decode(stream_get_contents(STDIN))));`, list);
  it('takes a whole routine, and refuses what the game would not read', () => {
    const verb = (v) => hen({ verbs: [{ label: 'x', ...v }] });
    const [good, goods, ...bad] = check([
      hen({ near: { dist: 100, says: ['Hi.'], when: ['has:bun'], once: true }, shy: { run: 90, back: 2, hide: 'tuck' }, move: { kind: 'walk', from: 0, to: 9, ground: true } }), cart,
      verb({ needs: ['Bad Flag'] }), verb({ needs: [] }), verb({ sets: Array(11).fill('a') }), verb({ takes: 'a b' }), verb({ sound: 'WILHELM_SCREAM' }), verb({ why: 'a — b' }), verb({ refuse: { says: '' } }),
      verb({ gives: { id: 'bun', name: '<b>' + 'x'.repeat(40) } }), verb({ gives: { id: 'bun', name: 'Bun', pic: { sprite: '../x', w: 9, h: 9 } } }), verb({ gives: { id: 'bun', name: 'Bun', pic: { sprite: 'x', w: 9999, h: 9 } } }),
      verb({ after: { secs: 0 } }), verb({ after: { says: 'x' } }), verb({ onclick: 'x' }), verb({ once: 'yes' }),
      hen({ near: { dist: 5 } }), hen({ near: { dist: 50, says: Array(5).fill('x') } }), hen({ shy: { run: 90, back: 999 } }), hen({ moods: [{ says: ['x'] }] }), hen({ moods: Array(7).fill({ when: ['a'] }) }), hen({ friend: 'map:x' }), hen({ move: { kind: 'walk', from: 0, to: 9, ground: 1 } }),
    ]);
    assert.deepEqual([good, goods], [[], []]);
    bad.forEach((b, i) => assert.ok(b.length, `bad ${i}`));
  });
  it('knows the pictures of what is handed over, and keeps the game\'s limits', () => {
    const got = php(`$c = json_decode(stream_get_contents(STDIN)); $o = 'Groddle\\\\Minn\\\\BuilderOps'; echo json_encode([$o::creatureSprites($c), $o::creatureSprites('x'), $o::CREATURE_SOUNDS, $o::ROUTINE_COUNTS, $o::ROUTINE_RANGES]);`, cart);
    assert.deepEqual(got.slice(0, 2), [['gz_u7_cart', 'gz_u7_bun'], []]);
    assert.deepEqual(got[2], Object.keys(CREATURE_SOUNDS));
    assert.deepEqual(got[3], { flags: ROUTINE_LIMITS.flags, moods: ROUTINE_LIMITS.moods, nearSays: ROUTINE_LIMITS.nearSays, gives: ROUTINE_LIMITS.gives, afters: ROUTINE_LIMITS.afters });
    const R = ROUTINE_RANGES;
    assert.deepEqual(got[4], { secs: R.secs, dist: R.dist, rest: R.nearRest, run: R.run, back: R.back, pic: R.pic, count: R.count });
  });
});
