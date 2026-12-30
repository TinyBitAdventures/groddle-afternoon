/**
 * Arranging finely in a group hall's Decorate window (Austin 2026-12-12: the simplified Nudgery plan;
 * inventions entry nudgery-2-fine-touch). The hall's room is saved by the site (decorEdit in
 * features/group-hall-social-feature.js), not by a home save, so its moves keep their own list here:
 *
 * - Undo and redo (everyone, Ctrl+Z / Ctrl+Shift+Z and the window's buttons): the last 20 moves of
 *   the pieces, the vault and the cabinet (lane hallfixtures' drag), each put back through the room's
 *   own rules (moveFurniture, moveHallFixture) and saved as any edit is, so every member sees it.
 * - Nudging (Nudgery II): the arrows move the piece, the vault or the cabinet you last pressed, 1 px
 *   (Shift: a grid step, 10 px with the grid off). A fixture moves along the back wall only and keeps
 *   clear of the doors and of the other fixture; a nudge that would not land where it asks is refused.
 *
 * The pure parts take the decor; createHallArrange holds the list and the target and asks the feature
 * to save through `edit`.
 */
import { ARRANGE_HISTORY_LIMIT, ARRANGE_TEXT, FURNITURE_FIELDS, createArrangeHistory, diffSnapshots, nudgeDistance, nudgeFurniture, snapshotRows } from './home-arrange.js?v=757ba957';
import { moveFurniture, placedItem } from './home-decor.js?v=9b3eadb7';
import { HALL_FIXTURE_IDS, flipHallFixture, hallFixtureFlip, hallFixturePlat, hallFixtureSpots, moveHallFixture } from './group-hall-social.js?v=4175649f';
import { hasFineTouch } from './nudgery.js?v=a3bb1e8a';

export const HALL_ARRANGE_TEXT = Object.freeze({
  fixtureClear: 'The vault, the cabinet, the guestbook and the radio keep clear of the doors and of each other.',
  fixtureAlong: 'The arrows move the vault, the cabinet, the guestbook and the radio left and right only.',
  pickFirst: 'Press a piece first, then the arrows nudge it.',
  nudgeHint: (name) => `The arrow keys nudge the ${name} (Shift: 10 px).`,
});

/** 'fx:vault', 'fx:cabinet' or 'fx:guestbook' for a fixture, else a piece's number. */
export const FIXTURE_TARGET = 'fx:';
export const fixtureOfTarget = (t) => (typeof t === 'string' && t.startsWith(FIXTURE_TARGET) && HALL_FIXTURE_IDS.includes(t.slice(FIXTURE_TARGET.length)) ? t.slice(FIXTURE_TARGET.length) : '');

/**
 * PURE: what undo can put back in a hall room's decor: the pieces' fields, and the fixtures' spots, (#1595)
 * depths and (#1989) which way they face (not in the Library).
 */
export function hallSnapshot(decor, { lib = false, width = null } = {}) {
  const none = lib || !decor;
  return {
    furniture: snapshotRows(decor?.placed || [], FURNITURE_FIELDS),
    fixtures: none ? {} : hallFixtureSpots(decor, width),
    fixturePlats: none ? {} : Object.fromEntries(HALL_FIXTURE_IDS.map((fx) => [fx, hallFixturePlat(decor, fx)])),
    fixtureFlips: none ? {} : Object.fromEntries(HALL_FIXTURE_IDS.map((fx) => [fx, hallFixtureFlip(decor, fx)])),
  };
}

/**
 * PURE: the part of a change between two snapshots that touched `targets` (piece ids and fixture
 * targets), as an arrange entry's parts; {} when nothing of theirs moved. Someone else's change to
 * another piece in the meantime is not this move's.
 */
