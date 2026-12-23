/**
 * Experience check flow in Foundry (p. 127): pick a Skill, roll d%, and on a rise roll the d6.
 * @module dice/experience
 */

import { skillOptions } from "../apps/options.mjs";
import { paragraphs } from "../chat.mjs";
import { COMBAT_SKILL_IDS, SKILL_IDS } from "../rules/lists.mjs";
import { skillAfterExperience } from "../rules/experience.mjs";

/** Only marked skills can spend a tick. Free checks keep the full skill list. */
function onRender(_event, { element }) {
  const source = element.querySelector('[name="source"]');
  const skill = element.querySelector('[name="skill"]');
  const preview = element.querySelector("output");
  const refresh = () => {
    const spend = source.value === "tick";
    for ( const option of skill.options ) {
      option.hidden = option.disabled = spend && !option.hasAttribute("data-ticked");
    }
    if ( skill.selectedOptions[0]?.disabled ) skill.value = skill.querySelector("option:not([disabled])").value;
    preview.textContent = game.i18n.localize(spend ? "TROUBLESHOOTERS.Experience.SpendHint" : "TROUBLESHOOTERS.Experience.FreeHint");
  };
  source.addEventListener("change", refresh);
  refresh();
}

/**
 * Asks for the Skill, rolls the Experience check, updates the Skill and posts the result.
 * The experience tick is removed unless the player uses a free improvement tick instead. A rise in a Skill
 * that Max Vitality depends on adds a reminder to work it out again.
 * @param {Actor} actor  A Cast Character.
 * @returns {Promise<ChatMessage|null>}  null if the dialog was dismissed.
 */
export async function rollExperienceCheck(actor) {
  const skills = skillOptions().map(({ value, label }) => {
    const { tick, value: score } = actor.system.skills[value];
    return { value, label, tick, score };
  });
  const content = await foundry.applications.handlebars.renderTemplate("systems/troubleshooters/templates/experience-dialog.hbs",
    { skills, hasTicks: skills.some(skill => skill.tick) });
  const data = await foundry.applications.api.DialogV2.input({
    window: { title: game.i18n.format("TROUBLESHOOTERS.Experience.Title", { name: actor.name }) },
    content, render: onRender,
    ok: { label: "TROUBLESHOOTERS.Check.Roll", icon: "fa-solid fa-dice-d10" }
  });
  if ( !data || !SKILL_IDS.includes(data.skill) || !["tick", "free"].includes(data.source) ) return null;
  const { tick, value: skill } = actor.system.skills[data.skill];
  if ( (data.source === "tick") && !tick ) {
    ui.notifications.warn("TROUBLESHOOTERS.Experience.MissingTick", { localize: true });
    return null;
  }
  const roll = await new Roll("1d100").evaluate();
  const rolls = [roll];
  if ( roll.total >= skill ) rolls.push(await new Roll("1d6").evaluate());
  const value = skillAfterExperience(skill, roll.total, rolls[1]?.total ?? 0);
  const update = { [`system.skills.${data.skill}.value`]: value };
  if ( data.source === "tick" ) update[`system.skills.${data.skill}.tick`] = false;
  await actor.update(update);
  const label = game.i18n.localize(`TROUBLESHOOTERS.Skill.${data.skill}`);
  const result = value > skill ? "Rises" : "Stays";
  let text = game.i18n.format(`TROUBLESHOOTERS.Experience.${result}`, {
    skill: label, old: skill, roll: roll.total, increase: value - skill, value
  });
  // Max Vitality follows Agility and the Combat Skills, but is worked out by hand on the sheet (D-008).
  if ( (value > skill) && ["agility", ...COMBAT_SKILL_IDS].includes(data.skill) ) {
    text += ` ${game.i18n.format("TROUBLESHOOTERS.Experience.MaxVitality", { skill: label })}`;
  }
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }), rolls, sound: CONFIG.sounds.dice, content: paragraphs(text)
  });
}
