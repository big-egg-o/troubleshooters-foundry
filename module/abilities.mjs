/**
 * Using an Ability from the sheet or the macro bar. It puts the Ability's buttons on the character's newest check
 * card, or rolls someone else's check again. The player decides whether the Ability fits the check.
 * @module abilities
 */

import { isSettled } from "./dice/attack.mjs";
import { applyAbility, isInitiativeClosed, renderCard } from "./dice/task-check.mjs";
import { ABILITY_USES, changeStoryPoints } from "./rules/story-points.mjs";
import { canUseAbility, finalOutcome } from "./rules/task-check.mjs";

/** Asks another client to change its own check card, because only the message's author or a Director can. */
export const HELP_QUERY = "troubleshooters.helpWithCheck";

const warn = (id, data) => ui.notifications.warn(game.i18n.format(`TROUBLESHOOTERS.Ability.${id}`, data));

/** The newest check card of a character that the user can see. */
function newestCheck(actor) {
  return game.messages.contents.findLast(message => message.isContentVisible && message.getFlag("troubleshooters", "check")
    && (ChatMessage.getSpeakerActor(message.speaker) === actor));
}

/** Those of an Ability's uses that can still change a check card. */
function openUses(message, uses) {
  if ( !message || isSettled(message) || isInitiativeClosed(message) ) return [];
  return uses.filter(id => canUseAbility(message.getFlag("troubleshooters", "check"), id));
}

/**
 * Uses an Ability on its character's newest check. One that helps someone else asks whose check it is for.
 * @param {Item} ability
 */
export async function useAbility(ability) {
  const { actor, name, system } = ability;
  if ( !actor?.isOwner ) return;
  if ( !system.learned ) return warn("NotLearned", { name });
  if ( !system.uses.size ) return warn("NoUses", { name });
  const help = [...system.uses].filter(id => ABILITY_USES[id].friend);
  const uses = [...system.uses].filter(id => !ABILITY_USES[id].friend);
  const own = newestCheck(actor);
  const choices = own?.isOwner && openUses(own, uses).length ? [own] : [];
  if ( help.length ) {
    choices.push(...game.actors.filter(other => (other !== actor) && (other.type === "cast")).map(newestCheck)
      .filter(message => openUses(message, help).length).sort((a, b) => b.timestamp - a.timestamp));
  }
  if ( !choices.length ) return warn("NoCheck", { name });
  const message = choices.some(choice => choice !== own) ? await chooseCheck(ability, choices, own) : own;
  if ( !message ) return;
  if ( message !== own ) return helpWithCheck(ability, message, openUses(message, help)[0]);
  const check = message.getFlag("troubleshooters", "check");
  const abilities = [...(check.abilities ?? []).filter(other => other.name !== name), { name, notes: system.notes, uses }];
  const changed = { ...check, abilities };
  await message.update({ content: await renderCard(changed), "flags.troubleshooters.check": changed });
  ui.chat.activate();
  await ui.chat.updateMessage(message);
  ui.chat.element.querySelector(`[data-message-id="${message.id}"]`)?.scrollIntoView({ block: "nearest" });
}

/** Asks which of the cards an Ability is for. Returns undefined if the dialog is closed. */
async function chooseCheck({ name, system }, choices, own) {
  const cost = Math.max(...[...system.uses].filter(id => ABILITY_USES[id].friend).map(id => ABILITY_USES[id].cost));
  const id = await foundry.applications.api.DialogV2.wait({
    window: { title: name },
    content: `<p>${game.i18n.format("TROUBLESHOOTERS.Ability.HelpWhom", { cost })}</p>`,
    buttons: choices.map(message => {
      const check = message.getFlag("troubleshooters", "check");
      const key = message === own ? "OwnCheck" : "OtherCheck";
      return { action: message.id, label: game.i18n.format(`TROUBLESHOOTERS.Ability.${key}`,
        { name: message.speaker.alias, check: check.label, roll: finalOutcome(check).roll }) };
    }),
    rejectClose: false
  });
  return choices.find(message => message.id === id);
}

/** Rolls someone else's check again. The helper only pays once that has worked. */
async function helpWithCheck({ actor, name }, message, use) {
  const failed = () => warn("HelpFailed", { name: message.speaker.alias });
  if ( !use ) return failed(); // The check changed while the dialog was open.
  const { cost } = ABILITY_USES[use];
  const { storyPoints } = actor.system;
  if ( changeStoryPoints(storyPoints, -cost) === null ) {
    return ui.notifications.warn(game.i18n.format("TROUBLESHOOTERS.Check.NotEnoughStoryPoints", { name: actor.name, cost, points: storyPoints }));
  }
  const data = { message: message.id, use, ability: name };
  const user = message.author?.active ? message.author : game.users.activeGM;
  const done = message.isOwner ? await onHelpQuery(data)
    : await user?.query(HELP_QUERY, data, { timeout: 10000 }).catch(() => false);
  if ( !done ) return failed();
  await actor.update({ "system.storyPoints": changeStoryPoints(actor.system.storyPoints, -cost) ?? 0 });
}

/**
 * Handles HELP_QUERY on the client that may change the card.
 * @param {{message: string, use: string, ability: string}} data
 * @returns {Promise<boolean>}  Whether the check was rolled again.
 */
export async function onHelpQuery({ message: id, use, ability }) {
  const message = game.messages.get(id);
  if ( !message?.isOwner || !ABILITY_USES[use]?.friend || !openUses(message, [use]).length ) return false;
  return !!(await applyAbility(message, use, ability));
}

/** Dropping a character's Ability on the macro bar makes a macro that uses it, instead of Foundry's, which opens it. */
export function onHotbarDrop(_hotbar, { type, uuid }, slot) {
  const item = type === "Item" ? fromUuidSync(uuid, { strict: false }) : null;
  if ( (item?.type !== "ability") || !item.actor ) return;
  Macro.implementation.create({
    name: item.name, type: "script", img: item.img, command: `(await fromUuid("${uuid}"))?.system.use();`
  }).then(macro => macro && game.user.assignHotbarMacro(macro, slot));
  return false;
}
