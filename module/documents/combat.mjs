/**
 * Combat with the game's initiative (p. 90): an Alertness check, or a preset number for some Director Characters,
 * and Cast Characters first on a tie. A Director Character without Alertness uses the Basic Skill.
 * Pips from Conditions and from Bad Karma on the last attack apply (p. 95, p. 100–101). Long Reach adds 2 (p. 115).
 * Ending the combat ends the fight scene: combatants drop Mortal Peril and get their Vitality back (p. 99).
 * Out Cold and Wounded stay, since getting rid of them needs the table (D-010).
 * @module documents/combat
 */

import { paragraphs } from "../chat.mjs";
import { actorPenalties } from "../dice/task-check.mjs";
import { CHECK_KINDS } from "../rules/conditions.mjs";
import { KARMA_GAIN, changeStoryPoints } from "../rules/story-points.mjs";
import { KARMA, evaluateTaskCheck, initiativeFromCheck } from "../rules/task-check.mjs";
import { initiativeWithReach } from "../rules/weapon-tags.mjs";

/**
 * What a combatant's initiative comes from. A Director Character's Skills are typed in by name, so Alertness is
 * recognised by its name in the current language.
 * @param {Actor} actor
 * @returns {{label: string, skill: number, preset: number|null}}
 */
function initiativeSource(actor) {
  const system = actor.system;
  const alertness = game.i18n.localize("TROUBLESHOOTERS.Skill.alertness");
  if ( actor.type === "cast" ) return { label: alertness, skill: system.skills.alertness.value, preset: null };
  const row = system.skills.find(({ name }) => name.trim().toLowerCase() === alertness.toLowerCase());
  if ( row ) return { label: alertness, skill: row.value, preset: system.initiative };
  return { label: game.i18n.localize("TROUBLESHOOTERS.Director.basic"), skill: system.basic, preset: system.initiative };
}

/**
 * Whether a combatant has a Long Reach weapon: a slotted gear kit, or a Director Character's attack (D-018).
 * @param {Actor} actor
 * @returns {boolean}
 */
function hasLongReach(actor) {
  if ( actor.type === "cast" ) return actor.itemTypes.gearKit.some(kit => kit.system.slotted && kit.system.weaponTags.has("longReach"));
  return actor.system.attacks.some(attack => attack.weaponTags.has("longReach"));
}

/**
 * Rolls an initiative check, which uses up the Bad Karma penalty and can give a Story Point.
 * @param {Actor} actor
 * @param {string} label  Name of the Skill.
 * @param {number} skill
 * @returns {Promise<{base: number, badKarma: boolean, roll: Roll, lines: string[]}>}  Initiative before Long Reach,
 *   and the lines that explain it in chat.
 */
async function rollInitiativeCheck(actor, label, skill) {
  const roll = await new Roll("1d100").evaluate();
  const penalties = actorPenalties(actor, CHECK_KINDS.OTHER, "alertness");
  const check = { roll: roll.total, skill, pips: penalties.reduce((sum, { pips }) => sum + pips, 0) };
  const { karma } = evaluateTaskCheck(check);
  const lines = [game.i18n.format("TROUBLESHOOTERS.Initiative.Rolled", { label, skill, roll: roll.total }),
    ...penalties.map(penalty => game.i18n.format("TROUBLESHOOTERS.Initiative.Penalty", { name: penalty.name, pips: penalty.label }))];
  // This was the next check after a Bad Karma attack, so the penalty is used up (p. 95).
  if ( actor.getFlag("troubleshooters", "badKarma") ) await actor.setFlag("troubleshooters", "badKarma", false);
  // Karma on the initiative check gives a Story Point like any task check (p. 83).
  if ( (actor.type === "cast") && karma ) {
    const current = actor.system.storyPoints;
    const points = changeStoryPoints(current, KARMA_GAIN);
    if ( points > current ) await actor.update({ "system.storyPoints": points });
    lines.push(game.i18n.localize(points > current ? "TROUBLESHOOTERS.Check.KarmaStoryPoint" : "TROUBLESHOOTERS.Check.KarmaAtCap"));
  }
  return { base: initiativeFromCheck(check), badKarma: karma === KARMA.BAD, roll, lines };
}

/** Out Cold characters are out of the fight (p. 99), so the tracker shows them as defeated and can skip them. */
export class TroubleshootersCombatant extends foundry.documents.Combatant {
  /** @override */
  get isDefeated() {
    return super.isDefeated || !!this.actor?.statuses.has("outCold");
  }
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
      const { base, badKarma, roll, lines } = preset === null ? await rollInitiativeCheck(combatant.actor, label, skill)
        : { base: preset, lines: [game.i18n.localize("TROUBLESHOOTERS.Initiative.Preset")] };
      const initiative = initiativeWithReach(base, hasLongReach(combatant.actor), badKarma);
      if ( initiative > base ) lines.push(game.i18n.localize("TROUBLESHOOTERS.Initiative.LongReach"));
      const message = {
        speaker: ChatMessage.getSpeaker({ actor: combatant.actor, token: combatant.token, alias: combatant.name }),
        whisper: combatant.hidden ? ChatMessage.getWhisperRecipients("GM") : []
      };
      if ( roll ) {
        // Foundry plays the dice sound of every message that does not turn it off, so only the first one keeps it.
        if ( messages.some(m => m.rolls) ) message.sound = null;
        message.rolls = [roll];
      }
      const heading = game.i18n.format("TROUBLESHOOTERS.Initiative.Heading", { initiative });
      message.content = `<div class="tt-check"><h4 class="tt-check-title">${heading}</h4>${paragraphs(...lines)}</div>`;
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
    const isCast = c => c.actor?.type === "cast";
    if ( (a.initiative === b.initiative) && (isCast(a) !== isCast(b)) ) return isCast(a) ? -1 : 1;
    return super._sortCombatants(a, b);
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
  if ( lines.length ) await ChatMessage.create({ content: paragraphs(...lines) });
}
