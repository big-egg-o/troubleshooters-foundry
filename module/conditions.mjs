/**
 * The book's Conditions (p. 100–101) and In Cover as Foundry token status effects, replacing the core list.
 * Foundry's Dead marker is kept for the combat tracker's defeated state.
 * @module conditions
 */

import { CONDITION_IDS, CONDITION_STACK_MAX, STACKING_CONDITION_IDS } from "./rules/lists.mjs";

const ICONS = {
  blinded: "blind", deaf: "deaf", exhausted: "sleep", frightened: "terror", inCover: "shield", intoxicated: "tankard",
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
}

/**
 * A good night's sleep drops one Exhausted and one Intoxicated (p. 100) and restores Vitality (D-023).
 * @param {Actor} actor  A Cast Character.
 */
export async function sleepWell(actor) {
  for ( const id of STACKING_CONDITION_IDS ) await stepCondition(actor, id, -1);
  await actor.update({ "system.vitality.value": actor.system.vitality.max });
}

/**
 * Exhausted lowers current Vitality to the lower Max (p. 100). Saving that keeps it there when Max rises again.
 * Runs when an Exhausted is added on the sheet or on the token.
 * @param {ActiveEffect} effect
 * @param {...*} args  The hook's other arguments, ending with the ID of the acting user.
 */
export function onChangeExhausted(effect, ...args) {
  const actor = effect.parent;
  if ( (args.at(-1) !== game.user.id) || (actor?.type !== "cast") || !effect.statuses.has("exhausted") ) return;
  actor.update({ "system.vitality.value": actor.system.vitality.value });
}
