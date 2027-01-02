/**
 * Task check flow in Foundry: pips dialog, d% roll, chat card, Flip and reroll (p. 80–83).
 * The outcome is decided by the pure rules in rules/task-check.mjs.
 * @module dice/task-check
 */

import { weaponTagText } from "../apps/options.mjs";
import { onCardAction } from "../chat.mjs";
import { conditionCount } from "../conditions.mjs";
import { CHECK_KINDS, checkPenalties } from "../rules/conditions.mjs";
import { POOL_MAX_DICE } from "../rules/dice-pools.mjs";
import {
  ABILITY_USES, BIND_GAINS, FLIP_COSTS, FOCUSED_PIPS, KARMA_GAIN, REROLL_COSTS, changeStoryPoints
} from "../rules/story-points.mjs";
import {
  AIMED_SHOT, KARMA, MODIFIER_CATEGORIES, canFlip, canReroll, canUseAbility, evaluateTaskCheck, finalOutcome, flipRoll,
  initiativeAfterAimedShot, initiativeFromCheck, karmaEffect
} from "../rules/task-check.mjs";
import { emptiesWeapon, initiativeWithReach } from "../rules/weapon-tags.mjs";

const { renderTemplate } = foundry.applications.handlebars;

const DIALOG_TEMPLATE = "systems/troubleshooters/templates/task-check-dialog.hbs";
const CARD_TEMPLATE = "systems/troubleshooters/templates/task-check-card.hbs";

/** Difficulty levels and their pips (p. 81). */
const DIFFICULTIES = [
  { pips: 5, id: "veryEasy" }, { pips: 2, id: "easy" }, { pips: 0, id: "challenging" },
  { pips: -2, id: "hard" }, { pips: -5, id: "veryHard" }
];

/** Categories entered as a number of pips; difficulty has its own select. */
const PIP_INPUTS = MODIFIER_CATEGORIES.filter(id => id !== "difficulty");

/** Net pips, for both the live preview and the submitted roll. Up and Down pips cancel pip for pip (p. 81). */
function totalPips(data) {
  return [...MODIFIER_CATEGORIES, "conditions"].reduce((sum, id) => sum + (Math.trunc(data[id]) || 0), data.aimed ? AIMED_SHOT.pips : 0);
}

const signed = value => value > 0 ? `+${value}` : String(value).replace("-", "−");

/** Pips one category can give, offered as a list so no other value can be entered (p. 81). */
const PIP_CHOICES = Array.from({ length: 11 }, (_, i) => i - 5)
  .map(pips => ({ value: String(pips), label: signed(pips) }));

/** Extra Damage dice for an attack, such as from emptying the weapon at one target (p. 94). */
const EXTRA_DICE_CHOICES = Array.from({ length: POOL_MAX_DICE }, (_, i) => ({ value: String(i), label: String(i) }));

/**
 * @typedef {object} StoredCheck  What the chat message keeps in its flags.
 * @property {string} label    Display name of the Skill or attack.
 * @property {number} skill    Skill value.
 * @property {number} pips     Net pips.
 * @property {number} roll     Original d% outcome.
 * @property {number|null} flipped  Flipped outcome, once flipped.
 * @property {boolean} [freeFlip]  An attack in Mortal Peril, which can be flipped at will (p. 95).
 * @property {number} [rerolled]  Outcome that a reroll replaced.
 * @property {string} [rerolledWith]  Name of the Ability used for the reroll.
 * @property {string} [succeeded]  Name of the Ability that turned the failure into a success.
 * @property {{name: string, notes: string, uses: string[]}[]} [abilities]  Abilities the player used on this check, with IDs from ABILITY_USES.
 * @property {string} [kind]   One of CHECK_KINDS.
 * @property {number} [conditionPips]  The part of the pips that comes from Conditions and Karma.
 * @property {boolean} [knockedProne]  Whether Bad Karma on this defence knocked the character Prone.
 * @property {boolean} [bind]  Turned into a failure to put the character in a bind (p. 105).
 * @property {number|null} [karmaPoints]  Story Points gained from Karma, after the cap.
 * @property {string} [bindReason]   One of BIND_GAINS, once bind is set.
 * @property {number} [bindPoints]   Story Points gained from the bind, after the cap.
 * @property {boolean} storyPoints  Whether the roller has Story Points (Cast Characters only).
 * @property {object|null} [attack]  Target of an attack, from attackOnTarget in dice/attack.mjs.
 * @property {Weapon} [weapon]  Weapon the attack is made with.
 * @property {boolean} [aimed]  Whether the attack is an aimed shot.
 * @property {number} [aimedInitiative]  Initiative after the aimed shot, in a fight.
 * @property {InitiativeCheck} [initiative]  Set on an initiative check (documents/combat.mjs).
 */

