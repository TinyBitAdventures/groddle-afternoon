/**
 * #1180: Menu > Groups > a group > Members > Vote opened the Giant vote behind the Groups window.
 * The Vote button (features/group-hall-shrine-feature.js openVote) opens a storage window
 * (ui/storage-windows.js openPickDialog, .hst-win, CSS z 34); the Groups tab lives in the People
 * window (ui/social-window.js .sw-shade, z 74). The window stack (js/window-stack.js) kept the newest
 * on top only for modal dialogs, and a storage window is not one. Now the storage windows are in the
 * stack: one opened after the People window stands over it.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveTokens } from './css-tokens.js';
import { WINDOW_SELECTOR, createWindowStack, stackZ } from '../public/js/window-stack.js?v=0c4a6356';

const src = (p) => readFileSync(new URL(`../public/js/${p}`, import.meta.url), 'utf8');
const zOf = (file, sel) => {
  const css = resolveTokens(src(file));
  const m = css.match(new RegExp(`\\${sel} \\{[^}]*?z-index: ([^;]+);`));
  assert.ok(m, `${sel} z-index in ${file}`);
  const v = m[1].trim();
  const c = /^calc\((-?\d+) ([+-]) (\d+)\)$/.exec(v);
  return c ? Number(c[1]) + (c[2] === '+' ? 1 : -1) * Number(c[3]) : Number(v);
};

/**
 * A page of fixed windows, enough for createWindowStack. `rows`: { as, z, inner }: `as` the selector the
 * element answers to; `inner` (a selector) puts a child in it that answers to that one (the People window:
 * the modal .sw-win inside its .sw-shade, which is what stacks).
 */
function fakePage(rows) {
  const body = { tagName: 'BODY' };
  const doc = { body, documentElement: {}, defaultView: { getComputedStyle: (e) => ({ position: e.cssZ == null ? 'static' : 'fixed', zIndex: e.cssZ == null ? 'auto' : e.style.zIndex || String(e.cssZ) }) } };
  const sels = (sel) => sel.split(',').map((s) => s.trim());
  const all = [];
  const make = (as, z, parent) => {
    const e = {
      as, cssZ: z, style: { zIndex: '' }, dataset: {}, hidden: false, isConnected: true, parentElement: parent, id: '',
      getClientRects: () => (e.hidden || parent.hidden ? [] : [1]),
      querySelector: () => null,
      matches: (sel) => sels(sel).includes(as),
      closest: (sel) => (sels(sel).includes(as) ? e : parent.closest?.(sel) || null),
    };
    all.push(e);
    return e;
  };
  const els = rows.map(({ as, z, inner }) => {
    const e = make(as, z, body);
    if (inner) make(inner, null, e);
    return e;
  });
  doc.querySelectorAll = (sel) => all.filter((e) => e.matches(sel));
  const zNow = (e) => Number(e.style.zIndex || e.cssZ);
  return { doc, els, zNow };
}

describe('#1180 the Giant vote opens over the Groups window', () => {
  const shade = zOf('ui/social-window.js', '.sw-shade');
  const vote = zOf('ui/storage-windows.js', '.hst-win');

  it('the storage windows are in the window stack', () => {
    assert.ok(vote < shade, `the vote window's own z ${vote} is under the People window's ${shade} (why the stack must order them)`);
    assert.ok(WINDOW_SELECTOR.split(', ').includes('.hst-win'), '.hst-win in WINDOW_SELECTOR');
  });

  it('opened after the People window, the vote stands over it; alone it keeps its own z', () => {
    assert.deepEqual(stackZ([{ base: shade }, { base: vote }]), [shade, shade + 1]);
    const { doc, els, zNow } = fakePage([{ as: '.sw-shade', z: shade, inner: '[role="dialog"][aria-modal="true"]' }, { as: '.hst-win', z: vote }]);
    const [people, pick] = els;
    const stack = createWindowStack({ doc });
    stack.raise(people);
    stack.raise(pick);
    assert.ok(zNow(pick) > zNow(people), `vote ${zNow(pick)} over Groups ${zNow(people)}`);
    assert.equal(stack.top(), pick);
    // The People window closed: the vote is back at its own value.
    people.hidden = true;
    stack.restack();
    assert.equal(zNow(pick), vote);
  });

  it('the Groups window\'s Vote button opens that storage window', () => {
    const f = src('features/group-hall-shrine-feature.js');
    assert.match(f, /data-shrine-vote[\s\S]{0,200}openVote\(engine, job, g\.id\)/);
    assert.match(f, /return openPickDialog\(\{\s*title: HALL_SHRINE_TEXT\.voteTitle/);
    assert.match(src('ui/storage-windows.js'), /el\('section', \{ class: `hst-win\$\{/);
  });
});
