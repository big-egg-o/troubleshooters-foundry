/**
 * Combat with the game's initiative (p. 90): an Alertness check, or a preset number for some Director Characters,
 * and Cast Characters first on a tie. A Director Character without Alertness uses the Basic Skill.
 * Everyone gets one turn per round when an initiative changes: someone who has started their turn keeps their place
 * until the round ends, and someone who hasn't can't move ahead of the current character (RQ-026).
 * Pips from Conditions and from Bad Karma on the last attack apply (p. 95, p. 100–101). Long Reach adds 2 (p. 115).
 * Ending the combat ends the fight scene: combatants drop Mortal Peril and get their Vitality back (p. 99), and
 * Director Characters their Flips (p. 206).
 * Surprised ends with the character's turn (p. 101). Out Cold and Wounded stay, since getting rid of them needs the table (D-010).
 * @module documents/combat
 */

import { paragraphs } from "../chat.mjs";
import { actorPenalties, initiativeOf, renderCard, tickSkill } from "../dice/task-check.mjs";
import { CHECK_KINDS } from "../rules/conditions.mjs";
import { KARMA_GAIN, changeStoryPoints } from "../rules/story-points.mjs";
import { KARMA, evaluateTaskCheck } from "../rules/task-check.mjs";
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
 * @returns {Promise<{check: StoredCheck, roll: Roll}>}
 */
async function rollInitiativeCheck(actor, label, skill) {
  const roll = await new Roll("1d100").evaluate();
  const penalties = actorPenalties(actor, CHECK_KINDS.OTHER, "alertness");
  const check = { label, skill, pips: penalties.reduce((sum, { pips }) => sum + pips, 0), roll: roll.total, flipped: null,
    storyPoints: actor.type === "cast" };
  const { karma } = evaluateTaskCheck(check);
  // Long Reach doesn't count on Bad Karma (D-018).
  check.initiative = { penalties, longReach: hasLongReach(actor) && (karma !== KARMA.BAD) };
  // This was the next check after a Bad Karma attack, so the penalty is used up (p. 95).
  if ( actor.getFlag("troubleshooters", "badKarma") ) await actor.setFlag("troubleshooters", "badKarma", false);
  // Karma on the initiative check gives a Story Point like any task check (p. 83).
  if ( check.storyPoints && karma ) {
    const current = actor.system.storyPoints;
    const points = changeStoryPoints(current, KARMA_GAIN);
    check.karmaPoints = points - current;
    if ( check.karmaPoints ) await actor.update({ "system.storyPoints": points });
  }
  if ( actor.type === "cast" ) await tickSkill(actor, "alertness");
  return { check, roll };
}

/**
 * The initiative that decides a combatant's place in a round. A number that would skip them or give them a second
 * turn counts from the next round (p. 90).
 * @param {Combatant} combatant
 * @param {number} round
 * @returns {number|null}
 */
function placeIn(combatant, round) {
  const kept = combatant.getFlag("troubleshooters", "place");
  return kept?.round === round ? kept.initiative : combatant.initiative;
}

/** Out Cold characters are out of the fight (p. 99), so the tracker shows them as defeated and can skip them. */
export class TroubleshootersCombatant extends foundry.documents.Combatant {
  /** @override */
  get isDefeated() {
    return super.isDefeated || !!this.actor?.statuses.has("outCold");
  }

