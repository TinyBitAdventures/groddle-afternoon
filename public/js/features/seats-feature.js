/**
 * Sit, lie down and nap on home furniture (ours: Glitch had no sit or lie pose; players asked many
 * times, ideas I353 and I241; Austin 2026-12-09). Chairs, stools and benches: Sit. Sofas and
 * loveseats: Sit, Lie down. Beds: Lie down, Nap. Armchairs: Sit (a doze comes on when you stay).
 * Owner and visitors alike, in a house, a Tower floor, an apartment or a treehouse; and in a group
 * hall's Hall Room (lane hallseats, Austin 2026-12-11), members and open-house visitors alike, from the
 * room's pieces as features/group-hall-social-feature.js draws them (hallRoomShown), Decorate's rights
 * untouched: no seat while the Decorate window is open there.
 *
 * Each seat piece in the room gets an invisible hit box (as home-storage-feature's cabinets do) with
 * the verbs (js/sit-lie.js seatVerbs) and, while you sit on it, Get up. A verb puts your Glitch in
 * the pose at the piece's seat line (js/sit-lie.js seatFor, engine.seatPlayer); game.js holds it
 * there until a jump, a walk, a click elsewhere, travel or the piece itself moving (this feature
 * stands you up when it sees the piece is not as it was).
 *
 * The subway car's benches (ours, idea I426, Austin 2026-12-11, report #1186): each bench in the
 * car (js/subway.js carBenches) is a seat piece of class 'subway_bench' (js/sit-lie.js): Sit and Lie
 * down, several riders side by side as on a sofa. The train runs between stops with no travel, so a
 * sitter stays seated through the ride and the stop's prompt; its yes stands them up and gets them
 * off (features/subway-feature.js disembark). Online the seat message's f is the bench ("s:<id>"),
 * the same for every rider of the train (TRAIN_<id>, one street).
 *
 * Sit while sitting turns round (ours, Austin 2026-12-11, lane sitflip): on any seat piece, the Sit
 * row stays open while you sit there, its tip "Face the other way"; choosing it (or /sit, on a piece
 * or the ground) faces your Glitch the other way on the same spot with no getting up
 * (engine.turnSeated, js/sit-lie.js turnedSeat). Online the seat message's side and the moves' dir
 * carry the turn to the street (seats.go relays a new side). Lie down and Nap are as they were.
 *
 * Sitting on the ground (ours, Austin 2026-12-10): /sit with no free seat in reach sits you down
 * where you stand, on any floor line (streets, homes, halls), pose 'sit_ground' (js/sit-lie.js
 * groundSeat, groundSitBlock). Get up the same way: jump or walk.
 *
 * Chat commands (ours, Austin 2026-12-10; features/slash-commands-feature.js asks seatCommand):
 * /sit, /lie, /nap on the nearest free seat piece in reach that offers it (a click's reach,
 * engine.verbInReach), /sit on the ground when there is none, /stand gets up (js/sit-lie.js
 * seatCommand).
 *
 * Online: one `seat` message when you sit, lie or nap, and one when you get up
 * (groddle-afternoon-server seats.go): { f: the piece, pose, side }. The street sees your pose from
 * your moves' anim word too, so a player arriving later sees you seated.
 *
 * The nap (Austin's pick: "a little mood back"): +1 mood every 10 s napping on a bed, at most 30 a
 * game day (js/sit-lie.js napStep).
 *
 * A rest's energy (ours, Austin approved 2026-12-10; js/sit-lie.js restEnergyStep): napping on a bed
 * in your own home gives +1% of max energy every 2 minutes, lying on a sofa or a bed half that, at
 * most 20% a game day, only while the tab is visible; a small "+N energy" floats up, and one line
 * says when the day's is used up. Not on another player's bed. The periodic energy loss waits
 * meanwhile (features/energy-decay-feature.js 'resting').
 *
 * QA: ?autostart=1&fresh=1&posedemo=sit_ground sits your Glitch on the ground wherever it lands
 * (a street, a home), as /sit does with no seat in reach (&posefacing=left: facing left first).
 * ?autostart=1&fresh=1&resetgame=1&questoffer=off&homedemo=interior&posedemo=<pose>
 * (sit_chair, sit_sofa, sit_armchair, lie_bed, lie_sofa, nap_bed; `room` just furnishes): a room
 * with a chair, an armchair, a sofa and a bed, and your Glitch in that pose; &posecrowd=N adds N
 * more Glitches in the pose (&posecrowdpose=stand: standing) to time frames by. Canvas: playerSeat
 * (pose:piece), playerStoodBy (how you got up), seatTargets (the seat pieces with verbs),
 * napMood (today's nap mood), seatsSent (the seat messages sent). window.groddleSeats (QA).
 */
