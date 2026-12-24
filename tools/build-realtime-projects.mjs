/**
 * Multiplayer street projects (G346): the street projects every player on a
 * street builds together, for the realtime server (groddle-afternoon-server
 * projects.go, go:embed data/projects.json). Written from the game's own
 * catalog (public/assets/content/street-jobs.json, build-street-jobs.mjs)
 * and the amounts js/street-jobs.js works out, so the Job Board and the
 * server never disagree about what a phase needs.
 *
 * What it carries, per playable street-building and street-upgrade job:
 *  - where it is offered (the board's streets: catalog.byStreet), the street
 *    it builds or upgrades, the streets its road opens from, and its phases
 *    in order with each one's delay (locations/inc_jobs.js in_order,
 *    delay_seconds);
 *  - per phase class: the requirements with the remake's amounts
 *    (soloNeed: ceil(num / divisor), at least 1), bucket and group
 *    (quest.js getCurrentReqGroup), base cost, type and item class; the
 *    class rewards, the performance rewards and their drop tables, and
 *    performance_percent / performance_cutoff (quest.js getWinners 1617-1633);
 *  - `built` on a street project every new world starts with built
 *    (job.builtFromStart, tools/street-jobs-built-from-start.json);
 *  - the drop tables (items/catalog_drop_tables.js, as the catalog has them)
 *    and each upgrade's option ids (the vote, quest.js getOptions);
 *  - for the featured street project (G656, projects_featured.go): each street
 *    and upgrade job's `label` and `hub` (the catalog's), `exempt` on a road
 *    every player counts as built (js/street-jobs.js isJobBuilt: a subway
 *    station's street, or a road from the starting street), and `names`, the
 *    public name of every street a job is offered on or opens from
 *    (assets/streets/index.json), for the Global chat's notices;
 *  - the open-road rule's world (root R11, G1075, js/open-roads.js; the
 *    server's openroads.go): `start`, the starter street; `roads`, every
 *    signpost and door road (assets/content/signpost-graph.json, locked
 *    doors left out); `free`, the ways every player can take that no
 *    closure holds (the Collision-triggered Teleporters). The featured
 *    project is picked only where the open world reaches.
 * Restorations (homes, kind 'restore', lane HOMES3): each worn-out
 * cultivation's project (catalog.restorations: its phases) with its classes at
 * divisor 1 (the source amounts, as solo's homes-feature restoreJob); the
 * server makes each home's project from the site's word on the owner's save
 * (home_projects.go), so there is no job row here, only the proto's phases.
 * Tower floors (G795, kind 'tower'): job_tower_floor_3..9 at divisor 1, from
 * the game's own js/home-tower.js TOWER_JOBS (towerFloorClass, the source's
 * quests/job_tower_floor_N.js field for field); the server makes each floor's
 * project from the site's word on the owner's save (home_projects.go).
 * Tower restorations (lane apttower, ours): each apartment tower's restoration (js/apartment-tower-restore.js),
 * a street upgrade with one option, offered on the tower's street and in its lobby.
 * Group halls (G331, kind 'hall', the catalog's `halls`) are, with what
 * claiming one costs (claim, currants at the remake's amount) and how many
 * minutes the claimed phase has (minutes).
 *
 * Run from the game repo root:
 *   node tools/build-realtime-projects.mjs           writes the server repo's data/projects.json
 *   node tools/build-realtime-projects.mjs --check   exits 1 when it is stale
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireServer, serverPath } from './repos.mjs';
import { TOWER_JOBS, towerFloorClass } from '../public/js/home-tower.js?v=18a7e37b';
import { cultivationDef } from '../public/js/home-cultivation.js?v=371c4eaa';
import { SOLO_DIVISOR, STREET_JOB_COOLDOWN_MS, WORK_UNIT_MS, jobDivisor, soloNeed } from '../public/js/street-jobs.js?v=3b80f664';
import { exemptForEveryone, freeWays } from '../public/js/open-roads.js?v=47e24943';
import { routeGraph } from '../public/js/street-graph.js?v=f8e1e050';
import { TELEPORTERS } from '../public/js/hidden-floors.js?v=f63cd83e';
import { WINTRY_PORTAL_TELEPORTERS } from '../public/js/wintry-portal.js?v=1437deda';
import { hallUpgradeJobs } from '../public/js/group-hall-upgrades.js?v=39c307d6';
import { TOWER_RESTORES, TOWER_RESTORE_CLASSES, towerRestoreJob, towerRestoreUpgrade } from '../public/js/apartment-tower-restore.js?v=f0ef2589';
import { UPKEEP_CLASSES, UPKEEP_IDS, UPKEEP_JOBS, upkeepJob, upkeepOffer } from '../public/js/upkeep.js?v=3b531a5b';
import { TREE_CLASSES, TREE_STREET, treeJob } from '../public/js/glitchmas-tree.js?v=82405fac';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const CATALOG = join(root, 'public/assets/content/street-jobs.json');
export const OUT_SERVER = serverPath('data', 'projects.json');
export const STREET_INDEX = join(root, 'public/assets/streets/index.json');
export const SIGNPOST_GRAPH = join(root, 'public/assets/content/signpost-graph.json');

/**
 * The open world's roads for the server (js/open-roads.js openWorld): signposts and doors as
 * street-graph.js routeGraph joins them, each street's list sorted, locked doors left out (keyed:
 * false, a new player holds no keys); and the free ways (open-roads.js freeWays).
 */
