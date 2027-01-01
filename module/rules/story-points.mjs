/**
 * Story Point bookkeeping (p. 82–83, p. 104–107). The pool runs from 0 to the cap of 12 (p. 104).
 * @module rules/story-points
 */

import { STORY_POINT_MAX } from "./lists.mjs";

/** Story Points gained from a Karma result (p. 83). */
export const KARMA_GAIN = 1;

/**
 * Story Points spent to flip a task check: without a matching Ability, with one, or for free, such as an Ability
 * with a condition, Mortal Peril or an adversary's Flips tag (p. 82, p. 95, p. 106, p. 206).
 * @type {Readonly<Record<string, number>>}
 */
export const FLIP_COSTS = Object.freeze({ points: 2, ability: 1, free: 0 });

/**
 * Story Points spent to roll a task check again: with a matching Ability, with Focused, or for free, such as when
 * someone else's Ability pays for it (p. 64–66).
 * @type {Readonly<Record<string, number>>}
 */
export const REROLL_COSTS = Object.freeze({ points: 2, focused: 1, free: 0 });

/**
 * What an Ability can do to a check, and the Story Points its owner pays (p. 62–73). A friend use rolls someone
 * else's check again. The reroll is one of REROLL_COSTS, which also has the rules for it.
 * @type {Readonly<Record<string, {action: string, cost: number, reroll?: string, friend?: boolean}>>}
 */
export const ABILITY_USES = Object.freeze({
  flip: { action: "flip", cost: 1 },
  reroll: { action: "reroll", cost: 2, reroll: "points" },
  success: { action: "success", cost: 2 },
  focused: { action: "reroll", cost: 1, reroll: "focused" },
  helpReroll: { action: "reroll", cost: 2, reroll: "points", friend: true },
  helpRerollCheap: { action: "reroll", cost: 1, reroll: "points", friend: true },
  helpFocused: { action: "reroll", cost: 2, reroll: "focused", friend: true }
});

/** Pips on a Focused reroll, which uses Willpower instead of the check's Skill (p. 66). */
export const FOCUSED_PIPS = 2;

/**
 * Story Points gained for turning a success into a failure: to put yourself in a bind, or because of a
 * Complication (p. 75, p. 105).
 * @type {Readonly<Record<string, number>>}
 */
export const BIND_GAINS = Object.freeze({ bind: 2, complication: 3 });

/**
 * Other reasons to gain Story Points, with their usual amount (p. 105). The Director can change any amount.
 * @type {Readonly<Record<string, number>>}
 */
export const GAIN_REASONS = Object.freeze({ captured: 9, complicationLow: 3, complicationHigh: 6, entertain: 1 });

/**
 * Other reasons to spend Story Points, with their usual cost; null where the cost varies (p. 106).
 * @type {Readonly<Record<string, number|null>>}
 */
export const SPEND_REASONS = Object.freeze({ ability: null, gadget: null, clue: 1, minor: 2, major: 6 });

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
