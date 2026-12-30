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
 * A checklist (hunt1203, Austin 2026-12-03, for secret hunters): a place you have been to shows its
 * name with a tick; one you haven't shows only a hint ("Behind a door on Gregarious Towers", "A
 * machine room on Otterlane") until you go there. Been there = the save's locations_visited labels
 * plus hidden_locations_visited for the machine rooms (js/exploration.js noteVisitLabel); a machine
 * room row (`room`, written by the builder) counts once you have been in the room itself. A hidden
 * row whose hint names no street can't be pressed (it would find the street on the map).
 */

import { isOn, markOff } from './ui/why-off.js?v=98613a13';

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

/** The street a row is checked off by: a machine room row's room, else its own street. */
export function mapPlaceVisitTsid(row) {
  return String(row?.room || row?.tsid || '');
}

/** Whether a row's place has been visited; `visited` is a Set of tsids or a function (tsid) => boolean. */
export function mapPlaceVisited(row, visited) {
  const tsid = mapPlaceVisitTsid(row);
  if (!tsid || !visited) return false;
  return typeof visited === 'function' ? Boolean(visited(tsid)) : Boolean(visited.has?.(tsid));
}

/** What a hint calls each kind of place (lower case, for "A street with ..."). */
export const MAP_PLACE_HINT_WORDS = Object.freeze({
  'Dino travel door': 'a Dino travel door',
  'Bureaucratic Hall': 'a Bureaucratic Hall',
  'Peat Bog': 'a peat bog',
  'Ice Nubbin': 'ice nubbins',
  Firefly: 'fireflies',
  'Jellisac Growth': 'jellisac growths',
  'Mortar Barnacle': 'mortar barnacles',
  'Fox brushing': 'fox brushing',
});

/**
 * PURE: the hint an unvisited row shows instead of its name: where its door is ("Behind a door on
 * Gregarious Towers, from Gregarious Grange"), the street its machine room opens off ("A machine room
 * on Otterlane"), or only what it holds ("A street with fireflies").
 */
export function mapPlaceHint(row) {
  if (!row) return '';
  if (row.hint) return row.hint; // I1244: a hidden floor's own words
  if (row.door) return `Behind a ${row.door}`;
  const what = Array.isArray(row.what) ? row.what : [];
  if (what.includes('Community Machine Room')) return `A machine room on ${row.street}`;
  const words = what.map((w) => MAP_PLACE_HINT_WORDS[w] || String(w).toLowerCase());
  if (!words.length) return 'A special place in this region';
  const list = words.length < 3 ? words.join(' and ') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
  return `A street with ${list}`;
}

/**
 * I1244 (Austin 2026-12-30): the three hidden floors in their regions' lists, last, by a hint that names no street
 * (js/hidden-floors.js: how each is reached). Glitch gave none in the game; a player guide of 2011 hinted in much
 * this way. Ticked, with its name, once you have been in it (locations_visited, which the floors' visits already keep);
 * then a press shows the street its way in is on (`entry`), as no map draws the floor itself.
 */
export const HIDDEN_FLOOR = 'Hidden floor';
export const HIDDEN_FLOOR_HINTS = Object.freeze({
  92: Object.freeze({ tsid: 'GA9QUBPI49J2MOB', street: 'The lost floor', hint: 'A lost floor, up above the treetops', entry: 'GIF16GDJ89724E3', entryName: 'Goorsh Gam' }),
  97: Object.freeze({ tsid: 'GDOOSA8V29J24I3', street: 'The forgotten floor', hint: 'A forgotten floor, over a cave', entry: 'GA9KL9UE1D82RFO', entryName: 'Odena Odes' }),
  51: Object.freeze({ tsid: 'GUV1CSSE49J2P2C', street: 'The missing floor', hint: 'A missing floor, past a very big jump', entry: 'GIF102FDNU11314', entryName: 'Ilmenskie' }),
});

