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
      "npm run check:rules-immutability",
      "npm run check:pack-revisions",
      "npm run check:ui",
      "npm run check:test-guards",
      "npm run lint",
      "npm run regen:check",
      "test/card-lamp-oil.test.mjs",
      "test/card-map-rule.test.mjs",
      "test/card-released-rules.test.mjs",
      "test/infrastructure/rules-facade.test.mjs",
      "test/card-ui-inventory.test.mjs",
      "select-unit-tests.mjs",
      "name: PR checks\n    if: ${{ !cancelled() }}",
    ]) {
      expect(prWorkflow).toContain(check);
    }
  });
});
