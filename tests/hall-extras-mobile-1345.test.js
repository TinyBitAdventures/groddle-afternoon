/**
 * #1345: Mobile Group ID card title+group overflow & Group Vault tiny in landscape.
 * - `.hx-win` mounts inside `#game-root` (falling back to `document.body`) so it inherits
 *   `--pack-live-height` and `--safe-t`, has `box-sizing: border-box`, and uses compact top/max-height
 *   under `@media (max-height: 520px)` so the Group Vault is comfortably tall and scrollable in landscape.
 * - `.hx-card` scales down up to `@media (max-width: 430px)` so 402px iPhone viewports do not clip.
 * - `.hx-card-plate` wraps its text in `.hx-card-plate-txt` (block with ellipsis, because flex containers
 *   ignore `text-overflow: ellipsis`), with a `title` tooltip carrying the full text.
 *
 * Run: node --test tests/hall-extras-mobile-1345.test.js
 */
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { FakeEl } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const src = readFileSync(join(root, 'public/js/features/hall-extras-feature.js'), 'utf8');

class DomEl extends FakeEl {
  constructor(tag) {
    super(tag);
    this.className = '';
    this.parent = null;
    this.isConnected = false;
  }
  append(...kids) {
    for (const k of kids) {
      if (k && typeof k === 'object') {
        k.parent = this;
        k.isConnected = true;
      }
      this.children.push(k);
    }
  }
  replaceChildren(...kids) {
    this.children = [];
    this.append(...kids);
  }
  remove() {
    if (this.parent) {
      const i = this.parent.children.indexOf(this);
      if (i >= 0) this.parent.children.splice(i, 1);
      this.parent = null;
    }
    this.isConnected = false;
  }
}

const findAll = (node, pred, out = []) => {
  if (!node || typeof node !== 'object') return out;
  if (pred(node)) out.push(node);
  for (const c of node.children || []) findAll(c, pred, out);
  return out;
};

describe('#1345 hall-extras CSS for landscape vault & mobile ID card', () => {
  it('sets box-sizing: border-box and landscape max-height rules on .hx-win', () => {
    assert.match(src, /\.hx-win \{[^}]*box-sizing: border-box;/);
    assert.match(src, /@media \(max-height: 520px\) \{[\s\S]*\.hx-win \{[^}]*top: calc\(max\(52px, 8vh\) \+ var\(--safe-t, 0px\)\);/);
    assert.match(src, /@media \(max-height: 520px\) \{[\s\S]*max-height: calc\(100dvh - max\(52px, 8vh\) - var\(--safe-t, 0px\) - var\(--pack-live-height, 76px\) - 8px\);/);
  });

  it('scales .hx-card down up to 430px viewports and uses a block .hx-card-plate-txt for ellipsis', () => {
    assert.match(src, /@media \(max-width: 430px\) \{ \.hx-card \{ zoom: 0\.86; \} \}/);
    assert.match(src, /\.hx-card-plate \{[^}]*padding: 0 12px;[^}]*overflow: hidden;/);
    assert.match(src, /\.hx-card-plate\.is-title \{[^}]*font-size: (?:10px|var\(--fs-2xs\));/);
    assert.match(src, /\.hx-card-plate-txt \{ display: block; min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; \}/);
  });
});

describe('#1345 hall-extras DOM mounting and ID card plates', () => {
  const docBefore = globalThis.document;
  after(() => {
    if (docBefore === undefined) delete globalThis.document;
    else globalThis.document = docBefore;
  });

  it('mounts .hx-win inside #game-root and wraps card plate text in .hx-card-plate-txt with title tooltips', async () => {
    const head = new DomEl('head');
    const body = new DomEl('body');
    const gameRoot = new DomEl('div');
    gameRoot.attrs.id = 'game-root';
    body.append(gameRoot);

    globalThis.document = {
      baseURI: 'https://groddle.localhost/',
      head,
      body,
      createElement: (t) => new DomEl(t),
      createTextNode: (t) => ({ textContent: String(t) }),
      getElementById: (id) => (id === 'game-root' ? gameRoot : null),
      querySelectorAll: () => [],
    };

    const { setHallDemo } = await import('../public/js/hall-demo.js?v=8982468a');
    const { setHallExtras } = await import('../public/js/hall-extras.js?v=26bb1e32');
    const { openGroupWindow } = await import('../public/js/features/hall-extras-feature.js?v=3f6b736e');

    setHallDemo('?halldemo=bank');
    setHallExtras(true);
    try {
      const engine = {
        mode: 'solo',
        pc: { currants: 500 },
        inv: {},
        setData() {},
        avatarPortrait: () => Promise.resolve(''),
      };
      const opened = openGroupWindow(engine, 1, 'card');
      assert.equal(opened, true);
      // Wait for async demo reload() to render the card tab.
      await new Promise((r) => setTimeout(r, 20));

      const winNode = gameRoot.children.find((c) => c.className === 'hx-win');
      assert.ok(winNode, '.hx-win is mounted inside #game-root');
      assert.equal(body.children.filter((c) => c.className === 'hx-win').length, 0, 'not mounted directly on body when #game-root exists');

      const namePlate = findAll(winNode, (n) => 'data-hx-card-name' in (n.attrs || {}))[0];
      const titlePlate = findAll(winNode, (n) => 'data-hx-card-title' in (n.attrs || {}))[0];
      assert.ok(namePlate, 'name plate rendered');
      assert.ok(titlePlate, 'title plate rendered');

      const nameTxt = findAll(namePlate, (n) => n.className === 'hx-card-plate-txt')[0];
      const titleTxt = findAll(titlePlate, (n) => n.className === 'hx-card-plate-txt')[0];
      assert.ok(nameTxt && nameTxt.textContent.length > 0, 'name wrapped in .hx-card-plate-txt');
      assert.ok(titleTxt && titleTxt.textContent.includes(','), 'title+group wrapped in .hx-card-plate-txt');
      assert.equal(namePlate.attrs.title, nameTxt.textContent, 'name plate carries full title tooltip');
      assert.equal(titlePlate.attrs.title, titleTxt.textContent, 'title plate carries full title tooltip');

      winNode.remove();
    } finally {
      setHallDemo(null);
      setHallExtras(false);
    }
  });
});