/**
 * @typedef {object} InitiativeCheck
 * @property {string} combat       ID of the combat.
 * @property {string} combatant    ID of the combatant.
 * @property {number} round        Round it was rolled in, 0 before the fight starts.
 * @property {string|null} turn    ID of the combatant whose turn it was.
 * @property {boolean} longReach   Whether Long Reach adds to it.
 * @property {{name: string, label: string}[]} penalties  Pips from Conditions and Karma, for the card.
 */

/**
 * @typedef {object} Weapon  A Cast Character's gear kit or a Director Character's attack (p. 114–115).
 * @property {string} [name]    Name of the gear kit; a Director Character's attack is already named by the label.
 * @property {number} [damage]  Damage dice.
 * @property {string} tags      Its tags as text, shown on the attack and damage cards.
 * @property {string[]} [tagIds]  Weapon tags with an automated effect (rules/weapon-tags.mjs).
 */

/**
 * Pips from an actor's Conditions and from Bad Karma on their last attack, with their names (p. 95, p. 100–101).
 * @param {Actor} actor
 * @param {string} kind       One of CHECK_KINDS.
 * @param {string} [skillId]  Skill ID, if the check is a Skill.
 * @returns {{name: string, pips: number, label: string}[]}  The label is the pips with their sign.
 */
export function actorPenalties(actor, kind, skillId) {
  // Foundry keeps the combat an effect started in, so a wound from an earlier fight still counts in a later one.
  const wound = actor.statuses.has("wounded") && actor.effects.find(effect => effect.statuses.has("wounded"));
  const freshWound = !!wound?.start?.combat && (wound.start.combat === game.combat);
  const badKarma = !!actor.getFlag("troubleshooters", "badKarma");
  return checkPenalties({ conditions: actor.statuses, kind, skillId, freshWound, badKarma,
    intoxicated: conditionCount(actor, "intoxicated") })
    .map(({ id, pips }) => ({ pips, label: signed(pips), name: game.i18n.localize(id === "badKarma" ? "TROUBLESHOOTERS.Check.BadKarmaAttack"
      : `TROUBLESHOOTERS.Condition.${id}`) }));
}

/**
 * Ticks a Cast Character's Skill when it is rolled (p. 127). The tick can be removed on the sheet, because the
 * Director can refuse it. Rolling also means play goes on, so what is left of the last post-session phase is cleared.
 * @param {Actor} actor
 * @param {string} id  Skill ID.
 */
export async function tickSkill(actor, id) {
  const changes = {};
  if ( !actor.system.skills[id].tick ) changes[`system.skills.${id}.tick`] = true;
  if ( actor.getFlag("troubleshooters", "experience") ) changes["flags.troubleshooters.experience"] = null;
  if ( Object.keys(changes).length ) await actor.update(changes);
}

/**
 * Asks for pips, rolls d% and posts the chat card. Pips from the roller's Conditions and from Bad Karma
 * on their last attack are filled in and can be changed (p. 95, p. 100–101).
 * @param {Actor} actor
 * @param {object} check
 * @param {string} check.label
 * @param {number} check.skill
 * @param {string} [check.skillId]         Skill ID, if the check is a Skill.
 * @param {string} [check.kind]            One of CHECK_KINDS; a defence if defenceOf is given.
 * @param {object|null} [check.attack]     Target of an attack (dice/attack.mjs).
 * @param {string} [check.defenceOf]       ID of the attack message this check defends against.
 * @param {Weapon|null} [check.weapon]     Weapon of an attack. A Cast Character picks a gear kit in the dialog.
 * @returns {Promise<ChatMessage|null>}  null if the dialog was dismissed.
 */
