/**
 * Signpost to your places (I947, Austin 2026-12-30, ours; a Testers' Lab opt-in). The rules and words are
 * js/places-signpost.js, the boards and outlines js/places-marks.js.
 *
 *  - Outside the front door of every place you have (PLACE_DOORS, outsideDoor; never in a room, #2261), two planks on a
 *    stake with an outline of each of your homes. A click opens them on the map (js/ui/places-map.js), and a press
 *    there goes to that place's door, by the trip the Home window makes.
 *  - On a friend's home street the homes are the ones the site tells (home-street-mp-feature homePlacesAsk): a place whose
 *    name they hide is not among them, and there is no sign where the home you visit names nobody.
 *  - query('placesSignpostFlag', on, engine): the Lab's switch.
 *
 * QA (solo): ?placesign=1 turns it on. Canvas data placesSign: the homes' words, or 'off'.
 */
import {
  PLACES_SIGNPOST_ID, PLACES_SIGN_TEXT as T, PLACE_DOORS, outsideDoor, placeList, placesSignChoice, placesSignEnabled, setPlacesSignChoice,
} from '../places-signpost.js?v=0';
import { SIGN_MARK, SIGN_TILT, boardFile, markFile, signLayout } from '../places-marks.js?v=0';
import { openPlacesMap } from '../ui/places-map.js?v=0';
import { textureFromUrl } from '../textures.js?v=0';

const CLASS = 'places_signpost';
const LOOK_MS = 300;
/** A friend's places are asked for again after this long. */
const ASK_MS = 60000;

let lookAt = 0;
let drawn = null;
/** The friend's places last asked for: { key, at, rows } (rows null while the site has not said). */
let theirs = null;

function drop(engine) {
  if (!drawn) return;
  const { target, box } = drawn;
  drawn = null;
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

function draw(engine, door, { homes, name, owner = 0 }) {
  const { PIXI } = engine;
  const { board, spots } = signLayout(homes.length);
  const box = new PIXI.Container();
  const wood = new PIXI.Sprite(textureFromUrl(boardFile(board.id)));
  wood.anchor.set(0.5, 1);
  wood.width = board.w;
  wood.height = board.h;
  // The picture's last 4 px are the shadow in front of the stake.
  wood.y = 4;
  const face = new PIXI.Container();
  face.y = -board.mid;
  face.rotation = (SIGN_TILT * Math.PI) / 180;
  spots.forEach((at, i) => {
    const mark = new PIXI.Sprite(textureFromUrl(markFile(homes[i].kind)));
    mark.anchor.set(0.5, 0.5);
    mark.width = SIGN_MARK.w;
    mark.height = SIGN_MARK.h;
    mark.x = at.x;
    mark.y = at.y;
    face.addChild(mark);
  });
  box.addChild(wood, face);
  box.x = Math.round(door.x);
  box.y = Math.round(door.y) + 2;
  box.zIndex = 10;
  box.label = 'places-signpost';
  box._worldHitW = board.w - 20;
  box._worldHitH = board.h - 4;
  box._promptLift = board.h + 6;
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
  drawn = { key: '', target, box, homes, owner, name, door: door.target || null };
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
  }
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
    lookAt = 0;
    look(engine);
    engine.save?.();
    return placesSignChoice().on;
  },

  save() {
    return placesSignChoice().on ? { on: true } : undefined;
  },

  restore(saved) {
    setPlacesSignChoice(saved?.on === true);
  },
};
