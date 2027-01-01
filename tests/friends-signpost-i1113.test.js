/** I1113: the Edit your signpost window is the post itself: five signs to press, a cross on each that has a friend. */
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { FRIENDS_SIGNPOST_STYLE, FRIEND_SIGNS, friendsSignpost } from '../public/js/ui/friends-signpost.js?v=ae2ce379';
import { HOME_STREET_TEXT, SIGNPOST_ARMS, signpostArms } from '../public/js/home-street-mp.js?v=df47a555';

const PUBLIC = new URL('../public/', import.meta.url);
const el = (tag, attrs = {}, text = '') => ({ tag, attrs, text, kids: [], append(...k) { this.kids.push(...k); }, addEventListener(_, fn) { this.click = fn; } });
const post = (o = {}) => {
  const log = [];
  const ul = friendsSignpost(el, { arms: signpostArms([{ position: 1, id: 7, name: 'Tansy' }]), T: HOME_STREET_TEXT, onSign: (i, n) => log.push(['sign', i, n?.name]), onRemove: (n) => log.push(['off', n.position]), ...o });
  return { ul, log };
};

it('has a sign for every arm, each a button, and a cross only where a friend is', () => {
  const { ul, log } = post();
  assert.equal(ul.kids.length, SIGNPOST_ARMS);
  assert.equal(FRIEND_SIGNS.length, SIGNPOST_ARMS);
  assert.deepEqual(ul.kids.map((li) => li.kids.map((b) => b.tag)), [['button'], ['button', 'button'], ['button'], ['button'], ['button']]);
  assert.equal(ul.kids[0].kids[0].kids[0].text, 'Add a friend');
  assert.equal(ul.kids[1].kids[0].kids[0].text, 'Tansy');
  assert.equal(ul.kids[1].kids[0].attrs['aria-label'], 'Tansy. Change this sign');
  assert.equal(ul.kids[1].kids[1].attrs['aria-label'], 'Take Tansy off your signpost');
  ul.kids[4].kids[0].click();
  ul.kids[1].kids[0].click();
  ul.kids[1].kids[1].click();
  assert.deepEqual(log, [['sign', 4, undefined], ['sign', 1, 'Tansy'], ['off', 1]]);
});

it('takes no press while a change is on its way', () => {
  const { ul } = post({ busy: true });
  assert.ok(ul.kids.flatMap((li) => li.kids).every((b) => b.disabled === true));
});

it('ships every picture it draws, and a cross and signs a finger can press', () => {
  const { ul } = post();
  const urls = [FRIENDS_SIGNPOST_STYLE, ...ul.kids.map((li) => li.attrs.style)].flatMap((s) => [...s.matchAll(/url\(([^)]+)\)/g)].map((m) => m[1]));
  assert.equal(new Set(urls).size, 7);
  for (const u of urls) assert.ok(existsSync(new URL(u, PUBLIC)), u);
  assert.ok(FRIEND_SIGNS.every((s) => s.h * 1.4 >= 44));
  assert.match(FRIENDS_SIGNPOST_STYLE, /\.hs-sign-off \{[^}]*width: 44px; height: 44px;/);
});

it('the window has the game\'s own lettering, and leaves you on the sign you saw to', () => {
  const src = readFileSync(new URL('js/features/home-street-mp-feature.js', PUBLIC), 'utf8');
  assert.ok(/font: var\(--fs-base\)\/var\(--lh-loose\) var\(--font-ui\)/.test(src));
  assert.ok(!/hs-panel[^\n]*--font-system/.test(src));
  assert.ok(/querySelector\(`\[data-hs-arm="\$\{at\}"\] \.hs-sign`\)\?\.focus\(\)/.test(src));
});
