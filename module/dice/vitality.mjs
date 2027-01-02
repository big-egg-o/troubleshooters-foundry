/**
 * Applies Damage cards to an attack's target, or to the targeted (or selected) tokens (p. 94–95), and Recovery
 * cards to whoever rolled (p. 92).
 * Soak is rolled from each target's Protection dice. The numbers come from rules/vitality.mjs. Out Cold and the
 * Conditions taken instead of Vitality loss are set on the character.
 * @module dice/vitality
 */

import { element, onCardAction, paragraphs } from "../chat.mjs";
import { protectionDice, rollPool } from "./dice-pools.mjs";
import { chooseDamage, currentDamageRow, damageRow } from "./damage-dialog.mjs";
import { isApplied } from "./pool-links.mjs";
import { DAMAGE_CHOICES, vitalityAfterRecovery } from "../rules/vitality.mjs";

/**
 * Adds an Apply button to Damage and Recovery cards, disabled once it has been used or the damage was rolled
 * again. Damage from a hit with Good Karma also gets a button to roll it again once (p. 95), unless the attack
 * has since been failed on purpose for a bind (RQ-010).
 * @param {ChatMessage} message
 * @param {HTMLElement} html
 */
export function onRenderPoolMessage(message, html) {
  const pool = message.getFlag("troubleshooters", "pool");
  if ( !message.isContentVisible || !pool || !["damage", "recovery"].includes(pool.kind) ) return;
  const content = html.querySelector(".message-content");
  if ( !content ) return;
  content.classList.add("tt-pool");
  const hint = (key, data) => content.append(element("p", game.i18n.format(key, data), "hint"));
  if ( pool.tags ) hint("TROUBLESHOOTERS.Check.Weapon.Tags", { tags: pool.tags });
  if ( pool.bonus ) hint("TROUBLESHOOTERS.WeaponTag.AddedDice", { dice: pool.bonus });
  const applied = isApplied(message);
  const attack = game.messages.get(pool.target?.attackId)?.getFlag("troubleshooters", "check");
  if ( pool.target?.reroll && !attack?.bind && !applied && !pool.rerolled && message.isOwner ) {
    const reroll = element("button", game.i18n.localize("TROUBLESHOOTERS.Vitality.Reroll"));
    onCardAction(reroll, message, async () => {
      if ( !isOpen(message) ) return;
      await message.setFlag("troubleshooters", "pool.rerolled", true);
      await rollPool(ChatMessage.getSpeakerActor(message.speaker), "damage", pool.dice, { ...pool.target, reroll: false },
        { tags: pool.tags, tagIds: pool.tagIds, bonus: pool.bonus });
    });
    content.append(reroll);
  }
  // Damage without a target goes to the targeted tokens. Any other card is only for those who can change its character.
  const isRecovery = pool.kind === "recovery";
  if ( (pool.target || isRecovery) && !recipient(message, pool)?.isOwner ) return;
  let label = game.i18n.localize("TROUBLESHOOTERS.Vitality.ApplyDamage");
  if ( applied ) label = game.i18n.localize("TROUBLESHOOTERS.Vitality.Applied");
  else if ( pool.rerolled ) label = game.i18n.localize("TROUBLESHOOTERS.Vitality.Rerolled");
  else if ( pool.target || isRecovery ) {
    label = game.i18n.format(`TROUBLESHOOTERS.Vitality.ApplyTo.${pool.kind}`, { name: pool.target?.name ?? message.speaker.alias });
  }
  const button = element("button", label);
  button.disabled = applied || !!pool.rerolled;
  onCardAction(button, message, async () => {
    if ( !isOpen(message) ) return;
    const lines = await (isRecovery ? applyRecovery(recipient(message, pool), pool.points) : applyDamage(message, pool));
    if ( !lines?.length ) return;
    const summary = { content: paragraphs(...lines) };
    if ( message.isOwner ) await message.setFlag("troubleshooters", "pool.applied", true);
    else if ( pool.target ) summary.flags = { troubleshooters: { appliedPool: message.id } };
    await ChatMessage.create(summary);
  });
  content.append(button);
}

/**
 * The character a card is for: an attack's target, or whoever rolled.
 * @param {ChatMessage} message
 * @param {{target?: {uuid: string}}} pool
 * @returns {Actor|undefined}
 */
function recipient(message, { target }) {
  return target ? fromUuidSync(target.uuid)?.actor : ChatMessage.getSpeakerActor(message.speaker);
}

/**
 * Actors to apply damage to: the attack's target if the card has one, otherwise the targeted tokens,
 * or the selected ones if nothing is targeted. Warns about actors the user can't change.
 * @param {{uuid: string}} [target]
 * @returns {Actor[]}
 */
