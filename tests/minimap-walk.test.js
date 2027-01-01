/**
 * MAPWALK: click the street map to walk there (glitch-client MiniMapView.as mouseUpHandler,
 * TSFrontController.startUserInitiatedPath, AvatarController.beginPath / onGameLoop / endPath,
 * AvatarPhysicsHandler's path steering and hasHitWall). js/user-path.js, the map's click
 * (js/ui/street-minimap.js), the feature's walkFromMap and game.js startUserWalk.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveTokens } from './css-tokens.js';
import {
  PATH_END_ALLOWANCE,
  PATH_MAX_OFFSET,
  PATH_STALL_FRAMES,
  PATH_STALL_PX,
  createUserPath,
  pathGoalX,
  stepUserPath,
  walkInterrupts,
} from '../public/js/user-path.js?fresh=minimap-walk';
import { DEST_MARK, destPoint, mapGeometry, mapToWorld, toMap } from '../public/js/ui/street-minimap.js?fresh=minimap-walk';
import { NORMAL_BUFF, avatarGround, frameSteps, steerBody, stepAvatar } from '../public/js/avatar-step.js?fresh=minimap-walk';
import { barriersScreen, platformsScreen } from '../public/js/street-model.js?fresh=minimap-walk';
import { walkFromMap } from '../public/js/features/street-minimap-feature.js?fresh=minimap-walk';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

describe('map walk: the goal (beginPath)', () => {
  it('the source numbers: path_end_allowance 20, max_offset 70', () => {
    assert.equal(PATH_END_ALLOWANCE, 20);
    assert.equal(PATH_MAX_OFFSET, 70);
  });

  it('a signpost and a point are their own x', () => {
    assert.equal(pathGoalX({ kind: 'sign', x: 900 }, 100), 900);
    assert.equal(pathGoalX({ kind: 'point', x: 40 }, 800), 40);
  });

  it('a player or an item stops short on your side: half the way, at most 70', () => {
    assert.equal(pathGoalX({ kind: 'player', x: 1000 }, 100), 930, 'far: 70 short');
    assert.equal(pathGoalX({ kind: 'player', x: 1000 }, 1900), 1070, 'from the right: 70 past');
    assert.equal(pathGoalX({ kind: 'item', x: 1000 }, 940), 970, 'near: half the gap');
    assert.equal(pathGoalX({ kind: 'player', x: 'x' }, 0), null);
  });

  it('a walk keeps its goal inside the street and knows its street', () => {
    const p = createUserPath({ kind: 'point', id: '', x: 5000, y: 300 }, { fromX: 100, tsid: 'L1', worldW: 3000 });
    assert.deepEqual([p.user, p.x, p.y, p.tsid, p.kind], [true, 3000, 300, 'L1', 'point']);
    assert.equal(createUserPath({ kind: 'sign', x: NaN }, { fromX: 0 }), null);
  });
});

describe('map walk: each frame (onGameLoop, updateAvatarVelocities, endPath)', () => {
  const walk = (x = 1000, fromX = 100) => createUserPath({ kind: 'point', x }, { fromX, tsid: 'L1' });

  it('holds left or right toward the goal, as the arrow keys would', () => {
    const p = walk(1000, 100);
    assert.deepEqual(stepUserPath(p, { x: 100, tsid: 'L1' }), { dir: 1, end: null });
    assert.deepEqual(stepUserPath(p, { x: 104, tsid: 'L1' }), { dir: 1, end: null });
    const back = walk(10, 600);
    assert.equal(stepUserPath(back, { x: 600, tsid: 'L1' }).dir, -1);
  });

  it('arrives within 20 px of the goal (x only: a goal up on a ledge stops under it)', () => {
    const p = walk(1000, 100);
    assert.equal(stepUserPath(p, { x: 979, tsid: 'L1' }).end, null);
    assert.equal(stepUserPath(p, { x: 981, tsid: 'L1' }).end, 'arrived');
  });

  it('any movement key or Space ends it, and so does a new street', () => {
    assert.equal(stepUserPath(walk(), { x: 100, moving: true, tsid: 'L1' }).end, 'key');
    assert.equal(stepUserPath(walk(), { x: 100, jump: true, tsid: 'L1' }).end, 'jump');
    assert.equal(stepUserPath(walk(), { x: 100, tsid: 'L2' }).end, 'street');
  });

  it('a wall (15 frames without 2 px of headway) ends it; walking on starts the count again', () => {
    assert.deepEqual([PATH_STALL_FRAMES, PATH_STALL_PX], [15, 2]);
    const p = walk(1000, 100);
    let x = 100;
    for (let i = 0; i < 14; i++) assert.equal(stepUserPath(p, { x, tsid: 'L1' }).end, null);
    x += 3;
    assert.equal(stepUserPath(p, { x, tsid: 'L1' }).end, null);
    assert.equal(p.stall, 0);
    // Against a wall a held key flips x by 0.58 px every frame: that is no headway.
    const ends = [];
    for (let i = 0; i < 15; i++) ends.push(stepUserPath(p, { x: x + (i % 2 ? 0 : 0.58), tsid: 'L1' }).end);
    assert.deepEqual(ends.slice(-2), [null, 'wall']);
  });

  it('the count is time, not frames: 15 at 60 a second is 60 at 240 a second', () => {
    for (const [hz, frames] of [[30, 8], [60, 15], [120, 30], [240, 60]]) {
      const p = walk(1000, 100);
      let n = 0;
      let end = null;
      while (!end && n < 500) {
        n += 1;
        end = stepUserPath(p, { x: 100, tsid: 'L1', dt: 60 / hz }).end;
      }
      assert.deepEqual([end, n], ['wall', frames], `${hz} Hz`);
    }
  });
});

describe('map walk: against the game\'s own walls (Nandak Intention)', () => {
  const street = JSON.parse(read('public/assets/streets/GA9DNT3I2U22RS7.json'));
  const platforms = platformsScreen(street);
  const barriers = barriersScreen(street);
  const worldW = street.bounds.r - street.bounds.l;
  const worldH = street.bounds.b - street.bounds.t;
  const RATES = [30, 60, 120, 240];

  /** Walk from (x, y) to `goal` with game.js's own steps (js/avatar-step.js); 40 s at most. */
  function play(x, y, goal, { hz = 60, buff = {} } = {}) {
    const b = { ...NORMAL_BUFF, ...buff };
    const body = { x, y, vx: 0, vy: 0, onGround: true, accelPerc: 0 };
    const step = (dt) => stepAvatar(body, { dt, buff: b, platforms, barriers, worldW, worldH, ground: (px, py) => avatarGround(platforms, px, py, body.vy, { street, fallback: 0 }) });
    for (let i = 0; i < 400; i++) step(1);
    body.accelPerc = 0;
    const path = createUserPath({ kind: 'point', ...goal }, { fromX: x, tsid: 'L1', worldW });
    for (let f = 0; f < 40 * hz; f++) {
      for (const dt of frameSteps(60 / hz)) {
        const at = stepUserPath(path, { x: body.x, tsid: 'L1', dt });
        if (at.end) return { end: at.end, x: body.x, secs: f / hz };
        steerBody(body, at.dir, b, dt);
        step(dt);
      }
    }
    return { end: 'never', x: body.x, secs: 40 };
  }

  // The two ledges players walked against forever.
  const LEDGES = [
    { x: 2207, y: 648, goal: { x: 1500, y: 1090 } },
    { x: 1625, y: 628, goal: { x: 1710, y: 1090 } },
  ];

  it('the walk stops at the ledge, and at the same place at 30, 60, 120 and 240 Hz', () => {
    for (const { x, y, goal } of LEDGES) {
      const runs = RATES.map((hz) => play(x, y, goal, { hz }));
      for (const [i, run] of runs.entries()) {
        assert.equal(run.end, 'wall', `${x} at ${RATES[i]} Hz`);
        assert.ok(Math.abs(run.x - runs[1].x) < 3, `${x} at ${RATES[i]} Hz stopped at ${run.x}, not ${runs[1].x}`);
      }
      assert.ok(runs[1].secs < 5, `${x}: ${runs[1].secs} s`);
    }
  });

  it('an open walk still arrives at every rate, however slow you are', () => {
    // Slow buffs, the low energy waddle and icy ground are slow, honest walks.
    const buffs = [{}, { speed: 0.25 }, { speed: 0.5, accel: 0.05 }, { friction: 0.2 }, { speed: 1.6 }, { speed: 3 }];
    for (const hz of RATES) {
      for (const buff of buffs) {
        const run = play(LEDGES[0].x, LEDGES[0].y, { x: LEDGES[0].x + 400 }, { hz, buff });
        assert.equal(run.end, 'arrived', `${hz} Hz ${JSON.stringify(buff)}: ${run.end} at ${run.x}`);
      }
    }
  });
});

