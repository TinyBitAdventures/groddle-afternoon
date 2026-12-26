#!/usr/bin/env node
/**
 * What each coloured door key opens (report #1040, Austin 2026-12-06: the Keycutter Tonic seemed
 * pointless because nothing told a player what a key is for). Every door in the street data with a
 * `key_id` (key_id N opens door_key_N: players/inc_items.js has_key, locations/inc_locked_doors.js),
 * its street and where it leads, grouped per key into one "Opens:" line in plain words, written to
 * public/js/door-key-opens-data.js. The key's info card, the pack card, the Keycutter Tonic's key menu
 * (js/door-key-opens.js) and the Encyclopedia's key pages (tools/catalog/uses.mjs) read it.
 *
 * Doors come from public/assets/streets/*.json (build-street-navigation.mjs keeps `key_id`,
 * `connect` and `destinations` on each door; drawn doors only, js/doors.js visibleDoors). Nothing
 * here is typed by hand: a new keyed door in the street data changes the lines on the next build.
 *
 * Hidden doors (discovery puzzles stay puzzles): a door is "a hidden door", its street and
 * destination unnamed, when its street is on no road at all from the starter street (signposts and
 * doors over every road, built or not, every key held, the Collision-triggered Teleporters and the
 * party spaces' own way in), or when its street or destination is a hidden floor
 * (js/hidden-floors.js HIDDEN_FLOOR_TSIDS).
 *
 * Run from the game repo root:
 *   node tools/build-door-key-opens.mjs          (write)
 *   node tools/build-door-key-opens.mjs --check  (exit 1 when stale; tests/door-key-opens.test.js)
 */

import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { reachableStreets, streetGraph } from '../public/js/street-graph.js?v=f8e1e050';
import { freeWays } from '../public/js/open-roads.js?v=47e24943';
import { HIDDEN_FLOOR_TSIDS, TELEPORTERS } from '../public/js/hidden-floors.js?v=934688a5';
import { WINTRY_PORTAL_TELEPORTERS } from '../public/js/wintry-portal.js?v=1437deda';
import { PARTY_SPACES } from '../public/js/party-spaces.js?v=21d40d9d';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const outPath = join(pub, 'js', 'door-key-opens-data.js');
const KEYS = Array.from({ length: 12 }, (_, i) => i + 1);

const gTsid = (t) => {
  const s = String(t || '');
  return s.startsWith('L') ? `G${s.slice(1)}` : s;
};
/** A hub name as a place: "Jethimadh Tower: Base" reads "Jethimadh Tower". */
const hubShort = (hub) => String(hub || '').split(':')[0].trim();
/** " (Hub)" after a street, unless its name already says it. */
const hubParen = (label, hub) => {
  const h = hubShort(hub);
  return h && !String(label).includes(h) ? ` (${h})` : '';
};
/** "a", "a and b", "a, b and c". */
const andList = (xs) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

/** Every keyed door, with what the words need. */
export function keyedDoors({ streetsDir = join(pub, 'assets', 'streets') } = {}) {
  const read = (rel) => JSON.parse(readFileSync(join(pub, rel), 'utf8'));
  const index = read('assets/streets/index.json');
  const graphJson = read('assets/content/signpost-graph.json');
  const offMap = new Set(graphJson.offMap || []);
  const hidden = new Set(HIDDEN_FLOOR_TSIDS.map(gTsid));
  const free = freeWays([...TELEPORTERS, ...WINTRY_PORTAL_TELEPORTERS]);
  const starts = [index.default, ...Object.values(PARTY_SPACES).map((p) => p.streetTsid)].map(gTsid).filter(Boolean);
  const partyStreets = new Set(Object.values(PARTY_SPACES).map((p) => gTsid(p.streetTsid)));
  const reach = reachableStreets(streetGraph(graphJson), { starts, free, keyed: true });
  const info = (tsid) => {
    const t = gTsid(tsid);
    const row = index.streets[t] || {};
    return { tsid: t, label: row.label || t, hub: row.hubName || '', hubId: String(row.hubId || ''), room: offMap.has(t) };
  };
  const out = [];
  for (const file of readdirSync(streetsDir).filter((f) => /^G[A-Z0-9]+\.json$/.test(f)).sort()) {
    const street = JSON.parse(readFileSync(join(streetsDir, file), 'utf8'));
    const tsid = gTsid(street.tsid || file.slice(0, -5));
    for (const door of street.doors || []) {
      const key = Number(door?.key_id) || 0;
      if (!key || door.hidden) continue;
      const from = info(tsid);
      const row = { key, street: from.tsid, label: street.label || from.label, hub: from.hub, hubId: from.hubId, room: from.room, door: door.id || '' };
      const dests = (door.destinations || []).map((d) => gTsid(d?.street || d?.tsid)).filter(Boolean);
      if (dests.length) {
        // A random door (a tower basement's, report #959): the streets it picks from, by their region.
        const hubs = [...new Set(dests.map((t) => hubShort(info(t).hub)))];
        row.random = { count: dests.length, kind: hubs.length === 1 ? hubs[0] : '' };
        row.to = dests;
      } else if (door.connect?.street || door.connect?.tsid) {
        const to = info(door.connect.street || door.connect.tsid);
        row.to = [to.tsid];
        row.toLabel = door.connect.label || to.label;
        row.toHub = to.hub;
        row.toRoom = to.room;
        if (to.tsid === from.tsid) row.inside = true;
        if (partyStreets.has(from.tsid)) row.party = true;
      } else continue;
      row.hidden = !reach.has(from.tsid) || hidden.has(from.tsid) || row.to.some((t) => hidden.has(t));
      out.push(row);
    }
  }
  return out.sort((a, b) => a.key - b.key || a.label.localeCompare(b.label) || a.door.localeCompare(b.door));
}

