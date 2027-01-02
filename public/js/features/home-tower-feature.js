/**
 * The home-street Tower as a feature module (see js/feature-host.js).
 *
 * Rules and source notes live in js/home-tower.js. This file binds them to the
 * world:
 *  - the Tower on the home street: the cultivated proto (three scaffolding
 *    states from proto_furniture_tower_chassis.swf), its project panel
 *    (job_cult_tower: items, timed work at 1.5 s a unit), and once built the
 *    chassis exterior composed from the recovered SWF articles (base + five
 *    styles, one extra floor article per floor above two), Enter, Customize
 *    (style, one choice per part as the client's ConfiggerUI offered, Randomize,
 *    the sign name) and the name sign;
 *  - inside: one floor at a time, built by homes-feature.js (decorate reuses the
 *    house system); this module adds the elevator (tower_build_elevator: one
 *    stop per floor plus the construction floor, renamable floors), the exit
 *    door on the ground floor, and the Workbench (tower_expander) that runs
 *    the job_tower_floor_N project while the tower is expanding;
 *  - the Magic Rock's talk to on the home street (magic_rock.js
 *    setAvailableQuests: build_a_tower): offers the quest when its gates pass
 *    (level over 18, no tower) and stays while it runs; the flags
 *    cultivate_tower / build_tower advance it through the quest event stream.
 *    G231: homes-feature owns the street's one rock (inc_homes.js 2469-2471)
 *    and adds this talk to (towerApi.rockTalk / talkToRock) to its home verbs;
 *  - the Jethimadh Tower Base secret spots (location.js handleTowerSecrets):
 *    the archived TowerSpot boxes plus four reconstructed ones, the
 *    "nth of eleven" overlay, 50 currants at TowerSpot_03, and the
 *    tower_secrets group counter behind 11 Secrets of the Jethimadh Tower Base.
 *
 * homes-feature.js calls `towerApi` (spawnStreet / spawnFloor / currentFloor /
 * takeArrivalX / requestRemove / onCultivated) and hands it a bridge onto the
 * cultivation state; this module never imports homes-feature.
 *
 * QA (with ?autostart=1&fresh=1&resetgame=1&questoffer=off&homedemo=home):
 *   &towerdemo=proto    a fresh Tower proto and every project item in the pack
 *   &towerdemo=built    a built Tower (&towerfloors=2..9, &towerstyle=<style>,
 *                       &towerlook=-600 looks up the street like Camera Mode,
 *                       &towerconfig=floor_top:6,floor_1:10,... picks articles
 *                       (facing_right:0 flips it; or &towerfacing=left|right),
 *                       &towerpanel=customize opens the Customize panel)
 *   &towerdemo=inside   built, standing on its ground floor (&towerfloor=<n>: on floor n, 0 the ground)
 *   &towerdemo=expand   built, expanding, on the construction floor with the floor items
 *   &towerdemo=quest    level 19, no Tower: the Magic Rock offers Build a Tower
 *   &towerautoplay=1    runs the route (quest: accept, cultivate, build, complete;
 *                       proto: contribute + work to the finished Tower; expand: the
 *                       floor project to the new floor); &towerfast=1 shortens work units
 *   ?streetdemo=GIF1Q3IQM7122SP&towerdemo=secrets  stands on TowerSpot_02
 * Canvas data: towerState, towerFloors, towerStyle, towerConfig, towerFacing, towerProject, towerFloor, towerMark,
 *   towerWork, towerAutoplay, towerSecrets, towerRock, towerVisited, towerTopY (street).
 */

