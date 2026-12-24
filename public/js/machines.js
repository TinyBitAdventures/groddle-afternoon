/**
 * Machines (Woodworker, Fuelmaker, Metalmaker, Blockmaker): assembly from
 * vendor parts and the fuel tank that machine recipes burn.
 *
 * Source (glitch-GameServerJS, CC0):
 * - items/machine_stand.js: add_chassis needs Engineering I and 20 energy per
 *   component; assemble_woodworker / _metalmaker / _fuelmaker / _blockmaker
 *   list the three parts each machine takes. The archived item pages agree:
 *   "You'll need a Machine Stand, Woodworker Fuser, Woodworker Chassis and
 *   Machine Engine to assemble a Woodworker." (blockmaker_engine is the shared
 *   "Machine Engine".)
 * - items/<machine>.js machine_base: max_fuel 200, a fresh machine starts at
 *   max_fuel / 4 (onAssembled), refuel adds 50 per Fuel Cell and refuses when
 *   the tank has less than 50 room.
 * - players/inc_making.js: for making_type "machine" a recipe's fuel_cell
 *   input is fuel from the tank (tool_uses = fuel qty), not pack Fuel Cells.
 *
 * Remake: the machine is a pack tool like the Metalmaker always was here, the
 * stand is assembled in one go from the pack (60 energy for three
 * components), and the tank is the tool's condition in js/tools.js
 * (capacity 200, not repairable, refuelled here). The parts still sound one
 * by one while the install runs (assemblySounds, disassemblySounds).
 */

import { addItem, countItem, removeItem } from './inventory.js?v=f2b875a0';
import { getToolCondition, receiveToolCopy, setToolRemaining, toolCopies } from './tools.js?v=485be1b4';
import { distillingBonus, hasMasterAssembler, hasMasterExploder, machinePartInstallMs } from './imagination-effects.js?v=97efb054';
import { loseEnergy } from './metabolics.js?v=48f784bf';

export const MACHINE_STAND = 'machine_stand';
export const MACHINE_ENGINE = 'blockmaker_engine';
export const FUEL_CELL = 'fuel_cell';
export const ASSEMBLY_SKILL = 'engineering_1';
export const COMPONENT_ENERGY = 20;
export const MAX_FUEL = 200;
export const FRESH_FUEL = MAX_FUEL / 4;
export const FUEL_PER_CELL = 50;

/** machine_stand.js assemble_* verbs, in the order the parts go on. */
export const MACHINE_ASSEMBLIES = Object.freeze({
  woodworker: Object.freeze({ label: 'Woodworker', parts: Object.freeze(['woodworker_fuser', 'woodworker_chassis', MACHINE_ENGINE]) }),
  metalmaker: Object.freeze({ label: 'Metalmaker', parts: Object.freeze(['metalmaker_mechanism', 'metalmaker_tooler', MACHINE_ENGINE]) }),
  fuelmaker: Object.freeze({ label: 'Fuelmaker', parts: Object.freeze(['fuelmaker_case', 'fuelmaker_core', MACHINE_ENGINE]) }),
  blockmaker: Object.freeze({ label: 'Blockmaker', parts: Object.freeze(['blockmaker_chassis', MACHINE_ENGINE, 'blockmaker_plates']) }),
});

export const MACHINE_IDS = Object.freeze(Object.keys(MACHINE_ASSEMBLIES));

