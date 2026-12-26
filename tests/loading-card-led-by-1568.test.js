// #1568: the loading card's "Led by" named whoever was looking, at 100%, for an upgrade the
// world built. Glitch listed the upgrade's top 3 contributors and their shares
// (GSJS locations/location.js 3201-3229, glitch-client LoadingLocationView.as 772-789).
// The card now names leaders only when real leader rows are given, and never the viewer by default.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadingCardDetails } from '../public/js/exploration.js?v=015ad3f3';

const now = Date.UTC(2026, 11, 19, 9, 0);
const upgradedAt = now - (41 * 24 + 7) * 3_600_000;

describe('#1568 the loading card upgrade line', () => {
  it('does not credit the viewer: the same upgrade reads the same for everyone', () => {
    const a = loadingCardDetails({ upgradedAt, playerLabel: 'Viewer A', now }).upgradeHtml;
    const b = loadingCardDetails({ upgradedAt, playerLabel: 'Viewer B', now }).upgradeHtml;
    assert.equal(a, b);
    assert.doesNotMatch(a, /Viewer|100%|Led by/);
    assert.equal(a, '<b>Upgraded 41 days 7 hours ago.</b>');
  });

  it('with no time and no leaders there is no line', () => {
    assert.equal(loadingCardDetails({ now }).upgradeHtml, '');
    assert.equal(loadingCardDetails({ upgradedAt: now, now }).upgradeHtml, '');
  });

  it('lists the top 3 real leaders with their shares, as Glitch did', () => {
    const leaders = [
      { name: 'Ada', contributions: 41.5 },
      { name: 'Bo', contributions: 30 },
      { name: 'Cy', contributions: 20.25 },
      { name: 'Di', contributions: 8.25 },
    ];
    const html = loadingCardDetails({ upgradedAt, leaders, playerLabel: 'Viewer A', now }).upgradeHtml;
    const indent = '<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;';
    assert.equal(html, `<b>Upgraded 41 days 7 hours ago.</b> Led by:${indent}<b>Ada</b>&nbsp;&nbsp;&nbsp;41.5%${indent}<b>Bo</b>&nbsp;&nbsp;&nbsp;30%${indent}<b>Cy</b>&nbsp;&nbsp;&nbsp;20.25%`);
    assert.doesNotMatch(html, /Viewer|Di/);
  });

  it('a just-finished upgrade with leaders reads "Upgrade project led by:" (mins 0)', () => {
    const html = loadingCardDetails({ upgradedAt: now, leaders: [{ name: 'Ada', contributions: 100 }], now }).upgradeHtml;
    assert.match(html, /^<b>Upgrade project led by:<\/b><br>/);
  });

  it('escapes leader names (the card is innerHTML) and skips rows without a name or share', () => {
    const leaders = [{ name: '<img src=x onerror=1>', contributions: 60 }, { name: '', contributions: 30 }, { name: 'Bo' }];
    const html = loadingCardDetails({ upgradedAt, leaders, now }).upgradeHtml;
    assert.match(html, /<b>&lt;img src=x onerror=1&gt;<\/b>&nbsp;&nbsp;&nbsp;60%/);
    assert.doesNotMatch(html, /<img|Bo/);
  });
});
