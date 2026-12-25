/**
 * Report #1186 (phone upright 384x748 and a desktop player; Austin 2026-12-11): riding the subway loop.
 * (1) Each announcement said its words twice: the big overlay and a notice card under it
 *     (pushActivity), the cards outliving the overlay and piling up, off-centre beside the Social
 *     drawer. Glitch drew one overlay (inc_transit.js transit_make_announcement 611-626). Now the
 *     overlay alone, and the Activity log keeps a line without a card (notify.log).
 * (2) "This stop is X. Get off train?" was a centred card. Glitch sent prompts_add with icon_buttons,
 *     10 s and timeout_value 'timeout' (inc_transit.js 378-388), drawn in the prompt stack docked
 *     bottom right (PromptView.as refresh 417-419); only 'train-disembark' got you off
 *     (players/player.js transit_disembark_callback 2707-2715).
 * (3) Sitting (ours, idea I426): the car's benches are seats (js/sit-lie.js subway_bench,
 *     features/seats-feature.js), held through the ride and the prompt.
 * Run: node --test tests/subway-ride-1186.test.js
 */
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CAR_BOUNDS, CAR_FLOOR, CAR_SEAT, CAR_TSID, STATIONS, carBenches, createRide, messageText, announce, nextStation, rideTiming } from '../public/js/subway.js?v=a5efa28d';
import { GET_OFF, subwayFeature } from '../public/js/features/subway-feature.js?v=b23727d9';
import { SEAT_CLASSES, hasSeat, seatFor, seatTaken, seatVerbs } from '../public/js/sit-lie.js?v=0f1706e3';
import { SUBWAY_BENCH, seatsFeature, subwayBenchSeats } from '../public/js/features/seats-feature.js?v=f2a4d9bf';
import { serverPath, skipWithoutServer } from '../tools/repos.mjs';
import { FakeEl, page } from './social-fake-dom.js';

FakeEl.prototype.appendChild ||= function appendChild(k) {
  this.append(k);
  return k;
};

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'public/js/features/subway-feature.js'), 'utf8');
const fnBody = (name) => {
  const at = src.indexOf(`function ${name}(`);
  assert.ok(at >= 0, `${name} not found`);
  return src.slice(at, src.indexOf('\n}\n', at));
};

/** A ride standing at the stop after `from`, its doors open. */
function standingRide(from = STATIONS[0].id) {
  const ride = createRide({ stop: from, direction: 'forwards', now: Date.now() - 60000, timing: rideTiming() });
  const here = nextStation(from, 'forwards');
  Object.assign(ride, { stop: here.id, phase: 'stopped', stops: 1, doorsClosed: false, departAt: Date.now() + 9000, doorsAt: Date.now() + 6000 });
  return { ride, here };
}

/** A fake car engine: the prompt stack's contract, the log, the seat hooks, enter. */
function carEngine() {
  const data = {};
  const engine = {
    started: true,
    mode: 'solo',
    streetTsid: CAR_TSID,
    pc: { currants: 100 },
    inv: [],
    data,
    prompts: [],
    removed: [],
    logged: [],
    cards: [],
    entered: [],
    stood: [],
    seat: null,
    setData: (k, v) => { data[k] = v; },
    save() {},
    updateHud() {},
    playSound() {},
    playSoundLoop: () => ({ stop() {} }),
    pushActivity: (l) => engine.cards.push(l),
    notify: { log: (text, opts) => engine.logged.push({ text, html: opts?.html ?? null }) },
    toast() {},
    param: () => null,
    query: () => null,
    prompt(opts) {
      engine.prompts.push(opts);
      return `prompt-${engine.prompts.length}`;
    },
    removePrompt(uid) {
      engine.removed.push(uid);
      return true;
    },
    playerSeat: () => engine.seat,
    standPlayer(how) {
      if (!engine.seat) return false;
      engine.stood.push(how);
      engine.seat = null;
      return true;
    },
    async enter(tsid) {
      engine.entered.push(tsid);
      engine.streetTsid = tsid;
      return true;
    },
  };
  return engine;
}