import { noteCurrants } from '../currants-note.js?v=413baa0a';
import { itemName } from '../item-names.js?v=02574403';
import { playOverlay } from '../overlays.js?v=fdf747d6';
import { ITEM_CATALOG, addItem, countItem, ensureItem, itemIcon } from '../inventory.js?v=f2b875a0';
import { canUseTool, useToolCondition, workStepCost } from '../tools.js?v=b7d8e78e';
import { acceptOffer, npcQuestOffers } from '../quest-offers.js?v=1178b682';
import { getQuestCatalog, getSkillCatalog } from '../content-catalogs.js?v=3a86ad8f';
import { listRecipesProducing } from '../making.js?v=22d3c370';
import { JOB_ASK_TEXT, askOffReason, itemAskSubject, itemGetHref, itemMakeNote, skillRankLabel } from '../street-job-asks.js?v=f57a918e';
import { markOff, markWhyRow, WHY_HOST, WHY_NOTE } from '../ui/why-off.js?v=98613a13';
import { XP_FOR_LEVEL } from '../progression.js?v=03407362';
import {
  BUILD_A_TOWER,
  ELEVATOR_MARK,
  PROTO_ART,
  TOWER_ART_DIR,
  TOWER_CHASSIS,
  TOWER_CONFIG,
  TOWER_EXPANDER,
  TOWER_GEO,
  TOWER_JOB,
  TOWER_JOBS,
  TOWER_NAME_MAX,
  TOWER_PROTO,
  TOWER_SECRETS_GROUP,
  TOWER_SECRET_CURRANTS,
  TOWER_SIGN_KEY,
  TOWER_SIGN_TEXT_DY,
  TOWER_SIGN_TEXT_WIDTH,
  towerSignFoot,
  TOWER_STYLES,
  activeProject,
  applyWorkUnit,
  cancelExpansion,
  cancelSharedExpansion,
  clampToExpansion,
  cleanTowerName,
  composeTower,
  contributeItems,
  towerBounds,
  towerRoofLines,
  TOWER_ROOF_PREFIX,
  createTowerState,
  elevatorMark,
  elevatorStops,
  endExpansion,
  expandCosts,
  expansionRefund,
  finishSharedExpansion,
  extraFloors,
  finishTower,
  floorJobFor,
  flipTower,
  inTowerSpot,
  normalizeTowerState,
  ownerReloadFloor,
  parseTowerFacing,
  projectComplete,
  projectPercent,
  projectRequirements,
  protoArtState,
  randomTowerConfig,
  setFloorLabel,
  setTowerConfig,
  setTowerFacing,
  setTowerStyle,
  startExpansion,
  stepConfig,
  towerArticle,
  towerConfigRows,
  towerLabel,
  towerSecretText,
  towerSpotsFor,
  workCheck,
} from '../home-tower.js?v=435573f9';
import { OBJECT_NAME_NEEDS_MSG, sanitizeObjectName, strippedNameNotice } from '../object-names.js?v=7bf96d88';
import { ROOF_HATCH, ROOF_HATCH_TEXT, roofHatchExit, roofHatchUrl, towerHatchX, towerRoofEntryFloor } from '../roof-hatch.js?v=dfce2f9c';
import { textureFromUrl } from '../textures.js?v=11bd5173';
import { denseSprite } from '../sprite-dense.js?v=c985ae8e';
import { pieceUrl } from '../home-wallpaper.js?v=95782d61';
import { wantsHiresDecos } from '../deco-hires.js?v=947abcac';
import { WOTD_TEXT } from '../wine-pour.js?v=6daa23a7';
import { bindCountField, countFromField, countKeyValue, countStart, countStepMarkup, isJustOneKey, justOneMarkup, syncCountStep } from '../ui/count-chooser.js?v=aa3089ab';
import { topUpMetabolic } from '../metabolics.js?v=48f784bf';
import { avatarDrawnHeight, buildJobWorkBubble, jobWorkBubbleY, jobWorkFloatPoint, jobWorkToolSheet } from '../job-work-fx.js?v=0694974a';
import { syncWorkCard } from '../ui/work-card.js?v=86258f87';
import { standOnFeet, anchorBottomCentre } from '../sprite-feet.js?v=c11b1587';
import { WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';
import { CHASSIS_ICONS } from '../chassis-icons.js?v=1a19ac08';
import { sitePageWhere } from '../site-pages.js?v=639cc988';
import { dressTower } from '../home-front.js?v=cc2a6000';

/** 3x tower pieces where the screen has more than 2.25 backing pixels per world pixel. */
function hires(engine) {
  return wantsHiresDecos(engine?.resolution || 1);
}

export const HOME_TOWER_FEATURE_ID = 'home-tower';
const HOME_STREET_TSID = 'RH_HOME_EXT';
const HOME_INTERIOR_TSID = 'RH_HOME_INT';
/** items/include/jobs.js startJobWork unit_duration. */
const WORK_UNIT_MS = 1500;
/** items/include/jobs.js acceptJobWork 369-373: work stops only when you leave the location. */
const LEFT_TEXT = 'You left the location.';

let tower = createTowerState();
let bridge = null;
let engineRef = null;
let work = null;
let arrivalX = null;
let floorArrival = null; // 'door' (from the street) | 'roof' (from the Tower's top, #1063) | 'elevator'
let streetView = null; // { container, target, sign }
let floorView = null; // { floor, construction, targets }
let spots = [];
let panel = null;
/** #1544: the elevator column the floors opened from (the card is placed beside it), while they are open. */
let panelNear = null;
let panelMode = null; // 'project' | 'elevator' | 'customize'
/** The How many counts while the project window is open: requirement id -> count (#435). */
const giveQty = new Map();
let demo = null;
let autoplay = null;
let lastPublish = 0;

const fast = () => engineRef?.param('towerfast') === '1';
const unitMs = () => (fast() ? 150 : WORK_UNIT_MS);

/* ------------------------------------------------------------------ */
/* Helpers                                                              */
/* ------------------------------------------------------------------ */

function itemLabel(cls, n = 1) {
  return itemName(cls, n);
}

function questDef() {
  return getQuestCatalog()?.[BUILD_A_TOWER.id] || null;
}

function questActive(engine) {
  return Boolean(engine.questState?.active?.[BUILD_A_TOWER.id]);
}

/** build_a_tower prerequisites: over_level 18 and custom_code !pc.getTower(). */
function questCtx(engine) {
  return {
    level: engine.pc.level,
    xp: engine.pc.xp,
    skills: engine.learnedSkills,
    achievements: engine.unlockedAchievements,
    inv: engine.inv,
    pc: engine.pc,
    now: Date.now(),
    managedOnly: true,
    customPrereq: (id) => (id === BUILD_A_TOWER.id ? !tower.built : engine.questCustomPrereq?.(id) === true),
  };
}

function rockOffers(engine) {
  try {
    return npcQuestOffers(engine.questState, BUILD_A_TOWER.giver, engine.pc, questCtx(engine)).offered
      .filter((card) => card.classTsid === BUILD_A_TOWER.id);
  } catch {
    return [];
  }
}

/** quests_set_flag + the quest event stream (a flag named like the counter). */
function setFlag(engine, flag) {
  engine.questFlag?.(flag);
  engine.achievement(flag, 1);
}

function workCtx(engine) {
  return {
    inv: engine.inv,
    pc: engine.pc,
    energy: engine.pc.energy,
    toolOk: (tool, wear) => canUseTool(engine.toolState, tool, wear).ok,
    useTool: (tool, wear) => useToolCondition(engine.toolState, tool, wear),
    itemName: (cls) => itemLabel(cls),
  };
}

function publish(engine, force = false) {
  if (!engine) return;
  const now = Date.now();
  if (!force && now - lastPublish < 300) return;
  lastPublish = now;
  const item = bridge?.towerItem?.();
  const project = activeProject(tower);
  engine.setData('towerState', tower.built ? 'built' : item ? 'proto' : 'none');
  engine.setData('towerFloors', tower.built ? tower.floors : 0);
  engine.setData('towerExpanding', tower.expanding ? '1' : '0');
  engine.setData('towerStyle', tower.style);
  engine.setData('towerConfig', configString(tower.config));
  engine.setData('towerFacing', tower.facingRight === false ? 'left' : 'right');
  engine.setData('towerName', tower.name);
  engine.setData('towerProject', project && item ? `${project.jobId}:${projectPercent(project.jobId, project.got)}` : '');
  engine.setData('towerFloor', tower.floor == null ? '' : tower.floor);
  engine.setData('towerMark', tower.floor == null ? '' : elevatorMark(tower.floor));
  engine.setData('towerWork', work ? `${work.rid}:${work.units}` : '');
  engine.setData('towerSecrets', tower.secrets.length);
  engine.setData('towerRock', streetRock() && rockHasTalk(engine) ? '1' : '0');
  engine.setData('towerVisited', tower.visited ? '1' : '0');
}

/* ------------------------------------------------------------------ */
/* Street views                                                         */
/* ------------------------------------------------------------------ */

function chassisContainer(PIXI, style, extra, config, facingRight = true, smokePlace = null) {
  const box = new PIXI.Container();
  const ops = composeTower(style, extra, config, facingRight);
  for (const op of ops) {
    const spr = new PIXI.Sprite(textureFromUrl(`${TOWER_ART_DIR}${op.file}`));
    spr.anchor.set(op.anchorX, op.anchorY);
    // Articles are 1x files (tools/tower-art); js/sprite-hires.js loads their 3x twins on dense screens.
    spr.scale.set(op.scaleX, op.scaleY);
    spr.x = op.x;
    spr.y = op.y;
    box.addChild(spr);
  }
  dressTower(PIXI, box, ops, smokePlace);
  return box;
}

function nameSign(PIXI, name, style, facingRight) {
  // getExtraConfig (422-443): Tiny Speck's scaffolding, h_flipped with the chassis, and the user
  // name in upper case 30 px above it. The words read normally on a flipped sign, with their
  // shadows on the other side (HandleSpecialConfigsCmd.as 437-443).
  const at = towerSignFoot(style, facingRight);
  const sign = new PIXI.Container();
  sign.x = at.x;
  sign.y = at.y;
  const scaffold = new PIXI.Container();
  scaffold.scale.x = at.flipped ? -1 : 1;
  playOverlay(PIXI, TOWER_SIGN_KEY, { layer: scaffold, at: () => ({ x: 0, y: 0 }), wh: 0, durationMs: 0, loop: false, zIndex: 0 });
  const text = new PIXI.Text({ text: name.toUpperCase(), style: {
    fontFamily: WORLD_FONT_FAMILY,
    fontSize: 16,
    fontWeight: '800',
    fill: 0xfff8e6,
    align: 'center',
    wordWrap: true,
    wordWrapWidth: TOWER_SIGN_TEXT_WIDTH,
    dropShadow: { color: 0x1a120c, alpha: 0.9, blur: 2, distance: 2, angle: at.flipped ? 0 : Math.PI },
    stroke: { color: 0x1e1610, width: 3.5, join: 'round' },
  } });
  text.resolution = 3;
  text.anchor.set(0.5);
  text.y = TOWER_SIGN_TEXT_DY;
  sign.addChild(scaffold, text);
  return sign;
}

function protoSprite(PIXI, state) {
  const spr = new PIXI.Sprite(textureFromUrl(`${TOWER_ART_DIR}${PROTO_ART[state]}`));
  // The whole 344 x 204 stage at 1x (its 3x twin on dense screens, js/sprite-hires.js).
  spr.anchor.set(0.5, PROTO_ART.footY);
  return spr;
}

/**
 * #1009: the Tower top's line in the street's lines (engine.platforms), replaced on every draw: a flat
 * top's (home-tower.js towerRoofLines), none for any other top, a scaffolding or no Tower.
 */
export function setTowerRoofLines(engine, lines = []) {
  const plats = engine?.platforms;
  if (!Array.isArray(plats)) return;
  for (let i = plats.length - 1; i >= 0; i -= 1) {
    if (String(plats[i]?.id || '').startsWith(TOWER_ROOF_PREFIX)) plats.splice(i, 1);
  }
  plats.push(...lines);
}

/** The built Tower's chassis and name sign into its street container. */
function drawExterior(engine, box) {
  const { PIXI } = engine;
  for (const child of box.removeChildren()) child.destroy({ children: true });
  const smokePlace = engine.entityLayer ? { host: engine.entityLayer, x: box.x, y: box.y, zIndex: (Number(box.zIndex) || 0) + 0.001 } : null;
  box.addChild(chassisContainer(PIXI, tower.style, extraFloors(tower), tower.config, tower.facingRight, smokePlace));
  setTowerRoofLines(engine, towerRoofLines(tower.style, extraFloors(tower), tower.config, tower.facingRight, box.x, box.y));
  // QA: the world y of the Tower's top (the home street must show it; cameraY is on the canvas).
  const bounds = towerBounds(composeTower(tower.style, extraFloors(tower), tower.config, tower.facingRight));
  // #1941: pin explicit world hit dimensions to the Tower art so dynamic effects never bounce its Enter prompt.
  box._worldHitW = Math.max(1, Math.round(bounds.r - bounds.l));
  box._worldHitH = Math.max(1, Math.round(-bounds.t));
  engine.setData('towerTopY', Math.round(box.y + bounds.t));
  engine.setData('towerSpan', `${Math.round(box.x + bounds.l)},${Math.round(box.x + bounds.r)}`);
  if (tower.name) {
    // sign_sd h_flipped with the chassis: mirrored to -delta_x, its text still reads normally.
    const sign = nameSign(PIXI, tower.name, tower.style, tower.facingRight);
    box.addChild(sign);
    engine.setData('towerSignX', Math.round(box.x + sign.x));
  } else {
    engine.setData('towerSignX', '');
  }
}

/**
 * MPVISIT: another player's Tower on their home street, for a visitor
 * (homes-feature visitorHomeScene): the built chassis and its name sign from
 * the owner's Tower as the site sends it (normalizeTowerState), or the
 * scaffolding while it is a proto. Draws nothing of this player's own Tower
 * and touches none of this module's state. Returns the container.
 */
export function visitorTowerView(engine, towerState, { x, groundY, built }) {
  const { PIXI } = engine;
  const box = new PIXI.Container();
  box.x = x;
  // #523: the item's x,y is the foot (where the player stands); the art stands on its stage's bottom centre.
  box.y = groundY;
  box.zIndex = 6;
  setTowerRoofLines(engine, []);
  if (built && towerState?.built) {
    const smokePlace = engine.entityLayer ? { host: engine.entityLayer, x: box.x, y: box.y, zIndex: (Number(box.zIndex) || 0) + 0.001 } : null;
    box.addChild(chassisContainer(PIXI, towerState.style, extraFloors(towerState), towerState.config, towerState.facingRight, smokePlace));
    const bounds = towerBounds(composeTower(towerState.style, extraFloors(towerState), towerState.config, towerState.facingRight));
    box._worldHitW = Math.max(1, Math.round(bounds.r - bounds.l));
    box._worldHitH = Math.max(1, Math.round(-bounds.t));
    // #1009: the owner's flat Tower top holds a visitor too.
    setTowerRoofLines(engine, towerRoofLines(towerState.style, extraFloors(towerState), towerState.config, towerState.facingRight, x, groundY));
    if (towerState.name) {
      box.addChild(nameSign(PIXI, towerState.name, towerState.style, towerState.facingRight));
    }
  } else {
    box.addChild(protoSprite(PIXI, protoArtState(0)));
  }
  engine.entityLayer.addChild(box);
  return box;
}

/** MPVISIT: the elevator column and its floor mark, as spawnFloor draws them (for a visitor's floor). */
export function drawTowerElevator(engine, { floor, groundY }) {
  const { PIXI } = engine;
  const lift = new PIXI.Sprite(textureFromUrl(pieceUrl('signpost_asset_elevator_tower', hires(engine))));
  anchorBottomCentre(lift, 'deco');
  lift.width = 180;
  lift.height = 514;
  lift.x = 90;
  lift.y = groundY + 43 + 28;
  lift.zIndex = 5;
  engine.entityLayer.addChild(lift);
  const bound = groundY + 43 + 28;
  const mark = new PIXI.Text({ text: elevatorMark(floor), style: {
    fontFamily: WORLD_FONT_FAMILY, fontSize: Math.round(ELEVATOR_MARK.capH / 0.7), fill: 0x2f2f2f,
  } });
  mark.anchor.set(0.5, 0);
  mark.x = ELEVATOR_MARK.x;
  mark.y = bound - ELEVATOR_MARK.footAboveBound - ELEVATOR_MARK.capH - (mark.height - ELEVATOR_MARK.capH) * 0.42;
  mark.alpha = 0.85;
  mark.zIndex = 6;
  engine.entityLayer.addChild(mark);
  return lift;
}

/**
 * #1008 / #1009 (Austin 2026-12-05, js/roof-hatch.js; ours, inventions roof-hatch): the small roof hatch in a
 * top floor's ceiling (Tiny Speck's ladder_int_hole_cover, no ladder) at room x `x`, its reach box running
 * down to ROOF_HATCH.reachTo over the floor so a player under it has it in reach. Returns the sprite.
 */
export function drawRoofHatch(engine, { x, groundY, ceiling = '' }) {
  const { PIXI } = engine;
  const hiresHatch = (engine?.resolution || 1) > 1.5;
  const hatch = new PIXI.Sprite(textureFromUrl(roofHatchUrl(ceiling, hiresHatch)));
  anchorBottomCentre(hatch, 'deco');
  hatch.width = ROOF_HATCH.w;
  hatch.height = ROOF_HATCH.h;
  hatch.x = x;
  hatch.y = ROOF_HATCH.y;
  // #2093: render above ceiling furniture (FURNITURE_FRONT_Z = 90), still below Decorate ghost (95).
  hatch.zIndex = 91;
  // The reach box (js/pick.js spriteWorldHitBox): from the hatch's top down to reachTo over the floor.
  hatch._worldHitW = ROOF_HATCH.w;
  hatch._worldHitH = groundY - ROOF_HATCH.reachTo - (ROOF_HATCH.y - ROOF_HATCH.h);
  hatch._worldHitBelow = groundY - ROOF_HATCH.reachTo - ROOF_HATCH.y;
  engine.entityLayer.addChild(hatch);
  return hatch;
}

/** The top floor's hatch of a Tower too tall to jump onto (roof-hatch.js towerHatchX), for its owner's floor and a visitor's; or null. */
export function drawTowerHatch(engine, { tower: state, floor, construction = false, width = 1178, groundY, ceiling = '' }) {
  const x = towerHatchX(state, { floor, width, construction });
  return x == null ? null : drawRoofHatch(engine, { x, groundY, ceiling });
}

/** PURE-ish: where climbing out of the Tower stands you on the home street: its top line, at the hatch (the middle). */
export function towerRoofSpot(state, { x, groundY }) {
  if (!state?.built || !Number.isFinite(x) || !Number.isFinite(groundY)) return null;
  return roofHatchExit(towerRoofLines(state.style, extraFloors(state), state.config, state.facingRight !== false, x, groundY), 0.5);
}

/**
 * #1063: true while the player stands on (or over) a Tower's flat top: its roof line in engine.platforms (drawExterior,
 * visitorTowerView), the player within its ends and no lower than it. Entering from there lands on the top floor.
 */
export function standsOnTowerRoof(engine) {
  const p = engine?.player;
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
  return (engine.platforms || []).some((l) => {
    if (l?.roof !== true || !String(l.id || '').startsWith(TOWER_ROOF_PREFIX)) return false;
    const lo = Math.min(l.x1, l.x2);
    const hi = Math.max(l.x1, l.x2);
    if (p.x < lo || p.x > hi) return false;
    const y = hi === lo ? l.y1 : l.y1 + ((l.y2 - l.y1) * (p.x - l.x1)) / (l.x2 - l.x1);
    return p.y <= y + 8;
  });
}

/** Through the hatch: out of your Tower onto its own top on the home street, placed there before the street is drawn. */
async function climbOutOfTower(engine) {
  const x = bridge?.towerWorldX?.();
  const at = towerRoofSpot(tower, { x, groundY: bridge?.streetGroundY?.() });
  if (!at) return false;
  if (work) stopWork(engine, LEFT_TEXT);
  closePanel();
  tower.floor = null;
  engine.save();
  engine.playSound?.('DOOR_OPEN', { volume: 0.35 });
  const ok = await engine.enter(HOME_STREET_TSID, { pol: { type: 'exterior' }, spawnX: at.x, spawnY: at.y });
  if (ok) engine.setData?.('roofHatchOut', `${at.x},${at.y}`);
  return ok;
}

/** MPVISIT: the ground floor's exit door (tower_build_exit), for a visitor's floor. */
export function drawTowerExit(engine, { doorX, groundY }) {
  const { PIXI } = engine;
  const door = new PIXI.Sprite(textureFromUrl(pieceUrl('door_asset_entry_basic', hires(engine))));
  anchorBottomCentre(door, 'deco');
  door.width = 75;
  door.height = 236;
  door.x = doorX;
  door.y = groundY + 43 + 28 - 53;
  door.zIndex = 8;
  engine.entityLayer.addChild(door);
  return door;
}

/**
 * homes-feature spawnCultivations: draw the Tower (proto or built) at its
 * cultivation spot. The Magic Rock is homes-feature's (G231).
 */
function spawnStreet(engine, { item, x, groundY }) {
  engineRef = engine;
  streetView = { container: null, target: null };
  tower.floor = null;
  const { PIXI } = engine;
  // #1009: a scaffolding or no Tower stands no top line; a built one's drawExterior sets it.
  setTowerRoofLines(engine, []);
  if (item) {
    const box = new PIXI.Container();
    box.x = x;
    // #523: the foot is the walk line, as Glitch's item x,y was; composeTower stands the art on it.
    box.y = groundY;
    box.zIndex = 6;
    let label = 'Tower';
    let subtitle = '';
    if (tower.built && item.endClass === TOWER_CHASSIS) {
      drawExterior(engine, box);
      label = towerLabel(tower);
      subtitle = `${tower.floors} floors${tower.expanding ? ' · a new floor is going up' : ''}`;
      // The profile's diorama (js/home-layout.js): floors, and the name the player gave it.
      box.homeLayout = { k: 'tower', i: TOWER_CHASSIS, n: tower.floors, ...(tower.name ? { name: tower.name } : {}) };
    } else {
      const perc = projectPercent(TOWER_JOB, tower.project);
      box.addChild(protoSprite(PIXI, protoArtState(perc)));
      box.homeLayout = { k: 'scaffolding', i: TOWER_PROTO, p: Math.round(perc * 100) };
      subtitle = perc > 0 ? `Tower project ${Math.round(perc * 100)}% done` : 'Start a project to build a tower here';
    }
    engine.entityLayer.addChild(box);
    streetView.container = box;
    streetView.target = engine.register({
      classId: tower.built ? TOWER_CHASSIS : TOWER_PROTO,
      featureId: HOME_TOWER_FEATURE_ID,
      label,
      subtitle,
      sprite: box,
      state: { itemId: item.id },
    });
  }
  demoStreet(engine);
  publish(engine, true);
}

/* ------------------------------------------------------------------ */
/* Inside: elevator, exit, workbench                                    */
/* ------------------------------------------------------------------ */

function currentFloor() {
  if (!tower.built) return null;
  return tower.floor;
}

/**
 * The Workbench (misc/tower_expander.swf, CC0): its 112 x 49 art drawn at 1.25 on the planks,
 * which a Retina window shows at about 3.2 device px per art px, so a dense screen draws its 5x
 * render (js/sprite-dense.js, tools/vector-sprites/dense-stills.json; js/textures.js reads
 * resolution 5 from the name, so the drawn size is unchanged).
 */
export const BENCH_ART = 'assets/sprites/home-tower/tower_expander.webp';
export const BENCH_SCALE = 1.25;
function benchTexture(engine) {
  // The renderer's resolution already counts the window's stretch over the 960 px view.
  const dense = denseSprite(BENCH_ART, BENCH_SCALE * (engine?.resolution || 1));
  return textureFromUrl(dense?.parts.length === 1 ? dense.parts[0][0] : BENCH_ART);
}

/** The Workbench on the floor under construction (tower_get_bounds expansion.job: x 260 + 80, on the planks the floor is walkable to, 290); G795: a visitor's floor draws it too. */
export function drawTowerBench(engine, { groundY }) {
  const bench = new engine.PIXI.Sprite(benchTexture(engine));
  standOnFeet(bench);
  bench.scale.set(BENCH_SCALE);
  bench.x = TOWER_GEO.workbenchX;
  bench.y = groundY;
  bench.zIndex = 20;
  engine.entityLayer.addChild(bench);
  return bench;
}

function isConstructionFloor(floor = tower.floor) {
  return tower.built && tower.expanding && floor === tower.floors;
}

function floorTitle(floor = tower.floor) {
  const stop = elevatorStops(tower).find((row) => row.index === floor);
  return stop ? stop.label : `Floor ${floor + 1}`;
}

/** homes-feature homeScene('interior') while in the tower: register the floor's targets. */
function spawnFloor(engine, { width, groundY, doorX, ceiling = '' }) {
  engineRef = engine;
  const { PIXI } = engine;
  const floor = tower.floor;
  const targets = {};
  // Elevator: home_tower.swf signpost_asset_elevator_tower, 180 x 514 at x 90 (tower_build_elevator),
  // standing on the floor's bound (the walk line + 43 + the 28 px frame).
  const lift = new PIXI.Sprite(textureFromUrl(pieceUrl('signpost_asset_elevator_tower', hires(engine))));
  anchorBottomCentre(lift, 'deco');
  lift.width = 180;
  lift.height = 514;
  lift.x = 90;
  lift.y = groundY + 43 + 28;
  lift.zIndex = 5;
  engine.entityLayer.addChild(lift);
  // The floor's mark painted on the column above the call buttons (L, 1, 2, ...; the cutaways).
  const bound = groundY + 43 + 28;
  const mark = new PIXI.Text({ text: elevatorMark(floor), style: {
    fontFamily: WORLD_FONT_FAMILY, fontSize: Math.round(ELEVATOR_MARK.capH / 0.7), fill: 0x2f2f2f,
  } });
  mark.anchor.set(0.5, 0);
  mark.x = ELEVATOR_MARK.x;
  // Place the glyph by its cap height: the text box's top sits above the caps by its ascent gap.
  mark.y = bound - ELEVATOR_MARK.footAboveBound - ELEVATOR_MARK.capH - (mark.height - ELEVATOR_MARK.capH) * 0.42;
  mark.alpha = 0.85;
  mark.zIndex = 6;
  engine.entityLayer.addChild(mark);
  // tower_reset_geometry: the tower's camera sits 220 px above the avatar (streets default to 150).
  if (engine.street) {
    const physics = engine.street.physics || {};
    engine.street.physics = { ...physics, setting: { ...(physics.setting || {}), y_cam_offset: TOWER_GEO.yCamOffset } };
  }
  targets.elevator = engine.register({
    classId: 'tower_elevator',
    featureId: HOME_TOWER_FEATURE_ID,
    label: 'Elevator',
    subtitle: `${floorTitle(floor)} · ${elevatorStops(tower).length} stops`,
    sprite: lift,
    state: { floor },
  });
  if (floor === 0) {
    // tower_build_exit: door_asset_entry_basic (75 x 236) at exit_door (w - 67, b - 53).
    const door = new PIXI.Sprite(textureFromUrl(pieceUrl('door_asset_entry_basic', hires(engine))));
    anchorBottomCentre(door, 'deco');
    door.width = 75;
    door.height = 236;
    door.x = doorX;
    door.y = groundY + 43 + 28 - 53;
    door.zIndex = 8;
    engine.entityLayer.addChild(door);
    targets.exit = engine.register({
      classId: 'tower_exit',
      featureId: HOME_TOWER_FEATURE_ID,
      label: 'Exit',
      subtitle: 'Back to your home street',
      sprite: door,
      state: {},
    });
  }
  const hatch = drawTowerHatch(engine, { tower, floor, construction: isConstructionFloor(floor), width, groundY, ceiling });
  engine.setData('towerHatch', hatch ? String(Math.round(hatch.x)) : '');
  if (hatch) {
    targets.hatch = engine.register({
      classId: 'tower_roof_hatch',
      featureId: HOME_TOWER_FEATURE_ID,
      label: ROOF_HATCH_TEXT.label,
      subtitle: ROOF_HATCH_TEXT.tower,
      sprite: hatch,
      state: {},
    });
  }
  if (isConstructionFloor(floor)) {
    const bench = drawTowerBench(engine, { groundY });
    targets.workbench = engine.register({
      classId: TOWER_EXPANDER,
      featureId: HOME_TOWER_FEATURE_ID,
      label: 'Workbench',
      subtitle: `Construct ${TOWER_JOBS[floorJobFor(tower.floors)]?.title || 'a new floor'}`,
      sprite: bench,
      state: {},
    });
  }
  floorView = { floor, construction: isConstructionFloor(floor), targets };
  if (!tower.visited) {
    // location.js: has_visited_tower, butler_hint_counters visited_my_tower.
    tower.visited = true;
    engine.save();
  }
  // game.js labels every interior "Your House": name the floor instead.
  const label = `${towerLabel(tower)} · ${floorTitle(floor)}`;
  if (engine.street) {
    engine.street.label = towerLabel(tower);
    engine.street.hubName = floorTitle(floor);
  }
  // After renderHomeScene writes its own label.
  setTimeout(() => {
    const name = typeof document !== 'undefined' ? document.getElementById('street-name') : null;
    if (name && tower.floor === floor) name.textContent = label;
  }, 0);
  publish(engine, true);
  return targets;
}

/** tower_build_expansion: the floor under construction is walkable only from 130 to 290. */
function keepOnPlanks(engine) {
  if (!floorView?.construction || tower.floor !== floorView.floor) return;
  const p = engine.player;
  if (!p || !Number.isFinite(p.x)) return;
  const x = clampToExpansion(p.x);
  if (x === p.x) return;
  if ((x > p.x && p.vx < 0) || (x < p.x && p.vx > 0)) p.vx = 0;
  p.x = x;
}

/** The floor you stand on is `floor` now; the scene drawn next is it. Returns the loading card's `pol`, null moving inside. */
function setOnFloor(engine, floor, via) {
  const max = tower.floors + (tower.expanding ? 1 : 0);
  const idx = Math.max(0, Math.min(max - 1, Math.floor(Number(floor) || 0)));
  if (work) stopWork(engine, '');
  closePanel();
  // location.js:170-174: entering your own Tower (the door or /tower) counts
  // butler_hint_counters visited_my_tower; the elevator moves inside it.
  const entering = tower.floor == null;
  if (entering) {
    tower.visits = (tower.visits || 0) + 1;
    engine.setData?.('towerVisits', String(tower.visits));
  }
  tower.floor = idx;
  floorArrival = via;
  engine.save();
  engine.playSound?.('DOOR_OPEN', { volume: 0.4 });
  // G249: coming in from outside loads the Tower (pol_type tower, a named
  // Tower's custom_name: location.js 3395-3398) behind the home card.
  return entering ? { type: 'tower', customName: tower.name || '', knownVisits: tower.visits - 1 } : null;
}

async function goToFloor(engine, floor, via = 'elevator') {
  if (!tower.built) return false;
  const pol = setOnFloor(engine, floor, via);
  await engine.enter(HOME_INTERIOR_TSID, pol ? { pol } : {});
  return true;
}

/**
 * #1782: to your Tower from away, one trip as /tower's was (main.js 1885-1893). It was two, home and then
 * the Tower, and the home street showed for half a second between their cards. The floor is set only once
 * the trip home is under way, so a refused one leaves the Tower as it was.
 */
async function teleportToFloor(engine, floor, via = 'door') {
  if (!tower.built) return false;
  return engine.homeTravel('teleport-inside', { onTrip: () => {
    tower.floor = null;
    return setOnFloor(engine, floor, via);
  } });
}

async function leaveTower(engine) {
  if (work) stopWork(engine, LEFT_TEXT);
  closePanel();
  const x = bridge?.towerWorldX?.();
  tower.floor = null;
  // #523: Glitch's exit is the chassis x,y (inc_homes.js 3097-3112 tower_set_exit(this, x, y)).
  arrivalX = Number.isFinite(x) ? x : null;
  engine.save();
  await engine.enter(HOME_STREET_TSID, { pol: { type: 'exterior' } });
  return true;
}

/* ------------------------------------------------------------------ */
/* Projects                                                             */
/* ------------------------------------------------------------------ */

function startWork(engine, rid) {
  const project = activeProject(tower);
  if (!project) return false;
  if (work) stopWork(engine, '');
  const check = workCheck(project.jobId, project.got, rid, workCtx(engine));
  if (!check.ok) {
    engine.toast(check.msg);
    return false;
  }
  // I956: the tool bubble street projects have, over the head (it was an icon behind it).
  const { root: bubble } = buildJobWorkBubble(engine.PIXI, { sheet: jobWorkToolSheet(check.tool), iconUrl: itemIcon(check.tool) });
  bubble.x = engine.player.x;
  bubble.y = jobWorkBubbleY(engine.player.y, avatarDrawnHeight(engine.player));
  (engine.fxLayer || engine.entityLayer).addChild(bubble);
  work = { rid, jobId: project.jobId, units: 0, energy: 0, nextAt: Date.now() + unitMs(), toolSprite: bubble, tool: check.tool };
  engine.pushActivity(`You start to ${check.req.verb} with your ${itemLabel(check.tool)}.`);
  closePanel();
  publish(engine, true);
  return true;
}

/** I956: what the card over the pack says of this run (js/ui/work-card.js), null when nobody works. */
function workCardData(engine) {
  if (!work) return null;
  const project = activeProject(tower);
  const req = project?.jobId === work.jobId ? projectRequirements(work.jobId, project.got).find((r) => r.id === work.rid) : null;
  return req ? { title: req.desc, got: req.got, need: req.need, energy: work.energy, icon: itemIcon(work.tool), onStop: () => stopWork(engine, '') } : null;
}

function stopWork(engine, reason) {
  if (!work) return;
  const w = work;
  work = null;
  if (w.toolSprite && !w.toolSprite.destroyed) w.toolSprite.destroy({ children: true });
  if (reason) engine.prompt({ kicker: 'Tower Project', title: 'Work stopped', text: reason });
  // items/include/jobs.js cancelJobWork 451-455: the same thank-you as every project's.
  const project = activeProject(tower);
  const req = project?.jobId === w.jobId ? projectRequirements(w.jobId, project.got).find((r) => r.id === w.rid) : null;
  if (w.units) {
    const remaining = req ? Math.max(0, req.need - req.got) : 0;
    const text = `Thanks! You contributed ${w.units} units of the ${w.units + remaining} we need right now. It took ${(w.units * WORK_UNIT_MS) / 1000} seconds and used ${w.energy} energy.`;
    const target = streetView?.target;
    if (target && engine.say) engine.say(target, text, 5000);
    else engine.pushActivity(text);
  }
  publish(engine, true);
}

function tickWork(engine, now) {
  if (!work) return;
  const p = engine.player;
  if (work.toolSprite && !work.toolSprite.destroyed && p) {
    work.toolSprite.x = p.x;
    work.toolSprite.y = jobWorkBubbleY(p.y, avatarDrawnHeight(p));
  }
  if (now < work.nextAt) return;
  work.nextAt = Math.max(work.nextAt + unitMs(), now + (fast() ? 0 : unitMs() / 2));
  const project = activeProject(tower);
  if (!project || project.jobId !== work.jobId) return stopWork(engine, '');
  // QA (&towerfast=1): keep the tank topped up so long work runs finish headless.
  if (fast()) topUpMetabolic(engine.pc, 'energy', 500, { overTank: true });
  const res = applyWorkUnit(project.jobId, project.got, work.rid, workCtx(engine));
  if (!res.ok) return stopWork(engine, res.msg);
  work.units += 1;
  work.energy += res.energy;
  if (p) {
    // Beside the bubble, as a street project's, and a little further out: "constructed" is a long word.
    const at = jobWorkFloatPoint(p, null);
    engine.floatText(at.x + 34, at.y, `+1 ${res.req.verbPast}`, 0xf2c14e);
  }
  if (res.wear?.msg) engine.pushActivity(res.wear.msg);
  engine.updateHud();
  if (res.complete) {
    stopWork(engine, '');
    completeProject(engine);
    return;
  }
  if (res.left <= 0) stopWork(engine, '');
  refreshProtoArt(engine);
  publish(engine);
}

function contribute(engine, classId, n) {
  const project = activeProject(tower);
  if (!project) return false;
  const res = contributeItems(project.jobId, project.got, classId, n, engine.inv);
  if (!res.ok) {
    engine.toast(res.msg);
    return false;
  }
  engine.pushActivity(`You contributed ${res.amount} ${itemLabel(classId, res.amount)} to the ${TOWER_JOBS[project.jobId].title} project.`);
  engine.playSound?.('ITEM_GIVE', { volume: 0.55 });
  engine.updateHud();
  engine.refreshPack();
  goalsSeen(engine, project);
  if (res.complete) completeProject(engine);
  else refreshProtoArt(engine);
  engine.save();
  renderPanel(engine);
  publish(engine, true);
  return true;
}

/** proto onContribution: swap the scaffolding art at 1/3 and 2/3. */
function refreshProtoArt(engine) {
  if (tower.built || !streetView?.container || streetView.container.destroyed) return;
  const perc = projectPercent(TOWER_JOB, tower.project);
  const want = protoArtState(perc);
  if (streetView.protoState === want) return;
  streetView.protoState = want;
  const old = streetView.container.children[0];
  const spr = protoSprite(engine.PIXI, want);
  streetView.container.addChildAt(spr, 0);
  if (old) old.destroy();
  if (streetView.target) streetView.target.subtitle = `Tower project ${Math.round(perc * 100)}% done`;
}

function completeProject(engine) {
  const project = activeProject(tower);
  if (!project || !projectComplete(project.jobId, project.got)) return false;
  const def = TOWER_JOBS[project.jobId];
  if (project.key === 'project') {
    finishTower(tower);
    bridge?.markBuilt?.();
    setFlag(engine, BUILD_A_TOWER.buildFlag);
    // players/inc_jobs.js 466-468: job_cult_tower's line (it pays no iMG, so nothing follows).
    engine.pushActivity('The Tower project on your home street has completed.');
  } else {
    endExpansion(tower);
    engine.pushActivity(`Your Tower now has ${tower.floors} floors.`);
  }
  engine.playSound?.('COMPLETE_QUEST_REQUIREMENT', { volume: 0.6 });
  closePanel();
  engine.save();
  // G294: the job's completion text (quests/build_a_tower.js completion) keeps the quest card, not the prompt stack.
  engine.scriptedDialogue?.({ kicker: 'Tower Project', title: def.title, beats: [{ text: def.completion, response: 'OK' }] });
  // Rebuild the scene: the proto becomes the chassis, the construction floor a real floor.
  setTimeout(() => {
    // tower_end_expand -> tower_move_players: the owner goes to the (new) top floor.
    if (tower.floor != null) goToFloor(engine, ownerReloadFloor(tower));
    else engine.refreshHomeScene?.();
  }, 0);
  publish(engine, true);
  return true;
}

/**
 * G795: the floor everyone built is finished (the realtime server's home_tower_floor, or the shared
 * project's own end): the Tower grows a floor as completeProject's does, once. False when the
 * Tower is not building that floor (already applied).
 */
function finishShared(engine, floor) {
  const project = activeProject(tower);
  const wasJob = project ? goalJob(project) : '';
  const res = finishSharedExpansion(tower, floor);
  if (!res.ok) return false;
  if (wasJob) engine.query?.('projectSeen', { job: wasJob, over: true }, engine); // I1357
  if (work) stopWork(engine, '');
  engine.pushActivity(`Your Tower now has ${tower.floors} floors.`);
  closePanel();
  engine.save();
  const def = TOWER_JOBS[`job_tower_floor_${tower.floors}`];
  if (def) engine.scriptedDialogue?.({ kicker: 'Tower Project', title: def.title, beats: [{ text: def.completion, response: 'OK' }] });
  setTimeout(() => {
    if (tower.floor != null) goToFloor(engine, ownerReloadFloor(tower));
    else engine.refreshHomeScene?.();
  }, 0);
  publish(engine, true);
  return true;
}

function beginExpansion(engine) {
  const res = startExpansion(tower);
  if (!res.ok) {
    engine.toast({ already_building: 'A new floor is already under construction.', max_size_already: 'Your Tower is as tall as it gets.' }[res.error] || 'You cannot build a new floor now.');
    return res;
  }
  engine.pushActivity(`You started building floor ${tower.floors + 1} of your Tower. The Workbench is up on the new floor.`);
  engine.save();
  publish(engine, true);
  // tower_start_expand -> tower_rebuild -> tower_move_players: the owner, if inside, is
  // reloaded on the top row, the floor under construction.
  if (tower.floor != null) setTimeout(() => goToFloor(engine, ownerReloadFloor(tower), 'elevator'), 0);
  return res;
}

/* ------------------------------------------------------------------ */
/* Cancelling a floor (ours, Austin 2026-12-05)                         */
/* ------------------------------------------------------------------ */

/**
 * Austin 2026-12-05: "for convenience sake I'd like to let folks cancel" a Tower floor once started.
 * Glitch had no way back (tower.js tower_start_expand has no undo; the floor was a Workbench job
 * nobody could drop), so this is ours (inventions tower-floor-cancel). Starting takes nothing, so
 * cancelling gives back what was put in: solo it returns to your pack; a floor shared online goes
 * back to whoever gave each thing, through the site's ledger (home_projects.go towerCancel,
 * project_refund). Work done is not given back, and the confirm says so. The Tower keeps the floors
 * it had. Only the owner sees it: the Workbench's verb, and the floor project's window.
 */
const CANCEL_TEXT = {
  verb: 'cancel floor',
  tip: 'Stop building this floor and give back what was put in',
  button: 'Cancel this floor',
  title: (floor) => `Cancel floor ${floor}?`,
  yes: 'Yes, cancel it',
  no: 'Keep building',
};

function listGoods(items) {
  return Object.entries(items || {}).filter(([, n]) => n > 0).map(([cls, n]) => `${n.toLocaleString()} ${itemLabel(cls, n)}`).join(', ');
}

/** The confirm's words: what goes back, to whom, and that work does not. */
export function cancelConfirmText({ floor, items, work, shared }) {
  const what = listGoods(items);
  const back = what
    ? shared
      ? `Everything put in goes back to whoever gave it: ${what}.`
      : `Everything you put in goes back to your pack: ${what}.`
    : 'Nothing has been put in yet.';
  const done = work > 0 ? ` The work done (${work.toLocaleString()} unit${work === 1 ? '' : 's'}) can't be given back.` : '';
  return `Your Tower stays at ${floor - 1} floors. ${back}${done} You can start the floor again later.`;
}

/** The owner's Cancel (the Workbench's verb or the project window's button): a confirm, then the cancel. */
function confirmCancel(engine) {
  const project = activeProject(tower);
  if (!tower.built || !tower.expanding || !project) return false;
  if (work) stopWork(engine, '');
  closePanel();
  // Online, a floor the realtime server shares: what it holds now, and the server does the cancel.
  const shared = engine.mode === 'multiplayer' ? engine.query?.('towerFloorShared', engine) || null : null;
  const back = expansionRefund(project.jobId, shared ? shared.got : project.got);
  const floor = tower.floors + 1;
  engine.prompt({
    modal: true,
    kicker: 'Tower Project',
    title: CANCEL_TEXT.title(floor),
    text: cancelConfirmText({ floor, items: back.items, work: back.work, shared: Boolean(shared) }),
    choices: [{ value: 'ok', label: CANCEL_TEXT.yes }, { value: 'cancel', label: CANCEL_TEXT.no }],
    onChoice: (value) => {
      if (value !== 'ok') return;
      if (shared) engine.query?.('towerFloorCancel', engine);
      else cancelSolo(engine);
    },
  });
  return true;
}

/** Solo (or a floor never shared): the floor goes and what was put in comes back to the pack. */
function cancelSolo(engine) {
  if (work) stopWork(engine, '');
  const res = cancelExpansion(tower);
  if (!res.ok) return false;
  for (const [cls, n] of Object.entries(res.items)) addItem(engine.inv, cls, n);
  const what = listGoods(res.items);
  afterCancel(engine, res.floor, what ? ` You got back ${what}.` : '');
  return true;
}

/** The realtime server says the shared floor is cancelled (home_tower_cancelled): it goes, once. */
function cancelShared(engine, floor) {
  if (work) stopWork(engine, '');
  const res = cancelSharedExpansion(tower, floor);
  if (!res.ok) return false;
  afterCancel(engine, floor, ' Everything put in goes back to whoever gave it.');
  return true;
}

function afterCancel(engine, floor, more) {
  closePanel();
  engine.pushActivity(`You cancelled floor ${floor} of your Tower.${more}`);
  engine.playSound?.('ITEM_GIVE', { volume: 0.45 });
  engine.updateHud?.();
  engine.refreshPack?.();
  engine.save();
  publish(engine, true);
  // The construction floor is gone: inside, the owner goes to the top floor (or stays where they are).
  setTimeout(() => {
    if (tower.floor != null) goToFloor(engine, Math.min(tower.floor, tower.floors - 1));
    else engine.refreshHomeScene?.();
  }, 0);
}

/* ------------------------------------------------------------------ */
/* Panel                                                                */
/* ------------------------------------------------------------------ */


const CSS = `
.ht-card{width:min(600px,94vw);background:radial-gradient(circle at 92% 0%,color-mix(in srgb, var(--c-gold-83b) 18%, transparent),transparent 36%),var(--surface-card)}
.ht-kicker{font-size:var(--fs-sm);font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--c-gold-55);margin:0}
.ht-desc{margin:var(--sp-1) 0 .55rem;padding-left:var(--sp-5);border-left:4px solid var(--c-gold-79);color:var(--c-grey-45);font-size:var(--fs-md)}
.ht-phase{display:flex;align-items:center;gap:var(--sp-4);margin:.2rem 0 .45rem;font-size:var(--fs-base);font-weight:700;color:var(--c-sand-39)}
.ht-bar{flex:1;height:8px;border-radius:var(--radius-xs);background:var(--surface-sunken);overflow:hidden}
.ht-bar>i{display:block;height:100%;background:linear-gradient(90deg,var(--c-gold-79),var(--c-gold-87))}
.ht-list{list-style:none;margin:0;padding:0;display:grid;gap:var(--sp-3);max-height:52vh;overflow:auto}
.ht-row{display:grid;grid-template-columns:34px 1fr auto;gap:var(--sp-4);align-items:center;background:color-mix(in srgb, var(--surface-bright) 86%, transparent);border:1px solid var(--border);border-radius:var(--radius-md);padding:var(--sp-3) var(--sp-4)}
.ht-row img{width:32px;height:32px;object-fit:contain}
.ht-mark{display:grid;place-items:center;width:32px;height:32px;border-radius:var(--radius-sm);background:linear-gradient(var(--c-sand-85),var(--c-sand-73));color:var(--c-grey-29);font:400 var(--fs-xl)/var(--lh-none) var(--font-serif)}
.ht-row b{display:block;font-size:var(--fs-md);color:var(--c-sand-33)}
.ht-row small{display:block;font-size:var(--fs-sm);color:var(--c-sand-56)}
.ht-row small.ht-make.is-missing{font-weight:700;color:var(--c-umber-45)}
.ht-row small.ht-make.is-missing::before{content:"✕ "}
.ht-row a.ht-get{display:inline-block;font-size:var(--fs-sm);color:var(--c-blue-51);text-decoration:underline}
.ht-row.is-done{opacity:.6}
.ht-row.is-locked{opacity:.55;background:color-mix(in srgb, var(--surface-parchment) 80%, transparent)}
.ht-list .ht-row:has([data-ht-act="go"]:focus){outline:2px solid var(--focus);outline-offset:-2px;background:var(--surface-bright)}
.ht-card button{font:inherit;font-size:var(--fs-sm);font-weight:700;border-radius:var(--radius-md);border:1px solid var(--c-gold-78);background:var(--surface-bright);color:var(--c-umber-45);padding:.3rem var(--sp-5);cursor:pointer;white-space:nowrap}
.ht-card button.primary{background:var(--c-gold-79);border-color:var(--c-gold-70);color:var(--c-umber-30)}
.ht-card button[disabled],.ht-card button[aria-disabled="true"]{opacity:.45;cursor:not-allowed}
.ht-row small.ht-why{color:var(--c-umber-45);font-weight:700}
.ht-row small.ht-why[hidden]{display:none}
.ht-card button.is-on{background:var(--c-cream-96c);border-color:var(--c-gold-79);box-shadow:0 0 0 2px color-mix(in srgb, var(--c-gold-79) 35%, transparent)}
.ht-styles{display:grid;grid-template-columns:repeat(3,1fr);gap:var(--sp-3);margin:.2rem 0 var(--sp-5)}
.ht-styles button{display:flex;flex-direction:column;align-items:center;gap:.2rem;padding:var(--sp-3);white-space:normal}
.ht-styles img{height:62px;width:100%;object-fit:contain}
.home-tower-panel.ht-docked{justify-content:flex-start;align-items:stretch;background:transparent;pointer-events:none;padding:var(--sp-4)}
.home-tower-panel.ht-docked.ht-dock-right{justify-content:flex-end;padding-right:calc(var(--sp-4) + var(--inset-r, 0px))}
.home-tower-panel.ht-docked .ht-card{pointer-events:auto;width:min(380px,94vw);max-height:none;overflow:auto}
.ht-docked .ht-styles img{height:44px}
.home-tower-panel.ht-near{display:block}
.home-tower-panel.ht-near .ht-card{position:absolute;width:min(440px,94vw)}
.ht-config{display:grid;gap:var(--sp-2);max-height:40vh;overflow:auto;margin:var(--sp-1) 0 var(--sp-3)}
.ht-opt{display:grid;grid-template-columns:1fr auto 30px 30px;gap:var(--sp-3);align-items:center;background:color-mix(in srgb, var(--surface-bright) 86%, transparent);border:1px solid var(--border);border-radius:var(--radius-md);padding:var(--sp-2) .45rem}
.ht-opt-label b{display:block;font-size:var(--fs-md);color:var(--c-sand-33)}
.ht-dots{display:flex;flex-wrap:wrap;gap:3px;margin-top:3px}
.ht-dots i{width:6px;height:6px;border-radius:var(--radius-round);background:var(--c-slate-74);opacity:.4}
.ht-dots i.is-on{opacity:1}
.ht-opt small{font-size:var(--fs-xs);color:var(--c-sand-56)}
.ht-opt button{padding:var(--sp-1) 0;font-size:var(--fs-lg);line-height:var(--lh-none)}
.ht-name{display:flex;gap:var(--sp-3);align-items:center;margin:.3rem 0 .2rem}
.ht-special{display:flex;justify-content:center;gap:var(--sp-5);margin:.3rem 0 .2rem}
.ht-special button{display:inline-flex;align-items:center;gap:var(--sp-2);padding:.3rem var(--sp-5) .3rem .45rem}
.ht-special button>i{display:block;background:var(--ht-icon) center/contain no-repeat;opacity:.4}
.ht-special button:hover>i,.ht-special button:focus-visible>i{background-image:var(--ht-icon-hover);opacity:1}
.ht-special [data-ht-flip]>i{width:20px;height:16px}
.ht-special [data-ht-random]>i{width:18px;height:14px}
.ht-styles.is-left img{transform:scaleX(-1)}
.ht-name input{flex:1;font:inherit;font-size:var(--fs-base);padding:.3rem .45rem;border:1px solid var(--c-gold-78);border-radius:var(--radius-md)}
.ht-note{margin:.45rem 0 0;font-size:var(--fs-sm);color:var(--c-sand-51b)}
.ht-foot{display:flex;align-items:center;justify-content:space-between;gap:var(--sp-4);flex-wrap:wrap}
.ht-give{display:flex;align-items:center;justify-content:flex-end;gap:var(--sp-3);flex-wrap:wrap}
@media (max-width:480px){.ht-styles{grid-template-columns:repeat(2,1fr)}.ht-row{grid-template-columns:28px 1fr}.ht-row>div:last-child{grid-column:1/-1}}
`;

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  if (text) node.textContent = text;
  return node;
}

