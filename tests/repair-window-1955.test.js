/**
 * #1955 (Yen; I872, Austin 2026-12-28 "Build it, with Repair all"): a window with every worn tool in the pack and its
 * bags. The list, the run (one tool after another, a second at a time, stopped when asked) and what the window says.
 * The rules and costs are the Tinkertool's (tools.test: tool-sales-repair, tinkertool-drop-repair).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { bindToolInventory, createToolConditionState, finishToolRepair, moveToolCopy, repairToolCondition, setToolRemaining, startToolRepair, tickToolRepair, toolCopies } from '../public/js/tools.js?v=80a326a2';
import { REPAIR_TEXT, createRepairRunner, repairOpts, repairRows, saysToolBroke, wearTone } from '../public/js/tool-repairs.js?v=12d12e4a';
import { repairRowView, repairSummary } from '../public/js/ui/repair-window.js?v=21c76e9e';

const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');

/** A pack of tools: { class: [points left, ...] }. */
function kit(tools, { energy = 1000, learned = ['tinkering_1'] } = {}) {
  const inv = Object.fromEntries(Object.entries(tools).map(([cls, copies]) => [cls, copies.length]));
  const state = createToolConditionState();
  bindToolInventory(state, inv);
  for (const [cls, copies] of Object.entries(tools)) copies.forEach((n, copy) => setToolRemaining(state, cls, n, { copy }));
  const pc = { energy, energyMax: energy, mood: 50, moodMax: 100 };
  const stacks = () => Object.keys(inv).flatMap((cls) => Array.from({ length: inv[cls] }, (_, copy) => ({ classTsid: cls, copy, label: cls, icon: `${cls}.webp`, where: '' })));
  return { inv, state, pc, learned, rows: () => repairRows(state, stacks(), { learned, pc }) };
}
const left = (k, cls) => toolCopies(k.state, cls).map((c) => c.remaining);

/** A runner on a clock of its own: go(ms) lets that much time pass. */
function runner(k) {
  let t = 0;
  let due = [];
  const log = [];
  const r = createRepairRunner({
    state: () => k.state, pc: () => k.pc, learned: () => k.learned, hasTinkertool: () => (k.inv.tinkertool || 0) > 0, rows: k.rows,
    started: ({ run }) => log.push(`start ${run.classTsid}`),
    ended: (res, run, { stopped }) => log.push(`${stopped ? 'stop' : 'end'} ${run.classTsid} ${res.remaining}`),
    idle: ({ done, why }) => log.push(`idle ${done}${why ? ` ${why}` : ''}`),
  }, {
    now: () => t,
    later: (fn, ms) => { const job = { fn, at: t + ms }; due.push(job); return job; },
    cancel: (job) => { due = due.filter((j) => j !== job); },
  });
  const go = (ms) => {
    const until = t + ms;
    for (;;) {
      const job = due.filter((j) => j.at <= until).sort((a, b) => a.at - b.at)[0];
      if (!job) break;
      due = due.filter((j) => j !== job);
      t = Math.max(t, job.at);
      job.fn();
    }
    t = until;
  };
  return { r, log, go };
}

