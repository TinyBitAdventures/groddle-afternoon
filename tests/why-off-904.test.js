/**
 * #904 (R60): a control that can't be used now says why on a tap, not only in a hover tooltip.
 *
 * - askOffReason (js/street-job-asks.js): the words a project ask says when you can't give to it.
 * - markOff (js/ui/why-off.js): an off control stays a focusable, tappable button with aria-disabled and
 *   its reason (the browser part is tests/project-ask-why-904.test.js, WebKit at 430x873).
 * - The sweep rule: no button in the game is greyed out with its reason only in `title` (a disabled
 *   button takes no tap, and a title shows only under a mouse). Three shapes are caught: a template
 *   `<button ... disabled ... title="...">`, `x.disabled = ...` next to `x.title = ...`, and one object
 *   with both `disabled:` and `title:`. Each place it can't see through is listed in ALLOWED with why.
 * Run: node --test tests/why-off-904.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { JOB_ASK_TEXT, askOffReason } from '../public/js/street-job-asks.js?v=f57a918e';
import { markOff, markWhyRow, WHY_OFF, WHY_ROW } from '../public/js/ui/why-off.js?v=98613a13';

const root = join(import.meta.dirname, '..');

describe('askOffReason: why a project ask takes nothing from you', () => {
  const item = { type: 'item', open: true, done: false, classId: 'pungent_sunrise' };
  it('an item you have none of names it and what the step still needs', () => {
    assert.equal(askOffReason(item, { open: true, have: 0, left: 2, plural: 'Pungent Sunrises' }), 'You have no Pungent Sunrises to give. This step needs 2 more.');
    assert.equal(askOffReason(item, { open: true, have: 3, left: 2, plural: 'Pungent Sunrises' }), '');
  });
  it('currants, a locked step, a hall not claimed, a busy give and work you can not do', () => {
    assert.equal(askOffReason({ ...item, type: 'currants' }, { open: true, have: 0, left: 50 }), JOB_ASK_TEXT.whyNoCurrants);
    assert.equal(askOffReason({ ...item, open: false }, { open: true, have: 0, left: 2 }), 'This step opens once the steps above it are done.');
    assert.equal(askOffReason(item, { open: false, unclaimed: true, lockedText: 'Opens once a group claims this project.' }), 'Opens once a group claims this project.');
    assert.equal(askOffReason(item, { open: true, have: 4, left: 2, busy: true }), JOB_ASK_TEXT.whyGiving);
    assert.equal(askOffReason({ type: 'work', open: true, done: false }, { open: true, work: { ok: false, msg: 'You need a Hoe.' } }), 'You need a Hoe.');
    assert.equal(askOffReason({ type: 'work', open: true, done: false }, { open: true, work: { ok: true } }), '');
  });
  it('a done step, or a project that is not open, says nothing', () => {
    assert.equal(askOffReason({ ...item, done: true }, { open: true, have: 0, left: 0 }), '');
    assert.equal(askOffReason(item, { open: false, have: 0, left: 2 }), '');
  });
  it('the words are plain: no em dashes, no "we"', () => {
    for (const t of [JOB_ASK_TEXT.whyNoItem('Planks', 3), JOB_ASK_TEXT.whyNoCurrants, JOB_ASK_TEXT.whyLocked, JOB_ASK_TEXT.whyGiving, JOB_ASK_TEXT.whyHire(250)]) {
      assert.doesNotMatch(t, /—|\bwe\b/i, t);
    }
  });
});

describe('markOff and markWhyRow', () => {
  /** Just enough of an element: attributes, title, disabled, readOnly. */
  const fake = (tag = 'BUTTON') => {
    const attrs = new Map();
    return {
      tagName: tag, title: '', disabled: true, readOnly: false, ownerDocument: null,
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      removeAttribute: (k) => attrs.delete(k),
      attrs,
    };
  };
  it('off: a working button with aria-disabled and its reason as title; on again clears them', () => {
    const b = fake();
    markOff(b, 'You still have attachments!');
    assert.equal(b.disabled, false, 'not a dead disabled button');
    assert.equal(b.getAttribute('aria-disabled'), 'true');
    assert.equal(b.getAttribute(WHY_OFF), 'You still have attachments!');
    assert.equal(b.title, 'You still have attachments!');
    markOff(b, '');
    assert.equal(b.getAttribute('aria-disabled'), null);
    assert.equal(b.getAttribute(WHY_OFF), null);
    assert.equal(b.title, '');
  });
  it('a field stays read-only while off; a row carries its reason', () => {
    const i = fake('INPUT');
    markOff(i, 'Set a price first.');
    assert.equal(i.readOnly, true);
    const li = fake('LI');
    markWhyRow(li, 'This step opens once the steps above it are done.');
    assert.equal(li.getAttribute(WHY_ROW), 'This step opens once the steps above it are done.');
  });
  it('a stand-in with no attributes stays the plain disabled control', () => {
    const b = { disabled: false, title: '' };
    markOff(b, 'Full');
    assert.deepEqual(b, { disabled: true, title: 'Full' });
  });
});

