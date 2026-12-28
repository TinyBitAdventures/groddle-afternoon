/**
 * The guestbook on a Tower's ground floor (ours, Austin 2026-12-28: the Group Hall's guestbook, I414, for a player's
 * Tower): where its stand goes. The words, the art and the rule for finding a free spot are js/hall-guestbook.js.
 */

import { standSpot } from './hall-guestbook.js?v=d92d625c';
import { TOWER_GEO } from './home-tower.js?v=05a12416';

/** Half the elevator's width as drawn, from the room's left end (home-tower-feature drawTowerElevator: 180 px at x 90). */
const ELEVATOR = Object.freeze([90, 90]);
/** The door out as drawn (home-tower-feature drawTowerExit: 75 px at TOWER_GEO.exitX). */
const EXIT = Object.freeze([TOWER_GEO.exitX, 75 / 2]);
/** Where you stand on coming in (TOWER_GEO.arriveX), so the door out is still what Enter finds there. */
const ARRIVAL = Object.freeze([TOWER_GEO.arriveX, 60]);
/** Half a Note Pole's width, its widest sign (features/home-street-mp-feature.js POLE_ART_W). */
const POLE_HALF = 43;

/**
 * PURE: where the stand goes on a Tower's ground floor with the pieces `placed` and Note Poles at `poles` (their x):
 * { x, clear }. The clear stretch of floor nearest the door visitors come in by, never before that door, the elevator or
 * the spot they come in on; a floor too full for one gets the spot that covers least (`clear` false: drawn in front).
 */
export function towerBookSpot({ placed = [], poles = [] } = {}) {
  return standSpot({ l: TOWER_GEO.leftOffset, r: TOWER_GEO.width, keep: [ELEVATOR, EXIT, ARRIVAL], placed, also: poles.map((x) => [Number(x) || 0, POLE_HALF]), fromRight: true });
}
