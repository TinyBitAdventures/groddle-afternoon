/**
 * #1547 (Austin 2026-12-18): "One Tower costs table with How many? planner links", and the rest of a home's
 * costs in one place (tools/encyclopedia/cost-guides.mjs, two "How do I…" guides with tables):
 *  - /encyclopedia/how/tower-costs/ has a row per Tower project (the Tower, floors 3 to 9) with each material,
 *    the running total and the energy, read from js/home-tower.js TOWER_JOBS, and planner links for what a
 *    recipe makes (that floor, floors 1 to N, the whole Tower);
 *  - the Tower's floor pages link it, at their own row;
 *  - /encyclopedia/how/home-costs/ has the homes' prices, widening a house, a new floor, the street and back yard,
 *    and Group Halls with their upgrades, each from the game's own rules;
 *  - the pages are what the builder writes now (node tools/encyclopedia/build.mjs --check), so a changed
 *    TOWER_JOBS or price fails here until the pages are rebuilt.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TOWER_JOBS } from '../public/js/home-tower.js?v=18a7e37b';
import { HOME_LIMITS } from '../public/js/homes-catalog.js?v=4c14cf75';
import { floorBuildCost, wallExpandItems } from '../public/js/home-floors.js?v=69f44d77';
import { quoteYardExpansion } from '../public/js/home-cultivation.js?v=371c4eaa';
import { HOUSE_MAX, HOUSE_START, hallCosts, hallUpgradeCosts, houseWidenings, towerSteps, yardExpansions } from '../tools/encyclopedia/cost-guides.mjs';
import { GUIDES, checkGuides } from '../tools/encyclopedia/guides.mjs';

const spike = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(spike, 'public', rel), 'utf8');
const tower = read('encyclopedia/how/tower-costs/index.html');
const home = read('encyclopedia/how/home-costs/index.html');
const rows = (html, cls) => html.split(`cost-table ${cls}`)[1].split('</table>')[0];
const tbody = (html, cls) => rows(html, cls).split('<tbody>')[1].split('</tbody>')[0].split('<tr').slice(1);
const fmt = (n) => Number(n).toLocaleString('en-US');

/** TOWER_JOBS summed by hand: each project's items by class. */
const byHand = Object.entries(TOWER_JOBS).map(([id, def]) => {
  const items = {};
  for (const r of def.requirements) if (r.type === 'item') items[r.classId] = (items[r.classId] || 0) + r.num;
  return { id, items };
});

describe('#1547 Tower costs', () => {
  it('is a guide, after the others, with its own stylesheet', () => {
    const slugs = GUIDES.map((g) => g.slug);
    assert.deepEqual(slugs.slice(-2), ['tower-costs', 'home-costs']);
    assert.match(tower, /<h1>What does each Tower floor cost\?<\/h1>/);
    assert.match(tower, /<link rel="stylesheet" href="\.\.\/\.\.\/\.\.\/encyclopedia\/costs\.css\?v=[0-9a-f]{8}" \/>/);
    assert.ok(existsSync(join(spike, 'public/encyclopedia/costs.css')));
  });

  it('reads every project from TOWER_JOBS: the Tower, then floors 3 to 9', () => {
    const steps = towerSteps();
    assert.deepEqual(steps.map((s) => s.id), Object.keys(TOWER_JOBS));
    assert.deepEqual(steps.map((s) => s.floor), [0, 3, 4, 5, 6, 7, 8, 9]);
    for (const [i, s] of steps.entries()) assert.deepEqual(s.items, byHand[i].items, s.id);
    // Austin's numbers: the Tower is 20 Urth Blocks, 4 Girders, 16 Wall Segments, 200 Snails and a permit;
    // floor N is 20*(N-1) Urth Blocks and 4*(N-1) Girders, with 8 Wall Segments, 24 Snails and a permit flat.
    assert.deepEqual(steps[0].items, { grade_aa_earth_block: 20, general_building_permit: 1, snail: 200, girder: 4, wall_segment: 16 });
    for (const s of steps.slice(1)) {
      assert.equal(s.items.grade_aa_earth_block, 20 * (s.floor - 1), s.id);
      assert.equal(s.items.girder, 4 * (s.floor - 1), s.id);
      assert.equal(s.items.wall_segment, 8, s.id);
      assert.equal(s.items.snail, 24, s.id);
      assert.equal(s.items.general_building_permit, 1, s.id);
    }
    // Energy: each go's energy times the goes (the Tower 20 x 25 + 20 x 40).
    assert.equal(steps[0].energy, 20 * 25 + 20 * 40);
  });

  it('draws a row per project with each number and the running total, the made ones linking the planner', () => {
    const body = tbody(tower, 'cost-tower');
    assert.equal(body.length, Object.keys(TOWER_JOBS).length);
    const sum = {};
    for (const [i, row] of body.entries()) {
      const { id, items } = byHand[i];
      assert.ok(row.startsWith(` id="${id}"`), id);
      for (const [cls, n] of Object.entries(items)) {
        sum[cls] = (sum[cls] || 0) + n;
        if (cls === 'snail' || cls === 'general_building_permit') {
          // Bought, not made: plain numbers.
          assert.ok(row.includes(`>${fmt(n)}<span class="cost-sum"><span class="ency-sep">,</span> ${fmt(sum[cls])}</span>`), `${id} ${cls}`);
        } else {
          assert.ok(row.includes(`planner/?make=${cls}&amp;n=${n}"`), `${id}: ${cls} x${n} plans`);
          assert.ok(row.includes(`planner/?make=${cls}&amp;n=${sum[cls]}"`), `${id}: ${cls} so far ${sum[cls]} plans`);
        }
      }
      // The floor's "Plan this floor" and "Plan floors 1 to N": every made material at once.
      if (i) {
        const made = Object.entries(items).filter(([c]) => c !== 'snail' && c !== 'general_building_permit');
        assert.ok(row.includes(`planner/?make=${made.map(([c, n]) => `${c}:${n}`).join(',')}">Plan this floor</a>`), id);
      }
    }
    const foot = rows(tower, 'cost-tower').split('<tfoot>')[1];
    assert.match(foot, /Plan the whole Tower<\/a>/);
    assert.equal(sum.grade_aa_earth_block, 20 + 40 + 60 + 80 + 100 + 120 + 140 + 160);
    assert.ok(foot.includes(`n=${sum.grade_aa_earth_block}"`) || foot.includes(`grade_aa_earth_block:${sum.grade_aa_earth_block}`));
    // Plain words: no em dash, no en dash.
    assert.doesNotMatch(tower.split('<main')[1], /[—–]/);
  });

  it('the Tower and every floor page link the table at their own row', () => {
    for (const id of Object.keys(TOWER_JOBS)) {
      const page = read(`encyclopedia/feats/${id}/index.html`);
      assert.ok(page.includes(`href="../../../encyclopedia/how/tower-costs/#${id}">Tower costs</a>`), id);
      assert.ok(page.includes('href="../../../encyclopedia/how/tower-costs/">What does each Tower floor cost?</a>'), `${id}: How do I… link`);
    }
    assert.ok(read('encyclopedia/quests/build_a_tower/index.html').includes('encyclopedia/how/tower-costs/"'));
  });
});