export async function rollTaskCheck(actor, { label, skill, skillId, kind = CHECK_KINDS.OTHER, attack = null, defenceOf, weapon = null }) {
  if ( defenceOf ) kind = CHECK_KINDS.DEFENCE;
  const penalties = actorPenalties(actor, kind, skillId);
  const weapons = weaponChoices(actor, kind, skillId);
  // A Director Character's attack doesn't say whether it is ranged, so the dialog leaves that to the Director.
  const ranged = (kind === CHECK_KINDS.ATTACK) && (skillId !== "melee");
  const combatant = ranged ? game.combat?.getCombatantsByActor(actor)[0] : undefined;
  const ownSkill = weapons.filter(choice => choice.ownSkill);
  const content = await renderTemplate(DIALOG_TEMPLATE, {
    purpose: checkPurpose(kind, attack, game.messages.get(defenceOf)?.speaker.alias),
    difficulties: DIFFICULTIES, pipInputs: PIP_INPUTS, pipChoices: PIP_CHOICES, penalties,
    outCold: actor.statuses.has("outCold") && actor.name,
    terrifiedAttack: (kind === CHECK_KINDS.ATTACK) && actor.statuses.has("terrified"),
    proneTarget: ranged && attack && fromUuidSync(attack.target)?.actor?.statuses.has("prone") && attack.name,
    ranged, cannotAim: combatant?.initiative === 0,
    extraDiceChoices: attack && EXTRA_DICE_CHOICES,
    penaltyPips: penalties.reduce((sum, { pips }) => sum + pips, 0),
    // Only a weapon made for this Combat Skill is certain enough to pick in advance.
    weapons, weaponSelected: ownSkill.length === 1 ? ownSkill[0].value : ""
  });
  const data = await foundry.applications.api.DialogV2.input({
    window: { title: game.i18n.format(`TROUBLESHOOTERS.Check.Title.${kind}`, { label }) },
    content,
    ok: { label: "TROUBLESHOOTERS.Check.Roll", icon: "fa-solid fa-dice-d10" },
    render: (_event, dialog) => {
      const preview = dialog.element.querySelector(".tt-preview");
      const refresh = () => {
        const pips = totalPips(Object.fromEntries(new FormData(preview.form)));
        preview.textContent = game.i18n.format("TROUBLESHOOTERS.Check.Preview", { skill, pips: signed(pips) });
      };
      preview.form.addEventListener("input", refresh);
      refresh();
    }
  });
  if ( !data ) return null;
  // Another client can resolve the attack while this defence dialog is open.
  if ( defenceOf && (!game.messages.get(defenceOf)?.isContentVisible
    || game.messages.find(message => message.getFlag("troubleshooters", "defenceOf") === defenceOf)) ) {
    ui.notifications.warn("TROUBLESHOOTERS.Attack.DefenceClosed", { localize: true });
    return null;
  }
  const kit = data.weapon && actor.items.get(data.weapon);
  if ( kit ) weapon = { name: kit.name, damage: kit.system.damage, tags: kit.system.tags, tagIds: [...kit.system.weaponTags] };
  if ( kit && attack ) attack = { ...attack, damage: kit.system.damage };
  if ( attack ) attack = { ...attack, extraDice: (Number(data.extraDice) || 0) + (data.aimed ? AIMED_SHOT.dice : 0) };
  const pips = totalPips(data);
  const roll = await new Roll("1d100").evaluate();
  /** @type {StoredCheck} */
  const check = { label, skill, pips, roll: roll.total, flipped: null, storyPoints: actor.type === "cast", attack,
    kind, conditionPips: Math.trunc(data.conditions) || 0 };
  if ( (kind === CHECK_KINDS.ATTACK) && actor.statuses.has("mortalPeril") ) check.freeFlip = true;
  if ( weapon ) check.weapon = weapon;
  if ( data.aimed ) {
    check.aimed = true;
    if ( combatant?.initiative ) {
      check.aimedInitiative = initiativeAfterAimedShot(combatant.initiative);
      await combatant.update({ initiative: check.aimedInitiative });
    }
  }
  await applyKarma(actor, check);
  if ( skillId && (actor.type === "cast") ) await tickSkill(actor, skillId);
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    rolls: [roll],
    sound: CONFIG.sounds.dice,
    content: await renderCard(check),
    flags: { troubleshooters: { check, defenceOf } }
  }, { messageMode: game.settings.get("core", "messageMode") });
}

