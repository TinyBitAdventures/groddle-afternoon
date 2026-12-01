// The real report window (js/features/bug-report-feature.js) on a bare page, as tests/g744-reports-older.test.js
// mounts it, for the phone checks of #866 and #880 in WebKit. Not a test file of its own.
//   openNewReport(browser, base, viewport, safe, devices): an iPhone context at `viewport` with the game's
//     --safe-* set by hand (Playwright cannot emulate env(safe-area-inset-*)), the new-report view open;
//   pictures(tab, n, w, h): n PNG pictures the shape of a phone's screenshot, for setInputFiles.

const PAGE = (w, h) => `<!doctype html><html data-ui="modern" class="touch-phone"><head>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="stylesheet" href="/style.css">
<style>body{margin:0}.top-actions{position:absolute;top:0;right:0;height:0;overflow:hidden}#game-root{position:relative;width:${w}px;height:${h}px;overflow:hidden;background:#7a9}</style></head>
<body><div class="top-actions"></div><div id="game-root"></div></body></html>`;

export async function openNewReport(browser, base, viewport, safe, devices) {
  const ctx = await browser.newContext({ ...devices['iPhone 15 Pro'], viewport, screen: viewport });
  const tab = await ctx.newPage();
  const errors = [];
  tab.on('pageerror', (e) => errors.push(String(e)));
  await tab.goto(`${base}/style.css`);
  await tab.setContent(PAGE(viewport.width, viewport.height), { waitUntil: 'load' });
  await tab.evaluate(async (s) => {
    for (const [k, v] of Object.entries(s)) document.documentElement.style.setProperty(`--safe-${k}`, `${v}px`);
    const json = (data) => new Response(JSON.stringify(data), { status: 200, headers: { 'Content-Type': 'application/json' } });
    window.fetch = async (url) => {
      const u = new URL(String(url), location.href);
      if (u.pathname.endsWith('/tickets')) return json({ tickets: [], unread: 0, more: false });
      if (u.pathname.endsWith('/tickets/unread')) return json({ unread: 0 });
      return new Response('abcdef1234');
    };
    const engine = { mode: 'multiplayer', started: true, setData: () => {}, toast: () => {}, player: { x: 0, y: 0 } };
    const { bugReportFeature } = await import('/js/features/bug-report-feature.js');
    bugReportFeature.onTick(0, 0, engine);
    window.groddleBugReport.open('new');
    await new Promise((r) => setTimeout(r, 400));
  }, safe);
  return { ctx, tab, errors };
}

export async function pictures(tab, n, w, h) {
  const urls = await tab.evaluate(({ n, w, h }) => Array.from({ length: n }, (_, i) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = ['#c84', '#48c', '#8c4', '#c48'][i % 4];
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff';
    g.font = '120px sans-serif';
    g.fillText(String(i + 1), 40, 160);
    return c.toDataURL('image/png');
  }), { n, w, h });
  return urls.map((u, i) => ({ name: `IMG_${100 + i}.png`, mimeType: 'image/png', buffer: Buffer.from(u.split(',')[1], 'base64') }));
}
