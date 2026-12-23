/**
 * Attacks against one targeted token (p. 92–94): Defend buttons on the attack card, the outcome on the
 * defence card, and a Roll damage button that carries the target to the damage card.
 * Outcomes are worked out when a card is shown, so they follow later Flips on either card.
 * Karma in combat (p. 95) adds buttons: Knock out and a damage reroll for an attack, Recovery for a defence.
 * A check failed on purpose for a bind loses these (RQ-010).
 * Once the damage is rolled, the knock-out used or the Recovery rolled, the outcome is settled: neither side
 * can flip or fail on purpose any more (D-017).
 * @module dice/attack
 */

import { weaponTagText } from "../apps/options.mjs";
import { onCardAction, paragraphs } from "../chat.mjs";
import { appliedRoll } from "./pool-links.mjs";
import { rollPool } from "./dice-pools.mjs";
import { rollTaskCheck } from "./task-check.mjs";
import { POOL_MAX_DICE } from "../rules/dice-pools.mjs";
import { DEFENCE_SKILL_IDS } from "../rules/lists.mjs";
import { ATTACK, KARMA, finalOutcome, karmaEffect, resolveAttack } from "../rules/task-check.mjs";
import { damageWithTags } from "../rules/weapon-tags.mjs";

const FLAGS = "troubleshooters";

/**
 * Attack data for a check rolled while exactly one token is targeted, or null.
 * @param {number|null} damage  Damage dice of a Director Character's attack; null asks when rolling.
 * @returns {{target: string, name: string, damage: number|null, defences: string[]}|null}
 */
export function attackOnTarget(damage) {
  if ( game.user.targets.size !== 1 ) return null;
  const [token] = game.user.targets;
  const actor = token.actor;
  let defences = [];
  if ( actor?.type === "cast" ) defences = [...DEFENCE_SKILL_IDS];
  else if ( Number.isInteger(actor?.system.defence) ) defences = ["defence"];
  return { target: token.document.uuid, name: token.name, damage, defences };
}

/**
 * Adds the attack and defence parts to task check cards, and the defence results to "no defence" cards.
 * @param {ChatMessage} message
 * @param {HTMLElement} html
 */
export function onRenderAttackMessage(message, html) {
  const check = message.getFlag(FLAGS, "check");
  const attackId = message.getFlag(FLAGS, "defenceOf");
  const card = html.querySelector(".message-content");
  if ( !message.isContentVisible || !card || (!check?.attack && !attackId) ) return;
  // An attack settles its own opposed check, so the general Compare button would only add noise.
  html.querySelector("[data-action='compareTaskCheck']")?.remove();
  const attackMessage = check?.attack ? message : game.messages.get(attackId);
  if ( !attackMessage?.isContentVisible ) return;
  card.classList.add("tt-combat");
  const state = attackState(attackMessage);
  if ( state.settled ) {
    html.querySelectorAll(".tt-flip, [data-action='bindTaskCheck']").forEach(b => b.remove());
  }
  if ( check?.attack ) {
    renderAttack(message, check, card, state);
    if ( state.settled ) {
      const note = element("p", game.i18n.localize("TROUBLESHOOTERS.Attack.Settled"));
      note.className = "hint";
      card.append(note);
    }
    return;
  }
  renderOutcome(attackMessage, check ?? null, card, state);
  if ( check && message.isOwner ) renderDefenceRecovery(message, attackMessage, check, card, state);
}

/**
 * Read the linked cards once per render. A reroll leaves two damage cards in the log.
 * @param {ChatMessage} attack
 * @returns {{defended: boolean, rolled: boolean, applied: boolean, settled: boolean}}
 */
function attackState(attack) {
  let defended = false;
  let rolled = false;
  let applied = false;
  let settled = !!attack.getFlag(FLAGS, "knockedOut");
  for ( const message of game.messages.values() ) {
    const flags = message.flags[FLAGS];
    if ( !flags ) continue;
    if ( flags.defenceOf === attack.id ) {
      defended = true;
      if ( flags.recoveryRolled ) settled = true;
    }
    if ( flags.appliedPool && appliedRoll(message, attack.id) ) applied = true;
    if ( flags.pool?.target?.attackId === attack.id ) {
      rolled = true;
      if ( flags.pool.applied ) applied = true;
    }
  }
  return { defended, rolled, applied, settled: settled || rolled };
}

/**
 * A defence with Good Karma gives a 1dP Recovery roll for the defender, once (p. 95), but not to a defender
 * who is Out Cold (D-010). After a hit it waits until the damage has been applied (p. 95).
 * @param {ChatMessage} message        The defence card.
 * @param {ChatMessage} attackMessage
 * @param {object} check               The defence check.
 * @param {HTMLElement} card
 * @param {ReturnType<typeof attackState>} state
 */
