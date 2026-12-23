/**
 * Applies Damage and Recovery cards to an attack's target, or to the targeted (or selected) tokens (p. 94–95).
 * Soak is rolled from each target's Protection dice. The numbers come from rules/vitality.mjs; Wounded, Mortal Peril and Out Cold are set as Conditions.
 * @module dice/vitality
 */

import { onCardAction, paragraphs } from "../chat.mjs";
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
  const available = availabilityCheck(message, pool);
  if ( pool.tags ) {
    const tags = document.createElement("p");
    tags.className = "hint";
    tags.textContent = game.i18n.format("TROUBLESHOOTERS.Check.Weapon.Tags", { tags: pool.tags });
    content.append(tags);
  }
  if ( pool.bonus ) {
    const bonus = document.createElement("p");
    bonus.className = "hint";
    bonus.textContent = game.i18n.format("TROUBLESHOOTERS.WeaponTag.AddedDice", { dice: pool.bonus });
    content.append(bonus);
  }
  const applied = isApplied(message);
  const attack = game.messages.get(pool.target?.attackId)?.getFlag("troubleshooters", "check");
  if ( pool.target?.reroll && !attack?.bind && !applied && !pool.rerolled && message.isOwner ) {
    const reroll = document.createElement("button");
    reroll.type = "button";
    reroll.textContent = game.i18n.localize("TROUBLESHOOTERS.Vitality.Reroll");
    onCardAction(reroll, message, async () => {
      if ( !available() ) return;
      await message.setFlag("troubleshooters", "pool.rerolled", true);
      await rollPool(ChatMessage.getSpeakerActor(message.speaker), "damage", pool.dice, { ...pool.target, reroll: false },
        { tags: pool.tags, bonus: pool.bonus });
    });
    content.append(reroll);
  }
  // An attack's damage card is only for those who can change its target.
  if ( pool.target && !fromUuidSync(pool.target.uuid)?.actor?.isOwner ) return;
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = pool.target ? game.i18n.format(`TROUBLESHOOTERS.Vitality.ApplyTo.${pool.kind}`, { name: pool.target.name })
    : game.i18n.localize(`TROUBLESHOOTERS.Vitality.Apply.${pool.kind}`);
  if ( applied || pool.rerolled ) {
    button.disabled = true;
    button.textContent = game.i18n.localize(`TROUBLESHOOTERS.Vitality.${applied ? "Applied" : "Rerolled"}`);
  }
  onCardAction(button, message, async () => {
    if ( !available() ) return;
    const lines = await (pool.kind === "damage" ? applyDamage(message, pool, available) : applyRecovery(pool.points, pool.target));
    if ( !lines?.length ) return;
    const summary = { content: paragraphs(...lines) };
    if ( message.isOwner ) await message.setFlag("troubleshooters", "pool.applied", true);
    else if ( pool.target ) summary.flags = { troubleshooters: { appliedPool: message.id } };
    await ChatMessage.create(summary);
  });
  content.append(button);
}

/**
 * Actors to apply a card to: the attack's target if the card has one, otherwise the targeted tokens,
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

/** Recheck the live card, including clicks from a pop-out or an older dialog. */
function availabilityCheck(message, { kind, points, target }) {
  const uuid = target?.uuid;
  return () => {
    const current = game.messages.get(message.id);
    const pool = current?.getFlag("troubleshooters", "pool");
    return current?.isContentVisible && (pool?.kind === kind) && (pool.points === points)
      && (pool.target?.uuid === uuid) && !pool.rerolled && !isApplied(current);
  };
}

/** Reopening a cancelled dialog reuses the visible Soak roll for this hit and actor. */
async function soakFor(message, actor) {
  const dice = protectionDice(actor);
  if ( !dice ) return 0;
  const previous = game.messages.contents.findLast(m => {
    const pool = m.flags.troubleshooters?.pool;
    return (pool?.kind === "soak") && (pool.soakFor?.roll === message.id) && (pool.soakFor.actor === actor.uuid)
      && (pool.dice === dice) && m.isContentVisible && m.author && actor.testUserPermission(m.author, "OWNER");
  });
  const result = previous ?? await rollPool(actor, "soak", dice, undefined, { soakFor: { roll: message.id, actor: actor.uuid } });
  return result.getFlag("troubleshooters", "pool").points;
}

/** Prepare all decisions, then validate the whole group before applying the first hit. */
async function applyDamage(message, { points, target }, available) {
  const rows = [];
  for ( const actor of targetActors(target) ) {
    const soak = points ? await soakFor(message, actor) : 0;
    rows.push(damageRow(actor, points, soak));
  }
  if ( !rows.length || !await chooseDamage(rows) ) return;
  if ( !available() || !rows.every(currentDamageRow)
    || (target && (fromUuidSync(target.uuid)?.actor !== rows[0].actor)) ) {
    ui.notifications.warn("TROUBLESHOOTERS.Vitality.Changed", { localize: true });
    return;
  }
  const lines = [];
  for ( const { actor, soak, loss, choice, before, max, value, drops, dies } of rows ) {
    const { name } = actor;
    if ( choice !== DAMAGE_CHOICES.LOSS ) {
      await actor.toggleStatusEffect(choice, { active: true });
      lines.push(game.i18n.format(`TROUBLESHOOTERS.Vitality.Took.${choice}`, { name, damage: points, soak, loss }));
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
 * Adds Recovery points to each target, up to Max Vitality.
 * @param {number} points
 * @param {{uuid: string}} [target]  The defender, for Recovery from a defence with Good Karma.
 */
async function applyRecovery(points, target) {
  const lines = [];
  for ( const actor of targetActors(target) ) {
    const { name, system: { vitality: { value: before, max } } } = actor;
    if ( actor.statuses.has("outCold") ) {
      ui.notifications.warn(game.i18n.format("TROUBLESHOOTERS.Vitality.CannotRecover", { name }));
      continue;
    }
    const value = vitalityAfterRecovery(before, points, max);
    await actor.update({ "system.vitality.value": value });
    lines.push(game.i18n.format("TROUBLESHOOTERS.Vitality.Recovered", { name, points: value - before, value, max }));
  }
  return lines;
}
