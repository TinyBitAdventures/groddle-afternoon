// #1002: sweeping the mouse across a hub map vendor coin (Groddle Meadow, ~1.3x map scale as on a 1687x967
// window) should show the tip on every step over the icon's box; today it flickers off in the coin's gaps.
// Ticket #1002 (The Catface, map view 1687x967). The shrine and subway icons share the ring, so one of each
// is swept too. Glitch: MapHub.as 680-698 took the icon's whole Bitmap rectangle for the pointer.
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const S = join(import.meta.dirname, '..');
const { openBrowser } = await import(`${S}/tools/qa/browser.mjs`);
const { buildHubMapView, renderHubMapSvg } = await import(`${S}/public/js/map-graph.js`);
const tipsSrc = readFileSync(`${S}/public/js/ui/map-icon-tips.js`, 'utf8').replace(/export /g, '');
const css = readFileSync(`${S}/public/style.css`, 'utf8');
const hub = JSON.parse(readFileSync(`${S}/public/assets/maps/hubs/hub-58.json`, 'utf8'));
const STREETS = JSON.parse(readFileSync(`${S}/public/assets/streets/index.json`, 'utf8')).streets;
const svg = renderHubMapSvg(buildHubMapView(hub, '', STREETS));

it('a vendor, shrine or subway icon tip stays on across the icon (no flicker)', { timeout: 55000 }, async () => {
  const { browser, close } = await openBrowser({ label: 'tr1002 map icon hover' });
  const kill = setTimeout(() => close(), 50000);
  try {
    const page = await browser.newPage({ viewport: { width: 1687, height: 967 }, deviceScaleFactor: 2 });
    await page.setContent(`<!doctype html><style>${css}</style><body style="margin:0">
      <div id="c" class="map-canvas" style="position:relative;width:1000px">${svg}</div>
      <script>${tipsSrc}; document.querySelector('#c svg').style.width='100%'; document.querySelector('#c svg').style.height='auto'; bindMapIconTips(document.getElementById('c'));</script>`);
    const stores = await page.$$('.map-icon-store');
    const shrines = await page.$$('.map-icon-shrine');
    const subways = await page.$$('.map-icon-subway');
    assert.ok(stores.length > 0 && shrines.length > 0 && subways.length > 0);
    const rows = [];
    for (const icon of [...stores.slice(0, 3), shrines[0], subways[0]]) {
      const b = await icon.boundingBox();
      const tip = await icon.getAttribute('data-tip');
      for (const [axis, n] of [['x', b.width], ['y', b.height]]) {
        const seq = [];
        for (let d = 0; d <= n; d += 1) {
          const x = axis === 'x' ? b.x + d : b.x + b.width / 2;
          const y = axis === 'y' ? b.y + d : b.y + b.height / 2;
          await page.mouse.move(x, y);
          seq.push(await page.evaluate(() => (document.querySelector('.map-icon-tip').hidden ? '.' : '#')));
        }
        await page.mouse.move(0, 0);
        rows.push(`${tip} ${axis} ${Math.round(b.width)}x${Math.round(b.height)}: ${seq.join('')}`);
      }
    }
    console.log(rows.join('\n'));
    const flicker = rows.filter((r) => /#\.+#/.test(r.split(': ')[1]));
    assert.deepEqual(flicker, [], 'tip turns off inside the icon');
  } finally {
    clearTimeout(kill);
    await close();
  }
});
