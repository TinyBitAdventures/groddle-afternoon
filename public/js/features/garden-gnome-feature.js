/**
 * The Garden Gnome (G435; see js/feature-host.js). Rules and copy: js/garden-gnome.js.
 *
 * Bought in the pack it has one verb, Place, which works in your own home. Set down it has Teach,
 * Flip and Pick up, and a bump makes it turn and hop and say one of its phrases.
 *
 * Art: the 140 frames of npc_garden_gnome.swf (CC0; js/garden-gnome-art.js, tools/gnome-art, 3x via
 * tools/vector-sprites/garden-gnome.json). The source's states (idle0, idleBlink, hopStart, hopLoop,
 * talk, look, lookSettle) run in js/garden-gnome.js on time and each plays its own label at 24 fps,
 * with hopEnd played out as a hop lands (gnomeVisual). Canvas gnomeArt: label:cell per gnome.
 *
 * Saved in this feature's slice in your own save: { placed, packed }. packed holds what a picked-up
 * gnome knows, for the next one set down.
 *
 * Online, on a visit to another player's home, their gnomes stand where they set them (the site's
 * list with the visit, src/Neighbours.php gnomeRows, through neighbours-mp-feature homeVisitGnomes):
 * a visitor's bump makes one hop and say its owner's phrases, as in the source, and it has no verbs
 * for anyone but its owner (Teach, Flip and Pick up are hidden: 354-364, 232-243, 303-312), so
 * "Cheater..." (onConversation 521) still has nobody to answer. A visited gnome is never saved here.
 *
 * I704: by your apartment door too (js/door-gnome.js has the rules). It stays in this slice, its place
 * `door:<street>:<lot>`. Everyone in the hallway sees the gnomes by its doors (the site's block answer, through
 * quarter-feature hallGnomes); ours: only the one nearest you hops and talks, a new line hushes the last, and
 * anyone else's can be reported. When you no longer hold its door the gnome goes from `placed` to your pack in
 * one save, so it is never in both nor in neither (gnomesHome).
 *
 * QA: ?gnomedemo=hall with &homeapt=bog and &streetdemo=GQF0100000001 (303 Froughtful Villa Apartments is yours):
 * one in the pack, and two neighbours' gnomes in the hallway.
 * QA: ?autostart=1&fresh=1&resetgame=1&questoffer=off&homedemo=home&gnomedemo=1 puts one in the pack.
 * window.groddleGnome: state(), place(), bump(id), verbs(id), run(id, verb), menu(id), answer(value),
 * teach(value). Canvas: gnomes (id@x:state:dir:phrases per gnome here, ';'), gnomePlace, gnomeLast.
 */
import { addItem, countItem, removeItem } from '../inventory.js?v=f2b875a0';
import { packPickupRefused, packPickupRoom, packPickupVerb } from '../pickup-room.js?v=d72989e8';
import { readVisitScene } from '../neighbours-mp.js?v=f4321834';
import { frameTexture, sourceFromUrl } from '../textures.js?v=11bd5173';
import { GNOME_ART, GNOME_ART_DIR } from '../garden-gnome-art.js?v=994b7c76';
import { filterText } from '../word-filter.js?v=bbb92ee0';
import { HOME_INTERIOR_TSID, HOME_STREET_TSID } from '../homes.js?v=25fc3f8b';
import { homeRoomOfKey } from '../home-rooms.js?v=6bb87bd6';
import { homesFeature } from './homes-feature.js?v=1490434b';
import {
  GNOME_CLASS,
  GNOME_PHRASE_MAX,
  GNOME_TEXT as T,
  GNOME_TIMES,
  bumpGnome,
  createGnomeRuntime,
  forgetPhrase,
  gnomePlaceFor,
  isEstatePlace,
  gnomeCell,
  gnomesHere,
  gnomeScaleX,
  gnomeVisual,
  inGnomeBox,
  learnPhrase,
  normalizeGnome,
  normalizeGnomeSlice,
  placeState,
  resetDirection,
  shiftGnomes,
  teachMenu,
  tickGnome,
} from '../garden-gnome.js?v=2425f17e';
import {
  DOOR_GNOME_TEXT as D,
  doorGnomeSpot,
  doorPlace,
  doorPlaceState,
  gnomesComingHome,
  hallDoorsOf,
  inDoorway,
  nearestGnome,
  readDoorPlace,
} from '../door-gnome.js?v=8e95ead4';
import { openReportView } from '../note-view.js?v=2c43f4c5';