/** GSJS label / base_cost / description for the stand and every part. */
export const MACHINE_PART_ITEMS = Object.freeze({
  machine_stand: { label: 'Machine Stand', baseCost: 500, desc: 'This generic machine stand provides just the right foundation upon which many a machine can be built.  As with all good foundations, once assembled it cannot be moved.' },
  blockmaker_engine: { label: 'Machine Engine', baseCost: 2500, desc: "Install this engine, and your machine is one step closer to purring like the quintessential classic, thrumming like the deeply resonant inner chambers of Zille's enormous throat." },
  woodworker_fuser: { label: 'Woodworker Fuser', baseCost: 1750, desc: 'The business end of the hardworking woodworking Woodworker, this is the bit that actually works the wood. Responsible for fusing planks into boards, boards into posts, posts into beams and dreams into reality (as long as you dream of wood).' },
  woodworker_chassis: { label: 'Woodworker Chassis', baseCost: 1250, desc: 'One of the four essential parts of the Woodworker, the chassis is essential in helping every upstanding wannabe woodworker gird their woodworkerly loin-parts and whittle their brown stuff into something wonderful.' },
  metalmaker_mechanism: { label: 'Metal Machine Mechanism', baseCost: 1350, desc: 'The type of smooth, perfectly-honed mechanism you would expect from followers of Alph. Whatever function it is that this performs in the Metalmaker, it does it very, very well.' },
  metalmaker_tooler: { label: 'Metal Machine Tooler', baseCost: 1750, desc: 'Silvery, heavy, and glistening with hot oil, lump of machinery so beautiful, complex and well crafted that it must have been tooled in some kind of academy.' },
  fuelmaker_case: { label: 'Fuelmaker Case', baseCost: 1500, desc: 'Placed on an assembled Machine Stand, this Fuelmaker Case makes a good case for a stand to become a Fuelmaker.' },
  fuelmaker_core: { label: 'Fuelmaker Core', baseCost: 1250, desc: 'Install the Fuelmaker core and the final piece of the puzzle will be in place. Now you just need fuel to fuel the Fuelmaker.' },
  blockmaker_chassis: { label: 'Blockmaker Chassis', baseCost: 1500, desc: "It's commonly known that machines have 'personality'.  Add me to a regular ol' machine stand and forever imbue it with 'blockmaker' personality." },
  blockmaker_plates: { label: 'Blockmaker Plates', baseCost: 1250, desc: 'Made from only the finest Molybdenum this side of Shimla Mirch.  Once installed, the Blockmaker is complete.' },
  still: { label: 'Still', baseCost: 2000, desc: 'A basic Still for converting Grain, Corn, or the humble Potato into versatile, potent (if not smooth) Hooch.', isTool: true },
});

export function isMachine(classTsid) {
  return Boolean(MACHINE_ASSEMBLIES[classTsid]);
}

/**
 * What each part sounds like, in MACHINE_ASSEMBLIES order: [it lands, it is
 * fixed on, it comes off]. items/<machine>.js onApplyPart (the part lands:
 * state <part>1), onApplyPartStep step 2 (installed: state <part>2) and
 * onDisassemblePart (state <part>1Hold). Only the Blockmaker has plates, and
 * only it reuses its landing sounds on the way off (blockmaker.js 727-830);
 * the other three share one set (fuelmaker.js 726-835, metalmaker.js 801-910,
 * woodworker.js 726-835).
 */
const CASE_SOUNDS = Object.freeze(['CHASSIS1', 'CHASSIS2', 'FUELMAKER_CASE1']);
const CORE_SOUNDS = Object.freeze(['CHASSIS1', 'CHASSIS2', 'FUELMAKER_CORE1']);
const ENGINE_SOUNDS = Object.freeze(['ENGINE1', 'ENGINE2', 'FUELMAKER_ENGINE1']);
export const MACHINE_PART_SOUNDS = Object.freeze({
  woodworker: Object.freeze([CASE_SOUNDS, CORE_SOUNDS, ENGINE_SOUNDS]),
  metalmaker: Object.freeze([CASE_SOUNDS, CORE_SOUNDS, ENGINE_SOUNDS]),
  fuelmaker: Object.freeze([CASE_SOUNDS, CORE_SOUNDS, ENGINE_SOUNDS]),
  blockmaker: Object.freeze([
    Object.freeze(['CHASSIS1', 'CHASSIS2', 'CHASSIS1']),
    Object.freeze(['ENGINE1', 'ENGINE2', 'ENGINE1']),
    Object.freeze(['PLATES1', 'PLATES2', 'PLATES1']),
  ]),
});

/** onApplyPart's timer: a part's second step comes 1100 ms after it lands, when the parts go on by themselves. */
export const PART_STEP_MS = 1100;

/**
 * The sounds of an assembly, as [{ atMs, key }] from its start. The source put
 * each part on in two steps, a sound each, 1100 ms apart, 2200 ms a part when
 * a Master Assembler's machine built itself (checkAutoAssemble). Here all the
 * parts go on in one install of 2000 ms a part (1000 with Speedy Assembler),
 * so each part gets its share of that time: it lands a quarter of the way in
 * (the stand's own STAND1 opens the install) and is fixed on 55% of a share
 * later, which is the source's 1100 ms at 2000 ms a part.
 */
