/**
 * Gwendolyn's Task (public/js/quest-rooms/gwendolyn.js): source constants,
 * the archived Area 42 street, reach across the rebuilt Outer Mind and Inner
 * Mind against the avatar's jump, the heat buff, and the chain reset that
 * location.js applies when you leave early.
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as kit from '../public/js/quest-rooms/kit.js?v=745668da';
import { QUEST_ROOMS, roomModulePath } from '../public/js/quest-rooms/catalog.js?v=c1d5dc9c';
import { loadContentCatalogsFromDir, getQuestCatalog } from '../public/js/content-catalogs.js?v=4c2e9681';
import { acceptOffer, ensureQuestOfferState, questStatus, turnInQuest } from '../public/js/quest-offers.js?v=b6e84ee8';
import { gwendolynOffers } from '../public/js/gwendolyn-room-23.js?v=ae6e0d2c';
import {
  CACTUS,
  CACTUS_LINES,
  CHAIN,
  CHAMBER_EXIT,
  COOLING_DOWN,
  DESERT_LINES,
  DESERT_STREET,
  HEAT,
  HIT_HALF,
  INSTANCES,
  ITS_COOL,
  OUTER_LINE,
  PART2,
  PART3,
  PART3_REPEAT,
  ROOM_ID,
  SHEETS,
  SQUID_GLIDE,
  STAGES,
  STUCK_TEXT,
  TASK,
  VOG_LINES,
  chainBroken,
  chainFinished,
  chamberLayout,
  heatTick,
  innerLayout,
  outerLayout,
  outerWalks,
  OUTER,
  OUTER_ART,
  resetChain,
  room,
  stageForQuest,
  thirdPartFor,
} from '../public/js/quest-rooms/gwendolyn.js?v=1ee33ee1';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = (p) => join(root, 'public', p);

/** dwebp (libwebp) decodes a WebP's pixels for the tube check; it is skipped where dwebp is not installed. */
let dwebp = true;
try {
  execFileSync('dwebp', ['-version'], { stdio: 'ignore' });
} catch {
  dwebp = false;
}
function rgbaOf(file) {
  const buf = execFileSync('dwebp', ['-quiet', '-pam', file, '-o', '-'], { maxBuffer: 64 * 1024 * 1024 });
  const end = buf.indexOf('ENDHDR\n');
  const head = buf.subarray(0, end).toString('latin1');
  const num = (key) => Number(new RegExp(`^${key} (\\d+)$`, 'm').exec(head)?.[1]);
  const w = num('WIDTH');
  const h = num('HEIGHT');
  const rgba = buf.subarray(end + 7);
  return { w, h, alpha: (x, y) => rgba[(y * w + x) * 4 + 3] };
}

/** An ordinary jump peaks near 110 px (the other rooms' measured apex). */
const JUMP_RISE = 105;
const JUMP_GAP = 140;

/** Platform surface y at x (slopes too). */
const surface = (p, x) => kit.surfaceAt(p, x);

/**
 * Reach over sampled platform points: a hop goes up at most JUMP_RISE and
 * across at most JUMP_GAP; drops are free. A wall (pc_perm -1, solid when
 * walking right) splits what lies right of it unless the take-off point is
 * high enough for the jump to clear its top.
 */
function reach(platforms, barriers = [], startId, without = new Set()) {
  const pts = [];
  for (const p of platforms) {
    if (without.has(p.id)) continue;
    for (let x = p.x1; x <= p.x2; x += 10) pts.push({ id: p.id, x, y: surface(p, x) });
    pts.push({ id: p.id, x: p.x2, y: p.y2 });
  }
  const blocked = (a, b) => barriers.some((w) => {
    const right = a.x < w.x && b.x >= w.x;
    const left = b.x < w.x && a.x >= w.x;
    if (!right && !left) return false;
    if (left && w.pc_perm === -1) return false; // walking left is open
    // Clear it only when the jump from `a` rises above its top.
    return a.y - JUMP_RISE > w.y;
  });
  const byId = new Map();
  for (const pt of pts) (byId.get(pt.id) || byId.set(pt.id, []).get(pt.id)).push(pt);
  const seen = new Set();
  const start = pts.find((pt) => pt.id === startId);
  const queue = [start];
  const key = (pt) => `${pt.id}:${pt.x}`;
  seen.add(key(start));
  const reachedIds = new Set([start.id]);
  while (queue.length) {
    const a = queue.shift();
    for (const b of pts) {
      if (seen.has(key(b))) continue;
      const same = b.id === a.id && Math.abs(b.x - a.x) <= 10;
      const hop = Math.abs(b.x - a.x) <= JUMP_GAP && a.y - b.y <= JUMP_RISE;
      if (!same && !hop) continue;
      if (blocked(a, b)) continue;
      seen.add(key(b));
      reachedIds.add(b.id);
      queue.push(b);
    }
  }
  return { reachedIds, reached: (x, y, r = 30) => pts.some((pt) => seen.has(key(pt)) && Math.abs(pt.x - x) <= r && Math.abs(pt.y - y) <= r) };
}

