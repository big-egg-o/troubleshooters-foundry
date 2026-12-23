import { readFileSync } from "node:fs";
import { dirname, posix } from "node:path";
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { buildPackage } from "../../scripts/package.mjs";

describe("Foundry installer", () => {
  const { filename, archive, manifest } = buildPackage("v1.2.3", "owner/system");
  const files = unzipSync(archive);
  const system = JSON.parse(manifest);

  it("ships the same versioned manifest inside and outside the zip", () => {
    expect(filename).toBe("troubleshooters.zip");
    expect(strFromU8(files["system.json"])).toBe(manifest.toString());
    expect(system.version).toBe("1.2.3");
    expect(system.download).toBe("https://github.com/owner/system/releases/download/v1.2.3/troubleshooters.zip");
    expect(system.manifest).toBe("https://github.com/owner/system/releases/latest/download/system.json");
    expect(JSON.parse(readFileSync("system.json")).version).toBe("0.0.0");
  });

  it("includes every runtime entry, imported module, template and partial", () => {
    const required = ["LICENSE", "README.md", ...system.esmodules,
      ...system.styles.map(style => style.src), ...system.languages.map(lang => lang.path)];
    for ( const [path, bytes] of Object.entries(files) ) {
      if ( !/\.(mjs|hbs)$/.test(path) ) continue;
      const source = strFromU8(bytes);
      for ( const [, file] of source.matchAll(/from ["'](\.[^"']+\.mjs)["']/g) ) {
        required.push(posix.join(dirname(path), file));
      }
      for ( const [, file] of source.matchAll(/systems\/troubleshooters\/(templates\/[\w-]+\.hbs)/g) ) required.push(file);
    }
    for ( const file of required ) expect(files[file], file).toBeDefined();
    for ( const file of Object.keys(files) ) {
      expect(file).toMatch(/^(system\.json|LICENSE|README\.md|lang\/.+\.json|module\/.+\.mjs|styles\/.+\.css|templates\/.+\.hbs)$/);
    }
  });

  it("builds byte-identical installers for the same tag and repository", () => {
    const rebuilt = buildPackage("v1.2.3", "owner/system");
    expect(Buffer.from(archive).equals(rebuilt.archive)).toBe(true);
  });

  it("accepts bare versions and rejects malformed release tags", () => {
    expect(JSON.parse(buildPackage("1.2.3").manifest).version).toBe("1.2.3");
    for ( const tag of ["", "latest", "v1.2", "../v1.2.3", "v1.2.3/extra"] ) {
      expect(() => buildPackage(tag)).toThrow(/release tag/);
    }
  });
});
