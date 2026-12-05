/**
 * #1008 / #1009 QA: ?qa=roofs fills in a solo link's roofs to try (js/qa-roofs.js): a home street showing
 * the Alakol lot's flat-roofed house, a flat-topped Adobe Tower and the night. Run: node --test tests/qa-roofs.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { QA_ROOFS, expandQaRoofs } from '../public/js/qa-roofs.js?v=27c1d7e0';
import { blockOf, lotHouseOf } from '../public/js/quarter.js?v=3eabb948';
import { towerRoofLines } from '../public/js/home-tower.js?v=2a1baf3c';
import { towerNeedsHatch } from '../public/js/tower-hatch.js?v=a8b6a431';
import { LOT_HOUSE_ROOFS } from '../public/js/lot-houses.js?v=db1ede49';

describe('?qa=roofs', () => {
  it('fills in what the link leaves out, keeps what it says, and leaves other links alone', () => {
    const p = new URLSearchParams(expandQaRoofs('?autostart=1&qa=roofs&timedemo=evening', { mode: 'solo' }));
    assert.equal(p.get('autostart'), '1');
    assert.equal(p.get('homedemo'), 'home');
    assert.equal(p.get('towerdemo'), 'built');
    assert.equal(p.get('roofhouse'), QA_ROOFS.roofhouse);
    assert.equal(p.get('timedemo'), 'evening', 'the link wins');
    assert.equal(expandQaRoofs('?autostart=1', { mode: 'solo' }), '?autostart=1');
    assert.equal(expandQaRoofs('?qa=roofs', { mode: 'multiplayer' }), '?qa=roofs', 'online takes no parameters');
  });

  it('names a flat-roofed lot house and a flat Tower top too tall to jump onto (its hatch)', () => {
    const [tsid, lot] = QA_ROOFS.roofhouse.split(':');
    assert.ok(blockOf(tsid));
    assert.ok(LOT_HOUSE_ROOFS[lotHouseOf(tsid, Number(lot))], 'a flat roof');
    const cfg = Object.fromEntries([QA_ROOFS.towerconfig.split(':')].map(([k, v]) => [k, Number(v)]));
    assert.equal(towerRoofLines(QA_ROOFS.towerstyle, Number(QA_ROOFS.towerfloors) - 2, cfg, true, 0, 870).length, 1);
    assert.equal(towerNeedsHatch({ built: true, style: QA_ROOFS.towerstyle, floors: Number(QA_ROOFS.towerfloors), config: cfg, facingRight: true }), true);
  });
});