/**
 * Pays for a reroll and applies the Karma of a new roll: the Story Point (p. 83), the penalty on the next check
 * after Bad Karma on an attack, and Prone after Bad Karma on a defence (p. 95). A reroll takes back the last two
 * if the replaced roll caused them, but not its Story Point.
 * @param {Actor} actor
 * @param {StoredCheck} check  Gets karmaPoints and knockedProne.
 * @param {number} [cost=0]    Story Points for a reroll, which the actor can pay.
 */
async function applyKarma(actor, check, cost = 0) {
  const { karma } = evaluateTaskCheck(check);
  const bad = karma === KARMA.BAD;
  check.karmaPoints = null;
  if ( check.storyPoints && (karma || cost) ) {
    const left = actor.system.storyPoints - cost;
    const points = karma ? changeStoryPoints(left, KARMA_GAIN) : left;
    if ( karma ) check.karmaPoints = points - left;
    if ( points !== actor.system.storyPoints ) await actor.update({ "system.storyPoints": points });
  }
  const attack = check.kind === CHECK_KINDS.ATTACK;
  // Any new check uses the penalty up. Rerolling something else than an attack leaves a later attack's penalty alone.
  if ( (attack || !check.rerolled) && (!!actor.getFlag("troubleshooters", "badKarma") !== (attack && bad)) ) {
    await actor.setFlag("troubleshooters", "badKarma", attack && bad);
  }
  if ( check.kind !== CHECK_KINDS.DEFENCE ) return;
  if ( bad ) {
    // Foundry returns true if the character was Prone already.
    const added = (await actor.toggleStatusEffect("prone", { active: true })) !== true;
    check.knockedProne = added || !!check.knockedProne;
  } else if ( check.knockedProne ) {
    await actor.toggleStatusEffect("prone", { active: false });
    check.knockedProne = false;
  }
}

/**
 * Slotted gear kits (p. 109) with Damage dice a Cast Character can attack with, as choices for the roll dialog.
 * A kit for the other Combat Skill is left out.
 * @param {Actor} actor
 * @param {string} kind  One of CHECK_KINDS.
 * @param {string} skillId
 * @returns {{value: string, label: string, ownSkill: boolean}[]}  ownSkill leaves out kits for either Combat Skill.
 */
function weaponChoices(actor, kind, skillId) {
  if ( (kind !== CHECK_KINDS.ATTACK) || (actor.type !== "cast") ) return [];
  return actor.itemTypes.gearKit.filter(({ system }) => system.slotted && system.damage
    && [skillId, ""].includes(system.weaponSkill)).map(kit => ({
    value: kit.id, label: game.i18n.format("TROUBLESHOOTERS.Check.Weapon.Option", { name: kit.name, dice: kit.system.damage }),
    ownSkill: kit.system.weaponSkill === skillId
  }));
}

/**
 * What the roll dialog says the check is for, so the pips filled in for it can be checked.
 * @param {string} kind            One of CHECK_KINDS.
 * @param {object|null} attack     Target of an attack.
 * @param {string} [attackerName]  Speaker of the attack a defence answers.
 * @returns {string}
 */
function checkPurpose(kind, attack, attackerName) {
  let id = "other";
  if ( kind === CHECK_KINDS.ATTACK ) id = attack ? "attackOn" : "attack";
  else if ( kind === CHECK_KINDS.DEFENCE ) id = attackerName ? "defenceAgainst" : "defence";
  return game.i18n.format(`TROUBLESHOOTERS.Check.Purpose.${id}`, { name: attack?.name ?? attackerName });
}

/**
 * Wires the buttons of a task check card. Only the message's owner may flip, reroll or fail on purpose.
 * @param {ChatMessage} message
 * @param {HTMLElement} html
 */
