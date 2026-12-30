/**
 * The weapon tags that change numbers or how a hit can be taken (p. 115). The other tags stay as text for the table.
 * @module rules/weapon-tags
 */

import { POOL_MAX_DICE } from "./dice-pools.mjs";

/** IDs of the weapon tags with an automated effect. */
export const WEAPON_TAG_IDS = Object.freeze(["cutting", "precise", "longReach", "nonLethal", "paralytic", "snaring"]);

/** Initiative added by Long Reach (p. 115). */
const LONG_REACH_INITIATIVE = 2;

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
 * Initiative with Long Reach, for a check or a preset value.
 * @param {number} initiative
 * @param {boolean} longReach  Whether the character has a Long Reach weapon. It doesn't count on Bad Karma (D-018).
 * @returns {number}
 */
export function initiativeWithReach(initiative, longReach) {
  return longReach ? initiative + LONG_REACH_INITIATIVE : initiative;
}

/**
 * Whether an attack leaves the weapon empty: its Ones are within the range of the Reload tag, such as "Reload (9–0)" (p. 115).
 * @param {string} tags  The weapon's tags as text.
 * @param {string} name  The tag's name in that text.
 * @param {number} roll  The attack's d100.
 * @returns {boolean}
 */
export function emptiesWeapon(tags, name, roll) {
  const from = tags.toLowerCase().split(`${name.toLowerCase()} (`)[1]?.[0];
  // The range runs up to 0, which counts as 10.
  const ones = number => (number % 10) || 10;
  return /\d/.test(from) && (ones(roll) >= ones(Number(from)));
}
