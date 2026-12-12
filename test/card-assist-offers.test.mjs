import { describe, expect, it } from "vitest";
import { createWorld, legalActions } from "../v2/card-game/world.mjs";
import { sourceOffers } from "../v2/card-game/world/assist-offers.mjs";
import { closedKey, questMet } from "../v2/card-game/want.mjs";
import { act } from "./helpers/play.mjs";
import { questing } from "./helpers/first-quest.mjs";
import "./helpers/still-cast.mjs";

const from = (s, id) => sourceOffers(s, "vale").find((o) => o.source === id && o.kind !== "route");

describe("assist sources", () => {
  it("requires both trust and knowledge of the resident's current request", () => {
    let s = questing(createWorld());
    s.actors.vale.want = null;
    s.actors.vale.place = s.actors.moth.place = "station";
    s.items.lamp.holder = "vale";
    s.actors.moth.trust.vale = 2;
    expect(from(s, "moth")).toBeUndefined();
    s = act(s, { kind: "talk", target: "moth" });
    s.actors.moth.trust.vale = 1;
    expect(from(s, "moth")).toBeUndefined();
    s.actors.moth.trust.vale = 2;
    expect(from(s, "moth")).toMatchObject({
      kind: "avatar",
      want: { from: "quest:from:moth", target: "lamp", step: { verb: "give", to: "moth" } },
    });
    s.actors.moth.want = null;
    expect(from(s, "moth")).toBeUndefined();
  });

  it("offers a carried item a trip home once and never duplicates a held quest", () => {
    const s = createWorld({ opening: false });
    const player = s.actors.vale;
    player.place = "pond";
    expect(from(s, "oil")).toBeUndefined();
    s.items.oil.holder = "vale";
    const { kind, want } = from(s, "oil");
    expect(kind).toBe("item");
    expect(want).toMatchObject({ from: "quest:item:oil", step: { verb: "bring", at: "station" } });
    player.place = "station";
    expect(questMet(s, "vale", want)).toBe(true);
    expect(from(s, "oil")).toBeUndefined();
    player.place = "pond";
    player.want = want;
    expect(from(s, "oil")).toBeUndefined();
    player.want = null;
    player.closed = { [want.from]: [s.turn, closedKey(want)] };
    expect(from(s, "oil")).toBeUndefined();
  });

  it("prioritizes a live place card over walks and discards it once returned", () => {
    const s = createWorld({ opening: false, packScopes: { "greek-drama": "full" } });
    const home = "greek-assembly", item = "greek-jurors-pay";
    s.actors.vale.place = home;
    s.items[item].holder = "greek-north-gate";
    s.placeCard = { [home]: item };
    expect(from(s, home)).toMatchObject({
      kind: "place",
      want: { from: "quest:place:greek-assembly", step: { verb: "lay", items: [item] } },
    });
    expect(sourceOffers(s).some((o) => o.kind === "route")).toBe(false);
    s.items[item].holder = home;
    expect(from(s, home)).toBeUndefined();
  });

  it("offers stable, distinct, legal neighboring walks when no place card stands", () => {
    const s = createWorld({ opening: false, seed: 31 });
    const routes = sourceOffers(s).filter((o) => o.kind === "route");
    const moves = legalActions(s).filter((a) => a.kind === "move").map((a) => a.target);
    expect(routes.length).toBeGreaterThan(0);
    expect(new Set(routes.map((o) => o.want.target)).size).toBe(routes.length);
    for (const { source, want } of routes) {
      expect(source).toBe(s.actors.vale.place);
      expect(want.from).toBe(`quest:place:${source}`);
      expect(moves).toContain(want.target);
    }
    expect(sourceOffers(s).filter((o) => o.kind === "route")).toEqual(routes);
    expect(sourceOffers(s, "moth")).toEqual([]);
  });
});
