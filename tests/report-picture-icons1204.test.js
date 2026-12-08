// SHOT1204: since the Nov 30 icon change (style.css ICONSK) every report picture taken with the
// game's UI drew each Modern top bar icon (Quests, Make, Map, Imagination, Mail, Report, Sound,
// Menu, the phone pill's Full screen and Social) as a short "/". Modern paints those icons on the
// button's ::before (`content: "" / ""; background: var(--bar-icon) ...`); modern-screenshot copies
// a pseudo-element's content with its quotes taken out (so the alt text's "/" is drawn) and puts
// its rules in the SVG's stylesheet, where it never inlines a url() (so the icon itself is lost:
// a picture drawn from an SVG loads nothing). The copy now gets the content without its alt text
// and every pseudo-element picture as a data: URL.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { markPseudos, pictureLinks, pseudoContent, restorePseudos } from '../public/js/features/bug-report-feature.js?v=c3e14652';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const report = read('public/js/features/bug-report-feature.js');
const css = read('public/style.css');

// —— A tiny DOM: elements with attributes, children, and pseudo-element styles ——
class El {
  constructor(tag, { id = '', hidden = false, style = {}, before = null, after = null } = {}) {
    Object.assign(this, { nodeType: 1, tagName: tag, id, hidden, style, before, after, children: [], attrs: {}, ownerDocument: null });
  }
  add(...kids) { this.children.push(...kids); return this; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  hasAttribute(k) { return k in this.attrs; }
  removeAttribute(k) { delete this.attrs[k]; }
  appendChild(node) { this.children.push(node); return node; }
  all() { return this.children.flatMap((c) => (c.all ? [c, ...c.all()] : [c])); }
  matches(sel) { const m = /^\[(.+)\]$/.exec(sel); return Boolean(m && m[1] in this.attrs); }
  querySelectorAll(sel) { return this.all().filter((n) => n.matches?.(sel)); }
}
const decl = (props) => ({ ...props, getPropertyValue: (name) => props[name] ?? '' });
const win = {
  getComputedStyle(node, pseudo) {
    if (pseudo === '::before') return decl(node.before || { content: 'none' });
    if (pseudo === '::after') return decl(node.after || { content: 'none' });
    return decl({ display: node.style.display || 'block' });
  },
};

const ICON = 'url("http://127.0.0.1/assets/ui/menu/quests.svg?v=5630c2d6")';
function topBar() {
  // style.css ICONSK: the icon on ::before, the line SVG hidden.
  const quest = new El('BUTTON', { id: 'quest-btn', before: { content: '"" / ""', 'background-image': ICON } });
  // A gradient-only pseudo-element copies fine and is left alone.
  const ring = new El('SPAN', { before: { content: '""', 'background-image': 'conic-gradient(red, blue)' } });
  // Text with alt text: the copy would draw "✓ /".
  const tick = new El('SPAN', { after: { content: '"✓" / ""' } });
  // A closed window: never copied, so never measured (nor are its children).
  const closedChild = new El('BUTTON', { before: { content: '"" / ""', 'background-image': ICON } });
  const closed = new El('DIV', { style: { display: 'none' } }).add(closedChild);
  // Classic's stats plate: a mask already inline as a data: URL copies fine.
  const plate = new El('DIV', { before: { content: '""', 'mask-image': 'url("data:image/svg+xml,%3Csvg xmlns=\'x\' fill=\'url(%23g)\'/%3E")' } });
  const wrap = new El('DIV', { id: 'wrap' }).add(new El('DIV').add(quest, ring), tick, closed, plate);
  return { wrap, quest, ring, tick, closed, closedChild, plate };
}

describe('SHOT1204 a pseudo-element\'s content as the report picture draws it', () => {
  it('takes off the alt text after a slash outside strings and brackets', () => {
    assert.deepEqual(pseudoContent('"" / ""'), { main: '""', alt: true });
    assert.deepEqual(pseudoContent('"✓" / ""'), { main: '"✓"', alt: true });
    assert.deepEqual(pseudoContent('"→" / "next"'), { main: '"→"', alt: true });
    assert.deepEqual(pseudoContent('""'), { main: '""', alt: false });
    assert.deepEqual(pseudoContent('"a / b"'), { main: '"a / b"', alt: false }, 'a slash inside a string is text');
    assert.deepEqual(pseudoContent('"say \\" / " / ""'), { main: '"say \\" / "', alt: true }, 'an escaped quote stays in its string');
    assert.deepEqual(pseudoContent('url(a/b.svg)'), { main: 'url(a/b.svg)', alt: false });
    for (const none of ['none', 'normal', '', null, undefined]) assert.equal(pseudoContent(none), null);
  });

  it('finds the url() pictures the copy cannot load (not data: URLs or #fragments)', () => {
    assert.deepEqual(pictureLinks(ICON), ['http://127.0.0.1/assets/ui/menu/quests.svg?v=5630c2d6']);
    assert.deepEqual(pictureLinks('linear-gradient(red, blue), url("http://a/c.png"), url(\'http://a/d.png\'), url(e.png), url("http://a/c.png")'), ['http://a/c.png', 'http://a/d.png', 'e.png']);
    assert.deepEqual(pictureLinks('url("data:image/svg+xml,%3Csvg fill=\'url(%23g)\'/%3E")'), []);
    assert.deepEqual(pictureLinks('url(#grad)'), []);
    assert.deepEqual(pictureLinks('none'), []);
  });
});

describe('SHOT1204 the copy draws pseudo-element icons and no "/"', () => {
  it('marks the drawn elements whose ::before or ::after the copy would get wrong, and takes the marks off', () => {
    const { wrap, quest, ring, tick, closedChild } = topBar();
    const topBarPlate = (w) => w.children.at(-1);
    const unmark = markPseudos(wrap, win);
    assert.deepEqual(JSON.parse(quest.getAttribute('data-shot-pseudo')), [{ which: 'before', content: '""', images: { 'background-image': ICON } }]);
    assert.deepEqual(JSON.parse(tick.getAttribute('data-shot-pseudo')), [{ which: 'after', content: '"✓"', images: {} }]);
    assert.equal(ring.getAttribute('data-shot-pseudo'), null, 'a gradient copies as it is');
    assert.equal(topBarPlate(wrap).getAttribute('data-shot-pseudo'), null, 'a data: picture copies as it is');
    assert.equal(closedChild.getAttribute('data-shot-pseudo'), null, 'a closed window is not copied, so not marked');
    unmark();
    assert.equal(wrap.all().filter((n) => n.hasAttribute('data-shot-pseudo')).length, 0);
  });

  it('the copy gets one stylesheet: the content without alt text, each picture as a data: URL', async () => {
    const { wrap, quest, tick } = topBar();
    markPseudos(wrap, win);
    // The library copies attributes (marks included): the marked page stands in for its copy.
    wrap.ownerDocument = { createElement: (tag) => new El(tag.toUpperCase()) };
    const asked = [];
    const fixed = await restorePseudos(wrap, async (url) => { asked.push(url); return 'data:image/svg+xml;base64,PHN2Zy8+'; });
    assert.equal(fixed, 2);
    assert.deepEqual(asked, ['http://127.0.0.1/assets/ui/menu/quests.svg?v=5630c2d6']);
    const sheet = wrap.children.at(-1);
    assert.equal(sheet.tagName, 'STYLE');
    const qid = quest.getAttribute('data-shot-pid');
    const tid = tick.getAttribute('data-shot-pid');
    assert.ok(qid && tid && qid !== tid);
    assert.ok(sheet.textContent.includes(`[data-shot-pid="${qid}"]::before { content: "" !important; background-image: url("data:image/svg+xml;base64,PHN2Zy8+") !important; }`), sheet.textContent);
    assert.ok(sheet.textContent.includes(`[data-shot-pid="${tid}"]::after { content: "✓" !important; }`), sheet.textContent);
    assert.doesNotMatch(sheet.textContent, /\/ ""/, 'no alt text left to draw');
    assert.equal(wrap.all().filter((n) => n.hasAttribute?.('data-shot-pseudo')).length, 0);
  });

  it('a picture that cannot be read keeps its address (the copy is no worse than before)', async () => {
    const { wrap } = topBar();
    markPseudos(wrap, win);
    wrap.ownerDocument = { createElement: (tag) => new El(tag.toUpperCase()) };
    await restorePseudos(wrap, async (url) => url);
    assert.match(wrap.children.at(-1).textContent, /background-image: url\("http:\/\/127\.0\.0\.1\/assets\/ui\/menu\/quests\.svg\?v=5630c2d6"\) !important/);
  });

  it('capturePictureWithUi marks the page before the copy, fixes the copy, and takes the marks off', () => {
    const body = report.slice(report.indexOf('export async function capturePictureWithUi'));
    assert.match(body, /const unmarkPseudos = markPseudos\(root\);/);
    assert.match(body, /unmark = \(\) => \{ unmarkScrolls\(\); unmarkForms\(\); unmarkPseudos\(\); \}/);
    assert.match(body, /onCloneNode: async \(clone\) => \{[^}]*await restorePseudos\(clone\); \}/);
  });

  it('the Modern top bar still paints its icons on ::before (the case this covers)', () => {
    const block = css.slice(css.indexOf('/* === ICONSK'), css.indexOf('/* === end ICONSK'));
    assert.match(block, /#social-btn\)::before \{\s*content: "" \/ ""; width: 22px; height: 22px; background: var\(--bar-icon, none\) center \/ contain no-repeat;/);
    for (const id of ['quest', 'make', 'map', 'imagination', 'mail', 'bug', 'sound', 'more', 'fullscreen', 'social']) {
      assert.match(block, new RegExp(`#${id}-btn \\{ --bar-icon: url\\(`), id);
    }
  });
});
