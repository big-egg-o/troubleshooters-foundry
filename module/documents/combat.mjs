/**
 * Combat with the game's initiative (p. 90): an Alertness check for Cast Characters, the Basic Skill
 * or a preset number for Director Characters, and Cast Characters first on a tie.
 * @module documents/combat
 */

import { KARMA_GAIN, changeStoryPoints } from "../rules/story-points.mjs";
import { evaluateTaskCheck, initiativeFromCheck } from "../rules/task-check.mjs";

/**
 * What a combatant's initiative comes from.
 * @param {Actor} actor
 * @returns {{label: string, skill: number, preset: number|null}}
 */
function initiativeSource(actor) {
  const system = actor.system;
  if ( actor.type === "cast" ) {
    return { label: game.i18n.localize("TROUBLESHOOTERS.Skill.alertness"), skill: system.skills.alertness.value, preset: null };
  }
  return { label: game.i18n.localize("TROUBLESHOOTERS.Director.basic"), skill: system.basic, preset: system.initiative };
}

export default class TroubleshootersCombat extends foundry.documents.Combat {
  /** @override */
  async rollInitiative(ids, { updateTurn = true } = {}) {
    ids = typeof ids === "string" ? [ids] : ids;
    const updates = [];
    const messages = [];
    for ( const id of ids ) {
      const combatant = this.combatants.get(id);
      if ( !combatant?.isOwner || !combatant.actor ) continue;
      const { label, skill, preset } = initiativeSource(combatant.actor);
      const message = {
        speaker: ChatMessage.getSpeaker({ actor: combatant.actor, token: combatant.token, alias: combatant.name }),
        whisper: combatant.hidden ? ChatMessage.getWhisperRecipients("GM") : []
      };
      let initiative = preset;
      if ( initiative === null ) {
        const roll = await new Roll("1d100").evaluate();
        initiative = initiativeFromCheck({ roll: roll.total, skill });
        message.rolls = [roll];
        message.flavor = game.i18n.format("TROUBLESHOOTERS.Initiative.Rolled", { label, skill, roll: roll.total, initiative });
        // Karma on the initiative check gives a Story Point like any task check (p. 83).
        const actor = combatant.actor;
        if ( (actor.type === "cast") && evaluateTaskCheck({ roll: roll.total, skill }).karma ) {
          await actor.update({ "system.storyPoints": changeStoryPoints(actor.system.storyPoints, KARMA_GAIN) });
          message.flavor += ` ${game.i18n.localize("TROUBLESHOOTERS.Check.KarmaStoryPoint")}`;
        }
      }
      else message.content = game.i18n.format("TROUBLESHOOTERS.Initiative.Preset", { initiative });
      updates.push({ _id: id, initiative });
      messages.push(message);
    }
    if ( !updates.length ) return this;
    const options = { turnEvents: false };
    if ( !updateTurn ) options.combatTurn = this.turn;
    await this.updateEmbeddedDocuments("Combatant", updates, options);
    await ChatMessage.create(messages);
    return this;
  }

  /** @override */
  _sortCombatants(a, b) {
    const ia = Number.isNumeric(a.initiative) ? a.initiative : -Infinity;
    const ib = Number.isNumeric(b.initiative) ? b.initiative : -Infinity;
    const castFirst = c => (c.actor?.type === "cast" ? 0 : 1);
    return (ib - ia) || (castFirst(a) - castFirst(b)) || (a.id > b.id ? 1 : -1);
  }
}
