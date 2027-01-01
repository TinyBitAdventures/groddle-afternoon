/**
 * Signpost to your places (I947, Austin 2026-12-30, ours; a Testers' Lab opt-in). The rules and words are
 * js/places-signpost.js.
 *
 *  - Outside the front door of every place you have (PLACE_DOORS, outsideDoor; never in a room, #2261), a small copy of a street's signpost (Tiny Speck's
 *    post and arm) with a plank to each of your other places and a small picture of its building. A click on a
 *    plank, its number at the post, or the post's menu goes to that place's door, by the trip the Home window makes.
 *  - At a friend's place the planks are the ones the site tells (home-street-mp-feature homePlacesAsk): a place whose
 *    name they hide is not among them, and there is no post where the home you visit names nobody.
 *  - query('placesSignpostFlag', on, engine): the Lab's switch.
 *
 * QA (solo): ?placesign=1 turns it on. Canvas data placesSign: the planks' words, or 'off'.
 */
import {
  PLACES_SIGNPOST_ID, PLACES_SIGN_SCALE, PLACES_SIGN_TEXT as T, PLACE_DOORS, outsideDoor, placePlanks, placesSignChoice, placesSignEnabled, setPlacesSignChoice,
} from '../places-signpost.js?v=ea5331ed';
import { towerMark } from '../apartment-tower-look.js?v=3f16e591';
import { HOUSE_ART_DIR, housePicture } from '../home-house.js?v=3beb44b2';
import {
  SIGNPOST, SIGN_ARM_H, SIGN_FIRST_ARM_Y, addSignBoard, signArmWidth, signLabel,
} from '../street-render.js?v=6c21cd61';
import { anchorBottomCentre } from '../sprite-feet.js?v=71ae6b18';
import { textureFromUrl } from '../textures.js?v=fd83a729';
import { HOME_DOOR_PICTURE } from './homes-feature.js?v=b07961dd';

const CLASS = 'places_signpost';
const LOOK_MS = 300;
/** A friend's places are asked for again after this long. */
const ASK_MS = 60000;
/** Between two planks, in the post's own px: a building picture stands a little taller than its plank. */
const PLANK_STEP = 44;
const PICTURE_H = 46;
const PICTURE_W = 48;
/** The foot of a full tall picture, from the middle of its plank; a lower one stands in the same middle. */
const PICTURE_FOOT = PICTURE_H / 2 - 2;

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

/** A friend's planks, from the site's answer; [] until it comes, and where their home names nobody. */
function theirPlanks(engine, door) {
  const visit = engine.query?.('homeVisitHere', engine);
  if (!visit?.owner || visit.hidden) return { planks: [], name: '' };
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
    planks: placePlanks(homes, { house: rows.some((r) => r.kind === 'house'), at }),
    name: visit.name,
    owner: visit.owner,
  };
}

function planksHere(engine, door) {
  if (!door.mine) return theirPlanks(engine, door);
  const mine = (engine.query?.('placesMine', engine) || []).map((r) => ({ ...r, mine: true, here: r.kind === door.kind && r.lot === door.lot && r.street.slice(1) === engine.street?.tsid?.slice(1) }));
  return { planks: placePlanks(mine, { at: door.kind }), name: '' };
}

/** A house drawn small from its own pieces, its bottom middle at 0,0. */
function houseMark(PIXI, house, style) {
  const box = new PIXI.Container();
  const pic = housePicture(house, style);
  for (const p of pic.pieces) {
    const s = new PIXI.Sprite(textureFromUrl(p.img || `${HOUSE_ART_DIR}${p.file}`));
    s.width = p.width;
    s.height = p.height;
    if (p.flip) s.scale.x *= -1;
    s.x = p.left - pic.w / 2 + (p.flip ? p.width : 0);
    s.y = p.top - pic.h;
    box.addChild(s);
  }
  const k = Math.min(PICTURE_H / Math.max(1, pic.h), PICTURE_W / Math.max(1, pic.w));
  box.scale.set(k);
  box.y = PICTURE_FOOT - (PICTURE_H - pic.h * k) / 2;
  return box;
}

/** One picture file, sized once it is in (its own shape kept), its bottom middle at 0,0. */
function pictureMark(PIXI, url) {
  const s = new PIXI.Sprite(textureFromUrl(url));
  anchorBottomCentre(s, 'held');
  s.visible = false;
  const fit = () => {
    const { width: w, height: h } = s.texture || {};
    if (!(w > 1 && h > 1)) return false;
    const k = Math.min(PICTURE_H / h, PICTURE_W / w);
    s.scale.set(k);
    s.y = PICTURE_FOOT - (PICTURE_H - h * k) / 2;
    s.visible = true;
    return true;
  };
  return { sprite: s, fit };
}