function ensurePanel() {
  if (panel || typeof document === 'undefined') return panel;
  if (!document.getElementById('ht-css')) {
    const style = document.createElement('style');
    style.id = 'ht-css';
    style.textContent = CSS;
    document.head.appendChild(style);
  }
  panel = document.createElement('div');
  panel.id = 'home-tower-panel';
  panel.className = 'glitch-modal home-tower-panel';
  panel.hidden = true;
  panel.innerHTML = `<div class="glitch-modal-card ht-card" role="dialog" aria-modal="true" aria-labelledby="ht-title">
    <div class="glitch-modal-head"><div style="flex:1 1 auto"><p class="ht-kicker" data-ht-kicker></p><h2 id="ht-title" data-ht-title></h2></div>
    <button type="button" class="verb-menu-x" data-ht-close aria-label="Close">×</button></div>
    <div data-ht-body></div>
  </div>`;
  const host = document.getElementById('make-panel')?.parentElement || document.body;
  host.appendChild(panel);
  panel.addEventListener('click', (e) => {
    if (e.target === panel || e.target.closest('[data-ht-close]')) closePanel();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && panel && !panel.hidden) {
      e.stopPropagation();
      closePanel();
    }
  }, true);
  return panel;
}

function openPanel(engine, mode, { near = null } = {}) {
  if (!ensurePanel()) return;
  panelMode = mode;
  panel.hidden = false;
  // ChassisManager: the configger docks at the side, with no dimming, and the
  // camera centres the Tower in the rest of the view (scaleVP).
  const dockRight = mode === 'customize' && towerDockRight(engine);
  panel.classList.toggle('ht-docked', mode === 'customize');
  panel.classList.toggle('ht-dock-right', dockRight);
  panelNear = mode === 'elevator' && near ? { engine, sprite: near } : null;
  if (mode === 'customize') lookAtTower(engine);
  renderPanel(engine);
  // #1544: the floors take the keys with the floor you would most likely ride to lit (defaultFloor).
  // Deferred, so the Enter that opened them does not also ride.
  if (mode === 'elevator') {
    const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn) => setTimeout(fn, 0);
    raf(() => {
      if (panel && !panel.hidden && panelMode === 'elevator') focusFloor(defaultFloor(floorButtons().length, hereFloor()));
    });
  }
}

