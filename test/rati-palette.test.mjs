import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { tiers } from "../v2/card-game/level-tiers.mjs";

const read = (file) =>
  readFileSync(new URL(`../v2/card-game/${file}`, import.meta.url), "utf8");
const tokens = Object.fromEntries(
  [...read("rati-palette.css").matchAll(/--rati-([a-z0-9-]+):\s*(#[0-9a-f]+);/gu)].map(
    ([, name, value]) => [name, value],
  ),
);

it("keeps the RATi rarity ramp equal to the level tier colours", () => {
  expect(tiers.map((tier) => tokens[`tier-${tier.rank}`])).toEqual(
    tiers.map((tier) => tier.color),
  );
});

it("points the table's named colours at the RATi tokens", () => {
  const root = read("style.css").match(/^:root \{([^}]+)\}/u)[1];
  for (const [name, token] of [
    ["ink", "ink"],
    ["muted", "muted"],
    ["gold", "gold"],
    ["edge", "edge"],
    ["panel", "surface"],
    ["focus", "focus"],
    ["danger", "danger"],
  ]) {
    expect(root).toContain(`--${name}: var(--rati-${token});`);
    expect(tokens[token]).toMatch(/^#[0-9a-f]{6}$/u);
  }
});

it("loads the RATi tokens before the table's styles", () => {
  const html = read("index.html");
  expect(html.indexOf("rati-palette.css")).toBeGreaterThan(0);
  expect(html.indexOf("rati-palette.css")).toBeLessThan(html.indexOf("style.css"));
});