import { exposeQA } from '../qa-gate.js?v=f4e2cd82';
import { furnitureDef, furnitureDrawsInFront, furnitureSize, placeFurniture, placedItem, pickUpFurniture, setHomeTexture } from '../home-decor.js?v=a4df433b';
import { pieceLabel } from '../furniture-upgrades.js?v=a54721fb';
import { possessive, readVisitScene } from '../neighbours-mp.js?v=e589b21f';
import { energyMax, gainMetabolic } from '../metabolics.js?v=48f784bf';
import { getGameDayKey } from '../game-day.js?v=1d62b128';
import { GROUND_POSE, REST_ENERGY_TEXT, SIT_LIE_TEXT, groundSeat, groundSitBlock, hasSeat, napStep, normalizeNapState, poseFor, restEnergyStep, seatCommand, seatFor, seatMoved, seatTaken, seatVerbs, sittingPose } from '../sit-lie.js?v=c581a1c4';
import { ANIM_FPS, animForState, poseSheetFor } from '../avatar-anims.js?v=aee748e3';
import { homesFeature } from './homes-feature.js?v=5b05404f';
import { STAT_PAINTS } from '../stat-icons.js?v=bda12122';
import { CAR_BOUNDS, CAR_FLOOR, SUBWAY_LINE, carBenches, isCarTsid } from '../subway.js?v=132d381e';

export const SEATS_ID = 'seats';
const CLASS_SEAT = 'home_seat';
const STAND_VERB = Object.freeze({ id: 'seat_stand', label: 'Get up', tooltip: SIT_LIE_TEXT.standTip });

let drawn = new Map();
let drawnKey = '';
let visit = null;
/** The Hall Room you are in (lane hallseats): { tsid, job, name, pieces, decorating } from hallRoomShown. */
let hall = null;
/** The piece you sit on as it was when you sat: { key, row, x0 }. */
let sitting = null;
let nap = normalizeNapState(null);
let tipShown = false;
let sentStreet = '';
let sentKey = '';
let sentCount = 0;
let wired = null;
let demoDone = false;
/** Other players' seats here (the server's seated / seats): id -> { f, pose, side }. */
const remoteSeats = new Map();

const mp = (engine) => engine?.mode === 'multiplayer';

/** Where the seats are: 'own' (your room, not decorating), 'visit' (someone's room), 'subway' (a train car), 'hall' (a Hall Room) or ''. */
function where(engine) {
  if (isCarTsid(engine?.streetTsid)) return 'subway';
  if (hall && hall.tsid === engine.streetTsid) return 'hall';
  const vs = visit ? readVisitScene(engine.streetTsid) : null;
  if (visit && vs && vs.owner === visit.owner && vs.room === visit.room && Number(vs.floor || 0) === Number(visit.floor || 0)) return 'visit';
  if (!engine.homeContext?.()?.inHome) return '';
  const st = homesFeature._state?.();
  if (st?.scene?.room !== 'interior' || st.scene.construction) return '';
  return 'own';
}

/** #1186: the bench's hit box reaches this far over its seat line (the bench's back, subway_interior_1). */
const BENCH_BACK = 120;
export const SUBWAY_BENCH = 'subway_bench';

/**
 * The car's benches as seat rows, in the street's screen space (the car's bounds' corner at 0, 0, as
 * the player and the car's sprites stand): { key 's:<id>', row: { classTsid, id, x, y (floor), lines } }.
 */
export function subwayBenchSeats() {
  const sx = (x) => x - CAR_BOUNDS.l;
  const sy = (y) => y - CAR_BOUNDS.t;
  return carBenches().map((b) => ({
    key: `s:${b.id}`,
    row: { classTsid: SUBWAY_BENCH, id: b.id, x: Math.round((sx(b.x1) + sx(b.x2)) / 2), y: sy(CAR_FLOOR), w: b.x2 - b.x1, lines: [[sx(b.x1), sy(b.y1), sx(b.x2), sy(b.y2)]] },
    x0: 0,
    owner: false,
  }));
}

function ownState() {
  const st = homesFeature._state?.();
  return { decor: st?.decor, roomX: st?.scene?.background?.houseX || 0, mode: st?.mode || null };
}

