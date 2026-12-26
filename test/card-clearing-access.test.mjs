import { atticOpening, selectLamp } from "./fixtures/card-attic-opening.mjs";
import { describe, expect, it, vi } from "vitest";

// Read the authored clearing, joined by the same bridge as the shipping pack.
vi.mock("../v2/card-game/packs.json", async (importOriginal) => {
  const original = (await importOriginal()).default;
  const { readFileSync } = await import("node:fs");
  const read = (name) =>
    JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"));
  const source = read("../v2/content/badger-forest/card-world.json");
  const joined = read("../v2/worlds/badger-forest/card-bridge.json");
  const { schemaVersion, pack, id, description, entries, ...bridge } = joined;
  return {
    default: {
      ...original,
      packs: original.packs.map((p) =>
        p.id === source.id ? { ...source, bridge: { id, description }, ...bridge } : p),
    },
  };
});
import { play, legalActions, exits } from "../v2/card-game/world.mjs";
import { act, reload } from "./helpers/play.mjs";
import { enableMotives } from "../v2/card-game/motives.mjs";
import { availableCards, cardPlay } from "../v2/card-game/cards.mjs";

function pond() {
  let s = enableMotives(atticOpening());
  s = act(selectLamp(s), { kind: "move", target: "pond" });
  s.actors.moth.place = "attic";
  s.items.lamp.holder = "moth";
  s.items.bell.holder = "vale";
  return s;
}
const visible = (s, actor = "vale") => exits(s, "pond", actor).includes("clearing");
const back = (s, actor = "vale") => exits(s, "clearing", actor).includes("pond");

describe("the Bell opens the path to Forest Clearing", () => {
  it("has no ring play and opens the path while the traveler holds the Bell", () => {
    let s = pond();
    expect(legalActions(s).some((a) => a.kind === "ring")).toBe(false);
    expect(visible(s)).toBe(true);
    expect(availableCards(s)).toContain("clearing");
    const stale = cardPlay(s, ["clearing"]).action;
    s = act(s, { kind: "drop", item: "bell" });
    expect(visible(reload(s))).toBe(false);
    expect(availableCards(s)).not.toContain("clearing");
    expect(play(s, stale, s.revision).ok).toBe(false);
    s = act(s, { kind: "take", item: "bell" });
    expect(visible(s)).toBe(true);
  });

  it("stays shut when the Bell lies nearby or another hand holds it", () => {
    const s = pond();
    for (const holder of ["pond", "moth", "station"]) {
      s.items.bell.holder = holder;
      s.actors.moth.place = "pond";
      expect(visible(s)).toBe(false);
    }
  });

  it("keeps the way back open to a traveler who came by the pond", () => {
    let s = act(pond(), { kind: "move", target: "clearing" });
    s = act(s, { kind: "drop", item: "bell" });
    expect(back(reload(s))).toBe(true);
    s = act(s, { kind: "move", target: "pond" });
    expect(s.items.bell.holder).toBe("clearing");
    expect(visible(s)).toBe(false);
  });

  it("asks a traveler who never stood at the pond for the Bell to leave", () => {
    const s = pond();
    s.actors.vale.place = "clearing";
    s.actors.vale.visited = ["clearing"];
    s.items.bell.holder = "clearing";
    expect(back(s)).toBe(false);
    s.items.bell.holder = "vale";
    expect(back(s)).toBe(true);
    s.items.bell.holder = "clearing";
    expect(back(act(s, { kind: "ring", target: "clearing" }))).toBe(true);
  });

  it("keeps independent NPC crossing gated while a player can invite company", () => {
    const s = pond();
    s.actors.moth.place = "pond";
    for (const actor of ["moth", "keeper", "badger"]) {
      expect(visible(s, actor)).toBe(false);
      expect(
        legalActions(s, actor).some(
          (a) => a.kind === "move" && a.target === "clearing",
        ),
      ).toBe(false);
    }
    expect(
      legalActions(s).find(
        (a) =>
          a.kind === "accompany" &&
          a.target === "moth" &&
          a.destination === "clearing",
      ),
    ).toBeDefined();
  });
});

describe("the badger's want", () => {
  it("is met by laying a thing that already exists, and returns when it is taken", () => {
    let s = act(pond(), { kind: "move", target: "clearing" });
    const { want } = s.actors.badger;
    expect(want.step.verb).toBe("lay");
    const [item] = want.step.items;
    s.items[item].holder = "vale";
    s = act(s, { kind: "talk", target: "badger" });
    const trust = s.actors.badger.trust.vale;
    s = act(s, { kind: "drop", item });
    expect(s.actors.badger.want?.step?.items).not.toEqual([item]);
    expect(s.actors.badger.trust.vale).toBeGreaterThan(trust);
    expect(reload(s).items[item].holder).toBe("clearing");
  });
});
