/**
 * The Director's challenge outcome card (p. 84): count the checks, post the outcome.
 * @module challenge
 */

import { paragraphs } from "./chat.mjs";
import { CHALLENGE_CHECKS, challengeOutcome } from "./rules/challenge.mjs";

const { renderTemplate } = foundry.applications.handlebars;
const { DialogV2 } = foundry.applications.api;

const DIALOG_TEMPLATE = "systems/troubleshooters/templates/challenge-dialog.hbs";

/**
 * Asks how many checks there were and how many succeeded, then posts the outcome. The dialog can't be
 * confirmed while the successes are out of range, so a typo can be corrected in place.
 */
export async function postChallengeOutcome() {
  const content = await renderTemplate(DIALOG_TEMPLATE, { checks: CHALLENGE_CHECKS });
  const data = await DialogV2.input({ window: { title: "TROUBLESHOOTERS.Challenge.Button" }, content, render: limitSuccesses });
  if ( !data ) return null;
  const checks = Number(data.checks);
  const { successes } = data;
  const outcome = challengeOutcome(checks, successes);
  if ( !outcome ) return null;
  const text = game.i18n.format("TROUBLESHOOTERS.Challenge.Message", {
    checks, successes, outcome: game.i18n.localize(`TROUBLESHOOTERS.Challenge.Outcome.${outcome}`)
  });
  return ChatMessage.create({ content: paragraphs(text) });
}

/**
 * Keeps the successes between 0 and the number of checks, and the Confirm button off while they aren't.
 * @param {Event} _event
 * @param {foundry.applications.api.DialogV2} dialog
 */
function limitSuccesses(_event, dialog) {
  const successes = dialog.element.querySelector("[name='successes']");
  const checks = dialog.element.querySelector("[name='checks']");
  const ok = dialog.element.querySelector("[data-action='ok']");
  const validate = () => {
    successes.max = checks.value;
    ok.disabled = !successes.checkValidity();
    successes.reportValidity();
  };
  checks.addEventListener("change", validate);
  successes.addEventListener("input", validate);
  validate();
}