/** The seat pieces drawn here: { key, row, x0, owner }. */
function seatsHere(engine) {
  const w = where(engine);
  if (w === 'own') {
    const s = ownState();
    if (s.mode) return [];
    return (s.decor?.placed || []).filter((p) => hasSeat(p)).map((row) => ({ key: `h:${row.id}`, row, x0: s.roomX, owner: true }));
  }
  if (w === 'subway') return subwayBenchSeats();
  if (w === 'visit') {
    return (visit.pieces || []).map((p) => p?.item).filter((p) => hasSeat(p))
      .map((row) => ({ key: `v:${visit.owner}:${row.id}`, row, x0: visit.roomX, owner: false }));
  }
  if (w === 'hall') {
    if (hall.decorating?.()) return [];
    return (hall.pieces || []).filter((p) => hasSeat(p?.item))
      .map((p) => ({ key: `g:${hall.job}:${p.item.id}`, row: p.item, x0: 0, owner: false, hall: true, view: p.box }));
  }
  return [];
}

function clearDrawn(engine) {
  for (const e of drawn.values()) {
    if (e.target) engine.unregister?.(e.target);
    else if (e.box && !e.box.destroyed) e.box.destroy({ children: true });
  }
  drawn = new Map();
}

function draw(engine) {
  clearDrawn(engine);
  const { PIXI } = engine;
  if (!PIXI || !engine.entityLayer) return;
  for (const e of seatsHere(engine)) {
    const bench = e.row.classTsid === SUBWAY_BENCH;
    const def = bench ? { label: 'Bench', art: null } : furnitureDef(e.row.classTsid);
    if (!def) continue;
    // A bench: from the floor up over its back (the car's wall art has it; no piece of its own).
    const { w: bw, h } = bench ? { w: e.row.w, h: Number(e.row.y) - e.row.lines[0][1] + BENCH_BACK } : furnitureSize(e.row.classTsid, e.row.upgradeId);
    const x = e.x0 + Number(e.row.x);
    const y = Number(e.row.y);
    const box = new PIXI.Container();
    box.x = Math.round(x);
    box.y = Math.round(y);
    box.zIndex = 12;
    const g = new PIXI.Graphics();
    g.rect(-bw / 2, -h, bw, h).fill({ color: 0xffffff, alpha: 0.001 });
    box.addChild(g);
    box._worldHitW = bw;
    box._worldHitH = h;
    // The rim traces the piece's own art in your room (homes-feature furnitureView).
    if (e.owner) {
      box.rimArt = () => {
        const views = homesFeature._state?.()?.scene?.furnitureViews;
        return (views?.get(e.row.id) || views?.get(Number(e.row.id)))?.art || null;
      };
    } else if (e.hall) box.rimArt = () => (e.view && !e.view.destroyed ? e.view.art || null : null);
    engine.entityLayer.addChild(box);
    const label = pieceLabel(e.row, def.label) || def.label;
    const target = engine.register({
      featureId: SEATS_ID,
      classId: CLASS_SEAT,
      label,
      subtitle: bench ? SUBWAY_LINE.car.label : e.owner ? 'Yours' : possessive((e.hall ? hall?.name : visit?.name) || 'Someone'),
      sprite: box,
      chooserIcon: def.art?.path || '',
      state: { key: e.key, itemClass: e.row.classTsid },
    });
    drawn.set(e.key, { ...e, box, target });
  }
  engine.setData?.('seatTargets', [...drawn.values()].map((e) => `${e.key}:${e.row.classTsid}`).join(','));
}

function sceneKey(engine) {
  const w = where(engine);
  if (!w) return '';
  const rows = seatsHere(engine).map((e) => `${e.key}:${e.row.classTsid}:${e.x0 + Number(e.row.x)}:${e.row.y}:${e.row.upgradeId || ''}:${e.row.facingRight !== false}`);
  if (w === 'subway') return `subway:${engine.streetTsid}|${rows.join(',')}`;
  const scene = w === 'own' ? homesFeature._state?.()?.scene : null;
  if (scene && !scene.__seatId) scene.__seatId = Math.random().toString(36).slice(2);
  return `${w}:${engine.streetTsid}:${scene?.__seatId || (w === 'hall' ? hall.shownAt : visit?.owner) || ''}|${rows.join(',')}`;
}

function redraw(engine, force = false) {
  const key = sceneKey(engine);
  if (!force && key === drawnKey) return;
  drawnKey = key;
  draw(engine);
}

// ~~ Verbs ~~

