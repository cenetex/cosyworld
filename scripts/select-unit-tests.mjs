#!/usr/bin/env node
// Prints "full", "none", or the changed JavaScript files for `vitest related`.
import { existsSync, readFileSync } from "node:fs";
import process from "node:process";
import { pathToFileURL } from "node:url";

export const MAX_RELATED = 40;
const ignored = (file) => /\.md$/u.test(file) || file.startsWith("docs/");
const javascript = (file) =>
  /\.m?js$/u.test(file) &&
  !/(^|\/)(vitest|eslint)\.config\.m?js$/u.test(file) &&
  !file.startsWith("test/helpers/duration-sequencer");

export function selectUnitTests(changed, exists = existsSync) {
  const files = changed.filter((file) => file && !ignored(file));
  if (!files.length) return "none";
  if (files.length > MAX_RELATED || !files.every(javascript)) return "full";
  return files.every((file) => exists(file)) ? files.join("\n") : "full";
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const changed = readFileSync(process.argv[2], "utf8").split("\n");
  console.log(selectUnitTests(changed));
}
