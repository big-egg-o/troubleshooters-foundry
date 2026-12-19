/**
 * Combat with the game's initiative (p. 90): an Alertness check for Cast Characters, the Basic Skill
 * or a preset number for Director Characters, and Cast Characters first on a tie.
 * Ending the combat ends the fight scene: combatants drop Mortal Peril and get their Vitality back (p. 99).
 * Out Cold and Wounded stay, since getting rid of them needs the table (D-010).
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
  _onDelete(options, userId) {
    super._onDelete(options, userId);
    if ( userId === game.user.id ) healAfterFight(this.combatants.map(c => c.actor));
  }

  /** @override */
  _sortCombatants(a, b) {
    const ia = Number.isNumeric(a.initiative) ? a.initiative : -Infinity;
    const ib = Number.isNumeric(b.initiative) ? b.initiative : -Infinity;
    const castFirst = c => (c.actor?.type === "cast" ? 0 : 1);
    return (ib - ia) || (castFirst(a) - castFirst(b)) || (a.id > b.id ? 1 : -1);
  }
}

/**
 * Healing when a fight scene is over (p. 99), with one chat line per character it changed.
 * Dead characters stay as they are.
 * @param {(Actor|null)[]} actors  The combatants' actors; a linked actor may appear more than once.
 */
async function healAfterFight(actors) {
  const lines = [];
  for ( const actor of new Set(actors) ) {
    if ( !actor?.isOwner || actor.statuses.has(CONFIG.specialStatusEffects.DEFEATED) ) continue;
    const { value, max } = actor.system.vitality;
    const peril = actor.statuses.has("mortalPeril");
    if ( !peril && (value >= max) ) continue;
    if ( peril ) await actor.toggleStatusEffect("mortalPeril", { active: false });
    if ( value < max ) await actor.update({ "system.vitality.value": max });
    lines.push(game.i18n.format(`TROUBLESHOOTERS.Vitality.${peril ? "HealedPeril" : "Healed"}`, { name: actor.name, max }));
  }
  if ( lines.length ) await ChatMessage.create({ content: lines.map(line => `<p>${line}</p>`).join("") });
}