function seatOf(target) {
  return drawn.get(String(target?.state?.key || '')) || null;
}

/** The player's current facing as seatFor takes it (-1 left, 1 right, undefined when unset). */
function playerFacing(player) {
  if (player?.facing === 'left' || player?.facing === -1) return -1;
  if (player?.facing === 'right' || player?.facing === 1) return 1;
  return undefined;
}

function verbsFor(target, engine) {
  const e = seatOf(target);
  if (!e) return [];
  const mine = engine.playerSeat?.();
  const facing = playerFacing(engine.player);
  const rows = seatVerbs(e.row.classTsid).map((v, i) => {
    const at = seatFor(e.row, v.id, { x0: e.x0, fromX: engine.player?.x ?? 0, fromY: engine.player?.y ?? 0, facing });
    const here = mine && mine.id === e.key && mine.pose === at?.pose;
    // Lane sitflip: sitting here, Sit stays open and turns you round.
    const turn = here && sittingPose(mine.pose);
    return {
      id: v.id,
      label: v.label,
      tooltip: turn ? SIT_LIE_TEXT.turnTip : v.tooltip,
      enabled: Boolean(at) && (!here || turn),
      reason: at ? '' : SIT_LIE_TEXT.tooShort,
      primary: i === 0,
      durationMs: 0,
      energy: 0,
    };
  });
  if (mine && mine.id === e.key) rows.unshift({ ...STAND_VERB, enabled: true, reason: '', primary: true, durationMs: 0, energy: 0 });
  return rows;
}

function runVerb(target, verbId, engine) {
  const e = seatOf(target);
  if (!e) return false;
  if (verbId === STAND_VERB.id) {
    engine.standPlayer?.('walk');
    return true;
  }
  const p = engine.player;
  if (!p) return true;
  const mine = engine.playerSeat?.();
  // Lane sitflip: Sit on the piece you sit on turns you round there, no getting up.
  if (mine && mine.id === e.key && sittingPose(mine.pose) && poseFor(e.row.classTsid, verbId) === mine.pose) {
    turnSeated(engine);
    return true;
  }
  // Changing pose on the same piece starts from where you got on.
  const from = mine && mine.id === e.key ? { x: mine.standX, y: mine.standY } : { x: p.x, y: p.y };
  if (mine) engine.standPlayer?.('stand');
  const at = seatFor(e.row, verbId, { x0: e.x0, fromX: from.x, fromY: from.y, facing: playerFacing(p) });
  if (!at) {
    engine.toast?.(SIT_LIE_TEXT.tooShort, 2400);
    return true;
  }
  sitting = { key: e.key, row: { ...e.row }, x0: e.x0, owner: e.owner };
  if (!engine.seatPlayer?.({ ...at, id: e.key })) {
    sitting = null;
    return true;
  }
  liftOverFront(engine, e.row);
  if (!tipShown) {
    tipShown = true;
    engine.toast?.(SIT_LIE_TEXT.standTip, 2600);
  }
  return true;
}

/**
 * Lane hallseats: a piece on the front plat draws over the avatars (home-decor.js furnitureDrawsInFront,
 * homes-feature's front holder, zIndex 90), so you sat behind a front bench or sofa, not on it. While
 * you sit on one your Glitch draws just over it; back to its own depth when you get up.
 */
const OVER_FRONT_Z = 91;
let liftedFrom = null;
function liftOverFront(engine, row) {
  const p = engine.player;
  if (!p || !furnitureDrawsInFront(row)) return;
  if (liftedFrom == null) liftedFrom = p.zIndex;
  p.zIndex = OVER_FRONT_Z;
}
function dropFromFront(engine) {
  if (liftedFrom == null) return;
  if (engine?.player && !engine.player.destroyed && engine.player.zIndex === OVER_FRONT_Z) engine.player.zIndex = liftedFrom;
  liftedFrom = null;
}

/** The piece you sit on, as it stands now (null: gone from here). */
function sittingRowNow(engine) {
  if (!sitting) return null;
  const e = seatsHere(engine).find((s) => s.key === sitting.key);
  return e ? { ...e.row, __x0: e.x0 } : null;
}

// ~~ A rest's energy ~~

/** The float's colour: energy's own (js/stat-icons.js), as other energy gains float. */
const ENERGY_FLOAT = parseInt(String(STAT_PAINTS.energy?.float || '#7dcea0').slice(1), 16);

