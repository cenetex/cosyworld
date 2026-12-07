import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkPackSaveSafety } from "../scripts/check-pack-save-safety.mjs";

const LEGACY = readFileSync(
  new URL("../v2/card-game/legacy-saves.mjs", import.meta.url),
  "utf8",
);

const packFixture = (overrides = {}) => ({
  packs: [
    {
      id: "willows",
      revision: 7,
      places: {
        "willows-bank": { exits: ["willows-camp"] },
        "willows-camp": { exits: ["willows-bank"] },
      },
      choices: [
        {
          id: "willows-hook-paddle",
          effects: [
            { kind: "set_flag", key: "willows-paddle-hooked", value: true },
            { kind: "choose", key: "willows-stance", value: "steady" },
          ],
        },
      ],
      ...overrides,
    },
  ],
});

describe("pack save safety check", () => {
  it("fails when a receipt or flag is removed without bumping revision", () => {
    const base = packFixture();
    const head = packFixture({ choices: [] });
    const errors = checkPackSaveSafety(base, head, LEGACY);
    expect(errors).toContain(
      "pack 'willows' removed receipt 'willows-hook-paddle' without bumping revision (still 7)",
    );
    expect(errors).toContain(
      "pack 'willows' removed flag 'willows-paddle-hooked' without bumping revision (still 7)",
    );
    expect(errors).toContain(
      "pack 'willows' removed choice 'willows-stance' without bumping revision (still 7)",
    );
  });

  it("passes when a receipt and flag are removed with a revision bump", () => {
    const base = packFixture({
      choices: [
        {
          id: "willows-hook-paddle",
          effects: [{ kind: "set_flag", key: "willows-paddle-hooked", value: true }],
        },
      ],
    });
    const head = packFixture({ revision: 8, choices: [] });
    expect(checkPackSaveSafety(base, head, LEGACY)).toEqual([]);
  });

  it("fails when a removed flag is still set outside choices", () => {
    const flagChoice = {
      id: "willows-hook-paddle",
      effects: [{ kind: "set_flag", key: "willows-paddle-hooked", value: true }],
    };
    const base = packFixture({ choices: [flagChoice] });
    const head = packFixture({
      revision: 8,
      choices: [],
      wants: [{ effects: [{ kind: "set_flag", key: "willows-paddle-hooked", value: true }] }],
    });
    expect(checkPackSaveSafety(base, head, LEGACY)).toEqual([
      "pack 'willows' removed flag 'willows-paddle-hooked' from choices but still sets it elsewhere; the reconciler in v2/card-game/legacy-saves.mjs would delete it",
    ]);
  });

  it("fails when the flag reconciler is missing", () => {
    const flagChoice = {
      id: "willows-hook-paddle",
      effects: [{ kind: "set_flag", key: "willows-paddle-hooked", value: true }],
    };
    const base = packFixture({ choices: [flagChoice] });
    const head = packFixture({ revision: 8, choices: [] });
    expect(
      checkPackSaveSafety(base, head, "Object.keys(state.flags)"),
    ).toEqual([
      "pack 'willows' removed flag 'willows-paddle-hooked' with no reconciler path in v2/card-game/legacy-saves.mjs",
    ]);
  });

  it("fails when a choice key is removed with no reconciler path even if revision bumps", () => {
    const base = packFixture();
    const head = packFixture({ revision: 8, choices: [] });
    const errors = checkPackSaveSafety(base, head, LEGACY);
    expect(errors).toEqual([
      "pack 'willows' removed choice 'willows-stance' with no reconciler path in v2/card-game/legacy-saves.mjs",
    ]);
  });

  it("fails when a place is deleted with no reconciler path and passes when retired with a fold target", () => {
    const base = packFixture();
    const deleted = packFixture({
      revision: 8,
      places: { "willows-camp": { exits: [] } },
    });
    expect(checkPackSaveSafety(base, deleted, LEGACY)).toEqual([
      "pack 'willows' removed place 'willows-bank' with no reconciler path (keep it with retired: true or migrate it in v2/card-game/legacy-saves.mjs)",
    ]);
    const retiredNoBump = packFixture({
      places: {
        "willows-bank": { retired: true, exits: ["willows-camp"] },
        "willows-camp": { exits: ["willows-bank"] },
      },
    });
    expect(checkPackSaveSafety(base, retiredNoBump, LEGACY)).toEqual([
      "pack 'willows' retired place 'willows-bank' without bumping revision (still 7)",
    ]);
    const retiredSafe = packFixture({
      revision: 8,
      places: {
        "willows-bank": { retired: true, exits: ["willows-camp"] },
        "willows-camp": { exits: ["willows-bank"] },
      },
    });
    expect(checkPackSaveSafety(base, retiredSafe, LEGACY)).toEqual([]);
  });

  it("catches the historical #3831 Willows break and accepts the #3857 fix", () => {
    const show = (ref, file) =>
      execFileSync("git", ["show", `${ref}:${file}`], {
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
      });
    const before = JSON.parse(show("cf7269fc1~1", "v2/card-game/packs.json"));
    const broken = JSON.parse(show("cf7269fc1", "v2/card-game/packs.json"));
    const fixed = JSON.parse(show("f131d759c", "v2/card-game/packs.json"));
    const legacyFixed = show("f131d759c", "v2/card-game/legacy-saves.mjs");

    const brokenErrors = checkPackSaveSafety(before, broken, legacyFixed);
    expect(brokenErrors.some((e) => e.includes("willows-hook-paddle"))).toBe(true);
    expect(brokenErrors.some((e) => e.includes("willows-paddle-hooked"))).toBe(true);

    const willowsOnly = (doc) => ({
      packs: doc.packs.filter((p) => p.id === "willows"),
    });
    expect(
      checkPackSaveSafety(willowsOnly(before), willowsOnly(fixed), legacyFixed),
    ).toEqual([]);
  });
});
