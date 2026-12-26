// Lava, steam lifts and rafts in community maps (js/map-gadgets.js, features/map-gadgets-feature.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HAS_PHP, PHP } from './php.js';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { GADGET_KINDS, GADGET_RANGES, POOL_LOOKS, TOSS_WORDS, gadgetReach, inPool, moverAt, newGadget, normaliseGadget, streamSpeed, streamTiles, tossPath, ventAt, ventLift, VENT_SPEED } from '../public/js/map-gadgets.js?v=06fa721b';
import { nearest } from '../public/js/features/map-gadgets-feature.js?v=0a06d499';
import { applyOps } from '../public/js/builder/ops.js?v=d57bf74a';
import { reachStreet } from '../public/js/builder/reach-graph.js?v=53ba318d';
import { COMMUNITY_LIMITS } from '../public/js/builder/validate.js?v=e4d2ac3a';
import { PLAYER_LIMITS } from '../public/js/builder/limits.js?v=05ead113';
import { compileSchema } from '../public/js/builder/schema-check.js?v=cc9d1af4';
import { dragHandle, geoHandles, moveBy } from '../public/js/builder/geometry-handles.js?v=87dc2bb9';
import { fieldsToDrop } from '../public/js/builder/editor-gadgets.js?v=0cbe0b47';

const schema = JSON.parse(readFileSync(new URL('../docs/level-builder/zone.schema.json', import.meta.url)));
const line = (id, x1, y1, x2, y2 = y1) => ({ id, x1, y1, x2, y2, pc_perm: -1, item_perm: -1 });
const post = (id, x, y, tsid) => ({ id, x, y, w: 150, h: 200, connects: [{ tsid, label: 'There', hub_id: '899', arrive: { x: 100, y: 910 } }] });
/** Two banks 800 px apart over lava, a signpost on the far one. */
const banks = (gadgets) => ({ tsid: 'GZTESTGADGETS01', label: 'Banks', bounds: { l: -1500, r: 1500, t: -1000, b: 0 }, platforms: [line('plat_1', -1480, -90, -400), line('plat_2', 400, -90, 1480)], ladders: [], signposts: [post('signpost_1', 1200, -90, 'GZTESTGADGETS02')], layers: [], gadgets });
const reaches = (street, at = { x: 200, y: 910 }) => reachStreet(street, [{ ...at, from: 'here' }], { jumpGrab: true }).targets.find((t) => t.id === 'signpost_1').reached;

test('a raft waits, eases across, waits and comes back', () => {
  const n = normaliseGadget({ kind: 'mover', x: 0, y: -90, x2: 400, y2: -90, w: 180, secs: 4, wait: 1 });
  assert.deepEqual({ ...moverAt(n, 0.5) }, { x: 0, y: -90 });
  assert.equal(moverAt(n, 3).x, 200);
  assert.equal(moverAt(n, 5.5).x, 400);
  assert.equal(moverAt(n, 8).x, 200);
  assert.equal(moverAt(n, 10).x, 0);
  let last = moverAt(n, 0).x;
  for (let t = 0; t < 20; t += 1 / 60) {
    const { x } = moverAt(n, t);
    assert.ok(Math.abs(x - last) < 4, 'never jumps');
    last = x;
  }
});