export function onRenderChatMessage(message, html) {
  if ( !message.isContentVisible || !message.getFlag("troubleshooters", "check") ) return;
  // Complications are typed in by name, so Unlucky is recognised by its name in the current language.
  const unlucky = game.i18n.localize("TROUBLESHOOTERS.Check.Unlucky").toLowerCase();
  if ( !game.user.isGM || !ChatMessage.getSpeakerActor(message.speaker)?.itemTypes.complication
    .some(({ name }) => name.trim().toLowerCase() === unlucky) ) html.querySelector(".tt-flip-director")?.remove();
  if ( isInitiativeClosed(message) || !message.isOwner ) html.querySelectorAll(".tt-flip").forEach(el => el.remove());
  const flips = countedFlips(message);
  const free = html.querySelector(".tt-flip [data-flip='free']");
  if ( flips && free ) free.textContent = game.i18n.format("TROUBLESHOOTERS.Check.FlipsLeft", { flips: flips.value });
  if ( !message.isOwner ) html.querySelectorAll("[data-action='bindTaskCheck']").forEach(el => el.remove());
  for ( const button of html.querySelectorAll("[data-action='flipTaskCheck']") ) {
    onCardAction(button, message, () => flip(message, FLIP_COSTS[button.dataset.flip]));
  }
  for ( const button of html.querySelectorAll("[data-action='rerollTaskCheck']") ) {
    onCardAction(button, message, () => reroll(message, button.dataset.reroll));
  }
  for ( const button of html.querySelectorAll("[data-action='applyAbility']") ) {
    onCardAction(button, message, () => applyAbility(message, button.dataset.use, button.dataset.ability, ABILITY_USES[button.dataset.use].cost));
  }
  for ( const button of html.querySelectorAll("[data-action='bindTaskCheck']") ) {
    onCardAction(button, message, () => bind(message, button.dataset.reason));
  }
}

/**
 * Initiative an initiative check gives with a roll, including Long Reach.
 * @param {StoredCheck} check
 * @param {number} [roll]
 * @returns {number}
 */
export function initiativeOf(check, roll = check.flipped ?? check.roll) {
  return initiativeWithReach(initiativeFromCheck({ ...check, roll }), check.initiative.longReach);
}

/**
 * The combatant an initiative card can still change: until the next turn starts, Initiative is rolled again or
 * someone changes the number in the tracker (RQ-021).
 * @param {ChatMessage} message
 * @returns {Combatant|null}
 */
function flippableCombatant(message) {
  const check = message.getFlag("troubleshooters", "check");
  const { combat: combatId, combatant: id, round, turn } = check.initiative;
  const combat = game.combats.get(combatId);
  const combatant = combat?.combatants.get(id);
  const latest = game.messages.contents.findLast(m => m.getFlag("troubleshooters", "check")?.initiative?.combatant === id);
  const open = (latest === message) && (combat?.round === round) && ((combat.combatant?.id ?? null) === turn);
  return open && (combatant?.initiative === initiativeOf(check)) ? combatant : null;
}

/**
 * @param {ChatMessage} message
 * @returns {boolean}  Whether this is an initiative card that can't change Initiative any more.
 */
export function isInitiativeClosed(message) {
  return !!message.getFlag("troubleshooters", "check").initiative && !flippableCombatant(message);
}

/**
 * The speaker's character, if the user can pay a cost from its Story Points. Otherwise warns and returns null.
 * @param {ChatMessage} message
 * @param {number} cost
 * @returns {Actor|null}
 */
function payingActor(message, cost) {
  const actor = ChatMessage.getSpeakerActor(message.speaker);
  if ( !actor?.isOwner || !message.getFlag("troubleshooters", "check").storyPoints ) {
    ui.notifications.warn("TROUBLESHOOTERS.Check.NoActor", { localize: true });
    return null;
  }
  if ( changeStoryPoints(actor.system.storyPoints, -cost) !== null ) return actor;
  ui.notifications.warn(game.i18n.format("TROUBLESHOOTERS.Check.NotEnoughStoryPoints",
    { name: actor.name, cost, points: actor.system.storyPoints }));
  return null;
}

/**
 * The Flips a Director Character has for a fight (p. 206), if flipping this card uses one up. Attacks in Mortal
 * Peril are flipped at will (p. 95).
 * @param {ChatMessage} message
 * @returns {{value: number, max: number}|null}
 */
function countedFlips(message) {
  const actor = ChatMessage.getSpeakerActor(message.speaker);
  if ( (actor?.type !== "directorCharacter") || !actor.system.flips.max ) return null;
  const atWill = (message.getFlag("troubleshooters", "check").kind === CHECK_KINDS.ATTACK) && actor.statuses.has("mortalPeril");
  return atWill ? null : actor.system.flips;
}

/**
 * Re-renders the cards that show how many Flips a Director Character has left.
 * @param {Actor} actor
 * @param {object} changed
 */
export function onUpdateActor(actor, changed) {
  if ( !game.user.isGM || !changed.system?.flips ) return;
  for ( const message of game.messages.values() ) {
    const check = message.getFlag("troubleshooters", "check");
    if ( check && canFlip(check) && (ChatMessage.getSpeakerActor(message.speaker) === actor) ) ui.chat.updateMessage(message);
  }
}

