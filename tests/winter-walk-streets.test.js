/**
 * Winter Walk and Winter Haven rebuilt from players' pictures
 * (js/winter-walk-streets.js, written by tools/build-rebuilt-rooms.mjs; the
 * timed route in js/winter-walk.js and game.js runs on them). Cleops' and
 * URvonb's snaps (research/flickr-2026-10-27, reference only) guide the
 * layout; every deco is CC0 art already shipped, Tiny Speck's or made for Groddle
 * (G912: the walk's tree arch and curling plants, tools/provenance/made-decos.json).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertStreetGeometry } from '../public/js/street-model.js?v=f049b36b';
import { OWNED_STREETS, streetOwner } from '../public/js/location-events.js?v=51d98b1c';
import { JUMP_GAP } from '../public/js/quest-rooms/puzzle-kit.js?v=cc0a9b63';
import { WINTER_HAVEN_STREET_ID, WINTER_WALK_STREET_ID } from '../public/js/winter-walk.js?v=825030e3';
import {
  WINTER_HAVEN_BOARDWALK_BREAKS,
  WINTER_HAVEN_BOARDWALK_Y,
  WINTER_HAVEN_EXIT_SIGN,
  WINTER_HAVEN_LADDER,
  WINTER_HAVEN_LANDING,
  WINTER_HAVEN_PILLARS,
  WINTER_HAVEN_SOURCE_TSID,
  WINTER_HAVEN_TSID,
  WINTER_HUB,
  WINTER_REPEAT_SOURCE_TSIDS,
  WINTER_WALK_CAMP,
  WINTER_WALK_ICICLES,
  WINTER_WALK_LEDGES,
  WINTER_WALK_PASSAGE,
  WINTER_WALK_PILLARS,
  WINTER_WALK_PILLAR_PLATFORM,
  WINTER_WALK_SOURCE_TSID,
  WINTER_WALK_START,
  WINTER_WALK_TSID,
  isWinterStreetTsid,
  winterStreetEcology,
  winterWalkFloorAt,
} from '../public/js/winter-walk-streets.js?v=b00dd0c7';
import { LAYOUT as HAVEN_LAYOUT } from '../public/js/winter-haven-art.js?v=7a4b1dd7';
import { LAYOUT as WALK_LAYOUT } from '../public/js/winter-walk-art.js?v=274e9392';
import { resolveAmbientTheme, setAmbientMusicConfig, tracksForTheme } from '../public/js/ambient-music.js?v=e3e11f77';
import { rebuiltRoomsFeature } from '../public/js/features/rebuilt-rooms-feature.js?v=9449b92c';
import { reachStreet } from '../public/js/builder/reach-graph.js?v=506831c4';
import { GRAVITY, JUMP_SPEED, WALK_MAX } from '../public/js/avatar-step.js?v=69c3b8bb';

const spike = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(spike, 'public');
const streets = join(pub, 'assets/streets');
const gsjs = join(spike, '../glitch-GameServerJS');
const index = JSON.parse(readFileSync(join(streets, 'index.json'), 'utf8')).streets;
const manifest = new Set(JSON.parse(readFileSync(join(pub, 'assets/decos/manifest.json'), 'utf8')));
const madeDecos = JSON.parse(readFileSync(join(spike, 'tools/provenance/made-decos.json'), 'utf8')).art;
const street = (tsid) => JSON.parse(readFileSync(join(streets, `${tsid}.json`), 'utf8'));
const walk = street(WINTER_WALK_TSID);
const haven = street(WINTER_HAVEN_TSID);
/** One ordinary jump, with margin under the ~110 px the default jump reaches. */
const HOP = 95;

/**
 * game.js winterRouteCandidates: platform midpoints (screen space) at least
 * 24 wide; the surface by x, the haven lowest first, the return leg the
 * rightmost 22% (at least six).
 */
