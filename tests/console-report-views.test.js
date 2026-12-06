// Reports on a phone (Austin 2026-12-05: "Reading the reports on my phone is cumbersome. Can we revamp the UI so
// it's easier to navigate around?"). Where the list and the open report stack (900 px and under), they are two
// views (groddle-afternoon-site console/console.js showView, data-console-view on the Reports panel): a row opens
// its report at the top at /console/reports/<id>/, and Back (the report's bar, or the browser's) shows the list
// again where it was, with its filter and search. The bar stays at the top of the report at every width: Back
// (stacked only), Previous and Next in the list as shown (replacing the address, so Back is still the list), its
// place, its status and its menu. Rows give the title two lines and start the line under it with the chips;
// touch screens lose the right-click hints and get 44 px buttons; the Minn bar's mark keeps its corner.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { HAS_SITE, sitePath, skipWithoutSite } from '../tools/repos.mjs';

const noCss = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
/** The body of the @media block that starts with `head` (balanced braces). */
function media(css, head) {
  const at = css.indexOf(head);
  assert.ok(at >= 0, head);
  let depth = 0;
  for (let i = css.indexOf('{', at); i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) return css.slice(at, i + 1);
  }
  return '';
}

describe('the Reports tab as two views (console/console.js, console.css)', { skip: skipWithoutSite }, async () => {
  const mod = HAS_SITE ? await import(pathToFileURL(sitePath('console/console.js')).href) : {};
  const src = (p) => readFileSync(sitePath(p), 'utf8');

  it('Previous and Next step through the list as shown, Next past the last row loads the older page', () => {
    const ids = [30, 29, 27, 12];
    assert.deepEqual(mod.reportStep(ids, 29, 1), { id: 27 });
    assert.deepEqual(mod.reportStep(ids, 29, -1), { id: 30 });
    assert.equal(mod.reportStep(ids, 30, -1), null, 'the first row has no Previous');
    assert.equal(mod.reportStep(ids, 12, 1), null, 'the last row has no Next when nothing older waits');
    assert.deepEqual(mod.reportStep(ids, 12, 1, true), { load: true }, 'Show older\'s page first');
    assert.equal(mod.reportStep(ids, 30, -1, true), null, 'an older page never makes a Previous');
    assert.equal(mod.reportStep(ids, 99, 1), null, 'a report the filter hides steps nowhere');
    assert.equal(mod.reportStep([], 0, 1, true), null);
    assert.equal(mod.reportPosition(ids, 27, 1030), '3 of 1030', 'of every report the filter and search match');
    assert.equal(mod.reportPosition(ids, 27, null), '3 of 4');
    assert.equal(mod.reportPosition(ids, 99, 1030), '');
    assert.doesNotMatch(mod.reportPosition(ids, 27, 4), /[—–]/);
  });

  it('the page draws the views\' switch and the report\'s bar, every old hook kept', () => {
    const page = src('src/AdminConsolePage.php');
    assert.match(page, /data-console-tabpanel="reports" data-console-view="list" hidden>/, 'the list first');
    const thread = page.slice(page.indexOf('<section class="console-panel console-thread"'), page.indexOf('data-console-thread-body hidden'));
    assert.match(thread, /<div class="console-thread-bar" role="toolbar" aria-label="Report" data-console-thread-bar hidden>/);
    assert.match(thread, /<button type="button" class="console-thread-back" data-console-thread-back>Reports<\/button>/);
    assert.match(thread, /aria-label="Previous report"[^>]*data-console-thread-prev>/);
    assert.match(thread, /aria-label="Next report"[^>]*data-console-thread-next>/);
    assert.match(thread, /data-console-thread-pos>/);
    assert.match(thread, /<span class="console-chip" data-console-thread-status><\/span>/, 'the status rides in the bar');
    assert.match(thread, /<button type="button" class="console-menu-btn" aria-haspopup="menu" aria-label="More for this report" data-console-thread-menu>⋯<\/button>/, 'so does the menu');
    for (const hook of ['data-console-thread-working', 'data-console-thread-unworking', 'data-console-thread-close', 'data-console-thread-reopen', 'data-console-thread-subject', 'data-console-thread-meta', 'data-console-context', 'data-console-picture-link', 'data-console-reply']) assert.ok(page.includes(hook), hook);
    assert.match(page, /ASSET_KEY = 'skin-(2[2-9]|[3-9]\d)'/, 'console.js and console.css changed, so their key moved');
  });

  it('a row opens its report from the list\'s view, and Back goes back to that entry; Previous and Next replace it', () => {
    const js = src('console/console.js');
    const open = js.slice(js.indexOf('async function openTicket('), js.indexOf('// == The list and the report as two views'));
    assert.match(open, /go\(\{ tab: 'reports', id \}, \{ push, state: push \? \(tickets\.view === 'list' \? \{ list: true \} : null\) : history\.state \}\);/);
    assert.match(open, /showView\('report'\);/);
    assert.match(js, /function backToList\(\) \{\n    if \(history\.state\?\.list\) return void history\.back\(\);\n    go\(\{ tab: 'reports', q: tickets\.q \}, \{ push: false \}\);\n    showView\('list'\);/, 'a report opened from a link goes to the list in its place');
    assert.match(js, /await openTicket\(to\.id, false, \{ push: false \}\);/, 'Previous and Next leave Back to the list');
    assert.match(js, /if \(to\?\.load\) \{ await loadTickets\(true\);/);
    // The browser's Back and Forward: the address decides the view.
    assert.match(js, /setSearch\(route\.q, \{ hash: false, fill: true, load: false \}\); showTab\('reports'\); showView\('list'\);/);
    // The list comes back where it was, the keyboard on the report's row, and a refresh keeps that focus.
    const view = js.slice(js.indexOf('function showView('), js.indexOf('function threadToTop('));
    assert.match(view, /Object\.assign\(listAt, \{ page: scrollY, pane: consoleBody\(\)\?\.scrollTop \|\| 0 \}\)/);
    assert.match(view, /scrollTo\(0, listAt\.page\);/);
    assert.match(view, /\[data-ticket="\$\{tickets\.open\}"\]`\)\?\.focus\(\{ preventScroll: true \}\)/);
    assert.match(js, /if \(focused\) list\.querySelector\(`\[data-ticket="\$\{focused\}"\]`\)\?\.focus\(\{ preventScroll: true \}\);/);
    assert.match(js, /const stackedQuery = globalThis\.matchMedia\?\.\('\(max-width: 900px\)'\);/, 'the same width as console.css\'s views');
    // A new report starts with What the game knew folded.
    assert.match(js, /if \(r\.ticket\.id !== tickets\.thread\?\.ticket\?\.id\) \$\('\[data-console-context\]'\)\.open = false;/);
  });

  it('rows: the title has the width, two lines; the chips start the line under it', () => {
    const js = src('console/console.js');
    const list = js.slice(js.indexOf('function renderTickets()'), js.indexOf('$(\'[data-console-tickets-empty]\').hidden'));
    assert.match(list, /el\('span', \{ class: 'console-ticket-top' \},\s*t\.unread \? [^\n]+\n\s*el\('b', \{\}, \.\.\.marked\(t\.subject \|\| '\(no words\)'\)\)\),/, 'nothing beside the title but the unread dot');
    assert.match(list, /el\('span', \{ class: 'console-sub console-ticket-meta' \},\s*chip\(t\.status\),/);
    const css = noCss(src('console/console.css'));
    assert.match(css, /\.console-ticket-top b \{[^}]*-webkit-line-clamp: 2;[^}]*overflow: hidden;/);
    assert.doesNotMatch(css, /\.console-ticket-top b \{[^}]*white-space: nowrap/, 'no single-line cut');
  });

  it('the stylesheet: two views when stacked, a bar that stays, touch sizes, one row of filters, the Minn bar\'s corner', () => {
    const css = noCss(src('console/console.css'));
    const stacked = media(css, '@media (max-width: 900px) {\n  .console-reports[data-console-view');
    assert.match(stacked, /\.console-reports\[data-console-view="list"\] > \.console-thread \{ display: none; \}/);
    assert.match(stacked, /\.console-reports\[data-console-view="report"\] > \.console-tickets \{ display: none; \}/);
    assert.match(stacked, /\.console \.console-thread-back \{ display: inline-flex;/, 'Back only where the views take turns');
    assert.match(stacked, /\.console-picture img \{ width: 100%; max-height: none; \}/, 'the picture full width');
    assert.match(stacked, /\.console-messages \{ max-height: none; overflow: visible; \}/);
    assert.match(css, /\.console \.console-thread-back \{ display: none; \}/);
    assert.match(css, /\.console-thread-bar \{ position: sticky; top: 0;/);
    assert.match(css, /\.console-thread \{ overflow: hidden; overflow: clip; \}/, 'clip, so the bar sticks to the pane\'s scroll');
    const touch = media(css, '@media (pointer: coarse) {');
    assert.match(touch, /\.console-tickets > \.console-hint, \.console-online \.console-panel-head > \.console-hint \{ display: none; \}/);
    assert.match(touch, /\.console \.console-ticket-menu, \.console \.console-step, \.console-thread-bar \.console-menu-btn \{ width: 44px; height: 44px;/);
    assert.match(touch, /\.console-menu button \{ min-height: 44px;/);
    const phone = media(css, '@media (max-width: 720px) {\n  .console-page { --site-nav-h: 46px; }');
    assert.match(phone, /\.console-filter \{[^}]*flex-wrap: nowrap;[^}]*overflow-x: auto;/, 'the filters in one row');
    assert.match(phone, /\.console-tickets > \.console-panel-head \{ position: sticky; top: 0;/);
    assert.match(phone, /\.console-head-mark, \.console \.console-head \.kicker \{ display: none; \}/, 'a slim console head');
    assert.match(phone, /font-size: 16px; \}/, 'no iOS zoom on a field');
    assert.match(phone, /body\.console-page:has\(#minn-cornerbar\) :is\(\.console-tickets > \.console-panel-head, \.console-thread-bar\) \{[^}]*padding-left: 66px;/);
    assert.match(phone, /body\.console-page:has\(#minn-cornerbar\) \.site-nav-app \.wordmark \{ padding-left: 66px; \}/);
    assert.match(phone, /body\.console-page:has\(#minn-cornerbar\) \.console-head \{[^}]*min-height: 62px; padding-left: 66px; \}/, 'the Console title clear of the mark');
    assert.match(phone, /body\.console-page:has\(#minn-cornerbar\) \.console-pane:has\(> \.console-body > \.console-reports\[hidden\]\) > \.console-head \{ position: sticky; top: 0;/, 'every other tab scrolls under the head, not the mark');
    assert.doesNotMatch(css, /#minn-cornerbar \{|#minn-bar[ {]/, 'the Minn bar itself is the engine\'s');
    // The tab chosen stays in the phone's row of tabs.
    assert.match(src('console/console.js'), /keepTabInView\(tabs\.find\(\(t\) => t\.dataset\.consoleTab === id\)\);/);
  });
});