export function openRoadsData(graph = JSON.parse(readFileSync(SIGNPOST_GRAPH, 'utf8'))) {
  const built = routeGraph(graph);
  const roads = {};
  for (const from of Object.keys(built.graph).sort()) {
    const to = [...new Set(built.graph[from])].filter((t) => !built.locked.has(`${from}>${t}`)).sort();
    if (to.length) roads[from] = to;
  }
  const free = freeWays([...TELEPORTERS, ...WINTRY_PORTAL_TELEPORTERS]);
  for (const k of Object.keys(free)) free[k].sort();
  return { roads, free: Object.fromEntries(Object.entries(free).sort(([a], [b]) => a.localeCompare(b))) };
}

const whole = (v) => Math.max(0, Math.floor(Number(v) || 0));

/** One phase class as the server reads it, its amounts over divisor (soloNeed). */
function classRow(def, divisor) {
  const r = def.rewards || {};
  const perf = def.performance || {};
  return {
    reqs: def.requirements.map((q) => ({
      id: q.id,
      b: String(q.bucket || '1'),
      g: whole(q.group) || 1,
      type: q.type,
      ...(q.type === 'item' ? { c: q.classId } : {}),
      need: soloNeed(q.num, divisor),
      cost: whole(q.baseCost),
      ...(q.fixed ? { fixed: true } : {}), // G1375: a seasonal project's amount kept at every size (the Bulbs)
    })),
    rewards: {
      ...(r.xp ? { xp: r.xp } : {}),
      ...(r.currants ? { currants: r.currants } : {}),
      ...(r.mood ? { mood: r.mood } : {}),
      ...(r.energy ? { energy: r.energy } : {}),
      ...(r.favor?.length ? { favor: r.favor.map((f) => ({ giant: f.giant, points: f.points })) } : {}),
    },
    perf: {
      ...(perf.xp ? { xp: perf.xp } : {}),
      ...(perf.mood ? { mood: perf.mood } : {}),
      ...(perf.energy ? { energy: perf.energy } : {}),
      ...(perf.dropTables?.length ? { drops: [...perf.dropTables] } : {}),
    },
    pct: whole(def.performancePercent),
    cut: whole(def.performanceCutoff),
    ...(whole(def.performanceMinPercent) ? { minPct: whole(def.performanceMinPercent) } : {}),
  };
}