test('steam lifts, hovers at its top, rests, and is stopped by a floor across it', () => {
  const n = normaliseGadget({ kind: 'vent', x: 0, y: 0, w: 120, rise: 400, on: 4, off: 2 });
  const mouth = { x: 0, y: 0 };
  assert.equal(ventAt(n, 1).blow, 1);
  assert.equal(ventAt(n, 5).blow, 0);
  assert.equal(ventAt(n, 5.7).warn, true);
  assert.equal(ventAt(normaliseGadget({ kind: 'vent', x: 0, y: 0, w: 120 }), 99).blow, 1);
  const body = { x: 10, y: 0, vy: 0 };
  let top = 0;
  for (let i = 0; i < 400; i += 1) {
    body.vy += 0.33;
    const vy = ventLift(n, mouth, body);
    if (vy !== null) body.vy = vy;
    assert.ok(body.vy >= -VENT_SPEED - 0.01);
    body.y += body.vy;
    top = Math.min(top, body.y);
  }
  assert.ok(top < -390 && top > -440, `rises to ${top}`);
  assert.ok(body.y < -340, `and stays up at ${body.y}`);
  assert.equal(ventLift(n, mouth, { x: 90, y: -50, vy: 0 }), null, 'beside it, nothing');
  assert.equal(ventLift(n, mouth, { x: 0, y: -200, vy: 0 }, [{ x1: -50, x2: 50, y1: -200, y2: -200, pcPerm: -1 }]), null, 'standing on a ledge in it, nothing');
  assert.notEqual(ventLift(n, mouth, { x: 0, y: -100, vy: 0 }, [{ x1: -50, x2: 50, y1: -200, y2: -200, pcPerm: -1 }]), null, 'under the ledge it still lifts');
});

test('lava tosses feet back over its edge to where they stood', () => {
  const n = normaliseGadget({ kind: 'pool', x: 500, y: 900, w: 200 });
  assert.equal(inPool(n, n, 500, 902), false, 'a raft at the surface is dry');
  assert.equal(inPool(n, n, 500, 912), true);
  assert.equal(inPool(n, n, 650, 912), false);
  const path = tossPath({ x: 500, y: 912 }, { x: 380, y: 880 });
  assert.deepEqual(path.at(0), { x: 500, y: 912 });
  assert.deepEqual(path.at(1), { x: 380, y: 880 });
  assert.ok(path.at(0.5).y < 800, 'up and over');
  assert.ok(path.secs <= 1.5);
  assert.deepEqual(nearest({ x: 500, y: 900 }, [{ x1: 0, x2: 400, y1: 880, y2: 880, pcPerm: -1 }]), { x: 374, y: 880 });
  for (const look of POOL_LOOKS) for (const words of TOSS_WORDS[look]) assert.ok(!/[–—]/.test(words) && words.length < 60);
});

test('the reach map: lava stops you, a raft carries you over, steam reaches a ledge', () => {
  const lava = { id: 'gadget_1', kind: 'pool', look: 'lava', x: 0, y: -50, w: 800 };
  assert.equal(reaches(banks([])), true, 'without lava the pit is only a dip');
  assert.equal(reaches(banks([lava])), false);
  assert.equal(reaches(banks([lava, { id: 'gadget_2', kind: 'mover', x: -290, y: -92, x2: 290, y2: -92, w: 180 }])), true);
  const up = (gadgets) => ({ ...banks(gadgets), platforms: [line('plat_1', -1480, -90, 1480), line('plat_2', 300, -500, 1480)], signposts: [post('signpost_1', 1200, -500, 'GZTESTGADGETS02')] });
  assert.equal(reaches(up([])), false);
  assert.equal(reaches(up([{ id: 'gadget_1', kind: 'vent', x: 200, y: -90, w: 130, rise: 480 }])), true);
  assert.equal(reaches(up([{ id: 'gadget_1', kind: 'mover', x: 190, y: -90, x2: 190, y2: -500, w: 180 }])), true, 'a lift');
  const r = gadgetReach(banks([{ ...lava, hidden: true }]));
  assert.deepEqual(r, { platforms: [], ladders: [], pools: [] });
});

