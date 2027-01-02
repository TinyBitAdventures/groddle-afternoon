/**
 * Signpost to your places (I947, Austin 2026-12-30, ours; a Testers' Lab opt-in). The rules and words are
 * js/places-signpost.js, the boards and outlines js/places-marks.js.
 *
 *  - Outside the front door of every place you have (PLACE_DOORS, outsideDoor; never in a room, #2261), an outline of each
 *    of your homes: on a small sign, on a board under a treehouse's name plank, or over an apartment's door. A click opens them on the map (js/ui/places-map.js), and a press
 *    there goes to that place's door, by the trip the Home window makes.
 *  - On a friend's home street the homes are the ones the site tells (home-street-mp-feature homePlacesAsk): a place whose
 *    name they hide is not among them, and there is no sign where the home you visit names nobody.
 *  - query('placesSignpostFlag', on, engine): the Lab's switch.
 *
 * QA (solo): ?placesign=1 turns it on. Canvas data placesSign: the homes' words, or 'off'.
 */
import {
  PLACES_SIGNPOST_ID, PLACES_SIGN_LOOK, PLACES_SIGN_TEXT as T, PLACE_DOORS, outsideDoor, placeList, placesSignChoice, placesSignEnabled, setPlacesSignChoice,
} from '../places-signpost.js?v=0a0b647e';
import { HUNG_BOARDS, HUNG_SCALE, OVER_DOOR, SIGN_MARK, SIGN_SCALE, SIGN_TILT, boardFile, markFile, overDoorLayout, signLayout } from '../places-marks.js?v=697c9138';
import { openPlacesMap } from '../ui/places-map.js?v=a16298f4';
import { textureFromUrl } from '../textures.js?v=11bd5173';

const CLASS = 'places_signpost';
/** In front of a home street's Mailbox and Vine Radio (30, 31), behind everybody who walks by (50). */
const SIGN_Z = 32;
/** From the top of the outlines over an apartment's door up to a phone's [Tap] chip. */
const PROMPT_GAP = 8;
const LOOK_MS = 300;
/** A friend's places are asked for again after this long. */
const ASK_MS = 60000;

let lookAt = 0;
let drawn = null;
/** On since before the sign got small, and not told of it yet. */
let untold = false;
/** The friend's places last asked for: { key, at, rows } (rows null while the site has not said). */
let theirs = null;

function drop(engine) {
  if (!drawn) return;
  const { target, box, lifted } = drawn;
  drawn = null;
  if (lifted && !lifted.sprite.destroyed) lifted.sprite._promptLift = lifted.was;
  engine.unregister?.(target);
  if (box && !box.destroyed) box.destroy({ children: true });
  engine.setData?.('placesSign', 'off');
}

/** The front door the post belongs to here, or null: { target, kind, mine, dx }. */
function doorHere(engine) {
  for (const target of engine.interactables || []) {
    const at = PLACE_DOORS[target?.classId];
    if (!at || !target.sprite || target.sprite.destroyed) continue;
    // Your house's door has the same class inside and out: the post stands outside.
    if (target.classId === 'home_door' && target.state?.room !== 'street') continue;
    return { target, ...at, x: target.sprite.x + at.dx, y: engine.groundY || target.sprite.y };
  }
  // Your other places, from the street outside.
  if (!engine.street?.quarter) return null;
  const at = outsideDoor(engine.street, engine.query?.('placesMine', engine), engine.player?.x ?? 0, gnomesAt(engine));
  if (at?.how === 'hung') {
    const nail = engine.query?.('placesHangAt', at.lot, engine);
    return nail ? { ...at, ...nail, mine: true } : null;
  }
  return at && { ...at, mine: true };
}

/** Where the Garden Gnomes here stand. */
const gnomesAt = (engine) => (engine.interactables || []).filter((t) => t?.classId === 'npc_garden_gnome' && t.sprite && !t.sprite.destroyed).map((t) => t.sprite.x);

