/**
 * I1357: track what it takes to make something. The Encyclopedia planner's `have`, the goals' rules
 * (js/make-goals.js), and the feature that keeps them in the player save.
 *
 * Run: node --test tests/make-goals-i1357.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { plan } from '../public/encyclopedia/planner-core.js?v=5dc16046';
import { GOAL_TEXT, MAX_MAKE_GOALS, addGoal, goalDoneLine, goalId, goalPinInfo, goalStock, goalView, goalViews, normalizeGoal, normalizeGoals, syncProject } from '../public/js/make-goals.js?v=74d7061c';
import { normalizeQuestPins } from '../public/js/features/quest-pins-feature.js?v=0e07d9a1';

const ROOT = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const data = JSON.parse(read('public/encyclopedia/items/planner.json'));
const TOWER = { job: 'job_cult_tower', phase: 0, rid: 'r2', label: 'your Tower', need: 16, got: 0 };
const pack = (o) => Object.entries(o).map(([classTsid, count]) => ({ classTsid, count }));
const home = (o) => Object.entries(o).map(([cls, count]) => ({ cls, count }));
const wall = (over = {}) => normalizeGoal({ cls: 'wall_segment', src: { ...TOWER, ...over } });
const byId = (view) => Object.fromEntries(view.lines.map((l) => [l.id, l]));

describe('the planner with what you hold', () => {
  const T = [{ id: 'wall_segment', n: 16 }];

  it('is the same plan as before when nobody says what they hold', () => {
    const p = plan(data, T);
    assert.deepEqual(p.raw, [{ id: 'barnacle', n: 240 }, { id: 'plank', n: 2816 }]);
    assert.equal('stock' in p, false);
    assert.deepEqual(plan(data, T, {}, { have: () => 0 }).raw, p.raw);
  });

  it('takes what you hold off at every step, so boards need no planks', () => {
    const h = { board: 704 };
    const p = plan(data, T, {}, { have: (id) => h[id] || 0 });
    assert.deepEqual(p.raw, [{ id: 'barnacle', n: 240 }]);
    assert.deepEqual(p.stock.board, { need: 704, used: 704 });
    assert.equal(p.stock.plank, undefined);
    const q = plan(data, T, {}, { have: (id) => (id === 'beam' ? 8 : 0) });
    assert.ok(q.raw.find((r) => r.id === 'plank').n < 2816);
    assert.equal(q.stock.beam.used, 8);
  });

  it('can be told which of several recipes to use', () => {
    const p = plan(data, [{ id: 'element_red', n: 10 }], { element_red: 'make:crush_sparkly' });
    assert.equal(p.made.element_red.key, 'crush_sparkly');
    assert.equal(plan(data, [{ id: 'element_red', n: 10 }], { element_red: 'make:nothing_like_it' }).made.element_red.key, data.items.element_red.r[0]);
  });
});

describe('a goal worked out', () => {
  it('counts the pack, its bags and home storage, and says where they are', () => {
    const stock = goalStock({ pack: [...pack({ plank: 200 }), ...pack({ plank: 40 })], home: home({ plank: 172 }) });
    const v = goalView(wall(), { data, stock });
    const l = byId(v);
    assert.equal(v.title, '16 Wall Segments');
    assert.equal(v.sub, 'For your Tower');
    assert.equal(l.plank.have, 412);
    assert.equal(l.plank.need, 2816);
    assert.equal(l.plank.where, '240 on you and 172 at home.');
    assert.equal(l.barnacle.where, GOAL_TEXT.none);
  });

  it('lists what to make in an order that can be followed, the thing itself last', () => {
    const v = goalView(wall(), { data });
    const made = v.lines.filter((l) => l.kind !== 'gather').map((l) => l.id);
    assert.equal(made.at(-1), 'wall_segment');
    for (const id of made) for (const [inp] of data.recipes[data.items[id].r[0]].i) if (made.includes(inp)) assert.ok(made.indexOf(inp) < made.indexOf(id), `${inp} before ${id}`);
  });

  it('what is put into the project counts, and ends the goal when it has them all', () => {
    const some = goalView(wall({ got: 4 }), { data, stock: goalStock({ pack: pack({ wall_segment: 3 }) }) });
    assert.equal(`${some.have}/${some.need}`, '7/16');
    assert.equal(some.sub, 'For your Tower. 4 put in');
    assert.equal(byId(some).wall_segment.need, 12);
    const all = goalView(wall({ got: 4 }), { data, stock: goalStock({ pack: pack({ wall_segment: 12 }) }) });
    assert.equal(all.ready, true);
    assert.equal(all.over, false, 'held, but not put in yet');
    assert.deepEqual(goalPinInfo(all), { title: '16 Wall Segments', count: '16/16', requirements: [{ desc: 'Put them in your Tower', current: 16, num: 16 }] });
    const { goals } = syncProject([wall()], { job: TOWER.job, phase: 0, rows: [{ rid: 'r2', need: 16, got: 16 }] });
    const over = goalView(goals[0], { data });
    assert.equal(over.over, true);
    assert.equal(goalDoneLine(over, goals[0]), 'Your Tower has all it needs of Wall Segments.');
  });

  it('a phase that is past or a project that is done has all it asked for; another project changes nothing', () => {
    const goals = [wall()];
    assert.equal(syncProject(goals, { job: 'other', phase: 3, rows: [] }).changed, false);
    assert.equal(syncProject(goals, { job: TOWER.job, phase: 0, rows: [] }).changed, false);
    assert.equal(syncProject(goals, { job: TOWER.job, phase: 1, rows: [] }).goals[0].src.got, 16);
    assert.equal(syncProject(goals, { job: TOWER.job, over: true }).goals[0].src.got, 16);
  });

  it('from the Make window it is that many more, on top of what you had', () => {
    const g = normalizeGoal({ cls: 'board', n: 40, base: 200 });
    const at = (n) => goalView(g, { data, stock: goalStock({ pack: pack({ board: n }) }) });
    assert.equal(at(200).have, 0);
    assert.equal(at(200).sub, 'On top of the 200 you had');
    assert.equal(at(225).have, 25);
    assert.equal(at(100).have, 0);
    assert.equal(at(240).over, true);
    assert.equal(goalDoneLine(at(240), g), 'You have your 40 Boards.');
  });

  it('a plank counted for one goal is not counted again for the next', () => {
    const goals = [normalizeGoal({ cls: 'board', n: 100 }), wall()];
    const stock = goalStock({ pack: pack({ plank: 500 }) });
    const need = byId(goalView(goals[0], { data })).plank.need;
    const [a, b] = goalViews(goals, { data, stock });
    assert.equal(byId(a).plank.have, need);
    assert.equal(byId(b).plank.have, 500 - need);
    assert.match(byId(b).plank.where, /counted for another goal/);
    assert.doesNotMatch(byId(a).plank.where, /another goal/);
  });

  it('a line that is sold can be bought instead, and made again', () => {
    const id = Object.keys(data.items).find((k) => data.items[k].mk && data.items[k].r.some((r) => data.recipes[r].i.some(([i]) => data.items[i]?.mk && data.items[i].s?.length)));
    const g = normalizeGoal({ cls: id, n: 2 });
    const sold = goalView(g, { data }).lines.find((l) => l.way === 'buy');
    assert.equal(sold.kind, 'make');
    const bought = byId(goalView({ ...g, ways: { [sold.id]: 'buy' } }, { data }))[sold.id];
    assert.equal(bought.kind, 'gather');
    assert.match(bought.from, /^Sold by .+, [\d,]+ each$/);
    assert.equal(bought.way, 'make');
  });
});

describe('what it can not work out, said plainly', () => {
  it('a recipe not learned names the skill, only while there is some left to make', () => {
    const l = byId(goalView(wall(), { data, learned: ['woodworking_1'] }));
    assert.equal(l.wall_segment.why, 'You have not learned Engineering and Furnituremaking II yet.');
    assert.equal(l.board.why, '');
    const all = goalView(wall(), { data, learned: [] }).lines.filter((x) => /Woodworking/.test(x.why));
    assert.deepEqual(all.map((x) => x.id), ['board'], 'said once, on the first thing it stops');
    const none = byId(goalView(wall(), { data, learned: [], stock: goalStock({ pack: pack({ board: 9999 }) }) }));
    assert.equal(none.board.why, '');
  });

  it("a recipe not found yet says so in the game's words; a tool you don't carry does not", () => {
    const say = (reason) => byId(goalView(wall(), { data, offer: (id) => (id === 'beam' ? { reason } : { make: 'Make' }) })).beam.why;
    assert.equal(say("You haven't discovered this yet!"), "You haven't discovered this yet!");
    assert.equal(say('You need a Woodworker to make this'), '');
    assert.equal(say('Use a Woodworker to make this'), '');
  });

  it('a thing nothing makes says so, and where it comes from', () => {
    const v = goalView(normalizeGoal({ cls: 'snail', src: { ...TOWER, rid: 'r4', need: 200 } }), { data });
    assert.equal(v.note, "Snails can't be made, only found or bought.");
    assert.equal(v.lines.length, 1);
    assert.equal(v.lines[0].from, 'Feed a Sloth');
  });

  it('a thing the planner has never heard of is still counted', () => {
    const g = normalizeGoal({ cls: 'thing_from_tomorrow', n: 3 });
    const v = goalView(g, { data, itemName: () => 'Things from Tomorrow', stock: goalStock({ pack: pack({ thing_from_tomorrow: 1 }) }) });
    assert.equal(v.note, 'There is no recipe known for Things from Tomorrow yet, so this only counts the ones you have.');
    assert.equal(goalPinInfo(v).count, '1/3');
  });

  it('while the list loads the goal still has its name and count', () => {
    const v = goalView(wall(), { itemName: () => 'Wall Segments' });
    assert.equal(v.status, 'loading');
    assert.equal(goalPinInfo(v).title, '16 Wall Segments');
    assert.equal(goalPinInfo(v).requirements.length, 1);
  });
});

describe('the goals kept', () => {
  it(`${MAX_MAKE_GOALS} at once; the same thing again changes the number`, () => {
    let goals = [];
    for (const cls of ['board', 'beam', 'wood_post']) ({ goals } = addGoal(goals, { cls, n: 5 }));
    assert.equal(goals.length, MAX_MAKE_GOALS);
    assert.equal(addGoal(goals, { cls: 'plank', n: 1 }).reason, 'full');
    const again = addGoal(goals, { cls: 'beam', n: 9 });
    assert.equal(again.changed, true);
    assert.equal(again.goals.find((g) => g.cls === 'beam').n, 9);
  });

  it('a bad save is made clean', () => {
    const goals = normalizeGoals({ goals: [null, { cls: '<img>' }, { cls: 'board', n: 1e12, base: -4, ways: { plank: 'steal', beam: 'buy' } }, { cls: 'board', n: 2 }, { cls: 'beam', src: { job: 'x' } }] });
    assert.deepEqual(goals, [{ id: 'goal:board', cls: 'board', n: 9999, base: 0, ways: { beam: 'buy' } }]);
    assert.deepEqual(normalizeGoals(undefined), []);
  });

  it('its id fits a pin, and two projects asking for one thing are two goals', () => {
    const a = goalId('wall_segment', TOWER);
    const b = goalId('wall_segment', { ...TOWER, phase: 1 });
    assert.notEqual(a, b);
    assert.deepEqual(normalizeQuestPins({ pins: [a, b] }).pins, [a, b]);
    assert.deepEqual(normalizeQuestPins({ pins: [goalId('x'.repeat(64), TOWER)] }).pins.length, 1);
  });

  it('plain words: no dashes, and never the old game\'s name', () => {
    for (const s of Object.values(GOAL_TEXT)) assert.doesNotMatch(s, /[—–]|Glitch/);
  });
});

/** The feature, with the engine it asks and a page of plain objects. */
describe('the feature', () => {
  class El {
    constructor(tag) { Object.assign(this, { tag, kids: [], dataset: {}, style: {}, attrs: {}, on: {}, textContent: '', className: '' }); }
    append(...k) { this.kids.push(...k); }
    setAttribute(k, v) { this.attrs[k] = v; }
    addEventListener(k, fn) { this.on[k] = fn; }
    find(fn) { if (fn(this)) return this; for (const k of this.kids) { const f = k instanceof El && k.find(fn); if (f) return f; } return null; }
    get words() { return [this.textContent, ...this.kids.map((k) => (k instanceof El ? k.words : ''))].filter(Boolean).join(' | '); }
  }
  const setup = async ({ held = {}, cabinet = [], box = null } = {}) => {
    globalThis.document = { createElement: (t) => new El(t), querySelector: () => null, activeElement: null, documentElement: { dataset: { ui: 'modern' } } };
    globalThis.fetch = async () => ({ ok: true, json: async () => data });
    const { makeGoalsFeature: f } = await import('../public/js/features/make-goals-feature.js?v=6030e5fb');
    const { questPinsFeature: pins } = await import('../public/js/features/quest-pins-feature.js?v=0e07d9a1');
    pins.restore(null);
    const said = [];
    const engine = {
      started: true,
      learnedSkills: ['engineering_1', 'furnituremaking_2', 'woodworking_1'],
      toast: (t) => said.push(t),
      save() {},
      setData() {},
      updateHud() {},
      packFinderEntries: () => ({ stacks: pack(held), rock: pack({ plank: 5000 }) }),
      query: (hook, ...a) => {
        if (hook === 'homeFinderRooms') return { rooms: [{ decor: { placed: [{ id: 'c', classTsid: 'bag_cabinet_small1' }, ...(box ? [box] : [])] } }] };
        if (hook === 'storageFinderPieces') return a[0].map((p) => ({ stacks: p.display ? [{ cls: p.display.classTsid, count: p.display.count }] : cabinet }));
        return null;
      },
    };
    f.restore(undefined, engine);
    return { f, pins, engine, said };
  };
  const settle = () => new Promise((r) => { setTimeout(r, 320); });
  const asks = { cls: 'wall_segment', src: { job: 'job_cult_tower', rid: 'r1702', label: 'your Tower', need: 16, got: 0 } };

  it('Track this makes the card and its pin; the list counts pack and home, not the rock or a box for sale', async () => {
    const { f, pins, engine, said } = await setup({ held: { plank: 240 }, cabinet: home({ plank: 172 }), box: { id: 's', classTsid: 'bag_furniture_sdb', display: { classTsid: 'plank', count: 900 }, selling: true, price: 4 } });
    const b = f.trackThis(asks, engine);
    assert.equal(b.textContent, 'Track this');
    b.on.click();
    assert.equal(b.textContent, 'Tracked in Quests');
    await settle();
    for (let i = 0; i < 20 && /Working out/.test(f.questLogCards(engine)[0]?.words || ''); i += 1) await settle(); // a busy computer takes longer
    assert.match(said[0], /^Tracking 16 Wall Segments\. .*pinned/);
    const [card] = f.questLogCards(engine);
    assert.deepEqual(pins.pins(), [card.dataset.quest]);
    assert.match(card.words, /Planks \| Chopped from a Wood Tree with a Hatchet \| 412 \/ 2,816/);
    assert.equal(f.questPinInfo(card.dataset.quest, engine).count, '0/16');
    assert.equal(f.questPinInfo('goal:other', engine), null);
    assert.equal(f.save().goals.length, 1);
  });

  it('what others put in is followed, and the goal goes by itself with a word', async () => {
    const { f, engine, said } = await setup();
    f.trackThis(asks, engine).on.click();
    await settle();
    f.projectSeen({ job: 'job_cult_tower', phase: 0, rows: [{ rid: 'r1702', need: 16, got: 9 }] }, engine);
    assert.equal(f.questPinInfo(f.save().goals[0].id, engine).count, '9/16');
    f.projectSeen({ job: 'job_cult_tower', phase: 0, over: true }, engine);
    await settle();
    assert.equal(said.at(-1), 'Your Tower has all it needs of Wall Segments.');
    assert.equal(f.save(), undefined);
  });

  it('a fourth is refused with the way out; a player with none costs nothing', async () => {
    const { f, engine, said } = await setup();
    let counted = 0;
    const plain = engine.packFinderEntries;
    engine.packFinderEntries = () => { counted += 1; return plain(); };
    f.packChanged(engine);
    f.onSaved({}, engine);
    await settle();
    assert.equal(counted, 0);
    for (const cls of ['board', 'beam', 'wood_post', 'wall_segment']) f.trackThis({ cls, count: () => 4 }, engine).on.click();
    await settle();
    assert.equal(said.at(-1), GOAL_TEXT.full);
    assert.equal(f.save().goals.length, 3);
  });
});
