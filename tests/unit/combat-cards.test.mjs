// @vitest-environment happy-dom
/* global document, game */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { create, input, localize, messages, settings, user, wait } from "../helpers/foundry.mjs";
import { rollTaskCheck } from "../../module/dice/task-check.mjs";
import { onRenderPoolMessage } from "../../module/dice/vitality.mjs";
import { onChangeActiveEffect, onChangeChatMessage, onRenderAttackMessage } from "../../module/dice/attack.mjs";

const warn = vi.fn();
const refresh = vi.fn();
const owner = { id: "player" };
const target = { uuid: "Scene.test.Token.defender", name: "Sam", attackId: "attack" };

function actor(name = "Sam") {
  return {
    uuid: `Actor.${name}`, name, type: "cast", statuses: new Set(), isOwner: true,
    testUserPermission: (author, permission) => (author === owner) && (permission === "OWNER"),
    update: vi.fn(), toggleStatusEffect: vi.fn(),
    system: { protection: 0, vitality: { value: 3, max: 5 }, skills: { melee: { value: 45 }, agility: { value: 35 } } }
  };
}

function card(id, flags) {
  const message = {
    id, flags: { troubleshooters: flags }, isContentVisible: true, isOwner: true, author: owner,
    speaker: { alias: "Lee" }, getFlag: (_scope, key) => flags[key], setFlag: vi.fn()
  };
  messages.contents.push(message);
  return message;
}

function render(message) {
  const html = document.createElement("div");
  html.innerHTML = '<div class="message-content"><div class="tt-check-title"></div><div class="tt-flip"></div></div>';
  onRenderPoolMessage(message, html);
  onRenderAttackMessage(message, html);
  return html;
}

async function apply(message) {
  const button = render(message).querySelector("button:last-child");
  expect(button.disabled).toBe(false);
  button.click();
  await vi.waitFor(() => expect(button.disabled).toBe(false), { interval: 5 });
}

let defender;
beforeEach(() => {
  defender = actor();
  vi.stubGlobal("ui", { notifications: { warn }, chat: { updateMessage: refresh } });
  vi.stubGlobal("fromUuidSync", uuid => uuid === target.uuid ? { actor: defender } : undefined);
  vi.stubGlobal("CONFIG", { specialStatusEffects: { DEFEATED: "dead" } });
});