function targetActors(target) {
  const tokens = target ? [fromUuidSync(target.uuid)]
    : game.user.targets.size ? [...game.user.targets] : canvas.tokens?.controlled ?? [];
  const actors = [...new Set(tokens.map(token => token?.actor).filter(Boolean))];
  if ( !actors.length ) ui.notifications.warn("TROUBLESHOOTERS.Vitality.NoTargets", { localize: true });
  for ( const actor of actors.filter(a => !a.isOwner) ) {
    ui.notifications.warn(game.i18n.format("TROUBLESHOOTERS.Vitality.NotOwner", { name: actor.name }));
  }
  return actors.filter(a => a.isOwner);
}

/** Recheck the card, including clicks from a pop-out or an older dialog. */
function isOpen(message) {
  return game.messages.has(message.id) && !message.getFlag("troubleshooters", "pool").rerolled && !isApplied(message);
}

/** The message of a Soak roll, if there is Protection. Reopening a cancelled dialog reuses the visible one for this hit and actor. */
async function soakFor(message, actor) {
  const dice = protectionDice(actor);
  if ( !dice ) return null;
  const previous = game.messages.contents.findLast(m => {
    const pool = m.flags.troubleshooters?.pool;
    return (pool?.kind === "soak") && (pool.soakFor?.roll === message.id) && (pool.soakFor.actor === actor.uuid)
      && (pool.dice === dice) && m.isContentVisible && m.author && actor.testUserPermission(m.author, "OWNER");
  });
  return previous ?? rollPool(actor, "soak", dice, undefined, { soakFor: { roll: message.id, actor: actor.uuid } });
}

/** Prepare all decisions, then validate the whole group before applying the first hit. */
async function applyDamage(message, { points, target, tagIds }) {
  const rows = [];
  const soaks = [];
  for ( const actor of targetActors(target) ) {
    const soak = points ? await soakFor(message, actor) : null;
    if ( soak ) soaks.push(soak);
    rows.push(damageRow(actor, points, soak?.getFlag("troubleshooters", "pool").points ?? 0, tagIds));
  }
  // Don't give the results away while the module Dice So Nice is still rolling them.
  await Promise.all(soaks.map(({ id }) => game.dice3d?.waitFor3DAnimationByMessageID(id)));
  if ( !rows.length || !await chooseDamage(rows) ) return;
  if ( !isOpen(message) || !rows.every(currentDamageRow)
    || (target && (fromUuidSync(target.uuid)?.actor !== rows[0].actor)) ) {
    ui.notifications.warn("TROUBLESHOOTERS.Vitality.Changed", { localize: true });
    return;
  }
  const lines = [];
  for ( const { actor, soak, loss, choice, before, max, value, drops, dies } of rows ) {
    const { name } = actor;
    if ( choice !== DAMAGE_CHOICES.LOSS ) {
      await actor.toggleStatusEffect(choice, { active: true });
      const condition = game.i18n.localize(`TROUBLESHOOTERS.Condition.${choice}`);
      lines.push(game.i18n.format("TROUBLESHOOTERS.Vitality.TookCondition", { name, damage: points, soak, loss, condition }));
      continue;
    }
    if ( value !== before ) await actor.update({ "system.vitality.value": value });
    lines.push(game.i18n.format("TROUBLESHOOTERS.Vitality.Lost", {
      name, damage: points, soak, loss: before - value, value, max
    }));
    if ( !drops ) continue;
    // Running out of Vitality in Mortal Peril is death instead of Out Cold (p. 101).
    await actor.toggleStatusEffect(dies ? CONFIG.specialStatusEffects.DEFEATED : "outCold", { active: true });
    lines.push(game.i18n.format(`TROUBLESHOOTERS.Vitality.${dies ? "Dies" : "OutCold"}`, { name }));
  }
  return lines;
}

/**
 * Adds Recovery points to a character, up to Max Vitality.
 * @param {Actor} [actor]
 * @param {number} points
 */
async function applyRecovery(actor, points) {
  if ( !actor?.isOwner ) return;
  const { name, system: { vitality: { value: before, max } } } = actor;
  if ( actor.statuses.has("outCold") ) {
    ui.notifications.warn(game.i18n.format("TROUBLESHOOTERS.Vitality.CannotRecover", { name }));
    return;
  }
  const value = vitalityAfterRecovery(before, points, max);
  await actor.update({ "system.vitality.value": value });
  return [game.i18n.format("TROUBLESHOOTERS.Vitality.Recovered", { name, points: value - before, value, max })];
}
