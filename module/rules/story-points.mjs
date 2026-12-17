/**
 * Story Point bookkeeping for task checks (p. 82–83). The pool runs from 0 to the cap of 12 (p. 104).
 * @module rules/story-points
 */

import { STORY_POINT_MAX } from "./lists.mjs";

/** Story Points gained from a Karma result (p. 83). */
export const KARMA_GAIN = 1;

/** Story Points spent to flip a task check (p. 82). */
export const FLIP_COST = 2;

/**
 * Applies a gain or a cost to a Story Point pool.
 * @param {number} current
 * @param {number} change   Positive to gain, negative to spend.
 * @returns {number|null}   The new pool, capped at the maximum; null if a cost can't be paid.
 */
export function changeStoryPoints(current, change) {
  const next = current + change;
  if ( next < 0 ) return null;
  return Math.min(next, STORY_POINT_MAX);
}
