import { beforeEach, describe, expect, it, vi } from "vitest";
import { conditionCount, onChangeExhausted, sleepWell, stepCondition } from "../../module/conditions.mjs";

describe("condition counters", () => {
  let actor;

  /** An effect with a stored count, or without one as when the icon is clicked on the token. */
  const give = (id, count) => {
    const effect = { statuses: new Set([id]), getFlag: () => count, setFlag: vi.fn() };
    actor.effects = [effect];
    actor.statuses = new Set([id]);
    return effect;
  };

  beforeEach(() => {
    actor = { statuses: new Set(), effects: [], system: { vitality: { max: 3 } },
      toggleStatusEffect: vi.fn(), update: vi.fn() };
  });

  it("counts an icon set on the token as one", () => {
    expect(conditionCount(actor, "exhausted")).toBe(0);
    give("exhausted");
    expect(conditionCount(actor, "exhausted")).toBe(1);
  });

  it("adds the first and removes the last through the token icon", async () => {
    await stepCondition(actor, "exhausted", 1);
    expect(actor.toggleStatusEffect).toHaveBeenLastCalledWith("exhausted", { active: true });
    give("exhausted");
    await stepCondition(actor, "exhausted", -1);
    expect(actor.toggleStatusEffect).toHaveBeenLastCalledWith("exhausted", { active: false });
  });

  it("stores the count in between and stops at 3", async () => {
    const effect = give("intoxicated", 2);
    await stepCondition(actor, "intoxicated", 1);
    expect(effect.setFlag).toHaveBeenCalledWith("troubleshooters", "count", 3);
    const full = give("intoxicated", 3);
    await stepCondition(actor, "intoxicated", 1);
    expect(full.setFlag).not.toHaveBeenCalled();
  });

  it("doesn't restore Vitality when an Exhausted is dropped", async () => {
    give("exhausted", 2);
    await stepCondition(actor, "exhausted", -1);
    expect(actor.update).not.toHaveBeenCalled();
  });

  it("drops one of each and restores Vitality after a good night's sleep", async () => {
    const effect = give("exhausted", 3);
    await sleepWell(actor);
    expect(effect.setFlag).toHaveBeenCalledWith("troubleshooters", "count", 2);
    expect(actor.update).toHaveBeenCalledExactlyOnceWith({ "system.vitality.value": 3 });
  });

  it("saves the Vitality an Exhausted lowered, once and for Cast Characters only", () => {
    vi.stubGlobal("game", { user: { id: "me" } });
    actor.system.vitality.value = 2;
    const exhausted = { parent: actor, statuses: new Set(["exhausted"]) };
    onChangeExhausted(exhausted, {}, "someone else");
    onChangeExhausted({ ...exhausted, statuses: new Set(["intoxicated"]) }, {}, "me");
    onChangeExhausted(exhausted, {}, "me");
    expect(actor.update).not.toHaveBeenCalled();
    actor.type = "cast";
    onChangeExhausted(exhausted, {}, {}, "me");
    expect(actor.update).toHaveBeenCalledExactlyOnceWith({ "system.vitality.value": 2 });
  });
});
