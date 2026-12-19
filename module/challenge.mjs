/**
 * The Director's challenge outcome card (p. 84): count the checks, post the outcome.
 * @module challenge
 */

import { CHALLENGE_CHECKS, challengeOutcome } from "./rules/challenge.mjs";

const { renderTemplate } = foundry.applications.handlebars;
const { DialogV2 } = foundry.applications.api;

const DIALOG_TEMPLATE = "systems/troubleshooters/templates/challenge-dialog.hbs";

/**
 * Adds the Director's Challenge outcome button to the Actors sidebar.
 * @param {foundry.applications.sidebar.tabs.ActorDirectory} _app
 * @param {HTMLElement} html
 */
export function onRenderActorDirectoryChallenge(_app, html) {
  const actions = html.querySelector(".header-actions");
  if ( !game.user.isGM || !actions || actions.querySelector(".tt-challenge") ) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "tt-challenge";
  button.innerHTML = `<i class="fa-solid fa-list-check" inert></i> <span></span>`;
  button.querySelector("span").textContent = game.i18n.localize("TROUBLESHOOTERS.Challenge.Button");
  button.addEventListener("click", postChallengeOutcome);
  actions.append(button);
}

/** Asks how many checks there were and how many succeeded, then posts the outcome. */
async function postChallengeOutcome() {
  const content = await renderTemplate(DIALOG_TEMPLATE, { checks: CHALLENGE_CHECKS });
  const data = await DialogV2.input({ window: { title: "TROUBLESHOOTERS.Challenge.Button" }, content });
  if ( !data ) return null;
  const checks = Number(data.checks);
  const { successes } = data;
  const outcome = challengeOutcome(checks, successes);
  if ( !outcome ) {
    ui.notifications.warn(game.i18n.format("TROUBLESHOOTERS.Challenge.TooMany", { checks, successes }));
    return null;
  }
  const text = game.i18n.format("TROUBLESHOOTERS.Challenge.Message", {
    checks, successes, outcome: game.i18n.localize(`TROUBLESHOOTERS.Challenge.Outcome.${outcome}`)
  });
  return ChatMessage.create({ content: `<p>${text}</p>` });
}
