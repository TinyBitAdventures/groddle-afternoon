/**
 * Regression tests for Dec 30 chat fixes:
 * 1. Follow teleport misalignment / stuck under platforms + accidental silent unfollow
 *    (realtime-feature.js, follow-mp.js, follow-mp-feature.js, game.js)
 * 2. Ticket #2199: SDB columns / Nudgery II/III group-nudge clamping & downward vertical align
 *    (homes-feature.js, home-arrange.js)
 * 3. Empty renamed/sorted bags dropping privately on shared streets online
 *    (game.js dropPackBag / dropPackBagAt + pack-slots.js bagGone)
 *
 * Run: node --test tests/dec30-chat-fixes-follow-sdb-bags.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  FOLLOW_TRAIL_DISTANCE,
  followArrival,
  snapFollowArrival,
} from '../public/js/follow-mp.js?v=d427181c';
import { followMpFeature } from '../public/js/features/follow-mp-feature.js?v=599aee34';
import { alignGuide, pieceBox } from '../public/js/home-arrange.js?v=2f2bec96';
import { createHomeDecorState, placeFurniture } from '../public/js/home-decor.js?v=a0946168';
import { fitGroupDelta, moveGroup } from '../public/js/home-steward.js?v=d53ca0f4';
import { bagGone, layoutPack } from '../public/js/pack-slots.js?v=faee49b7';

const ROOT = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

const keyListeners = [];
globalThis.window ??= {
  addEventListener(type, fn) {
    if (type === 'keydown') keyListeners.push(fn);
  },
};

function fakeClient(me = 1) {
  const listeners = new Map();
  const sent = [];
  return {
    me: { id: me, name: 'Ada' },
    sent,
    on(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
      return () => listeners.get(type).delete(fn);
    },
    msg(m) {
      for (const fn of listeners.get(`msg:${m.t}`) || []) fn(m);
    },
    emit(type, payload) {
      for (const fn of listeners.get(type) || []) fn(payload);
    },
    send(kind, payload) {
      sent.push([kind, payload]);
      return true;
    },
  };
}

describe('1. Follow teleport misalignment, platform snap & silent unfollow', () => {
  it('realtime-feature skips join/move while engine.streetArriving is true, and game.js exposes streetArriving', () => {
    const rt = read('public/js/features/realtime-feature.js');
    const game = read('public/game.js');
    assert.match(rt, /if \(teleporting \|\| engine\.streetArriving\) \{\s*drawRemotes\(t\);\s*return;\s*\}/);
    assert.match(rt, /if \(teleporting \|\| engine\.streetArriving \|\| !player\) return false;/);
    assert.match(game, /get streetArriving\(\) \{\s*return streetArriving;\s*\}/);
  });

  it('followArrival keeps { x, y } enumerable and attaches non-enumerable leaderX/leaderY', () => {
    const a = followArrival({ x: 500, y: 300, dir: 1 });
    assert.deepEqual(a, { x: 500 - FOLLOW_TRAIL_DISTANCE, y: 300 });
    assert.deepEqual(Object.keys(a), ['x', 'y']);
    assert.equal(a.leaderX, 500);
    assert.equal(a.leaderY, 300);

    const b = followArrival({ x: 500, y: 300, dir: -1 });
    assert.deepEqual(b, { x: 500 + FOLLOW_TRAIL_DISTANCE, y: 300 });
    assert.equal(b.leaderX, 500);
    assert.equal(b.leaderY, 300);
  });

  it('snapFollowArrival snaps sloped one-way platforms and falls back to leader spot if ±72 px falls off a ledge', () => {
    // Sloped one-way platform (pc_perm = -1, slopes up to the left: y=250 at x=300, y=340 at x=600).
    const sloped = [{ x1: 300, y1: 250, x2: 600, y2: 340, pc_perm: -1 }];
    const arrSloped = followArrival({ x: 500, y: 310, dir: 1 }); // trailing x = 500 - FOLLOW_TRAIL_DISTANCE, raw y=310 is BELOW surface!
    const expectedX = 500 - FOLLOW_TRAIL_DISTANCE;
    const expectedY = 250 + ((expectedX - 300) / 300) * 90;
    const snappedSloped = snapFollowArrival(sloped, arrSloped, { minX: 40, maxX: 2000 });
    assert.equal(snappedSloped.x, expectedX);
    assert.ok(Math.abs(snappedSloped.y - expectedY) < 0.01, `snapped onto slope (${snappedSloped.y} vs ${expectedY}), not under it`);

    // Multi-tier ledge: upper ledge [480..700] at y=220, lower floor [0..1000] at y=600.
    // Leader arrives near left edge of upper ledge at (500, 220) facing right -> trailing x=428 is off the ledge!
    const multiTier = [
      { x1: 480, y1: 220, x2: 700, y2: 220, pc_perm: -1 },
      { x1: 0, y1: 600, x2: 1000, y2: 600, pc_perm: -1 },
    ];
    const arrLedge = followArrival({ x: 500, y: 220, dir: 1 });
    const snappedLedge = snapFollowArrival(multiTier, arrLedge, { minX: 40, maxX: 1000 });
    assert.deepEqual(snappedLedge, { x: 500, y: 220 }, 'falls back to leader (x, y) on the upper ledge');

    // Mid-air leader far from any platform within 48 px falls back to groundAt at leaderX.
    const arrAir = followArrival({ x: 500, y: 100, dir: 1 });
    const snappedAir = snapFollowArrival(multiTier, arrAir, { minX: 40, maxX: 1000 });
    assert.deepEqual(snappedAir, { x: 500, y: 600 }, 'falls back to groundAt when leader is mid-air');

    // game.js wires followSnap & snapFollowArrival in enterStreet, travelTo, followOutOfHome.
    const game = read('public/game.js');
    assert.match(game, /if \(opts\.followSnap && Number\.isFinite\(opts\.spawnX\) && Number\.isFinite\(opts\.spawnY\)\) \{\s*const snapped = snapFollowArrival\(/);
    assert.match(game, /meta\.via === 'follow'[\s\S]{0,200}followSnap: true/);
  });

  it('follow-mp-feature passes go.arrive?.x/y into homes and Group Halls, guards keydown on modals/Camera Mode, and toasts on stop', async () => {
    const client = fakeClient(1);
    const queries = [];
    const toasts = [];
    const activity = [];
    let cameraMode = false;
    let busy = false;
    globalThis.groddleRealtime = { remotes: new Map() };
    const engine = {
      mode: 'multiplayer',
      started: true,
      streetTsid: 'GA5A',
      player: { x: 100, y: -100, vx: 0, onGround: true },
      query(hook, arg) {
        if (hook === 'realtimeClient') return client;
        if (hook === 'cameraModeActive') return cameraMode ? true : null;
        if (hook === 'neighboursFollowed' || hook === 'hallRoomDirectEnter') {
          queries.push([hook, arg]);
          return true;
        }
        return null;
      },
      busy: () => busy,
      prompt: () => 'p1',
      removePrompt() {},
      pushActivity: (t) => activity.push(t),
      toast: (t, ms) => toasts.push([t, ms]),
      setData() {},
      acting: () => false,
      streetExists: () => true,
      travel: () => Promise.resolve({ ok: true }),
      save() {},
    };
    followMpFeature.onTick(16, Date.now(), engine);
    const dispatchKey = (evt) => {
      for (const fn of keyListeners) fn(evt);
    };

    // Start following Bo.
    client.msg({ t: 'follow_started', id: 2, name: 'Bo', streets: 1 });
    toasts.length = 0;

    // 1. Follow into a home passes arrive.x and arrive.y (not undefined).
    client.msg({ t: 'follow_go', id: 2, street: 'HOUSE_42', x: 640, y: 520, dir: 1, via: 'walk' });
    await new Promise((r) => setImmediate(r));
    assert.deepEqual(queries.at(-1), ['neighboursFollowed', { owner: 42, room: 'interior', floor: 0, at: 640 - FOLLOW_TRAIL_DISTANCE, y: 520 }]);

    // 2. Follow into a Group Hall room passes arrive.x and arrive.y (not undefined).
    client.msg({ t: 'follow_go', id: 2, street: 'HALLCLUB_692', x: 800, y: 500, dir: -1, via: 'walk' });
    await new Promise((r) => setImmediate(r));
    assert.deepEqual(queries.at(-1), ['hallRoomDirectEnter', { street: 'HALLCLUB_692', x: 800 + FOLLOW_TRAIL_DISTANCE, y: 500 }]);

    // 3. Keydown while Camera Mode is active must NOT cancel follow.
    const sendsBefore = client.sent.length;
    cameraMode = true;
    dispatchKey({ key: 'ArrowRight', target: null });
    assert.equal(client.sent.length, sendsBefore, 'Camera Mode blocks follow-cancel keydown');
    cameraMode = false;

    // 4. Keydown while modal/card/panel is open (engine.busy) must NOT cancel follow.
    busy = true;
    dispatchKey({ key: ' ', target: null });
    assert.equal(client.sent.length, sendsBefore, 'open card/modal blocks follow-cancel keydown');
    busy = false;

    // 5. Keydown focused inside a dialog/modal DOM element must NOT cancel follow.
    dispatchKey({ key: 'w', target: { matches: () => false, closest: (sel) => sel.includes('[role="dialog"]') } });
    assert.equal(client.sent.length, sendsBefore, 'focused dialog overlay blocks follow-cancel keydown');

    // 6. Normal movement key cancels follow, and follow_ended shows a brief non-intrusive toast.
    dispatchKey({ key: 'ArrowLeft', target: null });
    assert.deepEqual(client.sent.at(-1), ['follow_stop', {}]);
    client.msg({ t: 'follow_ended', id: 2, name: 'Bo', why: 'stopped' });
    assert.equal(activity.at(-1), 'You stopped following Bo.');
    assert.equal(toasts.at(-1)?.[0], 'You stopped following Bo.');
    assert.ok(toasts.at(-1)?.[1] > 0 && toasts.at(-1)?.[1] <= 3000, `brief toast (${toasts.at(-1)?.[1]} ms)`);
  });
});

describe('2. Ticket #2199: SDB group-nudge clamping & downward vertical align', () => {
  it('homes-feature nudgeSelected uses fitGroupDelta and passes bogOpt', () => {
    const homes = read('public/js/features/homes-feature.js');
    const nudge = homes.slice(homes.indexOf('function nudgeSelected('), homes.indexOf('// ---', homes.indexOf('function nudgeSelected(')));
    const groupBranch = nudge.slice(nudge.indexOf('} else if (group.length) {'), nudge.indexOf("} else if (mode === 'decorate' && selected?.kind === 'furniture') {"));
    assert.match(groupBranch, /fitGroupDelta\(decor, group, dir\[0\] \* dist, dir\[1\] \* dist, \{ doorClass: DOOR_CLASS, \.\.\.bogOpt \}\)/);
    assert.doesNotMatch(groupBranch, /\bmoveGroup\(/);
  });

  it('fitGroupDelta clamps an SDB column cleanly to the wall top when < dist px remain (where moveGroup failed all-or-nothing)', () => {
    const state = createHomeDecorState({ storage: { bag_furniture_sdb: 3 } });
    // Place top SDB at y=160 so it snaps to wall top, then step it down by 4 px and stack two below it.
    const top = placeFurniture(state, {}, 'bag_furniture_sdb', { x: 400, y: 160 }).item;
    const wallTopY = top.y;
    const gap = 80;
    const mid = placeFurniture(state, {}, 'bag_furniture_sdb', { x: 400, y: wallTopY + gap }).item;
    const bot = placeFurniture(state, {}, 'bag_furniture_sdb', { x: 400, y: wallTopY + gap * 2 }).item;
    const ids = [top.id, mid.id, bot.id];

    // Move column down 4 px so only 4 px remain above the top SDB.
    assert.equal(moveGroup(state, ids, 0, 4).ok, true);
    assert.equal(top.y, wallTopY + 4);

    // Old moveGroup with Shift-nudge (dist=10) failed all-or-nothing.
    assert.equal(moveGroup(state, ids, 0, -10).ok, false);
    assert.equal(top.y, wallTopY + 4);

    // fitGroupDelta clamps cleanly to dy=-4, preserving exact inter-SDB spacing.
    const res = fitGroupDelta(state, ids, 0, -10);
    assert.equal(res.ok, true);
    assert.equal(res.dy, -4);
    assert.equal(top.y, wallTopY);
    assert.equal(mid.y - top.y, gap);
    assert.equal(bot.y - mid.y, gap);
  });

  it('alignGuide snaps downward-stacked pieces edge-to-edge ([box.t, top, o.b]) and aligns tops ([box.t, top, o.t])', () => {
    const upper = pieceBox({ x: 400, y: 300, slot: 'wall', classTsid: 'bag_furniture_sdb' }, { w: 72, h: 72 });
    // upper: t=228, b=300. Place lower SDB 4 px below upper's bottom (t=304, b=376).
    const lowerGap = pieceBox({ x: 400, y: 376, slot: 'wall', classTsid: 'bag_furniture_sdb' }, { w: 72, h: 72 });
    const gDown = alignGuide(lowerGap, [upper], { yFree: true });
    assert.equal(gDown.dy, -4, 'snaps upward 4 px to sit flush beneath upper box');
    assert.equal(lowerGap.t + gDown.dy, upper.b, 'zero gap between upper.b and lower.t');
    assert.equal(gDown.lines.find((l) => l.axis === 'y').kind, 'top');
    assert.equal(gDown.lines.find((l) => l.axis === 'y').at, upper.b);

    // Slightly overlapping downward SDB (t=296, b=368) snaps down 4 px to sit flush.
    const lowerOverlap = pieceBox({ x: 400, y: 368, slot: 'wall', classTsid: 'bag_furniture_sdb' }, { w: 72, h: 72 });
    const gPush = alignGuide(lowerOverlap, [upper], { yFree: true });
    assert.equal(gPush.dy, 4);
    assert.equal(lowerOverlap.t + gPush.dy, upper.b);

    // Different-height wall piece aligning top edges (upper t=228, b=300; taller piece t=231, b=351).
    const taller = pieceBox({ x: 600, y: 351, slot: 'wall', classTsid: 'furniture_painting' }, { w: 80, h: 120 });
    const gTop = alignGuide(taller, [upper], { yFree: true });
    assert.equal(gTop.dy, -3, 'top edges align when heights differ');
    assert.equal(taller.t + gTop.dy, upper.t);
    assert.equal(gTop.lines.find((l) => l.axis === 'y').kind, 'top');

    // Existing upward stacking ([box.b, bottom, o.t]) and same-height bottom align still work.
    const above = pieceBox({ x: 400, y: 225, slot: 'wall', classTsid: 'bag_furniture_sdb' }, { w: 72, h: 72 });
    const gUp = alignGuide(above, [upper], { yFree: true });
    assert.equal(gUp.dy, 3);
    assert.equal(above.b + gUp.dy, upper.t);
    assert.equal(gUp.lines.find((l) => l.axis === 'y').kind, 'bottom');
  });
});

describe('3. Empty renamed/sorted bags drop shared on shared streets online', () => {
  const game = read('public/game.js');

  function makeDropHarness({ sharedFits = false, ownHome = false, dropOn = null } = {}) {
    const start = game.indexOf('function emptyBagDropsShared(');
    const end = game.indexOf('function dropPackBagAt(');
    assert.ok(start > 0 && end > start, 'found emptyBagDropsShared and dropPackBag in game.js');
    const src = game.slice(start, end);
    const calls = { leaves: [], stays: [], dropItem: [], placeBag: [], toasts: [] };
    const layout = {
      bags: {
        bPlain: { cls: 'bag_generic_blue', used: 0, capacity: 10, name: '', sort: '' },
        bNamed: { cls: 'bag_generic_blue', used: 0, capacity: 10, name: 'Spare', sort: '' },
        bSorted: { cls: 'bag_generic_blue', used: 0, capacity: 10, name: '', sort: 'sort_crops', sortNamed: true },
        bFull: { cls: 'bag_generic_blue', used: 1, capacity: 10, name: 'Full', sort: '', slots: [{ kind: 'stack', cls: 'apple', count: 2 }] },
      },
    };
    const features = {
      query(hook, ...args) {
        if (hook === 'packLayout') return layout;
        if (hook === 'packBagLeaving') return false;
        if (hook === 'sharedDropFits') return sharedFits ? true : null;
        if (hook === 'packBagLeaves') { calls.leaves.push(args[0]); return true; }
        if (hook === 'packBagStays') { calls.stays.push(args[0]); return true; }
        if (hook === 'packTakeBag') {
          const b = layout.bags[args[0]];
          return { ok: true, contents: b.used ? [{ cls: 'apple', count: 2 }] : [], name: b.name, sort: b.sort, sortNamed: b.sortNamed };
        }
        return null;
      },
    };
    const fn = new Function(
      'features', 'engine', 'state', 'player', 'currentStreetTsid', 'HOME_INTERIOR_TSID',
      'playerActed', 'packDropBlockReason', 'floatsWhereDropped', 'canFloatDropHere', 'hasSteward',
      'skillState', 'NUDGERY_FLOAT_TEXT', 'countFloatedStacks', 'groundStacks', 'NUDGERY_FLOAT_MAX_PER_ROOM',
      'closePackPopover', 'PACK_COPY', 'noteBagAction', 'BAG_NOT_FOUND', 'dropPackItem', 'toast',
      'packDropPoint', 'ownHomeRoom', 'placeDroppedBag', 'droppedItemState', 'droppedStacksTsid',
      'savePlayerState', 'saveDroppedItems', 'refreshDroppedWorldItems', 'itemName', 'ownBagLabel',
      'bagLineLabel', 'privateDropNote', 'pushActivity', 'floatText', 'playSound', 'updateHud',
      'keptWhy', 'packSelected', 'packSelectedCopy', 'packSelectedStack', 'packSelectedBag', 'tradeRefusal',
      `${src}\nreturn { dropPackBag, emptyBagDropsShared };`
    )(
      features, {}, { started: true }, { x: 200, y: 400 }, 'GA5A', 'HOME_INT',
      () => {}, () => '', () => false, () => true, () => true,
      { learned: [] }, { needsHome: '', needsSkill: '', capReached: '', bounds: '' }, () => 0, () => [], 10,
      () => {}, { bagLeaving: '' }, () => {}, 'not found',
      (cls, n, opts) => { calls.dropItem.push({ cls, n, opts }); return true; },
      (t) => calls.toasts.push(t),
      () => ({ x: 200, y: 400, on: dropOn }), () => ownHome,
      (_s, _t, cls, contents, pt, opts) => { calls.placeBag.push({ cls, contents, pt, opts }); return { stack: { x: pt.x, y: pt.y } }; },
      {}, () => 'GA5A',
      () => {}, () => {}, () => {}, () => 'Blue Bag', () => 'Blue Bag',
      () => 'Blue Bag', () => ' Only you can see it here.', () => {}, () => {}, () => {}, () => {},
      () => '', null, null, null, null, () => ''
    );
    return { ...fn, calls };
  }

  it('drops empty renamed and empty sorted bags via shared dropPackItem online on a shared street', () => {
    const h = makeDropHarness({ sharedFits: true, ownHome: false });
    h.dropPackBag('bag_generic_blue', 'bNamed');
    h.dropPackBag('bag_generic_blue', 'bSorted');
    assert.deepEqual(h.calls.leaves, ['bNamed', 'bSorted']);
    assert.deepEqual(h.calls.dropItem.map((c) => c.opts.bag), ['bNamed', 'bSorted']);
    assert.equal(h.calls.placeBag.length, 0, 'never silently dropped privately');
    assert.equal(h.calls.toasts.length, 0, 'no "Only you can see it here" private drop toast');
  });

  it('keeps non-empty bags private (with contents) and keeps empty named/sorted bags private in solo or on own furniture', () => {
    // Non-empty bag online still goes via placeDroppedBag.
    const online = makeDropHarness({ sharedFits: true, ownHome: false });
    online.dropPackBag('bag_generic_blue', 'bFull');
    assert.equal(online.calls.dropItem.length, 0);
    assert.equal(online.calls.placeBag.length, 1);

    // Solo / offline: empty named/sorted bag still keeps its name/sort on the ground.
    const solo = makeDropHarness({ sharedFits: false, ownHome: false });
    solo.dropPackBag('bag_generic_blue', 'bNamed');
    solo.dropPackBag('bag_generic_blue', 'bSorted');
    assert.equal(solo.calls.dropItem.length, 0);
    assert.equal(solo.calls.placeBag.length, 2);
    assert.equal(solo.calls.placeBag[0].opts.name, 'Spare');
    assert.equal(solo.calls.placeBag[1].opts.sort, 'sort_crops');

    // Online on own home furniture: empty named/sorted bag stays on furniture with its name/sort.
    const desk = makeDropHarness({ sharedFits: true, ownHome: true, dropOn: 7 });
    desk.dropPackBag('bag_generic_blue', 'bNamed');
    assert.equal(desk.calls.dropItem.length, 0);
    assert.equal(desk.calls.placeBag.length, 1);
    assert.equal(desk.calls.placeBag[0].opts.on, 7);
    assert.equal(desk.calls.placeBag[0].opts.name, 'Spare');

    // Online floated in own home: empty named/sorted bag stays private with its name/sort.
    const floated = makeDropHarness({ sharedFits: true, ownHome: true, dropOn: null });
    floated.dropPackBag('bag_generic_blue', 'bNamed', { float: true });
    assert.equal(floated.calls.dropItem.length, 0);
    assert.equal(floated.calls.placeBag.length, 1);
    assert.equal(floated.calls.placeBag[0].opts.float, true);
  });

  it('bagGone removes the dropped empty named/sorted bag row and its leftover custom name/sort cleanly', () => {
    const inv = { bag_generic_blue: 2, apple: 3 };
    const prefs = {
      bags: [
        { key: 'b1', cls: 'bag_generic_blue', name: 'Apples' },
        { key: 'b2', cls: 'bag_generic_blue', name: 'OldName', sort: 'sort_crops', sortNamed: true },
      ],
      place: { pack: ['@b1', '@b2'], b1: ['apple'], b2: [] },
      n: { pack: [0, 0], b1: [3], b2: [] },
    };
    const next = bagGone(prefs, 'b2');
    const after = layoutPack({ bag_generic_blue: 1, apple: 3 }, next);
    assert.deepEqual(Object.keys(after.bags), ['b1']);
    assert.equal(after.bags.b1.name, 'Apples');
    assert.equal(after.bags.b1.used, 1);
    assert.equal(next.bags.some((b) => b.key === 'b2' || b.name === 'OldName' || b.sort === 'sort_crops'), false);
  });
});
