/**
 * Story Points outside task checks: gaining and spending them for a reason, with a chat message
 * (p. 105–106), and the Director's session start that sets every Cast Character to 4 (p. 104).
 * @module story-points
 */

import { paragraphs } from "./chat.mjs";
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
    render: (_event, dialog) => previewStoryPoints(dialog.element, actor)
  });
  if ( !data?.amount ) return null;
  const [group, id] = data.reason.split(".");
  const change = group === "spend" ? -data.amount : data.amount;
  const current = actor.system.storyPoints;
  const points = changeStoryPoints(current, change);
  if ( points === null ) {
    ui.notifications.warn(game.i18n.format("TROUBLESHOOTERS.StoryPoints.NotEnough",
      { name: actor.name, cost: data.amount, points: actor.system.storyPoints }));
    return null;
  }
  const amount = Math.abs(points - current);
  if ( amount ) await actor.update({ "system.storyPoints": points });
  const event = amount === 1 ? `${group}One` : group;
  const text = game.i18n.format(`TROUBLESHOOTERS.StoryPoints.Message.${event}`, {
    name: actor.name, amount, points,
    reason: game.i18n.localize(`TROUBLESHOOTERS.StoryPoints.${group}.${id}`)
  });
  return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: paragraphs(text) });
}

/** Keep the balance visible while the player changes the reason or amount. */
function previewStoryPoints(element, actor) {
  const reason = element.querySelector("[name='reason']");
  const amount = element.querySelector("[name='amount']");
  const ok = element.querySelector("[data-action='ok']");
  const preview = element.querySelector(".tt-preview");
  const refresh = () => {
    const current = actor.system.storyPoints;
    const cost = amount.valueAsNumber;
    const points = changeStoryPoints(current, reason.value.startsWith("spend.") ? -cost : cost);
    const valid = reason.checkValidity() && amount.checkValidity();
    ok.disabled = !valid || (points === null);
    // Nothing is wrong yet while no reason is chosen.
    preview.classList.toggle("tt-warning", ok.disabled && !!reason.value);
    if ( !valid ) {
      preview.textContent = game.i18n.format("TROUBLESHOOTERS.StoryPoints.EnterAmount", { max: STORY_POINT_MAX });
    } else if ( points === null ) {
      preview.textContent = game.i18n.format("TROUBLESHOOTERS.StoryPoints.NotEnough",
        { name: actor.name, cost, points: current });
    } else {
      preview.textContent = game.i18n.format("TROUBLESHOOTERS.StoryPoints.Preview", { current, points, max: STORY_POINT_MAX });
    }
  };
  const fill = () => {
    amount.value = reason.selectedOptions[0].dataset.amount;
    refresh();
  };
  reason.addEventListener("change", fill);
  amount.addEventListener("input", refresh);
  fill();
}

/** Sets every Cast Character's Story Points to 4, after the Director confirms. */
export async function startSession() {
  const ok = await DialogV2.confirm({
    window: { title: "TROUBLESHOOTERS.StoryPoints.SessionStart" },
    content: `<p>${game.i18n.format("TROUBLESHOOTERS.StoryPoints.SessionStartConfirm", { points: STORY_POINT_START })}</p>`
  });
  if ( !ok ) return;
  const updates = game.actors.filter(a => a.type === "cast")
    .map(a => ({ _id: a.id, "system.storyPoints": STORY_POINT_START }));
  await Actor.implementation.updateDocuments(updates);
  const text = game.i18n.format("TROUBLESHOOTERS.StoryPoints.SessionStarted", { points: STORY_POINT_START });
  return ChatMessage.create({ content: paragraphs(text) });
}