/** True while you lie or nap on a piece in your own home (house, Tower floor, apartment, treehouse). */
function restingAtHome(engine, s) {
  return Boolean(s && sitting && sitting.key === s.id && sitting.owner === true && where(engine) === 'own');
}

/** One step of the rest's energy (js/sit-lie.js restEnergyStep): the gain floats up, the day's end said once. */
function restEnergy(engine, s, dtMs, now) {
  const pc = engine.pc;
  if (!pc) return;
  const top = energyMax(pc);
  const visible = typeof document === 'undefined' || document.visibilityState !== 'hidden';
  const step = restEnergyStep(nap, {
    day: getGameDayKey(now), dtMs, pose: s?.pose || '', own: restingAtHome(engine, s), visible,
    energyMax: top, room: top - Math.max(0, Number(pc.energy) || 0),
  });
  nap = step.state;
  if (!step.energy) return;
  const got = gainMetabolic(pc, 'energy', step.energy, { quiet: true });
  // Refused (dead, Super Pooped): nothing counts toward the day.
  if (got < step.energy) nap.energy = Math.max(0, nap.energy - (step.energy - got));
  if (got > 0) {
    const p = engine.player;
    if (p) engine.floatText?.(p.x, p.y - 90, `+${got} energy`, ENERGY_FLOAT);
    engine.updateHud?.();
    engine.save?.();
  }
  engine.setData?.('napEnergy', String(nap.energy));
  if (step.capped && got > 0) engine.toast?.(REST_ENERGY_TEXT.rested, 3200);
}

// ~~ Chat commands and the ground ~~

/** Other players' poses on a piece here (remoteSeats). */
function posesOn(key) {
  return [...remoteSeats.values()].filter((r) => r.f === key).map((r) => r.pose);
}

/** The seat pieces here as js/sit-lie.js seatCommand reads them. */
function commandSeats(engine) {
  const p = engine.player;
  const facing = playerFacing(p);
  return [...drawn.values()].map((e) => {
    const box = e.box;
    const half = (box?._worldHitW || 0) / 2;
    const cx = Math.max(box.x - half, Math.min(box.x + half, p?.x ?? 0));
    const dist = Math.hypot(cx - (p?.x ?? 0), Math.max(0, box.y - (box._worldHitH || 0) - (p?.y ?? 0), (p?.y ?? 0) - box.y));
    const others = posesOn(e.key);
    const fits = (verbId) => Boolean(seatFor(e.row, verbId, { x0: e.x0, fromX: p?.x ?? 0, fromY: p?.y ?? 0, facing }));
    const verbs = seatVerbs(e.row.classTsid);
    return {
      key: e.key,
      classTsid: e.row.classTsid,
      dist,
      inReach: verbs.some((v) => engine.verbInReach?.(e.target, v.id) !== false),
      fits: Object.fromEntries(verbs.map((v) => [v.verb, fits(v.id)])),
      taken: Object.fromEntries(['sit', 'lie', 'nap'].map((verb) => [verb, seatTaken(e.row.classTsid, verb, others)])),
    };
  });
}

/** Lane sitflip: turn round where you sit (engine.turnSeated); canvas seatTurns counts them (QA). */
let turns = 0;
function turnSeated(engine) {
  if (engine.turnSeated?.() !== true) return false;
  turns += 1;
  engine.setData?.('seatTurns', String(turns));
  return true;
}

/** Sit on the ground where you stand (or, seated on a piece, where you got on). */
function sitOnGround(engine) {
  const p = engine.player;
  if (!p) return false;
  const mine = engine.playerSeat?.();
  const from = mine ? { x: mine.standX, y: mine.standY } : { x: p.x, y: p.y };
  const facing = playerFacing(p) ?? 1;
  if (mine) engine.standPlayer?.('walk');
  sitting = null;
  if (!engine.seatPlayer?.(groundSeat({ x: from.x, y: from.y, facing }))) return false;
  if (!tipShown) {
    tipShown = true;
    engine.toast?.(SIT_LIE_TEXT.standTip, 2600);
  }
  return true;
}

/**
 * /sit, /lie, /nap or /stand (features/slash-commands-feature.js): { ok, how, line } (line: what
 * to say when it can't; how: 'seat:<key>', 'ground', 'stand' or 'refused').
 */
