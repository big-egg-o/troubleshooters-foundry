/**
 * Task checks: d% roll against a Skill value, with pips, Karma and Flip
 * (rulebook p. 21 and p. 80–83; rulings D-005 for Flip).
 * Pure functions: numbers and IDs in, numbers and IDs out.
 * @module rules/task-check
 */

import { ABILITY_USES } from "./story-points.mjs";

/** Modifier categories. One modifier from each category can stack (p. 81). */
export const MODIFIER_CATEGORIES = Object.freeze(["difficulty", "circumstances", "gearKit", "ability"]);

/** Karma result IDs (p. 83). */
export const KARMA = Object.freeze({ GOOD: "good", BAD: "bad" });

/** Opposed check outcome IDs (p. 82). */
export const OPPOSED = Object.freeze({ FIRST: "first", SECOND: "second", STALEMATE: "stalemate" });

/**
 * @typedef {object} TaskCheckResult
 * @property {number} tens        Tens digit; 10 for a roll of 100 (p. 21).
 * @property {number} ones        Ones digit (0–9).
 * @property {boolean} success
 * @property {"good"|"bad"|null} karma
 */

/**
 * Splits a d% outcome into tens and ones. 100 has tens 10 and ones 0 (p. 21).
 * @param {number} roll  1–100
 * @returns {{tens: number, ones: number}}
 */
function digits(roll) {
  return { tens: Math.floor(roll / 10), ones: roll % 10 };
}

/**
 * Evaluates a task check. Pips are compared with the ones digit first; a ones digit
 * of 0 is never affected (p. 81). Doubles give Karma, good on a success (p. 83).
 * @param {object} check
 * @param {number} check.roll   d% outcome, 1–100
 * @param {number} check.skill  Skill value
 * @param {number} [check.pips=0]  Net pips
 * @returns {TaskCheckResult}
 */
export function evaluateTaskCheck({ roll, skill, pips = 0 }) {
  const { tens, ones } = digits(roll);
  const inPips = (ones >= 1) && (ones <= Math.abs(pips));
  const success = inPips ? pips > 0 : roll <= skill;
  const karma = (tens === ones) ? (success ? KARMA.GOOD : KARMA.BAD) : null;
  return { tens, ones, success, karma };
}

/**
 * Flips a d% outcome by swapping tens and ones; 100 stays 100 (p. 82).
 * Evaluate the flipped outcome again with {@link evaluateTaskCheck} (ruling D-005).
 * @param {number} roll  1–100
 * @returns {number}
 */
export function flipRoll(roll) {
  if ( roll === 100 ) return 100;
  const { tens, ones } = digits(roll);
  return (ones * 10) + tens;
}

/**
 * Whether a Flip can be offered: once, and only if it helps. It has to turn a failure into a success or raise a
 * success, which can win an opposed check (p. 82). For an initiative check it has to raise Initiative (p. 90).
 * Only the Director can turn a success into a failure (Unlucky, p. 77).
 * @param {{roll: number, skill: number, pips?: number, flipped?: number|null, bind?: boolean, initiative?: object}} check
 * @param {boolean} [director=false]  Whether the Director flips it.
 * @returns {boolean}
 */
export function canFlip(check, director = false) {
  if ( check.flipped || check.bind || check.succeeded ) return false;
  const flipped = { ...check, roll: flipRoll(check.roll) };
  const { success } = evaluateTaskCheck(check);
  const flipSuccess = evaluateTaskCheck(flipped).success;
  if ( director && success && !flipSuccess ) return true;
  if ( check.initiative ) return initiativeFromCheck(flipped) > initiativeFromCheck(check);
  return flipSuccess && (!success || (flipped.roll > check.roll));
}

/**
 * Whether a check can be rolled again: once, because the new roll is kept (p. 62–66). Focused needs a failure (p. 66).
 * Initiative is rolled again in the combat tracker instead.
 * @param {{roll: number, skill: number, pips?: number, flipped?: number|null, rerolled?: number, bind?: boolean, initiative?: object}} check
 * @param {string} id  One of REROLL_COSTS (rules/story-points.mjs).
 * @returns {boolean}
 */
export function canReroll(check, id) {
  if ( check.rerolled || check.bind || check.succeeded || check.initiative ) return false;
  return (id !== "focused") || !finalOutcome(check).success;
}