export const GARDEN_GNOME_ID = 'garden-gnome';
/** #1074: how far over your feet Place lets a gnome down in a room (the Giant Icons' PLACE_HAND_UP). */
const GNOME_HAND_UP = 60;
/** #1074: the gnome's body for a press or a drag (its sheet cell is 83x152, mostly air round it). */
const GNOME_GRAB = Object.freeze({ w: 60, h: 96 });
/** I704: its body for a click in a hallway, so its sheet cell's air never covers the door beside it. */
const HALL_HIT = Object.freeze({ w: 58, h: 126 });
const NAME = 'Garden Gnome';

let slice = normalizeGnomeSlice();
/** #1588: when each gnome was set on the piece it stands on (id -> ms), so it sorts with the stacks there. */
let setAt = {};
let engineRef = null;
const drawn = new Map();
let drawnPlace = null;
/** #1074: where a visit's gnomes stood when drawn, '' otherwise. */
let drawnVisitPrint = '';
/** I704: told once that a gnome waits for room in the pack. */
let homeWaiting = false;
/** I704: the doors of the hallway on show. */
let hallDoors = [];
let lastPollAt = 0;
let lastAction = '';
let modal = null;
let demoDone = false;

function placeHere(engine) {
  const tsid = engine.streetTsid;
  const estate = homeRoomOfKey(tsid)?.kind === 'model';
  if (tsid !== HOME_STREET_TSID && tsid !== HOME_INTERIOR_TSID && !estate) return null;
  const scene = homesFeature._state?.()?.scene || null;
  if (scene?.room === 'street' && tsid !== HOME_STREET_TSID) return null;
  if (scene?.room === 'interior' && tsid !== HOME_INTERIOR_TSID && !(estate && scene.model === true)) return null;
  const visiting = engine.mode === 'multiplayer' && Boolean(readVisitScene(tsid));
  return gnomePlaceFor(scene, { inHome: engine.homeContext?.()?.inHome === true, visiting, estates: true });
}

/** I704: the apartment hallway you stand in (quarter-feature hallGnomes), or null; a home is never one. */
function hallHere(engine) {
  if (placeHere(engine)) return null;
  const hall = engine.query?.('hallGnomes', engine) || null;
  if (hall && engine.param?.('gnomedemo') === 'hall') {
    const demo = [[302, 'Zz Ada', ['Mind the step.']], [304, '', ['Welcome to the third floor!']]];
    return { ...hall, others: demo.map(([lot, name, phrases], i) => ({ lot, owner: -10 - i, name, gnome: { ...(doorGnomeSpot(hall.street, lot, 0) || {}), facingLeft: i === 0, phrases } })) };
  }
  return hall;
}

/**
 * What stands in a hallway: your gnomes by the doors you hold (the saved rows themselves, so Teach and Flip
 * change them) and your neighbours'. Each on a clear spot by its door, even if the street has changed since.
 */
function hallShown(engine, hall) {
  const list = [];
  for (const lot of hall.mine || []) {
    const g = slice.placed.find((x) => x.place === doorPlace(hall.street.tsid, lot));
    const at = g ? doorGnomeSpot(hall.street, lot, g.x) : null;
    if (at) list.push({ g: Object.assign(g, at), own: true });
  }
  for (const o of hall.others) {
    const at = doorGnomeSpot(hall.street, o.lot, o.gnome.x);
    if (!at) continue;
    const g = normalizeGnome(o.gnome);
    // A player you block says nothing to you here either (the site already sends no words).
    if (engine.query?.('realtimeHidden', o.owner) === true) g.phrases = [];
    list.push({ g: { ...g, ...at, id: `door-${o.lot}`, place: doorPlace(hall.street.tsid, o.lot) }, own: false, name: o.name || D.neighbor });
  }
  return { key: `hall:${hall.street.tsid}`, hall: true, doors: hallDoorsOf(hall.street), list };
}

