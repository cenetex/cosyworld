import { describe, expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { packDefinition, packThings } from "../v2/card-game/pack-registry.mjs";
import { handOver } from "./helpers/greek-objects.mjs";
import { act, reload } from "./helpers/play.mjs";

const pack = packDefinition("greek-drama");
const BARLEY = "greek-acharnae-barley",
  OLIVES = "greek-acharnae-olives",
  OIL = "greek-acharnae-oil",
  AGORA_OLIVES = "greek-agora-olives",
  DICAEOPOLIS = "greek-story-aristophanes-acharnians-first",
  MARKET = "greek-acharnae",
  SHRINE = "greek-cithaeron-shrine",
  CADMUS = "greek-story-euripides-bacchae-first",
  DEMOPHON = "greek-marathon-keeper";

function at(place) {
  const s = createWorld({ seed: 1 });
  s.crossings["pond-greek-harbor"].discovered = true;
  s.actors.vale.place = place;
  s.actors.vale.visited.push("pond", "greek-harbor", place);
  s.items.lamp.lit = false;
  if (s.items.lamp.holder === "vale") s.items.lamp.holder = "pond";
  return reload(s);
}
const said = (s, text) => s.log.some((e) => e.text?.includes(text));

describe("Acharnae Market", () => {
  it("keeps Grain and Olives at the market, back home as soon as they are used", () => {
    expect(pack.items[BARLEY]).toMatchObject({ home: MARKET, type: "greek-wheat" });
    expect(pack.items[OLIVES]).toMatchObject({ home: MARKET, type: "greek-agora-olives" });
    let s = at(MARKET);
    for (const id of [BARLEY, OLIVES]) expect(s.items[id].holder).toBe(MARKET);
    s = act(s, { kind: "take", item: OLIVES });
    s = act(s, { kind: "eat", item: OLIVES });
    expect(s.usedUp).not.toContain(OLIVES);
    expect(s.items[OLIVES].holder).toBe(MARKET);
  });

  it("has Dicaeopolis press Olive Oil from the Agora's olives, which go home", () => {
    let s = at(MARKET);
    expect(s.usedUp).toContain(OIL);
    s.items[AGORA_OLIVES].holder = "vale";
    s = act(reload(s), { kind: "give", item: AGORA_OLIVES, target: DICAEOPOLIS });
    expect(s.usedUp).not.toContain(OIL);
    expect(s.items[OIL].holder).toBe(MARKET);
    expect(s.items[AGORA_OLIVES].holder).toBe("greek-athens");
    expect(s.usedUp).not.toContain(AGORA_OLIVES);
    expect(s.actors["greek-story-aristophanes-frogs-second"].want).toMatchObject({
      kind: "item",
      target: OIL,
    });
  });
});

describe("the Cithaeron sanctuary", () => {
  it("is a waystation: Cadmus packs no provisions", () => {
    expect(packThings["greek-cithaeron-basket"]).toBeUndefined();
    let s = at(SHRINE);
    s.items[BARLEY].holder = "vale";
    s.items[OLIVES].holder = "vale";
    s = reload(s);
    s = act(s, { kind: "give", item: BARLEY, target: CADMUS });
    expect(s.log.some((e) => e.verb === "craft")).toBe(false);
  });

  it("has Cadmus name the roads on and back once the rite is settled", () => {
    let s = act(at(SHRINE), { kind: "talk", target: CADMUS });
    expect(said(s, "The Eleusis Pass")).toBe(false);
    const staff = "greek-story-euripides-bacchae-object";
    s = act(reload(handOver(s, staff)), { kind: "give", item: staff, target: CADMUS });
    expect(s.packs["greek-drama"].choices["greek-story-euripides-bacchae-outcome"]).toBe("first");
    s = act(s, { kind: "talk", target: CADMUS });
    expect(said(s, "The Eleusis Pass")).toBe(false);
    s = act(s, { kind: "talk", target: CADMUS });
    expect(said(s, "The Eleusis Pass runs on to Eleusis")).toBe(true);
    expect(said(s, "battlefield before Thebes")).toBe(true);
  });
});

describe("Marathon Altar", () => {
  it("has Demophon name the road back and the way to Cithaeron", () => {
    let s = act(at("greek-marathon"), { kind: "talk", target: DEMOPHON });
    expect(said(s, "North Gate of Athens")).toBe(false);
    s = act(s, { kind: "talk", target: DEMOPHON });
    expect(said(s, "North Gate of Athens")).toBe(true);
    expect(said(s, "Cadmus at Cithaeron")).toBe(true);
  });
});
