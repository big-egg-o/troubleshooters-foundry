import { describe, expect, it } from "vitest";
import { poolFormula } from "../../module/rules/dice-pools.mjs";

describe("poolFormula", () => {
  it("explodes damage on 6 and counts 4–6", () => {
    expect(poolFormula("damage", 5)).toBe("5d6x6cs>=4");
  });

  it("does not explode soak or recovery", () => {
    expect(poolFormula("soak", 2)).toBe("2d6cs>=4");
    expect(poolFormula("recovery", 1)).toBe("1d6cs>=4");
  });

  it("rejects an unknown kind or a pool without dice", () => {
    expect(() => poolFormula("initiative", 2)).toThrow(RangeError);
    expect(() => poolFormula("damage", 0)).toThrow(RangeError);
    expect(() => poolFormula("damage", 1.5)).toThrow(RangeError);
  });
});