/** Whether a gnome set down where you stand goes by your door here: { enabled, reason, lot }. */
function hallPlace(engine, hall) {
  const taken = slice.placed.map((g) => readDoorPlace(g.place)).filter((d) => d && doorPlace(hall.street.tsid, d.lot) === doorPlace(d.street, d.lot)).map((d) => d.lot);
  return doorPlaceState(hall.street, { mine: hall.mine, taken, x: engine.player?.x ?? 0, y: engine.player?.y ?? 0 });
}

/** The gnomes by doors here follow the list: gone ones leave, new or changed ones are drawn, the rest carry on. */
function syncHall(engine, here) {
  hallDoors = here.doors;
  const print = (it) => JSON.stringify([it.own, it.g.x, it.g.y, ...(it.own ? [] : [it.name, it.g.facingLeft, it.g.phrases])]);
  const want = new Map(here.list.map((it) => [it.g.id, it]));
  let changed = false;
  for (const [id, e] of drawn) {
    const it = want.get(id);
    if (it && e.print === print(it)) continue;
    engine.unregister?.(e.target);
    if (!e.holder.destroyed) e.holder.destroy({ children: true });
    drawn.delete(id);
    changed = true;
  }
  for (const it of here.list) {
    if (drawn.has(it.g.id)) continue;
    drawOne(engine, it.g, { ...it, hall: true });
    const e = drawn.get(it.g.id);
    if (e) e.print = print(it);
    changed = true;
  }
  if (changed) publish(engine);
}

/** Your gnome by a door here changed: the hallway is told once it is saved. */
function hallChanged(engine, g) {
  if (readDoorPlace(g?.place)) engine.query?.('hallGnomeChanged', engine);
}

/**
 * The gnomes by a door you no longer hold (sold, moved from, or the site says it is not yours) come back to the
 * pack: out of `placed` and into the pack in the same save. With no room it waits where it is, and says so once.
 */
function gnomesHome(engine) {
  if (!slice.placed.some((g) => readDoorPlace(g.place) || isEstatePlace(g.place))) return;
  const back = gnomesComingHome(slice.placed, engine.query?.('apartmentsHeld', engine) || null);
  if (!back.length) {
    homeWaiting = false;
    return;
  }
  let came = 0;
  for (const g of back) {
    if (packPickupRoom(engine, GNOME_CLASS) < 1) {
      if (!homeWaiting) {
        engine.toast?.(D.waiting, 5000);
        engine.pushActivity?.(D.waiting);
      }
      homeWaiting = true;
      break;
    }
    slice.placed = slice.placed.filter((x) => x !== g);
    slice.packed.push(normalizeGnome(g));
    addItem(engine.inv, GNOME_CLASS, 1);
    came += 1;
  }
  if (!came) return;
  engine.toast?.(D.home, 4000);
  engine.pushActivity?.(D.home);
  engine.refreshPack?.();
  engine.save?.();
  act(engine, `home:${came}`);
}

/** One texture per sheet cell, cut once (1x units; js/textures.js swaps the 3x file in on first draw). */
let cellTextures = null;
function gnomeTextures(PIXI) {
  if (cellTextures) return cellTextures;
  const base = sourceFromUrl(`${GNOME_ART_DIR}${GNOME_ART.file}`);
  const { w, h } = GNOME_ART.cell;
  cellTextures = Array.from({ length: GNOME_ART.cells }, (_, k) =>
    frameTexture(base, new PIXI.Rectangle((k % GNOME_ART.cols) * w, Math.floor(k / GNOME_ART.cols) * h, w, h)));
  return cellTextures;
}

function publishArt(engine) {
  engine.setData?.('gnomeArt', [...drawn.values()].map((e) => `${e.vis?.label || ''}:${e.cell}`).join(';'));
}

function publish(engine) {
  publishArt(engine);
  engine.setData?.('gnomes', [...drawn.values()].map((e) => `${e.g.id}@${e.g.x}:${e.rt.state}:${e.rt.dir}:${e.g.phrases.length}`).join(';'));
  engine.setData?.('gnomePlace', drawnPlace || '');
  engine.setData?.('gnomeLast', lastAction);
}