export function hallDiff(before, after, targets) {
  const ids = new Set(targets.filter((t) => !fixtureOfTarget(t)).map(String));
  const fxs = targets.map(fixtureOfTarget).filter(Boolean);
  const parts = {};
  const pick = (snap) => Object.fromEntries(Object.entries(snap || {}).filter(([k]) => ids.has(k)));
  const f = diffSnapshots(pick(before.furniture), pick(after.furniture));
  if (f && (Object.keys(f.before).length || Object.keys(f.after).length)) parts.furniture = f;
  const fb = {};
  const fa = {};
  const pb = {};
  const pa = {};
  const tb = {};
  const ta = {};
  for (const fx of fxs) {
    if (before.fixtures?.[fx] == null || after.fixtures?.[fx] == null) continue;
    // #1595: a depth step changes its depth and not its x.
    const platWas = before.fixturePlats?.[fx] || 'bookshelf';
    const platNow = after.fixturePlats?.[fx] || 'bookshelf';
    const flipWas = before.fixtureFlips?.[fx] === true;
    const flipNow = after.fixtureFlips?.[fx] === true;
    if (before.fixtures[fx] === after.fixtures[fx] && platWas === platNow && flipWas === flipNow) continue;
    fb[fx] = before.fixtures[fx];
    fa[fx] = after.fixtures[fx];
    if (platWas !== platNow) {
      pb[fx] = platWas;
      pa[fx] = platNow;
    }
    if (flipWas !== flipNow) {
      tb[fx] = flipWas;
      ta[fx] = flipNow;
    }
  }
  if (Object.keys(fb).length) parts.fixtures = { before: fb, after: fa };
  if (Object.keys(pb).length) parts.fixturePlats = { before: pb, after: pa };
  if (Object.keys(tb).length) parts.fixtureFlips = { before: tb, after: ta };
  return parts;
}

/**
 * PURE: put one side ('before' or 'after') of an entry's parts back into `decor`, through the room's
 * rules: each piece by moveFurniture to its old spot (its flip and layer copied, always allowed), each
 * fixture by moveHallFixture. { ok: false, reason: 'gone' } when a piece was picked up since,
 * { ok: false, reason: 'blocked', msg } when the rules would put it somewhere else now.
 */
export function applyHallSide(decor, parts, side) {
  for (const [id, row] of Object.entries(parts.furniture?.[side] || {})) {
    const item = placedItem(decor, Number(id));
    if (!item) return { ok: false, reason: 'gone', msg: ARRANGE_TEXT.gone };
    if (row.x !== item.x || row.y !== item.y || (row.plat || '') !== (item.plat || '')) {
      const res = moveFurniture(decor, item.id, { x: row.x, y: row.y, ...(row.plat ? { plat: row.plat } : {}) });
      if (!res.ok || item.x !== row.x || item.y !== row.y) return { ok: false, reason: 'blocked', msg: res.msg || ARRANGE_TEXT.blocked };
    }
    for (const k of ['facingRight', 'z']) {
      if (k in row) item[k] = row[k];
      else if (k in item) delete item[k];
    }
  }
  for (const [fx, x] of Object.entries(parts.fixtures?.[side] || {})) {
    const flip = parts.fixtureFlips?.[side]?.[fx];
    if (flip != null && hallFixtureFlip(decor, fx) !== flip) flipHallFixture(decor, fx);
    // #1595: and its depth, when the move changed it.
    const plat = parts.fixturePlats?.[side]?.[fx] ?? null;
    if (hallFixtureSpots(decor)[fx] === x && (plat == null || hallFixturePlat(decor, fx) === plat)) continue;
    const res = moveHallFixture(decor, fx, x, plat);
    if (!res.ok || res.x !== x) return { ok: false, reason: 'blocked', msg: ARRANGE_TEXT.blocked };
  }
  return { ok: true };
}

/**
 * PURE: nudge `target` in `decor` by `dir` ([dx, dy] of -1, 0, 1) times `dist` px. A piece by
 * nudgeFurniture (the room's snapPlacement); a fixture along the back wall by moveHallFixture, refused
 * when the rules would set it anywhere but where it was asked to go.
 */
export function nudgeHallTarget(decor, target, dir, dist) {
  const fx = fixtureOfTarget(target);
  if (!fx) return nudgeFurniture(decor, Number(target), dir, dist);
  if (dir[1]) return { ok: false, reason: 'axis', msg: HALL_ARRANGE_TEXT.fixtureAlong };
  const want = hallFixtureSpots(decor)[fx] + dir[0] * dist;
  const before = decor.fixtures ? { ...decor.fixtures } : undefined;
  const res = moveHallFixture(decor, fx, want);
  if (res.ok && res.x === want) return { ok: true, x: want };
  if (before) decor.fixtures = before;
  else delete decor.fixtures;
  return { ok: false, reason: 'edge', msg: HALL_ARRANGE_TEXT.fixtureClear };
}

/**
 * The hall's list of moves and the nudge target, bound to the feature's save:
 *   edit(fn) -> Promise<boolean>   decorEdit: fn changes a copy of the decor, answers { ok, msg }
 *   decor() / scope() / lib() / width()   the room shown now ('' scope: no room)
 *   learned() -> skill ids;  prefs() -> the remembered grid ({ grid });  say(msg);  changed()
 * `delay`: how long a run of arrow presses gathers before one save (0 in tests).
 */
