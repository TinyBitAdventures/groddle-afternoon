/**
 * I557: Maps you made, on the Testers' Lab Clearance board (features/tester-lab-feature.js). Shows each
 * map the player shares with the votes other players gave it and the Lab points it adds.
 *
 * The site counts the votes and decides the points (groddle-afternoon-site src/MapLabPoints.php, GET
 * groddle/v1/tester-lab/maps). This only shows its answer; nothing here is sent back or worked out.
 */

/** The site's answer as this card uses it, or null when it isn't one. */
export function readLabMaps(data) {
  const n = (v) => Math.max(0, Math.floor(Number(v) || 0));
  if (!data || !Array.isArray(data.maps) || !n(data.needed) || !n(data.points)) return null;
  return {
    needed: n(data.needed),
    points: n(data.points),
    mapsMax: n(data.mapsMax),
    maps: data.maps
      .filter((m) => m && typeof m.title === 'string')
      .map((m) => ({ title: m.title.trim() || 'Your map', votes: n(m.votes), points: n(m.points) })),
  };
}

const votes = (n) => `${n.toLocaleString('en-US')} ${n === 1 ? 'vote' : 'votes'}`;

/** The rule in words, with the site's numbers. */
export function labMapsRule({ needed, points, mapsMax }) {
  const most = mapsMax > 0 ? ` Up to ${mapsMax} ${mapsMax === 1 ? 'map counts' : 'maps count'}.` : '';
  return `+${points} points once ${needed} other players have voted for a map.${most}`;
}

/** What one map's row says on the right. */
export function labMapWords(map, needed) {
  if (map.points > 0) return `${votes(map.votes)}, +${map.points} points`;
  return map.votes < needed ? `${map.votes} of ${votes(needed)}` : votes(map.votes);
}

/**
 * The card, filled when `load()` answers. `load` gives the site's JSON, or null when this site has no
 * such list (an older one): the card then goes away.
 *
 * @param {(tag: string, attrs?: object, children?: Node[]) => HTMLElement} el
 * @param {() => Promise<object|null>} load
 */
export function mapsYouMadeCard(el, load) {
  const head = el('h3', { text: 'Maps you made' });
  const card = el('div', { class: 'tlab-card', 'data-tlab-maps': '1' }, [head, el('p', { text: 'Counting votes...' })]);
  const fill = (...rows) => card.replaceChildren(head, ...rows);
  card.ready = Promise.resolve().then(load).then((data) => {
    const got = readLabMaps(data);
    if (!got) return card.remove();
    const rows = got.maps.map((map) => el('li', { class: `tlab-map${map.points > 0 ? ' is-won' : ''}` }, [
      el('span', { text: map.title }),
      el('strong', { text: labMapWords(map, got.needed) }),
    ]));
    return fill(
      el('p', { text: labMapsRule(got) }),
      rows.length ? el('ul', { class: 'tlab-maps' }, rows) : el('p', { text: 'You have not shared a map yet.' }),
    );
  }).catch(() => fill(el('p', { text: 'Your maps can’t be reached just now. Open this again in a moment.' })));
  return card;
}