describe('the list', () => {
  it('has every worn tool, broken first, then the most worn, the Tinkertool last; nothing whole', () => {
    const k = kit({ hoe: [50, 16], scraper: [0], pick: [90], fancy_pick: [28], tinkertool: [150, 200], quill: [100] }, { learned: ['tinkering_3'] });
    assert.deepEqual(k.rows().map((r) => r.key), ['scraper:0', 'fancy_pick:0', 'hoe:1', 'pick:0', 'tinkertool:0']);
    const [scraper, fancy] = k.rows();
    assert.deepEqual([scraper.broken, scraper.icon, scraper.wholeIcon, scraper.where], [true, 'assets/sprites/icons/scraper_broken.webp', 'scraper.webp', REPAIR_TEXT.pack]);
    assert.deepEqual([fancy.remaining, fancy.capacity, fancy.reason], [28, 200, '']);
  });

  it('says the energy a repair really takes', () => {
    for (const cls of ['hoe', 'pick', 'fancy_pick', 'scraper']) {
      const k = kit({ [cls]: [3], tinkertool: [200] });
      const [row] = k.rows();
      repairToolCondition(k.state, cls, k.pc, { copy: 0, learned: k.learned, hasTinkertool: true });
      assert.equal(1000 - k.pc.energy, row.energy, cls);
    }
  });

  it('says why one can\'t start, and leaves out a Tinkertool that has nothing to gain', () => {
    assert.equal(kit({ hoe: [5], tinkertool: [200] }, { learned: [] }).rows()[0].reason, REPAIR_TEXT.noSkill);
    assert.match(kit({ hoe: [5] }).rows()[0].reason, /need a Tinkertool/);
    assert.match(kit({ hoe: [5], tinkertool: [200] }, { energy: 1 }).rows()[0].reason, /enough energy/);
    // Repairing itself it ends a point short of full, so it would stay on the list for good.
    assert.deepEqual(kit({ tinkertool: [199] }, { learned: ['tinkering_5'] }).rows(), []);
    // Below Tinkering III another Tinkertool does it (G794).
    assert.deepEqual(kit({ tinkertool: [100] }).rows(), []);
    assert.equal(kit({ tinkertool: [0] }).rows()[0].reason, REPAIR_TEXT.selfSkill);
    assert.equal(kit({ tinkertool: [100, 200] }).rows()[0].reason, '');
  });

  it('with two Tinkertools the other one does it and wears, at any rank; alone it mends itself (W403)', () => {
    for (const rank of ['tinkering_1', 'tinkering_3', 'tinkering_5']) {
      const k = kit({ tinkertool: [199, 200] }, { learned: [rank] });
      assert.deepEqual(repairOpts(k.state, 'tinkertool', 0), { copy: 0, by: 1 });
      repairToolCondition(k.state, 'tinkertool', k.pc, { ...repairOpts(k.state, 'tinkertool', 0), learned: k.learned, hasTinkertool: true });
      assert.deepEqual(left(k, 'tinkertool'), [200, 199], rank);
      // Now the other is a point short: not on the list, or the two would take turns for good.
      assert.deepEqual(k.rows(), [], rank);
    }
    const k = kit({ tinkertool: [50, 0, 120, 180] });
    assert.deepEqual(repairOpts(k.state, 'tinkertool', 0), { copy: 0, by: 3 }, 'the least worn');
    assert.deepEqual(repairOpts(k.state, 'tinkertool', 3), { copy: 3, by: 2 });
    assert.deepEqual(repairOpts(kit({ tinkertool: [50, 0] }).state, 'tinkertool', 0), { copy: 0 }, 'a broken one mends nothing');
    assert.deepEqual(repairOpts(kit({ hoe: [5], tinkertool: [9, 50] }).state, 'hoe', 0), { copy: 0 }, 'other tools as before');
    // Every way to start one asks the same: the pack's menu too.
    const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
    assert.match(game, /repairingTinkertool\(toolState, classTsid, repairQuote, repairWith\)/);
  });

  it('Repair all with worn Tinkertools comes to an end', () => {
    for (const rank of ['tinkering_1', 'tinkering_5']) {
      const k = kit({ tinkertool: [20, 130, 0] }, { learned: [rank], energy: 100000 });
      let n = 0;
      for (let [row] = k.rows(); row && n < 50; [row] = k.rows(), n += 1) {
        repairToolCondition(k.state, 'tinkertool', k.pc, { ...repairOpts(k.state, 'tinkertool', row.copy), learned: k.learned, hasTinkertool: true });
      }
      assert.ok(n < 15, `${rank}: ${n} repairs`);
      assert.ok(left(k, 'tinkertool').every((p) => p >= 195), String(left(k, 'tinkertool')));
    }
  });
});

