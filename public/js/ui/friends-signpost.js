/**
 * I1113: the home street's signpost in its Edit window, drawn as the post it is (SignpostDialog.as buildSignpost
 * 147-234): Tiny Speck's post and five crooked signs (TSEngineAssets signpost_friends_base, _sign_0..4 and _cancel,
 * baked three times their size), 0, 2 and 4 pointing right, 1 and 3 left. The names stay level to read well: Glitch turned
 * them with the wood. A sign is a button that chooses or changes its friend, the cross beside it takes one down.
 */

const ART = 'assets/ui/signpost/friends-';
/** Drawn 1.4 times Glitch's size, so a sign is a finger tall. */
const SCALE = 1.4;
/** Each sign's picture as Glitch laid it out: its width, height, and how far left or right it sits (switch 199-229). */
export const FRIEND_SIGNS = Object.freeze([[194, 40, 0], [194, 41, -7], [194, 36, 2], [195, 43, -11], [194, 39, 3]].map(([w, h, x]) => Object.freeze({ w, h, x })));

const px = (n) => `${Math.round(n * SCALE * 10) / 10}px`;

export const FRIENDS_SIGNPOST_STYLE = `
.hs-panel .hs-post-how { text-align: center; }
.hs-panel ul.hs-post { position: relative; display: flex; flex-direction: column; align-items: center; gap: ${px(3)}; padding: ${px(16)} 0 ${px(26)}; border-radius: var(--radius-lg); background: linear-gradient(var(--c-sky-88), color-mix(in srgb, var(--c-sky-88) 40%, var(--c-white))); }
.hs-panel ul.hs-post::before { content: ''; position: absolute; top: ${px(4)}; bottom: 0; left: 50%; width: ${px(47)}; margin-left: ${px(-23)}; background: url(${ART}post.webp) top / 100% auto no-repeat; }
.hs-panel ul.hs-post li { position: relative; left: var(--sign-x); flex-wrap: nowrap; width: var(--sign-w); height: var(--sign-h); padding: 0; border-radius: 0; background: none; }
.hs-panel .hs-sign { box-sizing: border-box; width: 100%; height: 100%; padding: 8px 3rem 0; border: 0; border-radius: var(--radius-md); background: var(--sign) center / 100% 100% no-repeat; color: var(--c-cream-97); font: 700 var(--fs-lg)/1.1 var(--font-ui); text-align: center; text-shadow: 0 1px 1px var(--c-black); cursor: pointer; }
.hs-panel .hs-sign > span { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow-wrap: anywhere; }
.hs-panel .hs-sign.is-empty { font-weight: 500; font-style: italic; }
.hs-panel .hs-sign.is-empty > span { opacity: 0.85; }
.hs-panel .hs-sign:hover:not(:disabled), .hs-panel .hs-sign:focus-visible { filter: brightness(1.18); }
.hs-panel .hs-sign:focus-visible, .hs-panel .hs-sign-off:focus-visible { outline: 3px solid var(--focus); outline-offset: 1px; }
.hs-panel .hs-sign:disabled { cursor: default; opacity: 0.8; }
.hs-panel .hs-sign-off { position: absolute; right: 6px; top: 50%; width: 44px; height: 44px; margin-top: -22px; padding: 0; border: 0; border-radius: var(--radius-round); background: url(${ART}cross.webp) center / 24px auto no-repeat; cursor: pointer; }
.hs-panel .hs-sign-off:hover:not(:disabled) { background-size: 28px auto; }
`;

/**
 * The post as a list of its five signs. `arms`: signpostArms's five ({ name } or null). `onSign(position, arm)` is a
 * press on a sign, `onRemove(arm)` on its cross. `T`: { emptyArm, changeSign(name), removeSign(name) }.
 */
export function friendsSignpost(el, { arms, busy = false, T, onSign, onRemove }) {
  const ul = el('ul', { class: 'hs-post', 'data-hs-arms': '' });
  FRIEND_SIGNS.forEach((s, i) => {
    const n = arms[i] || null;
    const li = el('li', { 'data-hs-arm': String(i), style: `--sign: url(${ART}sign-${i}.webp); --sign-w: ${px(s.w)}; --sign-h: ${px(s.h)}; --sign-x: ${px(s.x)}` });
    const sign = el('button', { type: 'button', class: `hs-sign${n ? '' : ' is-empty'}`, [`data-hs-${n ? 'change' : 'add'}`]: String(i), ...(n ? { 'aria-label': T.changeSign(n.name), title: n.name } : {}) });
    sign.append(el('span', {}, n ? n.name : T.emptyArm));
    sign.disabled = busy;
    sign.addEventListener('click', () => onSign(i, n));
    li.append(sign);
    if (n) {
      const off = el('button', { type: 'button', class: 'hs-sign-off', 'data-hs-remove': String(i), 'aria-label': T.removeSign(n.name), title: T.removeSign(n.name) });
      off.disabled = busy;
      off.addEventListener('click', () => onRemove(n));
      li.append(off);
    }
    ul.append(li);
  });
  return ul;
}
