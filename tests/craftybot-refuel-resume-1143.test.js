/**
 * #1143 reopened (v0.102.0): a 16 Wall Segment job never finished however much fuel went in.
 * 16 Wall Segments end in one 2,400-fuel craft step (150 a segment). With less than 2,400 in the
 * tank the bot does every Woodworker step, halts out of fuel at that craft step, and refuelling
 * never restarted it (Glitch had the same: npc_crafty_bot.js 2378-2384, 2714-2716, 470-480).
 *
 * - Add More (the panel walks the bot to a Fuel Cell on the floor): refuelled() called queueIterate(),
 *   and queueExecute() skipped the halted job because its iterator equalled the current scan's.
 * - Refuel from the pack with a second job in the queue: refuelFromCells() -> craftResume() stepped
 *   the ACTIVE job, which queueIterate() had moved to the other job when the halt happened.
 * - 21+ Wall Segments: one 3,150-fuel craft step, over the 3,000 tank, so the job halted for good.
 *   Ours: a step costing more than a full tank is split into crafts that each fit the tank.
 *
 * Run: node --test tests/craftybot-refuel-resume-1143.test.js
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const SPIKE = new URL('../', import.meta.url).pathname;
const cb = await import('../public/js/craftybot.js?v=66088a11');
const {
  CRAFTYBOT, advanceCraftybot, autoRefuel, buildSequence, costCheck, craftybotSpec, craftybotView, activeLine,
  createBot, createCraftybotState, refuelFromCells, setCraftybotSpecs, setJobTotal,
} = cb;
const label = (c) => ({ single: c, plural: c });

before(() => {
  setCraftybotSpecs(JSON.parse(readFileSync(`${SPIKE}public/assets/content/craftybot-specs.json`, 'utf8')).specs);
});

/** The house floor as the bot sees it (craftybot-feature world), tools with real wear. */
function houseWorld(stacks) {
  const usable = (s, o = {}) => {
    if (s.count <= 0) return 0;
    if (o.toolWear > 0 && s.points) return s.points.filter((p) => p >= o.toolWear).length;
    return s.count;
  };
  const of = (cls) => String(cls).split('|');
  return {
    inLocation: true,
    count: (cls, o = {}) => stacks.filter((s) => of(cls).includes(s.cls)).reduce((a, s) => a + usable(s, o), 0),
    find: (cls, o = {}) => stacks.find((s) => of(cls).includes(s.cls) && usable(s, o) > 0) || null,
    take: (id, cls, n) => {
      const s = stacks.find((x) => x.id === id);
      if (!s || !of(cls).includes(s.cls) || s.machine) return 0;
      const k = Math.min(n, s.count);
      s.count -= k;
      return k;
    },
    wear: (cls, n, id) => {
      const s = stacks.find((x) => x.id === id);
      if (!s?.points) return { broke: false };
      const i = s.points.findIndex((p) => p > 0);
      if (i < 0) return { broke: false };
      s.points[i] = Math.max(0, s.points[i] - n);
      return { broke: s.points[i] === 0 };
    },
    fuelCell: () => {
      const s = stacks.find((x) => x.cls === 'fuel_cell' && x.count > 0);
      return s ? { id: s.id, x: s.x } : null;
    },
    drop: (cls, n, x) => stacks.push({ id: `d${stacks.length}`, cls, count: n, x }),
    empty() {}, give() {}, imagination() {}, prompt() {}, say() {}, sound() {}, stopSound() {},
  };
}

/** Everything n Wall Segments need (16 by default), a placed Woodworker, and 10 Fuel Cells on the floor. */
function stock(n = 16) {
  return [
    { id: 'p', cls: 'plank', count: n * 176, x: 400 },
    { id: 'b', cls: 'barnacle', count: n * 15, x: 450 },
    { id: 't', cls: 'construction_tool', count: 1, x: 500, points: [100] },
    { id: 'g', cls: 'grand_ol_grinder', count: 1, x: 520, points: [500] },
    { id: 'hm:w', cls: 'woodworker', count: 1, x: 600, machine: true },
    { id: 'f', cls: 'fuel_cell', count: 10, x: 350 },
  ];
}

function setup({ fuel, firstJob = null }) {
  const stacks = stock();
  const world = houseWorld(stacks);
  const bot = createBot(createCraftybotState(), 300, 'interior', 0);
  bot.fuel = fuel;
  let t = 2000;
  advanceCraftybot(bot, t, world);
  const tick = (ms) => {
    const end = t + ms;
    for (; t < end; t += 1000) advanceCraftybot(bot, t, world);
  };
  if (firstJob) {
    setJobTotal(bot, world, firstJob[0], firstJob[1]);
    tick(60_000);
  }
  setJobTotal(bot, world, 'wall_segment', 16);
  const job = () => bot.queue.find((r) => r.item === 'wall_segment');
  // Run until the 2,400-fuel Wall Segment craft halts the job.
  for (let k = 0; k < 7200 && !job().halted; k += 1) tick(1000);
  assert.equal(job().halted, true, 'the 16 Wall Segment job halts out of fuel at its 2,400-fuel craft step');
  assert.equal(job().crafted, 0);
  return { bot, world, stacks, job, tick };
}

