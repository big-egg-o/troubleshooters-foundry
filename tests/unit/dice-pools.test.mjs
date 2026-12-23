import { describe, expect, it } from "vitest";
import { diceFromText, poolFormula } from "../../module/rules/dice-pools.mjs";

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

describe("diceFromText", () => {
  it("reads the dice count from damage written as text", () => {
    expect(diceFromText("4dX")).toBe(4);
    expect(diceFromText(" 7dx")).toBe(7);
  });
  it("keeps the count within 1 and 12", () => {
    expect(diceFromText("15dX")).toBe(12);
    expect(diceFromText("0dX")).toBe(1);
  });
  it("gives null when there is no number", () => {
    expect(diceFromText("")).toBeNull();
    expect(diceFromText("dX")).toBeNull();
  });
});
