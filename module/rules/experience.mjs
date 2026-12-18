/**
 * Experience checks in the post-session phase (p. 126–127; basic experience only, D-003).
 * @module rules/experience
 */

/**
 * Skill value after an Experience check: a d% roll equal to or over the Skill raises it by a d6 (p. 127).
 * There is no Karma and no Flip. Only a roll of 100 can raise a Skill of 100, so 106 is the highest value.
 * @param {number} skill
 * @param {number} roll  d% outcome, 1–100
 * @param {number} d6    The increase roll, used only if the Skill rises.
 * @returns {number}
 */
export function skillAfterExperience(skill, roll, d6) {
  return roll >= skill ? skill + d6 : skill;
}
