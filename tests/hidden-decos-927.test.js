/**
 * #927 (Unnu Slight, desktop 1660x919, root R18): the dragon's mouth glowed red all the time. Every street:
 * a location's hidden_decos (L*.xml dynamic) start hidden. Glitch hid them again for each arriving player
 * before the street's player_enter ran (locations/inc_events.js 199-204); the remake drew them, and only
 * Lotha Harte and Koulato Cluster hid theirs by hand. build-street-events.mjs now writes
 * street.hiddenDecos (not from an instance's snapshot: that is one player's leftover run) and
 * location-events-feature hides them in prepareStreet. Icicle Dangles keeps lights 2 and 3 out with
 * their flags, so the first click on one lights it.
 *
 * Fails on e85e58a1576: no hiddenDecos, no applyHiddenDecos; Unnu Slight's rays drawn on arrival.
 * Run: node --test tests/hidden-decos-927.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  applyHiddenDecos,
  arrivalEvents,
  createEventRuntime,
  parseHiddenDecos,
  runLocationEvent,
  streetOwner,
} from '../public/js/location-events.js?v=539d444b';
import { locationEventsFeature } from '../public/js/features/location-events-feature.js?v=06a4c153';
import { STREET_TOYS } from '../public/js/street-toys.js?v=3afdb031';

const root = join(import.meta.dirname, '..');
const streetsDir = join(root, 'public/assets/streets');
const XML = join(root, '../streets/mnt/stos/location_data');
const hasXml = existsSync(XML);
const street = (tsid) => JSON.parse(readFileSync(join(streetsDir, `${tsid}.json`), 'utf8'));
const UNNU_SLIGHT_TSID = 'GIFUNGIBHQ1243A';
const RAYS = ['bureaucratic_hall_light_ray_1_1344626601204', 'bureaucratic_hall_light_ray_1_1344626601205'];
const ICICLE = 'GHF70EIUS0D3RDM';

/** The streets whose location keeps hidden decos that the street still has (instances' snapshots left out). */
const HIDDEN_DECO_STREETS = Object.freeze({
  GA512IH5226256P: 'Gaare Grims', GA94AEO5H3D35LP: 'Diversionary Path', GA94GCF7H3D30IM: 'Doonboggle Trail',
  GA94O989H3D3RN7: "High Jumper's Gully", GA94UK1BH3D3FJL: 'Progress Way', GA96OS42D6F3M9P: 'Piano Party',
  GHF70EIUS0D3RDM: 'Icicle Dangles', GHFR1N2PUMI2C7A: 'Kaiya Kit', GHV17T973F42GEP: 'Pahsmeq Diggs',
  GHV88RQU60B3Q0G: 'Lotha Harte', GHVCKEPHO403BN5: 'Orangian', GHVDKQ2O6S23LVJ: 'Amberlyza', GHVECS766MC3LHP: 'Distant End',
  GHVOD0F3T403694: 'Griinolyza', GHVP7QOKT403F5Q: 'Purplysa', GHVP8TCLT40336S: 'Blooian', GHVQMS17V813FN7: 'Fernucopia',
  GIF10RP1DBU11NU: 'Koulato Cluster', GIFN3FI0TNU10PS: 'Naatamo Way', GIFUNGIBHQ1243A: 'Unnu Slight', GTJ13TRDHKV1970: 'Kitkaa Carom',
});

/** What a deco looks like after the arrival: hidden by the list, then whatever the arrival scripts show or hide. */
function afterArrival(s) {
  const copy = JSON.parse(JSON.stringify(s));
  applyHiddenDecos(copy);
  const shown = new Map();
  for (const layer of copy.layers || []) for (const d of layer.decos || []) if (d.id) shown.set(d.id, !d.hidden);
  const rt = createEventRuntime();
  for (const { name, target } of arrivalEvents(copy.events || {})) {
    for (const fx of runLocationEvent(rt, copy.events, name, { now: 0, target })) if (fx.type === 'deco') shown.set(fx.id, fx.visible);
  }
  return shown;
}

