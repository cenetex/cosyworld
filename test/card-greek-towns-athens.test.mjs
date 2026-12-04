import { describe, expect, it } from "vitest";
import {
  createWorld,
  decodeSave,
  encodeSave,
  validateWorld,
} from "../v2/card-game/world.mjs";
import { packThings } from "../v2/card-game/pack-registry.mjs";
import { greekStart, traveler } from "./helpers/open-door.mjs";
import { act, reload } from "./helpers/play.mjs";
import { findPerson } from "./helpers/find-person.mjs";
import "./helpers/still-cast.mjs";

const AGORA = "greek-athens";
const QUAY = "greek-piraeus";
const PAGASAE = "greek-pagasae";
const CHEESE = "greek-agora-cheese";
const OLIVES = "greek-agora-olives";
const PROVISIONS = "greek-provisions";

function arrive(s, place) {
  s.actors.vale.place = place;
  if (!s.actors.vale.visited.includes(place)) s.actors.vale.visited.push(place);
  return reload(s);
}

describe("the Athens towns", () => {
  it("sends the Agora's cheese and olives straight home once eaten", () => {
    let s = arrive(createWorld(), AGORA);
    expect(validateWorld(decodeSave(encodeSave(s)))).toBeTruthy();
    for (const id of [CHEESE, OLIVES]) {
      expect(s.items[id].holder).toBe(AGORA);
      s = act(s, { kind: "take", item: id });
      s = act(arrive(s, QUAY), { kind: "eat", item: id });
      expect(s.usedUp).not.toContain(id);
      expect(s.items[id].holder).toBe(AGORA);
      s = arrive(s, AGORA);
    }
  });

  it("brings a raw good an older save left used up back home", () => {
    const old = JSON.parse(encodeSave(arrive(createWorld(), QUAY)));
    old.packs["greek-drama"].revision = 51;
    old.usedUp = [...old.usedUp, CHEESE].sort();
    const s = decodeSave(JSON.stringify(old));
    expect(s.usedUp).not.toContain(CHEESE);
    expect(s.items[CHEESE].holder).toBe(AGORA);
  });

  it("leaves Travel Provisions to Myrto: Thaleia packs none", () => {
    expect(packThings["greek-quay-stores"]).toBeUndefined();
    expect(packThings[PROVISIONS].locked.by).toBe("greek-shipmaster");
    let s = arrive(createWorld(), AGORA);
    s = act(s, { kind: "take", item: CHEESE });
    s = act(s, { kind: "take", item: OLIVES });
    s = act(arrive(s, QUAY), { kind: "wait", sleep: undefined });
    for (const item of [CHEESE, OLIVES])
      s = act(findPerson(s, "greek-quay-host"), {
        kind: "give",
        item,
        target: "greek-quay-host",
      });
    expect(s.usedUp).toContain(PROVISIONS);
    expect(s.log.some((e) => e.verb === "craft")).toBe(false);
  });

  it("has Philon at Pagasae eat the Agora's cheese, which goes straight home", () => {
    const w = greekStart();
    expect(w.actors["greek-pagasae-pilot"].want).toMatchObject({
      kind: "item",
      target: CHEESE,
    });
    w.items[CHEESE].holder = "vale";
    const t = traveler(arrive(w, PAGASAE)).give(CHEESE, "greek-pagasae-pilot");
    expect(t.s.log.some((e) => e.text === "Philon the Pilot eats the Cheese.")).toBe(true);
    expect(t.s.items[CHEESE].holder).toBe(AGORA);
    expect(t.s.usedUp).not.toContain(CHEESE);
  });

  it("has Nausicrates point the way to the Argolid and the Agora", () => {
    let s = act(arrive(createWorld(), QUAY), { kind: "wait", sleep: undefined });
    s = act(s, { kind: "talk", target: "greek-piraeus-pilot" });
    const told = s.log.map((e) => e.text).join("\n");
    expect(told).toContain("The Saronic Road runs west to the Argolid");
    expect(told).toContain("the Agora in Athens");
  });
});
