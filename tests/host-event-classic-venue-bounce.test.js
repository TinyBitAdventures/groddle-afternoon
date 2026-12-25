/**
 * Host an Event in a classic Party Space venue (Toxic Moon, Mazza'la Gala, ... : EVENT_VENUES rows whose
 * streetTsid is a PARTY_SPACES template) bounced the host straight out to Hechey Track: enterEventRoom
 * took them onto the template street, then party-spaces-feature onStreetEnter saw a Party Space street
 * with no party of its own and sent them to its way back (wayBack: DEFAULT_STREET, Hechey Track) 300 ms
 * later (party-spaces-feature.js goBack). Reproduced online on groddle.localhost (Get the room ready and
 * Return to room both); the realtime server's state plays no part.
 *
 * The rule: a Party Space street an active Host an Event room stands on is the event's, and the Party
 * Spaces feature leaves the player there.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

globalThis.window ||= { addEventListener() {}, removeEventListener() {} };

const { FEATURES } = await import('../public/js/features/index.js?v=21f66fee');
const { createFeatureHost } = await import('../public/js/feature-host.js?v=b970334f');
const { partySpacesFeature } = await import('../public/js/features/party-spaces-feature.js?v=ded17a93');
const { enterEventRoom } = await import('../public/js/features/host-event-feature.js?v=3175d376');
const { EVENT_VENUES } = await import('../public/js/host-event.js?v=00122777');

const STAYED = 'GIFTESTERSLAB01';

function engineFor(host) {
  const engine = {
    mode: 'solo',
    started: true,
    instanceHold: null,
    streetTsid: STAYED,
    street: { tsid: STAYED, label: "The Testers' Lab" },
    player: { x: 300, y: 978 },
    pc: { energy: 80, mood: 50, currants: 0, imaginationUpgrades: [] },
    inv: {},
    trips: [],
    homeContext: () => ({ inHome: false, owned: false }),
    inScene: () => false,
    transientInstance() { return Boolean(this.instanceHold); },
    query(hook, ...args) { return host.query(hook, ...args); },
    param: () => null,
    setData() {},
    save() {}, pushActivity() {}, playSound() {}, toast() {},
    async enter(tsid, opts = {}) {
      this.trips.push({ tsid, opts });
      this.streetTsid = tsid;
      this.street = { tsid, label: tsid };
      return true;
    },
  };
  return engine;
}

describe('Host an Event in a classic Party Space venue', () => {
  it('stays in the event room (no bounce to Hechey Track)', async () => {
    const host = createFeatureHost(FEATURES);
    const engine = engineFor(host);
    partySpacesFeature.restore({});
    const venue = EVENT_VENUES.moon;
    const ev = {
      id: 42, code: 'ABCD1234', street: 'PARTY_EV_ABCDEF012345', hostId: 1, hostName: 'Host', title: 'Test night',
      kind: 'together', style: 'moon', venue: 'moon', capacity: 71, minGuests: 3, phase: 'prep',
      guests: [], coming: [], decor: { pieces: [] }, prepUntil: Date.now() + 3_600_000, solo: true,
    };
    await enterEventRoom(engine, ev);
    assert.equal(engine.streetTsid, venue.streetTsid, 'entered the venue street');
    partySpacesFeature.onStreetEnter({ tsid: venue.streetTsid }, engine);
    await new Promise((r) => setTimeout(r, 450));
    assert.deepEqual(engine.trips.map((t) => t.tsid), [venue.streetTsid], 'no trip after arriving in the event room');
    assert.equal(engine.streetTsid, venue.streetTsid);
  });
});
