/** Build the Foundry installer and its external manifest from the same bytes. */
import { globSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { zipSync } from "fflate";

const root = join(import.meta.dirname, "..");
const read = file => readFileSync(join(root, file));
const sources = ["LICENSE", "README.md", "lang/*.json", "module/**/*.mjs", "styles/**/*.css", "templates/**/*.hbs"];

/**
 * @param {string} tag  Release tag, e.g. v0.5.0
 * @param {string} [repository]  GitHub owner/repository, including for forks.
 */
export function buildPackage(tag, repository) {
  const match = /^v?(\d+\.\d+\.\d+(?:-[a-zA-Z0-9]+(?:[.-][a-zA-Z0-9]+)*)?)$/.exec(tag);
  if ( !match ) throw new Error("Expected a release tag such as v0.5.0");
  const system = JSON.parse(read("system.json"));
  const filename = `${system.id}.zip`;
  const url = repository ? `https://github.com/${repository}` : system.url;
  system.version = match[1];
  system.url = url;
  system.manifest = `${url}/releases/latest/download/system.json`;
  system.download = `${url}/releases/download/${tag}/${filename}`;

  const manifest = Buffer.from(JSON.stringify(system, null, 2) + "\n");
  const files = { "system.json": manifest };
  for ( const file of globSync(sources, { cwd: root }).sort() ) {
    files[file.replaceAll("\\", "/")] = read(file);
  }
  // ZIP timestamps are local time. Use the same date for every checkout.
  const archive = zipSync(files, { mtime: new Date(2000, 0, 1) });
  return { filename, manifest, archive };
}

if ( import.meta.main ) {
  const { filename, manifest, archive } = buildPackage(process.argv[2], process.env.GITHUB_REPOSITORY);
  const dist = join(root, "dist");
  mkdirSync(dist, { recursive: true });
  writeFileSync(join(dist, filename), archive);
  writeFileSync(join(dist, "system.json"), manifest);
  console.log(`Built dist/${filename} and dist/system.json`);
}
