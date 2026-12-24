/**
 * The book's Conditions as Foundry token status effects (p. 100–101), replacing the core list.
 * Foundry's Dead marker is kept for the combat tracker's defeated state.
 * @module conditions
 */

import { CONDITION_IDS, CONDITION_STACK_MAX } from "./rules/lists.mjs";

const ICONS = {
  blinded: "blind", deaf: "deaf", exhausted: "sleep", frightened: "terror", intoxicated: "tankard",
  mortalPeril: "bones", onFire: "fire", outCold: "unconscious", overburdened: "item-bag", paralysed: "paralysis",
  prone: "falling", restrained: "net", stunned: "daze", surprised: "lightning", terrified: "hazard", wounded: "blood"
};

/** Replaces CONFIG.statusEffects with the Conditions. Call during init. */
export function configureConditions() {
  const dead = CONFIG.statusEffects.dead;
  CONFIG.statusEffects.length = 0;
  for ( const id of CONDITION_IDS ) {
    CONFIG.statusEffects[id] = { id, name: `TROUBLESHOOTERS.Condition.${id}`, img: `icons/svg/${ICONS[id]}.svg` };
  }
  CONFIG.statusEffects.dead = dead;
  CONFIG.specialStatusEffects.BLIND = "blinded";
}

/**
 * How many of a Condition an actor has. The count is kept on the effect behind the token icon, so the two
 * can't disagree: clicking the icon on the token adds the first one or removes all of them.
 * @param {Actor} actor
 * @param {string} id  Condition ID.
 * @returns {number}
 */
export function conditionCount(actor, id) {
  if ( !actor.statuses.has(id) ) return 0;
  return actor.effects.find(effect => effect.statuses.has(id))?.getFlag("troubleshooters", "count") ?? 1;
}

/**
 * Adds or removes one of a stacking Condition, within 0 and the most it counts to.
 * @param {Actor} actor
 * @param {string} id  Condition ID.
 * @param {number} step  1 or -1.
 */
export async function stepCondition(actor, id, step) {
  const old = conditionCount(actor, id);
  const count = old + step;
  if ( (count < 0) || (count > CONDITION_STACK_MAX) ) return;
  if ( !old || !count ) return actor.toggleStatusEffect(id, { active: !!count });
  await actor.effects.find(effect => effect.statuses.has(id)).setFlag("troubleshooters", "count", count);
  if ( (id === "exhausted") && (step < 0) ) return restoreVitality(actor);
}

/**
 * Exhausted is dropped after a good night's sleep (p. 100), so outside a fight Vitality is then full again.
 * @param {Actor} actor  A Cast Character.
 */
function restoreVitality(actor) {
  if ( actor.inCombat ) return;
  return actor.update({ "system.vitality.value": actor.system.vitality.max });
}

/**
 * Covers the last Exhausted, whether it is removed on the sheet or on the token.
 * @param {ActiveEffect} effect
 * @param {object} _options
 * @param {string} userId
 */
export function onDeleteActiveEffect(effect, _options, userId) {
  const actor = effect.parent;
  if ( (userId === game.user.id) && (actor?.type === "cast") && effect.statuses.has("exhausted") ) restoreVitality(actor);
}
