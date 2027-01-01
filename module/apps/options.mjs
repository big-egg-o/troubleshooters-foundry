/** Localized choices shared by character and item sheets. */
import { SKILL_IDS } from "../rules/lists.mjs";
import { ABILITY_USES } from "../rules/story-points.mjs";
import { WEAPON_TAG_IDS } from "../rules/weapon-tags.mjs";

export function weaponTagOptions() {
  return WEAPON_TAG_IDS.map(id => ({ value: id, label: game.i18n.localize(`TROUBLESHOOTERS.WeaponTag.${id}`) }));
}

export function abilityUseOptions() {
  return Object.keys(ABILITY_USES).map(id => ({ value: id, label: game.i18n.localize(`TROUBLESHOOTERS.Ability.Use.${id}`) }));
}

export function skillOptions() {
  return SKILL_IDS.map(id => ({ value: id, label: game.i18n.localize(`TROUBLESHOOTERS.Skill.${id}`) }))
    .sort((a, b) => a.label.localeCompare(b.label, game.i18n.lang));
}

/** Combine automated weapon tags with the table's notes for display only. */
export function weaponTagText(tagIds, notes) {
  const selected = new Set(tagIds);
  const labels = weaponTagOptions().filter(({ value }) => selected.has(value)).map(({ label }) => label);
  return [...labels, notes?.trim()].filter(Boolean).join(", ");
}
