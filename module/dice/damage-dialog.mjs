/** Ask how each target takes a hit before any of them is changed. */
import { paragraphs } from "../chat.mjs";
import { protectionDice } from "./dice-pools.mjs";
import { DAMAGE_CHOICES, damageChoices, vitalityAfterDamage, vitalityLoss } from "../rules/vitality.mjs";

const ICONS = {
  loss: "fa-solid fa-heart-crack", wounded: "fa-solid fa-droplet", mortalPeril: "fa-solid fa-skull",
  stunned: "fa-solid fa-face-dizzy", paralysed: "fa-solid fa-hand", restrained: "fa-solid fa-handcuffs"
};

/** Capture values used for both the preview and the update. The weapon's tag IDs limit the choices. */
export function damageRow(actor, damage, soak, tagIds) {
  const { vitality, kind } = actor.system;
  const protection = protectionDice(actor);
  const { value: before, max } = vitality;
  const value = vitalityAfterDamage(before, damage, soak);
  const loss = vitalityLoss(damage, soak);
  const choices = damageChoices(actor.type, kind, actor.statuses, tagIds);
  const drops = (before > 0) && (value === 0);
  const dies = drops && actor.statuses.has(DAMAGE_CHOICES.MORTAL_PERIL);
  return { actor, before, max, protection, value, damage, soak, tagIds, loss, drops, dies,
    choices, ask: !!loss && (choices.length > 1), choice: DAMAGE_CHOICES.LOSS };
}

/** A stale preview must never overwrite a later edit or take a Condition twice. */
export function currentDamageRow(row) {
  const { actor, choice, before, max, protection } = row;
  const current = damageRow(actor, row.damage, row.soak, row.tagIds);
  return actor.isOwner && (before === current.before) && (max === current.max) && (protection === current.protection)
    && (row.dies === current.dies) && current.choices.includes(choice) && (row.ask === current.ask);
}

/** One button per way to take the hit, each saying what it leads to. */
function choiceButtons({ actor: { name }, before, max, value, drops, dies, choices }) {
  return choices.map(id => {
    if ( id !== DAMAGE_CHOICES.LOSS ) {
      const condition = game.i18n.localize(`TROUBLESHOOTERS.Condition.${id}`);
      return { action: id, icon: ICONS[id], label: game.i18n.format("TROUBLESHOOTERS.Vitality.Instead", { condition, before, max }) };
    }
    let label = game.i18n.format("TROUBLESHOOTERS.Vitality.TakeLoss", { before, value, max });
    if ( drops ) label += " · " + game.i18n.format(dies ? "TROUBLESHOOTERS.Vitality.Dies" : "TROUBLESHOOTERS.Vitality.OutCold", { name });
    return { action: id, icon: ICONS[id], label };
  });
}

/** Asks for each target with a decision to make, one after the other. Returns false if any of them is dismissed. */
export async function chooseDamage(rows) {
  for ( const row of rows.filter(({ ask }) => ask) ) {
    const { actor: { name }, damage, soak, loss } = row;
    const choice = await foundry.applications.api.DialogV2.wait({
      classes: ["tt-damage-dialog"],
      window: { title: game.i18n.format("TROUBLESHOOTERS.Vitality.ApplyTo.damage", { name }) },
      position: { width: 400 },
      content: paragraphs(game.i18n.format("TROUBLESHOOTERS.Vitality.Net", { damage, soak, loss })),
      buttons: choiceButtons(row)
    });
    if ( !choice ) return false;
    row.choice = choice;
  }
  return true;
}
