/**
 * Sit, lie down and nap on home furniture (ours: Glitch had no sit or lie pose; players asked many
 * times, ideas I353 and I241; Austin 2026-12-09). Chairs, stools and benches: Sit. Sofas and
 * loveseats: Sit, Lie down. Beds: Lie down, Nap. Armchairs: Sit (a doze comes on when you stay).
 * Owner and visitors alike, in a house, a Tower floor, an apartment or a treehouse.
 *
 * Each seat piece in the room gets an invisible hit box (as home-storage-feature's cabinets do) with
 * the verbs (js/sit-lie.js seatVerbs) and, while you sit on it, Get up. A verb puts your Glitch in
 * the pose at the piece's seat line (js/sit-lie.js seatFor, engine.seatPlayer); game.js holds it
 * there until a jump, a walk, a click elsewhere, travel or the piece itself moving (this feature
 * stands you up when it sees the piece is not as it was).
 *
 * Online: one `seat` message when you sit, lie or nap, and one when you get up
 * (groddle-afternoon-server seats.go): { f: the piece, pose, side }. The street sees your pose from
 * your moves' anim word too, so a player arriving later sees you seated.
 *
 * The nap (Austin's pick: "a little mood back"): +1 mood every 10 s napping on a bed, at most 30 a
 * game day (js/sit-lie.js napStep); no energy.
 *
 * QA: ?autostart=1&fresh=1&resetgame=1&questoffer=off&homedemo=interior&posedemo=<pose>
 * (sit_chair, sit_sofa, sit_armchair, lie_bed, lie_sofa, nap_bed; `room` just furnishes): a room
 * with a chair, an armchair, a sofa and a bed, and your Glitch in that pose; &posecrowd=N adds N
 * more Glitches in the pose (&posecrowdpose=stand: standing) to time frames by. Canvas: playerSeat
 * (pose:piece), playerStoodBy (how you got up), seatTargets (the seat pieces with verbs),
 * napMood (today's nap mood), seatsSent (the seat messages sent). window.groddleSeats (QA).
 */
import { exposeQA } from '../qa-gate.js?v=f4e2cd82';
import { furnitureDef, furnitureSize, placeFurniture, placedItem, pickUpFurniture, setHomeTexture } from '../home-decor.js?v=3284044d';
import { pieceLabel } from '../furniture-upgrades.js?v=3eb16e09';
import { possessive, readVisitScene } from '../neighbours-mp.js?v=3ed7e341';
import { gainMetabolic } from '../metabolics.js?v=48f784bf';
import { getGameDayKey } from '../game-day.js?v=1d62b128';
import { SIT_LIE_TEXT, hasSeat, napStep, normalizeNapState, seatFor, seatMoved, seatVerbs } from '../sit-lie.js?v=7d997908';
import { ANIM_FPS, animForState, poseSheetFor } from '../avatar-anims.js?v=95eed243';
import { homesFeature } from './homes-feature.js?v=0b80bb46';

export const SEATS_ID = 'seats';
const CLASS_SEAT = 'home_seat';
const STAND_VERB = Object.freeze({ id: 'seat_stand', label: 'Get up', tooltip: SIT_LIE_TEXT.standTip });

let drawn = new Map();
let drawnKey = '';
let visit = null;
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

/** Where the seats are: 'own' (your room, not decorating), 'visit' (someone's room) or ''. */
function where(engine) {
  const vs = visit ? readVisitScene(engine.streetTsid) : null;
  if (visit && vs && vs.owner === visit.owner && vs.room === visit.room && Number(vs.floor || 0) === Number(visit.floor || 0)) return 'visit';
  if (!engine.homeContext?.()?.inHome) return '';
  const st = homesFeature._state?.();
  if (st?.scene?.room !== 'interior' || st.scene.construction) return '';
  return 'own';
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
  if (w === 'visit') {
    return (visit.pieces || []).map((p) => p?.item).filter((p) => hasSeat(p))
      .map((row) => ({ key: `v:${visit.owner}:${row.id}`, row, x0: visit.roomX, owner: false }));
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
    const def = furnitureDef(e.row.classTsid);
    if (!def) continue;
    const { w: bw, h } = furnitureSize(e.row.classTsid, e.row.upgradeId);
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
    }
    engine.entityLayer.addChild(box);
    const label = pieceLabel(e.row, def.label) || def.label;
    const target = engine.register({
      featureId: SEATS_ID,
      classId: CLASS_SEAT,
      label,
      subtitle: e.owner ? 'Yours' : possessive(visit?.name || 'Someone'),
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
  const scene = w === 'own' ? homesFeature._state?.()?.scene : null;
  if (scene && !scene.__seatId) scene.__seatId = Math.random().toString(36).slice(2);
  return `${w}:${engine.streetTsid}:${scene?.__seatId || visit?.owner || ''}|${rows.join(',')}`;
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
    return {
      id: v.id,
      label: v.label,
      tooltip: v.tooltip,
      enabled: Boolean(at) && !here,
      reason: at ? (here ? '' : '') : SIT_LIE_TEXT.tooShort,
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
  if (!tipShown) {
    tipShown = true;
    engine.toast?.(SIT_LIE_TEXT.standTip, 2600);
  }
  return true;
}

/** The piece you sit on, as it stands now (null: gone from here). */
function sittingRowNow(engine) {
  if (!sitting) return null;
  const e = seatsHere(engine).find((s) => s.key === sitting.key);
  return e ? { ...e.row, __x0: e.x0 } : null;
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

function posedemo(engine) {
  const want = String(engine.param?.('posedemo') || '');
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
    redraw(engine);
    posedemo(engine);
    const s = engine.playerSeat?.();
    if (s && sitting && s.id === sitting.key) {
      // The piece moved, was flipped, restyled or picked up (or you are no longer by it): up first.
      const nowRow = sittingRowNow(engine);
      if (seatMoved(sitting.row, nowRow) || (nowRow && nowRow.__x0 !== sitting.x0)) {
        sitting = null;
        engine.standPlayer?.('moved');
      }
    } else if (!s) sitting = null;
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
    sendSeat(engine);
  },

  /** game.js: you sat, changed pose or got up. */
  seatChanged(info, engine) {
    if (!info?.active && info?.how) engine.setData?.('napMood', String(nap.got));
    sendSeat(engine);
    return null;
  },

  onStreetClear(engine) {
    clearDrawn(engine);
    drawnKey = '';
    sitting = null;
    remoteSeats.clear();
  },

  onStreetEnter() {
    drawnKey = '';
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
    return nap.got ? { nap: { day: nap.day, got: nap.got } } : undefined;
  },

  restore(slice) {
    nap = normalizeNapState(slice?.nap);
    sitting = null;
    tipShown = false;
  },
};