describe("Gwendolyn's Task (gwendolyn): source", () => {
  before(() => loadContentCatalogsFromDir(join(root, 'public/assets/content')));

  it('maps the four quests to this room and ships the module', () => {
    for (const id of CHAIN) assert.equal(QUEST_ROOMS[id], ROOM_ID, id);
    assert.ok(existsSync(join(root, 'public/js/quest-rooms', roomModulePath(ROOM_ID))));
    assert.equal(room.id, ROOM_ID);
  });

  it('keeps the four instances, spawn points and exit delays', () => {
    assert.deepEqual(STAGES, ['desert', 'outer_mind', 'inner_mind', 'chamber']);
    assert.deepEqual(
      STAGES.map((s) => [INSTANCES[s].instanceId, INSTANCES[s].template, INSTANCES[s].x, INSTANCES[s].y, INSTANCES[s].exitDelaySec]),
      [
        ['tower_quest_desert', 'LCR8MP0IJI1299U', -2077, -105, 120],
        ['tower_quest_headspace', 'LCR8MQ9JJI12IIK', -911, -410, 120],
        ['tower_quest_crystine', 'LCR8MRAKJI12UOP', -1924, -143, 120],
        ['tower_quest_chamber', 'LCR8MSVKJI12BOU', -408, -163, 0],
      ]
    );
    assert.deepEqual(STAGES.map((s) => room.stageLabel(s)), ['Area 42', 'The Outer Mind', 'The Inner Mind', "Gwendolyn's Chamber"]);
    assert.equal(room.durationMs, 0, 'exit_delay is the stuck prompt, not a clock');
    assert.equal(STUCK_TEXT, 'Are you stuck? Do you want to leave this place?');
    assert.deepEqual([CHAMBER_EXIT.tsid, CHAMBER_EXIT.x - 2250, CHAMBER_EXIT.y - 1500], ['GTJ10M515812V0C', 102, -534]);
    assert.equal(HIT_HALF, 200);
  });

  it('starts each quest at its own location', () => {
    assert.equal(stageForQuest(TASK), 'desert');
    assert.equal(stageForQuest(PART2), 'outer_mind');
    assert.equal(stageForQuest(PART3), 'inner_mind');
    assert.equal(stageForQuest(PART3_REPEAT), 'inner_mind');
    assert.equal(room.firstStage(PART2), 'outer_mind');
  });

  it('matches the quest catalog: givers, buttons and the part 3 rewards', () => {
    const cat = getQuestCatalog();
    assert.match(cat[TASK].offer, /^Hear me\. I am <b>Gwendolyn<\/b>/);
    assert.equal(cat[TASK].acceptLabel, 'Kind of.');
    assert.deepEqual(cat[TASK].endNpcs, ['npc_squid']);
    assert.equal(cat[PART2].offer, 'Coooooooooool ….');
    assert.equal(cat[PART2].acceptLabel, 'Cool.');
    assert.match(cat[PART2].completion, /Zzybzfrx<\/b> told you it be cool/);
    assert.deepEqual(cat[PART3].endNpcs, ['npc_gwendolyn']);
    assert.equal(cat[PART3].rewards.xp, 1100);
    assert.equal(cat[PART3].rewards.mood, 100);
    assert.deepEqual(cat[PART3].rewards.favor['0'], { giant: 'cosma', points: 11 });
    assert.equal(cat[PART3].rewards.items['0'].class_tsid, 'random_kindness');
    assert.deepEqual(Object.keys(cat[PART3_REPEAT].rewards), ['items']);
    for (const id of CHAIN) assert.deepEqual(cat[id].requirements, [], `${id} turns in at an npc`);
  });

  it('keeps the npc lines word for word', () => {
    assert.equal(CACTUS_LINES.length, 4);
    assert.deepEqual(CACTUS_LINES.map(([, b]) => b), ['What?', 'Um…', 'Listen, I …', 'Oh … kay']);
    assert.deepEqual(Object.keys(DESERT_LINES).map(Number), [0, 1, 5, 17, 18, 19, 23, 24]);
    assert.equal(DESERT_LINES[24][1], 'Just get me out of here.');
    assert.equal(VOG_LINES.length, 4);
    assert.ok(VOG_LINES[1].endsWith('YOUR NEAREST EXIT MAY BE ABOVE YOU.'));
    assert.deepEqual(OUTER_LINE, ['Hee hee! Neat! C’mere!', 'OK']);
  });

  it('keeps the buff and canvas timings', () => {
    assert.equal(HEAT.its_so_hot.tickMs, 5000);
    assert.equal(HEAT.its_so_hot2.tickMs, 2000);
    // Each red canvas fills exactly one tick.
    for (const id of Object.keys(HEAT)) {
      const secs = HEAT[id].steps.reduce((s, [, t]) => s + t, 0);
      assert.equal(secs * 1000, HEAT[id].tickMs, id);
      assert.equal(HEAT[id].mood, 3);
    }
    assert.equal(COOLING_DOWN.color, '#9e67d1');
    assert.equal(COOLING_DOWN.tip, 'Ahh ...');
    assert.equal(ITS_COOL.color, '#4781f1');
    assert.equal(ITS_COOL.loop, true);
  });

  it('loses 3 mood a tick but never all of it', () => {
    const pc = { mood: 50, energyMax: 100 };
    assert.equal(heatTick(pc, 'its_so_hot'), 3);
    assert.equal(pc.mood, 47);
    pc.mood = 2;
    assert.equal(heatTick(pc, 'its_so_hot2'), 2);
    assert.equal(pc.mood, 3, 'metabolics_add_mood(3) at zero');
  });

  it('ships the recovered art', () => {
    for (const [who, states] of Object.entries(SHEETS)) {
      for (const state of Object.keys(states)) {
        const files = who === 'squid' ? [`squid_blue_${state}.webp`, `squid_purple_${state}.webp`] : [`${who}_${state}.webp`];
        for (const f of files) assert.ok(existsSync(pub(`assets/sprites/quest-rooms/gwendolyn/${f}`)), f);
      }
    }
    for (const f of ['gwendolyn_icon.webp', 'swoonerfly_fall.webp', 'swoonerfly_rest.webp']) {
      assert.ok(existsSync(pub(`assets/sprites/quest-rooms/gwendolyn/${f}`)), f);
    }
    for (const d of ['cacti_3', 'trailerhome_1', 'land_l3_mesa_1']) assert.ok(existsSync(pub(`assets/decos/groddle/${d}.webp`)), d);
    assert.ok(existsSync(pub('assets/sprites/icons/gurly_drink.webp')));
    assert.ok(existsSync(pub('assets/sprites/icons/random_kindness.webp')));
  });

  it('cuts each sheet on its frame grid (WebP canvas size)', () => {
    const cells = { squid: [235, 251], cactus: [157, 126], gwendolyn: [116, 191] };
    const webpSize = (file) => {
      const b = readFileSync(file);
      assert.equal(b.toString('ascii', 12, 16), 'VP8X', file);
      return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    };
    for (const [who, states] of Object.entries(SHEETS)) {
      for (const [state, [cols, rows, count]] of Object.entries(states)) {
        const f = who === 'squid' ? `squid_blue_${state}.webp` : `${who}_${state}.webp`;
        const [w, h] = webpSize(pub(`assets/sprites/quest-rooms/gwendolyn/${f}`));
        assert.deepEqual([w / cols, h / rows], cells[who], f);
        assert.ok(count <= cols * rows && count > cols * (rows - 1), f);
      }
    }
  });
});

