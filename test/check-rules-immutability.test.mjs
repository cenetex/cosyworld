import { describe, expect, it } from "vitest";
import {
  checkRulesImmutability,
  parseFloor,
} from "../scripts/check-rules-immutability.mjs";

const entries = (pairs) => new Map(pairs);

describe("rules immutability check", () => {
  it("parses FLOOR from full_floor.rs", () => {
    expect(parseFloor("pub const FLOOR: u32 = 187;\n")).toBe(187);
    expect(parseFloor("pub(super) const FLOOR: u32 = 210;\n")).toBe(210);
  });

  it("passes when no bundles change or a single next version is added", () => {
    const base = entries([
      [310, "aaa"],
      [311, "bbb"],
    ]);
    expect(
      checkRulesImmutability({
        baseEntries: base,
        headEntries: entries([
          [310, "aaa"],
          [311, "bbb"],
        ]),
        headFloor: 187,
      }),
    ).toEqual([]);
    expect(
      checkRulesImmutability({
        baseEntries: base,
        headEntries: entries([
          [310, "aaa"],
          [311, "bbb"],
          [312, "ccc"],
        ]),
        headFloor: 187,
      }),
    ).toEqual([]);
  });

  it("refuses overwriting an existing engine bundle including the newest on base", () => {
    const base = entries([
      [310, "aaa"],
      [311, "bbb"],
    ]);
    const head = entries([
      [310, "aaa"],
      [311, "mutated"],
    ]);
    const errors = checkRulesImmutability({
      baseEntries: base,
      headEntries: head,
      headFloor: 187,
    });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("engine-v311.js already exists on base");
  });

  it("refuses deleting a live bundle unless FLOOR was raised past it", () => {
    const base = entries([
      [187, "aaa"],
      [188, "bbb"],
    ]);
    const head = entries([[188, "bbb"]]);
    expect(
      checkRulesImmutability({
        baseEntries: base,
        headEntries: head,
        headFloor: 187,
      })[0],
    ).toContain("engine-v187.js was deleted without raising FLOOR");
    expect(
      checkRulesImmutability({
        baseEntries: base,
        headEntries: head,
        headFloor: 188,
      }),
    ).toEqual([]);
  });

  it("refuses skipping rules version numbers", () => {
    const base = entries([[311, "bbb"]]);
    const head = entries([
      [311, "bbb"],
      [313, "ddd"],
    ]);
    const errors = checkRulesImmutability({
      baseEntries: base,
      headEntries: head,
      headFloor: 187,
    });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("expected engine-v312.js");
  });

  it("catches parallel branch collisions against origin/main without false-failing stale non-rules branches", () => {
    const mergeBase = entries([[311, "bbb"]]);
    const origin = entries([
      [311, "bbb"],
      [312, "from-other-pr"],
    ]);
    expect(
      checkRulesImmutability({
        baseEntries: mergeBase,
        originEntries: origin,
        headEntries: entries([[311, "bbb"]]),
        headFloor: 187,
      }),
    ).toEqual([]);
    const collision = checkRulesImmutability({
      baseEntries: mergeBase,
      originEntries: origin,
      headEntries: entries([
        [311, "bbb"],
        [312, "from-my-pr"],
      ]),
      headFloor: 187,
    });
    expect(collision).toHaveLength(1);
    expect(collision[0]).toContain("engine-v312.js already exists on base");
  });
});
