/**
 * Sit, lie down and nap on home furniture (ours: Glitch had no sit or lie pose; players asked many
 * times, ideas I353 and I241; Austin 2026-12-09). Chairs, stools and benches: Sit. Sofas and
 * loveseats: Sit, Lie down. Beds: Lie down, Nap, Sit (#1541). Armchairs: Sit (a doze comes on when you stay).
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
 * Street seats (ours, Austin 2026-12-13 in Snowed In: "Is it possible to make this chair and stool
 * sittable?", lane decoseats): a street deco named in js/deco-seats.js DECO_SEATS (the camp chair and
 * stool there, Growing Stuff's stool) is a seat piece wherever it stands, its seat line from its art
 * (decoSeatRow): Sit, Face the other way and Get up as on a stool, one sitter at a time. The chair
 * stands behind the walk line and draws behind the avatars, so a sitter is drawn on it as drawn. A
 * deco in a layer over the avatars (Snowed In's stool, in front of the walk line) would hide its
 * sitter: while anyone sits on it a copy of it draws in the entity layer just under the avatars, the
 * layer's own hidden (syncSeatCopies). Online the seat message's f is the deco (d:<id>, else
 * d:<x>_<y>, where it stands).
 *
 * Sit while sitting turns round (ours, Austin 2026-12-11, lane sitflip): on any seat piece, the Sit
 * row stays open while you sit there, its tip "Face the other way"; choosing it (or /sit, on a piece
 * or the ground) faces your Glitch the other way on the same spot with no getting up
 * (engine.turnSeated, js/sit-lie.js turnedSeat). Online the seat message's side and the moves' dir
 * carry the turn to the street (seats.go relays a new side).
 *
 * Lie down again turns round (ours, Austin 2026-12-18, #1541): lying (or napping) on a piece, its Lie
 * down (Nap) row stays open, its tip "Lie the other way round", and choosing it (or /lie, /nap) lies you
 * the other way round there (js/sit-lie.js turnedLie: on a sofa the head goes to the other end, on a bed
 * the feet point the other way), held in the pose (engine.seatPlayer again, no getting up). Online the
 * seat message's new side and the moves' x and dir carry it, as a sitflip's do.
 *
 * Two on a bed (ours, #1542, Austin's pick B: head to head, both seen): a second player may lie on a bed
 * someone lies on, head to head, each on their own half (js/sit-lie.js bedPair), when the bed is long
 * enough for two; else "no room". Each client places its own Glitch: lying on a bed, it moves to its half
 * when another lies down beside it and back onto the pillow when they get up (syncBedPair).
 *
 * Sitting on the ground (ours, Austin 2026-12-10): /sit with no free seat in reach sits you down
 * where you stand, on any floor line (streets, homes, halls), pose 'sit_ground' (js/sit-lie.js
 * groundSeat, groundSitBlock). Get up the same way: jump or walk.
 *
 * Lying on the ground (ours, I918): /lie with no sofa or bed in reach lies you down where you stand, on
 * any level stretch of floor as long as the figure (js/sit-lie.js groundLie; never on a table or another
 * piece), in the sofa's pose; /lie again turns you round there. It gives no energy and stops no energy
 * loss (features/energy-decay-feature.js): those are a sofa's or a bed's.
 *
 * Chat commands (ours, Austin 2026-12-10; features/slash-commands-feature.js asks seatCommand):
 * /sit, /lie, /nap on the nearest free seat piece in reach that offers it (a click's reach,
 * engine.verbInReach), /sit on the ground when there is none, /stand gets up (js/sit-lie.js
 * seatCommand).
 *
 * /dance (I1332, js/dance.js): held as a sit on the ground is, in the pose 'dance'; /dance again, a
 * walk, a jump, a menu or a verb ends it.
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
 * (a street, a home), as /sit does with no seat in reach (&posefacing=left: facing left first);
 * &posedemo=dance: dancing, as /dance does.
 * ?autostart=1&fresh=1&resetgame=1&questoffer=off&homedemo=interior&posedemo=<pose>
 * (sit_chair, sit_sofa, sit_armchair, lie_bed, lie_sofa, nap_bed, sit_bed; `room` just furnishes): a
 * room with a chair, an armchair, a sofa and a bed, and your Glitch in that pose; &posecrowd=N adds N
 * more Glitches in the pose (&posecrowdpose=stand: standing) to time frames by. &posepair=1 with
 * lie_bed or nap_bed: a second Glitch lies head to head with yours (drawn as another player there
 * would be: your Glitch moves to its half as it would online). Canvas: playerSeat
 * (pose:piece), playerStoodBy (how you got up), seatTargets (the seat pieces with verbs),
 * napMood (today's nap mood), seatsSent (the seat messages sent), seatCopies (street seats drawn
 * under their sitters). window.groddleSeats (QA). Street seats: ?autostart=1&fresh=1&streetdemo=
 * GA9RLGSQ05F3Q69&streetx=2400&streety=527 (Snowed In), then groddleSeats.standBy(
 * 'deco_stool_wooden_ghtest') and groddleSeats.command('sit').
 */
import { exposeQA } from '../qa-gate.js?v=49b01be4';
import { furnitureDef, furnitureDepthFront, furnitureDrawsInFront, furnitureSize, hasDynamicFurnitureDepth, pieceArt, placeFurniture, placedItem, pickUpFurniture, setHomeTexture } from '../home-decor.js?v=9f15b655';
import { pieceLabel } from '../furniture-upgrades.js?v=b26877b1';
import { possessive, readVisitScene } from '../neighbours-mp.js?v=e6fce431';
import { energyMax, gainMetabolic } from '../metabolics.js?v=48f784bf';
import { getGameDayKey } from '../game-day.js?v=fbd5cf0d';
import { roofLean } from '../roof-slide.js?v=120b6918';
import { GROUND_LIE_POSE, GROUND_POSE, REST_ENERGY_TEXT, SEATED_Z, SEAT_VERBS, SIT_LIE_TEXT, groundLie, groundSeat, groundSitBlock, hasSeat, lyingOnGround, lyingPose, napStep, normalizeNapState, pillowFor, poseFor, restEnergyStep, sameSeatPiece, seatCommand, seatFor, seatMoved, seatTaken, seatVerbs, seatedAvatarZ, sittingPose, tablesInFrontOfSeat, turnedGroundLie, turnedLie, verbForPose } from '../sit-lie.js?v=405529ea';
import { DANCE_POSE, DANCE_TEXT, danceSeat } from '../dance.js?v=3984a4c4';
import { ANIM_FPS, animForState, poseSheetFor } from '../avatar-anims.js?v=67a1e88f';
import { homesFeature } from './homes-feature.js?v=cc17fc24';
import { STAT_PAINTS } from '../stat-icons.js?v=bda12122';
import { CAR_BOUNDS, CAR_FLOOR, SUBWAY_LINE, carBenches, isCarTsid } from '../subway.js?v=0e5cd8a5';
import { decoSeatIcon, decoSeatLabel, mapSeat, seatClassIcon, streetDecoSeats } from '../deco-seats.js?v=9343f1e8';
import { rimSolidParts } from '../rim-hard.js?v=71380c5f';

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
/** #1541: the first lie or nap this session says how to turn round. */
let lieTipShown = false;
let sentStreet = '';
let sentKey = '';
let sentCount = 0;
let wired = null;
let demoDone = false;
/** Other players' seats here (the server's seated / seats): id -> { f, pose, side }. */
const remoteSeats = new Map();