/** #1544: the floors' buttons, top floor first, as listed. */
function floorButtons() {
  return panel ? [...panel.querySelectorAll('[data-ht-stop] [data-ht-act="go"]')] : [];
}

/** #1544: the place in the list of the floor you stand on (its button reads You are here), -1 if none. */
function hereFloor() {
  return floorButtons().findIndex((b) => b.getAttribute('aria-disabled') === 'true');
}

/**
 * #1544 (Austin 2026-12-18, the remake's choice): the floor lit first is the one you would most
 * likely ride to, so a two-floor Tower is Enter, Enter wherever you stand. Glitch lit the last floor
 * in the list, always (LocationSelectorDialog.as getDefaultChoiceIndex 550-551), the floor you were
 * on included; that rule stays when you stand elsewhere. Standing on the last floor (the Ground
 * Floor), the one just above you is lit instead: with one other floor, that is it. PURE.
 * `count`: the floors, top first; `here`: your floor's place in the list (-1: none).
 */
export function defaultFloor(count, here = -1) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  if (n < 1) return -1;
  const last = n - 1;
  if (here !== last || n < 2) return last;
  return here - 1;
}

function focusFloor(i) {
  const b = floorButtons()[i];
  if (!b) return;
  b.focus({ preventScroll: true });
  if (panel) panel.dataset.htLit = b.closest('[data-ht-stop]')?.dataset.htStop ?? '';
}