/** Places the scan can't see through, each with why it is not a hover-only reason. */
const ALLOWED = [
  { file: 'public/js/features/homes-feature.js', has: "disabled: !left.ok, title: left.msg", why: 'a home-builder model button: js/ui/home-builder.js button() marks it off', via: ['public/js/ui/home-builder.js', 'markOff(node, b.title)'] },
  { file: 'public/js/features/homes-feature.js', has: "disabled: !right.ok, title: right.msg", why: 'as above', via: ['public/js/ui/home-builder.js', 'markOff(node, b.title)'] },
  { file: 'public/js/features/homes-feature.js', has: "label: balconySwap && !nudge ? 'Swap' : 'Nudge', disabled: !canMove, title:", why: 'as above', via: ['public/js/ui/home-builder.js', 'markOff(node, b.title)'] },
  // Nudgery II's arrange bar (7fa581299b8): banner model buttons, drawn by the same button().
  { file: 'public/js/features/homes-feature.js', has: 'disabled: !canUndo, title: canUndo ?', why: 'arrange bar Undo: a home-builder banner button, marked off by button()', via: ['public/js/ui/home-builder.js', 'markOff(node, b.title)'] },
  { file: 'public/js/features/homes-feature.js', has: 'disabled: !canRedo, title: canRedo ?', why: 'arrange bar Redo: as above', via: ['public/js/ui/home-builder.js', 'markOff(node, b.title)'] },
  { file: 'public/js/features/homes-feature.js', has: 'disabled: !skill, title: skill ? ARRANGE_TEXT.gridTip', why: 'arrange bar Grid without Nudgery II: as above (arrangeNote also says it under the banner)', via: ['public/js/ui/home-builder.js', 'markOff(node, b.title)'] },
  { file: 'public/js/features/homes-feature.js', has: 'disabled: !skill, title: skill ? ARRANGE_TEXT.guidesTip', why: 'arrange bar Guides without Nudgery II: as above', via: ['public/js/ui/home-builder.js', 'markOff(node, b.title)'] },
  // Nudgery III's Steward tools (nudgery3): home-builder model buttons in the bar and the floating pops, drawn by the same button().
  { file: 'public/js/features/homes-feature.js', has: 'title: keys.length < 3 ? STEWARD_TOOLS_TEXT.fewToSpace', why: '#1538 the same for picked Icons and Garden Gnomes (thingGroupPop): the same floating pop, marked off by button()', via: ['public/js/ui/home-builder.js', 'markOff(node, b.title)'] },
  { file: 'public/js/features/homes-feature.js', has: 'disabled: t <= -TILT_MAX', why: 'Tilt left at the limit: as above', via: ['public/js/ui/home-builder.js', 'markOff(node, b.title)'] },
  { file: 'public/js/features/homes-feature.js', has: ': moved ? FIXTURE_TEXT.putOneBackTip : FIXTURE_TEXT.putOneBackOff', why: '#1715 Put it back on a built-in thing not moved: a floating-pop model button, marked off by button()', via: ['public/js/ui/home-builder.js', 'markOff(node, b.title)'] },
  { file: 'public/js/features/homes-feature.js', has: 'disabled: t >= TILT_MAX', why: 'Tilt right at the limit: as above', via: ['public/js/ui/home-builder.js', 'markOff(node, b.title)'] },
  { file: 'public/js/features/homes-feature.js', has: 'disabled: !slot, title: slot ? STEWARD_TOOLS_TEXT.layoutUsed', why: 'Use a layout not yet kept: as above', via: ['public/js/ui/home-builder.js', 'markOff(node, b.title)'] },
  { file: 'public/js/features/homes-feature.js', has: 'disabled: !steward(engine), title: steward(engine) ? STEWARD_TOOLS_TEXT.layoutsTip', why: 'arrange bar Layouts without Nudgery III: as above', via: ['public/js/ui/home-builder.js', 'markOff(node, b.title)'] },
  { file: 'public/js/features/homes-feature.js', has: "label: 'Pick up', disabled: Boolean(full), title: full", why: 'R64: a floor stack\'s Pick up with no pack room, as above', via: ['public/js/ui/home-builder.js', 'markOff(node, b.title)'] },
  { file: 'public/js/features/neighbours-mp-feature.js', has: 'disabled: here, title: here ? T.alreadyHere', why: 'row() marks a key action off with its title', via: ['public/js/features/neighbours-mp-feature.js', 'markOff(button, b.title)'] },
  { file: 'public/js/note-view.js', has: 'b.disabled = Boolean(disabled);', why: 'the branch with no reason: button() marks one with a title off', via: ['public/js/note-view.js', 'markOff(b, title)'] },
  { file: 'public/js/note-view.js', has: 'disabled: !opts.addEnabled, title: opts.addReason', why: 'button() marks it off with its reason', via: ['public/js/note-view.js', 'markOff(b, title)'] },
  { file: 'public/js/book-view.js', has: 'disabled: !leaf.edit.enabled, title: leaf.edit.enabled ? leaf.edit.tooltip : leaf.edit.reason', why: '#1545 a page\'s Edit in the book reader: openNoteView\'s button() marks it off with its reason (books.js pageEditVerb is off only with one: locked, waiting, or Write on\'s)', via: ['public/js/note-view.js', 'markOff(b, title)'] },
  { file: 'public/js/book-view.js', has: 'disabled: !opts.shelveEnabled, title: opts.shelveReason', why: 'button() marks it off with its reason (the Bookcase is full, or no Book to shelve)', via: ['public/js/book-view.js', 'markOff(b, title)'] },
  { file: 'public/js/features/vine-radio-feature.js', has: "disabled: !check.ok, title: check.ok ? '' : check.text", why: 'the reason is written beside it (vr-buy-have)' },
  { file: 'public/js/home-ticket.js', has: 'title: verb.tooltip, disabled: have < 1', why: 'the title is the style\'s description, not a reason; the card counts the tickets you have' },
  { file: 'public/js/ui/storage-windows.js', has: 'buy.disabled = busy || most < 1;', why: 'the reason is the status line under it (hst-note, role=status)' },
];