describe('#1143 reopened: a Crafty Bot halted for fuel resumes when it is refuelled', () => {
  it('Add More (a Fuel Cell on the floor) until the tank is full restarts the halted job and it finishes', () => {
    const { bot, world, job, tick } = setup({ fuel: 1000 });
    // 1,000 + 3 Fuel Cells = 2,500: the 2,400 step can run, and a fourth Add More while it works.
    for (let k = 0; k < 4; k += 1) {
      assert.ok(autoRefuel(bot, world), 'the bot walks to a Fuel Cell');
      tick(30_000);
    }
    assert.equal(job().halted, false, 'no longer halted');
    tick(2 * 3600_000);
    const v = craftybotView(bot).jobs.find((j) => j.item_class === 'wall_segment');
    assert.equal(bot.stats.fuelUsed, 2400);
    assert.equal(job().crafted, 16, `16 Wall Segments made after refuelling; panel says "${activeLine(v, (c) => ({ single: c, plural: c }))}", status "${v.status.txt}", bot timers: ${Object.keys(bot.timers).join(',') || 'none'}`);
  });

  it('Refuel from the pack with another job in the queue restarts the halted Wall Segment job', () => {
    const { bot, world, job, tick } = setup({ fuel: 1000, firstJob: ['apple', 3] });
    for (let k = 0; k < 4 && bot.fuel < 3000; k += 1) {
      refuelFromCells(bot, world, 1);
      tick(5_000);
    }
    tick(2 * 3600_000);
    assert.equal(job().crafted, 16, `16 Wall Segments made after refuelling to ${bot.fuel}; active job is "${bot.queue[bot.active]?.item}", bot timers: ${Object.keys(bot.timers).join(',') || 'none'}`);
  });

  it('control: a full tank (3,000) finishes the same 16 Wall Segments with no halt', () => {
    const stacks = stock();
    const world = houseWorld(stacks);
    const bot = createBot(createCraftybotState(), 300, 'interior', 0);
    advanceCraftybot(bot, 2000, world);
    setJobTotal(bot, world, 'wall_segment', 16);
    for (let t = 3000; t < 2 * 3600_000 && bot.queue[0].crafted < 16; t += 1000) advanceCraftybot(bot, t, world);
    assert.equal(bot.queue[0].crafted, 16);
    assert.equal(bot.stats.fuelUsed, 2400);
  });

  it('a halted job stays halted while the tank is short of its step, and the panel says how much fuel it needs', () => {
    const { bot, world, job, tick } = setup({ fuel: 1000 });
    const prompts = [];
    world.prompt = (t) => prompts.push(t);
    const view = () => craftybotView(bot, label).jobs.find((j) => j.item_class === 'wall_segment');
    const halted = () => view().components.find((c) => c.status === 'halted');
    assert.match(view().status.txt, /fuel/i);
    assert.match(view().status.txt, /2,400/, `status says the step needs 2,400 fuel: "${view().status.txt}"`);
    assert.ok(halted(), 'the halted craft step is marked');
    assert.match(halted().status_txt, /2,400/, `the halted line says the step needs 2,400 fuel: "${halted().status_txt}"`);
    assert.match(halted().status_txt, /1,000/, `and how much is in the tank: "${halted().status_txt}"`);
    refuelFromCells(bot, world, 1);
    tick(30_000);
    assert.equal(bot.fuel, 1500);
    assert.equal(job().halted, true, 'still waiting for fuel at 1,500');
    assert.equal(prompts.length, 0, 'no second out-of-fuel prompt for a refuel that is still short');
    assert.match(halted().status_txt, /1,500/);
    refuelFromCells(bot, world, 2);
    tick(2 * 3600_000);
    assert.equal(job().crafted, 16);
    assert.equal(bot.fuel, 100);
  });

  it('21 Wall Segments (a 3,150-fuel step, over the 3,000 tank) are split into crafts that each fit the tank', () => {
    const spec = craftybotSpec('wall_segment');
    const world = houseWorld(stock(21));
    const seq = buildSequence(world, spec, 21, {});
    const crafts = seq.filter((s) => (s.type === 'craft' || s.type === 'use_machine') && s.data.fuel_cost > 0);
    assert.ok(crafts.length >= 2, `split into ${crafts.length} crafts`);
    for (const s of crafts) assert.ok(s.data.fuel_cost <= CRAFTYBOT.MAX_FUEL, `each craft fits the tank (${s.data.fuel_cost})`);
    const made = crafts.filter((s) => String(s.data.class_id) === 'wall_segment').reduce((a, s) => a + s.data.count[0], 0);
    assert.equal(made, 21, 'the crafts make 21 in all');
    assert.equal(crafts.reduce((a, s) => a + s.data.fuel_cost, 0), 3150, 'for the same 3,150 fuel');
    assert.equal(seq[seq.length - 1].data.fuel_cost, 3150);
    assert.equal(costCheck(world, 'wall_segment', 21).fuel_cost, 3150, 'the cost preview shows the whole 3,150');
  });

  it('21 Wall Segments from a full tank make 20, wait for fuel, and finish after one Fuel Cell', () => {
    const stacks = stock(21);
    const world = houseWorld(stacks);
    const bot = createBot(createCraftybotState(), 300, 'interior', 0);
    let t = 2000;
    advanceCraftybot(bot, t, world);
    setJobTotal(bot, world, 'wall_segment', 21);
    const job = bot.queue[0];
    for (; t < 2 * 3600_000 && !job.halted && job.crafted < 21; t += 1000) advanceCraftybot(bot, t, world);
    assert.equal(job.halted, true, 'halts for fuel after the first tankful');
    const v = craftybotView(bot, label).jobs[0];
    assert.match(v.status.txt, /150/, `the panel says the next step needs 150 fuel: "${v.status.txt}"`);
    refuelFromCells(bot, world, 1);
    for (const end = t + 2 * 3600_000; t < end && job.crafted < 21; t += 1000) advanceCraftybot(bot, t, world);
    assert.equal(job.crafted, 21, `21 made (halted ${job.halted}, fuel ${bot.fuel})`);
    assert.equal(bot.stats.fuelUsed, 3150);
  });
});