function routeCandidates(s, stage) {
  const rows = s.platforms
    .map((p) => ({ x: (p.x1 + p.x2) / 2 - s.bounds.l, y: (p.y1 + p.y2) / 2 - s.bounds.t, width: Math.abs(p.x2 - p.x1), id: p.id }))
    .filter((r) => r.width >= 24);
  if (stage === 'haven') return rows.sort((a, b) => b.y - a.y || a.x - b.x);
  const surface = rows.sort((a, b) => a.x - b.x || b.y - a.y);
  if (stage === 'return') return surface.slice(-Math.max(6, Math.ceil(surface.length * 0.22)));
  return surface;
}

describe('Winter Walk and Winter Haven: street JSON', () => {
  it('are written, indexed and current (tools/build-rebuilt-rooms.mjs --check), and the route runs on them', () => {
    execFileSync(process.execPath, [join(spike, 'tools/build-rebuilt-rooms.mjs'), '--check'], { stdio: 'pipe' });
    assert.equal(WINTER_WALK_STREET_ID, WINTER_WALK_TSID);
    assert.equal(WINTER_HAVEN_STREET_ID, WINTER_HAVEN_TSID);
    for (const [s, label] of [[walk, 'Winter Walk'], [haven, 'Winter Haven']]) {
      assertStreetGeometry(s);
      assert.match(s.source, /^reconstruction/);
      assert.equal(s.reconstructed, true);
      assert.equal(s.label, label);
      assert.equal(s.ownLight, true, 'instances had no world tint');
      assert.deepEqual([s.doors.length, s.signposts.length], [0, 0], 'entered only by the route');
      const row = index[s.tsid];
      assert.deepEqual([row.label, row.hubId, row.hubName, row.reconstructed, row.platforms], [label, WINTER_HUB.hubId, WINTER_HUB.hubName, true, s.platforms.length]);
      assert.equal(s.stats.decoCount, s.layers.reduce((n, l) => n + l.decos.length, 0));
    }
  });

  it('draw only CC0 decos already shipped (Tiny Speck\'s, or made for this street with its provenance)', () => {
    for (const s of [walk, haven]) {
      for (const layer of s.layers) {
        for (const d of layer.decos) {
          const made = madeDecos[d.sprite];
          assert.ok(manifest.has(d.sprite) || made?.streets.includes(s.tsid), `${s.label}: ${d.sprite} in the deco manifest or made for it`);
          assert.ok(existsSync(join(pub, 'assets/decos/groddle', `${d.sprite}.webp`)), `${s.label}: ${d.sprite}`);
        }
      }
    }
  });

  it('keep the middleground unfiltered (its matrix also colours the avatar)', () => {
    for (const s of [walk, haven]) assert.equal(s.layers.find((l) => l.id === 'middleground').filters, undefined, s.label);
  });

  it('the source names the templates in hub 61 and the walk\'s start point', { skip: !existsSync(gsjs) && 'GSJS checkout not beside this worktree' }, () => {
    const maps = readFileSync(join(gsjs, 'inc_data_maps_prod.js'), 'utf8');
    for (const [tsid, name] of [[WINTER_WALK_SOURCE_TSID, 'Winter Walk'], [WINTER_HAVEN_SOURCE_TSID, 'Winter Haven'], [WINTER_REPEAT_SOURCE_TSIDS.walk, 'Winter Walk'], [WINTER_REPEAT_SOURCE_TSIDS.haven, 'Winter Haven']]) {
      assert.match(maps, new RegExp(`"${tsid}"\\t: "${name}"`));
    }
    const quest = readFileSync(join(gsjs, 'quests/winter_walk.js'), 'utf8');
    assert.match(quest, /"prod_tsid"\t: "LIFH2AKJ5I735SV"/);
    assert.match(quest, /"prod_tsid"\t: "LIFNNTRK1073PQ6"/);
    assert.match(quest, new RegExp(`questInstanceLocation\\(pc, 'level_quest_winter_walk', ${WINTER_WALK_START.x}, ${WINTER_WALK_START.y}, 5\\*60\\)`));
  });

  it('the Drifa streets they stood in on are ordinary streets again; the rebuilt pair is the route\'s own', () => {
    assert.equal(streetOwner('GHF8LE0Q0UC3QEF'), null);
    assert.equal(streetOwner('GHFA15VS0UC3ITS'), null);
    assert.equal(OWNED_STREETS[WINTER_WALK_TSID], 'winter-walk');
    assert.equal(OWNED_STREETS[WINTER_HAVEN_TSID], 'winter-walk');
  });

  it('I1099: both play the holiday loop filed for this quest, not the forest set', { skip: !existsSync(gsjs) && 'GSJS checkout not beside this worktree' }, () => {
    const music = JSON.parse(readFileSync(join(pub, 'assets/content/ambient-music.json'), 'utf8'));
    setAmbientMusicConfig(music);
    for (const s of [walk, haven]) {
      assert.equal(s.musicFile, 'WINTER_WALK_QUEST', s.label);
      const theme = resolveAmbientTheme({ hubId: s.hubId, hubName: s.hubName, musicFile: s.musicFile });
      assert.equal(theme, 'street:WINTER_WALK_QUEST');
      assert.deepEqual(tracksForTheme(theme), ['assets/audio/sfx/GLITCHMAS_PARTY_LOCATION.mp3']);
    }
    assert.ok(existsSync(join(pub, 'assets/audio/sfx/GLITCHMAS_PARTY_LOCATION.mp3')));
    const map = readFileSync(join(gsjs, 'inc_data_sounds.js'), 'utf8');
    const file = (key) => map.match(new RegExp(`'${key}' : '([^']+)'`))[1];
    assert.equal(file('WINTER_WALK_QUEST'), file('GLITCHMAS_PARTY_LOCATION'), 'Tiny Speck filed one loop under both keys');
  });

  it('spawn nothing (the route clears them; no fallback piggies, vendor or shrine)', () => {
    for (const s of [walk, haven]) {
      assert.ok(isWinterStreetTsid(s.tsid));
      const eco = rebuiltRoomsFeature.ecologyOverride(s);
      assert.deepEqual([eco.counts, eco.quoins, eco.reconstructed], [{}, 0, true]);
    }
    assert.equal(winterStreetEcology('GHF8LE0Q0UC3QEF'), null);
  });
});

