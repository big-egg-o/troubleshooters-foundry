import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const LANG_DIR = join(import.meta.dirname, "..", "..", "lang");

/**
 * Lists every key path of a nested translation object, e.g. "TROUBLESHOOTERS.Skill.Alertness".
 * @param {object} obj
 * @param {string} [prefix]
 * @returns {string[]}
 */
function keyPaths(obj, prefix = "") {
  return Object.entries(obj).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return (value && (typeof value === "object")) ? keyPaths(value, path) : [path];
  });
}

const read = file => JSON.parse(readFileSync(join(LANG_DIR, file), "utf8"));
const baseKeys = keyPaths(read("en.json")).sort();
const others = readdirSync(LANG_DIR).filter(f => f.endsWith(".json") && (f !== "en.json"));

describe("language files", () => {
  it.each(others)("%s has the same keys as en.json", file => {
    expect(keyPaths(read(file)).sort()).toEqual(baseKeys);
  });
  it("en.json parses", () => expect(Array.isArray(baseKeys)).toBe(true));
});