let saved;
beforeEach(() => {
  saved = { document: globalThis.document, window: globalThis.window };
  globalThis.document = page().doc;
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
});
afterEach(() => {
  globalThis.document = saved.document;
  globalThis.window = saved.window;
  subwayFeature._test.setRide(null, { pendingBoard: null });
});

describe('#1186 one announcement on screen', () => {
  it('an announcement is one on-screen text (transit_make_announcement: one vp_overlay), not also a notice card', () => {
    assert.doesNotMatch(fnBody('showAnnouncement'), /pushActivity/);
    assert.match(fnBody('showAnnouncement'), /engine\.notify\?\.log\?\.\(/);
  });

  it('a stop\'s announcements land in the log with no card', () => {
    const engine = carEngine();
    const { ride, here } = standingRide();
    ride.doorsAt = Date.now() - 1;
    subwayFeature._test.setRide(ride, { state: { stop: here.id, inCar: true } });
    subwayFeature.onTick(16, Date.now(), engine);
    assert.equal(engine.cards.length, 0, 'no notice card');
    assert.equal(engine.logged.length, 1);
    assert.equal(engine.logged[0].text, messageText(announce.doorsClose(nextStation(here.id, 'forwards'))));
    assert.match(engine.logged[0].html, /<b>/, 'the station in bold in the log');
    assert.equal(engine.data.subwayAnnounce, engine.logged[0].text);
  });

  it('the overlay centres in the view the Social drawer and a side sheet leave, 560 px at most, 15% down', () => {
    const css = src.slice(src.indexOf('.subway-announce {'), src.indexOf('.subway-announce b'));
    assert.match(css, /left: calc\(var\(--inset-l, 0px\) \+ \(100% - var\(--inset-l, 0px\) - var\(--inset-r, 0px\)\) \/ 2\)/);
    assert.match(css, /top: 15%/);
    assert.match(css, /width: min\(560px, /);
  });

  it('the Mid tower hall\'s announcement (the same root, R15) logs without a card too', () => {
    const mid = readFileSync(join(root, 'public/js/features/mid-tower-feature.js'), 'utf8');
    const body = mid.slice(mid.indexOf('function announce(engine, text) {'), mid.indexOf('\n}\n', mid.indexOf('function announce(engine, text) {')));
    assert.doesNotMatch(body, /pushActivity/);
    assert.match(body, /engine\.notify\?\.log\?\.\(text\)/);
  });
});

describe('#1186 "Get off train?" in the corner prompt stack', () => {
  it('goes to the bottom-right prompt stack (prompts_add icon_buttons; PromptView.as refresh 417-419), not a centred card', () => {
    const body = fnBody('getOffPrompt');
    assert.match(body, /engine\.prompt\?\.\(/);
    assert.doesNotMatch(body, /openDialog\(/);
  });

  it('a check and an X, yes / no, 10 s, timeout_value "timeout" (inc_transit.js 378-388)', () => {
    const engine = carEngine();
    const { ride, here } = standingRide();
    subwayFeature._test.setRide(ride, { state: { stop: here.id, inCar: true } });
    subwayFeature._test.getOffPrompt(engine, here);
    assert.equal(engine.prompts.length, 1);
    const p = engine.prompts[0];
    assert.equal(p.text, `This stop is ${here.name} in ${here.hubName}. Get off train?`);
    assert.equal(p.iconButtons, true);
    assert.deepEqual(p.choices, [{ label: 'yes', value: 'train-disembark' }, { label: 'no', value: 'train-stay' }]);
    assert.equal(p.timeoutMs, 10000);
    assert.equal(p.timeoutValue, 'timeout');
    assert.ok(!p.modal, 'not modal: no keyboard focus, walking goes on');
    assert.equal(subwayFeature._state().dialog, 'get-off');
    assert.equal(engine.data.subwayDialog, 'get-off');
  });

  it('no answer in 10 s keeps you riding (transit_disembark_callback acts on train-disembark alone)', () => {
    const engine = carEngine();
    const { ride, here } = standingRide();
    subwayFeature._test.setRide(ride, { state: { stop: here.id, inCar: true } });
    subwayFeature._test.getOffPrompt(engine, here);
    engine.prompts[0].onTimeout(GET_OFF.timeout);
    assert.deepEqual(engine.entered, []);
    assert.ok(subwayFeature._state().ride, 'still riding');
    assert.equal(subwayFeature._state().dialog, '');
    assert.equal(engine.data.subwayGetOff, 'timeout');
  });

  it('no keeps you riding; yes gets you off', async () => {
    const engine = carEngine();
    const { ride, here } = standingRide();
    subwayFeature._test.setRide(ride, { state: { stop: here.id, inCar: true } });
    subwayFeature._test.getOffPrompt(engine, here);
    engine.prompts[0].onChoice(GET_OFF.no);
    assert.deepEqual(engine.entered, []);
    subwayFeature._test.getOffPrompt(engine, here);
    engine.prompts[1].onChoice(GET_OFF.yes);
    await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(engine.entered, [here.streetTsid]);
  });

  it('the prompt stays through the doors and goes when the train leaves (no getting off once departed)', () => {
    const engine = carEngine();
    const { ride, here } = standingRide();
    subwayFeature._test.setRide(ride, { state: { stop: here.id, inCar: true } });
    subwayFeature._test.getOffPrompt(engine, here);
    ride.doorsAt = Date.now() - 1;
    subwayFeature.onTick(16, Date.now(), engine);
    assert.deepEqual(engine.removed, [], 'the doors leave it up');
    ride.departAt = Date.now() - 1;
    subwayFeature.onTick(16, Date.now(), engine);
    assert.deepEqual(engine.removed, ['prompt-1'], 'gone as the train departs');
    assert.equal(subwayFeature._state().getOff, null);
  });

  it('the prompt stack sits above the phone\'s stick and Jump (style.css PHONE6)', () => {
    const css = readFileSync(join(root, 'public/style.css'), 'utf8');
    assert.match(css, /:root\.touch-phone #game-root \.prompt-stack \{ bottom: calc\(var\(--pack-live-height, 72px\) \+ env\(safe-area-inset-bottom, 0px\) \+ 132px/);
  });
});

/* ------------------------------------------------------------------ */
/* Sitting on the benches                                              */
/* ------------------------------------------------------------------ */

class FakeContainer {
  constructor() {
    this.children = [];
    this.x = 0;
    this.y = 0;
    this.destroyed = false;
  }
  addChild(c) {
    this.children.push(c);
    return c;
  }
  destroy() {
    this.destroyed = true;
  }
}
class FakeGraphics extends FakeContainer {
  rect() {
    return this;
  }
  fill() {
    return this;
  }
}

/** The car engine with the seats feature's hooks: a layer, register, seatPlayer. */
function seatEngine({ online = null } = {}) {
  const engine = carEngine();
  const benches = subwayBenchSeats();
  const first = benches[2].row.lines[0];
  Object.assign(engine, {
    PIXI: { Container: FakeContainer, Graphics: FakeGraphics },
    entityLayer: new FakeContainer(),
    targets: [],
    player: { x: Math.round((first[0] + first[2]) / 2), y: CAR_FLOOR - CAR_BOUNDS.t, facing: 'right' },
    register(t) {
      engine.targets.push(t);
      return t;
    },
    unregister(t) {
      engine.targets = engine.targets.filter((o) => o !== t);
    },
    seatPlayer(at) {
      engine.seat = { ...at, active: true };
      seatsFeature.seatChanged(engine.seat, engine);
      return true;
    },
    homeContext: () => ({ inHome: false }),
    verbInReach: () => true,
  });
  if (online) {
    engine.mode = 'multiplayer';
    engine.query = (k) => (k === 'realtimeClient' ? online : null);
  }
  return engine;
}

describe('#1186 (I426) the subway car\'s benches are seats', () => {
  afterEach(() => seatsFeature.onStreetClear(seatEngine()));

  it('a bench offers Sit and Lie down, as a sofa (the furniture path offers Lie down on sofas)', () => {
    assert.deepEqual(SEAT_CLASSES[SUBWAY_BENCH].verbs, { sit: 'sit_sofa', lie: 'lie_sofa' });
    assert.deepEqual(seatVerbs(SUBWAY_BENCH).map((v) => [v.id, v.label]), [['seat_sit', 'Sit'], ['seat_lie', 'Lie down']]);
    assert.equal(SEAT_CLASSES[SUBWAY_BENCH].kind, SEAT_CLASSES.furniture_bench.kind, 'shared as a bench is');
  });

  it('every bench line in the car is a seat, in the car\'s screen space (the player\'s)', () => {
    const seats = subwayBenchSeats();
    assert.equal(seats.length, carBenches().length);
    for (const [i, b] of carBenches().entries()) {
      const s = seats[i];
      assert.equal(s.key, `s:${b.id}`);
      assert.deepEqual(s.row.lines, [[b.x1 - CAR_BOUNDS.l, CAR_SEAT - CAR_BOUNDS.t, b.x2 - CAR_BOUNDS.l, CAR_SEAT - CAR_BOUNDS.t]]);
      assert.ok(hasSeat(s.row));
      assert.match(s.key, /^[A-Za-z0-9:_-]{1,48}$/, 'a key the server takes (seats.go seatFurnitureRe)');
    }
  });

  it('you sit where you stand on the bench\'s seat line, facing as you were, and stand on the floor you came from', () => {
    const row = subwayBenchSeats()[2].row;
    const [x1, y] = row.lines[0];
    const at = seatFor(row, 'seat_sit', { fromX: x1 + 120, fromY: CAR_FLOOR - CAR_BOUNDS.t, facing: -1 });
    assert.equal(at.pose, 'sit_sofa');
    assert.equal(at.x, x1 + 120);
    assert.equal(at.y, y, 'on the seat line');
    assert.equal(at.facing, -1);
    assert.equal(at.standY, CAR_FLOOR - CAR_BOUNDS.t);
    const end = seatFor(row, 'seat_sit', { fromX: x1 - 300, fromY: 0, facing: 1 });
    assert.equal(end.x, x1 + 18, 'kept off the bench\'s end');
    const lie = seatFor(row, 'seat_lie', { fromX: x1 + 120, fromY: 0 });
    assert.equal(lie.pose, 'lie_sofa');
    assert.equal(lie.y, y);
  });

  it('riders sit side by side on one bench, or beside one lying where there is room (the home rule since W18); two lying at most', () => {
    assert.equal(seatTaken(SUBWAY_BENCH, 'sit', ['sit_sofa', 'sit_sofa']), false);
    assert.equal(seatTaken(SUBWAY_BENCH, 'sit', ['lie_sofa']), false);
    assert.equal(seatTaken(SUBWAY_BENCH, 'lie', ['sit_sofa']), false);
    assert.equal(seatTaken(SUBWAY_BENCH, 'lie', ['lie_sofa', 'lie_sofa']), true);
  });

  it('in the car the benches are targets with Sit and Lie down; Sit seats you on the bench', () => {
    const engine = seatEngine();
    seatsFeature.onStreetEnter();
    seatsFeature.onTick(16, Date.now(), engine);
    const benches = engine.targets.filter((t) => t.classId === 'home_seat');
    assert.equal(benches.length, carBenches().length);
    assert.equal(benches[0].label, 'Bench');
    assert.equal(benches[0].subtitle, 'Subway Train');
    const target = benches[2];
    assert.deepEqual(seatsFeature.verbsFor(target, engine).map((v) => `${v.id}:${v.enabled}`), ['seat_sit:true', 'seat_lie:true']);
    // The hit box stands on the floor and reaches over the bench's back.
    assert.equal(target.sprite.y, CAR_FLOOR - CAR_BOUNDS.t);
    assert.ok(target.sprite._worldHitH > CAR_FLOOR - CAR_SEAT + 100);
    assert.equal(seatsFeature.runVerb(target, 'seat_sit', engine), true);
    assert.equal(engine.seat.id, target.state.key);
    assert.equal(engine.seat.pose, 'sit_sofa');
    assert.equal(engine.seat.y, CAR_SEAT - CAR_BOUNDS.t);
    assert.deepEqual(seatsFeature.verbsFor(target, engine).map((v) => v.id), ['seat_stand', 'seat_sit', 'seat_lie'], 'Get up first while seated');
  });

  it('seated, you ride through a stop: no and no answer keep you seated, yes stands you up and gets you off', async () => {
    const engine = seatEngine();
    seatsFeature.onStreetEnter();
    seatsFeature.onTick(16, Date.now(), engine);
    const target = engine.targets.find((t) => t.classId === 'home_seat');
    seatsFeature.runVerb(target, 'seat_sit', engine);
    const { ride, here } = standingRide();
    subwayFeature._test.setRide(ride, { state: { stop: here.id, inCar: true } });
    subwayFeature._test.getOffPrompt(engine, here);
    engine.prompts.at(-1).onChoice(GET_OFF.no);
    subwayFeature._test.getOffPrompt(engine, here);
    engine.prompts.at(-1).onTimeout(GET_OFF.timeout);
    seatsFeature.onTick(16, Date.now(), engine);
    assert.ok(engine.seat, 'still seated');
    assert.deepEqual(engine.stood, []);
    subwayFeature._test.getOffPrompt(engine, here);
    engine.prompts.at(-1).onChoice(GET_OFF.yes);
    await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(engine.stood, ['walk'], 'up first');
    assert.deepEqual(engine.entered, [here.streetTsid]);
  });

  it('online, sitting on a bench sends one seat message the other riders draw (seats.go)', () => {
    const sent = [];
    const handlers = {};
    const client = { state: 'online', street: 'TRAIN_0123456789ABCDEF', send: (t, m) => { sent.push([t, m]); return true; }, on: (ev, fn) => { handlers[ev] = fn; } };
    const engine = seatEngine({ online: client });
    seatsFeature.onStreetEnter();
    seatsFeature.onTick(16, Date.now(), engine);
    const target = engine.targets.find((t) => t.classId === 'home_seat');
    seatsFeature.runVerb(target, 'seat_sit', engine);
    assert.deepEqual(sent.at(-1), ['seat', { f: target.state.key, pose: 'sit_sofa', side: engine.seat.side }]);
    // Another rider on the same bench: shared, so Sit stays open (seatTaken).
    handlers['msg:seated']({ id: 9, seat: { f: target.state.key, pose: 'sit_sofa', side: 1 } });
    assert.equal(engine.data.remoteSeats, `9:sit_sofa:${target.state.key}`);
  });

  it('the server takes a bench seat: it checks only the key\'s shape, on any street (seats.go)', { skip: skipWithoutServer }, () => {
    const go = readFileSync(serverPath('seats.go'), 'utf8');
    assert.match(go, /seatFurnitureRe = regexp\.MustCompile\(`\^\[A-Za-z0-9:_-\]\{1,48\}\$`\)/);
    assert.doesNotMatch(go, /isHome|homeStreet|HomeStreet/, 'no home check');
  });
});

describe('#1186 the QA way onto a train', () => {
  it('&subwaydemo with &subwayautoplay=ride buys a ticket and stops in the moving train', () => {
    assert.match(src, /if \(mode === 'ride' && ride\?\.phase === 'moving'\) return set\('done'\);/);
    assert.ok(existsSync(join(root, 'public/js/features/seats-feature.js')));
  });
});
