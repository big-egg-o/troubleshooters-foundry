/**
 * The weapon tags that change numbers (p. 115). The other tags stay as text for the table.
 * @module rules/weapon-tags
 */

import { POOL_MAX_DICE } from "./dice-pools.mjs";

/** IDs of the weapon tags with an automated effect. */
export const WEAPON_TAG_IDS = Object.freeze(["cutting", "precise", "longReach"]);

/** Initiative added by Long Reach (p. 115). */
export const LONG_REACH_INITIATIVE = 2;

/**
 * Damage dice of a hit with the weapon's tags: Cutting adds 1 when the target failed its Defence check or made
 * none, Precise adds 2 on Good Karma. A hit that won against a successful defence gets nothing from Cutting.
 * @param {number} dice     The weapon's Damage dice.
 * @param {string[]} tags   Weapon tag IDs.
 * @param {{defenceFailed: boolean, goodKarma: boolean}} hit
 * @returns {number}  At most POOL_MAX_DICE.
 */
export function damageWithTags(dice, tags, { defenceFailed, goodKarma }) {
  let bonus = 0;
  if ( tags.includes("cutting") && defenceFailed ) bonus += 1;
  if ( tags.includes("precise") && goodKarma ) bonus += 2;
  return Math.min(dice + bonus, POOL_MAX_DICE);
}

/**
 * Initiative with Long Reach, for a check or a preset value. The 0 from Bad Karma stays 0 (RQ-016).
 * @param {number} initiative
 * @param {boolean} longReach  Whether the character carries a Long Reach weapon.
 * @param {boolean} [badKarma]
 * @returns {number}
 */
export function initiativeWithReach(initiative, longReach, badKarma = false) {
  return (longReach && !badKarma) ? initiative + LONG_REACH_INITIATIVE : initiative;
}