describe('#927: a location\'s hidden decos start hidden on every street', () => {
  it('parseHiddenDecos reads dynamic.hidden_decos, and none from an instance\'s snapshot', { skip: !hasXml && 'no ../streets' }, () => {
    assert.deepEqual(parseHiddenDecos(readFileSync(join(XML, 'LIFUNGIBHQ1243A.xml'), 'utf8')).sort(), [...RAYS].sort());
    // Radial Heights' file is one player's Paradise run (is_instance), not what a new run started with.
    assert.deepEqual(parseHiddenDecos(readFileSync(join(XML, 'LHFQOLEIHN63P27.xml'), 'utf8')), []);
    assert.deepEqual(parseHiddenDecos('<object id="dynamic"></object>'), []);
  });

  it('the street data lists every one the street still has, on exactly these 21 streets', { skip: !hasXml && 'no ../streets' }, () => {
    const listed = {};
    for (const f of readdirSync(streetsDir).filter((n) => /^[GL][A-Z0-9]+\.json$/.test(n))) {
      const s = JSON.parse(readFileSync(join(streetsDir, f), 'utf8'));
      if (s.hiddenDecos?.length) listed[s.tsid] = s.label;
    }
    assert.deepEqual(listed, HIDDEN_DECO_STREETS);
    for (const tsid of Object.keys(HIDDEN_DECO_STREETS)) {
      const s = street(tsid);
      const ids = new Set();
      for (const layer of s.layers) for (const d of layer.decos || []) if (d.id) ids.add(d.id);
      const want = parseHiddenDecos(readFileSync(join(XML, `L${tsid.slice(1)}.xml`), 'utf8')).filter((id) => ids.has(id));
      assert.deepEqual(s.hiddenDecos, want, tsid);
      assert.equal(streetOwner(tsid), null, `${tsid}: no street another system owns`);
    }
  });

  it('on arrival each is hidden unless the street\'s own arrival script shows it (Glitch hid them first)', () => {
    for (const tsid of Object.keys(HIDDEN_DECO_STREETS)) {
      const s = street(tsid);
      const shown = afterArrival(s);
      const rt = createEventRuntime();
      const byArrival = new Map();
      for (const { name, target } of arrivalEvents(s.events || {})) {
        for (const fx of runLocationEvent(rt, s.events, name, { now: 0, target })) if (fx.type === 'deco') byArrival.set(fx.id, fx.visible);
      }
      for (const id of s.hiddenDecos) assert.equal(shown.get(id), byArrival.has(id) ? byArrival.get(id) : false, `${tsid} ${id}`);
    }
  });

  it('Unnu Slight: the two red rays start hidden; nothing shows them until the dragon eats', () => {
    const s = street(UNNU_SLIGHT_TSID);
    const shown = afterArrival(s);
    for (const id of RAYS) assert.equal(shown.get(id), false, id);
  });

  it('location-events-feature hides them before the street is drawn (prepareStreet)', () => {
    const s = street(UNNU_SLIGHT_TSID);
    const data = {};
    const n = locationEventsFeature.prepareStreet(s, { setData: (k, v) => { data[k] = v; } });
    assert.equal(n, 2);
    assert.equal(data.eventHiddenDecos, 2);
    const rays = s.layers.flatMap((l) => l.decos || []).filter((d) => RAYS.includes(d.id));
    assert.deepEqual(rays.map((d) => d.hidden), [true, true]);
  });

  it('Icicle Dangles: lights 2 and 3 out with their flags, so one click lights one', () => {
    const s = street(ICICLE);
    assert.deepEqual(STREET_TOYS[ICICLE].flags, ['light2_on', 'light3_on'], 'LHF70EIUS0D3RDM.xml flags');
    const rt = createEventRuntime();
    for (const f of STREET_TOYS[ICICLE].flags) rt.flags.add(f);
    const fx = [];
    for (const ev of ['shroom_light_2_on', 'shroom_light_2_off']) fx.push(...runLocationEvent(rt, s.events, ev, { now: 0, target: true }));
    assert.deepEqual(fx.filter((e) => e.type === 'deco').map((e) => [e.id, e.visible]), [['light_spot_2_groddle1_1352325189092', true]]);
  });
});