function closeModal() {
  modal?.remove();
  modal = null;
}

function clearDrawn(engine) {
  closeModal();
  for (const e of drawn.values()) {
    engine.unregister?.(e.target);
    if (!e.holder.destroyed) e.holder.destroy({ children: true });
  }
  drawn.clear();
}

/**
 * What stands here to draw: your own gnomes in your own home ({ key: the place, own: true }), or,
 * online on a visit, the owner's in the room you stand in ({ key: visit:<owner>:<place>, own: false,
 * name: whose }); null anywhere else.
 */
function shownHere(engine) {
  const ownPlace = placeHere(engine);
  const multiplayer = engine.mode === 'multiplayer';
  const scene = !ownPlace && multiplayer ? readVisitScene(engine.streetTsid) : null;
  const hall = !ownPlace && !scene ? hallHere(engine) : null;
  if (hall) return hallShown(engine, hall);
  const visit = scene ? engine.query?.('homeVisitGnomes', engine) : null;
  return gnomesHere({ ownPlace, placed: slice.placed, multiplayer, scene, visit });
}

function drawOne(engine, g, { own = true, name = '', hall = false } = {}) {
  const { PIXI } = engine;
  if (!PIXI || !engine.entityLayer) return;
  const textures = gnomeTextures(PIXI);
  const holder = new PIXI.Container();
  // The canvas's bottom is the ground under its feet (getAssetInfo 794-796: bottom-centre).
  const body = new PIXI.Sprite(textures[GNOME_ART.frames[0]]);
  body.anchor.set(GNOME_ART.anchor.x, GNOME_ART.anchor.y);
  holder.addChild(body);
  holder.x = g.x;
  holder.y = g.y;
  holder.zIndex = 14;
  engine.entityLayer.addChild(holder);
  // #1588: set on a piece, it draws in that piece's holder with the stacks set there (LocationRenderer.as 1477-1497).
  if (g.on != null) engine.query?.('homeHangOnPiece', holder, g.on, own ? setAt[g.id] || 0 : 0, engine);
  if (hall) Object.assign(holder, { _worldHitW: HALL_HIT.w, _worldHitH: HALL_HIT.h });
  const rt = createGnomeRuntime(g);
  holder.scale.x = gnomeScaleX(rt.dir);
  const target = engine.register?.({
    classId: GNOME_CLASS,
    featureId: GARDEN_GNOME_ID,
    label: NAME,
    sprite: holder,
    gnomeId: g.id,
    // Someone else's gnome has no verbs for a visitor (InteractionMenu.as: no choices, a growl).
    ...(own ? {} : { subtitle: T.theirs(name), emptyMenuGrowl: T.theirs(name) }),
  });
  drawn.set(g.id, { g, rt, holder, target, body, own, hall, hungOn: g.on ?? null, vis: gnomeVisual(null, rt.state, Date.now(), GNOME_ART), cell: GNOME_ART.frames[0] });
}

function redraw(engine, here) {
  clearDrawn(engine);
  drawnPlace = here?.key || null;
  if (here?.hall) syncHall(engine, here);
  else if (here) for (const g of here.list) drawOne(engine, g, here);
  publish(engine);
}

function say(engine, e, text, ms) {
  if (e.target) engine.say?.(e.target, filterText(text), ms);
}

function act(engine, action) {
  lastAction = action;
  publish(engine);
}

/** The pack's copies and what they know: a gnome sold or given away takes the oldest with it. */
function trimPacked(engine) {
  const have = countItem(engine.inv, GNOME_CLASS);
  while (slice.packed.length > have) slice.packed.shift();
}

