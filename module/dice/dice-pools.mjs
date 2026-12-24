/**
 * Damage, Soak and Recovery rolls in Foundry (p. 21). The formula comes from rules/dice-pools.mjs,
 * and Foundry's own roll card shows the dice and the number of points.
 * @module dice/dice-pools
 */

import { conditionCount } from "../conditions.mjs";
import { POOL_MAX_DICE, poolFormula } from "../rules/dice-pools.mjs";

const DIALOG_TEMPLATE = "systems/troubleshooters/templates/dice-pool-dialog.hbs";

const DICE_CHOICES = Array.from({ length: POOL_MAX_DICE }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }));

/**
 * Protection dice an actor soaks with: 1 more for each Intoxicated (p. 100).
 * @param {Actor} actor
 * @returns {number}
 */
export function protectionDice(actor) {
  return Math.min(actor.system.protection + conditionCount(actor, "intoxicated"), POOL_MAX_DICE);
}

/**
 * Rolls a dice pool and posts it to chat. Asks for the number of dice if none is given, naming the attacker
 * and the target for an attack's damage.
 * @param {Actor} actor
 * @param {string} kind      One of POOL_KINDS.
 * @param {number} [dice]    Number of dice.
 * @param {{uuid: string, name: string, reroll?: boolean, attackId?: string}} [target]  Token the roll is for, from an
 *   attack; reroll marks damage from a hit with Good Karma, which may be rolled again once (p. 95).
 * @param {{tags?: string, tagIds?: string[], bonus?: number, soakFor?: {roll: string, actor: string}}} [details]
 *   Damage shows the weapon tags and bonus. Tag IDs limit how the hit can be taken. Soak identifies the damage roll and actor it resolves.
 * @returns {Promise<ChatMessage|null>}  null if the dialog was dismissed.
 */
export async function rollPool(actor, kind, dice, target, { tags, tagIds, bonus, soakFor } = {}) {
  if ( !dice ) {
    const content = await foundry.applications.handlebars.renderTemplate(DIALOG_TEMPLATE, {
      choices: DICE_CHOICES,
      // A Soak roll uses the Protection dice (p. 26); other pools start at 2.
      selected: String(((kind === "soak") && protectionDice(actor)) || 2)
    });
    const data = await foundry.applications.api.DialogV2.input({
      window: { title: target ? game.i18n.format("TROUBLESHOOTERS.Pool.TitleAgainst", { name: actor.name, target: target.name })
        : `TROUBLESHOOTERS.Pool.Title.${kind}` },
      content,
      ok: { label: "TROUBLESHOOTERS.Check.Roll", icon: "fa-solid fa-dice-d6" }
    });
    if ( !data ) return null;
    dice = Number(data.dice);
  }
  const roll = await new Roll(poolFormula(kind, dice)).evaluate();
  const pool = { kind, dice, points: roll.total, target, soakFor, tags: tags || undefined, tagIds, bonus: bonus || undefined };
  return roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: game.i18n.format(`TROUBLESHOOTERS.Pool.Flavor.${kind}`, { dice }),
    flags: { troubleshooters: { pool } }
  });
}
