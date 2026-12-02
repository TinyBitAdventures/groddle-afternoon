/**
 * Group Hall upgrades (Austin 2026-12-02: "Let's build it"): once a group owns its hall, it builds the
 * hall up with group projects at the hall, a Community Garden first and then a Mining Area. Pure
 * data and rules (no Pixi, no DOM): features/street-jobs-feature.js runs them as projects (the
 * realtime server's projects.go kind "hallup"), features/group-hall-street-feature.js plans the hall
 * street from the level built, the realtime server shares the garden's plots (gardens.go) and the
 * rocks (objects.go) with the members on the street.
 *
 * What Tiny Speck said (reference for the shape; all of this is ours: inventions group-hall-upgrades):
 * - quests/quest.js 1866-1870: a job of type 4 is "Group Hall expansion!", its effect left empty.
 * - Tiny Speck's blog, 2011-06-01: Machine Rooms and Community Gardens are "public, shared versions
 *   of some of the things players will eventually be able to build as private locations in the
 *   still-to-come Group Halls".
 * - Stoot Barfield, quoted on the forums (players' quotes, glitch.com/forum, Wayback): "mining areas
 *   inside group halls are on the drawing board" (ideas/8178, 2011); work "mostly to support
 *   group-owned locations and building upgrading/customization", with "new kinds of projects for
 *   upgrades, different flexible house frames which can be extended" (general/10599).
 *
 * The projects (ours): each is one phase of the job classes Tiny Speck wrote for group halls
 * (catalog.halls.classes), at the halls' own divisor, so an upgrade costs about half a hall's build
 * and needs no claim currants and no clock:
 * - garden: job_group_ph4_01c "Plant and Certify" (Barnacle Talc, Peat, Urth Blocks, Fertilidust:
 *   the gardening one), then one crop bed on the hall street, its plots shared by the members as a
 *   public garden's are (js/shared-gardens.js).
 * - mining: job_group_ph1_02 "Lay the Turf" (Metal Rock, Urth Blocks, Barnacle Talc: the digging one),
 *   after the garden, then four rocks (two Metal, a Dullite, a Beryl) mined as any street's rocks are.
 * Who may build: whoever stands on the hall street, which is only the group's members (the hall's
 * gate). A hall left out of OPEN_HALL_STREETS has no street, so no upgrade.
 */

import { HALL_STREET_JOBS } from './group-hall-street.js?v=02d7f43e';

/** The upgrades in the order they are built (each needs the one before). */
export const HALL_UPGRADES = Object.freeze([
  Object.freeze({
    key: 'garden',
    level: 1,
    classTsid: 'job_group_ph4_01c',
    title: 'Plant a Community Garden',
    desc: "Plant a Community Garden beside your Group Hall: a crop bed every member can tend, as the public gardens are.",
    counts: Object.freeze({ garden: 1 }),
  }),
  Object.freeze({
    key: 'mining',
    level: 2,
    classTsid: 'job_group_ph1_02',
    title: 'Open a Mining Area',
    desc: "Open a Mining Area at your Group Hall: four rocks for the members to mine, as any street's rocks are.",
    counts: Object.freeze({ rock_metal_1: 2, rock_dullite_1: 1, rock_beryl_1: 1 }),
  }),
]);

/** The project id of hall `job`'s upgrade `key` ("hall692-garden"). */
export const hallUpgradeId = (job, key) => `hall${String(job)}-${key}`;

const UPGRADE_ID = /^hall(\d{1,6})-([a-z]+)$/;

/** { job, upgrade } of an upgrade's project id, or null. */
export function hallUpgradeOf(jobId) {
  const m = UPGRADE_ID.exec(String(jobId || ''));
  if (!m || !HALL_STREET_JOBS[m[1]]) return null;
  const upgrade = HALL_UPGRADES.find((u) => u.key === m[2]);
  return upgrade ? { job: m[1], upgrade } : null;
}

/**
 * The upgrade projects as catalog jobs (kind 'hallup'), offered on each built hall's street, for
 * js/street-jobs-mp.js mergeHalls and tools/build-realtime-projects.mjs.
 */
export function hallUpgradeJobs() {
  const out = {};
  for (const [job, hall] of Object.entries(HALL_STREET_JOBS)) {
    let after = '';
    for (const u of HALL_UPGRADES) {
      const id = hallUpgradeId(job, u.key);
      out[id] = {
        kind: 'hallup',
        street: hall.tsid,
        label: 'A Group Hall',
        hub: hall.hubName,
        hubId: hall.hubId,
        connecting: [hall.tsid],
        hall: job,
        upgrade: u.key,
        level: u.level,
        after,
        title: u.title,
        desc: u.desc,
        phases: [{ classTsid: u.classTsid, order: 1, delaySeconds: 0, label: u.title }],
      };
      after = id;
    }
  }
  return out;
}

/** How far hall `job` is built up: the upgrades done in order (`done(id)` true when finished). */
export function hallLevel(job, done) {
  let level = 0;
  for (const u of HALL_UPGRADES) {
    if (!done(hallUpgradeId(job, u.key))) break;
    level = u.level;
  }
  return level;
}

/** The ecology counts a hall street has at `level`: nothing at 0, the garden, then the rocks too. */
export function hallUpgradeCounts(level) {
  const counts = {};
  for (const u of HALL_UPGRADES) {
    if (u.level > level) break;
    for (const [cls, n] of Object.entries(u.counts)) counts[cls] = (counts[cls] || 0) + n;
  }
  return counts;
}

/** The option the server names a hall street's built upgrade by (projects.go upgradeOn): '' at 0. */
export const hallUpgradeOption = (level) => HALL_UPGRADES.find((u) => u.level === level)?.key || '';
