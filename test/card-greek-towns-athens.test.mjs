import { describe, expect, it } from "vitest";
import { DAYLIGHT_TURNS } from "../v2/card-game/pack-rules.mjs";
import {
  createWorld,
  decodeSave,
  encodeSave,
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

function beforeDawn(s) {
  const cycle = 2 * DAYLIGHT_TURNS;
  s.turn = (Math.floor(s.turn / cycle) + 1) * cycle - 1;
  s.revision = Math.max(s.revision, s.turn);
  return reload(s);
}

describe("the Athens towns", () => {
  it("restocks the Agora's cheese and olives at dawn", () => {
    let s = arrive(createWorld(), AGORA);
    expect(validateWorld(decodeSave(encodeSave(s)))).toBeTruthy();
    for (const id of [CHEESE, OLIVES]) {
      expect(s.items[id].holder).toBe(AGORA);
      s = act(s, { kind: "take", item: id });
      s = act(s, { kind: "eat", item: id });
      expect(s.usedUp).toContain(id);
    }
    s = act(beforeDawn(s), { kind: "wait", sleep: undefined });
    for (const id of [CHEESE, OLIVES]) {
      expect(s.usedUp).not.toContain(id);
      expect(s.items[id].holder).toBe(AGORA);
    }
  });

  it("has Thaleia pack Quay Stores at Piraeus from the Agora's goods", () => {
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
    expect(s.usedUp).toEqual(expect.arrayContaining([CHEESE, OLIVES]));
    expect(s.items[CHEESE].holder).toBe(AGORA);
    s = act(s, { kind: "take", item: STORES });
    expect(s.items[STORES].holder).toBe("vale");
  });

  it("has Nausicrates point the way to the Argolid and the Agora", () => {
    let s = act(arrive(createWorld(), QUAY), { kind: "wait", sleep: undefined });
    s = act(s, { kind: "talk", target: "greek-piraeus-pilot" });
    const told = s.log.map((e) => e.text).join("\n");
    expect(told).toContain("The Saronic Road runs west to the Argolid");
    expect(told).toContain("the Agora in Athens");
  });
});