describe('Winter Walk measured from mackenzie\'s picture (js/winter-walk-art.js)', () => {
  const floor = walk.platforms.filter((p) => p.id.startsWith('plat_ww_floor'));
  const decos = walk.layers.flatMap((l) => l.decos);
  const byId = (id) => decos.find((d) => d.id === id);
  const top = (id) => walk.platforms.find((p) => p.id === id);

  it('is built of Tiny Speck\'s own pieces, nothing drawn and nothing made: the picture\'s size, 1 to 1', () => {
    assert.deepEqual(walk.bounds, { l: -3000, r: 3000, t: -700, b: 0 });
    assert.deepEqual(WALK_LAYOUT.size, [6000, 700]);
    const measured = walk.layers.filter((l) => /^T_ww_\d+$/.test(l.id));
    assert.equal(measured.reduce((n, l) => n + l.decos.length, 0), WALK_LAYOUT.layers.reduce((n, l) => n + l.decos.length, 0));
    assert.ok(measured.length <= 8, `${measured.length} measured layers`);
    for (const d of decos) {
      assert.ok(manifest.has(d.sprite), `${d.sprite}: one of Tiny Speck's own`);
      assert.equal(madeDecos[d.sprite], undefined, `${d.sprite} is not a made piece`);
    }
    assert.ok(!decos.some((d) => /^gz_ai_/.test(d.sprite)), 'G912\'s made arch and curls are gone');
    // The curling plants are Tiny Speck's vines, the snowy trees tree_bare_tall_1 with stacked branches.
    assert.ok(decos.filter((d) => /^vine_/.test(d.sprite)).length >= 8);
    assert.ok(decos.filter((d) => d.sprite === 'tree_bare_tall_1').length >= 3);
  });

  it('#2182: a fallen icicle stands in front of the bushes', () => {
    const at = (fits) => WALK_LAYOUT.layers.flatMap((l, i) => l.decos.map((d, k) => [i * 1000 + k, d])).filter(([, d]) => fits(d)).map(([n]) => n);
    const icicles = at((d) => /^walk_icicle_/.test(d[7] || ''));
    assert.equal(icicles.length, 5);
    const ground = at((d) => /^snow_bush_/.test(d[0]) && d[1] > 2100 && d[1] < 4200 && d[2] > 500);
    assert.ok(Math.min(...icicles) > Math.max(...ground), 'behind a bush');
  });

  it('the floor runs end to end on players\' feet, and you start where winter_walk.js drops you', () => {
    const xs = floor.map((p) => [p.x1, p.x2]).sort((a, b) => a[0] - b[0]);
    assert.deepEqual([xs[0][0], xs.at(-1)[1]], [walk.bounds.l, walk.bounds.r]);
    for (let i = 1; i < xs.length; i += 1) assert.equal(xs[i][0], xs[i - 1][1], 'no gaps');
    for (const p of floor) assert.deepEqual([p.y1, p.y2], [winterWalkFloorAt(p.x1), winterWalkFloorAt(p.x2)], p.id);
    // Cleops' feet: y 623 at x 84 (Winter Walk2), y 603 at x 2092 (Winter Walk3).
    assert.ok(Math.abs(winterWalkFloorAt(84 - 3000) - (623 - 700)) <= 4);
    assert.ok(Math.abs(winterWalkFloorAt(2092 - 3000) - (603 - 700)) <= 2);
    const [first] = routeCandidates(walk, 'surface');
    assert.deepEqual([first.x + walk.bounds.l, first.y + walk.bounds.t], [WINTER_WALK_START.x, WINTER_WALK_START.y]);
  });

  it('starts beside the campfire with the teepee just past it (8417912672)', () => {
    const fire = walk.layers.find((l) => l.id === 'middleground').decos.find((d) => d.id === 'campfire');
    assert.equal(fire.sprite, 'juju_grandma_campfire_01a_al1');
    assert.equal(fire.animated, true);
    assert.equal(fire.x, WINTER_WALK_CAMP.fire);
    assert.ok(fire.x > WINTER_WALK_START.x && fire.x - WINTER_WALK_START.x < 200 && WINTER_WALK_CAMP.tent > fire.x);
    assert.ok(decos.some((d) => d.sprite === 'juju_grandma_tent_01a_al1' && Math.abs(d.x + walk.bounds.l - WINTER_WALK_CAMP.tent) <= 2));
  });

  it('G472: five big icicles hang where the picture has them and land where Cleops\' pictures show them', () => {
    assert.deepEqual(WINTER_WALK_ICICLES.map((ic) => ic.id), [1, 2, 3, 4, 5].map((i) => `walk_icicle_${i}`));
    for (const ic of WINTER_WALK_ICICLES) {
      const d = byId(ic.id);
      assert.equal(d?.sprite, 'icicle_1b_al1', ic.id);
      assert.ok(Math.abs(d.x + walk.bounds.l - ic.x) <= 2, `${ic.id} x`);
      assert.ok(d.y + walk.bounds.t - d.h <= walk.bounds.t, `${ic.id} hangs from above the view`);
      // Down: its cap 18 px over the walk line, the line inside the cap, standing in the snow.
      const cap = d.y - d.h + ic.drop + walk.bounds.t;
      assert.ok(Math.abs(ic.stand.y - cap - 18) <= 1);
      assert.ok(ic.stand.x2 - ic.stand.x1 < d.w && ic.stand.x1 < ic.x && ic.stand.x2 > ic.x);
      assert.ok(ic.stand.y < winterWalkFloorAt(ic.x), `${ic.id} stands over the floor`);
    }
  });

  it('the far three stand short, middle, tall (Cleops\' Winter Walk8), each one hop, and the way home pays on them', () => {
    const [a, b, c] = WINTER_WALK_PILLARS;
    assert.ok(a.top > b.top && b.top > c.top);
    assert.ok(winterWalkFloorAt(a.x) - a.top <= 136 && a.top - b.top <= 136 && b.top - c.top <= 136);
    for (const [i, p] of WINTER_WALK_PILLARS.entries()) {
      assert.deepEqual([top(`plat_ww_pillar_${i + 1}`).x1, top(`plat_ww_pillar_${i + 1}`).y1], [p.x - p.half, p.top]);
      assert.equal(byId(p.id)?.sprite, 'icicle_1b_al1', p.id);
      // Austin 2026-12-29: laid out hanging from the overhang (mackenzie's picture), they drop to stand in the snow on the way home.
      assert.ok(byId(p.id).y < 300, `${p.id} hangs`);
      assert.ok(byId(p.id).y + p.drop > 700 && byId(p.id).y + p.drop < 900, `${p.id} stands with its point in the snow`);
      assert.equal(WINTER_WALK_PILLAR_PLATFORM(i), `plat_ww_pillar_${i + 1}`);
    }
    // On the way out the pillars hang: the one mote the route puts on the first one's cap floats there, a jump off the floor.
    const out = routeCandidates(walk, 'surface');
    const outPicks = [0, 1, 2, 3, 4, 5].map((i) => out[Math.round((0.12 + 0.72 * (i / 5)) * (out.length - 1))].id);
    for (const id of outPicks.filter((id) => id.startsWith('plat_ww_pillar'))) assert.equal(id, 'plat_ww_pillar_1');
    assert.ok(winterWalkFloorAt(a.x) - a.top <= 136);
    const ret = routeCandidates(walk, 'return');
    assert.ok(ret[0].id.startsWith('plat_ww_floor'), `the homeward leg starts on the floor, not on ${ret[0].id}`);
    assert.ok(ret[0].x + walk.bounds.l > WINTER_WALK_PASSAGE.x, 'past the big block');
    const picks = [0, 1, 2].map((i) => ret[Math.round((0.12 + 0.72 * (i / 2)) * (ret.length - 1))]);
    assert.deepEqual(picks.map((r) => r.id), ['plat_ww_pillar_1', 'plat_ww_pillar_2', 'plat_ww_pillar_3']);
    // The way home leaves from the blizzard, past the tall pillar.
    assert.ok(ret.at(-1).x + walk.bounds.l > c.x + c.half);
  });

  it('with the icicles down, every ledge, icicle and pillar is reached on the remake\'s jump, and nothing strands you (reach graph)', () => {
    const street = { ...walk, layers: [], platforms: [...walk.platforms] };
    WINTER_WALK_ICICLES.forEach((ic, i) => street.platforms.push({ id: `plat_ww_fallen_icicle_${i + 1}`, x1: ic.stand.x1, y1: ic.stand.y, x2: ic.stand.x2, y2: ic.stand.y, pc_perm: -1 }));
    const res = reachStreet(street, [{ x: WINTER_WALK_START.x, y: WINTER_WALK_START.y - 4, from: 'start' }]);
    assert.ok(res.arrivals.every((a) => a.stands));
    assert.deepEqual(res.traps, []);
    for (const p of street.platforms) assert.ok(res.surfaces.filter((x) => x.line === p.id).some((x) => x.reached), p.id);
    // And without them the ledges are out of reach: the icicles are the way up, as in the pictures.
    const bare = reachStreet({ ...walk, layers: [] }, [{ x: WINTER_WALK_START.x, y: WINTER_WALK_START.y - 4, from: 'start' }]);
    for (const l of WINTER_WALK_LEDGES) assert.ok(!bare.surfaces.filter((x) => x.line === l.id).some((x) => x.reached), l.id);
  });
});