test('ops, schema, limits and handles know them', () => {
  const street = { ...banks(undefined), hubId: '899' };
  delete street.gadgets;
  const zone = { streets: [{ key: 'a', street }] };
  const before = JSON.stringify(zone);
  const r = applyOps(zone, [{ op: 'gadget.add', street: 'a', gadget: newGadget('pool', 10, -40) }, { op: 'gadget.set', street: 'a', id: 'gadget_1', set: { w: 400 } }]);
  assert.equal(street.gadgets[0].id, 'gadget_1');
  assert.equal(street.gadgets[0].w, 400);
  applyOps(zone, r.inverses);
  assert.equal(JSON.stringify(zone), before);
  assert.throws(() => applyOps(zone, [{ op: 'gadget.add', street: 'a', gadget: { kind: 'pool', x: 0, y: 0, w: 100, gives: 'currants' } }]), /not a gadget field/);
  assert.deepEqual(schema.$defs.gadget.properties.kind.enum, [...GADGET_KINDS]);
  assert.deepEqual(schema.$defs.gadget.properties.look.enum, [...POOL_LOOKS]);
  for (const k of ['w', 'rise', 'secs', 'wait', 'on', 'off', 'fps']) assert.deepEqual([schema.$defs.gadget.properties[k].minimum, schema.$defs.gadget.properties[k].maximum], [...GADGET_RANGES[k]], k);
  const check = compileSchema({ $defs: schema.$defs, $ref: '#/$defs/gadget' });
  assert.deepEqual(check({ id: 'gadget_1', ...newGadget('mover', 0, 0) }), []);
  assert.ok(check({ id: 'gadget_1', kind: 'trap', x: 0, y: 0, w: 100 }).length);
  assert.equal(COMMUNITY_LIMITS.gadgets, PLAYER_LIMITS.gadgets);
  const raft = { id: 'gadget_1', ...newGadget('mover', 0, -90) };
  assert.deepEqual(moveBy('gadget', raft, 10, 0), { x: raft.x + 10, y: raft.y, x2: raft.x2 + 10, y2: raft.y2 });
  assert.deepEqual(geoHandles(street, 'gadget', raft).map((h) => h.id), ['middle', 'end']);
  const pool = { id: 'gadget_2', kind: 'pool', x: 0, y: 0, w: 200 };
  assert.deepEqual(dragHandle(street, 'gadget', pool, 'right', { x: 0, y: 0 }, { x: 100, y: 0 }), { w: 300, x: 50 }, 'the left end stays');
  assert.deepEqual(fieldsToDrop({ kind: 'mover', x: 0, x2: 5, y2: 6, secs: 3, sprite: 'a' }, 'pool'), ['x2', 'y2', 'secs', 'sprite']);
});

test('the site holds the same kinds and ranges', (t) => {
  let php;
  try { php = readFileSync(new URL('../../groddle-afternoon-site/src/BuilderOps.php', import.meta.url), 'utf8'); } catch { return t.skip('the site repo is not beside this one'); }
  assert.match(php, new RegExp(`GADGET_KINDS = \\['${GADGET_KINDS.join("', '")}'\\]`));
  for (const [k, v] of Object.entries(GADGET_RANGES)) if (Array.isArray(v) && !['size', 'drop'].includes(k)) assert.ok(php.includes(`'${k}' => [${v[0]}, ${v[1]}]`), k);
});