describe('a repair, a second at a time', () => {
  it('comes to the same as the whole one, whatever stops it', () => {
    for (const [cls, points, energy, tinker] of [['hoe', 5, 1000, 200], ['pick', 0, 40, 200], ['fancy_pick', 28, 500, 9], ['pick', 60, 23, 200]]) {
      const a = kit({ [cls]: [points], tinkertool: [tinker] }, { energy });
      const b = kit({ [cls]: [points], tinkertool: [tinker] }, { energy });
      const whole = repairToolCondition(a.state, cls, a.pc, { learned: a.learned, hasTinkertool: true });
      const { run, plan } = startToolRepair(b.state, cls, b.pc, { learned: b.learned, hasTinkertool: true });
      while (tickToolRepair(b.state, run, b.pc));
      const ticked = finishToolRepair(b.state, run);
      assert.deepEqual([left(b, cls), left(b, 'tinkertool'), b.pc.energy, ticked.msg], [left(a, cls), left(a, 'tinkertool'), a.pc.energy, whole.msg]);
      assert.deepEqual([plan.points, plan.energy, plan.ticks], [whole.plan.points, whole.plan.energy, whole.plan.ticks], 'and as planned');
    }
  });

  it('stopped, it keeps what it fixed and what it cost; each second is paid for before it is given', () => {
    const k = kit({ pick: [10], tinkertool: [200] });
    const { run } = startToolRepair(k.state, 'pick', k.pc, { learned: k.learned, hasTinkertool: true });
    assert.equal(k.pc.energy, 1000, 'nothing spent before the first second');
    tickToolRepair(k.state, run, k.pc);
    const cost = 1000 - k.pc.energy;
    assert.ok(cost > 0);
    assert.deepEqual([left(k, 'pick'), left(k, 'tinkertool')], [[13], [199]]);
    const res = finishToolRepair(k.state, run);
    assert.deepEqual([res.full, res.plan.ticks, res.msg], [false, 1, `You repaired the Pick to 13 percent. You spent ${cost} energy.`]);
    assert.equal(tickToolRepair(k.state, run, k.pc), false);
    // Stopping and starting again is never cheaper than one repair.
    const whole = kit({ pick: [10], tinkertool: [200] });
    repairToolCondition(whole.state, 'pick', whole.pc, { learned: k.learned, hasTinkertool: true });
    while (left(k, 'pick')[0] < 100) {
      const again = startToolRepair(k.state, 'pick', k.pc, { learned: k.learned, hasTinkertool: true });
      tickToolRepair(k.state, again.run, k.pc);
      finishToolRepair(k.state, again.run);
    }
    assert.ok(k.pc.energy <= whole.pc.energy);
  });

  it('follows its tool when the pack is moved round, and ends when the tool leaves', () => {
    const k = kit({ pick: [10, 80], tinkertool: [200] });
    const { run } = startToolRepair(k.state, 'pick', k.pc, { copy: 0, learned: k.learned, hasTinkertool: true });
    tickToolRepair(k.state, run, k.pc);
    moveToolCopy(k.state, 'pick', 0, 1);
    tickToolRepair(k.state, run, k.pc);
    assert.deepEqual(left(k, 'pick'), [80, 16]);
    k.inv.pick = 1;
    assert.equal(tickToolRepair(k.state, run, k.pc), false);
    assert.deepEqual(left(k, 'pick'), [80], 'the other Pick is not touched');
  });
});

