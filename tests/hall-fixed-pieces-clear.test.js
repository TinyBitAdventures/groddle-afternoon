/**
 * Live v0.106.1 (2026-12-13, Group Meadows 1: halls 689 and 693): once the Library was built, the hall's
 * Charter stood over the Library Annex's left half. The Annex (about 387 px wide) stands centred on the
 * Bookcase's spot (js/group-hall-library.js libraryAnnexX), and meadow-1 had put the Bookcase 200 px from
 * the Charter (#1144), a gap picked when the 149 px Bookcase was all that stood there.
 *
 * Root: hand-placed spots checked only against the pieces that stood when they were picked, never against
 * the wider pieces that later go up on them. The guard: on every hall street, at every hall level and every
 * Library state, the fixed pieces players can't move stand clear of each other, GAP px apart:
 * the Charter, the Bookcase, the Library's build stage or Annex, the hall building (the hut, then the
 * clubhouse and the mansion), the signposts, the Giant's Request board and its seed, the shrine, and the
 * Community Garden's bed and the Mining Area's rocks where the layout pins them, or where the street's planner
 * puts them on a hall laid by hand (692, 697), as the game plans the street.
 * Allowed: the Bookcase in front of the build stage (it stands there while the Library is built), and the
 * Mining Area's rocks among themselves (one cluster).
 * What already stood too close on other halls when this guard came in (lane charterfix) moved in lane
 * annexangle (2026-12-13); one pair the planner puts on a hand-laid hall waits on the server's data (KNOWN).
 *
 * Run: node --test tests/hall-fixed-pieces-clear.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HALL_STREET_JOBS, hallUpgradePins } from '../public/js/group-hall-street.js?v=22ed396c';
import { BOOKCASE_ART, CHARTER_ART, HALL_BOOK_PLACES } from '../public/js/group-hall-books.js?v=2781a574';
import { bookcaseStands, libraryAnnexFor, libraryAnnexX } from '../public/js/group-hall-library.js?v=20bebcd8';
import { GOAL_PLACES_BY_HAND, SEED_KIND_IDS, SEED_PLOT_ART, SEED_READY, boardArt, goalPlacesFrom, seedArt } from '../public/js/hall-goals.js?v=839dbf8e';
import { HALL_SHRINE_DAIS_ART, HALL_SHRINE_SPOTS } from '../public/js/group-hall-shrine.js?v=67b64d35';
import { HALL_UPGRADES, hallStreetAt } from '../public/js/group-hall-upgrades.js?v=39c307d6';
import { ROCK_SHAPE_WIDTHS, planStreetPlacements, populationForStreet, setStreetEcologyCatalog, streetReservedSpots } from '../public/js/street-ecology.js?v=fe499c55';
import { hallStreetEcology } from '../public/js/group-hall-street.js?v=22ed396c';
import { hallUpgradeCounts } from '../public/js/group-hall-upgrades.js?v=39c307d6';
import { platformsScreen, streetWidth } from '../public/js/street-model.js?v=4ded635c';
import { creatureRequests, setCreatureEcology } from '../tools/build-realtime-objects.mjs';

const root = join(import.meta.dirname, '..');
const rawStreet = (job) => JSON.parse(readFileSync(join(root, `public/assets/streets/${HALL_STREET_JOBS[job].tsid}.json`), 'utf8'));
const catalog = JSON.parse(readFileSync(join(root, 'public/assets/content/street-ecology.json'), 'utf8'));
setStreetEcologyCatalog(catalog);
setCreatureEcology(catalog);

/** A hall laid by hand (692, 697) pins no bed or rocks: the street's planner places them, as the game plans the street. */
function plannedBedsAndRocks(job, street) {
  const tsid = HALL_STREET_JOBS[job].tsid;
  const pop = populationForStreet(tsid, hallStreetEcology(tsid, hallUpgradeCounts(street.hallLevel ?? 0)), {});
  return planStreetPlacements(platformsScreen(street), creatureRequests(pop, street, catalog), { worldW: streetWidth(street), seed: tsid, reserved: streetReservedSpots(street) }).groups;
}

