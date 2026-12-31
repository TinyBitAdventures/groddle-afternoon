/**
 * I1211 (Austin 2026-12-31): the info card of an animal, tree, patch, rock or another thing you harvest, from the
 * small "i" in its menu's heading. Glitch's menus ended with "Info" (InteractionMenu.as 792, 879-890: every
 * itemstack's, its own GetInfoDialog); here the button sits in the heading, so the numbered keys stay as they are.
 *
 * The card is the pack's (js/ui/item-info-window.js) with what a thing in the world has: Tiny Speck's own
 * description and its tips (assets/content/item-info.json `things` and `items`, tools/item-info/build.mjs), and its
 * picture. No price, no pack slots, and no "Where to find it" (you are standing at one).
 *
 * THINGS: each class's name and picture. A thing with no words of its own (the Flamingo, the Swoonerfly) is not here,
 * and gets no button. tests/thing-info-i1211.test.js walks every one the streets have.
 */
const enc = (id) => `assets/sprites/encyclopedia/${id}.webp`;
const icon = (id) => `assets/sprites/icons/${id}.webp`;
const thing = (name, pic) => Object.freeze({ name, pic });
const rocks = (kind, name) => Object.fromEntries([1, 2, 3].map((n) => [`rock_${kind}_${n}`, thing(name, icon(`rock_${kind}_1`))]));
const plant = (id, name) => ({ [id]: thing(name, icon(id)) });

export const THINGS = Object.freeze({
  npc_piggy: thing('Piggy', enc('npc_piggy')),
  npc_chicken: thing('Chicken', enc('npc_chicken')),
  npc_butterfly: thing('Butterfly', 'assets/sprites/butterfly_rest_single.webp'),
  npc_batterfly: thing('Batterfly', icon('npc_batterfly')),
  npc_cactus: thing('Cactus', icon('npc_cactus')),
  npc_crab: thing('Crab', enc('npc_crab')),
  npc_dustbunny: thing('Dust Bunny', enc('npc_dustbunny')),
  npc_firefly: thing('Firefly', enc('npc_firefly')),
  npc_fox: thing('Fox', icon('npc_fox')),
  npc_kitty_chicken: thing('Heli Kitty', icon('npc_kitty_chicken')),
  npc_salmon: thing('Salmon', icon('salmon')),
  npc_sloth: thing('Sloth', enc('npc_sloth')),
  npc_squid: thing('Zzybzfrx', enc('npc_squid')),
  ...plant('trant_bean', 'Bean Tree'),
  ...plant('trant_bubble', 'Bubble Tree'),
  ...plant('trant_egg', 'Egg Plant'),
  ...plant('trant_fruit', 'Fruit Tree'),
  ...plant('trant_gas', 'Gas Plant'),
  ...plant('trant_spice', 'Spice Plant'),
  ...plant('wood_tree', 'Wood Tree'),
  ...plant('wood_tree_enchanted', 'Wood Tree'),
  ...plant('paper_tree', 'Paper Tree'),
  ...plant('patch', 'Patch'),
  ...plant('patch_dark', 'Dark Patch'),
  ...rocks('beryl', 'Beryl Rock'),
  ...rocks('dullite', 'Dullite Rock'),
  ...rocks('metal', 'Metal Rock'),
  ...rocks('sparkly', 'Sparkly Rock'),
  ...Object.fromEntries([1, 2, 3].map((n) => [`peat_${n}`, thing('Peat Bog', icon('peat_1'))])),
  ...plant('dirt_pile', 'Dirt Pile'),
  ...plant('dust_trap', 'Dust Trap'),
  ...plant('ice_knob', 'Ice Nubbin'),
  ...plant('jellisac', 'Jellisac Growth'),
  ...plant('mortar_barnacle', 'Mortar Barnacle'),
});

/** A baby on the ground is an item, with the card it has in the pack. */
const BABIES = new Set(['chick', 'piglet', 'caterpillar']);

/** Pure: the class whose card a menu's "i" opens, or '' for no button. */
export function thingInfoClass(target) {
  const cls = target?.classId === 'dropped_item' ? target.state?.classTsid : target?.classId;
  return Object.hasOwn(THINGS, String(cls)) || BABIES.has(cls) ? cls : '';
}
