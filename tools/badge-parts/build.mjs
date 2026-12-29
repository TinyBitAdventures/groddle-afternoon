/**
 * #920 (Austin 2026-12-02): every part a "collect them all" badge counts, so the Badges window can
 * list each one with a tick or a circle. Writes public/js/badge-parts-data.js.
 *
 * Also every region's Completist: its streets (BADGE_HUB_STREETS, buildHubStreets below).
 *
 * Which badges: every group_count badge (inc_achievements.js: the number of distinct labels a
 * counter group holds) whose group has a closed set of parts the game can name, listed in GROUPS
 * below. The open-ended groups (streets visited, foods made, players talked to, project phases,
 * candy given...) and the secret badges get no list.
 *
 * Each part is the label the game counts (js/achievements.js applyAchievementProgress records it
 * in state.groups[group]) and the name a player reads. Nothing is typed by hand: every set comes
 * from the game's own data or Tiny Speck's, as each row says.
 *
 *   node tools/badge-parts/build.mjs           write the data module
 *   node tools/badge-parts/build.mjs --check   exit 1 when it is stale
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(here, '..', '..');
const pub = join(ROOT, 'public');
export const GSJS = join(ROOT, '..', 'glitch-GameServerJS');
export const OUT = join(pub, 'js', 'badge-parts-data.js');
const json = (rel) => JSON.parse(readFileSync(join(pub, rel), 'utf8'));
const mod = (name) => import(pathToFileURL(join(pub, 'js', name)).href);

/** items/<id>.js name_single (Tiny Speck's name for the item). */
function gsjsName(id) {
  const file = join(GSJS, 'items', `${id}.js`);
  if (!existsSync(file)) throw new Error(`badge-parts: no GSJS item ${id}`);
  const m = /^var name_single\s*=\s*"((?:[^"\\]|\\.)*)"/m.exec(readFileSync(file, 'utf8'));
  if (!m) throw new Error(`badge-parts: ${id} has no name_single`);
  return JSON.parse(`"${m[1]}"`);
}

const byName = (rows) => rows.sort((a, b) => a[1].localeCompare(b[1], 'en', { sensitivity: 'base' }) || a[0].localeCompare(b[0]));
const items = (ids, label = (id) => id) => byName([...new Set(ids)].map((id) => [label(id), gsjsName(id)]));

