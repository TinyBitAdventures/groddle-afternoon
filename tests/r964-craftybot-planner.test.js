/**
 * #964: the Crafty Bot making Plain Crystals from barnacles (crush to talc on a Grinder, then crystalmalize).
 * (c) The planner copied Glitch's own bug (utils/craftytasking.js 1199-1200): a nested spec's ingredient
 *     counts are already for the whole spec (194: spec.count = req_count, its ingredients built for it),
 *     yet it multiplied them again, so a crystal asked 7 x 7 = 49 barnacles, and the bot said "Waiting"
 *     and "missing barnacles" while it held them. Austin 2026-12-04: count per one parent, a fix to
 *     Glitch's bug. The sibling (1213-1229): "Grinder or Grand Ol' Grinder" never ran with only the
 *     Grand Ol' Grinder, because a missing first choice zeroed the count for good.
 * Run: node --test tests/r964-craftybot-planner.test.js
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  advanceCraftybot,
  buildSequence,
  craftybotSpec,
  craftybotView,
  createBot,
  createCraftybotState,
  setCraftybotSpecs,
  setJobTotal,
} from '../public/js/craftybot.js?v=66088a11';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');
const CATALOG = join(PUBLIC, 'assets/content/craftybot-specs.json');
const GSJS = join(ROOT, '../glitch-GameServerJS');

before(() => {
  setCraftybotSpecs(JSON.parse(readFileSync(CATALOG, 'utf8')).specs);
});

const CAP = { ore_grinder: 100, grand_ol_grinder: 1000, crystallizer: 1000, firefly_jar: 7 };
const TOOLS = new Set(Object.keys(CAP));

/** A house floor whose tools keep their own points (npc_crafty_bot.js findItem / wearTool). */
function houseWorld(rows) {
  const said = [];
  const left = (r, i) => r.points?.[i] ?? CAP[r.cls] ?? 0;
  const usable = (r, toolWear, full) => {
    if (full > 0) return Array.from({ length: r.count }, (_, i) => left(r, i)).filter((p) => p >= full).length;
    if (!TOOLS.has(r.cls) || !toolWear) return r.count;
    let n = 0;
    for (let i = 0; i < r.count; i += 1) if (left(r, i) >= toolWear) n += 1;
    return n;
  };
  return {
    said,
    rows,
    inLocation: true,
    count(cls, { toolWear, full } = {}) {
      let n = 0;
      for (const c of String(cls).split('|')) for (const r of rows) if (r.cls === c) n += usable(r, toolWear, full);
      return n;
    },
    find(cls, { toolWear, full } = {}) {
      for (const c of String(cls).split('|')) {
        const r = rows.find((x) => x.cls === c && x.count > 0 && usable(x, toolWear, full) > 0);
        if (r) return { id: r.id, cls: r.cls, x: r.x };
      }
      return null;
    },
    take(id, cls, n) {
      const r = rows.find((x) => x.id === id);
      if (!r || !String(cls).split('|').includes(r.cls)) return 0;
      const k = Math.min(r.count, n);
      r.count -= k;
      return k;
    },
    wear(cls, n, id) {
      const r = rows.find((x) => x.id === id);
      if (!r) return { broke: false };
      r.points ||= Array.from({ length: r.count }, () => CAP[r.cls]);
      const i = r.points.findIndex((p) => p > 0);
      if (r.points[i] > n) {
        r.points[i] -= n;
        return { broke: false };
      }
      r.points[i] = 0;
      return { broke: true };
    },
    empty(cls, full, n) {
      for (const r of rows) {
        if (r.cls !== cls) continue;
        r.points ||= Array.from({ length: r.count }, () => CAP[r.cls]);
        for (let i = 0; i < r.points.length && n > 0; i += 1) if (r.points[i] >= full) { r.points[i] = 0; n -= 1; }
      }
    },
    drop(cls, n, x) { rows.push({ id: `d${rows.length}`, cls, count: n, x }); },
    give() {}, imagination() {}, prompt() {}, say(t) { said.push(t); }, sound() {}, stopSound() {}, overlay() {}, fuelCell: () => null,
  };
}

const label = (c) => ({ single: c, plural: `${c}s`, article: 'a' });