describe("damage decisions", () => {
  it.each([["outCold", "Out Cold"], ["dead", "dies"]])("previews and applies %s when Vitality reaches zero", async (status, text) => {
    if ( status === "dead" ) defender.statuses.add("mortalPeril");
    const damage = card("damage", { pool: { kind: "damage", points: 6, target } });
    wait.mockResolvedValueOnce("loss");
    await apply(damage);
    const { buttons } = wait.mock.calls[0][0];
    expect(buttons[0].label).toContain("3 → 0/5");
    expect(buttons[0].label).toContain(text);
    expect(buttons.map(({ action }) => action)).toEqual(status === "dead" ? ["loss", "wounded"] : ["loss", "wounded", "mortalPeril"]);
    expect(defender.update).toHaveBeenCalledWith({ "system.vitality.value": 0 });
    expect(defender.toggleStatusEffect).toHaveBeenCalledWith(status, { active: true });
    expect(damage.setFlag).toHaveBeenCalledWith("troubleshooters", "pool.applied", true);
    expect(create.mock.calls[0][0].content).toContain("loses 3 Vitality");
  });

  it("offers and applies the Condition of a Paralytic weapon", async () => {
    const damage = card("damage", { pool: { kind: "damage", points: 1, target, tagIds: ["paralytic"] } });
    wait.mockResolvedValueOnce("stunned");
    await apply(damage);
    expect(wait.mock.calls[0][0].buttons.map(({ action }) => action)).toEqual(["loss", "stunned", "paralysed"]);
    expect(defender.toggleStatusEffect).toHaveBeenCalledExactlyOnceWith("stunned", { active: true });
    expect(create.mock.calls[0][0].content).toContain("takes the Stunned Condition");
  });

  it("asks only the targets with a choice, and changes nobody if one of them is dismissed", async () => {
    const mook = actor("Mook");
    mook.type = "directorCharacter";
    mook.system.kind = "mook";
    const other = actor("Alex");
    user.targets = new Set([{ actor: mook }, { actor: other }, { actor: defender }, { actor: defender }]);
    const damage = card("damage", { pool: { kind: "damage", points: 3 } });
    wait.mockResolvedValueOnce("loss").mockResolvedValueOnce(null);
    await apply(damage);
    for ( const { update } of [mook, other, defender] ) expect(update).not.toHaveBeenCalled();
    wait.mockClear();
    wait.mockResolvedValueOnce("loss").mockResolvedValueOnce("wounded");
    await apply(damage);
    expect(wait.mock.calls.map(([{ window }]) => window.title)).toEqual(["Apply damage to Alex", "Apply damage to Sam"]);
    expect(wait.mock.calls[1][0].buttons[1].label).toBe("Wounded · Vitality stays at 3/5");
    for ( const { update } of [mook, other] ) expect(update).toHaveBeenCalledWith({ "system.vitality.value": 0 });
    expect(defender.update).not.toHaveBeenCalled();
    expect(defender.toggleStatusEffect).toHaveBeenCalledExactlyOnceWith("wounded", { active: true });
  });

  it.each(["condition", "vitality", "reroll", "permissions"])("rejects a stale group before the first write (%s)", async change => {
    const other = actor("Alex");
    user.targets = new Set([{ actor: other }, { actor: defender }]);
    const pool = { kind: "damage", points: 2 };
    const damage = card("damage", { pool });
    wait.mockResolvedValueOnce("loss").mockImplementationOnce(() => {
      if ( change === "condition" ) defender.statuses.add("wounded");
      if ( change === "vitality" ) defender.system.vitality.value = 1;
      if ( change === "reroll" ) pool.rerolled = true;
      if ( change === "permissions" ) defender.isOwner = false;
      return "wounded";
    });
    await apply(damage);
    expect(warn).toHaveBeenCalledOnce();
    expect(other.update).not.toHaveBeenCalled();
    expect(defender.toggleStatusEffect).not.toHaveBeenCalled();
    expect(damage.setFlag).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it("reuses the first Soak roll after cancellation, including when it scored zero", async () => {
    defender.system.protection = 1;
    const damage = card("damage", { pool: { kind: "damage", points: 2, target } });
    const post = vi.fn(({ flags }) => card("soak", flags.troubleshooters));
    vi.stubGlobal("Roll", class { evaluate() { return { total: 0, toMessage: post }; } });
    wait.mockResolvedValueOnce(null).mockResolvedValueOnce("loss");
    await apply(damage);
    expect(defender.update).not.toHaveBeenCalled();
    expect(damage.setFlag).not.toHaveBeenCalled();
    await apply(damage);
    expect(post).toHaveBeenCalledOnce();
    expect(defender.update).toHaveBeenCalledWith({ "system.vitality.value": 1 });
  });

  it("waits for the Soak dice of Dice So Nice before using the result", async () => {
    defender.system.protection = 1;
    vi.stubGlobal("Roll", class { evaluate() { return { total: 1, toMessage: ({ flags }) => card("soak", flags.troubleshooters) }; } });
    const damage = card("damage", { pool: { kind: "damage", points: 1, target } });
    let landed = false;
    game.dice3d = { waitFor3DAnimationByMessageID: vi.fn(async () => {
      await new Promise(resolve => setTimeout(resolve, 10));
      landed = damage.setFlag.mock.calls.length === 0;
    }) };
    await apply(damage);
    expect(game.dice3d.waitFor3DAnimationByMessageID).toHaveBeenCalledExactlyOnceWith("soak");
    expect(landed).toBe(true);
    expect(damage.setFlag).toHaveBeenCalledOnce();
  });

  it("soaks with 1 more die for each Intoxicated", async () => {
    defender.statuses.add("intoxicated");
    defender.effects = [{ statuses: new Set(["intoxicated"]), getFlag: () => 2 }];
    const damage = card("damage", { pool: { kind: "damage", points: 1, target } });
    const post = vi.fn(({ flags }) => card("soak", flags.troubleshooters));
    vi.stubGlobal("Roll", class { evaluate() { return { total: 1, toMessage: post }; } });
    await apply(damage);
    expect(post.mock.calls[0][0].flags.troubleshooters.pool.dice).toBe(2);
  });

  it("does not reuse another actor's, hit's or hidden Soak result", async () => {
    defender.system.protection = 1;
    const damage = card("damage", { pool: { kind: "damage", points: 1, target } });
    const soak = { kind: "soak", dice: 1, points: 0 };
    const prior = (id, roll, actor) => card(id, { pool: { ...soak, soakFor: { roll, actor } } });
    prior("another", "damage", "Actor.Alex");
    prior("earlier", "old", defender.uuid);
    prior("private", "damage", defender.uuid).isContentVisible = false;
    const post = vi.fn(({ flags }) => card("soak", flags.troubleshooters));
    vi.stubGlobal("Roll", class { evaluate() { return { total: 1, toMessage: post }; } });
    await apply(damage);
    expect(post).toHaveBeenCalledOnce();
    expect(wait).not.toHaveBeenCalled();
    expect(create.mock.calls[0][0].content).toContain("loses 0 Vitality");
  });
});

describe("linked combat messages", () => {
  it("offers defence scores to the defender and shows the adjusted damage pool after a hit", () => {
    const attack = { target: target.uuid, name: "Sam", damage: 3, defences: ["melee", "agility"] };
    const hit = card("attack", { check: { roll: 47, skill: 65, attack, weapon: { tagIds: ["cutting"] } } });
    expect(render(hit).querySelector("fieldset").textContent).toContain("Melee (45%)");
    for ( const [id, name] of [["outCold", "Out Cold"], ["intoxicated", "Intoxicated"], ["paralysed", "Paralysed"]] ) {
      defender.statuses = new Set([id]);
      const group = render(hit).querySelector("fieldset");
      expect(Array.from(group.querySelectorAll("button"), button => button.textContent)).toEqual(["No defence"]);
      expect(group.textContent).toContain(`Sam is ${name}`);
    }
    defender.isOwner = false;
    expect(render(hit).querySelector("fieldset")).toBeNull();
    const noDefence = card("defence", { defenceOf: "attack" });
    expect(render(noDefence).querySelector("button").getAttribute("aria-label")).toBe("Roll damage · 4dX against Sam");
    attack.extraDice = 2;
    expect(render(noDefence).querySelector("button").getAttribute("aria-label")).toBe("Roll damage · 6dX against Sam");
  });

  it("offers a defence against a miss only after a Flip makes it a hit, or without smart buttons", () => {
    const check = { roll: 71, skill: 65, attack: { target: target.uuid, name: "Sam", defences: ["melee"] } };
    const missed = card("attack", { check });
    expect(render(missed).querySelector(".tt-defence")).toBeNull();
    expect(render(missed).textContent).toContain("Lee misses Sam.");
    settings.smartButtons = false;
    expect(render(missed).querySelector(".tt-defence")).not.toBeNull();
    settings.smartButtons = true;
    check.flipped = 17;
    expect(render(missed).querySelector(".tt-defence")).not.toBeNull();
  });

  it("offers Agility only In Cover, unless smart buttons are off, and explains why", () => {
    const attack = { target: target.uuid, name: "Sam", defences: ["melee", "agility"] };
    const hit = card("attack", { check: { roll: 47, skill: 65, attack } });
    const buttons = () => Array.from(render(hit).querySelectorAll("button"), button => button.textContent);
    expect(buttons()).toEqual(["Melee (45%)", "No defence"]);
    expect(render(hit).querySelector("details").textContent).toContain("In Cover");
    settings.smartButtons = false;
    expect(buttons()).toEqual(["Melee (45%)", "Agility (35%)", "No defence"]);
    settings.smartButtons = true;
    defender.statuses.add("inCover");
    expect(buttons()).toEqual(["Melee (45%)", "Agility (35%)", "No defence"]);
  });

  it("shows a Director Character's tags to the Director only", () => {
    Object.assign(defender, { type: "directorCharacter" });
    defender.system.tags = "Counter-attack <2>";
    const hit = card("attack", { check: { roll: 47, skill: 65, attack: { target: target.uuid, name: "Sam", defences: [] } } });
    expect(render(hit).textContent).not.toContain("Counter-attack");
    user.isGM = true;
    expect(render(hit).textContent).toContain("Tags of Sam: Counter-attack <2>");
  });

  it("does not roll a second defence when another client resolved the attack during the dialog", async () => {
    card("attack", { check: { attack: { target: target.uuid } } });
    defender.getFlag = vi.fn();
    input.mockImplementationOnce(() => {
      card("other", { defenceOf: "attack" });
      return { difficulty: "0" };
    });
    const check = await rollTaskCheck(defender, { label: "Melee", skill: 45, defenceOf: "attack" });
    expect(check).toBeNull();
    expect(warn).toHaveBeenCalledOnce();
    expect(create).not.toHaveBeenCalled();
  });

  it("recognizes a defender's application without editing the attacker's roll and unlocks Recovery", async () => {
    const attack = { target: target.uuid, name: "Sam", damage: 3, defences: ["melee"] };
    const hit = card("attack", { check: { roll: 47, skill: 65, attack } });
    const defence = card("defence", { defenceOf: "attack", check: { roll: 22, skill: 45 } });
    const damage = card("damage", { pool: { kind: "damage", points: 2, target } });
    damage.isOwner = false;
    expect(render(defence).querySelector("button")).toBeNull();
    wait.mockResolvedValueOnce("loss");
    await apply(damage);
    expect(damage.setFlag).not.toHaveBeenCalled();
    const summary = card("summary", create.mock.calls[0][0].flags.troubleshooters);
    onChangeChatMessage(summary);
    for ( const message of [damage, hit, defence] ) expect(refresh).toHaveBeenCalledWith(message);
    expect(render(damage).querySelector("button").disabled).toBe(true);
    expect(render(defence).querySelector("button").textContent).toBe(localize("TROUBLESHOOTERS.Attack.KarmaRecovery"));
    summary.author = { id: "unrelated" };
    expect(render(damage).querySelector("button").disabled).toBe(false);
    expect(render(defence).querySelector("button")).toBeNull();
  });

  it("settles both sides on damage and waits for the applied reroll before offering Recovery", () => {
    const attack = { target: target.uuid, name: "Sam", defences: ["melee"] };
    const hit = card("attack", { check: { roll: 47, skill: 65, attack } });
    const defence = card("defence", { defenceOf: "attack", check: { roll: 22, skill: 45 } });
    expect(render(hit).querySelector(".tt-flip")).not.toBeNull();
    card("damage", { pool: { target, rerolled: true } });
    for ( const message of [hit, defence] ) expect(render(message).querySelector(".tt-flip")).toBeNull();
    expect(render(defence).querySelector("button")).toBeNull();
    card("reroll", { pool: { target, applied: true } });
    expect(render(defence).querySelector("button").textContent).toBe(localize("TROUBLESHOOTERS.Attack.KarmaRecovery"));
  });

  it("names the character after a Good Karma knock-out instead of offering damage", async () => {
    Object.assign(defender, { type: "directorCharacter" });
    defender.system.kind = "mook";
    const hit = card("attack", { check: { roll: 55, skill: 65, attack: { target: target.uuid, name: "Sam", damage: 3, defences: [] } } });
    const buttons = () => Array.from(render(hit).querySelectorAll("button"), button => button.textContent);
    expect(buttons()).toEqual(["Good Karma: Sam is Out Cold", "Roll damage · 3dX"]);
    hit.flags.troubleshooters.knockedOut = true;
    expect(buttons()).toEqual([]);
    expect(render(hit).textContent).toContain("Sam is Out Cold.");
  });

  it("refreshes the attack when its defence or damage is deleted, and offers the defence again", async () => {
    const attack = { target: target.uuid, name: "Sam", damage: 3, defences: ["melee"] };
    const hit = card("attack", { check: { roll: 47, skill: 65, attack } });
    for ( const flags of [{ defenceOf: "attack" }, { pool: { kind: "damage", points: 2, target } }] ) {
      refresh.mockClear();
      const deleted = card("deleted", flags);
      messages.contents.pop();
      await onChangeChatMessage(deleted);
      expect(refresh).toHaveBeenCalledExactlyOnceWith(hit);
    }
    expect(render(hit).querySelector(".tt-defence")).not.toBeNull();
  });

  it.each(["outCold", "intoxicated", "paralysed", "inCover"])("refreshes only the target's open attacks when %s is added or removed", id => {
    const attack = { target: target.uuid, name: "Sam", defences: ["melee"] };
    card("defended", { check: { attack } });
    card("defence", { defenceOf: "defended" });
    card("elsewhere", { check: { attack: { ...attack, target: "Scene.test.Token.other" } } });
    const open = card("open", { check: { attack } });
    onChangeActiveEffect({ parent: defender, statuses: new Set(["prone"]) });
    expect(refresh).not.toHaveBeenCalled();
    onChangeActiveEffect({ parent: defender, statuses: new Set([id]) });
    expect(refresh).toHaveBeenCalledExactlyOnceWith(open);
  });

  it("scrolls down again after a linked card grows, unless the player is reading older messages", async () => {
    const chat = { updateMessage: refresh, isAtBottom: true, scrollBottom: vi.fn() };
    vi.stubGlobal("ui", { chat });
    card("attack", { check: { attack: { target: target.uuid } } });
    const damage = card("damage", { pool: { kind: "damage", points: 2, target } });
    await onChangeChatMessage(damage);
    expect(chat.scrollBottom).toHaveBeenCalledOnce();
    chat.isAtBottom = false;
    await onChangeChatMessage(damage);
    expect(chat.scrollBottom).toHaveBeenCalledOnce();
  });

  it("gives a Recovery roll to whoever rolled, even while they target an enemy", async () => {
    const enemy = { ...actor("Mook"), isOwner: false };
    user.targets = new Set([{ actor: enemy }]);
    vi.stubGlobal("ChatMessage", { create, getSpeakerActor: () => defender });
    const recovery = card("recovery", { pool: { kind: "recovery", points: 1 } });
    await apply(recovery);
    expect(defender.update).toHaveBeenCalledExactlyOnceWith({ "system.vitality.value": 4 });
    expect(enemy.update).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
    defender.isOwner = false;
    expect(render(recovery).querySelector("button")).toBeNull();
  });

  it("refuses a previously rolled Recovery if the target is now Out Cold", async () => {
    const recovery = card("recovery", { pool: { kind: "recovery", points: 2, target } });
    defender.statuses.add("outCold");
    await apply(recovery);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("Out Cold"));
    expect(defender.update).not.toHaveBeenCalled();
    expect(recovery.setFlag).not.toHaveBeenCalled();
  });
});
