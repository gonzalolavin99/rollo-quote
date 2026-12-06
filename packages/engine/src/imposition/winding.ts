/**
 * Winding positions 1–8 (PLAN §2): 1–4 outside wound, 5–8 inside wound;
 * within each group the artwork edge that comes off the roll first is
 * 1/5 top, 2/6 bottom, 3/7 right, 4/8 left.
 *
 * Convention (to be validated by the owner, PLAN §13): when the label is
 * imposed rotated, the artwork is turned 90° clockwise on the web, so the edge
 * that leads becomes the one that was counter-clockwise from it:
 * top → left → bottom → right → top. Outside/inside winding is unchanged.
 */
import type { WindingPosition } from '../types.js';

const ROTATE_CW: Readonly<Record<WindingPosition, WindingPosition>> = {
  1: 4,
  4: 2,
  2: 3,
  3: 1,
  5: 8,
  8: 6,
  6: 7,
  7: 5,
};

export function rotateWindingClockwise(position: WindingPosition): WindingPosition {
  return ROTATE_CW[position];
}
