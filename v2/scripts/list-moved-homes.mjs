#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const current = fileURLToPath(new URL("../card-game/packs.json", import.meta.url));

export function holders(content) {
  const out = {};
  for (const pack of content.packs || [])
    for (const [id, item] of Object.entries(pack.items || {}))
      if (typeof item.holder === "string") out[id] = item.holder;
  return out;
}

export function movedHomes(before, after) {
  const was = holders(before),
    now = holders(after);
  return Object.fromEntries(
    Object.keys(was)
      .sort()
      .filter((id) => now[id] !== undefined && now[id] !== was[id])
      .map((id) => [id, was[id]]),
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [before, after = current] = process.argv.slice(2);
  if (!before) {
    console.error("usage: list-moved-homes.mjs <old-packs.json> [new-packs.json]");
    process.exit(2);
  }
  const read = (file) => JSON.parse(readFileSync(file, "utf8"));
  console.log(JSON.stringify(movedHomes(read(before), read(after)), null, 2));
}