/** The server's table from the game's catalog. */
export function projectTable(catalog = JSON.parse(readFileSync(CATALOG, 'utf8')), index = JSON.parse(readFileSync(STREET_INDEX, 'utf8')), ways = openRoadsData()) {
  const jobs = {};
  const named = new Set();
  // js/open-roads.js exemptForEveryone: built for everyone (a road from the index's default street, a subway street).
  const start = String(index?.default || '');
  const classes = {};
  const offer = {};
  for (const [tsid, ids] of Object.entries(catalog.byStreet || {})) {
    for (const id of ids) (offer[id] ||= []).push(tsid);
  }
  const keep = Object.entries(catalog.jobs || {})
    .filter(([, job]) => job.kind === 'street' || job.kind === 'upgrade')
    .map(([id, job]) => [id, job, catalog.classes, offer[id]]);
  // Group halls (G331, multiplayer only): catalog.halls, offered on the one street each comes from.
  const halls = catalog.halls || {};
  for (const [id, job] of Object.entries(halls.jobs || {})) {
    if (job.kind === 'hall' && !job.blockers?.length) keep.push([id, job, halls.classes || {}, job.connecting]);
  }
  // A built hall's upgrades (js/group-hall-upgrades.js, ours: kind 'hallup'), offered on the hall's own street.
  for (const [id, job] of Object.entries(hallUpgradeJobs())) keep.push([id, job, halls.classes || {}, job.connecting]);
  // Lane apttower (ours): the apartment towers' restorations (js/apartment-tower-restore.js), street upgrades
  // offered on the tower's street and in its lobby, with their one option. Both are always in the table; the
  // server keeps each dormant until an administrator starts it from the console (apt_towers.go), no rebuild.
  const madeUpgrades = {};
  for (const r of Object.values(TOWER_RESTORES)) {
    if (catalog.jobs?.[r.jobId]) continue;
    keep.push([r.jobId, towerRestoreJob(r, { online: true }), TOWER_RESTORE_CLASSES, [r.street, r.lobby]]);
    madeUpgrades[r.street] = towerRestoreUpgrade(r);
  }
  // Lane upkeep (ours, js/upkeep.js): the cleanups, every one in the table; the server runs one at a time on its
  // schedule (upkeep.go) and keeps the rest off every board.
  for (const id of UPKEEP_IDS) keep.push([id, upkeepJob(id, { online: true }), UPKEEP_CLASSES, upkeepOffer(id)]);
  keep.sort(([a], [b]) => (Number(a) - Number(b)) || a.localeCompare(b));
  for (const [id, job, defs, offeredAt] of keep) {
    const divisor = jobDivisor(job);
    const phases = job.phases.map((p) => ({ c: p.classTsid, delay: whole(p.delaySeconds) }));
    if (!phases.length || phases.some((p) => !defs?.[p.c])) continue;
    const row = {
      kind: job.kind,
      street: job.street,
      offer: [...new Set(offeredAt || [])].sort(),
      phases,
    };
    if (job.kind === 'street') row.connecting = [...job.connecting];
    if (job.kind === 'upkeep') {
      // upkeep.go: which kind of cleanup (a tower on Saturdays, a street the other days), and its words.
      row.upkeep = UPKEEP_JOBS[id].kind;
      if (UPKEEP_JOBS[id].tower) row.of = UPKEEP_JOBS[id].tower;
      row.label = String(job.label);
      row.hub = String(job.hub);
      for (const t of [job.street, ...row.offer]) if (t) named.add(t);
    }
    if (job.kind === 'street' || job.kind === 'upgrade') {
      // G656: the featured street project's words (projects_featured.go).
      if (job.label) row.label = String(job.label);
      if (job.hub) row.hub = String(job.hub);
      if (exemptForEveryone(job, { starters: start ? [start] : [] })) row.exempt = true;
      for (const t of [job.street, ...(job.connecting || []), ...row.offer]) if (t) named.add(t);
    }
    // Built in every new world (tools/street-jobs-built-from-start.json; projects.go load marks it done).
    if (job.builtFromStart) row.built = true;
    // Lane apttower: an apartment tower's restoration, dormant on the server until an admin starts its tower (apt_towers.go).
    if (job.made === 'apttower' && job.tower) row.tower = String(job.tower);
    if (job.kind === 'upgrade') row.options = ((catalog.upgrades?.[job.street] || madeUpgrades[job.street])?.options || []).map((o) => String(o.id));
    if (job.kind === 'hallup') {
      // projects.go gate: the hall owned and the upgrade before it built; upgradeOn names the level by option.
      row.hall = job.hall;
      if (job.after) row.after = job.after;
      // The Library (js/group-hall-upgrades.js HALL_LIBRARY): beside the hall, so no level (projects.go upgradeOn).
      if (job.side) row.side = true;
      row.options = [job.upgrade];
    }
    if (job.kind === 'hall') {
      // quest.js claimJob 1297-1338: the claim's currants (the remake's amount, as every other requirement), and
      // the minutes the claimed phase has (duration, onJobTimeout 1356-1380).
      row.claim = (job.claim || []).filter((q) => q.type === 'currants').reduce((sum, q) => sum + soloNeed(q.num, divisor), 0);
      row.minutes = whole(job.duration);
    }
    jobs[id] = row;
    for (const p of phases) {
      const key = `${p.c}/${divisor}`;
      if (classes[key]) continue;
      classes[key] = classRow(defs[p.c], divisor);
    }
    row.divisor = divisor;
  }
  // Restorations: proto -> phases, and their classes at divisor 1.
  const restorations = {};
  for (const [proto, rest] of Object.entries(catalog.restorations || {}).sort(([a], [b]) => a.localeCompare(b))) {
    const phases = (rest.phases || []).map((p) => ({ c: p.classTsid, delay: whole(p.delaySeconds) }));
    if (!phases.length || phases.some((p) => !catalog.classes?.[p.c])) continue;
    // #883: the items the proto can come back as (quest.js doJobEffects type 5 choose_one): the server
    // picks one when a restoration finishes, so the site's copy, the visitors and the owner's game agree.
    const ends = [...(cultivationDef(proto)?.endItems || [])];
    restorations[proto] = ends.length ? { phases, ends } : { phases };
    for (const p of phases) {
      const key = `${p.c}/1`;
      if (!classes[key]) classes[key] = classRow(catalog.classes[p.c], 1);
    }
  }
  // G795: each Tower floor's class at divisor 1 (js/home-tower.js TOWER_JOBS).
  for (const id of Object.keys(TOWER_JOBS).sort()) {
    const def = towerFloorClass(id);
    if (def && !classes[`${id}/1`]) classes[`${id}/1`] = classRow(def, 1);
  }
  // G1375: the seasonal projects' templates (kind "season"; glitchmas_tree.go makes each year's from
  // its template at the season's opening, its amounts scaled then) and their classes at divisor 1.
  const tree = treeJob(1);
  const seasons = {
    glitchmas_tree: { kind: 'season', street: TREE_STREET, offer: [TREE_STREET], phases: tree.phases.map((p) => ({ c: p.classTsid, delay: p.delaySeconds })), divisor: 1, label: tree.title },
  };
  for (const [id, def] of Object.entries(TREE_CLASSES)) classes[`${id}/1`] = classRow(def, 1);
  const drops = {};
  for (const [id, table] of Object.entries(catalog.drops || {})) drops[id] = table.drops;
  const names = {};
  for (const t of [...named].sort()) {
    const g = t.startsWith('L') ? `G${t.slice(1)}` : t;
    const label = index?.streets?.[g]?.label;
    if (label) names[t] = String(label);
  }
  return {
    _doc: 'Generated by tools/build-realtime-projects.mjs from the game\'s public/assets/content/street-jobs.json (do not edit). jobs: street-building, street-upgrade and group hall projects (offer: the streets whose board offers it; a hall\'s claim currants and minutes); classes: "<phase class>/<divisor>" with the remake\'s amounts; restorations: a worn-out cultivation\'s phases (classes at divisor 1) and the items it can come back as (ends); job_tower_floor_3..9/1: a Tower floor\'s class (js/home-tower.js TOWER_JOBS); seasons: a seasonal project\'s template (the Glitchmas Tree, js/glitchmas-tree.js; glitchmas_tree.go makes each year\'s), its classes at divisor 1 (fixed: an amount kept at every size); drops: the performance drop tables; names: street tsid -> public name (the featured project\'s notices); start, roads (signposts and doors, locked doors left out) and free (teleporters): the open world the featured project must stand in (js/open-roads.js, openroads.go).',
    divisor: SOLO_DIVISOR,
    workUnitMs: WORK_UNIT_MS,
    cooldownMs: STREET_JOB_COOLDOWN_MS,
    jobs,
    classes,
    restorations,
    seasons,
    drops,
    names,
    start,
    roads: ways.roads,
    free: ways.free,
  };
}

