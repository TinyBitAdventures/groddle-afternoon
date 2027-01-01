/**
 * Happy New Ur's party table in the world (I1381; the rules and what Glitch did: js/new-ur-table.js).
 *
 *  - Tiny Speck's deco_table_wooden_ghtest three times, end to end, as Pot Luck Day's Harvest Table is
 *    (pot-luck-feast-feature.js), on Unnu Slight's flat stretch while the season is on.
 *  - Lay a dish: a picker of the pack's dishes and drinks, or a stack dropped on the table (js/world-drop.js lay_feast).
 *  - Help yourself: a list of what is on it, each with its own Eat or Drink. A bite is the item's own (engine.eatGate,
 *    then engine.eatFromStock, as a pile of Thanksgiving's feast: feast-day-feature.js), never in the pack.
 *  - Online the table is the server's (new_ur_table.go): only its word sets the table out, so with a server from
 *    before the table there is none. Solo it is the save's.
 *
 * QA: ?seasondate=2026-12-31&streetdemo=GIFUNGIBHQ1243A&partytabledemo=1 lays a dozen dishes and stocks the pack.
 * window.groddlePartyTable (qa-gate): state(), lay(cls), eat(cls), open(). Canvas: partyTable (on|off), partyTableRows,
 * partyTableAte, partyTableLast.
 */