const mp = (engine) => engine?.mode === 'multiplayer';

/**
 * Where the seats are: 'own' (your room, not decorating), 'visit' (someone's room), 'subway' (a train
 * car), 'hall' (a Hall Room), 'street' (a street with seat decos: js/deco-seats.js) or ''.
 */
function where(engine) {
  if (isCarTsid(engine?.streetTsid)) return 'subway';
  if (hall && hall.tsid === engine.streetTsid) return 'hall';
  const vs = visit ? readVisitScene(engine.streetTsid) : null;
  if (visit && vs && vs.owner === visit.owner && vs.room === visit.room && Number(vs.floor || 0) === Number(visit.floor || 0)) return 'visit';
  if (!engine.homeContext?.()?.inHome) return streetSeats(engine).length ? 'street' : '';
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
    y0: 0,
    owner: false,
  }));
}

/** Lane decoseats: the street's seat decos (js/deco-seats.js streetDecoSeats), read once per street. */
let streetSeatsOf = { street: null, seats: [] };
function streetSeats(engine) {
  const street = engine?.street || null;
  if (!street || street.tsid !== engine.streetTsid) return [];
  if (streetSeatsOf.street !== street) streetSeatsOf = { street, seats: streetDecoSeats(street) };
  return streetSeatsOf.seats;
}

function ownState() {
  const st = homesFeature._state?.();
  return { decor: st?.decor, roomX: st?.scene?.background?.houseX || 0, roomY: st?.scene?.background?.houseY || 0, mode: st?.mode || null };
}

/** The seat pieces drawn here: { key, row, x0, y0, owner }. */
function seatsHere(engine) {
  const w = where(engine);
  if (w === 'own') {
    const s = ownState();
    if (s.mode) return [];
    return (s.decor?.placed || []).filter((p) => hasSeat(p)).map((row) => ({ key: `h:${row.id}`, row, x0: s.roomX, y0: s.roomY, owner: true }));
  }
  if (w === 'subway') return subwayBenchSeats();
  if (w === 'street') return streetSeats(engine).map((d) => ({ key: d.key, row: d.row, x0: 0, y0: 0, owner: false, deco: d }));
  if (w === 'visit') {
    return (visit.pieces || []).map((p) => p?.item).filter((p) => hasSeat(p))
      .map((row) => ({ key: `v:${visit.owner}:${row.id}`, row, x0: visit.roomX, y0: visit.roomY || 0, owner: false }));
  }
  if (w === 'hall') {
    if (hall.decorating?.()) return [];
    return (hall.pieces || []).filter((p) => hasSeat(p?.item))
      .map((p) => ({ key: `g:${hall.job}:${p.item.id}`, row: p.item, x0: 0, y0: 0, owner: false, hall: true, view: p.box }));
  }
  return [];
}

function clearDrawn(engine) {
  for (const e of drawn.values()) {
    const t = e.box && traces.get(e.box);
    if (t && !t.destroyed && t.parent !== e.box) t.destroy();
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
    const def = bench ? { label: 'Bench', art: { path: seatClassIcon('Bench') } }
      : e.deco ? { label: decoSeatLabel(e.deco.deco), art: { path: decoSeatIcon(e.deco.deco) } }
      : furnitureDef(e.row.classTsid);
    if (!def) continue;
    // A bench: from the floor up over its back (the car's wall art has it; no piece of its own). A
    // street seat: the deco as drawn.
    const { w: bw, h } = bench ? { w: e.row.w, h: Number(e.row.y) - e.row.lines[0][1] + BENCH_BACK } : e.deco ? { w: e.row.w, h: e.row.h } : furnitureSize(e.row.classTsid, e.row.upgradeId);
    const x = e.x0 + Number(e.row.x);
    const y = (e.y0 || 0) + Number(e.row.y);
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
    else if (e.deco) box.rimArt = () => decoTrace(engine, e, box);
    engine.entityLayer.addChild(box);
    const label = pieceLabel(e.row, def.label) || def.label;
    // #1622: a piece in a house (yours or the one you visit) is this one target: `uid` names it, so the
    // sale box over it stands aside (home-street-mp-feature coverSales) and a press still lifts it
    // (homes-feature targetIsPiece), as the fireplace's and the lamps' targets do. Its tile is the piece
    // as it is styled (a Steel Metal Chair, not the plain Chair).
    const piece = !bench && !e.deco && !e.hall;
    const target = engine.register({
      featureId: SEATS_ID,
      classId: CLASS_SEAT,
      label,
      subtitle: bench ? SUBWAY_LINE.car.label : e.deco ? String(engine.street?.label || '') : e.owner ? 'Yours' : possessive((e.hall ? hall?.name : visit?.name) || 'Someone'),
      sprite: box,
      foregroundSeat: Boolean(e.deco?.front),
      ...(e.deco?.deco.byDoor ? { clickOnly: true } : {}),
      chooserIcon: (piece ? pieceArt(e.row.classTsid, e.row.upgradeId)?.path : def.art?.path) || '',
      state: { key: e.key, itemClass: e.row.classTsid, ...(piece ? { uid: Number(e.row.id) } : {}) },
    });
    drawn.set(e.key, { ...e, box, target });
  }
  engine.setData?.('seatTargets', [...drawn.values()].map((e) => `${e.key}:${e.row.classTsid}`).join(','));
}