describe('one after another', () => {
  it('Repair all does the whole list in order, the Tinkertool last', () => {
    const k = kit({ hoe: [16], scraper: [0], tinkertool: [150] }, { learned: ['tinkering_3'] });
    const { r, log, go } = runner(k);
    assert.equal(r.repairAll(), true);
    assert.deepEqual([r.now().classTsid, r.now().index, r.now().total, r.now().all], ['scraper', 1, 3, true]);
    go(60000);
    assert.deepEqual(log.filter((l) => l.startsWith('start')), ['start scraper', 'start hoe', 'start tinkertool']);
    assert.deepEqual([left(k, 'scraper'), left(k, 'hoe')], [[50], [50]]);
    assert.equal(log.at(-1), 'idle 3');
    assert.equal(r.now(), null);
  });

  it('stops when the energy runs low, and eating on the way takes it further', () => {
    const k = kit({ fancy_pick: [0], tinkertool: [200] }, { energy: 60 });
    const { r, log, go } = runner(k);
    r.repairAll();
    go(500);
    const plan = left(k, 'fancy_pick')[0];
    k.pc.energy += 1000;
    go(60000);
    assert.ok(plan > 0 && left(k, 'fancy_pick')[0] === 200);
    const poor = kit({ fancy_pick: [0], hoe: [0], tinkertool: [200] }, { energy: 60 });
    const p = runner(poor);
    p.r.repairAll();
    p.go(120000);
    assert.match(p.log.at(-1), new RegExp(`^idle \\d ${REPAIR_TEXT.low}$`));
    assert.ok(poor.pc.energy > 6, `over a tenth, where the warning comes: ${poor.pc.energy}`);
    assert.equal(log.at(-1), 'idle 1');
  });

  it('several in line stop at the same 10%; one on its own, or begun below it, goes on (Austin 2026-12-29)', () => {
    const low = (k) => k.pc.energy / k.pc.energyMax;
    const two = kit({ hoe: [0], fancy_pick: [0], tinkertool: [200] }, { energy: 60 });
    const { r, log, go } = runner(two);
    r.repair('fancy_pick', 0);
    r.repair('hoe', 0);
    go(600_000);
    assert.ok(low(two) >= 0.1, `kept ${two.pc.energy}`);
    assert.equal(log.at(-1), `idle 1 ${REPAIR_TEXT.low}`);
    // The last of the line stops there too.
    const last = kit({ hoe: [45], fancy_pick: [0], tinkertool: [200] }, { energy: 60 });
    const l = runner(last);
    assert.deepEqual(l.r.repair('hoe', 0), { ok: true });
    assert.equal(l.r.repair('fancy_pick', 0).waiting, true);
    l.go(600_000);
    assert.ok(low(last) >= 0.1, `kept ${last.pc.energy}`);
    const one = kit({ fancy_pick: [0], tinkertool: [200] }, { energy: 60 });
    const alone = runner(one);
    alone.r.repair('fancy_pick', 0);
    alone.go(600_000);
    assert.ok(low(one) < 0.1, `one tool's own Repair goes on: ${one.pc.energy}`);
  });

  it('Stop ends one and goes on to the next; Stop all ends it there', () => {
    const k = kit({ scraper: [0], hoe: [0], pick: [0], tinkertool: [200] });
    const { r, log, go } = runner(k);
    r.repairAll();
    go(400);
    r.stop();
    assert.match(log.at(-2), /^stop /);
    assert.match(log.at(-1), /^start /);
    go(400);
    r.stopAll();
    assert.equal(r.now(), null);
    const at = { ...k.pc };
    go(60000);
    assert.deepEqual(k.pc, at, 'nothing more is spent');
    assert.equal(log.filter((l) => l.startsWith('start')).length, 2);
  });

  it('a second Repair waits its turn and can be taken out again', () => {
    const k = kit({ scraper: [0], hoe: [0], pick: [0], tinkertool: [200] });
    const { r, log, go } = runner(k);
    assert.deepEqual(r.repair('pick', 0), { ok: true });
    assert.deepEqual(r.repair('hoe', 0), { ok: true, waiting: true });
    assert.equal(r.repair('hoe', 0).ok, false);
    assert.equal(r.repair('pick', 0).ok, false);
    r.repair('scraper', 0);
    assert.deepEqual([r.waiting('hoe', 0), r.now().total], [true, 3]);
    assert.equal(r.leave('scraper', 0), true);
    go(60000);
    assert.deepEqual(log.filter((l) => l.startsWith('start')), ['start pick', 'start hoe']);
    assert.deepEqual(left(k, 'scraper'), [0]);
  });

  it('a Tinkertool that breaks is mended for the rest with Tinkering III, else the run ends saying so', () => {
    const k = kit({ pick: [0], hoe: [0], tinkertool: [5] }, { energy: 4000, learned: ['tinkering_3'] });
    const a = runner(k);
    a.r.repairAll();
    a.go(200000);
    assert.deepEqual([left(k, 'pick'), left(k, 'hoe')], [[100], [50]]);
    const low = kit({ pick: [0], tinkertool: [5] });
    const b = runner(low);
    b.r.repairAll();
    b.go(200000);
    assert.match(b.log.at(-1), /^idle 1 You need a Tinkertool/);
    assert.deepEqual([left(low, 'pick'), left(low, 'tinkertool')], [[15], [0]]);
  });
});

