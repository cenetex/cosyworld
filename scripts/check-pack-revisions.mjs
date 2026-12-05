#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import process from "node:process";
import { pathToFileURL } from "node:url";

const PACKS_PATH = "v2/card-game/packs.json";

export function parsePackRevisions(doc) {
  const map = new Map();
  for (const pack of doc?.packs || []) {
    if (pack?.id) map.set(pack.id, Number(pack.revision ?? 0));
  }
  return map;
}

export function checkPackRevisions({
  mergeBaseRevs,
  originRevs = mergeBaseRevs,
  headRevs,
  sourceRevs = null,
}) {
  const errors = [];
  for (const [id, headRev] of headRevs) {
    if (sourceRevs && sourceRevs.has(id) && sourceRevs.get(id) !== headRev) {
      errors.push(
        `pack '${id}' source revision (${sourceRevs.get(id)}) does not match packs.json revision (${headRev}); run npm run regen`,
      );
    }
    const baseRev = mergeBaseRevs.get(id);
    if (baseRev === undefined || headRev === baseRev) continue;
    if (headRev < baseRev) {
      errors.push(
        `pack '${id}' lowered revision from ${baseRev} to ${headRev}`,
      );
      continue;
    }
    const originRev = originRevs.get(id);
    if (originRev !== undefined && headRev <= originRev) {
      errors.push(
        `pack '${id}' revision ${headRev} collides with base (already at ${originRev}); rebase on origin/main, bump to ${originRev + 1}, and run npm run regen`,
      );
      continue;
    }
    const expected = Math.max(baseRev, originRev ?? baseRev) + 1;
    if (headRev > expected) {
      errors.push(
        `pack '${id}' skipped revision numbers (expected ${expected}, got ${headRev})`,
      );
    }
  }
  return errors;
}

function option(args, name, fallback) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
}

function gitShow(ref, filePath) {
  return execFileSync("git", ["show", `${ref}:${filePath}`], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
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

function readSourceRevisions(packIds, head) {
  const map = new Map();
  for (const id of packIds) {
    const filePath = `v2/content/${id}/card-world.json`;
    let text = null;
    if (head) {
      try {
        text = gitShow(head, filePath);
      } catch {
        continue;
      }
    } else if (existsSync(filePath)) {
      text = readFileSync(filePath, "utf8");
    }
    if (!text) continue;
    const parsed = JSON.parse(text);
    if (parsed?.revision !== undefined) map.set(id, Number(parsed.revision));
  }
  return map;
}

function main(args) {
  const base = option(args, "--base", "origin/main");
  const head = option(args, "--head", null);
  const mergeBase = resolveMergeBase(base, head);
  let originDoc;
  let mergeBaseDoc;
  try {
    originDoc = JSON.parse(gitShow(base, PACKS_PATH));
    mergeBaseDoc =
      mergeBase === base ? originDoc : JSON.parse(gitShow(mergeBase, PACKS_PATH));
  } catch (error) {
    console.error(
      `[pack-revisions] could not read ${base}:${PACKS_PATH}: ${error.message}`,
    );
    process.exitCode = 1;
    return;
  }
  const headDoc = JSON.parse(
    head ? gitShow(head, PACKS_PATH) : readFileSync(PACKS_PATH, "utf8"),
  );
  const headRevs = parsePackRevisions(headDoc);
  const errors = checkPackRevisions({
    mergeBaseRevs: parsePackRevisions(mergeBaseDoc),
    originRevs: parsePackRevisions(originDoc),
    headRevs,
    sourceRevs: readSourceRevisions(headRevs.keys(), head),
  });
  if (!errors.length) {
    console.log("[pack-revisions] ok: no pack revision collisions");
    return;
  }
  for (const err of errors) console.error(`[pack-revisions] ${err}`);
  process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2));
}
