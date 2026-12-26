/**
 * #1099 (live report): Axis Denyde's EXIT pit did not exit. The census (js/collision-teleporters.js
 * TELEPORTER_CENSUS) called the street "wired… left by teleporting out", but nothing ran a box there:
 * right of the wall at x 1623 no floor line runs, the avatar falls to the street's bottom
 * (avatar-step.js avatarGround, location.b) and the plain jump (142.5 px) cannot climb the 212 px back.
 *
 * Now the pit's Collision-triggered Teleporter (IHF2SG9U8BJ2TU6) runs with the others (hidden-floors
 * feature) and puts you on Intate Treats outside the cave-in, Jones still in the pack.
 *
 * The root check: every census row that says its teleporter is wired ('wired' or 'here') names how
 * its way out works (row.exit), and this file checks that the way is there and reachable:
 * - 'boxes' / 'hell': the builder's reach graph (js/builder/reach-graph.js, the game's own stepper)
 *   from every arrival (shipped posts and doors into the street, every teleporter landing there, the
 *   rooms' own entries); every floor reached, the street's bottom included, must get to a post, a
 *   door or a box (a same-street box is followed to its landing). The graph's trap list leaves the
 *   bottom out (virtual floors), which is how this pit hid.
 * - 'puzzle': the puzzles feature runs the street (puzzle-triggers.json).
 * - 'room': nothing walks in (no post or door leads there) and its module names the street.
 * The run found two false rows: Axis Denyde (fixed, above) and Corridor Five (a shaft past the left
 * wall onto a floor under the walkway that nothing left; its right end now puts you back on the
 * walkway beside C6W, as a player's 2012 footage shows, OT-ogX7zIEo 12:31).
 * Run: node --test tests/teleporter-census-exits-1099.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TELEPORTER_CENSUS, WIRED_TELEPORTERS, AXIS_DENYDE_TSID, INTATE_TREATS_TSID, CORRIDOR_FIVE_TSID, collisionTeleportersOn } from '../public/js/collision-teleporters.js?v=bc9c3d63';
import { walkInTeleportersOn, mapShowsTeleporter } from '../public/js/features/hidden-floors-feature.js?v=c7f3ba92';
import { TELEPORTERS, inTeleporter, PLAIN_JUMP_APEX } from '../public/js/hidden-floors.js?v=f63cd83e';
import { HELL_LOCATION } from '../public/js/hell.js?v=28a3c81f';
import { AXIS_DENYDE_ARRIVAL, AXIS_DENYDE_STREET_ID, CAVE_IN_STREET_ID } from '../public/js/ilmenskie-quest.js?v=e7220e60';
import { buildReachGraph, streetTargets, runArc, reachStreet, MAX_FRAMES, DOOR_REACH_X, POST_REACH_X, POST_BELOW } from '../public/js/builder/reach-graph.js?v=16d73812';
import { resolveGround } from '../public/js/street-model.js?v=4ded635c';
import { avatarGround, jumpApex } from '../public/js/avatar-step.js?v=91deacc2';
import { platformsScreen, worldToScreen } from '../public/js/street-model.js?v=4ded635c';
import { shippedStreetFiles } from '../tools/builder/validator-context.mjs';
import { shippedArrivals } from '../tools/builder/calibrate.mjs';

const root = join(import.meta.dirname, '..');
const pub = join(root, 'public');
const json = (p) => JSON.parse(readFileSync(p, 'utf8'));
const street = (tsid) => json(join(pub, 'assets/streets', `${tsid}.json`));
const twin = (t) => String(t || '').slice(1);
const { byStreet } = shippedArrivals(shippedStreetFiles());
const PUZZLES = json(join(pub, 'assets/content/puzzle-triggers.json')).streets || {};

/** Every walk-in teleporter of the census streets and the hidden floors (for landings). */
const ALL_ROWS = [...new Map([...TELEPORTERS, ...WIRED_TELEPORTERS, ...TELEPORTER_CENSUS.flatMap((r) => walkInTeleportersOn(r.tsid))].map((t) => [t.id, t])).values()];

/** The ways into a street that are no post or door: the rooms' own entries. */
const ENTRIES = {
  [AXIS_DENYDE_TSID]: [AXIS_DENYDE_ARRIVAL],
  [HELL_LOCATION.tsid]: HELL_LOCATION.spawns,
};

/** Hell One's hole as a box: the floor gap at the street's bottom, up to its rims. */
function hellHoleBox(s) {
  const h = HELL_LOCATION.hellHole;
  const H = s.bounds.b - s.bounds.t;
  return { id: 'hell_hole', box: { x: (h.x1 + h.x2) / 2, y: H, w: h.x2 - h.x1, h: H - h.rimY + 4 }, to: h.destinationTsid };
}