describe('Winter Haven measured from mackenzie\'s picture (js/winter-haven-art.js)', () => {
  const plats = haven.platforms;
  const top = (id) => plats.find((p) => p.id === id);
  const decos = haven.layers.flatMap((l) => l.decos);
  const byId = (id) => decos.find((d) => d.id === id);

  it('is built of Tiny Speck\'s own pieces, nothing drawn and nothing made: the picture\'s size, 1 to 1', () => {
    assert.deepEqual(HAVEN_LAYOUT.size, [1500, 900]);
    assert.deepEqual([haven.bounds.r - haven.bounds.l, haven.bounds.b - haven.bounds.t], HAVEN_LAYOUT.size);
    assert.equal(decos.length, HAVEN_LAYOUT.layers.reduce((n, l) => n + l.decos.length, 0) + 1, 'and the fourth pillar, hidden (I1055)');
    assert.ok(decos.length >= 120, `${decos.length} pieces`);
    for (const d of decos) {
      assert.ok(manifest.has(d.sprite), `${d.sprite}: one of Tiny Speck's own`);
      assert.equal(madeDecos[d.sprite], undefined, `${d.sprite} is not a made piece`);
    }
    assert.ok(!decos.some((d) => /^gz_ai_/.test(d.sprite)), 'G922\'s made trees are gone');
    for (const l of haven.layers) assert.ok(!l.drawn && !l.graphics, `${l.id}: no drawn layer`);
    // The ladder comes out of the picture at its own size (ladder_tilt_wood_1, 60 wide).
    const ladder = decos.find((d) => d.sprite === 'ladder_tilt_wood_1');
    assert.ok(ladder && Math.abs(ladder.x + haven.bounds.l - WINTER_HAVEN_LADDER.x) <= 4);
  });

  it('you arrive on the boardwalk at the left (players\' feet in Cleops\' Winter Haven2, y 703)', () => {
    const [first] = routeCandidates(haven, 'haven');
    assert.equal(first.id, 'plat_wh_boardwalk_1');
    assert.equal(first.y + haven.bounds.t, WINTER_HAVEN_BOARDWALK_Y);
    assert.equal(WINTER_HAVEN_BOARDWALK_Y - haven.bounds.t, 703);
    assert.deepEqual([WINTER_HAVEN_BOARDWALK_BREAKS[0], WINTER_HAVEN_BOARDWALK_BREAKS.at(-1)], [haven.bounds.l, haven.bounds.r], 'wall to wall');
  });

  it('short, middle, short as you arrive (Lily Linguistic\'s recording; Cleops\' Winter Haven3 has a player on the tall one)', () => {
    const [a, b, c] = WINTER_HAVEN_PILLARS;
    assert.ok(b.top < a.top && a.top === c.top);
    for (const [i, p] of WINTER_HAVEN_PILLARS.entries()) {
      const pl = top(`plat_wh_pillar_${i + 1}`);
      assert.deepEqual([pl.x1, pl.x2, pl.y1], [p.x - p.half, p.x + p.half, p.top]);
      // Over its own icicle, stood in its drums.
      const d = byId(p.id);
      assert.ok(d && /^icicle_1[ab]_al1$/.test(d.sprite), p.id);
      assert.ok(Math.abs(d.x + haven.bounds.l - p.x) <= 4, `${p.id} x`);
    }
    // The tall one's icicle and cap are raised together.
    const artTop = (id) => byId(id).y - byId(id).h;
    assert.ok(artTop('haven_pillar_2') < artTop('haven_pillar_1') - 100);
    assert.ok(byId('haven_pillar_2_cap'));
    // Ceiling pipes (W266) are the picture's platform_pipe_1, stood on end.
    for (const id of ['haven_ceil_pipe_1', 'haven_ceil_pipe_2']) assert.equal(byId(id)?.sprite, 'platform_pipe_1', id);
  });

  it('every pillar and the exit are reached from the boardwalk on the remake\'s jump, and nothing strands you (reach graph)', () => {
    const l = haven.bounds.l;
    const res = reachStreet(haven, [{ x: l + 250, y: WINTER_HAVEN_BOARDWALK_Y - 4, from: 'left' }]);
    assert.ok(res.arrivals.every((x) => x.stands));
    assert.deepEqual(res.traps, []);
    for (const p of plats) assert.ok(res.surfaces.filter((x) => x.line === p.id).some((x) => x.reached), p.id);
    // Each rise is one jump (the remake reaches about 137 px).
    const [a, b] = WINTER_HAVEN_PILLARS;
    assert.ok(WINTER_HAVEN_BOARDWALK_Y - a.top <= 136 && a.top - b.top <= 136);
  });

  it('the EXIT ladder\'s landing is the highest platform (the route puts the exit there), and a ladder climbs to it from the boardwalk', () => {
    const route = routeCandidates(haven, 'haven');
    assert.equal(route.at(-1).id, 'plat_wh_landing');
    assert.equal(top('plat_wh_landing').y1, WINTER_HAVEN_LANDING.y);
    const [ladder] = haven.ladders;
    assert.deepEqual(ladder, { ...WINTER_HAVEN_LADDER });
    assert.equal(ladder.y, WINTER_HAVEN_BOARDWALK_Y);
    assert.ok(Math.abs(ladder.y - ladder.h - WINTER_HAVEN_LANDING.y) <= 24);
    assert.ok(ladder.x > WINTER_HAVEN_LANDING.x1 && ladder.x < WINTER_HAVEN_LANDING.x2);
    // The sign's word over the plank, inside the street.
    assert.equal(WINTER_HAVEN_EXIT_SIGN.text, 'EXIT');
    assert.ok(WINTER_HAVEN_EXIT_SIGN.y < WINTER_HAVEN_LANDING.y && WINTER_HAVEN_EXIT_SIGN.y > haven.bounds.t);
  });

  it('says what the pillars do and what is not built', () => {
    assert.match(haven.why.notBuilt, /icicles on the branches lie/);
    assert.match(haven.why.pillars, /WlAMZpSGPgQ/);
  });
});