/** A friend's homes, from the site's answer; [] until it comes, and where their home names nobody. */
function theirHomes(engine, door) {
  const visit = engine.query?.('homeVisitHere', engine);
  if (!visit?.owner || visit.hidden) return { homes: [], name: '' };
  const at = 'house';
  const key = String(visit.owner);
  if (theirs?.key !== key || Date.now() - theirs.at > ASK_MS) {
    const ask = { key, at: Date.now(), rows: theirs?.key === key ? theirs.rows : null };
    theirs = ask;
    engine.query?.('homePlacesAsk', visit.owner, at, engine)?.then?.((rows) => { ask.rows = Array.isArray(rows) ? rows : []; }, () => { ask.rows ||= []; });
  }
  const rows = theirs.rows || [];
  const homes = engine.query?.('placesTheirs', rows.filter((r) => r.street), engine) || [];
  return {
    homes: placeList(homes, { house: rows.some((r) => r.kind === 'house'), at }),
    name: visit.name,
    owner: visit.owner,
  };
}

function homesHere(engine, door) {
  if (!door.mine) return theirHomes(engine, door);
  const mine = (engine.query?.('placesMine', engine) || []).map((r) => ({ ...r, mine: true, here: r.kind === door.kind && r.lot === door.lot && r.street.slice(1) === engine.street?.tsid?.slice(1) }));
  return { homes: placeList(mine, { at: door.kind }), name: '' };
}

function markSprite(PIXI, file, w, h, { x, y, turn = 0 }) {
  const mark = new PIXI.Sprite(textureFromUrl(file));
  mark.anchor.set(0.5, 0.5);
  mark.width = w;
  mark.height = h;
  mark.x = x;
  mark.y = y;
  mark.rotation = turn;
  return mark;
}

/** The outlines on a board: on its stake, or hung by its cords (`door.how`), its foot at 0, 0. */
function boardView(PIXI, door, homes) {
  const hung = door.how === 'hung';
  const { board, spots } = signLayout(homes.length, hung ? HUNG_BOARDS : undefined);
  const k = hung ? HUNG_SCALE : SIGN_SCALE;
  const box = new PIXI.Container();
  const all = new PIXI.Container();
  const wood = new PIXI.Sprite(textureFromUrl(boardFile(board.id)));
  wood.anchor.set(0.5, hung ? 0 : 1);
  wood.width = board.w;
  wood.height = board.h;
  // The picture's last 4 px are the shadow in front of the stake.
  wood.y = hung ? 0 : 4;
  const face = new PIXI.Container();
  face.y = hung ? board.mid : -board.mid;
  face.rotation = hung ? 0 : (SIGN_TILT * Math.PI) / 180;
  spots.forEach((at, i) => face.addChild(markSprite(PIXI, markFile(homes[i].kind), SIGN_MARK.w, SIGN_MARK.h, at)));
  all.addChild(wood, face);
  all.scale.set(k);
  if (hung) {
    all.y = -board.h * k;
    all.rotation = door.turn || 0;
  }
  box.addChild(all);
  box._worldHitW = (board.w - 20) * k;
  box._worldHitH = (board.h - 4) * k;
  return { box, x: door.x, y: door.y + (hung ? board.h * k : 2) };
}

/** Only the outlines, along the arch of an apartment's door. */
function overDoorView(PIXI, door, homes) {
  const { spots, w, h } = overDoorLayout(homes.length);
  const box = new PIXI.Container();
  spots.forEach((at, i) => box.addChild(markSprite(PIXI, markFile(homes[i].kind, 'wall'), OVER_DOOR.w, OVER_DOOR.h, at)));
  box._worldHitW = w;
  box._worldHitH = h;
  return { box, x: door.x, y: door.y - OVER_DOOR.lift };
}

/** #2322: a phone's [Tap] chip for the door goes over the outlines on its arch, as it lay on them. Gives back what it was. */
function liftPrompt(engine, door, h) {
  const sprite = (engine.interactables || []).find((t) => t?.sprite && !t.sprite.destroyed && t.classId === 'quarter_lot' && Number(t.quarterLot) === door.lot)?.sprite;
  if (!sprite) return null;
  const was = sprite._promptLift;
  sprite._promptLift = sprite.y - (door.y - OVER_DOOR.lift - h) + PROMPT_GAP;
  return { sprite, was };
}

