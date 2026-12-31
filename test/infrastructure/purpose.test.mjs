import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { classify, landed, lastRelease } from "../../scripts/check-purpose.mjs";

const script = fileURLToPath(
  new URL("../../scripts/check-purpose.mjs", import.meta.url),
);
const made = [];
afterEach(() =>
  made
    .splice(0)
    .forEach((dir) => rmSync(dir, { recursive: true, force: true })),
);
const group = (decision, purpose = "dialogue: lines vanish") =>
  classify(`For: ${purpose}\nDecision: ${decision}`).group;

describe("purpose report", () => {
  it("sorts changes by who decided them", () => {
    expect(group("proposed")).toBe("proposed");
    expect(group("none")).toBe("none");
    expect(
      group('owner "make every line wait" https://example.com/thread'),
    ).toBe("owner");
    expect(
      group("owner “make every line wait” https://example.com/thread"),
    ).toBe("owner");
    expect(classify("Let the rain fall in sheets").group).toBe("unlabelled");
  });

  it("does not accept an owner decision without both the words and a link", () => {
    for (const decision of [
      "owner",
      'owner "do it"',
      "owner https://example.com",
      "binding",
    ])
      expect(group(decision)).toBe("invalid");
  });

  it("requires a shot number for trailer work", () => {
    expect(group("proposed", "trailer: better rain")).toBe("invalid");
    expect(group("proposed", "trailer, shot 4: rain hides Creon")).toBe(
      "proposed",
    );
  });

  it("reports main since the last release and never fails", () => {
    const cwd = mkdtempSync(path.join(os.tmpdir(), "purpose-"));
    made.push(cwd);
    const git = (...args) =>
      execFileSync(
        "git",
        ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args],
        { cwd },
      );
    const commit = (message) =>
      git("commit", "-q", "--allow-empty", "-m", message);
    git("init", "-q", "-b", "main");
    commit("Old work");
    git("tag", "v1.0.0");
    commit("Rain");
    commit("Road\n\nFor: map: missing road\nDecision: proposed");
    commit("Release CosyWorld v1.0.1");
    git("tag", "v1.0.1");
    expect(lastRelease(cwd, "main")).toBe("v1.0.0");
    expect(
      landed(cwd, "v1.0.0", "main").map(({ title, group: g }) => [title, g]),
    ).toEqual([
      ["Road", "proposed"],
      ["Rain", "unlabelled"],
    ]);
    const run = spawnSync(process.execPath, [script, "--head", "main"], {
      cwd,
      encoding: "utf8",
      env: { ...process.env, GITHUB_STEP_SUMMARY: path.join(cwd, "summary") },
    });
    expect(run.status).toBe(0);
    expect(run.stdout).toContain(
      "::warning title=Purpose::Since v1.0.0: 1 changes without purpose lines",
    );
    expect(readFileSync(path.join(cwd, "summary"), "utf8")).toContain(
      "## On main since v1.0.0: 2 changes",
    );
  });

  it("runs in main's checks and not in the push hook", () => {
    const read = (file) =>
      readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");
    expect(read(".github/workflows/fast-check.yml")).toContain(
      'continue-on-error: true\n        run: npm run check:purpose -- --head "$GITHUB_SHA"',
    );
    expect(read("git-hooks/pre-push")).not.toContain("purpose");
  });
});