/**
 * #1544 (player report: Enter at the elevator opened Ride again over the floors, and again): Glitch's
 * floor chooser held the keys (LocationSelectorDialog.as): the arrows moved between the floors
 * (upArrowKeyHandler and the others 554-586, focusNextChoice / focusPrevChoice 868-886, round the
 * ends), Enter took the lit one (enterKeyHandler 589-592), which did nothing on the floor you were on
 * (onButtonChosen 626, a disabled button). PURE: what a key does while the floors are open.
 * `count`: the floors; `at`: the lit floor's place in the list (-1: none); `here`: the floor you are
 * on (-1: none; with no floor lit, a key lights defaultFloor); `inPanel`: the focus is on
 * another control in the window (Rename, Close: its own keys); `typing`: in the floor name field.
 * { move: i } lights floor i, { go: true } takes the lit floor, { hold: true } keeps the key from the
 * street, null leaves it alone.
 * @returns {{ move?: number, go?: boolean, hold?: boolean }|null}
 */
export function elevatorKey(e, { count = 0, at = -1, here = -1, inPanel = false, typing = false } = {}) {
  if (!e || e.ctrlKey || e.metaKey || e.altKey || typing) return null;
  const k = String(e.key || '');
  if (k === 'Escape' || k === 'Tab') return null;
  const prev = k === 'ArrowUp' || k === 'ArrowLeft';
  const next = k === 'ArrowDown' || k === 'ArrowRight';
  if (prev || next || k === 'Home' || k === 'End') {
    if (count < 1) return { hold: true };
    if (k === 'Home') return { move: 0 };
    if (k === 'End') return { move: count - 1 };
    if (at < 0) return { move: defaultFloor(count, here) };
    return { move: (at + (next ? 1 : -1) + count) % count };
  }
  if (k === 'Enter' || k === ' ' || k === 'Spacebar') {
    if (e.repeat) return { hold: true };
    if (at >= 0) return { go: true };
    if (inPanel) return { hold: true, native: true };
    // The focus is off the window (a click on the street): Enter lights the default floor, never rides.
    return count > 0 ? { move: defaultFloor(count, here) } : { hold: true };
  }
  // The street's own keys (walk, jump, E for the nearest thing) stay out while the floors are open.
  if (['w', 'a', 's', 'd', 'e'].includes(k.toLowerCase())) return { hold: true };
  return null;
}

/**
 * #1544: the floors' keys (elevatorKey), ahead of the game's (registered at init, before game.js
 * main adds its own keydown), so a key the floors take never reaches the street.
 */
let elevatorKeysOn = false;
function holdElevatorKeys() {
  if (elevatorKeysOn || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  elevatorKeysOn = true;
  window.addEventListener('keydown', (e) => {
    if (!panel || panel.hidden || panelMode !== 'elevator') return;
    const active = document.activeElement;
    const list = floorButtons();
    const at = list.indexOf(active);
    const typing = Boolean(active?.matches?.('input, textarea, select, [contenteditable="true"]')) && panel.contains(active);
    const inPanel = at < 0 && Boolean(active && active !== document.body && panel.contains(active));
    const act = elevatorKey(e, { count: list.length, at, here: hereFloor(), inPanel, typing });
    if (!act) return;
    e.stopImmediatePropagation();
    if (act.native) return;
    e.preventDefault();
    if (act.move != null) {
      if (act.move !== at) engineRef?.playSound?.('CLICK_SUCCESS'); // focusNextChoice 870
      focusFloor(act.move);
    } else if (act.go) list[at]?.click();
  }, true);
}

/**
 * #1544 (ours): the elevator's floors open beside the column that was clicked (the elevator stands
 * at the floor's left, x 90), not in the middle of the view, so the pointer moves a step from the
 * column to a floor. Glitch's LocationSelectorDialog sat in the middle (Dialog.as _place); with no
 * column to measure (a test page, no canvas) the card stays in the middle as it was.
 * PURE: the card's top left in the panel's own px, from the column's box and the card's size, all
 * in client px. The card goes right of the column, else left of it, its middle level with the
 * column's door (`doorY`), kept `pad` inside the panel.
 * @param {{ left: number, right: number, doorY: number }} column
 * @param {{ width: number, height: number }} card
 * @param {{ left: number, top: number, width: number, height: number }} area  the panel
 * @returns {{ left: number, top: number }}
 */
export function besideColumn(column, card, area, { gap = 12, pad = 8 } = {}) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const roomRight = area.left + area.width - pad - (column.right + gap);
  const x = roomRight >= card.width ? column.right + gap : column.left - gap - card.width;
  const left = clamp(x - area.left, pad, Math.max(pad, area.width - card.width - pad));
  const top = clamp(column.doorY - card.height / 2 - area.top, pad, Math.max(pad, area.height - card.height - pad));
  return { left: Math.round(left), top: Math.round(top) };
}

/** World px over the column's foot where its door's middle is (the avatar's middle as it stands at it). */
const ELEVATOR_DOOR_MID = 120;

/** #1544: place the open floors card beside its column (besideColumn), or back in the middle. */
function placeNearColumn() {
  const card = panel?.querySelector?.('.ht-card');
  if (!card) return;
  const near = panelNear;
  const sprite = near?.sprite;
  const engine = near?.engine;
  const canvas = engine?.canvas;
  const ents = engine?.entityLayer;
  const rect = canvas?.getBoundingClientRect?.();
  const area = panel.getBoundingClientRect?.();
  const ok = sprite && !sprite.destroyed && ents?.toGlobal && rect?.width && area?.width;
  panel.classList.toggle('ht-near', Boolean(ok));
  if (!ok) {
    card.style.left = '';
    card.style.top = '';
    return;
  }
  const k = (engine.camera?.w || 960) / rect.width;
  const half = (Number(sprite.width) || 180) / 2;
  const a = ents.toGlobal({ x: sprite.x - half, y: sprite.y - ELEVATOR_DOOR_MID });
  const b = ents.toGlobal({ x: sprite.x + half, y: sprite.y - ELEVATOR_DOOR_MID });
  const column = { left: rect.left + a.x / k, right: rect.left + b.x / k, doorY: rect.top + a.y / k };
  const size = card.getBoundingClientRect();
  const at = besideColumn(column, { width: size.width, height: size.height }, area);
  card.style.left = `${at.left}px`;
  card.style.top = `${at.top}px`;
}

function closePanel() {
  if (panel) {
    panel.hidden = true;
    panel.classList.remove('ht-dock-right', 'ht-near');
    const card = panel.querySelector?.('.ht-card');
    if (card) {
      card.style.left = '';
      card.style.top = '';
    }
  }
  panelNear = null;
  giveQty.clear();
  panelMode = null;
  releaseTowerLook();
}

/**
 * scaleVP: itemstack_pt.x = tower x - WIDTH_OF_CONFIG_UI / 2, and y the
 * Tower's middle (the remake does not zoom out, so it frames the middle).
 */
const CONFIG_UI_W = 380;
let towerLook = null;

/** #1517: dock Customize on the right when the Tower sits on the left half of the home street so the camera has room to pan right. */
function towerDockRight(engine) {
  const box = streetView?.container;
  const bounds = engine?.street?.bounds;
  if (!box || box.destroyed || !bounds) return false;
  const l = Number(bounds.l);
  const r = Number(bounds.r);
  if (!Number.isFinite(l) || !Number.isFinite(r) || r <= l) return false;
  return box.x < (l + r) / 2;
}

function lookAtTower(engine) {
  const box = streetView?.container;
  const p = engine?.player;
  if (!box || box.destroyed || !p || typeof engine.setCameraLook !== 'function') return;
  const now = engine.cameraLook || { x: 0, y: 0 };
  if ((now.x || now.y) && !(towerLook && now.x === towerLook.x && now.y === towerLook.y)) return;
  const b = towerBounds(composeTower(tower.style, extraFloors(tower), tower.config, tower.facingRight));
  const mid = box.y + (b.t + b.b) / 2;
  const dockRight = towerDockRight(engine);
  if (panel && panelMode === 'customize') panel.classList.toggle('ht-dock-right', dockRight);
  // cameraTargetY puts the target 75% down the location view: centre `mid` instead.
  const dy = Math.round(mid - p.y + (engine.camera?.h || 408) * 0.25);
  const dx = Math.round(box.x - p.x + (dockRight ? CONFIG_UI_W / 2 : -CONFIG_UI_W / 2));
  towerLook = { x: dx, y: dy, engine };
  engine.setCameraLook(dx, dy);
}

function releaseTowerLook() {
  if (!towerLook) return;
  const { engine } = towerLook;
  const now = engine?.cameraLook;
  if (now && now.x === towerLook.x && now.y === towerLook.y) engine.setCameraLook(0, 0);
  towerLook = null;
}

function renderPanel(engine) {
  if (!panel || panel.hidden) return;
  const q = (s) => panel.querySelector(s);
  const body = q('[data-ht-body]');
  body.replaceChildren();
  if (panelMode === 'project') renderProject(engine, q, body);
  else if (panelMode === 'elevator') renderElevator(engine, q, body);
  else if (panelMode === 'customize') renderCustomize(engine, q, body);
  if (panelMode === 'elevator') placeNearColumn();
  else panel.classList.remove('ht-near');
}

