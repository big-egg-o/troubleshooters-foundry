// @vitest-environment happy-dom
/* global ChatMessage, document, foundry, game */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { localize, messages, rollTotals } from "../helpers/foundry.mjs";

const { onHelpQuery, onHotbarDrop, useAbility } = await import("../../module/abilities.mjs");
const { onRenderChatMessage } = await import("../../module/dice/task-check.mjs");

const warn = vi.fn();
const wait = vi.fn();
let sam, kim;

const cast = (name, storyPoints) => ({ name, type: "cast", isOwner: true, statuses: new Set(), update: vi.fn(), getFlag: vi.fn(),
  setFlag: vi.fn(), itemTypes: { complication: [] }, system: { storyPoints, skills: { willpower: { value: 55 } } } });

const ability = (actor, name, uses, learned = true) => ({ actor, name, system: { learned, uses: new Set(uses), notes: `About ${name}` } });

/** A check card in the chat log. Updates change its check, as in Foundry. */
function card(actor, check, changes) {
  const flags = { check: { label: "Charm", kind: "other", skill: 45, pips: 0, roll: 73, flipped: null, storyPoints: true, ...check } };
  const message = { id: `m${messages.contents.length}`, flags: { troubleshooters: flags }, speaker: { actor, alias: actor.name },
    isContentVisible: true, isOwner: true, author: { active: true, query: vi.fn(async () => true) }, getFlag: (_scope, key) => flags[key],
    update: vi.fn(async data => {
      flags.check = data["flags.troubleshooters.check"];
      message.content = data.content;
      return message;
    }), ...changes };
  messages.contents.push(message);
  return message;
}

/** The Ability buttons of a card, wired like in the chat. */
function buttons(message) {
  const html = document.createElement("div");
  html.innerHTML = message.content;
  onRenderChatMessage(message, html);
  return [...html.querySelectorAll("[data-action='applyAbility']")];
}

beforeEach(() => {
  sam = cast("Sam", 5);
  kim = cast("Kim", 5);
  game.actors = [sam, kim];
  game.users = { activeGM: null };
  foundry.applications.api.DialogV2.wait = wait;
  vi.stubGlobal("ChatMessage", { ...ChatMessage, getSpeakerActor: speaker => speaker.actor });
  vi.stubGlobal("ui", { notifications: { warn }, chat: { activate: vi.fn(), updateMessage: vi.fn(), element: document.createElement("div") } });
});

describe("using an Ability", () => {
  it("puts named buttons with the notes on the character's own newest check", async () => {
    const old = card(sam);
    const own = card(sam);
    const other = card(kim);
    await useAbility(ability(sam, "Empathy", ["flip", "reroll"]));
    await useAbility(ability(sam, "Empathy", ["flip", "reroll"]));
    expect(buttons(own).map(button => [button.textContent, button.dataset.tooltipText]))
      .toEqual([["1 SP (Empathy)", "About Empathy"], ["2 SP (Empathy)", "About Empathy"]]);
    expect(old.update).not.toHaveBeenCalled();
    expect(other.update).not.toHaveBeenCalled();
    expect(sam.update).not.toHaveBeenCalled();
  });

  it.each([["flip", 4, { flipped: 37 }], ["success", 3, { succeeded: "Gift", flipped: null }], ["focused", 4, { roll: 12, label: "Willpower", pips: 2 }]])(
    "pays for %s and changes the check", async (use, left, result) => {
      rollTotals(12);
      const own = card(sam);
      await useAbility(ability(sam, "Gift", [use]));
      buttons(own)[0].click();
      await vi.waitFor(() => expect(own.update).toHaveBeenCalledTimes(2), { interval: 5 });
      expect(sam.update).toHaveBeenCalledWith({ "system.storyPoints": left });
      expect(own.getFlag("", "check")).toMatchObject(result);
      expect(buttons(own)).toHaveLength(0);
    });

  it.each([
    ["an Ability that isn't learned", ["flip"], false, {}, {}, "NotLearned"],
    ["an Ability without a use", [], true, {}, {}, "NoUses"],
    ["a check it can't help", ["flip"], true, { roll: 75 }, {}, "NoCheck"],
    ["a card the player may not change", ["flip"], true, {}, { isOwner: false }, "NoCheck"]
  ])("only warns for %s", async (_name, uses, learned, check, changes, key) => {
    const own = card(sam, check, changes);
    await useAbility(ability(sam, "Gift", uses, learned));
    expect(warn).toHaveBeenCalledExactlyOnceWith(localize(`TROUBLESHOOTERS.Ability.${key}`).replace("{name}", "Gift"));
    expect(own.update).not.toHaveBeenCalled();
  });

  it("leaves an attack alone once its damage is rolled (D-017)", async () => {
    const own = card(sam, { attack: { defences: [] } });
    messages.contents.push({ id: "damage", flags: { troubleshooters: { pool: { target: { attackId: own.id } } } }, getFlag: vi.fn() });
    await useAbility(ability(sam, "Gift", ["flip"]));
    expect(warn).toHaveBeenCalledOnce();
  });
});