/**
 * PURE (for this check): from `arrivals`, the stand points (every floor, the street's bottom too)
 * that reach no post, door or box. A same-street box is followed to its landing both ways.
 */
function exitTraps(s, arrivals, boxes) {
  const { world, graph: g, landingNode } = buildReachGraph(s, {});
  const nodeOf = (a) => {
    const snapped = resolveGround(world.col(a.x), a.x, a.y, 0, 12);
    const r = runArc(world, { x: a.x, y: a.y, vx: 0, vy: 0, onGround: false }, { maxFrames: MAX_FRAMES });
    let n = r.landed ? landingNode(r.landed.x, r.landed.y) : -1;
    if (n < 0 && snapped) n = landingNode(a.x, snapped.y);
    return n;
  };
  const stands = [];
  for (let n = 0; n < g.x.length; n += 1) if (g.kind[n] === 's') stands.push(n);
  // A box takes the feet standing in it, or a straight hop up into it.
  const boxNodes = (b) => stands.filter((n) => Math.abs(g.x[n] - b.box.x) <= b.box.w / 2 && g.y[n] >= b.box.y - b.box.h && g.y[n] - PLAIN_JUMP_APEX <= b.box.y);
  const exits = [];
  for (const t of streetTargets(s)) {
    const reachX = t.kind === 'door' ? t.w / 2 + DOOR_REACH_X : POST_REACH_X;
    for (const n of stands) if (Math.abs(g.x[n] - t.x) <= (t.buried ? 110 : reachX) && (t.buried || (g.y[n] >= t.y - t.h && g.y[n] <= t.y + POST_BELOW))) exits.push(n);
  }
  const same = boxes.filter((b) => b.same).map((b) => ({ nodes: boxNodes(b), land: nodeOf(b.arrive) }));
  for (const b of boxes.filter((x) => !x.same)) exits.push(...boxNodes(b));
  let sources = arrivals.map(nodeOf).filter((n) => n >= 0);
  let fwd;
  for (;;) {
    fwd = g.bfs(sources);
    const more = same.filter((b) => b.land >= 0 && !fwd[b.land] && b.nodes.some((n) => fwd[n])).map((b) => b.land);
    if (!more.length) break;
    sources = [...sources, ...more];
  }
  let ends = exits;
  let rev;
  for (;;) {
    rev = g.bfs(ends, 'rev');
    const more = same.filter((b) => b.land >= 0 && rev[b.land] && b.nodes.some((n) => !rev[n])).flatMap((b) => b.nodes);
    if (!more.length) break;
    ends = [...ends, ...more];
  }
  const trapped = stands.filter((n) => fwd[n] && !rev[n]).map((n) => ({ x: Math.round(g.x[n] + s.bounds.l), y: Math.round(g.y[n] + s.bounds.t) }));
  return { arrivals: sources.length, reached: stands.filter((n) => fwd[n]).length, trapped };
}

function arrivalsInto(tsid) {
  const out = [...(byStreet.get(twin(tsid)) || [])];
  for (const t of ALL_ROWS) if (t.arrive && twin(t.same ? t.from : t.to) === twin(tsid)) out.push({ x: t.arrive.x, y: t.arrive.y, from: t.id });
  for (const a of ENTRIES[tsid] || []) out.push({ x: a.x, y: a.y, from: 'entry' });
  return out;
}

const WIRED = TELEPORTER_CENSUS.filter((r) => r.state === 'wired' || r.state === 'here');