describe('what the window says', () => {
  const row = (over = {}) => ({ key: 'pick:0', classTsid: 'pick', copy: 0, label: 'Pick', remaining: 28, capacity: 100, percent: 0.28, broken: false, energy: 180, reason: '', ...over });
  it('a row: Repair with its energy, Stop with the time left, Waiting, Done, or off with why', () => {
    assert.deepEqual([repairRowView(row()).button, repairRowView(row()).sub, repairRowView(row()).off, repairRowView(row()).meter], ['Repair', '180 energy', false, '28/100']);
    const going = repairRowView(row(), { now: { classTsid: 'pick', copy: 0, seconds: 1 } });
    assert.deepEqual([going.mode, going.button, going.sub], ['going', 'Stop', '1 second left']);
    assert.equal(repairRowView(row(), { now: { classTsid: 'pick', copy: 1, seconds: 4 } }).mode, 'ready');
    assert.equal(repairRowView(row(), { waiting: true }).button, 'Waiting');
    assert.deepEqual([repairRowView(row(), { finished: true }).button, repairRowView(row(), { finished: true }).off], ['Done', true]);
    assert.deepEqual([repairRowView(row({ reason: 'No.' })).off, repairRowView(row({ reason: 'No.' })).why], [true, 'No.']);
    assert.deepEqual([0, 0.2, 0.4, 0.9].map((percent) => wearTone({ broken: false, percent })), ['bad', 'low', 'mid', 'good']);
  });
  it('the line over the list and the footer', () => {
    const tinkertool = { remaining: 112, capacity: 200 };
    const rows = [row({ broken: true, energy: 70 }), row({ energy: 180 }), row({ energy: 9 })];
    const at = repairSummary({ rows, tinkertool, energy: 80 });
    assert.equal(at.lead, '1 broken, 2 worn. Tinkertool: 112 of 200 left.');
    assert.equal(at.foot, 'All 3 take 259 energy. You have 80. It stops when you run low.');
    const run = repairSummary({ rows, tinkertool, now: { index: 2, total: 6, all: true } });
    assert.deepEqual([run.lead, run.foot, run.button, run.stops], ['4 more to go. Tinkertool: 112 of 200 left.', 'Repairing 2 of 6. Eat if you run low.', 'Stop all', true]);
    assert.deepEqual([repairSummary({ rows: [] }).lead, repairSummary({ rows: [] }).off], ['Nothing needs repairing.', true]);
    assert.equal(repairSummary({ rows, tinkertool, canTinker: false }).lead, REPAIR_TEXT.noSkill);
    assert.equal(repairSummary({ rows: rows.map((r) => ({ ...r, reason: 'x' })) }).lead, REPAIR_TEXT.noTinkertool);
  });
  it('no dashes, no "Glitch"', () => {
    for (const v of Object.values(REPAIR_TEXT)) if (typeof v === 'string') assert.doesNotMatch(v, /[–—]|glitch/i);
  });
});

describe('its ways in', () => {
  it('a row on worn tools and the Tinkertool, and Repair in the line that says one broke: no button in the pack row', () => {
    assert.doesNotMatch(read('play/index.html'), /repair-btn/);
    const game = read('game.js');
    assert.match(game, /closest\?\.\('\[data-repair-open\]'\)\) openRepairWindow\(\{ keep: true \}\)/);
    for (const line of ['Ooops! You done broke your Hoe.', 'You dug up 3 Beets. Ooops! You done broke your Hoe.', 'This Pick has become broken, and must be repaired.']) assert.equal(saysToolBroke(line), true, line);
    for (const line of ['You fixed the Hoe up just perfect.', 'Your Metalmaker is out of fuel. Refuel it with Fuel Cells.', '']) assert.equal(saysToolBroke(line), false, line);
    assert.match(game, /data-pack-repair-all/);
  });
});