function placeFromPack(engine) {
  const hall = hallHere(engine);
  const door = hall ? hallPlace(engine, hall) : null;
  const doorRest = door?.enabled && engine.player ? doorGnomeSpot(hall.street, door.lot, engine.player.x) : null;
  const place = doorRest ? doorPlace(hall.street.tsid, door.lot) : placeHere(engine);
  if (!place || countItem(engine.inv, GNOME_CLASS) < 1 || !engine.player) return false;
  trimPacked(engine);
  if (!removeItem(engine.inv, GNOME_CLASS, 1)) return false;
  const kept = normalizeGnome(slice.packed.pop() || {});
  // #1074: in a room it rests where a stack let down from your hands would, a table top under it included.
  const rest = doorRest || engine.query?.('homeRestSpot', engine.player.x, engine.player.y - GNOME_HAND_UP, engine);
  const g = {
    ...kept,
    id: `g${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`,
    place,
    x: Math.round(rest ? rest.x : engine.player.x),
    y: Math.round(rest ? rest.y : engine.player.y),
    ...(Number.isInteger(rest?.on) ? { on: rest.on } : {}),
  };
  slice.placed.push(g);
  if (g.on != null) setAt[g.id] = Date.now();
  if (doorRest) syncHall(engine, hallShown(engine, hall));
  else if (place === drawnPlace) drawOne(engine, g);
  engine.playSound?.('ITEM_DROP', { volume: 0.6 });
  engine.refreshPack?.();
  engine.save?.();
  hallChanged(engine, g);
  act(engine, `placed:${g.id}`);
  return true;
}

function pickUp(engine, e) {
  if (packPickupRefused(engine, GNOME_CLASS)) {
    act(engine, 'pickup:full');
    return true;
  }
  slice.placed = slice.placed.filter((g) => g.id !== e.g.id);
  slice.packed.push(normalizeGnome(e.g));
  engine.unregister?.(e.target);
  if (!e.holder.destroyed) e.holder.destroy({ children: true });
  drawn.delete(e.g.id);
  addItem(engine.inv, GNOME_CLASS, 1);
  engine.refreshPack?.();
  engine.save?.();
  hallChanged(engine, e.g);
  act(engine, `pickup:${e.g.id}`);
  return true;
}

/** A small card in the verb menu's style, for the teach conversation and its input box. */
function card(engine, title, build) {
  closeModal();
  if (typeof document === 'undefined') return null;
  const host = document.getElementById('verb-menu')?.parentElement || document.body;
  const wrap = document.createElement('div');
  wrap.className = 'verb-menu gnome-modal';
  wrap.setAttribute('role', 'dialog');
  wrap.setAttribute('aria-modal', 'true');
  wrap.innerHTML = `<div class="verb-menu-card">
      <div class="verb-menu-head"><div class="verb-menu-title"></div><button type="button" class="verb-menu-x" aria-label="Cancel">×</button></div>
      <div class="gnome-modal-body" style="padding:0.2rem 0.85rem 0.85rem;display:grid;gap:0.55rem"></div>
    </div>`;
  wrap.querySelector('.verb-menu-title').textContent = title;
  wrap.querySelector('.verb-menu-x').addEventListener('click', closeModal);
  wrap.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      closeModal();
    }
    ev.stopPropagation();
  });
  build(wrap.querySelector('.gnome-modal-body'));
  host.appendChild(wrap);
  modal = wrap;
  (wrap.querySelector('input') || wrap.querySelector('button.verb-choice'))?.focus?.();
  return wrap;
}

function answerMenu(engine, e, value) {
  closeModal();
  if (value === 'teach') return openTeachInput(engine, e);
  const m = /^forget-(\d+)$/.exec(String(value));
  if (m && forgetPhrase(e.g, Number(m[1]))) {
    say(engine, e, T.forgot, 2500);
    engine.save?.();
    hallChanged(engine, e.g);
    act(engine, `forgot:${e.g.id}`);
  }
  return true;
}

function openTeachMenu(engine, e) {
  const menu = teachMenu(e.g.phrases);
  card(engine, NAME, (body) => {
    const line = document.createElement('p');
    line.style.margin = '0';
    line.textContent = menu.text;
    body.appendChild(line);
    for (const choice of menu.choices) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'verb-choice';
      b.dataset.gnomeChoice = choice.value;
      b.textContent = filterText(choice.label);
      b.addEventListener('click', () => answerMenu(engine, e, choice.value));
      body.appendChild(b);
    }
  });
  act(engine, `teach:${e.g.id}`);
  return true;
}

function teachPhrase(engine, e, value) {
  closeModal();
  const phrase = learnPhrase(e.g, value);
  if (!phrase) return false;
  say(engine, e, T.boom(phrase), GNOME_TIMES.boomMs);
  engine.save?.();
  hallChanged(engine, e.g);
  act(engine, `learned:${e.g.id}:${e.g.phrases.length}`);
  return true;
}