describe('#1099: every census row wired for an exit has a way out that is there and reachable', () => {
  it('each wired or here row names how its way out works', () => {
    for (const r of WIRED) assert.ok(['boxes', 'hell', 'puzzle', 'room'].includes(r.exit), `${r.label}: exit ${r.exit}`);
    for (const r of TELEPORTER_CENSUS.filter((x) => x.state === 'here')) assert.equal(r.exit, 'boxes', r.label);
  });

  for (const r of WIRED.filter((x) => x.exit === 'boxes' || x.exit === 'hell')) {
    it(`${r.label}: from every arrival, every floor gets to a post, a door or a box`, () => {
      const s = street(r.tsid);
      const boxes = r.exit === 'hell' ? [hellHoleBox(s)] : walkInTeleportersOn(r.tsid);
      assert.ok(boxes.length, `${r.label}: a box is built and run there`);
      const arrivals = arrivalsInto(r.tsid);
      const found = exitTraps(s, arrivals, boxes);
      assert.ok(found.arrivals > 0 && found.reached > 0, `${r.label}: someone arrives and stands`);
      assert.deepEqual(found.trapped.slice(0, 6), [], `${r.label}: ${found.trapped.length} of ${found.reached} floor points reach no way out`);
    });
  }

  it('puzzle rows: the puzzles feature runs the street', () => {
    for (const r of WIRED.filter((x) => x.exit === 'puzzle')) {
      const e = PUZZLES[r.tsid];
      assert.ok(e && (e.triggers?.length || e.exit), `${r.label}: in puzzle-triggers.json`);
    }
  });

  it('room rows: nothing walks in, and the named module names the street', () => {
    for (const r of WIRED.filter((x) => x.exit === 'room')) {
      assert.deepEqual(byStreet.get(twin(r.tsid)) || [], [], `${r.label}: no post or door leads in`);
      const mod = r.note.match(/js\/[\w/-]+\.js/)?.[0];
      assert.ok(mod && existsSync(join(pub, mod)), `${r.label}: module ${mod}`);
      assert.match(readFileSync(join(pub, mod), 'utf8'), new RegExp(twin(r.tsid)), `${r.label}: ${mod} names the street`);
    }
  });
});

describe('#1099: Axis Denyde\'s EXIT pit teleports out to Intate Treats', () => {
  const axis = street(AXIS_DENYDE_TSID);
  const intate = street(INTATE_TREATS_TSID);
  const [row] = collisionTeleportersOn(AXIS_DENYDE_TSID);

  it('is the quest\'s two places: from the cavern to Intate Treats (teleportation_rescue_pig.js 20-29)', () => {
    assert.equal(AXIS_DENYDE_TSID, AXIS_DENYDE_STREET_ID);
    assert.equal(INTATE_TREATS_TSID, CAVE_IN_STREET_ID);
    assert.equal(row?.id, 'axis_denyde_exit_to_intate_treats');
    assert.equal(row.objref, 'IHF2SG9U8BJ2TU6');
    assert.equal(row.to, INTATE_TREATS_TSID);
    assert.ok(walkInTeleportersOn(AXIS_DENYDE_TSID).includes(row), 'the hidden-floors feature runs it');
  });

  it('the pit has no floor line: you land on the street\'s bottom, and no jump climbs out (the trap)', () => {
    const plats = platformsScreen(axis);
    const bottom = worldToScreen(axis, 1800, 0).y;
    const at = worldToScreen(axis, 1800, -150);
    assert.equal(avatarGround(plats, at.x, at.y, 5, { street: axis }), bottom);
    const wall = axis.barriers.find((w) => w.x === 1623);
    assert.ok(wall.h > jumpApex(1), `wall ${wall.h} px over a ${jumpApex(1).toFixed(1)} px jump`);
  });

  it('the box covers the pit\'s whole floor under the EXIT sign, and nothing left of the wall', () => {
    const sx = (x) => x - axis.bounds.l;
    const sy = (y) => y - axis.bounds.t;
    for (const x of [1630, 1636, 1700, 1800, 1900, 1990]) assert.ok(inTeleporter(row, sx(x), sy(0)), `feet on the bottom at ${x}`);
    assert.ok(inTeleporter(row, sx(1636), sy(-150)), 'falling past the sign');
    assert.ok(!inTeleporter(row, sx(1600), sy(-214)), 'not the floor left of the wall');
    assert.ok(!inTeleporter(row, sx(1700), sy(-566)), 'not the ledge over the pit');
    assert.ok(!inTeleporter(row, AXIS_DENYDE_ARRIVAL.x, AXIS_DENYDE_ARRIVAL.y), 'not where the Map puts you');
    // A way out, as the pits' (#645): the street map's portal button, the street's bottom its floor.
    assert.equal(mapShowsTeleporter(axis, row), true);
  });

  it('lands on a floor outside the cave-in, clear of its caveIn box, and walks to the street\'s posts', () => {
    const r = reachStreet(intate, [{ x: row.arrive.x, y: row.arrive.y, from: row.id }]);
    assert.ok(r.arrivals[0].stands, 'stands where it lands');
    for (const t of r.targets) assert.ok(t.reached, `${t.label} reached on foot`);
    const cave = intate.boxes.find((b) => b.id === 'caveIn');
    assert.ok(row.arrive.x < cave.x - cave.w / 2, 'left of the caveIn box');
    assert.ok(row.arrive.x > cave.x - cave.w / 2 - 150, 'beside the cave-in');
  });

  it('the game lets go of the cavern on any arrival elsewhere, the Map\'s way out and this one alike', () => {
    const game = readFileSync(join(pub, 'game.js'), 'utf8');
    assert.match(game, /const leftTsid = currentStreetTsid;/);
    assert.match(game, /if \(leftTsid === AXIS_DENYDE_STREET_ID && data\.tsid !== AXIS_DENYDE_STREET_ID\) ilmenskieLeftCavern\(\);/);
    const fn = game.slice(game.indexOf('function ilmenskieLeftCavern()'), game.indexOf('function releasePackedIlmenskieJones()'));
    assert.match(fn, /ilmenskieTarget = null;/);
    assert.match(fn, /savePlayerState\(\);/);
    assert.doesNotMatch(fn, /removeItem|releasedJones = |pickedUpJones = /, 'Jones and the story stay as they were');
    // The reload spot in the cavern is the quest's source; out of it, the street you stand on.
    assert.match(game, /currentStreetTsid === AXIS_DENYDE_STREET_ID && ilmenskieStory\(\)\.sourceLocation\?\.tsid/);
  });
});