  /** @override */
  async _preUpdate(changed, options, user) {
    if ( (await super._preUpdate(changed, options, user)) === false ) return false;
    if ( !("initiative" in changed) ) return;
    const { started, round, turn, turns } = this.parent;
    // Setting the number again clears a place kept from before, also from an earlier start of the fight.
    let place = null;
    if ( started && (turn !== null) ) {
      const current = placeIn(turns[turn], round);
      const acted = turns.indexOf(this) <= turn;
      if ( acted ) place = { round, initiative: placeIn(this, round) };
      // Right after the current character; the fraction puts the highest first if there are several.
      else if ( (current !== null) && (changed.initiative !== null) && (changed.initiative >= current) ) {
        place = { round, initiative: current - 0.01 + (changed.initiative / 1e5) };
      }
    }
    foundry.utils.setProperty(changed, "flags.troubleshooters.place", place);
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
      const message = {
        speaker: ChatMessage.getSpeaker({ actor: combatant.actor, token: combatant.token, alias: combatant.name }),
        whisper: combatant.hidden ? ChatMessage.getWhisperRecipients("GM") : []
      };
      let initiative;
      if ( preset === null ) {
        const { check, roll } = await rollInitiativeCheck(combatant.actor, label, skill);
        Object.assign(check.initiative, { combat: this.id, combatant: id, round: this.round, turn: this.combatant?.id ?? null });
        initiative = initiativeOf(check);
        message.content = await renderCard(check);
        // Foundry's own flag for Initiative rolls tells the module Dice So Nice to hold back the new turn order.
        message.flags = { core: { initiativeRoll: true }, troubleshooters: { check } };
        // Only a message's author can flip it, so a character the Director rolls for gets its player as the author.
        const players = combatant.hidden || !game.user.isGM ? [] : combatant.players.filter(user => user.active);
        const author = players.find(user => user.character === combatant.actor) ?? players[0];
        if ( author ) message.author = author.id;
        // Foundry plays the dice sound of every message that does not turn it off, so only the first one keeps it.
        if ( messages.some(m => m.rolls) ) message.sound = null;
        message.rolls = [roll];
      } else {
        const longReach = hasLongReach(combatant.actor);
        initiative = initiativeWithReach(preset, longReach);
        const lines = ["Preset", ...(longReach ? ["LongReach"] : [])].map(key => game.i18n.localize(`TROUBLESHOOTERS.Initiative.${key}`));
        const heading = game.i18n.format("TROUBLESHOOTERS.Initiative.Heading", { initiative });
        message.content = `<div class="tt-check"><h4 class="tt-check-title">${heading}</h4>${paragraphs(...lines)}</div>`;
      }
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

  /**
   * Foundry picks the first turn from the order of the old round, which matters when it skips defeated combatants.
   * @override
   */
  async nextRound() {
    this.turns.sort((a, b) => this._sortCombatants(a, b, this.round + 1));
    return super.nextRound();
  }

  /** @override */
  _onUpdate(changed, options, userId) {
    // Foundry only sorts again when a combatant changes.
    if ( "round" in changed ) this.turns.sort(this._sortCombatants).forEach((combatant, i) => combatant.turnNumber = i);
    super._onUpdate(changed, options, userId);
  }

  /**
   * Foundry only runs this going forward, so stepping back a turn changes nothing.
   * @override
   */
  async _onEndTurn(combatant, context) {
    await super._onEndTurn(combatant, context);
    if ( !context.skipped && combatant.actor?.statuses.has("surprised") ) {
      await combatant.actor.toggleStatusEffect("surprised", { active: false });
    }
  }

  /** @override */
  _onDelete(options, userId) {
    super._onDelete(options, userId);
    if ( userId === game.user.id ) healAfterFight(this.combatants.map(c => c.actor));
  }

  /**
   * Foundry calls this without the combat as `this`.
   * @override
   */
  _sortCombatants(a, b, round = a.parent.round) {
    const isCast = c => c.actor?.type === "cast";
    const [first, second] = [a, b].map(c => ({ id: c.id, initiative: placeIn(c, round) }));
    if ( (first.initiative === second.initiative) && (isCast(a) !== isCast(b)) ) return isCast(a) ? -1 : 1;
    return super._sortCombatants(first, second);
  }
}

/**
 * Healing when a fight scene is over (p. 99), with one chat line per character it healed. Flips come back quietly.
 * Dead characters stay as they are.
 * @param {(Actor|null)[]} actors  The combatants' actors; a linked actor may appear more than once.
 */
async function healAfterFight(actors) {
  const lines = [];
  const outCold = [];
  for ( const actor of new Set(actors) ) {
    if ( !actor?.isOwner || actor.statuses.has(CONFIG.specialStatusEffects.DEFEATED) ) continue;
    if ( actor.statuses.has("outCold") ) outCold.push(actor.name);
    const { vitality: { value, max }, flips } = actor.system;
    if ( flips && (flips.value < flips.max) ) await actor.update({ "system.flips.value": flips.max });
    const peril = actor.statuses.has("mortalPeril");
    if ( !peril && (value >= max) ) continue;
    if ( peril ) await actor.toggleStatusEffect("mortalPeril", { active: false });
    if ( value < max ) await actor.update({ "system.vitality.value": max });
    lines.push(game.i18n.format(`TROUBLESHOOTERS.Vitality.${peril ? "HealedPeril" : "Healed"}`, { name: actor.name, max }));
  }
  if ( outCold.length ) lines.push(game.i18n.format("TROUBLESHOOTERS.Vitality.StillOutCold", { names: game.i18n.getListFormatter().format(outCold) }));
  if ( lines.length ) await ChatMessage.create({ content: paragraphs(...lines) });
}
