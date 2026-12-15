#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import process from "node:process";
import { pathToFileURL } from "node:url";

function git(cwd, args) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();
}

export function resolveBase(cwd, base) {
  if (base) return git(cwd, ["merge-base", base, "HEAD"]);
  try {
    return git(cwd, ["merge-base", "origin/main", "HEAD"]);
  } catch {
    return git(cwd, ["rev-parse", "HEAD~1"]);
  }
}

export function addedDocs(cwd, base, head = "HEAD") {
  return git(cwd, [
    "diff",
    "--name-only",
    "--diff-filter=A",
    `${base}..${head}`,
  ])
    .split("\n")
    .filter((file) => /\.md$/iu.test(file));
}

export function evaluate(files, allow = "") {
  const reason = allow.trim();
  if (!files.length)
    return { ok: true, lines: ["[docs-sprawl] ok: no new .md files"] };
  if (reason)
    return {
      ok: true,
      lines: [
        `[docs-sprawl] ok: ${files.length} new .md file(s) allowed by COSYWORLD_ALLOW_DOCS="${reason}"`,
      ],
    };
  return {
    ok: false,
    lines: [
      `[docs-sprawl] blocked ${files.length} new .md file(s): ${files.join(", ")}`,
      "[docs-sprawl] Put design in code, data and tests, and plans in GitHub issues. Set COSYWORLD_ALLOW_DOCS=<reason> only for an authorized doc.",
    ],
  };
}

export function check({ cwd, base, head = "HEAD", allow = "" }) {
  const mergeBase = resolveBase(cwd, base);
  return { mergeBase, ...evaluate(addedDocs(cwd, mergeBase, head), allow) };
}

function main(args) {
  const index = args.indexOf("--base");
  const result = check({
    cwd: process.cwd(),
    base: index >= 0 ? args[index + 1] : undefined,
    allow: process.env.COSYWORLD_ALLOW_DOCS ?? "",
  });
  for (const line of result.lines)
    (result.ok ? console.log : console.error)(line);
  process.exitCode = result.ok ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main(process.argv.slice(2));