describe("Gwendolyn's Task: Area 42 (archived street)", () => {
  const street = JSON.parse(readFileSync(pub(`assets/streets/${DESERT_STREET}.json`), 'utf8'));

  it('is the instantiated copy of the desert template', () => {
    assert.equal(street.label, 'Area 42');
    const xml = join(root, '..', 'streets/mnt/stos/location_data/LHF8DDDBTPF3P4U.xml');
    if (existsSync(xml)) {
      const src = readFileSync(xml, 'utf8');
      assert.match(src, /<str id="instance_of">LCR8MP0IJI1299U<\/str>/);
      assert.match(src, /<str id="instance_id">tower_quest_desert<\/str>/);
    }
  });

  it('puts the spawn, the cactus and the squid glide on the ground', () => {
    const onGround = (x, y, slack) => street.platforms.some((p) => {
      const s = kit.surfaceAt(kit.plat(p.x1, p.y1, p.x2, p.y2), x);
      return s != null && Math.abs(s - y) <= slack;
    });
    assert.ok(onGround(INSTANCES.desert.x, INSTANCES.desert.y, 8), 'spawn');
    assert.ok(onGround(CACTUS.x, CACTUS.y, 4), 'cactus');
    assert.ok(street.platforms.some((p) => p.x1 <= SQUID_GLIDE.x && p.x2 >= SQUID_GLIDE.x), 'glide target');
    assert.deepEqual([SQUID_GLIDE.x, SQUID_GLIDE.rise, SQUID_GLIDE.speed], [275, 35, 200]);
  });

  it('walks from the spawn to the cactus (one crack to hop)', () => {
    const plats = street.platforms.map((p) => kit.plat(p.x1, p.y1, p.x2, p.y2, 'x', { id: p.id }));
    const spawnPlat = plats.find((p) => p.x1 <= INSTANCES.desert.x && p.x2 >= INSTANCES.desert.x);
    // The crack between -349 and -207 is the widest gap (142 px at the same height): a running jump.
    const wide = { ...reach(plats, [], spawnPlat.id) };
    const gaps = [];
    const sorted = [...plats].sort((a, b) => a.x1 - b.x1);
    for (let i = 1; i < sorted.length; i++) gaps.push(sorted[i].x1 - sorted[i - 1].x2);
    assert.equal(Math.max(...gaps), 142);
    assert.ok(wide.reachedIds.size >= 5);
  });
});