function renderProject(engine, q, body) {
  const project = activeProject(tower);
  if (!project) return closePanel();
  const def = TOWER_JOBS[project.jobId];
  q('[data-ht-kicker]').textContent = project.key === 'project' ? 'Tower Project · Your Home Street' : `Tower Project · ${towerLabel(tower)}`;
  q('[data-ht-title]').textContent = def.title;
  body.append(el('p', { class: 'ht-desc' }, def.desc));
  const perc = projectPercent(project.jobId, project.got);
  const phase = el('div', { class: 'ht-phase' });
  const bar = el('div', { class: 'ht-bar' });
  const fill = el('i');
  fill.style.width = `${Math.round(perc * 100)}%`;
  bar.append(fill);
  phase.append(el('span', {}, `${Math.round(perc * 100)}% done`), bar);
  body.append(phase);
  const list = el('ul', { class: 'ht-list' });
  const ctx = workCtx(engine);
  goalsSeen(engine, project);
  for (const r of projectRequirements(project.jobId, project.got)) {
    const li = el('li', { class: `ht-row${r.done ? ' is-done' : ''}${!r.done && !r.open ? ' is-locked' : ''}`, dataset: { htReq: r.id } });
    const img = el('img', { src: itemIcon(r.type === 'work' ? r.classIds[0] : r.classId), alt: '' });
    img.onerror = () => {
      img.style.visibility = 'hidden';
    };
    const text = el('div');
    text.append(el('b', {}, r.type === 'work' ? `${r.desc}: ${r.verb} with a ${itemLabel(r.classIds[0])}` : `${r.desc}: ${r.need} ${itemLabel(r.classId, r.need)}`));
    const meta = [`${r.got.toLocaleString()} / ${r.need.toLocaleString()}`];
    if (r.type === 'item') meta.push(`you have ${countItem(engine.inv, r.classId)}`);
    if (r.type === 'work') meta.push(workStepCost(r));
    if (!r.done && !r.open) meta.push('opens after the earlier steps');
    text.append(el('small', {}, meta.join(' · ')));
    // #641: what the part takes to make (Wall Segments: a Construction Tool, Engineering I and
    // Furnituremaking II), and where to get it, as a street project's row says (js/street-job-asks.js).
    const make = itemMakeNote(r, { recipesFor: listRecipesProducing, skillLabel: (id) => skillRankLabel(id, getSkillCatalog()), itemName: (cls) => itemLabel(cls), learned: engine.learnedSkills || [] });
    if (make) text.append(el('small', { class: `ht-make${make.missing.length ? ' is-missing' : ''}`, dataset: { htMake: r.classId } }, make.text));
    const getLink = getItLink(engine, itemAskSubject(r, itemLabel));
    if (getLink) text.append(getLink);
    // I1357 (ours): Track this lists everything the part takes, in Quests.
    const track = r.type === 'item' && !r.done ? engine.query?.('trackThis', { cls: r.classId, src: { job: goalJob(project), rid: r.id, label: 'your Tower', need: r.need, got: r.got } }, engine) : null;
    if (track) text.append(track);
    const acts = el('div');
    // #904 (R60), as a street project's row: a part you can't add to yet says why on a tap.
    const check = r.open && r.type === 'work' ? workCheck(project.jobId, project.got, r.id, ctx) : null;
    const have = r.type === 'item' ? countItem(engine.inv, r.classId) : 0;
    const why = askOffReason(r, { open: true, have, left: r.need - r.got, work: check, plural: itemLabel(r.classId, 2) });
    if (why) {
      li.setAttribute(WHY_HOST, '');
      markWhyRow(li, why);
      text.append(el('small', { class: 'ht-why', role: 'status', 'aria-live': 'polite', hidden: '', [WHY_NOTE]: '', dataset: { htWhy: r.id } }));
    }
    if (r.open && r.type === 'item') {
      acts.append(givePicker(engine, r, Math.min(have, r.need - r.got), why));
    } else if (r.open && r.type === 'work') {
      const b = el('button', { type: 'button', class: 'primary', dataset: { htAct: 'work' } }, 'Work');
      if (check.ok) b.title = `${r.need - r.got} units, 1.5s each`;
      else if (check.msg) markOff(b, check.msg);
      else b.disabled = true;
      b.addEventListener('click', () => startWork(engine, r.id));
      acts.append(b);
    } else if (r.done) acts.append(el('small', {}, '✓'));
    li.append(img, text, acts);
    list.append(li);
  }
  body.append(list);
  const note = el('p', { class: 'ht-note' }, project.key === 'project'
    ? 'Your Tower opens with two floors. Add more from inside, up to nine.'
    : `When this project is done your Tower has ${tower.floors + 1} floors.`);
  if (project.key !== 'expansion') {
    body.append(note);
    return;
  }
  // Ours (tower-floor-cancel): the owner's Cancel, on the note's line so the window grows no taller.
  const foot = el('div', { class: 'ht-foot' });
  const b = el('button', { type: 'button', dataset: { htAct: 'cancel-floor' } }, CANCEL_TEXT.button);
  b.addEventListener('click', () => confirmCancel(engine));
  foot.append(note, b);
  body.append(foot);
}

/** I1357: the project a goal follows: a floor's own, so the next floor's asks are new ones. */
const goalJob = (project) => (project.key === 'project' ? project.jobId : `${project.jobId}:${tower.floors}`);

/** I1357: what is put in counts for a goal that follows this project (features/make-goals-feature.js). */
function goalsSeen(engine, project) {
  engine.query?.('projectSeen', { job: goalJob(project), phase: 0, rows: projectRequirements(project.jobId, project.got).map((r) => ({ rid: r.id, need: r.need, got: r.got })) }, engine);
}

/** An item ask's "Where to get it": its Encyclopedia page at How to get it (street-jobs-feature askGetLink). */
let getItIndexAsked = false;
function getItLink(engine, subject) {
  if (!subject || typeof engine?.encyclopediaLink !== 'function') return null;
  const a = engine.encyclopediaLink(subject, 'ht-get');
  if (!a) {
    if (!engine.encyclopediaReady && !getItIndexAsked && typeof engine.encyclopediaLoad === 'function') {
      getItIndexAsked = true;
      Promise.resolve(engine.encyclopediaLoad()).then(() => renderPanel(engine), () => {});
    }
    return null;
  }
  a.href = itemGetHref(a.href);
  a.textContent = JOB_ASK_TEXT.getIt;
  a.title = JOB_ASK_TEXT.getItTip(sitePageWhere(a.href));
  a.dataset.htGet = subject.id;
  return a;
}

/**
 * A part's How many (#435): Glitch's tower floors are jobs, and JobDetailsUI.as asks with a
 * QuantityPicker (63-75: min 1 and a Max button) that starts at 1 (131) and goes up to what you have
 * and the step still needs (216). The step row is the game's one chooser (js/ui/count-chooser.js);
 * the button says the count ("Add 3"). Nothing to give shows a greyed Add.
 */
function givePicker(engine, r, max, why = '') {
  const top = Math.max(0, Math.floor(Number(max) || 0));
  // COUNTUI: the shared How many look (js/ui/count-chooser.js): the step row, Just One, then Add (appended last).
  const box = el('div', { class: 'ht-give count-pop', dataset: { htGive: r.id } });
  const go = el('button', { type: 'button', class: 'primary count-pop-go', dataset: { htAct: 'give' } }, 'Add');
  if (!top) {
    if (why) markOff(go, why);
    else go.disabled = true;
    box.append(go);
    return box;
  }
  // #832: a count typed for this part stays; else where it starts is the shared rule's (COUNT_STARTS towerAdd).
  let n = countFromField(giveQty.get(r.id) ?? countStart('towerAdd', top), top);
  const give = () => {
    giveQty.delete(r.id);
    contribute(engine, r.classId, n);
  };
  go.addEventListener('click', give);
  if (top > 1) {
    box.insertAdjacentHTML('afterbegin', countStepMarkup({
      value: n,
      max: top,
      verb: 'Add',
      attrs: { dec: 'data-ht-qty-dec', inc: 'data-ht-qty-inc', num: 'data-ht-qty-num', max: 'data-ht-qty-max' },
    }));
    const input = box.querySelector('[data-ht-qty-num]');
    const set = (v, typing = false) => {
      n = countFromField(v, top);
      giveQty.set(r.id, n);
      if (!typing) input.value = String(n);
      syncCountStep(input, n, top);
      go.textContent = `Add ${n}`;
    };
    box.querySelector('[data-ht-qty-dec]').addEventListener('click', () => set(n - 1));
    box.querySelector('[data-ht-qty-inc]').addEventListener('click', () => set(n + 1));
    box.querySelector('[data-ht-qty-max]').addEventListener('click', () => set(top));
    // #832: Just One adds one, in one press.
    const justOne = () => {
      set(1);
      give();
    };
    box.insertAdjacentHTML('beforeend', justOneMarkup({ max: top, attr: 'data-ht-qty-one' }));
    box.querySelector('[data-ht-qty-one]').addEventListener('click', justOne);
    bindCountField(input, {
      max: () => top,
      set: (v) => set(v),
      preview: (v) => set(v, true),
      confirm: (v) => {
        set(v);
        give();
      },
      cancel: () => input.blur(),
      one: justOne,
    });
    box.querySelector('.count-pop-step').addEventListener('keydown', (e) => {
      if (e.target === input) return;
      if (isJustOneKey(e)) {
        e.preventDefault();
        e.stopPropagation();
        justOne();
        return;
      }
      const next = countKeyValue(e.key, n, top);
      if (next == null) return;
      e.preventDefault();
      e.stopPropagation();
      set(next);
    });
  }
  go.textContent = `Add ${n}`;
  box.append(go);
  return box;
}

function renderElevator(engine, q, body) {
  q('[data-ht-kicker]').textContent = `${TOWER_GEO.elevatorLabel} · ${towerLabel(tower)}`;
  q('[data-ht-title]').textContent = 'Elevator';
  const list = el('ul', { class: 'ht-list' });
  for (const stop of [...elevatorStops(tower)].reverse()) {
    const li = el('li', { class: 'ht-row', dataset: { htStop: stop.index } });
    // The mark the column shows on that floor (L, 1, 2, ...).
    const icon = el('span', { class: 'ht-mark', 'aria-hidden': 'true' }, stop.mark);
    const text = el('div');
    text.append(el('b', {}, stop.label));
    if (stop.construction) text.append(el('small', {}, 'Under construction: the Workbench is here'));
    const acts = el('div');
    const here = stop.index === tower.floor;
    // #1544: the floor you are on stays in the keys' path (aria-disabled, not disabled: a disabled
    // button takes no focus), lit and refused as Glitch's (LocationSelectorDialog.as onButtonChosen 626).
    const b = el('button', { type: 'button', class: here ? 'is-on' : 'primary', dataset: { htAct: 'go' }, 'aria-disabled': here ? 'true' : false }, here ? 'You are here' : 'Go');
    b.addEventListener('click', () => {
      if (stop.index !== tower.floor) goToFloor(engine, stop.index);
      else engine.playSound?.('CLICK_FAILURE');
    });
    acts.append(b);
    li.append(icon, text, acts);
    list.append(li);
  }
  body.append(list);
  // tower_set_floor_name: rename the floor you stand on.
  const row = el('div', { class: 'ht-name' });
  const input = el('input', { type: 'text', maxlength: '25', placeholder: 'Name this floor', value: tower.floorLabels[tower.floor] || '', 'aria-label': 'Floor name' });
  const save = el('button', { type: 'button' }, 'Rename floor');
  save.addEventListener('click', () => {
    const check = sanitizeObjectName(input.value, { max: TOWER_NAME_MAX });
    const res = setFloorLabel(tower, tower.floor, input.value);
    engine.save();
    renderPanel(engine);
    publish(engine, true);
    if (check.stripped && res.label) engine.toast?.(strippedNameNotice(res.label), 3200);
    else if (!check.ok && String(input.value || '').trim()) engine.toast?.(OBJECT_NAME_NEEDS_MSG, 2400);
  });
  row.append(input, save);
  body.append(row);
  const costs = expandCosts(tower);
  body.append(el('p', { class: 'ht-note' }, costs.count
    ? `${costs.count} more floor${costs.count === 1 ? '' : 's'} can be added. Start one from Decorate: press Build a New Floor.`
    : 'Your Tower is as tall as it gets.'));
}

/** QA / canvas form of a config: "floor_top:3,floor_1:2,...". */
function configString(config) {
  return Object.entries(config || {}).map(([k, v]) => `${k}:${v}`).join(',');
}

function parseConfigString(text) {
  const out = {};
  for (const pair of String(text || '').split(',')) {
    const [k, v] = pair.split(':');
    if (k && v) out[k.trim()] = Number.isFinite(Number(v)) ? Number(v) : v.trim();
  }
  return out;
}

/**
 * Re-draw the street Tower after a Customize change and keep the panel open
 * (ChassisManager previews every change in place until the player is done).
 */
function applyCustomize(engine) {
  engine.save();
  publish(engine, true);
  // G1284: ChassisManager.as 552 took the home's picture again after a chassis change (profiles-feature homePictureStale).
  engine.query?.('homePictureStale', 'tower', engine);
  if (streetView?.container && !streetView.container.destroyed && tower.built) {
    drawExterior(engine, streetView.container);
    if (streetView.target) streetView.target.label = towerLabel(tower);
    if (panelMode === 'customize') lookAtTower(engine);
  } else {
    engine.refreshHomeScene?.();
  }
  renderPanel(engine);
}

/**
 * ChassisManager / ConfiggerUI: the style picker, then one row per part with
 * its label, a dot per choice (the current one lit) and < > buttons that wrap,
 * a Randomize button, and the tower name (TowerNameUI, 25 chars).
 */
