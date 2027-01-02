/**
 * One quarter's streets (public/js/quarter.js QUARTERS and WAITING_QUARTERS, G1186): its blocks, and its parent street with
 * the QUARTER signpost on it. tools/build-rebuilt-rooms.mjs writes the open ones, tools/waiting-streets.mjs the ones that
 * wait. Every arrival is measured on the street it lands on, as first laid.
 */
import { arrivalInTarget } from '../public/js/location-navigation.js?v=68e6d462';
import {
  QUARTER_ENDS_OPEN,
  QUARTER_PARENT_SIGN_ID,
  composeBlockBase,
  groundYAt,
  quarterEnds,
  quarterSignpost,
  quarterStreet,
} from '../public/js/quarter.js?v=73dca239';
import { buildBogQuarter } from './bog-quarter.mjs';
import { buildWinterQuarter } from './winter-block.mjs';
import { modelHomeRows } from '../public/js/model-home.js?v=2721a098';
import { readLayout } from './model-home/build.mjs';
import { wayArm } from './model-home/street.mjs';

/** Where you land beside a signpost: `dx` from it, on the floor. */
function beside(room, sign, dx, what) {
  const at = arrivalInTarget(room, sign.x + dx, sign.y - 4);
  if (!at?.snapped) throw new Error(`no floor beside ${what}`);
  return { x: at.x, y: at.y };
}

/**
 * @param {object} quarter its entry in js/quarter.js
 * @param {{ read: (file: string) => object, open?: boolean }} ctx `read` a street file's JSON; `open`: with the signposts at
 *   the blocks' ends (js/quarter.js QUARTER_ENDS_OPEN)
 * @returns {{ rooms: object[], parent: object }} the blocks' street JSON in the list's order, and the parent street's
 */
export function buildQuarter(quarter, { read, open = QUARTER_ENDS_OPEN }) {
  if (quarter.outdoors) return buildBogQuarter(quarter, { read }); // Bottletree homes, js/bog-quarters.js
  if (quarter.blocks[0].winter) return buildWinterQuarter(quarter, { read }); // a snowy street, js/winter-block.js
  const parent = read(`${quarter.parent}.json`);
  // Probed just over the parent's floor there (Marylpole Mount's lies near -40, Mien Evoke's near -125).
  const probe = (x) => (groundYAt(parent.platforms, x) ?? -36) - 4;
  const signFoot = arrivalInTarget(parent, quarter.parentSignX, probe(quarter.parentSignX));
  if (!signFoot?.snapped) throw new Error(`no floor under ${quarter.parentLabel}'s QUARTER signpost`);
  // The way out lands just right of the QUARTER signpost, as a signpost arrival does.
  const parentArrive = arrivalInTarget(parent, quarter.parentSignX + 90, probe(quarter.parentSignX + 90));
  if (!parentArrive?.snapped) throw new Error(`no floor beside ${quarter.parentLabel}'s QUARTER signpost`);
  const out = { x: parentArrive.x, y: parentArrive.y };
  const templates = new Map(quarter.blocks.map((block) => [block.tsid, block.compose ? composeBlockBase(read(`${block.compose.base}.json`), block) : read(`${block.template}.json`)]));
  const first = new Map(quarter.blocks.map((block) => [block.tsid, quarterStreet(templates.get(block.tsid), { parentArrive: out, block })]));
  // A block's arms to its other blocks (block.links): the way from block A lands on block B just right of
  // B's signpost that leads back to A, as the way in from the parent street does, measured on B as first laid.
  const landing = (to, from) => {
    const room = first.get(to);
    const sign = room.signposts.find((p) => p.connects.some((c) => c.tsid.slice(1) === from.slice(1))) || room.signposts[0];
    return beside(room, sign, 100, `${room.label}'s signpost back to ${from}`);
  };
  // The quarter's model homes (`homes`, js/model-home.js `row`): the arm to the first of them.
  const show = quarter.homes ? modelHomeRows(true).find((h) => h.row === quarter.homes) : null;
  if (quarter.homes && !show) throw new Error(`${quarter.name} has no row of model homes called ${quarter.homes}`);
  const homes = show ? wayArm(show, readLayout(show), show.row) : null;
  // The posts at the blocks' ends: on lands by the next block's left post, back by the one before's right post.
  const laid = open ? new Map(quarter.blocks.map((block) => [block.tsid, quarterStreet(templates.get(block.tsid), { parentArrive: out, block, ends: { homes } })])) : null;
  const endOf = (tsid, side) => {
    const room = laid.get(tsid);
    const xs = room.signposts.map((p) => p.x);
    const sign = room.signposts.find((p) => p.x === (side === 'left' ? Math.min(...xs) : Math.max(...xs)));
    return beside(room, sign, side === 'left' ? 100 : -100, `${room.label}'s ${side} signpost`);
  };
  const endArrives = (block) => {
    const { before, after } = quarterEnds(block, quarter);
    // Any other block of the quarter's board: where the parent street's signpost lands you on it.
    const rest = quarter.blocks.filter((b) => b !== block && b.tsid !== before?.tsid && b.tsid !== after?.tsid).map((b) => [b.tsid, beside(laid.get(b.tsid), laid.get(b.tsid).signposts[0], 100, `${b.tsid}'s signpost`)]);
    return { ...Object.fromEntries(rest), ...(before ? { [before.tsid]: endOf(before.tsid, 'right') } : {}), ...(after ? { [after.tsid]: endOf(after.tsid, 'left') } : {}) };
  };
  const arrives = [];
  const rooms = quarter.blocks.map((block) => {
    const linkArrives = Object.fromEntries((block.links || []).map((to) => [to, landing(to, block.tsid)]));
    const ends = open ? { homes, arrives: endArrives(block) } : null;
    const room = quarterStreet(templates.get(block.tsid), { parentArrive: out, block, linkArrives, ends });
    if (room.tsid !== block.tsid) throw new Error('quarter tsid');
    if (!room.signposts.length) throw new Error(`${room.label} has no way out: it opens with its end signs`);
    arrives.push(beside(room, room.signposts[0], 100, `${room.label}'s signpost`));
    return room;
  });
  const sign = quarterSignpost({ y: signFoot.y + parent.bounds.t, arrives, quarter, homes });
  parent.signposts = [...parent.signposts.filter((p) => p.id !== QUARTER_PARENT_SIGN_ID), sign];
  parent.stats.signpostCount = parent.signposts.length;
  return { rooms, parent };
}