export function assemblySounds(machine, durationMs) {
  const parts = MACHINE_PART_SOUNDS[machine];
  const total = Number(durationMs) || 0;
  if (!parts || total <= 0) return [];
  const share = total / parts.length;
  const out = [];
  parts.forEach(([lands, fixed], i) => {
    const at = share / 4 + i * share;
    out.push({ atMs: Math.round(at), key: lands });
    out.push({ atMs: Math.round(at + (share * PART_STEP_MS) / 2000), key: fixed });
  });
  return out;
}

/**
 * The sounds of taking a machine apart, last part first. Part by part the
 * source played a part's sound when its 2000 ms disassembling overlay was up
 * (onDisassemble 1310-1359), then the part went to the pack: here three
 * quarters through each part's share of the time. Master Exploder's whole
 * machine went in one 6600 ms overlay with a part every 2200 ms, the first at
 * once (onFullyDisassemble 1362-1405, checkAutoDisassemble).
 */
export function disassemblySounds(machine, durationMs, { full = false } = {}) {
  const parts = MACHINE_PART_SOUNDS[machine];
  const total = Number(durationMs) || 0;
  if (!parts || total <= 0) return [];
  const share = total / parts.length;
  return [...parts].reverse().map(([, , off], i) => ({ atMs: Math.round(full ? i * share : (i + 0.75) * share), key: off }));
}

/** The part sounds of a pending assembly or disassembly (startAssembly / startDisassembly `pending`). */
export function machineWorkSounds(pending) {
  if (pending?.kind === 'assemble') return assemblySounds(pending.machine, pending.ms);
  if (pending?.kind === 'disassemble') return disassemblySounds(pending.machine, pending.ms, { full: pending.full === true });
  return [];
}

/**
 * Energy to put the parts on: 20 per component (add_chassis), or nothing with
 * Master Assembler, whose assemble_* verbs autoAssemble without a metabolic
 * cost (machine_stand.js:136-180, 759-768).
 */
export function assemblyEnergy(machine, upgrades = []) {
  const def = MACHINE_ASSEMBLIES[machine];
  if (!def) return 0;
  return hasMasterAssembler(upgrades) ? 0 : COMPONENT_ENERGY * def.parts.length;
}

/** Installing overlay per part (machine_base onApplyPart): 2000 ms, 1000 with Speedy Assembler. */
export function assemblyMs(machine, upgrades = []) {
  const def = MACHINE_ASSEMBLIES[machine];
  return def ? def.parts.length * machinePartInstallMs(upgrades) : 0;
}

/** Can the player assemble this machine from the pack right now? */
export function assemblyCheck(inv, pc, machine, learned = [], upgrades = []) {
  const def = MACHINE_ASSEMBLIES[machine];
  if (!def) return { ok: false, reason: 'unknown', msg: 'That is not a machine.' };
  if (countItem(inv, MACHINE_STAND) < 1) return { ok: false, reason: 'stand', msg: 'You need a Machine Stand.' };
  const missing = def.parts.filter((part) => countItem(inv, part) < 1);
  if (missing.length) {
    return { ok: false, reason: 'parts', missing, msg: `You need ${missing.map((id) => MACHINE_PART_ITEMS[id]?.label || id).join(', ')}.` };
  }
  if (!learned.includes(ASSEMBLY_SKILL)) return { ok: false, reason: 'skill', msg: 'You need to know Engineering to do this.' };
  const energy = assemblyEnergy(machine, upgrades);
  if (energy && (pc?.energy || 0) <= energy) return { ok: false, reason: 'energy', msg: "You don't have enough energy to do that!", energy };
  return { ok: true, energy, def, durationMs: assemblyMs(machine, upgrades) };
}

/**
 * Put the stand and three parts together into a working machine with a
 * quarter-full tank. Atomic: nothing changes unless every check passes.
 */
export function assembleMachine(inv, pc, toolState, machine, learned = [], upgrades = []) {
  const started = startAssembly(inv, pc, machine, learned, upgrades);
  if (!started.ok) return started;
  return finishAssembly(inv, toolState, started.pending);
}

