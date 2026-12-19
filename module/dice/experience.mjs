/**
 * Experience check flow in Foundry (p. 127): pick a Skill, roll d%, and on a rise roll the d6.
 * @module dice/experience
 */

import { COMBAT_SKILL_IDS, SKILL_IDS } from "../rules/lists.mjs";
import { skillAfterExperience } from "../rules/experience.mjs";

const { createCheckboxInput, createFormGroup, createSelectInput } = foundry.applications.fields;

/**
 * Asks for the Skill, rolls the Experience check, updates the Skill and posts the result.
 * The experience tick is removed unless the player uses a free improvement tick instead. A rise in a Skill
 * that Max Vitality depends on adds a reminder to work it out again.
 * @param {Actor} actor  A Cast Character.
 * @returns {Promise<ChatMessage|null>}  null if the dialog was dismissed.
 */
export async function rollExperienceCheck(actor) {
  const skills = actor.system.skills;
  const select = createSelectInput({
    name: "skill", localize: true, sort: true, value: SKILL_IDS.find(id => skills[id].tick),
    options: SKILL_IDS.map(id => ({ value: id, label: `TROUBLESHOOTERS.Skill.${id}` }))
  });
  const content = [
    createFormGroup({ label: "TROUBLESHOOTERS.Experience.Skill", input: select, localize: true }),
    createFormGroup({
      label: "TROUBLESHOOTERS.Experience.UseTick", hint: "TROUBLESHOOTERS.Experience.UseTickHint", localize: true,
      input: createCheckboxInput({ name: "useTick", value: true })
    })
  ].map(el => el.outerHTML).join("");
  const data = await foundry.applications.api.DialogV2.input({
    window: { title: game.i18n.format("TROUBLESHOOTERS.Experience.Title", { name: actor.name }) },
    content,
    ok: { label: "TROUBLESHOOTERS.Check.Roll", icon: "fa-solid fa-dice-d10" }
  });
  if ( !data ) return null;
  const skill = skills[data.skill].value;
  const roll = await new Roll("1d100").evaluate();
  const rolls = [roll];
  if ( roll.total >= skill ) rolls.push(await new Roll("1d6").evaluate());
  const value = skillAfterExperience(skill, roll.total, rolls[1]?.total ?? 0);
  const update = { [`system.skills.${data.skill}.value`]: value };
  if ( data.useTick ) update[`system.skills.${data.skill}.tick`] = false;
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
    speaker: ChatMessage.getSpeaker({ actor }), rolls, sound: CONFIG.sounds.dice, content: `<p>${text}</p>`
  });
}
