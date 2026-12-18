import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { publicAssets } from "../v2/card-game/public-assets.mjs";

// The browser loads the game from the files the server lists in
// public-assets.mjs. A module the game imports but the list leaves out
// stops the game from starting, so follow every relative import from the
// served modules and check each one is served too.
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../v2/card-game");
const served = new Set(publicAssets.map(({ file }) => file));
const IMPORT = /(?:\bimport\s+(?:[^"'`;]*?\s+from\s+)?|\bexport\s+[^"'`;]*?\s+from\s+|\bimport\s*\(\s*)["'](\.{1,2}\/[^"']+)["']/g;

function missingImports() {
  const missing = new Map();
  const seen = new Set();
  const queue = [...served].filter((file) => file.endsWith(".mjs"));
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const full = path.join(ROOT, file);
    if (!existsSync(full)) continue;
    for (const [, spec] of readFileSync(full, "utf8").matchAll(IMPORT)) {
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), spec));
      if (target.startsWith("..")) continue;
      if (!served.has(target)) missing.set(target, file);
      else if (target.endsWith(".mjs")) queue.push(target);
    }
  }
  return [...missing].map(([target, from]) => `${target} (imported by ${from})`).sort();
}

describe("served game modules", () => {
  it("serves every module the served modules import", () => {
    expect(missingImports()).toEqual([]);
  });
});