import { itemName } from '../item-names.js?v=02574403';
import { addItem, countItem, itemIcon, removeItem, ITEM_CATALOG } from '../inventory.js?v=f2b875a0';
import { keptWhy } from '../kept-items.js?v=7c85f85a';
import { getGameDayKey } from '../game-day.js?v=fbd5cf0d';
import { RECIPE_CATALOG } from '../making.js?v=22d3c370';
import { activeSeasons, parseSeasonDate, seasonYearKey, urDate } from '../seasons.js?v=69e99682';
import { forceMetabolic, energyMax, shiftMetabolic } from '../metabolics.js?v=48f784bf';
import { landingY, nearestSurfaceY } from '../walk-surface.js?v=b3938bb1';
import { isLoaded, onLoaded, textureFromUrl } from '../textures.js?v=fd83a729';
import { WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';
import { exposeQA } from '../qa-gate.js?v=49b01be4';
import { openListDialog } from '../ui/storage-windows.js?v=f52ae7a4';
import { DISH_BOX, TABLE_AT as BOARD, TABLE_DECO, TABLE_RULES, dishSpots, shownRows } from '../pot-luck-feast.js?v=971888be';
import {
  PARTY_TABLE_AT,
  PARTY_TABLE_CLASS,
  PARTY_TABLE_LINES as LINES,
  PARTY_TABLE_RULES,
  PARTY_TABLE_SEASON,
  PARTY_TABLE_STREET,
  biteDish,
  cleanRow,
  createPartyTable,
  eatenOn,
  kindsOn,
  layDish,
  partyClasses,
  setBites,
} from '../new-ur-table.js?v=16940fde';

export const NEW_UR_TABLE_ID = 'new-ur-table';
/** The server has this long to answer before another lay or bite may be asked for. */
const ANSWER_MS = 8000;
/** Asked for the table this often until the server answers, and no more than this many times a visit (one from before it never does). */
const SYNC_MS = 5000;
const SYNC_TRIES = 3;

let solo = createPartyTable();
let online = null; // the server's last word at Unnu Slight: { on, rows, total, ate }
let client = null;
let offs = [];
let pending = null; // { act, at }
let syncAt = 0;
let syncs = 0;
let onlineDay = ''; // the day on Ur's clock `online.ate` is for
let season = false;
let seasonAt = 0;
let view = null; // { target, root, icons, label, half, w, h }
let list = null;
let last = '';
let demoDone = false;
let engineRef = null;
let classes = null;
let classesOf = null;

const label = (cls) => itemName(cls);
const multiplayer = (engine) => engine?.mode === 'multiplayer';
const onStreet = (engine) => String(engine?.streetTsid || '') === PARTY_TABLE_STREET;
const calendar = (engine) => parseSeasonDate(engine?.param?.('seasondate')) ?? Date.now();
const urDay = (engine) => {
  const d = urDate(calendar(engine));
  return `${d.y}-${d.m}-${d.d}`;
};

/** The table as it is drawn: the server's online, the save's solo. */
const table = (engine) => (multiplayer(engine) ? online || { on: false, rows: [], total: 0, ate: 0 } : { on: season, rows: solo.rows, total: solo.total, ate: eatenOn(solo, urDay(engine)) });
const bitesToday = (engine) => Math.max(0, PARTY_TABLE_RULES.cap - table(engine).ate);

function publish(engine) {
  if (!engine?.setData) return;
  const t = table(engine);
  engine.setData('partyTable', view ? 'on' : 'off');
  engine.setData('partyTableRows', t.rows.map((r) => `${r.c}:${r.b}`).join(',') || 'none');
  engine.setData('partyTableAte', String(t.ate));
  engine.setData('partyTableLast', last || 'none');
}

function say(engine, msg, ok = true, effects = null) {
  last = String(msg || '').trim();
  if (effects && Object.keys(effects).length) engine.pushActivity?.({ base: last.replace(/\.$/, ''), effects });
  else engine.pushActivity?.(last);
  engine.toast?.(last, ok ? 3200 : 2600);
  if (!ok) engine.playSound?.('CLICK_FAILURE', { volume: 0.4 });
  publish(engine);
  return ok;
}

/** Solo's calendar: the table is set out for the season and packed away after it. */
function settle(engine, force = false) {
  const now = Date.now();
  if (!force && now - seasonAt < 2000) return;
  seasonAt = now;
  const was = season;
  const t = calendar(engine);
  season = activeSeasons(t, { override: engine.param?.('season') || '' }).ids.includes(PARTY_TABLE_SEASON);
  if (multiplayer(engine)) return;
  const key = season ? seasonYearKey(PARTY_TABLE_SEASON, t) : '';
  if (solo.key !== key) solo = createPartyTable(solo, key);
  if (was !== season) {
    if (was && view) say(engine, LINES.packed);
    redraw(engine);
  }
}

/* --------------------------------------------------------------- online */

function liveClient(engine) {
  return multiplayer(engine) ? engine.query?.('realtimeClient') || null : null;
}

function shared(engine) {
  const c = liveClient(engine);
  return c && c.state === 'online' && onStreet(engine) ? c : null;
}

function watch(engine) {
  const c = liveClient(engine);
  if (c === client) return;
  for (const off of offs) off?.();
  offs = [];
  client = c;
  online = null;
  if (!c?.on) return;
  const hear = (type, fn) => offs.push(c.on(`msg:${type}`, (msg) => {
    fn(msg || {});
    redraw(engine);
  }));
  hear('urtable_state', (msg) => {
    if (!onStreet(engine)) return;
    const was = online?.on;
    online = { on: msg.on === true, rows: (Array.isArray(msg.rows) ? msg.rows : []).map(cleanRow).filter(Boolean), total: Number(msg.total) || 0, ate: Number(msg.ate) || 0 };
    onlineDay = urDay(engine);
    if (was && !online.on) say(engine, LINES.packed);
  });
  hear('urtable_laid', (msg) => {
    const row = cleanRow(msg.row);
    if (!row) return;
    if (msg.mine) {
      pending = null;
      const use = msg.use && typeof msg.use === 'object' ? msg.use : null;
      // The ledger took the dish: it leaves the pack once (the trade slice's applied list holds the op).
      if (!use || engine.query?.('ledgerReceipt', String(use.op || ''), engine) !== false) removeItem(engine.inv, row.c, 1);
      laid(engine, row.c, msg.first === true);
    } else {
      engine.pushActivity?.(LINES.laidOther(row.name || 'Someone', label(row.c)));
    }
    if (!online || online.rows.some((r) => r.n === row.n)) return;
    online.rows.push(row);
    online.total = Number(msg.total) || online.total + 1;
  });
  hear('urtable_bite', (msg) => {
    if (online) setBites(online.rows, Number(msg.n), Number(msg.b) || 0);
  });
  hear('urtable_ate', (msg) => {
    pending = null;
    if (online) {
      setBites(online.rows, Number(msg.n), Number(msg.b) || 0);
      online.ate = Number(msg.ate) || online.ate + 1;
    }
    // The server gave the bite: the item's own eat, from a stock that never was in the pack.
    if (msg.c) engine.eatFromStock?.(String(msg.c));
    last = `ate:${msg.c || ''}`;
  });
  hear('urtable_no', (msg) => {
    pending = null;
    say(engine, String(msg.message || LINES.gone), false);
  });
}

/** Ask the server for one lay or bite; false (and said) when it cannot be asked now. */
function ask(engine, act, cls) {
  const live = shared(engine);
  if (!live) return say(engine, LINES.offline, false);
  if (pending && Date.now() - pending.at < ANSWER_MS) return say(engine, LINES.slow, false);
  if (!live.send(`urtable_${act}`, { c: cls })) return say(engine, LINES.offline, false);
  pending = { act, at: Date.now() };
  return true;
}

/* ---------------------------------------------------------------- lay */

/** What the pack holds for the table: a dish or a drink with a verb to eat or drink it by. */
function takes(engine, cls) {
  if (!classes || classesOf !== RECIPE_CATALOG) {
    classesOf = RECIPE_CATALOG;
    classes = partyClasses(RECIPE_CATALOG);
  }
  return classes.has(cls) && Boolean(!engine.stockVerb || engine.stockVerb(cls)) && !keptWhy(cls);
}

function choices(engine) {
  return Object.entries(engine.inv || {})
    .filter(([cls, n]) => Number(n) > 0 && takes(engine, cls))
    .map(([cls, n]) => ({ classTsid: cls, label: label(cls), have: Number(n) }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

function lay(engine, cls) {
  const c = String(cls || '');
  if (!table(engine).on) return say(engine, LINES.noSeason, false);
  if (!takes(engine, c)) return say(engine, keptWhy(c) || LINES.notDish, false);
  if (countItem(engine.inv, c) < 1) return say(engine, LINES.noItem(label(c)), false);
  if (multiplayer(engine)) return ask(engine, 'lay', c);
  const res = layDish(solo, c, getGameDayKey());
  if (!res.ok) return say(engine, res.msg, false);
  removeItem(engine.inv, c, 1);
  laid(engine, c, res.first);
  redraw(engine);
  return true;
}

/** A dish of this player's is on the table: the day's first pleases Pot, as on the Harvest Table. */
function laid(engine, cls, first) {
  engine.playSound?.('ITEM_DROP', { volume: 0.5 });
  const effects = {};
  if (first) {
    const mood = engine.pc ? Math.round(shiftMetabolic(engine.pc, 'mood', TABLE_RULES.mood)) : 0;
    const rows = engine.pc?.addGiantFavor?.(TABLE_RULES.giant, TABLE_RULES.favor);
    const favor = Array.isArray(rows) ? rows.reduce((a, r) => a + (Number(r?.change) || 0), 0) : 0;
    if (mood) effects.mood = mood;
    if (favor) effects.favor = favor;
    engine.updateHud?.();
  }
  say(engine, `${LINES.laid(label(cls))}${first ? ` ${LINES.first}` : ''}`, true, effects);
  engine.refreshPack?.();
  engine.save?.();
}

/* --------------------------------------------------------------- eat */

function bite(engine, cls) {
  const c = String(cls || '');
  const t = table(engine);
  if (!t.on) return say(engine, LINES.noSeason, false);
  if (!t.rows.some((r) => r.c === c)) return say(engine, LINES.gone, false);
  if (!bitesToday(engine)) return say(engine, LINES.full, false);
  const gate = engine.eatGate?.(c) || { ok: true };
  if (!gate.ok) return say(engine, gate.msg, false);
  if (multiplayer(engine)) return ask(engine, 'eat', c);
  const res = biteDish(solo, c, urDay(engine));
  if (!res.ok) return say(engine, res.msg, false);
  engine.eatFromStock?.(c);
  last = `ate:${c}`;
  redraw(engine);
  engine.save?.();
  return true;
}

/** What Help yourself shows: each kind on the table, newest first, with its own Eat or Drink. */
function listView(engine) {
  const t = table(engine);
  const left = bitesToday(engine);
  return {
    sub: LINES.yours(left),
    rows: kindsOn(t.rows).map((k) => {
      const verb = engine.stockVerb?.(k.c);
      const by = k.names.length ? `, ${LINES.by(k.names)}` : '';
      return {
        key: k.c,
        icon: ITEM_CATALOG[k.c]?.icon || itemIcon(k.c),
        name: label(k.c),
        note: `${LINES.bitesLeft(k.bites)}${by}`,
        ...(verb ? { act: { label: verb.label || 'Eat', aria: `${verb.label || 'Eat'}: ${label(k.c)}`, disabled: !left, run: () => bite(engine, k.c) } } : {}),
      };
    }),
    last: t.rows.length ? '' : LINES.bare,
  };
}

function openList(engine) {
  if (typeof document === 'undefined') return;
  if (!table(engine).rows.length) {
    say(engine, LINES.bare);
    return;
  }
  closeList();
  list = openListDialog({ title: LINES.listTitle, ...listView(engine), onClose: () => { list = null; } });
}

function closeList() {
  const l = list;
  list = null;
  l?.close?.();
}

/* ------------------------------------------------------------- the table */

function clearTable(engine) {
  closeList();
  if (!view) return;
  engine.unregister?.(view.target);
  view = null;
  publish(engine);
}

function spawnTable(engine) {
  const { PIXI, street } = engine;
  const x = PARTY_TABLE_AT.x - (street?.bounds?.l || 0);
  const refY = PARTY_TABLE_AT.y - (street?.bounds?.t || 0);
  const y = landingY(engine.platforms, x, refY - 60) ?? nearestSurfaceY(engine.platforms, x, refY) ?? engine.groundY;
  const root = new PIXI.Container();
  root.x = x;
  root.y = y + 3;
  root.zIndex = 2;
  const tex = textureFromUrl(`assets/decos/groddle/${TABLE_DECO}.webp`);
  const { w, h } = BOARD.piece;
  const step = w - BOARD.overlap;
  const half = ((BOARD.pieces - 1) * step) / 2;
  for (let k = 0; k < BOARD.pieces; k += 1) {
    const piece = new PIXI.Sprite(tex);
    piece.anchor?.set?.(0.5, 1);
    piece.width = w;
    piece.height = h;
    // The right-hand one mirrored, so the long table's grain runs out to both ends.
    if (k === BOARD.pieces - 1) piece.scale.x *= -1;
    piece.x = k * step - half;
    root.addChild(piece);
  }
  const icons = new PIXI.Container();
  root.addChild(icons);
  const count = new PIXI.Text({ text: '', style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 13, fontWeight: '700', fill: 0xfff3d6, stroke: { color: 0x4a2c14, width: 3 } } });
  count.anchor?.set?.(0.5, 0);
  count.x = half;
  count.y = -h + 17;
  root.addChild(count);
  root._worldHitW = half * 2 + w;
  root._worldHitH = h + 40;
  engine.entityLayer.addChild(root);
  const target = engine.register({ classId: PARTY_TABLE_CLASS, featureId: NEW_UR_TABLE_ID, label: LINES.title, subtitle: '', sprite: root, artHeight: h + 30 });
  view = { target, root, icons, label: count, w, h, half };
}

/** A dish's icon in its box, once it has loaded (pot-luck-feast-feature.js fitIcon). */
function fitIcon(s, tex) {
  const fit = () => {
    if (!s.destroyed && s.texture === tex) s.scale.set(Math.min(DISH_BOX / (tex.width || DISH_BOX), DISH_BOX / (tex.height || DISH_BOX), 1));
  };
  fit();
  if (!isLoaded(tex)) onLoaded(tex, fit);
}

/** The table and what stands on it, as the season and the last word say. */
function redraw(engine) {
  const t = table(engine);
  if (!t.on || !onStreet(engine) || !engine.street || !engine.PIXI || engine.inScene?.()) {
    clearTable(engine);
    publish(engine);
    return;
  }
  if (!view || view.root.destroyed) spawnTable(engine);
  const { PIXI } = engine;
  const rows = shownRows(t);
  const spots = dishSpots(rows.length);
  const kids = view.icons.children;
  while (kids.length > rows.length) view.icons.removeChildAt(kids.length - 1).destroy();
  rows.forEach((row, i) => {
    const tex = textureFromUrl(`assets/sprites/icons/${row.c}.webp`);
    let s = kids[i];
    if (!s) {
      s = new PIXI.Sprite(tex);
      s.anchor?.set?.(0.5, 1);
      view.icons.addChild(s);
    } else if (s.texture !== tex) s.texture = tex;
    fitIcon(s, tex);
    s.x = spots[i].x;
    s.y = spots[i].y;
  });
  view.label.text = t.rows.length ? String(t.rows.length) : '';
  view.target.subtitle = LINES.subtitle(t.rows, t.total);
  if (list && !list.closed) list.update(listView(engine));
  publish(engine);
}

/* ------------------------------------------------------------- feature */

const DEMO_TABLE = Object.freeze(['bubbly', 'common_crudites', 'slow_gin_fizz', 'waffles', 'pumpkin_pie', 'fruit_salad', 'cheezy_sammich', 'carrot_margarita', 'hungry_nachos', 'potcorn', 'bubble_tea', 'bubbly']);

function demo(engine) {
  if (demoDone || !engine.param?.('partytabledemo') || multiplayer(engine) || !season) return;
  demoDone = true;
  if (!solo.rows.length) for (const c of DEMO_TABLE) layDish(solo, c, 'demo');
  for (const c of ['waffles', 'bubbly', 'pumpkin_pie']) if (countItem(engine.inv, c) < 2) addItem(engine.inv, c, 2);
  // A full energy refuses every bite of food (include/food.js 126-128).
  if (engine.pc) forceMetabolic(engine.pc, 'energy', Math.round(energyMax(engine.pc) * 0.5));
  engine.refreshPack?.();
  engine.updateHud?.();
}

const mine = (target) => Boolean(view && target === view.target);

export const newUrTableFeature = {
  id: NEW_UR_TABLE_ID,

  init(engine) {
    engineRef = engine;
    exposeQA('groddlePartyTable', {
      state: () => ({ ...table(engine), view: Boolean(view), pending }),
      lay: (cls) => lay(engine, cls),
      eat: (cls) => bite(engine, cls),
      open: () => openList(engine),
      choices: () => choices(engine),
    });
  },

  onStreetEnter(street, engine) {
    watch(engine);
    settle(engine, true);
    demo(engine);
    redraw(engine);
  },

  onStreetClear(engine) {
    clearTable(engine);
    pending = null;
    online = null;
    syncAt = 0;
    syncs = 0;
  },

  onTick(dtMs, now, engine) {
    watch(engine);
    settle(engine);
    const live = shared(engine);
    if (!live) return;
    // A state sent before this page listened is asked for again.
    if (!online && syncs < SYNC_TRIES && now - syncAt > SYNC_MS) {
      syncAt = now;
      syncs += 1;
      live.send('urtable_sync', {});
    }
    // A new day on Ur's clock: the day's bites are the server's to say again.
    if (online && onlineDay !== urDay(engine)) {
      onlineDay = urDay(engine);
      live.send('urtable_sync', {});
    }
  },

  verbsFor(target, engine) {
    if (!mine(target)) return null;
    const has = choices(engine).length > 0;
    return [
      { id: 'help', label: LINES.help, sort: 40, enabled: table(engine).rows.length > 0, reason: LINES.bare, tooltip: LINES.helpTip, energy: 0, durationMs: 0 },
      { id: 'lay', label: LINES.lay, sort: 50, picker: 'lay', emptyMsg: LINES.none, enabled: has, reason: LINES.none, tooltip: LINES.layTip, energy: 0, durationMs: 0 },
    ];
  },

  runVerb(target, verbId, engine) {
    if (!mine(target)) return false;
    const [verb, cls] = String(verbId || '').split(':');
    if (verb === 'help') openList(engine);
    else if (verb === 'lay' && cls) lay(engine, cls);
    else if (verb === 'lay') engine.openPicker?.(target, { id: 'lay', picker: 'lay', emptyMsg: LINES.none });
    else return false;
    return true;
  },

  pickerChoices(target, verbId, engine) {
    return verbId === 'lay' && mine(target) ? choices(engine) : null;
  },

  pickerTakesCount(target, verbId) {
    return verbId === 'lay' && mine(target) ? false : null;
  },

  /** A dish or drink dragged over the table is for the table, whoever stands in front of it (pot-luck-feast-feature). */
  dropTargetAt(x, y, cls, engine) {
    if (!view || view.root.destroyed || !takes(engine, cls)) return null;
    return Math.abs(x - view.root.x) <= view.half + view.w / 2 && y >= view.root.y - view.h - 30 && y <= view.root.y + 6 ? view.target : null;
  },

  feastTakes(target, cls, engine) {
    return mine(target) ? takes(engine, cls) && countItem(engine.inv, cls) > 0 : null;
  },

  save() {
    return multiplayer(engineRef) ? {} : { table: solo };
  },

  restore(slice, engine) {
    solo = createPartyTable(slice?.table || {});
    if (engine) {
      settle(engine, true);
      redraw(engine);
    }
  },
};
