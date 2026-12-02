#!/usr/bin/env node
/**
 * Every item Glitch kept from going down or coming back up by its own rule, and the rule the remake
 * has for it (root R64, 2026-12-01; report #867, Icons dropped as plain stacks).
 *
 * In GameServerJS a class refuses Drop or limits Pick up in its own code (items/include/takeable.js
 * takeable_drop_conditions 104-135 and the pickup conditions ask it):
 *   canDrop(pc)   a falsy ok hides Drop (no error) or greys it (an error);
 *   canPickup(pc) the same for Pick up;
 *   verbs.drop / verbs.pickup "conditions" written for the class instead of takeable's own.
 * The functions come flattened into each items/<class>.js (`// defined by <parent>`) or from an
 * `//#include include/<x>.js` line (include/icon.js). The remake copied these rules by hand, class by
 * class (G576 elements, G650 Crafty Bot, G1333 machines, the Garden Gnome, #867 Icons), so a class
 * built later on another's pattern missed its rule.
 *
 * The scan lists every GSJS class with a drop or pickup rule (glitchRules) and holds each to one entry
 * of RULES (first match by kind and class):
 *   remake      the remake's rule, with the file and the words that must stay there (marks), and
 *               `noSlot` when the class has no pack slot at all (js/pack-slots-data.js
 *               NO_SLOT_CLASSES: nothing in the pack to drop; Decorate places and lifts it);
 *   difference  a reasoned difference: not in the game (`unbuilt`: the item catalog says it isn't
 *               built), a rule that only relaxes takeable's own, or one that holds by construction;
 *   open        a rule the remake doesn't have yet, with what Glitch did (reported, not fixed).
 * tests/item-drop-pickup-rules.test.js fails on a class with a Glitch rule and no entry, a mark that
 * moved, a noSlot class with a slot, an `unbuilt` class that is built, and an entry naming a class
 * whose Glitch rule it doesn't have.
 *
 * CLI: node tools/items/drop-pickup-rules.mjs [--list]   counts; --list prints every row.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const GSJS_ITEMS = join(ROOT, '..', 'glitch-GameServerJS', 'items');

const ICONS = /^icon_(alph|cosma|friendly|grendaline|humbaba|lem|mab|pot|spriggan|tii|zille)$/;
const MACHINES = /^(blockmaker|fuelmaker|metalmaker|woodworker)$/;
const MACHINE_PARTS = /^(blockmaker_(chassis|engine|plates)|fuelmaker_(case|core|engine)|metalmaker_(mechanism|tooler)|woodworker_(chassis|fuser))$/;
const RARE = /^(antique_spigot|limited_edition_imitation_grichmas_yeti|million_currant_trophy|rube_potato|stoot_barfield_pullstring_doll|npc_cubimal_factorydefect_chick|pareidolic_cosma_toast)$/;
const NOTES = /^(note|note_hint|glitchmas_card|glitchmas_cracker_(factoid|joke)|teleportation_script(_imbued)?)$/;

/**
 * kind: 'drop' | 'pickup'; classes: a RegExp or a list; status: remake | difference | open.
 * marks: [[file from the game repo's root, words that must be in it]]; glitch: what Glitch did.
 */