export function createHallArrange({ edit, decor, scope, lib = () => false, width = () => null, learned = () => [], prefs = () => ({}), say = () => {}, changed = () => {}, delay = 160, now = () => Date.now() }) {
  const history = createArrangeHistory({ limit: ARRANGE_HISTORY_LIMIT });
  let target = null;
  let roomKey = '';
  let pending = null;
  let timer = null;
  let last = '';

  const snap = () => hallSnapshot(decor(), { lib: lib(), width: width() });
  const sameRoom = () => {
    const key = scope() || '';
    if (key !== roomKey) {
      history.clear();
      target = null;
      roomKey = key;
    }
    return key;
  };

  /** Save `fn` as one move of `targets`, kept for undo when it moved them. */
  async function tracked(fn, targets, { key = '' } = {}) {
    const s = sameRoom();
    if (!s) return edit(fn);
    const before = snap();
    const ok = await edit(fn);
    if (scope() !== s) return ok;
    const parts = hallDiff(before, snap(), targets);
    if (Object.keys(parts).length) history.record({ scope: s, kind: 'hall', key, parts }, { now: now() });
    changed();
    return ok;
  }

  async function undo(redo = false) {
    const s = sameRoom();
    const entry = s && (redo ? history.redo(s) : history.undo(s));
    if (!entry) {
      say(redo ? ARRANGE_TEXT.nothingToRedo : ARRANGE_TEXT.nothingToUndo);
      last = redo ? 'redo:none' : 'undo:none';
      changed();
      return false;
    }
    let refusal = null;
    const ok = await edit((d) => {
      const res = applyHallSide(d, entry.parts, redo ? 'after' : 'before');
      if (!res.ok) refusal = res;
      return res;
    });
    if (!ok) {
      if (refusal?.reason === 'gone') history.discard(entry);
      else history.putBack(entry, redo ? 'redo' : 'undo');
      last = `${redo ? 'redo' : 'undo'}:${refusal?.reason || 'refused'}`;
    } else last = redo ? 'redo' : 'undo';
    changed();
    return ok;
  }

  async function flush() {
    timer = null;
    const p = pending;
    pending = null;
    if (!p || !p.target) return false;
    const steps = [[Math.sign(p.dx), 0, Math.abs(p.dx)], [0, Math.sign(p.dy), Math.abs(p.dy)]].filter((s) => s[2]);
    if (!steps.length) return false;
    let msg = '';
    const ok = await tracked((d) => {
      for (const [x, y, dist] of steps) {
        const res = nudgeHallTarget(d, p.target, [x, y], dist);
        if (!res.ok) {
          msg = res.msg || '';
          return { ok: false, msg };
        }
      }
      return { ok: true };
    }, [p.target], { key: `nudge:${p.target}` });
    last = ok ? `nudge:${p.target}:${p.dx},${p.dy}` : `nudge:refused`;
    changed();
    return ok;
  }

  /** An arrow press: gathered with the presses right after it into one save. */
  function nudge(dir, fast = false) {
    if (!hasFineTouch(learned())) return false;
    sameRoom();
    if (target == null) {
      say(HALL_ARRANGE_TEXT.pickFirst);
      return false;
    }
    const dist = nudgeDistance(fast, prefs());
    if (pending && pending.target !== target) flush();
    pending = pending || { target, dx: 0, dy: 0 };
    pending.dx += dir[0] * dist;
    pending.dy += dir[1] * dist;
    if (!delay) return flush();
    if (timer) clearTimeout(timer);
    timer = setTimeout(flush, delay);
    return true;
  }

  return {
    tracked,
    undo: () => undo(false),
    redo: () => undo(true),
    nudge,
    flush,
    /** The piece (its id) or fixture ('fx:vault') the arrows move next. */
    select(t) {
      sameRoom();
      target = t == null ? null : fixtureOfTarget(t) ? t : Number(t);
      changed();
    },
    get target() {
      return target;
    },
    canUndo: () => history.canUndo(scope() || null),
    canRedo: () => history.canRedo(scope() || null),
    state: () => ({ undo: history.size, redo: history.redoSize, target, last }),
    clear() {
      history.clear();
      target = null;
      pending = null;
      if (timer) clearTimeout(timer);
      timer = null;
    },
  };
}