function sceneKey(engine) {
  const w = where(engine);
  if (!w) return '';
  const rows = seatsHere(engine).map((e) => `${e.key}:${e.row.classTsid}:${e.x0 + Number(e.row.x)}:${(e.y0 || 0) + Number(e.row.y)}:${e.row.upgradeId || ''}:${e.row.facingRight !== false}`);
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
  const others = posesOn(e.key);
  const lying = seatsOn(e.key, engine);
  const minePose = String(mine?.pose || '').replace(/^doze_/, '');
  const rows = seatVerbs(e.row.classTsid).map((v, i) => {
    const onIt = Boolean(mine && mine.id === e.key);
    const here = onIt && poseFor(e.row.classTsid, v.id) === minePose;
    // Lane sitflip: sitting here, Sit stays open and turns you round; #1541 / #1942: lying here, shows Turn around.
    const turn = here && sittingPose(mine.pose);
    const lieTurn = here && lyingPose(mine.pose);
    const at = lieTurn ? turnedLie(e.row, mine, { x0: e.x0, y0: e.y0 || 0, others: lying })
      : seatFor(e.row, v.id, { x0: e.x0, y0: e.y0 || 0, fromX: onIt ? mine.standX : engine.player?.x ?? 0, fromY: onIt ? mine.standY : engine.player?.y ?? 0, facing, others: lying });
    // Lane decoseats, #1542: a piece holds who js/sit-lie.js seatTaken says (one on a chair, two head to head on a bed), as /sit has
    // it; on it already, only your own pose's row (a turn) is yours whoever else is there (sitting by someone, Lie down is shut).
    const taken = !here && seatTaken(e.row.classTsid, v.verb, others);
    return {
      id: v.id,
      label: turn || lieTurn ? 'Turn around' : v.label,
      tooltip: turn ? SIT_LIE_TEXT.turnTip : lieTurn ? SIT_LIE_TEXT.lieTurnTip : v.tooltip,
      enabled: (Boolean(at) || turn) && (!here || turn || lieTurn) && !taken,
      // W18: no room because of who is there (not the piece's size) says so.
      reason: taken ? SIT_LIE_TEXT.taken : at || turn ? '' : lieTurn ? SIT_LIE_TEXT.noTurn : others.length && !here ? SIT_LIE_TEXT.taken : SIT_LIE_TEXT.tooShort,
      primary: i === 0,
      durationMs: 0,
      energy: 0,
    };
  });
  if (mine && mine.id === e.key) rows.unshift({ ...STAND_VERB, enabled: true, reason: '', primary: true, durationMs: 0, energy: 0 });
  // G369 / #1622: your own piece's style is on its own menu (furniture_chair.js verbs.upgrade), as a
  // lamp's, a fireplace's and a cabinet's are; the sale box that offered it stands aside now.
  const style = e.owner ? homesFeature.pieceStyleVerb?.(e.row.id, engine) : null;
  if (style) rows.push(style);
  return rows;
}

/** W146: this near where you stand to get on, a walk to a seat is there (js/user-path.js PATH_END_ALLOWANCE 20, and a step). */
const SEAT_WALK_NEAR = 40;

/**
 * A seat verb on a piece. `fromCommand`: /sit, /lie or /nap picked it (runSeatCommand), so the
 * first sit's tip leaves out the /sit hint (lane hints: only a Sit you clicked names /sit).
 */
