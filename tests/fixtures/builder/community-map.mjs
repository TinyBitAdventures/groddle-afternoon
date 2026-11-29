/**
 * COMMUNITY MAPS phase A: a player's map for the tests, from the Mossy Hollow fixture (its two
 * streets only: no way in from Hechey Track, no arm out, the reserved hub 899), and the play bundle
 * the site's GET groddle/v1/maps/drafts/{id}/play answers for it (AdminBuilder::bundle's shape,
 * `art` and `edits` empty).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const here = import.meta.dirname;

/** The draft id the site makes: m<user id>-<6 hex>. */
export const MAP_DRAFT_ID = 'm7-a1b2c3';

/** Mossy Hollow as a player's map. `quoins` (0-30) fills Mossy Lane's population with quoins. */
export function communityMapZone({ quoins = 6 } = {}) {
  const z = JSON.parse(readFileSync(join(here, 'mossy-hollow.zone.json'), 'utf8'));
  z.id = MAP_DRAFT_ID;
  z.title = 'Mossy Hollow';
  z.streets[0].street.signposts = z.streets[0].street.signposts.filter((p) => p.id !== 'signpost_2');
  z.edits = [];
  z.hub = { id: '899', name: z.title };
  for (const row of z.streets) row.street.hubId = '899';
  z.streets[0].population = { ...(z.streets[0].population || { counts: {} }), quoins };
  return z;
}

/** The play bundle for a zone, as AdminBuilder::bundle (and PlayerMaps' play route) builds it. */
export function playBundle(zone) {
  const keys = {};
  const streets = {};
  const index = {};
  const ecology = {};
  for (const row of zone.streets) {
    const s = row.street;
    keys[row.key] = s.tsid;
    streets[s.tsid] = s;
    index[s.tsid] = { label: s.label, hubId: s.hubId || '', hubName: s.hubName || '', draft: true };
    if (row.population) ecology[s.tsid] = { label: s.label, ...row.population };
  }
  return { draft: { id: zone.id, title: zone.title, rev: zone.rev | 0 }, keys, streets, index, ecology, hub: zone.hub, edits: [], art: {} };
}