function run(rows, item, total) {
  const world = houseWorld(rows);
  const bot = createBot(createCraftybotState(), 0, 'interior', 1000);
  advanceCraftybot(bot, 2000, world);
  setJobTotal(bot, world, item, total);
  for (let t = 2000; t <= 600_000; t += 250) advanceCraftybot(bot, t, world);
  return { world, bot, job: craftybotView(bot, label).jobs[0] };
}

const barnacles = (count) => ({ id: 'b', cls: 'barnacle', count, x: 100 });
const grinder = (cls = 'ore_grinder', points = [CAP[cls]]) => ({ id: 'g', cls, count: 1, x: 200, points });
const crystallizer = () => ({ id: 'c', cls: 'crystallizer', count: 1, x: 250, points: [1000] });
const jars = (n = 3) => ({ id: 'jar', cls: 'firefly_jar', count: n, x: 300, points: Array(n).fill(7) });

describe('#964 the Crafty Bot planner counts a sub-ingredient per one of its parent', () => {
  it('the source: nested counts are for the whole spec, and Glitch multiplied them again', () => {
    const src = readFileSync(join(GSJS, 'utils/craftytasking.js'), 'utf8').split('\n');
    assert.match(src[193], /spec\['count'\] = Math\.ceil\(req_count\);/);
    assert.match(src[1198], /spec\['ingredients'\]\[i\]\['count'\]\*count/);
    const spec = craftybotSpec('plain_crystal');
    assert.deepEqual([spec.ingredients[0].class_tsid, spec.ingredients[0].count], ['barnacle_talc', 7]);
    assert.deepEqual([spec.ingredients[0].ingredients[0].class_tsid, spec.ingredients[0].ingredients[0].count], ['barnacle', 7], '7 barnacles for the 7 talc, one a talc');
  });

  it('21 barnacles, a Grinder, a Crystallizer and 3 full jars make 3 Plain Crystals (was "Waiting" for ever)', () => {
    const plan = buildSequence(houseWorld([barnacles(21), grinder(), crystallizer(), jars()]), craftybotSpec('plain_crystal'), 3);
    const talc = plan.find((s) => s.type === 'craft' && s.data.class_id[0] === 'barnacle_talc');
    assert.equal(talc.data.count[0], 21, 'one talc a barnacle');
    assert.equal(talc.data.ingredient_count[0], 21);
    assert.deepEqual(plan.at(-1).data.missing_ingredients, {});
    const { job, bot } = run([barnacles(21), grinder(), crystallizer(), jars()], 'plain_crystal', 3);
    assert.equal(job.done, 3, `${job.status.txt}: ${job.done}/${job.total}`);
    assert.equal(bot.queue[0].holder.complete.plain_crystal.count, 3);
  });

  it('14 barnacles make 2 crystals and ask for 7 more, not 49', () => {
    const plan = buildSequence(houseWorld([barnacles(14), grinder(), crystallizer(), jars()]), craftybotSpec('plain_crystal'), 3);
    assert.deepEqual(plan.at(-1).data.missing_ingredients, { barnacle: 7 });
    const { job } = run([barnacles(14), grinder(), crystallizer(), jars()], 'plain_crystal', 3);
    assert.equal(job.done, 2);
  });

  it('"Grinder or Grand Ol\' Grinder": the job runs with only the Grand Ol\' Grinder, and names nothing missing', () => {
    const plan = buildSequence(houseWorld([barnacles(21), grinder('grand_ol_grinder'), crystallizer(), jars()]), craftybotSpec('plain_crystal'), 3);
    assert.deepEqual(plan.at(-1).data.missing_tools, {});
    const fetches = plan.filter((s) => s.type === 'fetch_tool').map((s) => s.data.class_id);
    assert.ok(!fetches.includes('ore_grinder'), `fetches ${fetches}`);
    const { job } = run([barnacles(21), grinder('grand_ol_grinder'), crystallizer(), jars()], 'plain_crystal', 3);
    assert.equal(job.done, 3);
    const talcOnly = run([barnacles(21), grinder('grand_ol_grinder')], 'barnacle_talc', 21);
    assert.equal(talcOnly.job.done, 21);
  });

  it('with no grinder of either kind both are named missing, as before', () => {
    const plan = buildSequence(houseWorld([barnacles(21), crystallizer(), jars()]), craftybotSpec('plain_crystal'), 3);
    assert.deepEqual(Object.keys(plan.at(-1).data.missing_tools).sort(), ['grand_ol_grinder', 'ore_grinder']);
  });
});
