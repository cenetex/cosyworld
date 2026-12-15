import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { check } from "../../scripts/check-docs-sprawl.mjs";

const roots = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

function repo() {
  const cwd = mkdtempSync(path.join(os.tmpdir(), "docs-sprawl-"));
  roots.push(cwd);
  const git = (...args) =>
    execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: "t",
        GIT_AUTHOR_EMAIL: "t@example.test",
        GIT_COMMITTER_NAME: "t",
        GIT_COMMITTER_EMAIL: "t@example.test",
        GIT_CONFIG_GLOBAL: "/dev/null",
        GIT_CONFIG_SYSTEM: "/dev/null",
      },
    });
  const commit = (files) => {
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
      writeFileSync(path.join(cwd, file), text);
    }
    git("add", "-A");
    git("commit", "-q", "-m", "c");
  };
  git("init", "-q", "-b", "main");
  commit({ "README.md": "old\n", "a.mjs": "export const a = 1;\n" });
  git("checkout", "-q", "-b", "work");
  return { cwd, commit };
}

describe("docs sprawl guard", () => {
  it("passes when no .md file is added", () => {
    const { cwd, commit } = repo();
    commit({ "README.md": "edited\n", "b.mjs": "export const b = 2;\n" });
    const result = check({ cwd, base: "main" });
    expect(result.ok).toBe(true);
    expect(result.lines).toEqual(["[docs-sprawl] ok: no new .md files"]);
  });

  it("fails and names each new .md file", () => {
    const { cwd, commit } = repo();
    commit({ "docs/plan.md": "x\n", "NOTES.MD": "y\n" });
    const result = check({ cwd, base: "main" });
    expect(result.ok).toBe(false);
    expect(result.lines[0]).toContain("NOTES.MD");
    expect(result.lines[0]).toContain("docs/plan.md");
    expect(result.lines[1]).toContain("GitHub issues");
  });

  it("passes new .md files with a COSYWORLD_ALLOW_DOCS reason", () => {
    const { cwd, commit } = repo();
    commit({ "docs/plan.md": "x\n" });
    const result = check({ cwd, base: "main", allow: "owner asked" });
    expect(result.ok).toBe(true);
    expect(result.lines[0]).toContain('COSYWORLD_ALLOW_DOCS="owner asked"');
    expect(check({ cwd, base: "main", allow: "  " }).ok).toBe(false);
  });
});
