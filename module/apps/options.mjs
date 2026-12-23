/** Localized choices shared by character and item sheets. */
import { SKILL_IDS } from "../rules/lists.mjs";
import { WEAPON_TAG_IDS } from "../rules/weapon-tags.mjs";

export function weaponTagOptions() {
  return WEAPON_TAG_IDS.map(id => ({ value: id, label: game.i18n.localize(`TROUBLESHOOTERS.WeaponTag.${id}`) }));
}

export function skillOptions() {
  return SKILL_IDS.map(id => ({ value: id, label: game.i18n.localize(`TROUBLESHOOTERS.Skill.${id}`) }))
    .sort((a, b) => a.label.localeCompare(b.label, game.i18n.lang));
}

/** Combine automated weapon tags with the table's notes for display only. */
export function weaponTagText(tagIds, notes) {
  const selected = new Set(tagIds);
  if ( !selected.size ) return notes?.trim() ?? "";
  const labels = weaponTagOptions().filter(({ value }) => selected.has(value)).map(({ label }) => label);
  if ( notes?.trim() ) labels.push(notes.trim());
  return [...new Set(labels)].join(", ");
}