describe("helping someone else", () => {
  const cheerful = () => ability(sam, "Cheerful", ["flip", "helpReroll"]);

  it("asks the card's author to reroll, and then takes the helper's points", async () => {
    const other = card(kim, {}, { isOwner: false });
    wait.mockResolvedValue(other.id);
    await useAbility(cheerful());
    expect(wait.mock.calls[0][0].buttons.map(({ label }) => label)).toEqual(["Kim: Charm, rolled 73"]);
    expect(other.author.query).toHaveBeenCalledExactlyOnceWith(expect.any(String),
      { message: other.id, use: "helpReroll", ability: "Cheerful" }, expect.anything());
    expect(sam.update).toHaveBeenCalledExactlyOnceWith({ "system.storyPoints": 3 });
  });

  it.each([["the dialog is closed", null, true, 5, 0], ["the reroll fails", "m0", false, 5, 1], ["the helper can't pay", "m0", true, 1, 1]])(
    "costs nothing if %s", async (_name, choice, done, points, warnings) => {
      const other = card(kim, {}, { isOwner: false });
      other.author.query.mockResolvedValue(done);
      wait.mockResolvedValue(choice);
      sam.system.storyPoints = points;
      await useAbility(cheerful());
      expect(sam.update).not.toHaveBeenCalled();
      expect(warn).toHaveBeenCalledTimes(warnings);
    });

  it("rolls the check again for free on the author's side, once", async () => {
    rollTotals(12);
    const other = card(kim);
    const data = { message: other.id, use: "helpFocused", ability: "Focused" };
    expect(await onHelpQuery({ ...data, use: "focused" })).toBe(false);
    expect(await onHelpQuery(data)).toBe(true);
    expect(other.getFlag("", "check")).toMatchObject({ roll: 12, skill: 55, pips: 2, rerolled: 73 });
    expect(other.content).toContain("Rerolled thanks to Focused.");
    expect(kim.update).not.toHaveBeenCalledWith({ "system.storyPoints": expect.anything() });
    expect(await onHelpQuery(data)).toBe(false);
  });
});

it("makes a macro only for a character's Ability on the macro bar", async () => {
  const macro = {};
  const make = vi.fn(async () => macro);
  vi.stubGlobal("Macro", { implementation: { create: make } });
  game.user.assignHotbarMacro = vi.fn();
  vi.stubGlobal("fromUuidSync", uuid => ({ a: { type: "ability", name: "Gift", actor: sam }, b: { type: "ability" }, c: { type: "gearKit", actor: sam } })[uuid]);
  for ( const uuid of ["b", "c"] ) expect(onHotbarDrop(null, { type: "Item", uuid }, 1)).toBeUndefined();
  expect(onHotbarDrop(null, { type: "Macro", uuid: "a" }, 1)).toBeUndefined();
  expect(onHotbarDrop(null, { type: "Item", uuid: "a" }, 3)).toBe(false);
  await vi.waitFor(() => expect(game.user.assignHotbarMacro).toHaveBeenCalledExactlyOnceWith(macro, 3), { interval: 5 });
  expect(make).toHaveBeenCalledOnce();
});
