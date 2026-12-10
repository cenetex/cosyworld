import { describe, expect, it } from "vitest";
import { cardActions, lockWords } from "../v2/card-game/cards.mjs";
import { bringBack } from "../v2/card-game/item-use.mjs";
import { crossings, entityActive, packThings } from "../v2/card-game/pack-registry.mjs";
import { createWorld, decodeSave, encodeSave, play } from "../v2/card-game/world.mjs";
import { EARTH_ORB, wildernessStarterDoor } from "../v2/card-game/world/journey-rooms.mjs";
import { scatterWildernessLoot, wildernessDoorOpen } from "../v2/card-game/world/wilderness.mjs";

const doorFor = element => crossings.find(door => door.journey &&
  door.requires.some(c => c.item === `wilderness-${element}-orb`));
const water = doorFor("water");
const aether = doorFor("aether");

function toggle(s, pack, enable) {
  const result = play(s, { kind: "pack", pack, enable }, s.revision, "vale");
  expect(result.ok, result.error).toBe(true);
  return result.state;
}

describe("wilderness carvings when travel packs sleep", () => {
  it("lets exactly one other carving accept the laid Earth Orb and preserves the native key", () => {
    let s = createWorld({ seed: 13 });
    const earth = doorFor("earth");
    expect(wildernessStarterDoor(s)).toBe(earth);
    const candidate = water ?? earth;
    bringBack(s, EARTH_ORB, candidate.from);
    expect(wildernessDoorOpen(s, candidate, "vale")).toBe(candidate === earth);

    s = toggle(s, "cottage", false);
    expect(wildernessStarterDoor(s)).toBe(water);
    if (!water) s = toggle(s, "cottage", true);
    const entrance = wildernessStarterDoor(s);
    for (const other of crossings.filter(c => c.journey && c.id !== entrance.id)) {
      bringBack(s, EARTH_ORB, other.from);
      expect(wildernessDoorOpen(s, other, "vale")).toBe(false);
    }

    s.actors.vale.place = entrance.from;
    const native = water?.requires.find(c => c.kind === "item_at").item ?? "wilderness-emerald";
    bringBack(s, native, "keeper");
    bringBack(s, EARTH_ORB, "vale");
    expect(lockWords(s, entrance.to, () => true)).toContain("Earth Orb");
    expect(cardActions(s, [entrance.to]).actions.some(a => a.phase === "enter")).toBe(false);

    bringBack(s, EARTH_ORB, entrance.from);
    const enter = cardActions(s, [entrance.to]).actions.find(a => a.phase === "enter");
    expect(enter).toBeTruthy();
    const result = play(s, enter, s.revision, "vale");
    expect(result.ok, result.error).toBe(true);
    expect(result.state.wilderness.active.vale.from).toBe(entrance.from);
    expect(result.state.items[native].holder).toBe("keeper");
    expect(result.state.usedUp).not.toContain(native);
  });

  it("seeds one Earth Orb at the reachable carving without sea roads or the Cottage", () => {
    let s = toggle(toggle(createWorld({ seed: 19 }), "cottage", false), "sea", false);
    expect(wildernessStarterDoor(s)).toBe(aether);
    const marker = `wilderness:${EARTH_ORB}`;
    s.wilderness.scatteredTables = s.wilderness.scatteredTables.filter(id => id !== marker);
    s.usedUp.push(EARTH_ORB);
    s.items[EARTH_ORB] = { ...s.items[EARTH_ORB], holder: packThings[EARTH_ORB].holder, history: [] };
    scatterWildernessLoot(s);
    if (!aether) {
      expect(s.usedUp).toContain(EARTH_ORB);
      s = toggle(s, "cottage", true);
    }
    const entrance = wildernessStarterDoor(s);
    expect(entityActive(s, entrance.from)).toBe(true);
    expect(s.items[EARTH_ORB].holder).toBe(entrance.from);
    expect(s.usedUp).not.toContain(EARTH_ORB);
    expect(wildernessDoorOpen(s, entrance, "vale")).toBe(true);
    expect(s.wilderness.scatteredTables.filter(id => id === marker)).toHaveLength(1);

    bringBack(s, EARTH_ORB, "vale");
    s = toggle(toggle(decodeSave(encodeSave(s)), "sea", true), "sea", false);
    scatterWildernessLoot(s);
    expect(s.items[EARTH_ORB].holder).toBe("vale");
    for (const door of crossings.filter(c => c.journey && c !== doorFor("earth"))) {
      const key = door.requires.find(c => c.kind === "item_at").item;
      expect(s.usedUp).toContain(key);
    }
  });
});
