import { describe, expect, it } from "vitest";
import { createWorld, legalActions } from "../v2/card-game/world.mjs";
import { hasResidentTrust, sourceOffers } from "../v2/card-game/world/assist-offers.mjs";
import { closedKey, questMet } from "../v2/card-game/want.mjs";
import { act, reload } from "./helpers/play.mjs";
import { questing } from "./helpers/first-quest.mjs";
import "./helpers/still-cast.mjs";

const from = (s, id) => sourceOffers(s, "vale").find((o) => o.source === id && o.kind !== "route");

describe("assist sources", () => {
  it("opens help after earning a resident's trust through the first request", () => {
    let s = createWorld({ opening: false, seed: 17 });
    s.actors.vale.place = s.actors.moth.place = "pond";
    s.actors.vale.visited.push("pond");
    s.items.lamp.holder = "vale";
    s.actors.vale.heldItem = "lamp";
    s = act(s, { kind: "talk", target: "moth" });
    expect(s.items.lamp.lit).toBe(true);
    expect(hasResidentTrust(s)).toBe(false);
    expect(sourceOffers(s)).toEqual([]);
    s = reload(act(s, { kind: "give", target: "moth", item: "lamp" }));
    expect(s.actors.vale.arcana.questCount).toBe(1);
    expect(s.actors.moth.trust.vale).toBe(1);
    expect(hasResidentTrust(s)).toBe(true);
    expect(legalActions(s).some(a => a.kind === "assist")).toBe(false);
    s.actors.vale.place = "attic";
    s.actors.vale.visited.push("attic");
    s = reload(act(act(s, "wait"), { sleep: true }));
    s.actors.vale.place = "station";
    expect(legalActions(s)).toContainEqual(expect.objectContaining({ kind: "assist", target: "station" }));
  });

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
    expect(from(s, "oil")).toBeUndefined();
    s.actors.badger.trust.vale = 1;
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
    expect(from(s, home)).toBeUndefined();
    s.actors.moth.trust.vale = 1;
    expect(from(s, home)).toMatchObject({
      kind: "place",
      want: { from: "quest:place:greek-assembly", step: { verb: "lay", items: [item] } },
    });
    expect(sourceOffers(s).some((o) => o.kind === "route")).toBe(false);
    s.items[item].holder = home;
    expect(from(s, home)).toBeUndefined();
  });

  it("offers one return to the issuer and skips one-way exits", () => {
    const s = createWorld({ opening: false, seed: 31 });
    s.actors.moth.trust.vale = 1;
    const routes = sourceOffers(s).filter((o) => o.kind === "route");
    expect(routes).toMatchObject([{
      source: "station", want: { kind: "place", target: "station", from: "quest:place:station" },
    }]);
    expect(sourceOffers(s, "moth")).toEqual([]);
    s.actors.vale.visited.push("behind-station");
    expect(sourceOffers(s).some(o => o.kind === "route")).toBe(false);
    s.actors.vale.place = "pond";
    expect(legalActions(s).some(a => a.kind === "move" && a.target === "station")).toBe(true);
    expect(sourceOffers(s).some(o => o.kind === "route")).toBe(false);
  });
});
