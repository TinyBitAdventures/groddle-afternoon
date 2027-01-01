/**
 * Five UI ideas of players' (Austin 2026-12-23): sort achievements (I608), Craftybot's Collect and "You can
 * make" (I606), the command list on / (I449), a route stop between two others (I584), how long pop-ups stay (I19).
 * Run: node --test tests/ui-ideas-w83-w87.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=437f0451';
import * as ach from '../public/js/achievements.js?v=9a1f495c';
import { BADGE_SORTS, badgeProgress, badgeSortId, badgeToGo, loadBadgeSort, saveBadgeSort, sortBadgeRows } from '../public/js/badge-sort.js?v=b065036c';
import { CRAFTYBOT, buildSequence, canMake, canMakeText, craftybotSpec, createBot, createCraftybotState, finishedJobs, setCraftybotSpecs, sortByCanMake } from '../public/js/craftybot.js?v=b6c0ba8b';
import { COMMANDS_WITH_WORDS, firstMark, matchCommands, stepMark } from '../public/js/ui/command-list.js?v=d3ab68ba';
import { commandHelp, staffCommandHelp } from '../public/js/slash-commands.js?v=7aa8f0ad';
import { ROUTE_TEXT, addRouteStop, createRouteState, setRouteStops } from '../public/js/map-routes.js?v=e17118ab';
import { pickStopLine } from '../public/js/features/map-routes-feature.js?v=5587b6d8';
import { NOTICE_TIME_CHOICES, createNoticeTime, noticeTiming, parseNoticeTime } from '../public/js/notice-time.js?v=1bc80271';
import { NOTICE_KEEP_MS, createNotifier } from '../public/js/notify.js?v=ad1a1b27';
import { GROWL_HOLD_MS, GROWL_KEPT_MS, growlStayMs } from '../public/js/classic/classic-growl.js?v=b7f09bd9';

const url = (p) => fileURLToPath(new URL(p, import.meta.url));
const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

describe('I608: sort achievements', () => {
  before(async () => { await loadContentCatalogsFromDir(url('../public/assets/content')); });
  const row = (name, status, conds, more = {}) => ({ def: { name, conditions: conds }, conditions: conds, status, unlocked: status === 'unlocked', redacted: false, ...more });
  const rows = [
    row('Earned', 'unlocked', [{ num: 1, current: 1 }]),
    row('Far', 'progress', [{ num: 100, current: 10 }]),
    row('Near', 'progress', [{ num: 1000, current: 990 }]),
    row('Two left', 'progress', [{ num: 5, current: 3 }]),
    row('One to begin', 'locked', [{ num: 1, current: 0 }]),
    row('An event', 'locked', []),
    row('Aaa hidden', 'locked', [{ num: 1, current: 0 }], { redacted: true }),
  ];
  const names = (sort) => sortBadgeRows(rows, sort).map((r) => r.def.name);
  it('keeps the window\'s own order until one is chosen', () => {
    assert.deepEqual(names(), rows.map((r) => r.def.name));
    assert.equal(badgeSortId('nonsense'), 'unlocked');
  });
  it('puts the nearest done first, and what is earned last', () => {
    assert.deepEqual(names('closest'), ['Near', 'Two left', 'Far', 'One to begin', 'An event', 'Aaa hidden', 'Earned']);
  });
  it('puts the fewest left first, begun or not', () => {
    assert.deepEqual(names('fewest'), ['One to begin', 'Two left', 'Near', 'Far', 'An event', 'Aaa hidden', 'Earned']);
  });
  it('A to Z never gives a hidden badge away by its place', () => {
    assert.deepEqual(names('name'), ['An event', 'Earned', 'Far', 'Near', 'One to begin', 'Two left', 'Aaa hidden']);
  });
  it('says how much is left, in hours for time played, and nothing for earned, hidden or not begun', () => {
    assert.equal(badgeToGo(rows[2]), '10 to go');
    assert.equal(badgeToGo(row('T', 'progress', [{ group: 'time_played', num: 7200, current: 100 }])), '2 hours to go');
    assert.equal(badgeToGo(row('T', 'progress', [{ group: 'time_played', num: 7200, current: 5000 }])), '1 hour to go');
    for (const r of [rows[0], rows[4], rows[6]]) assert.equal(badgeToGo(r), '');
    assert.equal(badgeProgress(rows[6]), null);
  });
  it('sorts the whole catalog without losing a badge, one that cannot be earned after all that can', () => {
    const state = ach.createAchievementState();
    const all = ach.browseAchievementLog(state, {});
    for (const { id } of BADGE_SORTS) assert.equal(new Set(sortBadgeRows(all, id)).size, all.length, id);
    const closest = sortBadgeRows(all, 'closest');
    const cant = closest.findIndex((r) => ach.achievementOutOfReach(r.def));
    if (cant >= 0) assert.ok(closest.slice(cant).every((r) => r.redacted || r.unlocked || ach.achievementOutOfReach(r.def)));
  });
  it('remembers the choice', () => {
    const s = store();
    saveBadgeSort('fewest', s);
    assert.equal(loadBadgeSort(s), 'fewest');
    assert.equal(loadBadgeSort(store()), 'unlocked');
  });
});

describe('I606: Craftybot', () => {
  before(() => { setCraftybotSpecs(JSON.parse(readFileSync(url('../public/assets/content/craftybot-specs.json'), 'utf8')).specs); });
  const world = (inv) => ({ count: (cls) => String(cls).split('|').reduce((n, c) => n + (inv[c] || 0), 0) });
  const label = (cls) => ({ single: cls, plural: `${cls}s`, article: /^[aeiou]/.test(cls) ? 'an' : 'a' });
  it('says how many it can make, as the job itself would plan it', () => {
    const w = world({ cherry: 20, fruit_changing_machine: 1 });
    const { count, need } = canMake(w, 'apple', label);
    assert.ok(count > 0);
    assert.equal(need, '');
    const made = (n) => { const seq = buildSequence(w, craftybotSpec('apple'), n, {}); return seq[seq.length - 1].data.count; };
    assert.equal(made(count), count);
    assert.ok(made(count + 1) <= count, 'one more is not possible');
    assert.equal(canMakeText({ count, need }), `You can make ${count}`);
    assert.equal(canMakeText({ count: CRAFTYBOT.MAX_QUANTITY, need: '' }), 'You can make 999 or more');
  });
  it('says what is missing when it can make none', () => {
    assert.match(canMake(world({ cherry: 20 }), 'apple', label).need, /^Needs a /);
    assert.match(canMake(world({ fruit_changing_machine: 1 }), 'apple', label).need, /^Needs \d+ more cherrys$/);
    assert.deepEqual(canMake(world({}), 'no_such_thing', label), { count: 0, need: '' });
  });
  it('lists what can be made first, the most first', () => {
    const rows = [{ name: 'B', count: 0 }, { name: 'A', count: 0 }, { name: 'C', count: 2 }, { name: 'D', count: 9 }];
    assert.deepEqual(sortByCanMake(rows).map((r) => r.name), ['D', 'C', 'A', 'B']);
  });
  it('offers what is finished, never the job it is in the middle of', () => {
    const bot = createBot(createCraftybotState(), 0, 'pack', 0);
    bot.queue = [{ item: 'apple', count: 3, crafted: 3 }, { item: 'plum', count: 5, crafted: 2 }, { item: 'orange', count: 4, crafted: 0 }];
    bot.active = 1;
    assert.deepEqual(finishedJobs(bot), [{ cls: 'apple', n: 3 }]);
    bot.active = 2;
    assert.deepEqual(finishedJobs(bot), [{ cls: 'apple', n: 3 }, { cls: 'plum', n: 2 }]);
  });
});

describe('I449: the command list', () => {
  it('shows the commands players are shown, fewer as you type', () => {
    assert.deepEqual(matchCommands('/'), commandHelp());
    assert.deepEqual(matchCommands('/ho').map(([c]) => c), ['/home', '/house']);
    assert.deepEqual(matchCommands('/HOU').map(([c]) => c), ['/house']);
  });
  it('is gone for chat, for words after a command and for one not on the list', () => {
    for (const t of ['', 'hello', 'a/home', '/home ', '/clothing 2', '/p hi', '/beans', '//']) assert.deepEqual(matchCommands(t), [], t);
  });
  it('marks nothing for / alone, so Enter still lists every command in chat', () => {
    assert.equal(firstMark('/', matchCommands('/')), -1);
    assert.equal(firstMark('/s', matchCommands('/s')), 0);
  });
  it('goes round its ends', () => {
    assert.equal(stepMark(-1, 'ArrowDown', 3), 0);
    assert.equal(stepMark(-1, 'ArrowUp', 3), 2);
    assert.equal(stepMark(2, 'ArrowDown', 3), 0);
    assert.equal(stepMark(0, 'ArrowUp', 3), 2);
  });
  it('fills in, rather than runs, only listed commands', () => {
    const every = [...commandHelp(), ...staffCommandHelp({ admin: true })];
    for (const c of COMMANDS_WITH_WORDS) assert.ok(every.some(([cmd]) => cmd === c), c);
  });
});

describe('I584: a stop between two others', () => {
  // A street of streets: LA - LB - LC - LD - LE - LF.
  const ids = ['LA', 'LB', 'LC', 'LD', 'LE', 'LF'];
  const graph = Object.fromEntries(ids.map((t, i) => [t, [ids[i - 1], ids[i + 1]].filter(Boolean)]));
  const start = (stops, more = {}) => setRouteStops(createRouteState(), graph, stops, { from: 'LA', source: 'player', ...more }).state;
  it('goes in the gap asked for and the leg under way stays', () => {
    const was = start(['LB', 'LE']);
    const res = addRouteStop(was, graph, { to: 'LD', from: 'LA', at: 1 });
    assert.equal(res.ok, true, res.error);
    assert.deepEqual(res.route.stops, ['LB', 'LD', 'LE']);
    assert.equal(res.addedAt, 1);
    assert.equal(res.route.destination, 'LB');
    assert.deepEqual(res.route.path, was.route.path);
  });
  it('before the stop you are on your way to, it is the next one and the way is planned to it', () => {
    const res = addRouteStop(start(['LD']), graph, { to: 'LC', from: 'LA', at: 0 });
    assert.deepEqual(res.route.stops, ['LC', 'LD']);
    assert.equal(res.route.destination, 'LC');
    assert.deepEqual(res.route.path, ['LA', 'LB', 'LC']);
  });
  it('never goes before stops already done', () => {
    const s = start(['LA', 'LC', 'LE']);
    assert.equal(s.route.stopIndex, 1);
    const res = addRouteStop(s, graph, { to: 'LB', from: 'LA', at: 0 });
    assert.deepEqual(res.route.stops, ['LA', 'LB', 'LC', 'LE']);
    assert.equal(res.route.stopIndex, 1);
    assert.equal(res.route.destination, 'LB');
  });
  it('keeps each stop\'s note with its stop', () => {
    const s = start(['LB', 'LE'], { stopNotes: { 1: 'the red door' } });
    const res = addRouteStop(s, graph, { to: 'LD', from: 'LA', at: 1 });
    assert.deepEqual(res.route.stopNotes, { 2: 'the red door' });
  });
  it('refuses the street on either side, and a full list', () => {
    for (const to of ['LB', 'LE']) assert.equal(addRouteStop(start(['LB', 'LE']), graph, { to, from: 'LA', at: 1 }).error, ROUTE_TEXT.alreadyQueued, to);
    const full = start(['LB', 'LC', 'LB', 'LC', 'LB', 'LC', 'LB', 'LC']);
    assert.equal(addRouteStop(full, graph, { to: 'LD', from: 'LA', at: 2 }).code, 'queue-full');
  });
  it('without a place it still goes at the end', () => {
    for (const at of [undefined, null, 9]) assert.deepEqual(addRouteStop(start(['LB', 'LC']), graph, { to: 'LE', from: 'LA', at }).route.stops, ['LB', 'LC', 'LE']);
  });
  it('the Map says where it will go', () => {
    const name = (t) => t;
    assert.equal(pickStopLine(['LB', 'LE'], 1, name), 'Click a street to add it between LB and LE.');
    assert.equal(pickStopLine(['LB', 'LE'], 0, name, true), 'Tap a street to stop at before LB.');
    assert.equal(pickStopLine(['LB', 'LE'], null, name), 'Click a street to add it as stop 3 of 8.');
  });
});

describe('I19: how long pop-ups stay', () => {
  const rig = (value) => {
    let t = 0;
    const n = createNotifier({ now: () => t, clock: () => t, timing: () => noticeTiming(value) });
    return { n, at: (ms) => { t = ms; n.tick(); return n.notices.map((x) => x.text); } };
  };
  const life = (value) => { const r = rig(value); return r.n.notice('You found a thing.').ms; };
  it('Normal is as before, Longer half as long again, Longest twice', () => {
    assert.equal(noticeTiming().room, NOTICE_KEEP_MS);
    assert.equal(life('longer'), life('normal') * 1.5);
    assert.equal(life('longest'), life('normal') * 2);
  });
  it('Until I close it stays, even past a window opening, until it is closed', () => {
    const r = rig('keep');
    const card = r.n.notice('You found a thing.');
    assert.deepEqual(r.at(3600000), ['You found a thing.']);
    r.n.tick({ dropBefore: 3600000 });
    assert.equal(r.n.notices.length, 1);
    r.n.dismiss(card.id);
    assert.equal(r.n.notices.length, 0);
  });
  it('and the oldest still makes way for new ones', () => {
    const r = rig('keep');
    r.n.notice('One'); r.n.notice('Two'); r.n.notice('Three');
    assert.deepEqual(r.at(1000), ['One', 'Two']);
    assert.deepEqual(r.at(4000), ['Two', 'Three']);
  });
  it('Classic\'s line keeps to it too', () => {
    assert.equal(growlStayMs('Hi', 1, noticeTiming('longest')), GROWL_HOLD_MS * 2);
    assert.equal(growlStayMs('Hi', 0, noticeTiming('keep')), GROWL_KEPT_MS);
    assert.ok(GROWL_KEPT_MS < 2 ** 31, 'a timer can hold it');
    assert.equal(growlStayMs('Hi', 3), NOTICE_KEEP_MS);
  });
  it('remembers the choice and tells its listeners', () => {
    const s = store();
    const a = createNoticeTime({ win: {}, storage: s });
    let heard = '';
    a.onChange((v) => { heard = v; });
    a.set('keep');
    assert.equal(heard, 'keep');
    assert.equal(createNoticeTime({ win: {}, storage: s }).get(), 'keep');
    assert.equal(parseNoticeTime('forever'), 'normal');
    assert.equal(NOTICE_TIME_CHOICES.length, 4);
  });
});
