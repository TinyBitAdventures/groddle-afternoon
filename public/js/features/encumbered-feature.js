/**
 * Encumbered (I780, Austin 2026-12-24, ours; a Testers' Lab opt-in). The rules and words are js/encumbered.js.
 *
 *  - physics: half walk and jump while the magic rock holds something you could put down here; the Buffs row and
 *    window show it (buffStripRows, buffPanelRows: a row drawn from here, never one in the save).
 *  - query('packRockMenu', chip, event, engine): a press on the rock in the pack row (game.js packRockChip): true
 *    when its menu took it; null while this is off, so the rock says what it holds as before.
 *  - query('encumberedFlag', on, engine): the Lab's switch.
 *
 * It rests where you could not act on it or where moving is the game: quest rooms and every other instance, races
 * and Crowns, Hell and the dead, Paradise, a community map, the climbing lab, and while following someone.
 *
 * Every drop is the pack's own Drop (engine.dropFromRock, game.js dropPackItem), so online the server weighs each
 * one; they go down a few at a time, and stop when you leave or one is refused.
 *
 * QA (solo): ?encumbered=1 turns it on. Canvas data encumbered (on / off / resting), rockMenu (open).
 */
import {
  ENCUMBERED_FEATURE_ID, ENCUMBERED_TEXT as T, dropPlan, encumberedChoice, encumberedEnabled, encumberedPhysics, rockRows,
  setEncumberedChoice, weighsDown,
} from '../encumbered.js?v=3c3087d7';
import { CLIMB_LAB_TSID } from '../climb-lab.js?v=412b97ee';
import { isInHell, isPooped } from '../hell.js?v=28a3c81f';
import { ITEM_CATALOG, itemCount } from '../inventory.js?v=f2b875a0';
import { DROP_HIDDEN } from '../keepsakes.js?v=71c1b6d2';
import { ROCK_PLACE, stackMaxOf } from '../pack-slots.js?v=6fbee0de';
import { exposeQA } from '../qa-gate.js?v=49b01be4';
import { createContextMenu } from '../ui/context-menu.js?v=839bad93';
import { hellFeature } from './hell-feature.js?v=2c9d4c42';
import { inGameLocation } from './item-verbs-feature.js?v=889bb9b5';
import { ownGroundRows } from '../ground-stacks.js?v=22792362';

const LOOK_MS = 250;
const TAKE_HOLD_MS = 60000;
/** The press that closed the menu on its way to the rock does not open it again. */
const SAME_PRESS_MS = 600;

const ROW = Object.freeze({
  classTsid: 'encumbered',
  appliedAt: 0,
  expiresAt: null,
  activated: true,
  iconUrl: 'assets/sprites/icons/magic_rock.webp',
  until: T.until,
  def: Object.freeze({ classTsid: 'encumbered', name: T.name, desc: T.desc, isDebuff: true }),
});

let lookAt = 0;
let slowed = false;
let told = false;
let run = null;
let menu = null;

/** Moving is the game here, or nothing could be done about it. */
function restsHere(engine) {
  const tsid = engine.streetTsid;
  return Boolean(engine.transientInstance?.())
    || inGameLocation(tsid)
    || tsid === CLIMB_LAB_TSID
    || engine.query?.('isDead', engine) === true
    || isInHell(tsid, engine.street?.hubId)
    || engine.query?.('communityMapStreet', tsid, engine) === true
    || engine.query?.('followActive', engine) === true;
}

/** Why a class can't be put down from the rock, or '': the pack's Drop rules (game.js packDropBlockReason and the row it hides). */
function dropBlock(engine, cls) {
  const why = engine.packDropBlocked?.(cls) || '';
  if (why) return why;
  if (DROP_HIDDEN.has(cls)) return T.hidden;
  return engine.query?.('packOwnDrop', cls, engine) ? T.ownWay : '';
}