/** Each group's parts, [label, name], in the order the window lists them. */
export async function buildGroups() {
  const streets = json('assets/streets/index.json').streets;
  const ecology = json('assets/content/street-ecology.json');
  const recipes = json('assets/content/recipes.json');
  const groups = {};

  // Fox Tourist: npc_fox.js:360 counts fox_hubs brushed_in_<hub> where the fox was brushed. The
  // preserves are the streets whose archived items hold a Fox Ranger (street-ecology.json wildlife).
  const preserveHubs = new Map();
  for (const [tsid, row] of Object.entries(ecology.wildlife || {})) {
    if (!(Number(row?.npc_fox_ranger) > 0)) continue;
    const s = streets[tsid];
    if (s?.hubId) preserveHubs.set(String(s.hubId), s.hubName || `Region ${s.hubId}`);
  }
  groups.fox_hubs = byName([...preserveHubs].map(([hub, name]) => [`brushed_in_${hub}`, name]));

  // Domestic Completist: construction_tool.js:314 counts furniture_made:<output> for every piece it
  // makes, and loomer.js:314 counts its Rug (recipe 296) as furniture_made:furniture_rug. Pieces with
  // no GSJS item (the remake's made Trophy Case, bag_trophycase_made) were never Tiny Speck's parts.
  const furniture = [];
  for (const r of Object.values(recipes)) {
    for (const o of r.outputs || []) {
      if (!existsSync(join(GSJS, 'items', `${o.classTsid}.js`))) continue;
      if (r.tool === 'construction_tool') furniture.push(o.classTsid);
      if (r.tool === 'loomer' && /^furniture_/.test(o.classTsid)) furniture.push(o.classTsid);
    }
  }
  groups.furniture_made = items(furniture);

  // Better Homes and Gardens: furniture.js:48 counts upgraded:<class> when a piece takes a style;
  // the classes with a style a player can pick (js/furniture-upgrades-data.js, visible rows).
  const { FURNITURE_UPGRADES } = await mod('furniture-upgrades-data.js');
  groups.upgraded = items(Object.entries(FURNITURE_UPGRADES)
    .filter(([, f]) => Object.values(f.upgrades || {}).some((u) => u.visible)).map(([id]) => id));

  // Super-Sized Sycophant: shrines.js 159 counts emblems_acquired:<giant> (js/shrines.js GIANTS).
  const { GIANT_ICON_DATA } = await mod('giant-icons-data.js');
  const giants = Object.entries(GIANT_ICON_DATA);
  groups.emblems_acquired = byName(giants.map(([giant, g]) => [giant, gsjsName(g.emblemClass)]));
  // Giant Lover: Iconize counts VERB:iconize:<emblem class>, one Icon per Giant.
  groups['VERB:iconize'] = byName(giants.map(([, g]) => [g.emblemClass, gsjsName(g.iconClass)]));

  // Member of Hi Society: hi_variants:<variant>, config_base.js hi_emote_variants and their names.
  const { HI_VARIANTS, HI_VARIANT_NAMES } = await mod('hi-signs.js');
  groups.hi_variants = HI_VARIANTS.map((v) => [v, HI_VARIANT_NAMES[v] || v]);

  // Pumpkin Carver: pumpkin.js:350 counts pumpkins_carved number_<face> for the face carved.
  const { PUMPKIN_FACES, carvedClass } = await mod('seasons.js');
  groups.pumpkins_carved = PUMPKIN_FACES.map((face) => [`number_${face}`, gsjsName(carvedClass(face))]);

  // Curious George: each machine assembled and taken apart (metalmaker.js:1386, 1016 and siblings).
  const { MACHINE_IDS } = await mod('machines.js');
  groups.machines_assembled = items(MACHINE_IDS);
  groups.machines_disassembled = items(MACHINE_IDS);

  // Haraiva Completist: streets_visited_in_hub_116:<street>, the hub map's streets the game has
  // (js/exploration.js availableHubStreets: the archive lost two of its 21).
  const { availableHubStreets } = await mod('exploration.js');
  groups.streets_visited_in_hub_116 = byName(availableHubStreets('116', streets).map((tsid) => [tsid, streets[tsid]?.label || tsid]));

  // The artifact and necklace badges: inc_artifacts.js 176 and 197 (js/artifacts.js).
  const { ARTIFACT_IDS, NECKLACE_IDS } = await mod('artifacts.js');
  groups.artifacts_made = items(ARTIFACT_IDS);
  groups.necklaces_made = items(NECKLACE_IDS);

  // The epic badges: inc_feats.js 58-69 counts epics_completed:<epic_id> once every Feat of the
  // epic is done (inc_data_feats_prod.js epic_id; js/solo-feats.js SOLO_FEATS in game_day order).
  // Epics have no names of their own: an epic reads as its first and last Feat.
  const { SOLO_FEATS } = await mod('solo-feats.js');
  const epics = new Map();
  for (const f of SOLO_FEATS) if (f.epic_id) (epics.get(f.epic_id) || epics.set(f.epic_id, []).get(f.epic_id)).push(f.title);
  groups.epics_completed = [...epics].map(([id, titles]) => [String(id), `${titles[0]} to ${titles.at(-1)} (${titles.length} Feats)`]);

  return groups;
}

/** I815: on a hub's street list, but a nameless stand-in of Tiny Speck's ("main street for hub 143"), so no street was lost. */
const NEVER_A_STREET = new Set(['GA9Q52R0V4F3VQ9']);

/**
 * hunt1203 (Austin 2026-12-03): every region's Completist lists its streets, like the parts above.
 * The hub Completists count `streets_visited_in_hub:number_<hub>` (a plain counter), and the streets
 * seen are kept in state.groups.streets_visited_in_hub_<hub> (js/exploration.js applyStreetVisit).
 * Listed: the streets the game can load that count (exploration.js availableHubStreets; seeing every
 * one tops the badge up, so it can always be earned), and `lost`, how many of the hub map's streets
 * (inc_data_maps_prod.js, js/hub-maps-data.js) the archive doesn't hold. Naraka (hub 40) is counted
 * by js/hell.js over its seven NARAKA_STREETS, so those are its list.
 */