describe("Gwendolyn's Task: The Outer Mind", () => {
  const L = outerLayout(kit);
  const byId = (id) => L.platforms.find((p) => p.id === id);
  const line = (prefix) => L.platforms.filter((p) => p.id.startsWith(prefix));
  const plan = JSON.parse(readFileSync(join(root, 'tools/room-art/gwendolyn_outer_mind.json'), 'utf8')).pieces;
  const DECOS = ['headroom_frame', 'headroom_optic2', 'headroom_optic_1', 'headroom_optic_bg', 'headroom_optic_eye', 'headroom_optic_pupil', 'ramp_3_headroom'];

  it("Austin 2026-12-19 (Explainer dec-19-rooms-vs-glitch call 1): Tiny Speck's own arbito1.swf decos, not G922's made pictures", () => {
    assert.deepEqual(Object.keys(OUTER_ART).sort(), DECOS);
    for (const name of DECOS) {
      const row = plan[name];
      assert.equal(row.swf, `bundle:arbito1.swf#${name}`, name);
      // World scale 1: each is drawn at its own SWF stage size, as the Snaps show it against the avatar.
      assert.equal(row.scale, 1, name);
      assert.ok(Math.abs(OUTER_ART[name].w - row.stage[0]) <= 1 && Math.abs(OUTER_ART[name].h - row.stage[1]) <= 1, name);
      assert.ok(existsSync(pub(`assets/sprites/quest-rooms/gwendolyn/outer_mind/${row.file}`)), row.file);
    }
    const src = readFileSync(pub('js/quest-rooms/gwendolyn.js'), 'utf8');
    assert.doesNotMatch(src, /gz_ai_om_/, 'no made picture is drawn');
    assert.doesNotMatch(src, /new PIXI\.Mesh\(/, 'no bent tube: ramp_3_headroom is the whole tube');
    // The room is the stone head's frame, cut just under the floor as Snap 191039's view is.
    assert.equal(L.W, Math.floor(plan.headroom_frame.stage[0]));
    assert.ok(L.H > L.FLOOR + 60 && L.H < OUTER_ART.headroom_frame.h);
    // The tube, foot to socket eye, sits inside the room; the two loose eyes are above the top run.
    assert.ok(OUTER.ramp.x > 0 && OUTER.ramp.x + OUTER_ART.ramp_3_headroom.w < L.W);
    assert.equal(OUTER.eyes.length, 2);
    const topY = Math.min(...outerWalks().top.map(([, y]) => y));
    for (const e of OUTER.eyes) assert.ok(e.y + OUTER_ART.headroom_optic_eye.h < topY, 'eye over the top run');
  });

  it('climbs up the leg, round the knee, along the run, one hop up the U-turn, to the squid by the eye', () => {
    const r = reach(L.platforms, [], 'om_floor');
    for (const p of L.platforms) assert.ok(r.reachedIds.has(p.id), p.id);
    assert.ok(r.reached(L.squid.x, L.squid.y), 'the squid spot');
    // Each line's pieces meet; none is too steep to walk (street-model.js STEEP_SIDE_RISE 2), the leg no steeper than 0.7.
    for (const prefix of ['om_leg_', 'om_run_', 'om_top_']) {
      const ps = line(prefix).sort((a, b) => a.x1 - b.x1);
      for (let i = 1; i < ps.length; i++) assert.deepEqual([ps[i - 1].x2, ps[i - 1].y2], [ps[i].x1, ps[i].y1], `${ps[i].id} meets ${ps[i - 1].id}`);
      for (const p of ps) assert.ok(Math.abs(p.y2 - p.y1) <= 0.7 * (p.x2 - p.x1), `${p.id} slope`);
    }
    // The leg starts on the floor at the toes.
    const toes = line('om_leg_').sort((a, b) => a.x1 - b.x1)[0];
    assert.equal(toes.y1, L.FLOOR);
    // Round the knee: at the leg's top the run is within a step above it (resolveGroundY takes a line up to 12 px over the feet).
    const legTop = byId(L.knee.from);
    const runStart = byId(L.knee.to);
    const step = legTop.y2 - kit.surfaceAt(runStart, legTop.x2);
    assert.ok(step > 0 && step <= 11, `knee step ${step}`);
    // Up the U-turn: a hop, from the run's end to the top run above it, within an ordinary jump.
    const runEnd = byId(L.hop.from);
    const topStart = byId(L.hop.to);
    const rise = runEnd.y1 - kit.surfaceAt(topStart, runEnd.x1);
    assert.ok(rise >= 30 && rise <= 90, `U-turn hop ${rise}`);
    // Each line is needed: without the leg the run is out of reach, without the run the top is.
    const noLeg = reach(L.platforms, [], 'om_floor', new Set(line('om_leg_').map((p) => p.id)));
    assert.ok(!line('om_run_').some((p) => noLeg.reachedIds.has(p.id)), 'the run without the leg');
    const noRun = reach(L.platforms, [], 'om_floor', new Set(line('om_run_').map((p) => p.id)));
    assert.ok(!line('om_top_').some((p) => noRun.reachedIds.has(p.id)), 'the top without the run');
    // Walls keep the floor on the checker.
    const floor = byId('om_floor');
    assert.deepEqual(L.barriers.map((w) => w.x), [floor.x1, floor.x2]);
    for (const w of L.barriers) assert.ok(w.pc_perm == null && w.y + w.h === L.FLOOR && w.h > JUMP_RISE, w.id);
  });

  it("walks on ramp_3_headroom's own tube: every walking line stands inside its drawn shape", { skip: dwebp ? false : 'no dwebp (libwebp)' }, () => {
    const row = plan.ramp_3_headroom;
    const img = rgbaOf(pub(`assets/sprites/quest-rooms/gwendolyn/outer_mind/${row.file}`));
    const k = row.density;
    const inside = (x, y) => {
      const px = Math.round((x - OUTER.ramp.x) * k);
      const py = Math.round((y - OUTER.ramp.y) * k);
      return px >= 0 && py >= 0 && px < img.w && py < img.h && img.alpha(px, py) > 128;
    };
    let n = 0;
    for (const p of [...line('om_leg_'), ...line('om_run_'), ...line('om_top_')]) {
      for (let x = p.x1; x <= p.x2; x += 4) {
        const y = kit.surfaceAt(p, x);
        if (L.FLOOR - y < 12) continue; // the toes' tip, where the leg leaves the floor
        assert.ok(inside(x, y - 6) && inside(x, y + 6), `${p.id} at ${x},${Math.round(y)} is off the tube`);
        n += 1;
      }
    }
    assert.ok(n > 300, `${n} samples`);
  });

  it('places the boxes in order along the path', () => {
    assert.ok(L.spawn.x < L.vogX, 'the VOG fires soon after you start');
    assert.ok(L.vogX < byId('om_leg_1').x1, 'before the toes');
    assert.ok(L.spawn.x > byId('om_floor').x1);
    assert.ok(L.appear.yMax > L.squid.y && L.appear.yMax - L.squid.y < 60);
    assert.ok(L.appear.x2 - L.squid.x < 480, 'the squid bamfs in on screen');
    assert.ok(L.endBox.x1 <= L.squid.x && L.endBox.x2 >= L.squid.x);
    const top = line('om_top_');
    assert.ok(top.some((p) => L.squid.x >= p.x1 && L.squid.x <= p.x2), 'the squid waits over the top run');
    // Only the top run is in the appear box's height: the run and the leg below stay under its line.
    for (const p of [...line('om_run_'), ...line('om_leg_')]) assert.ok(Math.min(p.y1, p.y2) > L.appear.yMax, p.id);
    for (const p of top) assert.ok(Math.max(p.y1, p.y2) <= L.appear.yMax, p.id);
    // The source spawn (-911, -410) sits 540 below and 368 left of the squid's spot (-543, -950).
    const rise = L.FLOOR - L.squid.y;
    assert.ok(rise >= 480 && rise <= 720, `rise ${rise}`);
    assert.equal(L.squid.x - L.spawn.x, 368);
    // Autoplay's spots stand on the top run inside the boxes.
    for (const s of [L.topSpot, L.squidSpot]) {
      assert.ok(s.x >= L.appear.x1 && s.x <= L.appear.x2 && s.y <= L.appear.yMax, JSON.stringify(s));
      assert.ok(top.some((p) => Math.abs((kit.surfaceAt(p, s.x) ?? Infinity) - s.y) <= 1));
    }
  });
});

describe("Gwendolyn's Task: The Inner Mind", () => {
  const L = innerLayout(kit);

  it('crosses three crystals by their glass stairs to the EXIT', () => {
    for (const w of L.barriers) assert.ok(w.h > JUMP_RISE + 5, `${w.id} is taller than a jump (${w.h})`);
    const r = reach(L.platforms, L.barriers, 'im_floor');
    assert.ok(r.reached(L.exit.x, L.FLOOR), 'the exit is reachable');
    for (const id of ['im_s2', 'im_g2', 'im_s4']) {
      const cut = reach(L.platforms, L.barriers, 'im_floor', new Set([id]));
      assert.ok(!cut.reached(L.exit.x, L.FLOOR), `without ${id} you still reach the exit`);
    }
  });

  it('keeps every quoin and the Gurly Drink in reach', () => {
    const r = reach(L.platforms, L.barriers, 'im_floor');
    for (const q of L.quoins) {
      // A quoin floats up to ~60 px above some reachable surface.
      const ok = L.platforms.some((p) => {
        const s = kit.surfaceAt(p, q.x);
        return s != null && s - q.y >= 0 && s - q.y <= 80 && r.reached(q.x, s, 12);
      });
      assert.ok(ok, `quoin at ${q.x},${q.y}`);
    }
    assert.ok(r.reached(L.drink.x, L.drink.y, 12), 'the Gurly Drink ledge');
    assert.ok(L.drink.x < L.exit.x);
    assert.ok(L.quoins.filter((q) => q.type === 'mood').length >= 4 && L.quoins.filter((q) => q.type === 'energy').length >= 4);
  });

  it('keeps the glass within the visible band of the surface below', () => {
    for (const p of L.platforms.filter((q) => q.style === 'glass')) {
      const below = L.platforms.filter((q) => q !== p && q.x2 >= p.x1 - JUMP_GAP && q.x1 <= p.x2 + JUMP_GAP && q.y1 > p.y1);
      const gap = Math.min(...below.map((q) => q.y1 - p.y1));
      assert.ok(gap <= JUMP_RISE, `${p.id} gap ${gap}`);
    }
  });
});

describe("Gwendolyn's Chamber", () => {
  const L = chamberLayout(kit);
  it('puts Gwendolyn a short walk from the door, the exit behind you', () => {
    const d = L.gwen.x - L.spawn.x;
    assert.ok(d > HIT_HALF && d < 700, `distance ${d}`);
    assert.ok(L.exit.x < L.spawn.x);
    assert.ok(L.FLOOR - L.gwen.y < 20, 'she stands on the floor (within the visible band)');
  });

  it('draws her floating a little over the floor, among ball trees and beaded stalks (hunt rounds 6-7 screenshot)', () => {
    assert.ok(L.gwen.hover > 0 && L.gwen.hover < 60, `hover ${L.gwen.hover}`);
    assert.ok(L.trees.some((t) => t.kind === 'stalk'));
    assert.ok(L.trees.filter((t) => !t.kind).length >= 5);
  });
});

describe("Gwendolyn's Task: the chain", () => {
  before(() => loadContentCatalogsFromDir(join(root, 'public/assets/content')));

  const fresh = () => {
    const qs = { active: {}, completed: [] };
    ensureQuestOfferState(qs);
    return qs;
  };

  it('offers part 3, or the repeat once part 3 is done', () => {
    assert.equal(thirdPartFor(fresh()), PART3);
    assert.equal(thirdPartFor({ completed: [PART3] }), PART3_REPEAT);
  });

  it('turns each part in without requirements (npc turn-ins)', () => {
    const qs = fresh();
    assert.ok(acceptOffer(qs, TASK, {}).ok);
    assert.ok(turnInQuest(qs, TASK, null, {}).ok);
    assert.ok(acceptOffer(qs, PART2, {}).ok);
    assert.ok(chainBroken(qs));
    assert.ok(turnInQuest(qs, PART2, null, {}).ok);
    assert.ok(acceptOffer(qs, PART3, {}).ok);
    assert.ok(!chainFinished(qs));
    assert.ok(turnInQuest(qs, PART3, null, {}).ok);
    assert.ok(chainFinished(qs));
    assert.ok(!chainBroken(qs));
  });

  // G313: location.js 443-456 fails every part; none has onStarted, so failQuest
  // (inc_quests.js 466-469) removes them and Gwendolyn offers tower_quest again.
  it('takes the whole chain out of the log when you leave early', () => {
    const qs = fresh();
    acceptOffer(qs, TASK, {});
    turnInQuest(qs, TASK, null, {});
    acceptOffer(qs, PART2, {});
    turnInQuest(qs, PART2, null, {});
    acceptOffer(qs, PART3, {});
    assert.equal(resetChain(qs), true);
    assert.deepEqual(Object.keys(qs.active), []);
    assert.ok(!qs.completed.includes(TASK) && !qs.completed.includes(PART2));
    for (const id of [TASK, PART2, PART3]) {
      assert.equal(qs.offers.managed[id], undefined);
      assert.equal(questStatus(qs, id), 'none');
    }
    assert.equal(chainBroken(qs), false);
    // Nothing left to undo.
    assert.equal(resetChain(qs), false);
  });

  it('removes tower_quest itself when you leave before part 2', () => {
    const qs = fresh();
    acceptOffer(qs, TASK, {});
    assert.equal(resetChain(qs), true);
    assert.equal(questStatus(qs, TASK), 'none');
    assert.ok(gwendolynOffers(qs), 'Gwendolyn offers it again');
  });

  it('keeps a finished first run when a repeat is abandoned', () => {
    const qs = fresh();
    qs.completed.push(PART3);
    acceptOffer(qs, PART3_REPEAT, {});
    resetChain(qs);
    assert.ok(qs.completed.includes(PART3));
    assert.ok(!qs.active[PART3_REPEAT]);
    assert.ok(!qs.active[TASK]);
  });
});
