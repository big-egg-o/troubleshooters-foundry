/**
 * Applies Damage and Recovery cards to an attack's target, or to the targeted (or selected) tokens (p. 94–95).
 * Soak is rolled from each target's Protection. The numbers come from rules/vitality.mjs; Wounded, Mortal Peril and Out Cold are set as Conditions.
 * @module dice/vitality
 */

import { rollPool } from "./dice-pools.mjs";
import { DAMAGE_CHOICES, damageChoices, vitalityAfterDamage, vitalityAfterRecovery, vitalityLoss } from "../rules/vitality.mjs";

const DIALOG_TEMPLATE = "systems/troubleshooters/templates/apply-damage-dialog.hbs";

/**
 * Adds an Apply button to Damage and Recovery cards, disabled once it has been used or the damage was rolled
 * again. Damage from a hit with Good Karma also gets a button to roll it again once (p. 95), unless the attack
 * has since been failed on purpose for a bind (RQ-010).
 * @param {ChatMessage} message
 * @param {HTMLElement} html
 */
export function onRenderPoolMessage(message, html) {
  const pool = message.getFlag("troubleshooters", "pool");
  if ( !pool || !["damage", "recovery"].includes(pool.kind) ) return;
  const content = html.querySelector(".message-content");
  if ( pool.tags ) {
    const tags = document.createElement("p");
    tags.className = "hint";
    tags.textContent = game.i18n.format("TROUBLESHOOTERS.Check.Weapon.Tags", { tags: pool.tags });
    content?.append(tags);
  }
  if ( pool.bonus ) {
    const bonus = document.createElement("p");
    bonus.className = "hint";
    bonus.textContent = game.i18n.format("TROUBLESHOOTERS.WeaponTag.AddedDice", { dice: pool.bonus });
    content?.append(bonus);
  }
  const attack = game.messages.get(pool.target?.attackId)?.getFlag("troubleshooters", "check");
  if ( pool.target?.reroll && !attack?.bind && !pool.applied && !pool.rerolled && message.isOwner ) {
    const reroll = document.createElement("button");
    reroll.type = "button";
    reroll.textContent = game.i18n.localize("TROUBLESHOOTERS.Vitality.Reroll");
    reroll.addEventListener("click", async () => {
      await message.setFlag("troubleshooters", "pool.rerolled", true);
      await rollPool(ChatMessage.getSpeakerActor(message.speaker), "damage", pool.dice, { ...pool.target, reroll: false },
        { tags: pool.tags, bonus: pool.bonus });
    });
    content?.append(reroll);
  }
  // An attack's damage card is only for those who can change its target.
  if ( pool.target && !fromUuidSync(pool.target.uuid)?.actor?.isOwner ) return;
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = pool.target ? game.i18n.format(`TROUBLESHOOTERS.Vitality.ApplyTo.${pool.kind}`, { name: pool.target.name })
    : game.i18n.localize(`TROUBLESHOOTERS.Vitality.Apply.${pool.kind}`);
  if ( pool.applied || pool.rerolled ) {
    button.disabled = true;
    button.textContent = game.i18n.localize(`TROUBLESHOOTERS.Vitality.${pool.applied ? "Applied" : "Rerolled"}`);
  }
  button.addEventListener("click", async () => {
    const result = await (pool.kind === "damage" ? applyDamage(pool.points, pool.target) : applyRecovery(pool.points, pool.target));
    if ( result && message.isOwner ) await message.setFlag("troubleshooters", "pool.applied", true);
  });
  content?.append(button);
}

/**
 * Actors to apply a card to: the attack's target if the card has one, otherwise the targeted tokens,
 * or the selected ones if nothing is targeted. Warns about actors the user can't change.
 * @param {{uuid: string}} [target]
 * @returns {Actor[]}
 */
function targetActors(target) {
  const tokens = game.user.targets.size ? [...game.user.targets] : canvas.tokens?.controlled ?? [];
  const actors = target ? [fromUuidSync(target.uuid)?.actor].filter(a => a)
    : [...new Set(tokens.map(t => t.actor).filter(a => a))];
  if ( !actors.length ) ui.notifications.warn("TROUBLESHOOTERS.Vitality.NoTargets", { localize: true });
  for ( const actor of actors.filter(a => !a.isOwner) ) {
    ui.notifications.warn(game.i18n.format("TROUBLESHOOTERS.Vitality.NotOwner", { name: actor.name }));
  }
  return actors.filter(a => a.isOwner);
}