function openTeachInput(engine, e) {
  card(engine, T.inputTitle, (body) => {
    const form = document.createElement('form');
    form.style.display = 'grid';
    form.style.gap = '0.55rem';
    const label = document.createElement('label');
    label.textContent = T.inputLabel;
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = GNOME_PHRASE_MAX;
    input.autocomplete = 'off';
    input.style.cssText = 'font:inherit;padding:0.45rem 0.6rem;border:1px solid #d9ccb3;border-radius:8px;background:#fff';
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:0.5rem;justify-content:flex-end';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'verb-choice';
    cancel.style.width = 'auto';
    cancel.textContent = 'Cancel';
    cancel.addEventListener('click', closeModal);
    const ok = document.createElement('button');
    ok.type = 'submit';
    ok.className = 'verb-choice';
    ok.style.width = 'auto';
    ok.textContent = 'OK';
    row.append(cancel, ok);
    form.append(label, input, row);
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      teachPhrase(engine, e, input.value);
    });
    body.appendChild(form);
  });
  return true;
}

function setupDemo(engine) {
  if (demoDone || !['1', 'hall'].includes(engine.param?.('gnomedemo'))) return;
  demoDone = true;
  addItem(engine.inv, GNOME_CLASS, Math.max(1, Number(engine.param?.('gnomecount')) || 1));
  engine.refreshPack?.();
  if (typeof window !== 'undefined') {
    const entry = (id) => drawn.get(id);
    window.groddleGnome = {
      state: () => ({ place: placeHere(engine), slice, drawn: [...drawn.values()].map((e) => ({ ...e.g, state: e.rt.state, dir: e.rt.dir })) }),
      place: () => placeFromPack(engine),
      bump: (id) => { const e = entry(id); return e ? bump(engine, e, engine.player?.x ?? 0) : null; },
      verbs: (id) => gardenGnomeFeature.verbsFor(entry(id)?.target),
      run: (id, verb) => gardenGnomeFeature.runVerb(entry(id)?.target, verb, engine),
      answer: (id, value) => answerMenu(engine, entry(id), value),
      teach: (id, value) => teachPhrase(engine, entry(id), value),
    };
  }
}

function bump(engine, e, playerX) {
  const res = bumpGnome(e.g, e.rt, { x: e.g.x, playerX, now: Date.now() });
  if (res) act(engine, `bump:${res}:${e.g.id}`);
  return res;
}

/** Report on a neighbour's gnome, in the game's own report card (js/note-view.js), as a framed Snap's. */
function openReport(engine, e) {
  const door = readDoorPlace(e.g.place);
  if (!door) return false;
  openReportView({
    kicker: D.reportKicker,
    title: D.reportTitle,
    label: D.reportLabel,
    hint: D.reportHint,
    send: D.reportSend,
    onSend: async (why) => {
      try {
        const sent = engine.query?.('hallGnomeReport', door.street, door.lot, String(why || '').slice(0, 500));
        if (!sent) return { ok: false, text: D.reportFailed };
        await sent;
        engine.toast?.(D.reportSent, 2600);
        return { ok: true, text: D.reportSent };
      } catch (err) {
        return { ok: false, text: String(err?.message || D.reportFailed) };
      }
    },
  });
  act(engine, `report:${e.g.id}`);
  return true;
}