/**
 * Flips the check once and re-renders the card (ruling D-005). The cost is taken from the
 * speaker's character, and the Flip is refused if they can't pay. A Director Character uses up one of its Flips, and
 * the Director can go on at 0. An initiative check also changes the tracker.
 * @param {ChatMessage} message
 * @param {number} cost  One of FLIP_COSTS.
 */
async function flip(message, cost) {
  const check = message.getFlag("troubleshooters", "check");
  // Cards from earlier versions can have buttons without a known cost.
  if ( (cost === undefined) || !canFlip(check, game.user.isGM && !cost) ) return;
  const combatant = check.initiative && flippableCombatant(message);
  if ( check.initiative && !combatant ) return ui.notifications.warn("TROUBLESHOOTERS.Initiative.FlipClosed", { localize: true });
  if ( cost ) {
    const actor = payingActor(message, cost);
    if ( !actor ) return;
    await actor.update({ "system.storyPoints": actor.system.storyPoints - cost });
  }
  const flips = countedFlips(message);
  if ( flips?.value ) await ChatMessage.getSpeakerActor(message.speaker).update({ "system.flips.value": flips.value - 1 });
  const flipped = { ...check, flipped: flipRoll(check.roll) };
  if ( combatant ) await combatant.update({ initiative: initiativeOf(flipped) });
  await message.update({ content: await renderCard(flipped), "flags.troubleshooters.check": flipped });
}

/**
 * Changes a check with an Ability. Turning a failure into a success keeps the number and the Karma as rolled.
 * @param {ChatMessage} message
 * @param {string} id        One of ABILITY_USES.
 * @param {string} ability   The Ability's name.
 * @param {number} [cost=0]  Story Points the speaker's character pays; none if someone else does.
 * @returns {Promise<ChatMessage|void>}  The message if the check changed.
 */
export async function applyAbility(message, id, ability, cost = 0) {
  const check = message.getFlag("troubleshooters", "check");
  if ( !canUseAbility(check, id) ) return;
  const { action, reroll: kind } = ABILITY_USES[id];
  if ( action === "flip" ) return flip(message, cost);
  if ( action === "reroll" ) return reroll(message, kind, cost, ability);
  const actor = payingActor(message, cost);
  if ( !actor ) return;
  await actor.update({ "system.storyPoints": actor.system.storyPoints - cost });
  const succeeded = { ...check, succeeded: ability };
  return message.update({ content: await renderCard(succeeded), "flags.troubleshooters.check": succeeded });
}

/**
 * Rolls the check again, once, and keeps the new roll, which can be flipped. The pips stay the same, except that
 * Focused rolls Willpower at +2 pips instead, plus the pips from Conditions and Karma (p. 66, D-011).
 * @param {ChatMessage} message
 * @param {string} id         One of REROLL_COSTS.
 * @param {number} [cost]     Story Points, if an Ability sets them.
 * @param {string} [ability]  The Ability's name, for the card.
 * @returns {Promise<ChatMessage|void>}  The message if the check was rolled again.
 */
async function reroll(message, id, cost = REROLL_COSTS[id], ability) {
  if ( !(id in REROLL_COSTS) || !canReroll(message.getFlag("troubleshooters", "check"), id) ) return;
  const actor = payingActor(message, cost);
  if ( !actor ) return;
  const roll = await new Roll("1d100").evaluate();
  // The module Dice So Nice only throws dice for new messages by itself. Its dice stop in a hidden browser tab, and a
  // friend's Ability waits no more than 10 seconds for this.
  await Promise.race([game.dice3d?.animateRoll?.(roll, message), new Promise(resolve => setTimeout(resolve, 5000))]);
  // Someone else can have changed the card while the dice were rolling.
  const check = message.getFlag("troubleshooters", "check");
  if ( !canReroll(check, id) ) return;
  const rerolled = { ...check, roll: roll.total, flipped: null, rerolled: finalOutcome(check).roll, rerolledWith: ability };
  if ( id === "focused" ) {
    rerolled.label = game.i18n.localize("TROUBLESHOOTERS.Skill.willpower");
    rerolled.skill = actor.system.skills.willpower.value;
    rerolled.pips = FOCUSED_PIPS + (check.conditionPips ?? 0);
  }
  await applyKarma(actor, rerolled, cost);
  if ( id === "focused" ) await tickSkill(actor, "willpower");
  return message.update({ content: await renderCard(rerolled), rolls: [roll], "flags.troubleshooters.check": rerolled });
}