function rowsNow(engine) {
  return rockRows(engine.query?.('packLayout', engine), {
    held: engine.query?.('packHeld', engine),
    marks: engine.query?.('packTakes', engine) || [],
    block: (cls) => dropBlock(engine, cls),
  });
}

function look(engine) {
  const live = encumberedEnabled(engine) && engine.started;
  const heavy = live && weighsDown(rowsNow(engine));
  const next = heavy && !restsHere(engine);
  engine.setData?.('encumbered', next ? 'on' : heavy ? 'resting' : 'off');
  if (next && !told) {
    told = true;
    engine.toast?.(T.start, 6000);
    engine.pushActivity?.(T.start);
  } else if (told && !heavy) {
    told = false;
    if (live) engine.toast?.(T.end, 3400);
  }
  if (next === slowed) return;
  slowed = next;
  engine.updateHud?.();
}

/* ------------------------------------------------------------------ */
/* Dropping                                                            */
/* ------------------------------------------------------------------ */

const heldOf = (engine, cls) => Number(engine.query?.('packHeld', engine)?.[cls]) || 0;
const hasNow = (engine, cls) => (Number(engine.inv?.[cls]) || 0) - heldOf(engine, cls);

/** The next few stacks of what was asked for; the run ends when nothing is left of it, or one would not go. */
function dropNext(engine) {
  if (!run) return;
  if (run.street !== engine.streetTsid || !encumberedEnabled(engine)) { run = null; return; }
  // Online the last few are still with the server.
  if (engine.query?.('packHeld', engine)) return;
  const rows = rowsNow(engine);
  // What was asked for: anything else that arrived meanwhile is not this drop's.
  const total = rows.reduce((n, r) => n + (run.want[r.cls] > 0 ? r.n : 0), 0);
  const plan = total < run.total ? dropPlan(rows, run.want, (cls) => stackMaxOf(cls, ITEM_CATALOG)) : [];
  if (!plan.length) { run = null; return; }
  run.total = total;
  for (const d of plan) {
    const before = hasNow(engine, d.cls);
    // It comes off the rock, not off a stack of the same thing in a slot (features/bags-feature.js packTakes).
    engine.query?.('packTakeFrom', d.cls, d.n, engine, { place: { cls: d.cls, container: ROCK_PLACE, index: 0 }, wait: TAKE_HOLD_MS });
    if (d.bag) engine.query?.('packBagLeaves', d.bag, engine, { drop: true });
    engine.dropFromRock?.(d.cls, d.n, d.bag ? { bag: d.bag } : {});
    const went = before - hasNow(engine, d.cls);
    if (went < 1) {
      if (d.bag) engine.query?.('packBagStays', d.bag, engine);
      run = null;
      break;
    }
    run.want[d.cls] -= went;
  }
  lookAt = 0;
}

function startDrop(engine, id, rows) {
  const want = Object.fromEntries(rows.filter((r) => r.free > 0 && (id === 'all' || r.cls === id)).map((r) => [r.cls, r.free]));
  run = { want, street: engine.streetTsid, total: Infinity };
  dropNext(engine);
}

/* ------------------------------------------------------------------ */
/* The rock's menu                                                     */
/* ------------------------------------------------------------------ */

const sentence = (...parts) => parts.filter(Boolean).join(' ');

function menuRows(engine, rows) {
  const free = rows.filter((r) => r.free > 0);
  const shared = (cls) => (engine.query?.('sharedDropPrompt', cls, engine) ? T.shared : '');
  return [
    {
      id: 'all', label: T.dropAll, disabled: !free.length, reason: free.length ? '' : T.dropNoneTip,
      tip: sentence(rows.some((r) => r.free < r.n) ? T.dropSomeTip : T.dropAllTip, free.some((r) => shared(r.cls)) && T.shared),
    },
    ...rows.map((r) => (r.free > 0
      ? { id: r.cls, label: T.dropKind(itemCount(r.cls, r.free)), tip: sentence(T.dropKindTip, shared(r.cls)) }
      : { id: r.cls, label: T.keep(itemCount(r.cls, r.n)), disabled: true, reason: r.why })),
  ];
}

