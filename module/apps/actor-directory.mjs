/** Director tools in the Actors sidebar. */
import { postChallengeOutcome } from "../challenge.mjs";
import { startSession } from "../story-points.mjs";

const tools = [
  { id: "tt-session-start", icon: "fa-hourglass-start", label: "TROUBLESHOOTERS.StoryPoints.SessionStart", action: startSession },
  { id: "tt-challenge", icon: "fa-list-check", label: "TROUBLESHOOTERS.Challenge.Button", action: postChallengeOutcome }
];

export function onRenderActorDirectory(_app, html) {
  const actions = html.querySelector(".header-actions");
  if ( !game.user.isGM || !actions ) return;
  for ( const { id, icon, label, action } of tools ) {
    if ( actions.querySelector(`.${id}`) ) continue;
    const button = document.createElement("button");
    button.type = "button";
    button.className = id;
    button.innerHTML = `<i class="fa-solid ${icon}" inert></i> <span></span>`;
    button.querySelector("span").textContent = game.i18n.localize(label);
    button.addEventListener("click", action);
    actions.append(button);
  }
}