/**
 * Take the stand and parts and pay the energy; the machine appears when the
 * installing overlays finish (finishAssembly). Atomic on failure.
 */
export function startAssembly(inv, pc, machine, learned = [], upgrades = [], now = Date.now()) {
  const check = assemblyCheck(inv, pc, machine, learned, upgrades);
  if (!check.ok) return check;
  removeItem(inv, MACHINE_STAND, 1);
  for (const part of check.def.parts) removeItem(inv, part, 1);
  // machine_stand.js 695: metabolics_lose_energy (nothing while dead).
  const energy = loseEnergy(pc, check.energy);
  return {
    ok: true,
    energy,
    durationMs: check.durationMs,
    pending: { kind: 'assemble', machine, energy, ms: check.durationMs, readyAt: now + check.durationMs },
    msg: `Installing the ${check.def.label}'s parts…${energy ? ` (-${energy} energy)` : ''}`,
  };
}

export function finishAssembly(inv, toolState, pending) {
  const machine = pending?.machine;
  const def = MACHINE_ASSEMBLIES[machine];
  if (!def) return { ok: false, reason: 'unknown', msg: 'That is not a machine.' };
  const energy = Number(pending.energy) || 0;
  addItem(inv, machine, 1);
  // Each machine has its own tank (machine_base fuel is the item's own): the new one starts at a quarter.
  const fresh = toolState ? receiveToolCopy(toolState, machine, FRESH_FUEL) : null;
  const fuel = fresh ? fresh.remaining : FRESH_FUEL;
  return {
    ok: true,
    machine,
    energy,
    fuel,
    msg: `You assembled a ${def.label}!${energy ? ` (-${energy} energy)` : ''} It has ${fuel}/${MAX_FUEL} fuel.`,
  };
}

/** machine_base disassemble / fully_disassemble: 15 energy per removal. */
export const DISASSEMBLY_ENERGY = 15;
/** onFullyDisassemble overlay. */
export const FULL_DISASSEMBLY_MS = 6600;

/**
 * Taking a machine apart. The source removes one part at a time (15 energy
 * and a 2000 ms uninstalling overlay each, 1000 with Speedy Assembler) until
 * only the stand is left; Master Exploder's fully_disassemble does it all for
 * 15 energy in one 6600 ms overlay. Needs Engineering I and an idle machine.
 * The tank's fuel goes with the machine.
 */
export function disassemblyPlan(machine, upgrades = [], { full = false } = {}) {
  const def = MACHINE_ASSEMBLIES[machine];
  if (!def) return null;
  if (full) return { energy: DISASSEMBLY_ENERGY, durationMs: FULL_DISASSEMBLY_MS, full: true };
  return { energy: DISASSEMBLY_ENERGY * def.parts.length, durationMs: def.parts.length * machinePartInstallMs(upgrades), full: false };
}

export function disassemblyCheck(inv, pc, machine, learned = [], upgrades = [], { full = false, busy = false } = {}) {
  const def = MACHINE_ASSEMBLIES[machine];
  if (!def) return { ok: false, reason: 'unknown', msg: 'That is not a machine.' };
  if (full && !hasMasterExploder(upgrades)) return { ok: false, reason: 'card', msg: 'You need the Master Exploder upgrade.' };
  if (countItem(inv, machine) < 1) return { ok: false, reason: 'missing', msg: `You don't have a ${def.label}.` };
  if (!learned.includes(ASSEMBLY_SKILL)) return { ok: false, reason: 'skill', msg: 'You need to know Engineering to do this.' };
  if (busy) return { ok: false, reason: 'busy', msg: 'The machine is still in use.' };
  const plan = disassemblyPlan(machine, upgrades, { full });
  if ((pc?.energy || 0) <= plan.energy) return { ok: false, reason: 'energy', msg: "You don't have enough energy to do that!", energy: plan.energy };
  return { ok: true, def, ...plan };
}

export function startDisassembly(inv, pc, machine, learned = [], upgrades = [], opts = {}, now = Date.now()) {
  const check = disassemblyCheck(inv, pc, machine, learned, upgrades, opts);
  if (!check.ok) return check;
  removeItem(inv, machine, 1);
  // machine_stand.js 460: metabolics_lose_energy(15) (nothing while dead).
  const energy = loseEnergy(pc, check.energy);
  return {
    ok: true,
    energy,
    durationMs: check.durationMs,
    pending: { kind: 'disassemble', machine, energy, full: check.full, ms: check.durationMs, readyAt: now + check.durationMs },
    msg: `Taking the ${check.def.label} apart…${energy ? ` (-${energy} energy)` : ''}`,
  };
}

