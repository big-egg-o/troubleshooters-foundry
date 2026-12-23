/**
 * Damage, Soak and Recovery rolls: pools of six-sided dice where each 4–6 counts as 1 point.
 * Only Damage explodes, rolling one more die for every 6 (p. 21).
 * @module rules/dice-pools
 */

/** Dice pool kinds. */
export const POOL_KINDS = Object.freeze(["damage", "soak", "recovery"]);

/** Most dice offered for one pool: the largest bomb rolls 12dX (p. 102), and a sniped rifle shot 11dX (p. 103). */
export const POOL_MAX_DICE = 12;

/**
 * Foundry dice formula for a pool. Its total is the number of points.
 * @param {string} kind   One of POOL_KINDS.
 * @param {number} dice   Number of dice, at least 1.
 * @returns {string}
 */
export function poolFormula(kind, dice) {
  if ( !POOL_KINDS.includes(kind) ) throw new RangeError(`Unknown dice pool: ${kind}`);
  if ( !Number.isInteger(dice) || (dice < 1) ) throw new RangeError(`Not a number of dice: ${dice}`);
  const explode = kind === "damage" ? "x6" : "";
  return `${dice}d6${explode}cs>=4`;
}

/**
 * Number of dice in a damage entry written as text before v0.2.0, such as "4dX".
 * @param {string} text
 * @returns {number|null}  The leading number, kept within 1 and POOL_MAX_DICE; null if there is none.
 */
export function diceFromText(text) {
  const dice = parseInt(text, 10);
  return Number.isNaN(dice) ? null : Math.min(Math.max(dice, 1), POOL_MAX_DICE);
}