test('the site refuses a gadget the game could not play, and another map\'s picture on one', { skip: skipWithoutSite || (!HAS_PHP && 'no php') }, () => {
  const run = (body, input) => JSON.parse(execFileSync(PHP, ['-r', `spl_autoload_register(static function ($c) { $f = ${JSON.stringify(join(SITE_DIR, 'src/'))} . str_replace('Groddle\\\\Minn\\\\', '', $c) . '.php'; if (is_file($f)) { require $f; } }); $in = json_decode(stream_get_contents(STDIN)); ${body}`], { input: JSON.stringify(input) }).toString());
  const problems = (g, max = 16) => run(`$m = new ReflectionMethod('Groddle\\\\Minn\\\\BuilderOps', 'gadgetProblems'); echo json_encode($m->invoke(null, $in->g, $in->max));`, { g, max });
  const pool = { id: 'gadget_1', kind: 'pool', look: 'lava', x: 0, y: -40, w: 200 };
  assert.deepEqual(problems([pool, { id: 'gadget_2', ...newGadget('vent', 0, 0) }, { id: 'gadget_3', ...newGadget('mover', 0, 0), sprite: 'gz_u7_raft', pic: { w: 100, h: 60, drop: 10 }, sheet: { cols: 2, rows: 2 }, fps: 8 }]), []);
  for (const bad of [{ kind: 'trap' }, { w: 9000 }, { w: '200' }, { x: null }, { look: 'acid' }, { sprite: '../../x' }, { sprite: 7 }, { pic: { w: 3 } }, { sheet: { cols: 90, rows: 90 } }, { sheet: { w: 1, h: 1, rects: [[1, 2]] } }, { fps: 900 }]) assert.equal(problems([{ ...pool, ...bad }]).length, 1, JSON.stringify(bad));
  assert.equal(problems([{ ...pool, kind: 'mover', secs: 0 }]).length, 1);
  assert.equal(problems([pool, pool], 1).length, 1);
  assert.equal(problems({ a: 1 }).length, 1);
  const allow = (op, own = {}) => run(`echo json_encode(Groddle\\Minn\\PlayerMaps::allow(json_decode('{"streets":[]}'), $in->op, (array) $in->own));`, { op, own });
  assert.equal(allow({ op: 'gadget.add', gadget: pool }), null);
  assert.equal(allow({ op: 'gadget.add', gadget: { ...pool, sprite: 'gz_u7_raft' } }), 'new_art');
  assert.equal(allow({ op: 'gadget.add', gadget: { ...pool, sprite: 'gz_u7_raft' } }, { gz_u7_raft: true }), null);
  assert.equal(allow({ op: 'gadget.set', id: 'gadget_1', set: { sprite: 'gz_u7_raft' } }), 'new_art');
  assert.equal(allow({ op: 'street.add', draftStreet: { street: { hubId: '899', tsid: 'GZA', gadgets: [{ ...pool, sprite: 'gz_u7_raft' }] } } }), 'new_art');
});

test('moving scenery: it covers its width whatever it has rolled, pulls away and brakes gently, and nobody stands on it', () => {
  const n = normaliseGadget({ kind: 'stream', x: 0, y: -60, w: 1000, speed: -300, runs: ['map:rolling', 'nonsense!'], sprite: 'gz_a', pic: { w: 240, h: 80, drop: 0 } });
  assert.deepEqual([n.speed, n.runs, normaliseGadget({ kind: 'stream', x: 0, y: 0, w: 400, speed: 9000 }).speed], [-300, ['map:rolling'], 900]);
  for (const rolled of [0, 13, 239.9, 240, -5000.5, 1e6]) {
    const at = streamTiles(1000, 240, rolled).sort((a, b) => a - b);
    assert.ok(at[0] - 120 <= -500 + 1e-6 && at.at(-1) + 120 >= 500 - 1e-6, `${rolled}: from edge to edge`);
    for (let i = 1; i < at.length; i += 1) assert.ok(Math.abs(at[i] - at[i - 1] - 240) < 1e-6, `${rolled}: no gap`);
  }
  let v = 0;
  let last = 0;
  for (let t = 0; t < 2.5; t += 1 / 60) { v = streamSpeed(n, v, true, 1 / 60); assert.ok(v <= last && last - v < 20, 'no jerk'); last = v; }
  assert.equal(v, -300);
  for (let t = 0; t < 2.5; t += 1 / 60) v = streamSpeed(n, v, false, 1 / 60);
  assert.equal(v, 0, 'and it stands still');
  assert.deepEqual(gadgetReach({ gadgets: [{ id: 'gadget_1', kind: 'stream', x: 0, y: -60, w: 1000, speed: -300 }] }), { platforms: [], ladders: [], pools: [] });
  assert.deepEqual(fieldsToDrop({ kind: 'stream', speed: -90, runs: ['map:x'] }, 'pool').sort(), ['runs', 'speed']);
});