export const RULES = Object.freeze([
  // ---- remake: the rule is here
  { kind: 'drop', classes: ICONS, status: 'remake', note: '#867: Drop greyed, "Use Place"; never on the shared floor',
    marks: [['public/js/features/giant-icons-feature.js', 'return giantForIcon(classTsid) ? PLACE_TEXT.useInstead : null;'], ['public/js/drops-mp.js', "if (ICON_CLASSES.has(c)) return 'icon';"]] },
  { kind: 'pickup', classes: ICONS, status: 'remake', note: 'a placed Icon in a home: Pick up for its owner only',
    marks: [['public/js/features/giant-icons-feature.js', "if (!v.visit) rows.push({ id: 'pickup'"]] },
  { kind: 'drop', classes: /^element_(red|green|blue|shiny)$/, status: 'remake', note: 'G576: no Drop row',
    marks: [['public/game.js', 'if (!inBag && isElementClass(classTsid)) return PACK_COPY.elementNoDrop;']] },
  { kind: 'pickup', classes: /^element_(red|green|blue|shiny)$/, status: 'remake', note: 'old ground stacks go back into a pouch only',
    marks: [['public/content.js', 'element_base canPickup returns {ok: 0}']] },
  { kind: 'drop', classes: /^trophy_/, status: 'remake', noSlot: true, note: 'no pack slot; Decorate sets it down in your own house',
    marks: [['public/js/home-trophies.js', 'trophy_base canDrop']] },
  { kind: 'pickup', classes: /^trophy_/, status: 'remake', noSlot: true, note: "a placed trophy is the owner's decor",
    marks: [['public/js/home-trophies.js', 'trophy_base canDrop']] },
  { kind: 'pickup', classes: /^(furniture_|bag_furniture_)/, status: 'remake', noSlot: true, note: "furniture is the owner's decor; storage empty first; placed doors stay",
    marks: [['public/js/home-decor.js', 'storage must be empty first'], ['public/js/home-floors.js', "cantPickUp: \"You can't pick up placed doors.\""]] },
  { kind: 'pickup', classes: ['bag_sdb'], status: 'remake', note: "the old Storage Display Box is the owner's decor",
    marks: [['public/js/old-house-storage.js', "export const OLD_SDB_CLASS = 'bag_sdb';"]] },
  { kind: 'drop', classes: ['bag_moving_box'], status: 'remake', note: 'never in the pack',
    marks: [['public/js/features/moving-box-feature.js', 'A box has no Pick up or Drop here']] },
  { kind: 'pickup', classes: ['bag_moving_box'], status: 'remake', note: 'Unpack, at home, for the owner',
    marks: [['public/js/features/moving-box-feature.js', 'A box has no Pick up or Drop here']] },
  { kind: 'drop', classes: ['machine_stand'], status: 'remake', note: 'G1333 / #781: Place is its drop',
    marks: [['public/js/features/home-machines-feature.js', 'return classTsid === MACHINE_STAND ? true : null;']] },
  { kind: 'pickup', classes: [MACHINES, MACHINE_PARTS, 'machine_stand'], status: 'remake', note: "a placed machine's own Pick up (Engineering, the owner)",
    marks: [['public/js/home-machines.js', "return { id: 'machine_pickup'"], ['public/js/home-machines.js', 'machine_part_base disassemble / pick up on the Machine Stand']] },
  { kind: 'drop', classes: ['npc_crafty_bot'], status: 'remake', note: 'G650: its own drop, in your house',
    marks: [['public/js/features/craftybot-feature.js', 'return classTsid === BOT ? true : null;']] },
  { kind: 'drop', classes: ['npc_garden_gnome'], status: 'remake', note: 'Drop greyed, "Use Place"',
    marks: [['public/js/features/garden-gnome-feature.js', 'return classTsid === GNOME_CLASS ? T.useInstead : null;']] },
  { kind: 'drop', classes: ['still'], status: 'remake', note: '"Don\'t litter!" in someone else\'s house',
    marks: [['public/js/features/supply-feature.js', "return classTsid === STILL.classTsid && othersHome(engine) ? \"This is someone else's house. Don't litter!\" : null;"]] },
  { kind: 'pickup', classes: ['still'], status: 'remake', note: "never on the shared floor (the owner's own); not while Hooch is being collected",
    marks: [['public/js/drops-mp.js', "still: 'works'"], ['public/js/features/supply-feature.js', 'STILL_TEXT.collectingSelf']] },
  { kind: 'drop', classes: ['game_box'], status: 'remake', note: 'not while playing',
    marks: [['public/js/features/swf-feature.js', 'return classTsid === GAME_BOX && playing() ? PLAY.noDrop : null;']] },
  { kind: 'drop', classes: ['juju_trowel', 'juju_paperweight', 'note_hint'], status: 'remake', note: "quest items (Carry That Weight): Drop greyed",
    marks: [['public/js/quest-rooms/catalog.js', 'items/juju_trowel.js, note_hint.js, juju_paperweight.js'], ['public/game.js', "if (tags.includes('quest-item')) return"]] },
  { kind: 'drop', classes: ['hogtied_piggy'], status: 'remake', note: 'R64: Drop greyed, "Use Release" (verbs.drop {state: null})',
    marks: [['public/js/features/animal-husbandry-feature.js', "return classTsid === 'hogtied_piggy' ? HERDKEEPING.useRelease : null;"]] },
  { kind: 'drop', classes: ['fox_bait', 'fox_brush'], status: 'remake', note: 'R64: "No littering in the Preserve"',
    marks: [['public/js/features/foxes-feature.js', 'return preserve && (classTsid === FOX_BAIT_ID || classTsid === FOX_BRUSH_ID) ? FOX_TEXT.noLittering : null;']] },
  { kind: 'drop', classes: ['note_pole'], status: 'remake', note: 'R64: Drop greyed, "Use Place"',
    marks: [['public/js/features/home-street-mp-feature.js', 'return classTsid === NOTE_POLE_CLASS ? T.useInstead : null;']] },
  { kind: 'pickup', classes: ['note_pole'], status: 'remake', note: 'a placed pole comes up at home only',
    marks: [['public/js/features/home-street-mp-feature.js', 'note_pole.js canPickup: at home']] },
  { kind: 'drop', classes: [/^pumpkin_(carved|lit)_\d$/, 'pumpkin'], status: 'remake', note: 'R64: carved and lit go down by Place; none while carving',
    marks: [['public/js/features/seasons-feature.js', 'if (CARVED_CLASSES.includes(classTsid) || LIT_CLASSES.includes(classTsid)) return SOURCE_LINES.usePlace;'], ['public/js/features/seasons-feature.js', "return classTsid === 'pumpkin' && carving ? SOURCE_LINES.noDropCarving : null;"]] },
  { kind: 'pickup', classes: /^pumpkin_(carved|lit)_\d$/, status: 'remake', note: "a placed pumpkin is a row in its placer's own save",
    marks: [['public/js/features/seasons-feature.js', 'state.placed.push(row);']] },
  { kind: 'pickup', classes: ['butterfly_milker', 'meat_collector', 'piggy_feeder'], status: 'remake', note: "set working in the owner's yard (own save); a visitor only looks",
    marks: [['public/js/features/yard-verbs-mp-feature.js', 'machine has no verb for a visitor']] },
  { kind: 'pickup', classes: /^magic_(butterfly|chicken|pig)_stick$/, status: 'remake', note: "in the owner's yard: a visitor's Pick up is greyed",
    marks: [['public/js/features/yard-verbs-mp-feature.js', "A stick's Pick up is disabled with the source's line"]] },
  { kind: 'pickup', classes: ['npc_garden_gnome'], status: 'remake', note: 'Pick up for its owner only',
    marks: [['public/js/features/garden-gnome-feature.js', "Its owner's alone: Teach, Flip and Pick up are hidden from anyone else"]] },
  { kind: 'pickup', classes: /^npc_cubimal_(?!factorydefect_)|^npc_combat_cubimal$/, status: 'remake', note: 'not while it races or fights',
    marks: [['public/js/features/cubimal-race-feature.js', 'While it races it cannot be picked up (canPickup 525).'], ['public/js/features/cubimal-battle-feature.js', 'canPickup 525: its owner only']] },
  { kind: 'pickup', classes: ['bag_elemental_pouch'], status: 'remake', note: 'Element Handling first',
    marks: [['public/js/elemental-pouch.js', '{ ok: false, msg: PICKUP_BLOCKED }']] },
  { kind: 'pickup', classes: ['special_item_that_only_beta_testers_get'], status: 'remake', note: 'not while it moves about',
    marks: [['public/js/funpickle.js', 'else if (inUse) reason = IN_USE_REASON;']] },
  { kind: 'pickup', classes: /^sno_cone_/, status: 'remake', note: 'a dropped cone comes back only at home',
    marks: [['public/js/features/sno-cones-feature.js', 'SNO_CONE_TEXT.pickupRefused']] },
  { kind: 'pickup', classes: ['npc_piggy_explorer'], status: 'remake', note: 'Ilmenskie Jones: once',
    marks: [['public/content.js', 'enabled: Boolean(rescue?.metJones) && !rescue?.pickedUpJones,']] },

  // R64 second lane (Austin 2026-12-01: "Owner only, like Glitch"; "Close the seven smaller drop and pickup differences now")
  { kind: 'pickup', classes: RARE, status: 'remake', note: 'rare_item canPickup: only its owner, the dropper ("This does not belong to you!"); online the server (drops.go) and the site (LedgerDrop::give) refuse the take too',
    marks: [['public/js/ground-rules.js', 'return by > 0 && by !== mine ? GROUND_RULE_TEXT.rare : \'\';'], ['public/js/features/drops-mp-feature.js', 'return rarePickupRule(target.state.classTsid, target.state.by?.id, session.client.me?.id);'], ['tools/build-realtime-trade.mjs', "if (it.parents.includes('rare_item')) tradeable[it.id].rare = true;"]] },
  { kind: 'drop', classes: MACHINE_PARTS, status: 'remake', note: 'machine_part_base canDrop: with Engineering I, Drop greyed while a machine within 200 px takes the part next',
    marks: [['public/js/home-machines.js', 'export function partDropMachine(cls, near'], ['public/js/features/home-machines-feature.js', 'return (session && session.partDropBlock(classTsid)) || null;']] },
  { kind: 'drop', classes: ['pig_bait'], status: 'remake', note: 'pig_bait canDrop: "You can\'t do that here." in a race (the race courses, The Great Hog Haul)',
    marks: [['public/js/features/races-feature.js', 'return isRaceSceneTsid(tsid) || tsid === HOG_HAUL_STREET_ID ? GROUND_RULE_TEXT.pigBait : null;']] },
  { kind: 'drop', classes: ['glitchmas_cracker'], status: 'remake', note: 'verbs.drop: not while it is being pulled',
    marks: [['public/js/features/seasons-feature.js', "if (classTsid === 'glitchmas_cracker' && cracker) return SOURCE_LINES.crackerNoDrop;"]] },
  { kind: 'drop', classes: ['conch'], status: 'remake', note: 'verbs.drop: greyed after the Last Pilgrimage of Esquibeth until the Conch is blown',
    marks: [['public/js/features/ground-rules-feature.js', "return classTsid === 'conch' ? conchDropRule(classTsid, conchOpen(engine)) || null : null;"], ['public/js/features/index.js', 'FEATURES.push(groundRulesFeature);']] },
  { kind: 'pickup', classes: ['conch'], status: 'remake', note: 'verbs.pickup: greyed after the Last Pilgrimage of Esquibeth until the Conch is blown',
    marks: [['public/js/ground-rules.js', 'if (c === CONCH_CLASS && !conchOpen) return GROUND_RULE_TEXT.conchPickup;'], ['public/js/features/index.js', 'FEATURES.push(groundRulesFeature);']] },
  { kind: 'pickup', classes: NOTES, status: 'remake', note: 'note canPickup: none on a greeting location (Gentle Island, the Start streets)',
    marks: [['public/js/ground-rules.js', 'if (NOTES.has(c) && isGreetingStreet(street)) return GROUND_RULE_TEXT.note;'], ['public/js/features/index.js', 'FEATURES.push(groundRulesFeature);']] },
  { kind: 'pickup', classes: ['cup_of_water'], status: 'remake', note: 'verbs.pickup {state: null}: a cup set down is never picked back up',
    marks: [['public/js/ground-rules.js', 'if (c === CUP_OF_WATER_CLASS) return GROUND_RULE_TEXT.cup;'], ['public/js/features/index.js', 'FEATURES.push(groundRulesFeature);']] },
  { kind: 'pickup', classes: ['faded_heart'], status: 'remake', note: 'verbs.pickup: at home only (houses_is_at_home)',
    marks: [['public/js/ground-rules.js', 'if (c === FADED_HEART_CLASS && !atHome) return GROUND_RULE_TEXT.heart;'], ['public/js/features/index.js', 'FEATURES.push(groundRulesFeature);']] },

  // ---- difference: reasoned
  { kind: 'drop', classes: ['emotional_bear', 'butterfly_milker', 'meat_collector'], status: 'difference',
    reason: "relaxes, refuses nothing more: the class's own drop conditions are takeable's without the soulbound check (the collector and milker's drop is their Place, animal-husbandry-feature packDrop)" },
  { kind: 'pickup', classes: ['npc_crafty_bot'], status: 'difference',
    reason: "holds by construction: the bot stays in its owner's save and house (G641), so nobody else can reach it" },
  { kind: 'pickup', classes: ['fox_bait'], status: 'difference',
    reason: 'holds by construction: placed (ignited) bait is the fox feature\'s own figure, with no Pick up' },
  { kind: 'drop', classes: [/^mental_/, 'note_manor_mystery'], status: 'difference', unbuilt: true, reason: 'not in the game' },
  { kind: 'pickup', classes: [/^mental_/, 'pareidolic_cosma_toast', 'note_manor_mystery'], status: 'difference', unbuilt: true, reason: 'not in the game' },

  // ---- open: Glitch's rule, not in the remake yet (none since R64's second lane, 2026-12-01)
]);