function renderCustomize(engine, q, body) {
  q('[data-ht-kicker]').textContent = towerLabel(tower);
  q('[data-ht-title]').textContent = 'Customize your Tower';
  // ChassisPickerUI.as 294: the style thumbnails face the way the Tower does.
  const grid = el('div', { class: `ht-styles${tower.facingRight === false ? ' is-left' : ''}` });
  for (const style of Object.values(TOWER_STYLES)) {
    const b = el('button', { type: 'button', class: tower.style === style.id ? 'is-on' : '', dataset: { htStyle: style.id } });
    const thumb = towerArticle(style.id, 'floor_top', normalizeTowerState({ style: style.id }).config.floor_top);
    b.append(el('img', { src: thumb ? `${TOWER_ART_DIR}${thumb[0]}` : '', alt: '' }), el('span', {}, style.name));
    b.addEventListener('click', () => {
      if (tower.style === style.id) return;
      setTowerStyle(tower, style.id);
      engine.pushActivity(`Your Tower is now a ${style.name}.`);
      applyCustomize(engine);
    });
    grid.append(b);
  }
  body.append(grid);
  const list = el('div', { class: 'ht-config', dataset: { htConfig: tower.style } });
  for (const row of towerConfigRows(tower.style, extraFloors(tower))) {
    const cur = tower.config[row.key];
    const line = el('div', { class: 'ht-opt', dataset: { htOpt: row.key } });
    const dots = el('span', { class: 'ht-dots', 'aria-hidden': 'true' });
    for (let i = 1; i <= row.choices; i += 1) dots.append(el('i', { class: i === cur ? 'is-on' : '' }));
    const label = el('div', { class: 'ht-opt-label' });
    label.append(el('b', {}, row.label), dots);
    const step = (dir) => {
      setTowerConfig(tower, stepConfig(tower.style, tower.config, row.key, dir));
      applyCustomize(engine);
    };
    const prev = el('button', { type: 'button', 'aria-label': `Previous ${row.label}`, dataset: { htStep: `${row.key}:-1` } }, '‹');
    const next = el('button', { type: 'button', 'aria-label': `Next ${row.label}`, dataset: { htStep: `${row.key}:1` } }, '›');
    prev.addEventListener('click', () => step(-1));
    next.addEventListener('click', () => step(1));
    const count = el('small', {}, `${cur} of ${row.choices}`);
    line.append(label, count, prev, next);
    list.append(line);
  }
  body.append(list);
  // ConfiggerUI "toss in the flip": after the rows, one centred row with Flip
  // and Randomize (ConfiggerChoiceElementUI flip_bt / randomize_bt, 10 px apart).
  const tools = el('div', { class: 'ht-special' });
  const iconButton = (label, data, icon, hover, title) => {
    const b = el('button', { type: 'button', dataset: data, title });
    const i = el('i', { 'aria-hidden': 'true' });
    i.style.setProperty('--ht-icon', `url("${icon}")`);
    i.style.setProperty('--ht-icon-hover', `url("${hover}")`);
    b.append(i, el('span', {}, label));
    return b;
  };
  const flip = iconButton('Flip', { htFlip: tower.facingRight === false ? 'left' : 'right' }, CHASSIS_ICONS.chassis_flip, CHASSIS_ICONS.chassis_flip_hover, 'Turn it around');
  flip.addEventListener('click', () => {
    flipTower(tower);
    applyCustomize(engine);
  });
  const random = iconButton('Randomize', { htRandom: '1' }, CHASSIS_ICONS.chassis_randomize, CHASSIS_ICONS.chassis_randomize_hover, '');
  random.addEventListener('click', () => {
    setTowerConfig(tower, randomTowerConfig(tower.style));
    applyCustomize(engine);
  });
  tools.append(flip, random);
  body.append(tools);
  const row = el('div', { class: 'ht-name' });
  const input = el('input', { type: 'text', maxlength: '25', placeholder: 'Name your Tower (shown on its sign)', value: tower.name, 'aria-label': 'Tower name' });
  const save = el('button', { type: 'button', class: 'primary' }, 'Set name');
  save.addEventListener('click', () => {
    const check = sanitizeObjectName(input.value, { max: TOWER_NAME_MAX });
    tower.name = cleanTowerName(input.value);
    applyCustomize(engine);
    if (check.stripped && tower.name) engine.toast?.(strippedNameNotice(tower.name), 3200);
    else if (!check.ok && String(input.value || '').trim()) engine.toast?.(OBJECT_NAME_NEEDS_MSG, 2400);
  });
  row.append(input, save);
  body.append(row);
  body.append(el('p', { class: 'ht-note' }, 'Tower styles cost credits in the original; here they are free, like wallpaper. Floor rows appear as your Tower grows.'));
}

/* ------------------------------------------------------------------ */
/* Magic Rock                                                           */
/* ------------------------------------------------------------------ */

/** G231: the home street's rock (homes-feature, through the bridge), or null. */
function streetRock() {
  return bridge?.rock?.() || null;
}

/**
 * The rock has the Tower quest to give (G231/G232, a recorded remake change: the rock offers
 * build_a_tower through talk to). #1057: a running quest no longer enables talk to. In Glitch
 * talk to was enabled only on a new player's street or with iMG to hand over (magic_rock.js
 * conditions 378-385), and a click on a one-click item whose verb is off opened the menu
 * (TSFrontController.as 3755-3758); a reminder here made every click say "Finish the Tower Project".
 */
function rockHasTalk(engine) {
  return rockOffers(engine).length > 0;
}

function talkToRock(engine) {
  const offers = rockOffers(engine);
  if (offers.length) {
    const card = offers[0];
    engine.offerQuestDialogue({
      title: card.title,
      kicker: 'Magic Rock',
      beats: card.beats,
      acceptLabel: card.acceptLabel,
      declineLabel: card.declineLabel,
      onAccept: () => acceptTowerQuest(engine),
    });
    return true;
  }
  // G318: the Magic Rock's own words. Nothing to offer: the familiar's empty line (players/inc_familiar.js
  // 219, 227); the tower quest's steps: its requirement (build_a_tower.js 40) and its offer's last line (3).
  const text = !questActive(engine)
    ? "That's odd, I coulda sworn I had something for you..."
    : bridge?.towerItem?.()
      ? 'Finish the Tower Project'
      : 'Go to your home street and Cultivate a Tower to get started.';
  engine.say?.(streetRock(), text, 4200);
  return true;
}

function acceptTowerQuest(engine) {
  const result = acceptOffer(engine.questState, BUILD_A_TOWER.id, questCtx(engine));
  if (!result.ok) return false;
  engine.pushActivity(`New quest: ${questDef()?.title || 'Build a Tower'}`);
  // build_a_tower.onCreate: a Tower already cultivated counts at once.
  if (bridge?.towerItem?.()) setFlag(engine, BUILD_A_TOWER.cultivateFlag);
  const rock = streetRock();
  if (rock) rock.subtitle = 'Build a Tower';
  engine.save();
  publish(engine, true);
  return true;
}

/* ------------------------------------------------------------------ */
/* homes-feature hooks                                                  */
/* ------------------------------------------------------------------ */

function onCultivated(engine, item) {
  tower.project = {};
  setFlag(engine, BUILD_A_TOWER.cultivateFlag);
  engine.pushActivity('You imagined the plans for a Tower. Start the project to build it.');
  publish(engine, true);
  return item;
}

/** QA &towervisits=N (a fresh game runs no restore, so init reads it too). */
function qaTowerVisits(engine) {
  const raw = engine?.param?.('towervisits');
  const n = raw == null || raw === '' ? NaN : Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
}

/** items/include/jobs.js hasInProgressJob: something has gone into the Tower project. */
function projectStarted() {
  return !tower.built && projectPercent(TOWER_JOB, tower.project) > 0;
}

/**
 * proto remove verb (proto_furniture_tower_chassis.js:49-77): an untouched
 * proto goes after "Please Confirm!"; a started project first needs Wine of the
 * Dead poured on it (homes-feature pour, js/wine-pour.js). A built Tower stays.
 */
function requestRemove(engine, item, doRemove) {
  if (!item) return false;
  if (item.endClass === TOWER_CHASSIS) {
    engine.toast('Your Tower is built; it stays.');
    return false;
  }
  if (projectStarted()) {
    engine.toast(WOTD_TEXT.pourFirst, 3200);
    return false;
  }
  // G277: a prompt, not a quest card (proto_furniture_tower_chassis.js 66-76 prompts_add,
  // is_modal, choices ok / cancel): no New Quest heading, no quest sound; Escape is the Nevermind.
  engine.prompt({
    modal: true,
    title: 'Please Confirm!',
    text: 'Are you really sure you want to remove this Tower?',
    choices: [{ value: 'ok', label: 'Yes' }, { value: 'cancel', label: 'Nevermind' }],
    onChoice: (value) => {
      if (value !== 'ok') return;
      tower.project = {};
      if (work) stopWork(engine, '');
      doRemove();
      publish(engine, true);
    },
  });
  return true;
}

/** Wine of the Dead on the Tower proto: proto resetJob, everything put in is lost. */
function cancelProject(engine) {
  if (!projectStarted()) return false;
  if (work) stopWork(engine, '');
  tower.project = {};
  if (panelMode === 'project') closePanel();
  engine.save();
  refreshProtoArt(engine);
  publish(engine, true);
  return true;
}

export const towerApi = {
  connect(b) {
    bridge = b;
  },
  state: () => tower,
  currentFloor,
  isConstructionFloor,
  floorTitle,
  spawnStreet,
  /** #2391: roof lines for a built Tower on the home street (used before settleHomeStreetSave so roof Icons stay put across reloads). */
  streetRoofLines({ item, x, groundY } = {}) {
    if (!item || !tower.built || item.endClass !== TOWER_CHASSIS || !Number.isFinite(x)) return [];
    return towerRoofLines(tower.style, extraFloors(tower), tower.config, tower.facingRight, x, groundY);
  },
  spawnFloor,
  /** homes-feature applySwatch: keep an active top-floor Tower hatch in step with ceiling swatch changes. */
  syncHatchTexture(engine, ceiling = '') {
    const spr = floorView?.targets?.hatch?.sprite;
    if (!spr || spr.destroyed) return;
    const hiresHatch = (engine?.resolution || 1) > 1.5;
    spr.texture = textureFromUrl(roofHatchUrl(ceiling, hiresHatch));
  },
  /** `via` 'door' lands at the teleport point (tower_get_teleport_point), as /tower does; default the elevator. */
  goToFloor: (engine, floor, via) => goToFloor(engine, floor, via),
  teleportToFloor: (engine, floor, via) => teleportToFloor(engine, floor, via),
  leaveTower: (engine) => leaveTower(engine),
  /** homes-feature: a street scene resets the floor pointer. */
  clearFloor() {
    tower.floor = null;
  },
  /** homes-feature prepareHomePlace: restore a specific Tower floor when returning from a refused join. */
  restoreFloor(floor) {
    if (!tower.built) return false;
    const max = tower.floors + (tower.expanding ? 1 : 0);
    const idx = Math.floor(Number(floor));
    if (!Number.isInteger(idx) || idx < 0 || idx >= max) return false;
    tower.floor = idx;
    return true;
  },
  /** How the avatar reached this floor: 'door' (ground floor, from outside) or 'elevator'. */
  takeFloorArrival() {
    const via = floorArrival;
    floorArrival = null;
    return via;
  },
  takeArrivalX() {
    const x = arrivalX;
    arrivalX = null;
    return x;
  },
  onCultivated,
  requestRemove,
  /**
   * G231: the talk to row homes-feature adds to the street rock while the
   * rock has Build a Tower to give (magic_rock.js talk_to 360-386, sort_on 61),
   * with the rock's subtitle; null otherwise (#1057: not while the quest runs,
   * so a click on the rock opens its menu).
   */
  rockTalk(engine) {
    if (!rockHasTalk(engine)) return null;
    return { tooltip: 'Talk to the Magic Rock!', subtitle: 'Has an idea for you' };
  },
  /** The street rock's hover line: the running Tower quest's name, the offer's, or null. */
  rockSubtitle(engine) {
    if (questActive(engine)) return 'Build a Tower';
    return rockHasTalk(engine) ? 'Has an idea for you' : null;
  },
  talkToRock: (engine) => talkToRock(engine),
  projectStarted,
  cancelProject: (engine) => cancelProject(engine),
  /** Ours (Austin 2026-12-05): the owner's Cancel on a floor under construction (a confirm first). */
  confirmCancel: (engine) => confirmCancel(engine),
  /** A floor the site turned out to keep no shared copy of: cancelled in the save (home-street-mp-feature). */
  cancelSolo: (engine) => cancelSolo(engine),
  /** The realtime server cancelled the shared floor (home_tower_cancelled): true when it went. */
  cancelShared: (engine, floor) => cancelShared(engine, floor),
  /** G795: the shared floor is finished (features/home-street-mp-feature.js): true when the Tower grew. */
  finishShared: (engine, floor) => finishShared(engine, floor),
  /** butler_hints.js:393: how many times you have gone into your Tower. */
  visits: () => tower.visits || 0,
  expandCosts: () => expandCosts(tower),
  beginExpansion: (engine) => beginExpansion(engine),
  label: () => towerLabel(tower),
  config: TOWER_CONFIG,
};

/* ------------------------------------------------------------------ */
/* Tower secrets (Jethimadh Tower Base)                                 */
/* ------------------------------------------------------------------ */

function tickSecrets(engine) {
  if (!spots.length) return;
  const p = engine.player;
  if (!p) return;
  for (const box of spots) {
    if (tower.secrets.includes(box.id) || !inTowerSpot(box, p.x, p.y)) continue;
    tower.secrets.push(box.id);
    engine.achievement(`${TOWER_SECRETS_GROUP}:${box.id}`, 1);
    const count = tower.secrets.length;
    const bonus = TOWER_SECRET_CURRANTS[box.id] || 0;
    if (bonus && count !== 11) {
      engine.pc.currants = (engine.pc.currants || 0) + bonus;
      noteCurrants(engine.pc, bonus, 'find', { l: 'Tower secret' });
      engine.updateHud();
    }
    const text = towerSecretText(count);
    // G294: location.js handleTowerSecrets 4160-4175 sends a vp_overlay (click to advance, no shade), not a prompt.
    if (text) engine.vog?.({ lines: [text], fadeAlpha: 0 });
    engine.playSound?.('ACHIEVEMENT_UNLOCKED', { volume: 0.4 });
    engine.save();
    publish(engine, true);
  }
}

/* ------------------------------------------------------------------ */
/* QA demo and autoplay                                                 */
/* ------------------------------------------------------------------ */