describe('#1547 Home costs', () => {
  it('widening: every expansion from a new house to the widest, priced by wallExpandItems', () => {
    const w = houseWidenings();
    assert.equal(HOUSE_START, HOME_LIMITS.START_WALL_SEGMENTS - 2);
    assert.equal(w.length, HOME_LIMITS.MAX_WALL_SEGMENTS - HOME_LIMITS.START_WALL_SEGMENTS);
    for (const r of w) for (let f = 1; f <= HOME_LIMITS.MAX_FLOORS; f += 1) assert.deepEqual(r.byFloors[f - 1], wallExpandItems(f, r.wide - 1));
    // The row says the width as the game does (the end walls counted: "Your house is 8 wall segments wide").
    const body = tbody(home, 'cost-widen');
    assert.equal(body.length, w.length);
    assert.match(body[0], /<th scope="row">8 segments<\/th>/);
    assert.match(body.at(-1), /<th scope="row">20 segments<\/th>/);
  });

  it('a new floor: by width, floorBuildCost for the second and third floor', () => {
    const body = tbody(home, 'cost-floors');
    assert.equal(body.length, HOUSE_MAX - (HOME_LIMITS.MIN_WALL_SEGMENTS - 2) + 1);
    const at7 = body.find((r) => r.includes('>7 segments<'));
    const second = floorBuildCost(1, 5).items;
    assert.ok(at7.includes(`make=wall_segment&amp;n=${second.wall_segment}"`) && at7.includes('a new house'));
  });

  it('the street and back yard: every expansion the game quotes, with the totals', () => {
    const { front, back } = yardExpansions();
    assert.equal(front.length, (HOME_LIMITS.MAX_FRONTYARD_LEFT_SEGMENTS - HOME_LIMITS.START_FRONTYARD_LEFT_SEGMENTS) + (HOME_LIMITS.MAX_FRONTYARD_RIGHT_SEGMENTS - HOME_LIMITS.START_FRONTYARD_RIGHT_SEGMENTS));
    assert.equal(back.length, HOME_LIMITS.MAX_BACKYARD_SEGMENTS - HOME_LIMITS.START_BACKYARD_SEGMENTS);
    assert.equal(front[0], quoteYardExpansion({ yardLeft: 0, yardRight: 0 }, { imagination: 1e9 }, 'right').cost);
    assert.equal(back[0], HOME_LIMITS.BACKYARD_EXPAND_COSTS[0]);
    const foot = rows(home, 'cost-yard').split('<tfoot>')[1];
    assert.ok(foot.includes(`${fmt(front.reduce((a, b) => a + b, 0))} iMG`));
    assert.ok(foot.includes(`${fmt(back.reduce((a, b) => a + b, 0))} iMG`));
  });

  it('Group Halls and their upgrades: every lot and every upgrade, each phase linking its page', () => {
    const halls = hallCosts();
    assert.equal(tbody(home, 'cost-halls').length, halls.length);
    for (const h of halls) for (const ph of h.phases) assert.ok(home.includes(`encyclopedia/feats/${ph.classTsid}/"`), ph.classTsid);
    const ups = hallUpgradeCosts();
    assert.deepEqual(ups.map((u) => u.key), ['garden', 'mining', 'library']);
    assert.equal(tbody(home, 'cost-hallup').length, ups.length);
    assert.doesNotMatch(home.split('<main')[1], /[—–]/);
  });

  it('every fact the two guides state holds', () => {
    const d = { recipes: {}, entries: new Map(), items: new Map() };
    const mine = checkGuides(d).filter((f) => f.slug === 'tower-costs' || f.slug === 'home-costs');
    assert.deepEqual(mine, []);
  });
});

describe('#1547 the pages are current', () => {
  it('node tools/encyclopedia/build.mjs --check', () => {
    const run = spawnSync(process.execPath, [join(spike, 'tools/encyclopedia/build.mjs'), '--check'], { encoding: 'utf8', timeout: 300_000 });
    assert.equal(run.status, 0, run.stderr || run.stdout);
  });
});