/** Each `function <name>(...){ // defined by <parent>` body in `text`. */
function functions(text, name) {
  const out = [];
  const re = new RegExp(`^function ${name}\\(([^)]*)\\)\\{(?: \\/\\/ defined by (\\S+))?\\n([\\s\\S]*?)^\\}`, 'gm');
  for (const m of text.matchAll(re)) out.push({ by: m[2] || '', body: m[3].trim() });
  return out;
}

/** The `conditions` body of verbs.<verb> in `text`, or null. */
function verbConditions(text, verb) {
  const block = new RegExp(`verbs\\.${verb}\\s*=\\s*\\{([\\s\\S]*?)\\n\\};`).exec(text);
  if (!block) return null;
  const c = /"conditions"\s*:\s*function\(([^)]*)\)\{([\s\S]*?)\n\t\},/.exec(block[1]);
  return c ? c[2].trim() : null;
}

const firstLine = (s) => String(s || '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 2).join(' ').slice(0, 140);

/**
 * Every GSJS item class with a drop or pickup rule of its own:
 *   [{ cls, kind: 'drop'|'pickup', by: 'canDrop:<parent>' | 'verbs.drop' | ..., glitch: the first lines }]
 */
export function glitchRules(dir = GSJS_ITEMS) {
  const rows = [];
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.js')).sort()) {
    const cls = name.slice(0, -3);
    if (cls.startsWith('catalog')) continue;
    const text = readFileSync(join(dir, name), 'utf8');
    const inc = /^\/\/#include (.*)$/m.exec(text);
    const texts = [[cls, text]];
    for (const f of inc ? inc[1].split(',').map((s) => s.trim()) : []) {
      if (f.includes('takeable') || !existsSync(join(dir, f))) continue;
      texts.push([f, readFileSync(join(dir, f), 'utf8')]);
    }
    const seen = new Set();
    const add = (kind, by, body) => {
      if (seen.has(kind)) return;
      seen.add(kind);
      rows.push({ cls, kind, by, glitch: firstLine(body) });
    };
    for (const [from, t] of texts) {
      for (const f of functions(t, 'canDrop')) add('drop', `canDrop:${from === cls ? f.by : from}`, f.body);
      for (const f of functions(t, 'canPickup')) add('pickup', `canPickup:${from === cls ? f.by : from}`, f.body);
    }
    const drop = verbConditions(text, 'drop');
    if (drop && drop !== 'return this.takeable_drop_conditions(pc, drop_stack);') add('drop', 'verbs.drop', drop);
    const pickup = verbConditions(text, 'pickup');
    if (pickup && !/^return this\.takeable_pickup_conditions\(pc, drop_stack\);$/.test(pickup)) add('pickup', 'verbs.pickup', pickup);
  }
  return rows;
}