/** The least room between two fixed pieces, px. */
const GAP = 24;
/** A signpost's room (js/group-hall-board.js SIGNPOST_W: its posts and the arms' reach). */
const SIGNPOST_W = 160;
/** The Community Garden's bed and its crops (street-ecology.js PLACEMENT_FOOTPRINTS.gardens). */
const GARDEN_W = 280;
/** The request's seed grown into a trant: its widest full-grown frame. */
const SEED_W = Math.max(SEED_PLOT_ART.w, ...SEED_KIND_IDS.map((k) => seedArt(SEED_READY, k).w));
/** The Mining Area's rocks in their pinned order (two Metal, a Dullite, a Beryl). */
const MINE_ROCKS = Object.entries(HALL_UPGRADES.find((u) => u.key === 'mining')?.counts || {}).flatMap(([cls, n]) => Array(n).fill(cls));
const rockW = (i, shape) => ROCK_SHAPE_WIDTHS[MINE_ROCKS[i]]?.[shape] || Math.max(...Object.values(ROCK_SHAPE_WIDTHS).flat());

const span = (what, x, w, y) => ({ what, l: Math.round(x - w / 2), r: Math.round(x + w / 2), ...(Number.isFinite(y) ? { y } : {}) });
/** Pieces this far apart in height stand on different tiers (a signpost up a stair, a rock on the ground below). */
const TIER = 200;

/** PURE: the fixed pieces on hall `job`'s street at `level` with the Library at `library` (null, 'build', 'built'). */
function fixedPieces(job, level, library) {
  const street = hallStreetAt(structuredClone(rawStreet(job)), level);
  const B = street.bounds;
  const place = HALL_BOOK_PLACES[job];
  const out = [span('charter', place.charter.x, CHARTER_ART.w)];
  if (bookcaseStands(library)) out.push(span('bookcase', place.bookcase.x, BOOKCASE_ART.w));
  const look = libraryAnnexFor(job, library);
  if (look) out.push(span(look.key === 'stage' ? 'stage' : 'annex', libraryAnnexX(place.bookcase.x), look.w));
  // The hall building: the hut (a deco, its door narrower) at level 0, then the building that is its door.
  if (level === 0) {
    const hut = street.layers.find((l) => l.name === 'middleground')?.decos?.find((d) => d.id === 'deco_group_hall_hut');
    assert.ok(hut, `hall ${job}: the hut stands at level 0`);
    out.push(span('hall', hut.x, hut.w));
  } else {
    const door = (street.doors || []).find((d) => d.id === 'door_group_hall_room');
    assert.ok(door, `hall ${job}: the hall building at level ${level}`);
    out.push(span('hall', B.l + Number(door.x), Number(door.w)));
  }
  for (const s of street.signposts || []) out.push(span('signpost', Number(s.x), SIGNPOST_W, Number(s.y)));
  const goals = GOAL_PLACES_BY_HAND[job] || goalPlacesFrom(HALL_STREET_JOBS[job].layout);
  if (goals?.board) out.push(span('request', goals.board.x, boardArt(0, 1).w));
  if (goals?.seed) out.push(span('seed', goals.seed.x, SEED_W));
  if (HALL_SHRINE_SPOTS[job]) out.push(span('shrine', HALL_SHRINE_SPOTS[job].x, HALL_SHRINE_DAIS_ART.w));
  const pins = hallUpgradePins(job);
  if (pins && level >= 1) for (const g of pins.gardenBeds) out.push(span('garden', B.l + g.x, Math.max(GARDEN_W, (Number(g.cols) || 4) * 50)));
  if (pins && level >= 2) pins.rockSpots.forEach(([x, , shape], i) => out.push(span(`rock${i}`, B.l + x, rockW(i, shape))));
  if (!pins) {
    const planned = plannedBedsAndRocks(job, { ...street, hallLevel: level });
    for (const g of planned.gardens || []) out.push(span('garden', B.l + g.x, GARDEN_W, B.t + g.y));
    (planned.rocks || []).forEach((r, i) => out.push(span(`rock${i}`, B.l + r.x, Math.max(...Object.values(ROCK_SHAPE_WIDTHS).flat()), B.t + r.y)));
  }
  return out;
}

const ALLOWED = [['bookcase', 'stage']];