/**
 * Rolls each target's Soak from its Protection, then asks how any remaining loss is taken and applies it.
 * The dialog only opens when someone can take a Condition instead of losing Vitality.
 * @param {number} points
 * @param {{uuid: string}} [target]  The attack's target, if the damage came from one.
 */
async function applyDamage(points, target) {
  const rows = [];
  for ( const actor of targetActors(target) ) {
    const soak = (points && actor.system.protection) ? (await rollPool(actor, "soak", actor.system.protection))
      .getFlag("troubleshooters", "pool").points : 0;
    const choices = damageChoices(actor.type, actor.system.kind, actor.statuses);
    rows.push({ actor, soak, loss: vitalityLoss(points, soak), choices });
  }
  const asked = rows.filter(row => row.loss && (row.choices.length > 1));
  if ( asked.length ) {
    const content = await foundry.applications.handlebars.renderTemplate(DIALOG_TEMPLATE, { rows: asked.map(row => ({
      name: row.actor.name,
      net: game.i18n.format("TROUBLESHOOTERS.Vitality.Net", { damage: points, soak: row.soak, loss: row.loss }),
      choices: row.choices.map(id => ({ value: id, label: `TROUBLESHOOTERS.Vitality.Choice.${id}` }))
    })) });
    const data = await foundry.applications.api.DialogV2.input({
      window: { title: game.i18n.format("TROUBLESHOOTERS.Vitality.DialogTitle", { points }) },
      content,
      ok: { label: "TROUBLESHOOTERS.Vitality.Apply.damage" }
    });
    if ( !data ) return;
    Object.values(foundry.utils.expandObject(data)).forEach(({ choice }, i) => asked[i].choice = choice);
  }
  const lines = [];
  for ( const { actor, soak, loss, choice = DAMAGE_CHOICES.LOSS } of rows ) {
    const { name, system: { vitality } } = actor;
    if ( choice !== DAMAGE_CHOICES.LOSS ) {
      await actor.toggleStatusEffect(choice, { active: true });
      lines.push(game.i18n.format(`TROUBLESHOOTERS.Vitality.Took.${choice}`, { name, damage: points, soak, loss }));
      continue;
    }
    const value = vitalityAfterDamage(vitality.value, points, soak);
    await actor.update({ "system.vitality.value": value });
    lines.push(game.i18n.format("TROUBLESHOOTERS.Vitality.Lost", {
      name, damage: points, soak, loss: vitality.value - value, value, max: vitality.max
    }));
    if ( (value > 0) || (vitality.value === 0) ) continue;
    // Running out of Vitality in Mortal Peril is death instead of Out Cold (p. 101).
    const dies = actor.statuses.has(DAMAGE_CHOICES.MORTAL_PERIL);
    await actor.toggleStatusEffect(dies ? CONFIG.specialStatusEffects.DEFEATED : "outCold", { active: true });
    lines.push(game.i18n.format(`TROUBLESHOOTERS.Vitality.${dies ? "Dies" : "OutCold"}`, { name }));
  }
  if ( lines.length ) return ChatMessage.create({ content: lines.map(line => `<p>${line}</p>`).join("") });
}

/**
 * Adds Recovery points to each target, up to Max Vitality.
 * @param {number} points
 * @param {{uuid: string}} [target]  The defender, for Recovery from a defence with Good Karma.
 */
async function applyRecovery(points, target) {
  const lines = [];
  for ( const actor of targetActors(target) ) {
    const { name, system: { vitality } } = actor;
    const value = vitalityAfterRecovery(vitality.value, points, vitality.max);
    await actor.update({ "system.vitality.value": value });
    lines.push(game.i18n.format("TROUBLESHOOTERS.Vitality.Recovered", { name, points: value - vitality.value, value, max: vitality.max }));
  }
  if ( lines.length ) return ChatMessage.create({ content: lines.map(line => `<p>${line}</p>`).join("") });
}