function runSeatCommand(verb, engine) {
  if (!engine.player) return { ok: false, how: 'refused', line: '' };
  redraw(engine);
  const plan = seatCommand(verb, { seated: engine.playerSeat?.() || null, body: engine.seatBody?.() || {}, seats: commandSeats(engine) });
  if (!plan) return null;
  let out;
  if (plan.say) out = { ok: false, how: 'refused', line: plan.say };
  else if (plan.stand) out = { ok: engine.standPlayer?.('walk') === true, how: 'stand', line: '' };
  else if (plan.turn) out = { ok: turnSeated(engine), how: 'turn', line: '' };
  else if (plan.ground) out = { ok: sitOnGround(engine), how: 'ground', line: '' };
  else {
    const e = drawn.get(plan.seat);
    runVerb(e?.target, plan.verbId, engine);
    const s = engine.playerSeat?.();
    out = { ok: Boolean(s && s.id === plan.seat), how: `seat:${plan.seat}`, line: '' };
  }
  engine.setData?.('seatCommand', `${verb}:${out.ok ? out.how : 'refused'}`);
  return out;
}

// ~~ Online ~~

function client(engine) {
  return mp(engine) ? engine.query?.('realtimeClient') || null : null;
}

/** One seat message per change (seats.go), and again on each street joined while seated. */
function sendSeat(engine) {
  const c = client(engine);
  if (!c || !c.street) return;
  const s = engine.playerSeat?.();
  const key = s ? `${s.id}|${s.pose}|${s.side}` : '';
  if (key === sentKey && c.street === sentStreet) return;
  // Nothing to say about standing on a street you never sat on.
  if (!s && c.street !== sentStreet) {
    sentStreet = c.street;
    sentKey = '';
    return;
  }
  if (!c.send('seat', s ? { f: s.id, pose: s.pose, side: s.side } : { pose: '' })) return;
  sentStreet = c.street;
  sentKey = key;
  sentCount += 1;
  engine.setData?.('seatsSent', String(sentCount));
}

function wire(engine) {
  const c = client(engine);
  if (!c || wired === c) return;
  wired = c;
  remoteSeats.clear();
  c.on('msg:seated', (msg) => {
    const id = Number(msg?.id) || 0;
    if (!id) return;
    if (msg.seat && typeof msg.seat === 'object') remoteSeats.set(id, { f: String(msg.seat.f || ''), pose: String(msg.seat.pose || ''), side: msg.seat.side < 0 ? -1 : 1 });
    else remoteSeats.delete(id);
    publishRemote(engine);
  });
  c.on('msg:seats', (msg) => {
    remoteSeats.clear();
    for (const r of Array.isArray(msg?.seats) ? msg.seats : []) {
      const id = Number(r?.id) || 0;
      if (id) remoteSeats.set(id, { f: String(r.f || ''), pose: String(r.pose || ''), side: r.side < 0 ? -1 : 1 });
    }
    publishRemote(engine);
  });
  c.on('left', ({ id }) => {
    if (remoteSeats.delete(Number(id))) publishRemote(engine);
  });
  c.on('roster', () => {
    // A street joined: the seats there come in a seats message (none: nobody sits).
    if (c.street !== sentStreet) remoteSeats.clear();
    sendSeat(engine);
  });
}

function publishRemote(engine) {
  engine.setData?.('remoteSeats', [...remoteSeats].map(([id, s]) => `${id}:${s.pose}:${s.f}`).join(','));
}

// ~~ QA: a room to sit in ~~

const DEMO_POSES = Object.freeze({
  sit_chair: ['furniture_chair', 'seat_sit'],
  sit_armchair: ['furniture_armchair', 'seat_sit'],
  sit_sofa: ['furniture_sofa', 'seat_sit'],
  lie_sofa: ['furniture_sofa', 'seat_lie'],
  lie_bed: ['furniture_bed', 'seat_lie'],
  nap_bed: ['furniture_bed', 'seat_nap'],
});

/** QA &posedemo=sit_ground: down on the ground wherever your Glitch lands, once it stands still. */
let groundDemoAt = 0;
function groundDemo(engine, now) {
  if (demoDone || !engine.started || !engine.player || !engine.seatBody) return;
  if (groundSitBlock(engine.seatBody())) {
    groundDemoAt = 0;
    return;
  }
  // Stood still a moment (the arrival's fall has landed).
  if (!groundDemoAt) groundDemoAt = now;
  if (now - groundDemoAt < 600) return;
  const face = String(engine.param?.('posefacing') || '');
  if (face === 'left' || face === 'right') engine.player.facing = face;
  demoDone = sitOnGround(engine);
}