function renderDefenceRecovery(message, attackMessage, check, card, state) {
  if ( (karmaEffect(check) !== KARMA.GOOD) || message.getFlag(FLAGS, "recoveryRolled") ) return;
  const attackCheck = attackMessage.getFlag(FLAGS, "check");
  const hit = resolveAttack(finalOutcome(attackCheck), finalOutcome(check)) === ATTACK.HIT;
  if ( hit && !state.applied ) return;
  const { target, name } = attackCheck.attack;
  const outCold = () => !!fromUuidSync(target)?.actor?.statuses.has("outCold");
  if ( outCold() ) return;
  const button = element("button", game.i18n.localize("TROUBLESHOOTERS.Attack.KarmaRecovery"));
  onCardAction(button, message, async () => {
    if ( outCold() ) return ui.chat.updateMessage(message);
    await message.setFlag(FLAGS, "recoveryRolled", true);
    await rollPool(ChatMessage.getSpeakerActor(message.speaker), "recovery", 1, { uuid: target, name });
  });
  card.append(button);
}

/**
 * Re-renders the linked cards when a defence is posted, either side is flipped or failed on purpose, or the
 * attack's damage is rolled or applied, or one of these cards is deleted. Cards can grow, so a log at the bottom
 * is scrolled down again to keep the newest card's buttons in view.
 */
export async function onChangeChatMessage(message) {
  const source = appliedRoll(message);
  const attack = game.messages.get((source ?? message).getFlag(FLAGS, "pool")?.target?.attackId);
  const linked = new Set([source, attack, attack && defenceFor(attack), game.messages.get(message.getFlag(FLAGS, "defenceOf"))]);
  if ( message.getFlag(FLAGS, "check")?.attack ) {
    for ( const card of game.messages.filter(m => (m.getFlag(FLAGS, "defenceOf") === message.id)
      || (m.getFlag(FLAGS, "pool")?.target?.attackId === message.id)) ) linked.add(card);
  }
  linked.delete(undefined);
  if ( !linked.size ) return;
  await Promise.all(Array.from(linked, card => ui.chat.updateMessage(card)));
  if ( ui.chat.isAtBottom ) await ui.chat.scrollBottom();
}

/**
 * Re-renders the attacks waiting for a defence when their target becomes Intoxicated or stops being so, because
 * that decides whether the card offers Defence checks (p. 100).
 * @param {ActiveEffect} effect
 */
export function onChangeActiveEffect(effect) {
  if ( !effect.statuses.has("intoxicated") ) return;
  for ( const message of game.messages.values() ) {
    const attack = message.getFlag(FLAGS, "check")?.attack;
    if ( attack && (fromUuidSync(attack.target)?.actor === effect.parent) && !defenceFor(message) ) ui.chat.updateMessage(message);
  }
}

/**
 * @param {ChatMessage} attackMessage
 * @returns {ChatMessage|undefined}
 */
function defenceFor(attackMessage) {
  return game.messages.find(m => m.getFlag(FLAGS, "defenceOf") === attackMessage.id);
}

/**
 * @param {string} tag
 * @param {string} text
 * @returns {HTMLElement}
 */
function element(tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  if ( tag === "button" ) el.type = "button";
  return el;
}

/**
 * The target line, and either the Defend buttons or, for a target that can't defend, the outcome.
 * @param {ChatMessage} message
 * @param {object} check
 * @param {HTMLElement} card
 * @param {ReturnType<typeof attackState>} state
 */