const PROJECT_KIT = {
  grade_aa_earth_block: 20, general_building_permit: 1, snail: 200, girder: 4, wall_segment: 16, shovel: 1, construction_tool: 1,
};

function grantFor(engine, jobId) {
  for (const r of TOWER_JOBS[jobId].requirements) {
    if (r.type === 'item') engine.inv[r.classId] = Math.max(engine.inv[r.classId] || 0, r.num);
    else engine.inv[r.classIds[0]] = Math.max(engine.inv[r.classIds[0]] || 0, 1);
  }
  topUpMetabolic(engine.pc, 'energy', 900, { overTank: true });
  engine.refreshPack();
}

function ensureLevel(engine, level) {
  if ((engine.pc.level || 1) >= level) return;
  engine.pc.xp = Math.max(engine.pc.xp || 0, XP_FOR_LEVEL[level - 1] || 0);
  engine.pc.level = level;
  engine.updateHud();
}

function demoStreet(engine) {
  if (!demo || demo.street) return;
  demo.street = true;
  const kind = demo.kind;
  if (kind === 'quest') {
    ensureLevel(engine, 19);
    engine.pc.imagination = Math.max(engine.pc.imagination || 0, 25_000);
    const def = questDef();
    // Until build-quests.mjs flips it solo (lead integration), QA lifts the gate in memory.
    if (def && !def.solo) def.solo = true;
    for (const [cls, n] of Object.entries(PROJECT_KIT)) engine.inv[cls] = Math.max(engine.inv[cls] || 0, n);
    topUpMetabolic(engine.pc, 'energy', 900, { overTank: true });
    engine.refreshPack();
    engine.updateHud();
    setTimeout(() => engine.refreshHomeScene?.().then(() => startAutoplay(engine)), 0);
    return;
  }
  if (!bridge) return;
  ensureLevel(engine, 19);
  const built = kind !== 'proto';
  if (!bridge.towerItem()) bridge.seedTower(built);
  if (built) {
    tower.built = true;
    tower.builtAt = Date.now();
    const floors = Number(engine.param('towerfloors'));
    tower.floors = Number.isFinite(floors) ? Math.max(2, Math.min(9, floors)) : tower.floors;
    if (TOWER_STYLES[engine.param('towerstyle')]) setTowerStyle(tower, engine.param('towerstyle'));
    if (engine.param('towerconfig')) {
      const qa = parseConfigString(engine.param('towerconfig'));
      // facing_right rides along in the QA string, as it did beside user_config.
      const facing = parseTowerFacing(qa.facing_right ?? qa.facing);
      if (facing != null) setTowerFacing(tower, facing);
      setTowerConfig(tower, { ...tower.config, ...qa });
    }
    const facing = parseTowerFacing(engine.param('towerfacing'));
    if (facing != null) setTowerFacing(tower, facing);
    if (engine.param('towername')) tower.name = cleanTowerName(engine.param('towername'));
    tower.project = {};
  } else {
    for (const [cls, n] of Object.entries(PROJECT_KIT)) engine.inv[cls] = Math.max(engine.inv[cls] || 0, n);
    topUpMetabolic(engine.pc, 'energy', 900, { overTank: true });
  }
  if (kind === 'expand') {
    if (tower.floors >= TOWER_CONFIG.MAX_FLOORS) tower.floors = TOWER_CONFIG.MAX_FLOORS - 1;
    tower.expanding = true;
    tower.expansion = {};
    grantFor(engine, floorJobFor(tower.floors));
  }
  engine.save();
  setTimeout(() => {
    const go = kind === 'inside' || kind === 'expand'
      ? goToFloor(engine, kind === 'expand' ? tower.floors : insideFloor(engine), kind === 'expand' || insideFloor(engine) ? 'elevator' : 'door')
      : engine.refreshHomeScene?.();
    Promise.resolve(go).then(() => {
      // QA &towerlook=<dy>: look up the street the way Camera Mode does (engine.setCameraLook).
      const look = Number(engine.param('towerlook'));
      if (kind !== 'inside' && kind !== 'expand' && Number.isFinite(look)) engine.setCameraLook?.(0, look);
      // QA &towerpanel=customize: open the Customize panel (the Tower's customize verb).
      if (built && engine.param('towerpanel') === 'customize') openPanel(engine, 'customize');
      // QA &towerpanel=project: the project window (the plans' or the Workbench's verb).
      if (engine.param('towerpanel') === 'project' && activeProject(tower)) openPanel(engine, 'project');
      startAutoplay(engine);
    });
  }, 0);
}

/** QA &towerfloor=<n> with towerdemo=inside: the built floor to stand on (0 the ground floor). */
function insideFloor(engine) {
  const n = Math.floor(Number(engine.param('towerfloor')));
  return Number.isFinite(n) ? Math.max(0, Math.min(tower.floors - 1, n)) : 0;
}

function startAutoplay(engine) {
  if (!demo || demo.autoplayStarted || engine.param('towerautoplay') !== '1') return;
  demo.autoplayStarted = true;
  autoplay = { at: Date.now() + 1200, step: 0 };
}

function autoplayStep(engine, now) {
  if (!autoplay || now < autoplay.at || engine.questDialogueOpen()) return;
  autoplay.at = now + 700;
  const kind = demo.kind;
  const project = activeProject(tower);
  const say = (s) => engine.setData('towerAutoplay', s);
  if (kind === 'quest' && !questActive(engine) && !engine.questState?.completed?.includes(BUILD_A_TOWER.id)) {
    if (!rockOffers(engine).length) return say('waiting-offer');
    acceptTowerQuest(engine);
    return say('accepted');
  }
  if ((kind === 'quest') && !bridge.towerItem()) {
    const res = bridge.cultivateTower(engine);
    say(res?.ok ? 'cultivated' : `cultivate-failed:${res?.reason || ''}`);
    if (res?.ok) for (const [cls, n] of Object.entries(PROJECT_KIT)) engine.inv[cls] = Math.max(engine.inv[cls] || 0, n);
    topUpMetabolic(engine.pc, 'energy', 900, { overTank: true });
    return;
  }
  if (work) return;
  if (project && bridge.towerItem()) {
    const rows = projectRequirements(project.jobId, project.got).filter((r) => r.open);
    const item = rows.find((r) => r.type === 'item');
    if (item) {
      contribute(engine, item.classId, item.need - item.got);
      return say(`give:${item.classId}`);
    }
    const job = rows.find((r) => r.type === 'work');
    if (job) {
      topUpMetabolic(engine.pc, 'energy', 900, { overTank: true });
      startWork(engine, job.id);
      return say(`work:${job.id}`);
    }
    return;
  }
  if (kind === 'quest' && engine.questState?.completed?.includes(BUILD_A_TOWER.id)) {
    autoplay = null;
    return say('done');
  }
  if (kind !== 'quest') {
    autoplay = null;
    say('done');
  }
}

/* ------------------------------------------------------------------ */
/* Feature                                                              */
/* ------------------------------------------------------------------ */

export const homeTowerFeature = {
  id: HOME_TOWER_FEATURE_ID,

  init(engine) {
    engineRef = engine;
    holdElevatorKeys();
    ensureItem(TOWER_PROTO, { label: 'Tower', desc: 'Plans for a Tower on your home street.', stackMax: 1, donatable: false });
    ensureItem(TOWER_EXPANDER, { label: 'Workbench', desc: 'Where a new Tower floor gets built.', stackMax: 1, donatable: false });
    const kind = String(engine.param('towerdemo') || '');
    if (kind) demo = { kind };
    const qaVisits = qaTowerVisits(engine);
    if (qaVisits != null) tower.visits = qaVisits;
    publish(engine, true);
  },

  save() {
    return tower;
  },

  /** #865 (game.js homePlaceHere): true on a floor of your Tower. */
  towerFloorHere() {
    return currentFloor() != null;
  },

  /** Current Tower floor index (0-based) when standing inside your Tower, or null. */
  towerFloorIndex() {
    return currentFloor();
  },

  /** Restore a specific Tower floor index before entering RH_HOME_INT (e.g. resurrecting from Naraka). */
  towerRestoreFloor(floor) {
    return towerApi.restoreFloor(floor);
  },

  restore(slice, engine) {
    tower = normalizeTowerState(slice || {});
    // butler_hint_counters visited_my_tower, saved with the Tower (QA: &towervisits=N).
    tower.visits = qaTowerVisits(engine) ?? Math.max(0, Math.floor(Number(slice?.visits) || 0));
  },

  onStreetEnter(street, engine) {
    // Ordinary streets: no tower floor, and maybe a secret spot or two.
    tower.floor = null;
    spots = towerSpotsFor(engine.street);
    if (demo?.kind === 'secrets' && !demo.placed && spots.length && engine.player) {
      demo.placed = true;
      const box = spots.find((b) => b.id === 'TowerSpot_02') || spots[0];
      engine.player.x = box.x + 160;
      engine.player.y = box.y - 4;
      engine.snapCamera?.();
      if (engine.param('towerautoplay') === '1') {
        setTimeout(() => {
          if (!engine.player) return;
          engine.player.x = box.x;
        }, 1500);
      }
    }
    engine.setData('towerSpots', spots.map((b) => `${b.id}:${b.source}`).join(','));
    publish(engine, true);
  },

  /**
   * game.js refreshPackPanels: the pack, currants, energy or a tool's wear changed, so the open
   * project's "you have", Add and Work follow it (as the street project panel does). Eating at low
   * energy left Work off until the panel was opened again (Austin 2026-12-01, the Make window's twin).
   * Never under a count being typed.
   */
  packChanged(engine) {
    if (!panel || panel.hidden || panelMode !== 'project') return;
    const a = typeof document !== 'undefined' ? document.activeElement : null;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && panel.contains(a)) return;
    renderPanel(engine);
  },

  onStreetClear(engine) {
    if (work) stopWork(engine, LEFT_TEXT);
    closePanel();
    streetView = null;
    floorView = null;
    spots = [];
  },

  onTick(dtMs, now, engine) {
    keepOnPlanks(engine);
    tickWork(engine, now);
    syncWorkCard(HOME_TOWER_FEATURE_ID, workCardData(engine));
    tickSecrets(engine);
    autoplayStep(engine, now);
    publish(engine);
  },

  verbsFor(target, engine) {
    switch (target.classId) {
      case TOWER_PROTO: {
        const started = projectPercent(TOWER_JOB, tower.project) > 0;
        return [
          { id: 'build_tower', label: started ? 'view project' : 'build tower', enabled: true, tooltip: 'Start a project to build a tower here', durationMs: 0 },
          // proto.js remove conditions: a started project needs Wine of the Dead first.
          { id: 'remove', label: 'remove', enabled: !started, reason: started ? WOTD_TEXT.pourFirst : '', tooltip: 'Remove from the location', durationMs: 0 },
        ];
      }
      case TOWER_CHASSIS:
        return [
          { id: 'enter', label: 'enter', enabled: true, tooltip: `Go inside ${towerLabel(tower)}`, durationMs: 0 },
          // furniture_base verbs.flip (sort_on 51, before customize's 54).
          { id: 'flip', label: 'flip', enabled: true, tooltip: 'Turn it around', durationMs: 0 },
          { id: 'customize', label: 'customize', enabled: true, tooltip: 'Change it', durationMs: 0 },
        ];
      case 'tower_elevator':
        return [{ id: 'ride', label: 'ride', enabled: true, tooltip: 'Go to another floor', durationMs: 0 }];
      case 'tower_exit':
        return [{ id: 'leave', label: 'leave tower', enabled: true, tooltip: 'Back to your home street', durationMs: 0 }];
      case 'tower_roof_hatch':
        return [{ id: 'roof', label: ROOF_HATCH_TEXT.verb, enabled: true, tooltip: ROOF_HATCH_TEXT.tower, durationMs: 0, primary: true }];
      case TOWER_EXPANDER:
        return [
          { id: 'construct', label: 'construct', enabled: Boolean(activeProject(tower)), tooltip: 'Construct a new floor', durationMs: 0 },
          // Ours (Austin 2026-12-05): the owner may give a started floor up; this Workbench is only ever their own.
          ...(tower.built && tower.expanding ? [{ id: 'cancel_floor', label: CANCEL_TEXT.verb, enabled: true, tooltip: CANCEL_TEXT.tip, durationMs: 0 }] : []),
        ];
      default:
        return [];
    }
  },

  runVerb(target, verbId, engine) {
    switch (target.classId) {
      case TOWER_PROTO:
        if (verbId === 'remove') {
          bridge?.removeTower?.(engine);
          return true;
        }
        openPanel(engine, 'project');
        return true;
      case TOWER_CHASSIS:
        if (verbId === 'customize') openPanel(engine, 'customize');
        else if (verbId === 'flip') {
          flipTower(tower);
          applyCustomize(engine);
        } else if (standsOnTowerRoof(engine)) goToFloor(engine, towerRoofEntryFloor(tower), 'roof');
        else goToFloor(engine, 0, 'door');
        return true;
      case 'tower_elevator':
        openPanel(engine, 'elevator', { near: target.sprite });
        return true;
      case 'tower_exit':
        leaveTower(engine);
        return true;
      case 'tower_roof_hatch':
        climbOutOfTower(engine);
        return true;
      case TOWER_EXPANDER:
        if (verbId === 'cancel_floor') return confirmCancel(engine), true;
        // G795 (multiplayer): the floor is a project everyone in the Tower shares (features/home-street-mp-feature.js
        // towerFloorOwn opens it, or says it is on its way); solo, and a site that keeps no shared floor, run it here.
        if (engine.mode === 'multiplayer' && tower.expanding && engine.query?.('towerFloorOwn', engine)) return true;
        openPanel(engine, 'project');
        return true;
      default:
        return false;
    }
  },

  /** QA / tests. */
  _state() {
    return { tower, work, panelMode, spots, demo, streetView: Boolean(streetView), floorView };
  },
};