export function finishDisassembly(inv, toolState, pending) {
  const def = MACHINE_ASSEMBLIES[pending?.machine];
  if (!def) return { ok: false, reason: 'unknown', msg: 'That is not a machine.' };
  addItem(inv, MACHINE_STAND, 1);
  for (const part of def.parts) addItem(inv, part, 1);
  if (toolState?.condition && countItem(inv, pending.machine) < 1) delete toolState.condition[pending.machine];
  return {
    ok: true,
    machine: pending.machine,
    msg: `You took the ${def.label} apart: a Machine Stand, ${def.parts.map((id) => MACHINE_PART_ITEMS[id]?.label || id).join(', ')}.`,
  };
}

/** Finish a saved assembly or disassembly. */
export function finishMachineWork(inv, toolState, pending) {
  if (pending?.kind === 'assemble') return finishAssembly(inv, toolState, pending);
  if (pending?.kind === 'disassemble') return finishDisassembly(inv, toolState, pending);
  return { ok: false, reason: 'unknown', msg: '' };
}

/** machine_base refuel: +50 per Fuel Cell, only while 50 or more units fit. */
/** The machine a refuel fills: the first (pack order) with room for a cell, else the first. */
function refuelCopy(toolState, machine) {
  const at = toolCopies(toolState, machine).findIndex((c) => c.remaining <= MAX_FUEL - FUEL_PER_CELL);
  return at >= 0 ? at : 0;
}

export function refuelCheck(inv, toolState, machine) {
  if (!isMachine(machine)) return { ok: false, reason: 'unknown', msg: 'That is not a machine.' };
  const fuel = getToolCondition(toolState, machine, { copy: refuelCopy(toolState, machine) });
  if (fuel.remaining > MAX_FUEL - FUEL_PER_CELL) {
    return { ok: false, reason: 'full', msg: `There is not enough space for a fuel cell. Current level: ${fuel.remaining}/${MAX_FUEL}` };
  }
  if (countItem(inv, FUEL_CELL) < 1) return { ok: false, reason: 'cells', msg: "You don't have any fuel cells." };
  const cells = Math.min(countItem(inv, FUEL_CELL), Math.floor((MAX_FUEL - fuel.remaining) / FUEL_PER_CELL));
  return { ok: true, cells, fuel: fuel.remaining, copy: fuel.copy };
}

/** `count`: how many cells (#557: Refuel's How many?), cut to what fits and what you carry; `all`: all that fit. */
export function refuelMachine(inv, toolState, machine, { all = false, count = 1 } = {}) {
  const check = refuelCheck(inv, toolState, machine);
  if (!check.ok) return check;
  const cells = all ? check.cells : Math.min(check.cells, Math.max(1, Math.floor(Number(count)) || 1));
  removeItem(inv, FUEL_CELL, cells);
  const after = setToolRemaining(toolState, machine, Math.min(MAX_FUEL, check.fuel + cells * FUEL_PER_CELL), { copy: check.copy });
  return {
    ok: true,
    cells,
    fuel: after.remaining,
    msg: `You added ${cells} Fuel Cell${cells === 1 ? '' : 's'}. Fuel: ${after.remaining}/${MAX_FUEL}.`,
  };
}

/* ------------------------------------------------------------------ */
/* Still (items/still.js)                                               */
/* ------------------------------------------------------------------ */

export const STILL = Object.freeze({
  classTsid: 'still',
  skill: 'distilling_1',
  hopperSize: 500,
  hoochCost: 14,
  maxHooch: 50,
  /** startWorking: (7/3) minutes per Hooch. */
  workMs: Math.round((7 / 3) * 60 * 1000),
  /** onCreate distillables, worth their base_cost in hopper units. */
  distillables: Object.freeze({ grain: 1, corn: 6, potato: 7, grain_bushel: 250 }),
});

/** The Hoocher cards can push the hopper past hopper_size (still.js adds after the room check). */
export const HOPPER_CEILING = Math.ceil(STILL.hopperSize * 1.2);