function posedemo(engine, now = Date.now()) {
  const want = String(engine.param?.('posedemo') || '');
  if (want === GROUND_POSE) {
    groundDemo(engine, now);
    return;
  }
  if (!want || demoDone || where(engine) !== 'own') return;
  const st = homesFeature._state?.();
  const decor = st?.decor;
  if (!decor || !st.scene) return;
  demoDone = true;
  if (!decor.placed.some((p) => p.classTsid === 'furniture_bed')) {
    for (const row of [...decor.placed]) if (placedItem(decor, row.id)) pickUpFurniture(decor, row.id);
    const add = (cls, x, extra = {}) => {
      decor.storage[cls] = (decor.storage[cls] || 0) + 1;
      return placeFurniture(decor, {}, cls, { x }, extra).item;
    };
    add('furniture_chair', 170, { facingRight: true });
    add('furniture_armchair', 330, { facingRight: true });
    add('furniture_sofa', 560);
    add('furniture_bed', 840);
    setHomeTexture(decor, 'wall', 'creamy_stripes');
    setHomeTexture(decor, 'floor', 'woodpanel');
    engine.save?.();
    homesFeature.refreshFurniture?.(engine);
  }
  const pick = DEMO_POSES[want];
  if (!pick) return;
  setTimeout(() => {
    redraw(engine, true);
    const e = [...drawn.values()].find((d) => d.row.classTsid === pick[0]);
    if (!e) return;
    // Stand by the piece's left end first, as a player walking up from the left would.
    const p = engine.player;
    if (p) p.x = e.x0 + Number(e.row.x) - 40;
    runVerb(e.target, pick[1], engine);
    poseCrowd(engine, want);
  }, 300);
}

/**
 * QA (frame time): &posecrowd=N with &posedemo draws N more default-look Glitches along the room,
 * all in the demo's pose (&posecrowdpose=stand: standing), as other players would be drawn.
 */
function poseCrowd(engine, pose) {
  const n = Math.min(12, Math.max(0, Math.floor(Number(engine.param?.('posecrowd')) || 0)));
  const { PIXI } = engine;
  if (!n || !PIXI || !engine.glitchPack) return;
  const want = String(engine.param?.('posecrowdpose') || pose);
  const pack = engine.glitchPack({ vector: {} });
  const anim = want === 'stand' ? 'idle0' : animForState(want).anim;
  const go = () => {
    const frames = pack.anims?.[anim]?.length ? pack.anims[anim] : [pack.idleFrame];
    const p = engine.player;
    for (let i = 0; i < n; i += 1) {
      const body = new PIXI.AnimatedSprite(frames);
      body.updateAnchor = true;
      body.animationSpeed = ANIM_FPS / 60;
      body.autoUpdate = true;
      body.play();
      body.x = (p?.x ?? 400) - 260 + i * 110;
      body.y = p?.y ?? 600;
      body.zIndex = 20;
      engine.entityLayer.addChild(body);
    }
    engine.setData?.('poseCrowd', `${n}:${want}`);
  };
  const sheet = want === 'stand' ? null : poseSheetFor(want);
  if (sheet && engine.glitchIdleSheet) engine.glitchIdleSheet(pack, sheet).then(go);
  else go();
}

function qa(engine) {
  exposeQA('groddleSeats', {
    seats: () => [...drawn.values()].map((e) => ({ key: e.key, classTsid: e.row.classTsid, x: e.x0 + Number(e.row.x), y: Number(e.row.y), upgradeId: e.row.upgradeId || '' })),
    verbs: (key) => (drawn.get(key) ? verbsFor(drawn.get(key).target, engine).map((v) => `${v.id}${v.enabled ? '' : '-'}`) : null),
    run: (key, verb) => (drawn.get(key) ? runVerb(drawn.get(key).target, verb, engine) : false),
    seat: () => engine.playerSeat?.() || null,
    command: (verb) => runSeatCommand(verb, engine),
    /** Stand `dx` px left of the first piece of a class (as a player walking up would), for the commands. */
    standBy: (classTsid, dx = 40) => {
      const e = [...drawn.values()].find((d) => d.row.classTsid === classTsid);
      if (!e || !engine.player) return false;
      engine.player.x = e.x0 + Number(e.row.x) - dx;
      return true;
    },
    nap: () => ({ ...nap }),
    remote: () => Object.fromEntries(remoteSeats),
  });
}