export const gardenGnomeFeature = {
  id: GARDEN_GNOME_ID,

  onTick(dtMs, now, engine) {
    if (!engine.started) return;
    engineRef = engine;
    setupDemo(engine);
    const t = Date.now();
    if (t - lastPollAt >= 250) {
      lastPollAt = t;
      trimPacked(engine);
      gnomesHome(engine);
      const here = shownHere(engine);
      // #1074: on a visit, the owner moving a gnome (a home refresh brings the new list) draws it again.
      const seen = here && !here.own && !here.hall ? here.list.map((g) => `${g.id}@${g.x},${g.y}`).join(';') : '';
      if ((here?.key || null) !== drawnPlace || seen !== drawnVisitPrint) {
        drawnVisitPrint = seen;
        redraw(engine, here);
      } else if (here?.hall) syncHall(engine, here);
    }
    const p = engine.player;
    let changed = false;
    let artChanged = false;
    const inHall = Boolean(drawnPlace?.startsWith('hall:'));
    const nearest = inHall && p ? nearestGnome(drawn.values(), p.x, (g) => inGnomeBox(g, p.x, p.y)) : null;
    // Standing at a door, Enter is the door's alone: a gnome beside it takes a click there, and Enter a step away.
    const atDoor = inHall && p ? inDoorway(hallDoors, p.x, p.y) : false;
    for (const e of drawn.values()) {
      if (inHall && e.target) e.target.clickOnly = atDoor;
      if (p) {
        const inside = inHall ? e === nearest : inGnomeBox(e.g, p.x, p.y);
        if (inside && !e.rt.inside) bump(engine, e, p.x);
        e.rt.inside = inside;
      }
      const before = e.rt.state;
      const out = tickGnome(e.g, e.rt, t);
      if (out?.say && inHall && e === nearest) for (const o of drawn.values()) if (o !== e && o.target) engine.closeSay?.(o.target, { now: true });
      if (out?.say && (!inHall || e === nearest)) say(engine, e, out.say, out.ms);
      if (before !== e.rt.state) changed = true;
      e.holder.scale.x = gnomeScaleX(e.rt.dir);
      const label = e.vis.label;
      e.vis = gnomeVisual(e.vis, e.rt.state, t, GNOME_ART);
      const cell = gnomeCell(GNOME_ART, e.vis.label, t - e.vis.at);
      if (cell !== e.cell && !e.body.destroyed) {
        e.cell = cell;
        e.body.texture = cellTextures[cell];
      }
      if (label !== e.vis.label) artChanged = true;
    }
    if (changed) publish(engine);
    else if (artChanged) publishArt(engine);
  },

  onStreetClear(engine) {
    clearDrawn(engine || engineRef || {});
    drawnPlace = null;
  },

  verbsFor(target, engine) {
    const e = drawn.get(target?.gnomeId);
    if (!e) return null;
    // Its owner's alone: Teach, Flip and Pick up are hidden from anyone else (state null in the source).
    // I704, ours: a neighbour's by its door can be reported for what it says (online; the site has the words).
    if (!e.own && e.hall && e.g.phrases.length && (engine || engineRef)?.mode === 'multiplayer') return [{ id: 'report', label: D.report, enabled: true, tooltip: D.reportTip }];
    if (!e.own) return [];
    return [
      { id: 'teach', label: 'Teach', enabled: true, tooltip: T.teachTip },
      { id: 'flip', label: 'Flip', enabled: true, tooltip: T.flipTip },
      packPickupVerb(engine || engineRef, GNOME_CLASS, { id: 'pickup', label: 'Pick up', enabled: true, tooltip: T.pickupTip }),
    ];
  },

  runVerb(target, verbId, engine) {
    const e = drawn.get(target?.gnomeId);
    if (e && !e.own && verbId === 'report' && e.hall) return openReport(engine, e);
    if (!e || !e.own) return false;
    if (verbId === 'teach') return openTeachMenu(engine, e);
    if (verbId === 'pickup') return pickUp(engine, e);
    if (verbId === 'flip') {
      e.g.facingLeft = !e.g.facingLeft;
      resetDirection(e.g, e.rt, Date.now());
      engine.pushActivity?.(`You flipped a ${NAME}.`); // buildVerbMessage(1, 'flip', 'flipped', ...)
      engine.save?.();
      hallChanged(engine, e.g);
      act(engine, `flip:${e.g.id}`);
      return true;
    }
    return false;
  },

  packVerbs(classTsid, engine) {
    if (classTsid !== GNOME_CLASS) return null;
    const hall = hallHere(engine);
    let state = hall ? hallPlace(engine, hall) : placeState(placeHere(engine));
    if (!hall && !state.enabled && engine.query?.('apartmentsHeld', engine)?.length) state = { ...state, reason: D.placeOnly };
    return [{ id: 'gnome_place', label: 'Place', tooltip: T.placeTip, enabled: state.enabled, reason: state.reason, primary: true }];
  },

  runPackVerb(classTsid, verbId, engine) {
    if (classTsid !== GNOME_CLASS || verbId !== 'gnome_place') return false;
    return placeFromPack(engine);
  },

  /**
   * G640: homes-feature's shiftShownRoom says a home room's contents moved by dx in world x (the
   * home street grew to the left, or the back yard did): your own gnomes there move with the house,
   * as the street's stacks and the Craftybot do. homes-feature saves after asking. Null so every
   * feature hears it.
   */
  /**
   * #1074 (homes-feature placedThings): your own gnomes in the room on show, to move in Decoration
   * Mode or by a press-and-drag (Glitch: a takeable stack in the location, keys_in_location p:
   * pickup, so HandOfDecorator.as dragged it as any stack). homes-feature changes x, y and `on`.
   */
  homePlacedThings(engine) {
    if (!drawnPlace || drawnPlace.startsWith('visit:') || drawnPlace !== placeHere(engine)) return null;
    return [...drawn.values()].filter((e) => e.own && !e.holder.destroyed && slice.placed.includes(e.g)).map((e) => ({
      featureId: GARDEN_GNOME_ID,
      id: e.g.id,
      label: NAME,
      classTsid: GNOME_CLASS,
      row: e.g,
      target: e.target,
      box: () => ({ x: e.g.x - GNOME_GRAB.w / 2, y: e.g.y - GNOME_GRAB.h, w: GNOME_GRAB.w, h: GNOME_GRAB.h }),
      moved: (eng) => {
        e.holder.x = e.g.x;
        e.holder.y = e.g.y;
        // #1588: set on a piece (or another one) now: it goes in front of what is there; riding its piece keeps its turn.
        if (e.g.on == null) delete setAt[e.g.id];
        else if ((e.hungOn ?? null) !== e.g.on) setAt[e.g.id] = Date.now();
        e.hungOn = e.g.on ?? null;
        eng?.query?.('homeHangOnPiece', e.holder, e.hungOn, setAt[e.g.id] || 0, eng);
        eng?.save?.();
        if (eng) act(eng, `moved:${e.g.id}`);
      },
      pickUp: (eng) => pickUp(eng, e),
    }));
  },

  homeRoomShifted(room, dx, engine) {
    const moved = shiftGnomes(slice.placed, room, dx);
    if (!moved.length) return null;
    for (const g of moved) {
      const e = drawn.get(g.id);
      if (e?.own && e.g === g && !e.holder.destroyed) e.holder.x = g.x;
    }
    lastAction = `shifted:${room}:${Math.round(dx)}:${moved.length}`;
    if (engine) publish(engine);
    return null;
  },

  /** verbs.drop 320-341: "Replaced by place". */
  packDropBlockReason(classTsid) {
    return classTsid === GNOME_CLASS ? T.useInstead : null;
  },

  save() {
    const out = {};
    if (slice.placed.length) out.placed = slice.placed.map((g) => ({ ...g }));
    if (slice.packed.length) out.packed = slice.packed.map((g) => ({ ...g }));
    // #1588: `setAt` kept only for gnomes still on a piece.
    const kept = Object.fromEntries(slice.placed.filter((g) => g.on != null && setAt[g.id]).map((g) => [g.id, setAt[g.id]]));
    if (Object.keys(kept).length) out.setAt = kept;
    return Object.keys(out).length ? out : undefined;
  },

  restore(seed) {
    slice = normalizeGnomeSlice(seed || {});
    setAt = {};
    for (const [id, ms] of Object.entries(seed?.setAt || {})) if (Number.isFinite(ms) && ms > 0) setAt[String(id)] = Math.floor(ms);
    drawnPlace = null;
    if (engineRef) redraw(engineRef, shownHere(engineRef));
  },

  /** Tests. */
  _reset() {
    slice = normalizeGnomeSlice();
    setAt = {};
    engineRef = null;
    drawn.clear();
    drawnPlace = null;
    drawnVisitPrint = '';
    homeWaiting = false;
    lastPollAt = 0;
    lastAction = '';
    modal = null;
    demoDone = false;
  },
};