/**
 * Turns a successful check into a failure, once, and gives the speaker's character Story Points for it
 * (p. 75, p. 105).
 * The player presses it after the Director has agreed. A Good Karma Story Point stays, but its effect is
 * cancelled (RQ-010).
 * @param {ChatMessage} message
 * @param {string} reason  One of BIND_GAINS.
 */
async function bind(message, reason) {
  const check = message.getFlag("troubleshooters", "check");
  if ( !(reason in BIND_GAINS) || !finalOutcome(check).success ) return;
  const actor = ChatMessage.getSpeakerActor(message.speaker);
  if ( !actor?.isOwner || !check.storyPoints ) return ui.notifications.warn("TROUBLESHOOTERS.Check.NoActor", { localize: true });
  const points = changeStoryPoints(actor.system.storyPoints, BIND_GAINS[reason]);
  const bound = { ...check, bind: true, bindReason: reason, bindPoints: points - actor.system.storyPoints };
  await actor.update({ "system.storyPoints": points });
  await message.update({ content: await renderCard(bound), "flags.troubleshooters.check": bound });
}

/**
 * @param {StoredCheck} check
 * @returns {Promise<string>}
 */
export async function renderCard(check) {
  const { roll, success } = finalOutcome(check);
  const { karma } = evaluateTaskCheck(check);
  const flipsTo = flipRoll(check.roll);
  const flipSuccess = evaluateTaskCheck({ ...check, roll: flipsTo }).success;
  const flipResult = flipSuccess ? (success ? "HigherSuccess" : "Success") : "Failure";
  const initiativeText = roll => game.i18n.format("TROUBLESHOOTERS.Initiative.Heading", { initiative: initiativeOf(check, roll) });
  // With smart buttons, a card only offers the Abilities used on it. Without, it offers every option.
  const showAll = check.storyPoints && !game.settings.get("troubleshooters", "smartButtons");
  const abilityButtons = (check.abilities ?? []).flatMap(({ name, notes, uses }) => uses.filter(id => canUseAbility(check, id)).map(id => {
    const { action, cost } = ABILITY_USES[id];
    return { id, action, name, notes, cost };
  }));
  return renderTemplate(CARD_TEMPLATE, {
    ...check,
    initiativeText: check.initiative && initiativeText(),
    hasAimedInitiative: Number.isInteger(check.aimedInitiative),
    empty: !check.aimed && emptiesWeapon(check.weapon?.tags ?? "", game.i18n.localize("TROUBLESHOOTERS.WeaponTag.reload"), roll)
      && `TROUBLESHOOTERS.Check.Weapon.${karma === KARMA.BAD ? "Jammed" : "Empty"}`,
    weaponTags: weaponTagText(check.weapon?.tagIds, check.weapon?.tags),
    pipsLabel: signed(check.pips),
    success,
    karma,
    karmaCancelled: check.bind && (karma !== karmaEffect(check)),
    // Story Points actually gained, which is less near the cap; cards rolled before this was kept show the usual gain.
    karmaPoints: check.karmaPoints ?? KARMA_GAIN,
    flipsTo,
    flipResult: check.initiative ? initiativeText(flipsTo) : game.i18n.localize(`TROUBLESHOOTERS.Check.${flipResult}`),
    canFlip: canFlip(check),
    // The Director's Flip against a Cast Character who is Unlucky; the card removes it for players.
    directorCanFlip: check.storyPoints && !canFlip(check) && canFlip(check, true),
    flips: !check.storyPoints || check.freeFlip ? ["free"] : showAll ? Object.keys(FLIP_COSTS) : ["points"],
    abilityFlips: abilityButtons.filter(({ action }) => action === "flip"),
    abilityRerolls: abilityButtons.filter(({ action }) => action === "reroll"),
    abilitySuccesses: abilityButtons.filter(({ action }) => action === "success"),
    rerolls: showAll ? Object.keys(REROLL_COSTS).filter(id => canReroll(check, id)) : [],
    bindReasons: (check.storyPoints && success && !check.initiative) ? Object.keys(BIND_GAINS) : []
  });
}
