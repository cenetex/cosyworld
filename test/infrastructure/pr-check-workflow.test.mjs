import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const prWorkflow = readFileSync(
  new URL("../../.github/workflows/pr-check.yml", import.meta.url),
  "utf8",
);
const packageScripts = JSON.parse(
  readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
).scripts;

describe("PR check workflow", () => {
  it("runs on manual dispatch rather than every pull request so expensive tests run on main", () => {
    expect(prWorkflow).toMatch(/^on:\n {2}workflow_dispatch:/m);
    expect(prWorkflow).toContain("group: pr-check-${{ github.event.pull_request.number || github.ref }}");
    expect(prWorkflow).toContain("cancel-in-progress: true");
  });

  it("only invokes npm scripts that exist in package.json", () => {
    const invoked = [...prWorkflow.matchAll(/\bnpm run ([\w:-]+)/g)].map(
      ([, script]) => script,
    );
    expect(invoked.length).toBeGreaterThan(0);
    expect(invoked.filter((script) => !packageScripts[script])).toEqual([]);
  });

  it("runs the fast safety guards, lint, regen check, and core invariant tests", () => {
    for (const check of [
      "check-change-budget.mjs",
      "npm run check:comments",
      "npm run check:lines",
      "npm run check:version",
      "npm run check:save-safety",
      "npm run check:pack-revisions",
      "npm run check:ui",
      "npm run check:test-guards",
      "npm run lint",
      "npm run regen:check",
      "test/card-lamp-oil.test.mjs",
      "test/card-map-rule.test.mjs",
      "test/infrastructure/rules-facade.test.mjs",
      "test/card-ui-inventory.test.mjs",
      "select-unit-tests.mjs",
      "name: PR checks\n    if: ${{ !cancelled() }}",
    ]) {
      expect(prWorkflow).toContain(check);
    }
  });
});

describe("manual PR check sharing", () => {
  const fast = readFileSync(new URL("../../.github/workflows/fast-check.yml", import.meta.url), "utf8");
  const gate = prWorkflow.split("Require PR guards and unit tests")[1].split("run: |")[1];
  const accepts = (base, unit, dev, guards = "success") =>
    spawnSync("bash", ["-ec", gate], {
      env: { DEV_BASE: base, UNIT_RESULT: unit, DEV_RESULT: dev, GUARDS_RESULT: guards },
    }).status === 0;

  it("runs one unit matrix on the selected base and always retains the extra PR invariants", () => {
    expect(prWorkflow).toContain("dev:\n    if: inputs.dev_base != ''");
    expect(prWorkflow).toContain("base: ${{ inputs.dev_base }}");
    expect(prWorkflow).toContain("unit:\n    if: inputs.dev_base == ''");
    const guards = prWorkflow.split("  guards:")[1].split("  unit:")[0];
    expect(guards).toContain('git diff --name-only "$BASE" HEAD');
    expect(guards).toContain('if [ "$selection" != "none" ] && [ "$selection" != "full" ]');
    expect(guards).toContain("test/card-lamp-oil.test.mjs");
    const lint = fast.split("  lint:")[1].split("  unit-shard:")[0];
    for (const command of ["check:test-guards", "lint", "regen:check"]) {
      expect(guards).toContain(`if: inputs.dev_base == ''\n        run: npm run ${command}`);
      expect(lint).toContain(`run: npm run ${command}`);
    }
    expect(fast).toContain("BASE: ${{ inputs.base }}");
    expect(fast).toContain("select-unit-tests.mjs");
    expect(fast).toContain("${{ needs.unit-shard.result }}");
    expect(fast).toContain("${{ needs.lint.result }}");
  });

  it("retains PR guards for every base and rejects missing selector output", () => {
    expect(prWorkflow).toContain("  guards:\n    name: PR guards and lint\n    runs-on:");
    const command = prWorkflow.split("Check PR invariants for related tests")[1]
      .split("run: |")[1].split("      - name:")[0].replaceAll("$RUNNER_TEMP/changed.txt", "/dev/null");
    const shell = 'git() { :; }; node() { printf %s "$SELECTED"; }; npx() { echo "$@"; };';
    const run = (selected) => spawnSync("bash", ["-ec", shell + command], {
      env: { SELECTED: selected }, encoding: "utf8",
    });
    expect(run("").status).not.toBe(0);
    for (const mode of ["none", "full"]) {
      const result = run(mode);
      expect(result.status).toBe(0);
      expect(result.stdout).toBe("");
    }
    expect(run("game.mjs").stdout).toContain("test/infrastructure/rules-facade.test.mjs");
  });

  it("requires both PR guards and the selected test suite to succeed", () => {
    expect(accepts("", "success", "skipped")).toBe(true);
    expect(accepts("abc", "skipped", "success")).toBe(true);
    for (const bad of ["skipped", "failure", "cancelled", ""]) {
      expect(accepts("", bad, "skipped")).toBe(false);
      expect(accepts("abc", "skipped", bad)).toBe(false);
      expect(accepts("", "success", "skipped", bad)).toBe(false);
      expect(accepts("abc", "skipped", "success", bad)).toBe(false);
    }
  });
});
