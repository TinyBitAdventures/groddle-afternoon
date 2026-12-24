import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { FakeEl } from './fake-scene.js';
import { closeStorageWindow, filterPickItems, openPickDialog } from '../public/js/ui/storage-windows.js?v=c77791d2';

function makeDoc() {
  const head = new FakeEl('head');
  const body = new FakeEl('body');
  const findById = (node, id) => {
    if (!node || typeof node !== 'object') return null;
    if (node.id === id || node.attrs?.id === id) return node;
    for (const c of node.children || []) {
      const hit = findById(c, id);
      if (hit) return hit;
    }
    return null;
  };
  return {
    head,
    body,
    createElement(tag) {
      const el = new FakeEl(tag);
      el.remove = () => {
        for (const host of [head, body]) {
          const i = host.children.indexOf(el);
          if (i >= 0) host.children.splice(i, 1);
        }
      };
      return el;
    },
    getElementById(id) {
      return findById(body, id) || findById(head, id);
    },
  };
}

const ITEMS = [
  { cls: 'alchemical_tongs', label: 'Alchemical Tongs', icon: 'a.png', count: 1 },
  { cls: 'all_spice', label: 'Allspice', icon: 'b.png', count: 381 },
  { cls: 'bean_plain', label: 'Bean', icon: 'c.png', count: 743 },
  { cls: 'bean_seasoner', label: 'Bean Seasoner', icon: 'd.png', count: 1 },
  { cls: 'birch_syrup', label: 'Birch Syrup', icon: 'e.png', count: 20 },
  { cls: 'green_bean', label: 'Green Bean', icon: 'f.png', count: 5 },
];

afterEach(() => {
  closeStorageWindow();
});

describe('storage item picker search (js/ui/storage-windows.js)', () => {
  it('filterPickItems ranks prefix matches first and supports multi-word queries', () => {
    assert.equal(filterPickItems(ITEMS, '').length, ITEMS.length);
    assert.deepEqual(
      filterPickItems(ITEMS, 'bean').map((i) => i.cls),
      ['bean_plain', 'bean_seasoner', 'green_bean'],
    );
    assert.deepEqual(
      filterPickItems(ITEMS, 'bean seas').map((i) => i.cls),
      ['bean_seasoner'],
    );
    assert.deepEqual(filterPickItems(ITEMS, 'zzzzz'), []);
  });

  it('openPickDialog filters live, clears on Escape/clear button, and picks a sole match on Enter', () => {
    const prevDoc = globalThis.document;
    globalThis.document = makeDoc();
    try {
      const picked = [];
      const h = openPickDialog({
        title: 'Add an item',
        items: ITEMS,
        searchable: true,
        onPick: (cls) => picked.push(cls),
      });

      const search = h.root.all().find((n) => n.attrs?.['data-hst-search'] === '');
      const clearBtn = h.root.all().find((n) => n.attrs?.['data-hst-search-clear'] === '');
      const list = h.root.all().find((n) => n.attrs?.['data-hst-items'] === '');
      assert.ok(search, 'search input rendered');
      assert.equal(clearBtn.hidden, true);
      assert.equal(list.children.length, 6);

      // Filter to "birch" -> 1 match
      search.value = 'birch';
      search.fire('input');
      assert.equal(clearBtn.hidden, false);
      assert.equal(list.children.length, 1);
      assert.equal(list.all().find((n) => n.attrs?.['data-hst-item'])?.attrs?.['data-hst-item'], 'birch_syrup');

      // No match -> friendly empty state
      search.value = 'nonexistent';
      search.fire('input');
      assert.ok(list.all().some((n) => n.attrs?.['data-hst-empty'] === '' && /No matching items/i.test(n.textContent)));

      // Escape clears non-empty search without closing dialog
      search.fire('keydown', { key: 'Escape', preventDefault() {}, stopPropagation() {} });
      assert.equal(h.closed, false);
      assert.equal(search.value, '');
      assert.equal(list.children.length, 6);

      // Filter to single match and press Enter -> picks it and closes dialog
      search.value = 'allspice';
      search.fire('input');
      search.fire('keydown', { key: 'Enter', preventDefault() {} });
      assert.equal(h.closed, true);
      assert.deepEqual(picked, ['all_spice']);
    } finally {
      closeStorageWindow();
      globalThis.document = prevDoc;
    }
  });

  it('omits search on short non-searchable dialogs (<= 6 items) and shows it automatically for long lists (> 6)', () => {
    const prevDoc = globalThis.document;
    globalThis.document = makeDoc();
    try {
      const shortH = openPickDialog({ title: 'Pick a Giant', items: ITEMS.slice(0, 3), onPick() {} });
      assert.equal(shortH.root.all().some((n) => n.attrs?.['data-hst-search'] === ''), false);
      shortH.close();

      const longItems = [...ITEMS, { cls: 'nail', label: 'Snail', icon: 's.png', count: 12 }];
      const longH = openPickDialog({ title: 'Choose', items: longItems, onPick() {} });
      assert.equal(longH.root.all().some((n) => n.attrs?.['data-hst-search'] === ''), true);
      longH.close();
    } finally {
      closeStorageWindow();
      globalThis.document = prevDoc;
    }
  });
});