export function createStillState(seed = {}) {
  const n = (v) => Math.max(0, Math.floor(Number(v) || 0));
  const workingSince = Number(seed?.workingSince);
  return {
    hopper: Math.min(HOPPER_CEILING, n(seed?.hopper)),
    hooch: Math.min(STILL.maxHooch, n(seed?.hooch)),
    workingSince: Number.isFinite(workingSince) && workingSince > 0 ? workingSince : 0,
  };
}

/** finishWorking as often as real time allows: one Hooch per 140 s while the hopper holds 14. */
export function advanceStill(state, now = Date.now()) {
  if (!state.workingSince) return state;
  while (state.workingSince && now - state.workingSince >= STILL.workMs) {
    state.hooch += 1;
    state.hopper -= STILL.hoochCost;
    state.workingSince += STILL.workMs;
    if (state.hopper < STILL.hoochCost || state.hooch >= STILL.maxHooch) state.workingSince = 0;
  }
  return state;
}

/**
 * When a working Still stops: the time of the finishWorking that leaves the hopper under one
 * Hooch's worth or the Still full (still.js 400-418), or 0 for a Still that is not working.
 * The same before and after advanceStill, until a Distill or Collect changes the Still.
 */
export function stillStopsAt(state) {
  if (!state?.workingSince) return 0;
  const runs = Math.max(1, Math.min(Math.floor(state.hopper / STILL.hoochCost), STILL.maxHooch - state.hooch));
  return state.workingSince + runs * STILL.workMs;
}

export function stillRoom(state) {
  return Math.max(0, STILL.hopperSize - state.hopper);
}

/**
 * still.js distill (handler 273-376): put up to `count` of one distillable in, as many as the
 * hopper has room for (can_fit), then start. Corn / Grain / Potato Hoocher (still.js:286-297,
 * 346-357) add 20% more units than the room check counted. A Still already full of Hooch takes
 * the grain into its hopper all the same and says so (360-362); it starts again after a Collect.
 * The words are the handler's: "You added N Grain to the hopper.", the Hoocher line, and the two
 * failure lines.
 */
export function distillInStill(state, inv, classTsid, learned = [], now = Date.now(), upgrades = [], count = Infinity) {
  advanceStill(state, now);
  const value = STILL.distillables[classTsid];
  if (!value) return { ok: false, reason: 'not_distillable', msg: 'You must have either Corn, Grain or Potatoes to distill.' };
  if (!learned.includes(STILL.skill)) return { ok: false, reason: 'skill', msg: STILL_TEXT.skill };
  const fit = Math.floor(stillRoom(state) / value);
  const want = Number.isFinite(Number(count)) ? Math.max(1, Math.floor(Number(count))) : Infinity;
  const taken = Math.min(countItem(inv, classTsid), fit, want);
  if (taken < 1) {
    return countItem(inv, classTsid) < 1
      ? { ok: false, reason: 'missing', msg: 'You must have either Corn, Grain or Potatoes to distill.' }
      : { ok: false, reason: 'room', msg: "The hopper of this Still is too full for anything you're carrying." };
  }
  removeItem(inv, classTsid, taken);
  const bonus = distillingBonus(classTsid, upgrades);
  // setHopperAmount(intval(hopper) + taken * base_cost * multiplier); reads intval.
  state.hopper = Math.floor(state.hopper + taken * value * bonus.multiplier);
  const extra = bonus.name ? Math.round(taken * value * (bonus.multiplier - 1)) : 0;
  const name = taken > 1 ? STILL_NAMES[classTsid][1] : STILL_NAMES[classTsid][0];
  const lines = [`You added ${taken} ${name} to the hopper.`];
  if (extra) lines.push(`Your "${bonus.name}" upgrade got you an extra ${extra} units in the hopper!`);
  let started = false;
  if (state.hooch >= STILL.maxHooch) lines.push("The Still is totally full. You'll have to remove some Hooch before you can make any more.");
  else if (!state.workingSince && state.hopper >= STILL.hoochCost) {
    state.workingSince = now;
    started = true;
  } else if (!state.workingSince) lines.push('Hm… nothing happened. Maybe you "still" need to add more stuff?');
  return { ok: true, taken, extra, started, hopper: state.hopper, msg: lines.join(' ') };
}