describe('#1099 census check, footage OT-ogX7zIEo 12:04-12:34: Corridor Five\'s floor under the walkway goes back up beside C6W', () => {
  const c5 = street(CORRIDOR_FIVE_TSID);
  const row = collisionTeleportersOn(CORRIDOR_FIVE_TSID).find((r) => r.id === 'corridor_five_shaft_back_up');
  const sx = (x) => x - c5.bounds.l;
  const sy = (y) => y - c5.bounds.t;
  const c6w = c5.doors.find((d) => d.connect?.label === 'Corridor Six' && d.x - 2250 > 1000);
  it('the box is the under-walkway floor\'s right end, not the shaft; you walk the dark floor to it', () => {
    assert.ok(row?.same);
    for (const x of [660, 700, 740]) assert.ok(inTeleporter(row, sx(x), sy(-94)), `right end at ${x}`);
    for (const x of [-1810, -1727, -1645, -500, 300]) assert.ok(!inTeleporter(row, sx(x), sy(-164)), `the floor at ${x} is walked, not left`);
    assert.ok(!inTeleporter(row, row.arrive.x, row.arrive.y), 'lands clear of it');
  });
  it('the landing is the walkway beside the C6W door, left of its pillar; every door is reached from it', () => {
    assert.ok(c6w, 'C6W door');
    const wx = row.arrive.x - 2250;
    assert.ok(wx > 1000 && wx < 1180 && c6w.x - 2250 - wx < 500, `beside C6W (world x ${wx})`);
    const floor = c5.platforms.find((p) => p.x1 <= wx && p.x2 >= wx && p.y1 < -400 && p.y1 > -460);
    assert.ok(floor && Math.abs(row.arrive.y - sy(floor.y1)) <= 4, 'on the walkway');
    const r = reachStreet(c5, [{ x: row.arrive.x, y: row.arrive.y, from: row.id }]);
    assert.ok(r.arrivals[0].stands);
    for (const t of r.targets) assert.ok(t.reached, `${t.label} reached from the landing`);
  });
});

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#1099 in the browser: out of the cavern by the EXIT pit with Jones, then Release', { skip: !chromium && 'no Playwright' }, () => {
  it('jonesautoplay=pit: pick up Jones, drop into the pit, land on Intate Treats, release him', { timeout: 120_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: pub });
    const chrome = await openBrowser({ label: 'axis-pit-1099', waitMs: 30 * 60_000 });
    try {
      const page = await chrome.browser.newPage({ viewport: { width: 1280, height: 720 } });
      await page.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questdemo=ilmenskie&jonesautoplay=pit`);
      const data = () => page.evaluate(() => ({ ...document.querySelector('canvas')?.dataset }));
      await page.waitForFunction(() => document.querySelector('canvas')?.dataset.ilmenskiePhase === 'carrying', null, { timeout: 60_000 });
      await page.waitForFunction((t) => document.querySelector('canvas')?.dataset.ilmenskieLeft === t, INTATE_TREATS_TSID, { timeout: 20_000 });
      const out = await data();
      assert.equal(out.hiddenFloorLast, 'axis_denyde_exit_to_intate_treats', 'left by the pit, not the Map');
      assert.equal(out.ilmenskieObjective, 'Release Ilmenskie Jones from your pack');
      await page.waitForFunction(() => document.querySelector('canvas')?.dataset.ilmenskiePhase === 'released', null, { timeout: 20_000 });
      await page.close();
    } finally {
      await chrome.close();
      await server.stop();
    }
  });
});