function runVerb(target, verbId, engine, { fromCommand = false } = {}) {
  const e = seatOf(target);
  if (!e) return false;
  if (verbId === STAND_VERB.id) {
    engine.standPlayer?.('walk');
    return true;
  }
  if (e.owner && (verbId === 'upgrade' || verbId === 'change_style')) {
    const style = homesFeature.pieceStyleVerb?.(e.row.id, engine);
    if (style?.enabled) homesFeature.openPieceStyle?.(e.row.id, engine);
    else if (style?.reason) engine.toast?.(style.reason, 2600);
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
  // #1541: Lie down (Nap) on the piece you lie (nap) on lies you the other way round there.
  if (mine && mine.id === e.key && lyingPose(mine.pose) && poseFor(e.row.classTsid, verbId) === mine.pose) {
    if (!turnLying(engine)) engine.toast?.(SIT_LIE_TEXT.noTurn, 2400);
    return true;
  }
  // Lane decoseats, #1542: someone else on it already (a bed: two liers drew one over the other), also when you change pose on it.
  const v = SEAT_VERBS.find((row) => row.id === verbId);
  if (v && seatTaken(e.row.classTsid, v.verb, posesOn(e.key))) {
    engine.toast?.(SIT_LIE_TEXT.taken, 2400);
    return true;
  }
  // Changing pose on the same piece starts from where you got on.
  const from = mine && mine.id === e.key ? { x: mine.standX, y: mine.standY } : { x: p.x, y: p.y };
  const at = seatFor(e.row, verbId, { x0: e.x0, y0: e.y0 || 0, fromX: from.x, fromY: from.y, facing: playerFacing(p), others: seatsOn(e.key, engine) });
  if (!at) {
    // W18: no room there (for who is on it): you stay as you are.
    engine.toast?.(posesOn(e.key).length ? SIT_LIE_TEXT.taken : SIT_LIE_TEXT.tooShort, 2400);
    return true;
  }
  // W146 (#1833): from one seat to another, up and over on foot, then sit; a seat no walk from here gets to takes you as it is.
  const standAt = Number.isFinite(at.standX) ? at.standX : at.x;
  if (mine && mine.id !== e.key && engine.walkToSeat?.(target, { id: verbId }, { x: standAt, footY: (e.y0 || 0) + Number(e.row.y) }, () => {
    // A key or a wall stopped you on the way: you stay standing there.
    if (Math.abs((engine.player?.x ?? standAt) - standAt) <= SEAT_WALK_NEAR) runVerb(target, verbId, engine, { fromCommand });
  })) return true;
  if (mine) engine.standPlayer?.('stand');
  sitting = { key: e.key, row: { ...e.row }, x0: e.x0, y0: e.y0 || 0, owner: e.owner };
  if (!engine.seatPlayer?.({ ...at, id: e.key })) {
    sitting = null;
    return true;
  }
  syncMyZ(engine);
  syncSeatedTables(engine);
  if (lyingPose(at.pose)) {
    // #1541: the first lie or nap says how to get up and how to turn round.
    if (!lieTipShown) {
      lieTipShown = true;
      tipShown = true;
      engine.toast?.(SIT_LIE_TEXT.lieTip(v?.verb), 4200);
    }
  } else if (!tipShown) {
    tipShown = true;
    // Lane hints: a Sit you clicked also says /sit sits you anywhere (players asked how to sit with nothing to click).
    const clickedSit = !fromCommand && v?.verb === 'sit';
    engine.toast?.(clickedSit ? SIT_LIE_TEXT.sitAnywhereTip : SIT_LIE_TEXT.standTip, clickedSit ? 4200 : 2600);
  }
  return true;
}

/**
 * #1541: lie the other way round on the piece you lie on (js/sit-lie.js turnedLie), held in the pose: the
 * game seats you again where the turned seat is, no getting up (the seat message carries the new side,
 * the moves the new x and facing). False when not lying on a piece here, or no room the other way.
 */
function turnLying(engine) {
  const mine = engine.playerSeat?.();
  // I918: on the ground, on the same stretch.
  const onGround = turnedGroundLie(mine);
  if (onGround) {
    if (!engine.seatPlayer?.({ ...onGround, pose: GROUND_LIE_POSE })) return false;
    turns += 1;
    engine.setData?.('seatTurns', String(turns));
    return true;
  }
  const e = mine && sitting && mine.id === sitting.key ? drawn.get(mine.id) : null;
  if (!e || !lyingPose(mine.pose)) return false;
  const at = turnedLie(e.row, mine, { x0: e.x0, y0: e.y0 || 0, others: seatsOn(e.key, engine) });
  if (!at || !engine.seatPlayer?.({ ...at, id: e.key })) return false;
  turns += 1;
  engine.setData?.('seatTurns', String(turns));
  syncMyZ(engine);
  return true;
}

/**
 * #1542: lying on a bed, your Glitch keeps to its place there as the others on it come and go: on the
 * pillow alone, on its own half head to head with another lier (js/sit-lie.js seatFor's others, its
 * feet kept). Each client moves only its own Glitch; the moves carry it to the street.
 */
function syncBedPair(engine) {
  const mine = engine.playerSeat?.();
  if (!mine || !sitting || mine.id !== sitting.key || !lyingPose(mine.pose)) return;
  const e = drawn.get(mine.id);
  if (!e || !pillowFor(e.row, e.x0)) return;
  const verbId = verbForPose(e.row.classTsid, mine.pose);
  const at = verbId ? seatFor(e.row, verbId, { x0: e.x0, y0: e.y0 || 0, fromX: mine.standX, fromY: mine.standY, feet: mine.facing, others: seatsOn(e.key, engine) }) : null;
  if (!at || (at.x === mine.x && at.y === mine.y && at.side === mine.side)) return;
  engine.seatPlayer?.({ ...at, id: e.key });
}

/**
 * Lane hallseats: a piece on the front plat draws over the avatars (home-decor.js furnitureDrawsInFront,
 * homes-feature's front holder, zIndex 90), so you sat behind a front bench or sofa, not on it. While
 * you sit on one your Glitch draws just over it.
 *
 * #1542: on any other piece your Glitch draws under the players standing on the floor in front of it
 * (your own avatar draws at 50, over every other player; js/sit-lie.js seatedAvatarZ). Back to its own
 * depth when you get up, or sit on the ground (the ground is where you stand).
 */
let liftedFrom = null;
let liftedTo = null;
function syncMyZ(engine) {
  const p = engine?.player;
  const s = engine?.playerSeat?.();
  if (!p || p.destroyed || !s || !sitting || s.id !== sitting.key) {
    dropMyZ(engine);
    return;
  }
  // Someone else set its depth meanwhile: that is its standing depth now.
  if (liftedFrom == null || p.zIndex !== liftedTo) liftedFrom = p.zIndex;
  const z = seatedAvatarZ({ base: liftedFrom, mine: true, pose: s.pose, front: furnitureDrawsInFront(sitting.row) });
  if (z === liftedFrom) {
    dropMyZ(engine);
    return;
  }
  p.zIndex = z;
  liftedTo = z;
}
function dropMyZ(engine) {
  if (liftedFrom == null) return;
  const p = engine?.player;
  if (p && !p.destroyed && p.zIndex === liftedTo) p.zIndex = liftedFrom;
  liftedFrom = null;
  liftedTo = null;
}

/**
 * Sitting on a sloping roof, you lean with it, and so does everyone else sitting there (js/roof-slide.js roofLean; Austin
 * 2027-01-01). Only the picture leans: where you sit is the same for the street.
 */
const leaning = new Set();
const lean = (sprite, angle) => {
  if (!sprite || sprite.destroyed || (!angle && !leaning.has(sprite))) return;
  sprite.rotation = angle;
  if (angle) leaning.add(sprite);
  else leaning.delete(sprite);
};
function syncLean(engine) {
  const s = engine.playerSeat?.();
  const want = new Map();
  if (s?.pose === GROUND_POSE || s?.pose === 'doze_ground') want.set(engine.player, roofLean(engine.platforms, s.x, s.y));
  if (mp(engine)) {
    for (const [id, r] of remoteSeats) {
      const root = (r.pose === GROUND_POSE || r.pose === 'doze_ground') ? engine.query?.('remoteAvatar', id) : null;
      if (root?._cullAnimSprite) want.set(root._cullAnimSprite, roofLean(engine.platforms, root.x, root.y));
    }
  }
  for (const sprite of [...leaning]) {
    if (sprite.destroyed) leaning.delete(sprite);
    else if (!want.has(sprite)) lean(sprite, 0);
  }
  for (const [sprite, angle] of want) lean(sprite, angle);
}

/**
 * #1542: another player seated or lying on a piece here draws as yours does (js/sit-lie.js
 * seatedAvatarZ): under the standing players, over a front piece; back to their arrival order
 * (realtime-feature remoteAvatarZ) when they get up or leave. id -> { root, base, to }.
 */
const liftedRemotes = new Map();
function dropRemoteZ(l) {
  if (l?.root && !l.root.destroyed && l.root.zIndex === l.to) l.root.zIndex = l.base;
}
/**
 * I1286: the other players up on a hall table that draws over you (you are on the floor behind it): they draw
 * over the table, or its top board would hide their feet. `skip`: the avatars a seat already places.
 */
function hallStanders(engine, skip) {
  if (where(engine) !== 'hall') return [];
  const avatars = (engine.query?.('remoteAvatars') || []).filter((root) => !skip.has(root));
  if (!avatars.length) return [];
  const room = roomFurniture(engine);
  if (!room?.front) return [];
  const pieces = room.placed.filter((item) => hasDynamicFurnitureDepth(item) && room.viewOf(item.id)?.parent === room.front);
  return avatars.filter((root) => pieces.some((item) => furnitureDepthFront(item, root.x, root.y, room.x0) === false));
}
function syncRemoteZ(engine) {
  const want = new Map();
  if (mp(engine)) {
    for (const [id, r] of remoteSeats) {
      const e = [...drawn.values()].find((d) => sameSeatPiece(d.key, r.f));
      const root = e ? engine.query?.('remoteAvatar', id) : null;
      if (root && !root.destroyed) want.set(id, { root, pose: r.pose, front: furnitureDrawsInFront(e.row) });
    }
    for (const root of hallStanders(engine, new Set([...want.values()].map((w) => w.root)))) want.set(root, { root, z: SEATED_Z.frontTheirs });
  }
  for (const [id, l] of [...liftedRemotes]) {
    if (want.get(id)?.root === l.root) continue;
    dropRemoteZ(l);
    liftedRemotes.delete(id);
  }
  for (const [id, w] of want) {
    const l = liftedRemotes.get(id) || { root: w.root, base: w.root.zIndex, to: null };
    if (l.to != null && w.root.zIndex !== l.to) l.base = w.root.zIndex;
    const z = w.z ?? seatedAvatarZ({ base: l.base, pose: w.pose, front: w.front });
    if (z === l.base) {
      dropRemoteZ(l);
      liftedRemotes.delete(id);
      continue;
    }
    w.root.zIndex = z;
    l.to = z;
    liftedRemotes.set(id, l);
  }
}
function dropAllRemoteZ() {
  for (const l of liftedRemotes.values()) dropRemoteZ(l);
  liftedRemotes.clear();
}

/**
 * #1377: when seated on a bench/chair behind a table (e.g. Hall Bench on bookshelf/chair behind a
 * Hall Table or Table on chair/front, or front seat behind a front table), layer the occluding
 * table (and its tabletop riders) in front of the seated avatar; restore it when standing up.
 */
const OVER_SEATED_TABLE_Z = 91.5;
const liftedTables = new Map(); // id -> { box, home }
let seatTableFront = null;

function dropLiftedTables() {
  for (const { box, home } of liftedTables.values()) {
    if (box && !box.destroyed && home && !home.destroyed && box.parent !== home) home.addChild(box);
  }
  liftedTables.clear();
  if (seatTableFront && !seatTableFront.destroyed) {
    seatTableFront.removeChildren?.();
    seatTableFront.destroy?.({ children: false });
  }
  seatTableFront = null;
}

function roomFurniture(engine) {
  const w = where(engine);
  if (w === 'own') {
    const st = homesFeature._state?.();
    if (!st?.scene || st.mode) return null;
    const views = st.scene.furnitureViews;
    if (!views) return null;
    return {
      placed: st.decor?.placed || [],
      viewOf: (id) => views.get(id) || views.get(Number(id)) || null,
      back: st.scene.furnitureLayer || null,
      front: st.scene.furnitureFrontLayer || null,
      x0: st.scene.background?.houseX || 0,
    };
  }
  const list = w === 'hall' ? (hall?.decorating?.() ? null : hall?.pieces) : w === 'visit' ? visit?.pieces : null;
  if (!Array.isArray(list) || !list.length) return null;
  const kids = engine?.entityLayer?.children || [];
  const back = kids.find((c) => c && !c.destroyed && c.label === 'home-furniture') || null;
  const front = kids.find((c) => c && !c.destroyed && c.label === 'home-furniture-front') || null;
  const byId = new Map();
  const placed = [];
  for (const p of list) {
    if (!p?.item) continue;
    placed.push(p.item);
    if (p.box) byId.set(p.item.id, p.box);
  }
  return { placed, viewOf: (id) => byId.get(id) || null, back, front, x0: w === 'visit' ? visit.roomX || 0 : 0 };
}

function syncSeatedTables(engine) {
  const s = engine.playerSeat?.();
  const room = s && sitting && s.id === sitting.key ? roomFurniture(engine) : null;
  if (!room || !room.front || room.front.destroyed) {
    dropLiftedTables();
    return;
  }
  const { allIds } = tablesInFrontOfSeat(sitting.row, room.placed, { seatedX: s.x, x0: room.x0 });
  if (!allIds.size) {
    dropLiftedTables();
    return;
  }
  const overFront = (Number(engine.player?.zIndex) || 0) >= (Number(room.front.zIndex) || 90);
  let target = room.front;
  if (overFront) {
    if (!seatTableFront || seatTableFront.destroyed || seatTableFront.parent !== engine.entityLayer) {
      if (seatTableFront && !seatTableFront.destroyed) {
        seatTableFront.removeChildren?.();
        seatTableFront.destroy?.({ children: false });
      }
      seatTableFront = new engine.PIXI.Container();
      seatTableFront.label = 'seat-front-tables';
      seatTableFront.sortableChildren = true;
      seatTableFront.zIndex = OVER_SEATED_TABLE_Z;
      seatTableFront.cullPieces = true;
      engine.entityLayer.addChild(seatTableFront);
    }
    seatTableFront.x = room.front.x || 0;
    seatTableFront.y = room.front.y || 0;
    target = seatTableFront;
  } else if (seatTableFront && !seatTableFront.destroyed) {
    for (const { box, home } of liftedTables.values()) {
      if (box && !box.destroyed && box.parent === seatTableFront && home && !home.destroyed) home.addChild(box);
    }
    seatTableFront.removeChildren?.();
    seatTableFront.destroy?.({ children: false });
    seatTableFront = null;
  }
  for (const [id, entry] of [...liftedTables.entries()]) {
    if (allIds.has(id) && entry.box && !entry.box.destroyed) continue;
    liftedTables.delete(id);
    if (entry.box && !entry.box.destroyed && entry.home && !entry.home.destroyed && entry.box.parent !== entry.home) {
      entry.home.addChild(entry.box);
    }
  }
  for (const id of allIds) {
    const box = room.viewOf(id);
    if (!box || box.destroyed || box.parent === target) continue;
    if (!liftedTables.has(id)) {
      const item = room.placed.find((r) => r.id === id);
      const home = furnitureDrawsInFront(item) ? room.front : (room.back || box.parent);
      liftedTables.set(id, { box, home });
    }
    target.addChild(box);
  }
}

/** The piece you sit on, as it stands now (null: gone from here). */
function sittingRowNow(engine) {
  if (!sitting) return null;
  const e = seatsHere(engine).find((s) => s.key === sitting.key);
  return e ? { ...e.row, __x0: e.x0, __y0: e.y0 || 0 } : null;
}

// ~~ Street seats drawn over the avatars (lane decoseats) ~~

/** A seat copy's depth: under the avatars (game.js makePlayer 50, realtime-feature remoteAvatarZ 49 up), over the hit boxes. */
const SEAT_COPY_Z = 13;
/** Street seats in a layer over the avatars with someone on them: key -> { spr (the layer's), lc, copy (drawn under the avatars) }. */
const seatCopies = new Map();
/** The seatCopies canvas data last set. */
let copiesShown = '';
/** The drawn decos of the street's seats: key -> { spr, lc }. */
const decoSprites = new Map();

/**
 * The drawn deco a street seat is (js/street-render.js placeDeco: glitchDecoSprite, at the deco's spot in its
 * layer, the row's x and y), and its layer's container: { spr, lc } or null.
 */
function decoSprite(engine, d) {
  const had = decoSprites.get(d.key);
  if (had && !had.spr.destroyed) return had;
  if (d.deco.painted) return null; // painted into a bigger deco: no picture of its own to trace or copy
  const root = engine?.streetView;
  if (!root || root.destroyed) return null;
  for (const holder of [root, root.frontView]) {
    if (!holder || holder.destroyed) continue;
    for (const lc of holder.children || []) {
      if (!lc || lc.label !== d.layerId) continue;
      for (const spr of lc.children || []) {
        if (spr?.glitchDecoSprite !== d.deco.sprite || spr.destroyed) continue;
        if (Math.round(spr.x) !== d.row.x || Math.round(spr.y) !== d.row.y) continue;
        const found = { spr, lc };
        decoSprites.set(d.key, found);
        return found;
      }
    }
  }
  return null;
}

/**
 * A street seat's rim (the reach and hover glows) traces the deco's art. A rim goes in beside the art it
 * traces, and the street's layers take nothing but their decos (street-render bakes them), so it traces
 * a copy of the deco in the seat's own hit box, in the entity layer, made the first time it glows. The
 * copy draws (an unrendered one left the rim's fill over the whole deco), the same pixels on the same
 * spot as the layer's own, under the avatars.
 */
const traces = new WeakMap();
function decoTrace(engine, e, box) {
  const found = decoSprite(engine, e.deco);
  if (!found || !engine.PIXI?.Sprite || box.destroyed) return null;
  let t = traces.get(box);
  // On a made street the animals and things live in the deco's own layer (map-creatures-feature, ownCull), so the copy
  // goes in there right behind them: in the entity layer it covered a cat asleep on the couch.
  const beside = Boolean(mapSeat(e.deco.deco));
  if (!t || t.destroyed) {
    t = new engine.PIXI.Sprite(found.spr.texture);
    t.label = 'deco-seat-trace';
    rimSolidParts(t);
    t.eventMode = 'none';
    if (beside) t.ownCull = true;
    (beside ? found.lc : box).addChild(t);
    traces.set(box, t);
  }
  if (beside) {
    followDeco(t, { spr: found.spr, lc: {} });
    t.zIndex = (Number(found.spr.zIndex) || 0) + 0.001;
    return t;
  }
  followDeco(t, found);
  t.filters = found.lc.filters || null;
  t.x -= box.x;
  t.y -= box.y;
  return t;
}

/**
 * Copy a drawn deco's look and place (on screen: its layer's offset added) onto another sprite. Hidden while the
 * deco is off the screen: the street frees a coloured deco's texture some seconds after it goes (street-render.js
 * evictRecolours, just before a frame is drawn), and a copy still drawing with it stopped the whole picture (I441).
 */
function followDeco(copy, { spr, lc }) {
  copy.visible = !spr.culled;
  if (copy.texture !== spr.texture && !spr.culled) copy.texture = spr.texture;
  copy.anchor?.copyFrom?.(spr.anchor);
  copy.scale?.copyFrom?.(spr.scale);
  copy.angle = spr.angle || 0;
  copy.x = spr.x + (Number(lc.x) || 0);
  copy.y = spr.y + (Number(lc.y) || 0);
}

function dropSeatCopy(key) {
  const s = seatCopies.get(key);
  if (!s) return;
  seatCopies.delete(key);
  if (s.spr && !s.spr.destroyed) s.spr.visible = true;
  if (s.copy && !s.copy.destroyed) s.copy.destroy();
}

/**
 * A street seat in a layer over the avatars (Snowed In's stool) hides whoever sits on it: while anyone does
 * (you, or another player here), a copy of it draws in the entity layer just under the avatars, in its
 * place, and the layer's own is hidden; nobody on it, the layer's own is back.
 */
function syncSeatCopies(engine) {
  const mine = engine.playerSeat?.();
  const want = new Set();
  for (const e of drawn.values()) {
    if (e.deco && traces.has(e.box)) decoTrace(engine, e, e.box);
    if (!e.deco?.front) continue;
    if (!((mine && mine.id === e.key) || posesOn(e.key).length)) continue;
    const found = decoSprite(engine, e.deco);
    if (!found || !engine.PIXI?.Sprite || !engine.entityLayer) continue;
    want.add(e.key);
    let s = seatCopies.get(e.key);
    if (!s || s.copy.destroyed || s.spr !== found.spr) {
      dropSeatCopy(e.key);
      const copy = new engine.PIXI.Sprite(found.spr.texture);
      copy.label = 'deco-seat-copy';
      copy.eventMode = 'none';
      copy.zIndex = SEAT_COPY_Z;
      engine.entityLayer.addChild(copy);
      s = { spr: found.spr, lc: found.lc, copy };
      seatCopies.set(e.key, s);
    }
    // The layer's look now (its colour baked into the texture, else its live filter), at its spot on screen.
    followDeco(s.copy, found);
    s.copy.filters = found.lc.filters || null;
    found.spr.visible = false;
  }
  for (const key of [...seatCopies.keys()]) if (!want.has(key)) dropSeatCopy(key);
  const shown = [...seatCopies.keys()].join(',');
  if (shown !== copiesShown) {
    copiesShown = shown;
    engine.setData?.('seatCopies', shown);
  }
}

function clearSeatCopies() {
  for (const key of [...seatCopies.keys()]) dropSeatCopy(key);
  decoSprites.clear();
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

/** Other players' poses on a piece here (remoteSeats; #1542: the owner's "h:<id>" is a visitor's "v:<owner>:<id>"). */
function posesOn(key) {
  return seatsOn(key).map((r) => r.pose);
}

/**
 * #1542: other players' seats on a piece here ([{ pose, side, x }]), for js/sit-lie.js seatFor's others.
 * W18: x is where each is drawn (their avatar, as their moves put it), so a new seat keeps clear of them.
 */
function seatsOn(key, engine = null) {
  return [...remoteSeats.entries()].filter(([, r]) => sameSeatPiece(r.f, key)).map(([id, r]) => {
    const root = r.x == null ? engine?.query?.('remoteAvatar', id) : null;
    const x = r.x != null ? r.x : root && !root.destroyed && Number.isFinite(Number(root.x)) ? Number(root.x) : null;
    return { pose: r.pose, side: r.side, x };
  });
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
    const lying = seatsOn(e.key, engine);
    const fits = (verbId) => Boolean(seatFor(e.row, verbId, { x0: e.x0, y0: e.y0 || 0, fromX: p?.x ?? 0, fromY: p?.y ?? 0, facing, others: lying }));
    const verbs = seatVerbs(e.row.classTsid);
    return {
      key: e.key,
      classTsid: e.row.classTsid,
      others: others.length,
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
  // On a sloping roof you face the way down; /sit again turns you, as anywhere.
  const down = roofLean(engine.platforms, from.x, from.y);
  const facing = Math.abs(down) > 0.2 ? Math.sign(down) : playerFacing(p) ?? 1;
  if (mine) engine.standPlayer?.('walk');
  sitting = null;
  if (!engine.seatPlayer?.(groundSeat({ x: from.x, y: from.y, facing }))) return false;
  if (!tipShown) {
    tipShown = true;
    engine.toast?.(SIT_LIE_TEXT.standTip, 2600);
  }
  return true;
}

/** I918: lie on the ground where you stand (or, seated, where you got on): '' done, else what to say. */
function lieOnGround(engine) {
  const p = engine.player;
  if (!p) return '';
  const mine = engine.playerSeat?.();
  const from = mine ? { x: mine.standX, y: mine.standY } : { x: p.x, y: p.y };
  const at = groundLie({ ...from, facing: playerFacing(p) ?? 1, platforms: engine.platforms || [], barriers: engine.barriers || [] });
  if (at.say) return at.say;
  if (mine) engine.standPlayer?.('walk');
  sitting = null;
  if (!engine.seatPlayer?.(at.seat)) return SIT_LIE_TEXT.busy;
  if (!lieTipShown) {
    lieTipShown = true;
    tipShown = true;
    engine.toast?.(SIT_LIE_TEXT.groundLieTip, 4200);
  }
  return '';
}

/** I1332: /dance where you stand (seated, where you got on); dancing already, it stops. As runSeatCommand's answer. */
let danceTipShown = false;
function danceCommand(engine) {
  const mine = engine.playerSeat?.() || null;
  const done = (out) => {
    engine.setData?.('seatCommand', `dance:${out.ok ? out.how : 'refused'}`);
    return out;
  };
  if (mine?.pose === DANCE_POSE) return done({ ok: engine.standPlayer?.('walk') === true, how: 'stand', line: '' });
  const block = mine ? '' : groundSitBlock(engine.seatBody?.() || {});
  if (block) return done({ ok: false, how: 'refused', line: block === SIT_LIE_TEXT.inAir ? DANCE_TEXT.inAir : block === SIT_LIE_TEXT.water ? DANCE_TEXT.water : block });
  const p = engine.player;
  const from = mine ? { x: mine.standX, y: mine.standY } : { x: p.x, y: p.y };
  const facing = playerFacing(p) ?? 1;
  if (mine) engine.standPlayer?.('walk');
  sitting = null;
  if (!engine.seatPlayer?.(danceSeat(groundSeat({ ...from, facing })))) return done({ ok: false, how: 'refused', line: SIT_LIE_TEXT.busy });
  if (!danceTipShown) {
    danceTipShown = true;
    engine.toast?.(DANCE_TEXT.tip, 2600);
  }
  return done({ ok: true, how: 'dance', line: '' });
}

/**
 * /sit, /lie, /nap or /stand (features/slash-commands-feature.js): { ok, how, line } (line: what
 * to say when it can't; how: 'seat:<key>', 'ground', 'stand' or 'refused').
 */
function runSeatCommand(verb, engine) {
  if (!engine.player) return { ok: false, how: 'refused', line: '' };
  // I720: knocked down by the Rook, a command gets you up no more than a key does.
  if (engine.query?.('avatarHeld', engine) === true) return { ok: false, how: 'refused', line: SIT_LIE_TEXT.busy };
  if (verb === 'dance') return danceCommand(engine);
  redraw(engine);
  const plan = seatCommand(verb, { seated: engine.playerSeat?.() || null, body: engine.seatBody?.() || {}, seats: commandSeats(engine) });
  if (!plan) return null;
  let out;
  if (plan.say) out = { ok: false, how: 'refused', line: plan.say };
  else if (plan.stand) out = { ok: engine.standPlayer?.('walk') === true, how: 'stand', line: '' };
  else if (plan.turn) {
    // #1541: lying, /lie or /nap turns you round on the piece (turnLying); sitting, /sit does (lane sitflip).
    const lie = lyingPose(engine.playerSeat?.()?.pose);
    const ok = lie ? turnLying(engine) : turnSeated(engine);
    out = { ok, how: 'turn', line: ok || !lie ? '' : SIT_LIE_TEXT.noTurn };
  }
  else if (plan.ground) out = { ok: sitOnGround(engine), how: 'ground', line: '' };
  else if (plan.groundLie) {
    const line = lieOnGround(engine);
    out = { ok: !line, how: line ? 'refused' : 'ground', line };
  }
  else {
    const e = drawn.get(plan.seat);
    runVerb(e?.target, plan.verbId, engine, { fromCommand: true });
    const s = engine.playerSeat?.();
    // W146: on the way there on foot counts.
    const walking = !s && Boolean(engine.userWalkGoal);
    out = { ok: walking || Boolean(s && s.id === plan.seat), how: `seat:${plan.seat}`, line: '' };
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
  syncSeatCopies(engine);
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
  // #1541: sitting on a bed (the sofa's pose).
  sit_bed: ['furniture_bed', 'seat_sit'],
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
  demoDone = engine.param?.('posedemo') === DANCE_POSE ? danceCommand(engine).ok : sitOnGround(engine);
}

function posedemo(engine, now = Date.now()) {
  const want = String(engine.param?.('posedemo') || '');
  if (want === GROUND_POSE || want === DANCE_POSE) {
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
    const sofa = add('furniture_sofa', 560);
    const bed = add('furniture_bed', 840);
    // QA (W18) &posestyle=<upgradeId>: the demo's bed (or &posesofastyle the sofa) in that style.
    const style = String(engine.param?.('posestyle') || '');
    const sofaStyle = String(engine.param?.('posesofastyle') || '');
    if (style && bed) bed.upgradeId = style;
    if (sofaStyle && sofa) sofa.upgradeId = sofaStyle;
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
    const pose = poseFor(pick[0], pick[1]);
    poseCrowd(engine, pose);
    const pair = String(engine.param?.('posepair') || '');
    // W18: &posepair=sit seats the other player beside you instead.
    if (pair === '1' || pair === 'sit') posePair(engine, e, pair === 'sit' ? 'seat_sit' : pick[1]);
  }, 300);
}

/**
 * QA (#1542) &posepair=1: as if another player lay head to head with you on the demo's bed. It
 * goes in the street's seats as another player's would (your Glitch moves to its half, syncBedPair), and a
 * default-look Glitch is drawn where that player would lie (js/sit-lie.js seatFor with you as the other).
 */
function posePair(engine, e, verbId) {
  const mine = engine.playerSeat?.();
  const { PIXI } = engine;
  if (!mine || !PIXI || !engine.glitchPack) return;
  if (verbId !== 'seat_sit' && !lyingPose(mine.pose)) return;
  const at = seatFor(e.row, verbId, { x0: e.x0, y0: e.y0 || 0, fromX: mine.standX + 200, fromY: mine.standY, others: [{ pose: mine.pose, side: mine.side, x: mine.x }] });
  if (!at) {
    engine.setData?.('posePair', 'no-room');
    return;
  }
  remoteSeats.set(-1, { f: e.key, pose: at.pose, side: at.side, x: at.x });
  const pack = engine.glitchPack({ vector: {} });
  const go = () => {
    const frames = pack.anims?.[at.pose]?.length ? pack.anims[at.pose] : [pack.idleFrame];
    const body = new PIXI.AnimatedSprite(frames);
    body.updateAnchor = true;
    body.animationSpeed = ANIM_FPS / 60;
    body.autoUpdate = true;
    body.play();
    body.x = at.x;
    body.y = at.y;
    // Lying the other way round from yours: your Glitch's look, mirrored; sitting (W18), facing its own way.
    const p = engine.player;
    const sx = Math.abs(p?.scale?.x || 1);
    body.scale.set(lyingPose(at.pose) ? -(p?.scale?.x || 1) : (at.facing < 0 ? -sx : sx), Math.abs(p?.scale?.y || 1));
    body.zIndex = 48.9;
    engine.entityLayer.addChild(body);
    engine.setData?.('posePair', `${at.x}:${at.side}`);
  };
  const sheet = poseSheetFor(at.pose);
  if (sheet && engine.glitchIdleSheet) engine.glitchIdleSheet(pack, sheet).then(go);
  else go();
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
    seats: () => [...drawn.values()].map((e) => ({ key: e.key, classTsid: e.row.classTsid, x: e.x0 + Number(e.row.x), y: (e.y0 || 0) + Number(e.row.y), upgradeId: e.row.upgradeId || '' })),
    verbs: (key) => (drawn.get(key) ? verbsFor(drawn.get(key).target, engine).map((v) => `${v.id}${v.enabled ? '' : '-'}`) : null),
    run: (key, verb) => (drawn.get(key) ? runVerb(drawn.get(key).target, verb, engine) : false),
    seat: () => engine.playerSeat?.() || null,
    /** I441: as if another player sat (or lay) on the seat you are on, beside you (posePair). */
    beside: (verb = 'seat_sit') => { const e = drawn.get(engine.playerSeat?.()?.id); if (e) posePair(engine, e, verb); return Boolean(e); },
    command: (verb) => runSeatCommand(verb, engine),
    /**
     * Stand `dx` px left of the first piece of a class, or the piece with that key (as a player walking up
     * would), for the commands; `y`: drop in from there (a street seat on another floor than yours).
     */
    standBy: (classTsid, dx = 40, y = null) => {
      const e = drawn.get(classTsid) || [...drawn.values()].find((d) => d.row.classTsid === classTsid);
      if (!e || !engine.player) return false;
      engine.player.x = e.x0 + Number(e.row.x) - dx;
      if (y != null && Number.isFinite(Number(y))) engine.player.y = Number(y);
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
      if (seatMoved(sitting.row, nowRow) || (nowRow && (nowRow.__x0 !== sitting.x0 || nowRow.__y0 !== sitting.y0))) {
        sitting = null;
        engine.standPlayer?.('moved');
      }
    } else if (s && /^[shvg]:/.test(String(s.id || '')) && !drawn.has(s.id)) {
      // #1982: orphaned furniture/street seat after a room rebuild/switch never leaves the avatar floating.
      sitting = null;
      engine.standPlayer?.('moved');
    } else if (!s) sitting = null;
    // I1332: a menu or a verb is something else to do: the dance is over.
    if (s?.pose === DANCE_POSE && engine.seatBody?.().acting) engine.standPlayer?.('walk');
    syncBedPair(engine);
    syncMyZ(engine);
    syncRemoteZ(engine);
    syncLean(engine);
    syncSeatedTables(engine);
    syncSeatCopies(engine);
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
    syncMyZ(engine);
    syncLean(engine);
    syncSeatedTables(engine);
    syncSeatCopies(engine);
    sendSeat(engine);
    return null;
  },

  onStreetClear(engine, opts = {}) {
    dropMyZ(engine);
    dropAllRemoteZ();
    dropLiftedTables();
    clearSeatCopies();
    clearDrawn(engine);
    drawnKey = '';
    if (!opts?.inPlace) {
      sitting = null;
      remoteSeats.clear();
    }
  },

  onStreetEnter() {
    drawnKey = '';
  },

  /** Lane hallseats: group-hall-social-feature drew a Hall Room (again, after a decor change): its pieces. */
  hallRoomShown(info, engine) {
    dropLiftedTables();
    hall = info && Array.isArray(info.pieces) && engine?.streetTsid
      ? { tsid: engine.streetTsid, job: String(info.job || ''), name: String(info.name || ''), pieces: info.pieces, decorating: typeof info.decorating === 'function' ? info.decorating : null, shownAt: (hall?.shownAt || 0) + 1 }
      : null;
    drawnKey = '';
    return null;
  },

  /** home-street-mp-feature (and neighbours-mp-feature): a visit scene was built; its pieces are the visit's. */
  homeStorageVisit(info, engine) {
    dropLiftedTables();
    if (engine?.mode !== 'multiplayer' || !info?.spots || info.construction === true) {
      visit = null;
      return null;
    }
    visit = { owner: Number(info.owner), name: String(info.name || ''), room: String(info.room || ''), floor: Number(info.roomNo != null ? info.roomNo : info.floor) || 0, roomX: Number(info.spots?.roomX) || 0, roomY: Number(info.spots?.roomY) || 0, pieces: info.spots?.pieces || [] };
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
    lieTipShown = false;
  },
};
