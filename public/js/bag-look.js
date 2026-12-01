/**
 * #870 (Austin 2026-12-01): Look inside a bag that is not in the pack, without picking it up.
 *
 * Glitch had no such verb. A bag's verbs were its sorts, magic sort, stack up, rename, pick up,
 * give and drop (items/bag_bigger.js 30-567, bag_generic.js the same, takeable.js); a bag on the
 * ground showed only its name, and a bag in a cabinet only its icon: CabinetDialog.as lets a slot
 * be dragged (onSlotMouseDown 448-470), never opened. Bags opened only in the pack
 * (PackDisplayManager.as 1101-1103). Ours: "Look inside" on a bag of your own lying on the ground
 * (features/bags-feature.js) and on a bag in a cabinet of your own (features/home-storage-feature.js,
 * js/ui/storage-windows.js), a list to read of what it holds: names, counts and icons, a bag inside
 * listed with what it holds under it. Nothing comes out from the list (Austin: look only).
 *
 * Only the owner looks: a bag with things in it that another player dropped never reaches this
 * page (the shared ground carries single stacks: drops.go, game.js dropPackBag), and a key-holder
 * in someone's house is not offered it, so no one sees what another player carries.
 *
 * Rules only here (no DOM): the words, the rows and who may look.
 */

export const BAG_LOOK_TEXT = Object.freeze({
  verb: 'look inside',
  button: 'Look inside',
  tooltip: 'See what is in this bag without picking it up',
  sub: (n) => (n ? `${n} ${n === 1 ? 'stack' : 'stacks'} inside` : 'Nothing inside'),
  empty: 'This bag is empty.',
  groundLast: 'Pick the bag up to use what is in it.',
  cabinetLast: 'Take the bag out to use what is in it.',
  inBag: (bag) => `in ${bag}`,
  innerNote: (n) => (n ? `${n} ${n === 1 ? 'stack' : 'stacks'} inside` : 'empty'),
});

/** Most rows a list draws (the biggest bag holds 16 stacks; a stored bag keeps up to 64). */
export const BAG_LOOK_MAX_ROWS = 80;

/** One held stack's class and count, whatever shape it was kept in ({ cls } or { classTsid }). */
function held(raw) {
  const cls = String(raw?.classTsid ?? raw?.cls ?? '');
  const count = Math.max(0, Math.floor(Number(raw?.count) || 0));
  return cls && count ? { cls, count, contents: Array.isArray(raw?.contents) ? raw.contents : null, name: typeof raw?.name === 'string' ? raw.name : '' } : null;
}

/**
 * The rows of a bag's list ({ key, icon, name, note }), in the bag's own order: "12 Cherries", one
 * of a thing by its name; a bag inside is a row of its own, named with what it holds, then its
 * stacks under it, each noted "in <that bag>". `view(cls, count)` -> { label, plural, icon } names each class.
 */
export function bagLookRows(contents, view, { depth = 0, path = 'r', parent = '' } = {}) {
  const rows = [];
  const list = (Array.isArray(contents) ? contents : []).map(held).filter(Boolean);
  list.forEach((h, i) => {
    if (rows.length >= BAG_LOOK_MAX_ROWS) return;
    const v = view(h.cls, h.count) || {};
    const label = h.name || v.label || h.cls;
    const name = h.count > 1 ? `${h.count} ${v.plural || label}` : label;
    const inner = h.contents ? h.contents.map(held).filter(Boolean) : null;
    const key = `${path}${i}`;
    const where = depth ? BAG_LOOK_TEXT.inBag(parent) : '';
    const note = inner ? [where, BAG_LOOK_TEXT.innerNote(inner.length)].filter(Boolean).join(', ') : where;
    rows.push({ key, icon: v.icon || '', name, note, depth, cls: h.cls, count: h.count });
    if (inner?.length && depth < 2) rows.push(...bagLookRows(inner, view, { depth: depth + 1, path: `${key}.`, parent: label }));
  });
  return rows.slice(0, BAG_LOOK_MAX_ROWS);
}

/** The list window's words: { title, sub, rows, last }. `label` is the bag's own name. */
export function bagLookView(label, contents, view, { where = 'ground' } = {}) {
  const rows = bagLookRows(contents, view);
  const stacks = (Array.isArray(contents) ? contents : []).map(held).filter(Boolean).length;
  return {
    title: String(label || 'Bag'),
    sub: BAG_LOOK_TEXT.sub(stacks),
    rows,
    last: stacks ? (where === 'cabinet' ? BAG_LOOK_TEXT.cabinetLast : BAG_LOOK_TEXT.groundLast) : BAG_LOOK_TEXT.empty,
  };
}

/**
 * Whether a cabinet slot offers Look inside: a bag, in a cabinet of your own (`owner` 0: the
 * home-storage feature's own cabinets; a key-holder visiting has the owner's id there).
 */
export function canLookInCabinetSlot(slot, owner, isBag) {
  return Boolean(slot && !owner && typeof isBag === 'function' && isBag(slot.classTsid));
}
