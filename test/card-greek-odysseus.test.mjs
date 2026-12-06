import { describe, expect, it } from "vitest";
import { bringBack } from "../v2/card-game/item-use.mjs";
import { packDefinition, transports } from "../v2/card-game/pack-registry.mjs";
import { homeOf } from "../v2/card-game/resident-home.mjs";
import { levelHome, stagedNext } from "../v2/card-game/want.mjs";
import { heirloomWant } from "../v2/card-game/world/heirloom.mjs";
import { reachable } from "../v2/card-game/world/routing.mjs";
import { greekStart, traveler } from "./helpers/open-door.mjs";
import { reload } from "./helpers/play.mjs";
import "./helpers/still-cast.mjs";

const ODYSSEUS = "greek-odysseus";
const LOOM = "greek-loom";
const BOW = "greek-story-sophocles-philoctetes-object";
const STRING = "greek-bowstring";
const STRUNG = "greek-strung-bow";
const SCYLLA = "greek-scylla";
const pack = packDefinition("greek-drama");
const ships = Object.values(transports).map((t) => t.place);

describe("Odysseus, the exiled heir", () => {
  it("claims either form of the Bow as an exile and wants a string to repair it", () => {
    const s = greekStart();
    expect(s.actors[ODYSSEUS].exile).toBeNull();
    expect(homeOf(ODYSSEUS, s)).toBeNull();
    expect(levelHome(s, ODYSSEUS)).toBeNull();
    expect(pack.avatars[ODYSSEUS].heirloom).toEqual([BOW, STRUNG]);
    expect(heirloomWant(s, ODYSSEUS)).toMatchObject({ kind: "item", target: BOW });
    expect(heirloomWant(s, ODYSSEUS).step).toBeUndefined();
    s.items[BOW].holder = ODYSSEUS;
    expect(heirloomWant(s, ODYSSEUS)).toBeNull();
    expect(stagedNext(s, ODYSSEUS)).toMatchObject({ kind: "item", target: STRING });
  });

  it("waits on his island for a ship, then plans past it", () => {
    const s = greekStart();
    expect(s.actors[ODYSSEUS].place).toBe("greek-lemnos");
    expect(reachable(s, ODYSSEUS)).toEqual([]);
    Object.assign(s.transports[SCYLLA], { dock: "greek-lemnos", phase: "docked" });
    expect(reachable(s, ODYSSEUS)).toContain("greek-trachis");
  });
});

describe("the sea scatters his heirloom", () => {
  it("takes the Bow from a passenger and leaves the loose Loom and string aboard", () => {
    const s = greekStart();
    s.actors[ODYSSEUS].place = SCYLLA;
    bringBack(s, STRING, SCYLLA);
    s.items[LOOM].holder = SCYLLA;
    s.items[BOW].holder = ODYSSEUS;
    const t = traveler(reload(s)).act("wait");
    expect(ships).not.toContain(t.s.items[BOW].holder);
    expect(Object.keys(pack.places)).toContain(t.s.items[BOW].holder);
    for (const id of [LOOM, STRING]) {
      expect(t.s.usedUp).not.toContain(id);
      expect(t.s.items[id].holder).toBe(SCYLLA);
    }
  });
});

describe("the strung bow", () => {
  it("only Odysseus strings it and claims the assembled Bow", () => {
    const s = greekStart();
    s.usedUp = s.usedUp.filter((id) => id !== STRING);
    for (const id of [BOW, STRING]) s.items[id].holder = "vale";
    s.actors.vale.place = "greek-lemnos";
    let t = traveler(reload(s)).act("wait");
    expect(t.s.usedUp).toContain("greek-strung-bow");
    for (const id of [BOW, STRING]) t.s.items[id].holder = ODYSSEUS;
    t.s = reload(t.s);
    t.act("wait");
    expect(t.s.items["greek-strung-bow"].holder).toBe(ODYSSEUS);
    expect(t.s.usedUp).toEqual(expect.arrayContaining([BOW, STRING]));
    expect(heirloomWant(t.s, ODYSSEUS)).toBeNull();
    expect(stagedNext(t.s, ODYSSEUS)).toBeNull();
    t.s.items[STRUNG].holder = "vale";
    expect(heirloomWant(t.s, ODYSSEUS)).toMatchObject({ kind: "item", target: STRUNG });
  });

  it("splits at sea: the Bow scatters and the Bowstring is lost", () => {
    const s = greekStart();
    s.usedUp = [...new Set([...s.usedUp, BOW, STRING])].filter((id) => id !== STRUNG).sort();
    s.items[STRUNG].holder = SCYLLA;
    const t = traveler(reload(s)).act("wait");
    expect(t.s.usedUp).toEqual(expect.arrayContaining([STRUNG, STRING]));
    expect(t.s.usedUp).not.toContain(BOW);
    expect(ships).not.toContain(t.s.items[BOW].holder);
    expect(t.s.log.some((e) => e.text === "The sea takes the Strung Bow. The Bowstring is lost.")).toBe(true);
  });

  it("only Odysseus and Heracles shoot it", () => {
    expect(pack.items[STRUNG].wielders).toEqual([ODYSSEUS, "greek-story-euripides-alcestis-second"]);
  });
});
