/** Preview all targets of a hit before anyone chooses a Condition. */
import { protectionDice } from "./dice-pools.mjs";
import { DAMAGE_CHOICES, damageChoices, vitalityAfterDamage, vitalityLoss } from "../rules/vitality.mjs";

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

function previewRow(row) {
  const { actor: { name }, before, max, value, ask, drops, dies } = row;
  const net = game.i18n.format("TROUBLESHOOTERS.Vitality.Net", { damage: row.damage, soak: row.soak, loss: row.loss });
  const options = row.choices.map(id => {
    const label = game.i18n.localize(id === DAMAGE_CHOICES.LOSS ? "TROUBLESHOOTERS.Vitality.TakeLoss" : `TROUBLESHOOTERS.Condition.${id}`);
    if ( id !== DAMAGE_CHOICES.LOSS ) {
      const preview = game.i18n.format("TROUBLESHOOTERS.Vitality.Instead", { condition: label, before, max });
      return { id, label, preview };
    }
    let preview = game.i18n.format("TROUBLESHOOTERS.Vitality.Preview", { before, value, max });
    if ( drops ) preview += " · " + game.i18n.format(dies ? "TROUBLESHOOTERS.Vitality.Dies" : "TROUBLESHOOTERS.Vitality.OutCold", { name });
    return { id, label, preview, warning: drops };
  });
  return { name, net, ask, options };
}

/** Only prompt if at least one target has a decision to make. */
export async function chooseDamage(rows) {
  if ( !rows.some(row => row.ask) ) return true;
  const content = await foundry.applications.handlebars.renderTemplate("systems/troubleshooters/templates/apply-damage-dialog.hbs",
    { rows: rows.map(previewRow) });
  const data = await foundry.applications.api.DialogV2.input({
    classes: ["tt-damage-dialog"],
    window: { title: "TROUBLESHOOTERS.Vitality.ApplyDamage" },
    content,
    ok: { label: "TROUBLESHOOTERS.Vitality.ApplyDamage" },
    render: (_event, { element }) => {
      for ( const select of element.querySelectorAll(".tt-damage-row select") ) {
        const output = select.closest("fieldset").querySelector("output");
        select.addEventListener("change", () => {
          const { preview, warning } = select.selectedOptions[0].dataset;
          output.textContent = preview;
          output.classList.toggle("tt-warning", !!warning);
        });
      }
    }
  });
  if ( !data ) return false;
  rows.forEach((row, i) => {
    if ( row.ask ) row.choice = data[`choice${i}`];
  });
  return true;
}
