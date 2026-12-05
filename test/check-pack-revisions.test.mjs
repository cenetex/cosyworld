import { describe, expect, it } from "vitest";
import {
  checkPackRevisions,
  parsePackRevisions,
} from "../scripts/check-pack-revisions.mjs";

const revs = (pairs) => new Map(pairs);

describe("pack revision collision check", () => {
  it("parses revisions from a packs.json document", () => {
    const parsed = parsePackRevisions({
      packs: [
        { id: "greek-drama", revision: 78 },
        { id: "willows", revision: 9 },
      ],
    });
    expect(parsed.get("greek-drama")).toBe(78);
    expect(parsed.get("willows")).toBe(9);
  });

  it("passes when revisions are unchanged or cleanly bumped by one", () => {
    const base = revs([["greek-drama", 77]]);
    expect(
      checkPackRevisions({
        mergeBaseRevs: base,
        originRevs: base,
        headRevs: revs([["greek-drama", 77]]),
      }),
    ).toEqual([]);
    expect(
      checkPackRevisions({
        mergeBaseRevs: base,
        originRevs: base,
        headRevs: revs([["greek-drama", 78]]),
      }),
    ).toEqual([]);
  });

  it("catches parallel branch revision collisions without false-failing stale untouched branches", () => {
    const mergeBase = revs([["greek-drama", 77]]);
    const origin = revs([["greek-drama", 78]]);
    expect(
      checkPackRevisions({
        mergeBaseRevs: mergeBase,
        originRevs: origin,
        headRevs: revs([["greek-drama", 77]]),
      }),
    ).toEqual([]);
    const collision = checkPackRevisions({
      mergeBaseRevs: mergeBase,
      originRevs: origin,
      headRevs: revs([["greek-drama", 78]]),
    });
    expect(collision).toHaveLength(1);
    expect(collision[0]).toContain("collides with base (already at 78)");
    expect(collision[0]).toContain("bump to 79");
  });

  it("rejects lowered revisions, skipped revisions, and stale compiled packs.json", () => {
    const base = revs([["greek-drama", 77]]);
    expect(
      checkPackRevisions({
        mergeBaseRevs: base,
        headRevs: revs([["greek-drama", 76]]),
      })[0],
    ).toContain("lowered revision from 77 to 76");
    expect(
      checkPackRevisions({
        mergeBaseRevs: base,
        headRevs: revs([["greek-drama", 79]]),
      })[0],
    ).toContain("skipped revision numbers (expected 78, got 79)");
    expect(
      checkPackRevisions({
        mergeBaseRevs: base,
        headRevs: revs([["greek-drama", 77]]),
        sourceRevs: revs([["greek-drama", 78]]),
      })[0],
    ).toContain("source revision (78) does not match packs.json revision (77)");
  });
});