export const seatsFeature = {
  id: SEATS_ID,

  init(engine) {
    qa(engine);
  },

  onTick(dtMs, now, engine) {
    if (mp(engine)) wire(engine);
    if (visit && !readVisitScene(engine.streetTsid)) visit = null;
    if (hall && hall.tsid !== engine.streetTsid) hall = null;
    redraw(engine);
    posedemo(engine, now);
    const s = engine.playerSeat?.();
    if (s && sitting && s.id === sitting.key) {
      // The piece moved, was flipped, restyled or picked up (or you are no longer by it): up first.
      const nowRow = sittingRowNow(engine);
      if (seatMoved(sitting.row, nowRow) || (nowRow && nowRow.__x0 !== sitting.x0)) {
        sitting = null;
        engine.standPlayer?.('moved');
      }
    } else if (!s) sitting = null;
    if (!sitting) dropFromFront(engine);
    // The nap: a little mood back, only napping on a bed.
    const seatNow = engine.playerSeat?.();
    const napping = Boolean(seatNow && seatNow.pose === 'nap_bed');
    const step = napStep(nap, { day: getGameDayKey(now), dtMs, napping });
    const before = nap.got;
    nap = step.state;
    if (step.mood > 0 && engine.pc) {
      const got = gainMetabolic(engine.pc, 'mood', step.mood);
      if (got > 0) engine.updateHud?.();
      if (before === 0) engine.toast?.(SIT_LIE_TEXT.napMood(step.mood), 2200);
      if (nap.got >= 30) engine.toast?.(SIT_LIE_TEXT.napFull, 2600);
      engine.save?.();
    }
    if (napping || step.mood) engine.setData?.('napMood', String(nap.got));
    restEnergy(engine, seatNow, dtMs, now);
    sendSeat(engine);
  },

  /** game.js: you sat, changed pose or got up. */
  seatChanged(info, engine) {
    if (!info?.active && info?.how) engine.setData?.('napMood', String(nap.got));
    if (!info?.active) dropFromFront(engine);
    sendSeat(engine);
    return null;
  },

  onStreetClear(engine) {
    dropFromFront(engine);
    clearDrawn(engine);
    drawnKey = '';
    sitting = null;
    remoteSeats.clear();
  },

  onStreetEnter() {
    drawnKey = '';
  },

  /** Lane hallseats: group-hall-social-feature drew a Hall Room (again, after a decor change): its pieces. */
  hallRoomShown(info, engine) {
    hall = info && Array.isArray(info.pieces) && engine?.streetTsid
      ? { tsid: engine.streetTsid, job: String(info.job || ''), name: String(info.name || ''), pieces: info.pieces, decorating: typeof info.decorating === 'function' ? info.decorating : null, shownAt: (hall?.shownAt || 0) + 1 }
      : null;
    drawnKey = '';
    return null;
  },

  /** home-street-mp-feature (and neighbours-mp-feature): a visit scene was built; its pieces are the visit's. */
  homeStorageVisit(info, engine) {
    if (engine?.mode !== 'multiplayer' || !info?.spots || info.construction === true) {
      visit = null;
      return null;
    }
    visit = { owner: Number(info.owner), name: String(info.name || ''), room: String(info.room || ''), floor: Number(info.floor || 0), roomX: Number(info.spots?.roomX) || 0, pieces: info.spots?.pieces || [] };
    drawnKey = '';
    return null;
  },

  /**
   * game.js glowHeld (Austin 2026-12-09): while you sit, lie or nap, no seat glows (in reach or
   * under the pointer), the one you are on nor any other; standing, they glow as before.
   */
  seatCommand(verb, engine) {
    return runSeatCommand(verb, engine);
  },

  /** Lane devlook: other players' seats here ([{ id, f, pose, side }]), for features drawn on them (code-mode-feature's laptop). */
  remoteSeatsNow() {
    return [...remoteSeats].map(([id, s]) => ({ id, ...s }));
  },

  glowHeld(target, engine) {
    return target?.classId === CLASS_SEAT && Boolean(engine?.playerSeat?.());
  },

  verbsFor(target, engine) {
    return target?.classId === CLASS_SEAT ? verbsFor(target, engine) : null;
  },

  runVerb(target, verbId, engine) {
    return target?.classId === CLASS_SEAT ? runVerb(target, verbId, engine) : false;
  },

  save() {
    return nap.got || nap.energy || nap.bank ? { nap: { day: nap.day, got: nap.got, energy: nap.energy, bank: Math.round(nap.bank * 1000) / 1000 } } : undefined;
  },

  restore(slice) {
    nap = normalizeNapState(slice?.nap);
    sitting = null;
    tipShown = false;
  },
};
