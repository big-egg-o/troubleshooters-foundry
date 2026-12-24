import { beforeEach, describe, expect, it, vi } from "vitest";
import { conditionCount, stepCondition } from "../../module/conditions.mjs";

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
    actor = { statuses: new Set(), effects: [], inCombat: false, system: { vitality: { max: 3 } },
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

  it("restores Vitality when an Exhausted is dropped outside a fight only", async () => {
    give("exhausted", 1);
    await stepCondition(actor, "exhausted", 1);
    give("intoxicated", 2);
    await stepCondition(actor, "intoxicated", -1);
    give("exhausted", 2);
    actor.inCombat = true;
    await stepCondition(actor, "exhausted", -1);
    expect(actor.update).not.toHaveBeenCalled();
    actor.inCombat = false;
    await stepCondition(actor, "exhausted", -1);
    expect(actor.update).toHaveBeenCalledWith({ "system.vitality.value": 3 });
  });
});
