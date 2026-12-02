/**
 * #842 (Austin 2026-11-30): a region map's short list of special places, ours (Glitch's map had no such
 * list): the Dino travel doors, the Bureaucratic Hall entrances, the Community Machine Rooms' doors,
 * and the streets that are the region's only or rare source of peat, ice nubbins, fireflies, jellisac
 * growths, barnacles or fox brushing. The rows are built (tools/map-places/build.mjs writes
 * assets/content/map-places.json from the encyclopedia's "Streets with…" lists and the features' own
 * lists); a region with none has no list. It folds like the Shortcuts (a line that opens), and a row
 * finds and focuses its street on the map (game.js showMapPlaces). DOM only, no game state.
 * Behind a door (Austin 2026-12-01): a street the region's Completist counts that the map doesn't
 * draw, with where its door is ("Grimssea Hollow · door on Grimssea Bottom"); its row carries `door`
 * (those words), `doorTsid` (the door's street) and `via` / `viaHub` (the street drawn on a map that
 * leads there), and a press sets the destination to the door's street.
 */

export const MAP_PLACES_URL = 'assets/content/map-places.json';
export const MAP_PLACES_TITLE = 'Places';

/** PURE: a region's rows ([{ tsid, street, what: [...] }]), none when it has no list or the data is not in. */
export function mapPlacesFor(data, hubId) {
  const rows = data?.hubs?.[String(hubId ?? '')];
  return Array.isArray(rows) ? rows.filter((r) => r && r.tsid && r.street && Array.isArray(r.what) && r.what.length) : [];
}

/** PURE: the folded line: what the list holds, each kind once, in its order. */
export function mapPlacesSummary(rows) {
  return [...new Set((rows || []).flatMap((r) => r.what))].join(' · ');
}

/**
 * The list: a <details class="map-places"> whose summary is "Places" and what they are, opening onto one
 * button per street ("Street · what it is"). `onPick(row)` when a row is pressed, `onToggle(open)` when
 * it is opened or shut.
 */
export function buildMapPlaces(doc, rows, { open = false, onPick = () => {}, onToggle = () => {} } = {}) {
  const details = doc.createElement('details');
  details.className = 'map-places';
  details.open = Boolean(open);
  const summary = doc.createElement('summary');
  const head = doc.createElement('strong');
  head.textContent = MAP_PLACES_TITLE;
  const line = doc.createElement('span');
  line.textContent = mapPlacesSummary(rows);
  summary.append(head, line);
  const list = doc.createElement('ul');
  list.className = 'map-places-list';
  for (const row of rows) {
    const li = doc.createElement('li');
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = 'map-places-row';
    b.dataset.mapPlace = row.tsid;
    const name = doc.createElement('b');
    name.textContent = row.street;
    const what = doc.createElement('span');
    what.textContent = row.door || row.what.join(', ');
    b.append(name, what);
    if (row.door) b.dataset.mapPlaceDoor = row.doorTsid || '';
    b.title = row.door ? `Set your destination to ${row.door.replace(/^door on /, '').split(',')[0]}, where ${row.street}'s door is` : `Show ${row.street} on the map`;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      onPick(row);
    });
    li.append(b);
    list.append(li);
  }
  details.append(summary, list);
  details.addEventListener('toggle', () => onToggle(details.open));
  return details;
}
