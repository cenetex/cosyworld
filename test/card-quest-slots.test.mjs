import { describe, expect, it } from "vitest";
import { createPipWorld } from "../v2/card-game/pip-landing.mjs";
import {
  decodeSave,
  legalActions,
  questOffers,
  residentOffer,
  validateWorld,
} from "../v2/card-game/world.mjs";
import {
  MAX_HELD,
  heldOf,
  holdQuest,
  levelFor,
  newWant,
  slotsUsed,
} from "../v2/card-game/want.mjs";
import { CALLS, recordOf } from "../v2/card-game/world/arcana-record.mjs";
import { act } from "./helpers/play.mjs";

const FROM = "quest:from:moth";
const tell = (s) => act(s, (a) => a.kind === "talk" && a.target === "moth");
const wait = (s) => act(s, (a) => a.kind === "wait" && !a.sleep && !a.guards);
const give = (s) =>
  act(s, (a) => a.kind === "give" && a.item === "lamp" && a.target === "moth");
const sources = (s) => heldOf(s.actors.vale).map((w) => w.from);
const TARGETS = [
  ["place", "attic"],
  ["place", "station"],
  ["item", "bell"],
  ["item", "cloth"],
  ["item", "lamp"],
];
const homeQuests = (s, n) =>
  TARGETS.slice(0, n).map(([kind, target], i) => ({
    ...newWant(kind, target, s.turn),
    from: `quest:home:slot-${i}`,
  }));
const fill = (s, n) => {
  for (const w of homeQuests(s, n)) holdQuest(s, "vale", w, w.from);
  return s;
};
const ready = () => {
  const s = tell(createPipWorld(5));
  s.items.lamp.holder = "vale";
  s.actors.moth.place = s.actors.vale.place;
  return s;
};

describe("three quest slots", () => {
  it("holds three quests and leaves a fourth offer unaccepted", () => {
    expect(MAX_HELD).toBe(3);
    const s = fill(createPipWorld(5), 3);
    expect(slotsUsed(s.actors.vale)).toBe(3);
    const after = tell(s);
    expect(residentOffer(after, "vale", "moth")).toMatchObject({ source: "moth", full: true });
    expect(legalActions(after).some((a) => a.kind === "accept")).toBe(false);
    expect(sources(after)).not.toContain(FROM);
    expect(heldOf(after.actors.vale)).toHaveLength(3);
    expect(questOffers(after)).toEqual([]);
  });

  it("loads a save with five held quests as three", () => {
    const s = createPipWorld(5);
    const extra = homeQuests(s, 5);
    s.actors.vale.want = extra[0];
    s.actors.vale.under = extra.slice(1);
    expect(heldOf(s.actors.vale)).toHaveLength(5);
    const loaded = decodeSave(JSON.stringify(s));
    expect(validateWorld(loaded)).toBeTruthy();
    expect(sources(loaded)).toEqual(extra.slice(0, 3).map((w) => w.from));
  });

  it("holds nothing from a resident's Talk", () => {
    const s = tell(createPipWorld(5));
    expect(sources(s)).not.toContain(FROM);
    expect(legalActions(s).filter((a) => a.kind === "accept")).toMatchObject([{ holder: "moth", label: "Help Pip" }]);
  });

  it("discards the second held quest and keeps the others", () => {
    const s = fill(createPipWorld(5), 2);
    expect(sources(s)).toEqual(["quest:home:slot-1", "quest:home:slot-0"]);
    const drops = legalActions(s).filter((a) => a.kind === "drop" && !a.item);
    expect(drops.map((a) => a.quest)).toEqual([0, 1]);
    const after = act(s, (a) => a.kind === "drop" && !a.item && a.quest === 1);
    expect(sources(after)).toEqual(["quest:home:slot-1"]);
    expect(after.actors.vale.closed["quest:home:slot-0"]).toBeTruthy();
  });
});

describe("resident quests", () => {
  it("raise the resident's trust and rank by one when the traveler meets them", () => {
    const s = ready();
    const trust = s.actors.moth.trust.vale,
      rank = levelFor(s.actors.moth.xp),
      xp = s.actors.vale.xp;
    const after = give(s);
    expect(sources(after)).not.toContain(FROM);
    expect(after.actors.moth.trust.vale).toBe(trust + 1);
    expect(levelFor(after.actors.moth.xp)).toBeGreaterThanOrEqual(rank + 1);
    expect(after.actors.vale.xp).toBe(xp);
  });

  it("count each resolved quest, without credit for a stale box", () => {
    const s = ready();
    holdQuest(s, "vale", newWant("item", "lamp", s.turn), "quest:box:test");
    let after = wait(s);
    expect(sources(after)).toEqual([]);
    expect(recordOf(after, "vale").questCount).toBe(0);
    after = give(after);
    expect(recordOf(after, "vale").questCount).toBe(1);
  });

  it("carries old favor progress into the new quest total", () => {
    const s = ready();
    s.actors.vale.arcana = { proved: [], did: [], calls: CALLS };
    const after = give(s);
    expect(sources(after)).not.toContain(FROM);
    expect(recordOf(after, "vale").questCount).toBe(4);
    const bad = structuredClone(after);
    bad.actors.vale.arcana.calls = 4;
    expect(() => validateWorld(bad)).toThrow();
  });
});