const matchOne = (pat, cls) => (pat instanceof RegExp ? pat.test(cls) : pat === cls);
export const entryMatches = (entry, cls) => (Array.isArray(entry.classes) ? entry.classes : [entry.classes]).some((p) => matchOne(p, cls));

/** The RULES entry for one class and kind, or null. */
export function entryFor(cls, kind) {
  return RULES.find((e) => e.kind === kind && entryMatches(e, cls)) || null;
}

/** Does every mark of `entry` still stand in its file? */
export function marksHold(entry, root = ROOT) {
  return (entry.marks || []).filter(([file, mark]) => !existsSync(join(root, file)) || !readFileSync(join(root, file), 'utf8').includes(mark));
}

/** Every Glitch rule and its entry: [{ cls, kind, by, glitch, entry }] (entry null: nothing says what the remake does). */
export function dropPickupReport({ dir = GSJS_ITEMS } = {}) {
  return glitchRules(dir).map((row) => ({ ...row, entry: entryFor(row.cls, row.kind) }));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const rows = dropPickupReport();
  const count = (s) => rows.filter((r) => (r.entry?.status || 'none') === s).length;
  console.log(`${rows.length} Glitch drop/pickup rules: remake ${count('remake')}, difference ${count('difference')}, open ${count('open')}, unlisted ${count('none')}`);
  for (const r of rows) {
    if (process.argv.includes('--list') || !r.entry || r.entry.status === 'open') {
      console.log(`${(r.entry?.status || 'UNLISTED').padEnd(10)} ${r.kind.padEnd(6)} ${r.cls} (${r.by}): ${r.entry?.glitch || r.entry?.note || r.entry?.reason || r.glitch}`);
    }
  }
}
