#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import process from "node:process";
import { pathToFileURL } from "node:url";

const RULES_DIR = "v2/orchestrator-rust/src/card_shared";
const FLOOR_PATH = `${RULES_DIR}/full_floor.rs`;
const BUNDLE_RE = /^engine-v(\d+)\.js$/u;

export function parseFloor(source) {
  const match =
    /pub(?:\([^)]*\))?\s+const\s+FLOOR:\s*u32\s*=\s*(\d+)\s*;/u.exec(source);
  return match ? Number(match[1]) : 0;
}

export function checkRulesImmutability({
  baseEntries,
  headEntries,
  originEntries = baseEntries,
  headFloor = 0,
}) {
  const errors = [];
  const baseVersions = [...baseEntries.keys()].sort((a, b) => a - b);
  const baseNewest = baseVersions.length ? baseVersions.at(-1) : 0;

  for (const [version, originHash] of originEntries) {
    const headHash = headEntries.get(version);
    if (headHash !== undefined && headHash !== originHash) {
      errors.push(
        `engine-v${version}.js already exists on base with different bytes; released engines are immutable (run npm run regen to mint the next version)`,
      );
    }
  }

  for (const version of baseEntries.keys()) {
    if (!headEntries.has(version) && version >= headFloor) {
      errors.push(
        `engine-v${version}.js was deleted without raising FLOOR above ${version} (FLOOR is ${headFloor})`,
      );
    }
  }

  const added = [...headEntries.keys()]
    .filter((v) => !baseEntries.has(v))
    .sort((a, b) => a - b);
  let expected = baseNewest + 1;
  for (const version of added) {
    if (baseNewest > 0 && version <= baseNewest) {
      errors.push(
        `engine-v${version}.js claims an already-passed rules slot (base newest is ${baseNewest})`,
      );
      continue;
    }
    if (baseNewest > 0 && version !== expected) {
      errors.push(
        `engine-v${version}.js skips a rules version (expected engine-v${expected}.js after ${baseNewest})`,
      );
    }
    expected = version + 1;
  }

  return errors;
}

function option(args, name, fallback) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
}

function gitBlobHash(bytes) {
  return createHash("sha1")
    .update(`blob ${bytes.length}\0`)
    .update(bytes)
    .digest("hex");
}

function lsTreeBundles(ref) {
  const out = execFileSync("git", ["ls-tree", `${ref}:${RULES_DIR}`], {
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  const map = new Map();
  for (const line of out.split("\n")) {
    if (!line) continue;
    const [meta, name] = line.split("\t");
    const match = BUNDLE_RE.exec(name || "");
    if (!match) continue;
    const hash = meta.split(/\s+/u)[2];
    map.set(Number(match[1]), hash);
  }
  return map;
}

function workingTreeBundles() {
  const map = new Map();
  for (const name of readdirSync(RULES_DIR)) {
    const match = BUNDLE_RE.exec(name);
    if (!match) continue;
    const bytes = readFileSync(`${RULES_DIR}/${name}`);
    map.set(Number(match[1]), gitBlobHash(bytes));
  }
  return map;
}

function readFloor(ref) {
  const source = ref
    ? execFileSync("git", ["show", `${ref}:${FLOOR_PATH}`], { encoding: "utf8" })
    : readFileSync(FLOOR_PATH, "utf8");
  return parseFloor(source);
}

function resolveMergeBase(base, head) {
  try {
    return execFileSync("git", ["merge-base", base, head || "HEAD"], {
      encoding: "utf8",
    }).trim();
  } catch {
    return base;
  }
}

function main(args) {
  const base = option(args, "--base", "origin/main");
  const head = option(args, "--head", null);
  const mergeBase = resolveMergeBase(base, head);
  let originEntries;
  let baseEntries;
  try {
    originEntries = lsTreeBundles(base);
    baseEntries = mergeBase === base ? originEntries : lsTreeBundles(mergeBase);
  } catch (error) {
    console.error(`[rules-immutability] could not inspect ${base}:${RULES_DIR}: ${error.message}`);
    process.exitCode = 1;
    return;
  }
  const headEntries = head ? lsTreeBundles(head) : workingTreeBundles();
  const headFloor = readFloor(head);
  const errors = checkRulesImmutability({
    baseEntries,
    originEntries,
    headEntries,
    headFloor,
  });
  if (!errors.length) {
    console.log("[rules-immutability] ok: all existing engine bundles are immutable");
    return;
  }
  for (const err of errors) console.error(`[rules-immutability] ${err}`);
  process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2));
}
