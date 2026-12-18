/**
 * Story Points outside task checks: gaining and spending them for a reason, with a chat message
 * (p. 105–106), and the Director's session start that sets every Cast Character to 4 (p. 104).
 * @module story-points
 */

import { GAIN_REASONS, SPEND_REASONS, changeStoryPoints } from "./rules/story-points.mjs";
import { STORY_POINT_MAX, STORY_POINT_START } from "./rules/lists.mjs";

const { renderTemplate } = foundry.applications.handlebars;
const { DialogV2 } = foundry.applications.api;

const DIALOG_TEMPLATE = "systems/troubleshooters/templates/story-points-dialog.hbs";

/**
 * Asks for a reason and an amount, changes the character's Story Points and tells the table.
 * A cost the character can't pay is refused; a gain stops at the cap.
 * @param {Actor} actor  A Cast Character.
 * @returns {Promise<ChatMessage|null>}
 */
export async function changeStoryPointsFor(actor) {
  const options = (reasons, group) => Object.entries(reasons).map(([id, amount]) => ({
    id: `${group}.${id}`, amount, label: game.i18n.localize(`TROUBLESHOOTERS.StoryPoints.${group}.${id}`)
  }));
  const content = await renderTemplate(DIALOG_TEMPLATE, {
    gains: options(GAIN_REASONS, "gain"), spends: options(SPEND_REASONS, "spend"), max: STORY_POINT_MAX
  });
  const data = await DialogV2.input({
    window: { title: game.i18n.format("TROUBLESHOOTERS.StoryPoints.Title", { name: actor.name }) },
    content,
    render: (_event, dialog) => {
      const reason = dialog.element.querySelector("[name='reason']");
      const amount = dialog.element.querySelector("[name='amount']");
      const fill = () => amount.value = reason.selectedOptions[0].dataset.amount;
      reason.addEventListener("change", fill);
      fill();
    }
  });
  if ( !data?.amount ) return null;
  const [group, id] = data.reason.split(".");
  const change = group === "spend" ? -data.amount : data.amount;
  const points = changeStoryPoints(actor.system.storyPoints, change);
  if ( points === null ) {
    ui.notifications.warn(game.i18n.format("TROUBLESHOOTERS.StoryPoints.NotEnough",
      { name: actor.name, cost: data.amount, points: actor.system.storyPoints }));
    return null;
  }
  await actor.update({ "system.storyPoints": points });
  const text = game.i18n.format(`TROUBLESHOOTERS.StoryPoints.Message.${group}`, {
    name: actor.name, amount: data.amount, points,
    reason: game.i18n.localize(`TROUBLESHOOTERS.StoryPoints.${group}.${id}`)
  });
  return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<p>${text}</p>` });
}

/**
 * Adds the Director's Start session button to the Actors sidebar.
 * @param {foundry.applications.sidebar.tabs.ActorDirectory} _app
 * @param {HTMLElement} html
 */
export function onRenderActorDirectory(_app, html) {
  const actions = html.querySelector(".header-actions");
  if ( !game.user.isGM || !actions || actions.querySelector(".tt-session-start") ) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "tt-session-start";
  button.innerHTML = `<i class="fa-solid fa-hourglass-start" inert></i> <span></span>`;
  button.querySelector("span").textContent = game.i18n.localize("TROUBLESHOOTERS.StoryPoints.SessionStart");
  button.addEventListener("click", startSession);
  actions.append(button);
}

/** Sets every Cast Character's Story Points to 4, after the Director confirms. */
async function startSession() {
  const ok = await DialogV2.confirm({
    window: { title: "TROUBLESHOOTERS.StoryPoints.SessionStart" },
    content: `<p>${game.i18n.format("TROUBLESHOOTERS.StoryPoints.SessionStartConfirm", { points: STORY_POINT_START })}</p>`
  });
  if ( !ok ) return;
  const updates = game.actors.filter(a => a.type === "cast")
    .map(a => ({ _id: a.id, "system.storyPoints": STORY_POINT_START }));
  await Actor.implementation.updateDocuments(updates);
  const text = game.i18n.format("TROUBLESHOOTERS.StoryPoints.SessionStarted", { points: STORY_POINT_START });
  return ChatMessage.create({ content: `<p>${text}</p>` });
}