describe('copy', () => {
  it('player-facing strings have no em-dashes', () => {
    for (const s of [walk, haven]) {
      assert.doesNotMatch(s.label, /—/);
      assert.doesNotMatch(JSON.stringify(s.why), /—/);
    }
    assert.doesNotMatch(readFileSync(join(pub, 'js/winter-walk-streets.js'), 'utf8'), /—/);
  });
});

describe('G962: the passage to Winter Haven is the oval past the big block (recording 2Xko9Hy-cLE 1:32-1:34)', () => {
  const ledge = WINTER_WALK_LEDGES.find((l) => l.id === 'plat_ww_block_ledge');
  const TOUCH = 62; // game.js updateWinterWalk: the feet within 62 of the portal point
  /** Closest the feet come to the passage on a run-and-jump (or a walk off) from x, y. */
  const closest = (x, y, vy) => {
    let best = Infinity;
    for (let f = 0; f < 140; f += 1) {
      x += WALK_MAX;
      vy += GRAVITY;
      y += vy;
      best = Math.min(best, Math.hypot(x - WINTER_WALK_PASSAGE.x, y - WINTER_WALK_PASSAGE.y));
    }
    return best;
  };

  it('hangs in the air where every picture has its oval (x 4670, y 30-135), right of the block\'s ledge', () => {
    assert.ok(Math.abs(WINTER_WALK_PASSAGE.x - walk.bounds.l - 4670) <= 12);
    // game.js draws the oval 92 x 120 with its bottom 16 over the point (root 2 under it): its middle.
    const mid = WINTER_WALK_PASSAGE.y + 2 - 16 - 60 - walk.bounds.t;
    assert.ok(mid > 30 && mid < 135 && Math.abs(mid - 82) <= 20, `the oval's middle at ${mid}`);
    assert.ok(WINTER_WALK_PASSAGE.x > ledge.x2 && WINTER_WALK_PASSAGE.x - ledge.x2 < 150);
    for (const q of walk.platforms) {
      if (q.x1 <= WINTER_WALK_PASSAGE.x && q.x2 >= WINTER_WALK_PASSAGE.x) assert.ok(q.y1 - WINTER_WALK_PASSAGE.y > 250, q.id);
    }
  });

  it('a running jump off the block\'s ledge reaches it (Lily\'s), a jump from the floor does not', () => {
    assert.ok(closest(ledge.x2 - 20, ledge.y, JUMP_SPEED) < TOUCH, 'run and jump off the ledge');
    const floorY = winterWalkFloorAt(WINTER_WALK_PASSAGE.x);
    const apex = floorY - (JUMP_SPEED * JUMP_SPEED) / (2 * GRAVITY);
    assert.ok(apex - WINTER_WALK_PASSAGE.y > TOUCH + 60, 'out of reach from the floor');
  });
});