function renderAttack(message, check, card, state) {
  const { attack } = check;
  card.querySelector(".tt-check-title")?.after(element("p", game.i18n.format("TROUBLESHOOTERS.Attack.On", { name: attack.name })));
  if ( !attack.defences.length ) return renderOutcome(message, null, card, state);
  const target = fromUuidSync(attack.target)?.actor;
  if ( !target?.isOwner || state.defended ) return;
  const group = element("fieldset", "");
  group.className = "tt-defence";
  group.append(element("legend", game.i18n.format("TROUBLESHOOTERS.Attack.DefenceFor", { name: attack.name })));
  // Intoxicated characters can't make Defence checks (p. 100).
  const intoxicated = target.statuses.has("intoxicated");
  if ( intoxicated ) group.append(element("p", game.i18n.format("TROUBLESHOOTERS.Attack.Intoxicated", { name: attack.name })));
  const defences = intoxicated ? [] : attack.defences;
  // Leave the choice to the table. The situation determines which skill applies.
  if ( defences.length > 1 ) {
    const hint = element("details", "");
    hint.append(element("summary", game.i18n.localize("TROUBLESHOOTERS.Attack.WhichDefence")),
      element("p", game.i18n.localize("TROUBLESHOOTERS.Attack.DefenceHint")));
    group.append(hint);
  }
  for ( const id of defences ) {
    const label = game.i18n.localize(id === "defence" ? "TROUBLESHOOTERS.Director.defence" : `TROUBLESHOOTERS.Skill.${id}`);
    const skill = id === "defence" ? target.system.defence : target.system.skills[id]?.value;
    if ( !Number.isInteger(skill) ) continue;
    const button = element("button", game.i18n.format("TROUBLESHOOTERS.Attack.Defend", { skill: label, value: skill }));
    onCardAction(button, message, () => rollTaskCheck(target, { label, skill, skillId: id, defenceOf: message.id }));
    group.append(button);
  }
  const none = element("button", game.i18n.localize("TROUBLESHOOTERS.Attack.NoDefence"));
  onCardAction(none, message, () => ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: target }),
    content: paragraphs(game.i18n.format("TROUBLESHOOTERS.Attack.NoDefenceMade", { name: attack.name })),
    flags: { [FLAGS]: { defenceOf: message.id } }
  }));
  group.append(none);
  card.append(group);
}

/**
 * The outcome of an attack and, on a hit, a Roll damage button for the attacker.
 * @param {ChatMessage} attackMessage
 * @param {object|null} defence  The defence check, or null if there was none.
 * @param {HTMLElement} card
 * @param {ReturnType<typeof attackState>} state
 */
function renderOutcome(attackMessage, defence, card, state) {
  const check = attackMessage.getFlag(FLAGS, "check");
  const { attack, weapon } = check;
  const defenceOutcome = defence && finalOutcome(defence);
  const outcome = resolveAttack(finalOutcome(check), defenceOutcome);
  const names = { attacker: attackMessage.speaker.alias, target: attack.name };
  const result = element("p", game.i18n.format(`TROUBLESHOOTERS.Attack.Outcome.${outcome}`, names));
  result.className = `tt-check-result ${outcome === ATTACK.HIT ? "success" : "failure"}`;
  card.append(result);
  if ( outcome !== ATTACK.HIT ) return;
  const goodKarma = karmaEffect(check) === KARMA.GOOD;
  if ( goodKarma ) renderKnockOut(attackMessage, card);
  if ( !attackMessage.isOwner || state.rolled ) return;
  // Attack options add dice to a weapon with known Damage dice (p. 93–94), and so do Cutting and Precise (p. 115).
  const base = attack.damage && Math.min(attack.damage + (attack.extraDice ?? 0), POOL_MAX_DICE);
  const dice = base && damageWithTags(base, weapon?.tagIds ?? [],
    { defenceFailed: !defenceOutcome?.success, goodKarma });
  const label = dice ? game.i18n.format("TROUBLESHOOTERS.Attack.RollKnownDamage", { dice })
    : game.i18n.localize("TROUBLESHOOTERS.Attack.RollDamage");
  const button = element("button", label);
  button.className = "tt-roll-damage";
  button.setAttribute("aria-label", game.i18n.format("TROUBLESHOOTERS.Attack.DamageAgainst", { label, name: attack.name }));
  onCardAction(button, attackMessage, () => rollPool(ChatMessage.getSpeakerActor(attackMessage.speaker), "damage",
    dice || undefined, { uuid: attack.target, name: attack.name, reroll: goodKarma, attackId: attackMessage.id },
    { tags: weaponTagText(weapon?.tagIds, weapon?.tags), bonus: dice ? dice - base : 0 }));
  card.append(button);
}

/**
 * A hit with Good Karma knocks out a Mook or Underling (p. 95, p. 206), once. Shown to whoever can change the
 * target and the attack.
 * @param {ChatMessage} attackMessage
 * @param {HTMLElement} card
 */
function renderKnockOut(attackMessage, card) {
  const { attack } = attackMessage.getFlag(FLAGS, "check");
  const target = fromUuidSync(attack.target)?.actor;
  if ( !target?.isOwner || !attackMessage.isOwner || attackMessage.getFlag(FLAGS, "knockedOut")
    || !["mook", "underling"].includes(target.system.kind) || target.statuses.has("outCold") ) return;
  const button = element("button", game.i18n.format("TROUBLESHOOTERS.Attack.KnockOut", { name: attack.name }));
  onCardAction(button, attackMessage, async () => {
    await target.toggleStatusEffect("outCold", { active: true });
    await attackMessage.setFlag(FLAGS, "knockedOut", true);
  });
  card.append(button);
}
