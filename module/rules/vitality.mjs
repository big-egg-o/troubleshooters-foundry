/**
 * Vitality loss, Recovery and the Conditions that may be taken instead of Vitality loss (p. 94–95).
 * @module rules/vitality
 */

/** How a hit can be taken (p. 95), including the Conditions from Paralytic and Snaring weapons (p. 115). */
export const DAMAGE_CHOICES = Object.freeze({
  LOSS: "loss", WOUNDED: "wounded", MORTAL_PERIL: "mortalPeril", STUNNED: "stunned", PARALYSED: "paralysed", RESTRAINED: "restrained"
});

/**
 * Vitality loss from a hit: each Soak point cancels one point of damage (p. 94).
 * @param {number} damage   Points from the Damage roll.
 * @param {number} [soak]   Points from the Soak roll.
 * @returns {number}
 */
export function vitalityLoss(damage, soak = 0) {
  return Math.max(damage - soak, 0);
}

/**
 * Vitality after a hit, stopping at 0 (Out Cold).
 * @param {number} current
 * @param {number} damage   Points from the Damage roll.
 * @param {number} [soak]   Points from the Soak roll.
 * @returns {number}
 */
export function vitalityAfterDamage(current, damage, soak = 0) {
  return Math.max(current - vitalityLoss(damage, soak), 0);
}

/**
 * Vitality after a Recovery roll, never above Max Vitality.
 * @param {number} current
 * @param {number} points
 * @param {number} max
 * @returns {number}
 */
export function vitalityAfterRecovery(current, points, max) {
  return Math.max(Math.min(current + points, max), current);
}

/**
 * Ways a character may take a hit (p. 95, 101): Cast Characters and Bosses may take Wounded or Mortal Peril,
 * Lieutenants only Wounded, everyone else only Vitality loss. Weapon tags rule out or replace these Conditions
 * (p. 115). A Condition the character already has can't be taken again.
 * @param {string} actorType           "cast" or "directorCharacter".
 * @param {string} [kind]              Director Character kind.
 * @param {Set<string>} [conditions]   Condition IDs the character already has.
 * @param {string[]} [tags]            Tag IDs of the weapon (rules/weapon-tags.mjs).
 * @returns {string[]}  DAMAGE_CHOICES values.
 */
export function damageChoices(actorType, kind, conditions = new Set(), tags = []) {
  const { LOSS, WOUNDED, MORTAL_PERIL, STUNNED, PARALYSED, RESTRAINED } = DAMAGE_CHOICES;
  const [paralytic, snaring, nonLethal] = ["paralytic", "snaring", "nonLethal"].map(tag => tags.includes(tag));
  const choices = [LOSS];
  const takesPeril = (actorType === "cast") || (kind === "boss");
  if ( takesPeril || (kind === "lieutenant") ) {
    if ( !paralytic && !snaring ) choices.push(WOUNDED);
    if ( paralytic ) choices.push(STUNNED);
    if ( snaring ) choices.push(RESTRAINED);
  }
  if ( takesPeril && paralytic ) choices.push(PARALYSED);
  else if ( takesPeril && !snaring && !nonLethal ) choices.push(MORTAL_PERIL);
  return choices.filter(choice => !conditions.has(choice));
}

/**
 * Max Vitality of a Cast Character from Agility and the better Combat Skill (p. 34, p. 129; D-008):
 * 4, 5 if either is 45+, 6 if either is 65+, 7 if both are 65+. Each Exhausted Condition halves it, rounding
 * down (p. 100; D-009).
 * @param {number} agility
 * @param {number} melee
 * @param {number} rangedCombat
 * @param {number} [exhausted]  Exhausted Conditions the character has.
 * @returns {number}
 */
export function maxVitality(agility, melee, rangedCombat, exhausted = 0) {
  const combat = Math.max(melee, rangedCombat);
  const best = Math.max(agility, combat);
  let max = best >= 45 ? 5 : 4;
  if ( best >= 65 ) max = 6;
  if ( Math.min(agility, combat) >= 65 ) max = 7;
  for ( let i = 0; i < exhausted; i++ ) max = Math.floor(max / 2);
  return max;
}

/**
 * Vitality after Max Vitality changes (RQ-011): it rises by as much as Max rose, never above the new Max,
 * and only drops when it is above a lower Max.
 * @param {number} current
 * @param {number} oldMax
 * @param {number} newMax
 * @returns {number}
 */
export function vitalityAfterMaxChange(current, oldMax, newMax) {
  return Math.min(current + Math.max(newMax - oldMax, 0), newMax);
}
