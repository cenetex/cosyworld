import { describe, expect, it } from "vitest";
import {
  createWorld,
  decodeSave,
  encodeSave,
  nameOf,
  validateWorld,
} from "../v2/card-game/world.mjs";
import { act, reload } from "./helpers/play.mjs";
import "./helpers/still-cast.mjs";

const AGORA = "greek-athens";
const QUAY = "greek-piraeus";
const CHEESE = "greek-agora-cheese";
const OLIVES = "greek-agora-olives";
const STORES = "greek-quay-stores";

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

  it("has Thaleia pack Travel Provisions at Piraeus from the Agora's goods", () => {
    let s = arrive(createWorld(), AGORA);
    s = act(s, { kind: "take", item: CHEESE });
    s = act(s, { kind: "take", item: OLIVES });
    s = act(arrive(s, QUAY), { kind: "wait", sleep: undefined });
    expect(s.usedUp).toContain(STORES);
    s = act(s, { kind: "give", item: CHEESE, target: "greek-quay-host" });
    expect(s.usedUp).toContain(STORES);
    s = act(s, { kind: "give", item: OLIVES, target: "greek-quay-host" });
    expect(s.usedUp).not.toContain(STORES);
    expect(s.items[STORES].holder).toBe(QUAY);
    expect(s.usedUp).not.toContain(CHEESE);
    expect(s.usedUp).not.toContain(OLIVES);
    expect(s.items[CHEESE].holder).toBe(AGORA);
    expect(s.items[OLIVES].holder).toBe(AGORA);
    s = act(s, { kind: "take", item: STORES });
    expect(s.items[STORES].holder).toBe("vale");
  });

  it("names the stores Travel Provisions, made only by Thaleia", () => {
    const s = createWorld();
    expect(nameOf(STORES)).toBe("Travel Provisions");
    expect(s.usedUp).toContain(STORES);
  });

  it("has Nausicrates point the way to the Argolid and the Agora", () => {
    let s = act(arrive(createWorld(), QUAY), { kind: "wait", sleep: undefined });
    s = act(s, { kind: "talk", target: "greek-piraeus-pilot" });
    const told = s.log.map((e) => e.text).join("\n");
    expect(told).toContain("The Saronic Road runs west to the Argolid");
    expect(told).toContain("the Agora in Athens");
  });
});