export async function buildHubStreets(catalog) {
  const streets = json('assets/streets/index.json').streets;
  const { availableHubStreets } = await mod('exploration.js');
  const { HUB_MAP_STREETS } = await mod('hub-maps-data.js');
  const { NARAKA_STREETS } = await mod('hell.js');
  const hubs = new Set();
  for (const d of Object.values(catalog)) {
    for (const c of d.conditions || []) {
      const m = (c.type !== 'group_count' && c.group === 'streets_visited_in_hub' && /^number_(\d+)$/.exec(String(c.name || '')))
        || (c.type === 'group_count' && /^streets_visited_in_hub_(\d+)$/.exec(String(c.group || '')));
      if (m) hubs.add(m[1]);
    }
  }
  const out = {};
  for (const hub of [...hubs].sort((a, b) => Number(a) - Number(b))) {
    const list = hub === '40'
      ? NARAKA_STREETS.map((s) => [s.tsid, s.label])
      : availableHubStreets(hub, streets).map((tsid) => [tsid, streets[tsid]?.label || tsid]);
    if (!list.length) throw new Error(`badge-parts: no streets for hub ${hub}`);
    out[hub] = { lost: (HUB_MAP_STREETS[hub] || []).filter((tsid) => !streets[tsid] && !NEVER_A_STREET.has(tsid)).length, streets: byName(list) };
  }
  return out;
}

/** The badges the lists serve: group_count badges, not secret, with every group listed. */
export function partBadges(catalog, groups) {
  return Object.entries(catalog).filter(([, d]) => {
    const conds = d.conditions || [];
    return !d.isSecret && !d.is_secret && conds.length && conds.every((c) => c.type === 'group_count' && groups[c.group]);
  }).map(([id]) => id).sort();
}

export async function buildModule() {
  const groups = await buildGroups();
  const catalog = json('assets/content/achievements.json');
  const badges = partBadges(catalog.achievements || catalog, groups);
  const used = new Set(badges.flatMap((id) => ((catalog.achievements || catalog)[id].conditions || []).map((c) => c.group)));
  for (const g of Object.keys(groups)) if (!used.has(g)) throw new Error(`badge-parts: no badge counts group ${g}`);
  const hubStreets = await buildHubStreets(catalog.achievements || catalog);
  const rows = (list) => `Object.freeze([\n${list.map(([label, name]) => `    [${JSON.stringify(label)}, ${JSON.stringify(name)}],`).join('\n')}\n  ])`;
  return `/**
 * GENERATED by tools/badge-parts/build.mjs (--check): do not edit by hand.
 *
 * #920: every part a "collect them all" badge counts (a group_count condition's distinct labels),
 * as [label, name]: the label the game records in the save's state.groups[group], the name a
 * player reads. js/achievements.js achievementConditionParts lists them in the Badges window.
 */

/** The badges these lists serve. */
export const BADGE_PART_BADGES = Object.freeze(${JSON.stringify(badges)});

export const BADGE_PART_GROUPS = Object.freeze({
${Object.entries(groups).map(([g, list]) => `  ${JSON.stringify(g)}: ${rows(list)},`).join('\n')}
});

/**
 * hunt1203: each region Completist's streets by hub, [tsid, name], the ones the game can load that
 * count (seeing all of them earns it), and \`lost\`, how many of the region map's streets the archive
 * lost. js/achievements.js achievementConditionParts ticks them from state.groups.
 */
export const BADGE_HUB_STREETS = Object.freeze({
${Object.entries(hubStreets).map(([hub, h]) => `  ${JSON.stringify(hub)}: Object.freeze({ lost: ${h.lost}, streets: ${rows(h.streets).replace(/\n/g, '\n  ')} }),`).join('\n')}
});
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const text = await buildModule();
  if (process.argv.includes('--check')) {
    const now = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
    if (now !== text) {
      console.error('badge-parts: public/js/badge-parts-data.js is stale: run node tools/badge-parts/build.mjs');
      process.exit(1);
    }
    console.log('badge-parts: up to date');
  } else {
    writeFileSync(OUT, text);
    console.log(`badge-parts: wrote ${OUT.slice(ROOT.length + 1)}`);
  }
}