function plankPicture(engine, plank, marks) {
  const { PIXI } = engine;
  const { row } = plank;
  if (row?.tower) {
    const tower = towerMark(PIXI, row.tower, { h: PICTURE_H, restored: engine.query?.('apartmentTowerRestored', row.tower) === true });
    tower.y = PICTURE_FOOT;
    return tower;
  }
  const home = !row && plank.own ? engine.homeContext?.() : null;
  if (home?.house) return houseMark(PIXI, home.lotHouse || home.house, home.style);
  const mark = pictureMark(PIXI, row?.sprite ? `assets/decos/groddle/${row.sprite}.webp` : HOME_DOOR_PICTURE);
  if (!mark.fit()) marks.push(mark);
  return mark.sprite;
}

function draw(engine, door, { planks, name, owner = 0 }) {
  const { PIXI } = engine;
  const box = new PIXI.Container();
  const holder = new PIXI.Container();
  holder.scale.set(PLACES_SIGN_SCALE);
  box.addChild(holder);
  const shadow = new PIXI.Sprite(textureFromUrl(SIGNPOST.shadow));
  anchorBottomCentre(shadow, 'deco');
  shadow.y = 6;
  shadow.alpha = 0.75;
  const post = new PIXI.Sprite(textureFromUrl(SIGNPOST.post));
  anchorBottomCentre(post, 'deco');
  holder.addChild(shadow, post);
  const marks = [];
  let reach = 0;
  planks.forEach((plank, i) => {
    const arm = new PIXI.Container();
    // The words left of the post and the building over it, as picture 4 of the idea had them.
    arm.x = 14;
    arm.y = SIGN_FIRST_ARM_Y + i * PLANK_STEP;
    arm.rotation = ((i % 2 ? -2 : 2) * Math.PI) / 180;
    const w = signArmWidth(PIXI, plank.words) + 26;
    reach = Math.max(reach, w);
    const board = new PIXI.Sprite(textureFromUrl(SIGNPOST.arm));
    board.anchor.set(0, 0.5);
    board.width = w;
    board.height = SIGN_ARM_H;
    board.scale.x *= -1;
    const label = signLabel(PIXI, plank.words);
    label.x = -w / 2 - 10;
    label.y = -1;
    const picture = plankPicture(engine, { ...plank, own: !owner }, marks);
    picture.x = 8;
    arm.addChild(board, label, picture);
    holder.addChild(arm);
    const hit = addSignBoard(PIXI, box, arm, { width: w, left: true, key: i + 1, arm: board, label, verbId: plank.id, tip: `${T.go(plank.words)} (${plank.tip})` });
    // The picture is the plank's too.
    hit.hitArea = { x: -w, y: -PICTURE_H / 2, width: w + 8 + PICTURE_W / 2, height: PICTURE_H - 4 };
  });
  // The hit test and hover read the post's own scale (street-render.js signpostBoardAt).
  box.signScale = PLACES_SIGN_SCALE;
  const top = Math.round(246 * PLACES_SIGN_SCALE);
  box.x = Math.round(door.x);
  box.y = Math.round(door.y) + 2;
  box.zIndex = 10;
  box.label = 'places-signpost';
  box._worldHitW = 50;
  box._worldHitH = top;
  box._promptLift = top + 10;
  engine.entityLayer.addChild(box);
  const target = engine.register({
    classId: CLASS,
    featureId: PLACES_SIGNPOST_ID,
    label: owner ? T.theirs(name) : T.mine,
    subtitle: planks.map((p) => p.words).join(', '),
    sprite: box,
    state: { owner },
  });
  drawn = { key: '', target, box, planks, marks, owner, name, door: door.target || null };
  engine.setData?.('placesSign', planks.map((p) => p.words).join('|'));
}

const boardsKey = (door, { planks, owner = 0 }) => `${door.kind}:${door.lot || ''}:${Math.round(door.x)}:${owner}:${planks.map((p) => `${p.id}=${p.words}`).join(',')}`;

function look(engine) {
  const door = placesSignEnabled(engine) && engine.started && engine.PIXI && engine.entityLayer ? doorHere(engine) : null;
  const here = door ? planksHere(engine, door) : null;
  if (!here?.planks.length) return drop(engine);
  const key = boardsKey(door, here);
  if (drawn && (drawn.key !== key || drawn.door !== (door.target || null) || drawn.box.destroyed)) drop(engine);
  if (!drawn) {
    draw(engine, door, here);
    drawn.key = key;
  }
  drawn.marks = drawn.marks.filter((m) => !m.sprite.destroyed && !m.fit());
  return undefined;
}

function go(engine, plank) {
  const { owner, name } = drawn;
  if (!plank.row) {
    if (owner) engine.query?.('visitHome', owner, name, engine);
    else engine.homeTravel?.('teleport');
    return;
  }
  Promise.resolve(engine.query?.('placeDoorGo', plank.row, engine)).then((ok) => { if (ok == null) engine.toast?.(T.off, 2600); });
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
    return drawn.planks.map((p) => ({ id: p.id, label: T.go(p.words), tooltip: p.tip, enabled: true, reason: '', durationMs: 0 }));
  },

  runVerb(target, verbId, engine) {
    const plank = target?.classId === CLASS && drawn?.planks.find((p) => p.id === verbId);
    if (!plank) return false;
    go(engine, plank);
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
