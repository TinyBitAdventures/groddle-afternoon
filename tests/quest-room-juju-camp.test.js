/**
 * Carry That Weight (help_juju_bandits, help_juju_bandits_2): the Juju
 * Hideout room and the dig-site hunt (public/js/quest-rooms/juju-camp.js).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as kit from '../public/js/quest-rooms/kit.js?v=854b1155';
import * as mod from '../public/js/quest-rooms/juju-camp.js?v=dbc12b99';
import { JUJU_CAMP_FILES } from '../public/js/juju-camp-art.js?v=4aa81c05';
import { LAYOUT as CAMP_ART } from '../public/js/quest-rooms/juju-hideout-art.js?v=a7b1c5ae';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const street = (tsid) => JSON.parse(readFileSync(join(ROOT, 'assets', 'streets', `${tsid}.json`), 'utf8'));
const quests = JSON.parse(readFileSync(join(ROOT, 'assets', 'content', 'quests.json'), 'utf8'));
const questDef = (id) => (Array.isArray(quests) ? quests : quests.quests || Object.values(quests)).find?.((q) => q.classTsid === id) || quests[id] || quests.quests?.[id];

/** A seeded rng for deterministic picks. */
function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

describe('Carry That Weight hint table (buildHintTable)', () => {
  it('has four hubs of five streets, each an imported street with a juju_dig box', () => {
    assert.deepEqual(mod.HUBS, ['baqala', 'zhambu', 'xalanga', 'choru']);
    for (const hub of mod.HUBS) assert.equal(Object.keys(mod.HINTS[hub]).length, 5, hub);
    const all = mod.HUBS.flatMap((h) => Object.keys(mod.HINTS[h]));
    assert.equal(all.length, 20);
    assert.deepEqual([...all].sort(), Object.keys(mod.LOCATION_TSIDS).sort());
    for (const loc of all) {
      const tsid = mod.streetForLocation(loc);
      assert.ok(existsSync(join(ROOT, 'assets', 'streets', `${tsid}.json`)), `${loc} ${tsid}`);
      const s = street(tsid);
      const box = mod.digBox(s);
      assert.ok(box, `${loc} has juju_dig`);
      // The box sits inside the street and over a walkable surface.
      const width = s.bounds.r - s.bounds.l;
      assert.ok(box.x >= 0 && box.x <= width, `${loc} box x ${box.x}`);
      // You can stand inside it: some walkable surface under the box falls in its band.
      const standable = s.platforms.some((p) => {
        if (p.pc_perm === 1) return false;
        const x1 = p.x1 - s.bounds.l;
        const x2 = p.x2 - s.bounds.l;
        for (let x = box.x - box.w / 2; x <= box.x + box.w / 2; x += 10) {
          if (x < Math.min(x1, x2) || x > Math.max(x1, x2)) continue;
          const y = p.y1 + ((x - x1) / (x2 - x1 || 1)) * (p.y2 - p.y1) - s.bounds.t;
          if (mod.inDigBox(box, x, y)) return true;
        }
        return false;
      });
      assert.ok(standable, `${loc} box is standable`);
      assert.ok(mod.isClueStreet({ location: loc }, tsid));
      assert.ok(mod.isClueStreet({ location: loc }, mod.LOCATION_TSIDS[loc]));
    }
  });

  it('keeps the source text and titles', () => {
    assert.equal(mod.HINTS.baqala.dust_path.text, 'Dead-end on a trail of dust. Behind the big tree.');
    assert.equal(mod.HINTS.choru.putter_track.text, 'If you try golfing in the northeast, avoid this dirt trap.');
    for (const hub of mod.HUBS) {
      for (const clue of Object.values(mod.HINTS[hub])) assert.equal(clue.title, `Hidden in ${hub[0].toUpperCase()}${hub.slice(1)}`);
    }
  });

  it('matches the quest data (three clues, the Paperweight, the 21 locations)', () => {
    const q1 = questDef('help_juju_bandits');
    const q2 = questDef('help_juju_bandits_2');
    assert.ok(q1 && q2);
    const clue = q1.requirements.find((r) => r.name === 'solve_clue');
    assert.equal(clue.num, mod.CLUES);
    assert.ok(q1.requirements.some((r) => r.type === 'item' && r.classId === 'juju_paperweight'));
    assert.equal(q1.locations.length, 21);
    assert.equal(q2.requirements[0].name, 'return_weight');
    assert.equal(q2.rewards.xp, 1000);
    assert.equal(q2.rewards.currants, 500);
    assert.equal(q2.rewards.mood, 250);
    assert.deepEqual(q1.chainOffers, ['help_juju_bandits_2']);
  });
});