/** Every hover-only reason the scan sees: `file: line`. */
export function hoverOnlyReasons(base = root) {
  const files = [];
  const walk = (d) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) { if (!/^(vendor|builder)$/.test(f)) walk(p); } else if (p.endsWith('.js')) files.push(p);
    }
  };
  walk(join(base, 'public/js'));
  files.push(join(base, 'public/game.js'), join(base, 'public/content.js'));
  const hits = [];
  for (const f of files) {
    if (f.endsWith(join('ui', 'why-off.js'))) continue;
    const rel = relative(base, f);
    const lines = readFileSync(f, 'utf8').split('\n');
    lines.forEach((line, i) => {
      const s = line.replace(/aria-disabled/g, 'aria-off');
      const tag = /<button\b[^>]*\sdisabled\b[^>]*\stitle=|<button\b[^>]*\stitle="[^"]*"[^>]*\sdisabled\b/.test(s);
      const obj = /\bdisabled:\s*[^,}]+,[^}]*\btitle:\s*[^,}]|\btitle:\s*[^,}]+,[^}]*\bdisabled:\s*[^,}]/.test(s) && !/disabled:\s*false\b/.test(s);
      const m = s.match(/(\b[\w$]+)\.disabled\s*=\s*(?!false\b)/);
      const pair = m && [lines[i - 1] || '', lines[i + 1] || ''].some((n) => new RegExp(`(^|[^\\w$.])${m[1].replace('$', '\\$')}\\.title\\s*=`).test(n));
      if (tag || obj || pair) hits.push({ file: rel, line: line.trim(), at: i + 1 });
    });
  }
  return hits;
}

