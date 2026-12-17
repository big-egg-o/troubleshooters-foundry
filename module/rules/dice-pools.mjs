/**
 * Damage, Soak and Recovery rolls: pools of six-sided dice where each 4–6 counts as 1 point.
 * Only Damage explodes, rolling one more die for every 6 (p. 21).
 * @module rules/dice-pools
 */

/** Dice pool kinds. */
export const POOL_KINDS = Object.freeze(["damage", "soak", "recovery"]);

/** Most dice offered for one pool. Weapons go up to 7dX (p. 21); the rest leaves room for Abilities. */
export const POOL_MAX_DICE = 10;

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
