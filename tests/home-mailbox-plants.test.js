// Austin 2026-12-19 ("Visual overlap issue", a screenshot of a visited home street): the Mailbox stood
// on one of the street's plants. The front fringe and the border by the house stepped aside only
// from cultivations; an unmoved Mailbox stood on a border plant on 206 of 370 street style and
// house pairs, and one stepped aside from a garden (G1138) could stand anywhere along the yard.
// homeFringeMovers now counts the Mailbox where it is drawn (drawnMailboxSpan) like a cultivation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawnMailboxSpan, homeFringeMovers, houseFixtureX, landscapeNearSpots, streetNearSkip, streetTrimSpots } from '../public/js/features/homes-feature.js?v=7070982e';
import { STREET_STYLE_BY_KEY, streetLook } from '../public/js/home-styles.js?v=7a8a172f';
import { HOUSE_STYLE_IDS } from '../public/js/home-house.js?v=389e2c38';
import { homeStreetLayout } from '../public/js/home-cultivation.js?v=d991fbfe';

const CORE = 0.5;
const onIt = (spot, box) => spot.x + spot.half * CORE > box.x1 && spot.x - spot.half * CORE < box.x2;

function plantsOnMailbox(state, styleKey, house) {
  const layout = homeStreetLayout(state);
  const [box] = drawnMailboxSpan(layout, state, house);
  assert.ok(box, 'the Mailbox is drawn');
  const look = streetLook(styleKey);
  const movers = homeFringeMovers(state, { houseStyle: house });
  const trim = streetTrimSpots(look, layout, house, { move: movers.trim });
  const near = landscapeNearSpots(look, look.seed || styleKey, layout.width, streetNearSkip(layout), { lot: { left: layout.lotLeft, right: layout.lotRight }, move: movers.near })
    .filter((s) => s.back == null);
  return [...trim, ...near].filter((s) => onIt(s, box)).map((s) => `${styleKey}/${house} at ${Math.round(s.x)}`);
}

test('an unmoved Mailbox stands on no border or fringe plant, on every street style and house', () => {
  const bad = [];
  for (const styleKey of Object.keys(STREET_STYLE_BY_KEY)) for (const house of HOUSE_STYLE_IDS) bad.push(...plantsOnMailbox({ items: [] }, styleKey, house));
  assert.deepEqual(bad.slice(0, 10), [], `${bad.length} plants under the Mailbox`);
});

test('a Mailbox that stepped aside from a garden on its spot stands on no plant either', () => {
  const bad = [];
  for (const house of HOUSE_STYLE_IDS) {
    const layout = homeStreetLayout({ items: [] });
    const { signX } = houseFixtureX(layout, house);
    const state = { items: [{ id: 'g1', protoClass: 'proto_crop_garden_small', rx: Math.round(signX - layout.houseX) }] };
    for (const styleKey of Object.keys(STREET_STYLE_BY_KEY)) bad.push(...plantsOnMailbox(state, styleKey, house));
  }
  assert.deepEqual(bad.slice(0, 10), [], `${bad.length} plants under the Mailbox`);
});