describe('the sweep rule (R60): no button greyed out with its reason only in a hover tooltip', () => {
  it('every hit is a known place that says its reason another way', () => {
    const left = hoverOnlyReasons().filter((h) => !ALLOWED.some((a) => a.file === h.file && h.line.includes(a.has)));
    assert.deepEqual(left.map((h) => `${h.file}:${h.at}: ${h.line}`), [], 'use markOff(button, reason) from js/ui/why-off.js (or list it in ALLOWED with why)');
  });
  it('each allowed place is still there, and the helper it leans on still marks it off', () => {
    const hits = hoverOnlyReasons();
    for (const a of ALLOWED) {
      assert.ok(hits.some((h) => h.file === a.file && h.line.includes(a.has)), `stale ALLOWED entry: ${a.file} ${a.has}`);
      if (a.via) assert.ok(readFileSync(join(root, a.via[0]), 'utf8').includes(a.via[1]), `${a.via[0]} no longer has ${a.via[1]}`);
    }
  });
  it('the places this sweep fixed use markOff', () => {
    const src = (p) => readFileSync(join(root, p), 'utf8');
    assert.match(src('public/game.js'), /data-mail-receive-away aria-disabled="true" data-why-off=/);
    assert.match(src('public/game.js'), /data-mail-delete aria-disabled="true" data-why-off="You still have attachments!"/);
    assert.match(src('public/game.js'), /markOff\(go, st\.fits \? '' : st\.why\);/);
    assert.match(src('public/game.js'), /markOff\(next, blocked\);/);
    assert.match(src('public/game.js'), /installWhyOff\(window\);/);
    assert.match(src('public/js/skills-panel.js'), /markOff\(btn, check\.msg\)/);
    assert.match(src('public/js/features/auctions-feature.js'), /markOff\(go, why\);/);
    assert.match(src('public/js/features/teleportation-feature.js'), /markOff\(go, why\);/);
    assert.match(src('public/js/features/quest-offers-feature.js'), /markOff\(go, tip\);/);
    assert.match(src('public/js/ui/projects-sheet.js'), /markOff\(b, tip\)/);
    assert.match(src('public/js/ui/find-sellers-window.js'), /markOff\(visit, T\.alreadyHere\)/);
    assert.match(src('public/js/features/home-tower-feature.js'), /markOff\(b, check\.msg\)/);
    assert.match(src('public/js/features/craftybot-feature.js'), /markOff\(add, CRAFTYBOT_COPY\.queueFull\)/);
    assert.match(src('public/js/features/party-spaces-feature.js'), /markOff\(go, "You can't make a party teleporter from here\."\)/);
  });
});
