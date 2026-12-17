/**
 * Applies Damage and Recovery cards to an attack's target, or to the targeted (or selected) tokens (p. 94–95).
 * The numbers come from rules/vitality.mjs; Wounded, Mortal Peril and Out Cold are set as Conditions.
 * @module dice/vitality
 */

import { DAMAGE_CHOICES, damageChoices, vitalityAfterDamage, vitalityAfterRecovery } from "../rules/vitality.mjs";

const DIALOG_TEMPLATE = "systems/troubleshooters/templates/apply-damage-dialog.hbs";

/**
 * Adds an Apply button to Damage and Recovery cards.
 * @param {ChatMessage} message
 * @param {HTMLElement} html
 */
export function onRenderPoolMessage(message, html) {
  const pool = message.getFlag("troubleshooters", "pool");
  if ( !pool || !["damage", "recovery"].includes(pool.kind) ) return;
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = pool.target ? game.i18n.format("TROUBLESHOOTERS.Vitality.ApplyTo", { name: pool.target.name })
    : game.i18n.localize(`TROUBLESHOOTERS.Vitality.Apply.${pool.kind}`);
  button.addEventListener("click", () => (pool.kind === "damage" ? applyDamage(pool.points, pool.target)
    : applyRecovery(pool.points)));
  html.querySelector(".message-content")?.append(button);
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
 * Asks for each target's Soak and how they take the hit, then applies it.
 * @param {number} points
 * @param {{uuid: string}} [target]  The attack's target, if the damage came from one.
 */
async function applyDamage(points, target) {
  const actors = targetActors(target);
  if ( !actors.length ) return;
  const rows = actors.map(actor => ({
    name: actor.name,
    choices: damageChoices(actor.type, actor.system.kind, actor.statuses)
      .map(id => ({ value: id, label: `TROUBLESHOOTERS.Vitality.Choice.${id}` }))
  }));
  const content = await foundry.applications.handlebars.renderTemplate(DIALOG_TEMPLATE, { rows });
  const data = await foundry.applications.api.DialogV2.input({
    window: { title: game.i18n.format("TROUBLESHOOTERS.Vitality.DialogTitle", { points }) },
    content,
    ok: { label: "TROUBLESHOOTERS.Vitality.Apply.damage" }
  });
  if ( !data ) return;
  const answers = Object.values(foundry.utils.expandObject(data));
  const lines = [];
  for ( const [i, actor] of actors.entries() ) {
    const { soak, choice } = answers[i];
    const { name, system: { vitality } } = actor;
    if ( choice !== DAMAGE_CHOICES.LOSS ) {
      await actor.toggleStatusEffect(choice, { active: true });
      lines.push(game.i18n.format(`TROUBLESHOOTERS.Vitality.Took.${choice}`, { name }));
      continue;
    }
    const value = vitalityAfterDamage(vitality.value, points, Number(soak) || 0);
    await actor.update({ "system.vitality.value": value });
    lines.push(game.i18n.format("TROUBLESHOOTERS.Vitality.Lost", { name, loss: vitality.value - value, value, max: vitality.max }));
    if ( (value > 0) || (vitality.value === 0) ) continue;
    // Running out of Vitality in Mortal Peril is death instead of Out Cold (p. 101).
    const dies = actor.statuses.has(DAMAGE_CHOICES.MORTAL_PERIL);
    await actor.toggleStatusEffect(dies ? CONFIG.specialStatusEffects.DEFEATED : "outCold", { active: true });
    lines.push(game.i18n.format(`TROUBLESHOOTERS.Vitality.${dies ? "Dies" : "OutCold"}`, { name }));
  }
  return ChatMessage.create({ content: lines.map(line => `<p>${line}</p>`).join("") });
}

/**
 * Adds Recovery points to each target, up to Max Vitality.
 * @param {number} points
 */
async function applyRecovery(points) {
  const lines = [];
  for ( const actor of targetActors() ) {
    const { name, system: { vitality } } = actor;
    const value = vitalityAfterRecovery(vitality.value, points, vitality.max);
    await actor.update({ "system.vitality.value": value });
    lines.push(game.i18n.format("TROUBLESHOOTERS.Vitality.Recovered", { name, points: value - vitality.value, value, max: vitality.max }));
  }
  if ( lines.length ) return ChatMessage.create({ content: lines.map(line => `<p>${line}</p>`).join("") });
}