/**
 * Whether an Ability can still change a check. An attack in Mortal Peril is flipped for free instead (p. 95).
 * @param {object} check  As for canFlip and canReroll.
 * @param {string} id     One of ABILITY_USES (rules/story-points.mjs).
 * @returns {boolean}
 */
export function canUseAbility(check, id) {
  const { action, reroll } = ABILITY_USES[id];
  if ( action === "flip" ) return !check.freeFlip && canFlip(check);
  if ( action === "reroll" ) return canReroll(check, reroll);
  return !check.bind && !check.initiative && !finalOutcome(check).success;
}

/**
 * Final outcome of a check: the flipped outcome once flipped (D-005), a success once an Ability has made it one,
 * which keeps the number rolled (p. 67, p. 69), and a failure once the player
 * has turned a success into a failure to put the character in a bind (p. 105).
 * @param {{roll: number, skill: number, pips?: number, flipped?: number|null, bind?: boolean, succeeded?: string}} check
 * @returns {{roll: number, success: boolean}}
 */
export function finalOutcome(check) {
  const roll = check.flipped ?? check.roll;
  return { roll, success: !check.bind && (!!check.succeeded || evaluateTaskCheck({ ...check, roll }).success) };
}

/**
 * Karma whose effect still applies to a check: failing on purpose for a bind cancels the effect of
 * Good Karma, though its Story Point stays (RQ-010). A bind is only possible on a success, so it never
 * turns into Bad Karma.
 * @param {{roll: number, skill: number, pips?: number, bind?: boolean}} check
 * @returns {"good"|"bad"|null}
 */
export function karmaEffect(check) {
  return check.bind ? null : evaluateTaskCheck(check).karma;
}

/**
 * Decides an opposed check (p. 82). When both succeed, the rolls are compared as rolled, even if
 * pips made one of them succeed (D-006). In an attack, a stalemate is a miss (p. 94).
 * @param {{roll: number, success: boolean}} first
 * @param {{roll: number, success: boolean}} second
 * @returns {string}  One of OPPOSED.
 */
export function resolveOpposed(first, second) {
  if ( first.success !== second.success ) return first.success ? OPPOSED.FIRST : OPPOSED.SECOND;
  if ( !first.success || (first.roll === second.roll) ) return OPPOSED.STALEMATE;
  return first.roll > second.roll ? OPPOSED.FIRST : OPPOSED.SECOND;
}

/**
 * Initiative from an initiative check (p. 90): 0 on Bad Karma, the Ones on a failure, Tens plus Ones on a
 * success, and 10 more on Good Karma. The Tens can't exceed the Skill's Tens (D-007).
 * @param {{roll: number, skill: number, pips?: number}} check
 * @returns {number}
 */
export function initiativeFromCheck(check) {
  const { tens, ones, success, karma } = evaluateTaskCheck(check);
  if ( karma === KARMA.BAD ) return 0;
  if ( !success ) return ones;
  const bonus = karma === KARMA.GOOD ? 10 : 0;
  return Math.min(tens, Math.floor(check.skill / 10)) + ones + bonus;
}

/** What an aimed shot adds to an attack's pips and Damage dice (p. 93). The pips add to all other modifiers. */
export const AIMED_SHOT = Object.freeze({ pips: 2, dice: 1 });

/**
 * Initiative after an aimed shot (p. 93), never below 0.
 * @param {number} initiative
 * @returns {number}
 */
export function initiativeAfterAimedShot(initiative) {
  return Math.max(initiative - 2, 0);
}

/** Outcomes of an attack (p. 94). */
export const ATTACK = Object.freeze({ HIT: "hit", MISS: "miss", STALEMATE: "stalemate" });

/**
 * Decides an attack (p. 94). Without a Defence check, a successful Attack check hits. With one, the
 * attack only hits if it wins the opposed check; a tie is a stalemate, which misses.
 * @param {{roll: number, success: boolean}} attack
 * @param {{roll: number, success: boolean}|null} defence  null if the target made no Defence check.
 * @returns {string}  One of ATTACK.
 */
export function resolveAttack(attack, defence) {
  if ( !defence ) return attack.success ? ATTACK.HIT : ATTACK.MISS;
  const outcome = resolveOpposed(attack, defence);
  if ( outcome === OPPOSED.FIRST ) return ATTACK.HIT;
  return (outcome === OPPOSED.STALEMATE) && attack.success ? ATTACK.STALEMATE : ATTACK.MISS;
}