/** The distillables' names, single and plural (items/grain.js, corn.js, potato.js, grain_bushel.js). */
const STILL_NAMES = Object.freeze({
  grain: ['Grain', 'Grains'],
  corn: ['Corn', 'Corn'],
  potato: ['Potato', 'Potatoes'],
  grain_bushel: ['Bushel of Grain', 'Bushels of Grain'],
});

export function collectHooch(state, inv, learned = [], now = Date.now()) {
  advanceStill(state, now);
  if (!learned.includes(STILL.skill)) return { ok: false, reason: 'skill', msg: STILL_TEXT.skill };
  if (state.hooch < 1) return { ok: false, reason: 'empty', msg: stillIdleReason(state) };
  const got = state.hooch;
  addItem(inv, 'hooch', got);
  state.hooch = 0;
  if (!state.workingSince && state.hopper >= STILL.hoochCost) state.workingSince = now;
  return { ok: true, got, msg: `You collected ${got} ${got > 1 ? 'Hooches' : 'Hooch'} in ${got > 1 ? '' : 'a '}convenient, rustic jar${got > 1 ? 's' : ''}.` };
}

/** Seconds until the next Hooch, or 0 when idle. */
export function stillEtaSeconds(state, now = Date.now()) {
  advanceStill(state, now);
  if (!state.workingSince) return 0;
  return Math.max(0, Math.ceil((state.workingSince + STILL.workMs - now) / 1000));
}

/* A Still works on the ground only (#285; still.js getDescExtras 545, verbs.collect / distill
 * conditions 134-136 and 208-210). Its words and its conditions, as the source's. */

export const STILL_TEXT = Object.freeze({
  mustDrop: 'You must first Drop this to use it.',
  skill: 'You must know Distilling to use this.',
  bootlegger: "Collecting Hooch from someone else's Still is against the bootlegger's code.",
  needsMore: 'This Still needs more Potatoes, Corn or Grain to make Hooch. Try Distilling some.',
  empty: 'This Still is currently empty. Try Distilling some Potatoes, Corn or Grain.',
  tooFull: "The hopper of this Still is too full for anything you're carrying.",
  nothing: 'You must have either Corn, Grain or Potatoes to distill.',
  noChoices: 'You must have Corn, Grain or Potatoes in sufficient amounts to distill.',
  collectingSelf: 'You are still collecting Hooch from this Still. Hold your horses!',
  collectingOther: 'Someone is still collecting Hooch from this Still. Hold your horses!',
  stealing: "Stealing a Still from someone else's home is the basest of crimes.",
  distillTitle: 'Distill what?',
});

/** still.js onDrop 482-486: a Still put down with grain in its hopper starts working 2 s later. */
export const STILL_DROP_START_MS = 2000;
/** still.js verbs.collect handler 165: giveHooch 4 s after Collect. */
export const STILL_COLLECT_MS = 4000;

/** verbs.collect conditions 149-156: why there is nothing to collect. */
export function stillIdleReason(state, now = Date.now()) {
  advanceStill(state, now);
  if (state.hopper >= STILL.hoochCost) {
    return `This Still is currently working, and will produce ${Math.floor(state.hopper / STILL.hoochCost)} more Hooch. Return in a while to collect your Hooch.`;
  }
  return state.hopper ? STILL_TEXT.needsMore : STILL_TEXT.empty;
}

/**
 * #1355 (I499): short status line shown in the Still's click menu while distilling or holding Hooch,
 * e.g. "Distilling: 2 Hooches done in 5 minutes".
 */
export function stillStatusLine(state, now = Date.now()) {
  const copy = createStillState(state);
  advanceStill(copy, now);
  const hoochWord = (n) => (n === 1 ? 'Hooch' : 'Hooches');
  const pending = Math.min(Math.floor(copy.hopper / STILL.hoochCost), Math.max(0, STILL.maxHooch - copy.hooch));
  const stopsAt = stillStopsAt(copy);
  if (pending > 0 && stopsAt) {
    const remMs = Math.max(0, stopsAt - now);
    const mins = remMs < 60_000
      ? 'under a minute'
      : (() => {
        const m = Math.ceil(remMs / 60_000);
        return m === 1 ? '1 minute' : `${m} minutes`;
      })();
    if (copy.hooch > 0) {
      return `${copy.hooch} ${hoochWord(copy.hooch)} ready · Distilling ${pending} more (done in ${mins})`;
    }
    return `Distilling: ${pending} ${hoochWord(pending)} done in ${mins}`;
  }
  if (copy.hooch > 0) return `${copy.hooch} ${hoochWord(copy.hooch)} ready to collect`;
  if (copy.hopper > 0) return 'Needs more Grain, Potatoes or Corn to start';
  return '';
}