/** One key's doors in words: the long line (info card, Encyclopedia) and the short one (key menu). */
export function opensWords(doors) {
  const shown = doors.filter((d) => !d.hidden);
  const hiddenN = doors.length - shown.length;
  const parts = [];
  const short = [];
  // Doors into the same place go together ("2 locked doors into Snool, from A and B").
  const groups = new Map();
  for (const d of shown) {
    const k = d.random ? `random:${d.street}` : d.inside ? `inside:${d.street}` : `to:${d.to[0]}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(d);
  }
  const place = (d) => `${d.label}${hubParen(d.label, d.hub)}`;
  // The key menu's short line names where the door leads; a room behind doors, or a room of the same
  // building, says where its door is ("Room 4 (Jethimadh Tower)").
  const shortTo = (d) => (d.toRoom || hubShort(d.toHub) === hubShort(d.hub) ? `${d.toLabel}${hubParen(d.toLabel, d.hub)}` : d.toLabel);
  for (const list of groups.values()) {
    const d = list[0];
    if (d.inside) {
      parts.push(d.party ? `a locked door inside the ${d.label} party space` : `a locked door inside ${place(d)}`);
      short.push(`a door inside ${d.label}`);
    } else if (d.random) {
      const where = d.random.kind ? `one of the ${d.random.count} ${d.random.kind} streets, at random` : 'a street picked at random';
      parts.push(`a locked door in ${place(d)}, down to ${where}`);
      short.push(d.random.kind ? `the ${d.random.kind}` : 'a street picked at random');
    } else {
      if (list.length === 1) parts.push(`a locked door in ${place(d)}, into ${d.toLabel}`);
      else parts.push(`${list.length} locked doors into ${d.toLabel}, from ${andList(list.map(place))}`);
      short.push(shortTo(d));
    }
  }
  if (hiddenN) {
    parts.push(hiddenN === 1 ? 'a hidden door' : `${hiddenN} hidden doors`);
    short.push(hiddenN === 1 ? 'a hidden door' : `${hiddenN} hidden doors`);
  }
  if (!parts.length) return null;
  const text = parts.length === 1 ? `Opens: ${parts[0]}.` : `Opens: ${parts.slice(0, -1).join('; ')}; and ${parts.at(-1)}.`;
  return { text, short: `Opens: ${andList(short)}` };
}

/** The Key Ring's row for one door: where it stands (with its region, for the Map) and where it leads. */
function doorNames(d) {
  const into = d.random ? (d.random.kind ? `The ${d.random.kind}` : 'A street picked at random') : d.toLabel;
  return { at: d.label, hub: hubShort(d.hub), hubId: d.hubId, into };
}

export function doorKeyOpensData(opts = {}) {
  const doors = keyedDoors(opts);
  const keys = {};
  for (const key of KEYS) {
    const mine = doors.filter((d) => d.key === key);
    const words = opensWords(mine);
    if (!words) continue;
    keys[key] = {
      ...words,
      doors: mine.map((d) => (d.hidden ? { street: d.street, hidden: true } : { street: d.street, to: d.to, ...doorNames(d) })),
    };
  }
  return keys;
}

export function doorKeyOpensModule(opts = {}) {
  const keys = doorKeyOpensData(opts);
  const rows = Object.entries(keys).map(([k, v]) => `  ${k}: Object.freeze(${JSON.stringify(v)}),`);
  return `// Generated by tools/build-door-key-opens.mjs from assets/streets/*.json: never edit by hand.
/**
 * What each door key opens (report #1040): { [key id]: { text, short, doors: [{ street, to, at, hub, hubId, into } | { street, hidden }] } }.
 * \`text\` is the "Opens:" line for the key's info card and Encyclopedia page, \`short\` the key menu's line.
 * A hidden door names neither its street nor where it leads. js/door-key-opens.js reads it.
 */
export const DOOR_KEY_OPENS = Object.freeze({
${rows.join('\n')}
});
`;
}

function main() {
  const text = doorKeyOpensModule();
  if (process.argv.includes('--check')) {
    const now = existsSync(outPath) ? readFileSync(outPath, 'utf8') : '';
    if (now !== text) {
      console.error(`${outPath} is stale: run node tools/build-door-key-opens.mjs`);
      process.exit(1);
    }
    console.log(`${outPath} is current`);
    return;
  }
  writeFileSync(outPath, text);
  console.log(`door key lines -> ${outPath}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