/** PURE: whether a hidden row's hint names a street, so pressing it gives nothing away. */
export function mapPlaceHintNamesStreet(row) {
  return Boolean(row?.door || row?.what?.includes?.('Community Machine Room'));
}

/** PURE: how many of a region's rows have been visited. */
export function mapPlacesTally(rows, visited) {
  const list = rows || [];
  return { found: list.filter((r) => mapPlaceVisited(r, visited)).length, total: list.length };
}

/**
 * The list: a <details class="map-places"> whose summary is "Places", how many you have found and
 * what they are, opening onto one button per place: "Street · what it is" with a tick once visited,
 * its hint until then. `visited` (a Set of tsids or a function) makes it a checklist; without it every
 * row shows its name, as before. `onPick(row)` when a row is pressed, `onToggle(open)` when it is
 * opened or shut.
 */
export function buildMapPlaces(doc, rows, { open = false, visited = null, onPick = () => {}, onToggle = () => {} } = {}) {
  const details = doc.createElement('details');
  details.className = 'map-places';
  details.open = Boolean(open);
  const summary = doc.createElement('summary');
  const head = doc.createElement('strong');
  head.textContent = MAP_PLACES_TITLE;
  summary.append(head);
  if (visited) {
    const { found, total } = mapPlacesTally(rows, visited);
    const count = doc.createElement('em');
    count.className = 'map-places-count';
    count.dataset.mapPlacesCount = `${found}/${total}`;
    count.textContent = `${found} of ${total}`;
    count.title = `${found} of these ${total} places visited`;
    summary.append(count);
  }
  const line = doc.createElement('span');
  line.textContent = mapPlacesSummary(rows);
  summary.append(line);
  const list = doc.createElement('ul');
  list.className = 'map-places-list';
  for (const row of rows) {
    const li = doc.createElement('li');
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = 'map-places-row';
    b.dataset.mapPlace = row.tsid;
    const seen = visited ? mapPlaceVisited(row, visited) : true;
    if (visited) b.dataset.mapPlaceVisited = seen ? '1' : '0';
    if (visited) {
      const mark = doc.createElement('i');
      mark.className = 'map-places-mark';
      mark.setAttribute('aria-hidden', 'true');
      mark.textContent = seen ? '✓' : '○';
      b.append(mark);
    }
    if (seen) {
      const name = doc.createElement('b');
      name.textContent = row.street;
      const what = doc.createElement('span');
      what.textContent = row.door || row.what.join(', ');
      b.append(name, what);
      if (row.door) b.dataset.mapPlaceDoor = row.doorTsid || '';
      b.title = row.door ? `Set your destination to ${row.door.replace(/^door on /, '').split(',')[0]}, where ${row.street}'s door is` : `Show ${row.entryName || row.street} on the map${row.entryName ? `, where the way to ${row.street} is` : ''}`;
    } else {
      const hint = doc.createElement('span');
      hint.className = 'map-places-hint';
      hint.textContent = mapPlaceHint(row);
      b.append(hint);
      if (row.door) b.dataset.mapPlaceDoor = row.doorTsid || '';
      if (mapPlaceHintNamesStreet(row)) {
        b.title = row.door ? `Set your destination to ${row.door.replace(/^door on /, '').split(',')[0]}` : `Show ${row.street} on the map`;
      } else {
        // R60: off with its reason said on a tap too, not only in a hover title (js/ui/why-off.js).
        markOff(b, 'Not found yet. Visit it to see where it is.');
      }
    }
    if (visited) {
      const state = doc.createElement('span');
      state.className = 'visually-hidden';
      state.textContent = seen ? ', visited' : ', not found yet';
      b.append(state);
    }
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!isOn(b)) return;
      onPick(row);
    });
    li.append(b);
    list.append(li);
  }
  details.append(summary, list);
  details.addEventListener('toggle', () => onToggle(details.open));
  return details;
}
