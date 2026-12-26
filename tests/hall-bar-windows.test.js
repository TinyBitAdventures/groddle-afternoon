/**
 * The hall bar and the windows (players in a group's Hall Room, 2026-12-09: "menus are messed up"). The bar
 * is fixed top-centre at 58 px; the Group Cabinet, Decorate and People windows open at about the same
 * height, so the bar sat half over their tops at 1660x891 and showed a clipped sliver above them at
 * 1440x727. It now steps aside while one of them is open.
 */
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GAP, PLAY_PIECES, boxesOverlap, layoutProblems, phoneRegions } from '../public/js/ui/phone-layout.js?v=55d887ba';

const read = (p) => readFileSync(new URL(`../public/js/${p}`, import.meta.url), 'utf8');
const styleCss = () => readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');

it('the hall bar hides while the cabinet, Decorate or a People window is open', () => {
  const hall = read('features/group-hall-social-feature.js');
  const rule = hall.match(/body:has\((.+?)\) \.hall-bar \{ visibility: hidden; \}/);
  assert.ok(rule, 'the rule is in the hall CSS');
  const covers = rule[1].split(',').map((s) => s.trim());
  assert.deepEqual(covers, ['.hst-win', '.hall-deco', '.sw-shade:not([hidden])']);
  // Each names the window's own root as its module draws it.
  assert.match(read('ui/storage-windows.js'), /class: `hst-win\$\{/);
  assert.match(hall, /class: 'hall-deco'|className = 'hall-deco'|'hall-deco'/);
  assert.match(read('ui/social-window.js'), /class: 'sw-shade /);
});

it('#1396: .hall-bar avoids 50vw shrink-to-fit squeeze, truncates long hall names, and registers with phone-layout PLAY_PIECES', () => {
  const hall = read('features/group-hall-social-feature.js');
  const barRule = hall.match(/\.hall-bar \{([^}]*)\}/)?.[1] || '';
  assert.doesNotMatch(barRule, /left:\s*50%|translateX\(-50%\)/, 'no left:50% translateX(-50%) 50vw squeeze');
  assert.match(barRule, /left:\s*0;\s*right:\s*0;\s*margin-inline:\s*auto;\s*width:\s*fit-content;/);
  assert.match(barRule, /max-width:\s*calc\(100vw - 24px - var\(--safe-l, 0px\) - var\(--safe-r, 0px\)\);/);
  assert.match(barRule, /box-sizing:\s*border-box;/);
  assert.match(barRule, /border-radius:\s*var\(--radius-l, 16px\);/);

  const boldRule = hall.match(/\.hall-bar b \{([^}]*)\}/)?.[1] || '';
  assert.match(boldRule, /min-width:\s*0;/);
  assert.match(boldRule, /max-width:\s*100%;/);
  assert.match(boldRule, /overflow:\s*hidden;/);
  assert.match(boldRule, /text-overflow:\s*ellipsis;/);
  assert.match(boldRule, /white-space:\s*nowrap;/);

  assert.ok(PLAY_PIECES.some(([id, sel]) => id === 'hall' && sel === '.hall-bar'), 'registered in PLAY_PIECES');

  // 393px phone: hall bar sits cleanly under caption & buffs without colliding with notices or caption.
  const r = phoneRegions({
    width: 393,
    height: 852,
    safe: { t: 47, b: 34 },
    caption: { w: 377, h: 26 },
    buffs: { w: 120, h: 28 },
    play: [{ id: 'hall', w: 360, h: 52 }],
  });
  assert.ok(r.playAt.hall, 'hall gets a play slot');
  assert.equal(boxesOverlap(r.playAt.hall, r.caption), false, 'hall bar clears caption');
  assert.equal(boxesOverlap(r.playAt.hall, r.buffs), false, 'hall bar clears buffs');
  assert.ok(r.notices.top >= r.playAt.hall.bottom + GAP, 'notices sit below hall bar');
  assert.deepEqual(layoutProblems(r, { width: 393, height: 852 }).filter((x) => /play/.test(x)), []);
});

it('#1396: #street-nameplate on phone has a readable translucent pill backdrop, flex:none non-colliding counters, and max-content on narrow/is-under', () => {
  const css = styleCss();
  const phonePlate = css.match(/:root\.phone-layout\[data-ui="modern"\] #game-root #street-nameplate \{([^}]*)\}/)?.[1] || '';
  assert.match(phonePlate, /background:\s*color-mix\(/, 'phone nameplate has dark translucent pill backdrop');
  assert.match(phonePlate, /border-radius:\s*var\(--radius-pill\)/, 'phone nameplate uses pill radius');
  assert.doesNotMatch(phonePlate, /background:\s*none;/, 'phone nameplate is no longer bare over bright sky');

  assert.match(
    css,
    /:root\.phone-layout\[data-ui="modern"\] #game-root #street-nameplate #street-name \{[^}]*flex:\s*0 1 auto;[^}]*min-width:\s*0;[^}]*overflow:\s*hidden;[^}]*text-overflow:\s*ellipsis;[^}]*white-space:\s*nowrap;/,
    'street name truncates with ellipsis',
  );
  assert.match(
    css,
    /:root\.phone-layout\[data-ui="modern"\] #game-root #street-nameplate > :is\(\.smm-phone-btn, \.street-time-divider, #dametime-clock\) \{ flex: none; \}/,
    'clock and divider never shrink into favor counter',
  );
  assert.match(
    css,
    /\[data-ui="modern"\] \.street-nameplate\.is-placed\.is-under \{[^}]*width:\s*max-content;/,
    'is-under nameplate uses width: max-content so max-width governs',
  );
  assert.match(
    css,
    /@media \(max-width: 760px\) \{[\s\S]*?\[data-ui="modern"\] \.street-nameplate,\s*\[data-ui="modern"\] \.street-nameplate\.is-placed \{[^}]*width:\s*max-content;/,
    'max-width 760px nameplate uses width: max-content',
  );
  assert.match(
    css,
    /:root\.phone-layout\[data-ui="modern"\] \.hall-bar \{ top: var\(--pr-hall-t,/,
    'phone-layout positions .hall-bar from --pr-hall-t',
  );
});
