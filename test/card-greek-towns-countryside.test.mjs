import { describe, expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { packDefinition } from "../v2/card-game/pack-registry.mjs";
import { DAYLIGHT_TURNS } from "../v2/card-game/pack-rules.mjs";
import { handOver } from "./helpers/greek-objects.mjs";
import { act, reload } from "./helpers/play.mjs";

const pack = packDefinition("greek-drama");
const BARLEY = "greek-acharnae-barley",
  OLIVES = "greek-acharnae-olives",
  BASKET = "greek-cithaeron-basket",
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
function dawn(s) {
  let t = (Math.floor(s.turn / DAYLIGHT_TURNS) + 1) * DAYLIGHT_TURNS;
  if ((t / DAYLIGHT_TURNS) % 2 !== 0) t += DAYLIGHT_TURNS;
  s.turn = t - 1;
  s.revision = Math.max(s.revision, s.turn);
  return act(reload(s), { kind: "wait", sleep: undefined });
}
const said = (s, text) => s.log.some((e) => e.text?.includes(text));

describe("Acharnae Market", () => {
  it("restocks barley meal and olives at dawn after they are eaten", () => {
    for (const id of [BARLEY, OLIVES]) {
      expect(pack.items[id]).toMatchObject({ home: MARKET, regrow: "dawn" });
      let s = at(MARKET);
      expect(s.items[id].holder).toBe(MARKET);
      s = act(s, { kind: "take", item: id });
      s = act(s, { kind: "eat", item: id });
      expect(s.usedUp).toContain(id);
      s = dawn(s);
      expect(s.usedUp).not.toContain(id);
      expect(s.items[id].holder).toBe(MARKET);
    }
  });
});

describe("the Cithaeron sanctuary", () => {
  it("has Cadmus pack a basket from Acharnae's barley and olives", () => {
    let s = at(SHRINE);
    expect(s.usedUp).toContain(BASKET);
    s.items[BARLEY].holder = "vale";
    s.items[OLIVES].holder = "vale";
    s = reload(s);
    s = act(s, { kind: "give", item: BARLEY, target: CADMUS });
    expect(s.usedUp).toContain(BASKET);
    s = act(s, { kind: "give", item: OLIVES, target: CADMUS });
    expect(s.usedUp).not.toContain(BASKET);
    expect(s.items[BASKET].holder).toBe(SHRINE);
    expect(s.usedUp).toEqual(expect.arrayContaining([BARLEY, OLIVES]));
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