/** Over the rock, scrolling when it holds more kinds than fit. */
function place(chip) {
  const el = menu.element();
  const host = el.parentElement.getBoundingClientRect();
  const at = chip.getBoundingClientRect();
  const bar = document.querySelector('header.top-bar')?.getBoundingClientRect();
  const top = Math.max(0, (bar?.bottom || 0) - host.top) + 8;
  const floor = at.top - host.top - 8;
  el.style.boxSizing = 'border-box';
  el.style.maxHeight = `${Math.max(120, Math.round(floor - top))}px`;
  el.style.overflowY = 'auto';
  el.style.left = `${Math.round(Math.max(8, Math.min(at.left - host.left + at.width / 2 - el.offsetWidth / 2, host.width - el.offsetWidth - 8)))}px`;
  el.style.top = `${Math.round(Math.max(top, floor - el.offsetHeight))}px`;
}

function openMenu(engine, chip, keys) {
  const rows = rowsNow(engine);
  if (!rows.length) return;
  menu ||= createContextMenu({
    doc: document, host: document.getElementById('game-root'), id: 'rock-menu', setData: (k, v) => engine.setData?.(k, v),
  });
  engine.closePackMenus?.();
  const open = menu.open({
    title: T.title,
    rows: menuRows(engine, rows),
    anchor: chip,
    keys,
    opener: chip,
    findOpener: () => document.querySelector('#pack-bar .pack-rock'),
    owner: 'rock:menu',
    data: { rockMenu: 'open' },
    onPick: (id) => startDrop(engine, id, rows),
  });
  if (open) place(chip);
}

export const encumberedFeature = {
  id: ENCUMBERED_FEATURE_ID,

  init(engine) {
    if (typeof globalThis === 'undefined') return;
    exposeQA('groddleEncumbered', {
      rows: () => rowsNow(engine),
      moves: () => ({ speed: engine.movementBuff().speed, jump: engine.movementBuff().jump, vx: engine.player?.vx || 0 }),
      /** What lies on the ground here, per class. */
      lying: () => {
        const out = {};
        for (const r of ownGroundRows(engine, engine.dropTsid || engine.streetTsid)) out[r.classTsid] = (out[r.classTsid] || 0) + r.count;
        return out;
      },
    });
  },

  onTick(_dt, now, engine) {
    if (run) dropNext(engine);
    if (now < lookAt) return;
    lookAt = now + LOOK_MS;
    if (!slowed && !told && !encumberedEnabled(engine)) return;
    look(engine);
    if (menu?.isOpen() && !encumberedEnabled(engine)) menu.close();
  },

  physics() {
    return slowed ? encumberedPhysics(true, Boolean(isPooped(hellFeature._state(), Date.now()))) : null;
  },

  buffStripRows() {
    return slowed ? [ROW] : null;
  },

  buffPanelRows() {
    return slowed ? [ROW] : null;
  },

  packRockMenu(chip, event, engine) {
    if (!encumberedEnabled(engine)) return null;
    const closed = menu ? menu.closedByPressAt() : -1;
    if (closed >= 0 && event && event.detail > 0 && event.timeStamp - closed < SAME_PRESS_MS) return true;
    openMenu(engine, chip, event?.detail === 0);
    return true;
  },

  encumberedFlag(next, engine) {
    setEncumberedChoice(next);
    lookAt = 0;
    look(engine);
    engine.save?.();
    return encumberedChoice().on;
  },

  save() {
    return encumberedChoice().on ? { on: true } : undefined;
  },

  restore(saved) {
    setEncumberedChoice(saved?.on === true);
    slowed = false;
    told = false;
    run = null;
  },

  /** Tests. */
  _rows: rowsNow,
  _drop: startDrop,
};