describe('Carry That Weight hunt rules', () => {
  it('picks the first hub from where you accept (default Choru)', () => {
    assert.equal(mod.hubForStart('86'), 'baqala');
    assert.equal(mod.hubForStart(91), 'zhambu');
    assert.equal(mod.hubForStart('95'), 'xalanga');
    assert.equal(mod.hubForStart('90'), 'choru');
    assert.equal(mod.hubForStart('27'), 'choru');
    assert.equal(mod.hubForStart(''), 'choru');
    const h = mod.newHunt('86', rng(4));
    assert.equal(h.hub, 'baqala');
    assert.ok(mod.HINTS.baqala[h.location]);
    assert.equal(h.hint, 0);
    assert.ok(['red', 'green', 'yellow'].includes(h.color));
  });

  it('never reuses a hub across the three clues', () => {
    for (let seed = 1; seed < 200; seed++) {
      const r = rng(seed);
      const h = mod.newHunt(['86', '91', '95', '90', ''][seed % 5], r);
      const hubs = [h.hub];
      for (let i = 1; i < mod.CLUES; i++) {
        assert.ok(mod.nextClue(h, r));
        hubs.push(h.hub);
        assert.ok(mod.clueFor(h));
      }
      assert.equal(new Set(hubs).size, mod.CLUES, hubs.join());
    }
    const h = mod.newHunt('90', rng(2));
    for (let i = 0; i < 3; i++) mod.nextClue(h, rng(i + 3));
    assert.equal(mod.nextClue(h), false, 'four hubs only');
  });

  it('arms digging only after the box, within +-100 px of it', () => {
    const box = { x: 1000, y: 900, w: 400, h: 200 };
    assert.deepEqual(mod.digRange(box), { left: 700, right: 1300 });
    assert.ok(mod.inDigBox(box, 1000, 900));
    assert.ok(mod.inDigBox(box, 1000, 990));
    assert.ok(!mod.inDigBox(box, 1000, 1010));
    assert.ok(!mod.inDigBox(box, 1000, 650));
    assert.ok(!mod.inDigBox(box, 1250, 900));
    const armed = mod.digRange(box);
    assert.ok(!mod.canDig({ armed: null, x: 1000 }));
    assert.ok(mod.canDig({ armed, x: 1290 }));
    assert.ok(!mod.canDig({ armed, x: 1300 }));
    assert.ok(!mod.canDig({ armed, x: 1000, hasPaperweight: true }));
    assert.equal(mod.digOutcome(1), 'next');
    assert.equal(mod.digOutcome(2), 'next');
    assert.equal(mod.digOutcome(3), 'paperweight');
  });

  it('keeps the source messages and timers', () => {
    assert.equal(mod.TEXT.digHere, 'Seems like this might be a good place to dig…');
    assert.equal(mod.TEXT.cantDig, "There's nothing to dig up here.");
    assert.equal(mod.TEXT.exitPrompt, "All done here! Press OK when you're ready to leave.");
    assert.equal(mod.OPEN_HINT_MS, 1500);
    // The 5 * 60 exit delay is the "Are you stuck?" prompt, not a clock.
    assert.equal(mod.EXIT_PROMPT_MS, 300_000);
    assert.equal(mod.room.durationMs, 0);
    assert.equal(mod.room.exitPromptMs, 300_000);
    assert.equal(mod.HUNT_KEY, 'room:juju_camp:hunt');
  });

  it('"All done here!" is one OK in the prompt stack that leaves at once (offerCampExit)', async () => {
    const gsjs = join(ROOT, '../../glitch-GameServerJS');
    if (existsSync(join(gsjs, 'quests/help_juju_bandits.js'))) {
      const q = readFileSync(join(gsjs, 'quests/help_juju_bandits.js'), 'utf8');
      // help_juju_bandits.js 324-337: a prompts_add, icon_buttons, no timeout, one OK -> instances_exit_via_prompt.
      assert.match(q, /function offerCampExit\(\)\{\s*this\.owner\.instances_cancel_exit_prompt\('juju_camp'\);\s*this\.owner\.prompts_add\(\{\s*txt\s*: "All done here! Press OK when you're ready to leave\.",\s*icon_buttons\s*: true,\s*timeout\s*: 0,\s*choices\s*: \[\s*\{ value : 'yes', label : 'OK' \}\s*\],\s*callback\s*: 'instances_exit_via_prompt',/);
      // npc_juju_grandma.js giveItems: the hint opens, then the prompt, with nothing in between.
      assert.match(readFileSync(join(gsjs, 'items/npc_juju_grandma.js'), 'utf8'), /q\.openHint\(\);\s*q\.offerCampExit\(\);/);
    }
    const log = [];
    let answer;
    const ctx = {
      run: { questId: 'help_juju_bandits' },
      data: {},
      cancelStuckPrompt: () => log.push('cancel'),
      prompt: (opts) => {
        log.push(['prompt', opts]);
        return new Promise((resolve) => { answer = resolve; });
      },
      fx: () => false,
      leave: (opts) => log.push(['leave', opts]),
    };
    mod.offerCampExit(ctx);
    assert.equal(log[0], 'cancel', 'instances_cancel_exit_prompt first');
    const [, opts] = log[1];
    assert.equal(opts.text, mod.TEXT.exitPrompt);
    assert.equal(opts.iconButtons, true);
    assert.deepEqual(opts.choices, [{ label: 'OK', value: 'yes' }], 'one OK, no "Not yet"');
    assert.equal(opts.timeout, undefined, 'timeout 0: it stays');
    assert.equal(opts.modal, undefined, 'the prompt stack, not the centre card');
    assert.equal(ctx.data.campExitAsked, true);
    answer('yes');
    await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(log[2], ['leave', { transition: false }]);
    // The room's own code has no centre conversation for it any more.
    const src = readFileSync(join(ROOT, 'js/quest-rooms/juju-camp.js'), 'utf8');
    assert.doesNotMatch(src, /text: TEXT\.exitPrompt,\s*choices: \[\{ label: 'OK', value: 'ok' \}, \{ label: 'Not yet'/);
    assert.doesNotMatch(src, /converse\(\{[^}]*TEXT\.exitPrompt/);
  });
});

describe('Juju Hideout room', () => {
  it('has Grandma’s conversations and the grandson scene lines', () => {
    assert.equal(mod.GRANDMA.explain_task.length, 6);
    assert.equal(mod.GRANDMA.explain_task.at(-1).response, 'OK.');
    assert.equal(mod.KID_LINES.length, 8);
    assert.equal(mod.GRANDMA_LINES.length, 8);
    assert.deepEqual([...mod.ANGRY_LINES], [0, 1, 4, 5]);
    assert.equal(mod.FIRST_LINE, 7);
    assert.equal(mod.SCENE.walkSpeed, 150);
    // The kid's 8.5 s timer covers the 1254 px walk at 150 px/s.
    const walk = Math.abs(mod.SCENE.kidStopX - mod.SCENE.kidSpawnX) / mod.SCENE.walkSpeed;
    assert.ok(walk * 1000 <= mod.SCENE.walkMs, `${walk}s`);
  });

  it('puts spawn, Grandma, the kid path and the trigger line on one floor inside the camp', () => {
    const plats = mod.campPlatforms(kit);
    assert.ok(plats.length >= 1);
    const W = mod.BOUNDS.r - mod.BOUNDS.l;
    for (const x of [mod.SPAWN.x, mod.GRANDMA_X, mod.SCENE.kidSpawnX, mod.SCENE.kidStopX, mod.SCENE.pcTriggerX]) {
      assert.ok(mod.sx(x) > 40 && mod.sx(x) < W - 40, `x ${x}`);
    }
    // Spawn drops a few px onto the floor; the room shows ~300 px above it.
    const drop = mod.floorAt(mod.SPAWN.x) - mod.SPAWN.y;
    assert.ok(drop >= 0 && drop < 20, `drop ${drop}`);
    // Grandma sits left of the kid's stop and of the -2000 trigger, so meeting her starts the scene.
    assert.ok(mod.GRANDMA_X < mod.SCENE.kidStopX);
    assert.ok(mod.GRANDMA_X + mod.GRANDMA_HIT.w / 2 < mod.SCENE.pcTriggerX);
    // You walk to her from the spawn without passing her box.
    assert.ok(mod.SPAWN.x - mod.GRANDMA_X > mod.GRANDMA_HIT.w);
  });

  it('ships its art', () => {
    const art = join(ROOT, 'assets', 'sprites', 'quest-rooms', 'juju_camp');
    for (const f of ['grandma_idle', 'grandma_talk', 'grandma_angry']) assert.ok(existsSync(join(art, `${f}.webp`)), f);
    for (const c of ['red', 'green', 'yellow']) {
      for (const s of ['spawn', 'walk', 'walk_end', 'shrink']) assert.ok(existsSync(join(art, `bandit_${c}_${s}.webp`)), `${c} ${s}`);
    }
    for (const cls of Object.keys(mod.ITEMS)) assert.ok(existsSync(join(ROOT, 'assets', 'sprites', 'icons', `${cls}.webp`)), cls);
    for (const d of ['juju_grandma_tent_01a_al1', 'juju_grandma_campfire_01a_al1', 'juju_grandma_papers_01a_al1']) {
      assert.ok(existsSync(join(ROOT, 'assets', 'decos', 'groddle', `${d}.webp`)), d);
    }
  });

  it('fails a run left before the first hint and keeps the quest after it', () => {
    const ctx = (given, questId = 'help_juju_bandits') => ({ data: { givenItems: given }, questId });
    assert.deepEqual(mod.room.onLeave(ctx(false), 'abandoned'), {});
    assert.deepEqual(mod.room.onLeave(ctx(true), 'complete'), { keepQuest: true, leaveFlag: false, noTurnIn: true });
    assert.deepEqual(mod.room.onLeave(ctx(false, 'help_juju_bandits_2'), 'abandoned'), {});
    assert.deepEqual(mod.room.onLeave(ctx(false, 'help_juju_bandits_2'), 'complete'), { leaveFlag: false });
  });
});

describe('Juju Hideout look (measured from players pictures)', () => {
  const pieces = CAMP_ART.layers.flatMap((l) => l.decos).map(([n, x, b]) => ({ n, x, b }));
  const of = (n) => pieces.filter((d) => d.n === n);
  const chair = JUJU_CAMP_FILES.juju_grandma_chair_01a_al1;

  it('is the picture: its size, a violet sky, three teepees, the fire, two mounds and the paper', () => {
    assert.deepEqual([...CAMP_ART.size], [3000, 1000]);
    assert.deepEqual([mod.BOUNDS.r - mod.BOUNDS.l, mod.BOUNDS.b - mod.BOUNDS.t], [3000, 1000]);
    assert.equal(of('juju_grandma_tent_01a_al1').length, 3);
    assert.equal(of('juju_grandma_campfire_01a_al1').length, 1);
    const mounds = pieces.filter((d) => d.n.startsWith('stalagmite_base_'));
    assert.ok(mounds.some((d) => d.x < 1000) && mounds.some((d) => d.x > 2500));
    assert.ok(pieces.some((d) => d.n.startsWith('juju_grandma_papers_')));
    for (const n of new Set(pieces.map((d) => d.n))) assert.ok(existsSync(join(ROOT, 'assets/decos/groddle', `${n}.webp`)), n);
  });

  it("draws Grandma's chair itself, from its plan, where the picture has it", () => {
    const plan = JSON.parse(readFileSync(join(ROOT, '..', 'tools/room-art/juju_camp.json'), 'utf8'));
    assert.match(plan.source, /glitch-locations alpine_landscape\.swf \(CC0\)/);
    const [file, w, h] = chair;
    assert.deepEqual([file, w, h], [plan.pieces.juju_grandma_chair_01a_al1.file, ...plan.pieces.juju_grandma_chair_01a_al1.world]);
    const bytes = readFileSync(join(ROOT, 'assets/sprites/quest-rooms/juju_camp', file));
    assert.equal(createHash('sha256').update(bytes).digest('hex').slice(0, 16), plan.pieces.juju_grandma_chair_01a_al1.sha);
    // Its own size (within a pixel or two), and nobody else draws it.
    assert.ok(Math.abs(mod.CHAIR.w - w) <= 2 && Math.abs(mod.CHAIR.h - h) <= 2, `${mod.CHAIR.w} x ${mod.CHAIR.h}`);
    assert.equal(of('juju_grandma_chair_01a_al1').length, 0);
  });

  it('#276: Grandma sits in her chair and the bandits stand on the walk line', () => {
    const x = mod.sx(mod.GRANDMA_X);
    assert.ok(Math.abs(x - mod.CHAIR.x) < mod.CHAIR.w / 2);
    // The chair's legs end 27 of 416 rows over its file's foot.
    const legs = mod.CHAIR.y - (27 / 416) * mod.CHAIR.h;
    assert.ok(mod.sy(mod.GRANDMA_Y) <= legs + 8 && mod.sy(mod.GRANDMA_Y) > mod.CHAIR.y - mod.CHAIR.h / 2);
    const src = readFileSync(join(ROOT, 'js/quest-rooms/juju-camp.js'), 'utf8');
    assert.match(src, /KID_SHEETS, \{ ax: 148 \/ 240, ay: 185 \/ 254 \}\);\n\s*view\.x = [^\n]+\n\s*view\.y = sy\(floorAt\(SCENE\.kidSpawnX\)\);/);
    assert.match(src, /GRANDMA_SHEETS, \{ ax: 0\.38, ay: 1 \}\);\n\s*view\.x = sx\(GRANDMA_X\);\n\s*view\.y = sy\(GRANDMA_Y\);/);
  });

  it('#514: the walk line is one unbroken floor inside the camp, on the picture\'s ground', () => {
    const ps = mod.campPlatforms(kit);
    assert.equal(Math.min(ps[0].x1, ps[0].x2), 0);
    assert.equal(ps[ps.length - 1].x2, 3000);
    for (let k = 1; k < ps.length; k += 1) assert.deepEqual([ps[k].x1, ps[k].y1], [ps[k - 1].x2, ps[k - 1].y2]);
    // The players in two of the pictures: feet at 920 by the mound and 911 at the spawn.
    assert.ok(Math.abs(mod.sy(mod.floorAt(-2307)) - 920) <= 2);
    assert.ok(Math.abs(mod.sy(mod.floorAt(-852)) - 911) <= 2);
  });
});

/*
 * #607: out of the hideout with the hint and trowel, the hunt goes on outside (Part I had no way
 * back in the source) and the hint you hold always reads: in the source its text lived on the
 * note. A hunt lost from the save is dealt again; Part II put off stays in the quest log.
 */
describe('#607: the hunt goes on after leaving the hideout', () => {
  const fakeWorld = ({ memory = {}, active = true, inv = { note_hint: 1, juju_trowel: 1 }, solved = 0, hubId = '91' } = {}) => {
    let saves = 0;
    return {
      memory,
      get saves() { return saves; },
      engine: { street: { hubId } },
      questMemory: (id) => (memory[id] ||= {}),
      questActive: (id) => active && id === 'help_juju_bandits',
      questProgress: (id, name) => (id === 'help_juju_bandits' && name === 'solve_clue' ? solved : 0),
      count: (cls) => inv[cls] || 0,
      save: () => { saves += 1; },
    };
  };

  it('a blank hunt is dealt again from the clue you were on, keeping the colour', () => {
    const w = fakeWorld({ memory: { [mod.HUNT_KEY]: { color: 'green' } }, solved: 1 });
    const h = mod.liveHunt(w);
    assert.ok(mod.clueFor(h), 'the hint reads');
    assert.equal(h.hint, 2, 'the second hint (one clue solved)');
    assert.equal(h.hub, 'zhambu', 'onAccepted: the hub you stand in (91 Zhambu)');
    assert.equal(h.color, 'green');
    assert.equal(w.saves, 1);
    assert.equal(mod.isClueStreet(h, mod.streetForLocation(h.location)), true);
  });

  it('leaves a live hunt alone, and needs the quest and the hint in hand', () => {
    const live = { hub: 'choru', location: 'tumble_rd', used: ['choru'], hint: 1, color: 'red' };
    const w = fakeWorld({ memory: { [mod.HUNT_KEY]: { ...live } } });
    assert.deepEqual(mod.liveHunt(w), live);
    assert.equal(w.saves, 0);
    for (const opts of [{ active: false }, { inv: { juju_trowel: 1 } }, { inv: { note_hint: 1, juju_paperweight: 1 } }]) {
      const v = fakeWorld(opts);
      assert.equal(mod.clueFor(mod.liveHunt(v)), null);
    }
  });

  it('the world hooks deal it before the hint is read or the trowel digs', () => {
    const src = readFileSync(join(ROOT, 'js', 'quest-rooms', 'juju-camp.js'), 'utf8');
    const enter = src.slice(src.indexOf('onStreetEnter(w, street) {'), src.indexOf('onTick(w) {'));
    assert.match(enter, /liveHunt\(w\);/);
    const verbs = src.slice(src.indexOf('packVerbs(w, cls) {'), src.indexOf('runPackVerb(w, cls, verb) {'));
    assert.match(verbs, /if \(cls === 'juju_trowel' \|\| cls === 'note_hint'\) liveHunt\(w\);/);
  });

  it('Part II put off in the hideout waits in the quest log with Try it (G229)', () => {
    const src = readFileSync(join(ROOT, 'js', 'features', 'quest-instances-feature.js'), 'utf8');
    const offer = src.slice(src.indexOf('export async function offerInRoom('), src.indexOf('export { converse as questRoomConverse };'));
    assert.match(offer, /answer === 'no' && offerCanWait\(def\) && putOffOffer\(engine\.questState, questId\)\.ok/);
    assert.equal(questDef('help_juju_bandits_2')?.needsStart, true, 'onStarted: it can wait (quest.js get_status 1094)');
  });
});