function draw(engine, door, { homes, name, owner = 0 }) {
  const { PIXI } = engine;
  const stands = !door.how || door.how === 'stands';
  const { box, x, y } = door.how === 'over' ? overDoorView(PIXI, door, homes) : boardView(PIXI, door, homes);
  box.x = Math.round(x);
  box.y = Math.round(y);
  // On its stake it stands in front of what else is by the door (#2324: a Vine Radio, 31, hid it).
  box.zIndex = stands ? SIGN_Z : 10;
  box.label = 'places-signpost';
  box._promptLift = box._worldHitH + 8;
  engine.entityLayer.addChild(box);
  const target = engine.register({
    classId: CLASS,
    featureId: PLACES_SIGNPOST_ID,
    label: owner ? T.theirs(name) : T.mine,
    subtitle: homes.map((p) => p.words).join(', '),
    sprite: box,
    state: { owner },
  });
  // One thing to do with it, so a click does it.
  target.firstVerb = true;
  // Over or under the door you stand at, it is clicked; Enter stays the door's.
  if (!stands) Object.assign(target, { clickOnly: true, reachAnywhere: true });
  drawn = { key: '', target, box, homes, owner, name, door: door.target || null, lifted: null };
  engine.setData?.('placesSign', homes.map((p) => p.words).join('|'));
}

const boardsKey = (door, { homes, owner = 0 }) => `${door.kind}:${door.lot || ''}:${Math.round(door.x)}:${owner}:${homes.map((p) => `${p.id}=${p.words}=${p.here ? 1 : 0}`).join(',')}`;

function look(engine) {
  const door = placesSignEnabled(engine) && engine.started && engine.PIXI && engine.entityLayer ? doorHere(engine) : null;
  const here = door ? homesHere(engine, door) : null;
  // One home has nowhere to lead.
  if (!(here?.homes.length > 1)) return drop(engine);
  const key = boardsKey(door, here);
  if (drawn && (drawn.key !== key || drawn.door !== (door.target || null) || drawn.box.destroyed)) drop(engine);
  if (!drawn) {
    draw(engine, door, here);
    drawn.key = key;
    if (untold) {
      untold = false;
      engine.toast?.(T.newLook, 7000);
      engine.save?.();
    }
  }
  // The door is drawn again when its owner's name comes.
  if (door.how === 'over' && (!drawn.lifted || drawn.lifted.sprite.destroyed)) drawn.lifted = liftPrompt(engine, door, drawn.box._worldHitH);
  return undefined;
}

/** To that home's front door, the house's street for the house. */
function go(engine, { owner, name }, home) {
  if (!home.row) {
    if (owner) engine.query?.('visitHome', owner, name, engine);
    else engine.homeTravel?.('teleport');
    return;
  }
  Promise.resolve(engine.query?.('placeDoorGo', home.row, engine)).then((ok) => { if (ok == null) engine.toast?.(T.off, 2600); });
}

export const placesSignpostFeature = {
  id: PLACES_SIGNPOST_ID,

  onTick(_dt, now, engine) {
    if (now < lookAt) return;
    lookAt = now + LOOK_MS;
    if (drawn || placesSignEnabled(engine)) look(engine);
  },

  onStreetClear(engine) {
    // The scene took the post with it.
    if (drawn) engine?.setData?.('placesSign', 'off');
    drawn = null;
  },

  verbsFor(target) {
    if (target?.classId !== CLASS || !drawn) return [];
    return [{ id: 'places_map', label: T.see, tooltip: T.seeTip, enabled: true, reason: '', durationMs: 0 }];
  },

  runVerb(target, verbId, engine) {
    if (target?.classId !== CLASS || verbId !== 'places_map' || !drawn) return false;
    const { owner, name, homes } = drawn;
    openPlacesMap({ title: owner ? T.theirs(name) : T.mine, places: homes, go: (home) => go(engine, { owner, name }, home) });
    return true;
  },

  placesSignpostFlag(next, engine) {
    setPlacesSignChoice(next);
    untold = false;
    lookAt = 0;
    look(engine);
    engine.save?.();
    return placesSignChoice().on;
  },

  save() {
    return placesSignChoice().on ? { on: true, ...(untold ? {} : { look: PLACES_SIGN_LOOK }) } : undefined;
  },

  restore(saved) {
    setPlacesSignChoice(saved?.on === true);
    untold = saved?.on === true && saved.look !== PLACES_SIGN_LOOK;
  },
};
