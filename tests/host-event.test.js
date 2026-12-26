/**
 * Verification for Host an Event (Testers' Lab Beta):
 * - Pure rules, pricing, 14 styles, CC0 decor catalog, validation, guest counts, hash links
 * - All CC0 sprite assets exist on disk
 * - Generated Staff Room & Party Hall street shells exist
 * - Testers' Lab wiring, instance holds, site PHP + minn.json schema
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EVENT_HALL_TSID,
  EVENT_KINDS,
  EVENT_MAX_DECOR,
  EVENT_PIECES,
  EVENT_STAFF_TSID,
  EVENT_STYLES,
  EVENT_VENUES,
  HOST_EVENT_TEXT,
  defaultEventTitle,
  eventAtmCost,
  eventCodeFromHash,
  eventCost,
  eventGuestCounts,
  eventShareUrl,
  formatEventCountdown,
  normalizeEventDecor,
  validateEventPlan,
} from '../public/js/host-event.js?v=08202c6b';
import { PLACE_HOLDS } from '../public/js/instance-holds.js?v=42271e32';
import { TESTER_LAB_PROTOTYPES } from '../public/js/tester-lab.js?v=ba8e4edc';
import { sitePath, skipWithoutSite } from '../tools/repos.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const DASH = /[—–]/;

describe('Host an Event pure rules & pricing', () => {
  it('prices standard rooms and 1.5x quoin venues accurately, and free for admins', () => {
    assert.equal(eventCost('birthday', 10), 200);
    assert.equal(eventCost('disco', 30), 500);
    assert.equal(eventCost('garden', 60), 1000);
    assert.equal(eventCost('meeting', 120), 1800);
    assert.equal(eventCost('moon', 10), 300);
    assert.equal(eventCost('val_holla', 30), 750);
    assert.equal(eventCost('aquarius', 60), 1500);
    assert.equal(eventCost('moon', 120), 2700);
    assert.equal(eventCost('moon', 120, { free: true }), 0);

    assert.equal(eventAtmCost('disco', 10), 250);
    assert.equal(eventAtmCost('disco', 30), 700);
    assert.equal(eventAtmCost('aquarius', 10), 375);
    assert.equal(eventAtmCost('aquarius', 30), 1050);
  });

  it('ships all 14 styles (6 custom rooms + 8 Glitch venues) with verified CC0 art on disk', () => {
    assert.equal(EVENT_STYLES.length, 14);
    assert.equal(Object.keys(EVENT_VENUES).length, 10);
    for (const k of EVENT_KINDS) {
      assert.ok(existsSync(join(pub, k.icon)), `missing kind icon ${k.icon}`);
    }
    for (const s of EVENT_STYLES) {
      assert.ok(existsSync(join(pub, s.thumb)), `missing style thumb ${s.thumb}`);
    }
    for (const p of Object.values(EVENT_PIECES)) {
      assert.ok(existsSync(join(pub, p.art)), `missing piece art ${p.art}`);
    }
  });

  it('validates event plans, clamps guest counts, and enforces 40-piece decor caps', () => {
    assert.equal(validateEventPlan({ title: 'Hi' }).ok, false);
    const ok = validateEventPlan({
      kind: 'dance',
      style: 'disco',
      title: "<b>Flask's</b>   Disco Night",
      message: 'Bring snacks!',
      lengthMinutes: 30,
      minGuests: 99,
      fillMinutes: 15,
      invite: 'everyone',
    });
    assert.equal(ok.ok, true);
    assert.equal(ok.plan.title, "Flask's Disco Night");
    assert.equal(ok.plan.minGuests, 20);
    assert.equal(ok.plan.cost, 500);

    const overflow = Array.from({ length: 60 }, (_, i) => ({ slot: 'seat', piece: 'bistro_chair', x: i * 10 }));
    const norm = normalizeEventDecor({ pieces: overflow }, 'disco');
    assert.ok(norm.pieces.length <= 10 && norm.pieces.length <= EVENT_MAX_DECOR);
    assert.ok(norm.swatches && norm.swatches.wall === 'black_dots');
  });

  it('counts unique guests toward minimum (never counting host) and parses #event= hashes', () => {
    const c = eventGuestCounts({
      hostId: 1,
      minGuests: 3,
      guests: [{ id: 1 }, { id: 2 }],
      coming: [{ id: 2 }, { id: 3 }, { id: 4 }],
    });
    assert.equal(c.inside, 1);
    assert.equal(c.coming, 2);
    assert.equal(c.have, 3);
    assert.equal(c.ready, true);

    assert.equal(eventCodeFromHash('#event=ab12cd34'), 'AB12CD34');
    assert.equal(eventCodeFromHash('#im=5'), '');
    assert.equal(eventShareUrl('ab12cd34', 'https://groddleafternoon.com'), 'https://groddleafternoon.com/play/online/#event=AB12CD34');
    assert.equal(formatEventCountdown(125000), '2:05');
    assert.equal(defaultEventTitle('birthday', 'Flask', 'Ada'), "Ada's birthday party");
  });

  it('keeps plain prose copy free of em/en-dashes', () => {
    for (const [k, v] of Object.entries(HOST_EVENT_TEXT)) {
      if (typeof v === 'string') assert.doesNotMatch(v, DASH, `dash in HOST_EVENT_TEXT.${k}`);
    }
  });
});

describe('Host an Event Testers Lab & street shell wiring', () => {
  it('builds both Staff Room & Party Hall street shells and wires Testers Lab only', () => {
    assert.ok(existsSync(join(pub, 'assets/streets', `${EVENT_STAFF_TSID}.json`)));
    assert.ok(existsSync(join(pub, 'assets/streets', `${EVENT_HALL_TSID}.json`)));
    assert.ok(PLACE_HOLDS.includes('host_event'));
    assert.ok(TESTER_LAB_PROTOTYPES.some((p) => p.id === 'host-event'));

    const idxSrc = readFileSync(join(root, 'public/js/features/index.js'), 'utf8');
    assert.match(idxSrc, /hostEventFeature/);

    const labSrc = readFileSync(join(root, 'public/js/features/tester-lab-feature.js'), 'utf8');
    assert.match(labSrc, /openHostEventPlan/);
    assert.match(labSrc, /data-tlab-host-event|dataset\.tlabHostEvent/);
    assert.match(labSrc, /What's On \(Lab Events\)/);
    assert.match(labSrc, /createMinnAccount/);

    const hostSrc = readFileSync(join(root, 'public/js/features/host-event-feature.js'), 'utf8');
    assert.match(hostSrc, /createMinnAccount/);
    assert.match(hostSrc, /realtimeClient/);
    assert.doesNotMatch(hostSrc, /engine\.realtime\?\./);
    assert.doesNotMatch(hostSrc, /engine\.account\./);

    for (const p of TESTER_LAB_PROTOTYPES) {
      assert.doesNotMatch(p.href || '', /eventdemo=|finder=1/, `prototype ${p.id} must not point at solo demo URLs`);
    }
  });

  it('site defines groddle_events tables, LedgerSpend event why, and HostEvents REST controller', (t) => {
    if (skipWithoutSite) { t.skip(); return; }
    const minn = JSON.parse(readFileSync(sitePath('minn.json'), 'utf8'));
    assert.ok(minn.tables.groddle_events);
    assert.ok(minn.tables.groddle_event_guests);
    const spendSrc = readFileSync(sitePath('src/LedgerSpend.php'), 'utf8');
    assert.match(spendSrc, /'event'/);
    assert.match(spendSrc, /'event_atm'/);
    const evSrc = readFileSync(sitePath('src/HostEvents.php'), 'utf8');
    assert.match(evSrc, /\/groddle\/v1\/events/);
    assert.match(evSrc, /TesterLab::tierOf/);
  });
});