export function projectJson(catalog) {
  const t = projectTable(catalog);
  // One job or class a line, so a diff of the generated file stays readable.
  const lines = [];
  lines.push(`{"_doc":${JSON.stringify(t._doc)},"divisor":${t.divisor},"workUnitMs":${t.workUnitMs},"cooldownMs":${t.cooldownMs},`);
  const block = (name, obj, last) => {
    const keys = Object.keys(obj);
    lines.push(`"${name}":{`);
    keys.forEach((k, i) => lines.push(`${JSON.stringify(k)}:${JSON.stringify(obj[k])}${i < keys.length - 1 ? ',' : ''}`));
    lines.push(`}${last ? '' : ','}`);
  };
  block('jobs', t.jobs);
  block('classes', t.classes);
  block('restorations', t.restorations);
  block('seasons', t.seasons);
  block('drops', t.drops);
  block('names', t.names);
  lines.push(`"start":${JSON.stringify(t.start)},`);
  block('roads', t.roads);
  block('free', t.free, true);
  lines.push('}');
  return `${lines.join('\n')}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  requireServer();
  const text = projectJson();
  if (process.argv.includes('--check')) {
    let have = '';
    try { have = readFileSync(OUT_SERVER, 'utf8'); } catch { /* missing */ }
    if (have !== text) {
      console.error(`${OUT_SERVER} is stale: run node tools/build-realtime-projects.mjs`);
      process.exit(1);
    }
    process.exit(0);
  }
  mkdirSync(dirname(OUT_SERVER), { recursive: true });
  writeFileSync(OUT_SERVER, text);
  const t = JSON.parse(text);
  console.log(`street projects: ${Object.keys(t.jobs).length} jobs, ${Object.keys(t.classes).length} phase classes, ${Object.keys(t.restorations).length} restorations, ${Object.keys(t.drops).length} drop tables`);
}
