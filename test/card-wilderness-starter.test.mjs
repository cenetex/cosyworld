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

describe.skipIf(!water || !aether)("wilderness carvings when travel packs sleep", () => {
  it("lets exactly one other carving accept the laid Earth Orb and preserves the native key", () => {
    let s = createWorld({ seed: 13 });
    const native = water.requires.find(c => c.kind === "item_at").item;
    expect(wildernessStarterDoor(s)).toBe(doorFor("earth"));
    bringBack(s, EARTH_ORB, water.from);
    expect(wildernessDoorOpen(s, water, "vale")).toBe(false);

    s = toggle(s, "cottage", false);
    expect(wildernessStarterDoor(s)).toBe(water);
    const wind = doorFor("wind");
    bringBack(s, EARTH_ORB, wind.from);
    expect(wildernessDoorOpen(s, wind, "vale")).toBe(false);

    s.actors.vale.place = water.from;
    bringBack(s, native, "keeper");
    bringBack(s, EARTH_ORB, "vale");
    expect(lockWords(s, water.to, () => true)).toContain("Earth Orb");
    expect(cardActions(s, [water.to]).actions.some(a => a.phase === "enter")).toBe(false);

    bringBack(s, EARTH_ORB, water.from);
    const enter = cardActions(s, [water.to]).actions.find(a => a.phase === "enter");
    expect(enter).toBeTruthy();
    const result = play(s, enter, s.revision, "vale");
    expect(result.ok, result.error).toBe(true);
    expect(result.state.wilderness.active.vale.from).toBe(water.from);
    expect(result.state.items[native].holder).toBe("keeper");
    expect(result.state.usedUp).not.toContain(native);
  });

  it("seeds one Earth Orb at the reachable carving without sea roads or the Cottage", () => {
    let s = toggle(toggle(createWorld({ seed: 19 }), "cottage", false), "sea", false);
    expect(wildernessStarterDoor(s)).toBe(aether);
    expect(entityActive(s, aether.from)).toBe(true);
    // An older seeded run that never had a road available.
    const marker = `wilderness:${EARTH_ORB}`;
    s.wilderness.scatteredTables = s.wilderness.scatteredTables.filter(id => id !== marker);
    s.usedUp.push(EARTH_ORB);
    s.items[EARTH_ORB] = { ...s.items[EARTH_ORB], holder: packThings[EARTH_ORB].holder, history: [] };
    scatterWildernessLoot(s);
    expect(s.items[EARTH_ORB].holder).toBe(aether.from);
    expect(s.usedUp).not.toContain(EARTH_ORB);
    expect(wildernessDoorOpen(s, aether, "vale")).toBe(true);
    expect(s.wilderness.scatteredTables.filter(id => id === marker)).toHaveLength(1);

    bringBack(s, EARTH_ORB, "vale");
    s = toggle(toggle(decodeSave(encodeSave(s)), "sea", true), "sea", false);
    scatterWildernessLoot(s);
    expect(s.items[EARTH_ORB].holder).toBe("vale");
    for (const element of ["water", "wind", "fire", "aether"])
      expect(s.usedUp).toContain(`wilderness-${element}-orb`);
  });
});