/**
 * Lane annexangle (2026-12-13): what stood too close when this guard came in (lane charterfix) has
 * moved. The Library (421 to 429 px since art job 31 drew it at the hall's angle) on Bookcases picked for the 149 px
 * Bookcase reached over the clubhouse's or the mansion's side on eight halls: the Bookcases moved (group-hall-books.js
 * for 692 and 697, group-hall-template.js for the templates: forest-2's down to the slope's foot below the hall). The
 * Giant's Request board stood 17 px from the charter (220 px apart, now 232: HALL_REQUEST_FROM_CHARTER). The seed's
 * full-grown crown (318 px) stood over the Community Garden's bed: each template names its seed's spot; 692's and
 * 697's by hand clear of the beds and rocks their planner puts down (697's request board and charter 20-30 px with
 * them). 694's charter 10 px further from the mansion.
 */
/**
 * #1432 pinned Archimedes Acres's (692) and Doon Way's (697) Community Garden bed and Mining Area
 * rocks on flat, clear runs (and regenerated the realtime server's gardens.json and objects.json),
 * retiring the last KNOWN crowding pair (`692: ['garden x shrine']`).
 */
const KNOWN = Object.freeze({});
const pairKey = (a, b) => [a, b].map((w) => w.replace(/^rock\d+$/, 'rock')).sort().join(' x ');

const allowed = (a, b) => (a.startsWith('rock') && b.startsWith('rock')) || ALLOWED.some(([p, q]) => (a === p && b === q) || (a === q && b === p));

/** PURE: every pair of pieces closer than GAP: [{ key: 'annex x charter', text: 'charter[-1596..-1403] x annex[-1492..-1107] by 113' }, ...]. */
function crowded(pieces) {
  const out = [];
  for (let i = 0; i < pieces.length; i += 1) {
    for (let j = i + 1; j < pieces.length; j += 1) {
      const [a, b] = [pieces[i], pieces[j]];
      if (allowed(a.what, b.what)) continue;
      if (Number.isFinite(a.y) && Number.isFinite(b.y) && Math.abs(a.y - b.y) > TIER) continue;
      const gap = Math.max(a.l, b.l) - Math.min(a.r, b.r);
      if (gap < GAP) out.push({ key: pairKey(a.what, b.what), text: `${a.what}[${a.l}..${a.r}] x ${b.what}[${b.l}..${b.r}] by ${GAP - gap}` });
    }
  }
  return out;
}

const JOBS = Object.keys(HALL_BOOK_PLACES).filter((j) => HALL_STREET_JOBS[j]).sort();

describe('the fixed pieces on every hall street stand clear of each other', () => {
  it('covers every hall with a Bookcase and charter', () => {
    assert.equal(JOBS.length, 10);
  });
  for (const job of JOBS) {
    it(`hall ${job} (${HALL_STREET_JOBS[job].lotName}): at every level and Library state`, () => {
      const bad = [];
      const seen = new Set();
      for (const level of [0, 1, 2]) {
        for (const library of [null, 'build', 'built']) {
          for (const c of crowded(fixedPieces(job, level, library))) {
            seen.add(c.key);
            if (!(KNOWN[job] || []).includes(c.key)) bad.push(`level ${level}, Library ${library || 'none'}: ${c.text}`);
          }
        }
      }
      assert.deepEqual(bad, [], `hall ${job}: pieces closer than ${GAP} px`);
      assert.deepEqual((KNOWN[job] || []).filter((k) => !seen.has(k)), [], `hall ${job}: no longer crowded, take it off KNOWN`);
    });
  }

  it('the Charter keeps clear of the Annex on Group Meadows 1 (689, 693: the live report)', () => {
    for (const job of ['689', '693']) {
      const pieces = fixedPieces(job, 2, 'built');
      const charter = pieces.find((p) => p.what === 'charter');
      const annex = pieces.find((p) => p.what === 'annex');
      const gap = Math.max(charter.l, annex.l) - Math.min(charter.r, annex.r);
      assert.ok(gap >= GAP, `hall ${job}: Charter ${charter.l}..${charter.r}, Annex ${annex.l}..${annex.r}`);
    }
  });
});
