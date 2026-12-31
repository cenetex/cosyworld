#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import process from "node:process";
import { pathToFileURL } from "node:url";

const GROUPS = {
  owner: "Recorded as the owner's decision",
  invalid: "Lines that do not hold up",
  proposed: "Proposed, not decided by the owner",
  unlabelled: "Does not say what it was for or who decided",
  none: "No decision needed",
};

const HELP = [
  "Commit message lines that fill this in:",
  "- `For: <what was asked for>: <the part this changes>`. Trailer work names its shot: `For: trailer, shot 4: Creon's line is unreadable`.",
  '- `Decision: owner "<exact words>" <link>`, `Decision: proposed` or `Decision: none`. A choice an agent made is proposed, even when the owner did not object.',
];

function lastLine(message, name) {
  const found = [
    ...message.matchAll(new RegExp(`^${name}:[ \\t]*(\\S.*)$`, "gimu")),
  ];
  return found.at(-1)?.[1].trim() ?? null;
}

export function classify(message) {
  const purpose = lastLine(message, "For");
  const decision = lastLine(message, "Decision");
  const entry = { purpose, decision, group: "unlabelled", problem: null };
  if (!purpose || !decision) return entry;
  const invalid = (problem) => ({ ...entry, group: "invalid", problem });
  if (
    /^(?:the\s+)?trailer\b/iu.test(purpose) &&
    !/\bshot\s+\d+/iu.test(purpose)
  )
    return invalid("trailer work without a shot number");
  const kind = decision.match(/^(owner|proposed|none)\b/iu)?.[1].toLowerCase();
  if (!kind) return invalid("the decision is not owner, proposed or none");
  if (
    kind === "owner" &&
    (!/"[^"]*\S[^"]*"|“[^”]*\S[^”]*”/u.test(decision) ||
      !/https?:\/\/\S+/u.test(decision))
  )
    return invalid("an owner decision without his words and a link");
  return { ...entry, group: kind };
}

function git(cwd, args) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 1 << 28,
  });
}

export function lastRelease(cwd, head) {
  try {
    return git(cwd, [
      "describe",
      "--tags",
      "--abbrev=0",
      "--match",
      "v[0-9]*",
      `${head}^`,
    ]).trim();
  } catch {
    return null;
  }
}

export function landed(cwd, base, head) {
  return git(cwd, [
    "log",
    "--first-parent",
    "-z",
    "--format=%h%n%B",
    `${base}..${head}`,
  ])
    .split("\0")
    .filter((text) => text.trim())
    .map((text) => {
      const [sha, title, ...rest] = text.split("\n");
      return { sha, title, ...classify(rest.join("\n")) };
    })
    .filter(({ title }) => !title.startsWith("Release CosyWorld v"));
}

export function report(entries, base) {
  const lines = [`## On main since ${base}: ${entries.length} changes`];
  for (const [group, heading] of Object.entries(GROUPS)) {
    const inGroup = entries.filter((entry) => entry.group === group);
    if (!inGroup.length) continue;
    lines.push("", `### ${heading}: ${inGroup.length}`, "");
    for (const { sha, title, purpose, decision, problem } of inGroup) {
      lines.push(`- ${sha} ${title}`);
      if (purpose) lines.push(`  - For: ${purpose}`);
      if (group === "owner" || problem)
        lines.push(`  - Decision: ${decision ?? "missing"}`);
      if (problem) lines.push(`  - Problem: ${problem}`);
    }
  }
  return [...lines, "", ...HELP].join("\n");
}

function option(args, name) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : null;
}

function main(args) {
  const cwd = process.cwd();
  const head = option(args, "--head") ?? "origin/main";
  const base = option(args, "--base") ?? lastRelease(cwd, head) ?? `${head}~1`;
  const entries = landed(cwd, base, head);
  const text = report(entries, base);
  console.log(text);
  const summary = process.env.GITHUB_STEP_SUMMARY;
  if (!summary) return;
  appendFileSync(summary, `${text}\n`);
  const count = (group) =>
    entries.filter((entry) => entry.group === group).length;
  if (count("invalid") + count("unlabelled"))
    console.log(
      `::warning title=Purpose::Since ${base}: ${count("unlabelled")} changes without purpose lines, ${count("invalid")} that do not hold up. See the job summary.`,
    );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main(process.argv.slice(2));
