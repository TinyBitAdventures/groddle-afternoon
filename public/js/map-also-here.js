/**
 * I343 (ours): "Also here:" on the arrival card's Home to: list, the places a street's doors lead to that
 * the list never named: a Subway station, a Bureaucratic Hall, apartments. Glitch's list (location.js
 * getLoadingInfo) had vendors, shrines, animals, trees, rocks, gardens and houses. Fox preserves, Dino
 * doors and hidden rooms are not named: they are for finding.
 * The names come from the lists the Subway, the halls and the apartments already keep. PURE.
 */
import { SUBWAY_LINE } from './subway-line.js?v=d74b3ee0';
import { BOG_APARTMENT_BUILDINGS } from './bog-apartments.js?v=6451e660';
import { TOWER_RESTORES } from './apartment-tower-restore.js?v=f0ef2589';

/** A street's G and L names are one street. */
const bare = (tsid) => String(tsid || '').slice(1);

/**
 * A street's places, in the line's order. `to` is the street behind the door, for the caller to ask whether it is open.
 * @param {string} tsid
 * @param {{ halls?: ReadonlyArray<{ street: string, label: string, tsid: string }> }} [lists] halls: bureaucratic-halls-feature HALL_DOORS
 * @returns {{ kind: 'subway'|'hall'|'apartments', words: string, to: string }[]}
 */
export function alsoHerePlaces(tsid, { halls = [] } = {}) {
  const id = bare(tsid);
  if (!id) return [];
  const out = [];
  const station = SUBWAY_LINE.stations.find((s) => bare(s.surfaceStreetTsid) === id);
  if (station) out.push({ kind: 'subway', words: 'a <b>Subway station</b>', to: station.streetTsid });
  for (const h of halls) if (bare(h.street) === id) out.push({ kind: 'hall', words: `the <b>${h.label}</b>`, to: h.tsid });
  const homes = BOG_APARTMENT_BUILDINGS.find((b) => bare(b.parent) === id)?.tsid || Object.values(TOWER_RESTORES).find((t) => bare(t.street) === id)?.lobby;
  if (homes) out.push({ kind: 'apartments', words: '<b>apartments</b>', to: homes });
  return out;
}

/** The list's last line, or '' when there is nothing to name. `closed(to)`: a place still being built is left out. */
export function alsoHereLine(tsid, { halls = [], closed = () => false } = {}) {
  const words = alsoHerePlaces(tsid, { halls }).filter((p) => !closed(p.to)).map((p) => p.words);
  if (!words.length) return '';
  const last = words.pop();
  return `Also here: ${words.length ? `${words.join(', ')} and ` : ''}${last}.`;
}