/** verbs.collect get_tooltip 120-126. */
export function stillCollectTip(state) {
  return `Collect your ${state.hooch > 1 ? `${state.hooch} Hooches` : 'Hooch'}!`;
}

/** verbs.distill get_tooltip 180-188. */
export function stillDistillTip(state) {
  return state.hopper
    ? `The hopper contains ${state.hopper} units, enough to make ${Math.floor(state.hopper / STILL.hoochCost)} Hooch. Add more Grain, Potatoes or Corn to make more Hooch.`
    : 'Add Grain, Potatoes or Corn to the hopper to begin making Hooch';
}

/**
 * verbs.collect conditions 128-158. `onGround`: the Still lies in a place (isOnGround);
 * `collecting`: someone's 4 s collect is under way (give_pc); `othersHome`: it stands in someone
 * else's house (pols_is_pol and not the owner).
 */
export function stillCollectCheck(state, learned = [], { onGround = false, collecting = false, othersHome = false, now = Date.now() } = {}) {
  if (!learned.includes(STILL.skill)) return { ok: false, msg: STILL_TEXT.skill };
  if (!onGround) return { ok: false, msg: STILL_TEXT.mustDrop };
  advanceStill(state, now);
  if (state.hooch && !collecting) return othersHome ? { ok: false, msg: STILL_TEXT.bootlegger } : { ok: true, msg: '' };
  return { ok: false, msg: stillIdleReason(state, now) };
}

/**
 * verbs.distill valid_items 237-272: the distillables in the pack that the hopper has room for at
 * least one of, each with how many fit (can_fit) and how many are held.
 */
export function stillDistillChoices(state, inv) {
  const room = stillRoom(state);
  const out = [];
  for (const [classTsid, value] of Object.entries(STILL.distillables)) {
    const have = countItem(inv, classTsid);
    if (have > 0 && room >= value) out.push({ classTsid, have, max: Math.min(have, Math.floor(room / value)) });
  }
  return out;
}

/** verbs.distill conditions 202-234 (and drop_ok_code 192-201 for one class). */
export function stillDistillCheck(state, inv, learned = [], { onGround = false, now = Date.now() } = {}) {
  if (!onGround) return { ok: false, msg: STILL_TEXT.mustDrop };
  if (!learned.includes(STILL.skill)) return { ok: false, msg: STILL_TEXT.skill };
  advanceStill(state, now);
  if (stillDistillChoices(state, inv).length) return { ok: true, msg: '' };
  const held = Object.keys(STILL.distillables).some((c) => countItem(inv, c) > 0);
  return { ok: false, msg: held ? STILL_TEXT.tooFull : STILL_TEXT.nothing };
}

/**
 * onDrop 482-486: a Still put down idle with more than a Hooch's worth of grain in its hopper
 * (`getHopperAmount() > getHoochCost()`, strictly: a hopper of exactly 14 stays idle until the
 * next Distill, 363-364) starts working 2 s later. No room for Hooch: startWorking would only
 * finish into a full Still, so it waits for a Collect (giveHooch 458-460).
 */
export function stillWaitsToStart(state) {
  return Boolean(state && !state.workingSince && state.hopper > STILL.hoochCost && state.hooch < STILL.maxHooch);
}

/**
 * onPickup 488-493: in the pack it stops (the timers cancelled). The Hooch it finished until now
 * is counted first; the run under way is lost, as the cancelled finishWorking timer lost it.
 */
export function stillOnPickup(state, now = Date.now()) {
  advanceStill(state, now);
  state.workingSince = 0;
  return state;
}

/** verbs.collect handler 159-167: the run under way stops (apiCancelTimer finishWorking) for the 4 s. */
export function stillOnCollectStart(state, now = Date.now()) {
  return stillOnPickup(state, now);
}