describe('map walk: the click (mouseUpHandler)', () => {
  const street = { bounds: { l: 0, r: 3200, t: -1000, b: 0 } };

  it('a map point is the world point under it, with the slice scrolled', () => {
    const g = mapGeometry(street, { width: 160 });
    const at = mapToWorld(g, 80, 25, 0);
    assert.deepEqual([at.x, at.y], [1600, 500]);
    const back = toMap(g, at.x, at.y);
    assert.deepEqual([back.x, back.y], [80, 25]);
    assert.equal(mapToWorld(g, 0, 10, 15).y, 500, 'scrollY adds');
    assert.deepEqual(mapToWorld(g, -9, 999), { x: 0, y: 1000 }, 'kept inside the street');
  });

  it('the view walks on a click or Enter: a mark is its thing, elsewhere is the point', () => {
    const mod = read('public/js/ui/street-minimap.js');
    assert.match(mod, /card\.addEventListener\('click', \(e\) => \{[\s\S]{0,900}const keyboard = e\.detail === 0;/);
    assert.match(mod, /goal = \{ kind: row\.mark\.kind, id: row\.mark\.id, x: row\.mark\.x, y: row\.mark\.y \};/);
    assert.match(mod, /goal = \{ kind: 'point', id: '', \.\.\.mapToWorld\(geom, e\.clientX - rect\.left, e\.clientY - rect\.top, scrollY\) \};/);
    assert.match(mod, /opts\.onWalk\?\.\(goal, \{ keyboard \}\);/);
    // The hide button is its own; a pointer press never leaves the focus on a mark.
    assert.match(mod, /e\.target\?\.closest\?\.\('\.smm-hide'\)\) return;/);
    assert.match(mod, /card\.addEventListener\('mousedown', \(e\) => \{\s+if \(e\.target\?\.closest\?\.\('\[data-mark\]'\)\) e\.preventDefault\(\);/);
    assert.doesNotMatch(mod, /Left out: clicking the map to walk there/);
  });

  it('the feature hands the goal to engine.walkTo and takes the keys back from a text field', () => {
    let blurred = 0;
    const doc = { activeElement: { matches: (s) => s.includes('input'), blur: () => { blurred += 1; } } };
    const data = {};
    const goals = [];
    const engine = { walkTo: (g) => (goals.push(g), true), setData: (k, v) => { data[k] = v; }, userWalkGoal: null };
    assert.equal(walkFromMap(engine, { kind: 'sign', id: 's1', x: 812.4, y: -40 }, { doc }), true);
    assert.deepEqual([blurred, data.streetMapWalk, goals.length], [1, 'sign:812', 1]);
    walkFromMap(engine, { kind: 'player', id: 'u7', x: 10, y: 0 }, { keyboard: true, doc });
    assert.equal(blurred, 1, 'Enter on a mark keeps the focus where it is');
    const refused = { walkTo: () => false, setData: (k, v) => { data[k] = v; } };
    assert.equal(walkFromMap(refused, { kind: 'point', x: 1, y: 1 }, { doc }), false);
    assert.equal(data.streetMapWalk, 'refused');
  });

  it('the goal ring: the remake\'s own small mark (the client drew none), tokens, no click', () => {
    assert.equal(DEST_MARK.d, 8);
    const mod = read('public/js/ui/street-minimap.js');
    assert.match(mod, /<span class="smm-dest" aria-hidden="true" hidden><\/span>/);
    assert.match(read('public/js/features/street-minimap-feature.js'), /view\.setDestination\(engine\.userWalkGoal \|\| null\);/);
    const css = resolveTokens(read('public/style.css'));
    const block = css.slice(css.indexOf('/* —— MINIMAP —— */'), css.indexOf('/* —— end MINIMAP —— */'));
    assert.match(block, /\.smm-dest \{[^}]*pointer-events: none;[^}]*border: calc\(2px \* var\(--mm-u\)\) solid #ffd616;/);
    assert.match(block, /\.smm-window \{[^}]*cursor: pointer;/, 'the hand cursor over the whole map (map_sp.useHandCursor)');
  });
});

describe('map walk: game.js (startUserInitiatedPath)', () => {
  const game = read('public/game.js');
  const start = game.slice(game.indexOf('function startUserWalk('), game.indexOf('function endUserWalk('));

  it('the goal ring stays put: a goal\'s own y, or the y it was first drawn at, never your height as you walk (Austin 2026-11-25)', () => {
    assert.deepEqual(destPoint({ x: 900, y: 420 }, null, 700), { x: 900, y: 420 });
    assert.equal(destPoint(null, { x: 1, y: 2 }, 3), null);
    assert.equal(destPoint({ x: NaN }, null, 3), null);
    // A goal with only an x: your height when the walk starts, then held while you climb or fall.
    let ring = destPoint({ x: 900 }, null, 700);
    assert.deepEqual(ring, { x: 900, y: 700 });
    for (const youY of [650, 520, 812, 300]) {
      ring = destPoint({ x: 900, y: null }, ring, youY);
      assert.deepEqual(ring, { x: 900, y: 700 }, `you at ${youY}`);
    }
    assert.deepEqual(destPoint({ x: 1200 }, ring, 300), { x: 1200, y: 300 }, 'a new goal takes your height once');
    const view = read('public/js/ui/street-minimap.js');
    assert.match(view, /const next = destPoint\(at, dest, you\?\.y \?\? 0\);/);
    assert.doesNotMatch(view, /y: Number\.isFinite\(at\.y\) \? at\.y : you\?\.y/);
  });

  it('the route card\'s walk names the post\'s foot, so the ring stands on the signpost (Austin 2026-11-25)', () => {
    const src = read('public/js/features/map-routes-feature.js');
    assert.match(src, /const y = Number\(highlight\.view\?\.y\);\n  if \(!engine\.walkTo\?\.\(Number\.isFinite\(y\) \? \{ kind: 'point', x, y \} : \{ kind: 'point', x \}\)\) return false;/);
  });

  it('refused while the game\'s own walk runs, a menu or scene holds you, or in a Paradise course', () => {
    assert.match(start, /if \(avatarWalk && !avatarWalk\.user\) return false;/);
    assert.match(start, /if \(gameplayInputBlocked\(\) \|\| paradiseIsInstanced\(\)\) return false;/);
    assert.match(start, /if \(climb\.active\) stopClimb\(\);/, 'getOffLadder');
  });

  it('steers through the shared walk, ends on a jump, a hold or the game\'s walk', () => {
    assert.match(game, /const step = stepUserPath\(w, \{ x: player\.x, moving: userMoving, jump: !w\.hop && hasQueuedJump\(jumpState, movementNow\(\)\), tsid: currentStreetTsid, dt \}\);/);
    assert.match(game, /function avatarWalkSteer\(userMoving, dt = 1\)/);
    // #398: only a window that stops the avatar ends it; under a card (the Map, the pack) it keeps steering.
    assert.match(game, /function handleInput\(dt = 1\) \{\n(?:  [^\n]*\n){0,4}  if \(gameplayInputBlocked\(\)\) \{\n(?:    \/\/[^\n]*\n){1,4}    const walkUnderCard = Boolean\(avatarWalk\?\.user && !avatarWalk\.verbWalk\) && !climb\.active && !walkStoppedByWindow\(\);\n    if \(!walkUnderCard\) endUserWalk\('held'\);/);
    assert.match(game, /followUnderCard = walkUnderCard \|\| \(/);
    assert.match(game, /function startAvatarWalk\(x, face = ''\) \{\n[^\n]*\n[^\n]*\n  endUserWalk\('game'\);/);
  });

  it('beside the player you walked to, their menu opens (endPath: startInteractionWith the PCView)', () => {
    assert.match(game, /if \(reason === 'arrived' && w\.kind === 'player' && w\.id && !menuTarget\) \{[\s\S]{0,200}t\?\.classId === 'pc_remote' && String\(t\.playerId\) === w\.id[\s\S]{0,80}withinReach\(them, 100\)\) openVerbMenu\(them\);/);
  });

  it('#398: the windows Glitch marked stops_avatar_on_focus end it; the Map and the pack do not', () => {
    const fn = game.slice(game.indexOf('function walkStoppedByWindow('), game.indexOf('function gameplayInputBlocked('));
    for (const held of ['avatarHeldByScene()', 'isQuestDialogueOpen()', 'isVogOpen()', 'isRookMuseumExhibitOpen()', 'isScreenFxBlocking()', 'worldCtxMenu?.isOpen()', 'playerCtxMenu?.isOpen()']) {
      assert.ok(fn.includes(held), held);
    }
    for (const card of ['isMapOpen', 'isPackPopoverOpen', 'isAvatarOpen', 'isGardenOpen', 'isShrineOpen']) assert.ok(!fn.includes(card), card);
  });

  it('#398: one key and press listener ends it through walkInterrupts', () => {
    assert.match(game, /if \(avatarWalk\?\.user && e\.isTrusted && walkInterrupts\(e, \{ canvas: app\?\.canvas \}\)\) endUserWalk\(e\.type === 'keydown' \? 'key' : 'press'\);/);
    assert.match(game, /window\.addEventListener\('keydown', walkInput, \{ capture: true \}\);\n  window\.addEventListener\('pointerdown', walkInput, \{ capture: true \}\);/);
    assert.match(game, /endWalk: \(reason = 'ended'\) => endUserWalk\(reason\),/);
  });

  it('the engine answers walkTo and userWalkGoal', () => {
    assert.match(game, /walkTo: \(goal\) => startUserWalk\(goal\),/);
    assert.match(game, /get userWalkGoal\(\) \{\n    const w = avatarWalk;\n    return w\?\.user \? \{ kind: w\.kind, id: w\.id, x: w\.x, y: w\.y \} : null;/);
  });
});

describe('#398 map walk: what ends it (walkInterrupts)', () => {
  /** A stand-in element: matches() for the selectors walkInterrupts asks about. */
  const el = (tag, { editable = false } = {}) => ({
    tag,
    isContentEditable: editable,
    matches: (sel) => sel.split(',').map((x) => x.trim()).some((x) => x === tag || (editable && x.startsWith('[contenteditable'))),
  });
  const canvas = el('canvas');
  const body = el('body');
  const key = (k, target = body) => ({ type: 'keydown', key: k, target });
  const press = (target) => ({ type: 'pointerdown', target });

  it('a press on the street ends it (LocationInputHandler.as 263, 291 began a new path)', () => {
    assert.equal(walkInterrupts(press(canvas), { canvas }), true);
  });

  it('a press on the Map, chat, the pack or the HUD does not', () => {
    for (const where of ['#map-panel', '#chat-input', '#pack-bar', '.route-gps-arrow', '#quests-panel']) {
      assert.equal(walkInterrupts(press(el(where)), { canvas }), false, where);
    }
    assert.equal(walkInterrupts(press(canvas)), false, 'no canvas known: nothing is the street');
  });

  it('the arrows, WASD and Space end it (onLeftKey, onRightKey, onUpKey, onDownKey, onSpaceKey: endPath)', () => {
    for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'a', 'D', 'w', 'S']) {
      assert.equal(walkInterrupts(key(k), { canvas }), true, JSON.stringify(k));
    }
  });

  it('other keys (M for the Map, Q for Quests, Enter, Escape) do not', () => {
    for (const k of ['m', 'M', 'q', 'Q', 'Enter', 'Escape', 'Tab', 'k', '1']) {
      assert.equal(walkInterrupts(key(k), { canvas }), false, k);
    }
  });

  it('keys typed in a text field never do (shouldIgnoreKeyPress)', () => {
    for (const field of [el('input'), el('textarea'), el('select'), el('div', { editable: true })]) {
      for (const k of ['ArrowLeft', ' ', 'a', 'w']) assert.equal(walkInterrupts(key(k, field), { canvas }), false, `${field.tag} ${k}`);
    }
  });

  it('nothing else counts', () => {
    assert.equal(walkInterrupts(null), false);
    assert.equal(walkInterrupts({ type: 'keyup', key: 'ArrowLeft', target: body }), false);
    assert.equal(walkInterrupts({ type: 'click', target: canvas }, { canvas }), false);
  });
});
