/**
 * COMMUNITY MAPS: a map maker's creatures (public/js/map-creatures.js) and the map's field guide
 * (js/map-field-guide.js): their own animals and moving things on a builder street.
 *
 * - The pure half: fields filled in and kept in range, a sheet's frames (an even grid or packed), the
 *   clips' clock, how each kind of creature moves (never past its range), what a verb answers.
 * - The view on a stand-in Pixi: placed among its layer's decos at its own z, off screen not drawn, a
 *   lamp's light only as the night comes, its sheet given back when the street goes.
 * - The editor's lines of text for clips and verbs, both ways.
 * - The site refuses what the game would not draw or a player should not read (BuilderOps::check).
 * - Nothing in the feature gives, takes or saves anything.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { GAME_DIR, SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import {
  CREATURE_LIMITS, HELLO_VERB, clipFrame, clipReach, createCreatureMind, creatureAnswer, creatureVerbs, fieldGuide, frameBox, normaliseCreature, sheetFrames,
} from '../public/js/map-creatures.js?v=c87fbc64';
import { oneClickChoice } from '../public/js/world-context-menu.js?v=6e0061cb';
import { wayFrom, closedArm } from '../public/js/map-real.js?v=d32f15b1';
import { registerDraftStreets } from '../public/js/street-loader.js?v=d2ec8002';
import { CONDITION, MAP_CONDITION, createVisit, inRound, plainWorld } from '../public/js/map-routines.js?v=6804c889';
import { createFieldGuide, GUIDE_COPY } from '../public/js/map-field-guide.js?v=882a5eec';
import { lampShare } from '../public/js/features/map-creatures-feature.js?v=4f10bb28';
import { clipLines, parseClips, parseVerbs, verbLines, frameSize } from '../public/js/builder/editor-creatures.js?v=c444e9c8';
import { playerRefusal } from '../public/js/builder/player-mode.js?v=25415635';
import { HAS_PHP, PHP } from './php.js';

const goat = (extra = {}) => ({
  id: 'creature_1', sprite: 'gz_u7_goat', x: 300, y: -70, w: 120, h: 90, z: 25, sheet: { cols: 8, rows: 4 },
  clips: { idle: { from: 0, count: 8, fps: 6 }, walk: { from: 8, count: 8, fps: 12 }, hello: { from: 16, count: 8, fps: 8 }, eat: { from: 24, count: 8, fps: 8 } },
  name: 'Trousers', about: 'Goat', says: ['One.', 'Two.'], verbs: [{ label: 'Feed', clip: 'eat', says: 'Crunch.' }, { label: 'Look', says: 'It looks back.' }], ...extra,
});
const run = (mind, seconds, each) => { for (let i = 0; i < seconds * 30; i += 1) each?.(mind.step(1 / 30)); };

describe('a creature (js/map-creatures.js)', () => {
  it('fills in its fields, keeps them in range and drops what does not belong', () => {
    const n = normaliseCreature(goat({ w: 99999, alpha: 7, rest: [9, 2], move: { kind: 'walk', from: 0, to: 500, speed: 9999 }, habits: ['eat', 'nope'], clips: { ...goat().clips, 'Bad Name': { from: 0, count: 1 }, long: { from: 30, count: 50, fps: 99 } } }));
    assert.deepEqual([n.w, n.alpha, n.rest, n.move.speed, n.habits, n.frames], [2400, 1, [2, 9], 600, ['eat'], 32]);
    assert.deepEqual(n.clips.long, { from: 30, count: 2, fps: 30 });
    assert.equal(n.clips['Bad Name'], undefined);
    assert.deepEqual(normaliseCreature({}).clips, { idle: { from: 0, count: 1, fps: 10 } });
    assert.equal(normaliseCreature({ move: { kind: 'teleport', from: 0, to: 9 } }).move, null);
    assert.equal(sheetFrames({ cols: 3, rows: 2 }), 6);
    assert.equal(sheetFrames(null), 1);
  });

  it('cuts frames from an even grid and from a packed sheet', () => {
    const n = normaliseCreature(goat());
    assert.deepEqual(frameBox(n, 9, { w: 800, h: 400 }), { x: 100, y: 100, w: 100, h: 100, ox: 0, oy: 0, cw: 100, ch: 100 });
    const p = normaliseCreature(goat({ sheet: { w: 200, h: 150, rects: [[1, 1, 40, 60, 80, 90], [50, 1, 90, 30, 10, 20]] } }));
    assert.deepEqual(frameBox(p, 1, { w: 999, h: 999 }), { x: 50, y: 1, w: 90, h: 30, ox: 10, oy: 20, cw: 200, ch: 150 });
  });

  it('a clip loops, and a trick played once stops on its last frame', () => {
    const c = { from: 4, count: 3, fps: 10 };
    assert.deepEqual([0, 0.1, 0.2, 0.3, 0.45].map((t) => clipFrame(c, t)), [4, 5, 6, 4, 5]);
    assert.deepEqual([0, 0.25, 3].map((t) => clipFrame(c, t, false)), [4, 6, 6]);
  });

  it('a walker strolls and rests inside its range, facing the way it goes', () => {
    const mind = createCreatureMind(normaliseCreature(goat({ move: { kind: 'walk', from: 180, to: 420, speed: 60 }, rest: [0.5, 1] })), 'seed');
    const seen = new Set();
    let last = 300;
    let [lo, hi] = [300, 300];
    run(mind, 60, (o) => {
      assert.ok(o.x >= 180 && o.x <= 420, `x ${o.x}`);
      if (o.x !== last) assert.equal(Math.sign(o.x - last), o.face);
      [lo, hi, last] = [Math.min(lo, o.x), Math.max(hi, o.x), o.x];
      seen.add(mind.mode);
    });
    assert.ok(hi - lo > 100, `it goes somewhere (${lo}..${hi})`);
    assert.deepEqual([...seen].sort(), ['rest', 'walk']);
  });

  it('a swimmer never stops short of its ends, and a train comes round again', () => {
    const fish = createCreatureMind(normaliseCreature(goat({ move: { kind: 'float', from: 0, to: 200, speed: 80, rise: 20 }, x: 100 })), 's');
    const dirs = new Set();
    run(fish, 20, (o) => { assert.ok(o.x >= 0 && o.x <= 200 && Math.abs(o.dy) <= 20); dirs.add(o.face); });
    assert.equal(dirs.size, 2);
    const train = createCreatureMind(normaliseCreature(goat({ move: { kind: 'pass', from: -100, to: 300, speed: 200 }, rest: [1, 1] })), 's');
    let gone = 0;
    let back = 0;
    let shown = true;
    run(train, 15, (o) => { if (shown && !o.shown) gone += 1; if (!shown && o.shown) back += 1; shown = o.shown; if (o.shown) assert.equal(o.face, 1); });
    assert.ok(gone >= 2 && back >= 2, `${gone} gone, ${back} back`);
  });

  it('under reduced motion it stands on its first frame until asked', () => {
    const mind = createCreatureMind(normaliseCreature(goat({ move: { kind: 'walk', from: 0, to: 900 }, habits: ['eat'] })), 's', { calm: true });
    run(mind, 30, (o) => assert.deepEqual([o.x, o.frame], [300, 0]));
    mind.play('eat');
    assert.equal(mind.step(0.2).frame, 25);
  });

  it('answers a hello with its lines in turn, and a verb with its clip and its line', () => {
    const n = normaliseCreature(goat());
    assert.deepEqual(creatureVerbs(n).map((v) => [v.id, v.label]), [[HELLO_VERB.id, 'Say hello'], ['creature_0', 'Feed'], ['creature_1', 'Look']]);
    assert.deepEqual([0, 1, 2].map((t) => creatureAnswer(n, HELLO_VERB.id, t).says), ['One.', 'Two.', 'One.']);
    assert.deepEqual(creatureAnswer(n, 'creature_0'), { clip: 'eat', says: 'Crunch.' });
    assert.deepEqual(creatureAnswer(n, 'creature_1'), { clip: null, says: 'It looks back.' });
    assert.equal(creatureAnswer(n, 'creature_9'), null);
    assert.deepEqual(creatureVerbs(normaliseCreature(goat({ name: undefined }))), [], 'without a name it is scenery');
    assert.deepEqual(creatureVerbs(normaliseCreature(goat({ guide: false, says: [], clips: {} }))).map((v) => v.label), ['Feed', 'Look']);
  });
});

describe('the field guide (js/map-field-guide.js)', () => {
  const streets = [
    { tsid: 'GZA', label: 'Lane', creatures: [goat(), goat({ id: 'creature_2', name: 'Socks' }), goat({ id: 'creature_3', name: undefined }), goat({ id: 'creature_4', name: 'Fountain', guide: false })] },
    { tsid: 'GZB', label: 'End', creatures: [goat({ name: 'Doris' })] },
    { tsid: 'GZC', label: 'Empty' },
  ];
  it('lists everyone with a name, street by street', () => {
    assert.deepEqual(fieldGuide(streets).map((g) => [g.label, g.who.map((w) => w.name)]), [['Lane', ['Trousers', 'Socks']], ['End', ['Doris']]]);
    assert.equal(createFieldGuide(null, []), null, 'a map with nobody in it has no guide');
  });
  it('counts each meeting once, and says when a street and the map are done', () => {
    const g = createFieldGuide(null, fieldGuide(streets), { title: 'Mossy' });
    assert.deepEqual([g.meet('GZA/creature_1').fresh, g.meet('GZA/creature_1').fresh, g.met], [true, false, 1]);
    assert.equal(g.meet('GZA/creature_9').fresh, false);
    assert.deepEqual([g.meet('GZA/creature_2').street, g.met], ['Lane', 2]);
    const end = g.meet('GZB/creature_1');
    assert.deepEqual([end.done, end.met, end.all, GUIDE_COPY.all(end.title)], [true, 3, 3, 'Field guide complete! You\'ve met everyone in Mossy.']);
  });
  it('its words have no dashes and never the word the name filter stops', () => {
    for (const f of Object.values(GUIDE_COPY)) assert.doesNotMatch(typeof f === 'function' ? f('x', 9) : f, /[–—]|glitch/i);
  });
});

describe('in the game and the editor', () => {
  it('lamps are out by day, lit at night, and always lit indoors', () => {
    assert.deepEqual([lampShare(0), lampShare(0.035), lampShare(0.3), lampShare(0, true)], [0, 0, 1, 1]);
    assert.ok(lampShare(0.16) > 0.3 && lampShare(0.16) < 0.8);
  });
  it('the feature gives nothing, takes nothing and saves nothing', () => {
    const src = readFileSync(join(GAME_DIR, 'public/js/features/map-creatures-feature.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(src, /engine\.(save|inv|pc|grant|achievement|shiftMetabolic|streetSlot|giveItem)|fetch\(|innerHTML/);
    assert.doesNotMatch(readFileSync(join(GAME_DIR, 'public/js/map-field-guide.js'), 'utf8'), /innerHTML|localStorage|fetch\(/);
  });
  it('clips and verbs as lines of text, both ways, with a line it cannot read named', () => {
    const { clips } = goat();
    assert.deepEqual(parseClips(clipLines(clips), 32), { clips });
    assert.deepEqual(parseClips('blink 3', 32), { clips: { blink: { from: 3, count: 1, fps: 10 } } });
    assert.match(parseClips('walk 8-40 @12', 32).error, /frames 0 to 31/);
    assert.match(parseClips('walk fast', 32).error, /not a clip/);
    const verbs = goat().verbs;
    assert.deepEqual(parseVerbs(verbLines(verbs)), verbs);
    assert.deepEqual(parseVerbs('Wave\n\nFeed | eat'), [{ label: 'Wave' }, { label: 'Feed', clip: 'eat' }]);
    assert.deepEqual(frameSize({ w: 1600, h: 720 }, 8, 4), { w: 100, h: 90 });
  });
  it('a map uses only its own pictures for creatures', () => {
    const zone = { assets: { gz_u7_goat: { origin: 'player' } }, streets: [] };
    const add = (sprite) => playerRefusal([{ op: 'creature.add', street: 'lane', creature: goat({ sprite }) }], zone);
    assert.equal(add('gz_u7_goat'), '');
    assert.equal(add('bush_3'), '');
    assert.match(add('gz_u9_goat'), /uploaded into this map/);
  });
});

describe('what the zoo turned up', () => {
  it('a guest asks for a shared map with no nonce at all: an empty one was refused, so nobody signed out could play', async () => {
    const { createBuilderApi } = await import('../public/js/builder/api.js?fresh=guest');
    const seen = [];
    const api = createBuilderApi({ fetchImpl: async (url, o = {}) => { seen.push([String(url), o.headers || {}]); return /rest-nonce/.test(url) ? { ok: false, status: 400, text: async () => '0' } : { ok: true, status: 200, headers: new Map(), json: async () => ({ streets: {} }) }; } });
    await api.call('maps/drafts/m1-abc123/play');
    const [, headers] = seen.at(-1);
    assert.equal('X-WP-Nonce' in headers, false);
  });
  it('the picture decoder answers only in its own worker, never in the validator\'s', () => {
    assert.match(readFileSync(join(GAME_DIR, 'public/js/image-decode-worker.js'), 'utf8'), /inWorker && globalThis\.location\?\.href === import\.meta\.url/);
  });
});

describe('the site (BuilderOps::check)', { skip: skipWithoutSite || (!HAS_PHP && 'no php') }, () => {
  const check = (list) => {
    const code = `spl_autoload_register(static function ($c) { $f = ${JSON.stringify(join(SITE_DIR, 'src/'))} . str_replace('Groddle\\\\Minn\\\\', '', $c) . '.php'; if (is_file($f)) { require $f; } });
      $m = new ReflectionMethod('Groddle\\\\Minn\\\\BuilderOps', 'creatureProblems'); $in = json_decode(stream_get_contents(STDIN));
      echo json_encode(array_map(static fn ($l) => $m->invoke(null, $l, 40), $in));`;
    return JSON.parse(execFileSync(PHP, ['-r', code], { input: JSON.stringify(list) }).toString());
  };
  it('takes a good creature, and names what is wrong with a bad one', () => {
    const [good, none, many, words, dash, frames, move, verbs, rects] = check([
      [goat({ move: { kind: 'walk', from: 0, to: 9 } })], null, Array.from({ length: 41 }, () => goat()),
      [goat({ says: ['This is a glitch.'] })], [goat({ about: 'Goat — loud' })], [goat({ sheet: { cols: 60, rows: 60 } })],
      [goat({ move: { kind: 'teleport', from: 0, to: 1 } })], [goat({ verbs: Array.from({ length: 13 }, () => ({ label: 'x' })) })], [goat({ sheet: { w: 9, h: 9, rects: [[1, 2]] } })],
    ]);
    assert.deepEqual([good, none], [[], []]);
    assert.match(many[0][1], /At most 40 creatures/);
    for (const bad of [words, dash]) assert.match(bad[0][1], /no rude words/);
    assert.match(frames[0][1], new RegExp(`1 to ${CREATURE_LIMITS.frames} frames`));
    assert.match(move[0][1], /walk, float or pass/);
    assert.match(verbs[0][1], /at most 12 verbs/);
    assert.match(rects[0][1], /\[x, y, w, h, ox, oy\]/);
  });
  it('takes a route whose points name clips, and refuses anything else there', () => {
    const route = (clips) => [goat({ move: { kind: 'path', points: [[0, 0, 1], [9, 0]], clips } })];
    const [good, name, extra, shape] = check([[goat({ move: { kind: 'path', points: [[0, 0, 1], [9, 0]], ease: true, clips: [{ wait: 'eat', walk: 'walk' }, null] } })], route([{ wait: '<b>' }]), route([{ says: 'eat' }]), route('eat')]);
    assert.deepEqual(good, []);
    for (const bad of [name, extra, shape]) assert.match(bad[0][1], /one for each point/);
  });
  it('a map\'s card shows its own cover, and only a player\'s kept picture of that name', () => {
    const code = `spl_autoload_register(static function ($c) { $f = ${JSON.stringify(join(SITE_DIR, 'src/'))} . str_replace('Groddle\\\\Minn\\\\', '', $c) . '.php'; if (is_file($f)) { require $f; } });
      echo json_encode(array_map(static fn ($z) => Groddle\\Minn\\BuilderStore::cover('m7-abc123', $z), json_decode(stream_get_contents(STDIN))));`;
    const sha = 'a'.repeat(64);
    const zone = (name, row) => ({ assets: { [name]: { origin: 'player', sha256: sha, ...row } } });
    const got = JSON.parse(execFileSync(PHP, ['-r', code], { input: JSON.stringify([zone('gz_u7_cover'), zone('gz_u7_zoo_cover'), zone('gz_u7_covers'), zone('gz_u7_cover', { origin: 'new' }), zone('gz_u7_cover', { sha256: 'x"' }), {}]) }).toString());
    assert.deepEqual(got, [`/maps-art/m7-abc123/${sha}`, `/maps-art/m7-abc123/${sha}`, null, null, null, null]);
  });
});

describe('on a tinted layer', () => {
  it('a layer\'s colour is baked into its decos only, never into a creature or gadget, the outline round one, nor one that has gone', () => {
    const src = readFileSync(join(GAME_DIR, 'public/js/street-render.js'), 'utf8');
    const bake = src.slice(src.indexOf('function bakeLayerColour('), src.indexOf('function lookOf('));
    assert.match(bake, /const decos = sprites\.filter\(\(child\) => child instanceof PIXI\.Sprite && !child\.destroyed && !child\.ownCull && /);
    for (const f of ['map-creatures.js', 'map-gadgets.js']) assert.match(readFileSync(join(GAME_DIR, 'public/js', f), 'utf8'), /\.ownCull = true/);
  });
});

describe('a route with work on it (move.clips)', () => {
  const porter = (move = {}) => ({
    id: 'creature_9', sprite: 'gz_u7_porter', x: 0, y: 0, w: 60, h: 60, sheet: { cols: 5, rows: 1 },
    clips: { idle: { from: 0, count: 1, fps: 1 }, walk: { from: 1, count: 1, fps: 1 }, lift: { from: 2, count: 2, fps: 2 }, carry: { from: 4, count: 1, fps: 1 } },
    move: { kind: 'path', points: [[0, 0, 1.75], [100, 0, 1]], speed: 100, loop: 'back', clips: [{ wait: 'lift', walk: 'carry' }, null], ...move },
  });
  it('waits, carries and comes back in the clips its points name', () => {
    const mind = createCreatureMind(normaliseCreature(porter()), 's');
    const at = (secs) => { let o; for (let i = 0; i < Math.round(secs * 20); i += 1) o = mind.step(0.05); return o.frame; };
    assert.equal(at(0.25), 2, 'lifts from the start');
    assert.equal(at(1), 3, 'held at its end when the wait is not twice as long');
    assert.equal(at(1), 4, 'carries');
    assert.equal(at(1), 0, 'stands as usual where no clip is named');
    assert.equal(at(1), 1, 'and walks back empty-handed');
    assert.equal(at(0.75), 2, 'then lifts again from the start');
  });
  it('with ease, brakes and gathers way in the same time', () => {
    const xs = (ease) => { const mind = createCreatureMind(normaliseCreature(porter({ clips: undefined, ease })), 's'); const out = []; for (let i = 0; i < 100; i += 1) out.push(mind.step(0.05).x); return out; };
    const [plain, eased] = [xs(undefined), xs(true)];
    assert.ok(eased[38] < plain[38] && eased[50] > plain[50], 'behind at first, ahead later');
    assert.equal(eased[60], 100);
    assert.equal(plain[60], 100);
  });
  it('drops a clip it does not have, and goes on without any', () => {
    assert.equal(normaliseCreature(porter({ clips: [{ wait: 'juggle' }] })).move.clips, undefined);
    assert.deepEqual(normaliseCreature(porter({ clips: [null, { walk: 'carry', wait: 'juggle' }, { wait: 'lift' }] })).move.clips, [null, { walk: 'carry' }]);
  });
});

describe('how far a clip gets', () => {
  it('is read off the frames it plays, at the size they are drawn', () => {
    const n = normaliseCreature(goat({ w: 100, h: 80, sheet: { w: 200, h: 160, rects: [[0, 0, 80, 100, 60, 60], [80, 0, 130, 100, 60, 60]] }, clips: { idle: { from: 0, count: 1 }, lick: { from: 0, count: 2 } } }));
    assert.deepEqual([clipReach(n, 'idle'), clipReach(n, 'lick'), clipReach(n, 'none')], [20, 45, 0]);
    assert.equal(clipReach(normaliseCreature(goat()), 'eat'), 0, 'a plain grid does not say');
  });
});

describe('what a row costs', () => {
  it('is the energy beside its name, as a Butterfly\'s Milk has, and nothing when it costs none or gives some', () => {
    const n = normaliseCreature(goat({ says: [], verbs: [{ label: 'Pet', energy: -5, mood: 4 }, { label: 'Nap', energy: 18 }, { label: 'Look', mood: 1 }] }));
    assert.deepEqual(creatureVerbs(n).map((v) => [v.label, v.energy]), [['Pet', 5], ['Nap', undefined], ['Look', undefined]]);
  });
});

describe('who says hello', () => {
  const labels = (over) => creatureVerbs(normaliseCreature(goat({ clips: { idle: { from: 0, count: 1 }, hello: { from: 1, count: 2 } }, ...over }))).map((v) => v.label);
  it('only one with a line to say, or with nothing else to do', () => {
    const verbs = [{ label: 'Milk the goat' }];
    assert.deepEqual(labels({ says: [], verbs }), ['Milk the goat']);
    assert.deepEqual(labels({ says: ['Meh.'], verbs }), ['Say hello', 'Milk the goat']);
    assert.deepEqual(labels({ says: [], verbs, moods: [{ when: ['fed'], says: ['Meh!'] }] }), ['Say hello', 'Milk the goat']);
    assert.deepEqual(labels({ says: [], verbs: [] }), ['Say hello'], 'it can still be met');
  });
});

describe('a click that does the one thing (click: true)', () => {
  const box = { id: 'box', name: 'A box', pic: { sprite: 'gz_u7_box', w: 30, h: 30 } };
  const n = normaliseCreature(goat({ click: true, verbs: [{ label: 'Hand it over', takes: 'box', hide: true, says: 'Ta.' }, { label: 'Ask', needs: ['!met'], hide: true, says: 'Hm.' }] }));
  const shelf = normaliseCreature(goat({ id: 'creature_2', name: 'Shelf', guide: false, says: [], clips: { idle: { from: 0, count: 1 } }, click: true, verbs: [{ label: 'Take it', gives: box }] }));
  const target = { classId: 'map_creature', firstVerb: true };
  it('runs the first verb that can be done, and says hello when there is none', () => {
    const visit = createVisit({ world: plainWorld() });
    visit.know('a', n);
    visit.know('b', shelf);
    const click = () => oneClickChoice(target, () => creatureVerbs(n, '', visit.rows(n, 'a', 1000))).verb.label;
    assert.equal(click(), 'Ask');
    visit.choose(n, 'a', 1, { tsid: 's', x: 0, y: 0 }, 1000);
    assert.equal(click(), HELLO_VERB.label, 'nothing left to do but talk');
    visit.choose(shelf, 'b', 0, { tsid: 's', x: 0, y: 0 }, 1000);
    assert.equal(click(), 'Hand it over', 'what you carry comes first');
  });
  it('opens the menu when nothing can be done, and for everyone without it', () => {
    assert.deepEqual(oneClickChoice(target, [{ id: 'creature_0', label: 'Take one', enabled: false, reason: 'Come back tomorrow.' }]), { kind: 'menu' });
    assert.equal(oneClickChoice({ classId: 'map_creature' }, [{ id: 'creature_0', enabled: true }]), null);
    assert.equal(normaliseCreature(goat()).click, undefined);
    assert.equal(creatureVerbs(normaliseCreature(goat()))[0].id, HELLO_VERB.id, 'its menu is as it was');
  });
});

describe('coming back', () => {
  const steps = (mind, secs) => { let o; for (let i = 0; i < Math.round(secs * 20); i += 1) o = mind.step(0.05); return o.x; };
  it('a route gone once stays at its end, and starts over when it is called again', () => {
    const mind = createCreatureMind(normaliseCreature(goat({ move: { kind: 'path', points: [[0, 0, 0.5], [100, 0, 1], [300, 0]], speed: 100, loop: 'once' } })), 's');
    assert.equal(steps(mind, 10), 300);
    assert.equal(steps(mind, 30), 300);
    mind.again();
    assert.equal(steps(mind, 0.4), 0);
    assert.equal(steps(mind, 10), 300);
  });
  it('plays its come clip once as it turns up, then stands', () => {
    const mind = createCreatureMind(normaliseCreature(goat({ clips: { idle: { from: 0, count: 1, fps: 1 }, come: { from: 8, count: 4, fps: 8 } } })), 's');
    mind.again();
    mind.step(0.05);
    assert.equal(mind.out.frame, 8);
    steps(mind, 1);
    assert.equal(mind.out.frame, 0);
  });
  it('something passing by keeps its place in the row, and is seen again as it next comes round', () => {
    const belt = (x) => createCreatureMind(normaliseCreature(goat({ x, rest: [2, 2], move: { kind: 'pass', from: 0, to: 1000, speed: 100 } })), `s${x}`);
    const [a, b] = [belt(100), belt(400)];
    assert.equal(steps(a, 1), 200, 'starts where it stands');
    steps(b, 1);
    a.again();
    a.step(0.05);
    b.step(0.05);
    assert.equal(a.out.shown, false);
    const at = steps(a, 14);
    assert.equal(a.out.shown, true);
    assert.ok(Math.abs(steps(b, 14) - at - 300) < 12, 'still as far apart');
  });
});

describe('a timetable, and the way off (round:, goes, bare)', () => {
  const arms = [{ tsid: 'GZDEPOT', label: 'Depot', when: ['round:68:0-16'], why: 'It is moving.' }, { tsid: 'GZIX', label: 'Ix', when: ['round:68:36-52'], why: 'It is moving.' }];
  it('goes round by itself, the same for everybody', () => {
    assert.deepEqual([0, 15.9, 16, 40, 68, 84].map((s) => inRound(68, '0-16+36-52', s)), [true, true, false, true, true, false]);
    assert.deepEqual([61, 3, 5].map((s) => inRound(68, '60-4', s)), [true, true, false], 'over the end');
    let now = 0;
    const visit = createVisit({ world: plainWorld({ clock: () => now }) });
    assert.equal(visit.all('', ['round:68:0-16', '!round:68:20-30']), true);
    now = 20_000;
    assert.equal(visit.all('', ['round:68:0-16']), false);
    for (const re of [CONDITION, MAP_CONDITION]) {
      assert.ok(re.test('round:68:0-16+36-52') && re.test('!round:90:5-9'));
      assert.ok(!re.test('round:68') && !re.test('round:0:1-2') && !re.test('round:68:0-1+'));
    }
  });
  it('takes the arm that is open, or says why there is none', () => {
    const street = { ways: [{ id: 'signpost_1', connects: arms }] };
    const at = (s) => (c) => createVisit({ world: plainWorld({ clock: () => s * 1000 }) }).all('', c);
    const go = (s) => wayFrom(street, 'signpost_1', (_, c) => at(s)(c));
    assert.equal(go(3).arm.tsid, 'GZDEPOT');
    assert.equal(go(40).arm.tsid, 'GZIX');
    assert.equal(go(25).why, 'It is moving.');
    assert.equal(closedArm(street, 'GZIX', (_, c) => at(3)(c)), 'It is moving.');
    assert.equal(normaliseCreature(goat({ verbs: [{ label: 'Climb down', goes: 'signpost_1' }, { label: 'Hop', goes: 'GZDEPOT' }] })).verbs.map((v) => v.goes).join(), 'signpost_1,');
  });
  it('walking up to it can be enough', () => {
    const edge = normaliseCreature(goat({ name: undefined, near: { dist: 40, when: ['round:68:0-16'], goes: 'signpost_1', rest: 1 } }));
    let now = 20_000;
    const visit = createVisit({ world: plainWorld({ clock: () => now }) });
    const near = (dx) => visit.sense(edge, 'e', { dx, speed: 0, dt: 0.1, now });
    assert.equal(near(10), null, 'shut while it moves');
    now = 70_000;
    assert.equal(near(200), null);
    assert.equal(near(10).goes, 'signpost_1');
  });
  it('a bare post is kept as a way and never as a sign', () => {
    const line = { id: 'plat_1', x1: -100, y1: -50, x2: 100, y2: -50, pc_perm: -1, item_perm: -1 };
    const street = { tsid: 'GZTESTBARE1', label: 'Truck', bounds: { l: -500, r: 500, t: -400, b: 0 }, platforms: [line], ladders: [], layers: [{ id: 'middleground', name: 'middleground', z: 0, w: 1000, h: 400, decos: [{ id: 'd_1', sprite: 'x', x: 0, y: 0, w: 1, h: 1 }] }], signposts: [{ id: 'signpost_1', x: 0, y: -50, w: 1, h: 1, bare: true, connects: arms }, { id: 'signpost_2', x: 50, y: -50, w: 1, h: 1, connects: arms }] };
    registerDraftStreets({}, { GZTESTBARE1: street });
    return import('../public/js/street-loader.js?v=d2ec8002').then(async (m) => {
      const s = await m.loadStreetData('GZTESTBARE1');
      assert.deepEqual([s.signposts.map((p) => p.id), s.ways.map((p) => p.id)], [['signpost_2'], ['signpost_1']]);
    });
  });
});
